#!/usr/bin/env python3
"""Release packaging safeguards, no Android SDK or production signing material required."""
from pathlib import Path
import sys
import os
import shutil
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile
import struct
import hashlib
from unittest.mock import patch
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import build
from tools.release_check import identity, A
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography import x509

class Release(unittest.TestCase):
    def test_release_identity(self):
        name,code=identity()
        self.assertTrue(name and code > 0)
    def test_mismatched_version_stops_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name in ("AndroidManifest.xml","web/index.html","src/app/uruppika/BuildInfo.java"):
                dst=root/name;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy(ROOT/name,dst)
            p=root/"src/app/uruppika/BuildInfo.java"
            p.write_text(p.read_text().replace(f'VERSION = "{identity()[0]}"','VERSION = "0.0"'))
            with self.assertRaises(ValueError): identity(root)
    def test_missing_signing_pair_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(SystemExit): build.load_or_make_key(tmp)
            self.assertEqual(list(Path(tmp).iterdir()),[])
    def test_partial_pair_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"key.pem";p.write_text("preserve")
            with self.assertRaises(SystemExit): build.load_or_make_key(tmp,create=True)
            self.assertEqual(p.read_text(),"preserve")
    def test_new_key_and_same_certificate_reused(self):
        with tempfile.TemporaryDirectory() as tmp:
            a,b=build.load_or_make_key(tmp,create=True)
            c,d=build.load_or_make_key(tmp)
            self.assertEqual(a.private_numbers(),c.private_numbers())
            self.assertEqual(b.fingerprint(hashes.SHA256()),d.fingerprint(hashes.SHA256()))
            self.assertEqual(os.stat(Path(tmp)/"key.pem").st_mode & 0o777,0o600)
    def test_mismatched_certificate_refused(self):
        with tempfile.TemporaryDirectory() as a,tempfile.TemporaryDirectory() as b:
            build.load_or_make_key(a,create=True);build.load_or_make_key(b,create=True)
            shutil.copy(Path(b)/"cert.pem",Path(a)/"cert.pem")
            with self.assertRaises(SystemExit): build.load_or_make_key(a)
    def test_test_manifest_is_distinct_and_has_no_production_permission_change(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(build,"BUILD",tmp):
            mf,res=build.website_sources(build.TEST_PACKAGE,test=True)
            x=ET.parse(mf).getroot()
            self.assertEqual(x.get("package"),"app.uruppika.test")
            self.assertEqual(x.find("application").get(A+"label"),"Uruppika Test")
            self.assertEqual(x.find("application").get(A+"debuggable"),"true")
            self.assertEqual(x.find("application/provider").get(A+"authorities"),"app.uruppika.test.files")
            self.assertTrue(all(x.get(A+"name")!="android.permission.INTERNET" for x in x.findall("uses-permission")))
            for intent in ET.parse(Path(res)/"xml/shortcuts.xml").findall(".//intent"):
                self.assertEqual(intent.get(A+"targetPackage"),"app.uruppika.test")
                self.assertEqual(intent.get(A+"targetClass"),"app.uruppika.MainActivity")
            mf,_=build.website_sources()
            x=ET.parse(mf).getroot()
            self.assertEqual(x.get("package"),"app.tillpayday")
            self.assertNotEqual(x.find("application").get(A+"debuggable"),"true")
    def test_signature_payload_and_archive_integrity(self):
        # Verify the PKCS#1 signature and the v2 content digest independently of the writer.
        def field(data,offset=0):
            n=struct.unpack_from("<I",data,offset)[0];return data[offset+4:offset+4+n],offset+4+n
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            key,cert=build.load_or_make_key(tmp,create=True)
            unsigned=p/"u.apk";signed=p/"s.apk"
            build.write_apk(unsigned,[("resources.arsc",b"test",True),("classes.dex",b"sample",False)])
            build.sign_v2(unsigned,signed,key,cert)
            raw=signed.read_bytes();end=raw.rfind(b"PK\x05\x06")
            cd=struct.unpack_from("<I",raw,end+16)[0];size=struct.unpack_from("<Q",raw,cd-24)[0];start=cd-size-8
            self.assertEqual(raw[cd-16:cd],b"APK Sig Block 42")
            pair_size,pair_id=struct.unpack_from("<QI",raw,start+8)
            self.assertEqual(pair_id,0x7109871a)
            pair=raw[start+20:start+16+pair_size]
            signers,_=field(pair);signer,_=field(signers)
            signed_data,off=field(signer);signatures,off=field(signer,off)
            sigrecord,_=field(signatures);signature,_=field(sigrecord,4)
            digests,off=field(signed_data);digestrecord,_=field(digests);digest,_=field(digestrecord,4)
            certs,_=field(signed_data,off);der,_=field(certs)
            x509.load_der_x509_certificate(der).public_key().verify(signature,signed_data,padding.PKCS1v15(),hashes.SHA256())
            eocd=raw[end:end+16]+struct.pack("<I",start)+raw[end+20:]
            chunks=[]
            for region in (raw[:start],raw[cd:end],eocd):
                for offset in range(0,len(region),1<<20):
                    c=region[offset:offset+(1<<20)]
                    chunks.append(hashlib.sha256(b"\xa5"+struct.pack("<I",len(c))+c).digest())
            expected=hashlib.sha256(b"\x5a"+struct.pack("<I",len(chunks))+b"".join(chunks)).digest()
            self.assertEqual(digest,expected)
            with zipfile.ZipFile(signed) as z:
                self.assertIsNone(z.testzip());self.assertEqual(z.read("resources.arsc"),b"test")

if __name__=="__main__": unittest.main(verbosity=2)
