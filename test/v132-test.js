// 1.32: the developer's UPI code under Buy me a chai, on the page and as a picture to share.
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
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
// Words that stay in Latin letters on purpose: names of things, units and abbreviations people know by those letters.
const KEEP = ['Uruppika', 'Drive', 'SMS', 'EMI', 'EMIs', 'UPI', 'PDF', 'Excel', 'CSV', 'WhatsApp', 'Android', 'PF', 'EPF', 'PPF', 'NPS', 'ELSS', 'HRA', 'SIP', 'KSEB', 'PAN', 'PIN', 'SIM', 'UAE', 'INR', 'AED', 'USD', 'PUC', 'NACH', 'Lite', 'Autopay', 'Mandates', 'PhonePe', 'Google', 'Pay', 'GPay', 'Paytm', 'BHIM', 'English', 'Sanjay', 'Mohan', 'CIBIL', 'KSFE', 'chai', 'cash', 'lunch', 'aed', 'name', 'bank', 'Arun', 'Rahul', 'Amazon', 'LinkedIn', 'Instagram', 'GitHub', 'Visa', 'RuPay', 'Mastercard', 'Dinner', 'kotakbank', 'sanjaymohan', 'gmail', 'com', 'https', 'www', 'pages', 'dev'];
// What is on show in Latin letters that is neither one of those nor a name out of the person's own data.
const leftIn = (page, sel) => page.evaluate(a => {
  const own = {};
  const take = v => { if (typeof v === 'string') { if (/^[a-z0-9_-]+$/.test(v)) return; (v.match(/[A-Za-z][A-Za-z']+/g) || []).forEach(w => { own[w.toLowerCase()] = 1; }); } else if (v && typeof v === 'object') Object.keys(v).forEach(k => take(v[k])); };
  Object.keys(window.__st.files).forEach(f => { try { take(JSON.parse(window.__st.files[f])); } catch (e) {} });
  a[1].forEach(w => { own[w.toLowerCase()] = 1; });
  const out = [];
  document.querySelectorAll(a[0] + ' *').forEach(e => {
    if (e.closest('[data-keep]') || /^(SCRIPT|STYLE|TEXTAREA|OPTION|SVG|svg)$/.test(e.nodeName) || e.closest('svg')) return;
    if (!e.getClientRects().length) return;
    e.childNodes.forEach(n => {
      if (n.nodeType !== 3) return;
      const rest = (n.nodeValue.replace(/\b80(C|D|G|CCD|TTA|E)\b/g, '').match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => w.length > 2 && !own[w.toLowerCase()]);
      if (rest.length) out.push(rest.join(' '));
    });
  });
  return out;
}, [sel, KEEP]);

const calls = page => page.evaluate(() => window.__nv.calls.slice());
const xOf = async page => (await core(page)).x;
const heads = page => page.$$eval('#view h2', e => e.filter(x => !x.hidden && x.getClientRects().length).map(x => x.textContent.trim()));
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
const chips = page => page.$$eval('#home-short .chip', e => e.map(x => x.textContent.trim()));
const toolsShown = page => page.$$eval('#view ul.list[id^="tools-"] > li', e => e.filter(x => !x.hidden && x.getClientRects().length).map(x => x.querySelector('.row-title').textContent.trim()));


const qbox = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
const QR = JSON.parse(fs.readFileSync(path.join(__dirname, 'qr-expected.json'), 'utf8'));
// The squares as the page draws them, read back off the picture's path, one row of 0s and 1s each.
const drawn = page => page.$eval('#sp-qr svg', svg => { const vb = svg.getAttribute('viewBox').split(' ').map(Number), n = vb[2] - 8, g = Array.from({ length: n }, () => Array(n).fill('0')); const d = svg.querySelector('path').getAttribute('d'); const re = /M(\d+) (\d+)h(\d+)v1h-(\d+)z/g; let m, used = 0; while ((m = re.exec(d))) { used += m[0].length; for (let i = 0; i < +m[3]; i++) g[+m[2] - 4][+m[1] - 4 + i] = '1'; } return { box: vb.join(' '), rows: g.map(r => r.join('')), whole: used === d.length, paper: svg.querySelector('rect').getAttribute('fill'), ink: svg.querySelector('path').getAttribute('fill') }; });
const want = QR.rows.map(r => r.split('').map(ch => parseInt(ch, 16).toString(2).padStart(4, '0')).join('').slice(0, QR.rows.length));
const openChai = async (page, tick) => { await page.click('[data-nav=settings]'); await tick(200); await page.click('#set-made [data-act=chai]'); await tick(250); };

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. the code under Buy me a chai');
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await openChai(page, tick);
  ok(await txt(page, '#sheet-title') === 'Buy me a chai' && await txt(page, '#sp-qr-h') === 'Or scan this code' && await page.isVisible('#sp-qr svg'), 'the chai page has a code to scan under the buttons', await txt(page, '#sp-qr-h'));
  let q = await drawn(page);
  ok(q.box === '0 0 41 41' && q.whole && q.rows.length === 33 && q.rows.join('\n') === want.join('\n'), 'it is the 33 by 33 code made from his bank’s own link, with four clear squares around it', [q.box, q.whole, q.rows.length]);
  ok(QR.link === 'upi://pay?pa=sanjaymohan@kotakbank&pn=SANJAY%20MOHAN' && (await txt(page, '#sp-upi')) === 'sanjaymohan@kotakbank', 'the link in it is the ID shown above it', QR.link);
  ok(q.paper === '#fff' && q.ink === '#000', 'black on white', [q.paper, q.ink]);
  ok(await page.getAttribute('#sp-qr', 'role') === 'img' && await page.getAttribute('#sp-qr', 'aria-label') === 'A QR code to pay by UPI', 'a screen reader is told what the picture is', await page.getAttribute('#sp-qr', 'aria-label'));
  ok(await txt(page, '#sp-qr-hint') === 'From another phone, scan it with any UPI app. The amount is typed there.', 'a line says how to use it', await txt(page, '#sp-qr-hint'));
  let b = await qbox(page, '#sp-qr');
  ok(b.w >= 200 && b.w <= 240 && Math.abs(b.w - b.h) <= 2, 'it is square and big enough for a camera', b);
  const order = await page.$$eval('#sheet-body [id]', e => e.map(x => x.id).filter(i => /^sp-(n|tips|upi|safe|qr-h|qr|qr-hint)$/.test(i)).join(' '));
  ok(order === 'sp-n sp-tips sp-upi sp-safe sp-qr-h sp-qr sp-qr-hint', 'paying from this phone still comes first', order);
  await page.click('#sheet [data-sact=pay]'); await tick(100);
  ok((await calls(page)).pop() === 'upi:sanjaymohan@kotakbank|Sanjay Mohan|50|Uruppika chai', 'and works as it did', (await calls(page)).slice(-1));
  ok(await txt(page, '#sheet [data-sact=shareqr]') === 'Share the code', 'there is a button to share the code', await txt(page, '#sheet [data-sact=shareqr]'));
  await page.click('#sheet [data-sact=shareqr]'); await tick(150);
  ok((await calls(page)).pop() === 'shareImage:uruppika-upi.png:Sanjay Mohan, sanjaymohan@kotakbank', 'it hands a picture to the share screen, with the name and the ID as its words', (await calls(page)).slice(-1));
  const pic = await page.evaluate(() => new Promise(res => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight, png: window.__nv.image.b.slice(0, 5) }); i.onerror = () => res({ w: 0 }); i.src = 'data:image/png;base64,' + window.__nv.image.b; }));
  ok(pic.w === 1080 && pic.h === 1350 && pic.png === 'iVBOR', 'the picture is a PNG of 1080 by 1350', pic);
  fs.writeFileSync(path.join(SHOTS, '132-qr-share.png'), Buffer.from(await page.evaluate(() => window.__nv.image.b), 'base64'));
  // every square of the code is on the picture where it should be: the middle of each is read back
  const onPic = await page.evaluate(() => new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const n = 33, P = 800, px = 140, py = 220, m = Math.floor(P / (n + 8)), off = Math.round((P - m * n) / 2); const rows = []; for (let y = 0; y < n; y++) { let r = ''; for (let x = 0; x < n; x++) { const d = g.getImageData(px + off + x * m + (m >> 1), py + off + y * m + (m >> 1), 1, 1).data; r += d[0] < 128 ? '1' : '0'; } rows.push(r); } const edge = g.getImageData(px + off - m, py + off - m, 1, 1).data; res({ rows, quiet: edge[0] > 250 && edge[1] > 250 && edge[2] > 250, m, clear: Math.round((off) / m * 10) / 10 }); }; i.src = 'data:image/png;base64,' + window.__nv.image.b; }));
  ok(onPic.rows.join('\n') === want.join('\n') && onPic.quiet && onPic.m >= 16 && onPic.clear >= 4, 'the same code is on the picture, with white around it', [onPic.m, onPic.clear, onPic.quiet]);
  await page.evaluate(() => { document.querySelector('#sp-qr').scrollIntoView({ block: 'center' }); }); await still(page); await page.screenshot({ path: path.join(SHOTS, '132-chai-qr.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  s = await open(browser, { mock: { shareImage: false } }); page = s.page; tick = s.tick;
  await openChai(page, tick); await page.click('#sheet [data-sact=shareqr]'); await tick(150);
  ok(await toastOf(page) === 'Couldn’t share the code.', 'if the share screen will not open, it says so', await toastOf(page));
  await s.ctx.close();

  s = await open(browser, { theme: 'dark', width: 320 }); page = s.page; tick = s.tick;
  await openChai(page, tick); q = await drawn(page); b = await qbox(page, '#sp-qr');
  ok(q.paper === '#fff' && q.ink === '#000' && q.rows.join('') === want.join('') && await page.$eval('#sp-qr', e => getComputedStyle(e).backgroundColor) === 'rgb(255, 255, 255)', 'in the dark theme the code stays black on white', [q.paper, q.ink]);
  ok(await overflow(page) <= 0 && b.w >= 200, 'on a narrow phone it fits and is not shrunk', [await overflow(page), b]);
  await page.evaluate(() => { document.querySelector('#sp-qr').scrollIntoView({ block: 'center' }); }); await still(page); await page.screenshot({ path: path.join(SHOTS, '132-chai-qr-dark-320.png') });
  await s.ctx.close();

  console.log('B. what is new');
  const old = JSON.parse(SAMPLE); old.core.ver = '1.31';
  s = await open(browser, { data: JSON.stringify(old) }); page = s.page; tick = s.tick;
  ok(/New in 1\.43\s*More of the app is now in Malayalam, Hindi and Tamil, long names are shown in full, and the Spends log opens faster\./.test(await txt(page, '.need')), 'Home says what changed', (await txt(page, '.need')).slice(0, 120));
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'New in 1.43' && (await page.$$eval('#wn-list li', e => e.length)) === 4 && (await page.$$eval('#wn-42 li', e => e.length)) === 5 && (await page.$$eval('#wn-40 li', e => e.length)) === 7 && (await page.$$eval('#wn-39 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Is everything connected, on Home|Basics or Everything, in one line|Possible duplicates for the month|Buttons that look like buttons|Text size on the first screen' && (await page.$$eval('#wn-38 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Back up to Google Drive|More answers in Hindi and Tamil|Its own letters for each language|The statement, from the notice|One payment, counted once' && (await page.$$eval('#wn-37 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Opens faster|A statement check each month|A backup off the phone' && (await page.$$eval('#wn-36 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Scan to pay|Money that left with no message|Is everything connected?|Ask in Hindi and Tamil' && (await page.$$eval('#wn-35 li .row-title', e => e.map(x => x.textContent))).join('|') === 'It asks before closing|App alerts, from Home|Ready for fewer bank SMS|Everything from the start|Basics or everything, on Home|The code is public|Set up once more' && (await page.$$eval('#wn-34 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Privacy policy|A clearer question before SMS access' && (await page.$$eval('#wn-33 li .row-title', e => e.map(x => x.textContent))).join('|') === 'Ready for Android 16' && (await page.$$eval('#wn-32 li .row-title', e => e.map(x => x.textContent))).join('|') === 'A code to scan' && await page.$('#wn-31') === null, 'coming from 1.31, what 1.34, 1.33 and 1.32 brought is listed under what 1.35 brought, and nothing older', await txt(page, '#wn-list'));
  await page.click('#sheet [data-sact=ok]'); await tick(150);
  ok((await core(page)).ver === '1.43' && !s.errs.length, 'and is not shown again');
  await s.ctx.close();
  const older = JSON.parse(SAMPLE); older.core.ver = '1.30';
  s = await open(browser, { data: JSON.stringify(older) }); page = s.page; tick = s.tick;
  await page.click('[data-act=whatsnew]'); await tick(250);
  ok((await page.$$('#wn-list li')).length === 4 && (await page.$$('#wn-42 li')).length === 5 && (await page.$$('#wn-40 li')).length === 7 && (await page.$$('#wn-37 li')).length === 3 && (await page.$$('#wn-36 li')).length === 4 && (await page.$$('#wn-35 li')).length === 7 && (await page.$$('#wn-34 li')).length === 2 && (await page.$$('#wn-31 li')).length === 3 && /Also new in 1\.31/.test(await txt(page, '#sheet-body')) && await page.$('#wn-30') === null, 'coming from 1.30, what 1.31 brought is listed under it', (await txt(page, '#sheet-body')).slice(0, 160));
  await s.ctx.close();
  s = await open(browser, {}); page = s.page; tick = s.tick;
  await allSet(page);
  ok(/Uruppika 1\.43/.test(await txt(page, '#view')), 'Settings shows the new version', (await txt(page, '#view')).slice(-200));
  await s.ctx.close();

  console.log('C. in Malayalam, Hindi and Tamil, dark, on a narrow phone');
  const HEAD = { ml: 'അല്ലെങ്കിൽ ഈ കോഡ് സ്കാൻ ചെയ്യൂ', hi: 'या यह कोड स्कैन करें', ta: 'அல்லது இந்தக் குறியீட்டை ஸ்கேன் செய்யுங்கள்' };
  const BTN = { ml: 'കോഡ് പങ്കുവയ്ക്കുക', hi: 'कोड साझा करें', ta: 'குறியீட்டைப் பகிர்' };
  const LABEL = { ml: 'UPI വഴി പണമടയ്ക്കാനുള്ള QR കോഡ്', hi: 'UPI से भुगतान के लिए QR कोड', ta: 'UPI மூலம் பணம் செலுத்த QR குறியீடு' };
  for (const lang of ['ml', 'hi', 'ta']) {
    const pre = JSON.parse(SAMPLE); pre.core.lang = lang; pre.core.ver = '1.30';
    s = await open(browser, { data: JSON.stringify(pre), theme: 'dark', width: 320, mock: { shareImage: false } }); page = s.page; tick = s.tick;
    ok(!(await leftIn(page, '.need')).length, lang + ': the line on Home about the new version', await leftIn(page, '.need'));
    await page.click('[data-act=whatsnew]'); await tick(250);
    ok(!(await leftIn(page, '#sheet')).length && (await page.$$('#wn-31 li')).length === 3 && await overflow(page) <= 0, lang + ': what is new, with 1.31 under it', await leftIn(page, '#sheet'));
    await page.click('#sheet [data-sact=ok]'); await tick(150);
    await openChai(page, tick);
    ok(await txt(page, '#sp-qr-h') === HEAD[lang] && await txt(page, '#sheet [data-sact=shareqr]') === BTN[lang] && await page.getAttribute('#sp-qr', 'aria-label') === LABEL[lang], lang + ': the heading, the button and the picture’s name', [await txt(page, '#sp-qr-h'), await page.getAttribute('#sp-qr', 'aria-label')]);
    ok(!(await leftIn(page, '#sheet')).length && await overflow(page) <= 0, lang + ': nothing on the chai page is left in English or off the side', await leftIn(page, '#sheet'));
    await page.click('#sheet [data-sact=shareqr]'); await tick(150);
    ok((await toastOf(page)).length > 5 && !/[A-Za-z]{3}/.test(await toastOf(page)), lang + ': the message when it cannot be shared', await toastOf(page));
    await page.evaluate(() => { document.querySelector('#sp-qr').scrollIntoView({ block: 'center' }); }); await still(page); await page.screenshot({ path: path.join(SHOTS, '132-chai-qr-' + lang + '-320.png') });
    ok(!s.errs.length, lang + ': no page errors', s.errs);
    await s.ctx.close();
  }
  // the words on the shared picture are in the app's language
  { s = await open(browser, {}); page = s.page; tick = s.tick; await openChai(page, tick); await page.click('#sheet [data-sact=shareqr]'); await tick(150); const en = await page.evaluate(() => window.__nv.image.b); await s.ctx.close();
    const pre = JSON.parse(SAMPLE); pre.core.lang = 'ml'; s = await open(browser, { data: JSON.stringify(pre) }); page = s.page; tick = s.tick; await openChai(page, tick); await page.click('#sheet [data-sact=shareqr]'); await tick(150);
    const mlPic = await page.evaluate(() => window.__nv.image.b);
    fs.writeFileSync(path.join(SHOTS, '132-qr-share-ml.png'), Buffer.from(mlPic, 'base64'));
    ok(mlPic.length > 1000 && mlPic !== en && !s.errs.length, 'in Malayalam the picture carries Malayalam words', [mlPic.length, en.length]); await s.ctx.close(); }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
