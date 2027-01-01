/**
 * Spice stacks lying on their streets (#777): the feature that puts them there. Data and rules are
 * js/spice-stacks.js (which stacks, where, and the game-day respawn); it works as the door keys do
 * (features/door-keys-feature.js, G610).
 *
 * Solo: each spot's spice is an ordinary ground stack (engine.dropWorldStack), picked up like any
 * stack. Per spot the feature keeps the stack it put down and when that stack went; on the street
 * it puts a new one down a game day after the last was picked up, and only one.
 *
 * Multiplayer: one stack per spot shared by everyone on the street, held by the realtime server
 * (groddle-afternoon-server spices.go). On each street the client asks spice_sync; the server says
 * which spots hold their stack. They are drawn as shared ground stacks (game.js collects
 * sharedDroppedStacks) and Pick up asks the server (sharedPickup): the first to ask gets it
 * (spice_got, into the pack; the server credits the ledger, credits.go "take"), everyone else sees
 * it go (spice_taken) and come back a game day later (spice_back). Without the server nothing lies
 * there: a shared stack is never the player's own.
 *
 * QA: &spicedemo=<street tsid>|1 goes to that street (1: East Spice) and stands the player a few
 * steps from its first stack; &spicerespawn=<seconds> shortens the solo respawn for a test. Canvas
 * data: spiceMode (solo | shared | pending | off), spiceSpots (lying/spots here), spiceLast
 * (drop:i | taken:i | got:i | gone:i | back:i | refused:i:why), spiceBackIn (ms, first spot).
 */

import { itemName } from '../item-names.js?v=02574403';
import { addItem, ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import {
  SPICE_RESPAWN_MS,
  SPICE_STACKS,
  normalizeSpiceState,
  soloSpiceStep,
  spiceBackIn,
  spiceSpotId,
  spiceSpotIndex,
  spiceStacksOn,
} from '../spice-stacks.js?v=df116e79';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';
import { sharedStreet } from '../shared-street.js?v=db8ffbbe';
import { answerWaitMs, createOnlineRequests } from '../online-request.js?v=5fa7a635';
import { flyOrFloat } from '../gather-flight.js?v=60cb22c8';

export const SPICE_STACKS_FEATURE_ID = 'spice-stacks';
const TICK_MS = 400;

export const SPICE_TEXT = Object.freeze({
  lying: 'Lying here for anyone to take',
  gone: 'Someone picked that up first.',
  offline: 'Not connected: it can wait.',
});

let state = normalizeSpiceState();
let lastTick = 0;
let soloStreet = '';
let demo = { stage: 'idle' };

// Multiplayer.
let client = null;
let unsub = [];
/** street -> Map(i -> { here: boolean }) from the server. */
const book = new Map();
let asked = '';
/** Pick-ups out to the server, keyed street:i (js/online-request.js: an answer after the wait still lands). */
const picking = createOnlineRequests({ waitMs: () => answerWaitMs(client), probe: () => client?.probe?.() });
const pickKey = (street, i) => `${street}:${i}`;

const multiplayer = (engine) => engine?.mode === 'multiplayer';
const labelOf = (cls) => itemName(cls);

/** A public street the spots can be on (no instance, scene or home). */
function openStreet(engine) {
  if (!engine?.player || !engine.streetTsid) return '';
  if (engine.transientInstance?.()) return '';
  if (engine.homeContext?.().inHome) return '';
  return String(engine.streetTsid);
}

/**
 * Online, the open street only while the server knows you on it too (R31): on a street a game holds
 * as its own instance (a Hog Haul's RACE_<match> on its home street) the server has no spots, and a
 * take named for the page's street would be refused.
 */
function onlineOpenStreet(engine) {
  const street = openStreet(engine);
  return street && street === sharedStreet(engine) ? street : '';
}

function respawnMs(engine) {
  const s = Number(engine?.param?.('spicerespawn'));
  return Number.isFinite(s) && s > 0 ? Math.round(s * 1000) : SPICE_RESPAWN_MS;
}

function stackOnGround(engine, street, id) {
  return ownGroundRows(engine, street).some((s) => s.id === id && s.count > 0);
}

function publish(engine, last) {
  if (!engine?.setData) return;
  const street = openStreet(engine);
  const spots = street ? spiceStacksOn(street) : [];
  if (multiplayer(engine)) {
    const here = book.get(street);
    engine.setData('spiceMode', !client || !spots.length ? 'off' : here ? 'shared' : 'pending');
    engine.setData('spiceSpots', spots.length ? `${here ? spots.filter((s) => here.get(s.i)?.here).length : 0}/${spots.length}` : '');
  } else {
    engine.setData('spiceMode', spots.length ? 'solo' : 'off');
    const lying = spots.filter((s) => state.spots[s.i]?.stack && stackOnGround(engine, street, state.spots[s.i].stack)).length;
    engine.setData('spiceSpots', spots.length ? `${lying}/${spots.length}` : '');
    engine.setData('spiceBackIn', spots.length ? String(spiceBackIn(state.spots[spots[0].i], Date.now(), respawnMs(engine))) : '');
  }
  if (last) engine.setData('spiceLast', last);
}

/* Solo */

/** One pass over a street's spots: note a pickup, put a stack down when it is due. */
function soloStep(engine, street, { drop = true } = {}) {
  const spots = spiceStacksOn(street);
  if (!spots.length) return;
  const now = Date.now();
  let changed = false;
  let last = '';
  for (const s of spots) {
    const spot = state.spots[s.i];
    const step = soloSpiceStep(spot, { present: Boolean(spot?.stack) && stackOnGround(engine, street, spot.stack), now, respawnMs: respawnMs(engine) });
    if (step === 'taken') {
      state.spots[s.i] = { stack: '', takenAt: now };
      changed = true;
      last = `taken:${s.i}`;
    } else if (step === 'drop' && drop && engine.dropWorldStack) {
      const res = engine.dropWorldStack(s.classTsid, s.count, s.x, s.y - 4);
      if (res?.ok && res.stack?.id) {
        state.spots[s.i] = { stack: res.stack.id, takenAt: 0 };
        changed = true;
        last = `drop:${s.i}`;
      }
    }
  }
  if (changed) engine.save?.();
  publish(engine, last);
}

/* Multiplayer */

function spotOf(street, i) {
  const row = SPICE_STACKS[i];
  return row && row.street === street ? row : null;
}

function mark(engine, street, i, isHere, last) {
  const here = book.get(street);
  if (here && spotOf(street, i)) here.set(i, { here: isHere });
  if (street === openStreet(engine)) engine.redrawDroppedStacks?.();
  publish(engine, last);
}

function onSpices(engine, msg) {
  const street = String(msg?.street || '');
  if (!street) return;
  const here = new Map();
  for (const k of Array.isArray(msg.spices) ? msg.spices : []) {
    const i = Number(k?.i);
    if (Number.isInteger(i) && spotOf(street, i)) here.set(i, { here: Boolean(k.here) });
  }
  book.set(street, here);
  if (street === openStreet(engine)) engine.redrawDroppedStacks?.();
  publish(engine);
}

function onGot(engine, msg) {
  const street = String(msg?.street || '');
  const i = Number(msg?.i);
  const row = spotOf(street, i);
  picking.take(pickKey(street, i));
  if (!row) return;
  addItem(engine.inv, row.classTsid, row.count);
  const label = labelOf(row.classTsid);
  const line = `You picked up ${row.count}× ${label}.`;
  engine.toast?.(line);
  engine.pushActivity?.(line);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.65, jitter: 0.04 });
  engine.refreshPack?.();
  if (street === openStreet(engine)) flyOrFloat(engine, [[row.classTsid, row.count]], { x: row.x, y: row.y }, () => engine.floatText?.(row.x, row.y - 55, `+${row.count} ${label}`, 0x7dcea0));
  engine.save?.();
  mark(engine, street, i, false, `got:${i}`);
}

