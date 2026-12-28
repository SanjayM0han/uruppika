// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.64: what a scan of 1.60 for bugs found, put right.
//  - a bill left unpaid stays overdue when the month changes, until it is marked paid; nothing turns overdue on the day of the update,
//    on the day a bill is added, or on the day its date is set
//  - repeating spends that fell due while a sheet was open are added when the sheet closes
//  - with amounts hidden, "Report for any dates" opens without them and "What if" does not write the salary into its box
//  - the two larger text sizes on a 320 px phone: nothing wider than the screen, seven days in a row at 40 px, the bar's title whole
//  - a long name keeps its Salary tag, and a notice that names something long stays inside the screen
//  - an amount with a digit too many is asked about once; a thousand billion is not an amount; a broken bank message adds nothing
//  - someone coming from 1.60 is told once
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const ist = s => Date.parse(s + '+05:30');
const NOW = ist('2026-12-10T14:30:00');   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.w || 360, height: opts.h || 760 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, folded: true, theme: 'light' }, opts.mock || {}));
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(opts.at || NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => page.clock.runFor(ms);
  await tick(900);
  const s = { ctx, page, errs, tick };
  // the app closed and opened again on another day: what was saved is what it starts from
  s.reopen = async when => { await page.clock.setSystemTime(new Date(ist(when))); await page.reload(); await page.waitForTimeout(250); await tick(900); };
  // the app left open and come back to on another day
  s.comeBack = async when => { for (;;) { const left = ist(when) - await page.evaluate(() => Date.now()); if (left <= 0) break; await page.clock.fastForward(Math.min(left, 15 * 86400000)); } await page.evaluate(() => window.TP.onResume()); await tick(700); };
  return s;
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const callouts = page => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const shut = async s => { for (let i = 0; i < 3 && await s.page.$eval('#sheet', e => !e.hidden); i++) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const set = async (s, sel, v) => { await s.page.fill(sel, v); await s.tick(150); };
const sact = async (s, a, v) => { const hit = await s.page.evaluate(([a, v]) => { const b = [...document.querySelectorAll('#sheet [data-sact="' + a + '"]')].find(x => v === undefined || x.dataset.v === v || x.dataset.id === v); if (b) b.click(); return !!b; }, [a, v]); await s.tick(350); return hit; };
// a day of the month, tapped in a form's grid of days
const pick = async (s, id, n) => { await s.page.evaluate(([id, n]) => { const b = [...document.querySelectorAll('#' + id + '-g button')].find(x => x.textContent.trim() === String(n)); b.click(); }, [id, n]); await s.tick(200); };
const tab = async (s, t) => { await shut(s); await s.page.click('a[data-tab=' + t + ']'); await s.tick(350); };
const act = async (s, a) => { await shut(s); await s.page.evaluate(a => { const x = document.createElement('button'); x.dataset.act = a; x.hidden = true; document.querySelector('#view').appendChild(x); x.click(); x.remove(); }, a); await s.tick(400); };
// a bill's row on the Bills tab: its line under the name, the line about the loan where there is one, and whether it can be marked paid
const bill = (page, name) => page.evaluate(name => { const li = [...document.querySelectorAll('#view li')].find(l => { const t = l.querySelector('.row-title'); return t && t.textContent.trim() === name && l.querySelector('[data-act=editbill],[data-act=editsub]'); }); if (!li) return null;
  const metas = [...li.querySelectorAll('.row-meta')].map(m => m.textContent.replace(/\s+/g, ' ').trim()), at = metas.findIndex(m => /^(Overdue|Due|Paid|Next|No due)/.test(m)); const b = li.querySelector('[data-act=paybill]');
  return { due: at < 0 ? '' : metas[at], more: metas.filter((m, i) => i !== at).join(' | '), late: !!li.querySelector('.row-meta.late'), pay: b ? b.dataset.id : '' }; }, name);
const billOf = async (page, name) => (await coreOf(page)).bills.find(b => b.name === name);
const payRow = async (s, name) => { const b = await bill(s.page, name); await s.page.click('#view [data-act=paybill][data-id="' + b.pay + '"]'); await s.tick(400); };
const status = page => page.evaluate(() => String(window.__st.status || ''));

// The made-up person of the sweep: salary 32,000 on the 1st; Bike EMI 2,400 on the 12th with 14 payments left, Broadband 600 on the 18th, Gym 1,000 on the 25th.
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.64'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('1. An unpaid bill stays overdue when the month changes');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  let c = await coreOf(page);
  ok(c.bills.length >= 3 && c.bills.every(b => b.s0 === '2026-12'), 'bills from before this version get the month they count from when it first runs', c.bills.map(b => b.name + ' ' + b.s0));
  await tab(s, 'bills');
  let emi = await bill(page, 'Bike EMI');
  ok(emi && /^Due in 2 days, 12 Dec$/.test(emi.due) && /14 payments, to Jan 2028/.test(emi.more) && !emi.late, 'on 10 December the EMI is due in two days and the loan ends in January 2028', emi);
  await s.reopen('2026-12-31T09:00:00'); await tab(s, 'bills');
  emi = await bill(page, 'Bike EMI');
  ok(emi && emi.due === 'Overdue by 19 days' && emi.late && /to Jan 2028/.test(emi.more), 'on 31 December it is overdue by 19 days', emi);
  await s.reopen('2027-01-01T09:00:00'); await tab(s, 'bills');
  emi = await bill(page, 'Bike EMI'); const bb = await bill(page, 'Broadband'), gym = await bill(page, 'Gym');
  ok(emi && emi.due === 'Overdue by 20 days' && emi.late && /14 payments, to Jan 2028/.test(emi.more), 'on 1 January it is still overdue, by 20 days, and the loan still ends in January 2028', emi);
  ok(bb && bb.due === 'Overdue by 14 days' && gym && gym.due === 'Overdue by 7 days', 'so are the broadband bill and the gym', [bb, gym]);
  ok(/due=2026-12-12\|2400\|Bike EMI/.test(await status(page)), 'the phone is told the date that went by, so the morning reminder says overdue', (await status(page)).split('\n').filter(l => /^due=/.test(l)));
  await tab(s, 'home');
  ok(/Bike EMI[^|]*Overdue/i.test((await page.$eval('#view', e => e.innerText)).replace(/\s+/g, ' ')), 'Home says so too');
  await tab(s, 'bills'); await payRow(s, 'Bike EMI');
  let b = await billOf(page, 'Bike EMI'); emi = await bill(page, 'Bike EMI');
  ok(await toast(page) === 'Bike EMI marked paid.Undo' && b.paid['2026-12'] === 1 && !b.paid['2027-01'] && b.left === 13, 'marking it paid settles December, and one payment fewer is left', [await toast(page), b.paid, b.left]);
  ok(emi && emi.due === 'Due in 11 days, 12 Jan' && !emi.late && /13 payments, to Jan 2028/.test(emi.more) && emi.pay, 'January’s instalment is then due on the 12th, and can be marked in its turn', emi);
  await page.click('#toast button'); await tick(400);
  b = await billOf(page, 'Bike EMI'); emi = await bill(page, 'Bike EMI');
  ok(!b.paid['2026-12'] && b.left === 14 && emi.due === 'Overdue by 20 days', 'Undo puts it back', [b.paid, b.left, emi]);
  await payRow(s, 'Bike EMI'); await payRow(s, 'Bike EMI');
  b = await billOf(page, 'Bike EMI'); emi = await bill(page, 'Bike EMI');
  ok(b.paid['2026-12'] === 1 && b.paid['2027-01'] === 1 && b.left === 12 && emi.due === 'Paid. Next on 12 Feb' && !emi.pay, 'paid twice, both months are settled and the next is in February', [b.paid, b.left, emi]);

  // the form's "Already paid for January" lets the instalment that was carried over go
  await page.evaluate(() => { const li = [...document.querySelectorAll('#view li')].find(l => l.querySelector('.row-title') && l.querySelector('.row-title').textContent.trim() === 'Gym' && l.querySelector('[data-act=editbill],[data-act=editsub]')); li.querySelector('[data-act=editbill],[data-act=editsub]').click(); }); await tick(400);
  if (await page.$('#sheet [data-sact=open]')) { await sact(s, 'open'); }
  const box = await page.$('#b-paid') ? '#b-paid' : '#u-paid';
  ok(await page.$eval(box, e => !e.checked) && /January/.test(await page.$eval(box, e => e.closest('label').textContent)), 'the form asks about January, and it is not ticked', await sheetTitle(page));
  await page.check(box); await sact(s, 'save');
  const g = await bill(page, 'Gym');
  ok(g && g.due === 'Paid. Next on 25 Feb' && !g.late, 'ticking it there drops what was carried over', g);

  // a bill added today, and a date set today, never make last month overdue
  await act(s, 'addbill'); await set(s, '#b-name', 'Newspaper'); await set(s, '#b-amt', '250'); await pick(s, 'b-day', 20); await sact(s, 'save');
  let np = await bill(page, 'Newspaper');
  ok(np && np.due === 'Due in 19 days, 20 Jan' && (await billOf(page, 'Newspaper')).s0 === '2027-01', 'a bill added on 1 January is due on the 20th, not overdue since December', np);
  await s.reopen('2027-02-01T09:00:00'); await tab(s, 'bills');
  np = await bill(page, 'Newspaper'); const bb2 = await bill(page, 'Broadband');
  ok(np && np.due === 'Overdue by 12 days' && np.late, 'left unpaid in January, it is overdue on 1 February', np);
  ok(bb2 && bb2.due === 'Overdue by 14 days', 'a bill that was never marked shows the month just ended, not an older one', bb2);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  // the day of the update: nothing turns overdue
  s = await open(browser, { data: DATA(), at: ist('2027-01-01T09:00:00') }); ({ page, tick } = s);
  await tab(s, 'bills'); emi = await bill(page, 'Bike EMI');
  ok(emi && emi.due === 'Due in 11 days, 12 Jan' && !emi.late && (await billOf(page, 'Bike EMI')).s0 === '2027-01', 'someone who first opens this version on 1 January sees no bill turn overdue', emi);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  // a date given today; a bill every three months; a chitty keeps its own months
  s = await open(browser, { data: DATA(d => {
    d.core.bills.push({ id: 'q1', name: 'Water', amount: 900, day: 5, paid: {}, emi: false, left: 0, oleft: 0, bal: 0, orig: 0, rate: 0, extra: 0, done: false, sub: false, every: 3, mon: 11 });
    d.core.bills.push({ id: 'n1', name: 'Milkman', amount: 700, day: 0, paid: {}, emi: false, left: 0, oleft: 0, bal: 0, orig: 0, rate: 0, extra: 0, done: false, sub: false, every: 1, mon: 0 }); }) }); ({ page, tick } = s);
  await s.reopen('2027-01-03T09:00:00'); await tab(s, 'bills');
  const water = await bill(page, 'Water');
  ok(water && water.due === 'Overdue by 29 days' && water.late, 'a bill that comes every three months, unpaid in December, is overdue in January', water);
  await page.evaluate(() => { const b = [...document.querySelectorAll('#view [data-act=setday]')][0]; if (b) b.click(); }); await tick(400);
  await pick(s, 'd-day', 15); await sact(s, 'save');
  const mm = await bill(page, 'Milkman');
  ok(mm && mm.due === 'Due in 12 days, 15 Jan' && !mm.late && (await billOf(page, 'Milkman')).s0 === '2027-01', 'a bill given its date today is due this month, not overdue since last month', mm);
  await payRow(s, 'Water');
  const w2 = await bill(page, 'Water'), wb = await billOf(page, 'Water');
  ok(wb.paid['2026-12'] === 1 && w2.due === 'Next on 5 Mar 2027' && !w2.pay, 'marked paid, its next date is in March', [wb.paid, w2]);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('2. Repeating spends that fell due while a sheet was open');
  s = await open(browser, { data: DATA(d => { d.core.x.rep = [{ id: 'r1', a: 50, n: 'Milk', c: 'food', ev: 'd', on: 0, from: '2026-12-01', last: '2026-12-10', m: 'cash', k: '' }]; }) }); ({ page, tick } = s);
  const reps = async () => (await items(page, '2026-12')).filter(i => i.rp === 'r1').map(i => i.d).sort();
  await page.click('[data-act=limit]'); await tick(400);
  const title = await sheetTitle(page);
  await s.comeBack('2026-12-13T09:00:00');
  ok(!!title && (await reps()).length === 0 && await sheetTitle(page) === title, 'back after three days with a form open, nothing is added under the form', [title, await reps()]);
  await shut(s); await tick(600);
  ok((await reps()).join() === '2026-12-11,2026-12-12,2026-12-13', 'closing the form adds the three days', await reps());
  ok(/^Added 3 repeating spends, ₹150 in all\.$/.test(await toast(page)), 'and says so', await toast(page));
  await page.evaluate(() => { window.TP.onResume(); window.TP.onResume(); }); await tick(700); await page.click('[data-act=limit]'); await tick(400); await shut(s); await tick(400);
  ok((await reps()).length === 3, 'coming back again, and opening and closing a form, adds nothing twice', await reps());
  // one sheet closed to open another: they wait for the last one to close
  await page.click('[data-act=limit]'); await tick(400); await s.comeBack('2026-12-14T09:00:00');
  await page.evaluate(() => { document.querySelector('#sheet .sheet-head .x').click(); document.querySelector('[data-act=limit]').click(); }); await tick(500);
  ok((await reps()).length === 3 && !!(await sheetTitle(page)), 'while another form takes the first one’s place they still wait', [await reps(), await sheetTitle(page)]);
  await shut(s); await tick(600);
  ok((await reps()).length === 4 && (await reps())[3] === '2026-12-14', 'and are added when that one closes', await reps());
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('3. Amounts hidden');
  const figures = sel => page.evaluate(sel => { const e = document.querySelector(sel); return e ? (e.innerText.match(/[₹]\s?\d[\d,]*/g) || []) : ['missing']; }, sel);
  s = await open(browser, { data: DATA(d => { d.core.hide = 1; }) }); ({ page, tick } = s);
  await act(s, 'range');
  ok(await sheetTitle(page) === 'Report for any dates' && (await figures('#sheet')).length === 0 && /₹•••/.test(await page.$eval('#rg-view', e => e.innerText)), 'the report for any dates opens without a figure', await figures('#sheet'));
  ok(await page.$eval('#rg-hide', e => e.getAttribute('aria-pressed')) === 'true' && await page.$eval('#rg-show', e => e.getAttribute('aria-pressed')) === 'false', 'a switch says it is without amounts');
  await sact(s, 'amts', '0');
  ok((await figures('#rg-view')).indexOf('₹3,193') > -1 && await page.$eval('#rg-show', e => e.getAttribute('aria-pressed')) === 'true', 'With amounts shows them', (await figures('#rg-view')).slice(0, 4));
  await sact(s, 'copy'); const copied = await page.evaluate(() => window.__nv.copied);
  ok(/Spent from daily money: ₹3,193/.test(copied), 'and what is copied then carries them', String(copied).slice(0, 80));
  await sact(s, 'amts', '1'); await sact(s, 'q', undefined);
  ok((await figures('#sheet')).length === 0, 'Without amounts hides them again, also after another range is picked', await figures('#sheet'));
  await sact(s, 'copy');
  ok(!/₹\s?\d/.test(await page.evaluate(() => window.__nv.copied)), 'and what is copied then has none', String(await page.evaluate(() => window.__nv.copied)).slice(0, 80));
  await act(s, 'whatif');
  ok(await page.$eval('#wi-sal', e => e.value) === '' && (await figures('#sheet')).length === 0 && /Left empty, your own salary is used\./.test(await page.$eval('#sheet', e => e.innerText)), '“What if” does not write the salary into its box', [await page.$eval('#wi-sal', e => e.value), await figures('#sheet')]);
  ok(/As it is/.test(await txt(page, '#wi-out')) && /With these changes/.test(await txt(page, '#wi-out')) && /₹•••/.test(await txt(page, '#wi-out')), 'left empty, it still works from the salary, in dots');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await act(s, 'range');
  ok(await page.$('#rg-hide') === null && (await figures('#rg-view')).indexOf('₹3,193') > -1, 'with amounts showing the report is as it was, with no switch');
  await act(s, 'whatif');
  ok(await page.$eval('#wi-sal', e => e.value) === '32000' && !/Left empty/.test(await page.$eval('#sheet', e => e.innerText)), 'and “What if” starts from the salary');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('4. The larger text sizes on a narrow phone');
  // how wide a control is to a finger: across its middle, as far to each side as a tap still lands on it (its own box and the area its ::before adds)
  const narrow = () => page.evaluate(() => { const sheet = document.getElementById('sheet'), root = !sheet.hidden ? sheet : document.body, out = [];
    root.querySelectorAll('.day-bars button, .cal-c:not([disabled]), .daygrid button, .dcal button:not([disabled]), .bar-b').forEach(e => { if (!e.getBoundingClientRect().width) return; e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(), y = r.top + r.height / 2, mine = x => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
      let l = r.left + r.width / 2, rt = l; while (l - 0.1 >= 0 && mine(l - 0.1)) l -= 0.1; while (rt + 0.1 <= innerWidth && mine(rt + 0.1)) rt += 0.1;
      if (rt - l < 39.5) out.push((e.className || e.tagName) + ' ' + Math.round((rt - l) * 10) / 10 + ' (box ' + Math.round(r.width * 10) / 10 + ')'); });
    return out.slice(0, 6); });
  const titleCut = () => page.$eval('#bar-title', e => e.scrollWidth - e.clientWidth);
  const offRight = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width && e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).length, sel);
  for (const [lang, tz] of [['ml', 2], ['ml', 1], ['ta', 2], ['hi', 2], ['en', 2]]) {
    s = await open(browser, { w: 320, data: DATA(d => { d.core.lang = lang === 'en' ? '' : lang; d.core.tz = tz; }) }); ({ page, tick } = s);
    const tag = lang + ', ' + (tz === 2 ? 'largest' : 'large') + ' text, 320 px: ';
    ok(await page.$eval('html', e => e.dataset.tz) === String(tz), tag + 'the page knows its text size');
    ok(await overflow(page) <= 0 && !(await narrow()).length && await titleCut() <= 0, tag + 'Home is as wide as the phone and its seven days are 40 px each', [await overflow(page), await narrow(), await titleCut()]);
    const cut = [], wide = [];
    for (const t of ['spends', 'bills', 'cards', 'plan']) { await tab(s, t); if (await titleCut() > 0) cut.push(t + ' ' + await txt(page, '#bar-title')); if (await overflow(page) > 0) wide.push(t); }
    ok(!cut.length && !wide.length, tag + 'no tab’s title is cut short and none is wider than the phone', [cut, wide]);
    await tab(s, 'spends'); await page.click('[data-act=seg][data-seg=month]'); await tick(350);
    ok(!(await narrow()).length && await overflow(page) <= 0, tag + 'the month’s calendar has days of 40 px', await narrow());
    await tab(s, 'plan'); await page.click('[data-to=tools-h-yours]').catch(() => {}); await page.click('[data-act=pseg][data-pseg=savings]'); await tick(350);
    ok(await overflow(page) <= 0 && await offRight('.key .amt, .key .pc') === 0, tag + 'Plan, Savings keeps its amounts on the screen', await overflow(page));
    await page.click('[data-nav=settings]'); await tick(400);
    const w0 = await overflow(page), t0 = await titleCut();
    await page.evaluate(() => { const e = document.querySelector('[data-sec=apps]'); if (e) e.click(); }); await tick(400);
    ok(w0 <= 0 && t0 <= 0 && await overflow(page) <= 0 && await offRight('label.switch input') === 0, tag + 'Settings and its switches stay on the screen', [w0, t0, await overflow(page)]);
    await tab(s, 'bills'); await act(s, 'addbill');
    ok(!(await narrow()).length, tag + 'the days of the month in a bill’s form are 40 px wide', await narrow());
    ok(!s.errs.length, tag + 'no errors', s.errs);
    await s.ctx.close();
  }
  s = await open(browser, { w: 320, data: DATA() }); ({ page, tick } = s);
  ok(await page.$eval('html', e => e.dataset.tz) === '0' && await page.$eval('.bar-b', e => getComputedStyle(e).width) === '42px' && await page.$eval('.day-bars', e => getComputedStyle(e).marginLeft) === '-12px', 'at the usual text size a 320 px phone is laid out as before', [await page.$eval('.bar-b', e => getComputedStyle(e).width), await page.$eval('.day-bars', e => getComputedStyle(e).marginLeft)]);
  await s.ctx.close();

  console.log('5. Long names');
  const LONG = 'Quarterly performance bonus and travel reimbursement from head office', WORD = 'Pneumonoultramicroscopicsilicovolcanoconiosisallowance';
  s = await open(browser, { data: DATA(d => { d.core.inc.forEach((x, i) => { x.n = i % 2 ? WORD : LONG; }); }) }); ({ page, tick } = s);
  const tags = () => page.evaluate(() => [...document.querySelectorAll('#view .row-title.has-tag')].map(t => { const g = t.querySelector('.tag').getBoundingClientRect(), n = t.querySelector('.rt-n'), row = t.closest('.row,button').getBoundingClientRect(), a = t.closest('.row,button').querySelector('.amt').getBoundingClientRect();
    return { tag: t.querySelector('.tag').textContent, seen: g.width > 10 && g.right <= a.left + 0.5 && g.right <= row.right, cut: n.scrollWidth > n.clientWidth }; }));
  await tab(s, 'spends'); await page.click('[data-act=seg][data-seg=log]'); await tick(350);
  let tg = (await tags()).filter(t => t.tag === 'Salary');
  ok(tg.length >= 1 && tg.every(t => t.seen && t.cut), 'in the log an income with a long name keeps its Salary tag in sight, and the name is cut short instead', tg);
  await tab(s, 'plan'); await page.click('[data-to=tools-h-yours]').catch(() => {}); await page.click('[data-act=pseg][data-pseg=salary]'); await tick(350);
  tg = (await tags()).filter(t => t.tag === 'Salary');
  ok(tg.length >= 1 && tg.every(t => t.seen), 'and under Plan, Salary', tg);
  await tab(s, 'bills'); await act(s, 'addbill'); await set(s, '#b-name', WORD.slice(0, 40)); await set(s, '#b-amt', '250'); await pick(s, 'b-day', 20); await sact(s, 'save');
  const tr = await page.evaluate(() => { const t = document.getElementById('toast'), r = t.getBoundingClientRect(), sp = t.querySelector('span'); return { text: t.hidden ? '' : t.textContent, left: r.left, right: r.right, vw: document.documentElement.clientWidth, spill: sp.scrollWidth - sp.clientWidth }; });
  ok(/^Added Pneumono/.test(tr.text) && tr.left >= 0 && tr.right <= tr.vw && tr.spill <= 0, 'a notice that names a long word stays inside the screen', tr);
  ok(await overflow(page) <= 0 && !s.errs.length, 'nothing is wider than the phone, and no errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await tab(s, 'spends'); await page.click('[data-act=seg][data-seg=log]'); await tick(350);
  tg = await tags();
  ok(tg.some(t => t.tag === 'Salary') && tg.every(t => t.seen && !t.cut), 'a name of ordinary length is shown whole, with its tag, as before', tg.slice(0, 3));
  await s.ctx.close();

  console.log('6. An amount with a digit too many');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const openBox = async () => { await page.evaluate(() => { const ed = document.getElementById('spend-editor'); if (ed && ed.hidden) document.querySelector('[data-act=entry]').click(); }); await tick(300); };
  const n0 = (await items(page, '2026-12')).length;
  await openBox(); await set(s, '#q-amt', '9876543210'); await page.click('#q-go'); await tick(500);
  ok(await toast(page) === 'That is a very large amount. Tap again if it is right.' && (await items(page, '2026-12')).length === n0 && await page.$eval('#q-amt', e => e.value) === '9876543210', 'ten digits typed for a spend are asked about, and nothing is logged yet', [await toast(page), (await items(page, '2026-12')).length - n0]);
  await set(s, '#q-amt', '987'); await page.click('#q-go'); await tick(500);
  let it = await items(page, '2026-12');
  ok(it.length === n0 + 1 && it[it.length - 1].a === 987 && /^Logged ₹987\./.test(await toast(page)), 'put right, it is logged without a question', await toast(page));
  await openBox(); await set(s, '#q-amt', '1250000'); await page.click('#q-go'); await tick(500);
  const asked = await toast(page);
  await page.click('#q-go'); await tick(500);
  it = await items(page, '2026-12');
  ok(/very large amount/.test(asked) && it.length === n0 + 2 && it[it.length - 1].a === 1250000 && /^Logged ₹12,50,000\./.test(await toast(page)), 'a large amount that is right is logged by tapping again', [asked, await toast(page)]);
  await page.click('#toast button'); await tick(400);
  ok((await items(page, '2026-12')).length === n0 + 1, 'and Undo takes it back');
  await openBox(); await set(s, '#q-amt', '999999'); await page.click('#q-go'); await tick(500);
  ok((await items(page, '2026-12')).length === n0 + 2 && /^Logged ₹9,99,999\./.test(await toast(page)), 'just under ten lakh is logged as always', await toast(page));
  for (const big of ['1000000000000', '99999999999999999999999']) {
    const before = (await items(page, '2026-12')).length;
    await openBox(); await set(s, '#q-amt', big); await page.click('#q-go'); await tick(500);
    ok((await items(page, '2026-12')).length === before && /Check the amount or calculation|Enter an amount first/.test(await toast(page)), big.length + ' digits are not an amount', await toast(page));
    await set(s, '#q-amt', '');
  }
  // the form for a spend: asked once, also when another mistake is put right in between; an amount that was already large is not asked about
  await tab(s, 'spends'); await act(s, 'addpast');
  if (await sheetTitle(page)) {
    await set(s, '#e-amt', '2500000'); await set(s, '#e-note', 'Car'); await sact(s, 'save');
    ok(await txt(page, '#s-err') === 'That is a very large amount. Tap again if it is right.' && !!(await sheetTitle(page)), 'the form for a spend asks too', await txt(page, '#s-err'));
    await sact(s, 'save'); await tick(300);
    const all = [].concat(await items(page, '2026-12'), await items(page, '2026-11'));
    ok(!(await sheetTitle(page)) && all.some(i => i.a === 2500000 && i.n === 'Car'), 'and saves on the second tap', await sheetTitle(page));
    const car = all.find(i => i.a === 2500000);
    await page.evaluate(id => { const x = document.createElement('button'); x.dataset.act = 'edit'; x.dataset.id = id; x.hidden = true; document.querySelector('#view').appendChild(x); x.click(); x.remove(); }, car.id); await tick(400);
    if (await page.$('#sheet [data-sact=open]')) await sact(s, 'open');
    await set(s, '#e-note', 'Car, second-hand'); await sact(s, 'save'); await tick(300);
    ok(!(await sheetTitle(page)), 'renaming a spend that is already large asks nothing', [await sheetTitle(page), await page.$eval('#s-err', e => e.textContent).catch(() => '')]);
  } else ok(false, 'the form for a spend on another day opens');
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();
  // a bank message whose digits ran together
  const MSG = (k, a, bal) => ({ k, ts: NOW - 600000, from: 'VM-KERALB', type: 'spend', a, ik: 'acct', id: '3017', who: 'Some Shop', bal, bk: 'Kerala Bank', body: 'Rs ' + a + ' debited from a/c XX3017 to SOME SHOP. Avl bal Rs ' + bal });
  s = await open(browser, { data: DATA(d => { d.core.smsTs = NOW - 3600000; }), mock: { inbox: { normal: [MSG('big1', 1e15, 5000), MSG('big2', 120, 1e13), MSG('fine', 75, 4925)], debug: [], bank: [] } } }); ({ page, tick } = s);
  await page.evaluate(() => window.TP.onResume()); await tick(1500);
  const got = [].concat(await items(page, '2026-12')).filter(i => /some shop/i.test(i.n || i.w || ''));
  const accts = (await coreOf(page)).accts;
  ok(got.length === 1 && got[0].a === 75, 'of three bank messages, the one with a real amount is logged and the two with digits run together are not', got.map(i => i.a));
  ok(Object.keys(accts).every(k => !(accts[k].b >= 1e12) && !(accts[k].b0 >= 1e12)), 'and no account is given such a balance', accts);
  ok(!s.errs.length, 'no errors', s.errs);
  await s.ctx.close();

  console.log('7. Told once');
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.60'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(x => /New in 1\.64\s*Overdue bills stay overdue, and a round of fixes\./.test(x)), 'someone coming from 1.60 is told on Home', await callouts(page));
  await act(s, 'whatsnew');
  const wn = await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent));
  ok(await sheetTitle(page) === 'New in 1.64' && wn.join('|') === 'Two more fixes for balances|Balances kept by hand, put right|Income goes where you put it|More of what you note moves a balance|Add money without retyping|Gift cards and new places|Overdue bills stay overdue|Sums read more carefully|Smaller fixes', 'What’s new lists the one thing of 1.64, the four of 1.62, then the three of 1.61, and nothing older', wn);
  await sact(s, 'ok');
  ok((await coreOf(page)).ver === '1.64' && !(await callouts(page)).some(x => /New in 1\.64/.test(x)), 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.58'; }) }); ({ page, tick } = s);
  await act(s, 'whatsnew');
  const wn2 = await page.$$eval('#wn-list li .row-title', e => e.map(x => x.textContent));
  ok(wn2.length === 11 && wn2[9] === 'More living landscapes' && wn2[10] === 'Smoother performance', 'someone coming from 1.58 also sees the two things of 1.60', wn2);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.60'; d.core.lang = lang; }) }); ({ page, tick } = s);
    await act(s, 'whatsnew');
    const t = await page.$eval('#wn-list', e => e.innerText);
    ok(!/[A-Za-z]{4,}/.test(t.replace(/SMS|UPI|EMI|Uruppika/g, '')), 'What’s new is worded in ' + lang, t.replace(/\s+/g, ' ').slice(0, 90));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('CRASH', e && e.stack || e); process.exit(1); });
