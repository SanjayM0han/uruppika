#!/usr/bin/env bash
# CI only; operates on its newly created emulator and isolated debug APK.
# No phone connection, no personal data, no production app installation.
set -euo pipefail
dir="${1:?artifact directory}"
(cd "$dir" && sha256sum -c test-apk.sha256)
shopt -s nullglob
apks=("$dir"/Uruppika-Test-*.apk)
[[ ${#apks[@]} -eq 1 ]]
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK not configured}}"
adb="$sdk/platform-tools/adb"
emulator="$sdk/emulator/emulator"
avd=uruppika-smoke
printf 'no\n' | avdmanager create avd --force -n "$avd" -k 'system-images;android-36;google_apis;x86_64'
"$emulator" -avd "$avd" -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect >build/emulator.log 2>&1 &
pid=$!
export ANDROID_SERIAL=emulator-5554
cleanup(){ "$adb" emu kill >/dev/null 2>&1 || true; kill "$pid" >/dev/null 2>&1 || true; }
trap cleanup EXIT
timeout 180 "$adb" wait-for-device
for i in $(seq 1 120); do
  [[ "$("$adb" shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] && break
  kill -0 "$pid" || { tail -60 build/emulator.log; exit 1; }
  sleep 3
done
[[ "$("$adb" shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
[[ "$("$adb" shell getprop ro.build.version.sdk | tr -d '\r')" == 36 ]]
"$adb" shell input keyevent KEYCODE_WAKEUP
"$adb" shell wm dismiss-keyguard
"$adb" install "${apks[0]}"
pkg=app.uruppika.test
"$adb" logcat -b crash -c
for i in 1 2 3; do
  "$adb" shell am force-stop "$pkg"
  "$adb" shell am start -W -n "$pkg/app.uruppika.MainActivity" | tee "build/launch-$i.txt"
  grep -q 'Status: ok' "build/launch-$i.txt"
  # The WebView's first-run bridge must actually create readable private data.
  # On subsequent launches it must be able to reopen the same file.
  for try in $(seq 1 30); do
    if "$adb" exec-out run-as "$pkg" cat files/data/core.json >build/emulator-core.json 2>/dev/null &&
       python3 -c 'import json; d=json.load(open("build/emulator-core.json")); assert isinstance(d,dict) and "daily" in d and "cards" in d' 2>/dev/null; then break; fi
    sleep 1
  done
  python3 -c 'import json; d=json.load(open("build/emulator-core.json")); assert isinstance(d,dict) and "daily" in d and "cards" in d'
  sleep 2
  "$adb" shell pidof "$pkg"
  "$adb" shell dumpsys meminfo "$pkg" >"build/emulator-memory-$i.txt"
done
"$adb" logcat -b crash -d >build/emulator-crashes.txt
if grep -Fq "Process: $pkg" build/emulator-crashes.txt; then cat build/emulator-crashes.txt; exit 1; fi
rm -f build/emulator-core.json
echo 'PASS: Android API 36 installed isolated package, loaded ledger and restarted three times without a recorded app crash.'
echo 'Emulator launch smoke: passed 3 launches; emulator timings are not physical-phone benchmarks.' >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
grep -h 'TotalTime:' build/launch-{1,2,3}.txt || true
