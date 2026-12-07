/**
 * The Groddle Gazette in the world (ours; rules, spots and words in js/gazette.js; inventions: treehouse-gazette).
 *
 * - Today's copy lies on its street (gazetteSpot: the same street and spot for everyone in a world) until
 *   you pick yours up: Tiny Speck's note_hint art on the floor, "pick up" its one verb. Then it is gone
 *   for you, not for the others; tomorrow's lies somewhere else. One copy a player a day (the slice keeps
 *   the day you last picked one up, solo and online alike).
 * - In the pack a copy reads (js/note-view.js): its day's treehouse listing, each lot for sale or sold
 *   (online the realtime server's word, asked for as it opens: features/treehouse-feature.js), or, from an
 *   earlier day, marked stale. Its pack name says which (itemDisplayName).
 * - Recycle (idea I383) takes the chosen copy out of the pack, any day's, and gives nothing back; today's asks
 *   first (buying a treehouse takes it, and the day's pick-up is spent). It leaves as any pack change does
 *   (the chosen slot: bags-feature packTakeUnit; then the save, online the site's as a Drop off the shared
 *   ground), its day's tag with it.
 * - features/treehouse-feature.js asks gazetteToday before a lot is bought, and gazetteHint for the
 *   region to name when you have none; game.js asks loadingCardTip for the loading card's tip line.
 *
 * QA (local hosts; js/qa-gate.js): groddleGazette.spot() today's { tsid, x, y, hub, hubName, label },
 * groddleGazette.go() a trip to it, groddleGazette.give() a copy of today's into the pack (solo only).
 * Canvas data: gazetteSpot (tsid@x,y today), gazetteHere (1 while today's copy lies on this street for
 * you), gazetteDay (the day you last picked one up), gazetteCopies (the days of the copies in the pack).
 */

import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=a765eb41';
import { copyForVerb, copyTags, setCopyTag, takeToolCopy } from '../tools.js?v=ddaa9618';
import { openNoteView } from '../note-view.js?v=e6c257ae';
import { textureFromUrl } from '../textures.js?v=ea404052';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { loadStreetData } from '../street-loader.js?v=27d96846';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { LISTING_SEEDS, treehouseListing } from '../treehouse-listing.js?v=f908a955';
import { TREEHOUSE_QUARTER, treehouseBlockOf } from '../treehouse.js?v=f818bf6f';
import { GAZETTE_ART, GAZETTE_CLASS, GAZETTE_ITEM, GAZETTE_TEXT, gazetteDay, gazettePage, gazetteSpot, gazetteTagDay, hasTodaysGazette } from '../gazette.js?v=7e72487f';

export const GAZETTE_FEATURE_ID = 'gazette';
export const GAZETTE_SPOT_CLASS = 'groddle_gazette_spot';

/** How big the copy on the floor draws over its icon (47 x 37), so it can be seen from across a street. */
const SPOT_SCALE = 1.4;

let slice = { v: 1, day: null };
let view = null; // { sprite, target, day, tsid }
let checkedAt = 0;
let last = '';
let engineRef = null;

const multiplayer = (engine) => engine?.mode === 'multiplayer';
const body = (tsid) => String(tsid || '').slice(1);
const sameStreet = (a, b) => Boolean(a && b) && body(a) === body(b);
const seedOf = (engine) => (multiplayer(engine) ? LISTING_SEEDS.online : LISTING_SEEDS.solo);

function ensureItems() {
  ensureItem(GAZETTE_CLASS, { ...GAZETTE_ITEM });
}
ensureItems();

/** Today's spot in this world. */
export function todaysSpot(engine, now = Date.now()) {
  return gazetteSpot(gazetteDay(now), seedOf(engine));
}

/** The days of the copies in the pack, in pack order (null for a copy with none). */
function packDays(engine) {
  if (!engine?.inv || countItem(engine.inv, GAZETTE_CLASS) <= 0 || !engine.toolState) return [];
  return copyTags(engine.toolState, GAZETTE_CLASS).map((t) => gazetteTagDay(t));
}

