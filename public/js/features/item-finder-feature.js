/**
 * I345: the Finder in the game (the rules are js/item-finder.js, the window js/ui/finder-window.js).
 *
 * Shift+F, backquote and the pack's magnifier open it in Modern. Classic keeps Glitch's Inventory Search in
 * the pack row, and so does Decoration Mode, whose Pack tab filters the pack in its dock.
 *
 * What you keep comes from the save already on the page (the pack's layout; homes-feature homeFinderRooms):
 * no request, and nothing to a server. Picking a place:
 * - on you: its bag opens and the stack's menu comes up, as the pack search's pick does (game.js).
 * - in the room you stand in: the piece glows and opens, the stack lit (home-storage-feature).
 * - anywhere else at home: a card with the trip there (the same trips, checks and refusals as /house, /tower
 *   and the Home window's places) and, with Eyeballery, Look inside: a window to read, nothing comes out of it.
 *   Arriving within a couple of minutes, the piece you were after glows and opens.
 *
 * #1529: the furniture standing in your rooms and the things set down on their shelves, tables and floors come
 * too (`home`), for the window's folded "In your home" group: read from the save's rooms and its own stacks
 * (js/ground-stacks.js ownGroundRows), never the shared stacks online, which the server keeps. Picking one
 * (Austin 2026-12-18, call 17: "the same trip card as storage results") is a storage result's pick: the card
 * with the trip to its room, and arriving, or already standing there, the thing glows and a line says which way
 * it is (home-storage-feature finderShow's words for a display box). Nothing moves or opens.
 *
 * QA: &homedemo=interior&homefloordemo=built&finderdemo=1 (a stocked house; =look with Eyeballery; homes-feature).
 * QA (solo, or a local host): window.groddleItemFinder: state(), open(), type(text), data(),
 * redrawRoom(), enter(tsid), learn() (Eyeballery).
 */

import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { createFinderWindow } from '../ui/finder-window.js?v=8ef1e690';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';
import { BAG_DEFS, isBagClass, ownBagLabel } from '../pack-slots.js?v=faee49b7';
import { ITEM_CATALOG, itemIcon } from '../inventory.js?v=f2b875a0';
import { itemName } from '../item-names.js?v=02574403';
import { bagLookView } from '../bag-look.js?v=933fec04';
import { pieceArt } from '../home-decor.js?v=204f5fe2';
import { homeRoomKey as homeRoomStoreKey } from '../home-rooms.js?v=6bb87bd6';
import { pieceLabel } from '../furniture-upgrades.js?v=534a2de3';
import { openListDialog } from '../ui/storage-windows.js?v=b9714882';
import { FINDER_LOOK_SKILL, FINDER_TEXT as T, finderCanLook, finderGoLabel, finderHitName, finderSlotNow, finderWhere } from '../item-finder.js?v=87471188';

export const ITEM_FINDER_ID = 'item-finder';
/** How long after setting off the piece you were after still opens as you reach it. */
const ARRIVE_MS = 120000;
/** Let the room settle (its loading card goes) before the piece opens. */
const SETTLE_MS = 700;

let dialog = null;
/** The piece you set off for: { zone, floor, uid, cls, slot, thing (#1529: a home thing, pointed at on arrival), until, hereAt }, or null. */
let bound = null;

const isClassic = () => globalThis.document?.documentElement?.dataset?.ui === 'classic';
const docked = () => Boolean(globalThis.document?.getElementById?.('pack-bar')?.dataset?.hbDock);

