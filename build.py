#!/usr/bin/env python3
"""Builds the Uruppika APK without Gradle or the Android SDK manager.

Supports the official Android SDK via ANDROID_SDK_ROOT / ANDROID_HOME (API 36, build-tools 36.0.0).
Legacy layout in TOOLS (default ../android-tools) remains supported:
  android-33.jar   the Android platform library to compile against
  bin/aapt2        Android's resource packer
  dx.jar           the dex compiler, built from AOSP source
and Python's `cryptography` package for signing.

Steps: pack resources -> compile Java -> convert to dex -> zip (aligned) -> sign (APK Signature Scheme v2).

Flavours: test (isolated, debug-signed, empty), general (for sharing), personal (with personal/seed.json as starter data) and play (for Google Play: no website
updates and no Buy me a chai, marked by assets/store.txt). The code is in app.uruppika, which is also the Play build's name on
the phone and in the store (PLAY_PACKAGE). The general and personal builds keep the install ID they have had since 1.0
(WEBSITE_PACKAGE), so updates install over old copies. The play flavour also makes an Android App Bundle (.aab) for the Play
Console, in the format bundletool writes, signed with the same key as a JAR (the upload key).
"""
import base64
import datetime
import glob
import hashlib
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import zipfile
import zlib
from tools.release_check import identity

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.environ.get('TP_TOOLS', os.path.join(HERE, '..', 'android-tools'))
SDK = os.environ.get('ANDROID_SDK_ROOT') or os.environ.get('ANDROID_HOME')
BUILD_TOOLS = os.environ.get('TP_BUILD_TOOLS', '36.0.0')
if SDK and 'TP_TOOLS' not in os.environ:
    ANDROID_JAR = os.path.join(SDK, 'platforms', 'android-36', 'android.jar')
    AAPT2 = os.path.join(SDK, 'build-tools', BUILD_TOOLS, 'aapt2')
    D8 = os.path.join(SDK, 'build-tools', BUILD_TOOLS, 'd8')
    DX_JAR = None
else:
    ANDROID_JAR = os.path.join(TOOLS, 'android-33.jar')
    AAPT2 = os.path.join(TOOLS, 'bin', 'aapt2')
    D8 = None
    DX_JAR = os.path.join(TOOLS, 'dx.jar')
BUILD = os.path.join(HERE, 'build')
OUT = os.path.join(HERE, 'dist')
MIN_SDK = '26'
PLAY_PACKAGE = 'app.uruppika'      # the Play build's name on the phone and in the store, and the Java package
TEST_PACKAGE = 'app.uruppika.test'  # coexists with Play and website builds, never used for production
WEBSITE_PACKAGE = 'app.tillpayday'  # the install ID of the website and Personal builds since 1.0: kept, so updates install over old copies


def run(cmd, **kw):
    env = dict(os.environ)
    env.pop('JAVA_TOOL_OPTIONS', None)
    env.pop('_JAVA_OPTIONS', None)
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=env, **kw)
    if r.returncode != 0:
        print(r.stdout)
        sys.exit('FAILED: ' + ' '.join(cmd[:4]))
    return r.stdout


def java_files(root):
    out = []
    for d, _, fs in os.walk(root):
        out += [os.path.join(d, f) for f in fs if f.endswith('.java')]
    return sorted(out)


# ---------- zip with alignment ----------
def write_apk(path, entries):
    """entries: list of (name, bytes, stored). Stored entries start on a 4-byte boundary, as Android requires for resources.arsc."""
    with open(path, 'wb') as fp:
        z = zipfile.ZipFile(fp, 'w')
        for name, data, stored in entries:
            zi = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            zi.create_system = 0
            zi.external_attr = 0
            zi.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
            if stored:
                base = fp.tell() + 30 + len(name.encode('utf-8'))
                if base % 4:
                    n = 6
                    while (base + n) % 4:
                        n += 1
                    zi.extra = struct.pack('<HHH', 0xD935, n - 4, 4) + b'\0' * (n - 6)
            z.writestr(zi, data, compresslevel=9)
        z.close()


