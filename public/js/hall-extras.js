/**
 * Group halls stage 3 (lane hallident, Austin 2026-12-08; ideas from compostghost, Friendly I346 and
 * flask): a group's bank, the machine room's shared hopper, the crest and the member's ID card. Pure
 * data, rules and words (no Pixi); features/hall-extras-feature.js draws them, the site keeps them
 * (groddle-afternoon-site src/HallExtras.php, which tests compare with this file).
 *
 * Behind its own switch, OFF by default (Austin: in development with previews). Online it is on when
 * the realtime server's hello says `hallExtras: true` (GRODDLE_HALL_EXTRAS=1 on the server; the site's
 * GRODDLE_HALL_EXTRAS true in wp-config); solo only the hall demo (?halldemo=...&hallextras=1, or a
 * stage-3 demo state: &halldemo=bank|pool|crest) turns it on.
 *
 * What is Glitch's and what is ours (inventions: group-hall-bank, group-hall-hopper, group-crest):
 * - The bank is Glitch's organization balance (GameServerJS groups/organization.js 40-110: get_balance,
 *   make_deposit, make_withdrawal and a transaction_history of who, when, how much). Who may withdraw,
 *   the reason, the ledger every member reads and the shop paying into it are ours.
 * - The hopper is ours (Friendly's idea): Glitch's machines made for one player at a time.
 * - The crest and the ID card are ours (flask's idea). The shields and symbols here are placeholders:
 *   the shapes are plain outlines and the symbols are the Giants' shrine symbols (Tiny Speck's CC0
 *   vectors, assets/sprites/giant-symbols), until Grok Bot's job 14 (research/art-briefs/
 *   hall-identity-2026-12-08) draws the real shields, 12 symbols and the card's frame. No mascot.
 */

import { MACHINE_LABELS, MACHINE_SKILLS } from './machine-rooms.js?v=17cb9ea1';

/* ------------------------------------------------------------------ */
/* The switch                                                          */
/* ------------------------------------------------------------------ */

const DEMO_STATES = Object.freeze(['bank', 'pool', 'crest']);

/** Solo: on only for the hall demo that asks for stage 3. Online: what the server's hello said. */
export function hallExtrasFromPage(scope = globalThis) {
  try {
    if (scope?.GRODDLE_MODE === 'multiplayer') return false;
    const q = new URLSearchParams(scope?.location?.search || '');
    if (!q.has('halldemo')) return false;
    return q.get('hallextras') === '1' || DEMO_STATES.includes(String(q.get('halldemo') || ''));
  } catch {
    return false;
  }
}

let on = hallExtrasFromPage();

/** Is stage 3 on? */
export const hallExtrasOn = () => on;

/** The server's hello (realtime-client: `hallExtras`), tests and QA. */
export function setHallExtras(value) {
  on = value === true;
  return on;
}

