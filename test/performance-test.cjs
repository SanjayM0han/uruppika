// Compare the 1.59 hot paths to the prior behaviour and test event coalescing.
// Run without Android or Chromium; timings are synthetic Node measurements.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const file=require('node:path').resolve(__dirname,'../web/performance.js');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(file,'utf8')+'\nglobalThis.api={firstSimilarPayment,recentCategoryMedians,frameOnce,singleDelay};',ctx);
const {firstSimilarPayment:find,recentCategoryMedians:medians,frameOnce,singleDelay}=ctx.api;
const key=w=>String(w||'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,30);
const previous=(rows,min=50)=>{
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(a.d===b.d&&a.a>=min&&Math.abs(a.a-b.a)<.005&&key(a.w)===key(b.w)&&Math.abs(a.t-b.t)<=1800000)return [a,b];
 }
 return null;
};
const ids=p=>p?Array.from(p,x=>x.id):null;
const row=(id,a,t,w='Store',d='2026-12-10')=>({id,a,t,w,d,c:'food'});
const filler=Array.from({length:40},(_,i)=>row('fill'+i,1000+i,0,'Other'+i));
let count=0;function test(name,fn){fn();console.log('PASS',name);count++}
test('small duplicate selection preserves first input pair',()=>assert.deepEqual(ids(find([row('a',90,0),row('b',90,1800000),row('c',90,1)],50,key)),['a','b']));
test('indexed candidates cross amount and time bucket boundaries',()=>{
 const a=[...filler,row('a',80.009,1799999),row('b',80.011,1800001)];
 assert.deepEqual(ids(find(a,50,key)),['a','b']);
});
test('same amount and merchant outside time range is not a match',()=>assert.equal(find([...filler,row('a',60,0),row('b',60,1800001)],50,key),null));
test('amount tolerance stays strict including three-decimal currency',()=>{
 for(const delta of [.004,.005,.006]){const a=[...filler,row('a',100,0),row('b',100+delta,1)];assert.deepEqual(ids(find(a,50,key)),ids(previous(a)));}
});
test('same day, normalized merchant and minimum threshold stay enforced',()=>{
 const a=[...filler,row('a',49,0,'Shop'),row('b',49,1,'SHOP'),row('c',150,0,'Shop'),row('d',150,1,'Shop','2026-12-09'),row('e',150,1,'Other'),row('f',150,2,'S H O P')];
 assert.deepEqual(ids(find(a,50,key)),['c','f']);
});
test('invalid numeric values cannot match and huge finite amounts remain exact',()=>{
 const a=[...filler,row('inf',Infinity,0),row('inf2',Infinity,0),row('badtime',90,Infinity),row('good',1e50,0),row('same',1e50,100)];
 assert.deepEqual(ids(find(a,50,key)),ids(previous(a)));
});
test('preserves earliest pair even when later candidate has lower amount or time',()=>{
 const a=[row('a',90.001,500),row('b',90.004,2000),row('c',90,10),...filler];
 assert.deepEqual(ids(find(a,50,key)),['a','b']);
});
let seed=24721;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
test('300 randomized indexed fixtures exactly agree with the prior pair selector',()=>{
 for(let j=0;j<300;j++){
  const a=Array.from({length:33+rand(140)},(_,i)=>row(i,40+rand(3000)/1000+rand(10)*10,rand(7)*1800000+rand(3000),['Store','S T O R E','Cafe','Shop'+rand(50)][rand(4)],'2026-12-'+(10+rand(3))));
  assert.deepEqual(ids(find(a,50,key)),ids(previous(a)),String(j));
 }
});
test('bounded history median matches older scan and ignores unrequested categories',()=>{
 const d={'2026-09-01':{items:[row('old',99999,0)]},'2026-10-11':{items:[row('a',5,0),row('b',10,0)]},'2026-11-20':{items:[row('c',12,0),row('d',20,0),row('e',99,0),{a:2,c:'travel'}]},'2026-12-08':{items:[row('future',5000,0)]}};
 const got=medians(d,'2026-10-11','2026-12-08',new Set(['food','travel']));
 assert.equal(got.get('food'),12);assert.equal(got.has('travel'),false);
});
test('historical index visits no old transactions',()=>{
 const old={};Object.defineProperty(old,'items',{get(){throw Error('old history visited')}});
 const got=medians({'2020-01-01':old,'2026-11-10':{items:[1,2,3,4,5,6].map(a=>({a,c:'food'}))}},'2026-10-11','2026-12-08',new Set(['food']));
 assert.equal(got.get('food'),4);
});
test('prototype-like category keys are ordinary keys',()=>{
 let r=medians({'2026-11-01':{items:Array.from({length:5},()=>({a:10,c:'__proto__'}))}},'2026-10-11','2026-12-08',new Set(['__proto__']));assert.equal(r.get('__proto__'),10);
});
test('30 scroll/resize events coalesce into one frame',()=>{
 let frames=[],calls=0;const request=frameOnce(()=>calls++,fn=>frames.push(fn));
 for(let i=0;i<30;i++)request();assert.equal(frames.length,1);assert.equal(calls,0);frames.shift()();assert.equal(calls,1);request();frames.shift()();assert.equal(calls,2);
});
test('throttled frame fallback draws once and stale frames cannot draw again',()=>{
 let frames=[],timers=new Map(),calls=0,n=0;const f=frameOnce(()=>calls++,cb=>frames.push(cb),(cb,ms)=>{assert.equal(ms,48);timers.set(++n,cb);return n},id=>timers.delete(id));
 f();f();assert.equal(frames.length,1);const cb=timers.get(1);cb();assert.equal(calls,1);assert.equal(timers.size,0);
 f();frames.shift()();assert.equal(calls,1);frames.shift()();assert.equal(calls,2);assert.equal(timers.size,0);
});
test('notification bursts schedule only one timer, can run again after completion',()=>{
 const timers=new Map();let n=0,calls=0;const d=singleDelay(()=>calls++,4100,(cb,ms)=>{assert.equal(ms,4100);timers.set(++n,cb);return n},id=>timers.delete(id));
 for(let i=0;i<50;i++)d.request();assert.equal(timers.size,1);let f=timers.get(1);timers.delete(1);f();assert.equal(calls,1);d.request();assert.equal(timers.size,1);
});
test('foreground resume cancels pending notification work; new alerts still schedule',()=>{
 const timers=new Map();let n=0,calls=0;const d=singleDelay(()=>calls++,4100,cb=>{timers.set(++n,cb);return n},id=>timers.delete(id));d.request();d.cancel();assert.equal(timers.size,0);assert.equal(calls,0);d.request();assert.equal(timers.size,1);
});
const bench=Array.from({length:2000},(_,i)=>row(i,95,0,'Merchant'+i));
assert.equal(previous(bench),null);assert.equal(find(bench,50,key),null);
const timing=fn=>{const samples=[];for(let i=0;i<3;i++){const t=performance.now();fn();samples.push(performance.now()-t)}return samples.sort((a,b)=>a-b)[1]};
console.log('Synthetic duplicate check (2,000 distinct merchants, same amount/date): prior '+timing(()=>previous(bench)).toFixed(1)+' ms; indexed '+timing(()=>find(bench,50,key)).toFixed(1)+' ms (median of 3, not phone timing)');
console.log(count+' performance checks passed');
