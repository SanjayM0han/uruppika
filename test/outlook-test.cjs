// Pure calculation regressions, run without an Android device or browser.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dir=require('node:path').resolve(__dirname,'..');
const code=fs.readFileSync(dir+'/web/outlook.js','utf8');
const today=new Date(2026,11,10),day=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
let byDay={},checkins={},ci={from:new Date(2026,11,1),end:new Date(2027,0,1),span:31,spent:1900,money:5500,rec:true};
let blocked=false,hidden=false;
const context={A:{},today:()=>today,addDays:day,iso,fromIso:s=>new Date(s+'T00:00:00'),diffDays:(a,b)=>Math.round((b-a)/86400000),index:()=>({byDay}),
 checked:d=>!!byDay[d]?.items.length||!!checkins[d],cycle:()=>ci,limitsTotal:(start,n)=>n*500,renderRead:(a,b,fn)=>fn(),CUR:()=>({m:100}),
 rangeTotal:(start,end)=>{let sum=0;for(let d=start;d<=end;d=day(d,1))sum+=byDay[iso(d)]?.total||0;return sum},
 get storageBlocked(){return blocked},get HIDE(){return hidden},simpleOn:()=>false,smartHome:{focusData:()=>null},esc:s=>String(s),uiWord:s=>s,rs:n=>hidden?'₹•••':'₹'+n,
 dayYear:iso,openSheet:(title,html)=>{context.sheet={title,html}},closeSheet:()=>{}};
vm.createContext(context);vm.runInContext(code+'\nglobalThis.api={outlook,landscapeState}',context);
const {outlook:o,landscapeState:scene}=context.api;
let n=0;function test(name,fn){fn();n++;console.log('PASS',name)}
const full=Array(14).fill(200),sparse=[...full];sparse[3]=null;sparse[10]=null;
test('complete history pace and equal weeks',()=>{let x=o.sample(full);assert.equal(x.ready,true);assert.equal(x.pace,200);assert.equal(x.change,0)});
test('two missing days are omitted, never zero',()=>{let x=o.sample(sparse);assert.equal(x.count,12);assert.equal(x.pace,200);assert.equal(x.change,null)});
test('missing records concentrated in one week block projection',()=>{let a=[...full];a[0]=a[1]=null;assert.equal(o.sample(a).ready,false)});
test('short or empty history does not create an estimate',()=>{assert.equal(o.sample([]).ready,false);assert.equal(o.sample(Array(14).fill(null)).pace,null)});
test('explicit zero dates are recorded',()=>{let x=o.sample(Array(14).fill(0));assert.equal(x.ready,true);assert.equal(x.pace,0);assert.equal(x.change,null)});
test('weekly comparison requires matched full windows and positive baseline',()=>{assert.equal(o.sample([...Array(7).fill(100),...Array(7).fill(125)]).change,25);assert.equal(o.sample([...Array(7).fill(0),...Array(7).fill(125)]).change,null)});
test('partial today is counted exactly once',()=>{let x=o.project(o.sample(full),Array(9).fill(200),1900,100,22,5500);assert.equal(x.expected,6200);assert.equal(x.over,700);assert.equal(x.risk,true)});
test('today above pace is not reduced by prediction',()=>{let x=o.project(o.sample(full),Array(9).fill(200),2300,500,22,5500);assert.equal(x.expected,6500)});
test('last day only adds unspent estimated pace, no predictive Home warning',()=>{let x=o.project(o.sample(full),Array(9).fill(200),1900,100,1,1700);assert.equal(x.expected,2000);assert.equal(x.risk,false)});
test('cycle record gaps block otherwise adequate recent sample',()=>{assert.equal(o.project(o.sample(full),[200,null,null,200,200],700,100,10,3000).ready,false)});
test('80% cycle coverage accepted exactly',()=>{assert.equal(o.project(o.sample(full),[200,null,200,200,200],900,100,10,3000).ready,true)});
test('under-allowance result is not a cash guarantee',()=>{let x=o.project(o.sample(full),Array(9).fill(200),1900,100,22,6500);assert.equal(x.over,-300);assert.equal(x.risk,false)});
test('small forecast overage does not trigger distracting Home warning',()=>{assert.equal(o.project(o.sample(full),Array(9).fill(200),1900,100,22,6100).risk,false)});
test('minor unit rounding for three-decimal currencies',()=>{let x=o.project(o.sample(Array(14).fill(1.234)),[],.5,.5,2,2,1000);assert.equal(x.expected,2.468);assert.equal(x.over,.468)});
test('invalid inputs are rejected',()=>{for(const args of [[0,100,22,5500],[100,200,22,5500],[1900,100,0,5500],[1900,100,32,5500],[1900,100,22,-1]])assert.equal(o.project(o.sample(full),[],...args).ready,false)});
for(let k=1;k<=14;k++)byDay[iso(day(today,-k))]={total:200,items:[{}]};
byDay[iso(today)]={total:100,items:[{}]};
byDay['2026-12-15']={total:90000,items:[{}]};
test('real adapter ignores current/future days when learning pace',()=>{assert.equal(o.history().count,14);assert.equal(o.history().pace,200);assert.equal(o.cycleEstimate().expected,6200);assert.equal(o.month().total,6200)});
test('others-only day unknown, explicit no-spend check in supplies zero',()=>{let d=iso(day(today,-1));byDay[d]={total:0,items:[],others:[{}]};assert.equal(o.history().count,13);checkins[d]=1;assert.equal(o.history().count,14);assert.equal(o.history().pace,2600/14);byDay[d]={total:200,items:[{}]};delete checkins[d]});
test('no salary plan uses combined scheduled daily limits',()=>{ci.rec=false;let f=o.cycleEstimate();assert.equal(f.planned,false);assert.equal(f.allowance,15500);ci.rec=true});
test('damaged ledger blocks estimate',()=>{blocked=true;assert.equal(o.cycleEstimate().ready,false);assert.equal(o.month(),null);assert.equal(o.summary(),'');blocked=false});
test('forecast sheet no writes and hides values/direction/chart geometry when privacy on',()=>{o.open();assert.match(context.sheet.html,/₹6200/);assert.match(context.sheet.html,/Estimated over allowance/);hidden=true;o.open();assert.doesNotMatch(context.sheet.html,/₹6200|Estimated over allowance|Last 7 vs previous 7/);assert.match(context.sheet.html,/₹•••/);hidden=false});
test('scene full before spending; smooth shrink at 25%, 50%, 75%',()=>{let prev=scene(0,100,false);assert.equal(prev.scale,1);for(const spent of [25,50,75]){const x=scene(spent,100,false);assert.ok(x.scale<prev.scale&&x.sun<prev.sun&&x.travel>prev.travel);prev=x}});
test('scene clamps at exhausted budget and restores after undo',()=>{assert.equal(scene(100,100,false).scale,.62);assert.equal(scene(150,100,false).scale,scene(100,100,false).scale);assert.equal(scene(10,100,false).scale,scene(10,100,false).scale);assert.ok(scene(10,100,false).scale>scene(90,100,false).scale)});
test('amount hiding cannot disclose exact scene progress',()=>{for(const spend of [0,12,100,150])assert.equal(scene(spend,100,true).scale,1);assert.equal(scene(150,100,true).travel,-7)});
test('scene defensive inputs remain finite',()=>{for(const [a,b] of [[0,0],[1,0],[-20,100],[NaN,100]])for(const v of Object.values(scene(a,b,false)))assert.equal(Number.isFinite(v),true)});
console.log(n+' calculation and integration-adapter checks passed');
