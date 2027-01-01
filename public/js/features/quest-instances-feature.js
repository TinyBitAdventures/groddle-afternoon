/**
 * Quest instances: the shared runtime for the rebuilt quest rooms
 * (architecture step 3). Rules live in js/quest-instance.js; each room is one
 * module under js/quest-rooms/ (loaded on demand), listed with its quests in
 * js/quest-rooms/catalog.js.
 *
 * Flow (players/inc_quests.js questInstanceLocation, quests/*.js onStarted):
 *  - The Magic Rock offers the quest through the ordinary offer engine. Once
 *    it is accepted this feature starts it: saves the return point, freezes
 *    travel, enters the room (a feature scene via engine.enterScene, or an
 *    imported street held with engine.instanceHold) and shows the room HUD.
 *  - The room drives the quest's requirement flags (ctx.progress). Leaving a
 *    solved room sets the `leave` flag and returns home, where a complete
 *    quest turns in with its source completion text and rewards.
 *  - Leaving early, running out of time or reloading inside fails the run:
 *    progress resets. G311: a startable quest (onStarted, catalog needsStart)
 *    stays in the log marked failed, and its card's "Try again" starts it over
 *    (inc_quests.js failQuest 420-471 keeps it; the client's quest_failed,
 *    QuestManager.as questFailedHandler 272-292, sets failed; QuestElementUI.as
 *    setTryButton 224-231 labels the button; quest_begin -> restartQuest
 *    291-309 -> quest.js onRestart 79-100 -> onStarted enters the instance
 *    again). The source asks nothing. quest-offers-feature draws the button
 *    (questLogActions); this module re-enters the room once the failed mark
 *    clears. G313: one that is not startable (no onStarted) leaves the log
 *    (failQuest 457-469: a repeatable one goes to fail_repeat, the rest to
 *    quests_remove 544-575, which also drops its pending offers), so its giver
 *    offers it again: the Juju Bandit (help_juju_bandits), Gwendolyn in Room 23
 *    (the tower chain, location.js 443-456). Three have no source fail that
 *    leaves a way back, so they keep the remake's giver prompt
 *    (RETRY_PROMPT_QUESTS, maybeOfferRetry); see register G313.
 *  - Austin 2026-11-12: /stuck and teleporting leave a room too, as its Leave does
 *    (questRoomHere, questRoomLeave): /stuck back where you came in, as the source's
 *    "Are you stuck?" did; a teleport onto its target (inc_teleportation.js 362-366,
 *    quest_scripting.js 11-20 onExitLocation). See tests/quest-room-exits.test.js.
 *  - G886: a quest room you stand in with no run open (a ?streetdemo= link, then a reload) is
 *    never a dead end: the room's EXIT box and /stuck (the Menu's I'm stuck) take you out to your
 *    last ordinary street (strayRoom, tickStray). G888: you are no longer moved out on arrival or
 *    reload; the street shows the generic EXIT sign instead (features/dead-ends-feature.js, with
 *    deadEndRun here saying when a run owns the street). See tests/quest-room-strays.test.js.
 *  - G887: that way out is only ever a street whose roads lead to Ur (urReach, from
 *    signpost-graph.json): never a quest room, practice street or puzzle street with no road out
 *    (Orangian, whose one door leads to itself, once was, and the way out led back onto it). A save
 *    holding one is repaired on load (deadEndStreet, ordinaryStreet). See tests/puzzle-dead-ends.test.js.
 *
 *  - G904: a party teleporter (the invite, the Map card, a Party Pack) may be taken from a room, as
 *    Glitch made it wherever you stood (players/inc_party.js 479-520). Leaving for the party space
 *    keeps the run (groups/instance.js player_exited_location 343-363 kept an instance you left for
 *    another instance): partyTrip 'depart' holds it (its clock and stuck wait stop, the scene is
 *    parked whole with engine.parkScene) and the party's way back ('resume') puts you on the spot
 *    you left with the room as it was (inc_instances.js instances_left 135-180). The held run is
 *    saved (save.away), so a reload at the party keeps it: the room comes back at its stage with
 *    the run's flags, its plain state and the quest's progress, and a room's one-time start (Top
 *    of the Tree's energy) does not run again. See tests/party-trip-holds.test.js.
 *
 * Room module contract (all optional except id/title/build or street):
 *   { id, title, kicker, icon, theme, durationMs | durationFor(questId),
 *     exitPromptMs | exitPromptFor(questId) (the source exit_delay: the
 *       "Are you stuck?" prompt, see maybeAskStuck; a room using it has
 *       durationMs 0), stuckPromptReady(ctx) -> false to hold the prompt back,
 *     musicFile (the location's music_file key, looped in place of the hub music),
 *     firstStage, stageLabel(stage), loadingLabel(stage) (the loading card's line, else stageLabel),
 *     build(ctx, stage) -> { width, height, background, platforms, walls,
 *                            barriers, spawn: {x,y}, label, hubName }
 *       (hubName is kept for reference only: G363, a room shows no hub line)
 *     street(ctx, stage) -> { tsid, x, y }      (an imported street instead)
 *     enter(ctx, stage), tick(ctx, dtMs, now), clear(ctx),
 *     verbs(ctx, target) -> verbs, runVerb(ctx, target, verbId) -> true,
 *     objective(ctx) -> { text, stats: [[label, value]], hold? } (hold: the pill's caption keeps it while it is the step, #1221),
 *     physics(ctx), onLeave(ctx, outcome) -> { keepQuest }, onExpire(ctx),
 *     clientJump: true (laid out at Glitch's own scale: its real jump, 142 px, in place of the older rooms' 105),
 *     pcScale: n | (stage, ctx) -> n (the location's pc_scale, a smaller avatar as a street's own setting
 *       gives one: drawn through ctx.scalePlayer, and its hit box, head and ladder reach answer avatarBodyScale;
 *       the jump stays the room's, as the client's vy_jump never scaled with pc_scale),
 *     noAutoReturn (the GSJS instance was made with {no_auto_return: true}: once solved, the bar
 *       shows no Go back and the room's own way out is the way home; doneTravelText then says so),
 *     autoplay(ctx, mode) -> Promise<word>, autoplaySteps(ctx, mode) -> step names
 *       the autoplay logs with ctx.step(name, ok) (js/autoplay-log.js, G971),
 *     world: { onStreetEnter(wctx, street), onTick(wctx, dt, now),
 *              verbs(wctx, target), runVerb(wctx, target, verb),
 *              packVerbs(wctx, cls), runPackVerb(wctx, cls, verb),
 *              verbOverride(wctx, target), runVerbOverride(wctx, target, verb) } }
 *   `world` hooks run on ordinary streets while one of the room's quests is
 *   active (Carry That Weight's dig sites).
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questdemo=<quest_id> accepts the quest
 * (prereqs skipped) and enters its room; &questautoplay=1 (or a room mode)
 * plays it through; &questfx=0 skips the loading crossfade;
 * &questdemoflow=accept only accepts it, so the ordinary start hook enters the
 * room (the path a Magic Rock offer takes); &stuckpromptms=<ms> shortens the
 * "Are you stuck?" waits (first and again) to see the prompt. Canvas data:
 * qiQuest, qiRoom, qiStage, qiStatus, qiRemaining, qiObjective, qiOutcome,
 * qiTurnedIn, qiRetry, qiRetryGiver, qiAutoplay (hollow:<word> when declared steps are
 * missing, G971), qiAutoplaySteps (done/declared, missing, refused), qiStuckIn (seconds to the
 * prompt), qiStuck (1 while it asks), qiStray (G886: the room you stand in with no run open,
 * 'left' once moved out), plus each room's own keys.
 */

import {
  LOW_TIME_MS,
  STUCK_PROMPT_DEAD_MS,
  askWhetherStuck,
  stuckAgainMs,
  stuckRunMoved,
  answerStuckPrompt,
  changeInstanceStage,
  createQuestInstance,
  extendQuestInstance,
  finishQuestInstance,
  formatInstanceClock,
  heldRunSave,
  holdQuestInstance,
  inBottomBox,
  instanceRemainingMs,
  isQuestSceneTsid,
  normalizeInstanceSave,
  questSceneTsid,
  reloadTarget,
  resumeQuestInstance,
  roomLeaveButton,
  roomMemoryKey,
  runFromHeld,
  runFlag,
  scheduleStuckPrompt,
  setRunFlag,
  solveQuestInstance,
  stepQuestInstance,
  strayWayOut,
  streetsReachingUr,
  stuckPromptDue,
  wayBackFrom,
} from '../quest-instance.js?v=93e005e8';
import { loadStreetGraph, worldRoads } from '../street-graph.js?v=f8e1e050';
import { FAMILIAR_GATES, HELD_ITEM_ROOMS, QUEST_ROOMS, REMINISCE_ITEMS, ROOM_ITEMS, isBuiltRoom, questGiver, roomForStreet, roomHub, roomModulePath } from '../quest-rooms/catalog.js?v=c1d5dc9c';
import * as kit from '../quest-rooms/kit.js?v=0d14570e';
import { locationEventsApi } from './location-events-feature.js?v=83799802';
import {
  acceptOffer,
  ensureQuestOfferState,
  npcQuestOffers,
  questAwardPayload,
  offerCanWait,
  putOffOffer,
  questMoveNote,
  releaseFailedQuest,
  turnInQuest,
} from '../quest-offers.js?v=1c9909e7';
import { holdChainOffer } from '../chain-offers.js?v=2672a0ba';
import { parseQuestConversation } from '../quests.js?v=05b2ab19';
import { getQuestCatalog } from '../content-catalogs.js?v=e2cbf61d';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { runStreetTransition } from '../screen-fx.js?v=a6840320';
import { pokeScreenQueue } from '../screen-queue.js?v=14576d36';
import { tripSound } from '../street-trip.js?v=4ec34cee';
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../homes.js?v=c1c5a3b9';
import { armPromptTimeout, promptTimeoutMs } from '../prompt-timeout.js?v=18846563';
import { applyFamiliarLook, familiarLook } from '../familiar.js?v=3e8b85a8';
import { placeDialogueBySpeaker } from '../speaker-card.js?v=1b69fa6e';
import { dressChoices, dressDialogCard } from '../ui/dialog-card.js?v=88d134b3';
import { ENTER_CHOICE, ENTER_PRIMARY, armEnterCard, resetEnterHighlight, setEnterCancel, typingIn } from '../ui/enter-primary.js?v=498e0525';
import { collectQuoin, QUOIN_SHEET, QUOIN_TYPES } from '../quoins.js?v=73c94511';
import { EVERY_QUOIN_ROOMS } from '../quoin-focus.js?v=bbaa46fd';
import { sourceFromUrl } from '../textures.js?v=11bd5173';
import { FIRST_SKILLS } from '../newxp.js?v=b19ee811';
import { COLOUR_LEVEL_STREETS, NO_EXIT_PUZZLE_STREETS } from '../puzzle-triggers.js?v=7a6034de';
import { REMAKE_ROOM_PHYSICS } from '../avatar-step.js?v=69c3b8bb';
import { playRoomAutoplay } from '../autoplay-log.js?v=55bb4823';

let quoinFrames = null;
function quoinTexture(PIXI, type) {
  if (!quoinFrames) {
    const base = sourceFromUrl(QUOIN_SHEET.url);
    quoinFrames = {};
    for (const def of Object.values(QUOIN_TYPES)) {
      quoinFrames[def.id] = new PIXI.Texture(
        { source: base, frame: new PIXI.Rectangle(0, def.row * QUOIN_SHEET.frameHeight, QUOIN_SHEET.frameWidth, QUOIN_SHEET.frameHeight) },
      );
    }
  }
  return quoinFrames[type] || quoinFrames.xp;
}

export const QUEST_INSTANCES_FEATURE_ID = 'quest-instances';
const RETRY_CHECK_MS = 30_000;
const RETRY_SNOOZE_MS = 5 * 60_000;
const START_DELAY_MS = 1_400;
const HOUR_MS = 60 * 60 * 1000;

let save = normalizeInstanceSave();
let run = null; // js/quest-instance.js run
let room = null; // loaded room module for `run`
let ctx = null; // room context for `run`
let entering = false;
let turningIn = 0; // >0 while turnIn() awaits engine.award() so in-room reward screens never deadlock holdsScreens()
let hud = null;
let dialog = null;
const loaded = new Map(); // roomId -> room module (or null on failure)
const loading = new Map();
let engineRef = null;
let nextRetryAt = 0;
let pendingStart = null; // { questId, at }
let demo = { quest: '', mode: '', stage: 'idle' };
let lastData = 0;
let worldCtx = null;
let rubeTraded = false;
let strayLeaving = false;
// #1607: true while leaveInstance carries the player out, so the stray check doesn't load the street a second time.
let leavingRun = false;
let strayData = null;
// G904: away at a party with the run held ({ x, y, scale, parked }), and a held run to resume once
// the game starts (a reload after the party ended meanwhile).
let away = null;
let resumeOnBoot = false;
/** G887: streets whose roads lead to Hechey Track (js/quest-instance.js streetsReachingUr), once loaded. */
let urReach = null;
let urLoading = null;

/* ------------------------------------------------------------------ */
/* Room loading                                                         */
/* ------------------------------------------------------------------ */

/**
 * Each built room's module, written out so its URL carries a content key (tools/module-keys/build.mjs
 * keys every literal import; a computed one cannot be). tests/module-keys.test.js checks this covers
 * BUILT_ROOMS: a new room gets a line here.
 */
const ROOM_MODULES = {
  rainbow_run: () => import('../quest-rooms/rainbow-run.js?v=2123275f'),
  top_of_tree: () => import('../quest-rooms/top-of-tree.js?v=6392c69d'),
  color_unblocking: () => import('../quest-rooms/color-unblocking.js?v=f1feb0a2'),
  vision_quest: () => import('../quest-rooms/vision-quest.js?v=b9d3955b'),
  kids_room: () => import('../quest-rooms/kids-room.js?v=0cd82e2f'),
  rube_yard: () => import('../quest-rooms/rube-yard.js?v=11ae562c'),
  le_miserable: () => import('../quest-rooms/le-miserable.js?v=05529a0d'),
  juju_camp: () => import('../quest-rooms/juju-camp.js?v=9d4da7f7'),
  picto_pattern: () => import('../quest-rooms/picto-pattern.js?v=849c4fd0'),
  radiant_glare: () => import('../quest-rooms/radiant-glare.js?v=fd07336d'),
  an_autumn_day: () => import('../quest-rooms/an-autumn-day.js?v=822076e5'),
  being_watched: () => import('../quest-rooms/being-watched.js?v=2e050bf8'),
  back_alley: () => import('../quest-rooms/back-alley.js?v=9a8132f3'),
  clubhouse: () => import('../quest-rooms/clubhouse.js?v=12e66b0f'),
  light_perspective: () => import('../quest-rooms/light-perspective.js?v=36904e38'),
  tile_puzzle: () => import('../quest-rooms/tile-puzzle.js?v=439ce621'),
  operation_grow: () => import('../quest-rooms/operation-grow.js?v=f0910797'),
  gwendolyn: () => import('../quest-rooms/gwendolyn.js?v=2dfaf4e2'),
  mental_block: () => import('../quest-rooms/mental-block.js?v=4ffc0b45'),
  penalty: () => import('../quest-rooms/penalty.js?v=3d1acfda'),
  esquibeth: () => import('../quest-rooms/esquibeth.js?v=fe9704a8'),
  ez_cookin: () => import('../quest-rooms/ez-cookin.js?v=a673a8bc'),
  soil_appreciation: () => import('../quest-rooms/soil-appreciation.js?v=5c5d3443'),
  firefly_whistle: () => import('../quest-rooms/firefly-whistle.js?v=ca94528c'),
};

