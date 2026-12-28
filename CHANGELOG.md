# Changes

What each version added, newest first. The app was called Till Payday in 1.0 and Kaasu in 1.1.

## New in 1.64

Two things put right that the review of 1.63 found. No permission was added. The app still has no internet permission.

**A loan noted as income**
- When the bank's loan message is matched to an income entry noted by hand into that account, the entry becomes that
  message's entry, as it does for an ordinary credit. Before, only its place was cleared, so another credit of the same
  amount within a day could take the entry over and got none of its own.

**Currencies with three decimals**
- What is carried beside a wallet's or cash's set balance is read back as it was written. Before, it was rounded to two
  decimals when the data was read, which lost the third decimal of KWD, OMR and BHD.

**How it is kept**
- Nothing stored changes on update.

**Tests**
- `test/v164-test.js` covers it: the update changing no figure, a loan noted as income followed by a credit of the same
  amount on the same day and the next, money borrowed settled as before, the carried amount in KWD through a save, a
  reopen and a full list of moves, odd stored values, and what someone coming from 1.63 is told in four languages on a
  320 px phone at the largest text.
- The release check on GitHub builds the released 1.63 as its baseline and tries the in-place update from it.

## New in 1.63

Four things put right in how balances noted by hand are kept. All four were found in the review of 1.62. No
permission was added. The app still has no internet permission.

**A loan the bank pays out**
- Money noted as borrowed into a bank account was added a second time when the bank's loan message arrived without
  a stated balance. The message now settles the note: what is owed stays, and the account goes up once. A loan noted
  as income into the account is counted once too; the entry stays as a record.

**A spend that names the account it was paid from**
- What was said by hand stands until the bank's own message for that account is joined to the spend. A payment
  app's notification, a card's message or a message that names no account no longer gives the account its money back.
- A spend that names one account is not joined to another account's bank message of the same amount. That message is
  logged as its own spend. When Home says the two may be one payment, "Keep one" keeps one spend and the bank's
  message says which account it left.
- A part split off a spend, and someone's share of it, no longer take from the account a second time.

**Saving**
- A spend and the account figure it moves are saved in one write, so a failed save cannot keep one without the other.

**A full list of moves**
- When the list of moves passes 400 and the oldest is dropped, what it added to or took from a wallet, an account
  kept by hand or cash is carried beside the balance that was set, with its sign. Before, money that had left could
  come back. Setting the balance by hand clears it.

**How it is kept**
- Nothing stored changes on update. A 1.62 spend that named an account and was matched to a notification or a card's
  message takes from that account again, which is the right figure.
- `pfTold(it)` says whether the bank's own message for the account a spend names has been joined to it. A wallet and
  cash can carry `c`, the signed sum of entries dropped from a full list since the balance was set.

**Tests**
- `test/v163-test.js` covers it: the update changing no figure, a loan message for money already noted, each kind of
  message joined to a spend that names its account, a split and a share, "Keep one", the writes made by a spend, its
  removal and Undo, a full list of moves, and what someone coming from 1.62 is told in four languages on a 320 px
  phone at the largest text.
- The release check on GitHub builds the released 1.62 as its baseline and tries the in-place update from it.

## New in 1.62

Money noted by hand now reaches the balance it belongs to. Before, income added by hand only joined the list of what
came in, and money paid back, borrowed or moved had no balance to go to. No permission was added. The app still has
no internet permission.

**Income**
- Add income asks where the money went: a bank account, a wallet, a gift card, Cash in hand, or "Somewhere else",
  which keeps it as a record only. That balance, Money you have and net worth go up with it. The form comes first
  and the month's entries follow it; the choice starts on the place picked last time.
- An entry added by hand can be put right: its amount, its date and where it went. Each row says where it went.
- For an account the bank's messages keep, the balance rises at once and the bank's next message that states the
  balance sets the exact figure. When the bank's own credit message arrives for an entry typed by hand, the two
  become one entry, so nothing is counted twice. The same amount typed again after the bank reported it is asked
  about once.
- "+ New", beside "Somewhere else", adds a wallet, gift card or bank account without leaving the form, and nothing
  typed in the form is lost. A place added this way starts at what was already in it and counts everything noted
  for it, whatever its date, until its balance is set by hand.

**Other money noted by hand**
- Money paid back to you ("Got it back") and money borrowed ask which balance it came into. A repayment asks what
  it was paid from, and the spend it adds to the log is paid that way; taking the repayment back takes that spend
  with it.
- A wallet, Cash in hand and a bank account kept by hand each have an Add money button. The money can be moved from
  another balance.
- Once a bank account is kept by hand, Log spend can name the account a UPI, bank-transfer or debit-card spend was
  paid from. For an account the bank's messages keep, the bank's debit message is joined to that spend when it
  comes.
- Each place's sheet lists what was noted by hand since its balance was set. A balance typed in afterwards is the
  whole truth from then on.

**Gift cards**
- A wallet or account kept by hand can be a gift card. It is paid from like a wallet (under Wallet in Log spend),
  counted in Money you have and net worth, and can be given the last day it is good for ("Valid until").
- In its last seven days, while money is still on it, Home says so once. Past its last day it stays in the list and
  is no longer counted.

**Smaller things**
- On a 320 px phone at the largest text, two buttons side by side in a sheet stand one above the other when a long
  word leaves no room.
- Three lines of the "To get back" sheet that were still in English are in Malayalam, Hindi and Tamil.

**How it is kept**
- No running figure is stored for a wallet, a hand-kept account or cash: each balance is worked out from the entries
  (`w` on an income entry, `pf` on a spend, `to` and a payment's `f` under money borrowed, and the moves in
  `core.x.mv`), so changing or removing one puts it right. An account the bank's messages keep carries the sum of
  what was noted by hand since its last stated balance (`hd`), which the bank's next stated balance replaces.
- A gift card is a wallet of kind `gift`, with `e` for its last day. A place added from a form has `t` 0.

**Tests**
- `test/v162-test.js` covers it: the update changing no figure, income to each kind of place, entries put right and
  taken out, the bank's own message for money already noted, money paid back, borrowed and repaid, Add money, a
  balance typed afterwards, "Paid from", a place added from each form, gift cards through their last week and past
  it, odd stored data, and every new screen in four languages on a 320 px phone at the largest text.
- The release check on GitHub builds the released 1.61 as its baseline and tries the in-place update from it.

## New in 1.61

A version of fixes. A scan of 1.60 for bugs found six, and a review of how the app handles money found more; both
sets are put right here. Nothing was added to the screens, and no permission was added. The app still has no
internet permission.

**Bills**
- A bill left unpaid stays overdue when the month changes. Before, the first day of a month turned "Overdue by 19
  days" into "Due in 11 days", the morning reminder went quiet, and a loan was shown ending a month later. Last
  month's instalment is now carried until it is marked paid; "Mark paid" settles it first and this month's is then
  due in its turn. Ticking "Already paid" for the present month in the bill's form lets it go.
- Nothing turns overdue on the day of the update, on the day a bill is added, or on the day a due date is first set:
  each bill keeps the month it counts from (`s0`), given when it is first saved and again when its dates change. A
  chitty is left as it was, since its sheet names the month it records.

**Repeating spends**
- Repeating spends that fell due while a form was open are added when the form closes. Before, they waited for the
  next time the app was brought to the front.

**Hidden amounts**
- With amounts hidden, "Report for any dates" opens without them, with the switch the year card has (With amounts,
  Without amounts). What is saved, sent or copied follows the switch.
- "What if" no longer writes the salary into its first box when amounts are hidden. Left empty, it still works from
  the salary, and its answers are dots like every other figure.

**Larger text on a small phone**
- At the two larger text sizes on a 320 px phone nothing is wider than the screen in any of the four languages: the
  two buttons at the foot of Home stand one above the other when half the card is too narrow, a switch's wording
  wraps before the switch, and under Plan, Savings the amount goes under a name that leaves it no room.
- Seven days in a row are 40 px each as drawn: the bars of the last seven days, the month's calendar, the planner,
  the year recap's months, and the day of the month in a bill's form. The bar's title is shown whole; its buttons are
  laid out narrower and still drawn at 40 px or more.

**Long names**
- A long name no longer pushes the tag after it (Salary, SMS, App) out of sight: the name is cut short and the tag
  stays. A notice that names something long wraps inside the screen.

**Amounts**
- A spend of ten lakh rupees or more (scaled for other currencies) is asked about once before it is logged, on Home
  and in the form: "That is a very large amount. Tap again if it is right." A thousand billion or more is not an
  amount in any box, and a bank message that carries such a figure is not read.

