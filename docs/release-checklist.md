# Uruppika 1.63 — release gate

Version name 1.63, code 64; Google Play ID app.uruppika, website ID app.tillpayday, isolated test ID app.uruppika.test; min SDK 26, target SDK 36. The version, permissions and identity are checked by tools/release_check.py. No internet permission is added.

## Automated

- Run the Android release candidate workflow on the PR. Native tests, packaging and APK signature checks must pass.
- Download only the Uruppika-phone-test artifact and verify its SHA-256. It is an isolated debug-enabled APK, not a Play upload. CI uses a fresh test certificate; leave production installations and their data alone.
- Run the full browser ledger suite and responsive UI suite. A browser mock does not prove native storage permissions, camera/SMS/notification plumbing, or Android rendering.
- The CI Android 16 smoke job installs only isolated debug APKs on a disposable emulator if hardware acceleration is available, checks a prior 1.62 test install, in-place same-signer update, dummy settings and spend survival, launch/memory samples and crash logs. A skipped runner is not a device-test pass.
- Verify the Play APK/AAB compiled metadata and JAR signature. The workflow validates with a disposable key, uploads no production APK/AAB and never publishes.

## Device acceptance (unverified until a tester records results)

Use sample data in Uruppika Test; do not grant both test and production SMS/notification access if it would duplicate alerts. Never uninstall production to resolve a signing conflict. For each check record phone model, Android/WebView version, build, outcome and screenshots with sensitive data removed.

| Check | Acceptance criteria |
|---|---|
| Fresh install, cold launch, force-stop/reopen | Launch succeeds; version shows 1.63; no crashed screen. |
| Spend and undo | Correct balance; Home returns to top; selected vista shrinks then restores; no duplicate entry. |
| Six vistas and rotation | Tap Landscape on Home. Backwaters, Tea hills, Coastline, Paddy fields, Waterfalls and Forest trails select and persist; Change daily rotates on the next local date, independent of spending. Hide amounts neutralizes scene; reduced motion respects settings. |
| Accessibility | 320px/large text; touch targets, TalkBack, Malayalam/Hindi/Tamil and dark/light; no clipped actions. |
| SMS and notifications | Explicit permission only; sample notifications match correct transaction; denial/revocation keeps logging usable. |
| Receipt and statement | Dummy INR receipt in AED travel mode; correct amount/currency; duplicates suggested, not silently created. Camera denial and cancelled scans recover. |
| Widgets, shortcuts, alarms | Tap opens expected screen; widget after restart; daily reminder on/off; midnight rollover. |
| Backup provider | Save encrypted backup to a chosen local folder; wrong password fails; correct password restores dummy records and vista; damaged or truncated file does not alter ledger; verified auto backup does not delete prior good copy if the write fails. |
| Upgrade | With the actual previous release and same signing certificate, create a backup, then update in place using a Play internal test track or matching-signer APK. Verify balances, all months, cards, bills, language, landscape, queued expenses and restore. Do not test production updates with an isolated CI APK. |
| Performance | Compare 1.62 and 1.63 on the same phone with equivalent dummy ledgers, power mode, WebView and brightness. Record at least 20 cold launches (first launch separately), median and p95; warm resume; memory before/after 30 tab switches and 10 log/undo cycles; scrolling and landscape under battery saver. Background for ≥30 min, verify due reminders/alerts, no duplicate logging, then compare Android battery usage over the same observation interval. No device-performance claim until measured. |
| Play Console | Confirm version code exceeds the highest uploaded version, package and upload certificate match, SMS/notification use declarations and Data safety reflect actual behavior, internal track and pre-launch reports pass. |

Optional developer-only USB test commands (requires Android SDK platform-tools installed with USB debugging authorized):
```sh
adb install path/to/Uruppika-Test-1.63.apk
adb shell am start -W -n app.uruppika.test/app.uruppika.MainActivity
adb shell dumpsys meminfo app.uruppika.test
adb shell dumpsys package app.uruppika.test
```

Do not perform destructive storage or clear-data tests on an installation containing real expenses. Sign the **actual Play AAB** with the existing upload key in a private environment: set ANDROID_SDK_ROOT, make the existing key.pem and cert.pem available privately under signing/ (or TP_SIGNING_DIR), then run python3 build.py play. Do not generate or upload a new production key for an existing listing.


## Play Console (account-side verification still required)

As of 26 December 2026, the published Google Play target requirement for ordinary app updates is Android 16 / API 36 (https://support.google.com/googleplay/android-developer/answer/11926878). Source and compiled package gates verify this target; the Console must still accept the actual production AAB. Verify the version code is unused and above every existing track, the real upload certificate matches, and the SMS permissions declaration (https://support.google.com/googleplay/android-developer/answer/9214102), Data safety, privacy policy, content rating, and pre-launch report are current. Do not assume permission approval from a successful local build. Use internal testing first. No publication should happen until release gates pass.

The emulator samples are infrastructure checks, not phone battery or startup benchmarks. A physical phone must be connected and explicitly authorised for USB debugging; only use dummy data in the test package. Record measurements against the same device/configuration and a same-signer upgrade. Never reset battery stats or clear production app data.
