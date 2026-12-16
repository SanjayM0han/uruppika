// 1.28: PDF bank statements. What the phone's reader hands over for PDFs made by several tools must come out the same as a CSV of the same account.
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

const r2 = n => Math.round(n * 100) / 100;
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const pdf = n => fs.readFileSync(path.join(ROOT, 'build', 'pdf-' + n + '.json'), 'utf8');
const calls = page => page.evaluate(() => window.__nv.calls.slice());

// the account the test PDFs were made from (tools/pdf-fixtures/make.py)
const ROWS = [
  ['01/11/2026', 'UPI-SREE TEA STALL-teastall@okaxis-630112345678', '630112345678', '45.00', '', '48,205.50'],
  ['02/11/2026', 'NEFT-SALARY NOV IP TECHNICS LLC', 'N30626000111', '', '52,000.00', '1,00,205.50'],
  ['03/11/2026', 'POS 4321XXXXXXXX1234 MORE SUPERMARKET KOLLAM', '000000004411', '1,864.25', '', '98,341.25'],
  ['05/11/2026', 'ACH D-HDFC HOME LOAN EMI-0044112233', '0044112233', '14,500.00', '', '83,841.25'],
  ['07/11/2026', 'ATM WDL KOLLAM CHINNAKKADA', '', '5,000.00', '', '78,841.25'],
  ['09/11/2026', 'UPI-KSEB BILL PAYMENT-kseb@sbi-631312345678', '631312345678', '1,236.00', '', '77,605.25'],
  ['12/11/2026', 'UPI-ANU THOMAS-anu.t@okhdfcbank-631612345000', '631612345000', '', '2,500.00', '80,105.25'],
  ['15/11/2026', 'IMPS-631912345111-RENT NOVEMBER-RAJAN PILLAI', '631912345111', '9,000.00', '', '71,105.25'],
  ['18/11/2026', 'UPI-INDIAN OIL PETROL PUMP-iocl.kollam@icici-632212345222', '632212345222', '700.00', '', '70,405.25'],
  ['21/11/2026', 'BIL/ONL/JIO PREPAID RECHARGE/000123456', '000123456', '349.00', '', '70,056.25'],
  ['25/11/2026', 'UPI-ARYAAS RESTAURANT-aryaas@ybl-632912345333', '632912345333', '620.00', '', '69,436.25'],
  ['28/11/2026', 'INT PD 01-08-26 TO 31-10-26', '', '', '412.00', '69,848.25']];
