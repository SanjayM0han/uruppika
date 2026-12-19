// The invented person of the listing pictures, with the rest of 2026 filled in, so the month and year charts have something to show.
// Everything here is made up. December is left exactly as the other pictures show it.
module.exports = T => {
  const d = JSON.parse(require('./listing-data.js')(T));
  const at = (day, hm) => Date.parse(day + 'T' + hm + ':00+05:30');
  let seed = 20261210; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  let n = 1000;
  for (let m = 1; m <= 11; m++) {
    const mk = '2026-' + String(m).padStart(2, '0'), days = new Date(2026, m, 0).getDate(), items = [];
    const it = (day, hm, a, c, name, how, k) => items.push({ id: 'y' + (++n), d: mk + '-' + String(day).padStart(2, '0'), t: at(mk + '-' + String(day).padStart(2, '0'), hm), a, c, n: name, m: how, k: k || '' });
    const movie = 6 + Math.floor(rnd() * 20), chemist = 4 + Math.floor(rnd() * 22);
    for (let day = 1; day <= days; day++) {
      const wd = new Date(2026, m - 1, day).getDay();   // 0 is Sunday
      if (wd !== 0) { it(day, '08:40', 18, 'travel', 'Bus', 'cash'); if (rnd() < 0.86) it(day, '13:10', pick([110, 120, 120, 95]), 'food', pick(['Lunch', 'Canteen lunch']), 'upi'); }
      if (rnd() < 0.42) it(day, '16:25', pick([15, 15, 20]), 'food', pick(['Tea', 'Chai']), 'cash');
      if (wd === 6) it(day, '18:30', 560 + Math.floor(rnd() * 34) * 10, 'grocery', 'Groceries', 'upi');
      if (wd === 3 && rnd() < 0.8) it(day, '18:45', 110 + Math.floor(rnd() * 8) * 10, 'grocery', 'Vegetables', 'upi');
      if (wd === 0 && day % 14 < 7) it(day, '11:00', pick([370, 400, 350]), 'travel', 'Petrol', 'card', 'c1');
      if (day === 3) it(day, '10:05', 299, 'phone', 'Mobile recharge', 'upi');
      if (day === movie) it(day, '19:20', pick([280, 320, 240]), 'fun', 'Movie', 'card', 'c1');
      if (day === chemist) it(day, '19:05', 140 + Math.floor(rnd() * 20) * 10, 'health', 'Pharmacy', 'card', 'c1');
      if ((wd === 5 || wd === 0) && rnd() < 0.55) it(day, '20:30', 150 + Math.floor(rnd() * 12) * 10, 'food', 'Dinner', 'upi');
      if (rnd() < 0.12) it(day, '21:40', pick([60, 75, 90]), 'food', 'Snacks', 'upi');
    }
    d.months[mk] = { items, updatedAt: at(mk + '-' + String(days).padStart(2, '0'), '22:00') };
    d.core.inc.push({ id: 'ny' + m, d: mk + '-01', a: 32000, n: 'Salary', k: 'k1', i: '4821', s: 1, ts: at(mk + '-01', '10:15') });
    if (m % 3 === 0) d.core.inc.push({ id: 'nf' + m, d: mk + '-18', a: pick([3000, 3500, 4200]), n: 'Freelance work', k: 'k2', i: '7310', s: 0, ts: at(mk + '-18', '17:40') });
    d.core.bills.forEach(b => { if (!b.emi || m >= 3) b.paid[mk] = 1; });
    // what was put aside each month: the goals' own totals, spread back over the months before
    d.core.goals.forEach(g => { const back = Math.round(g.saved / g.monthly) - 1; if (12 - m <= back) { g.paid[mk] = 1; g.adds.unshift({ a: g.monthly, c: mk + '-01', d: mk + '-03' }); } });
  }
  d.core.goals.forEach(g => g.adds.sort((a, b) => a.d < b.d ? -1 : 1));
  return JSON.stringify(d);
};
