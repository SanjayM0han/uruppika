// 1.29: Hindi and Tamil. They share Malayalam's list of strings and patterns, so what is checked is that each language shows wherever Malayalam does, reads right where the page builds a line itself, fits, and comes off again.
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
const TABS = ['home', 'log', 'month', 'bills', 'money', 'cards', 'salary', 'savings', 'limits', 'tools', 'settings'];
// Sets the language, then goes through every screen, every tool and the main forms, noting what is left in English and whether anything runs off the side.
async function walk(s, lang) {
  const { page, tick } = s, left = {}, wide = [];
  const note = async (name, sel) => { left[name] = await leftIn(page, sel); if (await overflow(page) > 0) wide.push(name); };
  await nav(page, 'settings'); await tick(150);
  await page.click('[data-act=lang][data-l=' + lang + ']'); await tick(400);
  for (const tab of TABS) { await nav(page, tab); await tick(250); await note(tab, '#view'); }
  await nav(page, 'tools'); await tick(200);
  const acts = await page.$$eval('#view li > button.row[data-act]', b => b.map(x => x.dataset.act).filter((v, i, a) => a.indexOf(v) === i));
  for (const act of acts) {
    await nav(page, 'tools'); await tick(80);
    const b = await page.$('#view li > button.row[data-act=' + act + ']'); if (!b) continue;
    await b.click(); await tick(300);
    await note('tool ' + act, await page.isVisible('#sheet') ? '#sheet' : '#view');
  }
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(300); await note('the spend form', '#sheet');
  await nav(page, 'settings'); await tick(150); await page.click('#set-about'); await tick(300); await note('about', '#sheet');
  await nav(page, 'home'); await tick(150); await page.click('[data-nav=ask]'); await tick(300); await note('ask', '#sheet .chips');
  await page.click('.sheet-head [data-close]'); await tick(100);
  return { left, wide, tools: acts.length };
}
const LANGS = [
  { c: 'hi', home: 'होम', spends: 'खर्च', bills: 'बिल', settings: 'सेटिंग्स', day: /2 दिसं/, script: /[ऀ-ॿ]/, hint: /‘पूछें’ आम सवालों के जवाब इसी भाषा में देता है/, wn: /हिंदी और तमिल/, also: /1\.28 में यह भी नया/, news: /ऐप का और हिस्सा अब मलयालम, हिंदी और तमिल में है/, read: / पढ़ा गया।$/, many: /^2 खर्च पढ़े गए: chai ₹20, samosa ₹15।$/, yest: /कल/, remind: 'share:com.whatsapp:नमस्ते Rahul, 2 दिसं, बुध को Dinner के लिए मैंने ₹200 चुकाए थे, बस याद दिलाना था। धन्यवाद!' },
  { c: 'ta', home: 'முகப்பு', spends: 'செலவுகள்', bills: 'பில்கள்', settings: 'அமைப்புகள்', day: /2 டிச/, script: /[஀-௿]/, hint: /‘கேளுங்கள்’ பொதுவான கேள்விகளுக்கு இந்த மொழியில் பதில் சொல்லும்/, wn: /இந்தியும் தமிழும்/, also: /1\.28-இல் புதியவையும்/, news: /செயலியின் மேலும் பல பகுதிகள் இப்போது மலையாளம், இந்தி, தமிழில் உள்ளன/, read: / என்று படிக்கப்பட்டது\.$/, many: /^2 செலவுகளாகப் படிக்கப்பட்டது: chai ₹20, samosa ₹15\.$/, yest: /நேற்று/, remind: 'share:com.whatsapp:வணக்கம் Rahul, 2 டிச, புதன் அன்று Dinner-க்காக நான் செலுத்திய ₹200 பற்றி ஒரு நினைவூட்டல். நன்றி!' }];
