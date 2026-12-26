/**
 * Hall Monitor, the Group Hall tour (ours; Austin 2026-12-19, Explainer dec-19-quests-for-finished-features
 * call 2, A). The quest, its words and its counting rules are js/hall-tour-quest.js; this runs them. Online
 * only, as the halls are (G331): solo it does nothing but for the hall demo's QA below.
 *
 * - The offer: the Magic Rock, at a quiet moment, once the site's groups list says a group of yours owns a
 *   hall whose rooms are open (js/group-hall-social.js hallSocialJob). "Maybe later" asks again in
 *   OFFER_AGAIN_MS. Not before its date (js/quest-schedule.js, the lead's row).
 * - The rooms: each tick, the room you stand in counts once the realtime server has taken your join there
 *   (the client's street, set by the server's "street" frame) and the hall is your group's
 *   (hall-tour-quest.js placeCounts).
 * - The rest: the hall features call engine.query('hallTourDid', act, { group | job }, engine) after the
 *   server or the site confirmed the act (hall-goals-feature openBoard; hall-books-feature the Bookcase,
 *   a read, a shelving; hall-library-feature a read, a shelving; group-hall-social-feature a settled
 *   cabinet move, a stocked shop box). This answers null, so no other feature's answer is hidden.
 * - The steps count through engine.achievement (quest-offers-feature routes them and turns the quest in,
 *   rewards once: completeQuest pays only an active quest, acceptOffer refuses a done one).
 *
 * QA (solo, the hall demo's stand-ins; never online, the online page strips its query string):
 *   /play/?autostart=1&fresh=1&resetgame=1&questoffer=off&questfx=0&timedemo=day&halldemo=built
 *   &hallstart=room&questdate=2027-02-01&halltour=offer (the offer at once) | accept (taken at once) |
 *   complete (taken, then every step counted, for the completion card).
 *   Canvas data: hallTour ("<id>:<offered|active|done>" and the steps counted), hallTourLast.
 */
import { HALL_TOUR_DEF, HALL_TOUR_EVENTS, HALL_TOUR_QUEST, actSteps, hallTourToOffer, placeCounts, stepOpen, tourPlace } from '../hall-tour-quest.js?v=23f35141';
import { acceptOffer } from '../quest-offers.js?v=cb46749e';
import { parseQuestConversation } from '../quests.js?v=cf81edba';
import { addItem, countItem } from '../inventory.js?v=f2b875a0';
import { OPEN_HALL_STREETS, hallFeatures } from '../group-hall-lot.js?v=69600f67';
import { HALL_STREET_JOBS, hallOwnerOf } from '../group-hall-street.js?v=22ed396c';
import { hallDemo } from '../hall-demo.js?v=c720b3bb';

export const HALL_TOUR_FEATURE_ID = 'hall-tour';

const OFFER_FIRST_MS = 20_000;
const OFFER_AGAIN_MS = 10 * 60_000;
const COMPLETE_STEP_MS = 500;

let offerAt = 0;
let offerOpen = false;
// The card may wait behind another (game.js holdScriptedDialog, an award): offerSeen once it is up, offerSince when asked.
let offerSeen = false;
let offerSince = 0;
/** How long a card asked for may wait to show before the offer counts as closed. */
const OFFER_HELD_MS = 60_000;
let qa = ''; // offer | accept | complete (solo hall demo only)
let qaSteps = null; // complete: the steps still to count
let qaNextAt = 0;
let last = '';

const online = (engine) => engine?.mode === 'multiplayer';
/** The solo hall demo (QA): its stand-ins for the site and the server, never a save online. */
const demoPage = (engine) => !online(engine) && Boolean(hallDemo());
const client = (engine) => (online(engine) ? engine.query?.('realtimeClient') || null : null);
const myGroupIds = (engine) => engine?.query?.('myGroupIds', engine) ?? null;
const ownerGroup = (engine, job) => Number(hallOwnerOf(engine, String(job || ''))?.group?.id) || 0;
/** The halls with their own street and rooms (js/group-hall-social.js hallSocialJob). */
const openJobs = () => OPEN_HALL_STREETS.filter((job) => HALL_STREET_JOBS[job]);

/** The tour may run here: online with the hall work on, or the solo hall demo. */
function tourLive(engine) {
  if (demoPage(engine)) return true;
  return online(engine) && hallFeatures() && client(engine)?.state === 'online';
}

function running(engine) {
  return Boolean(engine?.questState?.active?.[HALL_TOUR_QUEST]);
}

/** Count step `key` (once: a flag), only while the tour runs. */
function count(engine, key, why) {
  if (!stepOpen(engine?.questState, key)) return false;
  engine.achievement?.(HALL_TOUR_EVENTS[key], 1);
  last = `${key}:${why}`;
  publish(engine);
  return true;
}

function questCtx(engine) {
  return { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc, addItem, countItem };
}

/** Take the tour (the offer's accept, or QA). The room you stand in counts on the next tick. */
function acceptTour(engine) {
  const res = acceptOffer(engine.questState, HALL_TOUR_QUEST, questCtx(engine));
  if (!res.ok) {
    last = `accept:${res.reason || 'refused'}`;
    publish(engine);
    return false;
  }
  engine.pushActivity?.(`New quest: ${res.def.title}`);
  engine.updateHud?.();
  engine.save?.();
  last = 'accepted';
  publish(engine);
  return true;
}

function quiet(engine, forced) {
  if (!forced && engine.param?.('questoffer') === 'off') return false;
  return !(engine.questOffersHeld?.() || engine.questDialogueOpen?.());
}