const MANY = [];
for (let i = 0; i < 130; i++) MANY.push([String(i % 28 + 1).padStart(2, '0') + '/' + String(6 + Math.floor(i / 28)).padStart(2, '0') + '/2026', 'UPI-SHOP NUMBER ' + (i + 1) + '-shop' + (i + 1) + '@okaxis-' + String(600000000000 + i), String(600000000000 + i), i % 9 ? (40 + i) + '.00' : '', i % 9 === 0 ? '1,000.00' : '', (50000 + i * 7).toLocaleString('en-IN') + '.00']);
const csvOf = rows => 'Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance\n' + rows.map(r => r.map(c => '"' + c + '"').join(',')).join('\n') + '\n';

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, { mock: { inbox: { normal: [], debug: [], bank: [] } } }), { page, tick } = s;
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const pick = async text => { await shut(); await nav(page, 'settings'); await tick(100); await page.evaluate(t => { window.__nv.stmt = t; }, text); await page.click('[data-act=stmt]'); await tick(400); };
  // what the preview says, without the line that is only there for a PDF
  const seen = async () => ({ title: await txt(page, '#sheet-title'), lede: await txt(page, '#sheet-body .lede'), sum: await txt(page, '#st-sum'), list: await txt(page, '#st-list'), inn: await txt(page, '#st-in'), note: await page.$('#st-pdf') ? await txt(page, '#st-pdf') : '' });

  console.log('A. the same account, as a CSV and as PDFs from different tools');
  await nav(page, 'settings'); await tick(100);
  ok(/Bring in a bank statement\s*An Excel, CSV or PDF file from your bank/.test(await txt(page, '[data-act=stmt]')), 'Settings says a PDF can be picked', await txt(page, '[data-act=stmt]'));
  await pick(JSON.stringify({ kind: 'text', text: csvOf(ROWS) }));
  const base = await seen();
  ok(base.title === 'Bring in a statement' && /^12 rows from Sun 1 Nov 2026 to Sat 28 Nov 2026: 9 payments and 3 credits\.$/.test(base.lede) && /Sree Tea Stall\s*Sun 1 Nov, Spend\s*₹45/.test(base.list) && /3 credits, ₹54,912/.test(base.inn) && base.note === '', 'the CSV of the account, to compare with', [base.lede, base.sum, base.inn]);
  const same = async (name, why) => {
    await pick(pdf(name)); const got = await seen();
    const diff = ['title', 'lede', 'sum', 'list', 'inn'].filter(k => got[k] !== base[k]);
    ok(!diff.length && got.note === 'Read from a PDF. Check a few amounts against the statement before you add them.', why, diff.length ? [diff[0], got[diff[0]].slice(0, 600), base[diff[0]].slice(0, 300)] : got.note);
  };
  await same('rl-helv', 'a PDF written with one of the fonts every reader has');
  await same('rl-ttf', 'one with its own font packed in');
  await same('rl-mono', 'the old kind, each line typed out with spaces between the columns');
  await same('wk', 'one where every letter is placed by itself');
  await same('wk-two', 'headings that take two lines');
  await same('wk-mid', 'narrations that wrap above and below the line with the date');
  await same('wk-sbi', 'two date columns, dates with the month as a word, broken over two lines');
  await same('wk-amt', 'a row number first, and one amount column with Dr or Cr beside it');
  await same('lo', 'amounts on a line of their own, and a date broken in the middle of the year');
  await same('cr', 'a page printed from a browser');
  await same('cr-wrap', 'narrations broken at a hyphen');
  await same('q-rot90', 'a page that is stored sideways');
  await same('q-objstm', 'a file with its objects packed together');
  await same('q-linear', 'a file laid out for the web');
  await same('lock-owner-only', 'a file locked only against changes, which needs no password');
  await same('lock-rc4-40-open', 'a locked file, opened: the oldest lock');
  await same('lock-rc4-128-open', 'RC4, 128 bits');
  await same('lock-aes-128-open', 'AES, 128 bits');
  await same('lock-aes-256-open', 'AES, 256 bits');
  await same('lock-aes-256-r5-open', 'and the first form of AES-256');
  await still(page); await page.screenshot({ path: path.join(SHOTS, '128-pdf-preview.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');

  console.log('B. a long statement over several pages');
  await pick(JSON.stringify({ kind: 'text', text: csvOf(MANY) }));
  const long = await seen();
  ok(/^130 rows from .* 2026 to .* 2026: 115 payments and 15 credits\.$/.test(long.lede) && /15 credits, ₹15,000/.test(long.inn), 'the long account as a CSV', [long.lede, long.inn]);
  const sameLong = async (name, why) => { await pick(pdf(name)); const got = await seen(); const diff = ['lede', 'sum', 'list', 'inn'].filter(k => got[k] !== long[k]); ok(!diff.length && got.note !== '', why, diff.length ? [diff[0], got[diff[0]].slice(0, 500), long[diff[0]].slice(0, 300)] : ''); };
  await sameLong('rl-long', 'three pages, the headings on each');
  await sameLong('rl-once', 'headings only on the first page, under a summary box that has a date of its own');
  await sameLong('cr-long', 'nine pages from a browser');
  await sameLong('lock-aes-256-objstm-open', 'three pages, locked and packed');

  console.log('C. bringing it in');
  await pick(pdf('cr-wrap'));
  await page.check('#st-inc'); await tick(100);
  await page.click('#sheet [data-sact=go]'); await tick(400);
  const nov = (await month(page, '2026-11')).items, c = await core(page);
  ok(/^Added .* from the statement\.$/.test(await toastOf(page)) && nov.some(i => i.a === 45 && i.n === 'Sree Tea Stall' && i.sx && i.d === '2026-11-01') && nov.some(i => i.a === 1864.25 && i.d === '2026-11-03') && nov.some(i => i.a === 14500 && i.o === 1) && nov.some(i => i.a === 5000 && i.x === 'atm') && r2(nov.reduce((t, i) => t + i.a, 0)) === 33314.25,
    'the payments go into the log with their own dates and amounts', [await toastOf(page), nov.map(i => [i.d, i.a, i.n])]);
  ok(c.inc.filter(i => i.d && i.d.slice(0, 7) === '2026-11').reduce((t, i) => t + i.a, 0) === 54912, 'and the credits as money in', c.inc.map(i => [i.d, i.a]));
  await pick(pdf('rl-helv'));
  ok(/12 are already in the log and left out\.|9 are already in the log and left out\./.test(await txt(page, '#st-sum')) && /No new spend was found\./.test(await txt(page, '#st-sum')), 'the same account from another PDF adds nothing twice', await txt(page, '#st-sum'));
  await shut();

  console.log('D. a locked PDF');
  await page.evaluate(a => { window.__nv.pdfWord = a[0]; window.__nv.pdfOpen = a[1]; }, ['sanju123', pdf('lock-aes-256-open')]);
  await pick(pdf('lock-aes-256'));
  ok(await txt(page, '#sheet-title') === 'A locked statement' && /This PDF opens with a password\..*It is used here on the phone to open the file, and is not kept\./.test(await txt(page, '#sheet-body')) && await page.inputValue('#pw-in') === '', 'a locked PDF asks for its password', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=open]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Type the password.' && !(await calls(page)).some(q => /^statementWord/.test(q)), 'nothing typed, nothing tried');
  await page.fill('#pw-in', 'kollam99'); await page.press('#pw-in', 'Enter'); await tick(400);
  ok((await calls(page)).indexOf('statementWord:kollam99') > -1 && await txt(page, '#sheet-title') === 'A locked statement' && await txt(page, '#s-err') === 'That password did not open it.' && await page.inputValue('#pw-in') === '', 'a wrong password says so and asks again', [await txt(page, '#sheet-title'), await txt(page, '#s-err')]);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '128-pdf-locked.png') });
  await page.fill('#pw-in', 'sanju123'); await page.click('#sheet [data-sact=open]'); await tick(400);
  let got = await seen();
  ok(got.title === 'Bring in a statement' && /^12 rows from Sun 1 Nov 2026 to Sat 28 Nov 2026: 9 payments and 3 credits\.$/.test(got.lede), 'the right one opens it', got.lede);
  ok(!JSON.stringify(await core(page)).includes('sanju123') && !JSON.stringify(await page.evaluate(() => Object.keys(window.__nv.store || {}).map(k => window.__nv.store[k]))).includes('sanju123'), 'and the password is not kept anywhere');
  await pick(pdf('lock-rc4-40'));
  await page.click('#sheet [data-sact=drop]'); await tick(200);
  ok(await page.isHidden('#sheet') && (await calls(page)).indexOf('statementDrop') > -1, 'Not now closes it and lets go of the file');

  console.log('E. PDFs that cannot be read, said plainly');
  await pick(pdf('scan'));
  ok(await txt(page, '#sheet-title') === 'A PDF statement' && /This PDF is a picture of the statement, with no words in it for the app to read\. In your bank’s app or site, download the same statement as Excel or CSV and pick that file\./.test(await txt(page, '#sheet-body')), 'a PDF that is only a picture', await txt(page, '#sheet-body'));
  await pick('{"kind":"pdf","why":"cant"}');
  ok(/This PDF is locked in a way the app cannot open\./.test(await txt(page, '#sheet-body')), 'a lock the app does not know');
  await pick(pdf('cr-sbi'));
  ok(await txt(page, '#sheet-title') === 'Couldn’t find the table' && /In a PDF the app looks for a table with a date heading and a debit, credit or amount heading, and this one has none it could follow\./.test(await txt(page, '#sheet-body')), 'a table it cannot follow is not guessed at', await txt(page, '#sheet-body'));
  await pick(JSON.stringify({ kind: 'pdf', pages: 1, lines: [{ p: 1, y: 700, c: [[30, 200, 'Dear customer, your statement is attached.']] }] }));
  ok(await txt(page, '#sheet-title') === 'Couldn’t find the table', 'a letter with no table in it');
  await pick(pdf('broken')); await tick(100);
  ok(await toastOf(page) === 'That file couldn’t be read.' && await page.isHidden('#sheet'), 'a file that only claims to be a PDF', await toastOf(page));

  console.log('F. the table finder, on lines made up to catch it out');
  const L = (y, ...c) => ({ p: 1, y, c });
  const headL = L(700, [30, 50, 'Date'], [90, 130, 'Narration'], [400, 450, 'Withdrawal'], [470, 510, 'Deposit'], [530, 570, 'Balance']);
  // a total right under the last payment, at the same spacing as the rows
  await pick(JSON.stringify({ kind: 'pdf', pages: 1, lines: [headL,
    L(686, [30, 70, '03/11/2026'], [90, 200, 'UPI-FISH MARKET-fish@okhdfc'], [425, 450, '350.00'], [535, 570, '9,650.00']),
    L(672, [30, 70, '04/11/2026'], [90, 190, 'NEFT-REFUND FROM SHOP'], [480, 510, '120.00'], [535, 570, '9,770.00']),
    L(658, [90, 115, 'Total'], [425, 450, '350.00'], [480, 510, '120.00'])] }));
  got = await seen();
  ok(/^2 rows from Tue 3 Nov 2026 to Wed 4 Nov 2026: 1 payment and 1 credit\.$/.test(got.lede) && /Fish Market\s*Tue 3 Nov, Spend\s*₹350/.test(got.list) && /1 credit, ₹120/.test(got.inn), 'a line of totals under the table is not taken for a payment, nor added to one', [got.lede, got.list, got.inn]);
  // the date and the narration come as one phrase, and a narration runs on to a second line
  await pick(JSON.stringify({ kind: 'pdf', pages: 1, lines: [headL,
    L(686, [30, 210, '03/11/2026 UPI-FISH MARKET-fish@okhdfc-'], [425, 450, '350.00'], [535, 570, '9,650.00']),
    L(677, [90, 150, 'REF633612999']),
    L(663, [30, 180, '04/11/2026 ATM WDL KOLLAM'], [415, 450, '2,000.00'], [535, 570, '7,650.00'])] }));
  got = await seen();
  ok(/^2 rows from Tue 3 Nov 2026 to Wed 4 Nov 2026: 2 payments\.$/.test(got.lede) && /Fish Market\s*Tue 3 Nov, Spend\s*₹350/.test(got.list) && /Atm Wdl Kollam\s*Wed 4 Nov, Cash withdrawal\s*₹2,000/.test(got.list), 'a date that runs on into the narration is told apart from it', [got.lede, got.list]);
  // an amount with no heading over it is left alone
  await pick(JSON.stringify({ kind: 'pdf', pages: 1, lines: [L(700, [30, 50, 'Date'], [90, 130, 'Details'], [400, 450, 'Amount']),
    L(686, [30, 70, '03/11/2026'], [90, 200, 'Swiggy order'], [425, 450, '245.00'], [600, 640, '88.00'])] }));
  got = await seen();
  ok(/^1 row on Tue 3 Nov 2026: 1 payment\.$/.test(got.lede) && /Swiggy order\s*Tue 3 Nov, Spend\s*₹245/.test(got.list), 'a number in a column with no heading is not read as the amount', [got.lede, got.list]);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('G. in Malayalam, on a narrow dark phone');
  s = await open(browser, { width: 320, theme: 'dark', mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  const shut2 = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const pick2 = async text => { await shut2(); await nav(page, 'settings'); await tick(100); await page.evaluate(t => { window.__nv.stmt = t; }, text); await page.click('[data-act=stmt]'); await tick(400); };
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  const KEEP = ['PDF', 'Excel', 'CSV', 'Uruppika'];
  await pick2(pdf('lock-aes-128'));
  let left = await latinIn(page, '#sheet', KEEP);
  ok(await txt(page, '#sheet-title') === 'പൂട്ടിയ സ്റ്റേറ്റ്മെന്റ്' && !left.length && await overflow(page) <= 0, 'the password question', left);
  await page.click('#sheet [data-sact=open]'); await tick(100);
  ok(await txt(page, '#s-err') === 'പാസ്‌വേഡ് ടൈപ്പ് ചെയ്യൂ.', 'its error', await txt(page, '#s-err'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '128-pdf-locked-ml-320.png') });
  await pick2(pdf('scan')); left = await latinIn(page, '#sheet', KEEP);
  ok(/ചിത്രം മാത്രമാണ്/.test(await txt(page, '#sheet-body')) && !left.length, 'the picture-only PDF', left);
  await pick2('{"kind":"pdf","why":"cant"}'); left = await latinIn(page, '#sheet', KEEP);
  ok(!left.length, 'the lock it does not know', left);
  await pick2(pdf('cr-sbi')); left = await latinIn(page, '#sheet', KEEP);
  ok(await txt(page, '#sheet-title') === 'പട്ടിക കണ്ടെത്താനായില്ല' && !left.length && await overflow(page) <= 0, 'the table it cannot follow', left);
  await pick2(pdf('wk'));
  ok(/PDF-ൽ നിന്ന് വായിച്ചതാണ്\./.test(await txt(page, '#st-pdf')) && await overflow(page) <= 0, 'the note on the preview', await txt(page, '#st-pdf'));
  await shut2(); await nav(page, 'settings'); await tick(100);
  ok(/Excel, CSV അല്ലെങ്കിൽ PDF ഫയൽ/.test(await txt(page, '[data-act=stmt]')), 'and the button in Settings', await txt(page, '[data-act=stmt]'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
