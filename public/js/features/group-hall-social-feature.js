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
 *   Anyone buys (hall_sdb_buy, the box's price and stock the site's); a decorator stocks an empty box,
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

import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA, qaHandlesAllowed } from '../qa-gate.js?v=f4e2cd82';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=a765eb41';
import { flipFurniture, furnitureDef, isFurniture, listTextures, moveFurniture, normalizeHomeDecorState, pickUpFurniture, pieceArt, placeFurniture, placedItem, setHomeTexture, pieceScale } from '../home-decor.js?v=a4df433b';
import { textureFromUrl } from '../textures.js?v=f4e1649e';
import { anchorBottomCentre } from '../sprite-feet.js?v=94f0a60e';
import { pickFront } from '../pick.js?v=cef1ef65';
import { TOOL_CONDITION_CATALOG } from '../tools.js?v=a4443966';
import { STORAGE_TEXT, cabinetDef, newOpId, normalizeContents } from '../home-storage.js?v=22de6cb0';
import { stackMaxOf } from '../pack-slots.js?v=be7cf866';
import { openCabinetWindow, openCountDialog, openPickDialog, openPriceDialog, openStoreDialog, closeStorageWindow } from '../ui/storage-windows.js?v=1b35167e';
import { BAND_Z } from '../item-bands.js?v=66a98f62';
import { HALL_MASCOT, floorYAt, hallMascotChoice, hallMascotPose, HALL_STREETS } from '../group-hall-lot.js?v=25fd8b34';
import { daylightState } from '../game-day.js?v=1d62b128';
import { HALL_STREET_JOBS, groupOwningHall, hallLabel, hallOwnerOf, hallStreetJob } from '../group-hall-street.js?v=f386afed';
import {
  HALL_CABINET,
  hallCabinetY,
  hallFixtureBounds,
  hallFixtureSpots,
  moveHallFixture,
  HALL_MACHINE_DOOR,
  ARCH_RETURN,
  hallMachineDoorX,
  hallMachineDoorY,
  HALL_TEXT,
  SHOP_BOXES,
  SHOP_BOX_CLASS,
  decorForSite,
  hallChoices,
  hallClearOfDoors,
  hallDragSnap,
  hallFrontSpot,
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
  lotStreetJob,
  mayDecorate,
  mayEnterHall,
  mayLead,
  normalizeBox,
  openMinutesLeft,
  parseHallPrice,
  roleControls,
  shopBoxLine,
  shopBoxVerbs,
  shopBoxXs,
  shopRefuses,
  cleanOpenings,
  grandOpeningDue,
} from '../group-hall-social.js?v=36deb20d';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';
import { hallRoomJob as machineRoomJob, hallRoomTsid as machineRoomTsid } from '../group-hall-room.js?v=055802d9';
import { hallDemo, hallDemoClient, hallDemoGroups, hallDemoOpen, hallDemoSite, hallLive } from '../hall-demo.js?v=5fdb6859';
import { hallRoomScene, moveGrabOffset } from './homes-feature.js?v=259c76da';
import { HALL_HUT_ART } from '../group-hall-upgrades.js?v=d44ae95e';
import { enterHall, leaveToLot } from './group-hall-street-feature.js?v=aaff7cff';
import { loadStreetData } from '../street-loader.js?v=7ce163c8';
import { LIBRARY_ARRIVE_X, LIBRARY_EXIT, LIBRARY_TEXT, libraryAnnexFor, libraryClearOfDoor, libraryFrontSpot, libraryJob, libraryRoomDecor, libraryTsid } from '../group-hall-library.js?v=7b51b403';
import { HALL_BOOK_PLACES } from '../group-hall-books.js?v=8af351e2';
import { HALL_ARRANGE_TEXT, createHallArrange, fixtureOfTarget } from '../hall-arrange.js?v=a63299f7';
import { ARRANGE_TEXT, loadArrangePrefs } from '../home-arrange.js?v=1d345c4b';
import { FINE_TOUCH_TEACHES, hasFineTouch } from '../nudgery.js?v=b7bb9b40';

export const GROUP_HALL_SOCIAL_FEATURE_ID = 'group-hall-social';

const CLASS_EXIT = 'group_hall_room_exit';
const CLASS_LOT_DOOR = 'group_hall_lot_door';
const CLASS_MACHINE_DOOR = 'group_hall_machine_door';
const CLASS_CABINET = 'group_hall_cabinet';
const CLASS_BOX = 'group_hall_shop_box';
const CLASS_MASCOT = 'group_hall_mascot';
const CLASS_LIB_EXIT = 'group_hall_library_exit';

/**
 * Lane library408: the hall's rooms are the Hall Room (HALLCLUB_<job>) and the Library's reading room
 * (HALLLIB_<job>, js/group-hall-library.js); both are `room` here, the Library's with room.lib set.
 */
const hallRoomJob = (tsid) => clubRoomJob(tsid) || libraryJob(tsid);
const CABINET_CLASS = 'bag_furniture_cabinet';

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

const labelOf = (cls) => ITEM_CATALOG[cls]?.label || furnitureDef(cls)?.label || String(cls || '').replace(/_/g, ' ');
const pluralOf = (cls) => ITEM_CATALOG[cls]?.namePlural || `${labelOf(cls)}s`;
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
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : HALL_TEXT.offline), { status: res.status, code: data?.code || '', data });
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
    price: (gid, uid, price) => call(`${g(gid)}/boxes/${Number(uid)}`, { method: 'PUT', body: { price } }),
    stock: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/stock`, { method: 'POST', body }),
    take: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/take`, { method: 'POST', body }),
    collect: (gid, uid, body) => call(`${g(gid)}/boxes/${Number(uid)}/collect`, { method: 'POST', body }),
    role: (gid, uid, body) => call(`groups/${Number(gid)}/members/${Number(uid)}`, { method: 'PUT', body }),
    upgrade: (gid, key) => call(`${g(gid)}/upgrade`, { method: 'POST', body: { key } }),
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
function applyReceipt(engine, op, gave = {}, got = {}, currants = 0) {
  if (engine.query?.('ledgerReceipt', String(op || ''), engine) === false) return false;
  for (const [cls, n] of Object.entries(gave || {})) removeItem(engine.inv, cls, Math.min(Number(n) || 0, countItem(engine.inv, cls)));
  for (const [cls, n] of Object.entries(got || {})) {
    ensureItem(cls);
    addItem(engine.inv, cls, Number(n) || 0);
  }
  if (currants) {
    engine.pc.currants = Math.max(0, (Number(engine.pc.currants) || 0) + currants);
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
.hall-bar { position: fixed; left: 50%; transform: translateX(-50%); top: calc(var(--safe-t, 0px) + 58px); z-index: var(--z-hud);
  display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-2) var(--sp-4); border-radius: var(--radius-pill, 999px);
  background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-2); font: 700 var(--fs-sm) var(--font-ui); max-width: calc(100vw - 24px); flex-wrap: wrap; justify-content: center; }
