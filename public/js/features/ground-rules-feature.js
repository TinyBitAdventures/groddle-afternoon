/**
 * Glitch's own pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the
 * Conch, and the Conch's drop rule (root R64, Austin 2026-12-01; the rules and their sources are
 * js/ground-rules.js). Solo and online alike: a stack of one of these classes on the ground has its
 * Pick up greyed with the reason (decorateVerbs), and no other way up takes it (groundPickupRefused,
 * game.js pickupDroppedWorldItem); the pack's Drop of the Conch is greyed (packDropBlockReason).
 *
 * #1194 (Austin 2026-12-11, cup_of_water.js 193-209): a Cup of Water set down is gone 5 minutes later.
 * The save's own stacks (every street, home, house floor, Tower floor and hall, decor on furniture too)
 * are swept on the first street of a load, which also clears the cups left lying before this shipped,
 * and every few seconds after; a shared cup online is the realtime server's (drops_cups.go), and this
 * page stops drawing it once its time is up (drops-mp's sharedSnoConeMelted takes any stack by id).
 * QA data: cupsGone (how many this page has swept).
 */

import { CONCH_QUEST } from '../conch.js?v=846ffad2';
import { conchDropRule, conchOpenFor, cupOfWaterGone, greyPickup, groundPickupRule, sweepSetDownCups } from '../ground-rules.js?v=d3ba2b0a';
import { groundKey, ownGroundRows, ownGroundState, sharedGroundStacks } from '../ground-stacks.js?v=22792362';

export const GROUND_RULES_FEATURE_ID = 'ground-rules';
const CUP_CHECK_MS = 5000;

let cupCheckAt = 0;
let cupsGone = 0;

/** #1194: every gone cup off the save's ground (redrawn when one lay here) and out of the shared view. */
export function sweepCups(engine, now = Date.now()) {
  const here = groundKey(engine);
  const gone = sweepSetDownCups(ownGroundState(engine), now);
  let shared = 0;
  for (const stack of sharedGroundStacks(engine)) {
    if (cupOfWaterGone(stack, now) && engine.query?.('sharedSnoConeMelted', stack.id, engine) === true) shared += 1;
  }
  if (gone.length) {
    cupsGone += gone.reduce((n, row) => n + row.count, 0);
    engine.setData?.('cupsGone', String(cupsGone));
    if (gone.some((row) => row.tsid === here)) engine.droppedItemsChanged?.();
    else engine.save?.();
  }
  return { gone, shared };
}

/** conch.js conditions: The Last Pilgrimage of Esquibeth done, and the Conch blown (the quest's memory row). */
function conchOpen(engine) {
  const done = (engine?.questState?.completed || []).includes(CONCH_QUEST);
  const blown = Boolean(engine?.query?.('questMemory', CONCH_QUEST, engine)?.conchBlown);
  return conchOpenFor({ done, blown });
}

/** faded_heart.js houses_is_at_home: the player stands at their own home. */
function atHome(engine) {
  const home = engine?.homeContext?.();
  return Boolean(home?.inHome && home?.owned);
}

/**
 * #1623: the stack is this player's own: a row in their own save here (solo, or their locked decor
 * online), a stack marked theirs at their own home (the attic's, one being set on a shelf), or a
 * shared stack they dropped.
 */
function ownStack(target, engine) {
  const id = target?.state?.id ?? target?.worldItemId;
  if (!target?.state?.shared && id != null && ownGroundRows(engine).some((row) => row?.id === id)) return true;
  if (target?.homeMark === 'decor') return true;
  const me = Number(engine?.query?.('realtimeClient')?.me?.id) || 0;
  return Boolean(target?.state?.shared) && me > 0 && Number(target.state.by?.id) === me;
}

function refusal(target, engine) {
  if (target?.classId !== 'dropped_item') return '';
  const c = target.state?.classTsid;
  const conch = c === 'conch';
  return groundPickupRule(c, { street: engine?.streetTsid, atHome: c === 'faded_heart' && atHome(engine), conchOpen: conch ? conchOpen(engine) : true, own: conch && ownStack(target, engine) });
}

export const groundRulesFeature = {
  id: GROUND_RULES_FEATURE_ID,

  onStreetEnter(street, engine) {
    sweepCups(engine);
  },

  onTick(dtMs, now, engine) {
    if (now - cupCheckAt < CUP_CHECK_MS) return;
    cupCheckAt = now;
    sweepCups(engine, now);
  },

  decorateVerbs(target, verbs, engine) {
    const why = refusal(target, engine);
    return why ? greyPickup(verbs, why) : null;
  },

  groundPickupRefused(target, engine) {
    return refusal(target, engine) || null;
  },

  packDropBlockReason(classTsid, engine) {
    return classTsid === 'conch' ? conchDropRule(classTsid, conchOpen(engine)) || null : null;
  },

  /** Tests. */
  _reset() {
    cupCheckAt = 0;
    cupsGone = 0;
  },
};
