// Uruppika - Copyright (c) 2026 Sanjay Mohan - sanjaymohan.pages.dev - MIT licence.
// Invented data for the sweep in sweep.js: one made-up person on Thursday 10 December 2026, with spends, bills, an EMI,
// subscriptions, a card, two bank accounts, a wallet, cash, goals and income, so that most screens have something to show.
module.exports = T => {
  const at = (d, hm) => Date.parse(d + 'T' + (hm || '13:00') + ':00+05:30');
  let n = 0;
  const it = (d, hm, a, c, name, m, k, more) => Object.assign({ id: 'i' + (++n), d, t: at(d, hm), a, c, n: name, m, k: k || '' }, more || {});
  const D = x => '2026-12-' + String(x).padStart(2, '0');
  const items = [
    it(D(1), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(1), '13:10', 120, 'food', 'Canteen lunch', 'upi'),
    it(D(2), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(2), '18:30', 742, 'grocery', 'Groceries', 'upi'),
    it(D(3), '10:05', 299, 'phone', 'Mobile recharge', 'upi'), it(D(3), '16:30', 15, 'food', 'Tea', 'cash'),
    it(D(4), '13:15', 110, 'food', 'Lunch', 'upi'), it(D(4), '18:50', 60, 'travel', 'Auto', 'cash'),
    it(D(5), '19:20', 280, 'fun', 'Movie', 'card', 'c1'), it(D(5), '21:40', 90, 'food', 'Snacks', 'upi'),
    it(D(6), '11:00', 370, 'travel', 'Petrol', 'card', 'c1'),
    it(D(7), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(7), '13:05', 110, 'food', 'Lunch', 'upi'), it(D(7), '18:45', 145, 'grocery', 'Vegetables', 'upi'),
    it(D(8), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(8), '16:20', 15, 'food', 'Tea', 'cash'), it(D(8), '20:30', 169, 'food', 'Dinner', 'upi'),
    it(D(9), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(9), '13:10', 110, 'food', 'Lunch', 'upi'), it(D(9), '19:05', 310, 'health', 'Pharmacy', 'card', 'c1'),
    it(D(10), '08:40', 18, 'travel', 'Bus', 'cash'), it(D(10), '10:30', 20, 'food', 'Chai', 'cash'), it(D(10), '13:10', 120, 'food', 'Canteen lunch', 'upi')
  ];
  const core = {
    v: 3, salary: 32000, payday: 1, daily: 500, checkins: {}, ver: '1.31', updatedAt: T - 60000,
    auto: { on: 1, asked: 1 },
    cycles: { '2026-12-01': { alloc: { g1: 4000, g2: 2000 }, at: at(D(1), '10:20'), bills: 10500, daily: 500, from: D(1), salary: 32000, savings: 6000 } },
    bills: [
      { id: 'b1', name: 'Rent', amount: 6500, day: 5, paid: { '2026-12': 1 } },
      { id: 'b2', name: 'Bike EMI', amount: 2400, day: 12, paid: {}, emi: true, left: 14, oleft: 24, bal: 33600, orig: 57600 },
      { id: 'b3', name: 'Broadband', amount: 600, day: 18, paid: {}, sub: true },
      { id: 'b4', name: 'Gym', amount: 1000, day: 25, paid: {}, sub: true }
    ],
    goals: [
      { id: 'g1', name: 'Emergency fund', kind: 'cash', target: 100000, saved: 28000, monthly: 4000, day: 3, paid: { '2026-12': 1 }, adds: [{ a: 4000, c: '2026-12-01', d: D(3) }] },
      { id: 'g2', name: 'Gold', kind: 'gold', target: 60000, saved: 18000, monthly: 2000, day: 3, paid: { '2026-12': 1 }, adds: [{ a: 2000, c: '2026-12-01', d: D(3) }] }
    ],
    cards: [
      { id: 'c1', name: 'Cashback card', kind: 'credit', net: 'Visa', last: '2285', stmt: 20, due: 8, paid: {}, limit: 50000, avl: { a: 46322, t: at(D(9), '19:06') } },
      { id: 'c2', name: 'Salary account card', kind: 'debit', net: 'RuPay', last: '4821', paid: {} }
    ],
    caps: { food: 4000, travel: 1500, grocery: 3000, _rest: 7000 },
    rules: [],
    accts: { '4821': { b: 21640, t: at(D(10), '13:11'), n: 'Salary account' }, '7310': { b: 8250, t: at(D(6), '17:40'), n: '' } }, acct: '4821',
    wallets: [{ id: 'w1', name: 'UPI Lite', kind: 'wallet', b: 640, t: at(D(7), '09:15') }],
    cash: { base: 2400, at: T },
    inc: [
      { id: 'n1', d: D(1), a: 32000, n: 'Salary', k: 'k1', i: '4821', s: 1, ts: at(D(1), '10:15') },
      { id: 'n2', d: D(6), a: 3500, n: 'Freelance work', k: 'k2', i: '7310', s: 0, ts: at(D(6), '17:40') }
    ]
  };
  return JSON.stringify({ core, months: { '2026-12': { items, updatedAt: T - 60000 } } });
};
