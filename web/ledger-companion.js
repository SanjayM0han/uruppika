// Local ledger enhancements. Source messages and actual ledger entries remain separate from merchant aliases and cash counts.
function ledgerText(s,n){ return typeof s === 'string' ? s.trim().slice(0,n) : ''; }
function ledgerTime(n){return Number.isFinite(n)&&n>0&&n<=8640000000000000;}
function ledgerCurrency(s){return typeof s==='string'&&CUR_IDS.includes(s);}
function merchantKey(s){return ledgerText(s,120).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();}
function merchantStem(s){
  return merchantKey(s).replace(/^(?:upi|pos|neft|imps|nach|ach|debit)\s*[-:/]+\s*/,'')
    .replace(/\s*[-:/#]\s*\d{5,}$/,'').replace(/\s+/g,' ').trim();
}
function normalizeLedgerTools(raw){
  const o=isObj(raw)?raw:{},ids=new Set(),names=new Set(),aliases=new Set(),merchants=[];
  (Array.isArray(o.merchants)?o.merchants.slice(-150):[]).filter(isObj).forEach(g=>{
    const id=ledgerText(g.id,128),n=ledgerText(g.n,80),k=merchantKey(n);
    if(!id||!k||ids.has(id)||names.has(k))return;
    const list=[];
    (Array.isArray(g.aliases)?g.aliases.slice(0,20):[]).forEach(s=>{
      const name=ledgerText(s,120),key=merchantKey(name);
      if(key&&!aliases.has(key)){aliases.add(key);list.push(name);}
    });
    if(list.length){ids.add(id);names.add(k);merchants.push({id,n,aliases:list});}
  });
  const cash=(Array.isArray(o.cash)?o.cash.slice(-24):[]).filter(isObj).filter(r=>
    ledgerTime(r.at)&&ledgerCurrency(r.cu)&&companionMoney(r.actual)&&companionMoney(r.withdrawn)&&companionMoney(r.spent)
  ).map(r=>({at:r.at,cu:r.cu,actual:r.actual,withdrawn:r.withdrawn,spent:r.spent,
    from:ledgerTime(r.from)&&r.from<r.at?r.from:0,expected:Number.isFinite(r.expected)&&Math.abs(r.expected)<1e12?r.expected:null}));
  return {merchants,cash};
}
// Snapshots are bounded and contain only editable values, not raw bank messages or identifiers.
function editSnapshot(i){
  if(!isObj(i)||!companionMoney(i.a)||!(i.a>0)||!companionDate(i.d))return null;
  return {a:i.a,d:i.d,n:typeof i.n==='string'?i.n.slice(0,256):'',c:ledgerText(i.c,64)||'other',sc:ledgerText(i.sc,64),
    m:isMode(i.m)?i.m:'',k:ledgerText(i.k,128),o:!!i.o,x:ledgerText(i.x,32),
    pp:ledgerText(i.pp,60),tg:ledgerText(i.tg,64),sh:!!i.sh,fx:ledgerText(i.fx,64),fq:!!i.fq};
}
function normalizeEditHistory(raw){
  if(!Array.isArray(raw))return [];
  return raw.slice(-10).filter(isObj).map(r=>{
    const before=editSnapshot(r.before);
    return before&&ledgerTime(r.at)&&ledgerCurrency(r.cu)?{at:r.at,cu:r.cu,why:['edit','category','restore'].includes(r.why)?r.why:'edit',before,pay:ledgerText(r.pay,80),safe:r.safe===true}:null;
  }).filter(Boolean);
}
function plainSnapshot(i){
  return i&&!i.o&&!i.x&&!i.pp&&!i.tg&&!i.sh&&!i.fx&&!i.fq;
}
function historyPlain(i){
  return plainSnapshot(editSnapshot(i))&&!i.h&&!i.sg&&!i.rp&&!i.rc&&!i.rf&&!i.fe&&!i.hm&&!i.lw&&!i.lg&&!i.b;
}
function historyLinked(id){
  return core.x.docs.some(x=>x.it===id)||toolsState().returns.some(x=>x.source===id)||
    toolsState().companion.returns.some(x=>x.source===id)||toolsState().companion.claims.some(x=>x.source===id);
}
function recordSpendEdit(old,next,meta){
  const before=editSnapshot(old),after=editSnapshot(next);
  if(!before||!after||JSON.stringify(before)===JSON.stringify(after))return;
  const safe=meta.safe!==false&&historyPlain(old)&&historyPlain(next)&&!historyLinked(old.id);
  const previous=normalizeEditHistory(old.eh);
  // A change involving a related ledger entry must not be undone by rewinding past that edit later.
  if(!safe)previous.forEach(x=>x.safe=false);
  next.eh=previous.concat({at:Date.now(),cu:core.cur,why:meta.why||'edit',before,pay:ledgerText(payLabel(old),80),safe}).slice(-10);
}
const ledgerCompanion=(()=>{
  const state=()=>toolsState().ledger;
  const t=s=>esc(uiWord(s)),v=s=>'<span data-keep>'+esc(s)+'</span>';
  // a name the app gives (a built-in category, UPI, Cash) is in the language of the screens; one the person typed stays as typed
  const catText=c=>c.own?v(c.name):t(c.name), spendName=i=>i.n?v(i.n):catText(catOf(i.c)), payText=s=>/^(UPI|Cash|Card|Wallet|Bank transfer|Card ending \d+)$/.test(s)?t(s):v(s);
  const btn=(a,s,data='',quiet=false)=>'<button type="button" class="btn'+(quiet?' quiet':'')+'" data-sact="'+a+'" data-v="'+esc(String(data))+'">'+t(s)+'</button>';
  const line=(a,b,warn=false)=>'<div class="bt-line'+(warn?' bt-low':'')+'"><span>'+a+'</span><strong>'+b+'</strong></div>';
  const box=h=>'<div class="bt-box">'+h+'</div>';
  const hint=s=>'<p class="hint">'+t(s)+'</p>';
  const error='<p class="err" id="s-err" role="alert"></p>';
  const stack=h=>'<div class="stack">'+h+'</div>';
  const show=(title,html,handlers={})=>openSheet(uiWord(title),'<div class="bt">'+html+'</div>',{noFocus:true,...handlers});
  const all=()=>Object.values(months).flatMap(m=>m.items);
  const formatDate=d=>esc(dayYear(fromIso(d)));
  const stamp=at=>'<span>'+esc(dayYear(new Date(at)))+'</span> · <span data-keep>'+esc(clockOf(at))+'</span>';
  const amountIn=(cu,a)=>HIDE?esc(curOf(cu).s+DOTS):esc((a<0?'−':'')+fxs(cu,Math.abs(a)));
  const finish=next=>{touchCore();render();next();};

  // Previous-value history for ordinary edit actions. Restore only the single transaction.
  const reasons={edit:'Edited spend',category:'Category changed',restore:'Restored previous values'};
  function restoreable(it,r){
    const p=r&&r.before;
    return !!r&&r.safe&&r.cu===core.cur&&historyPlain(it)&&!historyLinked(it.id)&&plainSnapshot(p)&&
      companionDate(p.d)&&p.d<=todayKey()&&catOf(p.c).id===p.c&&
      (!p.sc||subsOf(p.c).some(s=>s.id===p.sc))&&
      (p.m!=='card'||!p.k||!!cardById(p.k))&&(p.m!=='wallet'||!!walletById(p.k));
  }
  function snapshotHtml(p,cu,pay=''){
    return line(t('Amount'),amountIn(cu,p.a))+line(t('Date'),formatDate(p.d))+
      line(t('Description'),v(p.n||'—'))+line(t('Category'),(catOf(p.c).id===p.c?catText(catOf(p.c)):v(p.c))+(p.sc?' · '+t(subsOf(p.c).find(s=>s.id===p.sc)?.n||p.sc):''))+
      line(t('Payment'),payText(pay||payLabel(p)||'—'))+
      (p.o?line(t('Outside the daily limit'),t(OUT_LABEL[p.x]||p.x||'—')):'')+
      (p.pp?line(t('Paid to'),v(p.pp)):'')+(p.fx?line(t('Foreign currency'),HIDE?'•••':v(p.fx)):'')+
      (p.tg?line(t('Trip or event'),v(tagById(p.tg)?.n||p.tg)):'')+(p.sh?line(t('Shared'),t('Yes')):'');
  }
  function historyList(){
    const items=all().filter(i=>Array.isArray(i.eh)&&i.eh.length).sort((a,b)=>b.eh[b.eh.length-1].at-a.eh[a.eh.length-1].at);
    show('Transaction history',hint('See previous values from edits made in this version and later. Up to ten revisions per spend.')+
      (items.length?items.slice(0,100).map(i=>'<button class="cp-event bt-box" type="button" data-sact="open" data-v="'+esc(i.id)+'"><span>'+spendName(i)+'<small>'+stamp(i.eh[i.eh.length-1].at)+' · '+i.eh.length+' '+t('revisions')+'</small></span><strong>'+rs(i.a)+'</strong><span aria-hidden="true">›</span></button>').join('')+ (items.length>100?hint('Showing the 100 most recently edited spends. Open any spend to see its own history.'):''):hint('No edited spends yet.')),
      {open:e=>history(e.dataset.v)});
  }
  function history(id){
    const f=findSpend(id);if(!f)return historyList();
    const it=f.it, rows=normalizeEditHistory(it.eh), current=editSnapshot(it);
    show('Transaction history',(current?box('<h3>'+t('Current values')+'</h3>'+snapshotHtml(current,core.cur)):'')+
      hint('Only standalone spends can be restored. Revisions involving linked records are read-only.')+
      (rows.length?rows.map((r,n)=>({r,n})).reverse().map(({r,n})=>box(
        '<h3>'+t(reasons[r.why])+'</h3><p class="hint">'+stamp(r.at)+'</p>'+snapshotHtml(r.before,r.cu,r.pay)+
        (restoreable(it,r)?btn('restore','Restore these values',n,true):hint('View only')))).join(''):hint('No previous values yet.'))+
      stack(btn('edit','Open spend','',true)+btn('all','All transaction history','',true)),
      {restore:e=>confirmRestore(id,+e.dataset.v),edit:()=>spendSheet(id),all:historyList});
  }
  function confirmRestore(id,n){
    const f=findSpend(id),r=f&&normalizeEditHistory(f.it.eh)[n];
    if(!f||!restoreable(f.it,r))return toast(uiWord('This revision can no longer be restored.'));
    const snapshot=JSON.stringify(r),p=r.before,current=editSnapshot(f.it);
    const guard=JSON.stringify(current);
    show('Restore previous values?',box('<h3>'+t('Current values')+'</h3>'+snapshotHtml(current,core.cur))+box('<h3>'+t('Restore to')+'</h3>'+snapshotHtml(p,r.cu,r.pay))+
      hint('This replaces only this spend. It does not undo merchant preferences or payments linked elsewhere.')+
      error+stack(btn('go','Restore spend')+btn('back','Back','',true)),{
      back:()=>history(id),go(){
        const g=findSpend(id),rev=g&&normalizeEditHistory(g.it.eh)[n];
        if(!g||JSON.stringify(rev)!==snapshot||JSON.stringify(editSnapshot(g.it))!==guard||!restoreable(g.it,rev))return fail(uiWord('This revision can no longer be restored.'));
        const a=rev.before;
        batch(()=>updateSpend(id,{a:a.a,d:a.d,n:a.n,c:a.c,m:a.m,k:a.k,sc:a.sc||undefined},{why:'restore'}));
        render();history(id);toast(uiWord('Previous values restored.'));
      }
    });
  }

  // Exact confirmed sender/description aliases. No fuzzy match changes the ledger or merges payments.
  let cachedGroups=null,cachedAliases=new Map();
  function aliasMap(){
    const groups=state().merchants;
    if(cachedGroups!==groups){
      cachedGroups=groups;cachedAliases=new Map();
      groups.forEach(g=>g.aliases.forEach(a=>cachedAliases.set(merchantKey(a),g)));
    }
    return cachedAliases;
  }
  function rawMerchant(i){
    return i&&!i.h&&!i.o&&!i.pp&&!i.fe&&!i.hm&&!i.sg?ledgerText(i.w||i.n,120):'';
  }
  function groupFor(i){
    const raw=rawMerchant(i);return raw?aliasMap().get(merchantKey(raw)):null;
  }
  function merchantName(i){return groupFor(i)?.n||'';}
  function merchantTitle(i){
    const g=groupFor(i);
    return g&&(!i.n||merchantKey(i.n)===merchantKey(rawMerchant(i)))?g.n:'';
  }
  function merchantStats(g){
    const keys=new Set(g.aliases.map(merchantKey)), rows=all().filter(i=>keys.has(merchantKey(rawMerchant(i)))).sort((a,b)=>b.d.localeCompare(a.d)||b.t-a.t);
    return {rows,total:sum(rows.map(i=>i.a)),month:sum(rows.filter(i=>i.d.slice(0,7)===thisMonthKey()).map(i=>i.a))};
  }
  function merchants(){
    const groups=state().merchants.slice().sort((a,b)=>a.n.localeCompare(b.n)), totals=new Map();
    all().forEach(i=>{const g=groupFor(i);if(!g)return;const a=totals.get(g.id)||{n:0,month:0};a.n++;if(i.d.slice(0,7)===thisMonthKey())a.month+=i.a;totals.set(g.id,a);});
    show('Merchant recognition',hint('Group different descriptions under one merchant. Original messages, spending categories and amounts stay unchanged.')+
      btn('add','Add merchant')+(groups.length?groups.map(g=>{
        const s=totals.get(g.id)||{n:0,month:0};
        return '<button class="cp-event bt-box" data-sact="open" data-v="'+esc(g.id)+'"><span>'+v(g.n)+'<small>'+g.aliases.length+' '+t('descriptions')+' · '+s.n+' '+t('transactions')+'</small></span><strong>'+rs(s.month)+'</strong><span aria-hidden="true">›</span></button>';
      }).join(''):hint('No merchant groups yet. Open an existing spend to recognise its description.')),
      {add:()=>merchantEdit(),open:e=>merchantDetails(e.dataset.v)});
  }
  function merchantDetails(id){
    const g=state().merchants.find(x=>x.id===id);if(!g)return merchants();
    const s=merchantStats(g);
    openSheet(g.n,'<div class="bt">'+box(line(t('This month'),rs(s.month))+line(t('All recorded spending'),rs(s.total))+line(t('Descriptions'),g.aliases.length.toString()))+
      '<h3>'+t('Recognised descriptions')+'</h3>'+g.aliases.map(a=>box(v(a))).join('')+
      stack(btn('edit','Edit merchant')+btn('all','All merchants','',true))+
      '<h3>'+t('Recent transactions')+'</h3>'+
      (s.rows.length?s.rows.slice(0,30).map(i=>'<button class="cp-event bt-box" data-sact="spend" data-v="'+esc(i.id)+'"><span>'+v(i.n||rawMerchant(i))+'<small>'+formatDate(i.d)+' · '+v(rawMerchant(i))+'</small></span><strong>'+rs(i.a)+'</strong><span aria-hidden="true">›</span></button>').join(''):hint('No matching transactions yet.'))+'</div>',
      {noFocus:true,edit:()=>merchantEdit(id),all:merchants,spend:e=>spendSheet(e.dataset.v)});
  }
  function merchantFromSpend(id){
    const f=findSpend(id);if(!f)return merchants();
    const raw=rawMerchant(f.it);if(!raw)return toast(uiWord('No merchant description on this spend.'));
    const g=groupFor(f.it);if(g)return merchantDetails(g.id);
    show('Recognise merchant',box(line(t('Description'),v(raw)))+btn('new','Add merchant')+
      (state().merchants.length?'<h3>'+t('Add to existing merchant')+'</h3>'+state().merchants.map(g=>'<button class="cp-event bt-box" data-sact="group" data-v="'+esc(g.id)+'"><span>'+v(g.n)+'</span><span aria-hidden="true">›</span></button>').join(''):''),
      {new:()=>merchantEdit('',raw),group:e=>merchantEdit(e.dataset.v,raw)});
  }
  function merchantEdit(id='',source=''){
    const groups=state().merchants,g=groups.find(x=>x.id===id);
    if(!g&&groups.length>=150)return toast(uiWord('Remove an old merchant group first.'));
    const initial=[...(g?g.aliases:[])];if(source&&!initial.some(a=>merchantKey(a)===merchantKey(source)))initial.push(source);
    let candidates=[];
    const draw=()=>{
      const q=merchantKey($('#lc-find').value),current=new Set($('#lc-aliases').value.split('\n').map(merchantKey)),
        stems=new Set([$('#lc-name').value,...current].map(merchantStem).filter(s=>s.length>=3)), found=new Map();
      const map=aliasMap();
      candidates=[];
      all().forEach(i=>{const a=rawMerchant(i),k=merchantKey(a);if(!k||current.has(k)||(map.has(k)&&map.get(k)!==g))return;
        if(q?q.length>=2&&k.includes(q):stems.has(merchantStem(k)))found.set(k,{a,last:Math.max(found.get(k)?.last||0,i.t)});
      });
      candidates=[...found.values()].sort((a,b)=>b.last-a.last).slice(0,12).map(x=>x.a);
      $('#lc-found').innerHTML=candidates.length?candidates.map((a,n)=>'<button type="button" class="cp-event bt-box" data-sact="choose" data-v="'+n+'"><span>'+v(a)+'</span><span aria-hidden="true">+</span></button>').join(''):hint('No suggestions. Type a description or search your recorded spends.');
    };
    show('Recognise merchant',textField(uiWord('Merchant name'),'lc-name',g?g.n:source,'','','')+
      '<div class="field"><label for="lc-aliases">'+t('Descriptions, one per line')+'</label><textarea id="lc-aliases" maxlength="2500" rows="4">'+esc(initial.join('\n'))+'</textarea></div>'+
      hint('Only confirmed descriptions are matched. Suggestions never add themselves.')+
      '<div class="field"><label for="lc-find">'+t('Find descriptions')+'</label><input id="lc-find" type="search" maxlength="80" autocomplete="off"></div><div id="lc-found"></div>'+error+
      stack(btn('save','Save merchant')+(g?btn('drop','Remove merchant group','',true):'')+btn('back','Back','',true)),{
      init:draw,input(e){if(['lc-name','lc-aliases','lc-find'].includes(e.target.id)){fail('');draw();}},
      choose(e){const a=candidates[+e.dataset.v];if(!a)return;const box=$('#lc-aliases');box.value=[...box.value.split('\n').filter(s=>s.trim()),a].join('\n');draw();},
      save(){
        const n=ledgerText($('#lc-name').value,80),list=[],keys=new Set();
        for(const raw of $('#lc-aliases').value.split('\n')){const a=ledgerText(raw,120),k=merchantKey(a);if(k&&!keys.has(k)){keys.add(k);list.push(a);}}
        if(!n||!list.length||list.length>20)return fail(uiWord('Enter a merchant and one to twenty descriptions.'));
        if(groups.some(x=>x!==g&&merchantKey(x.n)===merchantKey(n)))return fail(uiWord('That merchant name is already used.'));
        if(groups.some(x=>x!==g&&x.aliases.some(a=>keys.has(merchantKey(a)))))return fail(uiWord('A description belongs to another merchant.'));
        const next={id:g?g.id:newId(),n,aliases:list};
        state().merchants=groups.filter(x=>x!==g).concat(next);finish(()=>merchantDetails(next.id));
      },
      drop(){const old=groups.slice();state().merchants=groups.filter(x=>x!==g);finish(merchants);
        toast(uiWord('Merchant group removed.'),()=>{state().merchants=old;touchCore();render();merchants();});},
      back:()=>g?merchantDetails(g.id):merchants()
    });
  }

  // Physical cash is fungible. Allocate chronologically to the oldest available cash only as an estimate.
  // The balance uses the same time cutoff and inclusion criteria as cashNow(), including non-budget cash payments.
  function cashSummary(){
    const at=core.cash.at,opening=core.cash.base, prior=state().cash.slice().reverse().find(r=>r.at===at);
    const known=at>0&&companionMoney(opening)&&(!prior||prior.cu===core.cur);
    const rows=all().filter(i=>!i.h&&cashAfterCheckpoint(i,at)&&(i.x==='atm'||i.m==='cash'&&i.x!=='refund'&&i.x!=='refundin'))
      .sort((a,b)=>a.d.localeCompare(b.d)||a.t-b.t||(a.x==='atm'?-1:0)-(b.x==='atm'?-1:0)||a.id.localeCompare(b.id));
    const valid=rows.every(i=>companionMoney(i.a)&&i.a>0);
    const buckets=known?[{id:'',d:iso(new Date(at)),a:opening,left:opening,used:0,payments:[]}]:[];
    let withdrawn=0,spent=0,unfunded=0,cursor=0;const unmatched=[];
    for(const i of rows){
      if(!companionMoney(i.a)||i.a<=0)continue;
      if(i.x==='atm'){withdrawn+=i.a;buckets.push({id:i.id,d:i.d,a:i.a,left:i.a,used:0,payments:[]});}
      else{
        spent+=i.a;let due=i.a;
        while(due>0&&cursor<buckets.length){const b=buckets[cursor],take=Math.min(b.left,due);b.left=r2(b.left-take);b.used=r2(b.used+take);due=r2(due-take);if(take>0)b.payments.push({id:i.id,a:take});if(b.left<=0)cursor++;else if(!take)break;}
        if(due>0)unmatched.push({id:i.id,a:due});unfunded=r2(unfunded+due);
      }
    }
    const calculated=cashNow().v;
    return {at,opening,known,withdrawn:r2(withdrawn),spent:r2(spent),hand:r2(placeDelta('cash',at)+(core.cash.c||0)),expected:calculated,buckets,unfunded,unmatched,rows,
      valid:valid&&Number.isFinite(calculated)&&companionMoney(r2(withdrawn))&&companionMoney(r2(spent)),future:rows.some(i=>i.t>Date.now()||i.d>todayKey())||at>Date.now()};
  }
  function readCash(raw){return receiptUnits(raw).some(c=>c!==core.cur)?null:amountValue(raw);}
  function recordCashCount(actual){
    const s=cashSummary(),at=Date.now();
    if(!companionMoney(actual)||!s.valid||s.future)return false;
    const row={at,cu:core.cur,actual,withdrawn:s.withdrawn,spent:s.spent,from:s.at>0&&s.at<at?s.at:0,expected:s.known?s.expected:null};
    batch(()=>{state().cash=state().cash.filter(r=>r.at!==at).concat(row).slice(-24);core.cash={base:actual,at};touchCore();});
    return true;
  }
  function cash(){
    const s=cashSummary();
    const breakdown=box(line(t('Opening cash'),s.known?rs(s.opening):t('Not confirmed'))+line(t('ATM withdrawals'),rs(s.withdrawn))+
      line(t('Logged cash payments'),rs(s.spent))+(s.hand?line(t('Noted by hand'),rs(s.hand)):'')+line(t('Estimated cash in hand'),s.known&&s.valid?rs(s.expected):t('Not confirmed'),s.known&&s.expected<0));
    const list=s.known&&s.valid?s.buckets.filter(b=>b.id).map(b=>box(line(t('Withdrawal')+' · '+formatDate(b.d),rs(b.a))+line(t('Estimated spent'),rs(b.used))+line(t('Estimated remaining'),rs(b.left))+btn('allocation','Review cash payments',b.id,true)+btn('withdrawal','Open withdrawal',b.id,true))).join(''):
      s.rows.filter(i=>i.x==='atm').map(i=>box(line(t('Withdrawal')+' · '+formatDate(i.d),rs(i.a))+btn('withdrawal','Open withdrawal',i.id,true))).join('');
    show('Cash reconciliation',breakdown+
      (!s.known?hint('Count your cash first. Without an opening count, the app cannot tell how much should be left.'):hint('Withdrawals add to cash, and recorded cash payments use the oldest available money first. Individual withdrawal figures are estimates.'))+
      (s.known&&s.unfunded>0?box(line(t('Payments without recorded cash'),rs(s.unfunded),true)+btn('unmatched','Review cash payments','',true))+hint('Some payments came before enough cash was recorded. A later withdrawal cannot explain an earlier payment.'):'')+
      (s.future||!s.valid?hint('Check the dates and amounts of your cash records before comparing a count.'):'')+
      moneyField(uiWord('Cash you counted'),'lc-cash','','')+error+stack(btn('compare','Compare cash')+btn('log','Log cash expense','',true)+btn('history','Previous cash counts','',true))+
      (s.known&&s.valid&&s.buckets[0]?.a>0?box(line(t('Opening cash used'),rs(s.buckets[0].used))+btn('allocation','Review cash payments','',true)):'')+
      (list?'<h3>'+t('Withdrawal breakdown')+'</h3>'+list:'')+
      (s.known&&s.valid&&!list?hint('No ATM withdrawals since your last count.'):''),
      {compare(){const a=readCash($('#lc-cash').value);if(!companionMoney(a))return fail(uiWord('Enter a valid cash amount in your own currency.'));if(!s.valid||s.future)return fail(uiWord('Check the dates and amounts of your cash records before comparing a count.'));cashCompare(a);},
       log:()=>spendSheet('',{d:todayKey(),m:'cash',k:''}),history:cashHistory,withdrawal:e=>spendSheet(e.dataset.v),allocation:e=>cashPayments(e.dataset.v),unmatched:()=>cashPayments(null)});
  }
  function cashPayments(id){
    const s=cashSummary(),b=id===null?null:s.buckets.find(x=>x.id===id);
    if(!s.known||!s.valid||(id!==null&&!b))return cash();
    const payments=id===null?s.unmatched:b.payments;
    show(id===null?'Payments without recorded cash':id?'Withdrawal breakdown':'Opening cash',box(
      b?line(t('Available cash'),rs(b.a))+line(t('Estimated spent'),rs(b.used))+line(t('Estimated remaining'),rs(b.left)):
      line(t('Payments without recorded cash'),rs(s.unfunded)))+
      hint('Allocation is an estimate, not a confirmed link to a specific bank withdrawal.')+
      (payments.length?payments.map(p=>{const f=findSpend(p.id);if(!f)return '';const i=f.it;return '<button class="cp-event bt-box" data-sact="spend" data-v="'+esc(i.id)+'"><span>'+spendName(i)+'<small>'+formatDate(i.d)+'</small></span><strong>'+rs(p.a)+'</strong><span aria-hidden="true">›</span></button>';}).join(''):hint('No cash payments allocated yet.'))+
      btn('back','Cash reconciliation','',true),{back:cash,spend:e=>A.edit({dataset:{id:e.dataset.v}})});
  }
  function cashCompare(actual){
    const s=cashSummary(),cu=core.cur,diff=r2(actual-s.expected);
    const title= s.known ? diff===0?'Cash matches':diff<0?'Less cash than expected':'More cash than expected':'Set opening cash';
    show(title,box(line(t('Cash counted'),rs(actual))+line(t('Expected cash'),s.known?rs(s.expected):t('Not confirmed'))+
      (s.known?line(t('Difference'),rs(diff),diff!==0):''))+
      hint('Review any difference. Confirming uses this count as your new opening cash balance, without creating an expense or income.')+error+
      stack(btn('confirm','Confirm cash count')+btn('back','Back','',true)),{
      back:cash,confirm(){const now=cashSummary();
        if(core.cur!==cu||!now.valid||now.future||now.at!==s.at||now.expected!==s.expected||now.known!==s.known||now.withdrawn!==s.withdrawn||now.spent!==s.spent)return fail(uiWord('Cash records changed. Compare again.'));
        if(!recordCashCount(actual))return fail(uiWord('Cash records changed. Compare again.'));
        render();cashHistory();toast(uiWord('Cash count saved.'));
      }
    });
  }
  function cashHistory(){
    const list=state().cash.slice().reverse();
    show('Previous cash counts',hint('Saved cash counts are checkpoints, not transactions. Earlier differences are kept for review.')+
      (list.length?list.map(r=>box('<h3>'+stamp(r.at)+'</h3>'+line(t('Cash counted'),amountIn(r.cu,r.actual))+
        line(t('ATM withdrawals'),amountIn(r.cu,r.withdrawn))+line(t('Logged cash payments'),amountIn(r.cu,r.spent))+
        (r.expected!=null?line(t('Expected cash'),amountIn(r.cu,r.expected))+line(t('Difference'),amountIn(r.cu,r.actual-r.expected),Math.abs(r.actual-r.expected)>0.0001):hint('Opening count')))).join(''):hint('No cash counts yet.'))+
      btn('back','Cash reconciliation'),{back:cash});
  }
  return {historyList,history,merchants,merchantFromSpend,merchantName,merchantTitle,rawMerchant,cash,cashSummary,cashHistory,recordCashCount,readCash};
})();
Object.assign(A,{lchistory:()=>ledgerCompanion.historyList(),lcmerchant:()=>ledgerCompanion.merchants(),lccash:()=>ledgerCompanion.cash()});
