// Only test pages use reserved/non-payable contacts. Never mutate the app artifact.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const qr=require('./qr-expected.json');
const dev="const DEV = {name:'Sanjay Mohan', site:'https://sanjaymohan.pages.dev', mail:PLAY ? 'support@example.invalid' : 'web@example.invalid', linkedin:'https://www.linkedin.com/in/uruppika-fixture-do-not-use/', insta:'https://instagram.com/uruppika-fixture-do-not-use', github:'https://github.com/SanjayM0han', upi: PLAY ? '' : 'fixture-only@invalid'};";
function fixtureMarkup(markup){
  const d=/^const DEV = .*;$/gm,q=/^const DEV_QR = .*;$/gm;
  if([...markup.matchAll(d)].length!==1||[...markup.matchAll(q)].length!==1)throw Error('Expected exactly one contact configuration and QR matrix');
  return markup.replace(d,dev).replace(q,'const DEV_QR = '+JSON.stringify(qr.rows)+';');
}
function fixturePage(root){
  const source=path.join(root,'assets','index.html'),dir=path.join(root,'build','test-contact-fixture');
  fs.mkdirSync(dir,{recursive:true});
  const target=path.join(dir,'index.html');
  fs.writeFileSync(target,fixtureMarkup(fs.readFileSync(source,'utf8')));
  return pathToFileURL(target).href;
}
module.exports={fixturePage,fixtureMarkup};
