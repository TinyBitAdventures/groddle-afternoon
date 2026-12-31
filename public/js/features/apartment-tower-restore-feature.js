/**
 * The apartment towers' restoration (lane apttower, Austin 2026-12-12; data and transforms in
 * js/apartment-tower-restore.js). Each tower's project is a street upgrade on the street-projects board
 * (features/street-jobs-feature.js merges it into the catalog), so its rows, phases, rewards and, online,
 * the shared world's word (the realtime server's project_world / project_built) are that feature's. This
 * one only draws what the word says:
 * - prepareStreet: the tower street and its lobby in their restored (2011) or abandoned (2012) look, from
 *   the street-jobs feature's `streetUpgradeOn` (the option built on the tower's street; null while unknown,
 *   online before the first project_world: the ruin, as every street stands archived until then).
 * - A lobby you stand in when the word changes (someone finished it, or the world's word came late) is built
 *   again in place, once. The tower street itself is rebuilt by the street-jobs feature (B1, rebuildIfUpgraded).
 * - `apartmentTowerRestored(towerId)` for the Home window's tower picture and the apartment mark.
 * - Dormant (Austin 2026-12-12, Glitchmas first): a tower whose project is not started (js/apartment-tower-restore.js
 *   towerProjectOn; online an administrator's Start in the console, the realtime server's apt_towers.go, told in
 *   its hello as `aptTowers` and to everyone online as `apt_towers`; solo APT_TOWER_PROJECTS_SOLO) has no board (the
 *   catalog leaves it out) and always shows the ruin, as before the lane. A start while you stand on its street or
 *   in its lobby builds that place again in place, its board with it.
 *
 * QA (solo only, never saved): `&aptproject=all|gregarious|sabudana` switches a tower's project on for the page;
 * `&aptrestored=all|gregarious|sabudana|none` shows towers restored or not whatever the save and the switch say. Gregarious Grange: ?autostart=1&questoffer=off&fresh=1&streetdemo=GLI32G3NUTD100I&streetx=4654&streety=900&aptrestored=all
 * Canvas data: aptTower (`<tower>:<restored|ruin>` on a tower street or lobby, else '').
 */
import {
  TOWER_RESTORES,
  applyTowerLobbyLook,
  applyTowerStreetLook,
  isRestoredOption,
  qaRestoredTowers,
  readRestoredMemo,
  restoreForLobby,
  restoreForStreet,
  setTowerProjects,
  towerProjectOn,
  writeRestoredMemo,
} from '../apartment-tower-restore.js?v=a0b3924b';

export const APT_TOWER_RESTORE_FEATURE_ID = 'apartment-tower-restore';

const CHECK_MS = 1000;
let engineRef = null;
let shown = null; // { tsid, tower, restored, lobby, known, on }
let checkAt = 0;
let bound = null;
let helloSeen = false;

function memoStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function updateRestoredMemo(towerId, restored) {
  const store = memoStorage();
  if (!store) return;
  const set = readRestoredMemo(store);
  const had = set.has(towerId);
  if (restored) set.add(towerId);
  else set.delete(towerId);
  if (set.has(towerId) !== had) writeRestoredMemo(store, set);
}

