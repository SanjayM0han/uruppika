// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.58: the tools and the Home that came in together after 1.51.
//  - someone coming from 1.51 is told once, in one list; versions 1.52 to 1.57 were never given out, so they have no lists of their own
//  - the update leaves the money alone: what is left today, the card and the cash in hand read as they did
//  - Financial calendar, Shopping returns, Work reimbursements, Personal inflation, Search everywhere, Customize Home
//  - Transaction history with restore, Merchant recognition, Cash reconciliation
//  - Annual spending recap, the account overview, Spending outlook, the landscape that follows the day's money
//  - Backup health check
//  - a category tapped on a notification is remembered for a payee the app had not met
//  - trackers that must never move money: a return, a claim, a merchant group, a cash count and a restore add no spend and
//    change no balance other than the one they say they change
//  - the other languages at 320 px, on every new screen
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
  const ctx = await browser.newContext({ viewport: { width: opts.w || 360, height: opts.h || 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, folded: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => page.clock.runFor(ms);
  await tick(900);
  return { ctx, page, errs, tick };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const toolsOf = async page => (await coreOf(page)).x.tools;
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const callouts = page => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const shut = async s => { if (await s.page.$eval('#sheet', e => !e.hidden)) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const set = async (s, sel, v) => { await s.page.fill(sel, v); await s.tick(150); };
// a button of the open sheet, by its action and, where several share one, by its value or id
const sact = async (s, a, v) => { const hit = await s.page.evaluate(([a, v]) => { const b = [...document.querySelectorAll('#sheet [data-sact="' + a + '"]')].find(x => v === undefined || x.dataset.v === v || x.dataset.id === v); if (b) b.click(); return !!b; }, [a, v]); await s.tick(350); return hit; };
const said = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s*\n+\s*/g, ' | ').replace(/[ \t]+/g, ' ').trim() : ''; }, sel);
const home = async s => { await shut(s); await s.page.click('a[data-tab=home]'); await s.tick(300); };
const tab = async (s, t) => { await shut(s); await s.page.click('a[data-tab=' + t + ']'); await s.tick(350); };
// a tool, opened the way a person does: the Tools tab, its group, its row
const tool = async (s, act) => { await tab(s, 'plan'); if (await s.page.isVisible('#bar-back')) { await s.page.click('#bar-back'); await s.tick(200); }
  const group = await s.page.evaluate(a => { const b = document.querySelector('#view [data-act="' + a + '"]'); const u = b && b.closest('ul'); return u && u.previousElementSibling ? u.previousElementSibling.id : ''; }, act);
  if (!group) throw new Error('no row for ' + act + ' under Tools');
  await s.page.click('#tl-jump [data-to=' + group + ']'); await s.tick(200); await s.page.click('#view ul [data-act=' + act + ']'); await s.tick(350); };
// an action of the page started directly, for rows that Settings keeps folded away
const act = async (s, a) => { await shut(s); await s.page.evaluate(a => { const x = document.createElement('button'); x.dataset.act = a; x.hidden = true; document.querySelector('#view').appendChild(x); x.click(); x.remove(); }, a); await s.tick(400); };
const left = page => page.$eval('.hero-num', e => e.textContent.trim());
const card = page => page.$eval('.daily', e => (e.innerText.match(/[−-]?₹\s?[\d,]+/g) || []).join(' '));
const cashLine = async s => { await tab(s, 'cards'); return s.page.evaluate(() => { const e = [...document.querySelectorAll('#view li')].find(x => /Cash in hand/.test(x.innerText)); return e ? (e.innerText.match(/[−-]?₹[\d,]+/g) || []).join(' ') : ''; }); };
const day = n => new Date(NOW + n * 864e5 + 19800000).toISOString().slice(0, 10);

// The made-up person of the sweep, with bank SMS and app alerts on: salary 32,000 on the 1st, 3,193 spent since and 158 of today's 500.
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.64'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
// The same person with something in every new tool: three returns, three claims, a merchant group, a cash count five days ago,
// an ATM withdrawal and a cash spend after it, a price book with history, and a spend (i23) edited twice.
const RICH = f => DATA(d => {
  d.core.x.tools = Object.assign({}, d.core.x.tools, {
    companion: { home: { order: ['shortcuts', 'upcoming', 'money'], hidden: [], compact: [] },
      returns: [{ id: 'r1', n: 'Blue kurta', d: day(1), source: '', done: false }, { id: 'r2', n: 'Phone case', d: day(-3), source: '', done: false }, { id: 'r3', n: 'Shoes', d: day(-20), source: '', done: true }],
      claims: [{ id: 'k1', n: 'Client lunch', a: 1800, received: 600, d: day(-2), submitted: true, receipt: true, source: '' }, { id: 'k2', n: 'Taxi to site', a: 450, received: 0, d: '', submitted: false, receipt: false, source: '' }, { id: 'k3', n: 'Stationery', a: 300, received: 300, d: day(-9), submitted: true, receipt: true, source: '' }] },
    ledger: { merchants: [{ id: 'g1', n: 'College canteen', aliases: ['Canteen lunch', 'Canteen'] }],
      cash: [{ at: NOW - 5 * 864e5, cu: 'INR', actual: 1200, withdrawn: 2000, spent: 700, from: NOW - 20 * 864e5, expected: 1300 }] },
    smart: { focus: true, suggestions: true, landscape: 'tea' },
    experience: { reduced: false, haptics: true, onehand: false }
  });
  d.core.cash = { base: 1200, at: NOW - 5 * 864e5 };
  d.core.x.pb = [{ id: 'p1', n: 'Milk', u: '1 litre', e: [{ d: day(-80), p: 52 }, { d: day(-40), p: 54 }, { d: day(-5), p: 56 }] }, { id: 'p2', n: 'Rice', u: '1 kg', e: [{ d: day(-300), p: 48 }, { d: day(-10), p: 55 }] }, { id: 'p3', n: 'Eggs', u: 'dozen', e: [{ d: day(-3), p: 84 }] }];
  const it = d.months['2026-12'].items.find(x => x.id === 'i23');
  it.eh = [{ at: NOW - 3600000, cu: 'INR', why: 'edit', before: { a: 110, d: '2026-12-10', n: 'Lunch', c: 'food', sc: '', m: 'upi', k: '', o: false, x: '', pp: '', tg: '', sh: false, fx: '', fq: false }, pay: 'UPI', safe: true },
           { at: NOW - 1800000, cu: 'INR', why: 'category', before: { a: 120, d: '2026-12-10', n: 'Canteen lunch', c: 'other', sc: '', m: 'upi', k: '', o: false, x: '', pp: '', tg: '', sh: false, fx: '', fq: false }, pay: 'UPI', safe: true }];
  d.months['2026-12'].items.push({ id: 'atm1', d: day(-2), t: NOW - 2 * 864e5, a: 1000, c: 'other', n: 'ATM', m: 'cash', k: '', o: 1, x: 'atm' }, { id: 'cs1', d: day(-1), t: NOW - 864e5, a: 150, c: 'food', n: 'Fish', m: 'cash', k: '' });
  if (f) f(d);
});
const K = '2026-12';
// what must not move when a tracker is used: every spend as stored, and every account and wallet
const money = async page => { const c = await coreOf(page); return JSON.stringify([(await items(page, K)).map(x => [x.id, x.a, x.d, x.n, x.c, x.m]), c.accts, c.wallets, c.cards.map(x => [x.id, x.avl, x.due])]); };

const NEW17 = 'Financial calendar|Shopping returns|Work reimbursements|Search everywhere|Customize Home|Living landscape|Relevant reminders|Suggested tools|Spending outlook|Transaction history|Merchant recognition|Cash reconciliation|Annual spending recap|Account overview|Interaction and accessibility|Personal inflation|Safer saving and backups';

(async () => {
  const browser = await chromium.launch();
  let s, s2, page, tick, a, b;

  console.log('A. Coming from 1.51');
  const NOTE = /^New in 1\.64\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./;
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.51'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(x => NOTE.test(x)), 'someone coming from 1.51 is told on Home what is new', await callouts(page));
  ok(await left(page) === '₹342' && await card(page) === '₹342 ₹158 ₹500', 'what is left today and the card read as they did in 1.51', [await left(page), await card(page)]);
  if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) { await page.click('#review-box summary'); await tick(200); }
  await page.click('[data-act=whatsnew]'); await tick(300);
  a = await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent));
  ok(await sheetTitle(page) === 'New in 1.64' && a.join('|') === 'Two more fixes for balances|Balances kept by hand, put right|Income goes where you put it|More of what you note moves a balance|Add money without retyping|Gift cards and new places|Overdue bills stay overdue|Sums read more carefully|Smaller fixes|More living landscapes|Smoother performance|' + NEW17, 'What’s new is the one thing of 1.64, the four of 1.62, the three of 1.61, the two of 1.60 and seventeen consolidated 1.58 items', a);
  ok(await page.$('#wn-51') === null && !(await page.$$eval('.wn-h', e => e.map(x => x.textContent))).length && !(await page.$$('[id^=wn-5]')).filter(Boolean).length, 'it does not repeat 1.51, and versions that were never given out have no lists', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  ok(!/parser|ledger/i.test(await txt(page, '#wn-list')) && /A backup can be checked without replacing your data\./.test(await txt(page, '#wn-list')), 'the list is in plain words', (await txt(page, '#wn-list')).slice(-200));
  await page.click('#sheet [data-sact=ok]'); await tick(300);
  ok((await coreOf(page)).ver === '1.64' && !(await callouts(page)).some(x => /New in 1\.64/.test(x)), 'once seen, it does not come back');
  await page.click('#bar-set'); await tick(300);
  ok(/Uruppika 1\.64/.test(await txt(page, '#view')) && !s.errs.length, 'Settings says the version; no page errors', [(await txt(page, '#view')).match(/Uruppika \d\.\d+/), s.errs]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.50'; }) }); ({ page, tick } = s);
  if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) { await page.click('#review-box summary'); await tick(200); }
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-list li')).length === 28 && (await page.$$eval('#wn-51 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Purchase impact|Receipts find what is logged|Cashback check' && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).join('|') === 'Also new in 1.51' && !s.errs.length,
    'someone coming from 1.50 also gets what 1.51 brought', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await s.ctx.close();
  // a fresh install is not told about an update
  s = await open(browser, {}); ({ page, tick } = s);
  ok(!(await callouts(page)).some(x => /New in 1\./.test(x)) && !s.errs.length, 'a new install is not told about an update; no page errors', [await callouts(page), s.errs]);
  await s.ctx.close();

  console.log('B. Financial calendar');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  await tool(s, 'cpcalendar'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Financial calendar' && /December 2026/.test(a) && /Sat 5 Dec 2026 \| Rent \| Bill · Done \| ₹6,500/.test(a) && /Bike EMI \| EMI \| ₹2,400/.test(a) && /Payday \| Salary/.test(a), 'this month lists payday, a paid bill as done and an EMI still to pay', a.slice(0, 400));
  ok(/Phone case \| Return deadline/.test(a) && /Client lunch \| Reimbursement expected/.test(a) && /Cashback card \| Statement date \(estimated\)/.test(a) && /Future statement dates are estimates\./.test(a), 'returns, claims and card statements are on it, and a future statement date is called an estimate', a.slice(400, 900));
  await sact(s, 'next'); b = await said(page, '#sheet-body');
  ok(/January 2027/.test(b) && /Tue 5 Jan 2027 \| Rent \| Bill \| ₹6,500/.test(b) && !/Done/.test(b) && !/Phone case/.test(b), 'next month shows the bills again, none of them done', b.slice(0, 300));
  await sact(s, 'prev'); await sact(s, 'original');
  ok(await sheetTitle(page) === '' && /#bills/.test(await page.evaluate(() => location.hash)) && await page.$eval('[data-bseg=cal]', e => e.getAttribute('aria-pressed') === 'true' || e.classList.contains('on') || e.getAttribute('aria-selected') === 'true') && !s.errs.length, 'the calendar of the Bills tab is still one tap away; no page errors', [await sheetTitle(page), await page.evaluate(() => location.hash), s.errs]);
  await s.ctx.close();

  console.log('C. Shopping returns');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  const m0 = await money(page), left0 = await left(page);
  ok(/Return deadline/.test(await txt(page, '#smart-focus')) && /Phone case · Overdue · Mon 7 Dec 2026/.test(await txt(page, '#smart-focus')), 'Home’s one reminder is the return that is overdue', await txt(page, '#smart-focus'));
  await tool(s, 'cpreturns'); a = await said(page, '#sheet-body');
  ok(/Phone case \| Overdue/.test(a) && /Blue kurta \| Return by/.test(a) && /Shoes \| Closed/.test(a), 'an overdue return, one still open and a closed one are told apart', a.slice(0, 300));
  await sact(s, 'add'); await sact(s, 'save');
  ok(await sheetTitle(page) === 'Track a return' && await txt(page, '#s-err') === 'Check the name and date.', 'a return with no name is not saved', await txt(page, '#s-err'));
  await set(s, '#cp-name', 'Kettle'); await set(s, '#cp-date', day(6)); await sact(s, 'save');
  b = (await toolsOf(page)).companion.returns;
  ok(b.length === 4 && b[3].n === 'Kettle' && b[3].d === day(6) && b[3].done === false && await sheetTitle(page) === 'Shopping returns', 'a new return is kept with its last day', b[3]);
  await sact(s, 'toggle', 'r2'); await home(s);
  ok((await toolsOf(page)).companion.returns.find(x => x.id === 'r2').done === true && !/Phone case/.test(await txt(page, '#smart-focus').catch(() => '')), 'closing a return takes its reminder off Home', await txt(page, '#smart-focus').catch(() => ''));
  ok(await money(page) === m0 && await left(page) === left0 && !s.errs.length, 'tracking and closing returns moves no money; no page errors', s.errs);
  await s.ctx.close();

  console.log('D. Work reimbursements');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  const m1 = await money(page), cash1 = await cashLine(s); await home(s);
  await tool(s, 'cpclaims'); a = await said(page, '#sheet-body');
  ok(/Still to receive \| ₹1,650/.test(a) && /Client lunch \| ₹1,800 \| Partially reimbursed \| ₹1,200/.test(a) && /Taxi to site \| ₹450 \| To submit \| ₹450/.test(a) && /Stationery \| ₹300 \| Reimbursed \| ₹0/.test(a), 'what is still to come is the unpaid part of each claim: 1,200 and 450', a.slice(0, 420));
  await sact(s, 'add'); await set(s, '#cp-name', 'Train ticket'); await set(s, '#cp-amount', 'abc'); await sact(s, 'save');
  ok(await sheetTitle(page) === 'Work expense claim' && await txt(page, '#s-err') === 'Check the amounts and date.', 'a claim with no proper amount is not saved', await txt(page, '#s-err'));
  await set(s, '#cp-amount', '500'); await set(s, '#cp-received', '600'); await sact(s, 'save');
  ok(await sheetTitle(page) === 'Work expense claim' && (await toolsOf(page)).companion.claims.length === 3, 'nor one that says more came back than was claimed', [await sheetTitle(page), await txt(page, '#s-err')]);
  await set(s, '#cp-received', '0'); await sact(s, 'save');
  ok(/Still to receive \| ₹2,150/.test(await said(page, '#sheet-body')) && (await toolsOf(page)).companion.claims.length === 4, 'a new claim of 500 adds 500 to what is still to come', (await said(page, '#sheet-body')).slice(0, 80));
  await sact(s, 'edit', 'k2'); await set(s, '#cp-received', '450'); await page.check('#cp-submitted'); await tick(100); await sact(s, 'save');
  ok(/Still to receive \| ₹1,700/.test(await said(page, '#sheet-body')), 'recording a repayment in full takes it off', (await said(page, '#sheet-body')).slice(0, 80));
  ok(await money(page) === m1 && await cashLine(s) === cash1 && !s.errs.length, 'claims and repayments change no spend, account, wallet or cash; no page errors', [await cashLine(s), cash1, s.errs]);
  await s.ctx.close();

  console.log('E. Personal inflation and Search everywhere');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  await tool(s, 'cpinflation'); a = await said(page, '#sheet-body');
  ok(/Average recorded price change \| \+7\.7%/.test(a) && /Comparable items \| 1 \/ 3/.test(a) && /Milk · 1 litre \| \+7\.7%/.test(a) && /This is not an official inflation index\./.test(a), 'over 90 days only milk has two prices far enough apart: 52 to 56 is +7.7%', a.slice(0, 260));
  await sact(s, 'period', '365'); b = await said(page, '#sheet-body');
  ok(/Comparable items \| 1 \/ 3/.test(b) && /Rice · 1 kg \| \+14\.6%/.test(b) && /Average recorded price change \| \+14\.6%/.test(b) && !/Milk/.test(b), 'over a year only rice has a price near each end of the year: 48 to 55 is +14.6%', b.slice(0, 260));
  await shut(s);
  s2 = await open(browser, { data: DATA() });
  await tool(s2, 'cpinflation');
  ok(/Not enough price history yet\. Keep recording the same unit over time\./.test(await said(s2.page, '#sheet-body')) && !s2.errs.length, 'with no price book it says there is not enough yet', (await said(s2.page, '#sheet-body')).slice(0, 200));
  await s2.ctx.close();
  await home(s); await page.click('#view [data-act=cpsearch]'); await tick(350);
  ok(await sheetTitle(page) === 'Search everywhere' && /Type at least two characters\./.test(await said(page, '#sheet-body')), 'search opens from Home and waits for two letters');
  await set(s, '#cp-search', 'can'); await tick(300); a = await said(page, '#cp-results');
  ok(/Transactions \| College canteen \| Thu 10 Dec 2026 \| ₹120/.test(a) && /College canteen \| Tue 1 Dec 2026 \| ₹120/.test(a) && /Tools \| Scan receipt/.test(a), '“can” finds two spends under their merchant’s name, and a tool', a);
  await set(s, '#cp-search', 'rent'); await tick(300); a = await said(page, '#cp-results');
  ok(/Bills \| Rent/.test(a) && /Tools \| Rent receipts/.test(a), '“rent” finds the bill and the tool', a.slice(0, 200));
  await set(s, '#cp-search', 'zzzz'); await tick(300);
  ok((await page.$$('#cp-results [data-sact=result]')).length === 0, 'nothing is made up for a word that is nowhere', await said(page, '#cp-results'));
  await set(s, '#cp-search', 'calendar'); await tick(300); await page.click('#cp-results [data-sact=result]'); await tick(400);
  ok(await sheetTitle(page) === 'Financial calendar' && !s.errs.length, 'a tool found opens; no page errors', [await sheetTitle(page), s.errs]);
  await s.ctx.close();

  console.log('F. Customize Home and the landscape');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  const sky = () => page.$eval('.daily', e => ({ cls: e.className, set: +e.style.getPropertyValue('--set'), scale: +e.style.getPropertyValue('--scene-scale'), sun: +e.style.getPropertyValue('--sun-scale'), scene: (e.querySelector('.backwaters') || {}).dataset.landscape }));
  a = await sky();
  ok(a.scene === 'tea' && Math.abs(a.set - .316) < .001 && Math.abs(a.scale - (1 - .38 * .316)) < .001 && Math.abs(a.sun - (1 - .57 * .316)) < .001, 'with 158 of 500 spent the chosen picture and its sun are a little smaller', a);
  await page.click('#bar-hide'); await tick(400); b = await sky();
  ok(b.set === 0 && b.scale === 1 && b.sun === 1 && /₹•••/.test(await left(page)), 'with amounts hidden the picture stays whole and says nothing about the day', b);
  await page.click('#bar-hide'); await tick(400);
  await page.click('#view [data-act=cphome]'); await tick(350);
  ok(await sheetTitle(page) === 'Customize Home' && /Keep your balance, logging buttons and urgent notices visible\./.test(await said(page, '#sheet-body')), 'Customize Home opens from Home');
  await sact(s, 'toggle', 'shortcuts'); await sact(s, 'smartscene', 'coast'); await sact(s, 'done'); await tick(300);
  a = (await toolsOf(page)); b = await sky();
  ok(a.companion.home.hidden.join() === 'shortcuts' && await page.$('#home-short') === null && b.scene === 'coast' && a.smart.landscape === 'coast', 'a part can be hidden and another landscape chosen', [a.companion.home, b.scene]);
  ok(await page.isVisible('.daily') && await page.isVisible('.home-actions [data-act=entry]') && await page.isVisible('#smart-focus') && await left(page) === '₹342', 'the card, the Log spend button and the reminder stay where they were', await left(page));
  await page.click('#view [data-act=cphome]'); await tick(350); await sact(s, 'reset'); await sact(s, 'done'); await tick(300);
  ok((await toolsOf(page)).companion.home.hidden.length === 0 && await page.$('#home-short') !== null && !s.errs.length, 'the default layout comes back with one button; no page errors', [(await toolsOf(page)).companion.home, s.errs]);
  await page.click('[data-act=entry]'); await tick(200); await page.fill('#q-amt', '250'); await page.click('#q-go'); await tick(700); a = await sky();
  ok(Math.abs(a.set - .816) < .001 && a.scale < b.scale && /is-low/.test(a.cls) && await left(page) === '₹92', 'a spend of 250 leaves 92, shrinks the picture further and turns the card to its low colour', [a, await left(page)]);
  await s.ctx.close();

  console.log('G. Transaction history');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  const n0 = (await items(page, K)).length;
  await tool(s, 'lchistory'); a = await said(page, '#sheet-body');
  ok(/Canteen lunch/.test(a) && /2 revisions/.test(a) && /₹120/.test(a) && /Up to ten revisions per spend\./.test(a), 'the list shows the spend that was edited, and how many times', a);
  ok((await page.$$eval('#sheet-body [data-keep]', e => e.map(x => x.textContent))).some(x => /^\d{1,2}:\d{2}\s?[ap]m$/.test(x)), 'the time of day is kept apart from the date, so a translated date does not carry it along');
  await sact(s, 'open'); a = await said(page, '#sheet-body');
  ok(/Current values \| Amount \| ₹120/.test(a) && /Category changed/.test(a) && /Edited spend/.test(a) && /Amount \| ₹110 \| Date \| Thu 10 Dec 2026 \| Description \| Lunch/.test(a), 'its history shows what it is now and what it was before each change', a.slice(0, 500));
  await sact(s, 'restore', '0'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Restore previous values?' && /Restore to \| Amount \| ₹110/.test(a) && /This replaces only this spend\./.test(a), 'restoring asks first, showing both sets of values', a.slice(0, 300));
  await sact(s, 'go'); b = (await items(page, K)).find(x => x.id === 'i23');
  ok(await toast(page) === 'Previous values restored.' && (await items(page, K)).length === n0 && b.a === 110 && b.n === 'Lunch' && b.c === 'food' && b.eh.length === 3 && b.eh[2].why === 'restore' && b.eh[2].before.a === 120,
    'the spend goes back to 110 and “Lunch”, no spend is added, and the restore is itself kept in the history', [await toast(page), n0, (await items(page, K)).length, b.a, b.n, b.eh.length]);
  await home(s);
  ok(await left(page) === '₹352' && await card(page) === '₹352 ₹148 ₹500' && !s.errs.length, 'today’s money follows: 10 less spent, 352 left; no page errors', [await left(page), await card(page), s.errs]);
  await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id=i23]').click()); await tick(400);
  ok(await sact(s, 'lchist') && await sheetTitle(page) === 'Transaction history', 'the history also opens from the spend itself', await sheetTitle(page));
  await s.ctx.close();
  // an edit made now is what the history records
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id=i23]').click()); await tick(400);
  await set(s, '#e-amt', '95'); await page.click('#sheet [data-sact=save]'); await tick(500);
  b = (await items(page, K)).find(x => x.id === 'i23');
  ok(b.a === 95 && b.eh && b.eh.length === 1 && b.eh[0].before.a === 120 && b.eh[0].why === 'edit' && !s.errs.length, 'changing an amount keeps the earlier one', b.eh && b.eh.map(x => [x.why, x.before.a]));
  await s.ctx.close();

  console.log('H. Merchant recognition');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  const m2 = await money(page);
  await tool(s, 'lcmerchant'); a = await said(page, '#sheet-body');
  ok(/College canteen \| 2 descriptions · 2 transactions \| ₹240/.test(a) && /Original messages, spending categories and amounts stay unchanged\./.test(a), 'a group shows how many descriptions and spends it covers, and their total', a);
  await sact(s, 'add'); await sact(s, 'save');
  ok(await txt(page, '#s-err') === 'Enter a merchant and one to twenty descriptions.', 'a group needs a name and a description', await txt(page, '#s-err'));
  await set(s, '#lc-name', 'College canteen'); await set(s, '#lc-aliases', 'Chai'); await sact(s, 'save');
  ok(await txt(page, '#s-err') === 'That merchant name is already used.', 'two groups cannot share a name', await txt(page, '#s-err'));
  await set(s, '#lc-name', 'Tea shop'); await set(s, '#lc-aliases', 'Canteen'); await sact(s, 'save');
  ok(await txt(page, '#s-err') === 'A description belongs to another merchant.', 'nor a description', await txt(page, '#s-err'));
  await set(s, '#lc-aliases', 'Chai'); await sact(s, 'save');
  b = (await toolsOf(page)).ledger.merchants;
  ok(b.length === 2 && b[1].n === 'Tea shop' && b[1].aliases.join() === 'Chai', 'a new group is kept', b);
  ok(await money(page) === m2 && (await items(page, K)).filter(x => x.n === 'Chai').length > 0 && !s.errs.length, 'what each spend says, its category and its amount are as stored; no page errors', s.errs);
  await s.ctx.close();

  console.log('I. Cash reconciliation');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  ok(await cashLine(s) === '₹1,943', 'cash in hand is the count of 1,200, plus 1,000 withdrawn, less 257 paid in cash since', await cashLine(s));
  await tool(s, 'lccash'); a = await said(page, '#sheet-body');
  ok(/Opening cash \| ₹1,200/.test(a) && /ATM withdrawals \| ₹1,000/.test(a) && /Logged cash payments \| ₹257/.test(a) && /Estimated cash in hand \| ₹1,943/.test(a), 'the tool shows the same sum, part by part', a.slice(0, 200));
  await set(s, '#lc-cash', 'abc'); await sact(s, 'compare');
  ok(await txt(page, '#s-err') === 'Enter a valid cash amount in your own currency.' && await sheetTitle(page) === 'Cash reconciliation', 'a count that is not an amount is not compared', await txt(page, '#s-err'));
  await set(s, '#lc-cash', '1900'); await sact(s, 'compare'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Less cash than expected' && /Cash counted \| ₹1,900 \| Expected cash \| ₹1,943 \| Difference \| −₹43/.test(a) && /without creating an expense or income\./.test(a), 'a count of 1,900 is 43 short, and it says confirming creates no expense', a);
  const n1 = (await items(page, K)).length, m3 = await money(page);
  await sact(s, 'confirm'); a = await said(page, '#sheet-body'); b = await coreOf(page);
  ok(await toast(page) === 'Cash count saved.' && b.cash.base === 1900 && (await items(page, K)).length === n1 && await money(page) === m3 && b.x.tools.ledger.cash.length === 2, 'confirming makes 1,900 the cash in hand and adds no spend or income', [await toast(page), b.cash, n1]);
  ok(/Difference \| −₹43/.test(a) && !/₹-/.test(a), 'the list of earlier counts writes the shortfall the same way, sign first', a.slice(0, 260));
  ok(await cashLine(s) === '₹1,900', 'the Money tab shows the counted cash', await cashLine(s));
  await s.ctx.close();
  // a cash spend remembered later and dated before the count was already in the count; one made after it is not
  s = await open(browser, { data: RICH(d => { d.core.cash = { base: 1900, at: NOW - 3600000 }; d.months[K].items.push({ id: 'late', d: day(-4), t: NOW - 600000, a: 100, c: 'food', n: 'Tea, written down late', m: 'cash', k: '' }); }) }); ({ page, tick } = s);
  ok(await cashLine(s) === '₹1,900', 'a cash spend logged after the count but dated before it is not taken off again', await cashLine(s));
  await s.ctx.close();
  s = await open(browser, { data: RICH(d => { d.core.cash = { base: 1900, at: NOW - 3600000 }; d.months[K].items.push({ id: 'after', d: day(0), t: NOW - 600000, a: 100, c: 'food', n: 'Tea, after counting', m: 'cash', k: '' }); }) }); ({ page, tick } = s);
  ok(await cashLine(s) === '₹1,800' && !s.errs.length, 'one made after the count is; no page errors', [await cashLine(s), s.errs]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.cash = { base: 0, at: 0 }; }) }); ({ page, tick } = s);
  await tool(s, 'lccash');
  ok(/Count your cash first\. Without an opening count, the app cannot tell how much should be left\./.test(await said(page, '#sheet-body')) && !s.errs.length, 'with no count yet it asks for one and guesses nothing', (await said(page, '#sheet-body')).slice(0, 200));
  await s.ctx.close();

  console.log('J. Recap, the account overview and Spending outlook');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  await tab(s, 'spends'); const monthTotal = ((await txt(page, '#view')).match(/₹3,343/) || [''])[0];
  await tool(s, 'exrecap'); a = await said(page, '#sheet-body');
  ok(monthTotal === '₹3,343' && /Your year in spending \| ₹3,343 \| Recorded daily spending/.test(a) && /Transactions \| 24/.test(a) && /incomplete logs do not represent all spending\./.test(a), 'the year’s total is the month’s on the Spends tab, 3,343, and it says it knows only what was logged', a.slice(0, 260));
  await sact(s, 'next'); await sact(s, 'month', '2026-12'); a = await said(page, '#sheet-body');
  ok(/24 Transactions · ₹3,343/.test(a) && /Canteen lunch \| Thu 10 Dec 2026 \| ₹120/.test(a), 'a month opens to its spends', a.slice(0, 300));
  await shut(s);
  await tab(s, 'cards'); a = await said(page, '#ex-rail');
  ok(await page.isVisible('#ex-rail') && /₹/.test(a) && (await page.$$('#ex-rail [data-act=exaccount]')).length >= 2, 'the Money tab has the accounts side by side', a.slice(0, 200));
  await home(s); await page.evaluate(() => document.querySelector('#view [data-act=outlook]').click()); await tick(350); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Spending outlook' && /Recorded days \(last 14\) \| 9 \/ 14/.test(a) && /Not enough history for a reliable estimate/.test(a) && !/Estimated spending before payday/.test(a), 'with 9 of the last 14 days recorded the outlook gives no estimate', a.slice(0, 320));
  ok(/An estimate of daily spending, not your bank balance or guaranteed savings\./.test(a) && !s.errs.length, 'and it says what an estimate is; no page errors', s.errs);
  await s.ctx.close();

  console.log('K. Backup health check');
  s = await open(browser, { data: RICH() }); ({ page, tick } = s);
  await act(s, 'backup');
  const bk = await page.evaluate(() => window.__nv.exported && window.__nv.exported.t);
  const f0 = JSON.stringify(await files(page));
  const check = async text => { await shut(s); await page.evaluate(t => { window.__nv.importText = t; }, text); await act(s, 'restore'); };
  await check(bk);
  ok(await sheetTitle(page) === 'Restore this backup?' && await page.isVisible('#sheet [data-sact=health]'), 'a backup picked for restoring can be checked first', await sheetTitle(page));
  await sact(s, 'health'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Backup health check' && /Readable entries \| 25 \| Skipped entries \| 0/.test(a) && /Every entry in this backup can be read\. No changes were made to your data\./.test(a) && !/parser/.test(a), 'a good backup: every entry readable, said in plain words', a);
  await shut(s);
  ok(JSON.stringify(await files(page)) === f0, 'checking changed nothing that is stored');
  const odd = JSON.parse(bk); odd.months[K].items.push({ id: 'bad1', d: 'not a date', a: 'x' }); await check(JSON.stringify(odd)); await sact(s, 'health'); a = await said(page, '#sheet-body');
  ok(/Readable entries \| 25 \| Skipped entries \| 1/.test(a) && /This file can be read but some entries would be skipped\./.test(a), 'a backup with one entry that cannot be read says so', a);
  await shut(s);
  ok(JSON.stringify(await files(page)) === f0 && !s.errs.length, 'and still nothing is changed; no page errors', s.errs);
  await s.ctx.close();

  console.log('L. A category tapped on a notification');
  // the spend is changed through updateSpend(), which leaves the object in hand as it was: the payee must be remembered with the new category
  for (const known of [false, true]) {
    const ts = NOW - 3 * 3600000;
    s = await open(browser, { data: DATA(d => { d.months[K].items.push({ id: 'tea14', d: '2026-12-10', t: ts, a: 45, c: 'tea', n: 'Sree Tea Stall', m: 'upi', k: '', s: 'sig1', r: 'debited by 45.0 trf to SREE TEA STALL', i: '1234', f: '633612370001', w: 'Sree Tea Stall' });
      if (known) d.core.learn = Object.assign({}, d.core.learn, { sreeteastall: { x: 'spend', b: '', c: 'tea', n: 'Sree Tea Stall' } }); }) }); ({ page, tick } = s);
    await page.evaluate(ts => { window.__st.files['cat.txt'] = (ts + 2000) + '|45|travel\n'; window.__persist(); }, ts);
    await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(400);
    a = (await items(page, K)).find(x => x.id === 'tea14'); b = (await coreOf(page)).learn.sreeteastall;
    ok(a.c === 'travel' && a.eh && a.eh.length === 1 && a.eh[0].before.c === 'tea' && b && b.c === 'travel' && !(await files(page))['cat.txt'] && !s.errs.length,
      'the spend moves to the tapped category, its earlier one is kept in its history, and the payee is remembered with the new one (' + (known ? 'a payee already remembered' : 'a payee not met before') + ')', [a.c, b]);
    await s.ctx.close();
  }

  console.log('M. The other languages');
  const NAMES = /Blue kurta|Phone case|Shoes|Client lunch|Taxi to site|Stationery|College canteen|Canteen lunch|Canteen|Milk|Rice|Eggs|Fish|Kettle|Bike EMI|Broadband|Emergency fund|Cashback card|Freelance work|Mobile recharge|UPI Lite|Sanjay Mohan|Bus|Chai|Rent|Auto|Lunch|Movie|Dinner|Petrol|Pharmacy|Vegetables|Gym|Gold|Netflix|Groceries run|HDFC|SBI|Kotak|Federal|Paytm|PhonePe|GPay|Google Pay|Amazon Pay/g;
  const latin = t => (t.replace(NAMES, ' ').replace(/Uruppika|UPI|SMS|EMI|SIP|Android|PF|NPS|KSEB|ATM|PDF|CSV|QR|\b[A-Z]{3}\b|\bx{2,}\d*|\b[ap]m\b/g, ' ').match(/[A-Za-z]{3,}/g) || []);
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: RICH(d => { d.core.ver = '1.50'; d.core.lang = lang; d.core.x.tools.experience.onehand = true; }), w: 320, h: 760 }); ({ page, tick } = s);
    const note = (await callouts(page)).filter(x => /1\.64/.test(x)).join(' ');
    if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) { await page.click('#review-box summary'); await tick(200); }
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-list'), wn51 = await txt(page, '#wn-51'), head = (await page.$$eval('.wn-h', e => e.map(x => x.textContent)))[0];
    ok(/1\.64/.test(note) && !latin(note).length && (await page.$$('#wn-list li')).length === 28 && !latin(wn).length && wn.length > 600 && !latin(wn51).length && /1\.51/.test(head) && !latin(head).length && await overflow(page) <= 0,
      lang + ' at 320: the note on Home and What’s new are in the language, and nothing is too wide', [latin(note + ' ' + wn + ' ' + wn51 + ' ' + head), await overflow(page)]);
    await page.click('#sheet [data-sact=ok]'); await tick(300);
    const seen = [], wide = [];
    // text a person reads: what is on screen, less what is kept as typed (names, times of day)
    const look = async (what, sel) => { await tick(250); const t = await page.evaluate(sel => { const r = document.querySelector(sel); if (!r) return ''; const out = []; const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode());) { const p = n.parentElement; if (!p || p.closest('[data-keep],script,style,option') || !p.getClientRects().length) continue; out.push(n.nodeValue); }
        r.querySelectorAll('[aria-label],[placeholder]').forEach(e => { if (e.getClientRects().length && !e.closest('[data-keep]')) out.push(e.getAttribute('aria-label') || e.getAttribute('placeholder') || ''); });
        return out.join(' | '); }, sel || '#sheet');
      const l = latin(t); if (l.length) seen.push(what + ': ' + l.join(' '));
      // what is kept as typed must be what a person typed: a name the app gives, or a date, kept by mistake would stay English
      const kept = await page.evaluate(sel => { const r = document.querySelector(sel); return r ? [...r.querySelectorAll('[data-keep]')].filter(e => e.getClientRects().length).map(e => e.textContent.trim()) : []; }, sel || '#sheet');
      const own = kept.filter(x => /^(Food|Other|Cash|Bank transfer|Cash withdrawal|Wallet|Card|Payday|Scan receipt|Financial calendar|Shopping list)$/.test(x) || /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d/.test(x) || /\d (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(x));
      if (own.length) seen.push(what + ', kept in English: ' + own.join(' / '));
      if (await overflow(page) > 0) wide.push(what); return t; };
    const FOOD = { ml: 'ഭക്ഷണം', hi: 'खाना', ta: 'உணவு' }[lang];
    await home(s); await look('home', '#view');
    await act(s, 'cpreturns'); await look('returns'); await sact(s, 'add'); await look('return, new'); await sact(s, 'save'); await look('return, no name');
    await act(s, 'cpclaims'); await look('claims'); await sact(s, 'add'); await look('claim, new'); await set(s, '#cp-amount', 'abc'); await sact(s, 'save'); await look('claim, bad amount');
    await act(s, 'cpcalendar'); a = await look('calendar'); await sact(s, 'next'); await look('calendar, next month');
    ok(/₹6,500/.test(a) && /₹2,400/.test(a), lang + ': the calendar shows the same amounts', a.slice(0, 200));
    await act(s, 'cpinflation'); a = await look('inflation'); await sact(s, 'period', '365'); await look('inflation, a year');
    ok(/\+7\.7%/.test(a), lang + ': Personal inflation shows the same figure', a.slice(0, 200));
    await tab(s, 'plan'); const scanName = await page.evaluate(() => { const e = document.querySelector('#view [data-act=btreceipt] .row-title'); return e ? e.textContent.trim() : ''; });
    await act(s, 'cpsearch'); await look('search'); await set(s, '#cp-search', 'ch'); await tick(300); await look('search, results'); await set(s, '#cp-search', 'zzzz'); await tick(300); await look('search, nothing');
    await set(s, '#cp-search', 'scan'); await tick(300); a = await look('search, a tool by its English name');
    await set(s, '#cp-search', scanName); await tick(300); b = await said(page, '#cp-results');
    ok(scanName && !latin(scanName).length && a.includes(scanName) && b.includes(scanName), lang + ': a tool is found by its English name and by its name in the language, and is shown in the language', [scanName, a.slice(0, 120), b.slice(0, 120)]);
    await act(s, 'cphome'); await look('customize home');
    await act(s, 'lchistory'); await look('history'); await sact(s, 'open'); a = await look('history of a spend'); await sact(s, 'restore', '0'); await look('restore, asking');
    ok(a.includes(FOOD) && !/\bFood\b|\bOther\b/.test(await said(page, '#sheet-body')), lang + ': the history names a built-in category in the language', a.slice(0, 200));
    await act(s, 'lcmerchant'); await look('merchants'); await sact(s, 'open'); await look('merchant'); await sact(s, 'edit'); await look('merchant, edit'); await set(s, '#lc-name', ''); await sact(s, 'save'); await look('merchant, no name');
    await act(s, 'lccash'); a = await look('cash'); await set(s, '#lc-cash', 'abc'); await sact(s, 'compare'); await look('cash, bad amount'); await set(s, '#lc-cash', '1900'); await sact(s, 'compare'); b = await look('cash, compared');
    ok(/₹1,943/.test(a) && /−₹43/.test(b), lang + ': Cash reconciliation shows the same figures', [a.slice(0, 160), b.slice(0, 160)]);
    await sact(s, 'back'); await sact(s, 'history'); await look('cash, earlier counts'); await sact(s, 'back'); await sact(s, 'allocation'); await look('cash, payments');
    await act(s, 'exrecap'); await look('recap'); for (let i = 2; i <= 4; i++) { await sact(s, 'next'); await look('recap ' + i); }
    await act(s, 'outlook'); await look('outlook');
    await home(s); await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id=i23]').click()); await tick(400); await look('a spend');
    await shut(s); await page.click('#bar-set'); await tick(400); await look('settings', '#view');
    for (const t of ['spends', 'bills', 'cards', 'plan']) { await tab(s, t); await look('tab ' + t, '#view'); }
    // the backup check
    await act(s, 'backup');
    const text = await page.evaluate(() => window.__nv.exported && window.__nv.exported.t);
    await shut(s); await page.evaluate(t => { window.__nv.importText = t; }, text); await act(s, 'restore'); await look('restore a backup'); await sact(s, 'health'); await look('backup check');
    ok(!seen.length, lang + ': nothing on the new screens is left in English', seen);
    ok(!wide.length && !s.errs.length, lang + ' at 320: nothing runs off the side, no page errors', [wide, s.errs]);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
