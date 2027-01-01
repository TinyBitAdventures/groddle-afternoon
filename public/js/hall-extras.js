/**
 * Group halls stage 3 (lane hallident, Austin 2026-12-08; players' ideas, I346 among
 * them): a group's bank, the machine room's shared hopper, the crest and the member's ID card. Pure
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
 * - The crest and the ID card are ours (a player's idea). Their art is Grok Bot's job 14 (research/art-briefs/
 *   hall-identity-2026-12-08, CC0 1.0, tools/hall-art2/build.py): three shields, each a pale face and a
 *   darker rim the game tints in the group's two colours, twelve full-colour symbols, and the card's
 *   frame. The mascot (job 14 F) is not here: it shows only with ?hallmascot=1 (features/group-hall-social-feature.js).
 */

import { itemCount } from './item-names.js?v=02574403';
import { MACHINE_LABELS, MACHINE_SKILLS } from './machine-rooms.js?v=6c431fe7';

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
  onlyLeads: 'Only the administrator and officers can take currants out.',
  ledger: 'Ledger',
  ledgerEmpty: 'Nothing in or out yet.',
  line: (l) => (l.kind === 'deposit'
    ? `${l.who?.name || 'Someone'} put in ${Number(l.amount).toLocaleString('en-US')}`
    : l.kind === 'shop'
      ? `${l.who?.name || 'Someone'}'s shop box paid in ${Number(l.amount).toLocaleString('en-US')}${l.why ? ` (${l.why.replace(/^Shop sale: /, '')})` : ''}`
      : `${l.who?.name || 'Someone'} took out ${Number(l.amount).toLocaleString('en-US')}: ${l.why || ''}`),
  after: (n) => `Balance after: ${Number(n || 0).toLocaleString('en-US')}`,
  hopper: "The hall's hopper",
  hopperSub: 'Open to feed raw materials and Fuel Cells for the group machines; finished batches are shared or sent to the group cabinet.',
  hopperHint: 'How it works: pick raw materials or Fuel Cells from your pack below to put them into the hopper. Any member can then run the group machines from this shared pool, and finished items go to the group cabinet or are split by mail.',
  openHopper: 'Open',
  hopperEmpty: 'The hopper is empty. Put in raw materials the group machines use, or a Fuel Cell.',
  put: 'Put in',
  takeBack: 'Take back',
  run: 'Run',
  fuel: 'Fuel',
  fuelUnits: (n) => `${n} fuel (${Math.floor(n / FUEL_PER_CELL)} Fuel Cell${Math.floor(n / FUEL_PER_CELL) === 1 ? '' : 's'})`,
  shares: 'Who filled it',
  mine: (n) => `${n} yours`,
  runs: 'Batches',
  runLine: (r) => `${r.who?.name || 'Someone'} made ${Object.entries(r.made || {}).map(([c, n]) => itemCount(c, n)).join(', ')}${r.mode === 'cabinet' ? ', into the cabinet' : ''}`,
  modeSplit: 'Share among who filled it',
  modeCabinet: 'Into the group cabinet',
  modeLabel: 'Batches go',
  noHall: 'The hopper is in the hall\'s machine room. This group has no hall yet.',
  crest: 'Crest',
  crestEdit: 'Change the crest',
  crestNone: 'No crest yet.',
  shape: 'Shield',
  symbol: 'Symbol',
  field: 'Colour',
  charge: 'Rim colour',
  cloth: 'Banner cloth',
  save: 'Save',
  clear: 'Take down',
  card: 'ID card',
  cardMember: 'Member since',
  pays: 'Takings go',
  paysStocker: 'To me',
  paysBank: "To the group's bank",
  offline: "The hall can't be reached right now. Try again in a moment.",
  member: "Only the group's members can use this.",
});

/* ------------------------------------------------------------------ */
/* The crest                                                           */
/* ------------------------------------------------------------------ */

/**
 * The shields (job 14 D): a classic shield, a scalloped badge and a forked pennant, each a face and a rim
 * drawn white so the game tints them (the face in the crest's field colour, the rim in its second colour),
 * in a 64 x 72 box. The keys are the site's HallExtras::SHAPES; `kite` (a placeholder outline before the
 * art) reads as the shield. `cy`: where the symbol's middle goes, px down the box.
 */
const CREST_ART = 'assets/sprites/made/group-hall';
export const CREST_SHAPE_ART = Object.freeze({
  heater: Object.freeze({ face: `${CREST_ART}/crest_heater_face@3x.webp`, rim: `${CREST_ART}/crest_heater_rim@3x.webp`, cy: 33 }),
  round: Object.freeze({ face: `${CREST_ART}/crest_round_face@3x.webp`, rim: `${CREST_ART}/crest_round_rim@3x.webp`, cy: 36 }),
  banner: Object.freeze({ face: `${CREST_ART}/crest_banner_face@3x.webp`, rim: `${CREST_ART}/crest_banner_rim@3x.webp`, cy: 38 }),
});
export const CREST_BOX = Object.freeze({ w: 64, h: 72, symbol: 40 });
export const CREST_SHAPES = Object.freeze(Object.keys(CREST_SHAPE_ART));
export const CREST_SHAPE_LABELS = Object.freeze({ heater: 'Shield', round: 'Scallop', banner: 'Pennant' });

