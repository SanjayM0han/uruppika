// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.45: press and hold in more places. A "Log again" chip, the Log spend button and a category chip on Home; a bill and a
// day on the bills calendar; money that came in, an account and a wallet. A tap on the open tab, from the top, goes back to
// the tab's first view. The line about holding a spend shows on Home too. What's new keeps the versions from 1.30 on.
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
const noCalls = page => page.evaluate(() => { window.__nv.calls.length = 0; });
const saved = page => page.evaluate(() => { const f = window.__st.files, months = {}; for (const k in f) if (/^m-/.test(k)) months[k.slice(2, 9)] = JSON.parse(f[k]); return { core: JSON.parse(f['core.json']), months }; });
const dec = async page => (await saved(page)).months['2026-12'].items;
const latin = (t, names) => ((names || []).reduce((s, n) => s.split(n).join(' '), t).replace(/Uruppika|UPI|SMS|EMI|Android|Gmail|Drive|WhatsApp|Google|PDF|ATM|PIN|QR/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const namesOf = data => { const names = []; (function walk(v) { if (typeof v === 'string') { if (v.length >= 3 && /[A-Za-z]/.test(v) && !/^[a-z0-9_-]+$/.test(v)) names.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(data); return names.sort((a, b) => b.length - a.length); };
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen
const BILLS = [{ id: 'r1', name: 'Rent', amount: 6000, day: 5, paid: { '2026-12': 1 } }, { id: 'e1', name: 'Scooter EMI', amount: 3000, day: 12, emi: true, left: 2, paid: {} }, { id: 'n1', name: 'Recharge', amount: 299, day: 28, paid: {} }];
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.51'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 2 * 3600000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); d.core.bills = JSON.parse(JSON.stringify(BILLS)); if (f) f(d); return JSON.stringify(d); };
// One finger: each step is [kind, right, down] from the middle of the element.
const touch = (page, sel, steps, o) => page.evaluate(([sel, steps, o]) => {
  const target = document.querySelectorAll(sel)[o.i || 0]; if (!target) return false;
  if (o.show !== false) target.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = target.getBoundingClientRect(), x0 = r.left + Math.min(r.width / 2, 120), y0 = r.top + r.height / 2;
  for (const [type, dx, dy] of steps) { const up = type === 'touchend' || type === 'touchcancel', f = new Touch({ identifier: 7, target, clientX: x0 + dx, clientY: y0 + dy });
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: up ? [] : [f], changedTouches: [f] })); }
  return true; }, [sel, steps, o || {}]);
// A finger held for half a second and lifted, with the tap a browser would send as it comes up.
const held = async (s, sel, o) => { const hit = await touch(s.page, sel, [['touchstart', 0, 0]], o || {}); await s.tick(520); await touch(s.page, sel, [['touchend', 0, 0]], Object.assign({ show: false }, o || {}));
  await s.page.evaluate(([sel, i]) => { const e = document.querySelectorAll(sel)[i]; if (e) e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }, [sel, (o && o.i) || 0]); await s.tick(400); return hit; };
const close = async s => { for (let i = 0; i < 3 && await sheetOpen(s.page); i++) { await s.page.click('.sheet-head .x').catch(() => {}); await s.tick(350); } };
const chipNames = page => page.$$eval('#q-again [data-act=again]', e => e.map(x => x.textContent.trim()));

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. What’s new, and the version');
  const TITLES = 'Hold the Log spend button|Hold a Log again chip|Hold a category|Hold a bill, or a day|Hold money in, an account or a wallet|Small things';
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.44'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.51') > -1 && /New in 1\.51\s*What a purchase changes before you buy, receipts that match logged spends, and a cashback check\./.test(await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ')).join(' | '))), 'someone coming from 1.44 is told on Home', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.51' && (await page.$$eval('#wn-45 li .row-title', e => e.map(x => x.textContent))).join('|') === TITLES && await page.$('#wn-44') === null,
    'under what 1.46 brought, What’s new still lists the six things of 1.45, and does not repeat 1.44 to someone who has seen it', await page.$$eval('#wn-45 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.43'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$eval('#wn-44 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Press and hold a spend|Pull down to check messages|Swipe to change month|The bills calendar looks ahead|Double-tap to hide amounts' && await page.$('#wn-43') === null && (await page.$$('#wn-45 li')).length === 6,
    'someone coming from 1.43 also gets the five things of 1.44', await page.$$eval('#wn-44 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.20'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  const heads = await page.$$eval('.wn-h', e => e.map(x => x.textContent));
  ok(heads[0] === 'Also new in 1.50' && heads[1] === 'Also new in 1.49' && heads[heads.length - 1] === 'Also new in 1.30' && heads.length === 21 && await page.$('#wn-29') === null && await page.$('#wn-old') === null && !s.errs.length,
    'an install from long ago is shown the versions from 1.30 on, and nothing older', heads);
  await s.ctx.close();
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(300);
  ok((await callouts(page)).indexOf('New in 1.51') < 0 && /Uruppika 1\.51/.test(await txt(page, '#view')) && !s.errs.length, 'someone who has seen this version is not told again, and Settings names it', s.errs);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.43'; d.core.lang = lang; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.filter(x => /1\.51/.test(x.textContent)).map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-45'), wn44 = await txt(page, '#wn-44');
    ok(/1\.51/.test(note) && !latin(note).length && !latin(wn).length && !latin(wn44).length && wn.length > 200 && !s.errs.length, lang + ': the note on Home and What’s new are in the language', latin(note + ' ' + wn + ' ' + wn44));
    await s.ctx.close();
  }

  console.log('B. Hold a “Log again” chip');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const chips0 = await chipNames(page), n0 = (await dec(page)).length;
  ok(chips0.length >= 2 && /^Bus ₹18$/.test(chips0[0]), 'Home offers the spends made most often', chips0);
  await page.click('#q-again [data-act=again]'); await tick(300);
  ok((await dec(page)).length === n0 + 1 && /^Logged ₹18 for Bus\./.test(await toastText(page)), 'a tap on a chip still logs it at once', await toastText(page));
  await page.click('#toast button'); await tick(300);
  await noCalls(page);
  await held(s, '#q-again [data-act=again]');
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Bus' && await page.$eval('#ag-a', e => +e.value) === 18 && (await page.$$eval('#ag-days .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Today:true,Yesterday:false,Another day:null' && (await calls(page, 'haptic')).join() === 'haptic:hold',
    'held, the chip opens a sheet with its amount and the day, with a tick under the finger', [await sheetTitle(page), await page.$$eval('#ag-days .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))]);
  ok((await dec(page)).length === n0 && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Log it|Make it repeat by itself|Take it off this row' && await overflow(page) <= 0, 'nothing is logged by the hold itself, and the sheet offers the three things', await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim())));
  await page.fill('#ag-a', ''); await page.click('#sheet [data-sact=log]'); await tick(200);
  ok(await sheetOpen(page) && await txt(page, '#s-err') === 'Enter an amount above zero.' && (await dec(page)).length === n0, 'it does not log without an amount', await txt(page, '#s-err'));
  await page.fill('#ag-a', '25'); await page.click('#ag-days [data-v="1"]'); await tick(100); await page.click('#sheet [data-sact=log]'); await tick(300);
  let made = (await dec(page)).slice(-1)[0];
  ok(!(await sheetOpen(page)) && (await dec(page)).length === n0 + 1 && made.a === 25 && made.n === 'Bus' && made.d === '2026-12-09' && made.c === 'travel' && made.m === 'cash' && /^Logged ₹25 for Bus\.\s*Undo$/.test(await toastText(page)) && (await calls(page, 'haptic')).pop() === 'haptic:done',
    'another amount, for yesterday: logged as asked', [made, await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  ok((await dec(page)).length === n0, 'and Undo takes it out');
  await held(s, '#q-again [data-act=again]'); await page.fill('#ag-a', '30'); await page.click('#ag-days [data-sact=other]'); await tick(400);
  ok(await sheetTitle(page) === 'Add a spend' && await page.$eval('#e-amt', e => +e.value) === 30 && await page.$eval('#e-note', e => e.value) === 'Bus' && await page.$eval('#e-date', e => e.value) === '2026-12-09', 'Another day opens the full form with the name and the amount', [await sheetTitle(page), await page.$eval('#e-date', e => e.value)]);
  await close(s);
  await held(s, '#q-again [data-act=again]'); await page.click('#sheet [data-sact=rep]'); await tick(400);
  ok(await sheetTitle(page) === 'Add a repeating spend' && await page.$eval('#rp-n', e => e.value) === 'Bus' && await page.$eval('#rp-a', e => +e.value) === 18 && (await saved(page)).core.x.rep.length === 0, 'Make it repeat by itself opens the repeating spend with the name and the amount, and saves nothing yet', await sheetTitle(page));
  await close(s);
  await held(s, '#q-again [data-act=again]'); await page.click('#sheet [data-sact=off]'); await tick(300);
  ok((await chipNames(page)).indexOf('Bus ₹18') < 0 && /^Taken off the row\. It comes back when you log it again\.\s*Undo$/.test(await toastText(page)) && (await saved(page)).core.x.agx.length === 1, 'Take it off this row removes the chip, and says how it comes back', [await chipNames(page), await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  ok((await chipNames(page))[0] === 'Bus ₹18' && (await saved(page)).core.x.agx.length === 0, 'Undo puts it back');
  await held(s, '#q-again [data-act=again]'); await page.click('#sheet [data-sact=off]'); await tick(6000);
  ok((await chipNames(page)).indexOf('Bus ₹18') < 0, 'taken off again, it stays off');
  await s.ctx.close();
  // it is still off after the app is opened again, and comes back when the same spend is logged by hand
  s = await open(browser, { data: DATA(d => { d.core.x.agx = [{ k: 'bus|18|cash|', t: NOW - 1000 }]; }) }); ({ page, tick } = s);
  ok((await chipNames(page)).indexOf('Bus ₹18') < 0, 'a chip taken off stays off when the app is opened again', await chipNames(page));
  await tick(2000); await page.fill('#q-amt', '18'); await page.fill('#q-note', 'Bus'); await page.click('#q-pay [data-mode=cash]').catch(() => {}); await tick(100);
  const payCash = await page.evaluate(() => { const b = [...document.querySelectorAll('#q-pay button')].find(x => x.textContent.trim() === 'Cash'); if (b) b.click(); return !!b; }); await tick(100);
  await page.click('#q-go'); await tick(400);
  ok(payCash && (await chipNames(page)).indexOf('Bus ₹18') > -1, 'once that spend is logged again, its chip is back on the row', await chipNames(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // a spend that was paid from a wallet is taken from the wallet again
  s = await open(browser, { data: DATA(d => { const it = d.months['2026-12'].items; it.push({ id: 'w01', d: '2026-12-07', t: NOW - 3 * DAY, a: 40, c: 'food', n: 'Juice', m: 'wallet', k: 'w1' }, { id: 'w02', d: '2026-12-08', t: NOW - 2 * DAY, a: 40, c: 'food', n: 'Juice', m: 'wallet', k: 'w1' }, { id: 'w03', d: '2026-12-09', t: NOW - DAY, a: 40, c: 'food', n: 'Juice', m: 'wallet', k: 'w1' }, { id: 'w04', d: '2026-12-10', t: NOW - 3600000, a: 40, c: 'food', n: 'Juice', m: 'wallet', k: 'w1' }); }) }); ({ page, tick } = s);
  const ji = (await chipNames(page)).indexOf('Juice ₹40');
  await page.evaluate(i => document.querySelectorAll('#q-again [data-act=again]')[i].click(), ji); await tick(300);
  made = (await dec(page)).slice(-1)[0];
  ok(ji > -1 && made.n === 'Juice' && made.m === 'wallet' && made.k === 'w1', 'a chip for a spend paid from a wallet logs it from that wallet', made);
  await s.ctx.close();

  console.log('C. Hold the Log spend button');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const c0 = (await dec(page)).length;
  await page.fill('#q-amt', '75'); await page.fill('#q-note', 'auto to station'); await tick(100);
  await noCalls(page);
  await held(s, '#q-go');
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Add a spend' && await page.$eval('#e-amt', e => +e.value) === 75 && await page.$eval('#e-note', e => e.value) === 'Auto to station' && await page.$eval('#e-date', e => e.value) === '2026-12-09' && (await calls(page, 'haptic')).join() === 'haptic:hold',
    'held with an amount typed, it opens the full form with what was typed, set to yesterday', [await sheetTitle(page), await page.$eval('#e-date', e => e.value), await calls(page, 'haptic')]);
  ok((await dec(page)).length === c0, 'and nothing is logged by the hold or by the finger coming up');
  await close(s);
  ok(await page.$eval('#q-amt', e => e.value) === '75' && await page.$eval('#q-note', e => e.value) === 'auto to station' && (await dec(page)).length === c0, 'closed without saving, what was typed is still in the boxes on Home');
  await held(s, '#q-go'); await page.click('#sheet [data-sact=save]'); await tick(400);
  made = (await dec(page)).slice(-1)[0];
  ok(!(await sheetOpen(page)) && (await dec(page)).length === c0 + 1 && made.a === 75 && made.d === '2026-12-09' && made.n === 'Auto to station' && await page.$eval('#q-amt', e => e.value) === '' && await page.$eval('#q-note', e => e.value) === '',
    'saved, it is logged for yesterday and the boxes on Home are emptied', [made, await page.$eval('#q-amt', e => e.value)]);
  // a line typed in the note box alone is read as it would be for today
  await page.fill('#q-note', 'chai 20 cash'); await tick(200); await held(s, '#q-go');
  ok(await sheetOpen(page) && await page.$eval('#e-amt', e => +e.value) === 20 && /^chai$/i.test(await page.$eval('#e-note', e => e.value)) && await page.$eval('#e-date', e => e.value) === '2026-12-09', '“chai 20 cash” typed in the note box is read into the form', [await page.$eval('#e-amt', e => e.value), await page.$eval('#e-note', e => e.value)]);
  await close(s); await page.fill('#q-note', ''); await tick(100);
  // with the keyboard up, as it is right after typing
  await page.fill('#q-amt', '12'); await page.evaluate(() => document.body.classList.add('kb')); await held(s, '#q-go');
  ok(await sheetOpen(page) && await page.$eval('#e-amt', e => +e.value) === 12, 'it works with the keyboard still up');
  await close(s); await page.evaluate(() => document.body.classList.remove('kb')); await page.fill('#q-amt', ''); await tick(100);
  await held(s, '#q-go');
  ok(await sheetOpen(page) && await page.$eval('#e-amt', e => e.value) === '' && await page.$eval('#e-date', e => e.value) === '2026-12-09', 'with nothing typed, it opens the empty form for another day');
  await close(s);
  // a tap is a tap
  await page.fill('#q-amt', '9'); await page.click('#q-go'); await tick(300);
  ok(/^Logged ₹9\./.test(await toastText(page)) && (await dec(page)).slice(-1)[0].d === '2026-12-10', 'a plain tap on Log spend still logs for today', await toastText(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. Hold a category');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const pressed0 = await page.$$eval('#q-chips .chip[aria-pressed=true]', e => e.map(x => x.dataset.cat));
  await held(s, '#q-chips .chip[data-cat=food]');
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Food, December 2026' && /^10 spends, ₹879 in all\.$/.test(await txt(page, '#sheet-body .lede')) && await txt(page, '#cm-cap') === '₹3,121 left of its ₹4,000 limit for the month.',
    'held, a category shows its month so far and what is left of its limit', [await sheetTitle(page), await txt(page, '#sheet-body .lede'), await page.$('#cm-cap') && await txt(page, '#cm-cap')]);
  ok((await page.$$('#cm-list li')).length === 10 && await overflow(page) <= 0, 'with each spend under it');
  await close(s);
  ok((await page.$$eval('#q-chips .chip[aria-pressed=true]', e => e.map(x => x.dataset.cat))).join() === pressed0.join(), 'and the hold does not pick the category for the next spend');
  await held(s, '#q-chips .chip[data-cat=fun]');
  ok(await sheetOpen(page) && await page.$('#cm-cap') === null && !/limit/.test(await txt(page, '#sheet-body')), 'a category with no limit of its own says nothing about one', await txt(page, '#sheet-body .lede'));
  await close(s);
  await held(s, '#q-chips .chip.add');
  ok(!(await sheetOpen(page)) || await sheetTitle(page) !== 'Food, December 2026', 'the + New chip is not a category to hold');
  await close(s);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.caps.travel = 100; d.months['2026-12'].items = d.months['2026-12'].items.filter(i => i.c !== 'fun'); }) }); ({ page, tick } = s);
  await held(s, '#q-chips .chip[data-cat=travel]');
  ok(/over its ₹100 limit for the month\.$/.test(await txt(page, '#cm-cap')), 'past its limit, it says by how much', await txt(page, '#cm-cap'));
  await close(s);
  await held(s, '#q-chips .chip[data-cat=fun]');
  ok(await txt(page, '#sheet-body .lede') === 'Nothing spent on it this month.' && !/Each spend/.test(await txt(page, '#sheet-body')) && !s.errs.length, 'a category with nothing in it this month says so', await txt(page, '#sheet-body .lede'));
  await s.ctx.close();

  console.log('E. Hold a bill, or a day on the bills calendar');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('a[data-tab=bills]'); await tick(350);
  const billSel = name => page.evaluate(n => [...document.querySelectorAll('#view [data-act=editbill]')].findIndex(b => b.querySelector('.row-title').textContent.trim() === n), name);
  let bi = await billSel('Recharge');
  await noCalls(page);
  await held(s, '#view [data-act=editbill]', { i: bi });
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Recharge' && await txt(page, '#bq-what') === '₹299Due in 18 days, 28 Dec' && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Mark paid|Edit|Delete' && (await calls(page, 'haptic')).join() === 'haptic:hold',
    'held, a bill that is due offers Mark paid, Edit and Delete', [await sheetTitle(page), await txt(page, '#bq-what'), await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))]);
  await page.click('#sheet [data-sact=paid]'); await tick(300);
  ok(!(await sheetOpen(page)) && (await saved(page)).core.bills.find(b => b.id === 'n1').paid['2026-12'] === 1 && /^Recharge marked paid\.\s*Undo$/.test(await toastText(page)), 'Mark paid marks it paid for this month', await toastText(page));
  await page.click('#toast button'); await tick(300);
  ok(!(await saved(page)).core.bills.find(b => b.id === 'n1').paid['2026-12'], 'and Undo takes that back');
  bi = await billSel('Recharge'); await held(s, '#view [data-act=editbill]', { i: bi }); await page.click('#sheet [data-sact=open]'); await tick(400);
  ok(await sheetTitle(page) === 'Edit bill' && await page.$eval('#b-name', e => e.value) === 'Recharge', 'Edit opens the bill’s full form', await sheetTitle(page));
  await close(s);
  bi = await billSel('Recharge'); await held(s, '#view [data-act=editbill]', { i: bi }); await page.click('#sheet [data-sact=del]'); await tick(300);
  ok((await saved(page)).core.bills.map(b => b.id).join() === 'r1,e1' && /^Deleted Recharge\.\s*Undo$/.test(await toastText(page)), 'Delete removes it and offers Undo', await toastText(page));
  await page.click('#toast button'); await tick(300);
  ok((await saved(page)).core.bills.map(b => b.id).join() === 'r1,e1,n1', 'which puts it back where it was');
  bi = await billSel('Rent'); await held(s, '#view [data-act=editbill]', { i: bi });
  ok(await sheetTitle(page) === 'Rent' && /^₹6,000Paid\. Next on 5 Jan$/.test(await txt(page, '#bq-what')) && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Edit|Delete', 'a bill already paid has no Mark paid', [await txt(page, '#bq-what'), await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))]);
  await close(s);
  bi = await billSel('Scooter EMI'); await held(s, '#view [data-act=editbill]', { i: bi }); await page.click('#sheet [data-sact=paid]'); await tick(300);
  const emi = (await saved(page)).core.bills.find(b => b.id === 'e1');
  ok(emi.paid['2026-12'] === 1 && emi.left === 1, 'an EMI marked paid from the sheet has one payment fewer left', emi);
  // a tap is a tap
  bi = await billSel('Rent'); await page.evaluate(i => document.querySelectorAll('#view [data-act=editbill]')[i].click(), bi); await tick(400);
  ok(await sheetTitle(page) === 'Edit bill', 'a plain tap on a bill still opens its form');
  await close(s);
  // the calendar
  await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350);
  await held(s, '#dcal span[data-d="2026-12-15"]');
  ok(await sheetTitle(page) === 'Add a bill' && await page.$eval('#b-day', e => e.value) === '15' && !(await page.$eval('#b-paid', e => e.checked)), 'a day held on the bills calendar opens Add a bill with that day', [await sheetTitle(page), await page.$eval('#b-day', e => e.value)]);
  await page.fill('#b-name', 'Milk'); await page.fill('#b-amt', '900'); await page.click('#sheet [data-sact=save]'); await tick(400);
  const milk = (await saved(page)).core.bills.find(b => b.name === 'Milk');
  ok(milk && milk.day === 15 && milk.amount === 900 && await page.$('#dcal button[data-d="2026-12-15"]') !== null, 'saved, the bill shows on that day', milk);
  await held(s, '#dcal span[data-d="2026-12-04"]');
  ok(await page.$eval('#b-day', e => e.value) === '4' && await page.$eval('#b-paid', e => e.checked), 'a day that has passed this month ticks “already paid”, as typing the day does');
  await close(s);
  await held(s, '#dcal button[data-d="2026-12-28"]');
  ok(await sheetTitle(page) === 'Add a bill' && await page.$eval('#b-day', e => e.value) === '28', 'a day that already has a bill can be held for another');
  await close(s);
  await page.click('#dcal button[data-d="2026-12-28"]'); await tick(300);
  ok(!(await sheetOpen(page)) && (await page.$$eval('#cal-list .row-title', e => e.map(x => x.textContent.trim()))).join('|') === 'Recharge', 'and a tap on it still shows that day', await page.$$eval('#cal-list .row-title', e => e.map(x => x.textContent.trim())));
  await page.click('#cal-nav [data-act=calnext]'); await tick(300); await held(s, '#dcal span[data-d="2027-01-07"]');
  ok(await sheetTitle(page) === 'Add a bill' && await page.$eval('#b-day', e => e.value) === '7', 'in next month’s calendar too');
  await close(s);
  ok(!s.errs.length && await overflow(page) <= 0, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. Hold money that came in, an account, a wallet');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('a[data-tab=spends]'); await tick(350); await page.click('[data-act=seg][data-seg=log]'); await tick(350);
  const inSel = '#view button.row[data-act=incitem][data-id=n2]';
  await held(s, inSel);
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Freelance work' && await txt(page, '#iq-what') === '+₹3,500Sun 6 Dec' && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'This is my salary|Edit|Not income',
    'held, money that came in offers salary or not, Edit and Not income', [await sheetTitle(page), await txt(page, '#iq-what'), await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))]);
  await page.click('#sheet [data-sact=sal]'); await tick(300);
  let sv = await saved(page);
  ok(sv.core.inc.find(x => x.id === 'n2').s === 1 && sv.core.sal && sv.core.sal.a === 3500 && /^Marked as your salary\.\s*Undo$/.test(await toastText(page)), 'This is my salary marks it, and it becomes the latest salary', [sv.core.sal, await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  sv = await saved(page);
  ok(sv.core.inc.find(x => x.id === 'n2').s === 0 && (!sv.core.sal || sv.core.sal.a !== 3500), 'and Undo takes that back', sv.core.sal);
  await held(s, '#view button.row[data-act=incitem][data-id=n1]');
  ok((await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim())))[0] === 'This is not my salary', 'the salary itself offers the other way round');
  await close(s);
  await held(s, inSel); await page.click('#sheet [data-sact=open]'); await tick(400);
  ok(await page.$('#ii-n') !== null && await page.$eval('#ii-n', e => e.value) === 'Freelance work', 'Edit opens its usual form');
  await close(s);
  await held(s, inSel); await page.click('#sheet [data-sact=del]'); await tick(300);
  ok(!(await saved(page)).core.inc.some(x => x.id === 'n2') && /^Taken out of your income\.\s*Undo$/.test(await toastText(page)), 'Not income takes it out', await toastText(page));
  await page.click('#toast button'); await tick(300);
  ok((await saved(page)).core.inc.some(x => x.id === 'n2'), 'and Undo puts it back');
  // Money
  await page.click('a[data-tab=cards]'); await tick(350);
  await noCalls(page);
  await held(s, '#view button.row[data-act=acct][data-id="4821"]');
  ok(await sheetOpen(page) && await sheetTitle(page) === 'Salary account' && /^₹21,640, as a bank SMS stated on /.test(await txt(page, '#bq-say')) && await page.$eval('#bq-bal', e => +e.value) === 21640 && (await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Save|Edit',
    'held, an account shows what it holds, with the figure ready to be put right', [await sheetTitle(page), await txt(page, '#bq-say')]);
  await page.fill('#bq-bal', ''); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(await sheetOpen(page) && await txt(page, '#s-err') === 'Enter the balance as a number.', 'it wants a number', await txt(page, '#s-err'));
  await page.fill('#bq-bal', '20000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  sv = await saved(page);
  ok(!(await sheetOpen(page)) && sv.core.accts['4821'].b === 20000 && sv.core.accts['4821'].h === 1 && /^Salary account is now ₹20,000\.\s*Undo$/.test(await toastText(page)) && (await calls(page, 'haptic')).pop() === 'haptic:done', 'Save sets the balance and says so', [sv.core.accts['4821'], await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  sv = await saved(page);
  ok(sv.core.accts['4821'].b === 21640 && !sv.core.accts['4821'].h, 'and Undo puts back what the bank’s message said', sv.core.accts['4821']);
  await held(s, '#view button.row[data-act=acct][data-id="4821"]'); await page.click('#sheet [data-sact=open]'); await tick(400);
  ok(await page.$('#ac-name') !== null && await page.$eval('#ac-name', e => e.value) === 'Salary account', 'Edit opens the account’s full form');
  await close(s);
  await held(s, '#view button.row[data-act=wallet][data-id=w1]');
  const wNow = await page.$eval('#bq-bal', e => +e.value);
  ok(await sheetTitle(page) === 'UPI Lite' && wNow >= 0 && wNow <= 640 && await page.$('#bq-say') === null, 'held, a wallet shows what it holds now', [await sheetTitle(page), wNow]);
  await page.fill('#bq-bal', '1000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  sv = await saved(page);
  ok(sv.core.wallets[0].b === 1000 && /^UPI Lite is now ₹1,000\.\s*Undo$/.test(await toastText(page)) && /₹1,000/.test(await txt(page, '#view button.row[data-act=wallet][data-id=w1]')), 'Save sets it, and the row shows it', [sv.core.wallets[0], await toastText(page)]);
  await page.click('#toast button'); await tick(300);
  ok((await saved(page)).core.wallets[0].b === 640, 'and Undo puts back the old figure');
  await held(s, '#view button.row[data-act=cash]');
  ok(await sheetTitle(page) === 'Cash in hand' && await page.$('#ch-amt') !== null, 'cash in hand, held, opens its one box as a tap does');
  await close(s);
  await page.click('#view button.row[data-act=acct][data-id="4821"]'); await tick(400);
  ok(await page.$('#ac-name') !== null, 'a plain tap on an account still opens its full form');
  await close(s);
  ok(!s.errs.length && await overflow(page) <= 0, 'no page errors', s.errs);
  await s.ctx.close();
  // an account whose bank's app is known can be opened from the sheet
  s = await open(browser, { data: DATA(d => { d.core.accts['4821'].ap = 'com.sbi.lotusintouch'; }) }); ({ page, tick } = s);
  await page.click('a[data-tab=cards]'); await tick(350); await held(s, '#view button.row[data-act=acct][data-id="4821"]');
  const hasApp = await page.$('#sheet [data-sact=app]') !== null;
  if (hasApp) { await page.click('#sheet [data-sact=app]'); await tick(200); }
  ok(hasApp && (await calls(page, 'openApp')).join() === 'openApp:com.sbi.lotusintouch' && await toastText(page) === '', 'where the bank’s app is known, the sheet can open it', [hasApp, await calls(page, 'openApp'), await toastText(page)]);
  await s.ctx.close();

  console.log('G. A tap on the tab that is open');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const seg = sel => page.$eval(sel, e => e.getAttribute('aria-pressed'));
  await page.click('a[data-tab=spends]'); await tick(350); await page.click('[data-act=seg][data-seg=month]'); await tick(350);
  await page.evaluate(() => window.scrollTo(0, 400)); await noCalls(page);
  await page.click('a[data-tab=spends]'); await tick(300);
  ok(await page.evaluate(() => window.scrollY) === 0 && await seg('[data-act=seg][data-seg=month]') === 'true' && (await calls(page, 'haptic')).join() === 'haptic:tick', 'from further down, it goes to the top of the same view, with a tick', [await page.evaluate(() => window.scrollY), await calls(page, 'haptic')]);
  await page.waitForTimeout(450);   // real time: the page tells a double tap by the taps' own time stamps
  await page.click('a[data-tab=spends]'); await tick(300);
  ok(await seg('[data-act=seg][data-seg=log]') === 'true' && (await calls(page, 'haptic')).join() === 'haptic:tick,haptic:tick', 'from the top, it goes back to the Log, the view Spends opens with');
  await page.click('a[data-tab=spends]'); await tick(300);
  ok(await seg('[data-act=seg][data-seg=log]') === 'true' && (await calls(page, 'haptic')).length === 2, 'and there, another tap does nothing');
  await page.click('a[data-tab=bills]'); await tick(350); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350); await page.click('#cal-nav [data-act=calnext]'); await tick(300);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.click('a[data-tab=bills]'); await tick(300);
  ok(await seg('[data-act=bseg][data-bseg=list]') === 'true', 'on Bills it goes from the calendar back to the list');
  await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350);
  ok(await txt(page, '#cal-mon') === 'December 2026', 'and the calendar is on this month when it is opened again');
  await page.click('a[data-tab=cards]'); await tick(350); await page.click('[data-act=mseg][data-mseg=cards]'); await tick(350); await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('a[data-tab=cards]'); await tick(300);
  ok(await seg('[data-act=mseg][data-mseg=all]') === 'true', 'on Money it goes back to the first view');
  await page.click('a[data-tab=home]'); await tick(350); await noCalls(page); await page.click('a[data-tab=home]'); await tick(300);
  ok(!(await calls(page, 'haptic')).length && !s.errs.length, 'on Home at the top there is nowhere to go, and nothing happens', s.errs);
  await s.ctx.close();

  console.log('H. The line about holding a spend, on Home');
  s = await open(browser, { data: DATA(d => { d.core.x.hold = 0; }) }); ({ page, tick } = s);
  ok(/^Press and hold a spend for quick changes\.\s*OK$/.test(await txt(page, '#td-tip')) && await page.evaluate(() => { const t = document.getElementById('td-tip'), h = [...document.querySelectorAll('#view h2')].find(x => x.textContent === 'Today’s spends'); return !!h && h.closest('.h2row').nextElementSibling === t; }),
    'until a spend has been held, Home says so above today’s spends', await page.$('#td-tip') && await txt(page, '#td-tip'));
  await page.click('#td-tip [data-act=tipok]'); await tick(200);
  ok(await page.$('#td-tip') === null && (await saved(page)).core.x.hold === 1, 'OK puts it away for good');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.x.hold = 0; d.months['2026-12'].items = d.months['2026-12'].items.filter(i => i.d !== '2026-12-10'); }) }); ({ page, tick } = s);
  ok(await page.$('#td-tip') === null && /Nothing logged yet\./.test(await txt(page, '#view')), 'with nothing logged today there is no spend to hold, and no line');
  await s.ctx.close();

  console.log('I. In other languages, on a narrow phone');
  for (const lang of ['ml', 'hi', 'ta']) {
    const data = JSON.parse(DATA(d => { d.core.lang = lang; })), names = namesOf(data);
    s = await open(browser, { width: 320, data: JSON.stringify(data) }); ({ page, tick } = s);
    const bad = [], fits = async () => await overflow(page) <= 0 && await page.$eval('.sheet-panel', e => e.scrollWidth <= e.clientWidth);
    const look = async what => { const t = (await sheetTitle(page)) + ' ' + await txt(page, '#sheet-body'); const l = latin(t, names); if (l.length || !(await fits())) bad.push(what + ': ' + (l.length ? l.join(' ') : 'does not fit')); };
    await held(s, '#q-again [data-act=again]'); await look('Log again'); await page.click('#sheet [data-sact=off]'); await tick(300);
    if (latin(await toastText(page), names).length) bad.push('taken off: ' + await toastText(page)); await tick(6000);
    await held(s, '#q-chips .chip[data-cat=food]'); await look('category'); await close(s);
    await page.click('a[data-tab=spends]'); await tick(350); await page.click('[data-act=seg][data-seg=log]'); await tick(350);
    await held(s, '#view button.row[data-act=incitem][data-id=n2]'); await look('money in'); await close(s);
    await page.click('a[data-tab=bills]'); await tick(350);
    await held(s, '#view [data-act=editbill]'); await look('bill'); await close(s);
    await page.click('a[data-tab=cards]'); await tick(350);
    await held(s, '#view button.row[data-act=acct][data-id="4821"]'); await look('account'); await page.fill('#bq-bal', '20000'); await page.click('#sheet [data-sact=save]'); await tick(300);
    if (latin(await toastText(page), names).length) bad.push('balance set: ' + await toastText(page)); await tick(6000);
    await held(s, '#view button.row[data-act=wallet][data-id=w1]'); await look('wallet'); await close(s);
    ok(!bad.length && !s.errs.length, lang + ': every new sheet and what it says afterwards is in the language, and fits', bad.concat(s.errs));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
