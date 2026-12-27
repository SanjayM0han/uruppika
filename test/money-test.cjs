// Run with node test/money-test.cjs. Exercise the shipped functions with a fixed
// local day and synthetic ledger, without an Android bridge or DOM.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {test}=require('node:test'), assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'../web',name),'utf8');
const html=read('index.html');
function part(start,end){
  const i=html.indexOf(start), j=html.indexOf(end,i);
  assert.ok(i>=0 && j>i,start);
  return html.slice(i,j);
}
const source=[
  part('const sum = a =>','const addDays ='),
  part('const CURS =','const pct ='),
  part('function amountValue(','/* The + button'),
  part('function whoKey(','function unpaidBills('),
  part('const TWIN_CLASS =','function twinFill('),
  part('function findSpend(','function allocate('),
  part('const owes =','/* Money that came in.'),
  part('function goalsFor(','const SAVE_RE ='),
  part('function unpaidBills(','function salaryIn('),
  part('function ratePair(','const rateShown ='),
  part('const rateFrom =','const rateLine ='),
  part('const rateRowRead =','/* Your own currency is changed.'),
  part('function normX(','const monYear ='),
  part('const srcOf =','const dupOk ='),
  part('function cashbackCard(','function cbSheet('),
  read('budget-tools.js'), read('receipt.js'), read('performance.js'),
  'globalThis.rows=budgetTools.cashbackRows;'
].join('\n');
const day='2026-12-10';
function app(cur='INR'){
  const cards=[{id:'a',name:'First',kind:'credit',last:'1234'},{id:'b',name:'Second',kind:'credit',last:'5234'}];
  const core={cur,cards,seen:[],accts:{},x:{tools:{},cb:[]}};
  const months={'2026-12':{items:[]},'2026-11':{items:cards.map(c=>({a:100,d:'2026-11-12',m:'card',k:c.id}))}};
  const ctx=vm.createContext({A:{},core,months,draft:{amt:''},today:()=>new Date(2026,11,10),fxRate:()=>23});
  const empty=()=>({});
  Object.assign(ctx,{isObj:v=>!!v&&typeof v==='object'&&!Array.isArray(v),newId:()=>'sample1',
    normMore:empty,normalizeCompanion:empty,normalizeLedgerTools:empty,normalizeExperience:empty,normalizeSmartHome:empty});
  vm.runInContext(source,ctx);
  return ctx;
}
test('receipt reads the whole grouped total, including narrow spaces',()=>{
  const a=app();
  for(const total of ['₹1 250.00','INR 1\u202f250','1 250.00 Rs.','1250 ₹','1,250/-'])
    assert.equal(a.receiptFields('TOTAL '+total).total,1250,total);
});
test('malformed spacing needs review instead of a guessed suffix',()=>{
  const r=app().receiptFields('Total 90\nGRAND TOTAL 12 34');
  assert.ok(r.checkTotal && r.total==='');
});
test('travel receipts preserve home totals and check conflicting units',()=>{
  const a=app();a.core.x.tools.travel='AED';
  for(const [line,amount,code] of [['₹50',50,'INR'],['50INR',50,'INR'],['AED 1 250.00',1250,'AED'],['AED 50 INR','','AED']]){
    const r=a.receiptFields('TOTAL '+line);
    assert.deepEqual([r.total,r.currency],[amount,code]);
  }
});
test('receipt suggestions only include eligible purchases',()=>{
  const a=app();
  a.months['2026-12'].items=['self','atm','refundin','refund','card','save','xfer','lent','manual','bill'].map(x=>({x,d:day,a:50}));
  a.months['2026-12'].items.push({d:day,a:50,h:1},{d:day,a:50,rc:1},{d:day,a:50,g:'atm'});
  assert.deepEqual(Array.from(a.receiptMatches(day,50),r=>r.x),['manual','bill']);
});
for(const cur of ['KWD','OMR','BHD'])test(cur+' receipt and duplicate checks distinguish one minor unit',()=>{
  const a=app(cur), rows=[{id:'1',d:day,t:1,a:10.001},{id:'2',d:day,t:2,a:10.002,nt:1}];
  a.months['2026-12'].items=rows;
  assert.deepEqual(Array.from(a.receiptMatches(day,10.001),x=>x.id),['1']);
  assert.equal(a.dupFind(rows,1).length,0);
  assert.equal(a.firstSimilarPayment(rows,1,()=>'',1000),null);
  rows[1].a=10.001;
  assert.equal(a.dupFind(rows,1).length,1);
  assert.ok(a.firstSimilarPayment(rows,1,()=>'',1000));
});
test('Home blocks an explicit foreign amount without a conversion rate',()=>{
  const a=app();a.draft.amt='AED50';
  assert.equal(a.homeAmount().a,0);
  a.core.x.tools.travel='AED';
  assert.equal(a.homeAmount().a,1150);
  a.draft.amt='₹50';
  assert.equal(a.homeAmount().a,0);
});
test('calculator keeps conflicting currency markers through blur',()=>{
  const a=app();
  for(const id of ['q-amt','cp-amount','cp-received','rc-total','cb-a']){
    a.draft.amt='AED 20+30';
    assert.equal(a.calcOf({id,value:a.draft.amt}),null,id);
    a.draft.amt='₹20+30';
    assert.equal(a.calcOf({id,value:a.draft.amt}),50,id);
  }
});
function credited(a,x){
  a.core.x.cb=[{id:'x',d:day,a:5,n:'',i:'',...x}];
  return a.core.cards.map(c=>a.rows(c,{rate:5}).rows[2].got);
}
test('one credit cannot verify two cards when last digits and name disagree',()=>{
  const a=app();
  assert.deepEqual(credited(a,{i:'1234',n:'Second'}),[5,0]);
  assert.deepEqual(credited(a,{i:'234'}),[0,0]);
  assert.deepEqual(credited(a,{n:' second '}),[0,5]);
});
test('ambiguous or deleted cards cannot receive a different card’s credit',()=>{
  const a=app();a.core.cards[1].name='First';
  assert.deepEqual(credited(a,{n:'First'}),[0,0]);
  assert.deepEqual(credited(a,{n:'First',card:'b'}),[0,5]);
  assert.deepEqual(credited(a,{n:'First',card:'removed'}),[0,0]);
});
test('future credits do not settle prior months',()=>{
  assert.deepEqual(credited(app(),{n:'First',d:'2026-12-11'}),[0,0]);
});
test('cashback summary groups arbitrary labels without mutating the ledger',()=>{
  const a=app();
  a.core.x.cb=['constructor','__proto__','First'].map(n=>({n,d:day,a:5}));
  assert.equal(a.cbRows(2026).by.length,3);
  assert.ok(a.core.x.cb.every(x=>!('_n' in x)));
});
test('bank messages a minor unit apart stay separate even with the same reference',()=>{
  const a=app('KWD');
  const old={a:22.121,c:'d',f:'ref',by:['a'],t:500};
  a.core.twins=[old];
  const m={ref:'ref',ts:700};
  assert.equal(a.twinOf(m,22.122,'d','s'),null);
  assert.equal(a.twinOf(m,22.121,'d','s'),old);
});
test('indexed duplicate suggestions respect all three decimal places',()=>{
  const a=app('OMR');
  const rows=Array.from({length:60},(_,i)=>({d:day,t:i,a:(10000+i)/1000}));
  assert.equal(a.firstSimilarPayment(rows,1,()=>'',1000),null);
  rows.push({...rows[25]});
  assert.equal(a.firstSimilarPayment(rows,1,()=>'',1000)[0],rows[25]);
});
test('cashback survives restore and card renames without matching account deposits',()=>{
  const a=app();
  const data={cb:[
    {id:'1',n:'First',card:'a',a:3,d:day},
    {id:'2',i:'5234',account:1,a:5,d:day},
    {id:'3',i:'1234',a:500,d:'2026-11-31'},
    {id:'4',i:'5234',a:'Infinity',d:day},
    {id:'5',i:'5234',a:1,d:day}
  ]};
  a.core.x=a.normX(JSON.parse(JSON.stringify(a.normX(data))));
  a.core.cards[0].name='Renamed';
  assert.deepEqual(a.core.cards.map(c=>a.rows(c,{rate:5}).rows[2].got),[3,1]);
  assert.equal(a.cbRows(2026).total,9);
});
test('one cashback pool pays the oldest eligible purchase month first',()=>{
  const a=app();
  a.months['2026-10']={items:[{a:100,d:'2026-10-15',m:'card',k:'a'}]};
  a.core.x.cb=[{i:'1234',d:day,a:7},{i:'1234',d:'2026-10-31',a:5}];
  const r=a.rows(a.core.cards[0],{rate:5});
  assert.deepEqual(Array.from(r.rows,x=>x.got),[0,5,2]);
  assert.equal(a.core.x.cb[0].a,7);
});
function receiptSheetFixture(){
  const a=app(), state={};
  a.months['2026-12'].items=[{id:'buy',a:50,d:day,c:'other',n:''}];
  Object.assign(a,{openSheet:(_title,_body,actions)=>{state.actions=actions},receiptReview:()=>{state.review=true},
    toast:(_s,undo)=>{state.undo=undo},tapRow:()=>'',catOf:id=>({id,name:id}),esc:s=>s,
    touchMonth:()=>{},render:()=>{},closeSheet:()=>{}});
  a.receiptMatchSheet('TOTAL 50',{n:'Cafe',c:'food',a:50,d:day},a.receiptMatches(day,50));
  return {a,state,use:()=>state.actions.use({dataset:{id:'buy'}})};
}
test('a stale receipt suggestion cannot attach after a bank update',()=>{
  for(const update of [{h:1},{a:49},{d:'2026-12-09'},{rc:1},{x:'xfer'}]){
    const {a,state,use}=receiptSheetFixture();
    a.updateSpend('buy',update);use();
    assert.ok(state.review && !state.undo);
    assert.equal(a.findSpend('buy').it.n,'');
  }
});
test('undo detaches just the receipt and preserves later edits',()=>{
  const {a,state,use}=receiptSheetFixture();
  use();
  assert.equal(a.findSpend('buy').it.n,'Cafe');
  assert.equal(a.receiptMatches(day,50).length,0);
  a.updateSpend('buy',{n:'Edited',a:51,i:'1234'});
  state.undo();
  const x=a.findSpend('buy').it;
  assert.deepEqual([x.n,x.a,x.i,x.c,!!x.rc],['Edited',51,'1234','other',false]);
});
test('ledger amounts reject currency changes and malformed pasted numbers',()=>{
  const a=app();
  for (const raw of ['AED 50','USD25+5','2xAED10','10₹50','1.2.3','1,25','50/0','-3'])
    assert.equal(a.amountValue(raw),null,raw);
  for(const [raw,n] of [['Rs.500/-',500],['120rs',120],['1 200',1200],['₹2x50+0.25',100.25],['1,25,000.45',125000.45]])
    assert.equal(a.amountValue(raw),n,raw);
});
test('all home and travel combinations use the source precision before conversion',()=>{
  const units=['INR','AED','SAR','QAR','OMR','KWD','BHD','USD','EUR','GBP'];
  const m=c=>['OMR','BHD','KWD'].includes(c)?1000:100;
  for(const home of units){
    const a=app(home);
    for(const travel of units){
      a.core.x.tools.travel=travel;
      const n=1+1/m(travel);
      a.draft.amt=travel+' '+n;
      const expected=home===travel?n:Math.round(n*23*m(home))/m(home);
      assert.equal(a.homeAmount().a,expected,home+' / '+travel);
      a.draft.amt='2x'+(travel==='INR'?'AED':'INR')+'10';
      assert.equal(a.homeAmount().a,0,home+' / '+travel);
    }
  }
});
test('an outstanding 0.001 remains visible and cannot match a larger repayment',()=>{
  const a=app('OMR');
  a.months['2026-12'].items=[{x:'lent',a:10,lg:9.999,lw:'Friend'}];
  assert.equal(a.owedList().length,1);
  assert.equal(a.lentMatches(.002,'').length,0);
  assert.equal(a.lentMatches(.001,'').length,1);
});
test('automatic bill and goal matching requires the right minor unit',()=>{
  const a=app('BHD');
  Object.assign(a,{billDue:()=>({}),goalDue:()=>({}),billAmt:b=>b.amount});
  a.core.bills=[{amount:2.001}];a.core.goals=[{monthly:2.001,saved:0,target:10}];
  for(const match of [a.billsFor,a.goalsFor]){
    assert.equal(match(2.002).length,0);
    assert.equal(match(2.001).length,1);
  }
});
test('manual rates preserve precision and never concatenate malformed input',()=>{
  const a=app();
  for(const [value,want] of [['23.12345',23.12345],['2+3',0],['-23',0],['23.1.1',0],['0x17',0],['',0]]){
    a.$=()=>({value});
    assert.equal(vm.runInContext("rateRowRead('e-fr','AED')",a),want,value);
  }
});
