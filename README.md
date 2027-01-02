<img src="artwork/Uruppika-Logo.svg" width="88" height="88" alt="The Uruppika icon: a white U on navy with a gold coin">

# Uruppika

Uruppika is an Android app that shows one number: what you can spend today so that your salary lasts until payday. It reads
the transaction SMS your bank and cards send, and logs each spend, each amount coming in and each card bill for you.

- **Get it on Google Play:** https://play.google.com/store/apps/details?id=app.uruppika
- **Website:** https://sanjaymohan.pages.dev/uruppika/
- **Privacy policy:** https://sanjaymohan.pages.dev/uruppika/privacy/

## Why the code is public

Uruppika asks to read your SMS, so you should not have to take its word for what it does with them. Everything is here to check:

- **No internet permission.** `AndroidManifest.xml` lists every permission the app asks for. `android.permission.INTERNET` is
  not one of them, so Android itself stops the app from sending anything anywhere.
- **What it keeps from a message.** `src/app/uruppika/SmsParser.java` reads one SMS and returns null for anything that is
  not from a business sender or carries no amount, and otherwise what kind of money message it is, with the amount, the account
  or card ending and the place. `SmsReceiver.java` (new messages) and `SmsReader.java` (the inbox scan) keep only those
  results, not the messages themselves.
- **Where data lives.** In the app's own storage on the phone (`Store.java`), and in backup files only when you make them.

The interface is one page, `web/index.html`, shown in a WebView with a little Java for SMS, notifications, reminders and files.

## What is where

| Path | What it is |
|---|---|
| `web/index.html` | The main interface and its logic. `tools/assemble.py` adds the font and writes `assets/index.html`. |
| `web/performance.js` | The sums behind Home's notices kept to what is needed, and one frame or one timer for work that used to repeat. Bundled by `tools/assemble.py`. |
| `web/budget-tools.js` | Optional plans, travel amounts, record keeping and comparisons, bundled by `tools/assemble.py`. |
| `web/receipt.js`, `web/ocr/` | Review form and offline English receipt recognition. The build packages the model and WebAssembly in a separate script loaded on demand. |
| `web/interface.css`, `web/interface.js` | Home's card and its picture, the three buttons, the last seven days, and Tools in categories with its search. Bundled by `tools/assemble.py`. |
| `src/app/uruppika/SmsParser.java` | Reads one bank SMS and says what it is. Pure Java, tested on the desktop. |
| `src/app/uruppika/Logic.java` | Notification wording, "left today", reminders, the Sunday summary, the low-balance check. Pure Java, tested on the desktop. |
| `src/app/uruppika/PayNotif.java` | Reads one payment-app notification and says whether it is a payment. Pure Java, tested on the desktop. |
| `src/app/uruppika/NotifListener.java` | Receives notifications once the user allows it, and hands the payment apps' ones to `PayNotif`. |
| `src/app/uruppika/Backup.java` | The weekly backup file, written to the chosen folder and read back. |
| `src/app/uruppika/JsonCheck.java` | The check a backup passes before it is written: well-formed, and with a backup's outline. |
| `src/app/uruppika/Rules.java` | The user's own corrections to how messages are read, applied as messages arrive. Pure Java, tested on the desktop. |
| `src/app/uruppika/Crypt.java` | The password on a backup file. Pure Java, tested on the desktop. |
| `src/app/uruppika/Sheets.java` | Reads a bank statement file (.xlsx, .xls, an HTML table, text) into rows. Pure Java, tested on the desktop. |
| `src/app/uruppika/Pdf.java` | Reads a PDF statement into lines of phrases, with no library. Pure Java, tested on the desktop. |
| `src/app/uruppika/Tx.java` | The notifications and the widget in Malayalam, Hindi and Tamil. Pure Java, tested on the desktop. |
| `tools/gen_ml.py`, `tools/lang/` | The wording in each language; the generator writes `web/lang-keys.json` and `web/lang-<code>.json`, which `tools/assemble.py` copies beside the page. |
| `web/viewer.html` | The backup viewer for a computer. `tools/assemble.py` puts it inside the page, which saves it as a file. |
| `src/app/uruppika/*.java` | The rest: the screen and app lock, the SMS listener, the two home-screen widgets, alarms, storage, crash notes. |
| `signing/` | The key that signs your APK. `build.py` makes one the first time you build. It is not in this repository: see Signing below. |
| `test/` | Sample bank messages, a pretend inbox, invented starting data (`sample-data.json`), and browser tests that drive the page with a stand-in phone. |
| `build.py` | Builds and signs the APK without Gradle. |
| `res/drawable/ic_launcher_fg.xml`, `ic_launcher_mono.xml`, `res/mipmap-anydpi-*/` | The app icon: the mark on the app's navy, and a one-colour version for themed icons on Android 13 and later. |
| `artwork/` | The icon as an editable SVG, a 1024 px PNG, and the 512 px square used for the store listing. |

