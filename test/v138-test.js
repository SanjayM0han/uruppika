// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.38: a backup handed to Google Drive or to another app, the statement one tap from the notice about money that left with no
// message, the Malayalam, Hindi and Tamil fonts as files of their own that are really used, and 28 more kinds of answer from Ask
// in Hindi and Tamil.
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
const DRIVE = 'com.google.android.apps.docs';

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage();
  const errs = [], fonts = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  page.on('requestfinished', r => { if (/\.woff2$/.test(r.url())) fonts.push(path.basename(r.url())); });
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, fonts, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const shared = page => page.evaluate(() => window.__nv.shared || null);
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
const DONE = f => withData(d => { d.core.ver = '1.38'; d.core.auto = Object.assign({}, d.core.auto, { on: 1, asked: 1 }); d.core.nf = { on: 0, asked: 1 }; d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW }); if (f) f(d); });
const USED = f => DONE(d => {
  for (let i = 0; i < 12; i++) d.months['2026-12'].items.push({ id: 'u' + i, d: '2026-12-1' + (i % 8), t: Date.parse('2026-12-1' + (i % 8) + 'T12:00:00+05:30') + i * 1000, a: 20 + i, c: 'food', n: 'Tea ' + i, m: 'upi', k: '' });
  if (f) f(d);
});
const settings = async (s, sec) => { await s.page.click('[data-nav=settings]'); await s.tick(200); if (sec) { await s.page.click('[data-act=setsec][data-sec=' + sec + ']'); await s.tick(200); } };
async function feed(s, msgs) {
  await s.page.evaluate(m => { window.__st.sms = true; window.__st.inbox = { normal: m, debug: [], bank: [] }; window.__persist(); }, msgs);
  await s.tick(5000); await s.page.evaluate(() => window.TP.onResume()); await s.tick(400);
  if (await s.page.isVisible('[data-sact=now]')) { await s.page.click('[data-sact=now]'); await s.tick(400); }
}
const sms = (k, ts, type, a, bal, extra) => Object.assign({ k, ts, from: 'VM-HDFCBK', type, a, ik: 'acct', id: '1234', who: '', bk: 'HDFC Bank', body: 'test ' + k }, bal == null ? {} : { bal }, extra || {});
const spends = page => page.evaluate(() => { const out = []; for (const k in window.__st.files) if (/^m-/.test(k)) JSON.parse(window.__st.files[k]).items.forEach(i => out.push(i)); return out; });
// One payment may be told by the bank's SMS, by the bank's app and by a payment app. The tellings are fed in at the minutes given, as on a phone that
// reads SMS and app alerts, and the app is brought to the front after each.
const S = (k, a, x) => t => sms(k, t, 'spend', a, null, x), B = (k, a, x) => t => Object.assign(sms(k, t, 'spend', a, null, x), { ap: 1, from: 'YONO SBI' });
const N = (k, a, who) => t => ({ ts: t, a, who, app: 'Google Pay', k, raw: who + ': You paid ₹' + a });
async function play(browser, steps) {
  const s = await open(browser, { data: DONE(d => { d.core.nf = { on: 1, asked: 1, chat: 1 }; }) });
  let now = NOW + 600; const all = { sms: [], bank: [], notifs: [] };
  const push = async () => {
    await s.page.evaluate(x => { window.__st.sms = true; window.__st.nl = true; window.__st.inbox = { normal: x.sms, debug: [], bank: x.bank }; window.__st.notifs = x.notifs; window.__persist(); }, all);
    await s.tick(5000); await s.page.evaluate(() => window.TP.onResume()); await s.tick(400); now += 5400;
    if (await s.page.isVisible('[data-sact=now]')) { await s.page.click('[data-sact=now]'); await s.tick(400); now += 400; }
  };
  await push();
  const base = now + 60000;
  for (const [min, add] of steps) {
    const at = base + min * 60000; if (at > now) { await s.tick(at - now); now = at; }
    for (const k of ['sms', 'bank', 'notifs']) (add[k] || []).forEach(f => all[k].push(f(at)));
    await push();
  }
  s.push = push;
  return s;
}
const of = async (page, a) => (await spends(page)).filter(i => i.a === a);
const asked = async page => (await callouts(page)).filter(x => /may be logged twice/.test(x));
const ask = async (page, tick, q) => { await page.fill('#c-in', q); await page.click('#sheet [data-sact=send]'); await tick(250); return page.evaluate(() => { const m = document.querySelectorAll('#thread .msg.coach'); return m[m.length - 1].textContent; }); };
// words in English letters, the names in the sample data aside
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Rent|Emergency Fund|Gold SIP|Scooter|Personal loan|Money sent home|Slate Credit|Canteen lunch|Bus Ticket|Tea \d+|Google Drive|Drive/g, ' ').match(/[A-Za-z]{3,}/g) || []);

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, a;

  console.log('A. a backup handed to Google Drive, or to another app');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await settings(s, 'backup');
  ok(/^Back up to Google DriveHands a backup file to the Drive app, which uploads it\. Uruppika itself still cannot go online\. To get it back, tap Restore from a backup and pick the file from Drive\.$/.test(await txt(page, '#bk-drive'))
    && await txt(page, '#bk-share') === 'Send a backup to another appTo your own email, or to any app that takes a file.', 'Backup and export has the two new ways out, and says the app itself stays offline', await txt(page, '#bk-drive'));
  await page.screenshot({ path: path.join(SHOTS, '138-backup.png'), fullPage: false });
  await page.click('#bk-drive'); await tick(200);
  let sh = await shared(page);
  ok(sh && sh.name === 'uruppika-backup-2026-12-18.json' && sh.mime === 'application/json' && sh.pkg === DRIVE && /^\{"app":"till-payday","v":1/.test(sh.text), 'Back up to Google Drive hands today’s backup file to the Drive app', sh && [sh.name, sh.mime, sh.pkg]);
  ok(/^Finish in Drive: choose the account and folder, then save\.$/.test(await toastOf(page)) && Math.abs((await core(page)).x.bkOut - NOW) < 60000, 'it says to finish in Drive, and the monthly reminder counts from now', [await toastOf(page), (await core(page)).x.bkOut]);
  ok(JSON.parse(sh.text).core.salary === 42000 && Object.keys(JSON.parse(sh.text).months).length >= 1, 'the file is the whole backup, the same as Save a backup file writes');
  await tick(4000); await page.click('#bk-share'); await tick(200);
  sh = await shared(page);
  ok(sh && sh.pkg === '' && sh.name === 'uruppika-backup-2026-12-18.json' && /^Choose the app to send the backup with\.$/.test(await toastOf(page)), 'Send a backup to another app opens Android’s own list of apps', sh && sh.pkg);
  await page.evaluate(() => { window.__st.bkpw = 'kappa'; window.__persist(); });
  await tick(4000); await page.click('#bk-drive'); await tick(200);
  ok(/^URUPPIKA-LOCKED-1:/.test((await shared(page)).text), 'with a backup password set, the file that goes to Drive is locked', (await shared(page)).text.slice(0, 24));
  ok(!(await calls(page)).some(c => /^exportFile/.test(c)) && s.errs.length === 0, 'nothing else is written, and there are no script errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DONE(), mock: { shareFile: false } }); ({ page, tick } = s);
  await settings(s, 'backup'); await page.click('#bk-drive'); await tick(200);
  ok(/^Couldn’t hand the backup to another app\.$/.test(await toastOf(page)) && !(await core(page)).x.bkOut, 'if the file cannot be handed over, it says so and the reminder is not put off', [await toastOf(page), (await core(page)).x.bkOut]);
  await s.ctx.close();

  s = await open(browser, { data: USED(d => { d.core.x.bkAsk = NOW - 31 * DAY; }) }); ({ page, tick } = s);
  ok(await page.$$eval('.callout', e => e.filter(c => /Keep a backup off this phone/.test(c.textContent)).map(c => [...c.querySelectorAll('button')].map(b => b.textContent).join('|'))[0]) === 'Back up to Google Drive|Not now', 'the monthly reminder offers Drive first', await callouts(page));
  await s.ctx.close();

  console.log('B. money that left with no message: the statement is one tap away');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await feed(s, []);
  const t0 = NOW + 60000, t1 = t0 + 10 * 60000;
  await tick(60000); await feed(s, [sms('g1', t0, 'spend', 40, 9360, { who: 'Sree Tea' })]);
  await tick(10 * 60000); await feed(s, [sms('g1', t0, 'spend', 40, 9360, { who: 'Sree Tea' }), sms('g2', t1, 'spend', 120, 9060, { who: 'Anna Stores' })]);
  await tick(16 * 60000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok((await page.$$eval('.callout[data-al=algap] button', e => e.map(b => b.textContent))).join('|') === 'Log it|Not a spend|Check the statement', 'the notice now has three ways on: log it, not a spend, or check the statement', await page.$$eval('.callout[data-al=algap] button', e => e.map(b => b.textContent)));
  ok(await page.evaluate(() => { const c = document.querySelector('.callout[data-al=algap]'); return c.scrollWidth <= c.clientWidth + 1; }), 'and they fit the card');
  await page.screenshot({ path: path.join(SHOTS, '138-gap.png') });
  await page.evaluate(() => [...document.querySelectorAll('.callout[data-al=algap] button')].pop().click()); await tick(100);
  ok((await calls(page)).indexOf('pickStatement') >= 0, 'Check the statement opens the file picker', (await calls(page)).slice(-3));
  await tick(300); if (await page.isVisible('#sheet-body')) { await page.click('.sheet-head [data-close]'); await tick(200); }
  ok((await callouts(page)).some(x => /with no message/.test(x)), 'and the notice stays until the money is logged or set aside', await callouts(page));
  await s.ctx.close();

  console.log('C. the fonts for Malayalam, Hindi and Tamil: files of their own, fetched only when used, and really used');
  const html = fs.readFileSync(path.join(ROOT, 'assets', 'index.html'), 'utf8');
  ok(Buffer.byteLength(html) < 1400000 && ['ml', 'hi', 'ta'].every(c => html.indexOf('src:url(font-' + c + '.woff2)') > 0 && fs.statSync(path.join(ROOT, 'assets', 'font-' + c + '.woff2')).size > 40000), 'the page is under 1.4 MB, with the three fonts beside it', Buffer.byteLength(html));
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.waitForTimeout(300);
  ok(s.fonts.length === 0 && (await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').length)) === 2, 'a phone kept in English fetches none of them', s.fonts);
  ok((await page.evaluate(() => [...document.fonts].map(f => f.stretch).join())) === '75% 125%,75% 125%,75% 125%,75% 125%,75% 125%', 'every face states the same width range, so a browser keeps them in one family', await page.evaluate(() => [...document.fonts].map(f => f.stretch).join()));
  await s.ctx.close();
  for (const [l, word] of [['ml', 'മലയാളം ഇന്ന് ബാക്കി'], ['hi', 'हिन्दी आज बाकी'], ['ta', 'தமிழ் இன்று மீதம்']]) {
    s = await open(browser, { data: DONE(d => { d.core.lang = l; }) }); ({ page, tick } = s);
    await page.waitForFunction(() => [...document.fonts].filter(f => f.status === 'loaded').length >= 3, null, { timeout: 5000 }).catch(() => {});
    const w = await page.evaluate(t => { const m = fam => { const e = document.createElement('span'); e.style.cssText = 'font:20px ' + fam + ';position:absolute;white-space:nowrap'; e.textContent = t; document.body.appendChild(e); const x = e.getBoundingClientRect().width; e.remove(); return x; }; return [m('"Anek Latin"'), m('sans-serif')]; }, word);
    ok(s.fonts.join() === 'font-' + l + '.woff2' && Math.abs(w[0] - w[1]) > 1, l + ': only its own font is fetched, and the words are drawn in it', [s.fonts, w]);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1) && s.errs.length === 0, l + ': Home still fits the screen in that font', s.errs);
    if (l === 'ml') await page.screenshot({ path: path.join(SHOTS, '138-home-ml.png') });
    await s.ctx.close();
  }

  console.log('D. Ask: more answers in Hindi and Tamil');
  const QA = {
    hi: [['biggest spends this month', /^इस महीने के 3 सबसे बड़े खर्च:\n₹140 Canteen lunch, 1 दिसं, मंगल\n/], ['last 5 spends', /^आपके पिछले 5 खर्च:\n17 दिसं, गुरु: ₹\d+ Tea \d+, UPI\n/], ['average this month', /^इस महीने रोज़ लगभग ₹\d+: 18 दिन में ₹[\d,]+, 15 खर्च में। आपकी रोज़ की सीमा ₹250 है।$/],
      ['how many spends this month', /^इस महीने 15 खर्च, कुल ₹[\d,]+।$/], ['how many food spends this month', /^इस महीने खाना पर 13 खर्च, कुल ₹[\d,]+।$/], ['monthly limits', /^खाना: ₹3,500 में से ₹[\d,]+, ₹[\d,]+ बाकी।\n/],
      ['what is the date today', /^आज 18 दिसं 2026 है। इस महीने में 13 दिन बाकी हैं, और सैलरी का दिन 20 दिन बाद है।$/], ['net this month', /^इस महीने ₹0 आए। रोज़ के खर्च में ₹[\d,]+ गए। यानी आमदनी से ₹[\d,]+ ज़्यादा खर्च हुआ।$/],
      ['how much do i owe', /^आप पर लगभग ₹2,07,140 बकाया है।\nSlate Credit: ₹140\nScooter EMI: ₹27,000 बाकी\nPersonal loan: ₹1,80,000 बाकी$/], ['card dues', /^Slate Credit: ₹140 का अभी बिल नहीं बना।\nकुल: ₹140। /], ['Rent', /^Rent, महीने में ₹6,000: /],
      ['did i pay rent?', /^अभी नहीं। Rent, महीने में ₹6,000: /], ['Emergency Fund', /^Emergency Fund: ₹1,20,000 में से ₹31,200 बचाए \(26%\)। ₹88,800 और चाहिए, महीने के ₹8,000 के हिसाब से लगभग 12 महीने और।\nइस महीने: /],
      ['cash in hand', /^हाथ में नकद अभी दर्ज नहीं है। /], ['my balance', /^अभी कोई खाता बैलेंस नहीं है। /], ['subscriptions', /^अभी कोई सब्सक्रिप्शन नहीं है। /], ['who owes me', /^अभी किसी पर आपका कुछ बाकी नहीं है। /], ['atm withdrawals this month', /^इस महीने: कोई नकद निकासी नहीं।$/],
      ['refunds this month', /^इस महीने: कोई रिफ़ंड नहीं।$/], ['what is waiting', /^कुछ बाकी नहीं है। /], ['how much is spare', /^सैलरी के दिन से पहले तारीख़ वाला कुछ देना नहीं है। /], ['credit utilisation', /^किसी कार्ड की क्रेडिट सीमा दर्ज नहीं है/], ['days over limit this month', /^इस महीने: \d+ दिन सीमा से ऊपर और \d+ सीमा के अंदर/]],
    ta: [['biggest spends this month', /^இந்த மாதம் மிகப் பெரிய 3 செலவுகள்:\n₹140 Canteen lunch, 1 டிச, செவ்வாய்\n/], ['last 5 spends', /^உங்கள் கடைசி 5 செலவுகள்:\n17 டிச, வியாழன்: ₹\d+ Tea \d+, UPI\n/], ['average this month', /^இந்த மாதம் நாளுக்குச் சுமார் ₹\d+: 18 நாட்கள், ₹[\d,]+, 15 செலவுகள்\. உங்கள் தினசரி வரம்பு ₹250\.$/],
      ['how many spends this month', /^இந்த மாதம் 15 செலவுகள், மொத்தம் ₹[\d,]+\.$/], ['monthly limits', /^உணவு: ₹3,500-இல் ₹[\d,]+, ₹[\d,]+ மீதம்\.\n/], ['what is the date today', /^இன்று 18 டிச 2026\. இந்த மாதத்தில் இன்னும் 13 நாட்கள் மீதம்; சம்பள நாளுக்கு இன்னும் 20 நாட்கள்\.$/],
      ['net this month', /^இந்த மாதம் ₹0 வந்தது\. தினசரிச் செலவுகளுக்கு ₹[\d,]+ சென்றது\. வரவை விட ₹[\d,]+ அதிகம் செலவானது\.$/], ['how much do i owe', /^நீங்கள் செலுத்த வேண்டியது சுமார் ₹2,07,140\.\nSlate Credit: ₹140\nScooter EMI: ₹27,000 மீதம்\nPersonal loan: ₹1,80,000 மீதம்$/],
      ['card dues', /^Slate Credit: ₹140 இன்னும் பில் ஆகவில்லை\.\nமொத்தம்: ₹140\. /], ['Rent', /^Rent, மாதம் ₹6,000: /], ['Emergency Fund', /^Emergency Fund: ₹1,20,000-இல் ₹31,200 சேமிக்கப்பட்டது \(26%\)\. இன்னும் ₹88,800 தேவை; மாதம் ₹8,000 என்றால் சுமார் 12 மாதங்கள்\.\nஇந்த மாதம்: /],
      ['cash in hand', /^கையிருப்புப் பணம் இன்னும் அமைக்கப்படவில்லை\. /], ['subscriptions', /^சந்தாக்கள் இன்னும் இல்லை\. /], ['atm withdrawals this month', /^இந்த மாதம்: பணம் எடுக்கப்படவில்லை\.$/], ['what is waiting', /^காத்திருப்பது எதுவும் இல்லை\. /], ['days over limit this month', /^இந்த மாதம்: \d+ நாட்கள் வரம்பைத் தாண்டியது, \d+ வரம்புக்குள்/]]
  };
  for (const l of ['hi', 'ta']) {
    s = await open(browser, { data: USED(d => { d.core.lang = l; }) }); ({ page, tick } = s);
    await page.click('[data-nav=ask]'); await tick(300);
    const bad = [], left = [];
    for (const [q, re] of QA[l]) { a = await ask(page, tick, q); if (!re.test(a)) bad.push(q + ' => ' + a.slice(0, 90)); if (latin(a).length) left.push(q + ': ' + latin(a).slice(0, 3).join(' ')); }
    ok(bad.length === 0, l + ': ' + QA[l].length + ' more kinds of question are answered in the language', bad);
    ok(left.length === 0, l + ': with nothing left in English but the names in the log', left);
    ok(s.errs.length === 0, l + ': no script errors', s.errs);
    await s.ctx.close();
  }
  s = await open(browser, { data: USED() }); ({ page, tick } = s);
  await page.click('[data-nav=ask]'); await tick(300);
  a = await ask(page, tick, 'biggest spends this month');
  ok(/^The 3 biggest spends this month:\n₹140 Canteen lunch, Tue 1 Dec\n/.test(a) && /^About ₹\d+ a day this month/.test(await ask(page, tick, 'average this month')), 'in English the answers are what they were', a.slice(0, 60));
  a = await ask(page, tick, 'ഈ മാസം ഏറ്റവും വലിയ ചെലവ്');
  ok(/[\u0D00-\u0D7F]/.test(a), 'and a question in Malayalam is still answered in Malayalam', a.slice(0, 60));
  await s.ctx.close();

  console.log('F. one payment told twice is counted once');
  s = await play(browser, [[0, { sms: [S('f1s', 523, { who: 'Ramu Stores' })] }], [25, { bank: [B('f1b', 523, { who: 'RAMU STORES' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 1 && (await asked(page)).length === 0, 'the bank’s app tells of it 25 minutes after the SMS, same account and same payee: one entry', (await of(page, 523)).map(i => i.n));
  await s.ctx.close();

  s = await play(browser, [[0, { sms: [S('f2s', 523, { who: 'Ramu Stores', bal: 9000 })] }], [40, { bank: [B('f2b', 523, { bal: 9000 })] }]]); page = s.page;
  ok((await of(page, 523)).length === 1 && (await asked(page)).length === 0, 'no payee in the second, 40 minutes later, but the same balance afterwards: one entry', (await of(page, 523)).length);
  await s.ctx.close();

  s = await play(browser, [[0, { sms: [S('f3s', 523, { who: 'Ramu Stores' })] }], [3, { bank: [B('f3b', 523, { id: '561234' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 1, 'the SMS names the account by four digits and the app by six: still one entry', (await of(page, 523)).length);
  await s.ctx.close();

  s = await play(browser, [[0, { sms: [t => sms('f4s', t, 'credit', 812, null, { who: 'Bazaar Stores' })] }], [2, { bank: [t => Object.assign(sms('f4b', t, 'refund', 812, null, { who: 'Bazaar Stores' }), { ap: 1, from: 'YONO SBI' })] }]]); page = s.page;
  const tw = (await core(page)).twins.filter(x => x.a === 812);
  ok(tw.length === 1 && tw[0].by.length === 2, 'money back told as a credit by the SMS and as a refund by the app is one thing', tw);
  await s.ctx.close();

  s = await play(browser, [[0, { notifs: [N('f5n', 523, 'Ramu Stores')] }], [30, { sms: [S('f5s', 523, { who: 'RAMU STORES' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 1 && (await asked(page)).length === 0, 'a payment app’s alert, and the bank’s SMS half an hour later naming the same shop: one entry', (await of(page, 523)).length);
  await s.ctx.close();
  s = await play(browser, [[0, { sms: [S('f6s', 523, { who: 'RAMU STORES' })] }], [30, { notifs: [N('f6n', 523, 'Ramu Stores')] }]]); page = s.page;
  ok((await of(page, 523)).length === 1, 'and the other way round', (await of(page, 523)).length);
  await s.ctx.close();

  // when it cannot be sure, it keeps both and asks
  s = await play(browser, [[0, { sms: [S('f7s', 523, { who: 'Ramu Stores' })] }], [25, { bank: [B('f7b', 523)] }]]); page = s.page; tick = s.tick;
  ok((await of(page, 523)).length === 2 && (await asked(page)).join() === '₹523 to Ramu Stores may be logged twice', '25 minutes apart with nothing but the amount and the account in common: both are kept, and Home asks', await asked(page));
  ok(/^₹523 to Ramu Stores may be logged twiceThe same amount was read twice within three hours, from two places\. If that was one payment, keep one\.Keep oneThey are two$/.test(await txt(page, '.callout[data-al=dupone]')), 'it says why it asks, and offers to keep one or both', await txt(page, '.callout[data-al=dupone]'));
  await page.screenshot({ path: path.join(SHOTS, '138-twice.png') });
  await page.click('[data-act=dupone]'); await tick(250);
  ok((await of(page, 523)).length === 1 && (await of(page, 523))[0].w === 'Ramu Stores' && (await asked(page)).length === 0 && /^Kept one of the two\.$/.test(await toastOf(page)), 'Keep one leaves the earlier entry, with the payee', (await of(page, 523)).map(i => i.w));
  await s.push();
  ok((await of(page, 523)).length === 1 && (await asked(page)).length === 0, 'and reading the messages again does not bring the other back', (await of(page, 523)).length);
  await s.ctx.close();

  s = await play(browser, [[0, { sms: [S('f8s', 523, { who: 'Ramu Stores' })] }], [25, { bank: [B('f8b', 523)] }]]); page = s.page; tick = s.tick;
  await page.click('[data-act=dupone]'); await tick(250);
  await page.click('#toast button'); await tick(250);
  ok((await of(page, 523)).length === 2 && (await asked(page)).length === 1, 'Undo puts the second entry back, and the question with it', [(await of(page, 523)).length, await asked(page)]);
  await page.evaluate(() => [...document.querySelectorAll('.callout[data-al=dupone] button')].pop().click()); await tick(250);
  await s.push();
  ok((await of(page, 523)).length === 2 && (await asked(page)).length === 0, 'They are two keeps both and does not ask again', [(await of(page, 523)).length, await asked(page)]);
  await s.ctx.close();

  s = await play(browser, [[0, { notifs: [N('f9n', 523, 'Ramu Stores')] }], [45, { sms: [S('f9s', 523, { who: 'VPA 9876543210@upi' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 2 && (await asked(page)).length === 1, 'a payment app’s alert and an SMS 45 minutes later under another name: asked too', await asked(page));
  await s.ctx.close();

  // and what really is two payments stays two, with no question
  s = await play(browser, [[0, { sms: [S('g1s', 523, { who: 'Ramu Stores' })] }], [60, { sms: [S('g2s', 523, { who: 'Ramu Stores' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 2 && (await asked(page)).length === 0, 'two SMS an hour apart for the same amount at the same shop are two payments', await asked(page));
  await s.ctx.close();
  s = await play(browser, [[0, { sms: [S('h1s', 523, { who: 'Ramu Stores' })] }], [2, { bank: [B('h1b', 523, { who: 'Ramu Stores' })] }], [40, { sms: [S('h2s', 523, { who: 'Ramu Stores' })] }], [42, { bank: [B('h2b', 523, { who: 'Ramu Stores' })] }]]); page = s.page;
  ok((await of(page, 523)).length === 2 && (await asked(page)).length === 0 && s.errs.length === 0, 'two payments, each told by both the SMS and the app, are two entries', [(await of(page, 523)).length, await asked(page), s.errs]);
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await play(browser, [[0, { sms: [S('l1s', 523, { who: 'Ramu Stores' })] }], [25, { bank: [B('l1b', 523)] }]]); page = s.page; tick = s.tick;
    await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=gen]'); await tick(200); await page.click('.langsw [data-l=' + l + ']'); await tick(300);
    await page.click('a[data-tab=home]'); await tick(300);
    const c = await txt(page, '.callout[data-al=dupone]');
    ok(c.length > 40 && latin(c.replace(/Ramu Stores/g, '')).length === 0, l + ': the question is in the language of the screens', latin(c));
    await s.ctx.close();
  }

  console.log('E. what is new');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.37'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  ok((await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '))).indexOf('A backup can now go straight to Google Drive, and Ask answers more questions in Hindi and Tamil.') >= 0, 'someone coming from 1.37 is told what 1.38 brings', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.38' && (await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent))).join('|') === 'Back up to Google Drive|More answers in Hindi and Tamil|Its own letters for each language|The statement, from the notice|One payment, counted once' && await page.$('#wn-37') === null,
    'What’s new lists the five things, and nothing older', await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent)));
  await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, '138-whatsnew.png') });
  await s.ctx.close();
  for (const l of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: withData(d => { d.core.ver = '1.37'; d.core.lang = l; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(250);
    const body = await txt(page, '#sheet-title') + ' ' + await txt(page, '#wn-list');
    await page.click('#sheet [data-sact=ok]'); await tick(200); await settings(s, 'backup');
    const bk = await txt(page, '#bk-drive') + ' ' + await txt(page, '#bk-share');
    ok(latin(body).length === 0 && latin(note).length === 0 && latin(bk).length === 0 && bk.length > 80, l + ': the note, the list and the two backup buttons are in the language of the screens', latin(body + ' ' + note + ' ' + bk));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED ' + (e.stack || e)); process.exit(1); });
