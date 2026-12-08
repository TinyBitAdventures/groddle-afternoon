/**
 * A group hall's social side (lane hallsocial1203, Austin 2026-12-02): pure rules and words, no DOM
 * and no Pixi. features/group-hall-social-feature.js draws and runs it; the site keeps everything
 * (groddle-afternoon-site src/HallSocial.php and the roles in src/Groups.php) and the realtime server
 * checks who stands where (groddle-afternoon-server group_hall_social.go).
 *
 * What Glitch left (GameServerJS, CC0):
 * - groups/group.js doCreate 24-88: a group's levels were 1 "Administrator" and 2 "Member" (its
 *   creator an Administrator, group.js:76-80), and admin_add_role 586-679 let administrators add
 *   roles of their own between them. The roles here are those two, and an Officer between (ours,
 *   as an administrator could have made one).
 * - Tiny Speck's blog (2011-06-01) planned halls as private locations a group builds; quest.js:188
 *   and inc_pols.js pols_canEnter 286-349 kept a hall to its members. inc_transit.js:561 has a TODO
 *   for a group hall ferry that was never written: "Go to my hall" is ours in its place, with
 *   Teleport home's rules (free, no cooldown, held where going home is held: game.js homeTripBlock).
 * - The storage is Glitch's own: a cabinet (bag_furniture_cabinet.js, 4 x 8 slots) and Storage
 *   Display Boxes (bag_furniture_sdb.js sellItem 1139-1278 and collect_currants 804-853), the words
 *   theirs where the source has them (js/home-storage.js STORAGE_TEXT).
 *
 * Ours (inventions group-hall-social): the hall's room (HALLCLUB_<job>), decorated with the homes'
 * own furniture, swatches and rules by the members the founder and officers choose; the shared group
 * cabinet in it; the members' shop, four display boxes in front of the hall's lot that anyone can buy
 * from; Go to my hall (the Home window's places and /hall); the open house (an hour, announced in
 * Global at most every three hours).
 */

import { HALL_STREET_JOBS, hallStreetJob } from './group-hall-street.js?v=8ba42723';
import { OPEN_HALL_STREETS } from './group-hall-lot.js?v=22569549';

/** The hall's room: its realtime street id and its job. */
export const HALL_ROOM_PREFIX = 'HALLCLUB_';
export const hallRoomTsid = (job) => `${HALL_ROOM_PREFIX}${String(job || '')}`;
export function hallRoomJob(tsid) {
  const t = String(tsid || '');
  if (!t.startsWith(HALL_ROOM_PREFIX)) return '';
  const job = t.slice(HALL_ROOM_PREFIX.length);
  return HALL_STREET_JOBS[job] ? job : '';
}

/** A hall job with its own street now (group-hall-lot.js OPEN_HALL_STREETS; the site's HallSocial::STREETS). */
export const hallSocialJob = (job) => (OPEN_HALL_STREETS.includes(String(job || '')) && HALL_STREET_JOBS[String(job)] ? String(job) : '');

/** The hall job whose street or room this is ('' for anywhere else). */
export const hallHere = (tsid) => hallSocialJob(hallStreetJob(tsid) || hallRoomJob(tsid));

/** The hall job whose lot street this is ('' for any other street). */
export function lotStreetJob(tsid) {
  const t = String(tsid || '').slice(1);
  if (!t) return '';
  for (const [job, row] of Object.entries(HALL_STREET_JOBS)) if (row.lot.slice(1) === t && hallSocialJob(job)) return job;
  return '';
}

/**
 * The door to the hall's room on the hall's street (ours: a wooden door in the street's own tree,
 * Tiny Speck's door_asset_woodtreedoor_01a_et1): world x, the walk line under it found at load.
 * Archimedes Acres's hall: the big deciduous tree on the lower path (Fanfoot Flare's tree_deciduous1);
 * Doon Way's: the wide tree base on the lower path (Verdant Green's tree_stack_base_4). A hall laid
 * from a template has none (hallRoomOut).
 */
export const HALL_ROOM_DOORS = Object.freeze({
  692: Object.freeze({ x: 1971, nearY: -55 }),
  697: Object.freeze({ x: 1196, nearY: -47 }),
});

