/**
 * Craftybot as a feature module (see js/feature-host.js). Rules live in
 * js/craftybot.js; this file binds them to the home, the pack and the panel.
 *
 * Source map:
 *  - Delivery: locations/location.js onPlayerEnter 128-156 puts a "Special
 *    One-Time Delivery" (butler_box, state 'craftybot') 124 px left of the
 *    Magic Rock, on the platform under it, when the owner enters their house
 *    (`!this.is_public && pc == this.owner`) without a Crafty Bot: the yard
 *    rock (inc_homes.js homes_demo_backyard 2354, x -29), so the box stands
 *    in the back yard at x -153 (G232; it used to stand on the home street,
 *    in front of the house's wall art). Read label runs
 *    butler_box.js read_label_craftybot (five beats); Open puffs the box
 *    (proto_puff) and player.js createCraftybot makes the bot 750 ms later at
 *    the box's x: "All hail the Craftybot."
 *  - The bot (items/npc_crafty_bot.js): verbs install a crystal, kick, pick up,
 *    refuel (one Fuel Cell, +500), craft (opens the job panel); in the pack:
 *    craft, refuel, install a crystal, kick, drop (canDrop: only inside the
 *    house). Teach and Stop Crafting are disabled in the source.
 *  - Drop is the bot's own (verbs.drop 323-342, canDrop 729-735): the pack
 *    menu's one "drop" row, and a drag from the pack onto the house floor in
 *    Decoration Mode, both put the bot down (game.js asks packOwnDrop and
 *    packDrop before its own drop rules; the item keeps its no_drop tag so
 *    nothing else carries it off). Outside the house Glitch showed no drop
 *    verb at all (takeable.js 110-114, a canDrop refusal with no words); the
 *    remake keeps the row, off, with its own line saying where the bot goes.
 *  - Where it stands decides its ingredient source: on the home street or in
 *    the house it fetches dropped stacks (and Storage Display Boxes indoors)
 *    by walking to them; in the pack it uses the pack and cannot run machines.
 *    Online the floor's shared stacks are its too (G1316, #753): taken through
 *    the owner's pickup (drops-mp-feature craftybotSharedTake), the bot waiting
 *    for the server's word (craftybot.js fetchAnswered).
 *  - #753 (ours, Austin 2026-11-27): when the last job of the queue finishes, one
 *    "From Crafty-bot" line in the activity feed (world.queueDone).
 *  - The panel follows the client's CraftyDialog: the job queue with the
 *    active job pinned on top, Which tool? / Which recipe? (known recipes,
 *    no furniture, no machine recipes), the job details ("To make this I'll
 *    need to..."), Pause / Edit / Remove / Collect, and the footer with
 *    crystals, Queue Size and the fuel gauge (Add More walks to a Fuel Cell).
 *
 * QA (with ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior;
 * &homex=-200 stands beside the yard rock, the box and the bot):
 *   &craftybotdemo=box     the delivery box by the yard's Magic Rock
 *   &craftybotdemo=bot     the bot already out where the box opens it, Cherries
 *                          and a Fruit Changing Machine dropped right of it
 *   &craftybotdemo=pack    the bot in the pack with Cherries and the machine
 *   &craftybotdemo=fuel    the bot out with 6 fuel left (halts mid-job)
 *   &craftybotautoplay=1   box: read, open, drop the ingredients, queue 3 Apples,
 *                          wait, Collect; bot/pack/fuel: queue and run that job
 *                          (=hold stops before Collect)
 *   &craftybotspeed=N      run the bot's clock N times faster (QA only)
 * Canvas data: craftybotState, craftybotWhere, craftybotFloor, craftybotX, craftybotAnim,
 *   craftybotCraftState, craftybotFuel, craftybotCrystals, craftybotQueue,
 *   craftybotPanel, craftybotLast, craftybotAutoplay.
 */

import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=a765eb41';
import { canUseTool, getToolCondition, setToolRemaining, toolCopies } from '../tools.js?v=a4443966';
import { MAKING_TOOL_SKILLS, listRecipes, recipeKnown, TOOL_CATALOG } from '../making.js?v=b0a63faa';
import { listDroppedStacks } from '../world-items.js?v=545be03a';
import { BACK_YARD_GROUND_Y, homesFeature } from './homes-feature.js?v=dd8dd5cc';
import { cabinetTake, isCabinetClass } from '../home-storage.js?v=22de6cb0';
import {
  CRAFTYBOT,
  CRAFTYBOT_BOX,
  CRAFTYBOT_COPY,
  activeLine,
  advanceCraftybot,
  autoRefuel,
  canAutoRefuel,
  collectJob,
  costCheck,
  craftybotSourceLine,
  craftybotSpec,
  craftybotView,
  createBot,
  createCraftybotState,
  fetchAnswered,
  installCrystal,
  installCrystalCheck,
  isCrafting,
  kick,
  moveX,
  noticeSourceChange,
  normalizeCraftybotState,
  onMoved,
  peek,
  queueRemove,
  queueSize,
  queueSizeMax,
  rebuildAll,
  refuelCheck,
  refuelFromCells,
  serializeCraftybotState,
  setCraftybotSpecs,
  setJobTotal,
  setLocked,
  setPaused,
} from '../craftybot.js?v=66088a11';
import { frameTexture, isLoaded, onLoaded, sourceFromUrl, textureFromUrl } from '../textures.js?v=0b52501e';
import { grantMoodXp } from '../mood-xp.js?v=e311b45c';
import { displayTopOf, itemstackOverlayPoint, playSheetOverlay } from '../overlay-art.js?v=a19f4df1';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { countFromField, typedCount } from '../ui/count-chooser.js?v=de434291';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d9848500';
import { ownGroundRows, ownGroundState, pruneOwnGround } from '../ground-stacks.js?v=22792362';

export const CRAFTYBOT_FEATURE_ID = 'craftybot';
const HOME_STREET_TSID = 'RH_HOME_EXT';
const HOME_INTERIOR_TSID = 'RH_HOME_INT';
const BOT = CRAFTYBOT.CLASS;
const BOX = CRAFTYBOT_BOX.CLASS;
const SPECS_URL = 'assets/content/craftybot-specs.json?v=craftybot-3';
const ART = 'assets/sprites/craftybot/';
/**
 * OGA npc_crafty_bot__x1_* sheets (137x140 cells, one registration point;
 * labels from npc_crafty_bot.swf), every cell cropped to the shared 128x129
 * box at (9, 11) that holds all of the art, so the 3x renders fit the budget.
 * The body's centre is x 76 and the feet y 137 in the original cell.
 */
const CELL = { w: 128, h: 129 };
const ANCHOR = { x: (76 - 9) / 128, y: (137 - 11) / 129 };
const CLIPS = {
  idle0: { file: 'craftybot_idle0.webp', cols: 1, frames: 1, loop: true },
  walk: { file: 'craftybot_walk.webp', cols: 6, frames: 29, loop: true },
  collapse: { file: 'craftybot_collapse.webp', cols: 7, frames: 97, loop: false },
  craftStart: { file: 'craftybot_craftStart.webp', cols: 7, frames: 13, loop: false },
  craftEnd: { file: 'craftybot_craftEnd.webp', cols: 6, frames: 17, loop: false },
  expand: { file: 'craftybot_expand.webp', cols: 7, frames: 93, loop: false },
  sleepMode: { file: 'craftybot_sleepMode.webp', cols: 1, frames: 1, loop: true },
  peek: { file: 'craftybot_peek.webp', cols: 7, frames: 75, loop: false },
  idle1: { file: 'craftybot_idle1.webp', cols: 7, frames: 60, loop: false },
  idle2: { file: 'craftybot_idle2.webp', cols: 7, frames: 61, loop: false },
};
/** The SWF's 'craft' label is two frames of the open cube; the OGA set has no sheet for it, so hold craftStart's last frame. */
const ANIM_CLIP = { craft: 'craftStart', idle0: 'idle0', iconic: 'idle0', iconic_craft: 'craftStart' };
const FPS = 30;
const BOX_ART = `${ART}butler_box_craftybot.webp`;
/** butler_box.swf root frame 2 ('craftybot') at zoom 3; js/textures.js reads resolution 3 from the name. */
const BOX_ART_3X = `${ART}butler_box_craftybot@3x.webp`;
const OVERLAY_MS = 2500;

let bot = createCraftybotState();
let engineRef = null;
let specsReady = false;
let specsPromise = null;
let view = null; // { room, box, botSprite, target, ... }
let panel = null;
let panelState = { view: 'jobs', tool: null, item: null, qty: 1, editing: false, confirm: null, search: '', scrollTop: 0 };
let label = null; // the box label dialog
let lastSig = null;
let lastSigAt = 0;
let lastPanelKey = '';
let lastPanelAt = 0;
let simNow = 0;
let realLast = 0;
let lastMsg = '';
let lastSaveAt = 0;
let demo = null;
let autoplay = null;
let pendingOpenAt = 0;
let frameCache = new Map();
/** G1316: shared stacks the server refused the bot, by id: left alone until then (Date.now()). */
const sharedSkip = new Map();
const SHARED_SKIP_MS = 10000;

/* ------------------------------------------------------------------ */
/* Items                                                               */
/* ------------------------------------------------------------------ */

function ensureItems() {
  ensureItem(BOT, {
    label: 'Crafty Bot',
    namePlural: 'Crafty Bots',
    desc: 'A robot that can make stuff for you.',
    icon: itemIcon(BOT),
    stackMax: 1,
    baseCost: 0,
    sellable: false,
    donatable: false,
    tags: ['no_rube', 'no_trade', 'no_bag', 'no_drop'],
  });
}

function labelFor(cls, n = 1) {
  const meta = ITEM_CATALOG[cls];
  const single = meta?.label || TOOL_CATALOG[cls]?.label || String(cls).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const plural = meta?.namePlural || (single.endsWith('s') ? single : `${single}s`);
  const article = /^[aeiou]/i.test(single) ? 'an' : 'a';
  return { single, plural, article, n };
}

function itemName(cls, n = 1) {
  const l = labelFor(cls, n);
  return n === 1 ? l.single : l.plural;
}

function loadSpecs() {
  if (specsPromise) return specsPromise;
  specsPromise = fetchRetry(SPECS_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      setCraftybotSpecs(json?.specs || {});
      specsReady = true;
      return true;
    })
    .catch(() => {
      specsReady = false;
      return false;
    });
  return specsPromise;
}

/* ------------------------------------------------------------------ */
/* The ingredient source (world adapter for js/craftybot.js)            */
/* ------------------------------------------------------------------ */

/** G226: move a bot standing in `room` (and its walk) by dx. Pure; true when it moved. */
export function shiftBotX(state, room, dx) {
  if (!state?.owned || state.where !== room || !Number.isFinite(dx) || !dx) return false;
  state.x = Math.round((Number(state.x) || 0) + dx);
  if (Number.isFinite(state.xNow)) state.xNow += dx;
  if (state.move) {
    state.move.fromX += dx;
    state.move.toX += dx;
  }
  return true;
}

/** homes-feature HOUSE_FLOOR_DROP_PREFIX: an upper house floor's own dropped stacks (G153). */
const HOUSE_FLOOR_DROPS = 'RH_HOME_FLOOR_';

/** The house's floor the bot stands on (0 the ground floor). */
function botFloor() {
  return bot.where === 'interior' ? Math.max(0, Math.floor(Number(bot.floor) || 0)) : 0;
}

/** The house's floors there are now (homes-feature floors: the ground floor and its upper ones). */
function houseFloorCount() {
  return 1 + Math.min(2, homesFeature._state?.()?.floors?.upper?.length || 0);
}

/** Where a house floor keeps its dropped stacks (homes-feature dropTsid). */
function floorTsid(floor) {
  return floor > 0 ? `${HOUSE_FLOOR_DROPS}${floor}` : HOME_INTERIOR_TSID;
}

function homeTsid(where, floor = 0) {
  return where === 'interior' ? floorTsid(floor) : HOME_STREET_TSID;
}

/** A house floor's decor: the ground floor's, or an upper floor's (homes-feature floors.upper). */
function floorDecorOf(floor) {
  const st = homesFeature._state?.();
  return floor > 0 ? st?.floors?.upper?.[floor - 1] || null : st?.houseDecor || null;
}

function interiorDecor() {
  return floorDecorOf(0);
}

/** Where a floor's room x 0 is in that floor's world x: the ground floor past the back yard (G226), an upper floor at 0. */
function floorX0(floor) {
  return floor > 0 ? 0 : homesFeature.roomWorldX?.() || 0;
}

/** "sdb:7", "cab:9:2" on the ground floor; "sdb:7@1", "cab:9:2@1" on an upper floor. */
const floorTag = (floor) => (floor > 0 ? `@${floor}` : '');

/**
 * G1249 (#669): what the bot reaches in the house, from whichever floor it stands on. Glitch's
 * house was one location, every floor of it, and findItem searched it whole
 * (npc_crafty_bot.js 1885-1932: container = this.getLocation();
 * container.find_items_including_bags(find_item, find_args), Storage Display Boxes first), then
 * walked to the item's x at its own y (moveToTarget 2206-2214: apiFindPath(container.x, this.y)).
 * So here every floor's stacks, boxes and cabinets are the bot's, each at its x on the bot's floor.
 */
