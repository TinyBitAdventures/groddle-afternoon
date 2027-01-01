/**
 * Stacks dropped on a public street, or at a player's home (their home
 * street, report #173; their house with its back yard and their Tower's
 * floors, G1190), are everyone's in multiplayer (register G332): a drop goes through the realtime server
 * (groddle-afternoon-server/drops.go, whose header lists the messages and
 * the source rules) to the site's ledger (src/LedgerDrop.php), every player
 * on the street sees the stack, and the first pickup wins. The pure rules
 * and words are js/drops-mp.js.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * this feature answers nothing, so every drop is the player's own as always.
 * In multiplayer the same holds for a private place (a party space, a race),
 * for food the owner drops on their own home street
 * (their animals there eat it from their own stacks: js/drops-mp.js), for a class the ledger does not carry, a note
 * (its writing would not travel), and whenever the server is out of reach: game.js drops those as it
 * always did.
 *
 * game.js asks three hooks: sharedDrop (dropPackItem, before the pack
 * changes: true when the drop went to the server), sharedPickup
 * (pickupDroppedWorldItem: true when it is a shared stack) and
 * sharedDroppedStacks (refreshDroppedWorldItems: the shared stacks to draw
 * beside the player's own). Pick up how many (G560): the count chosen, cut
 * to what fits the pack, goes with the pickup; the rest stays on the ground
 * and everyone on the street sees its new count (ground_left). Nothing leaves or enters the pack until the
 * server says the site moved it (ground_dropped, ground_taken, ground_back);
 * each applies once through the trade slice's applied list (ledgerReceipt),
 * and on every connect the site's list brings any answer that was missed.
 *
 * Piggies: a street Piggy eats a shared stack of food as the source's did
 * (items/npc_piggy.js onContainerItemAdded 1393-1411, onFoodPathing
 * 1482-1500): the server decides which Piggy and when and takes one off the
 * stack (drops.go ground_eaten); here the stack shrinks and the Piggy walks
 * over and chews (animal-mood-feature sharedAnimalEvent). Each page's own
 * Piggies (animal-mood-feature) still eat only the stacks in
 * engine.droppedItems, the player's own.
 *
 * Decoration Mode (R50, G1224 #655): the owner moving a stack dropped in their house or on a
 * Tower floor for everyone claims it (claimSharedStack): the server's first pickup has it whole,
 * as HandOfDecorator.as dragged any stack the owner could pick up, and the site's answer sets it
 * down where it was moved, in the owner's save and locked to them (house_lock, takeable.js
 * 179-198), joining a like stack it was laid on (#593). The pack never holds it, so a full pack
 * splits nothing; an answer that never came comes through the site's list on the next connect and
 * lands in the pack (sync): nothing is made twice or lost.
 *
 * The pack's drop prompt (game.js asks sharedDropPrompt) reads the drop
 * verb's tooltip, "Drop it on the ground.", when the stack is dropped for
 * everyone: shared stacks never merge.
 *
 * A drop shows at once (Austin 2026-11-24, "make it feel instant"): its count leaves the pack's view
 * (packHeld, game.js renderPackBar) and its stack shows where it lands, on the like stack it will join
 * or on its own (list), while the server weighs it; a floor move shows at its new spot the same way.
 * That is display only: the pack, the save and the ledger change on the server's answer as before
 * (apply). A refusal, a timeout or a lost connection puts the count back in the pack's view and takes
 * the stack away; a settled answer swaps it for the real one. Decoration Mode's move of a shared stack
 * onto a shelf or table (claim) shows the same way: off the floor at once and on the shelf, locked, on
 * the like stack it joins (ownStackGrowth) or on its own; refused or timed out, it is back on the floor
 * where it was (a late answer still sets it on the shelf, once). The drops wait their turn in the queue
 * (the server weighs one drop at a time per player, and the save is written before each), each shown
 * from the moment it is dropped.
 *
 * The owner's Crafty Bot (G1316, report #753): set down in the house or on the home street it fetches
 * from the shared floor as Glitch's bot took from the whole location (npc_crafty_bot.js findItem
 * 1885-1932, pickupStack 2555-2600). Its take is the owner's pickup (craftybotSharedTake): the server
 * weighs it as any (one taker, the owner's ledger), everyone there sees the stack shrink or go, and
 * the answer lands in the bot's job, not the pack (the site counts the job's holder as the save's,
 * LedgerMath::holdings). An answer that comes after the bot stopped waiting lands in the pack.
 *
 * A Sno Cone on the shared ground (#1023, R50): Bemoan goes to the server (drops_cones.go ground_bemoan),
 * which takes the stack off the ground for everyone, one bemoaner only (sno_cone_blue.js verbs.bemoan
 * 64-100, apiDelete 334-338); the settled answer's iMG is applied once by its op (ledgerReceipt) through
 * sno-cones-feature's snoConeBemoaned. The melt is the server's too (onMelt 30 minutes after the drop,
 * verbs.drop 160); this page only stops drawing a cone past its time (sharedSnoConeMelted).
 *
 * QA: canvas data sharedStacks, dropState (none|dropping|picking|claiming), dropLast,
 * dropEaten (the last bite: id:left:pig), dropPending (drops shown, not yet answered);
 * window.groddleDrops.
 */

import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ITEM_CATALOG, addItem, countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { TOOL_CONDITION_CATALOG, copyTag, copyTags, leavingCopyTag, leavingToolWear, receiveToolCopy, setCopyTag, takeToolCopy } from '../tools.js?v=b7d8e78e';
import { GIFT_WRAPPED } from '../gifts.js?v=bdc64a34';
import { GROUND_NOTE_TEXT, NOTE_CLASS, noteCopyWords, noteDropWire } from '../ground-notes.js?v=ecf380c9';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { ownGroundPlaces, ownGroundRows, pruneOwnGround } from '../ground-stacks.js?v=22792362';
import { HOME_KINDS } from '../home-kinds.js?v=c82a73fb';
import { homeRoomKey, homeRoomNo, readRoomStreet, readRoomVisit } from '../home-rooms.js?v=6bb87bd6';
import { stackUnits } from '../whole-stack.js?v=504c2e5e';
import { pileMaxOf } from '../world-items.js?v=db0b7e34';
import { PLAY_HERE_STATES, createOnlineRequests, offlineLine, sharedOffline, shiftAnswerWaitMs } from '../online-request.js?v=5fa7a635';
import { DROP_OP, DROP_QUEUE_MAX, DROP_TEXT, atticPickupRule, bucketTake, dropEffect, dropLockedNow, dropRefusalText, eatenStack, groundFrom, homeFloorOf, homePlaceOf, isFloorPlace, isHallClubStreet, isOwnerOnlyStack, isPublicStreet, likeSharedStack, normalizeGroundStack, normalizeItem, normalizeMine, pickupAsk, pigAnimalKey, shareReason, stackAt, stackLeft, towerHintDue, ledgerFloorOf, strandedRooms } from '../drops-mp.js?v=08f86f56';
import { greyPickup, rarePickupRule } from '../ground-rules.js?v=b2803917';
import { GUESTS_TEXT, GUESTS_VERB, guestsMayTakeRow, withGuestsRow } from '../guests-may-take.js?v=39dde823';
import { TREEHOUSE_STORE_TEXT, inTreehouseStore } from '../treehouse-store.js?v=f6203f08';

export const DROPS_MP_FEATURE_ID = 'drops-mp';
const TABLE_URL = 'assets/content/trade-items.json';
const SYNC_EVERY_MS = 60000;
const WAIT_MS = 15000;
/** Lane roofkeep: the most stacks one carry moves (drops_carry.go carryMax). */
const CARRY_MAX = 60;
/** #1086: how long a drop given up as unanswered may still be answered (ledger.go dropAsk takes up to about 16 s more). */
const LATE_DROP_MS = 45000;
/** G1327: homes_unexpand's one shift (inc_homes.js:170), and how a shift refused as busy is asked again. */
const SHIFT_DX = 150;
const SHIFT_TRIES = 10;
const SHIFT_AGAIN_MS = 1000;
/** #1021: how many places' floors a window keeps from this session for while it waits on Play here. */
export const SEEN_FLOORS = 12;
/**
 * #733 (Austin's ruling 2026-11-27): states where the window waits on Play here (js/online-request.js
 * PLAY_HERE_STATES). The floor last seen stays drawn, not interactive, until Play here; Glitch asked
 * for a reload after a long silence and never emptied the room (NetController.as 596-603). A drop
 * that reconnects by itself still clears and re-syncs on hello.
 */
export { PLAY_HERE_STATES };

let multiplayer = false;
/** What older saves left in friends' rooms was looked for since the save was read (bringStranded). */
let strandedLooked = false;
/** #831: the owner was told once that visitors can pick up what is left on their Tower floor (kept in the save). */
let towerHintShown = false;

function itemLabel(c, n = 1) {
  return itemName(c, n);
}