/** Online: the realtime server's hello says which towers' projects an administrator started (apt_towers.go), and a start is told to all. */
function bind(engine) {
  if (engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient') || null;
  if (!c || bound === c) return;
  bound = c;
  const follow = (me) => {
    helloSeen = true;
    setTowerProjects(Array.isArray(me?.aptTowers) ? me.aptTowers : []);
    checkAt = 0;
  };
  c.on('hello', follow);
  // An administrator started a tower (the console's Apartment towers card): everyone online hears it.
  c.on('msg:apt_towers', (msg) => {
    helloSeen = true;
    setTowerProjects(Array.isArray(msg?.on) ? msg.on.map(String) : []);
    checkAt = 0;
  });
  if (c.me) follow(c.me); // a hello that came before this feature bound
}

function qaOverride(engine) {
  if (engine?.mode === 'multiplayer') return null;
  return qaRestoredTowers(engine?.param?.('aptrestored') ?? null);
}

/** Is the tower restored as far as this page knows: true, false, or null while the world's word is unknown. */
function restoredNow(engine, restore) {
  const qa = qaOverride(engine);
  if (qa) return qa.has(restore.tower);
  bind(engine);
  // Online before the realtime server's hello arrives (when a client exists): wait before declaring ruin.
  if (engine?.mode === 'multiplayer' && bound && !helloSeen) return null;
  // Switched off: the ruin, whatever the world's word (as before the lane).
  if (!towerProjectOn(restore.tower)) {
    if (engine?.mode === 'multiplayer' && helloSeen) updateRestoredMemo(restore.tower, false);
    return false;
  }
  const on = engine?.query?.('streetUpgradeOn', restore.street);
  if (on == null) return null;
  const restored = isRestoredOption(on);
  if (engine?.mode === 'multiplayer' && helloSeen) updateRestoredMemo(restore.tower, restored);
  return restored;
}

/** Boot hint online while hello/project_world are still in flight: last-seen restored state for this tower. */
function restoredBootHint(engine, restore) {
  if (engine?.mode !== 'multiplayer') return false;
  return readRestoredMemo(memoStorage()).has(restore.tower);
}

/**
 * Build the place again where you stand. R46: a trip that fails says so itself (engine.enter answers false);
 * forget what was shown so the next check tries once more instead of leaving the old look up.
 */
async function rebuildHere(engine, was) {
  const ok = await engine.enter(was.tsid, { spawnX: engine.player?.x, spawnY: engine.player?.y, useTransition: false, quiet: true });
  if (ok === false && shown === was) shown.on = null;
}

export const apartmentTowerRestoreFeature = {
  id: APT_TOWER_RESTORE_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    bound = null;
    helloSeen = false;
    bind(engine);
  },

  prepareStreet(street, engine) {
    engineRef = engine || engineRef;
    bind(engineRef);
    shown = null;
    const onStreet = restoreForStreet(street?.tsid);
    const inLobby = onStreet ? null : restoreForLobby(street?.tsid);
    const restore = onStreet || inLobby;
    if (!restore) return;
    const known = restoredNow(engineRef, restore);
    const restored = known === true || (known == null && restoredBootHint(engineRef, restore));
    if (onStreet) applyTowerStreetLook(street, restored);
    else applyTowerLobbyLook(street, restored);
    shown = { tsid: street.tsid, tower: restore.tower, restored, lobby: Boolean(inLobby), known: known != null, on: towerProjectOn(restore.tower) };
  },

  onStreetEnter(street, engine) {
    const here = shown && shown.tsid === street?.tsid ? shown : null;
    engine?.setData?.('aptTower', here ? `${here.tower}:${here.restored ? 'restored' : 'ruin'}` : '');
    checkAt = 0;
  },

  onTick(_dt, now, engine) {
    // Bind as soon as realtimeFeature registers realtimeClient (features/index.js inits this feature before realtime).
    bind(engine);
    if (!shown || now < checkAt) return;
    checkAt = now + CHECK_MS;
    if (engine.streetTsid !== shown.tsid || engine.busy?.()) return;
    // A finish here reloads the lobby itself once its award closes (street-jobs-feature tickReload).
    if (typeof document !== 'undefined' && document.querySelector('#award-screen:not([hidden])')) return;
    const restore = TOWER_RESTORES[shown.tower];
    const on = towerProjectOn(shown.tower);
    const known = restoredNow(engine, restore);
    // Rebuild if the switch changed (board comes or goes), or if the authoritative look differs from what was drawn.
    const switched = on !== shown.on && (!shown.restored || known !== true);
    const relook = known != null && known !== shown.restored;
    if (!switched && !relook) {
      shown.on = on;
      if (known != null) shown.known = true;
      return;
    }
    shown.on = on;
    if (known != null) {
      shown.restored = known;
      shown.known = true;
    }
    rebuildHere(engine, shown);
  },

  /** Whether this feature already built `tsid` in its restored look (lets street-jobs skip a redundant boot reload). */
  apartmentTowerShownRestored(tsid) {
    return Boolean(shown && shown.tsid === String(tsid || '') && shown.restored);
  },

  /** The Home window's tower picture and the apartment mark: is this tower (js/tower-floors.js id) restored? */
  apartmentTowerRestored(towerId) {
    const restore = TOWER_RESTORES[String(towerId || '')];
    if (!restore) return null;
    const known = restoredNow(engineRef, restore);
    return known === true || (known == null && restoredBootHint(engineRef, restore));
  },
};
