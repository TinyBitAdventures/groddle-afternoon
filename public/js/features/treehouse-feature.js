/**
 * The treehouse, solo test only (js/treehouse.js; Austin 2026-12-05: test it in solo, nothing to buy yet).
 *
 * - The slice: the treehouse you hold ({ v, held: { street, lot, style } }: a lot of Doon Way Treehouses),
 *   saved in a solo save only. An online page never reads it, writes it, draws a door or grants one.
 * - The quarter (js/treehouse-quarter.js; round 2, "Shouldn't it be up in the trees?"): Doon Way
 *   Treehouses, built by tools/build-treehouse-quarter.mjs into a file no street index lists. On a solo
 *   page that asks for a treehouse (a ?qa=treehouse link) or holds a test one, it is fetched and
 *   registered as a street (js/street-loader.js registerDraftStreets), and Doon Way gets a signpost to it
 *   (prepareStreet). Online: neither, and a trip to it goes to Doon Way (enterGate).
 * - Its lots: the hanging treehouses on their porches up in the pines, drawn as street doors are
 *   (js/door-view.js buildDoorSprite): yours plain ("Enter your treehouse": homes-feature enterTreehouse,
 *   the porch its way back, so Leave puts you out on it, a step from a drop to the forest floor), the
 *   rest with their For Sale boards (DoorView.as 228-232), a look and nothing to buy (no price, no
 *   familiar, no Realty).
 *
 * QA (solo; js/treehouse.js treehouseQaAsk): ?qa=treehouse grants the test treehouse (lot 1125) and stands
 * you on its porch; ?qa=treehouse-inside (and -furnished, its cabinet and trophy case set out) takes you
 * in; ?qa=treehouse-quarter (or -sale) stands you by Doon Way's signpost to the quarter, nothing granted;
 * ?qa=treehouse-clear takes it away (its furniture back in storage, what it held in a Moving Box:
 * homes-feature treehouseGiveBack). Canvas data: treehouseHeld, treehouseDoor ('owned' | 'sale' | ''),
 * treehouseQa, treehouseQuarter ('' | 'loading' | 'ready' | 'failed'), treehouseLots.
 */

import { loadDecoManifest } from '../street-render.js?v=79571c03';
import { DOOR_Z, buildDoorSprite } from '../door-view.js?v=4c7bccf8';
import { registerDraftStreets, isDraftStreet } from '../street-loader.js?v=27d96846';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import {
  TREEHOUSE_QUARTER,
  TREEHOUSE_TEXT,
  grantTestTreehouse,
  normalizeTreehouseSlice,
  treehouseQaAsk,
  treehouseSliceSave,
} from '../treehouse.js?v=466bd82b';
import { floorYAt, lotDoorSpot, lotLabelOf, quarterLot, treehouseQuarterSignpost } from '../treehouse-quarter.js?v=4da195d4';

export const TREEHOUSE_FEATURE_ID = 'treehouse';
const DOOR_CLASS = 'treehouse_door';
const SIGN_ID = 'signpost_treehouses';

let slice = normalizeTreehouseSlice(null);
let ask = null;
let qa = { stage: 'idle', at: 0 };
let views = []; // { sprite, target, lot, owned }
let generation = 0;
let quarter = { state: '', street: null, promise: null };

const online = (engine) => engine?.mode === 'multiplayer';
const body = (tsid) => String(tsid || '').slice(1);
const sameStreet = (a, b) => Boolean(a && b) && body(a) === body(b);
const isQuarter = (tsid) => sameStreet(tsid, TREEHOUSE_QUARTER.tsid);
const isParent = (tsid) => sameStreet(tsid, TREEHOUSE_QUARTER.parent);

/** Solo, and asked for (a treehouse QA link) or a test treehouse held: the quarter and its signpost exist. */
function open(engine) {
  return !online(engine) && Boolean(ask || slice.held);
}

function publish(engine) {
  engine?.setData?.('treehouseHeld', slice.held ? `${slice.held.street}:${slice.held.lot}:${slice.held.style}` : '');
  const mine = views.find((v) => v.owned);
  engine?.setData?.('treehouseDoor', mine ? 'owned' : views.length ? 'sale' : '');
  engine?.setData?.('treehouseLots', views.map((v) => `${v.lot}${v.owned ? '*' : ''}`).join(','));
  engine?.setData?.('treehouseQa', ask ? `${ask}:${qa.stage}` : '');
  engine?.setData?.('treehouseQuarter', quarter.state);
}

/**
 * Fetch and register Doon Way Treehouses (solo, open only); resolves true once it is a street. game.js
 * awaits it after the save is read, so a reload on the quarter comes back there. `fetchImpl` for tests.
 */
