/**
 * The Groddle Gazette in the world (ours; rules, spots and words in js/gazette.js; inventions: treehouse-gazette).
 *
 * - Today's copy lies on its street (gazetteSpot: the same street and spot for everyone in a world) until
 *   you pick yours up: Tiny Speck's note_hint art on the floor, "pick up" its one verb. Then it is gone
 *   for you, not for the others; tomorrow's lies somewhere else. One copy a player a day (the slice keeps
 *   the day you last picked one up, solo and online alike).
 * - In the pack a copy reads (js/note-view.js): the treehouse listing now, each lot for sale or sold today
 *   (online the realtime server's word, asked for as it opens: features/treehouse-feature.js), any day's copy
 *   alike (Austin 2026-12-07). Its pack name says whether it is today's (itemDisplayName).
 * - Recycle (idea I383) takes the chosen copy out of the pack, any day's, and gives nothing back; while you hold
 *   no treehouse it asks first (any copy lets you buy one, and the day's pick-up may be spent). It leaves as any pack change does
 *   (the chosen slot: bags-feature packTakeUnit; then the save, online the site's as a Drop off the shared
 *   ground), its day's tag with it.
 * - features/treehouse-feature.js asks gazetteToday (a copy of any day) before a lot is bought, and gazetteHint for the
 *   region to name when you have none; game.js asks loadingCardTip for the loading card's tip line.
 *
 * QA (local hosts; js/qa-gate.js): groddleGazette.spot() today's { tsid, x, y, hub, hubName, label },
 * groddleGazette.go() a trip to it, groddleGazette.give() a copy of today's into the pack (solo only).
 * Canvas data: gazetteSpot (tsid@x,y today), gazetteHere (1 while today's copy lies on this street for
 * you), gazetteDay (the day you last picked one up), gazetteCopies (the days of the copies in the pack).
 */

import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=f9bd7783';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { copyForVerb, copyTags, setCopyTag, takeToolCopy } from '../tools.js?v=485be1b4';
import { openNoteView } from '../note-view.js?v=309ed2ae';
import { textureFromUrl } from '../textures.js?v=70e1b100';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { loadStreetData } from '../street-loader.js?v=d488b374';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { LISTING_SEEDS, treehouseListing } from '../treehouse-listing.js?v=6bfae890';
import { treehouseBlockOf, treehouseQuarterFrom } from '../treehouse.js?v=16600f17';
import { GAZETTE_ART, GAZETTE_CLASS, GAZETTE_ITEM, GAZETTE_TEXT, gazetteDay, gazettePage, gazetteSpot, gazetteTagDay, hasTodaysGazette } from '../gazette.js?v=975fa392';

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

