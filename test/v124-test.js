// 1.24: a trip split with friends: who was there, what each paid, who owes whom, the message for the group, and a friend's file.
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
const trip = async page => (await xOf(page)).tags.find(t => t.n === 'Munnar trip');
const give = async (page, tick, o) => { await page.evaluate(t => { window.__nv.importText = t; }, typeof o === 'string' ? o : 'Uruppika trip: ' + JSON.stringify(o)); await page.click('#sheet [data-sact=open]'); await tick(300); };
const RAHUL = { app: 'uruppika-trip', v: 1, id: 'rahul0phone1', who: 'Rahul', trip: 'munnar TRIP', cu: 'INR', at: 1, items: [{ d: '2026-11-29', a: 600, n: 'Tea and snacks' }, { d: '2026-11-30', a: 900, n: 'Boating' }] };
const latinIn = (page, sel, names) => page.evaluate(a => { const out = [], re = new RegExp('\\b(' + a[1].join('|') + ')\\b', 'g'); document.querySelectorAll(a[0] + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(re, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, [sel, names]);
const openTrip = async (page, tick) => { await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=tags]'); await tick(250); await page.click('#tg-list [data-sact=open]'); await tick(250); await page.click('#tg-split'); await tick(300); };

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let t, body, text, sent;

  console.log('A. a trip, and starting the split');
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=tags]'); await tick(250); await page.click('#sheet [data-sact=add]'); await tick(250);
  await page.fill('#tg-n', 'Munnar trip'); await page.fill('#tg-f', '2026-11-28'); await page.fill('#tg-t', '2026-12-02'); await page.click('#sheet [data-sact=save]'); await tick(300);
  await nav(page, 'home'); await tick(150);
  for (const [a, n] of [['1200', 'petrol'], ['900', 'lunch'], ['300', 'shirt']]) { await page.fill('#q-amt', a); await page.fill('#q-note', n); await page.click('#q-go'); await tick(250); }
  t = await trip(page);
  ok(t && (await dayItems(page, TODAY)).filter(i => i.tg === t.id).length === 3, 'three spends are under the trip');
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=tags]'); await tick(250); await page.click('#tg-list [data-sact=open]'); await tick(250);
  ok(await txt(page, '#tg-split') === 'Split it with friends', 'the trip offers to split it with friends');
  await page.click('#tg-split'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'Split it with friends' && /Your spends under this trip count as paid by you/.test(await txt(page, '#sheet-body')), 'the first time it asks who was there', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Name at least one other person.', 'someone else is needed', await txt(page, '#s-err'));
  await page.fill('#tq-p', 'Anu, Rahul, anu , Sanju'); await page.fill('#tq-me', 'Sanju'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Leave yourself out of the list.', 'you are not named twice', await txt(page, '#s-err'));
  await page.fill('#tq-p', 'Anu, Rahul, anu '); await page.click('#sheet [data-sact=save]'); await tick(300);
  t = await trip(page);
  ok(t.g && t.g.p.join() === 'Anu,Rahul' && (await xOf(page)).me === 'Sanju' && await toastOf(page) === 'Now add what the others paid.' && await txt(page, '#sheet-title') === 'Munnar trip', 'the people are kept, a name given twice once', t.g);
  ok(/It cost\s*₹2,400\s*Between 3 of you, that is ₹800 each\./.test(await txt(page, '#tp-total')) && /You\s*Gets back ₹1,600\s*₹2,400\s*Anu\s*Owes ₹800\s*₹0\s*Rahul\s*Owes ₹800\s*₹0/.test(await txt(page, '#tp-ppl')), 'so far only you have paid', await txt(page, '#tp-ppl'));

  console.log('B. what is only mine, and what the others paid');
  await page.click('#tp-mine [data-sact=mine]:has-text("Shirt")'); await tick(250);
  t = await trip(page);
  ok(t.g.x.length === 1 && /Shirt\s*Wed 2 Dec, only yours/.test(await txt(page, '#tp-mine')) && /It cost\s*₹2,100/.test(await txt(page, '#tp-total')), 'a spend that was only for you is left out', await txt(page, '#tp-mine'));
  await page.click('#sheet [data-sact=addother]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Add what someone paid' && await page.getAttribute('#to-w [data-v=Anu]', 'aria-pressed') === 'true', 'adding what someone paid starts on the first person');
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter how much.', 'an amount is needed');
  await page.fill('#to-a', '1500'); await page.fill('#to-n', 'Room'); await page.fill('#to-d', '2026-11-28'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Added ₹1,500 paid by Anu.' && /Room\s*Sat 28 Nov, Anu\s*₹1,500/.test(await txt(page, '#tp-others')), 'it is listed under what the others paid', await txt(page, '#tp-others'));
  ok(/It cost\s*₹3,600\s*Between 3 of you, that is ₹1,200 each\./.test(await txt(page, '#tp-total')) && /You\s*Gets back ₹900\s*₹2,100\s*Anu\s*Gets back ₹300\s*₹1,500\s*Rahul\s*Owes ₹1,200\s*₹0/.test(await txt(page, '#tp-ppl')), 'everyone has a balance', await txt(page, '#tp-ppl'));
  ok(/Rahul pays you\s*₹900\s*Rahul pays Anu\s*₹300/.test(await txt(page, '#tp-pay')), 'and the fewest payments that square it are listed', await txt(page, '#tp-pay'));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '124-split.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');

  console.log('C. sending it');
  await page.click('#sheet [data-sact=send]'); await tick(100);
  text = ((await calls(page)).filter(q => /^share:com\.whatsapp:/.test(q)).pop() || '').slice(19);
  ok(text === 'Munnar trip: ₹3,600 between 3, ₹1,200 each.\n\nPaid:\nSanju ₹2,100\nAnu ₹1,500\nRahul ₹0\n\nTo settle:\nRahul pays Sanju ₹900\nRahul pays Anu ₹300\n\nWorked out with Uruppika', 'the split goes to WhatsApp as a message with your name in it', text);
  await page.click('#sheet [data-sact=file]'); await tick(150);
  sent = await page.evaluate(() => window.__nv.shared);
  const mine = JSON.parse(sent.text.replace('Uruppika trip: ', ''));
  ok(sent.name === 'uruppika-trip-sanju.txt' && sent.mime === 'text/plain' && sent.text.indexOf('Uruppika trip: {') === 0 && mine.app === 'uruppika-trip' && mine.who === 'Sanju' && mine.trip === 'Munnar trip' && mine.cu === 'INR' && mine.items.length === 2 && mine.items.map(i => i.n).sort().join() === 'Lunch,Petrol' && !/Shirt/.test(sent.text), 'my shared spends on the trip go as a small file, without the one that was only mine', sent.text.slice(0, 200));

  console.log('D. a friend’s file');
  await give(page, tick, sent.text);
  ok(await toastOf(page) === 'Those are your own spends. Ask your friends for theirs.', 'my own file is refused', await toastOf(page));
  await give(page, tick, Object.assign({}, RAHUL, { trip: 'Goa' }));
  ok(await toastOf(page) === 'These are Rahul’s spends on “Goa”. Add a trip with that name first.', 'a file for a trip that is not here says so', await toastOf(page));
  await give(page, tick, Object.assign({}, RAHUL, { cu: 'AED' }));
  ok(await toastOf(page) === 'Rahul’s app is in AED and yours is in INR. Both need the same currency to add up.', 'so does one in another currency', await toastOf(page));
  await give(page, tick, RAHUL);
  t = await trip(page);
  ok(await toastOf(page) === 'Added 2 spends from Rahul to Munnar trip.' && t.g.e.length === 3 && t.g.e.filter(e => e.src === 'rahul0phone1').length === 2, 'Rahul’s spends are added under his name, whatever the case of the trip’s name', [await toastOf(page), t.g.e]);
  ok(/It cost\s*₹5,100\s*Between 3 of you, that is ₹1,700 each\./.test(await txt(page, '#tp-total')) && /Anu pays you\s*₹200\s*Rahul pays you\s*₹200/.test(await txt(page, '#tp-pay')) && /Boating\s*Mon 30 Nov, Rahul, from their file\s*₹900/.test(await txt(page, '#tp-others')), 'and the split is worked out again', [await txt(page, '#tp-pay'), await txt(page, '#tp-others')]);
  await give(page, tick, Object.assign({}, RAHUL, { items: [{ d: '2026-11-30', a: 1500, n: 'Boating and tea' }] }));
  t = await trip(page);
  ok(t.g.e.length === 2 && t.g.e.find(e => e.src).a === 1500, 'a later file from him takes the place of the earlier one', t.g.e);
  await page.click('#sheet details.raw summary'); await page.fill('#tp-paste', 'here ' + 'Uruppika trip: ' + JSON.stringify(Object.assign({}, RAHUL, { id: 'sneha0phone1', who: 'Sneha', items: [{ d: '2026-12-01', a: 400, n: 'Snacks' }] }))); await page.click('#sheet [data-sact=paste]'); await tick(300);
  t = await trip(page);
  ok(t.g.p.join() === 'Anu,Rahul,Sneha' && await toastOf(page) === 'Added 1 spend from Sneha to Munnar trip.' && /Between 4 of you, that is ₹1,375 each\./.test(await txt(page, '#tp-total')), 'a pasted message from someone new adds them to the trip', [t.g.p, await txt(page, '#tp-total')]);
  // picked under Restore in Settings, it is not taken for a backup
  await page.evaluate(o => { window.__nv.importText = 'Uruppika trip: ' + JSON.stringify(o); }, Object.assign({}, RAHUL, { items: [{ d: '2026-11-30', a: 1100, n: 'Boating' }] }));
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=restore]'); await tick(300);
  ok(await toastOf(page) === 'Added 1 spend from Rahul to Munnar trip.' && await txt(page, '#sheet-title') === 'Munnar trip' && (await core(page)).bills.length === 4, 'a trip file picked under Restore goes to the trip, and nothing is replaced', await toastOf(page));

  console.log('E. changing things');
  await page.click('#tp-others [data-sact=other]:has-text("Room")'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'What they paid' && await page.inputValue('#to-a') === '1500', 'an entry opens to be changed');
  await page.fill('#to-a', '1900'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok((await trip(page)).g.e.find(e => e.n === 'Room').a === 1900, 'and is saved');
  await page.click('#tp-others [data-sact=other]:has-text("Room")'); await tick(250); await page.click('#sheet [data-sact=del]'); await tick(300);
  ok(!(await trip(page)).g.e.some(e => e.n === 'Room') && await toastOf(page) === 'Removed.', 'or removed');
  await page.click('#toast button'); await tick(300);
  ok((await trip(page)).g.e.some(e => e.n === 'Room'), 'and brought back');
  await page.click('#sheet [data-sact=people]'); await tick(250);
  ok(await page.inputValue('#tq-p') === 'Anu, Rahul, Sneha', 'the people can be changed');
  await page.fill('#tq-p', 'Rahul, Sneha'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Anu has payments on this trip. Remove those first, or keep the name.', 'someone with payments cannot be dropped by mistake', await txt(page, '#s-err'));
  await page.click('#sheet [data-sact=stop]'); await tick(300);
  ok(!(await trip(page)).g && await toastOf(page) === 'The split is off.' && await txt(page, '#tg-split') === 'Split it with friends', 'the split can be turned off');
  await page.click('#toast button'); await tick(300);
  t = await trip(page);
  ok(t.g && t.g.p.length === 3 && t.g.e.length === 3 && await txt(page, '#sheet-title') === 'Munnar trip', 'and brought back whole', t.g);
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=tags]'); await tick(250);
  ok(/Munnar trip.*3 spends, on now, split between 4/.test(await txt(page, '#tg-list')), 'the list of trips says it is split', await txt(page, '#tg-list'));
  ok(!s.errs.length, 'no page errors', s.errs);

  console.log('F. in Malayalam, and on a narrow dark phone');
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  await openTrip(page, tick);
  const NAMES = ['Uruppika', 'Munnar trip', 'Anu', 'Rahul', 'Sneha', 'Sanju'];
  let left = await latinIn(page, '#sheet', NAMES);
  body = await txt(page, '#sheet-body');
  ok(/ഇതിന് ചെലവായത്/.test(body) && /നിങ്ങൾ 4 പേർക്കിടയിൽ, ഓരോരുത്തർക്കും/.test(body) && /കണക്ക് തീർക്കാൻ/.test(body) && !left.length, 'the split', left);
  await page.click('#sheet [data-sact=send]'); await tick(100);
  text = ((await calls(page)).filter(q => /^share:com\.whatsapp:/.test(q)).pop() || '').slice(19);
  ok(/^Munnar trip: 4 പേർക്കിടയിൽ ₹[\d,.]+; ഓരോരുത്തർക്കും ₹[\d,.]+\.\n\nഅടച്ചത്:\nSanju ₹2,100/.test(text) && /കണക്ക് തീർക്കാൻ:\n.+ → .+: ₹/.test(text) && /ഉറുപ്പികയിൽ കണക്കാക്കിയത്$/.test(text), 'the message for the group is in Malayalam too', text);
  await page.click('#sheet [data-sact=addother]'); await tick(250);
  left = await latinIn(page, '#sheet', NAMES);
  ok(!left.length, 'adding what someone paid', left);
  await page.click('.sheet-head [data-close]'); await tick(150); await openTrip(page, tick); await page.click('#sheet [data-sact=people]'); await tick(250);
  left = await latinIn(page, '#sheet', NAMES);
  ok(!left.length, 'who was there', left);
  await s.ctx.close();
  const pre = JSON.parse(SAMPLE);
  pre.core.x = Object.assign({}, pre.core.x, { me: 'Sanju', tags: [{ id: 'tr1', n: 'Munnar trip', f: '2026-11-28', t: '2026-12-02', on: 1, g: { p: ['Anu', 'Rahul', 'A friend with a very long name'], e: [{ id: 'e1', w: 'Anu', a: 1500, n: 'Room for two nights at the hill station', d: '2026-11-28' }], x: [] } }] });
  s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
  await page.fill('#q-amt', '1200'); await page.fill('#q-note', 'petrol'); await page.click('#q-go'); await tick(250);
  await openTrip(page, tick);
  ok(await txt(page, '#sheet-title') === 'Munnar trip' && await overflow(page) <= 0, 'the split fits a narrow phone', await overflow(page));
  await still(page); await page.screenshot({ path: path.join(SHOTS, '124-split-dark-320.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