/** Everything you keep, as js/item-finder.js places and stacks. */
export function finderData(engine) {
  const places = [];
  const stacks = [];
  const pack = engine.packFinderEntries?.() || { stacks: [], bags: [], rock: [] };
  places.push({ key: 'pack', zone: 'you', floor: 0, order: 0, label: T.yourPack, kind: 'pack', icon: '', here: true });
  pack.bags.forEach((b, i) => places.push({ key: `bag:${b.bag.key}`, zone: 'you', floor: 0, order: i + 1, label: b.bag.label, kind: 'bag', icon: b.icon, used: b.bag.used, capacity: b.bag.capacity, here: true, ref: b }));
  for (const s of pack.stacks) stacks.push({ cls: s.classTsid, label: s.label, count: s.count, icon: s.icon, place: s.container === 'pack' ? 'pack' : `bag:${s.container}`, slot: s.index });
  if (pack.rock.length) {
    places.push({ key: 'rock', zone: 'you', floor: 0, order: 99, label: T.rock, kind: 'rock', icon: pack.rockIcon || '', here: true });
    for (const s of pack.rock) stacks.push({ cls: s.classTsid, label: s.label, count: s.count, icon: s.icon, place: 'rock', slot: -1 });
  }
  const home = engine.query?.('homeFinderRooms', engine);
  if (!home) return { places, stacks, home: [] };
  const things = [];
  for (const room of home.rooms) {
    const pieces = engine.query?.('storageFinderPieces', room.decor.placed, engine) || [];
    const groundBags = roomGroundBags(engine, room);
    things.push(...homeThings(engine, room, new Set(pieces.map((p) => p.uid)), new Set(groundBags.map((b) => b.stackId))));
    pieces.forEach((p, i) => {
      const key = `${room.zone}:${room.floor}:${p.uid}`;
      places.push({ key, zone: room.zone, floor: room.floor, floorLabel: room.label, here: room.here, order: i, label: p.label, alias: p.alias, kind: p.kind, icon: p.icon, used: p.used, capacity: p.capacity, holds: p.holds, uid: p.uid, x: p.x });
      for (const s of p.stacks) stacks.push({ ...s, place: key });
    });
    // #1757: own bags dropped on a home floor/shelf act as storage places with their Sort/custom label and contents.
    groundBags.forEach((b, j) => {
      const key = `${room.zone}:${room.floor}:bag:${b.stackId}`;
      places.push({ key, zone: room.zone, floor: room.floor, floorLabel: room.label, here: room.here, order: pieces.length + j, label: b.label, alias: b.alias, kind: 'ground_bag', icon: b.icon, used: b.used, capacity: b.capacity, stackId: b.stackId, cls: b.cls, x: b.x });
      for (const s of b.stacks) stacks.push({ ...s, place: key });
    });
  }
  const stored = engine.query?.('storageFinderFurniture', home.storage, engine) || [];
  if (stored.length) {
    places.push({ key: 'store', zone: 'house', floor: 0, order: 999, label: T.furnitureStore, kind: 'store', icon: '', here: false });
    const stylesMap = home.styles && typeof home.styles === 'object' ? home.styles : null;
    for (const s of stored) {
      const styled = Array.isArray(stylesMap?.[s.cls]) ? stylesMap[s.cls].filter((r) => r?.upgradeId) : [];
      if (!styled.length) {
        stacks.push({ ...s, place: 'store', slot: -1 });
        continue;
      }
      const byStyle = new Map();
      for (const r of styled) {
        const up = String(r.upgradeId);
        byStyle.set(up, (byStyle.get(up) || 0) + 1);
      }
      for (const [up, count] of byStyle) {
        const label = pieceLabel({ classTsid: s.cls, upgradeId: up }, s.label);
        const icon = pieceArt(s.cls, up)?.path || s.icon;
        stacks.push({ ...s, label, ...(label !== s.label ? { alias: s.label } : {}), icon, count, upgradeId: up, place: 'store', slot: -1 });
      }
      const plain = Math.max(0, Number(s.count) - styled.length);
      if (plain > 0) stacks.push({ ...s, count: plain, place: 'store', slot: -1 });
    }
  }
  // I893: your own name for your house, on every place and thing in it.
  const homeName = engine.query?.('homeNameOf', { kind: 'house' }, engine);
  if (homeName) for (const p of [...places, ...things]) if (p.zone === 'house') p.homeName = homeName;
  return { places, stacks, home: named(engine, things) };
}

