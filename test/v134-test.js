// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.34: the privacy policy inside the app, the question the app asks before Android's SMS prompt, and the Play build's own package name.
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
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json']));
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
  const WHY = /^Uruppika reads the SMS on this phone to find the messages from your bank and cards, and logs your spends, money coming in and card bills from them\. It does not keep other messages\. The app has no internet access, so nothing it reads leaves this phone\./;
  const about = async () => {
    if (!(await page.isVisible('#set-about'))) { await page.click('[data-nav=settings]'); await tick(200); }
    await page.click('#set-about'); await tick(250);
  };

  console.log('A. the privacy policy inside the app');
  for (const mock of [{}, PLAY]) {
    const name = mock.store ? 'Play build' : 'website build';
    s = await open(browser, { mock }); page = s.page; tick = s.tick;
    await about();
    ok(await txt(page, '#sp-privacy') === 'Privacy policy' && await page.isVisible('#sp-privacy'), name + ': About and support has a Privacy policy link');
    await page.click('#sp-privacy'); await tick(250);
    const body = await txt(page, '#sheet-body');
    ok(await txt(page, '#sheet-title') === 'Privacy policy' && (await page.$$('#pv-list li')).length === 7 && /a bank’s alerts that arrive in Messages, WhatsApp or email/.test(body) && /your phone’s camera app takes a picture of the code\. It is read on this phone and not kept\./.test(body), name + ': it opens the policy, in seven points, with bank emails and scanned codes among them', body.slice(0, 120));
    ok(/has no internet access\. What you enter and what it reads stay on this phone\./.test(body) && /With your permission it reads the SMS on this phone/.test(body) && /It does not keep other messages\./.test(body)
      && /alerts of payment apps, bank apps and apps you choose/.test(body) && /no ads, no accounts and no tracking/.test(body) && /only when you save or send it yourself/.test(body) && /Erase all data in Settings, or uninstall/.test(body),
      name + ': it says what is read, what stays, what is sent and how to delete', body);
    ok(await txt(page, '#pv-mail') === (mock.store ? 'support.uruppika@gmail.com' : 'sanjaymohan237@gmail.com'), name + ': it gives an address for questions', await txt(page, '#pv-mail'));
    ok(await page.evaluate(() => { const b = document.querySelector('#sheet-body'); return b.scrollWidth <= b.clientWidth + 1; }), name + ': nothing runs off the side');
    if (!mock.store) await page.screenshot({ path: path.join(SHOTS, '134-privacy.png') });
    await page.click('#sheet [data-sact=full]'); await tick(150);
    const c = await calls(page);
    ok(c.filter(x => /^open:/.test(x)).pop() === 'open:https://sanjaymohan.pages.dev/uruppika/privacy/', name + ': the full policy opens the page on the website', c.filter(x => /^open/.test(x)));
    ok(!s.errs.length, name + ': no page errors', s.errs);
    await s.ctx.close();
  }

  console.log('B. the Play build knows its own name');
  for (const [mock, id, what] of [[PLAY, 'app.uruppika', 'the package name the phone reports'], [{ store: 'play', pkg: 'app.other.name' }, 'app.other.name', 'whatever name the phone reports'], [{ store: 'play', pkg: 'bad name<' }, 'app.uruppika', 'its own name when the report is not a package name']]) {
    s = await open(browser, { mock }); page = s.page; tick = s.tick;
    await about();
    await page.click('#sheet [data-sact=shareapp]'); await tick(150);
    const sh = (await calls(page)).filter(c => /^share:/.test(c)).pop() || '';
    ok(sh.endsWith('needs no login. https://play.google.com/store/apps/details?id=' + id) && !/pages\.dev/.test(sh), 'Share Uruppika links to the Play listing, with ' + what, sh.slice(-90));
    await s.ctx.close();
  }
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await about();
  await page.click('#sheet [data-sact=shareapp]'); await tick(150);
  const shw = (await calls(page)).filter(c => /^share:/.test(c)).pop() || '';
  ok(shw.endsWith('needs no login. https://sanjaymohan.pages.dev/uruppika') && !/play\.google/.test(shw), 'the website build still links to the download page', shw.slice(-80));
  await s.ctx.close();

  console.log('C. the question before SMS access');
  const fresh = withData(d => { d.core.auto = Object.assign(d.core.auto || {}, { on: 1, asked: 0 }); });
  s = await open(browser, { data: fresh }); page = s.page; tick = s.tick;
  const note = () => page.$eval('[data-act=autoask]', e => { const c = e.closest('.callout'); return [c.querySelector('strong').textContent, c.querySelector('p').textContent, e.textContent, (c.querySelector('.link') || {}).textContent || '']; });
  let n = await note();
  ok(n[0] === 'Log spends automatically' && WHY.test(n[1]) && n[2] === 'Agree and turn on' && n[3] === 'Not now', 'Home says what will be read and why, with Agree and Not now', n);
  ok(!(await calls(page)).includes('askSms'), 'Android is not asked before the user agrees');
  await page.click('[data-act=autolater]'); await tick(200);
  ok(!(await calls(page)).includes('askSms') && await page.$('[data-act=autoask]') === null && await page.isVisible('.hero-num'), 'Not now asks nothing, and the app carries on', await calls(page));
  await s.ctx.close();
  s = await open(browser, { data: fresh }); page = s.page; tick = s.tick;
  await page.click('[data-act=autoask]'); await tick(300);
  ok((await calls(page)).filter(c => c === 'askSms').length === 1 && (await page.evaluate(() => window.__st.sms)) === true, 'Agree and turn on asks Android once', await calls(page));
  await s.ctx.close();

  // Settings: the note above the switch, with the switch already on
  s = await open(browser, { data: withData(d => { d.core.auto = Object.assign(d.core.auto || {}, { on: 1, asked: 1 }); }) }); page = s.page; tick = s.tick;
  await allSet(page); await tick(200);
  const sn = await page.$eval('[data-act=autoask]', e => { const c = e.closest('.callout'); return [c.querySelector('strong').textContent, Array.from(c.querySelectorAll('p')).map(p => p.textContent), e.textContent, (c.querySelector('.link') || {}).textContent || '']; });
  ok(sn[0] === 'SMS access is off' && sn[1].length === 2 && WHY.test(sn[1][0]) && sn[1][1] === 'Without it you can still log by hand.' && sn[2] === 'Agree and allow' && sn[3] === 'Not now', 'Settings says the same, and that logging by hand still works', sn);
  await page.click('[data-act=autooff]'); await tick(200);
  ok(!(await page.isChecked('input[data-auto=on]')) && !(await calls(page)).includes('askSms') && await page.$('[data-act=autooff]') === null, 'Not now there switches auto-log off and asks nothing');
  // the switch itself: a sheet first, Android only after Agree
  await page.click('input[data-auto=on]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Log spends from SMS' && WHY.test(await txt(page, '#sms-why')) && !(await calls(page)).includes('askSms'), 'turning the switch on opens the same explanation first', await txt(page, '#sheet-title'));
  await page.screenshot({ path: path.join(SHOTS, '134-sms-question.png') });
  await page.click('#sheet [data-sact=no]'); await tick(200);
  ok(!(await page.isVisible('#sheet')) && !(await page.isChecked('input[data-auto=on]')) && !(await calls(page)).includes('askSms'), 'Not now closes it, with the switch off and nothing asked');
  await page.click('input[data-auto=on]'); await tick(250);
  await page.click('#sheet [data-sact=yes]'); await tick(300);
  ok((await calls(page)).filter(c => c === 'askSms').length === 1 && (await page.evaluate(() => window.__st.sms)) === true && await page.isChecked('input[data-auto=on]') && await page.$('[data-act=autoask]') === null, 'Agree and allow asks Android once, and auto-log is on', await calls(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // refused in Android's own prompt: the app says so and still works
  s = await open(browser, { mock: { grant: false }, data: withData(d => { d.core.auto = Object.assign(d.core.auto || {}, { on: 0, asked: 1 }); }) }); page = s.page; tick = s.tick;
  await allSet(page); await tick(200);
  await page.click('input[data-auto=on]'); await tick(250);
  await page.click('#sheet [data-sact=yes]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'SMS access is off' && (await page.evaluate(() => window.__st.sms)) === false, 'when Android refuses, the app explains how to allow it later', await txt(page, '#sheet-title'));
  await page.click('.sheet-head [data-close]'); await tick(150);
  await page.click('[data-nav=back]').catch(() => {}); await tick(150);
  ok(!s.errs.length, 'and carries on without it', s.errs);
  await s.ctx.close();

  console.log('D. what is new in 1.34');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.33'; }) }); page = s.page; tick = s.tick;
  ok(/New in 1\.42\s*Home has a new look: the day’s money is a note that shrinks as you spend, and shortcuts open from the top of every screen\./.test(await txt(page, '.need')), 'Home says what changed', (await txt(page, '.need')).slice(0, 120));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.42' && (await page.$$eval('#wn-39 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Is everything connected, on Home|Basics or Everything, in one line|Possible duplicates for the month|Buttons that look like buttons|Text size on the first screen' && (await page.$$eval('#wn-38 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Back up to Google Drive|More answers in Hindi and Tamil|Its own letters for each language|The statement, from the notice|One payment, counted once' && (await page.$$eval('#wn-37 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Opens faster|A statement check each month|A backup off the phone' && (await page.$$eval('#wn-36 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Scan to pay|Money that left with no message|Is everything connected?|Ask in Hindi and Tamil' && (await page.$$eval('#wn-35 li .row-title', e => e.map(x => x.textContent))).join('|') === 'It asks before closing|App alerts, from Home|Ready for fewer bank SMS|Everything from the start|Basics or everything, on Home|The code is public|Set up once more' && (await page.$$eval('#wn-34 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Privacy policy|A clearer question before SMS access' && await page.$('#wn-33') === null, 'coming from 1.33, the two things 1.34 brought are listed under what is newest, and nothing older', await txt(page, '#wn-list'));
  await page.click('#sheet [data-sact=ok]'); await tick(150);
  ok((await core(page)).ver === '1.42', 'and it is not shown again');
  await s.ctx.close();
  s = await open(browser, { data: withData(d => { d.core.ver = '1.32'; }) }); page = s.page; tick = s.tick;
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-33 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Ready for Android 16' && /Also new in 1\.33/.test(await txt(page, '#sheet-body')) && await page.$('#wn-32') === null, 'coming from 1.32, what 1.33 brought is listed under it');
  await s.ctx.close();

  console.log('E. the new lines in Malayalam, Hindi and Tamil');
  const ENG = /Privacy policy|internet access|With your permission|Read the full policy|Questions about|It has no ads|To delete everything|A backup, a report|This opens the page|Agree|Not now|Uruppika reads|Without it you can|clearer question|Before Android asks|In About and support|Also new in/;
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { mock: PLAY, data: withData(d => { d.core.ver = '1.32'; d.core.lang = lang; d.core.auto = Object.assign(d.core.auto || {}, { on: 1, asked: 0 }); }) }); page = s.page; tick = s.tick;
    const need = await txt(page, '.need');
    ok(!/Forms now ask|bank and payment/i.test(need) && /1\.42/.test(need), lang + ': the Home notice is translated', need.slice(0, 120));
    const co = await page.$eval('[data-act=autoask]', e => e.closest('.callout').textContent);
    ok(!ENG.test(co) && /SMS/.test(co), lang + ': the question before SMS access is translated', co.slice(0, 160));
    await page.click('[data-act=whatsnew]'); await tick(250);
    const wn = await txt(page, '#wn-list') + ' ' + await txt(page, '#sheet-body');
    ok(!ENG.test(wn), lang + ': the What’s new items are translated', (wn.match(ENG) || [''])[0]);
    await page.click('#sheet [data-sact=ok]'); await tick(150);
    await about();
    ok(!ENG.test(await txt(page, '#sp-privacy')), lang + ': the link in About and support is translated', await txt(page, '#sp-privacy'));
    await page.click('#sp-privacy'); await tick(250);
    const pv = await txt(page, '#sheet-title') + ' ' + await txt(page, '#sheet-body');
    ok(!ENG.test(pv) && /support\.uruppika@gmail\.com/.test(pv) && /SMS/.test(pv), lang + ': the policy is translated, with the address kept', (pv.match(ENG) || [''])[0]);
    ok(await page.evaluate(() => { const b = document.querySelector('#sheet-body'); return b.scrollWidth <= b.clientWidth + 1; }), lang + ': it fits the sheet');
    if (lang === 'ml') await page.screenshot({ path: path.join(SHOTS, '134-privacy-ml.png') });
    await page.click('.sheet-head [data-close]'); await tick(150);
    await allSet(page); await tick(200);
    const sc = await page.$eval('[data-act=autoask]', e => e.closest('.callout').textContent);
    ok(!ENG.test(sc), lang + ': the note in Settings is translated', (sc.match(ENG) || [''])[0]);
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
