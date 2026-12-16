#!/usr/bin/env python3
"""Looks inside a built APK without trusting the tools that made it: lists the code's classes,
every outside class and method the code can call, and every web address in its strings."""
import struct, sys, zipfile

DENY = ('Ljava/net/', 'Ljavax/net/', 'Lorg/apache/http', 'Ljava/lang/Runtime;', 'Ljava/lang/ProcessBuilder;', 'Ldalvik/system/', 'Ljava/lang/reflect/',
        'Landroid/telephony/SmsManager;', 'Landroid/net/ConnectivityManager;', 'Landroid/net/http/', 'Landroid/app/DownloadManager;', 'Landroid/webkit/CookieManager;',
        'Landroid/accounts/', 'Landroid/location/', 'Landroid/hardware/', 'Landroid/media/', 'Landroid/bluetooth/', 'Landroid/nfc/', 'Ljava/nio/channels/')

def uleb(b, o):
    r = s = 0
    while True:
        c = b[o]; o += 1
        r |= (c & 0x7f) << s; s += 7
        if c < 0x80: return r, o

def read_dex(b):
    assert b[:4] == b'dex\n', 'not a dex file'
    (ss, so, ts, to, ps, po, fs, fo, ms, mo, cs, co) = struct.unpack_from('<12I', b, 56)
    strings = []
    for i in range(ss):
        off = struct.unpack_from('<I', b, so + 4 * i)[0]
        _, o = uleb(b, off)
        e = b.index(b'\0', o)
        strings.append(b[o:e].decode('utf-8', 'replace'))
    types = [strings[struct.unpack_from('<I', b, to + 4 * i)[0]] for i in range(ts)]
    methods = []
    for i in range(ms):
        c, p, n = struct.unpack_from('<HHI', b, mo + 8 * i)
        methods.append((types[c], strings[n]))
    classes = [types[struct.unpack_from('<I', b, co + 32 * i)[0]] for i in range(cs)]
    return strings, types, methods, classes

def main(apk, pkg):
    z = zipfile.ZipFile(apk)
    dexes = [n for n in z.namelist() if n.endswith('.dex')]
    assert dexes == ['classes.dex'], dexes
    strings, types, methods, classes = read_dex(z.read('classes.dex'))
    own = 'L' + pkg.replace('.', '/') + '/'
    stray = [c for c in classes if not c.startswith(own)]
    print('classes in the app: %d, all inside %s: %s' % (len(classes), pkg, not stray))
    if stray: print('  UNEXPECTED classes:', stray)
    ext = {}
    for c, n in methods:
        if not c.startswith(own): ext.setdefault(c, set()).add(n)
    bad = sorted(c for c in set(types) if c.startswith(DENY))
    print('outside classes the code refers to: %d' % len(ext))
    for c in sorted(ext): print('  %s: %s' % (c[1:-1].replace('/', '.'), ', '.join(sorted(ext[c]))))
    urls = sorted(s for s in strings if '://' in s or s.startswith('www.'))
    print('addresses in strings:', urls)
    print('network, shell, reflection, code-loading, SMS-sending or sensor classes referenced:', bad if bad else 'none')
    ok = not stray and not bad and all(u.startswith(('file:///android_asset/', 'content://sms/')) for u in urls)
    print('RESULT:', 'clean' if ok else 'NEEDS REVIEW')
    return 0 if ok else 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'app.tillpayday'))
