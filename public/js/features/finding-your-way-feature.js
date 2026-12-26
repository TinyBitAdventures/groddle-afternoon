/**
 * Finding Your Way as a feature module (see js/feature-host.js): the Magic Rock's offer of the quest on the
 * streets, its accept, and its steps. Ours: Austin 2026-12-19, Explainer dec-19-quests-for-finished-features
 * call 1 (A), held until the Resource Finder left the Testers' Lab (Explainer dec-19-evening-check call 15, A).
 * The quest and its rules are js/finding-your-way-quest.js.
 *
 * - The offer: on an open street (not a home, a scene or Gentle Island) once the tutorial is over (no offer
 *   hold: newxp-feature holdQuestOffers), after the street has been quiet a while (no other offer or
 *   dialogue up). Glitch's A Little Tutorial Reinforcement came from the familiar after the tutorial, and our
 *   familiar is the Magic Rock. "Maybe later" (or the card's X) asks again in AGAIN_MS. Not before its date
 *   (js/quest-schedule.js).
 * - Steps 1 to 3: finder-feature calls engine.query('findingYourWayDid', act, { thingId, tsid }, engine) after
 *   the Find did it (a thing chosen, a row picked, a route or stop the Map took, a teleport that launched).
 *   This answers null, so no other feature's answer is hidden.
 * - Step 4: each tick, the street you stand on, when it is one step 3 set.
 * - Step 5: onEvent, the game's own harvest, donation or vendor event for that thing, on that street.
 * - The steps count through engine.achievement (quest-offers-feature routes them and turns the quest in,
 *   rewards once). What the Find chose is kept in this feature's save slice, so a reload keeps the way.
 *
 * QA:
 *   &questdemo=finding_your_way      the offer 1.5 s after a street is drawn (past questoffer=off)
 *   &findingyourway=accept           take the quest as soon as you stand on a street
 *   add &questdate=2027-02-01 while the schedule holds it back.
 * Canvas data: findingYourWay ("offer-open", "active:<done steps>/<steps>", "done", or "").
 */
import { acceptOffer } from '../quest-offers.js?v=f0cbc36a';
import { parseQuestConversation } from '../quests.js?v=146eb86c';
import { qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { GENTLE_ISLAND_TSIDS, isNewxpSceneTsid } from '../newxp.js?v=bd423d58';
import {
  FINDING_YOUR_WAY_DEF,
  FINDING_YOUR_WAY_EVENTS,
  FINDING_YOUR_WAY_QUEST,
  emptyTrack,
  findingYourWayAct,
  findingYourWayActive,
  findingYourWayArrive,
  findingYourWayGather,
  findingYourWayToOffer,
  normalizeTrack,
  streetKey,
} from '../finding-your-way-quest.js?v=4b18ea4b';

export const FINDING_YOUR_WAY_FEATURE_ID = 'finding-your-way';

/** How long a street stays quiet before the rock speaks up, and how long "Maybe later" waits. */
export const FIRST_MS = 20_000;
export const AGAIN_MS = 10 * 60_000;
/** How long an asked card may wait behind another before it counts as closed. */
export const HELD_MS = 60_000;

let offerAt = 0;
let offerOpen = false;
// The card may wait behind another (game.js holdScriptedDialog, an award): offerSeen once it is up, offerSince when asked.
let offerSeen = false;
let offerSince = 0;
let lastCheck = 0;
let lastData = null;
let qa = '';
let track = emptyTrack();

/** An open street of the world: not a home, a scene, a tutorial scene or Gentle Island. */
function onStreet(engine) {
  const tsid = String(engine?.streetTsid || '');
  if (!/^[GL][A-Z0-9]{5,20}$/.test(tsid)) return false;
  if (isNewxpSceneTsid(tsid) || GENTLE_ISLAND_TSIDS.includes(streetKey(tsid))) return false;
  try {
    if (engine.inScene?.()) return false;
    if (engine.homeContext?.()?.inHome) return false;
  } catch { return false; }
  return true;
}

function offerId(engine) {
  return findingYourWayToOffer(engine.questState, { onStreet: onStreet(engine) });
}

/** Nothing else on screen: no other offer or dialogue, no tutorial hold. */
function quiet(engine, forced) {
  if (!forced && engine.param?.('questoffer') === 'off') return false;
  return !(engine.questOffersHeld?.() || engine.questDialogueOpen?.());
}

function questCtx(engine) {
  return { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc };
}

/** Count the steps a rule returned, in order (each once: a flag). */
function count(engine, steps) {
  for (const key of steps) engine.achievement?.(FINDING_YOUR_WAY_EVENTS[key], 1);
  if (steps.length) {
    engine.save?.();
    publish(engine);
  }
  return steps.length > 0;
}

/** Take the quest (the offer's accept, or QA). The Find starts fresh: steps count from here. */
function accept(engine) {
  const res = acceptOffer(engine.questState, FINDING_YOUR_WAY_QUEST, questCtx(engine));
  if (!res.ok) return false;
  track = emptyTrack();
  engine.pushActivity?.(`New quest: ${res.def?.title || FINDING_YOUR_WAY_DEF.title}`);
  engine.updateHud?.();
  engine.save?.();
  return true;
}

function offer(engine, forced = false) {
  if (offerOpen || typeof engine.offerQuestDialogue !== 'function') return false;
  if (!offerId(engine) || !quiet(engine, forced)) return false;
  offerOpen = true;
  offerSeen = false;
  offerSince = performance.now();
  // Answered once: its own flag, so a card shown late (after a held dialog or an award) still takes its yes.
  let answered = false;
  const done = (accepted) => {
    if (answered) return;
    answered = true;
    offerOpen = false;
    if (accepted) accept(engine);
    else offerAt = performance.now() + AGAIN_MS;
    publish(engine);
  };
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: FINDING_YOUR_WAY_DEF.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(FINDING_YOUR_WAY_DEF.offer),
    acceptLabel: FINDING_YOUR_WAY_DEF.acceptLabel,
    declineLabel: 'Maybe later',
    onAccept: () => done(true),
    onDecline: () => done(false),
  });
  publish(engine);
  return true;
}

