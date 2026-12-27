// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// Builds the pages of test/ledger-test.cjs, serves them on this machine only, opens them and reads the result.
// Run after python3 tools/assemble.py: node test/ledger-run.js
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { execFileSync } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'build', 'uruppika-review', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json' };
(async () => {
  execFileSync('node', [path.join(ROOT, 'test', 'money-test.cjs')], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('node', [path.join(ROOT, 'test', 'ledger-test.cjs')], { cwd: ROOT });
  const server = http.createServer((req, res) => {
    const name = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\]|\.\.)+/, '') || 'index.html', file = path.join(PUB, name);
    if (!file.startsWith(PUB) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  await page.waitForFunction(() => /^Finished/.test(document.querySelector('strong').textContent), null, { timeout: 420000 }).catch(() => {});
  const head = await page.$eval('strong', e => e.textContent), bad = await page.$$eval('main p.bad', e => e.map(x => x.textContent.slice(0, 400)));
  bad.forEach(l => console.log('  FAIL ' + l));
  console.log(head);
  await browser.close(); server.close();
  const m = /^Finished · (\d+) passed · (\d+) failed · (\d+) harness errors$/.exec(head);
  console.log(m && +m[1] > 0 && m[2] === '0' && m[3] === '0' ? 'all passed' : 'FAILED');
  process.exit(m && +m[1] > 0 && m[2] === '0' && m[3] === '0' ? 0 : 1);
})().catch(e => { console.log('CRASHED', e); process.exit(1); });
