/**
 * I574 (ours): cook from your own Refrigerator on the floor you stand on (rules: js/making-larder.js).
 * I919 (ours): and make from your own Storage Display Boxes there, after the Refrigerator. A box that is for sale is
 * left alone, by this page's word and again by the site's (homes/crafty/take "unsold").
 * I1324 (ours): and last your cabinets there, only those with Use for making on, by both words again ("making").
 *
 * The Make window counts the pack and the Refrigerator together (js/making.js setMakingLarder). When Make is
 * pressed, what the pack is short of comes out of the Refrigerator into the pack first, for the whole batch, and
 * the making then runs from the pack as it always has. So food is only ever in one place, and a make that stops
 * early leaves what is left in the pack.
 *
 * Online each stack comes out through the site's own take (homes/crafty/take, the owner's storage take the Crafty
 * Bot uses): it locks the stored save, so food a key-holder took a moment ago is not there to take, and it puts the
 * food in the stored pack in the same write, so a reload in between finds it there. The same request twice settles
 * once (its op id). When the site can't be reached nothing moves and Make says so.
 *
 * Your own house's floors, your own Tower's and (I1277: the Refrigerators there too) every other home you own
 * (js/home-kinds.js ROOM_KINDS, each its own room): `place` is then that very home's name (js/home-rooms.js
 * placeName), and the site takes from that home alone. Never a home you visit, with its key or without.
 * Canvas: larderLast ("moved:<n>" | "refused:<why>").
 */
