// the same pages printed to PDF by Chrome, which writes its text another way again
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const [h, o] of [['t.html', 'cr.pdf'], ['t-wrap.html', 'cr-wrap.pdf'], ['t-long.html', 'cr-long.pdf'], ['v-sbi.html', 'cr-sbi.pdf'], ['v-amt.html', 'cr-amt.pdf'], ['v-mid.html', 'cr-mid.pdf'], ['t-two.html', 'cr-two.pdf']]) {
    await p.goto('file://' + path.join(__dirname, h)); await p.pdf({ path: path.join(__dirname, o), format: 'A4', margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
  }
  await b.close(); console.log('chrome pdfs done');
})();