function publish(engine) {
  const s = todaysSpot(engine);
  engine?.setData?.('gazetteSpot', `${s.tsid}@${s.x},${s.y}`);
  engine?.setData?.('gazetteHere', view ? '1' : '');
  engine?.setData?.('gazetteDay', slice.day == null ? '' : String(slice.day));
  engine?.setData?.('gazetteCopies', packDays(engine).map((d) => (d == null ? '-' : d)).join(','));
  engine?.setData?.('gazetteLast', last);
}

function clearView(engine) {
  if (!view) return;
  if (view.target) engine.unregister?.(view.target);
  if (view.sprite?.parent) view.sprite.parent.removeChild(view.sprite);
  if (view.sprite && !view.sprite.destroyed) view.sprite.destroy();
  view = null;
}

/** Today's copy on this street, unless you have picked yours up today. */
function drawSpot(engine, now = Date.now()) {
  clearView(engine);
  const street = engine?.street;
  const day = gazetteDay(now);
  const s = gazetteSpot(day, seedOf(engine));
  if (!street?.bounds || !sameStreet(street.tsid, s.tsid) || slice.day === day || !engine.PIXI || !engine.entityLayer) return publish(engine);
  const PIXI = engine.PIXI;
  const sprite = new PIXI.Container();
  sprite.label = 'gazette-spot';
  // The @3x file draws at its 1x size (js/textures.js reads the resolution from the name).
  const art = new PIXI.Sprite(textureFromUrl(GAZETTE_ART.hires));
  art.scale.set(SPOT_SCALE);
  art.x = -(GAZETTE_ART.w * SPOT_SCALE) / 2;
  art.y = -GAZETTE_ART.h * SPOT_SCALE + 4;
  sprite.addChild(art);
  sprite.x = Math.round(s.x - street.bounds.l);
  sprite.y = Math.round(s.y - street.bounds.t);
  sprite.zIndex = itemZ('note');
  sprite._worldHitW = Math.round(GAZETTE_ART.w * SPOT_SCALE) + 20;
  sprite._worldHitH = Math.round(GAZETTE_ART.h * SPOT_SCALE) + 20;
  engine.entityLayer.addChild(sprite);
  const target = engine.register({ classId: GAZETTE_SPOT_CLASS, featureId: GAZETTE_FEATURE_ID, label: GAZETTE_TEXT.spotLabel, subtitle: GAZETTE_TEXT.spotSub, sprite, state: { day } });
  view = { sprite, target, day, tsid: street.tsid };
  return publish(engine);
}

/** A copy of day `day` into the pack (the newest copy, last in pack order). */
function giveCopy(engine, day) {
  if (!engine?.inv) return false;
  ensureItems();
  addItem(engine.inv, GAZETTE_CLASS, 1);
  if (engine.toolState) setCopyTag(engine.toolState, GAZETTE_CLASS, countItem(engine.inv, GAZETTE_CLASS) - 1, String(day));
  engine.refreshPack?.();
  return true;
}

function pickUp(engine, now = Date.now()) {
  const day = gazetteDay(now);
  if (slice.day === day) {
    last = 'already';
    engine.toast?.(GAZETTE_TEXT.already, 3000);
    clearView(engine);
    return publish(engine);
  }
  if (!giveCopy(engine, day)) return publish(engine);
  slice = { ...slice, day };
  last = `picked:${day}`;
  const line = GAZETTE_TEXT.picked(engine.street?.label || '');
  engine.toast?.(line, 3500);
  engine.pushActivity?.(line);
  engine.save?.();
  clearView(engine);
  return publish(engine);
}

/** A copy's day's listing: today's from features/treehouse-feature.js (online the server's), an old day's as printed. */
function listingFor(engine, day, today) {
  if (day === today) {
    const L = engine.query?.('treehouseListing', engine);
    if (L) return L;
    if (multiplayer(engine)) {
      engine.query?.('treehouseAskListing', engine);
      return null;
    }
  }
  return treehouseListing({ day, seed: seedOf(engine), held: new Map() });
}

