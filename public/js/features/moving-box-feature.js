/**
 * The Moving Box (items/bag_moving_box.js; register G683 / audit row "Moving Box"): packed when you give
 * up an apartment (below). Rules and sources in js/old-house-storage.js.
 *
 * In Glitch, leaving a home packed what lay in it into boxes kept out of sight
 * (inc_pols.js pack_moving_boxes 1197-1291, bag_moving_box.js store 216-218), and walking into your own
 * home set them down 200 px left of the arrival point, the next one 200 further
 * (inc_houses.js houses_undo_moving_boxes 1262-1289, home.js playerEnterCallback 20-24). Unpack ("Open
 * 'er up", for the owner at home: verbs.unpack conditions 105-108) spread what a box held across the
 * floor around it and the box was gone (unpack 220-239, handler 129-140).
 *
 * The remake's one move that leaves things behind is giving up an apartment (js/apartment.js): its
 * furniture goes back into furniture storage, and what its cabinets and display boxes held and the
 * stacks on its floor are packed here (homes-feature apartmentGiveBack asks movingBoxPack). A Quarter
 * lot is a door to the home street (js/quarter.js), and giving one up keeps everything in the house.
 * Here: the slice keeps the packed boxes (systems.features['moving-box'].boxes; the site's ledger
 * counts what they hold, LedgerMath::holdings), each is drawn in your house's ground floor room the
 * next time you are in it, and Unpack sets its things down whole as floor stacks (engine.placeWorldStack,
 * the house's own: a bag with what it holds and its name, R63) and its furniture back in furniture storage (the remake keeps furniture there, not on
 * the floor). A box has no Pick up or Drop here (canGive no, canPickup the owner's: not needed while
 * the box only ever appears at home).
 *
 * QA (solo): &movingboxdemo=1 packs a box of a few things (once a save) for the next visit to your
 * house; canvas data movingBoxes (id:items:furniture), movingBoxLast. window.groddleMovingBox
 * { state, pack(spec), unpack(id) }.
 */

import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { INTERIOR } from '../home-decor.js?v=243ae09e';
import { textureFromUrl } from '../textures.js?v=0b52501e';
import { standOnFeet } from '../sprite-feet.js?v=0d7c81ca';
import { homesFeature } from './homes-feature.js?v=1544396c';
import {
  MOVING_BOX,
  MOVING_BOX_CLASS,
  OLD_STORAGE_TEXT as T,
  movingBoxSpots,
  normalizeMovingBox,
  packMovingBox,
  unpackSpots,
} from '../old-house-storage.js?v=76794552';

export const MOVING_BOX_ID = 'moving-box';
const BOX_CLASS = 'moving_box';
const ART = Object.freeze({ path: 'assets/sprites/world/bag_moving_box/1@3x.webp', w: 78, h: 84 });
const MAX_BOXES = 50;

let boxes = [];
let drawn = [];
let drawnKey = '';
let last = '';
let demoDone = false;
let seq = 0;

function nextId() {
  seq += 1;
  return `mb${Date.now().toString(36)}${seq}`;
}

/** Your own house's ground floor room (the one boxes come down in), or false. */
function inOwnRoom(engine) {
  if (!engine.homeContext?.()?.inHome) return false;
  const st = homesFeature._state?.();
  return st?.scene?.room === 'interior' && !st.scene.construction && Boolean(st.decor && st.decor === st.houseDecor);
}

function publish(engine) {
  engine.setData?.('movingBoxes', boxes.map((b) => `${b.id}:${b.items.length}:${Object.values(b.furniture).reduce((a, n) => a + n, 0)}`).join(';'));
  engine.setData?.('movingBoxLast', last);
}

function clearDrawn(engine) {
  for (const e of drawn) {
    if (e.target) engine.unregister?.(e.target);
    if (e.holder && !e.holder.destroyed) e.holder.destroy({ children: true });
  }
  drawn = [];
}

