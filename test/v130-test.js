// 1.30: what was deep, brought up. Settings in a new order with a row of jumps, the card about who made the app, the chai page, Home's shortcuts and the box that finds a tool.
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
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
// Words that stay in Latin letters on purpose: names of things, units and abbreviations people know by those letters.
const KEEP = ['Uruppika', 'Drive', 'SMS', 'EMI', 'EMIs', 'UPI', 'PDF', 'Excel', 'CSV', 'WhatsApp', 'Android', 'PF', 'EPF', 'PPF', 'NPS', 'ELSS', 'HRA', 'SIP', 'KSEB', 'PAN', 'PIN', 'SIM', 'UAE', 'INR', 'AED', 'USD', 'PUC', 'NACH', 'Lite', 'Autopay', 'Mandates', 'PhonePe', 'Google', 'Pay', 'GPay', 'Paytm', 'BHIM', 'English', 'Sanjay', 'Mohan', 'CIBIL', 'KSFE', 'chai', 'cash', 'lunch', 'aed', 'name', 'bank', 'Arun', 'Rahul', 'Amazon', 'LinkedIn', 'Instagram', 'GitHub', 'Visa', 'RuPay', 'Mastercard', 'Dinner', 'kotakbank', 'sanjaymohan', 'gmail', 'com', 'https', 'www', 'pages', 'dev'];
// What is on show in Latin letters that is neither one of those nor a name out of the person's own data.
const leftIn = (page, sel) => page.evaluate(a => {
  const own = {};
  const take = v => { if (typeof v === 'string') { if (/^[a-z0-9_-]+$/.test(v)) return; (v.match(/[A-Za-z][A-Za-z']+/g) || []).forEach(w => { own[w.toLowerCase()] = 1; }); } else if (v && typeof v === 'object') Object.keys(v).forEach(k => take(v[k])); };
  Object.keys(window.__st.files).forEach(f => { try { take(JSON.parse(window.__st.files[f])); } catch (e) {} });
  a[1].forEach(w => { own[w.toLowerCase()] = 1; });
  const out = [];
  document.querySelectorAll(a[0] + ' *').forEach(e => {
    if (e.closest('[data-keep]') || /^(SCRIPT|STYLE|TEXTAREA|OPTION|SVG|svg)$/.test(e.nodeName) || e.closest('svg')) return;
    if (!e.getClientRects().length) return;
    e.childNodes.forEach(n => {
      if (n.nodeType !== 3) return;
      const rest = (n.nodeValue.replace(/\b80(C|D|G|CCD|TTA|E)\b/g, '').match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => w.length > 2 && !own[w.toLowerCase()]);
      if (rest.length) out.push(rest.join(' '));
    });
  });
  return out;
}, [sel, KEEP]);

const calls = page => page.evaluate(() => window.__nv.calls.slice());
const xOf = async page => (await core(page)).x;
const heads = page => page.$$eval('#view h2', e => e.filter(x => !x.hidden && x.getClientRects().length).map(x => x.textContent.trim()));
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
const chips = page => page.$$eval('#home-short .chip', e => e.map(x => x.textContent.trim()));
const toolsShown = page => page.$$eval('#view ul.list[id^="tools-"] > li', e => e.filter(x => !x.hidden && x.getClientRects().length).map(x => x.querySelector('.row-title').textContent.trim()));

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let c, x;

  console.log('A. Settings: what a person sets for themselves comes first');
  await nav(page, 'settings'); await tick(200);
  const hs = await heads(page);
  ok(hs.join('|') === 'Language · ഭാഷ · भाषा · மொழி|Currency|Solo, couple or family|How much to show|Text size|Interaction and accessibility|Auto-log from SMS|Notifications|Bank and payment apps|Privacy|Backup and export|Your data|Updates', 'the parts are in the new order', hs);
  const tabsTop = (await box(page, '.tabs')).top;
  ok((await box(page, '[data-act=currency]')).bottom < tabsTop && (await box(page, '[data-act=shsetup]')).bottom < tabsTop && (await box(page, '#set-simple')).bottom <= tabsTop, 'language, currency, who it is for and how much to show are on the first screen', [await box(page, '#set-simple'), tabsTop]);
  ok(/^Made by Sanjay Mohan/.test(await txt(page, '#set-made')) && (await page.$$eval('#set-made .btn', b => b.map(e => e.textContent))).join('|') === 'Buy me a chai|About and support' && (await box(page, '#set-made')).top > (await box(page, '#set-h-data')).bottom, 'who made the app, the chai and the page about him come after the settings (since 1.43)', await txt(page, '#set-made'));
  ok((await page.$$eval('#set-jump .chip', b => b.map(e => e.textContent))).join('|') === 'General|Auto-log|Notifications|Apps|Lock|Backup|Your data|Updates', 'a row of buttons names every part', await txt(page, '#set-jump'));
  const j0 = await box(page, '#set-jump');
  await page.click('#set-jump [data-to=set-h-backup]'); await tick(100);
  let j1 = await box(page, '#set-jump'), hb = await box(page, '#set-h-backup');
  ok(await page.evaluate(() => scrollY) > 800 && j1.top === j0.top && hb.top >= j1.bottom && hb.top < j1.bottom + 40, 'Backup takes the page to that part, and the row stays where it was', [j0, j1, hb]);
  await page.click('#set-jump [data-to=set-h-lock]'); await tick(100);
  hb = await box(page, '#set-h-lock');
  ok(hb.top >= j1.bottom && hb.top < j1.bottom + 40 && /Lock the app/.test(await txt(page, '#view')), 'so does Lock', hb);
  await page.click('#set-jump [data-to=set-h-data]'); await tick(100);
  ok((await box(page, '[data-act=erase]')).bottom < tabsTop, 'Your data brings the last part into view', await box(page, '[data-act=erase]'));
  await page.click('#set-jump [data-to=top]'); await tick(100);
  ok(await page.evaluate(() => scrollY) === 0, 'General goes back to the top');
  ok(await overflow(page) <= 0, 'the row scrolls inside itself and nothing runs off the side', await overflow(page));
  // with the text made larger the jumps still land under the row
  await page.click('[data-act=tz][data-v="2"]'); await tick(200);
  await page.click('#set-jump [data-to=set-h-backup]'); await tick(100);
  j1 = await box(page, '#set-jump'); hb = await box(page, '#set-h-backup');
  ok(hb.top >= j1.bottom && hb.top < j1.bottom + 50 && await overflow(page) <= 0, 'with larger text the jump still lands just under the row', [j1, hb]);
  await page.click('#set-jump [data-to=top]'); await tick(100); await page.click('[data-act=tz][data-v="0"]'); await tick(200);
  await page.click('#set-about'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'About and support' && (await box(page, '#sp-chai')).top < 500, 'About and support opens the page about him, with the chai in its first screen', await box(page, '#sp-chai'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#set-new'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.59' && (await page.$$('#wn-list li')).length === 18 && await page.$('#wn-40') === null && await page.$('#wn-37') === null && await page.$('#wn-36') === null && await page.$('#wn-35') === null && await page.$('#wn-34') === null && await page.$('#wn-33') === null && await page.$('#wn-32') === null && await page.$('#wn-31') === null && await page.$('#wn-30') === null, 'What’s new can be opened again from the foot of Settings', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '130-settings.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // in a browser, with no phone behind it, there are no switches to jump to
  s = await open(browser, { native: false }); page = s.page; tick = s.tick;
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok((await chips(page)).join('|') === 'Shopping list|Trips and events|Report for any dates', 'without the phone Home leaves out the shortcut that needs it', await chips(page));
  await page.click('[data-nav=settings]'); await tick(200); await page.click('#set-all'); await tick(200);
  ok(await page.$('#set-jump') === null && await page.isVisible('#set-made') && (await heads(page))[0] === 'Currency' && !s.errs.length, 'without the phone the row is left out, there is no other language to read, and the rest stands', await heads(page));
  await s.ctx.close();

  console.log('B. Buy me a chai, on its own page');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(150);
  await page.click('#set-made [data-act=chai]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Buy me a chai' && await txt(page, '#sp-n') === '₹50' && (await page.$$eval('#sp-tips .chip', b => b.map(e => e.textContent))).join('|') === '₹20|₹50|₹100|₹250|₹500|Other amount' && await page.isHidden('#sp-own'), 'it opens on ₹50, with five amounts and one of your own', await txt(page, '#sp-tips'));
  ok(/See that the name it shows is Sanjay Mohan before you pay\./.test(await txt(page, '#sp-safe')) && await txt(page, '#sp-upi') === 'sanjaymohan@kotakbank', 'it says whose name to look for');
  await page.click('#sp-tips [data-v="250"]'); await tick(50);
  ok(await txt(page, '#sp-n') === '₹250' && await page.getAttribute('#sp-tips [data-v="250"]', 'aria-pressed') === 'true', 'tapping an amount shows it large');
  await page.click('#sheet [data-sact=pay]'); await tick(100);
  ok((await calls(page)).pop() === 'upi:sanjaymohan@kotakbank|Sanjay Mohan|250|Uruppika chai', 'and that amount goes to the UPI app', (await calls(page)).slice(-1));
  await page.click('#sheet [data-sact=tipother]'); await tick(100);
  ok(await page.isVisible('#sp-own') && await page.evaluate(() => document.activeElement.id) === 'sp-amt' && await txt(page, '#sp-n') === '₹0' && await page.getAttribute('#sp-tips [data-sact=tipother]', 'aria-pressed') === 'true' && await page.getAttribute('#sp-tips [data-v="250"]', 'aria-pressed') === 'false', 'Other amount opens a box to type in', await txt(page, '#sp-n'));
  const before = (await calls(page)).length;
  await page.click('#sheet [data-sact=pay]'); await tick(50);
  ok(await txt(page, '#s-err') === 'Enter an amount of ₹1 or more.' && (await calls(page)).length === before, 'nothing typed is not sent', await txt(page, '#s-err'));
  await page.fill('#sp-amt', '0.5'); await tick(30); await page.click('#sheet [data-sact=pay]'); await tick(50);
  ok(await txt(page, '#s-err') === 'Enter an amount of ₹1 or more.' && (await calls(page)).length === before, 'nor is less than a rupee');
  await page.fill('#sp-amt', '100001'); await tick(30);
  ok(await txt(page, '#s-err') === '' && await txt(page, '#sp-n') === '₹1,00,001', 'typing clears the message and shows the amount', await txt(page, '#sp-n'));
  await page.click('#sheet [data-sact=pay]'); await tick(50);
  ok(await txt(page, '#s-err') === 'A UPI payment can be ₹1,00,000 at the most.' && (await calls(page)).length === before, 'more than UPI takes is not sent', await txt(page, '#s-err'));
  await page.fill('#sp-amt', '175'); await tick(30); await page.press('#sp-amt', 'Enter'); await tick(100);
  ok(await txt(page, '#sp-n') === '₹175' && (await calls(page)).pop() === 'upi:sanjaymohan@kotakbank|Sanjay Mohan|175|Uruppika chai', 'an amount of your own goes through, from the keyboard too', (await calls(page)).slice(-1));
  await page.fill('#sp-amt', '99.5'); await tick(30); await page.click('#sheet [data-sact=pay]'); await tick(100);
  ok(await txt(page, '#sp-n') === '₹99.50' && (await calls(page)).pop() === 'upi:sanjaymohan@kotakbank|Sanjay Mohan|99.5|Uruppika chai', 'paise are kept', (await calls(page)).slice(-1));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '130-chai.png') });
  await page.click('#sp-tips [data-v="20"]'); await tick(50);
  ok(await page.isHidden('#sp-own') && await txt(page, '#sp-n') === '₹20', 'a set amount puts the box away again');
  await page.click('#sheet [data-sact=copyupi]'); await tick(100);
  ok(await page.evaluate(() => window.__nv.copied) === 'sanjaymohan@kotakbank' && await toastOf(page) === 'Copied.', 'the UPI ID can be copied');
  ok(await overflow(page) <= 0 && !s.errs.length, 'nothing runs off the side, no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { mock: { upi: false } }); page = s.page; tick = s.tick;
  await page.click('#home-made [data-act=chai]'); await tick(250);
  await page.click('#sheet [data-sact=pay]'); await tick(100);
  ok(await toastOf(page) === 'No UPI app was found. The ID is copied instead.' && await page.evaluate(() => window.__nv.copied) === 'sanjaymohan@kotakbank', 'with no UPI app on the phone the ID is copied instead', await toastOf(page));
  await s.ctx.close();

  console.log('C. Home: shortcuts, and the card at the foot');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  ok((await chips(page)).join('|') === 'Shopping list|Trips and events|Report for any dates|Bring in a bank statement', 'Home starts with the usual four', await chips(page));
  const sb = await box(page, '#home-short'), qb = await box(page, '.quick');
  ok(sb.top > qb.bottom && (await page.$$eval('#view h2', e => e.map(x => x.textContent.trim()))).indexOf('Shortcuts') > (await page.$$eval('#view h2', e => e.map(x => x.textContent.trim()))).indexOf('Today’s spends'), 'they sit under the day’s spends', [qb, sb]);
  await page.click('#home-short [data-act=shoplist]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Shopping list', 'a shortcut opens its tool', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#home-short [data-act=stmt]'); await tick(100);
  ok((await calls(page)).includes('pickStatement'), 'a bank statement can be brought in from Home');
  if (await page.isVisible('#sheet')) { await page.click('.sheet-head [data-close]'); await tick(100); }
  await page.click('a[data-tab=plan]'); await tick(250);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isVisible('#tl-q'), 'every tool is one tap away, on the Tools button', await txt(page, '#bar-title'));
  const all = await toolsShown(page);
  await nav(page, 'home'); await tick(150);
  await page.click('[data-act=pins]'); await tick(250);
  const offered = await page.$$eval('#pn-list [data-sact=pin]', b => b.map(e => e.textContent.trim()));
  ok(await txt(page, '#sheet-title') === 'Shortcuts on Home' && await txt(page, '#pn-n') === '4 of 8 chosen' && all.length >= 38 && offered.slice(0, all.length).join('|') === all.join('|') && offered.slice(all.length).join('|') === 'Bring in a bank statement|Save a backup file|Export spends as a spreadsheet', 'Edit offers every tool by the name the Tools list gives it, and three things from Settings', [all.length, offered.length, offered.slice(all.length)]);
  ok((await page.$$eval('#pn-list [aria-pressed=true]', b => b.map(e => e.dataset.a))).join() === 'tags,shoplist,range,stmt' || (await page.$$eval('#pn-list [aria-pressed=true]', b => b.map(e => e.dataset.a))).sort().join() === 'range,shoplist,stmt,tags', 'the four on Home are the ones ticked');
  await page.click('#pn-list [data-a=calcs]'); await tick(100);
  ok(await txt(page, '#pn-n') === '5 of 8 chosen' && (await chips(page)).join('|') === 'Shopping list|Trips and events|Report for any dates|Bring in a bank statement|Calculators' && (await xOf(page)).pins.join() === 'shoplist,tags,range,stmt,calcs', 'ticking one adds it to Home at once', await chips(page));
  await page.click('#pn-list [data-a=shoplist]'); await tick(100);
  ok(await txt(page, '#pn-n') === '4 of 8 chosen' && (await chips(page)).indexOf('Shopping list') < 0, 'and unticking takes it off');
  for (const a of ['forecast', 'whatif', 'debts', 'yearly']) { await page.click('#pn-list [data-a=' + a + ']'); await tick(40); }
  ok(await txt(page, '#pn-n') === '8 of 8 chosen' && (await chips(page)).length === 8, 'eight can be kept');
  await page.click('#pn-list [data-a=wish]'); await tick(60);
  ok(await txt(page, '#s-err') === 'That is 8 already. Take one off first.' && await page.getAttribute('#pn-list [data-a=wish]', 'aria-pressed') === 'false' && (await xOf(page)).pins.length === 8, 'a ninth is refused', await txt(page, '#s-err'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '130-pins.png') });
  const kept = (await xOf(page)).pins.slice();
  await page.click('#sheet [data-sact=done]'); await tick(150);
  ok(await page.isHidden('#sheet') && (await chips(page)).length === 8, 'Done closes it');
  await page.click('#home-short [data-act=forecast]'); await tick(250);
  ok(await page.isVisible('#sheet') && /forecast/i.test(await txt(page, '#sheet-title')), 'a tool chosen that way opens from Home', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  // the card at the foot
  ok(/^Made by Sanjay Mohan\s*Uruppika stays free whether you do or not\./.test(await txt(page, '#home-made')) && (await page.$$eval('#home-made .btn', b => b.map(e => e.textContent))).join('|') === 'Buy me a chai|About and support' && await page.$eval('#view', v => v.lastElementChild.id) === 'home-made', 'the foot of Home says who made the app, with the chai and the page about him', await txt(page, '#home-made'));
  await page.click('#home-made [data-act=support]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'About and support', 'About and support opens from there');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#home-made [data-act=chai]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Buy me a chai', 'and so does the chai');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '130-home.png'), fullPage: true });
  await page.click('#home-made [data-act=nomade]'); await tick(100);
  ok(await page.$('#home-made') === null && await toastOf(page) === 'Put away. It stays at the top of Settings.' && (await xOf(page)).nomade === 1, 'Hide this puts the card away', await toastOf(page));
  await page.click('#toast button'); await tick(100);
  ok(await page.isVisible('#home-made') && (await xOf(page)).nomade === 0, 'Undo brings it back');
  await page.click('#home-made [data-act=nomade]'); await tick(100);
  const stored = await page.evaluate(() => window.__st.files['core.json']);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // what was chosen is there the next time the app opens
  const again = JSON.parse(SAMPLE); again.core = JSON.parse(stored);
  s = await open(browser, { data: JSON.stringify(again) }); page = s.page; tick = s.tick;
  ok((await xOf(page)).pins.join() === kept.join() && (await chips(page)).length === 8 && await page.$('#home-made') === null, 'the shortcuts and the hidden card are kept', (await xOf(page)).pins);
  await page.click('[data-act=pins]'); await tick(250); await page.click('#sheet [data-sact=usual]'); await tick(150);
  ok(await txt(page, '#pn-n') === '4 of 8 chosen' && (await xOf(page)).pins === null && (await chips(page)).join('|') === 'Shopping list|Trips and events|Report for any dates|Bring in a bank statement', 'Back to the usual four undoes it', await chips(page));
  await page.click('#sheet [data-sact=done]'); await tick(100);
  await nav(page, 'settings'); await tick(150);
  ok(await page.isVisible('#set-made'), 'the card in Settings is still there');
  await page.click('#set-simple [data-v="1"]'); await tick(200); await nav(page, 'home'); await tick(150);
  ok(await page.$('#home-short') === null && !/Shortcuts/.test(await txt(page, '#view')), 'with only the basics shown, the shortcuts go away with the tools');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // odd things in the stored list are dropped
  const odd = JSON.parse(SAMPLE); odd.core.x = Object.assign({}, odd.core.x, { pins: ['shoplist', 'nope!', 'x', 'shoplist', 'nosuchtool', 7, 'calcs'] });
  s = await open(browser, { data: JSON.stringify(odd) }); page = s.page;
  ok((await chips(page)).join('|') === 'Shopping list|Calculators' && !s.errs.length, 'a stored list with things that are not tools shows only the ones that are', await chips(page));
  await s.ctx.close();
  const demo = JSON.parse(SAMPLE); demo.core.x = Object.assign({}, demo.core.x, { demo: 1 });
  s = await open(browser, { data: JSON.stringify(demo) }); page = s.page;
  ok(await page.$('#home-made') === null && await page.isVisible('#home-short'), 'while looking at made-up data nobody is asked for a chai');
  await s.ctx.close();

  console.log('D. finding a tool');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'tools'); await tick(200);
  const n0 = (await toolsShown(page)).length;
  await page.fill('#tl-q', 'tax'); await tick(100);
  ok((await toolsShown(page)).join('|') === 'Tax-saving tally|Old or new tax regime' && (await heads(page)).join('|') === 'Calculators' && await page.isHidden('#tl-none'), 'a word leaves only the tools with it, under their heading', [await toolsShown(page), await heads(page)]);
  await page.fill('#tl-q', 'INSURANCE'); await tick(100);
  ok((await toolsShown(page)).length >= 2 && (await toolsShown(page)).indexOf('Yearly costs') > -1 && (await toolsShown(page)).indexOf('Renewals') > -1, 'the line under the name counts too, in capitals or not', await toolsShown(page));
  await page.fill('#tl-q', 'zzzz'); await tick(100);
  ok((await toolsShown(page)).length === 0 && (await heads(page)).length === 0 && await txt(page, '#tl-none') === 'No tool has that word in it.' && await page.isVisible('#tl-none'), 'a word no tool has says so', await txt(page, '#tl-none'));
  await page.fill('#tl-q', 'gold'); await tick(100);
  await page.click('#view [data-act=pledges]'); await tick(250);
  ok(await page.isVisible('#sheet'), 'a tool that was found opens');
  await page.click('.sheet-head [data-close]'); await tick(200);
  ok(await page.inputValue('#tl-q') === 'gold' && (await toolsShown(page)).join('|') === 'Gold loans', 'and the word is still there on the way back', await toolsShown(page));
  await page.fill('#tl-q', ''); await tick(100);
  ok((await toolsShown(page)).length === n0 && n0 >= 38 && (await heads(page)).filter(h => h !== 'Shortcuts' && h !== 'Browse by category').length === 8, 'emptying the box brings all of them back', [(await toolsShown(page)).length, n0]);
  await page.fill('#tl-q', 'kseb'); await tick(60); await nav(page, 'home'); await tick(100); await page.click('a[data-tab=plan]'); await tick(250);
  ok(await page.inputValue('#tl-q') === '' && (await toolsShown(page)).length === n0, 'coming back to Tools opens the whole list, not the last search');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '130-tools.png') });
  // the two reports at the top of the month
  await nav(page, 'month'); await tick(200);
  ok((await page.$$eval('#mo-quick .chip', b => b.map(e => e.textContent.trim()))).join('|') === 'Report for December|Report for any dates' && (await box(page, '#mo-quick')).bottom < 450, 'the month view has its two reports near the top', await box(page, '#mo-quick'));
  await page.click('#mo-quick [data-act=report]'); await tick(300);
  ok(await page.isVisible('#sheet') && /December/.test(await txt(page, '#sheet-title') + await txt(page, '#sheet-body')), 'the month’s report opens from there', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#mo-quick [data-act=range]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Report for any dates', 'and the one for any dates');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('E. in Malayalam, Hindi and Tamil, dark, on a narrow phone');
  const WORD = { ml: ['ഷോപ്പിംഗ്', 'ഷോപ്പിംഗ് ലിസ്റ്റ്'], hi: ['खरीदारी', 'खरीदारी की सूची'], ta: ['ஷாப்பிங்', 'ஷாப்பிங் பட்டியல்'] };
  for (const lang of ['ml', 'hi', 'ta']) {
    const pre = JSON.parse(SAMPLE); pre.core.lang = lang;
    s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
    let left = await leftIn(page, '#view');
    ok(!left.length && await overflow(page) <= 0, lang + ': Home, with its shortcuts and the card', [left, await overflow(page)]);
    ok(await page.$eval('#bar-title', e => e.scrollWidth <= e.clientWidth && e.textContent === 'Uruppika') && await page.$eval('#top-date', e => e.getBoundingClientRect().right <= document.querySelector('#bar-hide').getBoundingClientRect().left + 1), lang + ': the name at the top is whole, and the date gives way to it', await page.$eval('#bar-title', e => [e.scrollWidth, e.clientWidth]));
    await page.click('[data-act=pins]'); await tick(300);
    left = await leftIn(page, '#sheet');
    ok(!left.length && await overflow(page) <= 0 && !/[A-Za-z]{3}/.test((await txt(page, '#pn-n')).replace(/\d/g, '')), lang + ': choosing the shortcuts', [left, await txt(page, '#pn-n')]);
    await page.click('#sheet [data-sact=done]'); await tick(100);
    await page.click('#home-made [data-act=chai]'); await tick(300);
    await page.click('#sheet [data-sact=tipother]'); await tick(100); await page.click('#sheet [data-sact=pay]'); await tick(60);
    left = await leftIn(page, '#sheet');
    ok(!left.length && await overflow(page) <= 0 && (await txt(page, '#s-err')).length > 5 && !/[A-Za-z]{3}/.test(await txt(page, '#s-err')), lang + ': the chai page, with its message', [left, await txt(page, '#s-err')]);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '130-chai-' + lang + '-320.png') });
    await page.click('.sheet-head [data-close]'); await tick(100);
    await nav(page, 'settings'); await tick(200);
    left = await leftIn(page, '#view');
    ok(!left.length && await overflow(page) <= 0 && (await page.$$('#set-jump .chip')).length === 8, lang + ': Settings, with the row of jumps and the card', left);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '130-settings-' + lang + '-320.png') });
    await page.click('#set-about'); await tick(300);
    left = await leftIn(page, '#sheet');
    ok(!left.length && await overflow(page) <= 0, lang + ': the page about him', left);
    await page.click('.sheet-head [data-close]'); await tick(100);
    await nav(page, 'tools'); await tick(200);
    await page.fill('#tl-q', 'shopping list'); await tick(100);
    ok((await toolsShown(page)).join('|') === WORD[lang][1], lang + ': a tool is found by its English name', await toolsShown(page));
    await page.fill('#tl-q', WORD[lang][0]); await tick(100);
    ok((await toolsShown(page)).indexOf(WORD[lang][1]) > -1, lang + ': and by its name in the language', await toolsShown(page));
    await page.fill('#tl-q', 'zzzz'); await tick(100);
    ok(!/[A-Za-z]{3}/.test(await txt(page, '#tl-none')) && (await txt(page, '#tl-none')).length > 5 && !/[A-Za-z]{3}/.test(await page.getAttribute('#tl-q', 'placeholder')), lang + ': the box and its message are in the language', [await txt(page, '#tl-none'), await page.getAttribute('#tl-q', 'placeholder')]);
    await nav(page, 'month'); await tick(200);
    ok(!(await leftIn(page, '#mo-quick')).length && await overflow(page) <= 0, lang + ': the reports at the top of the month', await leftIn(page, '#mo-quick'));
    await nav(page, 'home'); await tick(200); await still(page); await page.screenshot({ path: path.join(SHOTS, '130-home-' + lang + '-320.png'), fullPage: true });
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
