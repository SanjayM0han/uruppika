// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.64: money noted by hand reaches the balance it belongs to.
//  - the update changes no figure, and nothing already saved is given a place
//  - Add income sits above the month's entries and asks where the money went: that balance, "Money you have" and Net worth go up
//    with it; "Somewhere else" keeps it as a record; the place picked last is offered first
//  - an entry added by hand can be put right (amount, date, from, place) or taken out, and the balance follows
//  - the bank's own message for money already noted by hand takes the entry over: one entry, one rise in the balance
//  - money paid back, money borrowed and a repayment move the place they name; Add money moves it from one place to another
//  - once a bank account is kept by hand, a spend can say which account it left ("Paid from"), on Home and in the form
//  - a balance typed in afterwards is the whole truth: what was noted before it is not added again
//  - the new wording in four languages on a 320 px phone at the largest text, and what someone coming from 1.61 is told
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const ist = s => Date.parse(s + '+05:30');
const NOW = ist('2026-12-10T14:30:00');   // a Thursday
const DAY = 86400000;

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.w || 360, height: opts.h || 760 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: typeof opts.data === 'string' ? opts.data : JSON.stringify(opts.data), grant: true, leave: true, folded: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(opts.at || NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => page.clock.runFor(ms);
  await tick(900);
  const s = { ctx, page, errs, tick };
  s.reopen = async () => { await page.reload(); await page.waitForTimeout(250); await tick(900); };
  return s;
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : (e.querySelector('span') || e).textContent.replace(/\s+/g, ' ').trim());
const undo = async s => { await s.page.click('#toast button'); await s.tick(400); };
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const items = async (page, k) => { const f = (await files(page))['m-' + (k || '2026-12') + '.json']; return f ? JSON.parse(f).items : []; };
const shut = async s => { for (let i = 0; i < 3 && await s.page.$eval('#sheet', e => !e.hidden); i++) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const set = async (s, sel, v) => { await s.page.fill(sel, v); await s.tick(150); };
// a button of the open sheet, by what it does and (when several do the same) by the place, the id or the words on it
const sact = async (s, a, v) => { const hit = await s.page.evaluate(([a, v]) => { const b = [...document.querySelectorAll('#sheet [data-sact="' + a + '"]')].find(x => v === undefined || x.dataset.p === v || x.dataset.id === v || x.dataset.m === v || x.dataset.k === v || x.textContent.trim() === v); if (b) b.click(); return !!b; }, [a, v]); await s.tick(350); return hit; };
const tab = async (s, t) => { await shut(s); await s.page.click('a[data-tab=' + t + ']'); await s.tick(350); };
const act = async (s, a, d) => { await shut(s); await s.page.evaluate(([a, d]) => { const x = document.createElement('button'); x.dataset.act = a; Object.assign(x.dataset, d || {}); x.hidden = true; document.querySelector('#view').appendChild(x); x.click(); x.remove(); }, [a, d]); await s.tick(400); };
// the chips of a group: each one's words, and which is pressed
const chips = (page, sel) => page.$$eval(sel + ' .chip', e => e.map(x => (x.getAttribute('aria-pressed') === 'true' ? '*' : '') + x.textContent.trim()));
const rupees = t => +String(t || '').replace(/[^\d.-]/g, '');
// the Money screen: what each row holds, and the total at the top
const money = async s => {
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' });
  return s.page.evaluate(() => { const o = {}, n = t => +String(t || '').replace(/[^\d.-]/g, '');
    document.querySelectorAll('#mn-banks .row, #mn-wallets .row').forEach(r => { o[r.querySelector('.row-title').textContent.trim()] = n(r.querySelector('.amt').textContent); });
    o.have = n((document.querySelector('#mn-have').textContent.match(/₹[\d,]+/) || [''])[0]); return o; });
};
const worth = async s => { await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'worth' }); return rupees(((await txt(s.page, '#nw-now')).match(/₹[\d,]+/) || [''])[0]); };
// bank messages that have just arrived
const sms = async (s, list) => {
  await s.tick(12000);   // a scan is not run again within a few seconds of the last
  await s.page.evaluate(list => { const now = Date.now(); window.__st.inbox = { normal: list.map((m, i) => Object.assign({ ts: now - 5000 + i, from: 'VM-KERALB', ik: 'acct', id: '3017', bk: 'Kerala Bank', bal: null }, m)), debug: [], bank: [] }; window.__persist(); window.TP.onResume(); }, list);
  await s.tick(2000);
};
const addIncome = async (s, amt, from, place, date) => { await act(s, 'income'); await set(s, '#in-amt', String(amt)); await set(s, '#in-n', from || ''); if (date) await set(s, '#in-d', date); if (place !== undefined) await sact(s, 'where', place); await sact(s, 'save'); };

// One account the bank's messages keep (Kerala Bank, ending 3017, stated two days ago), one whose balance was never stated (ending 9152),
// a wallet and a bank account kept by hand (both set three days ago), cash counted yesterday, and two cards.
const BASE = f => { const d = { core: { v: 3, salary: 30000, payday: 1, daily: 300, ver: '1.64', auto: { on: 1, asked: 1 }, nf: { on: 1, asked: 1, chat: 1 }, smsTs: NOW - 3600000,
    accts: { '3017': { b: 12000, t: NOW - 2 * DAY, x: NOW - 2 * DAY, b0: 12000, d: [], bk: 'Kerala Bank' }, '9152': { b: 0, t: NOW - DAY, u: 1, x: 0, b0: 0, d: [], bk: 'Town Bank' } },
    wallets: [{ id: 'w1', name: 'Phone wallet', kind: 'wallet', b: 500, t: NOW - 3 * DAY }, { id: 'w2', name: 'Co-op bank', kind: 'bank', b: 8000, t: NOW - 3 * DAY }], cash: { base: 1000, at: NOW - DAY },
    cards: [{ id: 'c1', name: 'Credit card', kind: 'credit', last: '1111' }, { id: 'c2', name: 'Debit card', kind: 'debit', last: '2222' }], inc: [],
    x: { bkAsk: NOW, s27: 1, hold: 1, gapFrom: NOW - 30 * DAY } }, months: { '2026-12': { items: [] } } };
  if (f) f(d); return d; };
const KB = 'Kerala Bank, ending 3017', TB = 'Town Bank, ending 9152';

