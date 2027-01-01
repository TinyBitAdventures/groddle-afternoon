/**
 * I1278: Send upstairs / Send downstairs, a piece of furniture to another floor of the same house or Tower with
 * everything still inside (rules only: no Pixi, no DOM). features/homes-feature.js has the buttons and takes you
 * there; online the site moves the row first, in one step (groddle-afternoon-site src/HomePieceFloor.php, whose
 * refusals these are), so nobody else's take or buy falls in between.
 *
 * Source (tinyspeck/glitch-GameServerJS, CC0): all floors of a Glitch house were one location, so main.js
 * doFurnitureMove (7051-7106) set a dragged piece down on any of them, full or not. Only picking it up asked for
 * it to be empty (bag_furniture_cabinet.js canPickup 446-450, bag_furniture_sdb.js 878-883). Here each floor is a
 * room of its own (js/home-floors.js), and this is the way between them.
 */

import { INTERIOR, furnitureSize, interiorBounds, isFurniture, placedItem, riders, snapPlacement } from './home-decor.js?v=62689f0d';
import { DOOR_CLASS } from './home-floors.js?v=7365b185';
import { isCabinetClass, isSdbClass } from './home-storage.js?v=d3661ed9';
import { ESTATE_CLOSET_CLASS } from './estate-closet.js?v=74c92728';
import { LIGHT_SWITCH_CLASS } from './home-light-switch.js?v=de80f563';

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
});

/** Never sent: a Door is the way between two floors, a closet is built in, a Light Switch is always ready in storage. */
const FIXED = new Set([DOOR_CLASS, ESTATE_CLOSET_CLASS, LIGHT_SWITCH_CLASS]);

/** The floor's name at the site (HomePieceFloor::place): 'house', 'house:1', 'tower:0'. PURE. */
export const pieceFloorName = ({ tower = false, floor = 0 } = {}) => (tower ? `tower:${floor}` : floor > 0 ? `house:${floor}` : 'house');

/** The ways a piece may go from `floor` of `count`: [{ dir, floor }], up first. PURE. */
export function pieceFloorWays(item, { floor = 0, count = 1 } = {}) {
  if (!item || !isFurniture(item.classTsid) || FIXED.has(item.classTsid)) return [];
  return [...(floor + 1 < count ? [{ dir: 'up', floor: floor + 1 }] : []), ...(floor > 0 ? [{ dir: 'down', floor: floor - 1 }] : [])];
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
 * number the site gave it there (0: the next one); `was`: the number others knew it by here, kept on the row so a
 * take or a buy settled in the same moment still finds it (features/home-storage-feature.js applyOwnerOps).
 * { ok, item } or { ok: false, msg }.
 */
export function sendPieceToFloor(from, to, id, { x = 0, newId = 0, was = 0 } = {}) {
  const item = placedItem(from, id);
  if (!item || !to || from === to || FIXED.has(item.classTsid)) return { ok: false, reason: 'gone', msg: FLOOR_MOVE_TEXT.gone };
  if (riders(from, item.id).length) return { ok: false, reason: 'on_it', msg: FLOOR_MOVE_TEXT.onIt };
  if (item.yard) return { ok: false, reason: 'yard', msg: FLOOR_MOVE_TEXT.yard };
  const at = snapPlacement(to, item.classTsid, {
    x, y: item.slot === 'wall' ? item.y : INTERIOR.floorY, fg: false,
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