/** The twelve symbols (job 14 E), full colour, 40 x 40; the site's HallExtras::SYMBOLS. '' is none. */
export const CREST_SYMBOLS = Object.freeze(['leaf', 'pickaxe', 'book', 'teapot', 'star', 'mushroom', 'fish', 'hammer', 'note', 'butterfly', 'cog', 'heart']);
export const crestSymbolUrl = (s) => (CREST_SYMBOLS.includes(s) ? `${CREST_ART}/crest_symbol_${s}@3x.webp` : '');
const SYMBOL_LABELS = Object.freeze({ note: 'Music note' });
export const crestSymbolLabel = (s) => SYMBOL_LABELS[s] || (s ? s[0].toUpperCase() + s.slice(1) : 'None');

/**
 * Crests kept before the art (the placeholder outlines and the Giants' shrine symbols): the kite reads
 * as the shield, a Giant's symbol as none (the site's HallExtras::LEGACY does the same).
 */
const LEGACY_SHAPES = Object.freeze({ kite: 'heater' });
const LEGACY_SYMBOLS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);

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

/**
 * I406 (ours): the Hall Banner's cloth, white (every group's until they choose, kept as no `cloth` at all)
 * and then the crest's own twelve colours.
 */
export const CLOTH_COLOURS = Object.freeze([Object.freeze({ key: '', label: 'White', hex: '#ffffff' }), ...CREST_COLOURS]);

const isCloth = (key) => typeof key === 'string' && Object.hasOwn(HEX, key);

/** A crest the site would keep ({shape, symbol, field, charge, cloth?}; a cloth it does not know is white), or null. */
export function normalizeCrest(c) {
  if (!c || typeof c !== 'object') return null;
  const shape = LEGACY_SHAPES[c.shape] || String(c.shape || '');
  const symbol = LEGACY_SYMBOLS.includes(c.symbol) ? '' : String(c.symbol ?? '');
  const field = String(c.field || '');
  const charge = String(c.charge || '');
  if (!CREST_SHAPES.includes(shape) || !(symbol === '' || CREST_SYMBOLS.includes(symbol)) || !HEX[field] || !HEX[charge] || field === charge) return null;
  return { shape, symbol, field, charge, ...(isCloth(c.cloth) ? { cloth: c.cloth } : {}) };
}

/** What a save sends: the crest with its cloth always said (none said leaves it as it was, for a game from before it). */
export const crestToSend = (c) => ({ shape: c.shape, symbol: c.symbol, field: c.field, charge: c.charge, cloth: isCloth(c.cloth) ? c.cloth : '' });

/** Where the cloth hangs in each art, as parts of its size: [left, right, top, bottom], and true where nothing but cloth is. */
export const CLOTH_BOXES = Object.freeze({
  // The Hall Banner: between the pole's knobs and down to the cloth's points.
  banner: Object.freeze([Object.freeze([0.126, 0.86, 0.073, 0.737])]),
  // #2035: the shrine's arch, its two pennants with their loops (js/group-hall-shrine.js HALL_SHRINE_DAIS_ART).
  // Their loops go round the rod, clear of its knobs; under it is only cloth, dyed to the last speck of its outline.
  arch: Object.freeze([[0.096, 0.181, 0.305, 0.337], [0.08, 0.181, 0.337, 0.625, true], [0.817, 0.904, 0.305, 0.337], [0.817, 0.918, 0.337, 0.625, true]].map(Object.freeze)),
});

/**
 * PURE: dyes the cloth in an art's pixels (`data`: RGBA bytes, `width` across, changed in place), inside `boxes`.
 * The cloth is the only pale grey in most of them (the wood is far more coloured), so each pixel is dyed by how grey it is:
 * the folds and the outline stay, darker, and the pole, its knobs and the foot stay wood.
 */
export function dyeCloth(data, width, hex, boxes = CLOTH_BOXES.banner) {
  const dye = [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16));
  if (dye.some((v) => !Number.isFinite(v))) return data;
  const height = data.length / 4 / width;
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    const box = data[i + 3] && boxes.find(([l, r, t, b]) => x >= l * width && x <= r * width && y >= t * height && y <= b * height);
    if (!box) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const top = Math.max(r, g, b);
    const colour = (top - Math.min(r, g, b)) / Math.max(1, top);
    const cloth = box[4] ? 1 : Math.max(0, Math.min(1, (0.36 - colour) / 0.1));
    if (!cloth) continue;
    const light = Math.min(1.1, (0.299 * r + 0.587 * g + 0.114 * b) / 218);
    for (let k = 0; k < 3; k += 1) data[i + k] = Math.round(data[i + k] * (1 - cloth) + Math.min(255, dye[k] * light) * cloth);
  }
  return data;
}