function locationRows(engine, where) {
  if (where !== 'interior') {
    const rows = [];
    for (const st of listDroppedStacks(ownGroundState(engine), HOME_STREET_TSID)) groundRows(rows, st, HOME_STREET_TSID, st.x);
    rows.push(...sharedRows(engine, HOME_STREET_TSID, 0, 0));
    // #1143: placed home machines (home-machines-feature) on the home street.
    const streetX0 = homesFeature._state?.()?.scene?.background?.houseX || 0;
    for (const m of engine.query?.('craftybotHomeMachines', 'street') || []) {
      rows.push({ id: m.id, cls: m.cls, count: 1, x: streetX0 + m.rx, sdb: false, machine: true });
    }
    return rows;
  }
  const rows = [];
  const here = floorX0(botFloor());
  for (let floor = 0; floor < houseFloorCount(); floor += 1) {
    const tsid = floorTsid(floor);
    // G226: furniture sits in room x; the bot and the dropped stacks in world x.
    const x0 = floorX0(floor);
    for (const st of listDroppedStacks(ownGroundState(engine), tsid)) groundRows(rows, st, tsid, st.x - x0 + here);
    rows.push(...sharedRows(engine, tsid, x0, here));
    // #1143: assembled home machines standing on this floor (or in the back yard on floor 0).
    const place = floor > 0 ? `house:${floor}` : 'house';
    for (const m of engine.query?.('craftybotHomeMachines', place) || []) {
      rows.push({ id: m.id, cls: m.cls, count: 1, x: here + m.rx, sdb: false, machine: true });
    }
    const tag = floorTag(floor);
    for (const p of floorDecorOf(floor)?.placed || []) {
      if (p.classTsid === 'bag_furniture_sdb' && p.display?.count > 0) {
        rows.push({ id: `sdb:${p.id}${tag}`, cls: p.display.classTsid, count: p.display.count, x: here + p.x, sdb: true });
      } else if (isCabinetClass(p.classTsid) && Array.isArray(p.contents)) {
        // Ticket 85: count_items_including_bags and find_items_including_bags look inside
        // every container in the location (npc_crafty_bot.js 1918-1926: SDBs first, "then
        // other containers"), so a cabinet's stacks are the bot's too. One row per slot.
        p.contents.forEach((slot, i) => {
          if (!slot?.classTsid || !(slot.count > 0)) return;
          // #979: a bag in a slot: what it holds (bag.js findItemClass), not the bag itself.
          if (slot.contents?.length) {
            slot.contents.forEach((held, j) => {
              if (held?.classTsid && held.count > 0) rows.push({ id: `cabbag:${p.id}:${i}:${j}${tag}`, cls: held.classTsid, count: held.count, x: here + p.x, sdb: false, points: held.points || null, bag: { kind: 'cab', floor, pid: p.id, i, j } });
            });
            return;
          }
          rows.push({ id: `cab:${p.id}:${i}${tag}`, cls: slot.classTsid, count: slot.count, x: here + p.x, sdb: false, points: slot.points || null });
        });
      }
    }
  }
  return rows;
}

/**
 * #979: a stack of the save's own on the floor, or what a dropped bag holds. Glitch's findItem went
 * into every bag in the location (location.js 2133-2189 find_items_including_bags, bag.js 615-668
 * findItemClass: nested, not hidden), so the bot takes from a bag dropped on the floor, in its
 * place. A bag holding things is not an ingredient itself (taking it would lose what it holds).
 * The remake's stored bags hold no bags (world-items cleanContents), so one level is all of it. A bag
 * with things in it never goes on the shared ground online (game.js dropPackBag), so this is all the
 * save's own, changed here as the floor's own stacks are.
 */
function groundRows(rows, st, tsid, x) {
  if (!st.contents?.length) {
    rows.push({ id: st.id, cls: st.classTsid, count: st.count, x, sdb: false, tsid, ground: true, points: st.points || null });
    return;
  }
  st.contents.forEach((held, j) => {
    if (held?.classTsid && held.count > 0) rows.push({ id: `bag:${st.id}:${j}`, cls: held.classTsid, count: held.count, x, sdb: false, tsid, points: held.points || null, bag: { kind: 'ground', tsid, stackId: st.id, j } });
  });
}

/** #979: a bag row's live held stack and the bag that holds it ({ owner, entry }), or null. */
function bagEntry(engine, b) {
  if (!b) return null;
  const owner = b.kind === 'ground'
    ? ownGroundRows(engine, b.tsid).find((st) => st.id === b.stackId)
    : floorDecorOf(b.floor)?.placed?.find((p) => String(p.id) === String(b.pid))?.contents?.[b.i];
  const entry = owner?.contents?.[b.j];
  return entry ? { owner, entry } : null;
}

/** #979: take up to `n` of `cls` out of a bag (the last units, with their wear and words, as cabinetTake). */
function bagTake(engine, b, cls, n) {
  const at = bagEntry(engine, b);
  if (!at || at.entry.classTsid !== cls) return 0;
  const { owner, entry } = at;
  const k = Math.min(entry.count, n);
  if (k <= 0) return 0;
  const was = entry.count;
  entry.count -= k;
  if (Array.isArray(entry.points)) entry.points.splice(Math.max(0, entry.count), k);
  if (Array.isArray(entry.tags)) {
    entry.tags = entry.tags.slice(0, Math.min(was, entry.count));
    if (!entry.tags.some((t) => t != null)) delete entry.tags;
  }
  if (entry.count <= 0) owner.contents.splice(b.j, 1);
  if (!owner.contents.length) delete owner.contents;
  return k;
}

/**
 * G1316 (#753): the floor's shared stacks (online, G1190 and G1313: the owner's drops in the house and
 * on its upper floors lie there for everyone) are the bot's too, as Glitch's findItem searched the whole
 * location. drops-mp-feature hands in those of the place the owner stands in (the realtime server lists
 * one place at a time), at their world x; a stack the server just refused the bot is left alone a while.
 */
function sharedRows(engine, tsid, x0, here) {
  const list = engine.query?.('craftybotSharedStacks', tsid, engine);
  if (!Array.isArray(list)) return [];
  const now = Date.now();
  const rows = [];
  for (const st of list) {
    const until = sharedSkip.get(st.id);
    if (until && until > now) continue;
    if (until) sharedSkip.delete(st.id);
    if (Number(st.count) > 0) rows.push({ id: st.id, cls: st.classTsid, count: st.count, x: st.x - x0 + here, sdb: false, tsid, shared: true, wear: st.r ?? null });
  }
  return rows;
}

/** A display box row's piece: "sdb:<id>" or "sdb:<id>@<floor>". */
function sdbRow(id) {
  const m = /^sdb:(\d+)(?:@([12]))?$/.exec(String(id));
  if (!m) return null;
  return floorDecorOf(Number(m[2] || 0))?.placed?.find((p) => String(p.id) === m[1]) || null;
}

/**
 * A cabinet slot's or an own floor stack's tool copies that can take `wear` (count_tools:
 * points_remaining >= tool_wear), each by its own points (#964: a floor tool carries its own wear).
 */
function cabinetToolCount(row, wear) {
  if (!(row.id.startsWith('cab:') || row.ground || row.bag) || !isToolClass(row.cls)) return row.count;
  // A tool with no wear of its own (a Fruit Changing Machine) is always whole.
  if (!getToolCondition(null, row.cls).tracked) return row.count;
  const cap = getToolCondition(null, row.cls).capacity;
  const need = Math.max(1, Number(wear) || 0);
  let n = 0;
  for (let i = 0; i < row.count; i += 1) {
    const left = Array.isArray(row.points) && row.points[i] != null ? Number(row.points[i]) : cap;
    if (left >= need) n += 1;
  }
  return n;
}

function cabinetSlot(id) {
  const m = /^cab:(\d+):(\d+)(?:@([12]))?$/.exec(String(id));
  if (!m) return null;
  const row = floorDecorOf(Number(m[3] || 0))?.placed?.find((p) => String(p.id) === m[1]);
  const i = Number(m[2]);
  return row && Array.isArray(row.contents) && row.contents[i] ? { row, i, slot: row.contents[i] } : null;
}

/**
 * #954: the copies of a container class at least `full` full (a Firefly Jar of 7): the pack's from its
 * tool state, a cabinet slot's or a floor stack's from their own points (a copy with none is new, so
 * empty). A shared or display-box stack is not counted: its fill is not the bot's to change.
 */
function fullCopies(engine, row, cls, full) {
  const def = getToolCondition(null, cls);
  const fresh = def.contents ? 0 : def.capacity;
  if (!row) {
    const have = countItem(engine.inv, cls);
    return Math.min(have, toolCopies(engine.toolState, cls).filter((c) => c.remaining >= full).length);
  }
  if (!(row.ground || row.bag || String(row.id).startsWith('cab:'))) return 0;
  let n = 0;
  for (let i = 0; i < row.count; i += 1) {
    const left = Array.isArray(row.points) && row.points[i] != null ? Number(row.points[i]) : fresh;
    if (left >= full) n += 1;
  }
  return n;
}

function toolUsable(engine, cls, wear) {
  if (!getToolCondition(engine.toolState, cls).tracked) return true;
  return canUseTool(engine.toolState, cls, Math.max(0, Number(wear) || 0)).ok;
}

function isToolClass(cls) {
  return Boolean(TOOL_CATALOG[cls]) || getToolCondition(null, cls).tracked;
}

