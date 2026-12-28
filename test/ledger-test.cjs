// Uruppika functional checks of saving, restoring, amounts, wallets and the widget. Run from a clean checkout after python3 tools/assemble.py
// node test/ledger-run.js builds these pages, serves them on this machine and reads the result.
// By hand: node test/ledger-test.cjs, serve build/uruppika-review/public locally, then open index.html in Chrome.
// Uses only test/sweep-data, dummy storage and the project's own phone bridge mock.
const fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),out=path.join(root,'build','uruppika-review');
const get=p=>fs.readFileSync(path.join(root,p),'utf8');
const mock=require(path.join(root,'test','mock.js')), sweep=require(path.join(root,'test','sweep-data.js'));
const tests=['tool-money-home','tool-money-credit','tool-release-upgrade','tool-performance-resume','tool-landscape-gallery','tool-landscape-daily','tool-landscape-private','tool-landscape-restore','tool-password-failure','bad-core-shape','tool-outlook-risk','tool-outlook-sparse','tool-outlook-scene','tool-smart-focus','tool-smart-payday','tool-smart-budget','tool-smart-quiet','tool-smart-suggestions','tool-smart-backup','tool-smart-perf','tool-ex-recap','tool-ex-empty','tool-ex-carousel','tool-ex-chart','tool-ex-settings','tool-ex-home','tool-lc-whatsnew','tool-lchistory','tool-lchistory-unsafe','tool-lcmerchant','tool-lcmerchant-conflict','tool-lccash','tool-lccash-first','tool-cp-home','tool-cp-returns','tool-cp-claims','tool-cp-calendar','tool-cp-inflation','tool-cp-search','tool-cp-backup','tool-home-log', 'tool-home-failure', 'tool-home-other', 'tool-card-exhausted', 'tool-receipt-travel', 'tool-detect-week', 'tool-detect-six', 'tool-recovery-empty', 'tool-recovery', 'tool-recorded', 'tool-limits', 'tool-delay', 'tool-card', 'tool-refund', 'tool-detect', 'tool-reconcile', 'tool-round', 'tool-travel', 'tool-receipt', 'tool-ocr', 'tool-gesture', 'tool-launch','preview','preview-notes','preview-date','preview-private','preview-omr','preview-no-plan','preview-paused','preview-tight','preview-fx','damaged-restore','invalid-backups','wallet-second','save-retry','widget-replay','empty-warning','amount-groups','restore-cancel','restore-syntax','wallet-again','wallet-yesterday','amounts','wallet-basic','wallet-note','wallet-repeat','wallet-widget','write-denied','throw-save','restore-missing-months','restore-invalid-month','restore-partial-write','restore-preferences','baseline-restore','damaged-month','repeat-retry','widget-retry','hold-log','hold-cancel','hold-wallet','long-gap','limit-undo'];
const time=+new Date('2026-12-10T14:30:00+05:30');
async function check(name){
 const $=s=>document.querySelector(s), click=s=>{if(!$(s)) throw Error('Missing '+s);$(s).click()};
 const set=(s,v)=>{if(s==='#q-amt'&&$('#spend-editor').hidden)click('[data-act=entry]');const e=$(s);if(!e)throw Error('Missing '+s);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));};
 const file=n=>JSON.parse(window.__st.files[n]), money=()=>file('m-2026-12.json').items, settings=()=>file('core.json');
 const prev=()=>money().length,last=()=>money().slice(-1)[0],notice=()=>$('#toast').hidden?'':$('#toast').textContent;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)), summary=()=>$('.hero-num').textContent;
 const rows=[], res=(ok,what,actual)=>rows.push([!!ok,what,actual]);
 const log=(v,n='Tea')=>{if($('#spend-editor').hidden)click('[data-act=entry]');set('#q-amt',v);set('#q-note',n);click('#q-go')};
 const touch=(target,kind,x=125,y=220)=>{const t=new Touch({identifier:91,clientX:x,clientY:y,target});
 target.dispatchEvent(new TouchEvent(kind,{bubbles:true,cancelable:true,touches:['touchend','touchcancel'].includes(kind)?[]:[t],changedTouches:[t]}))};
 const hold=async s=>{const t=$(s);touch(t,'touchstart');await sleep(570);touch(t,'touchend');t.click();await sleep(390)};
 const restore=o=>{window.__nv.importText=JSON.stringify(o);window.TP.onImport();if($('#sheet [data-sact=go]')&&!$('#sheet').hidden)click('#sheet [data-sact=go]')};
 const valid=()=>({app:'till-payday',v:1,at:Date.now(),core:{...settings(),daily:900},months:{'2026-12':{items:[{id:'restored1',d:'2026-12-10',t:Date.now(),c:'food',a:90,n:'Sample',m:'cash'}]}}});
 const readWallet=()=>{click('[data-tab=cards]');return $('[data-act=wallet][data-id=w1]')?.textContent.replace(/\s+/g,' ')};
 const rejectMonth=(exception=false)=>{const save=window.TPNative.save;window.TPNative.save=(f,t)=>{if(f==='m-2026-12.json'){if(exception)throw Error('Simulated storage error');return false}return save(f,t)}};
 const orig=name==='damaged-month'?null:prev(), balance=summary();
 const tool=a=>{
  click('[data-tab=plan]');
  const button=$('#view ul[id^=tools-] [data-act='+a+']');
  click('[data-to='+button.closest('ul').previousElementSibling.id+']');
  if(!button.getClientRects().length)throw Error('Tool hidden '+a);
  button.click();
 };
 const act=a=>click('#sheet [data-sact='+a+']'),close=()=>click('.sheet-head .x');
 switch(name){
 case 'tool-money-home':{
  set('#q-amt','AED 20+30');$('#q-amt').focus();$('#q-amt').blur();click('#q-go');
  res(prev()===orig&&$('#q-amt').value==='AED 20+30','Home preserves and rejects foreign currency after blur');
  log('INR 20+30');
  res(prev()===orig+1&&last().a===50,'Corrected calculation logs once');
  break;
 }
 case 'tool-money-credit':{
  tool('cashback');act('check');click('#sheet [data-sact=credit][data-v=c3]');
  set('#cb-a','5');set('#cb-d','2026-12-11');act('save');
  res(!!$('#s-err')?.textContent&&!settings().x.cb.length,'Future cashback cannot be recorded');
  set('#cb-d','2026-12-10');set('#cb-a','AED 2+3');$('#cb-a').focus();$('#cb-a').blur();act('save');
  res(!!$('#s-err')?.textContent&&!settings().x.cb.length,'Cashback keeps conflicting units on blur');
  set('#cb-a','5');act('save');
  const cb=settings().x.cb;
  res(cb.length===1&&cb[0].card==='c3'&&cb[0].a===5,'Credit remembers selected card even when two names match',cb);
  res($('#sheet').textContent.split('All of it has come').length===2,'Only one of two cards is settled');
  break;
 }
 case 'tool-release-upgrade':{
  const before=prev(),balance=summary();
  res($('.daily .backwaters').dataset.landscape==='coast','1.59 landscape choice survives 1.64 load');
  res(settings().ver==='1.59','Existing app version remains until acknowledgement');
  if($('#review-box')&&!$('#review-box').open)click('#review-box summary');
  click('[data-act=whatsnew]');
  res($('#sheet-title').textContent==='New in 1.64'&&$('#wn-list').textContent.includes('Income goes where you put it')&&$('#wn-list').textContent.includes('Overdue bills stay overdue')&&$('#wn-list').textContent.includes('More living landscapes')&&$('#wn-list').textContent.includes('Smoother performance')&&$('#wn-list').querySelectorAll('li').length===11&&$('#wn-list').textContent.includes('Two more fixes for balances')&&$('#wn-list').textContent.includes('Balances kept by hand, put right')&&!$('#wn-list').textContent.includes('Financial calendar'),'Only notes newer than 1.58 shown');
  act('ok');res(settings().ver==='1.64'&&prev()===before&&summary()===balance&&settings().x.tools.smart.landscape==='coast','Acknowledging version preserves data and selected scene');
  click('#bar-set');res($('#view').textContent.includes('1.64'),'Settings reports consistent native version');break;
 }
 case 'tool-performance-resume':{
  // Advance the synthetic date after startup, then deliver the phone's foreground
  // callback twice. A due repeat must be processed once even without visibility events.
  const result=window.__perfResume159();
  res(result.before===0&&result.after===1&&result.count===1,'Native resume catches up repeating spend once',result);
  res(result.status===true,'Resume keeps derived widget status current',result);
  break;
 }
 case 'tool-landscape-gallery':{
  const scene=()=>$('.daily .backwaters'),prop=k=>Number($('.daily').style.getPropertyValue(k));
  const amount=summary(),before=prop('--scene-scale'),original=scene().outerHTML;
  res(scene().dataset.landscape==='backwaters','Older settings keep original vista');
  $('#scene-gallery').focus();click('#scene-gallery');
  res($('#sheet-title').textContent==='Choose your landscape','Home shortcut opens the gallery directly');
  res(document.querySelectorAll('.scene-choice').length===6&&document.querySelectorAll('.scene-choice[aria-pressed=true]').length===1,'Six accessible choices, one active');
  const ids=[...document.querySelectorAll('.backwaters [id]')].map(o=>o.id);
  res(new Set(ids).size===ids.length,'Gallery SVG definitions never collide with Home');
  click('[data-sact=smartscene][data-v=tea]');
  res(settings().x.tools.smart.landscape==='tea'&&scene().dataset.landscape==='tea'&&scene().outerHTML!==original,'Tea hills persists and changes actual artwork');
  res(summary()===amount&&prop('--scene-scale')===before,'Changing art does not change amount or geometry');
  for(const [key,selector] of [['paddy','.terraces'],['falls','.waterfall'],['forest','.forest-path']]){click('[data-sact=smartscene][data-v='+key+']');res(settings().x.tools.smart.landscape===key&&scene().dataset.landscape===key&&!!scene().querySelector(selector),'New distinct artwork '+key);res(summary()===amount&&prop('--scene-scale')===before,'Scene selection does not move money '+key);}
  click('[data-sact=smartscene][data-v=coast]');act('done');
  res(document.activeElement.id==='scene-gallery','Closing returns focus to landscape shortcut');
  res(settings().x.tools.smart.landscape==='coast'&&scene().querySelector('.lighthouse-light'),'Coastline shows its original lighthouse');
  log('45');await sleep(130);
  res(prev()===orig+1&&prop('--scene-scale')<before,'Coastline shrinks on spend',[before,prop('--scene-scale'),orig,prev()]);click('#toast button');await sleep(120);
  res(prev()===orig&&Math.abs(prop('--scene-scale')-before)<.001,'Undo restores selected vista',[before,prop('--scene-scale'),orig,prev()]);
  click('[data-tab=spends]');click('[data-tab=home]');res(scene().dataset.landscape==='coast','Selection survives navigation');break;
 }
 case 'tool-landscape-daily':{
  const scene=()=>$('.daily .backwaters').dataset.landscape;
  const before=prev(),moneyBefore=summary();
  click('#scene-gallery');click('[data-sact=smartscene][data-v=daily]');
  res(settings().x.tools.smart.landscape==='daily'&&$('#sheet .scene-auto').getAttribute('aria-pressed')==='true','Daily mode persists and is selected');
  res(document.querySelectorAll('.scene-choice[aria-pressed=true]').length===0&&$('#scene-status').textContent.includes('Today'), 'Daily mode is one distinct accessible choice');act('done');
  const initial=scene();
  click('[data-tab=spends]');click('[data-tab=home]');res(scene()===initial&&prev()===before&&summary()===moneyBefore,'Same day is stable, choice never moves money');
  log('12');await sleep(100);res(scene()===initial,'A spend shrinks artwork but does not choose another scene');
  const scale=$('.daily').style.getPropertyValue('--scene-scale');
  click('#bar-hide');res(scene()===initial&&Number($('.daily').style.getPropertyValue('--scene-scale'))===1,'Private daily scene neutral');
  click('#bar-hide');res($('.daily').style.getPropertyValue('--scene-scale')===scale,'Reveal restores previous scale');
  window.__advanceDay();TP.onResume();
  res(scene()!==initial&&settings().x.tools.smart.landscape==='daily','Next local date advances daily scene on resume');
  click('#scene-gallery');click('[data-sact=smartscene][data-v=forest]');act('done');window.__advanceDay();TP.onResume();
  res(scene()==='forest'&&settings().x.tools.smart.landscape==='forest','Fixed choice does not rotate on next date');
  const restored=valid();restored.core.x.tools.smart={landscape:'daily',focus:true,suggestions:true};restore(restored);
  res(settings().x.tools.smart.landscape==='daily'&&scene()!=='','Backup restores daily preference');
  break;
 }
 case 'tool-landscape-private':{
  res($('.daily').classList.contains('is-over')&&!!$('.daily .stamp'),'Over-limit fixture shows night scene');
  click('#bar-hide');
  res($('.daily .backwaters').dataset.landscape==='tea'&&!$('.daily').classList.contains('is-over')&&Number($('.daily').style.getPropertyValue('--scene-scale'))===1,'Private selected vista neutral');
  res(!$('.daily .stamp')&&!$('.daily .hero').classList.contains('is-over')&&!$('.hero-tail').textContent.includes('over'),'Private hero does not expose overage through labels');
  click('#bar-hide');res($('.daily').classList.contains('is-over')&&$('.daily .backwaters').dataset.landscape==='tea','Reveal restores correct stage and vista');break;
 }
 case 'tool-landscape-restore':{
  const x=valid();x.core.x.tools.smart={landscape:'coast',focus:false,suggestions:true};restore(x);
  res(settings().x.tools.smart.landscape==='coast'&&$('.daily .backwaters').dataset.landscape==='coast','Backup restores landscape preference');
  const y=valid();y.core.x.tools.smart={landscape:'__proto__'};restore(y);
  res(settings().x.tools.smart.landscape==='backwaters'&&$('.daily .backwaters').dataset.landscape==='backwaters','Unknown or prototype-like choice safely falls back');break;
 }
 case 'tool-password-failure':{
  const old=TPNative.backupPw;old('sample-secret');click('#bar-set');click('[data-act=setsec][data-sec=backup]');click('[data-act=bkpw]');
  TPNative.backupPw=()=>false;act('off');
  res(!$('#sheet').hidden&&$('#s-err').textContent.includes('Couldn’t remove')&&__st.bkpw==='sample-secret','Removal failure stays on sheet and keeps password');
  TPNative.backupPw=old;act('off');res($('#sheet').hidden&&!__st.bkpw&&notice().includes('Password removed'),'Successful removal reports success');break;
 }
 case 'bad-core-shape':{
  res(!$('#storage-warning').hidden,'Wrong-shaped core pauses changes');
  const raw=__st.files['core.json'];log('40');res(__st.files['core.json']===raw&&prev()===orig,'Wrong-shaped core not overwritten by spend');break;
 }
 case 'tool-outlook-risk':{
  const f=$('#smart-focus');res(f?.dataset.kind==='outlook'&&f.textContent.includes('Spending pace may exceed allowance'),'Risk reminder with complete history',f?.textContent);
  click('[data-act=smartfocus]');const b=$('#outlook-body');res(b?.textContent.includes('Estimated spending before payday')&&b.textContent.includes('₹6,200')&&b.textContent.includes('₹5,500'),'Projection and plan allowance calculated once',b?.textContent);
  res(b?.textContent.includes('₹700')&&b.textContent.includes('14 / 14'),'Projected overage and observed sample',b?.textContent);
  close();click('#bar-hide');res(!$('#smart-focus')?.matches('[data-kind=outlook]'),'Private Home suppresses forecast warning');
  click('[data-act=outlook]');res([...document.querySelectorAll('#outlook-body .outlook-stat strong,#outlook-body .outlook-hero strong')].every(x=>x.textContent.includes('•••')),'Projection amounts masked');
  res(!$('#outlook-body .outlook-over'),'No overage direction in private sheet');close();click('#bar-hide');
  res(prev()===orig,'Forecast does not modify expense records');break;
 }
 case 'tool-outlook-sparse':{
  res(!$('#smart-focus')?.matches('[data-kind=outlook]'),'Incomplete history never triggers predictive alert');
  click('[data-act=outlook]');res(!!$('#outlook-body .outlook-empty')&&!$('#outlook-body .outlook-hero'),'Sparse history has no invented estimate',$('#outlook-body')?.textContent);close();
  click('[data-tab=spends]');click('[data-seg=month]');res(!$('#forecast'),'Legacy monthly forecast also suppresses sparse data');break;
 }
 case 'tool-outlook-scene':{
  const prop=k=>Number($('.daily').style.getPropertyValue(k));
  const start=prop('--scene-scale'),sun=prop('--sun-scale'),height=$('.daily').getBoundingClientRect().height;
  res(!!$('.scene-art')&&!!$('.sun-disc')&&start<1&&start>.62,'Living landscape initial scale',start);
  log('130');await sleep(100);
  res(prop('--scene-scale')<start&&prop('--sun-scale')<sun,'Scene and sun shrink after spend',[start,prop('--scene-scale')]);
  res(Math.abs($('.daily').getBoundingClientRect().height-height)<=1,'Card does not shrink');
  click('#toast button');await sleep(100);
  res(Math.abs(prop('--scene-scale')-start)<.001,'Undo restores scenery',prop('--scene-scale'));
  click('#bar-hide');res(prop('--scene-scale')===1&&prop('--sun-scale')===1&&!$('.daily').className.includes('is-'),'Privacy resets scene to neutral without exact progress');
  click('#bar-hide');res(Math.abs(prop('--scene-scale')-start)<.001,'Unhide restores correct scene');
  break;
 }
 case 'tool-smart-focus':{
  let f=$('#smart-focus');
  res(f?.dataset.kind==='bill'&&f.textContent.includes('Water test bill')&&f.textContent.includes('Overdue'),'Focus selects overdue bill over return and claim',f?.textContent);
  res(document.querySelectorAll('#smart-focus').length===1,'Only one contextual reminder');
  click('[data-act=smartfocus]');res($('#b-name')?.value==='Water test bill'&&!settings().bills[0].paid['2026-12'],'Opening focus does not mark paid',settings().bills[0].paid);close();
  click('#bar-hide');res($('#smart-focus .smart-focus-amount')?.textContent.includes('•••'),'Focus amount respects privacy',$('#smart-focus .smart-focus-amount')?.textContent);click('#bar-hide');
  click('[data-tab=bills]');click('[data-act=paybill][data-id=smart-bill]');click('[data-tab=home]');
  f=$('#smart-focus');res(f?.dataset.kind==='return'&&f.textContent.includes('Headphones'),'After payment review, next deadline becomes focus',f?.textContent);
  click('[data-act=smartfocus]');res($('#cp-name')?.value==='Headphones','Return focus opens correct source',$('#cp-name')?.value);close();
  click('[data-act=cphome]');click('[data-sact=smarttoggle][data-v=focus]');act('done');
  res(!$('#smart-focus')&&!settings().x.tools.smart.focus,'Focus preference persists');
  res(!!$('#review-box'),'Disabling focus preserves original reminder drawer');break;
 }
 case 'tool-smart-payday':{
  const f=$('#smart-focus');res(f?.dataset.kind==='salary'&&f.textContent.includes('Scheduled payday')&&f.textContent.includes('12 Dec'),'Scheduled payday, not actual income',f?.textContent);
  const cycles=JSON.stringify(settings().cycles);click('[data-act=smartfocus]');
  res($('#view').dataset.page==='plan'&&JSON.stringify(settings().cycles)===cycles,'Review salary plan without recording income');break;
 }
 case 'tool-smart-budget':{
  const f=$('#smart-focus');res(f?.dataset.kind==='budget'&&f.textContent.includes('₹150'),'Recorded overage calculation accurate',f?.textContent);
  click('[data-act=smartfocus]');res($('#sheet-title').textContent.includes('Budget recovery'),'Opens budget recovery without changing ledger',$('#sheet-title').textContent);res(prev()===orig,'Read-only focus');break;
 }
 case 'tool-smart-quiet':{
  res(!$('#smart-focus')&&!$('#smart-suggestions'),'No fabricated alerts or recommendations without supporting records');
  res(!!$('.hero-num')&&!!$('.home-actions'),'Primary logging intact');break;
 }
 case 'tool-smart-suggestions':{
  const k='uruppika.v1.smart-tools', seed={range:['2026-12-01','2026-12-02','2026-12-03'],pricebook:['2026-12-08','2026-12-09'],btimpact:['2026-12-07','2026-12-09'],lchistory:['2026-01-01','2026-01-02'],illegal:['2026-12-09','2026-12-10']};
  localStorage.setItem(k,JSON.stringify(seed));click('[data-tab=plan]');click('[data-tab=home]');
  let a=[...document.querySelectorAll('#smart-suggestions [data-act]')].map(e=>e.dataset.act);
  res(a.length===2&&a.includes('pricebook')&&a.includes('btimpact'),'Learned tools use recent distinct days',a);
  res(!a.includes('range')&&!a.includes('lchistory')&&!a.includes('illegal'),'Pinned, stale and invalid keys excluded',a);
  const pins=JSON.stringify(settings().x.pins);click('#smart-suggestions [data-act=btimpact]');close();click('#smart-suggestions [data-act=btimpact]');close();
  const saved=JSON.parse(localStorage.getItem(k));
  res(saved.btimpact.length===3&&saved.btimpact.filter(d=>d==='2026-12-10').length===1&&!saved.illegal&&!saved.lchistory,'Usage bounded to distinct dates, removes invalid and expired data',saved);
  res(JSON.stringify(settings().x.pins)===pins&&prev()===orig,'Suggestions never change manual pins or ledger');
  click('[data-act=cphome]');act('smartreset');res(!localStorage.getItem(k),'Reset deletes only learned history');
  click('[data-sact=smarttoggle][data-v=suggestions]');act('done');
  res(!$('#smart-suggestions')&&!settings().x.tools.smart.suggestions,'Disable suggestions persists');
  tool('btimpact');close();res(!localStorage.getItem(k),'Disabled suggestions do not learn');
  click('[data-tab=home]');click('[data-act=cphome]');click('[data-sact=smarttoggle][data-v=suggestions]');act('done');
  click('[data-homeall]');res(!$('#smart-focus')&&!$('#smart-suggestions'),'Basics remains uncluttered');break;
 }
 case 'tool-smart-backup':{
  const k='uruppika.v1.smart-tools';localStorage.setItem(k,JSON.stringify({btimpact:['2026-12-09']}));
  const b=valid();b.core.x.tools.smart={focus:false,suggestions:false};restore(b);await sleep(100);
  res(!localStorage.getItem(k)&&!settings().x.tools.smart.focus&&!settings().x.tools.smart.suggestions,'Restore keeps preferences but clears local learning');
  res(!$('#smart-focus')&&!$('#smart-suggestions'),'Restored display matches preferences');break;
 }
 case 'tool-smart-perf':{
  const p=window.__smartPerf155();
  res(p.catalogTax===0&&p.fullTax===1,'Catalogue skips expensive summaries',p);
  res(p.same,'Metadata-only catalogue matches full directory',p);
  res(p.reads.cash===1&&p.reads.due===1,'Repeated derived reads happen once per render',p.reads);
  res(p.second.cash===1&&p.second.due===1,'New render recalculates, not stale across actions',p.second);
  log('12');const q=window.__smartPerf155();res(q.reads.cash===1&&q.reads.due===1&&prev()===orig+1,'Cache remains correct after logging a spend',q.reads);break;
 }
 case 'tool-ex-recap':{
  tool('exrecap');res($('#ex-story .ex-amount')?.textContent==='₹750','Recap excludes bills, held and future spends',$('#ex-story .ex-amount')?.textContent);
  res($('#ex-story').textContent.includes('2 / 12'),'Only months with recorded spending counted',$('#ex-story').textContent);
  const story=$('#ex-story');touch(story,'touchstart',220,300);touch(story,'touchend',110,300);await sleep(80);
  res(document.querySelectorAll('.ex-month').length===12,'Swipe advances to calendar chart',document.querySelectorAll('.ex-month').length);
  click('[data-sact=month][data-v="2026-11"]');res($('#ex-details').children.length===1&&$('#ex-details').textContent.includes('Past groceries'),'Month drilldown exact', $('#ex-details')?.textContent);act('back');act('next');
  res(!!$('#ex-story .ex-cats'),'Category recap exists');click('#ex-story [data-sact=category][data-v=travel]');res($('#ex-details').children.length===3,'Category drilldown only matching items',$('#ex-details').children.length);act('back');act('next');
  res($('#ex-story').textContent.includes('Largest recorded spend'),'Highlights page');set('#ex-year','2025');res($('#ex-story .ex-amount')?.textContent==='₹80','Year selector reads requested year',$('#ex-story .ex-amount')?.textContent);close();
  click('#bar-hide');tool('exrecap');res($('#ex-story .ex-amount')?.textContent.includes('•••'),'Recap respects amount privacy',$('#ex-story .ex-amount')?.textContent);act('next');
  res([...document.querySelectorAll('.ex-month-track i')].every(x=>x.style.height==='0%'),'Month chart masks heights');res(prev()===orig,'Recap read only');break;
 }
 case 'tool-ex-empty':{
  tool('exrecap');res($('#ex-story').textContent.includes('No recorded spends')&&!$('[data-sact=next]'),'Empty year has honest state', $('#ex-story').textContent);break;
 }
 case 'tool-ex-carousel':{
  click('[data-tab=cards]');res(document.querySelectorAll('.ex-account').length>=4,'All account types accessible',document.querySelectorAll('.ex-account').length);
  res($('[data-act=exprev]').disabled&&$('#ex-account-count').textContent.startsWith('1 /'),'Starts on first account',$('#ex-account-count').textContent);
  click('[data-act=exnext]');await sleep(450);res($('#ex-account-count').textContent.startsWith('2 /')&&$('#ex-rail').scrollLeft>0,'Navigate to second account',$('#ex-account-count').textContent);
  click('[data-act=exprev]');await sleep(450);res($('#ex-rail').scrollLeft<2,'Previous arrow returns to first',$('#ex-rail').scrollLeft);
  const rail=$('#ex-rail');touch(rail,'touchstart',220,300);touch(rail,'touchend',110,300);
  res($('#view').dataset.page==='cards','Carousel does not change tabs',$('#view').dataset.page);
  click('.ex-account[data-ex-act=wallet]');res(!$('#sheet').hidden&&$('#sheet-title').textContent.includes('UPI Lite'),'Wallet opens from card',$('#sheet-title').textContent);close();
  click('#bar-hide');res([...document.querySelectorAll('.ex-account strong')].every(x=>x.textContent.includes('•••')||x.textContent==='Not set'),'Account balances masked');break;
 }
 case 'tool-ex-chart':{
  click('[data-tab=spends]');click('[data-seg=month]');const slice=$('#donut circle[data-c=travel]');
  res(!!slice&&slice.getAttribute('tabindex')==='0','Category chart is keyboard accessible');
  slice.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));res($('#cm-list').children.length===3,'Chart selection opens matching spends',$('#cm-list').children.length);close();click('#bar-hide');res(!$('#donut'),'Chart removed while hidden');break;
 }
 case 'tool-ex-settings':{
  click('#bar-set');click('[data-sec=gen]');click('[data-act=expref][data-v=reduced]');
  res(document.documentElement.dataset.reduceMotion==='true'&&settings().x.tools.experience.reduced,'Reduced motion persisted');
  click('[data-act=expref][data-v=haptics]');click('[data-tab=home]');let count=__nv.calls.filter(c=>c==='haptic:done').length;log('10');
  res(__nv.calls.filter(c=>c==='haptic:done').length===count,'Disabled haptics respected');
  click('#bar-set');click('[data-sec=gen]');click('[data-act=expref][data-v=haptics]');click('[data-tab=home]');count=__nv.calls.filter(c=>c==='haptic:done').length;log('15');
  res(__nv.calls.filter(c=>c==='haptic:done').length===count+1,'Enabled successful-save haptic');
  rejectMonth();count=__nv.calls.filter(c=>c==='haptic:done').length;log('20');res(__nv.calls.filter(c=>c==='haptic:done').length===count,'No success haptic on failed write');break;
 }
 case 'tool-ex-home':{
  click('[data-act=cphome]');click('[data-sact=density][data-v=week]');act('done');
  res($('.week-panel').classList.contains('ex-compact')&&settings().x.tools.companion.home.compact.includes('week'),'Compact layout saved and applied');
  click('[data-act=cphome]');act('reset');act('done');res(!$('.week-panel').classList.contains('ex-compact'),'Reset restores spacing');
  click('#bar-set');click('[data-sec=gen]');click('[data-act=expref][data-v=onehand]');click('[data-tab=home]');await sleep(100);
  res(!!$('#ex-dock')&&$('#ex-dock').hidden,'One-handed dock does not duplicate primary actions');
  window.scrollTo(0,document.documentElement.scrollHeight);window.dispatchEvent(new Event('scroll'));await sleep(160);
  res(!$('#ex-dock').hidden,'Quick actions appear at bottom while scrolling',[window.scrollY,$('.home-actions').getBoundingClientRect().bottom,document.body.className,$('#sheet').hidden]);
  const actions=$('.home-actions'),measure=actions.getBoundingClientRect.bind(actions);let reads=0;
  actions.getBoundingClientRect=()=>{reads++;return measure();};
  for(let i=0;i<30;i++)window.dispatchEvent(new Event('scroll'));
  await sleep(100);
  res(reads===1,'Thirty scroll events use a single frame measurement',reads);
  actions.getBoundingClientRect=measure;
  if(!$('#ex-dock').hidden){click('#ex-dock [data-act=exlog]');res(!$('#spend-editor').hidden&&document.activeElement.id==='q-amt','Dock opens entry');log('12');await sleep(150);res(window.scrollY===0&&$('#ex-dock').hidden,'Logging returns to top with dock hidden',window.scrollY);}
  break;
 }
 case 'tool-lc-whatsnew':{
  if($('#review-box')&&!$('#review-box').open)click('#review-box summary');
  click('[data-act=whatsnew]');const body=$('#wn-list').textContent;
  res($('#sheet-title').textContent==='New in 1.64'&&$('#wn-list').querySelectorAll('li').length===28&&['Two more fixes for balances','Balances kept by hand, put right','Income goes where you put it','Overdue bills stay overdue','More living landscapes','Smoother performance','Financial calendar','Living landscape','Spending outlook','Relevant reminders','Annual spending recap','Transaction history','Safer saving and backups'].every(x=>body.includes(x)),'Current performance note and consolidated 1.58 notes appear once',body.slice(0,280));
  res(!$('#wn-57')&&!$('#wn-52')&&!$('#wn-51'),'There are no separate lists for versions that were never given out',!!$('#wn-52'));act('ok');await sleep(100);
  res(settings().ver==='1.64','Acknowledged release is saved',settings().ver);break;
 }
 case 'tool-lchistory':{
  const initial=money().find(i=>i.id==='today'), originalCount=prev();
  click('[data-act=edit][data-id=today]');set('#e-amt','175');set('#e-note','New bus note');set('#e-date','2026-11-30');act('save');await sleep(100);
  const edited=file('m-2026-11.json').items.find(i=>i.id==='today');
  res(edited?.a===175&&edited.n==='New bus note'&&edited.eh?.length===1&&edited.eh[0].before.a===100,'Cross-month edit records original amount/date/description',edited);
  res(prev()===originalCount-1&&!money().some(i=>i.id==='today'),'Date move does not duplicate transaction',prev());
  tool('lchistory');click('#sheet [data-sact=open][data-v=today]');res($('#sheet').textContent.includes('New bus note')&&$('#sheet').textContent.includes('Bus'),'History shows current and previous values',$('#sheet').textContent.slice(0,260));
  act('restore');res($('#sheet-title').textContent==='Restore previous values?','Explicit restore preview',$('#sheet-title').textContent);act('go');await sleep(100);
  const restored=money().find(i=>i.id==='today');
  res(restored?.a===initial.a&&restored.n===initial.n&&restored.d===initial.d&&restored.eh?.length===2&&restored.eh[1].why==='restore','Restore reuses ID and records its own revision',restored);
  res(prev()===originalCount&&!file('m-2026-11.json').items.some(i=>i.id==='today'),'Restore moves rather than copies transaction',prev());
  close();const saved={app:'till-payday',v:1,at:Date.now(),core:settings(),months:{}};
  Object.keys(__st.files).filter(k=>/^m-.*\.json$/.test(k)).forEach(k=>saved.months[k.slice(2,-5)]=file(k));restore(saved);await sleep(120);
  res(money().find(i=>i.id==='today')?.eh?.length===2,'History survives backup restore',money().find(i=>i.id==='today')?.eh?.length);break;
 }
 case 'tool-lchistory-unsafe':{
  click('[data-act=edit][data-id=today]');set('#e-note','Linked receipt changed');act('save');await sleep(80);
  const i=money().find(x=>x.id==='today');
  res(i?.eh?.length===1&&i.eh[0].safe===false&&i.rc===1,'Linked spend retains view-only edit history',i);
  tool('lchistory');click('#sheet [data-sact=open][data-v=today]');
  res(!$('#sheet [data-sact=restore]')&&$('#sheet').textContent.includes('View only'),'No unsafe restore for receipt-linked spend',$('#sheet').textContent.slice(0,230));break;
 }
 case 'tool-lcmerchant':{
  const ledger=JSON.stringify(money());click('[data-act=edit][data-id=today]');act('lcmerchant');act('new');set('#lc-name','Coffee and co');
  res($('#lc-found').textContent.toLowerCase().includes('pos-coffee house-654321'),'Suggests similar unassigned merchant descriptions',$('#lc-found').textContent);
  act('choose');act('save');await sleep(90);
  const g=settings().x.tools.ledger.merchants[0];
  res(g?.n==='Coffee and co'&&g.aliases.length===2,'Confirmed aliases saved',g);
  res(JSON.stringify(money())===ledger,'Merchant mapping never rewrites ledger entries',prev());
  res($('#sheet').textContent.includes('₹300'),'Merchant totals only matching ordinary spends',$('#sheet').textContent.slice(0,230));
  close();click('[data-tab=home]');click('[data-act=cpsearch]');set('#cp-search','Coffee and co');
  res(document.querySelectorAll('#cp-results [data-sact=result]').length===2,'Universal search finds both descriptions by canonical name',$('#cp-results').textContent.slice(0,240));
  close();log('40','POS-COFFEE HOUSE-654321');await sleep(80);
  res(last().a===40&&last().n.toLowerCase().includes('pos-coffee house')&&$('#view').textContent.includes('Coffee and co'),'New matching description gets canonical display without rewriting',last());
  const saved={app:'till-payday',v:1,at:Date.now(),core:settings(),months:{}};
  Object.keys(__st.files).filter(k=>/^m-.*\.json$/.test(k)).forEach(k=>saved.months[k.slice(2,-5)]=file(k));restore(saved);await sleep(80);
  res(settings().x.tools.ledger.merchants[0].aliases.length===2,'Merchant aliases survive backup and restore',settings().x.tools.ledger.merchants);break;
 }
 case 'tool-lcmerchant-conflict':{
  tool('lcmerchant');act('add');set('#lc-name','Different shop');set('#lc-aliases','POS-COFFEE HOUSE-654321');act('save');
  res($('#s-err').textContent.includes('another merchant'),'Rejects alias owned by another group',$('#s-err').textContent);
  res(settings().x.tools.ledger.merchants.length===1,'No duplicate merchant groups',settings().x.tools.ledger.merchants);break;
 }
 case 'tool-lccash':{
  const count=prev(),ledger=JSON.stringify(money());tool('lccash');
  const h=$('#sheet').textContent;
  res(h.includes('₹1,500')&&h.includes('₹950')&&h.includes('₹750'),'Cash totals and opening balance reconcile',h.slice(0,260));
  res(h.includes('₹100')&&h.includes('₹350')&&h.includes('₹500'),'Oldest-cash estimate shows unallocated earlier payments and withdrawal remainders',h.slice(-950));
  click('#sheet [data-sact=allocation][data-v=atm1]');
  res($('#sheet').textContent.includes('food')&&$('#sheet').textContent.includes('shop')&&$('#sheet').textContent.includes('₹250')&&$('#sheet').textContent.includes('₹400'),'Withdrawal drilldown opens its estimated cash payments',$('#sheet').textContent.slice(0,230));act('back');
  click('#sheet [data-sact=unmatched]');res($('#sheet').textContent.includes('before')&&$('#sheet').textContent.includes('₹100'),'Early unmatched payment remains visible',$('#sheet').textContent.slice(0,200));act('back');
  set('#lc-cash','AED 20');act('compare');res($('#s-err').textContent.includes('valid cash amount'),'Rejects foreign-currency count',$('#s-err').textContent);
  set('#lc-cash','700');act('compare');res($('#sheet-title').textContent==='Less cash than expected'&&$('#sheet').textContent.includes('−₹50'),'Explicit count comparison shows shortage',$('#sheet').textContent.slice(0,230));
  res(settings().cash.base===200,'Comparing does not set cash balance',settings().cash);
  act('confirm');await sleep(100);const c=settings().x.tools.ledger.cash[0];
  res(c?.actual===700&&c.expected===750&&c.spent===950&&c.withdrawn===1500,'Count stores full reconciliation checkpoint',c);
  res(settings().cash.base===700&&prev()===count&&JSON.stringify(money())===ledger,'Confirm sets new cash opening only',settings().cash);
  res($('#sheet').textContent.includes('Previous cash counts'),'Count history visible',$('#sheet-title').textContent);break;
 }
 case 'tool-lccash-first':{
  tool('lccash');res($('#sheet').textContent.includes('Not confirmed'),'No assumed cash balance without opening count',$('#sheet').textContent.slice(0,240));
  set('#lc-cash','0');act('compare');res($('#sheet-title').textContent==='Set opening cash'&&!$('#sheet').textContent.includes('Difference'),'First count does not invent discrepancy',$('#sheet').textContent.slice(0,200));
  act('confirm');await sleep(90);const c=settings().x.tools.ledger.cash[0];
  res(c?.actual===0&&c.expected===null&&settings().cash.base===0,'Zero count is valid and no estimate persisted',c);break;
 }
 case 'tool-cp-home':{
  click('[data-act=cphome]');click('#sheet [data-sact=toggle][data-v=week]');await sleep(100);
  res(settings().x.tools.companion.home.hidden.includes('week'),'Hide setting persisted',settings().x.tools.companion.home);
  click('#sheet [data-sact=down][data-v=shortcuts]');await sleep(90);
  res(settings().x.tools.companion.home.order[0]==='upcoming','Home section reordering stored',settings().x.tools.companion.home);
  act('done');res($('#upcoming').compareDocumentPosition($('#home-short'))&Node.DOCUMENT_POSITION_FOLLOWING,'Home reorders without hiding log',!!$('#q-go'));
  click('[data-act=cphome]');act('reset');act('done');res(settings().x.tools.companion.home.hidden.length===0&&settings().x.tools.companion.home.order[0]==='shortcuts','Reset layout',settings().x.tools.companion.home);break;
 }
 case 'tool-cp-returns':{
  tool('cpreturns');act('add');set('#cp-name','Amazon headphones');set('#cp-date','2026-12-12');act('save');await sleep(120);
  const r=settings().x.tools.companion.returns[0];
  res(r?.n==='Amazon headphones'&&r.d==='2026-12-12','Return deadline stored',r);
  res(window.__st.status.includes('2026-12-10|r|Check return deadlines|0')&&!window.__st.status.includes('Amazon headphones'),'Generic reminder two days early',window.__st.status.includes('Check return deadlines'));
  act('toggle');await sleep(90);res(settings().x.tools.companion.returns[0].done&&!window.__st.status.includes('Check return deadlines'),'Closing return clears reminder',settings().x.tools.companion.returns[0].done);
  res(prev()===orig,'Return tracker never creates spend',prev());break;
 }
 case 'tool-cp-claims':{
  tool('cpclaims');act('add');set('#cp-name','Office taxi');set('#cp-amount','500');set('#cp-received','AED 50');act('save');
  res(!!$('#s-err')?.textContent,'Reject foreign currency', $('#s-err')?.textContent);
  set('#cp-received','AED 20+30');$('#cp-received').focus();$('#cp-received').blur();act('save');
  res($('#cp-received')?.value==='AED 20+30'&&!!$('#s-err')?.textContent,'Claim calculator preserves foreign currency for validation');
  set('#cp-received','nonsense');act('save');res(!!$('#s-err')?.textContent,'Reject invalid received amount',$('#s-err')?.textContent);
  set('#cp-received','600');act('save');res(!!$('#s-err')?.textContent,'Reject overpayment',$('#s-err')?.textContent);
  set('#cp-received','150');set('#cp-date','2026-12-10');click('#cp-submitted');act('save');await sleep(100);
  const r=settings().x.tools.companion.claims[0];res(r?.a===500&&r.received===150&&r.submitted,'Partial claim stored',r);
  res($('#sheet').textContent.includes('350')&&window.__st.status.includes('Check pending claims'),'Outstanding amount and reminder',$('#sheet').textContent.slice(0,200));
  act('edit');set('#cp-received','500');act('save');await sleep(100);
  res(settings().x.tools.companion.claims[0].received===500&&!window.__st.status.includes('Check pending claims'),'Receipt completes claim',settings().x.tools.companion.claims[0]);
  res(prev()===orig,'Claims never add or change transactions',prev());break;
 }
 case 'tool-cp-calendar':{
  tool('cpcalendar');res($('#sheet').textContent.includes('Headphones')&&$('#sheet').textContent.includes('Office claim')&&$('#sheet').textContent.includes('Payday'),'Calendar includes reminders and salary',$('#sheet').textContent.slice(0,320));
  act('next');res($('#sheet').textContent.includes('January 2027')&&!$('#sheet').textContent.includes('Headphones'),'Next month excludes earlier reminders',$('#sheet').textContent.slice(0,150));
  act('prev');const r=[...document.querySelectorAll('#sheet [data-sact=event]')].find(b=>b.textContent.includes('Headphones'));r.click();res($('#cp-name')?.value==='Headphones','Calendar opens linked return',$('#cp-name')?.value);break;
 }
 case 'tool-cp-inflation':{
  tool('cpinflation');const h=$('#sheet').textContent;
  res(h.includes('+20.0%')&&h.includes('1 / 2')&&h.includes('Milk'),'Comparable same-window unit price change',h.slice(0,340));
  act('item');set('#pb-u','packet');act('save');res($('#s-err')?.textContent.includes('different unit'),'Reject silently changing historical price unit',$('#s-err')?.textContent);break;
 }
 case 'tool-cp-search':{
  click('[data-act=cpsearch]');set('#cp-search','bus');res($('#cp-results').textContent.includes('Bus'),'Find existing transaction',$('#cp-results').textContent.slice(0,180));
  set('#cp-search','purchase impact');res($('#cp-results').textContent.includes('Purchase impact'),'Find existing tool',$('#cp-results').textContent.slice(0,180));
  act('result');res($('#sheet-title').textContent==='Purchase impact','Search opens existing tool',$('#sheet-title').textContent);break;
 }
 case 'tool-cp-backup':{
  const old=JSON.stringify(window.__st.files);window.__nv.importText=JSON.stringify(valid());window.TP.onImport();
  act('health');res($('#sheet-title').textContent==='Backup health check'&&$('#sheet').textContent.includes('No changes were made'),'Dry-run backup check',$('#sheet').textContent.slice(0,220));
  res(JSON.stringify(window.__st.files)===old,'Backup check never writes storage',prev());break;
 }
 case 'tool-home-log':{
  const down=()=>{window.scrollTo(0,180);return window.scrollY>0};
  const atTop=()=>window.scrollY===0 && $('.hero-num').getBoundingClientRect().top>=0;
  const enter=()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  set('#q-amt','40+5');$('#q-amt').focus();
  res(down(),'Start with Home scrolled down and the amount focused');
  enter();await sleep(80);
  res(atTop()&&$('#spend-editor').hidden&&prev()===orig+1&&summary()==='₹355','Keyboard save returns to the updated balance',scrollY);
  click('#toast button');
  res(prev()===orig&&summary()===balance,'Undo still restores the original balance');
  click('[data-act=entry]');set('#q-note','tea 20 and bus 30');$('#q-note').focus();
  res(down(),'Scroll down before logging two spends');
  click('#q-go');await sleep(80);
  res(atTop()&&prev()===orig+2&&summary()==='₹350','One tap on a multi-spend note returns to the top',scrollY);
  set('#q-amt','37');set('#q-note','Lunch');down();click('#q-other-day');
  res(window.scrollY>0&&prev()===orig+2,'Opening the date form does not move Home');
  act('save');await sleep(80);
  res(atTop()&&prev()===orig+3&&last().a===37,'Saving a dated spend returns to the top',scrollY);
  down();click('#view [data-act=edit][data-id=today]');set('#e-amt','95');act('save');await sleep(80);
  res(window.scrollY>0&&prev()===orig+3&&money().some(i=>i.id==='today'&&i.a===95),'Editing an existing spend keeps the current position',scrollY);
  break;
 }
 case 'tool-home-failure':{
  const save=TPNative.save;
  set('#q-amt','0');window.scrollTo(0,150);click('#q-go');
  res(scrollY>0&&prev()===orig&&!$('#spend-editor').hidden,'Invalid amount keeps the editor in view');
  rejectMonth();set('#q-amt','51');window.scrollTo(0,160);click('#q-go');await sleep(80);
  res(scrollY>0&&prev()===orig&&$('#q-amt').value==='51','Failed write keeps the scroll position and draft');
  TPNative.save=save;click('#q-go');await sleep(80);
  res(scrollY===0&&prev()===orig+1&&last().a===51,'Retry saves once and returns to the top');
  break;
 }
 case 'tool-home-other':{
  window.scrollTo(0,160);click('[data-nav=ask]');set('#c-in','tea 20');act('send');close();await sleep(80);
  res(scrollY===0&&prev()===orig+1&&last().a===20,'A spend entered through Ask returns Home to the balance');
  click('[data-tab=spends]');await sleep(90);
  window.scrollTo(0,160);click('[data-act=addpast]');set('#e-amt','35');act('save');await sleep(80);
  res(scrollY>0&&location.hash==='#spends'&&prev()===orig+2,'A spend saved in Spends does not move that tab',scrollY);
  break;
 }
 case 'tool-card-exhausted':{
  click('[data-act=entry]');set('#q-note','Dinner');
  res(!$('#q-hint').innerText.includes('Cashback card'),'An exhausted keyword rule stays hidden before an amount is entered');
  for(const typed of [false,true]){
    set('#q-amt',typed?'':'1000');set('#q-note',typed?'Dinner 1000':'Dinner');
    const hint=$('#q-hint').innerText;
    res(hint.includes('Everyday card')&&hint.includes('₹20')&&!hint.includes('Cashback card'),'Home skips exhausted card for '+(typed?'a typed spend':'an amount'),hint);
    if(!$('#q-hint [data-act=btcard]'))continue;
    click('#q-hint [data-act=btcard]');
    const best=$('#bt-ranks .bt-box').innerText;
    res($('#bt-purchase').value==='1000'&&best.includes('Everyday card')&&best.includes('₹20')&&!!$('#bt-ranks .bt-box .bt-good')&&prev()===orig,'Optimiser agrees with Home without posting',best);
    close();
  }
  click('#q-pay [data-m=card]');
  res($('#q-pay [data-k=c3]')?.getAttribute('aria-pressed')==='true','Choosing Card uses the same suggestion when none is selected');
  click('#q-pay [data-k=c1]');set('#q-amt','250');
  res($('#q-pay [data-k=c1]')?.getAttribute('aria-pressed')==='true','An explicit card choice is preserved');
  break;
 }
 case 'tool-receipt-travel':{
  const scan=raw=>{click('.home-actions [data-act=btreceipt]');set('#rc-text',raw);act('review')};
  window.scrollTo(0,150);scan('Market\nTOTAL ₹50');
  res($('#rc-total').value==='50'&&$('#rc-total').closest('.field').innerText.includes('₹'),'An INR receipt is reviewed in rupees in AED mode');
  act('next');
  res($('#e-amt')?.value==='50'&&prev()===orig,'INR 50 is ready for review without conversion');
  if($('#e-amt'))act('save');else close();
  await sleep(80);
  res(scrollY===0&&prev()===orig+1&&last().a===50&&!last().fx&&settings().x.tools.travel==='AED','Saving keeps ₹50, returns Home to the top and leaves AED active',last().a);
  scan('TOTAL 50INR');
  res($('#rc-total').value==='50'&&$('#rc-total').closest('.field').innerText.includes('₹'),'A currency attached after the amount is recognised');
  close();scan('TOTAL ₹1 250.00');
  res($('#rc-total').value==='1250','Grouped rupees stay whole in AED mode');
  close();scan('TOTAL 12 34');
  res(!$('#rc-total').value&&!!$('#rc-confirm-unit'),'Invalid total needs manual review');
  close();scan('Milk INR 50\nTOTAL 50');
  res(!$('#rc-total').value&&$('#rc-confirm-unit')?.innerText.includes('AED'),'Check an unlabelled total if the items use another unit');
  close();scan('TOTAL AED 50');set('#rc-total','₹50');act('next');
  res(!!$('#rc-total')&&!!$('#s-err')?.textContent,'Pasting rupees into the AED field cannot apply the travel rate');
  if(!$('#rc-total')){close();scan('TOTAL AED 50');}
  set('#rc-total','50');act('next');
  res($('#e-amt')?.value==='1150','AED 50 at 23 still converts to ₹1,150');
  set('#e-fa','₹50');act('save');
  res(prev()===orig+1&&!!$('#s-err')?.textContent,'Spend editor refuses rupees in the AED field');
  set('#e-fa','50');set('#e-fr','2.3.5');act('save');
  res(prev()===orig+1&&!!$('#s-err')?.textContent,'Invalid rate cannot save a stale converted amount');
  set('#e-fr','23');
  act('save');res(last().a===1150&&last().fx==='AED 50','Store the converted amount and the source currency once');
  break;
 }
 case 'tool-recovery':{
  log('500.01');
  tool('btrecover');
  res($('#bt-days').children.length===3,'Recovery offers 3, 5 and 7 days');
  act('apply');
  const p=settings().x.tools;
  res(__st.status.includes('planned=2026-12-11|466.66')&&__st.status.includes('standard=500'),'Send upcoming limits and fallback to widget');
  res(JSON.stringify(p.cuts)===JSON.stringify({'2026-12-11':33.34,'2026-12-12':33.34,'2026-12-13':33.33}),'Recovery splits the exact overage starting tomorrow',p.cuts);
  tool('btweek');res($('#sheet-body').textContent.includes('stop recovery'),'Flexible schedule cannot overwrite recovery');
  act('recover');act('stop');res(!Object.keys(settings().x.tools.cuts).length,'Recovery can be stopped');
  break;
 }
 case 'tool-recovery-empty':{
  tool('btrecover');
  const amount=$('#sheet-body .bt-box .bt-line:nth-child(2) strong').innerText;
  res(amount==='₹0','An empty day or unconfirmed purchase earns no recovery credit',amount);break;
 }
 case 'tool-recorded':{
  tool('btrecover');
  res($('#sheet-body').innerText.includes('₹30') && !$('#sheet-body').innerText.includes('₹60'),
      'Recovery includes a check-in and a logged day, skipping the missing date',$('#sheet-body').innerText);
  break;
 }
 case 'tool-limits':{
  tool('btweek');set('#bt-weekend','2000');
  res($('#bt-week-save').disabled,'Reject impossible weekend amount');
  set('#bt-weekend','650.01');act('save');
  const limits=settings().x.tools.flexible;
  res(limits['2026-12-12']===650.01&&limits['2026-12-10']<500&&!limits['2027-01-01'],'Flexible limits end at payday',limits);
  res(Object.keys(limits).length===22&&Object.values(limits).reduce((a,b)=>a+Math.round(b*100),0)===1100000,'Preserve total in minor units');
  click('[data-tab=spends]');click('[data-seg=month]');
  res(!!$('#view path.cline'),'The monthly chart uses day-specific limits');
  click('[data-tab=home]');click('[data-act=limit]');set('#l-amt','510');act('save');
  res(Object.keys(settings().x.tools.flexible).length===0,'Manual limit replaces schedule');break;
 }
 case 'tool-delay':{
  const before=settings().payday;tool('btdelay');
  const a=$('#bt-delay-out').innerText;click('#bt-delay [data-v="15"]');
  res($('#bt-delay-out').innerText!==a&&!!$('#bt-delay-out svg')&&settings().payday===before,'Simulate a salary delay without changing payday',$('#bt-delay-out').innerText);
  break;
 }
 case 'tool-card':{
  tool('btcard');set('#bt-purchase','1000');act('rule');set('#bt-percent','120');act('save');
  res(!!$('#s-err').textContent,'Block invalid reward rates');
  set('#bt-percent','5');set('#bt-cap','30');act('save');
  res($('#bt-ranks').innerText.includes('₹20')&&$('#bt-ranks').innerText.includes('Best estimated reward'),'Cap includes 10 already earned on purchases this month',$('#bt-ranks').innerText);
  close();click('[data-tab=home]');click('[data-act=entry]');set('#q-amt','1000');
  res($('#q-hint').innerText.includes('₹20') && prev()===orig,'Entry shows the same capped reward without posting');
  click('#q-hint [data-act=btcard]');
  res($('#bt-purchase').value==='1000' && $('#bt-ranks').innerText.includes('₹20'),'Compare directly from entry');
  act('rule');act('drop');res(settings().x.tools.rewards.length===0,'Remove rule');break;
 }
 case 'tool-refund':{
  tool('btrefunds');act('add');set('#bt-merchant','Store');set('#bt-return','123.50');set('#bt-date','2026-12-09');act('save');
  res($('#sheet-body').innerText.includes('Overdue')&&prev()===orig,'Overdue refund does not alter ledger');
  close();click('[data-tab=home]');res(!!$('#view [data-act=btrefunds]'),'Home reminder is visible when due');
  res(__st.status.includes('evt=2026-12-09|r|Check pending refunds|0'),'Reminder reaches the phone without refund details');
  click('#view [data-act=btrefunds]');act('toggle');close();
  res(!__st.status.includes('|r|Check pending refunds|')&&!$('#view [data-act=btrefunds]')&&settings().x.tools.returns[0].done&&prev()===orig,'Receiving reminder never double credits the bank');break;
 }
 case 'tool-detect':{
  tool('btdetect');
  res(!$('#sheet-body [data-sact=review]') && $('#sheet-body').innerText.includes('1/28'),'No false increase when earlier weeks are missing');
  close();click('[data-tab=home]');log('3500','Dinner');tool('btdetect');
  res(!$('#sheet-body [data-sact=review]')&&$('#sheet-body').innerText.includes('Log more days'),'One recorded day cannot establish a zero weekly baseline');
  break;
 }
 case 'tool-detect-six':
 case 'tool-detect-week':{
  log('3500','Dinner');tool('btdetect');
  if(name==='tool-detect-six'){
    res($('#sheet-body').innerText.includes('6/28')&&!$('#sheet-body [data-sact=review]'),'Wait for seven recorded days');break;
  }
  res($('#sheet-body').innerText.includes('7/28')&&$('#sheet-body').innerText.includes('+₹3,250'),'Seven recorded dates count as one week and missing days stay out of the average',$('#sheet-body').innerText);
  res($('#sheet-body').innerText.includes('Largest spend')&&$('#sheet-body').innerText.includes('Dinner'),'Drill into the transaction behind an increase',$('#sheet-body').innerText);
  act('review');res(!!$('#e-amt')&&prev()===orig+1,'Drill-down opens the existing expense');break;
 }
 case 'tool-reconcile':{
  tool('btcheck');const k=$('#bt-bank').value,b=settings().accts[k].b;
  set('#bt-actual','AED 20+30');res($('#bt-confirm').disabled,'Reconcile refuses a different currency');
  set('#bt-actual',String(b));res($('#bt-confirm').disabled,'No adjustment for matching balance');
  set('#bt-actual',String(b+50));
  res($('#bt-gap').textContent.includes('Missing credit')&&settings().accts[k].b===b,'Show a difference without changing balances');
  act('confirm');res(settings().accts[k].b===b+50&&prev()===orig,'Confirm the balance without a new spend');
  click('#toast button');res(settings().accts[k].b===b,'Undo reconciliation');break;
 }
 case 'tool-round':{
  log(183);const start=settings().goals[0].saved;
  tool('btround');set('#bt-step','100');
  res($('#bt-sum').innerText.includes('₹67')&&$('#bt-sum').innerText.includes('₹17')&&settings().goals[0].saved===start,'183 rounds up by 17 only after confirmation',$('#bt-sum').innerText);
  act('record');res(settings().goals[0].saved===start+67&&prev()===orig+1,'Record both ₹50 and ₹17 without additional expenses');
  tool('btround');res($('#bt-round').disabled,'No double counting');break;
 }
 case 'tool-travel':{
  tool('bttravel');set('#bt-cur','OMR');set('#bt-rate','200');act('save');click('[data-tab=home]');
  set('#q-amt','USD 20');click('#q-go');res(prev()===orig&&$('#q-preview').hidden,'Reject a different currency while travelling');
  set('#q-amt','1.001+0.002');res($('#q-cost').textContent==='₹200.6','Convert after source precision',$('#q-cost').textContent);
  res($('#spend-editor .calc-o')?.textContent.replace(/\s/g,'')==='=OMR1.003','Calculator preview shows the unconverted OMR amount');
  click('#q-go');res(last().a===200.6&&last().fx==='OMR 1.003'&&settings().cur==='INR','Keep source amount and home currency',last());
  res($('#q-amt').value===''&&$('#q-preview').hidden,'Leaving a calculator expression cannot refill an already logged draft');
  click('[data-act=entry]');click('[data-act=bttravel]');act('stop');res(!$('.bt-travel')&&!settings().x.tools.travel,'End travel mode',$('#sheet-body').innerText.slice(-90));break;
 }
 case 'tool-receipt':{
  tool('btreceipt');
  for (const raw of ['TOTAL USD 50','TOTAL 1,50','TOTAL 50 AED']) {
    set('#rc-text',raw);act('review');
    res($('#rc-total').value==='' && $('#rc-confirm-unit').innerText.includes('INR') && prev()===orig, 'Ask for confirmation of '+raw);
    act('text');
  }
  set('#rc-text','SUNRISE MARKET\n09/12/2026\nTea 76.00\nSub Total 76.00\nGST 7.50\nGRAND TOTAL INR 83.50\nCash 100.00');act('review');
  res($('#rc-name').value==='SUNRISE MARKET'&&$('#rc-day').value==='2026-12-09'&&$('#rc-total').value==='83.5'&&document.querySelectorAll('#sheet details .bt-line').length===1,'Extract merchant, date, items and grand total without cash tendered',$('#sheet-body').innerText);
  set('#rc-total','84');act('next');
  res($('#e-amt').value==='84'&&$('#e-date').value==='2026-12-09'&&prev()===orig,'Corrected receipt awaits final save');
  act('save');res(prev()===orig+1&&last().a===84,'One receipt creates one spend',last());break;
 }
 case 'tool-ocr':{
  tool('btreceipt');
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=480;
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,960,480);ctx.fillStyle='black';ctx.font='48px monospace';
  ['SUNRISE MARKET','09/12/2026','Milk     48.00','Tea      35.50','TOTAL    83.50'].forEach((text,i)=>ctx.fillText(text,48,75+75*i));
  __st.files['ph-receipt']=canvas.toDataURL('image/png');window.TP.onPhoto('receipt',true);
  for(let n=0;n<200&&!$('#rc-total')&&$('#rc-review')?.disabled;n++)await sleep(100);
  res(!__st.files['ph-receipt']&&prev()===orig,'Temporary receipt removed and scan never saves');
  res($('#rc-total')?.value==='83.5'&&$('#rc-name')?.value==='SUNRISE MARKET','Bundled offline OCR reads generated receipt',$('#sheet-body').innerText);break;
 }
 case 'tool-gesture':{
  const swipe=(t,l,r)=>{touch(t,'touchstart',l);touch(t,'touchmove',(l+r)/2);touch(t,'touchend',r)};
  await hold('.daily .hero-num');res($('#sheet-title').textContent==='Daily breakdown','Hold balance for daily breakdown');close();
  click('[data-tab=spends]');const row=$('button.row[data-act=edit][data-id=today]');
  swipe(row,270,100);await sleep(120);res(location.hash==='#bills'&&$('#sheet').hidden&&prev()===orig,'A sideways swipe on a spend changes tab and opens nothing');
  click('[data-tab=spends]');await sleep(120);await hold('button.row[data-act=edit][data-id=today]');
  res(!!$('#qk-what')&&!!$('#sheet [data-sact=del]')&&prev()===orig,'Holding a spend shows edit and delete without deleting');act('track');
  res($('#bt-return').value==='100','Refund prefills from spend');close();
  click('[data-seg=month]');await sleep(180);swipe($('#view .chart')||$('#view .donut'),90,265);
  res($('.month-nav h1')?.textContent.includes('November'),'Swipe monthly chart goes back a month',$('#view').innerText.slice(0,90));
  window.scrollTo(0,280);const tab=$('[data-tab=spends]');
  for(let n=1;n<=2;n++)tab.dispatchEvent(new MouseEvent('click',{detail:n,cancelable:true,bubbles:true}));
  res(window.scrollY===0&&!!$('.month-nav h1'),'Double tap scrolls to top while preserving month');
  break;
 }
 case 'tool-launch':{
  __st.action='more';await sleep(550);
  res(!!$('#launch [data-launch=receipt]')&&!!$('#launch [data-launch=ask]'),'Android quick actions include receipts and Ask');
  click('#launch [data-launch=receipt]');res(!!$('#rc-text'),'Receipt shortcut opens scanner');break;
 }

 case 'preview':{
  const before=JSON.stringify(__st.files);
  res($('#q-preview').hidden,'Empty draft has no preview');
  set('#q-amt','40+10.25');
  res(!$('#q-preview').hidden&&$('#q-cost').textContent==='₹50.25'&&$('#q-left').textContent==='₹349.75','Show the sum and what the active daily limit leaves',$('#q-preview').innerText);
  res($('#q-cycle b').textContent==='₹749.75','Use daily money since the plan began, excluding held payments and bills',$('#q-cycle').innerText);
  set('#q-amt','400');
  res($('#q-day').innerText.includes('₹0 left today')&&!$('#q-day').classList.contains('short'),'Exact limit is not over',$('#q-day').innerText);
  set('#q-amt','400.01');
  res($('#q-day').innerText.includes('₹0.01 over today')&&!$('#q-cycle').classList.contains('short'),'Daily overage and payday budget are independent',$('#q-preview').innerText);
  set('#q-amt','825');
  res($('#q-cycle').innerText.includes('Short until payday by ₹25')&&$('#q-meter i').style.transform==='scaleX(1)','Show the shortfall and cap the meter',$('#q-preview').innerText);
  for(const value of ['10/0','40-90','0','']){set('#q-amt',value);res($('#q-preview').hidden,'No stale preview for '+JSON.stringify(value));}
  res(summary()===balance&&JSON.stringify(__st.files)===before,'Typing leaves saved data and the real balance alone');
  set('#q-amt','175');const after=$('#q-left').textContent;
  click('#q-go');res(prev()===orig+1&&summary()===after&&$('#q-preview').hidden,'Log once, matching the preview',summary());
  click('#toast button');res(summary()===balance&&prev()===orig,'Undo still works after a preview');break;
 }
 case 'preview-notes':{
  set('#q-note','chai 20 cash');
  res($('#q-left').textContent==='₹380'&&!$('#q-other-day').hidden,'Preview a single parsed note',$('#q-preview').innerText);
  set('#q-note','tea 20 and bus 30');
  res($('#q-cost').textContent==='₹50'&&$('#q-left').textContent==='₹350'&&$('#q-other-day').hidden,'Sum multiple spends without offering a single date editor',$('#q-preview').innerText);
  for(const note of ['tea 20 yesterday','can I afford 300?','lunch USD 20']){
    set('#q-note',note);res($('#q-preview').hidden,'Skip past dates, questions and missing rates for '+note,$('#q-smart').innerText);
  }
  res(prev()===orig,'Reading notes never logs them');break;
 }
 case 'preview-date':{
  click('#q-pay [data-m=wallet]');set('#q-amt','40+5');set('#q-note','Lunch');click('#q-other-day');
  res(prev()===orig&&$('#e-date').value==='2026-12-09'&&$('#e-amt').value==='45'&&$('#e-note').value==='Lunch','Another day opens a prefilled form without saving');
  click('.sheet-head .x');
  res(prev()===orig&&!$('#q-preview').hidden&&$('#q-note').value==='Lunch','Closing keeps the draft');
  click('#q-other-day');click('#sheet [data-sact=save]');
  res(prev()===orig+1&&last().d==='2026-12-09'&&last().k==='w1'&&last().a===45&&summary()===balance&&$('#q-preview').hidden,'Save yesterday once with the selected wallet and leave today alone',last());break;
 }
 case 'preview-private':
  set('#q-amt','25');click('#bar-hide');
  res($('#q-preview').hidden&&!$('#q-preview').textContent.includes('₹')&&!$('#q-meter i').style.transform,'Hiding amounts removes the projection and meter');
  click('#bar-hide');res(!$('#q-preview').hidden&&$('#q-left').textContent==='₹375','Reveal recalculates the draft');break;
 case 'preview-omr':
  set('#q-amt','399.999');res($('#q-left').textContent.replace(/\s/g,'')==='OMR0.001','Keep all three decimal places in OMR',$('#q-left').textContent);break;
 case 'preview-no-plan':
  set('#q-amt','125');res(!$('#q-preview').hidden&&$('#q-cycle').hidden&&$('#q-left').textContent==='₹375','Without a plan use the daily limit alone',$('#q-preview').innerText);break;
 case 'preview-tight':
  set('#q-amt','300');
  res($('#q-day').innerText.includes('₹100 left today')&&$('#q-cycle').innerText.includes('Short until payday by ₹50'),'A payday shortfall can occur inside the daily limit',$('#q-preview').innerText);break;
 case 'preview-fx':
  set('#q-note','lunch USD 3');
  res(!$('#q-preview').hidden&&$('#q-other-day').hidden&&$('#q-left').textContent==='₹145','A known rate uses home currency without dropping the foreign currency in the date editor',$('#q-preview').innerText);
  click('#q-go');res(last().a===255&&!!last().fx&&summary()==='₹145','The converted spend matches its preview',[last().a,last().fx,summary()]);break;
 case 'preview-paused':
  set('#q-amt','40');res(!$('#storage-warning').hidden&&$('#q-preview').hidden,'Do not show a projection from incomplete files');break;
 case 'damaged-restore':{
    const fileName='m-2026-11.json',old=__st.files[fileName];
    window.__nv.importText=JSON.stringify(valid());window.TP.onImport();
    res(!$('#storage-warning').hidden&&$('#sheet-body').textContent.includes('November 2026')&&__st.files[fileName]===old,
        'Show unreadable months before replacing them',$('#storage-warning').hidden);
    click('#sheet [data-sact=go]');
    res(file(fileName).items.length===0&&$('#storage-warning').hidden&&prev()===1,'Confirmed restore clears the broken file',prev());break;
 }
 case 'invalid-backups':
  // 1.47: a file damaged in its outline is refused. An entry the app could never show is left out and counted first.
  for(const [label,change] of [
   ['unknown version',x=>x.v=55],
   ['bad core',x=>x.core.cards='damaged'],
   ['unknown core',x=>x.core={unrelated:true}],
   ['invalid month key',x=>{x.months['2026-13']=x.months['2026-12'];delete x.months['2026-12']}]
  ]){
    const x=valid();change(x);restore(x);
    res(prev()===orig&&settings().daily!==900&&$('#sheet').hidden,'Reject '+label,[prev(),notice()]);
  }
  for(const [label,change] of [
   ['duplicate',x=>x.months['2026-12'].items.push({...x.months['2026-12'].items[0]})],
   ['calendar date',x=>x.months['2026-12'].items.push({...x.months['2026-12'].items[0],id:'restored2',d:'2026-12-32'})],
   ['bad amount',x=>x.months['2026-12'].items.push({...x.months['2026-12'].items[0],id:'restored3',a:'Infinity'})]
  ]){
    const x=valid();change(x);window.__nv.importText=JSON.stringify(x);window.TP.onImport();
    res(!$('#sheet').hidden&&$('#sheet-body').textContent.includes('1 entry in this file')&&prev()===orig&&settings().daily!==900,'Odd entry is counted before anything is replaced: '+label,[prev(),notice()]);
    click('#sheet [data-close]');
  }
  {const x=valid();x.months['2026-12'].items.push({...x.months['2026-12'].items[0],id:'restored4',d:'2026-11-12'},{...x.months['2026-12'].items[0],id:'restored5',a:0});restore(x);
   res(prev()===1&&file('m-2026-11.json').items.length===1&&file('m-2026-11.json').items[0].id==='restored4','An entry dated in another month goes to that month, and one of no amount is left out',[prev(),file('m-2026-11.json').items.map(i=>i.id)]);}
  break;
 case 'empty-warning':{
    const x=valid();x.months={};window.__nv.importText=JSON.stringify(x);window.TP.onImport();
    res(!$('#sheet').hidden&&$('#sheet-body').textContent.includes('no expenses')&&prev()===orig,'Warn before clearing the entire log',prev());break;
 }
 case 'wallet-second':{
    click('#q-pay [data-m=wallet]');click('#q-pay [data-k=w2]');log('','chai 20');
    res(last().k==='w2'&&readWallet().includes('640'),'Selected second wallet is preserved',last().k);break;
 }
 case 'save-retry':{
    const save=TPNative.save;rejectMonth();log('83','Juice');
    res($('#q-amt').value==='83'&&$('#q-note').value==='Juice'&&prev()===orig,'Failed log keeps the draft',prev());
    TPNative.save=save;click('#q-go');res(prev()===orig+1&&last().a===83,'Retry creates a single spend',prev());break;
 }
 case 'widget-replay':{
    const save=TPNative.save;rejectMonth();window.__st.quick=[Date.now(),18,'travel','cash','','Bus'].join('|');TP.onAction();
    TPNative.save=save;TP.onAction();TP.onAction();
    res(prev()===orig+1&&last().a===18&&!__st.quick,'Failed widget pickup is retried only once',prev());break;
 }
 case 'amount-groups':{
    for(const [value,expected] of [['1,200-200',1000],['1,00,000',100000],['3*2.5',7.5],['12+',12],['500/-',500],['12++3',null],['1,,2',null],['3**4',null]]){   // 1.47: a sum left unfinished is the amount typed so far, as it was before 1.47
      const n=prev();log(value,'Tea 60');const got=n===prev()?null:last().a;
      res(got===expected,'Grouped or incomplete input '+value,got);
      if(n!==prev()) click('#toast button');
    }break;
 }
 case 'restore-cancel':
  window.__nv.importText=JSON.stringify(valid());window.TP.onImport();click('#sheet [data-close]');
  res(prev()===orig&&settings().daily!==900&&balance===summary(),'Cancel restore keeps all entries and settings',[prev(),summary()]);break;
 case 'restore-syntax':
  window.__nv.importText='{"app":"till-payday","core":';window.TP.onImport();
  res(prev()===orig&&$('#sheet').hidden&&notice().includes('backup'),'Syntactically broken JSON is rejected',[prev(),notice()]);break;
 case 'wallet-again':
  click('[data-act=entry]');window.scrollTo(0,150);
  res(scrollY>0,'Log again starts below the balance');
  click('#q-again [data-act=again]');await sleep(80);
  res(scrollY===0,'Log again returns to the top');
  {const i=last(),w=readWallet();res(prev()===orig+1&&i.k==='w1'&&w.includes('620'),'One tap on Log again keeps wallet',[i.k,w])}break;
 case 'wallet-yesterday':
  click('#q-pay [data-m=wallet]');set('#q-amt','20');await hold('#q-go');click('#sheet [data-sact=save]');
  {const i=last(),w=readWallet();res(prev()===orig+1&&i.k==='w1'&&w.includes('620')&&i.d==='2026-12-09','Backdating from Home keeps wallet',[i.k,i.d,w])}break;
 case 'amounts':
  for(const [value,expected] of [['45+5',50],['100-25',75],['20+8*5',60],['12/4',3],['10/0',null],['25-50',null],['-100',null],['1.2.3',null],['42',42],['0',null]]){
   const n=prev();$('#q-amt').focus();set('#q-amt',value);$('#q-note').focus();set('#q-note','Coffee');click('#q-go');const got=prev()===n?null:last().a;
   res(got===expected,'Amount '+value+' should '+(expected===null?'be rejected':'equal '+expected),got);
   if(prev()>n&&$('#toast button'))click('#toast button');
  }break;
 case 'wallet-basic':case 'wallet-note':
  click('#q-pay [data-m=wallet]');
  if(name==='wallet-basic')log('20');else log('','chai 20');
  {const item=last(),w=readWallet();res(prev()===orig+1&&item.m==='wallet'&&item.k==='w1'&&w.includes('620'),'Wallet 640 minus 20 = 620',[item.m,item.k,w])}break;
 case 'wallet-repeat':
  click('[data-tab=plan]');click('[data-act=repeats]');click('#sheet [data-sact=add]');set('#rp-n','Tea');set('#rp-a','20');click('#rp-pay [data-m=wallet]');click('#sheet [data-sact=save]');
  {const r=settings().x.rep.slice(-1)[0],i=last();click('.sheet-head .x');const w=readWallet();res(r.k==='w1'&&i.k==='w1'&&w.includes('620'),'Repeating spend keeps selected wallet',[r.m,r.k,i.k,w])}break;
 case 'wallet-widget':
  {const str=window.__st.status.split('\n').find(v=>v.startsWith('quick=')).slice(6).split(';').map(x=>x.split('|')).find(x=>x[3]==='wallet');
  if(!str)throw Error('Missing simulated widget entry');
  const [n,a,c,m,k]=str;window.__st.quick=[Date.now(),a,c,m,k,n].join('|');TP.onAction();
  const i=last(),w=readWallet();res(k==='w1'&&i.k==='w1'&&w.includes('620'),'Widget round trip preserves wallet',[str,i.k,w])}break;
 case 'write-denied':case 'throw-save':
  rejectMonth(name==='throw-save');log('89');res(!notice().includes('Logged')&&prev()===orig&&balance===summary(),'Failed save never claims success or changes balance',[notice(),orig,prev(),balance,summary()]);break;
 case 'restore-missing-months':
  {const x=valid();delete x.months;window.__nv.importText=JSON.stringify(x);window.TP.onImport();
  res(!$('#sheet').hidden&&$('#sheet-body').textContent.includes('no expenses')&&prev()===orig&&settings().daily!==900,'A backup with no months warns before it clears the log',[orig,prev(),notice()])}break;
 case 'restore-invalid-month':
  {const x=valid();x.months['2026-12']={items:'incomplete'};
  restore(x);res(prev()===orig&&settings().daily!==900,'Invalid backup cannot replace existing data',[orig,prev(),notice()])}break;
 case 'restore-partial-write':
  rejectMonth();restore(valid());res((prev()===1&&last().id==='restored1')||(prev()===orig&&settings().daily!==900&&!notice().includes('Backup restored')),'Restore commits fully or preserves existing ledger',[settings().daily,orig,prev(),notice()]);break;
 case 'baseline-restore':
  restore(valid());res(prev()===1&&last().id==='restored1'&&settings().daily===900,'Valid full restore',[prev(),summary()]);break;
 case 'restore-preferences':
  {const x=valid();Object.assign(x.core,{lang:'ml',tz:2,hide:1});restore(x);
  res(settings().hide===1&&summary().includes('•••')&&$('#bar-hide').getAttribute('aria-pressed')==='true','Restore applies hidden amounts immediately',[settings().hide,summary(),$('#bar-hide').getAttribute('aria-pressed')]);
  res(settings().lang==='ml'&&document.documentElement.lang==='ml'&&document.documentElement.style.zoom==='1.25','Restore applies language and size immediately',[settings().lang,document.documentElement.lang,document.documentElement.style.zoom])}break;
 case 'damaged-month':
  {const f='m-2026-12.json',prior=__st.files[f];log('31');res(__st.files[f]===prior||Object.values(__st.files).includes(prior),'Unreadable month is protected or quarantined',[prior.length,__st.files[f].length,notice()])}break;
 case 'repeat-retry':
  {const v=money().filter(i=>i.rp==='milk'&&i.d==='2026-12-10');res(v.length===1,'A restart after writing the month but before updating the repeat marker is idempotent',v.map(i=>[i.n,i.d,i.a]))}break;
 case 'widget-retry':
  rejectMonth();window.__st.quick=[Date.now(),18,'travel','cash','','Bus'].join('|');TP.onAction();
  res(prev()>orig||__st.quick.length>0,'Widget log remains queued when persistence fails',[orig,prev(),__st.quick,notice()]);break;
 case 'hold-log':
  set('#q-amt','39');await hold('#q-go');
  res(prev()===orig&&$('#e-amt')?.value==='39'&&$('#e-date')?.value==='2026-12-09','Hold Log spend opens yesterday, no auto-save',[prev(),$('#e-amt')?.value,$('#e-date')?.value]);break;
 case 'hold-cancel':
  {const e=$('#q-go');touch(e,'touchstart');touch(e,'touchmove',164);await sleep(560);touch(e,'touchcancel');res($('#sheet').hidden&&prev()===orig,'Moving the finger cancels a hold',prev())}break;
 case 'hold-wallet':
  click('[data-tab=cards]');await hold('[data-act=wallet][data-id=w1]');set('#bq-bal','725');click('#sheet [data-sact=save]');
  res(settings().wallets[0].b===725,'Change wallet from quick sheet',settings().wallets[0].b);click('#toast button');res(settings().wallets[0].b===640,'Undo wallet correction',settings().wallets[0].b);break;
 case 'long-gap':
  {const all=Object.keys(__st.files).filter(k=>/^m-.*json$/.test(k)).flatMap(k=>file(k).items).filter(i=>i.rp==='milk');
  res(all.length===63&&settings().x.rep[0].last==='2026-12-10','Current 62-day lookback plus today after 90 due days', [all.length,all.map(i=>i.d).sort()[0],settings().x.rep[0].last])}break;
 case 'limit-undo':
  log('19');click('#toast button');res(prev()===orig&&summary()===balance,'Undo a saved expense restores count and amount',[orig,prev(),balance,summary()]);break;
 }
 return rows;
}
function fixtureFor(name,source,now){
 const d=JSON.parse(source);Object.assign(d.core,{ver:'1.45',lang:'en',tz:0,hide:0,auto:{on:0,asked:1},nf:{on:0,asked:1}});d.core.x={...d.core.x,bkAsk:now,s27:1,rep:[]};
 const month=d.months['2026-12'];
 if(name.startsWith('preview')||name.startsWith('tool-')){
  d.core.ver='1.64';d.core.daily=600;d.core.cur=name==='preview-omr'?'OMR':'INR';
  d.core.cycles=name==='preview-no-plan'?{}:{'2026-12-01':{salary:2000,bills:600,savings:300,daily:500,from:'2026-12-05',at:now}};
  if(name==='preview-tight')d.core.cycles['2026-12-01'].savings=850;
  if(name==='preview-fx')d.core.fxr={USD:85};
  const item=(id,date,a,extra={})=>({id,d:'2026-12-'+date,t:now-2000,a,n:'Bus',m:'cash',c:'travel',...extra});
  month.items=[item('old','03',250),item('last','09',200),item('today','10',100),item('bill','10',300,{o:1,x:'bill'}),item('held','10',40,{h:1})];
 }
 if(name.startsWith('tool-outlook-')||name==='tool-landscape-gallery'||name==='tool-landscape-private'){
  Object.assign(d.core,{bills:[],cards:[],goals:[],up:[],salary:0,checkins:{},caps:{},cycles:{'2026-12-01':{salary:5500,bills:0,savings:0,daily:500,from:'2026-12-01',at:now}}});
  d.core.x.tools={smart:{focus:true,suggestions:true},experience:{reduced:true}};
  if(name==='tool-outlook-risk'){
    month.items=[{id:'today',d:'2026-12-10',t:now-1000,a:100,n:'Tea',m:'cash',c:'food'}];
    d.months['2026-11']={items:[]};
    for(let k=1;k<=14;k++){
      const date=new Date(now-k*86400000).toISOString().slice(0,10),key=date.slice(0,7);
      d.months[key].items.push({id:'complete'+k,d:date,t:Date.parse(date+'T12:00:00+05:30'),a:200,n:'Daily expense',m:'cash',c:'food'});
    }
    month.items.push({id:'held-f',d:'2026-12-05',t:now,a:700,n:'Held',m:'upi',c:'food',h:1},{id:'bill-f',d:'2026-12-06',t:now,a:900,n:'Bill',m:'cash',c:'other',o:1,x:'bill'},{id:'future-f',d:'2026-12-25',t:now,a:800,n:'Future',m:'cash',c:'food'});
  }
 }
 if(['tool-smart-focus','tool-smart-payday','tool-smart-budget','tool-smart-quiet'].includes(name)){
  Object.assign(d.core,{bills:[],cards:[],goals:[],up:[],salary:0,cycles:{}});
  d.core.x.tools={smart:{focus:true,suggestions:true}};
  if(name==='tool-smart-focus'){
   d.core.bills=[{id:'smart-bill',name:'Water test bill',amount:450,day:9,paid:{},done:false}];
   d.core.x.tools.companion={returns:[{id:'smart-return',n:'Headphones',d:'2026-12-12',done:false}],claims:[{id:'smart-claim',n:'Office taxi',a:100,received:0,d:'2026-12-06'}]};
  }
  if(name==='tool-smart-payday'){d.core.salary=50000;d.core.payday=12;}
  if(name==='tool-smart-budget')month.items.find(i=>i.id==='today').a=750;
 }
 if(name==='tool-landscape-private'){month.items.find(i=>i.id==='today').a=700;d.core.x.tools.smart.landscape='tea';}
 if(name==='tool-smart-suggestions')d.core.x.pins=['range','shoplist'];
 if(name==='tool-ex-carousel'||name==='tool-ex-home')d.core.x.tools={...d.core.x.tools,experience:{reduced:true}};
 if(name==='tool-ex-recap'){
  d.months['2026-11']={items:[{id:'past-g',d:'2026-11-17',t:now-2000000000,a:200,n:'Past groceries',m:'upi',c:'grocery'}]};
  d.months['2025-06']={items:[{id:'old-year',d:'2025-06-10',t:now-40000000000,a:80,n:'Earlier tea',m:'upi',c:'food'}]};
  month.items.push({id:'future',d:'2026-12-25',t:now,a:9900,n:'Future',m:'upi',c:'travel'});
 }
 if(name==='tool-ex-empty')for(const k of Object.keys(d.months))d.months[k].items=[];
 if(name==='tool-lc-whatsnew')d.core.ver='1.52';
 if(name==='tool-release-upgrade'){d.core.ver='1.59';d.core.x.tools={...d.core.x.tools,smart:{landscape:'coast'}};}
 if(name==='tool-lchistory-unsafe')month.items.find(i=>i.id==='today').rc=1;
 if(name==='tool-lcmerchant'||name==='tool-lcmerchant-conflict'){
  const mk=(id,n,a,extra={})=>({id,d:'2026-12-10',t:now-5000,a,n,w:n,c:'food',m:'upi',...extra});
  month.items=[mk('today','UPI-COFFEE HOUSE-123456',100),mk('second','POS-COFFEE HOUSE-654321',200),
    mk('different','COFFEE HOUSE WAREHOUSE',100),mk('person','UPI-COFFEE HOUSE-123456',50,{pp:'Coffee Person'}),mk('xfer','POS-COFFEE HOUSE-654321',400,{o:1,x:'xfer'})];
  if(name==='tool-lcmerchant-conflict')d.core.x.tools={ledger:{merchants:[{id:'merchant1',n:'Coffee House',aliases:['POS-COFFEE HOUSE-654321']}]}};
 }
 if(name==='tool-lccash'||name==='tool-lccash-first'){
  const at=+new Date('2026-12-07T09:00:00+05:30');
  d.core.cash=name==='tool-lccash'?{at,base:200}:{at:0,base:0};
  const row=(id,date,hh,a,extra={})=>({id,d:date,t:+new Date(date+'T'+hh+':00+05:30'),a,n:id,c:'food',m:'cash',...extra});
  month.items=[row('before','2026-12-07','10:00',300),row('atm1','2026-12-08','09:00',1000,{o:1,x:'atm',m:'bank'}),row('food','2026-12-08','12:00',250),
    row('shop','2026-12-09','13:00',400),row('atm2','2026-12-10','10:00',500,{o:1,x:'atm',m:'bank'}),
    row('backdated','2026-12-06','12:00',70,{t:now-1000}),row('held','2026-12-10','09:00',55,{h:1}),row('refund','2026-12-10','09:00',25,{o:1,x:'refund'}),row('upi','2026-12-10','11:00',50,{m:'upi'})];
 }
 if(name==='tool-cp-calendar'){
  d.core.x.tools={companion:{returns:[{id:'r1',n:'Headphones',d:'2026-12-14'}],claims:[{id:'c1',n:'Office claim',a:500,received:150,d:'2026-12-20'}]}};
 }
 if(name==='tool-cp-inflation')d.core.x.pb=[{id:'milk',n:'Milk',u:'litre',e:[{d:'2026-09-15',p:50},{d:'2026-12-10',p:60}]},{id:'bread',n:'Bread',u:'loaf',e:[{d:'2026-12-10',p:30}]}];
 if(name==='tool-receipt-travel'){
  d.core.fxr={AED:23};d.core.x.tools={travel:'AED'};
 }
 if(name==='tool-money-credit'){
  d.core.cards.push({...d.core.cards[0],id:'c3',last:'9123'});
  d.core.x.cb=[];
  d.core.x.tools={rewards:['c1','c3'].map(card=>({card,rate:5,cap:0,cat:''}))};
  for(const m of ['09','10','11'])d.months['2026-'+m]={items:[]};
  d.months['2026-11'].items=['c1','c3'].map(k=>({id:'payment'+k,d:'2026-11-10',t:now-30*86400000,a:100,n:'Store',c:'food',m:'card',k}));
 }
 if(name==='tool-card-exhausted'){
  d.core.cards.push({...d.core.cards[0],id:'c3',name:'Everyday card',last:'9123'});
  d.core.rules=[{id:'dinner',k:'c1',name:'Dining',kw:['dinner'],pct:5}];
  d.core.x.tools={rewards:[{card:'c1',rate:5,cap:10,cat:''},{card:'c3',rate:2,cap:100,cat:''}]};
  Object.assign(month.items[1],{m:'card',k:'c1'});
 }
 if(name==='tool-detect-six'||name==='tool-detect-week'){
  month.items[0].c='food';
  d.core.checkins={'2026-11-28':1,'2026-11-29':1,'2026-11-30':1,'2026-12-01':1,'2026-12-02':1};
  if(name==='tool-detect-week')d.core.checkins['2026-11-27']=1;
 }
 if(name==='tool-recovery-empty'){
  month.items[1].h=1;
  d.core.x.tools={over:100,start:'2026-12-08',cuts:{'2026-12-08':30,'2026-12-09':30,'2026-12-10':40}};
 }
 if(name==='tool-recorded'){
  d.core.checkins={'2026-12-08':1};
  d.core.x.tools={over:100,start:'2026-12-07',cuts:{'2026-12-07':30,'2026-12-08':10,'2026-12-09':20,'2026-12-10':40}};
 }
 if(name==='tool-card')month.items[1]=Object.assign(month.items[1],{m:'card',k:'c1'});
 if(name==='wallet-second')d.core.wallets.push({...d.core.wallets[0],id:'w2',name:'Wallet 2'});
 if(['wallet-again','wallet-widget'].includes(name))month.items=[1,2,3,4,5].map(j=>({id:'juice'+j,d:'2026-12-06',t:now-4*86400000-j*2000,a:20,n:'Juice',c:'food',m:'wallet',k:'w1'}));
 if(name==='tool-performance-resume'){d.core.x.rep=[{id:'resume-milk',n:'Milk',a:35,c:'grocery',m:'cash',ev:'d',from:'2026-12-11',last:''}];}
 if(name==='repeat-retry'||name==='long-gap'){
 const gap=name==='long-gap';
 d.core.x.rep=[{id:'milk',n:'Milk',a:35,c:'grocery',m:'cash',ev:'d',from:gap?'2026-09-12':'2026-12-10',last:gap?'2026-09-11':''}];
 if(!gap)month.items.push({id:'existingMilk',d:'2026-12-10',t:now-3000,a:35,n:'Milk',c:'grocery',m:'cash',rp:'milk'});
 }
 return JSON.stringify(d);
}
const runner=`
window.name='';
try{localStorage.removeItem('uruppika.v1.smart-tools')}catch(e){}
const RealDate=Date; const stamp=${time};let clock=stamp;window.__advanceDay=()=>{clock+=86400000};
window.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}};
const testName=new URLSearchParams(location.search).get('case');
const initData=(${fixtureFor.toString()})(testName,${JSON.stringify(sweep(time))},stamp);
(${mock.toString()})({data:initData,version:'1.64',theme:'light',store:'play',leave:true,folded:true,inbox:{normal:[],bank:[],debug:[]}});
if(testName==='damaged-restore'||testName==='preview-paused')__st.files['m-2026-11.json']='{"items":[';
if(testName==='bad-core-shape')__st.files['core.json']='{"v":3,"daily":700,"cards":"broken"}';
if(testName==='damaged-month')__st.files['m-2026-12.json']='{"items":[{"id":"incomplete"';
const errors=[];
addEventListener('error',e=>errors.push(e.message+' '+e.lineno));
addEventListener('load',async()=>{
 try{const rows=await (${check.toString()})(testName);parent.postMessage({testName,rows,errors},'*')}
 catch(e){parent.postMessage({testName,rows:[],errors:[...errors,e.message+' '+String(e.stack).slice(0,180)]},'*')}
});
`;
const profile=`window.__perfResume159=()=>{const count=()=>months['2026-12'].items.filter(i=>i.rp==='resume-milk').length;const before=count();window.__advanceDay();TP.onResume();const after=count();TP.onResume();return {before,after,count:count(),status:__st.status.includes('day=2026-12-11')};};
window.__smartPerf155=()=>{
 const tax=taxRows, cash=cashNowRaw, due=dueItemsRaw;
 let taxCalls=0, reads={cash:0,due:0};
 taxRows=(...a)=>{taxCalls++;return tax(...a)};
 cashNowRaw=(...a)=>{reads.cash++;return cash(...a)};
 dueItemsRaw=(...a)=>{reads.due++;return due(...a)};
 try{
  const meta=h=>{const d=document.createElement('div');d.innerHTML=h;return [...d.querySelectorAll('button.row[data-act]')].map(e=>[e.dataset.act,e.dataset.pseg||'',e.querySelector('.row-title')?.textContent]).join('|')};
  const light=meta(groupedTools(true)), catalogTax=taxCalls;taxCalls=0;
  const full=meta(groupedTools(false)),fullTax=taxCalls;
  render();reads={cash:0,due:0};render();const first=reads;
  reads={cash:0,due:0};render();return {catalogTax,fullTax,same:light===full,reads:first,second:reads};
 }finally{taxRows=tax;cashNowRaw=cash;dueItemsRaw=due}
};`;
const page=get('assets/index.html').replace('})();\n</script>',()=>profile+'\n})();\n</script>');
fs.mkdirSync(path.join(out,'public'),{recursive:true});
const write=(p,s)=>fs.writeFileSync(path.join(out,p),s);
fs.copyFileSync('assets/receipt-engine.js',path.join(out,'public/receipt-engine.js'));
write('public/suite.js',runner);
write('public/test.html',page.replace('<title>Uruppika</title>','<title>Uruppika</title><script src="./suite.js"></script>'));
for(const l of ['ml','hi','ta'])fs.copyFileSync('assets/font-'+l+'.woff2',path.join(out,'public/font-'+l+'.woff2'));
write('public/index.html',`<!doctype html><meta charset="utf-8"><title>Uruppika regression checks</title>
<style>body{font:15px system-ui;color:#192342;margin:24px}p{margin:5px 0}iframe{position:fixed;right:0;top:0;border:0;width:390px;height:800px}main{max-width:calc(100vw - 435px)}.bad{color:#912e16}.ok{color:#12604a}</style>
<h2>Uruppika · functional checks</h2><strong></strong><main></main>
<script>const cases=${JSON.stringify(tests)};let active,passed=0,failed=0,errors=0;
function line(s,ok){const p=document.createElement('p');p.className=ok?'ok':'bad';p.textContent=s;document.querySelector('main').append(p)}
function next(){
 if(active)active.remove();
 document.querySelector('strong').textContent=(cases.length?'Running':'Finished')+' · '+passed+' passed · '+failed+' failed · '+errors+' harness errors';
 if(!cases.length)return;
 active=document.createElement('iframe');active.src='test.html?case='+cases.shift();document.body.append(active);
}
addEventListener('message',e=>{if(e.source!==active.contentWindow||!e.data.rows)return;const a=e.data;
for(const [ok,what,got] of a.rows){if(ok)passed++;else failed++;line((ok?'PASS ':'FAIL ')+a.testName+' | '+what+' | '+JSON.stringify(got),ok)}
for(const err of a.errors){errors++;line('ERROR '+a.testName+' '+err,false)}next()});
next();</script>`);
console.log('Generated '+out);
