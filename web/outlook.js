// Offline spending projections. Missing days are unknown, never zero.
// The current day is deliberately not a training observation.
const outlook=(()=>{
  const t=s=>esc(uiWord(s)), observed=x=>Number.isFinite(x)&&x>=0;
  function sample(days){
    if(days.length!==14)return {count:0,ready:false,pace:null,change:null};
    const known=days.filter(observed), a=days.slice(0,7), b=days.slice(7), recent=b.filter(observed);
    const ready=known.length>=12&&a.filter(observed).length>=6&&recent.length>=6;
    const mean=xs=>xs.reduce((sum,v)=>sum+v,0)/xs.length;
    // Week-on-week comparisons are only for two complete, equal windows.
    const change=ready&&known.length===14&&mean(a)>0?100*(mean(b)/mean(a)-1):null;
    return {count:known.length,ready,pace:ready?mean(known):null,change};
  }
  function project(s,elapsed,spent,todaySpent,remaining,allowance,scale=100){
    const logged=elapsed.filter(observed).length, totalDays=elapsed.length;
    const coverage=totalDays===0||logged>=Math.ceil(.8*totalDays);
    const base={...s,logged,totalDays,ready:false};
    if(!s.ready||!coverage||!Number.isInteger(remaining)||remaining<1||remaining>31||
      ![spent,todaySpent,allowance,scale,s.pace].every(observed)||todaySpent>spent||scale<=0)return base;
    const round=v=>Math.round(v*scale)/scale;
    // Don't count today's recorded spending twice or assume that the day is over.
    const expected=round(spent+Math.max(0,s.pace-todaySpent)+s.pace*(remaining-1));
    const over=round(expected-allowance);
    return {...base,ready:true,expected,allowance:round(allowance),spent:round(spent),
      over,remaining,risk:remaining>1&&over>0&&over>=Math.max(1/scale,allowance*.05)};
  }
  function observations(start,n){
    const ix=index();
    return Array.from({length:n},(_,i)=>{
      const d=iso(addDays(start,i)), row=ix.byDay[d];
      return checked(d)?Math.max(0,row?.total||0):null;
    });
  }
  function history(){return renderRead('outlookHistory',0,()=>sample(observations(addDays(today(),-14),14)));}
  function estimate(start,end,allowance,spent,planned){
    const now=today(), elapsed=diffDays(start,now), remaining=diffDays(now,end), s=history();
    if(storageBlocked||elapsed<0||elapsed>31)return {...s,ready:false,logged:0,totalDays:0};
    const f=project(s,observations(start,elapsed),spent,index().byDay[iso(now)]?.total||0,remaining,allowance,CUR().m);
    return {...f,planned,end:iso(end),last:iso(addDays(end,-1))};
  }
  function cycleEstimate(){return renderRead('outlookCycle',0,()=>{
    const ci=cycle(), allowance=ci.rec?ci.money:limitsTotal(ci.from,ci.span);
    return estimate(ci.from,ci.end,allowance,ci.spent,!!ci.rec);
  });}
  function month(){
    const now=today(),start=new Date(now.getFullYear(),now.getMonth(),1),end=new Date(now.getFullYear(),now.getMonth()+1,1);
    const f=estimate(start,end,limitsTotal(start,diffDays(start,end)),rangeTotal(start,now),false);
    return f.ready?{total:f.expected,spent:f.spent,pace:f.pace,limit:f.allowance,left:f.remaining-1,coverage:f.count}:null;
  }
  const stat=(label,value,cls='')=>'<div class="outlook-stat '+cls+'"><span>'+t(label)+'</span><strong data-keep>'+value+'</strong></div>';
  const ratio=(n,d)=>'<span data-keep>'+n+' / '+d+'</span>';
  function summary(){
    if(simpleOn()||storageBlocked)return '';
    const f=cycleEstimate();
    // The existing contextual card owns the warning when it is already showing this forecast.
    if(smartHome.focusData()?.kind==='outlook')return '';
    return '<button type="button" class="outlook-link" data-act="outlook">'+
      '<span><strong>'+t('Spending outlook')+'</strong><small>'+t(f.ready?'Based on recorded days':'Needs more recorded days')+'</small></span>'+
      '<span class="outlook-link-right">'+(f.ready&&!HIDE?'<b data-keep>'+rs(f.pace)+'</b><small>'+t('per day')+'</small>':'')+
      '<span aria-hidden="true">›</span></span></button>';
  }
  function open(){
    const f=cycleEstimate(), money=v=>rs(v), privacy=HIDE;
    let h='<div id="outlook-body" class="outlook-body">'+
      '<p class="hint">'+t('An estimate of daily spending, not your bank balance or guaranteed savings.')+'</p>'+
      '<div class="outlook-coverage"><span>'+t('Recorded days (last 14)')+'</span>'+ratio(f.count,14)+'</div>'+
      (f.totalDays?'<div class="outlook-coverage"><span>'+t('Recorded days in this cycle')+'</span>'+ratio(f.logged,f.totalDays)+'</div>':'');
    if(f.ready){
      h+='<div class="outlook-hero"><span>'+t('Estimated spending before payday')+'</span><strong data-keep>'+money(f.expected)+'</strong><small data-keep>'+esc(dayYear(fromIso(f.last)))+'</small></div>'+
        '<div class="outlook-stats">'+stat('Average recorded day',money(f.pace))+stat('Recorded so far',money(f.spent))+
        stat(f.planned?'Salary plan spending allowance':'Combined daily limits',money(f.allowance))+
        (privacy?'':stat(f.over>0?'Estimated over allowance':'Estimated unused allowance',money(Math.abs(f.over)),f.over>0?'outlook-over':''))+'</div>';
      if(!privacy&&f.change!==null)h+='<div class="outlook-coverage"><span>'+t('Last 7 vs previous 7 complete days')+'</span><strong data-keep>'+ (f.change>0?'+':'')+Math.round(f.change)+'%</strong></div>';
      h+='<p class="hint">'+t('Assumes the recorded daily pace continues. Missing or unlogged expenses can change the result; bills, transfers and held payments are excluded.')+'</p>';
    }else h+='<div class="outlook-empty"><strong>'+t('Not enough history for a reliable estimate')+'</strong><p>'+t('Log spending or mark no-spend days. At least 12 of the last 14 days (6 in each week) and 80% of elapsed cycle days are needed.')+'</p></div>';
    h+='</div><div class="stack"><button type="button" class="btn quiet" data-sact="spends">'+t('View spending')+'</button><button type="button" class="btn" data-sact="done">'+t('Done')+'</button></div>';
    openSheet(uiWord('Spending outlook'),h,{spends(){closeSheet();A.allspends();},done:closeSheet});
  }
  return {sample,project,observations,history,cycleEstimate,month,summary,open};
})();
Object.assign(A,{outlook:()=>outlook.open()});

// Both transforms are driven by the same clamped budget share. The stage is
// deliberately neutral when amounts are hidden, even during a privacy toggle.
function landscapeState(spent,limit,hidden){
  const fraction=hidden?0:Math.max(0,Math.min(1,limit>0?spent/limit:spent>0?1:0));
  const used=Number.isFinite(fraction)?fraction:0;
  return {used,scale:1-.38*used,sun:1-.57*used,travel:48*used-7};
}