/**
 * Packs what a place held into boxes kept for the owner's next walk into their house
 * (pack_moving_boxes; js/old-house-storage.js packMovingBox). `trophies` go straight back to furniture
 * storage (inc_pols.js 200-210). Returns the boxes kept (giving up an apartment: see the header). The
 * house keeps at most MAX_BOXES: boxes past that are not made, so a give-up checks first with
 * `spec.dryRun` (the boxes that would be kept, nothing stored) and refuses when they don't hold
 * everything (homes-feature apartmentGiveBack, #873).
 */
export function packIntoMovingBoxes(engine, spec = {}) {
  const { boxes: made, trophies } = packMovingBox(spec);
  const kept = made.slice(0, Math.max(0, MAX_BOXES - boxes.length));
  if (spec.dryRun === true) return kept.map((b) => JSON.parse(JSON.stringify(b)));
  for (const b of kept) boxes.push({ id: nextId(), ...b });
  if (Object.keys(trophies).length) engine.query?.('homeStoreFurniture', trophies, engine);
  last = `packed:${kept.length}`;
  drawnKey = '';
  engine.save?.();
  publish(engine);
  return kept;
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer || !inOwnRoom(engine)) return;
  // houses_undo_moving_boxes: a box with no place yet goes down 200 px left of where you came in.
  const unplaced = boxes.filter((b) => !Number.isFinite(b.x));
  const spots = movingBoxSpots(engine.player?.x ?? 0, unplaced.length);
  const span = homesFeature.homeRoomSpan?.(engine) || { l: -Infinity, r: Infinity };
  unplaced.forEach((b, i) => {
    b.x = Math.max(span.l + ART.w / 2, Math.min(span.r - ART.w / 2, spots[i]));
  });
  if (unplaced.length) engine.save?.();
  for (const b of boxes) {
    const holder = new PIXI.Container();
    const spr = new PIXI.Sprite(textureFromUrl(ART.path));
    standOnFeet(spr, ART.path);
    spr.width = ART.w;
    spr.height = ART.h;
    holder.addChild(spr);
    holder.x = Math.round(b.x);
    holder.y = INTERIOR.floorY;
    holder.zIndex = 14;
    holder.label = `moving-box-${b.id}`;
    engine.entityLayer.addChild(holder);
    const target = engine.register?.({ classId: BOX_CLASS, featureId: MOVING_BOX_ID, label: b.label || MOVING_BOX.label, subtitle: T.boxDesc, sprite: holder, boxId: b.id, state: { itemClass: MOVING_BOX_CLASS } });
    drawn.push({ id: b.id, holder, target });
  }
}

function redraw(engine) {
  const key = `${inOwnRoom(engine) ? engine.streetTsid : ''}|${boxes.map((b) => `${b.id}:${b.x ?? ''}`).join(',')}`;
  if (key === drawnKey) return;
  drawnKey = key;
  draw(engine);
  publish(engine);
}

/**
 * verbs.unpack's handler: unpack (the things around it), then the box is gone. Each stack comes out
 * whole (R63, #873: unpack 220-239 set each itemstack down as it was): a bag with what it holds, its
 * name and sort, the way a bag dropped from the pack lies (engine.placeWorldStack, world-items
 * placeDroppedBag), on the room's walkable floor and not behind a piece drawn in front of you
 * (unpackSpots). A stack that can't be set down stays in the box, which stays until it is empty.
 */
