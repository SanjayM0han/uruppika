// The real renderer and selector, isolated from the UI and private ledger.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/interface.js'),'utf8');
const start=source.indexOf('const LANDSCAPES ='),end=source.indexOf('function entryLabel()');
assert(start>=0&&end>start);
const ctx={todayKey:()=>'2026-12-26'};
vm.createContext(ctx);vm.runInContext(source.slice(start,end)+'\nglobalThis.api={LANDSCAPES,landscapeChoice,landscapeForDate,landscape}',ctx);
const {LANDSCAPES:scenes,landscapeChoice:choice,landscapeForDate:resolve,landscape:draw}=ctx.api;
const keys=Object.keys(scenes);
let n=0;function test(label,fn){fn();n++;console.log('PASS '+label)}
test('six distinct selectable vistas',()=>assert.deepEqual(keys,['backwaters','tea','coast','paddy','falls','forest']));
test('all existing fixed keys preserved',()=>{for(const k of keys)assert.equal(choice(k),k)});
test('unknown and prototype-like selections fall back',()=>{for(const k of ['__proto__','constructor','toString',null,{},'bad'])assert.equal(choice(k),'backwaters')});
test('daily choice is retained and resolves only to known art',()=>{assert.equal(choice('daily'),'daily');assert(keys.includes(resolve('daily','2026-12-26')))});
test('same local day is deterministic',()=>{for(let i=0;i<20;i++)assert.equal(resolve('daily','2026-12-26'),resolve('daily','2026-12-26'))});
test('rotation visits six scenes once each and repeats on day seven',()=>{const a=Array.from({length:7},(_,i)=>resolve('daily',new Date(Date.UTC(2026,11,26+i)).toISOString().slice(0,10)));assert.equal(new Set(a.slice(0,6)).size,6);assert.equal(a[0],a[6])});
test('daily rotation continues across leap day and year boundary',()=>{for(const pair of [['2024-02-28','2024-02-29'],['2024-02-29','2024-03-01'],['2026-12-31','2027-01-01']])assert.notEqual(resolve('daily',pair[0]),resolve('daily',pair[1]))});
test('invalid dates use safe default',()=>{for(const d of ['',undefined,'2026-02-30','2026-13-01','not-date'])assert.equal(resolve('daily',d),'backwaters')});
test('fixed modes never rotate',()=>{for(const k of keys)for(const d of ['1969-12-31','2026-12-26','2027-01-01'])assert.equal(resolve(k,d),k)});
test('dates before epoch remain bounded',()=>assert(keys.includes(resolve('daily','1969-12-31'))));
test('all scenes render distinct local art and standard sun + transform',()=>{const art=keys.map(k=>draw(k));assert.equal(new Set(art).size,6);for(const [i,a] of art.entries()){assert(a.includes('data-landscape="'+keys[i]+'"'));assert(a.includes('class="scene-art"')&&a.includes('class="sun-disc"'));assert(!a.includes('http')&&!a.includes('<image'))}});
test('six previews and active Home SVG never collide in definitions',()=>{const markup=draw('backwaters')+keys.map(k=>draw(k,true)).join('');const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length)});
console.log(n+' landscape checks passed');
