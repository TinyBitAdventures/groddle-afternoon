/**
 * Make It Yours: a short quest of our own that teaches Decorate and Furniture storage (ours; Austin 2026-12-19,
 * Explainer dec-19-quests-for-finished-features call 3, A). Rules only: no Pixi, no DOM.
 *
 * Why: players keep asking where their furniture went, how to set out a piece from storage, how to put a trophy on
 * show and where the Decorate switches are (report ledger #687 #730 #747 #919 #1017 #1236 #1305 #1529 #1533 #1534
 * #1540). Glitch never taught Decoration Mode with a quest. Its nearest is quests/build_a_tower.js (GSJS, CC0): a
 * home quest the Magic Rock hands out (magic_rock.js onCreate setAvailableQuests) and ends at (end_npcs
 * magic_rock), in the rock's own "kid" voice (magic_rock.js 351, 567: "Sorry kid", "Good work, kid").
 *
 * Who offers it: the Magic Rock at home (features/make-it-yours-feature.js), not the familiar. In Glitch every home
 * lesson came from the rock (its How To verbs: Change Style, Expand, Cultivate; build_a_tower), and the rock is
 * only_visible_to the owner (inc_homes.js homes_demo_backyard 2349-2358), so the offer comes only in a home of your
 * own, while you stand in it: "owns a home and has been in it" with nothing more to check.
 *
 * The steps (each the event the hooks pass to engine.achievement, quest-offers.js eventCounters):
 *  1. Open Decorate (homes-feature setMode).
 *  2. Set out a piece from Furniture storage (homes-feature placeAtPointer, placeFurniture from 'storage').
 *  3. Move a piece (placeAtPointer with moveId, or a swap).
 *  4. Flip a piece (runFurnitureAction 'flip').
 *  5. Give a piece a new style: Upgrade or Change style (saveFurnitureUpgrade, the saved style, never a preview).
 *  6. Put something away: Pick up a piece (it goes back into storage), or put a trophy in a trophy case (a trophy
 *     dropped on the case, homes-feature fillCase, or the case's Open, home-storage-feature openTrophyCase).
 *     A new homeowner has no trophy and no trophy case (homes-catalog.js FURNITURE_STARTER_KIT; cases come with
 *     an apartment, a Quarter lot or the Make panel), so Pick up is the way every player has; the trophy is the
 *     other way, for those who have one (#919, #1017).
 * A new homeowner can do all six: the starter kit leaves a Room, Tabletop and Wall Decoration in storage
 * (home-decor.js arrangeStarterRoom), every starter piece flips, and each has free styles.
 *
 * What counts (makeItYoursCounts): only in a home of your own (homeContext inHome and owned), never in a practice
 * copy (practice-mode.js: the Housing Style Showroom, a house file, a level-up preview, the climb lab) and never
 * in the Showroom. Group Halls decorate through their own panel (group-hall-social-feature), not here. The
 * hooks fire only on a change the game made (result.ok), so a refused drop, a style previewed and not saved, or
 * a swatch hovered counts nothing. Each step is one flag, the quest is not repeatable: acceptOffer refuses a done
 * one and turnInQuest pays only an active one, so the reward comes once. Rewards are iMG, mood and energy (no
 * currants or items: the site's ledger credits those only for the quests in its economy table).
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=91b002a5';

export const MAKE_IT_YOURS_QUEST = 'make_it_yours';
export const MAKE_IT_YOURS_IDS = Object.freeze([MAKE_IT_YOURS_QUEST]);

/** The events the hooks pass to engine.achievement; each is its step's flag (quest-offers eventCounters). */
export const MAKE_IT_YOURS_EVENTS = Object.freeze({
  decorate: 'makeityours_decorate',
  setOut: 'makeityours_set_out',
  moved: 'makeityours_moved',
  flipped: 'makeityours_flipped',
  styled: 'makeityours_styled',
  putAway: 'makeityours_put_away',
});

const step = (id, name, classId, desc) => Object.freeze({ id, type: 'flag', name, num: 1, classId, desc });

