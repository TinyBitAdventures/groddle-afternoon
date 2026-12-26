/**
 * A Day's Work as a feature module (see js/feature-host.js): the Magic Rock's offer of Tiny Speck's unfinished
 * quest, the game day's count of its four things, and the quest log's lines. Austin 2026-12-24 (Explainer
 * dec-24-bugs-for-later call 6, A). The quest and its rules are js/days-work-quest.js.
 *
 * - The offer: on an open street, once it has been quiet a while, as Every Tool in the Box (big-toolbox-feature).
 *   "Maybe later" (or the card's X) asks again in AGAIN_MS. Not before its date (js/quest-schedule.js).
 * - The count: homes-feature, imagination-feature and giant-icons-feature call
 *   engine.query('daysWorkDid', step, engine) once the rock handed its iMG over, the free re-deal was dealt, or an
 *   Icon was reflected on (online: once the site said yes). This answers null, so no other feature's answer is
 *   hidden. The quoin limit is read each tick from engine.quoinState.
 * - Each step goes through engine.achievement, which turns the quest in at the last one (quest-offers-feature).
 *
 * QA:
 *   &questdemo=daily_mechanics      the offer 1.5 s after a street is drawn (past questoffer=off)
 *   &dayswork=accept                take the quest as soon as you stand on a street
 *   add &questdate=2027-01-12 while the schedule holds it back, and &icondemo=1 for an Icon and the level.
 * Canvas data: daysWork ("offer-open", "active:<steps done today>", "done", or "").
 */
import { acceptOffer } from '../quest-offers.js?v=f0cbc36a';
import { getQuestCatalog } from '../content-catalogs.js?v=5d9c47c8';
import { parseQuestConversation } from '../quests.js?v=146eb86c';
import { qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { GENTLE_ISLAND_TSIDS, isNewxpSceneTsid } from '../newxp.js?v=bd423d58';
import { getGameDayKey, msUntilNewDay } from '../game-day.js?v=7985047b';
import { GIANT_ICON_DATA } from '../giant-icons-data.js?v=5026b09c';
import {
  DAYS_WORK_EVENTS,
  DAYS_WORK_QUEST,
  DAYS_WORK_STEPS,
  daysWorkActive,
  daysWorkDone,
  daysWorkLog,
  daysWorkToOffer,
  hadQuoins,
  quoinLimitReached,
  rollWorkDay,
  stepOpen,
  stepsDone,
  takenToday,
} from '../days-work-quest.js?v=81795a51';

export const DAYS_WORK_FEATURE_ID = 'days-work';

/** How long a street stays quiet before the rock speaks up, and how long "Maybe later" waits. */
export const FIRST_MS = 20_000;
export const AGAIN_MS = 10 * 60_000;
/** How long an asked card may wait behind another before it counts as closed. */
export const HELD_MS = 60_000;

const ICON_CLASSES = Object.values(GIANT_ICON_DATA).map((d) => d.iconClass);

let offerAt = 0;
let offerOpen = false;
// The card may wait behind another (game.js holdScriptedDialog, an award): offerSeen once it is up, offerSince when asked.
let offerSeen = false;
let offerSince = 0;
let lastCheck = 0;
let lastData = null;
let qa = '';

/** An open street of the world: not a home, a scene, a tutorial scene or Gentle Island. */
function onStreet(engine) {
  const tsid = String(engine?.streetTsid || '');
  if (!/^[GL][A-Z0-9]{5,20}$/.test(tsid)) return false;
  if (isNewxpSceneTsid(tsid) || GENTLE_ISLAND_TSIDS.includes(tsid.replace(/^L/, 'G'))) return false;
  try {
    if (engine.inScene?.()) return false;
    if (engine.homeContext?.()?.inHome) return false;
  } catch { return false; }
  return true;
}

function hasHome(engine) {
  try { return engine.homeContext?.()?.owned === true; } catch { return false; }
}

/** An Icon of your own to reflect on: in the pack, or set down in your home (giant-icons-feature ownIconAtHome). */
function hasIcon(engine) {
  return ICON_CLASSES.some((c) => Number(engine.inv?.[c]) > 0) || engine.query?.('ownIconAtHome', engine) === true;
}

const def = () => getQuestCatalog()[DAYS_WORK_QUEST] || null;

function mayOffer(engine) {
  // The cheap checks first: this runs four times a second.
  if (!daysWorkToOffer(engine.questState, { onStreet: true, level: engine.pc?.level, hasHome: true, online: true })) return false;
  return Boolean(def()?.requirements?.length) && daysWorkToOffer(engine.questState, {
    onStreet: onStreet(engine),
    level: engine.pc?.level,
    hasHome: hasHome(engine),
    hasIcon: hasIcon(engine),
    online: engine.mode === 'multiplayer',
  });
}

/** Nothing else on screen: no other offer or dialogue, no tutorial hold. */
function quiet(engine, forced) {
  if (!forced && engine.param?.('questoffer') === 'off') return false;
  return !(engine.questOffersHeld?.() || engine.questDialogueOpen?.());
}

function accept(engine) {
  const res = acceptOffer(engine.questState, DAYS_WORK_QUEST, { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc });
  if (!res.ok) return false;
  engine.pushActivity?.(`New quest: ${def()?.title}`);
  rollWorkDay(engine.questState, getGameDayKey(), { quoins: engine.quoinState, taken: true });
  engine.updateHud?.();
  engine.save?.();
  return true;
}

function offer(engine, forced = false) {
  if (offerOpen || typeof engine.offerQuestDialogue !== 'function') return false;
  if (!mayOffer(engine) || !quiet(engine, forced)) return false;
  offerOpen = true;
  offerSeen = false;
  offerSince = performance.now();
  let answered = false;
  const done = (accepted) => {
    if (answered) return;
    answered = true;
    offerOpen = false;
    if (accepted) accept(engine);
    else offerAt = performance.now() + AGAIN_MS;
    publish(engine);
  };
  const quest = def();
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: quest.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(quest.offer),
    acceptLabel: quest.acceptLabel,
    declineLabel: 'Maybe later',
    onAccept: () => done(true),
    onDecline: () => done(false),
  });
  publish(engine);
  return true;
}