function loadRoom(roomId) {
  if (loaded.has(roomId)) return Promise.resolve(loaded.get(roomId));
  if (!loading.has(roomId)) {
    const load = ROOM_MODULES[roomId];
    loading.set(
      roomId,
      (load ? load() : Promise.reject(new Error(`no module for ${roomModulePath(roomId)}`)))
        .then((mod) => {
          const def = mod.room || mod.default || null;
          loaded.set(roomId, def);
          return def;
        })
        .catch((err) => {
          console.warn('quest room', roomId, err);
          loaded.set(roomId, null);
          return null;
        })
    );
  }
  return loading.get(roomId);
}

const questDef = (id) => getQuestCatalog()?.[id] || null;

/** Who offered a room's quest (the Butler, Gwendolyn, the Play Cube … or the Magic Rock). */
function giverFor(engine, id) {
  const gate = FAMILIAR_GATES[id];
  const familiar = Boolean(gate) && engine?.questCustomPrereq?.(id, { condition: 'custom_code', value: gate }) === true;
  const def = questDef(id);
  // #1097: a hidden part no NPC offers (An Autumn Day) goes back to the giver of the quest it opens.
  if (def?.hideQuestlog && !(def.offerTriggers || []).some((t) => t.npc)) {
    const next = Object.values(getQuestCatalog() || {}).find((q) => (q?.prereqQuests || []).includes(id) && (q.offerTriggers || []).some((t) => t.npc));
    if (next) return questGiver(next);
  }
  return questGiver(def, { familiar });
}
const roomQuests = () => Object.keys(QUEST_ROOMS).filter((id) => isBuiltRoom(QUEST_ROOMS[id]) || demo.quest === id);

/* ------------------------------------------------------------------ */
/* Quest progress                                                       */
/* ------------------------------------------------------------------ */

function questCtx(engine) {
  return {
    level: engine.pc.level,
    xp: engine.pc.xp,
    skills: engine.learnedSkills,
    achievements: engine.unlockedAchievements,
    inv: engine.inv,
    pc: engine.pc,
    hub: engine.street?.hubId || '',
    now: Date.now(),
    addItem,
    removeItem,
    countItem,
    customPrereq: (id, p) => customPrereq(id, p, engine),
  };
}

function activeQuest(engine, questId) {
  return engine.questState?.active?.[questId] || null;
}

/** Set (flag) or add to (counter) one requirement of an active quest. */
function progress(engine, questId, name, amount = 1) {
  const quest = activeQuest(engine, questId);
  const def = questDef(questId);
  if (!quest || !def) return false;
  const req = (def.requirements || []).find((r) => r.name === name);
  if (!req) return false;
  quest.progress ||= {};
  const before = Number(quest.progress[name]) || 0;
  const next = req.type === 'flag' ? 1 : Math.min(Number(req.num) || 1, before + Math.max(1, Number(amount) || 1));
  quest.progress[name] = next;
  if (next !== before) {
    engine.updateHud();
    if (run?.questId === questId) stuckRunMoved(run);
  }
  return next !== before;
}

function requirementsMet(engine, questId) {
  const quest = activeQuest(engine, questId);
  const def = questDef(questId);
  if (!quest || !def) return false;
  return (def.requirements || []).every((req) => {
    if (req.type === 'item') return countItem(engine.inv, req.classId) >= (Number(req.num) || 1);
    const v = Number(quest.progress?.[req.name]) || 0;
    return req.type === 'flag' ? v > 0 : v >= (Number(req.num) || 1);
  });
}

function resetProgress(engine, questId) {
  const quest = activeQuest(engine, questId);
  if (!quest) return;
  for (const key of Object.keys(quest.progress || {})) quest.progress[key] = 0;
  engine.updateHud();
}

/** Turn in a complete quest: completion text + rewards. Resolves after the award closes. */
async function turnIn(engine, questId, opts = {}) {
  if (!activeQuest(engine, questId)) return false;
  if (!opts.force && !requirementsMet(engine, questId)) return false;
  const done = turnInQuest(engine.questState, questId, engine.pc, { ...questCtx(engine), force: opts.force === true });
  if (!done.ok) return false;
  // quests_familiar_turnin (inc_quests.js 729-748): a familiar turn-in inside the room drops its
  // "Are you stuck?" prompt (instances_cancel_exit_prompt on the current instance).
  if (run?.questId === questId && done.def?.familiarTurnin) cancelStuckPrompt();
  const mem = (save.memory[questId] ||= {});
  mem.doneAt = Date.now();
  mem.completions = (Number(mem.completions) || 0) + 1;
  delete mem.started;
  delete save.retry[questId];
  engine.setData('qiTurnedIn', questId);
  engine.playSound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  engine.pushActivity(`Quest complete: ${done.def.title}`);
  engine.refreshPack();
  engine.updateHud();
  engine.save();
  const payload = { ...questAwardPayload(done.def, done.rewards || {}), ...(opts.payload || {}) };
  turningIn += 1;
  pokeScreenQueue();
  try {
    await engine.award(payload);
  } finally {
    turningIn = Math.max(0, turningIn - 1);
  }
  return true;
}

/**
 * G311: a quest the log can start again (quest-offers-feature questLogActions:
 * catalog needsStart, handed out by the offer engine). Its failure is the log's
 * failed mark (Try again), not a retry prompt.
 */
function logRestartable(engine, questId) {
  if (!activeQuest(engine, questId)) return false;
  const def = getQuestCatalog()[questId];
  // #1670: quests in RETRY_PROMPT_QUESTS (e.g. le_miserable_part_2) also wait quietly in the
  // Quest Log for Try again instead of nagging with a focus-stealing modal every 5 minutes.
  if (!def?.needsStart && !RETRY_PROMPT_QUESTS.has(questId)) return false;
  return Boolean(ensureQuestOfferState(engine.questState).managed?.[questId]);
}

/**
 * G313: failed room quests that are not startable but keep the remake's giver
 * prompt, because the source leaves no way back to their giver:
 *  - le_miserable_part_2: removed on fail (le_miserable_part_2.js 64-74,
 *    quests_fail_and_remove), but MaintenanceBot M-64 offers it only inside
 *    the le_miserable instance (npc_maintenance_bot.js 386-393), which part 1,
 *    already turned in to him, never opens again.
 *  - smuggle_the_smuggler_part2 / _part3: the source never fails them (no
 *    failQuest in their files, npc_rare_item_vendor.js or location.js); the
 *    remake's penalty room fails them on an early exit, and their giver, the
 *    imprisoned Smuggler, is only in the cell that part 1 opened.
 */
const RETRY_PROMPT_QUESTS = new Set(['le_miserable_part_2', 'smuggle_the_smuggler_part2', 'smuggle_the_smuggler_part3']);

/** #1097: a failed quest its giver offers again: a repeat or a hidden part (not one kept for the giver's prompt). */
function releasesToGiver(questId) {
  const def = getQuestCatalog()[questId];
  return Boolean(def && (def.isRepeatable || def.hideQuestlog) && !RETRY_PROMPT_QUESTS.has(questId));
}

/** G313: a failed quest the source takes out of the log (failQuest 457-469: no onStarted). */
function sourceRemoves(questId) {
  return !getQuestCatalog()[questId]?.needsStart && !RETRY_PROMPT_QUESTS.has(questId);
}

/** quests_remove (inc_quests.js 544-575): out of the log, its offers dropped, so the giver offers it fresh. */
function removeQuest(engine, questId) {
  const qs = engine.questState;
  delete save.retry[questId];
  if (!qs) return false;
  const offers = ensureQuestOfferState(qs);
  const had = Boolean(qs.active?.[questId]);
  if (qs.active) delete qs.active[questId];
  for (const key of ['managed', 'offered', 'declined', 'failed', 'timers', 'distinct']) delete offers[key]?.[questId];
  offers.queue = offers.queue.filter((id) => id !== questId);
  engine.updateHud?.();
  return had;
}

/** Move retries a reload or an old save left: a log-restartable quest gets the log's failed mark, a source-removed one leaves the log. */
function settleRetries(engine) {
  const ids = Object.keys(save.retry);
  if (!ids.length || !engine.questState) return;
  const offers = ensureQuestOfferState(engine.questState);
  let moved = false;
  for (const id of ids) {
    if (logRestartable(engine, id)) {
      offers.failed[id] ||= Number(save.retry[id]) || Date.now();
      delete save.retry[id];
      moved = true;
    } else if (activeQuest(engine, id) && sourceRemoves(id)) {
      // Carry That Weight: the room's own rule first (onLeave's keepQuest, for a run lost to a reload);
      // its module is asked once it has loaded (the retry stamp holds the quest meanwhile).
      const roomId = QUEST_ROOMS[id];
      if (roomId && ROOM_MODULES[roomId] && !loaded.has(roomId)) {
        loadRoom(roomId);
        continue;
      }
      if (loaded.get(roomId)?.keepsQuestOnReload?.(id, save.memory) === true) {
        keepInterrupted(id);
      } else {
        removeQuest(engine, id);
      }
      moved = true;
    }
  }
  if (moved) engine.save?.();
}

/** A run lost to a reload that its room keeps: as after leaving it kept (started, no failure, no retry). */
function keepInterrupted(questId) {
  delete save.retry[questId];
  const mem = (save.memory[questId] ||= {});
  delete mem.failedAt;
  delete mem.interrupted;
  mem.started ||= Date.now();
}

/**
 * GSJS failQuest (inc_quests.js 420-471): progress resets; a startable quest
 * waits in the log for Try again, one without onStarted leaves the log (G313),
 * and the few in RETRY_PROMPT_QUESTS get the giver's prompt later.
 * Returns 'log', 'removed', 'retry' or '' (not active).
 */
function failQuest(engine, questId) {
  resetProgress(engine, questId);
  const mem = (save.memory[questId] ||= {});
  mem.failedAt = Date.now();
  delete mem.started;
  // le_miserable_part_2.js onExitLocation 64-74: failQuest('le_miserable') too (a no-op once it is done).
  if (questId === 'le_miserable_part_2') failQuest(engine, 'le_miserable');
  if (!activeQuest(engine, questId)) return '';
  // #1097: a repeat, or a part the log hides, has no Try again row: out of the log, back to its giver
  // (inc_quests.js 456-465, the fail_repeat store), unless its giver is out of reach (the prompt below).
  if (releasesToGiver(questId)) {
    delete save.retry[questId];
    releaseFailedQuest(engine.questState, questId);
    engine.updateHud?.();
    return 'giver';
  }
  if (logRestartable(engine, questId)) {
    ensureQuestOfferState(engine.questState).failed[questId] = Date.now();
    delete save.retry[questId];
    return 'log';
  }
  if (sourceRemoves(questId)) {
    removeQuest(engine, questId);
    return 'removed';
  }
  save.retry[questId] = Date.now();
  return 'retry';
}

/** custom_code prerequisites from catalog.js OFFER_OVERRIDES. */
function customPrereq(questId, prereq, engine) {
  const value = String(prereq?.value || '');
  const now = Date.now();
  if (value.startsWith('hour_after:')) {
    const other = value.slice('hour_after:'.length);
    const mine = save.memory[questId] || {};
    const theirs = save.memory[other] || {};
    if (mine.doneAt && now - mine.doneAt < HOUR_MS) return false;
    if (mine.failedAt && now - mine.failedAt < HOUR_MS) return false;
    if (other !== questId && theirs.doneAt && now - theirs.doneAt < HOUR_MS) return false;
    return true;
  }
  // canOffer waits of several hours (hours_after:4:<quest>: Esquibeth's reminisce, a game day).
  const hours = value.match(/^hours_after:(\d+(?:\.\d+)?):(.+)$/);
  if (hours) {
    const ms = Number(hours[1]) * HOUR_MS;
    const mine = save.memory[questId] || {};
    const theirs = save.memory[hours[2]] || {};
    if (mine.doneAt && now - mine.doneAt < ms) return false;
    if (mine.failedAt && now - mine.failedAt < ms) return false;
    if (hours[2] !== questId && theirs.doneAt && now - theirs.doneAt < ms) return false;
    return true;
  }
  if (value.startsWith('upgrades:')) {
    const have = new Set(engine.pc?.imaginationUpgrades || []);
    return value.slice('upgrades:'.length).split(',').every((id) => have.has(id));
  }
  if (value === 'rube_traded') return rubeTraded;
  // A gate another feature owns (newxp's newxp_skipped: Back to Gentle Island, js/newxp-replay.js).
  return engine?.query?.('questCustomGate', value, questId, engine) === true;
}

/* ------------------------------------------------------------------ */
/* Dialogue                                                             */
/* ------------------------------------------------------------------ */

const DIALOG_STYLE = `
.qi-hud{position:absolute;z-index:var(--z-quest-hud);top:66px;left:50%;width:min(650px,calc(100% - 32px));padding:var(--sp-5) var(--sp-7) 11px;transform:translateX(-50%);
 color:var(--c-sand-35);border:2px solid color-mix(in srgb, var(--c-white) 85%, transparent);border-radius:var(--radius-3xl);background:linear-gradient(180deg,color-mix(in srgb, var(--surface-bright) 95%, transparent),color-mix(in srgb, var(--surface-lilac) 95%, transparent));
 box-shadow:0 10px 30px color-mix(in srgb, var(--c-sky-31) 28%, transparent),inset 0 0 0 1px color-mix(in srgb, var(--c-slate-76) 35%, transparent);backdrop-filter:blur(7px);pointer-events:none;font-family:inherit}
.qi-hud[hidden]{display:none}
.qi-hud.is-covered{visibility:hidden}
.qi-hud-heading{display:grid;grid-template-columns:38px 1fr auto auto;align-items:center;gap:9px}
.qi-hud-heading img{width:34px;height:34px;object-fit:contain}
.qi-hud-heading strong,.qi-hud-heading span{display:block}
.qi-hud-heading strong{font-size:var(--fs-lg);letter-spacing:.02em;color:var(--c-navy-30)}
.qi-hud-heading span{margin-top:1px;color:var(--c-slate-60);font-size:var(--fs-xs);font-weight:800;text-transform:uppercase}
.qi-hud-heading time{min-width:54px;padding:var(--sp-2) var(--sp-4);font-size:var(--fs-base);font-weight:900;text-align:center;border-radius:var(--radius-pill);color:var(--text-inverse);background:var(--c-blue-56b);box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--c-white) 24%, transparent)}
.qi-hud-heading time.is-low{background:var(--c-red-55);animation:qi-pulse 1s ease-in-out infinite}
.qi-hud-heading time[hidden],.qi-hud-heading button[hidden]{display:none}
.qi-hud-heading button{padding:5px 11px;font:inherit;font-size:var(--fs-sm);font-weight:800;color:var(--c-navy-40);border:1px solid color-mix(in srgb, var(--c-slate-63) 45%, transparent);border-radius:var(--radius-pill);background:var(--surface-bright);cursor:pointer;pointer-events:auto}
.qi-hud>p{margin:7px 0 var(--sp-3);color:var(--text-hud);font-size:var(--fs-md);font-style:italic;text-align:center}
.qi-hud-stats{display:flex;justify-content:center;flex-wrap:wrap;gap:var(--sp-3) 22px;color:var(--c-slate-61);font-size:var(--fs-xs);font-weight:800;text-transform:uppercase}
.qi-hud-stats b{color:var(--c-blue-51);font-size:var(--fs-md)}
.qi-hud.theme-dark{color:var(--c-cream-91);border-color:color-mix(in srgb, var(--c-gold-83) 72%, transparent);background:linear-gradient(180deg,color-mix(in srgb, var(--c-sand-28) 97%, transparent),color-mix(in srgb, var(--c-grey-20) 97%, transparent))}
.qi-hud.theme-dark .qi-hud-heading strong{color:var(--text-on-dark)}.qi-hud.theme-dark .qi-hud-heading span{color:var(--c-gold-74)}
.qi-hud.theme-dark>p{color:var(--c-gold-83)}.qi-hud.theme-dark .qi-hud-stats{color:var(--c-sand-67b)}.qi-hud.theme-dark .qi-hud-stats b{color:var(--c-gold-81)}
.qi-hud.theme-dark .qi-hud-heading time{background:color-mix(in srgb, var(--c-brown-47) 76%, transparent)}
.qi-hud.theme-warm{border-color:color-mix(in srgb, var(--c-gold-93) 90%, transparent);background:linear-gradient(180deg,color-mix(in srgb, var(--c-cream-99b) 96%, transparent),color-mix(in srgb, var(--c-cream-96c) 96%, transparent))}
.qi-hud.theme-warm .qi-hud-heading time{background:var(--c-orange-62)}.qi-hud.theme-warm .qi-hud-stats b{color:var(--c-orange-55)}
.qi-hud.theme-lab{color:var(--c-slate-93);border-color:color-mix(in srgb, var(--c-blue-79) 75%, transparent);background:linear-gradient(180deg,color-mix(in srgb, var(--c-navy-30) 96%, transparent),color-mix(in srgb, var(--c-navy-23) 96%, transparent))}
.qi-hud.theme-lab .qi-hud-heading strong{color:var(--text-inverse)}.qi-hud.theme-lab .qi-hud-heading span{color:var(--c-slate-76)}
.qi-hud.theme-lab>p{color:var(--c-slate-87)}.qi-hud.theme-lab .qi-hud-stats{color:var(--c-slate-71)}.qi-hud.theme-lab .qi-hud-stats b{color:var(--c-green-83)}
@keyframes qi-pulse{50%{transform:scale(1.07)}}
@media (max-width:640px){.qi-hud{top:58px;padding:7px var(--sp-5)}.qi-hud-heading{grid-template-columns:30px 1fr auto auto;gap:var(--sp-3)}.qi-hud>p{font-size:var(--fs-sm)}}
`;