function onRefused(engine, msg) {
  const street = String(msg?.street || '');
  const i = Number(msg?.i);
  const why = String(msg?.why || '');
  picking.take(pickKey(street, i));
  if (!spotOf(street, i)) return;
  if (why === 'gone') {
    engine.toast?.(SPICE_TEXT.gone, 2400);
    mark(engine, street, i, false, `refused:${i}:${why}`);
    return;
  }
  publish(engine, `refused:${i}:${why}`);
}

function attach(engine, c) {
  client = c;
  const each = (fn) => (msg) => {
    const street = String(msg?.street || '');
    const i = Number(msg?.i);
    if (spotOf(street, i)) fn(street, i);
  };
  unsub = [
    c.on('msg:spices', (msg) => onSpices(engine, msg)),
    c.on('msg:spice_got', (msg) => onGot(engine, msg)),
    // R3: owed until saved (groddle-afternoon-server owe.go): the ledger has it, so the pack gets it whatever socket is next.
    c.owed?.('spice_got', (msg) => onGot(engine, msg)),
    c.on('msg:spice_taken', each((street, i) => mark(engine, street, i, false, `gone:${i}`))),
    c.on('msg:spice_back', each((street, i) => mark(engine, street, i, true, `back:${i}`))),
    c.on('msg:spice_refused', (msg) => onRefused(engine, msg)),
    c.on('roster', ({ street }) => {
      if (!street) {
        // Off the street or the socket dropped: what lies there is unknown until the next sync.
        if (asked) {
          book.delete(asked);
          asked = '';
          engine.redrawDroppedStacks?.();
          publish(engine);
        }
        return;
      }
      if (street === asked) return;
      asked = street;
      if (spiceStacksOn(street).length) c.send('spice_sync', { street });
    }),
  ];
}