function loadQuarter(engine, { fetchImpl = fetchRetry, register = registerDraftStreets } = {}) {
  if (!open(engine)) return Promise.resolve(false);
  if (quarter.promise) return quarter.promise;
  quarter.state = 'loading';
  publish(engine);
  quarter.promise = (async () => {
    try {
      const res = await fetchImpl(TREEHOUSE_QUARTER.file);
      if (!res?.ok) throw new Error(`HTTP ${res?.status}`);
      const street = await res.json();
      if (online(engine)) throw new Error('online');
      register({ [TREEHOUSE_QUARTER.tsid]: { label: TREEHOUSE_QUARTER.label, hubId: TREEHOUSE_QUARTER.hubId, hubName: TREEHOUSE_QUARTER.hubName, reconstructed: true } }, { [TREEHOUSE_QUARTER.tsid]: street });
      quarter.street = street;
      quarter.state = 'ready';
      return true;
    } catch (err) {
      console.warn('[treehouse] quarter', err?.message || err);
      quarter.state = 'failed';
      quarter.promise = null;
      return false;
    } finally {
      publish(engine);
    }
  })();
  return quarter.promise;
}

const ready = () => quarter.state === 'ready' && quarter.street;

/** Where a trip to Doon Way by the quarter's signpost lands (screen px): the quarter's way back, as built. */
function parentArrive() {
  const a = quarter.street?.signposts?.[0]?.connects?.[0]?.arrive;
  return a ? { spawnX: a.x, spawnY: a.y } : { spawnX: TREEHOUSE_QUARTER.parentSignX + 90 + 3000, spawnY: 963 };
}

function clearViews(engine) {
  for (const v of views) {
    if (v.target) engine.unregister?.(v.target);
    if (v.sprite?.parent) v.sprite.parent.removeChild(v.sprite);
    if (v.sprite && !v.sprite.destroyed) v.sprite.destroy();
  }
  views = [];
}

/** The quarter's lots: yours plain, the rest for sale (solo only; the street online is never reached). */
async function drawLots(street, engine) {
  const mine = ++generation;
  clearViews(engine);
  if (online(engine) || !street?.treehouses || !isQuarter(street.tsid) || !street.bounds) return publish(engine);
  const available = await loadDecoManifest();
  if (mine !== generation || engine.street !== street) return;
  const B = street.bounds;
  for (const l of street.treehouses.lots) {
    const owned = Boolean(slice.held && slice.held.lot === l.lot);
    const door = { sprite: l.sprite, x: Math.round(l.x - B.l), y: Math.round(l.y - B.t), w: l.w, h: l.h, for_sale: !owned };
    const { sprite } = buildDoorSprite(engine.PIXI, door, available);
    // The house up its tree, its door near the porch: most of the art is the house you click.
    sprite._worldHitW = Math.round(l.w * 0.8);
    sprite._worldHitH = Math.round(l.h * 0.8);
    sprite.zIndex = DOOR_Z;
    sprite.label = owned ? 'treehouse-door' : 'treehouse-door-sale';
    engine.entityLayer.addChild(sprite);
    const target = engine.register({
      classId: DOOR_CLASS,
      featureId: TREEHOUSE_FEATURE_ID,
      label: owned ? TREEHOUSE_TEXT.houseName : lotLabelOf(l.lot),
      subtitle: owned ? TREEHOUSE_TEXT.enterTip : TREEHOUSE_TEXT.forSaleTip,
      sprite,
      state: { owned, lot: l.lot },
    });
    views.push({ sprite, target, lot: l.lot, owned, door: l.door });
  }
  publish(engine);
}

/** Through your treehouse's door (homes-feature enterTreehouse); false when it could not start. */
function enterTreehouse(engine) {
  const v = views.find((x) => x.owned);
  if (!v || online(engine)) return false;
  engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
  return engine.query?.('enterTreehouse', { street: TREEHOUSE_QUARTER.tsid, x: v.door.x, label: TREEHOUSE_QUARTER.label }, engine);
}

/** QA: to your porch on the quarter (a street trip to its spot). True once there with the lots drawn. */
function goToPorch(engine) {
  if (!ready()) return false;
  if (isQuarter(engine.street?.tsid)) return views.some((v) => v.owned);
  const spot = lotDoorSpot(quarter.street, slice.held?.lot);
  if (!spot) return false;
  engine.enter?.(TREEHOUSE_QUARTER.tsid, spot);
  return false;
}

