/**
 * Glitch's own pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the
 * Conch, and the Conch's drop rule (root R64, Austin 2026-12-01; the rules and their sources are
 * js/ground-rules.js). Solo and online alike: a stack of one of these classes on the ground has its
 * Pick up greyed with the reason (decorateVerbs), and no other way up takes it (groundPickupRefused,
 * game.js pickupDroppedWorldItem); the pack's Drop of the Conch is greyed (packDropBlockReason).
 */

import { CONCH_QUEST } from '../conch.js?v=846ffad2';
import { conchDropRule, conchOpenFor, greyPickup, groundPickupRule } from '../ground-rules.js?v=0986a9b4';

export const GROUND_RULES_FEATURE_ID = 'ground-rules';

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

function refusal(target, engine) {
  if (target?.classId !== 'dropped_item') return '';
  const c = target.state?.classTsid;
  return groundPickupRule(c, { street: engine?.streetTsid, atHome: c === 'faded_heart' && atHome(engine), conchOpen: c === 'conch' ? conchOpen(engine) : true });
}

export const groundRulesFeature = {
  id: GROUND_RULES_FEATURE_ID,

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
};