function makeWorld(engine) {
  const where = bot.where;
  const inLocation = where !== 'pack';
  let dirty = false;
  const tsid = homeTsid(where, botFloor());
  const rows = () => (inLocation ? locationRows(engine, where) : null);
  const usable = (cls, toolWear) => !isToolClass(cls) || toolUsable(engine, cls, toolWear);
  // A cabinet's tools carry their own wear (slot points), a shared stack's tool its own (r); the floor's and the pack's are the pack's tool state.
  const sharedToolCount = (r, toolWear) => (r.wear >= Math.max(1, Number(toolWear) || 0) ? r.count : 0);
  const rowCount = (r, toolWear) => (r.machine ? r.count : r.id.startsWith('cab:') || r.ground || r.bag ? cabinetToolCount(r, toolWear) : r.shared && r.wear != null && isToolClass(r.cls) ? sharedToolCount(r, toolWear) : usable(r.cls, toolWear) ? r.count : 0);
  const world = {
    inLocation,
    count(cls, { toolWear, full } = {}) {
      let n = 0;
      for (const c of String(cls).split('|')) {
        if (full > 0) {
          n += inLocation ? rows().filter((r) => r.cls === c).reduce((sum, r) => sum + fullCopies(engine, r, c, full), 0) : fullCopies(engine, null, c, full);
          continue;
        }
        if (inLocation) n += rows().filter((r) => r.cls === c).reduce((s, r) => s + rowCount(r, toolWear), 0);
        else if (usable(c, toolWear)) n += countItem(engine.inv, c);
      }
      return n;
    },
    find(cls, { toolWear, full } = {}) {
      for (const c of String(cls).split('|')) {
        if (!inLocation) {
          if (full > 0 ? fullCopies(engine, null, c, full) > 0 : usable(c, toolWear) && countItem(engine.inv, c) > 0) return { id: c, cls: c, x: bot.x };
          continue;
        }
        const list = rows().filter((r) => r.cls === c && r.count > 0 && (full > 0 ? fullCopies(engine, r, c, full) > 0 : rowCount(r, toolWear) > 0));
        // findItem: Storage Display Boxes first, then anywhere else.
        const pick = list.filter((r) => r.sdb).sort((a, b) => Math.abs(a.x - bot.x) - Math.abs(b.x - bot.x))[0]
          || list.sort((a, b) => Math.abs(a.x - bot.x) - Math.abs(b.x - bot.x))[0];
        if (pick) return { id: pick.id, cls: pick.cls, x: pick.x };
      }
      return null;
    },
    take(id, cls, n) {
      n = Math.max(0, Math.floor(n));
      if (!n) return 0;
      if (!inLocation) {
        const have = countItem(engine.inv, id);
        const k = Math.min(have, n);
        if (k > 0) removeItem(engine.inv, id, k);
        if (k > 0) engine.refreshPack?.();
        return k;
      }
      // G1316 fourth review: only a stack of the class asked for (a walk's target may be another job's machine).
      const asked = rows().find((r) => r.id === id);
      if (asked?.machine || String(id).startsWith('hm:')) return 0;
      if (asked && !String(cls).split('|').includes(asked.cls)) return 0;
      // #979: out of a bag on the floor or in a cabinet, the bag staying where it is.
      if (asked?.bag) {
        const k = bagTake(engine, asked.bag, asked.cls, n);
        if (k > 0) dirty = asked.bag.kind === 'cab' ? 'sdb' : dirty || 'ground';
        return k;
      }
      if (String(id).startsWith('cab:')) {
        const at = cabinetSlot(id);
        if (!at) return 0;
        const k = cabinetTake(at.row.contents, at.slot.classTsid, n, { slot: at.i }).taken;
        if (k > 0) dirty = 'sdb';
        return k;
      }
      if (String(id).startsWith('sdb:')) {
        const row = sdbRow(id);
        if (!row?.display) return 0;
        const k = Math.min(row.display.count, n);
        row.display.count -= k;
        if (row.display.count <= 0) delete row.display;
        dirty = 'sdb';
        return k;
      }
      // G1316: a shared floor stack is the owner's pickup: the server weighs it and the bot waits (-1).
      const sharedRow = rows().find((r) => r.id === id && r.shared);
      if (sharedRow) return takeShared(engine, sharedRow, cls, n);
      // In the house a stack may lie on any floor (G1249: the house is one location).
      const from = where === 'interior' ? (rows().find((r) => r.id === id)?.tsid || tsid) : tsid;
      const list = ownGroundRows(engine, from);
      const i = list.findIndex((r) => r.id === id);
      if (i < 0) return 0;
      const row = list[i];
      const k = Math.min(row.count, n);
      row.count -= k;
      if (row.count <= 0) list.splice(i, 1);
      if (!list.length) pruneOwnGround(engine, from);
      dirty = dirty || 'ground';
      return k;
    },
    /**
     * npc_crafty_bot.js wearTool 3143-3186: the tool the bot holds wears, the copy it fetched (#964): a
     * cabinet slot's, a floor stack's (its own points), or the pack's when the bot works from the pack.
     * A tool worn to 0 stays where it lies, broken (points 0); the bot never deletes a tool.
     */
    wear(cls, n, tsid) {
      const id = String(tsid || '');
      const at = id.startsWith('cab:') ? cabinetSlot(id) : null;
      // #979: a tool in a bag keeps its own wear there too (the bag on the floor or in a cabinet).
      const bagRow = !at && inLocation && /^(?:bag|cabbag):/.test(id) ? rows().find((r) => r.id === id && r.bag) : null;
      const held = bagRow ? bagEntry(engine, bagRow.bag) : null;
      const row = !at && !bagRow && inLocation ? rows().find((r) => r.id === id) : null;
      const st = row?.ground ? ownGroundRows(engine, row.tsid || homeTsid(where, botFloor())).find((g) => g.id === id) : null;
      const slot = at ? at.slot : held?.entry.classTsid === cls ? held.entry : st;
      if (slot && isToolClass(cls)) {
        if (!getToolCondition(null, cls).tracked) return { broke: false };
        // The tool stays in its slot, its bag or on the floor: the copy that can take the wear wears (use()).
        const cap = getToolCondition(null, cls).capacity;
        const pts = Array.isArray(slot.points) ? slot.points : [];
        while (pts.length < slot.count) pts.push(cap);
        for (let k = 0; k < pts.length; k += 1) if (pts[k] == null) pts[k] = cap;
        slot.points = pts;
        let i = pts.findIndex((p) => p >= Math.max(1, n));
        if (i < 0) i = pts.findIndex((p) => p > 0);
        if (i < 0) return { broke: false };
        dirty = at ? 'sdb' : bagRow ? (bagRow.bag.kind === 'ground' ? dirty || 'ground' : 'sdb') : dirty || 'ground';
        if (pts[i] > n) {
          pts[i] -= n;
          return { broke: false };
        }
        pts[i] = 0;
        return { broke: true };
      }
      // A shared floor stack (online, the owner's floor): the realtime server wears it for everyone
      // (drops.go ground_wear, the site keeps its points).
      if (row?.shared && isToolClass(cls)) {
        if (!getToolCondition(null, cls).tracked) return { broke: false };
        const res = engine.query?.('craftybotSharedWear', id, n, engine);
        return { broke: Boolean(res?.broke) };
      }
      // In the house or yard the held tool is never the pack's: the pack's copy stays as it is.
      if (inLocation) return { broke: false };
      const c = getToolCondition(engine.toolState, cls);
      if (!c.tracked) return { broke: false };
      // wearTool: points_remaining > wear subtracts; otherwise the tool hits 0 and breaks.
      // The one tool in use wears (js/tools.js copies), not every one of its class.
      if (c.remaining > n) {
        setToolRemaining(engine.toolState, cls, c.remaining - n, { copy: c.copy });
        return { broke: false };
      }
      setToolRemaining(engine.toolState, cls, 0, { copy: c.copy });
      return { broke: true };
    },
    /**
     * #954: empty `n` copies of `cls` that are at least `full` full (the jar the bot holds first, `id`),
     * as the Make window empties a Firefly Jar for a Plain Crystal (making.js emptyFullInputs).
     */
    empty(cls, full, n, id) {
      let left = Math.max(0, Math.floor(Number(n) || 0));
      const emptyPoints = (pts, count) => {
        const def = getToolCondition(null, cls);
        const fresh = def.contents ? 0 : def.capacity;
        while (pts.length < count) pts.push(fresh);
        for (let i = 0; i < count && left > 0; i += 1) {
          if (Number(pts[i] ?? fresh) >= full) {
            pts[i] = 0;
            left -= 1;
          }
        }
      };
      if (!inLocation) {
        while (left > 0) {
          const copy = toolCopies(engine.toolState, cls).findIndex((c) => c.remaining >= full);
          if (copy < 0) break;
          setToolRemaining(engine.toolState, cls, 0, { copy });
          left -= 1;
        }
        engine.refreshPack?.();
        return;
      }
      const all = rows().filter((r) => r.cls === cls && fullCopies(engine, r, cls, full) > 0);
      all.sort((a, b) => Number(b.id === id) - Number(a.id === id));
      for (const r of all) {
        if (left <= 0) break;
        if (String(r.id).startsWith('cab:')) {
          const at = cabinetSlot(r.id);
          if (!at) continue;
          at.slot.points = Array.isArray(at.slot.points) ? at.slot.points : [];
          emptyPoints(at.slot.points, at.slot.count);
          dirty = 'sdb';
        } else if (r.bag) {
          // #979: a jar in a bag empties where it lies.
          const held = bagEntry(engine, r.bag);
          if (!held) continue;
          held.entry.points = Array.isArray(held.entry.points) ? held.entry.points : [];
          emptyPoints(held.entry.points, held.entry.count);
          dirty = r.bag.kind === 'cab' ? 'sdb' : dirty || 'ground';
        } else if (r.ground) {
          const st = ownGroundRows(engine, r.tsid || tsid).find((g) => g.id === r.id);
          if (!st) continue;
          st.points = Array.isArray(st.points) ? st.points : [];
          emptyPoints(st.points, st.count);
          dirty = dirty || 'ground';
        }
      }
    },
    drop(cls, n, x) {
      if (!inLocation) {
        addItem(engine.inv, cls, n);
        engine.refreshPack?.();
        return;
      }
      const state = ownGroundState(engine);
      if (!state) return;
      state.streets[tsid] ||= [];
      state.streets[tsid].push({ id: `world-item-${state.nextId++}`, streetTsid: tsid, classTsid: cls, count: n, x: Math.round(x), y: engine.groundY || 620, droppedAt: Date.now() });
      dirty = dirty || 'ground';
    },
    give(cls, n) {
      addItem(engine.inv, cls, n);
      engine.refreshPack?.();
    },
    imagination(n) {
      const k = Math.floor(n);
      if (k <= 0) return;
      // npc_crafty_bot.js 1132: stats_add_xp(count / 20, false) takes the mood bonus.
      grantMoodXp(engine.pc, k);
      engine.updateHud?.();
    },
    fuelCell() {
      return inLocation ? world.find('fuel_cell') : null;
    },
    // #753 (ours): the queue's last job finished; one short line in the activity feed.
    queueDone() {
      const line = `${CRAFTYBOT_COPY.promptTitle}: ${CRAFTYBOT_COPY.queueDone}`;
      lastMsg = line;
      engine.pushActivity?.(line);
    },
    // sendBubble: only seen when you are next to the bot.
    say(text, ms = 4000) {
      lastMsg = text;
      if (view?.target && view.room === where) engine.say(view.target, text, ms);
    },
    // sendCraftyMessage from the pack: a "From Crafty-bot" prompt; prompts_add_simple: a passing notice.
    prompt(text, title) {
      lastMsg = text;
      if (title) engine.prompt({ kicker: title, title: 'Craftybot', text });
      else {
        engine.toast?.(text, 5000);
        engine.pushActivity?.(text);
      }
    },
    sound(key) {
      if (botInView() || !inLocation) engine.playSound?.(key, { volume: 0.6 });
    },
    stopSound() {},
    overlay(cls) {
      if (botInView()) showOverlay(engine, cls);
    },
    crafted(cls, n) {
      engine.achievement?.(`craftybot_crafted:${cls}`, n);
    },
    flush() {
      if (!dirty) return;
      if (dirty === 'sdb') {
        engine.save?.();
        if (view?.room === 'interior') engine.refreshHomeScene?.();
      } else if (view?.room === where) engine.droppedItemsChanged?.();
      else engine.save?.();
      dirty = false;
    },
  };
  return world;
}

/**
 * G1316: the bot's take of a shared floor stack, asked of the realtime server as the owner's pickup.
 * Always -1 (the bot waits): the server's word comes through fetchAnswered, and so does a take that
 * could not be asked now (busy, offline, too fast), as nothing taken, a moment later. A stack refused
 * is left alone for SHARED_SKIP_MS, so the bot fetches elsewhere instead of asking again and again.
 */
function takeShared(engine, row, cls, n) {
  const answer = (item) => {
    const got = item && item.c === row.cls ? item.n : 0;
    if (!got) sharedSkip.set(row.id, Date.now() + SHARED_SKIP_MS);
    const world = makeWorld(engine);
    const held = fetchAnswered(bot, world, row.id, got);
    world.flush();
    publish(engine);
    return held;
  };
  const asked = engine.query?.('craftybotSharedTake', row.id, n, answer, engine) === true;
  if (!asked) Promise.resolve().then(() => answer(null));
  return -1;
}

/** Item counts in the bot's source, to notice new arrivals (onContainerItemAdded). */
function sourceCounts(engine) {
  const out = {};
  if (bot.where === 'pack') {
    for (const [k, v] of Object.entries(engine.inv || {})) if (v > 0 && k !== BOT) out[k] = v;
  } else {
    for (const r of locationRows(engine, bot.where)) out[r.cls] = (out[r.cls] || 0) + r.count;
  }
  return out;
}

function checkSource(engine) {
  const counts = sourceCounts(engine);
  if (lastSig) {
    let added = false;
    for (const [k, v] of Object.entries(counts)) {
      const before = lastSig[k] || 0;
      if (v > before) {
        if (bot.dropped[k]) delete bot.dropped[k];
        else added = true;
      }
    }
    if (added && bot.queue.length) noticeSourceChange(bot);
  }
  lastSig = counts;
}

/* ------------------------------------------------------------------ */
/* Clock                                                               */
/* ------------------------------------------------------------------ */

function speed(engine) {
  const n = Number(engine.param('craftybotspeed'));
  return Number.isFinite(n) && n > 0 ? Math.min(200, n) : 1;
}

function now(engine) {
  const real = Date.now();
  if (!realLast) {
    realLast = real;
    simNow = Math.max(real, bot.clock || 0);
  }
  simNow += (real - realLast) * speed(engine);
  realLast = real;
  return simNow;
}

/** Run the bot to `t` against the current source, then persist what it moved. */
function step(engine, t = now(engine)) {
  if (!bot.owned || !specsReady) return;
  const world = makeWorld(engine);
  const fired = advanceCraftybot(bot, t, world);
  world.flush();
  // Keep the bot's progress saved with what it took from the floor or the pack.
  if (fired > 0 && performance.now() - lastSaveAt > 1000) {
    lastSaveAt = performance.now();
    engine.save?.();
  }
}

/** Run a panel/verb action at the current time (the bot first catches up). */
function act(engine, fn) {
  const t = now(engine);
  const world = makeWorld(engine);
  advanceCraftybot(bot, t, world);
  const out = fn(world);
  world.flush();
  // The action may have moved the bot (pick up / drop), so run on with a fresh source.
  const after = makeWorld(engine);
  advanceCraftybot(bot, t, after);
  after.flush();
  engine.save?.();
  lastSaveAt = performance.now();
  renderPanel(engine, true);
  publish(engine);
  return out;
}

/* ------------------------------------------------------------------ */
/* World view                                                          */
/* ------------------------------------------------------------------ */

function currentRoom(engine) {
  const ctx = engine.homeContext?.();
  if (!ctx?.inHome) return null;
  if (engine.streetTsid === HOME_STREET_TSID) return 'street';
  // Any floor of the house (G1249, #669: Glitch's house was one location, canDrop 729-735 asks only
  // houses_get_interior_street() == pc.getLocation()); a Tower floor is not the house.
  const scene = homesFeature._state?.()?.scene;
  if (engine.streetTsid === HOME_INTERIOR_TSID && scene?.tower == null) return 'interior';
  return null;
}

/** The house's floor shown now (0 the ground floor). */
function currentFloor(engine) {
  if (currentRoom(engine) !== 'interior') return 0;
  return Math.max(0, Math.floor(Number(homesFeature._state?.()?.scene?.houseFloor) || 0));
}

/** Whether the bot stands in the room (and on the house floor) shown now. */
function botInView() {
  return Boolean(view) && view.room === bot.where && (bot.where !== 'interior' || view.floor === botFloor());
}

/** The house's left end in interior world x (the back yard is left of it). */
function houseLeftX() {
  return homesFeature.roomWorldX?.() || 0;
}

/**
 * G232: the yard rock's x in the house (inc_homes.js 2354: -29 from the
 * house's left end, homes-feature YARD_ROCK).
 */
function yardRockX(engine) {
  const rock = engine.interactables?.find((t) => t.classId === 'magic_rock' && t.state?.room === 'yard' && t.sprite && !t.sprite.destroyed);
  return rock ? rock.sprite.x : houseLeftX() - 29;
}

/** location.js 147-148: the box at the rock's x - 124. */
function boxX(engine) {
  return Math.round(yardRockX(engine) + CRAFTYBOT.BOX_OFFSET_X);
}

/**
 * G232: the ground under x where the bot stands: in the house, left of its
 * open end is the back yard, 60 px lower than the floor (homes-feature
 * BACK_YARD_GROUND_Y); elsewhere the scene's ground.
 */
function groundYAt(engine, x, room = currentRoom(engine)) {
  // Only the ground floor opens onto the back yard (an upper floor starts at x 0).
  if (room === 'interior' && currentFloor(engine) === 0 && x < houseLeftX()) return BACK_YARD_GROUND_Y;
  return engine.groundY;
}

