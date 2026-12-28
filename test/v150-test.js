// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.50: Home after a spend, card hints, receipts in Travel mode, and Spending detective.
//  - Home goes back to what is left today when a new spend is saved from it: the box, a sum, Log again, another day's
//    spend, and Ask. An edit, a save that is refused, and a spend saved on another tab leave the screen where it was
//  - the card hint: the keyword for a card still shows before an amount is typed, unless that card's cashback for the month
//    is used up; with an amount the estimate decides, and Card optimiser opens on the same purchase
//  - a receipt: in Travel mode one printed in the home currency keeps its amount, a total typed with another currency's sign
//    is refused, and a sum is worked out in the currency of the receipt
//  - Spending detective waits for seven recorded days
//  - What's new, and the other languages
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-10T14:30:00+05:30').getTime();   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.w || 360, height: opts.h || 540 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: opts.motion ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, folded: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => page.clock.runFor(ms);
  await tick(900);
  return { ctx, page, errs, tick };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const go = async (s, t) => { await s.page.evaluate(t => { location.hash = t; }, t); await s.tick(400); };
const shut = async s => { if (await s.page.$eval('#sheet', e => !e.hidden)) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|SIP|Android|PF|NPS|KSEB|ATM|\b[A-Z]{3}\b/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const set = async (s, sel, v) => { await s.page.fill(sel, v); await s.tick(120); };
const sact = async (s, a) => { await s.page.click('#sheet [data-sact=' + a + ']'); await s.tick(350); };
const down = async (s, y) => { await s.page.evaluate(y => window.scrollTo(0, y), y); await s.tick(60); return s.page.evaluate(() => window.scrollY); };
const at = page => page.evaluate(() => ({ y: Math.round(window.scrollY), card: Math.round(document.querySelector('.daily') ? document.querySelector('.daily').getBoundingClientRect().top : -999), left: (document.querySelector('.hero-num') || {}).textContent, tab: location.hash }));
const hint = page => page.$eval('#q-hint', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const entry = async s => { if (await s.page.$eval('#spend-editor', e => e.hidden)) { await s.page.click('[data-act=entry]'); await s.tick(200); } };
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.62'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
const K = '2026-12';

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, a, b;

  console.log('A. Home goes back to what is left after a spend');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const n0 = (await items(page, K)).length;
  await entry(s); await set(s, '#q-amt', '50');
  a = await down(s, 260);
  ok(a > 100 && (await at(page)).card < 0 && (await at(page)).left === '₹342', 'Home is long enough to scroll on a short screen, and the card is out of sight', await at(page));
  await page.click('#q-go'); await tick(400); b = await at(page);
  ok(b.y === 0 && b.card >= 0 && b.left === '₹292' && (await items(page, K)).length === n0 + 1 && /^Logged ₹50\./.test(await toast(page)) && await page.$eval('#spend-editor', e => e.hidden), 'logging from the box brings the card back with the new figure, and the box closes', [b, await toast(page)]);
  await page.click('#toast button'); await tick(300); b = await at(page);
  ok(b.y === 0 && b.left === '₹342' && (await items(page, K)).length === n0, 'Undo puts the figure back and stays at the top', b);
  // a sum typed with Enter
  await entry(s); await set(s, '#q-amt', '40+5'); await page.focus('#q-amt'); await down(s, 260);
  await page.keyboard.press('Enter'); await tick(400); b = await at(page);
  ok(b.y === 0 && b.left === '₹297' && (await items(page, K)).length === n0 + 1, 'Enter on a sum does the same', b);
  // two spends typed in words
  await entry(s); await set(s, '#q-amt', ''); await set(s, '#q-note', 'tea 20 and bus 30'); await down(s, 260);
  await page.click('#q-go'); await tick(400); b = await at(page);
  ok(b.y === 0 && b.left === '₹247' && (await items(page, K)).length === n0 + 3 && /^Logged 2 spends, ₹50/.test(await toast(page)), 'two spends typed in words: one tap, both logged, back at the top', [b, await toast(page)]);
  // Log again
  await entry(s); a = await down(s, 260);
  const chip = await page.$('#q-again [data-act=again]');
  if (chip) { await chip.click(); await tick(400); b = await at(page); ok(a > 0 && b.y === 0 && (await items(page, K)).length === n0 + 4, 'Log again goes back to the top', b); }
  else ok(false, 'there is a Log again chip to try');
  const n1 = (await items(page, K)).length, left1 = (await at(page)).left;
  // a spend for another day, from the box
  await entry(s); await set(s, '#q-amt', '37'); await set(s, '#q-note', 'Lunch'); a = await down(s, 260);
  await page.click('#q-other-day'); await tick(350);
  ok((await at(page)).y > 0 && (await items(page, K)).length === n1 && /spend/i.test(await sheetTitle(page)), 'opening the form for another day does not move Home', [await at(page), await sheetTitle(page)]);
  await sact(s, 'save'); b = await at(page);
  ok(b.y === 0 && (await items(page, K)).length === n1 + 1 && b.left === left1, 'saving it goes back to the top; yesterday’s spend leaves today’s figure alone', b);
  // an edit keeps the place
  a = await down(s, 200);
  const id = await page.$eval('#view [data-act=edit][data-id]', e => e.dataset.id).catch(() => '');
  await page.evaluate(() => document.querySelector('#view [data-act=edit][data-id]').click()); await tick(350);
  const was = +(await page.inputValue('#e-amt'));
  await set(s, '#e-amt', String(was + 5)); await sact(s, 'save'); b = await at(page);
  ok(a > 0 && b.y > 0 && (await items(page, K)).length === n1 + 1 && (await items(page, K)).some(i => i.id === id && i.a === was + 5), 'editing a spend that is there keeps your place', [a, b, id]);
  // an amount that is refused
  await entry(s); await set(s, '#q-note', ''); await set(s, '#q-amt', '0'); a = await down(s, 200);
  await page.click('#q-go'); await tick(300); b = await at(page);
  ok(b.y > 0 && (await items(page, K)).length === n1 + 1 && await page.$eval('#spend-editor', e => !e.hidden), 'an amount that is refused keeps the box in view', b);
  await set(s, '#q-amt', '');
  // on another tab nothing moves
  await go(s, 'spends'); a = await down(s, 200);
  await page.evaluate(() => document.querySelector('[data-act=addpast]').click()); await tick(350);
  await set(s, '#e-amt', '35'); await sact(s, 'save'); b = await at(page);
  ok(a > 0 && b.y > 0 && b.tab === '#spends' && (await items(page, K)).length === n1 + 2, 'a spend saved on Spends does not move that tab', [a, b]);
  // Ask logs a spend, and Home is at the top when the sheet closes
  await go(s, 'home'); a = await down(s, 200);
  await page.evaluate(() => document.querySelector('[data-nav=ask]').click()); await tick(350);
  await set(s, '#c-in', 'tea 20'); await sact(s, 'send'); await tick(300); await shut(s); b = await at(page);
  ok(a > 0 && b.y === 0 && (await items(page, K)).length === n1 + 3, 'a spend given to Ask brings Home back to the top', [a, b]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // with motion allowed the sky's change is seen from the top
  s = await open(browser, { data: DATA(), motion: true }); ({ page, tick } = s);
  await entry(s); await set(s, '#q-amt', '100'); await down(s, 260);
  await page.click('#q-go'); await tick(30); a = await at(page);
  const during = await page.$eval('.daily', e => ({ cls: e.className, from: e.dataset.from || '' }));
  await tick(1500); b = await at(page);
  const after = await page.$eval('.daily', e => ({ half: e.classList.contains('is-half'), from: e.dataset.from || '', set: e.style.getPropertyValue('--set') }));
  ok(a.y === 0 && a.card >= 0 && b.y === 0 && after.half && !after.from && Math.abs(+after.set - .516) < .001 && b.left === '₹242' && !s.errs.length, 'with motion on, the page is at the top while the sky turns to afternoon', [a, during, b, after, s.errs]);
  await s.ctx.close();

  console.log('B. The card hint');
  const CARDS = (cap, more) => DATA(d => { d.core.cards.push(Object.assign({}, d.core.cards[0], { id: 'c3', name: 'Everyday card', last: '9123' }));
    d.core.rules = [{ id: 'dinner', k: 'c1', name: 'Dining', kw: ['dinner'], pct: 5 }];
    d.core.x.tools = { rewards: [{ card: 'c1', rate: 5, cap, cat: '' }].concat(more || []) }; });   // this month ₹960 went on c1, so ₹48 of its cashback is used
  s = await open(browser, { data: CARDS(500), h: 760 }); ({ page, tick } = s);
  await entry(s); await set(s, '#q-note', 'Dinner');
  ok(/^Best card for this: Cashback card\. ?Use it$/.test(await hint(page)), 'with cashback still to earn, the keyword names its card before an amount is typed', await hint(page));
  await set(s, '#q-amt', '1000');
  ok(/^Best estimated reward · Cashback card · ₹50 ?Use it$/.test(await hint(page)), 'with an amount the estimate takes over: 5% of ₹1,000', await hint(page));
  await set(s, '#q-amt', ''); await set(s, '#q-note', 'Dinner 1000');
  ok(/^Best estimated reward · Cashback card · ₹50/.test(await hint(page)), 'the same for a spend typed in words', await hint(page));
  await page.click('#q-hint [data-act=btcard]'); await tick(350);
  ok(await sheetTitle(page) === 'Card optimiser' && await page.inputValue('#bt-purchase') === '1000' && await page.$eval('#bt-category', e => e.value) === 'food' && /Cashback card\s*₹50\s*Best estimated reward/.test(await txt(page, '#bt-ranks .bt-box')), 'Card optimiser opens on the same amount and category, and agrees', [await page.inputValue('#bt-purchase'), await txt(page, '#bt-ranks .bt-box')]);
  await shut(s);
  await set(s, '#q-note', 'Dinner'); await page.click('#q-pay [data-m=card]'); await tick(150);
  ok(await page.$eval('#q-pay [data-k=c1]', e => e.getAttribute('aria-pressed')) === 'true', 'choosing Card picks the suggested one when none was chosen');
  await page.click('#q-pay [data-k=c3]'); await tick(100); await set(s, '#q-amt', '250');
  ok(await page.$eval('#q-pay [data-k=c3]', e => e.getAttribute('aria-pressed')) === 'true' && /Cashback card · ₹12\.5 ?Use it$/.test(await hint(page)), 'a card chosen by hand stays chosen, and the hint still offers the better one', await hint(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // the month's cashback on that card is used up
  s = await open(browser, { data: CARDS(40, [{ card: 'c3', rate: 2, cap: 100, cat: '' }]), h: 760 }); ({ page, tick } = s);
  await entry(s); await set(s, '#q-note', 'Dinner');
  ok(await hint(page) === '', 'with the card’s cashback used up, the keyword says nothing before an amount', await hint(page));
  await set(s, '#q-amt', '1000');
  ok(/^Best estimated reward · Everyday card · ₹20 ?Use it$/.test(await hint(page)), 'with an amount, the card that still earns is named', await hint(page));
  await s.ctx.close();
  s = await open(browser, { data: CARDS(40), h: 760 }); ({ page, tick } = s);
  await entry(s); await set(s, '#q-note', 'Dinner'); await set(s, '#q-amt', '1000');
  ok(await hint(page) === '', 'and when no card earns anything, no card is named', await hint(page));
  await s.ctx.close();
  // no reward rules at all: the keyword works as it always did
  s = await open(browser, { data: DATA(d => { d.core.rules = [{ id: 'dinner', k: 'c1', name: 'Dining', kw: ['dinner'], pct: 5, note: '5% back on dining' }]; }), h: 760 }); ({ page, tick } = s);
  await entry(s); await set(s, '#q-note', 'Dinner'); a = await hint(page); await set(s, '#q-amt', '1000');
  ok(/^Best card for this: Cashback card, 5% back on dining\. ?Use it$/.test(a) && a === await hint(page) && !s.errs.length, 'with no reward rule saved, the keyword hint is as before, with or without an amount', [a, await hint(page)]);
  await s.ctx.close();

  console.log('C. A receipt, at home and in Travel mode');
  const scan = async raw => { await shut(s); await page.evaluate(() => document.querySelector('.home-actions [data-act=btreceipt]').click()); await tick(350); await set(s, '#rc-text', raw); await sact(s, 'review'); };
  const total = () => page.evaluate(() => { const i = document.querySelector('#rc-total'); return i ? { v: i.value, field: i.closest('.field').textContent.replace(/\s+/g, ' ').trim().slice(0, 30), money: !!i.closest('.money'), ask: (document.querySelector('#rc-confirm-unit') || {}).textContent || '', err: (document.querySelector('#s-err') || {}).textContent || '' } : null; });
  s = await open(browser, { data: DATA(d => { d.core.fxr = { AED: 23 }; d.core.x.tools = { travel: 'AED' }; }), h: 760 }); ({ page, tick } = s);
  const r0 = (await items(page, K)).length;
  await scan('Market\nTOTAL ₹50'); a = await total();
  ok(a && a.v === '50' && a.money && !/AED/.test(a.field) && !a.ask, 'in Travel mode a total printed in rupees is read as rupees', a);
  await sact(s, 'next');
  ok(await page.inputValue('#e-amt') === '50', 'and goes to the spend form as ₹50, not multiplied by the rate', await page.inputValue('#e-amt').catch(() => null));
  await sact(s, 'save');
  const got = (await items(page, K)).slice(-1)[0];
  ok((await items(page, K)).length === r0 + 1 && got.a === 50 && !got.fx && (await coreOf(page)).x.tools.travel === 'AED', 'the spend is ₹50 with no foreign amount, and Travel mode stays on', got);
  await scan('TOTAL AED 50'); a = await total();
  ok(a && a.v === '50' && /AED/.test(a.field) && !a.money, 'a total printed in dirhams is reviewed in dirhams', a);
  await set(s, '#rc-total', '₹40+10'); await page.evaluate(() => document.querySelector('#rc-total').blur()); await tick(100); await sact(s, 'next'); a = await total();
  ok(a && a.v === '₹40+10' && /AED/.test(a.err), 'a total typed with the rupee sign in the dirham box is refused, and nothing is converted', a);
  await set(s, '#rc-total', '40+10'); await sact(s, 'next');
  ok(await page.inputValue('#e-amt').catch(() => '') === '1150', 'a sum typed there is worked out in dirhams: 50 at 23 is ₹1,150', await page.inputValue('#e-amt').catch(() => null));
  await scan('Milk INR 50\nTOTAL 50'); a = await total();
  ok(a && a.v === '' && /AED/.test(a.ask), 'a total with no currency, on a receipt that names another, has to be checked', a);
  await scan('Rice 20\nTOTAL 50INR'); a = await total();
  ok(a && a.v === '50' && a.money, 'a currency written straight after the figure is read too', a);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DATA(), h: 760 }); ({ page, tick } = s);
  await scan('Stores\nTOTAL 120'); a = await total();
  ok(a && a.v === '120' && a.money, 'at home a plain total is read in rupees', a);
  await set(s, '#rc-total', '₹100+20'); await page.evaluate(() => document.querySelector('#rc-total').dispatchEvent(new FocusEvent('focusout', { bubbles: true }))); await tick(100);
  ok((await total()).v === '120', 'a sum typed with the rupee sign is worked out when the box is left', await total());
  await set(s, '#rc-total', 'AED 100+20'); await page.evaluate(() => document.querySelector('#rc-total').dispatchEvent(new FocusEvent('focusout', { bubbles: true }))); await tick(100); await sact(s, 'next'); a = await total();
  ok(a && a.v === 'AED 100+20' && /INR/.test(a.err), 'one typed with another currency’s name is left as typed and refused', a);
  await scan('Duty Free\nTOTAL $50'); a = await total();
  ok(a && a.v === '' && /INR/.test(a.ask), 'a total printed in dollars is not taken for rupees', a);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. Spending detective');
  // n of the 28 days before the last seven have something recorded: a no-spend check-in on each, and nothing else
  const DAYS = n => DATA(d => { const before = x => x >= '2026-11-06' && x <= '2026-12-03';
    for (const k of Object.keys(d.months)) d.months[k].items = d.months[k].items.filter(i => !before(i.d));
    d.core.checkins = d.core.checkins || {}; for (const k of Object.keys(d.core.checkins)) if (before(k)) delete d.core.checkins[k];
    for (let i = 0; i < n; i++) d.core.checkins['2026-11-' + (20 + i)] = 1; });
  for (const [n, want] of [[6, false], [7, true]]) {
    s = await open(browser, { data: DAYS(n), h: 760 }); ({ page, tick } = s);
    await go(s, 'plan'); await page.evaluate(() => document.querySelector('[data-act=btdetect]').click()); await tick(350);
    const body = await txt(page, '#sheet-body');
    ok(await sheetTitle(page) === 'Spending detective' && body.includes(n + '/28') && /Log more days to compare spending\./.test(body) === !want && !s.errs.length, n + ' recorded days out of 28: ' + (want ? 'weeks are compared' : 'it asks for more days and compares nothing'), body.slice(0, 260));
    await s.ctx.close();
  }

  console.log('E. What’s new');
  const NOTE = /^New in 1\.62\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./;
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.49'; }), h: 760 }); ({ page, tick } = s);
  ok((await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).some(x => NOTE.test(x)), 'someone coming from 1.49 is told on Home what is new');
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.62' && (await page.$$('#wn-51 li')).length === 3 && (await page.$$eval('#wn-50 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Back to what is left|Receipts in Travel mode|Card hints that agree|Spending detective waits a week' && await page.$('#wn-49') === null,
    'What’s new lists the four things of 1.50 under this version’s, and does not repeat 1.49', await page.$$eval('#wn-50 li .row-title', e => e.map(x => x.textContent)));
  await page.click('#sheet [data-sact=ok]'); await tick(300);
  ok((await coreOf(page)).ver === '1.62' && (await callouts(page)).indexOf('New in 1.62') < 0, 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.48'; }), h: 760 }); ({ page, tick } = s);
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-list li')).length === 26 && (await page.$$('#wn-51 li')).length === 3 && (await page.$$('#wn-50 li')).length === 4 && (await page.$$('#wn-49 li')).length === 7 && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).slice(0, 3).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49' && await page.$('#wn-48') === null, 'someone coming from 1.48 also gets what 1.49 brought', await page.$$eval('.wn-h', e => e.map(x => x.textContent)));
  await shut(s);
  await page.click('#bar-set'); await tick(300);
  ok(/Uruppika 1\.62/.test(await txt(page, '#view')) && !s.errs.length, 'Settings says the version', (await txt(page, '#view')).match(/Uruppika \d\.\d+/));
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.48'; d.core.lang = lang; }), w: 320, h: 760 }); ({ page, tick } = s);
    const note = (await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).filter(x => /1\.62/.test(x)).join(' ');
    if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) { await page.click('#review-box summary'); await tick(200); }
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-list'), wn49 = await txt(page, '#wn-49'), head = (await page.$$eval('.wn-h', e => e.map(x => x.textContent)))[0];
    ok(/1\.62/.test(note) && !latin(note).length && !latin(wn).length && wn.length > 150 && !latin(wn49).length && /1\.51/.test(head) && !latin(head).length && await overflow(page) <= 0 && !s.errs.length,
      lang + ' at 320: the note on Home and What’s new are in the language, and nothing is too wide', [latin(note + ' ' + wn + ' ' + wn49 + ' ' + head), await overflow(page), s.errs]);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