import { addItem, countItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { itemCount } from '../item-names.js?v=02574403';
import { cabinetTake, sdbCheckEmpty, sdbSelling, takeDisplayStack } from '../home-storage.js?v=a4a269bf';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { setMakingLarder } from '../making.js?v=22d3c370';
import { homeRoomNo, placeName, readPlaceName } from '../home-rooms.js?v=6bb87bd6';
import { ROOM_KINDS } from '../home-kinds.js?v=c82a73fb';
import { larderCounts, larderLine, larderPlan, larderShort } from '../making-larder.js?v=3c97146b';
import { homesFeature } from './homes-feature.js?v=d8f76b49';
import { takeStoredOnline } from './craftybot-feature.js?v=2f706d1e';

export const MAKING_LARDER_FEATURE_ID = 'making-larder';

export const LARDER_TEXT = Object.freeze({
  fridge: 'the Refrigerator',
  boxes: 'your display boxes',
  cabinets: 'your cabinets',
  took: (list, from) => `You took ${list} out of ${from}.`,
  noRoom: (from) => `Your pack needs room for what comes out of ${from}.`,
  changed: {
    fridge: 'The Refrigerator changed while you were cooking. Have another look.',
    boxes: 'A display box changed just now. Have another look.',
    cabinets: 'A cabinet changed just now. Have another look.',
  },
  offline: "What you keep at home can't be reached right now. Try again in a moment.",
  taking: (from) => `Taking what you need out of ${from}.`,
});

/** Where a stack stands: a key of LARDER_TEXT. */
const placeOf = (step) => (step.kind === 'sdb' ? 'boxes' : step.making ? 'cabinets' : 'fridge');

/** "the Refrigerator", "your display boxes", "your cabinets", or those of them the stacks named are in. */
function fromWords(steps) {
  return listed(['fridge', 'boxes', 'cabinets'].filter((k) => steps.some((s) => placeOf(s) === k)).map((k) => LARDER_TEXT[k]));
}

let engineRef = null;
let pulling = false;
let cache = { at: 0, counts: null };
/** I919: a box the site said holds fewer than its row shows: 'place:floor:pid' -> { row, site }, good while the row keeps that count. */
const told = new Map();
/** The site call and the wait for the save; tests put their own here. */
let siteTake = takeStoredOnline;
const saveStored = () => savedThrough(saveStore);
let stored = saveStored;

const listed = (parts) => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

function decorOf(at) {
  const st = homesFeature._state?.();
  if (!at) return null;
  if (at.place === 'tower') return st?.towerDecor?.[at.floor] || null;
  const home = readPlaceName(at.place);
  if (home) return st?.roomParts?.(home.kind, home.room)?.decor || null;
  return at.floor > 0 ? st?.floors?.upper?.[at.floor - 1] || null : st?.houseDecor || null;
}

/** The room of yours you stand in: { place: 'house' | 'tower', floor }, or { place: 'model:1', floor: 0 } in another home; null anywhere else. */
export function larderPlace(engine) {
  if (!engine?.homeContext?.()?.inHome) return null;
  const st = homesFeature._state?.();
  const scene = st?.scene;
  if (scene?.room !== 'interior' || scene.construction) return null;
  const kind = ROOM_KINDS.find((k) => scene[k]);
  const at = kind ? { place: placeName(kind, homeRoomNo(kind)), floor: 0 } : scene.tower != null ? { place: 'tower', floor: Number(scene.tower) } : { place: 'house', floor: Math.max(0, Math.floor(Number(scene.houseFloor) || 0)) };
  // The room on show is that floor's (or that home's) own, never a visit's.
  const decor = decorOf(at);
  return decor && decor === st.decor ? at : null;
}

const toldKey = (at, pid) => `${at.place}:${at.floor}:${pid}`;

/** How the rules read this room: which boxes are for sale, and what the site last said one holds. */
function reading(engine, at) {
  return {
    forSale: (piece) => engine.query?.('displayBoxForSale', piece, engine) ?? sdbSelling(piece),
    held: (piece) => {
      const t = at && told.get(toldKey(at, piece.id));
      return t && t.row === piece.display?.count ? t.site : null;
    },
  };
}

function countsNow(engine) {
  const t = Date.now();
  if (cache.counts && t - cache.at < 60 && t >= cache.at) return cache.counts;
  const at = larderPlace(engine);
  cache = { at: t, counts: larderCounts(decorOf(at), reading(engine, at)) };
  return cache.counts;
}
const forget = () => { cache = { at: 0, counts: null }; };

/** { fridge, boxes, cabinets? }: how many of a class are within reach here, for the player's own pack only. */
function nearby(inv, classTsid) {
  return (engineRef && inv === engineRef.inv && countsNow(engineRef)[classTsid]) || { fridge: 0, boxes: 0 };
}
function larderFor(inv, classTsid) {
  const n = nearby(inv, classTsid);
  return n.fridge + n.boxes + (n.cabinets || 0);
}

/** Whether the pack can carry all of it, each class after the one before. */
function packHolds(engine, short) {
  const trial = { ...engine.inv };
  for (const [cls, n] of Object.entries(short)) {
    const room = engine.query?.('packRoom', cls, n, { inv: trial });
    if (room != null && Math.floor(Number(room)) < n) return false;
    trial[cls] = (Number(trial[cls]) || 0) + n;
  }
  return true;
}

function say(engine, text, how) {
  engine.setData?.('larderLast', how);
  engine.toast?.(text, 3000);
}

/**
 * One stack out of the game's own Refrigerator, display box or cabinet and into the pack; how many. Only what the slot really held
 * moves: when it was taken out by hand while the site was asked, it is in the pack already and must not come twice.
 */
function moveHere(engine, at, step, n) {
  const piece = decorOf(at)?.placed?.find((p) => String(p.id) === String(step.pid));
  let got = 0;
  if (step.kind === 'sdb') {
    if (piece?.display?.classTsid === step.cls) {
      got = Math.min(n, Math.floor(Number(piece.display.count) || 0));
      takeDisplayStack(piece.display, got);
      piece.display.count -= got;
      sdbCheckEmpty(piece);
    }
  } else if (piece?.contents) got = cabinetTake(piece.contents, step.cls, n, { slot: step.slot }).taken;
  ensureItem(step.cls);
  if (got > 0) addItem(engine.inv, step.cls, got);
  return got;
}

function finish(engine, moved, steps) {
  forget();
  const parts = Object.entries(moved).filter(([, n]) => n > 0).map(([cls, n]) => itemCount(cls, n));
  if (!parts.length) return;
  engine.pushActivity?.(LARDER_TEXT.took(listed(parts), fromWords(steps)));
  engine.setData?.('larderLast', `moved:${Object.values(moved).reduce((a, b) => a + b, 0)}`);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.4 });
  engine.refreshPack?.();
  engine.updateHud?.();
  if (steps.some((s) => s.kind === 'sdb')) engine.query?.('displayBoxesUsed', engine);
  engine.save?.();
}

