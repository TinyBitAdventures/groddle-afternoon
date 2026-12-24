/**
 * Make It Yours as a feature module (see js/feature-host.js): the Magic Rock's offer of the quest in your own
 * house, and its accept. Ours: Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 3 (A).
 * The quest and its rules are js/make-it-yours-quest.js; the steps are counted by the hooks in
 * features/homes-feature.js (Decorate, set out, move, flip, Change style, Pick up, a trophy dropped on a case)
 * and features/home-storage-feature.js (a trophy put in a case through its Open), through makeItYoursStep.
 * quest-offers-feature routes those events and turns the quest in by itself, rewards once.
 *
 * The offer: in your own house (homeContext inHome, owned, place 'house': where your Magic Rock stands, as
 * build_a_tower's giver in magic_rock.js), once the house has been quiet a while (no Decorate or Cultivate
 * open, no other offer or dialogue up), as the Crafty Bot's quests wait (craftybot-feature offerCraftyQuest).
 * "Maybe later" (or the card's X) asks again in AGAIN_MS. Never in a practice copy (the Showroom is one) or
 * before the quest's date (js/quest-schedule.js).
 *
 * QA:
 *   &homedemo=interior&questdemo=make_it_yours   the offer 1.5 s after the house is drawn (past questoffer=off)
 *   &makeityours=accept                          take the quest as soon as you are in your house
 *   add &questdate=2027-02-01 while the schedule holds it back.
 * Canvas data: makeItYours ("offer-open", "active:<done steps>/<steps>", "done", or "").
 */
import { acceptOffer } from '../quest-offers.js?v=ad66a66e';
import { parseQuestConversation } from '../quests.js?v=29544bb0';
import { qaHandlesAllowed } from '../qa-gate.js?v=f4e2cd82';
import {
  MAKE_IT_YOURS_DEF,
  MAKE_IT_YOURS_EVENTS,
  MAKE_IT_YOURS_QUEST,
  inPracticeCopy,
  makeItYoursStep,
  makeItYoursToOffer,
} from '../make-it-yours-quest.js?v=a71884d8';

export const MAKE_IT_YOURS_FEATURE_ID = 'make-it-yours';

/** How long the house stays quiet before the rock speaks up, and how long "Maybe later" waits. */
export const FIRST_MS = 20_000;
export const AGAIN_MS = 10 * 60_000;

let offerAt = 0;
let offerOpen = false;
// The card may wait behind another (game.js holdScriptedDialog, an award): offerSeen once it is up, offerSince when asked.
let offerSeen = false;
let offerSince = 0;
/** How long a card asked for may wait to show before the offer counts as closed. */
const OFFER_HELD_MS = 60_000;
let lastCheck = 0;
let lastData = null;
let qa = '';

function homeNow(engine) {
  try { return engine.homeContext?.() || null; } catch { return null; }
}

function offerId(engine) {
  return makeItYoursToOffer(engine.questState, { home: homeNow(engine), practice: inPracticeCopy() });
}

/** Nothing else on screen: no edit mode, no other offer or dialogue, no window the player is busy in. */
function quiet(engine, forced) {
  if (!forced && engine.param?.('questoffer') === 'off') return false;
  if (engine.questOffersHeld?.() || engine.questDialogueOpen?.()) return false;
  if (engine.query?.('homeEditMode')) return false;
  return true;
}

function questCtx(engine) {
  return { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc };
}

/** Take the quest (the offer's accept, or QA). Decorate already open counts its step at once. */
function accept(engine) {
  const res = acceptOffer(engine.questState, MAKE_IT_YOURS_QUEST, questCtx(engine));
  if (!res.ok) return false;
  engine.pushActivity?.(`New quest: ${res.def?.title || MAKE_IT_YOURS_DEF.title}`);
  if (engine.query?.('homeEditMode') === 'decorate') makeItYoursStep(engine, MAKE_IT_YOURS_EVENTS.decorate);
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
  engine.offerQuestDialogue({
    title: MAKE_IT_YOURS_DEF.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(MAKE_IT_YOURS_DEF.offer),
    acceptLabel: MAKE_IT_YOURS_DEF.acceptLabel,
    declineLabel: 'Maybe later',
    onAccept: () => done(true),
    onDecline: () => done(false),
  });
  publish(engine);
  return true;
}

function step(engine) {
  // An offer closed without an answer (its X, Escape) asks again later, as "Maybe later" does.
  // A card still waiting to show is not closed (OFFER_HELD_MS at most).
  if (offerOpen) {
    if (engine.questDialogueOpen?.()) offerSeen = true;
    else if (offerSeen || performance.now() - offerSince > OFFER_HELD_MS) {
      offerOpen = false;
      offerAt = performance.now() + AGAIN_MS;
    }
  }
  if (!engine.questState || offerOpen) return;
  if (!offerId(engine)) {
    // Out of the house (or nothing to offer): the quiet wait starts again next time, unless "Maybe later" set it.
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

/** QA: the quest's state on the canvas. */
function publish(engine) {
  const qs = engine?.questState;
  let text = '';
  if (offerOpen) text = 'offer-open';
  else if ((qs?.completed || []).includes(MAKE_IT_YOURS_QUEST)) text = 'done';
  else if (qs?.active?.[MAKE_IT_YOURS_QUEST]) {
    const progress = qs.active[MAKE_IT_YOURS_QUEST].progress || {};
    const reqs = MAKE_IT_YOURS_DEF.requirements;
    text = `active:${reqs.filter((r) => Number(progress[r.name]) >= 1).length}/${reqs.length}`;
  }
  if (text === lastData) return;
  lastData = text;
  engine?.setData?.('makeItYours', text);
}

export const makeItYoursFeature = {
  id: MAKE_IT_YOURS_FEATURE_ID,

  init(engine) {
    const want = String(engine.param?.('makeityours') || '').toLowerCase();
    const demo = String(engine.param?.('questdemo') || '').toLowerCase() === MAKE_IT_YOURS_QUEST;
    qa = qaHandlesAllowed() ? (want === 'accept' ? 'accept' : want === 'offer' || demo ? 'offer' : '') : '';
  },

  onTick(dtMs, now, engine) {
    const t = performance.now();
    if (t - lastCheck < 250) return;
    lastCheck = t;
    step(engine);
    publish(engine);
  },
};