const words = a => a.map(x => x.replace(/[^A-Za-z' ]/g, '').trim()).sort().join(' | ');

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;

  console.log('A. the language list, and what the page carries');
  const faces = await page.evaluate(() => { const out = []; for (const sh of document.styleSheets) for (const r of sh.cssRules) if (r.type === 5) out.push(r.style.getPropertyValue('unicode-range')); return out; });
  ok(faces.some(r => /U\+0?900-97F/i.test(r)) && faces.some(r => /U\+0?B80-BFF/i.test(r)) && faces.some(r => /U\+0?D00-D7F/i.test(r)), 'the page carries a font for each script', faces);
  await nav(page, 'settings'); await tick(150);
  ok(await page.$$eval('.langsw button', b => b.map(x => x.dataset.l + ':' + x.textContent).join()) === 'en:English,ml:മലയാളം,hi:हिन्दी,ta:தமிழ்' && /Language · ഭാഷ · भाषा · மொழி/.test(await txt(page, '#view')), 'Settings offers English, Malayalam, Hindi and Tamil', await page.$$eval('.langsw button', b => b.map(x => x.dataset.l + ':' + x.textContent).join()));
  const enHint = await txt(page, '#lang-hint');
  ok(enHint.length > 20 && !/Ask answers in English for now/.test(enHint), 'in English the note under it is the usual one', enHint);
  await s.ctx.close();

  console.log('B. every screen, tool and form, against Malayalam');
  const seen = {};
  for (const c of ['ml', 'hi', 'ta']) {
    s = await open(browser, {}); seen[c] = await walk(s, c);
    ok(!s.errs.length, c + ': no page errors on the way through', s.errs);
    await s.ctx.close();
  }
  const names = Object.keys(seen.ml.left);
  console.log('     ' + names.length + ' places looked at, ' + seen.ml.tools + ' of them tools; Malayalam leaves ' + names.reduce((a, n) => a + seen.ml.left[n].length, 0) + ' pieces in English');
  names.forEach(n => { if (seen.ml.left[n].length) console.log('     ml ' + n + ': ' + seen.ml.left[n].slice(0, 6).join(' | ').slice(0, 300)); });
  ok(seen.ml.tools >= 30, 'every tool was opened', seen.ml.tools);
  for (const L of LANGS) {
    const more = names.filter(n => words(seen[L.c].left[n] || ['(not reached)']) !== words(seen.ml.left[n])).map(n => n + ': ' + words(seen[L.c].left[n] || []).slice(0, 200) + '  /ml: ' + words(seen.ml.left[n]).slice(0, 120));
    ok(Object.keys(seen[L.c].left).length === names.length && !more.length, L.c + ': nothing is in English that Malayalam has wording for', more.slice(0, 15));
    ok(!seen[L.c].wide.length, L.c + ': nothing runs off the side', seen[L.c].wide);
  }

  for (const L of LANGS) {
    console.log('C. ' + L.c + ': what the page writes itself');
    const old = JSON.parse(SAMPLE); delete old.core.ver; old.core.lang = L.c;
    s = await open(browser, { data: JSON.stringify(old) }); page = s.page; tick = s.tick;
    ok(await page.evaluate(() => document.documentElement.lang) === L.c && (await page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()))).indexOf(L.home) > -1, 'it opens in the language it was left in', await page.$$eval('.tabs a', a => a.map(x => x.textContent.trim())));
    ok(L.news.test(await txt(page, '.need')), 'Home says what is new, in the language', (await txt(page, '.need')).slice(0, 200));
    await page.click('[data-act=whatsnew]'); await tick(300);
    ok(L.wn.test(await txt(page, '#wn-29')) && L.also.test(await txt(page, '#sheet-body')) && (await page.$$('#wn-list li')).length === 4 && (await page.$$('#wn-42 li')).length === 5 && (await page.$$('#wn-40 li')).length === 7 && (await page.$$('#wn-37 li')).length === 3 && (await page.$$('#wn-36 li')).length === 4 && (await page.$$('#wn-35 li')).length === 6 && (await page.$$('#wn-34 li')).length === 2 && (await page.$$('#wn-33 li')).length === 1 && (await page.$$('#wn-31 li')).length === 3 && (await page.$$('#wn-30 li')).length === 3 && (await page.$$('#wn-28 li')).length === 1 && !(await leftIn(page, '#sheet')).length, 'and the list of what is new is in it too', await leftIn(page, '#sheet'));
    await still(page); await page.screenshot({ path: path.join(SHOTS, '129-whatsnew-' + L.c + '.png') });
    await page.click('#sheet [data-sact=ok]'); await tick(200);
    ok((await core(page)).ver === '1.43', 'seeing it is remembered');
    const tabs = await page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()));
    ok(tabs.indexOf(L.spends) > -1 && tabs.indexOf(L.bills) > -1, 'the bar at the bottom', tabs);
    await page.fill('#q-note', 'chai 20 cash'); await tick(80);
    ok(L.read.test(await txt(page, '#q-smart')) && /₹20 · chai/.test(await txt(page, '#q-smart')) && L.script.test(await txt(page, '#q-smart')), 'a typed spend is read back in the language', await txt(page, '#q-smart'));
    await page.fill('#q-note', 'chai 20 upi and samosa 15'); await tick(80);
    ok(L.many.test(await txt(page, '#q-smart')), 'and so are two at once', await txt(page, '#q-smart'));
    await page.fill('#q-note', 'chai 20 cash yesterday'); await tick(80);
    ok(L.yest.test(await txt(page, '#q-smart')), 'yesterday is said in the language', await txt(page, '#q-smart'));
    await page.fill('#q-note', 'chai 45 cash'); await page.press('#q-note', 'Enter'); await tick(300);
    ok(/45/.test(await toastOf(page)) && L.script.test(await toastOf(page)) && (await dayItems(page, TODAY)).some(i => i.a === 45 && i.m === 'cash'), 'logging it is confirmed in the language', await toastOf(page));
    ok(L.script.test(await page.$eval('#q-again', e => getComputedStyle(e, '::before').content)), 'the label beside the log-again chips is in the language', await page.$eval('#q-again', e => getComputedStyle(e, '::before').content));
    await still(page); await page.screenshot({ path: path.join(SHOTS, '129-home-' + L.c + '.png') });
    await nav(page, 'log'); await tick(200);
    ok(L.day.test(await txt(page, '#view')), 'a date reads the way the language writes it', (await txt(page, '#view')).slice(0, 200));
    await nav(page, 'settings'); await tick(200);
    ok(await txt(page, '#bar-title') === L.settings && L.hint.test(await txt(page, '#lang-hint')) && await page.getAttribute('.langsw [data-l=' + L.c + ']', 'aria-pressed') === 'true', 'Settings says which questions Ask answers in the language', await txt(page, '#lang-hint'));
    ok(new RegExp('(^|\\n)lang=' + L.c + '(\\n|$)').test(await page.evaluate(() => window.__st.status)), 'the notifications and the widget are told the language');
    // a reminder to a friend is written in the language
    await nav(page, 'home'); await tick(100);
    await page.fill('#q-amt', '400'); await page.fill('#q-note', 'Dinner'); await page.click('#q-go'); await tick(150);
    await page.locator('[data-act=edit]', { hasText: 'Dinner' }).first().click(); await tick(150);
    await page.click('[data-sact=lend]'); await tick(50);
    await page.fill('#e-la', '200'); await page.fill('#e-lw', 'Rahul K S'); await page.click('#sheet [data-sact=save]'); await tick(150);
    await page.click('[data-act=owed] >> nth=0'); await tick(150);
    await page.click('#sheet [data-sact=open] >> nth=0'); await tick(150);
    await page.click('#sheet [data-sact=remind]'); await tick(100);
    const sent = (await page.evaluate(() => window.__nv.calls)).filter(x => x.indexOf('share:') === 0).pop();
    ok(sent === L.remind, 'a reminder to a friend is written in the language', sent);
    if (await page.isVisible('#sheet')) { await page.click('.sheet-head [data-close]'); await tick(100); }
    // Ask: the suggestions are in the language, and tapping one still gets an answer
    await page.click('[data-nav=ask]'); await tick(300);
    const before = (await page.$$('#thread .msg')).length;
    ok(L.script.test(await txt(page, '#sheet .chips')), 'Ask offers its questions in the language', (await txt(page, '#sheet .chips')).slice(0, 120));
    await page.click('#sheet .chips [data-q="What’s due?"]'); await tick(500);
    ok((await page.$$('#thread .msg')).length >= before + 2 && (await txt(page, '#thread .msg >> nth=-1')).length > 10, 'and tapping one gets an answer', (await txt(page, '#thread')).slice(-200));
    await still(page); await page.screenshot({ path: path.join(SHOTS, '129-ask-' + L.c + '.png') });
    ok(!s.errs.length, 'no page errors', s.errs);
    await s.ctx.close();
  }

  console.log('D. a narrow phone, dark');
  for (const L of LANGS) {
    const pre = JSON.parse(SAMPLE); pre.core.lang = L.c;
    s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
    const wide = [];
    for (const tab of TABS) { await nav(page, tab); await tick(200); if (await overflow(page) > 0) wide.push(tab + ' ' + await overflow(page)); }
    ok(!wide.length, L.c + ': every screen fits', wide);
    await nav(page, 'settings'); await tick(150);
    const box = await page.$$eval('.langsw button', b => b.map(x => x.scrollWidth - x.clientWidth));
    ok(box.length === 4 && box.every(v => v <= 0), L.c + ': the four language buttons fit', box);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '129-settings-' + L.c + '-320.png') });
    await nav(page, 'tools'); await tick(200); await still(page); await page.screenshot({ path: path.join(SHOTS, '129-tools-' + L.c + '-320.png') });
    ok(!s.errs.length, L.c + ': no page errors', s.errs);
    await s.ctx.close();
  }

  console.log('E. from one language to another, and back to English');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  const only = async (re, skip) => { let t = await txt(page, '#view'); skip.forEach(w => { t = t.split(w).join(''); }); return t.match(re); };
  await nav(page, 'settings'); await tick(150);
  await page.click('[data-act=lang][data-l=ta]'); await tick(400);
  await page.click('[data-act=lang][data-l=ml]'); await tick(400);
  ok(await txt(page, '#bar-title') === 'സെറ്റിംഗ്സ്' && !(await only(/[஀-௿]+/g, ['தமிழ்', 'மொழி'])), 'Tamil to Malayalam leaves no Tamil behind', await only(/[஀-௿]+/g, ['தமிழ்', 'மொழி']));
  await page.click('[data-act=lang][data-l=hi]'); await tick(400);
  ok(await txt(page, '#bar-title') === 'सेटिंग्स' && !(await only(/[ഀ-ൿ]+/g, ['മലയാളം', 'ഭാഷ'])), 'Malayalam to Hindi leaves no Malayalam behind', await only(/[ഀ-ൿ]+/g, ['മലയാളം', 'ഭാഷ']));
  await page.click('[data-act=lang][data-l=en]'); await tick(400);
  ok(await txt(page, '#bar-title') === 'Settings' && (await core(page)).lang === 'en' && !(await only(/[ऀ-ॿ]+/g, ['हिन्दी', 'भाषा'])) && await txt(page, '#lang-hint') === enHint, 'and English comes back whole', await only(/[ऀ-ॿ]+/g, ['हिन्दी', 'भाषा']));
  await nav(page, 'home'); await tick(200);
  ok(!/[ऀ-ॿ஀-௿ഀ-ൿ]/.test(await txt(page, '#view')) && (await page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()))).indexOf('Home') > -1, 'Home is in English again');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // a new install can pick the language on the welcome, and the four choices fit a narrow phone
  for (const L of LANGS) {
    s = await open(browser, { data: '', width: 320, mock: { inbox: { normal: [], debug: [] } } }); page = s.page; tick = s.tick;
    await page.waitForSelector('#sheet .langsw'); await tick(200);
    const en = await txt(page, '#sheet-title');
    await page.click('#sheet .langsw [data-l=' + L.c + ']'); await tick(300);
    const fit = await page.$$eval('#sheet .langsw button', b => b.map(x => x.scrollWidth - x.clientWidth));
    ok(L.script.test(await txt(page, '#sheet-title')) && await txt(page, '#sheet-title') !== en && fit.length === 4 && fit.every(v => v <= 0) && await overflow(page) <= 0 && !(await leftIn(page, '#sheet')).length, L.c + ': the welcome can be read in it from the first screen', [await txt(page, '#sheet-title'), fit, await leftIn(page, '#sheet')]);
    await still(page); await page.screenshot({ path: path.join(SHOTS, '129-welcome-' + L.c + '-320.png') });
    ok(!s.errs.length, L.c + ': no page errors', s.errs);
    await s.ctx.close();
  }
  // a language this build does not have opens in English
  const odd = JSON.parse(SAMPLE); odd.core.lang = 'xx';
  s = await open(browser, { data: JSON.stringify(odd) }); page = s.page;
  ok((await core(page)).lang === 'en' && (await page.$$eval('.tabs a:not([hidden])', a => a.map(x => x.textContent.trim()))).indexOf('Home') > -1 && !s.errs.length, 'a language the app does not have opens in English', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
