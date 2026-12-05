/**
 * QA (solo) #1008 / #1009: `?qa=roofs` sets up the roofs to try in one link, filling in only what the
 * link leaves out: inside your house (homedemo=interior; one floor, so it is the top floor, with the roof
 * hatch: features/roof-scene-feature.js), its house your Alakol lot's own house (the flat-roofed Alakol 2
 * at 1151 Isalan Interval Quarter, held and picked: quarter-feature roofhouse), a built three-floor Adobe
 * Tower with its flat top 1 on the home street (towerdemo=built, towerstyle=adobe, towerfloors=3,
 * towerconfig=floor_top:1) and the clock's night (timedemo=night). Run before the page reads its
 * parameters (game.js imports it first); the online page takes no parameters, so solo only.
 */
import { GAME_MODE, MULTIPLAYER } from './game-mode.js?v=1ecf2899';

export const QA_ROOFS = Object.freeze({
  homedemo: 'interior',
  roofhouse: 'GQRII1100BLOCK1:1151',
  towerdemo: 'built',
  towerstyle: 'adobe',
  towerfloors: '3',
  towerconfig: 'floor_top:1',
  timedemo: 'night',
});

/** PURE: the search string `search` with ?qa=roofs filled in (unchanged without it, or online). */
export function expandQaRoofs(search, { mode = GAME_MODE } = {}) {
  const p = new URLSearchParams(search || '');
  if (mode === MULTIPLAYER || p.get('qa') !== 'roofs') return String(search || '');
  for (const [k, v] of Object.entries(QA_ROOFS)) if (!p.has(k)) p.set(k, v);
  return `?${p.toString()}`;
}

if (typeof location !== 'undefined' && typeof history !== 'undefined') {
  const next = expandQaRoofs(location.search);
  if (next !== location.search) history.replaceState(history.state, '', `${location.pathname}${next}${location.hash}`);
}
