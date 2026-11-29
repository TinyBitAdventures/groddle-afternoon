/**
 * Report #821: a reload inside a feature scene (engine.enterScene: another player's home, a
 * neighbour's, a race, a hall, Le Voyage Violet...). A scene is no street, so the boot cannot
 * start on it: a feature that owns the scene says where a reload goes (its reloadLocation hook),
 * and every other scene goes back to the street it was entered from, never to the starting street.
 *
 * The location autosave keeps the scene's id (so a feature can resume inside, as the tutorial,
 * quest rooms and parties do) with the scene's way back beside it (`back`, the scene's returnTo).
 * Glitch logged a player out of an instance back to where they entered it (groups/instance.js,
 * players/inc_instances.js instances_exit); the street you came from is that place here.
 */

function point(spot) {
  if (!spot || typeof spot.tsid !== 'string' || !spot.tsid) return null;
  const x = Number(spot.x);
  const y = Number(spot.y);
  return { tsid: spot.tsid, x: Number.isFinite(x) ? Math.round(x) : null, y: Number.isFinite(y) ? Math.round(y) : null };
}

/**
 * What the autosave writes inside a scene: the scene's id and spot, with its way back, or null
 * when the scene has none (then the plain record is written).
 */
export function sceneLocationRecord({ tsid, x, y, back } = {}) {
  const way = point(back);
  if (!tsid || !way || way.tsid === tsid || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { tsid, x: Math.round(x), y: Math.round(y), back: way };
}

/**
 * The boot's last resort for a saved place no feature claimed: a scene's way back when the saved
 * id is no place of its own (`isPlace`: a street of the index or a home), else null.
 */
export function sceneWayBack(saved, { isPlace = () => false } = {}) {
  if (!saved?.tsid || isPlace(saved.tsid)) return null;
  const way = point(saved.back);
  if (!way || way.tsid === saved.tsid) return null;
  return way;
}