**Money sums (pull request #24)**
- Receipt totals: a total written with grouped digits or a currency sign is read as one amount, a receipt is only
  attached to a spend it can belong to, the match is checked again at the moment of attaching, and Undo keeps
  changes made in between.
- Currencies: an amount box refuses a currency sign that is not the one in use, and never joins two numbers across
  a sign. Rates are read strictly, and a spend in another currency fails with a plain message when its amount or
  its rate is wrong.
- Amounts are compared to the smallest coin of the currency in use, so three-decimal currencies are matched exactly:
  bills, goals, duplicates, salary and balance checks.
- Cashback: a credit verifies one card at most, by the card chosen or the bank's own identifier before the name; a
  date in the future is refused, and credits dated ahead are left out of totals.

**Tests**
- `test/v161-test.js` covers the six fixes: the month change with the app closed and reopened, the update day, a
  bill added or dated today, a bill every three months, repeating spends behind a form, the hidden report, the two
  larger text sizes in four languages at 320 px, long names, and large amounts typed and received.
- `test/money-test.cjs` and the additions to `test/ledger-test.cjs` cover the money sums.
- `test/sweep.js` opened every screen at the usual text size only. It now also runs at the two larger sizes on a
  320 px phone in the four languages and opens ten tools that came in 1.58, 168 screens a run. That found two more
  things, fixed here: the year recap's month bars were 39 px wide on a 320 px phone, and a name in the shortcut
  chooser was cut after three lines in Tamil.
- The release check on GitHub builds the released 1.60 as its baseline and tries the in-place update from it.

## New in 1.60

1.59 was made but never released, so the app goes from 1.58 to 1.60 and this version carries both steps. The notes
for 1.59 are kept under it as they were written.

**Living landscapes**
- The picture on Home's budget card can be chosen: Backwaters, Tea hills, Coastline, Paddy fields, Waterfalls or
  Forest trails. A small gear beside "Left today" opens the gallery, and so does Customize Home. "Change daily" shows
  the six scenes in turn, one a day, by the date on the phone. A scene chosen before the update is kept.
- Every scene is drawn by the page itself; nothing is downloaded. The scene and its sun shrink as the day's money is
  used and come back when a spend is undone, and with amounts hidden the picture goes plain. Choosing a landscape adds
  or changes no spend.
- The gallery's choices are labelled touch targets with a visible selection, keyboard focus and a line that says
  whether the scene changes daily, in the four languages.

**Put together for release**
- The gear replaces the "Landscape" button the first build of this step had on the card. It follows the label on the
  plain half of the card, and drops to the line under the label where large text on a narrow screen leaves no room, so
  it is never over the sun, the moon or a tree. The label's words stay on one line, and the heading and the bottom row
  keep the room and the text sizes they had in 1.58 (`--label-room` in `web/interface.css`). `test/ui-layout.js`
  checks the gear against the sun, the moon, the trees, the boats, the lighthouse's light, the waterfall and the
  forest path, in four languages at four widths.
- Every painted part of a scene fades with the day's money again: the lighthouse's light, the waterfall, the forest
  path, the boat's detail, the trail and the terraces had been left out of the lists.
- The three start-up jobs that 1.59 moved off the UI thread (the alarms, the widget and the backup) each run in their
  own `try`, so one that fails does not stop the other two.
- The UPI ID and its QR code are checked as a pair. `tools/make_qr.py --check` stops unless the rows in the page are
  the code for the UPI ID in the page, and `test/qr-pin.json` holds a SHA-256 of the link and the rows, which
  `tools/release_check.py` compares in every build: an ID or a code changed by accident stops the release.
- What's new is one list of two lines for 1.60, the landscapes and the smoother app. The second line is shown to
  everyone, because nobody had 1.59.
- The release check on GitHub installs the sound library the emulator needs before it starts, and tries the in-place
  update from the released 1.58 rather than from 1.59.
- No permission was added. The app still has no internet permission.

**Made as 1.59, not released on its own**
- **Performance and polish:** group potential duplicate payments by date, merchant, amount and time before checking the exact original conditions. Preserve the original first pair and use the existing day index for recent category medians. Avoid sorting the same history repeatedly; only compute medians needed by recent notices.
- Coalesce one-handed dock and date-fitting layout measurements into animation frames; coalesce late bank alert scans into one pending timer. Foreground resume cancels redundant late work and runs repeating spends if no sheet is open. Keep keyboard, reduced motion, privacy, page navigation and scroll-to-top after logging.
- Preserve the Kerala scenery and the budget-driven geometry; shorten its transition, limit animated SVG paint properties, and skip obsolete scene animation when returning from another tab.
- Move independent alarm/widget startup housekeeping off the Android UI thread; pair WebView pause and resume with the activity lifecycle. Avoid rewriting byte-identical derived widget status, while maintaining synchronous safe ledger writes and still refreshing widgets.
- Add parity, artificial large-ledger and coalescing checks and browser foreground, scroll and upgrade regressions. Native battery, startup and memory improvements must still be measured on a real device.

## New in 1.58

Everything made after 1.51 comes out in this one version. It was built in seven steps, numbered 1.52 to 1.58, and
none of the first six was released, so the app goes from 1.51 to 1.58. The steps are kept below as they were written.

**Put together for release**
- What's new is one list for 1.58. Someone coming from 1.51 sees seventeen things once; there are no separate lists
  for 1.52 to 1.57, which nobody had. Someone coming from 1.50 or earlier also gets the earlier lists, as before.
- Malayalam, Hindi and Tamil for every new screen: 97 texts the newer screens had left in English, the reworded
  forecast sentences in each category, and a screen-reader label on the Bills tab. Text written in English and
  translated on screen now also finds the words kept beside the newer screens (`LANG_UI`, `mlOne()`).
- Names the app itself gives are shown in the language on the new screens. They had been wrapped as if typed by the
  person, so they stayed English: a category and a way of paying in Transaction history, a spend with no note (named
  by its category) in three lists, two dates, and every tool found by Search everywhere, which now also finds a tool
  by its name in the language (`catText()`, `spendName()`, `payText()`).
- A category tapped on a notification is remembered for a payee the app had not met. The spend is changed through
  `updateSpend()`, which leaves the object in hand as it was, and `learn()` was given that old object: the next
  payment to the same payee went back to the category the person had just changed (`catScan()`).
- A row under Tools keeps the translation the app already had for it (`uiOwn()`), so the Calculators row and the
  sheet it opens have one name in Malayalam and Tamil again.
- Wording: the backup check says "Every entry in this backup can be read." and What's new says a backup "can be
  checked without replacing your data"; a missing linked spend is "no longer in the log".
- A cash count below what was expected is written sign first, "−₹43", in the list of earlier counts as on the
  sheet before it (`amountIn()`).
- In Transaction history the time of day is kept apart from the date, so a translated date does not carry an
  English time with it.
- Tests: `test/v158-test.js` for the new tools, the upgrade from 1.51 and the three other languages at 320 px; the
  older suites follow the new Home, Settings and Tools lists.

### Built as 1.58: release readiness

- **Release readiness:** synchronize manifest, native and web version identifiers (1.58, version code 59). Build-time preflight rejects inconsistent metadata and changes to production package, permissions, SDK range or debug/privacy configuration.
- Support official API 36 SDK tools (D8 and aapt2) as well as the existing legacy toolchain. Rebuild offline assets automatically. Explicitly require the existing matching signing key/certificate for production builds; never silently generate a replacement. New-app key creation is explicit.
- Add an isolated `app.uruppika.test` flavor and CI workflow for a test APK, independent compiled package/signature checks, disposable-key Play bundle validation, and desktop/browser regression tests. No Play publishing or production signing credential in the workflow.
- Automatic backups now require a current, restorable envelope and settings outline before pruning any old backups. Unknown optional fields are kept; unsupported versions, malformed structural fields and duplicate keys in the envelope/core/month containers are refused. This does not verify each financial entry or an actual restoration on Android.
- Landscape gallery adapts to narrow screens with readable rows, explicit accessible labels and preserved warm colours. The 1.57 preference survives upgrade. Release notes and version reporting updated.
- Physical Android install, upgrade, backup provider, permissions, performance and Play Console verification remain release gates; see `docs/release-checklist.md`.

### Built as 1.57: landscape gallery and storage

- **Living landscape gallery:** choose Backwaters, Tea hills or Coastline from Customize Home. Original local vector artwork shares the warm Kerala palette and daily budget stages. The foreground, sun and boat respond smoothly on logging or undo; the card and its touch targets stay fixed. Backwaters remains the default for existing users and invalid settings. The chosen vista is included in backups; thumbnails are neutral and have isolated SVG definitions. No continuous animation or new permission.
- Amount hiding neutralizes the scenery and the balance hero's overage label and stamp; unreadable saved data also neutralizes scenery. Respects reduced motion, and changing vistas does not animate from the old scene. New gallery labels are translated into Malayalam, Hindi and Tamil.
- **Storage reliability:** reject syntactically invalid ledger JSON before a single or atomic multi-file WebView write; reject invalid month keys on backup restore. A wrong-shaped core or browser ledger pauses changes rather than replacing damaged data with defaults. A non-file storage path is an error instead of silent absence. Backup password removal verifies the actual result and reports failure rather than claiming success.
- Add focused desktop and browser regressions for the gallery, privacy, backup preference compatibility, malformed storage, and password removal.

### Built as 1.56: living landscape and Spending outlook

- **Living landscape:** keep Home's golden Kerala backwaters palette, add a layered ridge, clouds, glow and houseboat, and let both the scene and sun shrink smoothly as the daily limit is used. The balance card and its touch targets do not resize. Undo restores the scene; reduced-motion and amount-hide preferences are respected.
- **Spending outlook:** review a salary-cycle estimate from the last 14 *completed* days (at least 12 recorded, at least six per week and 80% of elapsed cycle days). Shows recorded pace, projected daily spend before payday, actual recorded spending and salary-plan spending allowance or combined daily limits. An optional Home reminder flags a material projected overage (5% of allowance) behind current deadlines and today's overage. A projection is not a cash balance, guaranteed savings, or future bill estimate.
- Missing days are unknown, not zero; held payments, transfers, future-dated spends and bills do not become daily spending. Today's recorded amount is counted once; no assumptions are made about unrecorded transactions. No projections or week-over-week percentage comparisons without adequate history. Monthly spending and category pace notices now also require recorded history; category pace uses matched completed weekday windows.
- New surfaces translated into Malayalam, Hindi and Tamil. All analytics run locally with bounded history and existing render-scoped caching. No new network requests or permissions.

### Built as 1.55: reminders, suggested tools and speed

- **Relevant Home reminders:** show at most one timely action, based on recorded payment dates, return deadlines, outstanding claims, scheduled payday, today's recorded overage or the seasonal spending recap. Estimates and income expectations are labelled; opening a reminder never marks a payment made.
- **Suggested tools:** up to two tools, excluding manual pins and the current focus, based on relevant records and tools explicitly opened on at least two different days in the last 30 days. Only tool keys and dates stay on-device; no amounts, payees or searches. Learning can be disabled or reset from Customize Home, and is cleared by erase/backup replacement. Layout preferences are backed up; usage history is not.
- **Performance:** reuse pure ledger-derived reads within one synchronous screen render, invalidate on writes, and build the shortcut catalogue without calculating all the dynamic tool summaries. Correct catalogue invalidation when family-sharing mode changes.
- Keep the existing light palette, reduced-motion controls, simpler navigation and Home scroll reset. Added Malayalam, Hindi and Tamil wording for new surfaces.

### Built as 1.54: recap, account overview and accessibility

- **Annual spending recap:** navigate four user-controlled recap pages, see only recorded daily expenses, review monthly and category totals, open individual spends and choose a year. Months without logs are not treated as confirmed zero-spend months. The existing optional year report card remains available.
- **Account overview:** swipe between bank, wallet, cash and credit-card cards; arrows and keyboard navigation also work. Unknown balances stay unknown and wallets keep their original currency.
- **Interactive monthly chart:** open category details directly from a donut segment or its keyboard focus; existing category list remains accessible.
- **Interaction and accessibility:** keep the original palette; choose reduced motion, haptic feedback and optional bottom quick actions when scrolling Home. Home optional sections support compact spacing, reordering and hiding separately. New settings persist in backups.
- Added Malayalam, Hindi and Tamil wording for the new feature surfaces and improved fallback to existing translated terms. Older untranslated phrases remain possible.

### Built as 1.53: history, merchants and cash

Built on the 1.52 finance-companion branch. All new state is offline and included in the regular backup.

- **Transaction history:** ordinary edits to existing spends (including quick/category edits) keep the last ten prior values. A restore preview shows the current and selected values. Confirming moves or updates the same transaction, records a new revision and never creates a duplicate. Edits involving linked records are kept read-only; a restore does not rewind merchant learning, card metadata, or other financial records. History starts with this release, not with earlier edits.
- **Merchant recognition:** explicitly group the different descriptions used by a merchant. Similar descriptions are suggested for confirmation; nothing is grouped automatically. Canonical names appear in the log, universal search and merchant totals; raw payment descriptions and notes are retained. Transfers, payments to people, fees and held items are not treated as shop purchases. Rules do not alter the expense category or card rewards.
- **Cash reconciliation:** enter a physical cash count, see the opening balance, withdrawals, cash payments and difference, and review a chronological oldest-money-first allocation of recorded payments to withdrawals. A payment without enough recorded cash is flagged. The allocation is an estimate because physical cash is fungible. No opening balance is assumed. A confirmed count sets a new starting cash balance and persists the comparison in the last 24 cash checkpoints; no synthetic expense or income is created.
- Fix cash accounting for a transaction dated before an already confirmed cash count but logged later. It was already reflected in the physical count.
- New controls are located in the existing tool directory, with direct shortcuts from Edit spend and Cash in hand. Primary labels use the existing Malayalam, Hindi and Tamil dictionaries and preserve the original colour and motion preferences.

### Built as 1.52: calendar, returns, claims, inflation, search and Home

Built on the merged 1.51 release; keeps its Home scroll reset, currency-aware receipt matching, Purchase Impact and cashback check.

- **Financial calendar:** a compact, month-by-month agenda for known salary dates, dated bills (including subscriptions and EMIs), savings, credit-card bill dates, estimated statement dates, return deadlines and claims. Tap a row to review its source; payment amounts are not treated as a single net total. The existing payment calendar remains available.
- **Shopping returns:** record the deadline to request a return (separate from the existing refund-credit tracker). A generic local reminder starts two days before it; closing the return clears the reminder.
- **Work reimbursements:** track claims, submission, receipt status, partial and full payments, expected dates and outstanding amounts. Link an existing spend from Edit spend; no automatic income or expense is recorded.
- **Personal inflation:** compare unit prices actually recorded over 90, 180 or 365 days; exclude items without observations near both ends or at least 30 days apart. Equal-weight average, not a national CPI. Changing a price book item's unit requires a new item to avoid silently reinterpreting historical data.
- **Search everywhere:** search the local transaction log, accounts, cards, wallets, bills, savings goals, claims, returns and tools from Home.
- **Customize Home:** keep mandatory balance, entry, notices and recent-spend areas; move or hide shortcuts, upcoming payments and Money, and hide the seven-day panel. Restore defaults at any time. No extra account permissions.
- **Backup health check:** from the backup restore confirmation, check decoded/normalized data and skipped entries without replacing files. It does not test actual storage writes or separately stored photos.
- Primary labels for the new screens are also available in Malayalam, Hindi and Tamil. The existing light and dark themes and motion preferences remain unchanged.
- All new tracker records and dashboard preferences are part of normal local backup data.

## New in 1.51

Three additions from a review of 1.50: what a purchase would change before it is made, receipts that find the spend
they belong to, and a check of cashback against the card rules.

**Purchase impact** (`budgetTools.impact()`, `impactOf()`; Tools, under Budget & goals)
- A price typed shows, before and after: what is left today, what is left to spend until payday, and what each
  remaining day would get. The sums are the ones the preview on Home uses: this salary less its bills and savings, less
  what is spent so far.
- Below them: the days until payday, how many days of the daily limit the price is, and the time at work it takes to
  earn, from the salary and the hours worked in a week (`core.x.tools.hours`, asked for on the same screen and kept).
- A savings goal is said to be on schedule while the price fits in what is left. When it does not, the goal saved most
  for each month is named with the months it would be set back if the shortfall came out of it.
- Nothing is logged from this screen. It can start a Wishlist entry with the price filled in, and a thing on the
  Wishlist opens in it (`wishItemSheet(id, pre)`).
- With no plan for the current salary it shows today's figures only and says where to set the salary.

**Receipts** (`receiptMatches()`, `receiptMatchSheet()`)
- When a reviewed receipt has the day and the amount of a spend already logged, the spend is offered before a new one
  is made. Attaching the receipt adds no spend. The spend is marked (`rc`), so the next receipt of the same amount does
  not land on it, and its edit screen says a receipt was matched. A name is filled in only where the spend had none.
  The toast has an Undo.
- Hidden entries, money moved between the person's own accounts, cash withdrawals and refunds coming in are not offered.

**Cashback check** (`budgetTools.cashbackCheck()`, `cashbackRows()`; from Cashback and rewards and from Card optimiser)
- For each credit card with a reward rule: the cashback the rule gives for each of the three months before this one,
  worked out as Card optimiser does, against the credits noted for that card (`core.x.cb`, by the card's digits or by a
  credit typed in the card's name).
- A month can only be met by credits dated after it ends, oldest month first, and each credit is used once. What an
  earlier month is short by is marked; last month's is shown as still to come.
- A credit can be added for a card from the same screen (`cbItemSheet(id, pre)`).

**Tests**
- `test/v151-test.js` (76 checks): the figures of Purchase impact with and without a plan, a salary, goals and hours;
  receipts that match a spend typed by hand and one read from a bank message, the entries that are never offered, Undo,
  and the mark kept across a restart; Cashback check with credits before, inside and after a month, a cap, a category
  rule, no rule and no credit card; What's new; all of it in Malayalam, Hindi and Tamil at 320 wide.

## New in 1.50

Home after a spend, and three fixes to figures. Built on the `fix/home-after-spend` branch (pull request #10), with one
change found in review.

**Home**
- Home goes back to the day's card when a new spend is saved from it, so the figure and the sun are seen to move
  (`returnToBalance()`). This covers the box and its Enter key, several spends typed in words, Log again, a spend for
  another day, a receipt, Ask and a UPI payment that went through. An edit, a save that is refused, a bank message read
  in the background and a spend saved on another tab leave the screen where it was.

**Figures**
- **Receipts in Travel mode.** A total printed in the home currency is kept in that currency and is not multiplied by
  the travel rate (`receiptFields()` now returns the receipt's currency). A total with no currency on a receipt that
  names another one is left empty to be checked, and a total typed with another currency's sign is refused. A currency
  written straight after the figure, as in 50INR, is read (`receiptUnits()`).
- **Card hints.** Home and Card optimiser price the same purchase, including a single spend typed in words
  (`cardPurchase()`, `cardSuggestion()`). A card whose cashback for the month is used up is no longer suggested by its
  keyword. Changed from the branch: while there is cashback still to earn, the keyword names its card before an amount
  is typed, as it did in 1.49; the branch hid it for every card with a reward rule.
- **Spending detective** compares weeks once seven of the previous 28 days have something recorded. With fewer it asks
  for more days. One logged day had given a weekly average of nothing for the other categories.

**Tests**
- `test/v150-test.js` (50 checks): where Home stands after each way of logging, with motion on and off; the card hint
  with cashback left, used up and with no rule; receipts at home and in Travel mode; Spending detective at six and seven
  recorded days; What's new in four languages.
- `test/ledger-test.cjs` has the branch's eight new cases, and `test/ui-layout.js` checks the return to the card in
  every language and width.

## New in 1.49

A simpler Home, Tools in categories with a search box, and a new icon. Built on the `feature/simple-ui` branch, with the
faults a full test run found in it put right.

**Home**
- Home opens with the day's card, three buttons (**Log spend**, **Income**, **Receipt**) and the last seven days. The box
  where a spend is typed opens from Log spend (`toggleEntry()`), keeps a draft when it is closed, and closes on the
  phone's Back before anything else.
- **The day's card follows the sun.** The share of the day's money that is left is a bar under the number now, in
  place of the cut note, over a drawing of the backwaters (`landscape()`). The sun in it is the same share: all of it
  shows over the hills while nothing is spent, and it has set when the limit is reached. The card is morning gold,
  afternoon orange at half, a red sunset at a fifth, dusk at the limit and night with a moon once the limit is passed,
  and the bar goes from navy to orange to red. A spend moves the sun and the sky from where they were (`--set`, the
  stage classes on `.daily`). With amounts hidden the sun keeps to its stage's place.
- **The last seven days** is a bar for each day, said in words too. A tap opens that day's spends (`weekPanel()`).
  The streak is under its title, with a flame; the bars stand in for the seven dots it had. The Basics or Everything
  switch keeps its line at the foot of Home.
- What needs a look is in one row with a count (`noticeDrawer()`). Coming up and Money are folded the same way. A row
  opened or closed by hand stays that way until the app is closed.
- Today's spends shows the last three, with **View all** and, past three, a line that opens the whole day.
- The mark of the new icon stands beside the name.

**Tools**
- Tools opens with a search box, the shortcuts kept on Home, and eight groups: Daily spending, Budget & goals, Banks &
  cards, Reports, Travel & family, Calculators, Daily planner, Records & app. A group opens alone, with an arrow back.
- Each tool has a star that keeps it on Home or takes it off. The sheet that chooses shortcuts has the same groups and
  a search box of its own.
- The search also finds a tool by another name for it ("autopay", "ocr", "fx").

**Spends, Bills and Money**
- Two buttons under the tabs lead to the tool most used from there: Scan receipt and Reports, Autopay and Planner,
  Reconcile and Compare cards. They are left out when only the basics are showing.

**Figures**
- With a reward rule saved for a card, Home names the card that gives most back for the amount typed (`rankCards()`),
  the same estimate the Card optimiser gives. No card is chosen for you.
- Spending detective and Budget recovery count only days with something logged, and the detective says how many of the
  28 days it had.
- A receipt whose total is in another currency, or grouped in a way that cannot be read, asks for the total to be checked.

**A new icon**
- A white U with a gold coin on the app's navy replaces the banknote (`res/drawable/ic_launcher_fg.xml`). On Android 13
  and later it also takes the colours of a themed home screen (`ic_launcher_mono.xml`,
  `res/mipmap-anydpi-v33/ic_launcher.xml`). The notification and shortcut icons are unchanged. The drawings are in `artwork/`.

**Put right in the branch**
- **Tap areas.** "Edit" and other short words beside a heading were under 40 px wide. The tap areas of OK and View all,
  of a shortcut and Edit, of the line that opens the whole day and the spend above it, and of the two links on the day's
  card lay over each other. Each now keeps a full target of its own.
- **Narrow screens.** At 320 px the week's bars were 38 px wide, "Tools" and a row of Coming up were cut off with an
  ellipsis in Tamil, and the names of some groups and buttons broke in the middle of a word in Tamil and Malayalam.
  The words are shorter, and in those two languages Log spend takes a row of its own.
- **Words.** Hindi and Tamil said वेतन, शेष and அட்டை where the rest of the app says सैलरी, बैलेंस and கார்டு. The new
  screens now use the app's own words in all three languages.
- **Notices.** The question that connects the app (bank SMS, app alerts) comes first among the notices again, so the
  row is named after it.
- **After the first setup** the message says "Log your first spend here", so the box is opened for it.
- **Amounts hidden.** The bar on the day's card is put away with the figures; a full bar would have said nothing was spent.
- **Spends, Month view.** The pair of buttons is left to the Log: the Month view already has its two report buttons.
- The sheet of shortcuts says they sit under today's spends, which is where they are now.
- **A spend shared with friends.** Home lists the day's spends newest first, and a friend's share is saved a moment after
  the spend, so the shares stood above your own part and could push it off the list of three. Your own part comes first.
- **The picture on the card.** It grew with the card's height, so on a tall card (Tamil, a narrow screen, a stamp) the
  boat and the hills lay under the words: 2.7 to 1 against the text at worst. It keeps one size for the card's width
  now, at the top right, and every word on the card is at least 6 to 1 against what is behind it at every stage.

**Tests**
- `test/v149-test.js`: the page as it opens, with nothing unfolded for it: Home, the box, the notices, Tools and its
  search, the star, the buttons on the other tabs, What's new, four languages at 360 and 320 px, and the icon's files;
  the card at each of its stages (the sun's height, the five skies, the bar's colour, and the contrast of every word
  measured from a picture of the page), and the streak in its new place.
- The older suites were written for a Home with everything on screen. `test/mock.js` shows the folded parts for them
  (it does not tell the page), unless a suite asks for the page as it opens (`folded: true`).

## New in 1.48

What a spend leaves before it is logged, ten money tools and a receipt reader that works with no internet. Built on the
`feature/spend-preview` and `feature/offline-money-tools` branches, with the faults a full test run found in them put right.

**On Home**
- While an amount is typed, a preview shows what it costs, what would be left today and, with a salary plan, what would be
  left until payday (`drawSpendPreview()`). It works with sums and with spends typed in the note box, and is not shown
  when amounts are hidden or a saved file cannot be read. Nothing is saved until the spend is logged.
- **Another day** opens the full form at yesterday with what was typed. Holding **Log spend** still does the same.
- The line under the figure on the card ("₹158 spent of ₹500") opens the day in figures. So does holding the card.

**Tools to plan with**
- **Budget recovery** spreads what today went over across the next 3, 5 or 7 days, and puts the usual limit back by itself.
- **Flexible limits** give weekends their own limit. Weekdays share the rest, so the total until payday does not change.
- **Salary delay** shows the balance day by day if payday slips 3, 7 or 15 days. It is a forecast only.
- Saving a new daily limit ends both plans. The widget is told the usual limit and each day's own (`standard=`, `planned=`).

**Tools to keep track**
- **Pending refunds** follows money that is due back, from a spend's quick sheet or by hand. One reminder covers them all,
  and it carries no name or amount. Marking a refund received changes no balance.
- **Reconcile account** sets an account to the balance the bank shows, after showing the gap and the UPI spends that might
  explain it. It adds no spend, and can be undone.
- **Spending detective** compares the last 7 days with the weekly average of the 28 before them, by category.
- **Round-up savings** rounds this month's spends up to the next 10 (or another step) and records the change against a
  savings goal. No money is moved.
- **Card optimiser** compares credit cards for a purchase from a cashback rule per card: a rate, a category and a monthly cap.

**Travel mode**
- Home takes amounts in the currency of the place you are in and saves them in your own, at a rate you give. The amount
  as it was paid is kept with the spend.

**A receipt, read on the phone**
- A photo of a receipt in English is read by Tesseract inside the app (`web/receipt.js`, `web/ocr/`). The shop, the date
  and the total go to a sheet to be checked, and from there to the ordinary spend form. Nothing is saved before that, the
  photo is not kept, and nothing is sent anywhere: the app still has no internet permission.
- The text of a receipt can also be pasted in.
- The reader is loaded the first time it is used. It makes the app about 5 MB, from 1.3 MB.
- Tesseract.js Core 7.0.0 and the English `tessdata_fast` model are carried as published, under the Apache License 2.0.
  Their licence and notice are in the app, and About names them.

**Put right**
- **Home did not open** when a bill left on payday from the account the salary comes into and the balance before the salary
  was smaller than the bill. The fault is in the source back to 1.34, the first one published. `forecastFor()` now works from the
  lowest point of each day, with what leaves taken before what comes in.
- The first shortfall is told with that lowest point. With two payments on one day the warning gives what the account is
  down to after both, which is what has to be added.
- A sideways swipe that starts on a spend moves between tabs, as it did. The branch's swipe-to-repeat is left out: holding
  a spend already offers the same.
- The shortcut on the app's icon keeps the id it had as "Ask", so one pinned to a home screen goes on working. It is now
  **Quick actions**.
- The new link on the Home card is at the left edge again, and in Tamil no longer lies over "Change limit".
- Everything the tools say is in Malayalam, Hindi and Tamil. Names you typed are shown as typed, and dates are written
  the way the rest of the app writes them.

**Tests**
- `test/v148-test.js`: 93 checks, among them a photo of a receipt read by the reader itself with no request leaving the page.
- The layout sweep opens 146 screens, sheets and tools in each language, 29 of them new.

## New in 1.47

Saving, restoring and backing up made safer. Built on the `fix/ledger-backup-and-wallets` branch, with its stricter checks
reworked so that they can never lock a person out of their own data.

**Saving**
- A change is written whole or not at all (`Store.saveLedger`, `commitChanges()`). A spend, the month it goes in and the settings
  that change with it are replaced together; a write that stops half-way is undone the next time the store is opened.
- If the phone cannot save, the app says so, keeps what was typed on Home, and goes back to what is saved (`failedSave()`).
  A save that fails where nothing was waiting to catch it (a switch, a gesture, a timer) is handled the same way, and is
  no longer reported as a script error.
- A tap on the widget stays on the phone's list until the spend it stands for has been saved (`quickPeek` and the `consumed`
  part of `saveLedger`). A line on that list that cannot be read is left out, and no longer holds up the taps after it.

**Amounts**
- A sum that does not work out is refused: `500-600` used to log ₹5,00,600 and `10/0` ₹100 (`amountValue()`).
- The harmless ways of writing an amount still read: `120+`, `500/-`, `Rs.500`, `120rs`, `1 200`, `+50`.

**When a saved file cannot be read**
- Changes pause, so the file is not written over, and a notice on every screen leads to three ways on: restore a backup,
  save a backup of what can be read, or continue without the file (`storageSheet()`, `storageDrop()`).
- Continuing moves the file aside under another name on the phone (`Store.setAside`, `bad-…​.txt`). It is never deleted,
  except by "Erase all data".
- Only a file that cannot be read pauses the app. An odd entry inside a readable file (no amount, a repeated id, a date
  outside its month) loads as it always has.

**Restore**
- Before anything is replaced the sheet shows how many entries are in the app, how many the backup holds, how many it will
  leave out because they cannot be read, and which months it would empty.
- A backup damaged in its outline is refused. An odd entry is left out and counted; an entry dated in another month goes
  to that month; the same entry twice is kept once.
- The restore itself is one write: all of it, or none. Language, text size and hidden amounts take effect at once.
- The sheet is now in Malayalam, Hindi and Tamil. It had never been translated.

**Automatic backups**
- Each backup is read back from its folder after it is written, and removed if it does not match (`Backup.write`).
- A backup is not written when a month on the phone cannot be read, instead of silently leaving that month out.
- The whole copy is checked for a backup's outline before it is written (`JsonCheck`, plain Java, tested against 631 cases).
- A day keeps one copy and five days are kept (`Logic.backupDrops`), so tapping "Back up now" several times cannot push
  out the older weeks.

**Wallets**
- A repeating spend and a spend logged again from the widget keep the wallet they are paid from.

Tests: `test/v147-test.js`, `test/ledger-test.cjs` with `test/ledger-run.js`, `test/StoreTest.java`, `test/JsonCheckTest.java`
(cases from `tools/gen_json_cases.js`), and more cases in `test/LogicTest.java`.

## New in 1.46

Two fixes on the bills calendar for the months ahead, both found in review of 1.44.

- **A chitty is not listed after its last instalment** (`calItems()`). The cut-off for a month ahead read `b.left`, which
  only an EMI keeps. A chitty counts its instalments itself (`chitInfo(b).left`), so it was listed, and counted in the
  month's total, in every month ahead.
- **A day picked in a later month does not stay picked** (`go()`). Coming back to Bills put the calendar on this month but
  left the picked day alone, so the list under it was filtered to a date the calendar no longer showed and said nothing was
  due. A day picked in this month is kept, as before.
- What's new lists the two fixes, then 1.45 for someone coming from 1.44 (`#wn-45`). The note on Home names the fixes only to
  someone who has seen 1.45, and what 1.45 brought to everyone else.

Tests: `test/v146-test.js` (new).

## New in 1.45

Press and hold, in more places. In 1.44 a held finger opened a quick sheet for a spend; now the same half second works on the
things around it. Each hold is the short way to something a tap also reaches, and nothing is logged or deleted by a hold alone.

- **One list of what can be held** (`HOLDS`, `holdGestures`): a selector and what it opens, first match first. The three on
  Home's entry box also work with the keyboard up.
- **A "Log again" chip** (`againSheet()`): its amount and the day (today, yesterday, or another day in the full form) before it
  is logged; "Make it repeat by itself", which opens a repeating spend filled in; and "Take it off this row"
  (`core.x.agx`, the chip's key and when it was taken off). A chip taken off comes back when that spend is logged again.
  A tap still logs it at once.
- **The Log spend button** (`otherDay()`): the full form with what is typed on Home, set to yesterday. A line such as
  "chai 20 cash" in the note box is read as it would be for today. The boxes on Home are emptied only when the form is saved.
- **A category chip** on Home opens that category's month (`catMonthSheet()`), which now says what is left of its own monthly
  limit, or by how much it is over, and says so when nothing has been spent on it.
- **A bill** (`billQuick()`): Mark paid, Pay by UPI where the bill has a UPI ID, Edit and Delete, with Undo for both changes.
  A chitty or a subscription opens its own form from Edit and is not deleted from here.
- **A day on the bills calendar** opens Add a bill with that day (`billSheet(null, false, {day})`). Empty days carry their
  date too (`data-d`).
- **Money that came in** (`incQuick()`): "This is my salary" or "This is not my salary" in one tap, Edit, and Not income.
- **An account or a wallet** (`balQuick()`): the figure it holds now, to put right, with Undo; "Open the app" where the
  account's bank app is known; Edit for the full form. Cash in hand opens its one box. What an account says of its balance
  is written once (`acctSay()`).
- **A tap on the tab that is open**, when already at the top, goes back to the view the tab opens with: the Log on Spends,
  the list on Bills, All on Money. From further down it goes to the top, as before, now with a tick.
- **The line about holding a spend** also shows above Today's spends on Home (`#td-tip`), until a spend has been held.
- **A firmer tick** (`MainActivity.haptic`): the ordinary click for a tick, and the heavy click for a hold or a change made.
  These are the two strongest effects a view may ask for without the VIBRATE permission. The phone's touch-feedback setting
  still decides whether and how strongly it is felt.
- **Fixed:** a "Log again" chip for a spend paid from a wallet logged it with no wallet, so the wallet's balance did not go
  down (`payOf()`). Two messages of the wallet form were left in English ("… is now …", "Enter the balance. It can be 0.").
- **What's new keeps the versions from 1.30 on.** The sections for 1.17 to 1.29 are gone from the page, and their wording
  from the three language files (63 texts): the page stays under its 1.45 MB limit, and the language files are 41 KB smaller.
  The full history is on the website's versions page.
- What's new lists 1.45, then 1.44 for someone coming from 1.43 (`#wn-44`).

Tests: `test/v145-test.js` (new) holds each of these with touch events. The sweep also opens the six new sheets.

## New in 1.44

Touch. Four gestures for things that took several taps, a bills calendar that looks ahead, and a light tick under the finger.
Every gesture has a button that does the same, so nothing depends on finding one.

- **Press and hold a spend** (`holdGestures`, `quickSheet()`). A finger kept still for 480 ms on a spend, on Home or in the
  Spends log, opens a small sheet: its categories, with the spend's own marked, and Log it again today, Edit and Delete.
  - A tap on a category moves the spend there, teaches the app the same as the edit form does, and offers Undo, which puts back
    the spend and what was learnt.
  - Moving the finger more than 9 px, lifting it or scrolling is not a hold. The tap the lifted finger would make is swallowed.
  - Money that only moved, cash taken out and a loan to someone open their usual form, since they have no category to change.
  - A line in the log says a spend can be held, until one has been (`core.x.hold`).
- **Pull down to check messages** (`pullGestures`). On Home and in the Spends log, a pull from the top of the page reads new bank
  SMS and app alerts, as "Check messages now" in Settings does. It needs bank SMS, with its permission, or app alerts to be on, and does nothing with
  a sheet open, the keyboard up, a search typed in the log, or a currency rate still to be given.
- **Swipe to change month** (`monthGestures`, `monthNavOf()`). A sideways swipe on a month's name, or on the calendar under it,
  taps the arrow it points away from: the Month view of Spends, the bills calendar and the planner. It goes exactly as far as
  the arrows do. A swipe that starts there no longer changes the tab.
- **The bills calendar looks two months ahead** (`calMk`, `calItems(mk)`). Arrows and a month name stand over the calendar.
  A month ahead lists what falls due in it, by date, with its total; bills can be marked paid only in the current month. An EMI
  or chitty is not listed past its last payment, and a bill that comes every few months shows in its own months.
- **Double-tap the day's note** on Home hides every amount, and again shows them: the eye, where the thumb already is.
- **A tick under the finger** (`NV.haptic(kind)`, `MainActivity.haptic`): Android's own touch feedback for a hold, a month
  change, a pull that has gone far enough and a quick change. It follows the phone's touch-feedback setting and needs no
  permission.
- **Messages that had stayed in English** are in Malayalam, Hindi and Tamil: 24 short ones, among them "Nothing new in your
  messages.", "Backup restored." and the ones that say a screen could not be opened. "Deleted the goal." no longer comes out
  half translated.
- What's new lists 1.44, then 1.43 for someone coming from 1.42 (`#wn-43`).

Tests: `test/v144-test.js` (new) makes each gesture with touch events, as a phone sends them. The sweep also opens the quick
sheet and next month's bills calendar.

## New in 1.43

A walk through every screen in four languages, on a 360 px and a 320 px phone, found lines left in English, names cut short,
small tap targets and a Spends log that slowed down with years of entries. This version puts those right. It adds no feature.

- **Lines that had stayed in English** are in Malayalam, Hindi and Tamil: about ninety, among them notices on Home, the Bills
  summary, account lines on Money, the loan plan, card lines, the date range of a report and several answers in Ask
  (`tools/gen_ml.py` `_T43`, `P43`; `tools/lang/hi.json`, `ta.json`).
- **One sentence at a time** (`mlFits()`). A pattern's open part may no longer hold the end of one sentence and the start of the
  next. Before, a pattern written for one sentence could take in a whole answer of several, and leave it in English or half
  translated.
- **Long names are shown in full.** Accounts, cash, wallets, the two lists of what you have and what you owe, and the list for
  choosing shortcuts wrap onto a second line (a third on a 320 px phone, where one Malayalam or Tamil word can fill a line).
  A report's title and the credit score's "Other" chip are translated too.
- **The Spends log is drawn a part at a time** (`logDays`, `logRows`): the latest 30 days, or fewer once 100 entries are on the
  screen (never less than a week), with "Show earlier days" for 30 more. Search waits 150 ms after the last letter (`logQT`) and
  builds only the 200 rows it shows. With years of entries the log opens in under half the time it took.
- **Tap areas.** Chips, the days of a month, calendar days, tick-box lines, the rows of a bar list, the sum button and names that
  open something take a tap a little outside their edges (`::before`), up to 40 px. Switch buttons are 40 px tall.
  - The area is sized from inside the border, and is no taller than the padding of a row that scrolls sideways: a taller one
    lets the row be pushed up and down.
  - Two days of a month share the gap between them half and half.
  - A link's extra area is mostly below it (8 px above, 12 px below), so it no longer takes the bottom edge of the field or row
    above it. Links that stand one under another in the edit sheet are a finger apart.
  - In a notice on Home, a link that drops under its button starts at the left edge, stands 6 px clear of the button and no
    longer takes the button's lower part.
- **The Source code button is gone** from About and support, with the address it opened. The GitHub profile under "Find me" stays.
- What's new lists 1.43, then 1.42 for someone coming from 1.41 (`#wn-42`).

Tests: `test/v143-test.js` (new) and `test/sweep.js` (new). The sweep opens about 105 screens, sheets and tools in each of
English, Malayalam, Hindi and Tamil at 360 px, and Tamil at 320 px, with the made-up person of `test/sweep-data.js`. It fails on
a script error, a missing screen, a page wider than the phone, text off the screen, a title cut short, a tap target under
40 px (measured by where a tap really lands), a tap area that lies over the control beside it, a sideways row that can be
pushed up and down, and English left in another language. `node test/sweep.js [en|ml|hi|ta|ta320]`.

## New in 1.42

A design review branch (`ui/motion-and-shortcuts`) reworked Home, the top bar, the lists and the motion. This version brings it in,
puts right what it broke, and gives the day's money back its note.

- **The day's note** (`vToday()`, `.daily`, `.note-bg`, `#note-face`). The card on Home is the note for today. Its coloured face is
  the money still left: it is cut back from the right by the share spent (`--cut`), with a leaning edge (`--lean`) and a paper rim
  (`.note-rim`), over a pale stub with a dashed outline. The figures sit above the note and are never cut.
  - **Three colours**: gold with more than half left, amber at half or less (`is-half`), red at a fifth or less (`is-low`). At the
    limit the note is gone and the stub is tinted (`is-out`, "Limit reached"); past it the card is the over-limit card (`is-over`).
  - Logging a spend glides the cut from where it was (`render0()` sets `--cut` on `.note-bg`). With motion reduced nothing glides.
  - In the dark theme the stub is dimmer (`--stub`, `--stub-low`); the words keep their dark ink on every colour (5.6:1 or better).
- **Shortcuts on every screen** (`#bar-quick`, `launchSheet()`): log a spend, add income, add a bill, scan a code to pay (or ask a
  question where there is no code to scan), and the shortcuts kept on Home.
- **Swipes** (`tabGestures`, `sheetPull`): sideways to change tabs, up on the bottom bar for shortcuts, a sheet pulled down by its
  title. They keep clear of the screen edges (Android Back), of strips that scroll sideways and of fields being typed in.
- **Home in a new order**: the streak, the note, the box where a spend is logged, then notices, shortcuts and the day's spends.
  The box is one column: amount, what for, categories with a picture each and a button to see them all, how it was paid.
- **Settings and Tools are grouped lists.** In Settings the list comes first, then the version card, then who made the app.
- **Said once.** "Made by Sanjay Mohan" was on the Settings page twice (the card and the foot); it is now only on the card. Where
  the version card is shown, the foot no longer repeats the version and What's new (`P.footList`).
- **Four buttons in the top bar.** The date gives way in steps (`fitDate()`): all of it, then without the weekday, then nothing.
  The name never gives way. The fit is measured to the fraction of a pixel, since text even slightly wider than its box is drawn
  with an ellipsis (Malayalam at 390 px wide was one pixel over).
- **Tab labels on one line** in Malayalam, Hindi and Tamil too (`:lang()` sizes), and no word broken in the middle in the shortcuts
  sheet: in Malayalam and Tamil the picture sits above the words and the Home shortcuts go one to a row.
- **A sheet takes the focus itself**, not its close button, and the page behind is inert while it is open. Focus goes back to what
  opened it.
- Kept as before: four payments waiting for a tap are shown, with "Show all" and "None of these are spends".
- With amounts hidden, earlier answers in Ask that held amounts are not shown until amounts are shown again.

Tests: `test/v142-test.js` (new), `test/ui-layout.js` (new, from the review branch: four languages at four widths). The page budget
in `v138-test.js` is 1.45 MB (the page is 1.42 MB; the three fonts are still files of their own).

## New in 1.41

A tester asked why the app wanted to be left out of battery optimisation, and why names were cut. This version answers both.

- **Nothing is asked of the battery settings** unless the phone was seen to stop the app.
  - The app never held a battery permission; it only read the setting (`battOk()`) and, since 1.36, showed a "Battery" row in
    "Is everything connected?" and a notice on Home as soon as alerts were read. Both are gone. The app keeps nothing running: Android
    starts it when a bank SMS arrives (`SmsReceiver`), when a payment alert is posted (`NotifListener`) and at four inexact alarms a
    day (`Alarms`). There is no service of its own, no wake lock and no job.
  - **It puts itself right** (`Heal.java`). Whatever starts the app (an SMS, an alarm, a widget refresh, a restart of the phone, the
    screen itself) sets the alarms again and asks Android to hand the alerts back if the phone had dropped them. At most once in six
    hours while the app stays in memory; at once in an app that was stopped and started.
  - **Alerts missed while stopped are read from the shade** (`NotifListener.catchUp()`). When Android hands the alerts back, what
    was posted after the last alert taken in (`nlpost.txt`, `Logic.lateOk()`) and is still in the notification shade is read then,
    at the time it was posted. One more than ten minutes old is logged without a note of its own. The page is told
    (`MainActivity.poke()`, `TP.onLate()`) and reads again a moment later.
  - **Two measures, and only they bring the subject up** (`bgMiss()`, `bgAlarm()`, `linkCallout()`, `bgSheet()`):
    a bank message in the inbox that came more than a minute and a half after the SMS receiver last ran (`smsrun.txt`,
    `Logic.smsMissed()`, counted by `SmsReader.scan()` as `miss`), and none of the daily alarms having run for 36 hours
    (`beat.txt`, `armed.txt`, `info.beat`) on a phone that has itself been on that long (`info.up`), so a phone that was switched
    off does not count. Home then says "Your phone stopped Uruppika for a while" with what was missed. "What can I do?" says how
    the app runs, what still works with nothing changed (bank SMS are read from the inbox on opening, alerts from the shade), and
    offers Android's page for the app as a choice; "Leave it as it is" is the first button. Put away, it stays away for thirty
    days. The list in Settings gets a row for it only then, and that row never stands in the way of "Everything is connected".
- **The listener does less** (`NotifListener.take()`): an ongoing notification (music, a download, a call) is let go at once, and
  the settings it goes by are read again only when `status.txt` has changed (`Store.stamp()`). Until now every notification from
  every app had that file read and parsed.
- **The widgets wake the phone less**: Android refreshed each one every half hour (`updatePeriodMillis`), forty-eight times a day. They
  are redrawn anyway when a spend is read and at each alarm, so that is now every six hours, and each refresh also runs `Heal`.
- **One question to the phone for each draw of the screen** (`nvInfo()`, `render()` around `render0()`): six notices on Home each
  asked the phone for its state, and each answer cost several files read. While a screen is drawn the first answer is kept.
- **One answer for every payment waiting for the same payee** (`heldSameSet()`, `heldSameHtml()`, `A.heldsame`): after "Daily
  spend" or "Not a spend" on one, the others to that payee are offered the same answer in one more tap, with the count and the
  sum, and Undo. Not for a person each payment to whom is asked about, nor for cash withdrawals.
- **Names in full** (`fullerName()`, `nameFull()`): the app keeps a payee's name up to 40 characters, and the parser never cut one;
  a short name comes that way in the bank's SMS. When the payment app's alert for the same payment gives the name in full, and the
  short one is its beginning, that payment shows the full name. The short one stays what the payee is known by (`it.w`), since the
  bank's next message will say that; no other payment is renamed, since two names can begin alike. Where payments wait for a tap,
  and where money that came in is listed, a long name takes two lines instead of ending in "…".
- **Bank SMS for ₹500 or less** (`s27Callout()`): under the Reserve Bank's rule in force from 1 January 2027 a bank need not send
  an SMS for a payment of ₹500 or less, and several large banks have told customers they will stop. The app has read payment apps'
  and banks' app alerts since 1.35, and banks' emails through the mail app's notification. Between 20 December and 31 March Home
  says so once to someone who relies on bank SMS and has app alerts or bank emails off, and offers what is missing. Settings and
  the list now also say that Gmail often files bank mail under Updates, which sends no notification until that is turned on.
- **Over the limit, said once**: the stamp on the note read "Over by ₹1,018" under a figure that said "₹1,018 over today". It
  now reads "Over the limit".
- The new wording is in Malayalam, Hindi and Tamil. A sentence that began "From 1 January…" was caught by the pattern for
  "From {someone}", so it begins with "Banks…" instead.
- Tests: `test/v141-test.js`; `LogicTest` covers `smsMissed()` and `lateOk()` (113 checks). The checks in `v136-test.js` and
  `v139-test.js` that described the battery row now describe its absence.

## New in 1.40

Most of this lives in one object, `core.x.more` (`normMore()`, read with `MO()`), and in one block of the page between the
"1.40" markers. All of it is off or empty until used, and stays on the phone; only what is ticked to be shared goes into a
couple or family update.

- **Days and habits, a new group under Tools** (`toolsMore()`), with a jump chip and a place in Find a tool:
  - **Special days** (`daysSheet()`, `sdOne()`): birthdays, anniversaries and other days, with the year if known (for the age it
    brings) and a gift budget. Home shows a card from a week before, with Note a gift (the existing gift planner) or Not today.
  - **Money to-dos** (`todoSheet()`): fees to pay, forms to send, each with a date and an amount if it has one. Home shows what is
    due today or late.
  - **Money habits** (`habSheet()`, `habRun()`): one small thing a day, ticked, each with its own streak.
  - **A challenge each month** (`MCH`, `mChall()`, `badges()`, `milestones()`, `yearSheet()`): twelve set challenges worked out from
    what is already logged. A month with nothing logged is not won, and months before the first data are shown greyed rather than missed.
  - **Mood and money** (`moodSheet()`): one tap a day and a line about whether spending follows mood. Never part of an update, and
    **left out of the Play build** (`PLAY`), since Play may count it as health data.
  - **Memories** (`memSheet()`, `memPhoto()`): a line and a photo from a day, the photo taken through the phone's camera app as for receipts.
  - **Truth or dare** and **Toss** (`todSheet()`, `tossSheet()`), and **a thought for the day** at the foot of Home (`thoughtHtml()`), with Hide.
  - **Planner** (`planItems()`, `plannerSheet()`): a calendar of the month (this one and the next two) with bills, savings dates, card
    bills, debits the bank told of, special days, to-dos and trips, and those the family shared, each with their name. A tap on a day
    shows only that day.
- **Home** (`homeMore()`): limits nearly used or used up this month (`capHot()`), a special day coming up and to-dos for today, all
  inside the existing notices group below the figure for today and the box to log a spend. Under today's figure, one line says how
  the month is going (`homeHealth()`), the same word as the Month view, and opens it.
- **The Month and Year views** (`monthHealth()`, `monthMore()`, `yearMore()`): whether the month is on track, needs a watch or is over,
  the share of what came in that was saved, and each category's change against last month (`catDelta()`, `catDeltaNote()`).
- **For two and for the family** (`shMore()`, `shTakeMore()`, `famStreak()`, `boardSheet()`): an update can carry a note, the to-dos and
  days ticked to be shared (without a year of birth), trips whose dates are ticked to be shared (`tags[].sh`), and the dates logged,
  for a streak kept together. No amounts go with the dates.
  The Family board shows the streak and the notes that came; the others' to-dos and days show in Money to-dos and the Planner with their
  name. What came from someone no longer in the family is let go when the next update is added.
- **The phone side**:
  - A **second widget**, Coming up (`DueWidget`, `res/layout/widget_due.xml`): the next bills due (`Logic.dueLines()`) and two
    spends logged often as buttons. A tap on one (`QuickReceiver`, `Logic.quickLine()`) writes it to `quick.txt` for the page to log
    the next time it opens (`quickTake()`), and counts it against today at once in `pending.txt` (source `q`). The page's
    `NV.quickTake()` hands the taps over and takes them out of `pending.txt` (`Logic.dropQuick()`), so nothing is counted twice.
    The widget checks the spend it was drawn with (`sig`) before logging, so a list that changed since is redrawn instead.
  - **A morning brief** (`Logic.briefNote()`, the `nBrief` switch in Notifications): today's limit and what is coming up, every
    morning, in place of the bills-only one.
  - **Two more shortcuts** on a long press of the icon: Scan to pay and Bills (`takeAction()`).
  - **A note when a monthly limit is 80% used, and when it is used up** (`CapAlert`, `Logic.capNote()`), the moment a bank SMS, a
    payment app's notification, a bank app's alert, a category button on a spend's notification or a widget spend takes it there.
    The page gives each limit and what it had counted under it (`lim=`, `limm=`), and writes `capmap.txt`: the steps of
    `guessCat()` as text (payees sorted before, learned words, your categories' names, the built-in words), so the phone side can
    put a payee's spend under the same category the app will (`Logic.CatMap`). Spends that came in since the app was last opened
    are added by category. Each limit is said once a month at each level (`capnote.txt`). With amounts hidden, no figures.
  - **Notes of their own for special days** (the day before and on the day) **and money to-dos** (on their day), at 9 in the
    morning (`Logic.dayNote()`, `Logic.todoNote()`), and **for money habits not ticked**, at 9 at night (`Logic.habNote()`, `hab=`).
    With the morning brief on, the brief names special days and to-dos instead. Each of the four has a switch in Notifications
    (`ncap=`, `nday=`, `ntodo=`, `nhab=`), on until switched off.
  - The page tells the phone side the special days and to-dos to mention (`evt=date|kind|name|gift budget or amount`), the limits
    nearly used (`caps=`), the brief switch (`nbrief=`), the two quick spends (`quick=`) and the rest above, in `statusMore()`,
    `statusQuick()` and `statusCaps()`. The notification texts are in `Tx` for Malayalam, Hindi and Tamil (94 of them now).
- The new wording is in Malayalam, Hindi and Tamil (`tools/gen_ml.py`, `tools/lang/`). Phrases with a number in them are one
  piece of text each, so they translate as a whole.
- **Put right while reviewing**: the date beside the name at the top is hidden when it does not fit, rather than cut to "F…"; the two
  report buttons under Month go one under the other on a narrow phone or with large text, instead of breaking a word; the days of the
  week over the three calendars (Month, Bills, Planner) are in the app's language (`wkHead()`); the Month view's forecast line and
  its calendar's spoken labels had no Malayalam, Hindi or Tamil, and now have.
- Tests: `test/v140-test.js` (97 checks) and `test/v140-lang.js` (every new screen in the three languages, listing any English left
  and any date in English). `LogicTest` covers the brief, the widget's lines, a quick tap, `dropQuick()`, the category of a payee,
  the limit notes and the three reminders (103 checks).

## New in 1.39

- **Basics or Everything, in one line** (`simpleHome()`): the switch at the top of Home is now one word and a switch at the right end of the
  streak's line, so it takes no row of its own. The word is the layout in use, and flipping it says in a toast what changed.
- **Is everything connected, on Home** (`linkCard()`): a card lists what the phone must allow for the app to log by itself (bank SMS, app
  alerts, the battery setting once alerts are on, reminders), each with a tick or an empty ring. It shows until all are on, or until
  Later has been tapped three times (`core.x.linkNo`), three days apart (`core.x.linkAt`). While it shows it stands in for the single
  offers Home used to make one after another. Bank emails are a choice (`opt`) and are not counted.
- **The same list after the welcome sheet** (`linkFirst`): a new install opens it after Start. Anything started from the list (the SMS
  question, Android's list for app alerts, the first reading of the inbox) leads back to it (`linkFrom()`, `linkReturn()`). The SMS row
  always shows what will be read before Android is asked.
- **Possible duplicates for a month** (`dupFind()`, `dupMonth()`, `dupSheet()`): the look for one payment logged twice now also runs over a
  whole month. Spends shows a button with the count when there are any, and the list offers Keep one or They are two for each pair.
- **Buttons that look like buttons** (`tall()`): the wide buttons in Settings carry a picture and an arrow. Small buttons and text
  buttons take a tap a little outside their edge (`::before`), without changing size.
- **Text size on the first screen**, and Speak and Scan written under the two buttons beside Log spend.
- A sheet that takes another's place starts at its top (`openSheet`), and a sheet can say what happens when it closes (`closed`).
- The second half of the streak's line (", log today to keep it") is now translated; it was a piece of text by itself with no wording.
- Tests: `test/v139-test.js` (111 checks). `test/sample-data.json` is someone who has put Home's card away (`x.linkNo: 3`), so the
  tests written before 1.39 see Home as they did.

## New in 1.38

- **Back up to Google Drive** (`backupSend()`, `DRIVE_PKG`): a button in Settings, Backup and export, and the first button of
  the monthly reminder. The backup file is handed to the Drive app with `NV.shareFile()`, which opens Drive's own upload
  screen; if Drive is not on the phone, Android's list of apps opens instead. The app still asks for no internet permission:
  it is Drive that uploads. **Send a backup to another app** does the same through Android's share screen, for email or any
  app that takes a file. With a backup password set the file goes out locked. Whether the other app finished is not something
  this one is told, so the month's reminder counts from the handing over. Restoring is unchanged: Restore from a backup opens
  Android's file picker, where Drive is one of the places.
- **The fonts for Malayalam, Hindi and Tamil are files of their own, and are now really used.** They were carried inside the
  page as text (0.5 MB of it) and stated their width as "normal", while the Latin face states a range. A browser groups the
  faces of a family by weight, width and slant before it looks at which letters each covers, so the three were left out and
  never loaded: Malayalam, Hindi and Tamil were being drawn in the phone's own font. `tools/assemble.py` now writes them as
  `font-ml.woff2`, `font-hi.woff2` and `font-ta.woff2` beside the page, with the same width range as the Latin face. A browser
  fetches one only when letters of that script are on the screen; a phone kept in English fetches none. The page is 1.27 MB
  (it was 2.85 MB in 1.36), and with the CPU slowed six times it opens in English about a tenth faster again.
  If a phone cannot load a font file, the text falls back to the phone's own font, as before.
- **Ask in Hindi and Tamil: 28 more kinds of answer** (`ASK_W`, `askSet()`): cash in hand, balances and each account or
  wallet, card dues and one card, what is owed to you and what you owe, subscriptions, monthly limits, one bill, one goal,
  the average, the count, the biggest and the latest spends, days over the limit, money in against money out, cash
  withdrawals, refunds, how you paid, what is waiting, moved between your accounts, credit used, the longest wait on a card,
  what is spare before payday, payments to one person, and the date. Each is worked out exactly as its English one is.
  How-to answers, tips, a payee looked up by name and the best card for a shop still answer in English.
- **The statement from the notice**: the notice about money that left with no message has a third button, Check the
  statement, which opens the file picker (`acall()` takes a second link).
- **One payment told twice is counted once, more often** (`twinOf()`, `nearItem()`): a bank tells of a payment by SMS and in its
  own app, and a payment app tells of it too. The tellings were joined when they came within ten minutes of each other. A later
  one, such as an SMS held up by the network or an email, made a second entry. Now a telling up to an hour later is still joined
  when the account is the same and either the payee or the balance afterwards is the same; an account named by four digits in one
  place and six in another is the same account (`sameEnd()`); a refund told as plain money in is the same thing; and a payment
  app's alert and the bank's message are joined for up to an hour when they name the same payee.
- **When it cannot be sure, it asks** (`dupPairs()`, action `dupone`): two entries of the same amount within three hours, read
  from two different places, which the rules above did not join, raise a notice on Home: "₹523 to Ramu Stores may be logged
  twice". Keep one leaves the earlier entry, gives it what the later one knew, and puts the later in the bin so that reading the
  messages again does not bring it back; Undo is on the toast. They are two keeps both and does not ask again. An entry read
  from a bank's app or mail is marked (`sr`), so that two SMS, or two alerts from the same kind of place, are never asked about.
- What's new lists 1.38, then 1.37 for anyone who has not seen it (`#wn-37`).
- Tests: `test/v138-test.js` (53 checks).

## New in 1.37

- **Each language in a file of its own, read only when it is used.** The Malayalam, Hindi and Tamil wording used to sit inside
  the page, which made it 2.85 MB and had every phone read all three at every start. `tools/gen_ml.py` now writes
  `web/lang-keys.json` (the English strings and the patterns, once) and `web/lang-ml.json`, `lang-hi.json`, `lang-ta.json`
  (each language's wording in the same order). `tools/assemble.py` tells the page only which languages there are
  (`LANG_HAVE`) and copies the files beside it; `build.py` puts them in the app. The page asks the phone for one with
  `NV.langPack(name)` (`MainActivity.Bridge.langPack`, which reads `assets/lang-<name>.json`) the first time that language is
  wanted (`langRead()`, `langPack()`). A phone kept in English never reads them; one kept in Malayalam reads only Malayalam,
  and Ask's hand-written Malayalam answers need none. The page is now 1.72 MB. Served from a website the page fetches the
  same files itself; opened as a bare file on a computer it has English only.
- **A quicker way through the patterns** (`reLit()`, `mlOne()`): a piece of text that is not a whole known string used to be
  tried against all 815 patterns, and running each of them for the first time is what made a screen in another language slow
  to open. For each pattern the app now works out a run of plain letters that any matching text must contain, and rules the
  pattern out by a plain search when the text lacks it: about five patterns are run for a string instead of hundreds. The
  result is the same; `test/v137-test.js` runs both ways side by side over the screens in all three languages
  (`window.__mlAudit`). `mlText()` also remembers what it has worked out, since a screen is drawn again at every tap, and
  `mlDates()` no longer builds its four expressions on every call.
- **Measured** with the CPU slowed six times, as a stand-in for a modest phone: opening in English went from about 1.22 s to
  1.06 s, and in Malayalam from about 1.76 s to 1.47 s. The first screen's translation itself went from about 260 ms to 40 ms.
- **About the developer**: three sentences in About and support (`#sp-intro`) in place of two, and the note about the QR
  reader's licence moved to the foot of the sheet so that Buy me a chai stays on the first screen. The Play build shows
  `support.uruppika@gmail.com` as the address to write to (`DEV.mail`), in the list, in the form and in the privacy policy;
  the build from the website keeps the address it had.
- **Check last month against the bank statement** (`stmtCallout()`): in the first ten days of a month, on a phone whose bank
  SMS or app alerts were being read the month before, Home offers to bring in last month's statement, which adds only what
  the log lacks. Not this month puts it away (`core.x.stmtFor`), and so does opening a statement that covers that month.
- **Keep a backup off this phone** (`bkCallout()`): every thirty days, once there are ten spends in the log, Home asks for a
  backup file to be saved outside the phone. Saving one, from the reminder or from Settings, starts the month again
  (`core.x.bkOut`); Not now does the same (`core.x.bkAsk`). The two reminders are shown one at a time, the statement first,
  and only when Home has no other question of that kind waiting (`careCallout()`).
- **Settings, Bank and payment apps**: the note at the top says the same thing in a third of the words (`#nf-intro`).
- What's new lists 1.37, then 1.36 for anyone who has not seen it (`#wn-36`).
- Tests: `test/v137-test.js` (78 checks). `test/mock.js` now carries the language files and hands them over as the phone
  does, noting which were asked for.

## New in 1.36

- **Scan to pay** (`scanSheet()`, `qrPhoto()`, `paySheet()`, `upiDone()`): a button beside Log spend takes a picture of a UPI
  code with the phone's own camera app, or picks one from the phone, so the app still asks for no camera permission. The code
  is read on the phone by jsQR (`web/qr.js`, Apache 2.0, loaded only when a code is scanned; its licence is `web/qr-licence.txt`
  and travels in the app). `upiParse()` reads a UPI link and the longer Bharat QR on a shop's stand. The spend is logged first,
  then `NV.upiOpen()` hands the code to a UPI app as it was read; the amount is added only when the code has none and is not
  signed. The UPI app's answer comes back through `TP.onUpi()`: success keeps the spend, failure removes it, and no answer
  asks "Did the payment go through?", on a sheet and then on Home until it is settled. The bank's SMS or a payment app's alert
  for the same amount joins the same entry and settles the question (`core.x.qrp`).
- **Money that left with no message** (`gapCheck()`, `gapExplained()`): when a bank's message states a balance lower than the
  one it last stated less every payment read since, the rest went out unseen. Home says how much and between which two times,
  with Log it and Not a spend. It waits a quarter of an hour, takes the notice back if a late message for that amount arrives,
  ignores gaps over Rs 5,000 and messages from before the check began (`core.x.gapFrom`), and can be switched off in Settings
  (`core.x.nogap`). Rupee accounts only.
- **Is everything connected?** (`linkSheet()`, `linkRows()`): one sheet, from Settings, Bank and payment apps, with a row
  each for bank SMS, app alerts, bank emails and chats, battery and reminders: whether it is reaching the app, when something
  was last read, and a button that puts it right. Home says "Keep the alerts coming" once when alerts are read but Android may
  stop the app to save battery. `info()` now reports `batt`, `nlc` and `seen`; `NotifListener` notes when an alert of each
  kind was last taken in (`nlseen.txt`, times only), and `MainActivity.onResume()` asks Android to bind the listener again
  when it was stopped.
- **Ask in Hindi and Tamil** (`askSet()`, `ASK_W`, `askLang()`): sixteen kinds of answer (what is left, the forecast, spending,
  where it went, bills, EMIs, goals, afford, streak, payday, the limit, balances, a comparison, the month's end, income, help)
  and the reply to a spend told in words are worded afresh in each, as they are for Malayalam. A question typed in Hindi or
  Tamil letters, or in English letters (`ASK_HINGLISH`, `ASK_TANGLISH`), is understood. Any other answer is taken through the
  screens' wording a line at a time and stays in English where that has none.
- **More of the app in Malayalam, Hindi and Tamil**: the leftover-from-last-cycle notice and its sheet, the payday notice, the
  tips at the top of Ask, and everything new in this version. `node test/lang-crawl.js ml` walks every tab, every Settings
  page, every tool and the main sheets, and lists what is still in English.
- A notice now keeps its first time across restarts (`o.al` in `normCore`).
- Tests: `test/v136-test.js`, with pictures of QR codes in `test/files/qr/` made by `tools/make_test_qr.py`.

## New in 1.35

- **It asks before closing** (`leaveAsk()`, `sheetDirty()`): closing a changed form with the cross, a tap outside it, Back or
  Escape asks "Save your changes?" with Save, Discard and Keep editing. Only a form with a Save button asks, and only after
  something in it was touched and changed; Cancel still closes at once. A sheet whose state is not in its inputs gives its
  own `dirty()` (the app picker does).
- **App alerts, from Home** (`nfCallout()`, `nfSheet()`): Home offers "Catch payments that send no SMS". The sheet says what
  is read and what is kept before Android's list opens, and the switch in Settings opens the same sheet. When it is on in the
  app but Android has not allowed it, Home shows "Allow app alerts in Android". `core.nf.asked` remembers "Not now".
- **Ready for fewer bank SMS**: from 1 January 2027 a bank need not send an SMS for an electronic payment of Rs 500 or less,
  and must send an email where it has the address. The app says so to rupee users where it offers app alerts, and Settings
  says what a mail alert needs. The reader (`SmsParser`) learnt three wordings banks use in mail: "Thank you for using your
  ... Card ending 4321 for Rs 349.00 at SWIGGY" is a spend, a UPI reference gives its payee (`UPI/P2M/635112345678/RAMU TEA`,
  `UPI-635112345678-RAMU TEA STALL`), and a name after a UPI address is used in place of the address.
- **Everything from the start**: a new install opens in the Everything layout. An install that already chose keeps its choice.
- **Basics or everything, on Home** (`simpleHome()`): a "Show everything" switch at the top of Home, under any notices, in both
  layouts. It sets the same `core.x.simple` as "How much to show" in Settings, and replaces the line Home used to show only
  in the basics.
- **Source code** link in About and support, to this repository.
- **The code is in `app.uruppika`** (`src/app/uruppika/`), and the app's own actions are named `app.uruppika.*`. The website
  and Personal builds keep their install ID, `app.tillpayday` (`WEBSITE_PACKAGE` in `build.py`), so updates still install over
  old copies and keep their data. Because the classes moved, anyone who added the home-screen widget or the quick-settings tile,
  or allowed reading bank and payment app alerts, sets that up again once after updating. What's new says so.

## New in 1.34

- **Privacy policy** in About and support (`privacySheet()`): what Uruppika reads, what it keeps and what never leaves the
  phone, with a link to the full policy on the website.
- **A clearer question before SMS access** (`smsSheet()`): before Android asks, the app says what it will read and why, with
  "Agree and turn on" and "Not now". Logging by hand works without it.
- **The Play build** (`python3 build.py play`) has its own package name, `app.uruppika`.

## New in 1.33

- **Ready for Android 16**: the app targets API 36, reaches the edges of the screen on new phones, and the back gesture still
  closes what is open first.

## New in 1.32

The developer's UPI code under Buy me a chai. Page only: no new class, bridge call or permission.

- **The code** (`DEV_QR`, `qrBits()`, `qrSvg()`): 33 rows of 33 squares, one hex string a row, drawn as an SVG under the two buttons
  of the chai page (`#sp-qr`). It carries `upi://pay?pa=…&pn=…`, the same link as the code his bank draws, with no amount: the
  person paying types it. It is black on white in both themes so that a camera reads it. `tools/make_qr.py` makes the rows from
  the link (it needs the `segno` package) and writes `test/qr-expected.json`, which the tests compare with what the page draws.
  **If the UPI ID changes, change `DEV.upi`, the link in `tools/make_qr.py` and the rows together.**
- **Share the code** (`qrDraw()`, `shareqr` in `chaiSheet()`): a 1080 by 1350 picture with the code on a white panel, the name and
  the ID, handed to `NV.shareImage` as the month card is. The line at its top is in the app's language (`cardTr()`).
- **What is new**: one row, with the three of 1.31 under it for someone coming from 1.30 or earlier (`#wn-31`).
- Wording in Malayalam is `_T32` in `tools/gen_ml.py`; Hindi and Tamil are in `tools/lang/`.
- Tests: `test/v132-test.js` (41 checks). The code was also read back with a QR reader from screenshots of the page in both
  themes and three languages and from the shared picture.

## New in 1.31

Tools as the fifth place at the bottom, Settings as a list of its parts, and the way to a newer version made plain.
One new line from the phone side: `NV.info()` now carries `bd`, the day the version was made (`BuildInfo.BUILT`, set with the
version). No new permission.

- **The bar at the bottom** is Home, Spends, Bills, Money, Tools. The tab keeps its old name inside the page (`data-tab="plan"`,
  `cur === 'plan'`); `plSeg` is `'tools'` for the list and `salary`, `savings` or `limits` for a plan page. Tapping Tools always
  opens the list. The three plan pages are its first rows (`#tools-yours`, `planRow()`), show a three-way switch among
  themselves, are titled Plan and have the arrow in the bar. A side panel was considered and left out: it would hide the five
  places behind one more tap, which is the problem this release is about.
- **Two levels, one arrow**: `deep()` says whether the screen is a second-level page (a plan page, or a part of Settings) and
  `goUp()` goes up one. The arrow in the bar and the phone's Back (`TP.onBack`) both use it.
- **The Tools list** gains a row of jumps to its seven groups (`#tl-jump`, the same `.jump` as Settings, put away while the
  box has a word in it) and a last group, The app: Settings, About and support, Get the latest version. Every row, these
  included, can be a shortcut on Home; a plan page is kept in `core.x.pins` as `pseg:salary`. Home's All tools shortcut is gone.
- **Settings** (`setParts()`, `setIndex()`, `vSettings()`): `setSec` is `''` for the list, a part's name for that part alone, or
  `'all'` for every part on one page with the row of jumps (the 1.30 page, still offered at the foot of the list). The parts
  are not written twice: `pAuto()` is cut at its headings (`<h2 id="set-h-…">`). Each row of the list says how its part is
  set. `#view[data-sec]` says which page is showing. The gear always opens the list.
- **The version** (`updCard()`, `verAge()`): a card under the maker's card with the version, the day it was made, What's new
  and Get the latest version. From 45 days on it says how many days ago, the card is marked and the button is the filled one.
  The app still cannot look online; the date is all it has to go on.
- **Directions**: every sentence that said "under Plan, Tools", "under Plan, Savings" or "on the Plan tab" (61 in the page,
  with their wording in three languages) now says "under Tools", "under Tools, Savings goals" and so on.
- **Looked at, frame by frame**: every screen and all forty tool sheets, in English and at
  320 px in Malayalam, Hindi and Tamil, checked for anything off the side or cut. Three sheets that could only say where to
  go next (Balance forecast, Yearly costs, Fee waivers) now have a button that goes there (`leaveTo()`). A Tamil line in
  Bills that ran under the amount was shortened, and the small line of a row can now wrap inside a long word.
- **Tests**: the helper `nav(page, 'settings')` opens the all-on-one-page view (`allSet()`), which is what the older checks were
  written for; `test/v131-test.js` covers the list, the pages and the rest of the above.

## New in 1.30

What was deep, brought up. Page only: no new class, bridge call or permission.

- **Why**: measured on a 390 by 844 screen, Settings was 3,714 px long with Language starting at 2,437 px and About at 3,111;
  the forty tools were two taps away (Plan, Tools) in a list 2,950 px long; the two reports were at the foot of the month view.
- **Settings in a new order** (`vSettings()`): the card about who made the app, then Language, Currency, Solo/couple/family,
  How much to show and Text size, then the switches (`pAuto()`), then Your data and Updates. `#set-jump` is a row of buttons
  that stays under the title (`position:sticky`) and takes the page to a part (`jumpTo(id)`, headings `#set-h-…`). Without the
  phone there are no switches, so the row is left out. The foot has a What's new link.
- **Who made it** (`madeCard(id, home)`): at the top of Settings (`#set-made`, which carries `#set-about`) and at the foot of
  Home (`#home-made`), where Hide this puts it away (`core.x.nomade`). Not shown over made-up data.
- **Buy me a chai** (`chaiSheet()`): its own sheet. Five amounts and Other amount, which opens a field (₹1 to ₹1,00,000, paise
  kept); the amount is shown large, and a line says whose name to look for in the UPI app. The page about the developer
  (`supportSheet()`) has a card near its top that opens it, in place of the old block near its end.
- **Shortcuts on Home** (`shortHome()`, `pinsSheet()`): All tools, then up to eight chosen (`core.x.pins`, or `PIN_DEF` when
  nothing is chosen). The list to choose from is read off the Tools list itself (`toolCat()` parses what `pTools()` returns), so
  a tool added there is offered here with the same name; three actions from Settings follow it (bring in a statement, save a
  backup, export a spreadsheet). Put away with the tools when only the basics are shown.
- **Find a tool** (`#tl-q`, `toolFilter()`): hides the rows without the word, looking at what is on screen in the current
  language and at each row's English name (`data-en`), and hides a heading left with no rows.
- **The month view** has its two reports as buttons under the totals (`#mo-quick`) as well as at its foot.
- **The top bar**: on Home the date gives way before the app's name does (narrow screens in Malayalam cut the name).

## New in 1.29

Hindi and Tamil, beside Malayalam. No new permission, no new bridge call.

- **One language file, three languages.** `tools/gen_ml.py` now writes `web/lang.js`: the English strings and the patterns once,
  and for each language its wording in the same order (`{k, r, l:{ml, hi, ta}}`). Malayalam is still written in the generator;
  Hindi and Tamil are in `tools/lang/hi.json` and `tools/lang/ta.json`, keyed by the English string or the pattern, so adding or
  moving a string does not shift them. The generator says, for each language, what has no wording, what is no longer in the
  app, and any wording that asks for a part its pattern does not catch. `LANG_DUMP=file python3 tools/gen_ml.py` writes the
  list of strings and patterns for a translator.
- **In the page**: `langPack(code)` builds a language when it is first asked for; `LANG` is the one the screens are in and
  `LANG_ML` stays for Ask's Malayalam answers. `LANG_WORDS` has each language's days and months, `READ_AS` the words for what a
  typed spend was read as, and the reminder to a friend is written in the language. A language the build does not have opens
  in English.
- **What is not in Hindi or Tamil yet**: Ask answers in English (its questions are offered in the language, and it reads English
  ones), and speech is heard as Indian English. Settings says so under the language switch.
- **Notifications and the widget** (`Tx.java`): Hindi and Tamil wording for all 69 texts, lists in the same order as the
  patterns, and a day and month inside a notification written the way the page writes it ("5 दिसं", "5 டிச").
- **Fonts**: Anek Devanagari and Anek Tamil are built in beside Anek Latin and Anek Malayalam (`fonts/`, SIL Open Font
  License). With the two languages' wording that makes the APK about 1.04 MB, up from 0.66 MB.
- **Found on the way**: the "Log again" label on Home was written by the stylesheet and so stayed in English in Malayalam too;
  it now follows the language. The share-and-count line of the any-dates report ("88% · 1 spend") had no wording in any
  language. The three labels over the month's totals can now wrap.
- **Not proofread**: the Hindi and Tamil wording was written without a native reader going over it. `test/v129-test.js` checks
  that nothing stays in English that Malayalam has wording for, that every screen fits, and what the page writes itself; it
  cannot say whether a sentence reads well.

## New in 1.28

PDF bank statements. One new class on the phone side (`Pdf.java`), two new bridge calls, no new permission.

- **Reading the file** (`Pdf.read(bytes, password)`): pure Java, no library, nothing sent anywhere. It finds every object by its
  `12 0 obj` heading (so a damaged cross-reference table does not matter), unpacks object streams, opens a file locked with the
  standard handler (RC4 40 to 128 bits, AES-128, AES-256 in both its forms; the reader's or the owner's password, and an empty one
  is tried first, which opens files locked only against changes), undoes Flate, LZW, ASCII85, hex and run-length packing, and
  follows the text operators of each page with each font's own map to letters (ToUnicode maps, or the encoding and glyph names of a
  one-byte font; the usual widths stand in for the standard fonts that list none). It hands the page lines of phrases, each with
  where it starts and ends across the page. Text may run any of four ways on a page; the way most of it runs is the page.
- **Finding the table** (`pdfRows(lines)` in the page): the headings are found by their words (up to three lines of them, stacked
  ones joined); the columns are the strips of the page the payment lines fill, each named by the heading over it; and the lines
  of one payment are gathered into a row, the widest gap between two dated lines being where one ends. A date broken over two
  lines is put back together, a narration broken at a hyphen runs straight on, and a second line of amounts under a payment
  that has its own (a total) is ignored. The rows then go through `stParse()` like an Excel statement's.
- **A locked file**: the phone answers `{"kind":"pdf","why":"locked"}` and keeps the bytes in memory; the page asks for the
  password (`pdfWordSheet()`), `NV.statementWord(word)` tries it, and `NV.statementDrop()` lets the bytes go. The password is
  never written anywhere. Other answers: `"wrong"`, `"scan"` (no words: a picture), `"cant"` (a lock it does not know).
- **Limits, said in the app**: the preview says it was read from a PDF and to check a few amounts. A table it cannot follow is
  refused, not guessed at (for instance a date wrapped over three lines, as in `test/files/cr-sbi.pdf`).
- **Test files**: `test/files/*.pdf` are made-up statements written by reportlab, wkhtmltopdf, LibreOffice and Chrome, repacked
  and locked with qpdf (`tools/pdf-fixtures/make.py` and `chrome.js` made them; they are not needed to run the tests). The page
  tests require each to come out exactly as a CSV of the same account does. No real bank's PDF has been tried.

## New in 1.27

A shopping list. Nothing new on the phone side.

- **Shopping list** (`core.x.shop`, `shopSheet()`, `shopAdd()`, `shopPrice()`): under Plan, Tools. Several things can be typed at
  once with commas, a tap ticks one off, and what is got can be cleared or turned into a spend under Groceries. A thing whose
  name is in the price book shows its last price, and the list gives a rough total. "Send the list" shares what is still to buy
  as a message. In couple or family mode the open part of the list goes in the household update (`list` in `shUpdate()`), and
  the others' lists show under yours with a button to add each thing to your own.

## New in 1.26

Four more tools. Nothing new on the phone side.

- **Another money app's export** (`stColumns()`, `stParse()`, `appCat()`, `APP_CATS`): the statement reader now also takes the Excel
  or CSV export of another money app. It knows a category column (and maps the name to one of ours, else Other), a note column,
  a type column that says income or expense, amounts written with a minus for spending, semicolons between columns, dates with
  the month first, and it leaves transfers between one's own accounts out. Entries already in the log are skipped as before.
- **Price book** (`core.x.pb`, `pbSheet()`, `pbEdit()`): things bought again and again, each with its prices by date. It shows how
  far each has moved and the average move of those with at least a month of history.
- **Donations** (`core.x.don`, `donSheet()`, `donEdit()`): who was given what, by financial year, with the ones that carry an 80G
  receipt marked and totalled. A donation can also go into the log, outside the daily limit.
- **KSEB bill estimate** (`KSEB_STEP`, `KSEB_FLAT`, `ksebEnergy()`, `ksebSheet()`): the bill for a home connection in Kerala from two
  meter readings, for one or two months. Up to 250 units a month each block has its own rate (3.35, 4.25, 5.35, 7.20, 8.50); above
  that every unit is at one rate (6.75 to 9.20). Duty is a tenth of the energy charge. The fixed charge with meter rent, and the
  fuel surcharge, are typed from the last bill because they vary. It warns when a bill is close to the higher rate. Shown only in
  rupees. **The rates hold until 31 March 2027 (`KSEB_UNTIL`); a revision from April 2027 has been proposed and must be put in.**

## New in 1.25

Four things to work out, in a new Tools group. Nothing new on the phone side. What was last typed is kept in `core.x.calc`.

- **Old or new tax regime** (`TAX_NEW`, `TAX_OLD`, `taxNew()`, `taxOld()`, `regimeSheet()`): for salary income in India, financial
  year 2026-27. New regime: slabs at 4, 8, 12, 16, 20 and 24 lakh (0 to 30%), 75,000 standard deduction, nothing up to 12 lakh of
  taxable income, and just above it no more tax than the income above 12 lakh. Old regime: 2.5, 5 and 10 lakh (3 and 5 lakh free
  for seniors), 50,000 standard deduction, 80C to 1,50,000, 80D, exempt HRA, home loan interest to 2,00,000, NPS to 50,000, and a
  rebate up to 5 lakh. Both with 4% cess, without surcharge. 80C and 80D start from the tax-saving tally. Shown only in rupees.
  **The slabs must be checked after each Budget.**
- **Calculators** (`calcOut()`, `calcsSheet()`): a loan's EMI, a monthly SIP, a fixed deposit and a recurring deposit, the last two
  with interest added every quarter.
- **Gratuity** (`GRAT`, `gratCalc()`, `gratSheet()`): India (15 days a year on a 26-day month after five years, to 20 lakh) and the
  end-of-service rules of the UAE, Saudi Arabia, Qatar, Kuwait, Oman and Bahrain, with the cut on resigning where the law has one.
  The amount comes out in that country's currency. An estimate from the general rule; contracts and free zones differ.
- **PF estimate** (`pfCalc()`, `pfSheet()`): the balance after some years from what goes in each month, a yearly raise and the
  interest rate, with interest on each month's balance added at the year's end. Shown only in rupees.

## New in 1.24

A trip split with friends. Nothing new on the phone side.

- **The split** (`t.g` on a trip in `core.x.tags`, `tripCalc()`, `tripSheet()`, `tripPeople()`, `tripOther()`): in a trip or event,
  "Split it with friends". You name who was there; your spends under the trip count as paid by you (one that was only yours can be
  left out), and you add what each of the others paid. Everything is shared equally, and the app lists each person's balance and
  the fewest payments that square it. "Send the split to the group" shares that as a message, in the app's language.
- **A friend's file** (`tripOpen()`, `TRIP_MARK`): a friend who keeps Uruppika can send their spends on the trip as a small text
  file. It is added from the split, from Restore, or by pasting the message, goes under the trip of the same name, and a later
  file from the same person replaces the earlier one. It is not locked: it holds only that trip's spends and the sender's name.

## New in 1.23

A simpler start, and a card to share. One new call on the phone side (`NV.shareImage`), which needs no permission.

- **The basics, or everything** (`core.x.simple`, `simpleSet()`): with the basics on, the bar at the bottom has Home, Spends and Bills;
  Money and Plan are put away and nothing in them is changed. A new install starts that way (the welcome sheet asks), an update
  stays on everything. Settings has the switch, Home has a line that shows everything again, and a link that leads to Money or
  Plan turns the basics off by itself.
- **Month card** (`monthCardData()`, `monthCardDraw()`, `monthCardSheet()`): under Plan, Tools. The month on a 1080 by 1350 picture
  drawn on a canvas: the share of each category, days inside the daily limit, days with nothing spent, needs against wants and
  the change from the month before. No amounts. It goes out as a PNG through `NV.shareImage`, or as text. In Malayalam the card
  is in Malayalam.

## New in 1.22

The budgeting set, renewals, and a page about the developer. One new call on the phone side (`NV.open`), which needs no permission.

- **Limits that carry over** (`core.x.roll`, `capRows()`): a tick in Monthly limits. What was left of a category's limit last month is
  added to this month's. One month back only, and going over is not carried.
- **Needs, wants and savings** (`nwMonth()`, `needsSheet()`, `core.x.nw`): each category is a need or a want; bills and EMIs are needs.
  A month is shown against what came in (or the salary when no income is logged) and against an aim of 50, 30 and 20, which can be
  changed. Withdrawals, transfers, refunds, card bills, money lent and savings are not counted as spending.
- **Emergency fund** (`efInfo()`, `efundSheet()`, `core.x.ef`): the savings goals that count plus anything kept elsewhere, set against
  a month of essentials (typed, or the average of needs over the last three months), as months of cover against an aim of 3 to 12.
- **Renewals** (`core.x.ren`, `renSheet()`, `renEdit()`, `renDone()`, `renDue()`): insurance, a passport, a licence or anything with a
  date, what it costs and how often. Home says so a month before (two for a licence, six for a passport). "It is renewed" moves the
  date on and can log the payment.
- **About and support** (`DEV`, `supportSheet()`): under Settings. Who made the app, links that open in the browser, a form that
  opens the mail app with the message written (`NV.open` takes only https and mailto links), a UPI tip, and a share button. The
  developer's details sit in the one `DEV` object; an empty one hides its row, and the form shows only when `DEV.mail` is set.

## New in 1.21

Solo, couple and family. Each person keeps their own Uruppika on their own phone; what they choose to share goes between the phones
as a small locked file. The app still has no internet access, so nothing is live.

- **The mode** (`core.x.sh`, `shSetup()`): Just me, Two of us or Family, under Settings or Plan, Tools, Together. Solo is the app as it
  was. The setup takes your name, a word everyone in the household knows, the categories that are usually shared, and for two, whether
  to share equally or by a share in percent. Going back to solo hides it all and deletes nothing.
- **Ours and mine** (`sh` on a spend, `shDef()`, `shCan()`): a spend can be marked as ours. A new spend in a category that is usually
  shared starts as ours, bank messages included; the spend form has a Mine and Ours switch, and the log row says "ours". Money lent,
  transfers, withdrawals and refunds cannot be shared.
- **The update** (`shUpdate()`, `shSend()`, `shOpen()`, `shTake()`): "Send my update" makes a text file with the spends marked as
  ours for this month and the two before it, payments made to settle up, and what was put into shared goals. Nothing that is only
  yours is in it. It is encrypted with the household word (`NV.sealWith`, the same AES-GCM as a locked backup) and handed to WhatsApp.
  The other phone adds it with "Add an update someone sent", from Restore, or by pasting the message. An update is the whole of its
  three months each time, so a later one replaces the earlier one and adding one twice does no harm. A different word, another
  currency or your own update is refused with the reason.
- **Who owes whom** (`shMonth()`, `shOweAll()`, `shSettle()`): for two, each month adds up what each paid for the home and says who
  owes whom, with the last three months taken together as well. "I paid …" notes a payment for that month; it reaches the other phone
  with the next update. If the two phones' shares do not add up to 100, the screen says so.
- **A budget, goals and pocket money** (`shGoalSheet()`, `pocketSheet()`): an optional monthly budget for what is spent together;
  goals saved for together, where the same name on each phone is the same goal; and in Family, pocket money for a child or a parent
  with what has been given each month. Up to five other people are kept.
- The older whole-month totals (the 1.17 Family files) are still there: "Send or add a whole month's totals instead" in the new
  screens, and its own Tools row once someone has sent a month.

## New in 1.20

Seven things a money app is expected to have. Nothing here changes what the phone side does.

- **A sum in an amount box** (`calcOf()`, `num()`): "120+45", "500-45", "3*40" or "250/2" in any amount box is worked out, times and
  divide first. `num()` does it, so every form takes a sum. A plus button in the box carries the answer on (the number keyboard has
  no plus), the answer shows under the box while a sum is typed, and it replaces the sum when the box is left.
- **Sub-categories** (`SUBS`, `core.x.subs`, `subsOf()`, `guessSub()`, `subsSheet()`): a second level under a category, such as Fuel
  under Travel. A set comes with the app; your own are added in the spend form or under Sub-categories, and one that came with the
  app can be removed and brought back. A spend keeps its sub-category in `sc`; `addSpend()` guesses one from the note or the payee.
  The log row, the search, the spreadsheet (a last column) and the reports show it.
- **Split payments** (`partSheet()`, `splitJoin()`, `sg`): in a spend, "Split across categories" takes parts out into other
  categories. The parts are ordinary spends that share `sg`, the id of the spend it started as, so limits, charts and reports need
  nothing more. A part offers to join the split back into one.
- **Repeating spends** (`core.x.rep`, `repRun()`, `repSheet()`, `repEdit()`): under Plan, Tools, or "Repeat this spend" in a spend.
  Every day, every week on a day, or every month on a date (the last day in a shorter month), in the daily limit or outside it.
  `repRun()` adds what is due when the app opens and when it comes back to the front, catching up to two months; each spend it
  adds carries `rp`. One can be paused. A day that did not happen is deleted from the log like any spend.
- **Money I owe** (`core.x.owe`, `oweSheet()`, `oweEdit()`, `owePay()`): money borrowed from a person, with a date to give it back by
  and each repayment. A repayment can also go into the log outside the daily limit. It counts as owed in net worth, shows under
  Money, and Home says so when one is due within three days.
- **The month view**: each day of the calendar shows what was spent on it and opens that day (`spendDaySheet()`); "Where it went" is
  also a ring (`donut()`), and a category opens its sub-categories and each spend (`catMonthSheet()`).
- **A report for any dates** (`rangeSheet()`, `rangeData()`): under Spends, Month and under Plan, Tools. Any two dates, with quick
  choices for this month, last month, three months and this year; it can be printed, sent or copied like the month report.

## New in 1.19

Other currencies. The app was rupees only; now the currency is a setting, a spend or an account can be in a second currency, and money
sent home has a tally of its own. There is still no internet permission, so a rate is always one the user typed.

- **Your currency** (`core.cur`, `CURS`, `currencySheet()`, `setMainCur()`): the rupee, the UAE dirham, the Saudi and Qatari riyal, the
  Omani rial, the Kuwaiti and Bahraini dinar, the dollar, the euro or the pound, picked on the welcome screen or under Settings, Currency.
  `rs()` writes every amount: rupees keep the lakh grouping, the others group in thousands and show their coins in full, three places
  for the dinars and the rial ("KWD 12.500"). A currency with no sign of its own is written as its code and a no-break space.
  `r2()` rounds to the smallest coin of the currency and `rw()` to a whole unit only where a unit is small, as a rupee is.
  Figures built into the app in rupees (the hold amount, the starting daily limit, what counts as a small spend) go through `T()`,
  which scales them to a round figure. Changing the currency later changes the sign only: amounts already entered are not converted.
- **The phone side** follows: `status.txt` carries `cur=`, `Logic.Status.parse()` sets it, and `Logic.rs()` words the widget, the tile
  and the notifications in it. `Tx.java` and `web/lang-ml.js` match an amount in any of the currencies, so Malayalam works the same.
- **A second currency** (`core.fxr`, `keepRate()`, `rateSheet()`): `core.fxr` holds what one unit of each other currency comes to in
  your own, to six figures. A rate is asked for and shown as one of the dearer unit in the cheaper one ("1 AED = ₹23.10"), whichever
  of the two is yours (`ratePair()`). In a spend, "It was paid in another currency" takes the amount and the rate and fills in the
  Amount box; the spend keeps both (`fx`, as "AED 25"). A typed line such as "lunch 25 aed" is worked out at the rate given last and
  marked as about right, or opens the form to ask for the rate when there is none (`amountsIn()`, `parseSpends()`).
  A wallet or a hand-kept account can be kept in another currency (`cu`): its balance stays in that currency, and it counts in what
  you have and in net worth at the rate (`walletOwn()`, `walletShow()`, `spendIn()`).
- **Sent home** (`core.x.home`, `homeSheet()`, `homeEdit()`, `homeAll()`): under Plan, Tools. What was sent, what reached in the currency
  at home and so the rate, to whom and through what, added up by month and by year with the year's average rate. A transfer can also
  go into the log as a payment outside the daily limit. A payment answered as "Sent home" on Home is marked (`hm`), listed here, and
  can be given what reached. The rate of the last transfer becomes the rate for the currency at home.
- **Bank messages are still read in rupees.** With another currency as your own, nothing is read until there is a rate for the rupee
  (`inrWaits()`; Home says so and asks for it). After that a rupee payment, from an SMS, a bank's app or a payment app, is logged at
  that rate with the rupee amount kept, and nothing else is taken from the messages (balances, money in, card bills). In the
  background, `SmsReceiver` and `NotifListener` count nothing against the daily limit from a rupee message. Reading the messages of
  banks outside India needs their wording and is not built yet.
- **A fix for a new install**: until now the first session of a new install worked on data that had not been tidied, so the first
  scan of messages could stop with an error and the widget was not told the daily limit until the app was opened again. A new
  install now starts from tidied data (`normCore()` at the start and in `wipeAll()`).
- The backup viewer for a computer shows amounts in the currency of the backup. The made-up data follows the currency picked.

## New in 1.18

- **Something else, for a payment that needs a tap** (`OTHER_KINDS`, `otherSheet()`, `otherSave()`): every payment waiting on Home
  gets a "Something else…" choice. It opens ready answers (sent home, a loan EMI, rent, money lent, money paid back, your own
  account, an investment, insurance, medical, fees, a gift, a donation, a big purchase), the names the person has given before, and
  a name of their own with how it counts: a daily spend, outside the daily limit, or not a spend. A loan EMI or rent goes into Bills
  (a new monthly bill on the payment's day, or the running bill of that name, marked paid for the payment's month); money lent goes
  under To get back; a gift goes into the gift register; an investment counts as saved and can be added to a holding.
- When the payee's name points to one of them ("Fund to home", "Bajaj Finance", "Zerodha"), that answer is also offered on the
  payment itself, so it takes one tap.
- What is chosen is remembered for the payee unless unticked (`learn()`), so the next payment goes the same way by itself. Two new
  remembered kinds are applied when messages and notifications are read: `manual` (kept out of the daily limit) and `save` with no
  goal (an investment, with the holding in `h`). Editing such a payment later keeps what was remembered.
- The names the person gives are kept in `core.x.kinds`, eight at most, and can be removed from the sheet.

## New in 1.17

Eight things that use the phone itself. The app still asks for no internet permission; each of these hands over to another app on
the phone, or reads a file the user picks.

- **A bank statement** (`Sheets.java`, `stParse()`, `stSort()`, `stmtSheet()`): Settings, Backup and export. `Sheets.read()` turns an
  .xlsx, an older .xls (BIFF8), an HTML table saved as .xls, or text into rows; the page finds the heading row, reads each payment and
  credit, and sorts them: already in the log (same amount within a day, or brought in before), outside the daily limit (EMIs, bills,
  cash withdrawals, big payments), or a spend. Nothing is added until the user says so, and one undo takes the whole file back.
  PDF statements are not read.
- **Saying a spend** (`voice()`, `heard()`, `wordsToDigits()`): the microphone beside Log spend opens the phone's own speech screen.
  What it heard goes into the note, number words turned into digits, to be checked and logged like anything typed.
- **Bills and warranties** (`core.x.docs`, `docsSheet()`, `Photos.java`): a bill, its date, when the warranty ends and a photo. The
  photo is made smaller and kept as the file `ph-<id>` in the app's own folder; it is not part of a backup. Home says a month before
  a warranty ends.
- **Pay a bill by UPI** (`core.x.upi`, `billPayUpi()`, `payingFor()`): a bill with a UPI ID gets a Pay button that opens a UPI app
  with the amount filled in. The debit that follows, for the same amount within half an hour, marks the bill paid.
- **Bills in the calendar** (`billToCalendar()`, `billRrule()`): opens the calendar app's new-event screen with the due date and how
  often the bill comes round. The app has no calendar permission.
- **The lock screen and the pull-down panel** (`Notif.left()`, `LeftTile.java`): "left today" as one quiet line that stays on the
  lock screen, and a Quick Settings tile that opens the app ready for a spend. From Android 13 the phone can be asked to add the tile.
- **Family** (`core.x.fam`, `famMine()`, `familySheet()`): each person sends the month as a small file holding the total and the
  total for each category, and the app adds the household up. Files go out through `OutFiles`, a provider that serves only the
  app's own `cache/out` folder to the app the user picks.
- **A viewer for a computer** (`web/viewer.html`, embedded by `tools/assemble.py`): one page, saved from Settings, that opens a
  backup in a browser, locked or not, to read, search and print. It loads nothing from the network.
- Dates with a year are written without the weekday in Malayalam ("20 ഡിസം 2026").

## New in 1.16

Sixteen more things under Plan, Tools, grouped as Plan ahead, Keep track, Look back and Papers. All of it is kept under `core.x`.

- **Investments** (`core.x.inv`, `invSheet()`): what was put in and what it is worth, typed or as units times a price. Counted in net
  worth. A debit for a holding's monthly SIP (`sipFor()`) is added to it and kept out of daily spending.
- **Gold loans** (`core.x.pledges`, `pledgeInfo()`): simple interest from the day the loan was taken, less interest paid, the amount
  that closes it today, and a notice on Home within 30 days of the renewal date. Counted as owed in net worth.
- **Vehicles** (`core.x.veh`, `vehInfo()`): km a litre and the cost of a km from fill-ups with odometer readings, a service log, and
  notices for insurance, the pollution certificate and the next service.
- **Cashback and rewards** (`core.x.cb`): the parser marks cashback that has come in (`cb`), and skips cashback on offer. Into an
  account it is income named Cashback; on a credit card it is kept as money back, not income.
- **Automatic payments** (`core.x.mand`, `mandNote()`): the parser reads a mandate or autopay being set up or stopped as its own type,
  `mandate`. A debit whose message says mandate, autopay, NACH or ECS, and a debit told ahead, add the payee too. One that has taken
  nothing for three months is flagged.
- **Credit score** (`core.x.score`) and **salary history** (`core.x.sal`, `salRows()`: full salary splits, salary credits, and
  entries of your own with the parts of the payslip).
- **Wishlist** (`core.x.wish`): a want, a wait in days, and its cost in days of daily money. What was let go is totalled.
- **Challenges** (`core.x.ch`, `chInfo()`): a no-spend weekend, a week under a daily figure, 52-week saving. Only the start is
  stored; where one stands is worked out from the log each time. Home carries a line under the streak.
- **Month-end review** (`reviewSheet()`): the month against the one before, and one thing to change. Offered on Home in the first
  week of a month, and marked seen in `core.x.rev`.
- **Year in review** (`yearCard()`): the year on one card, with or without amounts, to send as text or print.
- **Rent receipts** (`rentSheet()`, `rentDoc()`): one for each month, with the amount in words (`numWords()`), dated when the log has
  that month's rent. They stay in English whatever the app's language, as does the second book's statement.
- **Lost-phone sheet** (`lostSheet()`): what to do first and who to call. Helpline numbers are typed by the user; none are built in.
- **Report a message** (`misreadSheet()`): from the 14-day check, the wording of a message with every digit turned into X, handed
  to WhatsApp. Nothing is sent by the app itself.
- **Made-up data** (`demoStart()`, `core.x.demo`): the welcome screen offers a look around before any data of your own. Messages are
  not read while it is on, and "Start with my own" erases all of it.
- **A second book** (`core.x.biz`): income, costs and profit of a side business, apart from the household. A spend can be moved to it.
- A fix: in Malayalam, a form field whose example text is left as it is (the wallet's "Amazon Pay") made the form freeze, because
  the same text was set again without end. Text that does not change is now left alone.

## New in 1.15

Everything added from here on is kept under `core.x` (tidied by `normX()`), so the older fields are untouched.

- **Tools**, a fourth view on Plan (`pTools()`), is where most of this lives.
- **Balance forecast** (`forecastFor()`, `forecastSheet()`): one account day by day until a week past payday. Bills, EMIs, card bills and
  savings are taken to leave from the account that pays the bills, on their due dates; debits the bank announced leave from the account
  they name; the salary arrives in `core.x.salAc`; the daily money can be counted or not. A bill with no due date is listed as left out.
  Home warns when the dip is more than five days off (`fcWarn()`), which is as far as the older low-balance warning looks.
- **What if** (`whatIfSheet()`): salary, a new EMI or bill, a bill that stops, more savings, and an EMI worked out from a loan, a rate and
  months. Nothing is saved.
- **Which debt first** (`debtSheet()`, `debtRun()`): loans in order of cost or size, each freed payment rolled on to the next, with an
  extra amount a month, against leaving each loan to run by itself.
- **Yearly costs** (`yearlySheet()`): bills that come less often than monthly as one monthly amount, and a "Yearly bills" savings goal
  that sets it aside. Bills can now come **every 2 months**.
- **Fee waivers** (`waiverRows()`, `waiverSheet()`): every card's waiver in one list. A card takes its annual fee (`fee`). Home says
  so when a card year ends within 60 days with the waiver not reached. (The waiver target itself, `fw`, dates from 1.3.)
- **Trips and events** (`core.x.tags`, an item's `tg`): spends under one name, taken by themselves while a trip is switched on,
  or brought in by date. `tagSum()` totals your own part and what is still to come back.
- **A spend shared with several friends**: "Arun, Rahul" shares equally, "Arun 300, Rahul" sets a share (`parseOwers()`). Each
  person gets a To get back entry.
- **Gift register** (`core.x.gifts`): given and received, by family and occasion.
- **Tax-saving tally** (`core.x.tax`, `taxRows()`): 80C and 80D for the financial year, from single payments, bills marked for a section
  (counted when marked paid) and savings goals marked for one (counted when money is added). The limits are the user's to set.
- **Gold by weight** (`core.x.gold`, an owned thing's `q` grams and `ct` carat): valued from the price of one pavan (8 g, 22 carat)
  that the user types. Something owned can carry the date it matures (`md`), told on Home a month before.
- **Noticed** gains a category running at twice its usual week or more (`weekPace()`).
- **Ask**: fee waivers, a trip by name, gifts with a family, the tax tally, the balance ahead, gold, which loan first, yearly bills and
  maturity dates, in English and Malayalam. These routes come before the lookups by name.
- In Malayalam, an account named inside a sentence reads "SBI (…1234)".

## New in 1.14

- **Net worth.** A third view under Money (`pWorth()`): what is held (bank balances, wallets, cash, savings kept outside the bank, money to
  get back, chitties paid into, anything added by hand) less what is owed (cards, loans, anything added by hand). `nwSnap()` keeps the
  figure for the current month each time the screen is drawn (`core.nw.snaps`), so a month ends with the last figure seen in it. A past
  month can be corrected or added by hand (`h:1`), and is then left alone.
- **More is read from messages** (`SmsParser`): a bank's own charge (`fee`), a spend in foreign money with no rupee figure (`fx`, `fa`),
  a debit told ahead of time (type `due`), a mandate or EMI that bounced (type `bounce`), a balance-only or low-balance alert (type `bal`,
  `low`), a deposit opened from an account (`sv`), a loan paid in (`loan`), and "converted into EMIs" notices (skipped). UPI Lite top-ups
  worded "added to your UPI Lite" count as a debit.
- **What the page does with them** (`ingest()`): charges are filed under Bank charges and kept out of the daily limit; foreign money is
  asked for once and the rate kept (`core.fxq`, `core.fxr`); announced debits are listed as coming up until their debit arrives
  (`core.up`, `upList()`); bounces, loans, deposits and low balances become notices on Home (`core.al`, `alertsHtml()`).
- **The user's own corrections.** In "See how messages were read", Fix says what a message really was, and by default makes a rule for
  messages like it (`core.fix`). The page writes the rules to `fix.txt`; `Rules.java` applies them on the phone side to SMS, to bank-app
  alerts and to a rescan. A message is "like it" when the sender matches and most of the words do.
- **Bills that come round less often.** `every` may be 3, 6 or 12 months from the month `mon`; or `nd` days with `next` the next date
  (`billDue()`, `repeatHtml()`). A **chitty** is a bill with a `chit` record: months in all, what was paid each month, and the prize.
- **Graphs, a year view and a month report.** `colChart()` draws the columns as SVG. Spends has Log, Month and Year. The report is laid
  out into `#print`, which is all that shows under `@media print`, and handed to Android's print screen (`Bridge.print()`), where
  "Save as PDF" is a printer.
- **Smaller things.** Hide amounts (`HIDE`, the eye in the top bar; the widget follows `hide=` in `status.txt`). Text size (CSS zoom).
  A minimum balance and the bank's app for each account. A weekly look at worked-out balances. A notice when payday passes with no
  salary. Category buttons on the "logged" notification (`CatReceiver`, `cat.txt`, `catScan()`). "Add a spend" and "Ask" on a long
  press of the icon (`res/xml/shortcuts.xml`). A reminder to send to someone who owes money (`Bridge.share()`). A password on backup
  files (`Crypt.java`: AES-256-GCM, key from PBKDF2; the password is kept in the app's own storage so the weekly backup can use it).
- **Chat-style messages.** With "Bank alerts in Messages, WhatsApp and email" on, notifications of the messages app are read when the
  sender is a bank or a business header such as VM-SBIUPI, for the RCS messages that never arrive as SMS.
- **Ask**: net worth (and a past month's), bank charges, chitties, debits told ahead. Tips, subscriptions, card bills, the longest time
  to pay and how-to answers now have Malayalam wording. A card, bill or goal named in a question is taken out before the privacy rule is tried (`notOwn`), so “simply online card bill” is answered as the card.
- **Get the latest version** now opens `https://sanjaymohan.pages.dev/uruppika/`.

## New in 1.13

- **More apps are read.** slice counts as a bank (money comes in there too), and Kotak811, KB Prime, Uni, CheQ and others are known by
  name. In Settings, "Choose the apps to read" lists the apps on the phone (`MainActivity.apps()`, through a `<queries>` entry for
  launcher apps: names only). Any app can be ticked, and a built-in one unticked. The choice reaches the listener in `status.txt`
  (`apps=`, `noapps=`). An app picked by hand is read as a bank's alert first, then as a payment app's wording.
- **Banks in WhatsApp and mail**, off unless switched on (`nfchat=`). A notification from WhatsApp, Gmail or Outlook is looked at only
  when its sender's name is a bank's (`PayNotif.fromBank()`), and kept only when it is a transaction that names the account or card.
  A chat that is not one is not kept in any form, not even in the "how messages were read" list.
- **Any number of tellings, one entry.** `core.twins` now notes which sources have told of a transaction (`by`), so the SMS, the bank's
  app, WhatsApp and mail can all report one payment. SMS and bank alerts are read in a single pass in the order things happened.
- **Accounts.** A message says which bank it is from (`SmsParser.bankOf()`, from the sender or the wording), so accounts read
  "SBI, ending 1234". Every account a message names is listed, also when no balance was ever stated: it can be entered by hand.
  An account keeps the last stated figure (`b0`, at `x`) and what moved after it (`d`), so a debit or credit whose message gives no
  balance still moves it, whatever order the messages are read in. The account's sheet shows what went out and came in.
- **Ask in Malayalam.** `CM` holds Malayalam wording for most answers, built from the same figures as the English ones. It is used
  when the app is in Malayalam or the question was typed in Malayalam letters; what has no Malayalam wording falls back to English.
- **Notifications and the widget in Malayalam** when the app is (`Tx.java`, `lang=` in `status.txt`).
- More bank wording in the parser tests: SBI, Kotak, IDFC FIRST, Kerala Bank, slice, Axis, SBI Card, BOBCARD.

## New in 1.12

- **Alerts from the bank's own app.** With "Read bank and payment notifications" on, the notification listener also reads the alerts
  of banks' and card issuers' apps (`PayNotif.bank()`: a list of known apps, and any app whose package name carries a bank's name).
  They are worded like the bank's SMS, so the SMS reader reads them (`PayNotif.bankRead()`), with two extra checks that keep
  advertising out. Debits, cash withdrawals, credits, refunds, card bills and balances all come in, even with SMS access off.
- **Counted once.** One transaction can now be told three times: by the bank's SMS, by the bank's app and by a payment app.
  In the background `Logic.pairedOther()` counts it once towards today. In the page, `twinOf()` matches the SMS and the bank app's
  alert by reference number, or by amount, account and ten minutes, one to one; payment apps are matched as before.
- **Ask understands more.** Dates and spans ("on 28 Nov", "in November", "last 7 days", "on Monday", "this year"); a bill, EMI, goal,
  card, account or wallet by name; a shop or person by name; the last spends, the biggest ones, averages, counts, days over the limit,
  this month against last, income against spending, everything owed, cash withdrawals, refunds, how things were paid; payday, the
  salary and the date; and how-to questions about the app itself. It can be told things: "received 500 from Rahul", "rent paid",
  "no spend today". Questions in Malayalam, in its own letters or in English letters, are read by swapping the common words for
  the English ones (`askNorm()`); the answers are still in English.
- **Get the latest version** now opens `https://sanjaymohan.pages.dev`.

## New in 1.11

- **Malayalam.** A language switch in Settings and on the welcome. The screens, forms and common messages are put into Malayalam as they
  reach the page, from `web/lang-ml.js`: whole strings from a list, and strings with amounts, dates or names by pattern. What is in
  neither stays in English, as do the answers in Ask and the notifications. Anek Malayalam is built in beside Anek Latin.
- **Money moved between your own accounts** is spotted: a bank or UPI debit and an equal credit into another account within three hours
  count as neither a spend nor income, whichever message came first. The same amount straight back into the same account is taken as a
  payment that did not go through. Opening such an entry offers "It was not a transfer", which turns it back into a spend and income.
- **Savings marked done by themselves.** A debit of a goal's monthly amount that says what it is (SIP, mandate, the goal's name) marks the
  goal done. One with nothing else to go on waits for a tap, with the goal offered first.
- **Wallets as a way to pay.** With a wallet saved, a spend can be paid from it and its balance follows, like cash in hand.
- **The log shows money in** beside the spends, day by day, with a filter for everything, spent or money in, and search across both.
- **Ask** answers what came in and from whom, lists a day's log, adds up everything held, says what is free after dues, how much of
  the card limits is used, and what moved between accounts.
- **A calendar on Bills**: what falls due on each day of the month, with paid days, overdue days and payday marked, and what is free
  until payday (what you have, less what is due before payday, less the daily money still to be spent).
- **Get the latest version** in Settings opens the download page in the browser (`BuildInfo.SITE`). The app itself still has no
  internet permission.

## New in 1.10

- **Signed.** "Made by Sanjay Mohan" sits under the version in Settings and at the foot of the welcome a new install opens with.

## New in 1.9

- **A date for every bill, EMI and savings goal.** The day of the month is picked from a grid, in the forms and from a "Set date"
  button on any bill or goal that has none. A day that has already gone by this month is taken as done, so nothing starts out overdue.
  A goal with a day shows when this month's money is due, is listed with the bills under what is coming up, is passed on for
  reminders, and has "Mark done". Mark done adds the month's amount to the goal unless the salary split already counted it.
- **The split counts only what is known to fall before payday.** A bill with no due date is no longer taken as due in a split that
  covers part of a month. The sheet says which bills were left out and links to setting their dates.
- **Money that comes in is noted by itself.** Every credit in a bank SMS becomes an income entry, however small, and the salary is
  marked as such (by its size against the usual salary, or the word salary in the message). Plan, Salary lists the month's
  money in. Tap an entry to rename it, mark it as the salary, or say it was not income, which a later scan remembers. When a credit
  matches money someone owes you, Home asks whether they paid back.
- **Money replaces the Cards tab**, with two views. Overview: what you have across bank accounts (balances from SMS), wallets and
  accounts kept by hand, and cash; what is owed on cards and what that leaves; how much of each card's limit is used; and what was
  paid with what this month. Cards: the card list as before.
- **Credit limit and what is left of it.** A card can carry its limit. The SMS parser now reads what the bank says is still
  available ("Avl Lmt"), so the share used follows the bank's own figure when there is one.

## New in 1.8

- **The split is one sum.** The sheet that splits the salary now reads from top to bottom: the money, minus bills and EMIs, minus
  savings, leaves the daily money, shown as one figure that follows every change. The daily limit is set against that figure, and
  its note says what the days add up to and what stays spare, or by how much it does not fit.
- Bills due before payday are listed with their amounts, with one tap to take the total.
- The payday day sits behind "Change payday" once it is set, and the sheet no longer opens with the keyboard over it.
- The preview bar and its legend are gone from the sheet. Plan, Salary shows the result.

## New in 1.7

- **Plan, one question at a time.** The Plan tab used to stack the salary split, the savings goals, the monthly limits and other income
  on one long page. It now has three views, picked at the top: **Salary** (what is left to spend until payday, then where this salary
  went), **Savings** (the total saved, then each goal) and **Limits** (what is left across the monthly limits, then each one). Each view
  leads with a single figure.
- A limit now reads as one phrase, "₹3,060 left of ₹3,500" or "₹80 over ₹400", on Plan and in the Month view.
- The breakdown of savings by type appears only when the money sits in more than one type.
- **Two builds from one source.** `python3 build.py general` makes the app that starts empty. `python3 build.py personal` also packs
  `personal/seed.json` as starter data, read once on a first run. Stored data always wins over starter data, so an update never
  replaces what is on the phone. Both builds share the version, package id and key, so either installs over the other.

## New in 1.6

- **Starts empty, for anyone.** The app carries no starter data: no cards, bills, goals, limits or best-card notes are
  built in. A new install opens with a short welcome that asks for a daily limit and the payday, and everything else is added by the
  person using it. An install that already has data keeps all of it when updated.
- The tests start from invented sample data (`test/sample-data.json`), and the sample bank messages use made-up names and card endings.

## New in 1.5

- **Paid to a person.** A UPI payment to a friend is not a shop. Open the spend and choose "This was paid to a person": the note says what
  it was for (your share of a soda), the row keeps the name ("Soda, to Rahul K S"), and the payee is remembered as a person. Later payments
  to them arrive as "To Rahul K S" and wait for you to say what each was for, instead of copying the last note. A large one can be sent
  straight to To get back. Search, Ask ("how much did I pay Rahul") and the spreadsheet export know the name.
- **Your own subscriptions.** The Bills tab has a Subscriptions list with "Add a subscription": name, amount, charged every month or once
  a year, and the day. They are reminded, set aside and marked paid like bills; a yearly one counts only in its month. What the app finds
  in your spends is listed below it and can be added with one tap. Spends you file under a category named Subscription are found too.

## New in 1.4

- **New layout.** A fixed top bar and five tabs: Home, Spends (the log and the month), Bills, Cards and Plan (salary split, goals, limits).
  Settings sits behind the gear in the top bar, and the coach became **Ask**, which opens from the top bar on every screen.
- **Smart entry, still offline.** With the amount box empty, the note box takes a spend in plain words ("chai 20 cash and samosa 15") or a question.
  A category picked by hand is remembered for the words of that note. Spends typed more than once show up as one-tap chips.
- **Noticed** on Home: the same payee charged twice within half an hour, a spend far above the usual for its category, a regular charge whose
  price changed, and a monthly limit about to be passed. **Forecast** of where the month ends, under Spends, Month and from Ask.
- Fixes from the phone: payee names no longer carry "for Rs.89.00", weeks that have not begun are not listed, switches replace tick boxes,
  long card lists fold, and Erase all data moved to Settings.

None of this uses a language model or the network: it is rules and arithmetic over the log, in `web/index.html`.

## New in 1.3

- **Payment notifications** (off until switched on under Payday, Settings): reads notifications from PhonePe, Google Pay, Paytm, BHIM and a few
  other payment apps, for payments that send no bank SMS, such as UPI Lite. A payment seen both ways is counted once. Needs Android's
  "Notification access" for the app. The list of apps and the wording it looks for are in `PayNotif.java`.
- **Cash in hand**: ATM withdrawals add to it, spends logged as Cash take from it. The widget has a cash button.
- **Account balance**: picked up from bank SMS that state it, with a warning when it won't cover what's due in the next 5 days.
- **Weekly backup** to a folder the user picks (Android's folder picker; the newest five files are kept).
- **Categories of your own**, **monthly limits** per category, **search**, a **month-by-month** view, **Recently deleted**.
- **Subscriptions found**, a **loan payoff plan**, **longest time to pay** across credit cards.
- **Money to get back** (part of a payment was for someone else) and **other income**, both offered when money comes in.
- **Sunday summary** notification.
