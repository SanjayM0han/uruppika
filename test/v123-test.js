// 1.23: the basics only (Home, Spends and Bills), and a card of the month to share.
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
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const tabs = page => page.$$eval('.tabs a', a => a.filter(x => !x.hidden && x.offsetParent !== null).map(x => x.dataset.tab).join());
// 1.39: a new install opens the list of what to connect after the welcome sheet; these parts are about what comes after it
const pastList = async (page, tick) => { if (await page.isVisible('#lk-done')) { await page.click('#lk-done'); await tick(250); } };
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
const savePic = async (page, name) => { const im = await page.evaluate(() => window.__nv.image); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(im.b, 'base64')); return im; };

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let c, im, text;

  console.log('A. data from before: everything, as it was');
  ok(await tabs(page) === 'home,spends,bills,cards,plan' && await page.isChecked('#home-all input') && !(await xOf(page)).simple, 'an update keeps all five tabs', await tabs(page));
  await nav(page, 'settings'); await tick(150);
  ok(await page.getAttribute('#set-simple [data-v="0"]', 'aria-pressed') === 'true' && /Every part of the app is shown\./.test(await txt(page, '#view')), 'Settings says everything is shown');

  console.log('B. the basics');
  await page.click('#set-simple [data-v="1"]'); await tick(250);
  ok((await xOf(page)).simple === 1 && await tabs(page) === 'home,spends,bills' && await toastOf(page) === 'Showing the basics: Home, Spends and Bills.' && /Cards, accounts, salary planning and the tools are put away, with everything in them kept\./.test(await txt(page, '#view')), 'the bar goes down to Home, Spends and Bills', await tabs(page));
  await page.click('[data-nav=back]'); await page.click('[data-nav=back]'); await tick(200);
  ok(!(await page.isChecked('#home-all input')) && await txt(page, '#home-all') === 'Basics', 'Home says so in a word, with a switch back', await txt(page, '#home-all'));
  ok((await core(page)).cards.length === 18 && (await core(page)).goals.length === 2, 'nothing kept in the other parts is touched');
  await page.click('a[data-tab=bills]'); await tick(150); await page.click('a[data-tab=spends]'); await tick(150);
  ok(await page.getAttribute('a[data-tab=spends]', 'aria-current') === 'page', 'the three tabs work as before');
  await page.click('a[data-tab=home]'); await tick(150); await page.click('#home-all input'); await tick(250);
  ok(!(await xOf(page)).simple && await tabs(page) === 'home,spends,bills,cards,plan' && await toastOf(page) === 'Showing everything: cards, accounts, planning and tools too.' && await page.isChecked('#home-all input') && await txt(page, '#home-all') === 'Everything', 'one tap on Home shows everything again, and says what that adds', await tabs(page));
  // a link that leads into the full app turns the basics off by itself
  await nav(page, 'settings'); await tick(150); await page.click('#set-simple [data-v="1"]'); await tick(250); await page.click('[data-nav=back]'); await page.click('[data-nav=back]'); await tick(200);
  await page.evaluate(() => { location.hash = 'plan'; }); await tick(250);
  ok(!(await xOf(page)).simple && await tabs(page) === 'home,spends,bills,cards,plan' && await page.getAttribute('a[data-tab=plan]', 'aria-current') === 'page' && await toastOf(page) === 'Showing everything now. The basics can be set again in Settings.', 'going to Plan from a link shows everything, and says so', await toastOf(page));
  // set while on Plan: Back from Settings goes Home, not back out of the basics
  await nav(page, 'settings'); await tick(150); await page.click('#set-simple [data-v="1"]'); await tick(250); await page.click('[data-nav=back]'); await page.click('[data-nav=back]'); await tick(250);
  ok((await xOf(page)).simple === 1 && await page.getAttribute('a[data-tab=home]', 'aria-current') === 'page', 'choosing the basics while on Plan lands on Home and stays', await tabs(page));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '123-basics.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('C. a new install');
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  ok(await page.getAttribute('#w-show [data-v="0"]', 'aria-pressed') === 'true' && /The basics are Home, Spends and Bills\./.test(await txt(page, '#sheet-body')), 'since 1.35 the welcome sheet starts on everything, and still says what the basics are');
  await page.click('#w-show [data-v="1"]');   // the rest of this part is about a new install that chose the basics
  await still(page); await page.screenshot({ path: path.join(SHOTS, '123-welcome.png') });
  await page.click('#sheet [data-sact=save]'); await tick(250); await pastList(page, tick);
  ok((await xOf(page)).simple === 1 && await tabs(page) === 'home,spends,bills' && !(await page.isChecked('#home-all input')), 'a new install that chose the basics starts with the three tabs', await tabs(page));
  await page.fill('#q-amt', '40'); await page.fill('#q-note', 'chai'); await page.click('#q-go'); await tick(250);
  ok(/Chai/.test(await txt(page, '#view')), 'and logging a spend works as ever');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  await page.click('#w-show [data-v="0"]'); await tick(60); await page.click('#sheet [data-sact=save]'); await tick(250); await pastList(page, tick);
  ok(!(await xOf(page)).simple && await tabs(page) === 'home,spends,bills,cards,plan', 'picking Everything on the welcome sheet shows it all', await tabs(page));
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=monthcard]'); await tick(300);
  ok(await page.$('#mc-cv') === null && /Nothing is logged in December 2026 yet\./.test(await txt(page, '#mc-none')), 'a month card with nothing logged says so', await txt(page, '#sheet-body'));
  await s.ctx.close();
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  await page.click('#sheet [data-sact=demo]'); await tick(400);
  ok(await tabs(page) === 'home,spends,bills,cards,plan', 'looking around with made-up data shows it all too', await tabs(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. a card of the month');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  await page.fill('#e-amt', '500'); await page.fill('#e-note', 'Lunch'); await page.click('#e-chips [data-cat=food]'); await page.fill('#e-date', '2026-11-20'); await page.click('#sheet [data-sact=save]'); await tick(250);
  await nav(page, 'tools'); await tick(150);
  ok(/Month card\s*A picture of the month to share, with no amounts on it/.test(await txt(page, '#tools-back')) && (await page.$$('#tools-back li')).length === 7, 'Tools has the month card', await txt(page, '#tools-back'));
  await page.click('#view [data-act=monthcard]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Month card' && /November 2026/.test(await txt(page, '#sheet-body')), 'early in a month it opens on the month just ended', (await txt(page, '#sheet-body')).slice(0, 80));
  await page.click('#sheet [data-sact=next]'); await tick(300);
  ok(/December 2026/.test(await txt(page, '#sheet-body')) && await page.$eval('#mc-cv', c => c.width + 'x' + c.height) === '1080x1350' && /No amounts are on it: only shares, counts and days\./.test(await txt(page, '#mc-note')), 'this month is drawn on a card, 1080 by 1350', await txt(page, '#sheet-body'));
  await page.evaluate(() => document.fonts.ready); await tick(100);
  await page.click('#sheet [data-sact=pic]'); await tick(150);
  im = await savePic(page, '123-card.png');
  ok(im.n === 'uruppika-2026-12.png' && im.b.indexOf('iVBOR') === 0 && im.b.length > 20000 && /^My December 2026\. Kept with Uruppika, a free app for Android: https:\/\/sanjaymohan\.pages\.dev\/uruppika$/.test(im.c), 'the picture goes to the share screen as a PNG, with a line and the link', [im.n, im.b.length, im.c]);
  await page.click('#sheet [data-sact=text]'); await tick(150);
  text = ((await calls(page)).filter(q => /^share::/.test(q)).pop() || '').slice(7);
  ok(/^My December 2026\n\n/.test(text) && /\n[A-Z][^\n]*: \d+%\n/.test(text) && /\d+ of \d+ days? inside the daily limit/.test(text) && /\d+ spends? logged/.test(text) && /Kept with Uruppika, a free app for Android\nhttps:\/\/sanjaymohan\.pages\.dev\/uruppika$/.test(text), 'the same card can go as text', text);
  ok(!/₹|Rs\.?|INR/.test(text) && !/\d{3,}/.test(text.replace(/2026/g, '').replace(/\d+%/g, '')), 'and no amount is in it', text);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '123-card-sheet.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  const pcs = (text.match(/: (\d+)%/g) || []).map(q => +q.replace(/\D/g, ''));
  ok(pcs.length > 0 && pcs.reduce((a, b) => a + b, 0) === 100, 'the shares add up to 100', pcs);
  await page.click('#sheet [data-sact=prev]'); await tick(300);
  ok(/November 2026/.test(await txt(page, '#sheet-body')) && await page.$('#mc-cv') !== null && await page.isDisabled('#sheet [data-sact=prev]'), 'an earlier month has its own card, back to the first month with anything in it');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('E. in Malayalam, dark, on a narrow phone');
  s = await open(browser, { width: 320, theme: 'dark' }); page = s.page; tick = s.tick;
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  ok(/എത്രത്തോളം കാണിക്കണം\s*അടിസ്ഥാന കാര്യങ്ങൾ\s*എല്ലാം\s*ആപ്പിന്റെ എല്ലാ ഭാഗവും കാണിക്കുന്നു\./.test(await txt(page, '#view')), 'the Settings section', (await txt(page, '#view')).slice(0, 400));
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=monthcard]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'മാസ കാർഡ്' && await overflow(page) <= 0, 'the card sheet', await txt(page, '#sheet-title'));
  await page.evaluate(() => document.fonts.ready); await tick(100);
  await page.click('#sheet [data-sact=pic]'); await tick(150);
  im = await savePic(page, '123-card-ml.png');
  ok(/^എന്റെ ഡിസംബർ 2026\. ഉറുപ്പികയിൽ സൂക്ഷിച്ചത്; ആൻഡ്രോയിഡിനുള്ള സൗജന്യ ആപ്പ്: https/.test(im.c), 'the line with the picture', im.c);
  await page.click('#sheet [data-sact=text]'); await tick(150);
  text = ((await calls(page)).filter(q => /^share::/.test(q)).pop() || '').slice(7);
  ok(/^എന്റെ ഡിസംബർ 2026\n/.test(text) && /ദിവസത്തിൽ പരിധിക്കുള്ളിൽ നിന്ന ദിവസങ്ങൾ/.test(text) && !/[A-Za-z]{3}/.test(text.replace(/https:\/\/\S+/, '')), 'and the card as text, with no English left', text);
  await nav(page, 'settings'); await tick(150); await page.click('#set-simple [data-v="1"]'); await tick(250); await page.click('[data-nav=back]'); await page.click('[data-nav=back]'); await tick(250);
  ok(await txt(page, '#home-all') === 'അടിസ്ഥാനം' && await overflow(page) <= 0, 'the switch on Home', await txt(page, '#home-all'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
