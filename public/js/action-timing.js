/**
 * Timed world actions inspired by Glitch's commit → animate → reward cadence.
 * Pure state helpers keep timing deterministic for tests and the Pixi ticker.
 */

import { MINING_COSTS } from './mining.js?v=daa5a734';

/**
 * Verbs that only open a window, ask a question or show or say something: no wait, as in Glitch (the
 * client sent the verb as its row was picked, InteractionMenuController.as 976-982, and none of these
 * GameServerJS handlers runs a skill package or a timer first). Every world verb without a durationMs of
 * its own is here, in ACTION_DURATION_MS, in WAY_VERBS or in DEFAULT_VERBS (tests/world-verb-kinds.test.js holds it so).
 */
export const INSTANT_VERBS = new Set([
  'browse', 'talk_to', 'inspect', 'open', 'buy', 'sell',
  // Read or look: notes, a Notice Board, the mail, a Note Pole.
  'read', 'write_on', 'view', 'view_inbox', 'pole_read',
  // Which note? (one note held goes straight on), and the board opens after.
  'add_note', 'post_note', 'pole_post',
  // A window or a question of its own; what it does comes after your answer.
  'admire', 'check_favor', 'construct', 'customize_house', 'donate_to', 'extend', 'furn_buy', 'furn_edit_price', 'furn_set_price',
  'get_visitors', 'house_keys', 'name', 'pole_customize', 'purchase', 'rename', 'report', 'restore', 'set_free', 'sign_edit',
  'stop_random_visitors', 'teach', 'visit',
  // Something said.
  'creature_hello', 'play', 'reminisce', 'talk', 'closet_look',
]);

/**
 * Verbs that do something at once in Glitch and keep the remake's short bar here (DEFAULT_ACTION_MS): a
 * thing taken, turned or given. A new world verb goes in this list, INSTANT_VERBS or WAY_VERBS, or says its durationMs.
 */
export const DEFAULT_VERBS = new Set([
  'butter_up', 'capture', 'celebrate', 'copy', 'cubimal_battle_pickup', 'deliver', 'disperse', 'dragon_pet', 'enjoy', 'flip',
  'furn_dont_sell', 'incubate', 'map_thing_pickup', 'mourn', 'notice', 'party_space_kick', 'pick_up', 'pile_collect',
  'play_crowns', 'play_mayhem', 'pole_pickup', 'pull_string', 'questverb_give_cubimal', 'questverb_slather', 'spin',
  // `*`: one a number (a community map's own verbs).
  'creature_*',
]);

/**
 * Ways in, out and on (a door, a lift's floor, a signpost's arm, a hatch): no wait (Austin 2026-12-26), as in
 * Glitch: a door and a signpost started the move as they were used (TSFrontController.as startInteractionWith
 * 3586-3607, startLocationMove), and doors and lifts whose rows say durationMs 0 already went at once. The bar had also
 * kept a second press from going through twice: wayMustWait does that now (game.js beginVerbAction).
 */
export const WAY_VERBS = new Set([
  'door_go', 'enter', 'enter_house', 'enter_tower', 'exit', 'floor_go', 'go_apartment', 'go_back', 'go_outside',
  'hall_library_enter', 'hall_library_leave', 'hall_room_leave', 'hall_room_lot', 'hall_room_machine', 'house_roof', 'house_roof_in', 'knock',
  'leave', 'leave_house', 'leave_tower', 'model_stairs', 'return_to_world', 'ride', 'sign_quarter', 'tower_roof', 'travel', 'visit_home_street',
  // `*`: one a number, a signpost's arms.
  'sign_go_*',
]);

/** After a way was taken, the next waits this long: the second press of a double click, or a key's repeat, is no second door. */
export const WAY_AGAIN_MS = 700;

/** A visited door's Go inside (js/neighbours-mp.js doorVerbs), as the street it stands on names it. */
const VISIT_WAYS = new Set(['quarter_apt_in', 'quarter_lot_in', 'quarter_model_in', 'treehouse_inside']);

/** PURE: is this verb a way in, out or on? */
export function isWayVerb(verbId) {
  const base = String(verbId || '').split(':')[0];
  return WAY_VERBS.has(base) || VISIT_WAYS.has(base) || (base.startsWith('sign_go_') && base.length > 8);
}

/** PURE: must a way asked for `sinceMs` after the last one was taken be left alone? `moving`: a street change is under way. */
export function wayMustWait({ sinceMs = Infinity, moving = false } = {}) {
  return moving || (sinceMs >= 0 && sinceMs < WAY_AGAIN_MS);
}

