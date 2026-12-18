// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// Walks the app in another language and lists the words still shown in English, screen by screen.
// Not a pass-or-fail test: a tool for whoever adds wording.   node test/lang-crawl.js [ml|hi|ta]
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');
const LANG = process.argv[2] || 'ml';
const QR = name => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'files', 'qr', name + '.jpg')).toString('base64');
const leftIn = (page, sel) => page.evaluate(a => {
  const own = {};
  const take = v => { if (typeof v === 'string') { if (/^[a-z0-9_-]+$/.test(v)) return; (v.match(/[A-Za-z][A-Za-z']+/g) || []).forEach(w => { own[w.toLowerCase()] = 1; }); } else if (v && typeof v === 'object') Object.keys(v).forEach(k => take(v[k])); };
  Object.keys(window.__st.files).forEach(f => { try { take(JSON.parse(window.__st.files[f])); } catch (e) {} });
  ['upi', 'sms', 'emi', 'atm', 'pdf', 'csv', 'excel', 'whatsapp', 'gmail', 'outlook', 'phonepe', 'google', 'pay', 'paytm', 'bhim', 'uruppika', 'sanjay', 'mohan', 'android', 'qr', 'jsqr', 'apache', 'nps', 'ppf', 'epf', 'sip', 'kseb', 'gst', 'hra', 'fastag', 'lite', 'otp', 'app', 'apps', 'neft', 'imps', 'rtgs', 'aed', 'usd', 'inr', 'hdfc', 'bank', 'sbi', 'icici', 'axis', 'kotak'].forEach(w => { own[w] = 1; });
  const out = [];
  document.querySelectorAll(a + ' *').forEach(e => {
    if (e.closest('[data-keep]') || /^(SCRIPT|STYLE|TEXTAREA|OPTION|SVG|svg)$/.test(e.nodeName) || e.closest('svg')) return;
    if (!e.getClientRects().length) return;
    e.childNodes.forEach(n => {
      if (n.nodeType !== 3) return;
      const rest = (n.nodeValue.replace(/\b80(C|D|G|CCD|TTA|E)\b/g, '').match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => w.length > 2 && !own[w.toLowerCase()]);
      if (rest.length >= 2 || (rest.length === 1 && n.nodeValue.trim().split(/\s+/).length <= 3)) out.push(n.nodeValue.replace(/\s+/g, ' ').trim().slice(0, 160));
    });
    ['placeholder', 'aria-label'].forEach(at => { const v = e.getAttribute && e.getAttribute(at); if (v && /[A-Za-z]{3,} [A-Za-z]{3,}/.test(v) && !/[^\x00-\x7F]/.test(v)) out.push('[' + at + '] ' + v.slice(0, 120)); });
  });
  return Array.from(new Set(out));
}, sel);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const page = await ctx.newPage();
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8'));
  data.core.lang = LANG; data.core.ver = '1.37'; data.core.auto = Object.assign({}, data.core.auto, { on: 1, asked: 1 }); data.core.nf = { on: 1, asked: 1, chat: 1 };
  data.core.al = [{ id: 'g1', t: 'gap', a: 180, i: '3017', ts: Date.parse('2026-12-18T13:00:00+05:30'), t0: Date.parse('2026-12-18T12:00:00+05:30') }];
  await page.addInitScript(MOCK, { inbox: { normal: [], debug: [], bank: [] }, data: JSON.stringify(data), grant: true, batt: false, upiSays: 'none' });
  await page.clock.install({ time: new Date('2026-12-18T14:30:00+05:30') });
  await page.goto(PAGE); await page.waitForSelector('.hero-num'); await page.clock.runFor(800);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__persist(); window.TP.onResume(); }); await page.clock.runFor(800);
  const tick = ms => page.clock.runFor(ms), seen = {}, report = [];
  const note = async (where, sel) => { await tick(350); const l = (await leftIn(page, sel)).filter(x => !seen[x]); l.forEach(x => { seen[x] = 1; }); if (l.length) report.push({ where, left: l }); };
  const shut = async () => { for (let i = 0; i < 3 && await page.isVisible('#sheet .x'); i++) { await page.click('#sheet .x', { timeout: 3000 }).catch(() => {}); await tick(250); } };
  await tick(6000); await shut(); await tick(1000); await shut();
  const home = async () => { await shut(); for (let i = 0; i < 6; i++) { const more = await page.evaluate(() => window.TP.onBack()); await tick(150); if (!more) break; } };
  const sheetUp = () => page.evaluate(() => !document.querySelector('#sheet').hidden);
  for (const tab of ['home', 'spends', 'bills', 'cards', 'plan']) { await shut(); await page.click('a[data-tab=' + tab + ']'); await note('tab ' + tab, '#view'); }
  await page.click('[data-nav=settings]'); await tick(200); await note('settings list', '#view');
  for (const sec of ['gen', 'auto', 'notif', 'apps', 'lock', 'backup', 'data', 'upd', 'all']) {
    const b = await page.$('[data-act=setsec][data-sec=' + sec + ']'); if (!b) continue;
    await b.click(); await note('settings ' + sec, '#view'); await page.evaluate(() => window.TP.onBack()); await tick(200);
  }
  await home();
  // every tool: open it, read it, come back
  await page.click('a[data-tab=plan]'); await tick(300);
  const tools = await page.$$eval('#view button.row[data-act]', e => e.map((b, i) => ({ i, act: b.dataset.act, pg: b.dataset.pseg || '', t: b.textContent.trim().slice(0, 40) })));
  for (const t of tools) {
    await page.click('a[data-tab=plan]'); await tick(250);
    const b = (await page.$$('#view button.row[data-act]'))[t.i]; if (!b) continue;
    try { await b.click({ timeout: 3000 }); } catch (e) { continue; }
    await tick(350);
    if (await sheetUp()) await note('tool sheet: ' + t.act + (t.pg ? ':' + t.pg : ''), '#sheet'); else await note('tool page: ' + t.act + (t.pg ? ':' + t.pg : ''), '#view');
    await home();
  }
  // sheets reached from Home and Settings
  const sheets = [['addpast spend form', async () => { await page.click('a[data-tab=spends]'); await tick(200); await page.click('[data-act=addpast]'); }],
    ['limit', async () => { await home(); await page.click('a[data-tab=home]'); await tick(200); await page.click('[data-act=limit]'); }],
    ['gap notice: log it', async () => { await page.click('a[data-tab=home]'); await tick(200); await page.click('[data-act=algap]'); }],
    ['is everything connected', async () => { await page.click('[data-nav=settings]'); await tick(200); await page.click('[data-act=setsec][data-sec=apps]'); await tick(200); await page.click('#set-link'); }],
    ['scan to pay', async () => { await page.click('a[data-tab=home]'); await tick(200); await page.click('#q-qr'); }],
    ['pay by upi', async () => { await page.click('a[data-tab=home]'); await tick(200); await page.click('#q-qr'); await tick(200); await page.evaluate(u => { window.__nv.qr = u; }, QR('signed')); await page.click('[data-sact=cam]'); await tick(100); await page.waitForSelector('#qp-go'); }],
    ['did it go through', async () => { await page.fill('#qp-amt', '31'); await page.click('#qp-go'); }],
    ['whats new', async () => { await home(); await page.click('[data-nav=settings]'); await tick(200); await page.click('#set-new'); }],
    ['ask', async () => { await home(); await page.click('[data-nav=ask]'); }],
    ['about', async () => { await home(); await page.click('[data-nav=settings]'); await tick(200); await page.click('#set-about'); }],
    ['privacy', async () => { await page.click('#sp-privacy'); }],
    ['leftover', async () => { await home(); await page.click('a[data-tab=home]'); await tick(200); await page.click('[data-act=sweep]'); }]];
  for (const [name, openIt] of sheets) {
    try { await openIt(); } catch (e) { report.push({ where: name, left: ['COULD NOT OPEN: ' + String(e.message).split('\n')[0]] }); await home(); continue; }
    await note('sheet: ' + name, '#sheet');
    if (name !== 'pay by upi' && name !== 'about') await shut();
  }
  await page.click('a[data-tab=home]'); await tick(300); await note('home with notices', '#view');
  const toast = await page.evaluate(() => document.querySelector('#toast').textContent);
  console.log(JSON.stringify(report, null, 1));
  console.log('screens with English left:', report.length, '| strings:', report.reduce((n, r) => n + r.left.length, 0), '| tools walked:', tools.length);
  await browser.close();
})().catch(e => { console.log('CRASHED', e); process.exit(2); });
