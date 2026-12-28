// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.64: two things put right that the review of 1.63 found.
//  - the update changes no figure
//  - a loan noted by hand as income into an account becomes the bank's entry once its loan message is matched to it, so a later
//    credit of the same amount gets an entry of its own
//  - what is carried beside a set balance is read back as it was written: the third decimal of KWD, OMR and BHD is kept
//  - what someone coming from 1.63 is told, in four languages on a 320 px phone at the largest text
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

// the income entries the Income sheet lists
const incRows = async s => { await act(s, 'income'); const r = await s.page.$$eval('#in-list li .row-title', e => e.map(x => x.textContent.trim())); await shut(s); return r; };
// something that saves the core without touching a wallet or cash: a note added to the list of income, somewhere else
const stir = s => addIncome(s, 1, 'Coin found', '');

(async () => {
  const browser = await chromium.launch();
  let s, page, m, c;

  console.log('1. The update changes no figure');
  {
    const old = JSON.parse(require('./sweep-data.js')(NOW)); old.core.ver = '1.63';
    s = await open(browser, { data: old }); page = s.page;
    c = await coreOf(page);
    ok(Object.keys(old.core.accts).every(k => c.accts[k].b === old.core.accts[k].b && !c.accts[k].hd), 'each bank account holds what it held', c.accts);
    ok(c.wallets.every((w, i) => w.b === old.core.wallets[i].b && w.t === old.core.wallets[i].t) && c.cash.base === old.core.cash.base && c.cash.at === old.core.cash.at, 'each wallet and cash in hand are as they were set', [c.wallets, c.cash]);
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
    // what 1.63 kept: something carried beside a wallet and beside cash, a loan settled against money borrowed, and a loan noted as income whose place 1.63 cleared
    s = await open(browser, { data: BASE(d => { d.core.ver = '1.63'; d.core.wallets[0].c = -200.5; d.core.cash.c = 150.25;
      d.core.inc = [{ id: 'g1', d: '2026-12-08', a: 20000, n: 'Gold loan', w: '', at: NOW - 2 * DAY }];
      d.core.x.owe = [{ id: 'o1', w: 'Bank', a: 5000, d: '2026-12-09', by: '', n: '', pay: [], to: 'a:3017', at: NOW - DAY, sk: 'old-ln' }]; }) }); page = s.page;
    m = await money(s); await stir(s); c = await coreOf(page);
    ok(m['Phone wallet'] === 299.5 && m['Cash in hand'] === 1150.25 && m[KB] === 12000, 'balances kept by 1.63 read the same in 1.64', m);
    ok(c.wallets[0].c === -200.5 && c.cash.c === 150.25 && c.wallets[0].b === 500 && c.cash.base === 1000, 'what was carried is saved back as it was', [c.wallets[0], c.cash]);
    ok(c.inc.some(x => x.id === 'g1' && !x.k && !x.w) && c.x.owe[0].sk === 'old-ln', 'entries of 1.63 are left as they are', [c.inc, c.x.owe]);
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
  }

  console.log('2. A loan noted as income, and a later credit of the same amount');
  for (const later of [false, true]) {
    const tag = (later ? 'the next day' : 'the same day') + ': ';
    s = await open(browser, { data: BASE() }); page = s.page;
    await addIncome(s, 20000, 'Gold loan', 'a:3017');
    ok((await coreOf(page)).accts['3017'].b === 32000, tag + 'a loan noted as income into the account is in it at once');
    await sms(s, [{ k: 'ln1', type: 'credit', loan: true, a: 20000, who: 'KERALA BANK', body: 'Gold loan of Rs 20000 credited to a/c XX3017' }]);
    c = await coreOf(page);
    ok(c.accts['3017'].b === 32000 && !c.accts['3017'].hd, tag + 'the bank’s loan message counts it once', c.accts['3017']);
    ok(c.inc.length === 1 && c.inc[0].n === 'Gold loan' && c.inc[0].k === 'ln1' && c.inc[0].i === '3017' && !c.inc[0].w, tag + 'the entry is that message’s entry now: it keeps its name and names the account', c.inc);
    if (later) await s.tick(DAY);
    await sms(s, [{ k: 'cr1', type: 'credit', a: 20000, who: 'ACME TRADERS', body: 'Rs 20000 credited to a/c XX3017 from ACME TRADERS' }]);
    c = await coreOf(page);
    ok(c.inc.length === 2 && c.inc.some(x => x.k === 'ln1' && x.n === 'Gold loan') && c.inc.some(x => x.k === 'cr1' && x.n !== 'Gold loan'), tag + 'another credit of the same amount gets an entry of its own', c.inc.map(x => [x.n, x.k, x.d]));
    ok(c.accts['3017'].b === 52000, tag + 'and the account holds both', c.accts['3017'].b);
    const rows = await incRows(s);
    ok(rows.length === 2 && rows.includes('Gold loan'), tag + 'the Income sheet lists both', rows);
    // read again, the same messages change nothing
    await sms(s, [{ k: 'ln1', type: 'credit', loan: true, a: 20000, who: 'KERALA BANK', body: 'Gold loan of Rs 20000 credited to a/c XX3017' }, { k: 'cr1', type: 'credit', a: 20000, who: 'ACME TRADERS', body: 'Rs 20000 credited to a/c XX3017 from ACME TRADERS' }]);
    c = await coreOf(page);
    ok(c.inc.length === 2 && c.accts['3017'].b === 52000, tag + 'the same messages read again change nothing', [c.inc.length, c.accts['3017'].b]);
    ok(!s.errs.length, tag + 'no errors', s.errs);
    await s.ctx.close();
  }
  // money borrowed (not income) is settled as before, and an ordinary credit after it is income of its own
  s = await open(browser, { data: BASE() }); page = s.page;
  await act(s, 'owe'); await sact(s, 'add'); await set(s, '#ow-w', 'Kerala Bank loan'); await set(s, '#ow-a', '9000'); await sact(s, 'where', 'a:3017'); await sact(s, 'save'); await shut(s);
  await sms(s, [{ k: 'ln2', type: 'credit', loan: true, a: 9000, who: 'KERALA BANK', body: 'Loan of Rs 9000 disbursed to a/c XX3017' }]);
  await sms(s, [{ k: 'cr2', type: 'credit', a: 9000, who: 'ACME TRADERS', body: 'Rs 9000 credited to a/c XX3017 from ACME TRADERS' }]);
  c = await coreOf(page);
  ok(c.x.owe[0].sk === 'ln2' && c.inc.length === 1 && c.inc[0].k === 'cr2' && c.accts['3017'].b === 30000, 'money borrowed is settled by the loan message as before; a later credit is income of its own', [c.x.owe[0].sk, c.inc, c.accts['3017'].b]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('3. What is carried beside a balance keeps three decimals');
  // a currency with three decimals: a wallet set to 5.500 with 0.125 carried out of it, cash counted at 10.000 with 0.375 carried in
  const KWD = f => BASE(d => { d.core.cur = 'KWD'; d.core.wallets[0].b = 5.5; d.core.wallets[0].c = -0.125; d.core.cash.base = 10; d.core.cash.c = 0.375; if (f) f(d); });
  s = await open(browser, { data: KWD() }); page = s.page;
  m = await money(s);
  ok(m['Phone wallet'] === 5.375 && m['Cash in hand'] === 10.375, 'the figures count the carried fils', m);
  await stir(s); c = await coreOf(page);
  ok(c.cur === 'KWD' && c.wallets[0].c === -0.125 && c.cash.c === 0.375, 'saved again, the third decimal is still there', [c.wallets[0], c.cash]);
  await s.reopen(); m = await money(s); c = await coreOf(page);
  ok(m['Phone wallet'] === 5.375 && m['Cash in hand'] === 10.375, 'and read back, the figures are the same to the fils', m);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // the fold itself, in that currency: a full list whose oldest move took 0.125 out of the wallet into cash
  s = await open(browser, { data: KWD(d => { delete d.core.wallets[0].c; delete d.core.cash.c;
    d.core.x.mv = [{ id: 'mv0', k: 'add', t: NOW - DAY + 9000, d: '2026-12-09', a: 0.125, to: 'cash', f: 'w:w1' }];
    for (let i = 1; i < 400; i++) d.core.x.mv.push({ id: 'mv' + i, k: 'add', t: NOW - 7200000 + i * 1000, d: '2026-12-10', a: 0.001, to: 'w:w2', f: '' }); }) }); page = s.page;
  m = await money(s);
  ok(m['Phone wallet'] === 5.375 && m['Cash in hand'] === 10.125 && m['Co-op bank'] === 8000.399, 'with the list full: 5.500 − 0.125 in the wallet, 10.000 + 0.125 in cash', m);
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' }); await act(s, 'wallet', { id: 'w2' }); await sact(s, 'addm'); await set(s, '#am-a', '0.050'); await sact(s, 'save'); await shut(s);
  c = await coreOf(page);
  ok(c.x.mv.length === 400 && !c.x.mv.some(x => x.id === 'mv0') && c.wallets[0].c === -0.125 && c.cash.c === 0.125, 'the oldest move is dropped and carried to the fils', [c.x.mv.length, c.wallets[0], c.cash]);
  await s.reopen(); m = await money(s); c = await coreOf(page);
  ok(m['Phone wallet'] === 5.375 && m['Cash in hand'] === 10.125 && m['Co-op bank'] === 8000.449, 'read back, nothing has moved by a fils', m);
  await stir(s); c = await coreOf(page);
  ok(c.wallets[0].c === -0.125 && c.cash.c === 0.125, 'and it is saved again as it was', [c.wallets[0].c, c.cash.c]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // odd stored values do no harm
  s = await open(browser, { data: BASE(d => { d.core.wallets[0].c = 'x'; d.core.wallets[1].c = 0; d.core.cash.c = null; }) }); page = s.page;
  m = await money(s); await stir(s); c = await coreOf(page);
  ok(m['Phone wallet'] === 500 && m['Co-op bank'] === 8000 && m['Cash in hand'] === 1000 && c.wallets[0].c === undefined && c.wallets[1].c === undefined && c.cash.c === undefined, 'a carried value that is not a number, or is nothing, is ignored and not kept', [m, c.wallets.map(w => w.c), c.cash]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('4. Told once, in four languages on a small phone at the largest text');
  const news = async (from, lang, w) => { const s2 = await open(browser, { w: w || 360, data: BASE(d => { d.core.ver = from; if (lang) { d.core.lang = lang; d.core.tz = 2; } }) });
    const call = (await s2.page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).find(t => /1\.64/.test(t)) || '';
    await act(s2, 'whatsnew'); await s2.tick(200);
    const list = await s2.page.$$eval('#wn-list .row-title', e => e.map(x => x.textContent.trim())), body = await s2.page.$$eval('#wn-list .row-meta', e => e.map(x => x.textContent.trim()));
    const over = await s2.page.evaluate(() => { const p = document.querySelector('.sheet-panel'); return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, p ? p.scrollWidth - p.clientWidth : 0); });
    const errs = s2.errs.slice(); await s2.ctx.close(); return { call, list, body, over, errs }; };
  let n = await news('1.63');
  ok(/^New in 1\.64Two more fixes for balances you keep by hand\./.test(n.call), 'someone coming from 1.63 is told on Home what is new', n.call);
  ok(JSON.stringify(n.list) === JSON.stringify(['Two more fixes for balances']) && /loan you noted as income/.test(n.body[0]) && /three decimals/.test(n.body[0]), 'What’s new lists the one thing of 1.64 and nothing older', [n.list, n.body]);
  n = await news('1.62');
  ok(n.list.length === 2 && n.list[1] === 'Balances kept by hand, put right' && /Four fixes for balances you keep by hand\./.test(n.call), 'someone coming from 1.62 also sees the one thing of 1.63', [n.list, n.call]);
  n = await news('1.61');
  ok(n.list.length === 6 && n.list[2] === 'Income goes where you put it', 'and from 1.61 the four of 1.62 as well', n.list);
  for (const lang of ['ml', 'hi', 'ta']) {
    n = await news('1.63', lang, 320);
    ok(n.list.length === 1 && !/[A-Za-z]{3,}/.test(n.list[0] + n.body[0]) && n.body[0].length > 80, lang + ': What’s new is in the language of the screens', [n.list, n.body]);
    ok(n.call && !/[A-Za-z]{3,}/.test(n.call.replace(/Uruppika/g, '')), lang + ': and so is the note on Home', n.call);
    ok(n.over <= 0 && !n.errs.length, lang + ': nothing is wider than a 320 px screen at the largest text', [n.over, n.errs]);
  }
  n = await news('1.63', '', 320);
  ok(n.over <= 0, 'en: nothing is wider than a 320 px screen', n.over);
  s = await open(browser, { data: BASE() }); page = s.page;
  ok(!(await page.$$eval('.callout', e => e.map(x => x.textContent))).some(t => /New in 1\.64/.test(t)), 'someone already on 1.64 is not told again');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'ALL 1.64 CHECKS PASSED');
  process.exit(failed ? 1 : 0);
})();
