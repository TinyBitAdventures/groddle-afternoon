/**
 * What a feature's instance hold (engine.instanceHold) means for engine.busy() (R41, G1083, #576).
 *
 * A hold marks the street as a feature's instance: travel is frozen there (engine.transientInstance
 * counts every hold: map routes, signposts, Teleport home answer to it), and a game held there
 * (Game of Crowns, Hog Haul, Mayhem, a quest room) also counts as busy, so nothing else starts
 * mid-game. A place hold is only where you are: a Party Space holds its street, but standing in
 * one is not being busy. Verbs, Cubimals, emotes, chat and vendors work there as on any street
 * (Glitch put no location check on them: npc_cubimal_*.js verbs.race has none). An action that
 * would take you out of the place (a quest room starting) asks busy({ leaving: true }), which
 * still counts it.
 */

/**
 * Holds that are a place to be, not something being done (party-spaces-feature HOLD; the birthday
 * party's room, birthday-party-feature HOLD: lane bdayfun, so its guests snap, eat their slice and emote).
 */
export const PLACE_HOLDS = Object.freeze(['party', 'birthday']);

/** Whether a hold makes the player busy; { leaving: true } for an action that leaves the place. */
export function holdKeepsBusy(hold, { leaving = false } = {}) {
  if (!hold) return false;
  return leaving || !PLACE_HOLDS.includes(hold);
}

/**
 * #1160 (root R78): the trip home from a one-player instance, held as the instance until it lands.
 * Each way out (Paradise, Hog Haul, Four Letter, Legalize It, Winter Walk, A Summer's Day, Rook
 * Woods, the Rook museum, De-Embiggenify, a quest room on its own street) clears its run before the
 * trip; without the hold the realtime tick took the instance's street for a public one for a frame
 * and asked the server to join it, and the server's refusal sent the player off again after the trip
 * home had landed (Hechey Track). Glitch kept the place you came from (instances.previously,
 * players/inc_instances.js 85) and sent you back there on leaving (172).
 *
 * streetNow() is the page's street. hold(trip) runs the trip with the street it starts on held;
 * held() is true while the page still stands on that street, so the hold ends the moment the trip
 * lands (and, a trip that failed, once it settles).
 */
export function createInstanceTripHold(streetNow) {
  let from = '';
  return {
    async hold(trip) {
      const at = String(streetNow() || '');
      from = at;
      try {
        return await trip();
      } finally {
        if (from === at) from = '';
      }
    },
    held: () => Boolean(from && String(streetNow() || '') === from),
  };
}
