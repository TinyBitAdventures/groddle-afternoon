/**
 * The hall demo's stage 3 (lane hallident): js/hall-demo.js's stand-in for the site, for the bank,
 * the hopper and the crest (the site's src/HallExtras.php routes, in this page only). Nothing here
 * is saved or sent anywhere; it never runs online (hall-demo.js hallDemoFrom).
 *
 * ?halldemo=bank   the hall room, by the vault: a bank with a ledger (deposits, an officer's withdrawal
 *                  with its reason, a shop box paying in)
 * ?halldemo=pool   the machine room, by the hopper: planks and fuel from three members, two batches made
 * ?halldemo=crest  the hall's lot: the crest on its sign, and the group window open at the crest picker
 * &hallrole=member shows what a member who is not a lead sees (no withdrawing, no crest picker).
 */

import { HALL_DEMO_GROUP, HALL_DEMO_JOB, hallDemo, setHallDemoTakings } from './hall-demo.js?v=bdb94fe7';
import { FUEL, FUEL_CELL, FUEL_PER_CELL, POOL_RULE, cleanWhy, hopperRecipes, normalizeCrest, splitByWeight } from './hall-extras.js?v=58f35805';

const ME = Object.freeze({ id: 1, name: 'You' });
const NAMES = Object.freeze({ 1: 'You', 2: 'Mabbie Grendel', 3: 'Tinker Pot', 4: 'Ollo Fennel' });
const who = (id) => ({ id, name: NAMES[id] || 'Someone' });
const clone = (v) => JSON.parse(JSON.stringify(v));
const HOUR = 3600000;

let world = null;