/**
 * Where the way out of hall `job`'s room lands on its street (screen px): in front of its tree's
 * door, or beside its signpost for a hall laid from a template, which has no tree door (lane
 * hallstreets; lane hallon enters the room through the machine room's arch door instead).
 */
export function hallRoomOut(job) {
  const hall = HALL_STREET_JOBS[String(job || '')];
  const at = HALL_ROOM_DOORS[String(job || '')];
  if (at) return { x: at.x + 3000 + 40, y: at.nearY + 1000 };
  return hall?.inside ? { x: hall.inside.x, y: hall.inside.y } : null;
}
export const HALL_ROOM_DOOR_ART = Object.freeze({ sprite: 'door_asset_woodtreedoor_01a_et1', w: 69, h: 167 });

/**
 * The room's decor before anyone decorates it: a house room of ten wall segments with the homes'
 * starting swatches (home-decor.js normalizeHomeDecorState fills them), no free furniture.
 */
export const HALL_ROOM_SEED = Object.freeze({ layout: 'house', wallSegments: 10, starterKit: true });

/** The hall's room as the site keeps it, or the seed (storage is never the hall's: pieces go to a pack). */
export function hallRoomDecor(raw) {
  const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
  delete d.storage;
  delete d.styles;
  return { ...HALL_ROOM_SEED, ...d, layout: 'house', starterKit: true };
}

/** What the room's decor sends the site: the room without its storage (a picked-up piece goes to your pack). */
export function decorForSite(state) {
  const out = JSON.parse(JSON.stringify(state || {}));
  delete out.storage;
  delete out.styles;
  return out;
}

/** The room: where the cabinet stands and where you come in (room x; its exit door is the Tower's). */
export const HALL_ROOM = Object.freeze({ exitX: 120, arriveX: 210, cabinetX: 360 });

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

/** group.js:46-50 (Administrator, Member); Officer is ours. */
export const ROLE_TEXT = Object.freeze({ admin: 'Administrator', officer: 'Officer', member: 'Member' });
export const roleOf = (r) => (r === 'admin' || r === 'officer' ? r : 'member');

/** Who may decorate: administrators and officers always, a member when they let them. */
export const mayDecorate = (role, flag = false) => roleOf(role) !== 'member' || flag === true;
/** Who opens the hall to everyone, and chooses who decorates. */
export const mayLead = (role) => roleOf(role) !== 'member';
/** Who names officers: the administrators. */
export const mayNameOfficers = (role) => roleOf(role) === 'admin';

/**
 * The controls one member's chip offers `me` ({ role }) for `them` ({ id, role, decorate }): an
 * administrator makes a member an officer or an officer a member; administrators and officers let a
 * member decorate or stop them. Nothing for yourself or for an administrator.
 */
