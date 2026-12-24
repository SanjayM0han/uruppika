// 1.25: old or new tax regime, the four calculators, gratuity for India and the Gulf, and a PF estimate.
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

const xOf = async page => (await core(page)).x;
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const tool = async (page, tick, act) => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + act + ']'); await tick(300); };
const type = async (page, tick, sel, v) => { await page.fill(sel, v); await tick(60); };

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let x, body;

  console.log('A. old or new tax regime');
  await nav(page, 'tools'); await tick(150);
  ok((await page.$$('#tools-calc li')).length === 7 && /Calculators\s*EMI, SIP, fixed and recurring deposits[\s\S]*Old or new tax regime\s*Which is cheaper for your salary this year\s*PF estimate[\s\S]*Gratuity\s*What a job pays when it ends, in India or the Gulf/.test(await txt(page, '#tools-calc')), 'Tools has a group for working things out', await txt(page, '#tools-calc'));
  await page.click('#view [data-act=regime]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Old or new tax regime' && /^For salary income in India in the financial year 2026-27\. An estimate from the slabs, with the 4% cess\. It leaves out the surcharge on income above 50 lakh, and it is not tax advice\.$/.test(await txt(page, '#rg-about')) && await page.$('#rg-card') === null, 'it says what it covers and what it leaves out', await txt(page, '#rg-about'));
  await type(page, tick, '#rg-g', '1500000');
  ok(/The new regime is cheaper by\s*₹1,59,900\s*That is about ₹13,325 a month\./.test(await txt(page, '#rg-card')) && /New regime\s*Taxed on ₹14,25,000\s*₹97,500\s*Old regime\s*Taxed on ₹14,50,000 after ₹50,000 of deductions\s*₹2,57,400/.test(await txt(page, '#rg-rows')), 'with no deductions the new regime wins at 15 lakh', [await txt(page, '#rg-card'), await txt(page, '#rg-rows')]);
  await type(page, tick, '#rg-c', '200000'); await type(page, tick, '#rg-d', '25000'); await type(page, tick, '#rg-hra', '240000'); await type(page, tick, '#rg-home', '250000'); await type(page, tick, '#rg-nps', '50000');
  // 80C is counted to 1,50,000 and home loan interest to 2,00,000: 50,000 + 1,50,000 + 25,000 + 50,000 + 2,00,000 + 2,40,000 = 7,15,000
  ok(/Old regime\s*Taxed on ₹7,85,000 after ₹7,15,000 of deductions\s*₹72,280/.test(await txt(page, '#rg-rows')) && /The old regime is cheaper by\s*₹25,220/.test(await txt(page, '#rg-card')), 'with big deductions the old regime wins, and the limits on 80C and home loan interest are kept', [await txt(page, '#rg-card'), await txt(page, '#rg-rows')]);
  await page.click('#rg-age [data-v=b]'); await tick(100);
  ok(/Old regime\s*Taxed on ₹7,85,000 after ₹7,15,000 of deductions\s*₹69,680/.test(await txt(page, '#rg-rows')), 'a senior’s old-regime tax starts later', await txt(page, '#rg-rows'));
  await type(page, tick, '#rg-g', '1275000');
  ok(/New regime\s*Taxed on ₹12,00,000\s*₹0/.test(await txt(page, '#rg-rows')), 'a salary of 12,75,000 pays nothing under the new regime', await txt(page, '#rg-rows'));
  await type(page, tick, '#rg-g', '1285000');
  ok(/New regime\s*Taxed on ₹12,10,000\s*₹10,400/.test(await txt(page, '#rg-rows')), 'and just above it the tax is no more than the income above 12 lakh, with cess', await txt(page, '#rg-rows'));
  await tick(900);
  x = await xOf(page);
  ok(x.calc.tax.g === 1285000 && x.calc.tax.c === 200000 && x.calc.tax.age === 'b', 'what was typed is kept for next time', x.calc.tax);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '125-regime.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await page.click('.sheet-head [data-close]'); await tick(150); await page.click('#view [data-act=regime]'); await tick(300);
  ok(await page.inputValue('#rg-g') === '1285000' && await page.getAttribute('#rg-age [data-v=b]', 'aria-pressed') === 'true' && await page.$('#rg-card') !== null, 'and is there when the sheet is opened again');

  console.log('B. the four calculators');
  await tool(page, tick, 'calcs');
  ok(await txt(page, '#sheet-title') === 'Calculators' && await txt(page, '#cl-al') === 'Loan amount' && await page.$('#cl-card') === null, 'the calculators open on a loan');
  await type(page, tick, '#cl-a', '1000000'); await type(page, tick, '#cl-r', '9'); await type(page, tick, '#cl-y', '20');
  ok(/EMI each month\s*₹8,997/.test(await txt(page, '#cl-card')) && /Interest in all\s*₹11,59,34[0-9](\.\d+)?\s*Paid in all\s*₹21,59,34[0-9]/.test(await txt(page, '#cl-rows')), 'a loan of 10 lakh at 9% for 20 years', [await txt(page, '#cl-card'), await txt(page, '#cl-rows')]);
  await page.click('#cl-k [data-v=sip]'); await tick(100);
  ok(await txt(page, '#cl-al') === 'Put in each month' && await page.inputValue('#cl-a') === '' && await page.$('#cl-card') === null, 'each sum keeps its own figures');
  await type(page, tick, '#cl-a', '5000'); await type(page, tick, '#cl-r', '12'); await type(page, tick, '#cl-y', '10');
  ok(/It could grow to\s*₹11,61,695/.test(await txt(page, '#cl-card')) && /Growth\s*₹5,61,69[0-9].*Put in\s*₹6,00,000/.test(await txt(page, '#cl-rows')) && /not a promise/.test(await txt(page, '#cl-out')), 'a SIP of 5,000 at 12% for 10 years, with a word of caution', await txt(page, '#cl-out'));
  await page.click('#cl-k [data-v=fd]'); await tick(100);
  await type(page, tick, '#cl-a', '100000'); await type(page, tick, '#cl-r', '7'); await type(page, tick, '#cl-y', '5');
  ok(/At the end you get\s*₹1,41,478/.test(await txt(page, '#cl-card')) && /Interest earned\s*₹41,47[78]/.test(await txt(page, '#cl-rows')), 'a fixed deposit with interest every quarter', await txt(page, '#cl-out'));
  await page.click('#cl-k [data-v=rd]'); await tick(100);
  await type(page, tick, '#cl-a', '5000'); await type(page, tick, '#cl-r', '7'); await type(page, tick, '#cl-y', '5');
  ok(/At the end you get\s*₹3,59,66[0-9]/.test(await txt(page, '#cl-card')) && /Put in\s*₹3,00,000/.test(await txt(page, '#cl-rows')), 'a recurring deposit', await txt(page, '#cl-out'));
  await page.click('#cl-k [data-v=emi]'); await tick(100);
  ok(await page.inputValue('#cl-a') === '1000000' && /₹8,997/.test(await txt(page, '#cl-card')), 'going back to the loan finds its figures');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '125-calcs.png') });

  console.log('C. gratuity');
  await tool(page, tick, 'gratuity');
  ok(await txt(page, '#sheet-title') === 'Gratuity' && await page.getAttribute('#gr-c [data-v=IN]', 'aria-pressed') === 'true' && await txt(page, '#gr-wl') === 'Last basic pay and DA, a month' && /Fifteen days of pay for each year, on a 26-day month/.test(await txt(page, '#gr-note')) && await page.isHidden('#gr-qf'), 'in rupees it opens on India’s rule', await txt(page, '#gr-note'));
  await type(page, tick, '#gr-w', '50000'); await type(page, tick, '#gr-y', '4');
  ok(await txt(page, '#gr-none') === 'Gratuity is normally due only after five years with the same employer.', 'under five years it says so', await txt(page, '#gr-out'));
  await type(page, tick, '#gr-y', '9'); await type(page, tick, '#gr-m', '8');
  ok(/Gratuity would be about\s*₹2,88,462\s*Counted as 10 years\./.test(await txt(page, '#gr-card')), 'nine years and eight months count as ten', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=AE]'); await tick(100);
  await type(page, tick, '#gr-w', '10000'); await type(page, tick, '#gr-y', '7'); await type(page, tick, '#gr-m', '0');
  ok(await txt(page, '#gr-wl') === 'Last basic wage, a month' && /Gratuity would be about\s*AED 55,000/.test(await txt(page, '#gr-card')) && /21 days of basic wage for each of the first five years/.test(await txt(page, '#gr-note')), 'the UAE: 21 days for five years, then 30, in dirhams', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=SA]'); await tick(100);
  ok(await page.isVisible('#gr-qf') && /Gratuity would be about\s*SAR 45,000/.test(await txt(page, '#gr-card')), 'Saudi Arabia: half a month for five years, then a month', await txt(page, '#gr-card'));
  await page.click('#gr-q [data-v="1"]'); await tick(100);
  ok(/SAR 30,000\s*On resigning, two thirds of the full amount is due\./.test(await txt(page, '#gr-card')), 'and two thirds of it on resigning after seven years', await txt(page, '#gr-card'));
  await type(page, tick, '#gr-y', '1');
  ok(/SAR 0\s*Nothing is due on resigning this early\./.test(await txt(page, '#gr-card')), 'nothing on resigning in the first two years', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=KW]'); await tick(100); await type(page, tick, '#gr-w', '500'); await type(page, tick, '#gr-y', '30'); await page.click('#gr-q [data-v="0"]'); await tick(100);
  ok(/KWD 9,000\s*This is the most the rule allows\./.test(await txt(page, '#gr-card')), 'Kuwait stops at a year and a half of wage', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=QA]'); await tick(100); await type(page, tick, '#gr-w', '6000'); await type(page, tick, '#gr-y', '0'); await type(page, tick, '#gr-m', '8');
  ok(await txt(page, '#gr-none') === 'It is due only after one full year of service.', 'Qatar needs a full year', await txt(page, '#gr-out'));
  await type(page, tick, '#gr-y', '4'); await type(page, tick, '#gr-m', '0');
  ok(/QAR 16,800/.test(await txt(page, '#gr-card')), 'and pays three weeks a year', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=OM]'); await tick(100); await type(page, tick, '#gr-w', '400'); await type(page, tick, '#gr-y', '5');
  ok(/OMR 2,000/.test(await txt(page, '#gr-card')), 'Oman: a month a year', await txt(page, '#gr-card'));
  await page.click('#gr-c [data-v=BH]'); await tick(100); await type(page, tick, '#gr-w', '600');
  ok(/BHD 2,100/.test(await txt(page, '#gr-card')) && /Social Insurance Organization/.test(await txt(page, '#gr-note')), 'Bahrain: half a month for three years, then a month', await txt(page, '#gr-card'));
  ok(/An estimate from the general rule\..*Check with your employer before counting on it\./.test(await txt(page, '#sheet-body')), 'it says it is an estimate');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '125-gratuity.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');

  console.log('D. a PF estimate');
  await tool(page, tick, 'pf');
  ok(await txt(page, '#sheet-title') === 'PF estimate' && await page.inputValue('#pf-r') === '8.25' && await page.$('#pf-card') === null, 'the PF estimate starts with a rate to change');
  await type(page, tick, '#pf-b', '100000'); await type(page, tick, '#pf-me', '6000'); await type(page, tick, '#pf-em', '1835'); await type(page, tick, '#pf-y', '1');
  ok(/Your PF could be about\s*₹2,06,472\s*After 1 year\./.test(await txt(page, '#pf-card')) && /Put in from now\s*By you and your employer\s*₹94,020\s*Interest earned\s*₹12,45[12]/.test(await txt(page, '#pf-rows')), 'one year: the balance, what goes in and the interest on each month’s balance', [await txt(page, '#pf-card'), await txt(page, '#pf-rows')]);
  await type(page, tick, '#pf-y', '20'); await type(page, tick, '#pf-up', '5');
  const big = +(await txt(page, '#pf-card')).replace(/[^\d]/g, '').slice(0, -2);
  ok(/After 20 years\./.test(await txt(page, '#pf-card')) && big > 5000000 && big < 12000000, 'twenty years with a raise each year gives a figure in a sensible range', await txt(page, '#pf-card'));
  await tick(900);
  ok((await xOf(page)).calc.pf.y === 20 && (await xOf(page)).calc.gr.c === 'BH' && (await xOf(page)).calc.k === 'emi', 'each calculator’s figures are kept', (await xOf(page)).calc);
  ok(!s.errs.length, 'no page errors', s.errs);

  console.log('E. in Malayalam');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  const NAMES = ['UPI', 'SMS', 'Uruppika', 'KSEB', 'PF', 'PPF', 'ELSS', 'NPS', 'HRA', 'EMI', 'SIP', 'DA', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'INR', '80C', '80D', '80CCD', 'B', 'ID', 'EMIs', 'NPS', '1B'];
  for (const [act, title] of [['regime', 'പഴയ നികുതി രീതിയോ പുതിയതോ'], ['calcs', 'കാൽക്കുലേറ്ററുകൾ'], ['gratuity', 'ഗ്രാറ്റുവിറ്റി'], ['pf', 'PF കണക്ക്']]) {
    await tool(page, tick, act);
    const left = await latinIn(page, '#sheet', NAMES);
    ok(await txt(page, '#sheet-title') === title && !left.length && await overflow(page) <= 0, act + ' is in Malayalam', [await txt(page, '#sheet-title'), left]);
    if (act === 'calcs') for (const k of ['sip', 'fd', 'rd']) { await page.click('#cl-k [data-v=' + k + ']'); await tick(100); const l2 = await latinIn(page, '#sheet', NAMES); ok(!l2.length, 'and its ' + k, l2); }
    if (act === 'gratuity') for (const k of ['IN', 'AE', 'SA', 'QA', 'KW', 'OM']) { await page.click('#gr-c [data-v=' + k + ']'); await tick(100); const l2 = await latinIn(page, '#sheet', NAMES); ok(!l2.length, 'and the rule for ' + k, l2); }
  }
  await nav(page, 'tools'); await tick(150);
  ok(/കാൽക്കുലേറ്ററുകൾ/.test(await txt(page, '#view')) && !(await latinIn(page, '#tools-calc', NAMES)).length, 'and the Tools group', await txt(page, '#tools-calc'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('F. another currency, and a narrow dark phone');
  s = await open(browser, { data: '', width: 320, theme: 'dark' }); page = s.page; tick = s.tick;
  await page.click('#w-cur [data-v=AED]'); await tick(60); await page.click('#w-show [data-v="0"]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await nav(page, 'tools'); await tick(150);
  ok((await page.$$('#tools-calc li')).length === 4 && await page.$('#view [data-act=regime]') === null && await page.$('#view [data-act=pf]') === null, 'outside the rupee the Indian tax and PF rows are left out', await txt(page, '#tools-calc'));
  await page.click('#view [data-act=gratuity]'); await tick(300);
  ok(await page.getAttribute('#gr-c [data-v=AE]', 'aria-pressed') === 'true', 'and gratuity opens on the country of the currency');
  await type(page, tick, '#gr-w', '8000'); await type(page, tick, '#gr-y', '3');
  ok(/AED 16,800/.test(await txt(page, '#gr-card')) && await overflow(page) <= 0, 'it works out in dirhams and fits a narrow phone', await txt(page, '#gr-card'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '125-gratuity-dark-320.png') });
  await tool(page, tick, 'calcs');
  await type(page, tick, '#cl-a', '100000'); await type(page, tick, '#cl-r', '5'); await type(page, tick, '#cl-y', '3');
  ok(/EMI each month\s*AED 2,997/.test(await txt(page, '#cl-card')) && await overflow(page) <= 0, 'the calculators follow the currency', await txt(page, '#cl-card'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