/** Writes the save and waits for it, so the ledger has seen what the drop takes (savedThrough, R28). */
export async function persist(engine, store = saveStore) {
  engine.save?.();
  return savedThrough(store);
}

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  let table = null;
  let tableLoading = null;
  /** The street the server last listed and its stacks (id -> stack). */
  let street = '';
  const stacks = new Map();
  /** #733: the window waits on Play here; the stacks above are the last floor it saw, drawn only. */
  let frozen = false;
  /**
   * #1021: the floors of the other places seen this session (realtime street -> its stacks as last seen),
   * newest last, up to SEEN_FLOORS. A window that waits on Play here draws the one for the place it is
   * in, so walking back into a house never shows its floor empty because nothing was fetched.
   */
  const seenFloors = new Map();
  /** The drop the server is weighing: { ref, c, n, r?, x, y, at }. */
  let dropping = null;
  /**
   * #1086 (R76): drops given up as unanswered (WAIT_MS) while the server may still settle them (ledger.go
   * dropAsk: 3 tries x 5 s), by ref. A late answer is its own drop's: it names that drop's bag, and never
   * ends the drop then in flight. A bag's drop keeps its bag marked and out of the pack until then.
   */
  const lateDrops = new Map();
  /**
   * G1192: drops sent while one is being weighed wait here and go in order, each when the last is
   * answered and the server's rate allows (DROP_RATE): { street, classTsid, count, x, y, copy }.
   */
  const queue = [];
  /** The client's copy of drops.go's per-player bucket (drops and pickups alike). */
  const rate = { tokens: 0, at: 0 };
  let pumpTimer = null;
	/** Pending ground_eat requests by stack id -> { prev, at } so overlapping piggies cannot double-eat a stack and server rejections restore it. */
	const eating = new Map();
	/** The stack a pickup asked for: { id, at }. */
  let picking = null;
  /** The owner's floor-to-floor move the server is weighing: { id, at }. */
  let moving = null;
  /** #891: the server carries a note's words (ground_state "notes"), so a note goes down for everyone. */
  let notesShared = false;
  /** A wrapped Gift Box goes down for everyone here (ground_state "presents"). */
  let presentsShared = false;
  let openShared = false; // I1613: this server keeps what the owner lets guests take off a table
  /** #891: the Write on the server is weighing: { id, at }. */
  let writing = null;
  /** #1023: the Sno Cone Bemoan the server is weighing: { id, at }. */
  let bemoaning = null;
  let feedingBaby = null;
  /** #964: the Crafty Bot's wears the server is weighing, by stack: { was, shown }. */
  const wearing = new Map();
  let lastLine = '';
  let lastEaten = '';
  // G1327: un-expands told to the server (drops.go ground_shift), one at a time, and how the last one went.
  const shifts = [];
  let shiftLast = '';
  // Lane roofkeep: the carry the server is weighing (drops_carry.go, one at a time) and how the last one went.
  let carrying = null;
  let carryLast = '';
  // R26: the one sent waits on js/online-request.js, as long as drops_shift.go can take (shiftAnswerWaitMs);
  // past it the next goes, and an answer that comes after is still its own shift's.
  const shiftReqs = createOnlineRequests({ waitMs: shiftAnswerWaitMs });
  let syncing = false;
  let syncedAt = 0;
  let refN = 0;
  /**
   * Drops shown before the server answers, in order: { key, id ('pend-<n>', the stack drawn), street, c,
   * n (out of the pack's view), sx, y (where it lands, as the server keeps x), target (the stack it is
   * drawn joining: a server id or an earlier one's 'pend-' id), joinN, restN (drawn on its own), op
   * (once settled: the real stack it lies in, its own or the one it joined), at, done }.
   */
  const pending = [];
  let pendN = 0;
  /**
   * Decoration Mode's claims shown before the server's answer, in order (sent one at a time: the
   * server weighs one pickup per player): { id ('pend-claim-<n>', the stack drawn on the shelf), sid
   * (the shared stack), c, n, tsid, x, y, on, into, sent, done }.
   */
  const claims = [];
  let claimTimer = null;
  /** A claim whose answer did not come in time, by shared stack id: a late answer still sets it on the shelf. */
  const lateClaims = new Map();

  function loadTable() {
    if (table || tableLoading) return tableLoading;
    tableLoading = fetchRetry(TABLE_URL, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((t) => { table = t && t.items ? t : { items: {}, untradeable: {} }; })
      .catch(() => { tableLoading = null; });
    return tableLoading;
  }
  loadTable();

  function publish() {
    engine.setData?.('sharedStacks', String(stacks.size));
    engine.setData?.('dropState', dropping ? 'dropping' : picking?.claim ? 'claiming' : picking ? 'picking' : 'none');
    engine.setData?.('dropQueue', String(queue.length));
    engine.setData?.('dropLast', lastLine);
    engine.setData?.('dropEaten', lastEaten);
    engine.setData?.('dropPending', String(pending.filter((q) => !q.done).length));
    engine.setData?.('dropShift', shiftLast);
    engine.setData?.('dropCarry', carryLast);
    // #831: QA, whether this save was told the Tower floor hint.
    engine.setData?.('dropTowerHint', towerHintShown ? '1' : '0');
  }

  /** The pack's view of what the drops shown take out of it ({ class: n }), or null. */
  function held() {
    const out = {};
    for (const q of pending) if (!q.done) out[q.c] = (out[q.c] || 0) + q.n;
    return Object.keys(out).length ? out : null;
  }

  /** The drops shown changed: the done ones go, the pack and the stacks are drawn again. */
  function pendingChanged() {
    for (let i = pending.length - 1; i >= 0; i -= 1) if (pending[i].done) pending.splice(i, 1);
    for (let i = claims.length - 1; i >= 0; i -= 1) if (claims[i].done) claims.splice(i, 1);
    engine.refreshPack?.();
    redraw();
  }

  /** A drop shown ends (answered, refused, given up): its count shows in the pack again until the answer applies. */
  function endPending(q, { quiet = false } = {}) {
    if (!q || q.done) return;
    q.done = true;
    // R76 (#1086): a bag's drop that ends with no answer applied (refused, given up, left behind): the bag stays.
    if (q.bag && !q.settled) engine.query?.('packBagStays', q.bag, engine);
    // The drops shown on it, and those waiting to be set on it, are on its real stack now (or, refused, on their own).
    const now = q.op && stacks.has(q.op) ? q.op : null;
    for (const o of pending) if (o.target === q.id) o.target = now;
    for (const w of queue) {
      if (w.into !== q.id) continue;
      w.into = now;
      if (!now) w.merge = false;
    }
    if (!quiet) pendingChanged();
  }

  function endAllPending() {
    if (!pending.length && !claims.length && !moving) return;
    for (const q of pending) endPending(q, { quiet: true });
    for (const q of claims) q.done = true;
    moving = null;
    pendingChanged();
  }

  /** The like stack of the save a claim shown joins on its shelf (setDownStack's into), and how many it takes there. */
  function claimJoin(q) {
    if (!q.into) return null;
    const row = ownGroundRows(engine, q.tsid).find((r) => r?.id === q.into && r.classTsid === q.c && Number(r.count) > 0);
    if (!row) return null;
    const k = Math.max(0, Math.min(q.n, pileMaxOf(q.c) - Number(row.count)));
    return k > 0 ? { row, k } : null;
  }

  /** What the claims shown add to the save's own stacks at a place ({ row id: n }), or null (game.js draws them so). */
  function ownGrowth(tsid) {
    const out = {};
    for (const q of claims) {
      if (q.done || q.tsid !== tsid) continue;
      const j = claimJoin(q);
      if (j) out[j.row.id] = (out[j.row.id] || 0) + j.k;
    }
    return Object.keys(out).length ? out : null;
  }

  /** The claims shown on their shelf or table at a place, each on its own (what does not join a stack of the save). */
  function claimsShown(tsid) {
    const out = [];
    for (const q of claims) {
      if (q.done || q.tsid !== tsid) continue;
      const n = q.n - (claimJoin(q)?.k || 0);
      if (n > 0) out.push({
        id: q.id,
        streetTsid: tsid,
        classTsid: q.c,
        count: n,
        x: q.x,
        y: q.y,
        ...(q.on != null ? { on: q.on } : {}),
        ...(q.float === true ? { float: true } : {}),
        ...(q.rot ? { rot: q.rot } : {}),
        ...(q.flip === true ? { flip: true } : {}),
        ...(q.band ? { band: q.band } : {}),
        droppedAt: q.at,
        decor: true,
        pending: true,
        pendingDecor: true,
        shared: true,
      });
    }
    return out;
  }

  /** The stack a drop shown joins, as an id in `map` (an earlier shown one now settled is its real stack), or null. */
  function targetIn(q, map) {
    if (!q.target) return null;
    if (map.has(q.target)) return q.target;
    const t = pending.find((o) => o.id === q.target);
    return t?.op && map.has(t.op) ? t.op : null;
  }

  function me() {
    const m = client.me || {};
    return { id: Number(m.id) || 0, name: String(m.name || '') };
  }

  /**
   * #846: what lies on every floor of my own house and Tower as the site last listed it (homes/drops),
   * for a whole-home picture's floors I am not on: the realtime server tells this page only the floor
   * it stands on. { at, rows: [{ room, floor, stack }] } or null.
   */
  let shotRows = null;

  /** #846: before a whole-home picture (js/home-shot-render.js prepareHomeShot), my floors' stacks read afresh. */
  async function prepareShot() {
    const mine = me().id;
    try {
      const answer = await account.homeFloorDrops();
      const rows = [];
      for (const raw of Array.isArray(answer?.stacks) ? answer.stacks : []) {
        const place = ledgerFloorOf(raw?.street);
        if (!place || place.owner !== mine) continue;
        const stack = normalizeGroundStack({ ...raw, by: { id: raw.by, name: raw.name } }, String(raw.street), mine);
        if (stack) rows.push({ room: place.room, floor: place.floor, stack });
      }
      shotRows = { at: Date.now(), rows };
    } catch (err) {
      // The picture is drawn with what was last listed.
      console.warn('[drops-mp]', err?.message || err);
    }
  }

  /**
   * #1608: the floor of my own house or Tower the server listed last (`street`), as it keeps it now, in
   * place of the site's older list of that floor: a stack picked up there no longer draws on it from the
   * floor under it (homes-feature towerUpstairsLayer, upstairsLayer). The next prepareShot reads the site again.
   */
  function keepShotFloor() {
    const place = homePlaceOf(street);
    if (!place || place.owner !== me().id || (place.room !== 'tower' && place.room !== 'interior')) return;
    const rows = (shotRows?.rows || []).filter((r) => r.room !== place.room || r.floor !== place.floor);
    for (const stack of stacks.values()) rows.push({ room: place.room, floor: place.floor, stack: { ...stack } });
    shotRows = { at: Date.now(), rows };
  }

  /** #846: the stacks on `room` ('interior' | 'tower') floor `floor` of my home, x as the site keeps it (a house's ground floor: from the house). */
  function shotStacks(room, floor) {
    keepShotFloor();
    return (shotRows?.rows || []).filter((r) => r.room === room && r.floor === floor).map((r) => ({ ...r.stack }));
  }

  /** The stack drawn for a drop shown, on its own. */
  function shownOwn(q, n) {
    const by = me();
    return { id: q.id, streetTsid: q.street, classTsid: q.c, count: n, x: q.sx, y: q.y, droppedAt: q.at, shared: true, pending: true, ...(q.float === true ? { float: true } : {}), ...(q.open === true ? { open: true } : {}), by, subtitle: `${DROP_TEXT.by(by.name || 'you')} · ${n} in this pile` };
  }

  /**
   * The place's stacks as they are drawn now (as the server keeps them): the server's, with each drop
   * shown on the stack it joins or on its own, and the floor move under way at its new spot.
   */
  function view(p = here()) {
    const out = new Map(stacks);
    if (!p || street !== p.street) return out;
    for (const q of pending) {
      if (q.done || q.street !== p.street) continue;
      const tid = targetIn(q, out);
      let rest = q.restN;
      if (tid && q.joinN > 0) out.set(tid, stackLeft(out.get(tid), out.get(tid).count + q.joinN));
      else rest += q.joinN;
      if (rest > 0) out.set(q.id, shownOwn(q, rest));
    }
    // A stack being set on a shelf or table is off the floor at once.
    for (const q of claims) if (!q.done) out.delete(q.sid);
    const s = moving && out.get(moving.id);
    if (s) {
      const t = moving.into ? out.get(moving.into) : null;
      const k = t ? moving.k : 0;
      if (t && k > 0 && !moving.joinSeen) out.set(t.id, stackLeft(t, t.count + k));
      if (s.count - k > 0) out.set(s.id, { ...stackLeft(s, s.count - k), x: moving.sx, y: moving.y });
      else out.delete(s.id);
    }
    return out;
  }

  /**
   * G1224: one redraw for a burst of changes (a house's floor holds any number of stacks, and joining
   * one the server may send many at once): every change asks, the stacks are drawn once, next frame.
   */
  let redrawDue = false;
  function redraw() {
    publish();
    if (redrawDue) return;
    redrawDue = true;
    const go = () => {
      redrawDue = false;
      engine.redrawDroppedStacks?.();
    };
    if (typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && !document.hidden) requestAnimationFrame(go);
    else setTimeout(go, 0);
  }

  function tell(line, ms = 3200) {
    lastLine = line;
    engine.toast?.(line, ms);
    engine.pushActivity?.(line);
    publish();
  }

  /**
   * Where drops are everyone's now, or null (a private place, not joined): { street: the realtime
   * street, key: the game's own name for its stacks (engine.dropTsid), ox: the x the server's stack
   * positions start from, ownHome }. A public street is itself. A home place (report #173, G1190) is
   * HOME_<owner>, HOUSE_<owner> or TOWER_<owner>_<floor> on the server and the game's own scene for
   * it (RH_HOME_EXT, RH_HOME_INT, a Tower floor's RH_HOME_TOWER_<n>, or a visit's MPH_<owner>...),
   * as home-street-mp-feature homeDropOrigin says which home, room and floor that scene is: x from
   * the house on the home street and in the house, a Tower floor's own.
   */
  function here() {
    if (client.state !== 'online') return null;
    return placeOf(String(client.street || ''));
  }

  /** #733: where the stacks drawn are: here() online, or the last floor seen while the window waits on Play here. */
  function drawnHere() {
    if (client.state === 'online') return here();
    if (!frozen) return null;
    frozenFloorHere();
    return street ? placeOf(street) : null;
  }

  /** #1021: the floor of the place left kept (its last stacks), for a window that waits on Play here. */
  function rememberFloor() {
    if (!street) return;
    keepShotFloor();
    seenFloors.delete(street);
    seenFloors.set(street, new Map(stacks));
    while (seenFloors.size > SEEN_FLOORS) seenFloors.delete(seenFloors.keys().next().value);
  }

  /**
   * #1021: a window waiting on Play here (frozen) that walks into another place it saw this session
   * draws that place's last floor, not an empty one; the floor it leaves is kept the same way. True
   * when the floor drawn changed.
   */
  function frozenFloorHere() {
    if (!frozen || (street && placeOf(street))) return false;
    for (const s of seenFloors.keys()) {
      if (!placeOf(s)) continue;
      const floor = seenFloors.get(s);
      rememberFloor();
      seenFloors.delete(s);
      street = s;
      stacks.clear();
      for (const [id, st] of floor) stacks.set(id, st);
      return true;
    }
    return false;
  }

  /** The place of realtime room `s` when it is the scene this game shows (here() for the room joined). */
  function placeOf(s) {
    const scene = String(engine.streetTsid || '');
    if (!s || !scene) return null;
    if (isPublicStreet(s)) return s === scene ? { street: s, key: s, ox: 0, ownHome: false } : null;
    // #2037 (Austin Option A): Group Hall Rooms (HALLCLUB_<job>) share drops for members and Open House visitors.
    if (isHallClubStreet(s)) return s === scene ? { street: s, key: String(engine.dropTsid || scene), ox: 0, ownHome: false } : null;
    // An apartment, a treehouse, a model home, or an extra Quarter lot (js/home-rooms.js): that very room, its owner's own scene or a visit's.
    const room = readRoomStreet(s);
    if (room) {
      const visit = readRoomVisit(scene);
      const own = !visit && (scene === HOME_KINDS[room.kind].scene || scene === homeRoomKey(room.kind, room.room)) && homeRoomNo(room.kind) === room.room && room.owner === me().id;
      if (!own && !(visit && visit.owner === room.owner && visit.kind === room.kind && visit.room === room.room)) return null;
      let ox = 0;
      if (room.kind === 'lot') {
        const o = engine.query?.('homeDropOrigin', engine);
        ox = Number(o?.houseX);
        if (!Number.isFinite(ox)) return null;
        ox = Math.round(ox);
      }
      return { street: s, key: String(engine.dropTsid || scene), ox, ownHome: own };
    }
    const place = homePlaceOf(s);
    if (!place) return null;
    const o = engine.query?.('homeDropOrigin', engine);
    // R5 (G1313): a floor of the house is matched by its floor as a Tower floor is; an upper floor's x is its own.
    if (!o || Number(o.owner) !== place.owner || o.room !== place.room || (place.room !== 'street' && (Number(o.floor) || 0) !== place.floor)) return null;
    const ox = place.room === 'tower' || place.floor > 0 ? 0 : Number(o.houseX);
    if (!Number.isFinite(ox)) return null;
    return { street: s, key: String(engine.dropTsid || scene), ox: Math.round(ox), ownHome: o.own === true };
  }

  /**
   * Why a class dropped here stays the player's own, or '' when it is dropped for everyone. Food
   * is the trade table's (include/food.js, what the original's Piggies ate from the ground).
   */
  function reasonAt(p, c) {
    return shareReason(c, table, { street: p.street, ownHome: p.ownHome, notes: notesShared, presents: presentsShared });
  }

  /** A stack of the server's, where this game draws it. */
  function shown(s) {
    return stackAt(s, here()?.ox || 0);
  }

  /**
   * The chosen tool (its copy, pack order) moves last just before it leaves, so its own wear is
   * the one that goes (js/tools.js takeToolCopy); null leaves the last one, as before.
   * #1928: also mark that copy's exact bag/pack slot via packTakeUnit so layoutPack empties the
   * dragged/chosen slot instead of defaulting to the last copy in another bag.
   */
  function leaveCopy(c, copy) {
    if (!TOOL_CONDITION_CATALOG[c] || !engine.toolState) return;
    if (copy == null) return;
    if (copy < countItem(engine.inv, c)) {
      engine.query?.('packTakeUnit', c, copy, 1, engine, { first: true });
      takeToolCopy(engine.toolState, c, { copy });
    }
  }

  /** #891: the pack note whose words a drop carried (the last such), or null. */
  function noteCopyIndex(t) {
    if (!engine.toolState) return null;
    const want = noteDropWire(noteCopyWords(t, me().id));
    const list = copyTags(engine.toolState, NOTE_CLASS);
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const w = noteDropWire(list[i]);
      if (w.title === want.title && w.body === want.body) return i;
    }
    return null;
  }

  /**
   * R50: a claimed stack (Decoration Mode) set down in the owner's save where it was moved: true when
   * it is down. Its tool wear and one copy's words go with it, as an own drop keeps them (dropOwn).
   */
  function setDownClaim(claim, item, sounded = false) {
    const it = normalizeItem(item);
    if (!it || !claim?.tsid || typeof engine.placeOwnStack !== 'function') return false;
    const res = engine.placeOwnStack(claim.tsid, it.c, it.n, {
      x: claim.x,
      y: claim.y,
      on: claim.on ?? null,
      into: claim.into ?? null,
      ...(claim.float === true ? { float: true } : {}),
      ...(claim.rot ? { rot: claim.rot } : {}),
      ...(claim.flip === true ? { flip: true } : {}),
      ...(claim.band ? { band: claim.band } : {}),
      ...(it.r != null ? { points: Array(it.n).fill(it.r) } : {}),
      ...(it.t != null && it.n === 1 ? { tags: [it.t] } : {}),
      ...(Number(it.fed) > 0 ? { fed: Math.floor(Number(it.fed)) } : {}),
    });
    if (!res?.ok) return false;
    if (!sounded) engine.playSound?.('ITEM_DROP', { volume: 0.45 });
    engine.save?.();
    const what = it.n === 1 ? itemLabel(it.c) : itemLabel(it.c, it.n);
    tell(claim.closing ? GUESTS_TEXT.off(what) : DROP_TEXT.claimed(it.n, what));
    engine.query?.('homeStackClaimed', res.id, engine);
    return true;
  }

  /**
   * One settled op: true when it was applied now (`copy`: the tool chosen for a drop; `claim`: where
   * Decoration Mode sets a stack taken whole, R50; when it can't go there it comes to the pack).
   */
  function apply(op, side, item, at = null, copy = null, claim = null, { sounded = false, bot = null, bag = '', why = '', open = false } = {}) {
    if (!op || engine.query?.('ledgerReceipt', op, engine) !== true) return false;
    if (side === 'took' && claim && setDownClaim(claim, item, sounded)) return true;
    // G1316: the Crafty Bot's take goes into its job (and is saved there); one it stopped waiting for, to the pack.
    if (side === 'took' && bot) {
      const it = normalizeItem(item);
      if (it && bot(it) === true) {
        engine.save?.();
        publish();
        return true;
      }
    }
    const fx = dropEffect(side, item, itemLabel, why);
    if (!fx) return false;
    const inv = engine.inv;
    // A wrapped Gift Box moves with what is inside: out of (or into) the gifts slice and the pack (gifts-feature).
    if (item.c === GIFT_WRAPPED) {
      if (side === 'dropped') engine.query?.('giftBoxOut', item.ref || '', item.box || [], engine);
      else engine.query?.('giftBoxIn', { id: op, items: item.box || [], at: Date.now() }, engine);
      if (at && Number.isFinite(at.x)) engine.floatText?.(at.x, at.y - 55, `${side === 'dropped' ? '−' : '+'}1 ${itemLabel(item.c)}`, side === 'dropped' ? 0xf2c879 : 0x7dcea0);
      if (!sounded) engine.playSound?.(fx.sound, { volume: 0.6 });
      engine.refreshPack?.();
      engine.save?.();
      tell(fx.line);
      return true;
    }
    // #891: a note dropped with no copy named (an answer that came late, or on the next load) is the one with its words.
    if (side === 'dropped' && copy == null && item?.c === NOTE_CLASS && item.t) copy = noteCopyIndex(item.t);
    for (const [c, d] of Object.entries(fx.pack)) {
      if (d < 0 && side === 'dropped') {
        leaveCopy(c, copy);
        // #1928: keep queued copy ranks aligned after an earlier copy of the same class leaves.
        if (Number.isInteger(copy) && TOOL_CONDITION_CATALOG[c]) {
          for (const w of queue) if (w.classTsid === c && Number.isInteger(w.copy) && w.copy > copy) w.copy -= 1;
        }
      }
      if (d > 0) addItem(inv, c, d);
      else removeItem(inv, c, Math.min(countItem(inv, c), -d));
    }
    // R76 (#1086): a bag's drop answered for that bag takes that bag's row with the count (bags-feature packBagGoes).
    if (side === 'dropped' && bag && item?.n === 1) engine.query?.('packBagGoes', bag, engine);
    // G605: a Plop picked up brings its seeds (its words) into the pack's Plop table (animal-husbandry-feature).
    if (side === 'took' && item.c === 'plop' && item.n === 1 && item.t) engine.query?.('plopSeedsIn', item.t, engine);
    if (fx.tool && TOOL_CONDITION_CATALOG[fx.tool.c] && engine.toolState && (fx.pack[fx.tool.c] || 0) > 0) {
      // As a trade does (trade-feature applyDone): the tools picked up keep the stack's wear; yours keep their own.
      receiveToolCopy(engine.toolState, fx.tool.c, fx.tool.r, fx.pack[fx.tool.c], fx.tool.t ?? null);
    }
    // #891: a note picked up (or come home) takes its words, its writer and who that is to this player.
    if (side !== 'dropped' && item?.c === NOTE_CLASS && item.n === 1 && item.t && engine.toolState) {
      const held = countItem(inv, NOTE_CLASS);
      if (held > 0) setCopyTag(engine.toolState, NOTE_CLASS, held - 1, noteCopyWords(item.t, me().id));
    }
    if (at && Number.isFinite(at.x) && !open) {
      const it = item.n === 1 ? itemLabel(item.c) : itemLabel(item.c, item.n);
      engine.floatText?.(at.x, at.y - 55, `${side === 'dropped' ? '−' : '+'}${item.n} ${it}`, side === 'dropped' ? 0xf2c879 : 0x7dcea0);
    }
    // A drop shown at once made its sound then (showDrop).
    if (!sounded) engine.playSound?.(fx.sound, { volume: 0.6 });
    engine.refreshPack?.();
    engine.save?.();
    // I1613: an opened thing went nowhere: say what changed, not that it was dropped.
    tell(open ? GUESTS_TEXT.on(item.n === 1 ? itemLabel(item.c) : itemLabel(item.c, item.n)) : fx.line);
    return true;
  }

  /** In a friend's apartment, treehouse or model home, where nothing is left as the visitor's own (js/drops-mp.js). */
  function atFriends() {
    return readRoomVisit(engine.streetTsid) != null;
  }

  /** I883: standing in the store under a friend's treehouse deck, whose floor is the owner's alone. */
  function inFriendsStore() {
    return readRoomVisit(engine.streetTsid)?.kind === 'treehouse' && inTreehouseStore(engine.player?.x, engine.player?.y);
  }

  /** Whether a class can not go down in the friend's room stood in: DROP_TEXT.friendsRoom's reason (null: it can, or this is no such room). */
  function keptAtFriends(c) {
    if (!atFriends() || !table) return false;
    const p = here();
    return Boolean(p && reasonAt(p, c));
  }

  /**
   * What an older save left on the floors of friends' rooms comes home: each room's stacks whole into a Moving Box
   * in your house, out of their old place in the same save, so once. With no house, or no room for the box, they
   * wait where they are. True when it is done for this load.
   */
  function bringStranded() {
    const rooms = strandedRooms(ownGroundPlaces(engine));
    if (!rooms.length) return true;
    if (engine.homeOwned?.() !== true) return false;
    const units = (list) => JSON.stringify(Object.entries(list.reduce((all, s) => stackUnits(s, all), {})).sort());
    let brought = false;
    for (const { key, where, rows } of rooms) {
      const spec = { where, stacks: rows };
      const fits = engine.query?.('movingBoxPack', { ...spec, dryRun: true }, engine);
      if (!Array.isArray(fits) || units(fits.flatMap((b) => b.items || [])) !== units(rows)) continue;
      engine.query('movingBoxPack', { ...spec, stacks: rows.map((r) => JSON.parse(JSON.stringify(r))) }, engine);
      for (const r of rows) r.count = 0;
      pruneOwnGround(engine, key);
      brought = true;
    }
    if (brought) {
      engine.droppedItemsChanged?.();
      tell(DROP_TEXT.strandedHome, 6000);
    }
    return true;
  }

  /** The own-drop fallback (the class can't be shared after all, or no server): as the game drops it in solo. */
  function dropOwn(d) {
    if (atFriends()) {
      if (d.bag) engine.query?.('packBagStays', d.bag, engine);
      tell(DROP_TEXT.friendsRoom);
      return;
    }
    // A present the street would not share goes down whole, the player's own (game.js dropWholeStack says so).
    if (d.gift) {
      engine.dropWholePackStack?.(d.c, d.x, d.y);
      return;
    }
    const have = countItem(engine.inv, d.c);
    const n = Math.min(have, d.n);
    if (n < 1) return;
    leaveCopy(d.c, d.copy);
    removeItem(engine.inv, d.c, n);
    // R76: the bag chosen is the one that goes down here too.
    if (d.bag && n === 1) engine.query?.('packBagGoes', d.bag, engine);
    // A tool keeps its own wear on the ground (the wear sent with the drop).
    const out = engine.dropWorldStack?.(d.c, n, d.x, d.y, d.r != null ? Array(n).fill(d.r) : undefined, d.t != null && n === 1 ? [d.t] : undefined, d.float === true ? { float: true } : undefined);
    if (!out?.ok) {
      addItem(engine.inv, d.c, n);
      return;
    }
    engine.playSound?.('ITEM_DROP', { volume: 0.6 });
    engine.refreshPack?.();
    tell(DROP_TEXT.dropped(n, itemLabel(d.c, n)));
  }

  client.on('msg:ground_state', (msg) => {
    const g = groundFrom(msg, me().id);
    if (g.notes) notesShared = true;
    presentsShared = g.presents;
    openShared = g.open;
    if (street && street !== g.street) rememberFloor();
    street = g.street;
    seenFloors.delete(street);
    stacks.clear();
    for (const s of g.stacks) stacks.set(s.id, s);
    redraw();
    // Lane roofkeep: at your own home, the stacks here may lie on a house that changed since (homes-feature).
    if (here()?.ownHome) engine.query?.('homeSharedStacksHere', engine);
  });

  // Lane roofkeep (drops_carry.go): the server's word on a carry; the stacks moved come as ground_state.
  client.on('msg:ground_carried', (msg) => {
    const c = carrying;
    carrying = null;
    carryLast = msg.status === 'settled' ? `settled:${Number(msg.n) || 0}` : `refused:${String(msg.why || '')}`;
    publish();
    c?.done?.(msg.status === 'settled');
  });

  client.on('msg:ground_added', (msg) => {
    const s = normalizeGroundStack(msg.stack, street, me().id);
    if (!s || !street || street !== client.street) return;
    const was = stacks.get(s.id);
    // The stack a drop or a move in flight joins grew: the join landed (the answer follows), so it is not drawn twice.
    const q = dropping?.pend;
    if (q && !q.done && q.joinN > 0 && was && s.count > was.count && targetIn(q, stacks) === s.id) q.joinN = 0;
    if (moving && moving.into === s.id && was && s.count > was.count) moving.joinSeen = true;
    // The moved stack where it went: the move is drawn from the server's word now.
    if (moving?.settled && moving.id === s.id) moving = null;
    stacks.set(s.id, s);
    redraw();
  });

  client.on('msg:ground_gone', (msg) => {
    const id = String(msg.id || '');
    eating.delete(id);
    if (moving?.settled && moving.id === id) moving = null;
    const was = stacks.get(id);
    if (!stacks.delete(id)) return;
    redraw();
    // I1403: another player's feed grew it (drops_babies.go): the puff where it lay. The feeder's own plays on the animal.
    if (msg.why === 'grew' && String(msg.by?.id ?? '') !== String(me().id)) engine.query?.('groundBabyGrewUp', { classTsid: was.classTsid, ...shown(was) }, engine);
  });

  // Some of a stack was picked up (or its count corrected): the rest stays, with its new count.
  client.on('msg:ground_left', (msg) => {
    const id = String(msg.id || '');
    eating.delete(id);
    const s = stacks.get(id);
    if (!s || !street || String(msg.street || '') !== street) return;
    const left = stackLeft(s, msg.n);
    if (left) stacks.set(id, left);
    else stacks.delete(id);
    redraw();
  });

  // Server rejected a ground_eat (busy, rate-limited, or ledger refused): restore authoritative count so a stack never vanishes locally.
  client.on('msg:ground_eat_denied', (msg) => {
    const id = String(msg.id || '');
    const pend = eating.get(id);
    eating.delete(id);
    if (!street || String(msg.street || '') !== street) return;
    const base = stacks.get(id) || pend?.prev;
    if (!base) return;
    const n = Math.max(0, Math.floor(Number(msg.n) || 0));
    const restored = n > 0 ? { ...base, count: n } : null;
    if (restored) stacks.set(id, restored);
    else stacks.delete(id);
    redraw();
    publish();
  });

  // A street Piggy ate one (drops.go eat): the stack shrinks, the Piggy walks over and chews.
  client.on('msg:ground_eaten', (msg) => {
    const id = String(msg.id || '');
    const pend = eating.get(id);
    eating.delete(id);
    const s = stacks.get(id) || pend?.prev;
    if (!s || !street || String(msg.street || '') !== street) return;
    const left = eatenStack(s, msg.n);
    if (left) stacks.set(id, left);
    else stacks.delete(id);
    redraw();
    const key = pigAnimalKey(street, msg.pig);
    const pig = key ? (engine.interactables || []).find((t) => t?.classId === 'npc_piggy' && t.animalKey === key && !t.featureId && !t.husbandryAnimal) : null;
    lastEaten = `${id}:${left ? left.count : 0}:${msg.pig || ''}`;
    if (pig) engine.query?.('sharedAnimalEvent', pig, { ev: 'ate', at: { x: Number(msg.x) || s.x, y: Number(msg.y) || s.y }, classTsid: s.classTsid }, engine);
    publish();
  });

  client.on('msg:ground_dropped', (msg) => {
    // #1086: the answer is the drop its ref names: the one in flight, or one given up as late (its bag named).
    const ref = msg.ref ? String(msg.ref) : '';
    let d = null;
    if (dropping && (!ref || dropping.ref === ref)) {
      d = dropping;
      dropping = null;
    } else if (ref && lateDrops.has(ref)) {
      d = lateDrops.get(ref);
      lateDrops.delete(ref);
    }
    // The drop shown for it ends here: refused, it is back in the pack's view; settled, the real stack takes its place.
    const q = d?.pend || null;
    if (msg.status !== 'settled') {
      endPending(q, { quiet: true });
      // I1613: an opened thing goes back on its table, unless no answer came from the site (`off` with the op
      // it was weighing): that may still have gone through, so it waits in the pack for the site's list (sync).
      if (d?.home) {
        if (!(String(msg.why) === 'off' && msg.op)) backHome(d);
        tell(dropRefusalText(msg, client.street || street, { n: d.n, one: itemLabel(d.c), many: itemLabel(d.c, 2) }));
      } else if (d && ['type', 'off', 'private'].includes(String(msg.why))) dropOwn(d);
      // #691: "waiting" (past today's limit) keeps it in the pack like any refusal, with words that say why.
      else tell(dropRefusalText(msg, client.street || street, d ? { n: d.n, one: itemLabel(d.c), many: itemLabel(d.c, 2) } : null));
      // A full place stays full for the drops behind it: they stay in the pack.
      if (String(msg.why) === 'full') dropQueue();
      pendingChanged();
      publish();
      pump();
      return;
    }
    const s = normalizeGroundStack(msg.stack, street, me().id);
    if (s && street && street === client.street) stacks.set(s.id, s);
    if (q) {
      q.op = s ? s.id : String(msg.into || '');
      q.settled = true;
      endPending(q, { quiet: true });
    }
    // A drop that joined a like stack on a house floor says what left the pack (`item`); the stack it
    // joined comes again as ground_added, with its new count (drops.go "Merging").
    // A present's answer names no contents: this page knows them from its own drop. With none in hand (it was
    // given up long ago) the site's list settles it, contents and all.
    if (s?.classTsid === GIFT_WRAPPED || d?.gift) {
      if (d?.gift) apply(String(msg.op || ''), 'dropped', { c: GIFT_WRAPPED, n: 1, box: d.gift.items, ref: d.gift.id }, shown(s), null, null, { sounded: Boolean(q) });
      else sync();
      pendingChanged();
      pump();
      return;
    }
    const it = normalizeItem(msg.item);
    const joined = msg.into ? stacks.get(String(msg.into)) : null;
    apply(String(msg.op || ''), 'dropped', it ? { c: it.c, n: it.n } : s ? { c: s.classTsid, n: s.count } : d ? { c: d.c, n: d.n } : null, shown(s || joined), d?.copy ?? null, null, { sounded: Boolean(q), bag: q?.bag || d?.bag || '', open: Boolean(d?.home) });
    // Still decorating, it stays the one selected, its switch on.
    if (d?.home && s) engine.query?.('homeStackClaimed', s.id, engine);
    if (!d?.home) towerHint();
    pendingChanged();
    pump();
  });

  /** #831: the first stack the owner drops for everyone on their own Tower floor brings the hint, once a save. */
  function towerHint() {
    if (!towerHintDue(here(), towerHintShown)) return;
    towerHintShown = true;
    engine.toast?.(DROP_TEXT.towerHint, 7000);
    engine.pushActivity?.(DROP_TEXT.towerHint);
    engine.save?.();
    publish();
  }

  // G1327: the server's word on an un-expand's shift (drops_shift.go); the stacks moved come as ground_state.
  // Busy (one still waiting there): asked again shortly. Any other refusal leaves them where they were, as before.
  client.on('msg:ground_shifted', (msg) => {
    // One shift is out at a time; one given up as late may still be on the server. The site's answer (it
    // carries the op) is the oldest one's; a refusal at once (busy, place, bad: no op) the newest one's.
    const out = [...shiftReqs.entries()].map(([req]) => req);
    const q = msg.op ? out[0] : out.at(-1);
    if (!q) return;
    shiftReqs.take(q);
    if (q !== shifts[0]) {
      // Given up as unanswered and the next one sent: its late word still says how it went.
      shiftLast = msg.status === 'settled' ? `settled:${Number(msg.n) || 0}` : `refused:${String(msg.why || '')}`;
      publish();
      return;
    }
    if (msg.status !== 'settled' && msg.why === 'busy' && q.tries < SHIFT_TRIES) {
      q.sent = false;
      q.at = Date.now() + SHIFT_AGAIN_MS;
    } else {
      shifts.shift();
      shiftLast = msg.status === 'settled' ? `settled:${Number(msg.n) || 0}` : `refused:${String(msg.why || '')}`;
    }
    publish();
    sendShift();
  });

  // The owner's floor move settled or was refused (drops.go moveFrame); where it went comes as ground_added.
  // Refused, the stack is drawn where it was again; settled, at its new spot until the server's word on it comes.
  client.on('msg:ground_moved', (msg) => {
    const id = String(msg.id || '');
    if (moving?.id === id) {
      if (msg.status === 'settled') {
        moving.settled = true;
        moving.until = Date.now() + 2000;
      } else moving = null;
    }
    if (msg.status !== 'settled') tell(String(msg.text || DROP_TEXT.gone));
    redraw();
  });

  client.on('msg:ground_taken', (msg) => {
    const id = String(msg.id || '');
    const mine = picking && picking.id === id ? picking : null;
    // A claim that timed out still sets it on the shelf when its answer comes late.
    const late = mine ? null : lateClaims.get(id);
    const claim = mine?.claim || late?.claim || null;
    const entry = mine?.entry || null;
    const bot = mine?.bot || null;
    if (!picking || mine) picking = null;
    lateClaims.delete(id);
    if (msg.status !== 'settled') {
      // G1316: the bot's take refused (gone, busy, locked): the bot hears it; the owner asked for nothing.
      if (bot) {
        bot(null);
        pumpClaims();
        return;
      }
      // Refused: the claim shown is back on the floor where it was.
      endClaim(entry);
      tell(String(msg.text || DROP_TEXT.gone));
      if (claim) engine.query?.('homeStackClaimed', null, engine);
      pumpClaims();
      return;
    }
    endClaim(entry, { quiet: true });
    const s = stacks.get(id);
    apply(String(msg.op || ''), 'took', msg.box ? { ...msg.item, box: normalizeItem({ ...msg.item, box: msg.box })?.box } : msg.item, shown(s) || engine.player, null, claim, { sounded: Boolean(entry), bot });
    pendingChanged();
    pumpClaims();
  });

  client.on('msg:ground_back', (msg) => {
    apply(String(msg.op || ''), 'back', msg.box ? { ...msg.item, box: normalizeItem({ ...msg.item, box: msg.box })?.box } : msg.item, null, null, null, { why: String(msg.why || '') });
  });

  client.on('state', ({ state } = {}) => {
    if (state === 'online') {
      frozen = false;
      sync();
    } else {
      // Off the server: its stacks are not drawn, and an answer under way comes back through the site's list.
      // The drops still waiting stay in the pack.
      if (dropping && !dropping.sent) backHome(dropping); // I1613: never sent, so back on its table
      dropping = null;
      // #1086: a late drop's answer comes through the site's list too (its bag goes back to the pack below).
      lateDrops.clear();
      bemoaning = null;
      feedingBaby = null;
      // A claim under way: its answer comes through the site's list, and still sets it on the shelf.
      if (picking?.claim) lateClaims.set(picking.id, { claim: picking.claim });
      // The bot's take: its answer comes through the site's list, to the pack; the bot looks again.
      const bot = picking?.bot;
      picking = null;
      bot?.(null);
      dropQueue();
      endAllPending();
      // #733: a window waiting on Play here keeps the last floor it saw drawn (Play here reloads; a
      // 'stopped' on the way there keeps it too). Anything else clears and the next hello re-syncs.
      // #1021: the floors of the other places seen stay too (frozenFloorHere).
      frozen = Boolean(street || seenFloors.size) && (PLAY_HERE_STATES.has(state) || (frozen && state === 'stopped'));
      if (frozen) redraw();
      else if (stacks.size) {
        rememberFloor();
        stacks.clear();
        street = '';
        redraw();
      }
    }
    publish();
  });

  /**
   * #891: Write on, on a note lying on the shared ground (note.js write_on, in_location): its new words
   * go to the server, which filters them and tells the street (ground_added). True when sent.
   */
  function writeNote(id, title, body) {
    const sid = String(id || '');
    const s = stacks.get(sid);
    if (!DROP_OP.test(sid) || !s || s.classTsid !== NOTE_CLASS) {
      engine.toast?.(DROP_TEXT.gone, 2400);
      return false;
    }
    if (client.state !== 'online') {
      engine.toast?.(offlineLine(client), 2400);
      return false;
    }
    if (writing && Date.now() - writing.at < WAIT_MS) {
      engine.toast?.(GROUND_NOTE_TEXT.writing, 2400);
      return false;
    }
    if (!bucketTake(rate, Date.now()).ok) {
      engine.toast?.(DROP_TEXT.slow, 2400);
      return false;
    }
    // The words show at once on this page; the server's ground_added brings them as everyone reads them.
    const shown = { ...s, tags: [{ ...(s.tags?.[0] || {}), title: String(title || ''), body: String(body || ''), lastEditor: 'player' }] };
    writing = { id: sid, at: Date.now(), was: s, shown };
    stacks.set(sid, shown);
    redraw();
    const ox = here()?.ox || 0;
    return client.send('ground_write', { id: sid, title: String(title || ''), body: String(body || ''), ...(ox ? { ox } : {}) });
  }

  client.on('msg:ground_written', (msg) => {
    const id = String(msg.id || '');
    const w = writing?.id === id ? writing : null;
    if (w) writing = null;
    if (msg.status !== 'settled') {
      tell(String(msg.text || GROUND_NOTE_TEXT.writeFailed));
      // Refused: the words shown at once go back to what the street holds.
      if (w && stacks.get(id) === w.shown) {
        stacks.set(id, w.was);
        redraw();
      }
    }
    publish();
  });

  /**
   * #1023: Bemoan, on a Sno Cone lying on the shared ground (sno_cone_blue.js verbs.bemoan, in_location: anyone
   * there). The server takes it off the ground for everyone and answers ground_bemoaned. True when sent.
   */
  function bemoan(id) {
    const sid = String(id || '');
    const s = stacks.get(sid);
    if (!DROP_OP.test(sid) || !s) {
      engine.toast?.(DROP_TEXT.gone, 2400);
      return false;
    }
    if (client.state !== 'online') {
      engine.toast?.(offlineLine(client), 2400);
      return false;
    }
    if (bemoaning && Date.now() - bemoaning.at < WAIT_MS) {
      engine.toast?.(DROP_TEXT.bemoaning, 2400);
      return false;
    }
    if (!bucketTake(rate, Date.now()).ok) {
      engine.toast?.(DROP_TEXT.slow, 2400);
      return false;
    }
    bemoaning = { id: sid, at: Date.now() };
    const ox = here()?.ox || 0;
    return client.send('ground_bemoan', { id: sid, ...(ox ? { ox } : {}) });
  }

  client.on('msg:ground_bemoaned', (msg) => {
    const id = String(msg.id || '');
    if (bemoaning?.id === id) bemoaning = null;
    if (msg.status !== 'settled') {
      tell(String(msg.text || DROP_TEXT.gone));
      return;
    }
    // The iMG once per op (the trade slice's applied list), however often an answer comes.
    const op = String(msg.op || '');
    if (!op.startsWith(`${id}-b`) || engine.query?.('ledgerReceipt', op, engine) !== true) return;
    engine.query?.('snoConeBemoaned', { classTsid: String(msg.c || ''), count: Math.floor(Number(msg.n) || 0) }, engine);
    publish();
  });

  /** #1986: Feed a baby critter lying on the shared ground; the server tracks feeds and atomically grows it. */
  function feedBaby(id, food) {
    const sid = String(id || '');
    const s = stacks.get(sid);
    if (!DROP_OP.test(sid) || !s) {
      engine.toast?.(DROP_TEXT.gone, 2400);
      return false;
    }
    if (client.state !== 'online') {
      engine.toast?.(offlineLine(client), 2400);
      return false;
    }
    if (feedingBaby && Date.now() - feedingBaby.at < WAIT_MS) {
      engine.toast?.(DROP_TEXT.busy, 2400);
      return false;
    }
    if (!bucketTake(rate, Date.now()).ok) {
      engine.toast?.(DROP_TEXT.slow, 2400);
      return false;
    }
    feedingBaby = { id: sid, food: String(food || ''), at: Date.now() };
    const ox = here()?.ox || 0;
    return client.send('ground_feed_baby', { id: sid, food: String(food || ''), ...(ox ? { ox } : {}) });
  }

  client.on('msg:ground_baby_fed', (msg) => {
    const id = String(msg.id || '');
    if (feedingBaby?.id === id) feedingBaby = null;
    if (msg.status !== 'settled') {
      tell(String(msg.text || DROP_TEXT.gone));
      return;
    }
    if (msg.use?.spent && msg.use.op) {
      engine.query?.('ledgerReceipt', String(msg.use.op), engine);
    }
    if (msg.grew) {
      const op = String(msg.op || '');
      if (op && engine.query?.('ledgerReceipt', op, engine) !== true) return;
    }
    engine.query?.('groundBabyFed', {
      id,
      classTsid: String(msg.c || ''),
      food: String(msg.food || ''),
      fed: Math.floor(Number(msg.fed) || 0),
      need: Math.floor(Number(msg.need) || 1),
      grew: msg.grew === true,
      x: Number(msg.x) || 0,
      y: Number(msg.y) || 0,
    }, engine);
    publish();
  });

  /** #1023: a shared Sno Cone past its melt on this page's clock is drawn no more; the server's melt takes it for everyone. */
  function melted(id) {
    if (!stacks.delete(String(id || ''))) return false;
    redraw();
    return true;
  }

  /** #891: Report a note on the ground to the administrators: { ok, text }. */
  async function reportNote(id, why = '') {
    const sid = String(id || '');
    if (!DROP_OP.test(sid) || !account?.reportGroundNote) return { ok: false, text: GROUND_NOTE_TEXT.reportFailed };
    try {
      const r = await account.reportGroundNote(sid, String(why || '').slice(0, 500));
      return { ok: true, text: r?.status === 'already' ? GROUND_NOTE_TEXT.reportedAlready : GROUND_NOTE_TEXT.reported };
    } catch (err) {
      return { ok: false, text: String(err?.message || GROUND_NOTE_TEXT.reportFailed) };
    }
  }

  /** The site's drops and takes this save has not applied (an answer that never arrived). */
  async function sync() {
    if (syncing) return;
    syncing = true;
    syncedAt = Date.now();
    try {
      const data = await account.drops?.();
      for (const row of Array.isArray(data?.drops) ? data.drops : []) {
        const m = normalizeMine(row);
        if (!m) continue;
        if (m.side === 'dropped' && (dropping || lateDrops.size)) continue; // its answer may still come
        // A claim's answer may still come, to set it down where Decoration Mode moved it (R50).
        if (m.side === 'took' && picking?.claim && picking.id === m.id && Date.now() - picking.at < WAIT_MS) continue;
        const late = m.side === 'took' ? lateClaims.get(m.id) : null;
        if (late) lateClaims.delete(m.id);
        apply(m.op, m.side, m.item, null, null, late?.claim || null);
      }
    } catch (err) {
      console.warn('[drops]', err?.message || err);
    } finally {
      syncing = false;
    }
  }
  sync();

  /**
   * dropPackItem: true when the drop went to the server (the pack changes on its answer). G1192: one
   * sent while another is being weighed waits its turn (the server weighs one at a time and answered
   * "Wait a moment"); each goes when the last is answered and the server's rate allows.
   */
  function drop({ classTsid, count, x, y, copy = null, into = null, merge = true, bag = '', float = false, open = false, home = null }) {
    const p = here();
    const c = String(classTsid || '');
    // In a friend's room it is shared or it stays in the pack, whatever is not ready yet.
    const friends = (line) => {
      if (!atFriends()) return null;
      if (bag) engine.query?.('packBagStays', String(bag), engine);
      tell(line);
      return true;
    };
    if (!p) return offlineDrop(c) || friends(DROP_TEXT.busy);
    if (!table) {
      loadTable();
      return friends(DROP_TEXT.busy);
    }
    if (reasonAt(p, c)) return friends(DROP_TEXT.friendsRoom);
    if (dropping && Date.now() - dropping.at >= WAIT_MS) giveUp(); // no answer came: let the next go
    if (countItem(engine.inv, c) < 1) return null;
    // R76: a bag's drop that goes nowhere leaves the bag where it is (no longer marked to leave).
    const stays = () => {
      if (bag) engine.query?.('packBagStays', String(bag), engine);
      return true;
    };
    const isFloat = float === true;
    if (isFloat && !p.ownHome) {
      tell(DROP_TEXT.floatPlace);
      return stays();
    }
    // A bag already on its way down is not dropped again (its first drop keeps it marked).
    if (bag && (pending.some((q) => !q.done && q.bag === String(bag)) || queue.some((w) => w.bag === String(bag)))) return true;
    if (queue.length >= DROP_QUEUE_MAX) {
      engine.toast?.(DROP_TEXT.busy, 2400);
      return stays();
    }
    // What the pack shows: the drops shown already took theirs out of its view (none left: nothing more goes, as a
    // queued drop with nothing left to send was skipped).
    const visible = countItem(engine.inv, c) - (held()?.[c] || 0);
    if (visible < 1) return stays();
    // A present: which box it is, and what is inside (gifts-feature). One whose box was lost goes down as the player's own.
    const gift = c === GIFT_WRAPPED ? engine.query?.('giftBoxToDrop', engine) || null : null;
    if (c === GIFT_WRAPPED && !gift) return null;
    // #891: each note keeps its own words (note.js stackmax 1): one at a time.
    const n = c === NOTE_CLASS || gift ? 1 : Math.min(Math.max(1, Math.floor(Number(count) || 1)), visible);
    // R76 (#1086): a bag's drop names its bag (bags-feature packBagLeaves marked it): that one goes when the answer lands.
    const b = bag && n === 1 ? String(bag) : '';
    const q = showDrop(p, { c, n, x, y, into: !isFloat && into ? String(into) : null, merge: !isFloat && merge !== false, float: isFloat, open });
    if (b) q.bag = b;
    // #1928: mark the chosen tool copy's exact slot immediately so optimistic packHeld hides the dragged slot, not another bag's copy.
    if (n === 1 && Number.isInteger(copy) && copy >= 0 && copy < countItem(engine.inv, c) && TOOL_CONDITION_CATALOG[c]) {
      const onlyOne = pending.filter((o) => !o.done && o.c === c).length <= 1;
      engine.query?.('packTakeUnit', c, copy, 1, engine, { wait: 60000, first: onlyOne });
    }
    queue.push({ street: p.street, classTsid: c, count: n, x, y, copy, into: !isFloat && into ? String(into) : null, merge: !isFloat && merge !== false, float: isFloat, pend: q, bag: b, gift, ...(open ? { open: true, home } : {}) });
    pendingChanged();
    pump();
    return true;
  }

  /**
   * G1306 (Austin's ruling 2026-11-25): not online, a drop on a place whose ground is shared (the
   * room this page wants is this scene) is refused, not left as a stack only this page has. A class
   * that stays the player's own there online still drops here as in solo. Null: the drop is local.
   */
  function offlineDrop(c) {
    if (!sharedOffline(client)) return null;
    const p = placeOf(String(client.wanted || ''));
    if (!p) return null;
    if (table && reasonAt(p, c)) return null;
    engine.toast?.(offlineLine(client), 2400);
    return true;
  }

  /**
   * A drop shown at once: on the like stack it will join (drops.go mergeTarget, as likeSharedStack reads
   * it; up to the class's pile, the rest beside it) or on its own where it lands.
   */
  function showDrop(p, { c, n, x, y, into, merge, float = false, open = false }) {
    const sx = Math.round(Number(x) || 0) - (p.ox || 0);
    const sy = Math.round(Number(y) || 0);
    const row = table?.items?.[c];
    // A tool goes down with its wear, a class with words may carry them: drawn on its own (the answer may join it).
    const words = Boolean(TOOL_CONDITION_CATALOG[c] || row?.tag);
    const t = float ? null : likeSharedStack([...view(p).values()], p.street, { c, x: sx, y: sy, by: me().id, into, merge, words }, row);
    const joinN = t ? Math.max(0, Math.min(n, pileMaxOf(c) - t.count)) : 0;
    pendN += 1;
    const q = { key: pendN, id: `pend-${pendN}`, street: p.street, c, n, sx, y: sy, ...(float ? { float: true } : {}), ...(open ? { open: true } : {}), target: t?.id || null, joinN, restN: n - joinN, op: null, at: Date.now(), done: false };
    pending.push(q);
    engine.playSound?.('ITEM_DROP', { volume: 0.6 });
    return q;
  }

  /** The drops waiting their turn are given up (they stay in the pack, as before). */
  function dropQueue() {
    for (const w of queue) {
      endPending(w.pend, { quiet: true });
      backHome(w);
    }
    queue.length = 0;
  }

  /**
   * I1613: an opened thing the server did not take goes back where it stood in the owner's save, out of the
   * pack it came up through, locked as it was. Once; what is no longer in the pack is not made again.
   */
  function backHome(d) {
    const h = d?.home;
    if (!h || typeof engine.placeOwnStack !== 'function') return false;
    d.home = null;
    const c = d.c || d.classTsid;
    const n = Math.min(d.n || d.count, countItem(engine.inv, c));
    if (n < 1) return false;
    removeItem(engine.inv, c, n);
    const res = engine.placeOwnStack(h.tsid, c, n, { x: d.x, y: d.y, on: h.on, rot: h.rot, flip: h.flip, band: h.band });
    if (!res?.ok) addItem(engine.inv, c, n);
    engine.refreshPack?.();
    engine.save?.();
    return Boolean(res?.ok);
  }

  /**
   * The drop in flight got no answer in time: the next may go, and a late answer still applies once, as its
   * own (lateDrops). #1086: a bag's drop stays shown and its bag stays marked, out of the pack and not droppable
   * again, until that answer or a refusal comes (LATE_DROP_MS at most); any other drop shows in the pack again.
   */
  function giveUp() {
    const d = dropping;
    dropping = null;
    if (!d) return;
    lateDrops.set(d.ref, { ...d, lateAt: Date.now() });
    if (!d.pend?.bag) {
      endPending(d.pend, { quiet: true });
      // #1985: explain when a slow connection returns an unconfirmed drop to the pack instead of silently snapping back.
      engine.toast?.('That drop timed out waiting on the server, so it stayed in your pack.', 2800);
    }
    pendingChanged();
  }

  /** #1086: late drops past LATE_DROP_MS are forgotten (their bag back in the pack); the site's list settles them. */
  function forgetLateDrops(now) {
    let gone = false;
    for (const [ref, d] of lateDrops) {
      if (now - d.lateAt < LATE_DROP_MS) continue;
      lateDrops.delete(ref);
      endPending(d.pend, { quiet: true });
      gone = true;
    }
    if (!gone) return;
    pendingChanged();
    if (client.state === 'online') sync();
  }

  /** Sends the next waiting drop when none is being weighed and the rate allows; else waits for that. */
  function pump() {
    if (pumpTimer) {
      clearTimeout(pumpTimer);
      pumpTimer = null;
    }
    while (!dropping && queue.length) {
      const p = here();
      const next = queue[0];
      // Left the place (or it stopped sharing): what waited stays in the pack.
      if (!p || p.street !== next.street) {
        dropQueue();
        pendingChanged();
        break;
      }
      const go = bucketTake(rate, Date.now());
      if (!go.ok) {
        pumpTimer = setTimeout(pump, go.waitMs);
        break;
      }
      queue.shift();
      if (!send(p, next)) {
        rate.tokens = Math.min(rate.tokens + 1, 6); // nothing went: the token stays
        endPending(next.pend);
        backHome(next);
      }
    }
    publish();
  }

  /** One drop to the server, its count cut to what the pack has now (the drops before it went first). */
  function send(p, { classTsid: c, count, x, y, copy, into = null, merge = true, float = false, pend = null, bag = '', gift = null, open = false, home = null }) {
    if (reasonAt(p, c)) return false;
    // Set on a drop still shown when it was dropped: that one's real stack now (it was answered first), else beside it.
    if (into && !DROP_OP.test(into)) {
      const t = pending.find((o) => o.id === into);
      into = t?.op && stacks.has(t.op) ? t.op : null;
      if (!into) merge = false;
    }
    const n = Math.min(Math.max(1, Math.floor(Number(count) || 1)), countItem(engine.inv, c));
    if (n < 1) return false;
    if (c === GIFT_WRAPPED && !(gift && engine.query?.('giftBoxHeld', gift.id, engine))) return false; // given or unwrapped meanwhile
    const item = { c, n };
    // The tool chosen (its own slot) carries its own wear; else the most worn of those that leave.
    const chosen = n === 1 && Number.isInteger(copy) && copy >= 0 && copy < countItem(engine.inv, c) ? copy : null;
    if (TOOL_CONDITION_CATALOG[c] && engine.toolState && !gift) {
      item.r = chosen != null ? takeToolCopy(engine.toolState, c, { copy: chosen, take: false }) : leavingToolWear(engine.toolState, c, n);
      // Its own words go down with it (a named Cubimal on the ground keeps its name).
      const t = leavingCopyTag(engine.toolState, c, n, chosen);
      if (t != null) item.t = t;
    }
    // #891: one note goes down with its words and who wrote it (the copy chosen, else the one the count going down takes).
    if (c === NOTE_CLASS && n === 1 && engine.toolState) {
      const at = chosen != null ? chosen : countItem(engine.inv, c) - 1;
      item.t = noteDropWire(copyTag(engine.toolState, c, at));
    }
    // G605: one Plop dropped takes its seeds down as its words (the pack's first, which the count going down takes).
    if (c === 'plop' && n === 1) {
      const t = engine.query?.('plopSeedsOut', engine);
      if (t) item.t = t;
    }
    const ref = `d${Date.now().toString(36)}${(refN += 1)}`;
    const isFloat = float === true;
    dropping = { ref, c, n, r: item.r, t: item.t ?? null, copy: chosen, x: Number(x) || 0, y: Number(y) || 0, ...(isFloat ? { float: true } : {}), at: Date.now(), pend, ...(bag ? { bag } : {}), ...(gift ? { gift } : {}), ...(home ? { home } : {}) };
    // The ledger must have seen what the drop takes: write the save first.
    persist(engine).then(() => {
      if (dropping?.ref !== ref) return;
      // #1985: start the server wait timer when the frame actually goes on the wire (after save persist finishes).
      dropping.at = Date.now();
      dropping.sent = true;
      // On a home street the server keeps the stack's x from the house: ox is the house's x as drawn here.
      // On a house floor: the like stack it was set on, or merge false (set beside one): drops.go "Merging".
      // I357: explicit opt-in Nudgery III mid-air placement sends float: true.
      if (!client.send('ground_drop', { ref, item, ...(gift ? { box: gift.items, boxRef: gift.id } : {}), x: dropping.x, y: dropping.y, ...(p.ox ? { ox: p.ox } : {}), ...(!isFloat && into && DROP_OP.test(into) ? { into } : {}), ...(!isFloat && merge === false ? { merge: false } : {}), ...(isFloat ? { float: true } : {}), ...(open ? { open: true } : {}) })) {
        const d = dropping;
        dropping = null;
        endPending(d.pend, { quiet: true });
        if (d.home) backHome(d);
        else dropOwn(d);
        pendingChanged();
        pump();
      }
    });
    return true;
  }

  /**
   * pickupDroppedWorldItem: true when the target is a shared stack (the pack changes on the answer).
   * count: how many (chosen, and cut to what fits the pack); the whole stack sends no count.
   */
  function pickup(target, count = Infinity) {
    const id = String(target?.state?.id || target?.worldItemId || '');
    // A drop still shown before its answer: it is not on the floor yet.
    if (/^pend-/.test(id)) {
      engine.toast?.(DROP_TEXT.busy, 2400);
      return false;
    }
    if (!DROP_OP.test(id)) return null;
    if (!stacks.has(id)) {
      engine.toast?.(DROP_TEXT.gone, 2400);
      redraw();
      return false;
    }
    if (client.state !== 'online') {
      engine.toast?.(offlineLine(client), 2400);
      return false;
    }
    if (picking && Date.now() - picking.at < WAIT_MS) return true;
    // drops.go allow: a pickup takes from the same bucket as a drop; over it the server answers nothing.
    if (!bucketTake(rate, Date.now()).ok) {
      engine.toast?.(DROP_TEXT.slow, 2400);
      return true;
    }
    const n = pickupAsk(stacks.get(id).count, count);
    picking = { id, n, at: Date.now() };
    const ox = here()?.ox || 0;
    // box: this game takes a present with what is inside (drops.go refuses one that doesn't say so).
    client.send('ground_pickup', { id, ...(stacks.get(id).classTsid === GIFT_WRAPPED ? { box: true } : {}), ...(n == null ? {} : { n }), ...(ox ? { ox } : {}) });
    publish();
    return true;
  }

  /**
   * R50 (G1224, #655): Decoration Mode moved a shared stack at the owner's own home: ask for the
   * whole of it, to be set down at `to` ({ tsid: the room's own key, x, y, on, into }) in the
   * owner's save when the site says it moved (ground_taken). { ok } or { ok: false, reason, msg }.
   */
  function claim(id, to = {}) {
    const p = here();
    const sid = String(id || '');
    if (/^pend-/.test(sid)) return { ok: false, reason: 'busy', msg: DROP_TEXT.busy };
    if (!DROP_OP.test(sid)) return null;
    // #733: a floor drawn while the window waits on Play here is not the owner's to move.
    if (frozen && client.state !== 'online') return { ok: false, reason: 'offline', msg: offlineLine(client) };
    if (!p?.ownHome || !homeFloorOf(p.street)) return { ok: false, reason: 'place', msg: DROP_TEXT.notHome };
    const s = stacks.get(sid);
    if (!s) {
      redraw();
      return { ok: false, reason: 'gone', msg: DROP_TEXT.gone };
    }
    // R64: a rare item someone else dropped stays theirs, even on the owner's own floor (rare_item canPickup).
    const rare = rarePickupRule(s.classTsid, s.by?.id, me().id);
    if (rare) return { ok: false, reason: 'rare', msg: rare };
    if (client.state !== 'online') return { ok: false, reason: 'offline', msg: offlineLine(client) };
    // Already on its way to a shelf, or too many waiting.
    const live = claims.filter((q) => !q.done);
    if (live.some((q) => q.sid === sid) || live.length >= DROP_QUEUE_MAX) return { ok: false, reason: 'busy', msg: DROP_TEXT.picking };
    const tsid = String(to.tsid || '');
    const x = Number(to.x);
    const y = Number(to.y);
    if (!tsid || !Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, reason: 'where' };
    // Shown at once: off the floor, on the shelf or table (locked), on the like stack it joins there.
    pendN += 1;
    claims.push({
      id: `pend-claim-${pendN}`,
      sid,
      c: s.classTsid,
      n: s.count,
      tsid,
      x: Math.round(x),
      y: Math.round(y),
      on: to.on ?? null,
      into: to.into ? String(to.into) : null,
      ...(to.float === true || s.float === true ? { float: true } : {}),
      ...(Number.isInteger(to.rot) && to.rot !== 0 ? { rot: to.rot } : {}),
      ...(to.flip === true ? { flip: true } : {}),
      ...(typeof to.band === 'string' && to.band ? { band: to.band } : {}),
      ...(to.closing === true ? { closing: true } : {}),
      at: Date.now(),
      sent: false,
      done: false,
    });
    engine.playSound?.('ITEM_DROP', { volume: 0.45 });
    pumpClaims();
    pendingChanged();
    return { ok: true };
  }

  /** A claim shown ends: refused or given up, the stack is back on the floor; settled, the save's stack takes its place. */
  function endClaim(q, { quiet = false } = {}) {
    if (!q || q.done) return;
    q.done = true;
    if (!quiet) pendingChanged();
  }

  /** Sends the next claim waiting when no pickup is being weighed and the rate allows (drops.go: one pickup at a time). */
  function pumpClaims() {
    if (claimTimer) {
      clearTimeout(claimTimer);
      claimTimer = null;
    }
    while (!picking) {
      const q = claims.find((o) => !o.done && !o.sent);
      if (!q) break;
      const p = here();
      if (!p?.ownHome) {
        for (const o of claims) o.done = true;
        pendingChanged();
        break;
      }
      // Taken by someone else while it waited: it is gone, nothing to set down.
      if (!stacks.has(q.sid)) {
        endClaim(q);
        tell(DROP_TEXT.gone);
        continue;
      }
      const go = bucketTake(rate, Date.now());
      if (!go.ok) {
        claimTimer = setTimeout(pumpClaims, go.waitMs);
        break;
      }
      q.sent = true;
      picking = {
        id: q.sid,
        n: null,
        at: Date.now(),
        claim: {
          tsid: q.tsid,
          x: q.x,
          y: q.y,
          on: q.on,
          into: q.into,
          c: q.c,
          ...(q.float === true ? { float: true } : {}),
          ...(q.rot ? { rot: q.rot } : {}),
          ...(q.flip === true ? { flip: true } : {}),
          ...(q.band ? { band: q.band } : {}),
          ...(q.closing ? { closing: true } : {}),
        },
        entry: q,
      };
      client.send('ground_pickup', { id: q.sid, ...(p.ox ? { ox: p.ox } : {}) });
    }
    publish();
  }

  /**
   * The owner's Decoration Mode move of a stack on their own house or Tower floor (main.js doModifyItem
   * 4852-4890): it stays on the floor for everyone, moved by the server (drops.go moveFrame), onto the
   * like stack `to.into` there if named. `to`: { x, y, into } as this game draws them. { ok } or
   * { ok: false, reason, msg }.
   */
  function move(id, to = {}) {
    const p = here();
    const sid = String(id || '');
    if (/^pend-/.test(sid)) return { ok: false, reason: 'busy', msg: DROP_TEXT.busy };
    if (!DROP_OP.test(sid)) return null;
    if (frozen && client.state !== 'online') return { ok: false, reason: 'offline', msg: offlineLine(client) };
    if (!p?.ownHome || !isFloorPlace(p.street)) return { ok: false, reason: 'place', msg: DROP_TEXT.notHome };
    if (!stacks.has(sid)) {
      redraw();
      return { ok: false, reason: 'gone', msg: DROP_TEXT.gone };
    }
    if (client.state !== 'online') return { ok: false, reason: 'offline', msg: offlineLine(client) };
    if (moving && !moving.settled && Date.now() - moving.at < WAIT_MS) return { ok: false, reason: 'busy', msg: DROP_TEXT.moving };
    const x = Number(to.x);
    const y = Number(to.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, reason: 'where' };
    if (!bucketTake(rate, Date.now()).ok) return { ok: false, reason: 'slow', msg: DROP_TEXT.slow };
    const into = to.into && DROP_OP.test(String(to.into)) && String(to.into) !== sid ? String(to.into) : null;
    // Shown at once where it goes, on the like stack it joins (drops.go moveFrame, mergeTarget) up to its pile.
    const s = stacks.get(sid);
    const sx = Math.round(x) - (p.ox || 0);
    const row = table?.items?.[s.classTsid];
    const t = into ? likeSharedStack([...view(p).values()], p.street, { c: s.classTsid, by: s.by?.id, into, words: s.r != null || s.t != null }, row) : null;
    const k = t ? Math.max(0, Math.min(s.count, pileMaxOf(s.classTsid) - t.count)) : 0;
    moving = { id: sid, at: Date.now(), sx, y: Math.round(y), into: t ? into : null, k, joinSeen: false, settled: false, until: 0 };
    client.send('ground_move', { id: sid, x: Math.round(x), y: Math.round(y), ...(p.ox ? { ox: p.ox } : {}), ...(into ? { into } : {}) });
    engine.playSound?.('ITEM_DROP', { volume: 0.45 });
    redraw();
    return { ok: true };
  }

  /**
   * G1327: the owner un-expanded the house or the Tower floor they stand on (homes-feature unexpandHouse):
   * homes_unexpand moved every item in the last 300 px 150 px left (inc_homes.js 166-172), so the server
   * moves the shared stacks there (every floor of the house, or that Tower floor) as the save's own moved.
   * `from`: the room x the moved stretch starts at. Only online, at the owner's own house or Tower floor.
   */
  function shift(from, dx) {
    const p = here();
    if (!p?.ownHome || !isFloorPlace(p.street) || !Number.isFinite(Number(from)) || Number(dx) !== -SHIFT_DX) return false;
    shifts.push({ street: p.street, from: Math.max(0, Math.round(Number(from))), dx: -SHIFT_DX, sent: false, tries: 0, at: 0 });
    sendShift();
    return true;
  }

  /**
   * Lane roofkeep: the owner's house changed (homes-feature carrySharedHere): the shared stacks here that lay on
   * the old house go where `moves` say ([{ id, x, y, to? }]: x and y as this game draws them here; `to`, another
   * floor's realtime street, with x from that floor's own 0). Only online, standing at the owner's own home
   * street or house floor, one carry at a time; `done(settled)` hears the server's word. True when sent.
   */
  function carry(moves, done = null) {
    const p = here();
    const place = p ? homePlaceOf(p.street) : null;
    if (!p?.ownHome || !place || place.room === 'tower' || client.state !== 'online') return false;
    if (carrying && Date.now() - carrying.at < WAIT_MS) return false;
    const list = (Array.isArray(moves) ? moves : []).filter((m) => DROP_OP.test(String(m?.id || '')) && stacks.has(String(m.id)) && Number.isFinite(Number(m.x)) && Number.isFinite(Number(m.y))).slice(0, CARRY_MAX);
    if (!list.length) return false;
    carrying = { at: Date.now(), done };
    client.send('ground_carry', {
      moves: list.map((m) => ({ id: String(m.id), x: Math.round(Number(m.x)), y: Math.round(Number(m.y)), ...(m.to && m.to !== p.street ? { to: String(m.to) } : {}) })),
      ...(p.ox ? { ox: p.ox } : {}),
    });
    return true;
  }

  /** The first shift waiting goes to the server, on the floor it was made on. */
  function sendShift(now = Date.now()) {
    const q = shifts[0];
    if (!q || q.sent || now < q.at || client.state !== 'online') return;
    if (client.street !== q.street && homePlaceOf(client.street)?.owner !== homePlaceOf(q.street)?.owner) {
      // Left the home before it went: the stacks stay where they were, as before.
      shifts.shift();
      shiftLast = 'left';
      publish();
      sendShift(now);
      return;
    }
    shiftReqs.open(q, q);
    q.sent = shiftReqs.send(q, () => client.send('ground_shift', { from: q.from, dx: q.dx })) === 'sent';
    q.tries += 1;
    q.at = now;
  }

  /**
   * G1316: the shared stacks the owner's Crafty Bot may take at place `tsid` (the game's key), where
   * this game draws them: only online at the owner's own home (not a floor drawn while the window
   * waits on Play here), the server's own stacks (no drop still shown before its answer), none being
   * set on a shelf or moved, none whose copy carries words (the bot's job keeps a class and a count).
   */
  function botStacks(tsid) {
    const p = here();
    if (!p?.ownHome || frozen || String(tsid || '') !== p.key || street !== p.street) return [];
    const out = [];
    for (const s of stacks.values()) {
      if (s.t != null || claims.some((q) => !q.done && q.sid === s.id) || moving?.id === s.id) continue;
      // R64: a rare item another player dropped is theirs (rare_item canPickup): the bot leaves it.
      if (rarePickupRule(s.classTsid, s.by?.id, me().id)) continue;
      out.push(stackAt(s, p.ox));
    }
    return out;
  }

  /** Whether the server's shared-floor snapshot has arrived for the owner's own home place `tsid` (null when elsewhere). */
  function botStacksReady(tsid) {
    const p = here();
    if (!p?.ownHome || String(tsid || '') !== p.key) return null;
    return !frozen && street === p.street;
  }

  /**
   * G1316: the owner's Crafty Bot takes `n` of a shared stack, through the owner's pickup (drops.go
   * pickupFrame: the owner at home takes from anywhere there). done(item) hears what the server gave
   * (true: the bot has it; else it goes to the pack), done(null) a refusal or no answer in time.
   * False when nothing was asked (not here, busy with another pickup, the rate): the bot looks again.
   */
  function botTake(id, n, done) {
    const p = here();
    const sid = String(id || '');
    const s = stacks.get(sid);
    if (!p?.ownHome || frozen || !s || typeof done !== 'function') return false;
    if (picking && Date.now() - picking.at < WAIT_MS) return false;
    if (!bucketTake(rate, Date.now()).ok) return false;
    const ask = pickupAsk(s.count, n);
    picking = { id: sid, n: ask, at: Date.now(), bot: done };
    if (!client.send('ground_pickup', { id: sid, ...(ask == null ? {} : { n: ask }), ...(p.ox ? { ox: p.ox } : {}) })) {
      picking = null;
      return false;
    }
    publish();
    return true;
  }

  /**
   * #964: the owner's Crafty Bot wore the tool it used off this shared floor (npc_crafty_bot.js wearTool
   * 3143-3186): drops.go ground_wear takes `wear` off its points (stopping at 0: broken, still there) and
   * tells the street. The new wear shows here at once; a refusal puts back what the street held.
   * Returns { broke } (the tool reached 0 with this wear), or null when nothing was sent.
   */
  function botWear(id, wear) {
    const p = here();
    const sid = String(id || '');
    const s = stacks.get(sid);
    const w = Math.floor(Number(wear) || 0);
    const cap = TOOL_CONDITION_CATALOG[s?.classTsid]?.capacity || 0;
    if (!p?.ownHome || frozen || !s || w < 1 || cap <= 0 || client.state !== 'online') return null;
    const from = Math.min(cap, s.r ?? cap);
    if (from <= 0) return { broke: false };
    const shown = { ...s, r: Math.max(0, from - w) };
    wearing.set(sid, { was: s, shown });
    stacks.set(sid, shown);
    if (!client.send('ground_wear', { id: sid, wear: w })) {
      wearing.delete(sid);
      stacks.set(sid, s);
      return null;
    }
    redraw();
    return { broke: from <= w };
  }

  client.on('msg:ground_worn', (msg) => {
    const id = String(msg.id || '');
    const w = wearing.get(id);
    wearing.delete(id);
    // Refused: the wear shown at once goes back to what the street holds (a settled one comes as ground_added).
    if (msg.status !== 'settled' && w && stacks.get(id) === w.shown) {
      stacks.set(id, w.was);
      redraw();
    }
  });

  /**
   * Austin 2026-12-21: shared food stacks on the owner's own home street/yard that their hungry
   * home piggies may seek and eat (in street coordinates via stackAt(s, p.ox), marked shared: true).
   */
  function foodStacks(tsid) {
    const p = here();
    if (!p?.ownHome || frozen || String(tsid || '') !== p.key || street !== p.street) return [];
    const now = Date.now();
    for (const [k, v] of eating) if (now - v.at > 5000) eating.delete(k);
    const out = [];
    for (const s of stacks.values()) {
      // I1613: what stands on a table for guests is not on the floor for a Piggy.
      if (!(s.count > 0) || s.open === true || !table?.items?.[s.classTsid]?.food) continue;
      if (eating.has(s.id) || claims.some((q) => !q.done && q.sid === s.id) || moving?.id === s.id) continue;
      out.push({ ...stackAt(s, p.ox), shared: true });
    }
    return out;
  }

  /**
   * Austin 2026-12-21: the owner's home-street Piggy eats one from a shared food stack via
   * drops.go ground_eat. Tracks in-flight eat per stack so overlapping piggies cannot double-feed
   * and server rejection (ground_eat_denied) restores the authoritative count.
   */
  function eatFood(id, pig = '') {
    const p = here();
    const sid = String(id || '');
    const s = stacks.get(sid);
    if (!p?.ownHome || frozen || !s || !(s.count > 0) || client.state !== 'online') return false;
    if (!table?.items?.[s.classTsid]?.food) return false;
    const now = Date.now();
    const inFlight = eating.get(sid);
    if (inFlight && now - inFlight.at <= 5000) return false;
    if (claims.some((q) => !q.done && q.sid === sid) || moving?.id === sid) return false;
    if (!client.send('ground_eat', { id: sid, ...(pig ? { pig: String(pig) } : {}) })) return false;
    eating.set(sid, { prev: { ...s }, at: now });
    const left = eatenStack(s, s.count - 1);
    if (left) stacks.set(sid, left);
    else stacks.delete(sid);
    redraw();
    publish();
    return true;
  }

  /** Whether a pack stack of this class would be dropped for everyone here now. */
  function wouldShare(classTsid) {
    const p = here();
    if (!p) return false;
    if (!table) {
      loadTable();
      return false;
    }
    return !reasonAt(p, String(classTsid || ''));
  }

  /**
   * Whether `count` of a class goes to the shared floor here as one stack: shared here, and no more
   * than the server takes in one drop (drops.go dropMaxN: on a street the trade table's max, its
   * stackmax; at home its pile, pileMaxOf, never less than the stackmax).
   */
  function fits(classTsid, count) {
    const c = String(classTsid || '');
    const n = Math.floor(Number(count) || 0);
    if (n < 1 || !wouldShare(c)) return false;
    // In a house or on a Tower floor a pile goes down whole (pileMaxOf: no stack limit at home).
    const row = table?.items?.[c];
    const max = isFloorPlace(here()?.street) && row ? Math.max(pileMaxOf(c), Number(row.max) || 1) : Number(row?.max);
    return !(Number.isFinite(max) && max > 0 && n > max);
  }

  /**
   * I1613: the "Guests may take this" switch of stack `id` here, or null when it has none: only at the owner's own
   * home, indoors, online, with a server that knows it; on their own thing set on a piece (off), or one opened (on).
   */
  function guests(id) {
    const p = here();
    if (!openShared || frozen || !p?.ownHome || !isFloorPlace(p.street) || street !== p.street) return null;
    const shownNow = /^pend-/.test(id) ? view(p).get(id) : stacks.get(id);
    if (shownNow) {
      if (shownNow.open !== true || Number(shownNow.by?.id) !== Number(me().id)) return null;
      if (!DROP_OP.test(id)) return { on: true, enabled: false, reason: GUESTS_TEXT.busy };
      // Its table is gone: it lies on the floor, where things are everyone's.
      return engine.query?.('openStackHost', stackAt(shownNow, p.ox), engine) ? { on: true, enabled: true, reason: '' } : null;
    }
    const row = ownGroundRows(engine, p.key).find((r) => r.id === id);
    if (!row || !guestsMayTakeRow(row, table?.items?.[row.classTsid]) || !fits(row.classTsid, row.count)) return null;
    if (isOwnerOnlyStack(p.street, Number(row.x) - (p.ox || 0), Number(row.y))) return null;
    // It goes through the pack, so what keeps it from being dropped keeps it here too (Keep this, a quest's need).
    const room = engine.query?.('packRoom', row.classTsid, row.count, engine);
    const reason = engine.packDropBlocked?.(row.classTsid) || (dropping || queue.length ? GUESTS_TEXT.busy : '') || (room != null && room < row.count ? GUESTS_TEXT.full : '');
    return { on: false, enabled: !reason, reason };
  }

  /** I1613: the switch turned over (guests()). Off, the owner takes the whole of it back onto the piece it stands on. */
  function turnGuests(id) {
    const now = guests(id);
    if (!now) return false;
    let msg = now.reason;
    if (!msg && now.on) {
      const p = here();
      const s = stackAt(stacks.get(id), p.ox);
      const host = engine.query?.('openStackHost', s, engine);
      const res = claim(id, { tsid: p.key, x: s.x, y: host.y, on: host.on, closing: true });
      msg = res?.ok ? '' : res?.msg || DROP_TEXT.gone;
    } else if (!msg) {
      const row = ownGroundRows(engine, here().key).find((r) => r.id === id);
      const res = engine.shareOwnStack?.(id, row.x, row.y, { merge: false, open: true });
      msg = res?.ok ? '' : res?.msg || GUESTS_TEXT.busy;
    }
    if (msg) {
      tell(msg, 2600);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
    }
    return true;
  }

  function list(tsid) {
    const p = drawnHere();
    if (!p || tsid !== p.key || street !== p.street) return [];
    const all = [...view(p).values()].map((s) => {
      const drawn = p.ox ? stackAt(s, p.ox) : s;
      // #1136 / I883: shared stacks in the owner's attic or their treehouse's store are owner-only (lock pip, not "Anyone here can pick this up").
      return p.ownHome && isOwnerOnlyStack(p.street, s.x, s.y) ? { ...drawn, atticLocked: true } : drawn;
    });
    return [...all, ...claimsShown(p.key)];
  }

  publish();

  return {
    client,
    get table() { return table; },
    get street() { return street; },
    /** #1828 / #2037: on a public street or Group Hall Room now, its ground shared with everyone there. */
    get onPublic() { return isPublicStreet(here()?.street) || isHallClubStreet(here()?.street); },
    get stacks() { return [...stacks.values()]; },
    get frozen() { return frozen; },
    get dropping() { return dropping; },
    get queued() { return queue.map((q) => ({ ...q })); },
    get picking() { return picking; },
    get moving() { return moving; },
    get notesShared() { return notesShared; },
    /** A box on its way down (waiting, being weighed, or its answer late): not to be given, unwrapped or dropped again. */
    giftGoingDown(id) {
      return dropping?.gift?.id === id || queue.some((w) => w.gift?.id === id) || [...lateDrops.values()].some((d) => d.gift?.id === id);
    },
    get writing() { return writing; },
    writeNote,
    reportNote,
    bemoan,
    feedBaby,
    melted,
    get bemoaning() { return bemoaning; },
    get pending() { return pending.filter((q) => !q.done).map((q) => ({ ...q })); },
    get claims() { return claims.filter((q) => !q.done).map((q) => ({ ...q })); },
    held,
    ownGrowth,
    drop,
    pickup,
    claim,
    move,
    list,
    guests,
    turnGuests,
    botStacks,
    botStacksReady,
    foodStacks,
    eatFood,
    prepareShot,
    shotStacks,
    botTake,
    botWear,
    wouldShare,
    fits,
    atFriends,
    inFriendsStore,
    keptAtFriends,
    bringStranded,
    here,
    sync,
    shift,
    get shifts() { return shifts.map((q) => ({ ...q })); },
    carry,
    get carryLast() { return carryLast; },
    tick(now) {
      // G1327: a shift waiting to be asked again (refused busy: not applied). One sent is never sent again (the
      // server may have applied it): with no answer in time it is given up, the next one goes.
      for (const q of shiftReqs.expire()) {
        if (shifts[0] === q) shifts.shift();
        shiftLast = 'no-answer';
        publish();
      }
      if (shifts[0] && !shifts[0].sent) sendShift(now);
      // A street change empties the list until the server's ground_state for the new one (#733: not
      // while the window waits on Play here, whose client has left every street).
      if (street && !frozen && street !== client.street) {
        rememberFloor();
        street = '';
        stacks.clear();
        redraw();
      }
      if (frozenFloorHere()) redraw();
      // Drops shown for a place left: given up, back in the pack's view.
      if (pending.some((q) => !q.done && q.street !== client.street)) {
        for (const q of pending) if (q.street !== client.street) endPending(q, { quiet: true });
        pendingChanged();
      }
      if (now - syncedAt > SYNC_EVERY_MS && client.state === 'online') sync();
      // An answer that never came does not hold the drops behind it for good, nor stay shown.
      if (dropping && now - dropping.at >= WAIT_MS) {
        giveUp();
        pump();
      }
      if (lateDrops.size) forgetLateDrops(now);
      // A claim with no answer in time: back on the floor; a late answer still sets it on the shelf.
      if (picking && now - picking.at >= WAIT_MS) {
        const q = picking.entry || null;
        if (q) lateClaims.set(picking.id, { claim: picking.claim });
        const bot = picking.bot;
        picking = null;
        bot?.(null);
        endClaim(q);
        pumpClaims();
      }
      if (moving && ((moving.settled && now >= moving.until) || (!moving.settled && now - moving.at >= WAIT_MS))) {
        moving = null;
        redraw();
      }
    },
  };
}

