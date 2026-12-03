/**
 * A group hall's social side, online (lane hallsocial1203, Austin 2026-12-02; the rules and words are
 * js/group-hall-social.js, the inventions entry group-hall-social). Multiplayer only, as the halls
 * are (G331); solo nothing here draws or runs.
 *
 * - The hall's room (HALLCLUB_<job>): a wooden door in the tree on the hall's lower path leads into
 *   it. It is drawn as a house room from the hall's decor (homes-feature hallRoomScene) and the group
 *   decorates it together: the Decorate window places furniture from your pack where you stand,
 *   moves, flips and picks up what is there, and papers the walls, floor and ceiling with the homes'
 *   swatches (home-decor.js does each change, so it follows the house's rules). Each change is the
 *   site's to settle (PUT groddle/v1/halls/{group}/decor): what leaves your pack leaves your ledger,
 *   what you pick up comes back to it, once (ledgerReceipt), and everyone in the room sees the new
 *   room (the realtime server's hall_decor). Only members the founder and officers let decorate may.
 * - The group cabinet in the room: any member puts in and takes out (the realtime server checks you
 *   stand in the room, the site moves the things: hall_cabinet_move), and the group's chat reads who
 *   moved what.
 * - The members' shop: four Storage Display Boxes in front of the hall's lot on its public street.
 *   Anyone buys (hall_sdb_buy, the box's price and stock the site's); decorators stock, price, take
 *   back and collect the currants (the site's routes).
 * - The open house: the administrator or an officer opens the hall to everyone for an hour (the bar
 *   on the hall's street and in its room); Global chat is told at most every three hours, every
 *   player online gets a card to go there, and the bar shows the time left. Visitors walk the
 *   street and the room, never the cabinet or the decorating.
 * - Go to my hall: query hallPlaces (the Home window's places, game.js) and hallGo (/hall): Teleport
 *   home's rules (free, no cooldown, engine.homeTripBlock), a picker when you are in several groups
 *   with halls, the open halls listed too.
 *
 * QA: window.groddleHallSocial: state(), enterRoom(job), place(cls), texture(kind, key), cabinet(),
 * put(cls, n), take(slot, n), open(), close(), go(job). Canvas data hallSocial (room:<job> |
 * street:<job> | lot:<job> | ''), hallSocialLast, hallSocialOpen (job:minutes;...), hallShop
 * (uid:class:stock:price;...), hallDecor (rev:pieces).
 */

import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA, qaHandlesAllowed } from '../qa-gate.js?v=f4e2cd82';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=3be7988a';
import { flipFurniture, furnitureDef, isFurniture, listTextures, moveFurniture, normalizeHomeDecorState, pickUpFurniture, pieceArt, placeFurniture, placedItem, setHomeTexture } from '../home-decor.js?v=3d146f55';
import { textureFromUrl } from '../textures.js?v=8d7a8f4e';
import { anchorBottomCentre } from '../sprite-feet.js?v=46171094';
import { TOOL_CONDITION_CATALOG } from '../tools.js?v=566a4559';
import { STORAGE_TEXT, cabinetDef, newOpId, normalizeContents } from '../home-storage.js?v=4d693678';
import { stackMaxOf } from '../pack-slots.js?v=eece6ee3';
import { openCabinetWindow, openCountDialog, openPickDialog, openPriceDialog, openStoreDialog, closeStorageWindow } from '../ui/storage-windows.js?v=84e73e21';
import { BAND_Z } from '../item-bands.js?v=66a98f62';
import { floorYAt } from '../group-hall-lot.js?v=6105c82c';
import { HALL_STREET_JOBS, hallLabel, hallStreetJob } from '../group-hall-street.js?v=56149591';
import {
  HALL_ROOM,
  HALL_ROOM_DOORS,
  HALL_ROOM_DOOR_ART,
  HALL_TEXT,
  SHOP_BOXES,
  SHOP_BOX_CLASS,
  decorForSite,
  hallChoices,
  hallRoomDecor,
  hallRoomJob,
  hallRoomTsid,
  hallSocialJob,
  lotStreetJob,
  mayDecorate,
  mayEnterHall,
  mayLead,
  normalizeBox,
  openMinutesLeft,
  parseHallPrice,
  roleControls,
  shopBoxVerbs,
  shopBoxXs,
} from '../group-hall-social.js?v=83ab42ed';
import { hallRoomScene } from './homes-feature.js?v=167e6ab0';
import { drawTowerExit } from './home-tower-feature.js?v=3dcc26b7';
import { enterHall } from './group-hall-street-feature.js?v=58ff941e';

