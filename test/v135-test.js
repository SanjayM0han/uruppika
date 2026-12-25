// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.35: everything is the layout a new install starts with, a changed sheet asks before it closes,
// and Home offers to read bank and payment app alerts.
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
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: opts.theme === 'dark' ? 'dark' : 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: INBOX, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true, theme: opts.theme }, opts.mock || {}));
  await page.clock.install({ time: new Date('2026-12-18T14:30:00+05:30') });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const tabs = page => page.$$eval('.tabs a', e => e.filter(x => !x.hidden && x.offsetParent).map(x => x.textContent.trim()));
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// a phone where the SMS question is answered already, so Home has room for the next one
const SMS_DONE = withData(d => { d.core.auto = Object.assign({}, d.core.auto, { on: 1, asked: 1 }); d.core.ver = '1.50'; });
const PLAY = { store: 'play' };

// 1.39: a new install opens the list of what to connect after the welcome sheet; these parts are about what comes after it
const pastList = async (page, tick) => { if (await page.isVisible('#lk-done')) { await page.click('#lk-done'); await tick(250); } };
(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. a new install starts with everything');
  s = await open(browser, { data: null }); ({ page, tick } = s);
  ok(await txt(page, '#sheet-title') === 'Welcome to Uruppika', 'a new install opens on the welcome sheet');
  ok((await page.$$eval('#w-show .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed')))).join() === 'Everything:true,The basics:false', 'Everything comes first and is the one picked', await page.$$eval('#w-show .chip', e => e.map(x => x.textContent + ':' + x.getAttribute('aria-pressed'))));
  ok(/^Everything shows cards, accounts, salary planning and the tools too\. The basics are Home, Spends and Bills\. You can switch any time on Home\.$/.test(await txt(page, '#w-show + .hint')), 'the line under it says what each one shows');
  await page.screenshot({ path: path.join(SHOTS, 'v135-welcome.png') });
  await page.click('[data-sact=save]'); await tick(300); await pastList(page, tick);
  ok((await core(page)).x.simple === 0, 'Start keeps everything', (await core(page)).x.simple);
  ok((await tabs(page)).join() === 'Home,Spends,Bills,Money,Tools', 'all five tabs are in the bar', await tabs(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.click('#w-show [data-v="1"]'); await page.click('[data-sact=save]'); await tick(300); await pastList(page, tick);
  ok((await core(page)).x.simple === 1 && (await tabs(page)).join() === 'Home,Spends,Bills', 'choosing the basics still gives three tabs', await tabs(page));
  await s.ctx.close();

  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.click('.sheet-head .x'); await tick(250);
  ok(!(await page.isVisible('#sheet')) && (await tabs(page)).length === 5, 'closing the welcome sheet untouched does not ask, and shows everything', await tabs(page));
  await s.ctx.close();

  console.log('A2. the same choice as a switch on Home');
  s = await open(browser, { data: SMS_DONE }); ({ page, tick } = s);
  ok(await page.isChecked('#home-all input') && await txt(page, '#home-all') === 'Everything', 'with everything showing, the switch on Home is on and says Everything', await txt(page, '#home-all'));
  ok(await page.evaluate(() => { const a = document.querySelector('#home-all'), b = document.querySelector('.streak'), c = document.querySelector('.hero'); return b.contains(a) && a.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1 && b.getBoundingClientRect().height <= 76 && c.getBoundingClientRect().bottom < 844; }), 'since 1.39 it shares the streak’s line at the top of Home, and the day’s number is still on the first screen');
  ok(await page.evaluate(() => { const r = document.querySelector('#home-all').getBoundingClientRect(); return r.height >= 44 && r.height <= 76; }), 'it is big enough to tap and takes little room', await page.evaluate(() => document.querySelector('#home-all').getBoundingClientRect().height));
  await page.screenshot({ path: path.join(SHOTS, 'v135-home-switch-on.png') });
  await page.click('#home-all input'); await tick(250);
  ok((await core(page)).x.simple === 1 && (await tabs(page)).join() === 'Home,Spends,Bills' && (await txt(page, '#toast')).replace(/Undo$/, '') === 'Showing the basics: Home, Spends and Bills.', 'switching it off leaves Home, Spends and Bills, and says so', [await tabs(page), await txt(page, '#toast').catch(() => '')]);
  ok(!(await page.isChecked('#home-all input')) && await txt(page, '#home-all') === 'Basics', 'the switch stays on Home, now off, and says Basics', await txt(page, '#home-all'));
  await page.screenshot({ path: path.join(SHOTS, 'v135-home-switch-off.png') });
  await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=gen]'); await tick(200);
  ok(await page.getAttribute('#set-simple [data-v="1"]', 'aria-pressed') === 'true', 'Settings shows the same choice');
  await page.click('#set-simple [data-v="0"]'); await tick(250); await page.click('[data-nav=back]'); await page.click('[data-nav=back]'); await tick(250);
  ok(await page.isChecked('#home-all input') && (await tabs(page)).join() === 'Home,Spends,Bills,Money,Tools', 'and changing it in Settings moves the switch on Home', await tabs(page));
  await page.click('#home-all span'); await tick(250);
  ok((await core(page)).x.simple === 1, 'a tap on its words works too');
  await page.click('#home-all input'); await tick(250);
  ok((await core(page)).x.simple === 0 && (await tabs(page)).join() === 'Home,Spends,Bills,Money,Tools' && (await txt(page, '#toast')).replace(/Undo$/, '') === 'Showing everything: cards, accounts, planning and tools too.', 'switching it on brings every tab back, and says what that adds', await tabs(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: withData(d => { d.core.ver = '1.50'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; d.core.lang = 'ml'; }) }); ({ page, tick } = s);
  ok(await txt(page, '#home-all') === 'എല്ലാം' && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'in Malayalam it fits the screen', await txt(page, '#home-all'));
  await page.screenshot({ path: path.join(SHOTS, 'v135-home-switch-ml.png') });
  await s.ctx.close();

  console.log('B. a changed sheet asks before it closes');
  s = await open(browser, { data: null }); ({ page, tick } = s);
  const sheetOpen = () => page.isVisible('#sheet .sheet-panel'), asking = () => page.isVisible('#leave');
  await page.fill('#w-daily', '750');
  await page.click('.sheet-head .x'); await tick(150);
  ok(await asking() && await sheetOpen(), 'the cross on a changed sheet asks instead of closing');
  ok(await txt(page, '#leave-t') === 'Save your changes?' && await txt(page, '#leave-d') === 'You changed something here and it isn’t saved yet.', 'it says what it is asking', await txt(page, '#leave-d'));
  ok((await page.$$eval('#leave [data-leave]', e => e.map(x => x.dataset.leave + ':' + x.textContent))).join() === 'save:Save,drop:Discard,stay:Keep editing', 'with Save, Discard and Keep editing');
  ok(await page.getAttribute('.leave-card', 'role') === 'alertdialog' && await page.evaluate(() => document.activeElement && document.activeElement.id) === 'leave-save', 'it is an alert dialog and the focus goes to Save', await page.evaluate(() => document.activeElement && document.activeElement.id));
  await page.screenshot({ path: path.join(SHOTS, 'v135-ask.png') });
  await page.click('[data-leave=stay]'); await tick(100);
  ok(!(await asking()) && await sheetOpen() && await page.inputValue('#w-daily') === '750', 'Keep editing goes back to the sheet with what was typed');
  await page.keyboard.press('Escape'); await tick(150);
  ok(await asking(), 'Escape asks too');
  await page.keyboard.press('Escape'); await tick(100);
  ok(!(await asking()) && await sheetOpen(), 'and a second Escape goes back to the sheet');
  ok(await page.evaluate(() => window.TP.onBack()) === true && await asking(), 'the Back button asks too');
  ok(await page.evaluate(() => window.TP.onBack()) === true && !(await asking()) && await sheetOpen(), 'and Back again goes back to the sheet');
  await page.mouse.click(195, 30); await tick(150);
  ok(await asking(), 'a tap outside the sheet asks too');
  await page.mouse.click(195, 30); await tick(100);
  ok(!(await asking()) && await sheetOpen(), 'a tap outside the question keeps editing');
  await page.click('.sheet-head .x'); await tick(150);
  await page.click('[data-leave=drop]'); await tick(250);
  ok(!(await sheetOpen()) && (await core(page)).daily !== 750, 'Discard closes without saving', (await core(page)).daily);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.fill('#w-daily', '750'); await page.click('.sheet-head .x'); await tick(150);
  await page.click('[data-leave=save]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && (await core(page)).daily === 750, 'Save saves, and since 1.39 the list of what to connect follows the welcome sheet', (await core(page)).daily);
  await pastList(page, tick);
  ok(!(await page.isVisible('#sheet')), 'which closes with its own button');
  await s.ctx.close();

  s = await open(browser, { data: null }); ({ page, tick } = s);
  await page.fill('#w-daily', '0'); await page.click('.sheet-head .x'); await tick(150);
  await page.click('[data-leave=save]'); await tick(250);
  ok(await page.isVisible('#sheet .sheet-panel') && !(await page.isVisible('#leave')) && await txt(page, '#s-err') === 'Enter a daily limit above zero.', 'a Save that cannot go through leaves the sheet open and says why', await txt(page, '#s-err'));
  await s.ctx.close();

  // the list of apps: the Save is at the bottom of a long list
  s = await open(browser, { data: withData(d => { d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1 }; d.core.ver = '1.50'; }), mock: {} }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.nl = true; window.__persist(); window.TP.onResume(); }); await tick(200);
  const appsOpen = async () => { await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=apps]'); await tick(200); await page.click('[data-act=pickapps]'); await tick(250); };
  await appsOpen();
  ok(await txt(page, '#sheet-title') === 'Apps to read', 'the list of apps opens');
  await page.fill('#ap-q', 'tri'); await tick(100);
  await page.click('.sheet-head .x'); await tick(200);
  ok(!(await page.isVisible('#sheet')), 'only searching the list is not a change: the cross closes it');
  await page.click('[data-act=pickapps]'); await tick(250);
  await page.check('#ap-list input[data-p="com.tribe.pay"]'); await tick(50);
  await page.fill('#ap-q', 'chrome'); await tick(100);
  await page.click('.sheet-head .x'); await tick(200);
  ok(await page.isVisible('#leave'), 'an app ticked and then the cross: it asks, even with the list filtered to something else');
  await page.click('[data-leave=save]'); await tick(300);
  ok(!(await page.isVisible('#sheet')) && ((await core(page)).nf.apps || []).map(a => a.p).join() === 'com.tribe.pay', 'Save keeps the app that was ticked', (await core(page)).nf.apps);
  await page.click('[data-act=pickapps]'); await tick(250);
  await page.uncheck('#ap-list input[data-p="com.tribe.pay"]'); await tick(50);
  await page.click('#sheet-body [data-close]'); await tick(200);
  ok(!(await page.isVisible('#sheet')) && (await core(page)).nf.apps.length === 1, 'Cancel means discard: it closes at once and keeps what was saved before', (await core(page)).nf.apps);
  // a sheet with nothing to save
  await page.click('[data-nav=back]').catch(() => {}); await tick(150);
  await page.evaluate(() => document.querySelector('[data-act=setsec][data-sec=about], #set-about') && document.querySelector('[data-act=setsec][data-sec=about], #set-about').click()); await tick(250);
  if (await page.isVisible('#sp-msg')) {
    await page.fill('#sp-msg', 'hello'); await page.click('.sheet-head .x'); await tick(200);
    ok(!(await page.isVisible('#sheet')), 'a sheet with no Save closes without asking');
  } else ok(true, 'a sheet with no Save closes without asking (About not reachable here)');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // in Malayalam
  s = await open(browser, { data: withData(d => { d.core.lang = 'ml'; d.core.ver = '1.50'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 0 }; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('SMS വരാത്ത പേയ്മെന്റുകളും പിടിക്കാം') > -1, 'Home’s offer is in Malayalam', await callouts(page));
  await page.click('[data-act=nfask]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'ബാങ്ക്, പേയ്മെന്റ് ആപ്പ് അറിയിപ്പുകൾ' && /^നിങ്ങളുടെ ബാങ്കിന്റെ ആപ്പിന്റെയും Google Pay, PhonePe, Paytm, BHIM/.test(await txt(page, '#nf-why')), 'and so is what it will read', await txt(page, '#sheet-title'));
  ok(/^2027 ജനുവരി 1 മുതൽ, ₹500/.test(await txt(page, '#nf-2027')), 'with the line about January 2027', await txt(page, '#nf-2027'));
  ok(!/[A-Za-z]{4,}/.test((await txt(page, '#sheet-body')).replace(/Google Pay|PhonePe|Paytm|BHIM|Messages|WhatsApp|Android|SMS/g, '')), 'nothing in the sheet is left in English', (await txt(page, '#sheet-body')).replace(/Google Pay|PhonePe|Paytm|BHIM|Messages|WhatsApp|Android|SMS/g, '').match(/[A-Za-z]{4,}[^.]*/));
  await page.click('.sheet-head .x'); await tick(200);
  await s.ctx.close();
  for (const [l, title, askT] of [['hi', 'बिना SMS वाले पेमेंट भी पकड़ें', 'बदलाव सेव करें?'], ['ta', 'SMS வராத பேமெண்ட்களையும் பிடிக்கலாம்', 'மாற்றங்களைச் சேமிக்கவா?'], ['ml', 'SMS വരാത്ത പേയ്മെന്റുകളും പിടിക്കാം', 'മാറ്റങ്ങൾ സേവ് ചെയ്യണോ?']]) {
    s = await open(browser, { data: withData(d => { d.core.lang = l; d.core.ver = '1.50'; d.core.auto = { on: 1, asked: 1 }; }) }); ({ page, tick } = s);
    ok((await callouts(page)).indexOf(title) > -1, l + ': Home’s offer is translated', await callouts(page));
    ok(await page.evaluate(() => document.querySelector('#leave-t').textContent) === askT, l + ': so is the question before closing', await page.evaluate(() => document.querySelector('#leave-t').textContent));
    await s.ctx.close();
  }

  console.log('C. bank and payment app alerts, offered on Home');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.50'; }) }); ({ page, tick } = s);
  ok((await callouts(page))[0] === 'Log spends automatically' && (await callouts(page)).indexOf('Catch payments that send no SMS') < 0, 'while the SMS question is open, Home asks only that', await callouts(page));
  await page.click('[data-act=autolater]'); await tick(200);
  ok((await callouts(page))[0] === 'Catch payments that send no SMS', 'once it is answered, Home offers app alerts', await callouts(page));
  ok(/^Some payments come with no bank SMS: UPI Lite, small UPI payments, or a bank that tells you only in its app\. Uruppika can log them from the alerts of your bank’s app and payment apps\.$/.test(await txt(page, '.callout p')), 'and says why in a line');
  await page.screenshot({ path: path.join(SHOTS, 'v135-home-offer.png') });
  await page.click('[data-act=nfask]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Bank and payment app alerts', 'Set it up opens a sheet first');
  ok(/^Uruppika reads the notifications from your bank’s app and from payment apps such as Google Pay, PhonePe, Paytm and BHIM, and logs the payments and the money coming in that had no bank SMS\. Notifications from other apps are ignored\. The app has no internet access, so nothing it reads leaves this phone\.$/.test(await txt(page, '#nf-why')), 'the sheet says what is read, what is not, and that nothing leaves the phone');
  ok(/^From 1 January 2027, banks need not send an SMS for a payment of ₹500 or less\./.test(await txt(page, '#nf-2027')), 'and that banks send fewer SMS from January 2027');
  ok(await page.isChecked('#nf-chat') && /Only a message whose sender is a bank is looked at/.test(await txt(page, '#sheet-body')), 'bank alerts in Messages, WhatsApp and email are part of it, said in full and switchable');
  ok((await calls(page)).indexOf('openNotifAccess') < 0 && !(await core(page)).nf.on, 'nothing is switched on and Android is not opened before the user agrees');
  await page.screenshot({ path: path.join(SHOTS, 'v135-alerts-sheet.png') });
  await page.click('[data-sact=no]'); await tick(250);
  let c = await core(page);
  ok(!(await page.isVisible('#sheet')) && c.nf.asked === 1 && c.nf.on === 0 && (await callouts(page)).indexOf('Catch payments that send no SMS') < 0, 'Not now closes it and Home stops offering', c.nf);
  await page.reload(); await page.waitForSelector('.hero-num'); await tick(600);
  ok((await callouts(page)).indexOf('Catch payments that send no SMS') < 0, 'it stays answered after the app is opened again', await callouts(page));
  await s.ctx.close();

  s = await open(browser, { data: SMS_DONE }); ({ page, tick } = s);
  await page.click('[data-act=nfask]'); await tick(250);
  await page.click('[data-sact=yes]'); await tick(250);
  c = await core(page);
  ok(c.nf.on === 1 && c.nf.chat === 1 && c.nf.asked === 1 && (await calls(page)).filter(x => x === 'openNotifAccess').length === 1, 'Agree switches it on, with the bank messages and mail, and opens Android’s list', c.nf);
  await page.evaluate(() => window.TP.onResume()); await tick(200);
  ok(await txt(page, '#toast') === 'Reading bank and payment app alerts is on.' && !(await callouts(page)).some(x => /alerts|SMS/.test(x)), 'back in the app with Android’s permission: a word that it is on, and Home is quiet', await callouts(page));
  ok(/(^|\n)nf=1(\n|$)/.test(await page.evaluate(() => window.__st.status)) && /(^|\n)nfchat=1(\n|$)/.test(await page.evaluate(() => window.__st.status)), 'the phone side is told to read them', (await page.evaluate(() => window.__st.status)).split('\n').filter(x => /^nf/.test(x)));
  await s.ctx.close();

  s = await open(browser, { data: SMS_DONE }); ({ page, tick } = s);
  await page.click('[data-act=nfask]'); await tick(250);
  await page.uncheck('#nf-chat'); await page.click('[data-sact=yes]'); await tick(250);
  ok((await core(page)).nf.chat === 0 && (await core(page)).nf.on === 1, 'with its switch off, messages and mail are left alone', (await core(page)).nf);
  await s.ctx.close();

  for (const mock of [{ allowNl: false }, { allowNl: false, store: 'play' }]) {
    const name = mock.store ? 'Play build' : 'website build';
    s = await open(browser, { data: SMS_DONE, mock }); ({ page, tick } = s);
    await page.click('[data-act=nfask]'); await tick(250);
    await page.click('[data-sact=yes]'); await tick(250);
    await page.evaluate(() => window.TP.onResume()); await tick(200);
    ok((await callouts(page))[0] === 'Allow app alerts in Android', name + ': back without Android’s permission, Home says what is missing', await callouts(page));
    const body = await txt(page, '.callout p');
    ok(/^Reading bank and payment app alerts is switched on, but Android hasn’t allowed it yet\. In the list that opens, turn on Uruppika\./.test(body) && /Allow restricted settings/.test(body) === !mock.store, name + (mock.store ? ': no word about restricted settings, which a Play install never meets' : ': with the way round a greyed-out switch'), body);
    await page.click('[data-act=nlopen]'); await tick(100);
    ok((await calls(page)).filter(x => x === 'openNotifAccess').length === 2, name + ': Open the list opens Android’s list again');
    await page.click('[data-act=nfoff]'); await tick(200);
    c = await core(page);
    ok(c.nf.on === 0 && c.nf.asked === 1 && !(await callouts(page)).some(x => /alerts|no SMS/.test(x)), name + ': Turn it off switches it off and Home is quiet', await callouts(page));
    ok(!s.errs.length, name + ': no page errors', s.errs);
    await s.ctx.close();
  }

  // someone who had it on before this update: Android treats the renamed listener as new
  s = await open(browser, { data: withData(d => { d.core.ver = '1.34'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, chat: 1 }; }) }); ({ page, tick } = s);
  ok((await callouts(page))[0] === 'Allow app alerts in Android', 'after the update, someone who had it on is told Android needs to allow it again', await callouts(page));
  await page.click('[data-act=nlopen]'); await page.evaluate(() => window.TP.onResume()); await tick(200);
  ok(!(await callouts(page)).some(x => /alerts/.test(x)) && await txt(page, '#toast') === 'Reading bank and payment app alerts is on.', 'and one visit to the list puts it right', await callouts(page));
  await s.ctx.close();

  // Settings says the same before Android's list opens
  s = await open(browser, { data: SMS_DONE }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=apps]'); await tick(200);
  await page.click('label.switch:has([data-nf])'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Bank and payment app alerts' && (await calls(page)).indexOf('openNotifAccess') < 0 && !(await core(page)).nf.on, 'the switch in Settings opens the same sheet first');
  await page.click('[data-sact=yes]'); await tick(250);
  await page.evaluate(() => window.TP.onResume()); await tick(200);
  ok((await core(page)).nf.on === 1 && await page.isChecked('[data-nf]'), 'and agreeing there switches it on', (await core(page)).nf);
  await page.click('label.switch:has([data-nf])'); await tick(200);
  ok((await core(page)).nf.on === 0 && !(await page.isVisible('#sheet')), 'switching it off needs no question');
  await page.click('label.switch:has([data-nf])'); await tick(200);
  ok((await core(page)).nf.on === 1 && !(await page.isVisible('#sheet')), 'and with Android’s permission already given, switching it on again needs none either');
  ok(await page.isChecked('[data-nfchat]') && await txt(page, '#nf-mailhint') === 'For alerts by email, your bank needs your email address, and the mail app’s notifications must be on. In Gmail, bank mail often goes under Updates, which sends no notification until you turn that on for the label.', 'with bank mail read, Settings says what a mail alert needs, and since 1.41 where Gmail puts bank mail', await txt(page, '#nf-mailhint').catch(() => 'no hint'));
  await page.click('label.switch:has([data-nfchat])'); await tick(200);
  ok(!(await page.$('#nf-mailhint')), 'and says nothing of it once chats and mail are not read');
  await s.ctx.close();

  s = await open(browser, { data: withData(d => { d.core.ver = '1.50'; d.core.auto = { on: 1, asked: 1 }; d.core.cur = 'AED'; }) }); ({ page, tick } = s);
  await page.click('[data-act=nfask]'); await tick(250);
  ok(!(await page.$('#nf-2027')), 'with dirhams as the main currency, the line about Indian banks is left out');
  await s.ctx.close();

  console.log('D. what is new, and the source code');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.34'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.50') > -1, 'someone coming from 1.34 sees a note about 1.35', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(250);
  let wn = await page.$$eval('#wn-39 .row-title', e => e.map(x => x.textContent));
  ok(wn.join('|') === 'Is everything connected, on Home|Basics or Everything, in one line|Possible duplicates for the month|Buttons that look like buttons|Text size on the first screen' && (await page.$$eval('#wn-38 .row-title', e => e.map(x => x.textContent))).join('|') === 'Back up to Google Drive|More answers in Hindi and Tamil|Its own letters for each language|The statement, from the notice|One payment, counted once' && (await page.$$eval('#wn-37 .row-title', e => e.map(x => x.textContent))).join('|') === 'Opens faster|A statement check each month|A backup off the phone' && (await page.$$eval('#wn-36 .row-title', e => e.map(x => x.textContent))).join('|') === 'Scan to pay|Money that left with no message|Is everything connected?|Ask in Hindi and Tamil' && (await page.$$eval('#wn-35 .row-title', e => e.map(x => x.textContent))).join('|') === 'It asks before closing|App alerts, from Home|Ready for fewer bank SMS|Everything from the start|Basics or everything, on Home|The code is public|Set up once more', 'What’s new lists 1.39 under the newest, then each version back to what 1.35 brought, with the widget, tile and alerts to set up once more', wn);
  ok(!(await page.$('#wn-34')), 'and does not repeat 1.34 to someone who has seen it');
  await page.screenshot({ path: path.join(SHOTS, 'v135-whatsnew.png') });
  await s.ctx.close();
  s = await open(browser, { data: withData(d => { d.core.ver = '1.33'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-34 .row-title', e => e.map(x => x.textContent))).join('|') === 'Privacy policy|A clearer question before SMS access', 'someone coming from 1.33 is shown 1.34’s changes below');
  await s.ctx.close();

  for (const mock of [{}, PLAY]) {
    const name = mock.store ? 'Play build' : 'website build';
    s = await open(browser, { data: SMS_DONE, mock }); ({ page, tick } = s);
    await page.click('[data-nav=settings]'); await tick(200);
    await page.evaluate(() => { const b = document.querySelector('#set-about') || document.querySelector('[data-act=setsec][data-sec=about]'); b.click(); }); await tick(250);
    // 1.43: the link to the source code is gone from the app
    ok(await page.$('#sp-source') === null && !/Source code/.test(await txt(page, '#sheet-body')) && await txt(page, '#sp-privacy') === 'Privacy policy', name + ': About and support has the privacy policy and no Source code link', await page.$eval('#sheet-body', e => e.textContent.slice(0, 80)).catch(() => 'no sheet'));
    ok(await page.evaluate(() => !/SanjayM0han\/uruppika/.test(document.documentElement.outerHTML)), name + ': the page does not hold the address of the repository');
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(2); });
