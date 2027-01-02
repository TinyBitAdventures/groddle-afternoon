/**
 * A group hall's social side, online (lane hallsocial1203, Austin 2026-12-02; the rules and words are
 * js/group-hall-social.js, the inventions entry group-hall-social). Multiplayer only, as the halls
 * are (G331); solo nothing here draws or runs.
 *
 * - The hall's room (HALLCLUB_<job>), the hall's lobby (lane hallobby, Austin 2026-12-11): the lot
 *   building's Enter on the public street leads into it by its left door (group-hall-street-feature
 *   enterHall asks hallRoomEnter), and that door's Leave goes back out to the lot; its right door goes
 *   out to the hall street in front of the hall building, whose door ("Enter the Hall", I415) comes back
 *   in by it; its middle door ("To the Machine Room", the hut's door art under the room's sign) leads to
 *   the Community Machine Room, whose Exit comes back to it. It is drawn as a house room from the hall's decor (homes-feature hallRoomScene) and the group
 *   decorates it together: the Decorate window places furniture from your pack where you stand,
 *   moves, flips and picks up what is there, and papers the walls, floor and ceiling with the homes'
 *   swatches (home-decor.js does each change, so it follows the house's rules). Each change is the
 *   site's to settle (PUT groddle/v1/halls/{group}/decor): what leaves your pack leaves your ledger
 *   once (ledgerReceipt) and belongs to the hall from then on (a confirm says so first; put away, a
 *   piece goes into the hall's own store, never back to a pack), and everyone in the room sees the new
 *   room (the realtime server's hall_decor). Only members the founder and officers let decorate may.
 * - The group cabinet in the room: any member puts in and takes out (the realtime server checks you
 *   stand in the room, the site moves the things: hall_cabinet_move), and the group's chat reads who
 *   moved what.
 * - The members' shop: four Storage Display Boxes in front of the hall's lot on its public street.
 *   Anyone buys (hall_sdb_buy, the box's price and stock the site's), or takes when its stocker gives
 *   it away (I447, js/hall-free-box.js); a decorator stocks an empty box,
 *   and the box is then theirs: they price it, take back and collect its currants (the site's routes).
 * - The open house: the administrator or an officer opens the hall to everyone for an hour (the bar
 *   on the hall's street and in its room); Global chat is told at most every three hours, every
 *   player online gets a card to go there, and the bar shows the time left. Visitors walk the
 *   street and the room, never the cabinet or the decorating.
 * - Go to my hall: query hallPlaces (the Home window's places, game.js) and hallGo (/hall): Teleport
 *   home's rules (free, no cooldown, engine.homeTripBlock), a picker when you are in several groups
 *   with halls, the open halls listed too.
 *
 * The solo hall demo (js/hall-demo.js, ?halldemo=) runs all of this against its stand-ins for the
 * site and the realtime server (hallLive, hallSite, hallClient).
 *
 * QA: window.groddleHallSocial: state(), enterRoom(job), place(cls), texture(kind, key), cabinet(),
 * put(cls, n), take(slot, n), open(), close(), go(job). Canvas data hallSocial (room:<job> |
 * street:<job> | lot:<job> | ''), hallSocialLast, hallSocialOpen (job:minutes;...), hallShop
 * (uid:class:stock:price;...), hallDecor (rev:pieces).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { HALL_LAMP } from '../group-hall-furniture.js?v=c772d853';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA, qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { CARD_CATALOG_TEXT } from '../library-card-catalog.js?v=05793b87';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=f2b875a0';
import { keptLeaves, keptWhy } from '../kept-items.js?v=bbd9c621';
import { flipFurniture, furnitureDef, furnitureDrawsInFront, furnitureSize, isFurniture, listTextures, moveFurniture, normalizeHomeDecorState, pickUpFurniture, pieceArt, placeFurniture, placedItem, restLines, restackFurniture, riders, setHomeTexture, stackSurfaceAt, pieceScale } from '../home-decor.js?v=17036bfa';
import { DROP_REACH } from '../drops-mp.js?v=dc77280b';
import { registerDropTarget } from '../drop-targets.js?v=ccad6d32';
import { draggedCount, draggedStack, markDragged, takeDragged } from '../drag-stack.js?v=662f6240';
import { showWorldDropTip, worldPoint } from './world-drop-feature.js?v=e290f3ae';
import { UPGRADE_TEXT, applyUpgrade, currantsText, pieceLabel, upgradeVerb } from '../furniture-upgrades.js?v=b26877b1';
import { closeUpgradePicker, openUpgradePicker, placeUpgradePicker, upgradePickerOpen } from '../furniture-upgrade-picker.js?v=833d58cb';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { drawnCopy } from '../drawn-copy.js?v=62b6da09';
import { pickFront } from '../pick.js?v=458da753';
import { TOOL_CONDITION_CATALOG, fullChargeCopyTags, keepsOnlyLook, plainCopies, pickToolCopies, plainCopiesLast, receiveToolCopies, syncToolCopies, takeFullChargeCopies } from '../tools.js?v=ea13537f';
import { copyNote } from '../copy-picks.js?v=14db10cf';
import { FREE_TEXT, dressPriceDialog } from '../hall-free-box.js?v=9a795c32';
import { normalizeAbout } from '../hall-sign-about.js?v=dfcff13b';
import { STORAGE_TEXT, cabinetDef, isStorageClass, newOpId, normalizeContents } from '../home-storage.js?v=75a53827';
import { isTrophyCaseClass } from '../old-house-storage.js?v=471a0bff';
import { stackMaxOf } from '../pack-slots.js?v=0b3145e8';
import { reportBoxSlip } from '../box-slip.js?v=ca440dc1';
import { openReportView } from '../note-view.js?v=2c43f4c5';
import { openCabinetWindow, openCountDialog, openPickDialog, openPriceDialog, openStoreDialog, closeStorageWindow } from '../ui/storage-windows.js?v=869a5b7c';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { BAND_Z, WORLD_LABEL_Z } from '../item-bands.js?v=ef8603a4';
import { HALL_MASCOT, LOT_SHOP_SIGN, floorYAt, hallMascotChoice, hallMascotPose, HALL_STREETS, shopSignX } from '../group-hall-lot.js?v=12bd1d08';
import { daylightState } from '../game-day.js?v=fbd5cf0d';
import { HALL_STREET_JOBS, groupOwningHall, hallLabel, hallOwnerOf, hallStreetJob } from '../group-hall-street.js?v=e3313d1f';
import {
  hallCabinetPiece,
  hallCabinetStyle,
  hallCabinetY,
  GUEST_STAND,
  HALL_FIXTURE_FLIPS,
  HALL_FIXTURE_IDS,
  flipHallFixture,
  hallFixtureBounds,
  hallFixtureDepthTarget,
  hallFixtureDy,
  hallFixturePlat,
  hallFixturePlatNear,
  hallFixtureSpots,
  hallFixtureZ,
  hallRadioAway,
  hallVaultStyle,
  hallVaultY,
  moveHallFixture,
  setHallRadioAway,
  stepHallFixture,
  hallVaultArt,
  setHallCabinetStyle,
  setHallVaultStyle,
  HALL_MACHINE_DOOR,
  ARCH_RETURN,
  hallMachineDoorX,
  hallMachineDoorY,
  HALL_TEXT,
  SHOP_BOXES,
  SHOP_BOX_CLASS,
  decorForSite,
  decorWinFit,
  decorWinSide,
  hallChoices,
  hallClearOfDoors,
  hallClearPiece,
  hallDragSnap,
  hallMoveFurniture,
  hallFrontSpot,
  hallOtherRoom,
  hallOtherStore,
  placeFromOther,
  hallRoomDoor,
  hallRoomSpawnX,
  hallPieceBounds,
  hallPiecesAt,
  hallPlaceAt,
  hallRoomDecor,
  hallRoomJob as clubRoomJob,
  hallRoomTsid,
  hallSocialJob,
  hallStore,
  isShopBoxPotion,
  isShopBoxPowder,
  isShopBoxTool,
  lotStreetJob,
  mayDecorate,
  mayEnterHall,
  mayLead,
  normalizeBox,
  openMinutesLeft,
  parseHallPrice,
  roleControls,
  shopBoxIdle,
  shopBoxLine,
  shopBoxVerbs,
  shopBoxXs,
  shopRefuses,
  shopStockMax,
  shopToolCopies,
  shouldPromptShopPrice,
  cleanOpenings,
  grandOpeningDue,
} from '../group-hall-social.js?v=7d9994bc';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { hallRoomJob as machineRoomJob, hallRoomTsid as machineRoomTsid } from '../group-hall-room.js?v=455924f5';
import { hallDemo, hallDemoClient, hallDemoGroups, hallDemoOpen, hallDemoSite, hallLive } from '../hall-demo.js?v=9acdf1bf';
import { displayIconScale, hallRoomScene, moveGrabOffset } from './homes-feature.js?v=1490434b';
import { HALL_HUT_ART } from '../group-hall-upgrades.js?v=cbf0c053';
import { enterHall, leaveToLot } from './group-hall-street-feature.js?v=f030f7e5';
import { loadStreetData } from '../street-loader.js?v=cb1145ad';
import { platformsScreen } from '../street-model.js?v=baab7932';
import { LIBRARY_ARRIVE_X, LIBRARY_EXIT, LIBRARY_TEXT, libraryAnnexFor, libraryClearOfDoor, libraryFrontSpot, libraryJob, libraryRoomDecor, libraryTsid } from '../group-hall-library.js?v=b98aeac4';
import { HALL_BOOK_PLACES } from '../group-hall-books.js?v=1b98dea7';
import { HOUSE_RADIO_ICON } from '../house-radio.js?v=38b3635f';
import { HALL_ARRANGE_TEXT, createHallArrange, fixtureOfTarget } from '../hall-arrange.js?v=e41bd0e9';
import { ARRANGE_TEXT, arrangeStorage, furnitureDepthStep, furnitureDepthTarget, loadArrangePrefs } from '../home-arrange.js?v=92fcc25f';
import { FINE_TOUCH_TEACHES, hasFineTouch } from '../nudgery.js?v=a3bb1e8a';
import { arrangeOnlyChange, arrangeOnto } from '../home-steward.js?v=7bd4f17b';
import { isHomePlaceTsid } from '../homes.js?v=25fc3f8b';
import { isTesterLabTsid, isWeirdRoomTsid } from '../tester-lab.js?v=eeb6b6ee';
import { LIGHT_TEXT, isLampFurniture, lightPickerRows, lightStep, pickedLevel, pieceLightLevel, setPieceLight, setRoomLights, togglePieceLight } from '../home-lights.js?v=080f451a';
import { createContextMenu } from '../ui/context-menu.js?v=9d937dd7';

export const GROUP_HALL_SOCIAL_FEATURE_ID = 'group-hall-social';

const CLASS_EXIT = 'group_hall_room_exit';
const CLASS_LOT_DOOR = 'group_hall_lot_door';
const CLASS_MACHINE_DOOR = 'group_hall_machine_door';
const CLASS_CABINET = 'group_hall_cabinet';
const CLASS_BOX = 'group_hall_shop_box';
const CLASS_MASCOT = 'group_hall_mascot';
const CLASS_LIB_EXIT = 'group_hall_library_exit';
/** #1442: interactive lamp target in Group Libraries & Group Halls (reading lamps, floor/table/wall/ceiling lamps). */
const CLASS_HALL_LAMP = 'hall_lamp';
const VERB_HALL_LAMP_TOGGLE = 'hall_lamp_toggle';
const VERB_HALL_LAMP_BRIGHTNESS = 'hall_lamp_brightness';

/** #1443 + W196: side-trips into Lab/Weird Room (or reloading onto the hall's own lot before re-entry) preserve hallReturnTo. */
const preservesHallReturn = (tsid) => isTesterLabTsid(tsid) || isWeirdRoomTsid(tsid) || Boolean(hallReturnTo && !hallReturnTo.entered && HALL_STREET_JOBS[hallReturnTo.job]?.lot === tsid);
/** Guard against onSceneEnter firing synchronously inside our own showLibrary/showRoom enterScene before streetTsid updates. */
let enteringOwnScene = false;

/**
 * Lane library408: the hall's rooms are the Hall Room (HALLCLUB_<job>) and the Library's reading room
 * (HALLLIB_<job>, js/group-hall-library.js); both are `room` here, the Library's with room.lib set.
 */
const hallRoomJob = (tsid) => clubRoomJob(tsid) || libraryJob(tsid);
const CABINET_CLASS = 'bag_furniture_cabinet';
/** #1425 (TEXT_HALLS_OWN): lights strung on a Group Hall tree belong to the hall, so it cannot be put away while strung. */
const HALL_STRUNG_PICKUP_MSG = 'Lights strung on a Group Hall tree belong to the hall, so this Glitchmas Tree cannot be put away.';

function hallPickUpFurniture(s, id) {
  const item = placedItem(s, id);
  if (!item) return { ok: false, reason: 'missing' };
  const lift = [item, ...riders(s, item.id)];
  if (lift.some((r) => r.classTsid === 'glitchmas_tree' && r.strung === true)) {
    return { ok: false, reason: 'strung', msg: HALL_STRUNG_PICKUP_MSG };
  }
  return pickUpFurniture(s, id);
}

// Online, or the solo hall demo (js/hall-demo.js): its stand-ins answer for the site and the server.
const mp = (engine) => hallLive(engine);
const demoPage = (engine) => Boolean(hallDemo()) && engine?.mode !== 'multiplayer';
const clientOf = (engine) => (demoPage(engine) ? hallDemoClient() : mp(engine) ? engine.query?.('realtimeClient') || null : null);
const online = (engine) => clientOf(engine)?.state === 'online';

/* ------------------------------------------------------------------ */
/* Module state                                                        */
/* ------------------------------------------------------------------ */

let last = '';
let bound = null;
/** job -> { job, group, name, until } for every hall open to everyone now (the server's hall_open). */
const openHalls = new Map();
/** group id -> the site's answer (GET groddle/v1/halls/{group}). */
const answers = new Map();
/** The room you are in: { job, group, name, decor, rev, member, decorate, role, cabinet, targets }. */
let room = null;
/** The shop in front of the lot on this street: { job, group, name, boxes: Map(uid -> box), views }. */
let shop = null;
let shopTry = 0;
/** I1226: how often a sign whose group's name changed asks the site again. */
const SIGN_RELOAD_MS = 4000;
/** Ops waiting on the realtime server's answer: op -> resolve(text). */
const waiting = new Map();
let decorBusy = false;
/** The pack piece whose "This stays in the hall" question the Decorate window shows ('' none). */
let confirming = '';
let decorWin = null;
let bar = null;
let card = null;
/** The grand opening (ours): the halls whose finish moment this player has seen (job ids, saved). */
let openings = new Set();
/**
 * #1418: origin street snapshotted when entering a Group Hall via teleport (goHall: Your places,
 * /hall, or open-house/built card), cleared only once the player leaves ALL places belonging to
 * that hall (HALLCLUB_<job>, HALLLIB_<job>, hall street, machine room).
 * Shape: { job, tsid, label, hubName, x, y, entered } | null.
 */
let hallReturnTo = null;

function seeOpening(engine, job) {
  const id = String(job ?? '');
  if (!id || openings.has(id)) return;
  openings = new Set(cleanOpenings([...openings, id]));
  engine?.save?.();
}

function publish(engine) {
  const job = hallRoomJob(engine?.streetTsid);
  const here = job ? `${libraryJob(engine?.streetTsid) ? 'library' : 'room'}:${job}` : hallStreetJob(engine?.streetTsid) ? `street:${hallStreetJob(engine.streetTsid)}` : shop ? `lot:${shop.job}` : '';
  engine?.setData?.('hallSocial', here);
  engine?.setData?.('hallSocialLast', last);
  engine?.setData?.('hallSocialOpen', [...openHalls.values()].map((o) => `${o.job}:${openMinutesLeft(o.until)}`).join(';'));
  engine?.setData?.('hallShop', shop ? [...shop.boxes.values()].map((b) => `${b.uid}:${b.cls}:${b.stock}:${b.price}`).join(';') : '');
  engine?.setData?.('hallDecor', room ? `${room.rev}:${(room.decor?.placed || []).length}` : '');
}

function say(engine, text, ms = 3600) {
  if (!text) return;
  engine?.toast?.(text, ms);
  engine?.pushActivity?.(text);
}

const labelOf = (cls) => (ITEM_CATALOG[cls]?.label ? itemName(cls) : furnitureDef(cls)?.label || itemName(cls));
const pluralOf = (cls) => (ITEM_CATALOG[cls]?.label || !furnitureDef(cls)?.label ? itemName(cls, 2) : `${labelOf(cls)}s`);
const iconOf = (cls) => ITEM_CATALOG[cls]?.icon || itemIcon(cls);
const stackmax = (cls) => stackMaxOf(cls, ITEM_CATALOG);
const isTool = (cls) => Boolean(TOOL_CONDITION_CATALOG[cls]);

/* ------------------------------------------------------------------ */
/* The site                                                            */
/* ------------------------------------------------------------------ */

function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  const character = characterOf(globalThis);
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
  async function call(path, { method = 'GET', body } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = { ...characterHeaders(character) };
      if (nonce) headers['X-WP-Nonce'] = nonce;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchRetry(api + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw Object.assign(new Error(HALL_TEXT.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (character && isCharacterChanged(res.status, data)) announceCharacterChanged(globalThis, { character, path });
      // #1920: a refusal (a box, the cabinet: { status: 'refused', why, text }) says why in `text`; without it
      // every one read as the hall being out of reach.
      if (!res.ok) throw Object.assign(new Error([data?.message, data?.text].find((t) => typeof t === 'string' && t) || HALL_TEXT.offline), { status: res.status, code: data?.code || '', data });
      return data;
    }
    throw new Error(HALL_TEXT.offline);
  }
  const g = (gid) => `halls/${Number(gid)}`;
  return {
    hall: (gid) => call(g(gid)),
    decor: (gid, body) => call(`${g(gid)}/decor`, { method: 'PUT', body }),
    open: (gid) => call(`${g(gid)}/open`, { method: 'POST', body: {} }),
    close: (gid) => call(`${g(gid)}/open`, { method: 'DELETE' }),
    price: (gid, uid, price, free = 0, slip = null) => call(`${g(gid)}/boxes/${Number(uid)}`, { method: 'PUT', body: { price, ...(free ? { free } : {}), ...(slip == null ? {} : { slip }) } }),
    reportSlip: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/slip/report`, { method: 'POST', body }),
    stock: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/stock`, { method: 'POST', body }),
    take: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/take`, { method: 'POST', body }),
    collect: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/collect`, { method: 'POST', body }),
    release: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/release`, { method: 'POST', body }),
    role: (gid, uid, body) => call(`groups/${Number(gid)}/members/${Number(uid)}`, { method: 'PUT', body }),
    upgrade: (gid, key) => call(`${g(gid)}/upgrade`, { method: 'POST', body: { key } }),
    guestbook: (gid, path = '', opts = {}) => call(`${g(gid)}/guestbook${path}`, opts),
    reportGroup: (gid, why) => call(`groups/${Number(gid)}/report`, { method: 'POST', body: { why } }),
  };
}
let site = null;
const siteApi = () => (site ||= hallDemo() && globalThis.GRODDLE_MODE !== 'multiplayer' ? hallDemoSite() : createSite());

async function loadHall(gid) {
  const a = await siteApi().hall(gid);
  answers.set(Number(gid), { ...a, at: Date.now() });
  const job = String(a?.job || '');
  const until = Number(a?.open?.until) || 0;
  if (hallSocialJob(job)) {
    if (until > Date.now()) openHalls.set(job, { job, group: Number(gid), name: String(a?.group?.name || ''), until });
    else openHalls.delete(job);
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Who and which group                                                 */
/* ------------------------------------------------------------------ */

const myGroups = (engine) => (demoPage(engine) ? hallDemoGroups() : engine?.query?.('myGroupList', engine)) || [];

/** The group that owns hall `job`: yours from the site's list, the server's hall row, or the open house's. */
function ownerOf(engine, job) {
  const groups = myGroups(engine);
  const row = hallOwnerOf(engine, job, groups);
  if (row?.group?.id) {
    const mine = groupOwningHall(groups, job);
    return { id: Number(row.group.id), name: String(row.group.name || ''), mine: mine && Number(mine.id) === Number(row.group.id) ? mine : null };
  }
  const o = openHalls.get(String(job));
  return o ? { id: o.group, name: o.name, mine: null } : null;
}

/** Bring a scene's ledger receipt in once: what you gave leaves the pack, what you got comes in. */
function applyReceipt(engine, op, gave = {}, got = {}, currants = 0, gotTags = null) {
  if (engine.query?.('ledgerReceipt', String(op || ''), engine) === false) return false;
  for (const [cls, n] of Object.entries(gave || {})) {
    plainCopiesLast(engine.toolState, cls, n);
    removeItem(engine.inv, cls, Math.min(Number(n) || 0, countItem(engine.inv, cls)));
    if (engine.toolState && TOOL_CONDITION_CATALOG[cls]) syncToolCopies(engine.toolState, cls);
  }
  for (const [cls, n] of Object.entries(got || {})) {
    ensureItem(cls);
    addItem(engine.inv, cls, Number(n) || 0);
    if (engine.toolState && TOOL_CONDITION_CATALOG[cls]) {
      syncToolCopies(engine.toolState, cls);
      const tags = Array.isArray(gotTags?.[cls]) ? gotTags[cls] : null;
      if (tags && tags.some((t) => t != null)) {
        receiveToolCopies(engine.toolState, cls, tags.map((t) => ({ r: null, t })));
      }
    }
  }
  if (currants) {
    engine.pc.currants = Math.max(0, (Number(engine.pc.currants) || 0) + currants);
    const [cls = '', n = 0] = Object.entries(currants < 0 ? got || {} : {})[0] || [];
    noteCurrants(engine.pc, currants, 'shop', { c: cls, n, l: cls ? '' : 'Group hall boxes' });
    engine.updateHud?.();
  }
  engine.refreshPack?.();
  engine.save?.();
  return true;
}

/* ------------------------------------------------------------------ */
/* The hall's street and its room: the bar                             */
/* ------------------------------------------------------------------ */

const CSS = `
.hall-bar { position: fixed; left: 0; right: 0; margin-inline: auto; width: fit-content; top: calc(var(--safe-t, 0px) + 58px); z-index: var(--z-hud);
  display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-2) var(--sp-4); border-radius: var(--radius-l, 16px);
  background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-2); font: 700 var(--fs-sm) var(--font-ui);
  max-width: calc(100vw - 24px - var(--safe-l, 0px) - var(--safe-r, 0px)); box-sizing: border-box; flex-wrap: wrap; justify-content: center; }
html.touch-phone .hall-bar { top: calc(var(--safe-t, 0px) + 88px); padding: var(--sp-1) var(--sp-3); gap: var(--sp-2); }
.hall-bar[hidden] { display: none; }
/* The hall bar steps aside while a window is open (the cabinet, Decorate, People): it sat half over their tops (1660x891) or half under (1440x727). */
body:has(.hst-win, .hall-deco, .sw-shade:not([hidden])) .hall-bar { visibility: hidden; }
.hall-bar b { font-weight: 800; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hall-bar .hall-open { color: var(--status-good); }
.hall-bar button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-3); font: inherit; cursor: pointer; }
.hall-card { position: fixed; right: calc(var(--inset-r, 0px) + 16px); top: calc(var(--safe-t, 0px) + 110px); z-index: var(--z-notice); width: min(320px, calc(100vw - 32px));
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
.hall-card p { margin: 0 0 var(--sp-4); }
.hall-card .hall-card-kicker { display: block; margin: 0 0 var(--sp-2); font-size: var(--fs-l); }
.hall-card ul { margin: 0 0 var(--sp-4); padding-left: 1.1rem; }
.hall-card .hall-card-next { margin-bottom: var(--sp-1); font-weight: 700; }
.hall-card div { display: flex; gap: var(--sp-3); justify-content: flex-end; }
.hall-card button, .hall-deco button:not(.combo-toggle) { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-4); font: inherit; cursor: pointer; }
.hall-card button.is-primary, .hall-deco button.is-primary { background: var(--accent); color: var(--text-inverse); border-color: transparent; }
.hall-deco { position: fixed; z-index: var(--z-panel); left: max(var(--sp-4), env(safe-area-inset-left, 0px)); top: calc(max(64px, 9vh) + var(--safe-t, 0px)); width: min(360px, calc(100vw - 24px));
  max-height: calc(100vh - max(64px, 9vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); overflow: auto;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); transition: opacity 120ms ease; }
.hall-deco.is-dragging { opacity: 0.2; pointer-events: none; }
.hall-deco button:disabled { opacity: 0.5; cursor: not-allowed; }
.hall-deco h2 { margin: 0 0 var(--sp-2); font-size: var(--fs-lg); }
.hall-deco .hall-hint { margin: 0 0 var(--sp-3); color: var(--text-muted); }
.hall-deco h3 { margin: var(--sp-4) 0 var(--sp-2); font-size: var(--fs-md); }
.hall-deco ul:not(.combo-list) { list-style: none; margin: 0; padding: 0; }
.hall-deco li:not(.combo-option, .combo-empty) { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); padding: var(--sp-1) 0; }
.hall-deco li:not(.combo-option, .combo-empty) > img { width: 32px; height: 32px; object-fit: contain; }
.hall-deco li:not(.combo-option, .combo-empty) > span:not(.combo-name) { flex: 1 1 120px; }
.hall-deco li[data-hall-kind] > span { flex: 0 0 64px; }
.hall-deco select { max-width: 60%; font: inherit; }
.hall-deco .combo { flex: 1 1 140px; width: auto; min-width: 0; max-width: none; }
.hall-deco .hall-note { color: var(--text-muted); }
.hall-deco .hall-arrange { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); margin: 0 0 var(--sp-3); }
.hall-deco .hall-arrange button:disabled { opacity: 0.5; cursor: not-allowed; }
.hall-deco .hall-arrange small { flex: 1 0 100%; }
.hall-deco .hall-x { position: absolute; right: var(--sp-4); top: var(--sp-3); border: 0; background: transparent; font-size: var(--fs-xl); }
.hall-drag-pill { position: fixed; z-index: var(--z-notice); pointer-events: none; padding: 4px 10px; border-radius: var(--radius-pill, 999px);
  background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-2); font: 700 var(--fs-xs, 12px) var(--font-ui); white-space: nowrap; }