function ensureClient(engine) {
  if (client) return client;
  const c = engine.query?.('realtimeClient');
  if (c) attach(engine, c);
  return client;
}

/** The shared stacks to draw here: each spot whose stack the server says is lying there. */
export function sharedSpiceStacks(street) {
  const here = book.get(street);
  if (!here) return [];
  return spiceStacksOn(street)
    .filter((s) => here.get(s.i)?.here)
    .map((s) => ({
      id: spiceSpotId(s.i),
      streetTsid: street,
      classTsid: s.classTsid,
      count: s.count,
      x: s.x,
      y: s.y - 4,
      droppedAt: 0,
      shared: true,
      subtitle: SPICE_TEXT.lying,
    }));
}

/* QA */

function demoStreet(engine) {
  const raw = engine.param?.('spicedemo');
  if (!raw) return '';
  return raw === '1' ? 'GM413SQ6LRN58' : String(raw);
}

function demoStep(engine) {
  const tsid = demoStreet(engine);
  if (!tsid || demo.stage === 'done') return;
  if (demo.stage === 'idle') {
    if (!engine.streetExists?.(tsid) || !spiceStacksOn(tsid).length) {
      demo = { stage: 'done' };
      engine.setData?.('spiceDemo', 'unknown-street');
      return;
    }
    demo = { stage: 'away' };
    engine.setData?.('spiceDemo', 'travelling');
    if (engine.streetTsid === tsid) demo = { stage: 'place', at: Date.now() + 300 };
    else {
      (async () => {
        const ok = await engine.enter(tsid);
        if (ok !== false || demo.stage !== 'away') return;
        demo = { stage: 'done' };
        engine.setData?.('spiceDemo', 'trip-failed');
      })();
    }
    return;
  }
  if (demo.stage === 'place' && Date.now() >= demo.at && engine.player) {
    const s = spiceStacksOn(tsid)[0];
    engine.player.x = s.x - 110;
    engine.player.y = s.y - 2;
    engine.player.vx = 0;
    engine.player.vy = 0;
    engine.snapCamera?.();
    demo = { stage: 'done' };
    engine.setData?.('spiceDemo', 'placed');
  }
}

/* Feature */

export const spiceStacksFeature = {
  id: SPICE_STACKS_FEATURE_ID,

  save() {
    return state;
  },

  restore(slice) {
    state = normalizeSpiceState(slice || {});
  },

  onStreetEnter(street, engine) {
    if (demo.stage === 'away' && engine.streetTsid === demoStreet(engine)) demo = { stage: 'place', at: Date.now() + 500 };
    if (multiplayer(engine)) {
      ensureClient(engine);
      publish(engine);
      return;
    }
    soloStreet = openStreet(engine);
    lastTick = 0;
  },

  onStreetClear(engine) {
    // A stack picked up just before leaving still counts from when it went.
    if (!multiplayer(engine) && soloStreet) soloStep(engine, soloStreet, { drop: false });
    soloStreet = '';
  },

  onTick(_dtMs, now, engine) {
    if (!engine.started) return;
    demoStep(engine);
    if (now - lastTick < TICK_MS) return;
    lastTick = now;
    if (multiplayer(engine)) {
      if (ensureClient(engine)) picking.expire();
      return;
    }
    const street = openStreet(engine);
    if (!street) return;
    soloStreet = street;
    soloStep(engine, street);
  },

  /** game.js refreshDroppedWorldItems (collected): this street's shared spice stacks, multiplayer only. */
  sharedDroppedStacks(tsid, engine) {
    if (!multiplayer(engine) || !client) return null;
    const street = onlineOpenStreet(engine);
    if (!street || String(tsid || '') !== street) return null;
    const out = sharedSpiceStacks(street);
    return out.length ? out : null;
  },

  /** game.js pickupDroppedWorldItem: a shared spice stack goes to the first to ask the server. */
  sharedPickup(target, engine) {
    const i = spiceSpotIndex(target?.state?.id || target?.worldItemId);
    if (i < 0 || !multiplayer(engine)) return null;
    const street = onlineOpenStreet(engine);
    if (!client || !spotOf(street, i)) return null;
    if (client.state !== 'online') {
      engine.toast?.(SPICE_TEXT.offline, 2400);
      return false;
    }
    const key = pickKey(street, i);
    const out = picking.get(key);
    if (out && !out.late) return true;
    picking.open(key, { street, i });
    if (picking.send(key, () => client.send('spice_take', { street, i })) !== 'sent') {
      engine.toast?.(SPICE_TEXT.offline, 2400);
      return false;
    }
    return true;
  },
};

/** Tests: start a fresh session (state, book, client). */
export function resetSpiceStacksForTest() {
  state = normalizeSpiceState();
  lastTick = 0;
  soloStreet = '';
  demo = { stage: 'idle' };
  for (const off of unsub) off?.();
  unsub = [];
  client = null;
  book.clear();
  asked = '';
  picking.clear();
}
