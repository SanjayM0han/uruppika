// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.44: press and hold a spend for quick changes; pull Home or the Spends log down to check messages; swipe a month's
// name or its calendar for the month before or after; a bills calendar that looks two months ahead; two taps on the
// day's note for the eye; a tick under the finger; and What's new.
// The gestures are made with touch events, as a phone sends them.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-10T14:30:00+05:30').getTime(), DAY = 86400000;   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 360, height: opts.height || 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const toastText = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetOpen = page => page.$eval('#sheet', e => !e.hidden);
const sheetTitle = page => page.$eval('#sheet-title', e => e.textContent.trim());
const calls = (page, kind) => page.evaluate(k => window.__nv.calls.filter(c => c.indexOf(k) === 0), kind);
const saved = page => page.evaluate(() => { const f = window.__st.files, months = {}; for (const k in f) if (/^m-/.test(k)) months[k.slice(2, 9)] = JSON.parse(f[k]); return { core: JSON.parse(f['core.json']), months }; });
const latin = (t, names) => ((names || []).reduce((s, n) => s.split(n).join(' '), t).replace(/Uruppika|UPI|SMS|EMI|Android|Gmail|Drive|WhatsApp|Google|PDF|ATM|PIN|QR/g, ' ').match(/[A-Za-z]{3,}/g) || []);
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.47'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 2 * 3600000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
// One finger: each step is [kind, right, down] from the middle of the element (or from the point given).
const touch = (page, sel, steps, o) => page.evaluate(([sel, steps, o]) => {
  const target = document.querySelectorAll(sel)[o.i || 0]; if (!target) return false;
  if (o.show !== false) target.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = target.getBoundingClientRect(), x0 = o.x != null ? o.x : r.left + Math.min(r.width / 2, 120), y0 = r.top + r.height / 2;
  for (const [type, dx, dy] of steps) { const up = type === 'touchend' || type === 'touchcancel', f = new Touch({ identifier: 7, target, clientX: x0 + dx, clientY: y0 + dy });
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: up ? [] : [f], changedTouches: [f] })); }
  return true; }, [sel, steps, o || {}]);
const swipe = (page, sel, dx, dy, o) => touch(page, sel, [['touchstart', 0, 0], ['touchmove', dx / 2, (dy || 0) / 2], ['touchmove', dx, dy || 0], ['touchend', dx, dy || 0]], o);
const hold = async (s, sel, ms, o) => { const hit = await touch(s.page, sel, [['touchstart', 0, 0]], o); await s.tick(ms == null ? 520 : ms); return hit; };
const lift = (page, sel, o) => touch(page, sel, [['touchend', 0, 0]], Object.assign({ show: false }, o));
const toLog = async s => { await s.page.click('a[data-tab=spends]'); await s.tick(350); await s.page.click('[data-act=seg][data-seg=log]'); await s.tick(350); };
const ROW = '#view button.row[data-act=edit]';
const plainRow = page => page.evaluate(() => { const f = window.__st.files, plain = new Set(); for (const k in f) if (/^m-/.test(k)) JSON.parse(f[k]).items.forEach(i => { if (!i.o && !i.h) plain.add(i.id); });
  const rows = [...document.querySelectorAll('#view button.row[data-act=edit]')]; const i = rows.findIndex(r => plain.has(r.dataset.id)); return { i, id: i < 0 ? '' : rows[i].dataset.id, name: i < 0 ? '' : rows[i].querySelector('.row-title').textContent.trim() }; });
