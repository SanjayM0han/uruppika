// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.43: lines that had stayed in English; long names on two lines; the Spends log drawn a part at a time and a search that
// waits for a pause; tap areas that reach a little outside small controls without lying over the control beside them;
// About and support without a Source code button; and What's new.
// test/sweep.js walks every screen for the same things. This file checks the behaviour behind them.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-22T11:00:00+05:30').getTime(), DAY = 86400000;   // a Tuesday
const YEAR_NOW = new Date('2026-12-10T14:30:00+05:30').getTime();               // the day the made-up year of data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 360, height: opts.height || 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const settled = (d, now) => { d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = now - DAY; d.core.x = Object.assign({}, d.core.x, { bkAsk: now, s27: 1 }); };
// someone who has everything connected and has seen this version
const DONE = f => { const d = JSON.parse(SAMPLE); d.core.ver = '1.43'; settled(d, NOW); if (f) f(d); return JSON.stringify(d); };
// the made-up person of the sweep, who has two bank accounts, cash and a wallet
const BANKED = f => { const d = JSON.parse(require('./sweep-data.js')(YEAR_NOW)); d.core.ver = '1.43'; settled(d, YEAR_NOW); if (f) f(d); return JSON.stringify(d); };
// a made-up year: 935 spends on 341 days
const YEAR = f => { const d = JSON.parse(require('./year-data.js')(YEAR_NOW)); d.core.ver = '1.43'; settled(d, YEAR_NOW); if (f) f(d); return JSON.stringify(d); };
// English words left in a text, once the names every language keeps are taken out
const latin = (t, names) => ((names || []).reduce((s, n) => s.split(n).join(' '), t).replace(/Uruppika|UPI|SMS|EMI|Android|Gmail|Drive|Sanjay Mohan|WhatsApp|Google|PDF|ATM|PIN|QR|NACH/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const typed = d => { const out = []; (function walk(v) { if (typeof v === 'string') { if (v.length >= 3 && /[A-Za-z]/.test(v) && !/^[a-z0-9_-]+$/.test(v)) out.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(d); return out.sort((a, b) => b.length - a.length); };
const logDays = page => page.$$eval('#view h3.day', e => e.length);
const logRows = page => page.$$eval('#view h3.day + ul.list > li', e => e.length);
const toLog = async s => { await s.page.click('a[data-tab=spends]'); await s.tick(350); await s.page.click('[data-act=seg][data-seg=log]'); await s.tick(350); };
// how far outside its own edge a control still takes the tap, on one side
const reach = (page, sel, side) => page.evaluate(([sel, side]) => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let k = 0;
  for (; k < 20; k += 0.5) { const p = side === 'top' ? [cx, r.top - k - 0.25] : side === 'bottom' ? [cx, r.bottom + k + 0.25] : side === 'left' ? [r.left - k - 0.25, cy] : [r.right + k + 0.25, cy];
    const hit = document.elementFromPoint(p[0], p[1]); if (!hit || !(hit === e || e.contains(hit))) break; }
  return { out: k, w: r.width, h: r.height }; }, [sel, side]);

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. What’s new, and the version');
  const TITLES = 'More in your language|Long names on two lines|A quicker Spends log|Easier to tap';
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.42'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.43') > -1 && /New in 1\.43\s*More of the app is now in Malayalam, Hindi and Tamil, long names are shown in full, and the Spends log opens faster\./.test(await txt(page, '.need')), 'someone coming from 1.42 is told on Home', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'New in 1.43' && (await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent))).join('|') === TITLES && await page.$('#wn-42') === null && await page.$('#wn-41') === null,
    'What’s new lists the four things of 1.43, and does not repeat 1.42 to someone who has seen it', await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent)));
  await page.click('.sheet-head .x'); await tick(300);
  await page.click('.callout [data-act=vernew]'); await tick(300);
  ok((await callouts(page)).indexOf('New in 1.43') < 0, 'Dismiss takes the note off Home', await callouts(page));
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.ver = '1.41'; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$eval('#wn-42 li .row-title', e => e.map(x => x.textContent))).join('|') === 'The day’s note|Shortcuts on every screen|Swipe to move|Easier to read|Small things' && await page.$('#wn-41') === null && (await page.$$('#wn-list li')).length === 4,
    'someone coming from 1.41 also gets the five things of 1.42', await page.$$eval('#wn-42 li .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.43') < 0, 'someone who has seen 1.43 is not told again', await callouts(page));
  await page.click('[data-nav=settings]'); await tick(300);
  ok(/Uruppika 1\.43/.test(await txt(page, '#view')) && !/1\.42/.test(await txt(page, '#view')), 'Settings names version 1.43');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DONE(d => { d.core.ver = '1.41'; d.core.lang = lang; }) }); ({ page, tick } = s);
    const note = await page.$$eval('.callout', e => e.map(x => x.textContent).join(' '));
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-list'), wn42 = await txt(page, '#wn-42');
    ok(/1\.43/.test(note) && !latin(note).length && !latin(wn).length && !latin(wn42).length && wn.length > 200 && !s.errs.length, lang + ': the note on Home and What’s new are in the language', latin(note + ' ' + wn + ' ' + wn42));
    await s.ctx.close();
  }

  console.log('B. About and support has no Source code button');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(300);
  await page.click('#view [data-act=support]'); await tick(400);
  const about = await txt(page, '#sheet-body');
  ok(await page.$('#sp-source') === null && !/Source code/i.test(about) && !/SanjayM0han\/uruppika/.test(await page.content()), 'the button is gone, and the page no longer holds the address it opened', about.slice(0, 120));
  ok(/Privacy policy/.test(about) && /GitHub/.test(about), 'the privacy policy and the GitHub profile under “Find me” are still there', about.slice(0, 200));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('C. Lines that had stayed in English');
  for (const lang of ['ml', 'hi', 'ta']) {
    const data = JSON.parse(DONE(d => { d.core.lang = lang; })), names = typed(data);
    s = await open(browser, { data: JSON.stringify(data) }); ({ page, tick } = s);
    await page.click('[data-nav=ask]'); await tick(500);
    const first = await txt(page, '#thread');
    ok(first.length > 40 && !latin(first, names).length, lang + ': what Ask says when it opens is in the language', latin(first, names));
    // an answer of several sentences: each is put into the language by itself, so one sentence's wording cannot take in the one before it
    const chips = await page.$$('#sheet .chips .chip'); const left = [];
    for (let i = 0; i < Math.min(chips.length, 6); i++) { await (await page.$$('#sheet .chips .chip'))[i].click(); await tick(500); const t = await page.$$eval('#thread > *', e => e.length ? e[e.length - 1].textContent.replace(/\s+/g, ' ').trim() : ''); left.push(...latin(t, names)); }
    ok(chips.length >= 6 && !left.length, lang + ': the answers to the first six questions are in the language too', left);
    await page.click('.sheet-head .x'); await tick(300);
    await page.click('a[data-tab=bills]'); await tick(350);
    const bills = await txt(page, '#view');
    ok(!latin(bills, names).length, lang + ': so are the Bills summary and list', latin(bills, names));
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }

  console.log('D. Long names are shown in full');
  // a name can be 24 letters long; an account with no name is called by its last four digits, which is long in Malayalam and Tamil
  const NAME = 'Kollam District Co-op SB';
  const titles = (page, sel) => page.$$eval(sel, els => els.filter(e => e.getClientRects().length).map(e => { const r = document.createRange(); r.selectNodeContents(e);
    return { t: e.textContent.trim().slice(0, 40), lines: new Set(Array.from(r.getClientRects()).filter(x => x.width > 0.5).map(x => Math.round(x.top))).size, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, ws: getComputedStyle(e).whiteSpace }; }));
  const ROWS = '[data-act=acct] .row-title, [data-act=cash] .row-title, [data-act=wallet] .row-title';
  for (const lang of ['en', 'ml', 'ta']) for (const width of [320, 360]) {
    s = await open(browser, { width, now: YEAR_NOW, data: BANKED(d => { if (lang !== 'en') d.core.lang = lang; d.core.accts[Object.keys(d.core.accts)[0]].n = NAME; }) }); ({ page, tick } = s);
    const home = await titles(page, ROWS);
    await page.click('a[data-tab=cards]'); await tick(350); await page.click('[data-act=mseg][data-mseg=all]').catch(() => {}); await tick(300);
    const money = await titles(page, ROWS);
    ok(home.length >= 3 && money.length >= 4 && home.concat(money).every(r => !r.cut && r.ws !== 'nowrap' && r.lines <= 3), lang + ' at ' + width + ': on Home and on Money, no account, cash or wallet name is cut', home.concat(money).filter(r => r.cut || r.lines > 3));
    if (lang === 'ml') ok(money.some(r => r.lines >= 2), lang + ' at ' + width + ': the account with no name takes a second line for its long words', money.map(r => r.lines));
    await page.click('#bar-quick'); await tick(500); await page.click('#sheet button.link'); await tick(500);
    const pins = await titles(page, '#sheet [data-sact=pin] .row-title');
    ok(pins.length > 8 && pins.every(r => !r.cut) && await overflow(page) <= 0 && !s.errs.length, lang + ' at ' + width + ': nor is any line in the list for choosing shortcuts', pins.filter(r => r.cut));
    await s.ctx.close();
  }

  console.log('E. The Spends log is drawn a part at a time');
  s = await open(browser, { now: YEAR_NOW, data: YEAR() }); ({ page, tick } = s);
  await toLog(s);
  const d0 = await logDays(page), r0 = await logRows(page);
  ok(d0 === 30 && r0 > 60 && r0 < 140 && await txt(page, '#view [data-act=more]') === 'Show earlier days', 'a year of spends: the log opens with the latest 30 days and a button for the rest', [d0, r0]);
  await page.click('#view [data-act=more]'); await tick(300);
  const d1 = await logDays(page);
  await page.click('#view [data-act=more]'); await tick(300);
  const d2 = await logDays(page);
  ok(d1 === 60 && d2 === 90 && await page.$('#view [data-act=more]') !== null, 'each tap on it brings 30 more days', [d1, d2]);
  for (let i = 0; i < 12 && await page.$('#view [data-act=more]'); i++) { await page.click('#view [data-act=more]'); await tick(300); }
  ok(await logDays(page) === 341 && await logRows(page) >= 935 && await page.$('#view [data-act=more]') === null, 'and in the end every day of the year is there, and the button goes', [await logDays(page), await logRows(page)]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // days with many entries: a week at the least, then no further than the entries allow
  s = await open(browser, { now: YEAR_NOW, data: YEAR(d => { for (let k = 0; k < 10; k++) { const day = '2026-12-' + String(10 - k).padStart(2, '0'); for (let j = 0; j < 20; j++) d.months['2026-12'].items.push({ id: 'b' + k + '_' + j, d: day, t: Date.parse(day + 'T09:00:00+05:30') + j * 60000, a: 10 + j, c: 'food', n: 'Chaya Kada ' + j, m: 'cash', k: '' }); } }) }); ({ page, tick } = s);
  await toLog(s);
  ok(await logDays(page) === 7 && await logRows(page) >= 140 && await page.$('#view [data-act=more]') !== null, 'twenty spends a day: the log opens with one week', [await logDays(page), await logRows(page)]);
  await s.ctx.close();
  // few entries: nothing is held back
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await toLog(s);
  ok(await logDays(page) > 0 && await logDays(page) <= 30 && await page.$('#view [data-act=more]') === null, 'a month of spends: all of it shows, with no button', await logDays(page));
  await s.ctx.close();

  console.log('F. Search waits for a pause in typing');
  const year = JSON.parse(YEAR()), all = []; Object.values(year.months).forEach(m => (m.items || []).forEach(i => all.push(i)));
  const lunches = all.filter(i => /lunch/i.test(i.n)).length, january = all.filter(i => /lunch/i.test(i.n) && i.d < '2026-02').length;
  s = await open(browser, { now: YEAR_NOW, data: JSON.stringify(year) }); ({ page, tick } = s);
  await toLog(s);
  await page.focus('#lg-q');
  await page.keyboard.type('l'); await tick(60); await page.keyboard.type('u'); await tick(60); await page.keyboard.type('n'); await tick(60); await page.keyboard.type('c'); await tick(60); await page.keyboard.type('h'); await tick(100);
  ok(await page.$('#lg-n') === null && await logDays(page) === 30 && await page.$eval('#lg-q', e => e.value) === 'lunch', 'while the letters are still coming, the log is left as it is', [await page.$('#lg-n') !== null, await logDays(page)]);
  await tick(80);
  const found = await txt(page, '#lg-n');
  ok(new RegExp('^' + (lunches > 200 ? lunches : lunches) + ' entries, ').test(found) && lunches > 30, 'a moment after the last letter, the search is done over the whole year: ' + lunches + ' entries', found);
  ok(january > 0 && /Jan/.test(await txt(page, '#view')) === (lunches <= 200) && await page.$eval('#lg-q', e => e === document.activeElement && e.value === 'lunch' && e.selectionStart === 5), 'the box keeps the letters and the cursor', [january, lunches]);
  ok(await page.$$eval('#view ul.list > li', e => e.length) === Math.min(lunches, 200) && (lunches <= 200 || /Showing the newest 200\./.test(await txt(page, '#view'))), 'up to 200 of them are drawn', await page.$$eval('#view ul.list > li', e => e.length));
  await page.fill('#lg-q', ''); await tick(200);
  ok(await page.$('#lg-n') === null && await logDays(page) === 30, 'clearing the box brings the log back');
  await page.fill('#lg-q', 'zzzz'); await tick(200);
  ok(/Nothing matches “zzzz”\./.test(await txt(page, '#lg-n')), 'a word that is nowhere says so', await txt(page, '#lg-n'));
  // leaving the tab while the pause is running must not draw the log over another screen
  await page.fill('#lg-q', 'bus'); await page.click('a[data-tab=home]'); await tick(400);
  ok(await page.$('.hero-num') !== null && await page.$('#lg-n') === null && !s.errs.length, 'leaving for Home during the pause leaves Home alone', s.errs);
  await s.ctx.close();

  console.log('G. Small controls take a tap a little outside their edges, and no further than the gap allows');
  s = await open(browser, { now: YEAR_NOW, data: YEAR() }); ({ page, tick } = s);
  await toLog(s);
  // the chips of a row that scrolls sideways, which cuts off what stands above and below it
  await page.click('[data-nav=ask]'); await tick(500);
  const chipSel = '#sheet .chips .chip';
  const ct = await reach(page, chipSel, 'top'), cb = await reach(page, chipSel, 'bottom');
  ok(ct.h < 39 && ct.h + ct.out + cb.out >= 39.5 && ct.out >= 2.5 && cb.out >= 2.5, 'a question chip is ' + ct.h + ' px tall and takes taps over 40', [ct, cb]);
  await page.click('.sheet-head .x'); await tick(300);
  await page.click('a[data-tab=bills]'); await tick(350);
  await page.click('#view [data-act=addbill]'); await tick(500);
  // the days of the month: each takes its half of the gap to the next, and not the other half
  const dl = await reach(page, '.daygrid button:nth-child(10)', 'left'), dr = await reach(page, '.daygrid button:nth-child(10)', 'right'), dt = await reach(page, '.daygrid button:nth-child(10)', 'top'), db = await reach(page, '.daygrid button:nth-child(10)', 'bottom');
  ok(dl.w + dl.out + dr.out >= 39.5 && dt.h + dt.out + db.out >= 39.5, 'a day of the month takes taps over 40 px each way', [dl, dr, dt, db]);
  // the browser counts a tap as the pixel it falls in, which gives the left and upper sides one pixel more
  ok(dl.out + dr.out <= 6.5 && dt.out + db.out <= 6.5 && Math.min(dl.out, dr.out, dt.out, db.out) >= 1.5, 'and the 6 px between two days are shared, with none of it left dead', [dl.out, dr.out, dt.out, db.out]);
  const tapped = await page.evaluate(() => { const b = document.querySelectorAll('.daygrid button'), a = b[9], n = b[10]; const ra = a.getBoundingClientRect(), rn = n.getBoundingClientRect(), y = ra.top + ra.height / 2, mid = (ra.right + rn.left) / 2;
    const at = x => { const h = document.elementFromPoint(x, y); return h ? h.textContent.trim() : ''; }; return [at(mid - 1.5), at(mid + 1.5), a.textContent.trim(), n.textContent.trim()]; });
  ok(tapped[0] === tapped[2] && tapped[1] === tapped[3], 'a tap between two days goes to the nearer one', tapped);
  await s.ctx.close();
  // a notice whose link has dropped under its button: the link does not take the button's taps
  s = await open(browser, { width: 320, data: DONE(d => { d.core.ver = '1.42'; d.core.lang = 'ta'; }) }); ({ page, tick } = s);
  const pair = await page.evaluate(() => { const c = [...document.querySelectorAll('.callout')].find(c => c.querySelector('[data-act=whatsnew]')); if (!c) return null; const b = c.querySelector('.btn.small'), l = c.querySelector('.link'); if (!b || !l) return null;
    l.scrollIntoView({ block: 'center', behavior: 'instant' }); const rb = b.getBoundingClientRect(), rl = l.getBoundingClientRect(); const hit = (x, y) => { const h = document.elementFromPoint(x, y); return h === b || b.contains(h) ? 'button' : h === l || l.contains(h) ? 'link' : 'other'; };
    let lt = 0; for (; lt < 20; lt += 0.5) { if (hit(rl.left + rl.width / 2, rl.top - lt - 0.25) !== 'link') break; } let lb = 0; for (; lb < 20; lb += 0.5) { if (hit(rl.left + rl.width / 2, rl.bottom + lb + 0.25) !== 'link') break; }
    return { under: rl.top >= rb.bottom - 1, left: Math.round(rl.left - rb.left), low: hit(rb.left + Math.min(rb.width, rl.width) / 2, rb.bottom - 1), lh: rl.height, lt, lb }; });
  ok(pair && pair.under && pair.left === 0, 'Tamil on a narrow phone: the link stands under the button, from the same left edge', pair);
  ok(pair && pair.low === 'button' && pair.lh + pair.lt + pair.lb >= 39.5, 'the foot of the button is still the button’s, and the link takes taps over 40 px', pair);
  ok(!s.errs.length && await overflow(page) <= 0, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