html.touch-phone .hall-bar { top: calc(var(--safe-t, 0px) + 88px); padding: var(--sp-1) var(--sp-3); gap: var(--sp-2); }
.hall-bar[hidden] { display: none; }
/* The hall bar steps aside while a window is open (the cabinet, Decorate, People): it sat half over their tops (1660x891) or half under (1440x727). */
body:has(.hst-win, .hall-deco, .sw-shade:not([hidden])) .hall-bar { visibility: hidden; }
.hall-bar b { font-weight: 800; }
.hall-bar .hall-open { color: var(--status-good); }
.hall-bar button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-3); font: inherit; cursor: pointer; }
.hall-card { position: fixed; right: calc(var(--inset-r, 0px) + 16px); top: calc(var(--safe-t, 0px) + 110px); z-index: var(--z-notice); width: min(320px, calc(100vw - 32px));
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
.hall-card p { margin: 0 0 var(--sp-4); }
.hall-card .hall-card-kicker { display: block; margin: 0 0 var(--sp-2); font-size: var(--fs-l); }
.hall-card ul { margin: 0 0 var(--sp-4); padding-left: 1.1rem; }
.hall-card .hall-card-next { margin-bottom: var(--sp-1); font-weight: 700; }
.hall-card div { display: flex; gap: var(--sp-3); justify-content: flex-end; }
.hall-card button, .hall-deco button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-4); font: inherit; cursor: pointer; }
.hall-card button.is-primary, .hall-deco button.is-primary { background: var(--accent); color: var(--text-inverse); border-color: transparent; }
.hall-deco { position: fixed; z-index: var(--z-panel); left: max(var(--sp-4), env(safe-area-inset-left, 0px)); top: calc(max(64px, 9vh) + var(--safe-t, 0px)); width: min(360px, calc(100vw - 24px));
  max-height: calc(100vh - max(64px, 9vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); overflow: auto;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); transition: opacity 120ms ease; }
.hall-deco.is-dragging { opacity: 0.2; pointer-events: none; }
.hall-deco h2 { margin: 0 0 var(--sp-2); font-size: var(--fs-lg); }
.hall-deco .hall-hint { margin: 0 0 var(--sp-3); color: var(--text-muted); }
.hall-deco h3 { margin: var(--sp-4) 0 var(--sp-2); font-size: var(--fs-md); }
.hall-deco ul { list-style: none; margin: 0; padding: 0; }
.hall-deco li { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-1) 0; }
.hall-deco li img { width: 32px; height: 32px; object-fit: contain; }
.hall-deco li span { flex: 1; }
.hall-deco select { max-width: 60%; font: inherit; }
.hall-deco .hall-note { color: var(--text-muted); }
.hall-deco .hall-arrange { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); margin: 0 0 var(--sp-3); }
.hall-deco .hall-arrange button:disabled { opacity: 0.5; cursor: not-allowed; }
.hall-deco .hall-arrange small { flex: 1 0 100%; }
.hall-deco .hall-x { position: absolute; right: var(--sp-4); top: var(--sp-3); border: 0; background: transparent; font-size: var(--fs-xl); }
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
  room = null;
  closeDecorate();
  closeStorageWindow();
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
  else if (inRoom && a?.member) nodes.push(el('span', { class: 'hall-open', 'data-hall-decorate-not': '', title: HALL_TEXT.decorateNot }, HALL_TEXT.decorateNotShort));
  if (a?.member && mayLead(a.role)) {
    nodes.push(left
      ? button(HALL_TEXT.closeHouse, { 'data-hall-close': '' }, () => closeHouse(engine))
      : button(HALL_TEXT.openHouse, { 'data-hall-openhouse': '', title: HALL_TEXT.openHouseTip }, () => confirmOpenHouse(engine)));
  }
  bar.replaceChildren(...nodes);
  bar.hidden = false;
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
  last = `go:${job}`;
  publish(engine);
  // The hall street's own check (members, or anyone while it is open) is group-hall-street-feature's.
  return enterHall(engine, String(job));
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
    items: list.map((c) => ({ cls: c.job, label: `${HALL_TEXT.hallPlace(c.name)}${c.open ? HALL_TEXT.openSuffix : ''}`, icon: HALL_HUT_ART.card, count: HALL_STREET_JOBS[c.job].lotName })),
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
    say(engine, err?.message || HALL_TEXT.offline);
    return false;
  } finally {
    entering = false;
  }
  if (!mayEnterHall({ member: a?.member === true, openUntil: Number(a?.open?.until) || 0 })) {
    say(engine, `The location is the property of ${a?.group?.name || owner.name}, and you are not a member.`);
    last = `room:${job}:refused`;
    publish(engine);
    return false;
  }
  room = { job, group: owner.id, name: String(a?.group?.name || owner.name), decor: hallRoomDecor(a?.decor), rev: Number(a?.rev) || 0, member: a?.member === true, decorate: a?.decorate === true && a?.member === true, role: a?.role || null, cabinet: Array.isArray(a?.cabinet) ? a.cabinet : null, from: ['machine', 'street'].includes(from) ? from : 'lot', front };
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
  if (a?.member !== true || !a?.library) {
    say(engine, LIBRARY_TEXT.members(a?.group?.name || owner.name));
    last = `library:${job}:refused`;
    publish(engine);
    return false;
  }
  room = { job, group: owner.id, name: String(a?.group?.name || owner.name), decor: libraryRoomDecor(a.library.decor), rev: Number(a.library.rev) || 0, member: true, decorate: a?.decorate === true, role: a?.role || null, cabinet: null, from: 'annex', lib: true, front: null };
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
    const spot = libraryFrontSpot({ x: place.x - (Number(data?.bounds?.l) || 0), y: place.y - (Number(data?.bounds?.t) || 0) }, libraryAnnexFor(job, 'built'));
    return spot ? { tsid: hall.tsid, ...spot } : null;
  } catch {
    return null;
  }
}