function clipFrames(engine, clip) {
  if (frameCache.has(clip)) return frameCache.get(clip);
  const def = CLIPS[clip];
  const { PIXI } = engine;
  const base = sourceFromUrl(ART + def.file);
  const list = [];
  for (let i = 0; i < def.frames; i += 1) {
    list.push(frameTexture(base, new PIXI.Rectangle((i % def.cols) * CELL.w, Math.floor(i / def.cols) * CELL.h, CELL.w, CELL.h)));
  }
  frameCache.set(clip, list);
  return list;
}

function spawnBox(engine) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(BOX_ART_3X));
  standOnFeet(spr);
  spr.x = boxX(engine);
  spr.y = groundYAt(engine, spr.x, 'interior');
  spr.zIndex = itemZ(BOX, 7);
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: BOX,
    featureId: CRAFTYBOT_FEATURE_ID,
    label: CRAFTYBOT_BOX.label,
    subtitle: CRAFTYBOT_BOX.description,
    sprite: spr,
    state: {},
  });
  return { box: spr, target };
}

function spawnBot(engine) {
  const { PIXI } = engine;
  const spr = new PIXI.AnimatedSprite(clipFrames(engine, 'idle0'));
  spr.anchor.set(ANCHOR.x, ANCHOR.y);
  spr.animationSpeed = FPS / 60;
  spr.x = bot.xNow ?? bot.x;
  spr.zIndex = itemZ(BOT, 4);
  const box = new PIXI.Container();
  box.zIndex = itemZ(BOT, 4);
  box.addChild(spr);
  box.x = spr.x;
  spr.x = 0;
  box.y = groundYAt(engine, box.x) + 2;
  spr.y = 0;
  const tool = new PIXI.Sprite(PIXI.Texture.EMPTY);
  anchorBottomCentre(tool, 'held');
  tool.y = -58;
  tool.visible = false;
  box.addChild(tool);
  engine.entityLayer.addChild(box);
  const target = engine.register({
    classId: BOT,
    featureId: CRAFTYBOT_FEATURE_ID,
    label: 'Crafty Bot',
    subtitle: botSubtitle(),
    sprite: box,
    state: {},
  });
  return { container: box, anim: spr, tool, target, clip: null, animKey: null };
}

function botSubtitle() {
  const v = craftybotView(bot, labelFor);
  const active = v.jobs.find((j) => j.status.is_active);
  if (active) return activeLine(active, labelFor);
  return `${v.jobs_count}/${v.jobs_max} queued · fuel ${v.fuel_count}/${v.fuel_max}`;
}

/**
 * Show a clip's sheet on the bot. G538 (Austin 2026-11-05: the bot vanished now and then while
 * idle): each sheet loads the first time its clip plays, and a sprite given frames of a sheet
 * still loading draws nothing, so the bot was gone until it came (the first fidget, collapse,
 * sleep and peek; seconds on a slow connection). The original client loaded the whole
 * npc_crafty_bot.swf at once, so a state change never left it blank: the bot now keeps its
 * current frame until the next sheet has loaded, then plays it from where its state began.
 * `opts.onComplete` runs when a one-shot clip ends; `opts.place(v)` picks the frame to start on.
 */
function setClip(engine, clip, restart = true, opts = {}) {
  const v = view?.bot;
  if (!v || v.anim.destroyed) return;
  if (v.clip === clip && !restart && !v.pendingClip) return;
  const frames = clipFrames(engine, clip);
  const show = () => {
    if (v.anim.destroyed) return;
    const def = CLIPS[clip];
    v.pendingClip = null;
    v.anim.textures = frames;
    v.anim.loop = def.loop;
    v.anim.onComplete = opts.onComplete || null;
    v.clip = clip;
    if (def.frames > 1) v.anim.gotoAndPlay(0);
    else v.anim.gotoAndStop(0);
    opts.place?.(v);
  };
  showClipWhenLoaded(v, clip, frames, show);
}

/**
 * G538: show a clip now when nothing is drawn yet or its sheet is in; otherwise keep the frame on
 * screen and show it once the sheet loads, unless another clip was asked for meanwhile. Returns
 * whether it showed at once. `io` swaps the loading checks in tests.
 */
export function showClipWhenLoaded(v, clip, frames, show, io = { isLoaded, onLoaded }) {
  if (!v.clip || io.isLoaded(frames[0])) {
    show();
    return true;
  }
  v.pendingClip = clip;
  io.onLoaded(frames[0], () => {
    if (v.pendingClip === clip) show();
  });
  return false;
}

/** Map the rules' animation state onto a sheet, starting where the state began. */
function syncAnim(engine, t) {
  const v = view?.bot;
  if (!v) return;
  const key = `${bot.anim}:${bot.animAt}`;
  if (v.animKey !== key) {
    v.animKey = key;
    const clip = ANIM_CLIP[bot.anim] || (CLIPS[bot.anim] ? bot.anim : 'idle0');
    const anim = bot.anim;
    const animAt = bot.animAt;
    setClip(engine, clip, true, {
      place: (sv) => {
        if (anim === 'craft') {
          // Hold the open cube while it works.
          sv.anim.gotoAndStop(CLIPS.craftStart.frames - 1);
        } else if (!CLIPS[clip].loop && CLIPS[clip].frames > 1) {
          // Catch up a non-looping clip that started a while ago (offline, tab hidden, or its sheet still loading).
          const into = Math.floor(((now(engine) - animAt) / 1000) * FPS);
          if (into >= CLIPS[clip].frames - 1) sv.anim.gotoAndStop(CLIPS[clip].frames - 1);
          else if (into > 0) sv.anim.gotoAndPlay(into);
        }
      },
    });
  }
  // An idle bot fidgets now and then (idle1 / idle2), then stands again.
  if (bot.anim === 'idle0' && bot.craftState === 'idle' && v.clip === 'idle0' && !v.pendingClip && Math.random() < 0.0015) {
    // A state's clip waiting on its sheet wins over the stand after the fidget.
    setClip(engine, Math.random() < 0.5 ? 'idle1' : 'idle2', true, { onComplete: () => { if (!v.pendingClip) setClip(engine, 'idle0', true); } });
  }
  v.container.x = Math.round(bot.move ? moveX(bot, t) : bot.x);
  v.container.y = groundYAt(engine, v.container.x) + 2;
  // The walk art faces left (npc_crafty_bot.js onPathing: "asset is backwards").
  v.anim.scale.x = bot.dir === 'right' ? -1 : 1;
  // While crafting the tool rides above the open cube (make_config special_display).
  const toolCls = bot.craftState === 'craft' && bot.anim === 'craft' ? bot.craftingTool : null;
  if (toolCls) {
    if (v.toolCls !== toolCls) {
      v.tool.texture = textureFromUrl(itemIcon(toolCls));
      v.toolCls = toolCls;
    }
    v.tool.visible = true;
    v.tool.y = -62 + Math.sin(t / 180) * 3;
    v.tool.scale.set(0.9);
  } else v.tool.visible = false;
  if (v.target) v.target.subtitle = botSubtitle();
  hideHeldTools(engine);
}

/** toggleActiveToolVisibility: a tool the bot has picked up is hidden where it lay until it is done with it. */
function hideHeldTools(engine) {
  const row = bot.active != null ? bot.queue[bot.active] : null;
  const held = new Set();
  for (const h of Object.values(row?.holder?.general || {})) for (const id of Object.keys(h.tsid || {})) held.add(id);
  for (const t of engine.interactables || []) {
    const id = t.sprite?.worldItemId;
    if (!id || t.sprite.destroyed) continue;
    const hide = held.has(id);
    if (hide && t.sprite.visible) {
      t.sprite.visible = false;
      t.craftybotHidden = true;
    } else if (!hide && t.craftybotHidden) {
      t.sprite.visible = true;
      t.craftybotHidden = false;
    }
  }
}

function showOverlay(engine, cls) {
  const v = view?.bot;
  if (!v || !cls) return;
  const { PIXI } = engine;
  v.overlay?.destroy?.();
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.roundRect(-26, -26, 52, 52, 12).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ width: 1.5, color: 0xc9c2b2 });
  g.moveTo(-6, 26).lineTo(0, 34).lineTo(6, 26).fill({ color: 0xffffff, alpha: 0.95 });
  const icon = new PIXI.Sprite(textureFromUrl(itemIcon(cls)));
  icon.anchor.set(0.5);
  const fit = () => {
    const w = icon.texture.orig?.width || icon.texture.width || 40;
    const h = icon.texture.orig?.height || icon.texture.height || 40;
    icon.scale.set(Math.min(40 / w, 40 / h, 1.2));
  };
  if (isLoaded(icon.texture.source)) fit();
  else onLoaded(icon.texture.source, fit);
  c.addChild(g, icon);
  c.y = -175;
  c.zIndex = 60;
  v.container.addChild(c);
  v.overlay = c;
  v.overlayUntil = performance.now() + OVERLAY_MS;
}

function clearView() {
  view = null;
}

function spawnView(engine, room) {
  clearView();
  view = { room, floor: currentFloor(engine), box: null, bot: null };
  // The delivery stands by the back yard's Magic Rock: the ground floor's.
  if (room === 'interior' && view.floor === 0 && !bot.owned && engine.homeContext?.().owned) {
    view.box = spawnBox(engine);
    if (pendingOpenAt) view.box.box.alpha = 0.5;
  }
  if (bot.owned && botInView()) {
    view.bot = spawnBot(engine);
    view.target = view.bot.target;
  }
  // Dropped stacks are part of the home now that the bot fetches from them.
  engine.droppedItemsChanged?.();
}

/* ------------------------------------------------------------------ */
/* Box, bot and pack verbs                                              */
/* ------------------------------------------------------------------ */

function readLabel(engine) {
  openLabel(engine);
}

function openBox(engine) {
  if (!view?.box || pendingOpenAt) return;
  const x = view.box.box.x;
  engine.playSound?.('PROTO_PUFF', { volume: 0.7 });
  puff(engine, x, displayTopOf(view.box.box));
  view.box.box.visible = false;
  engine.unregister?.(view.box.target);
  pendingOpenAt = performance.now() + CRAFTYBOT.OPEN_DELAY_MS;
  pendingOpenX = x;
}

let pendingOpenX = 0;

/**
 * items/butler_box.js 114-121 (the Craftybot box opens the same way):
 * itemstack_overlay proto_puff, delta_y 125 from the box's display top, 2 s:
 * Tiny Speck's own puff (tools/overlay-art, G251; stop() on its last frame).
 */
function puff(engine, x, top) {
  const at = itemstackOverlayPoint(x, top, { dy: 125 });
  playSheetOverlay(engine.PIXI, 'proto_puff', { layer: engine.fxLayer || engine.entityLayer, at: () => at, durationMs: 2000, loop: false, zIndex: 70 });
}

function finishOpen(engine) {
  pendingOpenAt = 0;
  const t = now(engine);
  // player.js createCraftybot: in the box's location, the house.
  createBot(bot, pendingOpenX, 'interior', t);
  engine.pushActivity(CRAFTYBOT_COPY.created);
  engine.toast?.(CRAFTYBOT_COPY.created, 3000);
  lastMsg = CRAFTYBOT_COPY.created;
  engine.save?.();
  if (currentRoom(engine) === 'interior' && currentFloor(engine) === 0 && view) {
    view?.box?.box?.destroy?.();
    view.box = null;
    view.bot = spawnBot(engine);
    view.target = view.bot.target;
  }
  publish(engine);
}

function pickUp(engine) {
  if (bot.where === 'pack') return;
  act(engine, (world) => {
    bot.where = 'pack';
    addItem(engine.inv, BOT, 1);
    engine.unregister?.(view?.bot?.target);
    view?.bot?.container?.destroy?.({ children: true });
    if (view) {
      view.bot = null;
      view.target = null;
    }
    onMoved(bot, makeWorld(engine));
    engine.refreshPack?.();
    engine.pushActivity('You picked up the Crafty Bot.');
    lastSig = null;
  });
}

/** canDrop: only inside the owner's house. */
function canDropHere(engine) {
  return currentRoom(engine) === 'interior';
}

/**
 * Why the bot stays in the pack here, in our words (Glitch gave none: the verb
 * was not offered). Any floor of the house takes it (G1249: Glitch's house was
 * one location, every floor of it).
 */
function dropRefusal(engine) {
  return canDropHere(engine) ? '' : CRAFTYBOT_COPY.dropOutside;
}

/** Put the bot down at world x (the player's feet when none is given). Returns whether it went down. */
function dropBot(engine, atX = null) {
  if (bot.where !== 'pack' || !canDropHere(engine) || countItem(engine.inv, BOT) < 1) return false;
  const x = Number.isFinite(atX) ? atX : engine.player?.x || 600;
  act(engine, () => {
    removeItem(engine.inv, BOT, 1);
    bot.where = 'interior';
    bot.floor = currentFloor(engine);
    bot.x = Math.round(x);
    bot.move = null;
    onMoved(bot, makeWorld(engine));
    engine.refreshPack?.();
    lastSig = null;
    if (view) {
      view.bot = spawnBot(engine);
      view.target = view.bot.target;
    }
  });
  return true;
}

function refuel(engine) {
  const cells = countItem(engine.inv, 'fuel_cell');
  const check = refuelCheck(bot, cells);
  if (!check.ok) {
    engine.toast(check.msg);
    return;
  }
  act(engine, (world) => {
    removeItem(engine.inv, 'fuel_cell', 1);
    refuelFromCells(bot, world, 1);
    engine.refreshPack?.();
    engine.pushActivity(`You refueled the Crafty Bot. Fuel: ${bot.fuel}/${CRAFTYBOT.MAX_FUEL}.`);
  });
}

