/**
 * Door Drink and the Hyperspacetime Portal Door: pure rules (G123, config
 * portal_group). js/features/door-drink-feature.js binds them to the world.
 *
 * Source map (GameServerJS, Dec 2012):
 *  - items/potion_chris.js: a three-use potion (points_capacity 3) whose only
 *    verb is Pour ("Open a door to adventure"); canPour refuses POLs (homes),
 *    instances and Hell with "You can't pour this potion here."; onPour asks
 *    the portal group for a new portal at the avatar. potion_base: a 2.5 s
 *    locking pour, then use(1) and potions_used:potion_chris; an empty bottle
 *    is used up and the next one in the stack starts full.
 *  - config_prod.js portal_group 'RIFQS6N3PLH2TL4', groups/portal.js: one
 *    world-wide chain. create_portal nudges the door 100 px off a signpost
 *    (toward the street's middle); set_active_portal makes the new door the
 *    active one, points it at the previous active door, points every other
 *    door at the new one, and deletes doors older than the previous active one
 *    10 s after they were made.
 *  - items/portal.js: Enter (key E) opens the door (0.3 s) and teleports to
 *    its target; a door with no target yet says "This portal's destination
 *    has yet to be created."; the door closes 2 s after the last use.
 *    Frames from glitch-items/misc/portal/portal.swf: closed 1, opening 30,
 *    open 40, closing 70.
 *
 * Solo reading: the chain was shared by everyone, so a new door led to
 * wherever the last Glitch in Ur had poured one. With one player the chain is
 * your own: your first door waits for a destination, and each new door pairs
 * with the one before it, two ways.
 *
 * Online (#1053, Austin 2026-12-07: shared again, as Glitch): the chain is the
 * world's, kept by the realtime server (groddle-afternoon-server portals.go);
 * sharedDoor reads its doors, applyServerUse its word on the bottle, and
 * retireSoloDoors clears the doors a save kept from before.
 */

export const DOOR_DRINK = 'potion_chris';
export const PORTAL_CLASS = 'portal';
/** potion_chris.js points_capacity. */
export const DOOR_DRINK_USES = 3;
/** potion_base pour overlay duration and apiSetTimerX('onPourComplete', 2500). */
export const POUR_MS = 2500;
/** portal.js openDoor: doorOpened after 0.3 s; closeDoor 2 s after; doorClosed 0.3 s later. */
export const OPEN_MS = 300;
export const CLOSE_AFTER_MS = 2000;
/** groups/portal.js set_active_portal: older doors go 10 s after they were made. */
export const DELETE_AFTER_MS = 10_000;
/** groups/portal.js bump_drop_location. */
export const SIGNPOST_CLEARANCE = 100;

export const DOOR_DRINK_COPY = Object.freeze({
  // potion_chris.js classProps pour_tooltip
  pourTooltip: 'Open a door to adventure',
  // potion_chris.js canPour
  cantPour: "You can't pour this potion here.",
  // potion_base verbs.pour conditions
  dead: "This is no time to be messing about with potions. You're dead!",
  // portal.js verbs.enter
  enterTooltip: 'Enter the portal',
  noDestination: "This portal's destination has yet to be created.",
  // #845 (ours, Austin 2026-11-30): the line after Glitch's own, saying how a first door gets somewhere.
  linkDoors: 'Pour another Door Drink somewhere else to link the doors.',
  // I273 (ours, Austin 2026-12-07): the line after it for a door poured on a street still being built.
  unbuiltDoor: 'A door poured on a street still being built never links to another.',
  // potion_base onPourComplete -> buildVerbMessage(1, 'pour', 'poured')
  poured: 'You poured a Door Drink.',
});

export const PORTAL_LABEL = 'Hyperspacetime Portal Door';

