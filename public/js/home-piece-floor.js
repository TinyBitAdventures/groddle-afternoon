/**
 * I1278: Send upstairs / Send downstairs, a piece of furniture to another floor of the same house or Tower with
 * everything still inside; I1672: to any floor of it by name, several picked pieces at once, and with you or not (rules only: no Pixi, no DOM). features/homes-feature.js has the buttons and takes you
 * there; online the site moves the row first, in one step (groddle-afternoon-site src/HomePieceFloor.php, whose
 * refusals these are), so nobody else's take or buy falls in between.
 *
 * Source (tinyspeck/glitch-GameServerJS, CC0): all floors of a Glitch house were one location, so main.js
 * doFurnitureMove (7051-7106) set a dragged piece down on any of them, full or not. Only picking it up asked for
 * it to be empty (bag_furniture_cabinet.js canPickup 446-450, bag_furniture_sdb.js 878-883). Here each floor is a
 * room of its own (js/home-floors.js), and this is the way between them.
 */

import { INTERIOR, furnitureSize, interiorBounds, isFurniture, placedItem, riders, snapPlacement } from './home-decor.js?v=9f15b655';
import { DOOR_CLASS } from './home-floors.js?v=28871298';
import { isCabinetClass, isSdbClass } from './home-storage.js?v=f7a77faa';
import { ESTATE_CLOSET_CLASS } from './estate-closet.js?v=9be9b798';
import { LIGHT_SWITCH_CLASS } from './home-light-switch.js?v=c43843b7';

/** All ours: the original had no such button, only the drag. */
export const FLOOR_MOVE_TEXT = Object.freeze({
  up: 'Send upstairs',
  down: 'Send downstairs',
  tip: (dir, { inside = false, tower = false } = {}) => `Stands it by the ${tower ? 'elevator' : 'Door'} ${dir === 'up' ? 'upstairs' : 'downstairs'}${inside ? ', with everything still inside' : ''}.`,
  /** Asked before a box or a cabinet leaves the ground floor, online: only there do others reach it. */
  askBox: 'Boxes sell to visitors on the ground floor only, so this one can\'t sell up there.',
  askCabinet: 'Friends with a key can open it on the ground floor only, not up there.',
  keep: 'Keep it here',
  sending: 'On its way…',
  selling: 'Stop selling what is in it first.',
  collect: 'Collect its currants first.',
  onIt: 'Take the things standing on it off first.',
  yard: 'Bring it inside first.',
  gone: 'That piece is not on this floor any more.',
  failed: 'That did not work. Try again in a moment.',
  sent: (name, dir) => `The ${name} is ${dir === 'up' ? 'upstairs' : 'downstairs'} now. Place it where you like.`,
  // I1672.
  sendTo: 'Send to',
  choose: 'Choose a floor',
  goIt: 'Go with it',
  goThem: 'Go with them',
  goTip: 'On: you go there too. Off: you stay here.',
  toTip: (floor, { inside = false, many = false } = {}) => `Sends ${many ? 'them' : 'it'} to the ${floor}${inside ? ', with everything still inside' : ''}.`,
  askBoxes: 'Boxes sell to visitors on the ground floor only, so these can\'t sell up there.',
  askCabinets: 'Friends with a key can open cabinets on the ground floor only, not up there.',
  keepMany: 'Keep them here',
  sell: (n) => `${n} ${n === 1 ? 'stays' : 'stay'}: stop selling what is in ${n === 1 ? 'it' : 'them'} first.`,
  money: (n) => `${n} ${n === 1 ? 'stays: collect its' : 'stay: collect their'} currants first.`,
  listed: (n) => `${n} ${n === 1 ? 'stays: it is' : 'stay: they are'} up for sale.`,
  loaded: (n) => `${n} ${n === 1 ? 'stays' : 'stay'}: take off what stands on ${n === 1 ? 'it' : 'them'} first.`,
  out: (n) => `${n} ${n === 1 ? 'stays: bring it' : 'stay: bring them'} inside first.`,
  fixed: (n) => `${n} ${n === 1 ? 'stays: it belongs' : 'stay: they belong'} on this floor.`,
  canGo: (n) => `${n} can go.`,
  noneGo: 'None can go.',
  sentTo: (what, floor, n = 1) => `${what} ${n === 1 ? 'is' : 'are'} on the ${floor} now.`,
  pieces: (n) => `${n} pieces`,
});

/** I1672: more floors than this, and the row has one button that lists them. */
export const FLOOR_BUTTONS_MOST = 4;

/** Never sent: a Door is the way between two floors, a closet is built in, a Light Switch is always ready in storage. */
const FIXED = new Set([DOOR_CLASS, ESTATE_CLOSET_CLASS, LIGHT_SWITCH_CLASS]);

/** The floor's name at the site (HomePieceFloor::place): 'house', 'house:1', 'tower:0'. PURE. */
export const pieceFloorName = ({ tower = false, floor = 0 } = {}) => (tower ? `tower:${floor}` : floor > 0 ? `house:${floor}` : 'house');

