/**
 * QA (solo): the treehouse links (js/treehouse.js treehouseQaAsk: ?qa=treehouse, -inside, -furnished, -sale,
 * -clear, -ground, -ground-inside) fill in what they need and the link leaves out, before the page reads its parameters (game.js
 * imports this right after js/qa-roofs.js): a home (homedemo=owned: the treehouse is entered as the
 * apartment is, by a trip home that lands in it, so a save with no home street gets one) and no Magic
 * Rock quest offer over the door (questoffer=off). The online page takes no parameters, so solo only.
 */
import { GAME_MODE, MULTIPLAYER } from './game-mode.js?v=1ecf2899';

export const QA_TREEHOUSE = Object.freeze({ homedemo: 'owned', questoffer: 'off' });

/** PURE: the search string `search` with a treehouse QA link filled in (unchanged without one, or online). */
export function expandQaTreehouse(search, { mode = GAME_MODE } = {}) {
  const p = new URLSearchParams(search || '');
  if (mode === MULTIPLAYER || !/^treehouse(-inside|-furnished|-quarter|-sale|-clear|-ground|-ground-inside)?$/.test(p.get('qa') || '')) return String(search || '');
  for (const [k, v] of Object.entries(QA_TREEHOUSE)) if (!p.has(k)) p.set(k, v);
  return `?${p.toString()}`;
}

if (typeof location !== 'undefined' && typeof history !== 'undefined') {
  const next = expandQaTreehouse(location.search);
  if (next !== location.search) history.replaceState(history.state, '', `${location.pathname}${next}${location.hash}`);
}
