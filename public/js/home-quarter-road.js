/**
 * A home quarter closes with its parent street's project (Austin 2026-12-09), one rule for the treehouse quarters
 * (js/treehouse.js TREEHOUSE_QUARTERS) and the Quarters (js/quarter.js QUARTERS) alike.
 *
 * A home quarter is reached by its parent street's QUARTER signpost. Some parents are street projects (Fairgower
 * Lane is job 43, Isalan Interval job 284, Mien Evoke job 300), closed for the whole world until built
 * (js/open-roads.js; Glitch locked a street with a street-building project not done, locations/inc_jobs.js
 * jobs_modify_connections). While its parent is closed a quarter is closed too: no lot offered or sold, no
 * teleport, follow or signpost onto its blocks, and the Map's line for a block names the road. A trip home, and
 * your own lot, treehouse or apartment, are never refused (ticket 50: nothing cuts you off from home).
 *
 * `locked(tsid)` is the world rule (street-jobs-feature streetLocked: true, or null for no opinion); a player's
 * own kept roads do not open a quarter. The server keeps the same rule (groddle-afternoon-server quarter.go
 * closedBlock, its text closedText). PURE.
 */

import { TREEHOUSE_QUARTERS, treehouseQuarterOf } from './treehouse.js?v=4d2864bf';
import { QUARTERS, quarterOfStreet } from './quarter.js?v=d5034035';

/** Every home quarter with a parent street: the treehouse quarters, then the Quarters (apartment towers too). */
export const HOME_QUARTERS = Object.freeze([...TREEHOUSE_QUARTERS, ...QUARTERS]);

const isTreehouseQuarter = (q) => TREEHOUSE_QUARTERS.includes(q);

/** The home quarter a block street is in (either kind, either tsid prefix), or null. */
export function homeQuarterOf(tsid) {
  return treehouseQuarterOf(tsid) || quarterOfStreet(tsid) || null;
}

/** A quarter's name as players read it: "Fairgower Lane Treehouses", "Mien Evoke Quarter". */
export const homeQuarterLabel = (q) => (q ? q.label || q.name || '' : '');

/** The home quarters closed now, in order; `kind` 'treehouse' or 'quarter' (js/quarter.js QUARTERS: lots, towers, model homes) keeps one list; none for any other. */
export function closedHomeQuarters(locked, kind = null) {
  if (typeof locked !== 'function') return [];
  const all = kind === null ? HOME_QUARTERS : { treehouse: TREEHOUSE_QUARTERS, quarter: QUARTERS }[kind] || [];
  return all.filter((q) => locked(q.parent) === true);
}

/** The closed home quarter a block street is in, or null. */
export function closedHomeQuarterOf(tsid, locked) {
  const q = homeQuarterOf(tsid);
  return q && typeof locked === 'function' && locked(q.parent) === true ? q : null;
}

/** The words for a closed quarter: "The road to Mien Evoke is still under construction, so ..." */
export function closedRoadText(q) {
  if (!q) return '';
  const head = `The road to ${q.parentLabel} is still under construction, so ${homeQuarterLabel(q)}`;
  return isTreehouseQuarter(q)
    ? `${head} are not open yet. They open when the road is built.`
    : `${head} is not open yet. It opens when the road is built.`;
}

/**
 * A feature's travelGate for a closed quarter's block: null, or { ok: false, msg }. `own(tsid)` is true for a block
 * you hold a home on; `via` 'home' is a trip home. Never refuses a street that is not a block.
 */
export function closedQuarterGate(tsid, locked, { via = '', own = () => false } = {}) {
  if (via === 'home' || own(tsid)) return null;
  const q = closedHomeQuarterOf(tsid, locked);
  return q ? { ok: false, msg: closedRoadText(q) } : null;
}

/**
 * The Map's line for a closed quarter's block (game.js streetUnderConstruction): its parent street's own words
 * (`parentWords`, street-jobs-feature: which board builds it), or the quarter's. null when open.
 */
export function closedQuarterLine(tsid, locked, parentWords = () => null) {
  const q = closedHomeQuarterOf(tsid, locked);
  if (!q) return null;
  const own = closedRoadText(q);
  return parentWords(q.parent) || { tsid: q.parent, label: q.parentLabel, note: own, road: own, help: own };
}
