/**
 * Sno Cones as a feature module (see js/feature-host.js). Rules live in
 * js/sno-cones.js (items/sno_cone_*.js, sno_cone_base).
 *
 * - Pack: Eat gives the cone's iMG (37 to 1,100), never energy; below the
 *   cone's level it refuses. Eat is the stack's own use, so Shift-click eats
 *   one (#1569), and the card and slot tooltip carry its brain freeze
 *   warning. The third cone of a game day warns, and every
 *   cone after that has a 50% chance to freeze your brain: mood to zero, no
 *   iMG, brain:frozen (The Walking Frozed at 11). build-recipes.mjs leaves
 *   sno cones out of the food uses, so the ordinary Eat never shows.
 * - Dropped cones: Pick up works only at home; Bemoan gives half the cone's
 *   iMG (19 to 550) and the cone is gone; a dropped cone melts 30 minutes
 *   after the drop, on any street.
 * - Online, a cone dropped for everyone (a public street, someone's home: drops-mp-feature) is the
 *   realtime server's (#1023, R50): Bemoan asks it (drops_cones.go ground_bemoan), anyone there may,
 *   the cone goes for everyone, and the iMG lands when the server says so, once (snoConeBemoaned);
 *   it melts on the server 30 minutes after the drop, and this page stops drawing it then too.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&snoconedemo=1 packs one
 *   of each cone (level 15, so every gate is open); &snoconeeaten=N starts the
 *   day at N cones eaten; &snoconeautoplay=<class> eats that cone on arrival,
 *   &snoconeautoplay=drop drops a Blue Sno Cone and bemoans it.
 *   Canvas: snoConeLast, snoConeEaten.
 */

