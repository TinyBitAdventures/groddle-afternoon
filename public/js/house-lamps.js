/**
 * Is a lamp on inside (idea I417, ours; Austin 2026-12-24: passers-by see it)? What makes a house's windows glow
 * from outside at night (js/house-windows.js): a lamp or a flame of any room of the house that is switched on, or
 * a lit under-shelf light. A screen, a glowing ornament, a Disco Ball and a window's moonlight are no lamp, and a
 * piece out in the yard is not inside. PURE.
 *
 * The site answers the same question from the save for everyone else's house (groddle-afternoon-site
 * src/HouseLamps.php: one true or false, nothing about the rooms); tests/windows-glow-i417.test.js holds the two
 * together.
 */

import { fireplaceLit, isFireplace } from './home-fireplace.js?v=d9ea6272';
import { hasUnderLight, ownLightOf, pieceLightLevel } from './home-lights.js?v=3a93a8d7';
import { isYardPiece } from './home-campfire.js?v=b862b70d';

/** The kinds of light (js/home-night.js LIGHT_KINDS) that are somebody's lamp left on. */
export const LAMP_KINDS = Object.freeze(['lamp', 'fire']);

/** Is this placed piece a lamp that is on, indoors? */
export function lampIsOn(row) {
  if (!row || isYardPiece(row) || pieceLightLevel(row) <= 0) return false;
  if (hasUnderLight(row)) return true;
  if (!LAMP_KINDS.includes(ownLightOf(row)?.kind)) return false;
  return isFireplace(row) ? fireplaceLit(row) : true;
}

/** Is any lamp on in these rooms ([{ placed: [...] }])? */
export function anyLampOn(rooms) {
  return (Array.isArray(rooms) ? rooms : []).some((r) => (Array.isArray(r?.placed) ? r.placed : []).some(lampIsOn));
}