function addCrystal(engine) {
  const check = installCrystalCheck(bot, countItem(engine.inv, 'plain_crystal'));
  if (!check.ok) {
    engine.toast(check.msg);
    return;
  }
  act(engine, () => {
    removeItem(engine.inv, 'plain_crystal', 1);
    installCrystal(bot);
    engine.playSound?.('SAVE_AND_CHECKOUT', { volume: 0.6 });
    engine.pushActivity(CRAFTYBOT_COPY.crystalInstalled);
    engine.refreshPack?.();
  });
}

function kickBot(engine) {
  act(engine, (world) => kick(bot, world));
  engine.pushActivity('You kicked the Crafty Bot.');
}

function refuelTooltip() {
  return CRAFTYBOT_COPY.tooltips.refuel.replace('$fuel_level', bot.fuel).replace('$max_fuel', CRAFTYBOT.MAX_FUEL);
}

function botVerbs(engine, inPack) {
  const cells = countItem(engine.inv, 'fuel_cell');
  const fuelCheck = refuelCheck(bot, cells);
  const crystalCheck = installCrystalCheck(bot, countItem(engine.inv, 'plain_crystal'));
  const verbs = [
    { id: 'craft', label: 'craft', enabled: specsReady, reason: specsReady ? '' : 'The Crafty Bot is still booting up.', tooltip: CRAFTYBOT_COPY.tooltips.craft, durationMs: 0, primary: true },
    { id: 'install_crystal', label: 'install a crystal', enabled: crystalCheck.ok, reason: crystalCheck.msg || '', tooltip: CRAFTYBOT_COPY.tooltips.install_crystal, durationMs: 0 },
    { id: 'kick', label: 'kick', enabled: true, tooltip: CRAFTYBOT_COPY.tooltips.kick, durationMs: 0 },
    { id: 'refuel', label: 'refuel', enabled: fuelCheck.ok, reason: fuelCheck.msg || '', tooltip: refuelTooltip(), durationMs: 0 },
  ];
  if (inPack) {
    // verbs.drop: "drop", "Drop it on the ground". The one drop row of the bot's menu (packOwnDrop).
    const why = dropRefusal(engine);
    verbs.push({ id: 'drop_bot', label: 'drop', enabled: !why, reason: why, tooltip: CRAFTYBOT_COPY.tooltips.drop, durationMs: 0 });
  } else {
    verbs.push({ id: 'pickup', label: 'pick up', enabled: true, tooltip: CRAFTYBOT_COPY.tooltips.pickup, durationMs: 0 });
  }
  return verbs;
}

function runBotVerb(engine, id) {
  switch (id) {
    case 'craft':
      openPanel(engine);
      return true;
    case 'install_crystal':
      addCrystal(engine);
      return true;
    case 'kick':
      kickBot(engine);
      return true;
    case 'refuel':
      refuel(engine);
      return true;
    case 'pickup':
      pickUp(engine);
      return true;
    case 'drop_bot':
      dropBot(engine);
      return true;
    default:
      return false;
  }
}

/* ------------------------------------------------------------------ */
/* The job panel (client CraftyDialog)                                  */
/* ------------------------------------------------------------------ */

