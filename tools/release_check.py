#!/usr/bin/env python3
"""Fail closed on stale release identity; usable without the Android SDK."""
import re
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
A = "{http://schemas.android.com/apk/res/android}"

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
    return name, int(code)

if __name__ == "__main__":
    try:
        version, code = identity()
        print(f"Release source verified: {version} ({code}), Play ID, API 26–36, permissions")
    except (ValueError, OSError, ET.ParseError) as exc:
        raise SystemExit(str(exc))
