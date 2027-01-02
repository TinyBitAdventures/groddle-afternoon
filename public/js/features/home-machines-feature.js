/**
 * Machines set down in a home (lane MACHINES; Austin 2026-11-01: "Let
 * owners set an assembled machine down on their street, as the original
 * did.", then lane HOMES2: "Machines may stand on the home street, in the
 * house and in the Tower"). The rules, the copy and their sources are
 * js/home-machines.js.
 *
 * - Place (a machine in the pack, in your own home: the home street, any
 *   floor of the house (G1249), a Tower floor, or I1277 your treehouse, apartment or extra Quarter
 *   house): it stands where you are, with its tank
 *   (machine_stand.js canDrop: not within 200 px of another in the same
 *   place, nor 70 px of an end of the street or a room's inner wall).
 * - Anyone on the street: Use opens the Make panel on it (the room
 *   machines' panel, engine.openMakeStation); Make puts the ingredients in
 *   and starts a job (count * wait_ms + 2200 ms); while it runs nobody else
 *   can use it; when it is done the output waits in it for whoever made it,
 *   who collects it. Refuel takes Fuel Cells (+50 each). The maker's iMG and
 *   badge counters are their own game's when the job finishes, wherever they
 *   are (finishMakingKnown), as for a room machine.
 * - The owner or a key-holder: Pick up puts it back in the pack, tank and
 *   all (never while it runs; other players' output in it is lost, after a
 *   warning).
 * - Art: the machine's own SWF states (js/machine-art.js, Tiny Speck's sheets,
 *   the same as the Community Machine Rooms'): assembled, loadOpen/loadClose/
 *   active through a job, ready while your output waits, collectOpen/Close.
 *
 * Multiplayer: the machine is the site's (src/HomeMachines.php) and the
 * realtime server carries each act (home_machines.go): everyone on the street
 * sees one machine, its fuel, the job in it and whose output waits, and it
 * stays put while its owner is offline. A finished job by someone who is not
 * the owner adds 7 to the owner's Magic Rock pool there. The ingredients and
 * Fuel Cells leave the pack and the output arrives through the ledger, once
 * each (the trade slice's applied list, ledgerReceipt); setting it down and
 * picking it up are applied once from this feature's slice (placed, taken).
 * Solo: the same rules on this feature's slice (machines).
 *
 * The Community Machine Rooms (lane machines, report #152; Austin
 * 2026-11-08: "Allow machines in the community machine rooms only."): in
 * the Meadow, Besara and Forest rooms anyone may set their own machine down
 * where canDrop allows (200 px from any machine, the room's own included;
 * 70 px from the room's ends). Anyone uses, refuels and collects there as at
 * a home (contents per player, everyone's going after 6 game days, the
 * owner's too: no POL), a finished job rolls the room's Altar bonus for its
 * maker (machine-rooms-feature payAltarBonus), and only the owner picks it
 * up. Online the site keeps every room machine (the same table, place
 * "mr:<room>", owner its owner: GET groddle/v1/machine-rooms/<room>/machines
 * lists them all) and the realtime server carries each act for anyone in
 * the room, telling everyone in it and the owner. A machine stays where it
 * was set down while its owner is away, for good if they never come back
 * (as the original left a placed machine).
 *
 * QA: solo ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home
 * &homemachinedemo=fuelmaker|blockmaker|woodworker|metalmaker grants the
 * machine, its skill, Engineering and two jobs' ingredients on your home
 * street. window.groddleHomeMachines: state(), place(classTsid), act(index,
 * verb), make(index, recipeKey, qty), standNear(index), refresh(); canvas data hmMachines (id:class:fuel:job:waiting
 * per machine here, ';'), hmWhere (own:<place> | visit:<owner>:<place> | room:<place> | ''), hmLast.
 * In a machine room: doordemo into it (machine-rooms-feature's routes) plus
 * &homemachinedemo=<machine>; window.groddleHomeMachines.placeAt(classTsid, x)
 * stands you at room x and sets it down.
 */

import { packPickupFull, packPickupRefused } from '../pickup-room.js?v=d72989e8';
import { playMachineOutputOverlay } from '../overlays.js?v=fdf747d6';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import {
  HOME_MACHINES_ID,
  HOME_MACHINES_INTERIOR,
  HOME_MACHINES_STREET,
  HOME_MACHINE_TEXT as T,
  MACHINE_HOMES,
  machineHomeOf,
  placeHasYard,
  partsOn,
  PLACE_HOUSE,
  housePlace,
  isRoomPlace,
  placeIsAltar,
  roomFixedXs,
  roomMachineSpan,
  roomName,
  roomPlaceOf,
  PLACE_STREET,
  ROOM_GROUND_Y,
  MACHINE_EDGE,
  MACHINE_HALF,
  machineGroundY,
  roomSpan,
  towerPlace,
  isHomeMachineClass,
  isPlaceableClass,
  isMachineOp,
  jobFuel,
  jobLimit,
  jobOutputs,
  jobRunning,
  machineLabel,
  machineSubtitle,
  normalizeMachine,
  normalizeSlice,
  othersInside,
  moveCheck,
  placeCheck,
  placedMachineVerbs,
  slidePlace,
  secondsToString,
  settleSolo,
  expireSolo,
  tankOf,
  TAKEN_KEEP,
  apartAct,
  standPickupClass,
  apartFrame,
  apartLabel,
  isAssembled,
  partLabel,
  ADD_ENERGY,
  buildAct,
  buildChoices,
  isStandRow,
  partWhy,
  partDropMachine,
} from '../home-machines.js?v=32857a34';
import { CALL_PLAYER_LINES, MACHINE_HITBOX, MACHINE_SKILLS, PIT_STOP_NOT_COUNTED, PIT_STOP_QUEST, collectLine, machineJobMs, machineMadeLine, refuelCount, runningSoundKey, takeJobIngredients, waitingClassFor } from '../machine-rooms.js?v=31735efc';
import { MACHINE_APART_SHEETS, MACHINE_ART_SHEETS, apartSheetDef, LOW_FUEL_BUBBLE_MS, LOW_FUEL_LINE, isLowFuel, machineFrame, machineFrameRect, machineSheetDef, roomMachineState } from '../machine-art.js?v=233ae16e';
import { ASSEMBLY_SKILL, FUEL_CELL, FUEL_PER_CELL, MACHINE_STAND, MAX_FUEL } from '../machines.js?v=ad21af71';
import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { receiveToolCopy, takeToolCopy } from '../tools.js?v=b7d8e78e';
import { markLeaving, takeCopies } from '../copy-picks.js?v=11cea385';
import { RECIPE_CATALOG } from '../making.js?v=22d3c370';
import { getSkillCatalog } from '../content-catalogs.js?v=3a86ad8f';
import { createBackYardState, homeStreetLayout, normalizeCultivationState, cultivationDef, footprint } from '../home-cultivation.js?v=ca7d6543';
import { lookOf, poseOf } from './realtime-feature.js?v=dbd537bc';
import { insideQuery, readVisitScene } from '../neighbours-mp.js?v=ac7c9f16';
import { homeRoomNo, placeName } from '../home-rooms.js?v=6bb87bd6';
import { loseEnergy } from '../metabolics.js?v=48f784bf';
import { saveStore } from '../save-store.js?v=26cb01ad';
import { frameTexture, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import { createSheetLoader } from '../sprite-sheets.js?v=c1e7c6b1';
import { STREET_GROUND_Y, homesFeature } from './homes-feature.js?v=8e0cbb5e';
import { payAltarBonus } from './machine-rooms-feature.js?v=daccfd53';
import { worldToScreen } from '../street-model.js?v=f049b36b';
import { nearestSurfaceY } from '../walk-surface.js?v=b3938bb1';
import { standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { offlineLine } from '../online-request.js?v=5fa7a635';
import { DRAG_DIST } from '../ui/home-builder.js?v=482d908e';
import { LONG_PRESS_SLOP } from '../ui/context-menu.js?v=9d937dd7';
import { characterOf } from '../character-guard.js?v=510034a7';
import { askHome } from '../home-route.js?v=c847a705';
import { itemZ } from '../item-bands.js?v=ef8603a4';

export { HOME_MACHINES_ID };

const ME_SOLO = 'you';
/** The parts-back acts (home-machines.js BUILD), as the realtime server and the site name them. */
const BUILD_VERBS = new Set(['stand_assemble', 'add', 'install', 'assemble_full']);
const withArticle = (label) => `${/^[AEIOU]/i.test(label) ? 'an' : 'a'} ${label}`;
/** QA (solo): one job's ingredients per machine (catalog_recipes.js), as machine-rooms-feature's demo. */
const DEMO_ITEMS = Object.freeze({
  fuelmaker: { fuel_cell: 1, jellisac_clump: 24, peat: 16, white_gas: 4 },
  blockmaker: { fuel_cell: 1, earth: 10, loam: 4, heavy_gas: 2 },
  woodworker: { fuel_cell: 1, plank: 8 },
  metalmaker: { fuel_cell: 1, tin: 2, plain_metal: 2 },
});
let demoDone = false;
const ASK_MS = 9000;
/** I1277: half a treehouse's hatch, its ladder's width (treehouse-store.js). */
const HATCH_HALF = 30;
const OWN_FETCH_MS = 60000;

let session = null;
let savedSlice = null;
let sheetLoader = null;

function skillName(id) {
  return getSkillCatalog()?.[id]?.name || String(id || '').replace(/_\d+$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/** The site's routes (the cookie with its REST nonce, refreshed once when stale), as yard-verbs-mp-feature reads them. */
function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* the answer below stands */ }
    return false;
  }
  async function call(path) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = nonce ? { 'X-WP-Nonce': nonce } : {};
      let res;
      try {
        res = await fetchRetry(api + path, { credentials: 'same-origin', cache: 'no-store', headers });
      } catch {
        throw Object.assign(new Error(T.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : T.failed), { status: res.status });
      return data;
    }
    throw new Error(T.failed);
  }
  return {
    // G1018: the house's machines come to those let in with the realtime server's proof (?in=).
    // I1277: `place` one of their other homes, with that home's own proof and its mayTake, yard and segments (`room`);
    // rooms=1 lists the machines there too, which an older game would have drawn on the street.
    machines: (owner, place = '') => askHome(owner, (id) => call(`homes/${id}/machines?rooms=1${machineHomeOf(place) ? `&at=${encodeURIComponent(place)}${insideQuery(id, '&', Date.now(), place)}` : insideQuery(id, '&')}`)),
    room: (place) => call(`machine-rooms/${roomName(place)}/machines`),
    mine: () => call('homes/machines'),
  };
}