/** #1529: the save's own stacks of a room are kept under its place key (homes-feature dropTsid, towerDropTsid). */
export function homeRoomKey(room) {
  const floor = Math.max(0, Math.floor(Number(room?.floor) || 0));
  if (room?.zone === 'house') return floor ? `RH_HOME_FLOOR_${floor}` : 'RH_HOME_INT';
  if (room?.zone === 'tower') return `RH_HOME_TOWER_${floor}`;
  // R99: `floor` is which apartment or treehouse it is.
  if (room?.zone === 'apartment') return floor ? `RH_HOME_APT_${floor}` : 'RH_HOME_APT';
  if (room?.zone === 'treehouse') return floor ? `RH_HOME_TREE_${floor}` : 'RH_HOME_TREE';
  // And which model home, from 1.
  if (room?.zone === 'model') return homeRoomStoreKey('model', floor);
  if (room?.zone === 'lot') return homeRoomStoreKey('lot', floor);
  return '';
}

/** #1757: own bags set down on a home floor/shelf, shaped like storage pieces so Finder lists them and searches their labels and contents. */
function roomGroundBags(engine, room) {
  const key = homeRoomKey(room);
  const out = [];
  for (const row of key ? ownGroundRows(engine, key) : []) {
    const count = Math.floor(Number(row?.count) || 0);
    if (!row?.classTsid || count <= 0 || !isBagClass(row.classTsid)) continue;
    const cls = String(row.classTsid);
    const classLabel = itemName(cls);
    const label = ownBagLabel(cls, row, classLabel);
    const icon = ITEM_CATALOG[cls]?.icon || itemIcon(cls) || '';
    const contents = Array.isArray(row.contents) ? row.contents : [];
    const bagStacks = [];
    contents.forEach((h, slot) => {
      const n = Math.floor(Number(h?.count) || 0);
      if (!h?.classTsid || n <= 0) return;
      const hCls = String(h.classTsid);
      const hClassLabel = itemName(hCls);
      bagStacks.push({
        cls: hCls,
        label: ownBagLabel(hCls, h, hClassLabel),
        count: n,
        icon: ITEM_CATALOG[hCls]?.icon || itemIcon(hCls) || '',
        slot,
      });
    });
    out.push({
      stackId: row.id,
      cls,
      label,
      alias: label !== classLabel ? classLabel : '',
      icon,
      used: bagStacks.length,
      capacity: BAG_DEFS[cls]?.capacity || 0,
      x: Number(row.x) || 0,
      stacks: bagStacks,
    });
  }
  return out;
}

/**
 * #1529: a room's furniture (but the storage pieces, which are places already: `storage` their uids) and the
 * save's own stacks set down in it (excluding dropped bags promoted to storage places in #1757), as home things
 * without their words yet (named() adds them).
 */
function homeThings(engine, room, storage, groundBagIds = null) {
  const at = { zone: room.zone, floor: room.floor, floorLabel: room.label, here: room.here };
  const out = [];
  for (const row of Array.isArray(room.decor?.placed) ? room.decor.placed : []) {
    if (row?.classTsid && !storage.has(row.id)) out.push({ ...at, cls: String(row.classTsid), ...(row.upgradeId ? { upgradeId: String(row.upgradeId) } : {}), count: 1, kind: 'piece', id: row.id, x: Number(row.x) || 0 });
  }
  const key = homeRoomKey(room);
  for (const row of key ? ownGroundRows(engine, key) : []) {
    const count = Math.floor(Number(row?.count) || 0);
    if (row?.classTsid && count > 0 && !groundBagIds?.has(row.id)) out.push({ ...at, cls: String(row.classTsid), count, kind: 'stack', id: row.id, x: Number(row.x) || 0 });
  }
  return out;
}