function readCopy(engine, copy = null, now = Date.now()) {
  const days = packDays(engine);
  if (!days.length) return false;
  const at = Math.max(0, copyForVerb(engine.toolState, GAZETTE_CLASS, copy));
  const today = gazetteDay(now);
  const day = days[at] ?? days[days.length - 1];
  const open = (listing) => {
    const page = gazettePage({ day: day ?? -1, today, listing, now });
    openNoteView({ kicker: GAZETTE_TEXT.kicker, title: page.title, body: page.body, editable: false });
  };
  const listing = day == null ? { listed: [], sold: [] } : listingFor(engine, day, today);
  open(listing);
  if (!listing && day === today) {
    // Online: the server's listing arrives in a moment; the page opens again with it.
    setTimeout(() => {
      const L = engine.query?.('treehouseListing', engine);
      if (L) open(L);
    }, 1500);
  }
  last = `read:${day ?? '-'}`;
  engine.pushActivity?.(`You read the Groddle Gazette${day === today ? '' : ' (an old copy)'}.`);
  return publish(engine);
}

/** Recycle the chosen copy: out of the pack, nothing back. Today's asks first. */
function recycleCopy(engine, copy = null, now = Date.now()) {
  const days = packDays(engine);
  if (!days.length) return false;
  const at = Math.max(0, copyForVerb(engine.toolState, GAZETTE_CLASS, copy));
  const day = days[at] ?? null;
  const today = gazetteDay(now);
  const go = () => {
    // The pack may have changed while the question was up: the same day's copy, wherever it is now.
    const now2 = packDays(engine);
    const k = now2[at] === day ? at : now2.indexOf(day);
    if (k < 0 || countItem(engine.inv, GAZETTE_CLASS) <= 0) return publish(engine);
    engine.query?.('packTakeUnit', GAZETTE_CLASS, k, 1, engine);
    takeToolCopy(engine.toolState, GAZETTE_CLASS, { copy: k });
    removeItem(engine.inv, GAZETTE_CLASS, 1);
    last = `recycled:${day ?? '-'}`;
    const line = day === today ? GAZETTE_TEXT.recycledToday : GAZETTE_TEXT.recycled;
    engine.toast?.(line, 3000);
    engine.pushActivity?.(line);
    engine.refreshPack?.();
    engine.save?.();
    return publish(engine);
  };
  // An old copy goes at once; today's asks (without a dialogue, a test, the yes is taken).
  if (day !== today || typeof engine.scriptedDialogue !== 'function') {
    go();
    return true;
  }
  last = 'recycle:ask';
  publish(engine);
  engine.scriptedDialogue({
    title: GAZETTE_TEXT.recycleTitle,
    kicker: GAZETTE_ITEM.label,
    beats: [{ text: GAZETTE_TEXT.recycleAsk, response: GAZETTE_TEXT.recycleYes }],
    cancelable: true,
    primaryLabel: GAZETTE_TEXT.recycleYes,
    cancelLabel: GAZETTE_TEXT.recycleNo,
    onComplete: go,
  });
  return true;
}

async function goToSpot(engine) {
  const s = todaysSpot(engine);
  const street = await loadStreetData(s.tsid).catch(() => null);
  if (!street?.bounds) return false;
  const ok = await engine.enter?.(s.tsid, { spawnX: Math.round(s.x - street.bounds.l + 120), spawnY: Math.round(s.y - street.bounds.t - 10) });
  if (ok === false) {
    last = 'trip refused';
    publish(engine);
  }
  return ok;
}