/** QA: to Doon Way by the quarter's signpost. True once there. */
function goToSignpost(engine) {
  if (isParent(engine.street?.tsid)) return true;
  engine.enter?.(TREEHOUSE_QUARTER.parent, parentArrive());
  return false;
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
  if (engine.street) drawLots(engine.street, engine);
  return res;
}

/** The QA link's steps, one a frame once the game runs (grant, travel, in). */
function qaStep(engine, now) {
  if (!ask || qa.stage === 'done' || !engine.started || now < qa.at) return;
  // At home is not busy here: the travel step takes you out first.
  if (engine.busy?.({ ignoreHome: true }) || engine.acting?.()) return;
  if (ask === 'clear') {
    if (engine.query?.('treehouseHere', engine)) {
      // Out of the room before it goes (Back to world, to its porch).
      engine.homeTravel?.('return');
      qa = { stage: 'idle', at: now + 2500 };
      return;
    }
    clearTreehouse(engine);
    qa = { stage: 'done', at: 0 };
    return publish(engine);
  }
  if (qa.stage === 'idle') {
    if (ask !== 'quarter') {
      const res = grantTestTreehouse(slice);
      if (res.ok) {
        slice = res.slice;
        engine.save?.();
        engine.toast?.(TREEHOUSE_TEXT.granted, 3000);
      }
      // Glitch's treehouse came with its cabinet and trophy case: into furniture storage once (and set out in the room for -furnished).
      engine.query?.('treehouseFurnish', { place: ask === 'furnished' }, engine);
    }
    loadQuarter(engine);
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
    const there = ask === 'quarter' ? goToSignpost(engine) : goToPorch(engine);
    if (!there) {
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

  /** game.js, once the save is read and before the first street: the quarter registered when it is open. */
  bootStreets(engine, opts) {
    return loadQuarter(engine, opts);
  },

  /** Doon Way's signpost to the quarter (solo, open, the quarter registered); online never. */
  prepareStreet(street, engine) {
    if (!street || !isParent(street.tsid) || !open(engine) || !ready()) return;
    if ((street.signposts || []).some((s) => s.id === SIGN_ID)) return;
    street.signposts = [...(street.signposts || []), treehouseQuarterSignpost(street, quarter.street)];
  },

  /** A trip to the quarter where it is not open (online, or not registered): Doon Way by its signpost spot. */
  enterGate(tsid, engine) {
    if (!isQuarter(tsid)) return null;
    if (!online(engine) && ready() && isDraftStreet(TREEHOUSE_QUARTER.tsid)) return null;
    return { tsid: TREEHOUSE_QUARTER.parent, ...parentArrive() };
  },

  /** A reload saved on the quarter where it is not open: back on Doon Way by the signpost. */
  reloadLocation(loc, engine) {
    if (!loc || !isQuarter(loc.tsid)) return null;
    if (!online(engine) && ready()) return null;
    const a = parentArrive();
    return { tsid: TREEHOUSE_QUARTER.parent, x: a.spawnX, y: a.spawnY };
  },

  onStreetEnter(street, engine) {
    drawLots(street, engine);
  },

  onStreetClear(engine) {
    generation += 1;
    clearViews(engine);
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

  /**
   * Round 3: where a fall off your treehouse's back ledge lands (features/balcony-jump-feature.js, as an
   * apartment's tower street exit): the forest floor of Doon Way Treehouses under your lot, screen px
   * ({ tsid, label, x, y }), or null (online, the quarter not registered, nothing held).
   */
  treehouseJumpLanding(engine) {
    if (online(engine) || !ready() || !slice.held) return null;
    const street = quarter.street;
    const lot = quarterLot(street, slice.held.lot);
    if (!lot || !street.bounds) return null;
    const floors = (street.platforms || []).filter((p) => !String(p.id).startsWith('plat_treehouse_'));
    const y = floorYAt(floors, lot.x);
    if (y == null) return null;
    return { tsid: TREEHOUSE_QUARTER.tsid, label: TREEHOUSE_QUARTER.label, x: Math.round(lot.x - street.bounds.l), y: Math.round(y - street.bounds.t) };
  },

  /** homes-feature and game.js: the treehouse you hold ({ street, lot, style }), or null; online always null. */
  treehouseHeld(engine) {
    return online(engine) ? null : slice.held ? { ...slice.held } : null;
  },
};

/** Tests: the feature's state put back to a fresh load. */
export function resetTreehouseForTests() {
  slice = normalizeTreehouseSlice(null);
  ask = null;
  qa = { stage: 'idle', at: 0 };
  views = [];
  generation = 0;
  quarter = { state: '', street: null, promise: null };
}
