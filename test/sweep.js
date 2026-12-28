// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// 1.43: a sweep of the whole app. Every main screen, sheet and tool is opened in each language on a 360 px wide phone (and once
// more in Tamil at 320 px), and each one is checked for: a script error, a page wider than the screen, text that runs off the
// screen, a title cut off with an ellipsis, a tap target under 40 px, and, outside English, text that was left in English.
// Names a user typed, addresses, the words of other apps and examples of what to type are not translations and are left out.
//   node sweep.js            every language
//   node sweep.js ml         one language (en, ml, hi, ta, or ta320)
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + (process.env.SWEEP_PAGE || path.join(ROOT, 'assets', 'index.html'));   // SWEEP_PAGE: another build's page, to compare
const MOCK = require('./mock.js');
const T = Date.parse('2026-12-10T14:30:00+05:30');

let failed = 0;
const ok = (cond, label, got) => { if (cond) console.log('  ok   ' + label); else { failed++; console.log('  FAIL ' + label + (got !== undefined ? '  -> ' + JSON.stringify(got).slice(0, 1500) : '')); } };

// What is opened. A name that is no longer in the app fails the sweep, so the list is kept up with the app.
const HOME = ['limit', 'allcats', 'newcat', 'pins', 'shoplist', 'tags', 'range', 'stmt', 'edit', 'cash', 'acct', 'chai', 'support', 'mohealth', 'scanpay'];
const SPENDS = ['addpast', 'edit', 'incitem'], BILLS = ['addbill', 'editbill', 'addemi', 'loanplan', 'addchit', 'editsub', 'addsub'], MONEY = ['acct', 'cash', 'wallet', 'addwallet', 'editcard'];
const TOOLS = ['forecast', 'whatif', 'debts', 'yearly', 'waivers', 'wish', 'efund', 'tags', 'senthome', 'owe', 'repeats', 'gifts', 'tax', 'invest', 'pledges', 'vehicles', 'mandates', 'cashback', 'score', 'shoplist', 'pricebook', 'donations', 'together', 'biz', 'planner', 'days', 'todo', 'habits', 'yearch', 'mood', 'memories', 'tod', 'toss', 'thoughtsw', 'regime', 'calcs', 'gratuity', 'pf', 'kseb', 'review', 'yearcard', 'monthcard', 'salhist', 'challenges', 'range', 'needs', 'rent', 'lost', 'docs', 'renewals',
  'btrecover', 'btweek', 'btdelay', 'btcard', 'btround', 'btreceipt', 'btrefunds', 'btcheck', 'btdetect', 'bttravel',   // 1.48: the money tools
  'cpcalendar', 'cpreturns', 'cpclaims', 'cpinflation', 'cpsearch', 'cphome', 'lchistory', 'lcmerchant', 'lccash', 'exrecap'];   // 1.58
const SETTINGS = ['gen', 'auto', 'notif', 'apps', 'lock', 'backup', 'data', 'all'];

// English that is meant to stay: short forms, the names of other apps and of things in them, sections of the tax law, and examples of what to type.
const ALLOW = ['Uruppika', 'Google Drive', 'Google Pay', 'Google Play', 'Google', 'WhatsApp', 'Gmail', 'GPay', 'PhonePe', 'Paytm', 'Android', 'LinkedIn', 'GitHub', 'Instagram', 'jsQR', 'Apache License', 'Wi-Fi', 'kWh', 'Excel',
  'YONO SBI', 'IDFC FIRST Bank', 'slice', 'UPI Lite', 'Autopay', 'Mandates', 'Messages', 'Updates', 'Unrestricted', 'Autostart', 'English', '80CCD(1B)', '80C', '80D',
  'chai 20 cash', 'Spent 150 on petrol', 'name@bank', 'Phone EMI', 'YouTube Premium', 'Amazon Pay', 'ABCDE1234F', 'KSFE', 'Indian rupee', 'Sanjay Mohan', 'Drive'];

