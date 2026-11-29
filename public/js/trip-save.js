/**
 * #767 (an iPhone stuck in a subway station): leaving Eastern Approach Subway Station loads a big
 * outdoor street, WebKit's memory climbed past what iOS allows and the tab was killed mid-load;
 * the reload came back in the station, because the location was saved only once the new street
 * had finished loading (game.js enterStreet's last line), and the next try died the same way.
 *
 * Glitch's server moved you: the location it kept for you was the destination from the moment
 * the move began (players/player.js teleportToLocation, the client only loaded what it was told).
 * So a trip is saved when it starts: once the destination's street file is in, before any of its
 * art is loaded, the save names the destination and the spot you will stand on (tripStartSpot).
 * A trip that fails for a reason that is no crash (its load throws, tried twice) puts the save
 * back where you stood (game.js enterStreetOrStay), as before.
 *
 * Saving the spot twice per trip (start and arrival) is one more change of the save's location
 * entry; the online save writes behind on a timer and coalesces both into one write, and every
 * saved spot is also left in the tab (js/save-claim.js leaveSpot), so a tab iOS reloads finds it
 * even when the write never left.
 */
import { defaultArrival, groundAt } from './street-arrival.js?v=03257272';
import { platformsScreen, streetWidth } from './street-model.js?v=a9a05f9d';

/**
 * PURE: where a trip onto `street` (a loaded street file) will set you down, for the save made when
 * it starts: { tsid, x, y } or null. `opts` are the trip's (spawnX, spawnY); with no spot the
 * street's incoming arrival (defaultArrival, `table` the arrivals table, `closed` the roads still
 * being built); a spot given as x only stands on the street's ground at that x (as enterStreet does).
 */
export function tripStartSpot(street, opts = {}, { table = null, closed = [] } = {}) {
  if (!street?.tsid) return null;
  const tsid = street.tsid;
  const sx = Number(opts?.spawnX);
  const sy = Number(opts?.spawnY);
  const given = opts?.spawnX != null && Number.isFinite(sx);
  if (given && opts?.spawnY != null && Number.isFinite(sy)) return { tsid, x: sx, y: sy };
  const worldW = streetWidth(street);
  if (given) {
    let platforms = [];
    try {
      platforms = platformsScreen(street);
    } catch {
      platforms = [];
    }
    const x = Math.min(Math.max(sx, 40), Math.max(80, worldW - 40));
    const y = groundAt(platforms, x, { tsid });
    return Number.isFinite(y) ? { tsid, x: sx, y } : null;
  }
  const entry = defaultArrival(street, table, { worldW, closed });
  return entry && Number.isFinite(entry.x) && Number.isFinite(entry.y) ? { tsid, x: entry.x, y: entry.y } : null;
}