/** A piece that may ever go to another floor. PURE. */
export const pieceMayGo = (item) => Boolean(item && isFurniture(item.classTsid) && !FIXED.has(item.classTsid));

/** The other floors of `count` a piece may go to from `floor`: [{ dir, floor }], the top one first (I1672: every one). PURE. */
export function pieceFloorWays(item, { floor = 0, count = 1 } = {}) {
  if (!pieceMayGo(item)) return [];
  const out = [];
  for (let f = count - 1; f >= 0; f -= 1) if (f !== floor) out.push({ dir: f > floor ? 'up' : 'down', floor: f });
  return out;
}

/** Whether something is in it (or on show in it): the tip says that comes along. PURE. */
export const pieceHolds = (item) => Boolean((Array.isArray(item?.contents) && item.contents.some(Boolean)) || item?.display?.count > 0 || (Array.isArray(item?.trophies) && item.trophies.some(Boolean)));

/** Why a piece stays for now ('' when it may go): `selling` and `income` are the box's, `sale` the piece's own (words). PURE. */
export function pieceFloorHold(state, item, { selling = false, income = 0, sale = '' } = {}) {
  if (!item) return FLOOR_MOVE_TEXT.gone;
  if (item.yard) return FLOOR_MOVE_TEXT.yard;
  if (sale) return sale;
  if (selling) return FLOOR_MOVE_TEXT.selling;
  if (income > 0) return FLOOR_MOVE_TEXT.collect;
  if (riders(state, item.id).length) return FLOOR_MOVE_TEXT.onIt;
  return '';
}

/** What is lost up there, said before it goes: only from the house's ground floor, where others reach boxes and cabinets. PURE. */
export function pieceFloorAsk(item, { tower = false, floor = 0, online = false } = {}) {
  if (!online || tower || floor !== 0) return '';
  return isSdbClass(item?.classTsid) ? FLOOR_MOVE_TEXT.askBox : isCabinetClass(item?.classTsid) ? FLOOR_MOVE_TEXT.askCabinet : '';
}

/**
 * I1672: the line under a picked group, what goes and what stays with why: "5 can go. 1 stays: stop selling what is in it
 * first." `holds`: each piece's pieceFloorHold ('' for one that goes; null for one that never does). Any
 * other words are the piece's own sale. PURE.
 */
export function pieceGroupLine(holds) {
  const T = FLOOR_MOVE_TEXT;
  const why = { sell: 0, money: 0, loaded: 0, out: 0, fixed: 0, listed: 0 };
  let go = 0;
  for (const h of holds) {
    if (h === '') go += 1;
    else why[h == null ? 'fixed' : h === T.selling ? 'sell' : h === T.collect ? 'money' : h === T.onIt ? 'loaded' : h === T.yard ? 'out' : 'listed'] += 1;
  }
  const stay = Object.entries(why).filter(([, n]) => n > 0).map(([k, n]) => T[k](n));
  return stay.length ? [go ? T.canGo(go) : T.noneGo, ...stay].join(' ') : '';
}

/** I1672: pieceFloorAsk for several at once. PURE. */
export function pieceGroupAsk(items, place = {}) {
  const asks = new Set(items.map((item) => pieceFloorAsk(item, place)).filter(Boolean));
  if (items.length === 1) return [...asks][0] || '';
  return [asks.has(FLOOR_MOVE_TEXT.askBox) ? FLOOR_MOVE_TEXT.askBoxes : '', asks.has(FLOOR_MOVE_TEXT.askCabinet) ? FLOOR_MOVE_TEXT.askCabinets : ''].filter(Boolean).join(' ');
}

/**
 * I1672: where pieces nobody is holding stand on the floor they go to: the same spot when it is free, else the nearest
 * gap to it (a wall piece: at its own height first, then higher and lower), else, where there is none, the spot that
 * covers the least. One after another, so no two of them take one spot. Returns [{ id, x, y }] in `items` order. PURE.
 */