/** Lane library408: out of the Library by its door, onto the hall street in front of the Annex. */
async function leaveLibrary(engine, { text = '' } = {}) {
  const job = room?.job || libraryJob(engine.streetTsid);
  room = null;
  closeDecorate();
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
  const spots = built.populate(engine);
  room.targets = { exit: spawnLibraryExit(engine, built.groundY) };
  room.pieces = spots?.pieces || [];
  // features/hall-library-feature.js: the bays' books and names, the windows' sky. Lane hallseats: the seats.
  engine.query?.('hallLibraryShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, width: built.width, background: built.background }, engine);
  engine.query?.('hallRoomShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, doorX: LIBRARY_EXIT.x, width: built.width, decor: room.decor, pieces: room.pieces, library: true, decorating: () => Boolean(decorWin) }, engine);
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
  room.norm = normalizeHomeDecorState(room.decor);
  const hall = HALL_STREET_JOBS[room.job];
  const built = hallRoomScene(engine, room.decor);
  // In by the door you came through, in front of it, as you come into a house (hallRoomSpawnX: the right
  // door's x less 80, the left door's plus 80, or beside the middle door).
  const spawnX = Number.isFinite(x) ? Math.max(60, Math.min(built.width - 60, x)) : hallRoomSpawnX(room.from, { doorX: built.doorX, leftDoorX: built.leftDoorX, width: built.width });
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
  // Stage 3 (features/hall-extras-feature.js): the group's vault, and its crest on the Hall Banners (#1129).
  // Lane hallseats: features/seats-feature.js puts Sit on the room's seats from these pieces, for everyone
  // in the room (its name for their subtitle), and holds them while the Decorate window is open.
  engine.query?.('hallRoomShown', { job: room.job, group: room.group, name: room.name, groundY: built.groundY, doorX: built.doorX, width: built.width, decor: room.decor, pieces: room.pieces, decorating: () => Boolean(decorWin) }, engine);
  mascot = hallMascotChoice().on ? spawnMascot(engine, built.groundY, built.doorX) : null;
  // Lane hallfixtures: what Decorate's drag of the vault and the cabinet measures by.
  room.groundY = built.groundY;
  room.width = built.width;
  const fx = hallFixtureSpots(room.decor, built.width);
  engine.setData?.('hallFixtures', `vault:${fx.vault},cabinet:${fx.cabinet}`);
  renderBar(engine);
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
 * with the room's doors behind the furniture and the avatars (HALL_CABINET.z); its click box is its art.
 * Lane hallfixtures: at its default spot, or where Decorate moved it (hallFixtureSpots).
 */
function spawnCabinet(engine, groundY) {
  const art = pieceArt(CABINET_CLASS);
  const spr = new engine.PIXI.Sprite(textureFromUrl(art.path));
  anchorBottomCentre(spr, 'deco');
  const size = furnitureDef(CABINET_CLASS) ? art : null;
  if (size?.w) {
    spr.width = size.w;
    spr.height = size.h;
  } else spr.scale.set(0.5);
  spr.x = hallFixtureSpots(room?.decor).cabinet;
  spr.y = hallCabinetY(groundY);
  spr.zIndex = HALL_CABINET.z;
  spr.label = 'group-hall-cabinet';
  // #1132: its click box is the art as drawn (142 x 187), not a hand-set 90 x 120 that left its upper doors dead.
  engine.entityLayer.addChild(spr);
  return engine.register?.({ classId: CLASS_CABINET, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.cabinet, subtitle: HALL_TEXT.cabinetSub(room?.name), sprite: spr, state: { job: room?.job } }) || null;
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
  room = null;
  closeDecorate();
  closeStorageWindow();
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
  room = null;
  closeDecorate();
  closeStorageWindow();
  last = `lot:${job}`;
  publish(engine);
  engine.playSound?.('DOOR_OPEN');
  return leaveToLot(engine, job);
}

/** I415: through the Hall Room's door into the Community Machine Room, in front of its arched door. */
function toMachineRoom(engine) {
  const job = room?.job || hallRoomJob(engine.streetTsid);
  if (!HALL_STREET_JOBS[job]) return false;
  room = null;
  closeDecorate();
  closeStorageWindow();
  last = `machine:${job}`;
  publish(engine);
  engine.playSound?.('DOOR_OPEN');
  return engine.enter?.(machineRoomTsid(job), { spawnX: ARCH_RETURN.x, spawnY: ARCH_RETURN.y });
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

/** The sprite fixture `fx` is drawn as: the cabinet's (this feature's), the vault's (hall-extras-feature's), or null. */
function hallFixtureView(engine, fx) {
  const spr = fx === 'cabinet' ? room?.targets?.cabinet?.sprite : fx === 'vault' ? engine?.query?.('hallVaultView') : null;
  return spr && !spr.destroyed ? spr : null;
}

/** The fixture under `point` (room px): 'vault', 'cabinet' or ''. Behind every piece (HALL_CABINET.z, HALL_VAULT.z): asked when no piece is. */
function hallFixtureHit(engine, point) {
  if (!room || room.lib || !point || !Number.isFinite(room.groundY)) return '';
  const spots = hallFixtureSpots(room.decor, room.width);
  for (const fx of ['vault', 'cabinet']) {
    if (!hallFixtureView(engine, fx)) continue;
    const b = hallFixtureBounds(fx, spots[fx], room.groundY);
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) return fx;
  }
  return '';
}

/** What a press or a hover over `point` takes: { id, item } for a piece, { id: 'fx:<name>', fx } for a fixture, or null. */
function hallGrabAt(engine, point) {
  const item = hallHit(engine, point);
  if (item) return { id: item.id, item };
  const fx = hallFixtureHit(engine, point);
  return fx ? { id: `${FIXTURE_PREFIX}${fx}`, fx } : null;
}

function canHallDrag(engine) {
  return Boolean(decorWin && room?.decorate && !decorBusy && hallRoomJob(engine?.streetTsid) === room.job && engine?.entityLayer);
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
  if (!view || view.destroyed || !art || !view.parent || !engine?.PIXI) return;
  const { PIXI } = engine;
  const glow = new PIXI.Container();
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
  glow.alpha = 0.95;
  glow.x = view.x;
  glow.y = view.y;
  glow.zIndex = view.zIndex - 0.5;
  glow.eventMode = 'none';
  view.parent.addChild(glow);
  hallHoverGlow = glow;
}

function makeHallGhost(engine, item) {
  const { PIXI } = engine;
  const g = new PIXI.Container();
  g.zIndex = 95;
  const art = pieceArt(item.classTsid, item.upgradeId || '');
  const spr = new PIXI.Sprite(textureFromUrl(art.path));
  spr.anchor.set(0.5, item.slot === 'ceiling' ? 0 : 1);
  const s = pieceScale(item.classTsid, item.upgradeId || '');
  spr.scale.set((item.facingRight === false ? -1 : 1) * s, s);
  spr.alpha = 0.72;
  g.addChild(spr);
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
function fixtureDropX(fx, px, dx) {
  const copy = { ...room.decor, fixtures: { ...(room.decor?.fixtures || {}) } };
  const res = moveHallFixture(copy, fx, Math.round(px + dx));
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
  if (hallDrag?.ghost && !hallDrag.ghost.destroyed) hallDrag.ghost.destroy({ children: true });
  if (hallDrag?.id != null) {
    const box = hallDrag.fx ? hallFixtureView(hallDragEngine, hallDrag.fx) : hallPieceBox(hallDrag.id);
    if (box && !box.destroyed) box.alpha = 1;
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
      hallDrag = { id, fx, ghost: makeFixtureGhost(eng, fx), x: spots[fx] };
      decorWin?.classList?.add('is-dragging');
      const canvas = hallCanvas();
      if (canvas?.style) canvas.style.cursor = 'grabbing';
    }
    const pt = hallWorldPoint(eng, ev) || hallPress.lastPoint;
    if (!pt) return;
    hallPress.lastPoint = pt;
    const x = fixtureDropX(fx, pt.x, dx);
    hallDrag.x = x;
    if (hallDrag.ghost && !hallDrag.ghost.destroyed) hallDrag.ghost.x = x;
    eng.setData?.('hallDrag', `${id}:${x}`);
  };
  const onUp = (ev) => {
    if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
    const wasDragging = hallPress.dragging;
    const cancelled = ev.type === 'pointercancel';
    const pt = !cancelled ? (hallWorldPoint(eng, ev) || hallPress.lastPoint) : null;
    cancelHallDrag();
    if (!wasDragging || cancelled || !pt || !canHallDrag(eng)) return;
    const x = fixtureDropX(fx, pt.x, dx);
    if (x === spots[fx]) return;
    arrangeFor(eng).tracked((s) => moveHallFixture(s, fx, x), [id]);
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
        hallDrag = { id: item.id, item, grab, ghost: makeHallGhost(eng, item), at: null, snap: null };
        decorWin?.classList?.add('is-dragging');
        const canvas = hallCanvas();
        if (canvas?.style) canvas.style.cursor = 'grabbing';
      }
      const pt = hallWorldPoint(eng, ev) || hallPress.lastPoint;
      if (!pt) return;
      hallPress.lastPoint = pt;
      const next = hallDragSnap(hallRoomNorm(), item, pt, grab);
      if (!next) return;
      hallDrag.at = next.at;
      hallDrag.snap = next.snap;
      if (hallDrag.ghost && !hallDrag.ghost.destroyed) {
        hallDrag.ghost.x = next.snap.x;
        hallDrag.ghost.y = next.snap.y;
      }
      eng.setData?.('hallDrag', `${item.id}:${next.snap.x}:${next.snap.y}:${next.snap.plat || next.snap.slot}`);
    };
    const onUp = (ev) => {
      if (!hallPress || ev.pointerId !== hallPress.pointerId) return;
      const wasDragging = hallPress.dragging;
      const cancelled = ev.type === 'pointercancel';
      const pt = !cancelled ? (hallWorldPoint(eng, ev) || hallPress.lastPoint) : null;
      const finalNext = wasDragging && pt ? hallDragSnap(hallRoomNorm(), item, pt, grab) : null;
      cancelHallDrag();
      if (!wasDragging || cancelled || !finalNext || !canHallDrag(eng)) return;
      const { at, snap } = finalNext;
      if (snap.x === item.x && snap.y === item.y && (snap.plat || '') === (item.plat || '') && (snap.on ?? null) === (item.on ?? null)) return;
      arrangeFor(eng).tracked((s) => moveFurniture(s, item.id, { x: at.x, y: at.y }), [item.id]);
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

function closeDecorate() {
  cancelHallDrag();
  clearHallHover();
  confirming = '';
  decorWin?.remove();
  decorWin = null;
  unbindArrangeKeys();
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
    prefs: () => loadArrangePrefs(typeof localStorage === 'undefined' ? null : localStorage),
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
  return el('div', { class: 'hall-arrange', 'data-hall-arrange-row': skill ? 'skill' : 'no-skill' }, undo, redo, el('small', { class: skill ? 'hall-note' : 'hall-note is-greyed' }, line));
}

/** The furniture in your pack (one line a class). */
function packFurniture(engine) {
  return Object.entries(engine.inv || {}).filter(([cls, n]) => n > 0 && isFurniture(cls)).map(([cls, n]) => ({ cls, n })).sort((a, b) => labelOf(a.cls).localeCompare(labelOf(b.cls)));
}

function openDecorate(engine) {
  if (!room?.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  ensureCss();
  closeDecorate();
  // The cabinet's window (or a shop dialog) closes: Decorate opened over it at the same spot (2026-12-09).
  closeStorageWindow();
  decorWin = el('div', { class: 'hall-deco', role: 'dialog', 'aria-label': HALL_TEXT.decorateTitle, 'data-hall-deco': '' });
  document.body.append(decorWin);
  bindHallDrag(engine);
  bindArrangeKeys(engine);
  renderDecorate(engine);
  placeDecorWin(engine);
  return true;
}

/**
 * Lane hallfixtures: the Decorate window stands on the side of the game away from the player, so what they are
 * moving stays in sight (at the room's left end the vault and the cabinet were under it). The window's left
 * edge goes to the game's right edge less its width; on a phone it fills the width either way.
 */
function placeDecorWin(engine) {
  if (!decorWin || hallDrag) return;
  const canvas = hallCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  const at = engine?.player && engine.entityLayer?.toGlobal && engine.PIXI?.Point ? engine.entityLayer.toGlobal(new engine.PIXI.Point(Number(engine.player.x) || 0, Number(engine.player.y) || 0)) : null;
  if (!rect?.width || !at) return;
  const k = rect.width / (engine.camera?.w || 960);
  // A little give around the middle, so a player standing there does not swing it from side to side.
  const sx = at.x * k;
  const right = decorWin.dataset.side === 'right' ? sx < rect.width * 0.6 : sx < rect.width * 0.4;
  const side = right ? 'right' : 'left';
  const w = decorWin.offsetWidth || 360;
  const left = right ? `${Math.max(12, Math.round(rect.left + rect.width - w - 16))}px` : '';
  if (decorWin.dataset.side === side && decorWin.style.left === left) return;
  decorWin.dataset.side = side;
  decorWin.style.left = left;
}

function renderDecorate(engine) {
  if (!decorWin || !room) return;
  const nodes = [el('h2', {}, HALL_TEXT.decorateTitle), el('p', { class: 'hall-hint' }, HALL_TEXT.decorateDragHint)];
  // Lane hallfixtures: the Hall Room's vault and cabinet move too (the Library's reading room has neither).
  if (!room.lib) nodes.push(el('p', { class: 'hall-hint', 'data-hall-fixtures-hint': '' }, HALL_TEXT.decorateFixturesHint(Boolean(hallFixtureView(engine, 'vault')))));
  const x = el('button', { type: 'button', class: 'hall-x', 'aria-label': 'Close' }, '×');
  x.addEventListener('click', closeDecorate);
  nodes.push(x);
  // Lane nudgery2: undo, redo and the nudge line.
  nodes.push(arrangeRow(engine));
  // Furniture in your pack: placed where you stand.
  nodes.push(el('h3', {}, HALL_TEXT.decoratePack));
  const pack = packFurniture(engine);
  if (!pack.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateNone));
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
  nodes.push(el('h3', {}, HALL_TEXT.decorateStore));
  const store = hallStore(room.decor);
  if (!store.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateStoreNone));
  else {
    const ul = el('ul');
    for (const { cls, n } of store) {
      const li = el('li', { 'data-hall-store': cls });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(cls) }), el('span', {}, `${labelOf(cls)} × ${n}`), button(HALL_TEXT.decoratePlace, { 'data-hall-place-store': cls }, () => decorPlaceStored(engine, cls), { primary: true }));
      ul.append(li);
    }
    nodes.push(ul);
  }
  // In the room: nearest first.
  nodes.push(el('h3', {}, HALL_TEXT.decorateRoom));
  const px = Number(engine.player?.x) || 0;
  const placed = [...(hallRoomNorm()?.placed || [])].sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
  if (!placed.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateEmpty));
  else {
    const ul = el('ul');
    for (const row of placed.slice(0, 40)) {
      const li = el('li', { 'data-hall-piece': String(row.id) });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(row.classTsid) }), el('span', {}, labelOf(row.classTsid)),
        button(HALL_TEXT.moveHere, { 'data-hall-move': String(row.id) }, () => arrangeFor(engine).tracked((s) => moveFurniture(s, row.id, { x: Number(engine.player?.x) || row.x, y: row.y, plat: row.plat }), [row.id])),
        button(HALL_TEXT.flip, { 'data-hall-flip': String(row.id) }, () => arrangeFor(engine).tracked((s) => flipFurniture(s, row.id), [row.id])),
        button(HALL_TEXT.pickUp, { 'data-hall-pickup': String(row.id) }, () => decorEdit(engine, (s) => pickUpFurniture(s, row.id), { lifted: row.classTsid })));
      ul.append(li);
    }
    nodes.push(ul);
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

