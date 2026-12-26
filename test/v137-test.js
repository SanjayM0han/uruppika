// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.38: the wording in other languages read from its own files and only when used, a quicker way through the patterns,
// a few more words about the developer, the support address in the Play build, and two reminders on Home once a month.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const SHOTS = path.join(ROOT, 'build', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-18T14:30:00+05:30').getTime(), DAY = 86400000;
const JAN3 = new Date('2027-01-03T10:00:00+05:30').getTime();

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  if (opts.audit) await page.addInitScript(() => { window.__mlAudit = { n: 0, bad: [] }; });
  if (opts.native !== false) await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector(opts.native === false ? '#sheet-title' : '.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const read = page => page.evaluate(() => window.__nv.lang.slice());
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const calloutOf = (page, title) => page.evaluate(t => { const c = [...document.querySelectorAll('.callout')].find(x => x.querySelector('strong').textContent.trim() === t); return c ? c.textContent.replace(/\s+/g, ' ').trim() : ''; }, title);
const tap = (page, title, label) => page.evaluate(([t, l]) => { const c = [...document.querySelectorAll('.callout')].find(x => x.querySelector('strong').textContent.trim() === t); [...c.querySelectorAll('button')].find(b => b.textContent.trim() === l).click(); }, [title, label]);
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// a phone that has answered every question, with nothing waiting on Home
const DONE = f => withData(d => { d.core.ver = '1.58'; d.core.auto = Object.assign({}, d.core.auto, { on: 1, asked: 1 }); d.core.nf = { on: 0, asked: 1 }; d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1 }); if (f) f(d); });   // s27: the notice about bank SMS from January 2027 has been answered (1.41), so January's other notices are the ones tested here
// the same phone with a dozen spends in the log, and bank messages that have been read since the tenth of December
const USED = f => DONE(d => {
  for (let i = 0; i < 12; i++) d.months['2026-12'].items.push({ id: 'u' + i, d: '2026-12-1' + (i % 8), t: Date.parse('2026-12-1' + (i % 8) + 'T12:00:00+05:30') + i * 1000, a: 20 + i, c: 'food', n: 'Tea ' + i, m: 'upi', k: '' });
  d.core.x = Object.assign({}, d.core.x, { gapFrom: Date.parse('2026-12-10T09:00:00+05:30') });
  if (f) f(d);
});
// Android has given SMS access: the app hears of it when it comes to the front
async function smsOn(s) {
  await s.page.evaluate(() => { window.__st.sms = true; window.__st.inbox = { normal: [], debug: [], bank: [] }; window.__persist(); });
  await s.tick(5000); await s.page.evaluate(() => window.TP.onResume()); await s.tick(400);
  if (await s.page.isVisible('[data-sact=now]')) { await s.page.click('[data-sact=now]'); await s.tick(400); }
  if (await s.page.isVisible('#sheet-body [data-close]')) { await s.page.click('.sheet-head [data-close]'); await s.tick(200); }
}
const settings = async (s, sec) => { await s.page.click('[data-nav=settings]'); await s.tick(200); if (sec) { await s.page.click('[data-act=setsec][data-sec=' + sec + ']'); await s.tick(200); } };
const about = async s => { if (!(await s.page.isVisible('#set-about'))) { await s.page.click('[data-nav=settings]'); await s.tick(200); } await s.page.click('#set-about'); await s.tick(250); };
// words in English letters left in a piece of text, names of things aside
const NAMES = /Uruppika|PhonePe|Google Pay|Google Drive|Paytm|BHIM|SMS|UPI|Excel|CSV|PDF|WhatsApp|LinkedIn|GitHub|Instagram|Android|jsQR|Apache License|QR|[\w.]+@[\w.]+|[\w.-]+\.(?:com|dev|in)[\w/.-]*|sanjaymoh\.an|SanjayM0han|sanjay-mohan-\w+|Sanjay Mohan/g;
const english = t => (t.replace(NAMES, ' ').match(/[A-Za-z]{3,}/g) || []);

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. each language in a file of its own, read only when it is used');
  const html = fs.readFileSync(path.join(ROOT, 'assets', 'index.html'), 'utf8');
  ok(Buffer.byteLength(html) < 1900000 && /const LANG_HAVE = \["ml", ?"hi", ?"ta"\]/.test(html), 'the page no longer carries the three languages: it is under 1.9 MB and only names them', Buffer.byteLength(html));
  const files = ['keys', 'ml', 'hi', 'ta'].map(n => path.join(ROOT, 'assets', 'lang-' + n + '.json'));
  const keys = JSON.parse(fs.readFileSync(files[0], 'utf8'));
  ok(files.every(f => fs.existsSync(f)) && keys.k.length > 2000 && keys.r.length > 700 && ['ml', 'hi', 'ta'].every((c, i) => { const p = JSON.parse(fs.readFileSync(files[i + 1], 'utf8')); return p.t.length === keys.k.length && p.p.length === keys.r.length; }),
    'beside it are the English strings with their patterns, and one file for each language, all the same length', [keys.k.length, keys.r.length]);

  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('a[data-tab=spends]'); await tick(200); await page.click('a[data-tab=bills]'); await tick(200); await settings(s, 'gen');
  ok((await read(page)).length === 0, 'a phone kept in English opens, and goes from screen to screen, without reading any of them', await read(page));
  ok(await page.$$eval('.langsw button', e => e.map(b => b.textContent).join('|')) === 'English|മലയാളം|हिन्दी|தமிழ்', 'Settings still offers all four languages');
  await page.click('.langsw [data-l=hi]'); await tick(300);
  ok((await read(page)).join(',') === 'keys,hi' && await txt(page, '#bar-title') === 'सेटिंग्स' && (await core(page)).lang === 'hi', 'choosing Hindi reads the patterns and Hindi, and the screen turns to Hindi at once', [await read(page), await txt(page, '#bar-title')]);
  await page.click('.langsw [data-l=ta]'); await tick(300);
  await page.click('.langsw [data-l=hi]'); await tick(300);
  ok((await read(page)).join(',') === 'keys,hi,ta' && await txt(page, '#bar-title') === 'सेटिंग्स', 'Tamil is read when it is chosen, and going back to Hindi reads nothing again', await read(page));
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DONE(d => { d.core.lang = 'ml'; }) }); ({ page, tick } = s);
  ok((await read(page)).join(',') === 'keys,ml' && /ഇന്ന് ബാക്കി/.test(await txt(page, '.hero')), 'a phone kept in Malayalam opens in Malayalam, having read only Malayalam', [await read(page), await txt(page, '.hero')]);
  await page.screenshot({ path: path.join(SHOTS, '137-home-ml.png') });
  await s.ctx.close();

  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('[data-nav=ask]'); await tick(300);
  await page.fill('#c-in', 'ഇന്ന് എത്ര ബാക്കി'); await page.click('#sheet [data-sact=send]'); await tick(400);
  const mlAns = await page.$$eval('#thread .msg.coach', e => e[e.length - 1].textContent);
  ok(/[\u0D00-\u0D7F]/.test(mlAns) && (await read(page)).indexOf('hi') < 0 && (await read(page)).indexOf('ta') < 0, 'a question typed in Malayalam on an English phone is answered in Malayalam, with Hindi and Tamil still unread', [mlAns.slice(0, 60), await read(page)]);
  await s.ctx.close();

  // a build whose language files cannot be read stays in English, and says nothing is wrong
  s = await open(browser, { data: DONE(d => { d.core.lang = 'ml'; }), mock: { lang: false } }); ({ page, tick } = s);
  ok(/left today/.test(await txt(page, '.hero')) && s.errs.length === 0, 'if a language cannot be read, the app opens in English', await txt(page, '.hero'));
  await settings(s, 'gen'); await page.click('.langsw [data-l=ta]'); await tick(300);
  ok(await txt(page, '#bar-title') === 'Settings' && (await core(page)).lang === 'en' && s.errs.length === 0, 'and choosing one that cannot be read leaves it in English', (await core(page)).lang);
  await s.ctx.close();

  // the page by itself, as a file in a browser with no phone behind it
  s = await open(browser, { native: false }); ({ page, tick } = s);
  ok(await page.$('.langsw') === null, 'opened as a file with no phone behind it, the welcome offers no other language');
  await page.click('.sheet-head [data-close]'); await tick(150); await page.click('[data-nav=settings]'); await tick(200);
  ok(!/Language/.test(await txt(page, '#view')) && s.errs.length === 0, 'and neither does Settings', s.errs);
  await s.ctx.close();

  console.log('B. the quick way through the patterns gives what the slow way gives');
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { audit: true, data: USED(d => { d.core.lang = l; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.x.bkAsk = NOW - 40 * DAY; }) }); ({ page, tick } = s);
    for (const t of ['spends', 'bills', 'cards', 'plan', 'home']) { if (await page.isVisible('a[data-tab=' + t + ']')) { await page.click('a[data-tab=' + t + ']'); await tick(250); } }
    await page.click('[data-nav=settings]'); await tick(200);
    for (const sec of ['gen', 'auto', 'notif', 'apps', 'lock', 'backup', 'data']) {
      if (!(await page.$('[data-act=setsec][data-sec=' + sec + ']'))) continue;
      await page.click('[data-act=setsec][data-sec=' + sec + ']'); await tick(200);
      await page.click('#bar-back'); await tick(200);
    }
    await about(s);
    const a = await page.evaluate(() => window.__mlAudit);
    ok(a.n > 120 && a.bad.length === 0, l + ': ' + a.n + ' pieces of text went through the patterns, each the same both ways', a.bad.slice(0, 5));
    ok(s.errs.length === 0, l + ': no script errors', s.errs);
    await s.ctx.close();
  }

  console.log('C. about the developer');
  for (const mock of [{}, { store: 'play', pkg: 'app.uruppika' }]) {
    const name = mock.store ? 'Play build' : 'website build', mail = mock.store ? 'support.uruppika@gmail.com' : 'sanjaymohan237@gmail.com';
    s = await open(browser, { data: DONE(), mock }); ({ page, tick } = s);
    await about(s);
    ok(await txt(page, '#sp-intro') === 'I am a systems engineer from Kollam, Kerala, with an MCA in cybersecurity. My day job is keeping Linux servers, storage and networks running. I built Uruppika to make my own salary last till payday, and now share it with anyone who finds it useful.',
      name + ': About says who made the app, in three sentences', await txt(page, '#sp-intro'));
    const chai = await page.evaluate(() => { const e = document.querySelector('#sp-chai, #sp-links'); return Math.round(e.getBoundingClientRect().top); });
    ok(chai < 560, name + ': and what follows it is still on the first screen', chai);
    const links = await page.$$eval('#sp-links .row', e => e.map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    ok(links.indexOf('Email' + mail) >= 0 && links.filter(x => /@gmail/.test(x)).length === 1, name + ': the address to write to is ' + mail, links);
    await page.fill('#sp-msg', 'A small idea.'); await page.click('[data-sact=send]'); await tick(200);
    ok((await calls(page)).some(c => c.indexOf('open:mailto:' + mail + '?subject=') === 0), name + ': the form writes to that address', (await calls(page)).filter(c => /mailto/.test(c)).map(c => c.slice(0, 60)));
    if (await page.isVisible('#sheet-body')) { /* the sheet stays open behind the mail app */ }
    await page.click('#sp-privacy'); await tick(250);
    ok(await txt(page, '#pv-mail') === mail, name + ': the privacy policy gives the same address', await txt(page, '#pv-mail'));
    if (!mock.store) { await page.click('.sheet-head [data-close]'); await tick(200); await about(s); await tick(900); await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, '137-about.png') }); }
    ok(s.errs.length === 0, name + ': no script errors', s.errs);
    await s.ctx.close();
  }
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DONE(d => { d.core.lang = l; }) }); ({ page, tick } = s);
    await about(s);
    const t = await txt(page, '#sp-intro');
    ok(english(t).length === 0 && t.length > 80, l + ': the introduction is in the language of the screens', english(t));
    await s.ctx.close();
  }

  console.log('D. Settings, Bank and payment apps: a shorter note');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await settings(s, 'apps');
  const intro = await txt(page, '#nf-intro');
  ok(intro === 'Some payments send no SMS. With this on, Uruppika reads the alerts from your bank’s app and from payment apps such as PhonePe, Google Pay and Paytm, and logs what the SMS missed.' && intro.length < 190, 'the note says the same thing in under 190 letters', intro.length);
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DONE(d => { d.core.lang = l; }) }); ({ page, tick } = s);
    await settings(s, 'apps');
    ok(english(await txt(page, '#nf-intro')).length === 0, l + ': and it is in the language of the screens', english(await txt(page, '#nf-intro')));
    await s.ctx.close();
  }

  console.log('E. the first days of a month: check last month against the bank statement');
  const ST = 'Check last month against your bank statement';
  s = await open(browser, { data: USED(), now: JAN3 }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(ST) < 0, 'without leave to read bank messages, Home does not ask');
  await smsOn(s);
  ok((await callouts(page)).indexOf(ST) >= 0, 'on the third of January, with bank messages being read since December, Home asks', await callouts(page));
  ok(await calloutOf(page, ST) === ST + 'A payment that sent no message is not in your log. Bring in last month’s statement and Uruppika adds only what it does not already have.Bring in a statementNot this month', 'it says why, and offers the statement or not this month', await calloutOf(page, ST));
  await page.screenshot({ path: path.join(SHOTS, '137-statement.png') });
  await tap(page, ST, 'Bring in a statement'); await tick(100);
  ok((await calls(page)).indexOf('pickStatement') >= 0, 'the button opens the file picker for a statement', await calls(page));
  await tick(300); if (await page.isVisible('#sheet-body')) { await page.click('.sheet-head [data-close]'); await tick(200); }
  ok((await callouts(page)).indexOf(ST) >= 0, 'picking nothing leaves the question there');
  await tap(page, ST, 'Not this month'); await tick(200);
  ok((await callouts(page)).indexOf(ST) < 0 && (await core(page)).x.stmtFor === '2026-12', 'Not this month puts it away for December', (await core(page)).x.stmtFor);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok((await callouts(page)).indexOf(ST) < 0, 'and it stays away when the app is opened again');
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.stmtFor = '2026-12'; }), now: new Date('2027-02-02T10:00:00+05:30').getTime() }); ({ page, tick } = s);
  await smsOn(s);
  ok((await callouts(page)).indexOf(ST) >= 0, 'in February it asks again, for January', await callouts(page));
  await s.ctx.close();

  s = await open(browser, { data: USED(), now: new Date('2027-01-11T10:00:00+05:30').getTime() }); ({ page, tick } = s);
  await smsOn(s);
  ok((await callouts(page)).indexOf(ST) < 0, 'after the tenth of the month it no longer asks', await callouts(page));
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.gapFrom = Date.parse('2027-01-02T09:00:00+05:30'); }), now: JAN3 }); ({ page, tick } = s);
  await smsOn(s);
  ok((await callouts(page)).indexOf(ST) < 0, 'nor when messages were first read only this month: there was nothing to miss in December', await callouts(page));
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.cur = 'AED'; }), now: JAN3 }); ({ page, tick } = s);
  await smsOn(s);
  ok((await callouts(page)).indexOf(ST) < 0, 'nor in another currency, where bank messages are not read', await callouts(page));
  await s.ctx.close();

  // app alerts alone are enough: the phone reads payments from them
  s = await open(browser, { data: USED(d => { d.core.nf = { on: 1, asked: 1, chat: 0 }; }), now: JAN3 }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.nl = true; window.__persist(); window.TP.onResume(); }); await tick(400);
  ok((await callouts(page)).indexOf(ST) >= 0, 'a phone that reads app alerts and not SMS is asked too', await callouts(page));
  await s.ctx.close();

  // a statement that covers last month, once looked at, answers the question
  s = await open(browser, { data: USED(), now: JAN3 }); ({ page, tick } = s);
  await smsOn(s);
  await page.evaluate(() => { window.__nv.stmt = JSON.stringify({ kind: 'csv', text: 'Date,Narration,Debit,Credit,Balance\n28/12/2026,UPI-RAMU TEA STALL,45.00,,1200.00\n29/12/2026,UPI-MILMA BOOTH,30.00,,1170.00\n' }); });
  await tap(page, ST, 'Bring in a statement'); await tick(400);
  ok(await txt(page, '#sheet-title') === 'Bring in a statement', 'a statement for December opens to be looked through', await txt(page, '#sheet-title'));
  ok((await core(page)).x.stmtFor === '2026-12', 'and with that the question is answered', (await core(page)).x.stmtFor);
  await page.click('[data-sact=go]'); await tick(300);
  ok((await callouts(page)).indexOf(ST) < 0 && /from the statement/.test(await txt(page, '#toast')), 'what it had not seen is added, and Home stops asking', await txt(page, '#toast'));
  await s.ctx.close();

  console.log('F. once a month: a backup kept off the phone');
  const BK = 'Keep a backup off this phone';
  s = await open(browser, { data: withData(d => { d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  await page.fill('#q-amt', '10'); await page.fill('#q-note', 'tea'); await page.click('[data-act=log]'); await tick(200);
  ok((await callouts(page)).indexOf(BK) < 0 && Math.abs((await core(page)).x.bkAsk - NOW) < 60000, 'on a phone that has never been asked, the month starts counting today', (await core(page)).x.bkAsk);
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(BK) >= 0, 'thirty-one days on, with a dozen spends in the log, Home asks for a backup off the phone', await callouts(page));
  ok(await calloutOf(page, BK) === BK + 'Everything in Uruppika is stored only on this phone. Save a backup file to Google Drive or another place outside the phone, so a lost phone does not take it all.Back up to Google DriveNot now', 'it says why', await calloutOf(page, BK));
  await page.screenshot({ path: path.join(SHOTS, '137-backup.png') });
  await tap(page, BK, 'Not now'); await tick(200);
  ok((await callouts(page)).indexOf(BK) < 0 && Math.abs((await core(page)).x.bkAsk - NOW) < 60000, 'Not now puts it away for another month', (await core(page)).x.bkAsk);
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  await tap(page, BK, 'Back up to Google Drive'); await tick(300);
  const ex = await page.evaluate(() => window.__nv.shared);
  ok(ex && ex.name === 'uruppika-backup-2026-12-18.json' && /^\{"app":"till-payday"/.test(ex.text) && ex.pkg === 'com.google.android.apps.docs', 'the button hands the backup file to the Drive app (1.38)', ex && [ex.name, ex.pkg]);
  ok((await callouts(page)).indexOf(BK) < 0 && Math.abs((await core(page)).x.bkOut - NOW) < 60000 && /Finish in Drive/.test(await txt(page, '#toast')), 'once it is handed over the reminder goes, and the month starts again', [(await core(page)).x.bkOut, await callouts(page)]);
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  await settings(s, 'backup'); await page.click('[data-act=csv]'); await tick(300);
  if (await page.isVisible('#sheet-body [data-sact]')) { const b = await page.$('#sheet-body .btn'); if (b) { await b.click(); await tick(300); } }
  await page.click('a[data-tab=home]'); await tick(200);
  ok((await callouts(page)).indexOf(BK) >= 0 && !(await core(page)).x.bkOut, 'a spreadsheet of spends saved to a file is not a backup: the reminder stays', [(await core(page)).x.bkOut, await callouts(page)]);
  await settings(s, 'backup'); await page.click('[data-act=backup]'); await tick(300); await page.click('a[data-tab=home]'); await tick(200);
  ok((await callouts(page)).indexOf(BK) < 0 && (await core(page)).x.bkOut > 0, 'Save a backup file in Settings counts just the same', (await core(page)).x.bkOut);
  await s.ctx.close();

  s = await open(browser, { data: DONE(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(BK) < 0, 'a log with only three spends in it is not asked yet', await callouts(page));
  await s.ctx.close();

  // with the weekly backup on, the words say where those backups are
  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.bk = { on: true, dir: 'Documents/Uruppika', at: Date.now(), ok: true, msg: '' }; window.__persist(); window.TP.onResume(); }); await tick(400);
  await page.click('a[data-tab=spends]'); await tick(150); await page.click('a[data-tab=home]'); await tick(200);
  ok(/^Keep a backup off this phoneThe weekly backups sit in a folder on this phone\. Save a backup file to Google Drive/.test(await calloutOf(page, BK)), 'with the weekly backup on, it says those backups are on this phone too', await calloutOf(page, BK));
  await s.ctx.close();

  // one at a time: the statement first, and nothing while another question is waiting
  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = JAN3 - 40 * DAY; }), now: JAN3 }); ({ page, tick } = s);
  await smsOn(s);
  let c = await callouts(page);
  ok(c.indexOf(ST) >= 0 && c.indexOf(BK) < 0, 'when both are due, the statement is asked first', c);
  await tap(page, ST, 'Not this month'); await tick(200); c = await callouts(page);
  ok(c.indexOf(BK) >= 0 && c.indexOf(ST) < 0, 'and the backup after it', c);
  await s.ctx.close();
  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; d.core.nf = { on: 0, asked: 0 }; }) }); ({ page, tick } = s);
  c = await callouts(page);
  ok(c.indexOf('Catch payments that send no SMS') >= 0 && c.indexOf(BK) < 0, 'while Home is offering app alerts, the reminder waits its turn', c);
  await s.ctx.close();
  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; d.core.x.demo = 1; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf(BK) < 0, 'and made-up data is never asked to be backed up', await callouts(page));
  await s.ctx.close();

  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: USED(d => { d.core.lang = l; d.core.x.bkAsk = JAN3 - 40 * DAY; }), now: JAN3 }); ({ page, tick } = s);
    await smsOn(s);
    const one = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.evaluate(() => [...document.querySelectorAll('.callout .link')].pop().click()); await tick(250);
    const two = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    ok(one.length > 60 && two.length > 60 && one !== two && english(one + ' ' + two).length === 0, l + ': both reminders are in the language of the screens', english(one + ' ' + two));
    await s.ctx.close();
  }

  console.log('G. what is new: the three things of 1.37, now listed under the version after it');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.36'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('.wn-h', e => e.map(x => x.textContent))).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48|Also new in 1.47|Also new in 1.46|Also new in 1.45|Also new in 1.44|Also new in 1.43|Also new in 1.42|Also new in 1.41|Also new in 1.40|Also new in 1.39|Also new in 1.38|Also new in 1.37' && (await page.$$eval('#wn-37 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Opens faster|A statement check each month|A backup off the phone', 'someone coming from 1.36 is shown what 1.37 brought', await page.$$eval('#wn-37 li .row-title', e => e.map(x => x.textContent)));
  ok(await page.$('#wn-36') === null && await page.$('#wn-35') === null, 'and nothing older, for someone who has seen 1.36');
  await s.ctx.close();
  s = await open(browser, { data: withData(d => { d.core.ver = '1.34'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-36 .row-title', e => e.map(x => x.textContent))).join('|') === 'Scan to pay|Money that left with no message|Is everything connected?|Ask in Hindi and Tamil' && (await page.$$('#wn-37 li')).length === 3 && (await page.$$('#wn-35 li')).length >= 5,
    'someone coming from 1.34 also sees what 1.36 and 1.35 brought', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await page.screenshot({ path: path.join(SHOTS, '137-whatsnew.png') });
  ok(s.errs.length === 0, 'no script errors', s.errs);
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: withData(d => { d.core.ver = '1.36'; d.core.lang = l; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
    await page.click('[data-act=whatsnew]'); await tick(250);
    const body = await txt(page, '#wn-37') + ' ' + (await page.$$eval('.wn-h', e => e.map(x => x.textContent).join(' ')));
    ok(english(body).length === 0 && body.length > 60, l + ': that list is in the language of the screens', english(body));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED ' + (e.stack || e)); process.exit(1); });
