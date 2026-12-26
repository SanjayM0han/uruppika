// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.48: what a spend leaves before it is logged, ten money tools, and a receipt read on the phone.
//  - the balance forecast: a bill that leaves on payday no longer stops Home, and the first shortfall is told with the day's lowest point
//  - a sideways swipe that starts on a spend still moves between tabs; holding a spend still opens its quick sheet
//  - the preview on Home, and Another day
//  - the tools: flexible limits, making up an overspent day, travel amounts, refunds to follow, an account set right, round-ups, card rewards
//  - what they save comes back after a restart and from a backup, and what is not theirs is dropped
//  - a receipt is read from its text and from a photo, on the phone, with nothing sent anywhere
//  - What's new, the shortcut on the app's icon, and the other languages
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-10T14:30:00+05:30').getTime();   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [], out = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  page.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) out.push(r.url()); });
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, folded: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(a => { const st = window.__st; if (a.receipt) window.__nv.receipt = a.receipt; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; for (const n in a.raw || {}) st.files[n] = a.raw[n]; if (a.action) st.action = a.action; window.__persist(); }, { raw: opts.raw || null, receipt: opts.receipt || '', action: opts.action || '' });
  if (!opts.real) await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => opts.real ? page.waitForTimeout(ms) : page.clock.runFor(ms);
  await tick(900);
  return { ctx, page, errs, out, tick };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const sheetText = page => page.evaluate(() => { const s = document.querySelector('#sheet'); if (s.hidden) return ''; const out = [], w = document.createTreeWalker(document.querySelector('#sheet-body'), NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { if (n.parentElement.closest('[hidden], option, svg, script, style')) continue; const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) out.push(t); } return out.join(' '); });
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const status = async page => (await page.evaluate(() => window.__st.status || '')).split('\n');
const callouts = page => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const hero = page => page.$eval('#view .daily', e => e.innerText.replace(/\s+/g, ' ').trim());
const preview = page => page.$eval('#q-preview', e => e.hidden ? '' : e.innerText.replace(/\s+/g, ' ').trim());
const tabNow = page => page.evaluate(() => (location.hash || '#home').slice(1));
const go = async (s, t) => { await s.page.evaluate(t => { location.hash = t; }, t); await s.tick(400); };
const act = async (s, a) => { await s.page.evaluate(a => document.querySelector('#view [data-act="' + a + '"]').click(), a); await s.tick(400); };
const sact = async (s, a, v) => { await s.page.evaluate(([a, v]) => document.querySelector('#sheet [data-sact="' + a + '"]' + (v != null ? '[data-v="' + v + '"]' : '')).click(), [a, v]); await s.tick(400); };
const fill = async (s, sel, v) => {
  if (sel === '#q-amt' && await s.page.$('#spend-editor[hidden]')) await s.page.click('[data-act=entry]');
  await s.page.fill(sel, String(v)); await s.tick(200); };
const shut = async s => { if (await s.page.$eval('#sheet', e => !e.hidden)) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android|JPEG|PNG|MB|\b[A-Z]{3}\b/g, ' ').match(/[A-Za-z]{3,}/g) || []);
// One finger: each step is [kind, right, down] from the middle of the element.
const touch = (page, sel, steps) => page.evaluate(([sel, steps]) => {
  const target = document.querySelector(sel); if (!target) return false;
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = target.getBoundingClientRect(), x0 = r.left + Math.min(r.width / 2, 120), y0 = r.top + r.height / 2;
  for (const [type, dx, dy] of steps) { const up = type === 'touchend', f = new Touch({ identifier: 7, target, clientX: x0 + dx, clientY: y0 + dy });
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: up ? [] : [f], changedTouches: [f] })); }
  return true; }, [sel, steps]);
const swipe = (page, sel, dx) => touch(page, sel, [['touchstart', 0, 0], ['touchmove', dx / 2, 0], ['touchmove', dx, 0], ['touchend', dx, 0]]);
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.58'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
// one account that the salary comes into and the bills leave from, with nothing else moving it
const ONE = f => DATA(d => { const k = Object.keys(d.core.accts)[0]; for (const o in d.core.accts) if (o !== k) delete d.core.accts[o];
  d.core.acct = k; d.core.x.salAc = k; d.core.accts[k].b = 12000; d.core.daily = 300; for (const c in d.core.cycles) d.core.cycles[c].daily = 300;
  d.core.goals.forEach(g => { delete g.day; }); d.core.cards = []; d.core.x.subs = []; d.core.bills = []; if (f) f(d); });
const RECEIPT = 'SREE MURUGAN STORES\nChinnakada, Kollam\nInvoice 4471 Date 08/12/2026\nRice 5kg 312.00\nCoconut oil 1L 245.00\nTea powder 250g 98.00\nSub Total 655.00\nCGST 2.5% 16.38\nSGST 2.5% 16.38\nGRAND TOTAL 687.76\nCash 700.00\nChange 12.24';