function offerTour(engine, forced = false) {
  if (offerOpen || !engine.questState || typeof engine.offerQuestDialogue !== 'function') return false;
  // Online the hall work's own switch and a live socket; solo only the hall demo's QA (&halltour=offer).
  const may = online(engine) ? tourLive(engine) : demoPage(engine) && forced;
  const id = hallTourToOffer(engine.questState, { online: may, groups: engine.query?.('myGroupList', engine) ?? null, openJobs: openJobs() });
  if (!id || !quiet(engine, forced)) return false;
  offerOpen = true;
  offerSeen = false;
  offerSince = performance.now();
  // Answered once: its own flag, so a card shown late (after a held dialog or an award) still takes its yes.
  let answered = false;
  const done = (accepted) => {
    if (answered) return;
    answered = true;
    offerOpen = false;
    if (accepted) acceptTour(engine);
    else offerAt = performance.now() + OFFER_AGAIN_MS;
    publish(engine);
  };
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: HALL_TOUR_DEF.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(HALL_TOUR_DEF.offer),
    acceptLabel: HALL_TOUR_DEF.acceptLabel,
    declineLabel: 'Maybe later',
    onAccept: () => done(true),
    onDecline: () => done(false),
  });
  last = 'offered';
  publish(engine);
  return true;
}

function offerStep(engine) {
  // An offer closed without an answer (its X, Escape) asks again later, as "Maybe later" does.
  // A card still waiting to show is not closed (OFFER_HELD_MS at most).
  if (offerOpen) {
    if (engine.questDialogueOpen?.()) offerSeen = true;
    else if (offerSeen || performance.now() - offerSince > OFFER_HELD_MS) {
      offerOpen = false;
      offerAt = performance.now() + OFFER_AGAIN_MS;
    }
  }
  if (running(engine)) return;
  if (qa === 'accept' || qa === 'complete') {
    if (!engine.questState || !hallTourToOffer(engine.questState, { online: true, groups: engine.query?.('myGroupList', engine) ?? null, openJobs: openJobs() })) return;
    if (acceptTour(engine) && qa === 'complete') {
      qaSteps = Object.keys(HALL_TOUR_EVENTS);
      qaNextAt = performance.now() + 1500;
    }
    qa = '';
    return;
  }
  if (!offerAt) offerAt = performance.now() + (qa === 'offer' ? 1500 : OFFER_FIRST_MS);
  if (performance.now() < offerAt) return;
  if (offerTour(engine, qa === 'offer')) qa = '';
  else offerAt = performance.now() + (qa === 'offer' ? 1000 : OFFER_FIRST_MS);
}

/** The room you stand in, once the server took you there (online) and the hall is your group's. */
function placeStep(engine) {
  const here = tourPlace(engine.streetTsid);
  if (!here || !stepOpen(engine.questState, here.step)) return;
  const step = placeCounts({
    tsid: engine.streetTsid,
    confirmed: client(engine)?.street || '',
    online: online(engine),
    demo: demoPage(engine),
    ownerGroup: ownerGroup(engine, here.job),
    myGroupIds: myGroupIds(engine),
  });
  if (step) count(engine, step, `place:${here.job}`);
}

function qaCompleteStep(engine) {
  if (!qaSteps || !running(engine) || performance.now() < qaNextAt) return;
  const key = qaSteps.shift();
  if (key) count(engine, key, 'qa');
  qaNextAt = performance.now() + COMPLETE_STEP_MS;
  if (!qaSteps.length) qaSteps = null;
}

/** QA: the tour's state, "<id>:<offered|active|done>" and the steps counted. */
function tourData(engine) {
  const qs = engine?.questState;
  if (!qs) return '';
  if ((qs.completed || []).includes(HALL_TOUR_QUEST)) return `${HALL_TOUR_QUEST}:done`;
  const quest = qs.active?.[HALL_TOUR_QUEST];
  if (quest) {
    const steps = Object.keys(HALL_TOUR_EVENTS).filter((k) => Number(quest.progress?.[HALL_TOUR_EVENTS[k]]) >= 1);
    return `${HALL_TOUR_QUEST}:active:${steps.join('+')}`;
  }
  return offerOpen ? `${HALL_TOUR_QUEST}:offered` : '';
}

function publish(engine) {
  engine?.setData?.('hallTour', tourData(engine));
  engine?.setData?.('hallTourLast', last);
}

export const hallTourFeature = {
  id: HALL_TOUR_FEATURE_ID,

  init(engine) {
    // QA (solo hall demo only): &halltour=offer | accept | complete.
    const want = String(engine.param?.('halltour') || '');
    qa = demoPage(engine) && ['offer', 'accept', 'complete'].includes(want) ? want : '';
  },

  onTick(dtMs, now, engine) {
    if (!engine?.started || !engine.questState) return;
    if (!tourLive(engine)) return;
    offerStep(engine);
    if (!running(engine)) return;
    placeStep(engine);
    qaCompleteStep(engine);
  },

  /**
   * A hall act the server or the site confirmed (see the header): `act` one of hall-tour-quest.js
   * HALL_TOUR_ACTS, `info` { group } or { job } (its owner's group). Counted in a group of yours only.
   * Answers null (no opinion), so engine.query goes on to nobody else's loss.
   */
  hallTourDid(act, info = {}, engine) {
    if (!engine || !running(engine) || !tourLive(engine)) return null;
    const group = Number(info?.group) || ownerGroup(engine, info?.job);
    for (const key of actSteps(String(act || ''), { group, myGroupIds: myGroupIds(engine) })) count(engine, key, String(act));
    return null;
  },
};

/** Tests: forget the offer's timers and the QA mode. */
export function resetHallTour() {
  offerAt = 0;
  offerOpen = false;
  qa = '';
  qaSteps = null;
  qaNextAt = 0;
  last = '';
}
