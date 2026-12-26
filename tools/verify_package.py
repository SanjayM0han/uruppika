#!/usr/bin/env python3
"""Check actual compiled package metadata and bundled content after apksigner."""
from pathlib import Path
import sys
import zipfile
from release_check import identity

def verify(apk, badging, flavor, bundle=None):
    version, code = identity()
    package = {"test":"app.uruppika.test","play":"app.uruppika"}[flavor]
    text = Path(badging).read_text()
    line = next((s for s in text.splitlines() if s.startswith("package:")), "")
    assert f"name='{package}'" in line and f"versionName='{version}'" in line and f"versionCode='{code}'" in line, line
    # AAPT2 36 prints minSdkVersion; older versions print sdkVersion.
    fields = set(text.splitlines())
    assert fields & {"minSdkVersion:'26'", "sdkVersion:'26'"}, "Unexpected min SDK"
    assert "targetSdkVersion:'36'" in fields, "Unexpected target SDK"
    assert "android.permission.INTERNET" not in text
    assert ("application-debuggable" in text) == (flavor == "test")
    if flavor == "test":
        assert "application-label:'Uruppika Test'" in text
    with zipfile.ZipFile(apk) as z:
        names = set(z.namelist())
        assert z.testzip() is None
        assert {n for n in names if n.endswith(".dex")} == {"classes.dex"}
        assert {"resources.arsc","AndroidManifest.xml","assets/index.html","assets/store.txt","assets/receipt-engine.js","assets/qr.js"} <= names
        assert "assets/seed.json" not in names
        assert z.read("assets/store.txt").strip() == b"play"
        assert f"const VER = '{version}'".encode() in z.read("assets/index.html")
    if bundle:
        with zipfile.ZipFile(bundle) as z:
            assert z.testzip() is None
            names = set(z.namelist())
            assert {"BundleConfig.pb","base/manifest/AndroidManifest.xml","base/resources.pb","base/dex/classes.dex","base/assets/index.html","base/assets/store.txt"} <= names
            assert "base/assets/seed.json" not in names
            assert f"const VER = '{version}'".encode() in z.read("base/assets/index.html")
    print("Verified", flavor, package, version, code, "compiled metadata and assets")

if __name__=="__main__":
    verify(*sys.argv[1:])