/** A fresh crest to start the picker from (a group with none). */
export const DEFAULT_CREST = Object.freeze({ shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' });

let tintIds = 0;

/** Where the pieces go in the crest's 100 x 120 box (the 64 x 72 art scaled to 100 wide, standing in its middle). */
function crestLayout(shape) {
  const k = 100 / CREST_BOX.w;
  const top = (120 - CREST_BOX.h * k) / 2;
  const sym = CREST_BOX.symbol * k;
  const cy = top + (CREST_SHAPE_ART[shape]?.cy ?? CREST_BOX.h / 2) * k;
  return { k, top, h: CREST_BOX.h * k, sym: { x: 50 - sym / 2, y: cy - sym / 2, size: sym } };
}

/**
 * The crest as an inline SVG (the group page, the member list, chat rows): the shield's face tinted the
 * field colour and its rim the second colour (multiplied, so the art's shading stays), the symbol on top
 * in its own colours.
 */
export function crestSvg(crest, { size = 28, title = '' } = {}) {
  const c = normalizeCrest(crest);
  if (!c) return '';
  const id = `crest-tint-${(tintIds += 1)}`;
  const art = CREST_SHAPE_ART[c.shape];
  const L = crestLayout(c.shape);
  const sym = crestSymbolUrl(c.symbol);
  const clean = (t) => t.replace(/[<>&"]/g, '');
  const label = title ? `<title>${clean(title)}</title>` : '';
  const tint = (fid, hex) => `<filter id="${fid}" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"><feFlood flood-color="${hex}" result="c"/><feBlend in="SourceGraphic" in2="c" mode="multiply" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in"/></filter>`;
  const layer = (href, fid) => `<image href="${href}" x="0" y="${L.top}" width="100" height="${L.h}" preserveAspectRatio="none" filter="url(#${fid})"/>`;
  const symbol = sym ? `<image href="${sym}" x="${L.sym.x}" y="${L.sym.y}" width="${L.sym.size}" height="${L.sym.size}" preserveAspectRatio="xMidYMid meet"/>` : '';
  return `<svg class="hx-crest" data-crest="${c.shape}:${c.symbol}:${c.field}:${c.charge}" viewBox="0 0 100 120" width="${Math.round(size * 100 / 120)}" height="${size}" role="img" aria-label="${title ? clean(title) : 'Group crest'}">${label}<defs>${tint(`${id}-f`, crestHex(c.field))}${tint(`${id}-r`, crestHex(c.charge))}</defs>${layer(art.face, `${id}-f`)}${layer(art.rim, `${id}-r`)}${symbol}</svg>`;
}

/** The art a crest is drawn from: { face, rim, symbol } urls (symbol '' for none). */
export function crestUrls(crest) {
  const c = normalizeCrest(crest);
  if (!c) return null;
  return { face: CREST_SHAPE_ART[c.shape].face, rim: CREST_SHAPE_ART[c.shape].rim, symbol: crestSymbolUrl(c.symbol) };
}

/**
 * The crest on a canvas (the hall's sign in the world): `images` the loaded { face, rim, symbol } (Image or
 * canvas; symbol may be null). The face and rim are tinted as crestSvg does. Returns the canvas.
 */
export function drawCrest(canvas, crest, images = {}) {
  const c = normalizeCrest(crest);
  const ctx = canvas?.getContext?.('2d');
  if (!c || !ctx) return canvas;
  const k = canvas.height / 120;
  const L = crestLayout(c.shape);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const make = () => {
    const t = canvas.ownerDocument?.createElement?.('canvas') || new OffscreenCanvas(canvas.width, canvas.height);
    t.width = canvas.width;
    t.height = canvas.height;
    return t;
  };
  const x0 = (canvas.width - 100 * k) / 2;
  for (const [key, hex] of [['face', crestHex(c.field)], ['rim', crestHex(c.charge)]]) {
    const img = images[key];
    if (!img) continue;
    const t = make();
    const g = t.getContext('2d');
    g.drawImage(img, x0, L.top * k, 100 * k, L.h * k);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = hex;
    g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, x0, L.top * k, 100 * k, L.h * k);
    ctx.drawImage(t, 0, 0);
  }
  if (images.symbol) ctx.drawImage(images.symbol, x0 + L.sym.x * k, L.sym.y * k, L.sym.size * k, L.sym.size * k);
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
/** Tiny Speck's Barrel Cabinet standing in as a Group Hall machine room's shared fuel hopper (R51 #1493). */
export const HOPPER_ART = Object.freeze({ slot: 'hall-hopper', url: 'assets/sprites/icons/bag_cabinet_barrel@3x.webp', w: 90, h: 105 });
/** Where the hopper stands: between the Woodworker and the Metal Machine (room world x). */
export const HOPPER_WORLD_X = 330;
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
