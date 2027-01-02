/**
 * Where it snows all year round (I1402, ours; Austin 2026-12-31: now and then, gently): the winter model houses' street and
 * the homes in its winter houses, a player's own, a visited one or a model (js/snow-homes.js). The same spells the Glitchmas
 * snow comes in (js/snow-spells.js), at GENTLE of their strength; while Glitchmas is on they are as everywhere.
 * features/seasons-feature.js draws it, out of doors only.
 */
import { isSnowStreet } from './quarter.js?v=ad7593a3';
import { SNOW_MODEL_STREET, isSnowFile } from './snow-homes.js?v=2b7b128e';

/** Out of season a spell is this much of itself: flurries, never a full fall. */
export const GENTLE = 0.5;

const known = new WeakMap();

/** PURE: whether `street` (the game's loaded street) is one of them. A file's pictures are looked through once. */
export function snowsAllYear(street) {
  if (!street || typeof street !== 'object') return false;
  let is = known.get(street);
  if (is === undefined) {
    is = isSnowStreet(street.tsid) || String(street.tsid || '').slice(1) === SNOW_MODEL_STREET.tsid.slice(1) || isSnowFile(street);
    known.set(street, is);
  }
  return is;
}