/** Each home thing's name and picture, asked once for every class (home-storage-feature's words for a piece in storage). */
function named(engine, things) {
  if (!things.length) return things;
  const ask = Object.fromEntries(things.map((t) => [t.cls, 1]));
  const words = new Map((engine.query?.('storageFinderFurniture', ask, engine) || []).map((w) => [w.cls, w]));
  return things.map((t) => {
    const baseLabel = words.get(t.cls)?.label || t.cls;
    const baseIcon = words.get(t.cls)?.icon || '';
    if (t.kind === 'piece' && t.upgradeId) {
      const label = pieceLabel({ classTsid: t.cls, upgradeId: t.upgradeId }, baseLabel);
      const icon = pieceArt(t.cls, t.upgradeId)?.path || baseIcon;
      return { ...t, label, ...(label !== baseLabel ? { alias: baseLabel } : {}), icon };
    }
    return { ...t, label: baseLabel, icon: baseIcon };
  });
}

/** The row of a place as it is now (the room may have been rearranged since the search), with its room. */
function pieceNow(engine, place) {
  const room = (engine.query?.('homeFinderRooms', engine)?.rooms || []).find((r) => r.zone === place.zone && r.floor === place.floor);
  const row = room?.decor?.placed?.find((p) => p.id === place.uid);
  return row ? { room, row } : null;
}

/** #1757: live lookup of a dropped floor bag in a home room. */
function groundBagNow(engine, place) {
  const room = (engine.query?.('homeFinderRooms', engine)?.rooms || []).find((r) => r.zone === place.zone && r.floor === place.floor);
  if (!room) return null;
  const key = homeRoomKey(room);
  const row = (key ? ownGroundRows(engine, key) : []).find((r) => String(r?.id) === String(place.stackId));
  return row ? { room, row } : null;
}

function groundBagLookItem(cls) {
  return { label: itemName(cls), plural: itemName(cls, 2), icon: ITEM_CATALOG[cls]?.icon || itemIcon(cls) || '' };
}

function showHere(engine, place, cls, slot) {
  if (place.kind === 'ground_bag') {
    const now = groundBagNow(engine, place);
    if (!now) return false;
    return finderPointAt(engine, { kind: 'stack', ids: [now.row.id], label: place.label });
  }
  const now = pieceNow(engine, place);
  if (!now) return false;
  return engine.query?.('storageFinderShow', place.uid, { slot: finderSlotNow(now.row.contents, cls, slot) }, engine) === true;
}

async function setOff(engine, place, cls, slot, thing = null) {
  // Asked for every trip: a floor change inside the house, and the apartment's and treehouse's, do not ask it themselves.
  const refused = engine.query?.('homeTripRefusal', engine);
  if (refused) {
    engine.toast?.(refused, 3200);
    engine.setData?.('finderTrip', `refused:${place.key}`);
    return;
  }
  bound = { zone: place.zone, floor: place.floor, uid: place.uid, cls, slot, thing, until: Date.now() + ARRIVE_MS, hereAt: 0 };
  let went = false;
  try {
    went = await engine.query?.('homeFinderGo', { zone: place.zone, floor: place.floor, x: place.x }, engine);
  } catch (err) {
    console.warn('[finder] trip', err?.message || err);
  }
  if (went !== true) bound = null;
  engine.setData?.('finderTrip', `${went === true ? 'went' : 'stayed'}:${place.key}`);
}

/** #1529: where a node is in the room (its x and its holders' up to the entity layer: a house floor's furniture holder, a stack's band). */
function roomX(engine, node) {
  let x = 0;
  for (let n = node; n && n !== engine.entityLayer; n = n.parent) x += Number(n.x) || 0;
  return x;
}

/**
 * #1529: a home thing's sprites in the room you stand in: a piece's view in the room's furniture holders
 * (homes-feature addFurnitureLayers, furnitureView's furnitureId), a stack's in the registered dropped stacks.
 */
