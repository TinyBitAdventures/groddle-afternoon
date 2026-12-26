/**
 * Breezy, EZ Cookin' (quests/ezcooking_1.js) on its practice street, rebuilt from players'
 * full-street snaps (js/practice-streets.js, register row G682).
 *
 * Source
 * - ezcooking_1.js: offered when EZ Cooking I is learnt (inc_skills.js 1491-1504 quests_offer
 *   (..., true)); onStarted teleportToLocationDelayed(newxp_locations.ezcooking_1, 123, -958);
 *   one requirement, the flag finish_ezcooking "Do it all!"; rewards 150 iMG, 50 currants,
 *   25 energy, 15 Pot favor; onComplete_custom offers ezcooking_make_level1_recipes.
 * - locations/skillquest_ezc_v2.js: reset() puts the food on the counters (location_targets
 *   food_1_1 .. food_3_3 with special_items); the flamingo pops in at 370,-93, says
 *   "Ah, EZ Cooking. Let's get started!" (button "Aiight") and flies off to 3304,-110. The
 *   Knife & Board waits on its table (items_added knife_and_board clears area0). The hint signs
 *   the boxes showed (knifesign, top1-3) were the lost street's decos: their words are lost.
 * - The "Do it all!" flag was the exit's box (as box_7 on the archived Light Green Thumb street).
 * The tutorial's own EZ Cooking pick (magic_rock.js 662-665: quests_give_finished, then the
 * same street) walks this street from features/newxp-feature.js, not from this room.
 * - #1607: the food is put out once. playerEnterCallback calls reset() (removeItems, then
 *   createItemStack) only on a first entry; coming back after leaving resumes the event script
 *   (pc.newxp_step, set by playerExitCallback) and makes nothing again. So what a run took stays
 *   taken through Leave and Try again (ctx.memory 'taken': row id -> count taken), and a stack
 *   a full pack left lying is still there, at what it had left.
 * - The quest needs only the "Do it all!" flag, set by walking into the exit's box (location.js
 *   hitBox quest:flag:), so it completes with nothing picked up, as Glitch's did.
 * - Live chat 2026-12-19: the objective line now says what the food is for, in place of the street's
 *   lost hint signs (knifesign, top1..top3, top1_2 until a Lazy Salad is made): js/practice-streets.js
 *   ezCookinHint. Still a hint only; the EXIT completes the quest whatever was made.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&questdemo=ezcooking_1 (&questautoplay=1).
 * Canvas data: ezcFlamingo, ezcTaken (ids picked up), ezcKnife.
 */

import {
  EZ_COOKIN_FLOOR_Y,
  EZ_COOKIN_TSID,
  EZ_FINISH_BOX,
  EZ_FLAMINGO_AWAY,
  EZ_FOOD,
  EZ_KNIFE_AND_BOARD,
  PRACTICE_FLAMINGO,
  PRACTICE_START,
  ezCookinHint,
  practiceScreen,
} from '../practice-streets.js?v=35465121';
import { addFlamingo, addPickup, clearDialogs, pickupVerbs, takePickup, taken, tickExit, tickFlamingo } from './practice-kit.js?v=5ab9886b';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';

export const QUEST = 'ezcooking_1';
export const FLAG = 'finish_ezcooking';
/** skillquest_ezc_v2.js flamingo_1_talk3. */
export const HELLO = Object.freeze([Object.freeze({ text: 'Ah, EZ Cooking. Let\'s get started!', reply: 'Aiight', head: 'tall' })]);
/** The room's save row: how many of each pickup row earlier runs took. */
export const TAKEN_KEY = 'taken';
/** The room's save row for what was made here: { salad: true } once a Lazy Salad lands in the pack. */
export const MADE_KEY = 'made';
const PICKUPS = Object.freeze([
  Object.freeze({ row: Object.freeze({ ...EZ_KNIFE_AND_BOARD, label: 'Knife & Board' }), scale: 0.62 }),
  ...EZ_FOOD.map((row) => Object.freeze({ row, scale: 0.5 })),
]);

/** What is left of a row after earlier runs (0: all taken). */
export function leftOf(took, row) {
  return Math.max(0, row.count - Math.max(0, Math.floor(Number(took?.[row.id]) || 0)));
}

/** A pick up: into the pack, and what it took kept in the room's save row. */
function take(ctx, id) {
  const pick = ctx.data.pickups?.[id];
  if (!pick || pick.taken) return false;
  const before = pick.row.count;
  if (!takePickup(ctx, id)) return false;
  const got = pick.taken ? before : before - pick.row.count;
  const took = ctx.memory(TAKEN_KEY);
  took[id] = (Math.floor(Number(took[id]) || 0)) + got;
  ctx.engine?.save?.();
  return true;
}

