/**
 * #973 (Austin 2026-12-04): the hint chip at a hidden exit. Glitch drew no post for a signpost
 * marked invisible (location XML), and on the gut streets the remake's post and the avatar stand
 * behind the front wall, so a player can't see where the way out is. Where such a post works, the
 * chip names it ("Enter" "to Hazy Gate 3"), on a computer too (G1310 shows no chip at a post
 * there). The streets come from data: js/hidden-exits.js (tools/hidden-exits/build.mjs).
 */
import { isHiddenExit } from './hidden-exits.js?v=766338cc';

/**
 * The chip for the post at hand, or null when it is no hidden exit.
 * @param {string} tsid  the street's tsid
 * @param {string} signpostId
 * @param {string[]} names  where its arms lead (the lit one alone when one is lit)
 */
export function hiddenExitHint(tsid, signpostId, names = []) {
  if (!isHiddenExit(tsid, signpostId)) return null;
  const list = [...new Set((names || []).filter(Boolean))];
  if (!list.length) return null;
  return { key: 'Enter', label: `to ${list.join(' or ')}` };
}
