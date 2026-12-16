// 1.27: the shopping list: adding, ticking off, a rough total from the price book, sending it, and the list in a household update.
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
const still = async page => { await page.clock.runFor(700); await page.waitForTimeout(600); };
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const tool = async (page, tick, act) => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=' + act + ']'); await tick(300); };
const WORD = 'thenmala';
const sealed = o => 'Uruppika update: URUPPIKA-LOCKED-1:' + Buffer.from(WORD + '\n' + JSON.stringify(o), 'utf8').toString('base64');
const unsealed = t => { const raw = Buffer.from(t.replace('Uruppika update: URUPPIKA-LOCKED-1:', ''), 'base64').toString('utf8'); return JSON.parse(raw.slice(raw.indexOf('\n') + 1)); };

(async () => {
  const browser = await chromium.launch();
  const pre = JSON.parse(SAMPLE);
  pre.core.x = Object.assign({}, pre.core.x, { pb: [{ id: 'p1', n: 'Milk', u: 'litre', e: [{ d: '2026-11-01', p: 56 }] }, { id: 'p2', n: 'Rice', u: 'kilo', e: [{ d: '2026-11-01', p: 62 }] }] });
  let s = await open(browser, { data: JSON.stringify(pre) }), { page, tick } = s;
  let x, text;

  console.log('A. the list');
  await nav(page, 'tools'); await tick(150);
  ok(/Shopping list\s*What to buy, to tick off or send/.test(await txt(page, '#tools-track')) && (await page.$$('#tools-track li')).length === 17, 'Tools has the shopping list', await txt(page, '#tools-track'));
  await page.click('#view [data-act=shoplist]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Shopping list' && /Write what to buy, tick things off in the shop, and send the list to whoever is going\./.test(await txt(page, '#sl-none')), 'an empty list says what it is for');
  await page.click('#sheet [data-sact=add]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Type something to add.', 'nothing typed, nothing added');
  await page.fill('#sl-add', 'Milk, eggs ,  Basmati rice, milk'); await page.press('#sl-add', 'Enter'); await tick(300);
  x = await xOf(page);
  ok(x.shop.length === 3 && x.shop.map(i => i.n).join() === 'Milk,eggs,Basmati rice' && await toastOf(page) === 'Added 3 things.', 'several things go in at once, a repeat only once', x.shop);
  ok(/Milk\s*₹56\s*eggs\s*Basmati rice\s*₹62/.test(await txt(page, '#sl-open')) && /About ₹118 for the 2 things with a price in your price book\./.test(await txt(page, '#sl-est')), 'things in the price book show a price and a rough total', [await txt(page, '#sl-open'), await txt(page, '#sl-est')]);
  await page.fill('#sl-add', 'Eggs'); await page.click('#sheet [data-sact=add]'); await tick(100);
  ok(await txt(page, '#s-err') === 'That is on the list already.', 'the same thing is not added twice', await txt(page, '#s-err'));
  await page.click('#sl-open [data-sact=tick]:has-text("eggs")'); await tick(250);
  x = await xOf(page);
  ok(x.shop.find(i => i.n === 'eggs').done === 1 && /^eggs$/.test(await txt(page, '#sl-got')) && !/eggs/.test(await txt(page, '#sl-open')), 'a tap ticks a thing off and moves it under Got', await txt(page, '#sheet-body'));
  await page.click('#sl-got [data-sact=tick]'); await tick(250);
  ok((await xOf(page)).shop.find(i => i.n === 'eggs').done === 0, 'another tap brings it back');
  await page.click('#sheet [data-sact=send]'); await tick(100);
  text = ((await calls(page)).filter(q => /^share:com\.whatsapp:/.test(q)).pop() || '').slice(19);
  ok(text === 'Shopping list\n\n• Milk\n• eggs\n• Basmati rice', 'the list goes to WhatsApp as a message', text);
  await page.click('#sl-open [data-sact=tick]:has-text("Milk")'); await tick(250); await page.click('#sl-open [data-sact=tick]:has-text("eggs")'); await tick(250);
  await still(page); await page.screenshot({ path: path.join(SHOTS, '127-list.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await page.click('#sheet [data-sact=cost]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Add a spend' && await page.inputValue('#e-note') === 'Shopping' && await page.getAttribute('#e-chips [data-cat=grocery]', 'aria-pressed') === 'true' && await page.inputValue('#e-date') === TODAY, 'what it cost opens a spend under Groceries, for today');
  await page.fill('#e-amt', '240'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok((await dayItems(page, TODAY)).some(i => i.n === 'Shopping' && i.a === 240 && i.c === 'grocery'), 'and it is logged');
  await tool(page, tick, 'shoplist');
  await page.click('#sheet [data-sact=clear]'); await tick(300);
  ok((await xOf(page)).shop.length === 1 && await toastOf(page) === 'Cleared.' && await page.$('#sl-got') === null, 'what is got can be cleared');
  await page.click('#toast button'); await tick(300);
  ok((await xOf(page)).shop.length === 3, 'and brought back');
  await nav(page, 'tools'); await tick(150);
  ok(/Shopping list\s*1 thing to buy/.test(await txt(page, '#tools-track')), 'Tools counts what is left', await txt(page, '#tools-track'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('B. the list in a household update');
  pre.core.x = Object.assign({}, pre.core.x, { me: 'Sanju', shop: [{ id: 's1', n: 'Milk', done: 0 }, { id: 's2', n: 'Soap', done: 1 }], sh: { mode: 'couple', id: 'sanju0phone', word: WORD, cats: [], split: 'equal', pct: 50, mem: [], sett: [], goals: [], pocket: [] } });
  s = await open(browser, { data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
  ok(/You have something to send/.test(await txt(page, '#sh-home')), 'a list with something on it is something to send', await txt(page, '#sh-home'));
  await page.click('#sh-home [data-act=together]'); await tick(300); await page.click('#sheet [data-sact=send]'); await tick(250);
  const up = unsealed((await page.evaluate(() => window.__nv.shared)).text);
  ok(up.list.join() === 'Milk' && up.items.length === 0, 'my update carries what is still to buy, and not what is got', up.list);
  await page.evaluate(t => { window.__nv.importText = t; }, sealed({ app: 'uruppika-shared', v: 1, id: 'asha0phone1', who: 'Asha', at: new Date('2026-12-02T09:00:00+05:30').getTime(), from: '2026-10', cu: 'INR', pct: 50, items: [], sett: [], goals: [], list: ['Curd', 'milk', 'Coconut oil'] }));
  await page.click('#sheet [data-sact=open]'); await tick(300);
  ok((await xOf(page)).sh.mem[0].list.join() === 'Curd,milk,Coconut oil', 'her update brings her list', (await xOf(page)).sh.mem[0].list);
  await tool(page, tick, 'shoplist');
  ok(/From the list of Asha\s*Curd\s*Add\s*milk\s*Add\s*Coconut oil\s*Add/.test(await txt(page, '#sheet-body')), 'her list shows under mine', await txt(page, '#sheet-body'));
  await page.click('.sl-their [data-sact=take][data-n="Curd"]'); await tick(300);
  ok((await xOf(page)).shop.some(i => i.n === 'Curd' && !i.done) && await toastOf(page) === 'Added.', 'one of her things can be added to mine');
  await page.click('.sl-their [data-sact=take][data-n="milk"]'); await tick(300);
  ok(await toastOf(page) === 'That is on the list already.' && (await xOf(page)).shop.filter(i => i.n.toLowerCase() === 'milk').length === 1, 'and one I already have is not added again', await toastOf(page));
  ok(!s.errs.length, 'no page errors', s.errs);

  console.log('C. in Malayalam, and on a narrow dark phone');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await tool(page, tick, 'shoplist');
  const left = await latinIn(page, '#sheet', ['Uruppika', 'Asha', 'Milk', 'Soap', 'Curd', 'milk', 'Coconut oil']);
  ok(await txt(page, '#sheet-title') === 'ഷോപ്പിംഗ് ലിസ്റ്റ്' && /വാങ്ങാനുള്ളവ/.test(await txt(page, '#sheet-body')) && !left.length, 'the list is in Malayalam', left);
  await page.click('#sheet [data-sact=send]'); await tick(100);
  text = ((await calls(page)).filter(q => /^share:com\.whatsapp:/.test(q)).pop() || '').slice(19);
  ok(/^ഷോപ്പിംഗ് ലിസ്റ്റ്\n\n• Milk/.test(text), 'and so is the heading of the message', text);
  await s.ctx.close();
  pre.core.x.shop = [{ id: 's1', n: 'A very long thing to buy from the supermarket', done: 0 }, { id: 's2', n: 'Soap', done: 1 }];
  s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
  await tool(page, tick, 'shoplist');
  ok(await overflow(page) <= 0, 'it fits a narrow phone', await overflow(page));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '127-list-dark-320.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
