// Read a single receipt locally. A scan only fills a review sheet, never the ledger.
function receiptUnits(text){
  // A printed currency can run into the digits on either side, as in INR50 or 50INR.
  const signs={'₹':'INR',RS:'INR','$':'USD','€':'EUR','£':'GBP'};
  const marks=text.toUpperCase().replace(/\d/g,' ').match(SIGN_RE)||[];
  return marks.map(mark=>mark.replace(/\.$/,'')).map(c=>signs[c]||c);
}
function receiptFields(raw){
  const lines=raw.slice(0,12000).split(/\r?\n/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
  let merchant='', d='', total='', rank=0, checkTotal=false;
  const defaultUnit=travelCode() || core.cur;
  let currency=defaultUnit, explicit=false;
  const items=[];
  for(const line of lines){
    const date=line.match(/\b(\d{4})[-/.](\d\d?)[-/.](\d\d?)\b/) || line.match(/\b(\d\d?)[-/.](\d\d?)[-/.](\d{4})\b/);
    if(date && !d){
      const parts=date[1].length===4 ? date.slice(1) : date.slice(1).reverse();
      const key=parts.map(v=>v.padStart(2,'0')).join('-');
      if(key>='2000-01-01' && key<=todayKey() && iso(fromIso(key))===key) d=key;
    }
    if(date || /\b(?:gstin|invoice|bill no|receipt|tel|phone|mobile|cashier|time)\b/i.test(line)) continue;
    // Capture the whole numeric suffix. Let amountValue validate digit grouping
    // so "1 250" cannot silently become 250 or "12 34" become 34.
    const m=line.match(/^(.*?)(?:\s+|[:=])\s*(?:rs\.?|inr|aed|sar|qar|omr|kwd|bhd|usd|eur|gbp|[₹$€£])?\s*([\d,]+(?: [\d,]+)*(?:\.\d{1,3})?)\s*(?:\/-|[₹$€£]|rs\.?|inr|aed|sar|qar|omr|kwd|bhd|usd|eur|gbp)?$/i);
    if(!m){
      if(!merchant && /[a-z]{2}/i.test(line) && !/\b(total|tax|price|amount|qty|items?)\b/i.test(line)) merchant=line.slice(0,40);
      continue;
    }
    const label=m[1].trim(), codes=receiptUnits(line);
    if(/\b(?:sub\s*total|tax|cgst|sgst|gst|vat|discount|cash|change|tendered|savings|balance|round off|qty|items?)\b/i.test(label))continue;
    const level=/\b(?:grand total|net total|amount payable|total due)\b/i.test(label)?3:/\b(?:total|payable|net amount)\b/i.test(label)?2:0;
    if(level && level>=rank){
      rank=level;explicit=codes.length>0;
      // An explicit home-currency total is already in ledger units, even while travelling.
      currency=codes.length && codes.every(c=>c===core.cur) ? core.cur : defaultUnit;
      const amount=amountValue(m[2],false,curOf(currency).m);
      checkTotal=!(amount>0 && amount<1e10) || codes.some(c=>c!==currency);
      total=checkTotal?'':amount;
    } else if(!rank && /[a-z]/i.test(label) && items.length<60){
      items.push({name:label.slice(0,60),raw:m[2],codes});
    }
  }
  // A unit printed elsewhere on the receipt may conflict with an unlabelled total.
  if(total && !explicit && receiptUnits(lines.join(' ')).some(c=>c!==currency)){
    checkTotal=true;total='';
  }
  const linesInUnit=items.filter(x=>x.codes.every(c=>c===currency))
    .map(x=>({name:x.name,amount:amountValue(x.raw,false,curOf(currency).m)}))
    .filter(x=>x.amount>0 && x.amount<1e10);
  return {merchant,d,total,items:linesInUnit,checkTotal,currency};
}
let receiptJob=null, engineLoading=null;
function receiptSource(){
  if(window.receiptWorkerSource) return Promise.resolve(window.receiptWorkerSource);
  if(!engineLoading) engineLoading=new Promise((resolve,reject)=>{
    const asset=document.createElement('script');
    asset.src='receipt-engine.js';
    asset.onload=()=>window.receiptWorkerSource?resolve(window.receiptWorkerSource):reject(Error());
    asset.onerror=()=>reject(Error());
    document.head.appendChild(asset);
  }).catch(e=>{engineLoading=null;throw e;});
  return engineLoading;
}
function stopReceipt(){
  const job=receiptJob;
  if(!job)return;
  clearTimeout(job.timer);
  if(job.worker)job.worker.terminate();
  if(job.url)URL.revokeObjectURL(job.url);
  receiptJob=null;
}
async function readReceipt(blob){
  if(sheet.hidden || !$('#rc-text'))return;
  stopReceipt();
  fail('');
  const job=receiptJob={};
  const active=()=>receiptJob===job && !sheet.hidden && $('#rc-text');
  const finish=message=>{
    const current=active();
    if(receiptJob===job)stopReceipt();
    if(!current)return;
    $('#rc-state').textContent=message;
    $('#rc-review').disabled=false;
    $('#rc-text').readOnly=false;
  };
  $('#rc-state').textContent='Reading on this device…';
  $('#rc-review').disabled=true;
  $('#rc-text').readOnly=true;
  job.timer=setTimeout(()=>finish('Could not read this photo. Try a clearer one or paste the text.'),45000);
  try{
    if(!blob || blob.size>16*1024*1024 || !/^image\/(?:png|jpeg)$/.test(blob.type))throw Error();
    // Restrict image dimensions before sending untrusted photos into the OCR engine.
    const picture=await createImageBitmap(blob);
    const scale=Math.min(1,1800/Math.max(picture.width,picture.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(picture.width*scale));
    canvas.height=Math.max(1,Math.round(picture.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(picture,0,0,canvas.width,canvas.height);picture.close();
    const img=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!active())return;
    const data=await img.arrayBuffer(), code=await receiptSource();
    if(!active())return;
    job.url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    const worker=job.worker=new Worker(job.url);
    worker.onerror=()=>finish('The reader is unavailable. Paste the text instead.');
    worker.onmessage=e=>{
      if(!active())return;
      const raw=String(e.data.text||'').trim().slice(0,12000);
      if(!raw)return finish('Could not read this photo. Try a clearer one or paste the text.');
      $('#rc-text').value=raw;
      finish('Check the text before continuing.');
      receiptReview(raw);
    };
    worker.postMessage(data,[data]);
  }catch(e){finish('Choose a JPEG or PNG under 16 MB, or paste the text.');}
}
function receiptPhoto(ok,noApp){
  let src='';
  try{if(ok)src=NV.load('ph-receipt');}catch(e){}
  finally{try{NV.remove('ph-receipt');}catch(e){}}
  if(sheet.hidden || !$('#rc-text'))return;
  if(!/^data:image\/(jpeg|png);base64,/.test(src))return fail(noApp?'No camera app found.':'No image selected.');
  try{
    const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
    readReceipt(new Blob([bytes],{type:src.split(';')[0].slice(5)}));
  }catch(e){fail('Could not read this photo. Try a clearer one or paste the text.');}
}
function receiptSheet(raw=''){
  const native=NV && NV.photoTake && NV.photoPick && !window.receiptDemo;
  openSheet('Scan receipt','<div class="bt"><p class="hint">English receipts only. Your photo stays on this device. Check every amount before saving.</p>'+
    (native?'<div class="two"><button class="btn" data-sact="camera">Take photo</button><button class="btn quiet" data-sact="pick">Choose photo</button></div>':
      '<div class="field"><label for="rc-file">Choose photo</label><input type="file" accept="image/jpeg,image/png" id="rc-file"></div>')+
    '<p id="rc-state" class="hint" role="status"></p><div class="field"><label for="rc-text">Receipt text</label><textarea id="rc-text" rows="6" maxlength="12000" data-keep>'+esc(raw)+'</textarea></div>'+
    '<p class="err" id="s-err" role="alert"></p><button class="btn" data-sact="review" id="rc-review">Review receipt</button></div>',{
      noFocus:true,closed:stopReceipt,
      init(){const file=$('#rc-file');if(file)file.onchange=()=>{readReceipt(file.files[0]);file.value='';};},
      pick(){if(!receiptJob)NV.photoPick('receipt');},camera(){if(!receiptJob)NV.photoTake('receipt');},
      review(){const txt=$('#rc-text').value.trim();if(!txt)return fail('Choose a photo or paste receipt text.');receiptReview(txt);}
    });
}
function receiptReview(raw){
  const r=receiptFields(raw), code=r.currency===core.cur?'':r.currency;
  const price=n=>code?(HIDE?DOTS:fxs(code,n)):rs(n);
  openSheet('Review receipt','<div class="bt">'+textField('Merchant','rc-name',r.merchant,'','')+
    '<div class="field"><label for="rc-day">Date</label><input type="date" id="rc-day" max="'+todayKey()+'" value="'+(r.d||todayKey())+'"></div>'+
    (!r.d?'<p class="hint">No valid date found. Check today’s date.</p>':'')+
    (code ? textField('Total · '+code,'rc-total',r.total,'','decimal') : moneyField('Total','rc-total',r.total))+
    (r.checkTotal?'<p class="hint" role="status" id="rc-confirm-unit">'+uiWord('Check the total and enter it in')+' '+esc(code||core.cur)+'</p>':'')+
    (r.items.length && !r.checkTotal?'<details class="bt-box"><summary>Items to check</summary>'+r.items.map(x=>'<div class="bt-line"><span data-keep>'+esc(x.name)+'</span><strong>'+price(x.amount)+'</strong></div>').join('')+'</details>':'')+
    '<p class="hint">This will create one spend. Only the merchant, date and total go to the next screen.</p><p class="err" id="s-err" role="alert"></p>'+
    '<div class="stack"><button class="btn" data-sact="next">Continue to spend</button><button class="btn quiet" data-sact="text">Edit receipt text</button></div></div>',{
      noFocus:true,text(){receiptSheet(raw);},
      next(){
        const n=$('#rc-name').value.trim(), d=$('#rc-day').value;
        const entered=$('#rc-total').value;
        if(receiptUnits(entered).some(c=>c!==r.currency))return fail(uiWord('Check the total and enter it in')+' '+r.currency);
        const source=amountValue(entered,false,curOf(r.currency).m);
        const a=code?r2(source*fxRate(code)):source;
        if(!d || d>todayKey() || iso(fromIso(d))!==d || !(a>0 && a<1e12))return fail('Check the amount and date.');
        const pre = Object.assign({n,d,a,c:guessCat(n)},code?{fx:code+' '+source}:{}), same = receiptMatches(d,a);
        if (same.length) return receiptMatchSheet(raw,pre,same);
        spendSheet('',pre);
      }
    });
}
// 1.51: a receipt for a spend that is already logged is attached to it, not logged a second time.
function receiptCandidate(x,d,a){
  return x.d===d && a>0 && sameAmount(x.a,a) && !x.h && !x.rc && x.g!=='atm' &&
    !['self','atm','refundin','refund','card','save','xfer','lent'].includes(x.x);
}
function receiptMatches(d,a){
  const mo = months[d.slice(0,7)];
  return mo ? mo.items.filter(x => receiptCandidate(x,d,a)).slice(0,5) : [];
}
function receiptMatchSheet(raw,pre,same){
  openSheet('Already logged?','<div class="bt"><p class="lede" style="margin-top:0">A spend of this amount is already logged for that day. Attach the receipt to it, or log a new spend.</p>' +
    '<ul class="list" id="rc-same">' + same.map(x => tapRow('use',x.id,x.n ? '<span data-keep>' + esc(x.n) + '</span>' : esc(catOf(x.c).name),
      x.s ? 'Read from a message' : 'Added by you',rs(x.a))).join('') + '</ul>' +
    '<div class="stack"><button class="btn quiet" data-sact="fresh">Log it as a new spend</button><button class="btn quiet" data-sact="back">Back to the receipt</button></div></div>',{
      noFocus:true,
      fresh(){ spendSheet('',pre); },
      back(){ receiptReview(raw); },
      use(el){
        const f = findSpend(el.dataset.id);
        if (!f || !receiptCandidate(f.it,pre.d,pre.a)) return receiptReview(raw);
        const was = f.it, p = {rc:1};
        if (pre.n && !was.n) { p.n = pre.n.slice(0,60); if (catOf(was.c).id === 'other') p.c = pre.c; }   // a name is filled in only where there was none
        updateSpend(was.id,p); closeSheet(); render();
        toast('Receipt attached. No new spend was added.',() => {
          const g = findSpend(was.id);
          if (!g || !g.it.rc) return;
          // Keep any intervening edits or bank details added after the attachment.
          const undo = {};
          for (const key of Object.keys(p)) if (g.it[key] === p[key]) undo[key] = was[key];
          updateSpend(was.id,undo); render();
        });
      }
    });
}
A.btreceipt=()=>receiptSheet();
