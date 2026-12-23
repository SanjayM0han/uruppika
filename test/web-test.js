// Drives the page in a headless browser with a stand-in for the phone ("TPNative"), fed by the real parser's output.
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
// How far anything in the open sheet stands past its right edge. The boxes themselves are measured: since 1.43 a small control
// has an unseen area around it that takes taps, and scrollWidth counts that area too, though nothing can be scrolled to it.
const sheetOver = page => page.evaluate(() => { const sb = document.querySelector('#sheet-body'), r = sb.getBoundingClientRect(); let over = 0;
  sb.querySelectorAll('*').forEach(e => { const q = e.getBoundingClientRect(); if (q.width && q.height) over = Math.max(over, q.right - r.right, r.left - q.left); });
  const p = document.querySelector('.sheet-panel'); return Math.max(Math.round(over * 10) / 10, p.scrollWidth - p.clientWidth); });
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
const SUBS = { split: 'salary', goals: 'savings', bills: 'bills', cards: 'cards', auto: 'settings' };

(async () => {
  const browser = await chromium.launch();

  console.log('A. first launch, turn on auto-log, sort payments');
  let s = await open(browser, {});
  let { page, tick } = s;
  let c = await core(page);
  ok(c.cards.length === 18 && c.bills.length === 4 && c.goals.length === 2 && c.daily === 250, 'sample data loaded', [c.cards.length, c.bills.length, c.goals.length, c.daily]);
  ok(await txt(page, '.brand') === 'Uruppika' && await page.title() === 'Uruppika', 'new name shown');
  ok(c.rules.length === 9 && c.rules[0].name === 'Swiggy and Instamart' && c.cards.find(x => x.id === c.rules[0].k).name === 'Tiffin Rewards', 'best-card notes point at the right cards', c.rules.map(r => r.name));
  await page.fill('#q-note', 'swiggy dinner'); await tick(50);
  ok(/Best card for this: Tiffin Rewards, 10% back/.test(await txt(page, '#q-hint')), 'best card suggested while logging', await txt(page, '#q-hint'));
  await page.click('[data-act=userule]'); await tick(50);
  ok((await page.$$eval('#q-pay [aria-pressed=true]', e => e.map(x => x.textContent))).join('|') === 'Card|Tiffin Rewards' && !/Use it/.test(await txt(page, '#q-hint')), 'one tap switches to that card');
  await page.fill('#q-note', ''); await page.click('#q-pay [data-m=upi]'); await tick(50);
  ok(/₹240 left today/.test(await txt(page, '.hero')), 'hero before SMS', await txt(page, '.hero'));
  ok(/Log spends automatically/.test(await txt(page, '.callout')), 'auto-log callout shown');
  await page.screenshot({ path: SHOTS + '/a1-first.png' });
  await page.click('[data-act=autoask]'); await tick(200);
  ok(/How far back/.test(await txt(page, '#sheet-title')), 'first-scan sheet', await txt(page, '#sheet-title'));
  const sheetTxt = await txt(page, '#sheet-body');
  ok(/hold 10 bank payments/.test(sheetTxt) && /9 payments, ₹15,344/.test(sheetTxt), 'first-scan counts', sheetTxt.slice(0, 260));
  await page.screenshot({ path: SHOTS + '/a2-howfar.png' });
  await page.click('[data-sact=month]'); await tick(300);
  const toast1 = await txt(page, '#toast');
  ok(/Logged 4 spends from SMS, ₹585\. 3 payments need a tap\. A card bill was updated\./.test(toast1), 'scan summary', toast1);
  ok(/₹105 over today/.test(await txt(page, '.hero')), 'hero after SMS', await txt(page, '.hero'));
  ok(/3 payments need a tap/.test(await txt(page, '.sortbox h2')), 'held box');
  ok(/₹42,000 came in on Wed 2 Dec/.test(await txt(page, '#view')), 'salary noticed');
  ok((await page.evaluate(() => window.__nv.calls)).includes('askNotif'), 'asks for notifications after SMS');
  const chips = await page.$$eval('.held', els => els.map(e => e.querySelector('.row-title').textContent + ' ' + e.querySelector('.amt').textContent + ': ' + Array.from(e.querySelectorAll('.chip')).map(c => c.textContent).join(' | ')));
  console.log('       held:', JSON.stringify(chips, null, 0));
  ok(chips.length === 3 && /₹5,499: Daily spend \| Card bill \| A bill or EMI \| Not a spend/.test(chips[0]) && /Cash withdrawal ₹2,000: Cash to carry \| Count as a spend \| Not a spend/.test(chips[1]) && /₹6,000: Rent \| Daily spend \| Card bill \| Another bill \| Not a spend/.test(chips[2]), 'chips per payment');
  await page.screenshot({ path: SHOTS + '/a3-today-held.png', fullPage: true });
  let m = await month(page, '2026-12');
  const cb = m.items.find(i => i.a === 1200);
  ok(cb && cb.o === 1 && cb.x === 'card' && !cb.h && cb.n === 'Bazaar Shopping bill', 'card bill payment recognised as a transfer', cb);
  ok(m.items.filter(i => i.a === 60).length === 1, 'two SMS for one payment logged once');
  c = await core(page);
  const fk = c.cards.find(x => x.name === 'Bazaar Shopping');
  ok(fk.bill && fk.bill.a === 1200 && fk.bill.due === '2026-12-12' && fk.bill.paid === true, 'statement SMS set the card bill, payment SMS cleared it', fk.bill);
  // sort
  await page.click('.held:has-text("₹6,000") .chip:has-text("Rent")'); await tick(100);
  ok(/Rent marked paid/.test(await txt(page, '#toast')), 'rent sorted');
  c = await core(page);
  ok(c.bills.find(b => b.name === 'Rent').paid['2026-12'] === 1, 'rent marked paid for December');
  await page.click('.held:has-text("Cash withdrawal") .chip:has-text("Cash to carry")'); await tick(100);
  await page.click('.held:has-text("₹5,499") .chip:has-text("Daily spend")'); await tick(100);
  ok(await page.$('.sortbox') === null, 'nothing left to sort');
  ok(/₹5,604 over today/.test(await txt(page, '.hero')), 'big spend now counted', await txt(page, '.hero'));
  // undo the last sort
  await page.click('#toast button'); await tick(100);
  ok(/One payment needs a tap/.test(await txt(page, '.sortbox h2')) && /₹105 over today/.test(await txt(page, '.hero')), 'undo puts it back');
  await page.click('.held .chip:has-text("Daily spend")'); await tick(100);

  await page.click('.callout [data-act=split]'); await tick(300);
  const sp = [await page.inputValue('#s-day'), await page.inputValue('#s-sal'), await page.inputValue('#s-bil'), await txt(page, '#s-sal-l'), await txt(page, '#s-sal-h')];
  ok(sp[0] === '2' && sp[1] === '42000' && sp[3] === 'Salary this month' && /^Payday is today\. To last 31 days, until payday on Sat 2 Jan\.$/.test(sp[4]) && await page.isVisible('#s-day'), 'split sheet starts from the salary that landed, and shows the payday it moved to', sp);
  await page.fill('#s-sav', '15000'); await page.click('[data-sact=save]'); await tick(300);
  c = await core(page);
  ok(c.payday === 2 && c.sal === null && c.cycles['2026-12-02'] && c.cycles['2026-12-02'].salary === 42000, 'split saved for the new cycle', [c.payday, c.sal, Object.keys(c.cycles)]);
  ok(!/came in on/.test(await txt(page, '#view')), 'salary callout gone after the split');
  ok(/₹810 left over from last cycle/.test(await txt(page, '#view')), 'leftover from the ended cycle offered', (await txt(page, '#view')).slice(0, 200));
  await page.click('[data-act=sweep]'); await tick(300);
  await page.click('[data-sact=pick]:has-text("Emergency Fund")'); await tick(100);
  c = await core(page);
  ok(c.goals.find(g => g.name === 'Emergency Fund').saved === 31200 + 10000 + 810 && c.cycles['2026-11-07'].swept === 1 && !/left over/.test(await txt(page, '#view')), 'leftover moved to the goal once', c.goals.map(g => g.saved));
  await nav(page, 'month'); await tick(50);
  const mv = await txt(page, '#view');
  ok(/Could have earned more/.test(mv) && /About ₹275 in rewards/.test(mv) && /Paid with Simply Online\. Best: Bazaar Shopping/.test(mv), 'month shows rewards missed on another card', mv.slice(mv.indexOf('Could have'), mv.indexOf('Could have') + 220));
  await nav(page, 'home'); await tick(50);

  console.log('B. log, edit, delete, rescan');
  await nav(page, 'log');
  const rows = await page.$$eval('#view .list .row', r => r.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  console.log('       log:', JSON.stringify(rows.slice(0, 12)));
  ok(rows.some(r => /Big BazaarSMS.*Card ending 9999.*₹250/.test(r)), 'unknown card shown by its digits');
  ok(rows.some(r => /RentSMS.*Bill, not in the daily limit, UPI.*₹6,000/.test(r)), 'bill payment listed outside the limit');
  ok(rows.some(r => /Sree Tea StallSMS.*Tea and snacks, Tea and coffee, UPI.*₹60/.test(r)), 'category guessed from the payee');
  await page.screenshot({ path: SHOTS + '/b1-log.png', fullPage: true });
  ok(await overflow(page) === 0, 'no sideways scroll on log');
  await page.click('.row:has-text("Big Bazaar")'); await tick(200);
  ok(/Spent Rs\.250 On HDFC Bank Card 9999/.test(await txt(page, '#sheet-body details')), 'edit sheet keeps the SMS');
  await page.click('#e-pay [data-m=card]'); await tick(50);
  await page.click('#e-pay .chip:has-text("Pay Uno")');
  await page.click('[data-sact=save]'); await tick(100);
  c = await core(page);
  ok(c.cards.find(x => x.name === 'Pay Uno').last === '9999', 'picking a card teaches the app its digits');
  await page.click('.row:has-text("Milma Booth")'); await tick(200);
  await page.click('[data-sact=del]'); await tick(100);
  await nav(page, 'settings'); await tick(50);
  await page.screenshot({ path: SHOTS + '/b2-auto.png', fullPage: true });
  ok(await overflow(page) === 0, 'no sideways scroll on auto-log');
  await page.click('[data-act=rescan]'); await tick(200);
  m = await month(page, '2026-12');
  ok(!m.items.some(i => i.a === 95), 'a deleted SMS entry stays deleted after a re-read', await txt(page, '#toast'));
  ok(m.items.some(i => i.a === 450) === false, 're-read stays within what was already seen (Nov entry appears only if in range)');

  console.log('C. new messages while the app was closed');
  await page.evaluate(([a, b]) => { window.__st.inbox = { normal: a.normal.concat(b.normal), debug: a.debug.concat(b.debug) }; window.__persist(); }, [INBOX, LATER]);
  await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(200);
  const toast2 = await txt(page, '#toast');
  ok(/Logged 2 spends from SMS, ₹1,534\. 1 payment needs a tap\. 1 bill marked paid\. A refund was taken off\./.test(toast2), 'learned payee skips the question, new big one asks, EMI debit matched, refund applied', toast2);
  m = await month(page, '2026-12');
  const sw180 = m.items.find(i => i.a === 180);
  ok(sw180 && sw180.o === 1 && sw180.x === 'refund', 'full refund takes the Swiggy spend out of the totals', sw180);
  await page.click('[data-act=rescan]'); await tick(200);
  ok((await month(page, '2026-12')).items.filter(i => i.x === 'refund' || i.x === 'refundin').length === 1, 'a re-read does not apply the refund twice');
  c = await core(page);
  const edu = c.bills.find(x => x.name === 'Personal loan');
  ok(edu.paid['2026-12'] === 1 && edu.bal === 175500, 'EMI SMS marked the loan paid and reduced the balance', [edu.paid, edu.bal]);
  await nav(page, 'home'); await tick(50);
  const chips2 = await page.$$eval('.held .chip', els => els.map(c => c.textContent));
  ok(chips2.join('|') === 'Money sent home|Daily spend|Card bill|Not a spend|Something else…', 'chips offer the bill with the same amount', chips2);
  await page.click('.held .chip:has-text("Money sent home")'); await tick(100);
  c = await core(page);
  ok(c.bills.find(b => b.name === 'Money sent home').paid['2026-12'] === 1 && c.learn.amma && c.learn.amma.x === 'bill', 'payee remembered for next time', c.learn.amma);
  const status = await page.evaluate(() => window.__st.status);
  console.log('       status:', status.replace(/\n/g, ' ; '));
  ok(/day=2026-12-02/.test(status) && /daily=250/.test(status) && /autolog=1/.test(status) && /hold=1000/.test(status) && /due=2027-01-02\|3000\|Scooter EMI/.test(status), 'status handed to the background code');
  const spent = +/spent=([\d.]+)/.exec(status)[1];
  const heroNow = await txt(page, '.hero');
  ok(heroNow.includes('₹' + (spent - 250).toLocaleString('en-IN') + ' over today'), 'status total matches the screen', [spent, heroNow]);

  console.log('D. message check, backup, restore, back button');
  await nav(page, 'settings'); await tick(50);
  await page.click('[data-act=smscheck]'); await tick(200);
  const chk = await txt(page, '#sheet-body');
  ok(/All 19/.test(chk) && /Not logged 2/.test(chk) && /Skipped: A one-time password/.test(chk), 'message check lists verdicts', chk.slice(0, 200));
  await page.screenshot({ path: SHOTS + '/d1-check.png' });
  await page.click('[data-sact=copy]');
  const copied = await page.evaluate(() => window.__nv.copied);
  ok(/XXXXXX is the OTP/.test(copied) && !/123456/.test(copied), 'copied text hides long numbers', copied.slice(0, 120));
  ok(await page.evaluate(() => window.TP.onBack()) === true && await page.evaluate(() => document.getElementById('sheet').hidden), 'back closes a sheet');
  await page.click('[data-act=backup]'); await tick(50);
  const exp = await page.evaluate(() => window.__nv.exported);
  ok(exp && /^uruppika-backup-2026-12-02\.json$/.test(exp.n) && JSON.parse(exp.t).core.cards.length === 18, 'backup file written');
  await page.click('[data-act=csv]'); await tick(50);
  const csv = await page.evaluate(() => window.__nv.exported);
  ok(csv.n === 'uruppika-spends-2026-12-02.csv' && csv.mime === 'text/csv' && /^\ufeffDate,Time,Amount,What,Category,Paid with,In daily limit,Kind,From SMS,Paid to,Sub-category\r\n/.test(csv.t) && /2026-12-01,08:15,60,Sree Tea Stall,Tea and snacks,UPI,yes,Spend,yes/.test(csv.t) && /Rent,Other,UPI,no,Bill,yes/.test(csv.t), 'spreadsheet export', csv.t.slice(0, 300));
  await page.click('[data-lock]'); await tick(100);
  ok(/App lock is on/.test(await txt(page, '#toast')) && await page.isChecked('[data-lock]'), 'app lock switches on after a successful unlock test', await txt(page, '#toast'));
  await page.click('[data-lock]'); await tick(100);
  ok(/App lock is off/.test(await txt(page, '#toast')) && !(await page.isChecked('[data-lock]')), 'app lock switches off');
  await nav(page, 'cards'); await tick(50);
  await page.click('[data-act=editcard][aria-label="Edit Bazaar Shopping"]'); await tick(300);
  await page.fill('#k-fw', '350000'); await page.click('#k-fm [data-m="7"]'); await page.fill('#k-fb', '40000'); await page.click('[data-sact=save]'); await tick(100);
  const fkRow = await txt(page, 'li:has([aria-label="Edit Bazaar Shopping"])');
  ok(/₹40,000 of ₹3,50,000 for the fee waiver, by the end of Jun/.test(fkRow), 'fee-waiver progress on the card', fkRow);
  ok(/Best card for/.test(await txt(page, '#view')) && (await page.$$('[data-act=editrule]')).length === 9, 'best-card list on the Cards page');
  await nav(page, 'ask'); await page.fill('#c-in', 'which card for swiggy?'); await page.click('[data-sact=send]'); await tick(50);
  ok(/Tiffin Rewards is your best card for swiggy and Instamart: 10% back/.test(await page.$$eval('.msg.coach', e => e[e.length - 1].textContent)), 'coach knows the best card', await page.$$eval('.msg.coach', e => e[e.length - 1].textContent));
  await nav(page, 'settings'); await tick(50);
  const before = (await month(page, '2026-12')).items.length;
  await page.click('[data-act=erase]'); await tick(100); await page.click('[data-sact=go]'); await tick(100);
  ok((await core(page)).cards.length === 0, 'erase clears');
  await page.evaluate(t => { window.__nv.importText = t; }, exp.t);
  await nav(page, 'settings'); await page.click('[data-act=restore]'); await tick(100);
  ok(/Restore this backup/.test(await txt(page, '#sheet-title')), 'restore asks first', await txt(page, '#sheet-body'));
  await page.click('[data-sact=go]'); await tick(100);
  ok((await core(page)).cards.length === 18 && (await month(page, '2026-12')).items.length === before, 'restore brings everything back');
  ok(await page.evaluate(() => window.TP.onBack()) === true && await page.isVisible('#set-list') && await page.evaluate(() => window.TP.onBack()) === true && await txt(page, '#bar-title') === 'Money' && await page.isHidden('#bar-back'), 'back leaves Settings, by way of its list, for the screen it was opened from', await txt(page, '#bar-title'));
  ok(await page.evaluate(() => window.TP.onBack()) === true && /left today|over today/.test(await txt(page, '.hero')), 'back again goes to Home');
  ok(await page.evaluate(() => window.TP.onBack()) === false, 'back on Home leaves the app');
  // reload: everything persists, no first-run again
  const pre = await page.evaluate(() => { const o = window.__st; return [Object.keys(o.files).length, o.sms, JSON.parse(o.files['core.json']).smsTs]; });
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  console.log('       reload state: before', JSON.stringify(pre), 'at init', JSON.stringify(await page.evaluate(() => [window.__nv.hadState, window.__nv.nFiles, window.__nv.sms])));
  ok(await page.$('#sheet:not([hidden])') === null && (await core(page)).smsTs > 0, 'reopening does not ask again', [await txt(page, '#sheet-title'), (await core(page)).smsTs, await txt(page, '#toast')]);
  console.log('       errors:', s.errs);
  ok(s.errs.length === 0, 'no script errors');
  await s.ctx.close();

  console.log('E. a spend logged by hand before the SMS is linked, not doubled');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'log'); await page.click('[data-act=addpast]'); await tick(100);
  await page.fill('#e-amt', '180'); await page.fill('#e-note', 'Lunch'); await page.fill('#e-date', '2026-12-01'); await page.click('#e-pay [data-m=upi]'); await page.click('[data-sact=save]'); await tick(100);
  await nav(page, 'home'); await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=month]'); await tick(300);
  m = await month(page, '2026-12');
  const l180 = m.items.filter(i => i.a === 180);
  ok(l180.length === 1 && l180[0].n === 'Lunch' && !!l180[0].s, 'hand-logged ₹180 linked to its SMS', l180);
  ok(/Logged 3 spends from SMS, ₹405/.test(await txt(page, '#toast')), 'summary counts only new ones', await txt(page, '#toast'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('F. permission refused, dark theme, crash report, narrow screen');
  s = await open(browser, { grant: false, theme: 'dark', crash: 'Till Payday 1.0\njava.lang.RuntimeException: test', width: 360 }); page = s.page; tick = s.tick;
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'dark theme from the phone');
  ok(/closed unexpectedly/.test(await txt(page, '#view')), 'crash report offered');
  await page.click('[data-act=copycrash]');
  ok(/RuntimeException/.test(await page.evaluate(() => window.__nv.copied)), 'crash report copied');
  await page.click('[data-act=autoask]'); await tick(200);
  ok(/SMS access is off/.test(await txt(page, '#sheet-title')), 'explains a blocked permission');
  await page.screenshot({ path: SHOTS + '/f1-blocked-dark.png' });
  await page.click('[data-sact=open]');
  ok((await page.evaluate(() => window.__nv.calls)).includes('openSettings'), 'opens app settings');
  ok(await page.$('[data-act=autoask]') === null, 'does not nag again on Today');
  for (const t of ['home', 'log', 'month', 'bills', 'money', 'cards', 'salary', 'savings', 'limits', 'settings', 'ask']) { await nav(page, t); await tick(150); if (await overflow(page) !== 0) ok(false, 'overflow on ' + t); }
  await nav(page, 'settings'); await page.screenshot({ path: SHOTS + '/f2-auto-dark.png', fullPage: true });
  ok(await overflow(page) === 0, 'no sideways scroll at 360px');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('G. the same page without the phone bridge (plain browser)');
  s = await open(browser, { native: false }); page = s.page; tick = s.tick;
  ok(await txt(page, '#sheet-title') === 'Welcome to Uruppika' && /Everything is saved on this device only\./.test(await txt(page, '#sheet-body')), 'a first visit is greeted here too', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('[data-act=log]'); await tick(100);
  ok(/₹160 left today/.test(await txt(page, '.hero')), 'manual logging still works', await txt(page, '.hero'));
  await nav(page, 'settings');
  ok(!/Auto-log from SMS/.test(await txt(page, '#view')) && /Erase all data/.test(await txt(page, '#view')) && await txt(page, '#bar-title') === 'Settings', 'settings without the phone: no auto-log, only your data');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('H. version 1.3: categories, limits, cash, balance, money owed, income');
  const { execFileSync } = require('child_process');
  const INBOX13 = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox-13.json'), 'utf8'));
  const INBOX13B = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox-13b.json'), 'utf8'));
  const INBOX13C = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox-13c.json'), 'utf8'));
  const at = (d, hm) => new Date(d + 'T' + hm + ':00+05:30').getTime();
  const old = (id, d, a, n, x) => Object.assign({ id, d, t: at(d, '10:00'), a, c: 'other', n, m: 'card', k: '' }, x || {});
  const data13 = JSON.parse(SAMPLE);
  data13.core.bills.find(b => b.name === 'Rent').day = 5;
  data13.core.bills.find(b => b.name === 'Personal loan').day = 4;
  const tea = (id, d) => old(id, d, 20, 'Sree Tea Stall', { m: 'upi', w: 'Sree Tea Stall', c: 'tea' });
  data13.months['2026-10'] = { items: [old('o1', '2026-10-14', 199, 'Netflix', { s: 'sx1', w: 'Netflix', c: 'fun' }), old('o2', '2026-10-03', 800, 'Shoes'), tea('o3', '2026-10-05'), tea('o4', '2026-10-06')], updatedAt: 1 };
  data13.months['2026-11'] = { items: [old('n1', '2026-11-14', 199, 'Netflix', { s: 'sx2', w: 'Netflix', c: 'fun' }), old('n2', '2026-11-20', 119, 'Spotify India', { s: 'sx3', w: 'Spotify India' }), tea('n3', '2026-11-05'), tea('n4', '2026-11-06'), tea('n5', '2026-11-07')], updatedAt: 1 };
  const inr = n => '₹' + new Intl.NumberFormat('en-IN').format(Math.round(n));
  // 1.35: the switch says what will be read before Android's list opens. These parts are about notifications alone, so bank chats and mail stay off as before.
const nfOn = async (page, tick) => {
  await page.click('input[data-nf]'); await tick(150);
  if (await page.isVisible('#nf-chat')) { await page.uncheck('#nf-chat'); await page.click('[data-sact=yes]'); await tick(150); await page.evaluate(() => window.TP.onResume()); await tick(200); }
};
// 1.39: a new install opens the list of what to connect after the welcome sheet; most parts here are about what comes after it
const pastList = async (page, tick) => { if (await page.isVisible('#lk-done')) { await page.click('#lk-done'); await tick(250); } };
const toastOf = page => txt(page, '#toast');
  const cashRow = page => txt(page, '[data-act=cash] .amt');
  const sub = (page, name) => nav(page, SUBS[name]);
  const dec = async page => (await month(page, '2026-12')).items;
  s = await open(browser, { data: JSON.stringify(data13), mock: { inbox: INBOX13, nlog: [
    { ts: at('2026-12-02', '14:42'), app: 'PhonePe', ok: true, a: 15, note: 'Milma Booth', raw: 'Payment Successful: ₹15 paid to MILMA BOOTH via UPI Lite' },
    { ts: at('2026-12-02', '14:44'), app: 'PhonePe', ok: false, a: 100, note: 'A request, top-up or offer, not a payment', raw: 'Offer: Get up to ₹100 cashback on recharge 9876543210' }] } });
  page = s.page; tick = s.tick;
  c = await core(page);
  ok(c.caps.food === 3500 && c.caps._rest === 5000, 'data saved by an older version keeps what it held', [c.caps, c.auto, c.nf]);
  ok(Object.keys((await month(page, '2026-10')).items).length === 4, 'earlier months are kept');

  // a category of your own, from the quick-add row
  ok((await page.$$eval('#q-chips .chip', e => e.map(x => x.textContent))).slice(-2).join('|') === 'Other|+ New', 'a "+ New" chip ends the categories');
  await page.click('#q-chips [data-act=newcat]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'New category', 'new category sheet');
  await page.fill('#ct-name', '  Petrol '); await page.click('[data-sact=save]'); await tick(150);
  c = await core(page);
  const petrol = c.cats[0] && c.cats[0].id;
  ok(c.cats.length === 1 && c.cats[0].name === 'Petrol' && (await page.$$eval('#q-chips [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Petrol', 'category added and picked', c.cats);
  ok(c.auto.nBal === 1 && c.auto.nWeek === 1 && c.nf.on === 0 && c.caps.food === 3500 && c.v === 3, 'and the first save gives it the newer settings, keeping the monthly limits', [c.caps, c.auto, c.nf]);
  ok((await page.$$eval('#q-chips .chip', e => e.map(x => x.textContent))).slice(-3).join('|') === 'Petrol|Other|+ New', 'it sits before Other');
  await page.fill('#q-amt', '480'); await page.fill('#q-note', 'Full tank'); await page.click('[data-act=log]'); await tick(100);
  ok((await dec(page)).some(i => i.a === 480 && i.c === petrol), 'spend saved under the new category');
  await page.fill('#q-note', 'petrol bunk'); await tick(50);
  ok((await page.$$eval('#q-chips [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Petrol', 'typing its name picks it over the built-in guess');
  await page.fill('#q-note', ''); await tick(50);

  // auto-log: balance, money in, cash
  await page.click('[data-act=autoask]'); await tick(200);
  await page.click('[data-sact=month]'); await tick(300);
  ok(/Logged 2 spends from SMS, ₹660\. 1 payment needs a tap\. A card bill was updated\. 3 amounts that came in were noted as income, ₹2,820\./.test(await toastOf(page)), 'scan summary says what came in was noted as income', await toastOf(page));
  c = await core(page);
  ok(c.accts['1234'] && c.accts['1234'].b === 3920 && c.accts['1234'].b0 === 3900 && c.accts['1234'].e === 1 && c.credits.length === 0 && c.inc.map(x => x.a).join() === '300,2500,20' && c.inc[0].n === 'Arun' && c.inc.every(x => x.k && x.i === '1234' && x.d === '2026-12-02' && !x.s), 'balance read from SMS, and every credit noted as income by itself, the ₹20 one too', [c.accts, c.inc.map(x => [x.a, x.n, x.i])]);
  const callouts = await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(callouts.some(t => /HDFC, ending 1234 has ₹3,920/.test(t) && /₹10,500 is due in the next 5 days: Personal loan, Rent\. It is short by ₹6,580\./.test(t)), 'low balance warning before bills', callouts);
  ok(await page.$('.inbox') === null, 'none of it waits for a tap');
  ok(await cashRow(page) === 'Set' && /Balance worked out up to Wed 2 Dec, pays the bills/.test(await txt(page, '[data-act=acct]')) && /₹3,920/.test(await txt(page, '[data-act=acct] .amt')), 'money section: cash not set, account shown', await txt(page, '[data-act=acct]'));
  await page.screenshot({ path: SHOTS + '/h1-today.png', fullPage: true });
  await page.click('[data-act=sort][data-as=atm]'); await tick(100);
  ok(/Added to your cash in hand/.test(await toastOf(page)) && await cashRow(page) === '₹1,980', 'a withdrawal becomes cash in hand, less the cash already spent', [await toastOf(page), await cashRow(page)]);
  await page.click('[data-act=cash]'); await tick(150);
  ok(await page.inputValue('#ch-amt') === '1980', 'cash sheet starts from the worked-out amount');
  await page.fill('#ch-amt', '1500'); await page.click('[data-sact=save]'); await tick(150);
  ok(await cashRow(page) === '₹1,500', 'cash set by hand');
  await page.click('#q-pay [data-m=cash]'); await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('[data-act=log]'); await tick(100);
  ok(await cashRow(page) === '₹1,460', 'a cash spend takes from it', await cashRow(page));
  await page.click('#q-pay [data-m=upi]'); await tick(50);

  // part of a payment was for someone else
  await nav(page, 'log');
  await page.click('button.row:has-text("Hotel")'); await tick(150);
  ok(await page.isHidden('#e-lend'), 'the owed part is closed to begin with');
  await page.click('[data-sact=lend]'); await tick(50);
  ok(await page.inputValue('#e-la') === '600', 'it starts at the full amount');
  await page.fill('#e-la', '900'); await page.fill('#e-lw', 'Arun'); await page.click('[data-sact=save]'); await tick(50);
  ok(/can’t owe more/.test(await txt(page, '#s-err')), 'more than the amount is refused');
  await page.fill('#e-la', '300'); await page.click('[data-sact=save]'); await tick(150);
  ok(/Arun owes you ₹300/.test(await toastOf(page)), 'lend toast', await toastOf(page));
  let items = await dec(page);
  const hotel = items.find(i => i.n === 'Hotel' && !i.o), lent = items.find(i => i.x === 'lent');
  ok(hotel && hotel.a === 300 && lent && lent.a === 300 && lent.lw === 'Arun' && lent.o === 1 && lent.m === hotel.m, 'the spend is split: your share, and what Arun owes', [hotel, lent]);
  ok(/Arun owes ₹300, not in the daily limit/.test(await txt(page, 'button.row.out:has-text("Arun owes")')), 'the owed part is shown in the log', await txt(page, 'button.row.out:has-text("Arun owes")'));
  await nav(page, 'home');
  ok(/To get back/.test(await txt(page, '[data-act=owed]')) && await txt(page, '[data-act=owed] .amt') === '₹300' && /Arun/.test(await txt(page, '[data-act=owed] .row-meta')), 'to get back, on Today');
  const inChips = await page.$$eval('.inbox li.boxed', e => e.map(li => Array.from(li.querySelectorAll('.chip')).map(x => x.textContent).join('|')));
  ok(inChips.join(' / ') === 'Arun paid back|Keep as income' && await txt(page, '.inbox h2') === 'Money came in' && /From Arun.*₹300/.test(await txt(page, '.inbox li.boxed')), 'once Arun owes ₹300, the ₹300 from Arun asks whether he paid back', inChips);
  await page.click('[data-act=incback]'); await tick(100);
  ok(/Arun is settled/.test(await toastOf(page)) && await page.$('[data-act=owed]') === null && await page.$('.inbox') === null, 'one tap settles it', await toastOf(page));
  ok((await dec(page)).find(i => i.x === 'lent').lg === 300, 'what came back is recorded');
  c = await core(page);
  ok(c.inc.map(x => x.a).join() === '2500,20' && c.inc[0].n === 'Acme Design' && c.inc[0].d === '2026-12-02' && c.credits.length === 0 && c.smsSkip.length > 0, 'and it is taken out of the income, which keeps the rest', c.inc);
  await page.click('[data-act=gobills]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Bills' && (await page.$$('#due li')).length === 3 && /Personal loan/.test(await txt(page, '#due li:first-child')) && /Bazaar Shopping bill/.test(await txt(page, '#due')), 'the warning leads to the bills, with what is due at the top, card bills included', await txt(page, '#due'));

  console.log('I. version 1.3: month view, search, subscriptions, loan plan, card days');
  await nav(page, 'month'); await tick(100);
  let caps = await page.$$eval('#caps li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(caps.length === 2 && /Food₹3,060 left of ₹3,500/.test(caps[0]) && /Everything else₹4,400 left of ₹5,000/.test(caps[1]), 'monthly limits with what is left of each', caps);
  ok(/₹2,520 of other income/.test(await txt(page, '#view')), 'income shown for the month');
  await page.click('[data-act=caps]'); await tick(150);
  ok(await page.inputValue('#cp-food') === '3500' && await page.inputValue('#cp-_rest') === '5000' && (await page.$$('[data-sact=editcat]')).length === 1, 'limits sheet lists every category, with Rename on his own');
  await page.fill('#cp-' + petrol, '400'); await page.click('[data-sact=save]'); await tick(150);
  caps = await page.$$eval('#caps li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(caps.length === 3 && caps.some(t => /Petrol₹80 over ₹400/.test(t)) && caps.some(t => /Everything else₹4,880 left of ₹5,000/.test(t)) && (await page.$$('#caps .fill.over')).length === 1, 'a limit on his own category, shown as over', caps);
  let yr = await page.$$eval('#year li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(yr.length === 3 && /Oct 2026₹1,039/.test(yr[0]) && /Nov 2026₹378/.test(yr[1]) && /Dec 2026/.test(yr[2]), 'month by month', yr);
  await page.screenshot({ path: SHOTS + '/h2-month.png', fullPage: true });
  await page.click('#year li:nth-child(2) button'); await tick(100);
  ok(await txt(page, '.month-nav h1') === 'November 2026', 'tapping a month opens it');
  await nav(page, 'home');
  await page.click('#q-chips [data-cat="' + petrol + '"]'); await page.fill('#q-amt', '10'); await page.click('[data-act=log]'); await tick(100);
  ok(/Logged ₹10\. Petrol is ₹90 over its ₹400 limit for the month\./.test(await toastOf(page)), 'logging past a limit says so', await toastOf(page));

  await nav(page, 'log');
  await page.fill('#lg-q', 'netflix'); await tick(200);
  ok(await txt(page, '#lg-n') === '2 entries, ₹398 in all.' && await page.evaluate(() => document.activeElement && document.activeElement.id) === 'lg-q' && (await page.$$('#view .list button.row')).length === 2, 'search finds entries from earlier months and keeps the cursor', await txt(page, '#lg-n'));
  await page.fill('#lg-q', 'arun'); await tick(200);
  ok(await txt(page, '#lg-n') === '1 entry, ₹300 in all.', 'search by who owes', await txt(page, '#lg-n'));
  await page.fill('#lg-q', 'zzz'); await tick(200);
  ok(/Nothing matches “zzz”/.test(await txt(page, '#lg-n')), 'search with no result');
  await page.fill('#lg-q', ''); await tick(200);
  ok(await page.$('#lg-n') === null && (await page.$$('#view h3.day')).length > 3, 'clearing the search brings the log back');

  await sub(page, 'bills'); await tick(100);
  let subs = await page.$$eval('#subs li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(subs.length === 2 && /NetflixAbout ₹2,388 a yearCharged in 2 of the last months, next around 14 Dec₹199/.test(subs[0]) && /Spotify IndiaAbout ₹1,428 a yearThe name looks like a subscription, next around 20 Dec₹119/.test(subs[1]), 'subscriptions found; the daily tea stall is not one', subs);
  await page.click('[data-act=subbill][data-key=netflix]'); await tick(100);
  c = await core(page);
  const nb = c.bills.find(b => b.name === 'Netflix');
  ok(c.bills.length === 5 && nb && nb.sub === true && nb.every === 1 && nb.amount === 199 && nb.day === 14 && !nb.paid['2026-12'] && (await page.$$('#subs li')).length === 1 && (await page.$$('#mysubs li')).length === 1 && (await page.$$('[data-act=editbill]')).length === 4, 'a subscription found joins your own list, apart from the bills', nb);
  await page.click('[data-act=subhide]'); await tick(100);
  ok(await page.$('#subs') === null && !/Found in your spends/.test(await txt(page, '#view')), 'and one can be dismissed');
  await page.click('[data-act=loanplan]'); await tick(150);
  const fv = (amt, k, ret) => { const g = ret / 1200; return amt * (Math.pow(1 + g, k) - 1) / g; };
  let plan = await txt(page, '#lp-out');
  ok(await page.inputValue('#lp-extra') === '3000' && await page.inputValue('#lp-from') === '10' && /Scooter EMI ends after 9 more payments, which frees ₹3,000 a month/.test(await txt(page, '#lp-why')), 'loan plan starts from the EMI that ends first', await txt(page, '#lp-why'));
  ok(/₹1,80,000 at ₹4,500 a month is cleared in Mar 2030, after 40 payments\./.test(plan) && /Add ₹3,000 to the loan from Oct 2027Cleared in Mar 2029, 12 months sooner\./.test(plan), 'loan plan dates', plan);
  ok(plan.includes('After that ₹7,500 a month is free. Saved until Mar 2030, it comes to about ' + inr(fv(7500, 12, 7)) + '.') && plan.includes('₹3,000 a month from Oct 2027 comes to about ' + inr(fv(3000, 30, 7)) + ' by then.'), 'both routes are worked out to the same date', [plan, inr(fv(7500, 12, 7)), inr(fv(3000, 30, 7))]);
  ok(/No interest rate is entered/.test(plan) && /arithmetic, not advice/.test(plan), 'it says what it assumes');
  await page.fill('#lp-rate', '10'); await tick(100);
  plan = await txt(page, '#lp-out');
  ok(/of interest\./.test(plan) && /less interest/.test(plan) && !/No interest rate is entered/.test(plan), 'with a rate, interest is counted', plan.slice(0, 300));
  await page.screenshot({ path: SHOTS + '/h3-loan.png' });
  await page.fill('#lp-rate', '900'); await tick(100);
  ok(/doesn’t cover the interest/.test(await txt(page, '#lp-out')), 'an impossible rate is caught');
  await page.fill('#lp-rate', '10'); await page.click('[data-sact=save]'); await tick(150);
  ok((await core(page)).bills.find(b => b.name === 'Personal loan').rate === 10, 'the rate is kept on the loan');

  await sub(page, 'cards'); await tick(100);
  let fd = await page.$$eval('#freedays li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(fd.length === 1 && /Bazaar ShoppingSwipe today, pay by Mon 11 Jan, roughly40 days/.test(fd[0]), 'longest time to pay, worked out from the statement SMS', fd);
  await page.click('[data-act=editcard]:has-text("Tiffin Rewards")'); await tick(150);
  await page.fill('#k-stmt', '20'); await page.fill('#k-due', '8'); await page.click('[data-sact=save]'); await tick(150);
  fd = await page.$$eval('#freedays li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(fd.length === 2 && /Bazaar Shopping/.test(fd[0]) && /Tiffin RewardsSwipe today, pay by Fri 8 Jan37 days/.test(fd[1]), 'and from the days typed in', fd);

  console.log('J. version 1.3: payment notifications, weekly backup, undo delete, coach, backup file');
  await sub(page, 'auto'); await tick(100);
  ok(/Read bank and payment notifications\s*Off\./.test(await txt(page, '#view')), 'reading notifications is off to begin with');
  await nfOn(page, tick);
  ok((await page.evaluate(() => window.__nv.calls)).includes('openNotifAccess') && (await core(page)).nf.on === 1 && /On\. Anything that also has a bank SMS is counted once\./.test(await txt(page, '#view')), 'turning it on opens Android’s notification access');
  ok(/(^|\n)nf=1(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the background code is told');
  const notes = [
    { ts: at('2026-12-02', '14:40') + 20000, a: 25, who: 'Sree Tea Stall', app: 'PhonePe', k: 'nA', raw: 'Payment Successful: ₹25 paid to SREE TEA STALL' },
    { ts: at('2026-12-02', '14:42'), a: 15, who: 'Milma Booth', app: 'PhonePe', k: 'nB', raw: 'Payment Successful: ₹15 paid to MILMA BOOTH via UPI Lite' },
    { ts: at('2026-12-02', '14:43'), a: 1500, who: 'Vishnu P', app: 'Google Pay', k: 'nC', raw: 'Vishnu P: You paid ₹1,500.00' }];
  await page.evaluate(([a, b, n]) => { window.__st.inbox = { normal: a.normal.concat(b.normal), debug: a.debug.concat(b.debug) }; window.__st.notifs = n; window.__persist(); }, [INBOX13, INBOX13B, notes]);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok(await toastOf(page) === 'Logged 1 spend from SMS, ₹25. Logged 1 payment from app notifications, ₹15. 1 of them needs a tap.', 'SMS and notifications read together', await toastOf(page));
  items = await dec(page);
  const top = items.find(i => i.n === 'UPI Lite top-up'), tea25 = items.filter(i => i.a === 25), milma = items.filter(i => i.a === 15), big = items.find(i => i.a === 1500);
  ok(top && top.o === 1 && top.x === 'xfer' && top.a === 500, 'a UPI Lite top-up is a transfer, not a spend', top);
  ok(tea25.length === 1 && tea25[0].q === 'nA' && !tea25[0].nt && tea25[0].i === '1234', 'a payment with both an SMS and a notification is counted once', tea25);
  ok(milma.length === 1 && milma[0].nt === 1 && milma[0].s === 'nB' && milma[0].m === 'upi' && milma[0].n === 'Milma Booth' && !milma[0].h, 'a payment with only a notification is logged', milma);
  ok(big && big.h === 1 && big.nt === 1 && /One payment needs a tap/.test(await txt(page, '.sortbox h2')), 'a big one waits for a tap, like an SMS would', big);
  ok((await page.evaluate(() => window.__nv.calls)).some(x => x === 'notifsDone:' + (at('2026-12-02', '14:43'))) && (await page.evaluate(() => window.__st.notifs.length)) === 0, 'the phone is told they were taken in');
  ok(await txt(page, 'button.row:has-text("Milma Booth") .tag') === 'App' && await txt(page, '[data-act=acct] .amt') === '₹3,375', 'marked as from an app; balance follows the newest SMS', await txt(page, '[data-act=acct] .amt'));
  await page.screenshot({ path: SHOTS + '/h4-notif.png', fullPage: true });
  await page.evaluate(([a, b, c]) => { window.__st.inbox = { normal: a.normal.concat(b.normal, c.normal), debug: a.debug.concat(b.debug, c.debug) }; window.__persist(); }, [INBOX13, INBOX13B, INBOX13C]);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  items = await dec(page);
  const m15 = items.filter(i => i.a === 15);
  ok(m15.length === 1 && m15[0].s === 'nB' && !!m15[0].q && m15[0].q !== 'nB' && m15[0].i === '1234' && await txt(page, 'button.row:has-text("Milma Booth") .tag') === 'SMS', 'the bank SMS that arrives later joins the same entry', m15);
  const st = await page.evaluate(() => ({ status: window.__st.status, week: window.__st.files['week.txt'] || '' }));
  ok(/(^|\n)acct=1234(\n|$)/.test(st.status) && /(^|\n)bal=1234\|3360\|\d+(\n|$)/.test(st.status) && /(^|\n)nweek=1(\n|$)/.test(st.status) && /(^|\n)nbal=1(\n|$)/.test(st.status), 'balance and switches reach the background code', st.status.split('\n').filter(l => /^(acct|bal|nweek|nbal|nf)=/.test(l)));
  ok(st.week.split('\n').includes('2026-12-02|15|Milma Booth') && st.week.split('\n').includes('2026-12-01|300|Hotel') && !/Arun|UPI Lite|1500/.test(st.week), 'the week file holds counted spends only', st.week);

  await sub(page, 'auto'); await tick(100);
  await page.click('[data-act=smscheck]'); await tick(200);
  ok(await txt(page, '#k-f [data-f=app]') === 'Apps 2', 'the check screen has the notifications too', await txt(page, '#k-f'));
  await page.click('#k-f [data-f=app]'); await tick(50);
  const klist = await txt(page, '#k-list');
  ok(/Skipped: A request, top-up or offer, not a payment/.test(klist) && /A ₹15 payment to Milma Booth/.test(klist) && await txt(page, '#k-copy') === 'Copy the skipped notifications', 'what each notification was taken as', klist.slice(0, 200));
  await page.click('[data-sact=copy]'); await tick(50);
  const copied13 = await page.evaluate(() => window.__nv.copied);
  ok(/^PhonePe \| A request, top-up or offer, not a payment\nOffer: Get up to ₹100 cashback on recharge XXXXXXXXXX$/.test(copied13), 'copying hides long numbers', copied13);
  await page.click('.sheet-head [data-close]'); await tick(100);

  ok(/Back up every week\s*Saves a backup file by itself/.test(await txt(page, '#view')), 'weekly backup is off to begin with');
  await page.click('input[data-bk]'); await tick(150);
  ok((await page.evaluate(() => window.__nv.calls)).includes('pickBackupFolder') && await toastOf(page) === 'Backup saved.' && /To Documents\/Uruppika\. Last saved Wed 2 Dec\./.test(await txt(page, '#view')) && await page.isChecked('input[data-bk]'), 'choosing a folder turns the weekly backup on', await toastOf(page));
  await page.click('[data-act=bknow]'); await tick(150);
  ok((await page.evaluate(() => window.__nv.calls)).includes('backupNow') && await toastOf(page) === 'Backup saved.', 'back up now');
  await page.click('input[data-bk]'); await tick(150);
  ok((await page.evaluate(() => window.__nv.calls)).includes('backupOff') && /Weekly backup is off/.test(await toastOf(page)) && !(await page.isChecked('input[data-bk]')), 'and off again');
  ok(/Low balance before bills/.test(await txt(page, '#view')) && /The week, on Sunday evening/.test(await txt(page, '#view')) && await page.isChecked('input[data-auto=nWeek]'), 'new notification switches');
  await page.click('input[data-auto=nWeek]'); await tick(100);
  ok((await core(page)).auto.nWeek === 0 && /(^|\n)nweek=0(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the Sunday summary can be switched off');
  await page.click('input[data-auto=nWeek]'); await tick(100);
  await page.screenshot({ path: SHOTS + '/h5-settings.png', fullPage: true });

  // delete and put back
  await nav(page, 'log');
  const before13 = (await dec(page)).length;
  await page.click('button.row:has-text("Milma Booth")'); await tick(150);
  await page.click('[data-sact=del]'); await tick(150);
  c = await core(page);
  ok((await dec(page)).length === before13 - 1 && c.trash.length === 1 && c.smsSkip.includes('nB') && c.smsSkip.includes(m15[0].q) && await txt(page, '[data-act=trash]') === 'Recently deleted (1)', 'a deleted entry goes to Recently deleted', [c.trash.length, c.smsSkip]);
  await tick(6000);
  await page.click('[data-act=trash]'); await tick(150);
  ok(/Milma Booth/.test(await txt(page, '#sheet-body')), 'it is listed');
  await page.click('[data-sact=back]'); await tick(150);
  c = await core(page);
  ok((await dec(page)).length === before13 && c.trash.length === 0 && !c.smsSkip.includes('nB') && await page.isHidden('#sheet') && /Put back on Wed 2 Dec/.test(await toastOf(page)), 'and can be put back later', [c.trash.length, await toastOf(page)]);

  // a category added from inside the spend sheet
  await page.click('[data-act=addpast]'); await tick(150);
  await page.click('#e-chips [data-sact=newcat]'); await tick(50);
  await page.fill('#e-newname', 'Gym'); await page.press('#e-newname', 'Enter'); await tick(100);
  ok(await page.isVisible('#sheet') && (await page.$$eval('#e-chips [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Gym' && await page.isHidden('#e-new'), 'Enter in the new-category box adds it without saving the spend');
  await page.fill('#e-amt', '300'); await page.fill('#e-note', 'Monthly fee'); await page.click('[data-sact=save]'); await tick(150);
  c = await core(page);
  const gym = c.cats.find(x => x.name === 'Gym');
  ok(c.cats.length === 2 && gym && (await dec(page)).some(i => i.a === 300 && i.c === gym.id), 'the spend is saved under it');

  await nav(page, 'home');
  const cashTxt = await cashRow(page);
  await nav(page, 'ask');
  const ask = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.textContent))).pop(); };
  let ans = await ask('how much cash do I have?');
  ok(ans === 'You have ' + cashTxt + ' in cash, going by your withdrawals and the spends logged as Cash.', 'coach: cash in hand', [ans, cashTxt]);
  ans = await ask('who owes me');
  ok(/Nobody owes you anything right now/.test(ans), 'coach: money owed', ans);
  ans = await ask('which card gives the longest time to pay?');
  ok(/^A swipe today waits longest on Bazaar Shopping\.\nBazaar Shopping: 40 days, pay by Mon 11 Jan\.\nTiffin Rewards: 37 days, pay by Fri 8 Jan\.$/.test(ans), 'coach: time to pay', ans);
  ans = await ask('my monthly limits');
  ok(/Petrol: ₹490 of ₹400, over by ₹90\./.test(ans) && /Food: ₹440 of ₹3,500, ₹3,060 left\./.test(ans), 'coach: limits', ans);
  ans = await ask('what is my bank balance');
  ok(/HDFC, ending 1234: ₹3,360, from an SMS on Wed 2 Dec\./.test(ans) && /₹10,500 is due in the next 5 days, so it’s short by ₹7,140\./.test(ans), 'coach: balance', ans);
  ans = await ask('subscriptions');
  ok(ans === 'Netflix: ₹199 a month, ₹2,388 a year.', 'coach: subscriptions', ans);
  ans = await ask('cash 30 samosa');
  ok(/^Logged ₹30 for samosa/.test(ans), 'coach still logs a cash spend', ans);

  // deleting a category moves its spends to Other
  await nav(page, 'month'); await page.click('[data-act=caps]'); await tick(150);
  await page.click('[data-sact=editcat][data-id="' + petrol + '"]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Edit category' && await page.inputValue('#ct-name') === 'Petrol', 'rename sheet');
  await page.click('[data-sact=del]'); await tick(200);
  c = await core(page);
  ok(c.cats.length === 1 && c.cats[0].name === 'Gym' && c.caps[petrol] === undefined && !(await dec(page)).some(i => i.c === petrol) && (await dec(page)).some(i => i.a === 480 && i.c === 'other') && await txt(page, '#sheet-title') === 'Monthly limits', 'deleting a category keeps its spends, under Other', [c.cats, c.caps]);
  await page.click('.sheet-head [data-close]'); await tick(100);

  // the weekly backup file, as the phone builds it, restores in the page
  const hdir = path.join(ROOT, 'build', 'h-files');
  fs.rmSync(hdir, { recursive: true, force: true }); fs.mkdirSync(path.join(hdir, 'data'), { recursive: true });
  const files = await page.evaluate(() => window.__st.files);
  for (const n in files) fs.writeFileSync(path.join(hdir, 'data', n), files[n]);
  const env = Object.assign({}, process.env); delete env.JAVA_TOOL_OPTIONS;
  const made = execFileSync('java', ['-cp', path.join(ROOT, 'build', 'jvm2') + ':' + path.join(ROOT, '..', 'android-tools', 'android-33.jar'), 'app.uruppika.ComposeTool', hdir, '1796205000000'], { env, maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
  let auto = null; try { auto = JSON.parse(made); } catch (e) {}
  const live = await core(page);
  ok(auto && auto.app === 'till-payday' && auto.auto === 1 && Object.keys(auto.months).sort().join() === '2026-10,2026-11,2026-12' && auto.core.cats.length === 1 && auto.months['2026-12'].items.length === (await dec(page)).length && !('week' in auto) && JSON.stringify(auto.core.bills) === JSON.stringify(live.bills), 'the phone builds a complete backup file from the saved data', auto && Object.keys(auto.months));
  await nav(page, 'home');
  await page.fill('#q-amt', '77'); await page.click('[data-act=log]'); await tick(100);
  await page.evaluate(t => { window.__nv.importText = t; }, made);
  await sub(page, 'auto'); await page.click('[data-act=restore]'); await tick(150);
  ok(/Restore this backup/.test(await txt(page, '#sheet-title')) && new RegExp('with ' + (auto.months['2026-12'].items.length + 9) + ' entries, 5 bills and 18 cards').test(await txt(page, '#sheet-body')), 'the page recognises it', await txt(page, '#sheet-body'));
  await page.click('[data-sact=go]'); await tick(200);
  c = await core(page);
  ok(/Backup restored/.test(await toastOf(page)) && !(await dec(page)).some(i => i.a === 77) && c.cats.length === 1 && c.caps.food === 3500 && c.inc.length === 2 && c.accts['1234'].b === 3360 && c.nf.on === 1, 'and restores everything, new data included', [c.cats, c.caps, c.inc.length]);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('K. version 1.3: the widget’s cash button, and a narrow screen');
  s = await open(browser, { data: JSON.stringify(data13), mock: { inbox: INBOX13, action: 'cash' } }); page = s.page; tick = s.tick;
  await tick(400);
  ok((await page.$$eval('#q-pay [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Cash' && await page.evaluate(() => document.activeElement && document.activeElement.id) === 'q-amt', 'opened from the widget: cash is picked and the amount is ready to type');
  await page.evaluate(() => { window.__st.action = 'cash'; window.__persist(); });
  await nav(page, 'month'); await page.click('[data-act=caps]'); await tick(150);
  await page.evaluate(() => window.TP.onAction()); await tick(300);
  ok(await page.isHidden('#sheet') && await page.$('#q-amt') !== null && (await page.$$eval('#q-pay [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Cash', 'tapped again while the app is open on another screen');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: JSON.stringify(data13), width: 320, theme: 'dark', mock: { inbox: INBOX13 } }); page = s.page; tick = s.tick;
  await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=all]'); await tick(300);
  const wide = [];
  wide.push(['today', await overflow(page)]);
  await page.screenshot({ path: SHOTS + '/h6-narrow-dark.png', fullPage: true });
  await page.click('[data-act=cash]'); await tick(150); wide.push(['cash sheet', await overflow(page)]); await page.click('.sheet-head [data-close]');
  await nav(page, 'log'); await page.fill('#lg-q', 'tea'); await tick(100); wide.push(['search', await overflow(page)]);
  await nav(page, 'month'); wide.push(['month', await overflow(page)]);
  await page.click('[data-act=caps]'); await tick(150); wide.push(['limits sheet', await overflow(page)]);
  await page.screenshot({ path: SHOTS + '/h7-limits-narrow.png' });
  await page.click('.sheet-head [data-close]');
  for (const n of ['bills', 'cards', 'auto']) { await sub(page, n); await tick(100); wide.push([n, await overflow(page)]); }
  await sub(page, 'bills'); await page.click('[data-act=loanplan]'); await tick(150); wide.push(['loan plan', await overflow(page)]);
  ok(wide.every(x => x[1] <= 0), 'nothing runs off a 320px screen', wide);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('L. version 1.4: new layout, smart entry, things noticed, forecast');
  const INBOX14 = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox-14.json'), 'utf8'));
  const data14 = JSON.parse(SAMPLE);
  const nfx = (id, d, k) => old(id, d, 199, 'Netflix', { s: k, w: 'Netflix', c: 'fun' });
  data14.months['2026-10'] = { items: [nfx('x1', '2026-10-02', 'sy1')], updatedAt: 1 };
  data14.months['2026-11'] = { items: [nfx('x2', '2026-11-02', 'sy2')].concat([10, 11, 12, 13, 14].map(n => old('x' + n, '2026-11-' + n, 60, 'Stationery', { c: 'shop', m: 'upi' })),
    [old('x29', '2026-11-29', 120, 'Lunch', { c: 'food', m: 'upi' }), old('x30', '2026-11-30', 130, 'Lunch', { c: 'food', m: 'upi' })]), updatedAt: 1 };
  data14.months['2026-12'].items.push({ id: 'g1', d: '2026-12-01', t: at('2026-12-01', '11:00'), a: 89, c: 'other', n: 'Google for Rs.89.00', w: 'Google for Rs.89.00', m: 'bank', k: '', s: 'sg1' });
  s = await open(browser, { data: JSON.stringify(data14), theme: 'dark', mock: { inbox: INBOX14 } }); page = s.page; tick = s.tick;
  ok((await page.$$eval('.tabs a', e => e.map(x => x.textContent.trim()))).join('|') === 'Home|Spends|Bills|Money|Tools' && await txt(page, '#bar-title') === 'Uruppika' && await txt(page, '#top-date') === 'Wed 2 Dec', 'five tabs and a top bar', await page.$$eval('.tabs a', e => e.map(x => x.textContent.trim())));
  ok(await page.evaluate(() => { const b = document.getElementById('bar'), c = getComputedStyle(b); window.scrollTo(0, 600); const r = b.getBoundingClientRect(); window.scrollTo(0, 0); return c.position === 'fixed' && r.top === 0 && c.backgroundColor !== 'rgba(0, 0, 0, 0)'; }), 'the top bar stays put and is solid, so nothing slides under the status bar');
  await nav(page, 'log');
  ok(await page.$('button.row:has-text("Google for Rs")') === null && /^Google/.test(await txt(page, 'button.row:has-text("Google") .row-title')), 'a payee saved with the amount stuck to it is tidied', await txt(page, 'button.row:has-text("Google") .row-title'));
  ok(await page.$('h1') === null && await txt(page, '#bar-title') === 'Spends', 'the screen name is in the bar, not repeated below');
  await nav(page, 'home');
  await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=month]'); await tick(300);
  ok(/Logged 4 spends from SMS, ₹2,049\./.test(await toastOf(page)), 'scan summary', await toastOf(page));

  // where the month is heading
  const all = await page.evaluate(() => { const f = window.__st.files, out = []; for (const n in f) if (/^m-/.test(n)) JSON.parse(f[n]).items.forEach(i => { if (!i.o && !i.h) out.push([i.d, i.a]); }); return out; });
  const dayTot = {}; all.forEach(x => { dayTot[x[0]] = (dayTot[x[0]] || 0) + x[1]; });
  const recentDays = Object.keys(dayTot).filter(d => d >= '2026-11-19'), pace = recentDays.reduce((a, d) => a + dayTot[d], 0) / recentDays.length;
  const decSpent = Object.keys(dayTot).filter(d => d >= '2026-12-01').reduce((a, d) => a + dayTot[d], 0), endAt = decSpent + pace * 29;
  await nav(page, 'month'); await tick(100);
  ok(recentDays.length === 4 && await txt(page, '#forecast') === 'On course for about ' + inr(endAt) + ' by 31 Dec, at ' + inr(pace) + ' a day. That is ' + inr(endAt - 7750) + ' more than your daily limit allows.', 'the month’s forecast', [await txt(page, '#forecast'), inr(endAt), inr(pace)]);
  ok((await page.$$('#weeks li')).length === 1 && /1–6 Dec/.test(await txt(page, '#weeks')), 'weeks that haven’t begun are left out', await txt(page, '#weeks'));
  await nav(page, 'ask'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Ask' && (await page.$$('#sheet [data-sact=ask]')).length === 12, 'Ask opens from the top bar');
  await page.click('[data-sact=ask][data-q="How will this month end?"]'); await tick(100);
  ans = await page.$$eval('.msg.coach', e => e[e.length - 1].textContent);
  ok(ans === 'At ' + inr(pace) + ' a day, December comes to about ' + inr(endAt) + '. ' + inr(decSpent) + ' is spent so far, with 29 days to go. That is ' + inr(endAt - 7750) + ' more than your daily limit allows.', 'the same forecast from a question', ans);
  await page.fill('#c-in', 'which card today?'); await page.press('#c-in', 'Enter'); await tick(100);
  ok(/I need the statement and due days/.test(await page.$$eval('.msg.coach', e => e[e.length - 1].textContent)) && await page.inputValue('#c-in') === '' && (await page.$$('.msg.you')).length === 2, 'Enter sends, and the box clears');

  // things noticed
  await nav(page, 'home'); await tick(100);
  let seen = await page.$$eval('#noticed li', e => e.map(x => x.querySelector('.row-text').textContent));
  ok(seen.length === 3 && seen[0] === '₹450 to Swiggy shows twice within 5 minutes on Wed 2 Dec. If you paid only once, check with your bank.'
    && seen[1] === '₹900 for Decathlon is about 15 times what you usually spend at a time on shopping.' && seen[2] === 'Netflix charged ₹249 on Wed 2 Dec, up from ₹199.', 'a double charge, an unusually big spend and a price rise are pointed out', seen);
  await page.screenshot({ path: SHOTS + '/l1-home-dark.png', fullPage: true });
  await page.click('#noticed [data-act=seenit]'); await tick(100);
  seen = await page.$$eval('#noticed li', e => e.map(x => x.querySelector('.row-text').textContent));
  ok(seen.length === 2 && /Decathlon/.test(seen[0]) && (await core(page)).seen.length === 1, 'OK puts one away for good', seen);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok((await page.$$('#noticed li')).length === 2, 'and it stays away after a restart');

  // one box for a spend in plain words, several at once, or a question
  const before14 = (await dec(page)).length;
  await page.fill('#q-note', 'auto 60'); await tick(50);
  ok(await txt(page, '#q-smart') === 'Reads as ₹60 for auto, Travel, UPI.' && await txt(page, '#q-go') === 'Log spend', 'a spend typed in plain words is read back', await txt(page, '#q-smart'));
  await page.click('#q-pay [data-m=cash]'); await tick(50);
  ok(await txt(page, '#q-smart') === 'Reads as ₹60 for auto, Travel, Cash.', 'it follows the payment mode picked below', await txt(page, '#q-smart'));
  await page.press('#q-note', 'Enter'); await tick(100);
  items = await dec(page);
  ok(items.length === before14 + 1 && items.some(i => i.a === 60 && i.n === 'Auto' && i.c === 'travel' && i.m === 'cash') && /Logged ₹60 for auto\./.test(await toastOf(page)) && await page.inputValue('#q-note') === '' && await page.isHidden('#q-smart'), 'and logged with one tap', await toastOf(page));
  await page.fill('#q-note', 'chai 20 upi and samosa 15'); await tick(50);
  ok(await txt(page, '#q-smart') === 'Reads as 2 spends: chai ₹20, samosa ₹15.', 'two spends in one line', await txt(page, '#q-smart'));
  await page.click('[data-act=log]'); await tick(100);
  items = await dec(page);
  ok(items.length === before14 + 3 && items.some(i => i.a === 20 && i.c === 'tea' && i.m === 'upi') && items.some(i => i.a === 15 && i.c === 'tea') && /Logged 2 spends, ₹35\./.test(await toastOf(page)), 'both are logged', await toastOf(page));
  await page.click('#toast button'); await tick(100);
  ok((await dec(page)).length === before14 + 1, 'Undo takes both back');
  await page.fill('#q-note', 'how much is left today?'); await tick(50);
  ok(await txt(page, '#q-go') === 'Ask' && /reads as a question/.test(await txt(page, '#q-smart')), 'a question turns the button into Ask', await txt(page, '#q-smart'));
  await page.click('[data-act=log]'); await tick(150);
  ok(await page.isVisible('#sheet') && await txt(page, '#sheet-title') === 'Ask' && /(left|over) today/.test(await page.$$eval('.msg.coach', e => e[e.length - 1].textContent)) && (await dec(page)).length === before14 + 1, 'and answers it without logging anything', await page.$$eval('.msg.coach', e => e[e.length - 1].textContent));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.fill('#q-amt', '50'); await page.fill('#q-note', 'lunch for 2'); await tick(50);
  ok(await page.isHidden('#q-smart') && await txt(page, '#q-go') === 'Log spend', 'with an amount typed, the note is only a note');
  await page.click('[data-act=log]'); await tick(100);
  ok((await dec(page)).some(i => i.a === 50 && i.n === 'Lunch for 2' && i.c === 'food'), 'and logs as before');

  // a category picked by hand is remembered for those words
  await page.click('#q-pay [data-m=upi]');
  await page.fill('#q-amt', '80'); await page.fill('#q-note', 'Aryaas parcel'); await tick(50);
  ok((await page.$$('#q-chips [aria-pressed=true]')).length === 0, 'no guess for a word it has never seen');
  await page.click('#q-chips [data-cat=food]'); await page.click('[data-act=log]'); await tick(100);
  c = await core(page);
  ok(c.kw.aryaas === 'food' && c.kw.parcel === 'food', 'the words of a corrected note are learned', c.kw);
  await page.fill('#q-note', 'aryaas dinner 140'); await tick(50);
  ok(await txt(page, '#q-smart') === 'Reads as ₹140 for aryaas dinner, Food, UPI.' && (await page.$$eval('#q-chips [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'Food', 'next time the category is guessed', await txt(page, '#q-smart'));
  await page.fill('#q-note', ''); await tick(50);

  // one tap for what gets logged again and again
  ok((await page.$$eval('#q-again .chip', e => e.map(x => x.textContent))).join('|') === 'Stationery ₹60|Bus Ticket ₹10', 'spends typed more than once are offered as one tap, the most frequent first', await page.$$eval('#q-again .chip', e => e.map(x => x.textContent)));
  const busBefore = (await dec(page)).filter(i => i.n === 'Bus Ticket').length;
  await page.click('#q-again .chip:has-text("Bus Ticket")'); await tick(100);
  items = (await dec(page)).filter(i => i.n === 'Bus Ticket');
  ok(items.length === busBefore + 1 && items.every(i => i.a === 10 && i.m === 'cash' && i.c === 'travel') && /Logged ₹10 for Bus Ticket\./.test(await toastOf(page)), 'tapping it logs the spend', await toastOf(page));

  // cards folded, settings behind the gear
  await page.click('a[data-tab=cards]'); await page.click('[data-act=mseg][data-mseg=cards]'); await tick(100);
  ok((await page.$$('#credit li')).length === 2 && await txt(page, '[data-act=cardsall]') === 'Show all 12 credit cards', 'only cards with something on them are listed first', await txt(page, '#credit'));
  await page.click('[data-act=cardsall]'); await tick(100);
  ok((await page.$$('#credit li')).length === 12 && await txt(page, '[data-act=cardsall]') === 'Show fewer', 'the rest unfold');
  await page.screenshot({ path: SHOTS + '/l2-cards-dark.png', fullPage: true });
  await nav(page, 'salary'); await tick(100);
  ok(/Payday in 5 days/.test(await txt(page, '#payday-head')) && (await page.$$eval('[data-act=pseg]', e => e.map(x => x.textContent))).join() === 'Salary,Savings,Limits' && await txt(page, '#bar-title') === 'Plan' && await page.isVisible('#bar-back') && await page.$('[data-act=erase]') === null, 'the plan pages hold the salary, the savings and the limits, with an arrow back to Tools', await txt(page, '#payday-head'));
  await page.screenshot({ path: SHOTS + '/l3-plan-dark.png', fullPage: true });
  await page.click('[data-nav=settings]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Settings' && await page.isVisible('#bar-back') && await page.isHidden('#bar-set') && await page.$('.tabs a[aria-current]') === null && await page.$('[data-act=setsec][data-sec=data]') !== null, 'Settings opens from the gear on the list of its parts');
  await page.click('#set-all'); await tick(100);
  ok(await page.$('[data-act=erase]') !== null, 'with Erase all data inside');
  ok(await page.evaluate(() => { const i = document.querySelector('input[data-auto=nDue]'), c = getComputedStyle(i); return c.appearance === 'none' && c.width === '46px' && c.borderRadius === '14px'; }), 'the switches are switches');
  await page.screenshot({ path: SHOTS + '/l4-settings-dark.png', fullPage: true });
  await page.click('[data-nav=back]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Settings' && await page.isVisible('#set-list'), 'back from a page of Settings is its list');
  await page.click('[data-nav=back]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Plan' && (await page.$$eval('.tabs a[aria-current]', e => e.map(x => x.textContent.trim()))).join() === 'Tools', 'and back again returns to where it was opened from');
  await page.click('[data-nav=back]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isHidden('#bar-back') && await page.isVisible('#tl-q'), 'the arrow on a plan page goes up to Tools');
  await page.evaluate(() => { location.hash = 'payday'; }); await tick(100);
  ok(await txt(page, '#bar-title') === 'Uruppika' && await page.$('.hero-num') !== null, 'an address from the old layout lands on Home');
  const kb = on => page.waitForFunction(v => document.body.classList.contains('kb') === v, on, { timeout: 5000 }).then(() => true, () => false);
  await page.setViewportSize({ width: 390, height: 480 });
  ok(await kb(true) && await page.isHidden('.tabs'), 'with the keyboard up (a much shorter screen) the tab bar steps aside');
  await page.setViewportSize({ width: 390, height: 844 });
  ok(await kb(false) && await page.isVisible('.tabs'), 'and comes back when the keyboard goes');
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300);
  ok(await page.isVisible('.tabs'), 'turning the phone sideways is not mistaken for the keyboard');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('M. version 1.5: payments to a person, subscriptions added by hand');
  const load = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'build', f + '.json'), 'utf8'));
  const INBOX15 = load('inbox-15'), INBOX15B = load('inbox-15b'), INBOX15C = load('inbox-15c');
  const feed = (...boxes) => page.evaluate(bs => { window.__st.inbox = { normal: [].concat(...bs.map(b => b.normal)), debug: [].concat(...bs.map(b => b.debug)) }; window.__persist(); }, boxes);
  const resume = async () => { await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300); };
  const rowOf = text => page.$$eval('button.row[data-act=edit]', (els, text) => {
    const r = els.find(e => e.textContent.includes(text)); if (!r) return null;
    const t = r.querySelector('.row-title').cloneNode(true); t.querySelectorAll('.tag').forEach(x => x.remove());
    const m = r.querySelector('.row-meta'); return [t.textContent, m ? m.textContent : '', r.querySelector('.amt').textContent].join(' / ');
  }, text);
  const mySubs = () => page.$$eval('#mysubs li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const data15 = JSON.parse(SAMPLE);
  data15.core.cats = [{ id: 'u1', name: 'Subscription' }];
  data15.months['2026-12'].items.push({ id: 'g1', d: '2026-12-01', t: at('2026-12-01', '11:00'), a: 89, c: 'u1', n: 'YouTube Premium', w: 'Google', m: 'bank', k: '', s: 'sg1' });
  s = await open(browser, { data: JSON.stringify(data15), mock: { inbox: INBOX15 } }); page = s.page; tick = s.tick;
  await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=month]'); await tick(300);

  // a payment to a person
  await nav(page, 'log'); await tick(100);
  ok(await rowOf('₹12') === 'Rahul K S / Other, UPI / ₹12', 'a payment to a person first arrives looking like a shop', await rowOf('₹12'));
  await page.click('button.row[data-act=edit]:has-text("Rahul K S")'); await tick(150);
  ok(await page.isHidden('#e-pers') && await page.inputValue('#e-note') === 'Rahul K S', 'its sheet opens as before, with a line to mark it');
  await page.click('[data-sact=pers]'); await tick(50);
  ok(await page.isVisible('#e-pers') && await page.inputValue('#e-pp') === 'Rahul K S' && await page.inputValue('#e-note') === '', 'marking it fills in who was paid and clears the note for what it was for', [await page.inputValue('#e-pp'), await page.inputValue('#e-note')]);
  await page.fill('#e-pp', ''); await page.click('[data-sact=save]'); await tick(50);
  ok(/Say who you paid/.test(await txt(page, '#s-err')), 'the name is needed');
  await page.fill('#e-pp', 'Rahul K S'); await page.fill('#e-note', 'Soda'); await tick(50);
  ok(await page.$eval('#e-chips .chip[aria-pressed=true]', e => e.dataset.cat) === 'tea', 'the category follows what it was for');
  await page.screenshot({ path: SHOTS + '/m1-person-sheet.png' });
  await page.click('[data-sact=save]'); await tick(150);
  ok(await toastOf(page) === 'Marked as paid to Rahul K S. Later payments to them will ask what they were for.', 'saved, saying what happens next time', await toastOf(page));
  ok(await rowOf('₹12') === 'Soda / Tea and snacks, to Rahul K S, UPI / ₹12', 'the row says what it was for and who was paid', await rowOf('₹12'));
  items = await dec(page); c = await core(page);
  const soda = items.find(i => i.a === 12), pk = Object.keys(c.learn).find(k => c.learn[k].x === 'person');
  ok(soda.pp === 'Rahul K S' && soda.n === 'Soda' && soda.c === 'tea' && !soda.o && !soda.h, 'it stays a spend in the daily limit', soda);
  ok(pk === 'rahulks' && c.learn[pk].p === 'Rahul K S' && !c.learn[pk].c && !c.learn[pk].n, 'the payee is remembered as a person, not as a soda shop', c.learn[pk]);
  ok(!/k(out|spend)=[^\n]*rahulks/.test(await page.evaluate(() => window.__st.status)), 'the background code is not told the person is a shop or a transfer');

  // subscriptions: your own list
  await nav(page, 'bills'); await tick(100);
  ok(await page.$('#mysubs') === null && /SubscriptionsNone added yet\. Add yours, or pick from what was found in your spends below\./.test((await txt(page, '#view')).replace(/\s+/g, ' ')), 'the Bills tab has a list of your own subscriptions, empty to begin with', (await txt(page, '#view')).slice(-400));
  subs = await page.$$eval('#subs li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(subs.length === 1 && /^YouTube PremiumAbout ₹1,068 a yearYou filed it under Subscription, next around 1 Jan₹89/.test(subs[0]), 'a spend filed under your own Subscription category is found, by the name you gave it', subs);
  await page.click('[data-act=addsub]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Add a subscription' && await page.isHidden('#u-monbox') && await page.isVisible('#u-paidbox'), 'Add a subscription opens its own sheet');
  await page.click('[data-sact=save]'); await tick(50);
  ok(/Give it a name/.test(await txt(page, '#s-err')), 'a name is needed');
  await page.fill('#u-name', 'iCloud'); await page.click('[data-sact=save]'); await tick(50);
  ok(/Enter the amount/.test(await txt(page, '#s-err')), 'and an amount');
  await page.fill('#u-amt', '75'); await page.click('#u-day-g [data-day="5"]'); await tick(50);
  ok(!(await page.isChecked('#u-paid')), 'a day still to come is not ticked as charged');
  await page.click('#u-day-g [data-day="1"]'); await tick(50);
  ok(await page.isChecked('#u-paid'), 'a day already gone is');
  await page.click('#u-day-g [data-day="5"]'); await tick(50);
  await page.click('[data-sact=save]'); await tick(150);
  ok(await toastOf(page) === 'Added iCloud to your subscriptions.', 'added by hand', await toastOf(page));
  let mine = await mySubs();
  ok(mine.length === 1 && mine[0] === 'iCloudEvery month, ₹900 a yearDue in 3 days, 5 Dec₹75Mark paid', 'it is listed with what it costs a year and when it is due', mine);
  await page.click('[data-act=addsub]'); await tick(150);
  await page.fill('#u-name', 'Domain name'); await page.fill('#u-amt', '999'); await page.click('#u-every [data-v="12"]'); await tick(50);
  ok(await page.isVisible('#u-monbox') && await page.$eval('#u-mon [aria-pressed=true]', e => e.textContent) === 'Dec' && (await page.$$('#u-mon .chip')).length === 12, 'once a year asks for the month, starting from this one');
  await page.click('#u-mon [data-v="2"]'); await page.click('#u-day-g [data-day="14"]'); await tick(50);
  ok(await page.isHidden('#u-paidbox'), 'in another month there is nothing to tick as charged');
  await page.screenshot({ path: SHOTS + '/m2-sub-sheet.png' });
  await page.click('[data-sact=save]'); await tick(150);
  mine = await mySubs();
  ok(mine.length === 2 && mine.includes('Domain nameOnce a yearNext on 14 Mar 2027₹999'), 'a yearly one shows when it comes next, with nothing to pay now', mine);
  ok(/^₹16,575 this month: ₹9,000 in bills, ₹7,500 in EMIs and ₹75 in subscriptions\./.test(await txt(page, '.lede')) && await txt(page, '#mysubs + .hint') === '₹1,899 a year in all.', 'this month counts the monthly one only; the year counts both', [await txt(page, '.lede'), await txt(page, '#mysubs + .hint')]);
  let st15 = await page.evaluate(() => window.__st.status);
  ok(/(^|\n)due=2026-12-05\|75\|iCloud(\n|$)/.test(st15) && /(^|\n)due=2027-03-14\|999\|Domain name(\n|$)/.test(st15), 'both are passed on for reminders, the yearly one with its full amount', st15.split('\n').filter(x => /^due=/.test(x)));
  await page.click('[data-act=addsub]'); await tick(150);
  await page.fill('#u-name', 'Antivirus'); await page.fill('#u-amt', '600'); await page.click('#u-every [data-v="12"]'); await page.click('#u-day-g [data-day="20"]'); await tick(50);
  ok(await page.isVisible('#u-paidbox') && !(await page.isChecked('#u-paid')), 'a yearly one charged this month can be ticked');
  await page.click('[data-sact=save]'); await tick(150);
  mine = await mySubs();
  ok(mine.includes('AntivirusOnce a yearDue in 18 days, 20 Dec₹600Mark paid') && /₹17,175 this month: .* and ₹675 in subscriptions\./.test(await txt(page, '.lede')), 'in its month it is due like any bill', [mine, await txt(page, '.lede')]);
  await page.click('#mysubs li:has-text("Antivirus") [data-act=paybill]'); await tick(100);
  mine = await mySubs();
  ok(mine.includes('AntivirusOnce a yearPaid. Next on 20 Dec 2027₹600'), 'once paid, the next one is a year away', mine);
  await page.click('#mysubs [data-act=editsub]:has-text("Antivirus")'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Edit subscription' && await page.inputValue('#u-amt') === '600' && await page.$eval('#u-every [aria-pressed=true]', e => e.dataset.v) === '12' && await page.isChecked('#u-paid'), 'tapping one opens it for editing');
  await page.fill('#u-amt', '650'); await page.click('[data-sact=save]'); await tick(150);
  ok((await mySubs()).includes('AntivirusOnce a yearPaid. Next on 20 Dec 2027₹650') && await toastOf(page) === 'Saved changes.', 'a change is saved');
  await page.click('#mysubs [data-act=editsub]:has-text("Antivirus")'); await tick(150); await page.click('[data-sact=del]'); await tick(150);
  ok((await mySubs()).length === 2 && await toastOf(page) === 'Deleted Antivirus.', 'and it can be deleted');
  await page.click('[data-act=subbill]'); await tick(100);
  c = await core(page);
  const yt = c.bills.find(b => b.name === 'YouTube Premium');
  ok(yt && yt.sub === true && yt.amount === 89 && yt.day === 1 && yt.paid['2026-12'] === 1 && await page.$('#subs') === null && await toastOf(page) === 'YouTube Premium added to your subscriptions, charged on day 1 of the month.', 'the one found in the spends joins the list, already charged this month', [yt, await toastOf(page)]);
  ok((await page.$$eval('[data-act=editbill] .row-title', e => e.map(x => x.textContent))).sort().join('|') === 'Money sent home|Personal loan|Rent|Scooter EMI', 'bills and EMIs keep their own lists');
  await page.screenshot({ path: SHOTS + '/m3-bills.png', fullPage: true });

  // later the same day: the same person again, a large payment to them, and the charge of the subscription added by hand
  await feed(INBOX15, INBOX15B); await nav(page, 'home'); await resume();
  ok(await toastOf(page) === 'Logged 1 spend from SMS, ₹40. 2 payments need a tap.', 'new messages read', await toastOf(page));
  items = await dec(page);
  const p40 = items.find(i => i.a === 40), p3111 = items.find(i => i.a === 3111), p75 = items.find(i => i.a === 75);
  ok(p40 && p40.pp === 'Rahul K S' && !p40.n && p40.c === 'other' && !p40.h && !p40.o, 'the next payment to the same person is kept as theirs, with no guess at what it was for', p40);
  const held15 = await page.$$eval('.held', els => els.map(e => e.querySelector('.row-title').textContent + ' ' + e.querySelector('.amt').textContent + ': ' + Array.from(e.querySelectorAll('.chip')).map(c => c.textContent).join(' | ')));
  ok(held15.length === 2 && held15.some(x => /^To Rahul K S ₹3,111: .*Rahul K S owes me/.test(x)) && held15.some(x => /^Appleservices ₹75: .*iCloud/.test(x)), 'a large one and one at a subscription’s price wait for a tap, each with the fitting choice', held15);
  await page.screenshot({ path: SHOTS + '/m4-home-held.png', fullPage: true });
  await page.click('.held:has-text("₹75") .chip:has-text("iCloud")'); await tick(100);
  c = await core(page); items = await dec(page);
  const ic = c.bills.find(b => b.name === 'iCloud');
  ok(ic.paid['2026-12'] === 1 && items.find(i => i.a === 75).x === 'bill' && items.find(i => i.a === 75).b === ic.id && c.learn.appleservices && c.learn.appleservices.x === 'bill', 'one tap marks the subscription paid and remembers the payee', [ic.paid, c.learn.appleservices]);
  await page.click('.held:has-text("₹3,111") .chip:has-text("Rahul K S owes me")'); await tick(100);
  items = await dec(page); c = await core(page);
  const lent15 = items.find(i => i.a === 3111);
  ok(lent15.o === 1 && lent15.x === 'lent' && lent15.lw === 'Rahul K S' && !lent15.pp && !lent15.h && /^Rahul K S owes you ₹3,111\./.test(await toastOf(page)) && c.learn.rahulks.x === 'person', 'money they owe back goes under To get back, and they stay a person', [lent15, await toastOf(page)]);
  await nav(page, 'log'); await tick(100);
  ok(await rowOf('₹40') === 'To Rahul K S / Tap to say what it was for, UPI / ₹40' && await rowOf('₹3,111') === 'To Rahul K S / Rahul K S owes ₹3,111, not in the daily limit, UPI / ₹3,111', 'both rows carry the name', [await rowOf('₹40'), await rowOf('₹3,111')]);
  await page.screenshot({ path: SHOTS + '/m5-log.png', fullPage: true });
  await page.click('button.row[data-act=edit]:has-text("₹40")'); await tick(150);
  ok(await page.isVisible('#e-pers') && await page.inputValue('#e-pp') === 'Rahul K S' && await page.inputValue('#e-note') === '', 'its sheet opens with the person filled in and the note waiting');
  ok(await page.evaluate(() => document.activeElement.id) === 'e-note', 'ready to type what it was for');
  await page.fill('#e-note', 'Bus ticket'); await tick(50); await page.click('[data-sact=save]'); await tick(150);
  ok(await rowOf('₹40') === 'Bus ticket / Travel, to Rahul K S, UPI / ₹40' && await toastOf(page) === 'Saved changes.', 'saying what it was for takes one field', [await rowOf('₹40'), await toastOf(page)]);
  await feed(INBOX15, INBOX15B, INBOX15C); await nav(page, 'home'); await resume();
  items = await dec(page);
  const p349 = items.find(i => i.a === 349);
  ok(p349 && p349.n === 'Appleservices' && !p349.o && !p349.h && !p349.b, 'the same payee at another price is an ordinary spend, not the subscription again', p349);

  // the same person through a payment app's notification
  await nav(page, 'settings'); await tick(100); await nfOn(page, tick);
  await page.evaluate(n => { window.__st.notifs = n; window.__persist(); }, [{ ts: at('2026-12-02', '14:55'), a: 25, who: 'Rahul K S', app: 'Google Pay', k: 'nT', raw: 'Rahul K S: You paid ₹25.00' }]);
  await nav(page, 'home'); await resume();
  items = await dec(page);
  const p25 = items.find(i => i.a === 25);
  ok(p25 && p25.nt === 1 && p25.pp === 'Rahul K S' && !p25.n && !p25.h, 'a notification for the same person is kept the same way', p25);

  // asking, searching, exporting, and a restart
  await nav(page, 'ask'); await tick(150);
  ans = await ask('how much did I pay rahul?');
  ok(ans === 'You paid Rahul K S ₹77 this month in 3 payments.\nSoda: ₹12 on Wed 2 Dec.\nBus ticket: ₹40 on Wed 2 Dec.\nNot said what for: ₹25 on Wed 2 Dec.', 'coach: what went to a person', ans);
  ans = await ask('subscriptions');
  ok(ans === 'iCloud: ₹75 a month, ₹900 a year.\nDomain name: ₹999 a year.\nYouTube Premium: ₹89 a month, ₹1,068 a year.\nTogether ₹2,967 a year.', 'coach: your subscriptions', ans);
  await nav(page, 'log'); await tick(100);
  await page.fill('#lg-q', 'rahul'); await tick(400);
  ok(await txt(page, '#lg-n') === '4 entries, ₹3,188 in all.', 'search finds a person’s payments, whatever they were for', await txt(page, '#lg-n'));
  await page.fill('#lg-q', ''); await tick(400);
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=csv]'); await tick(50);
  const csv15 = (await page.evaluate(() => window.__nv.exported)).t;
  ok(/,From SMS,Paid to,Sub-category\r\n/.test(csv15) && /2026-12-02,10:15,12,Soda,Tea and snacks,UPI,yes,Spend,yes,Rahul K S,\r\n/.test(csv15) && /2026-12-01,11:00,89,YouTube Premium,Subscription,Bank transfer,yes,Spend,yes,,\r\n/.test(csv15), 'the spreadsheet has a Paid to column', csv15.split('\r\n').filter(x => /Rahul|YouTube/.test(x)));
  await nav(page, 'home'); await tick(100);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  await nav(page, 'bills'); await tick(100);
  mine = await mySubs();
  ok(mine.length === 3 && mine.includes('Domain nameOnce a yearNext on 14 Mar 2027₹999') && mine.includes('iCloudEvery month, ₹900 a yearPaid. Next on 5 Jan₹75'), 'subscriptions are still there after a restart', mine);
  await nav(page, 'log'); await tick(100);
  ok(await rowOf('₹12') === 'Soda / Tea and snacks, to Rahul K S, UPI / ₹12' && await rowOf('₹25') === 'To Rahul K S / Tap to say what it was for, UPI / ₹25', 'and so are the people', [await rowOf('₹12'), await rowOf('₹25')]);
  await page.setViewportSize({ width: 320, height: 640 }); await tick(100);
  await nav(page, 'bills'); await tick(100);
  const of1 = await overflow(page);
  await page.click('[data-act=addsub]'); await tick(150); await page.click('#u-every [data-v="12"]'); await tick(50);
  ok(of1 <= 0 && await overflow(page) <= 0 && await sheetOver(page) <= 0.5, 'the new screens fit a narrow phone', [of1, await overflow(page)]);
  await page.screenshot({ path: SHOTS + '/m6-sub-sheet-narrow.png' });
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('N. version 1.6: a new install starts empty, with a welcome');
  s = await open(browser, { data: '', mock: { inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  ok(await txt(page, '#sheet-title') === 'Welcome to Uruppika' && /Nothing leaves this phone: the app has no internet access\./.test(await txt(page, '#sheet-body')), 'a new install opens with a welcome', await txt(page, '#sheet-title'));
  ok(await txt(page, '#sheet-body .sig') === 'Made by Sanjay Mohan' && await page.isVisible('#sheet-body .sig'), 'the welcome is signed', await txt(page, '#sheet-body .sig'));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/r1-welcome-signed.png' });
  c = await core(page);
  ok(c.cards.length === 0 && c.bills.length === 0 && c.goals.length === 0 && c.rules.length === 0 && c.salary === 0 && Object.keys(c.caps).length === 0 && Object.keys(c.cycles).length === 0 && !(await page.evaluate(() => Object.keys(window.__st.files))).some(n => /^m-/.test(n)), 'nothing is filled in beforehand: no cards, bills, goals, limits or spends', [c.cards.length, c.bills.length, c.goals.length, c.rules.length, c.salary, c.caps, c.cycles, await page.evaluate(() => Object.keys(window.__st.files))]);
  ok(await page.inputValue('#w-daily') === '200' && await page.inputValue('#w-pay') === '', 'it asks for a daily limit and the payday');
  await page.screenshot({ path: SHOTS + '/n1-welcome.png' });
  await page.fill('#w-daily', '0'); await page.click('[data-sact=save]'); await tick(50);
  ok(/Enter a daily limit above zero/.test(await txt(page, '#s-err')), 'a limit of zero is refused');
  await page.fill('#w-daily', '300'); await page.fill('#w-pay', '40'); await page.click('[data-sact=save]'); await tick(50);
  ok(/Payday must be a day between 1 and 31/.test(await txt(page, '#s-err')), 'so is a day that does not exist');
  await page.fill('#w-pay', '5'); await tick(50);
  ok(await txt(page, '#s-err') === '', 'the message clears while typing');
  await page.click('[data-sact=save]'); await tick(150);
  c = await core(page);
  ok(c.daily === 300 && c.payday === 5 && await txt(page, '#sheet-title') === 'Is everything connected?' && await txt(page, '#lk-first') === 'Turn these on and Uruppika logs your spends by itself. You can leave any of them for later and log by hand.',
    'Start saves both, and since 1.39 the list of what to connect comes next', [c.daily, c.payday, await txt(page, '#sheet-title')]);
  await page.click('#lk-done'); await tick(250);
  ok(await toastOf(page) === 'You’re set: ₹300 a day. Log your first spend here.' && /₹300 left today/.test(await txt(page, '.hero')), 'leaving the list lands on Home', await toastOf(page));
  const home16 = await txt(page, '#view');
  ok(/Is everything connected\?/.test(home16) && !/Log spends automatically/.test(home16) && /Give your salary a plan/.test(home16) && /Payday.*Sat 5 Dec/.test(home16), 'Home then keeps a card for what is not connected, and offers the salary plan', home16.slice(0, 300));
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('[data-act=log]'); await tick(100);
  ok(/₹260 left today/.test(await txt(page, '.hero')), 'a first spend can be logged straight away', await txt(page, '.hero'));
  for (const t of ['bills', 'money', 'cards', 'salary', 'savings', 'limits']) { await nav(page, t); await tick(100); }
  await nav(page, 'cards'); await tick(100);
  await page.click('[data-act=addcard]'); await tick(150);
  await page.fill('#k-name', 'Tiffin Rewards'); await page.click('[data-sact=save]'); await tick(150);
  await nav(page, 'home'); await tick(100);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  c = await core(page);
  ok(await page.isHidden('#sheet') && c.daily === 300 && c.cards.length === 1 && c.rules.length === 0, 'the welcome shows only once, and adding a card writes in no notes of its own', [c.cards.length, c.rules.length]);
  await page.fill('#q-note', 'swiggy dinner'); await tick(50);
  ok(!/Best card/.test(await txt(page, '#q-hint')), 'best-card hints come only from notes you add yourself', await txt(page, '#q-hint'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: '', theme: 'dark', width: 320, mock: { inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  ok(await overflow(page) <= 0 && await sheetOver(page) <= 0.5, 'the welcome fits a narrow phone');
  await page.screenshot({ path: SHOTS + '/n2-welcome-dark-narrow.png' });
  await page.click('.sheet-head [data-close]'); await tick(100);
  c = await core(page);
  ok(c.daily === 200 && /₹200 left today/.test(await txt(page, '.hero')), 'closing it keeps the starting limit', await txt(page, '.hero'));
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.isHidden('#sheet'), 'and it does not come back');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('O. versions 1.7 and 1.8: Plan shows one thing at a time, and the split reads as one sum');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await page.click('a[data-tab=plan]'); await tick(100);
  ok((await page.$$eval('#tools-yours [data-act=pseg]', e => e.map(x => x.dataset.pseg + ':' + x.querySelector('.row-title').textContent))).join() === 'salary:Salary plan,savings:Savings goals,limits:Monthly limits', 'Tools opens on its list, with the three plan pages as its first rows');
  await page.click('#tools-yours [data-pseg=salary]'); await tick(100);
  const segs = () => page.$$eval('.segnav [data-act=pseg]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')).join());
  ok(await segs() === 'Salary:true,Savings:false,Limits:false', 'the salary plan opens, with Savings and Limits one tap away', await segs());
  let pv = await txt(page, '#view');
  ok(/Payday in 5 days/.test(await txt(page, '#payday-head')) && /Next payday Mon 7 Dec\./.test(pv) && /Money in, December/.test(pv) && await page.$('#pl-saved') === null && await page.$('#plancaps') === null && await page.$('.goal') === null && await page.$('.splitbar') === null, 'the Salary view holds the salary and nothing else', pv);
  ok(await txt(page, '#pl-left') === 'Left to spend until payday₹1,040of ₹1,200 daily money, for 5 days' && await page.$eval('#pl-left .fill', e => e.style.width) === '13.3%', 'it leads with what is left until payday', [await txt(page, '#pl-left'), await page.$eval('#pl-left .fill', e => e.style.width)]);
  let sh = await page.$$eval('#pl-shares li', e => e.map(x => x.textContent.replace(/\s+/g, ' ') + '|' + x.querySelector('.fill').style.width));
  ok(sh.join(';') === 'Bills and EMIs₹0|0%;Savings₹16,800|93.3%;Daily money₹250 a day₹1,200|6.7%' && /Where this salary went₹18,000, split on Tue 1 Dec\./.test(pv), 'then where the salary went, a bar for each share', sh);
  await page.screenshot({ path: SHOTS + '/o1-plan-salary.png', fullPage: true });
  await page.click('[data-act=split]'); await tick(300);
  // the split sheet reads as one sum
  const hint = id => txt(page, '#' + id);
  ok(await txt(page, '#sheet-title') === 'Change the split' && await page.isHidden('#s-day-w') && await page.$('#sheet .splitbar') === null && await page.evaluate(() => document.activeElement.tagName) !== 'INPUT', 'Change the split opens the split, with the payday tucked away and no keyboard up', await txt(page, '#sheet-title'));
  ok((await page.$$eval('#sheet-body label', e => e.filter(x => x.offsetParent).map(x => x.textContent))).join('|') === 'Money you had on Tue 1 Dec|Minus bills and EMIs|Minus savings|Daily limit' && await hint('s-sal-h') === 'To last 6 days, until payday on Mon 7 Dec. Change payday', 'it names the money, then what comes off it', await page.$$eval('#sheet-body label', e => e.map(x => x.textContent)));
  ok(await hint('s-left') === 'Leaves as daily money₹1,200Enough for ₹200 a day over 6 days.' && await page.$('#s-left.is-over') === null, 'and shows what that leaves, with what it allows per day', await hint('s-left'));
  ok(await hint('s-bil-h') === 'Nothing with a date falls due before payday. Rent, Money sent home and Personal loan have no due date, so they are left out. Set dates' && await page.inputValue('#s-bil') === '', 'a bill with no due date is not taken as due before payday', await hint('s-bil-h'));
  ok(await hint('s-dly-h') === '6 days at ₹250 is ₹1,500, which is ₹300 more than the daily money. Use ₹200' && await page.$('#s-dly-h.warn') !== null, 'a daily limit that does not fit says by how much', await hint('s-dly-h'));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/o6-split.png' });
  await page.click('[data-sact=usesug]'); await tick(50);
  ok(await page.inputValue('#s-dly') === '200' && await hint('s-dly-h') === '6 days at ₹200 is ₹1,200, which uses all of it.' && await page.$('#s-dly-h.warn') === null, 'Use takes the limit that fits', await hint('s-dly-h'));
  await page.fill('#s-dly', '150'); await tick(50);
  ok(await hint('s-dly-h') === '6 days at ₹150 is ₹900, so ₹300 stays spare. Use ₹200', 'a lower limit shows what stays spare', await hint('s-dly-h'));
  // give the bills their dates, from the link in the sheet
  await page.click('[data-sact=setdates]'); await tick(300);
  ok(await txt(page, '#bar-title') === 'Bills' && await page.isHidden('#sheet') && (await page.$$('[data-act=setday][data-kind=bill]')).length === 3 && /3 have no due date\. Tap Set date to say when it is paid, and get reminders\./.test(await txt(page, '.lede')), 'Set dates leads to the bills, where each one without a date offers to set it', await txt(page, '.lede'));
  await page.click('li:has-text("Rent") [data-act=setday]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'When is Rent paid?' && (await page.$$('#d-day-g [data-day]')).length === 32 && await page.$eval('#d-day-g [aria-pressed=true]', e => e.textContent) === 'No date', 'the date is picked from a grid of days', await txt(page, '#sheet-title'));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/q1-day-sheet.png' });
  await page.click('#d-day-g [data-day="5"]'); await page.click('[data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Rent: the 5th of each month. Next on Sat 5 Dec.Undo' && /RentDue in 3 days, 5 Dec₹6,000Mark paid/.test(await txt(page, 'li:has-text("Rent"):has([data-act=editbill])')), 'a day still to come makes it due this month', [await toastOf(page), await txt(page, 'li:has-text("Rent"):has([data-act=editbill])')]);
  await page.click('li:has-text("Money sent home") [data-act=setday]'); await tick(300);
  await page.click('#d-day-g [data-day="1"]'); await page.click('[data-sact=save]'); await tick(300);
  c = await core(page);
  ok(await toastOf(page) === 'Money sent home: the 1st of each month. Next on Fri 1 Jan.Undo' && c.bills[1].day === 1 && c.bills[1].paid['2026-12'] === 1 && /Money sent homePaid\. Next on 1 Jan₹3,000$/.test(await txt(page, 'li:has-text("Money sent home"):has([data-act=editbill])')), 'a day already gone by is taken as paid, so it starts next month', [await toastOf(page), c.bills[1]]);
  ok(/(^|\n)due=2026-12-05\|6000\|Rent(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the date is passed on for reminders');
  await nav(page, 'salary'); await page.click('[data-act=split]'); await tick(300);
  ok(await hint('s-bil-h') === 'Due before payday: Rent ₹6,000. Personal loan has no due date, so it is left out. Use ₹6,000 Set dates', 'the split then counts the bill that falls before payday, and only that one', await hint('s-bil-h'));
  await page.click('[data-sact=usedue]'); await tick(50);
  ok(await page.inputValue('#s-bil') === '6000' && await hint('s-left') === 'Leaves as daily money−₹4,800Bills and savings come to ₹4,800 more than you have.' && await page.$('#s-left.is-over') !== null && await hint('s-dly-h') === '' && !/Use/.test(await hint('s-bil-h')), 'taking the bills shows at once when the sum no longer works', await hint('s-left'));
  await page.click('[data-sact=save]'); await tick(50);
  ok(/Bills and savings can’t be more than what you have\./.test(await txt(page, '#s-err')), 'and it cannot be saved like that');
  await page.fill('#s-sav', '3000'); await tick(50);
  ok(await hint('s-left') === 'Leaves as daily money₹9,000Enough for ₹1,500 a day over 6 days.' && await hint('s-dly-h') === '6 days at ₹250 is ₹1,500, so ₹7,500 stays spare. Use ₹1,500', 'the sum follows every change', [await hint('s-left'), await hint('s-dly-h')]);
  await page.click('[data-sact=payday]'); await tick(50);
  ok(await page.isVisible('#s-day') && await hint('s-sal-h') === 'To last 6 days, until payday on Mon 7 Dec.', 'Change payday brings the payday field up', await hint('s-sal-h'));
  await page.fill('#s-day', '10'); await tick(50);
  ok(await txt(page, '#s-sal-l') === 'Money you have now' && await hint('s-sal-h') === 'To last 8 days, until payday on Thu 10 Dec.', 'and the days follow the payday', [await txt(page, '#s-sal-l'), await hint('s-sal-h')]);
  await page.click('.sheet-head [data-close]'); await tick(300);
  c = await core(page);
  ok(c.payday === 7 && c.cycles['2026-11-07'].savings === 16800 && c.cycles['2026-11-07'].bills === 0, 'closing the sheet changes nothing', [c.payday, c.cycles['2026-11-07']]);
  await nav(page, 'home'); await page.fill('#q-amt', '100'); await page.fill('#q-note', 'tea'); await page.click('[data-act=log]'); await tick(100);
  await nav(page, 'salary'); await tick(100);
  ok(/^Left to spend until payday₹940of ₹1,200 daily money/.test(await txt(page, '#pl-left')), 'a spend comes off it', await txt(page, '#pl-left'));
  await nav(page, 'home'); await page.fill('#q-amt', '1000'); await page.fill('#q-note', 'shoes'); await page.click('[data-act=log]'); await tick(100);
  await nav(page, 'salary'); await tick(100);
  ok(await txt(page, '#pl-left') === 'Overspent by₹60The ₹1,200 daily money is used up, with 5 days to go' && await page.$('#pl-left.is-over .fill.over') !== null, 'spending past the daily money says by how much', await txt(page, '#pl-left'));

  await page.click('[data-act=pseg][data-pseg=savings]'); await tick(100);
  pv = await txt(page, '#view');
  ok(await segs() === 'Salary:false,Savings:true,Limits:false' && await txt(page, '#pl-saved') === 'Saved so far₹36,800₹12,000 goes in each month, across 2 goals' && (await page.$$('.goal')).length === 2 && await page.$('#payday-head') === null && await page.$('#plancaps') === null, 'Savings leads with the total saved, then each goal', await txt(page, '#pl-saved'));
  let kinds = await page.$$eval('#pl-kinds + .key li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(/Where it is kept/.test(pv) && pv.indexOf('Where it is kept') > pv.indexOf('Add a goal') && kinds.join(';') === 'Emergency cash₹31,20085%;Gold₹5,60015%', 'the split by type comes last, when the money sits in more than one type', kinds);
  await page.screenshot({ path: SHOTS + '/o2-plan-savings.png', fullPage: true });

  await page.click('[data-act=pseg][data-pseg=limits]'); await tick(100);
  pv = await txt(page, '#view');
  caps = await page.$$eval('#plancaps li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(/December limitsA cap for each kind of spending, counted from the 1st of the month\. Bills and EMIs are not counted\./.test(pv) && await txt(page, '#pl-caps') === 'Left across all limits₹7,240₹1,260 spent of ₹8,500' && await page.$('.goal') === null && await page.$('#payday-head') === null, 'Limits says what a limit is and leads with what is left across them', await txt(page, '#pl-caps'));
  ok(caps.join(';') === 'Food₹3,360 left of ₹3,500;Everything else₹3,880 left of ₹5,000', 'each limit reads as one phrase', caps);
  await page.screenshot({ path: SHOTS + '/o3-plan-limits.png', fullPage: true });
  await page.click('a[data-tab=bills]'); await tick(100); await page.click('a[data-tab=plan]'); await tick(100);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isVisible('#tl-q') && await page.$('#pl-caps') === null, 'coming back by the Tools button always opens the list of tools', await txt(page, '#bar-title'));
  await page.click('#tools-yours [data-pseg=limits]'); await tick(100);
  ok(await segs() === 'Salary:false,Savings:false,Limits:true' && await page.$('#pl-caps') !== null, 'and Monthly limits is one tap from there', await segs());
  await page.click('[data-act=caps]'); await tick(150); await page.fill('#cp-food', '100'); await page.click('[data-sact=save]'); await tick(150);
  caps = await page.$$eval('#plancaps li', e => e.map(x => x.textContent.replace(/\s+/g, ' ')));
  ok(await txt(page, '#pl-caps') === 'Left across all limits₹3,840₹1,260 spent of ₹5,100. Food is over.' && caps[0] === 'Food₹40 over ₹100' && (await page.$$('#plancaps .fill.over')).length === 1 && await page.$('#pl-caps.is-over') === null, 'a limit that is passed is named', [await txt(page, '#pl-caps'), caps]);
  await page.click('[data-act=caps]'); await tick(150); await page.fill('#cp-_rest', ''); await page.click('[data-sact=save]'); await tick(150);
  ok(await txt(page, '#pl-caps') === 'Over your limits by₹40₹140 spent of ₹100' && await page.$('#pl-caps.is-over .fill.over') !== null, 'and going over in total says by how much', await txt(page, '#pl-caps'));
  await page.screenshot({ path: SHOTS + '/o4-plan-limits-over.png', fullPage: true });
  await page.click('[data-act=caps]'); await tick(150); await page.fill('#cp-food', ''); await page.click('[data-sact=save]'); await tick(150);
  ok(/No limits set yet\./.test(await txt(page, '#view')) && await page.$('#pl-caps') === null && await txt(page, '[data-act=caps]') === 'Set limits and categories', 'with no limits the view says so and offers to set them', await txt(page, '#view'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  const one = JSON.parse(SAMPLE); one.core.goals[1].kind = 'cash'; one.core.goals.forEach(g => { g.monthly = 0; });
  s = await open(browser, { data: JSON.stringify(one), theme: 'dark', width: 320 }); page = s.page; tick = s.tick;
  const fit = [];
  for (const t of ['salary', 'savings', 'limits']) { await nav(page, t); await tick(150); fit.push(await overflow(page)); await page.screenshot({ path: SHOTS + '/o5-plan-' + t + '-dark-narrow.png', fullPage: true }); }
  await nav(page, 'savings'); await tick(100);
  ok(fit.every(x => x <= 0), 'the three views fit a narrow phone', fit);
  ok(await page.$('#pl-kinds') === null && !/Where it is kept/.test(await txt(page, '#view')) && await txt(page, '#pl-saved') === 'Saved so far₹36,800Across 2 goals', 'savings of a single type show no split by type', await txt(page, '#pl-saved'));
  await nav(page, 'salary'); await page.click('[data-act=split]'); await tick(300);
  ok(await overflow(page) <= 0 && await sheetOver(page) <= 0.5, 'the split sheet fits a narrow phone');
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/o7-split-dark-narrow.png' });
  await page.click('.sheet-head [data-close]'); await tick(300);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // a first split, from nothing
  s = await open(browser, { data: '', mock: { inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  await page.click('.sheet-head [data-close]'); await tick(300);
  await nav(page, 'salary'); await page.click('[data-act=split]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Split your salary' && await page.isVisible('#s-day') && await txt(page, '#s-sal-l') === 'Money you have now' && await txt(page, '#s-sal-h') === 'To last 30 days, until payday on Fri 1 Jan.' && await txt(page, '#s-left') === 'Leaves as daily money₹0What is left after bills and savings is yours to spend, a day at a time.', 'a first split asks for the payday up front and explains the sum', [await txt(page, '#s-sal-l'), await txt(page, '#s-sal-h'), await txt(page, '#s-left')]);
  await page.fill('#s-sal', '20000'); await page.fill('#s-sav', '2000'); await tick(50);
  ok(await txt(page, '#s-left') === 'Leaves as daily money₹18,000Enough for ₹600 a day over 30 days.' && await txt(page, '#s-dly-h') === '30 days at ₹200 is ₹6,000, so ₹12,000 stays spare. Use ₹600', 'typing the amounts fills in the sum', [await txt(page, '#s-left'), await txt(page, '#s-dly-h')]);
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/o8-split-first.png' });
  await page.click('[data-sact=usesug]'); await page.click('[data-sact=save]'); await tick(300);
  c = await core(page);
  ok(await toastOf(page) === 'Split done. ₹600 a day until Fri 1 Jan.' && c.daily === 600 && c.cycles['2026-12-01'].salary === 20000 && await txt(page, '#pl-left') === 'Left to spend until payday₹18,000of ₹18,000 daily money, for 30 days', 'saving it fills the Salary view', [await toastOf(page), await txt(page, '#pl-left')]);
  await page.click('[data-act=split]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Change the split' && await page.isHidden('#s-day-w') && await txt(page, '#s-sal-l') === 'Money you had on Wed 2 Dec' && await txt(page, '#s-dly-h') === '30 days at ₹600 is ₹18,000, which uses all of it.', 'and it opens again as the split that was saved', [await txt(page, '#s-sal-l'), await txt(page, '#s-dly-h')]);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('P. version 1.7: a build that carries starter data');
  s = await open(browser, { data: '', mock: { seed: SAMPLE, inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  c = await core(page);
  ok(await page.isHidden('#sheet') && c.cards.length === 18 && c.bills.length === 4 && c.goals.length === 2 && c.daily === 250 && (await page.evaluate(() => Object.keys(window.__st.files))).indexOf('m-2026-12.json') > -1, 'starter data fills a first run and is saved, with no welcome', [c.cards.length, c.goals.length, await page.evaluate(() => Object.keys(window.__st.files))]);
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('[data-act=log]'); await tick(100);
  const heroP = await txt(page, '.hero');
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await txt(page, '.hero') === heroP && (await month(page, '2026-12')).items.length === 4, 'it is read once: what is on the phone afterwards stays', [heroP, await txt(page, '.hero')]);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  const onPhone = JSON.parse(SAMPLE); onPhone.core.daily = 300; onPhone.core.goals.pop();
  s = await open(browser, { data: JSON.stringify(onPhone), mock: { seed: SAMPLE, inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  c = await core(page);
  ok(c.daily === 300 && c.goals.length === 1 && await page.isHidden('#sheet'), 'data already on the phone wins over starter data, so an update replaces nothing', [c.daily, c.goals.length]);
  await s.ctx.close();
  s = await open(browser, { data: '', mock: { seed: '{"core": oops', inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  c = await core(page);
  ok(await txt(page, '#sheet-title') === 'Welcome to Uruppika' && c.cards.length === 0, 'starter data that cannot be read is ignored, and the app starts empty', await txt(page, '#sheet-title'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('Q. version 1.9: dates for bills and savings, income noted by itself, the Money overview');
  // savings get a day of the month, like bills
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'savings'); await tick(100);
  const dueRows = () => page.$$eval('.goal-due', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok((await dueRows()).join(' | ') === 'No date set for the ₹8,000 each monthSet date | No date set for the ₹4,000 each monthSet date', 'each goal with a monthly amount offers to set its date', await dueRows());
  await page.click('[data-act=setday][data-kind=goal][data-id=g1]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'When do you add to Emergency Fund?', 'the same day grid opens for a goal', await txt(page, '#sheet-title'));
  await page.click('#d-day-g [data-day="10"]'); await page.click('[data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Emergency Fund: the 10th of each month. Next on Thu 10 Dec.Undo' && (await dueRows())[0] === '₹8,000, due in 8 days, 10 DecMark done', 'with a date it shows when this month’s money is due', [await toastOf(page), await dueRows()]);
  ok(/(^|\n)due=2026-12-10\|8000\|Emergency Fund savings(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'and it is passed on for reminders');
  await page.screenshot({ path: SHOTS + '/q2-savings-dates.png', fullPage: true });
  await nav(page, 'bills'); await tick(100);
  ok(/Emergency FundSavings, due in 8 days, 10 Dec₹8,000Mark done/.test(await txt(page, '#due')), 'it is listed with what is due, beside the bills', await txt(page, '#due'));
  await nav(page, 'savings'); await tick(100);
  await page.click('[data-act=paygoal][data-id=g1]'); await tick(100);
  c = await core(page);
  ok(await toastOf(page) === 'Emergency Fund done for December. It was already counted when you split your salary.Undo' && c.goals[0].saved === 31200 && c.goals[0].paid['2026-12'] === 1 && (await dueRows())[0] === 'Done for December. Next on 10 Jan', 'Mark done ticks the month off without counting money the split already counted', [await toastOf(page), c.goals[0].saved, await dueRows()]);
  await page.click('#toast button'); await tick(100);
  c = await core(page);
  ok(!c.goals[0].paid['2026-12'] && (await dueRows())[0] === '₹8,000, due in 8 days, 10 DecMark done', 'and it can be undone', await dueRows());
  // the goal form has the grid too
  await page.click('[data-act=editgoal][data-id=g2]'); await tick(300);
  ok(await page.$eval('#g-day-g [aria-pressed=true]', e => e.textContent) === 'No date' && (await page.$$eval('#sheet-body label, #sheet-body .flabel', e => e.map(x => x.textContent))).includes('Put in on which day of the month'), 'the goal form asks for the day as well');
  await page.click('#g-day-g [data-day="1"]'); await page.click('[data-sact=save]'); await tick(300);
  c = await core(page);
  ok(c.goals[1].day === 1 && (await dueRows())[1] === '₹4,000, overdue by 1 dayMark done' && await page.$('.goal-due .late') !== null, 'a day set in the form that has gone by shows as overdue', await dueRows());
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  // with no split behind it, Mark done adds the money
  const noSplit = JSON.parse(SAMPLE); noSplit.core.cycles = {}; noSplit.core.goals[1].day = 3;
  s = await open(browser, { data: JSON.stringify(noSplit) }); page = s.page; tick = s.tick;
  await nav(page, 'home'); await tick(100);
  ok(/Gold SIPSavings, due tomorrow₹4,000Mark done/.test(await txt(page, '#view')), 'a savings date within the week is under Coming up on Home', (await txt(page, '#view')).slice(-400));
  await page.click('[data-act=paygoal][data-id=g2]'); await tick(100);
  c = await core(page);
  ok(await toastOf(page) === 'Added ₹4,000 to Gold SIP.Undo' && c.goals[1].saved === 9600 && c.goals[1].adds.length === 2 && c.goals[1].paid['2026-12'] === 1 && !/Gold SIPSavings/.test(await txt(page, '#view')), 'when no split counted it, Mark done adds the month’s amount to the goal', [await toastOf(page), c.goals[1].saved]);
  // bills: the form picks the day from the grid
  await nav(page, 'bills'); await page.click('[data-act=addbill]'); await tick(300);
  await page.fill('#b-name', 'Internet'); await page.fill('#b-amt', '799');
  await page.click('#b-day-g [data-day="1"]'); await tick(50);
  ok(await page.isChecked('#b-paid'), 'in the bill form a day already gone ticks it as paid for the month');
  await page.click('#b-day-g [data-day="20"]'); await tick(50);
  ok(!(await page.isChecked('#b-paid')) && await page.inputValue('#b-day') === '20', 'and a day still to come does not');
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/q3-bill-sheet.png' });
  await page.click('[data-sact=save]'); await tick(300);
  ok(/InternetDue in 18 days, 20 Dec₹799Mark paid/.test(await txt(page, 'li:has-text("Internet")')), 'the new bill is due on its day', await txt(page, 'li:has-text("Internet")'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // money that comes in is noted by itself
  const T0 = at('2026-12-02', '14:30');
  const inboxQ = { normal: [
    { k: 'qsal', ts: at('2026-12-02', '08:00'), from: 'VM-KERALB', type: 'credit', a: 31000, ik: 'acct', id: '3017', who: 'Acme Corp', bal: 31500, body: 'Rs 31,000.00 credited to your a/c XXXXXXXX3017 on 02-12-26 by NEFT-ACME CORP SALARY DEC. Avl bal Rs 31,500.00' },
    { k: 'qint', ts: at('2026-12-02', '09:00'), from: 'VM-KERALB', type: 'credit', a: 1.5, ik: 'acct', id: '3017', who: '', bal: 31501.5, body: 'Rs 1.50 credited to your a/c XXXXXXXX3017 on 02-12-26. Avl bal Rs 31,501.50' },
    { k: 'qfr', ts: at('2026-12-02', '11:00'), from: 'VM-HDFCBK', type: 'credit', a: 2500, ik: 'acct', id: '1234', who: 'Acme Design', bal: 3900, body: 'Rs.2,500.00 credited to HDFC Bank A/c XX1234 on 02-12-26 from ACME DESIGN. Avl bal Rs 3,900.00' },
    { k: 'qsp', ts: at('2026-12-02', '12:00'), from: 'AX-HDFCBK', type: 'spend', a: 450, ik: 'card', id: '7731', cc: 1, mode: 'card', who: 'Swiggy', lim: 600, body: 'Rs.450 spent on HDFC Bank Card x7731 at SWIGGY. Avl Lmt Rs 600' }], debug: [] };
  const noSal = JSON.parse(SAMPLE); noSal.core.salary = 0; noSal.core.cards.find(x => x.id === 'c10').limit = 1000;
  s = await open(browser, { data: JSON.stringify(noSal), mock: { inbox: inboxQ } }); page = s.page; tick = s.tick;
  await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=month]'); await tick(300);
  c = await core(page);
  ok(/3 amounts that came in were noted as income, ₹33,501\.5\./.test(await toastOf(page)) && c.inc.length === 3 && c.inc.map(x => x.a + ':' + x.s).join() === '31000:1,1.5:0,2500:0' && c.inc[0].n === 'Salary from Acme Corp' && c.inc[1].n === 'Money in' && c.credits.length === 0, 'the salary, a bigger credit and a credit of ₹1.50 are all noted as income', [await toastOf(page), c.inc.map(x => [x.a, x.n, x.s])]);
  ok(c.sal && c.sal.a === 31000 && c.sal.d === '2026-12-02' && /₹31,000 came in on Wed 2 Dec/.test(await txt(page, '#view')), 'a credit that says salary is taken as the salary even before a salary amount is known', c.sal);
  await nav(page, 'salary'); await tick(100);
  let inRows = await page.$$eval('#pl-in li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(/Money in, December₹33,501\.5 so far, added from your bank SMS as it arrives\./.test(await txt(page, '#view')) && inRows.join(' | ') === 'Acme DesignWed 2 Dec, a/c 1234, from SMS₹2,500 | Money inWed 2 Dec, a/c 3017, from SMS₹1.5 | Salary from Acme CorpSalaryWed 2 Dec, a/c 3017, from SMS₹31,000', 'Plan, Salary lists what came in this month, newest first, with the salary marked', inRows);
  await page.screenshot({ path: SHOTS + '/q4-money-in.png', fullPage: true });
  await page.click('#pl-in li:has-text("Acme Design") button'); await tick(300);
  ok(await txt(page, '#sheet-title') === '₹2,500 on Wed 2 Dec' && await page.inputValue('#ii-n') === 'Acme Design' && !(await page.isChecked('#ii-sal')) && /Read from a bank SMS for account ending 1234\./.test(await txt(page, '#sheet-body')), 'tapping one opens it', await txt(page, '#sheet-title'));
  await page.fill('#ii-n', 'Logo work'); await page.click('[data-sact=save]'); await tick(300);
  ok((await page.$$eval('#pl-in li', e => e.map(x => x.textContent))).some(t => /^Logo work/.test(t)), 'it can be renamed');
  await page.click('#pl-in li:has-text("Money in") button'); await tick(300); await page.click('[data-sact=del]'); await tick(300);
  c = await core(page);
  ok(await toastOf(page) === 'Taken out of your income.Undo' && c.inc.length === 2 && c.smsSkip.includes('qint'), 'Not income takes it out and remembers the message', [await toastOf(page), c.inc.length]);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page);
  ok(c.inc.length === 2, 'so reading the messages again does not bring it back', c.inc.map(x => x.a));
  await nav(page, 'month'); await tick(100);
  ok(/₹2,500 of other income/.test(await txt(page, '#view')), 'the month counts what came in besides the salary', (await txt(page, '#view')).match(/[^.]*other income/));
  await page.click('[data-act=income]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Money in, December' && (await page.$$('#sheet-body .list li')).length === 2 && await page.$('#in-amt') !== null, 'the full list opens from the month, with a form to add income by hand');
  await page.fill('#in-amt', '700'); await page.fill('#in-n', 'Sold old phone'); await page.click('[data-sact=save]'); await tick(300);
  c = await core(page);
  ok(c.inc.length === 3 && c.inc[2].k === '' && /₹3,200 of other income/.test(await txt(page, '#view')), 'income added by hand sits in the same list', c.inc.map(x => [x.a, x.k]));

  // Money: everything held and owed
  c = await core(page);
  ok(c.cards.find(x => x.id === 'c10').avl.a === 600 && c.accts['3017'].b === 31501.5 && c.accts['1234'].b === 3900, 'the limit left on a card is read from its SMS, like an account balance', c.cards.find(x => x.id === 'c10').avl);
  await nav(page, 'home'); await page.click('[data-act=gomoney]'); await tick(200);
  const segM = () => page.$$eval('[data-act=mseg]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')).join());
  ok(await txt(page, '#bar-title') === 'Money' && await segM() === 'Overview:true,Cards:false,Net worth:false', 'Home leads to Money, which opens on the overview', await segM());
  ok(await txt(page, '#mn-have') === 'Money you have₹35,402In 2 bank accounts. ₹540 is owed on cards, which leaves ₹34,862.', 'it leads with what you have, and what the cards leave of it', await txt(page, '#mn-have'));
  let util = await page.$$eval('#mn-util li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(util.join(' | ') === 'Tiffin Rewards40%₹400 of ₹1,000From what the bank said was left on Wed 2 Dec | Slate Credit₹140 no limit set' && await page.$('#mn-util li:first-child .fill.warn') !== null && /₹400 used of ₹1,000, 40% of the limit\./.test(await txt(page, '#view')), 'a card with a limit shows the share used, from the bank’s own figure when an SMS gave it', util);
  await page.click('[data-act=addwallet]'); await tick(300);
  await page.fill('#wl-name', 'Amazon Pay'); await page.click('[data-sact=save]'); await tick(50);
  ok(/Enter the balance\. It can be 0\./.test(await txt(page, '#s-err')), 'a wallet needs a balance');
  await page.fill('#wl-bal', '350'); await page.click('[data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Added Amazon Pay.' && /^Money you have₹35,752In 2 bank accounts and 1 wallet\./.test(await txt(page, '#mn-have')) && /Amazon PaySet by you on Wed 2 Dec₹350/.test(await txt(page, '#mn-wallets')), 'a wallet kept by hand adds to the total', await txt(page, '#mn-have'));
  await page.click('[data-act=addwallet]'); await tick(300);
  await page.click('#wl-kind [data-kind=bank]'); await page.fill('#wl-name', 'Post office savings'); await page.fill('#wl-bal', '5000'); await page.click('[data-sact=save]'); await tick(300);
  ok(/^Money you have₹40,752In 3 bank accounts and 1 wallet\./.test(await txt(page, '#mn-have')) && (await page.$$('#mn-banks li')).length === 3 && /Post office savingsSet by you on Wed 2 Dec₹5,000/.test(await txt(page, '#mn-banks')), 'so does a bank account whose SMS gives no balance', await txt(page, '#mn-have'));
  await page.click('[data-act=wallet]:has-text("Amazon Pay")'); await tick(300);
  await page.fill('#wl-bal', '0'); await page.click('[data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Amazon Pay is now ₹0.' && /^Money you have₹40,402/.test(await txt(page, '#mn-have')), 'its balance is changed by hand', await toastOf(page));
  await page.click('[data-act=cash]'); await tick(300); await page.fill('#ch-amt', '500'); await page.click('[data-sact=save]'); await tick(300);
  ok(/^Money you have₹40,902In 3 bank accounts, 1 wallet and cash\./.test(await txt(page, '#mn-have')), 'cash in hand counts once it is set', await txt(page, '#mn-have'));
  let paid = await page.$$eval('#mn-paid li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(paid.join(' | ') === 'Tiffin Rewards74%₹450 | Slate Credit23%₹140 | Cash3%₹20', 'what was paid with what, this month', paid);
  await page.click('#mn-util li:has-text("Tiffin Rewards") button'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Edit card' && await page.inputValue('#k-limit') === '1000', 'tapping a card opens it, with its limit');
  await page.fill('#k-limit', '300'); await page.click('[data-sact=save]'); await tick(300);
  util = await page.$$eval('#mn-util li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(util[0] === 'Tiffin Rewards150%₹450 of ₹300' && await page.$('#mn-util li:first-child .fill.over') !== null && await page.$('#mn-util li:first-child .pc.late') !== null, 'past the limit it shows in red; a limit below what the bank said was left falls back to the logged spends', util);
  await page.screenshot({ path: SHOTS + '/q5-money.png', fullPage: true });
  await page.click('[data-act=mseg][data-mseg=cards]'); await tick(100);
  ok(await segM() === 'Overview:false,Cards:true,Net worth:false' && /Tiffin Rewards.*₹450 of the ₹300 limit used/.test(await txt(page, '#credit')) && await page.$('#mn-have') === null, 'the cards sit beside the overview, with the same figure', await txt(page, '#credit'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: JSON.stringify(noSal), theme: 'dark', width: 320 }); page = s.page; tick = s.tick;
  const fitQ = [];
  await nav(page, 'money'); await tick(100); fitQ.push(await overflow(page));
  await page.click('[data-act=addwallet]'); await tick(300); fitQ.push(await overflow(page), Math.floor(await sheetOver(page))); await page.click('.sheet-head [data-close]'); await tick(300);
  await nav(page, 'bills'); await page.click('[data-act=setday]'); await tick(300); fitQ.push(await overflow(page), Math.floor(await sheetOver(page)));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/q6-day-sheet-dark-narrow.png' });
  ok(fitQ.every(x => x <= 0), 'the overview, the wallet form and the day grid fit a narrow phone', fitQ);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('R. version 1.10: the signature');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  // since 1.42 it is said once, on the card with Buy me a chai, and no longer again under the version
  ok(/^Made by Sanjay Mohan/.test(await txt(page, '#set-made')) && await page.isVisible('#set-made .sig') && (await page.evaluate(() => (document.querySelector('#view').textContent.match(/Made by/g) || []).length)) === 1 && /Uruppika 1\.43/.test(await txt(page, '#view')),
    'Settings shows who made the app, once, and the version', await txt(page, '#view'));
  await page.evaluate(() => document.querySelector('#set-made').scrollIntoView()); await page.screenshot({ path: SHOTS + '/r2-settings-signed.png' });
  ok(await overflow(page) <= 0 && s.errs.length === 0, 'it fits, with no script errors', s.errs);
  await s.ctx.close();

  console.log('S. version 1.11: transfers, savings matched, wallets, income in the log and in Ask, the dues calendar');
  const msg = (k, date, hm, type, a, id, who, more) => Object.assign({ k, ts: at(date, hm), from: 'VM-HDFCBK', type, a, ik: 'acct', id, mode: 'upi', who, body: 'Rs ' + a + ' ' + (type === 'credit' ? 'credited to' : 'debited from') + ' a/c **' + id + (who ? (type === 'credit' ? ' from ' : ' to ') + who : '') }, more || {});
  const boxS = { normal: [
    msg('t1d', '2026-12-02', '10:00', 'spend', 5000, '1234', 'Sanjay M'), msg('t1c', '2026-12-02', '10:02', 'credit', 5000, '3017', 'Sanjay M'),          // moved, debit first
    msg('t2c', '2026-12-02', '11:00', 'credit', 700, '3017', 'Self'), msg('t2d', '2026-12-02', '11:05', 'spend', 700, '1234', 'Self'),                     // moved, credit first
    msg('t3d', '2026-12-02', '12:00', 'spend', 250, '1234', 'Corner Shop'), msg('t3c', '2026-12-02', '12:01', 'credit', 250, '1234', ''),                 // came straight back
    msg('t4c', '2026-12-02', '13:00', 'credit', 300, '1234', 'Meera'),                                                                                    // plain income
    msg('t5d', '2026-12-01', '09:00', 'spend', 900, '1234', 'Book Stall'), msg('t5c', '2026-12-02', '09:30', 'credit', 900, '3017', 'Anil'),             // a day apart: not a pair
    msg('g1d', '2026-12-02', '13:30', 'spend', 4000, '1234', 'Bse Star Mf', { mode: 'bank', body: 'INR 4,000.00 debited from A/c XX1234 towards ACH D- BSE STAR MF SIP' }),   // the Gold SIP amount, and it says so
    msg('g2d', '2026-12-02', '13:40', 'spend', 8000, '1234', 'Ravi Stores')], debug: [] };                                                               // the Emergency Fund amount, nothing else to go on
  s = await open(browser, { mock: { inbox: boxS } }); page = s.page; tick = s.tick;
  await page.click('[data-act=autoask]'); await tick(200); await page.click('[data-sact=month]'); await tick(300);
  c = await core(page);
  let decS = (await month(page, '2026-12')).items;
  const byKey = k => decS.find(i => i.s === k);
  ok(/₹5,700 moved between your accounts was left out of spends and income\. A payment that came straight back was left out\. A savings payment was matched and marked done\. 2 amounts that came in were noted as income, ₹1,200\./.test(await toastOf(page)), 'the scan says what it paired, what came back and what it matched', await toastOf(page));
  ok(byKey('t1d').x === 'self' && byKey('t1d').o === 1 && byKey('t1d').n === 'To your a/c 3017' && byKey('t1d').tk === 't1c' && byKey('t2d').x === 'self' && byKey('t2d').ti === '3017' && !c.inc.some(x => x.a === 5000 || x.a === 700), 'a debit and an equal credit into another account within three hours are your own money moving, whichever message came first', [byKey('t1d'), byKey('t2d')]);
  ok(byKey('t3d').x === 'refund' && byKey('t3d').o === 1 && !c.inc.some(x => x.a === 250), 'the same amount straight back into the same account is a payment that did not go through');
  ok(c.inc.map(x => x.a).sort((a, b) => a - b).join() === '300,900' && !byKey('t5d').o && byKey('t5d').a === 900, 'a credit with no matching debit, or one a day apart, stays as income and a spend', c.inc.map(x => [x.a, x.n]));
  ok(byKey('g1d').x === 'save' && byKey('g1d').n === 'Gold SIP' && c.goals[1].paid['2026-12'] === 1 && c.goals[1].saved === 5600, 'a debit of a goal’s monthly amount that says SIP marks the goal done, without counting money the split already counted', [byKey('g1d'), c.goals[1].paid]);
  ok(byKey('g2d').h === 1 && !c.goals[0].paid['2026-12'], 'the same amount with nothing to say what it is waits for a tap');
  const chipsS = await page.$$eval('.sortbox .list > li', e => e.map(li => Array.from(li.querySelectorAll('.chip')).map(c => c.textContent).join('|')));
  ok(chipsS.length === 1 && /^Savings: Emergency Fund\|Daily spend/.test(chipsS[0]), 'and offers the goal first', chipsS);
  await page.click('.sortbox [data-as^="save:"]'); await tick(100);
  c = await core(page);
  ok(/Emergency Fund marked done for December\./.test(await toastOf(page)) && c.goals[0].paid['2026-12'] === 1 && await page.$('.sortbox') === null, 'one tap marks it done', await toastOf(page));
  // the log shows both sides
  await nav(page, 'log'); await tick(100);
  ok((await page.$$eval('[data-act=logf]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Everything:true,Spent:false,Money in:false', 'the log can show everything, what was spent, or what came in');
  let dayS = await txt(page, 'h3.day');
  ok(/^Wed 2 Dec\+₹1,200 in/.test(dayS) && (await page.$$('.row.in')).length === 2 && /MeeraMoney in, a\/c 1234\+₹300/.test(await txt(page, '#view')) && /To your a\/c 3017SMSMoved between your accounts, not in the daily limit, UPI₹5,000/.test(await txt(page, '#view')), 'money in sits in the day it came, beside the spends and the transfers', dayS);
  await page.click('[data-act=logf][data-f=in]'); await tick(100);
  ok((await page.$$('#view .list .row')).length === 2 && (await page.$$('.row.in')).length === 2 && /^Wed 2 Dec\+₹1,200$/.test(await txt(page, 'h3.day')), 'Money in shows only what came in', await txt(page, 'h3.day'));
  await page.fill('#lg-q', 'meera'); await tick(400);
  ok(/1 entry, ₹300 in all\./.test(await txt(page, '#lg-n')) && (await page.$$('.row.in')).length === 1, 'search finds income too', await txt(page, '#lg-n'));
  await page.click('.row.in'); await tick(300);
  ok(await txt(page, '#sheet-title') === '₹300 on Wed 2 Dec' && await page.inputValue('#ii-n') === 'Meera', 'tapping it opens the entry');
  await page.click('.sheet-head [data-close]'); await tick(300);
  await page.fill('#lg-q', ''); await tick(400); await page.click('[data-act=logf][data-f=out]'); await tick(100);
  ok((await page.$$('.row.in')).length === 0 && !/in₹/.test(await txt(page, 'h3.day')), 'Spent leaves it out');
  await page.click('[data-act=logf][data-f=all]'); await tick(100);
  await page.screenshot({ path: SHOTS + '/s1-log.png', fullPage: true });
  // a pairing can be taken apart
  await page.click('button.row:has-text("To your a/c 3017")'); await tick(300);
  ok(/The same amount came into your account ending 3017 at about the same time/.test(await txt(page, '#sheet-body')) && await page.$('[data-sact=unpair]') !== null, 'a transfer explains itself when opened');
  await page.click('[data-sact=unpair]'); await tick(300);
  c = await core(page); decS = (await month(page, '2026-12')).items;
  const t1 = decS.find(i => i.s === 't1d') || decS.find(i => i.s === 't2d');
  ok(/Counted as a spend, and as money that came in\./.test(await toastOf(page)) && (!byKey('t1d').o || !byKey('t2d').o) && c.inc.length === 3 && c.inc.some(x => x.k === 't1c' || x.k === 't2c'), 'It was not a transfer turns it back into a spend and money that came in', [await toastOf(page), c.inc.map(x => [x.a, x.k])]);
  // Ask answers for what came in, the log and transfers
  await page.click('[data-nav=ask]'); await tick(300);
  const askS = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop(); };
  let ansS = await askS('how much came in today');
  ok(/came in today, in 3 entries\./.test(ansS) && /Wed 2 Dec: ₹300 from Meera/.test(ansS), 'Ask says what came in', ansS);
  ansS = await askS('did meera pay me');
  ok(/^Yes\. ₹300 came in this month from Meera, in 1 entry\./.test(ansS), 'and from whom', ansS);
  ansS = await askS('show my expense and income log for today');
  ok(/^Spent today: /.test(ansS) && /\n\nCame in today: /.test(ansS) && /Every entry is under Spends, Log\./.test(ansS), 'it lists the day’s log, both sides', ansS);
  ansS = await askS('any transfers this month');
  ok(/moved between your accounts this month, left out of both spends and income\./.test(ansS) && /from a\/c 1234 to a\/c 3017/.test(ansS), 'and what moved between your own accounts', ansS);
  ansS = await askS('did my salary come');
  ok(/^No salary came in this month\./.test(ansS), 'a salary that has not come is said plainly', ansS);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // wallets as a way to pay, the calendar, what is free, and the rest of Ask
  const TQ = at('2026-12-02', '14:30');
  const fullS = JSON.parse(SAMPLE);
  { const c2 = fullS.core;
    c2.bills[0].day = 5; c2.bills[1].day = 1; c2.bills[1].paid = { '2026-12': 1 }; c2.bills[3].day = 10; c2.goals[0].day = 10; c2.goals[1].day = 15;
    c2.cards.find(x => x.id === 'c09').limit = 10000; c2.cards.find(x => x.id === 'c09').avl = { a: 6400, t: TQ - 86400000 }; c2.cards.find(x => x.id === 'c10').limit = 100000;
    c2.accts = { '3017': { b: 19100, t: TQ - 3 * 86400000, n: 'Salary account' }, '1234': { b: 3900, t: TQ - 3600000, n: '' } }; c2.acct = '3017';
    c2.wallets = [{ id: 'w1', name: 'Amazon Pay', kind: 'wallet', b: 350, t: TQ - 5 * 86400000 }, { id: 'w2', name: 'PhonePe wallet', kind: 'wallet', b: 120, t: TQ - 86400000 }];
    c2.cash = { base: 1500, at: TQ - 2 * 86400000 };
    fullS.months['2026-12'].items.push({ id: 'i4', d: '2026-12-02', t: TQ - 7200000, a: 349, c: 'shop', n: 'Shoes', m: 'card', k: 'c10' }, { id: 'i5', d: '2026-12-02', t: TQ - 3600000, a: 120, c: 'food', n: 'Dinner', m: 'upi', k: '' }); }
  s = await open(browser, { data: JSON.stringify(fullS) }); page = s.page; tick = s.tick;
  ok((await page.$$eval('#q-pay .seg3 button', e => e.map(x => x.textContent))).join() === 'UPI,Cash,Card,Wallet', 'with a wallet saved, a spend can be paid from it');
  await page.fill('#q-amt', '50'); await page.fill('#q-note', 'tea'); await page.click('#q-pay [data-m=wallet]'); await tick(50);
  ok((await page.$$eval('#q-pay .chips .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Amazon Pay:true,PhonePe wallet:false', 'with more than one, it asks which');
  await page.click('#q-pay .chip:has-text("PhonePe wallet")'); await page.click('[data-act=log]'); await tick(100);
  decS = (await month(page, '2026-12')).items;
  ok(decS[decS.length - 1].m === 'wallet' && decS[decS.length - 1].k === 'w2' && /PhonePe wallet₹50/.test(await txt(page, '#view')), 'the spend is logged against the wallet', decS[decS.length - 1]);
  await nav(page, 'money'); await tick(100);
  ok(/PhonePe walletSet by you on Tue 1 Dec, ₹50 paid from it since₹70/.test(await txt(page, '#mn-wallets')) && /^Money you have₹24,900In 2 bank accounts, 2 wallets and cash\./.test(await txt(page, '#mn-have')) && /PhonePe wallet\d+%₹50/.test(await txt(page, '#mn-paid')), 'and the wallet balance goes down by itself', [await txt(page, '#mn-wallets'), await txt(page, '#mn-have')]);
  await page.click('[data-act=wallet]:has-text("PhonePe wallet")'); await tick(300);
  ok(await page.inputValue('#wl-bal') === '70', 'its form shows what is left');
  await page.fill('#wl-bal', '500'); await page.click('[data-sact=save]'); await tick(300);
  ok(/PhonePe walletSet by you on Wed 2 Dec₹500/.test(await txt(page, '#mn-wallets')), 'topping it up is setting the new balance', await txt(page, '#mn-wallets'));
  await nav(page, 'log'); await page.click('button.row:has-text("Tea")'); await tick(300);
  ok((await page.$$eval('#e-pay .seg3 button', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'UPI:false,Cash:false,Card:false,Bank:false,Wallet:true' && await page.$eval('#e-pay .chips [aria-pressed=true]', e => e.textContent) === 'PhonePe wallet', 'the editor knows the wallet');
  await page.click('[data-sact=del]'); await tick(300);
  // the calendar of what falls due
  await nav(page, 'bills'); await tick(100);
  ok((await page.$$eval('[data-act=bseg]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Bills:true,Calendar:false' && await page.$('#due') !== null, 'Bills opens on the lists, with a calendar beside them');
  await page.click('[data-act=bseg][data-bseg=cal]'); await tick(100);
  ok(await txt(page, '#bl-free') === 'Free until payday₹18,759You have ₹25,330. ₹6,000 is due before payday on Mon 7 Dec, and your daily money needs ₹571 more.', 'the calendar leads with what is free until payday: what you have, less what is due, less the daily money', await txt(page, '#bl-free'));
  const cell = async d => { const el = await page.$('#dcal [data-d="2026-12-' + d + '"]'); return el ? (await el.textContent()) + '|' + (await el.getAttribute('class')) : null; };
  ok(await cell('05') === '56k|has' && await cell('01') === '13k|has paid' && await cell('02') === '23k|has paid now' && await cell('07') === '7|pay' && await cell('10') === '1012.5k|has' && await cell('15') === '154k|has' && await cell('20') === null, 'each day shows what falls due on it, with paid days, today and payday marked', [await cell('05'), await cell('01'), await cell('02'), await cell('07'), await cell('10'), await cell('15')]);
  ok(/This month, by date/.test(await txt(page, '#view')) && (await page.$$('#cal-list li')).length === 6 && /₹22,500 still to pay this month₹6,000 paid/.test(await txt(page, '#view')), 'with the month’s list under it', await txt(page, '#cal-list'));
  await page.screenshot({ path: SHOTS + '/s2-calendar.png', fullPage: true });
  await page.click('#dcal [data-d="2026-12-10"]'); await tick(100);
  let calRows = await page.$$eval('#cal-list li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(/Thu 10 Dec/.test(await txt(page, '#view')) && calRows.join(' | ') === 'Emergency FundSavings, due in 8 days, 10 Dec₹8,000Mark done | Personal loanEMI, due in 8 days, 10 Dec₹4,500Mark paid', 'tapping a day shows that day', calRows);
  await page.click('#cal-list [data-act=paybill]'); await tick(100);
  ok(await cell('10') === '108k|has' && /Personal loanEMI, paid₹4,500$/.test((await page.$$eval('#cal-list li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim())))[1]), 'paying from the calendar updates the day', await cell('10'));
  await page.click('[data-act=calall]'); await tick(100);
  ok((await page.$$('#cal-list li')).length === 6 && !/Thu 10 Dec/.test(await txt(page, 'h2:last-of-type')), 'and the whole month comes back');
  // Ask: balances, what is free, card limits
  await page.click('[data-nav=ask]'); await tick(300);
  const askT = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop(); };
  ansS = await askT('how much money do i have');
  ok(/^You have ₹25,330 in all\./.test(ansS) && /PhonePe wallet: ₹500/.test(ansS) && /Cash in hand: ₹1,480/.test(ansS) && /is owed on cards, which leaves/.test(ansS), 'Ask adds up everything held', ansS);
  ansS = await askT('how much is free after bills');
  ok(/^You have ₹25,330\. ₹6,000 is due before payday on Mon 7 Dec \(Rent\), and your daily money needs ₹571 more until then\. That leaves ₹18,759 free\./.test(ansS), 'says what is free after what is due', ansS);
  ansS = await askT('credit utilization');
  ok(/used of ₹1,10,000, 4% of your limits\./.test(ansS) && /Slate Credit: ₹3,740 of ₹10,000, 37%, above 30%/.test(ansS), 'and how much of the card limits is used', ansS);
  await page.click('.sheet-head [data-close]'); await tick(300);
  // the way to a new version
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=getnew]'); await tick(50);
  ok(/Uruppika has no internet access, so it cannot look for a new version by itself\./.test(await txt(page, '#view')) && (await page.evaluate(() => window.__nv.calls)).includes('openSite'), 'Settings opens the download page in the browser');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  const lateS = JSON.parse(SAMPLE); lateS.core.bills[0].day = 1;
  s = await open(browser, { data: JSON.stringify(lateS), theme: 'dark', width: 320 }); page = s.page; tick = s.tick;
  ok(await page.$('#q-pay [data-m=wallet]') === null, 'with no wallet saved, the quick add stays as it was');
  await nav(page, 'log'); ok(await page.$('[data-act=logf]') === null, 'and with nothing come in, the log has no filter');
  await nav(page, 'bills'); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(100);
  ok(await txt(page, '#bl-free') === 'Due before payday₹6,000Up to Mon 7 Dec. Add your balances under Money to see what that leaves free.' && /^1[\d.]+k?\|has late/.test(await page.$eval('#dcal [data-d="2026-12-01"]', e => e.textContent + '|' + e.className)) && /2 bills have no due date, so they are not counted or shown here\./.test(await txt(page, '#view')) && await overflow(page) <= 0, 'without balances the calendar says what is due; an unpaid day gone by is marked overdue; it fits a narrow phone', [await txt(page, '#bl-free'), await page.$eval('#dcal [data-d="2026-12-01"]', e => e.textContent + '|' + e.className)]);
  await page.screenshot({ path: SHOTS + '/s3-calendar-dark-narrow.png', fullPage: true });
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('T. version 1.11: Malayalam');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  const tabsT = () => page.$$eval('.tabs a span:last-child', e => e.map(x => x.textContent).join('|'));
  const hasMl = sel => page.$eval(sel, e => /[ഀ-ൿ]/.test(e.textContent));
  const enTabs = await tabsT();
  await nav(page, 'settings'); await tick(100);
  ok(enTabs === 'Home|Spends|Bills|Money|Tools' && (await page.$$eval('[data-act=lang]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'English:true,മലയാളം:false,हिन्दी:false,தமிழ்:false', 'Settings offers English, Malayalam, Hindi and Tamil', enTabs);
  await page.click('[data-act=lang][data-l=ml]'); await tick(100);
  c = await core(page);
  ok(c.lang === 'ml' && await page.evaluate(() => document.documentElement.lang) === 'ml' && await tabsT() === 'ഹോം|ചെലവുകൾ|ബില്ലുകൾ|പണം|ടൂളുകൾ' && await txt(page, '#bar-title') === 'സെറ്റിംഗ്സ്', 'choosing Malayalam puts the tabs and the title into Malayalam at once', await tabsT());
  ok((await page.$$eval('[data-act=lang]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'English:false,മലയാളം:true,हिन्दी:false,தமிழ்:false' && /ഭാഷ/.test(await txt(page, '#view')) && /നിങ്ങളുടെ വിവരങ്ങൾ/.test(await txt(page, '#view')) && /^ഉറുപ്പിക 1\.43$/.test(await txt(page, '.foot .foot-l')) && /നിർമ്മിച്ചത് Sanjay Mohan/.test(await txt(page, '#set-made')), 'the switch keeps each language in its own letters, and the rest of Settings follows', await txt(page, '.foot .foot-l'));
  await page.screenshot({ path: SHOTS + '/t1-settings-ml.png', fullPage: true });
  await nav(page, 'home'); await tick(100);
  ok(/ഇന്ന് ബാക്കി/.test(await txt(page, '.hero')) && await txt(page, '[data-act=log]') === 'ചെലവ് ചേർക്കുക' && await page.getAttribute('#q-note', 'placeholder') === 'എന്തിന്? അല്ലെങ്കിൽ “chai 20 cash”' && (await page.$$eval('#q-chips .chip', e => e.map(x => x.textContent))).slice(0, 3).join() === 'ഭക്ഷണം,ചായ,യാത്ര', 'Home reads in Malayalam: the figure, the button, the placeholder and the categories', await txt(page, '.hero'));
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('[data-act=log]'); await tick(100);
  const lastT = (await month(page, '2026-12')).items.pop();
  ok(/^₹40 ചേർത്തു(: chai)?\.പഴയപടി$/.test(await toastOf(page)) && lastT.n === 'Chai' && lastT.a === 40 && await page.inputValue('#q-note') === '', 'logging works the same, and what you type is stored as you typed it', [await toastOf(page), lastT.n]);
  await page.screenshot({ path: SHOTS + '/t2-home-ml.png', fullPage: true });
  await nav(page, 'salary'); await tick(100);
  ok(await txt(page, '#payday-head') === 'ശമ്പളത്തിന് 5 ദിവസം' && /അടുത്ത ശമ്പളദിവസം 7 ഡിസം, തിങ്കൾ\./.test(await txt(page, '#view')) && await txt(page, '#pl-left') === 'ശമ്പളം വരെ ചെലവാക്കാൻ ബാക്കി₹1,000₹1,200 ദിവസച്ചെലവ് തുകയിൽ, 5 ദിവസത്തേക്ക്', 'sentences with amounts and dates are put into Malayalam too', [await txt(page, '#payday-head'), await txt(page, '#pl-left')]);
  await page.click('[data-act=split]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'വീതംവയ്പ്പ് മാറ്റുക' && await txt(page, '#s-sal-l') === 'കൈയിലുണ്ടായിരുന്ന പണം (1 ഡിസം, ചൊവ്വ)' && await page.inputValue('#s-sal') === '18000', 'a sheet opens in Malayalam with its values untouched', [await txt(page, '#sheet-title'), await txt(page, '#s-sal-l')]);
  await page.fill('#s-sav', '15000'); await tick(50);
  ok(await txt(page, '#s-left') === 'ദിവസച്ചെലവിന് ബാക്കി₹3,0006 ദിവസത്തേക്ക് ദിവസം ₹500 വീതം മതിയാകും.' && await txt(page, '#s-dly-h') === '6 ദിവസം × ₹250 = ₹1,500. ₹1,500 മിച്ചം വരും. ₹500 ആക്കുക', 'and what changes while you type is translated as it changes', [await txt(page, '#s-left'), await txt(page, '#s-dly-h')]);
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/t3-split-ml.png' });
  await page.click('.sheet-head [data-close]'); await tick(300);
  await nav(page, 'bills'); await tick(100);
  ok(/Rent/.test(await txt(page, '#view')) && /തീയതി ചേർത്തിട്ടില്ല/.test(await txt(page, '#view')) && (await page.$$eval('[data-act=setday]', e => e.map(x => x.textContent)))[0] === 'തീയതി ചേർക്കുക', 'your own names stay as you wrote them', (await txt(page, '#view')).slice(0, 200));
  await nav(page, 'home'); await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await tabsT() === 'ഹോം|ചെലവുകൾ|ബില്ലുകൾ|പണം|ടൂളുകൾ' && await page.evaluate(() => document.documentElement.lang) === 'ml', 'the choice is remembered');
  await nav(page, 'salary'); await tick(100);
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=lang][data-l=en]'); await tick(100);
  c = await core(page);
  ok(c.lang === 'en' && await tabsT() === 'Home|Spends|Bills|Money|Tools' && await txt(page, '#bar-title') === 'Settings' && /Your data/.test(await txt(page, '#view')), 'English comes back whole');
  await nav(page, 'salary'); await tick(100);
  ok(await txt(page, '#payday-head') === 'Payday in 5 days' && !(await hasMl('#view')) && !(await hasMl('.tabs')), 'with no Malayalam left behind', await txt(page, '#payday-head'));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  // a new install can choose the language on the welcome
  s = await open(browser, { data: '', mock: { inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
  ok((await page.$$eval('#sheet .langsw button', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'English:true,മലയാളം:false,हिन्दी:false,தமிழ்:false', 'the welcome offers the language first');
  await page.click('#sheet .langsw [data-l=ml]'); await tick(100);
  ok(await txt(page, '#sheet-title') === 'ഉറുപ്പികയിലേക്ക് സ്വാഗതം' && await txt(page, '#sheet [data-sact=save]') === 'തുടങ്ങാം' && (await page.$$eval('#sheet .langsw button', e => e.map(x => x.getAttribute('aria-pressed')))).join() === 'false,true,false,false' && await txt(page, '#sheet-body .sig') === 'നിർമ്മിച്ചത് Sanjay Mohan', 'choosing Malayalam there changes the welcome in place', await txt(page, '#sheet-title'));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/t4-welcome-ml.png' });
  await page.click('[data-sact=save]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'എല്ലാം കണക്റ്റ് ആയിട്ടുണ്ടോ?' && await txt(page, '#lk-done') === 'ബാക്കി പിന്നീട് ചെയ്യാം', 'since 1.39 the list of what to connect follows, in the same language', await txt(page, '#sheet-title'));
  await pastList(page, tick);
  ok(await toastOf(page) === 'തയ്യാർ: ദിവസം ₹200. ആദ്യ ചെലവ് ഇവിടെ ചേർക്കൂ.' && (await core(page)).lang === 'ml', 'and the app starts in it', await toastOf(page));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  const mlS = JSON.parse(JSON.stringify(fullS)); mlS.core.lang = 'ml';
  s = await open(browser, { data: JSON.stringify(mlS), theme: 'dark', width: 320 }); page = s.page; tick = s.tick;
  const fitT = {};
  for (const t of ['home', 'log', 'month', 'bills', 'money', 'cards', 'salary', 'savings', 'limits', 'settings']) { await nav(page, t); await tick(150); fitT[t] = await overflow(page); }
  await nav(page, 'bills'); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(150); fitT.cal = await overflow(page);
  await page.screenshot({ path: SHOTS + '/t5-calendar-ml-dark-narrow.png', fullPage: true });
  ok(Object.keys(fitT).every(k => fitT[k] <= 0), 'every screen fits a narrow phone in Malayalam', fitT);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('U. version 1.12: alerts from the bank’s own app');
  const INBOX16 = load('inbox-16');
  // both the SMS and the bank app's alerts arrive: each transaction is counted once
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  ok(/Bank and payment apps/.test(await txt(page, '#view')) && /Read bank and payment notifications\s*Off\./.test(await txt(page, '#view')), 'the setting names bank apps too');
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await nfOn(page, tick);
  ok((await core(page)).nf.on === 1 && /On\. Anything that also has a bank SMS is counted once\./.test(await txt(page, '#view')), 'switched on');
  const incBefore = ((await core(page)).inc || []).length;
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, INBOX16);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  let t16 = await toastOf(page);
  items = (await dec(page)).filter(i => i.t >= at('2026-12-02', '14:31') && i.s);
  c = await core(page);
  ok(t16 === 'Logged 5 spends from SMS, ₹510. Logged 1 spend from your bank’s app, ₹85. 2 amounts that came in were noted as income, ₹2,800.', 'the SMS and the bank app’s alerts are read together', t16);
  const amts = a => items.filter(i => i.a === a);
  ok(items.length === 6 && amts(60).length === 1 && amts(220).length === 1 && amts(150).length === 1, 'a payment told by both is in the log once', items.map(i => i.a));
  ok(amts(40).length === 2 && amts(40).every(i => i.z && i.z[0] === 'b') && amts(40)[0].f !== amts(40)[1].f, 'two real payments of the same amount stay two, each matched to its own alert', amts(40).map(i => [i.f, i.z]));
  ok(amts(85).length === 1 && amts(85)[0].s[0] === 'b' && amts(85)[0].n === 'Modernbakery' && amts(85)[0].m === 'upi' && amts(85)[0].i === '1234', 'a payment only the bank app told of is logged from it', amts(85));
  ok(amts(220)[0].s[0] !== 'b' && amts(220)[0].z, 'different wording and no reference number still match by amount, account and time');
  const newInc = c.inc.slice(incBefore);
  ok(newInc.length === 2 && newInc[0].a === 2500 && newInc[0].k[0] !== 'b' && newInc[1].a === 300 && newInc[1].k[0] === 'b' && newInc[1].i === '1234', 'money in is noted once, and what only the app told of is noted too', newInc.map(x => [x.a, x.k]));
  ok(c.accts['1234'].b === 9660 && c.accts['1234'].b0 === 9740 && c.accts['1234'].d.length === 2 && c.accts['4321'].b === 730 && c.accts['4321'].e === 0, 'the balance is the newest one stated, less what went out after it with no balance in the message', [c.accts['1234'], c.accts['4321']]);
  ok(c.twins.filter(x => x.by.length === 2).length === 5 && (await page.evaluate(() => window.__nv.calls)).some(x => x === 'bankDone:' + at('2026-12-02', '14:56')), 'the phone is told the alerts were taken in');
  await page.evaluate(() => window.TP.onResume()); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok((await dec(page)).filter(i => i.t >= at('2026-12-02', '14:31') && i.s).length === 6 && (await core(page)).inc.length === incBefore + 2, 'opening the app again adds nothing twice');
  await nav(page, 'log'); await tick(150);
  await page.click('button.row:has-text("Modernbakery")'); await tick(200);
  ok(/The bank app’s alert/.test(await txt(page, '#sheet details.raw summary')), 'the entry says it came from the bank app', await txt(page, '#sheet'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'salary'); await tick(150);
  ok(/Money in.{0,12}Wed 2 Dec, a\/c 1234, from the bank app/.test(await txt(page, '#pl-in')) && /Neft-Rahul K S.{0,12}Wed 2 Dec, a\/c 1234, from SMS/.test(await txt(page, '#pl-in')), 'and so does the income', await txt(page, '#pl-in'));
  // reading the last 35 days of SMS again must not bring the matched ones back
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=rescan]'); await tick(300);
  ok((await dec(page)).filter(i => i.t >= at('2026-12-02', '14:31') && i.s).length === 6 && (await core(page)).inc.length === incBefore + 2, 'reading old messages again changes nothing', await toastOf(page));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // no SMS access at all: everything comes from the bank app, and allowing SMS later does not double it
  s = await open(browser, { mock: { inbox: INBOX16 } }); page = s.page; tick = s.tick;
  const b0 = (await dec(page)).length, i0 = ((await core(page)).inc || []).length;
  await nav(page, 'settings'); await tick(100);
  await nfOn(page, tick);
  ok(/Without SMS access everything is logged from these notifications\./.test(await txt(page, '#view')), 'says what happens with SMS access off');
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  t16 = await toastOf(page);
  ok(t16 === 'Logged 5 spends from your bank’s app, ₹445. 2 amounts that came in were noted as income, ₹2,800.', 'with SMS access off the bank app’s alerts are enough', t16);
  items = (await dec(page)).slice(b0);
  ok(items.length === 5 && items.every(i => i.s[0] === 'b') && (await core(page)).inc.length === i0 + 2, 'five payments and two credits from alerts alone', items.map(i => i.a));
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(300);
  ok(await page.isVisible('[data-sact=month]'), 'allowing SMS later asks how far back to read');
  await page.click('[data-sact=month]'); await tick(300);
  t16 = await toastOf(page);
  items = (await dec(page)).slice(b0); c = await core(page);
  ok(items.length === 6 && items.filter(i => i.a === 150 && i.s[0] !== 'b').length === 1 && items.filter(i => i.a === 40).length === 2 && c.inc.length === i0 + 2, 'the SMS for what is already logged are matched, only the new one is added', [t16, items.map(i => [i.a, i.s.slice(0, 2), (i.z || '').slice(0, 2)])]);
  ok(/Logged 1 spend from SMS, ₹150\./.test(t16), 'and the summary counts only that one', t16);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // three tellings of one payment: the payment app, the bank's SMS and the bank's app
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await nfOn(page, tick);
  const b1 = (await dec(page)).length;
  const gp = [{ ts: at('2026-12-02', '14:31') + 5000, a: 60, who: 'Sree Tea Stall', app: 'Google Pay', k: 'nT', raw: 'Sree Tea Stall: You paid ₹60.00' },
              { ts: at('2026-12-02', '14:33') + 4000, a: 85, who: 'Modern Bakery', app: 'Google Pay', k: 'nU', raw: 'Modern Bakery: You paid ₹85.00' }];
  await page.evaluate(([x, n]) => { window.__st.inbox = x; window.__st.notifs = n; window.__persist(); }, [INBOX16, gp]);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  items = (await dec(page)).slice(b1);
  const teaU = items.filter(i => i.a === 60), bak = items.filter(i => i.a === 85);
  ok(items.length === 6 && teaU.length === 1 && teaU[0].q === 'nT' && teaU[0].z && teaU[0].z[0] === 'b', 'SMS, bank app and payment app together still make one entry', teaU);
  ok(bak.length === 1 && bak[0].s[0] === 'b' && bak[0].q === 'nU' && !bak[0].nt, 'bank app and payment app with no SMS make one entry too', bak);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('V. version 1.12: Ask understands more');
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'ask'); await tick(200);
  const askV = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop(); };
  const askChips = await page.$$eval('#sheet .chips .chip', e => e.map(x => x.textContent));
  ok(askChips.length === 12 && askChips.includes('What came in this month?') && askChips.includes('Compare with last month') && askChips.includes('My last 5 spends') && askChips.includes('What do I owe?'), 'more questions are offered to tap', askChips);
  await askV('chai 20 cash'); await askV('lunch 120'); await askV('petrol 300 yesterday');
  let av = await askV('my last 2 spends');
  ok(av === 'Your last 2 spends:\nWed 2 Dec: ₹120 Lunch, UPI\nWed 2 Dec: ₹20 Chai, Cash', 'the last spends, newest first', av);
  av = await askV('biggest spend today');
  ok(av === 'The biggest spend today:\n₹120 Lunch, Wed 2 Dec', 'the biggest spend of a day', av);
  av = await askV('how many spends today');
  ok(av === '3 spends today, ₹150 in all.', 'a count', av);
  av = await askV('average per day');
  ok(av === 'About ₹300 a day this month: ₹600 over 2 days, in 6 spends. Your daily limit is ₹250.', 'an average', av);
  av = await askV('what did i spend on 1 dec');
  ok(av === '₹450 on Tue 1 Dec, across 3 spends.', 'a date in the question', av);
  av = await askV('food in the last 7 days');
  ok(av === '₹260 on food in the last 7 days, across 2 spends.', 'a number of days is a time, not “will it last”', av);
  const nBefore = (await dec(page)).length;
  av = await askV('spends on 28 nov');
  ok(av === 'Nothing logged on Sat 28 Nov.' && (await dec(page)).length === nBefore, 'the day in a date is never logged as rupees', av);
  av = await askV('how do i pay mostly');
  ok(av === 'How you paid this month:\nUPI: ₹420 (70%)\nCards: ₹140 (23%)\nCash: ₹40 (7%)', 'how it was paid', av);
  av = await askV('when is payday');
  ok(av === 'Payday is in 5 days, Mon 7 Dec. It’s set to day 7 of the month, with a salary of ₹42,000.', 'payday', av);
  av = await askV('what is my salary');
  ok(/^Your salary is set to ₹42,000, on day 7 of the month\. The next payday is in 5 days, Mon 7 Dec\./.test(av), 'the salary', av);
  av = await askV('what is the date today');
  ok(av === 'Today is Wednesday, 2 December 2026. 29 days left in December, and payday is in 5 days.', 'the date', av);
  av = await askV('did i pay rent');
  ok(av === 'Not yet. Rent, ₹6,000 a month: no due date set.', 'a bill asked for by name', av);
  av = await askV('scooter emi');
  ok(av === 'Scooter EMI, ₹3,000 a month: paid. Next on 2 Jan.\n9 payments left, to Sep 2027.', 'an EMI by name, with what is left', av);
  av = await askV('how is my emergency fund');
  ok(/^Emergency Fund: ₹31,200 saved of ₹1,20,000 \(26%\)\. ₹88,800 to go, about 12 more months at ₹8,000 a month\./.test(av), 'a goal by name', av);
  av = await askV('aster zone card bill');
  ok(/^Aster Zone\n/.test(av) && /₹0 is owed on it now\./.test(av), 'a card by name', av);
  av = await askV('what do i owe');
  ok(av === 'You owe about ₹2,07,140.\nSlate Credit: ₹140\nScooter EMI: ₹27,000 left\nPersonal loan: ₹1,80,000 left', 'everything owed', av);
  // things you can tell it
  av = await askV('received 500 from rahul');
  c = await core(page);
  ok(/^Noted ₹500 from Rahul as money in\./.test(av) && c.inc.length === 1 && c.inc[0].a === 500 && c.inc[0].n === 'Rahul' && c.inc[0].d === '2026-12-02' && (await dec(page)).length === nBefore, 'money that came in is noted as income, not logged as a spend', [av, c.inc]);
  av = await askV('undo');
  ok(av === 'Removed that ₹500 from income.' && (await core(page)).inc.length === 0, 'and can be taken back', av);
  av = await askV('received 2000 from acme design');
  ok(/^Noted ₹2,000 from Acme design as money in\./.test(av) && (await core(page)).inc[0].a === 2000, 'an amount like 2000 is not mistaken for a year', av);
  av = await askV('income minus spending');
  ok(av === '₹2,000 came in this month. ₹600 went on daily spends. That leaves ₹1,400.', 'what came in against what went out', av);
  av = await askV('rent paid');
  c = await core(page);
  ok(av === 'Rent marked paid for December. It isn’t counted as a daily spend. Say “undo” if that’s wrong.' && c.bills.find(b => b.name === 'Rent').paid['2026-12'] === 1 && (await dec(page)).length === nBefore, 'a bill can be marked paid by saying so', av);
  av = await askV('undo');
  ok(av === 'Rent is back to unpaid.' && !(await core(page)).bills.find(b => b.name === 'Rent').paid['2026-12'], 'and that can be taken back too', av);
  av = await askV('rent 6000');
  ok(/^Rent marked paid for December\./.test(av) && (await dec(page)).length === nBefore, 'a bill typed with its amount is the bill, not a daily spend', av);
  av = await askV('no spend today');
  ok(av === 'Today already has 3 spends logged, ₹150, so it isn’t a no-spend day.', 'a no-spend day is refused when something is logged', av);
  // Malayalam, in its own letters and in English letters
  av = await askV('ഇന്ന് എത്ര ചെലവായി');
  ok(av === 'ഇന്ന്: ₹150 ചെലവായി (3 ചെലവുകൾ).', 'a question in Malayalam, answered in Malayalam', av);
  av = await askV('innale ethra chelavu');
  ok(av === '₹450 yesterday, across 3 spends.', 'and in Malayalam typed with English letters', av);
  av = await askV('വാടക അടച്ചോ');
  ok(av === 'അടച്ചു. Rent, മാസം ₹6,000: ഈ മാസത്തേത് അടച്ചു.', 'a Malayalam question is answered, not taken as an instruction', av);
  // about the app itself
  av = await askV('is my data safe');
  ok(/^Everything stays on this phone\. The app has no internet permission/.test(av), 'privacy', av);
  av = await askV('is it online');
  ok(/^Everything stays on this phone/.test(av), 'and when asked whether it is online', av);
  av = await askV('simply online card bill');
  ok(/^Simply Online/.test(av) && !/Everything stays on this phone/.test(av), 'a card with “Online” in its name is answered as the card, not as a privacy question', av);
  av = await askV('how do i add a bill');
  ok(/^Go to the Bills tab\. Add a bill adds one/.test(av), 'how to do something', av);
  av = await askV('who made this app');
  ok(av === 'Uruppika is made by Sanjay Mohan.', 'who made it', av);
  av = await askV('compare with last month');
  ok(/^This month so far: ₹600\. The first 2 days of November: ₹0\./.test(av), 'this month against the last', av);
  av = await askV('set salary to 45000');
  ok(/^Go to Tools, then Salary plan, and tap Change the split\./.test(av) && (await dec(page)).length === nBefore && (await core(page)).salary === 42000, 'changing the salary is pointed to its place, never logged as a spend', av);
  av = await askV('rahul paid me 300');
  ok(/^Noted ₹300 from Rahul as money in\./.test(av) && (await core(page)).inc.some(x => x.a === 300 && x.n === 'Rahul') && (await dec(page)).length === nBefore, '“paid me” is money in', av);
  av = await askV('undo');
  ok(av === 'Removed that ₹300 from income.' && (await core(page)).inc.length === 1, 'and is taken back the same way', av);
  av = await askV('acme');
  ok(/^₹2,000 came in this month from Acme design, in 1 entry\./.test(av), 'a name on its own finds who paid', av);
  av = await askV('xyzzy plugh');
  ok(/^I didn’t catch that\. Try “how much is left today”/.test(av) && av.length < 220, 'a miss gets a short nudge, not the whole list', av);
  // the earlier kinds still answer as before
  av = await askV('set daily limit to 300');
  ok(av === 'Daily limit set to ₹300.' && (await core(page)).daily === 300, 'setting the limit still works', av);
  av = await askV('top up 200 jio');
  ok(/^Logged ₹200 for top up jio/.test(av), 'a spend that starts like a question word is still logged', av);
  av = await askV('undo');
  ok(av === 'Removed that spend.', 'undo takes back the newest thing told', av);
  await page.click('#sheet .chips .chip[data-q="My last 5 spends"]'); await tick(150);
  av = (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop();
  ok(/^Your last 5 spends:\nWed 2 Dec: ₹120 Lunch, UPI/.test(av), 'a new suggestion answers when tapped', av);
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/v1-ask.png' });
  ok(await overflow(page) <= 0, 'the Ask sheet still fits', await overflow(page));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('W. version 1.13: his banks by name, apps picked by hand, banks in WhatsApp and mail, Ask in Malayalam');
  const INBOX17 = load('inbox-17');
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  ok(!(await page.$('input[data-nfchat]')) && !(await page.$('[data-act=pickapps]')), 'the extra choices stay hidden until reading notifications is on');
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await nfOn(page, tick);
  ok(/Bank alerts in Messages, WhatsApp and email\s*Off\. Chats, mail and the messages app are not looked at\./.test(await txt(page, '#view')) && await txt(page, '#nf-apps') === 'Banks’ and payment apps are read already', 'WhatsApp and mail are off to begin with, and the built-in apps are named as read', await txt(page, '#nf-apps'));
  let stW = await page.evaluate(() => window.__st.status);
  ok(/(^|\n)nfchat=0(\n|$)/.test(stW) && /(^|\n)apps=(\n|$)/.test(stW) && /(^|\n)noapps=(\n|$)/.test(stW), 'the background code is told nothing extra is read', stW.split('\n').filter(l => /^(nf|apps|noapps)/.test(l)));
  await page.click('input[data-nfchat]'); await tick(100);
  ok(/On\. Only a message whose sender is a bank is looked at/.test(await txt(page, '#view')) && (await core(page)).nf.chat === 1, 'turning on WhatsApp and mail says exactly what is read');
  await page.click('[data-act=pickapps]'); await tick(200);
  let rowsW = await page.$$eval('#ap-list li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim() + ':' + (x.querySelector('input') ? x.querySelector('input').checked : '')));
  ok(await txt(page, '#sheet-title') === 'Apps to read' && rowsW.length === 9 && rowsW.slice(0, 6).every(r => /:true$/.test(r)) && rowsW.some(r => r === 'TribePayment app:true') === false && rowsW.includes('Tribe:false') && rowsW.includes('YONO SBIBank app:true') && rowsW.includes('GPayPayment app:true') && !rowsW.some(r => /WhatsApp/.test(r)),
    'the chooser lists the phone’s apps, built-in ones ticked first, and leaves WhatsApp to its own switch', rowsW);
  await page.fill('#ap-q', 'tri'); await tick(100);
  ok((await page.$$eval('#ap-list li', e => e.map(x => x.textContent.trim()))).join() === 'Tribe', 'an app can be found by name');
  await page.check('#ap-list input[data-p="com.tribe.pay"]'); await tick(50);
  await page.fill('#ap-q', 'paytm'); await tick(100);
  await page.uncheck('#ap-list input[data-p="net.one97.paytm"]'); await tick(50);
  await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); stW = await page.evaluate(() => window.__st.status);
  ok(await toastOf(page) === '1 app added, 1 switched off.' && c.nf.apps.length === 1 && c.nf.apps[0].p === 'com.tribe.pay' && c.nf.apps[0].n === 'Tribe' && c.nf.off.join() === 'net.one97.paytm' && await txt(page, '#nf-apps') === '1 app added by you, 1 switched off', 'an app is added and a built-in one switched off', [await toastOf(page), c.nf]);
  ok(/(^|\n)nfchat=1(\n|$)/.test(stW) && /(^|\n)apps=com\.tribe\.pay\|Tribe(\n|$)/.test(stW) && /(^|\n)noapps=net\.one97\.paytm(\n|$)/.test(stW), 'and the background code is told which', stW.split('\n').filter(l => /^(nf|apps|noapps)/.test(l)));
  await page.click('[data-act=pickapps]'); await tick(200);
  rowsW = await page.$$eval('#ap-list li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim() + ':' + x.querySelector('input').checked));
  ok(rowsW.includes('Tribe:true') && rowsW.includes('PaytmPayment app:false') && rowsW.indexOf('Tribe:true') < rowsW.indexOf('PaytmPayment app:false'), 'the choice is remembered when the chooser opens again', rowsW);
  await page.click('.sheet-head [data-close]'); await tick(100);

  // his banks: SMS, the bank's app, the bank in WhatsApp and in mail, and an app picked by hand
  const iW = ((await core(page)).inc || []).length, dW = (await dec(page)).length;
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, INBOX17);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  const tW = await toastOf(page);
  ok(tW === 'Logged 4 spends from SMS, ₹839. Logged 1 spend from your bank’s app, ₹75. 3 amounts that came in were noted as income, ₹42,300.82.', 'everything is read in one go', tW);
  items = (await dec(page)).slice(dW); c = await core(page);
  const oneW = a => items.filter(i => i.a === a);
  ok(items.length === 5 && oneW(60).length === 1 && oneW(60)[0].z && oneW(60)[0].n === 'Sree Tea Stall', 'SBI: the SMS and YONO’s alert make one entry', oneW(60));
  ok(oneW(250).length === 1 && oneW(250)[0].i === '4411' && oneW(250)[0].s[0] !== 'b', 'Kotak: the SMS and the bank’s WhatsApp message make one entry', oneW(250));
  ok(oneW(180).length === 1 && c.twins.find(x => x.a === 180).by.length === 3, 'IDFC FIRST: SMS, app and mail, three tellings, one entry', c.twins.find(x => x.a === 180));
  ok(oneW(75).length === 1 && oneW(75)[0].s[0] === 'b' && oneW(75)[0].n === 'Chai Point', 'an alert from the app picked by hand is logged', oneW(75));
  ok(!items.some(i => i.a === 99), 'a WhatsApp message that names no account is not kept');
  const incW = c.inc.slice(iW);
  ok(incW.length === 3 && incW[0].a === 42000 && incW[0].s === 1 && incW[0].n === 'Salary from Xyz Tech Pvt Ltd' && incW[2].a === 300 && incW[2].i === '3017' && incW[1].a === 0.82 && incW[1].n === 'Interest' && incW[1].k[0] === 'b',
    'the salary is named after who paid it, and slice’s daily interest is noted as interest', incW.map(x => [x.a, x.n, x.s]));
  ok(c.accts['5678'].bk === 'SBI' && c.accts['1234'].bk === 'SBI' && c.accts['9911'].bk === 'IDFC FIRST' && c.accts['4321'].bk === 'slice' && c.accts['4321'].p === 1, 'each account knows its bank', c.accts);
  await nav(page, 'money'); await tick(200);
  const bankRows = await page.$$eval('#mn-banks li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(bankRows.length === 6 && bankRows.some(r => /^SBI, ending 1234From an SMS on Wed 2 Dec₹6,250\.5$/.test(r)) && bankRows.some(r => /^SBI, ending 5678From an SMS on Wed 2 Dec₹51,234\.5$/.test(r)) && bankRows.some(r => /^IDFC FIRST, ending 9911From the bank app on Wed 2 Dec₹5,250\.5$/.test(r)) && bankRows.some(r => /^slice, ending 4321From the bank app on Wed 2 Dec₹3,200\.82$/.test(r)),
    'the Money tab names each account by its bank', bankRows);
  ok(bankRows.includes('Kotak, ending 4411Balance not stated by the bank. Tap to enter itSet') && bankRows.includes('Kerala Bank, ending 3017Balance not stated by the bank. Tap to enter itSet') && /^₹65,936In 4 bank accounts\./.test((await txt(page, '#mn-have')).replace('Money you have', '')),
    'an account whose messages give no balance is listed all the same, and left out of the total', [bankRows.slice(-2), await txt(page, '#mn-have')]);
  await page.click('#mn-banks [data-act=acct][data-id="1234"]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'SBI, ending 1234' && await txt(page, '#ac-flow') === 'In December, ₹409 went out and ₹0 came in.' && (await page.$$eval('#ac-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).join('|') === 'OtherWed 2 Dec−₹349|Sree Tea StallWed 2 Dec−₹60' && await page.getAttribute('#ac-name', 'placeholder') === 'SBI savings',
    'an account’s sheet shows what moved through it', [await txt(page, '#ac-flow'), await page.$$eval('#ac-rows li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))]);
  await page.fill('#ac-name', 'SBI salary'); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok((await page.$$eval('#mn-banks li', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).some(r => /^SBI salaryEnding 1234, from an SMS on Wed 2 Dec₹6,250\.5$/.test(r)), 'a name you give replaces the bank’s');
  await page.click('#mn-banks [data-act=acct][data-id="5678"]'); await tick(200);
  ok(await txt(page, '#ac-flow') === 'In December, ₹0 went out and ₹42,000 came in.' && /Salary from Xyz Tech Pvt LtdWed 2 Dec\+₹42,000/.test(await txt(page, '#ac-rows')), 'and money that came in shows on its account', await txt(page, '#ac-rows'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'ask'); await tick(200);
  const askW = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop(); };
  let aw = await askW('sbi balance');
  ok(aw.split('\n').sort().join('|') === 'SBI salary: ₹6,250.5, from an SMS on Wed 2 Dec.|SBI, ending 5678: ₹51,234.5, from an SMS on Wed 2 Dec.', 'Ask finds accounts by their bank, all of them when there are two', aw);
  aw = await askW('slice balance');
  ok(aw === 'slice, ending 4321: ₹3,200.82, from the bank app on Wed 2 Dec.', 'and one by its bank', aw);
  aw = await askW('sbi salary balance');
  ok(aw === 'SBI salary: ₹6,250.5, from an SMS on Wed 2 Dec.', 'the name you gave picks out the one account', aw);
  // asked in Malayalam letters, answered in Malayalam, with the app still in English
  const nW = (await dec(page)).length;
  aw = await askW('ഇന്ന് എത്ര ചെലവായി');
  ok(aw === 'ഇന്ന്: ₹924 ചെലവായി (6 ചെലവുകൾ).', 'a question in Malayalam letters is answered in Malayalam', aw);
  aw = await askW('ശമ്പളം വന്നോ');
  ok(aw === 'വന്നു. ഈ മാസം ₹42,000 വന്നു (1 എൻട്രി).\n2 ഡിസം, ബുധൻ: ₹42,000 · ശമ്പളം · Xyz Tech Pvt Ltd', 'did the salary come', aw);
  aw = await askW('ആകെ എത്ര പണമുണ്ട്');
  ok(/^ആകെ ₹65,936\.32 ഉണ്ട്\.\n/.test(aw) && /SBI, 5678-ൽ അവസാനിക്കുന്നത്: ₹51,234\.5/.test(aw) && /കാർഡുകളിൽ ₹140 കൊടുക്കാനുണ്ട്; അത് കഴിഞ്ഞാൽ ₹65,796\.32\.$/.test(aw), 'everything held, account by account', aw);
  aw = await askW('എന്തൊക്കെ അടയ്ക്കാനുണ്ട്');
  ok(/^Rent, ₹6,000: തീയതി ചേർത്തിട്ടില്ല\.\n/.test(aw) && /ഈ മാസം ഇനി അടയ്ക്കാനുള്ളത്: ₹13,500\.$/.test(aw), 'what is due', aw);
  aw = await askW('അവസാനത്തെ 2 ചെലവുകൾ');
  ok(aw === 'അവസാനത്തെ 2 ചെലവുകൾ:\n2 ഡിസം, ബുധൻ: ₹349 · മറ്റുള്ളവ, ബാങ്ക് ട്രാൻസ്ഫർ\n2 ഡിസം, ബുധൻ: ₹75 · Chai Point, UPI' && (await dec(page)).length === nW, 'the count in “last 2 spends” is not logged as ₹2', aw);
  aw = await askW('how much did i spend today');
  ok(aw === '₹924 today, across 6 spends.', 'an English question is still answered in English', aw);
  // with the app itself set to Malayalam, every answer is
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=lang][data-l=ml]'); await tick(200);
  const stM = await txt(page, '#view');
  ok(/Messages, WhatsApp, ഇമെയിൽ വഴിയുള്ള ബാങ്ക് അറിയിപ്പുകൾ/.test(stM) && /വായിക്കേണ്ട ആപ്പുകൾ തിരഞ്ഞെടുക്കുക\s*1 ആപ്പ് നിങ്ങൾ ചേർത്തു, 1 എണ്ണം ഓഫാക്കി/.test(stM), 'the new settings are in Malayalam', stM.slice(stM.indexOf('WhatsApp'), stM.indexOf('WhatsApp') + 300));
  ok(/(^|\n)lang=ml(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the background code is told the language, for its notifications and the widget');
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/w1-settings-ml.png', fullPage: true });
  await page.click('[data-nav=ask]'); await tick(200);
  aw = await askW('how much did i spend today');
  ok(aw === 'ഇന്ന്: ₹924 ചെലവായി (6 ചെലവുകൾ).', 'in Malayalam an English question gets a Malayalam answer', aw);
  aw = await askW('when is payday');
  ok(aw === 'ശമ്പളദിവസം 5 ദിവസം കഴിഞ്ഞ്, 7 ഡിസം, തിങ്കൾ. മാസത്തിലെ 7-ാം തീയതി എന്നാണ് ചേർത്തിരിക്കുന്നത്; ശമ്പളം ₹42,000. അവസാനം കുറിച്ച ശമ്പളം: ₹42,000, 2 ഡിസം, ബുധൻ.', 'payday', aw);
  aw = await askW('chai 20 cash');
  ok(/^ചേർത്തു: ₹20 · Chai \(ചായയും പലഹാരവും\)\. ക്യാഷ് വഴി\.\n/.test(aw) && (await dec(page)).length === nW + 1, 'a spend told in English is logged and confirmed in Malayalam', aw);
  aw = await askW('undo');
  ok(aw === 'ആ ചെലവ് നീക്കി.' && (await dec(page)).length === nW, 'undo', aw);
  aw = await askW('rent paid');
  ok(aw === 'Rent ഈ മാസത്തേത് അടച്ചതായി അടയാളപ്പെടുത്തി. ദിവസച്ചെലവിൽ കൂട്ടിയിട്ടില്ല. തെറ്റിയെങ്കിൽ “undo” എന്ന് പറയൂ.', 'an instruction is confirmed in Malayalam', aw);
  aw = await askW('വാടക അടച്ചോ');
  ok(aw === 'അടച്ചു. Rent, മാസം ₹6,000: ഈ മാസത്തേത് അടച്ചു.', 'and asked about in Malayalam', aw);
  aw = await askW('compare with last month');
  ok(/^ഈ മാസം ഇതുവരെ: ₹1,074\. നവംബർ ആദ്യ 2 ദിവസം: ₹0\. അന്ന് ഒന്നും ചേർത്തിട്ടില്ല\.$/.test(aw), 'a comparison', aw);
  aw = await askW('xyzzy plugh');
  ok(/^മനസ്സിലായില്ല\. “ഇന്ന് എത്ര ബാക്കി”/.test(aw), 'a miss is explained in Malayalam', aw);
  aw = await askW('give me tips');
  ok(/[A-Za-z]{4}/.test(aw), 'an answer with no Malayalam wording yet falls back to English rather than failing', aw.slice(0, 80));
  await new Promise(r => setTimeout(r, 500)); await page.screenshot({ path: SHOTS + '/w2-ask-ml.png' });
  ok(await overflow(page) <= 0, 'the Ask sheet fits in Malayalam', await overflow(page));
  aw = await askW('kotak balance');
  ok(aw === 'Kotak, 4411-ൽ അവസാനിക്കുന്നത്: ബാങ്കിന്റെ മെസേജുകളിൽ ബാലൻസ് പറയുന്നില്ല. പണം ടാബിൽ നൽകൂ.', 'an account with no balance yet says so', aw);
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('[data-nav=back]'); await tick(100);
  await page.click('a[data-tab=cards]'); await tick(200);
  await page.click('#mn-banks [data-act=acct][data-id="4411"]'); await tick(200);
  ok(/ഈ അക്കൗണ്ടിന്റെ ബാങ്ക് മെസേജുകളിൽ ബാലൻസ് പറയുന്നില്ല/.test(await txt(page, '#ac-say')) && await page.inputValue('#ac-bal') === '', 'its sheet asks for the balance', await txt(page, '#ac-say'));
  await page.fill('#ac-bal', '8000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  ok(c.accts['4411'].b === 8000 && c.accts['4411'].u === 0 && c.accts['4411'].h === 1 && /Kotak, 4411-ൽ അവസാനിക്കുന്നത്നിങ്ങൾ നൽകിയത്, 2 ഡിസം, ബുധൻ₹8,000/.test(await txt(page, '#mn-banks')), 'a balance entered by hand is kept and shown as yours', [c.accts['4411'], (await txt(page, '#mn-banks')).slice(0, 200)]);
  const INBOX17B = load('inbox-17b');
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, { normal: INBOX17.normal.concat(INBOX17B.normal), debug: INBOX17.debug.concat(INBOX17B.debug), bank: INBOX17.bank });
  await page.click('a[data-tab=home]'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page);
  ok(c.accts['9911'].b === 5150.5 && c.accts['9911'].e === 1 && c.accts['4411'].b === 7880 && c.accts['4411'].e === 1 && c.accts['4411'].b0 === 8000, 'a debit whose message states no balance still takes it off the last known one', [c.accts['9911'], c.accts['4411']]);
  await page.click('a[data-tab=cards]'); await tick(200);
  ok(/IDFC FIRST, 9911-ൽ അവസാനിക്കുന്നത്2 ഡിസം, ബുധൻ വരെയുള്ള മെസേജുകൾ വച്ച് കണക്കാക്കിയത്₹5,150\.5/.test(await txt(page, '#mn-banks')), 'and the Money tab says the figure was worked out', (await txt(page, '#mn-banks')).slice(0, 400));
  await page.evaluate(() => window.TP.onResume()); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page);
  ok(c.accts['9911'].b === 5150.5 && c.accts['4411'].b === 7880, 'reading again does not take it off twice', [c.accts['9911'].b, c.accts['4411'].b]);
  await page.click('#mn-banks [data-act=acct][data-id="3017"]'); await tick(200);
  await page.click('#sheet [data-sact=del]'); await tick(200);
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=rescan]'); await tick(300);
  c = await core(page);
  ok(!c.accts['3017'] && c.acNo.includes('3017'), 'an account you told it to forget does not come back from messages that state no balance', Object.keys(c.accts));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('X. version 1.14: charges, foreign money, debits told ahead, a bounce, a low balance, a deposit, a loan');
  const INBOX18 = load('inbox-18'), INBOX18B = load('inbox-18b');
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await nfOn(page, tick);
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, INBOX18);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  let tx = await toastOf(page);
  c = await core(page); items = await dec(page);
  const feeA = items.find(i => i.a === 17.7), feeB = items.find(i => i.a === 500);
  ok(feeA && feeA.fe === 1 && feeA.c === 'fees' && feeA.o === 1 && feeA.x === 'manual' && feeA.n === 'SMS charges' && feeB && feeB.fe === 1 && feeB.n === 'Late payment fee' && feeB.m === 'card', 'a bank’s own charge is named, filed under Bank charges and kept out of the daily limit', [feeA, feeB]);
  ok(/2 bank charges were noted, ₹517\.7\./.test(tx) && /2 debits the bank announced are listed as coming up\./.test(tx) && /A payment that did not go through was noted\./.test(tx) && /A loan that was paid in was kept out of income\./.test(tx) && /A spend in foreign money needs its rupee amount\./.test(tx), 'the summary says what else was found', tx);
  ok(c.up.length === 2 && c.up.some(u => u.a === 199 && u.d === '2026-12-05' && u.n === 'Netflix' && u.i === '1234') && c.up.some(u => u.a === 12000 && u.d === '2026-12-04' && u.n === 'Bajaj Finance'), 'a debit told ahead by SMS and by the bank’s app is kept once', c.up);
  ok(c.accts['1234'].b === 8955 && c.accts['1234'].bk === 'SBI' && c.accts['4411'].b === 412.5, 'the balances follow, and a low-balance alert sets its account’s figure', [c.accts['1234'], c.accts['4411']]);
  ok(!c.inc.some(x => x.a === 50000) && c.al.some(x => x.t === 'loan' && x.a === 50000 && x.i === '9911'), 'a loan paid in is not income', [c.inc, c.al]);
  const fdIt = items.find(i => i.a === 10000);
  ok(fdIt && fdIt.o === 1 && fdIt.x === 'save' && fdIt.n === 'Fixed deposit' && c.al.some(x => x.t === 'fd' && x.a === 10000), 'money put into a deposit is savings, not a spend', fdIt);
  ok(c.fxq.length === 1 && c.fxq[0].fx === 'USD' && c.fxq[0].fa === 9.99 && !items.some(i => /Spotify/.test(i.n || '')), 'a spend in dollars waits for its rupee amount', c.fxq);
  let home = await txt(page, '#view');
  ok(/₹3,200 to Bajaj Finance did not go through/.test(home) && /SBI, ending 1234 did not have enough, or the bank turned it down, on Wed 2 Dec\./.test(home), 'a bounced mandate is told on Home', home.slice(0, 400));
  ok(/USD 9\.99 at Spotify/.test(home) && /₹12,000 for Bajaj Finance leaves SBI, ending 1234 on Fri 4 Dec/.test(home) && /That account has ₹8,955\. Add ₹3,045 before then\./.test(home), 'and so are the dollars, and the debit the account will not cover', home.slice(0, 900));
  ok(/Kotak, ending 4411 is down to ₹412\.5/.test(home) && (await page.$$('.callout[data-al]')).length === 4, 'the low balance is told, and four notices show at most', (await page.$$('.callout[data-al]')).length);
  ok(/Netflix\s*Taken by itself, in 3 days, 5 Dec\s*₹199\s*Done/.test(home) && /Bajaj Finance\s*Taken by itself, in 2 days, 4 Dec\s*₹12,000/.test(home), 'both show under what is coming up', home.slice(home.indexOf('Coming up')));
  let st18 = await page.evaluate(() => window.__st.status);
  ok(/(^|\n)due=2026-12-05\|199\|Netflix(\n|$)/.test(st18) && /(^|\n)due=2026-12-04\|12000\|Bajaj Finance(\n|$)/.test(st18) && /(^|\n)hide=0(\n|$)/.test(st18) && /(^|\n)cats=[a-z]+\|[^;\n]+;[a-z]+\|[^;\n]+;[a-z]+\|[^;\n]+(\n|$)/.test(st18), 'the phone side is told of them for the morning reminder, and which categories to offer', st18.split('\n').filter(l => /^(due|cats|hide|salwait|min)=/.test(l)));
  // the dollars: enter what it came to
  await page.click('[data-act=fxask]'); await tick(200);
  ok(/USD 9\.99 at Spotify/.test(await txt(page, '#sheet-title')) && /USD 9\.99 spent on your SBI Credit Card/.test(await txt(page, '#sheet-body .sms')), 'its sheet shows the message');
  await page.fill('#fx-amt', '850'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); items = await dec(page);
  const spot = items.find(i => i.a === 850);
  ok(spot && spot.fx === 'USD 9.99' && !spot.fq && spot.m === 'card' && spot.w === 'Spotify' && c.fxq.length === 0 && Math.abs(c.fxr.USD - 85.0851) < 0.001 && /Logged ₹850\. One USD is taken as ₹85\.09 from now on\./.test(await toastOf(page)), 'it is logged, and the rate is kept', [spot, c.fxr, await toastOf(page)]);
  // dismissing a notice lets the next one show
  await page.click('[data-act=aldrop]'); await tick(100);
  home = await txt(page, '#view');
  ok(!/did not go through/.test(home) && /₹50,000 of a loan came into IDFC FIRST, ending 9911/.test(home), 'a dismissed notice makes room for the next', home.slice(0, 500));
  await page.click('[data-act=alloan]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Add an EMI or loan' && await page.inputValue('#b-bal') === '50000', 'the loan’s notice opens the EMI form with the balance filled in', await page.inputValue('#b-bal'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  // the notice for the 12,000 goes with an OK and stays gone
  await page.click('.callout[data-al=seenit] [data-act=seenit]'); await tick(100);
  home = await txt(page, '#view');
  ok(!/₹12,000 for Bajaj Finance leaves/.test(home) && /₹10,000 went into a deposit/.test(home), 'the shortfall notice is dismissed with OK');
  await page.click('[data-act=alfd]'); await tick(200);
  c = await core(page);
  ok(c.nw.items.length === 1 && c.nw.items[0].n === 'Fixed deposit' && c.nw.items[0].v === 10000 && c.nw.items[0].k === 'a' && !c.al.some(x => x.t === 'fd'), 'the deposit can be added to what you own in one tap', c.nw.items);
  // Money: the charges
  await nav(page, 'money'); await tick(200);
  let mny = await txt(page, '#view');
  ok(/Bank charges, 2026\s*₹517\.7 in 2 charges so far: fees, penalties and the tax on them\./.test(mny) && /Simply Online1₹500/.test(await txt(page, '#mn-fees')) && /SBI, ending 12341₹17\.7/.test(await txt(page, '#mn-fees')), 'Money totals the bank charges by where they were taken', await txt(page, '#mn-fees'));
  await page.click('[data-act=fees]'); await tick(200);
  ok(/Late payment fee\s*Wed 2 Dec, Simply Online\s*₹500/.test(await txt(page, '#fee-list')) && /SMS charges\s*Wed 2 Dec, SBI, ending 1234\s*₹17\.7/.test(await txt(page, '#fee-list')), 'each charge is listed', await txt(page, '#fee-list'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  // later: the debit that was told ahead arrives, and a second spend in dollars is worked out by itself
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, { normal: INBOX18.normal.concat(INBOX18B.normal), debug: INBOX18.debug.concat(INBOX18B.debug), bank: INBOX18.bank });
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page); items = await dec(page);
  const gh = items.find(i => /Github/.test(i.n || ''));
  ok(c.up.length === 1 && c.up[0].a === 12000 && items.some(i => i.a === 199 && /Netflix/.test(i.n || '')), 'when the debit arrives its notice goes', c.up);
  ok(gh && gh.a === 340 && gh.fq === 1 && gh.fx === 'USD 4' && c.fxq.length === 0, 'the next spend in dollars is worked out at the kept rate and marked', gh);
  await nav(page, 'log'); await tick(200);
  ok(/Github[\s\S]{0,60}USD 4, about right/.test(await txt(page, '#view')), 'the log says it is about right', (await txt(page, '#view')).slice(0, 300));
  // the debit still to come can be ticked off by hand on Bills
  await nav(page, 'bills'); await tick(200);
  ok(/Bajaj Finance\s*Taken by itself, in 2 days, 4 Dec\s*₹12,000\s*Done/.test(await txt(page, '#due')), 'it is listed with what is due on Bills', await txt(page, '#due'));
  await page.click('#due [data-act=updone]'); await tick(200);
  ok((await core(page)).up.length === 0 && /Taken off the list\./.test(await toastOf(page)), 'and taken off with a tap');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('Y. version 1.14: bills that come round less often, and chitties');
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'bills'); await tick(100);
  const lede0 = await txt(page, '.lede');
  // every six months, falling in this month
  await page.click('[data-act=addbill]'); await tick(150);
  ok((await page.$$eval('#b-every .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Every month:true,Every 2 months:false,Every 3 months:false,Every 6 months:false,Once a year:false,Every so many days:false' && await page.isHidden('#b-monbox') && await page.isHidden('#b-ndbox'), 'a bill can be asked how often it falls due');
  await page.fill('#b-name', 'Car insurance'); await page.fill('#b-amt', '9000'); await page.click('#b-every [data-v="6"]'); await tick(50);
  ok(await page.isVisible('#b-monbox') && await page.getAttribute('#b-mon [data-v="11"]', 'aria-pressed') === 'true' && /every 6 months: Jun, Dec\./.test(await txt(page, '#b-mh')), 'every six months asks for a month and says which two it comes round in', await txt(page, '#b-mh'));
  await page.click('#b-day-g [data-day="20"]'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  let ins = c.bills.find(b => b.name === 'Car insurance');
  ok(ins && ins.every === 6 && ins.mon === 11 && ins.day === 20 && !ins.nd, 'it is kept as every six months from December', ins);
  let bl = await txt(page, '#view');
  ok(/Car insurance\s*Due in 18 days, 20 Dec\s*Every 6 months\s*₹9,000\s*Mark paid/.test(bl), 'the list says so, and counts it this month', bl.slice(bl.indexOf('Car insurance') - 20, bl.indexOf('Car insurance') + 120));
  await page.click('[data-act=paybill][data-id="' + ins.id + '"]'); await tick(150);
  ok(/Car insurance\s*Paid\. Next on 20 Jun 2027\s*Every 6 months\s*₹9,000/.test(await txt(page, '#view')), 'paid, it next comes round six months on', (await txt(page, '#view')).slice(0, 600));
  // every three months, not this month
  await page.click('[data-act=addsub]'); await tick(150);
  await page.fill('#u-name', 'Cloud storage'); await page.fill('#u-amt', '300'); await page.click('#u-every [data-v="3"]'); await tick(50); await page.click('#u-mon [data-v="0"]'); await tick(50);
  ok(await page.isHidden('#u-paidbox') && /every 3 months: Jan, Apr, Jul, Oct\./.test(await txt(page, '#u-mh')), 'a quarterly one that skips this month does not ask whether it was charged', await txt(page, '#u-mh'));
  await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(/Cloud storage\s*Every 3 months, ₹1,200 a year\s*Next in January 2027\s*₹300/.test(await txt(page, '#mysubs')), 'it shows what it costs a year and when it is next', await txt(page, '#mysubs'));
  // every so many days
  await page.click('[data-act=addbill]'); await tick(150);
  await page.fill('#b-name', 'Jio recharge'); await page.fill('#b-amt', '719'); await page.click('#b-every [data-v="n"]'); await tick(50);
  ok(await page.isVisible('#b-ndbox') && await page.isHidden('#b-paidbox') && await page.isHidden('#b-day-g'), 'counted in days, it asks how many and for the next date instead of a day of the month');
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(/Say every how many days, from 2 to 366\./.test(await txt(page, '#s-err')), 'the number of days is asked for', await txt(page, '#s-err'));
  await page.fill('#b-nd', '84'); await page.fill('#b-next', '2026-12-10'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  let jio = c.bills.find(b => b.name === 'Jio recharge');
  ok(jio && jio.nd === 84 && jio.next === '2026-12-10' && jio.every === 1 && jio.day === 0, 'kept with its count of days and next date', jio);
  bl = await txt(page, '#view');
  ok(/Jio recharge\s*Due in 8 days, 10 Dec\s*Every 84 days\s*₹719\s*Mark paid/.test(bl) && /Jio recharge\s*Due in 8 days, 10 Dec\s*₹719/.test(await txt(page, '#due')), 'it shows as due on its date', await txt(page, '#due'));
  ok(/(^|\n)due=2026-12-10\|719\|Jio recharge(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'and the date is passed on for the reminder');
  await page.click('[data-act=bseg][data-bseg=cal]'); await tick(150);
  ok(/10 Dec: Jio recharge ₹719/.test(await page.getAttribute('#dcal button[data-d="2026-12-10"]', 'aria-label')), 'the calendar has it on the 10th', await page.getAttribute('#dcal button[data-d="2026-12-10"]', 'aria-label'));
  await page.click('[data-act=bseg][data-bseg=list]'); await tick(150);
  await page.click('[data-act=paybill][data-id="' + jio.id + '"]'); await tick(150);
  c = await core(page); jio = c.bills.find(b => b.name === 'Jio recharge');
  ok(jio.next === '2027-02-24' && /Jio recharge\s*Next on 24 Feb 2027\s*Every 84 days\s*₹719/.test(await txt(page, '#view')), 'marking it paid moves the next date 84 days on from today', [jio.next, (await txt(page, '#view')).slice(0, 500)]);
  ok(/₹9,000 this month|₹\d+,\d+ this month/.test(await txt(page, '.lede')) && lede0 !== await txt(page, '.lede'), 'the month’s total follows', [lede0, await txt(page, '.lede')]);
  // editing keeps the choice
  await page.click('[data-act=editbill][data-id="' + jio.id + '"]'); await tick(150);
  ok(await page.getAttribute('#b-every [data-v="n"]', 'aria-pressed') === 'true' && await page.inputValue('#b-nd') === '84' && await page.inputValue('#b-next') === '2027-02-24', 'the form opens with what was saved');
  await page.click('.sheet-head [data-close]'); await tick(100);

  // a chitty
  await page.click('[data-act=addchit]'); await tick(150);
  await page.fill('#ch-name', 'KSFE chitty'); await page.fill('#ch-amt', '2500'); await page.fill('#ch-m', '40'); await page.fill('#ch-n', '3');
  await page.click('#ch-day-g [data-day="5"]'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  let ch = c.bills.find(b => b.name === 'KSFE chitty');
  ok(ch && ch.chit && ch.chit.m === 40 && ch.chit.n0 === 3 && ch.chit.a0 === 7500 && ch.amount === 2500 && ch.day === 5 && !ch.sub && !ch.emi, 'a chitty is kept with its months and what is already paid', ch);
  ok(/KSFE chitty\s*3 of 40 paid, due in 3 days, 5 Dec\s*Prize not taken yet\s*₹2,500\s*Mark paid/.test(await txt(page, '#chits')) && !/KSFE chitty/.test(await txt(page, '#mysubs')), 'it has its own list on Bills', await txt(page, '#chits'));
  ok(/KSFE chitty\s*Due in 3 days, 5 Dec\s*₹2,500/.test(await txt(page, '#due')), 'and counts as due like a bill', await txt(page, '#due'));
  await page.click('#chits [data-act=paybill]'); await tick(150);
  ok(await page.inputValue('#cp-amt') === '2500' && /The instalment is ₹2,500\. If a dividend was taken off, enter what you actually paid\./.test(await txt(page, '#sheet-body')), 'marking it paid asks what was actually paid');
  await page.fill('#cp-amt', '2350'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); ch = c.bills.find(b => b.name === 'KSFE chitty');
  ok(ch.chit.p['2026-12'] === 2350 && ch.paid['2026-12'] === 1 && /KSFE chitty: 4 of 40 paid, ₹150 saved this month\./.test(await toastOf(page)), 'the dividend is kept as money saved', [ch.chit, await toastOf(page)]);
  ok(/KSFE chitty\s*4 of 40 paid, paid\. Next on 5 Jan\s*Prize not taken yet, ₹150 saved by dividends\s*₹2,500/.test(await txt(page, '#chits')), 'and the row says so', await txt(page, '#chits'));
  // the prize
  await page.click('#chits [data-act=editbill]'); await tick(150);
  ok(await page.inputValue('#ch-n') === '4' && await page.inputValue('#ch-a0') === '9850', 'the form shows four paid and what went in', [await page.inputValue('#ch-n'), await page.inputValue('#ch-a0')]);
  await page.check('#ch-z'); await tick(50); await page.fill('#ch-za', '80000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); ch = c.bills.find(b => b.name === 'KSFE chitty');
  ok(ch.chit.z && ch.chit.z.a === 80000 && ch.chit.n0 === 3 && ch.chit.a0 === 7500 && ch.chit.p['2026-12'] === 2350 && /Prize taken, ₹80,000, ₹150 saved by dividends/.test(await txt(page, '#chits')), 'taking the prize is noted without losing what was paid', [ch.chit, await txt(page, '#chits')]);
  // a second chitty is marked paid by its own debit, with the dividend taken off
  await page.click('[data-act=addchit]'); await tick(150);
  await page.fill('#ch-name', 'Sree Gokulam chitty'); await page.fill('#ch-amt', '1000'); await page.fill('#ch-m', '20');
  await page.click('#sheet [data-sact=save]'); await tick(200);
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, load('inbox-18b'));
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page); items = await dec(page);
  const gk = c.bills.find(b => b.name === 'Sree Gokulam chitty'), gkIt = items.find(i => i.a === 950);
  ok(gk.chit.p['2026-12'] === 950 && gk.paid['2026-12'] === 1 && gkIt && gkIt.o === 1 && gkIt.x === 'bill' && gkIt.b === gk.id && gkIt.n === 'Sree Gokulam chitty', 'a debit to the chitty’s name, a little under the instalment, marks the month paid at what was paid', [gk.chit, gkIt]);
  // net worth: paid in counts as owned until the prize is taken; after it, what is left is owed
  await nav(page, 'money'); await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  ok(/Sree Gokulam chitty\s*Paid into the chitty so far\s*₹950/.test(await txt(page, '#nw-have')) && /KSFE chitty\s*36 instalments still to pay\s*₹90,000/.test(await txt(page, '#nw-owe')), 'net worth counts a chitty as owned before the prize and owed after it', [await txt(page, '#nw-have'), await txt(page, '#nw-owe')]);
  // Ask knows them
  await nav(page, 'ask'); await tick(100);
  const askY = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.textContent))).pop(); };
  let ay = await askY('how are my chitties');
  ok(/KSFE chitty: 4 of 40 instalments paid, ₹9,850 in all, ₹150 saved by dividends\. 36 are left at ₹2,500 a month\. Prize taken: ₹80,000\./.test(ay) && /Sree Gokulam chitty: 1 of 20 instalments paid, ₹950 in all, ₹50 saved by dividends\. 19 are left at ₹1,000 a month\. Prize not taken yet\./.test(ay), 'Ask lists the chitties', ay);
  ay = await askY('did I pay jio recharge');
  ok(/Jio recharge, ₹719 every 84 days: next on 24 Feb 2027\./.test(ay), 'and says how often a bill comes round', ay);
  ay = await askY('my subscriptions');
  ok(/Cloud storage: ₹300 every 3 months, ₹1,200 a year\./.test(ay), 'a quarterly subscription is worded as one', ay);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('Z. version 1.14: net worth with a figure for each month, graphs, the year, a month report');
  const IN18 = load('inbox-18');
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, IN18);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  await nav(page, 'money'); await tick(100);
  ok((await page.$$eval('[data-act=mseg]', e => e.map(x => x.textContent))).join() === 'Overview,Cards,Net worth', 'Money has a third view');
  await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  c = await core(page);
  let snap = c.nw.snaps['2026-12'];
  const rsX = n => (n < 0 ? '−' : '') + '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Math.abs(Math.round(n * 100) / 100));
  const rsT = n => '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n));
  ok(snap && snap.a > 9000 && snap.l >= 500 && !snap.h, 'the month’s figure is kept by itself', snap);
  ok(await txt(page, '#nw-now .pcard-label') === (snap.a < snap.l ? 'You owe more than you have by' : 'Net worth') && await txt(page, '#nw-now .pcard-num') === rsT(Math.abs(snap.a - snap.l)) && new RegExp('^You have ' + rsT(snap.a).replace(/[.₹]/g, '\\$&') + ' and owe ' + rsT(snap.l).replace(/[.₹]/g, '\\$&') + '\\.$').test(await txt(page, '#nw-now .pcard-sub')), 'the page leads with what you have less what you owe', [await txt(page, '#nw-now'), snap]);
  let have = await txt(page, '#nw-have');
  ok(/Bank accounts\s*2 accounts\s*₹9,367\.5/.test(have) && /Gold SIP\s*Gold, saved so far\s*₹5,600/.test(have) && !/Emergency Fund/.test(have), 'bank balances and savings held outside the bank are counted; emergency cash is not counted twice', have);
  ok(/Credit cards\s*Owed on them now/.test(await txt(page, '#nw-owe')) && /1 account has no balance yet and is left out\./.test(await txt(page, '#view')), 'what is owed on cards is taken off, and an account with no balance is named as left out', await txt(page, '#nw-owe'));
  // something owned, something owed
  await page.click('[data-act=nwadd][data-k=a]'); await tick(150);
  await page.fill('#nw-n', 'Gold chain'); await page.fill('#nw-v', '50000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  await page.click('[data-act=nwadd][data-k=l]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Something you owe', 'a debt can be added by hand');
  await page.fill('#nw-n', 'Borrowed from Arun'); await page.fill('#nw-v', '5000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  const snap2 = c.nw.snaps['2026-12'];
  ok(c.nw.items.length === 2 && Math.abs(snap2.a - snap.a - 50000) < 0.01 && Math.abs(snap2.l - snap.l - 5000) < 0.01 && /Gold chain\s*Added by you on Wed 2 Dec\s*₹50,000/.test(await txt(page, '#nw-have')) && /Borrowed from Arun\s*Added by you on Wed 2 Dec\s*₹5,000/.test(await txt(page, '#nw-owe')), 'both are listed, and the month’s figure follows', [snap, snap2]);
  // which savings count
  await page.click('[data-act=nwgoals]'); await tick(150);
  ok((await page.$$eval('#ng-list input', e => e.map(x => x.checked))).join() === 'false,true', 'the savings sheet has emergency cash unticked and gold ticked');
  await page.check('#ng-list input >> nth=0'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  ok(c.goals.find(g => g.name === 'Emergency Fund').nw === 1 && /Emergency Fund\s*Emergency cash, saved so far\s*₹31,200/.test(await txt(page, '#nw-have')) && Math.abs(c.nw.snaps['2026-12'].a - snap2.a - 31200) < 0.01, 'ticking one counts it', await txt(page, '#nw-have'));
  // an earlier month by hand
  ok(await page.$('#view .chart') === null && /December 2026\s*So far this month/.test(await txt(page, '#nw-months')), 'with one month there is nothing to chart yet', await txt(page, '#nw-months'));
  await page.click('[data-act=nwpast]'); await tick(150);
  ok(await page.inputValue('#np-m') === '2026-11', 'adding an earlier month starts at last month');
  await page.fill('#np-a', '40000'); await page.fill('#np-l', '10000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  const dec26 = c.nw.snaps['2026-12'], nwNow = dec26.a - dec26.l;
  ok(c.nw.snaps['2026-11'].a === 40000 && c.nw.snaps['2026-11'].l === 10000 && c.nw.snaps['2026-11'].h === 1, 'it is kept as entered', c.nw.snaps);
  ok(new RegExp((nwNow > 30000 ? 'Up ' : 'Down ') + rsT(Math.abs(nwNow - 30000)).replace(/[.₹]/g, '\\$&') + ' since the end of November\\.$').test(await txt(page, '#nw-now .pcard-sub')) && (await page.$$('#view .chart svg rect.cb')).length === 2 && /November 2026\s*Entered by you\s*₹30,000/.test(await txt(page, '#nw-months')) && /December 2026\s*So far this month, (up|down) ₹/.test(await txt(page, '#nw-months')), 'the page then says how it changed, charts the months and lists each', [await txt(page, '#nw-now .pcard-sub'), await txt(page, '#nw-months')]);
  await page.click('[data-act=nwmonth][data-m="2026-11"]'); await tick(150);
  ok(/Net worth ₹30,000\. These are the figures you entered\./.test(await txt(page, '#nm-say')) && await page.inputValue('#nm-a') === '40000', 'a past month opens with its figures');
  await page.fill('#nm-l', '5000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok((await core(page)).nw.snaps['2026-11'].l === 5000 && /November 2026\s*Entered by you\s*₹35,000/.test(await txt(page, '#nw-months')), 'and can be corrected');
  await page.click('[data-act=nwmonth][data-m="2026-12"]'); await tick(150);
  ok(/This is how it stands now\. It follows your balances until the month ends\./.test(await txt(page, '#nm-say')) && await page.$('#nm-a') === null, 'this month’s figure is shown but not typed over');
  await page.click('#sheet [data-close] >> nth=-1'); await tick(100);
  // the figure survives a restart and is not rewritten when nothing changed
  const snapsWere = JSON.stringify((await core(page)).nw.snaps);
  await nav(page, 'home'); await tick(100);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(JSON.stringify((await core(page)).nw.snaps) === snapsWere, 'opening the app again with nothing changed leaves the figures as they were');
  // Ask
  await nav(page, 'ask'); await tick(100);
  const askZ = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.textContent))).pop(); };
  let az = await askZ('what is my net worth');
  ok(new RegExp('^Your net worth is ' + rsX(nwNow).replace(/[.₹−]/g, '\\$&') + ': you have ').test(az) && / (more|less) than at the end of November\./.test(az) && /Gold chain: ₹50,000/.test(az) && /Borrowed from Arun, owed: ₹5,000/.test(az), 'Ask gives the net worth, the change and what it is made of', az);
  az = await askZ('net worth last month');
  ok(az === 'Net worth for November 2026: ₹35,000. You had ₹40,000 and owed ₹5,000.', 'and a past month’s', az);
  az = await askZ('net worth in october');
  ok(/There is no net worth figure for October 2026\./.test(az), 'a month with no figure is said to have none', az);
  az = await askZ('how much did I pay in bank charges');
  ok(/Bank charges in 2026: ₹517\.7 in 2 charges\./.test(az) && /The latest: SMS charges, ₹17\.7 on Wed 2 Dec\.|The latest: Late payment fee, ₹500 on Wed 2 Dec\./.test(az), 'Ask totals the bank charges', az);
  az = await askZ('any autopay coming');
  ok(/₹12,000 for Bajaj Finance will be taken on Fri 4 Dec from SBI, ending 1234\. The account has only ₹8,955\./.test(az) && /₹199 for Netflix will be taken on Sat 5 Dec from SBI, ending 1234\. The account has ₹8,955, which covers it\./.test(az), 'and says what the bank has announced', az);
  await page.click('.sheet-head [data-close]'); await tick(100);

  // graphs, the year, the report: with a month of history behind
  await page.evaluate(() => {
    const t = Date.parse('2026-11-20T10:00:00+05:30');
    window.__st.files['m-2026-11.json'] = JSON.stringify({ items: [{ id: 'n1', d: '2026-11-20', t, a: 1200, c: 'food', n: 'Party', m: 'upi', w: 'Hotel Aryaas' }, { id: 'n2', d: '2026-11-21', t: t + 86400000, a: 300, c: 'travel', n: 'Petrol', m: 'upi' }], updatedAt: 1 });
    const co = JSON.parse(window.__st.files['core.json']); co.inc = (co.inc || []).concat([{ id: 'i1', d: '2026-11-07', a: 42000, n: 'Salary', k: '', i: '', s: 1, nb: 0, ts: 0 }]); window.__st.files['core.json'] = JSON.stringify(co);
    window.__persist();
  });
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  await nav(page, 'month'); await tick(200);
  ok((await page.$$eval('[data-act=seg]', e => e.map(x => x.textContent))).join() === 'Log,Month,Year', 'Spends has a third view');
  const charts = await page.$$eval('#view .chart svg', e => e.map(x => x.getAttribute('aria-label') + ':' + x.querySelectorAll('rect.cb').length + ':' + x.querySelectorAll('line.cline').length));
  ok(charts.length === 2 && /^What was spent on each day of December:\d+:1$/.test(charts[0]) && /^Spent and money in over six months:\d+:0$/.test(charts[1]) && +charts[1].split(':')[1] >= 3, 'the month has a graph of its days against the limit, and one of six months', charts);
  ok(/Six months/.test(await txt(page, '#view')) && /Spent\s*Came in/.test(await txt(page, '#view .legend >> nth=-1')), 'with a key for the two bars', await txt(page, '#view .legend >> nth=-1'));
  ok(await overflow(page) <= 0, 'nothing runs off the side', await overflow(page));
  await page.click('[data-act=report]'); await tick(200);
  let rp = await txt(page, '#rp-view');
  ok(/December 2026 report/.test(await txt(page, '#sheet-title')) && /^December 2026\s*Month report from Uruppika, made on Wed 2 Dec/.test(rp) && /Spent from daily money\s*₹/.test(rp) && /Bank charges\s*₹517\.7/.test(rp) && /Net worth\s*−?₹/.test(rp) && /Where it went/.test(rp) && /Biggest spends/.test(rp), 'the month report gathers the month on one page', rp.slice(0, 500));
  await page.click('#sheet [data-sact=pdf]'); await tick(100);
  ok((await page.evaluate(() => window.__nv.calls)).includes('print:Uruppika December 2026') && /Spent from daily money/.test(await page.evaluate(() => document.getElementById('print').textContent)), 'it is handed to the phone’s print screen, laid out for paper');
  await page.emulateMedia({ media: 'print' });
  ok(await page.isVisible('#print .report') && await page.isHidden('#view') && await page.isHidden('.tabs') && await page.isHidden('#sheet'), 'when printed, only the report shows');
  await page.emulateMedia({ media: 'screen' });
  await page.click('#sheet [data-sact=share]'); await tick(100);
  const shared = (await page.evaluate(() => window.__nv.calls)).filter(x => x.indexOf('share:') === 0).pop();
  ok(/^share::Uruppika, December 2026\n\nSpent from daily money: ₹/.test(shared) && /Bank charges: ₹517\.7/.test(shared), 'or sent as text', shared);
  await page.click('.sheet-head [data-close]'); await tick(100);
  // the year
  await page.click('[data-act=seg][data-seg=year]'); await tick(200);
  let yr14 = await txt(page, '#view');
  ok(/^LogMonthYear\s*‹\s*2026\s*›/.test(yr14) && /spent/.test(yr14) && /came in/.test(yr14) && /About ₹[\d,]+ a month over 2 months, the most in /.test(await txt(page, '#yr-say')), 'the year view leads with the year’s totals', yr14.slice(0, 300));
  ok(/November\s*₹42,000 came in\s*₹1,500/.test(await txt(page, '#yr-months')) && /Hotel Aryaas\s*1 payment\s*₹1,200/.test(await txt(page, '#yr-top')) && /₹517\.7 went on bank charges, in 2 charges\./.test(yr14) && /Net worth went from ₹35,000 in November to −?₹/.test(yr14), 'with each month, who was paid most, the bank charges and the net worth', [await txt(page, '#yr-months'), await txt(page, '#yr-top')]);
  ok((await page.$$eval('#view .chart svg', e => e.map(x => x.getAttribute('aria-label')))).join() === 'Spent and money in for each month of 2026' && await page.isDisabled('[data-act=nextyear]') && await page.isDisabled('[data-act=prevyear]'), 'and a graph of the twelve months');
  await page.click('[data-act=yrmonth][data-m="2026-11"]'); await tick(200);
  ok(/November 2026/.test(await txt(page, '.month-nav h1')) && await page.getAttribute('[data-act=seg][data-seg=month]', 'aria-pressed') === 'true', 'tapping a month opens it');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('AA. version 1.14: what is new, hidden amounts, text size, fixing a message, a locked backup, reminders, shortcuts');
  // an install from before this version is told what is new; a new one is not
  const oldData = JSON.parse(SAMPLE); delete oldData.core.ver;
  s = await open(browser, { data: JSON.stringify(oldData), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(/New in 1\.43\s*More of the app is now in Malayalam, Hindi and Tamil, long names are shown in full, and the Spends log opens faster\./.test(await txt(page, '.need')), 'after the update Home says there is something new', (await txt(page, '.need')).slice(0, 200));
  await page.click('[data-act=whatsnew]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'New in 1.43' && (await page.$$('#wn-list li')).length === 4 && /More in your language\s*About ninety lines that had stayed in English/.test(await txt(page, '#wn-list')) && /The day’s note\s*On Home the money for today is a note that is cut back as you spend/.test(await txt(page, '#wn-42')) && /No battery setting to change\s*Uruppika no longer asks to be left out of battery optimisation/.test(await txt(page, '#wn-41')) && (await page.$$('#wn-40 li')).length === 7 && /Days and habits, under Tools\s*Special days with a gift budget/.test(await txt(page, '#wn-40')) && /Also new in 1\.40/.test(await txt(page, '#sheet-body')) && (await page.$$('#wn-39 li')).length === 5 && /Also new in 1\.39/.test(await txt(page, '#sheet-body')) && /Is everything connected, on Home\s*A card on Home lists what the phone must allow/.test(await txt(page, '#wn-39')) && /Also new in 1\.38/.test(await txt(page, '#sheet-body')) && /Back up to Google Drive\s*In Settings, and in the monthly reminder/.test(await txt(page, '#wn-38')) && /Also new in 1\.37/.test(await txt(page, '#sheet-body')) && /Opens faster\s*The app opens quicker/.test(await txt(page, '#wn-37')) && /Also new in 1\.36/.test(await txt(page, '#sheet-body')) && /Scan to pay\s*The new button beside Log spend/.test(await txt(page, '#wn-36')) && /Also new in 1\.35/.test(await txt(page, '#sheet-body')) && /It asks before closing\s*Close a form you changed/.test(await txt(page, '#wn-35')) && /Also new in 1\.34/.test(await txt(page, '#sheet-body')) && /Privacy policy\s*In About and support/.test(await txt(page, '#wn-34')) && /A clearer question before SMS access\s*Before Android asks/.test(await txt(page, '#wn-34')) && /Also new in 1\.33/.test(await txt(page, '#sheet-body')) && /Ready for Android 16\s*On new phones the app now reaches the edges/.test(await txt(page, '#wn-33')) && /Also new in 1\.32/.test(await txt(page, '#sheet-body')) && /A code to scan\s*Under Buy me a chai\./.test(await txt(page, '#wn-32')) && (await page.$$('#wn-31 li')).length === 3 && /Also new in 1\.31/.test(await txt(page, '#sheet-body')) && /Tools has its own place\s*The last button at the bottom is now Tools\./.test(await txt(page, '#wn-31')) && /Get the latest version\s*At the top of Settings/.test(await txt(page, '#wn-31')) && (await page.$$('#wn-30 li')).length === 3 && /Also new in 1\.30/.test(await txt(page, '#sheet-body')) && /Buy me a chai\s*On a page of its own/.test(await txt(page, '#wn-30')) && (await page.$$('#wn-29 li')).length === 1 && /Also new in 1\.29/.test(await txt(page, '#sheet-body')) && /Hindi and Tamil\s*Under Settings, Language\./.test(await txt(page, '#wn-29')) && (await page.$$('#wn-28 li')).length === 1 && /Also new in 1\.28/.test(await txt(page, '#sheet-body')) && /PDF bank statements\s*Under Settings/.test(await txt(page, '#wn-28')) && (await page.$$('#wn-27 li')).length === 1 && /Also new in 1\.27/.test(await txt(page, '#sheet-body')) && /Shopping list\s*Under Tools/.test(await txt(page, '#wn-27')) && (await page.$$('#wn-26 li')).length === 4 && /Also new in 1\.26/.test(await txt(page, '#sheet-body')) && /Bring in from another money app\s*Under Settings/.test(await txt(page, '#wn-26')) && /KSEB bill estimate\s*Under Tools/.test(await txt(page, '#wn-26')) && (await page.$$('#wn-25 li')).length === 3 && /Also new in 1\.25/.test(await txt(page, '#sheet-body')) && /Old or new tax regime\s*Under Tools/.test(await txt(page, '#wn-25')) && /Gratuity and PF\s*Under Tools/.test(await txt(page, '#wn-25')) && (await page.$$('#wn-24 li')).length === 2 && /Also new in 1\.24/.test(await txt(page, '#sheet-body')) && /Split a trip with friends\s*In a trip or event/.test(await txt(page, '#wn-24')) && (await page.$$('#wn-23 li')).length === 2 && /Also new in 1\.23/.test(await txt(page, '#sheet-body')) && /The basics, or everything\s*Under Settings/.test(await txt(page, '#wn-23')) && /Month card\s*Under Tools/.test(await txt(page, '#wn-23')) && (await page.$$('#wn-22 li')).length === 5 && /Also new in 1\.22/.test(await txt(page, '#sheet-body')) && /Needs, wants and savings\s*Under Tools/.test(await txt(page, '#wn-22')) && /About the developer\s*Under Settings/.test(await txt(page, '#wn-22')) && (await page.$$('#wn-21 li')).length === 4 && /Also new in 1\.21/.test(await txt(page, '#sheet-body')) && /Solo, couple and family\s*Each person keeps their own Uruppika/.test(await txt(page, '#wn-21')) && /Only what you mark leaves the phone/.test(await txt(page, '#wn-21')) && (await page.$$('#wn-20 li')).length === 5 && /Also new in 1\.20/.test(await txt(page, '#sheet-body')) && /A sum in the amount box\s*Type 120\+45/.test(await txt(page, '#wn-20')) && /Money I owe\s*Under Tools/.test(await txt(page, '#wn-20')) && (await page.$$('#wn-19 li')).length === 3 && /Also new in 1\.19/.test(await txt(page, '#sheet-body')) && /Other currencies\s*Under Settings, Currency/.test(await txt(page, '#wn-19')) && /Sent home\s*Under Tools/.test(await txt(page, '#wn-19')) && (await page.$$('#wn-18 li')).length === 1 && /Also new in 1\.18/.test(await txt(page, '#sheet-body')) && /Something else, for a payment that needs a tap\s*On Home, under each payment/.test(await txt(page, '#wn-18')) && (await page.$$('#wn-old li')).length === 8 && /Also new in 1\.17/.test(await txt(page, '#sheet-body')) && /Bring in a bank statement\s*Under Settings, Backup and export/.test(await txt(page, '#wn-old')), 'the sheet lists it, with what came in the version before for an install that skipped it');
  await page.click('#sheet [data-sact=ok]'); await tick(150);
  ok((await core(page)).ver === '1.43' && !/New in 1\.43/.test(await txt(page, '#view')), 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, {}); page = s.page; tick = s.tick;
  ok(!/New in 1\.43/.test(await txt(page, '#view')), 'data already on this version is not told again');

  // hide amounts
  ok(await page.getAttribute('#bar-hide', 'aria-pressed') === 'false' && await page.getAttribute('#bar-hide', 'aria-label') === 'Hide amounts' && /^₹\d/.test(await txt(page, '.hero-num')), 'the eye starts open');
  await page.click('#bar-hide'); await tick(100);
  ok(await txt(page, '.hero-num') === '₹•••' && await page.getAttribute('#bar-hide', 'aria-pressed') === 'true' && !/₹\d/.test(await txt(page, '#view')) && (await core(page)).hide === 1 && /Amounts are hidden\./.test(await toastOf(page)), 'one tap turns every figure into dots', (await txt(page, '#view')).slice(0, 200));
  ok(/(^|\n)hide=1(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the widget is told to hide its figure too');
  await nav(page, 'money'); await tick(100);
  ok(await txt(page, '#mn-have .pcard-num') === '₹•••' && !/₹\d/.test(await txt(page, '#view')), 'on every screen', await txt(page, '#mn-have'));
  await nav(page, 'month'); await tick(100);
  await page.click('[data-act=report]'); await tick(150);
  ok(/Spent from daily money\s*₹\d/.test(await txt(page, '#rp-view')), 'a report that is asked for still shows its figures');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'home'); await tick(100);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await txt(page, '.hero-num') === '₹•••', 'it stays hidden after a restart');
  await nav(page, 'settings'); await page.click('[data-act=lang][data-l=ml]'); await tick(150);
  await nav(page, 'home'); await tick(150);
  ok(/₹•••-ൽ ₹••• ചെലവായി/.test(await txt(page, '#view')), 'hidden figures still read in Malayalam', (await txt(page, '#view')).slice(0, 260));
  await nav(page, 'settings'); await page.click('[data-act=lang][data-l=en]'); await tick(150);
  await page.click('#bar-hide'); await tick(100);
  await nav(page, 'home'); await tick(100);
  ok(/^₹\d/.test(await txt(page, '.hero-num')) && (await core(page)).hide === 0, 'and one tap shows them again');

  // text size
  await nav(page, 'settings'); await tick(100);
  ok((await page.$$eval('[data-act=tz]', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Normal:true,Large:false,Larger:false', 'Settings offers three text sizes');
  await page.click('[data-act=tz][data-v="2"]'); await tick(150);
  ok((await core(page)).tz === 2 && await page.evaluate(() => document.documentElement.style.zoom) === '1.25' && await overflow(page) <= 0, 'the largest makes everything a quarter bigger without running off the side', [await page.evaluate(() => document.documentElement.style.zoom), await overflow(page)]);
  await nav(page, 'home'); await tick(100);
  ok(await overflow(page) <= 0, 'Home still fits', await overflow(page));
  await page.screenshot({ path: path.join(SHOTS, 'z14-larger.png') });
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(await page.evaluate(() => document.documentElement.style.zoom) === '1.25', 'the size is kept');
  await nav(page, 'settings'); await page.click('[data-act=tz][data-v="0"]'); await tick(100);
  ok(await page.evaluate(() => document.documentElement.style.zoom) === '', 'and can be set back');

  // messages in: a category tapped on a notification, then fixing how two messages were read
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  const IN18a = load('inbox-18');
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, IN18a);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  items = await dec(page);
  let tea14 = items.find(i => i.a === 45);
  ok(tea14 && tea14.c === 'tea', 'a tea stall is filed under tea by itself', tea14);
  await page.evaluate(ts => { window.__st.files['cat.txt'] = (ts + 2000) + '|45|travel\n' + (ts + 3000) + '|45|nosuchcat\n'; window.__persist(); }, tea14.t);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  items = await dec(page); tea14 = items.find(i => i.a === 45); c = await core(page);
  ok(tea14.c === 'travel' && !(await page.evaluate(() => window.__st.files['cat.txt'])) && c.learn.sreeteastall && c.learn.sreeteastall.c === 'travel', 'a category tapped on its notification is applied when the app opens, and remembered for that payee', [tea14, c.learn.sreeteastall]);
  await nav(page, 'settings'); await page.click('[data-act=smscheck]'); await tick(200);
  ok(/If one was read wrongly, tap Fix under it and say what it was\./.test(await txt(page, '#sheet-body')) && (await page.$$('#k-list .fixb')).length >= 10, 'every message that was read has a Fix button');
  await page.click('[data-sact=f][data-f=skip]'); await tick(100);
  const skipLi = page.locator('#k-list li', { hasText: 'Txn alert: 60.00 INR moved out' });
  ok(/Skipped: Couldn’t tell if money left your account|Skipped: Couldn't tell if money left your account/.test(await skipLi.textContent()), 'a message in wording the app does not know is listed as skipped', await skipLi.textContent());
  await skipLi.locator('.fixb').click(); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Fix how this was read' && await page.getAttribute('#fz-t [data-v=spend]', 'aria-pressed') === 'true' && await page.isHidden('#fz-a') && await page.isHidden('#fz-manual') && await page.isChecked('#fz-all'), 'its sheet offers to call it a spend, with the amount found in the message');
  await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); items = await dec(page);
  const fixed = items.find(i => i.a === 60);
  ok(fixed && fixed.i === '3017' && /Sree Tea Stall|^$/.test(fixed.w || '') && /Logged ₹60 as a spend\. Messages like it will be read the same way\./.test(await toastOf(page)), 'it is logged as a spend from its account', [fixed, await toastOf(page)]);
  ok(c.fix.length === 1 && c.fix[0].t === 'spend' && c.fix[0].f === 'KERALB' && c.fix[0].ix === 0 && c.fix[0].w.indexOf('moved') > -1 && /^spend\|KERALB\|0\|.*\bmoved\b/.test(await page.evaluate(() => window.__st.files['fix.txt'])), 'and the rule is handed to the phone side for the next message like it', [c.fix, await page.evaluate(() => window.__st.files['fix.txt'])]);
  // a spend that was not one
  await page.click('[data-act=smscheck]'); await tick(200);
  ok(/Your own rules: 1/.test(await txt(page, '#sheet-body')), 'the sheet counts the rules made');
  const teaLi = page.locator('#k-list li', { hasText: 'debited by 45.0' });
  await teaLi.locator('.fixb').click(); await tick(200);
  ok(await page.getAttribute('#fz-t [data-v=skip]', 'aria-pressed') === 'true' && await page.isHidden('#fz-abox'), 'a message that was logged is offered as nothing to log');
  await page.uncheck('#fz-all'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page); items = await dec(page);
  ok(!items.some(i => i.a === 45) && c.smsSkip.length >= 1 && c.fix.length === 1 && /^Left out\.$/.test(await toastOf(page)), 'leaving it out takes the spend away, this once', await toastOf(page));
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok(!(await dec(page)).some(i => i.a === 45), 'and a later scan does not bring it back');
  await page.click('[data-act=smscheck]'); await tick(200);
  await page.click('[data-sact=rules]'); await tick(150);
  ok(/VM-KERALB: Txn alert/.test(await txt(page, '#fl-list')) && /Read as a spend/.test(await txt(page, '#fl-list')), 'the rules can be looked over', await txt(page, '#fl-list'));
  await page.click('#fl-list [data-sact=del]'); await tick(150);
  ok((await core(page)).fix.length === 0 && (await page.evaluate(() => window.__st.files['fix.txt'])) === '' && /You have not corrected any message yet\./.test(await txt(page, '#sheet-body')), 'and removed');
  await page.click('.sheet-head [data-close]'); await tick(100);

  // a password on backups
  ok(/Put a password on backups\s*Locks every backup file, so it opens only with the password\./.test(await txt(page, '[data-act=bkpw]')), 'Settings offers a password for backups');
  await page.click('[data-act=bkpw]'); await tick(150);
  await page.fill('#bp-1', 'abc'); await page.fill('#bp-2', 'abc'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(/Use at least 6 characters\./.test(await txt(page, '#s-err')), 'a short one is refused');
  await page.fill('#bp-1', 'kollam26'); await page.fill('#bp-2', 'kollam27'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(/The two don’t match\./.test(await txt(page, '#s-err')), 'and one typed two ways');
  await page.fill('#bp-2', 'kollam26'); await page.click('#sheet [data-sact=save]'); await tick(150);
  ok(/Backup password is on/.test(await txt(page, '[data-act=bkpw]')) && /Backups are locked with your password from now on\./.test(await toastOf(page)), 'once set, Settings says so');
  await page.click('[data-act=backup]'); await tick(100);
  const locked = await page.evaluate(() => window.__nv.exported.t);
  ok(/^URUPPIKA-LOCKED-1:/.test(locked) && locked.indexOf('"bills"') < 0, 'a backup saved by hand is written locked', locked.slice(0, 40));
  await page.evaluate(t => { window.__nv.importText = t; }, locked);
  await page.click('[data-act=restore]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'This backup is locked', 'restoring it asks for the password');
  await page.fill('#ul-pw', 'wrong-one'); await page.click('#sheet [data-sact=go]'); await tick(100);
  ok(/That password doesn’t open this file\./.test(await txt(page, '#s-err')), 'a wrong one does not open it');
  await page.fill('#ul-pw', 'kollam26'); await page.click('#sheet [data-sact=go]'); await tick(150);
  ok(await txt(page, '#sheet-title') === 'Restore this backup?', 'the right one does');
  await page.click('#sheet [data-close] >> nth=-1'); await tick(100);
  await page.click('[data-act=bkpw]'); await tick(150); await page.click('#sheet [data-sact=off]'); await tick(150);
  await page.click('[data-act=backup]'); await tick(100);
  ok(/^\{"app":"till-payday"/.test(await page.evaluate(() => window.__nv.exported.t)) && /Put a password on backups/.test(await txt(page, '[data-act=bkpw]')), 'with the password removed, backups are plain again');

  // a reminder to a friend
  await nav(page, 'home'); await tick(100);
  await page.fill('#q-amt', '400'); await page.fill('#q-note', 'Dinner'); await page.click('#q-go'); await tick(150);
  await page.locator('[data-act=edit]', { hasText: 'Dinner' }).first().click(); await tick(150);
  await page.click('[data-sact=lend]'); await tick(50);
  await page.fill('#e-la', '200'); await page.fill('#e-lw', 'Rahul K S'); await page.click('#sheet [data-sact=save]'); await tick(150);
  await page.click('[data-act=owed] >> nth=0'); await tick(150);
  await page.click('#sheet [data-sact=open] >> nth=0'); await tick(150);
  ok(/Send Rahul a reminder/.test(await txt(page, '#sheet [data-sact=remind]')), 'money to get back has a reminder to send');
  await page.click('#sheet [data-sact=remind]'); await tick(100);
  const sent = (await page.evaluate(() => window.__nv.calls)).filter(x => x.indexOf('share:') === 0).pop();
  ok(sent === 'share:com.whatsapp:Hi Rahul, a reminder about the ₹200 I paid for Dinner on Wed 2 Dec. Thanks!', 'it goes to WhatsApp, written and ready', sent);
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  // the shortcuts on a long press of the app's icon
  s = await open(browser, { mock: { action: 'ask' } }); page = s.page; tick = s.tick;
  await tick(300);
  ok(await page.isVisible('#sheet') && await txt(page, '#sheet-title') === 'Ask' && await page.isVisible('#c-in'), 'the Ask shortcut opens Ask');
  await s.ctx.close();
  s = await open(browser, { mock: { action: 'add' } }); page = s.page; tick = s.tick;
  await tick(400);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'q-amt' && await page.getAttribute('#q-pay [data-m=cash]', 'aria-pressed') !== 'true', 'the Add a spend shortcut puts the cursor in the amount, without choosing cash');
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('AB. version 1.14: the salary that has not come, balances to check, a minimum balance, the bank’s app, and Malayalam');
  const payData = JSON.parse(SAMPLE); payData.core.payday = 1; payData.core.cycles = {};
  s = await open(browser, { data: JSON.stringify(payData), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(!/No salary seen yet/.test(await txt(page, '#view')), 'without message access the app cannot know a salary is missing, so it says nothing');
  await nav(page, 'settings'); await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await nav(page, 'home'); await tick(200);
  ok(/No salary seen yet\s*Payday was Tue 1 Dec\. Nothing that looks like your salary has come in since\./.test(await txt(page, '.need')), 'the day after payday with no salary, Home says so', (await txt(page, '.need')).slice(0, 300));
  ok(/(^|\n)salwait=2026-12-01\|42000(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'and the phone side is told, for a notification');
  await page.click('.callout[data-al=salcame] [data-act=seenit]'); await tick(100);
  ok(!/No salary seen yet/.test(await txt(page, '#view')), '“Not yet” puts it away');
  // balances
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, load('inbox-18'));
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  // the four most pressing notices come first; dismiss them to reach the check of balances
  for (let i = 0; i < 6 && !(await page.$('[data-act=balcheck]')); i++) {
    const b = await page.$('.callout[data-al] [data-act=aldrop], .callout[data-al] [data-act=seenit], .callout[data-al] [data-act=fxdrop]');
    if (!b) break; await b.click(); await tick(100);
  }
  ok(/Do these balances match\?\s*SBI, ending 1234 has a figure that was worked out, typed in or not updated for a week\./.test(await txt(page, '.need')), 'an account whose figure was worked out is offered for a check', (await txt(page, '.need')).slice(0, 400));
  await page.click('[data-act=balcheck]'); await tick(150);
  ok(await page.inputValue('#bc-1234') === '8955' && await page.inputValue('#bc-4411') === '412.5', 'the sheet lists each balance to compare');
  await page.fill('#bc-1234', '9000'); await page.click('#sheet [data-sact=save]'); await tick(150);
  c = await core(page);
  ok(c.accts['1234'].b === 9000 && c.accts['1234'].h === 1 && c.accts['4411'].b === 412.5 && !c.accts['4411'].h && c.balAt > 0 && /1 balance corrected\./.test(await toastOf(page)) && !(await page.$('[data-act=balcheck]')), 'the one that was off is corrected, and the question waits a week', [c.accts['1234'], await toastOf(page)]);
  // a minimum balance, and the bank's app
  await nav(page, 'money'); await tick(100);
  await page.click('#mn-banks [data-act=acct][data-id="1234"]'); await tick(150);
  ok((await page.$$eval('#ac-apps .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'YONO SBI:true,IDFC FIRST Bank:false,slice:false' && await page.isVisible('#ac-open'), 'the account’s sheet picks the bank’s app by its name');
  await page.click('#ac-open'); await tick(50);
  ok((await page.evaluate(() => window.__nv.calls)).includes('openApp:com.sbi.lotusintouch'), 'and opens it');
  await page.fill('#ac-min', '10000'); await page.click('#sheet [data-sact=save]'); await tick(150);
  c = await core(page);
  ok(c.accts['1234'].m === 10000 && c.accts['1234'].ap === 'com.sbi.lotusintouch' && /(^|\n)min=1234\|10000(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'what the account should keep is saved and passed on', c.accts['1234']);
  await nav(page, 'home'); await tick(150);
  ok(/SBI, ending 1234 has ₹9,000\s*That is ₹1,000 under the ₹10,000 you keep in it\./.test(await txt(page, '.need')), 'Home says when the account is under it', (await txt(page, '.need')).slice(0, 300));
  await nav(page, 'money'); await page.click('#mn-banks [data-act=acct][data-id="4411"]'); await tick(150);
  ok((await page.$$eval('#ac-apps .chip', e => e.map(x => x.getAttribute('aria-pressed')))).join() === 'false,false,false' && await page.isHidden('#ac-open'), 'a bank with no app on the phone has none picked');
  await page.click('.sheet-head [data-close]'); await tick(100);
  // the switch for chats names the messages app
  await nav(page, 'settings'); await nfOn(page, tick);
  ok(/Bank alerts in Messages, WhatsApp and email\s*Off\. Chats, mail and the messages app are not looked at\./.test(await txt(page, '#view')), 'the chats switch covers the messages app too');
  // Malayalam
  await page.click('[data-act=lang][data-l=ml]'); await tick(150);
  ok(/അക്ഷര വലുപ്പം\s*സാധാരണ\s*വലുത്\s*കൂടുതൽ വലുത്/.test(await txt(page, '#view')) && /Messages, WhatsApp, ഇമെയിൽ വഴിയുള്ള ബാങ്ക് അറിയിപ്പുകൾ/.test(await txt(page, '#view')), 'the new settings are in Malayalam', (await txt(page, '#view')).slice(0, 200));
  await page.click('a[data-tab=cards]'); await tick(150);
  ok((await page.$$eval('[data-act=mseg]', e => e.map(x => x.textContent))).join() === 'ചുരുക്കം,കാർഡുകൾ,അറ്റ ആസ്തി', 'Money’s third view is named in Malayalam');
  await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  const mlW = await txt(page, '#view');
  ok(/കൈവശമുള്ളതിലും കൂടുതൽ കൊടുക്കാനുള്ളത്|അറ്റ ആസ്തി/.test(await txt(page, '#nw-now .pcard-label')) && /കൈവശം ₹[\d,]+, കൊടുക്കാനുള്ളത് ₹[\d,]+\./.test(await txt(page, '#nw-now .pcard-sub')) && /കൈവശമുള്ളത്/.test(mlW) && /കൊടുക്കാനുള്ളത്/.test(mlW) && /ബാങ്ക് അക്കൗണ്ടുകൾ\s*2 അക്കൗണ്ട്/.test(mlW) && /ഈ മാസം ഇതുവരെ/.test(mlW), 'the net worth page reads in Malayalam', mlW.slice(0, 400));
  await page.click('a[data-tab=spends]'); await tick(100); await page.click('[data-act=seg][data-seg=year]'); await tick(200);
  ok((await page.$$eval('[data-act=seg]', e => e.map(x => x.textContent))).join() === 'ലോഗ്,മാസം,വർഷം' && /ചെലവായി/.test(await txt(page, '#view')) && /വന്നത്/.test(await txt(page, '#view')), 'and so does the year', (await txt(page, '#view')).slice(0, 200));
  await page.click('a[data-tab=bills]'); await tick(150);
  ok(/ചിട്ടികൾ/.test(await txt(page, '#view')) && /ചിട്ടി ചേർക്കുക/.test(await txt(page, '#view')), 'and the chitties on Bills');
  await page.click('[data-nav=ask]'); await tick(150);
  const askM = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(100); return (await page.$$eval('.msg.coach', e => e.map(x => x.textContent))).pop(); };
  let am = await askM('what is my net worth');
  ok(/^നിങ്ങളുടെ അറ്റ ആസ്തി −?₹[\d,.]+: കൈവശം ₹[\d,.]+, കൊടുക്കാനുള്ളത് ₹[\d,.]+\./.test(am) && /ബാങ്ക് അക്കൗണ്ടുകൾ: ₹/.test(am), 'Ask gives the net worth in Malayalam', am);
  am = await askM('എന്റെ ആസ്തി എത്ര');
  ok(/^നിങ്ങളുടെ അറ്റ ആസ്തി/.test(am), 'asked in Malayalam letters too', am);
  am = await askM('my subscriptions');
  ok(/^സബ്സ്ക്രിപ്ഷനുകൾ ഒന്നും ഇല്ല\. ബില്ലുകൾ ടാബിൽ ചേർക്കാം\./.test(am), 'subscriptions are answered in Malayalam now', am);
  am = await askM('card bills');
  ok(/ആകെ: ₹[\d,.]+\. ഇത് ദിവസച്ചെലവിൽ നേരത്തേ കൂട്ടിയതാണ്|ക്രെഡിറ്റ് കാർഡുകളിൽ അടയ്ക്കാൻ ഒന്നുമില്ല/.test(am), 'and card bills', am);
  am = await askM('how do I add a bill');
  ok(/^ബില്ലുകൾ ടാബിൽ പോകൂ\. ബിൽ അവിടെ ചേർക്കാം/.test(am), 'and how-to questions', am);
  am = await askM('which card gives the longest time to pay');
  ok(/സ്റ്റേറ്റ്മെന്റ് ദിവസവും അടയ്ക്കേണ്ട ദിവസവും വേണം|അടയ്ക്കാൻ കൂടുതൽ സമയം കിട്ടുന്നത്/.test(am), 'and the longest time to pay', am);
  am = await askM('how much did I pay in bank charges');
  ok(/^2026-ലെ ബാങ്ക് ചാർജുകൾ: ₹517\.7 \(2 എണ്ണം\)\./.test(am), 'and bank charges', am);
  am = await askM('give me tips');
  ok(new RegExp('[' + String.fromCharCode(0x0D00) + '-' + String.fromCharCode(0x0D7F) + ']').test(am) && !/^Log for a few more days|^Your spending is spread/.test(am), 'and tips', am);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  {   // its own block, so the names it uses do not clash with the sections above
  console.log('AC. version 1.15: tools on Plan, the balance ahead, what-if, debts in order, yearly costs, fee waivers, trips, shared spends, gifts, tax saving, gold');
  const dAC = JSON.parse(SAMPLE), NOWAC = new Date('2026-12-02T14:30:00+05:30').getTime(), billAC = n => dAC.core.bills.find(b => b.name === n);
  dAC.core.accts = { '1234': { b: 12000, t: NOWAC - 3600000, bk: 'SBI' }, '9911': { b: 5000, t: NOWAC - 3600000, bk: 'IDFC FIRST' } }; dAC.core.acct = '1234';
  billAC('Rent').day = 5; billAC('Personal loan').day = 10; billAC('Personal loan').rate = 14; billAC('Money sent home').day = 1; billAC('Money sent home').paid = { '2026-12': 1 };
  dAC.core.goals.find(g => g.name === 'Emergency Fund').day = 10;
  Object.assign(dAC.core.cards.find(x => x.name === 'Simply Online'), { fw: 100000, fm: 4, fee: 499, fb: 40000, fbY: '2026-04' });
  dAC.core.nw = { items: [{ id: 'n1', n: 'Fixed deposit', v: 150000, k: 'a', t: NOWAC, md: '2026-12-20' }], snaps: {} };
  dAC.core.x = { salAc: '9911' };
  s = await open(browser, { data: JSON.stringify(dAC), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  c = await core(page);
  ok(c.x && c.x.salAc === '9911' && Array.isArray(c.x.tags) && c.x.tax.lim.c === 150000 && c.x.tax.lim.d === 25000 && c.cards.find(x => x.name === 'Simply Online').fee === 499 && c.nw.items[0].md === '2026-12-20', 'the new fields are kept, with their starting values', c.x);
  let home = await txt(page, '#view');
  ok(/SBI, ending 1234 runs short on Thu 10 Dec\s*With what is due by then and your daily money, it goes down to −₹8,740\. Add ₹8,740 before then\.\s*See the forecast\s*OK/.test(home), 'Home says when the bills account will run short', home.slice(0, 900));
  ok(/Fixed deposit matures on Sun 20 Dec\s*You have it down as ₹1,50,000\./.test(home) && !/needs ₹[\d,]+ more to waive/.test(home), 'and that a deposit is about to mature; a fee waiver four months off is not pressed yet', home.slice(0, 900));
  // Plan, Tools
  await nav(page, 'tools'); await tick(200);
  let tools = await txt(page, '#view');
  ok((await page.$$('#tools-plan li')).length === 7 && (await page.$$('#tools-track li')).length === 17 && /Balance forecast\s*Runs short on Thu 10 Dec/.test(tools) && /Which debt first\s*2 loans, ₹2,07,000 left/.test(tools) && /Fee waivers\s*1 card still to reach, next by Wed 31 Mar/.test(tools), 'Plan has a Tools view that says where each one stands', tools);
  ok(await overflow(page) === 0, 'it fits the screen');
  await page.screenshot({ path: SHOTS + '/ac1-tools.png' });
  // the balance ahead
  await page.click('#view [data-act=forecast]'); await tick(300);
  let fc = await txt(page, '#sheet-body');
  ok(/Short by\s*₹10,240/.test(await txt(page, '#fc-low')) && /It has ₹12,000 now\. It first runs short on Thu 10 Dec\. By Wed 16 Dec it is down to −₹10,240\./.test(fc) && (await page.$$eval('#fc-acs [aria-pressed=true]', e => e.map(x => x.textContent))).join() === 'SBI, ending 1234', 'the forecast leads with the shortfall and the day it starts', await txt(page, '#fc-low'));
  ok(/Rent\s*Sat 5 Dec, leaves ₹5,010\s*₹6,000/.test(await txt(page, '#fc-rows')) && /Emergency Fund\s*Thu 10 Dec, leaves −₹4,240\s*₹8,000\s*Personal loan\s*Thu 10 Dec, leaves −₹8,740\s*₹4,500/.test(await txt(page, '#fc-rows')) && (await page.$$('#fc-out .chart rect.low')).length === 7, 'each due date takes its amount, with the daily money in between', await txt(page, '#fc-rows'));
  ok(/Bills, EMIs, card bills and savings are taken to leave from this account/.test(fc) && /My salary comes into this account/.test(fc) && !/Salary\s*Mon 7 Dec/.test(fc), 'it says what it counts; the salary is expected elsewhere', fc.slice(-400));
  await page.screenshot({ path: SHOTS + '/ac2-forecast.png' });
  await page.click('#fc-daily'); await tick(150);
  ok(/Rent\s*Sat 5 Dec, leaves ₹6,000/.test(await txt(page, '#fc-rows')) && /Short by\s*₹6,500/.test(await txt(page, '#fc-low')), 'the daily money can be left out', await txt(page, '#fc-low'));
  await page.click('#fc-daily'); await tick(100);
  await page.click('#sheet [data-sact=sal]'); await tick(200);
  fc = await txt(page, '#sheet-body');
  ok((await core(page)).x.salAc === '1234' && /Salary\s*Mon 7 Dec, leaves ₹46,510\s*\+₹42,000/.test(await txt(page, '#fc-rows')) && /Lowest point\s*₹4,760/.test(await txt(page, '#fc-low')) && /is ₹4,760, on Sun 6 Dec\./.test(await txt(page, '#fc-low')) && /Your salary of ₹42,000 is expected on Mon 7 Dec/.test(fc), 'with the salary coming into it, the dip is gone', await txt(page, '#fc-low'));
  await page.click('#fc-acs [data-k="9911"]'); await tick(150);
  ok(/It has ₹5,000 now/.test(await txt(page, '#fc-low')) && /Nothing is known to leave or reach this account/.test(await txt(page, '#fc-out')) && await page.isDisabled('#fc-daily'), 'another account shows only what is known about it', await txt(page, '#fc-out'));
  await nav(page, 'home'); await tick(200);
  ok(!/runs short on/.test(await txt(page, '#view')), 'and Home stops warning');
  // what if
  await nav(page, 'tools'); await tick(150);
  await page.click('#view [data-act=whatif]'); await tick(300);
  ok(/As it is\s*₹42,000 less ₹16,500 in bills and ₹12,000 in savings leaves ₹13,500 a month, about ₹444 a day\./.test(await txt(page, '#wi-out')), 'what-if starts from how things are', await txt(page, '#wi-out'));
  await page.fill('#wi-add', '3000'); await tick(50);
  ok(/With these changes\s*₹10,500 a month is left, about ₹345 a day\. That is ₹99 a day less than now\. Your daily limit of ₹250 still fits\./.test(await txt(page, '#wi-out')), 'a new EMI shows what is left for each day', await txt(page, '#wi-out'));
  await page.click('#wi-calc summary'); await page.fill('#wi-p', '100000'); await page.fill('#wi-r', '12'); await page.fill('#wi-n', '12'); await tick(50);
  ok(/About ₹8,885 a month for 12 months, ₹6,619 of it interest\./.test(await txt(page, '#wi-emi')), 'an EMI is worked out from the loan, the rate and the months', await txt(page, '#wi-emi'));
  await page.click('#wi-emi [data-sact=use]'); await tick(50);
  ok(await page.inputValue('#wi-add') === '8885' && /₹4,615 a month is left, about ₹152 a day\. That is ₹292 a day less than now\. Your daily limit of ₹250 would be ₹98 a day more than what is left\./.test(await txt(page, '#wi-out')), 'and can be tried at once', await txt(page, '#wi-out'));
  await page.fill('#wi-sal', '50000'); await page.fill('#wi-add', ''); await page.fill('#wi-save', '2000'); await tick(50);
  ok(/₹19,500 a month is left, about ₹641 a day\. That is ₹197 a day more than now\./.test(await txt(page, '#wi-out')) && (await core(page)).salary === 42000, 'a raise and more savings are tried without saving anything', await txt(page, '#wi-out'));
  await page.click('#sheet [data-sact=ok]'); await tick(100);
  // which debt first
  await page.click('#view [data-act=debts]'); await tick(300);
  let db = await txt(page, '#db-out');
  ok(/1\. Personal loan\s*₹1,80,000 left at 14%, ₹4,500 a month\. Cleared in/.test(db) && /2\. Scooter EMI\s*₹27,000 left, ₹3,000 a month\. Cleared in Aug 2027/.test(db) && /In this order\s*Each payment freed goes to the next loan\. Debt-free in/.test(db), 'the costliest loan comes first', db);
  const m1 = /Debt-free in (\w{3} \d{4}), paying ₹([\d,]+) of interest/.exec(db);
  await page.fill('#db-extra', '3000'); await tick(50);
  db = await txt(page, '#db-out');
  const m2 = /with ₹3,000 extra a month\. Debt-free in (\w{3} \d{4}), paying ₹([\d,]+) of interest/.exec(db);
  ok(m1 && m2 && +m2[2].replace(/,/g, '') < +m1[2].replace(/,/g, '') && /less interest than leaving each loan to run by itself/.test(db), 'an extra amount each month brings the date forward and cuts the interest', [m1 && m1.slice(1), m2 && m2.slice(1)]);
  await page.click('#db-how [data-v=small]'); await tick(50);
  db = await txt(page, '#db-out');
  ok(/1\. Scooter EMI/.test(db) && /2\. Personal loan/.test(db) && /Costliest first would cost ₹[\d,]+ less in interest\./.test(db), 'smallest first is offered, with what it costs', db.slice(0, 500));
  ok(/Scooter EMI is counted by the payments left, which already hold the interest\./.test(db) && /This is arithmetic, not advice\./.test(db), 'and it says what it cannot know');
  await page.click('#sheet [data-sact=ok]'); await tick(100);
  // a bill every two months, and yearly costs
  await nav(page, 'bills'); await tick(200);
  await page.click('[data-act=addbill]'); await tick(200);
  await page.fill('#b-name', 'KSEB'); await page.fill('#b-amt', '1800'); await page.click('#b-every [data-v="2"]'); await tick(50);
  ok(await page.isVisible('#b-monbox') && /Pick any one month it falls in\. It then comes round every 2 months: Feb, Apr, Jun, Aug, Oct, Dec\./.test(await txt(page, '#b-mh')), 'a bill can come every two months', await txt(page, '#b-mh'));
  await page.click('#b-day-g [data-day="20"]'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  const kseb = c.bills.find(b => b.name === 'KSEB');
  ok(kseb && kseb.every === 2 && kseb.mon === 11 && kseb.day === 20 && /KSEB[\s\S]{0,80}Every 2 months/.test(await txt(page, '#view')), 'it is saved and listed as such', kseb);
  await nav(page, 'tools'); await tick(150);
  ok(/Yearly costs\s*₹900 a month covers 1 bill/.test(await txt(page, '#view')), 'Tools says what the bills that come less often need a month', await txt(page, '#tools-plan'));
  await page.click('#view [data-act=yearly]'); await tick(300);
  ok(/₹900 a month covers the one bill that does not come every month\./.test(await txt(page, '#sheet-body')) && /KSEB\s*₹1,800, every 2 months, next on Sun 20 Dec\s*₹900/.test(await txt(page, '#yb-list')), 'the sheet lists them with the monthly share', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=goal]'); await tick(200);
  c = await core(page);
  const ybg = c.goals.find(g => g.name === 'Yearly bills');
  ok(ybg && ybg.monthly === 900 && ybg.target === 10800 && ybg.kind === 'cash' && /₹900 a month is set aside for yearly bills, under Tools, Savings goals\./.test(await txt(page, '#toast')), 'one tap makes a savings goal that sets it aside', ybg);
  // fee waivers
  await page.click('#view [data-act=waivers]'); await tick(300);
  ok(/One card still needs spending to waive its fee, ₹499 in all\./.test(await txt(page, '#sheet-body')) && /Simply Online\s*₹60,000 to go by Wed 31 Mar, about ₹15,3\d\d a month\s*Fee of ₹499 if it is missed\s*40%/.test(await txt(page, '#fw-list')) && /11 credit cards have no waiver entered\./.test(await txt(page, '#sheet-body')), 'every card’s waiver is in one list, the nearest deadline first', await txt(page, '#sheet-body'));
  await page.click('#fw-list [data-sact=open]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Edit card' && await page.inputValue('#k-fee') === '499', 'a row opens the card, which now takes its annual fee');
  await page.fill('#k-fee', '999'); await page.click('#sheet [data-sact=save]'); await tick(150);
  ok((await core(page)).cards.find(x => x.name === 'Simply Online').fee === 999, 'the fee is saved');
  // a trip
  await page.click('#view [data-act=tags]'); await tick(300);
  ok(/None yet\./.test(await txt(page, '#sheet-body')), 'no trips to begin with');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#tg-n', 'Munnar trip'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  ok(c.x.tags.length === 1 && c.x.tags[0].n === 'Munnar trip' && c.x.tags[0].f === '2026-12-02' && c.x.tags[0].on === 1 && /Munnar trip\s*Wed 2 Dec onwards\s*0 spends, on now\s*₹0/.test(await txt(page, '#tg-list')), 'a trip is added and is on from today', await txt(page, '#tg-list'));
  await nav(page, 'home'); await tick(150);
  await page.fill('#q-amt', '900'); await page.fill('#q-note', 'Dinner'); await page.click('#q-go'); await tick(200);
  items = (await month(page, '2026-12')).items;
  const din = items.find(i => i.n === 'Dinner');
  ok(din && din.tg === c.x.tags[0].id && !items.find(i => i.n === 'Bus Ticket').tg, 'a spend logged while it is on goes under it; older spends do not', din);
  // shared with two friends
  await page.locator('[data-act=edit]', { hasText: 'Dinner' }).first().click(); await tick(200);
  ok((await page.$$eval('#e-tags .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Munnar trip:true', 'the spend shows the trip it is under');
  await page.click('[data-sact=lend]'); await tick(50);
  await page.fill('#e-lw', 'Arun, Rahul'); await page.click('#sheet [data-sact=lshare]'); await tick(50);
  ok(await page.inputValue('#e-la') === '600', 'three sharing 900: the two friends owe 600', await page.inputValue('#e-la'));
  await page.click('#sheet [data-sact=save]'); await tick(200);
  items = (await month(page, '2026-12')).items;
  const lentAC = items.filter(i => i.x === 'lent').map(i => i.lw + ':' + i.a + ':' + (i.tg ? 1 : 0)).sort().join();
  ok(lentAC === 'Arun:300:1,Rahul:300:1' && items.find(i => i.n === 'Dinner' && !i.o).a === 300 && /Arun and Rahul owe you ₹600 in all\. It’s under To get back on the Home tab\./.test(await txt(page, '#toast')), 'each friend owes a share, and only your own part counts as spent', [lentAC, await txt(page, '#toast')]);
  await page.fill('#q-amt', '1000'); await page.fill('#q-note', 'Jeep safari'); await page.click('#q-go'); await tick(200);
  await page.locator('[data-act=edit]', { hasText: 'Jeep safari' }).first().click(); await tick(200);
  await page.click('[data-sact=lend]'); await tick(50);
  await page.fill('#e-lw', 'Arun 500, Rahul'); await page.fill('#e-la', '700'); await page.click('#sheet [data-sact=save]'); await tick(200);
  items = (await month(page, '2026-12')).items;
  ok(items.filter(i => i.x === 'lent' && i.n === 'Jeep safari').map(i => i.lw + ':' + i.a).sort().join() === 'Arun:500,Rahul:200' && items.find(i => i.n === 'Jeep safari' && !i.o).a === 300, 'a figure after a name sets that share, and the rest is split', items.filter(i => i.n === 'Jeep safari'));
  await page.locator('[data-act=edit]', { hasText: 'Jeep safari' }).first().click(); await tick(200);
  await page.click('[data-sact=lend]'); await page.fill('#e-lw', 'Arun 900, Rahul'); await page.fill('#e-la', '300'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(/The shares come to more than the amount they owe in all\./.test(await txt(page, '#s-err')), 'shares that do not add up are refused', await txt(page, '#s-err'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'tools'); await tick(150);
  ok(/Trips and events\s*Munnar trip is on now/.test(await txt(page, '#view')), 'Tools shows the trip that is on');
  await page.click('#view [data-act=tags]'); await tick(300);
  ok(/Munnar trip\s*Wed 2 Dec onwards\s*2 spends, on now\s*₹600/.test(await txt(page, '#tg-list')), 'the list totals your own part of its spends', await txt(page, '#tg-list'));
  await page.click('#tg-list [data-sact=open]'); await tick(300);
  ok(/Spent on it\s*₹600\s*2 spends, and ₹1,300 still to get back from others\./.test(await txt(page, '#tg-total')) && /6 entries/.test(await txt(page, '#tg-items summary')), 'the trip’s sheet says what it came to and what is to come back', await txt(page, '#tg-total'));
  await page.screenshot({ path: SHOTS + '/ac3-trip.png' });
  await page.fill('#tg-f', '2026-12-01'); await page.click('#sheet [data-sact=sweep]'); await tick(300);
  ok(/3 spends put under Munnar trip\./.test(await txt(page, '#toast')) && /Spent on it\s*₹760\s*5 spends, and ₹1,300 still to get back from others\./.test(await txt(page, '#tg-total')), 'spends of earlier dates can be brought in', [await txt(page, '#toast'), await txt(page, '#tg-total')]);
  await page.click('#sheet [data-sact=del]'); await tick(200);
  items = (await month(page, '2026-12')).items;
  ok((await core(page)).x.tags.length === 0 && !items.some(i => i.tg) && items.some(i => i.n === 'Dinner') && /Munnar trip is deleted\. Its spends stay in your log\./.test(await txt(page, '#toast')), 'deleting a trip keeps its spends', await txt(page, '#toast'));
  await page.click('#toast button'); await tick(200);
  items = (await month(page, '2026-12')).items;
  ok((await core(page)).x.tags.length === 1 && items.filter(i => i.tg).length === 9, 'and can be undone', items.filter(i => i.tg).length);
  await page.click('.sheet-head [data-close]'); await tick(100);
  // gifts
  await page.click('#view [data-act=gifts]'); await tick(300);
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#gf-w', 'Rahul’s family'); await page.fill('#gf-a', '2000'); await page.click('#gf-sp'); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Rahul’s family' && /You gave ₹2,000 and received nothing\./.test(await txt(page, '#sheet-body')) && /Given, wedding\s*Wed 2 Dec 2026\s*₹2,000/.test(await txt(page, '#gw-list')) && /Noted, and logged as a spend\./.test(await txt(page, '#toast')), 'a gift given is noted under the family', await txt(page, '#sheet-body'));
  items = (await month(page, '2026-12')).items;
  ok(items.some(i => i.n === 'Wedding gift, Rahul’s family' && i.a === 2000 && i.m === 'cash'), 'and logged as a spend when asked', items.filter(i => /gift/i.test(i.n)));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  ok(await page.inputValue('#gf-w') === 'Rahul’s family', 'another for the same family starts with the name');
  await page.click('#gf-k [data-v=r]'); await page.fill('#gf-a', '1500'); await page.click('#gf-oc [data-v=Housewarming]'); await tick(50);
  ok(await page.isHidden('#gf-spbox'), 'a gift received is not offered as a spend');
  await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(/You gave ₹2,000 and received ₹1,500\./.test(await txt(page, '#sheet-body')) && (await core(page)).x.gifts.length === 2, 'what came back is kept beside it', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=back]'); await tick(200);
  ok(/In 2026 you gave ₹2,000 and received ₹1,500\./.test(await txt(page, '#sheet-body')) && /Rahul’s family\s*Given ₹2,000, Received ₹1,500\s*Housewarming, Dec 2026/.test(await txt(page, '#gf-list')), 'the register lists each family with both totals', await txt(page, '#gf-list'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  // the tax-saving tally
  await page.click('#view [data-act=tax]'); await tick(300);
  ok(/financial year, 2026-27/.test(await txt(page, '#sheet-body')) && /Section 80C\s*₹1,50,000 to go\s*₹0 of ₹1,50,000/.test(await txt(page, '#tx-bars')), 'the tally starts empty for the financial year', await txt(page, '#tx-bars'));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#tx-n', 'LIC premium'); await page.fill('#tx-a', '12000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(/Section 80C\s*₹1,38,000 to go\s*₹12,000 of ₹1,50,000/.test(await txt(page, '#tx-bars')) && /LIC premium\s*80C, Wed 2 Dec\s*₹12,000/.test(await txt(page, '#tx-list')), 'a payment counts towards 80C', await txt(page, '#tx-bars'));
  await page.click('#sheet [data-sact=pick]'); await tick(200);
  await page.locator('#tp-list li', { hasText: 'Money sent home' }).locator('[data-v=d]').click(); await tick(100);
  await page.click('#sheet [data-sact=ok]'); await tick(200);
  ok(/Section 80D\s*₹22,000 to go\s*₹3,000 of ₹25,000/.test(await txt(page, '#tx-bars')) && /Money sent home\s*80D, Tue 1 Dec, counted by itself\s*₹3,000/.test(await txt(page, '#tx-list')) && (await core(page)).x.tax.b[billAC('Money sent home').id] === 'd', 'a bill marked for a section counts each time it is paid', await txt(page, '#tx-list'));
  await page.click('#sheet [data-sact=lim]'); await tick(200);
  await page.fill('#tl-d', '50000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  ok(/Section 80D\s*₹47,000 to go\s*₹3,000 of ₹50,000/.test(await txt(page, '#tx-bars')) && /These deductions apply only under the old tax regime\. This is a tally of what you marked, not tax advice\./.test(await txt(page, '#sheet-body')), 'the limits are yours to change, and it says what it is', await txt(page, '#tx-bars'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  ok(/Tax-saving tally\s*80C ₹12,000 of ₹1,50,000, 80D ₹3,000 of ₹50,000/.test(await txt(page, '#view')), 'Tools shows the tally', await txt(page, '#tools-track'));
  // gold by weight
  await nav(page, 'money'); await tick(100); await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  ok(/Fixed deposit\s*Matures on Sun 20 Dec 2026\s*₹1,50,000/.test(await txt(page, '#nw-have')), 'a deposit shows when it matures', await txt(page, '#nw-have'));
  await page.click('[data-act=nwadd][data-k=a]'); await tick(200);
  await page.click('#nw-how [data-v="1"]'); await tick(50);
  ok(await page.inputValue('#nw-n') === 'Gold' && await page.isHidden('#nw-amt') && await page.isVisible('#nw-gold'), 'something owned can be gold by weight');
  await page.fill('#nw-q', '16'); await page.fill('#nw-p', '60000'); await tick(50);
  ok(/2 pavan, worth about ₹1,20,000\./.test(await txt(page, '#nw-gv')), 'the worth follows the weight and the pavan price', await txt(page, '#nw-gv'));
  await page.click('#nw-ct [data-v="24"]'); await tick(50);
  ok(/worth about ₹1,30,909\./.test(await txt(page, '#nw-gv')), '24 carat is worth more than 22', await txt(page, '#nw-gv'));
  await page.click('#nw-ct [data-v="22"]'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  const gAC = c.nw.items.find(i => i.n === 'Gold');
  ok(gAC && gAC.q === 16 && gAC.ct === 22 && gAC.v === 120000 && c.x.gold.p === 60000 && /Gold\s*16 g of 22 carat gold\s*₹1,20,000/.test(await txt(page, '#nw-have')) && /Gold is valued at ₹60,000 a pavan, the price you entered on Wed 2 Dec\./.test(await txt(page, '#nw-gold-line')), 'it is counted in what you have, at the price entered', gAC);
  await page.click('[data-act=goldprice]'); await tick(200);
  ok(/You hold 16 g, which is 2 pavan\./.test(await txt(page, '#sheet-body')), 'the price sheet says how much gold is held');
  await page.fill('#gp-p', '64000'); await page.click('#sheet [data-sact=save]'); await tick(200);
  c = await core(page);
  ok(c.nw.items.find(i => i.n === 'Gold').v === 128000 && /Your gold is now valued at ₹1,28,000\./.test(await txt(page, '#toast')) && /Gold\s*16 g of 22 carat gold\s*₹1,28,000/.test(await txt(page, '#nw-have')), 'a new price revalues every piece', await txt(page, '#toast'));
  await page.screenshot({ path: SHOTS + '/ac4-gold.png' });
  // Ask
  const askAC = async q => { await nav(page, 'ask'); await tick(100); await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(150); return (await page.$$eval('.msg.coach', e => e.map(x => x.innerText))).pop(); };
  let av = await askAC('fee waivers');
  ok(/^Simply Online: ₹60,000 to go by Wed 31 Mar, or a fee of ₹999\.$/.test(av), 'Ask: fee waivers', av);
  av = await askAC('how much did the munnar trip cost');
  ok(/^Munnar trip came to ₹2,760 over 6 spends\. Most went on other, ₹2,300\. ₹1,300 that you paid for others is still to come back\.$/.test(av), 'Ask: what a trip came to', av);
  av = await askAC('what did rahul give');
  ok(/^Rahul’s family: you gave ₹2,000 and received ₹1,500\. The last was received for a housewarming in Dec 2026\.$/.test(av), 'Ask: gifts with a family', av);
  av = await askAC('tax saving');
  ok(/^For 2026-27: ₹12,000 of ₹1,50,000 under 80C, ₹1,38,000 to go\. ₹3,000 of ₹50,000 under 80D\./.test(av), 'Ask: the tax-saving tally', av);
  av = await askAC('forecast my account balance');
  ok(/^SBI, ending 1234 has ₹12,000 now\. Its lowest point in the next 14 days is ₹[\d,]+ on \w{3} \d+ Dec\./.test(av), 'Ask: the balance ahead', av);
  av = await askAC('what is my gold worth');
  ok(/^You hold 16 g of gold, 2 pavan, worth about ₹1,28,000 at ₹64,000 a pavan, the price you entered on Wed 2 Dec\.$/.test(av), 'Ask: gold', av);
  av = await askAC('which loan first');
  ok(/^Clear Personal loan first, at 14% it costs the most, then Scooter EMI\. With each freed payment going to the next, you are debt-free in \w{3} \d{4}\. Try an extra amount under Tools\.$/.test(av), 'Ask: which loan first', av);
  av = await askAC('yearly bills');
  ok(/^₹900 a month covers KSEB\. The next is KSEB on Sun 20 Dec\.$/.test(av), 'Ask: yearly bills', av);
  av = await askAC('when does my fd mature');
  ok(/^Fixed deposit: ₹1,50,000, matures on Sun 20 Dec 2026\.$/.test(av), 'Ask: maturity', av);
  av = await askAC('what is my bank balance');
  ok(/SBI, ending 1234/.test(av) && !/lowest point/.test(av), 'a plain balance question is still answered as before', av);
  av = await askAC('how much did i spend on gifts');
  ok(!/register/.test(av), 'and spending on gifts is still a spending question', av);
  // the same screens in Malayalam
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await nav(page, 'tools'); await tick(200);
  tools = await txt(page, '#view');
  ok((await page.$$eval('#tools-yours .row-title', e => e.map(x => x.textContent))).join() === 'ശമ്പള പ്ലാൻ,സമ്പാദ്യ ലക്ഷ്യങ്ങൾ,മാസ പരിധികൾ' && /ബാലൻസ് മുൻകൂട്ടി\s*ഏറ്റവും കുറയുന്നത് \d+ ഡിസം, [^\s]+-ന്: ₹[\d,]+/.test(tools) && /ഏത് കടം ആദ്യം\s*2 ലോൺ, ₹2,07,000 ബാക്കി/.test(tools) && /യാത്രകളും ചടങ്ങുകളും\s*Munnar trip ഇപ്പോൾ ഓണാണ്/.test(tools) && /നികുതി ലാഭിക്കൽ കണക്ക്\s*80C: ₹1,50,000-ൽ ₹12,000 · 80D: ₹50,000-ൽ ₹3,000/.test(tools), 'Tools reads in Malayalam', tools);
  ok(await overflow(page) === 0, 'and still fits the screen');
  await page.click('#view [data-act=forecast]'); await tick(300); await page.click('#fc-acs [data-k="1234"]'); await tick(150);
  ok(/ഏറ്റവും കുറയുന്നത്/.test(await txt(page, '#fc-low')) && /ഇപ്പോൾ ഇതിൽ ₹12,000 ഉണ്ട്\./.test(await txt(page, '#fc-low')) && /ബാലൻസ് മാറ്റുന്നവ/.test(await txt(page, '#fc-out')) && !/[A-Za-z]{4,}/.test((await txt(page, '#fc-out')).replace(/SBI|IDFC FIRST|Rent|Personal loan|Emergency Fund|Yearly bills|KSEB|EMI|Gold SIP/g, '')), 'the forecast reads in Malayalam', await txt(page, '#fc-out'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#view [data-act=tax]'); await tick(300);
  ok(/വകുപ്പ് 80C\s*ഇനി ₹1,38,000/.test(await txt(page, '#tx-bars')) && /ഈ കിഴിവുകൾ പഴയ നികുതി രീതിയിൽ മാത്രമേ ബാധകമാകൂ\./.test(await txt(page, '#sheet-body')), 'so does the tax-saving tally', await txt(page, '#tx-bars'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  av = await askAC('which loan first');
  ok(/^ആദ്യം Personal loan തീർക്കൂ \(14% പലിശ, ഏറ്റവും ചെലവേറിയത്\); പിന്നെ Scooter EMI\./.test(av), 'Ask answers the new questions in Malayalam', av);
  av = await askAC('what is my gold worth');
  ok(/^നിങ്ങളുടെ കൈവശം 16 ഗ്രാം \(2 പവൻ\) സ്വർണം ഉണ്ട്\. പവന് ₹64,000 വെച്ച് ഏകദേശം ₹1,28,000\./.test(av), 'gold in Malayalam', av);
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  // a fee waiver close to its deadline, and a category running above its usual week
  const dAD = JSON.parse(SAMPLE), noon = d => new Date(d + 'T12:00:00+05:30').getTime();
  Object.assign(dAD.core.cards.find(x => x.name === 'Simply Online'), { fw: 100000, fm: 1, fee: 499, fb: 40000, fbY: '2026-01' });
  dAD.months['2026-11'] = { items: ['2026-11-23', '2026-11-16', '2026-11-09', '2026-11-02'].map((d, i) => ({ id: 'w' + i, d, t: noon(d), a: 100, c: 'food', n: 'Lunch', m: 'upi', k: '' })) };
  dAD.months['2026-10'] = { items: ['2026-10-26', '2026-10-19'].map((d, i) => ({ id: 'v' + i, d, t: noon(d), a: 100, c: 'food', n: 'Lunch', m: 'upi', k: '' })) };
  s = await open(browser, { data: JSON.stringify(dAD), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  home = await txt(page, '#view');
  ok(/Simply Online needs ₹60,000 more to waive its fee\s*Its card year ends on Thu 31 Dec\. The fee is ₹499\. There are 29 days left\.\s*OK\s*See all waivers/.test(home), 'a fee waiver within two months of its deadline is told on Home', home.slice(0, 700));
  ok(!/this week, about/.test(home), 'nothing is said about the week while it is ordinary');
  await page.click('.callout [data-act=waivers]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Fee waivers' && /Simply Online\s*₹60,000 to go by Thu 31 Dec\s*Fee of ₹499 if it is missed/.test(await txt(page, '#fw-list')), 'its link opens the list, which gives no monthly figure this close to the date', await txt(page, '#fw-list'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('.callout[data-al=seenit] [data-act=seenit]'); await tick(150);
  ok(!/more to waive its fee/.test(await txt(page, '#view')), 'OK puts the notice away');
  await page.fill('#q-amt', '360'); await page.fill('#q-note', 'Biryani'); await page.click('#q-go'); await tick(200);
  ok(/Food is at ₹500 this week, about three times what the same days usually come to \(₹100\)\./.test(await txt(page, '#noticed')), 'a category well above its usual week is noticed', await txt(page, '#view'));
  ok(s.errs.length === 0, 'no script errors in the second run', s.errs);
  await s.ctx.close();
  }

  console.log('AD. version 1.16: investments, gold loans, vehicles, cashback, automatic payments, score, salary, wishlist, challenges, looking back, papers, a second book, made-up data');
  {
  const openTool = async a => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + a + ']'); await tick(250); };
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'tools'); await tick(200);
  ok((await page.$$('#tools-plan li')).length === 7 && (await page.$$('#tools-track li')).length === 17 && (await page.$$('#tools-back li')).length === 7 && (await page.$$('#tools-papers li')).length === 4 && await overflow(page) === 0,
    'Tools holds the new rows under four headings', [await txt(page, '#tools-back'), await txt(page, '#tools-papers')]);

  // ---- investments
  await page.click('#view [data-act=invest]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Investments' && /counted in your net worth/.test(await txt(page, '#sheet-body')), 'investments start empty and say they count in net worth');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Give it a name.', 'a holding needs a name');
  await page.fill('#iv-n', 'Nifty index fund'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter what you put in, or what it is worth.', 'and an amount');
  await page.fill('#iv-inv', '24000'); await page.fill('#iv-v', '26100'); await page.fill('#iv-sip', '2000');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Worth now\s*₹26,100\s*You put in ₹24,000\. That is up ₹2,100, 9%\./.test(await txt(page, '#iv-total')) && /Nifty index fund\s*Mutual fund, ₹24,000 put in, ₹2,000 a month\s*₹26,100/.test(await txt(page, '#iv-list')),
    'a holding shows what went in, what it is worth and the gain', [await txt(page, '#iv-total'), await txt(page, '#iv-list')]);
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#iv-n', 'PF'); await page.click('#iv-kd [data-v=pf]'); await page.fill('#iv-inv', '80000');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  let x = await xOf();
  ok(x.inv.length === 2 && x.inv[1].kd === 'pf' && x.inv[1].v === 80000, 'worth left empty is taken as what was put in', x.inv);
  // by units: the units and a price stand in for the figure typed
  await page.click('#iv-list [data-sact=open] >> nth=1'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Nifty index fund', 'a holding opens from the list', await txt(page, '#sheet-title'));
  await page.click('#sheet details.raw summary'); await page.fill('#iv-u', '100'); await page.fill('#iv-p', '270'); await tick(100);
  ok(/Worth ₹27,000 at that price/.test(await txt(page, '#iv-up')), 'units and a price show what they come to', await txt(page, '#iv-up'));
  await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Worth now\s*₹1,07,000/.test(await txt(page, '#iv-total')), 'the total follows the units', await txt(page, '#iv-total'));
  await shut();
  ok(/Investments\s*2 holdings, ₹1,04,000 put in\s*₹1,07,000/.test(await txt(page, '#tools-track')), 'Tools sums the holdings up', await txt(page, '#tools-track'));
  await nav(page, 'money'); await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  ok(/Nifty index fund\s*Mutual fund, ₹24,000 put in\s*₹27,000/.test(await txt(page, '#nw-have')) && /PF\s*₹80,000 put in\s*₹80,000/.test(await txt(page, '#nw-have')), 'net worth counts each holding', await txt(page, '#nw-have'));
  await page.click('#nw-have [data-k=inv] >> nth=0'); await tick(200);
  ok(/^(PF|Nifty index fund)$/.test(await txt(page, '#sheet-title')) && await page.isVisible('#iv-inv'), 'and opens it from there');
  await shut();

  // ---- gold loans
  await openTool('pledges');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#pl-n', 'Muthoot, Kollam'); await page.fill('#pl-a', '60000'); await page.fill('#pl-r', '12'); await page.fill('#pl-q', '24');
  await page.fill('#pl-d', '2026-09-03'); await page.fill('#pl-due', '2026-12-20');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  // 90 days at 12% on 60,000 = 1,775.34
  ok(/₹61,775\.34 would close the loan today/.test(await txt(page, '#sheet-body')) && /Muthoot, Kollam\s*₹60,000 at 12%, ₹1,775\.34 of interest so far\. Renew or close by Sun 20 Dec 2026\s*₹61,775\.34/.test(await txt(page, '#pl-list')),
    'a gold loan shows simple interest from the day it was taken', await txt(page, '#sheet-body'));
  await page.click('#pl-list [data-sact=open]'); await tick(200);
  ok(/To close it today\s*₹61,775\s*₹60,000 borrowed, ₹1,775\.34 of interest over 90 days\./.test(await txt(page, '#pl-close')), 'its sheet says what closes it', await txt(page, '#pl-close'));
  await page.fill('#pl-paid', '1000'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/₹60,775\.34 would close the loan today/.test(await txt(page, '#sheet-body')), 'interest already paid is taken off', await txt(page, '#sheet-body'));
  await shut();
  await nav(page, 'home'); await tick(200);
  ok(/Muthoot, Kollam is to be renewed by Sun 20 Dec\s*Closing the gold loan today takes ₹60,775\.34, and ₹775\.34 of that is interest\./.test(await txt(page, '.need')), 'Home says so a month before it must be renewed', await txt(page, '.need'));
  await page.click('.callout[data-al=seenit] [data-act=seenit][data-id^=pl-]'); await tick(150);
  ok(!/to be renewed/.test(await txt(page, '#view')), 'and stops once it is seen');
  await nav(page, 'money'); await page.click('[data-act=mseg][data-mseg=worth]'); await tick(200);
  ok(/Muthoot, Kollam\s*Gold loan, to close it today\s*₹60,775\.34/.test(await txt(page, '#nw-owe')), 'net worth counts the loan as owed', await txt(page, '#nw-owe'));

  // ---- vehicles
  await openTool('vehicles');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#vh-n', 'Activa'); await page.fill('#vh-ins', '2026-12-10'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Activa\s*Mileage shows after two fill-ups/.test(await txt(page, '#vh-list')), 'a vehicle is listed', await txt(page, '#vh-list'));
  await page.click('#vh-list [data-sact=open]'); await tick(200);
  await page.click('#sheet [data-sact=fill]'); await tick(200);
  await page.fill('#fl-a', '430'); await page.fill('#fl-l', '4.1'); await page.fill('#fl-km', '12040'); await page.fill('#fl-d', '2026-11-20'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('#sheet [data-sact=fill]'); await tick(200);
  await page.fill('#fl-a', '450'); await page.fill('#fl-l', '4.3'); await page.fill('#fl-km', '12000'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(/The odometer was at 12040 km last time/.test(await txt(page, '#s-err')), 'an odometer reading that went backwards is questioned', await txt(page, '#s-err'));
  await page.fill('#fl-km', '12255'); await page.check('#fl-sp'); await page.click('#sheet [data-sact=save]'); await tick(250);
  // 215 km on 4.3 litres = 50.0 km a litre; 450 over 215 km = 2.09 a km
  ok(/Mileage\s*50\.0 km\/l\s*About ₹2\.09 a kilometre, over 2 fill-ups\./.test(await txt(page, '#vh-km')) && (await page.$$('#vh-log li')).length === 2, 'two fill-ups give the mileage and the cost of a kilometre', await txt(page, '#vh-km'));
  items = await dec(page);
  ok(items.filter(i => i.n === 'Fuel, Activa' && i.a === 450 && i.c === 'travel').length === 1, 'a fill-up can be logged as a spend in the same step', items.filter(i => /Fuel/.test(i.n)));
  await page.click('#sheet [data-sact=svc]'); await tick(200);
  await page.fill('#sv-n', 'Oil change'); await page.fill('#sv-a', '600'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Oil change\s*Wed 2 Dec 2026\s*₹600/.test(await txt(page, '#vh-log')), 'a service is kept in the same log', await txt(page, '#vh-log'));
  await shut();
  ok(/Vehicles\s*Activa: 50\.0 km a litre/.test(await txt(page, '#tools-track')), 'Tools shows the mileage', await txt(page, '#tools-track'));
  await nav(page, 'home'); await tick(200);
  ok(/Activa: insurance runs out on Thu 10 Dec\s*When it is done, enter the new date under Tools, Vehicles\./.test(await txt(page, '.need')), 'Home says when the insurance is about to run out', await txt(page, '.need'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  {
  const openTool = async a => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + a + ']'); await tick(250); };
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  let x;
  // ---- what the bank's messages add by themselves: cashback, automatic payments, a SIP
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await openTool('invest'); await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#iv-n', 'Nifty index fund'); await page.fill('#iv-inv', '24000'); await page.fill('#iv-v', '26100'); await page.fill('#iv-sip', '2000'); await page.click('#sheet [data-sact=save]'); await tick(250); await shut();
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  await page.evaluate(x => { window.__st.inbox = x; window.__persist(); }, load('inbox-19'));
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page); items = await dec(page); x = c.x;
  const simply = c.cards.find(k => k.last === '9152');
  ok(x.cb.length === 2 && x.cb[0].a === 50 && x.cb[0].i === '1234' && x.cb[1].a === 125 && x.cb[1].i === '9152', 'cashback that came in is listed, the one only promised is not', x.cb);
  ok(c.inc.filter(i => i.n === 'Cashback' && i.a === 50).length === 1 && !c.inc.some(i => i.a === 125), 'into an account it is money in; on a credit card it is not income', c.inc);
  const cbIt = items.find(i => i.a === 125);
  ok(cbIt && cbIt.o === 1 && cbIt.x === 'refundin' && cbIt.m === 'card' && cbIt.k === simply.id && cbIt.n === 'Cashback', 'on the card it is kept as money back', cbIt);
  const mBy = n => x.mand.find(m => m.n === n);
  ok(x.mand.length === 3 && mBy('Spotify').st === 'on' && mBy('Spotify').a === 119 && mBy('Spotify').made > 0 && !mBy('Spotify').last && mBy('Hotstar').st === 'off' && mBy('Netflix').last > 0 && mBy('Netflix').a === 649,
    'a mandate set up, one stopped and one that took a payment are all on the list', x.mand);
  const nf = items.find(i => i.a === 649);
  ok(nf && !nf.o && nf.w === 'Netflix', 'the payment under the mandate is still a spend', nf);
  const sipIt = items.find(i => i.a === 2000);
  ok(sipIt && sipIt.o === 1 && sipIt.x === 'save' && sipIt.n === 'Nifty index fund' && x.inv[0].inv === 26000 && x.inv[0].v === 28100, 'a SIP for a holding’s monthly amount is added to it and kept out of spending', [sipIt, x.inv]);
  ok(c.up.some(u => u.a === 119 && u.n === 'Spotify'), 'a debit told ahead is still listed as coming up', c.up);
  await page.evaluate(() => window.TP.onResume()); await tick(5200); await page.evaluate(() => window.TP.onResume()); await tick(300);
  x = await xOf();
  ok(x.cb.length === 2 && x.inv[0].inv === 26000 && x.mand.length === 3, 'reading the same messages again adds nothing twice', [x.cb.length, x.inv[0].inv, x.mand.length]);
  await openTool('cashback');
  ok(/Cashback in 2026\s*₹175\s*2 credits\./.test(await txt(page, '#cb-total')) && /Simply Online\s*1 credit\s*₹125/.test(await txt(page, '#cb-by')) && (await page.$$('#cb-list li')).length === 2, 'the cashback sheet adds the year up by where it came from', [await txt(page, '#cb-total'), await txt(page, '#cb-by')]);
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#cb-n', 'Reward points'); await page.fill('#cb-a', '250'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/₹425\s*3 credits/.test(await txt(page, '#cb-total')) && /Reward points\s*Wed 2 Dec 2026, added by you\s*₹250/.test(await txt(page, '#cb-list')), 'a reward can be added by hand', await txt(page, '#cb-list'));
  await shut();
  await openTool('mandates');
  ok(/2 payees are set up to take money by themselves/.test(await txt(page, '#sheet-body')) && /Netflix\s*Last taken on Wed 2 Dec 2026/.test(await txt(page, '#mn-list')) && /Spotify\s*Set up on Wed 2 Dec 2026, nothing taken yet/.test(await txt(page, '#mn-list')) && /Hotstar\s*Cancelled/.test(await txt(page, '#mn-list')),
    'the list says who can take money, and since when', await txt(page, '#mn-list'));
  await page.click('#mn-list [data-sact=hide] >> nth=0'); await tick(200);
  ok((await page.$$('#mn-list li')).length === 2 && /1 payee is hidden/.test(await txt(page, '#sheet-body')), 'one can be hidden', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=showall]'); await tick(200);
  ok((await page.$$('#mn-list li')).length === 3, 'and brought back');
  await shut();
  // the check of messages says what each was, and one read wrongly can be reported with its digits hidden
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=smscheck]'); await tick(300);
  const kl = await txt(page, '#k-list');
  ok(/An automatic payment that was set up, Spotify/.test(kl) && /An automatic payment that was stopped, Hotstar/.test(kl) && /Cashback of ₹125/.test(kl) && /Skipped: Cashback on offer, not paid yet/.test(kl), 'the check of messages names mandates and cashback', kl.slice(0, 400));
  await page.locator('#k-list li', { hasText: 'Cashback on offer' }).locator('[data-sact=rep]').click(); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Report this message' && /Every digit is turned into an X first/.test(await txt(page, '#sheet-body')), 'a message can be reported from there');
  const view0 = await page.textContent('#mr-view');
  ok(/^Uruppika 1\.43 read a message wrongly\.\nFrom: VM-HDFCBK\nRead as: Skipped: Cashback on offer, not paid yet\nMessage: Rs\.XXX cashback will be credited to your HDFC Bank Credit Card ending XXXX within XX days\.$/.test(view0), 'what will be sent has every digit hidden', view0);
  await page.click('#mr-should [data-v=not]'); await page.fill('#mr-note', 'only an offer'); await tick(100);
  ok(/\nIt was: Not a payment, only an offer\n/.test(await page.textContent('#mr-view')), 'what it really was is added', await page.textContent('#mr-view'));
  await page.click('#sheet [data-sact=wa]'); await tick(100);
  const sent = (await page.evaluate(() => window.__nv.calls)).filter(k => k.indexOf('share:com.whatsapp:') === 0).pop() || '';
  ok(/^share:com\.whatsapp:Uruppika 1\.43 read a message wrongly\./.test(sent) && !/\d/.test(sent.split('Message: ')[1]), 'it goes to WhatsApp, with no digit of the message in it', sent.slice(0, 200));
  await page.click('#sheet [data-sact=back]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Messages from the last 14 days', 'and Back returns to the messages');
  await shut();

  // ---- credit score
  await openTool('score');
  await page.fill('#sc-v', '950'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'A score is between 300 and 900.', 'a score outside the range is refused');
  await page.fill('#sc-v', '742'); await page.fill('#sc-d', '2026-10-05'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.fill('#sc-v', '758'); await page.click('#sc-src [data-v=Experian]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Latest score\s*758\s*Wed 2 Dec 2026, Experian\. Up 16 from 742\./.test(await txt(page, '#sc-now')) && (await page.$$('#sc-list li')).length === 2, 'the latest score says which way it moved', await txt(page, '#sc-now'));
  await page.click('#sc-list [data-sact=drop] >> nth=0'); await tick(200);
  ok(/Latest score\s*742/.test(await txt(page, '#sc-now')), 'an entry can be removed', await txt(page, '#sc-now'));
  await shut();

  // ---- salary history
  await openTool('salhist');
  ok(/Salary now\s*₹42,000/.test(await txt(page, '#sh-now')), 'salary history starts from the salary the app knows', await txt(page, '#sh-now'));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#se-d', '2026-04-01'); await page.fill('#se-a', '38000'); await page.fill('#se-n', 'Joining'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#se-d', '2026-12-01'); await page.fill('#se-a', '42000'); await page.fill('#se-n', 'Yearly raise');
  await page.click('#sheet details.raw summary'); await page.fill('#se-b', '25000'); await page.fill('#se-h', '12000'); await page.fill('#se-o', '9000'); await page.fill('#se-pf', '3000'); await page.fill('#se-tx', '1000');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Salary now\s*₹42,000\s*Up 11% since April 2026\./.test(await txt(page, '#sh-now')) && /December 2026\s*Up ₹4,000 \(11%\), Yearly raise, entered by you\s*₹42,000/.test(await txt(page, '#sh-list')) && /April 2026\s*The first figure, Joining, entered by you\s*₹38,000/.test(await txt(page, '#sh-list')),
    'each change is listed with how much it moved', [await txt(page, '#sh-now'), await txt(page, '#sh-list')]);
  ok(/Basic\s*₹25,000/.test(await txt(page, '#sh-parts')) && /PF\s*Taken off\s*−₹3,000/.test(await txt(page, '#sh-parts')) && /Pay of ₹46,000 less ₹4,000 comes to ₹42,000\./.test(await txt(page, '#sheet-body')), 'the parts of the payslip add up', await txt(page, '#sh-parts'));
  await shut();

  // ---- wishlist
  await openTool('wish');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#ws-n', 'Running shoes'); await page.fill('#ws-a', '3000'); await page.click('#ws-w [data-v="14"]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Running shoes\s*Wait until Wed 16 Dec, 14 days to go, 12 days of daily money\s*₹3,000/.test(await txt(page, '#ws-list')), 'a want is given a wait and priced in days of daily money', await txt(page, '#ws-list'));
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#ws-n', 'Headphones'); await page.fill('#ws-a', '1500'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('#ws-list [data-sact=open] >> nth=0'); await tick(200); await page.click('#sheet [data-sact=drop]'); await tick(250);
  x = await xOf();
  ok(x.wishOff === 3000 && x.wish.find(w => w.n === 'Running shoes').st === 'drop' && /You have let go of ₹3,000 worth so far\./.test(await txt(page, '#sheet-body')) && (await page.$$('#ws-list li')).length === 1, 'letting one go is counted', [x.wishOff, await txt(page, '#sheet-body')]);
  await page.click('#ws-list [data-sact=open]'); await tick(200); await page.click('#sheet [data-sact=got]'); await tick(250);
  items = await dec(page);
  ok(items.filter(i => i.n === 'Headphones' && i.a === 1500 && !i.o).length === 1 && (await xOf()).wish.find(w => w.n === 'Headphones').st === 'got', 'buying one logs the spend', items.filter(i => i.n === 'Headphones'));
  await shut();

  // ---- challenges
  await openTool('challenges');
  await page.click('#sheet [data-sact=ns]'); await tick(250);
  ok(/No-spend weekend\s*Starts on Sat 5 Dec/.test(await txt(page, '#ch-live')) && /It starts on Sat 5 Dec\./.test(await txt(page, '#toast')), 'a no-spend weekend starts on the coming Saturday', await txt(page, '#ch-live'));
  await page.click('#sheet [data-sact=cap]'); await tick(200);
  await page.fill('#ch-x', '100'); await page.click('#sheet [data-sact=go]'); await tick(250);
  ok(/A week under ₹100 a day\s*Starts on Thu 3 Dec/.test(await txt(page, '#ch-live')) && /Today is already over that, so it starts tomorrow\./.test(await txt(page, '#toast')), 'a week under a figure starts tomorrow when today is already over it', await txt(page, '#ch-live'));
  await page.click('#sheet [data-sact=s52]'); await tick(200);
  ok(/Week 1 is ₹10, week 2 is ₹20, and week 52 is ₹520\. That comes to ₹13,780 in a year\./.test(await txt(page, '#ch-sum')), 'the 52-week plan says what it comes to', await txt(page, '#ch-sum'));
  await page.click('#ch-step [data-v="50"]'); await page.click('#ch-goal [data-v=g2]'); await page.click('#sheet [data-sact=go]'); await tick(250);
  ok(/52-week saving\s*Week 1 of 52: put away ₹50 this week/.test(await txt(page, '#ch-live')) && !(await page.isVisible('#sheet [data-sact=ns]')), 'three can run at once, one of each', await txt(page, '#ch-live'));
  const g2a = (await core(page)).goals.find(g => g.id === 'g2').saved;
  await page.click('#ch-live [data-sact=dep]'); await tick(250);
  c = await core(page);
  ok(c.goals.find(g => g.id === 'g2').saved === g2a + 50 && c.x.ch.find(k => k.k === 's52').dep === 1 && /Week 1 of 52 is done\. ₹50 so far/.test(await txt(page, '#ch-live')), 'marking a week adds it to the goal that was picked', [c.x.ch, await txt(page, '#ch-live')]);
  await shut();
  await nav(page, 'home'); await tick(200);
  ok(/52-week saving\s*Week 1 of 52 is done\. ₹50 so far/.test(await txt(page, '.chline')), 'Home carries a line for the challenge that is running', await txt(page, '.chline'));
  await page.click('.chline [data-act=challenges]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Challenges', 'which opens the challenges');
  await page.click('#ch-live [data-sact=drop] >> nth=0'); await tick(250);
  ok((await page.$$('#ch-live li')).length === 2, 'one can be given up');
  await shut();
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  {
  const openTool = async a => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + a + ']'); await tick(250); };
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  const calls = () => page.evaluate(() => window.__nv.calls);
  let x;
  // ---- things that were set going earlier: a weekend that was won, a wait that is over, a mandate gone quiet, a month to look back at
  const old = JSON.parse(SAMPLE), T0 = new Date('2026-12-02T14:30:00+05:30').getTime(), DAY = 86400000;
  old.core.x = { ch: [{ id: 'ch2', k: 'cap', from: '2026-11-10', x: 100 }, { id: 'ch1', k: 'ns', from: '2026-11-28', x: 0 }], wish: [{ id: 'w1', n: 'Mixer grinder', a: 2500, d: '2026-11-10', w: 14 }],
    mand: [{ id: 'm1', n: 'Old Gym', a: 999, made: T0 - 200 * DAY, last: T0 - 120 * DAY, st: 'on' }] };
  old.months['2026-11'] = { items: [
    { id: 'n1', d: '2026-11-03', t: T0 - 29 * DAY, a: 320, c: 'food', n: 'Dinner', m: 'upi', k: '' }, { id: 'n2', d: '2026-11-03', t: T0 - 29 * DAY + 1000, a: 80, c: 'travel', n: 'Auto', m: 'cash', k: '' },
    { id: 'n3', d: '2026-11-12', t: T0 - 20 * DAY, a: 150, c: 'food', n: 'Lunch', m: 'upi', k: '' }, { id: 'n4', d: '2026-11-20', t: T0 - 12 * DAY, a: 6000, c: 'other', n: 'Rent', m: 'bank', k: '', o: 1, x: 'bill', b: 'b1' }], updatedAt: T0 };
  old.months['2026-10'] = { items: [{ id: 'o1', d: '2026-10-08', t: T0 - 55 * DAY, a: 200, c: 'food', n: 'Lunch', m: 'upi', k: '' }], updatedAt: T0 };
  s = await open(browser, { data: JSON.stringify(old), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  const need = await txt(page, '.need');
  ok(/No-spend weekend: you did it\s*All 2 days stayed inside it\. That is 1 challenge won\./.test(need), 'Home says when a challenge is won', need.slice(0, 300));
  ok(/Look back at November\s*Two minutes: what came in, where it went, and one thing to change\./.test(need), 'and offers a look back in the first days of a month', need);
  ok(/The wait for Mixer grinder is over\s*It costs ₹2,500, which is 10 days of your daily money\./.test(need), 'and says when a wait is over', need);
  ok(/1 challenge won/.test(await txt(page, '.chline')), 'the challenge won shows beside the streak', await txt(page, '.chline'));
  await page.click('[data-act=seenit][data-id=ch-ch1]'); await tick(150); await page.click('[data-act=seenit][data-id=ws-w1]'); await tick(150);
  ok(/Old Gym has taken nothing for three months\s*It is still set up to take ₹999 by itself\./.test(await txt(page, '.need')), 'a mandate not used for three months is flagged', await txt(page, '.need'));
  await openTool('mandates');
  ok(/One has not taken anything for three months\./.test(await txt(page, '#sheet-body')) && /Not used for three months\. Cancel it if you no longer need it\./.test(await txt(page, '#mn-list')), 'and marked in the list', await txt(page, '#mn-list'));
  await shut();
  await openTool('challenges');
  ok(/No-spend weekend\s*Won on Sun 29 Nov\s*Won/.test(await txt(page, '#ch-past')) && /A week under ₹100 a day\s*Over the figure on Thu 12 Nov\s*Missed/.test(await txt(page, '#ch-past')) && /You have won 1 so far\./.test(await txt(page, '#sheet-body')),
    'finished challenges are kept, won or missed, going by what was logged', await txt(page, '#ch-past'));
  await shut();
  // looking back at the month
  await nav(page, 'home'); await tick(150);
  await page.click('[data-act=review]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Looking back at November' && /Spent from daily money\s*₹550\s*₹350 more than in October\./.test(await txt(page, '#rv-spent')), 'the review opens on what was spent, against the month before', await txt(page, '#rv-spent'));
  const rv = await txt(page, '#rv-list');
  ok(/Bills, card payments and other money out\s*₹6,000/.test(rv) && /Days over the daily limit\s*Of 2 days with a spend\s*1/.test(rv) && /Most went on Food\s*85% of daily spending, up ₹270 from October\s*₹470/.test(rv) && /Biggest spend\s*Dinner, Tue 3 Nov\s*₹320/.test(rv),
    'it lists the month in a few lines', rv);
  ok(/Food went up ₹270 from October\. A monthly limit on it, under Tools, Monthly limits, keeps it in view\./.test(await txt(page, '#rv-tip')), 'and picks one thing to change', await txt(page, '#rv-tip'));
  await page.click('#sheet [data-sact=full]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'November 2026 report', 'the full report is one tap away');
  await shut();
  x = await xOf();
  ok(x.rev['2026-11'] === 1 && !/Look back at November/.test(await txt(page, '#view')), 'once looked at, Home stops offering it', x.rev);
  await nav(page, 'tools'); await tick(150);
  ok(/Month-end review\s*November, looked at/.test(await txt(page, '#tools-back')), 'Tools remembers it', await txt(page, '#tools-back'));

  // ---- the year on one card
  await page.click('#view [data-act=yearcard]'); await tick(250);
  const yc = await txt(page, '#yr-card');
  ok(/2026 in review/.test(yc) && /Spent from daily money\s*₹910/.test(yc) && /Days with a spend logged\s*5/.test(yc) && /Most went on\s*Food/.test(yc) && /Challenges won\s*1/.test(yc), 'the year card adds the year up', yc);
  await page.click('#yc-hide'); await tick(150);
  const ych = await txt(page, '#yr-card');
  ok(!/₹/.test(ych) && /Days with a spend logged\s*5/.test(ych) && /Most went on\s*Food\s*\d+% of daily spending/.test(ych), 'without amounts it has no rupee figure', ych);
  await page.click('#sheet [data-sact=share]'); await tick(100);
  const ycs = (await calls()).filter(k => k.indexOf('share::2026 in review') === 0).pop() || '';
  ok(ycs && !/₹/.test(ycs) && /Kept with Uruppika$/.test(ycs), 'and is sent as it shows', ycs.slice(0, 160));
  await page.click('#sheet [data-sact=pdf]'); await tick(100);
  ok((await calls()).indexOf('print:Uruppika 2026') > -1 && /2026 in review/.test(await page.textContent('#print')), 'it can be printed or saved as a PDF');
  await shut();

  // ---- rent receipts
  await openTool('rent');
  ok(await page.inputValue('#rn-amt') === '6000' && await page.inputValue('#rn-from') === '2026-04' && await page.inputValue('#rn-to') === '2026-12', 'rent receipts start from the rent bill and this financial year', [await page.inputValue('#rn-amt'), await page.inputValue('#rn-from')]);
  await page.click('#sheet [data-sact=make]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter your name.', 'the tenant’s name is needed');
  await page.fill('#rn-ten', 'Asha K'); await page.fill('#rn-land', 'R Nair'); await page.fill('#rn-pan', 'ABCDE12'); await page.click('#sheet [data-sact=make]'); await tick(100);
  ok(await txt(page, '#s-err') === 'A PAN is five letters, four digits and a letter.', 'a PAN of the wrong shape is refused');
  await page.fill('#rn-pan', 'abcde1234f'); await page.fill('#rn-addr', 'TC 12/34, Kadappakada, Kollam'); await page.fill('#rn-from', '2026-10'); await page.fill('#rn-to', '2026-12'); await page.click('#rn-mode [data-v=Cash]');
  await page.click('#sheet [data-sact=make]'); await tick(250);
  const rc = await txt(page, '#rp-view');
  ok((await page.$$('#rp-view .rcpt')).length === 3 && /3 months, ₹18,000 in all\./.test(rc) && /Received from Asha K the sum of ₹6,000 \(Rupees Six Thousand only\) as rent for October 2026 for the house at TC 12\/34, Kadappakada, Kollam, paid by cash\./.test(rc) && /Landlord’s PAN\s*ABCDE1234F/.test(rc),
    'one receipt is made for each month, with the amount in words', rc.slice(0, 500));
  ok(/No\. 2\s*Date: 20 Nov 2026/.test(rc) && (await page.$$('#rp-view .rcpt-stamp')).length === 3, 'a month whose rent is in the log carries its date, and cash above ₹5,000 leaves room for a stamp', rc.slice(300, 700));
  await page.click('#sheet [data-sact=pdf]'); await tick(100);
  ok((await calls()).indexOf('print:Uruppika Rent receipts') > -1 && (await page.$$('#print .rcpt')).length === 3, 'the receipts go to the print screen');
  await page.click('#sheet [data-sact=back]'); await tick(250);
  ok(await page.inputValue('#rn-land') === 'R Nair' && (await xOf()).rent.pan === 'ABCDE1234F', 'and the details are kept for next time', (await xOf()).rent);
  await shut();

  // ---- the lost-phone sheet
  await openTool('lost');
  await page.fill('#lp-c0', '1800 111 222'); await page.fill('#lp-xn0', 'Mobile company'); await page.fill('#lp-xo0', '198');
  await page.click('#sheet [data-sact=more]'); await tick(100);
  ok((await page.$$('#lp-x .two')).length === 2 && await page.inputValue('#lp-xo0') === '198', 'another line can be added without losing what was typed');
  await page.click('#sheet [data-sact=make]'); await tick(250);
  const lp = await txt(page, '#rp-view');
  ok(/If the phone or the wallet is lost/.test(lp) && (await page.$$('#rp-view .rp-steps li')).length === 5 && /Aster Travel Amex\s*Credit card ending 71005\s*1800 111 222/.test(lp) && /Mobile company\s*198/.test(lp), 'the sheet lists what to do and who to call', lp.slice(0, 400));
  ok(!/\d{12,}/.test(lp), 'with no full card number on it');
  x = await xOf();
  ok(x.lost.c.c01 === '1800 111 222' && x.lost.x.length === 1 && x.lost.x[0].no === '198', 'the numbers are kept', x.lost);
  await shut();
  ok(/Lost-phone sheet\s*2 numbers saved/.test(await txt(page, '#tools-papers')), 'Tools says how many numbers are saved', await txt(page, '#tools-papers'));

  // ---- a second book
  await page.click('#view [data-act=biz]'); await tick(250);
  await page.click('#sheet [data-sact=start]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Give it a name.', 'the book needs a name');
  await page.fill('#bz-n', 'Tuition classes'); await page.click('#sheet [data-sact=start]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Tuition classes' && /Profit\s*₹0/.test(await txt(page, '#bz-net')), 'a second book is opened under its own name', await txt(page, '#bz-net'));
  await page.click('#sheet [data-sact=in]'); await tick(200); await page.fill('#be-a', '8000'); await page.fill('#be-n', 'Fees for December'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('#sheet [data-sact=out]'); await tick(200); await page.fill('#be-a', '1200'); await page.fill('#be-n', 'Books'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Profit\s*₹6,800\s*₹8,000 in, ₹1,200 out\./.test(await txt(page, '#bz-net')) && (await page.$$('#bz-list li')).length === 2 && /Books\s*Wed 2 Dec\s*−₹1,200/.test(await txt(page, '#bz-list')), 'income and costs give the month’s profit', await txt(page, '#bz-net'));
  c = await core(page);
  ok(!c.inc.some(i => i.a === 8000) && !(await dec(page)).some(i => i.a === 1200), 'none of it touches the household’s income or spends');
  await page.click('#sheet [data-sact=doc]'); await tick(250);
  ok(/Tuition classes\s*Income and costs for 2026-27/.test(await txt(page, '#rp-view')) && /Profit\s*₹6,800/.test(await txt(page, '#rp-view')), 'a statement for the financial year can be made', (await txt(page, '#rp-view')).slice(0, 200));
  await shut();
  // a spend that was for the business moves across, and comes back on undo
  await nav(page, 'home'); await tick(150);
  await page.fill('#q-amt', '300'); await page.fill('#q-note', 'Chart paper'); await page.click('#q-go'); await tick(250);
  await page.locator('[data-act=edit]', { hasText: 'Chart paper' }).first().click(); await tick(250);
  ok(/This was for Tuition classes/.test(await txt(page, '#sheet-body')), 'a spend offers to go to the business');
  await page.click('#sheet [data-sact=tobiz]'); await tick(250);
  ok(!(await dec(page)).some(i => i.n === 'Chart paper') && (await xOf()).biz.e.some(e => e.n === 'Chart paper' && e.k === 'o' && e.a === 300) && /Moved to Tuition classes\./.test(await txt(page, '#toast')), 'it leaves the household log and lands in the book as a cost', (await xOf()).biz.e);
  await page.click('#toast button'); await tick(250);
  ok((await dec(page)).some(i => i.n === 'Chart paper' && i.a === 300) && !(await xOf()).biz.e.some(e => e.n === 'Chart paper'), 'and undo puts it back');
  await nav(page, 'tools'); await tick(150);
  ok(/Tuition classes\s*A profit of ₹6,800 this month/.test(await txt(page, '#tools-track')), 'Tools shows the book under its name', await txt(page, '#tools-track'));
  // net worth and Ask
  await nav(page, 'ask'); await tick(200);
  const ask = async q => { await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(200); return txt(page, '.msg.coach >> nth=-1'); };
  ok(/Tuition classes in December 2026: ₹8,000 in, ₹1,200 out, a profit of ₹6,800\./.test(await ask('how is my business doing')), 'Ask knows the book', await txt(page, '.msg.coach >> nth=-1'));
  ok(/1 payee can take money by themselves: Old Gym\. Old Gym has not taken anything for three months\./.test(await ask('what are my mandates')), 'and the automatic payments', await txt(page, '.msg.coach >> nth=-1'));
  ok(/Mixer grinder, ₹2,500: the wait is over\./.test(await ask('what is on my wishlist')), 'and the wishlist', await txt(page, '.msg.coach >> nth=-1'));
  ok(/You have won 1 challenge\. No challenge is running\./.test(await ask('any challenges')), 'and the challenges', await txt(page, '.msg.coach >> nth=-1'));
  ok(/No credit score is noted\./.test(await ask('what is my credit score')) && /No cashback is noted for 2026\./.test(await ask('how much cashback did i get')) && /No gold loan is added\./.test(await ask('gold loan')) && /No vehicle is added\./.test(await ask('what mileage do i get')), 'and says so when a tracker is empty');
  ok(/Your salary is ₹42,000, since December 2026\./.test(await ask('salary history')), 'and the salary', await txt(page, '.msg.coach >> nth=-1'));
  ok(/No challenge is running/.test(await ask('no spend weekend')) && !(await core(page)).checkins['2026-12-02'], 'asking about a no-spend weekend does not mark today as a no-spend day', await txt(page, '.msg.coach >> nth=-1'));
  await nav(page, 'month'); await tick(150); await page.click('[data-act=seg][data-seg=year]'); await tick(250);
  await page.click('#view [data-act=yearcard]'); await tick(250);
  ok(await txt(page, '#sheet-title') === '2026 in review' && await page.isVisible('#yr-card'), 'the year view opens the same card');
  await shut();
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // ---- a new phone can be tried with made-up data first
  s = await open(browser, { data: '', mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(await txt(page, '#sheet-title') === 'Welcome to Uruppika' && await page.isVisible('#sheet [data-sact=demo]'), 'the welcome offers a look around first');
  await page.click('#sheet [data-sact=demo]'); await tick(400);
  c = await core(page);
  ok(c.x.demo === 1 && c.bills.length === 4 && c.goals.length === 2 && c.cards.length === 1 && (await dec(page)).length > 2 && /You are looking at made-up data/.test(await txt(page, '#view')) && /This is made-up data\./.test(await txt(page, '#toast')),
    'made-up data fills the app, and Home says that is what it is', [c.x.demo, c.bills.length, (await txt(page, '#view')).slice(0, 120)]);
  ok(!/Log spends automatically/.test(await txt(page, '#view')), 'reading messages is not asked for while looking around');
  for (const tab of ['spends', 'bills', 'cards', 'plan']) { await page.click('a[data-tab=' + tab + ']'); await tick(200); }
  await nav(page, 'tools'); await tick(200);
  ok(/Investments\s*1 holding, ₹24,000 put in\s*₹26,100/.test(await txt(page, '#tools-track')) && /Scooter: 43\.0 km a litre/.test(await txt(page, '#tools-track')) && await overflow(page) === 0, 'the trackers have something to show too', await txt(page, '#tools-track'));
  await nav(page, 'home'); await tick(150);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok(!(await page.isVisible('#sheet')) && /You are looking at made-up data/.test(await txt(page, '#view')), 'it is still there, and still labelled, when the app is opened again');
  await page.click('[data-act=demoend]'); await tick(300);
  c = await core(page);
  ok(!c.x.demo && !c.bills.length && !c.goals.length && !c.x.inv.length && !(await dec(page)).length && await txt(page, '#sheet-title') === 'Welcome to Uruppika', 'starting with your own clears every bit of it and opens the welcome again', [c.bills.length, c.x.inv.length]);
  await page.fill('#w-daily', '300'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok((await core(page)).daily === 300 && !/made-up data/.test(await txt(page, '#view')), 'and the app is then your own');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  {
  // ---- in Malayalam
  const dml = JSON.parse(SAMPLE); dml.core.lang = 'ml';
  dml.core.x = { wish: [{ id: 'w1', n: 'Mixer grinder', a: 2500, d: '2026-11-28', w: 14 }], ch: [{ id: 'c1', k: 'cap', from: '2026-12-01', x: 400 }], score: [{ d: '2026-11-27', v: 758, s: 'CIBIL' }] };
  s = await open(browser, { data: JSON.stringify(dml), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(/ദിവസം ₹400-ൽ താഴെ ഒരാഴ്ച\s*7-ൽ 2-ാം ദിവസം; ഇതുവരെ ശരിയായി/.test(await txt(page, '.chline')), 'the challenge line on Home is in Malayalam', await txt(page, '.chline'));
  await nav(page, 'tools'); await tick(250);
  const tml = await txt(page, '#view');
  ok(/തിരിഞ്ഞുനോക്കാൻ/.test(tml) && /രേഖകൾ/.test(tml) && /നിക്ഷേപങ്ങൾ\s*മ്യൂച്വൽ ഫണ്ട്, ഓഹരി, PF, NPS/.test(tml) && /വിഷ്‌ലിസ്റ്റ്\s*1 എണ്ണം കാത്തിരിക്കുന്നു, ആകെ ₹2,500/.test(tml) && /ക്രെഡിറ്റ് സ്കോർ\s*758 \(27 നവം 2026\)/.test(tml) && !/[A-Za-z]{4,}/.test(tml.replace(/EMI|HRA|NPS|PF|80C|80D|SIP|KSEB/g, '')) && await overflow(page) === 0,
    'Tools is in Malayalam, with nothing left in English', tml);
  await page.click('#view [data-act=invest]'); await tick(250);
  await page.click('#sheet [data-sact=add]', { timeout: 8000 }); await tick(250);
  await page.fill('#iv-n', 'Index fund'); await page.fill('#iv-inv', '5000'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'നിക്ഷേപങ്ങൾ' && /ഇപ്പോഴത്തെ മൂല്യം\s*₹5,000\s*നിങ്ങൾ ഇട്ടത് ₹5,000\./.test(await txt(page, '#iv-total')) && /Index fund\s*മ്യൂച്വൽ ഫണ്ട്, ഇട്ടത് ₹5,000\s*₹5,000/.test(await txt(page, '#iv-list')), 'a holding can be added and read in Malayalam', [await txt(page, '#iv-total'), await txt(page, '#iv-list')]);
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120);
  // a field whose example is a name the app leaves as it is: the form must still open (it once set the same text again without end)
  await nav(page, 'money'); await tick(200);
  let wl = 'opened';
  try { await page.click('[data-act=addwallet]', { timeout: 8000 }); await tick(200); await page.fill('#wl-name', 'Paytm', { timeout: 5000 }); } catch (e) { wl = 'stuck'; }
  ok(wl === 'opened' && await page.getAttribute('#wl-name', 'placeholder') === 'Amazon Pay' && await page.inputValue('#wl-name') === 'Paytm', 'in Malayalam, the wallet form opens and can be typed in', wl);
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120);
  await nav(page, 'ask'); await tick(200);
  await page.fill('#c-in', 'what is on my wishlist'); await page.click('[data-sact=send]'); await tick(200);
  ok(/Mixer grinder, ₹2,500: കാത്തിരിപ്പ് തീരാൻ 10 ദിവസം കൂടി\./.test(await txt(page, '.msg.coach >> nth=-1')), 'and Ask answers about the new trackers in Malayalam', await txt(page, '.msg.coach >> nth=-1'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  console.log('AE. version 1.17: saying a spend, paying a bill by UPI, the calendar, the lock screen and the tile, a statement, bills and warranties, family, the viewer');
  {
  const openTool = async a => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + a + ']'); await tick(250); };
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  const calls = () => page.evaluate(() => window.__nv.calls);
  const T0 = new Date('2026-12-02T14:30:00+05:30').getTime();
  let x;
  // ---- saying a spend
  s = await open(browser, { mock: { voice: 'chai twenty cash', inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(await page.isVisible('.go-row .mic') && await page.isVisible('.go-row #q-go') && await overflow(page) === 0, 'Home has a microphone beside the Log spend button');
  await page.click('.mic'); await tick(200);
  ok((await calls()).indexOf('voice:en-IN') > -1 && await page.inputValue('#q-note') === 'chai 20 cash' && /Heard “chai 20 cash”\. Check it, then log it\./.test(await txt(page, '#toast')), 'what is heard goes into the note, numbers as digits', await page.inputValue('#q-note'));
  await page.click('#q-go'); await tick(250);
  items = await dec(page);
  ok(items.filter(i => i.a === 20 && i.m === 'cash' && /chai/i.test(i.n)).length === 1, 'and logs like anything typed', items.filter(i => i.a === 20));
  await page.evaluate(() => window.TP.onVoice('auto two hundred and fifty rupees', true)); await tick(150);
  ok(await page.inputValue('#q-note') === 'auto 250', 'a number said in words is worked out', await page.inputValue('#q-note'));
  await page.evaluate(() => window.TP.onVoice('lunch 1 thousand 2 hundred', true)); await tick(150);
  const heard3 = await page.inputValue('#q-note');
  ok(heard3 === 'lunch 1200', 'and one said half in digits', heard3);
  await page.evaluate(() => window.TP.onVoice('petrol 2 thousand 500 card', true)); await tick(150);
  ok(await page.inputValue('#q-note') === 'petrol 2500 card', 'in either order', await page.inputValue('#q-note'));
  await page.evaluate(() => window.TP.onVoice('lunch 1 thousand 2 hundred', true)); await tick(150);
  await page.evaluate(() => window.TP.onVoice('', true)); await tick(150);
  ok(/Nothing was heard\. Try again\./.test(await txt(page, '#toast')) && await page.inputValue('#q-note') === heard3, 'hearing nothing changes nothing', heard3);
  await page.evaluate(() => window.TP.onVoice('', false)); await tick(150);
  ok(/This phone has no speech service to use\./.test(await txt(page, '#toast')), 'a phone with no speech service says so');
  await page.fill('#q-note', ''); await tick(50);

  // ---- a bill: its UPI ID, the calendar, and paying it
  await nav(page, 'bills'); await tick(150);
  await page.click('[data-act=editbill][data-id=b1]'); await tick(250);
  ok(await page.isVisible('#b-upi') && !(await page.isVisible('#sheet [data-sact=pay]')) && !(await page.isVisible('#sheet [data-sact=cal]')), 'a bill can take a UPI ID; with no due day and no ID there is nothing to tap yet');
  await page.fill('#b-upi', 'not an id'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'A UPI ID looks like name@bank.', 'an ID of the wrong shape is refused');
  await page.fill('#b-upi', 'rnair@okaxis'); await page.click('#b-day-g [data-day="5"]'); await tick(50); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok((await xOf()).upi.b1 === 'rnair@okaxis', 'the ID is kept with the bill', (await xOf()).upi);
  await page.click('[data-act=editbill][data-id=b1]'); await tick(250);
  ok(/Pay ₹6,000 by UPI/.test(await txt(page, '#sheet-body')) && /Put it in my calendar/.test(await txt(page, '#sheet-body')), 'the bill now offers to pay and to go in the calendar');
  await page.click('#sheet [data-sact=cal]'); await tick(100);
  const cal = (await calls()).filter(k => k.indexOf('calendar:') === 0).pop() || '';
  ok(cal === 'calendar:Rent due|' + Date.UTC(2026, 11, 5) + '|FREQ=MONTHLY;BYMONTHDAY=5|₹6,000, from Uruppika', 'the calendar gets the due date and how often it comes round', cal);
  await page.click('#sheet [data-sact=pay]'); await tick(250);
  const upi = (await calls()).filter(k => k.indexOf('upi:') === 0).pop() || '';
  x = await xOf();
  ok(upi === 'upi:rnair@okaxis|Rent|6000.00|Rent' && x.paying && x.paying.b === 'b1' && x.paying.a === 6000 && /When your bank’s message for ₹6,000 arrives, Rent is marked paid by itself\./.test(await txt(page, '#toast')), 'Pay opens the UPI app with the payee and the amount', [upi, x.paying]);
  // the bank's message for that payment marks the bill paid
  await nav(page, 'settings'); await tick(100);
  await page.click('[data-act=autoask]'); await tick(200);
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }
  const payMsg = { k: 'pay1', ts: T0 + 90000, from: 'VM-SBIBNK', type: 'spend', a: 6000, ik: 'acct', id: '1234', mode: 'upi', who: 'R Nair', body: 'Dear UPI user A/C X1234 debited by 6000.0 on date 02Dec26 trf to R NAIR Refno 633612380001. -SBI' };
  await page.evaluate(m => { window.__st.inbox = { normal: [m], debug: [m], bank: [] }; window.__persist(); }, payMsg);
  await nav(page, 'home'); await tick(5000);
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  c = await core(page); items = await dec(page);
  const rentIt = items.find(i => i.a === 6000);
  ok(c.bills.find(b => b.id === 'b1').paid['2026-12'] === 1 && rentIt && rentIt.o === 1 && rentIt.x === 'bill' && rentIt.b === 'b1' && !rentIt.h && !c.x.paying, 'the debit that follows is taken as that bill, with nothing to tap', [rentIt, c.x.paying]);
  // a phone with no UPI app
  await s.ctx.close();
  s = await open(browser, { mock: { upi: false, tile: -1, inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'bills'); await tick(150); await page.click('[data-act=editbill][data-id=b1]'); await tick(250);
  await page.fill('#b-upi', 'rnair@okaxis'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('[data-act=editbill][data-id=b1]'); await tick(250); await page.click('#sheet [data-sact=pay]'); await tick(200);
  ok(/No UPI app was found on this phone\./.test(await txt(page, '#toast')) && !(await xOf()).paying, 'with no UPI app it says so and waits for nothing');
  await shut();

  // ---- the lock screen and the tile
  await nav(page, 'settings'); await tick(150);
  ok(/Keep “left today” on the lock screen\s*One quiet line that stays in place/.test(await txt(page, '#view')) && await page.isVisible('[data-act=addtile]'), 'Settings offers the lock-screen line and the tile');
  await page.click('[data-ll]'); await tick(200);
  ok((await calls()).indexOf('setLeftNote:true') > -1 && /Keep “left today” on the lock screen\s*On\./.test(await txt(page, '#view')) && /It shows on the lock screen from now on\./.test(await txt(page, '#toast')), 'the line is switched on', await txt(page, '#toast'));
  await page.click('[data-ll]'); await tick(200);
  ok((await calls()).indexOf('setLeftNote:false') > -1 && !/lock screen\s*On\./.test(await txt(page, '#view')), 'and off again');
  await page.click('[data-act=addtile]'); await tick(200);
  ok(await txt(page, '#sheet-title') === 'Add the tile yourself' && (await page.$$('#sheet .rp-steps li')).length === 3, 'a phone that cannot add the tile by itself is told how');
  await shut();
  await s.ctx.close();
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=addtile]'); await tick(200);
  ok(/The tile is in your pull-down panel\./.test(await txt(page, '#toast')), 'a newer phone adds it when asked');

  // ---- the viewer for a computer
  await page.click('[data-act=viewer]'); await tick(150);
  const vw = await page.evaluate(() => window.__nv.exported);
  ok(vw && vw.n === 'uruppika-viewer.html' && vw.mime === 'text/html' && /^<!doctype html>/.test(vw.t) && /<\/script>\s*<\/body>\s*<\/html>\s*$/.test(vw.t) && !/https?:\/\//.test(vw.t), 'the viewer is saved as one file that reaches for nothing outside itself', vw && [vw.n, vw.t.length]);
  fs.writeFileSync(path.join(ROOT, 'build', 'viewer.html'), vw.t);
  await page.click('[data-act=backup]'); await tick(300);
  const bkFile = await page.evaluate(() => window.__nv.exported);
  ok(bkFile && /^uruppika-.*\.json$/.test(bkFile.n) && JSON.parse(bkFile.t).app === 'till-payday', 'a backup to open with it', bkFile && bkFile.n);
  {
    const vp = await s.ctx.newPage(); const verrs = []; vp.on('pageerror', e => verrs.push(e.message));
    const reqs = []; vp.on('request', r => { if (!/^file:|^blob:|^data:/.test(r.url())) reqs.push(r.url()); });
    await vp.goto('file://' + path.join(ROOT, 'build', 'viewer.html'));
    await vp.setInputFiles('#file', { name: bkFile.n, mimeType: 'application/json', buffer: Buffer.from(bkFile.t, 'utf8') });
    await vp.waitForSelector('#out:not([hidden])');
    const vtxt = (await vp.textContent('#out')).replace(/\s+/g, ' ');
    ok(/Saved on 2 Dec 2026\. 1 month, \d+ entries\./.test(vtxt) && /December 2026/.test(vtxt) && /₹160 ?spent from daily money/.test(vtxt) && /Canteen lunch/.test(vtxt) && /Bus Ticket/.test(vtxt), 'the viewer shows the month, its totals and each entry', vtxt.slice(0, 300));
    await vp.fill('#q', 'canteen');
    ok((await vp.$$('#view tbody tr')).length === 1 && await vp.evaluate(() => document.activeElement && document.activeElement.id) === 'q', 'it can search within the month, and keeps the cursor where it was');
    await vp.click('[data-tab=bills]');
    ok(/Rent/.test(await vp.textContent('#view')) && /Personal loan\s*EMI/.test((await vp.textContent('#view')).replace(/\s+/g, ' ')), 'and shows the bills', (await vp.textContent('#view')).replace(/\s+/g, ' ').slice(0, 200));
    await vp.click('[data-tab=cards]');
    ok(/Aster Travel Amex/.test(await vp.textContent('#view')) && /71005/.test(await vp.textContent('#view')), 'and the cards, by their last digits');
    // a locked backup, made the way the phone makes one
    const sealed = require('child_process').execFileSync('java', ['-cp', path.join(ROOT, 'build', 'jvm'), 'StmtSim', 'seal', (fs.writeFileSync(path.join(ROOT, 'build', 'plain-backup.json'), bkFile.t), path.join(ROOT, 'build', 'plain-backup.json')), 'kollam-2026'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    await vp.setInputFiles('#file', { name: 'locked.json', mimeType: 'application/json', buffer: Buffer.from(sealed, 'utf8') });
    await vp.waitForSelector('#lock:not([hidden])');
    ok(sealed.indexOf('URUPPIKA-LOCKED-1:') === 0 && await vp.isHidden('#out'), 'a locked backup asks for its password and shows nothing until then');
    await vp.fill('#pw', 'wrong'); await vp.click('#lock button');
    await vp.waitForFunction(() => document.getElementById('lockerr').textContent.length > 0);
    ok(await vp.textContent('#lockerr') === 'That password does not open this file.' && await vp.isHidden('#out'), 'the wrong password is refused');
    await vp.fill('#pw', 'kollam-2026'); await vp.click('#lock button');
    await vp.waitForSelector('#out:not([hidden])');
    ok(/Canteen lunch/.test(await vp.textContent('#out')), 'the right one opens it, in the browser alone');
    await vp.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}', 'utf8') });
    await vp.waitForFunction(() => document.getElementById('err').textContent.length > 0);
    ok(await vp.textContent('#err') === 'That file is not a backup from Uruppika.' && await vp.isHidden('#out'), 'a file that is not a backup is turned away');
    ok(!verrs.length && !reqs.length, 'the viewer runs clean and asks the network for nothing', [verrs, reqs]);
    await vp.close();
  }
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  {
  const openTool = async a => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + a + ']'); await tick(250); };
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  const calls = () => page.evaluate(() => window.__nv.calls);
  const stmt = n => fs.readFileSync(path.join(ROOT, 'build', 'stmt-' + n + '.json'), 'utf8');
  const pickStmt = async text => { await nav(page, 'settings'); await tick(100); await page.evaluate(t => { window.__nv.stmt = t; }, text); await page.click('[data-act=stmt]'); await tick(400); };
  let x;
  // ---- a bank statement
  s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  // a CSV with quoted commas, one row already in the log, a cash withdrawal, an EMI and a credit
  const csv = 'Statement of account XXXX1234\n\nTransaction Date,Particulars,Debit,Credit,Balance\n"01-12-2026","POS 4160XXXXXXXX7731 CANTEEN, KOLLAM","140.00","","9,860.00"\n"28-11-2026","UPI-SREE TEA STALL-teastall@okaxis-REF633612","60.00","","9,800.00"\n' +
    '28-11-2026,UPI-SREE TEA STALL-teastall@okaxis-REF633613,60.00,,"9,740.00"\n29-11-2026,ATM WDL KOLLAM MAIN,"2,000.00",,"7,740.00"\n30-11-2026,ACH D- BAJAJFIN-1234567,"4,500.00",,"3,240.00"\n30-11-2026,NEFT CR-XYZ TECH PVT LTD-SALARY,,"42,000.00","45,240.00"\n30/11/26,UPI/BIG BAZAAR/bigbazaar@icici/633612999,812.50,,"44,427.50"\n';
  await pickStmt(JSON.stringify({ kind: 'text', text: csv }));
  ok(await txt(page, '#sheet-title') === 'Bring in a statement' && /7 rows from Sat 28 Nov 2026 to Tue 1 Dec 2026: 6 payments and 1 credit\./.test(await txt(page, '#sheet-body')), 'a CSV statement is read, whatever sits above its headings', (await txt(page, '#sheet-body')).slice(0, 200));
  let sm = await txt(page, '#st-sum');
  ok(/3 payments go in as spends, ₹932\.5\./.test(sm) && /2 are kept outside the daily limit/.test(sm) && /1 is already in the log and left out\./.test(sm), 'it sorts the rows: new spends, what stays outside the limit, and what is already logged', sm);
  const stl = await txt(page, '#st-list');
  ok(/Sree Tea Stall\s*Sat 28 Nov, Spend\s*₹60/.test(stl) && /Big Bazaar\s*Mon 30 Nov, Spend\s*₹812\.5/.test(stl) && /Atm Wdl Kollam Main|Kollam Main/.test(stl) && /Mon 30 Nov, Outside the limit\s*₹4,500/.test(stl) && !/Canteen/.test(stl), 'each payment is named from its narration', stl);
  ok(/Also add money that came in: 1 credit, ₹42,000/.test(await txt(page, '#st-in')), 'money in is offered, not added by itself', await txt(page, '#st-in'));
  // turn one spend into something left out
  await page.locator('#st-list [data-sact=turn]', { hasText: 'Big Bazaar' }).click(); await tick(100);
  await page.locator('#st-list [data-sact=turn]', { hasText: 'Big Bazaar' }).click(); await tick(100);
  ok(/Big Bazaar\s*Mon 30 Nov, Left out/.test(await txt(page, '#st-list')) && /2 payments go in as spends, ₹120\./.test(await txt(page, '#st-sum')), 'a tap changes what a row is', await txt(page, '#st-sum'));
  await page.click('#st-ac .chip >> nth=1'); await tick(100);
  ok(await page.getAttribute('#st-ac .chip >> nth=1', 'aria-pressed') === 'true' && await page.getAttribute('#st-ac .chip >> nth=0', 'aria-pressed') === 'false' && await overflow(page) === 0, 'the account it belongs to can be picked from one row');
  await page.check('#st-inc'); await tick(100);
  await page.click('#sheet [data-sact=go]'); await tick(300);
  ok(/Added 2 spends, 2 other payments and 1 credit from the statement\./.test(await txt(page, '#toast')), 'bringing them in says what was added', await txt(page, '#toast'));
  const nov = (await month(page, '2026-11')).items; c = await core(page);
  ok(nov.filter(i => i.a === 60 && i.n === 'Sree Tea Stall' && i.sx && !i.o && i.m === 'card' && i.k === c.cards[0].id).length === 2 && nov.filter(i => i.a === 2000 && i.o === 1 && i.x === 'atm' && i.n === 'Cash withdrawal').length === 1 && nov.filter(i => i.a === 4500 && i.o === 1 && i.x === 'manual').length === 1 && !nov.some(i => i.a === 812.5),
    'two payments alike on one day both go in, on the card that was picked; the withdrawal and the EMI stay outside the limit; the one left out does not', nov.map(i => [i.a, i.n, i.x || '']));
  ok(c.inc.filter(i => i.a === 42000 && i.d === '2026-11-30' && /Xyz Tech Pvt Ltd/i.test(i.n)).length === 1, 'the credit is money in', c.inc);
  ok((await dec(page)).filter(i => i.a === 140).length === 1, 'and the spend already logged was not added twice');
  // the same file again: nothing new
  await pickStmt(JSON.stringify({ kind: 'text', text: csv }));
  sm = await txt(page, '#st-sum');
  ok(/1 payment goes in as a spend, ₹812\.5\./.test(sm) && /5 are already in the log and left out\./.test(sm) && await page.isHidden('#st-in'), 'the same file again offers only what was left out before', sm);
  await shut();
  // undo
  await pickStmt(JSON.stringify({ kind: 'text', text: 'Date,Narration,Withdrawal Amt.,Deposit Amt.\n25/11/2026,UPI-FISH MARKET-fish@okhdfc,350.00,\n' }));
  await page.click('#sheet [data-sact=go]'); await tick(300);
  ok((await month(page, '2026-11')).items.some(i => i.a === 350 && i.n === 'Fish Market'), 'a second statement adds its row');
  await page.click('#toast button'); await tick(300);
  ok(!(await month(page, '2026-11')).items.some(i => i.a === 350), 'and undo takes a whole statement back');
  await pickStmt(JSON.stringify({ kind: 'text', text: 'Date,Narration,Withdrawal Amt.,Deposit Amt.\n25/11/2026,ATM CASH WDL KOLLAM,500.00,\n' }));
  ok(/^1 row on Wed 25 Nov 2026: 1 payment\./.test(await txt(page, '#sheet-body')), 'a file that is one day and has no credits says just that', (await txt(page, '#sheet-body')).slice(0, 80));
  await page.click('#sheet [data-sact=go]'); await tick(300);
  ok(/Added 1 payment outside the limit from the statement\./.test(await txt(page, '#toast')), 'and with no spend in it, the note does not count spends', await txt(page, '#toast'));
  await page.click('#toast button'); await tick(300);
  // a single amount column with Dr and Cr, and dates with month names
  await pickStmt(JSON.stringify({ kind: 'text', text: 'Txn Date\tDescription\tAmount\tDr/Cr\tBalance\n24-Nov-2026\tSwiggy order\t245.00\tDR\t1000\n24 Nov 26\tRefund Amazon\t500.00\tCR\t1500\n' }));
  ok(/2 rows on Tue 24 Nov 2026: 1 payment and 1 credit\./.test(await txt(page, '#sheet-body')) && /Swiggy order\s*Tue 24 Nov, Spend\s*₹245/.test(await txt(page, '#st-list')), 'a file with one amount column and a Dr or Cr beside it is read too', await txt(page, '#sheet-body'));
  await shut();
  // a real .xlsx and the older .xls, as the phone reads them
  await pickStmt(stmt('stmt-xlsx'));
  const big = await txt(page, '#sheet-body');
  ok(/700 rows from Sun 1 Nov 2026 to Tue 15 Dec 2026: 630 payments and 70 credits\./.test(big) && /350 payments go in as spends/.test(big) && /280 are kept outside the daily limit/.test(big) && /മീൻ കട\s*Mon 9 Nov, Spend/.test(big) && /Billpay Kseb Electricity\s*Tue 10 Nov, Outside the limit/.test(big) && (await page.$$('#st-list li')).length === 40 && await page.isVisible('#st-more'), 'an Excel statement of 700 rows is sorted the same way, a payee in Malayalam is kept, and a bill paid from the bank is a bill', big.slice(300, 900));
  await page.click('#st-more'); await tick(200);
  ok((await page.$$('#st-list li')).length === 600 && await overflow(page) === 0 && /The first 600 are listed\. The rest go in the way the app sorted them\./.test(await txt(page, '#st-cap')), 'and the whole list can be opened, saying so when it is longer than the screen can hold', await txt(page, '#st-cap'));
  await shut();
  await pickStmt(stmt('stmt-xls'));
  ok(/700 rows from Sun 1 Nov 2026 to Tue 15 Dec 2026: 630 payments and 70 credits\./.test(await txt(page, '#sheet-body')), 'the older .xls reads the same');
  await page.click('#sheet [data-sact=go]'); await tick(600);
  ok(/Added 350 spends and 280 other payments from the statement\./.test(await txt(page, '#toast')) && (await month(page, '2026-11')).items.filter(i => i.sx).length > 380, 'and all of it can be brought in at once', await txt(page, '#toast'));
  await page.click('#toast button'); await tick(600);
  await pickStmt(stmt('table-xls'));
  ok(/2 rows from Tue 1 Dec 2026 to Wed 2 Dec 2026: 1 payment and 1 credit\./.test(await txt(page, '#sheet-body')), 'a table saved under the name .xls is read');
  await shut();
  await pickStmt('{"kind":"pdf","why":"scan"}');
  ok(await txt(page, '#sheet-title') === 'A PDF statement' && /picture of the statement/.test(await txt(page, '#sheet-body')) && /download the same statement as Excel or CSV/.test(await txt(page, '#sheet-body')), 'a PDF that is only a picture is turned away with what to do instead');
  await shut();
  await pickStmt(JSON.stringify({ kind: 'text', text: 'Dear customer,\nyour statement is attached.\nRegards\n' }));
  ok(await txt(page, '#sheet-title') === 'Couldn’t find the columns', 'a file with no headings says so');
  await shut();
  await pickStmt('{"kind":"bad"}');
  ok(/That file couldn’t be read\./.test(await txt(page, '#toast')), 'and one that cannot be read at all says that');

  // ---- bills and warranties
  await openTool('docs');
  ok(/Keep the bill of anything with a warranty/.test(await txt(page, '#sheet-body')) && /Photos stay on this phone only\. They are not part of backup files/.test(await txt(page, '#sheet-body')), 'bills and warranties start empty, and say where photos live');
  await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#dc-n', 'Mixer grinder'); await page.fill('#dc-d', '2026-11-20'); await page.fill('#dc-a', '2500'); await page.click('#dc-yrs [data-v="12"]'); await tick(50);
  ok(await page.inputValue('#dc-w') === '2027-11-19', 'a year of warranty ends the day before the same date next year', await page.inputValue('#dc-w'));
  await page.click('#sheet [data-sact=save]'); await tick(300);
  x = await xOf(); const docId = x.docs[0].id;
  ok(x.docs.length === 1 && x.docs[0].w === '2027-11-19' && !x.docs[0].p && await txt(page, '#sheet-title') === 'Mixer grinder' && await page.isVisible('#sheet [data-sact=cam]') && await page.isVisible('#sheet [data-sact=pick]'), 'once saved, it asks for a photo', x.docs);
  await page.click('#sheet [data-sact=cam]'); await tick(300);
  ok((await calls()).indexOf('photoTake:' + docId) > -1 && (await xOf()).docs[0].p === 1 && await page.isVisible('#sheet img.docph') && /^data:image\/jpeg;base64,/.test(await page.getAttribute('#sheet img.docph', 'src')) && /The photo is kept with Mixer grinder\./.test(await txt(page, '#toast')), 'the photo is kept with the bill and shown', await txt(page, '#toast'));
  await shut(); await openTool('docs');
  ok(/Mixer grinder\s*Warranty until Fri 19 Nov 2027, with a photo\s*₹2,500/.test(await txt(page, '#dc-list')), 'the list says when the warranty ends', await txt(page, '#dc-list'));
  await page.click('#dc-list [data-sact=open]'); await tick(250); await page.click('#sheet [data-sact=noph]'); await tick(250);
  ok((await xOf()).docs[0].p === 0 && !(await page.evaluate(id => window.__st.files['ph-' + id], docId)) && !(await page.isVisible('#sheet img.docph')), 'removing the photo removes its file');
  await page.click('#sheet [data-sact=pick]'); await tick(300);
  ok((await xOf()).docs[0].p === 1 && !!(await page.evaluate(id => window.__st.files['ph-' + id], docId)), 'a photo can also be chosen from the phone');
  await page.fill('#dc-w', '2026-12-20'); await page.click('#sheet [data-sact=save]'); await tick(250); await shut();
  await nav(page, 'home'); await tick(200);
  ok(/The warranty on Mixer grinder ends on Sun 20 Dec\s*If something is wrong with it, claim before then\./.test(await txt(page, '.need')), 'Home says a month before a warranty ends', await txt(page, '.need'));
  // from a spend
  await page.fill('#q-amt', '1800'); await page.fill('#q-note', 'Pressure cooker'); await page.click('#q-go'); await tick(250);
  await page.locator('[data-act=edit]', { hasText: 'Pressure cooker' }).first().click(); await tick(250);
  await page.click('#sheet [data-sact=keepbill]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Add a bill' && await page.inputValue('#dc-n') === 'Pressure cooker' && await page.inputValue('#dc-a') === '1800' && await page.inputValue('#dc-d') === '2026-12-02', 'a spend can hand its details to a new bill');
  await page.click('#sheet [data-sact=save]'); await tick(250); await shut();
  await openTool('docs'); await page.locator('#dc-list [data-sact=open]', { hasText: 'Mixer grinder' }).click(); await tick(250); await page.click('#sheet [data-sact=del]'); await tick(250);
  ok((await xOf()).docs.length === 1 && !(await page.evaluate(id => window.__st.files['ph-' + id], docId)) && /Deleted Mixer grinder and its photo\./.test(await txt(page, '#toast')), 'deleting a bill deletes its photo too');
  await shut();
  ok(/Bills and warranties\s*1 bill kept/.test(await txt(page, '#tools-papers')), 'Tools counts the bills kept', await txt(page, '#tools-papers'));

  // ---- family: the whole-month files, reached from Together since 1.21
  ok(await page.$('#view [data-act=family]') === null, 'the Family row is not in Tools while no one has sent a month');
  await page.click('#view [data-act=together]'); await tick(250); await page.click('#sheet [data-sact=oldfam]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Family' && /A file holds the month’s total and the total for each category, not the single spends\./.test(await txt(page, '#sheet-body')), 'the family view says what a file holds');
  await page.click('#sheet [data-sact=send]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter your name, so the others know whose file it is.', 'sending needs a name');
  await page.fill('#fm-me', 'Asha'); await page.click('#sheet [data-sact=send]'); await tick(150);
  const sh = await page.evaluate(() => window.__nv.shared), mine = JSON.parse(sh.text);
  ok(sh.name === 'uruppika-asha-2026-12.json' && sh.mime === 'application/json' && sh.pkg === 'com.whatsapp' && mine.app === 'uruppika-family' && mine.who === 'Asha' && mine.month === '2026-12' && mine.spent > 0 && Array.isArray(mine.cats) && mine.cats.length > 0 && !('items' in mine) && !/Canteen|Bus Ticket/.test(sh.text),
    'the month goes out as a small file with totals and no single spend', [sh.name, sh.text.slice(0, 160)]);
  // her own file coming back is refused; someone else's is added
  await page.evaluate(t => { window.__nv.importText = t; }, sh.text); await page.click('#sheet [data-sact=open]'); await tick(300);
  ok(/That is your own file\. Ask the others for theirs\./.test(await txt(page, '#toast')) && !(await xOf()).fam.length, 'your own file is not counted twice');
  const ravi = Object.assign({}, mine, { who: 'Ravi', spent: 5400, n: 31, cats: [['Food', 3000], ['Travel', 1400], ['Fuel', 1000]] });
  await page.evaluate(t => { window.__nv.importText = t; }, JSON.stringify(ravi)); await page.click('#sheet [data-sact=open]'); await tick(300);
  x = await xOf();
  ok(x.fam.length === 1 && x.fam[0].who === 'Ravi' && /Added Ravi’s December 2026\./.test(await txt(page, '#toast')), 'a file from someone else is added', x.fam);
  const fm = await txt(page, '#sheet-body');
  ok(new RegExp('The household spent\\s*₹' + Math.round(mine.spent + 5400).toLocaleString('en-IN') + '\\s*You and 1 other').test(fm) && /Ravi\s*31 spends, sent on Wed 2 Dec\s*₹5,400/.test(await txt(page, '#fm-who')) && /Fuel\s*\d+%\s*₹1,000/.test(await txt(page, '#fm-cats')), 'the household is added up, by person and by category', fm.slice(0, 260));
  // the same person's month again replaces the old one; a message pasted in works too
  await page.click('#sheet details.raw summary'); await tick(100); await page.fill('#fm-paste', 'Here is mine URUPPIKA-FAMILY:' + JSON.stringify(Object.assign({}, ravi, { spent: 6000 }))); await page.click('#sheet [data-sact=paste]'); await tick(300);
  x = await xOf();
  ok(x.fam.length === 1 && x.fam[0].spent === 6000, 'a newer file from the same person takes the place of the old one, and a pasted message is read', x.fam);
  await page.click('#fm-who [data-sact=drop]'); await tick(250);
  ok(!(await xOf()).fam.length, 'a month someone sent can be removed');
  await page.click('#toast button'); await tick(250);
  ok((await xOf()).fam.length === 1, 'and brought back');
  await shut();
  await nav(page, 'tools'); await tick(150);
  ok(/Family\s*1 person sent their month/.test(await txt(page, '#tools-track')), 'Tools says who has sent', await txt(page, '#tools-track'));
  // a family file picked under Restore is not mistaken for a backup
  await nav(page, 'settings'); await tick(100);
  await page.evaluate(t => { window.__nv.importText = t; }, JSON.stringify(Object.assign({}, ravi, { who: 'Meera', month: '2026-11' })));
  await page.click('[data-act=restore]'); await tick(300);
  ok((await xOf()).fam.length === 2 && await txt(page, '#sheet-title') === 'Family' && (await core(page)).bills.length === 4, 'a family file opened from Restore is added to the family, and nothing is replaced');
  await shut();
  // ---- photos, a backup, and erasing
  await openTool('docs'); await page.click('#dc-list [data-sact=open]'); await tick(250); await page.click('#sheet [data-sact=pick]'); await tick(300); await shut();
  const keptId = (await xOf()).docs[0].id;
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=backup]'); await tick(100);
  const bk = await page.evaluate(() => window.__nv.exported);
  ok(bk && !/data:image/.test(bk.t) && JSON.parse(bk.t).core.x.docs[0].p === 1 && !!(await page.evaluate(id => window.__st.files['ph-' + id], keptId)), 'a backup holds the bills kept, not their photos');
  // the same backup on a phone that does not have the photo
  await page.evaluate(id => { delete window.__st.files['ph-' + id]; }, keptId);
  await page.evaluate(t => { window.__nv.importText = t; }, bk.t); await page.click('[data-act=restore]'); await tick(150); await page.click('#sheet [data-sact=go]'); await tick(250);
  ok((await xOf()).docs[0].p === 0, 'restored where the photo is not, the bill no longer says it has one', (await xOf()).docs);
  await openTool('docs');
  ok(!/with a photo/.test(await txt(page, '#dc-list')), 'and the list agrees', await txt(page, '#dc-list'));
  await page.click('#dc-list [data-sact=open]'); await tick(250); await page.click('#sheet [data-sact=pick]'); await tick(300); await shut();
  ok(!!(await page.evaluate(id => window.__st.files['ph-' + id], keptId)), 'a photo can be added again');
  await nav(page, 'settings'); await tick(100); await page.click('[data-act=erase]'); await tick(100); await page.click('[data-sact=go]'); await tick(250);
  ok(!(await page.evaluate(() => Object.keys(window.__st.files).some(n => /^ph-/.test(n)))), 'erasing everything erases the photos too', await page.evaluate(() => Object.keys(window.__st.files)));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  {
  // ---- the same in Malayalam
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const dml = JSON.parse(SAMPLE); dml.core.lang = 'ml';
  dml.core.x = { me: 'Asha', docs: [{ id: 'd1', n: 'Mixer grinder', d: '2026-11-20', a: 2500, w: '2026-12-20', p: 0 }], fam: [{ who: 'Ravi', m: '2026-12', spent: 5400, inn: 0, n: 31, cats: [['Food', 3000], ['Travel', 2400]], at: new Date('2026-12-02T09:00:00+05:30').getTime() }] };
  s = await open(browser, { data: JSON.stringify(dml), mock: { voice: 'chai twenty cash', inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(/Mixer grinder: വാറന്റി 20 ഡിസം, ഞായർ-ന് തീരും\s*എന്തെങ്കിലും തകരാറുണ്ടെങ്കിൽ അതിനു മുൻപ് ക്ലെയിം ചെയ്യൂ\./.test(await txt(page, '.need')), 'the warranty notice on Home is in Malayalam', await txt(page, '.need'));
  await page.click('.mic'); await tick(250);
  ok((await page.evaluate(() => window.__nv.calls)).indexOf('voice:ml-IN') > -1 && /കേട്ടത്: “chai 20 cash”\. ശരിയാണോ എന്ന് നോക്കി ചേർക്കൂ\./.test(await txt(page, '#toast')) && /₹20 · chai · ചായയും പലഹാരവും · ക്യാഷ് എന്ന് വായിച്ചു\./.test(await txt(page, '#q-smart')),
    'the microphone listens for Malayalam, and what the note reads as is said in Malayalam', [await txt(page, '#toast'), await txt(page, '#q-smart')]);
  await page.fill('#q-note', ''); await tick(100);
  await nav(page, 'tools'); await tick(250);
  const tml = await txt(page, '#view');
  ok(/കുടുംബം\s*1 പേർ അവരുടെ മാസം അയച്ചു/.test(tml) && /ബില്ലുകളും വാറന്റിയും\s*1 ബിൽ സൂക്ഷിച്ചിട്ടുണ്ട്; 1 വാറന്റി ഉടൻ തീരും/.test(tml) && !/[A-Za-z]{3,}/.test(tml.replace(/EMI|HRA|NPS|UPI|SMS|ATM|PUC|SIP|KSEB/g, '')), 'the new rows on Tools are in Malayalam, with nothing left in English', tml);
  await page.click('#view [data-act=docs]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'ബില്ലുകളും വാറന്റിയും' && /Mixer grinder\s*വാറന്റി 20 ഡിസം 2026 വരെ\s*₹2,500/.test(await txt(page, '#dc-list')) && /ഫോട്ടോകൾ ഈ ഫോണിൽ മാത്രമേ ഉണ്ടാകൂ\./.test(await txt(page, '#sheet-body')), 'bills and warranties are in Malayalam', await txt(page, '#sheet-body'));
  await page.click('#dc-list [data-sact=open]'); await tick(250);
  const dform = (await txt(page, '#sheet-body')).replace(/Mixer grinder/g, '');
  ok(/ഫോട്ടോ എടുക്കുക\s*ഫോട്ടോ തിരഞ്ഞെടുക്കുക/.test(dform) && /വാങ്ങിയ ദിവസം/.test(dform) && /വില/.test(dform) && /വാറന്റി എന്നുവരെ/.test(dform) && /6 മാസം\s*1 വർഷം/.test(dform) && !/[A-Za-z]{3,}/.test(dform), 'and so is the form for one', dform);
  await shut();
  await page.click('#view [data-act=family]'); await tick(250);
  const fml = (await txt(page, '#sheet-body')).replace(/Ravi/g, '');
  ok(await txt(page, '#sheet-title') === 'കുടുംബം' && /വീട്ടിലെ ആകെ ചെലവ്/.test(fml) && /നിങ്ങളും മറ്റ് 1 പേരും; ദിവസച്ചെലവിൽ നിന്ന്\./.test(fml) && /31 ചെലവ്, അയച്ചത് 2 ഡിസം, ബുധൻ/.test(fml) && /എന്റെ ഡിസംബർ അയയ്ക്കുക/.test(fml) && /ഭക്ഷണം/.test(fml) && !/[A-Za-z]{3,}/.test(fml),
    'the family view is in Malayalam', fml);
  await shut();
  await nav(page, 'settings'); await tick(150);
  const csv = 'Date,Narration,Withdrawal Amt.,Deposit Amt.\n28/11/2026,UPI-SREE TEA STALL-teastall@okaxis,60.00,\n29/11/2026,ATM WDL KOLLAM,2000.00,\n30/11/2026,NEFT CR-XYZ TECH-SALARY,,42000.00\n';
  await page.evaluate(t => { window.__nv.stmt = t; }, JSON.stringify({ kind: 'text', text: csv })); await page.click('[data-act=stmt]'); await tick(400);
  const sml = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'സ്റ്റേറ്റ്മെന്റ് ചേർക്കുക' && /28 നവം 2026 മുതൽ 30 നവം 2026 വരെ 3 വരി: 2 പേയ്മെന്റ്, 1 ക്രെഡിറ്റ്\./.test(sml) && /1 പേയ്മെന്റ് ചെലവായി ചേരും, ₹60\./.test(sml) && /1 എണ്ണം ദിവസ പരിധിക്ക് പുറത്ത് നിർത്തും/.test(sml) && /വന്ന പണവും ചേർക്കുക: 1 ക്രെഡിറ്റ്, ₹42,000/.test(sml) && /28 നവം, ശനി,\s*ചെലവ്/.test(sml) && /ക്യാഷ് പിൻവലിച്ചത്/.test(sml),
    'a statement is sorted and described in Malayalam', sml);
  await page.click('#sheet [data-sact=go]'); await tick(300);
  ok(/സ്റ്റേറ്റ്മെന്റിൽ നിന്ന് 1 ചെലവും മറ്റ് 1 പേയ്മെന്റും ചേർത്തു\./.test(await txt(page, '#toast')), 'and so is what it added', await txt(page, '#toast'));
  const stg = await txt(page, '#view');
  ok(/‘ഇന്ന് ബാക്കി’ ലോക്ക് സ്ക്രീനിൽ കാണിക്കുക/.test(stg) && /ബാങ്ക് സ്റ്റേറ്റ്മെന്റ് ചേർക്കുക/.test(stg) && /കമ്പ്യൂട്ടറിൽ കാണാനുള്ള വ്യൂവർ സേവ് ചെയ്യുക/.test(stg) && /പാനലിൽ ഒരു ടൈൽ ചേർക്കുക/.test(stg), 'the new settings are in Malayalam');
  await nav(page, 'bills'); await tick(200);
  await page.click('[data-act=editbill][data-id=b1]'); await tick(250);
  await page.click('#b-day-g [data-day="5"]'); await tick(50); await page.click('#sheet [data-sact=save]'); await tick(250);
  await page.click('[data-act=editbill][data-id=b1]'); await tick(250);
  ok(/പണം അടയ്ക്കേണ്ട UPI ID/.test(await txt(page, '#sheet-body')) && /എന്റെ കലണ്ടറിൽ ചേർക്കുക/.test(await txt(page, '#sheet-body')), 'a bill’s UPI ID and calendar button are in Malayalam', (await txt(page, '#sheet-body')).slice(0, 300));
  await shut();
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }


  console.log('AF. version 1.18: something else, for a payment that needs a tap');
  {
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  const chipsOf = id => page.$$eval('[data-act=sort][data-id="' + id + '"]', e => e.map(x => x.textContent));
  const itemOf = async id => (await month(page, '2026-11')).items.find(i => i.id === id);
  const more = async () => { if (await page.isVisible('[data-act=heldmore]')) { await page.click('[data-act=heldmore]'); await tick(100); } };
  const T1 = new Date('2026-11-30T10:00:00+05:30').getTime();
  const held = (id, d, a, n, extra) => Object.assign({ id, d, t: new Date(d + 'T10:00:00+05:30').getTime(), a, c: 'other', n, w: n, m: 'upi', k: '', s: 'sms-' + id, r: 'Rs.' + a + ' debited from A/c XX9568 to ' + n, i: '9568', h: 1 }, extra || {});
  const mk18 = lang => {
    const d = JSON.parse(SAMPLE);
    d.months['2026-11'] = { items: [
      held('h1', '2026-11-30', 5000, 'Fund to home'),
      held('h2', '2026-11-29', 2794, 'Bajaj Finance Limite', { i: '6519' }),
      held('h3', '2026-11-21', 5056.59, 'CRED Club'),
      held('h4', '2026-11-14', 1100, 'Payment', { w: '', m: 'bank' }),
      held('h5', '2026-11-12', 3000, 'Zerodha Broking'),
      held('h6', '2026-11-10', 2000, 'Arun Kumar'),
      held('h7', '2026-11-09', 1500, 'Tanishq Jewellers'),
      held('h8', '2026-11-08', 6000, 'Joseph Mathew')
    ], updatedAt: T1 };
    d.core.x = Object.assign({}, d.core.x || {}, { inv: [{ id: 'v1', n: 'Nifty index fund', kd: 'mf', inv: 20000, v: 21000, u: 0, p: 0, sip: 3000, at: T1 }] });
    d.core.smsTs = new Date('2026-12-01T00:00:00+05:30').getTime();
    if (lang) d.core.lang = lang;
    return JSON.stringify(d);
  };
  s = await open(browser, { data: mk18(), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(/8 payments need a tap/.test(await txt(page, '.sortbox h2')), 'the payments wait for a tap', await txt(page, '.sortbox h2'));
  await page.click('[data-act=heldmore]'); await tick(150);
  let ch = await chipsOf('h1');
  ok(ch.indexOf('Sent home') > -1 && ch.indexOf('Sent home') < ch.indexOf('Daily spend') && ch[ch.length - 1] === 'Something else…', 'money sent home is offered as such, and every payment has a Something else choice', ch);
  ok((await chipsOf('h2')).indexOf('Loan EMI') > -1 && (await chipsOf('h5')).indexOf('An investment') > -1, 'a lender’s name brings up Loan EMI, a broker’s An investment');
  ch = await chipsOf('h3');
  ok(ch.join('|') === 'Daily spend|Card bill|A bill or EMI|Not a spend|Something else…', 'a payee that says nothing gets only the usual choices and Something else', ch);
  ok((await chipsOf('h8')).indexOf('Rent') === 0 && (await chipsOf('h8')).filter(x => x === 'Rent').length === 1, 'an amount that matches a bill still offers the bill first, and no second Rent', await chipsOf('h8'));
  ok(await overflow(page) === 0, 'no sideways scroll with the new choices');
  await page.screenshot({ path: SHOTS + '/af1-chips.png', fullPage: true });

  // one tap: sent home
  await page.click('[data-act=sort][data-id=h1][data-as="kd:home"]'); await tick(250);
  let it = await itemOf('h1'), c = await core(page);
  ok(it && !it.h && it.o === 1 && it.x === 'manual' && it.n === 'Fund to home' && /Fund to home is kept out of the daily limit\./.test(await txt(page, '#toast')), 'one tap keeps money sent home out of the daily limit, named as it came', [it, await txt(page, '#toast')]);
  ok(c.learn.fundtohome && c.learn.fundtohome.x === 'manual', 'and the next payment to it goes the same way', c.learn.fundtohome);
  await page.click('#toast button'); await tick(250);
  it = await itemOf('h1'); c = await core(page);
  ok(it.h === 1 && !it.o && !c.learn.fundtohome, 'undo puts it back to wait for a tap', it);
  await more();
  await page.click('[data-act=sort][data-id=h1][data-as="kd:home"]'); await tick(250);

  // a loan EMI that is not in Bills yet
  await page.click('[data-act=sort][data-id=h2][data-as="kd:emi"]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'What was it?' && /₹2,794 to Bajaj Finance Limite, Sun 29 Nov\./.test(await txt(page, '#sheet-body')) && await page.getAttribute('#ot-kinds [data-v=emi]', 'aria-pressed') === 'true' && await page.inputValue('#ot-n') === 'Bajaj Finance Limite',
    'a Loan EMI is checked first, named after the lender', (await txt(page, '#sheet-body')).slice(0, 200));
  ok(await txt(page, '#ot-say') === 'It is added to Bills, due on day 29 of each month, and marked paid for November.' && await page.isHidden('#ot-howbox') && await page.isHidden('#ot-keepbox'), 'it says the EMI goes into Bills', await txt(page, '#ot-say'));
  ok((await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] === 'Loan EMI', 'the answer the name points to comes first in the list');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); it = await itemOf('h2');
  const bj = c.bills.find(b => b.name === 'Bajaj Finance Limite');
  ok(bj && bj.amount === 2794 && bj.day === 29 && bj.emi === true && bj.paid['2026-11'] === 1 && !bj.paid['2026-12'] && it.x === 'bill' && it.b === bj.id && c.learn.bajajfinancelimite.x === 'bill' && c.learn.bajajfinancelimite.b === bj.id,
    'the EMI is added to Bills, paid for November and due again on the 29th; the next one is matched to it', [bj, it.x]);
  ok(/Bajaj Finance Limite is added to Bills, due on day 29 of each month\./.test(await txt(page, '#toast')), 'and says so', await txt(page, '#toast'));

  // a payment with no payee: a name of one's own
  await more();
  await page.click('[data-act=sort][data-id=h4][data-as=other]'); await tick(250);
  ok(/^₹1,100, Sat 14 Nov\./.test(await txt(page, '#sheet-body')) && await page.inputValue('#ot-n') === '' && await page.isHidden('#ot-keepbox') && await txt(page, '#ot-say') === 'Pick one, or give it a name and say how it counts.' && await page.getAttribute('#ot-how [data-v=out]', 'aria-pressed') === 'true',
    'with no payee the name starts empty, and there is nothing to remember it by', (await txt(page, '#sheet-body')).slice(0, 120));
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Give it a name, or pick one above.', 'it needs a name or a choice');
  await page.fill('#ot-n', 'Home expenses'); await page.click('#ot-how [data-v=in]'); await tick(80);
  ok(await page.isVisible('#ot-catbox') && await txt(page, '#ot-say') === 'It counts in the daily limit, like any other spend.', 'counted as a daily spend, it asks for the category');
  await page.click('#ot-cats [data-cat=grocery]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h4'); let x = await xOf();
  ok(!it.h && !it.o && it.n === 'Home expenses' && it.c === 'grocery' && x.kinds.length === 1 && x.kinds[0].n === 'Home expenses' && x.kinds[0].how === 'in' && x.kinds[0].c === 'grocery' && /Home expenses is counted as a daily spend\./.test(await txt(page, '#toast')),
    'a name of one’s own is used, and kept for next time', [it, x.kinds]);

  // an investment, into the holding it matches
  await more();
  await page.click('[data-act=sort][data-id=h5][data-as="kd:inv"]'); await tick(250);
  ok(await page.isVisible('#ot-invbox') && await page.getAttribute('#ot-inv [data-v=v1]', 'aria-pressed') === 'true' && await txt(page, '#ot-say') === 'It counts as saved, not spent, and is added to that holding.', 'an investment offers the holdings, the one with that SIP amount first');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h5'); c = await core(page); x = c.x;
  ok(it.x === 'save' && it.o === 1 && it.n === 'Nifty index fund' && x.inv[0].inv === 23000 && x.inv[0].v === 24000 && c.learn.zerodhabroking.x === 'save' && c.learn.zerodhabroking.h === 'v1' && /Added ₹3,000 to Nifty index fund\./.test(await txt(page, '#toast')),
    'it is counted as saved and added to the holding, and the broker is remembered with it', [it.x, x.inv[0], c.learn.zerodhabroking]);

  // money lent
  await more();
  await page.click('[data-act=sort][data-id=h6][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=lent]'); await tick(80);
  ok(await page.isHidden('#ot-nbox') && await page.isVisible('#ot-whobox') && await txt(page, '#ot-who-l') === 'Who owes you?' && await page.inputValue('#ot-who') === 'Arun Kumar' && await txt(page, '#ot-say') === 'It is listed under To get back on Home until it is paid back.' && await page.isHidden('#ot-keepbox'),
    'money lent asks who owes it');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h6');
  ok(it.x === 'lent' && it.lw === 'Arun Kumar' && it.o === 1 && /Arun Kumar owes you ₹2,000\. It’s under To get back on the Home tab\./.test(await txt(page, '#toast')) && /Arun Kumar/.test(await txt(page, '#view')), 'and it is under To get back', it);

  // a gift
  await more();
  await page.click('[data-act=sort][data-id=h7][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=gift]'); await tick(80);
  ok(await txt(page, '#ot-who-l') === 'Who was it for?' && await page.isVisible('#ot-nbox'), 'a gift asks who it was for');
  await page.fill('#ot-who', ''); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Say who it was for.', 'and needs the name');
  await page.fill('#ot-who', 'Meera'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h7'); x = await xOf();
  ok(it.x === 'manual' && it.c === 'shop' && it.n === 'Tanishq Jewellers' && x.gifts.some(g => g.w === 'Meera' && g.a === 1500 && g.k === 'g' && g.d === '2026-11-09') && /Noted in the gift register as a gift for Meera\./.test(await txt(page, '#toast')), 'it stays out of the daily limit and goes in the gift register', [it, x.gifts]);

  // rent, to the bill already there
  await more();
  const nBills = (await core(page)).bills.length;
  await page.click('[data-act=sort][data-id=h8][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=rent]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'Rent' && await txt(page, '#ot-say') === 'It is marked paid in Bills.', 'Rent finds the bill of that name', await txt(page, '#ot-say'));
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); it = await itemOf('h8');
  const rent = c.bills.find(b => b.name === 'Rent');
  ok(c.bills.length === nBills && it.x === 'bill' && it.b === rent.id && rent.paid['2026-11'] === 1 && /Rent marked paid\./.test(await txt(page, '#toast')), 'and marks it paid for that month, without a second bill', [rent.paid, it.x]);

  // one's own names, then remembering a payee as not a spend
  await page.click('[data-act=sort][data-id=h3][data-as=other]'); await tick(250);
  ok((await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] === 'Home expenses' && await page.getAttribute('#ot-kinds .chip >> nth=0', 'data-keep') !== null, 'one’s own names come first next time');
  await page.click('#ot-kinds [data-v="my:0"]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'Home expenses' && await page.getAttribute('#ot-how [data-v=in]', 'aria-pressed') === 'true' && await page.getAttribute('#ot-cats [data-cat=grocery]', 'aria-pressed') === 'true' && await page.isVisible('#ot-forget'), 'picking it fills in how it counts and the category');
  await page.click('#ot-forget'); await tick(120);
  ok(!(await xOf()).kinds.length && (await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] !== 'Home expenses' && /Removed from your entries\./.test(await txt(page, '#toast')), 'and it can be removed from the list');
  await page.click('#ot-kinds [data-v=self]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'To my own account' && await page.getAttribute('#ot-how [data-v=not]', 'aria-pressed') === 'true' && await page.isChecked('#ot-keep') && /Do the same for CRED Club next time/.test(await txt(page, '#ot-keepbox')), 'money to one’s own account is not a spend, and is remembered for the payee');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h3'); c = await core(page);
  ok(it.x === 'xfer' && it.n === 'To my own account' && c.learn.credclub.x === 'xfer' && c.learn.credclub.n === 'To my own account' && !c.x.kinds.length && await page.isHidden('.sortbox'), 'a ready answer’s name is not added to one’s own list; nothing waits any more', [it.x, c.learn.credclub]);

  // the next payments to the same payees go the same way by themselves
  const sms = (k, who, a, ts, mode) => ({ k, ts, from: 'VM-SBIINB', type: 'spend', a, ik: 'acct', id: '9568', mode: mode || 'upi', who, body: 'Rs.' + a + ' debited from A/c XX9568 to ' + who });
  const t3 = new Date('2026-12-02T09:00:00+05:30').getTime();
  await page.evaluate(m => { window.__st.sms = true; window.__st.inbox = { normal: m, debug: [], bank: [] }; window.__persist(); },
    [sms('n1', 'Fund to home', 5000, t3), sms('n2', 'Zerodha Broking', 3000, t3 + 60000), sms('n3', 'CRED Club', 4000, t3 + 120000)]);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(400);
  const dec = (await month(page, '2026-12')).items;
  const n1 = dec.find(i => i.s === 'n1'), n2 = dec.find(i => i.s === 'n2'), n3 = dec.find(i => i.s === 'n3');
  x = await xOf();
  ok(n1 && !n1.h && n1.o === 1 && n1.x === 'manual' && n1.n === 'Fund to home', 'the next money sent home is kept out of the daily limit by itself', n1);
  ok(n2 && !n2.h && n2.x === 'save' && n2.n === 'Nifty index fund' && x.inv[0].inv === 26000, 'the next payment to the broker goes into the holding', [n2, x.inv[0].inv]);
  ok(n3 && !n3.h && n3.x === 'xfer' && n3.n === 'To my own account', 'and the next one to CRED Club is left out of spending', n3);
  ok(!(await page.isVisible('.sortbox')), 'none of them waits for a tap');
  // editing one later keeps what was remembered
  await nav(page, 'spends'); await tick(200); await page.click('[data-act=edit][data-id="' + n1.id + '"]'); await tick(250); await page.fill('#e-note', 'Sent home, December'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page);
  ok(c.learn.fundtohome.x === 'manual' && c.learn.fundtohome.n === 'Sent home, December', 'editing it keeps it out of the daily limit next time, not turned into “not a spend”', c.learn.fundtohome);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // the same in Malayalam
  s = await open(browser, { data: mk18('ml'), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await page.click('[data-act=heldmore]'); await tick(150);
  ch = await chipsOf('h1');
  ok(ch.indexOf('വീട്ടിലേക്ക് അയച്ചത്') > -1 && ch[ch.length - 1] === 'മറ്റെന്തെങ്കിലും…' && (await chipsOf('h2')).indexOf('ലോൺ EMI') > -1, 'the new choices are in Malayalam', ch);
  await page.click('[data-act=sort][data-id=h2][data-as="kd:emi"]'); await tick(250);
  const sb = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'ഇത് എന്തായിരുന്നു?' && /Bajaj Finance Limite-ന് ₹2,794, 29 നവം, ഞായർ\./.test(sb) && /എല്ലാ മാസവും 29-ന് അടയ്ക്കേണ്ട ബില്ലായി ചേർക്കും; നവംബർ-ലേത് അടച്ചതായി കുറിക്കും\./.test(sb) && /ചേരുന്നത് തിരഞ്ഞെടുക്കൂ/.test(sb) && /ഇതിന് എന്ത് പേര് നൽകണം\?/.test(sb),
    'the sheet is in Malayalam', sb.slice(0, 400));
  const kinds = (await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent))).join(' ');
  ok(!/[A-Za-z]{3,}/.test(kinds.replace(/EMI/g, '')), 'every ready answer is in Malayalam', kinds);
  await page.click('#ot-kinds [data-v=emi]'); await tick(80);
  const howT = (await txt(page, '#ot-howbox')) + ' ' + (await txt(page, '#ot-say')) + ' ' + (await txt(page, '#ot-keepbox'));
  ok(/ദിവസച്ചെലവ്\s*പരിധിക്ക് പുറത്ത്\s*ചെലവല്ല/.test(howT) && /ഇത് ചെലവാണ്, പക്ഷേ ദിവസ പരിധിയിൽ കൂട്ടില്ല\./.test(howT) && /അടുത്ത തവണയും Bajaj Finance Limite-ന് ഇതുതന്നെ ചെയ്യുക/.test(howT), 'so are how it counts, what that means and the remembering', howT);
  await page.click('#ot-kinds [data-v=home]'); await tick(80); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Bajaj Finance Limite ദിവസ പരിധിക്ക് പുറത്ത് നിർത്തി\./.test(await txt(page, '#toast')), 'and what it did', await txt(page, '#toast'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
