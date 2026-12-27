// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.40: special days, money to-dos, habits, a challenge each month with badges and milestones, mood and money, memories, two small games,
// a thought for the day, limits to watch on Home, how the month is going, the share saved, each category against last month, the planner,
// and what a couple or family update may carry beside the spends.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-18T14:30:00+05:30').getTime();

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data === undefined ? SAMPLE : opts.data, grant: true, leave: true }, opts.mock || {}));
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(PAGE);
  await page.waitForSelector('.hero-num');
  await page.clock.runFor(600);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const core = page => page.evaluate(() => JSON.parse(window.__st.files['core.json'] || '{}'));
const tool = async (s, act) => { if (await s.page.isVisible('#sheet')) { await s.page.click('.sheet-head [data-close]'); await s.tick(300); } await s.page.click('a[data-tab=plan]'); await s.tick(200); await s.page.click('#tools-life [data-act=' + act + ']'); await s.tick(300); };
const shut = async s => { if (await s.page.isVisible('#sheet')) { await s.page.click('.sheet-head [data-close]'); await s.tick(300); } };
// a year of made-up months, so the Month view has a month before to compare with
const yearData = () => { const d = JSON.parse(require('./year-data.js')(new Date('2026-12-10T14:30:00+05:30').getTime())); d.core.ver = '1.61'; return JSON.stringify(d); };

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser), p = s.page;

  console.log('The new part of Tools');
  await p.click('a[data-tab=plan]'); await s.tick(200);
  const rows = await p.$$eval('#tools-life button.row[data-act]', e => e.map(x => x.dataset.act));
  ok(JSON.stringify(rows) === JSON.stringify(['cpcalendar', 'challenges', 'planner', 'days', 'todo', 'habits', 'yearch', 'mood', 'memories', 'tod', 'toss', 'thoughtsw']), 'Daily planner lists the Financial calendar, Challenges and the ten tools (no family board when solo)', rows);
  ok((await txt(p, '#tl-jump')).indexOf('Daily planner') > -1, 'and it has a button among the groups');
  await p.fill('#tl-q', 'habit'); await s.tick(200);
  ok(await p.isVisible('#tools-life [data-act=habits]') && !(await p.isVisible('#tools-life [data-act=toss]')), 'Find a tool finds Money habits');
  await p.fill('#tl-q', ''); await s.tick(200);
  await p.click('#view [data-act=tags]'); await s.tick(300); await p.click('#sheet [data-sact=add]'); await s.tick(300);
  ok(await p.isVisible('#tg-n') && !(await p.$('#tg-sh')), 'with no couple or family set up, a trip has no tick to share it');
  await p.click('.sheet-head [data-close]'); await s.tick(300);

  console.log('Special days');
  await tool(s, 'days');
  ok(await txt(p, '#sheet-title') === 'Special days' && !(await p.$('#sd-list')), 'opens empty, with a line that says what it is for');
  await p.click('[data-sact=add]'); await s.tick(200);
  await p.click('[data-sact=save]'); ok(await txt(p, '#s-err') === 'Say whose day it is.', 'a name is asked for');
  await p.fill('#sd-n', 'Amma'); await p.fill('#sd-d', '1962-12-21'); await p.check('#sd-y'); await p.fill('#sd-g', '1500'); await p.click('[data-sact=save]'); await s.tick(300);
  let c = await core(p), d0 = c.x.more.days[0];
  ok(d0 && d0.n === 'Amma' && d0.d === '12-21' && d0.y === 1962 && d0.g === 1500 && d0.k === 'b', 'the day is saved with its date, year and gift budget', d0);
  ok((await txt(p, '#sd-list')).indexOf('In 3 days') > -1 && (await txt(p, '#sd-list')).indexOf('64') > -1, 'the list says In 3 days and the age it brings', await txt(p, '#sd-list'));
  await p.click('[data-sact=add]'); await s.tick(200); await p.click('[data-sact=kind][data-v=a]'); await p.fill('#sd-n', 'Our wedding day'); await p.fill('#sd-d', '2026-02-10'); await p.click('[data-sact=save]'); await s.tick(300);
  c = await core(p); ok(c.x.more.days.length === 2 && c.x.more.days[1].k === 'a' && c.x.more.days[1].y === 0, 'an anniversary without a year is kept without one');
  ok((await p.$$eval('#sd-list .row-title', e => e.map(x => x.textContent))).join('|') === 'Amma|Our wedding day', 'the nearest day comes first');
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300);
  ok(await p.isVisible('#day-near') && (await txt(p, '#day-near')).indexOf('Amma') > -1 && (await txt(p, '#day-near')).indexOf('₹1,500') > -1, 'Home says the day is near, with the gift budget', await txt(p, '#day-near').catch(() => ''));
  await p.click('[data-act=daygift]'); await s.tick(300);
  ok(await txt(p, '#sheet-title') === 'Note a gift' && await p.inputValue('#gf-w') === 'Amma', 'Note a gift opens the gift register with the name filled in');
  await shut(s); ok(!(await p.isVisible('#day-near')), 'and the card is put away for the day');

  console.log('Money to-dos');
  await tool(s, 'todo');
  await p.click('[data-sact=add]'); ok(await txt(p, '#s-err') === 'Say what there is to do.', 'an empty to-do is not added');
  await p.fill('#td-n', 'Pay the school fees'); await p.fill('#td-d', '2026-12-18'); await p.fill('#td-a', '4500'); await p.click('[data-sact=add]'); await s.tick(300);
  await p.fill('#td-n', 'Send the rent receipt'); await p.click('[data-sact=add]'); await s.tick(300);
  c = await core(p); ok(c.x.more.todo.length === 2 && c.x.more.todo[0].d === '2026-12-18' && c.x.more.todo[0].a === 4500 && c.x.more.todo[1].d === '', 'two to-dos are kept, one with a date and an amount');
  ok((await txt(p, '#td-open')).indexOf('Today') > -1 && (await txt(p, '#td-open')).indexOf('₹4,500') > -1, 'the dated one says Today and shows its amount');
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300);
  ok(await p.isVisible('#todo-due') && (await txt(p, '#todo-due')).indexOf('Pay the school fees') > -1, 'Home lists what is due today');
  await p.click('#todo-due [data-act=todo]'); await s.tick(300);
  await p.click('#td-open [data-sact=tick]'); await s.tick(300);
  c = await core(p); ok(c.x.more.todo.find(x => x.n === 'Pay the school fees').done > 0 && await p.isVisible('#td-done'), 'ticking it moves it to Done');
  await p.click('[data-sact=clear]'); await s.tick(300); c = await core(p); ok(c.x.more.todo.length === 1, 'Clear what is done removes it');
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300); ok(!(await p.isVisible('#todo-due')), 'and Home no longer lists it');

  console.log('Money habits');
  await tool(s, 'habits');
  await p.click('#hb-ideas [data-sact=idea]'); await s.tick(300);
  await p.fill('#hb-add', 'No sweets from the bakery'); await p.click('[data-sact=add]'); await s.tick(300);
  c = await core(p); ok(c.x.more.hab.length === 2 && c.x.more.hab[0].n === 'Carry lunch', 'a suggested habit and one of my own are added', c.x.more.hab.map(h => h.n));
  await p.fill('#hb-add', 'carry lunch'); await p.click('[data-sact=add]'); ok(await txt(p, '#s-err') === 'That one is already on the list.', 'the same habit is not added twice');
  await p.click('#hb-list [data-sact=tick]'); await s.tick(300);
  ok((await txt(p, '#hb-list li:first-child')).indexOf('1 day in a row') > -1, 'ticking today starts a streak of one', await txt(p, '#hb-list li:first-child'));
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300);
  ok(await p.isVisible('#todo-due') && (await txt(p, '#todo-due')).indexOf('Habits still to tick: 1') > -1, 'Home says one habit is still to tick', await txt(p, '#todo-due').catch(() => ''));
  await p.click('[data-act=todaylater]'); await s.tick(300); ok(!(await p.isVisible('#todo-due')), 'Not today puts that card away');
  await tool(s, 'habits'); await p.click('[data-sact=edit]'); await s.tick(200); await p.click('#hb-rm [data-sact=rm]'); await s.tick(300);
  c = await core(p); ok(c.x.more.hab.length === 1 && c.x.more.hab[0].n === 'No sweets from the bakery', 'a habit can be removed');

  console.log('A challenge each month');
  await tool(s, 'yearch');
  ok((await p.$$('#yc-list li')).length === 12, 'twelve months, twelve challenges');
  ok((await txt(p, '#yc-now')).indexOf('December: Six no-spend days') > -1, 'December’s challenge is six no-spend days', await txt(p, '#yc-now'));
  ok((await txt(p, '#yc-ms')).indexOf('First spend logged') > -1, 'the milestones start with the first spend logged');
  await shut(s);

  console.log('Mood, memories and the two games');
  await tool(s, 'mood');
  await p.click('[data-sact=save]'); ok(await txt(p, '#s-err') === 'Tap how today was.', 'a mood must be picked');
  await p.click('[data-sact=pick][data-v="4"]'); await p.fill('#md-n', 'Got the bonus'); await p.click('[data-sact=save]'); await s.tick(300);
  c = await core(p); ok(c.x.more.mood.length === 1 && c.x.more.mood[0].v === 4 && c.x.more.mood[0].d === '2026-12-18', 'today’s mood is saved once');
  ok((await txt(p, '#md-list')).indexOf('Good') > -1 && (await txt(p, '#md-list')).indexOf('Got the bonus') > -1, 'and listed with what was spent that day');
  await tool(s, 'memories');
  await p.click('[data-sact=add]'); await s.tick(200); await p.fill('#mm-n', 'First salary, dinner for everyone'); await p.fill('#mm-d', '2026-12-07'); await p.click('[data-sact=save]'); await s.tick(300);
  ok(await p.isVisible('[data-sact=cam]'), 'once saved, a photo can be added');
  await p.click('[data-sact=pick]'); await s.tick(400);
  c = await core(p); ok(c.x.more.mem.length === 1 && c.x.more.mem[0].p === 1 && await p.isVisible('#sheet-body img.docph'), 'the chosen photo is kept with the memory and shown');
  await tool(s, 'tod');
  await p.click('[data-sact=t]'); const q1 = await txt(p, '#tod-q'); ok(await txt(p, '#tod-k') === 'Truth' && q1.slice(-1) === '?', 'Truth asks a question', q1);
  await p.click('[data-sact=d]'); ok(await txt(p, '#tod-k') === 'Dare' && (await txt(p, '#tod-q')) !== q1, 'Dare gives a dare');
  await tool(s, 'toss');
  await p.click('[data-sact=go]'); await s.tick(400); ok(['Heads', 'Tails'].indexOf(await txt(p, '#ts-out')) > -1, 'with nothing typed, the toss is heads or tails', await txt(p, '#ts-out'));
  await p.fill('#ts-a', 'Biryani'); await p.fill('#ts-b', 'Dosa'); await p.click('[data-sact=go]'); await s.tick(400); ok(['Biryani', 'Dosa'].indexOf(await txt(p, '#ts-out')) > -1, 'with two choices typed, it picks one of them');
  await shut(s);

  console.log('A thought for the day');
  await p.click('a[data-tab=home]'); await s.tick(300);
  ok(await p.isVisible('#thought') && (await txt(p, '#thought')).length > 20, 'a thought shows at the foot of Home');
  await p.click('[data-act=thoughtoff]'); await s.tick(300); c = await core(p); ok(!(await p.isVisible('#thought')) && c.x.more.thought === 0, 'Hide these turns them off');
  await tool(s, 'thoughtsw'); c = await core(p); ok(c.x.more.thought === 1, 'and the row under Tools turns them on again');

  console.log('What the phone side is told');
  await p.evaluate(() => window.TP.onResume()); await s.tick(400);
  let st = await p.evaluate(() => window.__st.status.split('\n'));
  ok(st.indexOf('nbrief=0') > -1, 'the morning brief is off until it is asked for');
  ok(st.some(l => l === 'evt=2026-12-21|b|Amma|1500') && st.some(l => l === 'evt=2027-02-10|a|Our wedding day|0'), 'special days within sixty days are passed on, with the gift budget', st.filter(l => l.indexOf('evt=') === 0));
  ok(['ncap=1', 'nday=1', 'ntodo=1', 'nhab=1'].every(x => st.indexOf(x) > -1), 'the notes for limits, special days, to-dos and habits are on until switched off', st.filter(l => /^n(cap|day|todo|hab)=/.test(l)));
  await p.click('[data-nav=settings]'); await s.tick(300); await p.click('[data-act=setsec][data-sec=notif]'); await s.tick(300);
  await p.check('[data-more=brief]'); await s.tick(300);
  st = await p.evaluate(() => window.__st.status.split('\n')); c = await core(p);
  ok(st.indexOf('nbrief=1') > -1 && c.x.more.brief === 1, 'the switch in Notifications turns the morning brief on');
  for (const [k, n] of [['capN', 'ncap'], ['dayN', 'nday'], ['todoN', 'ntodo'], ['habN', 'nhab']]) { await p.uncheck('[data-more=' + k + ']'); await s.tick(200); }
  st = await p.evaluate(() => window.__st.status.split('\n')); c = await core(p);
  ok(['ncap=0', 'nday=0', 'ntodo=0', 'nhab=0'].every(x => st.indexOf(x) > -1) && c.x.more.capN === 0 && c.x.more.habN === 0, 'and each of the four notes has its own switch', st.filter(l => /^n(cap|day|todo|hab)=/.test(l)));
  ok(!s.errs.length, 'no errors on the page', s.errs);
  await s.ctx.close();

  console.log('Limits to watch, how the month is going, and against last month');
  s = await open(browser, { data: (() => { const d = JSON.parse(yearData()); d.core.caps = { food: 1000, travel: 5000 }; d.core.x = Object.assign({}, d.core.x, { more: { hab: [{ id: 'h1', n: 'Carry lunch', on: { '2026-12-10': 1, '2026-12-09': 1, '2026-12-08': 1, '2026-12-06': 1 } }] } }); return JSON.stringify(d); })(), now: new Date('2026-12-10T14:30:00+05:30').getTime() }); p = s.page;
  ok(await p.isVisible('#cap-hot'), 'Home shows a card when a monthly limit is nearly used or used up', await p.$$eval('.callout strong', e => e.map(x => x.textContent)));
  const hot = await txt(p, '#cap-hot'); ok(/Food/.test(hot) && /%/.test(hot), 'it names the category and how much is used', hot);
  st = await p.evaluate(() => window.__st.status.split('\n')); ok(st.some(l => /^caps=Food\|\d+/.test(l)), 'and the phone side is told', st.filter(l => l.indexOf('caps=') === 0));
  await p.click('[data-act=caphotok]'); await s.tick(300); ok(!(await p.isVisible('#cap-hot')), 'OK puts it away');
  ok(st.indexOf('limm=2026-12') > -1 && st.some(l => /^lim=food\|Food\|1000\|\d+(\.\d+)?$/.test(l)) && st.some(l => /^lim=travel\|Travel\|5000\|/.test(l)), 'the phone side is given each limit and what is spent under it, to say when one is nearly used', st.filter(l => /^lim/.test(l)));
  const cmap = await p.evaluate(() => window.__st.files['capmap.txt'] || '');
  ok(/^def=food\|.*swiggy/m.test(cmap) && /^stop=.*\bthe\b/m.test(cmap), 'and how to tell a payee’s category, as the app does', cmap.slice(0, 120));
  ok(await p.isVisible('#home-health') && /This month\s*(On track|Needs a watch|Over)/.test(await txt(p, '#home-health')), 'Home says how the month is going, under today’s figure', await txt(p, '#home-health').catch(() => ''));
  await p.click('#home-health'); await s.tick(300);
  ok(await p.$$eval('.tabs a[aria-current]', e => e.map(x => x.dataset.tab).join()) === 'spends' && await p.isVisible('#mo-health'), 'a tap on it opens the Month view');
  await p.click('a[data-tab=spends]'); await s.tick(200); await p.click('[data-act=seg][data-seg=month]'); await s.tick(300);
  ok(await p.isVisible('#mo-health') && /Over|Needs a watch|On track/.test(await txt(p, '#mo-health')), 'the Month view says how the month is going', await txt(p, '#mo-health'));
  ok((await p.$$('#cat-bars .dl')).length > 0 && await p.isVisible('#dl-note'), 'each category carries a figure against last month, with a line that explains it', await p.$$eval('#cat-bars .dl', e => e.map(x => x.textContent)));
  ok(await p.isVisible('#mo-rate') && /Saved \d+% of what came in\./.test(await txt(p, '#mo-rate')), 'the share saved is stated', await txt(p, '#mo-rate').catch(() => ''));
  await p.click('[data-act=seg][data-seg=year]'); await s.tick(300);
  ok(await p.isVisible('#yr-rate') && /Saved \d+% of what came in\./.test(await txt(p, '#yr-rate')), 'and for the year', await txt(p, '#yr-rate').catch(() => ''));
  await tool(s, 'yearch');
  const won = await p.$$eval('#yc-list li.yc-won', e => e.length), missed = await p.$$eval('#yc-list li.yc-missed', e => e.length);
  ok(won + missed === 11 && (await p.$$('#yc-list li.yc-on')).length === 1, 'with a year of data, eleven months are judged and December is still open', { won, missed });
  await tool(s, 'habits');
  ok((await txt(p, '#hb-list li:first-child')).indexOf('3 days in a row') > -1, 'three days running read as three, and a gap ends the run', await txt(p, '#hb-list li:first-child'));
  await tool(s, 'planner');
  ok(await txt(p, '#sheet-title') === 'Planner' && (await p.$$('.pl-day li')).length > 0, 'the planner lists what has a date', (await txt(p, '#sheet-body')).slice(0, 120));
  ok(await txt(p, '#pl-mon') === 'December 2026' && (await p.$$('#pl-cal button')).length > 0 && await p.isDisabled('#sheet [data-sact=prev]'), 'it opens on this month as a calendar, with the days that have something as buttons');
  const pday = await p.getAttribute('#pl-cal button >> nth=0', 'data-d');
  await p.click('#pl-cal button >> nth=0'); await s.tick(200);
  ok((await p.$$('.pl-day')).length === 1 && await p.getAttribute('#pl-cal button[data-d="' + pday + '"]', 'aria-pressed') === 'true' && await p.isVisible('#sheet [data-sact=all]'), 'a tap on a day shows only that day', await p.$$eval('#sheet h2', e => e.map(x => x.textContent)));
  await p.click('#sheet [data-sact=all]'); await s.tick(200);
  ok((await p.$$('.pl-day')).length > 1 || !(await p.isVisible('#sheet [data-sact=all]')), 'and Show the whole month brings back the rest');
  await p.click('#sheet [data-sact=next]'); await s.tick(200); await p.click('#sheet [data-sact=next]'); await s.tick(200);
  ok(await txt(p, '#pl-mon') === 'February 2027' && await p.isDisabled('#sheet [data-sact=next]'), 'it goes two months ahead, and no further');
  ok(!s.errs.length, 'no errors on the page', s.errs);
  await s.ctx.close();

  console.log('The widget’s quick spends, tapped while the app was shut');
  const tq = new Date('2026-12-18T09:15:00+05:30').getTime(), dec = pg => pg.evaluate(() => JSON.parse(window.__st.files['m-2026-12.json']).items.filter(i => i.d === '2026-12-18'));
  s = await open(browser, { mock: { quick: [tq + '|10|travel|cash||Bus Ticket', (tq + 60000) + '|140|food|card|c09|Canteen lunch', (tq + 120000) + '|30|food|card|gone|Juice', 'not a line', (tq + 180000) + '|0|food|cash||Nothing', ''].join('\n') } }); p = s.page;
  let q = await dec(p);
  ok(q.length === 3 && q.some(i => i.n === 'Bus Ticket' && i.a === 10 && i.c === 'travel' && i.m === 'cash' && i.t === tq), 'three taps on the widget are logged when the app opens, at the time each was tapped', q);
  ok(q.some(i => i.n === 'Canteen lunch' && i.m === 'card' && i.k === 'c09') && q.some(i => i.n === 'Juice' && i.m === 'upi' && !i.k), 'a card spend keeps its card, and one whose card is gone counts as UPI', q.map(i => [i.n, i.m, i.k]));
  ok(/Logged from the widget: ₹180/.test(await txt(p, '#toast')), 'a toast says what was logged', await txt(p, '#toast'));
  ok(await p.evaluate(() => window.__st.quick) === '', 'and the phone’s list of taps is emptied');
  await p.evaluate(() => window.TP.onResume()); await s.tick(400);
  ok((await dec(p)).length === 3, 'coming back to the app does not log them a second time');
  st = await p.evaluate(() => window.__st.status.split('\n'));
  ok(st.some(l => /^quick=Bus Ticket\|10\|travel\|cash\|;Canteen lunch\|140\|food\|card\|c09$/.test(l)), 'the widget is given the two spends logged most often', st.filter(l => l.indexOf('quick=') === 0));
  ok(!s.errs.length, 'no errors on the page', s.errs);
  await s.ctx.close();

  console.log('The two new shortcuts on the app’s icon');
  s = await open(browser, { mock: { action: 'bills' } }); p = s.page;
  const tabNow = () => p.$$eval('.tabs a[aria-current]', e => e.map(x => x.dataset.tab).join());
  ok(await tabNow() === 'bills' && await p.evaluate(() => window.__st.action) === '', 'Bills opens the bills', await tabNow());
  await s.ctx.close();
  s = await open(browser, { mock: { action: 'scan' } }); p = s.page;
  ok(await p.isVisible('#sheet') && await txt(p, '#sheet-title') === 'Scan to pay' && await p.$$eval('.tabs a[aria-current]', e => e.map(x => x.dataset.tab).join()) === 'home', 'Scan to pay opens the scanner over Home');
  ok(!s.errs.length, 'no errors on the page', s.errs);
  await s.ctx.close();

  console.log('The family board, and what an update carries beside the spends');
  const WORD = 'kappa', sealed = o => 'Uruppika update: URUPPIKA-LOCKED-1:' + Buffer.from(WORD + '\n' + JSON.stringify(o), 'utf8').toString('base64');
  const unsealed = t => { const raw = Buffer.from(t.replace('Uruppika update: URUPPIKA-LOCKED-1:', ''), 'base64').toString('utf8'); return JSON.parse(raw.slice(raw.indexOf('\n') + 1)); };
  const fd = JSON.parse(SAMPLE); fd.core.checkins = { '2026-12-15': 1, '2026-12-16': 1, '2026-12-17': 1, '2026-12-18': 1 };
  fd.core.x = Object.assign({}, fd.core.x, { me: 'Sanju', sh: { mode: 'couple', id: 'sanju0phone', word: WORD, cats: [], split: 'equal', pct: 50, mem: [], sett: [], goals: [], pocket: [] },
    more: { todo: [{ id: 't1', n: 'Pay school fees', d: '2026-12-22', a: 4500, sh: 1 }, { id: 't2', n: 'Secret gift', d: '2026-12-24', a: 900 }], days: [{ id: 'd1', n: 'Amma', d: '12-21', y: 1962, k: 'b', sh: 1 }, { id: 'd2', n: 'Kuttan', d: '01-05', k: 'b' }], fam: { ravi0phone1: { n: 'Ravi', at: NOW - 40 * 864e5, note: 'From before' } } },
    tags: [{ id: 'tg1', n: 'Munnar', f: '2026-12-26', t: '2026-12-28', on: 1, sh: 1 }, { id: 'tg2', n: 'Office party', f: '2026-12-24', t: '', on: 0 }] });
  s = await open(browser, { data: JSON.stringify(fd) }); p = s.page;
  await p.click('a[data-tab=plan]'); await s.tick(200);
  ok(!!(await p.$('#tools-life [data-act=board]')), 'with a couple or family set up, Tools has the family board');
  await tool(s, 'board');
  ok(await txt(p, '#sheet-title') === 'Family board' && !(await p.$('#fb-streak')), 'the board opens, with no streak before anyone sends their days');
  await p.fill('#fb-note', 'Paid the school fees today'); await p.check('#sheet [data-more=shLog]'); await p.click('#sheet [data-sact=save]'); await s.tick(300);
  c = await core(p); ok(c.x.more.note === 'Paid the school fees today' && c.x.more.shLog === 1 && /Saved\. It goes with your next update\./.test(await txt(p, '#toast')), 'the note and the switch for the days logged are kept', c.x.more);
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300);
  await p.click('#sh-home [data-act=together]'); await s.tick(300); await p.click('#sheet [data-sact=send]'); await s.tick(300);
  const mine = unsealed((await p.evaluate(() => window.__nv.shared)).text).more || {};
  ok(mine.note === 'Paid the school fees today', 'my update carries the note', mine);
  ok(JSON.stringify(mine.todo) === JSON.stringify([{ n: 'Pay school fees', d: '2026-12-22', a: 4500 }]) && JSON.stringify(mine.days) === JSON.stringify([{ n: 'Amma', d: '12-21', k: 'b' }]), 'and only the to-dos and days ticked to be shared, without the year of birth', { todo: mine.todo, days: mine.days });
  ok(Array.isArray(mine.log) && mine.log.indexOf('2026-12-18') > -1 && mine.log.every(v => /^\d{4}-\d{2}-\d{2}$/.test(v)), 'and the days I logged, as dates only', mine.log);
  ok(JSON.stringify(mine.trips) === JSON.stringify([{ n: 'Munnar', f: '2026-12-26', t: '2026-12-28' }]), 'and the trips I chose to share, as dates only', mine.trips);
  const her = { app: 'uruppika-shared', v: 1, id: 'asha0phone1', who: 'Asha', at: new Date('2026-12-18T09:00:00+05:30').getTime(), from: '2026-11', cu: 'INR', pct: 50, items: [], sett: [], goals: [], list: [],
    more: { note: 'Bought the rice', todo: [{ n: 'Renew bike insurance', d: '2026-12-28', a: 2100 }], days: [{ n: 'Achan', d: '12-30', k: 'b' }], trips: [{ n: 'Goa', f: '2026-12-29', t: '2026-12-31' }], log: ['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-14'] } };
  await p.evaluate(t => { window.__nv.importText = t; }, sealed(her)); await p.click('#sheet [data-sact=open]'); await s.tick(300);
  c = await core(p); ok(c.x.more.fam.asha0phone1 && c.x.more.fam.asha0phone1.note === 'Bought the rice' && c.x.more.fam.asha0phone1.log.length === 4, 'her update brings her note, to-dos, days and the days she logged', c.x.more.fam);
  ok(!c.x.more.fam.ravi0phone1, 'and what came from someone no longer in the family is let go', Object.keys(c.x.more.fam));
  await tool(s, 'board');
  ok(/^3 days in a row that everyone logged, up to Fri 18 Dec\.$/.test(await txt(p, '#fb-streak')), 'the board counts the days both of us logged, up to her update', await txt(p, '#fb-streak').catch(() => ''));
  ok(/Bought the rice\s*Asha, Fri 18 Dec/.test(await txt(p, '#fb-notes')), 'and shows her note with her name and its day', await txt(p, '#fb-notes').catch(() => ''));
  await tool(s, 'planner');
  const plan = await txt(p, '#sheet-body');
  ok(/Renew bike insurance\s*To do, Asha/.test(plan) && /Achan\s*Birthday, Asha/.test(plan) && /Goa\s*Trip or event, Asha/.test(plan) && /Pay school fees/.test(plan) && /Munnar\s*Trip or event/.test(plan), 'the planner lists her to-do, day and trip beside mine, each with her name', plan.slice(0, 500));
  await tool(s, 'todo');
  ok(/From the list of Asha\s*Renew bike insurance/.test(await txt(p, '#sheet-body')), 'Money to-dos lists hers under mine', await txt(p, '#sheet-body'));
  await shut(s); await p.click('a[data-tab=home]'); await s.tick(300); await p.click('#sh-home [data-act=together]'); await s.tick(300);
  await p.evaluate(t => { window.__nv.importText = t; }, sealed(Object.assign({}, her, { at: her.at + 3600e3, more: undefined }))); await p.click('#sheet [data-sact=open]'); await s.tick(300);
  c = await core(p); ok(c.x.more.fam.asha0phone1.note === '' && !c.x.more.fam.asha0phone1.todo.length, 'an update from an older app, with none of this, clears what she sent before', c.x.more.fam.asha0phone1);
  await tool(s, 'board');
  ok(!(await p.$('#fb-streak')) && !(await p.$('#fb-notes')), 'and the board has nothing of hers left');
  await shut(s); await p.click('a[data-tab=plan]'); await s.tick(200); await p.click('#view [data-act=tags]'); await s.tick(300); await p.click('#tg-list [data-sact=open][data-id=tg1]'); await s.tick(300);
  ok(await p.isChecked('#tg-sh'), 'a trip shows whether its dates are shared');
  await p.uncheck('#tg-sh'); await p.click('#sheet [data-sact=save]'); await s.tick(300); c = await core(p);
  ok(c.x.tags.find(g => g.id === 'tg1').sh === 0 && c.x.tags.find(g => g.id === 'tg1').n === 'Munnar', 'and the tick can be taken off', c.x.tags);
  ok(!s.errs.length, 'no errors on the page', s.errs);
  await s.ctx.close();

  console.log('The Play build, and Malayalam');
  s = await open(browser, { mock: { store: 'play' } }); p = s.page;
  await p.click('a[data-tab=plan]'); await s.tick(200);
  ok(!(await p.$('#tools-life [data-act=mood]')) && !!(await p.$('#tools-life [data-act=habits]')), 'the Play build leaves out Mood and money and keeps the rest');
  await s.ctx.close();
  s = await open(browser, { data: (() => { const d = JSON.parse(SAMPLE); d.core.lang = 'ml'; return JSON.stringify(d); })() }); p = s.page;
  await p.click('a[data-tab=plan]'); await s.tick(400);
  ok(await p.isVisible('#tools-life') && !s.errs.length, 'the new tools draw with the app in Malayalam', s.errs);
  await s.ctx.close();

  await browser.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