(async () => {
  const browser = await chromium.launch();
  let s, page, tick, c;

  console.log('A. The balance forecast');
  // the rent leaves on payday, from the account the salary comes into, and there is less in it than the rent
  s = await open(browser, { data: ONE(d => { d.core.bills = [{ id: 'rent1', name: 'Rent', amount: 9000, day: d.core.payday, paid: { '2026-12': 1 } }]; }) }); ({ page, tick } = s);
  let home = await txt(page, '#view');
  ok(await page.$('#view .hero-num') !== null && !s.errs.length, 'a bill that leaves on payday, with less in the account than the bill: Home opens, with no script error', s.errs);
  ok(/runs short on Fri 1 Jan\s*With what is due by then and your daily money, it goes down to −₹3,742\. Add ₹3,742 before then\./.test(home), 'and it says the account runs short that day, by what the rent takes before the salary is in', (home.match(/[^.]*runs short[^.]*\.[^.]*\./) || [''])[0]);
  await go(s, 'plan');
  ok(/Balance forecast\s*Runs short on Fri 1 Jan/.test(await txt(page, '#view')), 'Tools says the same');
  await act(s, 'forecast');
  ok(/Short by ₹3,742/.test(await sheetText(page)) && /It first runs short on Fri 1 Jan\. It is then at −₹3,742\./.test(await sheetText(page)) && !s.errs.length, 'and so does the forecast itself', (await sheetText(page)).slice(0, 160));
  await s.ctx.close();
  // two payments leave on the same day, and the first of them alone is more than the account holds
  s = await open(browser, { data: ONE(d => { d.core.bills = [{ id: 'b1', name: 'Home loan', amount: 8000, day: 25, paid: {} }, { id: 'b2', name: 'Chitty', amount: 5000, day: 25, paid: {} }]; }) }); ({ page, tick } = s);
  home = await txt(page, '#view');
  // 12,000, less what is left of today's 300 (142), less 300 a day for the fifteen days after: 7,358. Then 8,000 and 5,000 leave.
  ok(/runs short on Fri 25 Dec\s*With what is due by then and your daily money, it goes down to −₹5,642\. Add ₹5,642 before then\./.test(home), 'two payments on one day: the warning gives what the account is down to after both, which is what has to be added', (home.match(/[^.]*runs short[^.]*\.[^.]*\./) || [''])[0]);
  await go(s, 'plan'); await act(s, 'forecast');
  const fc = await sheetText(page);
  ok(/Home loan Fri 25 Dec, leaves −₹642 ₹8,000/.test(fc) && /Chitty Fri 25 Dec, leaves −₹5,642 ₹5,000/.test(fc) && !s.errs.length, 'the forecast lists both, with what each leaves', fc.slice(0, 300));
  await s.ctx.close();

  console.log('B. Swiping and holding on a spend');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'spends');
  await swipe(page, '#view button.row[data-act="edit"][data-id]', -150); await tick(600);
  ok(await tabNow(page) === 'bills' && await sheetTitle(page) === '', 'a swipe to the left that starts on a spend goes to the next tab, and opens nothing', [await tabNow(page), await sheetTitle(page)]);
  await go(s, 'spends');
  await swipe(page, '#view button.row[data-act="edit"][data-id]', 150); await tick(600);
  ok(await tabNow(page) === 'home' && await sheetTitle(page) === '', 'a swipe to the right goes to the tab before', [await tabNow(page), await sheetTitle(page)]);
  await go(s, 'spends');
  const plain = await page.evaluate(() => { const f = window.__st.files, ids = new Set(); for (const k in f) if (/^m-/.test(k)) JSON.parse(f[k]).items.forEach(i => { if (!i.o && !i.h) ids.add(i.id); }); const r = [...document.querySelectorAll('#view button.row[data-act="edit"][data-id]')].find(r => ids.has(r.dataset.id)); r.id = 'held-row'; return r.dataset.id; });
  await touch(page, '#held-row', [['touchstart', 0, 0]]); await tick(520); await touch(page, '#held-row', [['touchend', 0, 0]]); await tick(400);
  ok((await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim()))).join('|') === 'Log it again today|Track a refund|Edit|Delete', 'holding a spend opens its quick sheet, which now also offers Track a refund', await page.$$eval('#sheet-body .btn', e => e.map(x => x.textContent.trim())));
  await sact(s, 'track');
  ok(await sheetTitle(page) === 'Track a refund' && await page.$eval('#bt-return', e => +e.value) > 0 && await page.$eval('#bt-merchant', e => e.value.length) > 0, 'Track a refund opens with the spend’s name and amount', await sheetTitle(page));
  await sact(s, 'save');
  c = await coreOf(page);
  ok(c.x.tools.returns.length === 1 && c.x.tools.returns[0].source === plain && await sheetTitle(page) === 'Pending refunds' && !s.errs.length, 'and saving it keeps the refund, tied to that spend', c.x.tools.returns);
  await s.ctx.close();

  console.log('C. What a spend leaves, before it is logged');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  ok(await preview(page) === '', 'nothing is shown until an amount is typed');
  await fill(s, '#q-amt', '100'); await fill(s, '#q-note', 'Lunch');
  ok(/^After logging ₹100 ₹242 left today Another day Left to spend until payday ₹[\d,]+$/.test(await preview(page)), 'an amount within the limit: what it costs, what is left today, and what is left until payday', await preview(page));
  await fill(s, '#q-amt', '900');
  ok(/^After logging ₹900 ₹558 over today Another day/.test(await preview(page)) && await page.$eval('#q-day', e => e.classList.contains('short')), 'an amount over the limit says by how much', await preview(page));
  await fill(s, '#q-amt', '450+450');
  ok(/^After logging ₹900 /.test(await preview(page)), 'a sum is worked out', await preview(page));
  await page.click('#q-other-day'); await tick(400);
  ok(await sheetTitle(page) === 'Add a spend' && await page.$eval('#e-date', e => e.value) === '2026-12-09' && await page.$eval('#e-amt', e => +e.value) === 900, 'Another day opens the form at yesterday with the amount typed', [await sheetTitle(page), await page.$eval('#e-date', e => e.value).catch(() => '')]);
  await shut(s);
  ok(['450+450', '900'].includes(await page.$eval('#q-amt', e => e.value)) && /^After logging ₹900 /.test(await preview(page)), 'closing it leaves what was typed on Home', await page.$eval('#q-amt', e => e.value));
  await fill(s, '#q-amt', '');
  ok(await preview(page) === '', 'and it goes when the amount is cleared');
  await fill(s, '#q-amt', '100');
  await page.click('#bar-hide'); await tick(300);
  ok(await preview(page) === '', 'with amounts hidden the preview is not shown', await preview(page));
  await page.click('#bar-hide'); await tick(300);
  ok(!s.errs.length, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('D. Flexible limits, and making up a day that went over');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btweek'); await fill(s, '#bt-weekend', 800);
  ok(/Weekdays ₹387\.5 Weekends ₹800 Total until payday ₹11,000/.test(await sheetText(page)), 'a weekend limit of 800: weekdays share the rest, and the total until payday stays the same', (await sheetText(page)).slice(0, 220));
  await page.click('#bt-week-save'); await tick(500);
  c = await coreOf(page); let fl = c.x.tools.flexible, ks = Object.keys(fl).sort();
  ok(ks.length === 22 && ks[0] === '2026-12-10' && ks[21] === '2026-12-31' && fl['2026-12-12'] === 800 && fl['2026-12-13'] === 800 && fl['2026-12-10'] === 387.5 && Math.abs(ks.reduce((a, k) => a + fl[k], 0) - 11000) < 0.01, 'every day until payday has its limit, and they add up to what they did', [ks.length, ks[0], ks[21]]);
  await go(s, 'home');
  ok(/₹229\.5 Left today ₹158 spent of ₹387\.5/.test(await hero(page)), 'Home works from today’s limit', await hero(page));
  let st = await status(page);
  ok(st.includes('daily=387.5') && st.includes('standard=500') && st.includes('planned=2026-12-12|800') && st.filter(l => /^planned=/.test(l)).length === 22, 'the widget is told the usual limit and each day’s own', st.filter(l => /^(daily|standard)=/.test(l)));
  await page.reload(); await page.waitForTimeout(250); await tick(900);
  ok(/₹158 spent of ₹387\.5/.test(await hero(page)) && Object.keys((await coreOf(page)).x.tools.flexible).length === 22, 'it is still so after the app is opened again');
  await page.click('#view .daily [data-act=btday]'); await tick(400);
  ok(await sheetTitle(page) === 'Daily breakdown' && /Daily limit ₹387\.5 Spent today ₹158 Left today ₹229\.5/.test(await sheetText(page)), 'the line on the card opens the day in figures', (await sheetText(page)).slice(0, 120));
  await shut(s);
  await touch(page, '#view .daily .hero-num', [['touchstart', 0, 0]]); await tick(520); await touch(page, '#view .daily .hero-num', [['touchend', 0, 0]]); await tick(400);
  ok(await sheetTitle(page) === 'Daily breakdown', 'and so does holding the card', await sheetTitle(page));
  await shut(s);
  await act(s, 'limit');
  ok(/Saving ends flexible limits and recovery\./.test(await sheetText(page)), 'Change limit warns that saving ends the plan');
  await fill(s, '#l-amt', 450); await sact(s, 'save');
  c = await coreOf(page); st = await status(page);
  ok(Object.keys(c.x.tools.flexible).length === 0 && /₹158 spent of ₹450/.test(await hero(page)) && st.includes('daily=450') && !st.some(l => /^(standard|planned)=/.test(l)), 'a new daily limit ends it, on Home and on the widget', await hero(page));
  ok(!s.errs.length, 'no script errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btrecover');
  ok(/Over today ₹0 You are within today’s limit\./.test(await sheetText(page)), 'within the limit there is nothing to make up', await sheetText(page));
  await shut(s); await go(s, 'home');
  await fill(s, '#q-amt', '900'); await fill(s, '#q-note', 'Shoes'); await page.click('#q-go'); await tick(500);
  await go(s, 'plan'); await act(s, 'btrecover');
  ok(/Over today ₹558/.test(await sheetText(page)) && /Fri 11 Dec ₹314 Sat 12 Dec ₹314 Sun 13 Dec ₹314/.test(await sheetText(page)), '558 over: three days at 314 are offered first', (await sheetText(page)).slice(0, 260));
  await sact(s, 'days', 5);
  ok(/Fri 11 Dec ₹388\.4 .* Tue 15 Dec ₹388\.4/.test(await sheetText(page)), 'or five days at 388.40');
  await sact(s, 'apply');
  c = await coreOf(page); const cuts = c.x.tools.cuts;
  ok(Object.keys(cuts).sort().join() === '2026-12-11,2026-12-12,2026-12-13,2026-12-14,2026-12-15' && Math.abs(Object.values(cuts).reduce((a, b) => a + b, 0) - 558) < 0.001 && c.x.tools.over === 558 && c.x.tools.start === '2026-12-11', 'the five days after today are lowered by exactly what today went over', cuts);
  await act(s, 'btrecover');
  ok(/Original overage ₹558 Recovered on completed days ₹0 Normal limits resume Wed 16 Dec/.test(await sheetText(page)), 'the tool then shows the plan under way', (await sheetText(page)).slice(0, 200));
  await shut(s); await act(s, 'btweek');
  ok(/Finish or stop recovery first\./.test(await sheetText(page)), 'flexible limits wait until it is finished or stopped');
  await shut(s);
  const kept = await files(page); await s.ctx.close();
  s = await open(browser, { raw: kept, now: NOW + 86400000 }); ({ page, tick } = s);
  st = await status(page);
  ok(/₹388\.4 Left today ₹0 spent of ₹388\.4/.test(await hero(page)) && st.includes('daily=388.4') && st.includes('standard=500'), 'the next day opens on the lowered limit', await hero(page));
  await go(s, 'plan'); await act(s, 'btrecover'); await sact(s, 'stop');
  c = await coreOf(page);
  ok(!Object.keys(c.x.tools.cuts).some(k => k >= '2026-12-11') && c.x.tools.over === 0, 'Stop recovery puts the usual limit back from today', c.x.tools.cuts);
  await go(s, 'home');
  ok(/₹0 spent of ₹500/.test(await hero(page)) && !s.errs.length, 'and Home shows it', await hero(page));
  await s.ctx.close();

  console.log('E. Travel mode');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'bttravel'); await page.selectOption('#bt-cur', 'AED'); await tick(200);
  await sact(s, 'save');
  ok(await page.$eval('#s-err', e => e.textContent.trim()) === 'Enter an exchange rate.', 'a rate has to be given');
  await fill(s, '#bt-rate', '22.8');
  ok(/AED 10 = ₹228/.test(await sheetText(page)), 'the sheet shows what ten of the currency comes to', (await sheetText(page)).slice(-80));
  await sact(s, 'save'); await go(s, 'home');
  ok(/Travel mode\s*AED → INR/.test(await txt(page, '#view .quick')) && await page.$eval('#q-amt', e => e.getAttribute('aria-label')) === 'Amount in AED', 'Home then takes amounts in that currency, and says so', (await txt(page, '#view .quick')).slice(0, 60));
  await fill(s, '#q-amt', '10'); await fill(s, '#q-note', 'Shawarma');
  ok(/^After logging ₹228 ₹114 left today/.test(await preview(page)), 'the preview is in your own currency', await preview(page));
  await page.click('#q-go'); await tick(500);
  let dec = await items(page, '2026-12'), last = dec[dec.length - 1];
  ok(last.a === 228 && last.fx === 'AED 10' && last.n === 'Shawarma' && /^Logged ₹228\./.test(await toast(page)), 'the spend is saved in rupees, with the amount as it was paid', last);
  await fill(s, '#q-amt', '₹100'); await page.click('#q-go'); await tick(400);
  ok(await toast(page) === 'Use the travel currency shown beside the amount.' && (await items(page, '2026-12')).length === dec.length, 'an amount marked as rupees is not taken for dirhams', await toast(page));
  await go(s, 'plan'); await act(s, 'bttravel'); await sact(s, 'stop');
  ok(await page.$eval('#s-err', e => e.textContent.trim()) === 'Clear the amount on Home first.', 'travel mode is not ended under an amount that is half typed');
  await shut(s); await go(s, 'home'); await fill(s, '#q-amt', ''); await act(s, 'bttravel'); await sact(s, 'stop');
  ok((await coreOf(page)).x.tools.travel === '' && await page.$eval('#q-amt', e => e.getAttribute('aria-label')) === 'Amount in rupees' && !s.errs.length, 'ending it puts Home back in rupees', (await coreOf(page)).x.tools.travel);
  await s.ctx.close();

  console.log('F. Refunds, an account set right, round-ups and card rewards');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btrefunds'); await sact(s, 'add'); await sact(s, 'save');
  ok(await page.$eval('#s-err', e => e.textContent.trim()) === 'Check the name, amount and date.', 'a refund needs a name, an amount and a date');
  await fill(s, '#bt-merchant', 'Amazon'); await fill(s, '#bt-return', '499'); await fill(s, '#bt-date', '2026-12-09'); await sact(s, 'save');
  ok(/Still expected ₹499/.test(await sheetText(page)) && /Amazon ₹499 Overdue Wed 9 Dec/.test(await sheetText(page)), 'the list shows it, with its date as the rest of the app writes dates', (await sheetText(page)).slice(0, 200));
  await shut(s); await go(s, 'home');
  ok((await callouts(page)).some(x => /^Check pending refunds\s*₹499\s*Review$/.test(x)) && (await status(page)).includes('evt=2026-12-09|r|Check pending refunds|0'), 'Home says there is a refund to check, and the phone’s reminders are told without its name or amount', await callouts(page));
  const bal0 = (await coreOf(page)).accts;
  await page.click('#review-box summary');
  await page.click('.callout [data-act=btrefunds]'); await tick(400); await sact(s, 'toggle');
  ok(/Still expected ₹0/.test(await sheetText(page)) && JSON.stringify((await coreOf(page)).accts) === JSON.stringify(bal0), 'marking it received closes the reminder and changes no balance');
  await shut(s); await go(s, 'home');
  ok(!(await callouts(page)).some(x => /Check pending refunds/.test(x)) && !(await status(page)).some(l => /\|r\|/.test(l)), 'and the note leaves Home');

  await go(s, 'plan'); await act(s, 'btcheck');
  const acK = await page.$eval('#bt-bank', e => e.value), was = (await coreOf(page)).accts[acK].b;
  ok(await page.$eval('#bt-confirm', e => e.disabled), 'nothing can be confirmed before a balance is typed');
  await fill(s, '#bt-actual', String(was - 640));
  ok(/Recorded balance ₹21,640 Missing debit ₹640/.test(await sheetText(page)) && /Unlinked UPI spends this month/.test(await sheetText(page)), 'a balance lower than the app’s shows the gap, and the UPI spends that might explain it', (await sheetText(page)).slice(0, 200));
  await fill(s, '#bt-actual', '500-600');
  ok(/Check the amount or calculation\./.test(await sheetText(page)) && await page.$eval('#bt-confirm', e => e.disabled), 'a sum that does not work out is not taken');
  await fill(s, '#bt-actual', String(was - 640)); await page.click('#bt-confirm'); await tick(400);
  ok((await coreOf(page)).accts[acK].b === was - 640 && /^Balance updated\./.test(await toast(page)) && (await items(page, '2026-12')).every(i => i.a !== 640), 'Confirm sets the balance, and adds no spend', (await coreOf(page)).accts[acK].b);
  await page.click('#toast button'); await tick(400);
  ok((await coreOf(page)).accts[acK].b === was, 'Undo puts it back');

  await act(s, 'btround');
  ok(/Round-ups this month ₹37/.test(await sheetText(page)), 'this month’s spends rounded up to the next ten come to 37', (await sheetText(page)).slice(120, 240));
  const g0 = (await coreOf(page)).goals.map(g => g.saved);
  await page.click('#bt-round'); await tick(400);
  c = await coreOf(page);
  ok(c.goals[0].saved === g0[0] + 37 && c.x.tools.rounded.length === 12 && /^Savings recorded\./.test(await toast(page)), 'Record savings adds it to the goal chosen', c.goals.map(g => g.saved));
  await act(s, 'btround');
  ok(/Round-ups this month ₹0/.test(await sheetText(page)) && await page.$eval('#bt-round', e => e.disabled), 'the same spends are not rounded up twice');
  await shut(s);

  await act(s, 'btcard'); await sact(s, 'rule');
  await fill(s, '#bt-percent', '150'); await sact(s, 'save');
  ok(await page.$eval('#s-err', e => e.textContent.trim()) === 'Check the rate and cap.', 'a reward of 150% is refused');
  await fill(s, '#bt-percent', '5'); await fill(s, '#bt-cap', '200'); await sact(s, 'save');
  await fill(s, '#bt-purchase', '1000');
  ok(/₹50 Best estimated reward All categories · 5%/.test(await sheetText(page)), '5% of 1,000 is 50', (await sheetText(page)).slice(100, 260));
  await fill(s, '#bt-purchase', '10000');
  const room = ((await sheetText(page)).match(/Cashback left this month ₹([\d,.]+)/) || [])[1];
  ok(room && +room.replace(/,/g, '') < 200 && +room.replace(/,/g, '') > 0 && new RegExp('₹' + room + ' Best estimated reward').test(await sheetText(page)), '5% of 10,000 is held to what is left of the monthly cap of 200 after this month’s card spends', (await sheetText(page)).slice(100, 260));
  await shut(s);
  ok(!s.errs.length, 'no script errors', s.errs);
  const all = await files(page); await s.ctx.close();

  console.log('G. What the tools save: a backup, and data that is not theirs');
  const saved = JSON.parse(all['core.json']);
  const bk = JSON.stringify({ app: 'till-payday', v: 1, at: NOW, core: saved, months: { '2026-12': JSON.parse(all['m-2026-12.json']) } });
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.evaluate(t => { window.__nv.importText = t; window.TP.onImport(); }, bk); await tick(400);
  ok(await sheetTitle(page) === 'Restore this backup?', 'a backup made with the tools in use is offered for restore', await sheetTitle(page));
  await sact(s, 'go'); await tick(500);
  c = await coreOf(page);
  ok(c.x.tools.returns.length === 1 && c.x.tools.returns[0].name === 'Amazon' && c.x.tools.returns[0].done === true && c.x.tools.rewards.length === 1 && c.x.tools.rewards[0].rate === 5 && c.x.tools.rounded.length === 12 && !s.errs.length, 'restoring it brings back the refund, the reward rule and the round-ups', c.x.tools);
  await s.ctx.close();
  // a backup from before the tools existed, and one whose tools are not what they should be
  s = await open(browser, { data: DATA(d => { delete d.core.x.tools; }) }); ({ page, tick } = s);
  c = await coreOf(page);
  ok(await page.$('#view .hero-num') !== null && !s.errs.length, 'data from 1.47, with nothing from the tools, opens as it did', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.x.tools = { flexible: { '2026-12-11': -5, 'tomorrow': 300, '2026-12-12': 700, '2026-02-30': 100 }, cuts: 'none', over: -1, start: '10/12/2026', travel: 'XYZ', rewards: [{ card: '', rate: 5 }, { card: 'c1', rate: 500 }, 7], returns: [{ id: 'r', name: '', a: 5, d: '2026-12-01' }, { id: 'ok1', name: 'Shop', a: 120, d: '2026-12-20' }, null], rounded: 'x', step: 0 }; }) }); ({ page, tick } = s);
  await fill(s, '#q-amt', '20'); await fill(s, '#q-note', 'Tea'); await page.click('#q-go'); await tick(500);
  c = await coreOf(page);
  ok(JSON.stringify(c.x.tools.flexible) === '{"2026-12-12":700}' && JSON.stringify(c.x.tools.cuts) === '{}' && c.x.tools.over === 0 && c.x.tools.start === '' && c.x.tools.travel === '' && c.x.tools.rewards.length === 0 && c.x.tools.returns.length === 1 && c.x.tools.returns[0].id === 'ok1' && Array.isArray(c.x.tools.rounded) && c.x.tools.step === 10 && !s.errs.length,
    'what is not a date, an amount or a currency is dropped when the data is next saved, and what is sound is kept', c.x.tools);
  ok(/₹178 spent of ₹500/.test(await hero(page)), 'and the app goes on working', await hero(page));
  await s.ctx.close();

  console.log('H. A receipt, read on the phone');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btreceipt');
  ok(/English receipts only\. Your photo stays on this device\. Check every amount before saving\./.test(await sheetText(page)) && (await page.$$eval('#sheet [data-sact]', e => e.map(x => x.textContent.trim()))).join('|') === 'Take photo|Choose photo|Review receipt', 'the sheet says what it reads and where the photo stays', await page.$$eval('#sheet [data-sact]', e => e.map(x => x.textContent.trim())));
  await sact(s, 'review');
  ok(await page.$eval('#s-err', e => e.textContent.trim()) === 'Choose a photo or paste receipt text.', 'with nothing to read it says so');
  await fill(s, '#rc-text', RECEIPT); await sact(s, 'review');
  ok(await sheetTitle(page) === 'Review receipt' && await page.$eval('#rc-name', e => e.value) === 'SREE MURUGAN STORES' && await page.$eval('#rc-day', e => e.value) === '2026-12-08' && await page.$eval('#rc-total', e => +e.value) === 687.76, 'from the text of a receipt: the shop, the date and the grand total, not the subtotal, the tax or the cash given',
    await page.evaluate(() => ['#rc-name', '#rc-day', '#rc-total'].map(q => (document.querySelector(q) || {}).value)));
  ok((await page.$$eval('#sheet details .bt-line span', e => e.map(x => x.textContent))).join('|') === 'Rice 5kg|Coconut oil 1L|Tea powder 250g', 'the things bought are listed to check against', await page.$$eval('#sheet details .bt-line span', e => e.map(x => x.textContent)));
  const n0 = (await items(page, '2026-12')).length;
  await sact(s, 'next');
  ok(await sheetTitle(page) === 'Add a spend' && await page.$eval('#e-amt', e => +e.value) === 687.76 && await page.$eval('#e-date', e => e.value) === '2026-12-08' && (await items(page, '2026-12')).length === n0, 'Continue opens the spend form filled in, and nothing is saved yet', await sheetTitle(page));
  await sact(s, 'save'); await tick(300);
  dec = await items(page, '2026-12'); last = dec.find(i => i.a === 687.76);
  ok(dec.length === n0 + 1 && last && last.d === '2026-12-08' && /murugan/i.test(last.n) && !s.errs.length, 'saving it makes one spend, on the receipt’s date', last);
  await s.ctx.close();
  // a photo, by the way the phone hands one over, with the clock running as on a phone
  const PHOTO = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'files', 'receipt.png')).toString('base64');
  s = await open(browser, { data: DATA(), receipt: PHOTO, real: true }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btreceipt'); await sact(s, 'pick');
  await page.waitForFunction(() => document.querySelector('#sheet-title').textContent.trim() === 'Review receipt' || /Could not|unavailable|Choose a JPEG/.test((document.querySelector('#rc-state') || {}).textContent || ''), null, { timeout: 90000 }).catch(() => {});
  ok(await sheetTitle(page) === 'Review receipt' && await page.$eval('#rc-name', e => e.value) === 'SREE MURUGAN STORES' && await page.$eval('#rc-day', e => e.value) === '2026-12-08' && await page.$eval('#rc-total', e => +e.value) === 687.76, 'from a photo: the reader in the app reads the same shop, date and total',
    [await sheetTitle(page), await page.evaluate(() => ['#rc-name', '#rc-day', '#rc-total', '#rc-state'].map(q => { const e = document.querySelector(q); return e ? (e.value || e.textContent) : null; }))]);
  ok(!s.out.length && fs.existsSync(path.join(ROOT, 'assets', 'receipt-engine.js')) && fs.existsSync(path.join(ROOT, 'assets', 'ocr-license.txt')) && fs.existsSync(path.join(ROOT, 'assets', 'ocr-notice.txt')), 'nothing was asked of the internet, and the reader’s licence and notice are carried with it', s.out);
  ok(await page.evaluate(() => window.__st.files['ph-receipt'] === undefined), 'the photo is not kept once it is read');
  await sact(s, 'text');
  ok(/GRAND TOTAL 687\.76/.test(await page.$eval('#rc-text', e => e.value)), 'the text it read can be looked at and corrected', (await page.$eval('#rc-text', e => e.value)).slice(0, 80));
  ok(!s.errs.length, 'no script errors', s.errs);
  await s.ctx.close();
  // a picture that is not one
  s = await open(browser, { data: DATA(), receipt: 'data:image/jpeg;base64,' + Buffer.from('this is not a picture').toString('base64'), real: true }); ({ page, tick } = s);
  await go(s, 'plan'); await act(s, 'btreceipt'); await sact(s, 'pick'); await page.waitForTimeout(1500);
  ok(await sheetTitle(page) === 'Scan receipt' && /Choose a JPEG or PNG under 16 MB, or paste the text\.|Could not read this photo\. Try a clearer one or paste the text\./.test(await txt(page, '#rc-state')) && await page.$eval('#rc-review', e => !e.disabled) && !s.errs.length, 'a file that is not a picture is turned away in words, and the text can still be pasted', await txt(page, '#rc-state'));
  await s.ctx.close();

  console.log('I. The shortcut on the app’s icon, and What’s new');
  const sc = fs.readFileSync(path.join(ROOT, 'res', 'xml', 'shortcuts.xml'), 'utf8'), strs = fs.readFileSync(path.join(ROOT, 'res', 'values', 'strings.xml'), 'utf8');
  ok(/android:shortcutId="ask"[\s\S]{0,400}android:action="app\.uruppika\.MORE"[\s\S]{0,200}android:value="more"/.test(sc) && !/shortcutId="more"/.test(sc) && /<string name="sc_ask">Quick actions<\/string>/.test(strs), 'the shortcut keeps the id it had as Ask, so one pinned to a home screen goes on working, and is named Quick actions');
  s = await open(browser, { data: DATA(), action: 'more' }); ({ page, tick } = s);
  await tick(600);
  ok(await sheetTitle(page) === 'Shortcuts' && (await page.$$eval('#launch [data-launch]', e => e.map(x => x.dataset.launch))).join() === 'spend,income,bill,scan,receipt,travel,refund,ask', 'opened from it, the app shows its shortcuts, with the receipt reader, travel mode and refunds among them', [await sheetTitle(page), await page.$$eval('#launch [data-launch]', e => e.map(x => x.dataset.launch))]);
  await page.click('#launch [data-launch=receipt]'); await tick(400);
  ok(await sheetTitle(page) === 'Scan receipt' && !s.errs.length, 'and each one opens what it names', await sheetTitle(page));
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.47'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(x => /^New in 1\.58\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(x)), 'someone coming from 1.47 is told on Home what is new', await callouts(page));
  if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) await page.click('#review-box summary');
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.58' && (await page.$$eval('#wn-48 li .row-title', e => e.map(x => x.textContent))).join('|') === 'See what a spend leaves you|Three tools to plan with|Five tools to keep track|Read a receipt with no internet|Travel mode|A bill that leaves on payday|The shortcut on the app’s icon does more' && await page.$('#wn-47') === null,
    'What’s new lists the seven things of 1.48 under this version’s, and does not repeat 1.47', await page.$$eval('#wn-48 li .row-title', e => e.map(x => x.textContent)));
  await sact(s, 'ok').catch(() => {}); await shut(s);
  ok((await coreOf(page)).ver === '1.58' && !(await callouts(page)).some(x => /New in 1\.58/.test(x)), 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.46'; }) }); ({ page, tick } = s);
  if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) await page.click('#review-box summary');
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-47 li')).length === 6 && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).slice(0, 5).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48|Also new in 1.47' && await page.$('#wn-46') === null, 'someone coming from 1.46 also gets what 1.47 brought');
  await shut(s);
  await page.click('[data-nav=settings]'); await tick(300); await page.click('[data-act=support]').catch(() => {}); await tick(400);
  if (await sheetTitle(page) !== 'About and support') { await shut(s); await page.evaluate(() => { const b = [...document.querySelectorAll('[data-act]')].find(x => /About and support/.test(x.textContent)); if (b) b.click(); }); await tick(400); }
  ok(await txt(page, '#sp-lic2') === 'The receipt reader: Tesseract, Apache License 2.0' && await txt(page, '#sp-lic') === 'The QR reader: jsQR, Apache License 2.0', 'About and support names the receipt reader and its licence beside the QR reader', [await sheetTitle(page), await txt(page, '#sp-lic2').catch(() => '')]);
  ok(!s.errs.length, 'no script errors', s.errs);
  await s.ctx.close();

  console.log('J. The other languages');
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.lang = lang; d.core.ver = '1.47'; }) }); ({ page, tick } = s);
    const seen = [];
    const take = async (name, sel) => { const t = await page.evaluate(sel => { const s = document.querySelector('#sheet'); const root = sel ? document.querySelector(sel) : s; const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { if (n.parentElement.closest('[hidden], [data-keep], option, textarea, svg, #leave')) continue; out.push(n.nodeValue); }
      return out.join(' ') + ' ' + [...root.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' '); }, sel || ''); const l = latin(t); if (l.length) seen.push(name + ': ' + [...new Set(l)].slice(0, 8).join(' ')); };
    const note = (await callouts(page)).filter(x => /1\.58/.test(x)).join(' ');
    if (await page.$('#review-box:not([open]) [data-act=whatsnew]')) await page.click('#review-box summary');
    await page.click('[data-act=whatsnew]'); await tick(300); await take('what is new');
    const wn = (await page.$$('#wn-list li')).length; await shut(s);
    await fill(s, '#q-amt', '900'); await take('the preview', '#q-preview'); await page.click('#q-go'); await tick(500);
    const tst = await toast(page);
    await page.click('#view .daily [data-act=btday]'); await tick(400); await take('the day in figures'); await shut(s);
    await go(s, 'plan');
    await act(s, 'btrecover'); await take('recovery offered'); await sact(s, 'apply'); await act(s, 'btrecover'); await take('recovery under way'); await sact(s, 'stop');
    await act(s, 'btweek'); await take('flexible limits'); await fill(s, '#bt-weekend', 99999); await take('flexible limits, too much'); await shut(s);
    await act(s, 'btdelay'); await take('salary delay'); await shut(s);
    await act(s, 'btcard'); await take('card optimiser'); await sact(s, 'rule'); await take('reward rule'); await fill(s, '#bt-percent', '900'); await sact(s, 'save'); await take('reward rule, refused'); await shut(s);
    await act(s, 'btround'); await take('round-ups'); await shut(s);
    await act(s, 'btreceipt'); await take('receipt'); await sact(s, 'review'); await take('receipt, nothing to read'); await fill(s, '#rc-text', 'Shop\nTea 20.00\nTOTAL 20.00'); await sact(s, 'review'); await take('receipt read'); await shut(s);
    await act(s, 'btrefunds'); await take('refunds'); await sact(s, 'add'); await take('a refund'); await sact(s, 'save'); await take('a refund, refused'); await fill(s, '#bt-merchant', 'Amazon'); await fill(s, '#bt-return', '499'); await fill(s, '#bt-date', '2026-12-09'); await sact(s, 'save'); await take('refunds, one waiting'); await shut(s);
    await act(s, 'btcheck'); await take('reconcile'); await fill(s, '#bt-actual', '100'); await take('reconcile, a gap'); await shut(s);
    await act(s, 'btdetect'); await take('detective'); await shut(s);
    await act(s, 'bttravel'); await take('travel mode'); await sact(s, 'save'); await take('travel mode, no rate'); await page.selectOption('#bt-cur', 'AED'); await fill(s, '#bt-rate', '22.8'); await sact(s, 'save');
    await go(s, 'home'); await take('Home in travel mode, the line', '.bt-travel'); await take('Home in travel mode, the amount', '#view .quick .money');
    await act(s, 'limit'); await take('change limit'); await shut(s);
    ok(!latin(note).length && note.length > 20 && wn === 17 && !latin(tst).length, lang + ': the note on Home, What’s new and the line that confirms a spend are in the language', [note.slice(0, 60), wn, tst]);
    ok(!seen.length, lang + ': nothing of the new tools is left in English, in ' + 28 + ' states of them', seen.slice(0, 12));
    ok(!s.errs.length, lang + ': no script errors', s.errs);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