async function sweep(lang, width, tz) {
  const tag = lang + ' at ' + width + ' px' + (tz === 2 ? ', largest text' : tz === 1 ? ', large text' : '');
  console.log(tag);
  const raw = JSON.parse(require('./sweep-data.js')(T));
  raw.core.lang = lang === 'en' ? '' : lang; raw.core.ver = require('./mock.js').VER || raw.core.ver; raw.core.tz = tz || 0; raw.core.auto = Object.assign({}, raw.core.auto, { on: 1, asked: 1 }); raw.core.nf = { on: 1, asked: 1, chat: 1 };
  raw.core.smsTs = T - 60000; raw.core.x = Object.assign({}, raw.core.x, { bkAsk: T, smsAt: T - 3600000, s27: 1 });
  // what the made-up person typed: names of spends, bills, banks and goals. The short codes the app stores (cash, food, upi) are not names.
  const userWords = []; (function walk(v) { if (typeof v === 'string') { if (v.length >= 3 && /[A-Za-z]/.test(v) && !/^[a-z0-9_-]+$/.test(v)) userWords.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(raw);
  userWords.sort((a, b) => b.length - a.length);
  const userRe = '(?<![A-Za-z])(?:' + [...new Set(userWords)].map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![A-Za-z])';
  const errs = [], out = [], missing = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height: 780 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: 'light' });
  const page = await ctx.newPage(); let where = 'start';
  page.on('pageerror', e => errs.push(where + ': ' + e.message.slice(0, 200)));
  await page.addInitScript(MOCK, { folded: true, inbox: { normal: [], debug: [], bank: [] }, data: JSON.stringify(raw), grant: true, theme: 'light', bd: '2026-12-22', store: 'web', seen: (T - 1800000) + '|' + (T - 5400000) + '|' + (T - 86400000) });
  await page.clock.install({ time: new Date(T) });
  await page.goto(PAGE); await page.waitForSelector('.hero-num'); await page.clock.runFor(800);
  const tick = ms => page.clock.runFor(ms);
  await page.evaluate(() => { window.__st.sms = true; window.__st.nl = true; window.__st.notif = true; window.__persist(); window.TP.onResume(); }); await tick(600);
  const sheetOpen = () => page.evaluate(() => { const s = document.getElementById('sheet'); return !!s && !s.hidden; });
  const closeAll = async () => {
    for (let i = 0; i < 4 && await sheetOpen(); i++) { const x = await page.$('#sheet .sheet-head [data-close]'); if (x) await x.click({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press('Escape'); await tick(350); }
    for (let i = 0; i < 4; i++) { const bk = await page.$('#bar-back'); if (!bk || !(await bk.isVisible())) break; await bk.click({ timeout: 2000 }).catch(() => {}); await tick(300); for (let k = 0; k < 2 && await sheetOpen(); k++) { const x = await page.$('#sheet .sheet-head [data-close]'); if (x) await x.click({ timeout: 2000 }).catch(() => {}); await tick(300); } }
  };
  const capture = async name => {
    where = name; await tick(350); await new Promise(r => setTimeout(r, 120));
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));   // measured once nothing is still sliding in
    const r = await page.evaluate(({ userRe, lang, ALLOW }) => {
      const sheet = document.getElementById('sheet'); const inSheet = !!sheet && !sheet.hidden; const root = inSheet ? sheet : document.body; const vw = innerWidth;
      const vis = e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
      const inScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
      const tag = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      const names = new RegExp(userRe, 'g');
      const clean = t => { let s = t; for (const w of ALLOW) if (s.includes(w)) s = s.split(w).join(' '); s = s.replace(names, ' ');
        return s.replace(/\b[A-Z]{2,5}s?\b/g, ' ').replace(/[\d₹%.,:;()\[\]\/+\-–—…“”"'’!?·•*=<>|&@#£$€]/g, ' ').replace(/\s+/g, ' ').trim(); };
      const latin = [], clipped = [], off = [], small = [], steals = [], wobble = [];
      if (lang !== 'en') {
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEMPLATE|TEXTAREA)$/.test(p.tagName) || p.closest('[data-keep]') || !vis(p)) continue; const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t && /[A-Za-z]{3,}/.test(clean(t))) latin.push(t.slice(0, 160)); }
        root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(e => { if (vis(e) && !e.closest('[data-keep]') && /[A-Za-z]{3,}/.test(clean(e.placeholder))) latin.push('placeholder: ' + e.placeholder.slice(0, 100)); });
      }
      root.querySelectorAll('*').forEach(e => {
        if (!vis(e)) return; const cs = getComputedStyle(e), r = e.getBoundingClientRect();
        const ownText = [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
        if (ownText && e.scrollWidth > e.clientWidth + 1 && (cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis') && cs.whiteSpace.includes('nowrap') && !e.closest('[data-keep]') && !/^(INPUT|TEXTAREA)$/.test(e.tagName)) clipped.push(tag(e) + ' "' + e.textContent.trim().slice(0, 60) + '" ' + e.clientWidth + '<' + e.scrollWidth);
        // and a text that is given two or three lines must not need more than it is given
        if (ownText && cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 1 && !e.closest('[data-keep]')) clipped.push(tag(e) + ' "' + e.textContent.trim().slice(0, 60) + '" ' + e.clientHeight + '<' + e.scrollHeight + ' high');
        // a row that scrolls sideways must not move up and down as well: an added tap area taller than the row's own padding does that
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && e.clientHeight < 90 && e.scrollHeight > e.clientHeight + 0.5) wobble.push(tag(e) + ' ' + e.clientHeight + '<' + e.scrollHeight);
        if (ownText && (r.right > vw + 1 || r.left < -1) && !inScroller(e) && cs.position !== 'fixed') off.push(tag(e) + ' "' + e.textContent.trim().slice(0, 50) + '" ' + Math.round(r.left) + '..' + Math.round(r.right));
      });
      // What a finger can hit: the control, plus the area its ::before or ::after adds around it. That area is laid out from inside
      // the control's border, so the border's width comes off it.
      const px = v => parseFloat(v) || 0;
      if (!document.getElementById('sweep-style')) { const st = document.createElement('style'); st.id = 'sweep-style'; st.textContent = '.sweep-bare::before,.sweep-bare::after{display:none!important}'; document.head.appendChild(st); }
      const added = e => { const r = e.getBoundingClientRect(), ce = getComputedStyle(e), a = { l: 0, r: 0, t: 0, b: 0 };
        for (const ps of ['::before', '::after']) { const cs = getComputedStyle(e, ps); if (cs.content === 'none' || cs.position !== 'absolute') continue;
          a.l = Math.max(a.l, -px(cs.left) - px(ce.borderLeftWidth)); a.r = Math.max(a.r, -px(cs.right) - px(ce.borderRightWidth));
          a.t = Math.max(a.t, -px(cs.top) - px(ce.borderTopWidth)); a.b = Math.max(a.b, -px(cs.bottom) - px(ce.borderBottomWidth)); }
        return a; };
      // The added area counts only as far as a tap there lands on the control: a row that scrolls sideways cuts it off, and a
      // neighbour can lie over it. So it is walked outwards from each edge, half a pixel at a time.
      const walk = (t, x, y, dx, dy, max) => { let k = 0;
        while (k + 0.5 <= max + 0.01) { const X = x + dx * (k + 0.25), Y = y + dy * (k + 0.25); if (X < 0 || Y < 0 || X > vw || Y > innerHeight) { k = max; break; }
          const hit = document.elementFromPoint(X, Y); if (!hit || !(hit === t || t.contains(hit))) break; k += 0.5; }
        return Math.min(k, max); };
      const ctl = [...root.querySelectorAll('button, a[href], [role=button], input:not([type=hidden]), select, textarea, [data-act], [data-sact], [data-nav]')].filter(e => vis(e) && !e.disabled);
      const boxes = ctl.map(e => { const l = e.closest('label'); if (!l) return e; const a = e.getBoundingClientRect(), b = l.getBoundingClientRect(); return Math.min(b.width, b.height) >= Math.min(a.width, a.height) ? l : e; });   // a label is tapped for the box it holds, where it is the larger of the two
      ctl.forEach((e, i) => {
        const t = boxes[i], a = added(t); let r = t.getBoundingClientRect(), w = r.width, h = r.height;
        const any = a.l > 0.5 || a.r > 0.5 || a.t > 0.5 || a.b > 0.5;
        if (any && (w < 39.5 || h < 39.5)) { t.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); r = t.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          if (w < 39.5) w += walk(t, r.left, cy, -1, 0, a.l) + walk(t, r.right, cy, 1, 0, a.r);
          if (h < 39.5) h += walk(t, cx, r.top, 0, -1, a.t) + walk(t, cx, r.bottom, 0, 1, a.b); }
        if (w < 39.5 || h < 39.5) small.push(tag(e).replace(/#[\w-]+/, '') + ' "' + (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().slice(0, 24) + '" ' + Math.round(w * 10) / 10 + 'x' + Math.round(h * 10) / 10);
        // and the added area must not take the taps meant for the control beside it
        if (any) { t.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); r = t.getBoundingClientRect();
          const E = { l: r.left - a.l, r: r.right + a.r, t: r.top - a.t, b: r.bottom + a.b };
          boxes.forEach((o, j) => { if (o === t || o.contains(t) || t.contains(o)) return; const q = o.getBoundingClientRect();
            const il = Math.max(E.l, q.left), ir = Math.min(E.r, q.right), it = Math.max(E.t, q.top), ib = Math.min(E.b, q.bottom); if (ir - il < 1 || ib - it < 1) return;
            if (Math.min(r.right, q.right) - Math.max(r.left, q.left) >= 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) >= 1) return;   // one stands inside the other on purpose, as the sum button does in its field
            const ox = Math.min(Math.max(q.left + q.width / 2, 1), vw - 1), oy = Math.min(Math.max(q.top + q.height / 2, 1), innerHeight - 1), top = document.elementFromPoint(ox, oy);
            if (!top || !(top === o || o.contains(top) || top.contains(o) && top.closest('button, a, label') === o)) return;   // the other one lies under a sheet: nobody can tap it now
            const X = (il + ir) / 2, Y = (it + ib) / 2; if (X < 0 || Y < 0 || X > vw || Y > innerHeight) return; const hit = document.elementFromPoint(X, Y);
            if (!hit || !(hit === t || t.contains(hit))) return;
            // is it the added area that covers the other control there, or the control's own bar, which stays put while the page moves under it?
            t.classList.add('sweep-bare'); const under = document.elementFromPoint(X, Y); t.classList.remove('sweep-bare');
            if (under && (under === o || o.contains(under))) steals.push(tag(e).replace(/#[\w-]+/, '') + ' "' + (e.textContent || '').trim().slice(0, 20) + '" takes ' + Math.round(Math.min(ir - il, ib - it) * 10) / 10 + ' px of ' + tag(ctl[j]).replace(/#[\w-]+/, '') + ' "' + (ctl[j].getAttribute('aria-label') || ctl[j].textContent || ctl[j].placeholder || '').trim().slice(0, 20) + '"'); }); }
      });
      return { over: document.documentElement.scrollWidth - vw, latin: [...new Set(latin)], clipped: [...new Set(clipped)], off: [...new Set(off)], small: [...new Set(small)], steals: [...new Set(steals)], wobble: [...new Set(wobble)] };
    }, { userRe, lang, ALLOW });
    out.push(Object.assign({ name }, r));
  };
  const tab = async t => { await closeAll(); await page.click('a[data-tab=' + t + ']', { timeout: 3000 }).catch(() => {}); await tick(350); };
  const reveal = async sel => {
    await page.evaluate(s => {
      const b = document.querySelector(s);
      if (!b) return;
      const group = b.closest('ul[id^="tools-"]');
      if (group && group.hidden) document.querySelector('[data-to="' + group.previousElementSibling.id + '"]').click();
      if (b.closest('#spend-editor[hidden]')) document.querySelector('[data-act=entry]').click();
      const fold = b.closest('details:not([open])');
      if (fold) fold.querySelector('summary').click();
    }, sel);
  };
  const act = async (t, a, name) => { await tab(t);
    await reveal('#view [data-act=' + a + ']');
    const pre = { spends: '[data-act=seg][data-seg=log]', bills: '[data-act=bseg][data-bseg=list]', cards: '[data-act=mseg][data-mseg=all]' }[t]; if (pre) { await page.click(pre, { timeout: 2000 }).catch(() => {}); await tick(300); }
    const e = await page.$('#view [data-act=' + a + ']'); if (!e) { missing.push(name); return; }
    try { await e.scrollIntoViewIfNeeded({ timeout: 1500 }); await e.click({ timeout: 2500 }); } catch (x) { missing.push(name + ' (could not be tapped)'); return; }
    await tick(450); await capture(name); };
  await capture('Home');
  await page.click('#bar-quick'); await tick(400); await capture('Shortcuts'); await closeAll();
  await page.click('[data-nav=ask]'); await tick(400); await capture('Ask'); await closeAll();
  for (const a of HOME) await act('home', a, 'Home, ' + a);
  await tab('spends'); for (const s of ['log', 'month', 'year']) { await page.click('[data-act=seg][data-seg=' + s + ']'); await tick(350); await capture('Spends, ' + s); }
  for (const a of SPENDS) await act('spends', a, 'Spends, ' + a);
  // 1.44: a spend held for half a second opens its quick sheet
  await tab('spends'); await page.click('[data-act=seg][data-seg=log]'); await tick(350);
  { const held = await page.evaluate(() => { const f = window.__st.files, plain = new Set(); for (const k in f) if (/^m-/.test(k)) JSON.parse(f[k]).items.forEach(i => { if (!i.o && !i.h) plain.add(i.id); });
      const row = [...document.querySelectorAll('#view button.row[data-act=edit]')].find(r => plain.has(r.dataset.id)); if (!row || typeof Touch !== 'function') return false;
      row.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = row.getBoundingClientRect(), t = new Touch({ identifier: 3, target: row, clientX: r.left + 80, clientY: r.top + r.height / 2 });
      row.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], changedTouches: [t] }));
      window.__lift = () => row.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [t] })); return true; });
    await tick(520); if (held) await page.evaluate(() => window.__lift()); await tick(400);
    if (held && await page.$('#qk-chips')) await capture('Spends, a spend held'); else missing.push('Spends, a spend held'); }
  // 1.45: what else can be held. Each opens a sheet of its own.
  const holdOn = async (name, t, pre, sel) => { await tab(t); await reveal(sel); if (pre) { await page.click(pre, { timeout: 2000 }).catch(() => {}); await tick(300); }
    const hit = await page.evaluate(sel => { const el = document.querySelector(sel); if (!el || typeof Touch !== 'function') return false;
      el.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = el.getBoundingClientRect(), f = new Touch({ identifier: 4, target: el, clientX: r.left + Math.min(r.width / 2, 80), clientY: r.top + r.height / 2 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [f], changedTouches: [f] }));
      window.__lift = () => el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [f] })); return true; }, sel);
    await tick(520); if (hit) await page.evaluate(() => window.__lift()); await tick(400);
    if (hit && await page.$eval('#sheet', e => !e.hidden)) await capture(name); else missing.push(name); };
  await holdOn('Home, a Log again chip held', 'home', '', '#q-again [data-act=again]');
  await holdOn('Home, a category held', 'home', '', '#q-chips .chip[data-cat=food]');
  await holdOn('Spends, money in held', 'spends', '[data-act=seg][data-seg=log]', '#view button.row[data-act=incitem]');
  await holdOn('Bills, a bill held', 'bills', '[data-act=bseg][data-bseg=list]', '#view [data-act=editbill]');
  await holdOn('Money, an account held', 'cards', '[data-act=mseg][data-mseg=all]', '#view button.row[data-act=acct]');
  await holdOn('Money, a wallet held', 'cards', '[data-act=mseg][data-mseg=all]', '#view button.row[data-act=wallet]');
  await tab('bills'); for (const s of ['list', 'cal']) { await page.click('[data-act=bseg][data-bseg=' + s + ']'); await tick(350); await capture('Bills, ' + s); }
  // 1.44: the calendar of the month after this one
  { const nx = await page.$('#cal-nav [data-act=calnext]'); if (nx) { await nx.click(); await tick(350); await capture('Bills, cal, next month'); } else missing.push('Bills, cal, next month'); }
  for (const a of BILLS) await act('bills', a, 'Bills, ' + a);
  await tab('cards'); for (const s of ['all', 'cards', 'worth']) { await page.click('[data-act=mseg][data-mseg=' + s + ']'); await tick(350); await capture('Money, ' + s); }
  for (const a of MONEY) await act('cards', a, 'Money, ' + a);
  await tab('plan'); await capture('Tools');
  for (const s of ['salary', 'savings', 'limits']) { await tab('plan'); await page.click('[data-to=tools-h-yours]'); await page.click('[data-act=pseg][data-pseg=' + s + ']'); await tick(350); await capture('Plan, ' + s); }
  for (const a of TOOLS) await act('plan', a, 'Tools, ' + a);
  await tab('home'); await page.click('[data-nav=settings]'); await tick(350); await capture('Settings');
  for (const s of SETTINGS) { await closeAll(); await page.click('[data-nav=settings]').catch(() => {}); await tick(300); const e = await page.$('[data-act=setsec][data-sec=' + s + ']'); if (!e) { missing.push('Settings, ' + s); continue; } await e.click(); await tick(350); await capture('Settings, ' + s); }
  await closeAll(); await page.click('[data-nav=settings]').catch(() => {}); await tick(300);
  const wn = await page.$('[data-act=whatsnew]'); if (wn) { await wn.click(); await tick(350); await capture('What’s new'); } else missing.push('What’s new');
  // 1.48: the money tools in the states a first opening does not show: a spend being typed, a day over its limit and the plan
  // that makes it up, a reward rule, a refund being followed, a receipt read, an account that does not agree, and travel mode.
  {
    const sheetTap = async (q, name) => { const e = await page.$('#sheet ' + q); if (!e) { missing.push(name); return false; } await e.click(); await tick(400); if (name) await capture(name); return true; };
    await tab('home');
    await reveal('#q-amt'); await page.fill('#q-amt', '900'); await tick(300);
    if (await page.$('#q-preview:not([hidden])')) await capture('Home, a spend typed'); else missing.push('Home, a spend typed');
    await page.click('#q-go'); await tick(500);
    await act('home', 'btday', 'Home, the day in figures');
    await act('plan', 'btrecover', 'Tools, btrecover, over the limit');
    if (await sheetTap('[data-sact=apply]', '')) { await act('plan', 'btrecover', 'Tools, btrecover, under way'); await act('plan', 'btweek', 'Tools, btweek, while making up'); }
    await act('plan', 'btcard', 'Tools, btcard, again'); await sheetTap('[data-sact=rule]', 'Tools, a reward rule');
    await act('plan', 'btrefunds', 'Tools, btrefunds, again');
    if (await sheetTap('[data-sact=add]', 'Tools, a refund to follow')) { await page.fill('#bt-merchant', 'Amazon'); await page.fill('#bt-return', '499'); await page.fill('#bt-date', '2026-12-09'); await sheetTap('[data-sact=save]', 'Tools, btrefunds, one waiting'); }
    await tab('home'); if ((await page.$$eval('.callout', e => e.length)) && await page.$('[data-act=btrefunds]')) await capture('Home, a refund to check'); else missing.push('Home, a refund to check');
    await act('plan', 'btreceipt', 'Tools, btreceipt, again');
    if (await page.$('#rc-text')) { await page.fill('#rc-text', 'SREE MURUGAN STORES\nDate 08/12/2026\nRice 5kg 312.00\nTea powder 250g 98.00\nGRAND TOTAL 410.00'); await sheetTap('[data-sact=review]', 'Tools, a receipt read'); } else missing.push('Tools, a receipt read');
    await act('plan', 'btcheck', 'Tools, btcheck, again');
    if (await page.$('#bt-actual')) { await page.fill('#bt-actual', '21000'); await tick(300); await capture('Tools, btcheck, not agreeing'); } else missing.push('Tools, btcheck, not agreeing');
    await act('plan', 'bttravel', 'Tools, bttravel, again');
    if (await page.$('#bt-rate')) { await page.selectOption('#bt-cur', 'AED'); await tick(200); await page.fill('#bt-rate', '22.8'); await tick(200); await sheetTap('[data-sact=save]', '');
      await tab('home'); await reveal('#q-amt'); await capture('Home, travel mode'); await page.fill('#q-amt', '10'); await tick(300); await capture('Home, travel mode, an amount typed'); await page.fill('#q-amt', ''); await tick(300);
      await act('home', 'bttravel', 'Home, bttravel'); await sheetTap('[data-sact=stop]', ''); } else missing.push('Home, travel mode');
    await closeAll();
  }
  // 1.49: the new Home and Tools in the states a first opening does not show: the box open, the notices and the folded
  // lists open, each group of Tools, a word in its box, and the sheet of shortcuts with its groups and a word in its box.
  {
    await tab('home');
    if (await page.$('[data-act=entry]')) { await page.click('[data-act=entry]'); await tick(300); await capture('Home, the box open'); await page.click('[data-act=entry]'); await tick(200); } else missing.push('Home, the box open');
    for (const id of ['review-box', 'upcoming', 'my-accounts']) { const e = await page.$('#' + id + ':not([open]) > summary'); if (e) { await e.click(); await tick(250); } }
    await capture('Home, everything unfolded');
    await tab('plan');
    for (const g of ['track', 'yours', 'plan', 'back', 'family', 'calc', 'life', 'papers']) { const e = await page.$('#tl-jump [data-to=tools-h-' + g + ']'); if (!e) { missing.push('Tools, group ' + g); continue; } await e.click(); await tick(300); await capture('Tools, group ' + g); await page.click('[data-act=alltools]'); await tick(200); }
    if (await page.$('#tl-q')) { await page.fill('#tl-q', lang === 'ml' ? 'ബിൽ' : lang === 'hi' ? 'बिल' : lang === 'ta' ? 'பில்' : 'bill'); await tick(300); await capture('Tools, a word in the box');
      await page.fill('#tl-q', 'zzzz'); await tick(300); await capture('Tools, nothing found'); await page.click('#tl-clear'); await tick(200); } else missing.push('Tools, a word in the box');
    await tab('home'); const pe = await page.$('#view [data-act=pins]');
    if (pe) { await pe.click(); await tick(400); await capture('Home, pins, in groups'); await page.fill('#pn-search', 'a'); await tick(300); await capture('Home, pins, a word in the box'); } else missing.push('Home, pins, in groups');
    await closeAll();
  }
  // 1.47: a month that cannot be read. The notice on Home, the ways on from it, the question before continuing, and the sheet that asks before a restore.
  await closeAll();
  await page.evaluate(() => { window.__st.files['m-2026-11.json'] = '{"items":[{"id":"x1","d":"2026-11-0'; window.__persist(); });
  await page.reload(); await page.waitForSelector('#view'); await tick(900);
  if (await page.$('#storage-warning:not([hidden])')) {
    await capture('Home, paused');
    await page.click('#sw-go'); await tick(350); await capture('Paused, what to do');
    await page.click('#sheet [data-sact=drop]'); await tick(350); await capture('Paused, continue?');
    await closeAll();
    await page.evaluate(t => { window.__nv.importText = t; window.TP.onImport(); }, JSON.stringify({ app: 'till-payday', v: 1, at: T, core: raw.core, months: { '2026-12': { items: [{ id: 'r1', d: '2026-12-08', t: 1, a: 90, c: 'food', n: 'Lunch', m: 'cash' }, { id: 'z1', d: '2026-12-02', a: 0 }, { id: 'z2', d: '2026-12-03', a: 0 }] } } }));
    await tick(350); await capture('Restore this backup?');
  } else missing.push('Home, paused');
  await browser.close();
  const list = k => { const seen = new Map(); out.forEach(s => (s[k] || []).forEach(x => { if (!seen.has(x)) seen.set(x, s.name); })); return [...seen].map(([x, w]) => w + ': ' + x); };
  ok(out.length >= 100 && !missing.length, tag + ': ' + out.length + ' screens, sheets and tools were opened, and none was missing', missing);
  ok(!errs.length, tag + ': no script error on any of them', errs.slice(0, 8));
  ok(!out.some(s => s.over > 0), tag + ': no screen is wider than the phone', out.filter(s => s.over > 0).map(s => s.name + ' +' + s.over));
  ok(!list('off').length, tag + ': no text runs off the screen', list('off').slice(0, 10));
  ok(!list('clipped').length, tag + ': no title is cut off with an ellipsis', list('clipped').slice(0, 12));
  ok(!list('small').length, tag + ': every tap target is at least 40 px each way', list('small').slice(0, process.env.SWEEP_ALL ? 999 : 14));
  ok(!list('wobble').length, tag + ': no row that scrolls sideways can be pushed up and down', list('wobble').slice(0, 14));
  ok(!list('steals').length, tag + ': no control’s tap area lies over the control beside it', list('steals').slice(0, process.env.SWEEP_ALL ? 999 : 14));
  if (lang !== 'en') ok(!list('latin').length, tag + ': no text is left in English', list('latin').slice(0, 30));
}
(async () => {
  const only = process.argv[2];
  // 1.63: the last four are the two larger text sizes on the narrowest phone
  for (const [l, w, key, tz] of [['en', 360, 'en'], ['ml', 360, 'ml'], ['hi', 360, 'hi'], ['ta', 360, 'ta'], ['ta', 320, 'ta320'], ['ml', 320, 'ml320xl', 2], ['en', 320, 'en320xl', 2], ['hi', 320, 'hi320xl', 2], ['ta', 320, 'ta320l', 1]]) if (!only || only === key) await sweep(l, w, tz);
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message.slice(0, 900)); process.exit(1); });