let session = null;

/** R64: why this player may not pick up a shared rare stack someone else dropped, or ''. */
function rareRefusal(target, engine) {
  if (!multiplayer || !session || engine?.mode !== 'multiplayer' || target?.classId !== 'dropped_item' || !target.state?.shared) return '';
  if (!DROP_OP.test(String(target.state.id || ''))) return '';
  return rarePickupRule(target.state.classTsid, target.state.by?.id, session.client.me?.id);
}

/** #1136: why a visitor may not pick up a shared stack in a house's attic, or ''. */
function atticRefusal(target, engine) {
  if (!multiplayer || !session || engine?.mode !== 'multiplayer' || target?.classId !== 'dropped_item' || !target.state?.shared) return '';
  const id = String(target.state.id || '');
  if (!DROP_OP.test(id)) return '';
  const p = session.here?.();
  const s = session.stacks.find((row) => row.id === id);
  if (!p || !s) return '';
  return atticPickupRule(p.street, s.x, s.y, session.client.me?.id);
}

/** takeable.js 29-44 (drops.go dropLockRadius): why Pick up waits while the player who dropped it stands by it, or ''. */
function besideRefusal(target, engine) {
  if (!multiplayer || !session || engine?.mode !== 'multiplayer' || target?.classId !== 'dropped_item' || !target.state?.shared) return '';
  const s = target.state;
  if (!DROP_OP.test(String(s.id || ''))) return '';
  const root = globalThis.groddleRealtime?.remotes?.get?.(Number(s.by?.id))?.root;
  const at = root && !root.destroyed ? { x: root.x, y: root.y } : null;
  // The item's state says whose it is, not where it lies: its picture and the player's stand in the same px.
  const pic = target.sprite;
  if (!pic || pic.destroyed) return '';
  return dropLockedNow({ by: s.by, x: pic.x, y: pic.y }, session.client.me?.id, at) ? DROP_TEXT.lockedBeside(s.by.name) : '';
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleDrops = session;
  return session;
}