const CSS = `
.cb-card{width:min(380px,94vw);padding:0;overflow:hidden;display:flex;flex-direction:column;background:var(--c-grey-94)}
.cb-head{display:flex;align-items:center;gap:.55rem;padding:var(--sp-5) var(--sp-7) .55rem;min-height:52px;border-bottom:1px solid var(--border-grey);background:var(--surface-card)}
.cb-head h2{margin:0;font-size:var(--fs-xl);flex:1 1 auto;color:var(--c-grey-35)}
.cb-head img{width:36px;height:36px;object-fit:contain}
.cb-back{border:0;background:var(--surface-parchment);color:var(--c-sand-44);width:28px;height:28px;border-radius:var(--radius-round);font-size:var(--fs-lg);font-weight:800;cursor:pointer;line-height:var(--lh-none)}
.cb-where{margin:0;padding:var(--sp-2) var(--sp-7);font-size:var(--fs-sm);font-weight:700;color:var(--c-grey-35);background:var(--surface-card);border-bottom:1px solid var(--border-grey)}
.cb-active{background:var(--c-cream-99b);border-bottom:1px solid var(--c-gold-87b);padding:var(--sp-3) var(--sp-5)}
.cb-body{max-height:min(343px,52vh);min-height:180px;overflow:auto;background:var(--surface-bright)}
.cb-empty{text-align:center;color:var(--c-sand-51b);padding:1.6rem var(--sp-8) var(--sp-5);font-size:var(--fs-base)}
.cb-cta{display:flex;justify-content:center;padding:var(--sp-5) 0 var(--sp-8)}
.cb-job{display:grid;grid-template-columns:40px 1fr auto;gap:.55rem;align-items:center;padding:.45rem var(--sp-5);border-bottom:1px solid var(--c-cream-93);cursor:pointer}
.cb-job:hover{background:var(--surface-card)}
.cb-job img{width:40px;height:40px;object-fit:contain}
.cb-job.is-missing img{opacity:.45}
.cb-job.is-complete{background:var(--surface-moss)}
.cb-job.is-active{background:var(--c-cream-99b);cursor:pointer}
.cb-job b{font-size:var(--fs-base);color:var(--c-sand-33)}
.cb-job .cb-name{font-size:var(--fs-base);color:var(--c-sand-33)}
.cb-job small{display:block;font-size:var(--fs-sm);color:var(--c-sand-51b)}
.cb-st-complete{color:var(--c-lime-58b);font-weight:700}
.cb-st-missing{color:var(--c-red-52);font-weight:700}
.cb-search{padding:.45rem var(--sp-5);background:var(--c-grey-94);border-bottom:1px solid var(--border-grey)}
.cb-search input{width:100%;box-sizing:border-box;font:inherit;font-size:var(--fs-base);padding:.3rem .55rem;border:1px solid var(--border-grey);border-radius:var(--radius-lg)}
.cb-tool{display:grid;grid-template-columns:40px 1fr auto;gap:.55rem;align-items:center;padding:var(--sp-3) var(--sp-5);border-bottom:1px solid var(--c-cream-93);cursor:pointer;font-size:var(--fs-base)}
.cb-tool:hover{background:var(--surface-card)}
.cb-tool img{width:36px;height:36px;object-fit:contain}
.cb-tool small{color:var(--c-sand-56)}
.cb-recipes{background:var(--c-grey-94);padding:.3rem .45rem}
.cb-recipe{display:grid;grid-template-columns:40px 1fr;gap:var(--sp-4);align-items:center;background:var(--surface-bright);border-radius:var(--radius-lg);padding:.3rem var(--sp-4);margin:.3rem 0;cursor:pointer;font-size:var(--fs-base)}
.cb-recipe:hover{box-shadow:0 0 0 2px var(--c-lime-88)}
.cb-recipe img{width:36px;height:36px;object-fit:contain}
.cb-dhead{display:flex;align-items:center;gap:var(--sp-5);padding:var(--sp-6) var(--sp-8);background:var(--c-grey-94);border-bottom:1px solid var(--border-grey);min-height:44px}
.cb-dhead.is-complete{background:var(--surface-moss)}
.cb-qty{display:flex;align-items:center;gap:var(--sp-2)}
.cb-qty button{width:24px;height:24px;border-radius:var(--radius-round);border:0;font-weight:800;cursor:pointer;color:var(--text-inverse)}
.cb-qty .minus{background:var(--c-red-58)}.cb-qty .plus{background:var(--c-lime-67)}
.cb-qty input{width:3.2rem;text-align:center;font:inherit;font-size:var(--fs-lg);font-weight:700;border:1px solid var(--border-grey);border-radius:var(--radius-sm);padding:var(--sp-1)}
.cb-fuel-use{font-size:var(--fs-sm);color:var(--c-sand-51b);margin-top:var(--sp-1)}
.cb-count{font-size:var(--fs-sm);color:var(--c-sand-51b);line-height:var(--lh-tight)}
.cb-count b{font-size:var(--fs-2xl);color:var(--c-sand-33)}
.cb-count .halted{color:var(--c-red-52)}
.cb-spacer{flex:1}
.cb-status{background:var(--c-slate-45);border-top:2px solid var(--c-grey-43);border-bottom:1px solid var(--c-slate-58);color:var(--text-inverse);font-size:var(--fs-xs);font-weight:800;letter-spacing:.06em;padding:var(--sp-2) var(--sp-8);text-transform:uppercase}
.cb-status.is-halted{background:var(--c-red-46b);border-top-color:var(--c-red-41);border-bottom-color:var(--c-red-56)}
.cb-comp{display:grid;grid-template-columns:auto 1fr;gap:var(--sp-4);align-items:center;padding:var(--sp-3) var(--sp-8);border-bottom:1px solid var(--c-cream-96);font-size:var(--fs-md);color:var(--c-sand-35)}
.cb-comp img{width:30px;height:30px;object-fit:contain}
.cb-comp .ico{display:flex;gap:var(--sp-1)}
.cb-comp.is-complete{color:var(--c-lime-63)}
.cb-comp.is-complete img{opacity:.55}
.cb-comp.is-missing,.cb-comp.is-halted{color:var(--c-red-52)}
.cb-comp.is-active{background:repeating-linear-gradient(-45deg,var(--surface-bright),var(--surface-bright) 10px,var(--c-grey-94) 10px,var(--c-grey-94) 14px)}
.cb-comp .miss{font-size:var(--fs-sm);color:var(--c-red-52)}
.cb-halted{margin:var(--sp-5) 1.2rem;border:1px solid var(--c-red-81);background:var(--c-cream-96);border-radius:var(--radius-md);padding:var(--sp-4) .7rem;font-size:var(--fs-md);color:var(--c-red-41)}
.cb-halted b{display:block;color:var(--c-red-52)}
.cb-done{display:flex;align-items:center;gap:var(--sp-5);padding:.55rem var(--sp-8);background:var(--surface-moss);border-top:1px solid var(--c-lime-88);font-size:var(--fs-md)}
.cb-done p{margin:0;flex:1}
.cb-foot{display:grid;grid-template-columns:auto 1fr;gap:var(--sp-3) var(--sp-5);align-items:center;background:var(--c-slate-45);color:var(--text-inverse);padding:var(--sp-4) .8rem;font-size:var(--fs-sm)}
.cb-crystals{display:flex;gap:var(--sp-1)}
.cb-crystals i{display:inline-block;width:9px;height:14px;border-radius:var(--radius-xs);background:var(--c-navy-34c);border:1px solid var(--c-slate-58)}
.cb-crystals i.on{background:linear-gradient(var(--c-slate-98),var(--c-sky-84));border-color:var(--c-slate-93b)}
.cb-queue{justify-self:end;background:var(--c-navy-34c);border-radius:var(--radius-md);padding:var(--sp-1) .55rem}
.cb-fuel{grid-column:1/-1;display:grid;grid-template-columns:auto 1fr auto;gap:var(--sp-4);align-items:center;background:var(--c-grey-90);color:var(--c-sand-35);border-radius:var(--radius-sm);padding:var(--sp-2) .45rem}
.cb-fuel a{color:var(--c-blue-53);cursor:pointer;text-decoration:underline}
.cb-bar{height:9px;border-radius:var(--radius-sm);background:var(--c-grey-84);overflow:hidden}
.cb-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--c-lime-75b),var(--c-lime-83))}
.cb-card button.cb-btn,.cb-label button.cb-btn{font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--border-moss);background:var(--surface-bright);color:var(--text-moss);padding:.32rem .7rem;cursor:pointer;white-space:nowrap}
.cb-card button.cb-btn.primary,.cb-label button.cb-btn.primary{background:var(--c-lime-71);border-color:var(--c-lime-61);color:var(--text-inverse)}
.cb-card button.cb-btn.minor{background:var(--c-grey-94);border-color:var(--border-strong);color:var(--c-sand-39)}
.cb-card button.cb-btn.danger{border-color:var(--c-red-76);color:var(--c-red-50b)}
.cb-card button.cb-btn[disabled],.cb-card button.cb-btn[aria-disabled="true"]{opacity:.45;cursor:not-allowed}
.cb-round{width:38px;height:38px;border-radius:var(--radius-round);padding:0!important;font-size:var(--fs-lg)!important}
.cb-confirm{padding:var(--sp-8) var(--sp-9);font-size:var(--fs-base);color:var(--c-sand-35)}
.cb-confirm h3{margin:0 0 var(--sp-3);font-size:var(--fs-lg)}
.cb-confirm .row{display:flex;gap:var(--sp-4);justify-content:flex-end;margin-top:.7rem}
.cb-label{width:min(440px,94vw)}
.cb-label .cb-label-body{display:grid;grid-template-columns:96px 1fr;gap:.8rem;align-items:center;padding:var(--sp-4) .2rem}
.cb-label img{width:96px;height:auto}
.cb-label p{margin:0;font-size:var(--fs-lg);color:var(--c-sand-33)}
.cb-label .row{display:flex;justify-content:flex-end;margin-top:var(--sp-4)}
@media (max-width:420px){.cb-job{grid-template-columns:34px 1fr}.cb-job>div:last-child{grid-column:1/-1;justify-self:end}}
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function img(cls, size = 40) {
  const i = el('img', { src: itemIcon(cls), alt: '', width: size, height: size });
  i.onerror = () => {
    i.style.visibility = 'hidden';
  };
  return i;
}

function ensureCss() {
  if (document.getElementById('cb-css')) return;
  const style = document.createElement('style');
  style.id = 'cb-css';
  style.textContent = CSS;
  document.head.appendChild(style);
}

function ensurePanel(engine) {
  if (panel || typeof document === 'undefined') return panel;
  ensureCss();
  panel = el('div', { id: 'craftybot-panel', class: 'glitch-modal craftybot-panel' });
  panel.hidden = true;
  panel.innerHTML = `<div class="glitch-modal-card cb-card" role="dialog" aria-modal="true" aria-labelledby="cb-title">
    <div class="cb-head"><button type="button" class="cb-back" data-cb-back aria-label="Back" hidden>‹</button><span data-cb-icon></span><h2 id="cb-title" data-cb-title>Craftybot</h2>
    <button type="button" class="verb-menu-x" data-cb-close aria-label="Close">×</button></div>
    <p class="cb-where" data-cb-where hidden></p>
    <div class="cb-active" data-cb-active hidden></div>
    <div class="cb-body" data-cb-body></div>
    <div data-cb-tail></div>
    <div class="cb-foot" data-cb-foot></div>
  </div>`;
  const host = document.getElementById('make-panel')?.parentElement || document.body;
  host.appendChild(panel);
  panel.addEventListener('click', (e) => {
    if (e.target === panel || e.target.closest('[data-cb-close]')) closePanel(engine);
    else if (e.target.closest('[data-cb-back]')) back(engine);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      e.stopPropagation();
      if (panelState.confirm) {
        panelState.confirm = null;
        renderPanel(engine, true);
      } else closePanel(engine);
    }
  }, true);
  return panel;
}

function click(engine, ok = true) {
  engine.playSound?.(ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.5 });
}

function openPanel(engine) {
  if (!ensurePanel(engine)) return;
  // craftybot verb handler: craftSequenceRebuildAll on the next update.
  act(engine, (world) => rebuildAll(bot, world));
  panelState = { view: 'jobs', tool: null, item: null, qty: 1, editing: false, confirm: null, search: '', scrollTop: 0 };
  panel.hidden = false;
  renderPanel(engine, true);
  publish(engine);
}

function closePanel(engine) {
  if (panel) panel.hidden = true;
  if (panelState.editing && panelState.item) {
    // CraftyJobDetailsUI onStageClick: leaving the quantity picker releases the lock.
    act(engine, (world) => setLocked(bot, panelState.item, false));
  }
  panelState.view = 'closed';
  publish(engine);
}

function back(engine) {
  click(engine);
  if (panelState.view === 'details' && panelState.tool) panelState.view = 'recipes';
  else if (panelState.view === 'recipes') panelState.view = 'tools';
  else {
    panelState.view = 'jobs';
    panelState.tool = null;
  }
  if (panelState.editing && panelState.item) act(engine, () => setLocked(bot, panelState.item, false));
  panelState.editing = false;
  panelState.confirm = null;
  renderPanel(engine, true);
}

/** The recipes the client lists: known, not furniture, not a machine recipe, with a Craftybot spec. */
function menuRecipes(engine) {
  const learned = engine.learnedSkills || [];
  const done = engine.questState?.completed || [];
  const ach = engine.unlockedAchievements || [];
  return listRecipes().filter((r) => {
    const out = r.outputs?.[0]?.classTsid;
    if (!out || !craftybotSpec(out)?.ingredients) return false;
    if (out.startsWith('furniture_') || out.startsWith('bag_furniture_')) return false;
    if (r.fuel || (r.inputs || []).some((i) => i.classTsid === 'fuel_cell')) return false;
    if (!recipeKnown(r, done, engine.query?.('keptRecipes'))) return false;
    // can_make: the recipe is learnt (its skills known); transmogrification is known to everyone.
    const transmog = MAKING_TOOL_SKILLS[r.tool]?.makingType === 'transmogrification';
    const skills = [...new Set([...(r.skill ? [r.skill] : []), ...(r.skills || [])])];
    if (!transmog && skills.some((s) => !learned.includes(s))) return false;
    if ((r.achievements || []).some((a) => !ach.includes(a))) return false;
    return true;
  });
}

/** What the panel shows, for renderPanel's skip-if-unchanged check. */
function panelKey(engine, v = craftybotView(bot, labelFor)) {
  return JSON.stringify([panelState, v, bot.fuel, countItem(engine.inv, 'fuel_cell'), bot.where]);
}

function renderPanel(engine, force = false) {
  if (!panel || panel.hidden) return;
  // Never rebuild under someone typing in the search or quantity box.
  if (!force && panel.contains(document.activeElement) && document.activeElement?.tagName === 'INPUT') return;
  const v = craftybotView(bot, labelFor);
  const key = panelKey(engine, v);
  if (!force && key === lastPanelKey) return;
  lastPanelKey = key;
  const q = (s) => panel.querySelector(s);
  const body = q('[data-cb-body]');
  const scroll = body.scrollTop;
  body.replaceChildren();
  q('[data-cb-tail]').replaceChildren();
  q('[data-cb-back]').hidden = panelState.view === 'jobs';
  q('[data-cb-icon]').replaceChildren();
  const activeBox = q('[data-cb-active]');
  activeBox.replaceChildren();
  activeBox.hidden = true;
  // #753 (ours): where the bot looks, over the queue and a job's lines (their Missing counts read from there).
  const whereLine = q('[data-cb-where]');
  const looks = craftybotSourceLine(bot.where);
  whereLine.textContent = looks.text;
  whereLine.title = looks.title;
  whereLine.hidden = Boolean(panelState.confirm) || !(panelState.view === 'jobs' || panelState.view === 'details');
  if (panelState.confirm) {
    renderConfirm(engine, body);
  } else if (panelState.view === 'tools') {
    q('[data-cb-title]').textContent = 'Which tool?';
    renderTools(engine, body);
  } else if (panelState.view === 'recipes') {
    q('[data-cb-title]').textContent = 'Which recipe?';
    q('[data-cb-icon]').append(img(panelState.tool, 36));
    renderRecipes(engine, body);
  } else if (panelState.view === 'details') {
    q('[data-cb-title]').textContent = itemName(panelState.item, 1);
    q('[data-cb-icon]').append(img(panelState.item, 36));
    renderDetails(engine, body, v);
  } else {
    q('[data-cb-title]').textContent = 'Craftybot';
    const active = v.jobs.find((j) => j.status.is_active);
    if (active) {
      activeBox.hidden = false;
      activeBox.append(jobRow(engine, active, true));
    }
    renderJobs(engine, body, v);
  }
  renderFooter(engine, q('[data-cb-foot]'), v);
  if (!force || panelState.view === 'jobs') body.scrollTop = scroll;
  publish(engine);
}

function jobRow(engine, job, isActive = false) {
  const cls = job.item_class;
  const row = el('div', { class: `cb-job${job.status.is_complete ? ' is-complete' : ''}${job.craftable_count === 0 && !job.status.is_complete ? ' is-missing' : ''}${isActive ? ' is-active' : ''}`, dataset: { cbJob: cls } });
  const text = el('div');
  const name = el('div', { class: 'cb-name' });
  const b = el('b', {}, `${job.done}/${job.total} `);
  name.append(b, document.createTextNode(job.total > 1 ? labelFor(cls).plural : labelFor(cls).single));
  text.append(name);
  let status = '';
  let cls2 = '';
  if (isActive) status = activeLine(job, labelFor);
  if (job.status.is_complete) {
    status = 'Job Complete!';
    cls2 = 'cb-st-complete';
  } else if (job.status.is_halted) {
    // #1143: say it waits for fuel, and how much the next step needs.
    status = job.fuel_need > 0 ? job.status.txt : 'Job Halted!';
    cls2 = 'cb-st-missing';
  } else if (job.craftable_count === 0 && !isActive) {
    status = 'Missing Ingredient(s)';
    cls2 = 'cb-st-missing';
  }
  if (status) text.append(el('small', { class: cls2 }, status));
  const acts = el('div');
  if (job.done) {
    const c = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbCollect: cls } }, `Collect ${job.done}`);
    c.addEventListener('click', (e) => {
      e.stopPropagation();
      click(engine);
      requestRemove(engine, cls, job.done);
    });
    acts.append(c);
  } else if (!isActive) {
    const r = el('button', { type: 'button', class: 'cb-btn danger', title: 'Remove job', 'aria-label': 'Remove job', dataset: { cbRemove: cls } }, '×');
    r.addEventListener('click', (e) => {
      e.stopPropagation();
      click(engine);
      requestRemove(engine, cls, job.total);
    });
    acts.append(r);
  }
  row.append(img(cls), text, acts);
  row.addEventListener('click', () => {
    click(engine);
    showDetails(engine, cls);
  });
  return row;
}

function renderJobs(engine, body, v) {
  const list = v.jobs.filter((j) => !j.status.is_active);
  if (!v.jobs.length) {
    const p = el('p', { class: 'cb-empty' });
    p.append(document.createTextNode(CRAFTYBOT_COPY.noQueue), el('br'), el('br'), el('b', {}, CRAFTYBOT_COPY.noQueueCta));
    body.append(p);
  }
  for (const job of list) body.append(jobRow(engine, job));
  const cta = el('div', { class: 'cb-cta' });
  const add = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbAdd: '1' } }, v.jobs.length ? '+ Add another job' : 'Start Crafting');
  add.addEventListener('click', () => {
    click(engine);
    panelState.view = 'tools';
    panelState.search = '';
    renderPanel(engine, true);
  });
  cta.append(add);
  body.append(cta);
}

function searchBox(engine, body, onPick) {
  const wrap = el('div', { class: 'cb-search' });
  const input = el('input', { type: 'search', placeholder: 'Search recipes', 'aria-label': 'Search recipes', value: panelState.search || '' });
  wrap.append(input);
  body.append(wrap);
  const results = el('div');
  body.append(results);
  const run = () => {
    panelState.search = input.value;
    results.replaceChildren();
    const s = input.value.trim().toLowerCase();
    if (!s) return;
    // WorldModel.searchRecipes: names starting with the text first, then names containing it.
    const all = menuRecipes(engine);
    const starts = all.filter((r) => r.name.toLowerCase().startsWith(s)).sort((a, b) => a.name.localeCompare(b.name));
    const contains = all.filter((r) => !starts.includes(r) && r.name.toLowerCase().includes(s)).sort((a, b) => a.name.localeCompare(b.name));
    const box = el('div', { class: 'cb-recipes' });
    for (const r of [...starts, ...contains].slice(0, 30)) box.append(recipeRow(engine, r));
    results.append(box);
  };
  input.addEventListener('input', run);
  run();
  return results;
}

function recipeRow(engine, r) {
  const out = r.outputs[0].classTsid;
  const row = el('div', { class: 'cb-recipe', dataset: { cbRecipe: out } });
  row.append(img(out, 36), el('span', {}, labelFor(out).single));
  row.addEventListener('click', () => {
    click(engine);
    showDetails(engine, out);
  });
  return row;
}

function renderTools(engine, body) {
  searchBox(engine, body);
  const byTool = new Map();
  for (const r of menuRecipes(engine)) byTool.set(r.tool, (byTool.get(r.tool) || 0) + 1);
  const tools = [...byTool.keys()].sort((a, b) => labelFor(a).single.localeCompare(labelFor(b).single));
  for (const t of tools) {
    const row = el('div', { class: 'cb-tool', dataset: { cbTool: t } });
    const n = byTool.get(t);
    row.append(img(t, 36), el('span', {}, labelFor(t).single), el('small', {}, `(${n}${n !== 1 ? ' Recipes' : ' Recipe'})`));
    row.addEventListener('click', () => {
      click(engine);
      panelState.view = 'recipes';
      panelState.tool = t;
      renderPanel(engine, true);
    });
    body.append(row);
  }
}

function renderRecipes(engine, body) {
  searchBox(engine, body);
  const box = el('div', { class: 'cb-recipes' });
  const list = menuRecipes(engine).filter((r) => r.tool === panelState.tool).sort((a, b) => a.name.localeCompare(b.name));
  for (const r of list) box.append(recipeRow(engine, r));
  body.append(box);
}

function showDetails(engine, cls) {
  panelState.view = 'details';
  panelState.item = cls;
  panelState.editing = false;
  const job = bot.queue.find((r) => r.item === cls);
  panelState.qty = job ? Math.max(job.count, 1) : 1;
  renderPanel(engine, true);
}

/** CraftyComponentUI.setText: "Fetch 9 Cherries (Missing 3)", "Craft 3 Apples", a tool icon on craft steps. */
function componentRow(c) {
  const missing = (c.status === 'missing' || c.status === 'halted') && !c.can_start;
  const row = el('div', { class: `cb-comp is-${missing ? 'missing' : c.status}`, title: c.status_txt || '' });
  const ico = el('span', { class: 'ico' });
  for (const cls of c.item_classes) ico.append(img(String(cls).split('|')[0], 30));
  if (c.tool_class) ico.append(img(String(c.tool_class).split('|')[0], 30));
  const text = el('div');
  text.append(document.createTextNode(c.type === 'fetch' ? 'Fetch ' : 'Craft '));
  c.item_classes.forEach((cls, k) => {
    const chunks = String(cls).split('|');
    const l = labelFor(chunks[0]);
    const n = Number(c.counts[k]) || 0;
    if (n > 1) text.append(el('b', {}, n.toLocaleString()), document.createTextNode(' '));
    let name;
    if (n > 1 || c.status === 'complete') name = n !== 1 ? l.plural : l.single;
    else if (n === 1) name = l.single;
    else name = l.plural;
    text.append(document.createTextNode(name + (chunks.length > 1 ? ' of some sort' : '')));
    const miss = Number(c.counts_missing?.[k]) || 0;
    if (miss > 0) text.append(el('span', { class: 'miss' }, ` (Missing\u00a0${miss.toLocaleString()})`));
    if (k < c.item_classes.length - 1) text.append(document.createTextNode(', '));
  });
  if (!c.can_start && !(Number(c.counts_missing?.[0]) > 0)) row.style.opacity = '0.55';
  row.append(ico, text);
  return row;
}

function renderDetails(engine, body, v) {
  const cls = panelState.item;
  const job = v.jobs.find((j) => j.item_class === cls) || null;
  const world = makeWorld(engine);
  const qtyMode = !job || panelState.editing;
  const qty = pickedQty();
  const cost = qtyMode ? costCheck(world, cls, qty) : null;
  const head = el('div', { class: `cb-dhead${job?.status.is_complete ? ' is-complete' : ''}` });
  if (qtyMode) {
    const max = Math.min(v.jobs_max - v.jobs_count + (job ? job.total : 0), CRAFTYBOT.MAX_QUANTITY);
    const min = job ? Math.max(job.done, 1) : 1;
    const wrap = el('div');
    const picker = el('div', { class: 'cb-qty' });
    const minus = el('button', { type: 'button', class: 'minus', 'aria-label': 'Fewer' }, '−');
    const input = el('input', { type: 'number', min: String(min), max: String(Math.max(min, max)), value: String(qty), 'aria-label': 'How many?', dataset: { cbQty: '1' } });
    const plus = el('button', { type: 'button', class: 'plus', 'aria-label': 'More' }, '+');
    const hi = Math.max(min, max);
    const setQty = (n) => {
      panelState.qty = Math.max(min, Math.min(hi, Math.floor(Number(n) || min)));
      renderPanel(engine, true);
    };
    minus.addEventListener('click', () => setQty(panelState.qty - 1));
    plus.addEventListener('click', () => setQty(panelState.qty + 1));
    // As you type (ticket 92's count fields, js/ui/count-chooser.js typedCount): the fuel, the status
    // and the ingredient lines follow the count in place, so the field keeps its focus and caret; an
    // empty or unfinished field waits. Leaving the field redraws only when it shows something else.
    let previewed = null;
    input.addEventListener('input', () => {
      const n = typedCount(input.value, hi, min);
      if (n == null) return;
      previewed = n;
      panelState.qty = n;
      showQtyParts(engine, body, cls, n);
    });
    input.addEventListener('change', () => {
      const n = countFromField(input.value, hi, min);
      if (n === previewed && String(input.value).trim() === String(n)) return;
      setQty(n);
    });
    picker.append(minus, input, plus);
    wrap.append(picker, el('div', { class: 'cb-fuel-use', dataset: { cbFuelUse: '1' } }, `Uses: ${cost ? cost.fuel_cost : 0} Fuel`));
    head.append(wrap, el('span', { class: 'cb-spacer' }));
    if (!job) {
      const add = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbQueue: cls } }, '+ Add to Queue');
      const full = v.jobs_count >= v.jobs_max;
      // #904 (R60): a tap on a full queue's Add says why (it was a hover tooltip only).
      if (full) markOff(add, CRAFTYBOT_COPY.queueFull);
      add.addEventListener('click', () => {
        click(engine, !add.disabled);
        if (add.disabled) return;
        addJob(engine, cls, pickedQty());
      });
      head.append(add);
    } else {
      const ok = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbSet: cls } }, 'Done');
      ok.addEventListener('click', () => {
        click(engine);
        // onStageClick: unlock, then shrink (remove) or grow (add) to the picked total.
        const total = pickedQty();
        panelState.editing = false;
        act(engine, (w) => setLocked(bot, cls, false));
        if (job.total > total) requestRemove(engine, cls, job.total - total);
        else addJob(engine, cls, total);
      });
      head.append(ok);
    }
  } else if (job.status.is_complete) {
    head.append(el('b', { class: 'cb-st-complete' }, 'Job Complete!'));
  } else {
    const count = el('div', { class: 'cb-count' });
    const b = el('b', { class: job.status.is_halted ? 'halted' : '' }, String(job.total - job.done));
    count.append(b, document.createTextNode(`/${job.total}`), el('br'), document.createTextNode('Remaining '));
    const edit = el('button', { type: 'button', class: 'cb-btn minor', title: 'Edit', dataset: { cbEdit: cls } }, 'Edit');
    edit.addEventListener('click', () => {
      click(engine);
      panelState.editing = true;
      panelState.qty = Math.max(job.total, 1);
      act(engine, () => setLocked(bot, cls, true));
    });
    count.append(edit);
    head.append(count, el('span', { class: 'cb-spacer' }));
    const remove = el('button', { type: 'button', class: 'cb-btn danger cb-round', title: 'Remove', 'aria-label': 'Remove', dataset: { cbRemoveJob: cls } }, '🗑');
    remove.textContent = '✕';
    remove.addEventListener('click', () => {
      click(engine);
      requestRemove(engine, cls, job.total);
    });
    const paused = job.status.is_paused;
    const pause = el('button', { type: 'button', class: `cb-btn cb-round ${paused ? 'primary' : 'minor'}`, title: paused ? 'Resume' : 'Pause', 'aria-label': paused ? 'Resume' : 'Pause', dataset: { cbPause: cls } }, paused ? '▶' : '❚❚');
    pause.addEventListener('click', () => {
      click(engine);
      act(engine, (w) => setPaused(bot, w, cls, !paused));
    });
    head.append(remove, pause);
  }
  body.append(head);
  const status = el('div', { class: `cb-status${job?.status.is_halted && !job.status.is_complete ? ' is-halted' : ''}`, dataset: { cbStatus: '1' } });
  status.textContent = job && !panelState.editing ? String(job.status.txt || CRAFTYBOT_COPY.defaultStatus) : qtyStatus(qty);
  body.append(status);
  appendComponents(engine, body, job && !panelState.editing ? job.components : cost?.components || [], world);
  const tail = panel.querySelector('[data-cb-tail]');
  if (job && (job.status.is_complete || job.done > 0)) {
    const done = el('div', { class: 'cb-done' });
    const l = labelFor(cls);
    const p = el('p');
    if (job.status.is_complete) p.append(document.createTextNode("I've made all of the "), el('b', {}, l.plural));
    else {
      p.append(document.createTextNode("I've crafted "), el('b', {}, `${job.done} ${job.done !== 1 ? l.plural : l.single}`), document.createTextNode(' so far'));
    }
    const c = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbCollect: cls } }, `Collect ${job.done} ${job.done !== 1 ? l.plural : l.single}`);
    c.addEventListener('click', () => {
      click(engine);
      requestRemove(engine, cls, job.done);
    });
    done.append(p, c);
    tail.append(done);
  }
}

/** The quantity picked (renderDetails' qty, read when a button is pressed: typing changes it in place). */
const pickedQty = () => Math.max(1, Math.min(CRAFTYBOT.MAX_QUANTITY, panelState.qty || 1));
const qtyStatus = (qty) => `To make ${qty > 1 ? 'these' : 'this'} I'll need to...`;

