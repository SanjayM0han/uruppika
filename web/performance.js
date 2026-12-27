// Small, deterministic helpers for the hot Home paths. No ledger mutation,
// cross-render cache, new timer loop or persistent diagnostic data.
function firstSimilarPayment(rows, minAmount, merchantKey, minor=100) {
  const ms=1800000, epsilon=.5/minor;
  const candidates=rows.map((r,i)=>({r,i,key:merchantKey(r.w)}))
    .filter(x=>Number.isFinite(x.r.a)&&Number.isFinite(x.r.t));
  const matches=(a,b)=>a.r.d===b.r.d&&a.key===b.key&&a.r.a>=minAmount&&
    Math.abs(a.r.a-b.r.a)<epsilon&&Math.abs(a.r.t-b.r.t)<=ms;
  // Tiny lists avoid the cost of building an index.
  if(candidates.length<=32){
    for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)
      if(matches(candidates[i],candidates[j]))return [candidates[i].r,candidates[j].r];
    return null;
  }
  const bucket=x=>[Math.floor(x.r.a/.01),Math.floor(x.r.t/ms)];
  const key=(x,a,t)=>JSON.stringify([x.r.d,x.key,a,t]);
  const groups=new Map();
  for(const x of candidates){
    const [a,t]=bucket(x),k=key(x,a,t);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(x);
  }
  // Preserve the original first pair in input order. Nearby buckets are only
  // candidates: the original unrounded amount/time comparisons decide.
  for(const x of candidates){
    if(x.r.a<minAmount)continue;
    const [a,t]=bucket(x),seen=new Set();
    let best=null;
    for(let da=-1;da<=1;da++)for(let dt=-1;dt<=1;dt++){
      const k=key(x,a+da,t+dt);
      if(seen.has(k))continue;seen.add(k);
      const list=groups.get(k);if(!list)continue;
      let lo=0,hi=list.length;
      while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid].i<=x.i)lo=mid+1;else hi=mid;}
      for(let j=lo;j<list.length&&(!best||list[j].i<best.i);j++){
        if(matches(x,list[j])){best=list[j];break;}
      }
    }
    if(best)return [x.r,best.r];
  }
  return null;
}

function recentCategoryMedians(byDay, from, before, wanted){
  const values=new Map(), medians=new Map();
  // Use the existing ledger day index, not another scan of every transaction.
  for(const d in byDay){
    if(d<from||d>=before)continue;
    for(const item of byDay[d].items){
      if(!wanted.has(item.c))continue;
      if(!values.has(item.c))values.set(item.c,[]);
      values.get(item.c).push(item.a);
    }
  }
  for(const [cat,arr] of values)if(arr.length>=5){
    arr.sort((a,b)=>a-b);
    medians.set(cat,arr[Math.floor(arr.length/2)]);
  }
  return medians;
}

// The first event schedules one draw; subsequent events use current DOM state.
function frameOnce(draw, request=requestAnimationFrame, fallback=null, cancel=null){
  let pending=null;
  return function(){
    if(pending)return;
    const ticket={timer:null};pending=ticket;
    const invoke=()=>{
      if(pending!==ticket)return;
      pending=null;
      if(ticket.timer!==null&&cancel)cancel(ticket.timer);
      draw();
    };
    request(invoke);
    // A throttled or temporarily invisible WebView may not deliver a frame
    // promptly. One bounded fallback avoids leaving the dock/date stale.
    if(fallback&&pending===ticket)ticket.timer=fallback(invoke,48);
  };
}
// Do not postpone indefinitely during a burst; foreground resume can drain
// immediately, so a stale timer must be cancelled.
function singleDelay(run, delay, schedule=setTimeout, cancel=clearTimeout){
  let timer=null;
  return {
    request(){if(timer===null)timer=schedule(()=>{timer=null;run();},delay);},
    cancel(){if(timer!==null){cancel(timer);timer=null;}}
  };
}