function thingSprites(engine, thing) {
  const ids = new Set((thing?.ids || []).map(String));
  const out = [];
  if (!ids.size) return out;
  if (thing.kind === 'piece') {
    for (const layer of engine.entityLayer?.children || []) {
      if (!String(layer?.label || '').startsWith('home-furniture')) continue;
      for (const view of layer.children || []) if (view?.furnitureId != null && ids.has(String(view.furnitureId))) out.push({ spr: view.art || view, x: roomX(engine, view) });
    }
  } else {
    for (const t of engine.interactables || []) if (t?.worldItemId != null && t.sprite && ids.has(String(t.worldItemId))) out.push({ spr: t.sprite, x: roomX(engine, t.sprite) });
  }
  return out;
}

/** #1529: in the room you stand in, a home thing glows (every one the row stands for) and a line says which way the nearest is. */
export function finderPointAt(engine, thing) {
  const found = thingSprites(engine, thing);
  const px = Number(engine.player?.x) || 0;
  for (const f of found) engine.glowSprite?.(f.spr);
  const near = found.reduce((a, b) => (!a || Math.abs(b.x - px) < Math.abs(a.x - px) ? b : a), null);
  const dx = near ? near.x - px : NaN;
  engine.toast?.(T.pointAt(thing.label, dx), 3200);
  engine.setData?.('finderPoint', `${thing.kind}:${found.length}:${Number.isFinite(dx) ? Math.round(dx) : ''}`);
  return true;
}

/** #1529: a home thing picked: pointed at in this room, else the trip card to its room, as a storage result's. */
function pickThing(engine, thing, place) {
  engine.setData?.('finderPicked', `${thing.cls}@home:${place.zone}:${place.floor}`);
  if (place.here) {
    finderPointAt(engine, thing);
    return;
  }
  const inHouse = engine.homeContext?.()?.inHome === true && engine.homeContext?.()?.room === 'interior';
  const reach = place.zone === 'apartment' ? engine.query?.('apartmentShortcut', engine) : place.zone === 'treehouse' ? engine.query?.('treehouseShortcut', engine) : place.zone === 'model' ? (engine.query?.('modelHomeHeld', engine) || []).some((h) => Number(h?.room) === place.floor) : place.zone === 'lot' ? (engine.query?.('abodeHoldings', engine) || []).some((h) => h?.kind === 'lot' && Number(h?.room) === place.floor) : true;
  const to = { ...place, key: `home:${thing.key}` };
  dialog.showWay({
    icon: thing.icon,
    title: `${thing.label} x${thing.count.toLocaleString('en-US')}`,
    where: finderWhere(place),
    note: reach ? '' : T.noWay,
    go: reach ? { label: finderGoLabel(place, { inHouse }), run: () => setOff(engine, to, thing.cls, -1, thing) } : null,
  });
}