import { addItem, countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=7985047b';
import { listDroppedStacks } from '../world-items.js?v=32bc7b87';
import { XP_FOR_LEVEL } from '../progression.js?v=03407362';
import {
  SNO_CONES,
  SNO_CONE_TEXT,
  bemoanSnoCone,
  conesEatenToday,
  eatSnoCone,
  isSnoCone,
  snoConeEatButton,
  snoConeMelted,
  snoConeVerbLine,
} from '../sno-cones.js?v=926481c9';
import { ownGroundRows, ownGroundState, ownGroundPlaces, pruneOwnGround, sharedGroundStacks } from '../ground-stacks.js?v=22792362';

import {
  COLORS_BUFF,
  COLORS_CONE,
  COLORS_LINE,
  COLORS_MS,
  colorsMs,
  createColorLift,
  greyedHere,
} from '../brillah-color.js?v=f0af2810';

export const SNO_CONES_FEATURE_ID = 'sno-cones';
export const BEMOAN_VERB = 'sno_cone_bemoan';
const MELT_CHECK_MS = 5000;

let daily = { day: '', eaten: 0 };
let last = '';
let meltCheckAt = 0;
let demoDone = false;

/* #1714 (ours): the colors a Rainbo Sno Cone shows in Brillah (js/brillah-color.js; online: the server's colors.go). */
let mpc = null; // the realtime client, once there is one
let lift = null; // createColorLift
let toldUntil = 0; // when the server was told our colors end (0: none)
const others = new Map(); // player id -> when their colors end

/** The ms left on our own colors (0 none). */
function colorsLeft(engine, now = Date.now()) {
  if (!engine?.hasBuff?.(COLORS_BUFF)) return 0;
  return colorsMs(Number(engine.buffRow?.(COLORS_BUFF)?.expiresAt) - now);
}

/** The server hears how long our colors last: on each connect, on a cone, and when they end early. */
function tellColors(engine) {
  const ms = colorsLeft(engine);
  if (mpc?.state !== 'online') return;
  if (!ms && !toldUntil) return;
  toldUntil = ms ? Date.now() + ms : 0;
  mpc.send('colors_set', { ms });
}

function attachMp(engine) {
  if (mpc || engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient');
  if (!c?.on) return;
  mpc = c;
  const heard = (row) => {
    const id = Number(row?.id);
    if (!(id > 0) || id === Number(mpc?.me?.id)) return;
    const ms = colorsMs(row.ms);
    if (ms) others.set(id, Date.now() + ms);
    else others.delete(id);
  };
  c.on('msg:colors', heard);
  c.on('msg:colors_state', (m) => { for (const row of Array.isArray(m?.players) ? m.players : []) heard(row); });
  c.on('left', (p) => others.delete(Number(p?.id)));
  c.on('state', ({ state } = {}) => {
    if (state !== 'online') return;
    toldUntil = 0; // a new connection knows nothing yet
    tellColors(engine);
  });
  tellColors(engine);
}

/** A Rainbo Sno Cone's ten minutes, from now: a second one starts them again. */
function showColors(engine) {
  const left = colorsLeft(engine);
  const res = left
    ? engine.applyBuff?.(COLORS_BUFF, { extendMs: Math.max(1, COLORS_MS - left) })
    : engine.applyBuff?.(COLORS_BUFF, { quiet: true });
  if (!res?.ok) return;
  if (greyedHere(engine.street, engine.entityLayer?.filters)) say(engine, COLORS_LINE);
  tellColors(engine);
}

/** Each frame on a Brillah street: whoever has their colors is drawn in them. */
function drawColors(engine, now) {
  const mine = colorsLeft(engine, now) > 0;
  if (toldUntil && !mine) tellColors(engine);
  const avatars = [];
  if (greyedHere(engine.street, engine.entityLayer?.filters)) {
    for (const [id, until] of others) {
      if (until <= now) others.delete(id);
      else avatars.push(engine.query?.('remoteAvatar', id));
    }
    if (mine) avatars.push(engine.player);
  }
  if (!avatars.length && !lift?.size) return;
  lift ||= createColorLift(engine.PIXI);
  engine.setData?.('colorsShown', String(lift.sync(engine.entityLayer, avatars)));
}

const dayKey = (now) => getGameDayKey(now);

function eatenToday(now = Date.now()) {
  return conesEatenToday(daily, dayKey(now));
}

function publish(engine) {
  engine.setData?.('snoConeLast', last);
  engine.setData?.('snoConeEaten', String(eatenToday()));
}

function say(engine, text, ok = true) {
  if (!text) return;
  engine.pushActivity?.(text);
  engine.toast?.(text, ok ? 3600 : 2600);
}

function atHome(engine) {
  const home = engine.homeContext?.();
  return Boolean(home?.inHome && home.owned);
}

/**
 * Eat one cone from the pack (pack button, QA autoplay, tests), or from `stock`, a one-cone stock
 * that never was in the pack (#748: a Thanksgiving Day feast pile's bite).
 */
export function eatPackedSnoCone(engine, classTsid, rng = Math.random, stock = null) {
  const from = stock || engine.inv;
  if (!isSnoCone(classTsid) || countItem(from, classTsid) < 1) return null;
  const now = Date.now();
  const out = eatSnoCone(classTsid, engine.pc, { eatenToday: eatenToday(now), rng });
  if (!out.ok) {
    say(engine, snoConeVerbLine(classTsid, { ok: false, msgs: out.msgs }), false);
    last = `${classTsid}:${out.reason || 'refused'}`;
    publish(engine);
    return last;
  }
  removeItem(from, classTsid, 1);
  daily = { day: dayKey(now), eaten: out.eatenToday };
  for (const row of out.achievementCounters) engine.achievement(row.counter, row.amount);
  // items/item.js notifyVerb: VERB:eat:<class> (and <class>:eat).
  engine.achievement(`${classTsid}:eat`, 1);
  engine.achievement(`VERB:eat:${classTsid}`, 1);
  // What the original said (buildVerbMessage): the cone, any warning, then the iMG it gave (report #169).
  say(engine, snoConeVerbLine(classTsid, { msgs: out.msgs, xp: out.xp, moodLost: out.moodLost }), !out.froze);
  if (out.xp && engine.player) engine.floatText?.(engine.player.x, engine.player.y - 90, `+${out.xp} iMG`, 0xb388ff);
  last = `${classTsid}:${out.froze ? 'froze' : 'ate'}:${out.eatenToday}`;
  if (classTsid === COLORS_CONE) showColors(engine);
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
  return last;
}

function stackOf(engine, target) {
  const id = target?.state?.id || target?.worldItemId;
  // G226: a Tower floor's stacks have their own key (engine.dropTsid).
  return ownGroundRows(engine).find((row) => row.id === id) || null;
}

/** #1023: the cone on the shared ground (drops-mp-feature) the verb is on, or null. */
function sharedStackOf(engine, target) {
  const id = target?.state?.id || target?.worldItemId;
  return sharedGroundStacks(engine).find((row) => row.id === id) || null;
}

function removeStack(engine, stackId, tsid = engine.dropTsid ?? engine.streetTsid) {
  const rows = ownGroundRows(engine, tsid);
  const index = rows.findIndex((row) => row.id === stackId);
  if (index < 0) return false;
  rows.splice(index, 1);
  if (!rows.length) pruneOwnGround(engine, tsid);
  return true;
}

/** A bemoan's iMG, counters and line (sno_cone_blue.js verbs.bemoan 82-98), for `count` cones gone. */
function bemoaned(engine, classTsid, count) {
  const out = bemoanSnoCone(classTsid, engine.pc, count);
  if (!out) return null;
  engine.achievement(`VERB:bemoan:${classTsid}`, out.count);
  say(engine, snoConeVerbLine(classTsid, { verb: 'bemoan', count: out.count, msgs: out.msgs, xp: out.xp }));
  if (out.xp && engine.player) engine.floatText?.(engine.player.x, engine.player.y - 90, `+${out.xp} iMG`, 0xb388ff);
  last = `${classTsid}:bemoan:${out.xp}`;
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
  return last;
}

/**
 * The bemoan verb on a dropped cone: its iMG for the whole stack, then the stack is gone. A cone on the
 * shared ground online (#1023) is asked of the server; its iMG comes with the answer (snoConeBemoaned).
 */
export function bemoanDroppedSnoCone(engine, target) {
  const stack = stackOf(engine, target);
  if (stack && isSnoCone(stack.classTsid)) {
    removeStack(engine, stack.id);
    engine.droppedItemsChanged?.();
    return bemoaned(engine, stack.classTsid, stack.count);
  }
  const shared = sharedStackOf(engine, target);
  if (!shared || !isSnoCone(shared.classTsid)) return null;
  const sent = engine.query?.('sharedSnoConeBemoan', shared.id, engine);
  // Refused here (offline, busy) drops-mp said why; no server at all: ours.
  if (sent == null) say(engine, SNO_CONE_TEXT.bemoanOff, false);
  last = `${shared.classTsid}:bemoan:${sent === true ? 'asked' : 'refused'}`;
  publish(engine);
  return last;
}

/** onMelt for every dropped cone on every street; redraws the street you stand on. */
export function meltSnoCones(engine, now = Date.now()) {
  const streets = ownGroundPlaces(engine);
  let here = false;
  let any = false;
  // #1023: a cone on the shared ground melts on the server; past its time it is drawn no more here.
  let shared = false;
  for (const stack of sharedGroundStacks(engine)) {
    if (snoConeMelted(stack, now) && engine.query?.('sharedSnoConeMelted', stack.id, engine) === true) shared = true;
  }
  for (const tsid of Object.keys(streets)) {
    for (const stack of listDroppedStacks(ownGroundState(engine), tsid)) {
      if (!snoConeMelted(stack, now)) continue;
      removeStack(engine, stack.id, tsid);
      any = true;
      if (tsid === (engine.dropTsid ?? engine.streetTsid)) here = true;
    }
  }
  if (here) engine.droppedItemsChanged?.();
  else if (any) engine.save?.();
  return any || shared;
}

function setupDemo(engine) {
  if (demoDone || engine.param?.('snoconedemo') !== '1') return;
  demoDone = true;
  for (const classTsid of Object.keys(SNO_CONES)) if (countItem(engine.inv, classTsid) < 1) addItem(engine.inv, classTsid, 1);
  if ((Number(engine.pc.level) || 0) < 15) {
    engine.pc.xp = Math.max(Number(engine.pc.xp) || 0, XP_FOR_LEVEL[14] || 0);
    engine.pc.level = 15;
    engine.updateHud?.();
  }
  const preset = Number(engine.param?.('snoconeeaten'));
  if (Number.isFinite(preset) && preset >= 0) daily = { day: dayKey(), eaten: Math.floor(preset) };
  engine.refreshPack?.();
  const auto = engine.param?.('snoconeautoplay');
  if (auto === 'drop') {
    setTimeout(() => {
      const drop = engine.dropWorldStack?.('sno_cone_blue', 1, (engine.player?.x || 0) + 60, (engine.player?.y || 0) - 1);
      if (drop?.ok) removeItem(engine.inv, 'sno_cone_blue', 1);
      if (drop?.stack) bemoanDroppedSnoCone(engine, { state: { id: drop.stack.id } });
    }, 1500);
  } else if (isSnoCone(auto)) {
    setTimeout(() => eatPackedSnoCone(engine, auto), 1500);
  }
}

export const snoConesFeature = {
  id: SNO_CONES_FEATURE_ID,

  onStreetEnter(street, engine) {
    setupDemo(engine);
    meltSnoCones(engine);
    publish(engine);
  },

  /** The street goes: nothing of it stays lifted (js/brillah-color.js). */
  onStreetClear() {
    lift?.clear();
  },

  onTick(dtMs, now, engine) {
    attachMp(engine);
    drawColors(engine, now);
    if (now - meltCheckAt < MELT_CHECK_MS) return;
    meltCheckAt = now;
    meltSnoCones(engine, now);
  },

  /**
   * #1569: a cone's Eat is the stack's own use (game.js getPackUseInfo asks the features first), so
   * Shift-click eats one as it does a herb's Munch. sno_cone_base verbs.eat: is_single 1, sort_on 55,
   * no conditions (a low level is refused inside the handler, as eatPackedSnoCone does).
   */
  packUseInfo(classTsid, engine) {
    const button = snoConeEatButton(classTsid, eatenToday());
    if (!button) return null;
    const have = countItem(engine.inv, classTsid) > 0;
    return {
      usable: have,
      verb: button.label,
      singleAction: true,
      effects: {},
      message: button.tooltip,
      reason: have ? '' : 'That is no longer in your pack.',
    };
  },

  runPackUse(classTsid, engine) {
    if (!isSnoCone(classTsid)) return null;
    eatPackedSnoCone(engine, classTsid);
    return true;
  },

  /** The Eat tooltip (get_tooltip), on the pack card and slot tooltip: past three cones today it warns of a brain freeze. */
  packKindNote(classTsid) {
    return snoConeEatButton(classTsid, eatenToday())?.tooltip ?? null;
  },

  /** Eat by verb id (tests, a caller naming this feature). */
  runPackVerb(classTsid, verbId, engine) {
    if (!isSnoCone(classTsid) || verbId !== 'eat') return false;
    eatPackedSnoCone(engine, classTsid);
    return true;
  },

  /**
   * #748: a cone eaten where it lies (a feast pile, js/stock-use.js) is the pack's Eat. The level
   * check fails inside Glitch's handler; here it is asked first (refusal), so a refused cone costs
   * no bite.
   */
  stockVerb(classTsid, engine) {
    const button = snoConeEatButton(classTsid, eatenToday());
    if (!button) return null;
    const min = SNO_CONES[classTsid].minLevel;
    const low = Math.floor(Number(engine?.pc?.level) || 0) < min;
    return { id: button.id, label: button.label, tooltip: button.tooltip, refusal: low ? SNO_CONE_TEXT.level(min) : '' };
  },

  runStockVerb(classTsid, verbId, engine) {
    if (!isSnoCone(classTsid) || verbId !== 'eat') return null;
    const done = eatPackedSnoCone(engine, classTsid, Math.random, { [classTsid]: 1 });
    return /:(ate|froze):/.test(done || '');
  },

  /** A dropped cone: Pick up only at home, and Bemoan (sno_cone_base keys_in_location). */
  decorateVerbs(target, verbs, engine) {
    if (target?.classId !== 'dropped_item' || !isSnoCone(target.state?.classTsid)) return null;
    const home = atHome(engine);
    const out = verbs.map((v) => (v.id === 'pickup'
      ? { ...v, tooltip: SNO_CONE_TEXT.pickupTooltip, enabled: home && v.enabled !== false, reason: home ? v.reason : SNO_CONE_TEXT.pickupRefused }
      : v));
    out.push({ id: BEMOAN_VERB, label: 'bemoan', sort: 50, tooltip: SNO_CONE_TEXT.bemoanTooltip, enabled: true, reason: '', energy: 0, durationMs: 0 });
    return out;
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== BEMOAN_VERB) return null;
    bemoanDroppedSnoCone(engine, target);
    return true;
  },

  /** #1023 (drops-mp-feature): the server took `count` shared cones off the ground for this bemoaner (applied once by op there). */
  snoConeBemoaned(row, engine) {
    if (!isSnoCone(row?.classTsid) || !(Number(row.count) > 0)) return null;
    return bemoaned(engine, row.classTsid, row.count) ? true : null;
  },

  save() {
    return { version: 1, daily: { ...daily } };
  },

  restore(slice) {
    const d = slice?.daily || {};
    daily = { day: String(d.day || ''), eaten: Math.max(0, Math.floor(Number(d.eaten) || 0)) };
  },

  /** Tests. */
  _state() {
    return { daily: { ...daily }, last };
  },
  _reset() {
    daily = { day: '', eaten: 0 };
    last = '';
    meltCheckAt = 0;
    demoDone = false;
    mpc = null;
    lift = null;
    toldUntil = 0;
    others.clear();
  },
};
