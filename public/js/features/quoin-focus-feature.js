/**
 * Quoin Focus in the world (#1710, idea I722; rules and words: js/quoin-focus.js): with the card,
 * the kinds you ignore are drawn grey and left where they are.
 *
 * - game.js asks `quoinIgnored` before a touched quoin is asked for (shared-quoins-feature) or taken
 *   (grabWorldQuoin), so an ignored one is never claimed online either: other players' streets,
 *   the server and the daily count hear nothing of it.
 * - A click or tap on a coin (`quoinPress`), or a right-click, offers Focus on, Ignore and Choose kinds
 *   in the world's own small menu; the Menu's Quoin Focus row opens the window anywhere, phones too.
 * - I1356: with its switch on, energy and mood quoins are left the same way while that meter is full.
 * - The setting is the save slice 'quoin-focus' ({ ignored: [kinds], leaveFull? }), so it follows the character.
 *   Without the card the slice does nothing.
 *
 * Canvas data: quoinFocus (the ignored kinds, "" for none), quoinFocusGrey (how many are drawn grey),
 * quoinFocusFull (the full meters whose quoins are left now, "" for none).
 */
import { flashColorMatrixFilter } from '../street-render.js?v=79bf94c4';
import { energyMax, moodMax } from '../metabolics.js?v=48f784bf';
import { QUOIN_TOUCH } from '../quoins.js?v=73c94511';
import { isPartyStreet } from '../party-spaces.js?v=d3bbc51d';
import {
  GREY_ALPHA, GREY_MATRIX, QUOIN_FOCUS_CARD, QUOIN_FOCUS_TEXT, TOUCH_PAD, applyQuoinRow, collectEveryKind, focusOn, focusWorksHere, kindLabel, leavesAny, leftWhileFull, meterFull, normalizeQuoinFocus, quoinIgnored, quoinMenuRows, setIgnored, setLeaveFull,
} from '../quoin-focus.js?v=bbaa46fd';
import { createQuoinFocusWindow } from '../ui/quoin-focus-window.js?v=6d9e339d';

export const QUOIN_FOCUS_FEATURE_ID = 'quoin-focus';
export const QUOIN_FOCUS_MENU_ID = 'quoin-focus-btn';
/** How often the tick asks again whether the filter works where you are (a party starts, a game ends). */
const PLACE_EVERY_MS = 250;

let state = normalizeQuoinFocus();
let engineRef = null;
let win = null;
let grey = null;
/** What the tick last found: whether the filter is on here. */
let active = false;
let placeAt = 0;
let greyCount = 0;
/** I1356: which meters count as full, kept between looks so a coin does not flicker (js/quoin-focus.js meterFull). */
let full = { mood: false, energy: false };
let fullSaid = '';

const ownsCard = (engine) => Boolean(engine?.pc?.imaginationUpgrades?.includes?.(QUOIN_FOCUS_CARD));

function worksHere(engine) {
  // #2119: respect Quoin Focus in daily-capped quest rooms (Summer's Day, Winter Walk, quest-instances),
  // while keeping Paradise, races, games and Party Spaces exempt.
  // #2161: a quest room says so itself; 'all' is Rainbow Run, whose coins are the quest (js/quoin-focus.js EVERY_QUOIN_ROOMS).
  const room = engine.query?.('questRoomQuoins', engine);
  if (room === 'all') return false;
  const quest = room === 'kinds' || engine.questInstanceHere?.() === true;
  return focusWorksHere({
    instance: !quest && (Boolean(engine.transientInstance?.()) || engine.query?.('classicJumpPlace', engine) === true),
    party: isPartyStreet(engine.streetTsid),
  });
}

/** Look at the two meters again; the window's rows and the canvas data follow. */
function readMeters(engine) {
  const pc = engine.pc || {};
  full.energy = meterFull(pc.energy, energyMax(pc), full.energy);
  full.mood = meterFull(pc.mood, moodMax(pc), full.mood);
  const said = ['mood', 'energy'].filter((kind) => leftWhileFull(state, kind, full)).join(',');
  if (said === fullSaid) return full;
  fullSaid = said;
  engine.setData?.('quoinFocusFull', said);
  if (win?.isOpen()) win.render();
  return full;
}

function filterOn(engine) {
  return leavesAny(state) && ownsCard(engine) && worksHere(engine);
}

/** Draw this quoin grey, or as it was. */
function paint(engine, q, off) {
  if (off && !grey) {
    grey = flashColorMatrixFilter(engine.PIXI, GREY_MATRIX);
    grey.resolution = 'inherit'; // as sharp as the coins beside it on a phone
  }
  q.quoinFocusGrey = off;
  q.filters = off ? [grey] : null;
  q.alpha = off ? GREY_ALPHA : 1;
}

function change(engine, next) {
  state = next;
  placeAt = 0;
  readMeters(engine);
  engine.setData?.('quoinFocus', state.ignored.join(','));
  engine.save?.();
  if (win?.isOpen()) win.render();
}

function openWindow(engine) {
  if (!ownsCard(engine)) return false;
  win ||= createQuoinFocusWindow({
    get: () => state,
    full: () => full,
    here: () => worksHere(engineRef),
    onSet: (kind, ignored) => change(engineRef, setIgnored(state, kind, ignored)),
    onOnly: (kind) => change(engineRef, focusOn(state, kind)),
    onAll: () => change(engineRef, collectEveryKind(state)),
    onFull: (on) => change(engineRef, setLeaveFull(state, on)),
  });
  const dialog = win;
  readMeters(engine);
  dialog.open();
  return true;
}