/** The ingredient lines, then Job Halted! when one is halted (CraftyComponentUI, CraftyJobDetailsUI). */
function appendComponents(engine, body, comps, world) {
  let halted = null;
  for (const c of comps) {
    body.append(componentRow(c));
    if (c.status === 'halted') halted = c.status_txt;
  }
  if (halted) {
    const h = el('div', { class: 'cb-halted' });
    h.append(el('b', {}, 'Job Halted!'), document.createTextNode(halted));
    if (canAutoRefuel(bot, world)) {
      const a = el('a', {}, ' Add More');
      a.style.cursor = 'pointer';
      a.addEventListener('click', () => refuelFromLocation(engine));
      h.append(a);
    }
    body.append(h);
  }
}

/**
 * The quantity picker's count as it is typed: the fuel it uses, the status line and the ingredient
 * lines below it, redrawn without the picker (renderDetails draws the same from panelState.qty).
 */
function showQtyParts(engine, body, cls, qty) {
  const world = makeWorld(engine);
  const cost = costCheck(world, cls, qty);
  const fuel = body.querySelector('[data-cb-fuel-use]');
  if (fuel) fuel.textContent = `Uses: ${cost ? cost.fuel_cost : 0} Fuel`;
  const status = body.querySelector('[data-cb-status]');
  if (status) {
    status.textContent = qtyStatus(qty);
    while (status.nextSibling) status.nextSibling.remove();
    appendComponents(engine, body, cost?.components || [], world);
  }
  // Drawn as it stands: the panel's own refresh has nothing new to rebuild under a press.
  lastPanelKey = panelKey(engine);
}

function renderConfirm(engine, body) {
  const c = panelState.confirm;
  const box = el('div', { class: 'cb-confirm' });
  box.append(el('h3', {}, 'Are you sure?'), el('p', {}, c.text));
  const row = el('div', { class: 'row' });
  const no = el('button', { type: 'button', class: 'cb-btn minor', dataset: { cbConfirm: 'no' } }, 'Nevermind');
  const yes = el('button', { type: 'button', class: 'cb-btn primary', dataset: { cbConfirm: 'yes' } }, 'Yes, go ahead!');
  no.addEventListener('click', () => {
    click(engine);
    panelState.confirm = null;
    renderPanel(engine, true);
  });
  yes.addEventListener('click', () => {
    click(engine);
    const { cls, count } = c;
    panelState.confirm = null;
    doRemove(engine, cls, count);
  });
  row.append(no, yes);
  box.append(row);
  body.append(box);
}

function renderFooter(engine, foot, v) {
  foot.replaceChildren();
  const crystals = el('div', { class: 'cb-crystals', title: CRAFTYBOT_COPY.crystalsTip, 'aria-label': `${v.crystal_count} of ${v.crystal_max} crystals` });
  for (let i = 0; i < v.crystal_max; i += 1) crystals.append(el('i', { class: i < v.crystal_count ? 'on' : '' }));
  const queue = el('span', { class: 'cb-queue' });
  queue.append(el('b', {}, 'Queue Size: '), document.createTextNode(`${v.jobs_count}/${v.jobs_max}`));
  const fuel = el('div', { class: 'cb-fuel' });
  const label = el('span', {}, 'Fuel');
  if (canAutoRefuel(bot, makeWorld(engine))) {
    label.append(document.createTextNode(' - '));
    const a = el('a', { dataset: { cbRefuel: '1' } }, 'Add More');
    a.addEventListener('click', () => refuelFromLocation(engine));
    label.append(a);
  }
  const bar = el('div', { class: 'cb-bar' });
  const fill = el('i');
  fill.style.width = `${Math.round((v.fuel_count / v.fuel_max) * 100)}%`;
  bar.append(fill);
  fuel.append(label, bar, el('span', {}, `${v.fuel_count}/${v.fuel_max}`));
  foot.append(crystals, queue, fuel);
}

function refuelFromLocation(engine) {
  click(engine);
  act(engine, (world) => autoRefuel(bot, world));
}

function addJob(engine, cls, total) {
  const res = act(engine, (world) => setJobTotal(bot, world, cls, total));
  if (res == null) {
    engine.toast(CRAFTYBOT_COPY.queueFull);
    return;
  }
  // addStatus: a new job sends the dialog back to the queue.
  panelState.view = 'jobs';
  panelState.tool = null;
  panelState.editing = false;
  renderPanel(engine, true);
}

/** CraftyManager.removeJob: confirm when the job is running or the whole job goes. */
function requestRemove(engine, cls, count) {
  const v = craftybotView(bot, labelFor);
  const job = v.jobs.find((j) => j.item_class === cls);
  if (!job) return;
  if (job.status.is_active && count > job.done) panelState.confirm = { cls, count, text: CRAFTYBOT_COPY.removeActive };
  else if (job.total === count && !job.status.is_complete) panelState.confirm = { cls, count, text: CRAFTYBOT_COPY.removeAll };
  if (panelState.confirm) {
    renderPanel(engine, true);
    return;
  }
  doRemove(engine, cls, count);
}

function doRemove(engine, cls, count) {
  const given = act(engine, (world) => collectJob(bot, world, cls, count));
  if (given > 0) {
    engine.pushActivity(`The Crafty Bot handed over ${given} ${itemName(cls, given)}.`);
    engine.playSound?.('ITEM_PICKUP', { volume: 0.6 });
  }
  if (!bot.queue.find((r) => r.item === cls)) {
    panelState.view = 'jobs';
    panelState.tool = null;
  }
  renderPanel(engine, true);
}

/* ------------------------------------------------------------------ */
/* The box label (butler_box read_label_craftybot)                      */
/* ------------------------------------------------------------------ */

function openLabel(engine, onDone) {
  ensureCss();
  if (!label) {
    label = el('div', { id: 'craftybot-label', class: 'glitch-modal' });
    label.innerHTML = `<div class="glitch-modal-card cb-label" role="dialog" aria-modal="true" aria-labelledby="cb-label-title">
      <div class="glitch-modal-head"><h2 id="cb-label-title">${CRAFTYBOT_BOX.label}</h2><button type="button" class="verb-menu-x" data-cbl-close aria-label="Close">×</button></div>
      <div class="cb-label-body"><img src="${BOX_ART}" srcset="${BOX_ART} 1x, ${BOX_ART_3X} 3x" alt=""><p data-cbl-text></p></div>
      <div class="row"><button type="button" class="cb-btn primary" data-cbl-next></button></div></div>`;
    (document.getElementById('make-panel')?.parentElement || document.body).appendChild(label);
    label.addEventListener('click', (e) => {
      if (e.target === label || e.target.closest('[data-cbl-close]')) closeLabel(engine, false);
    });
  }
  let i = 0;
  const render = () => {
    const beat = CRAFTYBOT_BOX.beats[i];
    label.querySelector('[data-cbl-text]').textContent = beat.text;
    const next = label.querySelector('[data-cbl-next]');
    next.textContent = beat.response;
    next.onclick = () => {
      click(engine);
      i += 1;
      if (i >= CRAFTYBOT_BOX.beats.length) closeLabel(engine, true);
      else render();
    };
    label.dataset.beat = String(i);
  };
  label.hidden = false;
  render();
  publish(engine);
}

