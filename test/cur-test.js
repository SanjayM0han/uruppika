// 1.19: currencies, a second currency and money sent home. Drives the page in a headless browser with a stand-in for the phone ("TPNative"), fed by the real parser's output.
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
const NB = ' ';   // the helper that reads text turns the no-break space after a currency code into a plain one
// 1.39: a new install opens the list of what to connect after the welcome sheet; these parts are about what comes after it
const pastList = async (page, tick) => { if (await page.isVisible('#lk-done')) { await page.click('#lk-done'); await tick(250); } };
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const fresh = async (browser, cur, more) => {
  const s = await open(browser, Object.assign({ data: '' }, more || {}));
  if (cur) { await s.page.click('#w-cur [data-v=' + cur + ']'); await s.tick(60); }
  return s;
};

(async () => {
  const browser = await chromium.launch();

  console.log('A. a new install in dirhams');
  let s = await fresh(browser, null), { page, tick } = s;
  ok((await page.$$eval('#w-cur .chip', e => e.map(x => x.textContent))).join('|') === '₹ INR|AED|SAR|QAR|OMR|KWD|BHD|$ USD|€ EUR|£ GBP' && await page.getAttribute('#w-cur [data-v=INR]', 'aria-pressed') === 'true' && await page.inputValue('#w-daily') === '200',
    'the welcome offers the currencies, with the rupee picked', await page.$$eval('#w-cur .chip', e => e.map(x => x.textContent)));
  await page.click('#w-cur [data-v=AED]'); await tick(60);
  ok(await page.inputValue('#w-daily') === '50' && await txt(page, '#sheet .money > span') === 'AED' && await page.getAttribute('#w-cur [data-v=AED]', 'aria-pressed') === 'true' && /money code/.test(await page.getAttribute('#sheet .field .money', 'class')),
    'picking dirhams changes the sign and the starting limit', [await page.inputValue('#w-daily'), await txt(page, '#sheet .money > span')]);
  await page.fill('#w-pay', '28'); await page.click('#sheet [data-sact=save]'); await tick(250); await pastList(page, tick);
  let c = await core(page);
  ok(c.cur === 'AED' && c.daily === 50 && c.auto.hold === 200 && c.payday === 28, 'the currency, the limit and a hold amount to match are saved', [c.cur, c.daily, c.auto.hold]);
  ok(await txt(page, '.hero-num') === 'AED' + NB + '50' && await txt(page, '.hero-code') === 'AED' && await txt(page, '.note-seal') === 'AED' && await toastOf(page) === 'You’re set: AED' + NB + '50 a day. Log your first spend here.',
    'Home shows the limit in dirhams', [await txt(page, '.hero-num'), await toastOf(page)]);
  await tick(4000);
  ok(/(^|\n)cur=AED(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the phone side is told the currency', (await page.evaluate(() => window.__st.status)).slice(0, 300));
  await page.fill('#q-amt', '12.5'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(250);
  ok(await txt(page, '.hero-num') === 'AED' + NB + '37.50' && await toastOf(page) === 'Logged AED' + NB + '12.50.' && /AED.12\.50 spent of AED.50/.test(await txt(page, '.sub')), 'a spend with fils keeps them', [await txt(page, '.hero-num'), await toastOf(page), await txt(page, '.sub')]);
  ok(await overflow(page) === 0, 'nothing runs off the side of the screen');

  console.log('B. a spend typed in another currency');
  await page.fill('#q-note', 'taxi 500 inr'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as ₹500 for taxi. Tap Log spend to give the rate.', 'with no rate yet, the line says so', await txt(page, '#q-smart'));
  await page.click('#q-go'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Add a spend' && await page.isVisible('#e-fx') && await page.inputValue('#e-fa') === '500' && await page.getAttribute('#e-fxc [data-v=INR]', 'aria-pressed') === 'true' && await txt(page, '#e-fr-b') === '1 AED =' && await txt(page, '#e-fr-s') === '₹' && await page.inputValue('#e-note') === 'Taxi',
    'the form opens on the rate, asked as one dirham in rupees', [await txt(page, '#e-fr-b'), await page.inputValue('#e-fa')]);
  await page.fill('#e-fr', '23'); await tick(60);
  ok(await page.inputValue('#e-amt') === '21.74' && await txt(page, '#e-fxh') === '₹500 comes to AED' + NB + '21.74.', 'the amount follows the rate', [await page.inputValue('#e-amt'), await txt(page, '#e-fxh')]);
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); let m = await month(page, '2026-12');
  let taxi = m.items.find(i => i.n === 'Taxi');
  ok(taxi && taxi.a === 21.74 && taxi.fx === 'INR 500' && !taxi.fq && taxi.d === '2026-12-02' && Math.abs(c.fxr.INR - 0.04348) < 0.00001, 'the spend keeps both amounts and the rate is remembered', [taxi, c.fxr]);
  await page.fill('#q-note', 'auto 230 inr'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as AED' + NB + '10 for auto, Travel, UPI.', 'the next one is worked out by itself', await txt(page, '#q-smart'));
  await page.click('#q-go'); await tick(250);
  m = await month(page, '2026-12'); let auto = m.items.find(i => i.n === 'Auto');
  ok(auto && auto.a === 10 && auto.fx === 'INR 230' && auto.fq === 1, 'and is marked as about right', auto);
  await page.fill('#q-note', 'caesar salad 30'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as AED' + NB + '30 for caesar salad, Other, UPI.', 'a word that only ends like a currency code is not taken for one', await txt(page, '#q-smart'));
  await page.fill('#q-note', ''); await tick(50);

  console.log('C. Settings: the currency and the rates');
  await nav(page, 'settings'); await tick(200);
  ok(/AED · UAE dirham/.test(await txt(page, '#set-cur')) && /Bank messages are read in rupees for now/.test(await txt(page, '#set-cur')), 'Settings names the currency and says what is read from messages', await txt(page, '#set-cur'));
  await page.click('[data-act=currency]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Currency' && await page.getAttribute('#cu-main [data-v=AED]', 'aria-pressed') === 'true' && /INR · Indian rupee\s*1 AED = ₹23/.test(await txt(page, '#cu-rates')) && /Amounts already entered are not converted/.test(await txt(page, '#sheet-body')),
    'the sheet lists the rate that was given', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.click('#rt-c [data-v=USD]'); await tick(60);
  ok(await txt(page, '#rt-r-b') === '1 USD =' && await txt(page, '#rt-r-s') === 'AED', 'a dollar is asked for in dirhams', [await txt(page, '#rt-r-b'), await txt(page, '#rt-r-s')]);
  await page.click('#sheet [data-sact=save]'); await tick(80);
  ok(await txt(page, '#s-err') === 'Enter the rate.', 'an empty rate is refused', await txt(page, '#s-err'));
  await page.fill('#rt-r', '3.6725'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page);
  ok(c.fxr.USD === 3.6725 && /USD · US dollar\s*1 USD = AED.3\.67/.test(await txt(page, '#cu-rates')) && await toastOf(page) === '1 USD = AED' + NB + '3.67 from now on.', 'the rate is kept and listed', [c.fxr, await toastOf(page)]);
  await page.click('#sheet [data-sact=ok]'); await tick(150);

  console.log('D. an account kept in rupees');
  await nav(page, 'money'); await tick(200);
  await page.click('[data-act=addwallet]'); await tick(200);
  ok(await page.getAttribute('#wl-cur [data-v=AED]', 'aria-pressed') === 'true' && await txt(page, '#sheet .money > span') === 'AED', 'a new wallet starts in your own currency');
  await page.click('#wl-kind [data-kind=bank]'); await page.click('#wl-cur [data-v=INR]'); await tick(60);
  ok(await txt(page, '#sheet .money > span') === '₹', 'the balance box takes the account’s own sign', await txt(page, '#sheet .money > span'));
  await page.fill('#wl-name', 'NRE account'); await page.fill('#wl-bal', '1,00,000'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page);
  const view = await txt(page, '#view');
  ok(c.wallets.length === 1 && c.wallets[0].cu === 'INR' && c.wallets[0].b === 100000 && /NRE account.*About AED.4,348\s*₹1,00,000/.test(view) && await toastOf(page) === 'Added NRE account.', 'it is listed in rupees, with about what that is in dirhams', view.slice(0, 500));
  ok(/AED.4,348/.test(await txt(page, '.pcard, #view h2 + *')) || /4,348/.test(view), 'and counted in what you have at the rate', view.slice(0, 300));

  console.log('E. money sent home');
  await nav(page, 'tools'); await tick(200);
  ok(/Sent home\s*What you sent, what reached and the rate/.test(await txt(page, '#tools-track')), 'Tools has Sent home', (await txt(page, '#tools-track')).slice(0, 200));
  await page.click('[data-act=senthome]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Sent home' && /what you sent, what reached, and so the rate you got/.test(await txt(page, '#sheet-body')), 'it opens with what it is for', (await txt(page, '#sheet-body')).slice(0, 200));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#hm-a', '2000'); await page.fill('#hm-g', '46,300'); await tick(60);
  ok(await txt(page, '#hm-rate') === '1 AED = ₹23.15', 'the rate shows as the two amounts are typed', await txt(page, '#hm-rate'));
  await page.fill('#hm-w', 'Amma'); await page.fill('#hm-v', 'Al Ansari'); await page.click('#sheet [data-sact=save]'); await tick(300);
  c = await core(page); m = await month(page, '2026-12');
  const e1 = c.x.home.e[0], sent = m.items.find(i => i.hm);
  ok(c.x.home.e.length === 1 && e1.a === 2000 && e1.g === 46300 && e1.w === 'Amma' && e1.v === 'Al Ansari' && sent && e1.it === sent.id && sent.a === 2000 && sent.o === 1 && sent.x === 'manual' && sent.fx === 'INR 46300' && sent.n === 'Sent home, Amma' && Math.abs(c.fxr.INR - 2000 / 46300) < 0.000001,
    'the transfer is noted, logged outside the daily limit, and its rate becomes the rupee rate', [e1, sent, c.fxr]);
  let sb = await txt(page, '#sheet-body');
  ok(/In 2026 you sent AED.2,000 home\. ₹46,300 reached\./.test(sb) && /Average rate this year: 1 AED = ₹23\.15/.test(sb) && /December 2026\s*1 time · ₹46,300 · 1 AED = ₹23\.15\s*AED.2,000/.test(sb) && /Amma.*Al Ansari\s*₹46,300 · 1 AED = ₹23\.15\s*AED.2,000/.test(sb),
    'the sheet adds it up by year and by month', sb);
  await page.click('#hm-list [data-sact=open]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Edit transfer' && await page.inputValue('#hm-a') === '2000' && await page.inputValue('#hm-g') === '46300' && !(await page.$('#hm-sp')), 'an entry opens to be changed');
  await page.fill('#hm-g', '46500'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page);
  ok(c.x.home.e[0].g === 46500 && /1 AED = ₹23\.25/.test(await txt(page, '#sheet-body')), 'and the change shows', await txt(page, '#sheet-body'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok(/Sent home\s*AED.2,000 in 2026/.test(await txt(page, '#tools-track')), 'Tools says what went this year', (await txt(page, '#tools-track')).slice(0, 200));

  console.log('F. the same screens in Malayalam');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await nav(page, 'home'); await tick(250);
  ok(/AED.5\.76\s*ഇന്ന് ബാക്കി/.test(await txt(page, '.hero')) && /AED.50-ൽ AED.44\.24 ചെലവായി/.test(await txt(page, '.sub')), 'amounts in dirhams are put into Malayalam sentences', [await txt(page, '.hero'), await txt(page, '.sub')]);
  await nav(page, 'tools'); await tick(200); await page.click('[data-act=senthome]'); await tick(250);
  sb = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'വീട്ടിലേക്ക് അയച്ചത്' && /2026-ൽ നിങ്ങൾ AED.2,000 വീട്ടിലേക്ക് അയച്ചു\./.test(sb) && /ഈ വർഷത്തെ ശരാശരി നിരക്ക്:/.test(sb) && /1 തവണ/.test(sb) && /മാസം തിരിച്ച്/.test(sb), 'Sent home is in Malayalam', sb.slice(0, 300));
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('G. dinars, with three places');
  s = await fresh(browser, 'KWD'); page = s.page; tick = s.tick;
  ok(await page.inputValue('#w-daily') === '5', 'a dinar limit starts small', await page.inputValue('#w-daily'));
  await page.fill('#w-daily', '4.5'); await page.click('#sheet [data-sact=save]'); await tick(250); await pastList(page, tick);
  await page.fill('#q-note', 'tea 0.250 cash'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as KWD' + NB + '0.250 for tea, Tea and snacks, Cash.', 'fils are read to three places', await txt(page, '#q-smart'));
  await page.click('#q-go'); await tick(250);
  await page.fill('#q-amt', '1.125'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(250);
  c = await core(page); m = await month(page, '2026-12');
  ok(c.cur === 'KWD' && m.items.length === 2 && m.items.some(i => i.a === 0.25) && m.items.some(i => i.a === 1.125) && await txt(page, '.hero-num') === 'KWD' + NB + '3.125', 'and kept to three places', [m.items.map(i => i.a), await txt(page, '.hero-num')]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('H. rupee bank messages when your currency is not the rupee');
  s = await fresh(browser, 'AED'); page = s.page; tick = s.tick;
  await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('[data-sact=lksms]'); await tick(250); await page.click('[data-sact=yes]'); await tick(400);   // since 1.39 a new install turns SMS on from the list that follows the welcome sheet
  c = await core(page); m = await month(page, '2026-12');
  ok(!c.smsTs && !m.items.length && !c.fxq.length && !(await page.isVisible('#sheet')) && /Rupee bank messages are waiting for a rate/.test(await txt(page, '#view')), 'with no rupee rate nothing is read, and Home says why', (await txt(page, '#view')).slice(0, 300));
  await page.click('[data-act=inrrate]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Rate for INR' && await txt(page, '#rt-r-b') === '1 AED =' && await txt(page, '#rt-r-s') === '₹', 'the rate is asked as one dirham in rupees', await txt(page, '#sheet-title'));
  await page.fill('#rt-r', '23'); await page.click('#sheet [data-sact=save]'); await tick(500);
  if (await page.isVisible('#sheet')) { const b = await page.$('#sheet [data-sact=month]'); if (b) { await b.click(); await tick(500); } }
  c = await core(page); m = await month(page, '2026-12'); let m11 = await month(page, '2026-11');
  const all = m.items.concat(m11.items);
  ok(Math.abs(c.fxr.INR - 1 / 23) < 0.000001 && c.smsTs > 0 && all.length > 3 && all.every(i => /^INR \d/.test(i.fx || '') && i.fq === 1 && Math.abs(i.a - parseFloat(i.fx.slice(4)) / 23) < 0.006),
    'once it is given, every rupee payment is logged in dirhams with its rupee amount kept', [c.fxr, all.length, all.slice(0, 2)]);
  ok(!Object.keys(c.accts).length && !c.inc.length && !c.cards.some(x => x.bill) && !c.fxq.length, 'and nothing else is taken from the messages', [Object.keys(c.accts), c.inc.length]);
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]');
  await nav(page, 'home'); await tick(200);
  ok(!/waiting for a rate/.test(await txt(page, '#view')), 'the notice is gone');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('I. rupees stay as they were, and take a spend in dirhams');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  c = await core(page);
  ok(c.cur === 'INR' && await txt(page, '.note-seal') === '₹' && !(await page.$('.hero-code')) && await page.getAttribute('#q-amt', 'aria-label') === 'Amount in rupees', 'data from before opens in rupees', c.cur);
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  await page.click('#sheet [data-sact=fxon]'); await tick(100);
  ok(await page.getAttribute('#e-fxc [data-v=AED]', 'aria-pressed') === 'true' && await txt(page, '#e-fr-b') === '1 AED =' && await txt(page, '#e-fr-s') === '₹' && !(await page.$('#e-fxc [data-v=INR]')), 'the form offers the other currencies, dirhams first');
  await page.fill('#e-fa', '25'); await tick(40);
  ok(await txt(page, '#e-fxh') === 'Give the rate, or type what it came to in the Amount box.', 'it asks for the rate', await txt(page, '#e-fxh'));
  await page.fill('#e-fr', '23.1'); await tick(60);
  ok(await page.inputValue('#e-amt') === '577.5' && await txt(page, '#e-fxh') === 'AED' + NB + '25 comes to ₹577.5.', 'and works the rupees out', [await page.inputValue('#e-amt'), await txt(page, '#e-fxh')]);
  await page.fill('#e-note', 'Dubai lunch'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); m = await month(page, '2026-12');
  const dl = m.items.find(i => i.n === 'Dubai lunch');
  ok(dl && dl.a === 577.5 && dl.fx === 'AED 25' && c.fxr.AED === 23.1, 'the spend is in rupees with the dirham amount beside it', [dl, c.fxr]);
  await nav(page, 'home'); await tick(150); await page.fill('#q-note', 'coffee 4 usd'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as $4 for coffee. Tap Log spend to give the rate.', 'a currency with no rate asks for one', await txt(page, '#q-smart'));
  await page.fill('#q-note', 'karak 5 dirhams'); await tick(80);
  ok(await txt(page, '#q-smart') === 'Reads as ₹115.5 for karak, Other, UPI.', 'one with a rate is worked out', await txt(page, '#q-smart'));
  await page.fill('#q-note', ''); await tick(40);
  await nav(page, 'tools'); await tick(200); await page.click('[data-act=senthome]'); await tick(250);
  ok(/Note each time you send money home, and to whom\./.test(await txt(page, '#sheet-body')) && /It reaches home in another currency/.test(await txt(page, '#sheet-body')), 'Sent home in rupees asks only what was sent', (await txt(page, '#sheet-body')).slice(0, 200));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  ok(!(await page.$('#hm-g')), 'with no second amount to give');
  await page.fill('#hm-a', '5000'); await page.fill('#hm-w', 'Achan'); await page.click('#hm-sp'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); m = await month(page, '2026-12');
  ok(c.x.home.e.length === 1 && c.x.home.e[0].a === 5000 && c.x.home.e[0].g === 0 && !c.x.home.e[0].it && !m.items.some(i => i.hm) && /In 2026 you sent ₹5,000 home\./.test(await txt(page, '#sheet-body')), 'it is noted without a log entry when that is unticked', c.x.home.e);
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