/** The stage-3 demo state a page asks for (bank, pool, crest), or ''. */
export function hallExtrasDemoState(search = globalThis.location?.search || '') {
  try {
    const s = String(new URLSearchParams(search).get('halldemo') || '');
    return DEMO_STATES.includes(s) ? s : '';
  } catch {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

/** The hopper's rule, as the site says it too (HallExtras::POOL_RULE). */
export const POOL_RULE = "What the hopper makes is shared by what went into it: each member's share is the currant value of their things the batch used.";

export const EXTRAS_TEXT = Object.freeze({
  bank: 'Group bank',
  vault: "The group's vault",
  vaultSub: (name) => `${name}'s bank. Every member sees who put in and took out.`,
  openVault: 'Open',
  balance: (n) => `${Number(n || 0).toLocaleString('en-US')} currants`,
  deposit: 'Put in',
  withdraw: 'Take out',
  depositTitle: 'Put currants in the bank',
  withdrawTitle: 'Take currants out of the bank',
  why: 'What for?',
  whyHint: 'Members see this in the ledger.',
  onlyLeads: 'Only the founder and officers can take currants out.',
  ledger: 'Ledger',
  ledgerEmpty: 'Nothing in or out yet.',
  line: (l) => (l.kind === 'deposit'
    ? `${l.who?.name || 'Someone'} put in ${Number(l.amount).toLocaleString('en-US')}`
    : l.kind === 'shop'
      ? `${l.who?.name || 'Someone'}'s shop box paid in ${Number(l.amount).toLocaleString('en-US')}${l.why ? ` (${l.why.replace(/^Shop sale: /, '')})` : ''}`
      : `${l.who?.name || 'Someone'} took out ${Number(l.amount).toLocaleString('en-US')}: ${l.why || ''}`),
  after: (n) => `Balance after: ${Number(n || 0).toLocaleString('en-US')}`,
  hopper: "The hall's hopper",
  hopperSub: 'Members fill it; anyone runs a machine from it; what it makes is shared.',
  openHopper: 'Open',
  hopperEmpty: 'The hopper is empty. Put in what the machines make things from, or a Fuel Cell.',
  put: 'Put in',
  takeBack: 'Take back',
  run: 'Run',
  fuel: 'Fuel',
  fuelUnits: (n) => `${n} fuel (${Math.floor(n / FUEL_PER_CELL)} Fuel Cell${Math.floor(n / FUEL_PER_CELL) === 1 ? '' : 's'})`,
  shares: 'Who filled it',
  mine: (n) => `${n} yours`,
  runs: 'Batches',
  runLine: (r) => `${r.who?.name || 'Someone'} made ${Object.entries(r.made || {}).map(([c, n]) => `${n} ${c.replace(/_/g, ' ')}`).join(', ')}${r.mode === 'cabinet' ? ', into the cabinet' : ''}`,
  modeSplit: 'Share among who filled it',
  modeCabinet: 'Into the group cabinet',
  modeLabel: 'Batches go',
  noHall: 'The hopper is in the hall\'s machine room. This group has no hall yet.',
  crest: 'Crest',
  crestEdit: 'Change the crest',
  crestNone: 'No crest yet.',
  crestPlaceholder: 'Placeholder shields until the hall art is drawn.',
  shape: 'Shield',
  symbol: 'Symbol',
  field: 'Colour',
  charge: 'Symbol colour',
  save: 'Save',
  clear: 'Take down',
  card: 'ID card',
  cardMember: 'Member since',
  cardPlaceholder: 'Placeholder card until its frame is drawn.',
  pays: 'Takings go',
  paysStocker: 'To me',
  paysBank: "To the group's bank",
  offline: "The hall can't be reached right now. Try again in a moment.",
  member: "Only the group's members can use this.",
});

/* ------------------------------------------------------------------ */
/* The crest                                                           */
/* ------------------------------------------------------------------ */

/** Shield outlines in a 100 x 120 box (placeholders, ours; the site's HallExtras::SHAPES). */
export const CREST_SHAPE_PATHS = Object.freeze({
  heater: 'M6 6 H94 V52 C94 86 72 106 50 116 C28 106 6 86 6 52 Z',
  round: 'M6 62 A44 44 0 1 1 94 62 A44 44 0 1 1 6 62 Z',
  kite: 'M50 4 C78 10 94 26 94 44 C94 72 70 100 50 116 C30 100 6 72 6 44 C6 26 22 10 50 4 Z',
  banner: 'M10 4 H90 V112 L50 92 L10 112 Z',
});
export const CREST_SHAPES = Object.freeze(Object.keys(CREST_SHAPE_PATHS));
export const CREST_SHAPE_LABELS = Object.freeze({ heater: 'Heater', round: 'Round', kite: 'Kite', banner: 'Banner' });

/** The Giants' shrine symbols (Tiny Speck CC0, tools/giant-symbols/build.mjs; ti is Tii). '' is none. */
export const CREST_SYMBOLS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);
export const crestSymbolUrl = (s) => (CREST_SYMBOLS.includes(s) ? `assets/sprites/giant-symbols/${s}.svg` : '');
export const crestSymbolLabel = (s) => (s === 'ti' ? 'Tii' : s ? s[0].toUpperCase() + s.slice(1) : 'None');

/** One palette (the site's HallExtras::COLOURS), so no crest is unreadable or garish. */
export const CREST_COLOURS = Object.freeze([
  { key: 'cream', label: 'Cream', hex: '#f4ead2' },
  { key: 'gold', label: 'Gold', hex: '#e0b341' },
  { key: 'orange', label: 'Orange', hex: '#e07b39' },
  { key: 'red', label: 'Red', hex: '#c0443c' },
  { key: 'plum', label: 'Plum', hex: '#8e3b6e' },
  { key: 'purple', label: 'Purple', hex: '#6b4fa3' },
  { key: 'blue', label: 'Blue', hex: '#3c6fb4' },
  { key: 'teal', label: 'Teal', hex: '#2f8f8a' },
  { key: 'green', label: 'Green', hex: '#5a9a3c' },
  { key: 'brown', label: 'Brown', hex: '#7a5232' },
  { key: 'slate', label: 'Slate', hex: '#5b6670' },
  { key: 'ink', label: 'Ink', hex: '#2a2633' },
]);
const HEX = Object.fromEntries(CREST_COLOURS.map((c) => [c.key, c.hex]));
export const crestHex = (key) => HEX[key] || '';

/** A crest the site would keep ({shape, symbol, field, charge}), or null. */
export function normalizeCrest(c) {
  if (!c || typeof c !== 'object') return null;
  const shape = String(c.shape || '');
  const symbol = String(c.symbol ?? '');
  const field = String(c.field || '');
  const charge = String(c.charge || '');
  if (!CREST_SHAPES.includes(shape) || !(symbol === '' || CREST_SYMBOLS.includes(symbol)) || !HEX[field] || !HEX[charge] || field === charge) return null;
  return { shape, symbol, field, charge };
}

/** A fresh crest to start the picker from (a group with none). */
export const DEFAULT_CREST = Object.freeze({ shape: 'heater', symbol: 'friendly', field: 'blue', charge: 'gold' });

let tintIds = 0;

/**
 * The crest as an inline SVG (the group page, the member list, chat rows): the shield in its colour
 * with a darker edge, the symbol tinted the second colour. `placeholder` marks it for the art swap
 * (data-crest-placeholder; the real art replaces this function's body, the keys stay).
 */
export function crestSvg(crest, { size = 28, title = '' } = {}) {
  const c = normalizeCrest(crest);
  if (!c) return '';
  const id = `crest-tint-${(tintIds += 1)}`;
  const sym = crestSymbolUrl(c.symbol);
  const label = title ? `<title>${title.replace(/[<>&"]/g, '')}</title>` : '';
  const art = sym
    ? `<defs><filter id="${id}" color-interpolation-filters="sRGB"><feFlood flood-color="${crestHex(c.charge)}"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs><image href="${sym}" x="22" y="24" width="56" height="64" preserveAspectRatio="xMidYMid meet" filter="url(#${id})"/>`
    : '';
  return `<svg class="hx-crest" data-crest="${c.shape}:${c.symbol}:${c.field}:${c.charge}" data-crest-placeholder="" viewBox="0 0 100 120" width="${Math.round(size * 100 / 120)}" height="${size}" role="img" aria-label="${title ? title.replace(/[<>&"]/g, '') : 'Group crest'}">${label}<path d="${CREST_SHAPE_PATHS[c.shape]}" fill="${crestHex(c.field)}" stroke="rgba(0,0,0,0.45)" stroke-width="4"/>${art}</svg>`;
}

/**
 * The crest on a canvas (the hall's sign in the world, where an SVG's own <image> cannot load):
 * `symbol` a loaded Image of the symbol, or null. Returns the canvas.
 */
export function drawCrest(canvas, crest, symbol = null) {
  const c = normalizeCrest(crest);
  const ctx = canvas?.getContext?.('2d');
  if (!c || !ctx) return canvas;
  const k = canvas.height / 120;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(k, k);
  const shape = new Path2D(CREST_SHAPE_PATHS[c.shape]);
  ctx.fillStyle = crestHex(c.field);
  ctx.fill(shape);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.stroke(shape);
  ctx.restore();
  if (symbol) {
    const tmp = canvas.ownerDocument?.createElement?.('canvas') || new OffscreenCanvas(canvas.width, canvas.height);
    tmp.width = canvas.width;
    tmp.height = canvas.height;
    const t = tmp.getContext('2d');
    const w = 56 * k;
    const h = 64 * k;
    const r = Math.min(w / (symbol.naturalWidth || symbol.width || w), h / (symbol.naturalHeight || symbol.height || h));
    const dw = (symbol.naturalWidth || symbol.width || w) * r;
    const dh = (symbol.naturalHeight || symbol.height || h) * r;
    t.drawImage(symbol, 50 * k - dw / 2, 56 * k - dh / 2, dw, dh);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = crestHex(c.charge);
    t.fillRect(0, 0, tmp.width, tmp.height);
    ctx.drawImage(tmp, 0, 0);
  }
  return canvas;
}

/* ------------------------------------------------------------------ */
/* The bank                                                            */
/* ------------------------------------------------------------------ */

export const DEPOSIT_MAX = 1000000;
export const WHY_MAX = 80;

/** Founder (admin) and officers withdraw. */
export const mayWithdraw = (role) => role === 'admin' || role === 'officer';

/** A typed amount: a whole number from 1 to max, or 0. */
export function parseAmount(text, max = DEPOSIT_MAX) {
  const n = Number(String(text ?? '').replace(/[,\s]/g, ''));
  return Number.isInteger(n) && n > 0 && n <= max ? n : 0;
}

/** A withdrawal's reason as the site keeps it: one line, at most WHY_MAX. */
export const cleanWhy = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, WHY_MAX);