async function pullOnline(engine, at, plan, again) {
  const moved = {};
  const done = [];
  let why = '';
  let where = 'fridge';
  try {
    // What was just put away has to be in the stored save the site takes from.
    engine.save?.();
    if (!(await stored())) why = 'offline';
    for (const step of why ? [] : plan) {
      const res = await siteTake({ kind: step.kind, place: at.place, floor: at.floor, pid: step.pid, slot: step.slot, cls: step.cls, n: step.n, expectedCount: step.count, making: step.making });
      if (!res.ok) {
        why = res.why === 'offline' || res.why === 'unknown' ? 'offline' : 'changed';
        where = placeOf(step);
        if (step.kind === 'sdb') {
          const row = decorOf(at)?.placed?.find((p) => String(p.id) === String(step.pid))?.display?.count;
          // What was remembered may be what was refused: the box may have been filled again since.
          told.delete(toldKey(at, step.pid));
          if (res.why !== 'for_sale' && Number.isInteger(res.available) && row > res.available) told.set(toldKey(at, step.pid), { row, site: res.available });
          if (why === 'changed') engine.query?.('displayBoxesAsk', engine);
        }
        break;
      }
      done.push(step);
      moved[step.cls] = (moved[step.cls] || 0) + moveHere(engine, at, step, res.taken);
    }
  } catch {
    why ||= 'offline';
  } finally {
    pulling = false;
  }
  finish(engine, moved, done);
  if (why) say(engine, why === 'changed' ? LARDER_TEXT.changed[where] : LARDER_TEXT.offline, `refused:${why}`);
  else again();
}

export const makingLarderFeature = {
  id: MAKING_LARDER_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    setMakingLarder(larderFor);
  },

  onStreetEnter: forget,
  onSceneEnter: forget,

  /**
   * Make was pressed for `qty` of a recipe. null: the pack has it all now, go on. true: not now (the food is on
   * its way and `again` runs when it is in the pack, or it was refused and the player was told).
   */
  makingLarderPull(recipe, qty, again, engine) {
    if (pulling) return true;
    const at = larderPlace(engine);
    if (!at) return null;
    const short = larderShort(recipe, qty, (cls) => countItem(engine.inv, cls));
    if (!Object.keys(short).length) return null;
    const plan = larderPlan(decorOf(at), short, reading(engine, at));
    if (!plan) return null; // short of it anyway: the make's own refusal says of what
    if (!packHolds(engine, short)) {
      say(engine, LARDER_TEXT.noRoom(fromWords(plan)), 'refused:room');
      return true;
    }
    if (engine.mode === 'multiplayer') {
      pulling = true;
      engine.toast?.(LARDER_TEXT.taking(fromWords(plan)), 1500);
      pullOnline(engine, at, plan, again);
      return true;
    }
    const moved = {};
    for (const step of plan) {
      moved[step.cls] = (moved[step.cls] || 0) + moveHere(engine, at, step, step.n);
    }
    finish(engine, moved, plan);
    return null;
  },

  /** An ingredient row's line when the Refrigerator or a display box here holds some: { here, there, short }, else null. */
  makingLarderLine(classTsid, need, engine) {
    return larderLine(countItem(engine.inv, classTsid), nearby(engine.inv, classTsid), need);
  },

  _setSiteTake(fn, saved) { siteTake = fn || takeStoredOnline; stored = saved || saveStored; },
  _place: larderPlace,
  _reset() { pulling = false; told.clear(); forget(); },
};
