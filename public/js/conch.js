/**
 * The Conch (items/conch.js): the rules its Play and Play for share, pure.
 *
 * - Play (conch.js 295-420) is the quest room's pack verb (quest-rooms/esquibeth.js).
 * - Play for (conch.js 130-288, "Let someone else listen", requires_target_pc,
 *   #847) is online only, on the musicblock path: features/player-verbs-mp-feature.js
 *   asks whom, the realtime server (verbs.go) says the act happened, and the
 *   listener's game applies its side here.
 *
 * Both verbs have one gate (conditions 141-147, 304-310): enabled once the
 * Conch has been blown (has_blown_conch), or while The Last Pilgrimage of
 * Esquibeth is not done; between the quest's end and the first Blow they are
 * hidden. Both read and write one time, the listener's or player's own
 * conch_heard (here the quest memory row's conchHeard).
 */

export const CONCH_CLASS = 'conch';
/** The quest whose memory row holds conchBlown and conchHeard. */
export const CONCH_QUEST = 'last_pilgrimage_of_esquibeth';

/** items/conch.js. */
export const CONCH = Object.freeze({
  musicMs: 45_000, // classProps music_duration
  blowXp: 1000,
  blowFavor: 150,
  monthMs: 30.5 * 24 * 60 * 60 * 1000,
  replayMs: 14_400 * 1000,
  mood: 2, // metabolics_add_mood(2): the listener (Play for), the player (Play)
  energy: 2, // metabolics_lose_energy(2): whoever plays it
});

/** conditions: has_blown_conch, or the quest is not done. */
export function conchVerbsOpen({ done = false, blown = false } = {}) {
  return Boolean(blown) || !done;
}

/**
 * items/conch.js play: 50 iMG the first time, 100 after a month, 10 once a
 * game day after 4 hours, otherwise nothing ("stale"). Always +2 mood, -2 energy.
 */
export function conchPlayReward(lastHeard, now, sameGameDay = false) {
  if (!lastHeard) return { xp: 50, msg: 'It reminds you of Esquibeth! Neato!' };
  if (lastHeard < now - CONCH.monthMs) return { xp: 100, msg: 'Mmmnn. This tune brings back memories.' };
  if (lastHeard < now - CONCH.replayMs) {
    return sameGameDay ? { xp: 0, msg: '' } : { xp: 10, msg: 'Ah, haven\'t heard that yet today!' };
  }
  return { xp: 0, msg: 'Good stuff, but play it too much and it gets stale, you know?' };
}

/**
 * items/conch.js play_for 214-246: what the listener hears from `from`, by
 * their own last hearing (targetPC.conch_heard): { xp (before the mood
 * bonus), lines }. The +2 mood and the doer's -2 energy are the same every time.
 */
export function conchHeardFor(lastHeard, now, from = 'Somebody', sameGameDay = false) {
  if (!lastHeard) {
    return { xp: 50, lines: ['This makes you think of Esquibeth! Neato!', `It was generous of ${from} to share it!`] };
  }
  if (lastHeard < now - CONCH.monthMs) {
    return { xp: 100, lines: ['Mmmnn. This tune brings back memories.', `It was generous of ${from} to play it for you!`] };
  }
  if (lastHeard < now - CONCH.replayMs) {
    const lines = sameGameDay ? [] : ["Ah, haven't heard that yet today!"];
    lines.push(`It was generous of ${from} to play it for you!`);
    return { xp: sameGameDay ? 0 : 10, lines };
  }
  return { xp: 0, lines: ['Good stuff, but play it too much and it gets stale, you know?', `Still, it was generous of ${from} to share it!`] };
}