/* ------------------------------------------------------------------ */
/* The hopper                                                          */
/* ------------------------------------------------------------------ */

/** The machine room's machines the hopper feeds (js/machine-rooms.js). */
export const HOPPER_MACHINES = Object.freeze(['woodworker', 'fuelmaker', 'blockmaker', 'metalmaker']);
export const FUEL = '@fuel';
export const FUEL_CELL = 'fuel_cell';
/** A Fuel Cell's fuel (machines.js FUEL_PER_CELL; the site's data perCell). */
export const FUEL_PER_CELL = 50;

export const machineLabel = (m) => MACHINE_LABELS[m] || m;
export const machineSkill = (m) => MACHINE_SKILLS[m] || '';

/** The machines' recipes from the recipe catalog (keyed as recipes.json, as the site keys them). */
export function hopperRecipes(catalog) {
  const out = [];
  for (const [key, r] of Object.entries(catalog || {})) {
    if (!HOPPER_MACHINES.includes(r?.tool)) continue;
    out.push({
      key,
      machine: r.tool,
      name: r.name || key,
      limit: Math.max(1, Number(r.taskLimit) || 1),
      fuel: Number(r.toolWear) || 0,
      in: Object.fromEntries((r.inputs || []).map((x) => [x.classTsid, Number(x.qty) || 0])),
      out: Object.fromEntries((r.outputs || []).map((x) => [x.classTsid, Number(x.qty) || 0])),
    });
  }
  return out.sort((a, b) => HOPPER_MACHINES.indexOf(a.machine) - HOPPER_MACHINES.indexOf(b.machine) || a.name.localeCompare(b.name));
}

