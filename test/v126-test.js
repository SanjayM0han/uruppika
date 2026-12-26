// 1.26: another money app's export, the price book, donations, and the KSEB bill estimate.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');   // invented cards, bills and goals to start from
const INBOX = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox.json'), 'utf8'));
const LATER = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox-later.json'), 'utf8'));
const SHOTS = path.join(ROOT, 'build', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };

async function open(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: opts.theme === 'dark' ? 'dark' : 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  if (opts.native !== false) await page.addInitScript(MOCK, Object.assign({ inbox: INBOX, data: opts.data === undefined ? SAMPLE : opts.data, grant: opts.grant !== false, theme: opts.theme, crash: opts.crash }, opts.mock || {}));
  await page.clock.install({ time: new Date('2026-12-02T14:30:00+05:30') });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json']));
const month = (page, k) => page.evaluate(k => JSON.parse(window.__st.files['m-' + k + '.json'] || '{"items":[]}'), k);
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
// Where things live in the new layout. 'log' and 'month' are the two halves of Spends; 'salary', 'savings' and 'limits' are the three views of Plan; 'money' and 'cards' are the two views of Money; Settings sits behind the gear; Ask opens from the top bar.
// Settings opens on a short list of its parts since 1.31. The older checks were written for every part on one page, which the list still offers.
const allSet = async page => {
  if (await page.isVisible('#view[data-sec=all]')) return;
  if (await page.isVisible('[data-nav=settings]')) await page.click('[data-nav=settings]');
  else if (!(await page.isVisible('#set-all'))) await page.click('[data-nav=back]');
  await page.click('#set-all');
};
const nav = async (page, to) => {
  const half = { log: 'log', month: 'month' }[to], view = { plan: 'salary', salary: 'salary', savings: 'savings', limits: 'limits', tools: 'tools' }[to];
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]');
  if (['home', 'log', 'month', 'bills', 'settings', 'ask'].indexOf(to) < 0 && !(await page.isVisible('a[data-tab=plan]'))) { await allSet(page); await page.click('#set-simple [data-v="0"]'); }
  if (to === 'ask') return page.click('[data-nav=ask]');
  if (to === 'settings') return allSet(page);
  await page.click('a[data-tab=' + (half ? 'spends' : view ? 'plan' : to === 'money' ? 'cards' : to) + ']');
  if (half) await page.click('[data-act=seg][data-seg=' + half + ']');
  if (view && view !== 'tools') await page.click('[data-act=pseg][data-pseg=' + view + ']');
  if (to === 'cards' || to === 'money') await page.click('[data-act=mseg][data-mseg=' + (to === 'cards' ? 'cards' : 'all') + ']');
  if (to === 'cards') for (const act of ['cardsall', 'debitall', 'rulesall']) {   // open the folded lists so every card can be reached
    const b = await page.$('[data-act=' + act + ']');
    if (b && /^Show (all|the other)/.test(await b.textContent())) await b.click();
  }
};
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const TODAY = '2026-12-02';
const dayItems = async (page, d) => (await month(page, d.slice(0, 7))).items.filter(i => i.d === d);

const xOf = async page => (await core(page)).x;
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const tool = async (page, tick, act) => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + act + ']'); await tick(300); };
const type = async (page, tick, sel, v) => { await page.fill(sel, v); await tick(60); };
const bring = async (page, tick, text) => { await nav(page, 'settings'); await tick(100); await page.evaluate(t => { window.__nv.stmt = JSON.stringify({ kind: 'text', text: t }); }, text); await page.click('#imp-app'); await tick(400); };
// the export of an app that names a type and a category, with the month first in its dates
const APP1 = ['Date,Account,Category,Subcategory,Note,INR,Income/Expense,Description,Amount,Currency',
  '10/03/2026,Cash,Food,Lunch,Meals at the office,150,Expense,,150,INR', '10/15/2026,Bank,Transportation,,Uber to airport,620,Expense,,620,INR', '10/20/2026,Bank,Salary,,October pay,42000,Income,,42000,INR',
  '10/21/2026,Bank,Entertainment,,Cinema,300,Expense,,300,INR', '10/22/2026,Bank,Insurance,,Term cover,1200,Expense,,1200,INR', '10/25/2026,Bank,Transfer,,To savings,5000,Transfer-Out,,5000,INR', '10/28/2026,Cash,Pets,,Dog food,450,Expense,,450,INR'].join('\n');
