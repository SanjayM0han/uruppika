// Local-only companion records. These are reminders and claims, not ledger entries.
function companionDate(d){
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && iso(fromIso(d)) === d;
}
function companionMoney(a){ return Number.isFinite(a) && a >= 0 && a < 1e12; }
function homeSections(){return ['shortcuts','upcoming','money'];}
function normalizeCompanion(raw){
  const o = isObj(raw) ? raw : {};
  const text = (s,n) => typeof s === 'string' ? s.trim().slice(0,n) : '';
  const rows = (arr,fn) => {
    const ids = new Set(), sources = new Set();
    return (Array.isArray(arr) ? arr.slice(-300) : []).filter(isObj).map(x => {
      const id = text(x.id,128), n = text(x.n,80), source = text(x.source,128);
      if (!id || !n || ids.has(id) || (source && sources.has(source))) return null;
      const r = fn(x,{id,n,source});
      if (r) { ids.add(id); if (source) sources.add(source); }
      return r;
    }).filter(Boolean);
  };
  const home = isObj(o.home) ? o.home : {}, order = Array.isArray(home.order) ? [...new Set(home.order.filter(k=>homeSections().includes(k)))] : [];
  return {
    home:{order:order.concat(homeSections().filter(k=>!order.includes(k))),compact:Array.isArray(home.compact)?[...new Set(home.compact.filter(k=>homeSections().concat('week').includes(k)))]:[],hidden:Array.isArray(home.hidden)?[...new Set(home.hidden.filter(k=>homeSections().concat('week').includes(k)))]:[]},
    returns:rows(o.returns,(x,b) => companionDate(x.d) ? {...b,d:x.d,done:x.done === true} : null),
    claims:rows(o.claims,(x,b) => companionMoney(x.a) && x.a > 0 ? {
      ...b,a:x.a,received:companionMoney(x.received) ? Math.min(x.a,x.received) : 0,
      d:companionDate(x.d) ? x.d : '',submitted:x.submitted === true,receipt:x.receipt === true
    } : null)
  };
}
const companion = (() => {
  const state = () => toolsState().companion;
  const t = s => esc(uiWord(s));
  const name = s => '<span data-keep>'+esc(s)+'</span>';
  const btn = (act,label,id='',quiet=false) => '<button type="button" class="btn'+(quiet?' quiet':'')+'" data-sact="'+act+'" data-v="'+esc(id)+'">'+t(label)+'</button>';
  const box = h => '<div class="bt-box">'+h+'</div>';
  const line = (a,b,warn=false) => '<div class="bt-line'+(warn?' bt-low':'')+'"><span>'+a+'</span><strong>'+b+'</strong></div>';
  const hint = s => '<p class="hint">'+t(s)+'</p>';
  const err = '<p class="err" id="s-err" role="alert"></p>';
  const date = (label,id,v,optional=false) => '<div class="field"><label for="'+id+'">'+t(label)+(optional?' ('+t('Optional')+')':'')+'</label><input type="date" id="'+id+'" value="'+esc(v)+'"></div>';
  const check = (id,label,on) => '<label class="check"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'>'+t(label)+'</label>';
  const show = (title,h,handlers) => openSheet(uiWord(title),'<div class="bt">'+h+'</div>',{noFocus:true,...handlers});
  const save = next => { touchCore(); render(); next(); };
  const fmt = d => d ? esc(dayYear(fromIso(d))) : t('Not set');
  const status = r => r.received >= r.a ? 'Reimbursed' : r.received > 0 ? 'Partially reimbursed' : r.submitted ? 'Submitted' : 'To submit';
  const dueReturns = () => state().returns.filter(r=>!r.done && r.d <= iso(addDays(today(),2)));
  const dueClaims = () => state().claims.filter(r=>r.received < r.a && r.d && r.d <= todayKey());
  function linked(r){
    if (!r.source) return '';
    return findSpend(r.source) ? btn('source','Open spend',r.source,true) : hint('The linked spend is no longer in the log.');
  }
  function returns(){
    const rows = state().returns.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.d.localeCompare(b.d));
    show('Shopping returns',hint('Keep the last date to request a return. Track the actual refund separately.')+
      btn('add','Track a return') + (rows.length ? rows.map(r=>box(
      line(name(r.n),t(r.done?'Closed':r.d<todayKey()?'Overdue':'Return by'),!r.done && r.d<todayKey())+
      line(t('Deadline'),fmt(r.d))+
      '<div class="two">'+btn('toggle',r.done?'Reopen':'Close return',r.id,true)+btn('edit','Edit',r.id,true)+'</div>'+linked(r))).join('') : hint('No return deadlines yet.')),
      {add:()=>editReturn(),edit:e=>editReturn(e.dataset.v),source:e=>spendSheet(e.dataset.v),
       toggle:e=>{const r=state().returns.find(x=>x.id===e.dataset.v);if(r){r.done=!r.done;save(returns);}}});
  }
  function editReturn(id='',source=null){
    const list=state().returns, r=list.find(x=>x.id===id || source&&x.source===source.id);
    if(!r&&list.length>=300)return toast('Remove an old reminder first.');
    show('Track a return',textField(uiWord('Purchase or merchant'),'cp-name',r?r.n:source?(source.n||catOf(source.c).name):'','','')+
      date('Return by','cp-date',r?r.d:iso(addDays(today(),7)))+hint('You will see a reminder two days before the deadline.')+err+
      '<div class="stack">'+btn('save','Save')+(r?btn('drop','Remove reminder','',true):'')+btn('back','Back','',true)+'</div>',{
      save(){const n=$('#cp-name').value.trim().slice(0,80),d=$('#cp-date').value;
        if(!n||!companionDate(d))return fail(uiWord('Check the name and date.'));
        if(r)Object.assign(r,{n,d});else list.push({id:newId(),n,d,source:source?source.id:'',done:false});
        save(returns);},
      drop(){state().returns=list.filter(x=>x!==r);save(returns);},back:returns
    });
  }
  function claims(){
    const rows=state().claims.slice().sort((a,b)=>Number(a.received>=a.a)-Number(b.received>=b.a)||(a.d||'9999').localeCompare(b.d||'9999'));
    const pending=sum(rows.map(r=>r.a-r.received));
    show('Work reimbursements',box(line(t('Still to receive'),rs(r2(pending))))+
      hint('Record a work claim, submission and repayments. This tracker never changes account balances.')+
      btn('add','New claim')+(rows.length ? rows.map(r=>box(line(name(r.n),rs(r.a))+
      line(t(status(r)),rs(r2(r.a-r.received)))+(r.d?line(t('Expected by'),fmt(r.d),r.received<r.a&&r.d<todayKey()):'')+
      btn('edit','Edit claim',r.id,true)+linked(r))).join('') : hint('No work expense claims yet.')),
      {add:()=>editClaim(),edit:e=>editClaim(e.dataset.v),source:e=>spendSheet(e.dataset.v)});
  }
  const claimAmount = raw => receiptUnits(raw).some(c=>c!==core.cur) ? null : amountValue(raw);
  function editClaim(id='',source=null){
    const list=state().claims,r=list.find(x=>x.id===id||source&&x.source===source.id);
    if(!r&&list.length>=300)return toast('Remove an old claim first.');
    show('Work expense claim',textField(uiWord('Claim name'),'cp-name',r?r.n:source?(source.n||catOf(source.c).name):'','','')+
      moneyField(uiWord('Claim amount'),'cp-amount',r?r.a:source?source.a:'')+
      moneyField(uiWord('Amount received'),'cp-received',r?r.received:'')+
      check('cp-submitted','Claim submitted',r&&r.submitted)+check('cp-receipt','Receipt attached to claim',r&&r.receipt)+
      date('Expected by','cp-date',r?r.d:'',true)+err+
      '<div class="stack">'+btn('save','Save')+(r?btn('drop','Remove claim','',true):'')+btn('back','Back','',true)+'</div>',{
      save(){const n=$('#cp-name').value.trim().slice(0,80), a=claimAmount($('#cp-amount').value),raw=$('#cp-received').value.trim(),received=raw?claimAmount(raw):0,d=$('#cp-date').value;
        if(!n||!companionMoney(a)||a<=0||!companionMoney(received)||received>a||(d&&!companionDate(d)))return fail(uiWord('Check the amounts and date.'));
        const v={n,a:r2(a),received:r2(received),d,submitted:$('#cp-submitted').checked,receipt:$('#cp-receipt').checked};
        if(r)Object.assign(r,v);else list.push({id:newId(),source:source?source.id:'',...v});
        save(claims);},
      drop(){state().claims=list.filter(x=>x!==r);save(claims);},back:claims
    });
  }
  function notice(){
    return (dueReturns().length?callout('Shopping returns',uiWord('Check return deadlines'),'Review','cpreturns'):'')+
      (dueClaims().length?callout('Work reimbursements',uiWord('Check pending claims'),'Review','cpclaims'):'');
  }
  function notifications(L){
    // A generic reminder only. Never expose merchants, amounts or employers.
    const r=state().returns.filter(x=>!x.done).map(x=>x.d).sort()[0];
    const c=state().claims.filter(x=>x.received<x.a&&x.d).map(x=>x.d).sort()[0];
    if(r)L.push('evt='+iso(addDays(fromIso(r),-2))+'|r|'+uiWord('Check return deadlines')+'|0');
    if(c)L.push('evt='+c+'|r|'+uiWord('Check pending claims')+'|0');
  }
  function calendarEvents(mk){
    const y=+mk.slice(0,4),m=+mk.slice(5)-1, out=calItems(mk).map(x=>({...x,section:'existing'}));
    const add=(d,n,kind,amt,act,id,paid=false)=>{if(d.slice(0,7)===mk)out.push({d,name:n,kind,amt,act,id,paid});};
    if(core.salary>0&&core.payday>0)add(iso(dayOn(y,m,core.payday)),uiWord('Payday'),'Salary',null,'salary','');
    core.cards.filter(c=>c.kind==='credit'&&c.stmt).forEach(c=>add(iso(dayOn(y,m,c.stmt)),c.name,'Statement date (estimated)',null,'card',c.id));
    state().returns.forEach(r=>add(r.d,r.n,'Return deadline',null,'return',r.id,r.done));
    state().claims.filter(r=>r.d).forEach(r=>add(r.d,r.n,'Reimbursement expected',r2(r.a-r.received),'claim',r.id,r.received>=r.a));
    return out.sort((a,b)=>a.d.localeCompare(b.d)||a.kind.localeCompare(b.kind));
  }
  function calendar(mk=todayKey().slice(0,7)){
    const now=todayKey().slice(0,7),last=keyBack(now,-2),first=keyBack(now,1), rows=calendarEvents(mk);
    let h='<div class="month-nav"><button class="nav-b" data-sact="prev" aria-label="Previous month"'+(mk<=first?' disabled':'')+'>‹</button><h2>'+esc(monthName(mk))+'</h2><button class="nav-b" data-sact="next" aria-label="Next month"'+(mk>=last?' disabled':'')+'>›</button></div>'+
      hint('Dates from your salary plan, bills, subscriptions, cards, goals and reminders. Future statement dates are estimates.');
    let prev='';
    rows.forEach((x,i)=>{if(x.d!==prev){h+='<h3 class="sec">'+fmt(x.d)+'</h3>';prev=x.d;}
      h+='<button type="button" class="cp-event bt-box" data-sact="event" data-v="'+i+'">'+
      '<span>'+name(x.name)+'<small>'+t(x.kind)+(x.paid?' · '+t('Done'):'')+'</small></span>'+
      (x.amt==null?'': '<strong>'+rs(x.amt)+'</strong>')+'<span aria-hidden="true">›</span></button>';});
    if(!rows.length)h+=hint('No scheduled items for this month.');
    h+='<div class="stack">'+btn('returns','Shopping returns','',true)+btn('claims','Work reimbursements','',true)+btn('original','Payments calendar','',true)+'</div>';
    show('Financial calendar',h,{prev:()=>calendar(keyBack(mk,1)),next:()=>calendar(keyBack(mk,-1)),returns,claims,
      original(){closeSheet();go('bills');A.bseg({dataset:{bseg:'cal'}});},event(e){const x=rows[+e.dataset.v];if(!x)return;
      if(x.act==='return')editReturn(x.id);else if(x.act==='claim')editClaim(x.id);else if(x.act==='paybill')billSheet(x.id);
      else if(x.act==='paygoal')goalSheet(x.id);else if(x.act==='card'||x.act==='paycard')cardSheet(x.id);
      else if(x.act==='salary'){closeSheet();A.pseg({dataset:{pseg:'salary'}});}
      else {closeSheet();go('bills');A.bseg({dataset:{bseg:'cal'}});}
    }});
  }
  function inflationRows(days){
    const end=todayKey(), start=iso(addDays(today(),-days)), rows=[];
    core.x.pb.forEach(x=>{
      // Compare prices actually recorded in the same window. No interpolation or extrapolation.
      const entries=pbInfo(x).e.filter(e=>e.d>=start&&e.d<=end&&companionMoney(e.p)&&e.p>0), first=entries[0],last=entries[entries.length-1];
      if(first&&last&&diffDays(fromIso(first.d),fromIso(last.d))>=30&&diffDays(fromIso(start),fromIso(first.d))<=Math.floor(days/3)&&diffDays(fromIso(last.d),today())<=Math.floor(days/3)){
        rows.push({x,first,last,pct:(last.p/first.p-1)*100});
      }
    });
    return {start,end,rows,avg:rows.length?sum(rows.map(r=>r.pct))/rows.length:null};
  }
  function inflation(days=90){
    const info=inflationRows(days),pct=v=>(v>0?'+':'')+(Math.round(v*10)/10).toFixed(1)+'%';
    show('Personal inflation','<div class="chips">'+[90,180,365].map(n=>'<button class="chip" data-sact="period" data-v="'+n+'" aria-pressed="'+(n===days)+'">'+n+' '+t('days')+'</button>').join('')+'</div>'+
      box(line(t('Average recorded price change'),info.avg==null?'—':pct(info.avg))+line(t('Comparable items'),info.rows.length+' / '+core.x.pb.length))+
      hint('Equal-weight average of your recorded unit prices with observations near both ends of the selected period. At least 30 days between observations. This is not an official inflation index.')+
      (!info.rows.length?hint('Not enough price history yet. Keep recording the same unit over time.'):info.rows.map(r=>box(line(name(r.x.n)+(r.x.u?' · '+name(r.x.u):''),pct(r.pct))+
        line(fmt(r.first.d),rs(r.first.p))+line(fmt(r.last.d),rs(r.last.p))+btn('item','View prices',r.x.id,true))).join(''))+
      btn('book','Open price book'),{period:e=>inflation(+e.dataset.v),book:pbSheet,item:e=>pbEdit(e.dataset.v)});
  }
  const homeVisible = key => !state().home.hidden.includes(key);
  const arrangeHome = sections => state().home.order.filter(homeVisible).map(k=>sections[k]||'').join('');
  function homeSettings(){
    const pref=state().home, labels={shortcuts:'Shortcuts',upcoming:'Coming up',money:'Money',week:'Last 7 days'};
    const density=k=>btn('density',pref.compact.includes(k)?'Use regular spacing':'Use compact spacing',k,true);
    const controls=pref.order.map((k,i)=>box(line(t(labels[k]),t(homeVisible(k)?'Visible':'Hidden'))+
      '<div class="cp-config"><button class="btn quiet" type="button" data-v="'+k+'" data-sact="up" aria-label="'+t('Move up')+' '+t(labels[k])+'"'+(i===0?' disabled':'')+'>↑</button>'+
      '<button class="btn quiet" type="button" data-v="'+k+'" data-sact="down" aria-label="'+t('Move down')+' '+t(labels[k])+'"'+(i===pref.order.length-1?' disabled':'')+'>↓</button>'+
      btn('toggle',homeVisible(k)?'Hide':'Show',k,true)+'</div>'+density(k))).join('');
    const change=e=>{const k=e.dataset.v;pref.hidden=homeVisible(k)?pref.hidden.concat(k):pref.hidden.filter(x=>x!==k);save(homeSettings);};
    const move=(e,n)=>{const idx=pref.order.indexOf(e.dataset.v),other=idx+n;if(idx<0||other<0||other>=pref.order.length)return;[pref.order[idx],pref.order[other]]=[pref.order[other],pref.order[idx]];save(homeSettings);};
    show('Customize Home',smartHome.landscapeSettings()+hint('Keep your balance, logging buttons and urgent notices visible. Move or hide optional sections.')+controls+
      box(line(t(labels.week),t(homeVisible('week')?'Visible':'Hidden'))+btn('toggle',homeVisible('week')?'Hide':'Show','week',true)+density('week'))+
      smartHome.settings()+'<div class="stack">'+btn('reset','Restore default layout','',true)+btn('done','Done')+'</div>',
      {toggle:change,smartscene(e){const k=e.dataset.v;smartHome.chooseScene(k);render();homeSettings();document.querySelector('[data-sact=smartscene][data-v='+landscapeChoice(k)+']')?.focus({preventScroll:true});},smarttoggle(e){smartHome.toggle(e.dataset.v);render();homeSettings();},smartreset(){smartHome.reset();render();homeSettings();toast(uiWord('Learned shortcuts cleared.'));},density(e){const k=e.dataset.v;if(!homeSections().concat('week').includes(k))return;pref.compact=pref.compact.includes(k)?pref.compact.filter(x=>x!==k):pref.compact.concat(k);save(homeSettings);},up:e=>move(e,-1),down:e=>move(e,1),reset(){pref.order=homeSections().slice();pref.hidden=[];pref.compact=[];save(homeSettings);},done:closeSheet});
  }
  function search(){
    const tools = toolCat(), field='<div class="field"><label for="cp-search">'+t('Search everywhere')+'</label><input type="search" id="cp-search" maxlength="80" autocomplete="off" placeholder="'+t('Transactions, accounts, bills, goals or tools')+'"></div>';
    let results=[];
    const draw=()=>{
      const q=$('#cp-search').value.trim().toLowerCase(), output=$('#cp-results');
      results=[];
      if(q.length<2){output.innerHTML=hint('Type at least two characters.');return;}
      const words=q.split(/\s+/), match=s=>words.every(w=>String(s).toLowerCase().includes(w));
      const add=(group,list)=>list.slice(0,12).forEach(x=>results.push({group,...x}));
      add('Transactions',searchItems(q).map(i=>({n:ledgerCompanion.merchantTitle(i)||i.n||catOf(i.c).name,tr:!ledgerCompanion.merchantTitle(i)&&!i.n&&!catOf(i.c).own,meta:fmt(i.d)+(ledgerCompanion.merchantName(i)&&!ledgerCompanion.merchantTitle(i)?' · '+name(ledgerCompanion.merchantName(i)):''),amount:rs(i.a),open:()=>spendSheet(i.id)})));
      add('Accounts',Object.keys(core.accts).filter(k=>match(acctName(k)+' '+k)).map(k=>({n:acctName(k),open:()=>acctSheet(k)}))
        .concat(core.wallets.filter(w=>match(w.name)).map(w=>({n:w.name,open:()=>walletSheet(w.id)})),core.cards.filter(c=>match(c.name+' '+c.last)).map(c=>({n:c.name,open:()=>cardSheet(c.id)}))));
      add('Bills',core.bills.filter(b=>match(b.name+' '+billKind(b))).map(b=>({n:b.name,open:()=>billSheet(b.id)})));
      add('Goals',core.goals.filter(g=>match(g.name)).map(g=>({n:g.name,open:()=>goalSheet(g.id)})));
      add('Shopping returns',state().returns.filter(r=>match(r.n)).map(r=>({n:r.n,open:()=>editReturn(r.id)})));
      add('Work reimbursements',state().claims.filter(r=>match(r.n)).map(r=>({n:r.n,open:()=>editClaim(r.id)})));
      add('Tools',tools.filter(x=>x.act!=='cpsearch'&&typeof A[x.act]==='function'&&match(x.title.replace(/<[^>]*>/g,'')+' '+uiWord(x.title.replace(/<[^>]*>/g,''))+' '+x.g+' '+(toolAliases[x.act]||''))).map(x=>({n:x.title.replace(/<[^>]*>/g,''),tr:true,open:()=>{closeSheet();const e=document.createElement('button');e.dataset.act=x.act;if(x.pg)e.dataset.pseg=x.pg;A[x.act](e);smartHome.record(e);}})));
      let group='',html='';
      results.forEach((r,i)=>{if(group!==r.group){group=r.group;html+='<h2>'+t(group)+'</h2>';}
        html+='<button type="button" class="cp-event bt-box" data-sact="result" data-v="'+i+'"><span>'+(r.tr?t(r.n):name(r.n))+(r.meta?'<small>'+r.meta+'</small>':'')+'</span>'+(r.amount?'<strong>'+r.amount+'</strong>':'')+'<span aria-hidden="true">›</span></button>';});
      output.innerHTML=html||hint('No matching results.');
    };
    show('Search everywhere',field+'<div id="cp-results" aria-live="polite"></div>',{noFocus:false,focus:'#cp-search',init:draw,input(e){if(e.target.id==='cp-search')draw();},result(e){const r=results[+e.dataset.v];if(r)r.open();}});
  }
  return {returns,editReturn,claims,editClaim,notice,notifications,calendar,calendarEvents,inflation,inflationRows,search,homeSettings,homeVisible,arrangeHome};
})();
Object.assign(A,{cpreturns:()=>companion.returns(),cpclaims:()=>companion.claims(),cpcalendar:()=>companion.calendar(),cpinflation:()=>companion.inflation(),cpsearch:()=>companion.search(),cphome:()=>companion.homeSettings()});
