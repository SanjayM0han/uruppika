// 1.31: Tools as the fifth place at the bottom with the plan pages inside it, Settings as a list of its parts with a page for each, and the way to a newer version made plain.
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


const tabsOf = page => page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()).join('|'));
const rows = (page, sel) => page.$$eval(sel + ' .row', b => b.map(e => e.querySelector('.row-title').textContent.trim() + ': ' + e.querySelector('.row-meta').textContent.trim()));
const secOf = page => page.getAttribute('#view', 'data-sec');

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;

  console.log('A. Tools has its own place at the bottom');
  ok(await tabsOf(page) === 'Home|Spends|Bills|Money|Tools', 'the fifth button is Tools', await tabsOf(page));
  await page.click('a[data-tab=plan]'); await tick(200);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isHidden('#bar-back') && await page.isVisible('#tl-q') && await page.$('.segnav') === null && await page.getAttribute('a[data-tab=plan]', 'aria-current') === 'page', 'one tap opens the list of tools, with the box to find one', await txt(page, '#bar-title'));
  ok((await heads(page)).filter(h => h !== 'Shortcuts' && h !== 'Browse by category').join('|') === 'Daily spending|Budget & goals|Banks & cards|Reports|Travel & family|Calculators|Daily planner|Records & app', 'the tools are in eight groups', await heads(page));
  ok((await rows(page, '#tools-yours')).slice(0, 3).join(' / ') === 'Salary plan: This salary split into bills, savings and a daily limit / Savings goals: What you are putting aside, and how far each goal is / Monthly limits: A cap for each kind of spend, and what is left of it', 'the salary plan, the savings and the limits are its first three rows', await rows(page, '#tools-yours'));
  ok((await rows(page, '#tools-papers')).slice(-3).join(' / ') === 'Settings: Language, currency, auto-log, lock and backup / About and support: Who made Uruppika, and how to reach him / Get the latest version: This version is from Tue 1 Dec 2026.', 'and the app itself closes the last group', await rows(page, '#tools-papers'));
  // the plan pages
  await page.click('#tools-yours [data-pseg=savings]'); await tick(200);
  ok(await txt(page, '#bar-title') === 'Plan' && await page.isVisible('#bar-back') && (await page.$$eval('.segnav button', b => b.map(e => e.textContent + ':' + e.getAttribute('aria-pressed')))).join() === 'Salary:false,Savings:true,Limits:false' && await page.$('#pl-saved') !== null && await page.getAttribute('a[data-tab=plan]', 'aria-current') === 'page', 'a plan page opens with the other two one tap away and an arrow back', await txt(page, '#bar-title'));
  await page.click('.segnav [data-pseg=limits]'); await tick(150);
  ok(await page.$('#pl-caps') !== null && await txt(page, '#bar-title') === 'Plan', 'the three change among themselves');
  await page.click('[data-nav=back]'); await tick(150);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isHidden('#bar-back') && await page.isVisible('#tl-q') && await page.evaluate(() => scrollY) === 0, 'the arrow goes up to the list');
  await page.click('#tools-yours [data-pseg=salary]'); await tick(150);
  await page.click('a[data-tab=plan]'); await tick(150);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isVisible('#tl-q'), 'so does tapping Tools again');
  await page.click('#tools-yours [data-pseg=salary]'); await tick(150);
  ok(await page.evaluate(() => window.TP.onBack()) === true && await txt(page, '#bar-title') === 'Tools' && await page.evaluate(() => window.TP.onBack()) === true && await txt(page, '#bar-title') === 'Uruppika', 'the phone’s Back goes from a plan page to the list, then Home');
  await page.click('a[data-tab=plan]'); await tick(100); await page.click('#tools-yours [data-pseg=limits]'); await tick(100); await page.click('a[data-tab=bills]'); await tick(100); await page.click('a[data-tab=plan]'); await tick(150);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.$('#pl-caps') === null, 'coming from another place it is the list again, not the page left open');
  // finding
  await page.fill('#tl-q', 'salary'); await tick(100);
  ok((await toolsShown(page)).indexOf('Salary plan') === 0 && (await toolsShown(page)).indexOf('Salary history') > 0 && await page.isHidden('#tl-jump'), 'the box finds the plan pages too, and the row of jumps steps aside', await toolsShown(page));
  await page.fill('#tl-q', 'version'); await tick(100);
  ok((await toolsShown(page)).join('|') === 'Get the latest version' && (await heads(page)).join() === 'Records & app', 'and the way to a newer version', await toolsShown(page));
  await page.fill('#tl-q', ''); await tick(100);
  // the jumps
  ok((await page.$$eval('#tl-jump .group-tile strong', b => b.map(e => e.textContent))).join('|') === 'Daily spending|Budget & goals|Banks & cards|Reports|Travel & family|Calculators|Daily planner|Records & app' && await page.isVisible('#tl-jump'), 'eight buttons name the groups');
  await page.click('#tl-jump [data-to=tools-h-back]'); await tick(100);
  let h = await box(page, '#tools-h-back'), bar = await box(page, '#bar');
  ok(await page.isHidden('#tl-jump') && await page.isVisible('#tools-back') && await page.isHidden('#tools-yours') && await page.isVisible('#bar-back') && h.top >= bar.bottom - 1, 'a button opens that group alone, under the title, with an arrow back', [bar, h]);
  await page.click('[data-nav=back]'); await tick(100);
  ok(await page.isVisible('#tl-jump') && await page.isHidden('#bar-back'), 'the arrow goes back to the eight groups');
  await page.click('#tl-jump [data-to=tools-h-papers]'); await tick(100);
  ok(await page.isVisible('#tools-papers [data-act=support]'), 'the last group holds the rows about the app');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '131-tools-end.png') });
  // the rows about the app
  await page.click('#tools-papers [data-act=support]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'About and support', 'About and support opens from Tools');
  await page.click('.sheet-head [data-close]'); await tick(100);
  const n0 = (await page.evaluate(() => window.__nv.calls)).filter(c => c === 'openSite').length;
  await page.click('#tools-papers [data-act=getnew]'); await tick(100);
  ok((await page.evaluate(() => window.__nv.calls)).filter(c => c === 'openSite').length === n0 + 1, 'Get the latest version opens the download page');
  await page.click('#tools-papers [data-act=opensettings]'); await tick(200);
  ok(await txt(page, '#bar-title') === 'Settings' && await secOf(page) === 'list' && await page.isVisible('#set-list'), 'Settings opens from Tools, on its list');
  await page.click('[data-nav=back]'); await tick(150);
  ok(await txt(page, '#bar-title') === 'Tools', 'and the arrow comes back to Tools');
  // a plan page as a shortcut on Home
  await nav(page, 'home'); await tick(150);
  ok(await page.$('#home-short [data-act=alltools]') === null && (await chips(page)).join('|') === 'Shopping list|Trips and events|Report for any dates|Bring in a bank statement', 'Home no longer needs an All tools shortcut', await chips(page));
  await page.click('[data-act=pins]'); await tick(250);
  ok(/Tick up to 8 to keep on Home, under today’s spends\.$/.test(await txt(page, '#sheet-body .muted')) && (await page.$$eval('#pn-list [data-sact=pin]', b => b.map(e => e.dataset.a).filter(a => /^pseg:/.test(a)))).join() === 'pseg:salary,pseg:savings,pseg:limits', 'the plan pages can be shortcuts', await page.$$eval('#pn-list [data-sact=pin]', b => b.map(e => e.dataset.a).filter(a => /^pseg:/.test(a))));
  await page.click('#pn-list [data-a="pseg:salary"]'); await page.click('#pn-list [data-a=getnew]'); await tick(100);
  ok((await xOf(page)).pins.join() === 'shoplist,tags,range,stmt,pseg:salary,getnew' && (await chips(page)).slice(4).join('|') === 'Salary plan|Get the latest version', 'so can the way to a newer version', await chips(page));
  await page.click('#sheet [data-sact=done]'); await tick(100);
  await page.click('#home-short [data-act=pseg][data-pseg=salary]'); await tick(200);
  ok(await txt(page, '#bar-title') === 'Plan' && await page.$('#payday-head') !== null && await page.getAttribute('a[data-tab=plan]', 'aria-current') === 'page', 'the shortcut opens the salary plan', await txt(page, '#bar-title'));
  await nav(page, 'home'); await tick(100);
  await page.click('#home-short [data-act=getnew]'); await tick(100);
  ok((await page.evaluate(() => window.__nv.calls)).filter(c => c === 'openSite').length === n0 + 2, 'and the download page');
  const stored = await page.evaluate(() => window.__st.files['core.json']);
  for (const a of ['shoplist', 'tags', 'range', 'stmt', 'pseg:salary', 'getnew']) { await page.click('[data-act=pins]'); await tick(150); await page.click('#pn-list [data-a="' + a + '"]'); await tick(60); await page.click('#sheet [data-sact=done]'); await tick(80); }
  ok(/None chosen\. Edit keeps a tool here; all of them are under Tools\./.test(await txt(page, '#home-short')) && (await xOf(page)).pins.length === 0, 'with none chosen Home says where they are', await txt(page, '#home-short'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  const again = JSON.parse(SAMPLE); again.core = JSON.parse(stored);
  s = await open(browser, { data: JSON.stringify(again) }); page = s.page; tick = s.tick;
  ok((await chips(page)).slice(4).join('|') === 'Salary plan|Get the latest version' && !s.errs.length, 'the shortcuts are there the next time', await chips(page));
  // with only the basics shown the Tools button is put away, and a link into it brings everything back
  await nav(page, 'settings'); await tick(150); await page.click('#set-simple [data-v="1"]'); await tick(200);
  ok(await tabsOf(page) === 'Home|Spends|Bills', 'the basics put Tools away with Money', await tabsOf(page));
  await s.ctx.close();

  console.log('B. Settings is a list of its parts');
  s = await open(browser, { mock: { bd: '2026-11-20' } }); page = s.page; tick = s.tick;
  await page.click('a[data-tab=cards]'); await tick(100);
  await page.click('[data-nav=settings]'); await tick(200);
  ok(await txt(page, '#bar-title') === 'Settings' && await secOf(page) === 'list' && await page.isVisible('#bar-back') && await page.isHidden('#bar-set'), 'the gear opens the list');
  ok((await rows(page, '#set-list')).join(' / ') === 'General: English · INR · Just you · Everything / Auto-log from SMS: SMS access is off / Notifications: Reminders for bills, the day’s log and the week / Bank and payment apps: Off / Privacy: No lock on the app / Backup and export: No weekly backup / Your data: Saved on this phone only. Nothing is sent anywhere.', 'one row for each part, saying how it is set', await rows(page, '#set-list'));
  ok(/^Made by Sanjay Mohan/.test(await txt(page, '#set-made')) && (await box(page, '#set-made')).top > (await box(page, '#set-upd')).bottom, 'the author card follows version information');
  ok(await txt(page, '#set-upd .upd-top') === 'Uruppika 1.59What’s new' && await txt(page, '#set-age') === 'This version is from Fri 20 Nov 2026.' && await txt(page, '#set-upd .btn') === 'Get the latest version' && (await box(page, '#set-upd')).top > (await box(page, '#set-list')).bottom && !(await page.$eval('#set-upd', e => e.classList.contains('old'))), 'version, build date and update button follow the settings list', await txt(page, '#set-upd'));
  ok((await box(page, '#set-list li:last-child')).bottom <= (await box(page, '.tabs')).top + 1 && await page.evaluate(() => document.documentElement.scrollHeight) < 1040, 'the whole list fits on the first screen', [await box(page, '#set-list li:last-child'), await page.evaluate(() => document.documentElement.scrollHeight)]);
  const m0 = (await page.evaluate(() => window.__nv.calls)).filter(c => c === 'openSite').length;
  await page.click('#set-upd [data-act=getnew]'); await tick(100);
  ok((await page.evaluate(() => window.__nv.calls)).filter(c => c === 'openSite').length === m0 + 1, 'the button opens the download page');
  await page.click('#set-upd [data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.59' && (await page.$$('#wn-list li')).length === 18, 'What’s new is beside the version', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '131-settings.png') });
  // each part on a page of its own
  const only = async (sec, has, hasNot) => {
    await page.click('#set-list [data-sec=' + sec + ']'); await tick(200);
    const good = await secOf(page) === sec && await page.evaluate(() => scrollY) === 0 && await txt(page, '#bar-title') === 'Settings' && await page.isVisible('#bar-back') && await page.$('#set-list') === null && await page.$('#set-made') === null && (await Promise.all(has.map(x => page.isVisible(x)))).every(Boolean) && (await Promise.all(hasNot.map(x => page.$(x)))).every(x => x === null);
    const hs = await heads(page);
    await page.click('[data-nav=back]'); await tick(150);
    return [good && await secOf(page) === 'list' && await page.isVisible('#set-list'), hs];
  };
  let r = await only('gen', ['[data-act=lang][data-l=ml]', '[data-act=currency]', '[data-act=shsetup]', '#set-simple', '#tz'], ['input[data-auto=on]', '[data-act=erase]', '[data-act=backup]']);
  ok(r[0] && r[1].join('|') === 'Language · ഭാഷ · भाषा · மொழி|Currency|Solo, couple or family|How much to show|Text size|Interaction and accessibility', 'General has the language, the currency, who it is for, how much to show, the text size and how the app responds', r);
  r = await only('auto', ['input[data-auto=on]'], ['[data-act=lang]', '[data-act=erase]', '[data-act=backup]', 'input[data-auto=nDue]']);
  ok(r[0] && r[1].join('|') === 'Auto-log from SMS', 'Auto-log has only its own switches', r);
  r = await only('notif', ['input[data-auto=nDue]'], ['input[data-auto=on]', '[data-act=backup]', '[data-act=erase]']);
  ok(r[0] && r[1].join('|') === 'Notifications', 'Notifications likewise', r);
  r = await only('apps', [], ['input[data-auto=on]', 'input[data-auto=nDue]', '[data-act=backup]']);
  ok(r[0] && r[1].join('|') === 'Bank and payment apps', 'Bank and payment apps', r);
  r = await only('lock', [], ['[data-act=backup]', '[data-act=erase]', 'input[data-auto=nDue]']);
  ok(r[0] && r[1].join('|') === 'Privacy', 'Privacy', r);
  r = await only('backup', ['[data-act=backup]', '[data-act=restore]', '[data-act=csv]', '[data-act=stmt]'], ['[data-act=erase]', 'input[data-auto=on]', '[data-act=lang]']);
  ok(r[0] && r[1].join('|') === 'Backup and export', 'Backup and export, with the statement and the other imports', r);
  r = await only('data', ['[data-act=erase]'], ['[data-act=backup]', '[data-act=lang]', 'input[data-auto=on]']);
  ok(r[0] && r[1].join('|') === 'Your data', 'Your data, with Erase all data', r);
  // what a row says follows what is set
  await page.click('#set-list [data-sec=gen]'); await tick(150);
  await page.click('[data-act=lang][data-l=hi]'); await tick(300); await page.click('[data-act=lang][data-l=en]'); await tick(300);
  await page.click('#set-simple [data-v="1"]'); await tick(200);
  ok(await secOf(page) === 'gen' && await page.isVisible('#set-simple'), 'a change inside a part keeps you on its page');
  await page.click('[data-nav=back]'); await tick(150);
  ok((await rows(page, '#set-list'))[0] === 'General: English · INR · Just you · The basics', 'the row then says the new setting', (await rows(page, '#set-list'))[0]);
  await page.click('#set-list [data-sec=gen]'); await tick(150); await page.click('#set-simple [data-v="0"]'); await tick(200); await page.click('[data-nav=back]'); await tick(150);
  await page.click('#set-list [data-sec=auto]'); await tick(150);
  const hadOn = await page.isChecked('input[data-auto=on]');
  await page.click('[data-nav=back]'); await tick(150);
  ok(hadOn === false || /On|SMS access is off/.test((await rows(page, '#set-list'))[1]), 'the auto-log row matches its switch', (await rows(page, '#set-list'))[1]);
  // back, in order
  await page.click('a[data-tab=cards]'); await tick(100); await page.click('[data-nav=settings]'); await tick(150);
  await page.click('#set-list [data-sec=backup]'); await tick(150);
  ok(await page.evaluate(() => window.TP.onBack()) === true && await secOf(page) === 'list' && await page.evaluate(() => window.TP.onBack()) === true && await txt(page, '#bar-title') === 'Money', 'the phone’s Back goes from a part to the list, then to where Settings was opened');
  await page.click('[data-nav=settings]'); await tick(150); await page.click('#set-list [data-sec=lock]'); await tick(150);
  await page.click('a[data-tab=bills]'); await tick(150); await page.click('[data-nav=settings]'); await tick(150);
  ok(await secOf(page) === 'list', 'the gear always opens the list, not the part last looked at');
  // everything on one page is still there for whoever wants it
  await page.click('#set-all'); await tick(200);
  ok(await secOf(page) === 'all' && await page.isVisible('#set-jump') && (await heads(page)).length === 13 && await page.isVisible('#set-made') && await page.$('#set-list') === null && await page.$('#set-upd') === null, 'All settings on one page shows every part with the row of jumps', await heads(page));
  await page.click('#set-jump [data-to=set-h-upd]'); await tick(100);
  ok((await box(page, '#set-h-upd')).top < (await box(page, '.tabs')).top - 100, 'which has a jump to Updates too', await box(page, '#set-h-upd'));
  await page.click('[data-nav=back]'); await tick(150);
  ok(await secOf(page) === 'list', 'and the arrow goes back to the list');
  ok(await overflow(page) <= 0 && !s.errs.length, 'nothing runs off the side, no page errors', s.errs);
  await s.ctx.close();
  // a version that has been out a while says so, and the button stands out
  s = await open(browser, { mock: { bd: '2026-09-20' } }); page = s.page; tick = s.tick;
  await page.click('[data-nav=settings]'); await tick(200);
  ok(await txt(page, '#set-age') === 'This version is from Sun 20 Sep 2026, 73 days ago.' && /cannot look for a new version by itself/.test(await txt(page, '#set-upd')) && await page.$eval('#set-upd', e => e.classList.contains('old')) && !(await page.$eval('#set-upd .btn', e => e.classList.contains('quiet'))), 'an old version says how old, and its button stands out', await txt(page, '#set-age'));
  await page.click('a[data-tab=plan]'); await tick(150);
  ok((await rows(page, '#tools-papers')).slice(-1)[0] === 'Get the latest version: This version is from Sun 20 Sep 2026, 73 days ago.', 'Tools says the same', (await rows(page, '#tools-papers')).slice(-1)[0]);
  await s.ctx.close();
  s = await open(browser, { mock: { bd: '' } }); page = s.page; tick = s.tick;
  await page.click('[data-nav=settings]'); await tick(200);
  ok(await page.$('#set-age') === null && await page.isVisible('#set-upd [data-act=getnew]') && !s.errs.length, 'a build that does not say when it was made leaves the line out', await txt(page, '#set-upd'));
  await page.click('a[data-tab=plan]'); await tick(150);
  ok((await rows(page, '#tools-papers')).slice(-1)[0] === 'Get the latest version: Opens the download page in your browser', 'and Tools says what the button does instead');
  await s.ctx.close();
  // without the phone there are only the parts that work in a browser
  s = await open(browser, { native: false }); page = s.page; tick = s.tick;
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('[data-nav=settings]'); await tick(200);
  ok((await rows(page, '#set-list')).map(x => x.split(':')[0]).join('|') === 'General|Your data' && await page.$('#set-upd') === null && await page.isVisible('#set-made') && !s.errs.length, 'without the phone the list has General and Your data', await rows(page, '#set-list'));
  await page.click('a[data-tab=plan]'); await tick(150);
  ok((await rows(page, '#tools-papers')).slice(-2).map(x => x.split(':')[0]).join('|') === 'Settings|About and support', 'and Tools leaves out the row that needs the phone');
  await s.ctx.close();

  console.log('B2. a sheet that can only say where to go next has a button that goes there');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'tools'); await tick(150); await page.click('#tools-yours [data-act=forecast]'); await tick(250);
  ok(/No account has a balance yet/.test(await txt(page, '#sheet-body')) && await txt(page, '#sheet [data-sact=leave]') === 'Go to Money', 'the forecast with no balance offers Money', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=leave]'); await tick(200);
  ok(await page.isHidden('#sheet') && await txt(page, '#bar-title') === 'Money' && await page.getAttribute('[data-act=mseg][data-mseg=all]', 'aria-pressed') === 'true', 'and goes there', await txt(page, '#bar-title'));
  await nav(page, 'tools'); await tick(150); await page.click('#tools-yours [data-act=yearly]'); await tick(250);
  ok(await txt(page, '#sheet [data-sact=leave]') === 'Go to Bills', 'yearly costs with nothing yearly offers Bills');
  await page.click('#sheet [data-sact=leave]'); await tick(200);
  ok(await page.isHidden('#sheet') && await txt(page, '#bar-title') === 'Bills' && await page.getAttribute('[data-act=bseg][data-bseg=list]', 'aria-pressed') === 'true', 'and goes there');
  await nav(page, 'tools'); await tick(150); await page.click('#tools-plan [data-act=waivers]'); await tick(250);
  ok(/No card has a fee waiver entered\./.test(await txt(page, '#sheet-body')) && await txt(page, '#sheet [data-sact=leave]') === 'Go to Cards', 'fee waivers with none entered offers Cards');
  await page.click('#sheet [data-sact=leave]'); await tick(200);
  ok(await page.isHidden('#sheet') && await txt(page, '#bar-title') === 'Money' && await page.getAttribute('[data-act=mseg][data-mseg=cards]', 'aria-pressed') === 'true' && !s.errs.length, 'and goes there', s.errs);
  await s.ctx.close();

  console.log('C. what is new, and an update from 1.30');
  const old = JSON.parse(SAMPLE); old.core.ver = '1.30';
  s = await open(browser, { data: JSON.stringify(old) }); page = s.page; tick = s.tick;
  ok(/New in 1\.59\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(await txt(page, '.need')), 'Home says what changed', (await txt(page, '.need')).slice(0, 160));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-31 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Tools has its own place|Settings, as a short list|Get the latest version' && await page.$('#wn-30') === null, 'the list has the three changes of 1.31 under the newest, and nothing older for someone coming from 1.30', await txt(page, '#wn-31'));
  await page.click('#sheet [data-sact=ok]'); await tick(150);
  ok((await core(page)).ver === '1.59' && !s.errs.length, 'and is not shown again');
  await s.ctx.close();

  console.log('D. in Malayalam, Hindi and Tamil, dark, on a narrow phone');
  const TOOLS = { ml: 'ടൂളുകൾ', hi: 'टूल', ta: 'கருவிகள்' };
  for (const lang of ['ml', 'hi', 'ta']) {
    const pre = JSON.parse(SAMPLE); pre.core.lang = lang;
    s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre), mock: { bd: '2026-09-20' } }); page = s.page; tick = s.tick;
    const fit = await page.$$eval('.tabs a:not([hidden]) span:last-child', e => e.map(x => x.scrollWidth - x.clientWidth));
    ok((await page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()))).pop() === TOOLS[lang] && fit.every(v => v <= 0) && await overflow(page) <= 0, lang + ': the five buttons at the bottom fit, the last one Tools', fit);
    await page.click('a[data-tab=plan]'); await tick(250);
    let left = await leftIn(page, '#view');
    ok(!left.length && await overflow(page) <= 0 && await txt(page, '#bar-title') === TOOLS[lang], lang + ': the Tools list', left);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '131-tools-' + lang + '-320.png') });
    await page.click('#tools-yours [data-pseg=limits]'); await tick(200);
    left = await leftIn(page, '#view');
    ok(!left.length && await overflow(page) <= 0 && (await page.$$eval('.segnav button', b => b.map(x => x.scrollWidth - x.clientWidth))).every(v => v <= 0), lang + ': a plan page, with its three buttons', left);
    await page.click('[data-nav=settings]'); await tick(250);
    left = await leftIn(page, '#view');
    ok(!left.length && await overflow(page) <= 0 && !/[A-Za-z]{4}/.test((await txt(page, '#set-age')).replace(/Uruppika/g, '')), lang + ': the Settings list, with the version’s age', [left, await txt(page, '#set-age')]);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '131-settings-' + lang + '-320.png') });
    for (const sec of ['gen', 'auto', 'notif', 'apps', 'lock', 'backup', 'data']) {
      await page.click('#set-list [data-sec=' + sec + ']'); await tick(200);
      left = await leftIn(page, '#view');
      ok(!left.length && await overflow(page) <= 0, lang + ': the ' + sec + ' page', left);
      await page.click('[data-nav=back]'); await tick(120);
    }
    await nav(page, 'home'); await tick(200);
    ok(!(await leftIn(page, '#view')).length && await overflow(page) <= 0, lang + ': Home', await leftIn(page, '#view'));
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
