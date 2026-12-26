// A stand-in for the phone side of the app (the TPNative bridge), for browser tests.
const MOCK = (args) => {
  let st; try { st = JSON.parse(window.name); } catch (e) { st = null; }
  const had = !!(st && st.files);
  if (!had) st = { files: {}, sms: false, notif: false, inbox: null, status: '', quick: args.quick || '', nl: false, bk: null, notifs: (args.notifs || []).slice(), nlog: (args.nlog || []).slice(), action: args.action || '' };
  if (!had && args.data) { const d = JSON.parse(args.data); st.files['core.json'] = JSON.stringify(d.core); for (const k in d.months || {}) st.files['m-' + k + '.json'] = JSON.stringify(d.months[k]); }
  const persist = () => { window.name = JSON.stringify(st); };
  // Tests written before 1.35 close a changed sheet with the cross and expect it gone. Unless a test asks to see the
  // question (leave: true), it is answered with Discard for them.
  if (!args.leave) document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('leave'); if (!el) return;
    new MutationObserver(() => { if (!el.hidden) { const b = el.querySelector('[data-leave=drop]'); if (b) b.click(); } }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  });
  // Tests written before 1.49 expect the box to log a spend, Home's notices and folded lists, and every row of Tools to be
  // on screen. Unless a test asks for the page as it opens (folded: true), those parts are shown for it. Only what is
  // shown changes: the page is not told, so Back and the buttons behave as they would for a user.
  if (!args.folded) document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view'); if (!view) return;
    const show = () => {
      const box = document.getElementById('spend-editor'); if (box && box.hidden) box.hidden = false;
      view.querySelectorAll('details.fold:not([open])').forEach(d => { d.open = true; });
      const hub = document.getElementById('tl-jump');
      if (hub && !hub.hidden) view.querySelectorAll('ul[id^="tools-"], h2[id^="tools-h-"], ul[id^="tools-"] > li').forEach(e => { if (e.hidden) e.hidden = false; });
    };
    new MutationObserver(show).observe(view, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
    show();
    const sheet = document.getElementById('sheet-body');
    if (sheet) new MutationObserver(() => sheet.querySelectorAll('#pn-list details.fold:not([open])').forEach(d => { if (!d.hidden) d.open = true; })).observe(sheet, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  });
  const seedText = args.seed || '';   // starter data a build may carry
  window.__st = st; window.__persist = persist;
  window.__nv = { calls: [], lang: [], exported: null, copied: '', importText: '', hadState: had, nFiles: Object.keys(st.files).length, sms: st.sms };
  const inbox = () => st.inbox || args.inbox;
  window.TPNative = {
    load: n => st.files[n] || '',
    save: (n, t) => { st.files[n] = t; persist(); return true; },
    remove: n => { delete st.files[n]; persist(); return true; },
    list: () => Object.keys(st.files).join('\n'),
    theme: () => args.theme || 'light',
    seed: () => seedText,
    langPack: n => { window.__nv.lang.push(n); return (args.lang !== false && typeof __LANG === 'object' && __LANG[n]) || ''; },   // which lists were asked for is kept, to see that only the language in use is read
    info: () => { window.__nv.infos = (window.__nv.infos || 0) + 1; return JSON.stringify({ v: args.version || '1.51', beat: args.beat || 0, up: args.up || 0, nlc: !!st.nl, batt: st.batt === undefined ? args.batt !== false : !!st.batt, seen: args.seen || '', store: args.store || 'web', pkg: args.pkg || (args.store === 'play' ? 'app.uruppika' : 'app.tillpayday'), bd: args.bd === undefined ? '2026-12-01' : args.bd, ll: !!st.ll, tileAsk: true, sdk: 34, sms: st.sms, notif: st.notif, lock: !!st.lock, secure: args.secure !== false, nl: !!st.nl, bk: st.bk || { on: false, dir: '', at: 0, ok: false, msg: '' }, bkpw: !!st.bkpw }); },
    notifs: () => JSON.stringify(st.nl ? st.notifs : []),
    notifsDone: upTo => { window.__nv.calls.push('notifsDone:' + upTo); st.notifs = st.notifs.filter(n => n.ts > +upTo); persist(); },
    notifLog: () => JSON.stringify(st.nlog),
    // alerts from banks' own apps: whatever the inbox in use carries under "bank", once notification access is on
    bankNotifs: () => JSON.stringify({ msgs: st.nl ? (inbox().bank || []).filter(m => m.ts > (st.bankUpTo || 0)) : [] }),
    bankDone: upTo => { window.__nv.calls.push('bankDone:' + upTo); st.bankUpTo = +upTo; persist(); },
    openSite: () => { window.__nv.calls.push('openSite'); },
    // the apps on the pretend phone, for choosing whose alerts to read
    apps: () => JSON.stringify(args.apps || [
      { p: 'com.phonepe.app', n: 'PhonePe', k: 'pay' }, { p: 'com.google.android.apps.nbu.paisa.user', n: 'GPay', k: 'pay' }, { p: 'net.one97.paytm', n: 'Paytm', k: 'pay' },
      { p: 'com.sbi.lotusintouch', n: 'YONO SBI', k: 'bank' }, { p: 'com.idfcfirstbank.optimus', n: 'IDFC FIRST Bank', k: 'bank' }, { p: 'indwin.c3.shareapp', n: 'slice', k: 'bank' },
      { p: 'com.tribe.pay', n: 'Tribe', k: '' }, { p: 'com.instagram.android', n: 'Instagram', k: '' }, { p: 'com.android.chrome', n: 'Chrome', k: '' }, { p: 'com.whatsapp', n: 'WhatsApp', k: 'chat' }]),
    openNotifAccess: () => { window.__nv.calls.push('openNotifAccess'); st.nl = args.allowNl !== false; persist(); },
    takeAction: () => { const a = st.action; st.action = ''; persist(); return a; },
    pickBackupFolder: () => { window.__nv.calls.push('pickBackupFolder'); setTimeout(() => { if (args.pickFolder === false) return window.TP.onBackup(false, ''); st.bk = { on: true, dir: 'Documents/Uruppika', at: Date.now(), ok: true, msg: 'uruppika-auto-2026-12-02.json' }; persist(); window.TP.onBackup(true, 'uruppika-auto-2026-12-02.json'); }, 10); },
    backupOff: () => { window.__nv.calls.push('backupOff'); st.bk = null; persist(); },
    backupNow: () => { window.__nv.calls.push('backupNow'); setTimeout(() => { st.bk.at = Date.now(); persist(); window.TP.onBackup(true, 'uruppika-auto-2026-12-02.json'); }, 10); },
    setLock: on => { window.__nv.calls.push('setLock:' + on); setTimeout(() => { if (on && args.secure === false) return window.TP.onLock(false, false); st.lock = !!on; persist(); window.TP.onLock(true, true); }, 10); },
    askSms: () => { window.__nv.calls.push('askSms'); setTimeout(() => { st.sms = args.grant; persist(); window.TP.onPerm('sms', args.grant, false); }, 30); },
    askNotif: () => { window.__nv.calls.push('askNotif'); st.notif = true; persist(); setTimeout(() => window.TP.onPerm('notif', true, false), 10); },
    scan: (since, debug) => {
      const src = inbox(), arr = (debug ? src.debug : src.normal).filter(m => m.ts > +since);
      const max = Math.max(+since === Infinity ? 0 : +since, ...src.debug.map(m => m.ts));
      // miss: bank messages that came while the phone had the app stopped, counted once as the phone side does
      const miss = !debug && st.sms && !st.missTold ? (args.miss || 0) : 0; if (miss) { st.missTold = 1; persist(); }
      return JSON.stringify({ granted: st.sms, msgs: st.sms ? arr : [], max: st.sms ? max : +since, seen: src.debug.length, miss, missAt: miss ? (args.missAt || 0) : 0, err: '' });
    },
    haptic: k => { window.__nv.calls.push('haptic:' + k); },
    status: t => { st.status = t; persist(); }, quickPeek: () => st.quick || '',
    setAside: n => { if (!/^(core|m-\d{4}-(0[1-9]|1[0-2]))\.json$/.test(n)) return false; if (n in st.files) { st.files['bad-' + n.slice(0, -5) + '-' + Date.now() + '.txt'] = st.files[n]; delete st.files[n]; persist(); } return true; },
    saveLedger: (records, consumed) => {
      if (consumed && !st.quick.startsWith(consumed)) return false;
      const before = { ...st.files };
      try {
        for (const line of records.split('\n')) {
          const i = line.indexOf('\t');
          if (i < 0 || !window.TPNative.save(line.slice(0, i), line.slice(i + 1))) throw Error('Save failed');
        }
      } catch (e) { st.files = before; persist(); return false; }
      st.quick = st.quick.slice(consumed.length); persist(); return true;
    },
    crash: () => args.crash || '',
    clearCrash: () => { window.__nv.calls.push('clearCrash'); },
    copy: t => { window.__nv.copied = t; },
    exportFile: (n, t) => { window.__nv.exported = { n, t }; setTimeout(() => window.TP.onExport(true, true), 10); },
    exportText: (n, mime, t) => { window.__nv.exported = { n, mime, t }; setTimeout(() => window.TP.onExport(true, true), 10); },
    importFile: () => { setTimeout(() => window.TP.onImport(), 10); },
    takeImport: () => window.__nv.importText,
    openSettings: () => { window.__nv.calls.push('openSettings'); if (args.battFix) { st.batt = true; persist(); } },
    // 1.14: sending text to another app, printing, opening a bank's app, and a password on backups (a stand-in for the real encryption)
    share: (t, p) => { window.__nv.calls.push('share:' + p + ':' + t); },
    print: t => { window.__nv.calls.push('print:' + t); },
    openApp: p => { window.__nv.calls.push('openApp:' + p); return ['com.sbi.lotusintouch', 'com.idfcfirstbank.optimus', 'indwin.c3.shareapp'].indexOf(p) > -1; },
    // 1.17: speech, the calendar, a UPI app, the lock screen, the tile, a statement file, a photo of a bill, a file to send
    voice: lang => { window.__nv.calls.push('voice:' + lang); setTimeout(() => window.TP.onVoice(args.voice === undefined ? '' : args.voice, args.voice !== undefined), 10); },
    calendar: (title, ms, rrule, notes) => { window.__nv.calls.push('calendar:' + title + '|' + ms + '|' + rrule + '|' + notes); },
    // a scanned code handed to a UPI app: the test says how the payment went by setting __nv.upiSays, or leaves it unanswered with 'wait'
    upiOpen: uri => { window.__nv.calls.push('upiOpen:' + uri); if (args.upi === false) return false; const says = window.__nv.upiSays || args.upiSays || 'none'; if (says !== 'wait') setTimeout(() => window.TP.onUpi(says), 20); return true; },
    upiPay: (vpa, name, amount, note) => { window.__nv.calls.push('upi:' + vpa + '|' + name + '|' + amount + '|' + note); return args.upi !== false; },
    setLeftNote: on => { st.ll = !!on; persist(); window.__nv.calls.push('setLeftNote:' + on); },
    addTile: () => { window.__nv.calls.push('addTile'); setTimeout(() => window.TP.onTile(args.tile === undefined ? 2 : args.tile), 10); },
    pickStatement: () => { window.__nv.calls.push('pickStatement'); setTimeout(() => window.TP.onStatement(), 10); },
    takeStatement: () => { const t = window.__nv.stmt || ''; window.__nv.stmt = ''; return t; },
    // a locked PDF: the test says which password opens it and what the phone would then hand over
    statementWord: w => { window.__nv.calls.push('statementWord:' + w); window.__nv.stmt = w === window.__nv.pdfWord ? window.__nv.pdfOpen : '{"kind":"pdf","why":"wrong"}'; setTimeout(() => window.TP.onStatement(), 10); },
    statementDrop: () => { window.__nv.calls.push('statementDrop'); },
    photoTake: id => { window.__nv.calls.push('photoTake:' + id); setTimeout(() => { if (args.photo === false) return window.TP.onPhoto(id, false, false); st.files['ph-' + id] = id === 'qr' && window.__nv.qr ? window.__nv.qr : id === 'receipt' && window.__nv.receipt ? window.__nv.receipt : 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDoaKKK+RPXP//Z'; persist(); window.TP.onPhoto(id, true, false); }, 10); },
    photoPick: id => { window.__nv.calls.push('photoPick:' + id); setTimeout(() => { st.files['ph-' + id] = id === 'qr' && window.__nv.qr ? window.__nv.qr : id === 'receipt' && window.__nv.receipt ? window.__nv.receipt : 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDoaKKK+RPXP//Z'; persist(); window.TP.onPhoto(id, true, false); }, 10); },
    shareFile: (name, mime, text, pkg) => { window.__nv.calls.push('shareFile:' + name + ':' + pkg); window.__nv.shared = { name, mime, text, pkg }; return args.shareFile !== false; },
    backupPw: pw => { st.bkpw = pw; persist(); return true; },
    seal: t => st.bkpw ? 'URUPPIKA-LOCKED-1:' + btoa(unescape(encodeURIComponent(st.bkpw + '\n' + t))) : t,
    shareImage: (n, b, c) => { window.__nv.calls.push('shareImage:' + n + ':' + c); window.__nv.image = { n, b, c }; return args.shareImage !== false; },
    open: u => { window.__nv.calls.push('open:' + u); return args.open !== false; },
    sealWith: (t, w) => w ? 'URUPPIKA-LOCKED-1:' + btoa(unescape(encodeURIComponent(w + '\n' + t))) : '',
    unseal: (t, pw) => { try { const raw = decodeURIComponent(escape(atob(t.slice(18)))), i = raw.indexOf('\n'); return raw.slice(0, i) === pw ? raw.slice(i + 1) : ''; } catch (e) { return ''; } }
  };
};
// The wording in other languages is a set of files of the app (assets/lang-*.json), which the phone hands to the page when asked. Here they travel with
// the stand-in itself. only(['ml']) makes one that carries just those languages.
const fs = require('fs'), path = require('path');
const withLang = names => {
  const dir = path.join(__dirname, '..', 'assets'), packs = {};
  const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^lang-[a-z]+\.json$/.test(f)).map(f => f.slice(5, -5)) : [];
  all.filter(n => !names || n === 'keys' || names.indexOf(n) >= 0).forEach(n => { packs[n] = fs.readFileSync(path.join(dir, 'lang-' + n + '.json'), 'utf8'); });
  const f = new Function('args', 'const __LANG = ' + JSON.stringify(packs).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ';\nreturn (' + MOCK.toString() + ')(args);');
  f.only = withLang;
  return f;
};
module.exports = withLang(null);