/** The Menu's row, there only with the card (a new character on this page may not have it). */
function syncMenuRow(engine) {
  const list = globalThis.document?.getElementById?.('more-list');
  if (!list) return;
  const row = document.getElementById(QUOIN_FOCUS_MENU_ID);
  if (!ownsCard(engine)) {
    row?.remove();
    return;
  }
  if (row) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = QUOIN_FOCUS_MENU_ID;
  btn.className = 'chrome-btn';
  btn.title = QUOIN_FOCUS_TEXT.tip;
  btn.textContent = QUOIN_FOCUS_TEXT.title;
  btn.addEventListener('click', () => openWindow(engineRef));
  list.append(btn);
}

/** The quoin whose drawn coin is at this world point, the front one first, or null. */
function quoinAt(engine, { x, y, touch = false }) {
  const list = engine.quoins || [];
  const pad = touch ? TOUCH_PAD : 0;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const q = list[i];
    if (!q || q.destroyed || q.visible === false) continue;
    const big = q.typeId === 'qurazy';
    const w = (big ? QUOIN_TOUCH.qurazyW : QUOIN_TOUCH.coinW) / 2 + pad;
    const h = (big ? QUOIN_TOUCH.qurazyH : QUOIN_TOUCH.coinH) / 2 + pad;
    if (Math.abs(x - q.x) <= w && Math.abs(y - q.y) <= h) return q;
  }
  return null;
}

/** Whether a thing picked at the same point is drawn over the quoin (then the press is the thing's). */
function drawnOver(thing, q) {
  const s = thing?.sprite;
  return Boolean(s && s.parent && s.parent === q.parent && s.parent.getChildIndex(s) > q.parent.getChildIndex(q));
}

export const quoinFocusFeature = {
  id: QUOIN_FOCUS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    syncMenuRow(engine);
  },

  onStreetEnter(_street, engine) {
    engineRef = engine;
    placeAt = 0;
    syncMenuRow(engine);
    engine.setData?.('quoinFocus', state.ignored.join(','));
  },

  save() {
    return normalizeQuoinFocus(state);
  },

  restore(slice) {
    state = normalizeQuoinFocus(slice);
    placeAt = 0;
    full = { mood: false, energy: false };
  },

  onTick(_dtMs, now, engine) {
    if (now >= placeAt || placeAt - now > PLACE_EVERY_MS) {
      placeAt = now + PLACE_EVERY_MS;
      active = filterOn(engine);
      readMeters(engine);
      syncMenuRow(engine);
    }
    if (!active && !greyCount) return;
    let n = 0;
    const list = engine.quoins;
    for (let i = 0; i < list.length; i += 1) {
      const q = list[i];
      const off = active && quoinIgnored(state, q, { owned: true, full });
      if (Boolean(q.quoinFocusGrey) !== off) paint(engine, q, off);
      if (off) n += 1;
    }
    if (n !== greyCount) engine.setData?.('quoinFocusGrey', String(n));
    greyCount = n;
  },

  /** game.js quoin pickup, before anything asks for the quoin: true leaves it where it is. */
  quoinIgnored(q, engine) {
    if (!leavesAny(state)) return null;
    return quoinIgnored(state, q, { owned: ownsCard(engine), here: worksHere(engine), full: readMeters(engine) }) || null;
  },

  /** #2119: paint a non-street quoin sprite (puzzle/quest rooms) grey when ignored, or clear when collected. Returns true when greyed. */
  quoinTint(sprite, typeId, engine) {
    if (!sprite || sprite.destroyed) return null;
    const off = filterOn(engine) && quoinIgnored(state, { typeId }, { owned: true, full: readMeters(engine) });
    if (Boolean(sprite.quoinFocusGrey) !== off) paint(engine, sprite, off);
    return off || null;
  },

  /** game.js, a click, tap or right-click on the street: true when it was on a coin and its menu opened. */
  quoinPress({ x, y, at, thing = null, touch = false }, engine) {
    if (!ownsCard(engine) || engine.acting?.() || !worksHere(engine)) return null;
    // A finger's few px of grace never take a tap from a thing under it.
    const q = quoinAt(engine, { x, y, touch: touch && !thing });
    if (!q || drawnOver(thing, q)) return null;
    const kind = q.typeId;
    return engine.openWorldMenu({
      title: `${kindLabel(kind)} quoin${leftWhileFull(state, kind, readMeters(engine)) ? ` (${QUOIN_FOCUS_TEXT.fullNow})` : ''}`,
      rows: quoinMenuRows(state, kind),
      at,
      owner: `quoin:${kind}`,
      onPick: (id) => {
        if (id === 'choose') openWindow(engine);
        else change(engine, applyQuoinRow(state, kind, id));
      },
    }) || null;
  },

  /** game.js hover: is the pointer on a coin that would open its menu? */
  quoinHover({ x, y }, engine) {
    return ownsCard(engine) && worksHere(engine) && Boolean(quoinAt(engine, { x, y })) ? true : null;
  },

  /** I1316: the button on today's quoins (js/ui/topbar.js installQuoins). */
  quoinFocusOpen: (engine) => openWindow(engine) || null,

  /** QA and tests. */
  open: () => openWindow(engineRef),
  _state: () => state,
};
