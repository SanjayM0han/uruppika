// 1.21: solo, couple and family. Spends marked as ours, the update that goes between phones, who owes whom, a budget, goals saved for together and pocket money.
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

const WORD = 'thenmala';
const sealed = (o, word) => 'Uruppika update: URUPPIKA-LOCKED-1:' + Buffer.from((word || WORD) + '\n' + JSON.stringify(o), 'utf8').toString('base64');
const unsealed = t => { const raw = Buffer.from(t.replace('Uruppika update: URUPPIKA-LOCKED-1:', ''), 'base64').toString('utf8'); return JSON.parse(raw.slice(raw.indexOf('\n') + 1)); };
const ASHA = { app: 'uruppika-shared', v: 1, id: 'asha0phone1', who: 'Asha', at: new Date('2026-12-02T09:00:00+05:30').getTime(), from: '2026-10', cu: 'INR', pct: 50,
  items: [{ i: 'a1', d: '2026-12-01', a: 1200, n: 'Electricity', c: 'Bills' }, { i: 'a2', d: '2026-11-20', a: 600, n: 'Milk', c: 'Groceries' }], sett: [], goals: [{ n: 'Goa trip', a: 20000, p: 3000 }] };
const give = async (page, tick, text) => { await page.evaluate(t => { window.__nv.importText = t; }, text); await page.click('#sheet [data-sact=open]'); await tick(300); };
const sh = async page => (await core(page)).x.sh;

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, {}), { page, tick } = s;
  let c, it, S, body, up;

  console.log('A. solo, as before');
  S = await sh(page);
  ok(S.mode === 'solo' && /^[a-z0-9]{6,24}$/.test(S.id) && !S.mem.length, 'data from 1.20 opens as solo', S);
  ok(await page.$('#sh-home') === null, 'Home has no row for it');
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  ok(await page.$('#e-shf') === null, 'the spend form does not ask whose spend it is');
  await nav(page, 'tools'); await tick(150);
  ok(/Together\s*Share some spends with your partner or family/.test(await txt(page, '#tools-family')) && await page.$('#view [data-act=family]') === null, 'Tools has one row for it, and the older Family row is gone while it holds nothing', await txt(page, '#tools-track'));
  await nav(page, 'settings'); await tick(150);
  ok(/^Just you\./.test(await txt(page, '#set-sh')), 'Settings says it is just you', await txt(page, '#set-sh'));

  console.log('B. setting up for two');
  await nav(page, 'tools'); await tick(150); await page.click('#view [data-act=together]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Solo, couple or family' && await page.isHidden('#st-more') && /everything is yours alone/.test(await txt(page, '#st-hint')), 'the first time, Together opens the setup with Just me picked', await txt(page, '#sheet-body'));
  await page.click('#st-mode [data-v=couple]'); await tick(60);
  ok(await page.isVisible('#st-more') && await page.isVisible('#st-couple') && await page.isHidden('#st-pctf') && /who owes whom/.test(await txt(page, '#st-hint')), 'Two of us asks for a name, a word, the shared categories and how you share');
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter your name, so the others know whose update it is.', 'a name is needed', await txt(page, '#s-err'));
  await page.fill('#st-me', 'Sanju'); await page.fill('#st-word', 'abc'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Pick a word of four letters or more.', 'and a word of some length', await txt(page, '#s-err'));
  await page.fill('#st-word', WORD); await page.click('#st-cats [data-cat=grocery]'); await page.click('#st-cats [data-cat=food]'); await tick(60);
  await page.click('#sheet [data-sact=save]'); await tick(300);
  S = await sh(page); c = await core(page);
  ok(S.mode === 'couple' && S.word === WORD && S.cats.join() === 'grocery,food' && S.split === 'equal' && c.x.me === 'Sanju' && await toastOf(page) === 'Set for the two of you.', 'it is saved', S);
  ok(await txt(page, '#sheet-title') === 'The two of you' && /Spent together\s*₹0\s*Only yours so far\. Add an update from your partner below\./.test(await txt(page, '#sh-total')) && /^Mark a spend as ours, then send your update\. Only what is marked as ours is in it\.$/.test(await txt(page, '#sh-sent')), 'and the screen for the two of you opens, empty', await txt(page, '#sheet-body'));
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await page.screenshot({ path: path.join(SHOTS, '121-couple-empty.png') });

  console.log('C. marking spends as ours');
  await nav(page, 'home'); await tick(150);
  await page.fill('#q-amt', '450'); await page.fill('#q-note', 'vegetables'); await page.click('#q-go'); await tick(250);
  await page.fill('#q-amt', '80'); await page.fill('#q-note', 'chai'); await page.click('#q-go'); await tick(250);
  let today = await dayItems(page, TODAY);
  const veg = today.find(i => i.n === 'Vegetables'), chai = today.find(i => i.n === 'Chai');
  ok(veg && veg.sh === 1 && chai && !chai.sh, 'a spend in a category that is usually shared starts as ours, another stays mine', [veg, chai]);
  ok(/Vegetables.*ours/.test(await txt(page, '#view')) && !/Chai[^₹]*ours/.test(await txt(page, '#view')), 'the row says ours', await txt(page, '#view'));
  ok(/₹450 spent together this month\s*No update from your partner yet\.\s*You have something to send/.test(await txt(page, '#sh-home')), 'Home shows the month together, and that there is something to send', await txt(page, '#sh-home'));
  await page.click('[data-act=edit][data-id="' + chai.id + '"]'); await tick(250);
  ok(await page.getAttribute('#e-sh [data-v="0"]', 'aria-pressed') === 'true' && /Ours goes into the update your partner gets\./.test(await txt(page, '#e-shf')), 'the form shows whose spend it is', await txt(page, '#e-shf'));
  await page.click('#e-sh [data-v="1"]'); await tick(60); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok((await dayItems(page, TODAY)).find(i => i.id === chai.id).sh === 1, 'a spend can be made ours');
  await page.click('[data-act=edit][data-id="' + chai.id + '"]'); await tick(250); await page.click('#e-sh [data-v="0"]'); await page.click('#sheet [data-sact=save]'); await tick(250);
  ok(!(await dayItems(page, TODAY)).find(i => i.id === chai.id).sh, 'and mine again');
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  ok(await page.getAttribute('#e-sh [data-v="0"]', 'aria-pressed') === 'true', 'a new spend starts as mine');
  await page.click('#e-chips [data-cat=food]'); await tick(60);
  ok(await page.getAttribute('#e-sh [data-v="1"]', 'aria-pressed') === 'true', 'and follows the category picked');
  await page.click('#e-chips [data-cat=tea]'); await tick(60);
  ok(await page.getAttribute('#e-sh [data-v="0"]', 'aria-pressed') === 'true', 'both ways');
  await page.click('#e-sh [data-v="1"]'); await page.click('#e-chips [data-cat=fun]'); await tick(60);
  ok(await page.getAttribute('#e-sh [data-v="1"]', 'aria-pressed') === 'true', 'until it is chosen by hand');
  await page.fill('#e-amt', '300'); await page.fill('#e-note', 'Cinema'); await page.fill('#e-date', '2026-11-28'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = (await month(page, '2026-11')).items.find(i => i.n === 'Cinema');
  ok(it && it.sh === 1 && it.c === 'fun', 'and is saved so', it);
  await page.click('[data-act=addpast]'); await tick(250);
  await page.fill('#e-amt', '900'); await page.fill('#e-note', 'Rice sack'); await page.click('#e-chips [data-cat=grocery]'); await page.fill('#e-date', '2026-09-15'); await page.uncheck('#e-in'); await page.click('#sheet [data-sact=save]'); await tick(250);
  it = (await month(page, '2026-09')).items.find(i => i.n === 'Rice sack');
  ok(it && it.o === 1 && it.sh === 1, 'a spend kept outside the daily limit can be ours too', it);

  console.log('D. sending my update');
  await nav(page, 'home'); await tick(150); await page.click('#sh-home [data-act=together]'); await tick(250);
  ok(/Spent together\s*₹450/.test(await txt(page, '#sh-total')) && /You\s*1 spend\s*₹450/.test(await txt(page, '#sh-who')) && /Groceries100%\s*₹450/.test(await txt(page, '#sh-cats')) && /Vegetables\s*Wed 2 Dec, you\s*₹450/.test(await txt(page, '#sh-list')), 'the month shows what I marked as ours', await txt(page, '#sheet-body'));
  ok(/^You have not sent an update yet\./.test(await txt(page, '#sh-sent')), 'and that nothing has been sent', await txt(page, '#sh-sent'));
  await page.click('#sheet [data-sact=send]'); await tick(250);
  let sent = await page.evaluate(() => window.__nv.shared);
  up = unsealed(sent.text);
  ok(sent.name === 'uruppika-update-sanju.txt' && sent.mime === 'text/plain' && sent.pkg === 'com.whatsapp' && sent.text.indexOf('Uruppika update: URUPPIKA-LOCKED-1:') === 0, 'the update goes to WhatsApp as a small locked file', [sent.name, sent.text.slice(0, 50)]);
  ok(up.app === 'uruppika-shared' && up.who === 'Sanju' && up.cu === 'INR' && up.pct === 50 && up.from === '2026-10' && up.items.length === 2 && !/Rice sack/.test(JSON.stringify(up)) && up.items.map(i => i.n).sort().join() === 'Cinema,Vegetables' && up.items.every(i => i.c && i.d && i.a > 0), 'it holds my name and the spends marked as ours in the last three months, and nothing else', up);
  ok(!/chai|Chai|salary|bal|card/i.test(JSON.stringify(up)), 'nothing that is only mine is in it');
  ok(/^Your last update went on Wed 2 Dec\./.test(await txt(page, '#sh-sent')), 'the screen says when it went', await txt(page, '#sh-sent'));
  await nav(page, 'home'); await tick(150);
  ok(!/something to send/.test(await txt(page, '#sh-home')), 'and Home stops asking', await txt(page, '#sh-home'));

  console.log('E. an update from my partner');
  await page.click('#sh-home [data-act=together]'); await tick(250);
  await give(page, tick, sealed(ASHA, 'otherword'));
  ok(await toastOf(page) === 'This update is locked with a different word. Check that both phones have the same word.' && !(await sh(page)).mem.length, 'an update locked with another word is refused, and says why', await toastOf(page));
  await give(page, tick, sealed(Object.assign({}, ASHA, { cu: 'AED' })));
  ok(await toastOf(page) === 'Asha’s app is in AED and yours is in INR. Both need the same currency to add up.', 'so is one in another currency', await toastOf(page));
  await give(page, tick, sent.text);
  ok(await toastOf(page) === 'That is your own update. Ask the others for theirs.', 'and my own', await toastOf(page));
  await give(page, tick, sealed(ASHA));
  S = await sh(page);
  ok(await toastOf(page) === 'Added Asha’s update: 2 shared spends.' && S.mem.length === 1 && S.mem[0].n === 'Asha' && S.mem[0].items.length === 2 && S.mem[0].goals.length === 1, 'the right one is added', [await toastOf(page), S.mem]);
  body = await txt(page, '#sheet-body');
  ok(/Spent together\s*₹1,650\s*From the spends each of you marked as ours\./.test(await txt(page, '#sh-total')) && /You\s*1 spend\s*₹450/.test(await txt(page, '#sh-who')) && /Asha\s*1 spend, as of Wed 2 Dec\s*₹1,200/.test(await txt(page, '#sh-who')), 'December adds up both', await txt(page, '#sh-who'));
  ok(/^You owe Asha ₹375 for December\.\s*What is spent together is shared equally\. You owe Asha ₹525 over the last three months\./.test(await txt(page, '#sh-owe')) && await page.isVisible('#sh-owe [data-sact=settle]'), 'and says who owes whom, for the month and over three', await txt(page, '#sh-owe'));
  ok(/Bills73%\s*₹1,200\s*Groceries27%\s*₹450/.test(await txt(page, '#sh-cats')) && /Vegetables\s*Wed 2 Dec, you\s*₹450\s*Electricity\s*Tue 1 Dec, Asha\s*₹1,200/.test(await txt(page, '#sh-list')), 'with where it went and each spend', await txt(page, '#sh-list'));
  await page.clock.runFor(700); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, '121-couple.png') });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await page.click('#sheet [data-sact=prev]'); await tick(200);
  ok(/November 2026/.test(body = await txt(page, '#sheet-body')) && /Spent together\s*₹900/.test(body) && /^You owe Asha ₹150 for November\./.test(await txt(page, '#sh-owe')), 'November is worked out by itself', await txt(page, '#sh-owe'));
  await page.click('#sheet [data-sact=next]'); await tick(200);
  // the same update again, with one more spend: it replaces, it does not add twice
  await give(page, tick, sealed(Object.assign({}, ASHA, { items: ASHA.items.concat([{ i: 'a3', d: '2026-12-02', a: 150, n: 'Gas', c: 'Bills' }]) })));
  S = await sh(page);
  ok(S.mem.length === 1 && S.mem[0].items.length === 3 && /Spent together\s*₹1,800/.test(await txt(page, '#sh-total')), 'a later update from the same person replaces the earlier one', S.mem[0].items);
  await give(page, tick, sealed(Object.assign({}, ASHA, { id: 'ravi0phone1', who: 'Ravi' })));
  ok(await toastOf(page) === 'This is from Ravi, not Asha. Switch to Family to add more people.' && (await sh(page)).mem.length === 1, 'a third person is not added for a couple', await toastOf(page));
  // as a pasted message
  await page.click('#sh-who [data-sact=drop]'); await tick(250);
  ok(!(await sh(page)).mem.length, 'a person can be removed');
  await page.click('#sheet details.raw summary'); await page.fill('#sh-paste', 'Hi! ' + sealed(ASHA)); await page.click('#sheet [data-sact=paste]'); await tick(300);
  ok((await sh(page)).mem.length === 1 && await toastOf(page) === 'Added Asha’s update: 2 shared spends.', 'an update that came as a message can be pasted', await toastOf(page));

  console.log('F. settling up');
  await page.click('#sh-owe [data-sact=settle]'); await tick(250);
  ok(await txt(page, '#sheet-title') === 'Paid to Asha' && await page.inputValue('#ss-a') === '375' && /You owe ₹375 for December\./.test(await txt(page, '#sheet-body')), 'paying my partner starts at what I owe', await txt(page, '#sheet-body'));
  await page.click('#sheet [data-sact=save]'); await tick(300);
  S = await sh(page); it = (await dayItems(page, TODAY)).find(i => i.n === 'Settled with Asha');
  ok(S.sett.length === 1 && S.sett[0].a === 375 && S.sett[0].mk === '2026-12' && S.sett[0].to === 'asha0phone1' && it && it.o === 1 && it.x === 'manual' && !it.sh && await toastOf(page) === 'Noted. Send your update so Asha sees it.', 'it is noted, and logged outside the daily limit', [S.sett, it]);
  ok(/^You are even for December\.\s*What is spent together is shared equally\. You owe Asha ₹150 over the last three months\./.test(await txt(page, '#sh-owe')) && await page.$('#sh-owe [data-sact=settle]') === null, 'December is even, and November is still owed', await txt(page, '#sh-owe'));
  ok(/^Something changed since your last update\./.test(await txt(page, '#sh-sent')), 'there is something new to send', await txt(page, '#sh-sent'));
  await page.click('#sheet [data-sact=send]'); await tick(250);
  up = unsealed((await page.evaluate(() => window.__nv.shared)).text);
  ok(up.sett.length === 1 && up.sett[0].a === 375 && up.sett[0].to === 'asha0phone1' && up.sett[0].mk === '2026-12', 'the next update carries the payment', up.sett);
  // on her phone the same payment shows as received: her update says what she paid me instead
  await give(page, tick, sealed(Object.assign({}, ASHA, { items: [{ i: 'a9', d: '2026-12-01', a: 100, n: 'Bread', c: 'Groceries' }], sett: [{ i: 's1', d: '2026-12-02', a: 50, to: (await sh(page)).id, mk: '2026-12' }] })));
  ok(/^Asha owes you ₹500 for December\./.test(await txt(page, '#sh-owe')), 'what she paid me counts the other way', await txt(page, '#sh-owe'));
  await nav(page, 'home'); await tick(150);
  ok(/₹550 spent together this month\s*Asha owes you ₹650\./.test(await txt(page, '#sh-home')), 'Home gives the balance over the three months', await txt(page, '#sh-home'));

  console.log('G. sharing by a share');
  await nav(page, 'settings'); await tick(150);
  ok(/^Set for the two of you, with Asha\.$/.test(await txt(page, '#set-sh')), 'Settings says who it is set for', await txt(page, '#set-sh'));
  await page.click('[data-act=shsetup]'); await tick(250);
  await page.click('#st-split [data-v=ratio]'); await tick(60); await page.fill('#st-pct', '0'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Enter a share from 1 to 99.', 'a share has to be a share', await txt(page, '#s-err'));
  await page.fill('#st-pct', '60'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/Your share is 60% of what is spent together\..*Asha’s phone says a share of 50%, which does not add up to 100 with yours\./.test(await txt(page, '#sh-owe')), 'the split follows my share, and a mismatch with her phone is pointed out', await txt(page, '#sh-owe'));
  await give(page, tick, sealed(Object.assign({}, ASHA, { pct: 40 })));
  ok(/^You owe Asha ₹165 for December\.\s*Your share is 60% of what is spent together\./.test(await txt(page, '#sh-owe')) && !/does not add up/.test(await txt(page, '#sh-owe')), 'once her phone says 40 it is settled at 60 and 40', await txt(page, '#sh-owe'));
  await page.click('#sheet [data-sact=send]'); await tick(250);
  up = unsealed((await page.evaluate(() => window.__nv.shared)).text);
  ok(up.pct === 60, 'my update carries my share');

  console.log('H. a goal saved for together');
  await page.click('#sheet [data-sact=addgoal]'); await tick(250);
  await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Say what it is for.', 'a goal needs a name');
  await page.fill('#sg-n', 'goa trip'); await page.fill('#sg-a', '20000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/goa trip\s*₹3,000 of ₹20,000\s*Your part ₹0, Asha ₹3,000/.test(await txt(page, '#sh-goals')), 'the same name on both phones is one goal', await txt(page, '#sh-goals'));
  await page.click('#sh-goals [data-sact=goal]'); await tick(250); await page.fill('#sg-p', '2000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/₹5,000 of ₹20,000\s*Your part ₹2,000, Asha ₹3,000/.test(await txt(page, '#sh-goals')) && await toastOf(page) === 'Put ₹2,000 towards goa trip.' && !(await dayItems(page, TODAY)).some(i => /Saved for/.test(i.n)), 'money put in adds to it, and is not logged unless asked', await txt(page, '#sh-goals'));
  ok(/^Something changed since your last update\./.test(await txt(page, '#sh-sent')), 'and is something new to send');
  await page.click('#sheet [data-sact=send]'); await tick(250);
  up = unsealed((await page.evaluate(() => window.__nv.shared)).text);
  ok(up.goals.length === 1 && up.goals[0].p === 2000 && up.goals[0].a === 20000, 'my update carries my part', up.goals);

  console.log('I. the family');
  await page.click('#sheet [data-sact=setup]'); await tick(250); await page.click('#st-mode [data-v=family]'); await tick(60);
  ok(await page.isHidden('#st-couple') && /Up to six phones/.test(await txt(page, '#st-hint')), 'Family drops the question of how two share');
  await page.fill('#st-bud', '5000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(await txt(page, '#sheet-title') === 'The family' && await toastOf(page) === 'Set for the family.' && await page.$('#sh-owe') === null, 'the screen is the family’s, without who owes whom', await txt(page, '#sheet-title'));
  await give(page, tick, sealed({ app: 'uruppika-shared', v: 1, id: 'ravi0phone1', who: 'Ravi', at: ASHA.at, from: '2026-10', cu: 'INR', pct: 50, items: [{ i: 'r1', d: '2026-12-02', a: 2500, n: 'School fees', c: 'Other' }], sett: [], goals: [] }));
  ok((await sh(page)).mem.length === 2 && /Spent together\s*₹4,150\s*₹850 left of the budget of ₹5,000\./.test(await txt(page, '#sh-total')) && /Ravi\s*1 spend, as of Wed 2 Dec\s*₹2,500/.test(await txt(page, '#sh-who')), 'a second person is added, and the budget is counted down', await txt(page, '#sh-total'));
  await page.click('#sheet [data-sact=addpocket]'); await tick(250);
  await page.fill('#pk-n', 'Appu'); await page.fill('#pk-a', '500'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(/Appu\s*₹0 given of ₹500 in December\s*₹500/.test(await txt(page, '#sh-pocket')), 'pocket money for a child is listed', await txt(page, '#sh-pocket'));
  await page.click('#sh-pocket [data-sact=pocket]'); await tick(250);
  ok(await page.inputValue('#pk-g') === '500', 'giving starts at what is left for the month');
  await page.fill('#pk-g', '200'); await page.click('#sheet [data-sact=save]'); await tick(300);
  it = (await dayItems(page, TODAY)).find(i => i.n === 'Pocket money, Appu');
  ok(/Appu\s*₹200 given of ₹500 in December\s*₹300/.test(await txt(page, '#sh-pocket')) && it && it.a === 200 && it.o === 1 && !it.sh && it.m === 'cash' && await toastOf(page) === 'Noted ₹200 for Appu.', 'what is given is counted and logged', [await txt(page, '#sh-pocket'), it]);
  await page.clock.runFor(700); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, '121-family.png'), fullPage: false });
  ok(await overflow(page) <= 0, 'nothing runs off the side');
  await nav(page, 'home'); await tick(150);
  ok(/The family/.test(await txt(page, '#view')) && /₹4,150 spent together this month\s*₹850 left of the budget\./.test(await txt(page, '#sh-home')), 'Home shows the family’s month against the budget', await txt(page, '#sh-home'));
  await page.click('#sh-home [data-act=together]'); await tick(250); await page.click('#sheet [data-sact=setup]'); await tick(250); await page.click('#st-mode [data-v=couple]'); await page.click('#sheet [data-sact=save]'); await tick(100);
  ok(await txt(page, '#s-err') === 'Updates from 2 people are kept. Remove all but one first, or stay with Family.', 'going back to two is refused while two others are kept', await txt(page, '#s-err'));
  await page.click('.sheet-head [data-close]'); await tick(100); await page.click('#sh-home [data-act=together]'); await tick(250);
  await page.click('#sh-who [data-sact=drop][data-id=ravi0phone1]'); await tick(250);
  ok((await sh(page)).mem.length === 1 && await toastOf(page) === 'Removed.', 'a person can be removed');
  await page.click('#toast button'); await tick(250);
  ok((await sh(page)).mem.length === 2, 'and brought back');

  console.log('J. a backup and back to solo');
  const before = await sh(page);
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=backup]'); await tick(100);
  const exp = await page.evaluate(() => window.__nv.exported);
  await nav(page, 'home'); await tick(150); await page.click('#sh-home [data-act=together]'); await tick(250); await page.click('#sh-who [data-sact=drop][data-id=ravi0phone1]'); await tick(250);
  ok((await sh(page)).mem.length === 1, 'one person is removed after the backup');
  await nav(page, 'settings'); await tick(150); await page.evaluate(t => { window.__nv.importText = t; }, exp.t); await page.click('[data-act=restore]'); await tick(300);
  await page.click('#sheet [data-sact=go]'); await tick(300);
  S = await sh(page);
  ok(S.mode === 'family' && S.id === before.id && S.mem.length === 2 && S.goals.length === 1 && S.pocket.length === 1 && S.sett.length === 1, 'a backup brings all of it back', S);
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=shsetup]'); await tick(250); await page.click('#st-mode [data-v=solo]'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'Back to just you. Nothing was deleted.' && (await sh(page)).mode === 'solo' && (await sh(page)).mem.length === 2, 'solo again keeps what was there', await toastOf(page));
  await nav(page, 'home'); await tick(150);
  ok(await page.$('#sh-home') === null && !/ours/.test(await txt(page, '#view')), 'Home and the rows go back to how they were');
  await page.evaluate(t => { window.__nv.importText = t; }, sealed(ASHA)); await nav(page, 'settings'); await tick(150); await page.click('[data-act=restore]'); await tick(300);
  ok(await toastOf(page) === 'This is an update from someone’s Uruppika. Turn on Couple or Family first, in Settings.' && (await core(page)).bills.length > 0, 'an update picked under Restore is not taken for a backup, and says what to do', await toastOf(page));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('K. a small screen, dark, and a new install');
  const pre = JSON.parse(SAMPLE);
  pre.core.x = Object.assign({}, pre.core.x, { me: 'Sanju', sh: { mode: 'couple', id: 'sanju0phone', word: WORD, cats: ['grocery'], split: 'equal', pct: 50, mem: [{ id: ASHA.id, n: 'Asha', at: ASHA.at, pct: 50, items: ASHA.items, sett: [], goals: ASHA.goals }], sett: [], goals: [{ id: 'g1', n: 'Goa trip', a: 20000, g: [{ a: 2000, d: '2026-12-01' }] }], pocket: [] } });
  s = await open(browser, { width: 320, theme: 'dark', data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
  await page.fill('#q-amt', '450'); await page.fill('#q-note', 'vegetables'); await page.click('#q-go'); await tick(250);
  await page.click('#sh-home [data-act=together]'); await tick(300);
  await page.clock.runFor(700); await page.waitForTimeout(600);
  ok(await overflow(page) <= 0 && await txt(page, '#sheet-title') === 'The two of you', 'the screen fits a narrow phone', await overflow(page));
  await page.screenshot({ path: path.join(SHOTS, '121-couple-dark-320.png') });
  await page.click('#sheet [data-sact=setup]'); await tick(250);
  ok(await overflow(page) <= 0, 'so does the setup');
  await page.clock.runFor(700); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, '121-setup-dark-320.png') });
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  console.log('L. the same in Malayalam');
  s = await open(browser, { data: JSON.stringify(pre) }); page = s.page; tick = s.tick;
  const latin = async sel => (await page.evaluate(q => { const out = []; document.querySelectorAll(q + ' *').forEach(e => { if (e.closest('[data-keep]')) return; e.childNodes.forEach(n => { if (n.nodeType === 3) { const t = n.nodeValue.replace(/\b(UPI|SMS|INR|AED|Uruppika|WhatsApp|Asha|Sanju|Ravi|Appu|Goa trip|thenmala)\b/g, ''); if (/[A-Za-z]{2}/.test(t)) out.push(n.nodeValue.trim()); } }); }); return out; }, sel));
  await page.fill('#q-amt', '450'); await page.fill('#q-note', 'vegetables'); await page.click('#q-go'); await tick(250);
  await nav(page, 'settings'); await tick(150); await page.click('[data-act=lang][data-l=ml]'); await tick(300);
  ok(/നിങ്ങൾക്കും Asha-നുമായി ഒരുക്കി\./.test(await txt(page, '#set-sh')), 'Settings says who it is set for', await txt(page, '#set-sh'));
  await nav(page, 'home'); await tick(200);
  ok(/നിങ്ങൾ രണ്ടുപേർ/.test(await txt(page, '#view')) && /ഈ മാസം ഒരുമിച്ച് ₹1,650 ചെലവാക്കി\s*നിങ്ങൾ Asha-ന് ₹675 കൊടുക്കാനുണ്ട്\.\s*അയയ്ക്കാൻ ചിലതുണ്ട്/.test(await txt(page, '#sh-home')), 'Home gives the month together', await txt(page, '#sh-home'));
  ok(/Vegetables.*നമ്മുടേത്/.test(await txt(page, '#view')), 'a row says ours', (await txt(page, '#view')).slice(-300));
  await page.click('#sh-home [data-act=together]'); await tick(300);
  body = await txt(page, '#sheet-body');
  ok(await txt(page, '#sheet-title') === 'നിങ്ങൾ രണ്ടുപേർ' && /ഒരുമിച്ച് ചെലവാക്കിയത്\s*₹1,650/.test(body) && /ഡിസംബർ മാസത്തേക്ക് നിങ്ങൾ Asha-ന് ₹375 കൊടുക്കാനുണ്ട്\./.test(body) && /ഒരുമിച്ചുള്ള ചെലവ് തുല്യമായി പങ്കിടുന്നു\.\s*കഴിഞ്ഞ മൂന്ന് മാസത്തേക്ക് നിങ്ങൾ Asha-ന് ₹675 കൊടുക്കാനുണ്ട്\./.test(body) && /ഞാൻ Asha-ന് കൊടുത്തു/.test(body), 'the screen for two', body.slice(0, 600));
  ok(/1 ചെലവ്, 2 ഡിസം, ബുധൻ വരെ/.test(await txt(page, '#sh-who')) && /₹20,000-ൽ ₹5,000\s*നിങ്ങളുടെ പങ്ക് ₹2,000, Asha ₹3,000/.test(await txt(page, '#sh-goals')) && /1 ഡിസം, ചൊവ്വ, Asha/.test(await txt(page, '#sh-list')) && /2 ഡിസം, ബുധൻ, നിങ്ങൾ/.test(await txt(page, '#sh-list')), 'its rows', [await txt(page, '#sh-who'), await txt(page, '#sh-goals'), await txt(page, '#sh-list')]);
  let left = await latin('#sheet');
  ok(!left.length, 'nothing on it is left in English', left);
  ok(await overflow(page) <= 0, 'and nothing runs off the side');
  await page.clock.runFor(700); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, '121-couple-ml.png') });
  await page.click('#sh-owe [data-sact=settle]'); await tick(250);
  left = await latin('#sheet');
  ok(await txt(page, '#sheet-title') === 'Asha-ന് കൊടുത്തത്' && /ഡിസംബർ മാസത്തേക്ക് നിങ്ങൾ ₹375 കൊടുക്കാനുണ്ട്\./.test(await txt(page, '#sheet-body')) && !left.length, 'paying up', [await txt(page, '#sheet-title'), left]);
  await page.click('#sheet [data-sact=save]'); await tick(300);
  ok((await toastOf(page)).replace(/പഴയപടി$/, '') === 'കുറിച്ചു. Asha കാണാൻ നിങ്ങളുടെ അപ്‌ഡേറ്റ് അയയ്ക്കൂ.', 'its message', await toastOf(page));
  await page.click('#sh-goals [data-sact=goal]'); await tick(250);
  left = await latin('#sheet');
  ok(/ഇതുവരെ നിങ്ങളുടെ പങ്ക് ₹2,000\./.test(await txt(page, '#sheet-body')) && /1 തവണ/.test(await txt(page, '#sg-parts')) && !left.length, 'a goal', left);
  await page.click('.sheet-head [data-close]'); await tick(150); await page.click('#sh-home [data-act=together]'); await tick(300);
  await page.click('#sheet [data-sact=setup]'); await tick(250);
  left = await latin('#sheet');
  ok(await txt(page, '#sheet-title') === 'ഒറ്റയ്ക്ക്, ദമ്പതികൾ, അല്ലെങ്കിൽ കുടുംബം' && !left.length, 'the setup', left);
  await page.click('#st-mode [data-v=family]'); await tick(100); await page.fill('#st-bud', '5000'); await page.click('#sheet [data-sact=save]'); await tick(300);
  ok(await toastOf(page) === 'കുടുംബത്തിനായി ഒരുക്കി.' && /₹5,000 ബജറ്റിൽ ₹3,350 ബാക്കി\./.test(await txt(page, '#sh-total')), 'the family and its budget', [await toastOf(page), await txt(page, '#sh-total')]);
  await page.click('#sheet [data-sact=addpocket]'); await tick(250); await page.fill('#pk-n', 'Appu'); await page.fill('#pk-a', '500'); await page.click('#sheet [data-sact=save]'); await tick(300);
  left = await latin('#sheet');
  ok(/Appu\s*ഡിസംബർ: ₹500-ൽ ₹0 കൊടുത്തു/.test(await txt(page, '#sh-pocket')) && !left.length, 'pocket money', [await txt(page, '#sh-pocket'), left]);
  await nav(page, 'log'); await tick(150); await page.click('[data-act=addpast]'); await tick(250);
  ok(/ആരുടെ ചെലവ്\s*എന്റേത്\s*നമ്മുടേത്\s*നമ്മുടേത് എന്നത് കുടുംബത്തിന് കിട്ടുന്ന അപ്‌ഡേറ്റിൽ ചേരും\./.test(await txt(page, '#e-shf')), 'the spend form asks whose spend it is', await txt(page, '#e-shf'));
  await nav(page, 'tools'); await tick(150);
  ok(/ഒരുമിച്ച്\s*കുടുംബം: ഒരുമിച്ചുള്ള ചെലവ്, ബജറ്റ്, പോക്കറ്റ് മണി/.test(await txt(page, '#tools-family')), 'and Tools names it', await txt(page, '#tools-track'));
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  s = await open(browser, { data: '' }); page = s.page; tick = s.tick;
  await page.click('#sheet [data-sact=save]'); await tick(250);
  S = await sh(page);
  ok(S && S.mode === 'solo' && /^[a-z0-9]{6,24}$/.test(S.id), 'a new install starts solo', S);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' check(s) FAILED' : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