function closeLabel(engine, finished) {
  if (label) label.hidden = true;
  if (finished) {
    bot.boxRead = true;
    engine.save?.();
    if (view?.box?.target) view.box.target.subtitle = 'Open me!';
  }
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function publish(engine) {
  const v = specsReady ? craftybotView(bot, labelFor) : null;
  engine.setData('craftybotState', bot.owned ? (bot.where === 'pack' ? 'pack' : 'bot') : view?.box ? 'box' : 'none');
  engine.setData('craftybotWhere', bot.owned ? bot.where : '');
  engine.setData('craftybotFloor', bot.owned && bot.where === 'interior' ? String(botFloor()) : '');
  engine.setData('craftybotX', Math.round(bot.move ? moveX(bot, simNow || Date.now()) : bot.x));
  engine.setData('craftybotAnim', bot.anim);
  engine.setData('craftybotCraftState', bot.craftState);
  engine.setData('craftybotFuel', `${bot.fuel}/${CRAFTYBOT.MAX_FUEL}`);
  engine.setData('craftybotCrystals', `${bot.crystals}/${bot.slots}:${bot.crystalHp}`);
  engine.setData('craftybotQueue', v ? v.jobs.map((j) => `${j.item_class}:${j.done}/${j.total}:${j.status.txt}`).join(',') : '');
  engine.setData('craftybotQueueSize', v ? `${v.jobs_count}/${v.jobs_max}` : '');
  engine.setData('craftybotPanel', panel && !panel.hidden ? (panelState.confirm ? 'confirm' : panelState.view) : label && !label.hidden ? `label:${label.dataset.beat}` : 'closed');
  engine.setData('craftybotLast', lastMsg);
  engine.setData('craftybotBoxRead', bot.boxRead ? '1' : '0');
}

function demoSetup(engine) {
  const kind = String(engine.param('craftybotdemo') || '').toLowerCase();
  if (!kind || demo) return;
  demo = { kind };
  const inv = engine.inv;
  inv.cherry = Math.max(inv.cherry || 0, 12);
  inv.fruit_changing_machine = Math.max(inv.fruit_changing_machine || 0, 1);
  inv.fuel_cell = Math.max(inv.fuel_cell || 0, 2);
  inv.plain_crystal = Math.max(inv.plain_crystal || 0, 1);
  if (kind === 'box') {
    bot = createCraftybotState();
  } else {
    bot = createCraftybotState();
    const t = now(engine);
    // G253: the bot starts where the box opens it (location.js 128-156, player.js
    // createCraftybot): in the house, 124 px left of the yard rock.
    createBot(bot, boxX(engine), kind === 'pack' ? 'pack' : 'interior', t);
    bot.boxRead = true;
    if (kind === 'pack') addItem(inv, BOT, 1);
    else {
      // Cherries and the machine on the ground to the right of the bot (the yard, then the floor).
      const state = ownGroundState(engine);
      state.streets[HOME_INTERIOR_TSID] = (state.streets[HOME_INTERIOR_TSID] || []).filter((r) => !['cherry', 'fruit_changing_machine'].includes(r.classTsid));
      const drop = (cls, n, x) => state.streets[HOME_INTERIOR_TSID].push({ id: `world-item-${state.nextId++}`, streetTsid: HOME_INTERIOR_TSID, classTsid: cls, count: n, x, y: groundYAt(engine, x, 'interior'), droppedAt: Date.now() });
      drop('cherry', 12, bot.x + 260);
      drop('fruit_changing_machine', 1, bot.x + 420);
    }
    if (kind === 'fuel') bot.fuel = 6;
  }
  engine.refreshPack?.();
  engine.save?.();
  if (engine.param('craftybotautoplay')) autoplay = { phase: 'start', at: performance.now() + 1500, mode: String(engine.param('craftybotautoplay')) };
}

function autoplayStep(engine) {
  if (!autoplay || performance.now() < autoplay.at) return;
  const say = (s) => engine.setData('craftybotAutoplay', s);
  const later = (ms) => {
    autoplay.at = performance.now() + ms;
  };
  switch (autoplay.phase) {
    case 'start':
      if (!view) return later(300);
      if (!bot.owned) {
        readLabel(engine);
        autoplay.phase = 'label';
      } else autoplay.phase = 'queue';
      say(autoplay.phase);
      return later(800);
    case 'label': {
      const next = label?.querySelector('[data-cbl-next]');
      if (next && !label.hidden) {
        next.click();
        return later(500);
      }
      openBox(engine);
      autoplay.phase = 'opening';
      say('opening');
      return later(1500);
    }
    case 'opening': {
      if (!bot.owned) return later(300);
      // Drop the Cherries and the machine from the pack onto the floor, right of the bot.
      const state = ownGroundState(engine);
      const tsid = homeTsid(bot.where);
      state.streets[tsid] ||= [];
      for (const [cls, n, dx] of [['cherry', 9, 260], ['fruit_changing_machine', 1, 420]]) {
        if (countItem(engine.inv, cls) < n) continue;
        removeItem(engine.inv, cls, n);
        state.streets[tsid].push({ id: `world-item-${state.nextId++}`, streetTsid: tsid, classTsid: cls, count: n, x: bot.x + dx, y: groundYAt(engine, bot.x + dx), droppedAt: Date.now() });
      }
      engine.droppedItemsChanged?.();
      engine.refreshPack?.();
      autoplay.phase = 'queue';
      say('dropped');
      return later(1200);
    }
    case 'queue':
      if (!specsReady) return later(300);
      openPanel(engine);
      autoplay.phase = 'tools';
      say('panel');
      return later(700);
    case 'tools':
      panel.querySelector('[data-cb-add]')?.click();
      autoplay.phase = 'tool';
      return later(700);
    case 'tool':
      panel.querySelector('[data-cb-tool="fruit_changing_machine"]')?.click();
      autoplay.phase = 'recipe';
      return later(700);
    case 'recipe':
      panel.querySelector('[data-cb-recipe="apple"]')?.click();
      autoplay.phase = 'qty';
      return later(700);
    case 'qty': {
      const input = panel.querySelector('[data-cb-qty]');
      if (input) {
        input.value = '3';
        input.dispatchEvent(new Event('change'));
      }
      autoplay.phase = 'add';
      return later(700);
    }
    case 'add':
      panel.querySelector('[data-cb-queue="apple"]')?.click();
      autoplay.phase = 'wait';
      say('working');
      return later(1000);
    case 'wait': {
      const job = bot.queue.find((r) => r.item === 'apple');
      if (demo?.kind === 'fuel' && job?.halted) {
        say('halted');
        autoplay.phase = 'refuel';
        return later(1500);
      }
      if (!job || job.crafted < Math.min(job.count, 3)) return later(500);
      if (autoplay.mode === 'hold') {
        say('ready');
        autoplay = null;
        return;
      }
      autoplay.phase = 'collect';
      return later(800);
    }
    case 'refuel':
      if (autoplay.mode === 'hold') {
        autoplay = null;
        return;
      }
      refuel(engine);
      autoplay.phase = 'wait';
      say('refueled');
      return later(800);
    case 'collect': {
      const btn = panel.querySelector('[data-cb-collect="apple"]');
      if (btn) btn.click();
      autoplay.phase = 'done';
      return later(600);
    }
    case 'done':
      say('done');
      autoplay = null;
      return;
    default:
      autoplay = null;
  }
}

/* ------------------------------------------------------------------ */
/* Feature                                                             */
/* ------------------------------------------------------------------ */

export const craftybotFeature = {
  id: CRAFTYBOT_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    ensureItems();
    loadSpecs().then(() => {
      if (bot.owned) {
        const world = makeWorld(engine);
        rebuildAll(bot, world);
        step(engine);
      }
      publish(engine);
    });
    publish(engine);
  },

  save() {
    return serializeCraftybotState(bot);
  },

  /**
   * G1290 (#669): the bot in a whole-house picture of a floor nobody stands on (homes-feature
   * floorShotContainer), from its saved state: its clip's resting frame (a looping clip's first, a
   * finished one's last: folded asleep, sleepMode), at its x, on `groundY`, facing as it does.
   * Returns 1 when drawn, 0 when it stands elsewhere.
   */
  drawHomeShotBot(floor, layer, groundY, engine) {
    if (!bot.owned || bot.where !== 'interior' || botFloor() !== floor || !layer || !engine?.PIXI) return 0;
    const clip = bot.anim === 'craft' ? 'craftStart' : ANIM_CLIP[bot.anim] || (CLIPS[bot.anim] ? bot.anim : 'idle0');
    const frames = clipFrames(engine, clip);
    const spr = new engine.PIXI.Sprite(frames[CLIPS[clip].loop ? 0 : frames.length - 1]);
    spr.anchor.set(ANCHOR.x, ANCHOR.y);
    spr.scale.x = bot.dir === 'right' ? -1 : 1;
    spr.x = Math.round(bot.x);
    spr.y = groundY + 2;
    spr.zIndex = itemZ(BOT, 4);
    spr.label = 'shot-craftybot';
    layer.addChild(spr);
    return 1;
  },

  restore(slice) {
    bot = normalizeCraftybotState(slice || {});
    // The pack copy is the bot itself.
    realLast = 0;
    lastSig = null;
  },

  onStreetClear() {
    clearView();
  },

  /**
   * G226 (homes-feature shiftShownRoom): the house moved `dx` in that room's
   * world x (a back-yard or left street expansion), so a bot standing there
   * moves with it, as items keep their place beside the house in the source.
   */
  homeRoomShifted(room, dx, engine) {
    // Only the ground floor moves with the back yard; an upper floor starts at x 0.
    if (room === 'interior' && botFloor() > 0) return null;
    if (shiftBotX(bot, room, dx)) {
      lastSig = null;
      publish(engine);
    }
    return null;
  },

  onTick(dtMs, t, engine) {
    if (!engine.started) return;
    const room = currentRoom(engine);
    // A Door between floors keeps the street (RH_HOME_INT): a new floor draws its own view.
    if (room && view && view.room === room && view.floor !== currentFloor(engine)) {
      if (view.bot?.target) engine.unregister?.(view.bot.target);
      if (view.bot?.container && !view.bot.container.destroyed) view.bot.container.destroy({ children: true });
      clearView();
    }
    if (room && !view) {
      demoSetup(engine);
      spawnView(engine, room);
      publish(engine);
    }
    if (pendingOpenAt && performance.now() >= pendingOpenAt) finishOpen(engine);
    if (bot.owned && specsReady) {
      const clock = now(engine);
      if (performance.now() - lastSigAt > 1000) {
        lastSigAt = performance.now();
        checkSource(engine);
      }
      step(engine, clock);
      if (view?.bot) {
        syncAnim(engine, clock);
        if (view.bot.overlay && performance.now() > view.bot.overlayUntil) {
          view.bot.overlay.destroy({ children: true });
          view.bot.overlay = null;
        }
        // onPlayerCollision while asleep: peek.
        const p = engine.player;
        if (p && bot.craftState === 'sleep' && Math.abs(p.x - view.bot.container.x) < 70) {
          const world = makeWorld(engine);
          if (peek(bot, world)) publish(engine);
        }
      }
      if (performance.now() - lastPanelAt > 400) {
        lastPanelAt = performance.now();
        renderPanel(engine);
        publish(engine);
      }
    }
    autoplayStep(engine);
  },

  verbsFor(target, engine) {
    if (target.classId === BOX) {
      // butler_box.js: read label until it is read, then only open.
      return bot.boxRead
        ? [{ id: 'open', label: 'open', enabled: true, tooltip: 'Open the box', durationMs: 0 }]
        : [{ id: 'read_label', label: 'read label', enabled: true, tooltip: 'Read the label', durationMs: 0 }];
    }
    if (target.classId === BOT) return botVerbs(engine, false);
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target.classId === BOX) {
      if (verbId === 'read_label') readLabel(engine);
      else if (verbId === 'open') openBox(engine);
      return true;
    }
    if (target.classId === BOT) return runBotVerb(engine, verbId);
    return false;
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== BOT || bot.where !== 'pack') return [];
    return botVerbs(engine, true);
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== BOT) return false;
    return runBotVerb(engine, verbId);
  },

  /** game.js: the bot's menu has its own drop row, so the pack's general Drop row is left out. */
  packOwnDrop(classTsid) {
    return classTsid === BOT ? true : null;
  },

  /**
   * game.js dropPackItem / dropPackStackAt: any way of dropping the bot from the pack (a drag onto
   * the floor in Decoration Mode, `at` its world point) is the bot's own drop, with its own rule.
   */
  packDrop(classTsid, at, engine) {
    if (classTsid !== BOT) return null;
    const why = dropRefusal(engine);
    if (why) return { ok: false, reason: 'blocked', msg: why };
    if (!dropBot(engine, Number.isFinite(at?.x) ? at.x : null)) return { ok: false, reason: 'missing', msg: '' };
    return { ok: true, classTsid: BOT, count: 1, own: true };
  },

  /** QA / tests. */
  _state() {
    return { bot, view, panelState, specsReady };
  },
  _world(engine) {
    return makeWorld(engine);
  },
  _checkSource(engine) {
    checkSource(engine);
  },
  _menu(engine) {
    return menuRecipes(engine);
  },
};
