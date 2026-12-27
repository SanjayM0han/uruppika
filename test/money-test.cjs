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
  part('const sameEnd =','function twinOf('),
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