function offerStep(engine) {
  // An offer closed without an answer (its X, Escape) asks again later. A card still waiting to show is not closed.
  if (offerOpen) {
    if (engine.questDialogueOpen?.()) offerSeen = true;
    else if (offerSeen || performance.now() - offerSince > HELD_MS) {
      offerOpen = false;
      offerAt = performance.now() + AGAIN_MS;
    }
  }
  if (offerOpen) return;
  if (!mayOffer(engine)) {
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

/** The new game day clears the four, and says so when there was something to clear. */
function rollDay(engine) {
  if (!rollWorkDay(engine.questState, getGameDayKey(), { quoins: engine.quoinState })) return;
  engine.pushActivity?.(`A new game day. ${def()?.title} starts over.`);
  engine.updateHud?.();
  engine.save?.();
}

/** One of the four, done today: counted once, and said so before the last one turns the quest in. */
function count(engine, key) {
  if (!engine?.questState) return;
  rollDay(engine);
  const day = getGameDayKey();
  if (!stepOpen(engine.questState, key, day)) return;
  const n = stepsDone(engine.questState, day).length + 1;
  engine.pushActivity?.(`${def()?.title}: ${n} of ${DAYS_WORK_STEPS.length} done today.`);
  engine.achievement?.(DAYS_WORK_EVENTS[key], 1);
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
}

function publish(engine) {
  const qs = engine?.questState;
  let text = '';
  if (offerOpen) text = 'offer-open';
  else if (daysWorkDone(qs)) text = 'done';
  else if (daysWorkActive(qs)) text = `active:${stepsDone(qs, getGameDayKey()).join('+')}`;
  if (text === lastData) return;
  lastData = text;
  engine?.setData?.('daysWork', text);
}

export const daysWorkFeature = {
  id: DAYS_WORK_FEATURE_ID,

  init(engine) {
    const want = String(engine.param?.('dayswork') || '').toLowerCase();
    const demo = String(engine.param?.('questdemo') || '').toLowerCase() === DAYS_WORK_QUEST;
    qa = qaHandlesAllowed() ? (want === 'accept' ? 'accept' : want === 'offer' || demo ? 'offer' : '') : '';
  },

  onTick(dtMs, now, engine) {
    const t = performance.now();
    if (t - lastCheck < 250) return;
    lastCheck = t;
    // Before the game has started the save's quests and quoins may not both be in yet.
    if (!engine?.started || !engine.questState) return;
    offerStep(engine);
    if (daysWorkActive(engine.questState)) {
      rollDay(engine);
      if (quoinLimitReached(engine.questState, engine.quoinState, getGameDayKey())) count(engine, 'quoins');
    }
    publish(engine);
  },

  /**
   * One of the four just happened (see the header): 'rock', 'redeal' or 'icon'. It waits for what did it to finish
   * (a microtask): the last one turns the quest in, and its reward comes after that thing's own.
   */
  daysWorkDid(key, engine) {
    if (!daysWorkActive(engine?.questState)) return null;
    queueMicrotask(() => {
      try {
        count(engine, String(key));
      } catch (err) {
        console.warn('[days-work]', err?.message || err);
      }
    });
    return null;
  },

  /** game.js drawQuestLogCard: lines under a quest's steps (null: for any other quest). */
  questLogLines(questId, engine) {
    const qs = engine?.questState;
    if (questId !== DAYS_WORK_QUEST || !daysWorkActive(qs)) return null;
    const day = getGameDayKey();
    return daysWorkLog({ done: stepsDone(qs, day), quoins: engine.quoinState, had: hadQuoins(qs, day), taken: takenToday(qs, day), msLeft: msUntilNewDay() });
  },
};

/** Tests: forget the offer's timers and the QA mode. */
export function resetDaysWork() {
  offerAt = 0;
  offerOpen = false;
  offerSeen = false;
  offerSince = 0;
  lastCheck = 0;
  lastData = null;
  qa = '';
}
