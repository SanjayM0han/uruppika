// Writes test/json-cases.txt for JsonCheckTest: one case a line, "1" or "0" (what JSON.parse says of it), a tab, the text in base64.
// The same list every time: the random numbers come from a fixed seed. Run: node tools/gen_json_cases.js
const fs = require('fs'), path = require('path');
let seed = 20261223;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const str = () => pick(['', 'Tea', 'ചായ', 'चाय', 'a"b', 'back\\slash', 'tab\there', 'line\nbreak', '₹1,200', '\u2028', 'emoji 🙂', 'q\u0001', '/', 'm-2026-12']);
const num = () => pick([0, -0, 1, -1, 12.5, 1e21, 1e-7, 0.1, 123456789012, -3.25e-9, 5e300]);
function val(d) {
  const r = rnd();
  if (d > 4 || r < 0.25) return pick([null, true, false, num(), num(), str(), str()]);
  if (r < 0.6) { const o = {}, n = Math.floor(rnd() * 4); for (let i = 0; i < n; i++) o[str() + i] = val(d + 1); return o; }
  const a = [], n = Math.floor(rnd() * 4); for (let i = 0; i < n; i++) a.push(val(d + 1)); return a;
}
const cases = new Set([
  '', ' ', '{}', '[]', ' { } ', '[ ]', 'null', 'true', 'false', 'nul', 'tru', 'True', '0', '-0', '01', '1.', '.5', '-', '+1', '1e', '1e+', '1e+2', '1E-3', '1.5e3', '0x10', 'NaN', 'Infinity', '-Infinity',
  '"a"', '"a', 'a"', '"\\u00e9"', '"\\u00g9"', '"\\u12"', '"\\x41"', '"\\\'"', '"\\/"', '"\\b\\f\\n\\r\\t"', '"tab\there"', '"line\nbreak"', "'a'", '"\ud83d"', '"\\ud83d\\ude42"',
  '{"a":1,}', '[1,]', '[,1]', '{"a"}', '{"a":}', '{a:1}', '{"a":1 "b":2}', '{"a":1,"a":2}', '[1 2]', '{"a":[{"b":[]}]}', '{} {}', '{}x', 'x{}', '[]]', '[[]', '{"a":{"b":{"c":{}}}}',
  '\t\r\n {"a" : [ 1 , 2 ] }\n', '\u00a0{}', '{}\u00a0', '\ufeff{}', '/* c */ {}', '{} // c', '[1,2,3', '{"a":1', '"', '\\', '{"a":"\\"}', '{"a":"\\\\"}',
  '['.repeat(150) + ']'.repeat(150), '['.repeat(150) + ']'.repeat(149), '{"a":'.repeat(120) + '1' + '}'.repeat(120),
]);
for (let i = 0; i < 260; i++) {
  const good = JSON.stringify(val(0), null, pick([0, 0, 1, '\t']));
  cases.add(good);
  for (let k = 0; k < 2; k++) {   // the same text with one thing wrong, or not wrong, as chance has it
    const at = Math.floor(rnd() * (good.length + 1)), how = rnd();
    cases.add(how < 0.4 ? good.slice(0, at) + good.slice(at + 1) : how < 0.8 ? good.slice(0, at) + pick(['"', ',', ':', '{', '}', '[', ']', '0', '-', '.', 'e', ' ', '\\', 'n', '\n']) + good.slice(at) : good.slice(0, at));
  }
}
const lines = [...cases].map(t => { let ok = 1; try { JSON.parse(t); } catch (e) { ok = 0; } return ok + '\t' + Buffer.from(t, 'utf8').toString('base64'); });
fs.writeFileSync(path.join(__dirname, '..', 'test', 'json-cases.txt'), lines.join('\n') + '\n');
console.log(lines.length + ' cases, ' + lines.filter(l => l[0] === '1').length + ' of them JSON');
