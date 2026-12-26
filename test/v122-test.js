// 1.22: a limit's leftover carried into the next month, needs and wants, an emergency fund, renewals, and the page about the developer.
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
  await page.goto(opts.page || PAGE);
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


const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const xOf = async page => (await core(page)).x;
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let c, x, it, body, nov, dec;

  console.log('A. what is left of a limit carried into the next month');
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  await page.fill('#e-amt', '500'); await page.fill('#e-note', 'Lunch'); await page.click('#e-chips [data-cat=food]'); await page.fill('#e-date', '2026-11-20'); await page.click('#sheet [data-sact=save]'); await tick(250);
  nov = (await month(page, '2026-11')).items;
  const novFood = nov.filter(i => !i.o && !i.h && i.c === 'food').reduce((a, i) => a + i.a, 0), carry = Math.max(0, 3500 - novFood);
  await nav(page, 'limits'); await tick(150);
  ok(!/carried over/.test(await txt(page, '#plancaps')) && new RegExp('of ' + inr(3500).replace('₹', '₹')).test(await txt(page, '#plancaps')), 'without it a limit is what you set', await txt(page, '#plancaps'));
  await page.click('[data-act=caps]'); await tick(250);
  ok(!(await page.isChecked('#cp-roll')) && /Carry what is left of a limit into the next month/.test(await txt(page, '#sheet-body')), 'the limits sheet offers to carry what is left');
  await page.check('#cp-roll'); await page.click('#sheet [data-sact=save]'); await tick(250);
  x = await xOf(page);
  ok(x.roll === 1 && carry > 0 && new RegExp('Food\\s*' + inr(carry) + ' carried over').test(await txt(page, '#plancaps')) && new RegExp('of ' + inr(3500 + carry)).test(await txt(page, '#plancaps')), 'what was left of Food in November is added to December', [carry, await txt(page, '#plancaps')]);
  await nav(page, 'month'); await tick(150);
  ok(new RegExp('Food\\s*' + inr(carry) + ' carried over').test(await txt(page, '#caps')), 'the month view shows it too', await txt(page, '#caps'));
  await nav(page, 'limits'); await tick(150); await page.click('[data-act=caps]'); await tick(250);
  ok(await page.isChecked('#cp-roll'), 'the choice is kept');
  await page.uncheck('#cp-roll'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok((await xOf(page)).roll === 0 && !/carried over/.test(await txt(page, '#plancaps')), 'and can be turned off again');

  console.log('B. needs, wants and what is not spent');
  dec = (await month(page, '2026-12')).items;
  const DEF = { food: 'n', tea: 'w', travel: 'n', grocery: 'n', shop: 'w', phone: 'n', health: 'n', fun: 'w', fees: 'n', other: 'w' }, SKIP = { atm: 1, xfer: 1, self: 1, refund: 1, refundin: 1, card: 1, lent: 1, save: 1 };
  const split = (items, over) => { let n = 0, w = 0; items.forEach(i => { if (i.h || (i.o && SKIP[i.x])) return; const a = i.a - (i.rf || 0); if (!(a > 0)) return; if ((i.o && i.x === 'bill') || ((over && over[i.c]) || DEF[i.c] || 'w') === 'n') n += a; else w += a; }); return { n, w }; };
  let sp = split(dec);
  await nav(page, 'tools'); await tick(150);
  ok(await page.$('#tools-yours [data-act=efund]') !== null && await page.$('#tools-back [data-act=needs]') !== null && await page.$('#tools-papers [data-act=renewals]') !== null, 'Tools has the three new rows');
  ok(new RegExp('Needs, wants and savings\\s*' + Math.round(sp.n / 42000 * 100) + '% needs, ' + Math.round(sp.w / 42000 * 100) + '% wants so far this month').test(await txt(page, '#tools-back')), 'Tools gives the split so far', await txt(page, '#tools-back'));
  await page.click('#view [data-act=needs]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Needs, wants and savings' && /No income is logged for this month, so your salary of ₹42,000 is used\./.test(await txt(page, '#nw-in')), 'with no income logged the salary is used', await txt(page, '#nw-in'));
  ok(new RegExp('Needs' + Math.round(sp.n / 42000 * 100) + '%\\s*' + inr(sp.n).replace(/\d+$/, '')).test(await txt(page, '#nw-n')) && /aim 50%/.test(await txt(page, '#nw-n')) && new RegExp('Wants' + Math.round(sp.w / 42000 * 100) + '%').test(await txt(page, '#nw-w')) && /aim 30%/.test(await txt(page, '#nw-w')) && /Not spent\d+%.*aim 20%/.test(await txt(page, '#nw-s')), 'needs, wants and what is not spent, each against its aim', await txt(page, '#nw-bars'));
  const teaSum = dec.filter(i => !i.h && !(i.o && SKIP[i.x]) && i.c === 'tea').reduce((a, i) => a + i.a - (i.rf || 0), 0);
  await page.click('#nw-cats [data-sact=kind][data-c=tea][data-v=n]'); await tick(250);
  x = await xOf(page);
  ok(x.nw.k.tea === 'n' && await page.getAttribute('#nw-cats [data-c=tea][data-v=n]', 'aria-pressed') === 'true', 'a category can be moved from wants to needs', x.nw);
  await page.click('#nw-cats [data-sact=kind][data-c=tea][data-v=w]'); await tick(250);
  ok(!('tea' in (await xOf(page)).nw.k), 'and back, which leaves nothing stored');
  await page.fill('#nw-t0', '60'); await page.click('#sheet [data-sact=aim]'); await tick(100);
  ok(await txt(page, '#s-err') === 'The three have to add up to 100.', 'the aims have to add up', await txt(page, '#s-err'));
  await page.fill('#nw-t1', '25'); await page.fill('#nw-t2', '15'); await page.click('#sheet [data-sact=aim]'); await tick(250);
  ok((await xOf(page)).nw.t.join() === '60,25,15' && /aim 60%/.test(await txt(page, '#nw-n')), 'and are kept', (await xOf(page)).nw.t);
  await page.click('#sheet [data-sact=prev]'); await tick(200);
  ok(/November 2026/.test(await txt(page, '#sheet-body')), 'an earlier month can be looked at');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-needs.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');

  console.log('C. an emergency fund');
  await nav(page, 'tools'); await tick(150);
  ok(/Emergency fund\s*How many months you could live on what is set aside/.test(await txt(page, '#tools-yours')), 'Tools says what it is for', await txt(page, '#tools-yours'));
  await page.click('#view [data-act=efund]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Emergency fund' && /Money to live on if your income stops for a while\./.test(await txt(page, '#sheet-body')) && await page.getAttribute('#ef-goals [data-id=g1]', 'aria-pressed') === 'true' && await page.getAttribute('#ef-goals [data-id=g2]', 'aria-pressed') === 'false', 'a goal named for emergencies is picked to begin with', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=save]'); await tick(150);
  if (await txt(page, '#s-err')) ok(await txt(page, '#s-err') === 'Say what a month of essentials costs. There is not enough in the log yet to work it out.', 'with too little in the log it asks what a month costs', await txt(page, '#s-err'));
  await page.fill('#ef-have', '8800'); await page.fill('#ef-ess', '10000'); await page.click('#ef-t [data-v="9"]'); await page.click('#sheet [data-sact=save]'); await tick(300);
  x = await xOf(page);
  ok(x.ef.g.join() === 'g1' && x.ef.have === 8800 && x.ef.ess === 10000 && x.ef.t === 9, 'it is saved', x.ef);
  ok(/It would cover\s*4 months\s*₹40,000 set aside, against ₹10,000 of essentials a month\. 9 months takes ₹90,000, so ₹50,000 to go\./.test(await txt(page, '#ef-card')), 'and says how many months it covers and what is still to go', await txt(page, '#ef-card'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-efund.png') });
  await page.click('#ef-goals [data-id=g1]'); await page.click('#ef-t [data-v="3"]'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/It would cover\s*0\.9 months/.test(await txt(page, '#ef-card')), 'a goal can be left out', await txt(page, '#ef-card'));
  await page.fill('#ef-have', '30000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/It would cover\s*3 months\s*₹30,000 set aside, against ₹10,000 of essentials a month\. That is the 3 months you aim for\./.test(await txt(page, '#ef-card')), 'and it says when the aim is reached', await txt(page, '#ef-card'));
  await nav(page, 'tools'); await tick(150);
  ok(/Emergency fund\s*3 months of essentials covered, aiming for 3/.test(await txt(page, '#tools-yours')), 'Tools gives the cover', await txt(page, '#tools-yours'));

  console.log('D. renewals');
  ok(/Renewals\s*Insurance, passport, licence and other dates/.test(await txt(page, '#tools-papers')), 'Tools says what Renewals keeps');
  await page.click('#view [data-act=renewals]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Renewals' && /A vehicle’s insurance and pollution certificate are kept under Vehicles\./.test(await txt(page, '#sheet-body')), 'the empty list says what goes here');
  await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Pick the date it is due or runs out.', 'a date is needed', await txt(page, '#s-err'));
  ok(/Home tells you a month before\./.test(await txt(page, '#rn-lead')), 'it says when Home will tell you');
  await page.fill('#rn-d', '2026-12-20'); await page.fill('#rn-a', '12000'); await page.fill('#rn-by', 'Star Health'); await page.click('#sheet [data-sact=save]'); await tick(300);
  x = await xOf(page);
  ok(x.ren.length === 1 && x.ren[0].n === '' && x.ren[0].k === 'health' && x.ren[0].ev === 12 && x.ren[0].a === 12000 && await toastOf(page) === 'Added.', 'insurance is added with the kind as its name', x.ren);
  ok(/These take about ₹12,000 a year\./.test(await txt(page, '#rn-year')) && /Health insurance\s*Due on Sun 20 Dec 2026\s*Star Health\s*₹12,000/.test(await txt(page, '#rn-list')), 'the list shows when it is due and what it costs', await txt(page, '#rn-list'));
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.click('#rn-k [data-v=passport]'); await tick(60);
  ok(/Home tells you six months before\. Many countries ask for six months left on a passport\./.test(await txt(page, '#rn-lead')) && await page.getAttribute('#rn-ev [data-v="0"]', 'aria-pressed') === 'true', 'a passport is flagged six months early and does not repeat');
  await page.fill('#rn-n', 'My passport'); await page.fill('#rn-d', '2027-04-10'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/My passport\s*Runs out on Sat 10 Apr 2027/.test(await txt(page, '#rn-list')) && (await page.$$('#rn-list .row-meta.late')).length === 2, 'both are coming up', await txt(page, '#rn-list'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-renewals.png') });
  await nav(page, 'home'); await tick(200);
  ok(/Health insurance is due on Sun 20 Dec 2026\s*When it is done, enter the new date under Tools, Renewals\./.test(await txt(page, '.need')), 'Home says the nearest one is coming', (await txt(page, '.need')).slice(0, 300));
  await page.click('.need [data-act=renewals]'); await tick(250);
  await page.click('#rn-list [data-sact=edit]'); await tick(250); await page.click('#sheet [data-sact=done]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'It is renewed' && await txt(page, '#rd-what') === 'Health insurance' && await page.inputValue('#rd-d') === '2027-12-20' && await page.inputValue('#rd-a') === '12000', 'renewing starts at a year on and the same cost', [await txt(page, '#sheet-title'), await page.inputValue('#rd-d')]);
  await page.fill('#rd-a', '12600'); await page.click('#sheet [data-sact=save]'); await tick(300);
  x = await xOf(page); it = (await dayItems(page, TODAY)).find(i => i.n === 'Health insurance');
  ok(x.ren.find(r => r.k === 'health').d === '2027-12-20' && x.ren.find(r => r.k === 'health').a === 12600 && it && it.a === 12600 && it.o === 1 && it.c === 'health' && await toastOf(page) === 'It is next due on Mon 20 Dec 2027.', 'the date moves on, the new cost is kept and the payment is logged', [x.ren, it]);
  await page.click('#rn-list [data-sact=edit]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'My passport', 'the passport is now first');
  await page.click('#sheet [data-sact=done]'); await tick(250); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok((await xOf(page)).ren.length === 1 && await toastOf(page) === 'Taken off the list.', 'something that does not repeat can be taken off when done');
  await nav(page, 'home'); await tick(200);
  ok(!/Health insurance is due/.test(await txt(page, '#view')), 'and Home stops saying so');

  console.log('E. about the developer and support');
  await nav(page, 'settings'); await tick(150); await page.click('#set-about'); await tick(250);
  body = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'About and support' && /Sanjay Mohan\s*Developer of Uruppika/.test(await txt(page, '#sp-about')) && /I am a systems engineer from Kollam, Kerala, with an MCA in cybersecurity\. My day job is keeping Linux servers, storage and networks running\. I built Uruppika to make my own salary last till payday/.test(body) && /It is free, with no ads and no login\./.test(body), 'the page says who made the app', body.slice(0, 300));
  ok(!/\+91|\b\d{10}\b|phone number/i.test(body), 'there is no phone number on it');
  ok((await page.$$('#sp-links li')).length === 5 && /Website\s*sanjaymohan\.pages\.dev\s*Email\s*sanjaymohan237@gmail\.com\s*LinkedIn\s*linkedin\.com\/in\/sanjay-mohan-246b71235\s*GitHub\s*github\.com\/SanjayM0han\s*Instagram\s*instagram\.com\/sanjaymoh\.an/.test(await txt(page, '#sp-links')), 'his website, email, LinkedIn, GitHub and Instagram are listed', await txt(page, '#sp-links'));
  await page.click('#sp-links [data-sact=link]'); await tick(100);
  ok((await calls(page)).includes('open:https://sanjaymohan.pages.dev'), 'the website opens in the browser');
  await page.click('#sp-links li:nth-child(3) [data-sact=link]'); await tick(100);
  ok((await calls(page)).includes('open:https://www.linkedin.com/in/sanjay-mohan-246b71235/'), 'LinkedIn opens');
  ok(/This opens your mail app with the message written\. Nothing is sent until you press send there/.test(body), 'the form says it only writes the email');
  await page.click('#sheet [data-sact=send]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Write a line or two first.', 'an empty message is not sent', await txt(page, '#s-err'));
  await page.click('#sp-topic [data-v="An idea"]'); await page.fill('#sp-name', 'Anu'); await page.fill('#sp-msg', 'Please add a dark red theme & more.'); await page.click('#sheet [data-sact=send]'); await tick(100);
  c = (await calls(page)).filter(q => /^open:mailto:/.test(q)).pop() || '';
  ok(c.indexOf('open:mailto:sanjaymohan237@gmail.com?subject=Uruppika%3A%20An%20idea&body=') === 0 && decodeURIComponent(c.split('&body=')[1]) === 'Please add a dark red theme & more.\n\nAnu\nUruppika 1.51', 'the mail app gets his address, the subject and the message, with only the version added', c);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-support-form.png') });
  await page.click('#sheet [data-sact=shareapp]'); await tick(100);
  ok((await calls(page)).some(c => /^share::Uruppika is a free salary and spending tracker for Android\..*https:\/\/sanjaymohan\.pages\.dev\/uruppika$/.test(c)), 'and the app can be passed on with its link', (await calls(page)).slice(-1));
  await page.evaluate(() => document.querySelector('#sheet .sheet-body, #sheet-body').scrollTo(0, 0)); await still(page); await page.screenshot({ path: path.join(SHOTS, '122-support.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  // the chai has a page of its own since 1.30, opened from the card near the top of this one
  ok(/Buy me a chai\s*Uruppika stays free whether you do or not\./.test(await txt(page, '#sp-chai')), 'the page about him has the chai near its top', await txt(page, '#sp-chai'));
  await page.click('#sp-chai [data-sact=chai]'); await tick(250);
  await page.click('#sp-tips [data-v="100"]'); await page.click('#sheet [data-sact=pay]'); await tick(100);
  ok(await txt(page, '#sheet-title') === 'Buy me a chai' && (await calls(page)).includes('upi:sanjaymohan@kotakbank|Sanjay Mohan|100|Uruppika chai'), 'a chai goes to the UPI app with the amount picked', (await calls(page)).slice(-2));
  await page.click('#sheet [data-sact=copyupi]'); await tick(100);
  ok(await page.evaluate(() => window.__nv.copied) === 'sanjaymohan@kotakbank' && await toastOf(page) === 'Copied.', 'the UPI ID can be copied');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. a detail that is not filled in leaves no row, and no email leaves no form');
  const blank = path.join(ROOT, 'build', 'index-dev.html');
  const src = fs.readFileSync(path.join(ROOT, 'assets', 'index.html'), 'utf8');
  ok(src.indexOf("mail:PLAY ? 'support.uruppika@gmail.com' : 'sanjaymohan237@gmail.com', linkedin:'https://www.linkedin.com/in/sanjay-mohan-246b71235/'") > -1, 'the page keeps the details in one place');
  fs.writeFileSync(blank, src.replace("mail:PLAY ? 'support.uruppika@gmail.com' : 'sanjaymohan237@gmail.com', linkedin:'https://www.linkedin.com/in/sanjay-mohan-246b71235/'", "mail:'', linkedin:''"));
  s = await open(browser, { page: 'file://' + blank }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(150); await page.click('#set-about'); await tick(250);
  ok((await page.$$('#sp-links li')).length === 3 && !/Email|LinkedIn/.test(await txt(page, '#sp-links')) && await page.$('#sp-msg') === null && await page.isVisible('#sheet [data-sact=chai]'), 'the rows and the form are left out, the rest stays', await txt(page, '#sp-links'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('G. the same in Malayalam, dark, on a narrow phone');
  s = await open(browser, { width: 320, theme: 'dark' }); page = s.page; tick = s.tick;
  const NAMES = ['UPI', 'ID', 'SMS', 'QR', 'Uruppika', 'Drive', 'WhatsApp', 'Sanjay Mohan', 'Star Health', 'LinkedIn', 'GitHub', 'Instagram', 'Emergency Fund', 'Gold SIP', 'EMI', 'EMIs'];
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await nav(page, 'limits'); await tick(150); await page.click('[data-act=caps]'); await tick(250); await page.check('#cp-roll'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=needs]'); await tick(300);
  let left = await latinIn(page, '#sheet', NAMES);
  ok(await txt(page, '#sheet-title') === 'അത്യാവശ്യം, ആഗ്രഹം, മിച്ചം' && !left.length && await overflow(page) <= 0, 'needs and wants', left);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-needs-ml-320.png') });
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=efund]'); await tick(300);
  await page.fill('#ef-have', '8800'); await page.fill('#ef-ess', '10000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  left = await latinIn(page, '#sheet', NAMES);
  ok(/4 മാസം/.test(await txt(page, '#ef-card')) && !left.length && await overflow(page) <= 0, 'the emergency fund', [await txt(page, '#ef-card'), left]);
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=renewals]'); await tick(300);
  left = await latinIn(page, '#sheet', NAMES);
  ok(!left.length, 'the empty renewals list', left);
  await page.click('#sheet [data-sact=add]'); await tick(250);
  left = await latinIn(page, '#sheet', NAMES);
  ok(!left.length && await overflow(page) <= 0, 'adding a renewal', left);
  await page.fill('#rn-d', '2026-12-20'); await page.fill('#rn-a', '12000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  left = await latinIn(page, '#sheet', NAMES);
  ok(/ആരോഗ്യ ഇൻഷുറൻസ്/.test(await txt(page, '#rn-list')) && !left.length, 'the list with one in it', [await txt(page, '#rn-list'), left]);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-renewals-ml-320.png') });
  await nav(page, 'home'); await tick(200);
  left = await latinIn(page, '.need', NAMES);
  ok(!left.length, 'what Home says about it', left);
  await nav(page, 'settings'); await tick(150); await page.click('#set-about'); await tick(300);
  left = await latinIn(page, '#sheet', NAMES);
  ok(await txt(page, '#sheet-title') === 'ആപ്പിനെക്കുറിച്ചും പിന്തുണയും' && !left.length && await overflow(page) <= 0, 'the page about the developer', left);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '122-support-ml-320.png') });
  await nav(page, 'tools'); await tick(150);
  left = await latinIn(page, '#view', NAMES.concat(['PF', 'NPS', 'HRA', '80C', '80D', 'SIP', 'KSEB']));
  ok(!left.length, 'and the Tools rows', left);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
