// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.51: Purchase impact, a receipt for a spend already logged, and Cashback check.
//  - Purchase impact: a price typed shows what is left today and until payday before and after, what each day would get,
//    the time at work it costs, and whether a savings goal is touched. Nothing is logged. It opens from Tools, from the
//    search box and from a thing on the Wishlist, and can start a Wishlist entry
//  - a scanned receipt with the amount and day of a spend already logged is offered to that spend; attaching it adds no
//    spend, marks the spend so the next receipt does not land on it, and can be undone
//  - Cashback check: for each card with a reward rule, the cashback of the three months before this one against the
//    credits dated after each month, each credit used once
//  - What's new, and the other languages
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
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const shut = async s => { if (await s.page.$eval('#sheet', e => !e.hidden)) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|SIP|Android|PF|NPS|KSEB|ATM|\b[A-Z]{3}\b/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const set = async (s, sel, v) => { await s.page.fill(sel, v); await s.tick(150); };
const sact = async (s, a) => { await s.page.click('#sheet [data-sact=' + a + ']'); await s.tick(350); };
// what a sheet says, a bar between its lines; names the person typed are left out when asked, as they are never translated
const said = (page, sel, bare) => page.evaluate(([sel, bare]) => { const e = document.querySelector(sel).cloneNode(true); if (bare) e.querySelectorAll('[data-keep]').forEach(x => x.remove()); document.body.appendChild(e); const t = e.innerText.replace(/\s*\n+\s*/g, ' | ').replace(/[ \t]+/g, ' ').trim(); e.remove(); return t; }, [sel, !!bare]);
const tool = async (s, group, act) => { await shut(s); await s.page.click('a[data-tab=plan]'); await s.tick(250); if (await s.page.isVisible('#bar-back')) { await s.page.click('#bar-back'); await s.tick(200); } await s.page.click('#tl-jump [data-to=tools-h-' + group + ']'); await s.tick(200); await s.page.click('#tools-' + group + ' [data-act=' + act + ']'); await s.tick(350); };
const home = async s => { await shut(s); await s.page.click('a[data-tab=home]'); await s.tick(300); };
const scan = async (s, raw) => { await home(s); await s.page.evaluate(() => document.querySelector('.home-actions [data-act=btreceipt]').click()); await s.tick(350); await set(s, '#rc-text', raw); await sact(s, 'review'); };
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen:
// salary 32,000 on the 1st, bills 10,500 and savings 6,000 in this month's plan, 3,193 spent since the 1st and 158 of today's 500
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.60'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
const K = '2026-12';
const month = (d, k, list) => { d.months[k] = { items: list, updatedAt: NOW }; };
// a card with a rule, and purchases on it in the two months before this one: 2,000 in October and 4,000 in November
const CARD = (rule, cb) => d => {
  d.core.x.tools = { rewards: [Object.assign({ card: 'c1', cat: '', rate: 5, cap: 500 }, rule || {})] };
  month(d, '2026-11', [{ id: 'n1', d: '2026-11-12', t: NOW - 28 * 864e5, a: 4000, c: 'shopping', n: 'Shoes', m: 'card', k: 'c1' }]);
  month(d, '2026-10', [{ id: 'o1', d: '2026-10-08', t: NOW - 63 * 864e5, a: 2000, c: 'food', n: 'Dinner', m: 'card', k: 'c1' }, { id: 'o2', d: '2026-10-09', t: NOW - 62 * 864e5, a: 900, c: 'food', n: 'Paid by UPI', m: 'upi', k: '' }]);
  d.core.x.cb = cb || [{ id: 'cb1', d: '2026-11-05', a: 100, n: '', i: '2285', k: 'k1' }];
};

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, a, b;

  console.log('A. Purchase impact');
  s = await open(browser, { data: DATA(d => { d.core.x.wish = [{ id: 'w1', n: 'Running shoes', a: 3200, d: '2026-12-01', w: 14, st: '', at: '' }]; }) }); ({ page, tick } = s);
  const core0 = await coreOf(page), n0 = (await items(page, K)).length;
  await page.click('a[data-tab=plan]'); await tick(250); await page.click('#tl-jump [data-to=tools-h-yours]'); await tick(200);
  a = await page.$$eval('#tools-yours button.row .row-title', e => e.map(x => x.textContent));
  ok(a.indexOf('Purchase impact') === a.indexOf('What if') + 1 && await txt(page, '#tools-yours [data-act=btimpact] .row-meta') === 'What a purchase changes before you make it', 'Tools lists it under Budget & goals, after What if', a);
  await page.click('#bar-back'); await tick(200); await page.fill('#tl-q', 'afford'); await tick(250);
  a = await page.$$eval('#view ul[id^="tools-"] li', e => e.filter(x => x.getClientRects().length).map(x => x.dataset.en));
  ok(a.join('|') === 'Purchase impact', 'the search box finds it under “afford”', a);
  await page.click('#view [data-act=btimpact]'); await tick(350);
  ok(await sheetTitle(page) === 'Purchase impact' && /^Nothing is logged\. This only shows what the purchase would change\./.test(await said(page, '#sheet-body')) && await txt(page, '#bt-impact') === 'Type a price to see what it changes.' && await page.isHidden('#bt-impact-more'),
    'it opens empty, says that nothing is logged, and waits for a price', await said(page, '#sheet-body'));
  await set(s, '#bt-price', '5000'); a = await said(page, '#bt-impact');
  ok(a === 'Left today | Now | ₹342 | After | ₹4,658 over | Left to spend until payday | Now | ₹12,307 | After | ₹7,307 | For each day until payday | Now | ₹559 | After | ₹332 | Days until payday | 22 | Days of your daily limit | 10 | Savings goals | On schedule',
    '₹5,000: today goes ₹4,658 over, ₹7,307 is left until payday, each of the 22 days gets ₹332, and the goals are on schedule', a);
  ok(await page.$$eval('#bt-impact .bt-pair > div.bt-low', e => e.length) === 1 && await page.isVisible('#sheet [data-sact=wish]'), 'only the figure that goes over is marked, and the Wishlist button shows');
  await set(s, '#bt-hours', '48'); a = await said(page, '#bt-impact');
  ok(/Time at work to earn it \| 33 hours \|/.test(a) && (await coreOf(page)).x.tools.hours === 48, 'with 48 hours a week it is 33 hours of work, and the hours are kept', [a, (await coreOf(page)).x.tools.hours]);
  await set(s, '#bt-price', '500'); a = await said(page, '#bt-impact'); await set(s, '#bt-price', '100'); b = await said(page, '#bt-impact');
  ok(/Left today \| Now \| ₹342 \| After \| ₹158 over/.test(a) && /Days of your daily limit \| 1 \| Time at work to earn it \| 3\.3 hours/.test(a) && /After \| ₹242 \|/.test(b) && /Days of your daily limit \| 0\.2 \| Time at work to earn it \| 39 minutes/.test(b), 'small prices are told in parts of a day, in hours with one decimal and in minutes', [a, b]);
  await set(s, '#bt-hours', '0'); a = (await coreOf(page)).x.tools.hours; await set(s, '#bt-hours', '200'); b = (await coreOf(page)).x.tools.hours; await set(s, '#bt-hours', '');
  ok(a === 48 && b === 48 && (await coreOf(page)).x.tools.hours === 0 && !/Time at work/.test(await said(page, '#bt-impact')), 'hours that cannot be are not taken, and an emptied box forgets them', [a, b, (await coreOf(page)).x.tools.hours]);
  await set(s, '#bt-price', '15000'); a = await said(page, '#bt-impact');
  ok(/Left to spend until payday \| Now \| ₹12,307 \| After \| ₹2,693 short \| For each day until payday \| Now \| ₹559 \| After \| ₹0 \|/.test(a) && /Savings goals \| May be delayed \| If what is short came out of the goal you save the most for: \| Emergency fund \| 1 month later$/.test(a),
    '₹15,000 is ₹2,693 more than is left: nothing a day, and the goal saved most for would be a month later', a);
  await set(s, '#bt-price', '22000'); a = await said(page, '#bt-impact');
  ok(/After \| ₹9,693 short/.test(a) && /Emergency fund \| 3 months later$/.test(a), '₹22,000 would set it back three months', a);
  await set(s, '#bt-price', 'abc');
  ok(await txt(page, '#bt-impact') === 'Type a price to see what it changes.' && await page.isHidden('#bt-impact-more'), 'a price that is not one shows nothing');
  await set(s, '#bt-price', '2,500');
  b = await coreOf(page);
  ok((await items(page, K)).length === n0 && JSON.stringify(b.x.wish) === JSON.stringify(core0.x.wish) && JSON.stringify(b.goals) === JSON.stringify(core0.goals), 'nothing was logged, and the Wishlist and the goals are as they were');
  await sact(s, 'wish');
  ok(await sheetTitle(page) === 'Add something you want' && await page.inputValue('#ws-a') === '2500' && await page.inputValue('#ws-n') === '', 'Add to Wishlist opens a new thing with the price filled in', [await sheetTitle(page), await page.inputValue('#ws-a').catch(() => null)]);
  await set(s, '#ws-n', 'Headphones'); await sact(s, 'save');
  ok((await coreOf(page)).x.wish.length === 2 && (await coreOf(page)).x.wish[1].a === 2500 && await sheetTitle(page) === 'Wishlist', 'saving it puts it on the Wishlist', (await coreOf(page)).x.wish);
  await page.click('#ws-list [data-sact=open][data-id=w1]'); await tick(300);
  ok(await page.isVisible('#sheet [data-sact=impact]') && await txt(page, '#sheet [data-sact=impact]') === 'See what buying it changes', 'a thing on the Wishlist has a link to Purchase impact');
  await sact(s, 'impact'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Purchase impact' && await page.inputValue('#bt-price') === '3200' && /\| Running shoes \| Price/.test(a) && /Left today \| Now \| ₹342 \| After \| ₹2,858 over/.test(a) && await page.isVisible('#sheet [data-sact=back]') && await page.$('#sheet [data-sact=wish]') === null,
    'it opens with the thing’s name and price worked out, and a way back in place of Add to Wishlist', a);
  await sact(s, 'back');
  ok(await sheetTitle(page) === 'Running shoes' && (await coreOf(page)).x.wish.length === 2, 'Back to Wishlist returns to the thing, and adds nothing');
  await shut(s);
  await page.setViewportSize({ width: 320, height: 640 }); await tool(s, 'yours', 'btimpact'); await set(s, '#bt-price', '1250000'); await set(s, '#bt-hours', '48');
  ok(await overflow(page) <= 0 && /₹12,37,693 short/.test(await said(page, '#bt-impact')), 'at 320 wide a large price fits', [await overflow(page), await said(page, '#bt-impact')]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // with no plan for this salary there is no figure for the days until payday, and no claim about a goal
  s = await open(browser, { data: DATA(d => { d.core.cycles = {}; }) }); ({ page, tick } = s);
  await tool(s, 'yours', 'btimpact'); await set(s, '#bt-price', '5000'); a = await said(page, '#bt-impact');
  ok(/^Left today \| Now \| ₹\S+ \| After \| ₹\S+ over \| Set this month’s salary in Salary plan to see what is left until payday\. \| Days until payday \| 22 \| Days of your daily limit \| 10$/.test(a) && await page.isVisible('#bt-hours'),
    'without this month’s plan it shows today only, and says where to set the salary', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.cycles = {}; d.core.salary = 0; d.core.goals = []; }) }); ({ page, tick } = s);
  await tool(s, 'yours', 'btimpact'); await set(s, '#bt-price', '5000');
  ok(await page.$('#bt-hours') === null && !/Time at work|Savings goals/.test(await said(page, '#bt-impact')) && !s.errs.length, 'with no salary there is no hours box, and no line about work or goals', [await said(page, '#bt-impact'), s.errs]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.goals = []; d.core.x.tools = { hours: 40 }; }) }); ({ page, tick } = s);
  await tool(s, 'yours', 'btimpact');
  ok(await page.inputValue('#bt-hours') === '40', 'hours kept before are filled in');
  await set(s, '#bt-price', '15000'); a = await said(page, '#bt-impact');
  ok(/₹2,693 short/.test(a) && !/Savings goals/.test(a) && /Time at work to earn it \| 81 hours$/.test(a), 'with no goal being saved for, nothing is said about goals', a);
  await s.ctx.close();

  console.log('B. A receipt for a spend that is already logged');
  s = await open(browser, { data: DATA(d => {
    d.months[K].items.push({ id: 'm1', d: '2026-12-10', t: NOW - 3600000, a: 455, c: 'other', n: '', m: 'upi', k: '', s: 'sms-9001', r: 'Rs 455.00 debited from A/c XX4821 by UPI' },
      { id: 'h1', d: '2026-12-10', t: NOW - 3000000, a: 777, c: 'other', n: 'Hidden', m: 'upi', k: '', h: 1 },
      { id: 't1', d: '2026-12-10', t: NOW - 2000000, a: 888, c: 'other', n: 'To savings', m: 'upi', k: '', o: 1, x: 'self' },
      { id: 'c1', d: '2026-12-10', t: NOW - 1000000, a: 999, c: 'other', n: 'ATM', m: 'cash', k: '', o: 1, x: 'atm' });
  }) }); ({ page, tick } = s);
  const r0 = (await items(page, K)).length;
  await scan(s, 'Canteen\nTOTAL 120'); await sact(s, 'next'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Already logged?' && /^A spend of this amount is already logged for that day\. Attach the receipt to it, or log a new spend\. \| Canteen lunch \| Added by you \| ₹120 \| Log it as a new spend \| Back to the receipt$/.test(a),
    'a receipt for ₹120 today finds the lunch already logged, and offers it', a);
  await sact(s, 'back');
  ok(await sheetTitle(page) === 'Review receipt' && await page.inputValue('#rc-total') === '120', 'Back to the receipt returns to the review');
  await sact(s, 'next'); await sact(s, 'use'); a = (await items(page, K)).find(x => x.id === 'i23');
  ok((await items(page, K)).length === r0 && a.rc === 1 && a.n === 'Canteen lunch' && a.c === 'food' && await toast(page) === 'Receipt attached. No new spend was added.Undo' && await page.$eval('#sheet', e => e.hidden),
    'attaching it adds no spend, marks the lunch and leaves its name alone', [(await items(page, K)).length - r0, a, await toast(page)]);
  await page.click('#toast button'); await tick(300); a = (await items(page, K)).find(x => x.id === 'i23');
  ok(a && !a.rc && (await items(page, K)).length === r0, 'Undo takes the mark off again', a);
  await scan(s, 'Canteen\nTOTAL 120'); await sact(s, 'next'); await sact(s, 'use');
  await scan(s, 'Canteen\nTOTAL 120'); await sact(s, 'next');
  ok(await sheetTitle(page) === 'Add a spend' && await page.inputValue('#e-amt') === '120', 'a second receipt of the same amount does not land on the spend that already has one', await sheetTitle(page));
  await sact(s, 'save');
  ok((await items(page, K)).length === r0 + 1, 'and is logged as a spend of its own');
  await scan(s, 'Fresh Mart\nTOTAL 455'); await sact(s, 'next'); a = await said(page, '#sheet-body');
  ok(/\| Other \| Read from a message \| ₹455 \|/.test(a), 'a spend read from a bank message is offered too, by its category when it has no name', a);
  await sact(s, 'use'); a = (await items(page, K)).find(x => x.id === 'm1');
  ok(a.rc === 1 && a.n === 'Fresh Mart' && a.s === 'sms-9001' && (await items(page, K)).length === r0 + 1, 'attaching fills in the name it lacked, and it stays the bank’s spend', a);
  for (const [raw, what] of [['Shop\nTOTAL 777', 'a hidden entry'], ['Shop\nTOTAL 888', 'money moved between your own accounts'], ['Shop\nTOTAL 999', 'cash taken out']]) {
    await scan(s, raw); await sact(s, 'next');
    ok(await sheetTitle(page) === 'Add a spend', what + ' of the same amount is not offered', await sheetTitle(page));
  }
  await scan(s, 'Shop\n09/12/2026\nTOTAL 120'); await sact(s, 'next');
  ok(await sheetTitle(page) === 'Add a spend' && await page.inputValue('#e-date') === '2026-12-09', 'the same amount on another day is not a match', [await sheetTitle(page), await page.inputValue('#e-date').catch(() => null)]);
  await scan(s, 'Canteen\nTOTAL 20'); await sact(s, 'next'); await sact(s, 'fresh');
  ok(await sheetTitle(page) === 'Add a spend' && await page.inputValue('#e-amt') === '20' && await page.inputValue('#e-note') === 'Canteen', 'Log it as a new spend goes on to the spend form with the receipt’s details', await sheetTitle(page));
  await sact(s, 'save');
  ok((await items(page, K)).length === r0 + 2 && !(await items(page, K)).find(x => x.id === 'i22').rc, 'and the spend it could have matched is left unmarked');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // the mark is kept when the app opens again, and the spend says so
  s = await open(browser, { data: DATA(d => { d.months[K].items.find(x => x.id === 'i23').rc = 1; }) }); ({ page, tick } = s);
  await scan(s, 'Canteen\nTOTAL 120'); await sact(s, 'next');
  ok(await sheetTitle(page) === 'Add a spend', 'a spend marked in an earlier session is still not offered', await sheetTitle(page));
  await home(s);
  await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id=i23]').click()); await tick(350);
  ok(await sheetTitle(page) === 'Edit spend' && await txt(page, '#e-rc') === 'A receipt was matched to this spend.', 'its edit screen says a receipt was matched to it', await sheetTitle(page));
  await shut(s);
  await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id=i22]').click()); await tick(350);
  ok(await sheetTitle(page) === 'Edit spend' && await page.$('#e-rc') === null, 'and a spend with no receipt says nothing of it', await sheetTitle(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('C. Cashback check');
  s = await open(browser, { data: DATA(CARD()) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback');
  ok(await page.isVisible('#sheet [data-sact=check]') && await txt(page, '#sheet [data-sact=check]') === 'Check it against your card rules', 'Cashback and rewards has the check');
  await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Cashback check' && / \| Cashback card \| All categories · 5% \| October 2026 \| Expected \| ₹100 \| Credited \| ₹100 \| November 2026 \| Expected \| ₹200 \| Credited \| ₹0 \| Last month, still to come \| ₹200 \| Expected so far this month \| ₹48 \| Add a credit for this card$/.test(a),
    '5% of October’s ₹2,000 came in November; November’s ₹200 is still to come, and December stands at ₹48', a);
  ok(!/Not credited for earlier months|Ask the bank/.test(a) && await page.$$eval('#sheet .bt-pair > div.bt-low', e => e.length) === 0 && !/September|UPI/.test(a), 'last month is not called missing, and a month with nothing on the card is left out');
  await sact(s, 'credit');
  ok(await sheetTitle(page) === 'Add cashback or a reward' && await page.inputValue('#cb-n') === 'Cashback card', 'Add a credit for this card opens a credit in the card’s name', [await sheetTitle(page), await page.inputValue('#cb-n').catch(() => null)]);
  await set(s, '#cb-a', '200'); await sact(s, 'save'); a = await said(page, '#sheet-body');
  ok(await sheetTitle(page) === 'Cashback check' && /November 2026 \| Expected \| ₹200 \| Credited \| ₹200 \| All of it has come \| Expected so far this month/.test(a) && (await coreOf(page)).x.cb.length === 2,
    'saving it comes back to the check, where everything has now come', a);
  await s.ctx.close();
  // a credit dated inside the month it would pay for does not count for that month
  s = await open(browser, { data: DATA(CARD(null, [{ id: 'cb1', d: '2026-10-20', a: 100, n: '', i: '2285', k: 'k1' }, { id: 'cb2', d: '2026-12-02', a: 150, n: 'cashback CARD', i: '', k: '' }, { id: 'cb3', d: '2026-12-03', a: 500, n: 'Another card', i: '', k: '' }])) }); ({ page, tick } = s);
  await tool(s, 'plan', 'btcard');
  ok(await page.isVisible('#sheet [data-sact=check]') && await txt(page, '#sheet [data-sact=check]') === 'Check cashback received', 'Card optimiser has a way to the check');
  await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(/October 2026 \| Expected \| ₹100 \| Credited \| ₹100 \| November 2026 \| Expected \| ₹200 \| Credited \| ₹50 \| Last month, still to come \| ₹150 \|/.test(a),
    'a credit dated in October is not October’s; one typed in the card’s name pays October first and the rest goes to November; another card’s credit is not counted', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA(CARD(null, [{ id: 'cb1', d: '2026-10-20', a: 100, n: '', i: '2285', k: 'k1' }, { id: 'cb2', d: '2026-11-30', a: 30, n: '', i: '2285', k: 'k2' }])) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback'); await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(/October 2026 \| Expected \| ₹100 \| Credited \| ₹30 \| November 2026 \| Expected \| ₹200 \| Credited \| ₹0 \| Not credited for earlier months \| ₹70 \| Last month, still to come \| ₹200 \|/.test(a) && /Ask the bank about what has not come, or add the credit if it came another way\.$/.test(a) && await page.$$eval('#sheet .bt-pair > div.bt-low', e => e.length) === 1,
    'what an earlier month is short by is marked and named, with what to do about it', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA(CARD({ cap: 150 }, [])) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback'); await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(/October 2026 \| Expected \| ₹100 \|/.test(a) && /November 2026 \| Expected \| ₹150 \|/.test(a) && /Not credited for earlier months \| ₹100 \| Last month, still to come \| ₹150 \| Expected so far this month \| ₹48/.test(a), 'a monthly cap holds each month to it', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA(CARD({ cat: 'food', cap: 0 }, [])) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback'); await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(/\| Food · 5% \| October 2026 \| Expected \| ₹100 \| Credited \| ₹0 \| Not credited for earlier months \| ₹100 \| Add a credit for this card/.test(a) && !/November|so far this month/.test(a), 'a rule for one category counts only that category', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.x.tools = { rewards: [{ card: 'c1', cat: '', rate: 5, cap: 0 }] }; }) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback'); await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(/No purchase on this card earned cashback in the last three months\. \| Expected so far this month \| ₹48 \|/.test(a), 'a card with nothing on it in those months says so', a);
  await s.ctx.close();
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback'); await sact(s, 'check'); a = await said(page, '#sheet-body');
  ok(a === 'Set a reward rule for a card first. Card optimiser keeps the rules. | Card optimiser', 'with no reward rule it says where the rules are kept', a);
  await sact(s, 'rules');
  ok(await sheetTitle(page) === 'Card optimiser' && !s.errs.length, 'and the button opens Card optimiser', [await sheetTitle(page), s.errs]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.cards = d.core.cards.filter(c => c.kind !== 'credit'); }) }); ({ page, tick } = s);
  await tool(s, 'plan', 'cashback');
  ok(await page.$('#sheet [data-sact=check]') === null && await page.isVisible('#sheet [data-sact=add]') && !s.errs.length, 'with no credit card the check is not offered', s.errs);
  await s.ctx.close();

  console.log('D. What’s new');
  const NOTE = /^New in 1\.60\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./;
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.50'; }) }); ({ page, tick } = s);
  ok((await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).some(x => NOTE.test(x)), 'someone coming from 1.50 is told on Home what is new');
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.60' && (await page.$$eval('#wn-51 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Purchase impact|Receipts find what is logged|Cashback check' && await page.$('#wn-50') === null,
    'What’s new lists the three things of 1.51 under this version’s, and does not repeat 1.50', await page.$$eval('#wn-51 li .row-title', e => e.map(x => x.textContent)));
  await page.click('#sheet [data-sact=ok]'); await tick(300);
  ok((await coreOf(page)).ver === '1.60' && (await callouts(page)).indexOf('New in 1.60') < 0, 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.49'; }) }); ({ page, tick } = s);
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-list li')).length === 19 && (await page.$$('#wn-51 li')).length === 3 && (await page.$$('#wn-50 li')).length === 4 && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).slice(0, 2).join('|') === 'Also new in 1.51|Also new in 1.50' && await page.$('#wn-49') === null, 'someone coming from 1.49 also gets what 1.50 brought', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await shut(s);
  await page.click('#bar-set'); await tick(300);
  ok(/Uruppika 1\.60/.test(await txt(page, '#view')) && !s.errs.length, 'Settings says the version', (await txt(page, '#view')).match(/Uruppika \d\.\d+/));
  await s.ctx.close();

  console.log('E. The other languages');
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.49'; d.core.lang = lang; CARD(null, [{ id: 'cb1', d: '2026-10-20', a: 100, n: '', i: '2285', k: 'k1' }, { id: 'cb2', d: '2026-11-30', a: 30, n: '', i: '2285', k: 'k2' }])(d);
      d.core.x.tools.hours = 48; d.core.x.wish = [{ id: 'w1', n: 'Running shoes', a: 3200, d: '2026-12-01', w: 14, st: '', at: '' }]; }), w: 320, h: 760 }); ({ page, tick } = s);
    const note = (await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).filter(x => /1\.60/.test(x)).join(' ');
    if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) { await page.click('#review-box summary'); await tick(200); }
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-51'), wn50 = await txt(page, '#wn-50'), head = (await page.$$eval('.wn-h', e => e.map(x => x.textContent)))[0];
    ok(/1\.60/.test(note) && !latin(note).length && !latin(wn).length && wn.length > 150 && !latin(wn50).length && /1\.51/.test(head) && !latin(head).length && await overflow(page) <= 0 && !s.errs.length,
      lang + ' at 320: the note on Home and What’s new are in the language, and nothing is too wide', [latin(note + ' ' + wn + ' ' + wn50 + ' ' + head), await overflow(page), s.errs]);
    const seen = [], wide = [];   // names the person typed stay as typed, so they are taken out before looking for English
    const look = async what => { await tick(250); const t = await sheetTitle(page) + ' | ' + await said(page, '#sheet-body', true); const l = latin(t.replace(/Running shoes|Cashback card/g, ' ')); if (l.length) seen.push(what + ': ' + l.join(' ')); if (await overflow(page) > 0) wide.push(what); return t; };
    await tool(s, 'yours', 'btimpact'); await look('impact, empty');
    await set(s, '#bt-price', '5000'); await look('impact, 5000'); await set(s, '#bt-price', '15000'); a = await look('impact, 15000'); await set(s, '#bt-price', '22000'); await look('impact, 22000');
    await set(s, '#bt-price', '100'); await look('impact, minutes'); await set(s, '#bt-price', '500'); await look('impact, hours');
    ok(/₹2,693/.test(a) && /\b1\b/.test(a), lang + ': Purchase impact shows the same figures', a);
    await tool(s, 'track', 'wish'); await page.click('#ws-list [data-sact=open]'); await look('wishlist item'); await sact(s, 'impact'); await look('impact, from the wishlist');
    await tool(s, 'plan', 'cashback'); await look('cashback'); await sact(s, 'check'); b = await look('cashback check');
    ok(/₹70/.test(b) && /2026/.test(b), lang + ': Cashback check shows the same figures', b);
    await tool(s, 'plan', 'btcard'); await look('card optimiser');
    await scan(s, 'Canteen\nTOTAL 120'); await sact(s, 'next'); await look('receipt match'); await sact(s, 'use'); await tick(200);
    const tst = await toast(page); if (latin(tst).length) seen.push('toast: ' + tst);
    await page.click('a[data-tab=plan]'); await tick(250); if (await page.isVisible('#bar-back')) { await page.click('#bar-back'); await tick(200); }
    await page.click('#tl-jump [data-to=tools-h-yours]'); await tick(200);
    const row = await txt(page, '#tools-yours [data-act=btimpact]'); if (latin(row).length) seen.push('tool row: ' + row);
    ok(!seen.length && !wide.length && !s.errs.length, lang + ' at 320: nothing on the new screens is left in English, and nothing is too wide', [seen, wide, s.errs]);
    await s.ctx.close();
  }
  // with no rule and with no plan, the two short screens
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.lang = lang; d.core.cycles = {}; }), w: 320 }); ({ page, tick } = s);
    await tool(s, 'yours', 'btimpact'); await set(s, '#bt-price', '5000'); a = await said(page, '#sheet-body', true);
    await tool(s, 'plan', 'cashback'); await sact(s, 'check'); b = await said(page, '#sheet-body', true);
    ok(!latin(a).length && !latin(b).length && await overflow(page) <= 0 && !s.errs.length, lang + ': the screens that ask for a plan or a rule are in the language', [latin(a + ' ' + b), s.errs]);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
