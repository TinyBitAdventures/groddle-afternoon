/**
 * QA (solo) #1008 / #1009: `?qa=roofs` sets up the roofs to try in one link, filling in only what the
 * link leaves out: your home street (homedemo=home) at night (timedemo=night), its house your Alakol lot's own
 * house (the flat-roofed Alakol 2 at 1151 Isalan Interval Quarter, held and picked: quarter-feature
 * roofhouse), a triple jump up onto it, and a built six-floor Adobe Tower with its flat top 1 (towerdemo=built,
 * towerstyle=adobe, towerfloors=6, towerconfig=floor_top:1), too tall to jump onto: its top floor has the roof
 * hatch (js/roof-hatch.js; add &towerdemo=inside&towerfloor=5 to start on that floor), as the house's one floor
 * has (homedemo=interior starts in it). Run before the page reads its parameters (game.js imports it first);
 * the online page takes no parameters, so solo only.
 */
import { GAME_MODE, MULTIPLAYER } from './game-mode.js?v=1ecf2899';

export const QA_ROOFS = Object.freeze({
  homedemo: 'home',
  roofhouse: 'GQRII1100BLOCK1:1151',
  towerdemo: 'built',
  towerstyle: 'adobe',
  towerfloors: '6',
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
