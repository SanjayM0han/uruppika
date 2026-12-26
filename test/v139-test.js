// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.39: the Basics or Everything switch as one word in the streak's line, a card on Home for what the phone must still allow, the same list
// opened after the welcome sheet, wide buttons with a picture and an arrow, a larger tap area for small buttons, text size on the first
// screen, and a month's likely double entries in one list.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const SHOTS = path.join(ROOT, 'build', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-18T14:30:00+05:30').getTime(), DAY = 86400000;

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  if (opts.native !== false) await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  else if (opts.data) await page.addInitScript(d => { try { if (!localStorage.getItem('tp-core')) { const x = JSON.parse(d); localStorage.setItem('tp-core', JSON.stringify(x.core)); } } catch (e) {} }, opts.data);
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector(opts.data === null ? '#sheet-title' : '.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const month = (page, k) => page.evaluate(k => JSON.parse(window.__st.files['m-' + k + '.json'] || '{"items":[]}'), k);
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width }; });
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// The sample is someone who has put Home's card away. NEWISH is the same data with the card still to answer.
const DONE = f => withData(d => { d.core.ver = '1.59'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW }); if (f) f(d); });
const NEWISH = f => withData(d => { d.core.ver = '1.59'; d.core.x = { bkAsk: NOW }; if (f) f(d); });
const rowsOf = page => page.$$eval('#lk-list .lk', e => e.map(r => r.dataset.k + ':' + r.dataset.ok + ':' + (r.querySelector('button') ? r.querySelector('button').textContent : r.querySelector('.lk-ok') ? 'OK' : '-')));
const cardOf = page => page.$$eval('#setup .setup-l li', e => e.map(r => r.dataset.k + ':' + r.dataset.ok + ':' + (r.querySelector('.tk').classList.contains('ok') ? 'tick' : 'ring')));
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android|Ramu Stores|Bazaar|Tea Point|Google Drive|Drive/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const settings = async (s, sec) => { await s.page.click('[data-nav=settings]'); await s.tick(200); if (sec) { await s.page.click('[data-act=setsec][data-sec=' + sec + ']'); await s.tick(200); } };
const WN = 'Is everything connected, on Home|Basics or Everything, in one line|Possible duplicates for the month|Buttons that look like buttons|Text size on the first screen';

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, c, b;

  console.log('A. Basics or Everything, in the streak’s line');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  ok(await txt(page, '#home-all') === 'Everything' && await page.isChecked('#home-all input'), 'with every part showing, the switch says Everything and is on', await txt(page, '#home-all'));
  ok(await page.$('#home-all small') === null && !/Cards, accounts, planning and tools are shown too/.test(await txt(page, '#view')), 'the line of description under it is gone');
  ok(await page.evaluate(() => { const a = document.querySelector('#home-all'), b = document.querySelector('.streak'); return b.contains(a) && Math.abs(a.getBoundingClientRect().right - b.getBoundingClientRect().right) < 1.5; }), 'it sits at the right end of the streak’s line');
  b = await box(page, '.streak');
  ok(b.height <= 72 && (await box(page, '.hero')).top < 190, 'the line takes no more than two rows of text, and the day’s number is near the top', [b, (await box(page, '.hero')).top]);
  ok((await box(page, '#home-all')).height >= 44 && (await box(page, '#home-all input')).width >= 44, 'the switch is still a full-size thing to tap', await box(page, '#home-all'));
  ok(await page.getAttribute('#home-all input', 'aria-label') === 'Show everything' && await page.getAttribute('#home-all input', 'role') === 'switch', 'a screen reader hears a switch named Show everything');
  ok(/^No streak yet\. Log today to start one\.$/.test(await txt(page, '.streak-say > span')) && await page.$('.week-panel .streak-say') !== null && await page.$('.streak .dots') === null && (await box(page, '.week-panel .streak-say')).bottom <= (await box(page, '.day-bars')).top + 1, 'since 1.49 the streak is in the last seven days, over the bars that stand in for its dots', await txt(page, '.streak-say'));
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-home.png') });
  await page.click('#home-all input'); await tick(250);
  ok(await txt(page, '#home-all') === 'Basics' && !(await page.isChecked('#home-all input')) && (await core(page)).x.simple === 1 && await toastOf(page) === 'Showing the basics: Home, Spends and Bills.', 'switched off it says Basics, and a line says what is left', [await txt(page, '#home-all'), await toastOf(page)]);
  ok((await page.$$eval('.tabs a', a => a.filter(x => !x.hidden && x.offsetParent !== null).map(x => x.dataset.tab))).join() === 'home,spends,bills', 'the bar goes down to three tabs');
  await page.click('#home-all span'); await tick(250);
  ok(await txt(page, '#home-all') === 'Everything' && (await core(page)).x.simple === 0 && await toastOf(page) === 'Showing everything: cards, accounts, planning and tools too.', 'a tap on the word switches back, and says what that adds', await toastOf(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.checkinsDone = 1; d.core.checkins = { '2026-12-15': 1, '2026-12-16': 1, '2026-12-17': 1 }; }), width: 320 }); ({ page, tick } = s);
  ok(/^3-day streak, log today to keep it$/.test(await txt(page, '.streak-say > span')) && await overflow(page) <= 0 && (await box(page, '.streak')).height <= 96, 'on a narrow phone a streak, its dots and the switch still fit', [await txt(page, '.streak-say'), await box(page, '.streak')]);
  await s.ctx.close();
  for (const [l, on, off] of [['ml', 'എല്ലാം', 'അടിസ്ഥാനം'], ['hi', 'सब कुछ', 'बुनियादी'], ['ta', 'எல்லாம்', 'அடிப்படை']]) {
    s = await open(browser, { data: DONE(d => { d.core.lang = l; d.core.checkins = { '2026-12-15': 1, '2026-12-16': 1, '2026-12-17': 1 }; }), width: 320 }); ({ page, tick } = s);
    const a = await txt(page, '#home-all');
    ok(latin(await txt(page, '.streak-say')).length === 0 && /3/.test(await txt(page, '.streak-say')), l + ': the whole of the streak’s line is in the language, the half after the count too', await txt(page, '.streak-say'));
    await page.click('#home-all input'); await tick(250);
    ok(a === on && await txt(page, '#home-all') === off && await overflow(page) <= 0 && latin(await toastOf(page)).length === 0, l + ': both words and the line that follows are in the language, and fit a narrow phone', [a, await txt(page, '#home-all'), await toastOf(page)]);
    await s.ctx.close();
  }

  console.log('B. Home keeps a card for what is not connected');
  s = await open(browser, { data: NEWISH() }); ({ page, tick } = s);
  ok((await callouts(page))[0] === 'Is everything connected?' && /^Is everything connected\?Turn these on and Uruppika logs your spends by itself\.Bank SMSBank and payment app alertsRemindersConnect nowLater$/.test(await txt(page, '#setup')), 'with nothing allowed yet, the connection card is the first reminder', await txt(page, '#setup'));
  ok((await cardOf(page)).join() === 'sms:0:ring,nf:0:ring,rem:0:ring', 'each thing has an empty ring beside it', await cardOf(page));
  ok((await callouts(page)).indexOf('Log spends automatically') < 0 && (await callouts(page)).indexOf('Catch payments that send no SMS') < 0, 'the card stands in for the two offers Home used to make one after the other', await callouts(page));
  ok((await box(page, '#setup')).top > (await box(page, '.quick')).bottom && (await box(page, '#q-go')).bottom < (await box(page, '.tabs')).top, 'the daily balance and manual logging stay visible before connection prompts');
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-card.png') });
  await page.click('#setup [data-act=linkcheck]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && (await rowsOf(page)).join() === 'sms:0:Turn on,nf:0:Set it up,mail:0:-,rem:0:Allow' && await txt(page, '#lk-sum') === '3 things need a look.', 'Connect now opens the list', await rowsOf(page));
  ok(await txt(page, '#lk-list .lk[data-k=sms] .row-meta') === 'Off. Nothing is logged from bank SMS.', 'someone who has not been asked yet is told SMS is off, not that Android refused', await txt(page, '#lk-list .lk[data-k=sms] .row-meta'));
  ok((await page.$$eval('.lk-bar span', e => e.map(x => x.className || '-'))).join() === '-,-,-' && (await box(page, '#lk-list .lk[data-k=sms] .btn')).height >= 42, 'a bar shows how far along it is, and the buttons are a good size', await box(page, '#lk-list .lk[data-k=sms] .btn'));
  await page.click('[data-sact=lkrem]'); await tick(250);
  ok((await rowsOf(page))[3] === 'rem:1:OK' && (await page.$$eval('.lk-bar span', e => e.map(x => x.className || '-'))).join() === '-,-,ok', 'Allow turns reminders on, and the bar moves', await rowsOf(page));
  await page.click('#lk-done'); await tick(250);
  ok((await cardOf(page)).join() === 'sms:0:ring,nf:0:ring,rem:1:tick' && /Finish connecting/.test(await txt(page, '#setup')), 'back on Home the card ticks what is on, and its button says Finish connecting', [await cardOf(page), await txt(page, '#setup .btn')]);
  // Later: three days, three times
  await page.click('[data-act=linklater]'); await tick(250);
  c = await core(page);
  ok(await page.$('#setup') === null && c.x.linkNo === 1 && c.x.linkAt > 0 && c.auto.asked === 1 && c.nf.asked === 1 && await toastOf(page) === 'It is in Settings, under Bank and payment apps.', 'Later puts it away and says where the list is kept', [c.x.linkNo, await toastOf(page)]);
  ok((await callouts(page)).indexOf('Log spends automatically') < 0 && (await callouts(page)).indexOf('Catch payments that send no SMS') < 0, 'and the single offers do not come up in its place', await callouts(page));
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.$('#setup') === null, 'it stays away when the app is opened again');
  await tick(2 * DAY); await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.$('#setup') === null, 'and for two days more');
  await tick(DAY + 3600000); await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.$('#setup') !== null, 'after three days it is back');
  await page.click('[data-act=linklater]'); await tick(250); await tick(3 * DAY + 3600000); await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.$('#setup') !== null && (await core(page)).x.linkNo === 2, 'and once more after the second Later');
  await page.click('[data-act=linklater]'); await tick(250); await tick(30 * DAY); await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.$('#setup') === null && (await core(page)).x.linkNo === 3, 'put off three times, it does not come back');
  await settings(s, 'apps');
  ok(await txt(page, '#set-link') === 'Is everything connected?2 things need a look.', 'the list is still in Settings', await txt(page, '#set-link'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // everything on: no card. A thing that only waits on another, and bank emails, are not counted
  s = await open(browser, { data: NEWISH(d => { d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 0 }; }) }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__st.notif = true; window.__persist(); window.TP.onResume(); }); await tick(300);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(400); }
  if (await page.isVisible('#sheet')) { await page.click('.sheet-head .x'); await tick(250); }
  ok(await page.$('#setup') === null, 'with SMS, app alerts and reminders all right, there is no card', await callouts(page));
  await settings(s, 'apps'); await page.click('#set-link'); await tick(250);
  ok(await txt(page, '#lk-sum') === 'Everything is connected.' && (await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:0:Turn on,rem:1:OK', 'bank emails left off are a choice: the list offers them and still says everything is connected', await rowsOf(page));
  ok(await page.$eval('#lk-list .lk[data-k=mail] .tk', e => e.classList.contains('opt')), 'their ring is grey, not the colour of something to do');
  await s.ctx.close();
  // 1.41: the battery setting is never in the way. With the app not left out of battery optimisation there is no card and no notice
  s = await open(browser, { data: NEWISH(d => { d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; }), mock: { batt: false } }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__st.notif = true; window.__persist(); window.TP.onResume(); }); await tick(300);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(400); }
  if (await page.isVisible('#sheet')) { await page.click('.sheet-head .x'); await tick(250); }
  ok(await page.$('#setup') === null && (await callouts(page)).indexOf('Keep the alerts coming') < 0 && (await callouts(page)).indexOf('Your phone stopped Uruppika for a while') < 0, 'with only the battery setting left as Android set it, there is no card and no notice', await callouts(page));
  await s.ctx.close();
  // made-up data, and a browser with no phone behind it
  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.click('[data-sact=demo]'); await tick(400);
  ok(await page.$('#setup') === null && !(await page.isVisible('#sheet')), 'a look around with made-up data has no card and no list');
  await s.ctx.close();
  s = await open(browser, { native: false }); ({ page, tick } = s);
  if (await page.isVisible('#sheet')) { await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300); }
  ok(await page.$('#setup') === null && !(await page.isVisible('#sheet')) && await page.$('#home-all') !== null, 'in a plain browser there is nothing to connect: no card, and no list after the welcome sheet');
  await s.ctx.close();

  console.log('C. a new install: the list after the welcome sheet');
  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && await txt(page, '#lk-first') === 'Turn these on and Uruppika logs your spends by itself. You can leave any of them for later and log by hand.', 'Start leads to the list, with a line on what it is for', await txt(page, '#sheet-title'));
  ok(await page.$('#lk-sum') === null && await txt(page, '#lk-done') === 'I’ll do the rest later' && (await rowsOf(page)).join() === 'sms:0:Turn on,nf:0:Set it up,mail:0:-,rem:0:Allow', 'nothing is counted against a new user, and the way out says it can wait', [await txt(page, '#lk-done'), await rowsOf(page)]);
  ok((await box(page, '#sheet-title')).top >= 0 && await page.$eval('.sheet-panel', e => e.scrollTop) === 0, 'the list starts at its top, though the welcome sheet was left scrolled down', await box(page, '#sheet-title'));
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-first.png') });
  // SMS: what will be read comes before Android's question
  await page.click('[data-sact=lksms]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Log spends from SMS' && /^Uruppika reads the SMS on this phone to find the messages from your bank and cards/.test(await txt(page, '#sms-why')) && (await calls(page)).indexOf('askSms') < 0, 'Turn on first says what will be read, and Android is not asked yet', await txt(page, '#sheet-title'));
  await page.click('[data-sact=no]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && (await core(page)).auto.on === 0 && (await rowsOf(page))[0] === 'sms:0:Turn on', 'Not now goes back to the list with SMS left off', [(await core(page)).auto, (await rowsOf(page))[0]]);
  await page.click('[data-sact=lksms]'); await tick(250); await page.click('[data-sact=yes]'); await tick(400);
  ok((await calls(page)).indexOf('askSms') > -1 && await txt(page, '#sheet-title') === 'How far back?', 'Agree asks Android, and the first reading asks how far back to go', await txt(page, '#sheet-title'));
  await page.click('[data-sact=now]'); await tick(400);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && (await rowsOf(page))[0] === 'sms:1:OK' && (await calls(page)).indexOf('askNotif') < 0, 'then the list comes back with SMS ticked, and reminders are left to their own row', await rowsOf(page));
  // app alerts: the sheet, Android's list, and back
  await page.click('[data-sact=lknf]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Bank and payment app alerts', 'Set it up says what will be read');
  await page.click('[data-sact=yes]'); await tick(250);
  ok((await calls(page)).indexOf('openNotifAccess') > -1 && !(await page.isVisible('#sheet')), 'Agree opens Android’s list');
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && (await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:1:OK,rem:0:Allow', 'coming back from it opens the list again, with alerts and bank emails ticked', await rowsOf(page));
  await page.click('[data-sact=lkrem]'); await tick(250);
  ok((await rowsOf(page))[3] === 'rem:1:OK' && await txt(page, '#lk-done') === 'Done' && (await page.$$eval('.lk-bar span', e => e.map(x => x.className))).join() === 'ok,ok,ok', 'with the last one allowed the bar is full and the button says Done', [await rowsOf(page), await txt(page, '#lk-done')]);
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-first-done.png') });
  await page.click('#lk-done'); await tick(250);
  ok(!(await page.isVisible('#sheet')) && await toastOf(page) === 'You’re set: ₹250 a day. Log your first spend here.' && await page.$('#setup') === null, 'Done lands on Home with the line about the first spend, and no card', [await toastOf(page), await callouts(page)]);
  await settings(s, 'apps'); await page.click('#set-link'); await tick(250);
  ok(await page.$('#lk-first') === null && await txt(page, '#lk-sum') === 'Everything is connected.', 'opened later from Settings, the list is the plain check again', await txt(page, '#lk-sum'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // leaving it all for later
  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300);
  await page.click('.sheet-head .x'); await tick(250);
  ok(!(await page.isVisible('#sheet')) && !(await page.isVisible('#leave')) && await toastOf(page) === 'You’re set: ₹250 a day. Log your first spend here.' && (await cardOf(page)).join() === 'sms:0:ring,nf:0:ring,rem:0:ring', 'the cross closes the list without a question, and Home keeps the card', await cardOf(page));
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('#q-go'); await tick(250);
  ok((await month(page, '2026-12')).items.length === 1, 'a spend can be logged by hand straight away');
  await s.ctx.close();
  // Android says no
  s = await open(browser, { data: null, mock: { grant: false } }); ({ page, tick } = s);
  await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300);
  await page.click('[data-sact=lksms]'); await tick(250); await page.click('[data-sact=yes]'); await tick(400);
  ok(await txt(page, '#sheet-title') === 'SMS access is off' && /Android didn’t allow it/.test(await txt(page, '#sheet-body')), 'when Android refuses for good, the app says how to allow it in the phone’s settings', await txt(page, '#sheet-title'));
  await s.ctx.close();

  console.log('D. buttons that look like buttons');
  s = await open(browser, { data: DONE(d => { d.core.nf = { on: 1, asked: 1, chat: 1 }; }) }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__st.notif = true; window.__persist(); window.TP.onResume(); }); await tick(300);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(400); }
  await tick(6000);
  await settings(s, 'apps');
  ok(await txt(page, '#set-apps') === 'Choose the apps to readBanks’ and payment apps are read already' && await txt(page, '#nf-apps') === 'Banks’ and payment apps are read already', 'Choose the apps to read keeps its words', await txt(page, '#set-apps'));
  ok(await page.$eval('#set-apps', e => !!e.querySelector('.ico svg path, .ico svg rect') && e.classList.contains('pic')) && await page.$eval('#set-apps', e => { const a = getComputedStyle(e, '::after'); return a.content !== 'none' && parseFloat(a.width) >= 7 && a.borderRightStyle === 'solid'; }), 'it now has a picture on the left and an arrow on the right');
  b = await box(page, '#set-apps');
  ok(b.height >= 62 && (await box(page, '#set-apps .ico')).left - b.left >= 12 && (await box(page, '#set-apps .tall-t')).right <= b.right - 30, 'the words keep clear of both', b);
  await page.evaluate(() => document.querySelector('#set-apps').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-apps.png') });
  await page.click('#set-apps'); await tick(300);
  ok(await page.isVisible('#ap-list'), 'and a tap opens the list of apps as before');
  await page.click('.sheet-head .x'); await tick(250);
  ok(await page.$eval('#set-link', e => !!e.querySelector('.ico svg') && e.classList.contains('pic')), 'Is everything connected? has its picture too');
  await page.click('[data-nav=back]'); await tick(200); await page.click('[data-act=setsec][data-sec=backup]'); await tick(250);
  const pics = await page.$$eval('#view .btn.tall', e => e.map(x => x.textContent.slice(0, 22) + ':' + (x.querySelector('.ico svg') ? 1 : 0)));
  ok(pics.length >= 7 && pics.every(x => /:1$/.test(x)), 'every wide button under Backup and export has a picture', pics);
  ok(await overflow(page) <= 0, 'and the page is no wider than the screen');
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-backup.png') });
  await s.ctx.close();
  // a tap just outside a small button still lands on it
  s = await open(browser, { data: NEWISH() }); ({ page, tick } = s);
  ok(await page.$eval('#setup .btn.small', e => e.getBoundingClientRect().height >= 44) && await page.$eval('#setup button.link', e => e.getBoundingClientRect().height >= 42), 'the small button and the text button under it are each a full-height thing to tap');
  // since 1.42 the card sits under the box where a spend is logged, so it is brought into view first
  await page.$eval('#setup button.link', e => e.scrollIntoView({ block: 'center' })); await tick(100);
  b = await box(page, '#setup button.link');
  await page.mouse.click(b.left + b.width / 2, b.top + 3); await tick(250);
  ok(await page.$('#setup') === null && (await core(page)).x.linkNo === 1, 'a tap at the top edge of Later counts as Later', (await core(page)).x);
  await page.evaluate(() => window.scrollTo(0, 0)); await tick(100);
  b = await box(page, '.sub [data-act=limit]');
  await page.mouse.click(b.left + b.width / 2, b.bottom - 3); await tick(250);
  ok(b.height >= 42 && await txt(page, '#sheet-title') === 'Daily limit', 'and Change limit is a full-height thing to tap, to its lower edge', await txt(page, '#sheet-title').catch(() => ''));
  await page.click('.sheet-head .x'); await tick(250);
  ok(await overflow(page) <= 0, 'none of it makes the page wider');
  ok(await txt(page, '.mic[data-act=voice]') === 'Speak' && await txt(page, '#q-qr') === 'Scan' && await page.getAttribute('.mic[data-act=voice]', 'aria-label') === 'Say it' && await page.getAttribute('#q-qr', 'aria-label') === 'Scan a code to pay', 'the two buttons beside Log spend say Speak and Scan under their pictures', [await txt(page, '.mic[data-act=voice]'), await txt(page, '#q-qr')]);
  ok((await box(page, '.mic[data-act=voice]')).height >= 46 && (await box(page, '.mic[data-act=voice] small')).bottom <= (await box(page, '.mic[data-act=voice]')).bottom, 'and the word fits inside the button');
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: NEWISH(d => { d.core.lang = l; }), width: 320 }); ({ page, tick } = s);
    const card = await txt(page, '#setup'), mic = await txt(page, '.mic[data-act=voice]') + ' ' + await txt(page, '#q-qr');
    await page.click('#setup [data-act=linkcheck]'); await tick(250);
    const list = await txt(page, '#sheet-title') + ' ' + await txt(page, '#sheet-body');
    await page.click('#lk-done'); await tick(200); await page.click('[data-act=linklater]'); await tick(250);
    const later = await toastOf(page);
    ok(latin(card).length === 0 && latin(mic).length === 0 && latin(list).length === 0 && latin(later).length === 0 && await overflow(page) <= 0, l + ': the card, the list, Speak and Scan, and the line after Later are in the language and fit a narrow phone', latin(card + ' ' + mic + ' ' + list + ' ' + later));
    await s.ctx.close();
  }

  console.log('E. text size on the first screen');
  s = await open(browser, { data: null }); ({ page, tick } = s);
  ok(await txt(page, '#w-tzl') === 'Text size' && (await page.$$eval('#w-tz button', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-label') + ':' + x.getAttribute('aria-pressed')))).join() === 'A:Normal:true,A:Large:false,A:Larger:false', 'the welcome sheet offers three sizes of letter, Normal first', await page.$$eval('#w-tz button', e => e.map(x => x.getAttribute('aria-label') + ':' + x.getAttribute('aria-pressed'))));
  // measured once the sheet has stopped sliding in: mid-slide, a 44 px button can read 43.99998
  await page.evaluate(() => Promise.all(document.querySelector('.sheet-panel').getAnimations().map(a => a.finished.catch(() => {}))));
  ok((await box(page, '#w-tz')).top < 330 && (await box(page, '#w-tz button')).height >= 44, 'it is near the top, where someone who needs it will see it', await box(page, '#w-tz'));
  await page.click('#w-tz [data-v="2"]'); await tick(150);
  ok((await core(page)).tz === 2 && await page.evaluate(() => document.documentElement.style.zoom) === '1.25' && await page.getAttribute('#w-tz [data-v="2"]', 'aria-pressed') === 'true', 'Larger makes everything a quarter bigger at once', await page.evaluate(() => document.documentElement.style.zoom));
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-welcome-larger.png') });
  await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300); await page.click('#lk-done'); await tick(250);
  ok(await overflow(page) <= 0 && await page.isVisible('#home-all'), 'Home at the largest size is no wider than the screen', await overflow(page));
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.evaluate(() => document.documentElement.style.zoom) === '1.25', 'and the size is kept');
  await settings(s, 'gen');
  ok(await page.getAttribute('#tz [data-v="2"]', 'aria-pressed') === 'true', 'Settings shows the same choice');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. possible duplicates for a month');
  const it = (id, day, hm, a, x) => Object.assign({ id, d: '2026-12-' + day, t: Date.parse('2026-12-' + day + 'T' + hm + ':00+05:30'), a, c: 'food', n: 'Shop', m: 'upi', k: '', s: 'k-' + id }, x || {});
  const DUPS = f => DONE(d => {
    d.months['2026-12'].items.push(
      it('p1a', '05', '10:00', 310, { w: 'Ramu Stores', n: 'Ramu Stores', i: '1234' }), it('p1b', '05', '10:40', 310, { nt: 1, n: 'Paid' }),            // an SMS and a payment app
      it('p2a', '09', '18:00', 1250, { w: 'Bazaar', n: 'Bazaar', i: '1234' }), it('p2b', '09', '19:30', 1250, { sr: 'a', i: '561234' }),                // an SMS and the bank's app, the same account
      it('p3a', '18', '09:00', 523, { w: 'Tea Point', n: 'Tea Point' }), it('p3b', '18', '09:20', 523, { nt: 1, n: 'Paid' }),                            // today
      it('n1a', '11', '08:00', 20, { n: 'Bus' }), it('n1b', '11', '08:30', 20, { n: 'Bus' }),                                                            // two from the same place: two payments
      it('n2a', '12', '08:00', 75, { n: 'Lunch' }), it('n2b', '12', '13:30', 75, { nt: 1, n: 'Lunch' }),                                                 // more than three hours apart
      it('n3a', '13', '08:00', 90, { n: 'Fuel', i: '1234' }), it('n3b', '13', '08:10', 90, { sr: 'a', i: '9876' }));                                    // two different accounts
    if (f) f(d);
  });
  s = await open(browser, { data: DUPS() }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('₹523 to Tea Point may be logged twice') > -1 && /Keep oneThey are twoSee all$/.test(await txt(page, '.callout[data-al=dupone]')), 'Home asks about today’s pair, and offers the rest of the month', await txt(page, '.callout[data-al=dupone]'));
  await page.click('.callout[data-al=dupone] [data-act=dups]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Possible duplicates' && (await page.$$('#dup-list .dup')).length === 3, 'See all opens the month’s list', await txt(page, '#sheet-title'));
  await page.click('.sheet-head .x'); await tick(250);
  await page.click('a[data-tab=spends]'); await tick(200); await page.click('[data-act=seg][data-seg=month]'); await tick(250);
  ok(await txt(page, '#mo-dups') === 'Possible duplicates3' && (await page.$$('#mo-quick .chip')).length === 3, 'under Spends, the month has a third button beside the two reports, with the count', await txt(page, '#mo-quick'));
  await page.click('#mo-dups'); await tick(250);
  ok(await txt(page, '#dup-say') === 'Each pair is the same amount, read from two places within three hours. If a pair was one payment, keep one.', 'the list says what a pair is', await txt(page, '#dup-say'));
  const pairs = await page.$$eval('#dup-list .dup', e => e.map(x => x.querySelector('.row-title').textContent.trim() + ' / ' + [...x.querySelectorAll('.row-meta')].map(m => m.textContent.replace(/\s+/g, ' ').trim()).join(' / ')));
  ok(pairs.join(' | ') === '₹310 Ramu Stores / Sat 5 Dec, 10:00 am From a bank SMS / Sat 5 Dec, 10:40 am From a payment app | ₹1,250 Bazaar / Wed 9 Dec, 6:00 pm From a bank SMS / Wed 9 Dec, 7:30 pm From a bank’s app or email | ₹523 Tea Point / today, 9:00 am From a bank SMS / today, 9:20 am From a payment app',
    'each pair shows the amount, the payee, and when and where each of the two was read; the three that are not pairs are left out', pairs);
  ok((await page.$$eval('#dup-list .dup:first-child .btn', e => e.map(x => x.textContent))).join() === 'Keep one,They are two' && (await box(page, '#dup-list .dup .btn')).height >= 42, 'with Keep one and They are two, at a good size');
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-dups.png') });
  const before = (await month(page, '2026-12')).items.length;
  await page.click('#dup-list .dup:first-child [data-sact=one]'); await tick(250);
  let m = await month(page, '2026-12');
  ok(m.items.length === before - 1 && m.items.some(i => i.id === 'p1a') && !m.items.some(i => i.id === 'p1b') && (await page.$$('#dup-list .dup')).length === 2 && await toastOf(page) === 'Kept one of the two.', 'Keep one leaves the earlier entry and takes the pair off the list', [m.items.length, await toastOf(page)]);
  ok((await core(page)).smsSkip.indexOf('k-p1b') > -1, 'and its message will not be read in again');
  await page.click('#toast [data-undo], #toast button'); await tick(250);
  m = await month(page, '2026-12');
  ok(m.items.length === before && m.items.filter(i => i.a === 310).length === 2 && (await page.$$('#dup-list .dup')).length === 3, 'Undo puts it back, on the list too', m.items.length);
  await page.click('#dup-list .dup:first-child [data-sact=two]'); await tick(250);
  ok((await month(page, '2026-12')).items.length === before && (await page.$$('#dup-list .dup')).length === 2 && (await core(page)).seen.some(x => /^same-/.test(x) && /p1a/.test(x)), 'They are two keeps both and does not ask about that pair again', (await core(page)).seen);
  await page.click('#dup-list .dup:first-child [data-sact=one]'); await tick(250); await page.click('#dup-list .dup:first-child [data-sact=one]'); await tick(250);
  ok(await txt(page, '#dup-say') === 'Nothing in December looks logged twice.' && (await page.$$('#dup-list .dup')).length === 0, 'with the last pair settled, the list says the month is clear', await txt(page, '#dup-say'));
  await page.click('#sheet-body [data-close]'); await tick(250);
  ok(await page.$('#mo-dups') === null && (await page.$$('#mo-quick .chip')).length === 2, 'and the button is gone from Spends');
  await page.click('a[data-tab=home]'); await tick(250);
  ok(!(await callouts(page)).some(x => /may be logged twice/.test(x)), 'Home has nothing left to ask', await callouts(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // a month with none, and an earlier month
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('a[data-tab=spends]'); await tick(200); await page.click('[data-act=seg][data-seg=month]'); await tick(250);
  ok(await page.$('#mo-dups') === null, 'a month with no likely doubles has no such button');
  await s.ctx.close();
  s = await open(browser, { data: DUPS(d => { d.months['2026-11'] = d.months['2026-11'] || { items: [], updatedAt: NOW }; d.months['2026-11'].items.push(Object.assign(it('o1', '20', '10:00', 640, { w: 'Bazaar' }), { d: '2026-11-20', t: Date.parse('2026-11-20T10:00:00+05:30') }), Object.assign(it('o2', '20', '10:05', 640, { nt: 1 }), { d: '2026-11-20', t: Date.parse('2026-11-20T10:05:00+05:30') })); }) }); ({ page, tick } = s);
  await page.click('a[data-tab=spends]'); await tick(200); await page.click('[data-act=seg][data-seg=month]'); await tick(250); await page.click('[data-act=prevmonth]'); await tick(250);
  ok(await txt(page, '#mo-dups') === 'Possible duplicates1', 'an earlier month is looked over the same way', await txt(page, '#mo-quick'));
  await page.click('#mo-dups'); await tick(250);
  ok((await page.$$('#dup-list .dup')).length === 1 && /₹640 Bazaar/.test(await txt(page, '#dup-list')), 'and its list has that month’s pair only', await txt(page, '#dup-list'));
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DUPS(d => { d.core.lang = l; }), width: 320 }); ({ page, tick } = s);
    await page.click('a[data-tab=spends]'); await tick(200); await page.click('[data-act=seg][data-seg=month]'); await tick(250);
    const chip = await txt(page, '#mo-dups');
    await page.click('#mo-dups'); await tick(250);
    const body = await txt(page, '#sheet-title') + ' ' + await txt(page, '#sheet-body');
    for (let i = 0; i < 3; i++) { await page.click('#dup-list .dup:first-child [data-sact=two]'); await tick(200); }
    const none = await txt(page, '#dup-say');
    ok(latin(chip).length === 0 && latin(body).length === 0 && latin(none).length === 0 && none.length > 10 && await overflow(page) <= 0, l + ': the button, the list and the line for a clear month are in the language', latin(chip + ' ' + body + ' ' + none));
    await s.ctx.close();
  }

  console.log('G. what is new');
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.38'; }) }); ({ page, tick } = s);
  ok(/New in 1\.59\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(await txt(page, '.need')), 'someone coming from 1.38 is told what changed', (await txt(page, '.need')).slice(0, 140));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.59' && (await page.$$eval('#wn-39 li .row-title', e => e.map(x => x.textContent))).join('|') === WN && await page.$('#wn-38') === null, 'What’s new lists the five things of 1.39 under the newest, and nothing older', await page.$$eval('#wn-39 li .row-title', e => e.map(x => x.textContent)));
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, '139-whatsnew.png') });
  await page.click('#sheet [data-sact=ok]'); await tick(250);
  ok((await core(page)).ver === '1.59' && !/New in 1\.59/.test(await txt(page, '#view')), 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.37'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('.wn-h', e => e.map(x => x.textContent))).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48|Also new in 1.47|Also new in 1.46|Also new in 1.45|Also new in 1.44|Also new in 1.43|Also new in 1.42|Also new in 1.41|Also new in 1.40|Also new in 1.39|Also new in 1.38' && (await page.$$('#wn-38 li')).length === 5 && (await page.$$('#wn-40 li')).length === 7, 'someone coming from 1.37 is shown what 1.38 brought as well', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { native: false, data: DONE(d => { d.core.ver = '1.38'; }) }); ({ page, tick } = s);
  if (await page.isVisible('#sheet')) { await page.fill('#w-daily', '250'); await page.click('[data-sact=save]'); await tick(300); }
  await page.evaluate(() => { const b = document.querySelector('[data-act=whatsnew]'); if (b) b.click(); }); await tick(250);
  if (await page.isVisible('#wn-list')) ok((await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent))).join('|') === 'Basics or Everything, in one line|Buttons that look like buttons|Text size on the first screen', 'in a plain browser the list leaves out what needs a phone', await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent)));
  else ok(true, 'in a plain browser the list leaves out what needs a phone (no notice to open here)');
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DONE(d => { d.core.ver = '1.37'; d.core.lang = l; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(250);
    const body = await txt(page, '#sheet-title') + ' ' + await txt(page, '#wn-list') + ' ' + await page.$$eval('.wn-h', e => e.map(x => x.textContent).join(' '));
    ok(latin(body).length === 0 && latin(note.replace(/Rent|Emergency Fund|Gold SIP|Scooter|Personal loan|Money sent home|Slate Credit|Canteen lunch|Bus Ticket/g, ' ')).length === 0, l + ': the note and the list are in the language of the screens', latin(body + ' ' + note));
    await s.ctx.close();
  }
  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.click('#sheet .langsw [data-l=ta]'); await tick(200);
  ok(latin((await txt(page, '#w-tzl')) + ' ' + (await txt(page, '#w-show + .hint'))).length === 0 && /முகப்பில்/.test(await txt(page, '#w-show + .hint')), 'the welcome sheet’s new lines are translated too', await txt(page, '#w-show + .hint'));
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
