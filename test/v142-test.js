// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.42: the day's note that is cut back as the day is spent and changes colour as it runs low; the top bar with a fourth
// button, where the date gives way in steps; tab labels on one line in every language; the shortcuts sheet in languages with
// long words; Settings saying a thing once; four payments waiting for a tap shown as before; and What's new.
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
const NOW = new Date('2026-12-22T11:00:00+05:30').getTime(), HOUR = 3600000, DAY = 86400000;   // a Tuesday

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: opts.height || 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN',
    colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: opts.still ? 'reduce' : 'no-preference', hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true, theme: opts.dark ? 'dark' : 'light' }, opts.mock || {}));
  await page.addInitScript(on => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = !!on.sms; st.nl = !!on.nl; st.notif = on.notif !== false; window.__persist(); }, opts.on || { sms: true, nl: true });
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; });
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// someone who has everything connected, has answered Home's cards, and has seen this version
const DONE = f => withData(d => { d.core.ver = '1.51'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - DAY; d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1 }); if (f) f(d); });
// a ₹500 day with this much of it spent
const DAYOF = (spent, f) => DONE(d => {
  d.core.daily = 500; Object.keys(d.core.cycles).forEach(k => { d.core.cycles[k].daily = 500; });
  d.months['2026-12'].items = d.months['2026-12'].items.filter(i => i.d !== '2026-12-22');
  if (spent) d.months['2026-12'].items.push({ id: 'd1', d: '2026-12-22', t: NOW - HOUR, a: spent, c: 'food', n: 'Oonu Kada', m: 'upi', k: '' });
  if (f) f(d);
});
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android|Gmail|Sanjay Mohan/g, ' ').match(/[A-Za-z]{3,}/g) || []);
// the bar under the day's number: its dark part is the share of the day's money that is left
const noteOf = page => page.evaluate(() => { const d = document.querySelector('.daily'), f = document.querySelector('#note-face'), bg = document.querySelector('.note-bg');
  return { cls: d.className.replace('daily', '').trim(), cut: f.dataset.cut, v: bg.style.getPropertyValue('--cut'), stamp: (document.querySelector('.note .stamp') || {}).textContent || '',
    hero: document.querySelector('.hero').textContent.replace(/\s+/g, ' ').trim(), label: document.querySelector('.note').getAttribute('aria-label'),
    left: Math.round(100 * f.getBoundingClientRect().width / bg.getBoundingClientRect().width), masked: bg.classList.contains('masked') && getComputedStyle(bg).visibility === 'hidden',
    wordsCut: bg.contains(document.querySelector('.hero-num')) || bg.contains(document.querySelector('.daily .sub')), hidden: bg.getAttribute('aria-hidden') }; });
// words broken in the middle: one word of a text standing on two lines
const brokenWords = (page, sel) => page.evaluate(sel => { const out = [];
  document.querySelectorAll(sel).forEach(e => { if (!e.getClientRects().length || e.closest('svg')) return;
    e.childNodes.forEach(n => { if (n.nodeType !== 3) return; const re = /\S+/g; let m;
      while ((m = re.exec(n.nodeValue))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set(Array.from(r.getClientRects()).filter(x => x.width > 0.5).map(x => Math.round(x.top))).size > 1) out.push(m[0]); } }); });
  return out; }, sel);
const tabFit = (page, t) => page.evaluate(t => { const a = document.querySelector('.tabs a[data-tab=' + t + ']'), s = a.querySelector('span:last-child'), r = document.createRange(); r.selectNodeContents(s);
  return { text: s.textContent, lines: r.getClientRects().length, wide: Math.round(r.getBoundingClientRect().width), room: Math.round(a.getBoundingClientRect().width) }; }, t);