(async () => {
  const browser = await chromium.launch();
  let s, page, m, c;

  console.log('1. The update changes no figure');
  {
    const old = JSON.parse(require('./sweep-data.js')(NOW)); old.core.ver = '1.61';
    s = await open(browser, { data: old }); page = s.page;
    c = await coreOf(page);
    ok(Object.keys(old.core.accts).every(k => c.accts[k].b === old.core.accts[k].b && !c.accts[k].hd), 'each bank account holds what it held', c.accts);
    ok(c.wallets.length === old.core.wallets.length && c.wallets.every((w, i) => w.b === old.core.wallets[i].b && w.t === old.core.wallets[i].t), 'each wallet is as it was set', c.wallets);
    ok(c.cash.base === old.core.cash.base && c.cash.at === old.core.cash.at, 'cash in hand is as it was counted', c.cash);
    ok(c.inc.length === old.core.inc.length && c.inc.every(x => !x.w && !x.at), 'no entry of money in is given a place', c.inc.map(x => [x.w, x.at]));
    ok(Array.isArray(c.x.mv) && !c.x.mv.length, 'and nothing is noted as moved', c.x.mv);
    m = await money(s);
    ok(m['Salary account'] === old.core.accts['4821'].b, 'the Money screen shows the account as before', m);
    ok(!(await page.$('.payfrom')), 'with no bank account kept by hand, a spend is not asked which account it left');
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
  }

  console.log('2. Income goes where it is put');
  s = await open(browser, { data: BASE() }); page = s.page;
  const m0 = await money(s), w0 = await worth(s);
  ok(m0[KB] === 12000 && m0['Co-op bank'] === 8000 && m0['Phone wallet'] === 500 && m0['Cash in hand'] === 1000 && m0.have === 21500, 'to begin with: 12,000, 8,000, 500 and 1,000, which is 21,500', m0);
  await act(s, 'income');
  const order = await page.$$eval('#sheet-body > *', e => e.map(x => x.id || (x.querySelector('input') || {}).id || x.textContent.trim().slice(0, 20)));
  ok(order.indexOf('in-amt') > -1 && order.indexOf('in-amt') < order.indexOf('in-lh') && order[0] === 'Add income', 'the form comes first and what came in follows it', order);
  ok(await txt(page, '#in-lh') === 'What came in' && !!(await page.$('#in-none')), 'with nothing yet, the list says what it is for');
  ok(JSON.stringify(await chips(page, '#in-w')) === JSON.stringify([KB, TB, 'Co-op bank', 'Phone wallet', 'Cash in hand', '*Somewhere else', '+ New']), 'it asks where the money went: bank accounts, the wallet, cash, somewhere else, or a new place', await chips(page, '#in-w'));
  ok(await txt(page, '#in-wh') === 'Kept as a record. No balance changes.', 'somewhere else is a record only', await txt(page, '#in-wh'));
  await sact(s, 'where', 'a:3017');
  ok(/^Its balance goes up by this amount\. The bank’s next message/.test(await txt(page, '#in-wh')), 'an account the bank keeps goes up until the bank next states its balance', await txt(page, '#in-wh'));
  await sact(s, 'where', 'a:9152');
  ok(await txt(page, '#in-wh') === 'Its balance is not set yet, so only the entry is kept.', 'an account with no balance yet only keeps the entry', await txt(page, '#in-wh'));
  await sact(s, 'where', 'cash'); await set(s, '#in-d', '2026-12-08');
  ok(await txt(page, '#in-wh') === 'Its balance was set after this date, so it already counts this.', 'a date before the cash was counted is already in the count', await txt(page, '#in-wh'));
  await shut(s);
  await addIncome(s, 5000, 'Freelance work', 'a:3017');
  ok(await toast(page) === 'Added ₹5,000 of income.' && await sheetTitle(page) === '', 'income is added', await toast(page));
  await addIncome(s, 200, 'Refund', 'w:w1');
  await addIncome(s, 1500, 'Rent share', 'w:w2');
  await addIncome(s, 700, 'Gift', 'cash');
  m = await money(s);
  ok(m[KB] === 17000 && m['Phone wallet'] === 700 && m['Co-op bank'] === 9500 && m['Cash in hand'] === 1700, 'each place is up by what went to it', m);
  ok(m.have === m0.have + 7400, 'Money you have is up by all of it', m.have);
  ok(await worth(s) === w0 + 7400, 'and so is Net worth', await worth(s));
  await addIncome(s, 900, 'Odd job', '');
  await addIncome(s, 50, 'Interest', 'a:9152');
  await addIncome(s, 300, 'Old gift', 'cash', '2026-12-08');
  const m1 = await money(s);
  ok(JSON.stringify(m1) === JSON.stringify(m), 'somewhere else, an account without a balance and a date before the count change no figure', m1);
  c = await coreOf(page);
  ok(c.inc.length === 7 && c.inc.every(x => x.at > 0 && !x.k) && c.inc[0].w === 'a:3017' && c.inc[4].w === '', 'every entry is kept, with its place', c.inc.map(x => x.w));
  await act(s, 'income');
  ok((await chips(page, '#in-w')).indexOf('*Cash in hand') > -1, 'the place picked last is offered first', await chips(page, '#in-w'));
  const rows = await page.$$eval('#in-list li', e => e.map(x => x.querySelector('.row-title').textContent.trim() + ' | ' + x.querySelector('.row-meta').textContent.replace(/\s+/g, ' ').trim() + ' | ' + ((x.querySelector('.row-to') || {}).textContent || '')));
  ok(rows.length === 7 && rows.some(r => r === 'Freelance work | Thu 10 Dec, added by you' + KB + ' | ' + KB) && rows.some(r => /^Odd job \| Thu 10 Dec, added by you \| $/.test(r)), 'each row says where it went, and one that went nowhere says nothing', rows);
  await tab(s, 'spends');
  const logRow = await page.$$eval('#view .row.in', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()).find(t => /Gift/.test(t) && !/Old/.test(t)));
  ok(/Money in, added by you\s*Cash in hand/.test(logRow || ''), 'the log says it too', logRow);
  await act(s, 'acct', { id: '3017' });
  ok(await txt(page, '#ac-hand') === 'What you noted by hand since then is counted in it.' && (await page.$$eval('#ac-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).some(t => /Freelance work.*\+₹5,000/.test(t)), 'the account lists it and says its figure counts it', await txt(page, '#ac-say'));
  await act(s, 'wallet', { id: 'w2' });
  ok(JSON.stringify(await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))) === JSON.stringify(['Rent shareMoney in, Thu 10 Dec+₹1,500']), 'the account kept by hand lists what was noted since it was set', await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim())));
  await act(s, 'cash');
  ok(JSON.stringify(await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))) === JSON.stringify(['GiftMoney in, Thu 10 Dec+₹700']), 'and so does cash, without the one dated before the count', await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim())));
  await s.reopen();
  ok(JSON.stringify(await money(s)) === JSON.stringify(m), 'closed and opened again, every figure is the same', await money(s));
  ok(!s.errs.length, 'no errors', s.errs);

  console.log('3. An entry put right, and taken out');
  const idOf = async name => (await coreOf(page)).inc.find(x => x.n === name).id;
  await act(s, 'income'); await sact(s, 'open', await idOf('Gift'));
  ok(await sheetTitle(page) === '₹700 on Thu 10 Dec' && JSON.stringify(await page.$$eval('#sheet-body label', e => e.map(x => x.textContent.trim()))) === JSON.stringify(['Amount', 'From', 'Where did it go?', 'Date', 'This is my salary']) && (await chips(page, '#ii-w')).indexOf('*Cash in hand') > -1, 'one added by hand opens with its amount, where it went and its date', await chips(page, '#ii-w'));
  await set(s, '#ii-a', '900'); await sact(s, 'save');
  m = await money(s); ok(m['Cash in hand'] === 1900 && m.have === m1.have + 200, 'a larger amount raises the cash by the difference', m);
  await act(s, 'income'); await sact(s, 'open', await idOf('Gift')); await sact(s, 'where', 'w:w1'); await sact(s, 'save');
  m = await money(s); ok(m['Cash in hand'] === 1000 && m['Phone wallet'] === 1600 && m.have === m1.have + 200, 'moved to the wallet, the cash goes back and the wallet goes up', m);
  await act(s, 'income'); await sact(s, 'open', await idOf('Gift')); await set(s, '#ii-d', '2026-12-06');
  ok(await txt(page, '#ii-wh') === 'Its balance was set after this date, so it already counts this.', 'dated before the wallet was set, it is already in that figure', await txt(page, '#ii-wh'));
  await sact(s, 'save');
  m = await money(s); ok(m['Phone wallet'] === 700, 'and the wallet no longer adds it', m);
  await act(s, 'income'); await sact(s, 'open', await idOf('Rent share')); await sact(s, 'del');
  ok(await toast(page) === 'Taken out of your income.', 'an entry can be taken out', await toast(page));
  m = await money(s); ok(m['Co-op bank'] === 8000, 'and its account goes back', m);
  await act(s, 'income'); await sact(s, 'open', await idOf('Refund')); await sact(s, 'del'); await undo(s);
  m = await money(s); ok(m['Phone wallet'] === 700 && (await coreOf(page)).inc.some(x => x.n === 'Refund'), 'Undo brings one back with what it added', m);
  await act(s, 'income'); await sact(s, 'open', await idOf('Odd job')); await sact(s, 'where', 'w:w2'); await page.check('#ii-sal'); await sact(s, 'save');
  c = await coreOf(page);
  ok(await toast(page) === 'Marked as your salary.' && c.sal && c.sal.a === 900 && c.inc.find(x => x.n === 'Odd job').s === 1, 'it can still be marked as the salary', c.sal);
  m = await money(s); ok(m['Co-op bank'] === 8900, 'and given a place afterwards', m);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('4. The bank’s own message for money already noted by hand');
  for (const stated of [false, true]) {
    s = await open(browser, { data: BASE() }); page = s.page;
    await addIncome(s, 5000, 'Freelance work', 'a:3017');
    await sms(s, [{ k: 'cr1', type: 'credit', a: 5000, who: 'ACME LTD', bal: stated ? 17000 : null, body: 'Rs 5000 credited to a/c XX3017 by ACME LTD' + (stated ? '. Avl bal Rs 17000' : '') }]);
    c = await coreOf(page);
    ok(c.inc.length === 1 && c.inc[0].k === 'cr1' && c.inc[0].i === '3017' && !c.inc[0].w && c.inc[0].n === 'Freelance work', (stated ? 'with' : 'without') + ' the balance stated: the message takes the entry over, and it keeps its name', c.inc);
    ok(c.accts['3017'].b === 17000 && !c.accts['3017'].hd, 'the account holds 17,000, not 22,000', c.accts['3017']);
    ok(!c.al.some(a => a.t === 'gap'), 'and nothing is said to have left without a message', c.al);
    await act(s, 'income'); await set(s, '#in-amt', '5000'); await sact(s, 'where', 'a:3017'); await sact(s, 'save');
    ok(await txt(page, '#s-err') === 'An entry of the same amount is already here from your bank. Tap again to add it anyway.' && (await coreOf(page)).inc.length === 1, 'the same amount typed again is asked about once', await txt(page, '#s-err'));
    await sact(s, 'save');
    ok((await coreOf(page)).inc.length === 2 && await sheetTitle(page) === '', 'and added on the second tap');
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
  }
  s = await open(browser, { data: BASE(d => { d.core.inc = [
    { id: 'h1', d: '2026-12-10', a: 800, n: 'Tuition', w: '', at: NOW - 60000 },       // no place, same day: the same money
    { id: 'h2', d: '2026-12-06', a: 650, n: 'Sold a book', w: '', at: NOW - 4 * DAY },   // no place, four days before: not the same
    { id: 'h3', d: '2026-12-10', a: 420, n: 'Cash sale', w: 'cash', at: NOW - 60000 },   // went to cash: not the same
    { id: 'h4', d: '2026-12-08', a: 990, n: 'Commission', w: 'a:3017', at: NOW - 2 * DAY + 3600000 }]; }) }); page = s.page;   // for that account, two days before: the same
  await sms(s, [{ k: 'k1', type: 'credit', a: 800, who: 'A STUDENT' }, { k: 'k2', type: 'credit', a: 650, who: 'A READER' }, { k: 'k3', type: 'credit', a: 420, who: 'A BUYER' }, { k: 'k4', type: 'credit', a: 990, who: 'AGENCY' }]);
  c = await coreOf(page);
  ok(c.inc.find(x => x.id === 'h1').k === 'k1' && c.inc.find(x => x.id === 'h4').k === 'k4' && !c.inc.find(x => x.id === 'h4').w, 'an entry with no place on the same day, and one for that account within three days, are taken over', c.inc.map(x => [x.n, x.k]));
  ok(!c.inc.find(x => x.id === 'h2').k && !c.inc.find(x => x.id === 'h3').k && c.inc.length === 6 && c.inc.some(x => x.k === 'k2') && c.inc.some(x => x.k === 'k3'), 'one from days before with no place, and one that went to cash, are left alone and the message is its own entry', c.inc.map(x => [x.n, x.k]));
  ok(c.accts['3017'].b === 12000 + 800 + 650 + 420 + 990, 'and the account is up once by each message', c.accts['3017'].b);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('5. Money paid back, borrowed and repaid');
  s = await open(browser, { data: BASE(d => { d.months['2026-12'].items = [{ id: 'l1', d: '2026-12-05', t: NOW - 5 * DAY, a: 600, c: 'food', n: 'Dinner', m: 'upi', o: 1, x: 'lent', lw: 'Arun' }]; }) }); page = s.page;
  await addIncome(s, 100, 'Tip', 'w:w2');   // so that the co-op account is the place offered first
  await act(s, 'owed'); await sact(s, 'open', 'l1');
  ok((await chips(page, '#ln-w')).indexOf('*Co-op bank') > -1 && await txt(page, '#ln-w-h') === 'Its balance goes up by this amount.', 'money that comes back is asked where it went, starting on the place picked last', await chips(page, '#ln-w'));
  await set(s, '#ln-amt', '400'); await sact(s, 'save');
  ok(await toast(page) === '₹200 still to come from Arun.', 'part of it is back', await toast(page));
  m = await money(s); ok(m['Co-op bank'] === 8500, 'and the account it came to is up by it', m);
  await act(s, 'owed'); await sact(s, 'open', 'l1'); await sact(s, 'where', ''); await sact(s, 'save');
  m = await money(s); ok(m['Co-op bank'] === 8500 && m['Cash in hand'] === 1000 && (await coreOf(page)).x.mv.length === 1, 'the rest, said to have gone somewhere else, changes nothing', m);
  // borrowed into cash
  await act(s, 'owe'); await sact(s, 'add'); await set(s, '#ow-w', 'Rahul'); await set(s, '#ow-a', '4000'); await sact(s, 'where', 'cash');
  ok(await txt(page, '#ow-t-h') === 'Its balance goes up by this amount.', 'money borrowed is asked where it went');
  await sact(s, 'save');
  ok(await toast(page) === 'Noted ₹4,000 borrowed from Rahul.', 'it is noted', await toast(page));
  const wBefore = await worth(s);
  m = await money(s); ok(m['Cash in hand'] === 5000, 'the cash is up by what was borrowed', m);
  ok(wBefore === 8000 + 12000 + 500 + 5000 + 100 + 400 - 4000, 'and Net worth is not: it is owed', wBefore);
  // repaid from the account kept by hand, with a line in the log
  const oid = (await coreOf(page)).x.owe[0].id;
  await act(s, 'owe'); await sact(s, 'open', oid); await sact(s, 'pay');
  ok(JSON.stringify(await chips(page, '#op-f')) === JSON.stringify([KB, TB, 'Co-op bank', 'Phone wallet', 'Cash in hand', '*Somewhere else']), 'a repayment is asked what it was paid from', await chips(page, '#op-f'));
  await sact(s, 'from', 'a:3017');
  ok(await txt(page, '#op-f-h') === 'The bank’s own message lowers that account when it comes.', 'an account the bank keeps is left to the bank’s message', await txt(page, '#op-f-h'));
  await set(s, '#op-a', '1500'); await sact(s, 'from', 'w:w2'); await sact(s, 'save');
  let its = await items(page);
  ok(its.some(i => i.n === 'Paid back to Rahul' && i.a === 1500 && i.pf === 'w:w2' && i.o === 1), 'the line it adds to the log names the account', its.map(i => [i.n, i.a, i.m, i.pf]));
  m = await money(s); ok(m['Co-op bank'] === 7000 && m['Cash in hand'] === 5000 && m[KB] === 12000, 'that account is down by it, once', m);
  // repaid in cash: the log's cash spend takes it from the cash, and it is not taken twice
  await act(s, 'owe'); await sact(s, 'open', oid); await sact(s, 'pay'); await set(s, '#op-a', '500'); await sact(s, 'from', 'cash'); await sact(s, 'save');
  m = await money(s); ok(m['Cash in hand'] === 4500, 'repaid in cash, the cash is down by it once', m);
  // repaid from the wallet with no line in the log
  await act(s, 'owe'); await sact(s, 'open', oid); await sact(s, 'pay'); await set(s, '#op-a', '300'); await sact(s, 'from', 'w:w1'); await page.uncheck('#op-sp'); await sact(s, 'save');
  m = await money(s); its = await items(page);
  ok(m['Phone wallet'] === 200 && its.filter(i => /Paid back to Rahul/.test(i.n)).length === 2, 'repaid from the wallet with no line in the log, the wallet is still down by it', m);
  // a repayment taken back
  await act(s, 'owe'); await sact(s, 'open', oid);
  await page.evaluate(() => document.querySelector('#ow-pay [data-sact=unpay]').click()); await s.tick(400);
  m = await money(s); its = await items(page);
  ok(m['Co-op bank'] === 8500 && !its.some(i => i.a === 1500), 'a repayment taken back gives the account its money back and takes its line out of the log', m);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // borrowed into the account the bank keeps, and then the bank's message for it
  s = await open(browser, { data: BASE() }); page = s.page;
  await act(s, 'owe'); await sact(s, 'add'); await set(s, '#ow-w', 'Meera'); await set(s, '#ow-a', '3000'); await sact(s, 'where', 'a:3017'); await sact(s, 'save'); await shut(s);   // a scan waits while a sheet is open
  ok((await coreOf(page)).accts['3017'].b === 15000, 'borrowed into the account the bank keeps, it is up at once');
  await sms(s, [{ k: 'cr2', type: 'credit', a: 3000, who: 'MEERA K', body: 'Rs 3000 credited to a/c XX3017 by MEERA K' }]);
  c = await coreOf(page);
  ok(c.accts['3017'].b === 15000 && c.x.owe[0].sk === 'cr2' && !c.inc.length, 'the bank’s message for it settles it: up once, and not counted as income', [c.accts['3017'].b, c.inc]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('6. Add money');
  s = await open(browser, { data: BASE() }); page = s.page;
  await tab(s, 'cards'); await act(s, 'wallet', { id: 'w1' }); await sact(s, 'addm');
  ok(await sheetTitle(page) === 'Add money' && await txt(page, '#am-what') === 'Phone wallet₹500', 'a wallet has Add money, which says what it holds', await txt(page, '#am-what'));
  ok(JSON.stringify(await chips(page, '#am-f')) === JSON.stringify([KB, TB, 'Co-op bank', 'Cash in hand', '*Somewhere else']) && await txt(page, '#am-h') === 'Nothing else changes.', 'it asks where the money was moved from', await chips(page, '#am-f'));
  await sact(s, 'save'); ok(await txt(page, '#s-err') === 'Enter an amount above zero.', 'an amount is needed');
  await set(s, '#am-a', '300'); await sact(s, 'from', 'w:w2');
  ok(await txt(page, '#am-h') === 'Its balance goes down by this amount.', 'the place it comes from goes down');
  await sact(s, 'save');
  ok(await toast(page) === 'Money added.', 'it is added', await toast(page));
  m = await money(s); ok(m['Phone wallet'] === 800 && m['Co-op bank'] === 7700 && m.have === 21500, 'the wallet is up, the account is down, and Money you have is the same', m);
  await act(s, 'cash'); await sact(s, 'addm');
  ok(await sheetTitle(page) === 'Add cash', 'cash has Add cash');
  await set(s, '#am-a', '2000'); await sact(s, 'from', 'a:3017');
  ok(await txt(page, '#am-h') === 'The bank’s own message lowers that account when it comes.', 'moved from an account the bank keeps, that account is left to the bank’s message');
  await sact(s, 'save');
  ok(await toast(page) === 'Cash in hand set to ₹3,000.', 'the cash is up', await toast(page));
  m = await money(s); ok(m['Cash in hand'] === 3000 && m[KB] === 12000, 'and the bank’s account is not touched', m);
  await act(s, 'cash'); await sact(s, 'addm'); await set(s, '#am-a', '150'); await sact(s, 'save'); await undo(s);
  m = await money(s); ok(m['Cash in hand'] === 3000 && (await coreOf(page)).x.mv.length === 2, 'Undo takes an addition back', m);
  await act(s, 'wallet', { id: 'w2' });
  ok(JSON.stringify(await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))) === JSON.stringify(['Moved outPhone wallet, Thu 10 Dec−₹300']), 'the account it came from lists it as moved out', await page.$$eval('#pl-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim())));
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' });
  const meta = await page.$$eval('#mn-wallets li, #mn-banks li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(meta.some(t => /^Phone walletSet by you on Mon 7 DecAdded since ₹300₹800$/.test(t)) && meta.some(t => /^Co-op bankSet by you on Mon 7 Dec, ₹300 paid from it since₹7,700$/.test(t)), 'the Money screen says what was added to one and paid from the other since they were set', meta);
  await act(s, 'acct', { id: '3017' });
  ok(!(await page.$('#sheet [data-sact=addm]')), 'an account the bank keeps has no Add money: the bank’s messages keep it');
  ok(!s.errs.length, 'no errors', s.errs);

  console.log('7. A balance typed in afterwards is the whole truth');
  await addIncome(s, 250, 'Tip', 'w:w1');
  m = await money(s); ok(m['Phone wallet'] === 1050, 'the wallet is at 1,050 with what was noted', m);
  await s.tick(61000);
  await act(s, 'wallet', { id: 'w1' }); ok(await page.inputValue('#wl-bal') === '1050', 'its sheet opens on that figure'); await set(s, '#wl-bal', '900'); await sact(s, 'save');
  m = await money(s); ok(m['Phone wallet'] === 900, 'set to 900, it is 900: what was noted before is not added again', m);
  await act(s, 'wallet', { id: 'w1' }); ok(!(await page.$('#pl-rows')), 'and its list of what was noted starts again');
  await act(s, 'acct', { id: '3017' }); await shut(s);
  await addIncome(s, 400, 'Sale', 'a:3017');
  ok((await coreOf(page)).accts['3017'].b === 12400, 'the bank’s account is at 12,400 with what was noted');
  await s.tick(61000);
  await act(s, 'acct', { id: '3017' }); await set(s, '#ac-bal', '12350'); await sact(s, 'save');
  c = await coreOf(page); ok(c.accts['3017'].b === 12350 && !c.accts['3017'].hd, 'its balance corrected by hand is 12,350, with nothing added', c.accts['3017']);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('8. A spend paid from a bank account kept by hand');
  s = await open(browser, { data: BASE(d => { d.core.wallets = d.core.wallets.filter(w => w.kind !== 'bank'); }) }); page = s.page;
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  ok(!(await page.$('#q-pay .payfrom')), 'with no account kept by hand, Home does not ask which account');
  await act(s, 'addpast'); ok(!(await page.$('#e-pay .payfrom')), 'nor does the form');
  await s.ctx.close();
  s = await open(browser, { data: BASE() }); page = s.page;
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  const homeChips = () => page.$$eval('#q-pay .payfrom .chip', e => e.map(x => (x.getAttribute('aria-pressed') === 'true' ? '*' : '') + x.textContent.trim()));
  ok(JSON.stringify(await homeChips()) === JSON.stringify([KB, TB, 'Co-op bank']) && await txt(page, '#q-pay .pay-l') === 'Paid from', 'with one, Home asks which bank account a UPI spend left, and none is picked', await homeChips());
  await page.click('#q-pay [data-m=cash]'); await s.tick(200);
  ok(!(await page.$('#q-pay .payfrom')), 'not for cash');
  await page.click('#q-pay [data-m=card]'); await s.tick(200); await page.click('#q-pay [data-k=c1]'); await s.tick(200);
  ok(!(await page.$('#q-pay .payfrom')), 'nor for a credit card');
  await page.click('#q-pay [data-k=c2]'); await s.tick(200);
  ok((await homeChips()).length === 3, 'but for a debit card');
  await page.click('#q-pay [data-m=upi]'); await s.tick(200);
  await page.click('#q-pay .payfrom [data-p="w:w2"]'); await s.tick(200);
  ok((await homeChips()).indexOf('*Co-op bank') > -1, 'one is picked');
  await set(s, '#q-amt', '120'); await set(s, '#q-note', 'Tea and snacks'); await page.click('#q-go'); await s.tick(500);
  its = await items(page); ok(its.length === 1 && its[0].pf === 'w:w2' && its[0].m === 'upi', 'the spend keeps the account', its.map(i => [i.n, i.m, i.pf]));
  m = await money(s); ok(m['Co-op bank'] === 7880, 'and the account is down by it', m);
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  ok((await homeChips()).indexOf('*Co-op bank') > -1, 'the account is remembered for the next spend');
  await page.click('#q-pay .payfrom [data-p="w:w2"]'); await s.tick(200);
  ok(!(await homeChips()).some(x => x[0] === '*'), 'tapped again, it is left unsaid');
  await set(s, '#q-amt', '30'); await set(s, '#q-note', 'Bus'); await page.click('#q-go'); await s.tick(500);
  its = await items(page); ok(its.length === 2 && !its.find(i => i.n === 'Bus').pf && (await money(s))['Co-op bank'] === 7880, 'and a spend then names no account and moves none', its.map(i => [i.n, i.pf]));
  // in the form
  const tea = its.find(i => i.n === 'Tea and snacks').id;
  await tab(s, 'spends'); await act(s, 'edit', { id: tea });
  const formChips = () => page.$$eval('#e-pay .payfrom .chip', e => e.map(x => (x.getAttribute('aria-pressed') === 'true' ? '*' : '') + x.textContent.trim()));
  ok((await formChips()).indexOf('*Co-op bank') > -1, 'the form shows the account of a spend', await formChips());
  await set(s, '#e-amt', '200'); await sact(s, 'save');
  ok((await money(s))['Co-op bank'] === 7800, 'a changed amount moves the account by the difference');
  await act(s, 'edit', { id: tea }); await sact(s, 'payfrom', 'a:3017'); await sact(s, 'save');
  m = await money(s); ok(m['Co-op bank'] === 8000 && m[KB] === 11800, 'paid from the other account instead, the first goes back and the second goes down', m);
  await act(s, 'edit', { id: tea }); await sact(s, 'mode', 'cash'); await sact(s, 'save');
  m = await money(s); its = await items(page);
  ok(m[KB] === 12000 && m['Cash in hand'] === 800 && !its.find(i => i.id === tea).pf, 'paid in cash after all, the account goes back and the cash goes down', m);
  await act(s, 'edit', { id: tea }); await sact(s, 'mode', 'upi'); await sact(s, 'payfrom', 'w:w2'); await sact(s, 'save');
  await act(s, 'edit', { id: tea }); await sact(s, 'del');
  ok((await money(s))['Co-op bank'] === 8000, 'a spend deleted gives the account its money back');
  await undo(s);
  ok((await money(s))['Co-op bank'] === 7800, 'and Undo takes it again');
  ok(!s.errs.length, 'no errors', s.errs);
  // logged by hand from the account the bank keeps, and then the bank's message for it
  await act(s, 'addpast'); await set(s, '#e-amt', '250'); await set(s, '#e-note', 'Groceries'); await set(s, '#e-date', '2026-12-10'); await sact(s, 'payfrom', 'a:3017'); await sact(s, 'save');
  ok((await coreOf(page)).accts['3017'].b === 11750, 'a spend logged by hand from the account the bank keeps lowers it at once');
  await sms(s, [{ k: 'db1', type: 'spend', a: 250, who: 'BIG STORE', body: 'Rs 250 debited from a/c XX3017 to BIG STORE' }]);
  c = await coreOf(page); its = await items(page);
  ok(its.filter(i => i.a === 250).length === 1 && its.find(i => i.a === 250).s === 'db1' && c.accts['3017'].b === 11750, 'the bank’s message joins that spend: one spend, and the account down once', [its.filter(i => i.a === 250).map(i => [i.n, i.s]), c.accts['3017'].b]);
  // a spend from a bank message has no account to choose
  await tab(s, 'spends'); await act(s, 'edit', { id: its.find(i => i.a === 250).id });
  ok(!(await page.$('#e-pay .payfrom')), 'a spend the bank reported is not asked which account it left');
  await shut(s);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // money that left the bank's account without a message, already logged by hand
  for (const logged of [true, false]) {
    s = await open(browser, { data: BASE(d => { if (logged) d.months['2026-12'].items = [{ id: 'q1', d: '2026-12-09', t: NOW - DAY, a: 180, c: 'food', n: 'Lunch', m: 'upi', pf: 'a:3017' }]; }) }); page = s.page;
    await sms(s, [{ k: 'db2', type: 'spend', a: 300, who: 'PHARMACY', bal: 11520, body: 'Rs 300 debited from a/c XX3017 to PHARMACY. Avl bal Rs 11520' }]);
    c = await coreOf(page);
    ok(logged ? !c.al.some(a => a.t === 'gap') : c.al.some(a => a.t === 'gap' && a.a === 180), logged ? 'money that left the account without a message is explained by a spend logged from it' : 'and without that spend it is still pointed out', c.al);
    ok(c.accts['3017'].b === 11520, 'either way the account holds what the bank stated', c.accts['3017'].b);
    await s.ctx.close();
  }
  // split, logged again, and repeating
  s = await open(browser, { data: BASE(d => { d.core.x.rep = [{ id: 'r1', a: 60, n: 'Milk', c: 'food', ev: 'd', on: 0, from: '2026-12-09', last: '2026-12-09', m: 'upi', k: '', pf: 'w:w2' }];
    d.months['2026-12'].items = [{ id: 'g1', d: '2026-12-09', t: NOW - DAY, a: 500, c: 'grocery', n: 'Market', m: 'upi', pf: 'w:w2' }, { id: 'g2', d: '2026-12-08', t: NOW - 2 * DAY, a: 500, c: 'grocery', n: 'Market', m: 'upi', pf: 'w:w2' }]; }) }); page = s.page;
  its = await items(page);
  ok(its.some(i => i.rp === 'r1' && i.d === '2026-12-10' && i.pf === 'w:w2'), 'a repeating spend keeps its account', its.map(i => [i.n, i.d, i.pf]));
  m = await money(s); ok(m['Co-op bank'] === 8000 - 500 - 500 - 60, 'and lowers it each time', m);
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(300);
  const again = await page.$('#q-again [data-act=again]');
  if (again) { await again.click(); await s.tick(400); if (await sheetTitle(page)) { await sact(s, 'log'); } }
  its = await items(page);
  ok(its.filter(i => i.n === 'Market').length === 3 && its.filter(i => i.n === 'Market').every(i => i.pf === 'w:w2'), 'a spend logged again keeps the account of the one before', its.filter(i => i.n === 'Market').map(i => [i.d, i.pf]));
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('9. What is saved is read back, and odd data does no harm');
  s = await open(browser, { data: BASE(d => { d.core.inc = [{ id: 'b1', d: '2026-12-10', a: 100, n: 'Gone wallet', w: 'w:nosuch', at: NOW - 1000 }, { id: 'b2', d: '2026-12-10', a: 100, n: 'Bad place', w: '<script>', at: NOW - 1000 }, { id: 'b3', d: '2026-12-10', a: 100, n: 'From the bank', k: 'kk', i: '3017', w: 'cash', at: NOW - 1000 }];
    d.core.x.mv = [{ id: 'm1', k: 'add', t: NOW - 1000, d: '2026-12-10', a: 70, to: 'cash', f: 'w:gone' }, { id: 'm2', k: 'what', t: NOW - 1000, d: 'not a date', a: 5, to: 'cash' }, { id: 'm3', k: 'add', t: NOW - 1000, d: '2026-12-10', a: -5, to: 'cash' }];
    d.months['2026-12'].items = [{ id: 'z1', d: '2026-12-10', t: NOW - 1000, a: 40, c: 'food', n: 'Odd', m: 'upi', pf: 'javascript:1' }]; }) }); page = s.page;
  m = await money(s); c = await coreOf(page);
  ok(m['Cash in hand'] === 1070 && m['Co-op bank'] === 8000 && m.have === 21570, 'a place that is gone or is not a place moves nothing, and a real one still does', m);
  await act(s, 'income'); await sact(s, 'open', 'b2'); await sact(s, 'save');
  c = await coreOf(page);
  ok(c.inc.find(x => x.id === 'b2').w === '' && c.inc.find(x => x.id === 'b3').w === '' && c.x.mv.length === 1, 'what is saved again keeps only real places', [c.inc.map(x => x.w), c.x.mv]);
  await tab(s, 'spends'); await act(s, 'edit', { id: 'z1' });
  const odd = await page.$$eval('#e-pay .payfrom .chip', e => e.filter(x => x.getAttribute('aria-pressed') === 'true').length);
  await sact(s, 'save');
  ok(odd === 0 && !(await items(page))[0].pf && (await money(s))['Co-op bank'] === 8000, 'a spend with a made-up account shows none, moves none, and loses it when saved', [odd, (await items(page))[0]]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // the list of money in is full: the oldest entry is dropped, and what it added stays in its place
  s = await open(browser, { data: BASE(d => { d.core.inc = [{ id: 'f0', d: '2026-12-09', a: 333, n: 'First', w: 'w:w2', at: NOW - DAY }]; for (let i = 1; i < 400; i++) d.core.inc.push({ id: 'f' + i, d: '2026-11-01', a: 1, n: 'Small ' + i, k: 'sk' + i, i: '3017' }); }) }); page = s.page;
  m = await money(s); ok(m['Co-op bank'] === 8333, 'with the list of money in full, the oldest entry is still counted', m);
  await addIncome(s, 10, 'One more', '');
  c = await coreOf(page); m = await money(s);
  ok(c.inc.length === 400 && !c.inc.some(x => x.id === 'f0') && m['Co-op bank'] === 8333 && c.wallets.find(w => w.id === 'w2').b === 8000 && c.wallets.find(w => w.id === 'w2').c === 333, 'dropped from the list, what it added is kept in its account', [c.inc.length, m['Co-op bank']]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('10. Four languages on a small phone at the largest text');
  const WORDS = { en: ['Where did it go?', 'Somewhere else', 'What came in', 'Paid from', 'Add money', 'Moved from'], ml: ['ഈ പണം എവിടേക്ക് പോയി?', 'മറ്റെവിടെയെങ്കിലും', 'വന്ന പണം', 'എവിടെനിന്ന് കൊടുത്തു', 'പണം ചേർക്കുക', 'എവിടെനിന്ന് മാറ്റി'],
    hi: ['यह पैसा कहाँ गया?', 'कहीं और', 'जो पैसा आया', 'कहाँ से चुकाया', 'पैसा जोड़ें', 'कहाँ से डाला'], ta: ['இந்தப் பணம் எங்கே சென்றது?', 'வேறு எங்காவது', 'வந்த பணம்', 'எங்கிருந்து செலுத்தியது', 'பணம் சேர்', 'எங்கிருந்து மாற்றியது'] };
  for (const lang of ['en', 'ml', 'hi', 'ta']) {
    s = await open(browser, { w: 320, data: BASE(d => { d.core.lang = lang === 'en' ? '' : lang; d.core.tz = 2; d.core.inc = [{ id: 'i1', d: '2026-12-10', a: 5000, n: 'Freelance work for the studio downstairs', w: 'a:3017', at: NOW - 1000 }];
      d.core.x.owe = [{ id: 'o1', w: 'Rahul', a: 4000, d: '2026-12-10', by: '', n: '', pay: [], to: 'cash', at: NOW - 1000 }]; d.core.x.mv = [{ id: 'm1', k: 'add', t: NOW - 900, d: '2026-12-10', a: 300, to: 'w:w1', f: 'w:w2' }];
      d.core.wallets.push({ id: 'g1', name: 'Flipkart', kind: 'gift', b: 900, t: 0, e: '2026-12-14' }, { id: 'g2', name: 'Old voucher', kind: 'gift', b: 200, t: NOW - 20 * DAY, e: '2026-12-01' });
      d.months['2026-12'].items = [{ id: 'l1', d: '2026-12-05', t: NOW - 5 * DAY, a: 600, c: 'food', n: 'Dinner', m: 'upi', o: 1, x: 'lent', lw: 'Arun' }, { id: 'gs', d: '2026-12-09', t: NOW - DAY, a: 100, c: 'shop', n: 'Socks', m: 'wallet', k: 'g1' }]; }) }); page = s.page;
    const W = WORDS[lang], wide = [], left = [];
    // nothing wider than the screen or its sheet, no button's words cut off, and none of the new wording left in English
    const look = async name => {
      const r = await page.evaluate(() => { const p = document.querySelector('.sheet-panel'), open = !document.querySelector('#sheet').hidden;
        const cut = [...document.querySelectorAll((open ? '#sheet-body' : '#view') + ' .btn, ' + (open ? '#sheet-body' : '#view') + ' .chip')].filter(b => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.trim().slice(0, 30));
        return { over: Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, open && p ? p.scrollWidth - p.clientWidth : 0), cut, text: (open ? document.querySelector('#sheet-body') : document.querySelector('#view')).innerText }; });
      if (r.over > 0 || r.cut.length) wide.push([name, r.over, r.cut]);
      if (lang !== 'en') ['Where did it go', 'Somewhere else', 'What came in', 'Paid from', 'Add money', 'Add cash', 'Moved from', 'Its balance', 'Kept as a record', 'Nothing else changes', 'Noted by you', 'Moved in', 'Moved out', 'Borrowed', 'Added since', 'counted in it', 'Got it back', 'Came back now', 'Tap one to change',
        'Gift card', 'gift card', 'alid until', 'Already in it', 'Optional', 'counted too', 'still on it', 'Added by you', 'paid from it since', 'expired on', 'no longer counted', '+ New', 'Type', 'Cancel'].forEach(w => { if (r.text.indexOf(w) > -1) left.push([name, w]); });
      return r.text;
    };
    await act(s, 'income'); let t = await look('income'); ok(t.indexOf(W[0]) > -1 && t.indexOf(W[1]) > -1 && t.indexOf(W[2]) > -1, lang + ': Add income asks where it went', t.slice(0, 200));
    await sact(s, 'newp'); await look('a new place'); await page.evaluate(() => document.querySelector('#np-kind [data-kind=gift]').click()); await s.tick(200); t = await look('a new gift card');
    ok(await page.$eval('#np-ef', e => !e.hidden) && (await page.$$('#np-kind .chip')).length === 3, lang + ': + New opens the fields of a new place, with a last day for a gift card', t.slice(0, 200));
    await sact(s, 'npno');
    await sact(s, 'open', 'i1'); await look('income entry');
    await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' }); await look('money');
    await act(s, 'wallet', { id: 'w1' }); await look('wallet'); await sact(s, 'addm'); t = await look('add money'); ok(t.indexOf(W[5]) > -1, lang + ': Add money asks where it was moved from', t.slice(0, 160));
    await act(s, 'wallet', { id: 'w2' }); await look('account by hand');
    await act(s, 'wallet', { id: 'g1' }); await look('gift card'); await act(s, 'wallet', { id: 'g2' }); await look('gift card past its day');
    await act(s, 'addwallet'); await look('add a wallet or account');
    await act(s, 'mseg', { mseg: 'worth' }); await look('net worth');
    await act(s, 'cash'); await look('cash'); await sact(s, 'addm'); await look('add cash');
    await act(s, 'acct', { id: '3017' }); await look('bank account');
    await act(s, 'owe'); await sact(s, 'add'); await look('borrowed');
    await act(s, 'owe'); await sact(s, 'open', 'o1'); await sact(s, 'pay'); t = await look('repayment'); ok(t.indexOf(W[3]) > -1, lang + ': a repayment asks what it was paid from', t.slice(0, 160));
    await act(s, 'owed'); await sact(s, 'open', 'l1'); await look('got it back');
    await act(s, 'addpast'); t = await look('spend form'); ok(t.indexOf(W[3]) > -1, lang + ': the spend form asks which account');
    await tab(s, 'home');
    const gnote = await page.$$eval('.callout', e => e.filter(x => x.querySelector('[data-act=giftopen]')).map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    ok(gnote.length === 1 && gnote[0].indexOf('Flipkart: ₹800') > 0 && (lang === 'en' ? /^A gift card is about to endFlipkart: ₹800 is still on it\. Its last day is Mon 14 Dec\./.test(gnote[0]) : !/[A-Za-z]{3,}/.test(gnote[0].replace('Flipkart', ''))), lang + ': Home says once that the gift card is in its last week', gnote);
    // the folded list of notices shows a heading alone (the first one's): it is one plain phrase, so it reads by itself in every language
    const head = await page.$$eval('.callout', e => { const c = e.find(x => x.querySelector('[data-act=giftopen]')); return c ? [c.querySelector('strong').childNodes.length, c.querySelector('strong').textContent.trim()] : []; });
    ok(head[0] === 1 && (lang === 'en' ? head[1] === 'A gift card is about to end' : head[1].length > 8 && !/[A-Za-z]{3,}/.test(head[1])), lang + ': its heading is one phrase that reads by itself', head);
    await page.click('[data-act=entry]'); await s.tick(200); await look('home');
    await tab(s, 'spends'); await look('log');
    await act(s, 'whatsnew'); await look('what is new');
    ok(!wide.length, lang + ': nothing is wider than the screen and no button’s words are cut off', wide);
    ok(!left.length, lang + ': none of the new wording is left in English', left);
    ok(!s.errs.length, lang + ': no errors', s.errs);
    await s.ctx.close();
  }

  console.log('11. Told once');
  const news = async from => { const s2 = await open(browser, { data: BASE(d => { d.core.ver = from; }) });
    const call = (await s2.page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).find(t => /^New in 1\.64/.test(t)) || '';
    await act(s2, 'whatsnew'); const list = await s2.page.$$eval('#wn-list .row-title', e => e.map(x => x.textContent.trim())); const errs = s2.errs.slice(); await s2.ctx.close(); return { call, list, errs }; };
  let n = await news('1.61');
  ok(/^New in 1\.64Income now goes to the account, wallet or cash you pick\./.test(n.call), 'someone coming from 1.61 is told on Home what is new', n.call);
  ok(JSON.stringify(n.list) === JSON.stringify(['Two more fixes for balances', 'Balances kept by hand, put right', 'Income goes where you put it', 'More of what you note moves a balance', 'Add money without retyping', 'Gift cards and new places']), 'What’s new lists the one thing of 1.64, the one of 1.63, then the four of 1.62, and nothing older', n.list);
  n = await news('1.60');
  ok(n.list.length === 9 && n.list[6] === 'Overdue bills stay overdue' && /Overdue bills stay overdue, and a round of fixes\./.test(n.call), 'someone coming from 1.60 also sees the three things of 1.61', n.list);
  n = await news('1.59');
  ok(n.list.length === 11 && n.list[9] === 'More living landscapes', 'and from 1.59 the two of 1.60 as well', n.list);
  s = await open(browser, { data: BASE() }); page = s.page;
  ok(!(await page.$$eval('.callout', e => e.map(x => x.textContent))).some(t => /New in 1\.64/.test(t)), 'someone already on 1.64 is not told again');
  ok(!s.errs.length && !n.errs.length, 'no errors', s.errs.concat(n.errs));
  await s.ctx.close();

  console.log('12. A new place, added from the form that asks where the money went');
  const rowText = name => page.$$eval('#mn-banks .row, #mn-wallets .row', (e, name) => { const r = e.find(x => x.querySelector('.row-title').textContent.trim() === name); return r ? r.innerText.replace(/\s+/g, ' ').trim() : ''; }, name);
  const listOf = name => page.$$eval('#mn-banks .row, #mn-wallets .row', (e, name) => { const r = e.find(x => x.querySelector('.row-title').textContent.trim() === name); return r ? r.closest('ul').id : ''; }, name);
  s = await open(browser, { data: BASE() }); page = s.page;
  await act(s, 'income'); await set(s, '#in-amt', '2500'); await set(s, '#in-n', 'Prize'); await set(s, '#in-d', '2026-12-07');
  let cs = await chips(page, '#in-w');
  ok(cs[cs.length - 1] === '+ New' && cs[cs.length - 2].replace('*', '') === 'Somewhere else' && await page.$eval('#np-box', e => e.hidden), '+ New sits beside Somewhere else', cs);
  await sact(s, 'newp');
  ok(await page.$eval('#np-box', e => !e.hidden) && (await chips(page, '#np-kind')).join('|') === '*Wallet|Gift card|Bank account' && await page.$eval('#np-ef', e => e.hidden) && await page.$('#np-name') && await page.$('#np-bal'), 'it opens Type, Name and Already in it under the choices', await chips(page, '#np-kind'));
  await sact(s, 'newp'); ok(await page.$eval('#np-box', e => e.hidden && !e.innerHTML), 'a second tap puts them away');
  await sact(s, 'newp'); await sact(s, 'npadd');
  ok(await txt(page, '#np-err') === 'Give it a name.' && (await coreOf(page)).wallets.length === 2, 'a place needs a name', await txt(page, '#np-err'));
  await set(s, '#np-name', 'Meal card'); ok(await txt(page, '#np-err') === '', 'typing clears what was said');
  await set(s, '#np-bal', '300');
  await page.press('#np-name', 'Enter'); await s.tick(400);
  c = await coreOf(page); let nw = c.wallets.find(w => w.name === 'Meal card');
  ok(nw && nw.kind === 'wallet' && nw.b === 300 && nw.t === 0 && !nw.cu && nw.e === undefined && !c.inc.length && await sheetTitle(page) === 'Money in, December', 'Enter in its fields adds the place, and not the income', [nw, c.inc.length, await sheetTitle(page)]);
  cs = await chips(page, '#in-w');
  ok(cs.indexOf('*Meal card') > -1 && cs.filter(x => x[0] === '*').length === 1 && await page.$eval('#np-box', e => e.hidden) && await page.inputValue('#in-amt') === '2500' && await page.inputValue('#in-n') === 'Prize' && await page.inputValue('#in-d') === '2026-12-07' && await txt(page, '#in-wh') === 'Its balance goes up by this amount.',
    'the new place is the one picked, and nothing typed is lost', [cs, await txt(page, '#in-wh')]);
  await sact(s, 'save');
  m = await money(s); c = await coreOf(page);
  ok(m['Meal card'] === 2800 && m.have === 24300 && c.inc[0].w === 'w:' + nw.id && await listOf('Meal card') === 'mn-wallets', 'the income goes into it whatever its date, on top of what was already in it, and Money shows it at once', m);
  ok(/Added by you/.test(await rowText('Meal card')) && /Added since ₹2,500/.test(await rowText('Meal card')) && !/Set by you|1 Jan/.test(await rowText('Meal card')), 'its row says it was added by you, and what was added since', await rowText('Meal card'));
  ok(await worth(s) === 24300, 'net worth counts it');
  // it is a wallet like any other: a spend can be paid from it
  await act(s, 'addpast'); await set(s, '#e-amt', '200'); await set(s, '#e-note', 'Lunch'); await sact(s, 'mode', 'wallet'); await sact(s, 'pick', nw.id); await sact(s, 'save');
  m = await money(s);
  ok(m['Meal card'] === 2600 && /Added by you, ₹200 paid from it since/.test(await rowText('Meal card')), 'a spend paid from it takes from it', [m['Meal card'], await rowText('Meal card')]);
  await s.reopen(); page = s.page; m = await money(s);
  ok(m['Meal card'] === 2600 && m.have === 24100, 'the same after the app is opened again', m);
  // a name already kept means that one, and no second of it
  await act(s, 'income'); await sact(s, 'where', ''); await sact(s, 'newp'); await set(s, '#np-name', '  meal   CARD '); await sact(s, 'npadd');
  ok((await coreOf(page)).wallets.length === 3 && (await chips(page, '#in-w')).indexOf('*Meal card') > -1, 'a name that is already kept picks that one, and makes no second', await chips(page, '#in-w'));
  await sact(s, 'newp'); await set(s, '#np-name', 'Never mind'); await sact(s, 'npno');
  ok(await page.$eval('#np-box', e => e.hidden) && (await coreOf(page)).wallets.length === 3, 'Cancel adds nothing');
  // a bank account kept by hand, from the same button
  await sact(s, 'newp'); await page.click('#np-kind [data-kind=bank]'); await s.tick(150); await set(s, '#np-name', 'Chit account'); await sact(s, 'npadd');
  await set(s, '#in-amt', '1000'); await set(s, '#in-n', 'Chit prize'); await sact(s, 'save');
  m = await money(s); c = await coreOf(page);
  ok(m['Chit account'] === 1000 && c.wallets.find(w => w.name === 'Chit account').kind === 'bank' && await listOf('Chit account') === 'mn-banks', 'a bank account added there is listed with the bank accounts', [m['Chit account'], await listOf('Chit account')]);
  // a balance typed in afterwards is the whole truth, as for every place
  await act(s, 'wallet', { id: nw.id }); await set(s, '#wl-bal', '1000'); await sact(s, 'save');
  m = await money(s); c = await coreOf(page);
  ok(m['Meal card'] === 1000 && c.wallets.find(w => w.id === nw.id).t > 0 && /Set by you on Thu 10 Dec/.test(await rowText('Meal card')) && !/Added since|paid from it/.test(await rowText('Meal card')), 'its balance set by hand afterwards is the whole truth from then on', await rowText('Meal card'));
  // an income entry being put right can be sent to a new place too; one the bank reported has no such choice
  await sms(s, [{ id: 'cr9', kind: 'credit', amount: 640, body: 'Rs 640 credited to A/c XX3017', counter: 'Refund desk' }]);
  await tab(s, 'spends'); await act(s, 'income'); const handId = (await coreOf(page)).inc.find(x => x.n === 'Prize').id, bankId = ((await coreOf(page)).inc.find(x => x.k) || {}).id;
  await sact(s, 'open', handId);
  ok((await chips(page, '#ii-w')).pop() === '+ New', 'an entry added by hand can be sent to a new place when it is put right', await chips(page, '#ii-w'));
  await sact(s, 'newp'); await set(s, '#np-name', 'Cash box'); await sact(s, 'npadd'); await sact(s, 'save');
  m = await money(s);
  ok(m['Cash box'] === 2500 && m['Meal card'] === 1000, 'moved there, the new place holds it', m);
  if (bankId) { await act(s, 'income'); await sact(s, 'open', bankId); ok(!(await page.$('#ii-w')) && !(await page.$('#np-box')), 'an entry the bank reported has no place to choose'); }
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // money paid back, and money borrowed
  s = await open(browser, { data: BASE(d => { d.months['2026-12'].items = [{ id: 'l1', d: '2026-12-05', t: NOW - 5 * DAY, a: 600, c: 'food', n: 'Dinner', m: 'upi', o: 1, x: 'lent', lw: 'Arun' }]; }) }); page = s.page;
  await act(s, 'owed'); await sact(s, 'open', 'l1');
  ok((await chips(page, '#ln-w')).pop() === '+ New', 'Got it back offers + New', await chips(page, '#ln-w'));
  await sact(s, 'newp'); await page.click('#np-kind [data-kind=gift]'); await s.tick(150); await set(s, '#np-name', 'Store credit'); await sact(s, 'npadd');
  ok((await chips(page, '#ln-w')).indexOf('*Store credit') > -1 && await page.inputValue('#ln-amt') === '600', 'the place added is picked, and the amount is as it was', await chips(page, '#ln-w'));
  await sact(s, 'save'); m = await money(s);
  ok(m['Store credit'] === 600 && m.have === 22100, 'what came back is in the new place', m);
  await act(s, 'owe'); await sact(s, 'add');
  ok((await chips(page, '#ow-t')).pop() === '+ New', 'Money borrowed offers + New', await chips(page, '#ow-t'));
  await set(s, '#ow-w', 'Meera'); await set(s, '#ow-a', '900'); await sact(s, 'newp'); await set(s, '#np-name', 'Loan pot'); await set(s, '#np-bal', '100'); await sact(s, 'npadd');
  ok(await page.inputValue('#ow-w') === 'Meera' && await page.inputValue('#ow-a') === '900', 'what was typed about the loan is still there');
  await sact(s, 'save'); m = await money(s);
  ok(m['Loan pot'] === 1000, 'borrowed money is in the new place, on top of what was already in it', m);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // twelve can be kept: the thirteenth is refused where it is asked for
  s = await open(browser, { data: BASE(d => { for (let i = 3; i <= 12; i++) d.core.wallets.push({ id: 'w' + i, name: 'Pot ' + i, kind: 'wallet', b: 1, t: NOW - DAY }); }) }); page = s.page;
  await act(s, 'income'); await sact(s, 'newp');
  ok(await txt(page, '#np-err') === 'Up to 12 can be kept here.' && !(await page.$('#np-name')), 'with twelve kept already, + New says so');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // asked about, a place added from a form is answered without a day it was never set on
  for (const [lang, want] of [['', /^Meal card: ₹300\.$/], ['ml', /^Meal card: ₹300\.$/], ['hi', /^Meal card: ₹300$/], ['ta', /^Meal card: ₹300$/]]) {
    s = await open(browser, { data: BASE(d => { d.core.lang = lang; d.core.wallets.push({ id: 'n1', name: 'Meal card', kind: 'wallet', b: 300, t: 0 }); }) }); page = s.page;
    await shut(s); await page.click('[data-nav=ask]'); await s.tick(400);
    await page.fill('#c-in', 'Meal card balance'); await page.click('[data-sact=send]'); await s.tick(300);
    const ans = (await page.$$eval('.msg.coach', e => e.map(x => x.textContent.trim()))).pop() || '';
    ok(want.test(ans) && !/1970|Jan|ജനു|जन|ஜன/.test(ans), (lang || 'en') + ': asked about, it is answered without a day it was never set on', ans);
    ok(!s.errs.length, (lang || 'en') + ': no errors', s.errs);
    await s.ctx.close();
  }

  console.log('13. Gift cards');
  const notes = () => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const giftNote = async () => (await notes()).find(t => /gift card/i.test(t)) || '';
  s = await open(browser, { data: BASE() }); page = s.page;
  await tab(s, 'cards'); await act(s, 'addwallet');
  ok((await page.$$eval('#wl-kind button', e => e.map(x => x.textContent.trim()))).join('|') === 'Wallet|Gift card|Bank account' && await page.$eval('#wl-ef', e => e.hidden), 'a wallet or account can be a gift card', await page.$$eval('#wl-kind button', e => e.map(x => x.textContent.trim())));
  await page.click('#wl-kind [data-kind=gift]'); await s.tick(150);
  ok(await page.$eval('#wl-ef', e => !e.hidden) && /Optional\. Home reminds you in its last 7 days\./.test(await txt(page, '#wl-ef')), 'a gift card can be given the last day it is good for', await txt(page, '#wl-ef'));
  await set(s, '#wl-name', 'Flipkart'); await set(s, '#wl-e', '2026-12-16'); await set(s, '#wl-bal', '1500'); await sact(s, 'save');
  c = await coreOf(page); let g = c.wallets.find(w => w.name === 'Flipkart'); m = await money(s);
  ok(g && g.kind === 'gift' && g.e === '2026-12-16' && g.b === 1500 && c.wallets.filter(w => w.e !== undefined).length === 1, 'it is kept as a gift card with its last day, and nothing else gains one', c.wallets);
  ok(m.Flipkart === 1500 && m.have === 23000 && await listOf('Flipkart') === 'mn-wallets' && /Gift card, valid until Wed 16 Dec 2026/.test(await rowText('Flipkart')), 'Money lists it with what it is and how long it is good for', await rowText('Flipkart'));
  ok(/In 2 bank accounts, 1 wallet and cash\. A gift card is counted too\./.test(await txt(page, '#mn-have')), 'Money you have counts it, and says so', await txt(page, '#mn-have'));
  ok(await page.$eval('#mn-wallets', e => [...e.querySelectorAll('.row')].find(r => r.querySelector('.row-title').textContent.trim() === 'Flipkart').querySelector('svg path, svg rect') !== null), 'it has an icon of its own');
  ok(await worth(s) === 23000 && /Wallets and gift cards\s*₹2,000/.test(await txt(page, '#view')), 'net worth counts it with the wallets', (await txt(page, '#view')).slice(0, 300));
  // Home, in its last week
  await tab(s, 'home');
  ok(/^A gift card is about to endFlipkart: ₹1,500 is still on it\. Its last day is Wed 16 Dec\.OKOpen it$/.test(await giftNote()), 'Home says it is in its last week while money is on it', await notes());
  await page.evaluate(() => document.querySelector('[data-act=giftopen]').click()); await s.tick(400);
  ok(await sheetTitle(page) === 'Edit Flipkart' && await page.inputValue('#wl-e') === '2026-12-16' && await page.$eval('#wl-ef', e => !e.hidden) && await page.$('[data-sact=addm]'), 'Open it shows the card, with its day and Add money');
  await tab(s, 'home'); await page.evaluate(() => document.querySelector('.callout [data-act=seenit][data-id^="gc-"]').click()); await s.tick(400);
  ok(!(await giftNote()), 'OK puts the note away'); await s.reopen(); page = s.page; ok(!(await giftNote()), 'and it stays away');
  // a new last day is a new note; far off, none; with nothing left on it, none
  await act(s, 'wallet', { id: g.id }); await set(s, '#wl-e', '2026-12-10'); await sact(s, 'save'); await tab(s, 'home');
  ok(/^A gift card ends todayFlipkart: ₹1,500 is still on it\.OKOpen it$/.test(await giftNote()), 'on its last day Home says so', await giftNote());
  await act(s, 'wallet', { id: g.id }); await set(s, '#wl-e', '2026-12-30'); await sact(s, 'save'); await tab(s, 'home');
  ok(!(await giftNote()), 'more than a week off, nothing is said');
  await act(s, 'wallet', { id: g.id }); await set(s, '#wl-e', '2026-12-13'); await sact(s, 'save');
  // paying with it
  await act(s, 'addpast'); await set(s, '#e-amt', '400'); await set(s, '#e-note', 'Shoes'); await sact(s, 'mode', 'wallet');
  ok((await page.$$eval('#e-pay .chips .chip', e => e.map(x => x.textContent.trim()))).join('|') === 'Phone wallet|Flipkart', 'Log spend offers it under Wallet', await page.$$eval('#e-pay .chips .chip', e => e.map(x => x.textContent.trim())));
  await sact(s, 'pick', g.id); await sact(s, 'save'); m = await money(s);
  ok(m.Flipkart === 1100 && m.have === 22600, 'a spend paid with it takes from it', m);
  // money put on it: income, and Add money
  await addIncome(s, 250, 'Cashback', 'w:' + g.id); await act(s, 'wallet', { id: g.id }); await sact(s, 'addm'); await set(s, '#am-a', '150'); await sact(s, 'save'); m = await money(s);
  ok(m.Flipkart === 1500, 'income and Add money put money on it', m);
  // with nothing left on it, Home has nothing to say
  await act(s, 'addpast'); await set(s, '#e-amt', '1500'); await sact(s, 'mode', 'wallet'); await sact(s, 'pick', g.id); await sact(s, 'save'); await tab(s, 'home');
  ok(!(await giftNote()) && (await money(s)).Flipkart === 0, 'with nothing left on it, nothing is said');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // past its last day: still listed, and no longer counted
  s = await open(browser, { data: BASE(d => { d.core.wallets.push({ id: 'g1', name: 'Flipkart', kind: 'gift', b: 700, t: NOW - 5 * DAY, e: '2026-12-09' }); }) }); page = s.page;
  m = await money(s);
  ok(m.Flipkart === 700 && m.have === 21500 && /Gift card, expired on Wed 9 Dec 2026, no longer counted/.test(await rowText('Flipkart')) && /In 2 bank accounts, 1 wallet and cash\.$/.test(await txt(page, '#mn-have')), 'past its last day it is still listed, and no longer counted', [m, await rowText('Flipkart'), await txt(page, '#mn-have')]);
  ok(await worth(s) === 21500 && /Wallets\s*₹500/.test(await txt(page, '#view')), 'nor in net worth');
  await tab(s, 'home'); ok(!(await giftNote()), 'and Home says nothing of it');
  await act(s, 'wallet', { id: 'g1' }); await set(s, '#wl-e', ''); await sact(s, 'save'); m = await money(s); c = await coreOf(page);
  ok(m.have === 22200 && c.wallets.find(w => w.id === 'g1').e === undefined && /Gift card(?!,)/.test(await rowText('Flipkart')), 'with its day taken off it counts again', [m.have, await rowText('Flipkart')]);
  // changed to a wallet, it keeps no day
  await act(s, 'wallet', { id: 'g1' }); await set(s, '#wl-e', '2026-12-25'); await page.click('#wl-kind [data-kind=wallet]'); await s.tick(150); await sact(s, 'save'); c = await coreOf(page);
  ok(c.wallets.find(w => w.id === 'g1').kind === 'wallet' && c.wallets.find(w => w.id === 'g1').e === undefined && !/Gift card/.test(await rowText('Flipkart')), 'turned into a wallet, it keeps no day');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // only gift cards to pay from: the way of paying is called that; and what Money says with nothing else
  s = await open(browser, { data: BASE(d => { d.core.wallets = [{ id: 'g1', name: 'Flipkart', kind: 'gift', b: 700, t: NOW - DAY }]; }) }); page = s.page;
  await act(s, 'addpast');
  ok((await page.$$eval('#e-pay .seg3 button', e => e.map(x => x.textContent.trim()))).pop() === 'Gift card', 'with only gift cards to pay from, the way of paying is called Gift card', await page.$$eval('#e-pay .seg3 button', e => e.map(x => x.textContent.trim())));
  await set(s, '#e-amt', '100'); await sact(s, 'mode', 'wallet'); await sact(s, 'save'); m = await money(s);
  const haveLine = await txt(page, '#mn-have'); await worth(s); const worthText = await txt(page, '#view');
  ok(m.Flipkart === 600 && /In 1 bank account and cash\. A gift card is counted too\./.test(haveLine) && /Gift cards\s*₹600/.test(worthText), 'and the spend takes from the card, which Money and net worth name as a gift card', [m, haveLine, worthText.slice(0, 260)]);
  await s.ctx.close();
  s = await open(browser, { data: BASE(d => { d.core.accts = {}; d.core.cash = { base: 0, at: 0 }; d.core.wallets = [{ id: 'g1', name: 'Flipkart', kind: 'gift', b: 700, t: NOW - DAY }, { id: 'g2', name: 'Myntra', kind: 'gift', b: 300, t: NOW - DAY }]; }) }); page = s.page;
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' });
  ok(/Money you have\s*₹1,000\s*On gift cards\./.test(await txt(page, '#mn-have')), 'with nothing but gift cards, Money says where it is', await txt(page, '#mn-have'));
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // from the form: a gift card with its last day; a day already past is refused
  s = await open(browser, { data: BASE() }); page = s.page;
  await act(s, 'income'); await set(s, '#in-amt', '2000'); await set(s, '#in-n', 'Birthday gift'); await sact(s, 'newp'); await page.click('#np-kind [data-kind=gift]'); await s.tick(150);
  ok(await page.$eval('#np-ef', e => !e.hidden), 'a gift card added from the form can have its last day too');
  await set(s, '#np-name', 'Bookshop'); await set(s, '#np-e', '2026-12-01'); await sact(s, 'npadd');
  ok(await txt(page, '#np-err') === 'Pick today or a later date.' && (await coreOf(page)).wallets.length === 2, 'a last day already past is refused', await txt(page, '#np-err'));
  await set(s, '#np-e', '2026-12-12'); await sact(s, 'npadd'); await sact(s, 'save');
  c = await coreOf(page); g = c.wallets.find(w => w.name === 'Bookshop'); m = await money(s);
  ok(g && g.kind === 'gift' && g.e === '2026-12-12' && g.t === 0 && m.Bookshop === 2000 && /Gift card, valid until Sat 12 Dec 2026/.test(await rowText('Bookshop')), 'the gift it came as is on the card', [g, m.Bookshop]);
  await tab(s, 'home'); ok(/^A gift card is about to endBookshop: ₹2,000 is still on it\. Its last day is Sat 12 Dec\./.test(await giftNote()), 'and Home will say when it is about to end', await giftNote());
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // what is stored: a kind that is not one becomes a wallet; a last day is kept for a gift card only, and only a real date
  s = await open(browser, { data: BASE(d => { d.core.wallets = [{ id: 'a1', name: 'Odd', kind: '<b>', b: 10, t: NOW - DAY, e: '2026-12-20' }, { id: 'a2', name: 'Card', kind: 'gift', b: 20, t: NOW - DAY, e: 'soon' }, { id: 'a3', name: 'Good', kind: 'gift', b: 30, t: NOW - DAY, e: '2027-01-31' }]; }) }); page = s.page;
  await tab(s, 'cards'); await act(s, 'wallet', { id: 'a1' }); await sact(s, 'save'); c = await coreOf(page);
  ok(c.wallets[0].kind === 'wallet' && c.wallets[0].e === undefined && c.wallets[1].kind === 'gift' && c.wallets[1].e === undefined && c.wallets[2].e === '2027-01-31', 'what is stored is read with care', c.wallets);
  ok(/Gift card, valid until Sun 31 Jan 2027/.test(await rowText('Good')) && /Gift card$|Gift card Set/.test((await rowText('Card')).replace(/ ₹.*$/, '')), 'a card with no real day simply has none', [await rowText('Good'), await rowText('Card')]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'ALL 1.64 CHECKS PASSED');
  process.exit(failed ? 1 : 0);
})();
