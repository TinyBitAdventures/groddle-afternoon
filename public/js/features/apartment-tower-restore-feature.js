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
  restoreForLobby,
  restoreForStreet,
  setTowerProjects,
  towerProjectOn,
} from '../apartment-tower-restore.js?v=ea622e55';

export const APT_TOWER_RESTORE_FEATURE_ID = 'apartment-tower-restore';

const CHECK_MS = 1000;
let engineRef = null;
let shown = null; // { tsid, tower, restored, lobby }
let checkAt = 0;
let bound = null;

/** Online: the realtime server's hello says which towers' projects an administrator started (apt_towers.go), and a start is told to all. */
function bind(engine) {
  if (engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient') || null;
  if (!c || bound === c) return;
  bound = c;
  const follow = (me) => setTowerProjects(Array.isArray(me?.aptTowers) ? me.aptTowers : []);
  c.on('hello', follow);
  // An administrator started a tower (the console's Apartment towers card): everyone online hears it.
  c.on('msg:apt_towers', (msg) => setTowerProjects(Array.isArray(msg?.on) ? msg.on.map(String) : []));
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
  // Switched off: the ruin, whatever the world's word (as before the lane).
  if (!towerProjectOn(restore.tower)) return false;
  const on = engine?.query?.('streetUpgradeOn', restore.street);
  if (on == null) return null;
  return isRestoredOption(on);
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
    bind(engine);
  },

  prepareStreet(street, engine) {
    engineRef = engine || engineRef;
    shown = null;
    const onStreet = restoreForStreet(street?.tsid);
    const inLobby = onStreet ? null : restoreForLobby(street?.tsid);
    const restore = onStreet || inLobby;
    if (!restore) return;
    const known = restoredNow(engineRef, restore);
    const restored = known === true;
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
    if (!shown || now < checkAt) return;
    checkAt = now + CHECK_MS;
    bind(engine);
    if (engine.streetTsid !== shown.tsid || engine.busy?.()) return;
    // A finish here reloads the lobby itself once its award closes (street-jobs-feature tickReload).
    if (typeof document !== 'undefined' && document.querySelector('#award-screen:not([hidden])')) return;
    const restore = TOWER_RESTORES[shown.tower];
    const on = towerProjectOn(shown.tower);
    const known = restoredNow(engine, restore);
    // The switch changed (its board comes or goes), or in the lobby the world's word changed its look (the tower
    // street's own is rebuilt by the street-jobs feature): build the place again where you stand, once.
    const switched = on !== shown.on;
    const relook = shown.lobby && known != null && known !== shown.restored;
    if (!switched && !relook) return;
    shown.on = on;
    if (known != null) shown.restored = known;
    rebuildHere(engine, shown);
  },

  /** The Home window's tower picture and the apartment mark: is this tower (js/tower-floors.js id) restored? */
  apartmentTowerRestored(towerId) {
    const restore = TOWER_RESTORES[String(towerId || '')];
    if (!restore) return null;
    return restoredNow(engineRef, restore) === true;
  },
};
