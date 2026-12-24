// Appended to the unmodified Tesseract.js core by assemble.py. No network or remote worker.
function bytes(s){
  const raw=atob(s), out=new Uint8Array(raw.length);
  for(let i=0;i<out.length;i++) out[i]=raw.charCodeAt(i);
  return out;
}
self.onmessage=async event=>{
  try{
    const m=await TesseractCore({wasmBinary:bytes('WASM_DATA')});
    m.FS.writeFile('/eng.traineddata',bytes('MODEL_DATA'));
    m.FS.writeFile('/input',new Uint8Array(event.data));
    const reader=new m.TessBaseAPI();
    if(reader.Init(null,'eng',1,undefined)!==0) throw Error('language');
    reader.SetPageSegMode(6);
    if(reader.SetImageFile(1,0)!==0) throw Error('image');
    const text=reader.GetUTF8Text();
    reader.End();
    self.postMessage({text});
  }catch(err){self.postMessage({failed:true});}
};
