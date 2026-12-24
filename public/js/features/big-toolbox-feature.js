/**
 * The Big Toolbox as a feature module (see js/feature-host.js): the Magic Rock's offer of Every Tool in the Box,
 * the day's count of tools used, the quest log's list of them, and the vendors' Big Toolbox once the quest is
 * done. Ours (I699, Austin 2026-12-24). The item, the quest and the rules are js/big-toolbox.js.
 *
 * - The offer: on an open street (not a home, a scene or Gentle Island), level 5, with a toolbox in the pack,
 *   after the street has been quiet a while (no other offer or dialogue up). "Maybe later" (or the card's X)
 *   asks again in AGAIN_MS. Not before its date (js/quest-schedule.js).
 * - The count: tools.js useToolCondition tells this feature when one of the player's own tools wears (listenForTools), and
 *   onEvent reads the event a tool that does not wear sends. The save keeps the list with its game day
 *   (js/big-toolbox.js noteTool), on the server's clock online. The quest's number goes up through
 *   engine.achievement, which turns the quest in at the last one (quest-offers-feature).
 * - The vendors: vendorProfile adds it to the Tool and Hardware Vendors' stock for a player who finished the
 *   quest. The site checks the same (economy.json `q`), so a page that shows it early gains nothing.
 *
 * QA:
 *   &questdemo=every_tool_in_the_box      the offer 1.5 s after a street is drawn (past questoffer=off)
 *   &bigtoolbox=accept                    take the quest as soon as you stand on a street
 *   add &questdate=2027-02-02 while the schedule holds it back.
 * Canvas data: bigToolbox ("offer-open", "active:<tools>/20", "done", or "").
 */
import { acceptOffer } from '../quest-offers.js?v=e2ee9eef';
import { parseQuestConversation } from '../quests.js?v=ea324825';
import { qaHandlesAllowed } from '../qa-gate.js?v=f4e2cd82';
import { GENTLE_ISLAND_TSIDS, isNewxpSceneTsid } from '../newxp.js?v=9a7156c8';
import { ensureItem } from '../inventory.js?v=f2b875a0';
import { itemName } from '../item-names.js?v=02574403';
import { gameNow, msUntilNewDay } from '../game-day.js?v=6b6d7d80';
import { listenForTools } from '../tools.js?v=485be1b4';
import {
  BIG_TOOLBOX,
  BIG_TOOLBOX_ITEM,
  EVERY_TOOL_DEF,
  EVERY_TOOL_EVENT,
  EVERY_TOOL_NEED,
  EVERY_TOOL_QUEST,
  countsAsTool,
  everyToolActive,
  everyToolDone,
  everyToolLog,
  everyToolToOffer,
  noteTool,
  rollToolDay,
  toolDay,
  toolFromEvent,
  toolsCounted,
  withBigToolbox,
} from '../big-toolbox.js?v=9019fe88';

export const BIG_TOOLBOX_FEATURE_ID = 'big-toolbox';

/** How long a street stays quiet before the rock speaks up, and how long "Maybe later" waits. */
export const FIRST_MS = 20_000;
export const AGAIN_MS = 10 * 60_000;
/** How long an asked card may wait behind another before it counts as closed. */
export const HELD_MS = 60_000;

let host = null;
let offerAt = 0;
let offerOpen = false;
let offerSeen = false;
let offerSince = 0;
let lastCheck = 0;
let lastData = null;
let qa = '';
// The Tool or Hardware Vendor's stock on this street, ours to add to when the quest ends beside its counter.
let shop = null;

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

const mayOffer = (engine) => everyToolToOffer(engine.questState, { onStreet: onStreet(engine), level: engine.pc?.level, inv: engine.inv });

/** Nothing else on screen: no other offer or dialogue, no tutorial hold. */
function quiet(engine, forced) {
  if (!forced && engine.param?.('questoffer') === 'off') return false;
  return !(engine.questOffersHeld?.() || engine.questDialogueOpen?.());
}

