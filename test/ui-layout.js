// Uruppika - Copyright (c) 2026 Sanjay Mohan - MIT licence.
// After tools/assemble.py, run node test/ui-layout.js with Playwright installed.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const path = require('path');
const mock = require('./mock');
const sample = require('./sample-data.json');

// Run in the assembled page with the repository's mock Android bridge.
async function exercise(lang) {
  const $ = s => document.querySelector(s), all = s => Array.from(document.querySelectorAll(s));
  const box = s => $(s).getBoundingClientRect(), click = s => $(s).click();
  const input = (s, v) => { $(s).value = v; $(s).dispatchEvent(new Event('input', { bubbles: true })); };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  let count = 0;
  const failed = [];
  const check = (ok, name) => { count++; if (!ok) failed.push(name); };
  const fits = async name => {
    await settle();
    const doc = document.documentElement;
    const bad = doc.scrollWidth > doc.clientWidth + 1;
    const wide = bad && all('#view *').filter(e => !e.closest('.chips,.jump') && e.getBoundingClientRect().right > document.body.getBoundingClientRect().right + 1);
    check(!bad, name + (bad ? ' overflow ' + (doc.scrollWidth - doc.clientWidth) + 'px ' +
      wide.slice(0, 3).map(e => e.id || e.className || e.tagName).join(',') : ''));
  };
  await document.fonts.ready;
  await fits('Home');
  const initial = $('.hero-num').textContent;
  check(document.documentElement.lang === lang, 'requested language');
  check(box('.quick').bottom <= box('.need').top, 'manual entry precedes notices');
  check(all('.sortbox li.held').length === 1, 'large queue has one preview');
  click('[data-act=heldmore]');
  check(all('.sortbox li.held').length === 6 && !!$('[data-act=heldnone]'), 'expand without resolving payments');
  await fits('Payment queue');
  check(box('.hero-num').bottom <= box('.balance-track').top, 'balance clear of the bar');
  check(box('.tabs').top >= box('.daily').bottom, 'daily budget visible');
  const before = box('#q-note');
  $('#q-amt').focus();
  check(before.left === box('#q-note').left && before.width === box('#q-note').width, 'no field jump');
  input('#q-amt', '45');
  click('.quick [data-calc]');
  check($('#q-amt').value === '45+', 'calculator');
  input('#q-amt', '45+5');
  input('#q-note', 'Lunch');
  click('.cat-toggle');
  check($('.cat-toggle').getAttribute('aria-expanded') === 'true', 'category picker opens');
  await fits('All categories');
  click('#q-chips [data-cat=other]');
  const selected = box('#q-chips [aria-pressed=true]'), strip = box('#q-chips');
  check(selected.left >= strip.left - 1 && selected.right <= strip.right + 1, 'selected category in sight');
  check($('.cat-toggle').getAttribute('aria-expanded') === 'false', 'picker collapses');
  click('#q-pay [data-m=cash]');
  click('#q-go');
  await settle();
  check($('.hero-num').textContent !== initial && $('#toast button'), 'spend updates balance');
  click('#toast button');
  check($('.hero-num').textContent === initial, 'undo restores balance');
  click('[data-act=limit]');
  input('#l-amt', '350');
  click('.sheet-head .x');
  check(!$('#leave').hidden && $('.app').inert, 'unsaved changes protected');
  click('[data-leave=stay]');
  check($('#l-amt').value === '350', 'keep editing');
  click('#sheet-body [data-sact=save]');
  check($('#sheet').hidden && !$('.app').inert, 'return to page');
  input('#q-amt', '350');
  click('#q-go');
  check($('.stamp') && !$('.hero.is-over') && $('#note-face').dataset.cut === '100', 'exact limit');
  input('#q-amt', '1');
  click('#q-go');
  check($('.hero.is-over') && $('.stamp'), 'over limit');
  await fits('Over limit');
  $('[data-nav=ask]').focus();
  click('[data-nav=ask]');
  input('#c-in', 'my last 5 spends');
  click('[data-sact=send]');
  click('.sheet-head .x');
  check(document.activeElement === $('[data-nav=ask]'), 'return focus to Ask');
  click('#bar-hide');
  check($('.hero-num').textContent.includes('•••') && !/₹\d/.test($('.budget').textContent), 'amounts hidden');
  click('[data-nav=ask]');
  check(!/₹\d/.test($('#thread').textContent), 'no stale amounts in Ask');
  click('.sheet-head .x');
  click('#bar-hide');
  for (const [tab, segments] of [['spends',['month','year']],['bills',['cal']],['cards',['cards','worth']],['plan',[]]]) {
    click('[data-tab=' + tab + ']');
    await fits(tab);
    for (const seg of segments) {
      click('.segnav [data-' + ({spends:'seg',bills:'bseg',cards:'mseg'})[tab] + '=' + seg + ']');
      await fits(seg);
    }
  }
  input('#tl-q', 'salary');
  check($('#tl-jump').hidden && !$('#tools-yours').hidden, 'search tools');
  click('[data-tab=plan]');
  check(!$('#tl-jump').hidden && !$('#tl-q').value, 'tap Tools again to clear search');
  click('[data-to=tools-h-track]');
  await settle();
  check(box('#tools-h-track').top >= box('#tl-jump').bottom - 1, 'jump clears toolbar');
  check($('[data-to=tools-h-track]').getAttribute('aria-current') === 'location', 'tool group highlighted');
  click('#bar-set');
  await fits('Settings');
  check(box('#set-list').bottom <= box('#set-made').top, 'settings before credits');
  click('[data-sec=gen][data-act=setsec]');
  await fits('General');
  click('[data-tab=home]');
  await settle();
  check($('#sheet').hidden && !!$('.hero'), 'home returns');
  return { count, failed };
}

function fixture(sample, lang, tz, now) {
  const core = { ...sample.core, daily:850, ver:'1.41', lang, tz, x:{...sample.core.x, s27:1, bkAsk:+now, linkNo:tz === 1 ? 0 : 3} };
  const data = JSON.parse(JSON.stringify({ ...sample, core }));
  for (let i = 0; i < 6; i++) {
    data.months['2026-12'].items.push({ id:'check' + i, d:'2026-12-20', t:+now - 172800000 - i*60000,
      a:1000+i, n:'Shop ' + i, c:'other', m:'upi', k:'', s:'sms-' + i, h:1 });
  }
  return JSON.stringify(data);
}

async function run() {
  const browser = await chromium.launch();
  try {
    for (const lang of ['en','ml','hi','ta']) {
      for (const [width, tz, theme] of [[320,2,'dark'],[360,1,'light'],[390,0,'dark'],[430,0,'light']]) {
        const context = await browser.newContext({ viewport:{ width, height:800 }, timezoneId:'Asia/Kolkata', reducedMotion:'reduce' });
        const page = await context.newPage(), errors = [];
        page.on('pageerror', err => errors.push(err.message));
        const now = new Date('2026-12-22T11:00:00+05:30');
        await page.clock.setFixedTime(now);
        await page.addInitScript(mock, { data:fixture(sample, lang, tz, now), store:width === 430 ? 'web' : 'play', theme, inbox:{normal:[],debug:[],bank:[]}, leave:true });
        await page.goto(pathToFileURL(path.resolve(__dirname, '../assets/index.html')).href);
        const result = await page.evaluate(exercise, lang);
        console.log(lang, width, result.count, result.failed, errors);
        if (result.failed.length || errors.length) process.exitCode = 1;
        await context.close();
      }
    }
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
