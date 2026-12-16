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
const SUBS = { split: 'salary', goals: 'savings', bills: 'bills', cards: 'cards', auto: 'settings' };

(async () => {
  const browser = await chromium.launch();
  const at = (d, hm) => new Date(d + 'T' + hm + ':00+05:30').getTime();
  const toastOf = page => txt(page, '#toast');
  const sub = (page, name) => nav(page, SUBS[name]);
  const dec = async page => (await month(page, '2026-12')).items;
  const load = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'build', n + '.json'), 'utf8'));
  let s, page, tick, c, items;

  console.log('AF. version 1.18: something else, for a payment that needs a tap');
  {
  const shut = async () => { if (await page.isVisible('#sheet')) await page.click('.sheet-head [data-close]'); await tick(120); };
  const xOf = async () => (await core(page)).x;
  const chipsOf = id => page.$$eval('[data-act=sort][data-id="' + id + '"]', e => e.map(x => x.textContent));
  const itemOf = async id => (await month(page, '2026-11')).items.find(i => i.id === id);
  const more = async () => { if (await page.isVisible('[data-act=heldmore]')) { await page.click('[data-act=heldmore]'); await tick(100); } };
  const T1 = new Date('2026-11-30T10:00:00+05:30').getTime();
  const held = (id, d, a, n, extra) => Object.assign({ id, d, t: new Date(d + 'T10:00:00+05:30').getTime(), a, c: 'other', n, w: n, m: 'upi', k: '', s: 'sms-' + id, r: 'Rs.' + a + ' debited from A/c XX9568 to ' + n, i: '9568', h: 1 }, extra || {});
  const mk18 = lang => {
    const d = JSON.parse(SAMPLE);
    d.months['2026-11'] = { items: [
      held('h1', '2026-11-30', 5000, 'Fund to home'),
      held('h2', '2026-11-29', 2794, 'Bajaj Finance Limite', { i: '6519' }),
      held('h3', '2026-11-21', 5056.59, 'CRED Club'),
      held('h4', '2026-11-14', 1100, 'Payment', { w: '', m: 'bank' }),
      held('h5', '2026-11-12', 3000, 'Zerodha Broking'),
      held('h6', '2026-11-10', 2000, 'Arun Kumar'),
      held('h7', '2026-11-09', 1500, 'Tanishq Jewellers'),
      held('h8', '2026-11-08', 6000, 'Joseph Mathew')
    ], updatedAt: T1 };
    d.core.x = Object.assign({}, d.core.x || {}, { inv: [{ id: 'v1', n: 'Nifty index fund', kd: 'mf', inv: 20000, v: 21000, u: 0, p: 0, sip: 3000, at: T1 }] });
    d.core.smsTs = new Date('2026-12-01T00:00:00+05:30').getTime();
    if (lang) d.core.lang = lang;
    return JSON.stringify(d);
  };
  s = await open(browser, { data: mk18(), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  ok(/8 payments need a tap/.test(await txt(page, '.sortbox h2')), 'the payments wait for a tap', await txt(page, '.sortbox h2'));
  await page.click('[data-act=heldmore]'); await tick(150);
  let ch = await chipsOf('h1');
  ok(ch.indexOf('Sent home') > -1 && ch.indexOf('Sent home') < ch.indexOf('Daily spend') && ch[ch.length - 1] === 'Something else…', 'money sent home is offered as such, and every payment has a Something else choice', ch);
  ok((await chipsOf('h2')).indexOf('Loan EMI') > -1 && (await chipsOf('h5')).indexOf('An investment') > -1, 'a lender’s name brings up Loan EMI, a broker’s An investment');
  ch = await chipsOf('h3');
  ok(ch.join('|') === 'Daily spend|Card bill|A bill or EMI|Not a spend|Something else…', 'a payee that says nothing gets only the usual choices and Something else', ch);
  ok((await chipsOf('h8')).indexOf('Rent') === 0 && (await chipsOf('h8')).filter(x => x === 'Rent').length === 1, 'an amount that matches a bill still offers the bill first, and no second Rent', await chipsOf('h8'));
  ok(await overflow(page) === 0, 'no sideways scroll with the new choices');
  await page.screenshot({ path: SHOTS + '/af1-chips.png', fullPage: true });

  // one tap: sent home
  await page.click('[data-act=sort][data-id=h1][data-as="kd:home"]'); await tick(250);
  let it = await itemOf('h1'), c = await core(page);
  ok(it && !it.h && it.o === 1 && it.x === 'manual' && it.n === 'Fund to home' && /Fund to home is kept out of the daily limit\./.test(await txt(page, '#toast')), 'one tap keeps money sent home out of the daily limit, named as it came', [it, await txt(page, '#toast')]);
  ok(c.learn.fundtohome && c.learn.fundtohome.x === 'manual', 'and the next payment to it goes the same way', c.learn.fundtohome);
  await page.click('#toast button'); await tick(250);
  it = await itemOf('h1'); c = await core(page);
  ok(it.h === 1 && !it.o && !c.learn.fundtohome, 'undo puts it back to wait for a tap', it);
  await more();
  await page.click('[data-act=sort][data-id=h1][data-as="kd:home"]'); await tick(250);

  // a loan EMI that is not in Bills yet
  await page.click('[data-act=sort][data-id=h2][data-as="kd:emi"]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'What was it?' && /₹2,794 to Bajaj Finance Limite, Sun 29 Nov\./.test(await txt(page, '#sheet-body')) && await page.getAttribute('#ot-kinds [data-v=emi]', 'aria-pressed') === 'true' && await page.inputValue('#ot-n') === 'Bajaj Finance Limite',
    'a Loan EMI is checked first, named after the lender', (await txt(page, '#sheet-body')).slice(0, 200));
  ok(await txt(page, '#ot-say') === 'It is added to Bills, due on day 29 of each month, and marked paid for November.' && await page.isHidden('#ot-howbox') && await page.isHidden('#ot-keepbox'), 'it says the EMI goes into Bills', await txt(page, '#ot-say'));
  ok((await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] === 'Loan EMI', 'the answer the name points to comes first in the list');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); it = await itemOf('h2');
  const bj = c.bills.find(b => b.name === 'Bajaj Finance Limite');
  ok(bj && bj.amount === 2794 && bj.day === 29 && bj.emi === true && bj.paid['2026-11'] === 1 && !bj.paid['2026-12'] && it.x === 'bill' && it.b === bj.id && c.learn.bajajfinancelimite.x === 'bill' && c.learn.bajajfinancelimite.b === bj.id,
    'the EMI is added to Bills, paid for November and due again on the 29th; the next one is matched to it', [bj, it.x]);
  ok(/Bajaj Finance Limite is added to Bills, due on day 29 of each month\./.test(await txt(page, '#toast')), 'and says so', await txt(page, '#toast'));

  // a payment with no payee: a name of one's own
  await more();
  await page.click('[data-act=sort][data-id=h4][data-as=other]'); await tick(250);
  ok(/^₹1,100, Sat 14 Nov\./.test(await txt(page, '#sheet-body')) && await page.inputValue('#ot-n') === '' && await page.isHidden('#ot-keepbox') && await txt(page, '#ot-say') === 'Pick one, or give it a name and say how it counts.' && await page.getAttribute('#ot-how [data-v=out]', 'aria-pressed') === 'true',
    'with no payee the name starts empty, and there is nothing to remember it by', (await txt(page, '#sheet-body')).slice(0, 120));
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Give it a name, or pick one above.', 'it needs a name or a choice');
  await page.fill('#ot-n', 'Home expenses'); await page.click('#ot-how [data-v=in]'); await tick(80);
  ok(await page.isVisible('#ot-catbox') && await txt(page, '#ot-say') === 'It counts in the daily limit, like any other spend.', 'counted as a daily spend, it asks for the category');
  await page.click('#ot-cats [data-cat=grocery]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h4'); let x = await xOf();
  ok(!it.h && !it.o && it.n === 'Home expenses' && it.c === 'grocery' && x.kinds.length === 1 && x.kinds[0].n === 'Home expenses' && x.kinds[0].how === 'in' && x.kinds[0].c === 'grocery' && /Home expenses is counted as a daily spend\./.test(await txt(page, '#toast')),
    'a name of one’s own is used, and kept for next time', [it, x.kinds]);

  // an investment, into the holding it matches
  await more();
  await page.click('[data-act=sort][data-id=h5][data-as="kd:inv"]'); await tick(250);
  ok(await page.isVisible('#ot-invbox') && await page.getAttribute('#ot-inv [data-v=v1]', 'aria-pressed') === 'true' && await txt(page, '#ot-say') === 'It counts as saved, not spent, and is added to that holding.', 'an investment offers the holdings, the one with that SIP amount first');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h5'); c = await core(page); x = c.x;
  ok(it.x === 'save' && it.o === 1 && it.n === 'Nifty index fund' && x.inv[0].inv === 23000 && x.inv[0].v === 24000 && c.learn.zerodhabroking.x === 'save' && c.learn.zerodhabroking.h === 'v1' && /Added ₹3,000 to Nifty index fund\./.test(await txt(page, '#toast')),
    'it is counted as saved and added to the holding, and the broker is remembered with it', [it.x, x.inv[0], c.learn.zerodhabroking]);

  // money lent
  await more();
  await page.click('[data-act=sort][data-id=h6][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=lent]'); await tick(80);
  ok(await page.isHidden('#ot-nbox') && await page.isVisible('#ot-whobox') && await txt(page, '#ot-who-l') === 'Who owes you?' && await page.inputValue('#ot-who') === 'Arun Kumar' && await txt(page, '#ot-say') === 'It is listed under To get back on Home until it is paid back.' && await page.isHidden('#ot-keepbox'),
    'money lent asks who owes it');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h6');
  ok(it.x === 'lent' && it.lw === 'Arun Kumar' && it.o === 1 && /Arun Kumar owes you ₹2,000\. It’s under To get back on the Home tab\./.test(await txt(page, '#toast')) && /Arun Kumar/.test(await txt(page, '#view')), 'and it is under To get back', it);

  // a gift
  await more();
  await page.click('[data-act=sort][data-id=h7][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=gift]'); await tick(80);
  ok(await txt(page, '#ot-who-l') === 'Who was it for?' && await page.isVisible('#ot-nbox'), 'a gift asks who it was for');
  await page.fill('#ot-who', ''); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Say who it was for.', 'and needs the name');
  await page.fill('#ot-who', 'Meera'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h7'); x = await xOf();
  ok(it.x === 'manual' && it.c === 'shop' && it.n === 'Tanishq Jewellers' && x.gifts.some(g => g.w === 'Meera' && g.a === 1500 && g.k === 'g' && g.d === '2026-11-09') && /Noted in the gift register as a gift for Meera\./.test(await txt(page, '#toast')), 'it stays out of the daily limit and goes in the gift register', [it, x.gifts]);

  // rent, to the bill already there
  await more();
  const nBills = (await core(page)).bills.length;
  await page.click('[data-act=sort][data-id=h8][data-as=other]'); await tick(250);
  await page.click('#ot-kinds [data-v=rent]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'Rent' && await txt(page, '#ot-say') === 'It is marked paid in Bills.', 'Rent finds the bill of that name', await txt(page, '#ot-say'));
  await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page); it = await itemOf('h8');
  const rent = c.bills.find(b => b.name === 'Rent');
  ok(c.bills.length === nBills && it.x === 'bill' && it.b === rent.id && rent.paid['2026-11'] === 1 && /Rent marked paid\./.test(await txt(page, '#toast')), 'and marks it paid for that month, without a second bill', [rent.paid, it.x]);

  // one's own names, then remembering a payee as not a spend
  await page.click('[data-act=sort][data-id=h3][data-as=other]'); await tick(250);
  ok((await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] === 'Home expenses' && await page.getAttribute('#ot-kinds .chip >> nth=0', 'data-keep') !== null, 'one’s own names come first next time');
  await page.click('#ot-kinds [data-v="my:0"]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'Home expenses' && await page.getAttribute('#ot-how [data-v=in]', 'aria-pressed') === 'true' && await page.getAttribute('#ot-cats [data-cat=grocery]', 'aria-pressed') === 'true' && await page.isVisible('#ot-forget'), 'picking it fills in how it counts and the category');
  await page.click('#ot-forget'); await tick(120);
  ok(!(await xOf()).kinds.length && (await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent)))[0] !== 'Home expenses' && /Removed from your entries\./.test(await txt(page, '#toast')), 'and it can be removed from the list');
  await page.click('#ot-kinds [data-v=self]'); await tick(80);
  ok(await page.inputValue('#ot-n') === 'To my own account' && await page.getAttribute('#ot-how [data-v=not]', 'aria-pressed') === 'true' && await page.isChecked('#ot-keep') && /Do the same for CRED Club next time/.test(await txt(page, '#ot-keepbox')), 'money to one’s own account is not a spend, and is remembered for the payee');
  await page.click('#sheet [data-sact=save]'); await tick(250);
  it = await itemOf('h3'); c = await core(page);
  ok(it.x === 'xfer' && it.n === 'To my own account' && c.learn.credclub.x === 'xfer' && c.learn.credclub.n === 'To my own account' && !c.x.kinds.length && await page.isHidden('.sortbox'), 'a ready answer’s name is not added to one’s own list; nothing waits any more', [it.x, c.learn.credclub]);

  // the next payments to the same payees go the same way by themselves
  const sms = (k, who, a, ts, mode) => ({ k, ts, from: 'VM-SBIINB', type: 'spend', a, ik: 'acct', id: '9568', mode: mode || 'upi', who, body: 'Rs.' + a + ' debited from A/c XX9568 to ' + who });
  const t3 = new Date('2026-12-02T09:00:00+05:30').getTime();
  await page.evaluate(m => { window.__st.sms = true; window.__st.inbox = { normal: m, debug: [], bank: [] }; window.__persist(); },
    [sms('n1', 'Fund to home', 5000, t3), sms('n2', 'Zerodha Broking', 3000, t3 + 60000), sms('n3', 'CRED Club', 4000, t3 + 120000)]);
  await tick(5000); await page.evaluate(() => window.TP.onResume()); await tick(400);
  const dec = (await month(page, '2026-12')).items;
  const n1 = dec.find(i => i.s === 'n1'), n2 = dec.find(i => i.s === 'n2'), n3 = dec.find(i => i.s === 'n3');
  x = await xOf();
  ok(n1 && !n1.h && n1.o === 1 && n1.x === 'manual' && n1.n === 'Fund to home', 'the next money sent home is kept out of the daily limit by itself', n1);
  ok(n2 && !n2.h && n2.x === 'save' && n2.n === 'Nifty index fund' && x.inv[0].inv === 26000, 'the next payment to the broker goes into the holding', [n2, x.inv[0].inv]);
  ok(n3 && !n3.h && n3.x === 'xfer' && n3.n === 'To my own account', 'and the next one to CRED Club is left out of spending', n3);
  ok(!(await page.isVisible('.sortbox')), 'none of them waits for a tap');
  // editing one later keeps what was remembered
  await nav(page, 'spends'); await tick(200); await page.click('[data-act=edit][data-id="' + n1.id + '"]'); await tick(250); await page.fill('#e-note', 'Sent home, December'); await page.click('#sheet [data-sact=save]'); await tick(250);
  c = await core(page);
  ok(c.learn.fundtohome.x === 'manual' && c.learn.fundtohome.n === 'Sent home, December', 'editing it keeps it out of the daily limit next time, not turned into “not a spend”', c.learn.fundtohome);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  // the same in Malayalam
  s = await open(browser, { data: mk18('ml'), mock: { inbox: { normal: [], debug: [], bank: [] } } }); page = s.page; tick = s.tick;
  await page.click('[data-act=heldmore]'); await tick(150);
  ch = await chipsOf('h1');
  ok(ch.indexOf('വീട്ടിലേക്ക് അയച്ചത്') > -1 && ch[ch.length - 1] === 'മറ്റെന്തെങ്കിലും…' && (await chipsOf('h2')).indexOf('ലോൺ EMI') > -1, 'the new choices are in Malayalam', ch);
  await page.click('[data-act=sort][data-id=h2][data-as="kd:emi"]'); await tick(250);
  const sb = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'ഇത് എന്തായിരുന്നു?' && /Bajaj Finance Limite-ന് ₹2,794, 29 നവം, ഞായർ\./.test(sb) && /എല്ലാ മാസവും 29-ന് അടയ്ക്കേണ്ട ബില്ലായി ചേർക്കും; നവംബർ-ലേത് അടച്ചതായി കുറിക്കും\./.test(sb) && /ചേരുന്നത് തിരഞ്ഞെടുക്കൂ/.test(sb) && /ഇതിന് എന്ത് പേര് നൽകണം\?/.test(sb),
    'the sheet is in Malayalam', sb.slice(0, 400));
  const kinds = (await page.$$eval('#ot-kinds .chip', e => e.map(x => x.textContent))).join(' ');
  ok(!/[A-Za-z]{3,}/.test(kinds.replace(/EMI/g, '')), 'every ready answer is in Malayalam', kinds);
  await page.click('#ot-kinds [data-v=emi]'); await tick(80);
  const howT = (await txt(page, '#ot-howbox')) + ' ' + (await txt(page, '#ot-say')) + ' ' + (await txt(page, '#ot-keepbox'));
  ok(/ദിവസച്ചെലവ്\s*പരിധിക്ക് പുറത്ത്\s*ചെലവല്ല/.test(howT) && /ഇത് ചെലവാണ്, പക്ഷേ ദിവസ പരിധിയിൽ കൂട്ടില്ല\./.test(howT) && /അടുത്ത തവണയും Bajaj Finance Limite-ന് ഇതുതന്നെ ചെയ്യുക/.test(howT), 'so are how it counts, what that means and the remembering', howT);
  await page.click('#ot-kinds [data-v=home]'); await tick(80); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(/Bajaj Finance Limite ദിവസ പരിധിക്ക് പുറത്ത് നിർത്തി\./.test(await txt(page, '#toast')), 'and what it did', await txt(page, '#toast'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
