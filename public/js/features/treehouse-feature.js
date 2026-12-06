/**
 * The treehouse, solo test only (js/treehouse.js; Austin 2026-12-05: test it in solo, nothing to buy yet).
 *
 * - The slice: the treehouse you hold ({ v, held: { street, x, style } }), saved in a solo save only. An
 *   online page never reads it, writes it, draws the door or grants one (engine.mode).
 * - The door on its street (Doon Way, TREEHOUSE_SPOT): the Ground 01 treehouse drawn as a street door is
 *   (js/door-view.js buildDoorSprite): plain while it is yours, with its For Sale board while nobody's
 *   (DoorView.as 228-232; the board is drawn only for the QA view, ?qa=treehouse-sale). Yours: "Enter
 *   your treehouse" (homes-feature enterTreehouse: the trip home lands in the room, this street at the
 *   door its way back). Nobody's: a look, nothing to buy (no price, no familiar, no Realty).
 *
 * QA (solo; js/treehouse.js treehouseQaAsk): ?qa=treehouse grants the test treehouse and stands you at its
 * door on Doon Way; ?qa=treehouse-inside (and -furnished, its cabinet and trophy case set out) takes you in;
 * ?qa=treehouse-sale shows the door for sale; ?qa=treehouse-clear takes it away (its furniture back in
 * storage, what it held in a Moving Box: homes-feature treehouseGiveBack). Canvas data: treehouseHeld,
 * treehouseDoor ('owned' | 'sale' | ''), treehouseQa.
 */

import { loadDecoManifest } from '../street-render.js?v=79571c03';
import { DOOR_Z, buildDoorSprite } from '../door-view.js?v=4c7bccf8';
import { groundYAt } from '../quarter.js?v=066b6528';
import {
  TREEHOUSE_SPOT,
  TREEHOUSE_TEXT,
  grantTestTreehouse,
  normalizeTreehouseSlice,
  treehouseDoor,
  treehouseDoorArrivalX,
  treehouseQaAsk,
  treehouseSliceSave,
} from '../treehouse.js?v=a1fd301d';

export const TREEHOUSE_FEATURE_ID = 'treehouse';
const DOOR_CLASS = 'treehouse_door';

let slice = normalizeTreehouseSlice(null);
let ask = null;
let qa = { stage: 'idle', at: 0 };
let view = null; // { sprite, target, door, owned }
let generation = 0;

const online = (engine) => engine?.mode === 'multiplayer';
const sameStreet = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

function publish(engine) {
  engine?.setData?.('treehouseHeld', slice.held ? `${slice.held.street}:${slice.held.x}:${slice.held.style}` : '');
  engine?.setData?.('treehouseDoor', view ? (view.owned ? 'owned' : 'sale') : '');
  engine?.setData?.('treehouseQa', ask ? `${ask}:${qa.stage}` : '');
}

/** The door this street shows, if any: yours, or (the QA view) the test spot for sale. */
function doorHere(street, engine) {
  if (online(engine) || !street) return null;
  const held = slice.held && sameStreet(slice.held.street, street.tsid) ? slice.held : null;
  const sale = !held && ask === 'sale' && sameStreet(TREEHOUSE_SPOT.street, street.tsid) ? TREEHOUSE_SPOT : null;
  const at = held || sale;
  if (!at || !street.bounds) return null;
  const g = groundYAt(street.platforms, at.x);
  const door = treehouseDoor(at, { bounds: street.bounds, groundY: g == null ? null : g - street.bounds.t, forSale: !held });
  return door ? { door, owned: Boolean(held), at } : null;
}

function clearView(engine) {
  if (!view) return;
  if (view.target) engine.unregister?.(view.target);
  if (view.sprite?.parent) view.sprite.parent.removeChild(view.sprite);
  if (view.sprite && !view.sprite.destroyed) view.sprite.destroy();
  view = null;
}

async function drawDoor(street, engine) {
  const mine = ++generation;
  clearView(engine);
  const here = doorHere(street, engine);
  if (!here) return publish(engine);
  const available = await loadDecoManifest();
  if (mine !== generation || engine.street !== street) return;
  const { sprite } = buildDoorSprite(engine.PIXI, here.door, available);
  // The house's door, not the whole tree: what you click is the arch and its steps.
  sprite._worldHitW = Math.round(here.door.w * 0.42);
  sprite._worldHitH = Math.round(here.door.h * 0.62);
  sprite.zIndex = DOOR_Z;
  sprite.label = here.owned ? 'treehouse-door' : 'treehouse-door-sale';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: DOOR_CLASS,
    featureId: TREEHOUSE_FEATURE_ID,
    label: here.owned ? TREEHOUSE_TEXT.houseName : TREEHOUSE_TEXT.forSale,
    subtitle: here.owned ? TREEHOUSE_TEXT.enterTip : TREEHOUSE_TEXT.forSaleTip,
    sprite,
    state: { owned: here.owned },
  });
  view = { sprite, target, door: here.door, owned: here.owned, at: here.at };
  publish(engine);
}

/** Through your treehouse's door (homes-feature enterTreehouse); false when it could not start. */
function enterTreehouse(engine) {
  if (!view?.owned || online(engine)) return false;
  engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
  const street = engine.street;
  return engine.query?.('enterTreehouse', { street: street?.tsid, x: view.at.x, label: street?.label || TREEHOUSE_SPOT.streetLabel }, engine);
}

