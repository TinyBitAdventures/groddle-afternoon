/**
 * What a door key opens (report #1040, Austin 2026-12-06): the "Opens:" line a key's info card and
 * pack card show after Glitch's own description, and the short line under each key in the Keycutter
 * Tonic's key menu. The words come from the street data (tools/build-door-key-opens.mjs writes
 * js/door-key-opens-data.js); a door on a street with no road to it, or on a hidden floor, is only
 * "a hidden door". Ours: Glitch's key descriptions never said which doors a key fits.
 *
 * Pure: no DOM.
 */
import { DOOR_KEY_OPENS } from './door-key-opens-data.js?v=f6c89a93';

/** door_key_N (or N) -> N, else 0. */
export function doorKeyIdOf(clsOrId) {
  if (typeof clsOrId === 'number') return Number.isInteger(clsOrId) ? clsOrId : 0;
  const m = /^door_key_(\d+)$/.exec(String(clsOrId || ''));
  return m ? Number(m[1]) : 0;
}

/** The key's long "Opens:" line, or '' for anything that is not a door key. */
export function doorKeyOpensText(clsOrId) {
  return DOOR_KEY_OPENS[doorKeyIdOf(clsOrId)]?.text || '';
}

/** The key menu's short "Opens:" line, or ''. */
export function doorKeyOpensShort(clsOrId) {
  return DOOR_KEY_OPENS[doorKeyIdOf(clsOrId)]?.short || '';
}