## Code from others

`web/qr.js` is [jsQR](https://github.com/cozmo/jsQR) 1.4.0, made smaller and otherwise
unchanged. It reads the QR code in a picture for Scan to pay, and is used under the Apache License 2.0, kept beside it as
`web/qr-licence.txt` and carried in the app. The offline receipt reader uses Tesseract.js Core 7.0.0 and the English tessdata_fast
model under Apache 2.0. See [the OCR notices](web/ocr/NOTICE.txt) and [licence](web/ocr/LICENSE).
The application's own code remains under the MIT licence.

## Trying the money tools

Open **Tools** and look under **Plan ahead** or **Keep track**. Existing backups start with no plans,
reward rules, travel currency or refund reminders selected. The new settings live in `core.x.tools`.

- A recovery plan spreads today's excess over the next 3, 5 or 7 days. Flexible limits redistribute
  the sum of daily limits from today until the next payday. Saving a new daily limit ends both schedules.
  A 3, 7 or 15 day salary delay is a forecast only.
- Set a reward percentage, eligible category and optional monthly cap per credit card. Estimates use
  recorded purchases in the calendar month. The bank's actual reward rules can differ.
- A refund reminder appears on Home and follows the phone's money to-do or morning brief settings.
  Marking it received only closes the reminder. Reconciliation changes the recorded balance after confirmation.
- Spending detective compares the last seven days with the previous four weeks. Round-ups use eligible
  spending this month. Confirm only after saving the money yourself. The app never initiates a transfer.
- Travel mode uses the rate you provide for Home's amount box. Enter the amount separately from the note.
  Check the converted value before logging. The home currency stays unchanged.
- Scan an English receipt or paste its text, correct the fields, then review the single spend before saving.
  Item lines are for checking only. Camera and image picker access use the existing photo bridge.
- Purchase impact sets a price against today's limit and what is left to spend until payday, and shows it as
  time at work from the salary and the hours worked in a week. It logs nothing. A goal is only named when the
  price is more than what is left.
- A reviewed receipt with the day and amount of a spend already logged is offered to that spend. Attaching it
  marks the spend and adds no second one.
- Cashback check sets what a reward rule gives for each of the three months before this one against credits
  dated after that month. Last month's is shown as still to come. Bank statement cycles can differ.
- Financial calendar puts payday, bills, savings, card dates, return deadlines and expected reimbursements in one
  agenda. A future statement date is called an estimate. The calendar on the Bills tab is still there.
- Shopping returns and Work reimbursements are trackers. A return, a claim and a repayment add no spend and change
  no account, wallet or cash figure. A return shows on Home from two days before its last day.
- Transaction history keeps up to ten earlier sets of values for an edited spend. Restoring one changes that spend
  only and adds no second one. Edits made before 1.58 are not in it.
- Merchant recognition groups the descriptions you confirm under one name. The description, category and amount of
  each spend stay as stored.
- Cash reconciliation compares cash you counted with the last count, withdrawals and cash payments since. Confirming
  makes the count the cash in hand and adds no expense or income. A cash spend logged later but dated before a count
  is taken to be in that count.
- Spending outlook gives an estimate only when at least 12 of the last 14 days are recorded. A day with nothing
  logged is unknown, not zero.
- Customize Home moves or hides the optional parts of Home and chooses the picture on the card. With amounts hidden
  the card and its picture are neutral.
- A backup picked for restoring can be checked first. The check reads the file and changes nothing.
- Hold a spend for its actions, which include **Track a refund**. A sideways swipe on a spend changes tab, as
  anywhere else. Hold the daily balance, or tap the line under it, for the day in figures.
  Double-tap a scrolled tab to go to the top, swipe a monthly chart to change months, or long-press the
  Android app icon and choose **Quick actions**. That shortcut keeps the id it had as Ask, so one already
  pinned to a home screen goes on working.

Run `python3 tools/assemble.py` before `node test/ledger-run.js`. The test page generates a sample
receipt in memory and runs the bundled engine. On Android also check camera return, low-memory recovery,
launcher actions, notification delivery, dark mode and widget rollover before release.

## Build

Needs Java 17+, Python 3 with `cryptography`, and the official Android SDK with platform 36 and build-tools 36.0.0 (set `ANDROID_SDK_ROOT` or `ANDROID_HOME`). The SDK build uses aapt2 and D8. The previous `TP_TOOLS` layout with `android-33.jar`, `bin/aapt2` and `dx.jar` remains supported. See [release checklist](docs/release-checklist.md).

```sh
sdkmanager "platforms;android-36" "build-tools;36.0.0" "platform-tools"
python3 tools/release_check.py
python3 build.py test         # isolated Uruppika Test APK; disposable key, does not replace the Play or General app
python3 build.py general      # with existing signing key; General APK
python3 build.py play         # with existing signing key; Play APK and AAB
```

The builder regenerates assets automatically, rejects mismatched native/web/manifest versions, and refuses release signing without the existing matching key/certificate pair. `python3 build.py init-key` is for a genuinely new app only; do not use a new key for a Play update. Keep the key under `signing/` or set `TP_SIGNING_DIR` privately.

GitHub Actions validates source, tests and builds both an isolated phone-testing APK and a disposable-key Play package/bundle. Only the isolated APK and its checksum are uploaded as workflow artifacts; **nothing is published to Google Play**. The test APK uses `app.uruppika.test` and is debug-enabled, so use sample data. Test APKs from different CI runs may have different certificates and cannot necessarily upgrade one another. Do not uninstall the production app to install a test APK.

For an update, raise `android:versionCode` and synchronize `android:versionName`, `BuildInfo.VERSION` and the web `VER`. Run `python3 test/release-test.py` to check release safeguards without a phone.

**The Play build.** It is the General build with `assets/store.txt` saying `play`. The app reads that file (`BuildInfo.play`) and
tells the page (`store` in `info()`), which then leaves out what Google Play does not allow: the website's download page for new
versions (Settings > Updates, the Tools row, the Ask answer) and Buy me a chai with its UPI code. Shared cards and Share Uruppika
point to the Play listing instead of the website. Its package name is `app.uruppika` (`PLAY_PACKAGE` in `build.py`), the same as
the Java code's, so on a phone and in the store it is a separate app from the General build, which the website
offered until the app was on Google Play. That one keeps the install ID it has had since 1.0, `app.tillpayday` (`WEBSITE_PACKAGE`), so it keeps updating over old installs: `build.py` writes its manifest
with that ID, the classes named in full and the file provider's own address, and the shortcuts pointing at it. The `.aab` is built without bundletool: the resources are linked a second time in aapt2's protobuf
format (with the same resource ids), laid out as bundletool's base module, given a `BundleConfig.pb` naming bundletool 1.18.3,
and signed as a JAR with the key in `signing/`, which is then the upload key. The app targets Android 16 (API 36) as declared by the manifest; it still runs from Android 8 (API 26).

## Test

```
javac --release 8 -d build/jvm src/app/uruppika/SmsParser.java src/app/uruppika/Logic.java src/app/uruppika/PayNotif.java src/app/uruppika/Tx.java \
      src/app/uruppika/Rules.java src/app/uruppika/Crypt.java src/app/uruppika/Sheets.java src/app/uruppika/Pdf.java \
      src/app/uruppika/Store.java src/app/uruppika/JsonCheck.java test/*.java
java -cp build/jvm ParserTest test/sms-cases.txt      # 132 sample bank messages
java -cp build/jvm LogicTest                          # notification and reminder wording, the widget's taps, which backups a day keeps
java -cp build/jvm StoreTest                          # saves that are whole or not at all, a stopped save undone, the widget's list, a damaged file set aside (in a temporary folder)
java -cp build/jvm JsonCheckTest test/json-cases.txt  # the check a backup passes before it is written, against 631 cases from tools/gen_json_cases.js
java -cp build/jvm ExtraTest                          # balances, payment-app notifications, Sunday summary, low balance, statement files
for f in inbox inbox-later inbox-13 inbox-13b inbox-13c inbox-14 inbox-15 inbox-15b inbox-15c inbox-16 inbox-17 inbox-17b inbox-18 inbox-18b inbox-19; do java -cp build/jvm ScanSim test/$f.txt > build/$f.json; done
for f in stmt.xlsx stmt.xls stmt.csv table.xls; do java -cp build/jvm StmtSim test/files/$f > build/stmt-${f/./-}.json; done   # statement files as the phone reads them
javac --release 8 -cp ../android-tools/android-33.jar -d build/jvm2 src/app/uruppika/Store.java src/app/uruppika/Backup.java \
      src/app/uruppika/Logic.java src/app/uruppika/SmsParser.java src/app/uruppika/Crypt.java src/app/uruppika/JsonCheck.java test/pkg/ComposeTool.java   # lets the page test restore a weekly backup file
node test/web-test.js                                 # the page, with a stand-in phone (needs Playwright)
node test/cur-test.js                                 # currencies, a second currency and money sent home
node test/v120-test.js                                # sums, sub-categories, splits, repeating spends, money I owe, the month view and reports
node test/v121-test.js                                # solo, couple and family: ours and mine, the update, who owes whom, goals, pocket money
node test/v122-test.js                                # limits that carry over, needs and wants, emergency fund, renewals, about and support
node test/v123-test.js                                # the basics only, and the month card
node test/v124-test.js                                # a trip split with friends
node test/v125-test.js                                # tax regime, calculators, gratuity, PF
node test/v126-test.js                                # another app's export, price book, donations, KSEB bill
node test/v127-test.js                                # the shopping list
node test/v128-test.js                                # PDF bank statements
node test/v129-test.js                                # Hindi and Tamil
node test/v130-test.js                                # Settings in its new order, the chai page, Home's shortcuts, finding a tool
node test/v131-test.js                                # Tools as the fifth tab, Settings as a list, the version card
node test/v132-test.js                                # the QR for Buy me a chai, About and support
node test/v133-test.js                                # Android 16, and the build for Google Play
node test/v134-test.js                                # the privacy policy, the question before SMS access
node test/v135-test.js                                # asking before a changed form closes, app alerts and the layout switch on Home
node test/v136-test.js                                # is everything connected, money that left with no message, scan to pay, Ask in Hindi and Tamil
node test/v137-test.js                                # languages read from their own files, the two monthly reminders, about the developer
node test/v138-test.js                                # a backup to Google Drive, the fonts as files, more answers from Ask in Hindi and Tamil
node test/v139-test.js                                # the Basics or Everything switch, the card and list for what to connect, a month's likely doubles
node test/v140-test.js                                # days and habits, the challenge, the Month view's new lines, the widget's quick spends, the family board
node test/v140-lang.js                                # every new 1.40 screen in Malayalam, Hindi and Tamil: English left over, dates, text that runs over
node test/v141-test.js                                # nothing asked of the battery unless a stop was measured, one answer for the same payee, the January notice, names in full
node test/v142-test.js                                # the day's card and the bar that shows what is left, the date beside four buttons, tab labels, the shortcuts sheet, Settings said once
node test/v143-test.js                                # lines that had stayed in English, long names in full, the Spends log a part at a time, tap areas, no Source code button
node test/v144-test.js                                # touch: hold a spend, pull down to check messages, swipe a month, the bills calendar ahead, two taps on the day's note
node test/v145-test.js                                # press and hold in more places: a Log again chip, Log spend, a category, a bill, a calendar day, money in, an account, a wallet
node test/v146-test.js                                # the bills calendar ahead: a chitty after its last instalment, a day picked in a later month
node test/v147-test.js                                # odd entries that do not stop the app, a file that cannot be read and the ways on, restore with entries left out, amounts, the widget's list
node test/v148-test.js                                # the forecast on payday, swipes on a spend, the preview, the money tools and what they save, a receipt read from text and from a photo, travel mode
node test/v149-test.js                                # Home as it opens, the box behind Log spend, Tools in categories and its search, the card through the day, the streak, the icon's files
node test/v150-test.js                                # where Home stands after a spend, the card hint, receipts at home and in travel mode, Spending detective's seven days
node test/v151-test.js                                # Purchase impact's figures, a receipt that finds the spend it belongs to, Cashback check against credits, all in four languages
node test/v164-test.js                                # the fixes of 1.64: a loan noted as income and a later credit of the same amount, three decimals kept in what is carried beside a balance
node test/v163-test.js                                # the fixes of 1.63: a loan message for money already noted, a spend that names its account and the messages joined to it, one write for a spend and its account, a full list of moves
node test/v162-test.js                                # money noted by hand reaching its balance: income and where it went, the bank's own message for it, money paid back, borrowed and moved, a place added from the form, gift cards, in four languages at 320 px
node test/v161-test.js                                # the fixes of 1.61: bills over a month change, repeating spends behind a form, hidden amounts, larger text at 320 px in four languages, long names, large amounts
node test/v158-test.js                                # the tools of 1.58, the update from 1.51, trackers that must move no money, and Malayalam, Hindi and Tamil on each new screen at 320 px
node test/outlook-test.cjs                            # the sums of Spending outlook and the picture on the card, without a browser
node test/performance-test.cjs                        # the same duplicate notices as before on small and large histories, medians for recent categories only, one frame and one timer for a burst
node test/landscape-test.cjs                          # the six landscapes, the daily turn by date across a leap day and a new year, a kept choice, and a safe default for an unknown one
node test/ledger-run.js                               # saves, restores, amounts, wallets, repeating spends and the widget under failure (builds and opens the pages of test/ledger-test.cjs)
node test/money-test.cjs                              # amounts, currency signs, rates, similar payments and cashback checks as plain functions (also run by ledger-run.js)
node test/ui-layout.js                                # Home, the forms, Settings, Tools, the swipes and reduced motion in four languages at four widths
node test/sweep.js                                    # every screen, sheet and tool in four languages: English left over, cut titles, tap targets under 40 px, text off the screen, also at the two larger text sizes on a 320 px phone
```

## Adding a bank format

On the phone, a message read wrongly can be put right with Fix in Settings, "See how messages were read", with no new build.
To make a format built in: open that screen and copy the ones not logged.
Add each as a line in `test/sms-cases.txt` with what it should be read as, run `ParserTest`, and adjust the patterns in `SmsParser.java` until it passes.

## Adding a payment app's notification format

In the same screen, the "Apps" tab lists the payment-app and bank-app notifications that were read and what was made of each. Copy the
skipped ones, add them to `test/ExtraTest.java`, and adjust `PayNotif.java`.

## Adding a bank's app

A bank app is recognised by its package name. One that is not can be ticked in Settings, "Choose the apps to read", with no new build.
To make it built in, add its package name and the name to show to `BANKS` in `PayNotif.java` (lower case), with a check in `test/ExtraTest.java`. Lines in a test inbox whose sender is `app:<package name>` are
read as that app's alerts by `ScanSim`, and reach the page tests under `bank`.

## Signing

`build.py` signs with the key in `signing/key.pem`, and requires the existing matching certificate. For a new application only, initialize a key explicitly with `python3 build.py init-key`. Keep that folder to
yourself: whoever has the key can sign an update that installs over the app.

An app you build yourself is signed with your own key, so Android will not install it over Uruppika from Google Play or an
APK from the website, and the APK will not match those byte for byte (Google Play signs its copies with its own key). Uninstall the other
copy first, after taking a backup from Settings, Backup and export.

The `personal` flavour in `build.py` is the author's own build. It needs a file of his own starter data that is not in this
repository, so use `general` or `play`.

## Install

`adb install -r dist/Uruppika-General-<version>.apk`

## Licence

The code is under the MIT licence: see `LICENSE`. The font is Anek Latin, under the SIL Open Font License (`fonts/OFL.txt`).

## Contact

Sanjay Mohan, Kollam, Kerala. Bugs and ideas: support.uruppika@gmail.com, or open an issue.

The version history is in `CHANGELOG.md`.
