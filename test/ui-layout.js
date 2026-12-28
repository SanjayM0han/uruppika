// Uruppika - Copyright (c) 2026 Sanjay Mohan - MIT licence.
// After tools/assemble.py, run node test/ui-layout.js with Playwright installed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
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
    if (name === "Payment queue") check(all("#review-box .callout button").every(b=>b.getBoundingClientRect().right<=box("#review-box").right+1), "payment actions fit inside card");
    const wide = bad && all('#view *').filter(e => !e.closest('.chips,.jump') && e.getBoundingClientRect().right > document.body.getBoundingClientRect().right + 1);
    check(!bad, name + (bad ? ' overflow ' + (doc.scrollWidth - doc.clientWidth) + 'px ' +
      wide.slice(0, 3).map(e => e.id || e.className || e.tagName).join(',') : ''));
  };
  await document.fonts.ready;
  await fits('Home');
  const initial = $('.hero-num').textContent;
  check(!!$('#smart-focus')&&box('.smart-focus-action').height>=44,'context reminder fits and is tappable');
  check(!!$('.scene-art')&&!!$('.sun-disc'),'responsive living scenery exists');
  if($('.outlook-link')){check(box('.outlook-link').height>=44,'outlook action tappable');click('.outlook-link');await fits('Spending outlook');check(!!$('#outlook-body'),'outlook opens');click('.sheet-head .x');}
  if($('#smart-suggestions'))check(all('#smart-suggestions .chip').every(b=>b.getBoundingClientRect().height>=44),'suggested controls have touch targets');
  check(box('#scene-gallery').height>=44&&box('#scene-gallery').width>=44,'direct landscape action has touch target');
  {const g=box('#scene-gallery'),inset=g.width*9/44,d={left:g.left+inset,right:g.right-inset,top:g.top+inset,bottom:g.bottom-inset};   // d: the disc that is drawn
   const hits=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left<d.right&&d.left<r.right&&r.top<d.bottom&&d.top<r.bottom;};
   check(!hits($('.daily .disc'))&&!hits($('.daily .moon')),'landscape gear is clear of the sun and the moon');
   check(!all('.daily .scene-art .sil,.daily .scene-art .houseboat,.daily .scene-art .sail,.daily .scene-art .lighthouse-light,.daily .scene-art .waterfall,.daily .scene-art .forest-path').some(hits),'landscape gear is clear of the trees, boats and buildings');
   check(!$('#scene-gallery').textContent.trim()&&!!$('#scene-gallery svg')&&$('#scene-gallery').getAttribute('aria-label').length>3,'landscape gear is an icon with a spoken name');
   const words=document.createRange();words.selectNodeContents($('.hero-words'));const w=words.getBoundingClientRect(),card=box('#view .daily');
   const after=d.left>=w.right-1&&Math.abs((d.top+d.bottom)/2-(w.top+w.bottom)/2)<=4,under=d.top>=w.bottom-7&&d.left<w.left+14&&d.bottom<=box('.hero-num').top+8;
   check((after||under)&&d.right<=card.right&&new Set([...$('.hero-words').getClientRects()].map(r=>Math.round(r.top))).size===1,'landscape gear follows the label, or sits under it where there is no room, and the label stays on one line');
   check(d.right<=card.left+parseFloat(getComputedStyle($('#view .daily')).paddingLeft)+.52*(card.width-2*parseFloat(getComputedStyle($('#view .daily')).paddingLeft))+1||under,'landscape gear beside the label stays on the plain half of the card');
   check(['normal',undefined].includes(getComputedStyle($('#view .daily')).containerType),'the card is not a query container, so its narrow-layout rules follow the app width');}
  $('#scene-gallery').focus();click('#scene-gallery');await fits('Landscape gallery direct');
  check(all('.scene-choice').length===6&&all('.scene-choice').every(e=>e.getBoundingClientRect().height>=44)&&box('.scene-auto').height>=44,'six scene cards and daily switch fit');
  click('[data-sact=smartscene][data-v=falls]');check($('.daily .backwaters').dataset.landscape==='falls','new scene selects');
  click('[data-sact=done]');check(document.activeElement.id==='scene-gallery','landscape return focus');
  click('[data-act=cphome]');await fits('Smart Home preferences');
  check(all('.scene-choice').length===6&&box('.scene-choice').height>=44,'landscape gallery targets fit');
  check(all('[data-sact=smarttoggle]').length===2&&box('[data-sact=smarttoggle]').height>=44,'personalisation switches fit');
  click('[data-sact=done]');
  check(document.documentElement.lang === lang, 'requested language');
  check($('#spend-editor').hidden && !$('#review-box').open, 'Home opens with a compact summary');
  check(box('.home-actions').bottom <= box('#review-box').top, 'manual entry precedes notices');
  check(all('.day-bars button').length === 7 && box('.day-bars button').height >= 44, 'interactive week');
  click('.day-bars [aria-current=date]');
  check(!$('#sheet').hidden, 'day opens its spend history');
  click('.sheet-head .x');
  click('#review-box summary');
  check($('#review-box').open, 'notices expand');
  await settle();
  check(all('.sortbox li.held').length === 4 && !!$('[data-act=heldnone]'), 'a long queue shows four, with the way to clear them all');
  click('[data-act=heldmore]');
  check(all('.sortbox li.held').length === 6 && !!$('[data-act=heldnone]'), 'expand without resolving payments');
  await fits('Payment queue');
  // the note behind the figures is cut back by what was spent; the figures themselves are never part of what is cut
  check(!$('.note-bg').contains($('.hero-num')) && !$('.note-bg').contains($('.daily .sub')) && $('.note-bg').style.getPropertyValue('--cut') === $('#note-face').dataset.cut + '%', 'the note is cut, the figures are not');
  check(box('.tabs').top >= box('.daily').bottom, 'daily budget visible');
  const labels = all('.tabs a:not([hidden]) > span:last-child').map(el => el.getBoundingClientRect());
  check(labels.every((r,i) => i === 0 || r.left - labels[i-1].right >= 3), 'bottom labels stay separate');
  click('[data-act=entry]');
  check(!$('#spend-editor').hidden && document.activeElement === $('#q-amt'), 'log action reveals and focuses amount');
  const before = box('#q-note');
  $('#q-amt').focus();
  check(before.left === box('#q-note').left && before.width === box('#q-note').width, 'no field jump');
  input('#q-amt', '45');
  click('.quick [data-calc]');
  check($('#q-amt').value === '45+', 'calculator');
  input('#q-amt', '45+5');
  input('#q-note', 'Lunch');
  await fits('Spend preview');
  check(!$('#q-preview').hidden && box('#q-other-day').height >= 43.99, 'visible date shortcut with a full touch target');
  check(box('#q-other-day').right <= box('#q-preview').right + 1 && $('#q-preview').scrollWidth <= $('#q-preview').clientWidth + 1, 'preview fits its card');
  check(lang === 'en' || !/After logging|left today|over today|Another day|until payday/i.test($('#q-preview').innerText), 'preview uses the selected language');
  click('.cat-toggle');
  check($('.cat-toggle').getAttribute('aria-expanded') === 'true', 'category picker opens');
  await fits('All categories');
  click('#q-chips [data-cat=other]');
  const selected = box('#q-chips [aria-pressed=true]'), strip = box('#q-chips');
  check(selected.left >= strip.left - 1 && selected.right <= strip.right + 1, 'selected category in sight');
  check($('.cat-toggle').getAttribute('aria-expanded') === 'false', 'picker collapses');
  click('#q-pay [data-m=cash]');
  window.scrollTo(0, 180);
  check(window.scrollY > 0, 'scrolled down to spend entry');
  click('#q-go');
  await settle();
  check(window.scrollY === 0 && box('.hero-num').top >= 0, 'return to the daily balance after logging');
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
  check($('#spend-editor').hidden, 'entry collapses after saving');
  click('[data-act=entry]');
  input('#q-amt', '350');
  click('#q-go');
  check($('.stamp') && !$('.hero.is-over') && $('#note-face').dataset.cut === '100' && $('.daily').classList.contains('is-out'), 'exact limit');
  click('[data-act=entry]');
  input('#q-amt', '1');
  click('#q-go');
  check($('.hero.is-over') && $('.stamp') && $('.daily').classList.contains('is-over'), 'over limit');
  await fits('Over limit');
  $('[data-nav=ask]').focus();
  click('[data-nav=ask]');
  input('#c-in', 'my last 5 spends');
  click('[data-sact=send]');
  click('.sheet-head .x');
  check(document.activeElement === $('[data-nav=ask]'), 'return focus to Ask');
  click('#bar-hide');
  check(!/₹\d/.test($('.week-panel').innerText) && all('.day-bars i').every(i => i.style.height === '0%') && $('#note-face').dataset.cut === '0', 'amounts and scale masked');
  check($('.hero-num').textContent.includes('•••') && !/₹\d/.test($('.budget').textContent), 'amounts hidden');
  click('[data-nav=ask]');
  check(!/₹\d/.test($('#thread').textContent), 'no stale amounts in Ask');
  click('.sheet-head .x');
  click('#bar-hide');
  for (const [tab, segments] of [['spends',['month','year']],['bills',['cal']],['cards',['cards','worth']],['plan',[]]]) {
    click('[data-tab=' + tab + ']');
    // Inspect the widest animation frame and the settled page, including full-width strips.
    const moves = $('#view').getAnimations();
    check(matchMedia('(prefers-reduced-motion: reduce)').matches ? !moves.length : !!moves.length, tab + ' motion preference');
    for (const move of moves) { move.pause(); move.currentTime = 0; }
    check(document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, tab + ' transition width');
    for (const move of moves) move.finish();
    await fits(tab);
    for (const seg of segments) {
      click('.segnav [data-' + ({spends:'seg',bills:'bseg',cards:'mseg'})[tab] + '=' + seg + ']');
      await fits(seg);
    }
  }
  const groupButtons = all('.group-tile');
  const allRows = all('#view ul[id^=tools-] button.row');
  check(groupButtons.length === 8 && allRows.length > 50 && !allRows.some(b=>b.getClientRects().length), 'directory hides full inventory');
  const visited = new Set();
  for (const tile of groupButtons) {
    tile.click();
    check(all('#view ul[id^=tools-]:not([hidden])').length === 1, 'one group at a time');
    for (const b of allRows) if (b.getClientRects().length) visited.add(b);
    await fits(tile.dataset.to);
    input('#tl-q', 'zzzznoresult');
    click('#tl-clear');
    // Clearing text in a category keeps its context.
    check(!$('#'+tile.dataset.to).hidden, 'category stays selected');
    click('[data-act=alltools]');
  }
  check(visited.size === allRows.length, 'every available tool can be browsed');
  click('[data-to=tools-h-back]');
  click('#bar-back');
  check(!$('#tl-jump').hidden, 'back returns to directory');
  input('#tl-q','autopay');
  check(box('#tools-plan [data-act=mandates]').height > 0, 'search recognises common aliases');
  input('#tl-q','zzzznoresult');
  check(!$('#tl-none').hidden, 'empty search result');
  click('#tl-clear');
  check(!$('#tl-jump').hidden && document.activeElement === $('#tl-q'), 'reset search keeps focus');
  input('#tl-q', 'salary');
  check($('#tl-jump').hidden && !$('#tools-yours').hidden, 'search tools');
  click('[data-tab=plan]');
  check(!$('#tl-jump').hidden && !$('#tl-q').value, 'tap Tools again to clear search');
  click('[data-to=tools-h-track]');
  await settle();
  check(box('#tools-h-track').top >= box('#bar').bottom - 1, 'section clears toolbar');
  click('[data-key=btreceipt]');
  check(!!$('#tool-pins [data-act=btreceipt]'), 'pin a tool without leaving the category');
  click('[data-tab=home]');
  check(!!$('#home-short [data-act=btreceipt]'), 'pin appears on Home');
  click('[data-tab=plan]');
  click('[data-to=tools-h-track]');
  click('[data-key=btreceipt]');
  check(!$('#tool-pins [data-act=btreceipt]'), 'unpin a tool');
  click('#bar-back');
  click('#tool-pins [data-act=pins]');
  input('#pn-search', 'ocr');
  check(box('#pn-list [data-a=btreceipt]').height>0 && !box('#pn-list [data-a=tags]').height,'filter shortcut editor');
  click('.sheet-head .x');
  click('[data-to=tools-h-track]');
  check($('[data-to=tools-h-track]').getAttribute('aria-current') === 'location', 'tool group highlighted');
  // New 1.53 tools, including narrow screens and all supported languages.
  const ledgerTool = (group,act) => { click('[data-tab=plan]');click('[data-to=tools-h-'+group+']');click('#tools-'+group+' [data-act='+act+']'); };
  ledgerTool('track','lcmerchant');
  await fits('Merchant recognition');
  check(lang==='en'||$('#sheet-title').textContent!=='Merchant recognition','translated merchant title');
  click('#sheet [data-sact=add]');
  await fits('Merchant editor');
  check($('#sheet-body').scrollWidth<=$('#sheet-body').clientWidth+2&&box('#lc-name').width<=box('#sheet-body').width,'merchant form fits sheet');
  click('.sheet-head .x');
  ledgerTool('papers','lchistory');
  await fits('Transaction history');
  check(lang==='en'||$('#sheet-title').textContent!=='Transaction history','translated history title');
  click('.sheet-head .x');
  ledgerTool('plan','lccash');
  await fits('Cash reconciliation');
  check(lang==='en'||$('#sheet-title').textContent!=='Cash reconciliation','translated cash title');
  check($('#sheet-body').scrollWidth<=$('#sheet-body').clientWidth+2&&box('#sheet [data-sact=compare]').height>=44,'cash actions fit and have full touch targets');
  click('.sheet-head .x');
  ledgerTool('back','exrecap');
  await fits('Annual recap');
  check(lang==='en'||$('#sheet-title').textContent!=='Annual spending recap','translated recap title');
  check($('#sheet-body').scrollWidth<=$('#sheet-body').clientWidth+2,'recap fits sheet');
  if($('#sheet [data-sact=next]')){
    click('#sheet [data-sact=next]');await fits('Recap monthly chart');
    check(all('.ex-month').length===12&&box('.ex-month').height>=44,'months accessible');
  }
  click('.sheet-head .x');
  click('[data-tab=cards]');
  click('[data-mseg=all]');
  await fits('Account carousel');
  check(!!$('#ex-rail')&&box('.ex-account').width<=box('#ex-rail').width+2,'account card fits viewport');
  click('#bar-set');
  await fits('Settings');
  check(box('#set-list').bottom <= box('#set-made').top, 'settings before credits');
  click('[data-sec=gen][data-act=setsec]');
  await fits('General');
  check(all('.ex-option').length===3&&box('.ex-option').height>=44,'accessibility preferences fit');
  click('[data-tab=home]');
  await settle();
  check($('#sheet').hidden && !!$('.hero'), 'home returns');
  // The same handlers receive Android touch input and the explicit button actions.
  function swipe(selector, dx, dy, x = 156, cancel = false) {
    const target = $(selector);
    const send = (type, left, top, up) => {
      const finger = new Touch({identifier:42, target, clientX:left, clientY:top});
      target.dispatchEvent(new TouchEvent(type, {bubbles:true, cancelable:true, touches:up ? [] : [finger], changedTouches:[finger]}));
    };
    send('touchstart', x, 410);
    send('touchmove', x + dx, 410 + dy);
    send(cancel ? 'touchcancel' : 'touchend', x + dx, 410 + dy, true);
  }
  function pull(dy, cancel = false) {
    const send = (type, y) => $('.sheet-head').dispatchEvent(new PointerEvent(type, {
      pointerId:17, isPrimary:true, pointerType:'touch', clientX:160, clientY:y, bubbles:true
    }));
    send('pointerdown', 200);
    send('pointermove', 200 + dy);
    send(cancel ? 'pointercancel' : 'pointerup', 200 + dy);
  }
  const at = name => $('#view').dataset.page === name;
  const balance = $('.hero-num').textContent;
  check(box('#bar-quick').right <= box('#bar-hide').left + 1 && box('#bar-set').right <= innerWidth + 1, 'header buttons fit');
  swipe('.daily', -120, 140);
  swipe('.daily', -35, 0);
  swipe('.daily', -120, 0, innerWidth - 8);
  swipe('.daily', -120, 0, 156, true);
  swipe('#q-chips [data-cat=food]', -120, 0);
  swipe('.daily', 120, 0);
  check(at('home'), 'ignore scroll, short drag, Android edge, cancel, chips and first-tab overscroll');
  click('[data-act=entry]');
  input('#q-amt', '37');
  click('[data-act=entry]');
  check($('#spend-editor').hidden && $('#q-amt').value === '37', 'close keeps draft');
  click('[data-act=entry]');
  check($('#q-amt').value === '37' && document.activeElement === $('#q-amt'), 'resume draft');
  $('#q-amt').focus();
  swipe('.daily', -120, 4);
  check(at('home') && $('#q-amt').value === '37', 'leave active text entry alone');
  $('#q-amt').blur();
  swipe('.daily', -120, 4);
  await settle();
  check(at('spends'), 'swipe to next tab');
  swipe('#view', 120, 4);
  await settle();
  check(at('home') && $('#q-amt').value === '37', 'return swipe keeps the draft');
  swipe('.tabs-in', 8, -98);
  await settle();
  check(!!$('#launch') && !$('#sheet').hidden && $('.app').inert, 'up opens shortcuts');
  check($('.sheet-panel').scrollWidth <= $('.sheet-panel').clientWidth + 1, 'tray fits');
  check(all('#launch-short [data-act]').map(e => e.dataset.act).join() === all('#home-short [data-act]').map(e => e.dataset.act).join(), 'same tools as Home');
  swipe('#view', -120, 0);
  check(at('home'), 'sheet guards the tab behind it');
  pull(24);
  check(!$('#sheet').hidden && !$('.sheet-panel').style.transform, 'short pull releases');
  pull(98, true);
  check(!$('#sheet').hidden && !$('.sheet-panel').style.transform, 'cancelled pull releases');
  pull(98);
  check($('#sheet').hidden && !$('.app').inert, 'long pull dismisses');
  click('[data-act=limit]');
  input('#l-amt', '600');
  pull(110);
  check(!$('#leave').hidden && $('#l-amt').value === '600', 'pull asks before losing edits');
  click('[data-leave=stay]');
  check($('#l-amt').value === '600', 'cancel dismissal keeps the edit');
  pull(98);
  click('[data-leave=drop]');
  $('#bar-quick').focus();
  click('#bar-quick');
  click('#launch [data-launch=income]');
  check(!!$('#in-amt') && $('#in-d').value === '2026-12-22', 'income opens on today');
  click('.sheet-head .x');
  check(document.activeElement === $('#bar-quick'), 'keyboard focus returns to shortcuts');
  click('#bar-quick');
  click('#launch [data-launch=bill]');
  check(!$('#sheet').hidden && !$('#launch') && !!$('#sheet-body [data-sact=save]'), 'open a bill without creating one');
  click('.sheet-head .x');
  click('#bar-quick');
  click('#launch [data-act=pins]');
  check(!!$('#pn-list'), 'customise pinned tools');
  click('.sheet-head .x');
  click('[data-tab=bills]');
  await settle();
  click('#bar-quick');
  click('#launch [data-launch=spend]');
  await settle();
  check(at('home') && document.activeElement === $('#q-amt') && $('#q-amt').value === '37' && $('.hero-num').textContent === balance, 'resume draft without submitting');
  $('#q-amt').blur();
  click('[data-homeall]');
  check(all('.tabs a:not([hidden])').length === 3, 'Basics active');
  click('#bar-quick');
  check(!$('#launch-short') && !$('#launch [data-act=pins]'), 'Basics hides tools in shortcuts');
  click('.sheet-head .x');
  click('[data-tab=bills]');
  await settle();
  swipe('#view', -110, 3);
  check(at('bills') && all('.tabs a:not([hidden])').length === 3, 'skip hidden tabs without leaving Basics');
  return { count, failed };
}

function fixture(sample, lang, tz, now) {
  const core = { ...sample.core, daily:850, ver:'1.63', lang, tz, x:{...sample.core.x, s27:1, bkAsk:+now, linkNo:tz === 1 ? 0 : 3} };
  const data = JSON.parse(JSON.stringify({ ...sample, core }));
  data.core.bills.push({id:'test-smart-bill',name:'Internet bill',amount:499,day:22,paid:{},done:false});
  data.core.x.tools={...data.core.x.tools,smart:{focus:true,suggestions:true}};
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
        const context = await browser.newContext({ viewport:{ width, height:800 }, timezoneId:'Asia/Kolkata', reducedMotion:width === 320 || width === 430 ? 'reduce' : 'no-preference' });
        const page = await context.newPage(), errors = [];
        page.on('pageerror', err => errors.push(err.message));
        const now = new Date('2026-12-22T11:00:00+05:30');
        await page.clock.setFixedTime(now);
        await page.addInitScript(mock, { data:fixture(sample, lang, tz, now), version:'1.63', store:width === 430 ? 'web' : 'play', theme, inbox:{normal:[],debug:[],bank:[]}, leave:true, folded:true });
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
