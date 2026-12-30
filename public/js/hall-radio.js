/**
 * I948 (ours): the Hall Radio, one House Radio in every Group Hall's room, free, that everyone in the room hears
 * together (Austin 2026-12-29: "Every hall gets one radio free. No musicblocks on it.").
 *
 * - It is the birthday party's shared radio in a third place: the same picks, wait and lock
 *   (js/birthday-party.js), drawn and played by features/vine-radio-feature.js in its 'party' mode from
 *   features/hall-radio-feature.js. The realtime server keeps what it plays and decides who changes it
 *   (groddle-afternoon-server hall_radio.go): anyone in the room, one change each ten seconds; the group's
 *   administrator and officers lock it.
 * - It stands in the room as the vault, the cabinet and the guestbook do: a fixture of the hall's layout
 *   (js/group-hall-social.js HALL_FIXTURE_IDS), never a furniture piece or an item. So no pack, storage or shop
 *   holds one: it can't be taken home, sold or copied. Decorators move it, or put it away.
 *
 * Pure: no Pixi, no DOM.
 */

import { MUSIC_LENGTHS } from './music-lengths-data.js?v=00000000';

/** Every word it shows (plain, short, no em dashes). The keys are vine-radio-feature's PARTY_TEXT, whose place these take. */
export const HALL_RADIO_TEXT = Object.freeze({
  name: 'Hall Radio',
  examine: "The hall's radio. Anyone here can choose the music, and everyone in the hall hears it.",
  lead: 'Everyone in the hall hears this. Anyone here can change it.',
  lockedLead: (who) => `${who} locked the radio. Only the group's administrator or an officer can change it.`,
  lockTip: "Only the group's administrator and officers can change the music while it is locked",
  stopTip: 'Everyone in the hall hears this',
  playTip: 'Everyone in the hall hears this',
  chooseTip: 'Pick the music. Everyone in the hall hears it.',
  playHere: 'Play in the hall',
  offline: 'You need to be online to change the radio.',
});

/**
 * PURE: where a playlist is `sec` seconds after it started from its first track: { start, seek } (the track's index
 * and the seconds into it), round the list as the game plays it. `lengths` by url (MUSIC_LENGTHS); a track of no
 * known length answers the first track, and a single track goes round by its own length (game.js startStreetTrack).
 */
export function sharedPoint(tracks, sec, lengths = MUSIC_LENGTHS) {
  const at = Math.max(0, Number(sec) || 0);
  const each = (tracks || []).map((url) => Number(lengths[url]) || 0);
  if (each.length < 2 || each.some((n) => !n)) return { start: 0, seek: at };
  let left = at % each.reduce((sum, n) => sum + n, 0);
  let start = 0;
  while (start < each.length - 1 && left >= each[start]) {
    left -= each[start];
    start += 1;
  }
  return { start, seek: left };
}