const finishBox = () => {
  const p = practiceScreen(EZ_COOKIN_TSID, EZ_FINISH_BOX.x, EZ_FINISH_BOX.y);
  return { ...EZ_FINISH_BOX, x: p.x, y: p.y };
};

export const room = {
  id: 'ez_cookin',
  title: "Breezy, EZ Cookin'",
  kicker: 'Skill Quests',
  icon: 'assets/sprites/icons/knife_and_board.webp',
  theme: 'memory',
  hubName: 'Skill Quests',
  // teleportToLocationDelayed: no instance clock and no exit delay.
  durationMs: 0,
  leaveText: 'Leave the practice street? You can come back with Try again.',
  travelText: 'Finish practising first: the EXIT is at the right.',

  street() {
    const p = practiceScreen(EZ_COOKIN_TSID, PRACTICE_START.x, PRACTICE_START.y);
    return { tsid: EZ_COOKIN_TSID, x: p.x, y: p.y };
  },

  enter(ctx) {
    ctx.data.pickups = {};
    addFlamingo(ctx, EZ_COOKIN_TSID, PRACTICE_FLAMINGO);
    // items_added lazy_salad (skillquest_ezc_v2.js 160-162): a salad made here, over what the pack held already.
    ctx.data.saladsBefore = Number(ctx.count?.('lazy_salad')) || 0;
    const took = ctx.memory(TAKEN_KEY);
    for (const { row, scale } of PICKUPS) {
      const left = leftOf(took, row);
      if (left > 0) addPickup(ctx, EZ_COOKIN_TSID, left < row.count ? { ...row, count: left } : row, { scale });
      else ctx.data.pickups[row.id] = { row, target: null, spr: null, taken: true };
    }
  },

  verbs(ctx, target) {
    if (target.practicePickup) return pickupVerbs(ctx, target);
    if (target === ctx.data.flamingoTarget) return [{ id: 'talk_to', label: 'Talk to', enabled: false, tooltip: 'It is about to say something' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.practicePickup && verbId === 'pick_up') return take(ctx, target.practicePickup);
    return false;
  },

  tick(ctx) {
    tickFlamingo(ctx, HELLO, EZ_COOKIN_TSID, EZ_FLAMINGO_AWAY);
    const made = ctx.memory(MADE_KEY);
    if (!made.salad && (Number(ctx.count?.('lazy_salad')) || 0) > ctx.data.saladsBefore) {
      made.salad = true;
      ctx.engine?.save?.();
    }
    tickExit(ctx, finishBox(), FLAG);
  },

  objective(ctx) {
    const food = EZ_FOOD.filter((f) => taken(ctx, f.id)).length;
    // The lost signs' job (js/practice-streets.js ezCookinHint): what each counter's food is for.
    const text = ezCookinHint({ taken: (id) => taken(ctx, id), salad: Boolean(ctx.memory(MADE_KEY).salad) });
    return { text, stats: [['food', `${food}/${EZ_FOOD.length}`]] };
  },

  publish(ctx) {
    ctx.setData('ezcFlamingo', ctx.data.flamingoStep || '');
    ctx.setData('ezcTaken', Object.values(ctx.data.pickups || {}).filter((p) => p.taken).map((p) => p.row.id).join(','));
    ctx.setData('ezcKnife', taken(ctx, EZ_KNIFE_AND_BOARD.id) ? '1' : '0');
  },

  /** G971: the flamingo's hello, every pickup, then the EXIT box. */
  autoplaySteps(ctx, mode) {
    const out = ['hello'];
    if (mode === 'hello') return out;
    out.push(...[EZ_KNIFE_AND_BOARD, ...EZ_FOOD].map((r) => `take:${r.id}`));
    return mode === 'food' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    for (let i = 0; i < 60 && ctx.data.flamingoStep !== 'talk'; i++) await ctx.wait(150);
    await clearDialogs(ctx);
    ctx.step('hello', ctx.data.flamingoStep !== 'wait' && !ctx.dialogOpen());
    if (mode === 'hello') return 'hello';
    for (const row of [EZ_KNIFE_AND_BOARD, ...EZ_FOOD]) {
      take(ctx, row.id);
      ctx.step(`take:${row.id}`, taken(ctx, row.id));
    }
    if (mode === 'food') return 'food';
    const at = practiceScreen(EZ_COOKIN_TSID, EZ_FINISH_BOX.x, EZ_COOKIN_FLOOR_Y - 20);
    ctx.place(at.x, at.y);
    for (let i = 0; i < 40 && runOutcome(run) !== 'complete'; i++) {
      ctx.advanceAward();
      await ctx.wait(300);
    }
    return ctx.step('exit', ctx.data.exiting && runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};