function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, String(v));
  }
  if (html) node.innerHTML = html;
  return node;
}

function buildChrome(engine) {
  if (hud || typeof document === 'undefined') return;
  if (!document.getElementById('quest-instances-style')) {
    const style = el('style', { id: 'quest-instances-style' });
    style.textContent = DIALOG_STYLE;
    document.head.appendChild(style);
  }
  const host = document.getElementById('rook-woods-hud')?.parentElement || document.getElementById('game-root') || document.body;
  const bar = el('section', { id: 'quest-instance-hud', class: 'qi-hud', hidden: true, 'aria-live': 'polite' }, `
    <div class="qi-hud-heading">
      <img data-qi-icon alt="" />
      <div><strong data-qi-title></strong><span data-qi-stage></span></div>
      <time data-qi-timer>5:00</time>
      <button type="button" data-qi-leave>Leave</button>
    </div>
    <p data-qi-objective></p>
    <div class="qi-hud-stats" data-qi-stats></div>`);
  host.appendChild(bar);
  bar.querySelector('[data-qi-leave]').addEventListener('click', () => confirmLeave(engine));
  const dlgHost = document.getElementById('quest-dialogue')?.parentNode || document.body;
  const modal = el('div', { id: 'qi-dialogue', class: 'quest-dialogue glitch-modal', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qi-dialogue-title' }, `
    <div class="quest-dialogue-shade"></div>
    <div class="quest-dialogue-card">
      <p class="fam-head"><img src="assets/ui/familiar/quests_small.webp" alt="" width="32" height="22" /><span data-qi-head></span></p>
      <button type="button" class="fam-close" data-qi-close aria-label="Close" hidden></button>
      <p class="mr-kicker" data-qi-kicker></p>
      <h2 id="qi-dialogue-title" data-qi-dtitle></h2>
      <p class="quest-dialogue-copy" data-qi-copy></p>
      <p class="quest-dialogue-note" data-qi-note hidden></p>
      <div data-qi-choices style="display:flex;flex-direction:column;gap:6px;align-items:center"></div>
    </div>`);
  dlgHost.appendChild(modal);
  hud = {
    bar,
    icon: bar.querySelector('[data-qi-icon]'),
    title: bar.querySelector('[data-qi-title]'),
    stage: bar.querySelector('[data-qi-stage]'),
    timer: bar.querySelector('[data-qi-timer]'),
    objective: bar.querySelector('[data-qi-objective]'),
    stats: bar.querySelector('[data-qi-stats]'),
    leave: bar.querySelector('[data-qi-leave]'),
  };
  dialog = {
    modal,
    head: modal.querySelector('[data-qi-head]'),
    close: modal.querySelector('[data-qi-close]'),
    kicker: modal.querySelector('[data-qi-kicker]'),
    title: modal.querySelector('[data-qi-dtitle]'),
    copy: modal.querySelector('[data-qi-copy]'),
    note: modal.querySelector('[data-qi-note]'),
    choices: modal.querySelector('[data-qi-choices]'),
    resolve: null,
  };
  // DIALOGENTER: Enter is js/ui/enter-primary.js's (the highlighted choice, the first by default, the arrows
  // and Tab move it); this used to click the first choice even when Tab had moved the focus to another.
  modal.addEventListener('keydown', (event) => {
    // #107: Escape makes the dialog's cancel choice, or no choice where the X shows
    // (ChoicesDialog.as _escKeyHandler 1472-1500: cancel_value first, else _makeNoChoice).
    if (event.key === 'Escape' && dialog.escape) {
      event.preventDefault();
      event.stopPropagation();
      dialog.escape();
    }
  });
  // #107: a click outside the card (the shade, or the open backdrop) makes the cancel choice
  // ("Never mind"), never another one. Only those two targets count: a choice's button may be
  // gone from the card by the time its click reaches here (the next page already drawn).
  modal.addEventListener('click', (event) => {
    if (dialog.cancel === undefined) return;
    if (event.target !== modal && !event.target?.classList?.contains('quest-dialogue-shade')) return;
    dialog.resolve?.(dialog.cancel);
  });
  // G225: the familiar conversation panel's X makes no choice (ChoicesDialog.as _escKeyHandler 1472-1500).
  dialog.close.addEventListener('click', () => dialog.resolve?.(null));
}

/**
 * #1040: a choice that reads as a way out (Cancel, Never mind, Not right now...) or whose value is
 * 'cancel' is the dialog's cancel even unmarked, as ChoicesDialog's cancel_value was the dismiss choice.
 */
export const DISMISS_LABEL = /^\s*(?:cancel|never ?mind|not (?:right )?now|not yet|no,? thanks?|maybe later)\s*[.!]?\s*$/i;

/** True when a choice is a way out of its dialog (marked, valued 'cancel', or labelled as one). */
export function isDismissChoice(c) {
  if (!c || typeof c !== 'object') return false;
  if (c.cancel === true || c.value === 'cancel') return true;
  return DISMISS_LABEL.test(String(c.label ?? c.txt ?? ''));
}

/**
 * #107: the choice Escape and a click outside make: `cancel`, else the choice marked `cancel: true`,
 * else (#1040) the one valued 'cancel' or labelled as a way out.
 */
export function cancelChoice(choices, cancel) {
  if (cancel !== undefined) return cancel;
  if (!Array.isArray(choices)) return undefined;
  const marked = choices.find((c) => c?.cancel === true) || choices.find((c) => c?.value === 'cancel') || choices.find((c) => isDismissChoice(c));
  return marked ? marked.value ?? '' : undefined;
}

/**
 * A conversation in the quest dialogue card. `text` may carry the source
 * `<split butt_txt="..."/>` beats; `choices` replaces the last beat's button
 * with several ([{ label, value, hint? }]; a hint is a short line under the label). Resolves with
 * the chosen value.
 * `timeout` (source seconds) closes it on its own and resolves with
 * `timeoutValue` or null (G198, js/prompt-timeout.js).
 * `size: 'bubble'` (#356): a one-line conversation as Glitch drew it, a talk bubble no wider than
 * its words beside the speaker, with no title and no shade over the world (ChoicesDialog chat_bubble).
 */
function converse(engine, { title = '', kicker = '', text = '', beats = null, choices = null, timeout = 0, timeoutValue = null, look: lookOpt = '', width = 0, note = '', cancel: cancelOpt, speaker = null, size = '', card = null } = {}) {
  // G225: Magic Rock lines take the FamiliarDialog CONVERSATION panel unless the caller names a look.
  const look = familiarLook({ look: lookOpt, kicker });
  buildChrome(engine);
  const pages = beats || parseQuestConversation(text);
  if (!pages.length) pages.push({ text, response: 'OK' });
  let index = 0;
  // #107: the cancel choice ("Never mind", "Not right now", "Stay"), if this dialog has one.
  const cancel = cancelChoice(choices, cancelOpt);
  return new Promise((resolve) => {
    let timer = null;
    const finish = (value) => {
      timer?.cancel();
      timer = null;
      dialog.modal.hidden = true;
      delete dialog.modal.dataset.size;
      dialog.resolve = null;
      dialog.cancel = undefined;
      dialog.escape = null;
      engine.setData('qiDialog', '');
      resolve(value);
    };
    dialog.resolve = finish;
    dialog.cancel = cancel;
    dialog.escape = cancel !== undefined ? () => finish(cancel) : look === 'conversation' ? () => finish(null) : null;
    const render = () => {
      const page = pages[index];
      dialog.kicker.textContent = kicker;
      dialog.title.textContent = title;
      dialog.head.textContent = title;
      dialog.close.hidden = look !== 'conversation';
      dialog.copy.innerHTML = String(page.text || '').replace(/\n/g, '<br>');
      dialog.choices.innerHTML = '';
      const last = index === pages.length - 1;
      // #83: on the last page, a line when accepting moves you (as engine.offerQuestDialogue's note).
      if (dialog.note) {
        dialog.note.textContent = last ? note || '' : '';
        dialog.note.hidden = !dialog.note.textContent;
      }
      const opts = last && choices?.length ? choices : [{ label: page.response || (last ? 'OK' : 'Continue'), value: last ? 'ok' : null }];
      // callfixes: Escape clicks the way out (js/ui/enter-primary.js ENTER_CANCEL), so it does what that click does.
      let wayOut = null;
      // #107: a long list scrolls on its own and the cancel choice stays pinned under it, always in view.
      const pinned = last && cancel !== undefined && opts.length > 2 && opts.at(-1)?.value === cancel;
      const list = pinned ? el('div', { class: 'qi-choice-list', dataset: { qiChoiceList: '' } }) : dialog.choices;
      if (pinned) dialog.choices.appendChild(list);
      dialog.modal.querySelector('.quest-dialogue-card')?.classList.toggle('qi-pinned', pinned);
      // ChoicesDialog default_choice_index: the first choice, or the one marked `current` (#2073: a stick's size now).
      const primaryAt = Math.max(0, opts.findIndex((o) => o.current));
      opts.forEach((opt, i) => {
        const b = el('button', { type: 'button', class: i === primaryAt ? 'btn-glitch-primary' : 'quest-dialogue-cancel' });
        // DIALOGENTER (js/ui/enter-primary.js): the default choice (ChoicesDialog default_choice_index, 804-815) is
        // highlighted, and Enter presses the highlighted one wherever the focus went; the arrows and Tab move it.
        b.setAttribute(i === primaryAt ? ENTER_PRIMARY : ENTER_CHOICE, '');
        b.textContent = opt.label;
        // #1040: a choice may carry a short line under its label (the Keycutter Tonic's "Opens: ..." per key).
        if (opt.hint) {
          const hint = document.createElement('span');
          hint.className = 'qi-choice-hint';
          hint.textContent = opt.hint;
          b.appendChild(hint);
          b.classList.add('has-hint');
        }
        b.addEventListener('click', () => {
          if (!last) {
            index += 1;
            render();
          } else finish(opt.value ?? 'ok');
        });
        if (last && cancel !== undefined && opt.value !== undefined && opt.value === cancel && !wayOut) wayOut = b;
        if (pinned && i === opts.length - 1) {
          b.dataset.qiCancel = '';
          dialog.choices.appendChild(b);
        } else list.appendChild(b);
      });
      // The cancel choice on its page (#107, ChoicesDialog cancel_value); a conversation with none, its X (no
      // choice). Elsewhere (a page before the choices) Escape stays dialog.escape.
      setEnterCancel(dialog.modal, wayOut || (cancel === undefined && look === 'conversation' ? dialog.close : null));
      engine.setData('qiDialog', `${title}:${index + 1}/${pages.length}`);
      const opening = dialog.modal.hidden;
      // W465: the plain card's picture and headline, and how its answers stand (js/ui/dialog-card.js).
      dressChoices(dialog.choices, opts, { pinned, cancel });
      dressDialogCard(dialog.modal, { look, title, kicker, text: page.text, card, last, pages: pages.length, bubble: size === 'bubble' });
      if (size === 'bubble' && look === 'plain') dialog.modal.dataset.size = 'bubble';
      else delete dialog.modal.dataset.size;
      if (opening) armEnterCard(dialog.modal);
      dialog.modal.hidden = false;
      resetEnterHighlight(dialog.modal);
      // G220: `look: 'vog'` is the source's voice-of-rock overlay (bubble_familiar,
      // inc_announcements.js 375-482): the rock with rays at the top, the bubble under it.
      applyFamiliarLook(dialog.modal, { look, width, grow: opening });
      engine.setData('qiDialogLook', look);
      // #313: a plain conversation sits clear of its speaker, over its head as Glitch's talk bubble did.
      const spot = placeDialogueBySpeaker(dialog.modal, look === 'plain' ? engine.speakerRectIn?.(speaker, dialog.modal) || null : null);
      engine.setData('qiDialogPlace', spot ? `${spot.how}:${spot.x},${spot.y}` : '');
      // DIALOGENTER: never out of the chat box mid-line (the ring shows the choice; Enter stays the box's).
      if (!typingIn(document.activeElement)) dialog.choices.querySelector('button')?.focus?.();
    };
    render();
    const ms = promptTimeoutMs({ timeout });
    if (ms) {
      timer = armPromptTimeout({
        ms,
        timeoutValue,
        hoverEl: dialog.modal.querySelector?.('.quest-dialogue-card') || null,
        onExpire: (choice) => {
          if (dialog.resolve !== finish) return;
          engine.setData('qiDialogTimeout', `expired:${choice ?? ''}`);
          finish(choice);
        },
      });
    }
  });
}

/** QA: press the first button of the open conversation. */
function advanceDialog() {
  if (!dialog || dialog.modal.hidden) return false;
  dialog.choices.querySelector('button')?.click();
  return true;
}

const dialogOpen = () => Boolean(dialog && !dialog.modal.hidden);

let cardEl = null;
let countEl = null;
function showCard(engine, { kicker = '', title = '', detail = '', button = 'OK', icon = '', loss = false } = {}) {
  buildChrome(engine);
  if (!cardEl) {
    const host = document.getElementById('rook-woods-hud')?.parentElement || document.body;
    cardEl = el('div', { class: 'hog-haul-screen glitch-modal qi-card', hidden: true, role: 'dialog', 'aria-modal': 'true' });
    host.appendChild(cardEl);
  }
  cardEl.innerHTML = `<div class="hog-haul-screen-shade"></div>
    <div class="${loss ? 'hog-haul-result-card is-loss' : 'hog-haul-ready-card'}">
      ${icon ? `<img src="${icon}" alt="" />` : ''}
      <p>${kicker}</p><h2>${title}</h2>${detail ? `<p class="race-ready-hint">${detail}</p>` : ''}
      <button type="button" class="btn-glitch-primary">${button}</button></div>`;
  cardEl.hidden = false;
  engine.setData('qiCard', title);
  return new Promise((resolve) => {
    const b = cardEl.querySelector('button');
    b.focus?.();
    b.addEventListener('click', () => {
      cardEl.hidden = true;
      engine.setData('qiCard', '');
      resolve(true);
    }, { once: true });
  });
}

async function showCountdown(engine, beats = ['3', '2', '1', 'GO!'], ms = 900) {
  buildChrome(engine);
  if (!countEl) {
    const host = document.getElementById('rook-woods-hud')?.parentElement || document.body;
    countEl = el('div', { class: 'hog-haul-countdown qi-countdown', hidden: true, 'aria-live': 'assertive' });
    host.appendChild(countEl);
  }
  for (const [i, beat] of beats.entries()) {
    countEl.textContent = beat;
    countEl.classList.toggle('is-go', i === beats.length - 1);
    countEl.hidden = false;
    engine.setData('qiCountdown', beat);
    engine.playSound(i === beats.length - 1 ? 'RACE_GO' : 'RACE_COUNTDOWN', { volume: 0.5 });
    await new Promise((r) => setTimeout(r, ms));
  }
  countEl.hidden = true;
  engine.setData('qiCountdown', '');
}

/* ------------------------------------------------------------------ */
/* Room context                                                         */
/* ------------------------------------------------------------------ */

function makeContext(engine) {
  const c = {
    engine,
    PIXI: engine.PIXI,
    kit,
    get run() { return run; },
    get questId() { return run?.questId || null; },
    get stage() { return run?.stage || null; },
    get def() { return questDef(run?.questId); },
    get player() { return engine.player; },
    data: {},
    targets: [],
    sprites: [],
    prompts: [],
    param: (name) => engine.param(name),
    fx: () => engine.param('questfx') !== '0',
    now: () => Date.now(),
    /** Requirement progress for the running quest (flag or counter). */
    progress: (name, amount = 1) => (run ? progress(engine, run.questId, name, amount) : false),
    /** Another quest the room hands out or finishes in place (Le Misérable II inside Le Misérable). */
    quest: (questId) => ({
      active: () => Boolean(activeQuest(engine, questId)),
      progress: (name, amount = 1) => progress(engine, questId, name, amount),
      complete: () => requirementsMet(engine, questId),
      turnIn: (opts) => turnIn(engine, questId, opts),
      fail: () => failQuest(engine, questId),
    }),
    offerQuest: (questId, opts) => offerInRoom(engine, questId, opts),
    /** The held street's own location events (rooms with streetEvents: true). */
    events: {
      fire: (name) => locationEventsApi.fire(engine, name),
      flag: (name) => locationEventsApi.flag(name),
      has: (name) => locationEventsApi.has(name),
    },
    hasProgress: (name) => Number(activeQuest(engine, run?.questId)?.progress?.[name]) > 0,
    flag: (name) => (run ? setRunFlag(run, name) : false),
    hasFlag: (name) => runFlag(run, name),
    solve: () => {
      const ok = Boolean(run && solveQuestInstance(run));
      if (ok) {
        cancelStuckPrompt();
        pokeScreenQueue();
      }
      return ok;
    },
    extend: (ms) => (run ? extendQuestInstance(run, ms) : 0),
    remaining: () => (run ? instanceRemainingMs(run) : 0),
    /** An "Are you stuck?" wait, or the QA &stuckpromptms= override (rooms with their own prompt). */
    stuckPromptMs: (ms) => stuckPromptMs(engine, ms),
    /** instances_schedule_exit_prompt: ask again `ms` from now (the QA override applies). */
    scheduleStuckPrompt: (ms) => (run ? scheduleStuckPrompt(run, stuckPromptMs(engine, ms)) : 0),
    /** instances_cancel_exit_prompt: no more "Are you stuck?" (and the open one goes). */
    cancelStuckPrompt: () => cancelStuckPrompt(),
    /** Turn in now (quests that complete inside the room). */
    turnIn: (opts) => (run ? turnIn(engine, run.questId, opts) : Promise.resolve(false)),
    complete: () => (run ? requirementsMet(engine, run.questId) : false),
    leave: (opts) => leaveInstance(engine, opts),
    gotoStage: (stage, opts) => gotoStage(engine, stage, opts),
    // #313: a room's conversation names its speaker by title (Mr. Block's lines are his), as the
    // source's conversation_start came from the thing talking (ChoicesDialog.as 833-880).
    converse: (opts = {}) => converse(engine, { ...opts, speaker: opts.speaker ?? c.targets.find((t) => opts.title && t.label === opts.title) ?? null }),
    /**
     * G304: a source prompts_add (not modal) on the bottom-right prompt stack
     * (engine.prompt), e.g. instances_show_exit_prompt's "Are you stuck?".
     * Resolves with the choice's value, or null when it goes unanswered
     * (removed, or the room is torn down: instances_cancel_exit_prompt).
     */
    prompt(opts = {}) {
      const { tag = '', ...shown } = opts;
      return new Promise((resolve) => {
        let uid = '';
        const done = (value) => {
          c.prompts = c.prompts.filter((p) => p.uid !== uid);
          resolve(value);
        };
        uid = engine.prompt?.({ ...shown, onChoice: (value) => done(value ?? null) }) || '';
        if (!uid) resolve(null);
        else c.prompts.push({ uid, tag, cancel: () => { engine.removePrompt?.(uid); done(null); } });
      });
    },
    advanceDialog,
    dialogOpen,
    /** Add a display object to the world entity layer (removed on clear). */
    add(obj, z = 20) {
      if (obj.zIndex == null || obj.zIndex === 0) obj.zIndex = z;
      engine.entityLayer.addChild(obj);
      c.sprites.push(obj);
      return obj;
    },
    /** Register an interactable owned by this room. */
    register(target) {
      engine.entityLayer.addChild(target.sprite);
      // A world hook's target names its room (no room runs then).
      const t = engine.register({ ...target, featureId: QUEST_INSTANCES_FEATURE_ID, qiRoom: room?.id || target.qiRoom });
      c.targets.push(t);
      return t;
    },
    unregister(target) {
      c.targets = c.targets.filter((t) => t !== target);
      engine.unregister(target);
    },
    setData: (key, value) => engine.setData(key, value),
    toast: (text, ms) => engine.toast(text, ms),
    activity: (text) => engine.pushActivity(text),
    floatText: (x, y, text, color) => engine.floatText(x, y, text, color),
    sound: (key, opts) => engine.playSound(key, opts),
    say: (target, text, ms) => engine.say(target, text, ms),
    give: (classTsid, count = 1, meta) => {
      if (meta) ensureItem(classTsid, meta);
      addItem(engine.inv, classTsid, count);
      engine.refreshPack();
      return true;
    },
    take: (classTsid, count = 1) => {
      const ok = removeItem(engine.inv, classTsid, count) !== false;
      engine.refreshPack();
      return ok;
    },
    count: (classTsid) => countItem(engine.inv, classTsid),
    near: (x, y, r = 60) => kit.distanceTo(engine.player, x, y) <= r,
    /** Put the avatar at a point (falls, respawns). */
    place(x, y) {
      const p = engine.player;
      if (!p) return;
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
      engine.snapCamera();
    },
    /** Temporarily scale the avatar (shrink rooms); restored on leave. */
    scalePlayer(factor) {
      const p = engine.player;
      if (!p) return;
      c.data._scale ||= { base: p.baseScale ?? Math.abs(p.scale.y) };
      const base = c.data._scale.base;
      p.baseScale = base * factor;
      p.scale.set(Math.sign(p.scale.x || 1) * base * factor, base * factor);
    },
    /** The avatar's size against normal (scalePlayer here, else a pc_scale shrink): the quoin body box follows it. */
    bodyScale() {
      const p = engine.player;
      const base = c.data._scale?.base;
      if (base && p?.baseScale) return p.baseScale / base;
      return engine.query?.('avatarBodyScale', engine) ?? 1;
    },
    /** A quoin sprite (QUOIN_SHEET row for the type), not yet added. */
    quoinSprite(type, x, y, scale = 0.6, opts = {}) {
      const spr = new engine.PIXI.Sprite(quoinTexture(engine.PIXI, type));
      spr.anchor.set(0.5, 0.5);
      spr.scale.set(scale);
      spr.x = x;
      spr.y = y;
      spr.baseY = y;
      spr.phase = (x % 97) / 15;
      // #2119, #2161: grey while its kind is ignored (features/quoin-focus-feature.js), asked again every tick.
      c.data._focusQuoins ||= [];
      c.data._focusQuoins.push({ spr, type });
      engine.query?.('quoinTint', spr, type, engine);
      return spr;
    },
    /**
     * #2161: whether Quoin Focus leaves a quoin of this kind here. kit.js touchesQuoin asks, so an ignored quoin
     * is never touched: a room can't take it, hide it or count it, whatever it does with a touch.
     */
    ignoresQuoin: (type) => engine.query?.('quoinIgnored', { typeId: type }, engine) === true,
    /**
     * Pay one quoin through the normal economy. items/quoin.js 159, 236: `ignoreLimit` (the
     * rainbow_run instance) skips the day's limit and is not counted toward it; `uncounted`
     * alone (an ignore_quoin_limit place, Top of the Tree) is not counted but still stops at it.
     */
    collectQuoin(type, x, y, opts = {}) {
      // #2119: nor is one paid. (Until #2161 this refusal was all there was, and the rooms, which leave a quoin
      // only for 'daily_limit', took the grey one away for nothing.)
      if (c.ignoresQuoin(type)) {
        return { ok: false, ignored: true, reason: 'quoin_focus' };
      }
      const state = engine.quoinState;
      const result = collectQuoin(state, type, engine.pc, {
        ...opts,
        skipLimit: Boolean(opts.ignoreLimit),
        uncounted: Boolean(opts.ignoreLimit || opts.uncounted),
      });
      const lab = QUOIN_TYPES[result.resolvedTypeId || type]?.label || 'iMG';
      if (result.hitLimit) engine.announceQuoinLimit?.(result.dailyLimit);
      if (result.ok) {
        // Report #181: the amount as a street quoin shows it (game.js quoinGotText); iMG after
        // the mood bonus (items/quoin.js 205 amount = actual), energy and mood as the quoin's own.
        const shown = ['xp', 'qurazy'].includes(result.resolvedTypeId) ? result.actual : result.amount;
        if (shown && engine.quoinGotText) engine.quoinGotText(x, y, `+${shown} ${lab}`, '#ffffff');
        else if (shown) engine.floatText(x, y - 16, `+${shown} ${lab}`, '#ffffff');
        engine.playSound(`QUOIN_${String(result.typeId || 'xp').toUpperCase()}`, { volume: 0.5 });
      } else if (result.reason === 'daily_limit') {
        // Ticket 94: a quest room keeps the limit as a street does (items/quoin.js 159: only games,
        // races, rainbow_run, Paradise, ignore_quoin_limit places and Qurazy quoins skip it), and
        // as on a street the quoin stays where it is (the rooms take it only when this is ok),
        // silently in Glitch; #202: the remake's line says why, once a minute (game.js quoinLimitTouched).
        engine.quoinLimitTouched?.();
        return result;
      }
      engine.updateHud();
      return result;
    },
    /** Step the room card aside (a full-view page such as a finale); cleared with the run. */
    coverHud(on = true) {
      c.data._hudCovered = Boolean(on);
      renderHud(engine);
    },
    /** A ready/result card (the race cards' look). Resolves when clicked. */
    card: (opts) => showCard(engine, opts),
    /** Big countdown beats, e.g. ['3', '2', '1', 'GO!']. */
    countdown: (beats, ms) => showCountdown(engine, beats, ms),
    /** QA: press the open award screen's OK/next button (true when pressed). */
    advanceAward() {
      const next = typeof document !== 'undefined' ? document.querySelector('#award-screen [data-award-next]:not([hidden])') : null;
      if (!next || next.closest('[hidden]')) return false;
      next.click();
      return true;
    },
    cardOpen: () => Boolean(cardEl && !cardEl.hidden),
    clickCard: () => {
      if (!cardEl || cardEl.hidden) return false;
      cardEl.querySelector('button')?.click();
      return true;
    },
    /** This room's own save row (G1120: the key format is quest-instance.js roomMemoryKey). */
    memory: (key) => roomMemory(room?.id, key),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    /** An autoplay step, logged when ok (playRoomAutoplay wires the log; G971). */
    step: (name, ok = true) => Boolean(ok),
  };
  return c;
}

function roomMemory(roomId, key) {
  return (save.memory[roomMemoryKey(roomId, key)] ||= {});
}

function clearContextEntities(engine) {
  if (!ctx) return;
  for (const t of ctx.targets) {
    try { engine.unregister(t); } catch { /* gone */ }
  }
  for (const s of ctx.sprites) {
    if (s && !s.destroyed) {
      s.parent?.removeChild(s);
      s.destroy?.({ children: true });
    }
  }
  ctx.targets = [];
  ctx.sprites = [];
  // G304: prompts the room left in the stack go with it (instances_cancel_exit_prompt).
  for (const p of [...(ctx.prompts || [])]) p.cancel();
  ctx.prompts = [];
}

function restorePlayerScale(engine) {
  const base = ctx?.data?._scale?.base;
  const p = engine.player;
  if (base && p) {
    p.baseScale = base;
    p.scale.set(Math.sign(p.scale.x || 1) * base, base);
  }
  if (ctx?.data) delete ctx.data._scale;
}

/* ------------------------------------------------------------------ */
/* Entering, stages, leaving                                            */
/* ------------------------------------------------------------------ */

const LOADING_COLORS = {
  memory: ['#f5f9ff', '#dfe9f5'],
  dark: ['#26302a', '#121714'],
  warm: ['#f6dfb6', '#c47d3c'],
  lab: ['#33414f', '#151c23'],
};

/**
 * G363 (Austin 2026-10-28): no hub line inside a quest room. getLoadingInfo sends
 * an instance hub_name '' (GSJS locations/location.js 3311), and the client's
 * location bar drew the street name alone then (CurrentLocationUI.as), as races do.
 */
async function withTransition(engine, label, theme, work) {
  const fx = typeof document !== 'undefined' ? document.getElementById('screen-transition') : null;
  if (!fx || engine.param('questfx') === '0') {
    await work();
    return;
  }
  const [top, bottom] = LOADING_COLORS[theme] || LOADING_COLORS.memory;
  await runStreetTransition(fx, {
    fromLabel: engine.street?.label || '',
    fromHub: engine.street?.hubName || '',
    toLabel: label,
    toHub: '',
    topColor: top,
    bottomColor: bottom,
    onMid: work,
  });
}

async function buildStage(engine, stage) {
  clearContextEntities(engine);
  const street = room.street?.(ctx, stage);
  if (street?.tsid) {
    engine.instanceHold = street.hold === false ? null : QUEST_INSTANCES_FEATURE_ID;
    delete ctx.data._sceneTsid;
    ctx.data._awaitStreet = { tsid: street.tsid, stage };
    // R46: false when the room's street never loaded (the trip said so).
    return (await engine.enter(street.tsid, {
      spawnX: street.x,
      spawnY: street.y,
      quiet: true,
      bypassFeatureGates: true,
      useTransition: false,
    })) !== false;
  }
  // #2196: free the outgoing street/stage's bgLayer, baked RenderTextures and GPU deco copies
  // BEFORE room.build allocates the next stage's view so two heavy stages never coexist in VRAM.
  engine.releaseSceneGpu?.();
  const scene = room.build(ctx, stage);
  engine.instanceHold = null;
  // Ticket 41: the scene this run owns (onStreetEnter ends a run whose scene a street replaced).
  ctx.data._sceneTsid = questSceneTsid(room.id, stage);
  engine.enterScene({
    tsid: questSceneTsid(room.id, stage),
    label: scene.label || room.title,
    // G363: an instance has no hub line (location.js 3311), whatever the room names.
    hubName: '',
    width: scene.width,
    height: scene.height,
    background: scene.background,
    platforms: scene.platforms || [],
    walls: scene.walls || [],
    spawn: scene.spawn,
    returnTo: run.returnTo,
    // A room (or one stage) with its own authored light: the Dametime tint stays off.
    ownLight: Boolean(scene.ownLight ?? room.ownLight),
    // A room whose avatars draw in grey (or another location filter): game.js setAvatarTone.
    avatarFilters: scene.avatarFilters ?? room.avatarFilters ?? null,
    // #323: the instance location's music_file (a GSJS music key), looped as street music in place of the hub's.
    // #1188: a room with none plays Glitch's default set (game.js enterScene, arrivalMusicFile), never the last street's.
    musicFile: scene.musicFile ?? room.musicFile ?? null,
  });
  if (engine.street) engine.street.barriers = scene.barriers || [];
  applyRoomPcScale(stage);
  room.enter?.(ctx, stage);
  renderHud(engine, true);
  return true;
}

/** A room's own player scale for a stage (room.pcScale, its location's pc_scale), 1 when it sets none. */
export function roomPcScale(def, stage, c = null) {
  const s = typeof def?.pcScale === 'function' ? def.pcScale(stage, c) : def?.pcScale;
  return Number(s) > 0 ? Number(s) : 1;
}

/** Draw the avatar at the room's pc_scale; avatarBodyScale then answers for its hit box (the street path's twin). */
function applyRoomPcScale(stage) {
  if (room?.pcScale == null) return;
  ctx.scalePlayer(roomPcScale(room, stage, ctx));
  ctx.data._pcScale = true;
}

/**
 * #674: into a room by teleport. instances_enter moved you with teleportToLocation
 * (players/inc_instances.js 89-104), which played TELEPORT_AWAY_HUB when the room's template sat
 * in another hub than the place you stood (players/player.js 674-678): from any street, as every
 * template sat in a quest hub (catalog ROOM_HUBS). A room's own street loads with no transition
 * of its own (buildStage), so this is the trip's one sound.
 */
function teleportInSound(engine, roomId) {
  engine.playSound?.(tripSound({ teleport: true, fromHubId: engine.street?.hubId, toHubId: roomHub(roomId) }), { volume: 0.5 });
}

/** R46: a room start whose street never loaded waits this long before it tries again. */
const START_RETRY_MS = 30_000;

async function startInstance(engine, questId, opts = {}) {
  // G904: nor while a held run waits for the party to lead back.
  if (run || entering || save.away) return false;
  const roomId = QUEST_ROOMS[questId];
  if (!roomId) return false;
  entering = true;
  try {
    const def = await loadRoom(roomId);
    if (!def) return false;
    room = def;
    // Ticket 41: from home too (join_club.js onStarted 96-117 instanced you from wherever you
    // accepted, the Butler's offer at home included): the exit signpost brings you back there.
    // G886: from a quest room's own street with no run open, the way back is your last ordinary street.
    // G887: nor from a puzzle street with no road out.
    const here = deadEndStreet(engine.streetTsid, engine) ? null : { tsid: engine.streetTsid, x: engine.player?.x, y: engine.player?.y };
    const returnTo = wayBackFrom(here, liveBack(save.returnTo) || strayExit(engine));
    const durationMs = typeof room.durationFor === 'function' ? room.durationFor(questId) : room.durationMs;
    const exitPromptMs = typeof room.exitPromptFor === 'function' ? room.exitPromptFor(questId) : room.exitPromptMs;
    run = createQuestInstance({
      questId,
      roomId,
      durationMs: durationMs ?? undefined,
      exitPromptMs: stuckPromptMs(engine, exitPromptMs),
      returnTo,
      stage: typeof room.firstStage === 'function' ? room.firstStage(questId) : room.firstStage || 'main',
      repeat: (save.memory[questId]?.completions || 0) > 0,
    });
    save.returnTo = run.returnTo;
    save.questId = questId;
    save.roomId = roomId;
    delete save.retry[questId];
    // G311: started again by any road (the map card, a demo): no longer failed in the log.
    if (engine.questState) delete ensureQuestOfferState(engine.questState).failed[questId];
    (save.memory[questId] ||= {}).started = Date.now();
    engine.save();
    ctx = makeContext(engine);
    buildChrome(engine);
    engine.stopFollowing?.();
    engine.closeMap?.();
    room.start?.(ctx);
    const label = room.loadingLabel?.(run.stage, ctx) || room.stageLabel?.(run.stage, ctx) || room.title;
    let built = true;
    teleportInSound(engine, roomId);
    await withTransition(engine, label, room.theme, async () => {
      built = await buildStage(engine, run.stage);
    });
    if (!built) {
      // R46: the room's street never loaded (the trip said so and left you where you were). The
      // run ends where you stand, the quest not failed (Ticket 41's drop), and the room tries
      // again in a while rather than at once.
      if (run) dropReplacedRun(engine);
      pendingStart = { questId, at: Date.now() + START_RETRY_MS };
      engine.setData('qiStatus', 'start-failed');
      return false;
    }
    engine.setData('qiStatus', run.status);
    publish(engine, true);
    if (opts.autoplay) runAutoplay(engine, opts.autoplay);
    return true;
  } finally {
    entering = false;
  }
}

async function gotoStage(engine, stage, opts = {}) {
  if (!run || !room) return false;
  if (!changeInstanceStage(run, stage)) return false;
  const label = room.loadingLabel?.(stage, ctx) || room.stageLabel?.(stage, ctx) || room.title;
  const work = () => buildStage(engine, stage);
  if (opts.transition === false) await work();
  else await withTransition(engine, label, room.theme, work);
  publish(engine, true);
  return true;
}

/* ------------------------------------------------------------------ */
/* "Are you stuck?" (the exit delay)                                    */
/* ------------------------------------------------------------------ */

/** A source exit-delay wait in ms; QA &stuckpromptms=<ms> replaces it. */
function stuckPromptMs(engine, ms) {
  const n = Math.max(0, Math.floor(Number(ms) || 0));
  if (!n) return 0;
  return Math.floor(Number(engine.param?.('stuckpromptms'))) || n;
}

/**
 * players/inc_instances.js instances_show_exit_prompt 322-344 for a room with `exitPromptMs`
 * (the exit_delay its quest passes to questInstanceLocation): the non-modal prompt-stack prompt
 * (G304), once at a time. Yes, please asks once more (#2265), then leaves, which fails an unfinished quest as the Leave button does (onExitLocation); No thanks
 * asks again later. It waits out a conversation or card the room has open, and a room
 * may hold it back for a moment (stuckPromptReady). Leaving or a reload takes it away
 * (instances_cancel_exit_prompt; clearContextEntities removes the room's prompts).
 */
function maybeAskStuck(engine, now = Date.now()) {
  if (!stuckPromptDue(run, now)) return false;
  if (engine.isDead?.()) {
    scheduleStuckPrompt(run, STUCK_PROMPT_DEAD_MS, now);
    return false;
  }
  if (ctx.data._leaving || dialogOpen() || ctx.cardOpen() || room?.stuckPromptReady?.(ctx) === false) return false;
  const asked = run;
  asked.stuckAsking = true;
  engine.setData('qiStuck', '1');
  askWhetherStuck((opts) => ctx?.prompt({ ...opts, tag: 'stuck' }) ?? null).then((choice) => {
    if (run !== asked) return;
    const next = answerStuckPrompt(asked, choice, { againMs: stuckPromptMs(engine, stuckAgainMs(asked)) });
    engine.setData('qiStuck', '');
    if (next === 'leave') leaveInstance(engine, { transition: engine.param('questfx') !== '0' });
  });
  return true;
}

function cancelStuckPrompt() {
  if (!run) return false;
  run.stuckAt = 0;
  for (const p of [...(ctx?.prompts || [])]) if (p.tag === 'stuck') p.cancel();
  return true;
}

function confirmLeave(engine) {
  if (!run) return;
  if (roomLeaveButton(room, run.status).hidden) return; // #486: no Go back (renderHud)
  if (run.status === 'solved' || room?.leaveWithoutConfirm) {
    leaveInstance(engine);
    return;
  }
  converse(engine, {
    title: room?.title || 'Leave?',
    kicker: 'Leave this place?',
    text: room?.leaveText || 'If you leave now you will have to start over. Leave anyway?',
    choices: [
      { label: 'Stay', value: 'stay', cancel: true },
      { label: 'Leave', value: 'leave' },
    ],
  }).then((choice) => {
    if (choice === 'leave') leaveInstance(engine);
  });
}

/**
 * Ticket 41: a street replaced the room's scene. End the run where you stand (no trip back, the
 * quest not failed, its flags kept); it waits to start again like a newly accepted quest
 * (maybeStartAccepted), from where you are once nothing is busy.
 */
function dropReplacedRun(engine) {
  const questId = run.questId;
  ctx.data._leaving = true;
  restorePlayerScale(engine);
  room?.clear?.(ctx);
  clearContextEntities(engine);
  run = null;
  room = null;
  ctx = null;
  save.returnTo = null;
  save.questId = null;
  save.roomId = null;
  if (save.memory[questId]) delete save.memory[questId].started;
  pendingStart = null;
  engine.instanceHold = null;
  if (hud) hud.bar.hidden = true;
  engine.save();
  engine.setData('qiStatus', 'left');
  engine.setData('qiOutcome', 'replaced');
  pokeScreenQueue();
  publish(engine, true);
}

async function leaveInstance(engine, opts = {}) {
  if (!run || run.status === 'left' || ctx?.data?._leaving) return false;
  ctx.data._leaving = true;
  const questId = run.questId;
  const result = finishQuestInstance(run);
  const hook = room?.onLeave?.(ctx, result.outcome) || {};
  if (result.outcome === 'complete') {
    if (hook.leaveFlag !== false) progress(engine, questId, hook.leaveFlag || 'leave');
  } else if (!hook.keepQuest) {
    const failed = failQuest(engine, questId);
    // G311: the quest log's Try again, as a timed quest's (quest-offers-feature); G313: a removed
    // quest is gone from the log; the rest keep the giver's line.
    const inLog = Boolean(ensureQuestOfferState(engine.questState).failed?.[questId]);
    const ended = result.outcome === 'expired' ? `${room?.title || 'The quest'}: time ran out` : `You left ${room?.title || 'the quest'} early`;
    engine.pushActivity(
      inLog
        ? `${ended}. Choose Try again in your quest log to start it over.`
        : failed === 'giver'
          ? `${ended}. Ask the ${giverFor(engine, questId).label} to try again.`
        : failed === 'removed'
          ? `${ended}, so the quest is gone from your log.`
          : result.outcome === 'expired'
          ? `${room?.title || 'The quest'}: time ran out. Ask the ${giverFor(engine, questId).label} to try again.`
          : `You left ${room?.title || 'the quest'} early. You can try again later.`
    );
  } else if (save.memory[questId]) {
    delete save.memory[questId].started;
  }
  restorePlayerScale(engine);
  room?.clear?.(ctx);
  clearContextEntities(engine);
  // A teleport out (opts.to) lands on its own target, not back where you came in.
  const to = opts.to?.tsid ? opts.to : null;
  // G886: never left standing in the room with nowhere to go: no way back saved goes the stray's way out.
  // G887: nor sent back onto a dead end (a save from before this, a room started on one).
  const back = to || liveBack(result.returnTo) || liveBack(save.returnTo) || strayExit(engine);
  const leftRoomId = run.roomId;
  run = null;
  const leftRoom = room;
  room = null;
  ctx = null;
  save.returnTo = null;
  save.questId = null;
  save.roomId = null;
  // #1160: a room on an imported street stays held until the trip out lands (engine.holdInstanceUntilHome),
  // so the realtime tick never asks to join the room's street on the way out.
  const heldStreet = engine.instanceHold === QUEST_INSTANCES_FEATURE_ID;
  engine.instanceHold = null;
  if (hud) hud.bar.hidden = true;
  engine.save();
  engine.setData('qiStatus', 'left');
  engine.setData('qiOutcome', result.outcome);
  const go = async (useTransition = false) => {
    // #674: the Teleportation skill's target (inc_teleportation.js 400 teleportToLocationDelayed): a teleport.
    if (to) await engine.enter(to.tsid, { spawnX: to.x, spawnY: to.y, teleport: true });
    // #674: instances_exit teleported you back (instances_left 175): the trip plays TELEPORT_AWAY_HUB.
    // An instance's exit signpost or exit door was a street move instead (main.js 1069-1082 signpost.instance_exit,
    // 1172-1182 door.instance_exit; the quest's onExitLocation then only tidied up): via 'signpost' / 'door', the whoosh.
    else if (back?.tsid) await engine.enter(back.tsid, { spawnX: back.x, spawnY: back.y, quiet: true, bypassFeatureGates: true, useTransition, teleport: !opts.via });
  };
  // Back to a street: the street's own loading card (its name, hub and picture), as any travel shows.
  // Back home: the quest's card, named for the home place. Never a card with no name ("An Unknown Area").
  const home = back?.tsid === HOME_STREET_TSID || back?.tsid === HOME_INTERIOR_TSID;
  const trip = async () => {
    if (opts.transition === false || !back?.tsid || to) await go();
    else if (home) {
      // The home trip runs under the room's card, with no sound of its own: the teleport's (or the door's or signpost's) here.
      engine.playSound?.(tripSound({ teleport: !opts.via, fromHubId: roomHub(leftRoomId), toHubId: 'home' }), { volume: 0.5 });
      await withTransition(engine, back.tsid === HOME_INTERIOR_TSID ? 'Your House' : 'Your Home Street', leftRoom?.theme, () => go());
    }
    else await go(true);
  };
  leavingRun = true;
  try {
    await (heldStreet && engine.holdInstanceUntilHome ? engine.holdInstanceUntilHome(trip) : trip());
  } finally {
    leavingRun = false;
  }
  pokeScreenQueue();
  publish(engine, true);
  if (activeQuest(engine, questId) && requirementsMet(engine, questId) && !hook.noTurnIn) {
    await turnIn(engine, questId);
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* G904: away at a party with the run held                              */
/* ------------------------------------------------------------------ */

const heldNow = () => Boolean(away || run?.heldAt);

/** partyTrip 'depart': hold the run, park the room's scene, and say where the party leads back. */
function departForParty(engine) {
  const p = engine.player;
  closeQuestRoomConverse();
  for (const pr of [...(ctx?.prompts || [])]) if (pr.tag === 'stuck') pr.cancel();
  holdQuestInstance(run);
  const base = ctx.data._scale?.base;
  const scale = base && p?.baseScale ? p.baseScale / base : 1;
  restorePlayerScale(engine);
  const scene = Boolean(ctx.data._sceneTsid && engine.inScene?.() && engine.sceneTsid === ctx.data._sceneTsid);
  const spot = { x: Math.round(Number(p?.x) || 0), y: Math.round(Number(p?.y) || 0), scale, data: ctx.data };
  away = {
    x: spot.x,
    y: spot.y,
    scale,
    parked: scene ? engine.parkScene?.({ sprites: ctx.sprites, targets: ctx.targets }) || null : null,
  };
  if (!away.parked) {
    // A room on an imported street (Gwendolyn's desert) goes with the street; it is built again on return.
    room?.clear?.(ctx);
    clearContextEntities(engine);
  }
  save.away = heldRunSave(run, spot);
  if (hud) hud.bar.hidden = true;
  engine.setData('qiAway', run.questId);
  pokeScreenQueue();
  const out = liveBack(run.returnTo) || strayExit(engine);
  return { hold: QUEST_INSTANCES_FEATURE_ID, tsid: out.tsid, x: out.x, y: out.y, label: room?.title || '', at: { x: spot.x, y: spot.y } };
}

/** Back from the party into the held room ('resume'); after a reload, from its save. */
async function resumeFromParty(engine) {
  if (!run) return resumeHeldSave(engine);
  if (!away || !room || !ctx) return false;
  const held = away;
  const label = room.stageLabel?.(run.stage, ctx) || room.title;
  // #674: back from the party into the room, a teleport (instances_left 175) from hub 108.
  teleportInSound(engine, run.roomId);
  await withTransition(engine, label, room.theme, async () => {
    if (held.parked && engine.resumeScene?.(held.parked, { x: held.x, y: held.y })) return;
    await buildStage(engine, run.stage);
    ctx.place(held.x, held.y);
  });
  return backInRoom(engine, held.scale);
}

function backInRoom(engine, scale = 1) {
  away = null;
  save.away = null;
  resumeQuestInstance(run);
  if (scale > 0 && Math.abs(scale - 1) > 0.001) ctx.scalePlayer(scale);
  engine.setData('qiAway', '');
  engine.save();
  renderHud(engine, true);
  publish(engine, true);
  return true;
}

/**
 * The held run from its save (a reload at the party): the room at its stage, the run's flags and
 * clock as left, the room's plain state back, the avatar on the spot you left. The room's start
 * hook is not run again (it already ran: Top of the Tree's +50 energy, a new Juju hunt).
 */
async function resumeHeldSave(engine) {
  const held = save.away;
  if (!held || run || entering) return false;
  if (!activeQuest(engine, held.questId)) {
    save.away = null;
    save.questId = null;
    save.roomId = null;
    save.returnTo = null;
    engine.save();
    return false;
  }
  entering = true;
  try {
    const def = await loadRoom(held.roomId);
    if (!def) return false;
    room = def;
    run = runFromHeld(held);
    save.returnTo = run.returnTo;
    save.questId = run.questId;
    save.roomId = run.roomId;
    ctx = makeContext(engine);
    Object.assign(ctx.data, held.data || {});
    buildChrome(engine);
    engine.stopFollowing?.();
    engine.closeMap?.();
    const label = room.loadingLabel?.(run.stage, ctx) || room.stageLabel?.(run.stage, ctx) || room.title;
    teleportInSound(engine, run.roomId);
    await withTransition(engine, label, room.theme, async () => {
      await buildStage(engine, run.stage);
      // A room rebuilt since the save says where to stand instead (B.T.C Room #3 starts over).
      const at = room.heldSpot?.(held) || held;
      ctx.place(at.x, at.y);
    });
  } finally {
    entering = false;
  }
  return backInRoom(engine, held.scale);
}

/* ------------------------------------------------------------------ */
/* G886: standing in a quest room with no run open                      */
/* ------------------------------------------------------------------ */

/** The tutorial's three practice streets (config newxp_locations), instance copies like the rooms. */
const PRACTICE_STREETS = Object.freeze(FIRST_SKILLS.map((s) => s.street).filter(Boolean));

/**
 * Which instance-only place a tsid is: a room's street (catalog ROOM_STREETS), a room's scene
 * (QI_*, while one is on screen) or a tutorial practice street; else null.
 */
function instanceKind(tsid, engine) {
  const t = String(tsid || '');
  if (!t) return null;
  const roomId = roomForStreet(t);
  if (roomId) return roomId;
  if (isQuestSceneTsid(t) && engine?.inScene?.() !== false) return 'scene';
  return PRACTICE_STREETS.some((p) => p.slice(1) === t.slice(1)) ? 'practice' : null;
}

/**
 * A quest room you stand in with no run open ({ roomId, title }), else null: reached by a street or
 * QA link (?streetdemo=), or a save written there. Not while the tutorial walks its practice street
 * (newxp-feature practiceStreetHeld) or a QA demo is about to start its room here.
 */
function strayRoom(engine) {
  if (run || entering || leavingRun || !engine?.streetTsid) return null;
  const roomId = instanceKind(engine.streetTsid, engine);
  if (!roomId) return null;
  if (engine.query?.('practiceStreetHeld', engine.streetTsid, engine) === true) return null;
  if (demo.quest && (demo.stage === 'idle' || demo.stage === 'starting')) return null;
  return { roomId, title: engine.street?.label || loaded.get(roomId)?.title || '' };
}

/** Where a stray goes (js/quest-instance.js strayWayOut): never a dead end (G887). #2129: never call homeContext() here. */
function strayExit(engine, { allowHome = true } = {}) {
  if (save.lastStreet && !ordinaryStreet(save.lastStreet.tsid, engine)) save.lastStreet = null;
  const homeOwned = allowHome && (typeof engine?.homeOwned === 'function' ? engine.homeOwned() : false);
  return strayWayOut({ lastStreet: save.lastStreet, homeTsid: homeOwned ? HOME_STREET_TSID : null });
}

const gKey = (tsid) => { const s = String(tsid || ''); return s.startsWith('L') ? `G${s.slice(1)}` : s; };

/**
 * G887: a street with no road out that only a quest, a puzzle card or a link puts you on: a quest
 * room's street, a tutorial practice street, a puzzle street with no road to Ur
 * (js/puzzle-triggers.js NO_EXIT_PUZZLE_STREETS). Never a way back.
 */
function deadEndStreet(tsid, engine) {
  if (!tsid) return false;
  return Boolean(instanceKind(tsid, engine)) || NO_EXIT_PUZZLE_STREETS.includes(gKey(tsid));
}

/** A way back that is not a dead end (home and Ur's streets are fine), else null. */
function liveBack(point) {
  return point?.tsid && !deadEndStreet(point.tsid) ? point : null;
}

/**
 * G887: a street kept as the last ordinary street: no dead end, and once the signpost graph is
 * loaded, one whose roads lead to Ur. Until then the dead-end lists alone decide.
 */
function ordinaryStreet(tsid, engine) {
  if (!tsid || deadEndStreet(tsid, engine)) return false;
  return urReach ? urReach.has(gKey(tsid)) : true;
}

/** The street graph (js/street-graph.js, fetched once for every feature). */
function loadUrReach() {
  if (urReach || urLoading || typeof fetch !== 'function' || typeof window === 'undefined') return;
  urLoading = loadStreetGraph().then((ok) => {
    if (!ok) {
      urLoading = null;
      return;
    }
    urReach = streetsReachingUr(worldRoads());
    // A last street kept before the graph came (or by an older build) that has no road to Ur goes.
    if (save.lastStreet && !ordinaryStreet(save.lastStreet.tsid)) save.lastStreet = null;
  });
}

/** The last ordinary street, kept as the way out (instances_get_exit's "where you came in"). */
function noteStreet(engine, street) {
  const tsid = street?.tsid || engine.streetTsid;
  if (!tsid || tsid !== engine.streetTsid || entering || engine.transientInstance?.() || !ordinaryStreet(tsid, engine)) return;
  const p = engine.player;
  save.lastStreet = { tsid, x: Math.round(Number(p?.x) || 0), y: Math.round(Number(p?.y) || 0) };
}

/** Out of a quest room with no run open: to `to` (a teleport's target) or the way out. */
async function leaveStray(engine, opts = {}) {
  if (strayLeaving || !strayRoom(engine)) return false;
  strayLeaving = true;
  try {
    const to = opts.to?.tsid ? opts.to : strayExit(engine);
    strayData = 'left';
    engine.setData('qiStray', strayData);
    // R46: false when the trip failed (it said so); the room's EXIT and /stuck stay for another go.
    const ok = (await engine.enter(to.tsid, {
      ...(Number.isFinite(to.x) ? { spawnX: to.x } : {}),
      ...(Number.isFinite(to.y) ? { spawnY: to.y } : {}),
      ...(opts.to ? {} : { quiet: true, bypassFeatureGates: true }),
      useTransition: opts.transition !== false,
      // #674: a teleport either way: the skill's target, or the familiar's way out (location.js 109 instances_exit_familiar).
      teleport: true,
    })) !== false;
    if (!ok) {
      strayData = '';
      return false;
    }
    engine.save?.();
    return true;
  } catch (err) {
    console.warn('quest room stray', err);
    return false;
  } finally {
    strayLeaving = false;
  }
}

/**
 * Each tick with no run open: on a quest room's street the room's EXIT box takes you out as its
 * teleporter did (locations/inc_skillquest.js onTeleporterCollision 27-40). G888: nothing moves you
 * out on its own any more; the street's EXIT sign (features/dead-ends-feature.js) is the way out.
 */
function tickStray(engine) {
  if (strayLeaving) return;
  const stray = strayRoom(engine);
  if (strayData !== (stray?.roomId || '')) {
    strayData = stray?.roomId || '';
    engine.setData('qiStray', strayData);
  }
  if (!stray) return;
  const p = engine.player;
  if (p && (engine.street?.boxes || []).some((b) => String(b?.id || '').startsWith('quest:flag:') && inBottomBox(b, p.x, p.y))) leaveStray(engine);
}

/* ------------------------------------------------------------------ */
/* HUD + QA data                                                        */
/* ------------------------------------------------------------------ */

function renderHud(engine, force = false) {
  if (!hud) return;
  if (!run || !room || room.hud === false || heldNow()) {
    if (hud.bar.hidden !== true) hud.bar.hidden = true;
    return;
  }
  if (hud.bar.hidden !== false) hud.bar.hidden = false;
  // The bar sits in the game root's stacking context, above the dialogue host:
  // step aside while a conversation or award is up.
  const covered = (dialog && !dialog.modal.hidden)
    || Boolean(ctx?.data?._hudCovered)
    || (typeof document !== 'undefined' && Boolean(document.querySelector('#award-screen.is-visible:not([hidden])')));
  // The quest pill's classes (features/quest-plate-feature.js: folded, opened) stay.
  const plate = ['qp-card', 'qp-open'].filter((c) => hud.bar.classList.contains(c)).map((c) => ` ${c}`).join('');
  const barClass = `qi-hud${room.theme ? ` theme-${room.theme}` : ''}${covered ? ' is-covered' : ''}${plate}`;
  if (hud.bar.className !== barClass) hud.bar.className = barClass;
  if (force || hud.icon.dataset.src !== room.icon) {
    hud.icon.dataset.src = room.icon || '';
    if (room.icon) hud.icon.src = room.icon;
    const iconHidden = !room.icon;
    if (hud.icon.hidden !== iconHidden) hud.icon.hidden = iconHidden;
  }
  const titleText = room.hudTitle?.(ctx) || questDef(run.questId)?.title || room.title;
  if (hud.title.textContent !== titleText) hud.title.textContent = titleText;
  const stageText = room.stageLabel?.(run.stage, ctx) || room.kicker || '';
  if (hud.stage.textContent !== stageText) hud.stage.textContent = stageText;
  const clock = room.clock?.(ctx);
  const remaining = clock ?? instanceRemainingMs(run);
  const timerHidden = !Number.isFinite(remaining);
  if (hud.timer.hidden !== timerHidden) hud.timer.hidden = timerHidden;
  const timerText = formatInstanceClock(remaining);
  if (hud.timer.textContent !== timerText) hud.timer.textContent = timerText;
  hud.timer.classList.toggle('is-low', Number.isFinite(remaining) && remaining <= (room.lowMs ?? LOW_TIME_MS) && remaining > 0 && run.status === 'active');
  // #486 (G1003): no Go back once solved in a no_auto_return room (quest-instance.js roomLeaveButton).
  // #1421: diff-guard textContent so 60fps onTick never destroys hud.leave's child Text node mid-click in WebKit.
  const leave = roomLeaveButton(room, run.status);
  if (hud.leave.textContent !== leave.label) hud.leave.textContent = leave.label;
  if (hud.leave.hidden !== leave.hidden) hud.leave.hidden = leave.hidden;
  const obj = room.objective?.(ctx) || {};
  const objText = obj.text || '';
  if (hud.objective.textContent !== objText) hud.objective.textContent = objText;
  // #1221: a held objective stays as the pill's caption while it is the step (quest-plate.js CAPTION_HOLD_ATTR).
  if (obj.hold) {
    if (hud.objective.getAttribute?.('data-caption-hold') !== '1') hud.objective.setAttribute('data-caption-hold', '1');
  } else if (hud.objective.getAttribute?.('data-caption-hold') != null) {
    hud.objective.removeAttribute('data-caption-hold');
  }
  const stats = (obj.stats || []).map(([lab, value]) => `<span><b>${value}</b> ${lab}</span>`).join('');
  if (hud.stats.innerHTML !== stats) hud.stats.innerHTML = stats;
}

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastData < 250) return;
  lastData = now;
  engine.setData('qiQuest', run?.questId || '');
  engine.setData('qiRoom', run?.roomId || '');
  engine.setData('qiStage', run?.stage || '');
  engine.setData('qiStatus', run?.status || (engine.param('questdemo') ? 'idle' : ''));
  const remaining = run ? room?.clock?.(ctx) ?? instanceRemainingMs(run) : 0;
  engine.setData('qiRemaining', Number.isFinite(remaining) ? Math.round(remaining) : 'none');
  engine.setData('qiStuckIn', run?.stuckAt ? String(Math.max(0, Math.round((run.stuckAt - now) / 1000))) : '');
  engine.setData('qiStuck', run?.stuckAsking ? '1' : '');
  engine.setData('qiObjective', run && room ? room.objective?.(ctx)?.text || '' : '');
  engine.setData('qiRetry', Object.keys(save.retry).join(','));
  engine.setData('qiAway', heldNow() ? run?.questId || '' : save.away?.questId || '');
  if (run && room?.publish) room.publish(ctx);
}

/* ------------------------------------------------------------------ */
/* Autoplay (QA)                                                        */
/* ------------------------------------------------------------------ */

async function runAutoplay(engine, mode) {
  if (!room?.autoplay) {
    engine.setData('qiAutoplay', 'none');
    return;
  }
  engine.setData('qiAutoplay', `running:${mode}`);
  engine.setData('qiAutoplaySteps', '');
  try {
    // G971: the room's declared steps are checked against its final word.
    const result = await playRoomAutoplay(room, ctx, mode);
    engine.setData('qiAutoplay', result.word);
    engine.setData('qiAutoplaySteps', result.summary);
  } catch (err) {
    console.warn('quest autoplay', err);
    engine.setData('qiAutoplay', `error:${err?.message || err}`);
  }
}

function handleDemo(engine) {
  if (demo.stage !== 'idle' || !engine.started || !engine.streetTsid) return;
  const id = demo.quest;
  if (!QUEST_ROOMS[id]) {
    demo.stage = 'none';
    return;
  }
  demo.stage = 'starting';
  const qs = engine.questState;
  ensureQuestOfferState(qs);
  qs.completed = (qs.completed || []).filter((q) => q !== id);
  if (!qs.active?.[id]) acceptOffer(qs, id, questCtx(engine));
  else resetProgress(engine, id);
  for (const dep of engine.param('questdone')?.split(',') || []) {
    if (dep && !qs.completed.includes(dep)) qs.completed.push(dep);
  }
  delete save.retry[id];
  engine.updateHud();
  if (engine.param('questdemoflow') === 'accept') {
    // QA of the real path: the quest is accepted; the normal start hook takes it from here.
    demo = { quest: '', mode: '', stage: 'accepted' };
    engine.setData('qiStatus', 'accepted');
    return;
  }
  const mode = engine.param('questautoplay') || '';
  loadRoom(QUEST_ROOMS[id]).then((def) => {
    if (def?.world && !def.build && !def.street) {
      // A world-only quest (no room to enter first).
      demo.stage = 'world';
      worldDemo(engine, def, id, mode);
      return;
    }
    setTimeout(() => {
      startInstance(engine, id, { autoplay: mode || null }).then(() => {
        demo.stage = 'started';
      });
    }, 300);
  });
}

async function worldDemo(engine, def, questId, mode) {
  if (mode && def.world?.autoplay) {
    engine.setData('qiAutoplay', `running:${mode}`);
    try {
      const w = def.world;
      const out = await playRoomAutoplay({ autoplay: (c, m) => w.autoplay(c, questId, m), autoplaySteps: (c, m) => w.autoplaySteps?.(c, questId, m) }, worldContext(engine), mode);
      engine.setData('qiAutoplay', out.word);
      engine.setData('qiAutoplaySteps', out.summary);
    } catch (err) {
      engine.setData('qiAutoplay', `error:${err?.message || err}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* World hooks (quests that continue on ordinary streets)               */
/* ------------------------------------------------------------------ */

function worldContext(engine) {
  if (!worldCtx) {
    worldCtx = makeContext(engine);
    worldCtx.world = true;
    worldCtx.startInstance = (questId, opts) => startInstance(engine, questId, opts);
    worldCtx.turnInQuest = (questId, opts) => turnIn(engine, questId, opts);
    worldCtx.progressQuest = (questId, name, amount) => progress(engine, questId, name, amount);
    worldCtx.questActive = (questId) => Boolean(activeQuest(engine, questId));
    worldCtx.questProgress = (questId, name) => Number(activeQuest(engine, questId)?.progress?.[name]) || 0;
    worldCtx.questDone = (questId) => (engine.questState?.completed || []).includes(questId);
    worldCtx.questMemory = (questId) => (save.memory[questId] ||= {});
    worldCtx.save = () => engine.save();
  }
  return worldCtx;
}

/**
 * #1106: the rooms whose world hooks answer for a pack class: those of a quest under way and, for a
 * held item's class verbs (HELD_ITEM_ROOMS), its room with no quest of it under way.
 */
function packWorldRooms(engine, classTsid) {
  const out = activeWorldRooms(engine);
  const roomId = HELD_ITEM_ROOMS[classTsid];
  if (!roomId) return out;
  const def = loaded.get(roomId);
  if (def === undefined) loadRoom(roomId);
  else if (def?.world && !out.includes(def)) out.push(def);
  return out;
}

function activeWorldRooms(engine) {
  const out = [];
  const seen = new Set();
  for (const id of Object.keys(engine.questState?.active || {})) {
    const roomId = QUEST_ROOMS[id];
    if (!roomId || seen.has(roomId)) continue;
    const def = loaded.get(roomId);
    if (def === undefined) {
      if (isBuiltRoom(roomId) || demo.quest === id) loadRoom(roomId);
      continue;
    }
    if (def?.world) {
      seen.add(roomId);
      out.push(def);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Starting accepted quests, retry prompts                              */
/* ------------------------------------------------------------------ */

/** #1045: none waiting (the usual answer, every frame): one empty list, never added to. */
const NONE_WAITING = Object.freeze([]);

function questsWaitingToStart(engine) {
  let out = null;
  const offers = ensureQuestOfferState(engine.questState);
  // roomQuests() walked in place (#1045: no key list and filtered copy every frame).
  for (const id in QUEST_ROOMS) {
    if (!Object.hasOwn(QUEST_ROOMS, id) || !(isBuiltRoom(QUEST_ROOMS[id]) || demo.quest === id)) continue;
    if (!activeQuest(engine, id) || !offers.managed[id]) continue;
    // G311: failed waits for the log's Try again (restartTimedQuest clears the mark).
    if (save.retry[id] || save.memory[id]?.started || offers.failed?.[id]) continue;
    (out ||= []).push(id);
  }
  return out || NONE_WAITING;
}

function maybeStartAccepted(engine, now) {
  if (run || entering || demo.quest) return;
  const waiting = questsWaitingToStart(engine);
  if (!waiting.length) {
    pendingStart = null;
    return;
  }
  const id = waiting[0];
  const roomDef = loaded.get(QUEST_ROOMS[id]);
  if (roomDef === undefined) {
    loadRoom(QUEST_ROOMS[id]);
    return;
  }
  if (!roomDef) return;
  if (roomDef.startsInRoom === false) {
    // World quests start on the street (no room to enter).
    (save.memory[id] ||= {}).started = Date.now();
    roomDef.world?.onAccept?.(worldContext(engine), id);
    engine.save();
    return;
  }
  if (!pendingStart || pendingStart.questId !== id) pendingStart = { questId: id, at: now + START_DELAY_MS };
  // Ticket 41: home does not hold it back (onStarted instanced you 0.1 s after accepting, at home
  // too: quest_scripting.js questInstanceLocation 26-46). busy() still waits out a street trip
  // (game.js streetTrips), panels, dialogues and awards, and a house edit mode waits too. The room
  // takes you away, so a Party Space holds it back until you leave (R41: leaving).
  if (now < pendingStart.at || engine.busy({ ignoreHome: true, leaving: true }) || dialogOpen() || engine.query?.('homeEditMode', engine)) return;
  pendingStart = null;
  startInstance(engine, id);
}

function maybeOfferRetry(engine, now) {
  if (run || entering || demo.quest || now < nextRetryAt) return;
  nextRetryAt = now + RETRY_CHECK_MS;
  if (engine.busy({ leaving: true }) || dialogOpen() || engine.questOffersHeld?.()) return;
  const id = Object.keys(save.retry)
    .filter((q) => activeQuest(engine, q) && QUEST_ROOMS[q])
    .sort((a, b) => save.retry[a] - save.retry[b])[0];
  for (const q of Object.keys(save.retry)) if (!activeQuest(engine, q)) delete save.retry[q];
  if (!id || now - save.retry[id] < 20_000) return;
  const def = questDef(id);
  const giver = giverFor(engine, id);
  engine.setData('qiRetryGiver', giver.npc);
  converse(engine, {
    title: def?.title || 'Try again?',
    kicker: giver.label,
    text: `Want another go at ${def?.title || 'that'}? I can take you back whenever you like.`,
    choices: [
      { label: 'Take me there', value: 'go' },
      { label: 'Not right now', value: 'later', cancel: true },
    ],
  }).then((choice) => {
    if (choice === 'go') startInstance(engine, id);
    else {
      save.retry[id] = Date.now() + RETRY_SNOOZE_MS - 20_000;
      engine.save();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Feature                                                              */
/* ------------------------------------------------------------------ */

export const questInstancesFeature = {
  id: QUEST_INSTANCES_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    // Rooms on archived streets may run the street's own event scripts (streetEvents: true).
    locationEventsApi.register({
      instance: (street) => Boolean(run && room?.streetEvents && ctx?.data?._awaitStreet?.tsid === street?.tsid),
    });
    // quest-offers-feature asks the engine for custom_code prerequisites.
    engine.questCustomPrereq = (id, prereq) => customPrereq(id, prereq, engine);
    for (const [classTsid, meta] of Object.entries(ROOM_ITEMS)) ensureItem(classTsid, meta);
    const want = String(engine.param('questdemo') || '');
    if (QUEST_ROOMS[want]) {
      demo = { quest: want, mode: engine.param('questautoplay') || '', stage: 'idle' };
      engine.setData('qiStatus', 'idle');
    }
    nextRetryAt = Date.now() + 15_000;
    loadUrReach();
  },

  save() {
    return { ...save, rubeTraded };
  },

  restore(slice) {
    save = normalizeInstanceSave(slice || {});
    rubeTraded = slice?.rubeTraded === true;
    // G887: a last street saved on a dead end (an older build kept Orangian) is repaired here.
    if (save.lastStreet && !ordinaryStreet(save.lastStreet.tsid)) save.lastStreet = null;
    // G904: a run held while away at a party is kept (resumed when the party leads back).
    if (save.away && save.away.questId !== save.questId) save.away = null;
    // A run open at save time was lost with the page: fail it, offer a retry.
    if (save.questId && !save.away) {
      const id = save.questId;
      if (save.memory[id]) delete save.memory[id].started;
      save.retry[id] = Date.now() - 15_000;
      save.memory[id] = { ...(save.memory[id] || {}), failedAt: Date.now(), interrupted: true };
    }
  },

  /** A reload inside a room resumes on the street the player came from. */
  reloadLocation(saved, engine) {
    if (save.away) {
      // G904: at the party with a run held: the party's space while it lives (its way back resumes
      // the room); if it ended meanwhile, back into the room from the street it was entered from.
      if (engine?.query?.('partyTrip', 'inside', engine) === true) return null;
      resumeOnBoot = true;
      const out = liveBack(save.away.returnTo) || strayExit(engine);
      return { tsid: out.tsid, x: out.x, y: out.y };
    }
    const target = reloadTarget(save, saved);
    if (target) {
      save.questId = null;
      save.roomId = null;
      save.returnTo = null;
      // G887: a way back saved on a dead end starts on the way out instead.
      return liveBack(target) || strayExit(engine);
    }
    // G888: a save written in a quest room with no run open stays there; the street's EXIT sign
    // (features/dead-ends-feature.js) leads out (G886 moved you out here).
    return null;
  },

  /**
   * G887: a street that was an instance in the source though the remake keeps it as a plain street
   * (a quest room's, a practice street, a colour level): no Teleportation Point or script there
   * (teleportation-feature unsavable, inc_teleportation.js teleportation_can_set_target 313).
   */
  instanceStreet(tsid, engine) {
    return instanceKind(tsid, engine) || COLOUR_LEVEL_STREETS.includes(gKey(tsid)) ? true : null;
  },

  /** G887: a street with no road out (deadEndStreet), for the puzzle streets' way back. */
  deadEndStreet(tsid, engine) {
    return deadEndStreet(tsid, engine) ? true : null;
  },

  /**
   * G887: the way out of a dead end for other features (puzzles-feature, dead-ends-feature):
   * `prefer` (where you came in) unless it is a dead end itself, else the stray's way out.
   */
  safeWayOut(engine, { prefer = null, allowHome = true } = {}) {
    const raw = liveBack(prefer);
    const back = raw && (allowHome || raw.tsid !== HOME_STREET_TSID) ? raw : null;
    return back ? { tsid: back.tsid, x: back.x, y: back.y } : strayExit(engine, { allowHome });
  },

  /**
   * G888: a quest room's run (or one starting, a QA demo about to start its room) owns the way out
   * of its street: no dead-end exit shows (features/dead-ends-feature.js deadEndActive).
   */
  deadEndRun() {
    if (run || entering || save.away) return 'quest-room';
    return demo.quest && (demo.stage === 'idle' || demo.stage === 'starting') ? 'quest-room' : null;
  },

  holdQuestOffers() {
    return run || entering || save.away ? true : null;
  },

  /**
   * #2185 (W415): hold Level-Up and project-complete modals while the player is actively inside
   * a quest instance room (e.g. Rainbow Run, Top of the Tree, Word Up, Rube's Yard, puzzle rooms)
   * until the run is solved, expired, left, held for a party trip, or showing its own in-room
   * turn-in reward screen. Returns null when not holding so features.query('holdsScreens', engine)
   * continues checking later features.
   */
  holdsScreens() {
    if (!run || heldNow() || turningIn > 0) return null;
    if (run.status !== 'active' || ctx?.data?._leaving) return null;
    return true;
  },

  /**
   * #1121: camera-mode-feature: the room's hold keeps Camera Mode (and so a Snap) out of nothing
   * during the run on the room's own street, as Glitch refused Camera Mode only on no_camera_mode
   * streets (TSFrontController.as 2065-2078). Not while arriving or leaving, not while the run is
   * held, and not in Vision Quest, which runs its own camera. The Camera's "Go there!" still refuses
   * in a quest room (travelGate below; snaps-feature travelGateOk).
   */
  cameraHoldAllowed(engine) {
    if (!run || !room || !ctx || entering || heldNow() || run.status === 'left') return null;
    if (room.id === 'vision_quest' || engine?.instanceHold !== QUEST_INSTANCES_FEATURE_ID) return null;
    if (ctx.data?._awaitStreet || ctx.data?._leaving) return null;
    return true;
  },

  /** Vision Quest's viewfinder answers C itself (quest-rooms/vision-quest.js): Camera Mode stays quiet there (#1121 review). */
  roomOwnsCameraKey() {
    return run && room?.id === 'vision_quest' ? true : null;
  },

  /** #2275: allow touch/menu Camera Mode to toggle Vision Quest's own viewfinder without a hardware keyboard. */
  toggleRoomCamera(engine) {
    if (!run || !ctx || typeof room?.toggleCamera !== 'function') return null;
    return room.toggleCamera(ctx);
  },

  /** players/player.js 866-873: a new day waits while you are in Esquibeth's waterfalls. */
  holdNewDay() {
    return run && String(run.questId || '').startsWith('last_pilgrimage_of_esquibeth') ? true : null;
  },

  travelGate(tsid, engine, meta = {}) {
    // A teleport may leave (features/teleportation-feature.js land runs questRoomLeave with `to`).
    if (!run || heldNow() || meta?.bypass || meta?.leavesQuestRoom) return null;
    if (run.status === 'solved' && room?.noAutoReturn) return { ok: false, msg: room.doneTravelText || room.travelText || 'You must find your own way back.' };
    return { ok: false, msg: room?.travelText || "You can't travel from here. Use Leave to go back." };
  },

  /** #1950 / #2129: refuse UI Teleport Home while an active unheld quest room runs (returns { ok: false, msg } per game.js homeTripBlock). */
  homeTripGate() {
    if (!run || heldNow()) return null;
    return { ok: false, msg: room?.travelText || "You can't teleport home from here. Use Leave to go back." };
  },

  /** #1950 / #2129: leaving a stray/unheld quest-instance or dead-end street for home keeps a safe Ur street as return location. */
  placeReturnTo(engine) {
    const here = gKey(engine?.streetTsid);
    if (!here || engine?.homeContext?.().inHome) return null;
    if (!instanceKind(here, engine) && !deadEndStreet(here, engine)) return null;
    const to = questInstancesFeature.safeWayOut(engine, { allowHome: false });
    return to?.tsid && gKey(to.tsid) !== here ? { tsid: to.tsid, x: to.x, y: to.y } : null;
  },

  /** #1950 / #2129: heal any already-saved home returnLocation pointing into a quest instance or dead-end street. */
  homeReturnTo(back, engine) {
    const tsid = gKey(back?.tsid);
    if (!tsid || (!instanceKind(tsid, engine) && !deadEndStreet(tsid, engine))) return null;
    const to = questInstancesFeature.safeWayOut(engine, { allowHome: false });
    return to?.tsid && gKey(to.tsid) !== tsid ? { tsid: to.tsid, x: to.x, y: to.y } : null;
  },

  /**
   * G904: the party teleporter's contract (party-spaces-feature). 'plan': a run open here is held
   * ({ kind: 'hold' }); 'depart': hold it and answer the way back; 'resume' (with the party's
   * returnTo): back into the room. null for anything else.
   */
  partyTrip(action, engine, back) {
    if (action === 'plan') {
      if (!run || !room || entering || heldNow() || ctx?.data?._leaving) return null;
      return run.status === 'active' || run.status === 'solved' ? { kind: 'hold', label: room.title || '' } : null;
    }
    if (action === 'depart') return run && room && ctx && !heldNow() ? departForParty(engine) : null;
    if (action === 'resume') return back?.hold === QUEST_INSTANCES_FEATURE_ID ? resumeFromParty(engine) : null;
    return null;
  },

  /**
   * The open quest room, for /stuck and teleporting (features/slash-commands-feature.js,
   * teleportation-feature.js), else null. G886: a quest room with no run open answers too
   * (`stray`, nothing to fail), so /stuck and the Menu's I'm stuck take you out of it.
   */
  questRoomHere(engine) {
    if (run && heldNow()) return null;
    if (run) return { title: room?.title || '', solved: run.status === 'solved' };
    const stray = strayRoom(engine);
    return stray ? { title: stray.title, solved: true, stray: true } : null;
  },

  /**
   * #2161, for features/quoin-focus-feature.js: 'all' in a room whose goal is its quoins (js/quoin-focus.js
   * EVERY_QUOIN_ROOMS), 'kinds' in any other quest room, else null. engine.questInstanceHere can't say: a room
   * drawn as a scene holds no instance (buildStage), so it read as a Paradise and no kind was ever left there.
   */
  questRoomQuoins() {
    if (!run || heldNow()) return null;
    return Object.hasOwn(EVERY_QUOIN_ROOMS, run.roomId) ? 'all' : 'kinds';
  },

  /**
   * Leave the open quest room as its Leave button does (an unfinished quest fails, or keeps
   * its room's own hook). `to`: a teleport's target, entered instead of the way back
   * (inc_teleportation.js teleportation_teleport 362-366, instances_left no_auto_return).
   * Answers the leave's promise, or null with no room open.
   */
  questRoomLeave(engine, opts = {}) {
    if (run && heldNow()) return null;
    if (run) return leaveInstance(engine, opts);
    return strayRoom(engine) ? leaveStray(engine, opts) : null;
  },

  /** Street-based rooms keep only what the room spawns (no fallback animals). */
  ecologyOverride(street) {
    const wait = ctx?.data?._awaitStreet;
    if (!run || !wait || !street || street.tsid !== wait.tsid) return null;
    return { label: room?.title || street.label, sourceTsid: street.tsid, counts: {}, empty: true };
  },

  prepareStreet(street) {
    const wait = ctx?.data?._awaitStreet;
    if (!run || !wait || !street || street.tsid !== wait.tsid) return;
    const label = room?.stageLabel?.(wait.stage, ctx) || room?.title;
    if (label) street.label = label;
    // G363: a street-based room is an instance copy too: no hub line (location.js 3311).
    street.hubName = '';
  },

  /**
   * A quest room on an imported street (De-Embiggenify's chair climb, tuned with its own jump)
   * was laid out for the classic jump, as the scene rooms were: a player without High
   * Jumper II jumps at x1 in it (imagination-feature classicJumpPlace).
   */
  classicJumpPlace() {
    return run && !heldNow() ? true : null;
  },

  /**
   * A room with its own pc_scale (room.pcScale): the avatar's collision height, head collider, hit box and ladder
   * reach shrink with its drawing, as location-events-feature does for a street's pc_scale. A room that only calls
   * ctx.scalePlayer (Mr. Block's Playroom) keeps the full-size body.
   */
  avatarBodyScale(engine) {
    if (!run || heldNow() || !ctx?.data?._pcScale) return null;
    const base = ctx.data._scale?.base;
    const p = engine?.player;
    if (!base || !p?.baseScale) return null;
    const s = p.baseScale / base;
    return Math.abs(s - 1) > 0.001 ? s : null;
  },

  physics(engine) {
    if (!run || heldNow()) return null;
    const own = room?.physics?.(ctx) || null;
    // A room built as a scene was laid out for the remake's old 105 px jump (REMAKE_ROOM_PHYSICS);
    // a room on an imported street moves as the client did, like every street, and so does a room laid out from players'
    // pictures at the client's own scale (`clientJump: true`, tools/room-pieces).
    if (room?.clientJump) return own;
    if (!ctx?.data?._sceneTsid || engine?.sceneTsid !== ctx.data._sceneTsid || !engine.inScene?.()) return own;
    return {
      ...(own || {}),
      jump: (own?.jump ?? 1) * REMAKE_ROOM_PHYSICS.jump,
      gravity: (own?.gravity ?? 1) * REMAKE_ROOM_PHYSICS.gravity,
      airFriction: REMAKE_ROOM_PHYSICS.airFriction,
    };
  },

  onStreetEnter(street, engine) {
    buildChrome(engine);
    // #1106: a held item's room is ready before its pack card first asks for its verbs.
    for (const [cls, roomId] of Object.entries(HELD_ITEM_ROOMS)) if ((Number(engine.inv?.[cls]) || 0) > 0 && !loaded.has(roomId)) loadRoom(roomId);
    if (run && heldNow() && !ctx?.data?._awaitStreet) {
      // G904: away at a party: the run waits, held (no Ticket 41 drop).
    } else if (run && ctx && !entering && !ctx.data._awaitStreet && ctx.data._sceneTsid && street?.tsid !== ctx.data._sceneTsid) {
      // Ticket 41: a street load replaced this run's scene (a trip already under way when it
      // started). Nothing of the room is left on screen: end the run without failing the quest.
      dropReplacedRun(engine);
    } else if (run && ctx?.data?._awaitStreet && street?.tsid) {
      const wait = ctx.data._awaitStreet;
      delete ctx.data._awaitStreet;
      room.enter?.(ctx, wait.stage, street);
      renderHud(engine, true);
    } else if (!run) {
      if (hud) hud.bar.hidden = true;
      // G888: a quest room with no run open is never your last ordinary street (noteStreet skips
      // dead ends); its EXIT sign leads out (features/dead-ends-feature.js).
      if (!strayRoom(engine)) noteStreet(engine, street);
      for (const def of activeWorldRooms(engine)) def.world.onStreetEnter?.(worldContext(engine), street);
    }
    handleDemo(engine);
    publish(engine, true);
  },

  onStreetClear(engine) {
    // G904: a held room keeps its parked things (cleared already for a street room).
    if (run && ctx && !away) {
      room?.clear?.(ctx);
      ctx.targets = [];
      ctx.sprites = [];
    }
    if (worldCtx) {
      for (const def of loaded.values()) def?.world?.onStreetClear?.(worldCtx);
      worldCtx.targets = [];
      worldCtx.sprites = [];
    }
  },

  onEvent(counter, amount, engine) {
    if (String(counter).startsWith('rube_trades:') && !rubeTraded) {
      rubeTraded = true;
      engine.save();
    }
    if (!run) for (const def of activeWorldRooms(engine)) def.world.onEvent?.(worldContext(engine), counter, amount);
    else room?.onEvent?.(ctx, counter, amount);
  },

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    handleDemo(engine);
    if (resumeOnBoot && !entering && !run) {
      resumeOnBoot = false;
      resumeHeldSave(engine);
    }
    if (run && heldNow()) {
      publish(engine);
      return;
    }
    if (run && room && ctx && !entering) {
      const { expired } = stepQuestInstance(run, now);
      if (expired) {
        room.onExpire?.(ctx);
        engine.toast(room.expireText || 'Time is up!', 2600);
        leaveInstance(engine);
        return;
      }
      if (!ctx.data._awaitStreet) {
        if (ctx.data._focusQuoins?.length) {
          for (const q of ctx.data._focusQuoins) {
            if (q.spr && !q.spr.destroyed && q.spr.parent) engine.query?.('quoinTint', q.spr, q.type, engine);
          }
        }
        room.tick?.(ctx, dtMs, now);
        if (run && ctx) maybeAskStuck(engine, now);
      }
      renderHud(engine);
      publish(engine);
      return;
    }
    if (!run && !entering && !save.away) {
      tickStray(engine);
      for (const def of activeWorldRooms(engine)) def.world.onTick?.(worldContext(engine), dtMs, now);
      settleRetries(engine);
      maybeStartAccepted(engine, now);
      maybeOfferRetry(engine, now);
    }
    publish(engine);
  },

  verbsFor(target, engine) {
    if (run && room?.verbs && target.qiRoom === room.id) return room.verbs(ctx, target) || [];
    const def = loaded.get(target.qiRoom);
    if (def?.world?.verbs) return def.world.verbs(worldContext(engine), target) || [];
    return null;
  },

  runVerb(target, verbId, engine) {
    if (run && room?.runVerb && target.qiRoom === room.id) return room.runVerb(ctx, target, verbId) === true;
    const def = loaded.get(target.qiRoom);
    if (def?.world?.runVerb) return def.world.runVerb(worldContext(engine), target, verbId) === true;
    return false;
  },

  /** game.js worldPress: the room shown may take a press at a spot (world px) itself; null leaves it to the street. */
  roomPress(at, engine) {
    return run && room?.press?.(ctx, at) === true ? true : null;
  },

  /** World rooms may take over another feature's target (a subway door while a quest needs it). */
  verbOverride(target, engine) {
    if (run || entering) return null;
    for (const def of activeWorldRooms(engine)) {
      const verbs = def.world.verbOverride?.(worldContext(engine), target);
      if (verbs) return verbs;
    }
    return null;
  },

  runVerbOverride(target, verbId, engine) {
    if (run || entering) return null;
    for (const def of activeWorldRooms(engine)) {
      if (def.world.runVerbOverride?.(worldContext(engine), target, verbId) === true) return true;
    }
    return null;
  },

  packVerbs(classTsid, engine) {
    const out = [];
    if (REMINISCE_ITEMS[classTsid]) {
      const offers = npcQuestOffers(engine.questState, REMINISCE_ITEMS[classTsid], engine.pc, questCtx(engine))
        .offered.filter((card) => QUEST_ROOMS[card.classTsid] && isBuiltRoom(QUEST_ROOMS[card.classTsid]));
      out.push({
        id: 'reminisce',
        label: 'Reminisce',
        primary: true,
        enabled: offers.length > 0 && !run,
        reason: run ? 'Not here.' : offers.length ? '' : 'Nothing to reminisce about right now.',
        tooltip: 'Relive a puzzle you have solved',
      });
    }
    for (const def of itemRooms(engine, classTsid)) {
      for (const verb of def.itemVerbs(worldContext(engine), classTsid) || []) out.push(verb);
    }
    if (!run) {
      for (const def of packWorldRooms(engine, classTsid)) {
        for (const verb of def.world.packVerbs?.(worldContext(engine), classTsid) || []) out.push(verb);
      }
    }
    return out;
  },

  runPackVerb(classTsid, verbId, engine) {
    if (REMINISCE_ITEMS[classTsid] && verbId === 'reminisce') {
      openReminisce(engine, classTsid);
      return true;
    }
    for (const def of itemRooms(engine, classTsid)) {
      if (def.runItemVerb?.(worldContext(engine), classTsid, verbId) === true) return true;
    }
    for (const def of packWorldRooms(engine, classTsid)) {
      if (def.world.runPackVerb?.(worldContext(engine), classTsid, verbId) === true) return true;
    }
    return false;
  },

  /**
   * A quest's memory row for another feature (engine.query): player-verbs-mp's Conch Play for
   * (#847) reads conchBlown and keeps the listener's conchHeard in the row the Play uses
   * (items/conch.js: one conch_heard). Null when there is none, unless opts.create.
   */
  questMemory(questId, engine, opts = {}) {
    const id = String(questId || '');
    if (!id || !save?.memory) return null;
    return opts?.create ? (save.memory[id] ||= {}) : save.memory[id] || null;
  },

  // G313: no map card. The source's map (HubMapDialog) has no list of quest places to go back to;
  // a failed room is restarted from the quest log (Try again) or offered again by its giver.

  /** Tests / QA. */
  _state() {
    return { run, room: room?.id || null, save, demo };
  },
  /** Tests: a room's ctx.memory row. */
  _roomMemory: (roomId, key) => roomMemory(roomId, key),
};

/**
 * Rooms that own pack verbs for an item class whether or not a quest is
 * running (the Conch's Play and Blow): the rooms of the quests that item
 * offers (offerTriggers npc), loaded on first use, with `itemVerbs`.
 */
function itemRooms(engine, classTsid) {
  if (!REMINISCE_ITEMS[classTsid]) return [];
  const out = [];
  const seen = new Set();
  for (const [questId, roomId] of Object.entries(QUEST_ROOMS)) {
    if (seen.has(roomId)) continue;
    const triggers = questDef(questId)?.offerTriggers || [];
    if (!triggers.some((t) => t?.type === 'npc' && t.npc === classTsid)) continue;
    seen.add(roomId);
    const def = loaded.get(roomId);
    if (def === undefined) loadRoom(roomId);
    else if (def?.itemVerbs && (def.itemClasses || []).includes(classTsid)) out.push(def);
  }
  return out;
}

function openReminisce(engine, itemClass) {
  const offers = npcQuestOffers(engine.questState, REMINISCE_ITEMS[itemClass], engine.pc, questCtx(engine))
    .offered.filter((card) => QUEST_ROOMS[card.classTsid] && isBuiltRoom(QUEST_ROOMS[card.classTsid]));
  if (!offers.length) return;
  const card = offers[0];
  const pick = offers.length > 1
    ? converse(engine, {
        title: 'Reminisce',
        kicker: itemClass === 'conch' ? 'Conch' : 'Play Cube',
        text: 'Which memory?',
        choices: [...offers.map((o) => ({ label: o.title, value: o.classTsid })), { label: 'Never mind', value: '', cancel: true }],
      })
    : Promise.resolve(card.classTsid);
  pick.then((id) => {
    const chosen = offers.find((o) => o.classTsid === id);
    if (!chosen) return;
    converse(engine, {
      title: chosen.title,
      kicker: itemClass === 'conch' ? 'Conch' : 'Play Cube',
      beats: chosen.beats,
      choices: [
        { label: chosen.acceptLabel || "Ok, I'll do it!", value: 'yes' },
        { label: 'Not right now', value: 'no', cancel: true },
      ],
    }).then((answer) => {
      if (answer !== 'yes') return;
      const result = acceptOffer(engine.questState, chosen.classTsid, questCtx(engine));
      if (!result.ok) return;
      engine.pushActivity(`New quest: ${chosen.title}`);
      engine.save();
    });
  });
}

/** Exposed for rooms that hand out a follow-up quest in place (an NPC offer). */
export async function offerInRoom(engine, questId, { kicker = '', ask = converse } = {}) {
  const def = questDef(questId);
  if (!def) return false;
  // #1051: the offer goes in the log now, before the dialog (Glitch's quests_offer startQuest()ed it on
  // the server): a reload or a party trip that closes the dialog unanswered leaves it there.
  const held = holdChainOffer(engine.questState, questId);
  if (held.ok && held.kind !== 'held') engine.save();
  const answer = await ask(engine, {
    title: def.title,
    kicker,
    text: def.offer || def.desc,
    // #83: Zzybzfrx's parts 2 and 3 move you on accept (tower_quest_part2.js onAccepted).
    note: questMoveNote(def),
    choices: [
      { label: def.acceptLabel || "Ok, I'll do it!", value: 'yes' },
      { label: def.declineLabel || 'Not right now', value: 'no', cancel: true },
    ],
  });
  if (answer !== 'yes') {
    // #607: "Not right now" on a quest you start yourself (Carry That Weight II) puts it in the log
    // with Try it, as a familiar offer does (G229, putOffOffer), so its room can still be reached.
    // #1051: any other offer made here stays under Offered (held above), its giver being in the room.
    if (answer === 'no' && offerCanWait(def) && putOffOffer(engine.questState, questId).ok) {
      engine.pushActivity(`“${def.title}” is in your quest log, not started yet. Choose Try it there when you are ready.`);
    } else if (answer === 'no' && held.ok) {
      engine.pushActivity(`“${def.title}” waits in your quest log under Offered. Choose it there when you are ready.`);
    }
    engine.save();
    return false;
  }
  const result = acceptOffer(engine.questState, questId, questCtx(engine));
  if (result.ok) {
    (save.memory[questId] ||= {}).started = Date.now();
    engine.pushActivity(`New quest: ${def.title}`);
    engine.save();
  }
  return result.ok;
}

export { converse as questRoomConverse };

/** Closes the conversation up now (its promise answers null): a room left mid-talk takes its talk with it. */
export function closeQuestRoomConverse() {
  if (!dialogOpen()) return false;
  dialog.resolve?.(null);
  return true;
}