function accept(engine) {
  const res = acceptOffer(engine.questState, EVERY_TOOL_QUEST, { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc });
  if (!res.ok) return false;
  engine.pushActivity?.(`New quest: ${res.def?.title || EVERY_TOOL_DEF.title}`);
  rollToolDay(engine.questState, toolDay(gameNow()));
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
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: EVERY_TOOL_DEF.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(EVERY_TOOL_DEF.offer),
    acceptLabel: EVERY_TOOL_DEF.acceptLabel,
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

/**
 * One tool used, whatever told us. It waits for the verb or craft that used it to finish (a microtask): the last
 * one turns the quest in, and its reward must not land in a pack a craft is still working on.
 */
function used(cls, engine) {
  if (!engine?.questState || !everyToolActive(engine.questState)) return;
  const day = toolDay(gameNow());
  queueMicrotask(() => {
    try {
      count(cls, day, engine);
    } catch (err) {
      console.warn('[big-toolbox]', err?.message || err);
    }
  });
}

/** Counted once a game day, and said so. */
function count(cls, day, engine) {
  if (!noteTool(engine.questState, cls, day)) return;
  const n = toolsCounted(engine.questState, day).length;
  // Before the event: at the last tool it turns the quest in, and that line should come after this one.
  if (n <= EVERY_TOOL_NEED) engine.pushActivity?.(`${itemName(cls, 1)}: ${n} of ${EVERY_TOOL_NEED} tools today.`);
  engine.achievement?.(EVERY_TOOL_EVENT, 1);
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
}

function publish(engine) {
  const qs = engine?.questState;
  let text = '';
  if (offerOpen) text = 'offer-open';
  else if (everyToolDone(qs)) text = 'done';
  else if (everyToolActive(qs)) text = `active:${toolsCounted(qs, toolDay(gameNow())).length}/${EVERY_TOOL_NEED}`;
  if (text === lastData) return;
  lastData = text;
  engine?.setData?.('bigToolbox', text);
}

export const bigToolboxFeature = {
  id: BIG_TOOLBOX_FEATURE_ID,

  init(engine) {
    host = engine;
    ensureItem(BIG_TOOLBOX, { ...BIG_TOOLBOX_ITEM, tags: [...BIG_TOOLBOX_ITEM.tags] });
    // Only the player's own tools, held: making.js tries a batch out on a copy of them.
    listenForTools((state, cls) => {
      if (host && state === host.toolState && Number(host.inv?.[cls]) > 0) used(cls, host);
    });
    const want = String(engine.param?.('bigtoolbox') || '').toLowerCase();
    const demo = String(engine.param?.('questdemo') || '').toLowerCase() === EVERY_TOOL_QUEST;
    qa = qaHandlesAllowed() ? (want === 'accept' ? 'accept' : want === 'offer' || demo ? 'offer' : '') : '';
  },

  onTick(dtMs, now, engine) {
    const t = performance.now();
    if (t - lastCheck < 250) return;
    lastCheck = t;
    if (!engine?.questState) return;
    offerStep(engine);
    if (rollToolDay(engine.questState, toolDay(gameNow()))) {
      engine.pushActivity?.(`A new game day. Your count for ${EVERY_TOOL_DEF.title} starts over.`);
      engine.updateHud?.();
      engine.save?.();
    }
    if (shop && everyToolDone(engine.questState)) {
      const withIt = withBigToolbox(shop);
      if (withIt) shop.offers.splice(0, shop.offers.length, ...withIt.offers);
      shop = null;
    }
    publish(engine);
  },

  onEvent(counter, amount, engine) {
    const cls = toolFromEvent(counter);
    if (cls && countsAsTool(cls)) used(cls, engine);
  },

  /** game.js drawQuestLogCard: lines under a quest's steps, [] for none (null: not ours to say). */
  questLogLines(questId, engine) {
    if (questId !== EVERY_TOOL_QUEST || !everyToolActive(engine?.questState)) return null;
    const now = gameNow();
    return everyToolLog(toolsCounted(engine.questState, toolDay(now)), (c) => itemName(c, 1), msUntilNewDay(now));
  },

  /** The Tool and Hardware Vendors, for a player who finished the quest (the site checks the same). */
  vendorProfile(profile, engine) {
    shop = null;
    const withIt = withBigToolbox(profile);
    if (!withIt || everyToolDone(engine?.questState)) return withIt;
    shop = { ...profile, offers: [...profile.offers] };
    return shop;
  },

  /** The Tool Vendor who stands on a street opens his store himself (vendor-npcs-feature.js openShop): the same stock. */
  bigToolboxStock(profile, engine) {
    return everyToolDone(engine?.questState) ? withBigToolbox(profile) : null;
  },
};

/** Tests: forget the offer's timers and the QA mode. */
export function resetBigToolbox() {
  offerAt = 0;
  offerOpen = false;
  offerSeen = false;
  offerSince = 0;
  lastCheck = 0;
  lastData = null;
  qa = '';
  shop = null;
}