export const dropsMpFeature = {
  id: DROPS_MP_FEATURE_ID,

  init(engine) {
    multiplayer = engine?.mode === 'multiplayer';
  },

  /** #831: the Tower floor hint, told once per save (the character's, online). Solo keeps nothing here. */
  save() {
    return multiplayer && towerHintShown ? { towerHint: 1 } : undefined;
  },

  restore(slice, engine) {
    multiplayer = engine?.mode === 'multiplayer';
    towerHintShown = multiplayer && slice?.towerHint === 1;
    strandedLooked = false;
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    const s = ensure(engine);
    if (s && !strandedLooked) strandedLooked = s.bringStranded();
    s?.tick(Date.now());
  },

  /**
   * #846: asked (engine.collect) before a whole-home picture is drawn: online, a promise that what lies
   * on every floor of my house and Tower has been read from the site. Solo answers nothing (the save's
   * own stacks are drawn from game.js drawOwnStacks).
   */
  homeShotPrepare(engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return [];
    const s = ensure(engine);
    return s ? [s.prepareShot()] : [];
  },

  /**
   * #846: the shared stacks on a floor of my home nobody draws live (homes-feature floorShotContainer),
   * { room: 'interior' | 'tower', floor }: a list (x as kept: a house's ground floor from the house's left
   * end, any other floor its own), or null solo.
   */
  homeShotDrops(where, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.shotStacks(String(where?.room || ''), Number(where?.floor) || 0);
  },

  /** game.js dropPackItem: a public street's drop is everyone's (true: sent to the server). */
  sharedDrop(drop, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.drop(drop) ?? null;
  },

  /**
   * #1828: on ground everyone shares, some drops stay the player's own: a bag with things in it, what
   * can't be traded (drops-mp.js shareReason 'private'). The drop's line and the stack's menu say so, or a player hides
   * a present for others to find and nobody can. '' where every drop is the player's own (solo, a quest room).
   */
  privateDropNote(engine) {
    return multiplayer && engine?.mode === 'multiplayer' && session?.onPublic ? DROP_TEXT.onlyYou : '';
  },

  /** gifts-feature: whether a wrapped box is on its way down to the street (its answer takes it out of the pack). */
  presentGoingDown(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.giftGoingDown(String(id || '')) ? true : null;
  },

  /** game.js pickupDroppedWorldItem: a shared stack, or the part of it asked for (count), goes to the first to ask. */
  sharedPickup(target, engine, count) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.pickup(target, count);
  },

  /**
   * game.js beginVerbAction, and the verb menu while the window waits on Play here: a shared floor
   * stack is not picked up while this page is not online (pickup says the same after the swing).
   */
  verbRefusedNow(target, verbId, engine) {
    if (verbId !== 'pickup' || !multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const id = String(target?.state?.id || target?.worldItemId || '');
    if (!DROP_OP.test(id) || session.client.state === 'online') return null;
    return offlineLine(session.client);
  },

  /**
   * R64, rare_item canPickup (antique_spigot.js 326-334): a rare item on the shared ground comes up only
   * for its owner, the player who dropped it ("This does not belong to you!"). #1136: a shared stack in
   * someone else's attic is locked to the house's owner too. Pick up is greyed with that line; the
   * realtime server (drops.go) refuses the take as well. The same while its dropper stands by it (besideRefusal).
   */
  decorateVerbs(target, verbs, engine) {
    const why = rareRefusal(target, engine) || atticRefusal(target, engine) || besideRefusal(target, engine);
    if (why) return greyPickup(verbs, why);
    // I1613: on a thing the owner set on a table, whether guests may take it.
    const guests = target?.classId === 'dropped_item' ? dropsMpFeature.guestsMayTake(target.state?.id || target.worldItemId, engine) : null;
    return guests ? withGuestsRow(verbs, guests) : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (target?.classId !== 'dropped_item' || verbId !== GUESTS_VERB) return null;
    return dropsMpFeature.setGuestsMayTake(target.state?.id || target.worldItemId, engine) === true;
  },

  /** I1613: the "Guests may take this" switch of a stack here ({ on, enabled, reason }), or null when it has none. */
  guestsMayTake(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.guests(String(id || ''));
  },

  /** I1613: turn that switch over. True when it was handled (done, or refused with a line). */
  setGuestsMayTake(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.turnGuests(String(id || ''));
  },

  /** I1613 (neighbours-mp-feature): the stacks guests may take here, in this game's px. */
  openedStacks(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.list(String(tsid || '')).filter((s) => s.open === true);
  },

  /** R64 / #1136: and no other way up (game.js pickupDroppedWorldItem) takes it either. */
  groundPickupRefused(target, engine) {
    return rareRefusal(target, engine) || atticRefusal(target, engine) || besideRefusal(target, engine) || null;
  },

  /** game.js packDropBlockReason: in a friend's apartment, treehouse or model home, what the shared floor can't take stays in the pack. */
  packDropBlockReason(classTsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    // I883: nor anything at all in the store under a friend's treehouse deck: only its owner picks up there.
    if (session.inFriendsStore()) return TREEHOUSE_STORE_TEXT.ownerOnly;
    return session.keptAtFriends(String(classTsid || '')) ? DROP_TEXT.friendsRoom : null;
  },

  /** game.js packBagDropBlockReason: a bag with things in it can't lie on a shared floor, so not there either. */
  packBagContentBlockReason(classTsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.atFriends() ? DROP_TEXT.friendsRoomBag : null;
  },

  /** R50 (homes-feature Decoration Mode): the owner moved a shared stack; it is set down in their save when the site says it moved. */
  claimSharedStack(id, to, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.claim(id, to);
  },

  /** Lane roofkeep (homes-feature carrySharedHere): the owner's house changed; the shared stacks here go where `moves` say. */
  carrySharedStacks(moves, done, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.carry(moves, done) ? true : null;
  },

  /** G1327 (homes-feature unexpandHouse): the house or Tower floor was un-expanded; the shared stacks from `from` (room x) move by dx. */
  homeStacksShifted(shift, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.shift(shift?.from, shift?.dx) ? true : null;
  },

  /** homes-feature Decoration Mode: the owner moved a shared stack along their floor; it stays shared (drops.go moveFrame). */
  moveSharedStack(id, to, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.move(id, to);
  },

  /** game.js pack drop prompt: the drop verb's own words when the stack goes to everyone (shared stacks never merge). */
  sharedDropPrompt(classTsid, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.wouldShare(classTsid) ? DROP_TEXT.prompt : null;
  },

  /** game.js renderPackBar: what the drops shown before their answer take out of the pack's view ({ class: n }), or null. */
  packHeld(engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.held();
  },

  /** game.js refreshDroppedWorldItems: what Decoration Mode's claims shown add to the save's own stacks here ({ row id: n }), or null. */
  ownStackGrowth(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const p = session.here();
    return p && String(tsid || '') === p.key ? session.ownGrowth(p.key) : null;
  },

  /** game.js shareOwnStack: whether `count` of a class goes to the shared floor here as one stack. */
  sharedDropFits(classTsid, count, engine) {
    if (!multiplayer || engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.fits(classTsid, count) ? true : null;
  },

  /**
   * Decoration Mode marks (game.js refreshDroppedWorldItems, js/home-stack-marks.js): true while I
   * stand at my own home online (house, back yard, Tower floor, home street), where my own stacks
   * are mine alone and the server's are anyone's there.
   */
  homeStackMarks(engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const p = session.here();
    return p?.ownHome === true && homeFloorOf(p.street) != null ? true : null;
  },

  /** G1316 (craftybot-feature locationRows): the shared stacks at `tsid` the owner's Crafty Bot may take, or null. */
  craftybotSharedStacks(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const out = session.botStacks(String(tsid || ''));
    return out.length ? out : null;
  },

  /** Whether the owner's shared floor snapshot for `tsid` has arrived from realtime (false while still loading, null elsewhere). */
  craftybotSharedReady(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.botStacksReady(String(tsid || ''));
  },

  /** Austin 2026-12-21 (animal-mood-feature): shared food stacks at `tsid` that the owner's home piggies may eat. */
  sharedFoodStacks(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const out = session.foodStacks(String(tsid || ''));
    return out.length ? out : null;
  },

  /** Austin 2026-12-21 (animal-mood-feature): ask the server (ground_eat) to consume one from a shared home food stack. */
  sharedHomePiggyEat(id, pig, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.eatFood(id, pig) ? true : null;
  },

  /** G1316 (craftybot-feature world.take): the bot's take of a shared stack, the owner's pickup; true when asked. */
  craftybotSharedTake(id, n, done, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.botTake(id, n, done) ? true : null;
  },

  /** #964 (craftybot-feature world.wear): the bot's wear of a tool on the shared floor; { broke } when sent, else null. */
  craftybotSharedWear(id, wear, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.botWear(id, wear);
  },

  /** game.js refreshDroppedWorldItems: the shared stacks to draw with the player's own. */
  sharedDroppedStacks(tsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const out = session.list(String(tsid || ''));
    return out.length ? out : null;
  },

  /** #891 (street-furniture-feature): the words of a note lying on the shared ground (its copy's shape), or null. */
  sharedGroundNoteWords(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const s = session.stacks.find((x) => x.id === String(id || ''));
    return s?.classTsid === NOTE_CLASS ? s.tags?.[0] || {} : null;
  },

  /** #891 (street-furniture-feature): Write on, on a note lying on the shared ground; true when sent. */
  sharedGroundNoteWrite(id, title, body, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.writeNote(id, title, body);
  },

  /** #1023 (sno-cones-feature): Bemoan, on a Sno Cone lying on the shared ground; true when sent, false when refused here. */
  sharedSnoConeBemoan(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.bemoan(id);
  },

  /** #1986 (animal-husbandry-feature): Feed a baby critter lying on the shared ground; true when sent, false when refused here. */
  sharedGroundFeedBaby(id, food, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.feedBaby(id, food);
  },

  /** #1023 (sno-cones-feature meltSnoCones): a shared cone past its melt is drawn no more; true when it was drawn. */
  sharedSnoConeMelted(id, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.melted(id) ? true : null;
  },

  /** #891: Report a note lying on the shared ground: a promise of { ok, text }. */
  sharedGroundNoteReport(id, why, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    return session.reportNote(id, why);
  },
};
