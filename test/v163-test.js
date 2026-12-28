// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.64: four things put right in how balances noted by hand are kept.
//  - the update changes no figure
//  - a loan the bank pays out, for money already noted by hand as put into that account, is counted once
//  - a spend that names the account it was paid from goes on taking from it when a payment app's notification, a card's message or
//    a message that names no account is joined to it; only that account's own message speaks for it. It is not joined to another
//    account's message; a part split off it, or someone's share of it, does not take from the account a second time
//  - a spend and the account it moves are saved in one write
//  - an entry dropped from a full list of moves keeps its sign: money that left a wallet or cash does not come back
//  - what someone coming from 1.62 is told, in four languages on a 320 px phone at the largest text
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

// a payment app's notification that has just been read
const notif = async (s, n) => { await s.tick(12000); await s.page.evaluate(n => { window.__st.notifs.push(Object.assign({ ts: Date.now() - 2000, app: 'Google Pay' }, n)); window.__persist(); window.TP.onLate(); }, n); await s.tick(6500); };
// a spend logged by hand from the form, saying which bank account it left
const spend = async (s, amt, note, from) => { await act(s, 'addpast'); await set(s, '#e-amt', String(amt)); await set(s, '#e-note', note); await set(s, '#e-date', '2026-12-10'); if (from) await sact(s, 'payfrom', from); await sact(s, 'save'); await shut(s); };
// a part of a spend taken out into another category
const split = async (s, id, amt) => { await tab(s, 'spends'); await act(s, 'edit', { id }); await sact(s, 'split'); await set(s, '#sp-a', String(amt)); await s.page.click('#sp-chips .chip'); await s.tick(200); await sact(s, 'add'); await sact(s, 'go'); await shut(s); };
// a second account the bank keeps, with a balance it has stated
const CITY = d => { d.core.accts['5824'] = { b: 4000, t: NOW - 2 * DAY, x: NOW - 2 * DAY, b0: 4000, d: [], bk: 'City Bank' }; };