export const MAKE_IT_YOURS_DEF = Object.freeze({
  classTsid: MAKE_IT_YOURS_QUEST,
  title: 'Make It Yours',
  desc: 'Open Decorate in your house. Set out a piece from Furniture storage, move a piece, flip one and give one a new style. Then put something away: Pick up a piece and it goes back in storage, or drop a trophy on your trophy case.',
  offer: 'Psst. Kid. Down here. Yeah, the rock.<split butt_txt="Rocks talk?" />This one does. Nice house! It looks exactly like everybody else\'s house.<split butt_txt="Hey!" />So let\'s fix that. Click Decorate. Everything you own and have not set out waits in Furniture storage, in the Furniture tab. Nothing is ever lost in there.<split butt_txt="Then what?" />Set a piece out. Drag one somewhere better. Flip one around. Pick one and choose Upgrade or Change style: lots of styles are free. Then put something away. Pick up sends a piece back to storage, and a trophy dropped on a trophy case goes on show.',
  acceptLabel: 'Let\'s decorate!',
  completion: 'Now THAT looks like somebody lives here. Decorate changes things, Furniture storage keeps what you are not using, and it is all still yours. Good work, kid.',
  requirements: Object.freeze([
    step('miy1', MAKE_IT_YOURS_EVENTS.decorate, 'magic_rock', 'Open Decorate in your house'),
    step('miy2', MAKE_IT_YOURS_EVENTS.setOut, 'furniture_roomdeco', 'Set out a piece from Furniture storage'),
    step('miy3', MAKE_IT_YOURS_EVENTS.moved, 'furniture_chair', 'Move a piece somewhere new'),
    step('miy4', MAKE_IT_YOURS_EVENTS.flipped, 'furniture_chair', 'Flip a piece'),
    step('miy5', MAKE_IT_YOURS_EVENTS.styled, 'furniture_tabledeco', 'Give a piece a new style'),
    step('miy6', MAKE_IT_YOURS_EVENTS.putAway, 'bag_trophycase_ok', 'Pick up a piece, or put a trophy in a trophy case'),
  ]),
  rewards: Object.freeze({ xp: 100, mood: 25, energy: 25 }),
  prereqQuests: Object.freeze([]),
  isJob: false,
  autoComplete: false,
  isRepeatable: false,
  isEmergency: false,
  isMultiplayer: false,
  hideQuestlog: false,
  familiarTurnin: false,
  silentComplete: false,
  showAlert: false,
  prerequisites: Object.freeze([]),
  endNpcs: Object.freeze([]),
  locations: Object.freeze([]),
  instanced: false,
  needsStart: false,
  hasCanOffer: false,
  offerTriggers: Object.freeze([]),
  solo: true,
  // The familiar never offers it (quest-offers.js eligibleTrigger): the Magic Rock does.
  custom: true,
  ours: true,
  offerNote: 'ours (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock offers it in your own house',
});

/** Merge the quest into the quest catalog (js/content-catalogs.js), leaving quests.json Tiny Speck's. */
export function withMakeItYoursQuest(catalog) {
  if (!catalog || typeof catalog !== 'object' || catalog[MAKE_IT_YOURS_QUEST]) return catalog;
  return { ...catalog, [MAKE_IT_YOURS_QUEST]: JSON.parse(JSON.stringify(MAKE_IT_YOURS_DEF)) };
}

/**
 * PURE: may a decorate action count here? Only in a home of your own (`home` is engine.homeContext()), never in a
 * practice copy or the Housing Style Showroom.
 */
export function makeItYoursCounts(home, { practice = false, showroom = false } = {}) {
  if (practice || showroom) return false;
  return Boolean(home && home.inHome === true && home.owned === true);
}

/** PURE: is the quest running (in the log, not done)? */
export function makeItYoursActive(questState) {
  return Boolean(questState?.active?.[MAKE_IT_YOURS_QUEST]) && !(questState.completed || []).includes(MAKE_IT_YOURS_QUEST);
}

/**
 * PURE: the quest to offer now, or null. Only in your own house (`home.place` 'house': where the rock stands), never
 * in a practice copy, once its date has come (js/quest-schedule.js), and never again once taken or done.
 */
export function makeItYoursToOffer(questState, { home = null, practice = false, showroom = false, now = questScheduleNow() } = {}) {
  if (!questState || !makeItYoursCounts(home, { practice, showroom })) return null;
  if (home.place && home.place !== 'house') return null;
  if (questState.active?.[MAKE_IT_YOURS_QUEST]) return null;
  if ((questState.completed || []).includes(MAKE_IT_YOURS_QUEST)) return null;
  // Austin 2026-12-19 (js/quest-schedule.js): new quests open a week or so apart.
  return questScheduledOpen(MAKE_IT_YOURS_QUEST, now) ? MAKE_IT_YOURS_QUEST : null;
}

/** Whether this page is a practice copy (practice-mode.js sets it before any module loads). */
export function inPracticeCopy(scope = globalThis) {
  return scope?.groddlePractice === true;
}

/**
 * A step happened (the hooks call this after a change the game made). Counted only while the quest runs, in a
 * home of your own, outside practice copies and the Showroom. Returns whether it was passed on.
 */
export function makeItYoursStep(engine, name, { showroom = false } = {}) {
  if (!Object.values(MAKE_IT_YOURS_EVENTS).includes(name)) return false;
  if (!makeItYoursActive(engine?.questState)) return false;
  if (!makeItYoursCounts(engine.homeContext?.(), { practice: inPracticeCopy(), showroom })) return false;
  engine.achievement?.(name, 1);
  return true;
}