export const gazetteFeature = {
  id: GAZETTE_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    ensureItems();
    publish(engine);
    exposeQA('groddleGazette', {
      spot: async () => {
        const s = todaysSpot(engine);
        const street = await loadStreetData(s.tsid).catch(() => null);
        return { ...s, label: street?.label || '' };
      },
      go: () => goToSpot(engine),
      give: () => (multiplayer(engine) ? false : giveCopy(engine, gazetteDay())),
      get day() { return slice.day; },
    });
  },

  save() {
    return { v: 1, day: slice.day };
  },

  restore(saved, engine) {
    const d = Number(saved?.day);
    slice = { v: 1, day: Number.isInteger(d) && d >= 0 ? d : null };
    publish(engine);
  },

  onStreetEnter(_street, engine) {
    drawSpot(engine);
  },

  onStreetClear(engine) {
    clearView(engine);
  },

  /** A new Groddle day while you stand on a street: today's copy may lie here now, yesterday's goes. */
  onTick(_dtMs, now, engine) {
    if (!engine?.started || now - checkedAt < 5000) return;
    checkedAt = now;
    const day = gazetteDay(now);
    const here = sameStreet(engine.street?.tsid, gazetteSpot(day, seedOf(engine)).tsid) && slice.day !== day;
    if ((view && view.day !== day) || (!view && here)) drawSpot(engine, now);
  },

  verbsFor(target) {
    if (target?.classId !== GAZETTE_SPOT_CLASS) return null;
    return [{ id: 'gazette_pick', label: GAZETTE_TEXT.pickVerb, tooltip: GAZETTE_TEXT.pickTip, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== GAZETTE_SPOT_CLASS || verbId !== 'gazette_pick') return false;
    pickUp(engine);
    return true;
  },

  packVerbs(classTsid) {
    if (classTsid !== GAZETTE_CLASS) return [];
    return [
      { id: 'gazette_read', label: GAZETTE_TEXT.readVerb, tooltip: GAZETTE_TEXT.readTip, enabled: true, reason: '', primary: true },
      { id: 'gazette_recycle', label: GAZETTE_TEXT.recycleVerb, tooltip: GAZETTE_TEXT.recycleTip, enabled: true, reason: '' },
    ];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (classTsid !== GAZETTE_CLASS) return false;
    if (verbId === 'gazette_read') readCopy(engine, opts.copy ?? null);
    else if (verbId === 'gazette_recycle') recycleCopy(engine, opts.copy ?? null);
    else return false;
    return true;
  },

  /** A copy goes by its day: today's paper, or an old one. */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (classTsid !== GAZETTE_CLASS) return null;
    const today = gazetteDay();
    let day = null;
    const eng = engine || engineRef;
    if (tag !== undefined) day = gazetteTagDay(tag);
    else if (eng?.toolState) day = packDays(eng)[Math.max(0, copyForVerb(eng.toolState, GAZETTE_CLASS, copy))] ?? null;
    else return null;
    return { label: day === today ? GAZETTE_ITEM.label : `Old ${GAZETTE_ITEM.label}`, kind: day === today ? "Today's paper" : 'An old paper', one: true };
  },

  /** features/treehouse-feature.js buyWhy: whether today's copy is in the pack. */
  gazetteToday(engine) {
    return hasTodaysGazette(engine?.toolState ? copyTags(engine.toolState, GAZETTE_CLASS) : [], gazetteDay()) && countItem(engine.inv, GAZETTE_CLASS) > 0;
  },

  /** The region today's copy lies in (the place to look): 'Groddle Meadow'. */
  gazetteHint(engine) {
    return todaysSpot(engine).hubName;
  },

  /** game.js: the loading card's tip line for a street (Doon Way and the treehouse blocks, without today's copy). */
  loadingCardTip(tsid, engine) {
    if (!(sameStreet(tsid, TREEHOUSE_QUARTER.parent) || treehouseBlockOf(tsid))) return null;
    if (gazetteFeature.gazetteToday(engine)) return null;
    return GAZETTE_TEXT.cardTip(todaysSpot(engine).hubName);
  },
};

/** Tests: a fresh load. */
export function resetGazetteForTests() {
  slice = { v: 1, day: null };
  view = null;
  checkedAt = 0;
  last = '';
  engineRef = null;
}

