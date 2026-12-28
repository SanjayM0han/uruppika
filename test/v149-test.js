// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.49: a simpler Home, Tools in categories, and a new icon. The page is tested as it opens, with nothing unfolded for it.
//  - Home: the day's card and its bar, three buttons, the box to log a spend behind the first, the row of notices,
//    the last seven days, the day's last three spends, and the folded lists
//  - Tools: a search box, the shortcuts, eight groups, a star on every tool, and the phone's Back
//  - the buttons on Spends, Bills and Money
//  - the best card as an amount is typed
//  - What's new, the other languages, narrow screens, and the icon's files
//  - the card through the day: the sun that shows what is left, the five skies, the bar's colour, and words that stay clear
//    of the picture; and the streak, in the last seven days
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'assets', 'index.html');
const MOCK = require('./mock.js');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } };
const NOW = new Date('2026-12-10T14:30:00+05:30').getTime();   // a Thursday, the day the made-up data ends on

async function open(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.w || 360, height: 760 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN', hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message + ' | ' + String(e.stack || '').split('\n').slice(0, 3).join(' ')));
  if (opts.native !== false) {
    await page.addInitScript(MOCK, Object.assign({ inbox: { normal: [], debug: [], bank: [] }, data: opts.data, grant: true, leave: true, folded: true, theme: opts.theme || 'light' }, opts.mock || {}));
    await page.addInitScript(() => { const st = window.__st; if (!st || st.__set) return; st.__set = 1; st.sms = true; st.nl = true; st.notif = true; window.__persist(); });
  }
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(PAGE);
  await page.waitForTimeout(250);
  const tick = ms => page.clock.runFor(ms);
  await tick(900);
  return { ctx, page, errs, tick };
}
const txt = async (page, sel) => (await page.textContent(sel) || '').replace(/\s+/g, ' ').trim();
const shown = (page, sel) => page.$eval(sel, e => e.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true })).catch(() => false);
const toast = page => page.$eval('#toast', e => e.hidden ? '' : e.textContent.replace(/\s+/g, ' ').trim());
const sheetTitle = page => page.$eval('#sheet', e => e.hidden ? '' : document.querySelector('#sheet-title').textContent.trim());
const files = page => page.evaluate(() => Object.assign({}, window.__st.files));
const coreOf = async page => JSON.parse((await files(page))['core.json']);
const items = async (page, k) => { const f = (await files(page))['m-' + k + '.json']; return f ? JSON.parse(f).items : []; };
const callouts = page => page.$$eval('.callout strong', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const go = async (s, t) => { await s.page.evaluate(t => { location.hash = t; }, t); await s.tick(400); };
const shut = async s => { if (await s.page.$eval('#sheet', e => !e.hidden)) { await s.page.evaluate(() => document.querySelector('#sheet .sheet-head .x').click()); await s.tick(300); if (await s.page.$eval('#leave', e => !e.hidden)) { await s.page.click('#leave [data-leave=drop]'); await s.tick(300); } } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const latin = t => (t.replace(/Uruppika|UPI|SMS|EMI|SIP|Android|PF|NPS|KSEB|ATM|\b[A-Z]{3}\b/g, ' ').match(/[A-Za-z]{3,}/g) || []);
// the words on screen in a part of the page, leaving out what the user typed and what is hidden
const words = (page, sel) => page.evaluate(sel => { const root = document.querySelector(sel); if (!root) return ''; const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const p = n.parentElement; if (p.closest('[hidden], [data-keep], option, textarea, svg, script, style, .today-list .row-title, #q-again, .made, #upcoming .row-title, #my-accounts .row-title, #noticed, #view > .list .row-title') || !p.checkVisibility()) continue; out.push(n.nodeValue); }
  return out.join(' ') + ' ' + [...root.querySelectorAll('[aria-label]')].filter(e => e.getClientRects().length && !e.closest('[hidden]')).map(e => e.getAttribute('aria-label')).join(' '); }, sel);
// words broken in the middle: one word of a text standing on two lines
const brokenWords = (page, sel) => page.evaluate(sel => { const out = [];
  document.querySelectorAll(sel).forEach(e => { if (!e.getClientRects().length || e.closest('svg')) return;
    e.childNodes.forEach(n => { if (n.nodeType !== 3) return; const re = /[^\s,]+/g; let m;
      while ((m = re.exec(n.nodeValue))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set(Array.from(r.getClientRects()).filter(x => x.width > 0.5).map(x => Math.round(x.top))).size > 1) out.push(m[0]); } }); });
  return out; }, sel);
const bar = page => page.evaluate(() => { const f = document.querySelector('#note-face'), bg = document.querySelector('.note-bg');
  return { cut: f.dataset.cut, left: Math.round(100 * f.getBoundingClientRect().width / bg.getBoundingClientRect().width), masked: getComputedStyle(bg).visibility === 'hidden', cls: document.querySelector('.daily').className.replace('daily', '').trim() }; });
// the made-up person of the sweep, with bank SMS and app alerts on and this version seen
const DATA = f => { const d = JSON.parse(require('./sweep-data.js')(NOW)); d.core.ver = '1.63'; d.core.auto = { on: 1, asked: 1 }; d.core.nf = { on: 1, asked: 1, chat: 1 }; d.core.smsTs = NOW - 7200000;
  d.core.x = Object.assign({}, d.core.x, { bkAsk: NOW, s27: 1, hold: 1 }); if (f) f(d); return JSON.stringify(d); };
const GROUPS = 'Daily spending|Budget & goals|Banks & cards|Reports|Travel & family|Calculators|Daily planner|Records & app';

