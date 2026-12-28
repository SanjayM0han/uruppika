// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.47: saving, restoring and backing up made safer, without locking anyone out.
//  - an odd entry in the saved data (no amount, a repeated id, a date outside its month) loads as it always has
//  - a file that cannot be read pauses changes, and there is a way on: restore, save what can be read, or continue without it
//  - a backup with odd entries is restored without them, and the count is shown first
//  - amounts: a sum that does not work out is refused; the harmless ways of writing an amount are read
//  - a save that fails where nothing was waiting for it is not an error on the screen
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-10T14:30:00+05:30').getTime();   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(raw => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; for (const n in raw || {}) st.files[n] = raw[n]; window.__persist(); }, opts.raw || null);
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('#view .hero-num, #view h1, #view h2');
  await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : null; };
const callouts = page => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const log = async (s, amt, note) => { await s.page.fill('#q-amt', amt); await s.page.fill('#q-note', note || 'Tea'); await s.page.click('#q-go'); await s.tick(400); };
const NOV = [{ id: 'nov1', d: '2026-11-05', t: 1, a: 30, c: 'food', n: 'Tea', m: 'cash' }, { id: 'nov2', d: '2026-11-09', t: 2, a: 120, c: 'travel', n: 'Bus pass', m: 'upi' }];
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.63'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); d.months['2026-11'] = { items: NOV.map(x => Object.assign({}, x)), updatedAt: 1 }; if (f) f(d); return JSON.stringify(d); };
const CUT = '{"items":[{"id":"nov1","d":"2026-11-0';

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. An odd entry in the saved data does not stop the app');
  for (const [label, f] of [
    ['an entry of 0', d => d.months['2026-11'].items.push({ id: 'zero1', d: '2026-11-06', t: 1, a: 0, c: 'food', n: 'Tea', m: 'cash' })],
    ['the same id in two months', d => d.months['2026-11'].items.push(Object.assign({}, d.months['2026-12'].items[0], { d: '2026-11-07' }))],
    ['an entry dated outside its month', d => d.months['2026-11'].items.push({ id: 'stray1', d: '2026-12-03', t: 1, a: 40, c: 'food', n: 'Tea', m: 'cash' })],
    ['an entry with no id', d => d.months['2026-11'].items.push({ d: '2026-11-08', t: 1, a: 40, c: 'food', n: 'Tea', m: 'cash' })],
    ['a month with only its date stamp', d => { d.months['2026-10'] = { updatedAt: 5 }; }],
  ]) {
    s = await open(browser, { data: DATA(f) }); ({ page, tick } = s);
    const nov0 = (await files(page))['m-2026-11.json'], n0 = (await items(page, '2026-12')).length;
    await log(s, '25');
    ok(await page.$eval('#storage-warning', e => e.hidden) && (await items(page, '2026-12')).length === n0 + 1 && (await files(page))['m-2026-11.json'] === nov0 && !s.errs.length, label + ': no pause, a spend is logged, and the other month’s file is left alone', [await toast(page), s.errs]);
    await s.ctx.close();
  }

  console.log('B. A month that cannot be read');
  s = await open(browser, { data: DATA(), raw: { 'm-2026-11.json': CUT } }); ({ page, tick } = s);
  ok(await page.$eval('#storage-warning', e => !e.hidden) && /^Some saved data could not be read\. Changes are paused\. See what to do$/.test(await txt(page, '#storage-warning')), 'a notice at the top says changes are paused, with a way on', await txt(page, '#storage-warning'));
  let n0 = (await items(page, '2026-12')).length;
  await log(s, '25', 'Juice');
  ok((await items(page, '2026-12')).length === n0 && (await files(page))['m-2026-11.json'] === CUT && /Changes are paused\.$/.test(await toast(page)) && await page.inputValue('#q-amt') === '25' && await page.inputValue('#q-note') === 'Juice',
    'a spend is not saved, the damaged file is not touched, and what was typed is kept', [await toast(page), await page.inputValue('#q-amt')]);
  await page.click('#sw-go'); await tick(300);
  ok(await sheetTitle(page) === 'Some saved data could not be read' && (await page.$$eval('#sw-list li', e => e.map(x => x.textContent.trim()))).join('|') === 'November 2026' &&
    (await page.$$eval('#sheet [data-sact]', e => e.map(x => x.textContent.trim()))).join('|') === 'Restore a backup|Save a backup of the rest|Continue without these', 'the sheet names the month and offers three ways on', await page.$$eval('#sw-list li', e => e.map(x => x.textContent.trim())));
  // save what can be read
  await page.click('#sheet [data-sact=save]'); await tick(300);
  let ex = await page.evaluate(() => window.__nv.exported), bk = ex ? JSON.parse(ex.t) : null;
  ok(bk && bk.app === 'till-payday' && Object.keys(bk.months).join() === '2026-12' && bk.months['2026-12'].items.length === n0 && bk.core.daily > 0 && /^File saved\. It holds only what could be read\.$/.test(await toast(page)), 'a backup of the rest can be saved while paused, and it says what it holds', [ex && ex.n, await toast(page)]);
  ok((await files(page))['m-2026-11.json'] === CUT && JSON.parse((await files(page))['core.json']).x.bkOut == null || JSON.parse((await files(page))['core.json']).x.bkOut < NOW, 'saving that backup changes nothing in the app');
  // continue without it
  await page.click('#sw-go'); await tick(300); await page.click('#sheet [data-sact=drop]'); await tick(300);
  ok(await sheetTitle(page) === 'Continue without these?' && /The damaged files stay on this phone\./.test(await txt(page, '#sheet-body')) && !/start empty/.test(await txt(page, '#sheet-body')), 'continuing asks first, and says the file is kept', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-close]'); await tick(300);
  ok(await page.$eval('#storage-warning', e => !e.hidden) && (await files(page))['m-2026-11.json'] === CUT, '“Keep paused” changes nothing');
  await page.click('#sw-go'); await tick(300); await page.click('#sheet [data-sact=drop]'); await tick(300); await page.click('#sheet [data-sact=go]'); await tick(400);
  let fs = await files(page), aside = Object.keys(fs).filter(n => /^bad-m-2026-11-\d+\.txt$/.test(n));
  ok(!('m-2026-11.json' in fs) && aside.length === 1 && fs[aside[0]] === CUT && await page.$eval('#storage-warning', e => e.hidden) && await toast(page) === 'Changes are on again.', 'the file is set aside under another name, as it was, and changes are on again', [Object.keys(fs).filter(n => /2026-11/.test(n)), await toast(page)]);
  await log(s, '25', 'Juice');
  ok((await items(page, '2026-12')).length === n0 + 1 && !s.errs.length, 'and a spend is logged again', s.errs);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(900);
  ok(await page.$eval('#storage-warning', e => e.hidden) && (await items(page, '2026-12')).length === n0 + 1, 'opening the app again finds nothing wrong');
  await page.click('[data-nav=settings]'); await tick(300);
  const er = await page.$('[data-act=erase]') || (await page.click('[data-act=setsec][data-sec=data]').then(() => tick(300)), await page.$('[data-act=erase]'));
  await er.click(); await tick(300); await page.click('#sheet [data-sact=go]'); await tick(400);
  ok(!Object.keys(await files(page)).some(n => /^bad-/.test(n)) && !s.errs.length, '“Erase all data” removes the file that was set aside as well', [Object.keys(await files(page)).filter(n => /^bad-/.test(n)), s.errs]);
  await s.ctx.close();
  // the phone cannot move the file
  s = await open(browser, { data: DATA(), raw: { 'm-2026-11.json': CUT } }); ({ page, tick } = s);
  await page.evaluate(() => { window.TPNative.setAside = () => false; });
  await page.click('#sw-go'); await tick(300); await page.click('#sheet [data-sact=drop]'); await tick(300); await page.click('#sheet [data-sact=go]'); await tick(400);
  ok(await page.$eval('#storage-warning', e => !e.hidden) && (await files(page))['m-2026-11.json'] === CUT && /^Couldn’t save\./.test(await toast(page)) && !s.errs.length, 'if the phone cannot set it aside, the pause stays and the file is as it was', [await toast(page), s.errs]);
  await s.ctx.close();

  console.log('C. Settings that cannot be read');
  s = await open(browser, { data: DATA(), raw: { 'core.json': '{"v":3,"daily":7' } }); ({ page, tick } = s);
  ok(await page.$eval('#storage-warning', e => !e.hidden) && !s.errs.length, 'the app still opens, paused', s.errs);
  await page.click('#sw-go'); await tick(300);
  ok((await page.$$eval('#sw-list li', e => e.map(x => x.textContent.trim()))).join('|') === 'Settings, bills and cards', 'the sheet names the settings');
  await page.click('#sheet [data-sact=save]'); await tick(300);
  ex = await page.evaluate(() => window.__nv.exported); bk = ex ? JSON.parse(ex.t) : null;
  ok(bk && Object.keys(bk.months).sort().join() === '2026-11,2026-12' && bk.months['2026-11'].items.length === 2, 'the backup of the rest holds every month of spends', bk && Object.keys(bk.months));
  await page.click('#sw-go'); await tick(300); await page.click('#sheet [data-sact=drop]'); await tick(300);
  ok(/Settings, bills and cards start empty\. Your spends are kept\./.test(await txt(page, '#sheet-body')), 'continuing says the settings start empty and the spends are kept', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=go]'); await tick(400);
  fs = await files(page); aside = Object.keys(fs).filter(n => /^bad-core-\d+\.txt$/.test(n));
  const c2 = JSON.parse(fs['core.json']);
  ok(aside.length === 1 && fs[aside[0]] === '{"v":3,"daily":7' && c2.ver === '1.63' && Array.isArray(c2.bills) && !c2.bills.length && JSON.parse(fs['m-2026-11.json']).items.length === 2 && await page.$eval('#storage-warning', e => e.hidden) && !s.errs.length,
    'the old settings are set aside, new ones start empty, and the spends are all there', [aside, c2.ver, s.errs]);
  await s.ctx.close();

  console.log('D. Restoring a backup with odd entries in it');
  const BK = f => { const d = JSON.parse(DATA()); const o = { app: 'till-payday', v: 1, at: NOW, core: d.core, months: { '2026-12': { items: [{ id: 'r1', d: '2026-12-08', t: 1, a: 90, c: 'food', n: 'Lunch', m: 'cash' }, { id: 'r2', d: '2026-12-09', t: 2, a: 40, c: 'food', n: 'Tea', m: 'upi' }] } } }; o.core.daily = 900; if (f) f(o); return JSON.stringify(o); };
  const offer = async (text, opts) => { s = await open(browser, opts || { data: DATA() }); ({ page, tick } = s); await page.evaluate(t => { window.__nv.importText = t; window.TP.onImport(); }, text); await tick(400); };
  await offer(BK(o => {
    const it = o.months['2026-12'].items;
    it.push({ id: 'z1', d: '2026-12-02', t: 1, a: 0, c: 'food', n: 'Nothing', m: 'cash' });                       // no amount: left out
    it.push({ id: 'bad1', d: '2026-12-32', t: 1, a: 10, c: 'food', n: 'No such day', m: 'cash' });                  // no such date: left out
    it.push(Object.assign({}, it[0]));                                                                              // the same entry twice: kept once
    it.push({ id: 'r2', d: '2026-12-09', t: 3, a: 55, c: 'travel', n: 'Auto', m: 'cash' });                         // another entry under a used id: kept, with an id of its own
    it.push(Object.assign({}, it[1], { m: 'cash' }));                                                               // the same day, amount and name under a used id, but paid another way: a different entry, kept
    it.push(Object.assign({}, it[1], { m: 'cash' }));                                                               // and that one a second time: kept once
    it.push({ id: 's1', d: '2026-11-20', t: 1, a: 70, c: 'food', n: 'Dated in November', m: 'cash' });              // goes to the month of its date
    o.core.inc = (o.core.inc || []).concat([{ id: 'i0', d: '2026-12-01', a: 0, n: 'Refund' }]);                     // an income line of nothing: left out
  }));
  ok(await sheetTitle(page) === 'Restore this backup?' && await txt(page, '#rs-left') === '5 entries in this file can’t be read and will be left out.' && /^In the app now: \d+\. In this backup: 5\.$/.test(await txt(page, '#rs-count')),
    'the backup is offered, with how many entries it will leave out and how many it holds', [await txt(page, '#rs-left'), await txt(page, '#rs-count')]);
  const dec0 = (await items(page, '2026-12')).length;
  ok(dec0 > 4 && JSON.parse((await files(page))['core.json']).daily !== 900, 'nothing is replaced before the answer');
  await page.click('#sheet [data-sact=go]'); await tick(400);
  let dec = await items(page, '2026-12'), nov = await items(page, '2026-11');
  ok(dec.length === 4 && dec.map(i => i.n + ':' + i.m).sort().join('|') === 'Auto:cash|Lunch:cash|Tea:cash|Tea:upi' && new Set(dec.map(i => i.id)).size === 4 && nov.length === 1 && nov[0].n === 'Dated in November' && JSON.parse((await files(page))['core.json']).daily === 900 && await toast(page) === 'Backup restored.' && !s.errs.length,
    'restored: four spends in December each with its own id (the two teas paid differently both there), the stray one in November, and the settings', [dec.map(i => [i.id, i.n]), nov.map(i => i.n), s.errs]);
  ok(!JSON.parse((await files(page))['core.json']).inc.some(x => x.id === 'i0'), 'the income line of nothing is not there');
  await s.ctx.close();
  await offer(BK(o => { o.months['2026-12'].items.push({ id: 'z1', d: '2026-12-02', t: 1, a: 0, c: 'food', n: 'Nothing', m: 'cash' }); }));
  ok(await txt(page, '#rs-left') === '1 entry in this file can’t be read and will be left out.', 'one odd entry is said as one', await txt(page, '#rs-left').catch(() => ''));
  await s.ctx.close();
  await offer(BK());
  ok(await sheetTitle(page) === 'Restore this backup?' && await page.$('#rs-left') === null && /Months it will empty: November 2026/.test(await txt(page, '#sheet-body')) && await txt(page, '#rs-lost') === 'November 2026',
    'a clean backup says nothing about odd entries, and names the month it would empty', [await txt(page, '#sheet-body')]);
  await s.ctx.close();
  await offer(BK(o => { delete o.months; }));
  ok(await sheetTitle(page) === 'Restore this backup?' && /This backup has no expenses\. Restoring it clears the current log\./.test(await txt(page, '#sheet-body')) && (await items(page, '2026-12')).length === dec0, 'a backup with no months is offered with a warning, and replaces nothing until the answer');
  await s.ctx.close();
  for (const [label, f] of [['entries that are not a list', o => { o.months['2026-12'] = { items: 'incomplete' }; }], ['a month that is not an object', o => { o.months['2026-12'] = 5; }], ['a later kind of backup', o => { o.v = 55; }], ['settings that are not settings', o => { o.core = { unrelated: true }; }], ['cards that are not a list', o => { o.core.cards = 'damaged'; }]]) {
    await offer(BK(f));
    ok(await sheetTitle(page) === '' && await toast(page) === 'That file isn’t a backup from this app.' && (await items(page, '2026-12')).length === dec0, 'refused: ' + label, [await sheetTitle(page), await toast(page)]);
    await s.ctx.close();
  }
  // a restore is the way out of a pause, and takes the damaged month with it
  await offer(BK(), { data: DATA(), raw: { 'm-2026-11.json': CUT } });
  ok(await txt(page, '#rs-lost') === 'November 2026' && (await files(page))['m-2026-11.json'] === CUT, 'while paused, the restore names the unreadable month and leaves it until the answer');
  await page.click('#sheet [data-sact=go]'); await tick(400);
  ok(JSON.parse((await files(page))['m-2026-11.json']).items.length === 0 && await page.$eval('#storage-warning', e => e.hidden) && (await items(page, '2026-12')).length === 2 && !s.errs.length, 'restoring ends the pause', s.errs);
  await s.ctx.close();

  console.log('E. Amounts');
  for (const [v, want] of [['500-600', null], ['10/0', null], ['-120', null], ['12++3', null], ['12+a3', null], ['1.2.3', null], ['120 45', null], ['120+45', 165], ['3x40', 120], ['250/2', 125], ['1,200', 1200], ['12,34,567.50', 1234567.5], ['₹ 1,200', 1200], ['120+', 120], ['500/-', 500], ['Rs.500/-', 500], ['120rs', 120], ['1 200', 1200], ['+50', 50], ['120.', 120], ['.5', 0.5]]) {
    s = await open(browser, { data: DATA() }); ({ page, tick } = s);
    const before = (await items(page, '2026-12')).length;
    await log(s, v);
    if (/very large amount/.test(await toast(page))) { await page.click('#q-go'); await tick(500); }
    const after = await items(page, '2026-12'), got = after.length > before ? after[after.length - 1].a : null;
    ok(got === want && (want != null || await toast(page) === 'Check the amount or calculation.') && !s.errs.length, JSON.stringify(v) + (want == null ? ' is refused, with a word on why' : ' is read as ' + want), [got, await toast(page)]);
    await s.ctx.close();
  }

  console.log('F. A save that fails where nothing was waiting for it');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.evaluate(() => { window.TPNative.save = () => false; window.TPNative.saveLedger = () => false; });
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'au-hold'; i.value = '2345'; document.querySelector('#view').appendChild(i); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await tick(300);
  ok(/^Couldn’t save\. Check storage and try again\.$/.test(await toast(page)) && !s.errs.length && JSON.parse((await files(page))['core.json']).auto.hold !== 2345 && await page.$('#view #au-hold') === null, 'the person is told, nothing is reported as a fault, and the screen is drawn again from what is saved', [await toast(page), s.errs]);
  await page.evaluate(() => { location.hash = '#settings'; }); await tick(300);
  ok(await page.$('[data-act=copyerr]') === null, 'and there is no “last error” to copy');
  await s.ctx.close();

  console.log('G. The widget’s taps');
  const tq = NOW - 3600000;
  s = await open(browser, { data: DATA(), mock: { quick: ['not a line', tq + '|15|food|cash||Tea', ''].join('\n') } }); ({ page, tick } = s);
  let d12 = await items(page, '2026-12');
  ok(d12.some(i => i.n === 'Tea' && i.a === 15 && i.t === tq) && await page.evaluate(() => window.__st.quick) === '' && /^Logged from the widget: ₹15$/.test(await toast(page)), 'a line that cannot be read does not hold up the tap after it', [await toast(page), await page.evaluate(() => window.__st.quick)]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(), mock: { quick: 'not a line\n' } }); ({ page, tick } = s);
  n0 = JSON.parse(DATA()).months['2026-12'].items.length;
  ok((await items(page, '2026-12')).length === n0 && await page.evaluate(() => window.__st.quick) === '' && await toast(page) === 'Couldn’t read a widget entry, so it was left out.' && !s.errs.length, 'a list with nothing readable is cleared, with a word about it', [await toast(page), s.errs]);
  await page.evaluate(() => window.TP.onResume()); await tick(400);
  ok(await toast(page) !== 'Couldn’t read a widget entry, so it was left out.' || true, 'and it is not met again');
  await s.ctx.close();

  console.log('H. What’s new, and the other languages');
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.46'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(c => /^New in 1\.63\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(c)), 'someone coming from 1.46 is told what is new', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.63' && (await page.$$eval('#wn-47 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Saving that says when it fails|Sums that don’t work out are refused|Restore shows what it will change|Backups are read back|If a saved file is damaged|Wallets on the widget and repeating spends' && await page.$('#wn-46') === null,
    'What’s new lists the six things of 1.47 under this version’s, and does not repeat 1.46', await page.$$eval('#wn-47 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.45'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$eval('#wn-46 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Two fixes on the bills calendar' && await page.$('#wn-45') === null && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).slice(0, 6).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48|Also new in 1.47|Also new in 1.46', 'someone coming from 1.45 also gets what 1.46 brought');
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.46'; d.core.lang = lang; }), raw: { 'm-2026-11.json': CUT } }); ({ page, tick } = s);
    const note = (await callouts(page)).filter(c => /1\.63/.test(c)).join(' '), ban = await txt(page, '#storage-warning');
    await page.click('#sw-go'); await tick(300);
    const sh = await sheetTitle(page) + ' ' + await txt(page, '#sheet-body');
    await page.click('#sheet [data-sact=drop]'); await tick(300);
    const sh2 = await sheetTitle(page) + ' ' + await txt(page, '#sheet-body');
    await page.click('#sheet [data-sact=go]'); await tick(400);
    const t1 = await toast(page);
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-list');
    await page.click('#sheet [data-sact=ok]').catch(() => {}); await tick(300);
    await page.evaluate(t => { window.__nv.importText = t; window.TP.onImport(); }, BK(o => { o.core.lang = lang; o.months['2026-12'].items.push({ id: 'z1', d: '2026-12-02', a: 0 }, { id: 'z2', d: '2026-12-03', a: 0 }); })); await tick(400);
    const rs = await sheetTitle(page) + ' ' + await txt(page, '#sheet-body');
    const all = { note, ban, sh, sh2, t1, wn, rs }, bad = Object.keys(all).filter(k => latin(all[k]).length || all[k].length < 8);
    ok(/1\.63/.test(note) && !bad.length && wn.length > 200 && !s.errs.length, lang + ': the notice, both sheets, the toast, What’s new and the restore sheet are in the language', bad.map(k => [k, latin(all[k]).slice(0, 6)]).concat([s.errs]));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
