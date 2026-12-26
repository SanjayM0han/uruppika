// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.41: nothing asked of the battery settings unless the phone was seen to stop the app; one answer for every payment waiting for the same
// person; the notice about bank SMS for ₹500 or less from 1 January 2027; a name the bank cut short shown in full; the stamp when over the
// limit; one question to the phone for each draw of the screen; and What's new.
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
const NOW = new Date('2026-12-22T11:00:00+05:30').getTime(), HOUR = 3600000, DAY = 86400000;

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  // the phone has already given what the test says it has, before the page starts
  await page.addInitScript(on => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = !!on.sms; st.nl = !!on.nl; st.notif = on.notif !== false; window.__persist(); }, opts.on || {});
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(700);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const month = (page, k) => page.evaluate(k => JSON.parse(window.__st.files['m-' + k + '.json'] || '{"items":[]}'), k);
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const calloutText = (page, title) => page.$$eval('.callout', (e, t) => { const c = e.find(x => x.querySelector('strong') && x.querySelector('strong').textContent.trim() === t); return c ? c.querySelector('p').textContent.replace(/\s+/g, ' ').trim() : ''; }, title);
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// someone who has SMS and app alerts on, has answered Home's card, and has seen this version
const DONE = f => withData(d => { d.core.ver = '1.59'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - DAY; d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1 }); if (f) f(d); });
const ALL = { sms: true, nl: true };
const rowsOf = page => page.$$eval('#lk-list .lk', e => e.map(r => r.dataset.k + ':' + r.dataset.ok + ':' + (r.querySelector('button') ? r.querySelector('button').textContent : r.querySelector('.lk-ok') ? 'OK' : '-')));
const settings = async (s, sec) => { await s.page.click('[data-nav=settings]'); await s.tick(200); if (sec) { await s.page.click('[data-act=setsec][data-sec=' + sec + ']'); await s.tick(200); } };
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android|Unrestricted|Autostart|Gmail|Updates|Anu Thomas|Blinkit/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const STOPPED = 'Your phone stopped Uruppika for a while';
const held = (id, d, a, n, extra) => Object.assign({ id, d, t: new Date(d + 'T10:00:00+05:30').getTime(), a, c: 'other', n, w: n, m: 'upi', k: '', s: 'sms-' + id, r: 'Rs.' + a + ' debited from A/c XX3017 to ' + n, i: '3017', h: 1 }, extra || {});
const HELD = f => DONE(d => {
  d.months['2026-12'].items.push(held('h1', '2026-12-19', 2000, 'Anu Thomas'), held('h2', '2026-12-17', 1511, 'Blinkit'), held('h3', '2026-12-16', 2200, 'Anu Thomas'), held('h4', '2026-12-16', 7000, 'Anu Thomas', { t: new Date('2026-12-16T09:00:00+05:30').getTime() }));
  if (f) f(d);
});
const heldNames = page => page.$$eval('.sortbox li.held .row-title', e => e.map(x => x.textContent.trim()));

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. nothing asked of the battery settings by default');
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false } }); ({ page, tick } = s);
  ok(await page.$('#setup') === null && (await callouts(page)).indexOf(STOPPED) < 0 && (await callouts(page)).indexOf('Keep the alerts coming') < 0, 'with the app not left out of battery optimisation, Home has no card and no notice about it', await callouts(page));
  await settings(s, 'apps');
  ok(await txt(page, '#set-link') === 'Is everything connected?Everything is connected.', 'Settings says everything is connected', await txt(page, '#set-link'));
  await page.click('#set-link'); await tick(250);
  ok((await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:1:OK,rem:1:OK' && !/[Bb]attery/.test(await txt(page, '#sheet-body')), 'the list has four rows and no word of the battery', await rowsOf(page));
  ok((await page.$$eval('.lk-bar span', e => e.map(x => x.className))).join() === 'ok,ok,ok', 'and its bar counts SMS, app alerts and reminders');
  ok((await calls(page)).indexOf('openSettings') < 0 && !s.errs.length, 'Android’s settings were not opened, and no page errors', s.errs);
  await s.ctx.close();

  console.log('B. said only when the phone was seen to stop the app');
  // three bank messages that came while the SMS receiver was not being run
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, miss: 3, missAt: NOW - 5 * HOUR } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(STOPPED) > -1, 'when bank messages were read only on opening the app, Home says the phone stopped it', await callouts(page));
  ok(await calloutText(page, STOPPED) === '3 bank messages came while it was stopped, and were read when you opened the app.', 'and says what was missed', await calloutText(page, STOPPED));
  let x = (await core(page)).x;
  ok(x.bgN === 3 && x.bgAt === NOW - 5 * HOUR && !x.bgR, 'the count and the time are kept', [x.bgN, x.bgAt, x.bgR]);
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-home-stopped.png') });
  await page.evaluate(() => window.TP.onResume()); await tick(4500);
  ok((await core(page)).x.bgN === 3, 'opening the app again does not count the same messages twice', (await core(page)).x.bgN);
  await settings(s, 'apps'); await page.click('#set-link'); await tick(250);
  ok((await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:1:OK,batt:0:What can I do?,rem:1:OK' && await txt(page, '#lk-sum') === 'Everything is connected.', 'the list then has a row for it, which does not stand in the way of “Everything is connected”', [await rowsOf(page), await txt(page, '#lk-sum')]);
  ok(await page.$eval('#lk-list .lk[data-k=batt] .tk', e => e.classList.contains('opt')) && await txt(page, '#lk-list .lk[data-k=batt] .row-title') === 'Running in the background', 'its ring is grey: a choice, not something to do');
  await page.click('[data-sact=lkbg]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'When the phone stops Uruppika' && /Uruppika keeps nothing running\./.test(await txt(page, '#bg-why')) && /Every bank SMS is read from your inbox when you open the app/.test(await txt(page, '#sheet-body')) && /This is your choice: Uruppika works either way\./.test(await txt(page, '#sheet-body')),
    'What can I do? says how the app runs, what still works with nothing changed, and that the setting is a choice', await txt(page, '#sheet-body'));
  ok((await page.$$eval('#sheet-body .btn', e => e.map(b => b.textContent + (b.classList.contains('quiet') ? ':quiet' : '')))).join() === 'Leave it as it is,Open app settings:quiet', 'leaving it as it is comes first', await page.$$eval('#sheet-body .btn', e => e.map(b => b.textContent)));
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-stopped-sheet.png') });
  await page.click('[data-sact=leave]'); await tick(250);
  x = (await core(page)).x;
  ok(!(await page.isVisible('#sheet')) && x.bgN === 0 && x.bgAt === 0 && x.battSeen > 0 && (await calls(page)).indexOf('openSettings') < 0, 'Leave it as it is puts the notice away without opening Android’s settings', [x.bgN, x.battSeen]);
  await page.click('a[data-tab=home]'); await tick(200);
  ok((await callouts(page)).indexOf(STOPPED) < 0, 'and Home stops saying it');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // the other answers
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, miss: 1, missAt: NOW - HOUR } }); ({ page, tick } = s);
  ok(await calloutText(page, STOPPED) === 'A bank message came while it was stopped, and was read when you opened the app.', 'one message is said as one', await calloutText(page, STOPPED));
  await page.click('[data-act=bgwhat]'); await tick(250); await page.click('[data-sact=open]'); await tick(250);
  ok((await calls(page)).indexOf('openSettings') > -1 && (await core(page)).x.bgN === 0, 'Open app settings opens the app’s page in Android, for someone who wants that');
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, miss: 2, missAt: NOW - HOUR } }); ({ page, tick } = s);
  await page.click('[data-act=battlater]'); await tick(250);
  ok((await callouts(page)).indexOf(STOPPED) < 0 && (await core(page)).x.bgN === 0 && (await core(page)).x.battSeen > 0, 'OK puts it away too');
  await s.ctx.close();
  // put away less than thirty days ago: a new stop is kept, but not said yet
  s = await open(browser, { data: DONE(d => { d.core.x.battSeen = NOW - 5 * DAY; }), on: ALL, mock: { batt: false, miss: 2, missAt: NOW - HOUR } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(STOPPED) < 0 && (await core(page)).x.bgN === 2, 'within thirty days of being put away, Home does not say it again', await callouts(page));
  await s.ctx.close();
  // someone who has already left the app out of battery optimisation is not told anything
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: true, miss: 2, missAt: NOW - HOUR } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(STOPPED) < 0, 'with the app already left out of battery optimisation there is nothing to suggest', await callouts(page));
  await s.ctx.close();

  console.log('C. the daily alarms');
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, beat: NOW - 40 * HOUR, up: 50 * HOUR } }); ({ page, tick } = s);
  ok(await calloutText(page, STOPPED) === 'The daily reminders did not run for more than a day.', 'no alarm for 40 hours on a phone that has been on for 50: Home says the reminders did not run', [await callouts(page), await calloutText(page, STOPPED)]);
  x = (await core(page)).x;
  ok(x.bgR === 1 && x.bgBeat === NOW - 40 * HOUR, 'and keeps which quiet stretch it was', [x.bgR, x.bgBeat]);
  await page.click('[data-act=battlater]'); await tick(250);
  await page.evaluate(() => { window.__st.files['core.json'] = JSON.stringify(Object.assign(JSON.parse(window.__st.files['core.json']), {})); window.TP.onResume(); }); await tick(300);
  ok(!(await core(page)).x.bgR, 'the same quiet stretch is not noted a second time', (await core(page)).x);
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, beat: NOW - 40 * HOUR, up: 10 * HOUR } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(STOPPED) < 0 && !(await core(page)).x.bgR, 'a phone that was switched off is not a phone that stopped the app', await callouts(page));
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, beat: NOW - 10 * HOUR, up: 400 * HOUR } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(STOPPED) < 0, 'an alarm ten hours ago is as it should be', await callouts(page));
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL, mock: { batt: false, beat: NOW - 60 * HOUR, up: 90 * HOUR, miss: 4, missAt: NOW - 20 * HOUR } }); ({ page, tick } = s);
  ok(await calloutText(page, STOPPED) === '4 bank messages came while it was stopped, and were read when you opened the app. The daily reminders did not run either.', 'both together are said in one notice', await calloutText(page, STOPPED));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. one question to the phone for each draw, and alerts read late');
  s = await open(browser, { data: DONE(), on: ALL }); ({ page, tick } = s);
  const asked = await page.evaluate(() => { window.__nv.infos = 0; document.dispatchEvent(new Event('visibilitychange')); return window.__nv.infos; });
  ok(asked === 1, 'drawing Home asks the phone for its state once', asked);
  await settings(s, 'apps');
  const asked2 = await page.evaluate(() => { window.__nv.infos = 0; document.dispatchEvent(new Event('visibilitychange')); return window.__nv.infos; });
  ok(asked2 === 1, 'and so does drawing a page of Settings', asked2);
  await page.click('[data-nav=back]').catch(() => {}); await tick(200);
  // a payment alert the phone side read from the shade after the app came to the front
  await page.evaluate(now => { window.__st.notifs.push({ k: 'nlate1', a: 64, ts: now - 2 * 3600000, who: 'Tea Point', app: 'PhonePe', raw: 'Paid ₹64 to Tea Point' }); window.__persist(); window.TP.onLate(); }, NOW);
  await tick(1000);
  const before = (await month(page, '2026-12')).items.some(i => i.s === 'nlate1');
  await tick(3600);
  const it = (await month(page, '2026-12')).items.find(i => i.s === 'nlate1');
  ok(!before && it && it.a === 64 && it.d === '2026-12-22', 'an alert read late from the shade is logged a moment after the phone side says so, on the day it was posted', [before, it]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('E. bank SMS for ₹500 or less, from 1 January 2027');
  const JAN = 'Small payments may stop sending SMS';
  const S27 = f => DONE(d => { delete d.core.x.s27; d.core.nf = { on: 0, asked: 1, chat: 0 }; if (f) f(d); });
  s = await open(browser, { data: S27(), on: { sms: true } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(JAN) > -1 && /^Banks need not send an SMS for a payment of ₹500 or less from 1 January 2027, and several large banks have said they will stop\. Turn on app alerts and bank emails, and Uruppika logs those payments from them\.$/.test(await calloutText(page, JAN)),
    'someone who relies on bank SMS and turned app alerts down is told, with what to turn on', [await callouts(page), await calloutText(page, JAN)]);
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-home-january.png') });
  await page.click('[data-act=s27go]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Bank and payment app alerts' && (await core(page)).x.s27 === 1, 'Set it up opens the sheet that says what will be read', await txt(page, '#sheet-title'));
  await page.click('[data-sact=no]'); await tick(250);
  ok((await callouts(page)).indexOf(JAN) < 0, 'and the notice is not shown twice');
  await s.ctx.close();
  s = await open(browser, { data: S27(d => { d.core.nf = { on: 1, asked: 1, chat: 0 }; }), on: ALL }); ({ page, tick } = s);
  ok(/Their emails still come for every amount: turn on bank emails/.test(await calloutText(page, JAN)) && await txt(page, '[data-act=s27mail]') === 'Turn on bank emails', 'with app alerts on and bank emails off, it offers the emails', await calloutText(page, JAN));
  await page.click('[data-act=s27mail]'); await tick(250);
  ok((await core(page)).nf.chat === 1 && (await callouts(page)).indexOf(JAN) < 0 && /Bank emails and chats are read now\./.test(await toastOf(page)), 'and turns them on in one tap', [(await core(page)).nf, await toastOf(page)]);
  await s.ctx.close();
  s = await open(browser, { data: S27(), on: { sms: true } }); ({ page, tick } = s);
  await page.click('[data-act=s27no]'); await tick(250);
  ok((await callouts(page)).indexOf(JAN) < 0 && (await core(page)).x.s27 === 1, 'Not now puts it away for good');
  await s.ctx.close();
  for (const c of [
    ['before 20 December', S27(), { sms: true }, new Date('2026-12-18T10:00:00+05:30').getTime()],
    ['after 31 March', S27(), { sms: true }, new Date('2027-04-02T10:00:00+05:30').getTime()],
    ['with both already on', S27(d => { d.core.nf = { on: 1, asked: 1, chat: 1 }; }), ALL, NOW],
    ['with bank SMS not read', S27(d => { d.core.auto = { on: 0, asked: 1 }; }), {}, NOW],
    ['in another currency', S27(d => { d.core.cur = 'AED'; }), { sms: true }, NOW]]) {
    s = await open(browser, { data: c[1], on: c[2], now: c[3] });
    ok((await callouts(s.page)).indexOf(JAN) < 0, 'it is not shown ' + c[0], await callouts(s.page));
    await s.ctx.close();
  }
  s = await open(browser, { data: S27(d => { d.core.nf = { on: 0, asked: 0, chat: 0 }; }), on: { sms: true } }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('Catch payments that send no SMS') > -1 && (await callouts(page)).indexOf(JAN) < 0, 'someone never asked about app alerts gets that offer, and not both', await callouts(page));
  await settings(s, 'apps');
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL }); ({ page, tick } = s);
  await settings(s, 'apps');
  ok(/In Gmail, bank mail often goes under Updates, which sends no notification until you turn that on for the label\./.test(await txt(page, '#nf-mailhint')), 'Settings says where Gmail puts bank mail', await txt(page, '#nf-mailhint').catch(() => 'no hint'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. several payments to one person');
  s = await open(browser, { data: HELD(), on: ALL }); ({ page, tick } = s);
  ok((await heldNames(page)).join('|') === 'Anu Thomas|Blinkit|Anu Thomas|Anu Thomas' && await page.$('#held-same') === null, 'four payments wait, three of them to one person, and nothing is offered yet', await heldNames(page));
  await page.click('[data-act=sort][data-id=h1][data-as=xfer]'); await tick(250);
  ok(await txt(page, '#held-same p') === '2 more to Anu Thomas, ₹9,200.' && await txt(page, '[data-act=heldsame]') === 'Leave these out too' && await txt(page, '[data-act=heldsameno]') === 'Not the same', 'after one is left out, the other two to the same person are offered the same answer', await txt(page, '#held-same').catch(() => 'none'));
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-held-same.png') });
  await page.click('[data-act=heldsame]'); await tick(250);
  let items = (await month(page, '2026-12')).items;
  ok((await heldNames(page)).join('|') === 'Blinkit' && ['h1', 'h3', 'h4'].every(id => { const i = items.find(v => v.id === id); return i && !i.h && i.o === 1 && i.x === 'xfer'; }) && items.find(v => v.id === 'h2').h === 1, 'one more tap leaves them all out, and the payment to someone else still waits', await heldNames(page));
  ok(await toastOf(page) === '2 more left out of your spending.', 'the toast says how many', await toastOf(page));
  await page.click('#toast button'); await tick(250);
  items = (await month(page, '2026-12')).items;
  ok(items.find(v => v.id === 'h3').h === 1 && items.find(v => v.id === 'h4').h === 1 && !items.find(v => v.id === 'h1').h && await page.$('#held-same') === null, 'Undo brings back the two, and keeps the first answer', await heldNames(page));
  await s.ctx.close();
  // counted as daily spends, with one more waiting
  s = await open(browser, { data: HELD(d => { d.months['2026-12'].items = d.months['2026-12'].items.filter(i => i.id !== 'h4'); }), on: ALL }); ({ page, tick } = s);
  await page.click('[data-act=sort][data-id=h3][data-as=spend]'); await tick(250);
  ok(await txt(page, '#held-same p') === 'One more to Anu Thomas, ₹2,000.' && await txt(page, '[data-act=heldsame]') === 'Count it too', 'with one more waiting, it is said as one', await txt(page, '#held-same').catch(() => 'none'));
  await page.click('[data-act=heldsame]'); await tick(250);
  items = (await month(page, '2026-12')).items;
  ok(!items.find(v => v.id === 'h1').h && !items.find(v => v.id === 'h1').o && await toastOf(page) === 'One more counted as a daily spend.', 'and it is counted as a daily spend', [items.find(v => v.id === 'h1'), await toastOf(page)]);
  await s.ctx.close();
  s = await open(browser, { data: HELD(), on: ALL }); ({ page, tick } = s);
  await page.click('[data-act=sort][data-id=h1][data-as=spend]'); await tick(250);
  ok(await txt(page, '[data-act=heldsame]') === 'Count these too', 'two more to count', await txt(page, '#held-same').catch(() => 'none'));
  await page.click('[data-act=heldsameno]'); await tick(250);
  ok(await page.$('#held-same') === null && (await heldNames(page)).join('|') === 'Blinkit|Anu Thomas|Anu Thomas', 'Not the same leaves the others waiting for their own answers', await heldNames(page));
  await page.click('[data-act=sort][data-id=h2][data-as=xfer]'); await tick(250);
  ok(await page.$('#held-same') === null, 'a payment with no other to the same payee offers nothing');
  await page.click('[data-act=sort][data-id=h3][data-as=xfer]'); await tick(250);
  ok(await page.$('#held-same') !== null, 'the offer comes again for the next answer');
  await page.click('#toast button'); await tick(250);
  ok(await page.$('#held-same') === null && (await month(page, '2026-12')).items.find(v => v.id === 'h3').h === 1, 'taking the answer back takes the offer back');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('G. names in full');
  const LONG = 'Sree Padmanabha Agencies And Traders Pvt';
  s = await open(browser, { data: DONE(d => { d.months['2026-12'].items.push(held('n1', '2026-12-20', 1250, LONG), held('n2', '2026-12-19', 300, 'Tea Point')); }), on: ALL, width: 360 }); ({ page, tick } = s);
  const nm = await page.$$eval('.sortbox li.held .row-title', e => e.map(x => { const cs = getComputedStyle(x), r = x.getBoundingClientRect(); return { t: x.textContent, ws: cs.whiteSpace, h: r.height, lh: parseFloat(cs.lineHeight) || 0, cut: x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1 }; }));
  ok(nm[0].t === LONG && nm[0].ws === 'normal' && !nm[0].cut && nm[0].h > nm[1].h * 1.5, 'a forty-letter name is shown whole, on two lines, on a narrow phone', nm);
  ok(!nm[1].cut && await overflow(page) <= 0, 'a short name stays on one line, and nothing is wider than the screen', [nm[1], await overflow(page)]);
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-long-name.png') });
  await s.ctx.close();
  // the bank's message gave "Anu Thom"; the payment app's alert for the same payment gives the name in full
  const T0 = NOW - 3 * HOUR, sms = (id, n, extra) => Object.assign({ id, d: '2026-12-22', t: T0, a: 480, c: 'other', n, w: n, m: 'upi', k: '', s: 'sms-' + id, r: 'Rs.480 debited from A/c XX3017 to ' + n, i: '3017' }, extra || {});
  s = await open(browser, { data: DONE(d => { d.months['2026-12'].items.push(sms('f1', 'Anu Thom'), sms('f2', 'Blinkit', { a: 611 }), sms('f3', 'Anu Thom', { a: 75, n: 'Milk', t: T0 + 1000 })); }), on: ALL,
    mock: { notifs: [{ k: 'nf1', a: 480, ts: T0 + 30000, who: 'Anu Thomas Kurian', app: 'PhonePe', raw: 'Paid ₹480 to Anu Thomas Kurian' }, { k: 'nf2', a: 611, ts: T0 + 30000, who: 'Grofers India Pvt Ltd', app: 'PhonePe', raw: 'Paid ₹611' }, { k: 'nf3', a: 75, ts: T0 + 31000, who: 'Anu Thomas Kurian', app: 'PhonePe', raw: 'Paid ₹75' }] } }); ({ page, tick } = s);
  await tick(600);
  items = (await month(page, '2026-12')).items;
  const f1 = items.find(v => v.id === 'f1'), f2 = items.find(v => v.id === 'f2'), f3 = items.find(v => v.id === 'f3');
  ok(f1.q === 'nf1' && f1.n === 'Anu Thomas Kurian' && f1.w === 'Anu Thom', 'the payment shows the full name, and is still known by what the bank calls the payee', f1);
  ok(f2.q === 'nf2' && f2.n === 'Blinkit', 'a name that is not the beginning of the other is left as the bank gave it', f2);
  ok(f3.q === 'nf3' && f3.n === 'Milk', 'and a name the user gave is never changed', f3);
  ok(items.filter(v => v.a === 480).length === 1 && !s.errs.length, 'the payment is still counted once, and no page errors', s.errs);
  await s.ctx.close();

  console.log('H. over the limit, said once');
  s = await open(browser, { data: DONE(d => { d.months['2026-12'].items.push({ id: 'ov1', d: '2026-12-22', t: NOW - HOUR, a: 5000, c: 'shop', n: 'Shoes', m: 'upi', k: '' }); }), on: ALL }); ({ page, tick } = s);
  ok(/over today$/.test(await txt(page, '.hero')) && await txt(page, '.note .stamp') === 'Over the limit', 'the figure says how much over, and the stamp no longer repeats it', [await txt(page, '.hero'), await txt(page, '.note .stamp').catch(() => 'none')]);
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-home-over.png') });
  await s.ctx.close();

  console.log('I. what is new');
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.40'; }), on: ALL }); ({ page, tick } = s);
  ok(/New in 1\.59\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(await txt(page, '.need')), 'someone coming from 1.40 is told what changed', (await txt(page, '.need')).slice(0, 160));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.59' && (await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent))).join('|') === 'No battery setting to change|One answer for the same person|Ready for 1 January|Names in full|Small things' && await page.$('#wn-40') === null,
    'under what 1.43 brought, What’s new still lists the five things of 1.41, and does not repeat 1.40 to someone who has seen it', await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent)));
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '141-whatsnew.png') });
  await page.click('#sheet [data-sact=ok]'); await tick(250);
  ok((await core(page)).ver === '1.59' && !/New in 1\.59/.test(await txt(page, '#view')), 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.39'; }), on: ALL }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('.wn-h', e => e.map(x => x.textContent))).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48|Also new in 1.47|Also new in 1.46|Also new in 1.45|Also new in 1.44|Also new in 1.43|Also new in 1.42|Also new in 1.41|Also new in 1.40' && (await page.$$('#wn-40 li')).length === 7 && /Days and habits, under Tools/.test(await txt(page, '#wn-40')), 'someone coming from 1.39 is shown what 1.40 brought as well', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.40'; d.core.cur = 'AED'; }), on: ALL }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent))).indexOf('Ready for 1 January') < 0 && (await page.$$('#wn-41 li')).length === 4, 'under another currency the list leaves out what is about banks in India', await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DONE(), on: ALL }); ({ page, tick } = s);
  await settings(s);
  ok(/Uruppika 1\.59/.test(await txt(page, '#view')), 'Settings shows the new version', (await txt(page, '#view')).slice(-120));
  await s.ctx.close();

  console.log('J. in Malayalam, Hindi and Tamil');
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: HELD(d => { d.core.lang = l; delete d.core.x.s27; d.core.nf = { on: 1, asked: 1, chat: 0 }; }), on: ALL, mock: { batt: false, beat: NOW - 60 * HOUR, up: 90 * HOUR, miss: 4, missAt: NOW - 20 * HOUR } }); ({ page, tick } = s);
    await tick(300);
    const notes = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    ok(latin(notes).length === 0 && notes.length > 60, l + ': the notices about the phone stopping the app and about January are in the language', latin(notes));
    await page.click('[data-act=sort][data-id=h1][data-as=xfer]'); await tick(250);
    const same = await txt(page, '#held-same');
    ok(latin(same).length === 0 && /Anu Thomas/.test(same) && /₹9,200/.test(same), l + ': so is the offer for the rest, with the name and the amount in it', same);
    await page.click('[data-act=heldsame]'); await tick(250);
    ok(latin(await toastOf(page)).length === 0, l + ': and its toast', await toastOf(page));
    await page.click('[data-act=bgwhat]'); await tick(250);
    const sheet = await txt(page, '#sheet-title') + ' ' + await txt(page, '#sheet-body');
    ok(latin(sheet).length === 0 && sheet.length > 200 && await overflow(page) <= 0, l + ': and the sheet that says what can be done', latin(sheet));
    await page.waitForTimeout(250); if (l === 'ml') await page.screenshot({ path: path.join(SHOTS, '141-stopped-sheet-ml.png') });
    await page.click('[data-sact=leave]'); await tick(250);
    await page.click('[data-act=s27mail]'); await tick(250);   // bank emails on, so Settings has the line about them
    await settings(s, 'apps');
    const hint = await txt(page, '#nf-mailhint').catch(() => '');
    ok(latin(hint).length === 0 && hint.length > 40, l + ': the line about Gmail too', hint);
    ok(!s.errs.length, l + ': no page errors', s.errs);
    await s.ctx.close();
    s = await open(browser, { data: DONE(d => { d.core.lang = l; d.core.ver = '1.39'; d.months['2026-12'].items.push({ id: 'ov1', d: '2026-12-22', t: NOW - HOUR, a: 5000, c: 'shop', n: 'Shoes', m: 'upi', k: '' }); }), on: ALL }); ({ page, tick } = s);
    const stamp = await txt(page, '.note .stamp'), note = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(250);
    const wn = await txt(page, '#sheet-title') + ' ' + await txt(page, '#wn-list') + ' ' + await page.$$eval('.wn-h', e => e.map(x => x.textContent).join(' '));
    ok(latin(stamp).length === 0 && latin(note).length === 0 && latin(wn).length === 0 && wn.length > 200, l + ': the stamp, the note on Home and What’s new are in the language', latin(stamp + ' ' + note + ' ' + wn));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