# ---------- APK Signature Scheme v2 ----------
def lp(b):
    return struct.pack('<I', len(b)) + b


def content_digest(sections):
    chunks = []
    for sec in sections:
        for i in range(0, len(sec), 1 << 20):
            c = sec[i:i + (1 << 20)]
            chunks.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(chunks)) + b''.join(chunks)).digest()


def sign_v2(unsigned, signed, key, cert):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    data = Path(unsigned).read_bytes()
    eocd = data.rfind(b'PK\x05\x06')
    assert eocd >= 0 and eocd + 22 == len(data), 'zip must end with a comment-free end record'
    cd_size, cd_off = struct.unpack('<II', data[eocd + 12:eocd + 20])
    assert cd_off + cd_size == eocd
    digest = content_digest([data[:cd_off], data[cd_off:eocd], data[eocd:]])
    alg = 0x0103  # RSASSA-PKCS1-v1_5 with SHA-256
    cert_der = cert.public_bytes(serialization.Encoding.DER)
    pub_der = cert.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signed_data = lp(lp(struct.pack('<I', alg) + lp(digest))) + lp(lp(cert_der)) + lp(b'')
    sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    signer = lp(signed_data) + lp(lp(struct.pack('<I', alg) + lp(sig))) + lp(pub_der)
    value = lp(lp(signer))
    pair = struct.pack('<QI', 4 + len(value), 0x7109871A) + value
    size = len(pair) + 8 + 16
    block = struct.pack('<Q', size) + pair + struct.pack('<Q', size) + b'APK Sig Block 42'
    new_eocd = data[eocd:eocd + 16] + struct.pack('<I', cd_off + len(block)) + data[eocd + 20:]
    with open(signed, 'wb') as f:
        f.write(data[:cd_off] + block + data[cd_off:eocd] + new_eocd)
    return hashlib.sha256(cert_der).hexdigest()


# ---------- Android App Bundle (for Google Play) ----------
BUNDLETOOL_VERSION = '1.18.3'   # the bundletool release whose format the bundle follows


def bundle_config(version):
    """BundleConfig.pb: a BundleConfig message holding only Bundletool{version}, written out as protobuf by hand."""
    v = version.encode('utf-8')
    inner = b'\x12' + bytes([len(v)]) + v          # Bundletool.version = field 2, length-delimited
    return b'\x0a' + bytes([len(inner)]) + inner     # BundleConfig.bundletool = field 1, length-delimited


def mf_line(b):
    """One manifest header, wrapped as the JAR format asks: 72 bytes a line, then lines starting with one space."""
    out, rest = b[:72] + b'\r\n', b[72:]
    while rest:
        out += b' ' + rest[:71] + b'\r\n'
        rest = rest[71:]
    return out


