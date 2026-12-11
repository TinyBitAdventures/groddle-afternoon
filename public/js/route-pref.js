/**
 * Routes (#1190, Osprey's idea I442; ours, Austin 2026-12-11): how Set Map Destination plans a route.
 *  - Shortest (the default, as before): a route rides the subway when the ride beats the walk
 *    (street-graph.js SUBWAY_BOARD_STREETS, #785) and goes through Moshi Moshi's doors when that is shorter.
 *  - Streets only (the choice in Settings, for a stroll): no subway and no Moshi Moshi doors
 *    (map-routes.js STREETS_ONLY_SKIP_HUBS). A place no way on foot reaches (an island, a street only
 *    the subway or a door reaches) gets the shortest route, and the route card says so in one line.
 * Glitch offered no choice (NetOutgoingGetPathToLocationVO.as sends only loc_tsid) and its routes
 * never rode the subway (player.js buildPath 2539-2540).
 *
 * The choice is the player's: features/map-routes-feature.js keeps it in the map routes save slice
 * (`prefer`, written only when it is Streets only), so it goes with the solo save in this browser and,
 * online, with the save the site keeps. Every route (the Map, the route card, quests' and vendors'
 * "go to") is planned in that feature, which reads it; a change plans an open route again.
 *
 * Controls: Modern's Settings window, Controls tab (js/ui/settings-window.js), and Preferences on `,`
 * (js/classic/classic-prefs.js).
 */

export const ROUTE_PREF_SHORTEST = 'shortest';
export const ROUTE_PREF_STREETS = 'streets';
export const ROUTE_PREF_DEFAULT = ROUTE_PREF_SHORTEST;
export const ROUTE_PREF_LABEL = 'Routes';
export const ROUTE_PREF_EVENT = 'groddle:route-pref';
export const ROUTE_PREF_CHOICES = Object.freeze([
  Object.freeze({ value: ROUTE_PREF_SHORTEST, label: 'Shortest', hint: 'Takes the subway and the Moshi Moshi doors when they are quicker.' }),
  Object.freeze({ value: ROUTE_PREF_STREETS, label: 'Streets only', hint: 'For a stroll: no subway and no Moshi Moshi doors.' }),
]);

/** PURE: a stored or chosen value as a route preference; anything else (nothing chosen) is Shortest. */
export function parseRoutePref(v) {
  return v === ROUTE_PREF_STREETS ? ROUTE_PREF_STREETS : ROUTE_PREF_SHORTEST;
}

/**
 * The setting for one window (tests make their own). set() is the player's choice and tells listeners
 * with why 'set' (the map routes feature plans an open route again and saves); load() takes a saved
 * choice and tells them with why 'load' (the controls redraw, nothing is saved again).
 */
export function createRoutePref({ win = globalThis } = {}) {
  let pref = ROUTE_PREF_DEFAULT;
  const listeners = new Set();
  const change = (next, why) => {
    if (next === pref) return pref;
    pref = next;
    for (const fn of [...listeners]) {
      try { fn(pref, why); } catch (err) { console.error(err); }
    }
    try {
      if (why === 'set' && typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(ROUTE_PREF_EVENT, { detail: { routes: pref } }));
    } catch { /* no window events (tests) */ }
    return pref;
  };
  return {
    get: () => pref,
    set: (v) => change(parseRoutePref(v), 'set'),
    load: (v) => change(parseRoutePref(v), 'load'),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const setting = createRoutePref();
/** This window's route preference: 'shortest' or 'streets'. */
export const routePrefNow = () => setting.get();
export const setRoutePref = (v) => setting.set(v);
export const onRoutePrefChange = (fn) => setting.onChange(fn);
/** The shared setting object ({ get, set, load, onChange }) the controls and the map routes feature take. */
export const routePref = setting;