function freshWorld() {
  const now = Date.now();
  const role = hallDemo()?.role || 'admin';
  const log = [
    { at: now - 50 * HOUR, who: who(2), kind: 'deposit', amount: 1000, balance: 1000, why: '' },
    { at: now - 30 * HOUR, who: who(1), kind: 'deposit', amount: 1500, balance: 2500, why: '' },
    { at: now - 20 * HOUR, who: who(3), kind: 'shop', amount: 75, balance: 2575, why: 'Shop sale: 3 Planks' },
    { at: now - 4 * HOUR, who: who(2), kind: 'withdraw', amount: 125, balance: 2450, why: 'Seeds for the garden' },
  ].reverse();
  return {
    role,
    balance: 2450,
    log,
    crest: { shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' },
    mode: 'split',
    // Rows in the order they went in (the site's FIFO).
    pool: [
      { user: 3, class: 'plank', n: 12 },
      { user: 1, class: 'plank', n: 8 },
      { user: 4, class: FUEL, n: 2 * FUEL_PER_CELL },
      { user: 2, class: 'plank', n: 6 },
    ],
    runs: [
      { at: now - 6 * HOUR, who: who(3), machine: 'woodworker', recipe: 'board', qty: 2, made: { board: 2 }, shares: [{ id: 3, name: NAMES[3], pct: 80, items: { board: 1 } }, { id: 4, name: NAMES[4], pct: 20, items: { board: 1 } }], mode: 'split' },
    ],
    since: now - 40 * 24 * HOUR,
  };
}

const W = () => (world ||= freshWorld());
const lead = () => W().role === 'admin' || W().role === 'officer';
const refused = (why, text, extra = {}) => ({ status: 'refused', why, text, ...extra });

// A shop box set to pay the bank pays in here (hall-demo.js's buy).
setHallDemoTakings((box, total, label) => {
  const w = W();
  w.balance += total;
  w.log.unshift({ at: Date.now(), who: box.stocker ? { ...box.stocker } : who(1), kind: 'shop', amount: total, balance: w.balance, why: `Shop sale: ${label}` });
});

/** Tests: start the demo's stage 3 world afresh. */
export function resetHallExtrasDemo() {
  world = null;
}

function unitValue(cls, catalog) {
  if (cls === FUEL) return (Number(catalog?.[FUEL_CELL]?.baseCost) || 50) / FUEL_PER_CELL;
  return Number(catalog?.[cls]?.baseCost) || 1;
}

function poolView(catalog) {
  const w = W();
  const classes = new Map();
  const value = new Map();
  for (const r of w.pool) {
    const c = classes.get(r.class) || { class: r.class, n: 0, mine: 0 };
    c.n += r.n;
    if (r.user === ME.id) c.mine += r.n;
    classes.set(r.class, c);
    value.set(r.user, (value.get(r.user) || 0) + r.n * unitValue(r.class, catalog));
  }
  const all = [...value.values()].reduce((a, b) => a + b, 0);
  const shares = [...value.entries()].map(([id, v]) => ({ id, name: NAMES[id], value: Math.round(v), pct: all ? Math.round((100 * v) / all) : 0 })).sort((a, b) => b.value - a.value || a.id - b.id);
  return { mode: w.mode, hopper: [...classes.values()].sort((a, b) => a.class.localeCompare(b.class)), shares, runs: clone(w.runs), job: HALL_DEMO_JOB };
}

/** The site's routes for stage 3 in the demo (features/hall-extras-feature.js siteOf). */
export function hallExtrasDemoSite({ catalog = {}, recipes = {} } = {}) {
  const cat = () => (typeof catalog === 'function' ? catalog() : catalog);
  const recs = () => (typeof recipes === 'function' ? recipes() : recipes);
  return {
    demo: true,
    async extras(gid) {
      const w = W();
      const member = Number(gid) === HALL_DEMO_GROUP.id && !hallDemo()?.visitor;
      return {
        group: { ...HALL_DEMO_GROUP },
        member,
        role: member ? w.role : null,
        lead: member && lead(),
        crest: w.crest ? { ...w.crest } : null,
        bank: member ? { balance: w.balance, mayWithdraw: lead(), log: clone(w.log) } : null,
        pool: member ? poolView(cat()) : null,
        card: member ? { id: ME.id, name: ME.name, title: w.role === 'admin' ? 'Administrator' : w.role === 'officer' ? 'Officer' : 'Member', role: w.role, since: w.since } : null,
        rule: POOL_RULE,
      };
    },
    async crests(ids) {
      return { crests: Object.fromEntries((ids || []).filter((id) => Number(id) === HALL_DEMO_GROUP.id && W().crest).map((id) => [id, { ...W().crest }])) };
    },
    async deposit(_gid, { op, n }, purse = 0) {
      const w = W();
      const k = Number(n);
      if (!Number.isInteger(k) || k <= 0) return refused('amount', 'Put in a whole number of currants.');
      if (k > purse) return refused('short', "You don't have that many currants.");
      w.balance += k;
      w.log.unshift({ at: Date.now(), who: who(1), kind: 'deposit', amount: k, balance: w.balance, why: '' });
      return { status: 'settled', op, kind: 'deposit', n: k, balance: w.balance, gave: {}, got: {}, currants: -k };
    },
    async withdraw(_gid, { op, n, why }) {
      const w = W();
      const k = Number(n);
      if (!lead()) return refused('lead', 'Only the administrator and officers can take currants out.');
      if (!Number.isInteger(k) || k <= 0) return refused('amount', 'Take out a whole number of currants.');
      const reason = cleanWhy(why);
      if (!reason) return refused('why', 'Say what the currants are for: every member sees it.');
      if (k > w.balance) return refused('balance', "The bank doesn't hold that many.", { balance: w.balance });
      w.balance -= k;
      w.log.unshift({ at: Date.now(), who: who(1), kind: 'withdraw', amount: k, balance: w.balance, why: reason });
      return { status: 'settled', op, kind: 'withdraw', n: k, balance: w.balance, why: reason, gave: {}, got: {}, currants: k };
    },
    async put(_gid, { op, class: cls, n }, have = 0) {
      const k = Number(n);
      if (!Number.isInteger(k) || k <= 0 || k > have) return refused('short', "You don't have that many.");
      W().pool.push({ user: ME.id, class: cls === FUEL_CELL ? FUEL : cls, n: cls === FUEL_CELL ? k * FUEL_PER_CELL : k });
      return { status: 'settled', op, kind: 'put', class: cls, n: k, gave: { [cls]: k }, got: {}, currants: 0 };
    },
    async take(_gid, { op, class: cls, n }) {
      const w = W();
      const stored = cls === FUEL_CELL ? FUEL : cls;
      let units = cls === FUEL_CELL ? Number(n) * FUEL_PER_CELL : Number(n);
      const mine = w.pool.filter((r) => r.user === ME.id && r.class === stored).reduce((a, r) => a + r.n, 0);
      if (!(units > 0) || mine < units) return refused('yours', 'Only what you put in, and is still there, can come back to you.');
      for (let i = w.pool.length - 1; i >= 0 && units > 0; i -= 1) {
        const r = w.pool[i];
        if (r.user !== ME.id || r.class !== stored) continue;
        const t = Math.min(units, r.n);
        r.n -= t;
        units -= t;
      }
      w.pool = w.pool.filter((r) => r.n > 0);
      return { status: 'settled', op, kind: 'take', class: cls, n: Number(n), gave: {}, got: { [cls]: Number(n) }, currants: 0 };
    },
    async run(_gid, { op, machine, recipe, qty }) {
      const w = W();
      const r = hopperRecipes(recs()).find((x) => x.key === recipe && x.machine === machine);
      if (!r) return refused('recipe', "That machine doesn't make that.");
      const q = Number(qty);
      if (!Number.isInteger(q) || q < 1 || q > r.limit) return refused('qty', `Make 1 to ${r.limit} at a time.`);
      const need = Object.fromEntries(Object.entries(r.in).map(([c, n]) => [c, n * q]));
      need[FUEL] = (need[FUEL] || 0) + Math.max(1, r.fuel * q);
      for (const [c, n] of Object.entries(need)) {
        if (w.pool.filter((x) => x.class === c).reduce((a, x) => a + x.n, 0) < n) return refused(c === FUEL ? 'fuel' : 'need', c === FUEL ? 'The hopper needs more fuel: put in a Fuel Cell.' : "The hopper doesn't hold enough for that.");
      }
      const weights = {};
      const order = [];
      for (const [c, n] of Object.entries(need)) {
        let left = n;
        for (const row of w.pool) {
          if (row.class !== c || left <= 0) continue;
          const t = Math.min(left, row.n);
          row.n -= t;
          left -= t;
          if (!(row.user in weights)) order.push(String(row.user));
          weights[row.user] = (weights[row.user] || 0) + t * unitValue(c, cat());
        }
      }
      w.pool = w.pool.filter((x) => x.n > 0);
      const made = Object.fromEntries(Object.entries(r.out).map(([c, n]) => [c, n * q]));
      // Each thing made is split on its own (the site's HallExtras::run), every member's share by what they gave.
      const all = Object.values(weights).reduce((a, b) => a + b, 0);
      const items = Object.fromEntries(order.map((u) => [u, {}]));
      for (const [c, n] of Object.entries(made)) {
        const split = splitByWeight(n, weights, order);
        for (const u of order) if (split[u]) items[u][c] = split[u];
      }
      const shares = order.map((u) => ({ id: Number(u), name: NAMES[u] || 'Someone', pct: all ? Math.round((100 * weights[u]) / all) : 0, items: items[u] }));
      w.runs.unshift({ at: Date.now(), who: who(1), machine, recipe, qty: q, made, shares: w.mode === 'split' ? shares : [], mode: w.mode });
      return { status: 'settled', op, machine, recipe, qty: q, made, shares: w.mode === 'split' ? shares : [], mode: w.mode, gave: {}, got: {}, currants: 0 };
    },
    async mode(_gid, mode) {
      if (!lead()) throw Object.assign(new Error("Only the group's administrator and officers choose where batches go."), { status: 403 });
      W().mode = mode === 'cabinet' ? 'cabinet' : 'split';
      return { mode: W().mode };
    },
    async crest(_gid, body) {
      if (!lead()) throw Object.assign(new Error("Only the group's administrator and officers choose its crest."), { status: 403 });
      const c = normalizeCrest(body);
      W().crest = c;
      return { crest: c };
    },
  };
}