export function pieceLandings(target, items) {
  const { left, right } = interiorBounds(target);
  const taken = (target.placed || []).filter((row) => !row.on && !row.yard).map((row) => ({ slot: row.slot, x: row.x, y: row.y, ...furnitureSize(row.classTsid, row.upgradeId, row) }));
  return items.map((item) => {
    const size = furnitureSize(item.classTsid, item.upgradeId, item);
    const half = Math.ceil(size.w / 2);
    const wall = item.slot === 'wall';
    // Where the room lets it stand near there: a wall's corners and its height are the room's to say.
    const settle = (x, y) => {
      const at = snapPlacement(target, item.classTsid, { x: Math.max(left + half, Math.min(right - half, x)), y, fg: false, ...(item.plat ? { plat: item.plat } : {}) }, null, item.upgradeId || '');
      return at ? { x: at.x, y: wall ? at.y : y } : { x: Math.round(x), y };
    };
    const over = (x, y) => taken.reduce((sum, t) => {
      if (t.slot !== item.slot) return sum;
      const w = half + Math.ceil(t.w / 2) - Math.abs(t.x - x);
      const h = wall ? Math.min(y, t.y) - Math.max(y - size.h, t.y - t.h) : 1;
      return w > 0 && h > 0 ? sum + w * h : sum;
    }, 0);
    const y0 = wall ? item.y : INTERIOR.floorY;
    const step = Math.max(10, Math.ceil(size.w / 6));
    const rise = Math.ceil(size.h) + 8;
    let best = null;
    for (const k of wall ? [0, 1, -1, 2, -2, 3, -3] : [0]) {
      for (let d = 0; d <= right - left && best?.cover !== 0; d += step) {
        for (const x of d ? [item.x + d, item.x - d] : [item.x]) {
          const at = settle(x, y0 + k * rise);
          const cover = over(at.x, at.y);
          if (!best || cover < best.cover) best = { ...at, cover };
          if (!cover) break;
        }
      }
      if (best.cover === 0) break;
    }
    taken.push({ slot: item.slot, x: best.x, y: best.y, w: size.w, h: size.h });
    return { id: item.id, x: best.x, y: best.y };
  });
}

/** Where it stands on the floor it goes to: beside the way in at `doorX`, in the first gap to its right or left, else right by it. PURE. */
export function pieceArrivalX(target, item, doorX, doorW = 130) {
  const size = furnitureSize(item.classTsid, item.upgradeId);
  const { left, right } = interiorBounds(target);
  const half = Math.ceil(size.w / 2);
  const near = doorW / 2 + half + 12;
  const fits = (x) => x - half >= left && x + half <= right;
  const slot = item.slot;
  const free = (x) => !(target.placed || []).some((row) => row.slot === slot && !row.on && !row.yard && Math.abs(row.x - x) < half + Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2));
  const spots = [];
  for (let step = 0; step < 6; step += 1) spots.push(doorX + near + step * 60, doorX - near - step * 60);
  const at = spots.find((x) => fits(x) && free(x)) ?? spots.find(fits) ?? doorX;
  return Math.round(Math.max(left + half, Math.min(right - half, at)));
}

/**
 * Moves the placed row `id` from one floor's state to another's, itself and all it holds, standing at `x`. `newId`: the
 * number the site gave it there (0: the next one); `y`: a wall piece's height there (I1672; its own without); `was`: the number others knew it by here, kept on the row so a
 * take or a buy settled in the same moment still finds it (features/home-storage-feature.js applyOwnerOps).
 * { ok, item } or { ok: false, msg }.
 */
export function sendPieceToFloor(from, to, id, { x = 0, y = null, newId = 0, was = 0 } = {}) {
  const item = placedItem(from, id);
  if (!item || !to || from === to || FIXED.has(item.classTsid)) return { ok: false, reason: 'gone', msg: FLOOR_MOVE_TEXT.gone };
  if (riders(from, item.id).length) return { ok: false, reason: 'on_it', msg: FLOOR_MOVE_TEXT.onIt };
  if (item.yard) return { ok: false, reason: 'yard', msg: FLOOR_MOVE_TEXT.yard };
  const at = snapPlacement(to, item.classTsid, {
    x, y: item.slot === 'wall' ? y ?? item.y : INTERIOR.floorY, fg: false,
    ...(item.plat ? { plat: item.plat } : {}), ...(item.angle ? { angle: item.angle } : {}), ...(item.orientation ? { orientation: item.orientation } : {}),
  }, null, item.upgradeId || '');
  if (!at || at.yardRefused) return { ok: false, reason: 'floor', msg: FLOOR_MOVE_TEXT.failed };
  const taken = new Set(to.placed.map((row) => row.id));
  const n = newId > 0 && !taken.has(newId) ? newId : Math.max(to.nextId, ...[...taken].map((i) => i + 1));
  from.placed = from.placed.filter((row) => row !== item);
  for (const k of ['plat', 'side', 'builtInShelf', 'over', 'sink', 'fg', 'was']) delete item[k];
  Object.assign(item, { id: n, x: at.x, y: at.y, on: at.on ?? null, z: Math.max(0, ...to.placed.map((row) => row.z)) + 1 });
  if (at.plat) item.plat = at.plat;
  if (was > 0) item.was = was;
  to.placed.push(item);
  to.nextId = Math.max(to.nextId, n + 1);
  return { ok: true, item };
}

/** The room a piece others knew by number `was` stands in now, and its row: { room, item }, or null. PURE. */
export function pieceSentOn(rooms, was) {
  const n = Math.floor(Number(was));
  if (!(n > 0)) return null;
  for (const room of rooms || []) {
    const item = room?.placed?.find((row) => row.was === n);
    if (item) return { room, item };
  }
  return null;
}