/** Place furniture `cls` from your pack where you stand (or at `at`, with optional y/plat; it is the hall's from then on). */
function decorPlace(engine, cls, at = null) {
  if (!countItem(engine.inv, cls)) return false;
  return decorEdit(engine, (s) => placeFurniture(s, { [cls]: 1 }, cls, hallPlaceAt(engine.player?.x, at), { from: 'pack' }), { placed: cls });
}

/** Place one of the hall's own put-away `cls` where you stand (or at `at`, with optional y/plat). */
function decorPlaceStored(engine, cls, at = null) {
  return decorEdit(engine, (s) => placeFurniture(s, {}, cls, hallPlaceAt(engine.player?.x, at)), { placed: cls });
}

/**
 * One change to the room: made on a copy by the homes' own rule (`fn` answers { ok, msg }), then the
 * site settles it: furniture placed from your pack leaves it once (ledgerReceipt); put away, it goes
 * into the hall's store (the decor's storage), never back to a pack.
 */
async function decorEdit(engine, fn, { placed = '', lifted = '' } = {}) {
  if (!room?.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  if (decorBusy) {
    say(engine, HALL_TEXT.busy, 2400);
    return false;
  }
  const copy = normalizeHomeDecorState(JSON.parse(JSON.stringify(room.decor)));
  // Lane hallfixtures: the vault's and the cabinet's spots go with every change (the homes' state keeps no such key).
  if (!room.lib && room.decor?.fixtures) copy.fixtures = { ...room.decor.fixtures };
  const res = fn(copy);
  if (!res?.ok) {
    if (res?.msg) say(engine, res.msg);
    return false;
  }
  // Lane hallobby: a piece set down on one of the room's three doors stands beside it instead (the
  // Library's one door, lane library408).
  const lib = room.lib === true;
  if (lib) libraryClearOfDoor(copy);
  else hallClearOfDoors(copy);
  const roomDecor = lib ? libraryRoomDecor : hallRoomDecor;
  const op = newOpId('hd');
  decorBusy = true;
  const job = room.job;
  try {
    const a = await siteApi().decor(room.group, { op, rev: room.rev, decor: decorForSite(copy), ...(lib ? { room: 'library' } : {}) });
    applyReceipt(engine, op, a?.gave, a?.got);
    if (!room || room.job !== job || Boolean(room.lib) !== lib) return true;
    room.decor = roomDecor(a?.decor || copy);
    room.rev = Number(a?.rev) || room.rev + 1;
    last = `decor:${room.rev}`;
    if (placed) say(engine, HALL_TEXT.placed(labelOf(placed)), 2400);
    if (lifted) say(engine, HALL_TEXT.pickedUp(labelOf(lifted)), 2400);
    showRoom(engine, { x: Number(engine.player?.x), quiet: true });
  } catch (err) {
    last = `decor:refused:${err?.code || err?.status || ''}`;
    if (err?.status === 409 && err?.data?.decor && room?.job === job && Boolean(room.lib) === lib) {
      room.decor = roomDecor(err.data.decor);
      room.rev = Number(err.data.rev) || room.rev;
      showRoom(engine, { x: Number(engine.player?.x), quiet: true });
      say(engine, HALL_TEXT.stale);
    } else say(engine, err?.message || HALL_TEXT.offline);
  } finally {
    decorBusy = false;
    renderDecorate(engine);
    publish(engine);
  }
  return true;
}

/** Someone changed the room (the server's hall_decor): read it again and redraw it, if newer. */
async function decorChanged(engine, msg) {
  if (!room || String(msg?.job) !== room.job || Number(msg?.rev) <= room.rev) return;
  // Lane library408: the Library's decor is its own (its own rev), told with room 'library'.
  if ((msg?.room === 'library') !== Boolean(room.lib)) return;
  try {
    const a = await loadHall(room.group);
    if (!room) return;
    if (room.lib) {
      if (!a?.library) return;
      room.decor = libraryRoomDecor(a.library.decor);
      room.rev = Number(a.library.rev) || room.rev;
      showRoom(engine, { x: Number(engine.player?.x), quiet: true });
      renderDecorate(engine);
      publish(engine);
      return;
    }
    room.decor = hallRoomDecor(a?.decor);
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
    art: pieceArt(CABINET_CLASS)?.path || '',
    cols: d.cols,
    rowsDisplay: d.rowsDisplay,
    slots,
    item: (cls) => ({ label: labelOf(cls), plural: pluralOf(cls), icon: iconOf(cls), wear: null }),
    stackmax,
    accepts: (cls) => (isTool(cls) ? 'Tools stay out of the group cabinet.' : isFurniture(cls) ? STORAGE_TEXT.cantGoIn : null),
    moveHere: STORAGE_TEXT.moveHere,
    put: ({ cls, count, slot }) => cabinetMove(engine, 'put', cls, count, slot),
    take: (slot, n) => {
      const s = cabWin?.slots?.[slot];
      return s ? cabinetMove(engine, 'take', s.classTsid, n, slot) : 0;
    },
    move: () => false,
    onClose: () => { cabWin = null; },
  });
  cabWin = { handle, slots };
  last = 'cabinet:open';
  publish(engine);
  return true;
}

