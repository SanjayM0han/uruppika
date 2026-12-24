// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.40 in Malayalam, Hindi and Tamil: every new screen is opened with something on it, and any English left on it is listed.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'sample-data.json'), 'utf8');
const MOCK = require('./mock.js');
const NOW = new Date('2026-12-18T14:30:00+05:30').getTime();
let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const data = (lang, f) => { const d = JSON.parse(SAMPLE); d.core.lang = lang; d.core.ver = '1.49'; d.core.caps = { food: 100, _rest: 60000 };
  d.core.x = Object.assign({}, d.core.x, { me: 'Sanju', sh: { mode: 'couple', id: 'sanju0phone', word: 'kappa', cats: ['grocery'], split: 'equal', pct: 50, mem: [{ id: 'asha0phone1', n: 'Asha', at: NOW - 3600e3, pct: 50, items: [], sett: [], goals: [] }], sett: [], goals: [], pocket: [] },
    more: { days: [{ id: 'd1', n: 'Amma', d: '12-21', y: 1962, k: 'b', g: 1500, sh: 1 }, { id: 'd2', n: 'Ravi', d: '02-10', y: 0, k: 'a', g: 0 }, { id: 'd3', n: 'Onam', d: '08-26', y: 0, k: 'o', g: 0 }],
      todo: [{ id: 't1', n: 'Renew RD', d: '2026-12-18', a: 2000, sh: 1 }, { id: 't2', n: 'Send Form 12BB', d: '2026-12-10' }, { id: 't3', n: 'Ask HR', d: '' }, { id: 't4', n: 'Old', d: '', done: NOW - 86400e3 }],
      hab: [{ id: 'h1', n: 'Carry lunch', on: { '2026-12-16': 1, '2026-12-17': 1, '2026-12-18': 1 } }, { id: 'h2', n: 'Tea at home', on: { '2026-12-17': 1 } }, { id: 'h3', n: 'Gym', on: {} }],
      mood: [5, 4, 5, 4, 2, 1, 2, 3].map((v, i) => ({ d: '2026-12-' + (10 + i), v, n: i === 0 ? 'Bonus' : '' })),
      mem: [{ id: 'm1', d: '2026-12-05', n: 'Munnar', p: 1 }, { id: 'm2', d: '2026-11-02', n: 'Bonus', p: 0 }], brief: 1, thought: 1, shLog: 1, note: 'Milk',
      fam: { asha0phone1: { n: 'Asha', at: NOW - 3600e3, note: 'Rent', todo: [{ n: 'LIC', d: '2026-12-22', a: 3200 }], days: [{ n: 'Appa', d: '12-28', k: 'b' }], log: ['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-15'] } } } });
  d.core.x.tags = [{ id: 'tg1', n: 'Munnar', f: '2026-12-26', t: '2026-12-28', on: 1, sh: 1 }];
  d.core.checkins = Object.assign({}, d.core.checkins, { '2026-12-15': 1, '2026-12-16': 1, '2026-12-17': 1, '2026-12-18': 1 });
  if (f) f(d); return JSON.stringify(d); };
// the names typed into the data above are the user's own words, and stay as typed
const OWN = /Uruppika|UPI|SMS|EMI|SIP|Android|Scooter|Slate Credit|Amma|Ravi|Onam|Renew RD|Send Form 12BB|Ask HR|Gym|Bonus|Munnar|Milk|Asha|Rent|LIC|Appa|Sanju|Old\b/g;
const left = (page, sel) => page.evaluate(a => { const out = [];
  const one = t => { const r = (t.replace(new RegExp(a[1], 'g'), ' ').match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => w.length > 2); if (r.length) out.push(t.replace(/\s+/g, ' ').trim().slice(0, 70)); };
  document.querySelectorAll(a[0] + ', ' + a[0] + ' *').forEach(e => {
    if (e.closest('[data-keep]') || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(e.nodeName) || e.closest('svg') || !e.getClientRects().length) return;
    e.childNodes.forEach(n => { if (n.nodeType === 3) one(n.nodeValue); });
    ['placeholder', 'aria-label'].forEach(k => { const v = e.getAttribute && e.getAttribute(k); if (v) one(v); }); });
  // a date in English anywhere, also inside what is kept as typed
  document.querySelectorAll(a[0]).forEach(e => { (e.innerText.match(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}\b|\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g) || []).forEach(m => out.push('date: ' + m)); });
  return out; }, [sel, OWN.source]);