export function unpackBox(engine, id) {
  const i = boxes.findIndex((b) => b.id === id);
  if (i < 0) return { ok: false, reason: 'gone' };
  if (!inOwnRoom(engine)) return { ok: false, reason: 'not_home', msg: T.unpackHome };
  const box = boxes[i];
  const span = homesFeature.homeRoomSpan?.(engine) || {};
  const hide = homesFeature.homeFrontSpans?.(engine) || [];
  // On screen: the camera's span of the room (a phone's view is narrower than the room).
  const cam = engine.camera;
  const view = Number.isFinite(cam?.x) && cam?.w > 0 ? { l: cam.x, r: cam.x + cam.w } : null;
  const spots = unpackSpots(box, { x: box.x ?? engine.player?.x ?? 0, l: span.l, r: span.r, hide, view });
  let n = 0;
  const kept = [];
  for (const s of spots) {
    const { x, ...stack } = s;
    const res = typeof engine.placeWorldStack === 'function' ? engine.placeWorldStack(stack, x, INTERIOR.floorY - 20) : { ok: false };
    if (res?.ok) n += 1;
    else kept.push(stack);
  }
  const furniture = engine.query?.('homeStoreFurniture', box.furniture, engine) || 0;
  if (kept.length) {
    box.items = kept;
    box.furniture = {};
  } else boxes.splice(i, 1);
  last = `unpacked:${id}:${n}:${furniture}${kept.length ? `:kept${kept.length}` : ''}`;
  engine.pushActivity?.(T.unpacked(n + furniture));
  drawnKey = '';
  engine.save?.();
  redraw(engine);
  return { ok: true, stacks: n, furniture, ...(kept.length ? { kept: kept.length } : {}) };
}

function demo(engine) {
  if (demoDone || engine.mode === 'multiplayer' || !engine.param?.('movingboxdemo')) return;
  demoDone = true;
  if (boxes.length) return;
  packIntoMovingBoxes(engine, {
    where: 'an old apartment',
    stacks: [{ classTsid: 'apple', count: 6 }, { classTsid: 'plank', count: 3 }, { classTsid: 'cherry', count: 12 }],
    pieces: [{ classTsid: 'bag_cabinet_crap_2_3', contents: [{ classTsid: 'grain', count: 4 }] }],
    animals: [{ classTsid: 'npc_chicken' }],
  });
}

export const movingBoxFeature = {
  id: MOVING_BOX_ID,

  init(engine) {
    exposeQA('groddleMovingBox', {
      get state() {
        return { boxes: boxes.map((b) => ({ ...b })), last };
      },
      pack: (spec) => packIntoMovingBoxes(engine, spec),
      unpack: (id) => unpackBox(engine, id || boxes[0]?.id),
    });
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
    demo(engine);
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
  },

  onTick(dtMs, now, engine) {
    if (boxes.length || drawn.length) redraw(engine);
  },

  verbsFor(target, engine) {
    if (target?.classId !== BOX_CLASS) return null;
    const home = inOwnRoom(engine);
    return [{ id: 'moving_box_unpack', label: T.unpack, tooltip: T.unpackTip, enabled: home, reason: home ? '' : T.unpackHome, primary: true, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== BOX_CLASS || verbId !== 'moving_box_unpack') return false;
    const res = unpackBox(engine, target.boxId);
    if (!res.ok && res.msg) engine.toast?.(res.msg, 2600);
    return true;
  },

  /**
   * homes-feature apartmentGiveBack: what an apartment given up held, packed for the house
   * ({ where, stacks, dryRun? }). Returns the boxes kept (with dryRun: the boxes that would be).
   */
  movingBoxPack(spec, engine) {
    return packIntoMovingBoxes(engine, { ...spec, where: spec?.where || '' });
  },

  /** #1094: the packed boxes' stacks of `classTsid` or holding something (features/gifts-feature.js reads the wrapped Gift Boxes' ids). */
  storedStacksOf(classTsid) {
    const cls = String(classTsid || '');
    return boxes.flatMap((b) => (Array.isArray(b?.items) ? b.items : []).filter((it) => it && (it.classTsid === cls || Array.isArray(it.contents))));
  },

  save() {
    return boxes.length ? { boxes: boxes.map((b) => ({ ...b })) } : undefined;
  },

  restore(slice) {
    boxes = (Array.isArray(slice?.boxes) ? slice.boxes : []).map(normalizeMovingBox).filter(Boolean).slice(0, MAX_BOXES);
    const seen = new Set();
    for (const b of boxes) {
      if (seen.has(b.id)) b.id = nextId();
      seen.add(b.id);
    }
    drawnKey = '';
  },
};

/** For tests. */
export function _movingBoxState() {
  return { boxes, drawn: drawn.length, last };
}

export function _resetMovingBox() {
  boxes = [];
  drawn = [];
  drawnKey = '';
  last = '';
  demoDone = false;
}