function cabinetMove(engine, kind, cls, n, slot = null) {
  const c = clientOf(engine);
  if (!room || !c || c.state !== 'online') {
    cabWin?.handle?.note?.(HALL_TEXT.offline, true);
    return 0;
  }
  const count = Math.max(1, Math.floor(Number(n) || 0));
  if (kind === 'put' && countItem(engine.inv, cls) < count) return 0;
  const frame = { group: room.group, op: newOpId('hcab'), kind, class: cls, n: count, slot: Number.isInteger(slot) ? slot : null };
  c.send('hall_cabinet_move', frame);
  cabWin?.handle?.note?.('…');
  return count;
}

function cabinetMoved(engine, msg) {
  if (msg?.status !== 'settled') {
    const text = String(msg?.text || HALL_TEXT.offline);
    if (cabWin) cabWin.handle?.note?.(text, true);
    else say(engine, text);
    last = `cabinet:refused:${msg?.why || ''}`;
    publish(engine);
    return;
  }
  const cls = String(msg.class || '');
  const n = Math.max(0, Math.floor(Number(msg.n) || 0));
  if (cls && n) applyReceipt(engine, msg.op, msg.kind === 'put' ? { [cls]: n } : {}, msg.kind === 'take' ? { [cls]: n } : {});
  if (room && Array.isArray(msg.contents)) room.cabinet = msg.contents;
  if (cabWin && Array.isArray(msg.contents)) {
    cabWin.slots = normalizeContents(CABINET_CLASS, msg.contents, stackmax);
    cabWin.handle?.update?.(cabWin.slots, '');
  }
  last = `cabinet:${msg.kind}:${cls}:${n}`;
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
  shop = { job, group: owner.id, name: String(a?.group?.name || owner.name), decorate: a?.decorate === true && a?.member === true, boxes, views: [], spot };
  drawShop(engine);
  last = `shop:${job}`;
  publish(engine);
  return true;
}