export const DEFAULT_ACTION_MS = 800;

/**
 * Things whose every menu row opens a window or answers at once: a cabinet, a Storage Display Box, a
 * trophy case (features/home-storage-feature.js; their sale rows come from another feature). Glitch
 * sent the verb as the row was picked (InteractionMenuController.as, TSFrontController.as doVerb
 * 674-689) and bag_furniture_sdb.js / bag_furniture_cabinet.js play nothing first, so no 800 ms bar.
 */
const INSTANT_CLASSES = new Set(['home_storage']);

export const ACTION_DURATION_MS = Object.freeze({
  pickup: 420,
  pet: 900,
  nibble: 1300,
  feed: 900,
  squeeze: 950,
  massage: 1350,
  milk: 1600,
  sing_to: 1200,
  harvest: 1500,
  'wood_tree:harvest': 4000,
  water: 900,
  water_all: 1450,
  plant: 1100,
  clear: 1050,
  fertilize: 2000,
  // Mining I at the remake's pace (js/mining.js MINING_COSTS, G983: 6 s); a mine verb carries its own rank's time.
  mine: MINING_COSTS.waitMs,
});

const ACTION_GERUNDS = Object.freeze({
  pickup: 'Picking up',
  pet: 'Petting',
  nibble: 'Nibbling',
  feed: 'Feeding',
  squeeze: 'Squeezing',
  massage: 'Massaging',
  milk: 'Milking',
  sing_to: 'Singing to',
  harvest: 'Harvesting',
  water: 'Watering',
  water_all: 'Watering',
  plant: 'Planting',
  clear: 'Clearing',
  fertilize: 'Fertilizing',
  mine: 'Mining',
});

/**
 * @param {string} classId
 * @param {string} verbId
 */
export function actionDurationFor(classId, verbId) {
  const baseVerb = String(verbId || '').split(':')[0];
  if (!baseVerb || INSTANT_VERBS.has(baseVerb) || isWayVerb(baseVerb) || INSTANT_CLASSES.has(classId)) return 0;
  const exact = ACTION_DURATION_MS[`${classId}:${baseVerb}`];
  if (Number.isFinite(exact)) return Math.max(0, exact);
  const generic = ACTION_DURATION_MS[baseVerb];
  return Number.isFinite(generic) ? Math.max(0, generic) : DEFAULT_ACTION_MS;
}

/**
 * @param {string} verbId
 * @param {string} targetLabel
 * @param {string} [fallbackLabel]
 */
export function actionLabelFor(verbId, targetLabel, fallbackLabel = '') {
  const baseVerb = String(verbId || '').split(':')[0];
  const gerund = ACTION_GERUNDS[baseVerb] || fallbackLabel || 'Doing';
  const target = String(targetLabel || '').trim();
  return `${gerund}${target ? ` ${target}` : ''}…`;
}

/**
 * @param {{ classId?: string, verbId: string, verbLabel?: string, targetLabel?: string, durationMs?: number }} input
 */
export function createTimedAction(input) {
  const durationMs = Number.isFinite(input.durationMs)
    ? Math.max(0, Number(input.durationMs))
    : actionDurationFor(input.classId || '', input.verbId);
  return {
    classId: input.classId || '',
    verbId: input.verbId,
    label: actionLabelFor(input.verbId, input.targetLabel || '', input.verbLabel || ''),
    durationMs,
    elapsedMs: 0,
    progress: durationMs > 0 ? 0 : 1,
    status: durationMs > 0 ? 'running' : 'complete',
  };
}

/**
 * Advance without mutating the previous action.
 * @param {ReturnType<typeof createTimedAction>} action
 * @param {number} deltaMs
 */
export function advanceTimedAction(action, deltaMs) {
  if (!action || action.status !== 'running') return action;
  const elapsedMs = Math.min(
    action.durationMs,
    action.elapsedMs + Math.max(0, Number(deltaMs) || 0)
  );
  const progress = action.durationMs > 0 ? elapsedMs / action.durationMs : 1;
  return {
    ...action,
    elapsedMs,
    progress,
    status: progress >= 1 ? 'complete' : 'running',
  };
}

/** @param {ReturnType<typeof createTimedAction>} action */
export function cancelTimedAction(action) {
  if (!action || action.status !== 'running') return action;
  return { ...action, status: 'cancelled' };
}
