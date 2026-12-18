// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.33: ready for Android 16, and the build for Google Play, which leaves out the website's download page and Buy me a chai.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const INBOX = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'inbox.json'), 'utf8'));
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
  await page.addInitScript(MOCK, Object.assign({ inbox: INBOX, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, theme: opts.theme }, opts.mock || {}));
  await page.clock.install({ time: new Date('2026-12-02T14:30:00+05:30') });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const allSet = async page => {
  if (await page.isVisible('#view[data-sec=all]')) return;
  if (await page.isVisible('[data-nav=settings]')) await page.click('[data-nav=settings]');
  else if (!(await page.isVisible('#set-all'))) await page.click('[data-nav=back]');
  await page.click('#set-all');
};
const tools = async (page, tick) => {
  if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]');
  await page.click('a[data-tab=plan]'); await tick(200);
};
const ask = async (page, tick, q) => {
  await page.click('[data-nav=ask]'); await tick(150);
  await page.fill('#c-in', q); await page.click('[data-sact=send]'); await tick(150);
  return (await page.$$eval('.msg.coach', e => e.map(x => x.textContent))).pop() || '';
};
const PLAY = { store: 'play' };
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. the website build keeps both');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await page.click('[data-nav=settings]'); await tick(200);
  ok(await page.$('#set-upd [data-act=getnew]') !== null && await page.$('#set-made [data-act=chai]') !== null, 'Settings has Get the latest version and Buy me a chai');
  await tools(page, tick);
  ok(await page.$('#view [data-act=getnew]') !== null, 'Tools has Get the latest version');
  ok(/Get the latest version under Updates/.test(await ask(page, tick, 'how do I update the app?')), 'Ask points to the download page');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('B. the Play build');
  s = await open(browser, { mock: PLAY }); page = s.page; tick = s.tick;
  await page.click('[data-nav=settings]'); await tick(200);
  ok(await page.$('#set-upd') === null && await page.$('[data-act=getnew]') === null, 'Settings has no Updates card', await txt(page, '#view'));
  ok(await page.$('#set-made [data-act=chai]') === null && /^Made by Sanjay Mohan/.test(await txt(page, '#set-made')), 'who made the app is still at the top, without Buy me a chai', await txt(page, '#set-made'));
  ok(/^Uruppika 1\.37/.test(await txt(page, '.foot .foot-l')) || /Uruppika 1\.37/.test(await txt(page, '#view')), 'the version still shows', (await txt(page, '#view')).slice(-200));
  await page.screenshot({ path: path.join(SHOTS, '133-play-settings.png') });
  await allSet(page); await tick(200);
  const all = await txt(page, '#view');
  ok(await page.$('#set-h-upd') === null && !/Get the latest version|download page|Buy me a chai|kotakbank/.test(all), 'the whole Settings page has no website updates and no chai', all.match(/.{40}(Get the latest version|download page|Buy me a chai|kotakbank).{40}/));
  ok(!/Updates/.test(await page.$$eval('#set-jump button', e => e.map(x => x.textContent).join('|')).catch(() => '')), 'the jump list has no Updates');
  await page.click('[data-nav=back]').catch(() => {}); await tick(150);
  if (!(await page.isVisible('#set-about'))) { await page.click('[data-nav=settings]').catch(() => {}); await tick(150); }
  await page.click('#set-about'); await tick(250);
  const about = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'About and support' && await page.$('#sp-chai') === null && !/chai|UPI|kotakbank/i.test(about), 'About and support has no chai and no UPI ID', about.slice(0, 200));
  ok(/support\.uruppika@gmail\.com/.test(about) && !/sanjaymohan237/.test(about), 'the ways to reach him stay, at the support address', about.slice(0, 160));
  await page.click('.sheet-head [data-close]'); await tick(100);
  await tools(page, tick);
  ok(await page.$('#view [data-act=getnew]') === null && !/Get the latest version/.test(await txt(page, '#view')), 'Tools has no Get the latest version');
  const a = await ask(page, tick, 'how do I update the app?');
  ok(/updated through Google Play/.test(a) && !/download page/.test(a), 'Ask says updates come through Google Play', a);
  // a month card shared as text points to the Play listing
  await tools(page, tick); await page.click('#view [data-act=monthcard]'); await tick(300);
  if (await page.$('#sheet [data-sact=next]:not([disabled])')) { await page.click('#sheet [data-sact=next]'); await tick(300); }
  if (await page.$('#sheet [data-sact=text]')) {
    await page.click('#sheet [data-sact=text]'); await tick(150);
    const sh = (await calls(page)).filter(c => /^share:/.test(c)).pop() || '';
    ok(/https:\/\/play\.google\.com\/store\/apps\/details\?id=app\.uruppika/.test(sh) && !/pages\.dev/.test(sh), 'a month card sent as text links to the Play listing', sh.slice(-120));
    const w = await page.evaluate(() => { const c = document.querySelector('#mc-cv'); if (!c) return -1; const g = c.getContext('2d'); g.font = '650 34px sans-serif'; return g.measureText('play.google.com/store/apps/details?id=app.uruppika').width; });
    ok(w > 0 && w <= 1080 - 80 - 24, 'and the link fits on the picture', w);
  } else ok(false, 'the month card has a way to send it as text', await txt(page, '#sheet-body'));
  const c = await calls(page);
  ok(!c.some(x => /^openSite|^upi/.test(x)), 'the website and UPI are never opened', c.filter(x => /^openSite|^upi/.test(x)));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('C. a shortcut pinned before stays out of the Play build');
  s = await open(browser, { mock: PLAY, data: withData(d => { d.core.x = d.core.x || {}; d.core.x.pins = ['shoplist', 'getnew', 'tags']; }) }); page = s.page; tick = s.tick;
  const chips = await page.$$eval('#home-short .chip', e => e.map(x => x.textContent.trim())).catch(() => []);
  ok(chips.length >= 1 && !chips.some(x => /latest version/.test(x)), 'Home shows the other shortcuts, not Get the latest version', chips);
  await s.ctx.close();
  s = await open(browser, { data: withData(d => { d.core.x = d.core.x || {}; d.core.x.pins = ['shoplist', 'getnew', 'tags']; }) }); page = s.page; tick = s.tick;
  const chipsWeb = await page.$$eval('#home-short .chip', e => e.map(x => x.textContent.trim())).catch(() => []);
  ok(chipsWeb.some(x => /latest version/.test(x)), 'while the website build keeps it', chipsWeb);
  await s.ctx.close();

  console.log('D. what 1.33 brought, now listed under the newest');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.31'; }) }); page = s.page; tick = s.tick;
  ok(/New in 1\.37\s*The app opens faster, and once a month Home reminds you to check your bank statement and to save a backup off the phone\./.test(await txt(page, '.need')), 'Home says what changed', (await txt(page, '.need')).slice(0, 120));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-33 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Ready for Android 16' && (await page.$$('#wn-32 li')).length === 1, 'the website build lists the Android 16 change from 1.33, and the code to scan from 1.32');
  await s.ctx.close();
  s = await open(browser, { mock: PLAY, data: withData(d => { d.core.ver = '1.31'; }) }); page = s.page; tick = s.tick;
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$('#wn-33 li')).length === 1 && await page.$('#wn-32') === null && !/chai/i.test(await txt(page, '#sheet-body').then(t => t.split('Also new in 1.31')[0])), 'the Play build leaves the chai item out', (await txt(page, '#sheet-body')).slice(0, 160));
  await s.ctx.close();

  console.log('E. the new lines in Malayalam, Hindi and Tamil');
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { mock: PLAY, data: withData(d => { d.core.ver = '1.32'; d.core.lang = lang; }) }); page = s.page; tick = s.tick;
    await page.click('[data-act=whatsnew]'); await tick(250);
    const wn = await txt(page, '#wn-33');
    ok(!/Ready for Android|reaches the edges/.test(wn) && /16/.test(wn), lang + ': the What’s new item is translated', wn);
    await page.click('#sheet [data-sact=ok]'); await tick(150);
    const an = await ask(page, tick, 'how do I update the app?');
    ok(!/updated through Google Play|find Uruppika and tap/.test(an) && /Play/.test(an), lang + ': the Ask answer about updates is translated', an);
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