// the export of an app that writes spending with a minus and uses semicolons
const APP2 = ['account;category;currency;amount;payment_type;note;date', 'Cash;Groceries;INR;-450.00;CASH;Vegetables;2026-09-03 10:00:00', 'Bank;Salary;INR;42000.00;TRANSFER;September pay;2026-09-01 09:00:00', 'Card;Health & Fitness;INR;-900.00;CREDIT_CARD;Gym;2026-09-05 18:30:00'].join('\n');

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let x, it, body, oct;

  console.log('A. bringing in another money app’s entries');
  await nav(page, 'settings'); await tick(100);
  ok(/Bring in from another money app\s*Its Excel or CSV export, with a date, an amount, a category and a note for each entry\./.test(await txt(page, '#imp-app')), 'Settings offers it', await txt(page, '#imp-app'));
  await bring(page, tick, APP1);
  body = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'Bring in a statement' && /6 rows from Sat 3 Oct 2026 to Wed 28 Oct 2026: 5 payments and 1 credit\./.test(body), 'the file is read with the month first, and the transfer between accounts is left out', body.slice(0, 200));
  ok(/4 payments go in as spends, ₹1,520\./.test(await txt(page, '#st-sum')) && /1 is kept outside the daily limit/.test(await txt(page, '#st-sum')), 'spends are told from an insurance payment', await txt(page, '#st-sum'));
  ok(/Meals at the office\s*Sat 3 Oct, Spend, Food/.test(await txt(page, '#st-list')) && /Uber to airport\s*Thu 15 Oct, Spend, Travel/.test(await txt(page, '#st-list')) && /Cinema\s*Wed 21 Oct, Spend, Fun/.test(await txt(page, '#st-list')) && /Dog food\s*Wed 28 Oct, Spend, Other/.test(await txt(page, '#st-list')), 'each entry keeps its note and shows the category it will get', await txt(page, '#st-list'));
  await page.check('#st-inc'); await tick(60); await page.click('#st-go'); await tick(400);
  oct = (await month(page, '2026-10')).items;
  it = n => oct.find(i => i.n === n);
  ok(it('Meals at the office') && it('Meals at the office').c === 'food' && it('Meals at the office').a === 150 && it('Meals at the office').d === '2026-10-03' && it('Uber to airport').c === 'travel' && it('Cinema').c === 'fun' && it('Dog food').c === 'other' && it('Term cover').o === 1, 'they go into October with their categories', oct.map(i => [i.n, i.c, i.d, i.o]));
  ok(!oct.some(i => /savings/i.test(i.n)) && (await core(page)).inc.some(i => i.a === 42000 && i.d === '2026-10-20'), 'the transfer is not a spend, and the salary goes in as money that came in');
  ok(/^Added 4 spends, 1 other payment and 1 credit from the statement\./.test(await toastOf(page)), 'the app says what it added', await toastOf(page));
  await bring(page, tick, APP1);
  ok(/No new spend was found\./.test(await txt(page, '#st-sum')) && /5 are already in the log and left out\./.test(await txt(page, '#st-sum')), 'the same file a second time adds nothing', await txt(page, '#st-sum'));
  await bring(page, tick, APP2);
  body = await txt(page, '#sheet-body');
  ok(/3 rows from Tue 1 Sep 2026 to Sat 5 Sep 2026: 2 payments and 1 credit\./.test(body) && /Vegetables\s*Thu 3 Sep, Spend, Groceries/.test(await txt(page, '#st-list')) && /Gym\s*Sat 5 Sep, Spend, Health/.test(await txt(page, '#st-list')), 'a file with semicolons and minus signs is read too: minus is money out, the rest came in', [body.slice(0, 120), await txt(page, '#st-list')]);
  await page.click('#st-go'); await tick(400);
  x = (await month(page, '2026-09')).items;
  ok(x.find(i => i.n === 'Vegetables').c === 'grocery' && x.find(i => i.n === 'Gym').c === 'health' && !x.some(i => i.a === 42000), 'and goes in the same way');
  await bring(page, tick, 'Name,Phone\nAnu,123');
  ok(await txt(page, '#sheet-title') === 'Couldn’t find the columns', 'a file that is not a list of payments is refused as before', await txt(page, '#sheet-title'));

  console.log('B. the price book');
  await nav(page, 'tools'); await tick(150);
  ok((await page.$$('#tools-track li')).length === 11 && /Price book\s*What your regular buys cost, and how that moves[\s\S]*Donations\s*What you gave, with 80G receipts marked/.test(await txt(page, '#tools-track')), 'Tools has the price book and donations', await txt(page, '#tools-track'));
  await page.click('#view [data-act=pricebook]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Price book' && /a litre of milk or petrol, a gas cylinder, a kilo of rice/.test(await txt(page, '#sheet-body')), 'the empty book says what it is for');
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Say what it is.', 'a name is needed');
  await page.fill('#pb-n', 'Milk'); await page.fill('#pb-u', 'litre'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter the price.', 'and a price');
  await page.fill('#pb-p', '56'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok((await xOf(page)).pb.length === 1 && /Milk\s*Since Wed 2 Dec 2026\s*₹56 a litre/.test(await txt(page, '#pb-list')) && await toastOf(page) === 'Added Milk.', 'milk is in the book at today’s price', await txt(page, '#pb-list'));
  await page.click('#pb-list [data-sact=open]'); await tick(250);
  await page.fill('#pb-p', '50'); await page.fill('#pb-d', '2026-06-01'); await page.click('#sheet [data-sact=price]'); await tick(300);
  ok(/Now\s*₹56 a litre\s*Up 12% since Mon 1 Jun 2026, when it was ₹50\./.test(await txt(page, '#pb-card')) && /Wed 2 Dec 2026\s*Up 12%\s*₹56\s*Remove\s*Mon 1 Jun 2026\s*₹50/.test(await txt(page, '#pb-hist')), 'an earlier price shows how far it has moved', [await txt(page, '#pb-card'), await txt(page, '#pb-hist')]);
  await page.fill('#pb-p', '58'); await page.click('#sheet [data-sact=price]'); await tick(300);
  ok(await toastOf(page) === 'Up 16% on the price before.' && (await xOf(page)).pb[0].e.length === 2, 'a second price for the same day takes the place of the first', [await toastOf(page), (await xOf(page)).pb[0].e]);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '126-pricebook.png') });
  await page.click('.sheet-head [data-close]'); await tick(150); await page.click('#view [data-act=pricebook]'); await tick(300);
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.fill('#pb-n', 'milk'); await page.fill('#pb-p', '10'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'That is in the book already.', 'the same thing is not added twice');
  await page.fill('#pb-n', 'Gas cylinder'); await page.fill('#pb-p', '900'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/Up 16% on average since June 2026, across 1 thing\./.test(await txt(page, '#pb-avg')) && /Gas cylinder\s*Since Wed 2 Dec 2026\s*₹900\s*Milk\s*Up 16% since June 2026\s*₹58 a litre/.test(await txt(page, '#pb-list')), 'the book gives the average move of the things with a history', [await txt(page, '#pb-avg'), await txt(page, '#pb-list')]);
  await nav(page, 'tools'); await tick(150);
  ok(/Price book\s*2 things watched/.test(await txt(page, '#tools-track')), 'Tools counts them');

  console.log('C. donations');
  await page.click('#view [data-act=donations]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Donations' && /2026-27/.test(await txt(page, '#sheet-body')) && /Mark the ones that gave an 80G receipt/.test(await txt(page, '#sheet-body')), 'donations open on this financial year');
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Say who it went to.', 'who it went to is needed');
  await page.fill('#dn-w', 'Flood relief fund'); await page.fill('#dn-a', '2000'); await page.check('#dn-g'); await page.click('#sheet [data-sact=save]'); await tick(300);
  it = (await dayItems(page, TODAY)).find(i => i.n === 'Donation, Flood relief fund');
  ok(await toastOf(page) === 'Noted ₹2,000 given to Flood relief fund.' && it && it.o === 1 && it.a === 2000, 'a donation is noted and logged outside the daily limit', [await toastOf(page), it]);
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.fill('#dn-w', 'Temple festival'); await page.fill('#dn-a', '501'); await page.uncheck('#dn-sp'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/Given this year\s*₹2,501\s*₹2,000 of it has an 80G receipt\. Give that figure, with the receipts, to whoever files your return\./.test(await txt(page, '#dn-total')) && /Temple festival\s*Wed 2 Dec\s*₹501\s*Flood relief fund\s*Wed 2 Dec, 80G receipt\s*₹2,000/.test(await txt(page, '#dn-list')), 'the year’s total and the part with receipts', [await txt(page, '#dn-total'), await txt(page, '#dn-list')]);
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.fill('#dn-w', 'School fund'); await page.fill('#dn-a', '1000'); await page.fill('#dn-d', '2026-02-10'); await page.uncheck('#dn-sp'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/2025-26/.test(await txt(page, '#sheet-body')) && /Given this year\s*₹1,000\s*None of it has an 80G receipt marked\./.test(await txt(page, '#dn-total')), 'one from February goes under the financial year before', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=next]'); await tick(250);
  ok(/2026-27/.test(await txt(page, '#sheet-body')) && /₹2,501/.test(await txt(page, '#dn-total')) && await page.isDisabled('#sheet [data-sact=next]'), 'and the years can be stepped through');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '126-donations.png') });
  await page.click('#dn-list [data-sact=edit]'); await tick(250); await page.click('#sheet [data-sact=del]'); await tick(300);
  ok((await xOf(page)).don.length === 2, 'one can be removed'); await page.click('#toast button'); await tick(300);
  ok((await xOf(page)).don.length === 3, 'and brought back');
  await nav(page, 'tools'); await tick(150);
  ok(/Donations\s*₹2,501 given this year/.test(await txt(page, '#tools-track')), 'Tools gives the year’s total', await txt(page, '#tools-track'));

  console.log('D. the KSEB bill');
  ok(/KSEB bill estimate\s*From the meter reading, before the bill comes/.test(await txt(page, '#tools-calc')), 'Tools has the KSEB estimate');
  await page.click('#view [data-act=kseb]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'KSEB bill estimate' && await page.getAttribute('#kb-m [data-v="2"]', 'aria-pressed') === 'true' && await page.$('#kb-card') === null, 'it opens on a two-month bill');
  await type(page, tick, '#kb-a', '12000'); await type(page, tick, '#kb-b', '11990');
  ok(await txt(page, '#kb-bad') === 'The reading now is lower than the last one.', 'a reading that went down is pointed out');
  await type(page, tick, '#kb-b', '12500');
  // 250 units a month for two months: 50 units at each of 3.35, 4.25, 5.35, 7.20 and 8.50 is 1,432.50 a month
  ok(/The bill would be about\s*₹3,152\s*500 units, 250 a month\./.test(await txt(page, '#kb-card')) && /Energy charge\s*Block by block\s*₹2,865\s*Duty\s*A tenth of the energy charge\s*₹286\.5/.test(await txt(page, '#kb-rows')) && /1 more unit in this bill and every unit moves to a higher rate\./.test(await txt(page, '#kb-near')), '500 units in two months, block by block, with duty', [await txt(page, '#kb-card'), await txt(page, '#kb-rows')]);
  await type(page, tick, '#kb-b', '12501');
  ok(/Energy charge\s*Every unit at ₹6\.75\s*₹3,381\.75/.test(await txt(page, '#kb-rows')) && /Above 250 units a month, every unit is charged at the higher rate/.test(await txt(page, '#kb-flat')), 'one unit more and every unit is at the higher rate', await txt(page, '#kb-rows'));
  await type(page, tick, '#kb-b', '12240'); await type(page, tick, '#kb-f', '182'); await type(page, tick, '#kb-s', '10');
  // 120 units a month: 50 x 3.35 + 50 x 4.25 + 20 x 5.35 = 487 a month, 974 for two; duty 97.40; surcharge 240 x 0.10 = 24
  ok(/The bill would be about\s*₹1,277\s*240 units, 120 a month\./.test(await txt(page, '#kb-card')) && /Energy charge\s*Block by block\s*₹974\s*Duty\s*A tenth of the energy charge\s*₹97\.4\s*Fixed charge and meter rent\s*As you typed\s*₹182\s*Fuel surcharge\s*₹24/.test(await txt(page, '#kb-rows')) && await page.$('#kb-near') === null, 'a usual bill with the fixed charge and surcharge typed in', [await txt(page, '#kb-card'), await txt(page, '#kb-rows')]);
  await page.click('#kb-m [data-v="1"]'); await tick(100);
  ok(/240 units, 240 a month\./.test(await txt(page, '#kb-card')) && /11 more units in this bill/.test(await txt(page, '#kb-near')), 'the same units in one month are near the limit', await txt(page, '#kb-out'));
  await page.click('#kb-m [data-v="2"]'); await tick(100);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '126-kseb.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await page.click('#sheet [data-sact=keep]'); await tick(300);
  x = await xOf(page);
  ok(x.kseb.a === 12240 && x.kseb.f === 182 && x.kseb.s === 10 && await page.inputValue('#kb-a') === '12240' && await page.inputValue('#kb-b') === '' && await toastOf(page) === 'Kept. It is the last reading next time.', 'the reading is kept as the last one for next time', x.kseb);
  ok(/in force until Wed 31 Mar 2027\./.test(await txt(page, '#sheet-body')) && await page.$('#kb-old') === null, 'it says until when the rates hold');
  ok(!s.errs.length, 'no page errors', s.errs);

  console.log('E. in Malayalam');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  const NAMES = ['UPI', 'SMS', 'Uruppika', 'KSEB', 'Excel', 'CSV', '80G', 'Milk', 'litre', 'Gas cylinder', 'ID'];
  ok(!(await latinIn(page, '#imp-app', NAMES)).length, 'the Settings button', await txt(page, '#imp-app'));
  for (const [act, title] of [['pricebook', 'വില പുസ്തകം'], ['donations', 'സംഭാവനകൾ'], ['kseb', 'KSEB ബിൽ കണക്ക്']]) {
    await tool(page, tick, act);
    let left = await latinIn(page, '#sheet', NAMES);
    ok(await txt(page, '#sheet-title') === title && !left.length && await overflow(page) <= 0, act + ' is in Malayalam', [await txt(page, '#sheet-title'), left]);
    if (act === 'pricebook') { await page.click('#pb-list [data-sact=open]:has-text("Milk")'); await tick(250); left = await latinIn(page, '#sheet', NAMES); ok(!left.length, 'and one thing in it', left); }
    if (act === 'donations') { await page.click('#sheet [data-sact=add]'); await tick(250); left = await latinIn(page, '#sheet', NAMES); ok(!left.length, 'and adding one', left); }
    if (act === 'kseb') { await type(page, tick, '#kb-b', '12600'); left = await latinIn(page, '#sheet', NAMES); ok(/ബിൽ ഏകദേശം/.test(await txt(page, '#kb-card')) && !left.length, 'and its answer', left); }
  }
  await bring(page, tick, APP1.replace(/2026/g, '2025'));
  ok(!(await latinIn(page, '#sheet', NAMES.concat(['EMI', 'Meals at the office', 'Uber to airport', 'October pay', 'Cinema', 'Term cover', 'Dog food']))).length, 'and the list of what an app’s file holds', await txt(page, '#st-sum'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. another currency, and a narrow dark phone');
  s = await open(browser, { data: '', width: 320, theme: 'dark' }); page = s.page; tick = s.tick;
  await page.click('#w-cur [data-v=AED]'); await tick(60); await page.click('#w-show [data-v="0"]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await nav(page, 'tools'); await tick(150);
  ok(await page.$('#view [data-act=kseb]') === null && await page.$('#view [data-act=pricebook]') !== null, 'outside the rupee the KSEB row is left out and the price book stays');
  await page.click('#view [data-act=pricebook]'); await tick(300); await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#pb-n', 'Petrol'); await page.fill('#pb-u', 'litre'); await page.fill('#pb-p', '2.85'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/Petrol.*AED 2\.85 a litre/.test(await txt(page, '#pb-list')) && await overflow(page) <= 0, 'the price book follows the currency and fits a narrow phone', await txt(page, '#pb-list'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