const item = async (page, id) => { const s = await saved(page); for (const k in s.months) { const it = s.months[k].items.find(x => x.id === id); if (it) return it; } return null; };

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. What’s new, and the version');
  const TITLES = 'Press and hold a spend|Pull down to check messages|Swipe to change month|The bills calendar looks ahead|Double-tap to hide amounts';
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.43'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.47') > -1, 'someone coming from 1.43 is told on Home that there is something new', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.47' && (await page.$$eval('#wn-44 li .row-title', e => e.map(x => x.textContent))).join('|') === TITLES && await page.$('#wn-43') === null,
    'under what 1.45 brought, What’s new still lists the five things of 1.44, and does not repeat 1.43 to someone who has seen it', await page.$$eval('#wn-44 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.42'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$eval('#wn-43 li .row-title', e => e.map(x => x.textContent))).join('|') === 'More in your language|Long names on two lines|A quicker Spends log|Easier to tap' && await page.$('#wn-42') === null && (await page.$$('#wn-44 li')).length === 5,
    'someone coming from 1.42 also gets the four things of 1.43', await page.$$eval('#wn-43 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(300);
  ok((await callouts(page)).indexOf('New in 1.47') < 0 && /Uruppika 1\.47/.test(await txt(page, '#view')) && !s.errs.length, 'someone who has seen this version is not told again, and Settings names it', s.errs);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.42'; d.core.lang = lang; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.filter(x => /1\.47/.test(x.textContent)).map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-44'), wn43 = await txt(page, '#wn-43');
    ok(/1\.47/.test(note) && !latin(note).length && !latin(wn).length && !latin(wn43).length && wn.length > 200 && !s.errs.length, lang + ': the note on Home and What’s new are in the language', latin(note + ' ' + wn + ' ' + wn43));
    await s.ctx.close();
  }

  console.log('B. Press and hold a spend');
  s = await open(browser, { data: DATA(d => { d.core.x.hold = 0; d.months['2026-12'].items.push({ id: 'out1', d: '2026-12-10', t: NOW - 3600000, a: 2500, c: 'other', n: 'To my savings account', m: 'upi', k: '', o: 1, x: 'manual' }); }) }); ({ page, tick } = s);
  await toLog(s);
  ok(/Press and hold a spend for quick changes\./.test(await txt(page, '#lg-tip')), 'until it has been tried, the log says that a spend can be held');
  const r1 = await plainRow(page), sel1 = ROW + '[data-id="' + r1.id + '"]', before = await item(page, r1.id);
  // a tap that lasts a third of a second is a tap
  await hold(s, sel1, 300); await lift(page, sel1); await tick(600);
  ok(!(await sheetOpen(page)) && !(await calls(page, 'haptic')).length, 'a finger lifted after a third of a second opens nothing');
  // a finger that moves is scrolling
  await touch(page, sel1, [['touchstart', 0, 0], ['touchmove', 0, 24]]); await tick(700); await lift(page, sel1);
  ok(!(await sheetOpen(page)), 'nor does a finger that moves down the list');
  await hold(s, sel1);
  ok(await sheetOpen(page) && await sheetTitle(page) === r1.name && (await calls(page, 'haptic')).join() === 'haptic:hold', 'held for half a second, the spend opens its quick sheet, with a tick under the finger', [await sheetTitle(page), await calls(page, 'haptic')]);
  // the finger comes up over the sheet: that is not a tap on what is now under it
  await lift(page, sel1); await page.evaluate(sel => { const e = document.querySelector(sel); e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }, sel1); await tick(100);
  ok(await sheetOpen(page) && await sheetTitle(page) === r1.name, 'lifting the finger leaves the sheet open and presses nothing');
  const chips = await page.$$eval('#qk-chips .chip', e => e.map(x => [x.dataset.cat, x.getAttribute('aria-pressed')]));
  ok(chips.length >= 8 && chips.filter(c => c[1] === 'true').length === 1 && chips.find(c => c[1] === 'true')[0] === before.c && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Log it again today|Track a refund|Edit|Delete',
    'it shows the categories with the spend’s own marked, and Log it again today, Track a refund, Edit and Delete', [chips.filter(c => c[1] === 'true'), before.c]);
  ok(new RegExp(String(before.a).replace('.', '\\.')).test((await txt(page, '#qk-what')).replace(/,/g, '')) && await overflow(page) <= 0, 'and the amount and the day, so it is clear which spend it is', await txt(page, '#qk-what'));
  // a category in one tap
  const to = chips.find(c => c[1] !== 'true' && c[0] !== 'other')[0];
  const coreBefore = (await saved(page)).core;
  await tick(400); await page.click('#qk-chips .chip[data-cat="' + to + '"]'); await tick(300);
  ok(!(await sheetOpen(page)) && /^Category changed\.\s*Undo$/.test(await toastText(page)) && (await item(page, r1.id)).c === to && (await calls(page, 'haptic')).pop() === 'haptic:done', 'a tap on another category moves the spend there and says so', [await toastText(page), (await item(page, r1.id)).c]);
  const learned = JSON.stringify((await saved(page)).core) !== JSON.stringify(coreBefore);
  await page.click('#toast button'); await tick(300);
  const coreAfter = (await saved(page)).core; delete coreAfter.updatedAt; delete coreBefore.updatedAt;
  ok(learned && (await item(page, r1.id)).c === before.c && JSON.stringify(coreAfter.learn) === JSON.stringify(coreBefore.learn) && JSON.stringify(coreAfter.words || null) === JSON.stringify(coreBefore.words || null), 'what the app learnt from the change is kept, and Undo puts the spend and that back', [(await item(page, r1.id)).c, before.c]);
  ok(await page.$('#lg-tip') === null && (await saved(page)).core.x.hold === 1, 'once a spend has been held, the line about it goes');
  // the same category again closes the sheet and changes nothing
  await hold(s, sel1); await lift(page, sel1); await tick(400); await page.click('#qk-chips .chip[aria-pressed=true]'); await tick(300);
  ok(!(await sheetOpen(page)) && await toastText(page) === '' && (await item(page, r1.id)).c === before.c, 'a tap on the category it already has just closes the sheet');
  // again today
  const countBefore = (await saved(page)).months['2026-12'].items.length;
  await hold(s, sel1); await lift(page, sel1); await tick(400); await page.click('#sheet [data-sact=again]'); await tick(300);
  const after = (await saved(page)).months['2026-12'].items, made = after[after.length - 1];
  ok(after.length === countBefore + 1 && made.d === '2026-12-10' && made.a === before.a && made.n === before.n && made.c === before.c && made.id !== before.id && /^Logged .+ for .+\.( .+)?\s*Undo$/.test(await toastText(page)), 'Log it again today adds the same spend with today’s date', [made, await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  ok((await saved(page)).months['2026-12'].items.length === countBefore, 'and Undo takes it out again');
  // edit
  await hold(s, sel1); await lift(page, sel1); await tick(400); await page.click('#sheet [data-sact=open]'); await tick(400);
  ok(await sheetOpen(page) && await page.$eval('#e-amt', e => +e.value) === before.a && await page.$eval('#e-note', e => e.value) === before.n, 'Edit opens the full form for that spend');
  await page.click('.sheet-head .x'); await tick(300);
  // delete
  await hold(s, sel1); await lift(page, sel1); await tick(400); await page.click('#sheet [data-sact=del]'); await tick(300);
  ok(await item(page, r1.id) === null && /^Deleted .+\.\s*Undo$/.test(await toastText(page)) && await page.$(sel1) === null, 'Delete removes it and offers Undo', await toastText(page));
  await page.click('#toast button'); await tick(300);
  const back = (await saved(page)).months[before.d.slice(0, 7)].items.filter(i => i.n === before.n && i.a === before.a && i.d === before.d && i.c === before.c);
  ok(back.length === 1 && await page.$(ROW + '[data-id="' + back[0].id + '"]') !== null, 'and Undo brings it back', back.length);
  const sel2 = ROW + '[data-id="' + (back[0] || {}).id + '"]';
  // money that only moved has its own sheet
  await hold(s, ROW + '[data-id=out1]'); await lift(page, ROW + '[data-id=out1]'); await tick(300);
  ok(await sheetOpen(page) && await page.$('#qk-chips') === null && await page.$('#e-amt') !== null, 'holding a transfer opens its usual form, since it has no category to change', await sheetTitle(page));
  await page.click('.sheet-head .x'); await tick(300);
  // a tap is still a tap
  await page.click(sel2); await tick(400);
  ok(await sheetOpen(page) && await page.$('#e-amt') !== null && await page.$('#qk-chips') === null, 'a plain tap on a spend still opens the full form');
  await page.click('.sheet-head .x'); await tick(300);
  // on Home too
  await page.click('a[data-tab=home]'); await tick(350);
  const h1 = await plainRow(page);
  if (h1.id) { const hs = ROW + '[data-id="' + h1.id + '"]'; await hold(s, hs); await lift(page, hs);
    ok(await sheetOpen(page) && await page.$('#qk-chips') !== null, 'the spends listed on Home can be held as well'); await page.click('.sheet-head .x'); await tick(300); }
  else ok(false, 'Home lists a spend to hold');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // the line in the log can be put away without holding anything
  s = await open(browser, { data: DATA(d => { d.core.x.hold = 0; }) }); ({ page, tick } = s);
  await toLog(s); await page.click('#lg-tip [data-act=tipok]'); await tick(200);
  ok(await page.$('#lg-tip') === null && (await saved(page)).core.x.hold === 1, 'OK on that line puts it away for good');
  await s.ctx.close();
  for (const lang of ['ml', 'ta']) {
    const data = JSON.parse(DATA(d => { d.core.lang = lang; d.core.x.hold = 0; })), names = []; (function walk(v) { if (typeof v === 'string') { if (v.length >= 3 && /[A-Za-z]/.test(v) && !/^[a-z0-9_-]+$/.test(v)) names.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(data); names.sort((a, b) => b.length - a.length);
    s = await open(browser, { width: 320, data: JSON.stringify(data) }); ({ page, tick } = s);
    await toLog(s);
    const tip = await txt(page, '#lg-tip'), r = await plainRow(page), sel = ROW + '[data-id="' + r.id + '"]';
    await hold(s, sel); await lift(page, sel); await tick(400);
    const body = await txt(page, '#sheet-body');
    ok(!latin(tip, names).length && !latin(body, names).length && await overflow(page) <= 0 && await page.$eval('.sheet-panel', e => e.scrollWidth <= e.clientWidth), lang + ' on a narrow phone: the line and the quick sheet are in the language, and fit', latin(tip + ' ' + body, names));
    await page.click('#qk-chips .chip[aria-pressed=false]'); await tick(300);
    ok(!latin(await toastText(page), names).length && !s.errs.length, lang + ': so is what it says afterwards', await toastText(page));
    await s.ctx.close();
  }

  console.log('C. Pull down to check messages');
  const fresh = { k: 'pull1', ts: NOW - 60000, from: 'AX-HDFCBK-S', type: 'spend', a: 230, ik: 'card', id: '7731', mode: 'card', who: 'Saravana Stores', body: 'Spent Rs.230 On HDFC Bank Card 7731 At SARAVANA STORES On 2026-12-10:14:29:00.' };
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const pull = sel => ({ el: sel, o: { show: false } });
  const shown = () => page.$eval('#pull', e => e.hidden ? '' : e.textContent.trim() + (e.classList.contains('ready') ? ' [ready]' : ''));
  await touch(page, '.daily', [['touchstart', 0, 0], ['touchmove', 0, 30], ['touchmove', 0, 70]], { show: false });
  ok(await shown() === 'Pull to check messages' && !(await calls(page, 'haptic')).length, 'pulled a little from the top of Home, it says what a longer pull does', await shown());
  await touch(page, '.daily', [['touchend', 0, 70]], { show: false }); await tick(200);
  ok(await shown() === '' && await toastText(page) === '', 'let go early, nothing is checked');
  await touch(page, '.daily', [['touchstart', 0, 0], ['touchmove', 0, 40], ['touchmove', 0, 100], ['touchmove', 0, 150], ['touchmove', 0, 170]], { show: false });
  ok(await shown() === 'Release to check messages [ready]' && (await calls(page, 'haptic')).join() === 'haptic:tick', 'pulled far enough, it says to release, with one tick', [await shown(), await calls(page, 'haptic')]);
  await touch(page, '.daily', [['touchend', 0, 170]], { show: false }); await tick(100);
  ok(await shown() === '' && await toastText(page) === 'Nothing new in your messages.', 'released, the messages are read: nothing new', await toastText(page));
  // with a payment waiting
  await page.evaluate(m => { window.__st.inbox = { normal: [m], debug: [m], bank: [] }; window.__persist(); }, fresh);
  await tick(4000);
  await touch(page, '.daily', [['touchstart', 0, 0], ['touchmove', 0, 60], ['touchmove', 0, 160], ['touchend', 0, 160]], { show: false }); await tick(100);
  const got = (await saved(page)).months['2026-12'].items.filter(i => i.a === 230 && /saravana/i.test((i.w || '') + ' ' + (i.n || '')));
  ok(got.length === 1 && await toastText(page) !== '' && await toastText(page) !== 'Nothing new in your messages.', 'with a new bank message waiting, the payment is logged and said', [got.length, await toastText(page)]);
  // what is not a pull
  await tick(5000);
  const quiet = async (label, f) => { await page.evaluate(() => { window.__nv.calls.length = 0; document.getElementById('toast').hidden = true; }); await f(); await tick(200); ok(await shown() === '' && await toastText(page) === '' && !(await calls(page, 'haptic')).length, label, [await shown(), await toastText(page)]); };
  await quiet('a swipe sideways is not a pull', async () => { await touch(page, '.streak', [['touchstart', 0, 0], ['touchmove', 30, 8], ['touchmove', 60, 20], ['touchend', 60, 20]], { show: false }); });
  await quiet('nor is a drag from further down the page, once it has been scrolled', async () => { await page.evaluate(() => window.scrollTo(0, 300)); await touch(page, ROW, [['touchstart', 0, 0], ['touchmove', 0, 80], ['touchmove', 0, 170], ['touchend', 0, 170]], { show: false }); await page.evaluate(() => window.scrollTo(0, 0)); });
  await page.click('[data-nav=ask]'); await tick(500);
  await quiet('nor a drag while a sheet is open', async () => { await touch(page, '#sheet-body', [['touchstart', 0, 0], ['touchmove', 0, 80], ['touchmove', 0, 170], ['touchend', 0, 170]], { show: false }); });
  await page.click('.sheet-head .x'); await tick(300);
  await page.click('a[data-tab=bills]'); await tick(350);
  await quiet('nor a drag on Bills, Money or Tools', async () => { await touch(page, '#view', [['touchstart', 0, 0], ['touchmove', 0, 80], ['touchmove', 0, 170], ['touchend', 0, 170]], { show: false, x: 180 }); });
  await toLog(s);
  await touch(page, '#view h3.day', [['touchstart', 0, 0], ['touchmove', 0, 60], ['touchmove', 0, 170]], { show: false });
  ok(await shown() === 'Release to check messages [ready]', 'the Spends log can be pulled as Home can', await shown());
  await touch(page, '#view h3.day', [['touchend', 0, 170]], { show: false }); await tick(100);
  ok(await toastText(page) === 'Nothing new in your messages.', 'and checks', await toastText(page));
  await page.click('[data-act=seg][data-seg=month]'); await tick(350);
  await quiet('the Month view is not pulled', async () => { await touch(page, '.month-nav h1', [['touchstart', 0, 0], ['touchmove', 0, 80], ['touchmove', 0, 170], ['touchend', 0, 170]], { show: false }); });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // nothing to read: bank SMS and app alerts are both off
  s = await open(browser, { data: DATA(d => { d.core.auto = { on: 0, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  await touch(page, '.daily', [['touchstart', 0, 0], ['touchmove', 0, 60], ['touchmove', 0, 170]], { show: false });
  ok(await page.$eval('#pull', e => e.hidden), 'with bank SMS and app alerts both off, there is nothing to pull for');
  await touch(page, '.daily', [['touchend', 0, 170]], { show: false });
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.lang = lang; }) }); ({ page, tick } = s);
    await touch(page, '.daily', [['touchstart', 0, 0], ['touchmove', 0, 60]], { show: false }); const a = await txt(page, '#pull-say');
    await touch(page, '.daily', [['touchmove', 0, 170]], { show: false }); const b = await txt(page, '#pull-say');
    await touch(page, '.daily', [['touchend', 0, 170]], { show: false }); await tick(100);
    ok(a && b && a !== b && !latin(a + ' ' + b + ' ' + await toastText(page)).length && await page.$eval('#pull', e => e.hidden) && !s.errs.length, lang + ': what the pull says is in the language', [a, b, await toastText(page)]);
    await s.ctx.close();
  }

  console.log('D. Swipe a month’s name or its calendar');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('a[data-tab=spends]'); await tick(350); await page.click('[data-act=seg][data-seg=month]'); await tick(350);
  const month = () => txt(page, '.month-nav h1'), tabNow = () => page.$eval('#view', e => e.dataset.page);
  ok(await month() === 'December 2026', 'the Month view opens on this month', await month());
  await swipe(page, '.month-nav h1', 90, 4, { show: false }); await tick(300);
  ok(await month() === 'November 2026' && await tabNow() === 'spends' && (await calls(page, 'haptic')).join() === 'haptic:tick', 'a swipe to the right on the month’s name goes to the month before, and the tab stays', [await month(), await tabNow()]);
  await swipe(page, '.month-nav h1', -90, -4, { show: false }); await tick(300);
  ok(await month() === 'December 2026', 'a swipe to the left comes back', await month());
  await swipe(page, '.month-nav h1', -90, 0, { show: false }); await tick(300);
  ok(await month() === 'December 2026' && await tabNow() === 'spends', 'there is no month after this one to go to, so a further swipe does nothing', [await month(), await tabNow()]);
  await swipe(page, '.month-nav h1', 30, 0, { show: false }); await tick(300);
  await swipe(page, '.month-nav h1', 60, 90, { show: false }); await tick(300);
  await swipe(page, '.month-nav h1', 90, 0, { show: false, x: 12 }); await tick(300);
  ok(await month() === 'December 2026', 'a short drag, a drag down the page and one from the screen’s edge do nothing', await month());
  // below the name the page still swipes between tabs
  await swipe(page, '#view h2', -130, 4, { show: false }); await tick(500);
  ok(await tabNow() === 'bills', 'further down the page a swipe still changes the tab', await tabNow());
  // the planner
  await page.click('a[data-tab=plan]'); await tick(350); await page.click('#view [data-act=planner]'); await tick(500);
  const plMon = () => txt(page, '#pl-mon');
  ok(await plMon() === 'December 2026', 'the planner opens on this month', await plMon());
  await swipe(page, '#pl-cal', -100, 6, {}); await tick(300);
  ok(await plMon() === 'January 2027' && await sheetOpen(page), 'a swipe to the left across its calendar goes to next month', await plMon());
  await swipe(page, '#pl-cal', 100, 0, {}); await tick(300);
  ok(await plMon() === 'December 2026', 'and to the right, back', await plMon());
  await swipe(page, '#pl-cal', 100, 0, {}); await tick(300);
  ok(await plMon() === 'December 2026' && await sheetOpen(page), 'the planner has no earlier month, and stays');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('E. The bills calendar looks two months ahead');
  const BILLS = d => { d.core.payday = 1; d.core.bills = [
    { id: 'r1', name: 'Rent', amount: 6000, day: 5, paid: { '2026-12': 1 } },
    { id: 'e1', name: 'Scooter EMI', amount: 3000, day: 12, emi: true, left: 2, paid: {} },
    { id: 'q1', name: 'Water bill', amount: 900, day: 20, every: 3, mon: 0, paid: {} },   // January, April, July and October
    { id: 'n1', name: 'Recharge', amount: 299, day: 28, paid: {} }]; d.core.goals = []; d.core.cards = (d.core.cards || []).filter(c => c.kind !== 'credit'); };
  s = await open(browser, { data: DATA(BILLS) }); ({ page, tick } = s);
  await page.click('a[data-tab=bills]'); await tick(350); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350);
  const calMon = () => txt(page, '#cal-mon'), names = () => page.$$eval('#cal-list .row-title', e => e.map(x => x.textContent.trim())), marks = () => page.$$eval('#cal-list .btn.small', e => e.length);
  const arrows = () => page.$$eval('#cal-nav .nav-b', e => e.map(x => x.disabled));
  ok(await calMon() === 'December 2026' && (await arrows()).join() === 'true,false' && (await names()).join('|') === 'Rent|Scooter EMI|Recharge' && await marks() === 2 && /This month, by date/.test(await txt(page, '#view')),
    'it opens on this month as before: what is due, with Mark paid on what is not paid', [await calMon(), await arrows(), await names(), await marks()]);
  await page.click('#cal-nav [data-act=calnext]'); await tick(300);
  ok(await calMon() === 'January 2027' && (await names()).join('|') === 'Rent|Scooter EMI|Water bill|Recharge' && await marks() === 0 && (await arrows()).join() === 'false,false',
    'the arrow goes to next month: the same bills, the one that comes every three months, and nothing to mark paid yet', [await calMon(), await names(), await marks()]);
  ok(/₹10,199 to pay/.test(await txt(page, '#cal-sum')) && /By date/.test(await txt(page, '#view')) && !/This month, by date/.test(await txt(page, '#view')), 'with what the month comes to', await txt(page, '#cal-sum'));
  await swipe(page, '#dcal', -100, 4, {}); await tick(300);
  ok(await calMon() === 'February 2027' && (await names()).join('|') === 'Rent|Recharge' && (await arrows()).join() === 'false,true' && await page.$eval('#view', e => e.dataset.page) === 'bills',
    'a swipe across the calendar goes one month further: the EMI with two payments left has ended', [await calMon(), await names(), await arrows()]);
  await swipe(page, '#dcal', -100, 0, {}); await tick(300);
  ok(await calMon() === 'February 2027', 'two months ahead is as far as it goes', await calMon());
  await page.click('#dcal button[data-d="2027-02-05"]'); await tick(300);
  ok((await names()).join('|') === 'Rent', 'a tap on a day there shows that day', await names());
  await swipe(page, '#cal-nav h2', 100, 0, { show: false }); await tick(300);
  await page.click('#cal-nav [data-act=calprev]'); await tick(300);
  ok(await calMon() === 'December 2026' && await marks() === 2, 'a swipe on the name and the other arrow come back to this month, where bills can be marked paid', [await calMon(), await marks()]);
  await page.click('#cal-nav [data-act=calnext]'); await tick(300); await page.click('a[data-tab=home]'); await tick(350); await page.click('a[data-tab=bills]'); await tick(350); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350);
  ok(await calMon() === 'December 2026', 'coming back to Bills, the calendar is on this month again', await calMon());
  ok(!s.errs.length && await overflow(page) <= 0, 'no page errors', s.errs);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { width: 320, data: DATA(d => { BILLS(d); d.core.lang = lang; }) }); ({ page, tick } = s);
    await page.click('a[data-tab=bills]'); await tick(350); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350); await page.click('#cal-nav [data-act=calnext]'); await tick(300);
    const t = (await txt(page, '#cal-nav')) + ' ' + await page.$$eval('#view h2, #cal-sum', e => e.map(x => x.textContent).join(' '));
    ok(!latin(t).length && await overflow(page) <= 0 && !s.errs.length, lang + ' on a narrow phone: next month’s calendar is in the language, and fits', latin(t));
    await s.ctx.close();
  }

  console.log('F. Two taps on the day’s note');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const hero = () => txt(page, '.hero-num'), shownAmt = await hero();
  await page.click('.daily .hero', { force: true }); await tick(600);
  ok(await hero() === shownAmt && await toastText(page) === '', 'one tap on the note does nothing');
  await page.click('.daily .hero', { force: true }); await tick(100); await page.click('.daily .hero', { force: true }); await tick(200);
  ok(await hero() !== shownAmt && !/\d/.test(await hero()) && /^Amounts are hidden\./.test(await toastText(page)) && await page.$eval('#bar-hide', e => e.getAttribute('aria-pressed')) === 'true' && (await calls(page, 'haptic')).join() === 'haptic:tick',
    'two quick taps hide every amount, as the eye does', [await hero(), await toastText(page)]);
  await page.click('.daily .hero', { force: true }); await tick(100); await page.click('.daily .hero', { force: true }); await tick(200);
  ok(await hero() === shownAmt && await toastText(page) === 'Amounts are showing.', 'two more show them again', await hero());
  await page.click('.daily .hero', { force: true }); await tick(500); await page.click('.daily .hero', { force: true }); await tick(200);
  ok(await hero() === shownAmt, 'two taps half a second apart are two single taps');
  await page.click('.daily [data-act=limit]'); await tick(400);
  ok(await sheetOpen(page), 'the Change limit link in the note still opens its sheet');
  await page.click('.sheet-head .x'); await tick(300);
  ok(await hero() === shownAmt && !s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
