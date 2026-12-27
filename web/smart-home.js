// Preferences are part of the usual backup. Learning is device-local, bounded,
// and never contains the user's amounts, merchants, account IDs or queries.
function normalizeSmartHome(raw){
  const o=isObj(raw)?raw:{};
  return {focus:o.focus!==false,suggestions:o.suggestions!==false,landscape:landscapeChoice(o.landscape)};
}
const smartHome=(()=>{
  const pref=()=>toolsState().smart, t=s=>esc(uiWord(s)), keep=s=>'<span data-keep>'+esc(s)+'</span>';
  const usageKey=LS+'.smart-tools';
  const allowed=['btimpact','btcard','cpcalendar','cpreturns','cpclaims','btrecover','lccash','btcheck','exrecap','range','btrefunds','cpinflation','shoplist','lchistory','lcmerchant','pricebook','bttravel','cashback','pseg:salary','pseg:savings','pseg:limits'];
  const getKey=el=>el?.dataset?.act+(el?.dataset?.pseg?':'+el.dataset.pseg:'');
  const since=()=>iso(addDays(today(),-29));
  const validDay=(d,start,end)=>typeof d==='string'&&d>=start&&d<=end&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&iso(fromIso(d))===d;
  function usage(){
    let parsed;
    try { parsed=JSON.parse(localStorage.getItem(usageKey)||'{}'); } catch(e) { parsed={}; }
    const out={},start=since(),end=todayKey();
    if(isObj(parsed))for(const id of allowed){
      const raw=parsed[id];if(!Array.isArray(raw))continue;
      const days=[...new Set(raw.slice(-60).filter(d=>validDay(d,start,end)))].sort().slice(-30);
      if(days.length)out[id]=days;
    }
    return out;
  }
  function record(el){
    if(!pref().suggestions||simpleOn()||core.x.demo||storageBlocked)return;
    const id=getKey(el);if(!allowed.includes(id))return;
    const data=usage(),day=todayKey(),days=data[id]||[];
    if(days.includes(day))return; // no ledger write, at most one local update per tool per day
    data[id]=days.concat(day).slice(-30);
    try { localStorage.setItem(usageKey,JSON.stringify(data)); } catch(e) {}
  }
  function reset(){
    try { localStorage.removeItem(usageKey); } catch(e) {}
  }
  function focusData(){return renderRead('smartFocus',0,readFocus);}
  function readFocus(){
    if(simpleOn()||!pref().focus)return null;
    const now=today(), day=iso(now);
    const candidates=[];
    const dated=(kind,id,name,gap,amount,title,action,priority)=>{
      if(!Number.isFinite(gap))return;
      candidates.push({kind,id,name,gap,amount,title,action,priority,date:iso(addDays(now,gap))});
    };
    for(const x of dueItems())if(x.amt>0&&x.inDays<=3){
      const kind=x.act==='paygoal'?'goal':x.act==='paycard'?'card':x.act==='paybill'?'bill':'auto';
      const card=kind==='card'?cardById(x.id):null;
      const title=kind==='goal'?'Savings contribution':kind==='auto'?'Scheduled automatic payment':card&&(!card.bill||!card.bill.due)?'Estimated card payment':'Payment needs attention';
      dated(kind,x.id,x.name,x.inDays,x.amt,title,'Review',kind==='goal'?2:0);
    }
    const c=toolsState().companion;
    for(const r of c.returns)if(!r.done){
      const gap=diffDays(now,fromIso(r.d));
      if(gap<=2)dated('return',r.id,r.n,gap,null,'Return deadline','Review',1);
    }
    for(const r of c.claims)if(r.d&&r.received<r.a){
      const gap=diffDays(now,fromIso(r.d));
      if(gap<=0)dated('claim',r.id,r.n,gap,r2(r.a-r.received),'Reimbursement expected','Review',3);
    }
    // Most time-sensitive obligations first. Expected reimbursements and
    // savings contributions are not bills; their separate labels remain explicit.
    candidates.sort((a,b)=>Number(a.priority>=2)-Number(b.priority>=2)||a.gap-b.gap||a.priority-b.priority||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
    if(candidates.length)return candidates[0];
    const ci=cycle(), spent=index().byDay[day]?.total||0, limit=limitFor(day);
    if(spent>limit)return {kind:'budget',title:'Recorded spending exceeds today’s limit',amount:r2(spent-limit),action:'Review recovery options'};
    if(core.salary>0){
      const date=ci.key===day&&!ci.rec?ci.start:ci.end,gap=diffDays(now,date);
      if(gap>=0&&gap<=3)return {kind:'salary',title:'Scheduled payday',date:iso(date),gap,action:'Review salary plan'};
    }
    const projection=outlook.cycleEstimate();
    if(!HIDE&&projection.ready&&projection.risk)
      return {kind:'outlook',title:'Spending pace may exceed allowance',amount:projection.over,action:'Spending outlook'};
    // Only show a year review when there are actual recorded daily spends.
    const y=now.getMonth()===0&&now.getDate()<=15?now.getFullYear()-1:now.getFullYear();
    if((now.getMonth()===11&&now.getDate()>=25||now.getMonth()===0&&now.getDate()<=15)&&
      Object.keys(months).some(k=>k.startsWith(y+'-')&&months[k].items.some(i=>!i.h&&!i.o&&i.d<=day)))
      return {kind:'recap',title:'Your year in spending',name:String(y),action:'Annual spending recap',year:y};
    return null;
  }
  function status(f){
    if(!f.date)return '';
    const label=f.kind==='claim'?(f.gap<0?'Past expected date':'Expected today'):
      f.kind==='salary'?(f.gap===0?'Today':'Upcoming'):
      f.gap<0?'Overdue':f.gap===0?'Due today':f.gap===1?'Tomorrow':'Upcoming';
    return t(label)+' · '+esc(dayYear(fromIso(f.date)));
  }
  function focus(){
    const f=focusData();if(!f)return '';
    const sub=[f.name?keep(f.name):'',status(f)].filter(Boolean).join(' · ');
    return '<section id="smart-focus" class="smart-focus'+(f.gap!=null&&f.gap<=0&&f.kind!=='salary'?' needs-attention':'')+'" data-kind="'+f.kind+'">'+
      '<button type="button" data-act="smartfocus" class="smart-focus-action">'+
      '<span class="smart-focus-copy"><span class="smart-focus-title">'+t(f.title)+'</span>'+(sub?'<span class="smart-focus-meta">'+sub+'</span>':'')+
      (f.amount!=null?'<strong class="smart-focus-amount" data-keep>'+rs(f.amount)+'</strong>':'')+
      '<span class="smart-focus-link">'+t(f.action)+'</span></span><span class="smart-focus-chevron" aria-hidden="true">›</span></button></section>';
  }
  function openFocus(){
    const f=focusData();if(!f)return;
    switch(f.kind){
      case 'bill':return billSheet(f.id);
      case 'card':return A.gobills();
      case 'goal':return goalSheet(f.id);
      case 'auto':return A.gobills();
      case 'return':return companion.editReturn(f.id);
      case 'claim':return companion.editClaim(f.id);
      case 'salary':return A.pseg({dataset:{pseg:'salary'}});
      case 'budget':return A.btrecover();
      case 'recap':return experience.recap(f.year);
      case 'outlook':return outlook.open();
    }
  }
  function suggested(){
    if(simpleOn()||!pref().suggestions)return [];
    const pins=new Set(pinList()), catalog=toolCat(), by=new Map(catalog.map(x=>[x.key,x]));
    const data=usage(), learned=allowed.filter(k=>data[k]?.length>=2).sort((a,b)=>data[b].length-data[a].length||data[b][data[b].length-1].localeCompare(data[a][data[a].length-1])||a.localeCompare(b));
    const relevant=[], ci=cycle();
    if(dueItems().some(x=>x.inDays<=7&&x.amt>0)||core.salary>0&&ci.daysLeft<=7)relevant.push('cpcalendar');
    if(toolsState().companion.returns.some(r=>!r.done&&r.d<=iso(addDays(today(),7))))relevant.push('cpreturns');
    if(toolsState().companion.claims.some(r=>r.received<r.a))relevant.push('cpclaims');
    if(travelCode())relevant.push('bttravel');
    if(core.cards.filter(c=>c.kind==='credit').length>=2&&toolsState().rewards.length)relevant.push('btcard');
    if(core.cash.at&&core.x.tools.ledger.cash.length)relevant.push('lccash');
    if(core.x.pb.length)relevant.push('pricebook');
    const f=focusData(), current={return:'cpreturns',claim:'cpclaims',salary:'pseg:salary',budget:'btrecover',recap:'exrecap'}[f?.kind];
    return [...new Set([...learned,...relevant])].filter(k=>k!==current&&!pins.has(k)&&by.has(k)).slice(0,2).map(k=>({tool:by.get(k),learned:learned.includes(k)}));
  }
  function suggestions(){
    const list=suggested();if(!list.length)return '';
    return '<section id="smart-suggestions" aria-label="'+t('Suggested tools')+'"><h3>'+t('Suggested tools')+'</h3><div class="chips wrap short">'+list.map(({tool,learned})=>
      '<button type="button" class="chip sc" '+scAttr(tool)+' title="'+t(learned?'Used on recent days':'Relevant to your records')+'">'+tool.svg+'<span>'+tool.title+'</span></button>').join('')+'</div></section>';
  }
  function sceneStatus(){
    const k=landscapeForDate(pref().landscape,todayKey());
    return t("Today's landscape")+': '+t(LANDSCAPES[k]);
  }
  function landscapeSettings(heading=true){
    const selected=landscapeChoice(pref().landscape);
    return (heading?'<h2>'+t('Choose your landscape')+'</h2>':'')+
      '<p class="hint scene-hint">'+t('Choose a fixed landscape or let it change each day. Every scene reflects the money left today.')+'</p>'+
      '<div class="scene-choices" role="group" aria-label="'+t('Choose your landscape')+'">'+
      Object.keys(LANDSCAPES).map(k=>'<button type="button" class="scene-choice" data-sact="smartscene" data-v="'+k+'" aria-label="'+t(LANDSCAPES[k])+'" aria-pressed="'+(k===selected)+'">'+
      landscape(k,true)+'<span>'+t(LANDSCAPES[k])+'</span></button>').join('')+'</div>'+
      '<button type="button" class="scene-auto" data-sact="smartscene" data-v="daily" aria-pressed="'+(selected==='daily')+'">'+uiIcon('repeat')+'<span><strong>'+t('Change daily')+'</strong><small id="scene-status" aria-live="polite">'+sceneStatus()+'</small></span><span class="scene-indicator" aria-hidden="true"></span></button>';
  }
  function chooseScene(key){
    if(landscapeChoice(key)!==key||pref().landscape===key)return;
    pref().landscape=key;touchCore();
  }
  function selectScene(el){
    const k=el.dataset.v;if(landscapeChoice(k)!==k)return;
    chooseScene(k);render();buzz('tick');
    document.querySelectorAll('#sheet [data-sact=smartscene]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===k)));
    const status=$('#scene-status');if(status)status.innerHTML=sceneStatus();
  }
  function gallery(){
    openSheet(uiWord('Choose your landscape'),landscapeSettings(false)+'<div class="stack"><button type="button" class="btn" data-sact="done">'+t('Done')+'</button></div>',{smartscene:selectScene,done:closeSheet,noFocus:true});
  }
  function settings(){
    const p=pref();
    const sw=(k,label,desc)=>'<button type="button" role="switch" aria-checked="'+p[k]+'" class="row ex-option" data-sact="smarttoggle" data-v="'+k+'"><span class="row-main"><span class="row-title">'+t(label)+'</span><span class="row-meta">'+t(desc)+'</span></span><span class="ex-switch" aria-hidden="true"></span></button>';
    return '<h2>'+t('Personalise Home')+'</h2><div class="ex-settings">'+
      sw('focus','Relevant reminders','Show one timely payment, payday or spending reminder.')+
      sw('suggestions','Suggested tools','Use recent tool opens and relevant records. Learning stays on this device.')+
      '</div><div class="stack"><button type="button" class="btn quiet" data-sact="smartreset">'+t('Clear learned shortcuts')+'</button></div>';
  }
  function toggle(key){
    if(!['focus','suggestions'].includes(key))return;
    const p=pref();p[key]=!p[key];touchCore();
    if(key==='suggestions'&&!p[key])reset();
  }
  return {focus,focusData,openFocus,suggestions,suggested,record,reset,settings,toggle,usage,landscapeSettings,chooseScene,selectScene,gallery};
})();
Object.assign(A,{smartfocus:()=>smartHome.openFocus(),scenegallery:()=>smartHome.gallery()});