(async () => {
  const browser = await chromium.launch();
  let s, page, m, c, its;

  console.log('1. The update changes no figure');
  {
    const old = JSON.parse(require('./sweep-data.js')(NOW)); old.core.ver = '1.62';
    s = await open(browser, { data: old }); page = s.page;
    c = await coreOf(page);
    ok(Object.keys(old.core.accts).every(k => c.accts[k].b === old.core.accts[k].b && !c.accts[k].hd), 'each bank account holds what it held', c.accts);
    ok(c.wallets.length === old.core.wallets.length && c.wallets.every((w, i) => w.b === old.core.wallets[i].b && w.t === old.core.wallets[i].t && w.c === undefined), 'each wallet is as it was set, with nothing carried beside it', c.wallets);
    ok(c.cash.base === old.core.cash.base && c.cash.at === old.core.cash.at && c.cash.c === undefined, 'cash in hand is as it was counted', c.cash);
    m = await money(s);
    ok(m['Salary account'] === old.core.accts['4821'].b, 'the Money screen shows the account as before', m);
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
    // what 1.62 kept: a spend logged by hand from an account, already joined to that account's own message; one not joined; an income, money borrowed and a move
    const kept = () => BASE(d => { d.core.ver = '1.62'; d.core.accts['3017'].d = [[NOW - 3600000, -250]]; d.core.accts['3017'].b = 11750; d.core.accts['3017'].t = NOW - 3600000;
      d.months['2026-12'].items = [{ id: 'j1', d: '2026-12-10', t: NOW - 3700000, a: 250, c: 'grocery', n: 'Groceries', m: 'upi', pf: 'a:3017', s: 'old1', i: '3017', w: 'BIG STORE' },
        { id: 'j2', d: '2026-12-10', t: NOW - 3000000, a: 120, c: 'food', n: 'Tea', m: 'upi', pf: 'w:w2' }];
      d.core.inc = [{ id: 'i1', d: '2026-12-09', a: 700, n: 'Tuition', w: 'w:w1', at: NOW - DAY }];
      d.core.x.owe = [{ id: 'o1', w: 'Rahul', a: 400, d: '2026-12-10', by: '', n: '', pay: [], to: 'cash', at: NOW - 5000 }];
      d.core.x.mv = [{ id: 'm1', k: 'add', t: NOW - 4000, d: '2026-12-10', a: 300, to: 'w:w1', f: 'w:w2' }]; });
    s = await open(browser, { data: kept() }); page = s.page;
    m = await money(s); c = await coreOf(page);
    ok(m[KB] === 11750 && m['Co-op bank'] === 8000 - 120 - 300 && m['Phone wallet'] === 500 + 700 + 300 && m['Cash in hand'] === 1400, 'balances kept by 1.62 read the same in 1.64', m);
    ok(!c.accts['3017'].hd && c.ver === '1.62', 'and the account the bank keeps is not moved a second time', c.accts['3017']);
    ok(!s.errs.length, 'no errors', s.errs);
    await s.ctx.close();
  }

  console.log('2. A loan the bank pays out, already noted by hand');
  for (const stated of [false, true]) {
    const tag = (stated ? 'with' : 'without') + ' the balance stated: ';
    s = await open(browser, { data: BASE() }); page = s.page;
    await act(s, 'owe'); await sact(s, 'add'); await set(s, '#ow-w', 'Kerala Bank loan'); await set(s, '#ow-a', '50000'); await sact(s, 'where', 'a:3017'); await sact(s, 'save'); await shut(s);
    ok((await coreOf(page)).accts['3017'].b === 62000, tag + 'money borrowed into the account is in it at once');
    await sms(s, [{ k: 'ln1', type: 'credit', loan: true, a: 50000, who: 'KERALA BANK', bal: stated ? 62000 : null, body: 'Loan amount of Rs 50000 disbursed to a/c XX3017' + (stated ? '. Avl bal Rs 62000' : '') }]);
    c = await coreOf(page);
    ok(c.accts['3017'].b === 62000, tag + 'the bank’s loan message does not add it a second time', c.accts['3017']);
    ok(c.x.owe.length === 1 && c.x.owe[0].sk === 'ln1' && !c.accts['3017'].hd, tag + 'it settles the note: what is owed stays, and no longer moves the account', [c.x.owe[0], c.accts['3017'].hd]);
    ok(!c.inc.length && c.al.some(a => a.t === 'loan' && a.a === 50000), tag + 'it is still not income, and Home still says a loan came in', [c.inc, c.al]);
    ok((await money(s))[KB] === 62000 && !s.errs.length, tag + 'the Money screen agrees', await money(s));
    await s.ctx.close();
  }
  // noted as income into the account instead
  s = await open(browser, { data: BASE() }); page = s.page;
  await addIncome(s, 20000, 'Gold loan', 'a:3017');
  ok((await coreOf(page)).accts['3017'].b === 32000, 'a loan noted as income into the account is in it at once');
  await sms(s, [{ k: 'ln2', type: 'credit', loan: true, a: 20000, who: 'KERALA BANK', body: 'Gold loan of Rs 20000 credited to a/c XX3017' }]);
  c = await coreOf(page);
  ok(c.accts['3017'].b === 32000 && c.inc.length === 1 && c.inc[0].n === 'Gold loan' && !c.inc[0].w && c.inc[0].k === 'ln2', 'the bank’s loan message counts it once: the entry stays, as that message’s entry, and moves nothing', [c.accts['3017'].b, c.inc]);
  await s.ctx.close();
  // an entry with no place moves nothing, so the message alone raises the account; a note of another amount, or for another place, is left alone
  s = await open(browser, { data: BASE(d => { d.core.inc = [{ id: 'h1', d: '2026-12-10', a: 7000, n: 'Loan from the bank', w: '', at: NOW - 60000 }];
    d.core.x.owe = [{ id: 'o1', w: 'Bank', a: 6500, d: '2026-12-10', by: '', n: '', pay: [], to: 'a:3017', at: NOW - 60000 }, { id: 'o2', w: 'Uncle', a: 7000, d: '2026-12-10', by: '', n: '', pay: [], to: 'cash', at: NOW - 60000 }]; }) }); page = s.page;
  ok((await coreOf(page)).accts['3017'].b === 18500, 'before the message: the account is up by the 6,500 borrowed into it');
  await sms(s, [{ k: 'ln3', type: 'credit', loan: true, a: 7000, who: 'KERALA BANK', body: 'Loan of Rs 7000 disbursed to a/c XX3017' }]);
  c = await coreOf(page);
  ok(c.accts['3017'].b === 25500 && !c.x.owe[0].sk && !c.x.owe[1].sk && c.inc.length === 1 && !c.inc[0].k, 'a loan message matching no note for that account is added by itself, and settles nothing', [c.accts['3017'].b, c.x.owe.map(o => o.sk), c.inc]);
  ok((await money(s))['Cash in hand'] === 8000, 'money borrowed into cash is untouched by it');
  // and a loan nobody noted is as before
  await sms(s, [{ k: 'ln4', type: 'credit', loan: true, a: 900, who: 'KERALA BANK', body: 'Loan of Rs 900 disbursed to a/c XX3017' }]);
  c = await coreOf(page);
  ok(c.accts['3017'].b === 26400 && c.inc.length === 1, 'a loan nobody noted raises the account once and is not income', c.accts['3017'].b);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('3. A spend that names its account, and the messages joined to it');
  // paid from an account kept by hand: a payment app's notification is matched to it
  s = await open(browser, { data: BASE() }); page = s.page;
  await spend(s, 120, 'Tea and snacks', 'w:w2');
  ok((await money(s))['Co-op bank'] === 7880, 'a spend from an account kept by hand lowers it');
  await notif(s, { k: 'n1', a: 120, who: 'Tea Point', raw: 'You paid ₹120.00 to Tea Point' });
  its = await items(page); m = await money(s);
  ok(its.length === 1 && its[0].s === 'n1' && its[0].nt === 1 && its[0].pf === 'w:w2', 'the payment app’s notification is matched to it: still one spend', its.map(i => [i.n, i.s, i.pf]));
  ok(m['Co-op bank'] === 7880, 'and the account does not get its money back', m);
  await tab(s, 'cards'); await act(s, 'wallet', { id: 'w2' });
  ok(/Tea and snacks/.test(await txt(page, '#pl-rows')), 'the account’s own sheet still lists the spend', await txt(page, '#sheet-body'));
  await shut(s);
  // the bank's message for another account, of the same amount that day, is another payment
  await sms(s, [{ k: 'd1', type: 'spend', a: 120, who: 'TEA POINT', body: 'Rs 120 debited from a/c XX3017 to TEA POINT' }]);
  its = await items(page); m = await money(s);
  ok(its.length === 2 && its.some(i => i.s === 'd1' && !i.pf) && its.some(i => i.s === 'n1' && !i.q), 'a message from another account, whose balance the bank states, is not joined to it: it is its own spend', its.map(i => [i.n, i.s, i.q, i.pf]));
  ok(m['Co-op bank'] === 7880 && m[KB] === 11880, 'each account is down by its own spend', m);
  // read from two places within three hours: Home asks whether they were one payment
  await tab(s, 'home');
  const dup = await page.$$eval('.callout', e => e.filter(x => x.querySelector('[data-act=dupone]')).map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(dup.length === 1 && /₹120 to .* may be logged twice/.test(dup[0]), 'Home asks whether the two were one payment', dup);
  await page.evaluate(() => document.querySelector('.callout [data-act=dupone]').click()); await s.tick(500);   // the notice may be in the folded list
  its = await items(page); m = await money(s);
  ok(its.length === 1 && its[0].n === 'Tea and snacks' && !its[0].pf && its[0].i === '3017', '“Keep one” says they were: the bank’s message says which account it left, so the spend no longer names another', its.map(i => [i.n, i.s, i.i, i.pf]));
  ok(m['Co-op bank'] === 8000 && m[KB] === 11880, 'the account kept by hand gets its money back, and the bank’s account stays down once', m);
  await undo(s); its = await items(page); m = await money(s);
  ok(its.length === 2 && m['Co-op bank'] === 7880 && m[KB] === 11880, 'Undo puts both back as they were', [its.map(i => [i.n, i.pf]), m]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // without a notification in between, the same holds
  s = await open(browser, { data: BASE() }); page = s.page;
  await spend(s, 500, 'Rice', 'w:w2');
  await sms(s, [{ k: 'd2', type: 'spend', a: 500, who: 'BIG STORE', body: 'Rs 500 debited from a/c XX3017 to BIG STORE' }]);
  its = await items(page); m = await money(s);
  ok(its.length === 2 && !its.find(i => i.n === 'Rice').s && m['Co-op bank'] === 7500 && m[KB] === 11500, 'a spend from an account kept by hand and another account’s message are two payments', [its.map(i => [i.n, i.s]), m]);
  // a card's message names no account: it is the same payment, and the account kept by hand stays down
  await spend(s, 340, 'Medicines', 'w:w2');
  await sms(s, [{ k: 'd3', type: 'spend', a: 340, who: 'PHARMACY', ik: 'card', id: '2222', mode: 'card', body: 'Rs 340 spent on your debit card XX2222 at PHARMACY' }]);
  its = await items(page); m = await money(s);
  ok(its.filter(i => i.a === 340).length === 1 && its.find(i => i.a === 340).s === 'd3' && its.find(i => i.a === 340).pf === 'w:w2', 'a card’s message is joined to it', its.filter(i => i.a === 340).map(i => [i.n, i.s, i.pf]));
  ok(m['Co-op bank'] === 7160, 'and the account kept by hand stays down by it', m);
  // the message of an account whose balance the bank never states (the same account, kept by hand) is joined too
  await spend(s, 75, 'Bus pass', 'w:w2');
  await sms(s, [{ k: 'd4', type: 'spend', a: 75, who: 'KSRTC', id: '9152', bk: 'Town Bank', from: 'VM-TOWNBK', body: 'Rs 75 debited from a/c XX9152 to KSRTC' }]);
  its = await items(page); m = await money(s);
  ok(its.filter(i => i.a === 75).length === 1 && its.find(i => i.a === 75).s === 'd4' && m['Co-op bank'] === 7085, 'a message from an account whose balance was never stated is joined, and the account kept by hand stays down', [its.filter(i => i.a === 75).map(i => [i.n, i.s]), m]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // paid from the account the bank keeps
  s = await open(browser, { data: BASE(CITY) }); page = s.page;
  await spend(s, 250, 'Groceries', 'a:3017');
  ok((await coreOf(page)).accts['3017'].b === 11750, 'a spend from the account the bank keeps lowers it at once');
  await notif(s, { k: 'n2', a: 250, who: 'Big Store', raw: 'You paid ₹250.00 to Big Store' });
  ok((await coreOf(page)).accts['3017'].b === 11750 && (await items(page))[0].s === 'n2', 'a notification matched to it leaves the account down: it speaks for no account', (await coreOf(page)).accts['3017']);
  await sms(s, [{ k: 'd5', type: 'spend', a: 250, who: 'BIG STORE', body: 'Rs 250 debited from a/c XX3017 to BIG STORE' }]);
  c = await coreOf(page); its = await items(page);
  ok(its.length === 1 && its[0].q === 'd5' && its[0].i === '3017', 'the account’s own message is then joined to the same spend', its.map(i => [i.n, i.s, i.q, i.i]));
  ok(c.accts['3017'].b === 11750 && !c.accts['3017'].hd, 'and from then on speaks for the account: down once, not twice', c.accts['3017']);
  // another account's message is another payment
  await spend(s, 90, 'Milk', 'a:3017');
  await sms(s, [{ k: 'd6', type: 'spend', a: 90, who: 'DAIRY', id: '5824', bk: 'City Bank', from: 'VM-CITYBK', body: 'Rs 90 debited from a/c XX5824 to DAIRY' }]);
  c = await coreOf(page); its = await items(page);
  ok(its.filter(i => i.a === 90).length === 2 && !its.find(i => i.n === 'Milk').s, 'a spend that names one account is not joined to another account’s message', its.filter(i => i.a === 90).map(i => [i.n, i.s, i.pf]));
  ok(c.accts['3017'].b === 11660 && c.accts['5824'].b === 3910, 'each account is down by its own', [c.accts['3017'].b, c.accts['5824'].b]);
  // then its own message comes, minutes later, and is joined
  await s.tick(200000);
  await sms(s, [{ k: 'd7', type: 'spend', a: 90, who: 'MILK BOOTH', body: 'Rs 90 debited from a/c XX3017 to MILK BOOTH' }]);
  c = await coreOf(page); its = await items(page);
  ok(its.filter(i => i.a === 90).length === 2 && its.find(i => i.n === 'Milk').s === 'd7' && c.accts['3017'].b === 11660, 'its own account’s message is joined to it, and the account is down once', [its.filter(i => i.a === 90).map(i => [i.n, i.s]), c.accts['3017'].b]);
  // a debit card's message for a spend that names the account
  await spend(s, 610, 'Shoes', 'a:3017');
  await sms(s, [{ k: 'd8', type: 'spend', a: 610, who: 'SHOE MART', ik: 'card', id: '2222', mode: 'card', body: 'Rs 610 spent on your debit card XX2222 at SHOE MART' }]);
  c = await coreOf(page); its = await items(page);
  ok(its.filter(i => i.a === 610).length === 1 && its.find(i => i.a === 610).s === 'd8' && c.accts['3017'].b === 11050, 'joined to a card’s message, which moves no account, the spend goes on taking from the account it names', [its.filter(i => i.a === 610).map(i => [i.n, i.s]), c.accts['3017'].b]);
  // the next balance the bank states is the whole truth
  await sms(s, [{ k: 'd9', type: 'spend', a: 40, who: 'CAFE', bal: 11010, body: 'Rs 40 debited from a/c XX3017 to CAFE. Avl bal Rs 11010' }]);
  c = await coreOf(page);
  ok(c.accts['3017'].b === 11010 && !c.accts['3017'].hd && !c.al.some(a => a.t === 'gap'), 'and the next balance the bank states sets the figure, with nothing said to be missing', [c.accts['3017'], c.al]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // a part split off, and someone's share
  s = await open(browser, { data: BASE() }); page = s.page;
  await spend(s, 600, 'Dinner', 'a:3017');
  await sms(s, [{ k: 'd10', type: 'spend', a: 600, who: 'HOTEL', body: 'Rs 600 debited from a/c XX3017 to HOTEL' }]);
  its = await items(page); const din = its.find(i => i.a === 600);
  ok(din && din.s === 'd10' && (await coreOf(page)).accts['3017'].b === 11400, 'a spend joined to its own account’s message: the account is down once');
  await tab(s, 'spends'); await act(s, 'edit', { id: din.id }); await sact(s, 'lend'); await set(s, '#e-lw', 'Arun'); await set(s, '#e-la', '200'); await sact(s, 'save'); await shut(s);
  its = await items(page); c = await coreOf(page);
  ok(its.length === 2 && its.some(i => i.x === 'lent' && i.a === 200 && !i.pf) && its.some(i => i.s === 'd10' && i.a === 400), 'someone’s share of it is a new entry that names no account', its.map(i => [i.a, i.x, i.pf, i.s]));
  ok(c.accts['3017'].b === 11400, 'so the account is not lowered a second time', c.accts['3017']);
  await split(s, din.id, 150);
  its = await items(page); c = await coreOf(page);
  ok(its.length === 3 && its.some(i => i.a === 150 && i.sg && !i.pf && !i.s) && its.some(i => i.s === 'd10' && i.a === 250), 'a part split off it names no account either', its.map(i => [i.a, i.sg ? 1 : 0, i.pf, i.s]));
  ok(c.accts['3017'].b === 11400, 'and the account is still down once', c.accts['3017']);
  // a spend not joined to anything keeps its account through a split
  await spend(s, 300, 'Vegetables', 'w:w2');
  its = await items(page); const veg = its.find(i => i.n === 'Vegetables');
  await split(s, veg.id, 100);
  its = await items(page); m = await money(s);
  ok(its.filter(i => i.pf === 'w:w2').length === 2 && m['Co-op bank'] === 7700, 'a spend said by hand keeps its account in each part: the account is down by the whole, once', [its.filter(i => i.pf).map(i => [i.a, i.pf]), m]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('4. A spend and the account it moves are saved together');
  s = await open(browser, { data: BASE() }); page = s.page;
  await page.evaluate(() => { const nv = window.TPNative, log = window.__w = [], save = nv.save, led = nv.saveLedger; let inLedger = false;
    nv.save = (n, t) => { if (!inLedger && /^(core|m-)/.test(n)) log.push(['one', n]); if (window.__failCore && n === 'core.json') return false; return save(n, t); };
    nv.saveLedger = (r, c) => { log.push(['all', r.split('\n').map(l => l.slice(0, l.indexOf('\t'))).sort().join(' ')]); inLedger = true; try { return led(r, c); } finally { inLedger = false; } }; });
  const writes = async () => { const w = await page.evaluate(() => window.__w.splice(0)); return w.map(x => x.join(':')); };
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  await page.click('#q-pay .payfrom [data-p="a:3017"]'); await s.tick(200); await writes();
  await set(s, '#q-amt', '180'); await set(s, '#q-note', 'Lunch'); await page.click('#q-go'); await s.tick(500);
  let w = await writes();
  ok(w.some(x => x === 'all:core.json m-2026-12.json') && !w.some(x => x === 'one:m-2026-12.json'), 'a spend logged on Home from the bank’s account: the month and the account go in one write', w);
  ok((await coreOf(page)).accts['3017'].b === 11820 && (await items(page)).length === 1, 'the spend is kept and the account is down');
  its = await items(page);
  await tab(s, 'spends'); await act(s, 'edit', { id: its[0].id }); await writes(); await sact(s, 'del'); await s.tick(300);
  w = await writes();
  ok(w.some(x => /^all:.*core\.json.*m-2026-12\.json/.test(x)) && !w.some(x => x === 'one:m-2026-12.json') && (await coreOf(page)).accts['3017'].b === 12000, 'taking it out again is one write too, and the account is back', w);
  await undo(s); w = await writes();
  ok(!w.some(x => x === 'one:m-2026-12.json') && (await coreOf(page)).accts['3017'].b === 11820, 'and so is Undo', w);
  // a write that fails leaves nothing half done
  const before = await files(page);
  await page.evaluate(() => { window.__failCore = true; });
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  await set(s, '#q-amt', '75'); await set(s, '#q-note', 'Juice'); await page.click('#q-go'); await s.tick(500);
  const after = await files(page);
  ok(after['m-2026-12.json'] === before['m-2026-12.json'] && after['core.json'] === before['core.json'], 'when the write fails, neither the spend nor the account is saved by itself');
  await page.evaluate(() => { window.__failCore = false; });
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // a spend that moves no account is still a single small write of its month
  s = await open(browser, { data: BASE() }); page = s.page;
  await page.evaluate(() => { const nv = window.TPNative, log = window.__w = [], save = nv.save, led = nv.saveLedger; let inLedger = false;
    nv.save = (n, t) => { if (!inLedger && /^(core|m-)/.test(n)) log.push('one:' + n); return save(n, t); };
    nv.saveLedger = (r, c) => { log.push('all'); inLedger = true; try { return led(r, c); } finally { inLedger = false; } }; });
  await tab(s, 'home'); await page.click('[data-act=entry]'); await s.tick(200);
  if (await page.$('#q-pay .payfrom .chip[aria-pressed=true]')) { await page.click('#q-pay .payfrom .chip[aria-pressed=true]'); await s.tick(200); }
  await page.evaluate(() => window.__w.splice(0));
  await set(s, '#q-amt', '30'); await set(s, '#q-note', 'Bus'); await page.click('#q-go'); await s.tick(500);
  w = await page.evaluate(() => window.__w.slice());
  ok(w.filter(x => x === 'one:m-2026-12.json').length === 1 && !w.some(x => x === 'one:core.json'), 'a spend that names no account writes its month alone, as before', w);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('5. A full list of moves: what is dropped keeps its sign');
  // Phone wallet: set to 100 three days ago; 1,000 of income put into it since; 600 moved out of it into cash (the oldest move kept).
  // Then 399 small moves into the Co-op bank fill the list, so the next move drops the oldest.
  const FULL = () => BASE(d => { d.core.wallets[0].b = 100;
    d.core.inc = [{ id: 'i1', d: '2026-12-09', a: 1000, n: 'Tuition', w: 'w:w1', at: NOW - DAY + 5000 }];
    d.core.x.mv = [{ id: 'mv0', k: 'add', t: NOW - DAY + 9000, d: '2026-12-09', a: 600, to: 'cash', f: 'w:w1' }];
    for (let i = 1; i < 400; i++) d.core.x.mv.push({ id: 'mv' + i, k: 'add', t: NOW - 7200000 + i * 1000, d: '2026-12-10', a: 1, to: 'w:w2', f: '' }); });
  s = await open(browser, { data: FULL() }); page = s.page;
  m = await money(s);
  ok(m['Phone wallet'] === 500 && m['Cash in hand'] === 1600 && m['Co-op bank'] === 8399, 'with the list full: the wallet holds 100 + 1,000 − 600, cash 1,000 + 600', m);
  const had = m.have, nw = await worth(s);
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' }); await act(s, 'wallet', { id: 'w2' }); await sact(s, 'addm'); await set(s, '#am-a', '50'); await sact(s, 'save'); await shut(s);
  c = await coreOf(page); m = await money(s);
  ok(c.x.mv.length === 400 && !c.x.mv.some(x => x.id === 'mv0'), 'one more move drops the oldest from the list', c.x.mv.length);
  ok(m['Phone wallet'] === 500, 'the wallet still holds 500: the 600 that left it does not come back', m);
  ok(m['Cash in hand'] === 1600 && m['Co-op bank'] === 8449, 'cash keeps the 600 that came in, and the new move is counted', m);
  ok(m.have === had + 50 && await worth(s) === nw + 50, '“Money you have” and net worth are up by the new 50 alone', [m.have, had]);
  const w1 = c.wallets.find(x => x.id === 'w1');
  ok(w1.b === 100 && w1.c === -600 && c.cash.base === 1000 && c.cash.c === 600, 'the balance that was set is kept as set, with what was dropped carried beside it', [w1, c.cash]);
  // read back
  await s.reopen(); m = await money(s);
  ok(m['Phone wallet'] === 500 && m['Cash in hand'] === 1600, 'read back from what was saved, the figures are the same', m);
  // the cash count still adds up
  await act(s, 'cash'); await sact(s, 'reconcile');
  const rec = (await txt(page, '#sheet-body')).replace(/,/g, '');
  ok(/₹1600/.test(rec) && /Noted by hand ?₹600/.test(rec), 'the cash count shows the 600 under “Noted by hand” and comes to 1,600', rec.slice(0, 260));
  await shut(s);
  // a balance set by hand afterwards is the whole truth
  await tab(s, 'cards'); await act(s, 'wallet', { id: 'w1' }); await set(s, '#wl-bal', '700'); await sact(s, 'save');
  c = await coreOf(page); m = await money(s);
  ok(m['Phone wallet'] === 700 && c.wallets.find(x => x.id === 'w1').c === undefined, 'the wallet’s balance typed in again is the whole truth: nothing is carried beside it', [m, c.wallets.find(x => x.id === 'w1')]);
  await act(s, 'cash'); await set(s, '#ch-amt', '2000'); await sact(s, 'save');
  c = await coreOf(page); m = await money(s);
  ok(m['Cash in hand'] === 2000 && c.cash.base === 2000 && c.cash.c === undefined, 'and so is cash counted again', [m, c.cash]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // the tap on a balance (the quick form) clears it too, and odd stored values do no harm
  s = await open(browser, { data: BASE(d => { d.core.wallets[0].c = -200; d.core.wallets[1].c = 'x'; d.core.cash.c = -300; }) }); page = s.page;
  m = await money(s); c = await coreOf(page);
  ok(m['Phone wallet'] === 300 && m['Co-op bank'] === 8000 && m['Cash in hand'] === 700, 'what is carried is read back with its sign, and a value that is not a number is ignored', m);
  await tab(s, 'cards'); await act(s, 'mseg', { mseg: 'all' });
  await page.evaluate(() => { const target = document.querySelector('#view button.row[data-act="wallet"][data-id="w1"]'); target.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = target.getBoundingClientRect(), f = new Touch({ identifier: 7, target, clientX: r.left + 60, clientY: r.top + r.height / 2 });
    target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [f], changedTouches: [f] })); window.__lift = () => target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [f] })); }); await s.tick(600);
  await page.evaluate(() => window.__lift()); await s.tick(400);
  ok(await page.$('#bq-bal'), 'a press and hold on the wallet opens the quick form', await sheetTitle(page));
  await set(s, '#bq-bal', '450'); await sact(s, 'save');
  c = await coreOf(page);
  ok(c.wallets[0].b === 450 && c.wallets[0].c === undefined && (await money(s))['Phone wallet'] === 450, 'the quick form sets the whole balance too', c.wallets[0]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('6. Told once, in four languages on a small phone at the largest text');
  const news = async (from, lang, w) => { const s2 = await open(browser, { w: w || 360, data: BASE(d => { d.core.ver = from; if (lang) { d.core.lang = lang; d.core.tz = 2; } }) });
    const call = (await s2.page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).find(t => /1\.64/.test(t)) || '';
    await act(s2, 'whatsnew'); await s2.tick(200);
    const list = await s2.page.$$eval('#wn-list .row-title', e => e.map(x => x.textContent.trim())), body = await s2.page.$$eval('#wn-list .row-meta', e => e.map(x => x.textContent.trim()));
    const over = await s2.page.evaluate(() => { const p = document.querySelector('.sheet-panel'); return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, p ? p.scrollWidth - p.clientWidth : 0); });
    const errs = s2.errs.slice(); await s2.ctx.close(); return { call, list, body, over, errs }; };
  let n = await news('1.62');
  ok(/^New in 1\.64Four fixes for balances you keep by hand\./.test(n.call), 'someone coming from 1.62 is told on Home what is new', n.call);
  ok(JSON.stringify(n.list) === JSON.stringify(['Two more fixes for balances', 'Balances kept by hand, put right']) && /counted twice/.test(n.body[1]) && /payment app/.test(n.body[1]), 'What’s new lists the one thing of 1.64, then the one of 1.63, and nothing older', [n.list, n.body]);
  n = await news('1.61');
  ok(n.list.length === 6 && n.list[2] === 'Income goes where you put it' && n.list[5] === 'Gift cards and new places' && /Income now goes to the account, wallet or cash you pick\./.test(n.call), 'someone coming from 1.61 also sees the four things of 1.62', [n.list, n.call]);
  n = await news('1.60');
  ok(n.list.length === 9 && n.list[6] === 'Overdue bills stay overdue', 'and from 1.60 the three of 1.61 as well', n.list);
  for (const lang of ['ml', 'hi', 'ta']) {
    n = await news('1.62', lang, 320);
    ok(n.list.length === 2 && !/[A-Za-z]{3,}/.test(n.list.join(' ') + n.body.join(' ')) && n.body[0].length > 80, lang + ': What’s new is in the language of the screens', [n.list, n.body]);
    ok(n.call && !/[A-Za-z]{3,}/.test(n.call.replace(/Uruppika/g, '')), lang + ': and so is the note on Home', n.call);
    ok(n.over <= 0 && !n.errs.length, lang + ': nothing is wider than a 320 px screen at the largest text', [n.over, n.errs]);
  }
  n = await news('1.62', '', 320);
  ok(n.over <= 0, 'en: nothing is wider than a 320 px screen', n.over);
  s = await open(browser, { data: BASE() }); page = s.page;
  ok(!(await page.$$eval('.callout', e => e.map(x => x.textContent))).some(t => /New in 1\.64/.test(t)), 'someone already on 1.64 is not told again');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'ALL 1.64 CHECKS PASSED');
  process.exit(failed ? 1 : 0);
})();