/** QA: to the door's street (a street trip; the door is drawn on arrival), then standing at it. */
function goToDoor(engine) {
  const at = slice.held || TREEHOUSE_SPOT;
  if (!sameStreet(engine.street?.tsid, at.street)) {
    engine.enter?.(at.street);
    return false;
  }
  if (!view) return false;
  const x = treehouseDoorArrivalX(view.door);
  if (engine.player && Number.isFinite(x)) {
    engine.player.x = x;
    // Just over the forest floor: the avatar settles onto it.
    engine.player.y = view.door.y - 40;
    engine.player.vx = 0;
    engine.player.vy = 0;
  }
  return true;
}

/** QA: take the test treehouse away (homes-feature treehouseGiveBack packs what it held first). */
function clearTreehouse(engine) {
  if (!slice.held) return { ok: true, nothing: true };
  const res = engine.query?.('treehouseGiveBack', engine) || { ok: true };
  if (!res.ok) {
    engine.toast?.(TREEHOUSE_TEXT.clearRefused, 4000);
    return res;
  }
  slice = { ...slice, held: null };
  engine.save?.();
  engine.toast?.(TREEHOUSE_TEXT.cleared, 3500);
  if (engine.street) drawDoor(engine.street, engine);
  return res;
}

/** The QA link's steps, one a frame once the game runs (grant, travel, in). */
function qaStep(engine, now) {
  if (!ask || qa.stage === 'done' || !engine.started || now < qa.at) return;
  // At home is not busy here: the travel step takes you out first.
  if (engine.busy?.({ ignoreHome: true }) || engine.acting?.()) return;
  if (ask === 'clear') {
    if (engine.query?.('treehouseHere', engine)) {
      // Out of the room before it goes (Back to world, to its door).
      engine.homeTravel?.('return');
      qa = { stage: 'idle', at: now + 2500 };
      return;
    }
    clearTreehouse(engine);
    qa = { stage: 'done', at: 0 };
    return publish(engine);
  }
  if (qa.stage === 'idle') {
    if (ask !== 'sale') {
      const res = grantTestTreehouse(slice);
      if (res.ok) {
        slice = res.slice;
        engine.save?.();
        engine.toast?.(TREEHOUSE_TEXT.granted, 3000);
      }
      // Glitch's treehouse came with its cabinet and trophy case: into furniture storage once (and set out in the room for -furnished).
      engine.query?.('treehouseFurnish', { place: ask === 'furnished' }, engine);
    }
    qa = { stage: 'travel', at: now + 300 };
    return publish(engine);
  }
  if (qa.stage === 'travel') {
    if (engine.homeContext?.().inHome) {
      // QA started at home: Back to world first, then the trip.
      engine.homeTravel?.('return');
      qa = { stage: 'travel', at: now + 2500 };
      return;
    }
    if (!goToDoor(engine)) {
      qa = { stage: 'travel', at: now + 1500 };
      return;
    }
    qa = { stage: ask === 'inside' || ask === 'furnished' ? 'enter' : 'done', at: now + 600 };
    return publish(engine);
  }
  if (qa.stage === 'enter') {
    enterTreehouse(engine);
    qa = { stage: 'done', at: 0 };
    publish(engine);
  }
}

export const treehouseFeature = {
  id: TREEHOUSE_FEATURE_ID,

  init(engine) {
    ask = treehouseQaAsk(engine?.param?.('qa'), engine?.mode);
    qa = { stage: 'idle', at: 0 };
    publish(engine);
  },

  /** Solo only: online nothing of it is kept (restore leaves it empty there). */
  save() {
    return treehouseSliceSave(slice);
  },

  restore(saved, engine) {
    slice = online(engine) ? normalizeTreehouseSlice(null) : normalizeTreehouseSlice(saved);
    publish(engine);
  },

  onStreetEnter(street, engine) {
    drawDoor(street, engine);
  },

  onStreetClear(engine) {
    generation += 1;
    clearView(engine);
  },

  onTick(_dtMs, now, engine) {
    qaStep(engine, now);
  },

  verbsFor(target, engine) {
    if (target?.classId !== DOOR_CLASS) return null;
    if (target.state?.owned && !online(engine)) {
      return [{ id: 'treehouse_enter', label: TREEHOUSE_TEXT.enterVerb, tooltip: TREEHOUSE_TEXT.enterTip, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 }];
    }
    return [{ id: 'treehouse_look', label: 'look', tooltip: TREEHOUSE_TEXT.forSaleTip, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== DOOR_CLASS) return false;
    if (verbId === 'treehouse_enter') {
      enterTreehouse(engine);
      return true;
    }
    if (verbId === 'treehouse_look') {
      engine.toast?.(TREEHOUSE_TEXT.emptyLine, 3000);
      return true;
    }
    return false;
  },

  /** homes-feature and game.js: the treehouse you hold ({ street, x, style }), or null; online always null. */
  treehouseHeld(engine) {
    return online(engine) ? null : slice.held ? { ...slice.held } : null;
  },
};

/** Tests: the feature's state put back to a fresh load. */
export function resetTreehouseForTests() {
  slice = normalizeTreehouseSlice(null);
  ask = null;
  qa = { stage: 'idle', at: 0 };
  view = null;
  generation = 0;
}