// clipped: the text is wider than its box by any fraction of a pixel, which is when it is drawn with an ellipsis
const dateOf = page => page.evaluate(() => { const td = document.querySelector('#top-date'), cs = getComputedStyle(td), r = document.createRange(); r.selectNodeContents(td);
  return { text: td.textContent, shown: cs.visibility !== 'hidden' && cs.display !== 'none', clipped: r.getBoundingClientRect().width > td.getBoundingClientRect().width + .05 }; });

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, n;

  console.log('A. the day’s card: its colour and the bar under the number say how much of the day’s money is left');
  s = await open(browser, { data: DAYOF(0) }); ({ page, tick } = s);
  n = await noteOf(page);
  ok(n.cls === '' && n.cut === '0' && n.v === '0%' && n.left === 100 && n.hero === '₹500 left today', 'with nothing spent the card is gold and the bar is full', n);
  ok(!n.wordsCut && n.hidden === 'true' && n.label === '₹0 spent of ₹500 today', 'the figures are not part of the bar, and the spent share is still said in words', n);
  // a spend is logged: the bar shortens by its share
  await page.fill('#q-amt', '200'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(900); await page.waitForTimeout(500);
  n = await noteOf(page);
  ok(n.cut === '40' && n.left === 60 && n.hero === '₹300 left today' && n.cls === '' && n.label === '₹200 spent of ₹500 today', 'logging ₹200 of ₹500 takes two fifths off the bar, still gold with more than half left', n);
  ok((await page.$eval('#note-face', e => getComputedStyle(e).transitionProperty + ' ' + getComputedStyle(e).transitionDuration)) === 'width 0.36s', 'the bar glides', await page.$eval('#note-face', e => getComputedStyle(e).transitionDuration));
  ok(await overflow(page) <= 0 && !s.errs.length, 'nothing runs off the side, no page errors', s.errs);
  await page.screenshot({ path: path.join(SHOTS, '142-note-40.png') });
  await s.ctx.close();

  for (const [spent, cls, hero, stamp, why] of [[250, 'is-half', '₹250 left today', '', 'half gone: amber'], [300, 'is-half', '₹200 left today', '', 'between half and a fifth: amber'],
    [400, 'is-low', '₹100 left today', '', 'a fifth left: red'], [480, 'is-low', '₹20 left today', '', 'nearly gone: red'], [500, 'is-out', '₹0 left today', 'Limit reached', 'all of it spent'],
    [790, 'is-over', '₹290 over today', 'Over the limit', 'over the limit']]) {
    s = await open(browser, { data: DAYOF(spent) }); ({ page, tick } = s);
    n = await noteOf(page);
    ok(n.cls === cls && n.hero === hero && n.stamp === stamp && n.cut === String(Math.min(100, spent / 5)) && !n.wordsCut && !s.errs.length, why + ', ₹' + spent + ' of ₹500', n);
    if (spent === 300 || spent === 400) await page.screenshot({ path: path.join(SHOTS, '142-note-' + cls + '.png') });
    await s.ctx.close();
  }
  // the three colours really differ
  const faces = [];
  for (const spent of [100, 300, 400]) { s = await open(browser, { data: DAYOF(spent) }); faces.push(await s.page.$eval('.daily', e => getComputedStyle(e).backgroundImage)); await s.ctx.close(); }
  ok(new Set(faces).size === 3 && faces.every(f => /gradient/.test(f)), 'gold, amber and red are three different cards', faces.map(f => f.slice(0, 60)));
  // amounts hidden: the figures are dots, and the bar is put away with them
  s = await open(browser, { data: DAYOF(300) }); ({ page, tick } = s);
  await page.click('#bar-hide'); await tick(400);
  n = await noteOf(page);
  ok(/•/.test(n.hero) && !/300|200/.test(n.hero + n.label) && n.cut === '0' && n.masked, 'with amounts hidden no figure shows, and the bar does not give the share away', n);
  await s.ctx.close();
  // dark theme: the card keeps its gold and its dark words
  s = await open(browser, { data: DAYOF(300), dark: true }); ({ page, tick } = s);
  const dk = await page.$eval('.daily', e => getComputedStyle(e).backgroundImage.slice(0, 15) + ' ' + getComputedStyle(e).color);
  ok(dk === 'linear-gradient rgb(26, 31, 75)', 'in the dark theme the card is the same gold with dark words on it', dk);
  await page.screenshot({ path: path.join(SHOTS, '142-note-dark.png') });
  await s.ctx.close();
  // reduced motion: nothing glides
  s = await open(browser, { data: DAYOF(0), still: true }); ({ page, tick } = s);
  await page.fill('#q-amt', '200'); await page.click('#q-go'); await tick(300);
  ok((await page.$eval('#note-face', e => getComputedStyle(e).transitionProperty)) === 'none' && (await noteOf(page)).cut === '40' && (await page.evaluate(() => document.getAnimations().length)) === 0, 'with motion reduced the bar is simply redrawn');
  await s.ctx.close();
  // other currencies, long figures and narrow screens
  s = await open(browser, { data: DAYOF(300, d => { d.core.cur = 'AED'; }), width: 320 }); ({ page, tick } = s);
  n = await noteOf(page);
  ok(/^AED/.test(n.hero) && n.cls === 'is-half' && await overflow(page) <= 0 && (await box(page, '.hero-num')).right <= 320 && !s.errs.length, 'a three-letter currency on a narrow screen fits', n);
  await s.ctx.close();

  console.log('B. the top bar has four buttons: the date sits under the name, whole');
  for (const [lang, width, want] of [['en', 360, /^Tue 22 Dec$/], ['hi', 360, /^22 \S+, \S+$/], ['ml', 360, /^22 \S+, \S+$/], ['ta', 360, /^22 \S+, \S+$/], ['ml', 412, /^22 \S+, \S+$/], ['ta', 412, /^22 \S+, \S+$/]]) {
    s = await open(browser, { data: DAYOF(100, d => { d.core.lang = lang; }), width }); ({ page, tick } = s);
    await tick(400);
    const d = await dateOf(page), brandCut = await page.$eval('.brand', e => e.scrollWidth > e.clientWidth);
    ok(d.shown && !d.clipped && want.test(d.text) && !/[A-Za-z]/.test(lang === 'en' ? '' : d.text) && !brandCut, lang + ' at ' + width + ': the date shows' + (/,/.test(String(want)) || lang === 'en' ? ' in full' : ' without the weekday') + ', the name whole', d);
    await s.ctx.close();
  }
  // widths where the whole date is a pixel or so too wide: it must step down to the short form, never end in an ellipsis
  const THU = new Date('2026-12-10T14:30:00+05:30').getTime();
  for (const lang of ['en', 'ml', 'hi', 'ta']) {
    const bad = [];
    for (const width of [375, 384, 390, 393, 400]) for (const now of lang === 'ml' || lang === 'ta' ? [NOW, THU] : [NOW]) {
      s = await open(browser, { data: DAYOF(0, d => { d.core.lang = lang; }), width, now }); await s.tick(400);
      const d = await dateOf(s.page); if (!d.shown || d.clipped || !/^\S*\s?\d|\d/.test(d.text)) bad.push([width, d]);
      await s.ctx.close();
    }
    ok(!bad.length, lang + ': between 375 and 400 wide the date is whole or short, never cut off', bad);
  }
  s = await open(browser, { data: DAYOF(100, d => { d.core.lang = 'ml'; }), width: 300 }); ({ page, tick } = s);
  const d300 = await dateOf(page);
  ok((!d300.shown || !d300.clipped) && !(await page.$eval('.brand', e => e.scrollWidth > e.clientWidth)) && await overflow(page) <= 0, 'on a very narrow screen the date is whole or gone, and the name stays', d300);
  await s.ctx.close();

  console.log('C. tab labels stay on one line in every language');
  for (const lang of ['en', 'ml', 'hi', 'ta']) for (const width of [320, 360]) {
    s = await open(browser, { data: DAYOF(100, d => { d.core.lang = lang; }), width }); ({ page, tick } = s);
    const bad = [];
    for (const t of ['home', 'spends', 'bills', 'cards', 'plan']) { await page.click('.tabs a[data-tab=' + t + ']'); await tick(300); const f = await tabFit(page, t); if (f.lines !== 1 || f.wide > f.room) bad.push(f); }
    const h = (await box(page, '.tabs')).bottom - (await box(page, '.tabs')).top;
    ok(!bad.length && h <= 70 && !s.errs.length, lang + ' at ' + width + ': each label, also when it is the current one, fits its tab', [bad, h]);
    await s.ctx.close();
  }

  console.log('D. the shortcuts sheet');
  s = await open(browser, { data: DAYOF(100) }); ({ page, tick } = s);
  ok(await page.getAttribute('#bar-quick', 'aria-label') === 'Shortcuts' && (await box(page, '#bar-quick')).right - (await box(page, '#bar-quick')).left >= 44, 'the button is in the top bar and is wide enough to tap');
  await page.click('#bar-quick'); await tick(500);
  const tiles = await page.$$eval('.launch-grid button', e => e.map(x => x.textContent.trim()));
  ok(await txt(page, '#sheet-title') === 'Shortcuts' && tiles.slice(0, 3).join('|') === 'Log spend|Add income|Add a bill' && tiles.length === 4 && /^(Scan a code to pay|Ask a question)$/.test(tiles[3]), 'it opens with the four things done most', tiles);
  ok(await txt(page, '#launch .hint') === 'Swipe sideways to change tabs. Swipe up on the bottom bar for shortcuts. Pull a sheet down by its title to close it.' && await page.$('#launch .hint[data-keep]') === null, 'the hint about swipes is ordinary wording, put into the language like the rest');
  await page.click('.sheet-head .x'); await tick(300);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) for (const width of [320, 360]) {
    // in Hindi with another currency: no code to scan, so the fourth is Ask a question
    s = await open(browser, { data: DAYOF(100, d => { d.core.lang = lang; if (lang === 'hi') d.core.cur = 'AED'; }), width }); ({ page, tick } = s);
    await page.click('#bar-quick'); await tick(600);
    const broken = await brokenWords(page, '#sheet *'), hint = await txt(page, '#launch .hint'), words = await txt(page, '#sheet');
    ok(!broken.length && !latin(words).length && hint.length > 60 && await overflow(page) <= 0 && !s.errs.length, lang + ' at ' + width + ': no word is broken in the middle, and nothing is left in English', [broken, latin(words)]);
    if (lang === 'ml') ok(/ഷോർട്ട്കട്ടുകൾ/.test(hint) && !/കുറുക്കുവഴി/.test(hint), 'ml at ' + width + ': the hint uses the app’s own word for shortcuts', hint);
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '142-tray-' + lang + '.png') });
    await s.ctx.close();
  }

  console.log('E. Settings says each thing once');
  const count = (page, re) => page.evaluate(src => (document.querySelector('#view').textContent.match(new RegExp(src, 'g')) || []).length, re);
  s = await open(browser, { data: DAYOF(100) }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(300);
  ok(await count(page, 'Made by') === 1 && await count(page, 'Uruppika 1\\.51') === 1 && await count(page, 'What’s new') === 1 && await page.$('.foot') === null,
    'on the list, who made the app, the version and What’s new each show once', [await count(page, 'Made by'), await count(page, 'Uruppika 1\\.51'), await count(page, 'What’s new')]);
  ok((await box(page, '#set-list')).bottom <= (await box(page, '#set-upd')).top && (await box(page, '#set-upd')).bottom <= (await box(page, '#set-made')).top && (await box(page, '#set-list li:last-child')).bottom <= (await box(page, '.tabs')).top,
    'the settings come first, then the version, then who made it; the whole list is on the first screen');
  await page.click('#set-new'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'New in 1.51', 'What’s new opens from the version card');
  await page.click('.sheet-head .x'); await tick(300);
  await page.click('#set-all'); await tick(300);
  ok(await count(page, 'Made by') === 1 && await count(page, 'Uruppika 1\\.51') === 1 && (await box(page, '#set-made')).top > (await box(page, '#set-h-data')).top && (await box(page, '#set-simple')).bottom <= (await box(page, '.tabs')).top,
    'all settings on one page: the settings first there too, the first four on the first screen, and who made it once', [await count(page, 'Made by'), await box(page, '#set-simple')]);
  ok(!s.errs.length && await overflow(page) <= 0, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DAYOF(100), mock: { store: 'play' } }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(300);
  ok(await page.$('#set-upd') === null && await count(page, 'Made by') === 1 && await count(page, 'Uruppika 1\\.51') === 1 && await txt(page, '.foot .foot-l') === 'Uruppika 1.51' && await page.$('#set-made [data-act=chai]') === null,
    'the Play build has no update card, so the version stays in the foot, once', await txt(page, '#view'));
  await s.ctx.close();

  console.log('F. payments waiting for a tap: four shown, as before');
  const held = (id, d, a, name) => ({ id, d, t: new Date(d + 'T10:00:00+05:30').getTime(), a, c: 'other', n: name, w: name, m: 'upi', k: '', s: 'sms-' + id, r: 'Rs.' + a + ' debited to ' + name, i: '3017', h: 1 });
  s = await open(browser, { data: DAYOF(100, d => { ['Anu', 'Biju', 'Chithra', 'Deepa', 'Eby', 'Fathima'].forEach((nm, i) => d.months['2026-12'].items.push(held('h' + i, '2026-12-' + (15 + i), 300 + i, nm + ' Stores'))); }) }); ({ page, tick } = s);
  ok((await page.$$('.sortbox li.held')).length === 4 && await txt(page, '.sortbox [data-act=heldmore]') === 'Show all 6' && await txt(page, '.sortbox [data-act=heldnone]') === 'None of these are spends', 'six are waiting: four show, with Show all and None of these are spends');
  await page.click('.sortbox [data-act=heldmore]'); await tick(300);
  ok((await page.$$('.sortbox li.held')).length === 6 && !s.errs.length, 'Show all shows them all');
  await s.ctx.close();

  console.log('G. What’s new');
  const TITLES = 'The day’s note|Shortcuts on every screen|Swipe to move|Easier to read|Small things';
  s = await open(browser, { data: DAYOF(100, d => { d.core.ver = '1.41'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.51') > -1 && /New in 1\.51\s*What a purchase changes before you buy, receipts that match logged spends, and a cashback check\./.test(await txt(page, '.need')), 'someone coming from 1.41 is told on Home', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'New in 1.51' && (await page.$$('#wn-43 li')).length === 4 && (await page.$$eval('#wn-42 li .row-title', e => e.map(x => x.textContent))).join('|') === TITLES && await page.$('#wn-41') === null && await page.$('#wn-40') === null,
    'under what 1.43 brought, What’s new still lists the five things of 1.42, and does not repeat 1.41 to someone who has seen it', await page.$$eval('#wn-42 li .row-title', e => e.map(x => x.textContent)));
  await page.click('#sheet [data-sact=ok]'); await tick(300);
  ok((await core(page)).ver === '1.51' && !/New in 1\.51/.test(await txt(page, '#view')) && !s.errs.length, 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DAYOF(100, d => { d.core.ver = '1.40'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent))).join('|') === 'No battery setting to change|One answer for the same person|Ready for 1 January|Names in full|Small things' && await page.$('#wn-40') === null && (await page.$$('#wn-42 li')).length === 5 && (await page.$$('#wn-43 li')).length === 4,
    'someone coming from 1.40 also gets the five things of 1.41', await page.$$eval('#wn-41 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DAYOF(100, d => { d.core.ver = '1.41'; d.core.lang = lang; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-list') + ' ' + await txt(page, '#wn-46') + ' ' + await txt(page, '#wn-45');
    ok(/1\.51/.test(note) && !latin(note).length && !latin(wn).length && wn.length > 200 && !(await brokenWords(page, '#wn-list *, #wn-46 *, #wn-45 *')).length && !s.errs.length, lang + ': the note on Home and What’s new are in the language', latin(note + ' ' + wn));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