/** What the hopper takes: every hopper recipe's inputs, and Fuel Cells (HallExtras::poolClasses). */
export function hopperClasses(recipes) {
  const out = new Set([FUEL_CELL]);
  for (const r of recipes || []) for (const c of Object.keys(r.in)) out.add(c);
  return [...out];
}

/** How many of recipe `r` the hopper's contents can make now (0 when not one), within its limit. */
export function hopperCanMake(r, hopper) {
  const have = Object.fromEntries((hopper || []).map((h) => [h.class, Number(h.n) || 0]));
  let n = r.limit;
  for (const [c, q] of Object.entries(r.in)) n = Math.min(n, q > 0 ? Math.floor((have[c] || 0) / q) : n);
  const fuel = have[FUEL] || 0;
  if (r.fuel > 0) n = Math.min(n, Math.floor(fuel / r.fuel));
  else if (fuel < 1) n = 0;
  return Math.max(0, n);
}

/**
 * The rule's split (the site's HallExtras::split, for the window's preview and tests): n whole things
 * by weight, largest remainder first, a tie to whoever is first in `order`.
 */
export function splitByWeight(n, weights, order = Object.keys(weights)) {
  const total = order.reduce((a, u) => a + (Number(weights[u]) || 0), 0);
  const out = {};
  if (!(n > 0) || !(total > 0)) return out;
  let given = 0;
  const rest = order.map((u, i) => {
    const exact = (n * (Number(weights[u]) || 0)) / total;
    out[u] = Math.floor(exact + 1e-9);
    given += out[u];
    return [exact - out[u], i, u];
  });
  rest.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; given < n && k < rest.length; k += 1, given += 1) out[rest[k][2]] += 1;
  return out;
}

/** An op id as the site wants it ("hbk-" or "hpl-" and 16 hex). */
export function extrasOp(prefix) {
  const b = new Uint8Array(8);
  globalThis.crypto?.getRandomValues?.(b);
  return `${prefix}-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
