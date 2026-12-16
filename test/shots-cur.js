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
  const shot = async (page, n) => { await new Promise(r => setTimeout(r, 600)); await page.screenshot({ path: path.join(SHOTS, 'cur-' + n + '.png') }); };   // real time, for a sheet that is still sliding in
  let s = await open(browser, { data: '' }), { page, tick } = s;
  await page.click('#w-cur [data-v=AED]'); await tick(80); await shot(page, '1-welcome');
  await page.fill('#w-pay', '28'); await page.click('#sheet [data-sact=save]'); await tick(300);
  await page.fill('#q-amt', '12.5'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(3200);
  await shot(page, '2-home');
  await page.fill('#q-note', 'taxi 500 inr'); await tick(80); await page.click('#q-go'); await tick(300); await page.fill('#e-fr', '23'); await tick(80);
  await shot(page, '3-spend-fx');
  await page.click('#sheet [data-sact=save]'); await tick(300);
  await nav(page, 'settings'); await tick(200); await page.click('[data-act=currency]'); await tick(300); await shot(page, '4-currency');
  await page.click('#sheet [data-sact=add]'); await tick(250); await page.click('#rt-c [data-v=USD]'); await page.fill('#rt-r', '3.6725'); await tick(60); await shot(page, '5-rate');
  await page.click('#sheet [data-sact=save]'); await tick(250); await page.click('#sheet [data-sact=ok]'); await tick(200);
  await nav(page, 'money'); await tick(200); await page.click('[data-act=addwallet]'); await tick(200);
  await page.click('#wl-kind [data-kind=bank]'); await page.click('#wl-cur [data-v=INR]'); await page.fill('#wl-name', 'NRE account'); await page.fill('#wl-bal', '100000'); await tick(60); await shot(page, '6-wallet-form');
  await page.click('#sheet [data-sact=save]'); await tick(3200); await shot(page, '7-money');
  await nav(page, 'tools'); await tick(200); await page.click('[data-act=senthome]'); await tick(250); await page.click('#sheet [data-sact=add]'); await tick(200);
  await page.fill('#hm-a', '2000'); await page.fill('#hm-g', '46300'); await page.fill('#hm-w', 'Amma'); await page.fill('#hm-v', 'Al Ansari'); await tick(60); await shot(page, '8-home-form');
  await page.click('#sheet [data-sact=save]'); await tick(3200); await shot(page, '9-senthome');
  await page.click('.sheet-head [data-close]'); await tick(100);
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300); await nav(page, 'home'); await tick(300); await shot(page, '10-home-ml');
  console.log('errors', JSON.stringify(s.errs));
  await s.ctx.close();
  s = await open(browser, { data: '', theme: 'dark' }); page = s.page; tick = s.tick;
  await page.click('#w-cur [data-v=KWD]'); await tick(80); await page.click('#sheet [data-sact=save]'); await tick(300);
  await page.fill('#q-amt', '1.125'); await page.fill('#q-note', 'lunch'); await page.click('#q-go'); await tick(3200); await shot(page, '11-home-kwd-dark');
  console.log('errors', JSON.stringify(s.errs));
  await s.ctx.close();
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  await page.click('#w-cur [data-v=USD]'); await tick(80); await page.click('#sheet [data-sact=demo]'); await tick(3300); await shot(page, '12-demo-usd');
  await nav(page, 'bills'); await tick(300); await shot(page, '13-demo-usd-bills');
  console.log('errors', JSON.stringify(s.errs));
  await browser.close();
})();
