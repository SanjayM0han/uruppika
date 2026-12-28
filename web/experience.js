// Offline presentation preferences. Defaults keep the familiar layout and colours.
function normalizeExperience(raw){
  const o=isObj(raw)?raw:{};
  return {reduced:o.reduced===true,haptics:o.haptics!==false,onehand:o.onehand===true};
}
const experience=(()=>{
  const pref=()=>toolsState().experience;
  const t=s=>esc(uiWord(s));
  const keep=s=>'<span data-keep>'+esc(s)+'</span>';
  const btn=(act,label,id='',disabled=false)=>'<button type="button" class="btn quiet" data-sact="'+act+'" data-v="'+esc(id)+'"'+(disabled?' disabled':'')+'>'+t(label)+'</button>';
  const hint=s=>'<p class="hint">'+t(s)+'</p>';
  const years=()=>[...new Set([today().getFullYear(),...Object.keys(months).map(k=>Number(k.slice(0,4))).filter(y=>y>0&&y<=today().getFullYear())])].sort((a,b)=>b-a);
  function annual(y){
    const end=todayKey(), ms=Array.from({length:12},(_,i)=>({k:y+'-'+pad(i+1),items:[],total:0}));
    for(const m of ms){
      m.items=(months[m.k]?.items||[]).filter(i=>!i.h&&!i.o&&i.d<=end);
      m.total=sum(m.items.map(i=>i.a));
    }
    const items=ms.flatMap(m=>m.items);
    return {ms,items,total:sum(ms.map(m=>m.total)),days:new Set(items.map(i=>i.d)).size,cats:breakdown(items)};
  }

  function recap(y=today().getFullYear(),page=0){
    const ys=years(); if(!ys.includes(y))y=ys[0];
    const d=annual(y), n=d.items.length, active=d.ms.filter(m=>m.items.length).length, count=n?4:1;
    page=clamp(page,0,count-1);
    const heading=['Your year in spending','Month by month','Where it went','Your recorded highlights'][page];
    const max=Math.max(1,...d.ms.map(m=>m.total)), bar=m=>'<button type="button" class="ex-month" data-sact="month" data-v="'+m.k+'"'+(!m.items.length?' disabled':'')+' aria-label="'+esc(monthName(m.k)+': '+(m.items.length?rs(m.total):uiWord('No recorded spends')))+'"><span class="ex-month-track"><i style="height:'+(HIDE?0:Math.round(m.total/max*100))+'%"></i></span><span>'+esc(MON[+m.k.slice(5)-1])+'</span></button>';
    const stat=(label,value)=>'<div class="ex-stat"><span>'+t(label)+'</span><strong data-keep>'+value+'</strong></div>';
    let h='<label class="ex-year" for="ex-year">'+t('Year')+'<select id="ex-year">'+ys.map(a=>'<option value="'+a+'"'+(a===y?' selected':'')+'>'+a+'</option>').join('')+'</select></label>';
    h+='<section class="ex-story" id="ex-story" aria-label="'+t(heading)+'"><h2>'+t(heading)+'</h2>';
    if(!n)h+=hint('No recorded spends in this year yet.');
    else if(page===0)h+='<div class="ex-amount" data-keep>'+rs(d.total)+'</div><p>'+t('Recorded daily spending')+'</p><div class="ex-stats">'+stat('Months with spends',active+' / 12')+stat('Days with spends',d.days)+stat('Transactions',n)+'</div>';
    else if(page===1)h+=hint('Tap a month to see its recorded spends.')+'<div class="ex-months">'+d.ms.map(bar).join('')+'</div>'+hint('Months without logs are not zero-spend months.');
    else if(page===2){
      h+='<ul class="list ex-cats">'+(HIDE?d.cats.slice().sort((a,b)=>a.cat.name.localeCompare(b.cat.name)):d.cats).slice(0,6).map(c=>'<li><button type="button" class="row" data-sact="category" data-v="'+esc(c.cat.id)+'"><span class="row-main"><span class="row-title">'+(c.cat.own?keep(c.cat.name):t(c.cat.name))+'</span><span class="row-meta">'+c.n+' · '+t('Transactions')+'</span></span><span class="amt">'+rs(c.total)+'</span></button></li>').join('')+'</ul>'+hint('Tap a category to explore its spends.');
    }else{
      const top=d.items.slice().sort((a,b)=>b.a-a.a||b.d.localeCompare(a.d))[0],first=d.items.reduce((a,b)=>a.d<b.d?a:b),last=d.items.reduce((a,b)=>a.d>b.d?a:b);
      h+='<div class="ex-stats">'+stat('Average per recorded spending day',rs(d.total/d.days))+stat('Largest recorded spend',rs(top.a))+'</div><p>'+esc(dayYear(fromIso(first.d)))+' – '+esc(dayYear(fromIso(last.d)))+'</p>'+btn('spend','View largest spend',top.id);
    }
    h+='</section>'+hint('Based only on recorded daily spends; incomplete logs do not represent all spending.')+
      (count>1?'<div class="ex-pagination"><button type="button" class="nav-b" data-sact="prev" aria-label="'+t('Previous page')+'"'+(page===0?' disabled':'')+'>‹</button><span aria-live="polite" data-keep>'+(page+1)+' / '+count+'</span><button type="button" class="nav-b" data-sact="next" aria-label="'+t('Next page')+'"'+(page===count-1?' disabled':'')+'>›</button></div>':'')+
      '<div class="stack">'+btn('report','Year report card')+'</div>';
    openSheet(uiWord('Annual spending recap'),h,{noFocus:true,prev:()=>recap(y,page-1),next:()=>recap(y,page+1),
      input:e=>{if(e.target.id==='ex-year')recap(+e.target.value,0);},
      month:e=>details(y,page,d.ms.find(m=>m.k===e.dataset.v)?.items||[],monthName(e.dataset.v)),
      category:e=>details(y,page,d.items.filter(i=>catOf(i.c).id===e.dataset.v),catOf(e.dataset.v).name),
      spend:e=>spendSheet(e.dataset.v),report:()=>yearCardSheet(y),
      init(){
        const el=$('#ex-story');
        if(motionOK()&&el.animate)el.animate([{opacity:.4,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
        let start=null;
        el.addEventListener('touchstart',e=>{start=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,id:e.touches[0].identifier}:null;},{passive:true});
        el.addEventListener('touchcancel',()=>{start=null;},{passive:true});
        el.addEventListener('touchend',e=>{const s=start;start=null;const p=e.changedTouches[0];if(!s||!p||p.identifier!==s.id||e.touches.length)return;
          const dx=p.clientX-s.x,dy=p.clientY-s.y,next=page+(dx<0?1:-1);
          if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.8&&next>=0&&next<count){if(e.cancelable)e.preventDefault();recap(y,next);}
        },{passive:false});
      }
    });
  }
  function details(y,page,items,title,limit=80){
    const rows=items.slice().sort((a,b)=>b.d.localeCompare(a.d)||b.t-a.t);
    openSheet(title,'<p class="lede">'+rows.length+' '+t('Transactions')+' · '+rs(sum(rows.map(i=>i.a)))+'</p><ul class="list" id="ex-details">'+rows.slice(0,limit).map(i=>'<li><button class="row" data-sact="spend" data-v="'+esc(i.id)+'"><span class="row-main"><span class="row-title">'+(i.n?keep(i.n):catOf(i.c).own?keep(catOf(i.c).name):t(catOf(i.c).name))+'</span><span class="row-meta">'+esc(dayYear(fromIso(i.d)))+'</span></span><span class="amt">'+rs(i.a)+'</span></button></li>').join('')+'</ul><div class="stack">'+(rows.length>limit?btn('more','Show more'):'')+btn('back','Back to recap')+'</div>',{noFocus:true,spend:e=>spendSheet(e.dataset.v),more:()=>details(y,page,items,title,limit+80),back:()=>recap(y,page)});
  }
  let selected='';
  function accounts(){
    const cn=cashNow(), rows=Object.keys(core.accts).map(k=>({id:'a:'+k,title:acctName(k),kind:'Bank account',value:core.accts[k].u?t('Not set'):rs(core.accts[k].b),act:'acct',key:k,icon:'bank'}));
    core.wallets.forEach(w=>rows.push({id:'w:'+w.id,title:w.name,kind:w.kind==='bank'?'Bank account':w.kind==='gift'?'Gift card':'Wallet',value:walletShow(w),act:'wallet',key:w.id,icon:w.kind==='gift'?'gift':'wallet'}));
    rows.push({id:'cash',title:uiWord('Cash in hand'),kind:'Cash',value:cn.set?rs(cn.v):t('Not set'),act:'cash',key:'',icon:'atm'});
    core.cards.filter(c=>c.kind==='credit').forEach(c=>{const u=cardUse(c);rows.push({id:'c:'+c.id,title:c.name,kind:'Credit card · recorded used',value:rs(u.used),act:'editcard',key:c.id,icon:'card'});});
    if(rows.length<2)return '';
    if(!rows.some(r=>r.id===selected))selected=rows[0].id;
    return '<section class="ex-carousel" aria-label="'+t('Account overview')+'"><div class="ex-carousel-head"><h2>'+t('Account overview')+'</h2><div class="ex-controls"><button type="button" class="nav-b" data-act="exprev" aria-label="'+t('Previous account')+'">‹</button><span id="ex-account-count" data-keep aria-live="polite"></span><button type="button" class="nav-b" data-act="exnext" aria-label="'+t('Next account')+'">›</button></div></div><div class="ex-rail" id="ex-rail">'+rows.map(r=>'<button type="button" class="ex-account" data-act="exaccount" data-ex-act="'+r.act+'" data-id="'+esc(r.key)+'" data-ex-id="'+esc(r.id)+'">'+ico(r.icon)+'<span class="ex-account-kind">'+t(r.kind)+'</span><span class="ex-account-name" data-keep>'+esc(r.title)+'</span><strong data-keep>'+r.value+'</strong><span class="ex-account-link">'+t('View details')+' ›</span></button>').join('')+'</div></section>';
  }
  function carousel(){
    const rail=$('#ex-rail'); if(!rail)return;
    const cards=[...rail.children], prev=$('[data-act=exprev]'),next=$('[data-act=exnext]'),count=$('#ex-account-count');
    const position=i=>cards[i].offsetLeft-cards[0].offsetLeft;
    const nearest=()=>cards.reduce((best,c,i)=>Math.abs(position(i)-rail.scrollLeft)<Math.abs(position(best)-rail.scrollLeft)?i:best,0);
    const update=i=>{selected=cards[i].dataset.exId;prev.disabled=i===0;next.disabled=i===cards.length-1;count.textContent=(i+1)+' / '+cards.length;};
    let idx=Math.max(0,cards.findIndex(c=>c.dataset.exId===selected));
    rail.scrollLeft=position(idx);update(idx);
    let timer;
    rail.addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(rail.isConnected)update(nearest());},90);},{passive:true});
    rail._move=delta=>{idx=clamp(nearest()+delta,0,cards.length-1);rail.scrollTo({left:position(idx),behavior:motionOK()?'smooth':'auto'});update(idx);};
    rail.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();rail._move(e.key==='ArrowLeft'?-1:1);cards[idx].focus({preventScroll:true});}});
  }
  const options=[['reduced','Reduce motion','Respect your preference for fewer animations.'],['haptics','Haptic feedback','Touch feedback on supported phones.'],['onehand','One-handed mode','Keep quick actions within reach when scrolling Home.']];
  function settings(){
    return '<h2>'+t('Interaction and accessibility')+'</h2><div class="ex-settings">'+options.map(([k,label,desc])=>'<button type="button" class="row ex-option" role="switch" aria-checked="'+pref()[k]+'" data-act="expref" data-v="'+k+'"><span class="row-main"><span class="row-title">'+t(label)+'</span><span class="row-meta">'+t(desc)+'</span></span><span class="ex-switch" aria-hidden="true"></span></button>').join('')+'</div>';
  }
  function dock(){
    const d=$('#ex-dock');if(!d)return;
    const a=$('.home-actions');
    const show=core.x&&pref().onehand&&cur==='home'&&a&&a.getBoundingClientRect().bottom<0&&!document.body.classList.contains('kb')&&sheet.hidden;
    if(show){const bottom=($('.tabs').offsetHeight+8)+'px';if(d.style.bottom!==bottom)d.style.bottom=bottom;}
    if(d.hidden===!!show)d.hidden=!show;
  }
  const queueDock=frameOnce(dock,requestAnimationFrame,setTimeout,clearTimeout);
  function prepare(){
    document.documentElement.dataset.reduceMotion=String(pref().reduced);
    carousel();
    if(cur==='home'){
      const p=toolsState().companion.home;
      for(const [k,s] of Object.entries({shortcuts:'#home-short',upcoming:'#upcoming',money:'#my-accounts',week:'.week-panel'})){
        const el=$(s);if(el)el.classList.toggle('ex-compact',p.compact.includes(k));
      }
      if(pref().onehand){
        const d=document.createElement('div');d.id='ex-dock';d.hidden=true;d.innerHTML='<button type="button" class="btn" data-act="exlog">'+uiIcon('add')+t('Log spend')+'</button><button type="button" class="btn quiet" data-act="cpsearch">'+uiIcon('search')+t('Search')+'</button>';
        view.append(d);queueDock();
      }
    }
  }
  window.addEventListener('scroll',queueDock,{passive:true});window.addEventListener('resize',queueDock,{passive:true});
  const observer=new MutationObserver(queueDock);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(sheet,{attributes:true,attributeFilter:['hidden']});
  return {pref,annual,recap,accounts,settings,prepare,move:d=>$('#ex-rail')?._move?.(d)};
})();
Object.assign(A,{
  exrecap:()=>experience.recap(),exyear:()=>experience.recap(viewYear),
  excategory:e=>A.catmonth(e),
  exaccount:e=>{const a=e.dataset.exAct;if(['acct','wallet','cash','editcard'].includes(a))A[a](e);},
  exprev:()=>experience.move(-1),exnext:()=>experience.move(1),
  expref:e=>{const k=e.dataset.v,p=experience.pref();if(!['reduced','haptics','onehand'].includes(k))return;p[k]=!p[k];touchCore();render();},
  exlog:()=>{if(cur!=='home')go('home');window.scrollTo(0,0);toggleEntry(true);$('#q-amt')?.focus();}
});