export const GROUP_HALL_SOCIAL_FEATURE_ID = 'group-hall-social';

const CLASS_DOOR = 'group_hall_room_door';
const CLASS_EXIT = 'group_hall_room_exit';
const CLASS_CABINET = 'group_hall_cabinet';
const CLASS_BOX = 'group_hall_shop_box';
const CABINET_CLASS = 'bag_furniture_cabinet';

const mp = (engine) => engine?.mode === 'multiplayer';
const clientOf = (engine) => (mp(engine) ? engine.query?.('realtimeClient') || null : null);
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
/** The hall street's door target. */
let door = null;
/** Ops waiting on the realtime server's answer: op -> resolve(text). */
const waiting = new Map();
let decorBusy = false;
let decorWin = null;
let bar = null;
let card = null;

function publish(engine) {
  const job = hallRoomJob(engine?.streetTsid);
  const here = job ? `room:${job}` : hallStreetJob(engine?.streetTsid) ? `street:${hallStreetJob(engine.streetTsid)}` : shop ? `lot:${shop.job}` : '';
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
  };
}
let site = null;
const siteApi = () => (site ||= createSite());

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

const myGroups = (engine) => engine?.query?.('myGroupList', engine) || [];

/** The group that owns hall `job`: yours from the site's list, the server's hall row, or the open house's. */
function ownerOf(engine, job) {
  const mine = myGroups(engine).find((g) => String(g?.hall?.job || '') === String(job));
  if (mine) return { id: Number(mine.id), name: String(mine.name || ''), mine };
  const row = engine?.query?.('groupHallOwner', job);
  if (row?.group?.id) return { id: Number(row.group.id), name: String(row.group.name || ''), mine: null };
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
/* The hall's street: the door to its room, the bar                    */
/* ------------------------------------------------------------------ */

function spawnDoor(engine, job) {
  const door0 = HALL_ROOM_DOORS[job];
  if (!door0 || !engine.PIXI) return;
  // The door's place is the street's world px; the street is drawn from its bounds' top left (screen px).
  const b = engine.street?.bounds || { l: -3000, t: -1000 };
  const at = { x: door0.x - b.l, nearY: door0.nearY - b.t };
  const y = floorYAt(engine.platforms, at.x, at.nearY);
  const spr = new engine.PIXI.Sprite(textureFromUrl(`assets/decos/groddle/${HALL_ROOM_DOOR_ART.sprite}.png`));
  anchorBottomCentre(spr, 'deco');
  spr.width = HALL_ROOM_DOOR_ART.w;
  spr.height = HALL_ROOM_DOOR_ART.h;
  spr.x = at.x;
  // Set a little back from the walk line, into the tree's roots.
  spr.y = y - 20;
  // Door dressing stays under the items (item-bands.js: under 10).
  spr.zIndex = 8;
  spr.label = 'group-hall-room-door';
  spr._worldHitW = HALL_ROOM_DOOR_ART.w + 10;
  spr._worldHitH = HALL_ROOM_DOOR_ART.h;
  engine.entityLayer.addChild(spr);
  door = engine.register?.({ classId: CLASS_DOOR, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.roomDoor, subtitle: HALL_TEXT.roomDoorTip, sprite: spr, state: { job } }) || null;
}

const CSS = `
.hall-bar { position: fixed; left: 50%; transform: translateX(-50%); top: calc(var(--safe-t, 0px) + 58px); z-index: var(--z-hud);
  display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-2) var(--sp-4); border-radius: var(--radius-pill, 999px);
  background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-2); font: 700 var(--fs-sm) var(--font-ui); max-width: calc(100vw - 24px); flex-wrap: wrap; justify-content: center; }
.hall-bar[hidden] { display: none; }
.hall-bar b { font-weight: 800; }
.hall-bar .hall-open { color: var(--status-good); }
.hall-bar button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-3); font: inherit; cursor: pointer; }
.hall-card { position: fixed; right: calc(var(--inset-r, 0px) + 16px); top: calc(var(--safe-t, 0px) + 110px); z-index: var(--z-notice); width: min(320px, calc(100vw - 32px));
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
.hall-card p { margin: 0 0 var(--sp-4); }
.hall-card div { display: flex; gap: var(--sp-3); justify-content: flex-end; }
.hall-card button, .hall-deco button { border: 1px solid var(--border); background: var(--surface-parchment); color: var(--text); border-radius: var(--radius-md); padding: var(--sp-1) var(--sp-4); font: inherit; cursor: pointer; }
.hall-card button.is-primary, .hall-deco button.is-primary { background: var(--accent); color: var(--text-inverse); border-color: transparent; }
.hall-deco { position: fixed; z-index: var(--z-panel); left: 50%; transform: translateX(-50%); top: calc(max(64px, 9vh) + var(--safe-t, 0px)); width: min(420px, calc(100vw - 24px));
  max-height: calc(100vh - max(64px, 9vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); overflow: auto;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3); padding: var(--sp-5) var(--sp-6); font: 600 var(--fs-sm) var(--font-ui); }
.hall-deco h2 { margin: 0 0 var(--sp-3); font-size: var(--fs-lg); }
.hall-deco h3 { margin: var(--sp-4) 0 var(--sp-2); font-size: var(--fs-md); }
.hall-deco ul { list-style: none; margin: 0; padding: 0; }
.hall-deco li { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-1) 0; }
.hall-deco li img { width: 32px; height: 32px; object-fit: contain; }
.hall-deco li span { flex: 1; }
.hall-deco select { max-width: 60%; font: inherit; }
.hall-deco .hall-note { color: var(--text-muted); }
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

/** The bar over a hall's street and room: whose hall, the open house's time, and what you may do here. */
function renderBar(engine) {
  if (typeof document === 'undefined') return;
  const job = hallRoomJob(engine.streetTsid) || hallSocialJob(hallStreetJob(engine.streetTsid));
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
  if (a?.member && mayLead(a.role)) {
    nodes.push(left
      ? button(HALL_TEXT.closeHouse, { 'data-hall-close': '' }, () => closeHouse(engine))
      : button(HALL_TEXT.openHouse, { 'data-hall-openhouse': '', title: HALL_TEXT.openHouseTip }, () => openHouse(engine)));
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
    items: list.map((c) => ({ cls: c.job, label: `${HALL_TEXT.hallPlace(c.name)}${c.open ? HALL_TEXT.openSuffix : ''}`, icon: 'assets/decos/groddle/community_machine_room_ext.png', count: HALL_STREET_JOBS[c.job].lotName })),
    onPick: (job) => goHall(engine, job),
  });
  return true;
}

/* ------------------------------------------------------------------ */
/* The room                                                            */
/* ------------------------------------------------------------------ */

/** Into the hall's room from its door (members, or anyone while it is open). */
async function enterRoom(engine, job, { x = null } = {}) {
  const hall = HALL_STREET_JOBS[job];
  const owner = ownerOf(engine, job);
  if (!hall || !owner) return false;
  let a;
  try {
    a = await loadHall(owner.id);
  } catch (err) {
    say(engine, err?.message || HALL_TEXT.offline);
    return false;
  }
  if (!mayEnterHall({ member: a?.member === true, openUntil: Number(a?.open?.until) || 0 })) {
    say(engine, `The location is the property of ${a?.group?.name || owner.name}, and you are not a member.`);
    last = `room:${job}:refused`;
    publish(engine);
    return false;
  }
  room = { job, group: owner.id, name: String(a?.group?.name || owner.name), decor: hallRoomDecor(a?.decor), rev: Number(a?.rev) || 0, member: a?.member === true, decorate: a?.decorate === true && a?.member === true, role: a?.role || null, cabinet: Array.isArray(a?.cabinet) ? a.cabinet : null };
  showRoom(engine, { x, quiet: false });
  last = `room:${job}`;
  publish(engine);
  return true;
}

/** Draw the room as `room` holds it (again in place after a change, `quiet`). */
function showRoom(engine, { x = null, quiet = false } = {}) {
  if (!room) return;
  const hall = HALL_STREET_JOBS[room.job];
  const built = hallRoomScene(engine, room.decor);
  const at = HALL_ROOM_DOORS[room.job];
  const spawnX = Number.isFinite(x) ? Math.max(60, Math.min(built.width - 60, x)) : HALL_ROOM.arriveX;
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
    // Out by the room's door: in front of the tree's door on the hall's street (screen space).
    returnTo: { tsid: hall.tsid, x: at.x + 3000 + 40, y: at.nearY + 1000 },
    keepWindows: quiet,
  });
  const spots = built.populate(engine);
  const exit = drawTowerExit(engine, { doorX: HALL_ROOM.exitX, groundY: built.groundY });
  room.targets = {
    exit: engine.register?.({ classId: CLASS_EXIT, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.leave, subtitle: HALL_TEXT.leaveTip, sprite: exit, state: { job: room.job } }),
    cabinet: spawnCabinet(engine, built.groundY),
  };
  room.pieces = spots?.pieces || [];
  renderBar(engine);
}

function spawnCabinet(engine, groundY) {
  const art = pieceArt(CABINET_CLASS);
  const spr = new engine.PIXI.Sprite(textureFromUrl(art.path));
  anchorBottomCentre(spr, 'deco');
  const size = furnitureDef(CABINET_CLASS) ? art : null;
  if (size?.w) {
    spr.width = size.w;
    spr.height = size.h;
  } else spr.scale.set(0.5);
  spr.x = HALL_ROOM.cabinetX;
  spr.y = groundY;
  spr.zIndex = 5;
  spr.label = 'group-hall-cabinet';
  spr._worldHitW = 90;
  spr._worldHitH = 120;
  engine.entityLayer.addChild(spr);
  return engine.register?.({ classId: CLASS_CABINET, featureId: GROUP_HALL_SOCIAL_FEATURE_ID, label: HALL_TEXT.cabinet, subtitle: HALL_TEXT.cabinetSub(room?.name), sprite: spr, state: { job: room?.job } }) || null;
}

async function leaveRoom(engine, { toLot = false, text = '' } = {}) {
  const job = room?.job || hallRoomJob(engine.streetTsid);
  const hall = HALL_STREET_JOBS[job];
  room = null;
  closeDecorate();
  closeStorageWindow();
  if (text) say(engine, text, 4200);
  if (!hall) return false;
  const at = HALL_ROOM_DOORS[job];
  last = `left:${job}`;
  publish(engine);
  if (toLot) return engine.enter?.(hall.lot, { spawnX: hall.lotOut.x, spawnY: hall.lotOut.y, bypassFeatureGates: true });
  return engine.enter?.(hall.tsid, { spawnX: at.x + 3000 + 40, spawnY: at.nearY + 1000 });
}

/* ------------------------------------------------------------------ */
/* Decorating                                                          */
/* ------------------------------------------------------------------ */

function closeDecorate() {
  decorWin?.remove();
  decorWin = null;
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
  decorWin = el('div', { class: 'hall-deco', role: 'dialog', 'aria-label': HALL_TEXT.decorateTitle, 'data-hall-deco': '' });
  document.body.append(decorWin);
  renderDecorate(engine);
  return true;
}

function renderDecorate(engine) {
  if (!decorWin || !room) return;
  const nodes = [el('h2', {}, HALL_TEXT.decorateTitle)];
  const x = el('button', { type: 'button', class: 'hall-x', 'aria-label': 'Close' }, '×');
  x.addEventListener('click', closeDecorate);
  nodes.push(x);
  // Furniture in your pack: placed where you stand.
  nodes.push(el('h3', {}, HALL_TEXT.decoratePack));
  const pack = packFurniture(engine);
  if (!pack.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateNone));
  else {
    const ul = el('ul');
    for (const { cls, n } of pack) {
      const li = el('li', { 'data-hall-pack': cls });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(cls) }), el('span', {}, `${labelOf(cls)} × ${n}`), button(HALL_TEXT.decoratePlace, { 'data-hall-place': cls }, () => decorPlace(engine, cls), { primary: true }));
      ul.append(li);
    }
    nodes.push(ul);
  }
  // In the room: nearest first.
  nodes.push(el('h3', {}, HALL_TEXT.decorateRoom));
  const px = Number(engine.player?.x) || 0;
  const placed = [...(room.decor.placed || [])].sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
  if (!placed.length) nodes.push(el('p', { class: 'hall-note' }, HALL_TEXT.decorateEmpty));
  else {
    const ul = el('ul');
    for (const row of placed.slice(0, 40)) {
      const li = el('li', { 'data-hall-piece': String(row.id) });
      li.append(Object.assign(el('img', { alt: '' }), { src: iconOf(row.classTsid) }), el('span', {}, labelOf(row.classTsid)),
        button(HALL_TEXT.moveHere, { 'data-hall-move': String(row.id) }, () => decorEdit(engine, (s) => moveFurniture(s, row.id, { x: Number(engine.player?.x) || row.x }))),
        button(HALL_TEXT.flip, { 'data-hall-flip': String(row.id) }, () => decorEdit(engine, (s) => flipFurniture(s, row.id))),
        button(HALL_TEXT.pickUp, { 'data-hall-pickup': String(row.id) }, () => decorEdit(engine, (s) => pickUpFurniture(s, row.id))));
      ul.append(li);
    }
    nodes.push(ul);
  }
  // Walls, floor and ceiling: the homes' swatches.
  nodes.push(el('h3', {}, HALL_TEXT.decorateWalls));
  const ul = el('ul');
  for (const kind of ['wall', 'floor', 'ceiling']) {
    const li = el('li', { 'data-hall-kind': kind });
    const sel = el('select', { 'aria-label': kind, 'data-hall-swatch': kind });
    for (const t of listTextures(kind)) {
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

/** Place furniture `cls` from your pack where you stand. */
function decorPlace(engine, cls) {
  if (!countItem(engine.inv, cls)) return false;
  return decorEdit(engine, (s) => placeFurniture(s, { [cls]: 1 }, cls, { x: Number(engine.player?.x) || HALL_ROOM.arriveX }, { from: 'pack' }), { placed: cls });
}

/**
 * One change to the room: made on a copy by the homes' own rule (`fn` answers { ok, msg }), then the
 * site settles it: furniture placed leaves your pack, picked up comes into it, once (ledgerReceipt).
 */
async function decorEdit(engine, fn, { placed = '' } = {}) {
  if (!room?.decorate) {
    say(engine, HALL_TEXT.decorateNot);
    return false;
  }
  if (decorBusy) {
    say(engine, HALL_TEXT.busy, 2400);
    return false;
  }
  const copy = normalizeHomeDecorState(JSON.parse(JSON.stringify(room.decor)));
  const res = fn(copy);
  if (!res?.ok) {
    if (res?.msg) say(engine, res.msg);
    return false;
  }
  const op = newOpId('hd');
  decorBusy = true;
  const job = room.job;
  try {
    const a = await siteApi().decor(room.group, { op, rev: room.rev, decor: decorForSite(copy) });
    applyReceipt(engine, op, a?.gave, a?.got);
    if (!room || room.job !== job) return true;
    room.decor = hallRoomDecor(a?.decor || copy);
    room.rev = Number(a?.rev) || room.rev + 1;
    last = `decor:${room.rev}`;
    if (placed) say(engine, HALL_TEXT.placed(labelOf(placed)), 2400);
    for (const [cls] of Object.entries(a?.got || {})) say(engine, HALL_TEXT.pickedUp(labelOf(cls)), 2400);
    showRoom(engine, { x: Number(engine.player?.x), quiet: true });
  } catch (err) {
    last = `decor:refused:${err?.code || err?.status || ''}`;
    if (err?.status === 409 && err?.data?.decor && room?.job === job) {
      room.decor = hallRoomDecor(err.data.decor);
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
  try {
    const a = await loadHall(room.group);
    if (!room) return;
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
  const handle = openCabinetWindow({
    title: HALL_TEXT.cabinet,
    sub: HALL_TEXT.cabinetSub(room.name),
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
  const xs = shopBoxXs(shop.spot, shop.spot.side || 1);
  const art = pieceArt(SHOP_BOX_CLASS);
  for (let uid = 1; uid <= SHOP_BOXES; uid++) {
    const b = shop.boxes.get(uid);
    const x = xs[uid - 1];
    const y = floorYAt(engine.platforms, x, shop.spot.y);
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
      icon.width = 34;
      icon.height = 34;
      icon.y = -38;
      icon.alpha = b.stock ? 1 : 0.4;
      box.addChild(icon);
    }
    box._worldHitW = 60;
    box._worldHitH = 80;
    engine.entityLayer.addChild(box);
    const subtitle = b.selling ? `${labelOf(b.cls)} · ${HALL_TEXT.buyTip(b.price)}` : b.cls ? `${labelOf(b.cls)} × ${b.stock}` : HALL_TEXT.shopEmpty;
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
  openStoreDialog({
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
  });
  return true;
}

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
      .filter(([cls, n]) => n > 0 && ITEM_CATALOG[cls] && !isTool(cls) && !isFurniture(cls) && (!b.cls || cls === b.cls))
      .map(([cls, n]) => ({ cls, label: labelOf(cls), icon: iconOf(cls), count: n }))
      .sort((p, q) => p.label.localeCompare(q.label));
    if (!items.length) {
      say(engine, STORAGE_TEXT.nothingFits || "You don't have anything that fits in this box.");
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
    if (code !== 'hall_members') return;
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
    spawnDoor(engine, hallStreetJob(engine.streetTsid));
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

export const groupHallSocialFeature = {
  id: GROUP_HALL_SOCIAL_FEATURE_ID,

  onStreetEnter(street, engine) {
    door = null;
    shop = null;
    shopTry = 0;
    if (!mp(engine)) return;
    const tsid = street?.tsid || engine.streetTsid;
    if (!hallRoomJob(tsid)) {
      room = null;
      closeDecorate();
    }
    const job = hallSocialJob(hallStreetJob(tsid));
    if (job) spawnDoor(engine, job);
    renderBar(engine);
    publish(engine);
  },

  onStreetClear() {
    door = null;
    if (shop) shop.views = [];
    shop = null;
  },

  onTick(dtMs, now, engine) {
    if (!mp(engine)) {
      if (engine.started !== false) runDemo(engine);
      return;
    }
    bind(engine);
    // The shop waits for the lot to be placed and its owner known (the street's projects come from the server).
    const lotJob = lotStreetJob(engine.streetTsid);
    if (lotJob && !shop && shopTry < 20 && now - (groupHallSocialFeature._lastTry || 0) > 1000) {
      groupHallSocialFeature._lastTry = now;
      shopTry += 1;
      if (engine.query?.('groupHallLotSpot', lotJob) && ownerOf(engine, lotJob)) loadShop(engine, lotJob);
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
    if (target.classId === CLASS_DOOR) return [{ id: 'hall_room_enter', label: HALL_TEXT.enter, enabled: on, reason: on ? '' : HALL_TEXT.offline, tooltip: HALL_TEXT.roomDoorTip, durationMs: 0, primary: true }];
    if (target.classId === CLASS_EXIT) return [{ id: 'hall_room_leave', label: HALL_TEXT.leave, enabled: true, tooltip: HALL_TEXT.leaveTip, durationMs: 0, primary: true }];
    if (target.classId === CLASS_CABINET) {
      const ok = Boolean(room?.member);
      return [{ id: 'hall_cabinet_open', label: HALL_TEXT.openCabinet, enabled: ok && on, reason: ok ? (on ? '' : HALL_TEXT.offline) : HALL_TEXT.cabinetVisitor, tooltip: HALL_TEXT.cabinetSub(room?.name), durationMs: 0, primary: true }];
    }
    if (target.classId === CLASS_BOX) {
      const b = shopBox(target.state?.uid);
      const verbs = shopBoxVerbs(b, { decorate: shop?.decorate === true, online: on }).map((v) => ({ ...v, durationMs: 0 }));
      return verbs.length ? verbs : [{ id: 'hall_none', label: HALL_TEXT.buy, enabled: false, reason: HALL_TEXT.shopEmpty, tooltip: HALL_TEXT.shopEmpty, durationMs: 0 }];
    }
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target.classId === CLASS_DOOR) {
      enterRoom(engine, String(target.state?.job || ''));
      return true;
    }
    if (target.classId === CLASS_EXIT) {
      leaveRoom(engine);
      return true;
    }
    if (target.classId === CLASS_CABINET) return openCabinet(engine);
    if (target.classId === CLASS_BOX) {
      shopAct(engine, target.state?.uid, verbId);
      return true;
    }
    return false;
  },

  /** A reload in the hall's room starts at the hall's lot, as one on its street does (group-hall-street-feature). */
  reloadLocation(saved) {
    const job = hallRoomJob(saved?.tsid);
    if (!job) return null;
    const hall = HALL_STREET_JOBS[job];
    return { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y };
  },

  /** group-hall-street-feature: anyone may go into a hall while it is open. */
  hallOpenHouse(job) {
    const o = openHalls.get(String(job || ''));
    return Boolean(o && o.until > Date.now());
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
  return { last, room: room ? { job: room.job, group: room.group, rev: room.rev, pieces: (room.decor?.placed || []).length, member: room.member, decorate: room.decorate, wall: room.decor?.wall, floor: room.decor?.floor } : null, shop: shop ? { job: shop.job, group: shop.group, decorate: shop.decorate, boxes: [...shop.boxes.values()] } : null, open: [...openHalls.values()] };
}

/** For QA and tests: the engine-bound helpers. */
export function hallSocialApi(engine) {
  return {
    enterRoom: (job) => enterRoom(engine, String(job)),
    leaveRoom: () => leaveRoom(engine),
    place: (cls) => decorPlace(engine, cls),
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

/** Tests: reset the module's state. */
export function resetHallSocial() {
  last = '';
  bound = null;
  openHalls.clear();
  answers.clear();
  room = null;
  shop = null;
  door = null;
  waiting.clear();
  decorBusy = false;
}