export function roleControls(me, them, myId) {
  const out = [];
  if (!me || !them || Number(them.id) === Number(myId)) return out;
  const theirs = roleOf(them.role);
  if (theirs === 'admin') return out;
  if (mayNameOfficers(me.role)) {
    out.push(theirs === 'officer' ? { id: 'demote', label: HALL_TEXT.makeMember, body: { role: 'member' } } : { id: 'promote', label: HALL_TEXT.makeOfficer, body: { role: 'officer' } });
  }
  if (mayLead(me.role) && theirs === 'member') {
    out.push(them.decorate ? { id: 'undecorate', label: HALL_TEXT.stopDecorate, body: { decorate: false } } : { id: 'decorate', label: HALL_TEXT.letDecorate, body: { decorate: true } });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The open house                                                      */
/* ------------------------------------------------------------------ */

export const OPEN_HOUSE_MS = 60 * 60 * 1000;
export const ANNOUNCE_EVERY_MS = 3 * 60 * 60 * 1000;

/** Minutes left of an open house (0 when it is shut), from its end in ms. */
export const openMinutesLeft = (until, now = Date.now()) => (Number(until) > now ? Math.max(1, Math.ceil((Number(until) - now) / 60000)) : 0);

/** May `me` (role, member) go into a hall now: a member, or anyone while it is open. */
export const mayEnterHall = ({ member = false, openUntil = 0, now = Date.now() } = {}) => member === true || Number(openUntil) > now;

/* ------------------------------------------------------------------ */
/* Go to my hall                                                       */
/* ------------------------------------------------------------------ */

/**
 * The halls you can go to: your groups' (from the site's groups list: { id, name, hall: { job } })
 * with a street, then the halls open to everyone now ({ job, group, name, until }) that are not yours.
 * Each: { job, group, name, mine, open }.
 */
export function hallChoices(groups = [], open = [], now = Date.now()) {
  const out = [];
  const seen = new Set();
  for (const g of Array.isArray(groups) ? groups : []) {
    const job = hallSocialJob(g?.hall?.job);
    if (!job || seen.has(job)) continue;
    seen.add(job);
    out.push({ job, group: Number(g.id) || 0, name: String(g.name || ''), mine: true, open: false });
  }
  for (const o of Array.isArray(open) ? open : []) {
    const job = hallSocialJob(o?.job);
    if (!job || seen.has(job) || !(Number(o.until) > now)) continue;
    seen.add(job);
    out.push({ job, group: Number(o.group) || 0, name: String(o.name || ''), mine: false, open: true });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The members' shop                                                   */
/* ------------------------------------------------------------------ */

/** Four Storage Display Boxes in front of the hall's lot (uids 1 to 4, as the site keeps them). */
export const SHOP_BOXES = 4;
export const SHOP_BOX_CLASS = 'bag_furniture_sdb';

/**
 * Where the shop's boxes stand: along the lot's rope from its sign (the lot spot is in front of the
 * sign, `side` the way the rope runs), 80 px apart, the first 130 px into the plot.
 */
export function shopBoxXs(spot, side = 1) {
  const s = side < 0 ? -1 : 1;
  const signX = Number(spot?.x) + s * 60;
  return Array.from({ length: SHOP_BOXES }, (_, i) => Math.round(signX + s * (130 + i * 80)));
}

/** A box as the site sends it, checked. */
export function normalizeBox(b) {
  const uid = Math.floor(Number(b?.uid) || 0);
  const cls = /^[a-z0-9_]{1,64}$/.test(String(b?.class || '')) ? String(b.class) : '';
  const stock = cls ? Math.max(0, Math.floor(Number(b?.stock) || 0)) : 0;
  const price = Math.max(0, Math.floor(Number(b?.price) || 0));
  return { uid, cls, stock, price, selling: Boolean(cls && stock > 0 && price > 0), income: Math.max(0, Math.floor(Number(b?.income) || 0)) };
}

/** The verbs a shop box offers: Buy to anyone while it sells; the decorators stock, price, take and collect. */
export function shopBoxVerbs(box, { decorate = false, online = true } = {}) {
  const b = normalizeBox(box);
  const verbs = [];
  if (b.selling) verbs.push({ id: 'hall_buy', label: HALL_TEXT.buy, enabled: online, reason: online ? '' : HALL_TEXT.offline, tooltip: HALL_TEXT.buyTip(b.price) });
  if (decorate) {
    verbs.push({ id: 'hall_stock', label: HALL_TEXT.stock, enabled: online, reason: online ? '' : HALL_TEXT.offline, tooltip: b.cls ? HALL_TEXT.stockMoreTip : HALL_TEXT.stockTip });
    if (b.cls) verbs.push({ id: 'hall_price', label: b.price ? HALL_TEXT.repriceVerb : HALL_TEXT.priceVerb, enabled: online, reason: online ? '' : HALL_TEXT.offline, tooltip: '' });
    if (b.cls && b.stock) verbs.push({ id: 'hall_take', label: HALL_TEXT.takeOut, enabled: online, reason: online ? '' : HALL_TEXT.offline, tooltip: '' });
    if (b.income) verbs.push({ id: 'hall_collect', label: HALL_TEXT.collect, enabled: online, reason: online ? '' : HALL_TEXT.offline, tooltip: HALL_TEXT.collectTip(b.income) });
  }
  return verbs;
}

/** A price typed in the pricer: 0 to 9999999 whole currants (bag_furniture_sdb.js input_max_chars 7), else null. */
export function parseHallPrice(text) {
  const s = String(text ?? '').trim();
  if (!/^\d{1,7}$/.test(s)) return null;
  return Number(s);
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export const HALL_TEXT = Object.freeze({
  // The room (ours).
  roomName: (group) => `${String(group || '').trim() || 'A Group'}'s Hall Room`,
  roomDoor: 'Hall Room',
  roomDoorTip: 'Into the hall\'s room',
  enter: 'enter',
  leave: 'Leave',
  leaveTip: 'Back out to the hall',
  cabinet: 'Group Cabinet',
  cabinetSub: (group) => `${String(group || '').trim() || 'The group'}'s, for every member`,
  openCabinet: 'open',
  cabinetVisitor: 'The group cabinet is for the group\'s members.',
  // Decorating (ours).
  decorate: 'Decorate',
  decorateTitle: 'Decorate the hall',
  decorateNot: 'The group\'s administrator and officers choose who decorates the hall.',
  decoratePlace: 'Place here',
  decoratePack: 'Furniture in your pack',
  decorateNone: 'No furniture in your pack. Take some out of your house\'s Furniture tab first.',
  decorateRoom: 'In the room',
  decorateEmpty: 'Nothing is placed yet.',
  decorateWalls: 'Walls, floor and ceiling',
  moveHere: 'Move here',
  flip: 'Flip',
  pickUp: 'Pick up',
  apply: 'Use',
  placed: (label) => `You placed the ${label} in the hall.`,
  pickedUp: (label) => `The ${label} is in your pack.`,
  busy: 'Hold on, the last change is still going through.',
  stale: 'Someone else changed the hall. Have another look.',
  // Roles (group.js:46-50; Officer ours).
  makeOfficer: 'Make officer',
  makeMember: 'Make member',
  letDecorate: 'Let decorate',
  stopDecorate: 'Stop decorating',
  decorates: 'Decorates',
  // The open house (ours).
  openHouse: 'Open house',
  openHouseTip: 'Open the hall to everyone for an hour',
  closeHouse: 'Close the hall',
  openNow: (min) => `Open house: ${min} ${min === 1 ? 'minute' : 'minutes'} left`,
  announce: (group) => `The ${String(group || '').trim() || 'group'} hall is open: come visit!`,
  opened: 'The hall is open to everyone for an hour. Global chat has been told.',
  openedQuiet: 'The hall is open to everyone for an hour. Global chat was told less than three hours ago, so not this time.',
  closed: 'The hall is for members again.',
  over: 'The open house is over.',
  goThere: 'Go there',
  notNow: 'Not now',
  // Go to my hall (ours; inc_transit.js:561's ferry was never written).
  goHall: 'Go to my hall',
  goHallTip: (name) => `Teleport to ${String(name || '').trim() || 'your group'}'s hall`,
  hallPlace: (name) => `${String(name || '').trim() || 'Your group'}'s Group Hall`,
  hallPlaceSub: 'Your group hall',
  pickHall: 'Which hall?',
  openSuffix: ' (open house)',
  noHall: 'None of your groups has a hall yet. Groups build one at a Group Location Marker.',
  solo: 'Group Halls are in the online game.',
  offline: 'The hall can\'t be reached right now. Try again in a moment.',
  // The shop (StoreBuyUI.as and bag_furniture_sdb.js words where they exist).
  shopBox: 'Hall Shop',
  shopBoxSub: (group) => `${String(group || '').trim() || 'A group'}'s shop`,
  shopEmpty: 'Nothing for sale here yet.',
  buy: 'Buy',
  buyTip: (price) => `${Number(price).toLocaleString()} currants each`,
  stock: 'Stock',
  stockTip: 'Put something from your pack in this box',
  stockMoreTip: 'Put more in this box',
  priceVerb: 'Set selling price',
  repriceVerb: 'Edit selling price',
  takeOut: 'Remove',
  collect: 'Collect currants',
  collectTip: (n) => `${Number(n).toLocaleString()} currants from sales`,
  pricePer: (label) => `Price per ${label}`,
  priceHelp: 'Anyone at the hall\'s front can buy from this box. 0 stops selling.',
  bought: (n, label, total) => `You bought ${n} ${label} for ${Number(total).toLocaleString()} currants.`,
  collected: (n) => `You collected ${Number(n).toLocaleString()} currants from the hall's shop.`,
});