function clearShop() {
  for (const v of shop?.views || []) if (v.box && !v.box.destroyed) v.box.destroy({ children: true });
  shop = null;
}

function drawShop(engine) {
  if (!shop || !engine.PIXI) return;
  for (const v of shop.views) if (v.box && !v.box.destroyed) v.box.destroy({ children: true });
  shop.views = [];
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
    // hallux: the first box carries the shop's sign, so the row reads as the hall's shop from afar.
    if (uid === 1) {
      const sign = new engine.PIXI.Text({ text: `${HALL_TEXT.shopSign(shop.name)}\n${HALL_TEXT.shopSignSub}`, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0xfff6e0, align: 'center', stroke: { color: 0x3a2410, width: 4 } } });
      anchorBottomCentre(sign, 'text');
      sign.y = -(art.h || 90) - 10;
      sign.label = 'group-hall-shop-sign';
      box.addChild(sign);
    }
    if (b.cls) {
      // Inside the glass, as a house's box shows what it holds (homes-feature SDB_ITEM_DY and SDB_BASE_FOOT, 34 px).
      const icon = new engine.PIXI.Sprite(textureFromUrl(iconOf(b.cls)));
      icon.anchor.set(0.5, 0.5);
      icon.width = 34;
      icon.height = 34;
      icon.y = -38;
      icon.alpha = b.stock ? 1 : 0.4;
      box.addChild(icon);
    }
    // #1132: the box as drawn (its art), not a hand-set 60 x 80.
    box._worldHitW = art.w || 60;
    box._worldHitH = art.h || 80;
    engine.entityLayer.addChild(box);
    const whose = shopBoxLine(b);
    const subtitle = b.selling ? `${labelOf(b.cls)} · ${HALL_TEXT.buyTip(b.price)}${whose ? ` · ${whose}` : ''}` : b.cls ? `${labelOf(b.cls)} × ${b.stock}${whose ? ` · ${whose}` : ''}` : HALL_TEXT.shopEmpty;
    const target = engine.register?.({ classId: CLASS_BOX, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.shopBox, subtitle: `${HALL_TEXT.shopBoxSub(shop.name)} · ${subtitle}`, sprite: box, state: { uid, job: shop.job } });
    shop.views.push({ uid, box, target });
  }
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
  win.handle = openStoreDialog({
    title: HALL_TEXT.shopBox,
    sub: HALL_TEXT.shopBoxSub(shop.name),
    item: { label: labelOf(b.cls), plural: pluralOf(b.cls), icon: iconOf(b.cls), cost: b.price, count: b.stock },
    have: () => countItem(engine.inv, b.cls),
    max: () => Math.max(0, Math.min(b.stock, Math.floor((Number(engine.pc?.currants) || 0) / Math.max(1, b.price)))),
    text: STORAGE_TEXT,
    onBuy: (n) => new Promise((resolve) => {
      const op = newOpId('hsdb');
      waiting.set(op, resolve);
      c.send('hall_sdb_buy', { group: shop.group, uid: b.uid, op, count: n, price: b.price });
      setTimeout(() => { if (waiting.has(op)) { waiting.delete(op); resolve(HALL_TEXT.offline); } }, 15000);
    }),
    onClose: () => { if (storeWin === win) storeWin = null; },
  });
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
  if (cls && n) applyReceipt(engine, op, {}, { [cls]: n }, -total);
  say(engine, HALL_TEXT.bought(n, n === 1 ? labelOf(cls) : pluralOf(cls), total), 4200);
  const b = shopBox(msg.uid);
  if (b) {
    b.stock = Math.max(0, Number(msg.stock) || 0);
    b.selling = Boolean(b.stock && b.price);
    drawShop(engine);
    if (storeWin && storeWin.uid === b.uid) storeWin.handle?.update?.({ count: b.stock });
  }
  last = `buy:${cls}:${n}`;
  publish(engine);
  if (resolve) resolve('');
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
  if (verb === 'hall_stock') {
    const items = Object.entries(engine.inv || {})
      .filter(([cls, n]) => n > 0 && ITEM_CATALOG[cls] && !isTool(cls) && !isFurniture(cls) && !shopRefuses(cls) && (!b.cls || cls === b.cls))
      .map(([cls, n]) => ({ cls, label: labelOf(cls), icon: iconOf(cls), count: n }))
      .sort((p, q) => p.label.localeCompare(q.label));
    if (!items.length) {
      say(engine, HALL_TEXT.shopNothing);
      return false;
    }
    const stock = (cls) => openCountDialog({
      title: `How many ${pluralOf(cls)}?`, icon: iconOf(cls), label: labelOf(cls), max: countItem(engine.inv, cls), kind: 'storageDeposit', verb: HALL_TEXT.stock,
      onOk: async (n) => {
        const op = newOpId('hb');
        try {
          const a = await siteApi().stock(gid, uid, { op, class: cls, n });
          applyReceipt(engine, op, { [cls]: Number(a?.n) || n }, {});
          last = `stock:${uid}:${cls}:${a?.n}`;
        } catch (err) {
          say(engine, err?.message || HALL_TEXT.offline);
        }
        await after();
      },
    });
    if (items.length === 1) stock(items[0].cls);
    else openPickDialog({ title: HALL_TEXT.stockTip, items, onPick: stock });
    return true;
  }
  if (verb === 'hall_price') {
    openPriceDialog({
      title: HALL_TEXT.priceVerb,
      single: HALL_TEXT.pricePer(labelOf(b.cls)),
      qty: `${labelOf(b.cls)} × ${b.stock}`,
      value: b.price || 1,
      help: HALL_TEXT.priceHelp,
      onSet: async (text) => {
        const price = parseHallPrice(text);
        if (price === null) return 'Name a price of 0 to 9999999 currants.';
        try {
          await siteApi().price(gid, uid, price);
          last = `price:${uid}:${price}`;
        } catch (err) {
          return err?.message || HALL_TEXT.offline;
        }
        await after();
        return '';
      },
    });
    return true;
  }
  if (verb === 'hall_take') {
    openCountDialog({
      title: `How many ${pluralOf(b.cls)}?`, icon: iconOf(b.cls), label: labelOf(b.cls), max: b.stock, kind: 'storageRemove', verb: HALL_TEXT.takeOut,
      onOk: async (n) => {
        const op = newOpId('hb');
        try {
          const a = await siteApi().take(gid, uid, { op, n });
          applyReceipt(engine, op, {}, { [b.cls]: Number(a?.n) || n });
          last = `take:${uid}:${a?.n}`;
        } catch (err) {
          say(engine, err?.message || HALL_TEXT.offline);
        }
        await after();
      },
    });
    return true;
  }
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
/* QA (solo screenshots): &hallsocialdemo=street|lot|room|decorate      */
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
  } else if ((want === 'room' || want === 'decorate') && engine.player) {
    room = { job, group: 1, name: owner.name, decor: hallRoomDecor({ ...DEMO_DECOR, wall: 'creamy_stripes', floor: 'woodpanel' }), rev: 1, member: true, decorate: true, role: 'admin', cabinet: [{ classTsid: 'cherry', count: 12 }] };
    answers.set(1, { member: true, role: 'admin', decorate: true });
    showRoom(engine, { x: 600 });
    demoDone = `${want}:${engine.streetTsid}`;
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
  // Lane library408: &hallstart=library&halllib=built goes into the Library from the hall street, once its
  // project row says it is built.
  if (d?.start === 'library' && d.library === 'built') {
    if (!hallStreetJob(engine.streetTsid) || libraryState(engine, '692') !== 'built') return;
    hallDemoDone = true;
    enterLibrary(engine, '692');
    return;
  }
  if (d?.start !== 'room') {
    hallDemoDone = true;
    return;
  }
  if (!lotStreetJob(engine.streetTsid)) return;
  hallDemoDone = true;
  enterRoom(engine, hallDemo() ? '692' : '', { from: 'lot' });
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

export const groupHallSocialFeature = {
  id: GROUP_HALL_SOCIAL_FEATURE_ID,

  onStreetEnter(street, engine) {
    shop = null;
    shopTry = 0;
    if (!mp(engine)) return;
    const tsid = street?.tsid || engine.streetTsid;
    if (!hallRoomJob(tsid)) {
      room = null;
      closeDecorate();
    }
    // hallux: the machine room's "+5% bonus" sign in words, once a visit.
    if (machineRoomJob(tsid) && !machineBonusSaid.has(tsid)) {
      machineBonusSaid.add(tsid);
      engine.pushActivity?.(HALL_TEXT.machineBonus);
      say(engine, HALL_TEXT.machineBonus, 3600);
    }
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

  onStreetClear() {
    cancelHallDrag();
    clearHallHover();
    if (shop) shop.views = [];
    shop = null;
    mascot = null;
  },

  onTick(dtMs, now, engine) {
    if (mascot) tickMascot(engine, mascot, performance.now());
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
    if (target.classId === CLASS_CABINET) {
      const ok = Boolean(room?.member);
      return [{ id: 'hall_cabinet_open', label: HALL_TEXT.openCabinet, enabled: ok && on, reason: ok ? (on ? '' : HALL_TEXT.offline) : HALL_TEXT.cabinetVisitor, tooltip: HALL_TEXT.cabinetSub(room?.name), durationMs: 0, primary: true }];
    }
    if (target.classId === CLASS_BOX) {
      const b = shopBox(target.state?.uid);
      const verbs = shopBoxVerbs(b, { decorate: shop?.decorate === true, online: on }).map((v) => ({ ...v, durationMs: 0 }));
      // hallux: an empty box offers no Buy, only its (disabled) "Nothing for sale yet".
      return verbs.length ? verbs : [{ id: 'hall_none', label: HALL_TEXT.shopEmptyVerb, enabled: false, reason: HALL_TEXT.shopEmpty, tooltip: HALL_TEXT.shopEmpty, durationMs: 0 }];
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
    if (target.classId === CLASS_CABINET) return openCabinet(engine);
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
    return { openings: [...openings] };
  },

  restore(slice) {
    openings = new Set(cleanOpenings(slice?.openings));
  },

  /** The hall demo's group list (js/hall-demo.js): groups-feature answers only online. */
  myGroupList(engine) {
    return demoPage(engine) ? hallDemoGroups() : null;
  },

  myGroupIds(engine) {
    return demoPage(engine) ? hallDemoGroups().map((g) => g.id) : null;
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

  /** Menu > Groups: an officer's chip, who decorates, and what you may change about them (features/groups-feature.js). */
  /** Stage 3 (features/hall-extras-feature.js): the lot's shop box `uid` and its group, or null. */
  hallShopBox(uid) {
    const box = shopBox(uid);
    return box && shop ? { box, group: shop.group, job: shop.job } : null;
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
  return { last, room: room ? { job: room.job, group: room.group, rev: room.rev, library: Boolean(room.lib), pieces: placed.length, placed: placed.map((p) => ({ id: p.id, classTsid: p.classTsid, x: p.x, y: p.y, plat: p.plat || '' })), banners: placed.filter((p) => p.classTsid === 'hall_furniture_banner').map((p) => p.x), member: room.member, decorate: room.decorate, wall: room.decor?.wall, floor: room.decor?.floor, fixtures: room.lib ? null : hallFixtureSpots(room.decor, room.width) } : null, shop: shop ? { job: shop.job, group: shop.group, decorate: shop.decorate, boxes: [...shop.boxes.values()] } : null, open: [...openHalls.values()] };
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
    move: (id, at) => decorEdit(engine, (s) => moveFurniture(s, id, at)),
    // Lane hallfixtures: the drag's own save, for QA and tests ('vault' or 'cabinet', room x).
    moveFixture: (fx, x) => decorEdit(engine, (s) => moveHallFixture(s, fx, x)),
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
    pickUp: (id) => decorEdit(engine, (s) => (placedItem(s, id) ? pickUpFurniture(s, id) : { ok: false })),
    cabinet: () => openCabinet(engine),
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
      const target = (engine.interactables || []).find((t) => t?.door?.id === label || t?.classId === label || t?.state?.uid === label);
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
      const t = (engine.interactables || []).find((x) => x?.door?.id === label || x?.classId === label || x?.state?.uid === label);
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
  closeDecorate();
  last = '';
  bound = null;
  openHalls.clear();
  answers.clear();
  room = null;
  shop = null;
  waiting.clear();
  decorBusy = false;
}