function offerStep(engine) {
  // An offer closed without an answer (its X, Escape) asks again later, as "Maybe later" does. A card still
  // waiting to show is not closed (HELD_MS at most).
  if (offerOpen) {
    if (engine.questDialogueOpen?.()) offerSeen = true;
    else if (offerSeen || performance.now() - offerSince > HELD_MS) {
      offerOpen = false;
      offerAt = performance.now() + AGAIN_MS;
    }
  }
  if (!engine.questState || offerOpen) return;
  if (!offerId(engine)) {
    // Off the streets (or nothing to offer): the quiet wait starts again next time, unless "Maybe later" set it.
    if (offerAt && offerAt - performance.now() < FIRST_MS) offerAt = 0;
    return;
  }
  if (qa === 'accept') {
    qa = '';
    accept(engine);
    return;
  }
  if (!offerAt) offerAt = performance.now() + (qa === 'offer' ? 1500 : FIRST_MS);
  if (performance.now() < offerAt) return;
  if (offer(engine, qa === 'offer') && qa === 'offer') qa = '';
}

/** Step 4: standing on a street step 3 set. */
function arriveStep(engine) {
  if (!findingYourWayActive(engine.questState) || !track.targets.length || !onStreet(engine)) return;
  const res = findingYourWayArrive(engine.questState, track, engine.streetTsid);
  track = res.track;
  count(engine, res.steps);
}

/** QA: the quest's state on the canvas. */
function publish(engine) {
  const qs = engine?.questState;
  let text = '';
  if (offerOpen) text = 'offer-open';
  else if ((qs?.completed || []).includes(FINDING_YOUR_WAY_QUEST)) text = 'done';
  else if (qs?.active?.[FINDING_YOUR_WAY_QUEST]) {
    const progress = qs.active[FINDING_YOUR_WAY_QUEST].progress || {};
    const reqs = FINDING_YOUR_WAY_DEF.requirements;
    text = `active:${reqs.filter((r) => Number(progress[r.name]) >= 1).length}/${reqs.length}`;
  }
  if (text === lastData) return;
  lastData = text;
  engine?.setData?.('findingYourWay', text);
}

export const findingYourWayFeature = {
  id: FINDING_YOUR_WAY_FEATURE_ID,

  init(engine) {
    const want = String(engine.param?.('findingyourway') || '').toLowerCase();
    const demo = String(engine.param?.('questdemo') || '').toLowerCase() === FINDING_YOUR_WAY_QUEST;
    qa = qaHandlesAllowed() ? (want === 'accept' ? 'accept' : want === 'offer' || demo ? 'offer' : '') : '';
  },

  onTick(dtMs, now, engine) {
    const t = performance.now();
    if (t - lastCheck < 250) return;
    lastCheck = t;
    if (!engine?.questState) return;
    // A finished quest has no way left to remember.
    if ((engine.questState.completed || []).includes(FINDING_YOUR_WAY_QUEST) && (track.thing || track.targets.length)) track = emptyTrack();
    offerStep(engine);
    arriveStep(engine);
    publish(engine);
  },

  /** Step 5: the game's own event for the thing found, on the street you got to. */
  onEvent(counter, amount, engine) {
    if (!engine || !findingYourWayActive(engine.questState) || !track.at || !onStreet(engine)) return;
    count(engine, findingYourWayGather(engine.questState, track, counter, engine.streetTsid));
  },

  /**
   * Steps 1 to 3, from finder-feature after the Find did it: `act` one of FYW_ACTS (search, pick, route,
   * teleport), `info` { thingId, tsid }. Answers null (no opinion), so engine.query goes on to the others.
   */
  findingYourWayDid(act, info = {}, engine) {
    if (!engine || !findingYourWayActive(engine.questState)) return null;
    const res = findingYourWayAct(engine.questState, track, String(act || ''), info || {});
    track = res.track;
    count(engine, res.steps);
    if (!res.steps.length && track.targets.length) arriveStep(engine);
    return null;
  },

  save() {
    return normalizeTrack(track);
  },

  restore(slice) {
    track = normalizeTrack(slice);
  },
};

/** Tests: forget the offer's timers, the QA mode and the way. */
export function resetFindingYourWay() {
  offerAt = 0;
  offerOpen = false;
  offerSeen = false;
  offerSince = 0;
  lastCheck = 0;
  lastData = null;
  qa = '';
  track = emptyTrack();
}

/** Tests: the way so far. */
export function findingYourWayTrack() {
  return normalizeTrack(track);
}
