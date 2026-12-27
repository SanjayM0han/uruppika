#!/usr/bin/env python3
"""Fail closed on stale release identity; usable without the Android SDK."""
import hashlib
import json
import re
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
A = "{http://schemas.android.com/apk/res/android}"

def payment(root=ROOT):
    """The UPI ID and the QR rows in the page are the pair that tools/make_qr.py made and pinned (test/qr-pin.json)."""
    page = (root / "web/index.html").read_text(encoding="utf-8")
    handle = re.search(r"upi: PLAY \? '' : '([^']+)'", page)
    code = re.search(r"^const DEV_QR = \[([^\]]*)\];$", page, re.M)
    try:
        want = json.loads((root / "test/qr-pin.json").read_text(encoding="utf-8"))["sha256"]
    except (OSError, ValueError, KeyError):
        raise ValueError("test/qr-pin.json is missing or unreadable: run tools/make_qr.py --write")
    if not handle or not code:
        raise ValueError("The UPI ID or its QR code is missing from the page")
    rows = re.findall(r"'([0-9a-f]+)'", code.group(1))
    link = "upi://pay?pa=" + handle.group(1) + "&pn=SANJAY%20MOHAN"
    if hashlib.sha256((link + "\n" + ",".join(rows)).encode("utf-8")).hexdigest() != want:
        raise ValueError("The UPI ID or its QR code changed: run tools/make_qr.py --check, then --pin if the change is meant")

def identity(root=ROOT):
    manifest = ET.parse(root / "AndroidManifest.xml").getroot()
    name = manifest.get(A+"versionName")
    code = manifest.get(A+"versionCode")
    native = re.search(r'\bVERSION\s*=\s*"([^"]+)"', (root / "src/app/uruppika/BuildInfo.java").read_text())
    web = re.search(r"\bconst VER\s*=\s*'([^']+)'", (root / "web/index.html").read_text())
    if not name or not re.fullmatch(r"\d+\.\d+", name) or not code or not code.isdigit() or int(code) <= 0:
        raise ValueError("Invalid manifest version")
    if not native or not web or name != native.group(1) or name != web.group(1):
        raise ValueError("Manifest, BuildInfo.VERSION and web VER disagree")
    if manifest.get("package") != "app.uruppika":
        raise ValueError("Production application ID changed")
    permissions = {p.get(A+"name") for p in manifest.findall("uses-permission")}
    allowed = {"android.permission.READ_SMS", "android.permission.RECEIVE_SMS",
               "android.permission.POST_NOTIFICATIONS", "android.permission.RECEIVE_BOOT_COMPLETED"}
    if permissions != allowed or manifest.get(A+"sharedUserId") is not None:
        raise ValueError("Release privacy boundary changed: review permissions and application ID")
    uses_sdk = manifest.find("uses-sdk")
    if uses_sdk is None or uses_sdk.get(A+"minSdkVersion") != "26" or uses_sdk.get(A+"targetSdkVersion") != "36":
        raise ValueError("SDK range changed: review release compatibility")
    app = manifest.find("application")
    if app is None or app.get(A+"allowBackup") != "false" or app.get(A+"usesCleartextTraffic") != "false" or app.get(A+"debuggable") == "true":
        raise ValueError("Production privacy or debugging policy changed")
    payment(root)
    return name, int(code)

if __name__ == "__main__":
    try:
        version, code = identity()
        print(f"Release source verified: {version} ({code}), Play ID, API 26–36, permissions, UPI code")
    except (ValueError, OSError, ET.ParseError) as exc:
        raise SystemExit(str(exc))
