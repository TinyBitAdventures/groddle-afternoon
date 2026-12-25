/**
 * CLIMB LAB boot (lane climblab, ours): on a solo page whose address asks for the lab (?climblab=),
 * fetch the wall's data, build the lab street (js/climb-lab-street.js) and register it on this page
 * only, as the level builder's play-tests are (street-loader registerDraftStreets: never in
 * assets/streets/index.json, a hub map, the Map or the online game). game.js starts there.
 */
import { CLIMB_LAB_DATA_URL, climbLabParams } from './climb-lab.js?v=412b97ee';
import { climbLabSpawn, climbLabStreet } from './climb-lab-street.js?v=e43f569f';
import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { registerDraftStreets } from './street-loader.js?v=d2ec8002';

let labData = null;
let labParams = null;

/** The lab's data and address, once started (null on every other page). */
export function climbLabSession() {
  return labData ? { data: labData, params: labParams } : null;
}

/**
 * Start the lab when the address asks for it: { tsid, x, y, tier, look } (screen space) or null.
 * A multiplayer page never starts it.
 */
export async function startClimbLab(search, { mode = 'solo', fetchJson = null } = {}) {
  const want = climbLabParams(search, { multiplayer: mode === 'multiplayer' });
  if (!want) return null;
  let data;
  try {
    data = fetchJson ? await fetchJson(CLIMB_LAB_DATA_URL) : await (await fetchRetry(CLIMB_LAB_DATA_URL, { cache: 'no-cache' })).json();
  } catch {
    return null;
  }
  const street = climbLabStreet(data);
  const [tsid] = registerDraftStreets({ [street.tsid]: { label: street.label, hubId: street.hubId, hubName: street.hubName, lab: 'climb' } }, { [street.tsid]: street });
  if (!tsid) return null;
  labData = data;
  labParams = want;
  const at = climbLabSpawn(data);
  return { tsid, x: at.x, y: at.y, tier: want.tier, look: want.look };
}