async function open(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true }, opts.mock || {}));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE); await page.waitForSelector('.hero-num'); await page.clock.runFor(900);
  return { ctx, page, errs, tick: ms => page.clock.runFor(ms) };
}
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
(async () => {
  const browser = await chromium.launch(); const only = process.argv[2];
  for (const l of ['ml', 'hi', 'ta'].filter(x => !only || x === only)) {
    console.log(l);
    let s = await open(browser, { data: data(l) }), p = s.page; const bad = {};
    const see = async (name, sel) => { const r = await left(p, sel || '#sheet'); if (r.length) bad[name] = r; const w = await wide(p); if (w > 0) bad[name + ' (too wide by ' + w + ')'] = []; };
    const shut = async () => { if (await p.isVisible('#sheet')) { await p.click('.sheet-head [data-close]'); await s.tick(300); if (await p.isVisible('#sheet [data-leave=drop]')) { await p.click('#sheet [data-leave=drop]'); await s.tick(300); } } };
    const tool = async act => { await shut(); await p.click('a[data-tab=plan]'); await s.tick(200); await p.click('#tools-life [data-act=' + act + ']'); await s.tick(300); };
    await see('Home cards', '#cap-hot, #day-near, #todo-due, #thought');
    ok(await p.isVisible('#cap-hot') && await p.isVisible('#day-near') && await p.isVisible('#todo-due') && await p.isVisible('#thought'), l + ': Home shows the limit, the day, today’s list and the thought');
    await p.click('a[data-tab=plan]'); await s.tick(300); await see('Tools rows', '#tools-life'); await see('Tools chips', '#tl-jump');
    await tool('planner'); await see('planner');
    await tool('days'); await see('days'); await p.click('#sd-list [data-sact=open]'); await s.tick(300); await see('a day'); await p.fill('#sd-n', ''); await p.click('[data-sact=save]'); await s.tick(100); await see('a day, no name');
    await tool('todo'); await see('to-dos'); await p.click('[data-sact=add]').catch(() => {}); await s.tick(200); await see('to-dos, nothing typed');
    await tool('habits'); await see('habits');
    await tool('yearch'); await see('challenge');
    await tool('mood'); await see('mood'); await p.click('[data-sact=save]').catch(() => {}); await s.tick(100); await see('mood, nothing tapped');
    await tool('memories'); await see('memories'); await p.click('#mm-list [data-sact=open]'); await s.tick(300); await see('a memory');
    await tool('memories'); await p.click('[data-sact=add]'); await s.tick(300); await see('a new memory'); await p.click('[data-sact=save]'); await s.tick(100); await see('a new memory, nothing typed');
    await tool('board'); await see('family board');
    await tool('tod'); await see('truth or dare'); const tq = [];
    for (let i = 0; i < 14; i++) { await p.click('#sheet [data-sact=' + (i % 2 ? 'd' : 't') + ']'); await s.tick(50); tq.push(await p.textContent('#tod-k') + ' ' + await p.textContent('#tod-q')); }
    ok(tq.every(t => !/[A-Za-z]{3}/.test(t)), l + ': the questions and dares are in the language', tq.filter(t => /[A-Za-z]{3}/.test(t)));
    await tool('toss'); await see('toss'); await p.click('#sheet [data-sact=go]'); await s.tick(400); ok(!/[A-Za-z]{3}/.test(await p.textContent('#ts-out')) && (await p.textContent('#ts-out')).length > 0, l + ': heads or tails is in the language', await p.textContent('#ts-out'));
    await tool('thoughtsw'); await s.tick(200); await see('thoughts off', '#toast'); await p.click('#tools-life [data-act=thoughtsw]'); await s.tick(200); await see('thoughts on', '#toast');
    await tool('planner'); await p.click('#sheet [data-sact=next]'); await s.tick(300); await see('planner, next month'); await p.click('#sheet [data-sact=prev]'); await s.tick(300);
    await p.click('#pl-cal button >> nth=0'); await s.tick(300); await see('planner, one day');
    ok((await p.$$eval('#pl-cal .cal-h', e => e.map(x => x.textContent).join(''))).search(/[A-Z]/) < 0, l + ': the days of the week over the calendar are in the language');
    await shut(); await p.click('a[data-tab=plan]'); await s.tick(200); await p.click('#view [data-act=tags]'); await s.tick(300); await p.click('#tg-list [data-sact=open]'); await s.tick(300); await see('a trip, with its dates shared');
    ok(await p.isChecked('#tg-sh'), l + ': a trip can share its dates');
    await shut(); await p.click('a[data-tab=home]'); await s.tick(300); await see('the month on Home', '#home-health');
    await p.click('a[data-tab=spends]'); await s.tick(200); await p.click('[data-act=seg][data-seg=month]'); await s.tick(300); await see('Month', '#view');
    ok(await p.isVisible('#mo-health'), l + ': the Month view says how the month is going');
    await p.click('[data-act=seg][data-seg=year]'); await s.tick(300); await see('Year', '#yr-rate');
    await p.click('a[data-tab=home]'); await s.tick(300); await p.click('[data-nav=settings]'); await s.tick(300); await p.click('[data-act=setsec][data-sec=notif]'); await s.tick(300);
    ok(await p.isVisible('[data-more=brief]'), l + ': Notifications has the morning brief'); await see('Notifications', '#view');
    console.log(Object.keys(bad).length ? '  LEFT ' + JSON.stringify(bad, null, 1) : '  nothing left in English on ' + l);
    ok(!Object.keys(bad).length, l + ': the new screens are in the language of the screens, and none is wider than the phone');
    ok(!s.errs.length, l + ': no page errors', s.errs);
    await s.ctx.close();
    // what is new, the note on Home, and the switch under Notifications
    s = await open(browser, { data: data(l, d => { d.core.ver = '1.39'; }) }); p = s.page;
    const note = await left(p, '.callout'); await p.click('[data-act=whatsnew]'); await s.tick(300); const wn = await left(p, '#sheet');
    ok(!note.length && !wn.length && (await p.$$('#wn-list li')).length + (await p.$$('#wn-40 li')).length >= 7, l + ': the note on Home and What’s new are in the language', note.concat(wn));
    await s.ctx.close();
  }
  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed'); process.exit(failed ? 1 : 0);
})();