function pick(engine, { item = null, hit = null, thing = null, place }, { keys }) {
  bound = null;
  if (thing) return pickThing(engine, thing, place);
  const cls = item?.cls || '';
  const slot = hit?.slot ?? -1;
  engine.setData?.('finderPicked', `${cls}@${place.key}`);
  if (place.zone === 'you') {
    if (place.kind === 'rock') engine.pickPackRock?.({ keys });
    else if (place.kind === 'bag' && !item) engine.pickPackStack?.({ classTsid: place.ref.classTsid, container: 'pack', index: place.ref.index, bagKey: place.ref.bag.key, openBag: true }, { keys });
    else engine.pickPackStack?.({ classTsid: cls, container: place.kind === 'bag' ? place.key.slice(4) : 'pack', index: slot, bagKey: '' }, { keys });
    return;
  }
  const inHouse = engine.homeContext?.()?.inHome === true && engine.homeContext?.()?.room === 'interior';
  if (place.kind === 'store') {
    if (inHouse) return engine.toast?.(T.furnitureHere, 4000);
    return dialog.showWay({ icon: item.icon, title: `${item.label} x${hit.count.toLocaleString('en-US')}`, where: T.furnitureStore, note: T.furnitureUse, go: { label: T.go.house, run: () => setOff(engine, place, '', -1) } });
  }
  if (place.here && showHere(engine, place, cls, slot)) return;
  const canLook = finderCanLook(engine.learnedSkills);
  // A trip the site has not named yet (online, your apartment before its lot is known) is not offered.
  const reach = place.zone === 'apartment' ? engine.query?.('apartmentShortcut', engine) : place.zone === 'treehouse' ? engine.query?.('treehouseShortcut', engine) : place.zone === 'model' ? (engine.query?.('modelHomeHeld', engine) || []).some((h) => Number(h?.room) === place.floor) : place.zone === 'lot' ? (engine.query?.('abodeHoldings', engine) || []).some((h) => h?.kind === 'lot' && Number(h?.room) === place.floor) : true;
  const groundThing = place.kind === 'ground_bag' ? { kind: 'stack', ids: [place.stackId], label: place.label } : null;
  dialog.showWay({
    icon: place.icon,
    title: item ? `${item.label} x${hit.count.toLocaleString('en-US')}` : place.label,
    where: item ? `${finderHitName(hit)} · ${finderWhere(place)}` : finderWhere(place),
    note: [reach ? '' : T.noWay, canLook ? '' : T.lookSkill].filter(Boolean).join(' '),
    go: reach ? { label: finderGoLabel(place, { inHouse }), run: () => setOff(engine, place, cls, slot, groundThing) } : null,
    look: canLook ? () => {
      if (place.kind === 'ground_bag') {
        const now = groundBagNow(engine, place);
        if (!now) return;
        const view = bagLookView(place.label, now.row.contents || [], groundBagLookItem, { where: 'ground' });
        openListDialog({ title: view.title, sub: finderWhere(place), rows: view.rows, last: view.rows.length ? T.lookNote : view.last });
        return;
      }
      const now = pieceNow(engine, place);
      if (now) engine.query?.('storageFinderLook', now.row, { slot: finderSlotNow(now.row.contents, cls, slot), where: finderWhere(place), note: T.lookNote }, engine);
    } : null,
  });
}

/** Setting off for a piece and reaching its room: it opens once the room has settled. */
function arrive(engine) {
  if (!bound) return;
  const now = Date.now();
  if (now > bound.until) {
    bound = null;
    return;
  }
  const here = bound.thing
    ? (engine.query?.('homeFinderRooms', engine)?.rooms || []).some((r) => r.here && r.zone === bound.zone && r.floor === bound.floor)
    : pieceNow(engine, bound)?.room?.here;
  if (!here || engine.streetCardUp?.()) {
    bound.hereAt = 0;
    return;
  }
  bound.hereAt ||= now;
  if (now - bound.hereAt < SETTLE_MS) return;
  const to = bound;
  bound = null;
  if (to.thing) finderPointAt(engine, to.thing);
  else showHere(engine, to, to.cls, to.slot);
}

export const itemFinderFeature = {
  id: ITEM_FINDER_ID,

  init(engine) {
    dialog = createFinderWindow({
      read: () => finderData(engine),
      onPick: (what, how) => pick(engine, what, how),
      setData: (k, v) => engine.setData?.(k, v),
    });
    exposeQA('groddleItemFinder', {
      state: () => ({ view: dialog.view(), bound }),
      open: () => itemFinderFeature.itemFinderOpen(engine),
      type: (text) => dialog._type(text),
      data: () => finderData(engine),
      redrawRoom: () => engine.refreshHomeScene?.(),
      enter: (tsid) => engine.enter?.(tsid, {}),
      learn: () => engine.grantSkill?.(FINDER_LOOK_SKILL),
    });
  },

  /** The pack's search asks first (js/ui/pack-row.js openSearch): true when the Finder took it. */
  itemFinderOpen(engine) {
    if (!dialog || isClassic() || docked() || !engine.started || engine.streetCardUp?.()) return false;
    if (dialog.view() === 'find') return true;
    engine.closePackMenus?.();
    return dialog.open();
  },

  onTick(dtMs, now, engine) {
    arrive(engine);
  },

  onStreetClear() {
    dialog?.close({ focus: false });
  },
};