def sign_jar(files, out, key, cert, alias='URUPPIKA'):
    """Writes files (a list of (path, bytes)) as a zip signed the way jarsigner signs: MANIFEST.MF, a .SF and a PKCS#7 .RSA."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.serialization import pkcs7
    b64 = lambda d: base64.b64encode(hashlib.sha256(d).digest())
    head = b'Created-By: 1.0 (Uruppika build)\r\n'
    sections = [mf_line(b'Name: ' + p.encode('utf-8')) + b'SHA-256-Digest: ' + b64(d) + b'\r\n\r\n' for p, d in files]
    mf = b'Manifest-Version: 1.0\r\n' + head + b'\r\n' + b''.join(sections)
    sf = (b'Signature-Version: 1.0\r\nSHA-256-Digest-Manifest: ' + b64(mf) + b'\r\n' + head + b'\r\n'
          + b''.join(mf_line(b'Name: ' + p.encode('utf-8')) + b'SHA-256-Digest: ' + b64(s) + b'\r\n\r\n'
                     for (p, _), s in zip(files, sections)))
    sig = (pkcs7.PKCS7SignatureBuilder().set_data(sf).add_signer(cert, key, hashes.SHA256())
           .sign(serialization.Encoding.DER, [pkcs7.PKCS7Options.DetachedSignature, pkcs7.PKCS7Options.Binary,
                                              pkcs7.PKCS7Options.NoAttributes]))
    entries = [('META-INF/MANIFEST.MF', mf), ('META-INF/%s.SF' % alias, sf), ('META-INF/%s.RSA' % alias, sig)] + list(files)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for p, d in entries:
            zi = zipfile.ZipInfo(p, date_time=(2026, 1, 1, 0, 0, 0))
            zi.create_system = 0
            zi.external_attr = 0
            zi.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(zi, d, compresslevel=9)


def build_bundle(assets, res_zip, ids, dex, out, key, cert, manifest):
    """The base module of an App Bundle: resources linked again in aapt2's protobuf format, with the same resource ids."""
    proto = os.path.join(BUILD, 'proto.apk')
    run([AAPT2, 'link', '--proto-format', '-o', proto, '-I', ANDROID_JAR, '--manifest', manifest,
         '--stable-ids', ids, '-A', assets, res_zip])
    files = [('BundleConfig.pb', bundle_config(BUNDLETOOL_VERSION))]
    with zipfile.ZipFile(proto) as z:
        for n in z.namelist():
            if n.endswith('/'):
                continue
            if n == 'AndroidManifest.xml':
                files.append(('base/manifest/AndroidManifest.xml', z.read(n)))
            elif n == 'resources.pb' or n.startswith('res/') or n.startswith('assets/'):
                files.append(('base/' + n, z.read(n)))
            else:
                sys.exit('FAILED: unexpected file in the protobuf APK: ' + n)
    files.append(('base/dex/classes.dex', Path(dex).read_bytes()))
    sign_jar(files, out, key, cert)


def website_sources(package=WEBSITE_PACKAGE, test=False):
    """The manifest and resources for the website and Personal builds: the same files, with the install ID they have had since 1.0
    (WEBSITE_PACKAGE) wherever the package name is written out. The Java classes stay in app.uruppika, so the manifest names
    them in full. Returns (manifest, res folder)."""
    text = Path(HERE, 'AndroidManifest.xml').read_text(encoding='utf-8')
    pkg = text.split('package="')[1].split('"')[0]
    if pkg != PLAY_PACKAGE:
        sys.exit('FAILED: the manifest should name the package %s, not %s' % (PLAY_PACKAGE, pkg))
    d = os.path.join(BUILD, 'test-sources' if test else 'website')
    shutil.rmtree(d, ignore_errors=True)
    shutil.copytree(os.path.join(HERE, 'res'), os.path.join(d, 'res'))

    def swap(s, old, new, n, what):
        if s.count(old) != n:
            sys.exit('FAILED: the website build expected %d of %s in %s, found %d' % (n, old, what, s.count(old)))
        return s.replace(old, new)
    names = text.count('android:name=".')
    if names < 8:
        sys.exit('FAILED: the website build found too few components in the manifest')
    text = swap(text, 'package="%s"' % pkg, 'package="%s"' % package, 1, 'the manifest')
    text = text.replace('android:name=".', 'android:name="%s.' % pkg)
    text = swap(text, 'android:authorities="%s.files"' % pkg, 'android:authorities="%s.files"' % package, 1, 'the manifest')
    if test:
        text = swap(text, 'android:label="Uruppika"', 'android:label="Uruppika Test" android:debuggable="true"', 1, 'test manifest')
        text = text.replace('Uruppika: bank and payment alerts', 'Uruppika Test: bank and payment alerts')
    manifest = os.path.join(d, 'AndroidManifest.xml')
    with open(manifest, 'w', encoding='utf-8') as f:
        f.write(text)
    sc = os.path.join(d, 'res', 'xml', 'shortcuts.xml')
    s = Path(sc).read_text(encoding='utf-8')
    shortcuts = s.count('android:shortcutId=')   # every shortcut names the package once: four since 1.40
    if shortcuts < 4:
        sys.exit('FAILED: the website build found %d shortcuts in shortcuts.xml, expected at least 4' % shortcuts)
    s = swap(s, 'android:targetPackage="%s"' % pkg, 'android:targetPackage="%s"' % package, shortcuts, 'shortcuts.xml')
    with open(sc, 'w', encoding='utf-8') as f:
        f.write(s)
    return manifest, os.path.join(d, 'res')


