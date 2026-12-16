// Drives the page in a headless browser with a stand-in for the phone ("TPNative"), fed by the real parser's output.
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
const nav = async (page, to) => {
  const half = { log: 'log', month: 'month' }[to], view = { plan: 'salary', salary: 'salary', savings: 'savings', limits: 'limits', tools: 'tools' }[to];
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]');
  if (to === 'ask') return page.click('[data-nav=ask]');
  if (to === 'settings') { if (!(await page.isVisible('#bar-back'))) await page.click('[data-nav=settings]'); return; }
  if (await page.isVisible('#bar-back')) await page.click('[data-nav=back]');
  await page.click('a[data-tab=' + (half ? 'spends' : view ? 'plan' : to === 'money' ? 'cards' : to) + ']');
  if (half) await page.click('[data-act=seg][data-seg=' + half + ']');
  if (view) await page.click('[data-act=pseg][data-pseg=' + view + ']');
  if (to === 'cards' || to === 'money') await page.click('[data-act=mseg][data-mseg=' + (to === 'cards' ? 'cards' : 'all') + ']');
  if (to === 'cards') for (const act of ['cardsall', 'debitall', 'rulesall']) {   // open the folded lists so every card can be reached
    const b = await page.$('[data-act=' + act + ']');
    if (b && /^Show (all|the other)/.test(await b.textContent())) await b.click();
  }
};
(async () => {
  const browser = await chromium.launch();
  const shot = async (page, n) => { await new Promise(r => setTimeout(r, 600)); await page.screenshot({ path: path.join(SHOTS, 'v120-' + n + '.png') }); };
  let s = await open(browser, {}), { page, tick } = s;
  await page.fill('#q-amt', '120+45'); await tick(80); await shot(page, '1-home-sum');
  await page.fill('#q-amt', ''); await page.fill('#q-note', 'lulu 2000'); await tick(60); await page.click('#q-go'); await tick(250);
  await page.fill('#q-note', 'petrol 500'); await tick(60); await page.click('#q-go'); await tick(3300);
  const m = await month(page, '2026-12'), lulu = m.items.find(i => i.n === 'Lulu');
  await nav(page, 'log'); await tick(200); await page.click('[data-act=edit][data-id="' + lulu.id + '"]'); await tick(250);
  await page.fill('#e-amt', '1500+250*2'); await tick(60); await shot(page, '2-form');
  await page.evaluate(() => { const b = document.querySelector('#sheet-body') || document.querySelector('#sheet'); (b.closest('.sheet') || b).scrollTop = 99999; const sc = document.querySelector('#sheet'); if (sc) sc.scrollTop = 99999; }); await shot(page, '3-form-end');
  await page.click('#sheet [data-sact=split]'); await tick(300);
  await page.fill('#sp-a', '350'); await page.click('#sp-chips [data-cat=shop]'); await page.click('#sheet [data-sact=add]'); await tick(80); await shot(page, '4-split');
  await page.click('#sp-go'); await tick(3300); await shot(page, '5-log');
  await nav(page, 'tools'); await tick(200); await page.click('[data-act=repeats]'); await tick(250); await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#rp-n', 'Milk'); await page.fill('#rp-a', '60'); await tick(60); await shot(page, '6-repeat-form');
  await page.click('#sheet [data-sact=save]'); await tick(3600); await shot(page, '7-repeat-list');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('[data-act=owe]'); await tick(250); await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#ow-w', 'Rahul'); await page.fill('#ow-a', '5000'); await page.fill('#ow-by', '2026-12-04'); await page.click('#sheet [data-sact=save]'); await tick(3300); await shot(page, '8-owe');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'month'); await tick(300);
  await page.evaluate(() => { const h = Array.from(document.querySelectorAll('#view h2')).find(x => /Daily check/.test(x.textContent)); if (h) h.scrollIntoView(); }); await shot(page, '9-calendar');
  await page.evaluate(() => { const h = Array.from(document.querySelectorAll('#view h2')).find(x => /Where it went/.test(x.textContent)); if (h) h.scrollIntoView(); }); await shot(page, '10-donut');
  await page.click('.cal-c[data-d="2026-12-02"]'); await tick(250); await shot(page, '11-day');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('#cat-bars [data-c=grocery]'); await tick(250); await shot(page, '12-category');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await page.click('[data-act=range]'); await tick(300); await shot(page, '13-range');
  console.log('errors', JSON.stringify(s.errs));
  await s.ctx.close();
  s = await open(browser, { theme: 'dark' }); page = s.page; tick = s.tick;
  await nav(page, 'month'); await tick(300);
  await page.evaluate(() => { const h = Array.from(document.querySelectorAll('#view h2')).find(x => /Daily check/.test(x.textContent)); if (h) h.scrollIntoView(); }); await shot(page, '14-dark');
  console.log('errors', JSON.stringify(s.errs));
  await browser.close();
})();
