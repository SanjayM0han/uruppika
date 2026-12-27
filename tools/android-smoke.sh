#!/usr/bin/env bash
# CI only: disposable emulator and isolated debug-signed APKs. Never personal
# data or production app. Actual device battery/startup acceptance is separate.
set -euo pipefail
dir="${1:?artifact directory}"
baseline="${2:?baseline artifact directory}"
(cd "$dir" && sha256sum -c test-apk.sha256)
(cd "$baseline" && sha256sum -c baseline.sha256)
shopt -s nullglob
apks=("$dir"/Uruppika-Test-*.apk)
[[ ${#apks[@]} -eq 1 ]]
old="$baseline/Uruppika-Test-1.60.apk"
test -f "$old"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK not configured}}"
adb="$sdk/platform-tools/adb"
emulator="$sdk/emulator/emulator"
avd=uruppika-smoke
pkg=app.uruppika.test
mkdir -p build
# avdmanager and the emulator must agree on where the device is kept. Newer command-line tools write it under
# ~/.config/.android, where the emulator does not look.
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$ANDROID_AVD_HOME"
"$emulator" -version
"$emulator" -accel-check
printf 'no\n' | avdmanager create avd --force -n "$avd" -k 'system-images;android-36;google_apis;x86_64'
"$adb" start-server
export ANDROID_SERIAL=emulator-5554
# SwiftShader replaces deprecated swiftshader_indirect; preserve acceleration.
"$emulator" -avd "$avd" -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader -accel on -cores 2 -memory 3072 -no-metrics >build/emulator.log 2>&1 &
pid=$!
cleanup(){
  local code=$?
  if ((code!=0)); then
    echo "::error::Android smoke failed (exit $code); emulator diagnostics:"
    tail -100 build/emulator.log || true
    "$adb" devices -l || true
    timeout 10 "$adb" logcat -b crash -d || true
  fi
  "$adb" emu kill >/dev/null 2>&1 || true
  kill "$pid" >/dev/null 2>&1 || true
  rm -f build/emulator-core.json build/emulator-seed-core.json build/emulator-seed-month.json build/emulator-read-month.json
}
trap cleanup EXIT
# Never wait silently on a dead emulator. Check process, ADB and boot state.
for i in $(seq 1 120); do
  kill -0 "$pid" || { echo 'Emulator process exited before boot'; exit 1; }
  if [[ "$(timeout 5 "$adb" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == 1 ]]; then break; fi
  if ((i%10==0)); then echo "Waiting for Android boot (attempt $i)"; tail -5 build/emulator.log || true; fi
  sleep 3
done
[[ "$(timeout 10 "$adb" shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
[[ "$("$adb" shell getprop ro.build.version.sdk | tr -d '\r')" == 36 ]]
"$adb" shell input keyevent KEYCODE_WAKEUP
"$adb" shell wm dismiss-keyguard
"$adb" logcat -b crash -c
launch(){
  local label=$1
  "$adb" shell am force-stop "$pkg"
  timeout 90 "$adb" shell am start -W -n "$pkg/app.uruppika.MainActivity" | tee "build/launch-$label.txt"
  grep -q 'Status: ok' "build/launch-$label.txt"
  for try in $(seq 1 30); do
    if "$adb" exec-out run-as "$pkg" cat files/data/core.json >build/emulator-core.json 2>/dev/null &&
       python3 -c 'import json; d=json.load(open("build/emulator-core.json")); assert isinstance(d,dict) and "daily" in d and "cards" in d' 2>/dev/null; then break; fi
    sleep 1
  done
  python3 -c 'import json; d=json.load(open("build/emulator-core.json")); assert isinstance(d,dict) and "daily" in d and "cards" in d'
  sleep 2
  "$adb" shell pidof "$pkg"
  "$adb" shell dumpsys meminfo "$pkg" >"build/emulator-memory-$label.txt"
}
check_dummy(){
  "$adb" exec-out run-as "$pkg" cat files/data/core.json >build/emulator-core.json
  "$adb" exec-out run-as "$pkg" cat files/data/m-2026-12.json >build/emulator-read-month.json
  python3 - <<'PY'
import json
c=json.load(open('build/emulator-core.json'))
m=json.load(open('build/emulator-read-month.json'))
assert c['daily']==777 and c['x']['tools']['smart']['landscape']=='coast'
assert any(t['id']=='rc-smoke-1' and t['a']==43 for t in m['items'])
PY
}
# Check fresh install of the candidate, then remove only this disposable test
# package before performing the in-place upgrade from the pinned baseline.
timeout 90 "$adb" install "${apks[0]}"
launch fresh
"$adb" uninstall "$pkg"
timeout 90 "$adb" install "$old"
launch baseline-fresh
"$adb" shell am force-stop "$pkg"
python3 - <<'PY'
import json
from pathlib import Path
c=json.load(open('build/emulator-core.json'))
c['daily']=777
c.setdefault('x',{}).setdefault('tools',{})['smart']={'landscape':'coast','focus':True,'suggestions':False}
Path('build/emulator-seed-core.json').write_text(json.dumps(c))
Path('build/emulator-seed-month.json').write_text(json.dumps({'items':[{'id':'rc-smoke-1','d':'2026-12-10','t':1796900000000,'c':'food','a':43,'n':'CI sample','m':'cash'}]}))
PY
"$adb" shell -T "run-as $pkg sh -c 'cat > files/data/core.json'" <build/emulator-seed-core.json
"$adb" shell -T "run-as $pkg sh -c 'cat > files/data/m-2026-12.json'" <build/emulator-seed-month.json
launch baseline-sample
check_dummy
timeout 90 "$adb" install -r "${apks[0]}"
"$adb" shell dumpsys package "$pkg" | grep -F 'versionName=1.61'
for i in 1 2 3; do launch "upgrade-$i"; check_dummy; done
"$adb" logcat -b crash -d >build/emulator-crashes.txt
if grep -Fq "Process: $pkg" build/emulator-crashes.txt; then cat build/emulator-crashes.txt; exit 1; fi
echo 'PASS: Android API 36 fresh install, same-signer 1.60 to 1.61 upgrade, dummy balance/landscape/spend retained, three restarts and no recorded app crash.'
echo 'Emulator fresh install and upgrade passed. Launch/memory samples are emulator-only, not physical battery/startup benchmarks.' >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
grep -h 'TotalTime:' build/launch-*.txt || true