/** Whether the pack holds a copy of today's Gazette (old/previous editions are ignored). */
function hasTodaysCopy(engine, now = Date.now()) {
  if (!engine?.inv || countItem(engine.inv, GAZETTE_CLASS) <= 0 || !engine.toolState) return false;
  return hasTodaysGazette(copyTags(engine.toolState, GAZETTE_CLASS), gazetteDay(now));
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
  if (packPickupRefused(engine, GAZETTE_CLASS)) {
    last = 'full';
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

/** The listing a copy prints: now's, from features/treehouse-feature.js (online the server's), whatever day the copy is. */
function listingFor(engine, today) {
  const L = engine.query?.('treehouseListing', engine);
  if (L) return L;
  if (multiplayer(engine)) {
    engine.query?.('treehouseAskListing', engine);
    return null;
  }
  return treehouseListing({ day: today, closed: closedFor(engine) });
}

/** The treehouse quarters closed now (features/treehouse-feature.js: a parent street still being built). */
function closedFor(engine) {
  return engine.query?.('treehouseClosedQuarters', engine) || [];
}

function readCopy(engine, copy = null, now = Date.now()) {
  const days = packDays(engine);
  if (!days.length) return false;
  const at = Math.max(0, copyForVerb(engine.toolState, GAZETTE_CLASS, copy));
  const today = gazetteDay(now);
  const day = days[at] ?? days[days.length - 1];
  const open = (listing) => {
    const page = gazettePage({ day: day ?? -1, today, listing, now, closed: closedFor(engine) });
    openNoteView({ kicker: GAZETTE_TEXT.kicker, title: page.title, body: page.body, editable: false });
  };
  const listing = listingFor(engine, today);
  open(listing);
  if (!listing) {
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

/** The copy at pack index `k` out of the pack: the slot (bags-feature packTakeUnit, online the same pack sync as
 * Drop), its day tag and the count. */
function takeCopy(engine, k) {
  engine.query?.('packTakeUnit', GAZETTE_CLASS, k, 1, engine);
  takeToolCopy(engine.toolState, GAZETTE_CLASS, { copy: k });
  removeItem(engine.inv, GAZETTE_CLASS, 1);
}

/** The pack index of the oldest copy (a copy with no day counts as oldest; ties: the first), -1 with none. */
function oldestCopy(engine) {
  const days = packDays(engine);
  let at = -1;
  days.forEach((d, i) => {
    const v = d == null ? -Infinity : d;
    if (at < 0 || v < (days[at] == null ? -Infinity : days[at])) at = i;
  });
  return at;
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
    takeCopy(engine, k);
    last = `recycled:${day ?? '-'}`;
    const line = day === today ? GAZETTE_TEXT.recycledToday : GAZETTE_TEXT.recycled;
    engine.toast?.(line, 3000);
    engine.pushActivity?.(line);
    engine.refreshPack?.();
    engine.save?.();
    return publish(engine);
  };
  // Austin 2026-12-07: any copy buys a treehouse, so while you hold none it asks first (without a dialogue, a test,
  // the yes is taken); once you own one a copy goes at once.
  if (engine.query?.('treehouseHeld', engine) || typeof engine.scriptedDialogue !== 'function') {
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

  verbsFor(target, engine) {
    if (target?.classId !== GAZETTE_SPOT_CLASS) return null;
    return [packPickupVerb(engine, GAZETTE_CLASS, { id: 'gazette_pick', label: GAZETTE_TEXT.pickVerb, tooltip: GAZETTE_TEXT.pickTip, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 })];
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

  /** features/treehouse-feature.js buyWhy: whether a copy is in the pack (Austin 2026-12-07: any day's; the name is the old one). */
  gazetteToday(engine) {
    return countItem(engine?.inv, GAZETTE_CLASS) > 0;
  },

  /** The region today's copy lies in (the place to look): 'Groddle Meadow'. */
  /**
   * A settled treehouse purchase uses up one copy, the oldest (Austin 2026-12-07: "a Gazette stays good until it's
   * used to buy a treehouse, and the purchase uses it up"). features/treehouse-feature.js asks this once a buy
   * settles (solo at once; online on the server's settled quarter_claimed, never on a refusal). Returns whether a
   * copy went.
   */
  gazetteUseForPurchase(engine) {
    const k = oldestCopy(engine);
    if (k < 0 || countItem(engine?.inv, GAZETTE_CLASS) <= 0) return false;
    const day = packDays(engine)[k] ?? null;
    takeCopy(engine, k);
    last = `used:${day ?? '-'}`;
    engine.pushActivity?.(GAZETTE_TEXT.usedUp);
    engine.toast?.(GAZETTE_TEXT.usedUp, 3000);
    engine.refreshPack?.();
    engine.save?.();
    publish(engine);
    return true;
  },

  gazetteHint(engine) {
    return todaysSpot(engine).hubName;
  },

  /**
   * game.js: the loading card's tip line for a street (the quarters' parent streets and the treehouse blocks, while
   * you do not hold today's copy): { text, icon }, the paper's own picture beside the words (idea I382: players looked
   * for it not knowing what it looks like; js/screen-fx.js cardTip). The 3x file, drawn at twice the art's size by
   * style.css .st-tip-ic. #1324: old/previous-edition copies in the pack do not suppress today's region hint.
   */
  loadingCardTip(tsid, engine) {
    if (!(treehouseQuarterFrom(tsid) || treehouseBlockOf(tsid))) return null;
    if (hasTodaysCopy(engine)) return null;
    return { text: GAZETTE_TEXT.cardTip(todaysSpot(engine).hubName), icon: GAZETTE_ART.hires };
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

