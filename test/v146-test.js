// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.46: two fixes on the bills calendar for the months ahead. A chitty is not listed after its last instalment, and a day
// picked in a later month does not stay picked once the calendar is back on this month.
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
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, { inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, theme: 'light' });
  await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const callouts = page => page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|Android/g, ' ').match(/[A-Za-z]{3,}/g) || []);
const chit = (id, name, n0, paidNow) => ({ id, name, amount: 5000, day: 15, paid: paidNow ? { '2026-12': 1 } : {}, chit: { m: 20, v: 100000, n0, a0: n0 * 5000, p: paidNow ? { '2026-12': 5000 } : {}, z: null } });
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.49'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); d.core.goals = []; d.core.cards = (d.core.cards || []).filter(c => c.kind !== 'credit');
  d.core.bills = [{ id: 'r1', name: 'Rent', amount: 6000, day: 5, paid: { '2026-12': 1 } }, { id: 'n1', name: 'Recharge', amount: 299, day: 28, paid: {} }]; if (f) f(d); return JSON.stringify(d); };

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;
  const toCal = async () => { await page.click('a[data-tab=bills]'); await tick(350); await page.click('[data-act=bseg][data-bseg=cal]'); await tick(350); };
  const names = () => page.$$eval('#cal-list .row-title', e => e.map(x => x.textContent.trim()));
  const next = async () => { await page.click('#cal-nav [data-act=calnext]'); await tick(300); };

  console.log('A. A chitty in the months ahead');
  // one with its last instalment this month and not yet paid, one paid this month with one more to come, one with years to run
  s = await open(browser, { data: DATA(d => { d.core.bills.push(chit('c1', 'Last one now', 19, false), chit('c2', 'One more next month', 18, true), chit('c3', 'Long chitty', 2, false)); }) }); ({ page, tick } = s);
  await toCal();
  ok((await names()).join('|') === 'Rent|Last one now|One more next month|Long chitty|Recharge', 'this month lists all three chitties', await names());
  await next();
  ok((await names()).indexOf('Last one now') < 0 && (await names()).indexOf('One more next month') > -1 && (await names()).indexOf('Long chitty') > -1, 'next month leaves out the chitty whose last instalment is this month', await names());
  ok(/₹16,299 to pay/.test(await txt(page, '#cal-sum')), 'and its total does not count it', await txt(page, '#cal-sum'));
  await next();
  ok((await names()).join('|') === 'Rent|Long chitty|Recharge', 'the month after leaves out the one that ends next month as well', await names());
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('B. A day picked in a later month');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await toCal(); await next();
  await page.click('#dcal button[data-d="2027-01-28"]'); await tick(300);
  ok((await names()).join('|') === 'Recharge' && await txt(page, '#cal-mon') === 'January 2027', 'a day picked in next month shows that day', await names());
  await page.click('a[data-tab=home]'); await tick(350); await page.click('a[data-tab=bills]'); await tick(350);
  ok(await txt(page, '#cal-mon') === 'December 2026' && (await names()).join('|') === 'Rent|Recharge' && !/Nothing is due on this day/.test(await txt(page, '#view')) && await page.$('#dcal button[aria-pressed=true]') === null,
    'coming back to Bills, the calendar is on this month with its whole list, and no day is picked', [await txt(page, '#cal-mon'), await names()]);
  // a day picked in this month is kept, as it was before
  await page.click('#dcal button[data-d="2026-12-28"]'); await tick(300);
  await page.click('a[data-tab=home]'); await tick(350); await page.click('a[data-tab=bills]'); await tick(350);
  ok((await names()).join('|') === 'Recharge' && await page.$eval('#dcal button[data-d="2026-12-28"]', e => e.getAttribute('aria-pressed')) === 'true', 'a day picked in this month is still picked on coming back', await names());
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('C. What’s new');
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.45'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(c => /^New in 1\.49\s*A simpler Home, Tools in categories with a search box/.test(c)), 'someone coming from 1.45 is told what the newest version brought', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'New in 1.49' && (await page.$$eval('#wn-46 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Two fixes on the bills calendar' && /A chitty is no longer listed in months after its last instalment\./.test(await txt(page, '#wn-46')) && await page.$('#wn-45') === null, 'under what 1.49, 1.48 and 1.47 brought, What’s new lists the two fixes of 1.46, and does not repeat 1.45');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.44'; }) }); ({ page, tick } = s);
  ok((await callouts(page)).some(c => /^New in 1\.49\s*A simpler Home, Tools in categories with a search box/.test(c)), 'someone coming from 1.44 is told what the newest version brought too', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-46 li')).length === 1 && (await page.$$('#wn-45 li')).length === 6 && await page.$('#wn-44') === null, 'and What’s new lists the fixes of 1.46 and the six things of 1.45');
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.ver = '1.45'; d.core.lang = lang; }) }); ({ page, tick } = s);
    const note = (await callouts(page)).filter(c => /1\.49/.test(c)).join(' ');
    await page.click('[data-act=whatsnew]'); await tick(300);
    const wn = await txt(page, '#wn-46');
    ok(/1\.49/.test(note) && !latin(note).length && !latin(wn).length && wn.length > 60 && !s.errs.length, lang + ': the note and What’s new are in the language', latin(note + ' ' + wn));
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