export function createPortalGroup(seed = {}) {
  return normalizePortalGroup(seed);
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const tsidOk = (t) => typeof t === 'string' && /^[A-Z0-9]{5,24}$/.test(t);

function normalizeTarget(t) {
  if (!t || !tsidOk(t.tsid)) return null;
  return { tsid: t.tsid, x: Math.round(num(t.x)), y: Math.round(num(t.y)) };
}

/**
 * Saved state: { active, seq, portals: { id: { tsid, x, y, createdAt, deleteAt, target, locked } }, bottleUses, retired }.
 * locked (I273): the door stood on a street still being built and is outside the chain.
 * retired (#1053): how many of the save's own doors were cleared when doors became the world's online.
 */
export function normalizePortalGroup(seed = {}) {
  const s = seed && typeof seed === 'object' ? seed : {};
  const portals = {};
  for (const [id, p] of Object.entries(s.portals || {})) {
    if (!/^p\d{1,9}$/.test(id) || !p || !tsidOk(p.tsid)) continue;
    portals[id] = {
      tsid: p.tsid,
      x: Math.round(num(p.x)),
      y: Math.round(num(p.y)),
      createdAt: num(p.createdAt),
      deleteAt: p.deleteAt ? num(p.deleteAt) : 0,
      target: p.locked ? null : normalizeTarget(p.target),
      ...(p.locked ? { locked: true } : {}),
    };
  }
  const active = portals[s.active] ? s.active : null;
  const uses = Math.floor(num(s.bottleUses, DOOR_DRINK_USES));
  return {
    version: 1,
    active,
    seq: Math.max(0, Math.floor(num(s.seq))),
    portals,
    bottleUses: uses >= 1 && uses <= DOOR_DRINK_USES ? uses : DOOR_DRINK_USES,
    ...(num(s.retired) > 0 ? { retired: Math.floor(num(s.retired)) } : {}),
  };
}

/**
 * #1053: a door the realtime server sent (portals.go: {id, x, y, target: {street, x, y}}) as this
 * module's portal ({ id 's<n>', x, y, target: { tsid, x, y } | null }), or null.
 */
export function sharedDoor(d) {
  if (!d || typeof d !== 'object') return null;
  const n = Number(d.id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const t = d.target && typeof d.target === 'object' ? normalizeTarget({ tsid: d.target.street, x: d.target.x, y: d.target.y }) : null;
  const door = { id: `s${n}`, x: Math.round(num(d.x)), y: Math.round(num(d.y)), target: d.locked === true ? null : t };
  if (d.locked === true) door.locked = true;
  return door;
}

/**
 * #1053: online, the doors a save kept from before doors were shared lead nowhere anyone else can
 * see; they are cleared once (the bottle's pours and seq stay). Returns how many went; `retired`
 * keeps the count.
 */
export function retireSoloDoors(group) {
  const n = Object.keys(group?.portals || {}).length;
  if (!n && !group?.active) return 0;
  group.portals = {};
  group.active = null;
  if (n) group.retired = (Number(group.retired) || 0) + n;
  return n;
}

/**
 * #1053: the bottle after the server agreed to a pour. `use` is the site's ledger's word
 * (objects_uses.go useView: { op, c, left, spent }): the pours left in the open bottle, or spent (it
 * left the ledger, and the next is full). Without it (a server with no ledger) one pour comes off
 * `before`, the bottle's pours when the pour began. Mutates inv and group.bottleUses; returns
 * { consumed }.
 */
export function applyServerUse(group, inv, use, before = DOOR_DRINK_USES) {
  let consumed = false;
  if (use && typeof use === 'object') {
    if (use.spent) {
      consumed = true;
      group.bottleUses = DOOR_DRINK_USES;
    } else {
      const left = Math.floor(Number(use.left));
      group.bottleUses = Number.isFinite(left) && left >= 1 && left <= DOOR_DRINK_USES ? left : DOOR_DRINK_USES;
    }
  } else {
    const left = Math.floor(Number(before) || DOOR_DRINK_USES) - 1;
    consumed = left <= 0;
    group.bottleUses = consumed ? DOOR_DRINK_USES : left;
  }
  if (consumed && (Number(inv?.[DOOR_DRINK]) || 0) >= 1) inv[DOOR_DRINK] -= 1;
  return { consumed };
}

/**
 * potion_chris.js canPour (+ potion_base's dead check).
 * ctx: { inHome, inInstance, inHell, dead }
 */
export function canPour(ctx = {}) {
  if (ctx.dead) return { ok: false, msg: DOOR_DRINK_COPY.dead };
  if (ctx.inHome || ctx.inInstance || ctx.inHell) return { ok: false, msg: DOOR_DRINK_COPY.cantPour };
  return { ok: true };
}

/**
 * groups/portal.js bump_drop_location in source street coordinates (x = 0 is
 * the street's middle): a door within 100 px of a signpost moves to 100 px
 * beside it, on the side toward the middle.
 */
export function bumpDropLocation(x, y, signposts = []) {
  let bx = x;
  for (const sp of signposts) {
    if (Math.abs(bx - sp.x) < SIGNPOST_CLEARANCE && Math.abs(y - sp.y) < SIGNPOST_CLEARANCE) {
      bx = bx > 0 ? sp.x - SIGNPOST_CLEARANCE : sp.x + SIGNPOST_CLEARANCE;
    }
  }
  return { x: bx, y };
}

/**
 * create_portal + set_active_portal. Mutates the group; returns the new
 * portal's id. The new door targets the previous active door; every other
 * door now targets the new one; doors other than those two are deleted
 * 10 s after they were made.
 *
 * I273 (#845): `opts.locked(tsid)` says a street is still being built (Glitch's
 * jobs_is_street_locked, locations/inc_jobs.js 723-735). A door poured on one
 * stands but never joins the chain (items/portal.js initPortal 101-107): no
 * destination, not the active door, no other door leads to it, and nothing
 * retargets or deletes it. So the next pour links to the last door on a built
 * street. An older active door on such a street (a save from before) is no
 * destination either; it goes with the other old doors.
 */
export function addPortal(group, { tsid, x, y }, now = Date.now(), opts = {}) {
  const isLocked = typeof opts.locked === 'function' ? opts.locked : () => false;
  group.seq += 1;
  const id = `p${group.seq}`;
  if (isLocked(tsid)) {
    group.portals[id] = { tsid, x: Math.round(x), y: Math.round(y), createdAt: now, deleteAt: 0, target: null, locked: true };
    return id;
  }
  const activeDoor = group.active && group.portals[group.active] ? group.active : null;
  const oldActive = activeDoor && !isLocked(group.portals[activeDoor].tsid) ? activeDoor : null;
  const old = oldActive ? group.portals[oldActive] : null;
  group.portals[id] = {
    tsid,
    x: Math.round(x),
    y: Math.round(y),
    createdAt: now,
    deleteAt: 0,
    target: old ? { tsid: old.tsid, x: old.x, y: old.y } : null,
  };
  group.active = id;
  for (const [pid, p] of Object.entries(group.portals)) {
    if (pid === id || p.locked) continue;
    p.target = { tsid, x: Math.round(x), y: Math.round(y) };
    if (pid !== oldActive && !p.deleteAt) p.deleteAt = p.createdAt + DELETE_AFTER_MS;
  }
  return id;
}

/** delete_portal for every door whose time came. Returns the ids removed. */
export function prunePortals(group, now = Date.now()) {
  const gone = [];
  for (const [id, p] of Object.entries(group.portals)) {
    if (p.deleteAt && now >= p.deleteAt) {
      delete group.portals[id];
      gone.push(id);
    }
  }
  if (group.active && !group.portals[group.active]) group.active = null;
  return gone;
}

export function portalsOn(group, tsid) {
  return Object.entries(group.portals).filter(([, p]) => p.tsid === tsid).map(([id, p]) => ({ id, ...p }));
}

/** portal.js verbs.enter conditions; a first door's refusal carries the line after it (`hint`, #845). */
export function canEnter(portal) {
  if (!portal?.target) return { ok: false, msg: DOOR_DRINK_COPY.noDestination, hint: portal?.locked ? DOOR_DRINK_COPY.unbuiltDoor : DOOR_DRINK_COPY.linkDoors };
  return { ok: true, target: portal.target };
}

/**
 * #845: the pack's uses bar for a Door Drink (potion_chris.js points_capacity 3, display_wear 1:
 * Glitch drew the bottle's uses left under it, as for Rook Balm). The count is the one this module
 * keeps (group.bottleUses), shaped as tools.js getToolCondition shapes a potion's, so the pack draws
 * it the same way and nothing keeps a second count. A Door Drink stacks one to a slot (stackmax 1):
 * `unit` is the slot's place among them in pack order; the first is the bottle being poured (it
 * holds group.bottleUses), the others are full until it is used up. Null with no bottle.
 */
export function doorDrinkMeter(group, have = 1, unit = 0) {
  if (!((Number(have) || 0) >= 1)) return null;
  const pouring = !(Number(unit) > 0);
  const remaining = pouring
    ? Math.max(1, Math.min(DOOR_DRINK_USES, Math.floor(Number(group?.bottleUses) || DOOR_DRINK_USES)))
    : DOOR_DRINK_USES;
  return {
    classTsid: DOOR_DRINK,
    label: 'Door Drink',
    tracked: true,
    charges: true,
    meter: 'Uses',
    copy: 0,
    remaining,
    capacity: DOOR_DRINK_USES,
    percent: remaining / DOOR_DRINK_USES,
    broken: false,
    needsRepair: false,
    repairable: false,
  };
}

/**
 * potion_base onPourComplete: use(1); an empty bottle is used up and the
 * next in the stack starts full. Mutates inv and group.bottleUses.
 * Returns { ok, consumed, usesLeft }.
 */
export function useDoorDrink(group, inv) {
  if (!((Number(inv?.[DOOR_DRINK]) || 0) >= 1)) return { ok: false, consumed: false, usesLeft: 0 };
  group.bottleUses -= 1;
  let consumed = false;
  if (group.bottleUses <= 0) {
    inv[DOOR_DRINK] -= 1;
    consumed = true;
    group.bottleUses = DOOR_DRINK_USES;
  }
  return { ok: true, consumed, usesLeft: (Number(inv[DOOR_DRINK]) || 0) > 0 ? group.bottleUses : 0 };
}

/** Frames of the packed sheet (assets/sprites/door-drink/portal_sheet.webp, 8 columns of 274 x 333 at 2x). */
export const PORTAL_SHEET = Object.freeze({
  url: 'assets/sprites/door-drink/portal_sheet.webp',
  cols: 8,
  cellW: 274,
  cellH: 333,
  scale: 0.5,
  // SWF frames 1, 30-39, 40-68 (every other), 70-80.
  closed: [0],
  opening: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  open: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
  closing: [26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36],
});