def load_or_make_key(directory=None, create=False):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    d = directory or os.environ.get('TP_SIGNING_DIR') or os.path.join(HERE, 'signing')
    kp, cp = os.path.join(d, 'key.pem'), os.path.join(d, 'cert.pem')
    has_key, has_cert = os.path.exists(kp), os.path.exists(cp)
    if has_key != has_cert:
        raise SystemExit('Signing directory has only one of key.pem and cert.pem. Restore the matching pair; nothing overwritten.')
    if has_key and has_cert:
        key = serialization.load_pem_private_key(Path(kp).read_bytes(), None)
        cert = x509.load_pem_x509_certificate(Path(cp).read_bytes())
        if not isinstance(key, rsa.RSAPrivateKey) or key.public_key().public_numbers() != cert.public_key().public_numbers():
            raise SystemExit('Signing key and certificate do not match; nothing overwritten.')
        return key, cert
    if not create:
        raise SystemExit('Existing signing key required. Restore signing/key.pem and cert.pem (or TP_SIGNING_DIR). For a new app only: python3 build.py init-key.')
    os.makedirs(d, mode=0o700, exist_ok=True)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Uruppika (self-built)')])
    now = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now)
            .not_valid_after(now + datetime.timedelta(days=365 * 40)).sign(key, hashes.SHA256()))
    fd = os.open(kp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    with open(cp, 'xb') as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    os.chmod(kp, 0o600)
    return key, cert


def check_tools():
    need = [ANDROID_JAR, AAPT2, D8 or DX_JAR]
    missing = [str(p) for p in need if not p or not os.path.isfile(p)]
    if missing:
        raise SystemExit('Android build tools missing: ' + ', '.join(missing) + '. Set ANDROID_SDK_ROOT (API 36/build-tools 36.0.0) or TP_TOOLS.')
    for command in ('java', 'javac'):
        if not shutil.which(command):
            raise SystemExit('Java development kit missing: ' + command)

def main(flavor='general'):
    """general: starts empty, for sharing. personal: also carries personal/seed.json as starter data.
    play: like general, without website updates or Buy me a chai, and also as an App Bundle for Google Play."""
    if flavor == 'init-key':
        load_or_make_key(create=True)
        print('Signing pair ready. Keep it private and back it up.')
        return
    if flavor not in ('general', 'personal', 'play', 'test'):
        raise SystemExit('usage: build.py [general|personal|play|test|init-key]')
    version, _ = identity()
    check_tools()
    # Test never reads the developer's production key or personal seed.
    key, cert = load_or_make_key(os.path.join(BUILD, 'test-signing'), create=True) if flavor == 'test' else load_or_make_key()
    run([sys.executable, os.path.join(HERE, 'tools', 'assemble.py')])
    for d in ('gen', 'classes'):
        shutil.rmtree(os.path.join(BUILD, d), ignore_errors=True)
    os.makedirs(os.path.join(BUILD, 'gen'), exist_ok=True)
    os.makedirs(os.path.join(BUILD, 'classes'), exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

    assets = os.path.join(BUILD, 'assets-' + flavor)
    shutil.rmtree(assets, ignore_errors=True)
    os.makedirs(assets)
    shutil.copy(os.path.join(HERE, 'assets', 'index.html'), assets)
    for name in ('qr.js', 'qr-licence.txt', 'receipt-engine.js', 'ocr-license.txt', 'ocr-notice.txt'):
        shutil.copy(os.path.join(HERE, 'assets', name), assets)
    for src in sorted(glob.glob(os.path.join(HERE, 'assets', 'lang-*.json')) + glob.glob(os.path.join(HERE, 'assets', 'font-*.woff2'))):
        shutil.copy(src, assets)   # the wording in each language and the font for its script, opened only when that language is on the screen
    if flavor == 'personal':
        seed = os.path.join(HERE, 'personal', 'seed.json')
        if not os.path.exists(seed):
            raise SystemExit('personal/seed.json is missing: the personal build needs its starter data')
        shutil.copy(seed, os.path.join(assets, 'seed.json'))
    if flavor in ('play', 'test'):
        with open(os.path.join(assets, 'store.txt'), 'w') as f:
            f.write('play\n')

    manifest, res_dir = os.path.join(HERE, 'AndroidManifest.xml'), os.path.join(HERE, 'res')
    if flavor != 'play':
        manifest, res_dir = website_sources(TEST_PACKAGE if flavor == 'test' else WEBSITE_PACKAGE, test=flavor == 'test')
    custom = ['--custom-package', PLAY_PACKAGE]   # R.java goes where the Java code looks for it, in app.uruppika

    print('1/5 resources (' + flavor + ')')
    res_zip = os.path.join(BUILD, 'res.zip')
    base_apk = os.path.join(BUILD, 'base.apk')
    ids = os.path.join(BUILD, 'ids.txt')
    run([AAPT2, 'compile', '--dir', res_dir, '-o', res_zip])
    run([AAPT2, 'link', '-o', base_apk, '-I', ANDROID_JAR, '--manifest', manifest,
         '--java', os.path.join(BUILD, 'gen'), '--emit-ids', ids] + custom + ['-A', assets, res_zip])

    print('2/5 java')
    srcs = java_files(os.path.join(HERE, 'src')) + java_files(os.path.join(BUILD, 'gen'))
    out = run(['javac', '-nowarn', '-Xlint:-options', '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-bootclasspath', ANDROID_JAR,
               '-d', os.path.join(BUILD, 'classes')] + srcs)
    if out.strip():
        print(out.strip())

    print('3/5 dex')
    dex = os.path.join(BUILD, 'classes.dex')
    if D8:
        classes_jar = os.path.join(BUILD, 'classes.jar')
        with zipfile.ZipFile(classes_jar, 'w', zipfile.ZIP_DEFLATED) as jar:
            root = os.path.join(BUILD, 'classes')
            for path, _, files in os.walk(root):
                for name in sorted(files):
                    if name.endswith('.class'):
                        full = os.path.join(path, name)
                        jar.write(full, os.path.relpath(full, root))
        dex_dir = os.path.join(BUILD, 'dex')
        shutil.rmtree(dex_dir, ignore_errors=True)
        os.makedirs(dex_dir)
        run([D8, '--release', '--min-api', MIN_SDK, '--lib', ANDROID_JAR, '--output', dex_dir, classes_jar])
        if sorted(glob.glob(os.path.join(dex_dir, '*.dex'))) != [os.path.join(dex_dir, 'classes.dex')]:
            raise SystemExit('Expected exactly one classes.dex; review D8 output')
        shutil.copy(os.path.join(dex_dir, 'classes.dex'), dex)
    else:
        run(['java', '-cp', DX_JAR, 'com.android.dx.command.Main', '--dex', '--min-sdk-version=' + MIN_SDK,
             '--output=' + dex, os.path.join(BUILD, 'classes')])

    print('4/5 package')
    entries = []
    with zipfile.ZipFile(base_apk) as z:
        for n in z.namelist():
            entries.append((n, z.read(n), n == 'resources.arsc'))
    entries.insert(1, ('classes.dex', Path(dex).read_bytes(), False))
    unsigned = os.path.join(BUILD, 'unsigned.apk')
    write_apk(unsigned, entries)

    print('5/5 sign')
    final = os.path.join(OUT, 'Uruppika-%s-%s.apk' % (flavor.capitalize(), version))
    fp = sign_v2(unsigned, final, key, cert)
    print('built %s  (%.1f KB)' % (final, os.path.getsize(final) / 1024))
    print('signing certificate SHA-256: ' + fp)
    if flavor == 'play':
        aab = os.path.join(OUT, 'Uruppika-Play-%s.aab' % version)
        build_bundle(assets, res_zip, ids, dex, aab, key, cert, manifest)
        print('built %s  (%.1f KB), signed with the same key: the upload key for the Play Console' % (aab, os.path.getsize(aab) / 1024))
    return final


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'general')