function createSession(engine, client) {
  const mp = Boolean(client);
  const site = mp ? createSite() : null;
  let slice = normalizeSlice(savedSlice);
  // #1021: the account's own id while the socket has none (a window waiting on Play here): the site's
  // routes are the account's, so the machines still load, and no route is ever asked for player 0.
  const me = () => (mp ? String(Number(client.me?.id) || characterOf() || 0) : ME_SOLO);
  /** The home (or machine room) drawn now: { kind: 'own'|'visit'|'room', owner, place, name, x0, groundY, layout?, span?, fixed?, mayTake, key }. */
  let home = null;
  /** id -> { m, sprite, target, frames, frame, art, bar, near, collectedAt } */
  let drawn = new Map();
  let machines = new Map();
  let loading = '';
  let req = 0;
  const sent = new Map();
  let last = '';
  let ownAt = 0;
  let ownBusy = false;
  let lastKey = '';
  let lastScene = null;
  let retryAt = 0;
  /** #404: what was drawn when the street was cleared, for a rebuild in place (same key) to draw again at once. */
  let kept = null;
  /**
   * #846: online, the owner's machines in every place of their home as the site last listed them (its
   * homes/<me>/machines answers every place to the owner), for a whole-home picture's floors nobody
   * stands on: `machines` above holds only the place drawn now. { at, rows } or null.
   */
  let shotRows = null;
  let tickAt = 0;
  let loop = null;
  let loopKey = '';
  let musicHold = null;
  function releaseMusicHold() {
    musicHold?.();
    musicHold = null;
  }
  const checked = new Set();
  /** #730: a placed machine pressed (and, once moved, slid) by its owner: { id, pointerId, x, y, touch, held, dragging, deco, grabDx, rx }. */
  let slide = null;

  const say = (text, ms = 3200) => { if (text) engine.toast?.(text, ms); };
  const upgrades = () => engine.pc?.imaginationUpgrades || [];

  function publish() {
    const t = Date.now();
    engine.setData?.('hmMachines', [...machines.values()].map((m) => `${m.id}:${m.classTsid}:${m.fuel}:${m.job ? (jobRunning(m.job, t) ? 'run' : 'due') : '-'}:${m.waiting.join('+')}`).join(';'));
    engine.setData?.('hmWhere', home ? (home.kind === 'visit' ? `visit:${home.owner}:${home.place}` : `${home.kind}:${home.place}`) : '');
    engine.setData?.('hmLast', last);
  }

  // —— Where we are ——

  /** The place in a home a visit scene shows (MPH_<id>, _IN, _IN<n> an upper floor: R5, G1313, _T<n>). */
  function visitPlace(scene) {
    if (scene.room === 'street') return PLACE_STREET;
    if (scene.room === 'interior') return housePlace(scene.floor);
    if (scene.room === 'tower') return towerPlace(scene.floor);
    // I1277: their apartment, treehouse or extra Quarter house (`floor` its number there); '' for an estate.
    const other = placeName(scene.room, scene.floor);
    return machineHomeOf(other) ? other : '';
  }

  function where() {
    const tsid = engine.streetTsid;
    // A Community Machine Room: anyone's place to set their machine down (not a quest copy of one).
    const room = roomPlaceOf(tsid);
    if (room && !engine.transientInstance?.()) return { kind: 'room', owner: me(), place: room, key: `room:${room}` };
    const scene = readVisitScene(tsid);
    if (mp && scene) {
      const place = visitPlace(scene);
      return place ? { kind: 'visit', owner: scene.owner, place, key: `visit:${tsid}` } : null;
    }
    const ctx = engine.homeContext?.() || {};
    if (!ctx.inHome) return null;
    const st = homesFeature._state?.();
    const s = st?.scene;
    if (!s) return null;
    const owner = mp ? Number(me()) : ME_SOLO;
    if (s.room === 'street' && tsid === HOME_MACHINES_STREET) return { kind: 'own', owner, place: PLACE_STREET, key: `own:${PLACE_STREET}`, scene: s };
    if (s.room !== 'interior') return null;
    // I1277: another home of yours, each its own place (its world is its own street).
    const kind = s.apartment ? 'apartment' : s.treehouse ? 'treehouse' : s.lot ? 'lot' : '';
    if (kind) {
      const other = placeName(kind, kind === 'lot' ? s.lotRoom : homeRoomNo(kind));
      return other ? { kind: 'own', owner, place: other, key: `own:${other}`, scene: s, bog: kind === 'apartment' && s.background?.bogApartment === true } : null;
    }
    if (s.model || tsid !== HOME_MACHINES_INTERIOR) return null;
    // A Tower floor (scene.tower its index), or a floor of the house: G1249 (#669), Glitch's house was one
    // location, so a machine stood on any floor of it, and whoever may enter reaches every floor (R5, G1313).
    if (s.tower != null) return { kind: 'own', owner, place: towerPlace(s.tower), key: `own:${towerPlace(s.tower)}`, scene: s };
    const place = housePlace(s.houseFloor);
    return { kind: 'own', owner, place, key: `own:${place}`, scene: s };
  }

  /** Where a place's machines stand in this scene's world: x0 (rx 0), the walk line, and the street layout or a room's span. */
  function geometry(place, { cult = null, backYard = null, decor = null } = {}) {
    if (place === PLACE_STREET) {
      const layout = homeStreetLayout(cult);
      return { x0: layout.houseX, groundY: STREET_GROUND_Y, layout, span: null };
    }
    // #774: the ground floor runs on into its back yard (the yard's far end to the room's right wall).
    const span = roomSpan(place, decor, placeHasYard(place) ? backYard || {} : null);
    // I1277: an apartment or a treehouse, as big as its art.
    const art = MACHINE_HOMES[machineHomeOf(place)?.kind];
    if (art?.span) return { x0: art.x0, groundY: art.groundY, layout: null, span };
    // The house's left end sits past its back yard (homes-feature houseX0: homeStreetLayout(backCult).houseX); an upper house floor and a Tower floor start at 0.
    const x0 = placeHasYard(place) ? homeStreetLayout(createBackYardState(backYard || {})).houseX : 0;
    return { x0, groundY: ROOM_GROUND_Y, layout: null, span };
  }

  /** A machine room: room world x (-700..700) from its street's left end, the floor the room's own machines stand on. */
  function roomGeometry(place) {
    const street = engine.street;
    const bounds = street?.bounds || { l: -700, t: -700 };
    const p = street ? worldToScreen(street, 0, -130) : { x: -bounds.l, y: 570 };
    const floor = nearestSurfaceY(engine.platforms, p.x, p.y) ?? p.y;
    return { x0: p.x, groundY: floor + 2, layout: null, span: roomMachineSpan(), fixed: roomFixedXs(place) };
  }

  function ownGeometry(place) {
    const st = homesFeature._state?.() || {};
    const g = geometry(place, { cult: st.cult, decor: st.decor, backYard: yardOf(place) });
    // Your own house: the room's left end as the scene drew it.
    if (placeHasYard(place) && Number.isFinite(st.scene?.background?.houseX)) g.x0 = st.scene.background.houseX;
    return g;
  }

  /** The back yard's state of a home of mine that has one (the house's, or an extra Quarter house's own), or null. */
  function yardOf(place) {
    const st = homesFeature._state?.() || {};
    const at = machineHomeOf(place);
    return at ? (at.kind === 'lot' ? st.roomParts?.('lot', at.room)?.cult || null : null) : st.backCult;
  }

  /** #774: the line a machine at rx stands on here: the back yard's ground left of the house, else the place's. */
  function groundAt(rx) {
    if (!home) return ROOM_GROUND_Y;
    return home.span?.parts ? machineGroundY(home.place, rx) : home.groundY;
  }

  /**
   * #774: where a machine is drawn, in world x. One left past the back yard's far end (a yard grown
   * smaller since, as a practice copy's house file can make it) stands at that end; its own rx is kept.
   */
  function drawX(rx) {
    const lo = home?.span?.parts ? home.span.lo : -Infinity;
    return Math.round(home.x0 + (rx < lo ? lo + MACHINE_EDGE : rx));
  }

  /** A machine's sprite where it stands (x and the line under it). */
  function standAt(sprite, rx) {
    sprite.x = drawX(rx);
    sprite.y = groundAt(rx);
  }

  /**
   * #774: what a machine keeps clear of in the back yard: the yard's cultivations (their spacing
   * footprint, home-cultivation footprint), in room x. Only the owner's own house sets one down.
   * I1277: an extra Quarter house's yard as the house's; a treehouse's hatch down to its store.
   */
  function yardBlocks() {
    const hatch = MACHINE_HOMES[machineHomeOf(home?.place)?.kind]?.hatch;
    if (home?.kind === 'own' && hatch) return [{ x1: hatch - HATCH_HALF, x2: hatch + HATCH_HALF, label: 'hatch' }];
    if (home?.kind !== 'own' || !placeHasYard(home.place) || !home.span?.parts) return [];
    const back = yardOf(home.place);
    return (back?.items || []).map((row) => {
      const half = footprint(row.protoClass);
      return { x1: row.rx - half, x2: row.rx + half, label: cultivationDef(row.protoClass)?.label || 'garden' };
    });
  }

  /** #774: the machines standing in the back yard of `place` ({ rx, half, label }), which a cultivation there keeps clear of. */
  function yardMachines(place = PLACE_HOUSE) {
    const rows = mp ? (home?.place === place ? [...machines.values()] : []) : slice.machines.filter((m) => m.place === place);
    return rows.filter((m) => m.rx < 0).map((m) => ({ rx: m.rx, half: MACHINE_HALF, label: machineLabel(m.classTsid) }));
  }

  // —— Drawing ——

  function clearDrawn() {
    for (const e of drawn.values()) {
      if (e.target) engine.unregister?.(e.target);
      else if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
      if (e.bar && !e.bar.destroyed) e.bar.destroy();
    }
    drawn = new Map();
  }

  function loadArt(e) {
    // #781: the stills of a machine part way apart (and of the Machine Stand left standing).
    const apartDef = apartSheetDef(e.m.classTsid);
    if (apartDef && engine.PIXI?.Rectangle) {
      sheetLoader ||= createSheetLoader(engine.PIXI);
      sheetLoader.load(apartDef).then(() => {
        if (drawn.get(e.m.id) !== e || e.sprite.destroyed) return;
        const frames = sheetLoader.frames(apartDef);
        if (frames.length) e.apartFrames = frames;
        e.frame = -1;
      });
    }
    const def = machineSheetDef(e.m.classTsid);
    if (!def || !engine.PIXI?.Rectangle) return;
    sheetLoader ||= createSheetLoader(engine.PIXI);
    sheetLoader.load(def).then(() => {
      if (drawn.get(e.m.id) !== e || e.sprite.destroyed) return;
      const frames = sheetLoader.frames(def);
      if (!frames.length) return;
      const s = MACHINE_ART_SHEETS[e.m.classTsid];
      e.frames = frames;
      e.sprite.anchor.set(s.ax / s.fw, s.ay / s.fh);
      e.frame = -1;
    });
  }

  /** Whose machine a subtitle names: the home's owner on a visit; in a room each machine's own (yours: none). */
  function ownerName(m) {
    if (home?.kind === 'visit') return home.name || '';
    if (home?.kind === 'room' && mp && m && String(m.owner) !== me()) return m.ownerName || 'Someone';
    return '';
  }

  /** Who may pick one up: the home's owner or a key-holder; in a room, only the machine's owner (solo: you). */
  function mayTake(m) {
    if (home?.kind === 'room') return !mp || String(m?.owner) === me();
    return Boolean(home?.mayTake);
  }

  /** Whether a machine the server or site names belongs to what is drawn now. */
  function isHere(owner, m, gone = '') {
    if (!home) return false;
    if (home.kind === 'room') return m ? m.place === home.place : machines.has(String(gone));
    return Number(owner) === Number(home.owner);
  }

  function drawOne(m) {
    const { PIXI } = engine;
    if (!PIXI || !engine.entityLayer || !home) return;
    const sprite = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${m.classTsid}.webp`));
    standOnFeet(sprite);
    standAt(sprite, m.rx);
    sprite.zIndex = machineZ(m.classTsid);
    engine.entityLayer.addChild(sprite);
    const bar = new PIXI.Graphics();
    bar.zIndex = sprite.zIndex + 1;
    engine.entityLayer.addChild(bar);
    const target = engine.register?.({
      classId: m.classTsid,
      featureId: HOME_MACHINES_ID,
      label: apartLabel(m),
      subtitle: machineSubtitle(m, { me: me(), ownerName: ownerName(m) }),
      sprite,
      homeMachine: m.id,
    });
    const e = { m, sprite, target, bar, frames: null, frame: -1, art: '', near: false, collectedAt: 0, drawnBar: '' };
    drawn.set(m.id, e);
    loadArt(e);
  }

  function redraw() {
    clearDrawn();
    for (const m of machines.values()) drawOne(m);
    publish();
  }

  /** One machine's new state (from the site or solo), redrawn in place; one that stands elsewhere in the home is not drawn here. */
  function setMachine(m) {
    if (!m) return;
    if (home && m.place !== home.place) {
      if (machines.has(m.id)) dropMachine(m.id);
      return;
    }
    machines.set(m.id, m);
    let e = drawn.get(m.id);
    // #781: the last part off: the machine is the Machine Stand now (replaceWith), drawn afresh.
    if (e && e.m.classTsid !== m.classTsid) {
      if (e.target) engine.unregister?.(e.target);
      else if (e.sprite && !e.sprite.destroyed) e.sprite.destroy();
      if (e.bar && !e.bar.destroyed) e.bar.destroy();
      drawn.delete(m.id);
      e = null;
    }
    if (e && !e.sprite.destroyed) {
      e.m = m;
      if (e.target) e.target.subtitle = machineSubtitle(m, { me: me(), ownerName: ownerName(m) });
      // #730: one being slid stays under the pointer until it is let go.
      if (slide?.dragging && slide.id === m.id) return publish();
      standAt(e.sprite, m.rx);
    } else if (home) drawOne(m);
    publish();
  }

  function dropMachine(id) {
    machines.delete(id);
    const e = drawn.get(id);
    if (e) {
      if (e.target) engine.unregister?.(e.target);
      if (e.bar && !e.bar.destroyed) e.bar.destroy();
      drawn.delete(id);
    }
    publish();
  }

  /** The machine as I should see it: a job of mine whose time is up already waits for me. */
  function seen(m, t = Date.now()) {
    if (m.job && !jobRunning(m.job, t) && m.job.user === me() && !m.waiting.includes(me())) return { ...m, waiting: [...m.waiting, me()] };
    return m;
  }

  function drawFrame(e, t) {
    if (!e.sprite || e.sprite.destroyed) return;
    // #781: part way apart, or the stand left standing: its still (onDisassemblePart / onUninstallPart states).
    const still = apartFrame(e.m);
    if (still >= 0) {
      const s = MACHINE_APART_SHEETS[e.m.classTsid];
      e.art = e.apartFrames && s ? s.states[still] : '';
      if (e.apartFrames?.[still] && e.frame !== `a${still}`) {
        e.frame = `a${still}`;
        e.sprite.texture = e.apartFrames[still];
        e.sprite.anchor.set(s.ax / s.fw, s.ay / s.fh);
      }
      if (e.drawnBar !== 'idle' && e.bar && !e.bar.destroyed) {
        e.drawnBar = 'idle';
        e.bar.clear();
      }
      return;
    }
    const m = seen(e.m, t);
    const running = jobRunning(m.job, t);
    const mine = m.waiting.includes(me());
    const { state, since } = roomMachineState({ job: running ? m.job : null, waiting: !running && mine, collectedAt: e.collectedAt }, t);
    e.art = e.frames ? state : '';
    if (e.frames) {
      const k = machineFrame(m.classTsid, state, t - since);
      if (k >= 0 && k !== e.frame && e.frames[k]) {
        e.frame = k;
        e.sprite.texture = e.frames[k];
        const sheet = MACHINE_ART_SHEETS[m.classTsid];
        if (sheet) e.sprite.anchor.set(sheet.ax / sheet.fw, sheet.ay / sheet.fh);
      }
    }
    const pct = running ? Math.max(0, Math.min(1, (t - m.job.startedAt) / Math.max(1, m.job.readyAt - m.job.startedAt))) : 0;
    const key = running ? `run:${Math.round(pct * 60)}:${e.sprite.x}` : 'idle';
    if (key !== e.drawnBar && e.bar && !e.bar.destroyed) {
      e.drawnBar = key;
      e.bar.clear();
      if (running) {
        const w = 54;
        const top = e.sprite.y + 10;
        e.bar.roundRect(e.sprite.x - w / 2, top, w, 8, 4).fill({ color: 0x2a2320, alpha: 0.72 });
        e.bar.roundRect(e.sprite.x - w / 2 + 1.5, top + 1.5, Math.max(2, (w - 3) * pct), 5, 2.5).fill({ color: 0x9ed36a, alpha: 0.98 });
      }
    }
  }

  // —— Coming home or visiting ——

  async function loadVisit(at) {
    if (loading === at.key) return;
    loading = at.key;
    try {
      const answer = at.kind === 'room' ? await site.room(at.place) : await site.machines(at.owner, at.place);
      const cur = where();
      if (!cur || cur.key !== at.key) return;
      const offset = Date.now() - (Number(answer?.now) || Date.now());
      machines = new Map();
      for (const raw of Array.isArray(answer?.machines) ? answer.machines : []) {
        const m = normalizeMachine(raw, offset);
        if (m && m.place === at.place) machines.set(m.id, m);
      }
      // #846: my own home's answer lists every place in it; kept for a whole-home picture.
      if (at.kind === 'own') keepShotRows(answer);
      // I1277: one of their other homes has its own yard, walls and key; a site from before that says nothing of it.
      const said = machineHomeOf(at.place) ? (answer?.room?.place === at.place ? answer.room : null) : answer;
      const g = at.kind === 'room'
        ? roomGeometry(at.place)
        : at.kind === 'visit'
          ? geometry(at.place, { cult: normalizeCultivationState(answer?.cult || {}), backYard: said?.backYard || null, decor: { wallSegments: Number(said?.segments) || undefined } })
          : ownGeometry(at.place);
      home = { kind: at.kind, owner: at.owner, place: at.place, name: String(answer?.name || ''), ...g, mayTake: said?.mayTake === true, key: at.key };
      redraw();
    } catch (err) {
      console.warn('[home-machines]', err?.message || err);
      last = `load-failed:${err?.status ?? ''}`;
      // Try again in a moment (the tick draws afresh when the key is new).
      retryAt = Date.now() + 5000;
    } finally {
      loading = '';
    }
  }

  /** #846: the site's list of my machines (every place in my home) kept for a whole-home picture. */
  function keepShotRows(answer) {
    const offset = Date.now() - (Number(answer?.now) || Date.now());
    const rows = [];
    for (const raw of Array.isArray(answer?.machines) ? answer.machines : []) {
      const m = normalizeMachine(raw, offset);
      if (m) rows.push(m);
    }
    shotRows = { at: Date.now(), rows };
  }

  /**
   * #846: before a whole-home picture (js/home-shot-render.js renderHomeLocation), my machines on
   * every floor read afresh from the site. Glitch drew everything in the location (TSFrontController.as
   * saveHomeImg, getSnapshot); online they are the site's, not the save's. Solo: nothing to fetch.
   */
  async function prepareShot() {
    if (!mp) return;
    try {
      keepShotRows(await site.machines(me()));
    } catch (err) {
      // The picture is drawn with what was last listed.
      console.warn('[home-machines]', err?.message || err);
    }
  }

  /** #846: the machines standing in `place` of my home, for a whole-home picture (solo: the save's). */
  function shotMachines(place) {
    if (!mp) return slice.machines.filter((m) => m.place === place);
    if (home?.kind === 'own' && home.place === place) return [...machines.values()];
    return (shotRows?.rows || []).filter((m) => m.place === place);
  }

  function enterSolo(at) {
    const room = at.kind === 'room';
    home = { kind: room ? 'room' : 'own', owner: ME_SOLO, place: at.place, name: '', ...(room ? roomGeometry(at.place) : ownGeometry(at.place)), mayTake: true, key: at.key };
    machines = new Map();
    for (const row of slice.machines) {
      // A room is no POL: the owner's output goes after 6 game days too (expireOldContents).
      expireSolo(row, isRoomPlace(row.place) ? null : ME_SOLO);
      if (row.place === at.place) machines.set(row.id, row);
    }
    redraw();
  }

  // —— My own game: what I set down, picked up and made ——

  /** The machine being set down online (R18): its copy, found again by its tank when the site answers. */
  let placing = null;

  /** Set down: the machine leaves the pack once, its tank going with it (the copy that leaves). */
  function applyPlaced(id, classTsid) {
    if (slice.placed.includes(id)) return false;
    slice.placed.push(id);
    // #781: a row taken down to its Machine Stand is no machine out of the pack.
    if (isHomeMachineClass(classTsid) && countItem(engine.inv, classTsid) > 0) {
      // R18 (G974): the one chosen in the pack is the one set down (machine_base place took that itemstack).
      const chosen = placing?.classTsid === classTsid ? placing.pick : null;
      placing = null;
      if (engine.toolState && !(chosen && markLeaving(engine, classTsid, chosen, 1) && takeCopies(engine.toolState, classTsid, chosen, 1).length)) takeToolCopy(engine.toolState, classTsid);
      removeItem(engine.inv, classTsid, 1);
      engine.refreshPack?.();
    }
    return true;
  }

  /** Picked up: it comes back to the pack once, with its tank. */
  function applyTaken(op, classTsid, fuel) {
    if (slice.taken.includes(op) || !isHomeMachineClass(classTsid)) return false;
    slice.taken = [...slice.taken, op].slice(-TAKEN_KEEP);
    ensureItem(classTsid);
    addItem(engine.inv, classTsid, 1);
    if (engine.toolState) receiveToolCopy(engine.toolState, classTsid, Math.max(0, Math.min(MAX_FUEL, Number(fuel) || 0)));
    engine.refreshPack?.();
    return true;
  }

  /** I1277: a home of mine was given up: what the site sends back from it is said once, when it comes (loadOwn). */
  let backUntil = 0;
  async function loadOwn() {
    if (!mp || ownBusy) return;
    ownBusy = true;
    let back = false;
    ownAt = Date.now();
    try {
      const a = await site.mine();
      let changed = false;
      const ids = [];
      for (const row of Array.isArray(a?.placed) ? a.placed : []) {
        if (!isMachineOp(row?.id)) continue;
        ids.push(row.id);
        changed = applyPlaced(row.id, String(row.class || '')) || changed;
      }
      // I1277: picked up for me (a home given up) before this game ever took it out of the pack: out first, then in.
      for (const row of Array.isArray(a?.taken) ? a.taken : []) {
        if (isMachineOp(row?.id) && isMachineOp(row?.op) && !slice.taken.includes(row.op)) changed = applyPlaced(row.id, String(row.class || '')) || changed;
      }
      // Only machines still standing keep their place in the list.
      slice.placed = slice.placed.filter((id) => ids.includes(id));
      for (const row of Array.isArray(a?.taken) ? a.taken : []) {
        if (isMachineOp(row?.op)) back = applyTaken(row.op, String(row.class || ''), row.fuel) || back;
      }
      // I1277: what came out of machines for me that no save of mine has (each once: the ledger's receipts).
      for (const row of Array.isArray(a?.credits) ? a.credits : []) {
        if (isMachineOp(row?.op)) back = receipt(row, 1) || back;
      }
      changed = changed || back;
      if (back && Date.now() < backUntil) {
        say(T.cameBack, 5000);
        engine.pushActivity?.(T.cameBack);
      }
      if (changed) {
        engine.save?.();
        saveStore?.flush?.().catch?.(() => {});
      }
    } catch (err) {
      console.warn('[home-machines]', err?.message || err);
    } finally {
      ownBusy = false;
    }
  }

  /**
   * I1277: home `place` of mine is given up (homes-feature apartmentGiveBack, treehouseGiveBack, lotGiveBack). Online
   * the site gave its machines back as it settled that (HomeMachines::giveBack): asked for now, and again shortly in
   * case the sale is still on its way. Solo: each comes back to the pack with its tank, a job in it finished; one part
   * way apart and a Machine Stand as the parts on them. Returns how many stood there (solo).
   */
  function giveBack(place) {
    if (!machineHomeOf(place)) return 0;
    if (mp) {
      backUntil = Date.now() + 60000;
      for (const ms of [0, 4000, 15000]) setTimeout(() => { if (Date.now() < backUntil) loadOwn(); }, ms);
      return 0;
    }
    const gone = slice.machines.filter((m) => m.place === place);
    if (!gone.length) return 0;
    slice.machines = slice.machines.filter((m) => m.place !== place);
    const give = (items) => {
      for (const [cls, n] of Object.entries(items || {})) {
        ensureItem(cls);
        addItem(engine.inv, cls, n);
      }
    };
    for (const row of gone) {
      if (row.job) {
        const outputs = jobOutputs(RECIPE_CATALOG[row.job.key], row.job.qty);
        const at = Date.now();
        row.job.readyAt = Math.min(row.job.readyAt, at);
        if (slice.jobs[row.id]) slice.jobs[row.id].readyAt = Math.min(slice.jobs[row.id].readyAt, at);
        settleSolo(row, outputs, at);
      }
      for (const c of Object.values(row.contents || {})) give(c?.items);
      if (isAssembled(row)) {
        give({ [row.classTsid]: 1 });
        if (engine.toolState) receiveToolCopy(engine.toolState, row.classTsid, row.fuel);
      } else give(partsOn(row));
      machines.delete(row.id);
    }
    engine.refreshPack?.();
    say(T.cameBack, 5000);
    engine.pushActivity?.(T.cameBack);
    last = `back:${place}:${gone.length}`;
    engine.save?.();
    publish();
    return gone.length;
  }

  /** finishMakingKnown for my own job, wherever I am: the iMG and the badge counters (the output waits in the machine). */
  function creditJobs(t) {
    for (const [op, job] of Object.entries(slice.jobs)) {
      if (t < job.readyAt) continue;
      delete slice.jobs[op];
      const recipe = RECIPE_CATALOG[job.key];
      const hold = { ...job.held };
      const scratch = tankOf({ classTsid: job.classTsid, fuel: MAX_FUEL });
      const res = engine.makeStationJob?.({ key: job.key, qty: job.qty, hold, tool: job.classTsid, toolState: scratch }) || { made: 0, xp: 0, msgs: [] };
      // finishMakingKnown 915-918: the "pick up your stuff soon" warning only away from your own home (a machine room is nobody's).
      const ownHome = !isRoomPlace(job.place) && (!mp || job.owner === Number(me()));
      const line = ownHome ? machineMadeLine(recipe?.name || job.key, job.qty, res.xp).replace(/ Make sure to pick up your stuff soon, or it might disappear!$/, '') : machineMadeLine(recipe?.name || job.key, job.qty, res.xp);
      engine.pushActivity?.(line);
      engine.playSound?.('READY', { volume: 0.55 });
      last = `done:${job.machine}`;
      const e = drawn.get(job.machine);
      if (e?.target) engine.say?.(e.target, CALL_PLAYER_LINES[Math.floor(Math.random() * CALL_PLAYER_LINES.length)], 3000);
      else engine.toast?.(`${machineLabel(job.classTsid)}: ${line}`, 4200);
      // onMakingComplete: a machine in a machine room rolls the Altar bonus for its maker (isInCraftingAltar).
      if (placeIsAltar(job.place) && res.made > 0) payAltarBonus(engine, job.classTsid, recipe?.id ?? '', res.made, job.place);
      // The site settles it (the owner's share too) when anyone next looks: ask now.
      if (mp && job.machine) {
        if (home && machines.has(job.machine) && (home.kind === 'room' || Number(home.owner) === job.owner)) act('check', machines.get(job.machine));
        else if (isRoomPlace(job.place)) site.room(job.place).catch(() => {});
        else site.machines(job.owner, String(job.place || '')).catch(() => {});
      }
      engine.save?.();
    }
  }

  // —— Acts ——

  function send(verb, m, extra = {}, { retried = false } = {}) {
    // R6 (#1688 device error): an async callback (e.g. startJob after saveStore.flush) may fire after leaving the room.
    if (!home) return false;
    if (!client || client.state !== 'online') {
      say(offlineLine(client));
      return false;
    }
    req += 1;
    sent.set(req, { verb, id: m?.id || '', at: Date.now(), extra, retried });
    // In a room the act names the machine's owner (a place names me: I set my own down).
    const owner = home.kind === 'room' ? Number(m ? m.owner : me()) : Number(home.owner);
    const ok = client.send('home_machine', { req, owner, verb, ...(m ? { id: m.id } : {}), ...extra });
    if (ok === false) {
      sent.delete(req);
      say(offlineLine(client));
      return false;
    }
    last = `sent:${verb}:${m?.id || extra.class || ''}`;
    publish();
    return true;
  }

  function act(verb, m, extra = {}) {
    if (mp && m && (verb === 'disassemble' || verb === 'disassemble_full' || verb === 'pickup' || BUILD_VERBS.has(verb))) {
      apartAsks.set(m.id, { classTsid: m.classTsid, step: m.step, loose: m.loose === true, fuel: m.fuel, assembler: m.assembler || '', disassembler: m.disassembler || '', part: extra.class || '' });
    }
    if (mp) return send(verb, m, extra);
    return solo(verb, m, extra);
  }

  /** The Make panel's Make on a placed machine: the ingredients go in and the job starts. */
  function startJob(m, { key, recipe, qty }) {
    const t = Date.now();
    const cur = machines.get(m.id) || m;
    if (jobRunning(cur.job, t)) {
      say(cur.job.user === me() ? `The machine is still running. ${secondsToString(Math.round((cur.job.readyAt - t) / 1000))} remaining.` : `Someone else is using this. ${secondsToString(Math.round((cur.job.readyAt - t) / 1000))} remaining.`);
      return false;
    }
    if (seen(cur, t).waiting.includes(me())) {
      say(T.collectFirst);
      return false;
    }
    const n = Math.max(1, Math.floor(Number(qty) || 1));
    if (n > jobLimit(recipe.taskLimit, upgrades())) {
      say(T.tooMany);
      return false;
    }
    const need = jobFuel(cur.classTsid, recipe.toolWear, n, upgrades());
    if (cur.fuel < Math.max(1, need)) {
      say(T.noFuel(machineLabel(cur.classTsid)));
      return false;
    }
    if (mp) {
      // #689: offline the act can't go: say so and keep the Make panel open (false), as a refusal does.
      if (!client || client.state !== 'online') {
        say(offlineLine(client));
        return false;
      }
      // The ledger counts what the last save held: write it first, then ask.
      // R6 (#1688 device error): cancel cleanly if the player left or switched homes while flush() was in flight.
      const expectedHome = home;
      const go = () => {
        if (!home || home !== expectedHome) return;
        send('use', cur, { key, qty: n });
      };
      const f = saveStore?.flush?.();
      if (f?.then) f.then(go, go);
      else go();
      return true;
    }
    return solo('use', cur, { key, recipe, qty: n, need });
  }

  function useMachine(m) {
    engine.openMakeStation?.({
      tool: m.classTsid,
      toolState: tankOf(m),
      homeMachine: m.id,
      startJob: (job) => startJob(m, job),
    });
    last = `use:${m.id}`;
    publish();
  }

  function pickUp(m) {
    if (packPickupRefused(engine, m.classTsid)) return;
    if (othersInside(m, me()) && engine.prompt) {
      engine.prompt({ modal: true, text: T.othersInside, choices: [{ label: 'Yes', value: true }, { label: 'No', value: false }], onChoice: (v) => { if (v === true) act('take', m, { force: true }); } });
      return;
    }
    act('take', m, othersInside(m, me()) ? { force: true } : {});
  }

  /**
   * #781: Disassemble, Fully disassemble and the part's (or folded stand's) Pick up on a placed row, as
   * Glitch did it where it stood (home-machines.js APART, apartAct). Taking apart a machine with other
   * players' output in it destroys that, after verifyDisassemble's question (fuelmaker.js 1570-1585).
   * Online the site does each act (HomeMachines::apart); solo, the slice.
   */
  function apart(m, verb) {
    // R64: the folded stand only; a loose part's pick up never asked for room in Glitch (home-machines.js).
    if (verb === 'pickup' && packPickupRefused(engine, standPickupClass(m))) return;
    const force = (verb === 'disassemble' || verb === 'disassemble_full') && isAssembled(m) && othersInside(m, me());
    if (force && engine.prompt) {
      engine.prompt({ modal: true, text: T.othersInsideApart, choices: [{ label: 'Yes', value: true }, { label: 'No', value: false }], onChoice: (v) => { if (v === true) act(verb, m, { force: true }); } });
      return;
    }
    act(verb, m, force ? { force: true } : {});
  }

  /** What was asked of each row being taken apart online, by its id: the class it was (its last part off counts it). */
  const apartAsks = new Map();

  /** #1408: snapshot what the Magic Rock currently holds (bags.rock) so disassembly overflow can be announced clearly. */
  function rockCounts() {
    const r = engine.query?.('packLayout', engine)?.rock;
    return r && typeof r === 'object' ? { ...r } : {};
  }

  function rockOverflow(before, granted) {
    const after = rockCounts();
    const out = [];
    for (const [cls, n] of Object.entries(granted || {})) {
      if (n <= 0) continue;
      const went = Math.min(n, Math.max(0, (Number(after[cls]) || 0) - (Number(before[cls]) || 0)));
      if (went > 0) out.push(partLabel(cls));
    }
    return out;
  }

  function rockNotice(names) {
    if (!names.length) return '';
    const list = names.length <= 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return `Your pack is full! Your ${list} went to the Magic Rock and will return as soon as you free up bag space.`;
  }

  /** An act settled (solo, or the site's answer): the energy, the sound, the line, and the quest's count. */
  function apartDone(verb, before, res, { granted = res.items, rockBefore = null } = {}) {
    if (res.energy) loseEnergy(engine.pc, res.energy);
    if (res.sound) engine.playSound?.(res.sound);
    // onUninstallPart 911-916: the last part off counts machines_disassembled (Machine Shop Pit Stop's half).
    if (res.done && res.counts !== false) engine.achievement?.(`machines_disassembled:${res.done}`, 1);
    // Austin 2026-11-29: Machine Shop Pit Stop completes when the stand is folded at the end, as in Glitch
    // (machine_stand.js 496-501 calls onDisassembled, 804-809; engineering_assemble_machine.js 83-90 sets the
    // flag when the run's machine was assembled), not when the last part comes off.
    if (res.folded) engine.achievement?.('machine_stand_folded', 1);
    engine.updateHud?.();
    engine.refreshPack?.();
    const got = granted && typeof granted === 'object' ? granted : {};
    const wentRock = rockBefore ? rockOverflow(rockBefore, got) : [];
    // #1408: only announce parts actually granted (never claim a part was picked up when 0 items were granted).
    if (res.part) {
      if ((got[res.part] || 0) > 0) {
        const line = wentRock.length ? rockNotice(wentRock) : T.partPicked(partLabel(res.part));
        say(line, wentRock.length ? 8000 : 2400);
        engine.pushActivity?.(line);
      }
    } else if (verb === 'disassemble_full') {
      engine.pushActivity?.(`You took the ${machineLabel(before)} apart.`);
      if (wentRock.length) {
        const line = rockNotice(wentRock);
        say(line, 8000);
        engine.pushActivity?.(line);
      }
    }
    last = `apart:${verb}:${res.row ? `${res.row.classTsid}@${res.row.step}${res.row.loose ? 'L' : ''}` : 'gone'}`;
  }

  /**
   * Parts back on where it stands (home-machines.js BUILD, buildAct): Add component on the standing stand,
   * Place and Install on a machine part way built, Assemble on the folded stand, Assemble a <machine>
   * with Master Assembler. Online the site does each (HomeMachines::build) and takes the parts from the
   * ledger; solo, the slice and the pack.
   */
  function build(m, verb, cls = '') {
    const res = buildAct(m, verb, cls, { actor: me() });
    if (!res.ok) {
      say(res.text);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
      last = `no:${verb}:${res.why}`;
      publish();
      return false;
    }
    for (const [c, n] of Object.entries(res.spend)) {
      if (countItem(engine.inv, c) < n) {
        say(verb === 'add' ? (isStandRow(m) ? T.addNone : T.noNextPart) : T.ingredients);
        last = `no:${verb}:pack`;
        publish();
        return false;
      }
    }
    // add component asks for more than 20 energy though it spends none (machine_stand.js:60).
    const need = verb === 'add' && isStandRow(m) ? ADD_ENERGY : res.energy;
    if (need && (engine.pc?.energy || 0) <= need) {
      say(verb === 'stand_assemble' ? T.standAssembleEnergy : T.energy);
      last = `no:${verb}:energy`;
      publish();
      return false;
    }
    return act(verb, m, cls ? { class: cls } : {});
  }

  /** A parts-back act settled (solo, or the site's answer): the energy, the sound, the line, the count. */
  function buildDone(verb, res) {
    if (res.energy) loseEnergy(engine.pc, res.energy);
    if (res.sound) engine.playSound?.(res.sound);
    // buildVerbMessage (item.js 26-76): "You assembled a Machine Stand." (machine_stand.js:721), "You placed
    // a Fuelmaker Core." (the part's place, 640), "You installed a Fuelmaker." (fuelmaker.js:288);
    // Master Assembler's autoAssemble says nothing (760-768).
    const line = verb === 'stand_assemble' ? 'You assembled a Machine Stand.'
      : verb === 'add' ? `You placed ${withArticle(partLabel(Object.keys(res.spend)[0] || ''))}.`
        : verb === 'install' ? `You installed ${withArticle(machineLabel(res.row?.classTsid || ''))}.` : '';
    if (line) {
      say(line);
      engine.pushActivity?.(line);
    }
    // onAssembled 1279-1282: machines_assembled for the stand's assembler (the Pit Stop's first half).
    if (res.done && res.counts) engine.achievement?.(`machines_assembled:${res.done}`, 1);
    // #781 (lane pitfix): built on a stand left standing, it counts for nobody (as Glitch); say why.
    else if (res.done && engine.questState?.active?.[PIT_STOP_QUEST]) {
      say(PIT_STOP_NOT_COUNTED);
      engine.pushActivity?.(PIT_STOP_NOT_COUNTED);
    }
    engine.updateHud?.();
    engine.refreshPack?.();
    last = `build:${verb}:${res.row ? `${res.row.classTsid}@${res.row.step}${res.row.loose ? 'L' : ''}` : 'gone'}`;
  }

  /**
   * #557: `count` Fuel Cells from Refuel's How many?. Online the realtime server takes one cell or all
   * that fit (home_machine refuel, `all`): all of them asks for all, any other count goes one at a
   * time, the next asked when the last has settled (onDone, refuelMore).
   */
  let refuelMore = null;
  function refuel(m, count = 1) {
    const n = Math.max(1, Math.floor(Number(count)) || 1);
    if (mp) {
      const most = Math.min(Math.floor((MAX_FUEL - m.fuel) / FUEL_PER_CELL), countItem(engine.inv, FUEL_CELL));
      const all = n > 1 && n >= most;
      refuelMore = all || n === 1 ? null : { id: m.id, left: n - 1 };
      sendRefuel(m, all);
      return;
    }
    solo('refuel', m, { count: n });
  }

  function sendRefuel(m, all = false) {
    const go = () => send('refuel', m, all ? { all: true } : {});
    const f = saveStore?.flush?.();
    if (f?.then) f.then(go, go);
    else go();
  }

  /** Why a machine (or a Machine Stand) can't go down where you are: which places take one. */
  function notHere(stand) {
    const s = homesFeature._state?.()?.scene;
    if (s?.room === 'interior' && s.model && engine.homeContext?.()?.inHome) return T.placeEstate;
    return stand ? T.standHome : T.placeHome;
  }

  /**
   * Set a machine down from the pack: `copy`, the one its menu was about (its place among the class's copies).
   * G1303 (#669): `dropX`, a world x, is where a Decoration Mode drag let it go (HandOfDecorator.as
   * dropItemFromPackOnTargetPlatform 1673-1690 sent drop_x / drop_y and takeable.js 164-170 put it
   * there); without it, at your feet (takeable.js:164 dest_x = pc.x). The 200 px is from you either way
   * (placeCheck `from`: canDrop's findCloseStack measured from the player). Online the act carries where
   * this place's x 0 and walk line are as drawn here (ox, oy): the realtime server reads where you stand
   * from its own record of your moves against them and the site measures the 200 px from there
   * (home_machines.go machineFromPos, HomeMachines::placeWhy), the same rule as here.
   */
  function placeFromPack(classTsid, copy = null, dropX = null) {
    const at = where();
    // #781 (reopened): the folded Machine Stand goes down as a machine does, only at home (its Assemble
    // and Pick up are the owner's or a key-holder's, never in a machine room), with Engineering
    // (machine_stand.js place conditions 563-566), and stays the owner's: never a floor stack.
    const stand = classTsid === MACHINE_STAND;
    if (!at || at.kind === 'visit' || !home || home.kind !== at.kind || (stand && at.kind === 'room')) return say(notHere(stand), 3600);
    // I1277: a Bottletree apartment's rooms are on several levels, and a machine remembers none.
    if (at.bog) return say(T.placeBog, 2600);
    if (countItem(engine.inv, classTsid) < 1) return false;
    if (stand && !(engine.learnedSkills || []).includes(ASSEMBLY_SKILL)) return say(T.engineering, 2600);
    const p = engine.player;
    const feet = Math.round((p?.x || 0) - home.x0);
    const rx = Number.isFinite(dropX) ? Math.round(dropX - home.x0) : feet;
    // #774: measured from the line you stand on (the back yard's ground in the yard, the floor indoors).
    const line = groundAt(feet);
    const from = { rx: feet, dy: Number.isFinite(p?.y) ? p.y - line : 0 };
    const check = placeCheck({ machines: [...machines.values()], rx, layout: home.layout, span: home.span, classTsid, fixed: home.fixed || [], from, blocks: yardBlocks(), place: home.place });
    if (!check.ok) return say(check.msg, 2600);
    const one = !stand && Number.isInteger(copy) && copy >= 0 && copy < countItem(engine.inv, classTsid) ? copy : null;
    const fuel = !stand && engine.toolState ? takeToolCopy(engine.toolState, classTsid, { copy: one ?? undefined, take: false }) : null;
    if (mp) {
      if (!client || client.state !== 'online') {
        say(offlineLine(client));
        return false;
      }
      placing = one != null && Number.isFinite(fuel) ? { classTsid, pick: { copy: one, copies: [one], r: fuel, t: null } } : null;
      const origin = Number.isFinite(home.x0) && Number.isFinite(line) ? { ox: home.x0, oy: line } : {};
      // #1408: flush the save before placing (as startJob/sendRefuel do) so a freshly-assembled machine's
      // parts are banked in BUILT before HomeMachines::backing runs.
      const go = () => send('place', null, { class: classTsid, rx: check.rx, ...origin, ...(Number.isFinite(fuel) ? { fuel: Math.max(0, Math.min(MAX_FUEL, Math.round(fuel))) } : {}) });
      const f = saveStore?.flush?.();
      if (f?.then) {
        f.then(go, go);
        return true;
      }
      return go();
    }
    return solo('place', null, { classTsid, rx: check.rx, copy: one });
  }

  // —— #730: the owner slides a placed machine along its floor ——

  /**
   * Whether I may slide this machine here (Austin 2026-11-27: "slide them as Glitch: drag to move, no
   * 200 px rule on a move"). Glitch: a machine is pickupable, so a press on it drags in play
   * (LocationInputHandler.as _locMouseDownHandler 431-435) and in Decoration Mode (HandOfDecorator.as
   * onMouseDown 2411-2427, startWithItemFromLocation 1259), and the drop lands precisely only where you
   * can decorate (locDragStartHandler 551-557): your own house or Tower (WorldModel.as 59, location.js
   * 2699-2706), and the move is the owner's (main.js doModifyItem 4853: "You are not at home"). So
   * never a visitor or a key-holder, never the home street or a machine room.
   */
  function canSlide(id) {
    const e = drawn.get(String(id || ''));
    const at = where();
    return Boolean(e && home && at && at.kind === 'own' && home.kind === 'own' && at.key === home.key && slidePlace(home.place) && String(home.owner) === me());
  }

  /** Slide machine `id` to room x `rx` on its floor (kept between the inner walls); its job and tank go with it. */
  function move(id, rx) {
    const m = machines.get(String(id || ''));
    if (!m || !canSlide(m.id)) return false;
    const check = moveCheck({ rx, span: home.span, place: home.place, blocks: yardBlocks() });
    if (!check.ok) {
      say(check.msg, 2600);
      return false;
    }
    if (check.rx === m.rx) {
      placeDrawn(m.id);
      return true;
    }
    if (mp) {
      // Drawn where it was let go until the site answers (onDone puts it back on a refusal).
      const e = drawn.get(m.id);
      if (e && !e.sprite.destroyed) standAt(e.sprite, check.rx);
      return send('move', m, { rx: check.rx });
    }
    return solo('move', m, { rx: check.rx });
  }

  /** A machine drawn where it stands (after a slide that went nowhere or was refused). */
  function placeDrawn(id) {
    const e = drawn.get(id);
    const m = machines.get(id);
    if (e && m && home && !e.sprite.destroyed) standAt(e.sprite, m.rx);
  }

  /** The game canvas's client point in the world the machines are drawn in (homes-feature worldPoint). */
  function worldAt(ev) {
    const canvas = ev.target;
    const r = canvas?.getBoundingClientRect?.();
    if (!r?.width || !engine.entityLayer?.toLocal || !engine.PIXI?.Point) return null;
    const k = (engine.camera?.w || 960) / r.width;
    return engine.entityLayer.toLocal(new engine.PIXI.Point((ev.clientX - r.left) * k, (ev.clientY - r.top) * k));
  }

  /** The machine I may slide under a pointer on the game canvas, or null. */
  function slidableAt(ev) {
    if (ev.target?.tagName !== 'CANVAS' || home?.kind !== 'own' || !slidePlace(home.place) || drawn.size === 0) return null;
    const p = worldAt(ev);
    const t = p ? engine.interactableAt?.(p.x, p.y) : null;
    const e = t?.homeMachine ? drawn.get(t.homeMachine) : null;
    return e && canSlide(e.m.id) ? { e, p } : null;
  }

  // Out of Decoration Mode a finger holds still this long first (homes-feature LOOSE_HOLD_MS), so a swipe
  // never moves it. #774: in Decoration Mode it drags at once, as furniture and shelf stacks do there
  // (homes-feature onPressMove), for that mode took the press from the room and a swipe did nothing.
  const SLIDE_HOLD_MS = 350;
  function onSlideDown(ev) {
    if (slide || (ev.pointerType === 'mouse' && (ev.button !== 0 || ev.ctrlKey))) return;
    const editing = homesFeature.homeEditMode?.() || null;
    if (editing && editing !== 'decorate') return;
    // A slide starts wherever a click on the world would act (worldPress's gates), so a New Quest card
    // or a notice up on the screen doesn't turn the drag into a text selection.
    if (!editing && (engine.worldPressBlocked ? engine.worldPressBlocked() || engine.acting?.() : engine.busy?.({ ignoreHome: true }))) return;
    const hit = slidableAt(ev);
    if (!hit) return;
    const deco = editing === 'decorate';
    const touch = ev.pointerType !== 'mouse';
    slide = { id: hit.e.m.id, pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, touch, held: !touch || deco, dragging: false, deco, grabDx: hit.e.sprite.x - hit.p.x, rx: hit.e.m.rx };
    if (!slide.held) {
      const mine = slide;
      mine.timer = setTimeout(() => { mine.held = true; }, SLIDE_HOLD_MS);
    }
    if (slide.deco) {
      ev.stopPropagation();
      ev.preventDefault();
    }
    // Out of Decoration Mode the press goes on to the world: a click still opens the machine's menu.
    window.addEventListener('pointermove', onSlideMove, true);
    window.addEventListener('pointerup', onSlideUp, true);
    window.addEventListener('pointercancel', onSlideUp, true);
  }

  function onSlideMove(ev) {
    if (!slide || ev.pointerId !== slide.pointerId) return;
    const e = drawn.get(slide.id);
    if (!e || e.sprite.destroyed || !home) return endSlide();
    if (!slide.dragging) {
      const moved = Math.hypot(ev.clientX - slide.x, ev.clientY - slide.y);
      if (slide.touch && !slide.held) {
        if (moved > LONG_PRESS_SLOP) endSlide();
        return;
      }
      if (moved < DRAG_DIST) return;
      slide.dragging = true;
      // The press opened the machine's menu (out of Decoration Mode): the drag takes over.
      engine.closeVerbMenu?.();
      e.sprite.alpha = 0.85;
      engine.setData?.('hmSlide', slide.id);
    }
    ev.preventDefault();
    const p = worldAt(ev);
    if (!p) return;
    const check = moveCheck({ rx: p.x + slide.grabDx - home.x0, span: home.span, place: home.place });
    if (!check.ok) return;
    slide.rx = check.rx;
    standAt(e.sprite, check.rx);
  }

  function onSlideUp(ev) {
    if (!slide || ev.pointerId !== slide.pointerId) return;
    const was = slide;
    endSlide();
    if (!was.dragging) return;
    if (was.deco) ev.stopPropagation();
    if (ev.type === 'pointercancel') return placeDrawn(was.id);
    if (!move(was.id, was.rx)) placeDrawn(was.id);
  }

  function endSlide() {
    if (slide) {
      clearTimeout(slide.timer);
      const e = drawn.get(slide.id);
      if (e?.sprite && !e.sprite.destroyed) e.sprite.alpha = 1;
    }
    slide = null;
    engine.setData?.('hmSlide', '');
    if (typeof window === 'undefined' || !window.removeEventListener) return;
    window.removeEventListener('pointermove', onSlideMove, true);
    window.removeEventListener('pointerup', onSlideUp, true);
    window.removeEventListener('pointercancel', onSlideUp, true);
  }

  /** A hand over a machine you can slide (HandOfDecorator updateHighlightedLISView: what you could lift shows it). */
  let grabCursor = null;
  function onSlideHover(ev) {
    if (ev.pointerType !== 'mouse' || slide || ev.buttons) return;
    const hit = ev.target?.tagName === 'CANVAS' ? slidableAt(ev) : null;
    if (hit) {
      ev.target.style.cursor = 'grab';
      grabCursor = ev.target;
    } else if (grabCursor) {
      if (grabCursor.style.cursor === 'grab') grabCursor.style.cursor = '';
      grabCursor = null;
    }
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pointerdown', onSlideDown, true);
    window.addEventListener('pointermove', onSlideHover);
  }

  // —— Solo: the rules on the slice ——

  function newId() {
    const hex = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    return `hm-${hex}`;
  }

  function soloSaved() {
    // This place's machines as they stand, the rest of the home's as they were.
    slice.machines = [...slice.machines.filter((row) => row.place !== home?.place), ...machines.values()];
    engine.save?.();
    publish();
  }

  function solo(verb, m, extra) {
    const t = Date.now();
    if (verb === 'place') {
      const stand = extra.classTsid === MACHINE_STAND;
      if (Number.isInteger(extra.copy)) engine.query?.('packTakeUnit', extra.classTsid, extra.copy, 1, engine);
      const fuel = stand ? 0 : engine.toolState ? takeToolCopy(engine.toolState, extra.classTsid, Number.isInteger(extra.copy) ? { copy: extra.copy } : {}) : 50;
      removeItem(engine.inv, extra.classTsid, 1);
      engine.refreshPack?.();
      const row = { id: newId(), classTsid: extra.classTsid, owner: '', ownerName: '', place: home.place, rx: extra.rx, fuel: Math.max(0, Math.min(MAX_FUEL, Math.round(Number(fuel) || 0))), music: true, job: null, contents: {}, waiting: [] };
      // #781 (reopened): the stand goes down folded (takeable_drop of the pack stand), to be stood up by Assemble.
      if (stand) Object.assign(row, { step: 0, loose: false });
      machines.set(row.id, row);
      drawOne(row);
      say(T.placed(machineLabel(row.classTsid)));
      engine.pushActivity?.(T.placed(machineLabel(row.classTsid)));
      last = `placed:${row.id}`;
      soloSaved();
      return true;
    }
    const row = machines.get(m.id);
    if (!row) return false;
    if (verb === 'use') {
      const held = takeJobIngredients(engine.inv, extra.recipe, extra.qty, { count: countItem, remove: removeItem });
      if (!held) {
        say(T.ingredients);
        return false;
      }
      const ms = machineJobMs(extra.recipe.waitMs, extra.qty, 1);
      row.job = { user: ME_SOLO, key: extra.key, recipeId: String(extra.recipe.id ?? ''), name: extra.recipe.name || extra.key, qty: extra.qty, held, need: extra.need, startedAt: t, readyAt: t + ms };
      slice.jobs[row.id] = { key: extra.key, qty: extra.qty, classTsid: row.classTsid, readyAt: t + ms, held, owner: 0, machine: row.id, place: row.place };
      const live = drawn.get(row.id);
      if (live) playMachineOutputOverlay(engine, live.sprite || live.target?.sprite, row.classTsid, extra.key || extra.recipe?.id);
      engine.toast?.(`${machineLabel(row.classTsid)}: making ${row.job.name} (x${extra.qty}), ${secondsToString(Math.round(ms / 1000))} to go.`, 2800);
      engine.refreshPack?.();
      last = `start:${row.id}:${extra.key}x${extra.qty}`;
      soloSaved();
      return true;
    }
    if (verb === 'collect') {
      settleSolo(row, jobOutputs(RECIPE_CATALOG[row.job?.key], row.job?.qty), t);
      const items = row.contents[ME_SOLO]?.items;
      if (!items) return false;
      delete row.contents[ME_SOLO];
      row.waiting = Object.keys(row.contents);
      for (const [cls, n] of Object.entries(items)) {
        ensureItem(cls);
        addItem(engine.inv, cls, n);
      }
      collected(row, items);
      soloSaved();
      return true;
    }
    if (verb === 'refuel') {
      const fit = Math.floor((MAX_FUEL - row.fuel) / FUEL_PER_CELL);
      const cells = Math.min(countItem(engine.inv, FUEL_CELL), fit, Math.max(1, Math.floor(Number(extra.count)) || 1));
      if (fit < 1) return say(`There is not enough space for a fuel cell. Current level: ${row.fuel}/${MAX_FUEL}`);
      if (cells < 1) return say("You don't have any fuel cells.");
      removeItem(engine.inv, FUEL_CELL, cells);
      row.fuel = Math.min(MAX_FUEL, row.fuel + cells * FUEL_PER_CELL);
      refuelled(row, cells);
      soloSaved();
      return true;
    }
    if (verb === 'disassemble' || verb === 'disassemble_full' || verb === 'pickup') {
      settleSolo(row, jobOutputs(RECIPE_CATALOG[row.job?.key], row.job?.qty), t);
      if (jobRunning(row.job, t)) return say(row.job.user === ME_SOLO ? T.stillRunning : T.someoneElse);
      const res = apartAct(row, verb, { actor: ME_SOLO });
      if (!res.ok) return say(T.failed);
      if ((engine.pc?.energy || 0) <= res.energy) return say(T.energy);
      const rockBefore = rockCounts();
      for (const [cls, n] of Object.entries(res.items)) {
        ensureItem(cls);
        addItem(engine.inv, cls, n);
      }
      if (res.row) {
        delete slice.jobs[row.id];
        setMachine({ ...res.row, contents: res.row.contents || {}, waiting: Object.keys(res.row.contents || {}) });
      } else dropMachine(row.id);
      apartDone(verb, row.classTsid, res, { granted: res.items, rockBefore });
      soloSaved();
      return true;
    }
    if (BUILD_VERBS.has(verb)) {
      const res = buildAct(row, verb, extra.class || '', { actor: ME_SOLO });
      if (!res.ok) return say(res.text);
      for (const [cls, n] of Object.entries(res.spend)) removeItem(engine.inv, cls, n);
      delete slice.jobs[row.id];
      setMachine({ ...res.row, contents: res.row.contents || {}, waiting: Object.keys(res.row.contents || {}) });
      buildDone(verb, res);
      soloSaved();
      return true;
    }
    if (verb === 'take') {
      settleSolo(row, jobOutputs(RECIPE_CATALOG[row.job?.key], row.job?.qty), t);
      if (jobRunning(row.job, t)) return say(T.stillRunning);
      ensureItem(row.classTsid);
      addItem(engine.inv, row.classTsid, 1);
      if (engine.toolState) receiveToolCopy(engine.toolState, row.classTsid, row.fuel);
      engine.refreshPack?.();
      dropMachine(row.id);
      say(T.pickedUp(machineLabel(row.classTsid)));
      engine.pushActivity?.(T.pickedUp(machineLabel(row.classTsid)));
      last = `taken:${row.id}`;
      soloSaved();
      return true;
    }
    if (verb === 'music') {
      row.music = extra.on === true;
      soloSaved();
      return true;
    }
    if (verb === 'move') {
      // #730: the same machine, where it was let go (doModifyItem: apiPutItemIntoPosition), its job and tank with it.
      row.rx = extra.rx;
      placeDrawn(row.id);
      last = `moved:${row.id}:${row.rx}`;
      soloSaved();
      return true;
    }
    return false;
  }

  function collected(m, items) {
    const e = drawn.get(m.id);
    if (e) e.collectedAt = Date.now();
    engine.playSound?.('COLLECT', { volume: 0.6 });
    const line = collectLine(m.classTsid, items);
    engine.pushActivity?.(line);
    say(line);
    engine.updateHud?.();
    engine.refreshPack?.();
    last = `collected:${m.id}`;
  }

  function refuelled(m, cells) {
    engine.achievement?.('machines:refueled', 1);
    // refuel 549-551: refueled_for_others away from your own home (a visit, or a machine room).
    if (home && home.kind !== 'own') engine.achievement?.('machines:refueled_for_others', 1);
    const msg = `You added ${cells} Fuel Cell${cells === 1 ? '' : 's'}. Fuel: ${m.fuel}/${MAX_FUEL}.`;
    say(msg);
    engine.pushActivity?.(msg);
    engine.updateHud?.();
    last = `refuel:${m.id}:${m.fuel}`;
  }

  // —— The server's answers ——

  function applyGoods(goods, sign) {
    for (const row of Array.isArray(goods?.items) ? goods.items : []) {
      const cls = String(row?.c || '');
      const n = Math.max(0, Math.floor(Number(row?.n) || 0));
      if (!cls || !n) continue;
      if (sign > 0) {
        ensureItem(cls);
        addItem(engine.inv, cls, n);
      } else removeItem(engine.inv, cls, Math.min(n, countItem(engine.inv, cls)));
    }
  }

  /** A receipt's goods ({ items: [{ c, n }] }) as { class: count } for the collect line (#921). */
  function goodsCounts(goods) {
    const out = {};
    for (const row of Array.isArray(goods?.items) ? goods.items : []) {
      const cls = String(row?.c || '');
      const n = Math.max(0, Math.floor(Number(row?.n) || 0));
      if (cls && n) out[cls] = (out[cls] || 0) + n;
    }
    return out;
  }

  function receipt(r, sign) {
    if (!r?.op || engine.query?.('ledgerReceipt', String(r.op), engine) === false) return false;
    applyGoods(sign > 0 ? r.got : r.gave, sign);
    engine.refreshPack?.();
    engine.updateHud?.();
    return true;
  }

  /**
   * #465: in your own home the server answers "You need to be in their home" when it does not
   * have you on your home street (home_machines.go machinePlace: cl.Street() is not HOME_<you>).
   * Stand on it again and ask once more; a second refusal says why.
   */
  function retryAway(msg, ask) {
    if (msg.why !== 'away' || !ask || ask.retried || home?.kind !== 'own' || Number(msg.owner) !== Number(me())) return false;
    if (!engine.homeContext?.().inHome) return false;
    const street = engine.query?.('realtimeStreet', engine);
    if (!street || !engine.player) return false;
    client.join({ street, ...poseOf(engine.player), look: lookOf(engine) });
    let done = false;
    const again = () => {
      if (done) return;
      done = true;
      off?.();
      send(ask.verb, ask.id ? machines.get(ask.id) || { id: ask.id } : null, ask.extra, { retried: true });
    };
    // The server's street answer (realtime-client 'roster'), or a short wait if none comes.
    const off = client.on?.('roster', again);
    setTimeout(again, 2000);
    last = `rejoin:${msg.verb}`;
    return true;
  }

  function onDone(msg) {
    // #1507: fixed Community Machine Room messages belong exclusively to machine-rooms-feature.js.
    if (Number(msg?.owner) === 0 || Number(msg?.req) >= 500_000_000) return;
    const ask = sent.get(Number(msg.req));
    sent.delete(Number(msg.req));
    const offset = Date.now() - (Number(msg.now) || Date.now());
    const m = normalizeMachine(msg.machine, offset);
    const here = isHere(msg.owner, m, msg.gone);
    if (msg.status !== 'settled' && retryAway(msg, ask)) {
      publish();
      return;
    }
    if (msg.status !== 'settled') {
      if (msg.verb === 'refuel') refuelMore = null;
      // #730: a slide refused goes back where it stands.
      if (msg.verb === 'move' && ask?.id) placeDrawn(ask.id);
      if (ask?.id) apartAsks.delete(ask.id);
      last = `no:${msg.verb}:${msg.why || ''}`;
      say(String(msg.text || T.failed), 3000);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
      if (here && m) setMachine(m);
      publish();
      return;
    }
    const verb = String(msg.verb || ask?.verb || '');
    if (verb === 'place' && m) {
      // #781 (reopened): a Machine Stand is a ledger class: the site took it from the ledger, and its
      // receipt takes it from the pack once (a machine leaves by the slice's placed list, applyPlaced).
      if (m.classTsid === MACHINE_STAND) receipt(msg.receipt, -1);
      applyPlaced(m.id, m.classTsid);
      if (here) setMachine(m);
      say(T.placed(machineLabel(m.classTsid)));
      engine.pushActivity?.(T.placed(machineLabel(m.classTsid)));
      last = `placed:${m.id}`;
    } else if (verb === 'take' && msg.taken) {
      applyTaken(String(msg.taken.op || msg.op || ''), String(msg.taken.class || ''), msg.taken.fuel);
      if (msg.gone) dropMachine(String(msg.gone));
      say(T.pickedUp(machineLabel(String(msg.taken.class || ''))));
      engine.pushActivity?.(T.pickedUp(machineLabel(String(msg.taken.class || ''))));
      last = `taken:${msg.gone}`;
    } else if (verb === 'disassemble' || verb === 'disassemble_full' || verb === 'pickup') {
      // #781: the site did the act (HomeMachines::apart); the parts come by its receipt, once.
      const was = apartAsks.get(String(ask?.id || '')) || null;
      apartAsks.delete(String(ask?.id || ''));
      const before = was || { classTsid: m?.classTsid || '', step: 4, loose: false };
      const res = apartAct(before, verb, { actor: me() });
      const rockBefore = rockCounts();
      const fresh = receipt(msg.receipt, 1);
      const got = fresh ? goodsCounts(msg.receipt?.got) : {};
      if (m && here) setMachine(m);
      if (msg.gone) dropMachine(String(msg.gone));
      // Settled once: a retried answer brings the receipt again, which the ledger slice refuses.
      // #1408: pass the receipt's actual granted items so apartDone never claims a part was picked up when 0 items were granted.
      if (was && res.ok && (fresh || !msg.receipt)) apartDone(verb, before.classTsid, { ...res, row: m || null }, { granted: got, rockBefore });
    } else if (BUILD_VERBS.has(verb)) {
      // The site put the part on (HomeMachines::build); it leaves the pack by its receipt, once.
      const was = apartAsks.get(String(ask?.id || '')) || null;
      apartAsks.delete(String(ask?.id || ''));
      const res = was ? buildAct(was, verb, was.part, { actor: me() }) : { ok: false };
      const fresh = receipt(msg.receipt, -1);
      if (m && here) setMachine(m);
      if (was && res.ok && (fresh || !msg.receipt)) buildDone(verb, { ...res, row: m || res.row });
    } else if (verb === 'use' && m) {
      // The ingredients leave the pack once; the job is mine to be credited when it is done.
      receipt(msg.receipt, -1);
      if (m.job && isMachineOp(msg.op)) {
        slice.jobs[msg.op] = { key: ask?.extra?.key || '', qty: m.job.qty, classTsid: m.classTsid, readyAt: m.job.readyAt, held: heldOf(msg.receipt), owner: Number(msg.owner), machine: m.id, place: m.place };
        const live = drawn.get(m.id);
        if (live) playMachineOutputOverlay(engine, live.sprite || live.target?.sprite, m.classTsid, ask?.extra?.key || m.job.recipeId);
        engine.toast?.(`${machineLabel(m.classTsid)}: making ${m.job.name} (x${m.job.qty}), ${secondsToString(Math.round((m.job.readyAt - Date.now()) / 1000))} to go.`, 2800);
      }
      if (here) setMachine(m);
      last = `start:${m.id}`;
    } else if (verb === 'refuel' && m) {
      receipt(msg.receipt, -1);
      if (here) setMachine(m);
      refuelled(m, Number(msg.cells) || 1);
      // #557: the next cell of a How many? count, one at a time.
      const more = refuelMore;
      refuelMore = null;
      if (more && more.id === m.id && more.left > 0 && m.fuel <= MAX_FUEL - FUEL_PER_CELL && countItem(engine.inv, FUEL_CELL) > 0) {
        refuelMore = more.left > 1 ? { id: m.id, left: more.left - 1 } : null;
        sendRefuel(m);
      }
    } else if (verb === 'collect' && m) {
      receipt(msg.receipt, 1);
      if (here) setMachine(m);
      collected(m, goodsCounts(msg.receipt?.got));
    } else if (verb === 'move' && m) {
      if (here) setMachine(m);
      last = `moved:${m.id}:${m.rx}`;
    } else if (m && here) setMachine(m);
    engine.save?.();
    publish();
  }

  function heldOf(r) {
    const out = {};
    for (const row of Array.isArray(r?.gave?.items) ? r.gave.items : []) out[String(row.c)] = Math.max(0, Math.floor(Number(row.n) || 0));
    return out;
  }

  function onChanged(msg) {
    // #1507: fixed Community Machine Room broadcasts belong exclusively to machine-rooms-feature.js.
    if (Number(msg?.owner) === 0 || Number(msg?.req) >= 500_000_000) return;
    const owner = Number(msg.owner);
    if (owner === Number(me())) {
      for (const p of Array.isArray(msg.paid) ? msg.paid : []) {
        const who = Number(p?.user) === Number(msg.by?.id) ? String(msg.by?.name || 'Someone') : 'Someone';
        const cls = machines.get(String(p?.id || ''))?.classTsid || msg.machine?.class || '';
        const line = T.madeAtYours(who, machineLabel(cls));
        engine.pushActivity?.(line);
        last = `paid:${p?.user}:${p?.amount}`;
      }
    }
    const offset = Date.now() - (Number(msg.now) || Date.now());
    const m = normalizeMachine(msg.machine, offset);
    if (!isHere(owner, m, msg.gone)) return publish();
    if (msg.gone) dropMachine(String(msg.gone));
    if (m) setMachine(m);
    publish();
  }

  if (client) {
    client.on('msg:home_machine_done', onDone);
    client.on('msg:home_machine_changed', onChanged);
  }

  // —— Ticking ——

  function tickMachines(t) {
    const p = engine.player;
    for (const e of drawn.values()) {
      const m = seen(e.m, t);
      const sub = machineSubtitle(m, { me: me(), now: t, ownerName: ownerName(m) });
      if (e.target && e.target.subtitle !== sub) e.target.subtitle = sub;
      // onPlayerCollision: come near with your stuff waiting and it calls you.
      const near = p && Math.abs(p.x - e.sprite.x) <= MACHINE_HITBOX.w / 2 && Math.abs((p.y || 0) - e.sprite.y) <= MACHINE_HITBOX.h;
      if (near && !e.near && m.waiting.includes(me()) && !jobRunning(m.job, t) && e.target) engine.say?.(e.target, CALL_PLAYER_LINES[Math.floor(Math.random() * CALL_PLAYER_LINES.length)], 3000);
      e.near = near;
      // Solo: a job done settles on the slice (the output waits; the low fuel bubble).
      if (!mp && e.m.job && !jobRunning(e.m.job, t)) {
        settleSolo(e.m, jobOutputs(RECIPE_CATALOG[e.m.job.key], e.m.job.qty), t);
        if (isLowFuel(e.m.fuel) && e.target) engine.say?.(e.target, LOW_FUEL_LINE, LOW_FUEL_BUBBLE_MS);
        soloSaved();
      }
      // Anyone's job whose time is up: ask the site once, so everyone sees it done.
      if (mp && e.m.job && !jobRunning(e.m.job, t + 400) && !checked.has(`${e.m.id}:${e.m.job.readyAt}`) && e.m.job.user !== me()) {
        checked.add(`${e.m.id}:${e.m.job.readyAt}`);
        setTimeout(() => { if (machines.get(e.m.id)?.job) act('check', machines.get(e.m.id)); }, 1500 + Math.random() * 1500);
      }
    }
    // The hum while a job of mine runs here (onPlayerEnter, onMakingStart).
    const mineRunning = [...drawn.values()].find((e) => jobRunning(e.m.job, t) && e.m.job.user === me());
    const want = mineRunning ? runningSoundKey(mineRunning.m.classTsid, { upgrade: upgrades().includes('metalmaking_music'), musicOn: mineRunning.m.music }) : '';
    if (want !== loopKey) {
      loop?.stop?.();
      if (loopKey === 'METALMAKER' && want !== 'METALMAKER') releaseMusicHold();
      if (want === 'METALMAKER' && !musicHold) musicHold = engine.holdStreetMusic?.() || null;
      loop = want ? engine.playSoundLoop?.(want, { volume: want === 'METALMAKER' ? 0.5 : 0.36 }) || null : null;
      loopKey = want;
    }
    for (const [r, a] of sent) {
      if (t - a.at > ASK_MS) {
        sent.delete(r);
        if (a.verb === 'move' && a.id) placeDrawn(a.id);
        say(T.failed, 2400);
      }
    }
  }

  /** QA (solo): &homemachinedemo=<machine> on your home street: the machine, its skill, Engineering and two jobs' ingredients. */
  function demo(at) {
    const cls = engine.param?.('homemachinedemo');
    if (demoDone || mp || !at || at.kind === 'visit' || !DEMO_ITEMS[cls]) return;
    demoDone = true;
    for (const skill of ['engineering_1', MACHINE_SKILLS[cls]]) if (!(engine.learnedSkills || []).includes(skill)) engine.grantSkill?.(skill);
    if (countItem(engine.inv, cls) < 1 && ![...machines.values()].some((m) => m.classTsid === cls)) {
      ensureItem(cls);
      addItem(engine.inv, cls, 1);
      if (engine.toolState) receiveToolCopy(engine.toolState, cls, 50);
    }
    for (const [id, n] of Object.entries(DEMO_ITEMS[cls])) {
      ensureItem(id);
      const short = n - countItem(engine.inv, id);
      if (short > 0) addItem(engine.inv, id, short);
    }
    engine.refreshPack?.();
    engine.updateHud?.();
    last = `demo:${cls}`;
  }

  return {
    tick(now) {
      const at = where();
      demo(at);
      // Online, my own id is the account's (#1021: not only the socket's welcome): with none, nothing is mine to draw.
      if (mp && !(Number(me()) > 0)) return;
      if (retryAt && Date.now() >= retryAt) {
        retryAt = 0;
        // Machines still drawn from before a rebuild (#404) stay up while the fetch tries again.
        if (mp && home && at && at.key === home.key) loadVisit(at);
        else if (!home) lastKey = '';
      }
      const key = at ? (at.kind === 'own' || at.kind === 'room' ? `${at.key}:${engine.streetTsid}` : at.key) : '';
      const scene = at?.scene || null;
      // Off any machine place (a cleared street keys as ''): nothing is kept for a later visit.
      if (!at) kept = null;
      if (key !== lastKey || scene !== lastScene) {
        // #404: the home rebuilt in place (decorate, cultivate, a door): the same place again. Draw the
        // machines already loaded at once in the new scene's geometry; the fetch below still brings real changes.
        const prev = home && key === lastKey ? home : kept && key === kept.key ? kept.home : null;
        kept = null;
        lastKey = key;
        lastScene = scene;
        clearDrawn();
        home = null;
        if (mp && at && prev) {
          home = { ...prev, ...(at.kind === 'own' ? ownGeometry(at.place) : at.kind === 'room' ? roomGeometry(at.place) : {}) };
          redraw();
        } else machines = new Map();
        if (at) {
          if (mp) loadVisit(at);
          else enterSolo(at);
        }
        publish();
      }
      if (mp && engine.started && (!ownAt || ((at?.kind === 'own' || at?.kind === 'room') && now - ownAt > OWN_FETCH_MS))) loadOwn();
      creditJobs(Date.now());
      for (const e of drawn.values()) drawFrame(e, Date.now());
      if (now - tickAt < 250) return;
      tickAt = now;
      tickMachines(Date.now());
    },
    cleared() {
      for (const e of drawn.values()) if (e.target) engine.unregister?.(e.target);
      drawn = new Map();
      kept = home && lastKey ? { key: lastKey, home } : null;
      home = null;
      lastKey = '';
      loop?.stop?.();
      loop = null;
      loopKey = '';
      releaseMusicHold();
    },
    verbsFor(target) {
      const e = drawn.get(target?.homeMachine);
      if (!e) return null;
      const t = Date.now();
      return placedMachineVerbs(seen(e.m, t), {
        me: me(),
        mayTake: mayTake(e.m),
        learned: engine.learnedSkills || [],
        fuelCells: countItem(engine.inv, FUEL_CELL),
        skillName,
        now: t,
        musicUpgrade: upgrades().includes('metalmaking_music'),
        making: engine.makingNow?.() === true,
        upgrades: upgrades(),
        energy: engine.pc?.energy ?? 0,
        count: (cls) => countItem(engine.inv, cls),
        packFull: (cls) => packPickupFull(engine, cls),
      });
    },
    /** Add component's and Place's pack step (valid_items): the parts that go on next. */
    pickerChoices(target, verbId) {
      const e = drawn.get(target?.homeMachine);
      if (!e || (verbId !== 'add_component' && verbId !== 'place_part')) return null;
      return buildChoices(seen(e.m), (cls) => countItem(engine.inv, cls));
    },
    /** A part dragged onto it goes on next (drop_ok_code: add_chassis 43-49, place 120-127). */
    partFits(target, cls) {
      const e = drawn.get(target?.homeMachine);
      return Boolean(e) && !partWhy(seen(e.m), String(cls || ''));
    },
    /** What its bubble says (js/tend-status.js): the fuel left and what waits in it for me. */
    tendState(target) {
      const e = drawn.get(target?.homeMachine);
      return e ? { fuel: e.m.fuel, waitingClass: waitingClassFor(e.m, me(), RECIPE_CATALOG) } : null;
    },
    runVerb(target, verbId) {
      const e = drawn.get(target?.homeMachine);
      if (!e) return false;
      const m = seen(e.m);
      if (verbId === 'use') useMachine(m);
      else if (verbId === 'collect') act('collect', m);
      // #557: refuel:<n> from Refuel's How many? (plain refuel is one).
      else if (refuelCount(verbId)) refuel(m, refuelCount(verbId));
      else if (verbId === 'machine_pickup') pickUp(m);
      else if (verbId === 'machine_disassemble') apart(m, 'disassemble');
      else if (verbId === 'machine_disassemble_full') apart(m, 'disassemble_full');
      else if (verbId === 'machine_part_pickup') apart(m, 'pickup');
      else if (verbId === 'machine_install') build(m, 'install');
      else if (verbId === 'machine_stand_assemble') build(m, 'stand_assemble');
      else if (/^(add_component|place_part):[a-z_]+$/.test(verbId)) build(m, 'add', verbId.split(':')[1]);
      else if (/^machine_assemble:[a-z]+$/.test(verbId)) build(m, 'assemble_full', verbId.split(':')[1]);
      else if (verbId === 'music_off') act('music', m, { on: false });
      else if (verbId === 'music_on') act('music', m, { on: true });
      else return false;
      return true;
    },
    packVerbs(classTsid) {
      if (!isPlaceableClass(classTsid) || countItem(engine.inv, classTsid) < 1) return [];
      const at = where();
      const ok = Boolean(at) && at.kind !== 'visit' && home?.kind === at.kind;
      if (classTsid === MACHINE_STAND) {
        // #781 (reopened): the pack stand's default verb (machine_stand.js place 507-650: in_pack, is_default),
        // first on its menu; Engineering or it is greyed with the source's words (563-566).
        const here = ok && at.kind !== 'room';
        const skill = (engine.learnedSkills || []).includes(ASSEMBLY_SKILL);
        const reason = !here ? notHere(true) : at.bog ? T.placeBog : skill ? '' : T.engineering;
        return [{ id: 'machine_place', label: T.placeVerb, tooltip: T.standPlaceTip, enabled: !reason, reason, primary: !reason, first: true }];
      }
      return [{ id: 'machine_place', label: T.placeVerb, tooltip: T.placeTip, enabled: ok && !at.bog, reason: !ok ? notHere(false) : at.bog ? T.placeBog : '' }];
    },
    /** R64 (machine_part_base canDrop): the line greying a part's Drop while a machine beside you takes it next, or ''. */
    partDropBlock(cls) {
      const p = engine.player;
      if (!p) return '';
      const near = [...drawn.values()].filter((e) => e.sprite && !e.sprite.destroyed).map((e) => ({ m: seen(e.m), x: e.sprite.x, y: e.sprite.y }));
      const m = partDropMachine(cls, near, { x: p.x, y: p.y, learned: engine.learnedSkills || [] });
      return m ? T.partDrop(apartLabel(m)) : '';
    },
    placeFromPack,
    canSlide,
    move,
    yardMachines,
    /** Tests: the page's listeners off (a fresh session after _reset). */
    dispose() {
      endSlide();
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('pointerdown', onSlideDown, true);
        window.removeEventListener('pointermove', onSlideHover);
      }
    },
    /** QA: where a machine is drawn (world x), or null. */
    drawnX: (id) => drawn.get(String(id || ''))?.sprite?.x ?? null,
    /** QA (#774): the line a machine is drawn standing on (world y), or null. */
    drawnY: (id) => drawn.get(String(id || ''))?.sprite?.y ?? null,
    /** QA: a machine's feet as a client point on the game canvas, and client px per world px (k). */
    clientOf(id) {
      const e = drawn.get(String(id || ''));
      const canvas = document.querySelector?.('canvas[aria-label="Groddle game world"]');
      const r = canvas?.getBoundingClientRect?.();
      if (!e || !r?.width || !engine.entityLayer?.toGlobal) return null;
      const k = (engine.camera?.w || 960) / r.width;
      const g = engine.entityLayer.toGlobal(new engine.PIXI.Point(e.sprite.x, e.sprite.y));
      return { x: r.left + g.x / k, y: r.top + g.y / k, k: 1 / k };
    },
    get slice() { return slice; },
    prepareShot,
    shotMachines,
    giveBack,
    /** A save loaded again (restore): its slice, and the home drawn again from it. */
    reload(next) {
      slice = next;
      lastKey = '';
    },
    get home() { return home; },
    /** QA. */
    state() {
      return {
        mode: mp ? 'mp' : 'solo',
        where: home ? { kind: home.kind, owner: home.owner, place: home.place, mayTake: home.mayTake } : null,
        machines: [...machines.values()].map((m) => ({ id: m.id, classTsid: m.classTsid, step: m.step, loose: m.loose, assembler: m.assembler || '', owner: m.owner, place: m.place, rx: m.rx, fuel: m.fuel, job: m.job ? { user: m.job.user, qty: m.job.qty, left: Math.max(0, Math.round((m.job.readyAt - Date.now()) / 1000)) } : null, waiting: m.waiting, art: drawn.get(m.id)?.art || '' })),
        slice: { placed: slice.placed.length, taken: slice.taken.length, jobs: Object.keys(slice.jobs).length },
        last,
      };
    },
    place: (classTsid) => placeFromPack(classTsid),
    /** QA: stand at room (or home) x and set a machine down there. */
    placeAt(classTsid, x) {
      const p = engine.player;
      if (!p || !home) return false;
      p.x = home.x0 + Number(x);
      p.vx = 0;
      return placeFromPack(classTsid);
    },
    /** QA: how many of a class the pack holds, and a tool's fuel copies. */
    pack: (classTsid) => ({ n: countItem(engine.inv, classTsid), copies: engine.toolState?.condition?.[classTsid]?.copies || null }),
    act(index, verbId) {
      const m = [...machines.values()][Number(index) || 0];
      const e = m && drawn.get(m.id);
      if (!e?.target) return false;
      const verbs = this.verbsFor(e.target) || [];
      if (!verbId) return verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      // A picker's choice (add_component:<part>, place_part:<part>) goes through its verb's row.
      const pick = String(verbId).split(':')[0];
      const row = verbs.find((v) => v.id === verbId) || (verbId.includes(':') ? verbs.find((v) => v.picker === pick) : null);
      if (!row || row.enabled === false) return row?.reason || 'no such verb';
      return this.runVerb(e.target, verbId);
    },
    /** QA: Make in the panel this machine opened (the panel's own start). */
    make(index, key, qty = 1) {
      const m = [...machines.values()][Number(index) || 0];
      const recipe = RECIPE_CATALOG[key];
      if (!m || !recipe) return false;
      return startJob(seen(m), { key, recipe, qty });
    },
    standNear(index = 0) {
      const m = [...machines.values()][Number(index) || 0];
      const e = m && drawn.get(m.id);
      const p = engine.player;
      if (!p || !e) return false;
      p.x = e.sprite.x + 90;
      p.vx = 0;
      return true;
    },
    refresh() {
      lastKey = '';
    },
    loadOwn: () => loadOwn(),
    /** QA: what where() reads. */
    debug() {
      const st = homesFeature._state?.();
      const at = where();
      const ctx = engine.homeContext?.() || {};
      return { me: me(), street: engine.streetTsid, home: { inHome: ctx.inHome, owned: ctx.owned }, scene: st?.scene ? { room: st.scene.room, tower: st.scene.tower ?? null, houseFloor: st.scene.houseFloor || 0, houseX: st.scene.background?.houseX ?? null } : null, at: at ? { kind: at.kind, owner: at.owner, place: at.place, key: at.key } : null, drawn: home ? { kind: home.kind, owner: home.owner, place: home.place, x0: home.x0, groundY: home.groundY, span: home.span } : null, last };
    },
  };
}

/**
 * #1587: a machine draws in the normal item holder (blockmaker.js and the other machines are neither
 * in_background nor in_foreground: LocationRenderer.placeItemstackInMG 1508-1517), so over a garden
 * (garden_new is in_background, garden-view.js gardenPartZ 17-19) and the back furniture holder (12).
 */
export function machineZ(classTsid) {
  return itemZ(classTsid);
}

/**
 * G1290 (#669): one machine for a whole-house picture of a floor nobody stands on, from what the
 * home keeps: its sheet's frame for the state it is in (a running job plays 'active', else
 * 'assembled'), standing on the room's walk line at the house's room x, as drawOne puts it.
 */
export function homeShotMachineSprite(PIXI, m, x0 = 0, t = Date.now()) {
  const s = MACHINE_ART_SHEETS[m.classTsid];
  let sprite;
  if (s) {
    const { state, since } = roomMachineState({ job: m.job && jobRunning(m.job, t) ? m.job : null, waiting: false, collectedAt: 0 }, t);
    const r = machineFrameRect(m.classTsid, Math.max(0, machineFrame(m.classTsid, state, t - since)));
    sprite = new PIXI.Sprite(frameTexture(sourceFromUrl(s.url), new PIXI.Rectangle(r.x, r.y, r.w, r.h)));
    sprite.anchor.set(s.ax / s.fw, s.ay / s.fh);
  } else {
    sprite = new PIXI.Sprite(textureFromUrl(`assets/sprites/icons/${m.classTsid}.webp`));
    standOnFeet(sprite);
  }
  sprite.x = Math.round(x0 + (Number(m.rx) || 0));
  // #774: a back yard machine stands on the yard's ground.
  sprite.y = machineGroundY(m.place, Number(m.rx) || 0);
  sprite.zIndex = machineZ(m.classTsid);
  sprite.label = 'shot-machine';
  return sprite;
}

function ensure(engine) {
  if (session) return session;
  if (typeof document === 'undefined' || !engine?.started) return null;
  const mp = engine.mode === 'multiplayer';
  const client = mp ? engine.query?.('realtimeClient') : null;
  if (mp && !client) return null;
  session = createSession(engine, client);
  globalThis.groddleHomeMachines = session;
  return session;
}

export const homeMachinesFeature = {
  id: HOME_MACHINES_ID,

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    ensure(engine)?.tick(now);
  },

  onStreetClear() {
    session?.cleared();
  },

  verbsFor(target) {
    return session ? session.verbsFor(target) : null;
  },

  runVerb(target, verbId) {
    return session ? session.runVerb(target, verbId) : false;
  },

  pickerChoices(target, verbId) {
    return session && target?.homeMachine ? session.pickerChoices(target, verbId) : null;
  },

  /** world-drop's add_part rule: does this part go on next? (null: not a placed machine). */
  machinePartFits(target, cls) {
    return session && target?.homeMachine ? session.partFits(target, cls) : null;
  },

  /** The bubble over a placed machine (features/tend-bubbles-feature.js); null: not one of these. */
  tendState(target) {
    return session && target?.homeMachine ? session.tendState(target) : null;
  },

  /** A machine (or the folded Machine Stand, #781) in the pack: Place, in your own home. */
  packVerbs(classTsid, engine) {
    if (!isPlaceableClass(classTsid)) return [];
    const s = ensure(engine);
    return s ? s.packVerbs(classTsid) : [];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (verbId !== 'machine_place' || !isPlaceableClass(classTsid)) return false;
    ensure(engine)?.placeFromPack(classTsid, opts?.copy ?? null);
    return true;
  },

  /**
   * #781 (reopened): the pack stand's menu has no Drop (machine_stand.js verbs.drop 301-314: conditions
   * {state: null}); Place is its drop (packDrop below), so a stand never lies on the floor as a stack.
   */
  packOwnDrop(classTsid) {
    return classTsid === MACHINE_STAND ? true : null;
  },

  /**
   * R64, machine_part_base canDrop (blockmaker_chassis.js 437-456): with Engineering I, a part the machine
   * beside you (200 px) takes next goes onto it, not the ground; Drop is greyed with the machine's name.
   */
  packDropBlockReason(classTsid) {
    return (session && session.partDropBlock(classTsid)) || null;
  },

  /**
   * G1303 (#669, Austin 2026-11-25): a machine dragged from the pack in Decoration Mode is set down
   * where it is let go (`at.pointer`, from homes-feature's Decorate drop: HandOfDecorator.as
   * dropItemFromPackOnTargetPlatform 1673-1690), the 200 px still measured from you. #730 (G1333):
   * any other drop of a machine (a drag onto the street outside Decoration Mode, Drop) is set down at
   * your feet as Place is, or refused with Place's reason, never left as a loose stack: Glitch's drop
   * ran the machine's canDrop at pc.x (takeable.js 164, machine_stand.js 770-794).
   */
  packDrop(classTsid, at, engine) {
    if (!isPlaceableClass(classTsid)) return null;
    const s = ensure(engine);
    if (!s) return null;
    const pointer = Boolean(at?.pointer) && Number.isFinite(at?.x);
    const copy = Number.isInteger(at?.copy) ? at.copy : null;
    if (!s.placeFromPack(classTsid, copy, pointer ? at.x : null)) return { ok: false, reason: 'blocked', msg: '' };
    return { ok: true, classTsid, count: 1, own: true };
  },

  /** A machine as it will stand, its feet at 0, 0: the preview while it is dragged in at home (homes-feature drawPackMarker). */
  stoodPicture(classTsid, engine) {
    if (!engine?.PIXI || !isPlaceableClass(classTsid)) return null;
    const sprite = homeShotMachineSprite(engine.PIXI, { classTsid, rx: 0 });
    sprite.y = 0;
    return sprite;
  },

  /**
   * G1290 (#669): the machines a house or Tower floor keeps (`place`: house, house:1, tower:2),
   * drawn into a whole-house picture's `layer` with the room's left end at `x0`. Returns how many.
   */
  drawHomeShotMachines(place, layer, x0, engine) {
    if (!layer || !engine?.PIXI) return 0;
    // #846: online the session's list (the site's), never the solo store.
    const rows = session ? session.shotMachines(place) : savedSlice ? normalizeSlice(savedSlice).machines.filter((m) => m.place === place) : [];
    for (const m of rows) layer.addChild(homeShotMachineSprite(engine.PIXI, m, x0));
    return rows.length;
  },

  /**
   * #846: asked (engine.collect) before a whole-home picture is drawn: online, a promise that my
   * machines on every floor have been read from the site. Solo answers nothing.
   */
  homeShotPrepare(engine) {
    if (engine?.mode !== 'multiplayer') return [];
    const s = ensure(engine);
    return s ? [s.prepareShot()] : [];
  },

  /**
   * #774: the machines standing in the owner's back yard ({ rx, half, label }, room x), which a
   * cultivation there keeps clear of (homes-feature, home-cultivation placementCheck `machines`).
   */
  homeYardMachines(engine, place = PLACE_HOUSE) {
    const s = ensure(engine);
    if (s) return s.yardMachines(place);
    const saved = savedSlice ? normalizeSlice(savedSlice) : null;
    return (saved?.machines || []).filter((m) => m.place === place && m.rx < 0).map((m) => ({ rx: m.rx, half: MACHINE_HALF, label: machineLabel(m.classTsid) }));
  },

  /** I1277: another home of yours (`place`: apartment, treehouse:1, lot:1) is given up: its machines come back to you. */
  homeMachinesGiveBack(place, engine) {
    return ensure(engine)?.giveBack(String(place || '')) || 0;
  },

  /**
   * #1143: assembled machines standing in `place` of the owner's home (street, house, house:1, house:2),
   * so the Crafty Bot can find, walk to and use a placed Woodworker, Metalmaker, Fuelmaker or Blockmaker.
   */
  craftybotHomeMachines(place) {
    const rows = session ? session.shotMachines(place) : savedSlice ? normalizeSlice(savedSlice).machines.filter((m) => m.place === place) : [];
    return rows.filter((m) => isAssembled(m)).map((m) => ({ id: `hm:${m.id}`, cls: m.classTsid, rx: m.rx }));
  },

  save() {
    const s = session ? session.slice : savedSlice ? normalizeSlice(savedSlice) : null;
    if (!s) return undefined;
    const out = {};
    if (s.placed.length) out.placed = s.placed;
    if (s.taken.length) out.taken = s.taken;
    if (Object.keys(s.jobs).length) out.jobs = s.jobs;
    if (s.machines.length) out.machines = s.machines.map((m) => ({ id: m.id, classTsid: m.classTsid, place: m.place, rx: m.rx, fuel: m.fuel, music: m.music, job: m.job ? { ...m.job } : null, contents: m.contents || {}, ...(isAssembled(m) ? {} : { step: m.step, loose: m.loose === true }), ...(m.assembler ? { assembler: m.assembler } : {}), ...(m.disassembler ? { disassembler: m.disassembler } : {}) }));
    return Object.keys(out).length ? out : undefined;
  },

  restore(slice) {
    savedSlice = slice || null;
    session?.reload(normalizeSlice(savedSlice));
  },

  /** QA / tests. */
  _reset() {
    session?.dispose?.();
    session = null;
    savedSlice = null;
  },
};