(async () => {
  const browser = await chromium.launch();
  let s, page, tick;

  console.log('A. Home as it opens');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  ok(await shown(page, '#brand-symbol') && /M8 9v8a8 8 0 0 0 16 0v-2M13 9v8a3 3 0 0 0 6 0v-2/.test(await page.$eval('#brand-symbol', e => e.innerHTML)) && await txt(page, '#bar-title') === 'Uruppika', 'the mark of the new icon stands beside the name');
  ok(await page.$eval('#spend-editor', e => e.hidden) && (await page.$$eval('.home-actions button', b => b.map(e => e.textContent.trim()))).join('|') === 'Log spend|Income|Receipt', 'under the day’s card are three buttons, and the box to log a spend is put away', await page.$$eval('.home-actions button', b => b.map(e => e.textContent.trim())));
  let b0 = await bar(page);
  ok(Math.round(+b0.cut) === 32 && b0.left === 68 && b0.cls === '' && /₹342\s*left today/.test(await txt(page, '.hero')) && await txt(page, '.daily .sub') === '₹158 spent of ₹500Change limit', 'the card says what is left, and the bar under the number is as long as that share', [b0, await txt(page, '.daily .sub')]);
  ok(await page.$('#review-box') === null, 'with nothing to tell there is no row of notices');
  const week = await page.$$eval('.day-bars button', b => b.map(e => ({ d: e.dataset.d, l: e.getAttribute('aria-label'), now: e.getAttribute('aria-current'), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })));
  ok(week.length === 7 && week[0].d === '2026-12-04' && week[6].d === '2026-12-10' && week[6].now === 'date' && week.slice(0, 6).every(x => !x.now) && /^Thu 10 Dec, ₹158$/.test(week[6].l) && week.every(x => x.h >= 44 && x.w >= 40) && /Last 7 days\s*₹1,981/.test(await txt(page, '.week-panel')),
    'the last seven days have a bar each, said in words too, with today marked and the week’s total', week.map(x => x.l));
  await page.click('.day-bars button[data-d="2026-12-09"]'); await tick(300);
  ok(/9 Dec/.test(await sheetTitle(page)) && /₹438/.test(await txt(page, '#sheet-body')), 'a tap on a day opens that day’s spends', await sheetTitle(page));
  await shut(s);
  ok((await page.$$('.today-list > li')).length === 3 && await page.$('.day-more') === null && await shown(page, '[data-act=allspends]'), 'the day’s three spends are listed, with a way to all of them');
  await page.click('[data-act=allspends]'); await tick(300);
  ok(await page.evaluate(() => location.hash) === '#spends' && await page.getAttribute('[data-act=seg][data-seg=log]', 'aria-pressed') === 'true', 'View all goes to the log in Spends');
  await go(s, 'home');
  ok((await page.$eval('#upcoming', e => !e.open)) && (await page.$eval('#my-accounts', e => !e.open)) && /^Coming up\s*\d+$/.test(await txt(page, '#upcoming summary')) && await txt(page, '#my-accounts summary') === 'Money', 'Coming up and Money are folded, each one tap away', [await txt(page, '#upcoming summary'), await txt(page, '#my-accounts summary')]);
  await page.click('#upcoming summary'); await tick(200);
  ok(await page.$eval('#upcoming', e => e.open) && /Daily money left/.test(await txt(page, '#upcoming')), 'Coming up opens in place');
  ok(await overflow(page) <= 0 && !s.errs.length, 'nothing runs off the side, no page errors', s.errs);
  await s.ctx.close();

  console.log('B. The box to log a spend');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const n0 = (await items(page, '2026-12')).length;
  await page.click('[data-act=entry]'); await tick(200);
  ok(!(await page.$eval('#spend-editor', e => e.hidden)) && await page.evaluate(() => document.activeElement.id) === 'q-amt' && await txt(page, '[data-act=entry]') === 'Close entry' && await page.getAttribute('[data-act=entry]', 'aria-expanded') === 'true', 'Log spend opens the box with the amount ready to type, and the button now closes it');
  await page.fill('#q-amt', '37'); await page.fill('#q-note', 'Vada'); await tick(200);
  await page.click('[data-act=entry]'); await tick(200);
  ok(await page.$eval('#spend-editor', e => e.hidden) && await txt(page, '[data-act=entry]') === 'Resume spend' && (await items(page, '2026-12')).length === n0, 'closing it keeps what was typed and logs nothing, and the button says Resume spend');
  await page.click('[data-act=entry]'); await tick(200);
  ok(await page.inputValue('#q-amt') === '37' && await page.inputValue('#q-note') === 'Vada', 'opening it again brings the draft back');
  ok(await page.evaluate(() => window.TP.onBack()) === true && await page.$eval('#spend-editor', e => e.hidden) && await page.evaluate(() => location.hash || '#home') === '#home', 'the phone’s Back closes the box first');
  ok(await page.evaluate(() => window.TP.onBack()) === false, 'and the next Back leaves the app, as before');
  await page.click('[data-act=entry]'); await tick(200); await page.click('#q-go'); await tick(600);
  const b1 = await bar(page), it = (await items(page, '2026-12')).slice(-1)[0];
  ok(it.a === 37 && it.n === 'Vada' && await page.$eval('#spend-editor', e => e.hidden) && await txt(page, '[data-act=entry]') === 'Log spend' && Math.round(+b1.cut) === 39 && /₹305\s*left today/.test(await txt(page, '.hero')), 'logging saves the spend, closes the box and shortens the bar', [it, b1]);
  ok((await page.$$('.today-list > li')).length === 3 && /^Vada/.test(await txt(page, '.today-list > li:first-child')) && await txt(page, '.day-more') === 'All today (4)', 'with four spends today the last three are shown, newest first, and one line opens them all', await txt(page, '.today-list'));
  await page.click('.day-more'); await tick(300);
  ok(/10 Dec/.test(await sheetTitle(page)) && /Vada/.test(await txt(page, '#sheet-body')) && /Bus/.test(await txt(page, '#sheet-body')), 'All today opens the whole day');
  await shut(s);
  // a spend shared with friends: your own part stays above their shares
  await page.locator('.today-list [data-act=edit]', { hasText: 'Vada' }).first().click(); await tick(250);
  await page.click('[data-sact=lend]'); await tick(100);
  await page.fill('#e-lw', 'Arun, Rahul'); await page.click('#sheet [data-sact=lshare]'); await tick(100); await page.click('#sheet [data-sact=save]'); await tick(400);
  const split = await page.$$eval('.today-list > li', e => e.map(li => li.textContent.replace(/\s+/g, ' ').trim()));
  ok(split.length === 3 && /^Vada/.test(split[0]) && !/Arun|Rahul/.test(split[0]) && /Arun|Rahul/.test(split[1]) && /Arun|Rahul/.test(split[2]), 'a spend split with friends stays above their shares in the day’s list', split);
  await page.locator('.today-list [data-act=edit]', { hasText: 'Vada' }).first().click(); await tick(250);
  ok(await page.$('#sheet [data-sact=lend]') !== null, 'and the first Vada row opens your own part, which can be shared again');
  await shut(s);
  await page.click('.home-actions [data-act=incomeNow]'); await tick(300);
  ok(/^Money in/.test(await sheetTitle(page)), 'Income opens money in for this month', await sheetTitle(page));
  await shut(s);
  await page.click('.home-actions [data-act=btreceipt]'); await tick(300);
  ok(await page.$('#rc-text') !== null, 'Receipt opens the receipt reader', await sheetTitle(page));
  await shut(s);
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();
  // the shortcut on the app's icon and a first setup both need the box on screen
  s = await open(browser, { native: false }); ({ page, tick } = s);
  await page.fill('#w-daily', '300'); await page.click('#sheet [data-sact=save]'); await tick(400);
  ok(/Log your first spend here\./.test(await toast(page)) && !(await page.$eval('#spend-editor', e => e.hidden)), 'after the first setup the box is open, since the message points at it', await toast(page));
  await s.ctx.close();

  console.log('C. The row of notices');
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.48'; d.core.auto = { on: 0, asked: 0 }; }) }); ({ page, tick } = s);
  const sum0 = await txt(page, '#review-box summary'), all0 = await callouts(page);
  ok(await page.$eval('#review-box', e => !e.open) && all0[0] === 'Is everything connected?' && sum0 === 'Is everything connected?' + all0.length && all0.indexOf('New in 1.63') > 0, 'the row is named after its first notice, the card that connects the app, and counts them all', [sum0, all0]);
  ok(!(await shown(page, '#review-box .callout')), 'closed, its notices take no room');
  await page.click('#review-box summary'); await tick(200);
  ok(await page.$eval('#review-box', e => e.open) && await shown(page, '#review-box [data-act=whatsnew]'), 'a tap opens them');
  await page.click('[data-act=entry]'); await tick(150); await page.fill('#q-amt', '5'); await page.click('#q-go'); await tick(500);
  ok(await page.$eval('#review-box', e => e.open), 'and the row stays open when Home is drawn again');
  await page.click('#review-box summary'); await tick(200); await go(s, 'spends'); await go(s, 'home');
  ok(await page.$eval('#review-box', e => !e.open), 'closed by hand, it stays closed');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('D. Amounts hidden');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('#bar-hide'); await tick(400);
  const hb = await bar(page);
  ok(hb.masked && +hb.cut === 0 && !/₹\s?\d/.test(await words(page, '#view')) && (await page.$$eval('.day-bars button', b => b.every(e => e.classList.contains('masked') || e.classList.contains('missing')))) && (await page.$$eval('.day-bars i', b => b.every(e => e.style.height === '0%'))),
    'no figure shows, the bar is put away and the week’s bars are all one height', [hb, (await words(page, '#view')).match(/₹\s?\d+/g)]);
  await page.click('#bar-hide'); await tick(400);
  ok(!(await bar(page)).masked && Math.round(+(await bar(page)).cut) === 32, 'shown again, the bar comes back');
  await s.ctx.close();

  console.log('E. Tools');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  await page.click('a[data-tab=plan]'); await tick(300);
  const total = await page.$$eval('#view ul[id^="tools-"] button.row', b => b.length);
  ok(await txt(page, '#bar-title') === 'Tools' && await page.isHidden('#bar-back') && await shown(page, '#tl-q') && (await page.$$eval('#tl-jump .group-tile strong', b => b.map(e => e.textContent))).join('|') === GROUPS && total > 50 && !(await page.$$eval('#view ul[id^="tools-"] button.row', b => b.some(e => e.getClientRects().length))),
    'Tools opens with a search box, the shortcuts and eight groups, and no long list', [total]);
  ok((await page.$$eval('#tool-pins .chip.sc', b => b.map(e => e.textContent.trim()))).join('|') === 'Shopping list|Trips and events|Report for any dates|Bring in a bank statement', 'the shortcuts kept on Home are here too');
  ok(!(await brokenWords(page, '.group-tile strong, .group-tile small')).length && (await page.$$eval('.group-tile', b => b.every(e => e.getBoundingClientRect().height >= 44))), 'no group’s name is broken in the middle of a word', await brokenWords(page, '.group-tile strong, .group-tile small'));
  // every tool is in one group, and only one group shows at a time
  const seen = new Set(); let one = true;
  for (const g of ['track', 'yours', 'plan', 'back', 'family', 'calc', 'life', 'papers']) {
    await page.click('#tl-jump [data-to=tools-h-' + g + ']'); await tick(200);
    const vis = await page.$$eval('#view ul[id^="tools-"]', u => u.filter(e => !e.hidden).map(e => e.id));
    if (vis.join() !== 'tools-' + g || !(await page.isVisible('#bar-back')) || await page.isVisible('#tl-jump')) one = false;
    (await page.$$eval('#tools-' + g + ' button.row', b => b.map(e => e.dataset.act + (e.dataset.pseg || '')))).forEach(a => seen.add(g + ':' + a));
    const count = await txt(page, '#tool-sub span'), rows = await page.$$('#tools-' + g + ' > li');
    if (count !== rows.length + ' tools') { one = false; console.log('       ' + g + ' says ' + count + ' for ' + rows.length); }
    await page.click('[data-act=alltools]'); await tick(150);
  }
  ok(one && seen.size === total, 'each group opens alone with its count and an arrow back, and between them they hold every tool', [seen.size, total]);
  ok((await page.$$eval('#view ul[id^="tools-"] > li', l => l.every(e => e.querySelectorAll('button[data-act=togglepin]').length === 1 && /^Pin to Home · /.test(e.querySelector('[data-act=togglepin]').getAttribute('aria-label'))))), 'every tool has a star that says what it does');
  await page.click('#tl-jump [data-to=tools-h-plan]'); await tick(200);
  ok(await page.evaluate(() => window.TP.onBack()) === true && await page.isVisible('#tl-jump') && await page.evaluate(() => location.hash) === '#plan', 'from a group the phone’s Back goes to the groups');
  ok(await page.evaluate(() => window.TP.onBack()) === true && await page.evaluate(() => location.hash || '#home') === '#home', 'and from there to Home');
  await page.click('a[data-tab=plan]'); await tick(300);
  // a star keeps a tool on Home
  await page.click('#tl-jump [data-to=tools-h-track]'); await tick(200);
  await page.click('#tools-track [data-key=btreceipt]'); await tick(200);
  ok(await page.getAttribute('#tools-track [data-key=btreceipt]', 'aria-pressed') === 'true' && (await coreOf(page)).x.pins.join() === 'shoplist,tags,range,stmt,btreceipt' && await page.isVisible('#tools-track'), 'a star keeps the tool, and the list stays where it was', (await coreOf(page)).x.pins);
  await go(s, 'home');
  ok(await page.$('#home-short [data-act=btreceipt]') !== null, 'it is among the shortcuts on Home');
  await page.click('a[data-tab=plan]'); await tick(300); await page.click('#tl-jump [data-to=tools-h-yours]'); await tick(200);
  for (const k of ['pseg:salary', 'pseg:savings', 'pseg:limits']) { await page.click('#tools-yours [data-key="' + k + '"]'); await tick(100); }
  await page.click('#tools-yours [data-key=btrecover]'); await tick(200);
  ok(await toast(page) === 'That is 8 already. Take one off first.' && (await coreOf(page)).x.pins.length === 8 && await page.getAttribute('#tools-yours [data-key=btrecover]', 'aria-pressed') === 'false', 'a ninth is refused, in words', [await toast(page), (await coreOf(page)).x.pins.length]);
  await page.click('#tools-yours [data-key="pseg:limits"]'); await tick(200);
  ok((await coreOf(page)).x.pins.length === 7 && await page.getAttribute('#tools-yours [data-key="pseg:limits"]', 'aria-pressed') === 'false', 'the same star takes it off');
  await page.click('[data-act=alltools]'); await tick(200);
  // finding
  await page.fill('#tl-q', 'autopay'); await tick(200);
  let found = await page.$$eval('#view ul[id^="tools-"] > li', l => l.filter(e => !e.hidden && e.getClientRects().length).map(e => e.querySelector('.row-title').textContent.trim()));
  ok(found.join('|') === 'Automatic payments' && await page.isHidden('#tl-jump') && await txt(page, '#tool-sub span') === 'Search results · 1' && await page.isVisible('#tl-clear') && await page.isVisible('#bar-back'), 'the box finds a tool by another name for it, and says how many it found', [found, await txt(page, '#tool-sub span')]);
  await page.fill('#tl-q', 'salary'); await tick(200);
  found = await page.$$eval('#view ul[id^="tools-"] > li', l => l.filter(e => !e.hidden && e.getClientRects().length).map(e => e.querySelector('.row-title').textContent.trim()));
  ok(found[0] === 'Salary plan' && found.indexOf('Salary history') > 0 && found.indexOf('Salary delay') > 0, 'by a word in its name, across the groups', found);
  await page.fill('#tl-q', 'zzzz'); await tick(200);
  ok(await page.isVisible('#tl-none') && await txt(page, '#tl-none') === 'No tool has that word in it.', 'and says so when nothing has the word');
  await page.click('#tl-clear'); await tick(200);
  ok(await page.inputValue('#tl-q') === '' && await page.isVisible('#tl-jump') && await page.isHidden('#tl-clear'), 'the cross clears the box and brings the groups back');
  await page.fill('#tl-q', 'emi'); await tick(150); await page.click('a[data-tab=plan]'); await tick(250);
  ok(await page.inputValue('#tl-q') === '' && await page.isVisible('#tl-jump'), 'so does a tap on Tools');
  // a tool still opens
  await page.click('#tl-jump [data-to=tools-h-calc]'); await tick(200); await page.click('#tools-calc [data-act=calcs]'); await tick(300);
  ok(await sheetTitle(page) === 'Calculators', 'a tool opens from its group', await sheetTitle(page));
  await shut(s);
  ok(await page.isVisible('#tools-calc') && await overflow(page) <= 0 && !s.errs.length, 'and its group is still there when the sheet closes; nothing runs off the side, no page errors', s.errs);
  // the sheet that chooses the shortcuts
  await go(s, 'home'); await page.click('#view [data-act=pins]'); await tick(300);
  ok(await sheetTitle(page) === 'Shortcuts on Home' && /^Tick up to 8 to keep on Home, under today’s spends\./.test(await txt(page, '#sheet-body')) && (await page.$$eval('#pn-list details', d => d.map(e => e.querySelector('summary').textContent.trim()))).slice(0, 8).join('|') === GROUPS && (await page.$$eval('#pn-list details', d => d.every(e => !e.open))),
    'the sheet of shortcuts has the same groups, folded, and says where the shortcuts sit', await page.$$eval('#pn-list details', d => d.map(e => e.querySelector('summary').textContent.trim())));
  await page.fill('#pn-search', 'ocr'); await tick(200);
  ok(await page.isVisible('#pn-list [data-a=btreceipt]') && !(await page.isVisible('#pn-list [data-a=tags]')), 'its box finds a tool and opens the group it is in');
  await shut(s);
  await s.ctx.close();

  console.log('F. The buttons on Spends, Bills and Money');
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  const REL = { spends: ['Scan receipt|Reports', 'btreceipt', () => page.$('#rc-text')], bills: ['Autopay|Planner', 'mandates', async () => await sheetTitle(page) === 'Automatic payments'], cards: ['Reconcile|Compare cards', 'btcheck', async () => await sheetTitle(page) === 'Reconcile account'] };
  for (const t of Object.keys(REL)) {
    await go(s, t);
    const names = (await page.$$eval('.related button', b => b.map(e => e.textContent.trim()))).join('|');
    await page.click('.related [data-act=' + REL[t][1] + ']'); await tick(300);
    ok(names === REL[t][0] && !!(await REL[t][2]()) && (await page.$$eval('.related button', b => b.every(e => e.getBoundingClientRect().height >= 44))), t + ': two buttons under the tabs, and the first opens its tool', [names, await sheetTitle(page)]);
    await shut(s);
  }
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.x.simple = 1; }) }); ({ page, tick } = s);
  await go(s, 'spends'); const r1 = await page.$('.related'); await go(s, 'bills'); const r2 = await page.$('.related');
  ok(r1 === null && r2 === null, 'with only the basics showing, the buttons that lead to tools are left out');
  await go(s, 'home');
  ok((await page.$$('.home-actions button')).length === 3 && await page.$('#home-short') === null && !s.errs.length, 'Home keeps its three buttons there, and has no shortcuts to tools', s.errs);
  await s.ctx.close();

  console.log('G. The best card as an amount is typed');
  s = await open(browser, { data: DATA(d => { const c = d.core.cards.filter(x => x.kind === 'credit'); d.core.x = Object.assign({}, d.core.x, { tools: { rewards: [{ card: c[0].id, rate: 5, cap: 0, cat: '' }] } }); }) }); ({ page, tick } = s);
  const cardName = (await coreOf(page)).cards.filter(x => x.kind === 'credit')[0].name, n1 = (await items(page, '2026-12')).length;
  await page.click('[data-act=entry]'); await tick(150); await page.fill('#q-amt', '1000'); await tick(250);
  ok(new RegExp('^Best estimated reward · ' + cardName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' · ₹50\\s*Use it$').test(await txt(page, '#q-hint')) && (await items(page, '2026-12')).length === n1, 'with a reward rule saved, Home names the card that gives most back and how much, and logs nothing', await txt(page, '#q-hint'));
  await page.click('#q-hint [data-act=userule]'); await tick(200);
  ok(await page.getAttribute('#q-pay [data-m=card]', 'aria-pressed') === 'true' && !/Use it/.test(await txt(page, '#q-hint')), 'Use it chooses that card and nothing else');
  await page.fill('#q-amt', ''); await tick(200);
  ok(await page.$eval('#q-hint', e => e.hidden || !/Best estimated reward/.test(e.textContent)), 'with no amount there is nothing to estimate');
  ok(!s.errs.length, 'no page errors', s.errs);
  await s.ctx.close();

  console.log('H. What’s new');
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.48'; }) }); ({ page, tick } = s);
  ok((await page.$$eval('.callout', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()))).some(x => /^New in 1\.63\s*A financial calendar, search, returns and claims, a Home you can arrange, and more\./.test(x)), 'someone coming from 1.48 is told on Home what is new');
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok(await sheetTitle(page) === 'New in 1.63' && (await page.$$eval('#wn-49 li .row-title', e => e.map(x => x.textContent))).join('|') === 'A simpler Home|The last seven days|Tools in categories|Quick buttons on Spends, Bills and Money|The best card as you type|Only the days you logged|A new icon' && await page.$('#wn-48') === null,
    'What’s new lists the seven things of 1.49 under this version’s, and does not repeat 1.48', await page.$$eval('#wn-49 li .row-title', e => e.map(x => x.textContent)));
  await page.click('#sheet [data-sact=ok]'); await tick(300);
  ok((await coreOf(page)).ver === '1.63' && (await callouts(page)).indexOf('New in 1.63') < 0, 'once seen, it does not come back');
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { d.core.ver = '1.47'; }) }); ({ page, tick } = s);
  await page.click('#review-box summary'); await tick(200); await page.click('[data-act=whatsnew]'); await tick(300);
  ok((await page.$$('#wn-48 li')).length === 7 && (await page.$$eval('.wn-h', e => e.map(x => x.textContent))).slice(0, 4).join('|') === 'Also new in 1.51|Also new in 1.50|Also new in 1.49|Also new in 1.48' && await page.$('#wn-47') === null, 'someone coming from 1.47 also gets what 1.48 brought');
  await shut(s);
  await page.click('#bar-set'); await tick(300);
  ok(/Uruppika 1\.63/.test(await txt(page, '#view')), 'Settings says the version', (await txt(page, '#view')).match(/Uruppika \d\.\d+/));
  await s.ctx.close();

  console.log('I. The other languages, and a narrow screen');
  for (const [lang, w, home, tool] of [['ml', 360, /ഇന്ന് ബാക്കി/, 'ദിവസച്ചെലവ്'], ['ml', 320, /ഇന്ന് ബാക്കി/, 'ദിവസച്ചെലവ്'], ['hi', 360, /आज बाकी/, 'रोज़ के खर्च'], ['ta', 360, /இன்று மீதம்/, 'தினச் செலவு'], ['ta', 320, /இன்று மீதம்/, 'தினச் செலவு'], ['hi', 320, /आज बाकी/, 'रोज़ के खर्च'], ['en', 320, /left today/, 'Daily spending']]) {
    s = await open(browser, { w, data: DATA(d => { d.core.lang = lang; d.core.ver = '1.48'; }) }); ({ page, tick } = s);
    const seenLatin = [], tag = lang + ' at ' + w + ' px';
    const take = async (name, sel) => { if (lang === 'en') return; const l = latin(await words(page, sel || '#view')); if (l.length) seenLatin.push(name + ': ' + [...new Set(l)].slice(0, 8).join(' ')); };
    const cut = [];
    const fits = async name => { const o = await overflow(page); if (o > 0) cut.push(name + ' is ' + o + ' px too wide'); const bw = await brokenWords(page, '.group-tile strong, .group-tile small, .home-actions span, .related span, .week-panel h2, #review-box summary span, .fold > summary'); if (bw.length) cut.push(name + ': ' + bw.join(' ')); };
    ok(home.test(await txt(page, '.hero')), tag + ': Home is in the language', await txt(page, '.hero'));
    await take('Home'); await fits('Home');
    await page.click('[data-act=entry]'); await tick(200); await take('Home, the box open'); await fits('Home, the box open'); await page.click('[data-act=entry]'); await tick(200);
    await page.click('#review-box summary'); await tick(200); await take('Home, notices open'); await fits('Home, notices open');
    await page.click('[data-act=whatsnew]'); await tick(300); await take('what is new', '#sheet-body'); const wn = (await page.$$('#wn-list li')).length; await shut(s);
    await page.click('a[data-tab=plan]'); await tick(300); await take('Tools'); await fits('Tools');
    ok((await page.$$eval('#tl-jump .group-tile strong', b => b.map(e => e.textContent)))[0] === tool, tag + ': the groups of Tools are named in the language', await page.$$eval('#tl-jump .group-tile strong', b => b.map(e => e.textContent)));
    for (const g of ['track', 'plan', 'papers']) { await page.click('#tl-jump [data-to=tools-h-' + g + ']'); await tick(200); await take('Tools, ' + g); await fits('Tools, ' + g); await page.click('[data-act=alltools]'); await tick(150); }
    await page.fill('#tl-q', lang === 'ml' ? 'ശമ്പള' : lang === 'hi' ? 'सैलरी' : lang === 'ta' ? 'சம்பள' : 'salary'); await tick(250);
    const hits = await page.$$eval('#view ul[id^="tools-"] > li', l => l.filter(e => !e.hidden && e.getClientRects().length).length);
    ok(hits >= 2 && await page.isHidden('#tl-none'), tag + ': the box finds tools by a word in the language', hits);
    await take('Tools, found'); await page.click('#tl-clear'); await tick(150);
    for (const t of ['spends', 'bills', 'cards']) { await go(s, t); await take(t, '.related'); await fits(t); }
    ok(!seenLatin.length && wn === 27, tag + ': nothing on the new screens is left in English', seenLatin);
    ok(!cut.length, tag + ': nothing is too wide, and no word of a button or a title is broken in two', cut);
    ok(!s.errs.length, tag + ': no script errors', s.errs);
    await s.ctx.close();
  }
  // the dark theme draws the same parts
  s = await open(browser, { data: DATA(), theme: 'dark' }); ({ page, tick } = s);
  ok(await shown(page, '#brand-symbol') && await shown(page, '.week-panel') && (await page.$eval('.daily', e => getComputedStyle(e).color)) === 'rgb(26, 31, 75)' && !s.errs.length, 'in the dark theme Home draws the same parts, with dark words on the gold card', s.errs);
  await s.ctx.close();

  console.log('J. The icon’s files');
  const fg = fs.readFileSync(path.join(ROOT, 'res', 'drawable', 'ic_launcher_fg.xml'), 'utf8'), mono = fs.readFileSync(path.join(ROOT, 'res', 'drawable', 'ic_launcher_mono.xml'), 'utf8');
  const v26 = fs.readFileSync(path.join(ROOT, 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml'), 'utf8'), v33 = fs.readFileSync(path.join(ROOT, 'res', 'mipmap-anydpi-v33', 'ic_launcher.xml'), 'utf8');
  const MARK = 'M8 9v8a8 8 0 0 0 16 0v-2M13 9v8a3 3 0 0 0 6 0v-2';
  ok(fg.includes(MARK) && /#F5B730/i.test(fg) && !/M27,36h54/.test(fg) && mono.includes(MARK) && !/#F5B730/i.test(mono), 'the launcher icon is the mark with its gold coin, and the one-colour version has no gold');
  ok(/@color\/ink/.test(v26) && /@drawable\/ic_launcher_fg/.test(v26) && !/monochrome/.test(v26) && /<monochrome android:drawable="@drawable\/ic_launcher_mono"/.test(v33) && /@drawable\/ic_launcher_fg/.test(v33), 'Android 13 and later are given the one-colour version for themed icons; older ones the coloured icon alone');
  ok(/android:icon="@mipmap\/ic_launcher"/.test(fs.readFileSync(path.join(ROOT, 'AndroidManifest.xml'), 'utf8')) && fs.existsSync(path.join(ROOT, 'artwork', 'Uruppika-Logo.svg')) && fs.readFileSync(path.join(ROOT, 'artwork', 'Uruppika-Logo.svg'), 'utf8').includes(MARK), 'the app points at it, and the drawing it came from is kept');

  console.log('K. The card through the day');
  // today's 158 against a limit that makes each stage: the sun, the sky, the bar and the words
  const withLimit = (n, f) => d => { d.core.daily = n; for (const k in d.core.cycles) d.core.cycles[k].daily = n; if (f) f(d); };
  const sky = page => page.evaluate(() => { const c = document.querySelector('.daily'), q = x => c.querySelector(x), cs = e => getComputedStyle(e), m = new DOMMatrix(cs(q('.sun')).transform), pic = q('.backwaters').getBoundingClientRect(), box = c.getBoundingClientRect();
    return { cls: c.className.replace('daily', '').trim(), set: +c.style.getPropertyValue('--set'), sunY: +m.m42.toFixed(1), fill: cs(q('#note-face')).backgroundColor, ink: cs(c).color, top: cs(q('.sk1')).stopColor, moon: +cs(q('.moon')).opacity, stars: +cs(q('.stars')).opacity, sun: +cs(q('.sun')).opacity,
      stamp: q('.stamp') ? cs(q('.stamp')).backgroundColor : '', pic: [Math.round(pic.top - box.top), Math.round(box.right - pic.right), Math.round(pic.width), Math.round(pic.height)], card: [Math.round(box.width), Math.round(box.height)] }; });
  // each piece of the card's text against the worst of what is behind it, read from a picture of the page
  const contrast = async (page, w) => {
    const pieces = await page.evaluate(() => { const out = [], rgb = v => v.match(/[\d.]+/g).slice(0, 3).map(Number);
      for (const [n, sel] of [['label', '.hero-tail'], ['number', '.hero-num'], ['spent', '.daily .link.spent'], ['change', '.daily [data-act=limit]']]) { const e = document.querySelector(sel), r = e.getBoundingClientRect(); out.push({ n, x: r.left, y: r.top, w: r.width, h: r.height, c: rgb(getComputedStyle(e).color) }); }
      document.querySelectorAll('.daily .hero, .daily .sub').forEach(e => { e.style.color = 'transparent'; e.style.textDecorationColor = 'transparent'; });
      return out; });
    const shot = await page.screenshot();
    return page.evaluate(async ({ src, pieces, w }) => { const im = new Image(); im.src = src; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
      const k = im.width / w, lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }, out = {};
      for (const p of pieces) { const d = g.getImageData(Math.floor(p.x * k), Math.floor(p.y * k), Math.ceil(p.w * k), Math.ceil(p.h * k)).data, a = lum(p.c); let worst = 99;
        for (let i = 0; i < d.length; i += 16) { const b = lum([d[i], d[i + 1], d[i + 2]]); worst = Math.min(worst, (Math.max(a, b) + .05) / (Math.min(a, b) + .05)); }
        out[p.n] = +worst.toFixed(2); }
      return out; }, { src: 'data:image/png;base64,' + shot.toString('base64'), pieces, w });
  };
  const skies = {};
  for (const [limit, cls, name] of [[2000, '', 'morning'], [500, '', 'still morning'], [300, 'is-half', 'afternoon'], [190, 'is-low', 'sunset'], [158, 'is-out', 'dusk'], [120, 'is-over', 'night']]) {
    s = await open(browser, { data: DATA(withLimit(limit)) }); ({ page, tick } = s);
    const k = await sky(page), want = Math.min(1, Math.round(100 * 158 / limit) / 100); skies[name] = k;
    ok(k.cls === cls && Math.abs(k.set - want) < .011 && Math.abs((41 - k.sunY) / 48 - (1 - k.set)) < .01, name + ': as much of the sun shows over the hills as there is money left', k);
    ok(k.pic[0] === 0 && k.pic[1] === 0 && k.pic[2] === k.card[0] && Math.abs(k.pic[3] - k.card[0] * 176 / 360) <= 1, name + ': the picture keeps its size at the top right of the card, whatever the card’s height', [k.pic, k.card]);
    const c = await contrast(page, 360);
    ok(c.label >= 4.5 && c.spent >= 4.5 && c.change >= 4.5 && c.number >= 3 && !s.errs.length, name + ': every word on the card stands clear of the picture', c);
    await s.ctx.close();
  }
  ok(skies.morning.fill === 'rgb(26, 31, 75)' && skies.afternoon.fill !== skies.morning.fill && skies.sunset.fill !== skies.afternoon.fill && /^rgb\(1[5-9]\d, \d{1,2}, \d{1,2}\)$/.test(skies.sunset.fill), 'the bar is navy, then orange at half, then red at a fifth', [skies.morning.fill, skies.afternoon.fill, skies.sunset.fill]);
  ok(new Set(['morning', 'afternoon', 'sunset', 'dusk', 'night'].map(n => skies[n].top)).size === 5 && skies['still morning'].top === skies.morning.top, 'the sky has five colours, one for each stage', ['morning', 'afternoon', 'sunset', 'dusk', 'night'].map(n => skies[n].top));
  ok(['morning', 'afternoon', 'sunset'].every(n => skies[n].moon === 0 && skies[n].stars === 0 && skies[n].sun === 1) && skies.dusk.moon === 0 && skies.dusk.stars > 0 && skies.dusk.stars < 1 && skies.night.moon === 1 && skies.night.stars === 1 && skies.night.sun === 0,
    'the first stars are out at dusk, and the moon is up only once the limit is passed', [skies.dusk, skies.night].map(k => [k.moon, k.stars, k.sun]));
  ok(skies.night.ink === 'rgb(255, 243, 209)' && skies.night.stamp !== skies.dusk.stamp && skies.morning.ink === 'rgb(26, 31, 75)', 'at night the words are light, and the stamp is red', [skies.night.ink, skies.night.stamp, skies.dusk.stamp]);
  // the longest words on the narrowest screen make a taller card: the picture does not grow under them
  for (const [limit, name] of [[500, 'morning'], [190, 'sunset'], [158, 'dusk'], [120, 'night']]) {
    s = await open(browser, { data: DATA(withLimit(limit, d => { d.core.lang = 'ta'; })), w: 320 }); ({ page, tick } = s);
    const k = await sky(page), c = await contrast(page, 320);
    ok(k.pic[0] === 0 && k.pic[1] === 0 && Math.abs(k.pic[3] - k.card[0] * 176 / 360) <= 1 && k.card[1] > k.pic[3] + 40 && c.label >= 4.5 && c.spent >= 4.5 && c.change >= 4.5 && c.number >= 3 && await overflow(page) <= 0 && !s.errs.length,
      'Tamil at 320, ' + name + ': the picture stays its size and every word stands clear of it', [k.pic, k.card, c]);
    await s.ctx.close();
  }
  // amounts hidden: the sun keeps to its stage's place, as the bars of the week keep one height
  s = await open(browser, { data: DATA(withLimit(300)) }); ({ page, tick } = s);
  await page.click('#bar-hide'); await tick(400);
  const hid = await sky(page);
  await page.click('#bar-hide'); await tick(400);
  ok(hid.cls === '' && hid.set === 0 && (await sky(page)).cls === 'is-half' && Math.abs((await sky(page)).set - .5267) < .001, 'with amounts hidden the card and its picture say nothing about the day', [hid.cls, hid.set, (await sky(page)).set]);
  // a spend moves the sun down and, past a fifth, turns the card to sunset
  await page.click('[data-act=entry]'); await tick(200); await page.fill('#q-amt', '90'); await page.click('#q-go'); await tick(700);
  const after = await sky(page);
  ok(after.cls === 'is-low' && Math.abs(after.set - .8267) < .001 && after.sunY > hid.sunY && !s.errs.length, 'logging a spend lowers the sun, and the card turns to sunset when a fifth is left', after);
  await s.ctx.close();

  console.log('L. The streak');
  const streak = page => page.evaluate(() => { const e = document.querySelector('.week-panel .streak-say'), r = e.getBoundingClientRect(), bars = document.querySelector('.day-bars');
    return { text: e.textContent.replace(/\s+/g, ' ').trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), bars: Math.round(bars.getBoundingClientRect().top), title: Math.round(document.querySelector('.week-panel h2').getBoundingClientRect().bottom),
      label: bars.getAttribute('aria-label'), flame: !!e.querySelector('svg'), none: e.classList.contains('none'), dots: document.querySelectorAll('.dots, .dot').length, foot: [...document.querySelector('.streak').children].map(x => x.id).join() }; });
  s = await open(browser, { data: DATA() }); ({ page, tick } = s);
  let sk = await streak(page);
  ok(/^10-day streak$/.test(sk.text) && sk.top >= sk.title - 1 && sk.bottom <= sk.bars && sk.bottom < 640 && sk.flame && !sk.none, 'the streak is in the last seven days, between the title and the bars, on the first screen', sk);
  ok(sk.label === 'Logged on 7 of the last 7 days' && sk.dots === 0 && sk.foot === 'home-all', 'the bars say how many of the seven days were logged, and the foot of Home keeps the switch alone', [sk.label, sk.dots, sk.foot]);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { const m = d.months['2026-12']; m.items = m.items.filter(i => i.d !== '2026-12-10'); delete d.core.checkins['2026-12-10']; }) }); ({ page, tick } = s);
  sk = await streak(page);
  ok(/^9-day streak, log today to keep it$/.test(sk.text) && sk.label === 'Logged on 6 of the last 7 days' && !sk.none, 'with nothing logged today it says so', sk);
  await s.ctx.close();
  s = await open(browser, { data: DATA(d => { const m = d.months['2026-12']; m.items = m.items.filter(i => i.d < '2026-12-01'); d.core.checkins = {}; }) }); ({ page, tick } = s);
  sk = await streak(page);
  ok(sk.text === 'No streak yet. Log today to start one.' && sk.none && sk.label === 'Logged on 0 of the last 7 days' && !s.errs.length, 'with no streak it says how to start one', sk);
  await s.ctx.close();
  for (const lang of ['ml', 'hi', 'ta']) {
    s = await open(browser, { data: DATA(d => { d.core.lang = lang; const m = d.months['2026-12']; m.items = m.items.filter(i => i.d !== '2026-12-10'); delete d.core.checkins['2026-12-10']; }), w: 320 }); ({ page, tick } = s);
    sk = await streak(page);
    ok(/9/.test(sk.text) && !latin(sk.text).length && !latin(sk.label).length && !(await brokenWords(page, '.week-panel .streak-say, .week-panel .streak-say *')).length && sk.bottom <= sk.bars && await overflow(page) <= 0 && !s.errs.length, lang + ' at 320: the streak and the bars’ label are in the language, with no word broken', [sk.text, sk.label]);
    await s.ctx.close();
  }

  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
