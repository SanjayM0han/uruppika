// 1.20: sums in an amount box, sub-categories, split payments, repeating spends, money I owe, the calendar and a report for any dates. Drives the page in a headless browser with a stand-in for the phone ("TPNative"), fed by the real parser's output.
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
// 1.39: a new install opens the list of what to connect after the welcome sheet; these parts are about what comes after it
const pastList = async (page, tick) => { if (await page.isVisible('#lk-done')) { await page.click('#lk-done'); await tick(250); } };
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const TODAY = '2026-12-02';
const dayItems = async (page, d) => (await month(page, d.slice(0, 7))).items.filter(i => i.d === d);

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let c, m, it;

  console.log('A. a sum in an amount box');
  await page.fill('#q-amt', '120+45'); await page.focus('#q-note'); await tick(60);
  ok(await page.inputValue('#q-amt') === '165', 'a sum typed on Home becomes its answer when the box is left', await page.inputValue('#q-amt'));
  await page.fill('#q-note', 'vegetables'); await page.click('#q-go'); await tick(250);
  it = (await dayItems(page, TODAY)).find(i => i.n === 'Vegetables');
  ok(it && it.a === 165 && it.c === 'grocery' && it.sc === 'grocery.veg' && await toastOf(page) === 'Logged ₹165.', 'and is logged as one spend, with a sub-category guessed from the note', it);
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  ok(await page.$('#sheet .field .calc-b') !== null, 'an amount box has a plus button');
  await page.fill('#e-amt', '100+50*2'); await tick(60);
  ok(await txt(page, '#sheet .calc-o') === '= ₹200', 'the answer shows as the sum is typed, with times before plus', await txt(page, '#sheet .calc-o'));
  await page.click('#sheet .field .calc-b'); await tick(60);
  ok(await page.inputValue('#e-amt') === '200+', 'the plus button carries the answer on', await page.inputValue('#e-amt'));
  await page.type('#e-amt', '25.5'); await tick(60);
  ok(await txt(page, '#sheet .calc-o') === '= ₹225.5', 'and adds the next amount', await txt(page, '#sheet .calc-o'));
  await page.fill('#e-note', 'Stationery'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = (await month(page, '2026-12')).items.find(i => i.n === 'Stationery');
  ok(it && it.a === 225.5, 'the spend is saved at the answer', it);
  await page.click('[data-act=addpast]'); await tick(250);
  await page.fill('#e-amt', '1,200-200'); await page.fill('#e-note', 'Shirt'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = (await month(page, '2026-12')).items.find(i => i.n === 'Shirt');
  ok(it && it.a === 1000 && it.sc === 'shop.wear', 'a minus works, with commas in the figures', it);

  console.log('B. sub-categories');
  await nav(page, 'home'); await tick(150);
  await page.fill('#q-note', 'petrol 500'); await tick(60); await page.click('#q-go'); await tick(250);
  it = (await dayItems(page, TODAY)).find(i => i.n === 'Petrol');
  ok(it && it.c === 'travel' && it.sc === 'travel.fuel', 'petrol goes under Travel as Fuel', it);
  await nav(page, 'log'); await tick(200);
  ok(/Petrol\s*Travel, Fuel, UPI/.test(await txt(page, '#view')), 'the log names the sub-category', (await txt(page, '#view')).slice(0, 400));
  await page.click('[data-act=edit][data-id="' + it.id + '"]'); await tick(250);
  ok((await page.$$eval('#e-subs .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join('|') === 'Fuel:true|Auto and cab:false|Bus and train:false|Parking and toll:false|+ New:null', 'the form offers the sub-categories of Travel, with Fuel picked', await page.$$eval('#e-subs .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed'))));
  await page.click('#e-chips [data-cat=food]'); await tick(60);
  ok((await page.$$eval('#e-subs .chip', e => e.map(x => x.textContent))).join('|') === 'Eating out|Delivery|Canteen and mess|+ New' && !(await page.$('#e-subs [aria-pressed=true]')), 'another category brings its own, with none picked');
  await page.click('#e-chips [data-cat=travel]'); await tick(60);
  await page.click('#e-subs [data-sact=subnew]'); await tick(60); await page.fill('#e-subname', 'Tyres'); await page.click('#sheet [data-sact=subadd]'); await tick(80);
  ok(/Tyres:true/.test((await page.$$eval('#e-subs .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join('|')), 'a new one can be added on the spot, and is picked');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); it = (await dayItems(page, TODAY)).find(i => i.n === 'Petrol');
  ok(c.x.subs.own.length === 1 && c.x.subs.own[0].n === 'Tyres' && c.x.subs.own[0].c === 'travel' && it.sc === c.x.subs.own[0].id, 'it is kept and the spend carries it', [c.x.subs, it.sc]);
  await page.fill('#lg-q', 'tyres'); await tick(400);
  ok(/1 entry, ₹500 in all\./.test(await txt(page, '#lg-n')), 'the log can be searched by sub-category', await txt(page, '#lg-n'));
  await page.fill('#lg-q', ''); await tick(400);

  console.log('C. one payment split across categories');
  await nav(page, 'home'); await tick(150);
  await page.fill('#q-note', 'lulu 2000'); await tick(60); await page.click('#q-go'); await tick(250);
  it = (await dayItems(page, TODAY)).find(i => i.n === 'Lulu');
  const before = (await dayItems(page, TODAY)).length;
  await nav(page, 'log'); await tick(200); await page.click('[data-act=edit][data-id="' + it.id + '"]'); await tick(250);
  ok(/Split across categories/.test(await txt(page, '#e-more')) && /Repeat this spend/.test(await txt(page, '#e-more')), 'a spend offers to be split or repeated', await txt(page, '#e-more'));
  await page.click('#sheet [data-sact=split]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Split this payment' && /₹2,000 · Lulu/.test(await txt(page, '#sheet-body')) && await txt(page, '#sp-rest') === '₹2,000' && await page.isDisabled('#sp-go') && !(await page.$('#sp-chips [data-cat=grocery]')), 'the split sheet starts with all of it in its own category', await txt(page, '#sp-list'));
  await page.click('#sheet [data-sact=add]'); await tick(60);
  ok(await txt(page, '#s-err') === 'Enter how much this part is.', 'a part needs an amount', await txt(page, '#s-err'));
  await page.fill('#sp-a', '2000'); await page.click('#sheet [data-sact=add]'); await tick(60);
  ok(await txt(page, '#s-err') === 'A part has to be less than the ₹2,000 that is left.', 'and has to leave something behind', await txt(page, '#s-err'));
  await page.fill('#sp-a', '350'); await page.click('#sheet [data-sact=add]'); await tick(60);
  ok(await txt(page, '#s-err') === 'Pick a category for this part.', 'and a category', await txt(page, '#s-err'));
  await page.click('#sp-chips [data-cat=shop]'); await page.click('#sheet [data-sact=add]'); await tick(80);
  await page.fill('#sp-a', '100+50'); await page.click('#sp-chips [data-cat=health]'); await page.click('#sheet [data-sact=add]'); await tick(80);
  ok(/Shopping\s*₹350\s*Remove\s*Health\s*₹150\s*Remove\s*Groceries\s*What is left stays here\s*₹1,500/.test(await txt(page, '#sp-list')) && !(await page.isDisabled('#sp-go')), 'parts are listed with what is left', await txt(page, '#sp-list'));
  await page.click('#sp-go'); await tick(300);
  let parts = (await dayItems(page, TODAY)).filter(i => i.sg === it.id);
  ok(parts.length === 3 && parts.map(i => i.c + ':' + i.a).sort().join() === 'grocery:1500,health:150,shop:350' && parts.every(i => i.n === 'Lulu' && i.d === TODAY && i.m === it.m) && (await dayItems(page, TODAY)).length === before + 2 && await toastOf(page) === 'Split into 3 spends.',
    'the payment becomes three spends that add up to it', parts.map(i => [i.c, i.a]));
  ok(/Lulu\s*Shopping, UPI, part of a split/.test(await txt(page, '#view')), 'each says it is part of a split', (await txt(page, '#view')).slice(0, 500));
  await page.click('#toast button'); await tick(250);
  ok((await dayItems(page, TODAY)).length === before && (await dayItems(page, TODAY)).find(i => i.id === it.id).a === 2000 && !(await dayItems(page, TODAY)).find(i => i.id === it.id).sg, 'Undo puts it back as one');
  await page.click('[data-act=edit][data-id="' + it.id + '"]'); await tick(250); await page.click('#sheet [data-sact=split]'); await tick(250);
  await page.fill('#sp-a', '500'); await page.click('#sp-chips [data-cat=shop]'); await page.click('#sheet [data-sact=add]'); await page.click('#sp-go'); await tick(300);
  parts = (await dayItems(page, TODAY)).filter(i => i.sg === it.id);
  const other = parts.find(i => i.id !== it.id);
  await page.click('[data-act=edit][data-id="' + other.id + '"]'); await tick(250);
  ok(/Join the split back into one/.test(await txt(page, '#e-more')), 'a part offers to join the split back');
  await page.click('#sheet [data-sact=join]'); await tick(300);
  const joined = (await dayItems(page, TODAY)).find(i => i.id === it.id);
  ok((await dayItems(page, TODAY)).length === before && joined.a === 2000 && !joined.sg && joined.c === 'grocery' && await toastOf(page) === 'Joined back into one spend of ₹2,000.', 'joining gives the one spend again', joined);

  console.log('D. repeating spends');
  await nav(page, 'tools'); await tick(200);
  ok(/Repeating spends\s*Milk every day, the paper every month/.test(await txt(page, '#tools-track')) && /Money I owe\s*Borrowed from a friend or the family/.test(await txt(page, '#tools-plan')), 'Tools has the two new rows', (await txt(page, '#tools-track')).slice(0, 300));
  await page.click('[data-act=repeats]'); await tick(250); await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.click('#sheet [data-sact=save]'); await tick(60);
  ok(await txt(page, '#s-err') === 'Say what it is.', 'a repeating spend needs a name', await txt(page, '#s-err'));
  await page.fill('#rp-n', 'Milk'); await tick(60);
  ok(await page.getAttribute('#rp-chips [data-cat=grocery]', 'aria-pressed') === 'true', 'the category follows the name');
  await page.fill('#rp-a', '60'); await page.click('#sheet [data-sact=save]'); await tick(600);
  c = await core(page); let milk = (await dayItems(page, TODAY)).filter(i => i.rp);
  ok(c.x.rep.length === 1 && c.x.rep[0].ev === 'd' && c.x.rep[0].last === TODAY && milk.length === 1 && milk[0].a === 60 && milk[0].n === 'Milk' && milk[0].c === 'grocery' && milk[0].sc === 'grocery.milk' && !milk[0].o && await toastOf(page) === 'Added a repeating spend of ₹60.',
    'one for every day is added today, in the daily limit', [c.x.rep[0], milk[0]]);
  ok(/Milk\s*Every day\s*Next on Thu 3 Dec\s*₹60/.test(await txt(page, '#rp-list')) && /About ₹1,800 a month goes on these by itself\./.test(await txt(page, '#sheet-body')), 'the list says when it comes next and what it adds up to', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#rp-n', 'Newspaper'); await page.fill('#rp-a', '250'); await page.click('#rp-ev [data-v=m]'); await tick(60);
  ok(await page.isVisible('#rp-domf') && !(await page.isVisible('#rp-dow')), 'a monthly one asks for the date');
  await page.fill('#rp-dom', '1'); await page.fill('#rp-from', '2026-10-15'); await page.click('#rp-in'); await page.click('#sheet [data-sact=save]'); await tick(600);
  const all = (await month(page, '2026-11')).items.concat((await month(page, '2026-12')).items).filter(i => i.n === 'Newspaper');
  ok(all.length === 2 && all.map(i => i.d).sort().join() === '2026-11-01,2026-12-01' && all.every(i => i.a === 250 && i.o === 1 && i.x === 'manual' && i.rp) && await toastOf(page) === 'Added 2 repeating spends, ₹500 in all.',
    'one that started earlier is caught up, outside the daily limit when asked', all.map(i => [i.d, i.o]));
  ok(/Newspaper\s*Every month on the 1st, not in the daily limit\s*Next on Fri 1 Jan/.test(await txt(page, '#rp-list')), 'and listed with its day', await txt(page, '#rp-list'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.clock.fastForward('48:00:00'); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await tick(600);
  milk = (await month(page, '2026-12')).items.filter(i => i.n === 'Milk' && i.rp);
  ok(milk.length === 3 && milk.map(i => i.d).sort().join() === '2026-12-02,2026-12-03,2026-12-04' && (await core(page)).x.rep.find(r => r.n === 'Milk').last === '2026-12-04', 'two days on, the days in between are added when the app comes back', milk.map(i => i.d));
  await nav(page, 'tools'); await tick(200); await page.click('[data-act=repeats]'); await tick(250);
  await page.click('#rp-list [data-sact=open]'); await tick(250); await page.click('#rp-off'); await page.click('#sheet [data-sact=save]'); await tick(400);
  ok((await core(page)).x.rep.find(r => r.n === 'Milk').off === 1 && /Milk\s*Every day\s*Paused/.test(await txt(page, '#rp-list')), 'one can be paused', await txt(page, '#rp-list'));
  await page.click('.sheet-head [data-close]'); await tick(100);

  console.log('E. money I owe');
  await page.click('[data-act=owe]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Money I owe' && /A bank loan or an EMI goes under Bills\./.test(await txt(page, '#sheet-body')), 'it opens with what it is for');
  await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#ow-w', 'Rahul'); await page.fill('#ow-a', '5000'); await page.fill('#ow-by', '2026-12-06'); await page.click('#sheet [data-sact=save]'); await tick(300);
  c = await core(page);
  ok(c.x.owe.length === 1 && c.x.owe[0].w === 'Rahul' && c.x.owe[0].a === 5000 && c.x.owe[0].by === '2026-12-06' && await toastOf(page) === 'Noted ₹5,000 borrowed from Rahul.' && /You owe ₹5,000 to 1 person\./.test(await txt(page, '#sheet-body')) && /Rahul\s*Since Fri 4 Dec 2026\s*Due on Sun 6 Dec\s*₹5,000/.test(await txt(page, '#ow-list')),
    'a debt is noted and listed with its date', await txt(page, '#sheet-body'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'home'); await tick(200);
  ok(/You owe Rahul ₹5,000\s*It is to be given back by Sun 6 Dec\./.test(await txt(page, '#view')), 'Home reminds of one that is due soon', (await txt(page, '#view')).slice(0, 300));
  await nav(page, 'money'); await tick(200);
  ok(/You owe\s*Rahul\s*Borrowed, still to give back\s*₹5,000/.test(await txt(page, '#view')), 'Money lists it', (await txt(page, '#view')).slice(0, 400));
  await page.click('#mo-owe [data-act=owe]'); await tick(250); await page.click('#ow-list [data-sact=open]'); await tick(250); await page.click('#sheet [data-sact=pay]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Paid back to Rahul' && await page.inputValue('#op-a') === '5000', 'a repayment starts at all that is owed');
  await page.fill('#op-a', '6000'); await page.click('#sheet [data-sact=save]'); await tick(60);
  ok(await txt(page, '#s-err') === 'That is more than the ₹5,000 you owe.', 'more than is owed is refused', await txt(page, '#s-err'));
  await page.fill('#op-a', '2000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  c = await core(page); it = (await month(page, '2026-12')).items.find(i => i.n === 'Paid back to Rahul');
  ok(c.x.owe[0].pay.length === 1 && c.x.owe[0].pay[0].a === 2000 && it && it.a === 2000 && it.o === 1 && it.x === 'manual' && await toastOf(page) === 'Noted. You still owe Rahul ₹3,000.' && /Rahul\s*Since Fri 4 Dec 2026, ₹2,000 paid back\s*Due on Sun 6 Dec\s*₹3,000/.test(await txt(page, '#ow-list')),
    'part paid back is noted, logged outside the daily limit, and taken off', [c.x.owe[0], it]);
  await page.click('.sheet-head [data-close]'); await tick(100);

  console.log('F. the month: a calendar to tap, a ring, and categories that open');
  await nav(page, 'month'); await tick(250);
  ok((await page.$$('.cal-c')).length === 31 && /^\d/.test(await txt(page, '.cal-c[data-d="2026-12-02"] .cal-a')) && await txt(page, '.cal-c[data-d="2026-12-02"] .cal-d') === '2' && await page.isDisabled('.cal-c[data-d="2026-12-20"]') && /Tap a day to see what was spent on it\./.test(await txt(page, '#view')),
    'each day of the calendar shows what was spent and can be tapped', await txt(page, '.cal-c[data-d="2026-12-02"]'));
  await page.click('.cal-c[data-d="2026-12-02"]'); await tick(250);
  const n2 = (await dayItems(page, TODAY)).filter(i => !i.h).length;
  ok(await txt(page, '#sheet-title') === 'Wed 2 Dec 2026' && (await page.$$('#dy-list li')).length === n2 && /spent of ₹\d/.test(await txt(page, '#sheet-body')), 'a day opens with its spends', [await txt(page, '#sheet-title'), (await page.$$('#dy-list li')).length, n2]);
  await page.click('#sheet [data-sact=add]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Add a spend' && await page.inputValue('#e-date') === TODAY, 'and a spend can be added for that day');
  await page.click('.sheet-head [data-close]'); await tick(100);
  const segs = await page.$$('#donut circle.dn');
  ok(segs.length >= 3 && segs.length <= 6 && /^Groceries: ₹[\d,.]+$/.test(await page.getAttribute('#donut circle.dn', 'aria-label')) && await page.$$eval('#donut circle.dn', e => e.every(x => x.getAttribute('role') === 'button' && /: ₹[\d,.]+$/.test(x.getAttribute('aria-label')))) && /spent$/.test(await txt(page, '#donut .donut-mid')) && (await page.$$('#cat-bars .dn-dot')).length === (await page.$$('#cat-bars li')).length,
    'where it went is drawn as a ring whose parts are named with their amounts, with a dot of its colour on each category', [segs.length, await page.$$eval('#donut circle.dn', e => e.map(x => x.getAttribute('aria-label')))]);
  await page.click('#cat-bars [data-c=travel]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Travel, December 2026' && /By sub-category/.test(await txt(page, '#sheet-body')) && /Tyres\d+%₹500/.test(await txt(page, '#cm-subs')) && /Petrol/.test(await txt(page, '#cm-list')), 'a category opens with its sub-categories and each spend', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=subs]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Sub-categories' && await page.getAttribute('#sb-cats [data-cat=travel]', 'aria-pressed') === 'true' && /Fuel\s*Remove/.test(await txt(page, '#sb-list')), 'and leads to where they are changed', await txt(page, '#sb-list'));
  await page.click('#sb-list [data-id="travel.fuel"]'); await tick(80);
  c = await core(page);
  ok(c.x.subs.hide.join() === 'travel.fuel' && !/Fuel/.test(await txt(page, '#sb-list')) && await page.isVisible('#sb-back'), 'one that comes with the app can be removed, and brought back');
  await page.click('#sb-back'); await tick(80);
  ok((await core(page)).x.subs.hide.length === 0 && /Fuel\s*Remove/.test(await txt(page, '#sb-list')), 'bringing them back works');
  await page.click('#sheet [data-sact=ok]'); await tick(150);

  console.log('G. a report for any dates');
  await page.click('[data-act=range]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Report for any dates' && await page.inputValue('#rg-f') === '2026-12-01' && await page.inputValue('#rg-t') === '2026-12-04' && await page.getAttribute('#rg-q [data-q=month]', 'aria-pressed') === 'true' && /Tue 1 Dec 2026 to Fri 4 Dec 2026/.test(await txt(page, '#rg-view')) && /Spent from daily money\s*₹[\d,.]+\s*A day, on average\s*₹[\d,]+/.test(await txt(page, '#rg-view')) && /Where it went\s*Groceries \d+% · \d+ spends/.test(await txt(page, '#rg-view')),
    'it opens on this month so far', (await txt(page, '#rg-view')).slice(0, 400));
  ok(/Travel \d+% · \d+ spends?\s*₹[\d,.]+\s*Tyres\s*₹500/.test(await txt(page, '#rg-view')), 'sub-categories are listed under their category', (await txt(page, '#rg-view')).slice(0, 700));
  await page.click('#rg-q [data-q=last]'); await tick(150);
  ok(await page.inputValue('#rg-f') === '2026-11-01' && await page.inputValue('#rg-t') === '2026-11-30' && /Sun 1 Nov 2026 to Mon 30 Nov 2026/.test(await txt(page, '#rg-view')) && /Newspaper/.test(await txt(page, '#rg-view')), 'a quick choice sets both dates', (await txt(page, '#rg-view')).slice(0, 200));
  await page.fill('#rg-f', '2026-12-03'); await tick(80);
  ok(await txt(page, '#s-err') === 'The first date has to be on or before the second.', 'dates the wrong way round are refused', await txt(page, '#s-err'));
  await page.fill('#rg-t', '2026-12-04'); await tick(120);
  ok(await txt(page, '#s-err') === '' && /Thu 3 Dec 2026 to Fri 4 Dec 2026/.test(await txt(page, '#rg-view')) && /Milk/.test(await txt(page, '#rg-view')), 'any two dates work', (await txt(page, '#rg-view')).slice(0, 300));
  await page.click('#sheet [data-sact=copy]'); await tick(100);
  const copied = await page.evaluate(() => window.__nv.copied || '');
  ok(/^Uruppika, Thu 3 Dec 2026 to Fri 4 Dec 2026\n\nSpent from daily money: ₹120\nA day, on average: ₹60/.test(copied), 'it can be copied as text', copied.slice(0, 200));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'tools'); await tick(200);
  ok(/Report for any dates\s*What was spent between any two days/.test(await txt(page, '#view')), 'Tools has it too');

  console.log('H. the same in Malayalam, and nothing off the screen');
  ok(await overflow(page) === 0, 'nothing runs off the side of the screen');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await nav(page, 'tools'); await tick(250);
  ok(/ആവർത്തിക്കുന്ന ചെലവുകൾ/.test(await txt(page, '#tools-track')) && /ഞാൻ കൊടുക്കാനുള്ളത്\s*₹3,000 തിരികെ കൊടുക്കാനുണ്ട്/.test(await txt(page, '#tools-plan')), 'Tools names them in Malayalam', (await txt(page, '#tools-track')).slice(0, 400));
  await nav(page, 'log'); await tick(250);
  ok(/Shirt\s*ഷോപ്പിംഗ്, വസ്ത്രം, UPI/.test(await txt(page, '#view')) || /വസ്ത്രം/.test(await txt(page, '#view')), 'a sub-category is in Malayalam in the log', (await txt(page, '#view')).slice(0, 500));
  await nav(page, 'month'); await tick(250);
  ok(/ഒരു ദിവസം തൊട്ടാൽ അന്നത്തെ ചെലവ് കാണാം\./.test(await txt(page, '#view')), 'the month view too');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('I. in dirhams');
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  await page.click('#w-cur [data-v=AED]'); await tick(60); await page.click('#sheet [data-sact=save]'); await tick(250); await pastList(page, tick);
  await page.fill('#q-amt', '12.50+7.25'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(250);
  it = (await dayItems(page, TODAY))[0];
  ok(it && it.a === 19.75 && it.sc === 'food.out' && await txt(page, '.hero-num') === 'AED 30.25', 'a sum with fils is right to the fils', [it, await txt(page, '.hero-num')]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