`;

function ensureCss() {
  if (typeof document === 'undefined' || document.getElementById('hall-social-css')) return;
  const style = document.createElement('style');
  style.id = 'hall-social-css';
  style.textContent = CSS;
  document.head.append(style);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  if (text) node.textContent = text;
  return node;
}

/** The hall whose street, machine room or room `tsid` is ('' for none). */
const hereJob = (tsid) => hallRoomJob(tsid) || hallSocialJob(hallStreetJob(tsid)) || hallSocialJob(machineRoomJob(tsid));

/**
 * PURE (#1176): you have left the hall's places by a way no onStreetEnter announces. A home (your
 * street, house, tower) is a scene, and scenes run no onStreetEnter (feature-host.js streetClear), so
 * /home, /house or the Map from the hall room left the room set and the bar up over your own home,
 * where its Decorate opened the hall's decorating.
 */
export function hallPlaceLeft({ roomJob = null, barShown = false, tsid = '' } = {}) {
  if (roomJob && !hallRoomJob(tsid)) return true;
  return Boolean(barShown && !hereJob(tsid));
}

/** The hall's room and bar put away after hallPlaceLeft. */
function leftHallPlace(engine) {
  const hadRoom = Boolean(room);
  closeCabinetStylePicker();
  clearHallLampTargets(engine);
  room = null;
  closeDecorate(engine);
  closeStorageWindow();
  if (hallReturnTo?.entered && hereJob(engine?.streetTsid) !== hallReturnTo.job && !preservesHallReturn(engine?.streetTsid)) hallReturnTo = null;
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  renderBar(engine);
  publish(engine);
}

/** The bar over a hall's street, machine room and room: whose hall, the open house's time, and what you may do here. */
function renderBar(engine) {
  if (typeof document === 'undefined') return;
  const job = hereJob(engine.streetTsid);
  if (!mp(engine) || !job) {
    if (bar) bar.hidden = true;
    return;
  }
  ensureCss();
  if (!bar) {
    bar = el('div', { class: 'hall-bar', 'data-hall-bar': '' });
    document.body.append(bar);
  }
  const owner = ownerOf(engine, job);
  const a = owner ? answers.get(owner.id) : null;
  const openRow = openHalls.get(job);
  const left = openMinutesLeft(openRow?.until);
  const nodes = [el('b', {}, hallLabel(owner?.name))];
  if (left) nodes.push(el('span', { class: 'hall-open', 'data-hall-open': String(left) }, HALL_TEXT.openNow(left)));
  const inRoom = Boolean(hallRoomJob(engine.streetTsid));
  if (inRoom && a?.decorate) nodes.push(button(HALL_TEXT.decorate, { 'data-hall-decorate': '' }, () => openDecorate(engine)));
  // Nudgery III, Steward (ours): a member who may not decorate, but has learned it, arranges the room.
  else if (inRoom && a?.member && a?.arrange) nodes.push(button(HALL_TEXT.arrange, { 'data-hall-decorate': 'arrange', title: HALL_TEXT.arrangeTip }, () => openDecorate(engine)));
  else if (inRoom && a?.member) nodes.push(el('span', { class: 'hall-open', 'data-hall-decorate-not': '', title: HALL_TEXT.decorateNot }, HALL_TEXT.decorateNotShort));
  // In the Library, its Card Catalog (features/hall-library-feature.js), which stands past the first view of the room.
  if (inRoom && room?.lib) nodes.push(button(CARD_CATALOG_TEXT.label, { 'data-hall-catalog': '', title: CARD_CATALOG_TEXT.verbTip }, () => engine.query?.('hallLibraryCatalog', engine)));
  // Lane libfind (Austin 2026-12-12): the hall's next project, one button away. A project not started is
  // the founder's or an officer's to start, so only they see it; once started, every member can put
  // things in, so every member sees it. Gone when nothing is left to build.
  const project = hallProjectFor(engine, job, a);
  if (project) {
    nodes.push(button(HALL_TEXT.project(project.title), { 'data-hall-project': project.id, 'data-hall-project-begun': project.begun ? '1' : '0', title: HALL_TEXT.projectTip }, () => {
      last = `project:${project.id}`;
      engine.query?.('openHallProject', project.id, engine);
      publish(engine);
    }));
  }
  barProject = project ? `${project.id}:${project.begun}` : '';
  if (a?.member && mayLead(a.role)) {
    nodes.push(left
      ? button(HALL_TEXT.closeHouse, { 'data-hall-close': '' }, () => closeHouse(engine))
      : button(HALL_TEXT.openHouse, { 'data-hall-openhouse': '', title: HALL_TEXT.openHouseTip }, () => confirmOpenHouse(engine)));
  }
  bar.replaceChildren(...nodes);
  bar.hidden = false;
}

/** What the bar's Hall project button shows on hall `job` for answer `a` (the site's: member, role), or null. */
let barProject = '';
function hallProjectFor(engine, job, a) {
  if (!a?.member) return null;
  const p = engine.query?.('groupHallProject', job);
  if (!p?.id) return null;
  return p.begun || mayLead(a.role) ? p : null;
}

function button(label, attrs, fn, { primary = false } = {}) {
  const b = el('button', { type: 'button', ...attrs, class: primary ? 'is-primary' : null }, label);
  b.addEventListener('click', fn);
  return b;
}

/* ------------------------------------------------------------------ */
/* The open house                                                      */
/* ------------------------------------------------------------------ */

/** hallux: the open house tells Global chat, so it asks first. */
function confirmOpenHouse(engine) {
  if (!engine.prompt) return openHouse(engine);
  engine.prompt({
    modal: true,
    text: HALL_TEXT.openConfirm,
    choices: [{ label: HALL_TEXT.openYes, value: true }, { label: HALL_TEXT.openNo, value: false }],
    onChoice: (v) => { if (v === true) openHouse(engine); },
  });
  last = 'open:asked';
  publish(engine);
  return true;
}

async function openHouse(engine) {
  const job = hallRoomJob(engine.streetTsid) || hallStreetJob(engine.streetTsid);
  const owner = ownerOf(engine, job);
  if (!owner) return false;
  try {
    const a = await siteApi().open(owner.id);
    const until = Number(a?.open?.until) || 0;
    if (until > Date.now()) openHalls.set(String(job), { job: String(job), group: owner.id, name: owner.name, until });
    last = `open:${job}:${a?.announced ? 'announced' : 'quiet'}`;
    say(engine, a?.announced ? HALL_TEXT.opened : HALL_TEXT.openedQuiet, 4200);
  } catch (err) {
    last = `open:${job}:refused`;
    say(engine, err?.message || HALL_TEXT.offline);
  }
  renderBar(engine);
  publish(engine);
  return true;
}

async function closeHouse(engine) {
  const job = hallRoomJob(engine.streetTsid) || hallStreetJob(engine.streetTsid);
  const owner = ownerOf(engine, job);
  if (!owner) return false;
  try {
    await siteApi().close(owner.id);
    openHalls.delete(String(job));
    last = `close:${job}`;
    say(engine, HALL_TEXT.closed);
  } catch (err) {
    say(engine, err?.message || HALL_TEXT.offline);
  }
  renderBar(engine);
  publish(engine);
  return true;
}

/** The card every player online gets when a hall opens (the Global line is the server's). */
function showOpenCard(engine, row) {
  if (typeof document === 'undefined') return;
  ensureCss();
  card?.remove();
  card = el('div', { class: 'hall-card', role: 'status', 'data-hall-card': row.job });
  const p = el('p', {}, HALL_TEXT.announce(row.name));
  const actions = el('div');
  actions.append(
    button(HALL_TEXT.notNow, { 'data-hall-card-no': '' }, () => { card?.remove(); card = null; }),
    button(HALL_TEXT.goThere, { 'data-hall-card-go': '' }, () => { card?.remove(); card = null; goHall(engine, row.job); }, { primary: true }),
  );
  card.append(p, actions);
  document.body.append(card);
  setTimeout(() => { if (card?.dataset.hallCard === row.job) { card.remove(); card = null; } }, 60000);
}

/**
 * hallux #7: a hall just finished (street-jobs-feature's project_built): its members get a card with
 * Go in now, and its administrator and officers a What next list. True when the card was shown.
 */
function showBuiltCard(engine, { job, group } = {}) {
  if (typeof document === 'undefined' || !group?.id) return false;
  const mine = myGroups(engine).find((g) => Number(g?.id) === Number(group.id));
  if (!mine) return false;
  ensureCss();
  card?.remove();
  card = el('div', { class: 'hall-card is-built', role: 'status', 'data-hall-card': String(job), 'data-hall-built': String(job) });
  card.append(el('b', { class: 'hall-card-kicker' }, HALL_TEXT.builtKicker));
  card.append(el('p', {}, HALL_TEXT.builtLine(mine.name || group.name, HALL_STREETS[String(job)]?.name || '')));
  if (mayLead(mine.role)) {
    const ul = el('ul', { 'data-hall-next': '' });
    for (const line of HALL_TEXT.next) ul.append(el('li', {}, line));
    card.append(el('p', { class: 'hall-card-next' }, HALL_TEXT.whatNext), ul);
  }
  const actions = el('div');
  actions.append(
    button(HALL_TEXT.later, { 'data-hall-card-no': '' }, () => { card?.remove(); card = null; }),
    button(HALL_TEXT.goIn, { 'data-hall-card-go': '' }, () => { card?.remove(); card = null; goHall(engine, String(job)); }, { primary: true }),
  );
  card.append(actions);
  document.body.append(card);
  last = `built:${job}`;
  publish(engine);
  return true;
}

/* ------------------------------------------------------------------ */
/* Go to my hall                                                       */
/* ------------------------------------------------------------------ */

/** The halls you can go to now (yours, then the open ones), for the Home window and /hall. */
function choices(engine) {
  return hallChoices(myGroups(engine), [...openHalls.values()]);
}

/** #1418: TSIDs that must never be stored as a Group Hall's origin street (hall rooms/libraries/streets/machine rooms, Lab, homes). */
function isForbiddenHallOriginTsid(tsid) {
  const t = String(tsid || '');
  if (!t) return true;
  if (hallRoomJob(t) || hallStreetJob(t) || machineRoomJob(t)) return true;
  if (isTesterLabTsid(t) || isWeirdRoomTsid(t)) return true;
  if (isHomePlaceTsid(t) || t.startsWith('MPH_') || t.startsWith('RH_TOWER_')) return true;
  return false;
}

function cleanHallOriginSpot(spot) {
  if (!spot?.tsid || isForbiddenHallOriginTsid(spot.tsid)) return null;
  return {
    tsid: String(spot.tsid),
    label: String(spot.label || ''),
    hubName: String(spot.hubName || ''),
    x: Number.isFinite(Number(spot.x)) ? Math.round(Number(spot.x)) : null,
    y: Number.isFinite(Number(spot.y)) ? Math.round(Number(spot.y)) : null,
  };
}

/**
 * #1418: snapshot the player's origin street before teleporting into a Group Hall via goHall.
 * Preserves any existing returnTo when hopping from another hall, Testers' Lab, own home, or a
 * scene, and never stores a hall room/library/street/machine-room or Lab TSID as the origin.
 */
function snapshotHallOrigin(engine) {
  if (hereJob(engine?.streetTsid) && hallReturnTo) {
    const keep = cleanHallOriginSpot(hallReturnTo);
    if (keep) return keep;
  }
  const fromPlace = cleanHallOriginSpot(engine?.query?.('placeReturnTo', engine));
  if (fromPlace) return fromPlace;
  const homeCtx = engine?.homeContext?.();
  if (homeCtx?.inHome) {
    const fromHome = cleanHallOriginSpot(homeCtx.returnLocation) || cleanHallOriginSpot(homeCtx.wayOut);
    if (fromHome) return fromHome;
  }
  if (engine?.inScene?.()) {
    const fromScene = cleanHallOriginSpot(engine.sceneReturnTo) || cleanHallOriginSpot(engine.homeWayOut?.());
    if (fromScene) return fromScene;
  }
  return cleanHallOriginSpot({
    tsid: engine?.streetTsid,
    label: engine?.street?.label || '',
    hubName: engine?.street?.hubName || '',
    x: engine?.player?.x,
    y: engine?.player?.y,
  });
}

/** #1418: Back to world (X -> B) from any place of a hall entered via teleport: return to saved origin street. */
async function leaveBackToOrigin(engine) {
  const job = hereJob(engine?.streetTsid);
  if (!job || !hallReturnTo || hallReturnTo.job !== job || !hallReturnTo.tsid) return false;
  const dst = { ...hallReturnTo };
  const hadRoom = Boolean(room);
  const prevRoom = room;
  closeCabinetStylePicker();
  room = null;
  closeDecorate();
  closeStorageWindow();
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  const spot = Number.isFinite(dst.x) && Number.isFinite(dst.y) ? { spawnX: dst.x, spawnY: dst.y } : {};
  const ok = (await engine.enter?.(dst.tsid, { ...spot, bypassFeatureGates: true, teleport: true })) !== false;
  if (!ok) {
    room = prevRoom;
    return false;
  }
  if (hallReturnTo?.job === job) hallReturnTo = null;
  last = `back:${dst.tsid}`;
  renderBar(engine);
  publish(engine);
  return true;
}

/** Teleport to hall `job`'s street (Teleport home's rules): true when going. */
function goHall(engine, job) {
  if (!mp(engine)) {
    say(engine, HALL_TEXT.solo);
    return false;
  }
  const hall = HALL_STREET_JOBS[String(job)];
  if (!hall || !hallSocialJob(job)) return false;
  const blocked = engine.homeTripBlock?.();
  if (blocked) {
    say(engine, blocked.msg);
    last = `go:${job}:held`;
    publish(engine);
    return false;
  }
  const prevReturn = hallReturnTo;
  const origin = snapshotHallOrigin(engine);
  hallReturnTo = origin ? { job: String(job), ...origin, entered: false } : null;
  last = `go:${job}`;
  publish(engine);
  // The hall street's own check (members, or anyone while it is open) is group-hall-street-feature's.
  const went = enterHall(engine, String(job));
  if (!went) hallReturnTo = prevReturn;
  return went;
}

/** /hall and the Home window's place: one hall goes at once; several open a picker. */
function hallGoCommand(engine) {
  if (!mp(engine)) {
    say(engine, HALL_TEXT.solo);
    return false;
  }
  const list = choices(engine);
  if (!list.length) {
    say(engine, HALL_TEXT.noHall);
    last = 'go:none';
    publish(engine);
    return false;
  }
  if (list.length === 1) return goHall(engine, list[0].job);
  openPickDialog({
    title: HALL_TEXT.pickHall,
    items: list.map((c) => ({ cls: c.job, label: `${HALL_TEXT.hallPlace(c.name)}${c.open ? HALL_TEXT.openSuffix : ''}`, icon: HALL_HUT_ART.card, note: HALL_STREET_JOBS[c.job].lotName })),
    onPick: (job) => goHall(engine, job),
  });
  return true;
}

/* ------------------------------------------------------------------ */
/* The room                                                            */
/* ------------------------------------------------------------------ */

/**
 * I415: the spot in front of hall `job`'s building on its street (the machine room's way out stands
 * there: hallFrontSpot), else beside the hall's signpost. Kept once read.
 */
const fronts = new Map();
async function frontOf(job) {
  if (fronts.has(job)) return fronts.get(job);
  let spot = null;
  try {
    spot = hallFrontSpot(await loadStreetData(machineRoomTsid(job)));
  } catch { /* the signpost below */ }
  if (spot) fronts.set(job, spot);
  const hall = HALL_STREET_JOBS[job];
  return spot || (hall?.inside ? { tsid: hall.tsid, x: hall.inside.x, y: hall.inside.y } : null);
}

/** A way into a room on its way (one at a time: a second click on the door waits for the first). */
let entering = false;

/**
 * Into the hall's room through one of its doors (members, or anyone while it is open), in front of the
 * door you came through (hallRoomSpawnX): `from` 'lot' (the lot building's Enter on the public street,
 * lane hallobby: the left door), 'street' (the hall building's door on the hall street, I415: the right
 * door) or 'machine' (the machine room's Exit: the middle door). Answers whether you went in (null:
 * another way in is already on its way).
 */
async function enterRoom(engine, job, { x = null, from = 'lot' } = {}) {
  const hall = HALL_STREET_JOBS[job];
  const owner = ownerOf(engine, job);
  if (!hall || !owner) {
    if (hallReturnTo && !hallReturnTo.entered && hallReturnTo.job === job) hallReturnTo = null;
    if (hall) say(engine, HALL_TEXT.offline);
    return false;
  }
  if (entering) return null;
  entering = true;
  let a;
  let front = null;
  try {
    [a, front] = await Promise.all([loadHall(owner.id), frontOf(job)]);
  } catch (err) {
    if (hallReturnTo && !hallReturnTo.entered && hallReturnTo.job === job) hallReturnTo = null;
    say(engine, err?.message || HALL_TEXT.offline);
    return false;
  } finally {
    entering = false;
  }
  if (!mayEnterHall({ member: a?.member === true, openUntil: Number(a?.open?.until) || 0 })) {
    if (hallReturnTo && !hallReturnTo.entered && hallReturnTo.job === job) hallReturnTo = null;
    say(engine, `The location is the property of ${a?.group?.name || owner.name}, and you are not a member.`);
    last = `room:${job}:refused`;
    publish(engine);
    return false;
  }
  room = { job, group: owner.id, name: String(a?.group?.name || owner.name), decor: hallRoomDecor(a?.decor), raw: rawDecor(a?.decor), rev: Number(a?.rev) || 0, member: a?.member === true, decorate: a?.decorate === true && a?.member === true, arrange: a?.member === true && (a?.arrange === true || a?.decorate === true), role: a?.role || null, other: hallOtherRoom(a, false), cabinet: Array.isArray(a?.cabinet) ? a.cabinet : null, from: ['machine', 'street'].includes(from) ? from : 'lot', front };
  engine.playSound?.('DOOR_OPEN');
  showRoom(engine, { x, quiet: false });
  last = `room:${job}:${room.from}`;
  publish(engine);
  return true;
}

/**
 * Lane library408: hall `job`'s Library is built (its project row; the demo's &halllib=built), or the server
 * has not said yet (null).
 */
const libraryState = (engine, job) => engine.query?.('groupHallLibrary', job) ?? null;

/**
 * Lane library408: into hall `job`'s Library through its Annex's door (members only, an open house or not;
 * the realtime server's group_hall_library.go checks the same), in front of its way out. Answers whether you
 * went in (null: another way in is already on its way).
 */
async function enterLibrary(engine, job) {
  const hall = HALL_STREET_JOBS[job];
  const owner = ownerOf(engine, job);
  if (!hall || !owner) {
    if (hall) say(engine, HALL_TEXT.offline);
    return false;
  }
  if (libraryState(engine, job) !== 'built') {
    say(engine, LIBRARY_TEXT.notBuilt);
    return false;
  }
  if (entering) return null;
  entering = true;
  let a;
  try {
    a = await loadHall(owner.id);
  } catch (err) {
    say(engine, err?.message || LIBRARY_TEXT.failed);
    return false;
  } finally {
    entering = false;
  }
  const openUntil = Number(a?.open?.until) || 0;
  const may = mayEnterHall({ member: a?.member === true, openUntil });
  if (!may || !a?.library) {
    say(engine, LIBRARY_TEXT.members(a?.group?.name || owner.name));
    last = `library:${job}:refused`;
    publish(engine);
    return false;
  }
  const isMember = a?.member === true;
  room = {
    job,
    group: owner.id,
    name: String(a?.group?.name || owner.name),
    decor: libraryRoomDecor(a.library.decor),
    raw: rawDecor(a.library.decor),
    rev: Number(a.library.rev) || 0,
    member: isMember,
    decorate: isMember && a?.decorate === true,
    arrange: isMember && (a?.arrange === true || a?.decorate === true),
    role: isMember ? (a?.role || null) : null,
    other: isMember ? hallOtherRoom(a, true) : null,
    cabinet: null,
    from: 'annex',
    lib: true,
    front: null,
  };
  engine.playSound?.('DOOR_OPEN');
  showRoom(engine, { x: null, quiet: false });
  last = `library:${job}:in`;
  publish(engine);
  return true;
}

/** Lane library408: the spot in front of hall `job`'s Library Annex on its street (screen px), or null. */
async function libraryFront(engine, job) {
  const hall = HALL_STREET_JOBS[job];
  const place = HALL_BOOK_PLACES[job]?.bookcase;
  if (!hall || !place) return null;
  try {
    const data = await loadStreetData(hall.tsid);
    const spot = libraryFrontSpot(
      { x: place.x - (Number(data?.bounds?.l) || 0), y: place.y - (Number(data?.bounds?.t) || 0) },
      libraryAnnexFor(job, 'built'),
      platformsScreen(data),
    );
    return spot ? { tsid: hall.tsid, ...spot } : null;
  } catch {
    return null;
  }
}

/** Lane library408: out of the Library by its door, onto the hall street in front of the Annex. */
async function leaveLibrary(engine, { text = '' } = {}) {
  const job = room?.job || libraryJob(engine.streetTsid);
  const hadRoom = Boolean(room);
  clearHallLampTargets(engine);
  room = null;
  closeDecorate(engine);
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  if (text) say(engine, text, 4200);
  const hall = HALL_STREET_JOBS[job];
  if (!hall) return false;
  last = `library-out:${job}`;
  publish(engine);
  engine.playSound?.('DOOR_OPEN');
  const front = await libraryFront(engine, job);
  if (!front) return engine.enter?.(hall.lot, { spawnX: hall.lotOut.x, spawnY: hall.lotOut.y, bypassFeatureGates: true });
  return engine.enter?.(front.tsid, { spawnX: front.x, spawnY: front.y });
}

/** Lane library408: the reading room's way out, its sign over it (both on the back wall, behind the furniture). */
function spawnLibraryExit(engine, groundY) {
  const D = LIBRARY_EXIT;
  const foot = hallMachineDoorY(groundY);
  const door = new engine.PIXI.Sprite(textureFromUrl(D.art));
  anchorBottomCentre(door, 'deco');
  door.width = D.w;
  door.height = D.h;
  door.x = D.x;
  door.y = foot + D.sink;
  door.zIndex = D.z;
  door.label = 'group-hall-library-exit';
  const sign = new engine.PIXI.Sprite(textureFromUrl(D.sign.art));
  anchorBottomCentre(sign, 'deco');
  sign.width = D.sign.w;
  sign.height = D.sign.h;
  sign.x = D.x + D.sign.dx;
  sign.y = foot - D.h - D.sign.gap;
  sign.zIndex = D.z;
  sign.eventMode = 'none';
  sign.label = 'group-hall-library-sign';
  engine.entityLayer.addChild(sign, door);
  return engine.register?.({ classId: CLASS_LIB_EXIT, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: LIBRARY_TEXT.exit, subtitle: LIBRARY_TEXT.exitTip, sprite: door, state: { job: room?.job } }) || null;
}

/** Lane library408: the Library's reading room as `room` holds it. */
function showLibrary(engine, { x = null, quiet = false } = {}) {
  const hall = HALL_STREET_JOBS[room.job];
  const built = hallRoomScene(engine, room.decor, { endDoors: false });
  const spawnX = Number.isFinite(x) ? Math.max(60, Math.min(built.width - 60, x)) : LIBRARY_ARRIVE_X;
  enteringOwnScene = true;
  try {
    engine.enterScene({
      tsid: libraryTsid(room.job),
      label: LIBRARY_TEXT.roomName(room.name),
      hubName: hall.hubName,
      width: built.width,
      height: built.height,
      background: built.background,
      platforms: built.platforms,
      walls: [],
      spawn: { x: spawnX, y: built.groundY },
      returnTo: { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y },
      keepWindows: quiet,
      leaveFree: true,
    });
  } finally {
    enteringOwnScene = false;
  }
  const spots = built.populate(engine);
  room.targets = { exit: spawnLibraryExit(engine, built.groundY) };
  room.pieces = spots?.pieces || [];
  syncHallLampTargets(engine);
  room.syncDepth = wrapHallSyncDepth(spots?.syncDepth || null, room.pieces);
  // features/hall-library-feature.js: the bays' books and names, the windows' sky. Lane hallseats: the seats.
  engine.query?.('hallLibraryShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, width: built.width, background: built.background }, engine);
  engine.query?.('hallRoomShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, doorX: LIBRARY_EXIT.x, width: built.width, decor: room.decor, pieces: room.pieces, library: true, decorate: Boolean(room.decorate), decorating: () => Boolean(decorWin) }, engine);
  if (hallReturnTo && hallReturnTo.job === room.job) hallReturnTo.entered = true;
  mascot = null;
  renderBar(engine);
}

/** Draw the room as `room` holds it (again in place after a change, `quiet`). */
function showRoom(engine, { x = null, quiet = false } = {}) {
  if (!room) return;
  if (room.lib) {
    cancelHallDrag();
    clearHallHover();
    room.norm = normalizeHomeDecorState(room.decor);
    showLibrary(engine, { x, quiet });
    return;
  }
  cancelHallDrag();
  clearHallHover();
  clearHallPlaceMarker();
  room.norm = normalizeHomeDecorState(room.decor);
  const hall = HALL_STREET_JOBS[room.job];
  const built = hallRoomScene(engine, room.decor);
  // In by the door you came through, in front of it, as you come into a house (hallRoomSpawnX: the right
  // door's x less 80, the left door's plus 80, or beside the middle door).
  const spawnX = Number.isFinite(x) ? Math.max(60, Math.min(built.width - 60, x)) : hallRoomSpawnX(room.from, { doorX: built.doorX, leftDoorX: built.leftDoorX, width: built.width });
  enteringOwnScene = true;
  try {
    engine.enterScene({
      tsid: hallRoomTsid(room.job),
      label: HALL_TEXT.roomName(room.name),
      hubName: hall.hubName,
      width: built.width,
      height: built.height,
      background: built.background,
      platforms: built.platforms,
      walls: [],
      spawn: { x: spawnX, y: built.groundY },
      // Lane hallobby: the way back is the way in, the lot on the public street (screen space; a public
      // street, so a trip out that fails falls back there, and a reload starts there as before, #1168).
      returnTo: { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y },
      keepWindows: quiet,
      // #1176: a room in the hall holds nobody; /home and teleports leave it.
      leaveFree: true,
    });
  } finally {
    enteringOwnScene = false;
  }
  const spots = built.populate(engine);
  // Lane hallobby: the room's three doors, one verb each. The right is a house's door on the right end
  // wall, out to the hall street; the left, the same door mirrored onto the left end wall (homes-feature
  // hallRoomScene), back out to the lot; the middle, the machine room's.
  const exit = spots.door;
  room.targets = {
    exit: engine.register?.({ classId: CLASS_EXIT, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.streetDoor, subtitle: HALL_TEXT.streetDoorSub, sprite: exit, state: { job: room.job } }),
    lot: spots.leftDoor ? engine.register?.({ classId: CLASS_LOT_DOOR, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.leave, subtitle: HALL_TEXT.leaveTip(hall.lotName), sprite: spots.leftDoor, state: { job: room.job } }) : null,
    machine: spawnMachineDoor(engine, built.groundY, built.width),
    cabinet: spawnCabinet(engine, built.groundY),
  };
  room.pieces = spots?.pieces || [];
  syncHallLampTargets(engine);
  // Stage 3 (features/hall-extras-feature.js): the group's vault, and its crest on the Hall Banners (#1129).
  // Lane hallseats: features/seats-feature.js puts Sit on the room's seats from these pieces, for everyone
  // in the room (its name for their subtitle), and holds them while the Decorate window is open.
  engine.query?.('hallRoomShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, doorX: built.doorX, width: built.width, decor: room.decor, pieces: room.pieces, decorate: Boolean(room.decorate), decorating: () => Boolean(decorWin) }, engine);
  // #1595: the vault (hall-extras-feature's, drawn on the back wall's line) at its depth.
  placeVaultDepth(engine, built.groundY);
  room.syncDepth = wrapHallSyncDepth(spots?.syncDepth || null, room.pieces);
  mascot = hallMascotChoice().on ? spawnMascot(engine, built.groundY, built.doorX) : null;
  // Lane hallfixtures: what Decorate's drag of the vault and the cabinet measures by.
  room.groundY = built.groundY;
  room.width = built.width;
  const fx = hallFixtureSpots(room.decor, built.width);
  if (hallReturnTo && hallReturnTo.job === room.job) hallReturnTo.entered = true;
  engine.setData?.('hallFixtures', `vault:${fx.vault},cabinet:${fx.cabinet}`);
  wireHallPlaceTarget(engine);
  // #2037: re-seat shared tabletop stacks onto placed table holders after scene population / decor updates.
  engine.redrawDroppedStacks?.();
  renderBar(engine);
}

/**
 * #2037 (Austin Option A): find the placed piece in a Group Hall Room whose resting surface holds a
 * stack at (x, y) (used by game.js spawnDroppedItemStack to seat shared tabletop stacks above tables).
 */
export function hallStackHostAt(decor, x, y) {
  const placed = Array.isArray(decor?.placed) ? decor.placed : [];
  const px = Number(x);
  const py = Number(y);
  if (!placed.length || !Number.isFinite(px) || !Number.isFinite(py)) return null;
  let best = null;
  let bestDiff = Infinity;
  let bestZ = -Infinity;
  for (const row of placed) {
    if (!row || row.id == null) continue;
    for (const line of restLines(row)) {
      if (px < line.left - 4 || px > line.right + 4) continue;
      const diff = Math.abs(py - line.top);
      if (diff > 10) continue;
      const z = Number(row.z) || 0;
      if (diff < bestDiff - 1 || (Math.abs(diff - bestDiff) <= 1 && z >= bestZ)) {
        best = row;
        bestDiff = diff;
        bestZ = z;
      }
    }
  }
  return best ? best.id : null;
}

let hallPlaceEngine = null;
let hallPlaceDrag = null;
let hallPlaceMarker = null;

function clearHallPlaceMarker() {
  if (hallPlaceMarker && !hallPlaceMarker.destroyed) hallPlaceMarker.destroy();
  hallPlaceMarker = null;
}

function drawHallPlaceMarker(engine, hit, ok = true) {
  clearHallPlaceMarker();
  if (!hit || !engine?.PIXI || !engine?.entityLayer) return;
  const g = new engine.PIXI.Graphics();
  g.label = 'hall-place-marker';
  g.zIndex = 95;
  g.eventMode = 'none';
  const color = ok ? 0xf3d46b : 0xe05a5a;
  g.roundRect(hit.x - 22, hit.y - 4, 44, 7, 3).fill({ color, alpha: 0.85 });
  engine.entityLayer.addChild(g);
  hallPlaceMarker = g;
}

function hallPlaceActive(engine) {
  return Boolean(room && !room.lib && !decorWin && room.norm && engine?.streetTsid === hallRoomTsid(room.job));
}

function wireHallPlaceTarget(engine) {
  if (hallPlaceEngine === engine) return;
  hallPlaceEngine = engine;
  const canvas = () => (typeof document !== 'undefined' ? document.querySelector('#game-root > canvas') : null);
  registerDropTarget({
    id: 'hall-place',
    order: 62,
    scope: canvas,
    start(d) {
      const st = d.stack;
      hallPlaceDrag = st.from === 'pack' && st.cls && !isFurniture(st.cls) && hallPlaceActive(engine)
        ? {
          cls: st.cls,
          count: Math.max(1, Math.floor(Number(st.count) || 1)),
          copy: Number.isInteger(st.copy) ? st.copy : null,
          bag: st.bag || null,
          ds: draggedStack(engine, st),
          st: { ...st },
        }
        : null;
    },
    over(d, at) {
      if (!hallPlaceDrag || !hallPlaceActive(engine)) return null;
      const c = canvas();
      const p = worldPoint(engine, c, at.x, at.y);
      if (!p) return null;
      const hit = stackSurfaceAt(room.norm, p.x, p.y);
      if (hit?.on == null) {
        clearHallPlaceMarker();
        showWorldDropTip('');
        return null;
      }
      let why = engine.packDropBlocked?.(hallPlaceDrag.cls, hallPlaceDrag.st) || '';
      const px = Number(engine.player?.x);
      const py = Number(engine.player?.y);
      if (!why && Number.isFinite(px) && Number.isFinite(py) && Math.hypot(hit.x - px, hit.y - py) > DROP_REACH) {
        why = 'Get closer to set it down here.';
      }
      drawHallPlaceMarker(engine, hit, !why);
      showWorldDropTip(why || 'Set on table', Boolean(why), at.x, at.y);
      return { ok: !why, hit };
    },
    leave() {
      if (!hallPlaceDrag) return;
      clearHallPlaceMarker();
      showWorldDropTip('');
    },
    drop(d, at, res) {
      const drag = hallPlaceDrag;
      hallPlaceDrag = null;
      clearHallPlaceMarker();
      showWorldDropTip('');
      if (!drag || res?.ok === false || !res?.hit || !hallPlaceActive(engine)) return;
      const count = drag.ds ? draggedCount(engine, drag.ds) : drag.count;
      const out = engine.dropPackStackAt?.(drag.cls, count, res.hit.x, res.hit.y, {
        floor: true,
        pointer: true,
        ...(drag.bag ? { bag: drag.bag } : {}),
        copy: drag.copy,
        beforeRemove: (n) => takeDragged(engine, drag.ds, n),
        beforeShare: (n) => markDragged(engine, drag.ds, n),
      });
      if (!out?.ok) {
        if (out?.msg) engine.toast?.(out.msg);
        engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
      }
    },
    end() {
      hallPlaceDrag = null;
      clearHallPlaceMarker();
      showWorldDropTip('');
    },
  });
}

/** #1595: the vault's sprite at its depth: its y forward of the back wall's line (hallVaultY), its drawing order. */
function placeVaultDepth(engine, groundY) {
  const spr = engine?.query?.('hallVaultView');
  if (!spr || spr.destroyed || !room || room.lib || !Number.isFinite(Number(groundY))) return;
  const plat = hallFixturePlat(room.decor, 'vault');
  spr.y = hallVaultY(groundY) + hallFixtureDy(plat);
  spr.zIndex = hallFixtureZ('vault', plat);
}

/**
 * I415: the door to the Community Machine Room, the room's sign over it (the sign is only a picture); lane
 * hallobby: in the middle of the room; lane halldoorsign: set into the back wall, its foot on the wall's
 * base (hallMachineDoorY), behind the furniture and the avatars. You still come back in on the walk line
 * in front of it (hallRoomSpawnX).
 */
function spawnMachineDoor(engine, groundY, width) {
  const D = HALL_MACHINE_DOOR;
  const x = hallMachineDoorX(width);
  const foot = hallMachineDoorY(groundY);
  const door = new engine.PIXI.Sprite(textureFromUrl(D.art));
  anchorBottomCentre(door, 'deco');
  door.width = D.w;
  door.height = D.h;
  door.x = x;
  door.y = foot + D.sink;
  door.zIndex = D.z;
  door.label = 'group-hall-machine-door';
  const sign = new engine.PIXI.Sprite(textureFromUrl(D.sign.art));
  anchorBottomCentre(sign, 'deco');
  sign.width = D.sign.w;
  sign.height = D.sign.h;
  sign.x = x;
  sign.y = foot - D.h - D.sign.gap;
  sign.zIndex = D.z;
  sign.eventMode = 'none';
  sign.label = 'group-hall-machine-sign';
  engine.entityLayer.addChild(sign, door);
  return engine.register?.({ classId: CLASS_MACHINE_DOOR, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.machineDoor, subtitle: HALL_TEXT.machineDoorSub, sprite: door, state: { job: room?.job } }) || null;
}

/**
 * The group cabinet. Lane hallseats (Austin 2026-12-11: "Move cabinet back to the wall."): against the back
 * wall, its foot where a house's Cabinet stands (hallCabinetY: the bookshelf plat less the art's foot), drawn
 * with the room's doors behind the furniture and the avatars (HALL_CABINET.z; #1595: or at the depth Decorate
 * stood it, hallFixtureZ); its click box is its art.
 * Lane hallfixtures: at its default spot, or where Decorate moved it (hallFixtureSpots).
 * #1335 (I491): respects room.decor.cabinetStyle (or live preview while the style picker is open).
 */
function applyCabinetSpriteLook(spr, groundY, style = '') {
  if (!spr || spr.destroyed) return;
  const art = pieceArt(CABINET_CLASS, style);
  if (art?.path) spr.texture = textureFromUrl(art.path);
  const size = furnitureSize(CABINET_CLASS, style);
  if (size?.w) {
    spr.width = size.w;
    spr.height = size.h;
  } else spr.scale.set(0.5);
  // #1595: at its depth (hallFixturePlat), forward of the back wall's line.
  const plat = hallFixturePlat(room?.decor, 'cabinet');
  spr.y = hallCabinetY(groundY, style) + hallFixtureDy(plat);
  spr.zIndex = hallFixtureZ('cabinet', plat);
}

function spawnCabinet(engine, groundY) {
  const style = cabinetStylePreview != null ? cabinetStylePreview : hallCabinetStyle(room?.decor);
  const art = pieceArt(CABINET_CLASS, style);
  const spr = new engine.PIXI.Sprite(textureFromUrl(art.path));
  anchorBottomCentre(spr, 'deco');
  applyCabinetSpriteLook(spr, groundY, style);
  spr.x = hallFixtureSpots(room?.decor).cabinet;
  spr.label = 'group-hall-cabinet';
  // #1132: its click box is the art as drawn, not a hand-set 90 x 120 that left its upper doors dead.
  engine.entityLayer.addChild(spr);
  const label = style ? pieceLabel({ classTsid: CABINET_CLASS, upgradeId: style }, HALL_TEXT.cabinet) : HALL_TEXT.cabinet;
  return engine.register?.({ classId: CLASS_CABINET, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label, subtitle: HALL_TEXT.cabinetSub(room?.name), sprite: spr, state: { job: room?.job } }) || null;
}

/* The mascot (job 14 F, ?hallmascot=1 only): idles by the door, waves when clicked, sleeps at night. */
let mascot = null;

function spawnMascot(engine, groundY, doorX = 900) {
  const spr = new engine.PIXI.Sprite(textureFromUrl(HALL_MASCOT.urls.idle));
  anchorBottomCentre(spr, 'deco');
  spr.x = doorX - HALL_MASCOT.fromDoor;
  spr.y = groundY;
  spr.zIndex = 6;
  spr.label = 'group-hall-mascot';
  spr._worldHitW = HALL_MASCOT.w;
  spr._worldHitH = HALL_MASCOT.h;
  engine.entityLayer.addChild(spr);
  const target = engine.register?.({ classId: CLASS_MASCOT, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.mascot, subtitle: HALL_TEXT.mascotSub, sprite: spr, state: { job: room?.job } }) || null;
  const m = { spr, target, pose: '', wavedAt: -Infinity, groundY };
  tickMascot(engine, m, performance.now());
  return m;
}

function tickMascot(engine, m, now) {
  if (!m || m.spr.destroyed) return;
  const night = hallMascotChoice().sleep || daylightState().phase === 'night';
  const pose = hallMascotPose({ now, wavedAt: m.wavedAt, night });
  if (pose !== m.pose) {
    m.pose = pose;
    m.spr.texture = textureFromUrl(HALL_MASCOT.urls[pose]);
    engine.setData?.('hallMascot', pose);
  }
  m.spr.width = HALL_MASCOT.w;
  // Idle: a slow breath; asleep: slower and deeper. The feet stay on the floor (anchored at the bottom).
  const breath = pose === 'wave' ? 0 : Math.sin(now / (pose === 'asleep' ? 900 : 520)) * (pose === 'asleep' ? 0.035 : 0.02);
  m.spr.height = HALL_MASCOT.h * (1 + breath);
}

/**
 * Out of the room: by its right door to the hall's street in front of the building (I415, lane
 * hallobby), or, walked out by the server (`toLot`), to the hall's lot street.
 */
async function leaveRoom(engine, { toLot = false, text = '' } = {}) {
  const job = room?.job || hallRoomJob(engine.streetTsid);
  const hall = HALL_STREET_JOBS[job];
  const known = room?.front || null;
  const hadRoom = Boolean(room);
  closeCabinetStylePicker();
  clearHallLampTargets(engine);
  room = null;
  closeDecorate(engine);
  closeStorageWindow();
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  if (text) say(engine, text, 4200);
  if (!hall) return false;
  last = `left:${job}`;
  publish(engine);
  const front = toLot ? null : known || (await frontOf(job));
  if (!front) return engine.enter?.(hall.lot, { spawnX: hall.lotOut.x, spawnY: hall.lotOut.y, bypassFeatureGates: true });
  return engine.enter?.(front.tsid, { spawnX: front.x, spawnY: front.y });
}

/**
 * Lane hallobby: out of the room by its left door, the way in from the lot building: back to the lot
 * street, stood in front of the lot (group-hall-street-feature leaveToLot).
 */
function toLot(engine) {
  const job = room?.job || hallRoomJob(engine.streetTsid);
  if (!HALL_STREET_JOBS[job]) return false;
  const hadRoom = Boolean(room);
  closeCabinetStylePicker();
  clearHallLampTargets(engine);
  room = null;
  closeDecorate(engine);
  closeStorageWindow();
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  last = `lot:${job}`;
  publish(engine);
  engine.playSound?.('DOOR_OPEN');
  return leaveToLot(engine, job);
}

/** I415: through the Hall Room's door into the Community Machine Room, in front of its arched door. */
function toMachineRoom(engine) {
  const job = room?.job || hallRoomJob(engine.streetTsid);
  if (!HALL_STREET_JOBS[job]) return false;
  const hadRoom = Boolean(room);
  closeCabinetStylePicker();
  clearHallLampTargets(engine);
  room = null;
  closeDecorate(engine);
  closeStorageWindow();
  if (hadRoom) engine?.query?.('hallRoomLeft', engine);
  last = `machine:${job}`;
  publish(engine);
  engine.playSound?.('DOOR_OPEN');
  return engine.enter?.(machineRoomTsid(job), { spawnX: ARCH_RETURN.x, spawnY: ARCH_RETURN.y });
}

/* ------------------------------------------------------------------ */
/* Interactive Hall & Library lamps (#1442)                           */
/* ------------------------------------------------------------------ */

let hallLampTargets = new Map();
let hallLampEngine = null;
let hallLampMenu = null;

function clearHallLampTargets(engine = hallLampEngine) {
  for (const entry of hallLampTargets.values()) {
    if (entry.target) engine?.unregister?.(entry.target);
    else if (entry.box && !entry.box.destroyed) entry.box.destroy({ children: true });
  }
  hallLampTargets = new Map();
  hallLampMenu?.close?.();
}

function hallLampItem(uid) {
  const id = Number(uid);
  const fromDecor = (room?.decor?.placed || []).find((p) => Number(p?.id) === id && isLampFurniture(p));
  if (fromDecor) return fromDecor;
  const fromNorm = (room?.norm?.placed || []).find((p) => Number(p?.id) === id && isLampFurniture(p));
  if (fromNorm) return fromNorm;
  return hallLampTargets.get(id)?.item || null;
}

function canSwitchHallLamps() {
  return Boolean(room?.decorate || room?.arrange || (room?.member && room?.raw?.placed && !room?.raw?.fresh));
}

function hallLampAnchor(engine, id) {
  const entry = hallLampTargets.get(Number(id));
  const item = entry?.item || hallLampItem(id);
  const canvas = hallCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  if (!item || !rect?.width || !engine?.entityLayer?.toGlobal || !engine?.PIXI?.Point) return null;
  const { w, h } = furnitureSize(item.classTsid, item.upgradeId, item);
  const top = item.slot === 'ceiling' ? 0 : -h;
  const pt = engine.entityLayer.toGlobal(new engine.PIXI.Point(Number(item.x) || 0, (Number(item.y) || 0) + top + h / 2));
  const k = rect.width / (engine.camera?.w || 960);
  const cx = rect.left + pt.x * k;
  const cy = rect.top + pt.y * k;
  const sw = Math.max(24, w * k);
  const sh = Math.max(24, h * k);
  return { left: cx - sw / 2, right: cx + sw / 2, top: cy - sh / 2, bottom: cy + sh / 2, width: sw, height: sh };
}

function syncHallLampTargets(engine) {
  hallLampEngine = engine || hallLampEngine;
  clearHallLampTargets(engine);
  if (!engine?.PIXI || !engine.entityLayer || !engine.register || !room || decorWin) return;
  const { PIXI } = engine;
  for (const entry of room.pieces || []) {
    const item = entry?.item;
    if (!item || !isLampFurniture(item) || isStorageClass(item.classTsid) || isTrophyCaseClass(item.classTsid)) continue;
    const def = furnitureDef(item.classTsid);
    if (!def) continue;
    const { w, h } = furnitureSize(item.classTsid, item.upgradeId, item);
    const box = new PIXI.Container();
    box.x = Math.round(Number(item.x) || 0);
    box.y = Math.round(Number(item.y) || 0);
    box.zIndex = 12;
    const top = item.slot === 'ceiling' ? 0 : -h;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, top, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    if (item.slot === 'ceiling') box._worldHitBelow = h;
    box.rimArt = () => (entry.box && !entry.box.destroyed ? entry.box.art || null : null);
    engine.entityLayer.addChild(box);
    const level = pieceLightLevel(item);
    const target = engine.register({
      featureId: GROUP_HALL_SOCIAL_FEATURE_ID,
      classId: CLASS_HALL_LAMP,
      label: pieceLabel(item, def.label),
      subtitle: level > 0 ? `Lit (${lightStep(level).label})` : 'Off',
      sprite: box,
      reachAnywhere: true,
      state: { uid: item.id, itemClass: item.classTsid, job: room.job },
    });
    hallLampTargets.set(item.id, { target, box, item });
  }
}

function toggleHallLamp(engine, id) {
  if (!room || !hallLampItem(id)) return false;
  if (!online(engine)) {
    say(engine, HALL_TEXT.offline);
    return false;
  }
  if (!canSwitchHallLamps()) {
    say(engine, room.member ? HALL_TEXT.arrangeUnset : HALL_TEXT.decorateNot);
    return false;
  }
  decorEdit(engine, (s) => {
    const row = placedItem(s, id);
    if (!row || !isLampFurniture(row)) return { ok: false };
    const changed = togglePieceLight(row);
    if (changed) engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
    return changed ? { ok: true } : { ok: false };
  }, { lightOnly: true });
  return true;
}

function openHallLampBrightness(engine, id) {
  const item = hallLampItem(id);
  if (!room || !item || typeof document === 'undefined') return false;
  if (!online(engine)) {
    say(engine, HALL_TEXT.offline);
    return false;
  }
  if (!canSwitchHallLamps()) {
    say(engine, room.member ? HALL_TEXT.arrangeUnset : HALL_TEXT.decorateNot);
    return false;
  }
  hallLampMenu ||= createContextMenu({
    doc: document,
    host: document.getElementById('game-root') || document.body,
    id: 'hall-lamp-menu',
    className: 'world-ctx-menu',
    setData: (k, v) => engine.setData?.(k, v),
  });
  const anchor = hallLampAnchor(engine, id);
  const placed = room.decor?.placed || room.norm?.placed || [];
  return hallLampMenu.open({
    title: `${LIGHT_TEXT.pickerTitle}: ${pieceLabel(item, labelOf(item.classTsid))}`,
    rows: lightPickerRows(item, placed),
    ...(anchor ? { anchor } : { at: { x: Math.round((window?.innerWidth || 960) / 2), y: Math.round((window?.innerHeight || 600) / 2) } }),
    owner: `hall-lamp:${item.id}`,
    data: { hallLightPicker: String(item.id) },
    onPick: (rowId) => {
      if (rowId === 'room:off' || rowId === 'room:on') {
        decorEdit(engine, (s) => {
          const n = setRoomLights(s.placed, rowId === 'room:on');
          if (n > 0) engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
          return n > 0 ? { ok: true } : { ok: false };
        }, { lightOnly: true });
        return true;
      }
      const level = pickedLevel(rowId);
      if (level != null) {
        decorEdit(engine, (s) => {
          const row = placedItem(s, id);
          if (!row || !isLampFurniture(row)) return { ok: false };
          const changed = setPieceLight(row, level);
          if (changed) engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
          return changed ? { ok: true } : { ok: false };
        }, { lightOnly: true });
      }
      return true;
    },
  });
}

/* ------------------------------------------------------------------ */
/* Decorating                                                          */
/* ------------------------------------------------------------------ */

const HALL_DRAG_DIST = 6;
let hallDragEngine = null;
let hallDragRoot = null;
let hallDragRootHandlers = null;
let hallPress = null;
let hallDrag = null;
let hallHoverId = null;
let hallHoverGlow = null;
let hallGlowFilter = null;

function hallRoomNorm() {
  if (!room) return null;
  room.norm ||= normalizeHomeDecorState(room.decor);
  return room.norm;
}

function hallCanvas() {
  if (typeof document === 'undefined') return null;
  return document.querySelector('#game-root canvas, canvas');
}

function hallWorldPoint(engine, event) {
  const canvas = hallCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  if (!rect?.width || !engine?.entityLayer?.toLocal || !engine?.PIXI?.Point) return null;
  const k = (engine.camera?.w || 960) / rect.width;
  const sx = (event.clientX - rect.left) * k;
  const sy = (event.clientY - rect.top) * k;
  const p = engine.entityLayer.toLocal(new engine.PIXI.Point(sx, sy));
  return { x: p.x, y: p.y };
}

function hallPieceBox(id) {
  return (room?.pieces || []).find((p) => p.item?.id === id)?.box || null;
}

/**
 * Lane hallfixtures: the vault and the cabinet drag like the pieces, x only along the back wall. Their hover
 * and drag ids are `fx:vault` and `fx:cabinet`; a piece's is its number.
 */
const FIXTURE_PREFIX = 'fx:';
const fixtureOf = (id) => (typeof id === 'string' && id.startsWith(FIXTURE_PREFIX) ? id.slice(FIXTURE_PREFIX.length) : '');

/** The sprite fixture `fx` is drawn as: the cabinet's (this feature's), the vault's (hall-extras-feature's), the book's (hall-guestbook-feature's), the radio's (hall-radio-feature's), or null. */
function hallFixtureView(engine, fx) {
  const spr = fx === 'cabinet' ? room?.targets?.cabinet?.sprite : fx === 'vault' ? engine?.query?.('hallVaultView') : fx === 'guestbook' ? engine?.query?.('hallGuestbookView') : fx === 'radio' ? engine?.query?.('hallRadioView', engine) : null;
  return spr && !spr.destroyed ? spr : null;
}

/** The fixture under `point` (room px): one of HALL_FIXTURE_IDS or ''; #1595: the one drawn in front first. */
function hallFixtureHit(engine, point) {
  if (!room || room.lib || !point || !Number.isFinite(room.groundY)) return '';
  const spots = hallFixtureSpots(room.decor, room.width);
  const z = (fx) => hallFixtureView(engine, fx).zIndex;
  for (const fx of HALL_FIXTURE_IDS.filter((id) => hallFixtureView(engine, id)).sort((a, b) => z(b) - z(a))) {
    const b = hallFixtureBounds(fx, spots[fx], room.groundY, room.decor);
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) return fx;
  }
  return '';
}

/**
 * What a press or a hover over `point` takes: { id, item } for a piece, { id: 'fx:<name>', fx } for a fixture, or
 * null. A fixture at the back is behind every piece (asked when no piece is); #1595: one drawn further forward (the
 * middle, the front, a guestbook over what it overlaps) is taken before the pieces it draws over.
 */
function hallGrabAt(engine, point) {
  const item = hallHit(engine, point);
  const fx = hallFixtureHit(engine, point);
  if (fx && item && room) {
    // The pieces' two holders draw at 12 (back) and 90 (front).
    const z = hallFixtureView(engine, fx)?.zIndex || 0;
    if (z > 50 || (z > 12 && !furnitureDrawsInFront(item))) return { id: `${FIXTURE_PREFIX}${fx}`, fx };
  }
  if (item) return { id: item.id, item };
  return fx ? { id: `${FIXTURE_PREFIX}${fx}`, fx } : null;
}

function canHallDrag(engine) {
  return Boolean(decorWin && (room?.decorate || room?.arrange) && !decorBusy && hallRoomJob(engine?.streetTsid) === room.job && engine?.entityLayer);
}

function hallHit(engine, point) {
  const norm = hallRoomNorm();
  if (!norm || !point) return null;
  const under = hallPiecesAt(norm, point);
  if (under.length < 2 || !engine?.entityLayer?.toGlobal) return under[0] || null;
  const byId = new Map((room?.pieces || []).map((p) => [p.item?.id, p.box]));
  return pickFront(under, engine.entityLayer.toGlobal({ x: point.x, y: point.y }), (item) => byId.get(item.id)?.art || null);
}

function clearHallHover() {
  if (hallHoverGlow && !hallHoverGlow.destroyed) hallHoverGlow.destroy({ children: true });
  hallHoverGlow = null;
  hallHoverId = null;
  const canvas = hallCanvas();
  if (canvas?.style && !hallDrag) canvas.style.cursor = '';
}

function setHallHover(engine, id) {
  if (id === hallHoverId) return;
  if (hallHoverGlow && !hallHoverGlow.destroyed) hallHoverGlow.destroy({ children: true });
  hallHoverGlow = null;
  hallHoverId = id;
  if (id == null || hallDrag) return;
  // A piece's box holds its art; a fixture is its sprite (the glow then stands where it does).
  const fx = fixtureOf(id);
  const view = fx ? hallFixtureView(engine, fx) : hallPieceBox(id);
  const art = fx ? view : view?.art;
  if (!view || view.destroyed || !art || art.destroyed || !view.parent || !engine?.PIXI) return;
  const { PIXI } = engine;
  const glow = new PIXI.Container();
  if (art.texture && art.anchor && art.scale) {
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const s = new PIXI.Sprite(art.texture);
      s.anchor.copyFrom(art.anchor);
      s.scale.copyFrom(art.scale);
      s.x = (fx ? 0 : art.x) + ox;
      s.y = (fx ? 0 : art.y) + oy;
      glow.addChild(s);
    }
    if (PIXI.ColorMatrixFilter) {
      if (!hallGlowFilter) {
        hallGlowFilter = new PIXI.ColorMatrixFilter();
        hallGlowFilter.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0.62, 0, 0, 0, 1, 0];
      }
      glow.filters = [hallGlowFilter];
    } else {
      for (const s of glow.children) s.tint = 0xfff1b0;
    }
  } else {
    const b = typeof art.getLocalBounds === 'function' ? art.getLocalBounds() : null;
    if (!b || !(b.width > 0 && b.height > 0)) return;
    const bx = Number.isFinite(b.x) ? b.x : (Number(b.minX) || 0);
    const by = Number.isFinite(b.y) ? b.y : (Number(b.minY) || 0);
    const g = new PIXI.Graphics();
    g.roundRect((fx ? 0 : (art.x || 0)) + bx - 2, (fx ? 0 : (art.y || 0)) + by - 2, b.width + 4, b.height + 4, 4)
      .stroke({ width: 3, color: 0xfff1b0, alpha: 0.95 });
    glow.addChild(g);
  }
  glow.alpha = 0.95;
  glow.x = view.x;
  glow.y = view.y;
  glow.zIndex = view.zIndex - 0.5;
  glow.eventMode = 'none';
  view.parent.addChild(glow);
  hallHoverGlow = glow;
}

/**
 * #1386: keep every tabletop rider's container in the same holder (front or back) as its host
 * when dynamic depth switches a front-plat host behind or in front of the avatar.
 */
function syncHallRiderHolders(pieces) {
  if (!Array.isArray(pieces) || !pieces.length) return;
  const byId = new Map(pieces.map((p) => [p.item?.id, p]));
  for (const p of pieces) {
    if (!p?.item?.on || !p.box || p.box.destroyed) continue;
    let host = byId.get(p.item.on);
    const seen = new Set([p.item.id]);
    while (host?.item?.on && byId.has(host.item.on) && !seen.has(host.item.id)) {
      seen.add(host.item.id);
      host = byId.get(host.item.on);
    }
    const targetParent = host?.box?.parent;
    if (targetParent && !targetParent.destroyed && p.box.parent !== targetParent) {
      targetParent.addChild(p.box);
    }
  }
}

function wrapHallSyncDepth(rawSync, pieces) {
  if (!rawSync) return null;
  return (eng, decorating) => {
    rawSync(eng, decorating);
    syncHallRiderHolders(pieces);
  };
}

let hallDragPill = null;
let hallDragSurface = null;

function clearHallDragHelpers() {
  if (hallDragPill) {
    hallDragPill.remove();
    hallDragPill = null;
  }
  if (hallDragSurface && !hallDragSurface.destroyed) hallDragSurface.destroy();
  hallDragSurface = null;
}

function updateHallDragHelpers(engine, item, snap, ev) {
  if (typeof document !== 'undefined' && ev) {
    if (!hallDragPill) {
      hallDragPill = el('div', { class: 'hall-drag-pill', 'data-hall-drag-pill': '' }, '');
      document.body?.append?.(hallDragPill);
    }
    let text = '';
    if (snap?.on != null) {
      const host = placedItem(hallRoomNorm(), snap.on);
      text = host ? `On ${labelOf(host.classTsid)}` : 'On surface';
    } else if (snap?.slot === 'wall') text = 'Wall';
    else if (snap?.slot === 'ceiling') text = 'Ceiling';
    else if (snap?.slot === 'rug') text = 'Rug';
    else if (snap?.plat === 'bookshelf') text = 'Back row';
    else if (snap?.plat === 'chair') text = 'Middle row';
    else if (snap?.plat === 'front') text = 'Front row';
    hallDragPill.textContent = text;
    hallDragPill.style.display = text ? '' : 'none';
    if (text && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
      hallDragPill.style.left = `${Math.round(ev.clientX + 14)}px`;
      hallDragPill.style.top = `${Math.round(ev.clientY - 28)}px`;
    }
  }
  if (hallDragSurface && !hallDragSurface.destroyed) hallDragSurface.destroy();
  hallDragSurface = null;
  if (snap?.on != null && engine?.PIXI?.Graphics && engine?.entityLayer) {
    const host = placedItem(hallRoomNorm(), snap.on);
    const lines = host ? restLines(host) : [];
    const line = lines.find((l) => Math.abs(l.top - snap.y) <= 2) || lines[0];
    if (line) {
      const g = new engine.PIXI.Graphics();
      g.zIndex = 94;
      g.eventMode = 'none';
      if (typeof g.moveTo === 'function' && typeof g.stroke === 'function') {
        g.moveTo(line.left, line.top).lineTo(line.right, line.top).stroke({ color: 0xffe48a, width: 3, alpha: 0.9 });
      }
      engine.entityLayer.addChild(g);
      hallDragSurface = g;
    }
  }
}

function makeHallGhost(engine, item, riderList = []) {
  const { PIXI } = engine;
  const g = new PIXI.Container();
  g.zIndex = 95;
  const addPieceSprite = (row, dx = 0, dy = 0) => {
    // The piece as it is drawn now, its dye and crest with it (a dyed banner was carried white).
    const live = drawnCopy(PIXI, hallPieceBox(row.id));
    if (live) {
      live.position.set(dx, dy);
      live.alpha = 0.72;
      g.addChild(live);
      return;
    }
    const art = pieceArt(row.classTsid, row.upgradeId || '');
    const spr = new PIXI.Sprite(textureFromUrl(art.path));
    spr.anchor.set(0.5, row.slot === 'ceiling' ? 0 : 1);
    const s = pieceScale(row.classTsid, row.upgradeId || '');
    spr.scale.set((row.facingRight === false ? -1 : 1) * s, s);
    spr.x = dx;
    spr.y = dy;
    spr.alpha = 0.72;
    g.addChild(spr);
  };
  addPieceSprite(item, 0, 0);
  for (const r of riderList) addPieceSprite(r, r.x - item.x, r.y - item.y);
  g.eventMode = 'none';
  engine.entityLayer.addChild(g);
  return g;
}

/** A fixture's ghost: its art, see-through, carried along the back wall's line. */
function makeFixtureGhost(engine, fx) {
  const view = hallFixtureView(engine, fx);
  if (!view || !engine?.PIXI) return null;
  const { PIXI } = engine;
  const g = new PIXI.Container();
  g.zIndex = 95;
  const spr = new PIXI.Sprite(view.texture);
  spr.anchor.copyFrom(view.anchor);
  spr.scale.copyFrom(view.scale);
  spr.alpha = 0.72;
  g.addChild(spr);
  g.x = view.x;
  g.y = view.y;
  g.eventMode = 'none';
  engine.entityLayer.addChild(g);
  return g;
}

/** Where fixture `fx` drops for a pointer at room x `px` (`dx`: where it was grabbed): the legal spot nearest. */
function fixtureDropX(fx, px, dx, plat = null) {
  const copy = { ...room.decor, fixtures: { ...(room.decor?.fixtures || {}) } };
  const res = moveHallFixture(copy, fx, Math.round(px + dx), plat);
  return res.ok ? res.x : hallFixtureSpots(room.decor, room.width)[fx];
}

function unbindHallPress() {
  if (typeof window === 'undefined' || !hallPress?.win) return;
  const { onMove, onUp, onKey } = hallPress.win;
  window.removeEventListener('pointermove', onMove, true);
  window.removeEventListener('pointerup', onUp, true);
  window.removeEventListener('pointercancel', onUp, true);
  window.removeEventListener('keydown', onKey, true);
}

function cancelHallDrag() {
  unbindHallPress();
  clearHallDragHelpers();
  if (hallDrag?.ghost && !hallDrag.ghost.destroyed) hallDrag.ghost.destroy({ children: true });
  if (hallDrag?.id != null) {
    const box = hallDrag.fx ? hallFixtureView(hallDragEngine, hallDrag.fx) : hallPieceBox(hallDrag.id);
    if (box && !box.destroyed) box.alpha = 1;
    for (const rid of hallDrag.riderIds || []) {
      const rbox = hallPieceBox(rid);
      if (rbox && !rbox.destroyed) rbox.alpha = 1;
    }
  }
  hallDrag = null;
  hallPress = null;
  decorWin?.classList?.remove('is-dragging');
  const canvas = hallCanvas();
  if (canvas?.style) canvas.style.cursor = '';
  hallDragEngine?.setData?.('hallDrag', '');
}

/**
 * Lane hallfixtures: a press on the vault or the cabinet in Decorate (mouse, pen or touch: pointer events).
 * Past HALL_DRAG_DIST it carries a ghost along the back wall (x only, at the spot it would drop: off the
 * doors and the other fixture, hallFixtureClampX); let go, the hall stores it there (decorEdit, so every
 * member and visitor sees it). Escape or a cancelled pointer leaves it where it was.
 */
function pressFixture(eng, e, fx, p) {
  const spots = hallFixtureSpots(room.decor, room.width);
  const dx = spots[fx] - p.x;
  const id = `${FIXTURE_PREFIX}${fx}`;
  // #1595: the pointer's height picks the depth, as a piece's drag does: the feet's spot as grabbed, from the back line.
  const was = hallFixturePlat(room.decor, fx);
  const box = hallFixtureBounds(fx, spots[fx], room.groundY, room.decor);
  const footBack = box.y + box.h - hallFixtureDy(was);
  const grabDy = box.y + box.h - p.y;
  const platAt = (pt) => hallFixturePlatNear(pt.y + grabDy - footBack);
  const onMove = (ev) => {
    if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
    if (!canHallDrag(eng)) {
      cancelHallDrag();
      return;
    }
    if (!hallPress.dragging) {
      if (Math.hypot(ev.clientX - hallPress.x, ev.clientY - hallPress.y) < HALL_DRAG_DIST) return;
      hallPress.dragging = true;
      clearHallHover();
      const view = hallFixtureView(eng, fx);
      if (view) view.alpha = 0.3;
      hallDrag = { id, fx, ghost: makeFixtureGhost(eng, fx), x: spots[fx], plat: was };
      decorWin?.classList?.add('is-dragging');
      const canvas = hallCanvas();
      if (canvas?.style) canvas.style.cursor = 'grabbing';
    }
    const pt = hallWorldPoint(eng, ev) || hallPress.lastPoint;
    if (!pt) return;
    hallPress.lastPoint = pt;
    const plat = platAt(pt);
    const x = fixtureDropX(fx, pt.x, dx, plat);
    hallDrag.x = x;
    hallDrag.plat = plat;
    const view = hallFixtureView(eng, fx);
    if (hallDrag.ghost && !hallDrag.ghost.destroyed) {
      hallDrag.ghost.x = x;
      if (view) hallDrag.ghost.y = view.y + hallFixtureDy(plat) - hallFixtureDy(was);
    }
    eng.setData?.('hallDrag', `${id}:${x}${plat === 'bookshelf' ? '' : `:${plat}`}`);
    updateHallDragHelpers(eng, null, { plat }, ev);
  };
  const onUp = (ev) => {
    if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
    const wasDragging = hallPress.dragging;
    const cancelled = ev.type === 'pointercancel';
    const pt = !cancelled ? (hallWorldPoint(eng, ev) || hallPress.lastPoint) : null;
    cancelHallDrag();
    if (!wasDragging || cancelled || !pt || !canHallDrag(eng)) return;
    const plat = platAt(pt);
    const x = fixtureDropX(fx, pt.x, dx, plat);
    if (x === spots[fx] && plat === was) return;
    arrangeFor(eng).tracked((s) => moveHallFixture(s, fx, x, plat), [id]);
  };
  const onKey = (ev) => {
    if (ev.key !== 'Escape' || (!hallDrag && !hallPress)) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    cancelHallDrag();
  };
  hallPress = { id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, lastPoint: p, win: { onMove, onUp, onKey } };
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('keydown', onKey, true);
  }
}

/**
 * #1148 / #1134: drag placed furniture in the Hall Room while Decorate is open to snap between back
 * (bookshelf), middle (chair) and front depth lines and across x, matching houses (homes-feature.js)
 * and Glitch (HandOfDecorator.as 1121, 1280-1286).
 */
function bindHallDrag(engine) {
  hallDragEngine = engine;
  if (typeof document === 'undefined') return;
  const root = document.getElementById('game-root') || document.body;
  if (!root || hallDragRoot === root) return;
  unbindHallDragRoot();
  const isCanvas = (e) => e.target?.tagName === 'CANVAS';
  const onHover = (e) => {
    const eng = hallDragEngine;
    if (!canHallDrag(eng) || hallDrag || hallPress || e.pointerType !== 'mouse' || !isCanvas(e)) {
      if (!hallDrag && hallHoverId != null) clearHallHover();
      return;
    }
    const hit = hallGrabAt(eng, hallWorldPoint(eng, e));
    setHallHover(eng, hit?.id ?? null);
    if (e.target.style) e.target.style.cursor = hit ? 'grab' : '';
  };
  const onLeave = () => {
    if (!hallDrag) clearHallHover();
  };
  const onDown = (e) => {
    const eng = hallDragEngine;
    if (!canHallDrag(eng) || !isCanvas(e)) return;
    if (e.isPrimary === false || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
    const p = hallWorldPoint(eng, e);
    const got = hallGrabAt(eng, p);
    if (!got) return;
    e.stopPropagation();
    e.preventDefault();
    // Lane nudgery2: what was pressed is what the arrows nudge (Nudgery II).
    arrangeFor(eng).select(got.id);
    if (got.fx) {
      pressFixture(eng, e, got.fx, p);
      return;
    }
    const { item } = got;
    const grab = moveGrabOffset(item, hallPieceBounds(item), p, 0, true);
    const isLib = Boolean(room?.lib);
    const onMove = (ev) => {
      if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
      if (!canHallDrag(eng)) {
        cancelHallDrag();
        return;
      }
      if (!hallPress.dragging) {
        if (Math.hypot(ev.clientX - hallPress.x, ev.clientY - hallPress.y) < HALL_DRAG_DIST) return;
        hallPress.dragging = true;
        clearHallHover();
        const box = hallPieceBox(item.id);
        if (box && !box.destroyed) box.alpha = 0.3;
        const riderList = riders(hallRoomNorm(), item.id);
        const riderIds = riderList.map((r) => r.id);
        for (const rid of riderIds) {
          const rbox = hallPieceBox(rid);
          if (rbox && !rbox.destroyed) rbox.alpha = 0.3;
        }
        hallDrag = { id: item.id, item, grab, riderIds, ghost: makeHallGhost(eng, item, riderList), at: null, snap: null };
        decorWin?.classList?.add('is-dragging');
        const canvas = hallCanvas();
        if (canvas?.style) canvas.style.cursor = 'grabbing';
      }
      const pt = hallWorldPoint(eng, ev) || hallPress.lastPoint;
      if (!pt) return;
      hallPress.lastPoint = pt;
      const next = hallDragSnap(hallRoomNorm(), item, pt, grab, { library: isLib });
      if (!next) return;
      hallDrag.at = next.at;
      hallDrag.snap = next.snap;
      if (hallDrag.ghost && !hallDrag.ghost.destroyed) {
        hallDrag.ghost.x = next.snap.x;
        hallDrag.ghost.y = next.snap.y;
      }
      updateHallDragHelpers(eng, item, next.snap, ev);
      eng.setData?.('hallDrag', `${item.id}:${next.snap.x}:${next.snap.y}:${next.snap.plat || next.snap.slot}`);
    };
    const onUp = (ev) => {
      if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
      const wasDragging = hallPress.dragging;
      const cancelled = ev.type === 'pointercancel';
      const pt = !cancelled ? (hallWorldPoint(eng, ev) || hallPress.lastPoint) : null;
      const finalNext = wasDragging && pt ? hallDragSnap(hallRoomNorm(), item, pt, grab, { library: isLib }) : null;
      const riderIds = hallDrag?.riderIds || [];
      cancelHallDrag();
      if (!wasDragging || cancelled || !finalNext || !canHallDrag(eng)) return;
      const { at, snap } = finalNext;
      if (snap.x === item.x && snap.y === item.y && (snap.plat || '') === (item.plat || '') && (snap.on ?? null) === (item.on ?? null)) return;
      // #1357: optimistic visual drop so pieces stay smooth instead of jumping back while the site saves.
      const dx = snap.x - item.x;
      const dy = snap.y - item.y;
      const box = hallPieceBox(item.id);
      if (box && !box.destroyed) {
        box.x = snap.x;
        box.y = snap.y;
      }
      for (const rid of riderIds) {
        const rbox = hallPieceBox(rid);
        if (rbox && !rbox.destroyed) {
          rbox.x += dx;
          rbox.y += dy;
        }
      }
      // #1559: the drop keeps off the doors by the ghost's own rule (hallRowClearX), so it lands where the ghost stood.
      arrangeFor(eng).tracked((s) => hallMoveFurniture(s, item.id, { x: at.x, y: at.y }), [item.id]);
    };
    const onKey = (ev) => {
      if (ev.key !== 'Escape' || (!hallDrag && !hallPress)) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      cancelHallDrag();
    };
    hallPress = { id: item.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, lastPoint: p, win: { onMove, onUp, onKey } };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('keydown', onKey, true);
    }
  };
  root.addEventListener('pointermove', onHover, true);
  root.addEventListener('pointerleave', onLeave, true);
  root.addEventListener('pointerdown', onDown, true);
  hallDragRoot = root;
  hallDragRootHandlers = { onHover, onLeave, onDown };
}

function unbindHallDragRoot() {
  if (!hallDragRoot || !hallDragRootHandlers) return;
  hallDragRoot.removeEventListener('pointermove', hallDragRootHandlers.onHover, true);
  hallDragRoot.removeEventListener('pointerleave', hallDragRootHandlers.onLeave, true);
  hallDragRoot.removeEventListener('pointerdown', hallDragRootHandlers.onDown, true);
  hallDragRoot = null;
  hallDragRootHandlers = null;
}

function closeDecorate(engine = hallLampEngine, { reopen = false } = {}) {
  const wasOpen = Boolean(decorWin);
  cancelHallDrag();
  clearHallHover();
  confirming = '';
  decorWin?.remove();
  decorWin = null;
  unbindArrangeKeys();
  if (!reopen && wasOpen && room && engine && hallRoomJob(engine.streetTsid) === room.job) {
    syncHallLampTargets(engine);
  }
}

/**
 * Lane nudgery2 (Austin 2026-12-12, simplified Nudgery plan; js/hall-arrange.js): undo and redo of the room's
 * moves (the pieces, the vault and the cabinet) for everyone, and with Nudgery II the arrows nudge the one last
 * pressed. Each goes through decorEdit, so every member and visitor sees it.
 */
let hallArrange = null;
let hallArrangeEngine = null;
let arrangeKeys = null;
function arrangeFor(engine) {
  hallArrangeEngine = engine || hallArrangeEngine;
  hallArrange ||= createHallArrange({
    edit: (fn) => decorEdit(hallArrangeEngine, fn),
    decor: () => room?.decor || null,
    scope: () => (room ? `${room.job}:${room.lib ? 'library' : 'hall'}` : ''),
    lib: () => Boolean(room?.lib),
    width: () => room?.width || null,
    learned: () => hallArrangeEngine?.learnedSkills || [],
    prefs: () => loadArrangePrefs(arrangeStorage()),
    say: (msg) => msg && say(hallArrangeEngine, msg, 2400),
    changed: () => {
      renderDecorate(hallArrangeEngine);
      publish(hallArrangeEngine);
      const st = hallArrange?.state();
      if (st) hallArrangeEngine?.setData?.('hallArrange', `${st.undo},${st.redo},${st.target ?? ''},${st.last}`);
    },
  });
  return hallArrange;
}

/** The name of what the arrows move: a piece's label, the vault or the cabinet. */
function arrangeTargetName(t) {
  const fx = fixtureOfTarget(t);
  if (fx) return fx;
  const row = (hallRoomNorm()?.placed || []).find((p) => p.id === Number(t));
  return row ? labelOf(row.classTsid) : '';
}

function bindArrangeKeys(engine) {
  if (typeof window === 'undefined' || arrangeKeys) return;
  arrangeKeys = (e) => {
    // Austin 2026-12-12: Esc closes the Decorate window, from its wall and floor lists too; a field elsewhere
    // (the chat) keeps its Esc, and a drag's own Esc (bindHallDrag onKey) puts the piece back first.
    if (decorWin && e.key === 'Escape' && !hallDrag && !hallPress && !e.ctrlKey && !e.metaKey && !e.altKey
      && !(e.target?.matches?.('input, textarea, [contenteditable="true"]') && !decorWin.contains(e.target))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (confirming) {
        confirming = '';
        renderDecorate(engine);
      } else closeDecorate();
      return;
    }
    if (!decorWin || e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    const k = String(e.key || '');
    const arr = arrangeFor(engine);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zZyY]$/.test(k)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (k === 'y' || k === 'Y' || e.shiftKey) arr.redo();
      else arr.undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || hallDrag || hallPress) return;
    if ((k === 'f' || k === 'F') && arr.target != null) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const fx = fixtureOfTarget(arr.target);
      if (fx) {
        if (HALL_FIXTURE_FLIPS.includes(fx)) arr.tracked((s) => flipHallFixture(s, fx), [arr.target]);
        return;
      }
      const pid = Number(arr.target);
      if (placedItem(hallRoomNorm(), pid)) arr.tracked((s) => flipFurniture(s, pid), [pid]);
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (!dir || arr.target == null || !hasFineTouch(engine?.learnedSkills)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    arr.nudge(dir, e.shiftKey);
  };
  window.addEventListener('keydown', arrangeKeys, true);
}

function unbindArrangeKeys() {
  if (typeof window !== 'undefined' && arrangeKeys) window.removeEventListener('keydown', arrangeKeys, true);
  arrangeKeys = null;
}

/** The Decorate window's Undo and Redo, and what the arrows do (or that Nudgery II teaches them). */
function arrangeRow(engine) {
  const arr = arrangeFor(engine);
  const skill = hasFineTouch(engine?.learnedSkills);
  const undo = button(`↶ ${ARRANGE_TEXT.undo}`, { 'data-hall-arrange': 'undo', title: ARRANGE_TEXT.undoTip, 'aria-keyshortcuts': 'Control+Z' }, () => arr.undo());
  const redo = button(`↷ ${ARRANGE_TEXT.redo}`, { 'data-hall-arrange': 'redo', title: ARRANGE_TEXT.redoTip, 'aria-keyshortcuts': 'Control+Shift+Z' }, () => arr.redo());
  undo.disabled = !arr.canUndo();
  redo.disabled = !arr.canRedo();
  const name = arr.target != null ? arrangeTargetName(arr.target) : '';
  const line = !skill ? FINE_TOUCH_TEACHES : name ? HALL_ARRANGE_TEXT.nudgeHint(name) : HALL_ARRANGE_TEXT.pickFirst;
  // (el sets text only: the buttons are appended, or the row read "[object HTMLButtonElement]".)
  const row = el('div', { class: 'hall-arrange', 'data-hall-arrange-row': skill ? 'skill' : 'no-skill' });
  row.append(undo, redo, el('small', { class: skill ? 'hall-note' : 'hall-note is-greyed' }, line));
  return row;
}

/** The furniture in your pack (one line a class). */
function packFurniture(engine) {
  return Object.entries(engine.inv || {}).filter(([cls, n]) => n > 0 && isFurniture(cls)).map(([cls, n]) => ({ cls, n })).sort((a, b) => labelOf(a.cls).localeCompare(labelOf(b.cls)));
}

function openDecorate(engine) {
  if (!room?.decorate && !room?.arrange) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  ensureCss();
  closeDecorate(engine, { reopen: true });
  // The cabinet's window (or a shop dialog) closes: Decorate opened over it at the same spot (2026-12-09).
  closeStorageWindow();
  decorWin = el('div', { class: 'hall-deco', role: 'dialog', 'aria-label': HALL_TEXT.decorateTitle, 'data-hall-deco': '' });
  document.body.append(decorWin);
  clearHallLampTargets(engine);
  bindHallDrag(engine);
  bindArrangeKeys(engine);
  renderDecorate(engine);
  placeDecorWin(engine);
  refreshOther(engine);
  return true;
}

/** I660: what is put away in the hall's other room, read again as Decorate opens (someone there may have changed it). */
async function refreshOther(engine) {
  const at = room;
  if (!at?.decorate || !at.other) return;
  try {
    const a = await loadHall(at.group);
    const other = hallOtherRoom(a, Boolean(at.lib));
    if (room !== at || decorBusy || !other || other.rev <= (at.other?.rev || 0)) return;
    at.other = other;
    renderDecorate(engine);
  } catch { /* what came with the room is shown */ }
}

/** The other room's list goes with every answer that says how it is now. */
function takeOther(a) {
  if (room && a?.other?.decor) room.other = { room: a.other.room, rev: Number(a.other.rev) || 0, decor: a.other.decor };
}

/**
 * Lane hallfixtures / #1564: the Decorate window stands on the side of the game away from what is being worked
 * on, so it stays in sight: the piece (or the vault or cabinet) last pressed, or with none, the room's middle
 * (it had followed the player, and a player at one end put the window over the pieces at the other). It keeps
 * clear of the Social drawer (--inset-l / --inset-r) and stays put while a piece is dragged. On a phone it
 * fills the width either way.
 */
function decorFocus(engine) {
  const t = hallArrange?.target;
  const fx = t != null ? fixtureOfTarget(t) : '';
  if (fx && room && !room.lib) return { x: hallFixtureSpots(room.decor, room.width)[fx], y: room.groundY };
  const row = t != null && !fx ? placedItem(hallRoomNorm(), Number(t)) : null;
  if (row) {
    const b = hallPieceBounds(row);
    return { x: row.x, y: b ? b.y + b.h / 2 : row.y };
  }
  return { x: (Number(room?.width) || 1500) / 2, y: Number(room?.groundY) || Number(engine?.player?.y) || 0 };
}

/**
 * #1559: the screen rects (CSS px) Decorate keeps clear of: the piece (or the vault or cabinet) last pressed,
 * and the player's avatar (the window had covered a player standing under it). `toScreen` maps a room point.
 */
function decorKeepClear(engine, toScreen) {
  const rectOf = (b) => {
    if (!b || ![b.x, b.y, b.w, b.h].every(Number.isFinite)) return null;
    const a = toScreen(b.x, b.y);
    const z = toScreen(b.x + b.w, b.y + b.h);
    return a && z ? { left: Math.min(a.x, z.x), top: Math.min(a.y, z.y), right: Math.max(a.x, z.x), bottom: Math.max(a.y, z.y) } : null;
  };
  const t = hallArrange?.target;
  const fx = t != null ? fixtureOfTarget(t) : '';
  let piece = null;
  if (fx && room && !room.lib) piece = rectOf(hallFixtureBounds(fx, hallFixtureSpots(room.decor, room.width)[fx], room.groundY, room.decor));
  else if (t != null) {
    const row = placedItem(hallRoomNorm(), Number(t));
    piece = row ? rectOf(hallPieceBounds(row)) : null;
  }
  const pieces = (hallRoomNorm()?.placed || []).filter((r) => r.slot !== 'ceiling' && r.slot !== 'rug').map((r) => rectOf(hallPieceBounds(r))).filter(Boolean);
  const p = engine?.player;
  const px = Number(p?.x);
  const py = Number(p?.y);
  // The avatar stands on (x, y), about 60 px wide and its own height tall (as meditation-feature.js avatarHeight).
  const ph = Number(p?.height) > 40 ? Math.min(150, Number(p.height)) : 96;
  const pw = Number(p?.width) > 10 ? Math.min(120, Number(p.width)) : 60;
  const avatar = Number.isFinite(px) && Number.isFinite(py) ? rectOf({ x: px - pw / 2, y: py - ph, w: pw, h: ph }) : null;
  return { piece, pieces, avatar };
}

function cssInset(name) {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return 0;
  return Math.max(0, parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0);
}

/** #1559: the Decorate window's stylesheet max-height (px), read while no fit shortens it. */
let decorFullMax = 0;

function placeDecorWin(engine) {
  if (!decorWin || hallDrag) return;
  const canvas = hallCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  const focus = decorFocus(engine);
  const at = engine?.entityLayer?.toGlobal && engine.PIXI?.Point && Number.isFinite(focus.x) ? engine.entityLayer.toGlobal(new engine.PIXI.Point(focus.x, Number(focus.y) || 0)) : null;
  if (!rect?.width || !at) return;
  const k = rect.width / (engine.camera?.w || 960);
  // What the player sees of the game: the canvas less the Social drawer either side.
  const rectRight = (Number(rect.left) || 0) + rect.width;
  const viewW = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : rectRight;
  const lo = Math.max(Number(rect.left) || 0, cssInset('--inset-l'));
  const hi = Math.min(rectRight, viewW - cssInset('--inset-r'));
  const span = Math.max(1, hi - lo);
  // A little give around the middle, so a piece standing there does not swing it from side to side.
  const sx = (Number(rect.left) || 0) + at.x * k - lo;
  const pref = (decorWin.dataset.side === 'right' ? sx < span * 0.6 : sx < span * 0.4) ? 'right' : 'left';
  const w = decorWin.offsetWidth || 360;
  const rightX = Math.max(12, Math.round(hi - w - 16));
  const leftX = lo > (Number(rect.left) || 0) + 1 ? Math.round(lo + 16) : null;
  // #1559: and off the player's avatar (the pieces kept in sight first): the other side, or shortened above their head.
  let side = pref;
  let maxH = '';
  const box = decorWin.getBoundingClientRect?.();
  if (Number.isFinite(Number(box?.top)) && Number(box?.height) > 0) {
    const top = Number(box.top);
    // Its height as the stylesheet lets it be (not as a past fit shortened it): the content, up to the CSS cap.
    if (!decorWin.style.maxHeight) decorFullMax = (typeof getComputedStyle === 'function' && parseFloat(getComputedStyle(decorWin).maxHeight)) || Number(box.height);
    const h = decorWin.style.maxHeight ? Math.min(Number(decorWin.scrollHeight) || Number(box.height), decorFullMax || Infinity) : Number(box.height);
    const toScreen = (x, y) => {
      const g = engine.entityLayer.toGlobal(new engine.PIXI.Point(x, y));
      return g && Number.isFinite(g.x) && Number.isFinite(g.y) ? { x: (Number(rect.left) || 0) + g.x * k, y: (Number(rect.top) || 0) + g.y * k } : null;
    };
    const lx = leftX ?? 16; // the stylesheet's left: max(var(--sp-4), the safe area)
    const wins = { left: { left: lx, top, right: lx + w, bottom: top + h }, right: { left: rightX, top, right: rightX + w, bottom: top + h } };
    const keep = decorKeepClear(engine, toScreen);
    side = decorWinSide(pref, wins, keep);
    const fit = decorWinFit(wins[side], keep.avatar);
    if (fit != null) maxH = `${fit}px`;
  }
  const right = side === 'right';
  const left = right ? `${rightX}px` : leftX != null ? `${leftX}px` : '';
  if (decorWin.style.maxHeight !== maxH) decorWin.style.maxHeight = maxH;
  if (decorWin.dataset.side === side && decorWin.style.left === left) return;
  decorWin.dataset.side = side;
  decorWin.style.left = left;
}

function renderDecorate(engine) {
  if (!decorWin || !room) return;
  const nodes = [el('h2', {}, HALL_TEXT.decorateTitle), el('p', { class: 'hall-hint' }, HALL_TEXT.decorateDragHint)];
  // Lane hallfixtures: the Hall Room's vault and cabinet move too (the Library's reading room has neither).
  if (!room.lib) {
    nodes.push(el('p', { class: 'hall-hint', 'data-hall-fixtures-hint': '' }, HALL_TEXT.decorateFixturesHint(Boolean(hallFixtureView(engine, 'vault')), Boolean(hallFixtureView(engine, 'guestbook')), Boolean(hallFixtureView(engine, 'radio')))));
    if (room.decorate) {
      nodes.push(button(HALL_TEXT.cabinetStyleVerb, { 'data-hall-cabinet-style': '' }, () => openHallCabinetStyle(engine)));
      if (hallFixtureView(engine, 'vault')) {
        nodes.push(button(HALL_TEXT.vaultStyleVerb, { 'data-hall-vault-style': '' }, () => engine.query?.('openHallVaultStyle', engine)));
      }
    }
  }
  const x = el('button', { type: 'button', class: 'hall-x', 'aria-label': 'Close' }, '×');
  x.addEventListener('click', () => closeDecorate(engine));
  nodes.push(x);
  // Lane nudgery2: undo, redo and the nudge line.
  nodes.push(arrangeRow(engine));
  // Nudgery III: a Steward who may not decorate moves and flips what is here, and nothing else.
  const only = !room.decorate;
  if (only) {
    nodes[0].textContent = HALL_TEXT.arrangeTitle;
    nodes.splice(2, 0, el('p', { class: 'hall-hint', 'data-hall-arrange-only': '' }, HALL_TEXT.arrangeOnlyHint));
    decorWin.setAttribute('aria-label', HALL_TEXT.arrangeTitle);
  }
  // Furniture in your pack: placed where you stand.
  if (!only) nodes.push(el('h3', {}, HALL_TEXT.decoratePack));
  const pack = only ? [] : packFurniture(engine);
  if (only) {
    // (a Steward places nothing)
  } else if (!pack.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateNone));
  else {
    const ul = el('ul');
    for (const { cls, n } of pack) {
      const li = el('li', { 'data-hall-pack': cls });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(cls) }));
      if (confirming === cls) {
        // Austin 2026-12-07: what is placed in the hall belongs to the hall, so placing asks first.
        li.classList.add('hall-stays');
        li.append(el('span', {}, ''));
        li.lastChild.append(el('b', { 'data-hall-stays': cls }, HALL_TEXT.staysTitle), el('br'), el('small', {}, HALL_TEXT.staysBody(labelOf(cls))));
        li.append(button(HALL_TEXT.staysNo, { 'data-hall-stays-no': cls }, () => { confirming = ''; renderDecorate(engine); }),
          button(HALL_TEXT.staysOk, { 'data-hall-stays-ok': cls }, () => { confirming = ''; decorPlace(engine, cls); }, { primary: true }));
      } else {
        li.append(el('span', {}, `${labelOf(cls)} × ${n}`), button(HALL_TEXT.decoratePlace, { 'data-hall-place': cls }, () => { confirming = cls; renderDecorate(engine); }, { primary: true }));
      }
      ul.append(li);
    }
    nodes.push(ul);
  }
  // The hall's own pieces, put away (its store): placed again where you stand, nothing leaves a pack.
  if (!only) nodes.push(el('h3', {}, HALL_TEXT.decorateStore));
  const store = only ? [] : hallStore(room.decor);
  // I948: the Hall Radio while it is put away. It is no piece of furniture: only ever this one, for this room.
  const radioAway = !only && !room.lib && hallRadioAway(room.decor) && answers.get(Number(room.group))?.radio === true;
  if (radioAway) {
    const ul = el('ul');
    const li = el('li', { 'data-hall-radio-away': '' });
    const name = el('span', {}, HALL_TEXT.fixtureRadio);
    name.append(el('br'), el('small', {}, HALL_TEXT.radioAway));
    li.append(Object.assign(el('img', { alt: '' }), { src: HOUSE_RADIO_ICON }), name,
      button(HALL_TEXT.decoratePlace, { 'data-hall-radio-out': '' }, () => decorEdit(engine, (s) => setHallRadioAway(s, false, Number(engine.player?.x))), { primary: true }));
    ul.append(li);
    nodes.push(ul);
  }
  if (only) {
    // (nor puts back what is put away)
  } else if (!store.length && radioAway) {
    // (the radio is what is put away)
  } else if (!store.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateStoreNone));
  else {
    const ul = el('ul');
    for (const { cls, n } of store) {
      const li = el('li', { 'data-hall-store': cls });
      const name = el('span', {}, `${labelOf(cls)} × ${n}`);
      if (cls === HALL_LAMP && !room.lib) name.append(el('br'), el('small', { 'data-hall-lamp-comes': '' }, HALL_TEXT.lampComes));
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(cls) }), name, button(HALL_TEXT.decoratePlace, { 'data-hall-place-store': cls }, () => decorPlaceStored(engine, cls), { primary: true }));
      ul.append(li);
    }
    nodes.push(ul);
  }
  // I660: what is put away in the hall's other room stands here with the same press.
  const elsewhere = only ? [] : hallOtherStore(room.other);
  if (elsewhere.length) {
    const ul = el('ul');
    for (const { cls, n } of elsewhere) {
      const li = el('li', { 'data-hall-other': cls });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(cls) }), el('span', {}, `${labelOf(cls)} × ${n}`), button(HALL_TEXT.decoratePlace, { 'data-hall-place-other': cls }, () => decorPlaceOther(engine, cls), { primary: true }));
      ul.append(li);
    }
    nodes.push(el('h3', { 'data-hall-other-store': room.other.room }, HALL_TEXT.decorateStoreOther(room.other.room)), ul);
  }
  // In the room: nearest first. #1595: the hall's own fixtures among them (Move here and their depths).
  nodes.push(el('h3', {}, HALL_TEXT.decorateRoom));
  const px = Number(engine.player?.x) || 0;
  const fixtures = room.lib ? [] : HALL_FIXTURE_IDS.filter((fx) => hallFixtureView(engine, fx));
  const spots = fixtures.length ? hallFixtureSpots(room.decor, room.width) : {};
  const placed = [...(hallRoomNorm()?.placed || []).map((row) => ({ row, x: row.x })), ...fixtures.map((fx) => ({ fx, x: spots[fx] }))]
    .sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
  if (!placed.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateEmpty));
  else {
    const ul = el('ul');
    for (const { row, fx } of placed.slice(0, 40)) {
      if (fx) {
        ul.append(fixtureRow(engine, fx));
        continue;
      }
      const li = el('li', { 'data-hall-piece': String(row.id) });
      const styleVerb = !only ? upgradeVerb(row) : null;
      const strungLock = row.classTsid === 'glitchmas_tree' && row.strung === true;
      const pickBtn = only ? null : button(HALL_TEXT.pickUp, { 'data-hall-pickup': String(row.id) }, () => decorEdit(engine, (s) => hallPickUpFurniture(s, row.id), { lifted: row.classTsid }));
      if (pickBtn && strungLock) markOff(pickBtn, HALL_STRUNG_PICKUP_MSG);
      li.append(Object.assign(el('img', { alt: '' }), { src: pieceArt(row.classTsid, row.upgradeId)?.path || iconOf(row.classTsid) }), el('span', {}, pieceLabel(row, labelOf(row.classTsid))),
        button(HALL_TEXT.moveHere, { 'data-hall-move': String(row.id) }, () => arrangeFor(engine).tracked((s) => hallMoveFurniture(s, row.id, { x: Number(engine.player?.x) || row.x, y: row.y, plat: row.plat }), [row.id])),
        button(HALL_TEXT.flip, { 'data-hall-flip': String(row.id) }, () => arrangeFor(engine).tracked((s) => flipFurniture(s, row.id), [row.id])),
        // #1564: the depths a drag reaches (back, middle, front), as buttons; In front / Behind only change the drawing order.
        ...depthButtons(engine, row),
        button(HALL_TEXT.bringForward, { 'data-hall-forward': String(row.id), title: HALL_TEXT.bringForwardTip }, () => arrangeFor(engine).tracked((s) => restackFurniture(s, row.id, false), [row.id])),
        button(HALL_TEXT.sendBack, { 'data-hall-back': String(row.id), title: HALL_TEXT.sendBackTip }, () => arrangeFor(engine).tracked((s) => restackFurniture(s, row.id, true), [row.id])),
        ...(styleVerb ? [button(UPGRADE_TEXT.verbChange, { 'data-hall-style': String(row.id), title: styleVerb.tooltip }, () => openHallPieceStyle(engine, row.id))] : []),
        ...(pickBtn ? [pickBtn] : []));
      ul.append(li);
    }
    nodes.push(ul);
  }
  if (only) {
    decorWin.replaceChildren(...nodes);
    return;
  }
  // Walls, floor and ceiling: the homes' swatches.
  nodes.push(el('h3', {}, HALL_TEXT.decorateWalls));
  const ul = el('ul');
  // Lane library408: the Library's walls and ceiling are its own (its bookcases are its back wall); its floor
  // takes the homes' swatches.
  for (const kind of room.lib ? ['floor'] : ['wall', 'floor', 'ceiling']) {
    const li = el('li', { 'data-hall-kind': kind });
    const sel = el('select', { 'aria-label': kind, 'data-hall-swatch': kind });
    for (const t of listTextures(kind, room.lib ? { place: 'library' } : {})) {
      const o = el('option', { value: t.key || t.id || t.name }, t.name);
      if ((t.key || t.id) === room.decor[kind]) o.selected = true;
      sel.append(o);
    }
    li.append(el('span', {}, kind === 'wall' ? 'Wallpaper' : kind === 'floor' ? 'Floor' : 'Ceiling'), sel, button(HALL_TEXT.apply, { 'data-hall-apply': kind }, () => decorEdit(engine, (s) => setHomeTexture(s, kind, sel.value))));
    ul.append(li);
  }
  nodes.push(ul);
  decorWin.replaceChildren(...nodes);
}

/**
 * #1595: the vault's, the cabinet's or (#1989) the guestbook's row in the room's list: Move here (where you stand, the nearest legal spot on
 * the back wall's span, moveHallFixture) and Toward the wall / Toward you (stepHallFixture), each off at the last
 * depth that way. They stay the hall's: no Put away, but for the Hall Radio (I948). Only the guestbook has Flip (the others' art faces the room).
 */
function fixtureRow(engine, fx) {
  const id = `${FIXTURE_PREFIX}${fx}`;
  const li = el('li', { 'data-hall-fixture': fx });
  const style = fx === 'cabinet' ? hallCabinetStyle(room.decor) : '';
  const icon = fx === 'radio' ? HOUSE_RADIO_ICON : fx === 'guestbook' ? GUEST_STAND.art : fx === 'cabinet' ? iconOf(CABINET_CLASS) : hallVaultArt(hallVaultStyle(room.decor)).art;
  const name = fx === 'radio' ? HALL_TEXT.fixtureRadio : fx === 'guestbook' ? HALL_TEXT.fixtureGuestbook : fx === 'vault' ? HALL_TEXT.fixtureVault : style ? pieceLabel({ classTsid: CABINET_CLASS, upgradeId: style }, HALL_TEXT.cabinet) : HALL_TEXT.cabinet;
  const step = (dir) => () => arrangeFor(engine).tracked((s) => stepHallFixture(s, fx, dir), [id]);
  const wall = button(HALL_TEXT.towardWall, { 'data-hall-depth': `wall:${id}`, title: HALL_TEXT.towardWallTip }, step(-1));
  const near = button(HALL_TEXT.towardYou, { 'data-hall-depth': `near:${id}`, title: HALL_TEXT.towardYouTip }, step(1));
  if (!hallFixtureDepthTarget(room.decor, fx, -1)) wall.disabled = true;
  if (!hallFixtureDepthTarget(room.decor, fx, 1)) near.disabled = true;
  li.append(Object.assign(el('img', { alt: '' }), { src: icon }), el('span', {}, name),
    button(HALL_TEXT.moveHere, { 'data-hall-move': id }, () => arrangeFor(engine).tracked((s) => moveHallFixture(s, fx, Number(engine.player?.x) || hallFixtureSpots(s)[fx]), [id])),
    ...(HALL_FIXTURE_FLIPS.includes(fx) ? [button(HALL_TEXT.flip, { 'data-hall-flip': id }, () => arrangeFor(engine).tracked((s) => flipHallFixture(s, fx), [id]))] : []),
    wall, near,
    ...(fx === 'radio' && room.decorate ? [button(HALL_TEXT.pickUp, { 'data-hall-radio-away': '' }, () => decorEdit(engine, (s) => setHallRadioAway(s, true)))] : []));
  return li;
}

/** #1564: a piece's Toward the wall / Toward you, each off at the last depth that way (none for a piece with one depth). */
function depthButtons(engine, row) {
  const back = furnitureDepthTarget(row, -1);
  const front = furnitureDepthTarget(row, 1);
  if (!back && !front) return [];
  const step = (dir) => () => hallDepthStep(engine, row.id, dir);
  const wall = button(HALL_TEXT.towardWall, { 'data-hall-depth': `wall:${row.id}`, title: HALL_TEXT.towardWallTip }, step(-1));
  const near = button(HALL_TEXT.towardYou, { 'data-hall-depth': `near:${row.id}`, title: HALL_TEXT.towardYouTip }, step(1));
  if (!back) wall.disabled = true;
  if (!front) near.disabled = true;
  return [wall, near];
}

/** #1564: step piece `id` a depth toward the wall (-1) or toward you (1): a drag's move (undo, the doors, the site's save). */
function hallDepthStep(engine, id, dir) {
  return arrangeFor(engine).tracked((s) => {
    const res = furnitureDepthStep(s, id, dir);
    if (res.ok) hallClearPiece(s, id);
    return res;
  }, [id]);
}

/** Place furniture `cls` from your pack where you stand (or at `at`, with optional y/plat; it is the hall's from then on). */
function decorPlace(engine, cls, at = null) {
  if (!countItem(engine.inv, cls)) return false;
  const kept = keptWhy(cls);
  if (kept) {
    engine.toast?.(kept);
    return false;
  }
  return decorEdit(engine, (s) => placeFurniture(s, { [cls]: 1 }, cls, hallPlaceAt(engine.player?.x, at), { from: 'pack' }), { placed: cls });
}

/** Place one of the hall's own put-away `cls` where you stand (or at `at`, with optional y/plat). */
function decorPlaceStored(engine, cls, at = null) {
  return decorEdit(engine, (s) => placeFurniture(s, {}, cls, hallPlaceAt(engine.player?.x, at)), { placed: cls });
}

/** I660: place one `cls` put away in the hall's other room here, where you stand (or at `at`): the site moves it in one step. */
function decorPlaceOther(engine, cls, at = null) {
  return decorEdit(engine, (s) => placeFromOther(s, room.other, cls, hallPlaceAt(engine.player?.x, at)), { placed: cls, take: cls });
}

/**
 * One change to the room: made on a copy by the homes' own rule (`fn` answers { ok, msg }), then the
 * site settles it: furniture placed from your pack leaves it once (ledgerReceipt); put away, it goes
 * into the hall's store (the decor's storage), never back to a pack.
 */
/** The room's decor as the site sent it (a Steward's arranging is sent onto it: home-steward.js arrangeOnto). */
function rawDecor(d) {
  return d && typeof d === 'object' && !Array.isArray(d) ? JSON.parse(JSON.stringify(d)) : null;
}

/** A room's fixtures less the Hall Radio's. */
const withoutRadio = (fixtures) => Object.fromEntries(Object.entries(fixtures).filter(([k]) => !k.startsWith('radio')));

async function decorEdit(engine, fn, { placed = '', lifted = '', lightOnly = false, take = '' } = {}) {
  if (!room?.decorate && !room?.arrange && !(lightOnly && room?.member)) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  if (decorBusy) {
    say(engine, HALL_TEXT.busy, 2400);
    return false;
  }
  const copy = normalizeHomeDecorState(JSON.parse(JSON.stringify(room.decor)));
  // Lane hallfixtures & #1335: the vault's and cabinet's spots, cabinet style, and vault style go with every change.
  if (!room.lib && room.decor?.fixtures) copy.fixtures = { ...room.decor.fixtures };
  if (!room.lib && room.decor?.cabinetStyle) copy.cabinetStyle = room.decor.cabinetStyle;
  if (!room.lib && room.decor?.cabinetHistory?.length) copy.cabinetHistory = JSON.parse(JSON.stringify(room.decor.cabinetHistory));
  if (!room.lib && room.decor?.vaultStyle) copy.vaultStyle = room.decor.vaultStyle;
  const res = fn(copy);
  if (!res?.ok) {
    if (res?.msg) say(engine, res.msg);
    return false;
  }
  // I948: a site from before the Hall Radio refuses a room that says where it stands.
  if (copy.fixtures && answers.get(Number(room.group))?.radio !== true) copy.fixtures = withoutRadio(copy.fixtures);
  // Lane hallobby: a piece set down on one of the room's three doors stands beside it instead (the
  // Library's one door, lane library408).
  const lib = room.lib === true;
  if (lib) libraryClearOfDoor(copy);
  else hallClearOfDoors(copy);
  // Nudgery III: a Steward who may not decorate only arranges (the site checks the same and decides),
  // and sends the room as the site last had it with only where each piece stands changed.
  let send = decorForSite(copy);
  if (!room.decorate) {
    const was = normalizeHomeDecorState(JSON.parse(JSON.stringify(room.decor)));
    if (!room.lib && room.decor?.fixtures) was.fixtures = { ...room.decor.fixtures };
    if (!room.lib && room.decor?.cabinetStyle) was.cabinetStyle = room.decor.cabinetStyle;
    if (!room.lib && room.decor?.cabinetHistory?.length) was.cabinetHistory = JSON.parse(JSON.stringify(room.decor.cabinetHistory));
    if (!room.lib && room.decor?.vaultStyle) was.vaultStyle = room.decor.vaultStyle;
    const onto = arrangeOnlyChange(decorForSite(was), send) ? arrangeOnto(room.raw, send) : { ok: false };
    if (!onto.ok) {
      say(engine, room.raw?.placed && !room.raw?.fresh ? HALL_TEXT.arrangeOnly : HALL_TEXT.arrangeUnset);
      return false;
    }
    send = onto.decor;
  }
  const roomDecor = lib ? libraryRoomDecor : hallRoomDecor;
  const op = newOpId('hd');
  decorBusy = true;
  const job = room.job;
  let saved = false;
  try {
    const { group } = room;
    const body = { op, rev: room.rev, decor: send, ...(lib ? { room: 'library' } : {}), ...(take ? { take, otherRev: room.other?.rev || 0 } : {}) };
    // The site looks for the piece in the stored save: one you just got may not be in it yet, so save and ask once more.
    const a = await siteApi().decor(group, body).catch(async (err) => {
      if (err?.data?.why !== 'short') throw err;
      engine.save?.();
      if (!(await savedThrough(saveStore))) throw err;
      return siteApi().decor(group, body);
    });
    applyReceipt(engine, op, a?.gave, a?.got);
    saved = true;
    if (!room || room.job !== job || Boolean(room.lib) !== lib) return true;
    room.decor = roomDecor(a?.decor || send);
    room.raw = rawDecor(a?.decor || send);
    room.rev = Number(a?.rev) || room.rev + 1;
    takeOther(a);
    last = `decor:${room.rev}`;
    if (placed) say(engine, HALL_TEXT.placed(labelOf(placed)), 2400);
    if (lifted) say(engine, HALL_TEXT.pickedUp(labelOf(lifted)), 2400);
    showRoom(engine, { x: Number(engine.player?.x), quiet: true });
  } catch (err) {
    last = `decor:refused:${err?.code || err?.status || ''}`;
    if (err?.status === 409 && err?.data?.decor && room?.job === job && Boolean(room.lib) === lib) {
      room.decor = roomDecor(err.data.decor);
      room.raw = rawDecor(err.data.decor);
      room.rev = Number(err.data.rev) || room.rev;
      takeOther(err.data);
      showRoom(engine, { x: Number(engine.player?.x), quiet: true });
      say(engine, HALL_TEXT.stale);
    } else say(engine, err?.message || HALL_TEXT.offline);
  } finally {
    decorBusy = false;
    renderDecorate(engine);
    publish(engine);
  }
  return saved;
}

/** Someone changed the room (the server's hall_decor): read it again and redraw it, if newer. */
async function decorChanged(engine, msg) {
  if (!room || String(msg?.job) !== room.job || Number(msg?.rev) <= room.rev) return;
  // Lane library408: the Library's decor is its own (its own rev), told with room 'library'.
  if ((msg?.room === 'library') !== Boolean(room.lib)) return;
  try {
    const a = await loadHall(room.group);
    if (!room) return;
    room.other = hallOtherRoom(a, Boolean(room.lib)) || room.other;
    if (room.lib) {
      if (!a?.library) return;
      room.decor = libraryRoomDecor(a.library.decor);
      room.raw = rawDecor(a.library.decor);
      room.rev = Number(a.library.rev) || room.rev;
      showRoom(engine, { x: Number(engine.player?.x), quiet: true });
      renderDecorate(engine);
      publish(engine);
      return;
    }
    room.decor = hallRoomDecor(a?.decor);
    room.raw = rawDecor(a?.decor);
    room.rev = Number(a?.rev) || room.rev;
    room.cabinet = Array.isArray(a?.cabinet) ? a.cabinet : room.cabinet;
    showRoom(engine, { x: Number(engine.player?.x), quiet: true });
    renderDecorate(engine);
    publish(engine);
  } catch { /* the next change reads it again */ }
}

/* ------------------------------------------------------------------ */
/* The group cabinet                                                   */
/* ------------------------------------------------------------------ */

let cabWin = null;
/** #1335 (I491): live preview upgradeId while the Group Hall Cabinet style picker is open (null when idle). */
let cabinetStylePreview = null;
let cabinetPickerOpen = false;

function closeCabinetStylePicker() {
  if (!cabinetPickerOpen) return;
  cabinetPickerOpen = false;
  cabinetStylePreview = null;
  closeUpgradePicker(true);
}

/**
 * #1668 (The Catface): a hall piece's box on screen (client px), from what is drawn, so the style picker can
 * stand beside it as it does at home (ticket 52, FurnUpgradeDialog.as 421-427) instead of over it.
 */
function hallObjectClientRect(engine, obj) {
  const canvas = hallCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  if (!obj || obj.destroyed || !rect?.width || typeof obj.getBounds !== 'function') return null;
  const b = obj.getBounds();
  const w = Number(b?.width) || 0;
  const h = Number(b?.height) || 0;
  if (!(w > 0 && h > 0)) return null;
  const k = rect.width / (engine.camera?.w || 960);
  return { left: rect.left + b.x * k, top: rect.top + b.y * k, right: rect.left + (b.x + w) * k, bottom: rect.top + (b.y + h) * k };
}

/** #1668: the room's free client rect for the docked picker: the game, less a left sheet and the Social drawer. */
function hallPickerArea() {
  const root = typeof document !== 'undefined' ? document.getElementById('game-root') : null;
  const r = root?.getBoundingClientRect?.();
  if (!r) return null;
  const cs = globalThis.getComputedStyle ? globalThis.getComputedStyle(root) : null;
  const inset = (name) => parseFloat(cs?.getPropertyValue?.(name)) || 0;
  return { left: r.left + inset('--inset-l'), right: r.right - inset('--inset-r'), top: r.top + 56, bottom: r.bottom - 96 };
}

/** #1668: the placed piece's drawn box in the room (room.pieces from the scene's populate), or null. */
function hallPieceEntry(id) {
  return (room?.pieces || []).find((e) => Number(e?.item?.id) === Number(id)) || null;
}

/**
 * #1668: the style the picker has chosen, drawn on the piece in the room before it is bought
 * (FurnUpgradeController.setChosenUpgrade, as at home); null puts the piece's own style back.
 */
function previewHallPieceStyle(id, upgradeId) {
  const entry = hallPieceEntry(id);
  const spr = entry?.box?.art;
  if (!spr || spr.destroyed || typeof spr.scale?.set !== 'function' || !('texture' in spr)) return false;
  const up = upgradeId == null ? (entry.item.upgradeId || '') : upgradeId === '0' ? '' : upgradeId;
  const art = pieceArt(entry.item.classTsid, up);
  if (!art?.path) return false;
  const s = pieceScale(entry.item.classTsid, up);
  spr.texture = textureFromUrl(art.path);
  spr.scale.set((Math.sign(spr.scale.x) || 1) * s, s);
  return true;
}

/** #1357: Change Style on any placed upgradeable piece (such as placed cabinets, tables, chairs) inside the Hall or Library. */
function openHallPieceStyle(engine, id) {
  if (!room || !room.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  const row = placedItem(hallRoomNorm(), Number(id));
  const def = row ? furnitureDef(row.classTsid) : null;
  if (!row || !def) return false;
  closeStorageWindow();
  const ok = openUpgradePicker({
    piece: row,
    baseLabel: def.label,
    baseArt: def.art?.path || '',
    currants: () => Number(engine.pc?.currants) || 0,
    // #1668: the chosen style shows on the piece in the room before it is paid for, and the picker
    // stands beside the piece rather than over it and the player.
    onPreview: (upgradeId) => previewHallPieceStyle(row.id, upgradeId),
    onClose: () => previewHallPieceStyle(row.id, null),
    anchor: () => hallObjectClientRect(engine, hallPieceEntry(row.id)?.box),
    area: () => hallPickerArea(),
    onSave: async (upgradeId) => {
      const purse = Number(engine.pc?.currants) || 0;
      let result = null;
      const saved = await decorEdit(engine, (s) => {
        const target = placedItem(s, row.id);
        if (!target) return { ok: false, msg: ARRANGE_TEXT.gone };
        result = applyUpgrade(target, upgradeId, { baseLabel: def.label, currants: purse });
        return result;
      });
      if (!saved || !result?.ok) return false;
      if (result.cost > 0 && engine.pc) {
        engine.pc.currants = Math.max(0, purse - result.cost);
        noteCurrants(engine.pc, -result.cost, 'home', { l: 'New furniture looks' });
        engine.playSound?.('PURCHASE_ITEM', { volume: 0.55 });
        say(engine, `You paid ${currantsText(result.cost)} for the ${result.name}.`, 3600);
        engine.updateHud?.();
        engine.save?.();
      } else {
        engine.playSound?.('ITEM_DROP', { volume: 0.4 });
        say(engine, `Changed style to ${result.name}.`, 3000);
      }
      last = `piece-style:${row.id}:${upgradeId || '0'}`;
      publish(engine);
      return true;
    },
  });
  return Boolean(ok);
}

/** #1335 (I491): open the standard furniture style picker for the Group Hall Cabinet (decorators only). */
function openHallCabinetStyle(engine) {
  if (!room || room.lib) return false;
  if (!room.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  closeStorageWindow();
  const def = furnitureDef(CABINET_CLASS);
  const piece = hallCabinetPiece(room.decor);
  const ok = openUpgradePicker({
    piece,
    baseLabel: def.label,
    baseArt: def.art.path,
    currants: () => Number(engine.pc?.currants) || 0,
    onPreview: (upgradeId) => {
      cabinetStylePreview = upgradeId == null ? null : (upgradeId === '0' ? '' : upgradeId);
      const spr = room?.targets?.cabinet?.sprite;
      if (spr && Number.isFinite(room?.groundY)) {
        applyCabinetSpriteLook(spr, room.groundY, cabinetStylePreview != null ? cabinetStylePreview : hallCabinetStyle(room.decor));
      }
    },
    onSave: (upgradeId) => saveHallCabinetStyle(engine, upgradeId),
    // #1668: beside the cabinet, not over it.
    anchor: () => hallObjectClientRect(engine, room?.targets?.cabinet?.sprite),
    area: () => hallPickerArea(),
    onClose: () => {
      cabinetPickerOpen = false;
      cabinetStylePreview = null;
      const spr = room?.targets?.cabinet?.sprite;
      if (spr && Number.isFinite(room?.groundY)) {
        applyCabinetSpriteLook(spr, room.groundY, hallCabinetStyle(room.decor));
      }
    },
  });
  cabinetPickerOpen = Boolean(ok);
  return ok;
}

/** #1335 (I491): save the chosen Group Hall Cabinet style through the hall's decor route. */
async function saveHallCabinetStyle(engine, upgradeId) {
  if (!room || room.lib || !room.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  const purse = Number(engine.pc?.currants) || 0;
  let result = null;
  const ok = await decorEdit(engine, (s) => {
    result = setHallCabinetStyle(s, upgradeId, { currants: purse });
    return result;
  });
  cabinetStylePreview = null;
  if (!ok || !result?.ok) return false;
  if (result.cost > 0 && engine.pc) {
    engine.pc.currants = Math.max(0, purse - result.cost);
    noteCurrants(engine.pc, -result.cost, 'home', { l: 'New furniture looks' });
    engine.playSound?.('PURCHASE_ITEM', { volume: 0.55 });
    say(engine, HALL_TEXT.cabinetStyledPaid(currantsText(result.cost), result.name), 3600);
    engine.updateHud?.();
    engine.save?.();
  } else {
    engine.playSound?.('ITEM_DROP', { volume: 0.4 });
    say(engine, HALL_TEXT.cabinetStyled(result.name), 3000);
  }
  last = `cabinet-style:${result.upgradeId || '0'}`;
  publish(engine);
  return true;
}

/** #1333 / #1335 (Job 33): save the chosen Group Hall Vault style through the hall's decor route. */
async function saveHallVaultStyle(engine, styleId) {
  if (!room || room.lib || !room.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  let result = null;
  const ok = await decorEdit(engine, (s) => {
    result = setHallVaultStyle(s, styleId);
    return result;
  });
  if (!ok || !result?.ok) return false;
  engine.playSound?.('ITEM_DROP', { volume: 0.4 });
  say(engine, HALL_TEXT.vaultStyled(result.name), 3000);
  engine.query?.('hallVaultStyleChanged', result.styleId, engine);
  last = `vault-style:${result.styleId || 'default'}`;
  publish(engine);
  return true;
}

function openCabinet(engine) {
  if (!room) return false;
  if (!room.member) {
    say(engine, HALL_TEXT.cabinetVisitor);
    return false;
  }
  const d = cabinetDef(CABINET_CLASS);
  const slots = normalizeContents(CABINET_CLASS, room.cabinet || [], stackmax);
  // Players in the Hall Room 2026-12-09: the cabinet and Decorate stacked; one at a time (openDecorate closes this).
  closeDecorate();
  const handle = openCabinetWindow({
    title: HALL_TEXT.cabinet,
    // The same day: the window was 720-830 px with its 4 x 4 shelves on the left, its title on two lines, over the minimap.
    fitBody: true,
    clearOf: '#street-minimap',
    sub: `${HALL_TEXT.cabinetSub(room.name)}. ${HALL_TEXT.cabinetHow}`,
    art: pieceArt(CABINET_CLASS, hallCabinetStyle(room.decor))?.path || '',
    cols: d.cols,
    rowsDisplay: d.rowsDisplay,
    slots,
    item: (cls) => ({ label: labelOf(cls), plural: pluralOf(cls), icon: iconOf(cls), wear: null }),
    stackmax,
    accepts: (cls) => {
      if (keepsOnlyLook(cls)) return plainCopies(engine.toolState, cls) ? null : HALL_TEXT.lookStays;
      if (isTool(cls)) return 'Tools stay out of the group cabinet.';
      if (TOOL_CONDITION_CATALOG[cls]) return "Things with uses can't go in the group cabinet.";
      if (isFurniture(cls)) return STORAGE_TEXT.cantGoIn;
      const empty = engine.query?.('packSaleBags', cls, engine);
      if (empty != null && empty < 1) return 'Empty a bag before putting it in the group cabinet.';
      return null;
    },
    moveHere: STORAGE_TEXT.moveHere,
    put: ({ cls, count, slot }) => cabinetMove(engine, 'put', cls, count, slot),
    take: (slot, n) => {
      const s = cabWin?.slots?.[slot];
      return s ? cabinetMove(engine, 'take', s.classTsid, n, slot) : 0;
    },
    move: (from, to) => cabinetRearrange(engine, from, to),
    onClose: () => { cabWin = null; },
  });
  cabWin = { handle, slots };
  last = 'cabinet:open';
  publish(engine);
  // #1924 (R71): refresh the group cabinet from the site on open so outputs from the hopper or another member
  // appear right away even if a hall_cabinet push was missed while the window was closed.
  void cabinetChanged(engine, { group: room.group });
  return true;
}

function cabinetMove(engine, kind, cls, n, slot = null) {
  const c = clientOf(engine);
  if (!room || !c || c.state !== 'online') {
    cabWin?.handle?.note?.(HALL_TEXT.offline, true);
    return 0;
  }
  const count = Math.max(1, Math.floor(Number(n) || 0));
  if (kind === 'put') {
    if (countItem(engine.inv, cls) < count) return 0;
    const kept = keptWhy(cls, { n: count });
    if (kept) {
      cabWin?.handle?.note?.(kept, true);
      return 0;
    }
    if (keepsOnlyLook(cls) && plainCopies(engine.toolState, cls) < count) {
      cabWin?.handle?.note?.(HALL_TEXT.lookStays, true);
      return 0;
    }
    // R63/R76: group cabinets store { class, n } only (no bag contents), so line up empty bags
    // via packSaleBags and refuse putting filled bags in (matching mail and key-holder cabinets).
    const empty = engine.query?.('packSaleBags', cls, engine);
    if (empty != null && count > empty) {
      cabWin?.handle?.note?.('Empty a bag before putting it in the group cabinet.', true);
      return 0;
    }
  }
  const frame = { group: room.group, op: newOpId('hcab'), kind, class: cls, n: count, slot: Number.isInteger(slot) ? slot : null };
  c.send('hall_cabinet_move', frame);
  cabWin?.handle?.note?.('…');
  return count;
}

function cabinetRearrange(engine, from, to) {
  const c = clientOf(engine);
  if (!room || !c || c.state !== 'online') {
    cabWin?.handle?.note?.(HALL_TEXT.offline, true);
    return false;
  }
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from === to) return false;
  if (!cabWin?.slots?.[from]) return false;
  c.send('hall_cabinet_move', { group: room.group, op: newOpId('hcab'), kind: 'move', slot: from, to });
  cabWin?.handle?.note?.('…');
  return true;
}

function cabinetMoved(engine, msg) {
  if (msg?.status !== 'settled') {
    const text = String(msg?.text || HALL_TEXT.offline);
    if (cabWin) cabWin.handle?.note?.(text, true);
    else say(engine, text);
    last = `cabinet:refused:${msg?.why || ''}`;
    publish(engine);
    // #1924: re-sync when a move is refused due to stale slots (e.g. hopper filled a slot while open).
    if (room && (msg?.why === 'full' || msg?.why === 'gone' || msg?.why === 'slot')) {
      void cabinetChanged(engine, { group: room.group });
    }
    return;
  }
  const cls = String(msg.class || '');
  const n = Math.max(0, Math.floor(Number(msg.n) || 0));
  if (cls && n && (msg.kind === 'put' || msg.kind === 'take')) {
    applyReceipt(engine, msg.op, msg.kind === 'put' ? { [cls]: n } : {}, msg.kind === 'take' ? { [cls]: n } : {});
  }
  if (room && Array.isArray(msg.contents)) room.cabinet = msg.contents;
  if (cabWin && Array.isArray(msg.contents)) {
    cabWin.slots = normalizeContents(CABINET_CLASS, msg.contents, stackmax);
    cabWin.handle?.update?.(cabWin.slots, '');
  }
  last = `cabinet:${msg.kind}:${cls}:${n}`;
  // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
  if (cls && n) engine.query?.('hallTourDid', 'cabinet', { group: room?.group }, engine);
  publish(engine);
}

/** Someone else moved things in the cabinet (the server's hall_cabinet; with no contents, read it again). */
async function cabinetChanged(engine, msg) {
  if (!room || Number(msg?.group) !== room.group) return;
  let contents = Array.isArray(msg.contents) ? msg.contents : null;
  if (!contents) {
    try {
      contents = (await loadHall(room.group))?.cabinet;
    } catch { /* the next move reads it again */ }
  }
  if (!room || !Array.isArray(contents)) return;
  room.cabinet = contents;
  if (cabWin) {
    cabWin.slots = normalizeContents(CABINET_CLASS, contents, stackmax);
    cabWin.handle?.update?.(cabWin.slots, '');
  }
}

/* ------------------------------------------------------------------ */
/* The members' shop, in front of the hall's lot                       */
/* ------------------------------------------------------------------ */

async function loadShop(engine, job) {
  const owner = ownerOf(engine, job);
  if (!owner) return false;
  const spot = engine.query?.('groupHallLotSpot', job);
  if (!spot) return false;
  let a;
  try {
    a = await loadHall(owner.id);
  } catch {
    return false;
  }
  if (lotStreetJob(engine.streetTsid) !== job) return false;
  clearShop();
  const boxes = new Map();
  for (const raw of Array.isArray(a?.boxes) ? a.boxes : []) {
    const b = normalizeBox(raw);
    if (b.uid >= 1 && b.uid <= SHOP_BOXES) boxes.set(b.uid, b);
  }
  for (let uid = 1; uid <= SHOP_BOXES; uid++) if (!boxes.has(uid)) boxes.set(uid, normalizeBox({ uid }));
  shop = { job, group: owner.id, name: String(a?.group?.name || owner.name), decorate: a?.decorate === true && a?.member === true, member: a?.member === true, lead: a?.lead === true && a?.member === true, gives: Number(a?.gives) > 0, slips: Math.max(0, Math.floor(Number(a?.slips) || 0)), boxes, views: [], spot };
  drawShop(engine);
  last = `shop:${job}`;
  publish(engine);
  return true;
}

function clearShop() {
  for (const v of shop?.views || []) if (v.box && !v.box.destroyed) v.box.destroy({ children: true });
  if (shop?.sign && !shop.sign.destroyed) shop.sign.destroy();
  shop = null;
}

function drawShop(engine) {
  if (!shop || !engine.PIXI) return;
  for (const v of shop.views) if (v.box && !v.box.destroyed) v.box.destroy({ children: true });
  if (shop.sign && !shop.sign.destroyed) shop.sign.destroy();
  shop.views = [];
  shop.sign = null;
  // A finished hall's lot says where its boxes go (past its building, group-hall-lot.js lotShopXs).
  const xs = Array.isArray(shop.spot.boxes) && shop.spot.boxes.length === SHOP_BOXES ? shop.spot.boxes : shopBoxXs(shop.spot, shop.spot.side || 1);
  const art = pieceArt(SHOP_BOX_CLASS);
  for (let uid = 1; uid <= SHOP_BOXES; uid++) {
    const b = shop.boxes.get(uid);
    const x = xs[uid - 1];
    // A split lot's boxes stand on their own floor (group-hall-lot.js lotFit: boxY).
    const y = floorYAt(engine.platforms, x, Number.isFinite(shop.spot.boxY) ? shop.spot.boxY : shop.spot.y);
    const box = new engine.PIXI.Container();
    box.x = x;
    box.y = y;
    // Behind everyone on the street, as a house's furniture stands behind its visitors (item-bands.js background).
    box.zIndex = BAND_Z.background;
    box.label = `group-hall-shop-${uid}`;
    const spr = new engine.PIXI.Sprite(textureFromUrl(art.path));
    anchorBottomCentre(spr, 'deco');
    if (art.w) {
      spr.width = art.w;
      spr.height = art.h;
    } else spr.scale.set(0.5);
    box.addChild(spr);
    if (b.cls) {
      // Inside the glass, as a house's box shows what it holds (homes-feature SDB_ITEM_DY and SDB_BASE_FOOT, 34 px).
      const icon = new engine.PIXI.Sprite(textureFromUrl(iconOf(b.cls)));
      icon.anchor.set(0.5, 0.5);
      // #2345: fitted with its own shape kept, as the house's box fits it; one still loading is fitted when it arrives.
      const fit = () => {
        if (!icon.destroyed) icon.scale.set(displayIconScale(icon.texture.width, icon.texture.height));
      };
      if (isLoaded(icon.texture)) fit();
      else {
        icon.scale.set(0);
        onLoaded(icon.texture, fit);
      }
      icon.y = -38;
      icon.alpha = b.stock ? 1 : 0.4;
      box.addChild(icon);
    }
    // #1132: the box as drawn (its art), not a hand-set 60 x 80.
    box._worldHitW = art.w || 60;
    box._worldHitH = art.h || 80;
    engine.entityLayer.addChild(box);
    const whose = shopBoxLine(b);
    const taggedNames = b.cls && Array.isArray(b.tags) && b.tags.length
      ? [...new Set(b.tags.map((t) => copyNote(b.cls, null, t)).filter(Boolean))]
      : [];
    const itemTitle = taggedNames.length === 1 ? `${labelOf(b.cls)} (${taggedNames[0]})` : labelOf(b.cls);
    const subtitle = b.free ? `${itemTitle} · ${FREE_TEXT.line(b.free)}${whose ? ` · ${whose}` : ''}` : b.selling ? `${itemTitle} · ${HALL_TEXT.buyTip(b.price)}${whose ? ` · ${whose}` : ''}` : b.cls ? `${itemTitle} × ${b.stock}${whose ? ` · ${whose}` : ''}` : whose;
    // #1665 (The Catface): one heading, the shop's own name ("Zebra Club's shop", not "Hall Shop" over it), and
    // an empty box's card says who stocks the boxes (#1223's words, moved here off the sign over the row).
    const card = subtitle && b.cls ? subtitle : [HALL_TEXT.shopSignSub, subtitle].filter(Boolean).join(' · ');
    const target = engine.register?.({ classId: CLASS_BOX, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.shopSign(shop.name), subtitle: card, sprite: box, state: { uid, job: shop.job } });
    shop.views.push({ uid, box, target });
  }
  // hallux: the shop's sign over its row, so the row reads as the hall's shop from afar. #1223: over
  // the middle of the four boxes, wrapped inside the stretch the lot fit keeps clear (LOT_SHOP_SIGN),
  // and in front of the trees and animals (WORLD_LABEL_Z), which hid it while it hung on the first box.
  const signX = shopSignX(xs);
  // #1255: the shop's name floats over the box, a world label: left out of a Snap.
  // #1665 (The Catface): the shop's name alone; who stocks the boxes is on an empty box's card.
  const sign = makeWorldLabel(engine.PIXI, { text: HALL_TEXT.shopSign(shop.name), style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0xfff6e0, align: 'center', stroke: { color: 0x3a2410, width: 4 }, wordWrap: true, breakWords: true, wordWrapWidth: LOT_SHOP_SIGN.wrap, lineHeight: LOT_SHOP_SIGN.lineH } });
  anchorBottomCentre(sign, 'text');
  sign.x = signX;
  sign.y = Math.min(...shop.views.map((v) => v.box.y)) - LOT_SHOP_SIGN.lift;
  sign.zIndex = WORLD_LABEL_Z;
  sign.label = 'group-hall-shop-sign';
  engine.entityLayer.addChild(sign);
  shop.sign = sign;
}

function shopBox(uid) {
  return shop?.boxes.get(Number(uid)) || null;
}

function buyFrom(engine, uid) {
  const b = shopBox(uid);
  const c = clientOf(engine);
  if (!b?.selling || !c) return false;
  // hallux re-walk: the window keeps its "N for sale" with the box's stock after each buy (sdbBought).
  const win = { uid: b.uid, handle: null };
  storeWin = win;
  const copies = Array.isArray(b.tags) && b.tags.length
    ? b.tags.slice(0, b.stock).map((t) => copyNote(b.cls, null, t) || labelOf(b.cls))
    : null;
  win.handle = openStoreDialog({
    title: HALL_TEXT.shopSign(shop.name),
    item: { label: labelOf(b.cls), plural: pluralOf(b.cls), icon: iconOf(b.cls), cost: b.price, count: b.stock, ...(copies ? { copies } : {}), slip: engine.query?.('realtimeHidden', b.stocker?.id, engine) ? '' : b.slip || '' },
    have: () => countItem(engine.inv, b.cls),
    max: () => Math.max(0, Math.min(b.stock, Math.floor((Number(engine.pc?.currants) || 0) / Math.max(1, b.price)))),
    text: STORAGE_TEXT,
    onBuy: (n) => new Promise((resolve) => {
      const op = newOpId('hsdb');
      waiting.set(op, resolve);
      c.send('hall_sdb_buy', { group: shop.group, uid: b.uid, op, count: n, price: b.price });
      setTimeout(() => { if (waiting.has(op)) { waiting.delete(op); resolve(HALL_TEXT.offline); } }, 15000);
    }),
    // I845: your own box's slip is not yours to report.
    onReport: b.mine ? null : (slip) => {
      const gid = shop.group;
      const seller = b.stocker?.id || 0;
      reportBoxSlip(openReportView, { slip, send: (body) => siteApi().reportSlip(gid, b.uid, { ...body, seller }), toast: (text, ms) => say(engine, text, ms) });
    },
    onClose: () => { if (storeWin === win) storeWin = null; },
  });
  return true;
}

/** I447: take from a box that gives its things away: one at once, or how many when the day leaves you more. */
function takeFree(engine, uid) {
  const b = shopBox(uid);
  const c = clientOf(engine);
  const most = Math.min(b?.today || 0, b?.stock || 0);
  if (!b?.free || !c || most < 1) return false;
  const go = (n) => {
    const op = newOpId('hsdb');
    waiting.set(op, (text) => { if (text) say(engine, text); });
    c.send('hall_sdb_buy', { group: shop.group, uid: b.uid, op, count: n, price: 0, free: true });
    setTimeout(() => { if (waiting.has(op)) { waiting.delete(op); say(engine, HALL_TEXT.offline); } }, 15000);
  };
  if (most === 1) go(1);
  else openCountDialog({ title: `How many ${pluralOf(b.cls)}?`, icon: iconOf(b.cls), label: labelOf(b.cls), max: most, kind: 'storageRemove', verb: FREE_TEXT.verb, onOk: go });
  return true;
}

/** hallux: the members' shop window open on a box ({ uid, handle }), or null. */
let storeWin = null;

function sdbBought(engine, msg) {
  const op = String(msg?.op || '');
  const resolve = waiting.get(op);
  waiting.delete(op);
  if (msg?.status !== 'settled') {
    const text = String(msg?.text || HALL_TEXT.offline);
    if (resolve) resolve(text);
    else say(engine, text);
    last = `buy:refused:${msg?.why || ''}`;
    publish(engine);
    return;
  }
  const cls = String(msg.class || '');
  const n = Math.max(0, Math.floor(Number(msg.n) || 0));
  const total = Math.max(0, Math.floor(Number(msg.total) || 0));
  const gotTags = cls && Array.isArray(msg.tags) && msg.tags.length ? { [cls]: msg.tags } : null;
  if (cls && n) applyReceipt(engine, op, {}, { [cls]: n }, -total, gotTags);
  const what = n === 1 ? labelOf(cls) : pluralOf(cls);
  say(engine, msg.free === true ? FREE_TEXT.took(n, what) : HALL_TEXT.bought(n, what, total), 4200);
  const b = shopBox(msg.uid);
  if (b) {
    b.stock = Math.max(0, Number(msg.stock) || 0);
    if (Array.isArray(b.tags)) b.tags = b.stock ? b.tags.slice(n) : undefined;
    b.selling = Boolean(b.stock && b.price);
    if (msg.free === true) {
      if (b.stock) b.today = Math.max(0, Number(msg.today) || 0);
      else Object.assign(b, { free: 0, today: 0 });
    }
    drawShop(engine);
    const copies = Array.isArray(b.tags) && b.tags.length ? b.tags.slice(0, b.stock).map((t) => copyNote(b.cls, null, t) || labelOf(b.cls)) : null;
    if (storeWin && storeWin.uid === b.uid) storeWin.handle?.update?.({ count: b.stock, ...(copies ? { copies } : { copies: null }) });
  }
  last = `buy:${cls}:${n}`;
  publish(engine);
  if (resolve) resolve('');
}

/**
 * #1256 (Austin 2026-12-13): the administrator or an officer releases another member's box, after a
 * yes: the site mails what is in it and its takings back to its stocker and frees it.
 */
function confirmRelease(engine, b, gid, after) {
  const name = b.stocker?.name || '';
  const go = async () => {
    try {
      await siteApi().release(gid, b.uid, { op: newOpId('hbr') });
      say(engine, HALL_TEXT.released(name), 4200);
      last = `release:${b.uid}`;
    } catch (err) {
      last = `release:${b.uid}:refused`;
      say(engine, err?.message || HALL_TEXT.offline);
    }
    await after();
    publish(engine);
  };
  if (!engine.prompt) return false;
  engine.prompt({
    modal: true,
    text: HALL_TEXT.releaseConfirm(name),
    choices: [{ label: HALL_TEXT.releaseYes, value: true }, { label: HALL_TEXT.releaseNo, value: false }],
    onChoice: (v) => { if (v === true) go(); },
  });
  last = `release:${b.uid}:asked`;
  publish(engine);
  return true;
}

async function shopAct(engine, uid, verb) {
  const b = shopBox(uid);
  if (!b || !shop) return false;
  const gid = shop.group;
  const job = shop.job;
  const after = async () => {
    if (lotStreetJob(engine.streetTsid) === job) await loadShop(engine, job);
  };
  if (verb === 'hall_buy') return buyFrom(engine, uid);
  if (verb === 'hall_free') return takeFree(engine, uid);
  if (verb === 'hall_stock') {
    // I915: of a tool only unused copies go, none of them out of a bag you are keeping.
    const most = (cls) => (isShopBoxTool(cls) && engine.toolState
      ? shopToolCopies(cls, engine.toolState, keptWhy).length
      : Math.min(shopStockMax(cls, engine.inv, engine.toolState), keptLeaves(cls)));
    const items = Object.entries(engine.inv || {})
      .map(([cls, n]) => ({ cls, count: n > 0 ? most(cls) : 0 }))
      .filter(({ cls, count }) => count > 0 && ITEM_CATALOG[cls] && !isFurniture(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls))
      .map(({ cls, count }) => ({ cls, label: labelOf(cls), icon: iconOf(cls), count }))
      .sort((p, q) => p.label.localeCompare(q.label));
    if (!items.length) {
      // Something here could go in, but for Keep this.
      const kept = Object.keys(engine.inv || {}).find((cls) => ITEM_CATALOG[cls] && !isFurniture(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls) && shopStockMax(cls, engine.inv, engine.toolState) > 0 && keptWhy(cls));
      if (kept) {
        say(engine, keptWhy(kept));
        return false;
      }
      const hasUsedPotion = Object.entries(engine.inv || {}).some(
        ([cls, n]) => n > 0 && ITEM_CATALOG[cls] && isShopBoxPotion(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls),
      );
      const hasUsedPowder = Object.entries(engine.inv || {}).some(
        ([cls, n]) => n > 0 && ITEM_CATALOG[cls] && isShopBoxPowder(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls),
      );
      const hasUsedTool = Object.entries(engine.inv || {}).some(
        ([cls, n]) => n > 0 && ITEM_CATALOG[cls] && isShopBoxTool(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls),
      );
      const hasLook = Object.keys(engine.inv || {}).some((cls) => keepsOnlyLook(cls) && countItem(engine.inv, cls) > 0 && (!b.cls || cls === b.cls));
      say(engine, hasUsedPotion ? HALL_TEXT.shopUsedPotion : hasUsedPowder ? HALL_TEXT.shopUsedPowder : hasUsedTool ? HALL_TEXT.shopUsedTool : hasLook ? HALL_TEXT.lookStays : HALL_TEXT.shopNothing);
      return false;
    }
    const beforeBox = { cls: b.cls, stock: b.stock, price: b.price };
    const stock = (cls) => openCountDialog({
      title: `How many ${pluralOf(cls)}?`, icon: iconOf(cls), label: labelOf(cls), max: most(cls), kind: 'storageDeposit', verb: HALL_TEXT.stock,
      onOk: async (n) => {
        const op = newOpId('hb');
        let stocked = false;
        try {
          // I915: the site says by the save which are unused, so what you just mended or used is in it first.
          if (TOOL_CONDITION_CATALOG[cls] && !hallDemo()) await savedThrough(saveStore);
          const tags = isShopBoxPotion(cls) && engine.toolState ? fullChargeCopyTags(engine.toolState, cls, n) : null;
          const a = await siteApi().stock(gid, uid, { op, class: cls, n, ...(tags ? { tags } : {}) });
          const moved = Number(a?.n) || n;
          if ((isShopBoxPotion(cls) || isShopBoxPowder(cls)) && engine.toolState) takeFullChargeCopies(engine.toolState, cls, moved);
          else if (isShopBoxTool(cls) && engine.toolState) pickToolCopies(engine.toolState, cls, shopToolCopies(cls, engine.toolState, keptWhy).slice(-moved));
          applyReceipt(engine, op, { [cls]: moved }, {});
          last = `stock:${uid}:${cls}:${a?.n}`;
          stocked = true;
          // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
          engine.query?.('hallTourDid', 'stock', { group: gid }, engine);
        } catch (err) {
          say(engine, err?.message || HALL_TEXT.offline);
        }
        await after();
        // #1298: after stocking an empty, unpriced shop box, open Set Price so decorators don't forget to price it.
        if (stocked && lotStreetJob(engine.streetTsid) === job && shouldPromptShopPrice(beforeBox, shopBox(uid))) {
          shopAct(engine, uid, 'hall_price');
        }
      },
    });
    if (items.length === 1) stock(items[0].cls);
    else openPickDialog({ title: HALL_TEXT.stockTip, items, onPick: stock, searchable: true });
    return true;
  }
  if (verb === 'hall_price') {
    // I447: "Give it away" beside the price, when the site takes it.
    let choice = null;
    const dialog = openPriceDialog({
      title: HALL_TEXT.priceVerb,
      single: HALL_TEXT.pricePer(labelOf(b.cls)),
      qty: `${labelOf(b.cls)} × ${b.stock}`,
      value: b.price || 1,
      help: HALL_TEXT.priceHelp,
      slip: shop.slips ? { value: b.slip || '', max: shop.slips } : null,
      onSet: async (text, _keep, slip) => {
        const free = choice?.giving() ? choice.limit() : 0;
        if (free === null) return FREE_TEXT.range;
        const price = free ? 0 : parseHallPrice(text);
        if (price === null) return 'Name a price of 0 to 9999999 currants.';
        try {
          await siteApi().price(gid, uid, price, free, slip);
          last = free ? `free:${uid}:${free}` : `price:${uid}:${price}`;
        } catch (err) {
          return err?.message || HALL_TEXT.offline;
        }
        await after();
        return '';
      },
    });
    if (shop.gives) choice = dressPriceDialog(dialog, { box: b, label: labelOf(b.cls) });
    return true;
  }
  if (verb === 'hall_take') {
    openCountDialog({
      title: `How many ${pluralOf(b.cls)}?`, icon: iconOf(b.cls), label: labelOf(b.cls), max: b.stock, kind: 'storageRemove', verb: HALL_TEXT.takeOut,
      onOk: async (n) => {
        const op = newOpId('hb');
        try {
          const a = await siteApi().take(gid, uid, { op, n });
          // #1256: taking the last one out pays the takings waiting in the box (the site's take).
          const paid = Math.max(0, Math.floor(Number(a?.currants) || 0));
          const gotTags = Array.isArray(a?.tags) && a.tags.length ? { [b.cls]: a.tags } : null;
          applyReceipt(engine, op, {}, { [b.cls]: Number(a?.n) || n }, paid, gotTags);
          if (paid) say(engine, HALL_TEXT.collected(paid));
          last = `take:${uid}:${a?.n}${paid ? `:${paid}` : ''}`;
        } catch (err) {
          say(engine, err?.message || HALL_TEXT.offline);
        }
        await after();
      },
    });
    return true;
  }
  if (verb === 'hall_release') return confirmRelease(engine, b, gid, after);
  if (verb === 'hall_collect') {
    const op = newOpId('hbc');
    try {
      const a = await siteApi().collect(gid, uid, { op });
      const n = Math.max(0, Math.floor(Number(a?.currants) || 0));
      applyReceipt(engine, op, {}, {}, n);
      say(engine, HALL_TEXT.collected(n));
      last = `collect:${uid}:${n}`;
    } catch (err) {
      say(engine, err?.message || HALL_TEXT.offline);
    }
    await after();
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* The realtime client                                                 */
/* ------------------------------------------------------------------ */

function bind(engine) {
  const c = clientOf(engine);
  if (!c || bound === c) return;
  bound = c;
  exposeQA('groddleHallSocial', { state: hallSocialState, ...hallSocialApi(engine) });
  if (demoPage(engine)) exposeQA('groddleHallDemo', hallDemoQA(engine));
  c.on('msg:hall_open', (msg) => {
    const job = hallSocialJob(msg?.job);
    if (!job) return;
    const until = Number(msg.until) || 0;
    if (until > Date.now()) {
      const row = { job, group: Number(msg.group) || 0, name: String(msg.name || ''), until };
      openHalls.set(job, row);
      // Everyone online hears of it once, with a way there (not those already in the hall).
      if (msg.announce === true && hallSocialJob(hallStreetJob(engine.streetTsid) || hallRoomJob(engine.streetTsid)) !== job) showOpenCard(engine, row);
    } else openHalls.delete(job);
    renderBar(engine);
    publish(engine);
  });
  c.on('msg:hall_out', (msg) => {
    const job = String(msg?.job || '');
    if (!job || hallRoomJob(engine.streetTsid) !== job) return;
    leaveRoom(engine, { toLot: true, text: String(msg.text || HALL_TEXT.over) });
  });
  c.on('error', ({ code, message }) => {
    if (code !== 'hall_members' && code !== 'hall_library') return;
    const job = hallRoomJob(engine.streetTsid);
    if (job) leaveRoom(engine, { toLot: true, text: String(message || '') });
  });
  c.on('msg:hall_decor', (msg) => decorChanged(engine, msg));
  c.on('msg:hall_cabinet_moved', (msg) => cabinetMoved(engine, msg));
  c.on('msg:hall_cabinet', (msg) => cabinetChanged(engine, msg));
  c.on('msg:hall_sdb_bought', (msg) => sdbBought(engine, msg));
  c.on('msg:hall_shop', (msg) => {
    if (shop && String(msg?.job) === shop.job && lotStreetJob(engine.streetTsid) === shop.job) loadShop(engine, shop.job);
  });
}

/* ------------------------------------------------------------------ */
/* QA (solo screenshots): &hallsocialdemo=street|lot|room|decorate|arrange */
/* ------------------------------------------------------------------ */

/** The demo asked for on a solo QA page ('' online or with none). */
function demoAsked(engine) {
  if (mp(engine) || !qaHandlesAllowed({ mode: 'solo' })) return '';
  try {
    return new URLSearchParams(globalThis.location?.search || '').get('hallsocialdemo') || '';
  } catch {
    return '';
  }
}

/** A room as a group might have it: a chair, a rug, a bookcase and a cabinet, on a swatch. */
export const DEMO_DECOR = Object.freeze({
  placed: [
    { id: 1, classTsid: 'furniture_rug', x: 700, y: 620 },
    { id: 2, classTsid: 'furniture_chair', x: 640, y: 620, facingRight: false },
    { id: 3, classTsid: 'furniture_bookcase', x: 980, y: 620 },
    { id: 4, classTsid: 'furniture_table', x: 1250, y: 620 },
  ],
  nextId: 5,
});

let demoDone = '';

function runDemo(engine) {
  const want = demoAsked(engine);
  if (!want || demoDone === `${want}:${engine.streetTsid}`) return;
  demoDone = `${want}:${engine.streetTsid}`;
  const job = '692';
  const owner = { id: 1, name: 'Zebra Club' };
  if (want === 'street' && hallStreetJob(engine.streetTsid)) {
    openHalls.set(job, { job, group: 1, name: owner.name, until: Date.now() + 42 * 60000 });
    answers.set(1, { member: true, role: 'admin', decorate: true });
    renderBarDemo(engine, job, owner);
  } else if (want === 'lot' && lotStreetJob(engine.streetTsid)) {
    // Solo has no lot (the halls are online): the boxes stand to the right of where you stand.
    const spot = engine.query?.('groupHallLotSpot', lotStreetJob(engine.streetTsid)) || (engine.player ? { x: engine.player.x - 160, y: engine.player.y, side: 1 } : null);
    if (!spot) {
      demoDone = '';
      return;
    }
    const boxes = new Map([[1, normalizeBox({ uid: 1, class: 'cherry', stock: 40, price: 4 })], [2, normalizeBox({ uid: 2, class: 'plank', stock: 12, price: 25 })], [3, normalizeBox({ uid: 3, class: 'pick', stock: 0, price: 0 })], [4, normalizeBox({ uid: 4 })]]);
    shop = { job: lotStreetJob(engine.streetTsid), group: 1, name: owner.name, decorate: true, boxes, views: [], spot };
    drawShop(engine);
  } else if ((want === 'room' || want === 'decorate' || want === 'arrange') && engine.player) {
    // arrange (Nudgery III): a member the group does not let decorate, who has learned Steward.
    const may = want === 'arrange' ? { member: true, role: 'member', decorate: false, arrange: true } : { member: true, role: 'admin', decorate: true, arrange: true };
    room = { job, group: 1, name: owner.name, decor: hallRoomDecor({ ...DEMO_DECOR, wall: 'creamy_stripes', floor: 'woodpanel' }), raw: rawDecor({ ...DEMO_DECOR, wall: 'creamy_stripes', floor: 'woodpanel' }), rev: 1, ...may, cabinet: [{ classTsid: 'cherry', count: 12 }] };
    answers.set(1, { ...may });
    showRoom(engine, { x: 600 });
    demoDone = `${want}:${engine.streetTsid}`;
    if (want === 'arrange') openDecorate(engine);
    if (want === 'decorate') {
      engine.inv.furniture_chair = Math.max(1, Number(engine.inv.furniture_chair) || 0);
      openDecorate(engine);
    }
  }
  publish(engine);
}

/**
 * The hall demo (js/hall-demo.js, ?halldemo=&hallstart=room): once the lot street is drawn (you stand at
 * the lot), through the lot building's door into the hall room by its left door, as a member would go
 * (lane hallobby).
 */
let hallDemoDone = false;
function runHallDemo(engine) {
  if (hallDemoDone || !engine.player) return;
  const d = hallDemo();
  // Lane libfind: the demo's own hall (&halljob=, else 692).
  const job = d?.job || '692';
  // Lane library408: &hallstart=library&halllib=built goes into the Library from the hall street, once its
  // project row says it is built.
  if (d?.start === 'library' && d.library === 'built') {
    if (!hallStreetJob(engine.streetTsid) || libraryState(engine, job) !== 'built') return;
    hallDemoDone = true;
    enterLibrary(engine, job);
    return;
  }
  if (d?.start !== 'room') {
    hallDemoDone = true;
    return;
  }
  if (!lotStreetJob(engine.streetTsid)) return;
  hallDemoDone = true;
  enterRoom(engine, d ? job : '', { from: 'lot' });
}

/** The bar as a member would see it on the street (demo only: solo has no group list). */
function renderBarDemo(engine, job, owner) {
  if (typeof document === 'undefined') return;
  ensureCss();
  if (!bar) {
    bar = el('div', { class: 'hall-bar', 'data-hall-bar': '' });
    document.body.append(bar);
  }
  const left = openMinutesLeft(openHalls.get(job)?.until);
  bar.replaceChildren(el('b', {}, hallLabel(owner.name)), el('span', { class: 'hall-open' }, HALL_TEXT.openNow(left)), button(HALL_TEXT.closeHouse, {}, () => {}));
  bar.hidden = false;
}

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

/**
 * hallux: the machine rooms whose bonus was said this session. Re-walk: said on each visit, its toast
 * rode on into the hall room (the way through) over the Decorate window, so it is said once a session.
 */
const machineBonusSaid = new Set();
const machineShrineBonusSaid = new Set();
let machineRoomStreet = null;
let machineSignPlaque = null;

/**
 * Where the Shrine 5K bonus plaque sits over the static `sign_community_machine_room` wall sign in a
 * Group Hall Machine Room, cleanly covering the bottom plank's "+5% BONUS" line between the rivets.
 */
export function machineSignPlaqueSpot(street) {
  const b = street?.bounds || { l: -700, t: -700 };
  let sign = null;
  for (const l of street?.layers || []) {
    for (const d of l?.decos || []) {
      if (d?.sprite === 'sign_community_machine_room') { sign = d; break; }
    }
    if (sign) break;
  }
  const x = (sign ? Number(sign.x) : -24) - (Number(b.l) || 0);
  const yBottom = (sign ? Number(sign.y) : -305) - (Number(b.t) || 0);
  const signW = sign ? Number(sign.w) || 417 : 417;
  const signH = sign ? Number(sign.h) || 118 : 118;
  return {
    x: Math.round(x),
    y: Math.round(yBottom - signH * 0.265),
    w: Math.round(signW * 0.82),
    h: Math.round(signH * 0.24),
  };
}

function machineBonusInfo(engine, job) {
  const shrine = Boolean(job) && engine.query?.('hallShrinePerk', 'bonus', job) === true;
  return { shrine, text: shrine ? HALL_TEXT.machineBonusShrine : HALL_TEXT.machineBonus };
}

function clearMachineSignPlaque() {
  if (machineSignPlaque && !machineSignPlaque.destroyed) machineSignPlaque.destroy({ children: true });
  machineSignPlaque = null;
}

function drawMachineSignPlaque(engine, tsid) {
  if (!engine?.PIXI || !engine?.entityLayer) return;
  clearMachineSignPlaque();
  const { PIXI } = engine;
  const spot = machineSignPlaqueSpot(machineRoomStreet);
  const box = new PIXI.Container();
  box.label = 'hall-machine-shrine-plaque';
  box.x = spot.x;
  box.y = spot.y;
  box.zIndex = 2;
  box.eventMode = 'none';
  box._tsid = tsid;

  const bg = new PIXI.Graphics();
  bg.roundRect(-spot.w / 2, -spot.h / 2, spot.w, spot.h, 5)
    .fill({ color: 0x4b3419, alpha: 0.98 })
    .stroke({ color: 0xd4a448, width: 2 });
  bg.circle(-spot.w / 2 + 10, 0, 2.5).fill({ color: 0xe6be63 });
  bg.circle(spot.w / 2 - 10, 0, 2.5).fill({ color: 0xe6be63 });

  const label = makeWorldLabel(PIXI, {
    text: HALL_TEXT.machineSignShrine,
    style: {
      fontFamily: WORLD_FONT_FAMILY,
      fontSize: 13,
      fontWeight: '800',
      fill: 0xfff3cc,
      align: 'center',
      letterSpacing: 0.4,
      stroke: { color: 0x2a1a08, width: 3 },
    },
  });
  label.anchor?.set?.(0.5, 0.5);
  label.x = 0;
  label.y = 0;

  box.addChild(bg, label);
  engine.entityLayer.addChild(box);
  machineSignPlaque = box;
}

function syncMachineSign(engine) {
  const tsid = engine?.streetTsid || '';
  const job = machineRoomJob(tsid);
  const active = Boolean(job) && engine.query?.('hallShrinePerk', 'bonus', job) === true;
  if (!active) {
    clearMachineSignPlaque();
    return;
  }
  if (!machineShrineBonusSaid.has(tsid)) {
    machineShrineBonusSaid.add(tsid);
    machineBonusSaid.add(tsid);
    say(engine, HALL_TEXT.machineBonusShrine, 3600);
  }
  if (machineSignPlaque && !machineSignPlaque.destroyed && machineSignPlaque._tsid === tsid) return;
  drawMachineSignPlaque(engine, tsid);
}

export const groupHallSocialFeature = {
  id: GROUP_HALL_SOCIAL_FEATURE_ID,

  onStreetEnter(street, engine) {
    shop = null;
    shopTry = 0;
    if (!mp(engine)) return;
    const tsid = street?.tsid || engine.streetTsid;
    const jobNow = hereJob(tsid);
    if (hallReturnTo) {
      if (jobNow === hallReturnTo.job) hallReturnTo.entered = true;
      else if (hallReturnTo.entered && !preservesHallReturn(tsid)) hallReturnTo = null;
    }
    if (!hallRoomJob(tsid)) {
      clearHallLampTargets(engine);
      room = null;
      closeDecorate(engine);
    }
    machineRoomStreet = machineRoomJob(tsid) ? (street || null) : null;
    clearMachineSignPlaque();
    // hallux: the machine room's "+5% bonus" sign in words, once a visit.
    if (machineRoomJob(tsid) && !machineBonusSaid.has(tsid)) {
      machineBonusSaid.add(tsid);
      const { shrine, text } = machineBonusInfo(engine, machineRoomJob(tsid));
      if (shrine) machineShrineBonusSaid.add(tsid);
      say(engine, text, 3600);
    }
    if (machineRoomJob(tsid)) syncMachineSign(engine);
    // The hall demo (js/hall-demo.js): its open house, as the server tells a new socket.
    if (demoPage(engine)) for (const o of hallDemoOpen()) openHalls.set(o.job, o);
    renderBar(engine);
    publish(engine);
    // Your own hall: the site's answer (your role, who decorates, the open house) for the bar's controls.
    const job = hereJob(tsid);
    const owner = job ? ownerOf(engine, job) : null;
    if (owner?.mine && !(Date.now() - (answers.get(owner.id)?.at || 0) < 60000)) {
      loadHall(owner.id).then(() => {
        if (hereJob(engine.streetTsid) === job) {
          renderBar(engine);
          publish(engine);
        }
      }).catch(() => {});
    }
  },

  onSceneEnter(engine) {
    if (!mp(engine) || enteringOwnScene) return;
    const tsidNow = engine?.streetTsid;
    const jobNow = hereJob(tsidNow);
    if (hallReturnTo) {
      if (jobNow === hallReturnTo.job) hallReturnTo.entered = true;
      else if (hallReturnTo.entered && !preservesHallReturn(tsidNow)) hallReturnTo = null;
    }
    if (hallPlaceLeft({ roomJob: room?.job || null, barShown: Boolean(bar && !bar.hidden), tsid: tsidNow })) leftHallPlace(engine);
  },

  onStreetClear() {
    cancelHallDrag();
    clearHallHover();
    clearHallPlaceMarker();
    clearHallLampTargets();
    clearMachineSignPlaque();
    machineRoomStreet = null;
    if (shop) shop.views = [];
    shop = null;
    mascot = null;
  },

  onTick(dtMs, now, engine) {
    if (mascot) tickMascot(engine, mascot, performance.now());
    // #1668: the docked style picker follows its piece while the camera moves.
    if (room && upgradePickerOpen()) placeUpgradePicker();
    if (room?.syncDepth && hallRoomJob(engine.streetTsid) === room.job) room.syncDepth(engine, Boolean(decorWin));
    if (decorWin && now - (groupHallSocialFeature._decoAt || 0) > 400) {
      groupHallSocialFeature._decoAt = now;
      placeDecorWin(engine);
    }
    if (!mp(engine)) {
      if (engine.started !== false) runDemo(engine);
      return;
    }
    if (demoPage(engine) && engine.started !== false) runHallDemo(engine);
    bind(engine);
    if (machineRoomJob(engine.streetTsid)) syncMachineSign(engine);
    if (hallPlaceLeft({ roomJob: room?.job || null, barShown: Boolean(bar && !bar.hidden), tsid: engine.streetTsid })) leftHallPlace(engine);
    // The shop waits for the lot to be placed and its owner known (the street's projects come from the server).
    const lotJob = lotStreetJob(engine.streetTsid);
    if (lotJob && !shop && shopTry < 20 && now - (groupHallSocialFeature._lastTry || 0) > 1000) {
      groupHallSocialFeature._lastTry = now;
      shopTry += 1;
      if (engine.query?.('groupHallLotSpot', lotJob) && ownerOf(engine, lotJob)) loadShop(engine, lotJob);
    }
    // The lot drawn again (its hall built up: a bigger building, the boxes past it): the boxes follow.
    if (lotJob && shop?.job === lotJob && now - (groupHallSocialFeature._spotAt || 0) > 1000) {
      groupHallSocialFeature._spotAt = now;
      const spot = engine.query?.('groupHallLotSpot', lotJob);
      if (spot && (spot.x !== shop.spot.x || String(spot.boxes || '') !== String(shop.spot.boxes || ''))) {
        shop.spot = spot;
        drawShop(engine);
      }
    }
    // Lane libfind: the bar's Hall project button follows the hall's projects (started, built, the next one).
    if (bar && !bar.hidden && now - (groupHallSocialFeature._projectAt || 0) > 1000) {
      groupHallSocialFeature._projectAt = now;
      const job = hereJob(engine.streetTsid);
      const owner = job ? ownerOf(engine, job) : null;
      const p = job ? hallProjectFor(engine, job, owner ? answers.get(owner.id) : null) : null;
      if ((p ? `${p.id}:${p.begun}` : '') !== barProject) renderBar(engine);
    }
    // The bar's minutes left.
    if (bar && !bar.hidden && now - (groupHallSocialFeature._barAt || 0) > 15000) {
      groupHallSocialFeature._barAt = now;
      for (const [job, o] of openHalls) if (o.until <= Date.now()) openHalls.delete(job);
      renderBar(engine);
      publish(engine);
    }
  },

  verbsFor(target, engine) {
    const on = online(engine);
    if (target.classId === CLASS_LIB_EXIT) return [{ id: 'hall_library_leave', label: LIBRARY_TEXT.exitVerb, enabled: true, tooltip: LIBRARY_TEXT.exitTip, durationMs: 0, primary: true }];
    if (target.classId === CLASS_EXIT) return [{ id: 'hall_room_leave', label: HALL_TEXT.streetVerb, enabled: true, tooltip: HALL_TEXT.streetTip, durationMs: 0, primary: true }];
    if (target.classId === CLASS_LOT_DOOR) return [{ id: 'hall_room_lot', label: HALL_TEXT.leave, enabled: true, tooltip: HALL_TEXT.leaveTip(HALL_STREET_JOBS[target.state?.job || room?.job]?.lotName), durationMs: 0, primary: true }];
    if (target.classId === CLASS_MACHINE_DOOR) return [{ id: 'hall_room_machine', label: HALL_TEXT.machineVerb, enabled: true, tooltip: HALL_TEXT.machineTip, durationMs: 0, primary: true }];
    if (target.classId === CLASS_MASCOT) return [{ id: 'hall_mascot_wave', label: HALL_TEXT.mascotWave, enabled: true, tooltip: HALL_TEXT.mascotSub, durationMs: 0, primary: true }];
    if (target.classId === CLASS_HALL_LAMP) {
      const item = hallLampItem(target.state?.uid);
      if (!item) return [];
      const lit = pieceLightLevel(item) > 0;
      const can = canSwitchHallLamps();
      const reason = !on ? HALL_TEXT.offline : can ? '' : (room?.member ? HALL_TEXT.arrangeUnset : HALL_TEXT.decorateNot);
      return [
        {
          id: VERB_HALL_LAMP_TOGGLE,
          label: lit ? LIGHT_TEXT.turnOff : LIGHT_TEXT.turnOn,
          tooltip: lit ? LIGHT_TEXT.turnOffTip : LIGHT_TEXT.turnOnTip,
          enabled: on && can,
          reason,
          durationMs: 0,
          primary: true,
        },
        {
          id: VERB_HALL_LAMP_BRIGHTNESS,
          label: LIGHT_TEXT.verb,
          tooltip: LIGHT_TEXT.verbTip,
          enabled: on && can,
          reason,
          durationMs: 0,
        },
      ];
    }
    if (target.classId === CLASS_CABINET) {
      const ok = Boolean(room?.member);
      const verbs = [{ id: 'hall_cabinet_open', label: HALL_TEXT.openCabinet, enabled: ok && on, reason: ok ? (on ? '' : HALL_TEXT.offline) : HALL_TEXT.cabinetVisitor, tooltip: HALL_TEXT.cabinetSub(room?.name), durationMs: 0, primary: true }];
      // #1335 (I491): decorators (founders, officers, and chosen decorators) can Change Style on the Group Hall Cabinet.
      if (room?.decorate && !room.lib) {
        const verb = upgradeVerb(hallCabinetPiece(room.decor));
        if (verb) verbs.push({ id: 'hall_cabinet_style', label: UPGRADE_TEXT.verbChange, enabled: on, reason: on ? '' : HALL_TEXT.offline, tooltip: verb.tooltip, durationMs: 0 });
      }
      return verbs;
    }
    if (target.classId === CLASS_BOX) {
      const b = shopBox(target.state?.uid);
      const verbs = shopBoxVerbs(b, { decorate: shop?.decorate === true, member: shop?.member === true, lead: shop?.lead === true, online: on }).map((v) => ({ ...v, durationMs: 0 }));
      // hallux: an empty box offers no Buy, only its (disabled) "Nothing for sale yet". #1256: and why
      // (whose takings wait, or not priced yet).
      const idle = shopBoxIdle(b);
      return verbs.length ? verbs : [{ id: 'hall_none', label: HALL_TEXT.shopEmptyVerb, enabled: false, reason: idle, tooltip: idle, durationMs: 0 }];
    }
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target.classId === CLASS_MASCOT) {
      if (mascot) mascot.wavedAt = performance.now();
      return true;
    }
    if (target.classId === CLASS_EXIT) {
      leaveRoom(engine);
      return true;
    }
    if (target.classId === CLASS_LIB_EXIT) {
      leaveLibrary(engine);
      return true;
    }
    if (target.classId === CLASS_LOT_DOOR) {
      toLot(engine);
      return true;
    }
    if (target.classId === CLASS_MACHINE_DOOR) {
      toMachineRoom(engine);
      return true;
    }
    if (target.classId === CLASS_HALL_LAMP) {
      if (verbId === VERB_HALL_LAMP_BRIGHTNESS) return openHallLampBrightness(engine, target.state?.uid);
      return toggleHallLamp(engine, target.state?.uid);
    }
    if (target.classId === CLASS_CABINET) {
      if (verbId === 'hall_cabinet_style') return openHallCabinetStyle(engine);
      return openCabinet(engine);
    }
    if (target.classId === CLASS_BOX) {
      shopAct(engine, target.state?.uid, verbId);
      return true;
    }
    return false;
  },

  /**
   * I415: the doors that lead into the Hall Room are named for it (their tooltip): the hall building's
   * on the hall street, and the machine room's arched door. Their street data keeps its route (the
   * machine room, the hall street) for a hall with no Hall Room.
   */
  prepareStreet(street, engine) {
    if (!mp(engine) || !Array.isArray(street?.doors)) return;
    street.doors = street.doors.map((d) => (hallRoomDoor(street.tsid, d?.id) && d.connect ? { ...d, connect: { ...d.connect, label: HALL_TEXT.roomDoor } } : d));
  },

  /**
   * I415: the hall building's door says "Enter the Hall"; the machine room's arched door keeps its Exit
   * (#1134), which now goes back into the Hall Room. One verb each, so one click goes through.
   */
  verbOverride(target, engine) {
    if (!mp(engine) || target?.classId !== 'street_door') return null;
    const way = hallRoomDoor(engine?.streetTsid, target.door?.id);
    if (!way) return null;
    if (way.from === 'machine') return [{ id: 'enter', label: 'Exit', enabled: true, tooltip: HALL_TEXT.archTip, durationMs: 0 }];
    const on = online(engine);
    return [{ id: 'enter', label: HALL_TEXT.roomVerb, enabled: on, reason: on ? '' : HALL_TEXT.offline, tooltip: HALL_TEXT.roomDoorTip, durationMs: 0 }];
  },

  /**
   * I415: through those doors into the Hall Room. The machine room's Exit, when the room cannot be had
   * (offline, the site not answering), goes out by its own street route to the hall's street instead,
   * so nobody is kept in the machine room.
   */
  runVerbOverride(target, verbId, engine) {
    if (verbId !== 'enter' || target?.classId !== 'street_door' || !mp(engine)) return null;
    const way = hallRoomDoor(engine?.streetTsid, target.door?.id);
    if (!way) return null;
    if (way.from === 'street') {
      enterRoom(engine, way.job, { from: 'street' });
      return true;
    }
    const out = () => engine.query?.('doorEnter', target, engine);
    if (!online(engine)) return out() ?? null;
    enterRoom(engine, way.job, { from: 'machine' }).then((went) => {
      if (went === false && engine.streetTsid === machineRoomTsid(way.job)) out();
    });
    return true;
  },

  /** Stage 1: is `me` the founder or an officer of hall `job`'s group (they start its upgrades)? */
  hallLead(job, engine) {
    if (!mp(engine)) return null;
    const mine = myGroups(engine).find((g) => String(g?.hall?.job || '') === String(job || ''));
    return mine ? mayLead(mine.role) : null;
  },

  /** Stage 1: the founder or an officer starts hall `job`'s upgrade `key` (the site tells the server). */
  async hallUpgradeStart(job, key, engine) {
    const owner = ownerOf(engine, String(job || ''));
    if (!owner) return false;
    try {
      await siteApi().upgrade(owner.id, String(key || ''));
      last = `upgrade:${job}:${key}`;
      publish(engine);
      return true;
    } catch (err) {
      say(engine, err?.message || HALL_TEXT.offline);
      return false;
    }
  },

  /** hallux #7: street-jobs-feature's project_built for a hall: the members' card (true when shown). */
  hallBuilt(row, engine) {
    if (!showBuiltCard(engine, row)) return null;
    // The grand opening: a member who saw the real moment never gets it again for this hall.
    seeOpening(engine, row.job);
    return true;
  },

  /**
   * The grand opening (ours, Austin 2026-12-09): street-jobs-feature asks on a hall's lot street, for its
   * owned hall ({ job, group, doneAt }). A member whose hall was finished before the moment went live gets
   * the members' card now, once (remembered in the save); true when shown, and the street plays the party.
   * Nothing is granted.
   */
  hallGrandOpening(row, engine) {
    if (!grandOpeningDue(row, myGroups(engine), openings)) return null;
    if (!showBuiltCard(engine, row)) return null;
    seeOpening(engine, row.job);
    last = `opening:${row.job}`;
    publish(engine);
    return true;
  },

  save() {
    return {
      openings: [...openings],
      ...(hallReturnTo ? { returnTo: { ...hallReturnTo } } : {}),
    };
  },

  restore(slice) {
    openings = new Set(cleanOpenings(slice?.openings));
    const r = slice?.returnTo;
    hallReturnTo = r && typeof r === 'object' && r.job && r.tsid && HALL_STREET_JOBS[String(r.job)]
      ? {
        job: String(r.job),
        tsid: String(r.tsid),
        label: String(r.label || ''),
        hubName: String(r.hubName || ''),
        x: Number(r.x) || 0,
        y: Number(r.y) || 0,
        entered: false,
      }
      : null;
  },

  /** The hall demo's group list (js/hall-demo.js): groups-feature answers only online. */
  myGroupList(engine) {
    return demoPage(engine) ? hallDemoGroups() : null;
  },

  myGroupIds(engine) {
    return demoPage(engine) ? hallDemoGroups().map((g) => g.id) : null;
  },

  /** #2037: resolve the placed table/furniture piece under a shared stack (x, y) in a Group Hall Room. */
  roomStackHost(x, y, engine) {
    if (!room || room.lib || !room.norm || engine?.streetTsid !== hallRoomTsid(room.job)) return null;
    return hallStackHostAt(room.norm, x, y);
  },

  /** A reload in the hall's room starts at the hall's lot, as one on its street does (group-hall-street-feature). */
  reloadLocation(saved) {
    const job = hallRoomJob(saved?.tsid);
    if (!job) return null;
    const hall = HALL_STREET_JOBS[job];
    return { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y };
  },

  /**
   * realtime-feature sharedStreet (#1127): the hall's room is a scene, so without this the realtime server
   * was told no street there. It is HALLCLUB_<job> to the server (group_hall_social.go roomGate), where
   * members see each other, the cabinet moves are allowed and the room's decor and open house reach them.
   */
  realtimeStreet(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const job = hallRoomJob(engine.streetTsid);
    if (job && libraryJob(engine.streetTsid)) return libraryTsid(job);
    return job ? hallRoomTsid(job) : null;
  },

  /**
   * Lane library408: features/hall-library-feature.js's Annex door into hall `job`'s Library (members only).
   * Null when the halls are not live here.
   */
  hallLibraryEnter(job, engine) {
    if (!mp(engine) || !HALL_STREET_JOBS[String(job || '')]) return null;
    enterLibrary(engine, String(job));
    return true;
  },

  /**
   * Lane hallobby: group-hall-street-feature enterHall (the lot building's Enter, Go to my hall, the open
   * house's card) goes into hall `job`'s Hall Room by its left door, once its own check has let you in.
   * Null for a hall with no Hall Room (its street, as before).
   */
  hallRoomEnter(job, engine) {
    if (!mp(engine) || !hallSocialJob(job)) return null;
    enterRoom(engine, String(job), { from: 'lot' });
    return true;
  },

  /** Direct entry into HALLCLUB_<job> or HALLLIB_<job> for Teleportation V summons and /follow. */
  hallRoomDirectEnter(opts, engine) {
    if (!mp(engine)) return null;
    const street = String(opts?.street || '');
    const club = clubRoomJob(street);
    if (club && hallSocialJob(club)) {
      enterRoom(engine, String(club), { x: opts?.x ?? null, from: 'lot' });
      return true;
    }
    const lib = libraryJob(street);
    if (lib && HALL_STREET_JOBS[String(lib)]) {
      enterLibrary(engine, String(lib));
      return true;
    }
    return null;
  },

  /** group-hall-street-feature: anyone may go into a hall while it is open. */
  hallOpenHouse(job) {
    const o = openHalls.get(String(job || ''));
    return Boolean(o && o.until > Date.now());
  },

  /** Minutes left of hall `job`'s open house (0 when it is shut): the lot's door says so (street-jobs-feature). */
  /**
   * hallux: a quest offer (Play by Mail's "New Quest" card) waits while a hall window or card is open, so it
   * never lands over the cabinet, the decorate window, a shop dialog, the group window or a hall card.
   */
  holdQuestOffers() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return null;
    // R58: no opinion is null, never a plain false.
    return [...document.querySelectorAll('.hx-win, .hx-strip, .hall-deco, .hall-card, .hst-win')].some((n) => n.getClientRects().length > 0) || null;
  },

  /** A hall's rooms by name where others are listed (buddies, party, summons): never their ids ("HALLLIB_697", 2026-12-27). */
  labelFor(tsid, engine) {
    const job = hallRoomJob(tsid);
    if (!job) return null;
    const name = ownerOf(engine, job)?.name || '';
    const street = libraryJob(tsid) ? (name ? LIBRARY_TEXT.roomName(name) : 'A Group Hall Library') : name ? HALL_TEXT.roomName(name) : 'A Group Hall Room';
    return { street, hub: HALL_STREET_JOBS[job]?.hubName || '', hubId: HALL_STREET_JOBS[job]?.hubId || '' };
  },

  /** hallux: the name of the group whose hall `job` is open to everyone now ('' when it is not). */
  hallOpenName(job) {
    return openHalls.get(String(job || ''))?.name || null;
  },

  hallOpenMinutes(job) {
    const o = openHalls.get(String(job || ''));
    return o ? openMinutesLeft(o.until) : 0;
  },

  /** The Home window's places (game.js renderHomePanel): your groups' halls. */
  hallPlaces(engine) {
    if (!mp(engine)) return [];
    return choices(engine).filter((c) => c.mine).map((c) => ({ id: `hall:${c.job}`, job: c.job, name: HALL_TEXT.hallPlace(c.name), sub: HALL_STREET_JOBS[c.job].lotName, here: hallSocialJob(hallStreetJob(engine.streetTsid) || hallRoomJob(engine.streetTsid)) === c.job, tip: HALL_TEXT.goHallTip(c.name) }));
  },

  /** The Home window's hall place, by its job. */
  hallPlaceGo(job, engine) {
    return goHall(engine, String(job || ''));
  },

  /** /hall (features/slash-commands-feature.js). */
  hallGo(engine) {
    return hallGoCommand(engine);
  },

  /** #1418: Imagination menu X -> B ("Back to world") from any room/street of a teleported Group Hall. */
  homeVisitWayOut(engine) {
    const job = hereJob(engine?.streetTsid);
    if (!job || !hallReturnTo || hallReturnTo.job !== job || !hallReturnTo.tsid) return null;
    return {
      tsid: hallReturnTo.tsid,
      label: hallReturnTo.label || hallReturnTo.tsid,
      hubName: hallReturnTo.hubName || '',
      go: () => leaveBackToOrigin(engine),
    };
  },

  /** #1418: preserve saved origin street when leaving a Group Hall to go Home (game.js homeTripSource). */
  placeReturnTo(engine) {
    const job = hereJob(engine?.streetTsid);
    if (!job || !hallReturnTo || hallReturnTo.job !== job || !hallReturnTo.tsid) return null;
    return {
      tsid: hallReturnTo.tsid,
      label: hallReturnTo.label || '',
      hubName: hallReturnTo.hubName || '',
      x: hallReturnTo.x,
      y: hallReturnTo.y,
    };
  },

  /** #1418: query saved hall origin street for group-hall-street-feature homeReturnTo. */
  hallReturnTo(job) {
    if (!hallReturnTo?.tsid) return null;
    if (job != null && String(job) !== '' && hallReturnTo.job !== String(job)) return null;
    return {
      tsid: hallReturnTo.tsid,
      label: hallReturnTo.label || '',
      hubName: hallReturnTo.hubName || '',
      x: hallReturnTo.x,
      y: hallReturnTo.y,
    };
  },

  /**
   * I414 (features/hall-guestbook-feature.js): the hall you are in the room of or at the front of, when you may
   * read its guestbook ({ gid, job, name, new }), or null.
   */
  hallGuestbookHere() {
    const at = room && !room.lib ? room : shop;
    const book = at ? answers.get(Number(at.group))?.guestbook : null;
    return book?.read === true ? { gid: Number(at.group), job: String(at.job), name: at.name, new: Math.max(0, Math.floor(Number(book.new) || 0)) } : null;
  },

  /**
   * I948 (features/hall-radio-feature.js): the Hall Room you stand in ({ job, name, lead: may lock the radio, away: a
   * decorator put it away }), or null (elsewhere, its Library, or a site that keeps no place for a radio).
   */
  hallRadioHere() {
    const answer = room && !room.lib ? answers.get(Number(room.group)) : null;
    return answer?.radio === true ? { job: String(room.job), name: room.name, lead: answer.lead === true, away: hallRadioAway(room.decor) } : null;
  },

  /** I948: the realtime client the halls use: the page's, or the solo hall demo's stand-in. */
  hallClient(engine) {
    return clientOf(engine);
  },

  /** I414: a call to the site's guestbook routes, a promise. */
  hallGuestbookCall({ gid, path = '', opts = {} } = {}) {
    return siteApi().guestbook(gid, path, opts);
  },

  /**
   * I1226 (features/hall-sign-about-feature.js): the hall whose front you are at and what its group says of itself
   * ({ gid, job, name, about }), or null: a private group, an older site, or a name the server has changed since
   * the answer came (renamed, or gone private), which is asked for again.
   */
  hallSignHere(engine) {
    const answer = shop ? answers.get(Number(shop.group)) : null;
    if (!answer?.about) return null;
    const now = ownerOf(engine, shop.job)?.name;
    if (now && now !== shop.name) {
      if (Date.now() - answer.at > SIGN_RELOAD_MS) {
        answer.at = Date.now();
        loadShop(engine, shop.job);
      }
      return null;
    }
    answer.sign ||= normalizeAbout(answer.about) || {};
    return answer.sign.mode ? { gid: Number(shop.group), job: String(shop.job), name: shop.name, about: answer.sign } : null;
  },

  /** I1226: you joined from the sign: the hall's front as it is for you now. */
  hallSignReload(job, engine) {
    if (shop?.job === String(job) && lotStreetJob(engine.streetTsid) === shop.job) loadShop(engine, shop.job);
    return true;
  },

  /** I1226: a group's words reported to the administrators, a promise. */
  hallSignReport({ gid, why = '' } = {}) {
    return siteApi().reportGroup(gid, String(why || ''));
  },

  /** I414: a member has looked at the book. */
  hallGuestbookSeen(gid) {
    const book = answers.get(Number(gid))?.guestbook;
    if (book) book.new = 0;
    return true;
  },

  /** Menu > Groups: an officer's chip, who decorates, and what you may change about them (features/groups-feature.js). */
  /** Stage 3 (features/hall-extras-feature.js): the lot's shop box `uid` and its group, or null. */
  hallShopBox(uid) {
    const box = shopBox(uid);
    return box && shop ? { box, group: shop.group, job: shop.job } : null;
  },

  /** #1333 / #1335 (Job 33): whether the player may decorate the current Hall Room (for Vault Change Style). */
  hallCanDecorate() {
    return Boolean(room && !room.lib && room.decorate);
  },

  /** #1333 / #1335 (Job 33): the current Hall Room's saved vault style id ('' for default). */
  hallVaultStyleNow() {
    return room && !room.lib ? hallVaultStyle(room.decor) : '';
  },

  /** #1333 / #1335 (Job 33): save a Group Hall Vault style from hall-extras-feature. */
  hallSaveVaultStyle(styleId, engine) {
    return saveHallVaultStyle(engine, styleId);
  },

  /** #1924: update the cached Group Hall cabinet immediately when the hall's hopper delivers into it. */
  hallCabinetChanged(gid, contents, engine) {
    if (!room || Number(gid) !== room.group) return false;
    void cabinetChanged(engine, { group: room.group, ...(Array.isArray(contents) ? { contents } : {}) });
    return true;
  },

  /** #1409: edit the active Group Hall Room or Library decor (decorators only), persisting via PUT groddle/v1/halls/{gid}/decor. */
  async hallDecorateEdit(fn, engine) {
    if (typeof fn !== 'function' && typeof engine === 'function') [engine, fn] = [fn, engine];
    if (!room) return { ok: false, reason: HALL_TEXT.offline };
    if (!room.decorate) return { ok: false, reason: HALL_TEXT.decorateNot };
    if (decorBusy) {
      say(engine, HALL_TEXT.busy, 2400);
      return { ok: false, reason: HALL_TEXT.busy };
    }
    if (typeof fn !== 'function') return { ok: false, reason: '' };
    const ok = await decorEdit(engine, fn);
    return ok ? { ok: true } : { ok: false, reason: '' };
  },

  groupPersonExtras({ group, person, me, changed } = {}, engine) {
    if (!mp(engine) || typeof document === 'undefined' || !group || !person) return null;
    const out = [];
    if (person.role === 'officer') out.push(el('span', { class: 'sw-chip is-acc' }, 'Officer'));
    if (group.hall && (person.role === 'admin' || person.role === 'officer' || person.decorate)) out.push(el('span', { class: 'sw-chip', 'data-group-decorates': String(person.id) }, HALL_TEXT.decorates));
    for (const c of roleControls({ role: group.role }, person, me)) {
      out.push(button(c.label, { 'data-group-role': `${person.id}:${c.id}` }, async () => {
        try {
          const a = await siteApi().role(group.id, person.id, c.body);
          last = `role:${person.id}:${c.id}`;
          changed?.(a);
          engine.query?.('groupsRefresh', engine);
        } catch (err) {
          say(engine, err?.message || HALL_TEXT.offline);
        }
        publish(engine);
      }));
    }
    return out;
  },
};

/** QA: the module's state as plain data. */
export function hallSocialState() {
  const placed = hallRoomNorm()?.placed || [];
  return { last, returnTo: hallReturnTo ? { ...hallReturnTo } : null, room: room ? { job: room.job, group: room.group, rev: room.rev, library: Boolean(room.lib), pieces: placed.length, placed: placed.map((p) => ({ id: p.id, classTsid: p.classTsid, x: p.x, y: p.y, plat: p.plat || '', z: p.z })), banners: placed.filter((p) => p.classTsid === 'hall_furniture_banner').map((p) => p.x), member: room.member, decorate: room.decorate, wall: room.decor?.wall, floor: room.decor?.floor, fixtures: room.lib ? null : hallFixtureSpots(room.decor, room.width), fixturePlats: room.lib ? null : { vault: hallFixturePlat(room.decor, 'vault'), cabinet: hallFixturePlat(room.decor, 'cabinet') }, cabinetStyle: room.lib ? '' : hallCabinetStyle(room.decor), vaultStyle: room.lib ? '' : hallVaultStyle(room.decor) } : null, shop: shop ? { job: shop.job, group: shop.group, decorate: shop.decorate, boxes: [...shop.boxes.values()] } : null, open: [...openHalls.values()] };
}

/** For QA and tests: the engine-bound helpers. */
export function hallSocialApi(engine) {
  return {
    enterRoom: (job, from) => enterRoom(engine, String(job), from ? { from } : {}),
    enterLibrary: (job) => enterLibrary(engine, String(job)),
    leaveLibrary: () => leaveLibrary(engine),
    toLot: () => toLot(engine),
    leaveRoom: () => leaveRoom(engine),
    place: (cls, at) => decorPlace(engine, cls, at),
    placeStored: (cls, at) => decorPlaceStored(engine, cls, at),
    placeOther: (cls, at) => decorPlaceOther(engine, cls, at),
    move: (id, at) => decorEdit(engine, (s) => moveFurniture(s, id, at)),
    restack: (id, back = false) => arrangeFor(engine).tracked((s) => restackFurniture(s, id, Boolean(back)), [id]),
    bringForward: (id) => arrangeFor(engine).tracked((s) => restackFurniture(s, id, false), [id]),
    sendBack: (id) => arrangeFor(engine).tracked((s) => restackFurniture(s, id, true), [id]),
    // #1564: Toward the wall (-1) / Toward you (1).
    depth: (id, dir) => hallDepthStep(engine, id, dir),
    // Lane hallfixtures: the drag's own save, for QA and tests ('vault' or 'cabinet', room x).
    moveFixture: (fx, x, plat = null) => decorEdit(engine, (s) => moveHallFixture(s, fx, x, plat)),
    // Lane nudgery2: 'undo', 'redo', 'select' (a piece id or 'fx:vault'), 'nudge' ([dx, dy], fast), 'state'.
    arrange: (action, ...a) => {
      const arr = arrangeFor(engine);
      if (action === 'select') return arr.select(a[0]);
      if (action === 'nudge') return arr.nudge(a[0], Boolean(a[1]));
      if (action === 'flush') return arr.flush();
      if (action === 'undo' || action === 'redo') return arr[action]();
      return arr.state();
    },
    texture: (kind, key) => decorEdit(engine, (s) => setHomeTexture(s, kind, key)),
    pickUp: (id) => decorEdit(engine, (s) => hallPickUpFurniture(s, id)),
    cabinet: () => openCabinet(engine),
    cabinetStyle: (upgradeId) => saveHallCabinetStyle(engine, upgradeId),
    openCabinetStyle: () => openHallCabinetStyle(engine),
    vaultStyle: (styleId) => saveHallVaultStyle(engine, styleId),
    put: (cls, n) => cabinetMove(engine, 'put', cls, n),
    take: (cls, n, slot = null) => cabinetMove(engine, 'take', cls, n, slot),
    open: () => openHouse(engine),
    close: () => closeHouse(engine),
    go: (job) => (job ? goHall(engine, job) : hallGoCommand(engine)),
    decorate: () => openDecorate(engine),
    shopAct: (uid, verb) => shopAct(engine, uid, verb),
  };
}

/**
 * The hall demo's QA handles (js/hall-demo.js; tools that take its screenshots): where a drawn thing
 * is on the page, by a door's id, a target's classId or a sprite's label (`where('door_group_hall_room_exit')`,
 * 'hall_bookcase', 'hall_charter_wall', 'group-hall-lot-sign'), and the trips between the hall's places.
 */
function hallDemoQA(engine) {
  const find = (node, label) => {
    if (!node || node.destroyed) return null;
    if (node.label === label) return node;
    for (const c of node.children || []) {
      const hit = find(c, label);
      if (hit) return hit;
    }
    return null;
  };
  return {
    where(label) {
      const target = (engine.interactables || []).find((t) => !t?.sprite?.destroyed && (t?.door?.id === label || t?.classId === label || t?.state?.uid === label));
      const node = (target?.sprite && !target.sprite.destroyed ? target.sprite : null) || find(engine.entityLayer, label) || find(engine.fxLayer, label);
      if (!node) return null;
      const b = node.getBounds();
      // The renderer can draw smaller than the page shows it (game.js render resolution): scale to CSS px.
      const canvas = globalThis.document?.querySelector('canvas');
      const r = canvas?.getBoundingClientRect?.() || { left: 0, top: 0, width: 0 };
      const k = canvas?.width ? (r.width * (Number(canvas.dataset.renderResolution) || 1)) / canvas.width : 1;
      return { x: Math.round(r.left + (b.x + b.width / 2) * k), y: Math.round(r.top + (b.y + b.height * 0.6) * k), w: Math.round(b.width * k), h: Math.round(b.height * k) };
    },
    /** Stand the avatar `dx` px beside a thing found as where() finds it (its world spot). */
    near(label, dx = -170) {
      const t = (engine.interactables || []).find((x) => !x?.sprite?.destroyed && (x?.door?.id === label || x?.classId === label || x?.state?.uid === label));
      const s = t?.sprite;
      if (!s || !globalThis.groddleQA?.placeAvatar) return false;
      return globalThis.groddleQA.placeAvatar(s.x + dx, s.y - 40);
    },
    enterHall: () => enterHall(engine, '692'),
    machineRoom: () => engine.enter?.(machineRoomTsid('692'), { spawnX: ARCH_RETURN.x - 300, spawnY: ARCH_RETURN.y }),
    hallRoom: (from = 'lot') => enterRoom(engine, '692', { from }),
    library: () => enterLibrary(engine, '692'),
    /** Lane hallobby: the Hall Room's three doors as a click takes them (a door's own verb). */
    door: (which) => {
      const cls = { lot: CLASS_LOT_DOOR, machine: CLASS_MACHINE_DOOR, street: CLASS_EXIT }[which];
      const t = (engine.interactables || []).find((x) => x?.classId === cls);
      return t ? groupHallSocialFeature.runVerb(t, '', engine) : false;
    },
    lot: () => engine.enter?.(HALL_STREET_JOBS[692].lot, { spawnX: HALL_STREET_JOBS[692].lotOut.x, spawnY: HALL_STREET_JOBS[692].lotOut.y, bypassFeatureGates: true }),
    /** Screenshots: a piece of furniture in the pack, to place in the room (the demo itself gives nothing). */
    give(cls, n = 1) {
      ensureItem(cls);
      addItem(engine.inv, cls, Number(n) || 1);
      engine.refreshPack?.();
      return countItem(engine.inv, cls);
    },
    state: hallSocialState,
  };
}

/** Tests: reset the module's state. */
export function resetHallSocial() {
  cancelHallDrag();
  clearHallHover();
  unbindHallDragRoot();
  hallDragEngine = null;
  closeCabinetStylePicker();
  clearHallLampTargets();
  hallLampEngine = null;
  hallLampMenu = null;
  closeDecorate();
  last = '';
  bound = null;
  openHalls.clear();
  answers.clear();
  room = null;
  shop = null;
  hallReturnTo = null;
  waiting.clear();
  decorBusy = false;
  machineBonusSaid.clear();
  machineShrineBonusSaid.clear();
  clearMachineSignPlaque();
  machineRoomStreet = null;
}
