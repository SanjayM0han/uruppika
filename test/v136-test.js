// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.38: one screen that says what is connected, a notice when money left an account with no message,
// and a UPI code scanned to pay and logged in one go.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const SHOTS = path.join(ROOT, 'build', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const MOCK = require('./mock.js');
const QR = name => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'files', 'qr', name + '.jpg')).toString('base64');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-18T14:30:00+05:30').getTime();

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const calls = page => page.evaluate(() => window.__nv.calls.slice());
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.trim()));
const toastOf = async page => (await txt(page, '#toast')).replace(/Undo$/, '');
const spends = page => page.evaluate(() => { const out = []; for (const k in window.__st.files) if (/^m-/.test(k)) JSON.parse(window.__st.files[k]).items.forEach(i => out.push(i)); return out; });
const withData = f => { const d = JSON.parse(SAMPLE); f(d); return JSON.stringify(d); };
// a phone that has answered every question, with nothing waiting on Home
const DONE = f => withData(d => { d.core.ver = '1.40'; d.core.auto = Object.assign({}, d.core.auto, { on: 1, asked: 1 }); d.core.nf = { on: 0, asked: 1 }; if (f) f(d); });
const rowsOf = page => page.$$eval('#lk-list .lk', e => e.map(r => r.dataset.k + ':' + r.dataset.ok + ':' + (r.querySelector('button') ? r.querySelector('button').textContent : r.querySelector('.lk-ok') ? 'OK' : '-')));
const rowText = (page, k) => txt(page, '#lk-list .lk[data-k=' + k + '] .row-meta');
// the phone hears from the bank: messages put in the inbox, then the app comes to the front
async function feed(s, msgs, bank) {
  await s.page.evaluate(([m, b]) => { window.__st.sms = true; window.__st.inbox = { normal: m, debug: [], bank: b || [] }; window.__persist(); }, [msgs, bank || []]);
  await s.tick(5000); await s.page.evaluate(() => window.TP.onResume()); await s.tick(400);
  await firstRead(s);
}
// the question asked once, the first time the inbox can be read: read it now
async function firstRead(s) { if (await s.page.isVisible('[data-sact=now]')) { await s.page.click('[data-sact=now]'); await s.tick(400); } }
const sms = (k, ts, type, a, bal, extra) => Object.assign({ k, ts, from: 'VM-HDFCBK', type, a, ik: 'acct', id: '1234', who: '', bk: 'HDFC Bank', body: 'test ' + k }, bal == null ? {} : { bal }, extra || {});

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. is everything connected?');
  s = await open(browser, { data: DONE(), mock: { batt: false } }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=apps]'); await tick(200);
  ok(await txt(page, '#set-link') === 'Is everything connected?3 things need a look.', 'Settings has the check, and says how many things need a look', await txt(page, '#set-link'));
  await page.click('#set-link'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?' && await txt(page, '#lk-sum') === '3 things need a look.', 'it opens a sheet with the count');
  ok((await rowsOf(page)).join() === 'sms:0:Turn on,nf:0:Set it up,mail:0:-,rem:0:Allow', 'a row each for SMS, app alerts, bank emails and reminders, with the way to put it right', await rowsOf(page));
  ok(await rowText(page, 'sms') === 'Switched on, but Android has not given SMS access.' && await rowText(page, 'mail') === 'Needs app alerts first.', 'each row says what is wrong in plain words', [await rowText(page, 'sms'), await rowText(page, 'mail')]);
  await page.screenshot({ path: path.join(SHOTS, 'v136-link-bad.png') });
  await page.click('[data-sact=lkrem]'); await tick(200);
  ok((await calls(page)).indexOf('askNotif') > -1 && (await rowsOf(page))[3] === 'rem:1:OK' && await txt(page, '#lk-sum') === '2 things need a look.', 'Allow asks Android for notifications, and the row turns to OK', [await rowsOf(page), await txt(page, '#lk-sum')]);
  await page.click('[data-sact=lknf]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Bank and payment app alerts', 'Set it up says what will be read before Android’s list opens');
  await page.click('[data-sact=yes]'); await tick(200); await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Is everything connected?', 'since 1.39, coming back from Android’s list opens the same sheet again');
  ok((await rowsOf(page)).join() === 'sms:0:Turn on,nf:1:OK,mail:1:OK,batt:0:Open app settings,rem:1:OK', 'with alerts on, bank emails follow and the battery row appears', await rowsOf(page));
  ok(/^Android may stop Uruppika to save battery, and alerts are then missed\. In the app’s settings, set battery use to Unrestricted, and allow Autostart if your phone has it\.$/.test(await rowText(page, 'batt')), 'the battery row says what to change');
  await page.click('[data-sact=lksms]'); await tick(400);
  ok(await page.isVisible('#sms-why') && (await calls(page)).indexOf('askSms') < 0, 'since 1.39, Turn on first says what will be read, and Android is not asked yet');
  await page.click('[data-sact=yes]'); await tick(400);
  ok((await calls(page)).indexOf('askSms') > -1, 'Agree asks for SMS access');
  if (await page.isVisible('[data-sact=now]')) { await page.click('[data-sact=now]'); await tick(300); }   // the first reading of the inbox
  ok(await txt(page, '#sheet-title') === 'Is everything connected?', 'and the same sheet comes back by itself');
  ok((await rowsOf(page))[0] === 'sms:1:OK' && await txt(page, '#lk-sum') === 'One thing needs a look.', 'and SMS shows as connected, with one thing left', [await rowsOf(page), await txt(page, '#lk-sum')]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // the battery setting put right in Android, and the times alerts were last read
  const at = NOW - 3 * 3600000;
  s = await open(browser, { data: DONE(d => { d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.x = Object.assign({}, d.core.x, { smsAt: NOW - 86400000 - 3600000 }); }), mock: { batt: false, battFix: true, seen: at + '|' + (at - 60000) + '|0' } }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__st.notif = true; window.__persist(); window.TP.onResume(); }); await tick(300);
  await firstRead(s); await tick(8000);
  ok((await callouts(page)).indexOf('Keep the alerts coming') > -1, 'with alerts read and the battery saver in the way, Home says so', await callouts(page));
  await page.screenshot({ path: path.join(SHOTS, 'v136-home-battery.png') });
  await page.click('[data-act=linkcheck]'); await tick(250);
  ok((await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:1:OK,batt:0:Open app settings,rem:1:OK', 'Check opens the same sheet', await rowsOf(page));
  ok(await rowText(page, 'sms') === 'On. Last one read yesterday, 1:30 pm.' && await rowText(page, 'nf') === 'On. Last one read today, 11:30 am.' && /^On\. Your bank needs your email address/.test(await rowText(page, 'mail')), 'each row says when something was last read', [await rowText(page, 'sms'), await rowText(page, 'nf'), await rowText(page, 'mail')]);
  await page.screenshot({ path: path.join(SHOTS, 'v136-link.png') });
  await page.click('[data-sact=lkbatt]'); await tick(100);
  ok((await calls(page)).indexOf('openSettings') > -1, 'Open app settings opens the app’s page in Android');
  await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok((await rowsOf(page)).join() === 'sms:1:OK,nf:1:OK,mail:1:OK,batt:1:OK,rem:1:OK' && await txt(page, '#lk-sum') === 'Everything is connected.', 'back in the app, the sheet shows it is put right', [await rowsOf(page), await txt(page, '#lk-sum')]);
  await page.click('#sheet-body [data-close]'); await tick(200);
  ok((await callouts(page)).indexOf('Keep the alerts coming') < 0, 'and Home stops saying it');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.nf = { on: 1, asked: 1, chat: 1 }; }), mock: { batt: false } }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.nl = true; window.__persist(); window.TP.onResume(); }); await tick(300);
  await page.click('[data-act=battlater]'); await tick(200);
  ok((await callouts(page)).indexOf('Keep the alerts coming') < 0 && (await core(page)).x.battSeen > 0, 'Not now puts the notice away');
  await s.ctx.close();

  console.log('B. money that left with no message');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await feed(s, []);   // the check starts here: nothing older is looked at
  ok((await core(page)).x.gapFrom > 0, 'the check begins the first time messages are read', (await core(page)).x.gapFrom);
  let t0 = NOW + 60000;
  await tick(60000); await feed(s, [sms('g1', t0, 'spend', 40, 9360, { who: 'Sree Tea' })]);
  ok((await core(page)).accts['1234'].b === 9360 && !(await core(page)).al.some(x => x.t === 'gap'), 'the first balance a bank states is only a starting point', (await core(page)).al);
  let t1 = t0 + 10 * 60000;
  await tick(10 * 60000); await feed(s, [sms('g1', t0, 'spend', 40, 9360, { who: 'Sree Tea' }), sms('g2', t1, 'spend', 120, 9060, { who: 'Anna Stores' })]);
  let gap = (await core(page)).al.filter(x => x.t === 'gap');
  ok(gap.length === 1 && gap[0].a === 180 && gap[0].i === '1234' && gap[0].t0 === t0 && gap[0].ts === t1, '9,360 less a payment of 120 should leave 9,240; the bank says 9,060, so 180 went unseen', gap);
  ok(!(await callouts(page)).some(x => /with no message/.test(x)), 'nothing is said for the first quarter of an hour, in case its message is only late', await callouts(page));
  await tick(16 * 60000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  ok((await callouts(page)).indexOf('₹180 left HDFC Bank, ending 1234 with no message') > -1, 'then Home says how much left, and from which account', await callouts(page));
  ok(/^Between today, 2:31 pm and today, 2:41 pm the balance fell by ₹180 more than the payments Uruppika saw\. If you paid someone, log it\.$/.test(await txt(page, '.callout[data-al=algap] p')), 'with the two times it happened between', await txt(page, '.callout[data-al=algap] p'));
  await page.screenshot({ path: path.join(SHOTS, 'v136-gap.png') });
  const before = (await spends(page)).length;
  await page.click('[data-act=algap]'); await tick(250);
  ok(await page.inputValue('#e-amt') === '180', 'Log it opens the spend form with the amount filled in', await page.inputValue('#e-amt'));
  await page.click('#sheet .x'); await tick(250);
  ok(!(await page.isVisible('#sheet')) && (await callouts(page)).some(x => /with no message/.test(x)), 'closing the form without saving leaves the notice in place');
  await page.click('[data-act=algap]'); await tick(250);
  await page.fill('#e-note', 'Auto fare'); await page.click('#sheet [data-sact=save]'); await tick(300);
  const added = (await spends(page)).filter(i => i.a === 180);
  ok((await spends(page)).length === before + 1 && added.length === 1 && added[0].n === 'Auto fare' && added[0].m === 'upi' && !(await callouts(page)).some(x => /with no message/.test(x)) && !(await core(page)).al.some(x => x.t === 'gap'), 'saving it logs the spend and the notice goes', added);
  ok((await core(page)).accts['1234'].b === 9060, 'the account’s balance is the bank’s figure and is not moved again', (await core(page)).accts['1234'].b);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // what must not raise it
  const quiet = async (label, later, opts) => {
    const q = await open(browser, { data: DONE(opts && opts.data) });
    await feed(q, []); const a0 = NOW + 60000;
    await q.tick(60000); await feed(q, [sms('q1', a0, 'spend', 40, 9360)]);
    await q.tick(10 * 60000); await feed(q, [sms('q1', a0, 'spend', 40, 9360)].concat(later(a0)));
    await q.tick(20 * 60000); await q.page.evaluate(() => window.TP.onResume()); await q.tick(300);
    const al = (await core(q.page)).al.filter(x => x.t === 'gap'), shown = (await callouts(q.page)).filter(x => /with no message/.test(x));
    ok(opts && opts.expect ? opts.expect(al, shown) : al.length === 0 && shown.length === 0, label, [al, shown]);
    ok(!q.errs.length, 'no page errors', q.errs);
    await q.ctx.close();
  };
  await quiet('a balance that matches the payments raises nothing', a0 => [sms('q2', a0 + 600000, 'spend', 120, 9240)]);
  await quiet('money that came in unseen raises nothing', a0 => [sms('q2', a0 + 600000, 'spend', 120, 9740)]);
  await quiet('the same payment told twice raises nothing', a0 => [sms('q2', a0 + 600000, 'spend', 120, 9240), sms('q3', a0 + 610000, 'bal', 0, 9240)]);
  await quiet('a payment with no balance in its message is counted before comparing', a0 => [sms('q2', a0 + 300000, 'spend', 60, null), sms('q3', a0 + 600000, 'spend', 120, 9180)]);
  await quiet('a message for the missing amount that arrives late takes the notice back', a0 => [sms('q3', a0 + 600000, 'spend', 120, 9060), sms('q2', a0 + 300000, 'spend', 180, null)]);
  await quiet('a difference of thousands is more likely a deposit or a hold, and is left alone', a0 => [sms('q2', a0 + 600000, 'spend', 120, 1240)]);
  await quiet('a balance-only message shows a gap too', a0 => [sms('q2', a0 + 600000, 'bal', 0, 9300)], { expect: (al, shown) => al.length === 1 && al[0].a === 60 && shown.length === 1 });
  await quiet('with the switch off in Settings nothing is raised', a0 => [sms('q2', a0 + 600000, 'spend', 120, 9060)], { data: d => { d.core.x = Object.assign({}, d.core.x, { nogap: 1 }); } });

  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await feed(s, []); t0 = NOW + 60000;
  await tick(60000); await feed(s, [sms('n1', t0, 'spend', 40, 9360)]);
  await tick(600000); await feed(s, [sms('n1', t0, 'spend', 40, 9360), sms('n2', t0 + 600000, 'spend', 120, 9060)]);
  await tick(16 * 60000); await page.evaluate(() => window.TP.onResume()); await tick(300);
  const n0 = (await spends(page)).length;
  await page.click('.callout[data-al=algap] [data-act=aldrop]'); await tick(250);
  ok(!(await callouts(page)).some(x => /with no message/.test(x)) && (await spends(page)).length === n0, 'Not a spend puts the notice away and logs nothing');
  await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=apps]'); await tick(200);
  ok(await page.isChecked('[data-gap]') && /Tell me when money leaves with no message\s*On\./.test(await txt(page, '#view')), 'Settings has a switch for it, on to begin with');
  await page.click('label.switch:has([data-gap])'); await tick(200);
  ok((await core(page)).x.nogap === 1 && !(await page.isChecked('[data-gap]')), 'and it can be switched off');
  await s.ctx.close();
  // history read on a first start is not gone through for gaps
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await feed(s, [sms('h1', NOW - 7200000, 'spend', 40, 9360), sms('h2', NOW - 3600000, 'spend', 120, 9060)]);
  ok(!(await core(page)).al.some(x => x.t === 'gap'), 'messages from before the check began raise nothing', (await core(page)).al);
  await s.ctx.close();

  console.log('C. a code scanned to pay');
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await feed(s, []);   // the inbox has been read once, so the SMS that follows a payment is a new one
  ok(await page.getAttribute('#q-qr', 'aria-label') === 'Scan a code to pay' && await page.evaluate(() => { const a = document.querySelector('#q-go').getBoundingClientRect(), b = document.querySelector('#q-qr').getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 && b.width >= 48 && b.right <= window.innerWidth; }), 'Home has a button for it beside Log spend, on the same line');
  await page.screenshot({ path: path.join(SHOTS, 'v136-home.png') });
  await page.click('#q-qr'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Scan to pay' && /needs no camera permission/.test(await txt(page, '#sheet-body')), 'it says what will happen, and that no camera permission is needed', await txt(page, '#sheet-body'));
  const scan = async (name, how) => { await page.evaluate(u => { window.__nv.qr = u; }, QR(name)); await page.click('[data-sact=' + (how || 'cam') + ']'); await tick(100); };
  await scan('none'); await page.waitForFunction(() => /No QR code could be read/.test(document.querySelector('#s-err').textContent));
  ok(await txt(page, '#s-err') === 'No QR code could be read in that picture. Fill the frame with the code, hold steady, and try again.' && await page.isHidden('#qr-busy'), 'a picture with no code in it says so, and how to try again', await txt(page, '#s-err'));
  await scan('other'); await page.waitForFunction(() => /not a UPI/.test(document.querySelector('#s-err').textContent));
  ok(await txt(page, '#s-err') === 'That is not a UPI payment code.', 'a code that is not for paying is turned down');
  await scan('static'); await page.waitForSelector('#qp-go'); await tick(200);
  ok((await calls(page)).filter(x => x === 'photoTake:qr').length === 3 && !(await page.evaluate(() => window.__st.files['ph-qr'])), 'the phone’s camera app took the pictures, and none is kept');
  ok(await txt(page, '#sheet-title') === 'Pay by UPI' && await txt(page, '#qp-to') === 'Sree Tea Stallsreetea@okaxis' && await page.inputValue('#qp-amt') === '' && await page.getAttribute('#qp-chips [data-cat=tea]', 'aria-pressed') === 'true', 'a shop’s code shows who is paid, with the category guessed from the name', [await txt(page, '#qp-to'), await page.inputValue('#qp-amt')]);
  await page.screenshot({ path: path.join(SHOTS, 'v136-pay.png') });
  await page.click('#qp-go'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter the amount.' && !(await calls(page)).some(x => /^upiOpen/.test(x)), 'no amount, no payment');
  const c0 = (await spends(page)).length;
  await page.evaluate(() => { window.__nv.upiSays = 'success'; });
  await page.fill('#qp-amt', '25'); await page.click('#qp-go'); await tick(300);
  ok((await calls(page)).indexOf('upiOpen:upi://pay?pa=sreetea@okaxis&pn=Sree%20Tea%20Stall&mc=5814&cu=INR&am=25.00') > -1, 'the code goes to the UPI app as it was read, with the amount added', (await calls(page)).filter(x => /^upiOpen/.test(x)));
  let paid = (await spends(page)).filter(i => i.a === 25 && i.n === 'Sree Tea Stall');
  ok((await spends(page)).length === c0 + 1 && paid.length === 1 && paid[0].m === 'upi' && paid[0].c === 'tea' && paid[0].w === 'Sree Tea Stall' && !paid[0].s, 'and the spend is in today’s log', paid);
  ok(await toastOf(page) === 'Paid ₹25 to Sree Tea Stall, and logged.' && !(await core(page)).x.qrp && !(await callouts(page)).some(x => /go through/.test(x)), 'when the UPI app says it went through, that is all', await toastOf(page));
  // the bank's SMS for it arrives: the same entry, not a second one
  await feed(s, [sms('p1', await page.evaluate(() => Date.now()) - 500, 'spend', 25, null, { who: 'SREE TEA STALL' })]);
  paid = (await spends(page)).filter(i => i.a === 25);
  ok(paid.length === 1 && paid[0].s === 'p1' && paid[0].n === 'Sree Tea Stall', 'the bank’s SMS for it joins the same entry', paid);

  await page.evaluate(() => { window.__nv.upiSays = 'failure'; });
  await page.click('#q-qr'); await tick(250); await scan('photo'); await page.waitForSelector('#qp-go'); await tick(200);
  ok(await txt(page, '#qp-to') === 'Sree Tea Stallsreetea@okaxis', 'the same code photographed on a counter, at an angle and a little soft, is read too');
  const c1 = (await spends(page)).length;
  await page.fill('#qp-amt', '30'); await page.fill('#qp-note', 'vada'); await page.click('#qp-go'); await tick(300);
  ok((await spends(page)).length === c1 && await toastOf(page) === 'The payment did not go through. Nothing was logged.' && !(await core(page)).x.qrp, 'a payment the UPI app says failed is taken out of the log', await toastOf(page));

  await page.evaluate(() => { window.__nv.upiSays = 'none'; });
  await page.click('#q-qr'); await tick(250); await scan('amount', 'pick'); await page.waitForSelector('#qp-go'); await tick(200);
  ok((await calls(page)).indexOf('photoPick:qr') > -1 && await page.inputValue('#qp-amt') === '45' && await page.evaluate(() => document.querySelector('#qp-amt').readOnly) && /The code sets the amount\./.test(await txt(page, '#sheet-body')), 'a picture chosen from the phone works the same; a code with its amount fills it in and fixes it', await page.inputValue('#qp-amt'));
  await page.click('#qp-go'); await tick(300);
  ok((await calls(page)).indexOf('upiOpen:upi://pay?pa=milmabooth@ybl&pn=Milma%20Booth&am=45.00&cu=INR&tn=Milk') > -1, 'and goes to the UPI app unchanged', (await calls(page)).filter(x => /^upiOpen/.test(x)).slice(-1));
  ok(await txt(page, '#sheet-title') === 'Did the payment go through?' && /₹45 to Milma Booth is in today’s log\. Keep it only if the money left your account\./.test(await txt(page, '#sheet-body')), 'when the UPI app does not say how it went, the app asks', await txt(page, '#sheet-body'));
  await page.screenshot({ path: path.join(SHOTS, 'v136-ask.png') });
  await page.click('[data-sact=no]'); await tick(250);
  ok(!(await spends(page)).some(i => i.a === 45) && await toastOf(page) === 'Removed from the log.', 'No takes it out');
  await page.click('#q-qr'); await tick(250); await scan('amount'); await page.waitForSelector('#qp-go'); await tick(200);
  await page.click('#qp-go'); await tick(300); await page.click('[data-sact=yes]'); await tick(250);
  ok((await spends(page)).filter(i => i.a === 45).length === 1 && await toastOf(page) === 'Kept in the log.' && !(await core(page)).x.qrp, 'Yes keeps it');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // the app was closed while paying, or the question was left unanswered: Home asks until it is settled
  s = await open(browser, { data: DONE(d => { d.core.nf = { on: 1, asked: 1, chat: 0 }; }), mock: { upiSays: 'wait' } }); ({ page, tick } = s);
  await page.evaluate(() => { window.__st.nl = true; window.__persist(); });
  await page.click('#q-qr'); await tick(250); await scan('signed'); await page.waitForSelector('#qp-go'); await tick(200);
  ok(await txt(page, '#qp-signed') === 'This code is signed by the shop’s bank, so the amount can’t be filled in for you. Type the same amount in your UPI app.', 'a signed shop code says the amount must be typed again in the UPI app', await txt(page, '#qp-signed').catch(() => 'no hint'));
  await page.fill('#qp-amt', '310'); await page.click('#qp-go'); await tick(300);
  ok((await calls(page)).some(x => /^upiOpen:upi:\/\/pay\?pa=bazaarstores@icici&pn=Bazaar%20Stores&mc=5411&mode=02&purpose=00&orgid=159761&sign=MEUCIQ[A-Za-z0-9]+==$/.test(x)), 'and it is handed over exactly as it was read, so its signature still holds', (await calls(page)).filter(x => /^upiOpen/.test(x)));
  ok((await callouts(page)).indexOf('Did the payment go through?') > -1 && (await core(page)).x.qrp.a === 310, 'with no word back, Home asks', await callouts(page));
  await page.screenshot({ path: path.join(SHOTS, 'v136-home-ask.png') });
  await page.evaluate(n => { window.__st.notifs = n; window.__persist(); }, [{ ts: NOW + 30000, a: 310, who: 'Bazaar Stores', app: 'Google Pay', k: 'nQ', raw: 'You paid ₹310.00 to Bazaar Stores' }]);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(400);
  let big = (await spends(page)).filter(i => i.a === 310);
  ok(big.length === 1 && big[0].nt === 1 && !(await core(page)).x.qrp && (await callouts(page)).indexOf('Did the payment go through?') < 0, 'the payment app’s alert for it settles the question, and it is still one entry', big);
  await page.click('#q-qr'); await tick(250); await scan('bharat'); await page.waitForSelector('#qp-go'); await tick(200);
  ok(await txt(page, '#qp-to') === 'ANNA KIRANAannakirana@upi', 'the longer code on a shop’s stand is read for its UPI address', await txt(page, '#qp-to'));
  await page.fill('#qp-amt', '30'); await page.click('#qp-go'); await tick(300);
  ok((await calls(page)).indexOf('upiOpen:upi://pay?pa=annakirana@upi&pn=ANNA%20KIRANA&mc=5411&cu=INR&am=30.00') > -1, 'and turned into a UPI link', (await calls(page)).filter(x => /^upiOpen/.test(x)).slice(-1));
  await page.click('[data-act=qrno]'); await tick(250);
  ok(!(await spends(page)).some(i => i.a === 30) && (await callouts(page)).indexOf('Did the payment go through?') < 0, 'No on Home takes the unpaid one out');
  // a form that was filled asks before it is thrown away
  await page.click('#q-qr'); await tick(250); await scan('static'); await page.waitForSelector('#qp-go'); await tick(200);
  await page.fill('#qp-amt', '12'); await page.click('#sheet .x'); await tick(250);
  ok(await page.isVisible('#leave'), 'closing a filled payment form asks first');
  await page.click('[data-leave=drop]'); await tick(250);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DONE(), mock: { upi: false } }); ({ page, tick } = s);
  await page.click('#q-qr'); await tick(250);
  await page.evaluate(u => { window.__nv.qr = u; }, QR('static')); await page.click('[data-sact=cam]'); await tick(100); await page.waitForSelector('#qp-go'); await tick(200);
  const c2 = (await spends(page)).length;
  await page.fill('#qp-amt', '25'); await page.click('#qp-go'); await tick(300);
  ok(await txt(page, '#s-err') === 'No UPI app on this phone could open this code.' && (await spends(page)).length === c2, 'with no UPI app on the phone nothing is logged');
  await s.ctx.close();
  s = await open(browser, { data: DONE(), mock: { photo: false } }); ({ page, tick } = s);
  await page.click('#q-qr'); await tick(250); await page.click('[data-sact=cam]'); await tick(200);
  ok(await txt(page, '#s-err') === 'No picture came back. Try again.', 'backing out of the camera says so');
  await s.ctx.close();
  s = await open(browser, { data: DONE(d => { d.core.cur = 'AED'; }) }); ({ page, tick } = s);
  ok(await page.$('#q-qr') === null, 'under another currency there is no button: UPI pays in rupees');
  await s.ctx.close();

  console.log('E. Ask in Hindi and Tamil');
  const ask = async (page, tick, q) => { await page.fill('#c-in', q); await page.click('#sheet [data-sact=send]'); await tick(250); return page.evaluate(() => { const m = document.querySelectorAll('#thread .msg.coach'); return m[m.length - 1].textContent; }); };
  const latin = x => (x.replace(/“[^”]*”/g, '').match(/[A-Za-z]{3,}/g) || []).filter(w => !/^(UPI|EMI|SMS|Uruppika|HDFC|ICICI|SBI|Kotak|Axis|Bank|Card|Bus|Ticket|chai|Sree|Tea|Stall|Rent|Rahul|Kerala|Federal|Netflix|Jio|Airtel|KSEB|Gold|SIP|Emergency|Fund|Phone|undo|help)$/i.test(w));
  s = await open(browser, { data: DONE(d => { d.core.lang = 'hi'; }) }); ({ page, tick } = s);
  await page.click('[data-nav=ask]'); await tick(300);
  let a = await ask(page, tick, 'how much is left today');
  ok(/^आज ₹[\d,]+ बचे हैं \(सीमा ₹[\d,]+\)।/.test(a) && !latin(a).length, 'with the screens in Hindi, what is left today is answered in Hindi', a);
  a = await ask(page, tick, 'इस महीने कितना खर्च हुआ?');
  ok(/^इस महीने: ₹[\d,]+ खर्च हुए \(\d+ खर्च\)।$/.test(a), 'a question typed in Hindi is understood: this month’s spending', a);
  a = await ask(page, tick, 'where did my money go');
  ok(/^इस महीने ₹[\d,]+ खर्च हुए।\n/.test(a) && /\nसबसे बड़ा खर्च: ₹[\d,]+ · /.test(a) && /: ₹[\d,]+ \(\d+%\)/.test(a), 'where the money went, by category, with the biggest spend', a);
  a = await ask(page, tick, 'सैलरी कब आएगी');
  ok(/^सैलरी का दिन (कल|\d+ दिन बाद), /.test(a) && /हर महीने की \d+ तारीख दर्ज है/.test(a), 'when payday is', a);
  a = await ask(page, tick, 'what is due');
  ok((/इस महीने अभी भरना बाकी: ₹[\d,]+।$/.test(a) || /बिल/.test(a)) && !/\bDue\b|\bOverdue\b/.test(a), 'what is due, with each bill’s day in Hindi', a);
  const h0 = (await spends(page)).length;
  a = await ask(page, tick, 'chai 20 cash');
  ok(/^जोड़ दिया: ₹20 · Chai \(चाय/.test(a) && /नकद से।\n/.test(a) && /गलत हो तो “undo” लिखें।$/.test(a) && (await spends(page)).length === h0 + 1, 'a spend told in words is logged and confirmed in Hindi', a);
  a = await ask(page, tick, 'can I afford 800');
  ok(/सीमा|ले सकते हैं|नहीं।/.test(a) && !latin(a).length, 'whether something can be afforded', a);
  a = await ask(page, tick, 'help');
  ok(/^कोई खर्च बताएँ तो जोड़ दूँगा/.test(a) && /कुछ जवाब अभी अंग्रेज़ी में आते हैं।$/.test(a), 'help says what can be asked, and that some answers still come in English', a.slice(0, 80));
  a = await ask(page, tick, 'biggest spend this month');
  ok(a.length > 10 && !/Something went wrong/.test(a), 'an answer with no Hindi wording of its own still comes, in the screens’ words or in English', a);
  a = await ask(page, tick, 'hello');
  ok(/^नमस्ते। आज /.test(a), 'a greeting is answered in kind', a);
  await page.screenshot({ path: path.join(SHOTS, 'v136-ask-hi.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DONE(d => { d.core.lang = 'ta'; }) }); ({ page, tick } = s);
  await page.click('[data-nav=ask]'); await tick(300);
  a = await ask(page, tick, 'இன்று எவ்வளவு மீதம்?');
  ok(/^இன்று ₹[\d,]+ மீதம் உள்ளது \(வரம்பு ₹[\d,]+\)\./.test(a) && !latin(a).length, 'in Tamil, a question typed in Tamil: what is left today', a);
  a = await ask(page, tick, 'சம்பள நாள் எப்போது?');
  ok(/^சம்பள நாள் (நாளை|\d+ நாட்கள் கழித்து|1 நாள் கழித்து), /.test(a), 'when payday is', a);
  a = await ask(page, tick, 'இந்த மாதம் எவ்வளவு செலவு?');
  ok(/^இந்த மாதம்: ₹[\d,]+ செலவு \(\d+ செலவுகள்?\)\.$/.test(a), 'this month’s spending', a);
  a = await ask(page, tick, 'will I make it to payday');
  ok(/சம்பள நாள|தினசரிச் செலவு|போதும்|போதாது/.test(a) && !latin(a).length, 'whether the money lasts to payday', a);
  a = await ask(page, tick, 'petrol 150');
  ok(/^சேர்க்கப்பட்டது: ₹150 · Petrol \(/.test(a) && /தவறானால் “undo” என்று சொல்லுங்கள்\.$/.test(a), 'a spend told in words is confirmed in Tamil', a);
  await page.screenshot({ path: path.join(SHOTS, 'v136-ask-ta.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('[data-nav=ask]'); await tick(300);
  a = await ask(page, tick, 'आज कितना बचा है');
  ok(/^आज ₹[\d,]+ बचे हैं/.test(a), 'with the screens in English, a question in Hindi letters is still answered in Hindi', a);
  a = await ask(page, tick, 'aaj kitna bacha hai');
  ok(/left today|over today/.test(a), 'Hindi typed in English letters is understood, and answered in the screens’ language', a);
  a = await ask(page, tick, 'indha maasam evlo selavu');
  ok(/^₹[\d,]+ this month, across \d+ spends?\.$/.test(a), 'so is Tamil typed in English letters', a);
  a = await ask(page, tick, 'ഇന്ന് എത്ര ബാക്കി?');
  ok(/^ഇന്ന് ₹[\d,]+ ബാക്കിയുണ്ട്/.test(a), 'and Malayalam answers as it did', a);
  a = await ask(page, tick, 'how much is left today');
  ok(/left today|over today/.test(a) && !/[\u0900-\u097F\u0B80-\u0BFF\u0D00-\u0D7F]/.test(a), 'English stays English', a);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. what is new');
  s = await open(browser, { data: withData(d => { d.core.ver = '1.34'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 0, asked: 1 }; }) }); ({ page, tick } = s);
  ok((await callouts(page)).indexOf('New in 1.40') > -1, 'someone coming from 1.34 sees a note about 1.38', await callouts(page));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$eval('#wn-36 .row-title', e => e.map(x => x.textContent))).slice(0, 3).join('|') === 'Scan to pay|Money that left with no message|Is everything connected?', 'What’s new lists the three under 1.36', await page.$$eval('#wn-36 .row-title', e => e.map(x => x.textContent)));
  ok((await page.$$eval('#wn-35 .row-title', e => e.map(x => x.textContent))).join('|') === 'It asks before closing|App alerts, from Home|Ready for fewer bank SMS|Everything from the start|Basics or everything, on Home|The code is public|Set up once more', 'and lists 1.35 under it, which no one was sent', await page.$$eval('#wn-35 .row-title', e => e.map(x => x.textContent)));
  await s.ctx.close();
  s = await open(browser, { data: DONE() }); ({ page, tick } = s);
  await page.click('[data-nav=settings]'); await tick(200);
  await page.evaluate(() => { const b = document.querySelector('#set-about') || document.querySelector('[data-act=setsec][data-sec=about]'); b.click(); }); await tick(250);
  ok(await txt(page, '#sp-lic') === 'The QR reader: jsQR, Apache License 2.0' && fs.existsSync(path.join(ROOT, 'assets', 'qr-licence.txt')), 'About and support names the QR reader and its licence, and the licence is in the app');
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(2); });
