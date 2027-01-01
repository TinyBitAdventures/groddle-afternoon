/**
 * What else is on a real player's home street and in their house in
 * multiplayer (lane HOMES3; registers G328 and G332). The rules and copy are
 * js/home-street-mp.js; the sources are named there.
 *
 * - The signpost (locations/home.js addNeighbor, updateNeighborSignpost):
 *   on your home street, a post whose arms lead to up to five friends' home
 *   streets. Edit your signpost puts a buddy on an arm or takes one off (the
 *   site, src/HomeSignpost.php, checks they are your buddy, have a home and
 *   finished the tutorial); the fifth friend sets signpost:num_neighbors to
 *   5, the Good Neighbour badge. Anyone on the street (you, or a visitor)
 *   goes to an arm's home through the visit flow (neighbours-mp-feature).
 *   Ours (Austin 2026-11-27): when the owner holds a lot in the Quarter, its
 *   name on the post's top row pointing right, opposite Back to Ur; it takes
 *   anyone there to that block, standing at the lot (drawQuarterArm).
 * - Note Poles (items/note_pole.js): recipe 303 joins the Construction Tool
 *   in multiplayer only; place one on your home street, in your house or
 *   on any finished floor of your Tower (Austin 2026-12-28), post a note on
 *   it, customize its pole, sign and size, pick it up.
 *   I841: the pole itself wears each choice at once, on this page only, until Save, and any
 *   other way out puts the saved look back, as Glitch's dialog did (ItemstackConfigDialog.as
 *   changeConfigOnLocalItemstack 220-234, closeAndDiscard 334-341): poleDraft.
 *   Visitors read it (one click) and see who wrote it. Kept in this
 *   feature's slice of the save; the site sends visitors the poles as the
 *   stored save has them (src/HomeStreet.php).
 * - Furniture for sale (furniture_base): in your house, a placed piece has
 *   set sale price / edit sale price / don't sell (the site keeps the price,
 *   src/LedgerFurniture.php); a visitor in your house sees the price tag and
 *   buys it through the realtime server (homes_street.go furn_buy) and the
 *   site's ledger. The piece leaves your house and a Pile of Currants waits
 *   where it stood, for you alone; collect pays it out
 *   (items/pile_of_currants.js).
 * - Restorations (players/inc_jobs.js type 5): a worn-out cultivation's
 *   Restore project is shared in multiplayer by everyone at your home
 *   (projects.go kind "restore", home_projects.go): homes-feature registers
 *   yours with the server's id (homeRestoreWire), this feature hands the
 *   server the site's tokens, registers a friend's on a visit (their protos
 *   get a restore verb), and grants the Philanthropic Member of the Social
 *   Construct badge when the server says your share of someone else's was
 *   over half. home_restored brings your item back.
 * - G795 Tower floors (quests/job_tower_floor_N.js, quest type 5, run by
 *   items/tower_expander.js; items/include/jobs.js lets anyone put items and
 *   work in): once you start a floor at the Workbench, the site signs its
 *   project from your stored save (src/HomeStreet.php towers, carrying what
 *   you had put in so far) and this feature hands the token to the realtime
 *   server (home_projects.go kind "tower"); your Workbench then opens that
 *   shared project (towerFloorOwn), and a friend's Workbench on their floor
 *   under construction opens theirs (towerFloorVisit). Items given leave the
 *   giver's ledger as a street project's do (projects.go project_give).
 *   home_tower_floor tells you the floor is built (until acked), whether or
 *   not you were there. Starting a floor stays yours (tower.js tower_start_expand).
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')): solo
 * never runs any of it, and the recipe is added only in multiplayer.
 *
 * QA: window.groddleHomeStreet in multiplayer; canvas data hsSignpost
 * (names on the arms), hsQuarterArm (the quarter arm's words, '' for none), hsPoles (count:withNotes), hsTags (pieces on sale
 * here), hsPiles, hsRestores (shared restoration ids here), hsLast.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { packPickupFull, packPickupRefused } from '../pickup-room.js?v=1acc430c';
import { NOTE_CLASS } from '../street-furniture.js?v=5276c1a4';
import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=f2b875a0';
import { RECIPE_CATALOG, isRecipeCatalogReady, setRecipeCatalog } from '../making.js?v=22d3c370';
import { PLAT_DEPTH, floorBandOfY, furnitureDef, furnitureScale, furnitureSize, pieceArt } from '../home-decor.js?v=62689f0d';
import { isStorageClass, storageHasContents } from '../home-storage.js?v=d3661ed9';
import { pieceLabel } from '../furniture-upgrades.js?v=42aaecab';
import { BOG_CELLAR_BED, balconySpotDepth, balconySpotY, cultivationDef, homeStreetLayout, restoreDescription } from '../home-cultivation.js?v=731b0d05';
import { treehouseYard } from '../treehouse.js?v=8ade2f1d';
import { placeName } from '../home-rooms.js?v=6bb87bd6';
import { depthZ } from '../item-bands.js?v=ef8603a4';
import { signpostX as fixtureSignpostX } from '../home-street-fixtures.js?v=db14c1f3';
import { PROTO_DEPLETED_ART } from '../home-proto-art.js?v=aece4221';
import { NOTE_POLE_CONTAINERS, NOTE_POLE_PARTS, NOTE_POLE_SIGN_Y } from '../note-pole-art.js?v=2689e40e';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { addSignBoard, signArmWidth, signLabel } from '../street-render.js?v=1a041418';
import { addQuarterArm } from './quarter-feature.js?v=0ef1db26';
import { APARTMENT_TEXT, QUARTER_TEXT, friendApartment, normalizeHeld } from '../quarter.js?v=9da78b9f';
import { houseLot } from '../home-house.js?v=836c4cca';
import { towerMark } from '../apartment-tower-look.js?v=3f16e591';
import { openNotePicker, openNoteView } from '../note-view.js?v=2c43f4c5';
import { homeStreetName, insideQuery, possessive, readVisitScene, visitedTowerName } from '../neighbours-mp.js?v=173e8813';
import { BACK_YARD_GROUND_Y, SIGN_PROMPT_LIFT, STREET_GROUND_Y, homesFeature, visitorHomeState } from './homes-feature.js?v=7498db0e';
import { BENCH_ART, towerApi } from './home-tower-feature.js?v=fea7100e';
import { readTowerFloorWire, towerFloorProject, towerFloorWire } from '../home-tower.js?v=435573f9';
import { projectApi } from './street-jobs-feature.js?v=2e294afc';
import { createRepairBubbles } from '../repair-bubbles.js?v=2566caba';
import { reducedMotion } from '../furniture-anim-core.js?v=940ad4a7';
import { giveCarriedNote, noteWriteWhy, readNoteWords, takeCarriedNote, writtenCarriedNotes } from './street-furniture-feature.js?v=8b6fbff5';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import {
  GOOD_NEIGHBOUR_AT,
  GOOD_NEIGHBOUR_COUNTER,
  HOME_STREET_MP_ID,
  HOME_STREET_TEXT as T,
  NOTE_POLE_CLASS,
  NOTE_POLE_ITEM,
  NOTE_POLE_RECIPE,
  NOTE_POLE_STAGE,
  PHILANTHROPIC_BADGE,
  POLES_MAX,
  POLE_SIGNS,
  POLE_SIZES,
  besidePole,
  POLE_STYLES,
  canSellClass,
  normalizeHomeStreetSlice,
  normalizeListings,
  normalizePiles,
  carriedFromPole,
  POLE_BANDS,
  POLE_BAND_Z,
  normalizePole,
  missingRestoreWires,
  normalizeRestores,
  normalizeTowers,
  noteSold,
  RESTORE_RETRIES,
  RESTORE_RETRY_MS,
  parsePrice,
  philanthropicReward,
  salePlaceOf,
  salePlacementKey,
  saleSiteUid,
  poleConfig,
  poleLayout,
  poleLook,
  poleNoteFrom,
  poleVerbs,
  polesIn,
  readWireId,
  restoreWireId,
  restoreYardMatchesPlace,
  saleHitBox,
  saleVerbs,
  signpostArms,
  signpostCandidates,
  signpostFaces,
} from '../home-street-mp.js?v=6d8ba774';
import { FRIENDS_SIGNPOST_STYLE, friendsSignpost } from '../ui/friends-signpost.js?v=ae2ce379';
import { standOnFeet } from '../sprite-feet.js?v=71ae6b18';
import { SNAP_FRAME_CLASS } from '../snap-frame.js?v=6b274150';
import { createShopSign } from '../shop-signs.js?v=1d269fc8';
import { drawEditPencil, EDIT_PENCIL } from '../edit-pencil.js?v=a981c202';
import { askHome } from '../home-route.js?v=c847a705';
import { redrawnTarget } from '../redrawn-target.js?v=73ac5b9f';
import { copyForVerb, copyTag, setCopyTag, takeToolCopy } from '../tools.js?v=b7d8e78e';
import { poleLookText } from '../copy-tags.js?v=4883dc8f';

export { HOME_STREET_MP_ID };

/** R64: a Note Pole comes back to the pack with the note posted on it, if any (giveCarriedNote). */
const poleTake = (pole) => ({ cls: NOTE_POLE_CLASS, extra: pole?.note ? [{ cls: NOTE_CLASS, count: 1 }] : [] });
/** #1861: the note alone, off the pole. */
const POLE_NOTE_TAKE = Object.freeze({ cls: NOTE_CLASS, count: 1 });

const CLASS_SIGNPOST = 'mp_home_signpost';
const CLASS_POLE = 'mp_note_pole';
/** How wide a pole is to take hold of in Decorate (its hit box and a little of its sign). */
const POLE_GRAB = 60;
/** How far up its picture a pole's foot is (every size: poleLayout). */
const POLE_FOOT = 15;
const CLASS_SALE = 'mp_furn_sale';
const CLASS_PILE = 'mp_currant_pile';
const CLASS_PROTO = 'mp_restore_proto';
/** neighbours-mp-feature's CLASS_DOOR: a visited home street's house door, whose menu gains the apartment (#1024). */
export const VISIT_DOOR_CLASS = 'mp_home_door';
const GO_APARTMENT = 'go_apartment';
/**
 * #1026 (lane auditfix): the apartment mark over a visited house door is a thing of its own, hovered and
 * clicked as the owner's Tower on their street is (neighbours-mp-feature CLASS_TOWER: its name, Enter):
 * "<name>'s apartment", Go to <name>'s apartment. Before, the trip was only the house door's second row.
 */
export const APT_MARK_CLASS = 'mp_friend_apartment';
/**
 * #1024: the apartment mark's height (world px) and its gap over the door's top (the door piece's own top,
 * homes-feature houseDoorTop); #1026: `pad` round it for the pointer (the picture is small);
 * #2122: `roofGap` lifts it clear of the house gable/roof so hovering the house never hits the apartment mark.
 */
const APT_MARK = Object.freeze({ h: 40, gap: 20, roofGap: 24, pad: 8 });
const FLOOR_Y = 620;
/** How long an answer asked for with the loading card (neighbourFaces) still counts as the arrival's. */
const EARLY_KEEP_MS = 15_000;
const SIGN_ART = { arm: 'assets/ui/signpost/signpost_arm.webp' };
/** The friends' arms' hit box height (world px): under the post's top arm, Back to Ur (its centre 171 px up). */
export const FRIENDS_HIT_H = 152;

/**
 * #1532 (ours): the Edit button's pencil at rest, cut into the post in the post's own dark rim
 * colour (signpost_post.png's outline, #2d2521), with no button around it: it sits with the wood.
 */
export const SIGN_EDIT_QUIET = 0x2d2521;

/**
 * #1462: the owner's signpost Edit button (drawSignpost hangs it under the arms). Returns the
 * button (origin at its left middle), its parts and setLoud. #1532: quiet at rest (the pencil only,
 * in the post's wood, SIGN_EDIT_QUIET); the full button (the client's Button, Button.as
 * drawBackground: square, c 0x463626, a 1 px high_c 0x6b5b4c edge top and left and shad_c 0x322618
 * bottom and right, its white pencil) only while it is hovered (setLoud).
 * @param {typeof PIXI} PIXI
 */
export function signpostEditButton(PIXI) {
  const editW = 26;
  const editH = 22;
  const editArm = new PIXI.Container();
  editArm.label = 'signpost-edit-button';
  editArm.x = -Math.round(editW / 2);
  const top = -editH / 2;
  const pencilH = 12;
  const pencilAt = { x: (editW - (EDIT_PENCIL.w * pencilH) / EDIT_PENCIL.h) / 2, y: top + (editH - pencilH) / 2, size: pencilH };
  const quiet = drawEditPencil(new PIXI.Graphics(), { ...pencilAt, colour: SIGN_EDIT_QUIET });
  quiet.label = 'signpost-edit-quiet';
  const bg = new PIXI.Graphics();
  bg.label = 'signpost-edit-bg';
  bg.rect(0, top, editW, editH).fill({ color: 0x463626 });
  bg.rect(0, top, editW, 1).fill({ color: 0x6b5b4c });
  bg.rect(0, top, 1, editH).fill({ color: 0x6b5b4c });
  bg.rect(0, top + editH - 1, editW, 1).fill({ color: 0x322618 });
  bg.rect(editW - 1, top, 1, editH).fill({ color: 0x322618 });
  const pencil = drawEditPencil(new PIXI.Graphics(), { ...pencilAt, colour: 0xffffff });
  pencil.label = 'signpost-edit-pencil';
  editArm.addChild(quiet, bg, pencil);
  const setLoud = (on) => {
    const loud = Boolean(on);
    quiet.visible = !loud;
    bg.visible = loud;
    pencil.visible = loud;
  };
  setLoud(false);
  return { editArm, editW, editH, bg, pencil, quiet, setLoud };
}
const PILE_ART = 'assets/sprites/street-jobs/pile_of_currants.webp';
const POLE_ART_DIR = 'assets/sprites/note-pole/';
/** I841: walking this far (world px) from where you began customizing a pole closes the window, unsaved. */
const POLE_LEAVE = 120;
/** The widest pole and sign together, either way round (world px; tests/note-pole-owner-1861.test.js measures them). */
export const POLE_ART_W = 86;
const TOKENS_FRESH_MS = 10 * 60 * 1000;
const BIG_SPENDERS = [[1009, 'big_spender'], [2003, 'el_big_spenderino'], [5003, 'moneybags_magoo']];

const STYLE = `
.hs-shade { position: fixed; inset: 0; z-index: calc(var(--z-screen) + 2); display: grid; place-items: center; padding: var(--sp-8); background: color-mix(in srgb, var(--c-sage-23) 45%, transparent); }
.hs-shade[hidden] { display: none; }
.hs-panel { width: min(26rem, 100%); max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); overflow: auto; overscroll-behavior: contain; border-radius: var(--radius-2xl); padding: var(--sp-8) var(--sp-9) var(--sp-9);
  background: var(--surface-card); color: var(--c-sand-28); box-shadow: var(--shadow-3); font: var(--fs-base)/var(--lh-loose) var(--font-ui); }
.hs-shade.is-beside { background: none; }
.hs-shade.is-beside .hs-panel { position: fixed; width: 15rem; }
.hs-shade.is-beside.is-row .hs-panel { width: min(26rem, calc(100vw - 2 * var(--sp-4))); padding: var(--sp-5) var(--sp-7); }
.hs-shade.is-beside.is-row .hs-parts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-4); }
.hs-panel h2 { margin: 0 0 var(--sp-5); font-size: var(--fs-xl); }
.hs-panel p { margin: var(--sp-3) 0; }
.hs-panel .hs-close { float: right; border: 0; padding: 0.2rem 0.55rem; color: var(--c-sand-28); background: transparent; font-size: var(--fs-2xl); line-height: var(--lh-none); cursor: pointer; }
.hs-panel ul:not(.combo-list) { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-3); }
.hs-panel li:not(.combo-option, .combo-empty) { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem var(--sp-5); padding: 0.45rem var(--sp-5); border-radius: var(--radius-md); background: var(--surface-parchment); }
.hs-panel li .hs-what { flex: 1 1 10rem; }
.hs-panel li .hs-what.is-empty { opacity: 0.7; font-style: italic; }
.hs-panel button.hs-act { font: inherit; font-weight: 700; border: 0; border-radius: var(--radius-md); padding: 0.3rem var(--sp-5); cursor: pointer; color: var(--text-moss); background: var(--surface-moss); box-shadow: inset 0 0 0 2px var(--c-lime-85); }
.hs-panel button.hs-act:disabled { opacity: 0.55; cursor: default; }
.hs-panel .hs-actions { display: flex; flex-wrap: wrap; gap: var(--sp-4); justify-content: flex-end; margin-top: 0.7rem; }
.hs-panel .hs-note { min-height: 1.4em; margin-top: var(--sp-5); font-weight: 600; color: var(--text-danger); }
.hs-panel label { display: grid; gap: 0.2rem; margin: var(--sp-3) 0; font-weight: 600; }
.hs-panel input, .hs-panel select { font: inherit; padding: 0.3rem 0.45rem; border-radius: var(--radius-md); border: 2px solid var(--c-sand-86); background: var(--surface-bright); color: var(--c-sand-28); }
.hs-panel .combo { width: 100%; max-width: none; }
.hs-panel .combo-input { padding-right: 1.9rem; box-shadow: none; }
.hs-panel .hs-price { display: flex; align-items: center; gap: var(--sp-3); }
.hs-panel .hs-price input { width: 8rem; }
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** The site's routes for this feature (the cookie with its REST nonce, refreshed once when stale). */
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
  // Alternate characters: the sales and boxes this collects name the character this page plays (js/character-guard.js).
  const character = characterOf(globalThis);
  async function call(path, { method = 'GET', body } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = { ...characterHeaders(character) };
      if (nonce) headers['X-WP-Nonce'] = nonce;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchRetry(api + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw Object.assign(new Error(T.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (character && isCharacterChanged(res.status, data)) announceCharacterChanged(globalThis, { character, path });
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : T.failed), { status: res.status, code: data?.code || '' });
      return data;
    }
    throw new Error(T.failed);
  }
  return {
    // G1018 / #2241: the house's Note Poles and any room home's restorations come to those let in with the realtime server's proof (?in=).
    street: (owner, place = '') => askHome(owner, (id) => (place && place !== 'street' && place !== 'house'
      ? call(`homes/${id}/street?place=${encodeURIComponent(place)}${insideQuery(id, '&', Date.now(), place)}`)
      : call(`homes/${id}/street${insideQuery(id)}`))),
    places: (owner, at) => askHome(owner, (id) => call(`homes/${id}/places?at=${encodeURIComponent(at)}`)),
    towerGuestbook: (owner, path, opts) => askHome(owner, (id) => call(`homes/${id}/tower/guestbook${path}`, opts)),
    // I1328: two players swap homes (features/home-swap-feature.js).
    swaps: (path, opts) => call(`homes/swaps${path}`, opts),
    signpost: () => call('homes/signpost'),
    addNeighbor: (position, id) => call('homes/signpost', { method: 'PUT', body: { position, id } }),
    removeNeighbor: (position) => call(`homes/signpost/${Number(position)}`, { method: 'DELETE' }),
    sales: () => call('homes/sales'),
    price: (uid, price) => call('homes/sales', { method: 'PUT', body: { uid, price } }),
    dontSell: (uid) => call(`homes/sales/${Number(uid)}`, { method: 'DELETE' }),
    collect: (op) => call(`homes/sales/${op}/collect`, { method: 'POST' }),
  };
}

let session = null;
let savedSlice = null;
let recipeAdded = false;

/** Writes the save now and waits for it to land (savedThrough, R28): the site reads the stored save. */
export async function flush(engine, store = saveStore) {
  engine.save?.();
  return savedThrough(store);
}

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const site = createSite();
  const slice = normalizeHomeStreetSlice(savedSlice);
  /** My own home: the post's arms, my pieces on sale, my piles, the restorations I sent tokens for. */
  const own = { neighbors: null, quarter: null, listed: new Map(), piles: [], tokens: new Map(), loading: false, loadedAt: 0, towers: [], guestbook: null };
  // G795: how often the site was asked for my floor's token since it started (towerFloorOwn).
  const towerAsked = new Map();
  /** G778: worn-out cultivations still waiting for their token: wire id -> times asked. */
  const restoreAsked = new Map();
  let restoreAskAt = 0;
  /** The home I visit now: { owner, name, room, key, view, data, listed, pieces, roomX, houseX }. */
  let visit = null;
  /** #2241: a visited room home (apartment, treehouse, estate, extra Quarter lot) whose worn-out protos can be restored. */
  const ROOM_RESTORE_KINDS = new Set(['apartment', 'treehouse', 'model', 'lot']);
  let roomVisit = null;
  /** What this feature drew in the scene now (the engine clears sprites and targets with the scene). */
  let drawn = { where: '', signpost: null, aptMark: null, poles: new Map(), sales: new Map(), piles: new Map(), protos: new Map() };
  /** The homes-feature scene my own home's things were drawn in (a new one means draw again). */
  let drawnScene = null;
  /** I841: the look being tried in the Customize window: { id, cfg, x (where I stood) }. Drawn, never saved or sent. */
  let poleDraft = null;
  let last = '';
  let busy = false;
  let lastSceneKey = '';
  let tickAt = 0;
  /** Ticket 55: the house's piece positions the sale tags were last drawn at (salePlacementKey). */
  let salesKey = '';

  const me = () => Number(client.me?.id) || Number(boot.player?.id) || 0;
  const myName = () => String(client.me?.name || boot.player?.name || engine.pc?.name || 'You');

  function publish() {
    engine.setData?.('hsSignpost', (where() === 'visit' ? visit?.data?.signpost || [] : own.neighbors || []).map((n) => n.name).join(','));
    engine.setData?.('hsQuarterArm', drawn.signpost?.quarter?.label || '');
    engine.setData?.('hsFriendApartment', visitApartment()?.label || '');
    engine.setData?.('hsAptMark', drawn.aptMark ? `${Math.round(drawn.aptMark.box.x)},${Math.round(drawn.aptMark.box.y)}` : '');
    const poles = currentPoles();
    engine.setData?.('hsPoles', `${poles.length}:${poles.filter((p) => p.note).length}`);
    engine.setData?.('hsTags', [...drawn.sales.values()].filter((s) => s.listing).map((s) => `${s.uid}=${s.listing.price}`).join(','));
    engine.setData?.('hsPiles', [...drawn.piles.values()].map((p) => `${p.pile.op}:${p.pile.price}`).join(','));
    engine.setData?.('hsRestores', [...drawn.protos.values()].map((p) => p.wire).join(','));
    engine.setData?.('hsLast', last);
  }

  function notice(text, ms = 3600) {
    if (!text) return;
    last = text;
    engine.toast?.(text, ms);
    engine.pushActivity?.(text);
    publish();
  }

  // —— Where am I ——

  /** 'visit' (someone's home), 'street' / 'house' / 'tower' (my own home street, my house's ground floor, a built Tower floor), 'upper' (another floor of my house: Note Poles only, I880), or ''. */
  function where() {
    // #851: an apartment (js/apartment.js), yours or a friend's, is a place of its own (Glitch's apt01,
    // template LCR13BOJ0PK1E46): none of the house's poles, sale hit boxes or piles are in it. A model home is one too.
    const seen = readVisitScene(engine.streetTsid);
    if (seen?.room === 'apartment' || seen?.room === 'model' || seen?.room === 'lot') return '';
    if (visit && seen?.owner === visit.owner) return 'visit';
    const home = engine.homeContext?.() || {};
    if (!home.inHome) return '';
    const st = homesFeature._state?.();
    const scene = st?.scene;
    if (!scene) return '';
    if (scene.room === 'street') return 'street';
    // #1064, R34: the house only when the scene says it is the house (homes-feature's house scene, place
    // 'house'), never "an interior that is not a Tower floor, an upper floor or the apartment": the
    // treehouse slipped through that list, and so would any home added after it.
    if (scene.room === 'interior' && scene.place === 'house') return 'house';
    if (scene.room === 'interior' && scene.tower == null && Number(scene.houseFloor) > 0) return 'upper';
    // I422 (locations/tower.js is_home): a built floor of your own Tower has furniture sales and piles too.
    if (scene.room === 'interior' && !scene.construction && Number.isInteger(scene.tower) && scene.tower >= 0) return 'tower';
    return '';
  }

  function ownTowerFloor() {
    const sc = homesFeature._state?.()?.scene;
    return sc?.room === 'interior' && !sc.construction && Number.isInteger(sc.tower) && sc.tower >= 0 ? sc.tower : null;
  }

  /** I880: the floor of my house I stand on over the ground one, or 0. */
  const ownUpperFloor = () => (where() === 'upper' ? Number(homesFeature._state?.()?.scene?.houseFloor) || 0 : 0);

  function ownSaleRoom() {
    const w = where();
    const st = homesFeature._state?.();
    if (!st) return null;
    if (w === 'house') return st.houseDecor ? { decor: st.houseDecor, roomX: ownGeometry().house.roomX, tower: null } : null;
    if (w === 'tower') {
      const floor = ownTowerFloor();
      const d = floor != null ? st.towerDecor?.[floor] || null : null;
      return d ? { decor: d, roomX: 0, tower: floor } : null;
    }
    return null;
  }

  function ownGeometry() {
    const st = homesFeature._state?.();
    return {
      street: { houseX: homeStreetLayout(st?.cult).houseX, groundY: STREET_GROUND_Y },
      house: { roomX: st?.scene?.background?.houseX || 0, floorY: FLOOR_Y, yardHouseX: homeStreetLayout(st?.backCult).houseX },
    };
  }

  function currentPoles() {
    const w = where();
    if (w === 'street' || w === 'house') return polesIn(slice.poles, w);
    if (w === 'tower') return polesIn(slice.poles, w, ownTowerFloor());
    if (w === 'upper') return polesIn(slice.poles, 'house', ownUpperFloor());
    if (w !== 'visit' || !visit || (visit.room === 'tower' && visit.construction)) return [];
    const poles = (visit.data?.poles || []).map(normalizePole).filter(Boolean);
    return polesIn(poles, visit.room === 'interior' ? 'house' : visit.room, visit.floor);
  }

  // —— Drawing ——

  /**
   * #1581: the targets taken down last, by what they are. The site's answer (loadOwn, home_refresh) draws
   * the poles, sales and piles again, often under an open menu: the same thing drawn again keeps its
   * target (js/redrawn-target.js), so the row picked next still runs.
   */
  const goneTargets = new Map();
  /** I1073: the project bubble over each worn-out thing I may help with at a friend's (js/repair-bubbles.js). */
  const repairBubbles = createRepairBubbles({ api: projectApi, open: (eng, job) => projectApi.open(eng, job), still: reducedMotion });
  const targetKey = (t) => `${t.classId}:${JSON.stringify(t.state || null)}`;

  /** Takes away everything drawn (a scene that went already took its sprites: unregistering again is harmless). */
  function clearDrawn() {
    goneTargets.clear();
    repairBubbles.clear();
    drop(drawn.signpost);
    drop(drawn.aptMark);
    for (const m of [drawn.poles, drawn.sales, drawn.piles, drawn.protos]) for (const e of m.values()) drop(e);
    drawn = { where: '', signpost: null, aptMark: null, poles: new Map(), sales: new Map(), piles: new Map(), protos: new Map() };
  }

  function addTarget(spec) {
    const full = { featureId: HOME_STREET_MP_ID, ...spec };
    const key = targetKey(full);
    const was = goneTargets.get(key);
    goneTargets.delete(key);
    return engine.register(redrawnTarget(was, full));
  }

  function hitBox(PIXI, x, y, w, h) {
    const g = new PIXI.Graphics();
    g.rect(x, y, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    return g;
  }

  function drop(entry) {
    if (!entry) return;
    if (entry.target) {
      goneTargets.set(targetKey(entry.target), entry.target);
      engine.unregister?.(entry.target);
    } else if (entry.box && !entry.box.destroyed) entry.box.destroy({ children: true });
    if (entry.tag && !entry.tag.destroyed) entry.tag.destroy({ children: true });
  }

  /**
   * SignpostView-style arms (street-render's art) with the neighbours' names, alternating, on the
   * home street's one signpost. GATESIGN2: homes-feature makeHomeSignpost draws the post (and its
   * top arm, Back to Ur) at this same x on your street and on a visit; these arms hang below it.
   */
  function drawSignpost(x, groundY, neighbors, { owner, held = null, ownerName = '' }) {
    const { PIXI } = engine;
    if (!PIXI || !engine.entityLayer) return;
    drop(drawn.signpost);
    const arms = (neighbors || []).slice(0, 5);
    const box = new PIXI.Container();
    box.x = Math.round(x);
    box.y = groundY + 2;
    // Over the post homes-feature draws (zIndex 20), so every name reads.
    box.zIndex = 21;
    const holder = new PIXI.Container();
    holder.scale.set(0.8);
    box.addChild(holder);
    const postH = 200;
    arms.forEach((n, i) => {
      const left = Boolean(i % 2);
      const arm = new PIXI.Container();
      arm.y = -postH + i * 28 + 32;
      arm.x = left ? -2 : 2;
      arm.rotation = ((left ? 5.5 : -5.5) * Math.PI) / 180;
      const w = signArmWidth(PIXI, n.name);
      const board = new PIXI.Sprite(textureFromUrl(SIGN_ART.arm));
      board.anchor.set(0, 0.5);
      board.width = w;
      board.height = 30;
      if (left) board.scale.x *= -1;
      // The street signposts' words (street-render signLabel): warm white on the dark arm.
      const label = signLabel(PIXI, n.name);
      label.x = left ? -w / 2 : w / 2;
      label.y = -1;
      arm.addChild(board, label);
      holder.addChild(arm);
      // FRIENDPOST (SignpostView.as makeSign 290-329, LocationInputHandler.as 396-399): each arm is its
      // own sign; a click or tap on it (or its number at the post, under Back to Ur's 1) goes to that home.
      addSignBoard(PIXI, box, arm, { width: w, left, key: i + 2, arm: board, label, verbId: `sign_go_${n.position}`, tip: T.goVerb(n.name) });
    });
    // The owner's quarter lot (ours, Austin 2026-11-27): the top row's other arm, pointing right.
    const quarter = drawQuarterArm(PIXI, box, holder, held, arms.length + 2, ownerName);
    // #1462 (SignpostView.as 251-274): visible clickable Edit button on the owner's signpost so adding
    // friends for Good Neighbour is never hidden behind the narrow pole hitbox. Its face is Tiny Speck's
    // edit pencil (edit_icon.png, js/edit-pencil.js; Austin 2026-12-18: an icon, not "Edit"). #1532: quiet
    // in the post's wood at rest, the client's Button (SignpostView's) on hover (signpostEditButton).
    let edit = null;
    let editBoard = null;
    if (owner && PIXI.Graphics) {
      edit = signpostEditButton(PIXI);
      const { editArm, editW } = edit;
      editArm.y = -postH + arms.length * 28 + 38;
      holder.addChild(editArm);
      const editKey = arms.length + (quarter ? 3 : 2);
      editBoard = addSignBoard(PIXI, box, editArm, {
        width: editW,
        left: false,
        key: editKey,
        arm: edit.bg,
        label: edit.pencil,
        verbId: 'sign_edit',
        tip: T.editVerb,
      });
    }
    // The post under the arms (and between them): its menu, with Edit your signpost for the owner. It
    // stops under the top arm (Back to Ur, homes-feature's target).
    box.addChild(hitBox(PIXI, -70, -FRIENDS_HIT_H + 2, 140, FRIENDS_HIT_H));
    box._worldHitW = 140;
    box._worldHitH = FRIENDS_HIT_H;
    // The Enter hint over the post's top, clear of every arm (homes-feature's post says the same).
    box._promptLift = SIGN_PROMPT_LIFT;
    engine.entityLayer.addChild(box);
    const subtitle = arms.length ? arms.map((n) => n.name).join(', ') : T.noArms;
    // arms: the street map's tip lists them (street-minimap sceneSignMarks).
    drawn.signpost = { target: addTarget({ classId: CLASS_SIGNPOST, label: T.signpost, subtitle, sprite: box, state: { owner, arms: arms.map((n) => n.name) } }), neighbors: arms, owner, quarter, edit: edit && editBoard ? { ...edit, board: editBoard } : null };
  }

  /** #1532: the Edit button shows its full button while its arm glows (game.js setSignpostHover lights the board's glow). */
  function syncEditHover() {
    const e = drawn.signpost?.edit;
    const glow = e?.board?.glow;
    if (!e || !glow || glow.destroyed || e.editArm.destroyed) return;
    const lit = Boolean(glow.visible);
    if (lit !== e.lit) {
      e.lit = lit;
      e.setLoud(lit);
    }
  }

  /**
   * The home street's quarter arm (ours, Austin 2026-11-27; inventions home-quarter-arm): when the
   * street's owner holds a lot in the Quarter (the site's `quarter`, src/Quarter.php held), an arm
   * on the post's top row pointing right, opposite Back to Ur, with the lot's name ("1105 Marylpole
   * Mount Quarter", generate_pol_label), Tiny Speck's arm as every other. The friends' five arms
   * hang below as before (locations/home.js addNeighbor). Its number comes after the friends'.
   * Taking it goes to that block, standing at the lot (quarter-feature quarterGo), for the owner
   * and a visitor alike. Null when there is no Quarter lot (an apartment never gets one, #854).
   */
  function drawQuarterArm(PIXI, box, holder, held, key, ownerName) {
    const arm = addQuarterArm(PIXI, box, holder, held, { key, verbId: 'sign_quarter' });
    if (!arm) return null;
    return { ...arm, tip: ownerName ? QUARTER_TEXT.armTip(ownerName, arm.label) : arm.label };
  }

  /** #2006: a soft shadow under a pole's foot (15 px up its picture) indoors, as the furniture's art has. */
  function poleShade() {
    const g = new engine.PIXI.Graphics();
    for (const [w, alpha] of [[17, 0.1], [13, 0.12], [9, 0.14]]) g.ellipse(0, -POLE_FOOT, w, w * 0.2).fill({ color: 0x1c140c, alpha });
    g.eventMode = 'none';
    return g;
  }

  /** note_pole.as: the pole, the sign and (posted) the note, from the pole's base. */
  function poleSprite(pole) {
    const { PIXI } = engine;
    const box = new PIXI.Container();
    for (const p of poleLayout(pole.cfg, Boolean(pole.note), { parts: NOTE_POLE_PARTS, containers: NOTE_POLE_CONTAINERS, signY: NOTE_POLE_SIGN_Y })) {
      const spr = new PIXI.Sprite(textureFromUrl(POLE_ART_DIR + p.file));
      spr.x = p.x;
      spr.y = p.y;
      spr.width = p.w;
      spr.height = p.h;
      box.addChild(spr);
    }
    // The client's hit box was the whole stage (LocationItemstackView drawHitBox(mc_w, mc_h)).
    box.addChild(hitBox(PIXI, -26, -NOTE_POLE_STAGE.h, 52, NOTE_POLE_STAGE.h));
    box._worldHitW = 52;
    box._worldHitH = NOTE_POLE_STAGE.h;
    // #1861: flipped, the whole picture turns about the item's x, wood and paper alike, so the note stays on
    // its board (note_pole.js flip sets dir; LocationItemstackView.as _faceLeft: view_holder.scaleX -1).
    if (pole.cfg.flip) box.scale.x = -1;
    return box;
  }

  /** #2006: a pole's line in the room, and its turn in the drawing (I841: in front of you while you change it). */
  function standPole(e, trying = false) {
    const { pole, target, y } = e;
    const box = target.sprite;
    box.x = Math.round(e.x0 + pole.rx);
    // #523: the item's x,y is the walk line; poleLayout stands the stage's bottom centre on it.
    box.y = y + (pole.band ? PLAT_DEPTH[pole.band] : 0);
    if (pole.band === 'bookshelf') box.y += POLE_FOOT; // its foot on the floor at the wall, not on the wall
    box.zIndex = trying ? 60 : pole.band ? POLE_BAND_Z[pole.band] : 17;
    box.scale.x = (pole.cfg.flip ? -1 : 1) * Math.abs(box.scale.x || 1);
  }

  /**
   * #2006 (flask): your own poles indoors, for Decorate to take hold of as it does an Icon (homes-feature placedThings):
   * dragged along the floor and onto any of its four lines, turned round, picked up. `floorOnly`: never up on a table.
   */
  function polesPlaced() {
    const w = where();
    if (w !== 'house' && w !== 'tower' && w !== 'upper') return null;
    return [...drawn.poles.values()].filter((e) => !e.target.sprite.destroyed && slice.poles.includes(e.pole)).map((e) => {
      const { pole, x0, y } = e;
      const row = { x: x0 + pole.rx, y: y + (pole.band ? PLAT_DEPTH[pole.band] : 0), ...(pole.cfg.flip ? { flip: true } : {}) };
      return {
        featureId: HOME_STREET_MP_ID,
        id: pole.id,
        label: T.pole,
        classTsid: NOTE_POLE_CLASS,
        row,
        target: e.target,
        floorOnly: true,
        canFlip: true,
        box: () => ({ x: row.x - POLE_GRAB / 2, y: row.y - NOTE_POLE_STAGE.h, w: POLE_GRAB, h: NOTE_POLE_STAGE.h }),
        moved: (eng) => {
          pole.rx = Math.round(row.x - x0);
          const band = floorBandOfY(row.y, { floorY: y });
          if (POLE_BANDS.includes(band)) pole.band = band;
          else delete pole.band;
          pole.cfg = poleConfig({ ...pole.cfg, flip: row.flip === true });
          standPole(e);
          if (eng) saved('poles');
        },
        pickUp: () => pickUpPole(pole),
      };
    });
  }

  function drawPoles() {
    for (const e of drawn.poles.values()) drop(e);
    drawn.poles = new Map();
    const w = where();
    if (!w || !engine.PIXI) return;
    const geo = ownGeometry();
    for (const pole of currentPoles()) {
      let x0;
      let y;
      // A Tower's floors and a house's upper ones keep x from the room's own left end.
      if (pole.room === 'tower' || pole.floor > 0) {
        x0 = 0;
        y = FLOOR_Y;
      } else if (w === 'visit') {
        x0 = visit.room === 'interior' ? visit.roomX : visit.houseX;
        y = visit.room === 'interior' ? FLOOR_Y : STREET_GROUND_Y;
      } else if (w === 'street') {
        x0 = geo.street.houseX;
        y = geo.street.groundY;
      } else {
        x0 = geo.house.roomX;
        y = geo.house.floorY;
      }
      const trying = poleDraft?.id === pole.id && w !== 'visit';
      const box = poleSprite(trying ? { ...pole, cfg: poleDraft.cfg } : pole);
      // The profile's diorama (js/home-layout.js): a pole and whether a note is up, never its words.
      box.homeLayout = { k: 'note_pole', i: 'note_pole', n: pole.note ? 1 : 0 };
      if (pole.room !== 'street') box.addChildAt(poleShade(), 0);
      engine.entityLayer.addChild(box);
      const owner = w !== 'visit';
      const title = pole.note?.title || '';
      const target = addTarget({ classId: CLASS_POLE, label: title || T.pole, subtitle: pole.note ? (owner ? 'Your Note Pole' : `${possessive(visit.name)} Note Pole`) : T.nothingPosted, sprite: box, state: { pole: pole.id, owner } });
      const e = { target, pole, x0, y };
      drawn.poles.set(pole.id, e);
      // I841: in front of you while you change it (ItemstackConfigDialog.as 154 "on top!"), looking as you try it.
      standPole(e, trying);
      if (trying) box.scale.x = poleDraft.cfg.flip ? -1 : 1;
    }
  }

  /** furn_price_tag (furniture_base getExtraConfig): the price over a piece on sale, on a white tag with a hole (I1217). */
  function priceTag(price) {
    const tag = createShopSign(engine.PIXI, price, 'tag');
    tag.zIndex = 40;
    tag.label = 'furn-price-tag';
    return tag;
  }

  /** A piece's hit box and tag; rows are { uid, classTsid, x, y } in world x. */
  function drawSales(rows, listed, { owner, tower = null }) {
    for (const e of drawn.sales.values()) drop(e);
    drawn.sales = new Map();
    const { PIXI } = engine;
    if (!PIXI) return;
    for (const row of rows) {
      const def = furnitureDef(row.classTsid);
      const siteUid = saleSiteUid(row.uid, tower);
      const listing = siteUid > 0 ? listed.get(siteUid) || null : null;
      if (!def || siteUid <= 0 || (!owner && !listing) || (owner && !canSellClass(row.classTsid))) continue;
      // G358: an upgraded piece's own size and name.
      const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
      const ceiling = def.slot === 'ceiling';
      // Ticket 51: cabinets and boxes have the storage feature's own target (open, deposit, purchase...);
      // their sale verbs join it (extraVerbs below), so no second hit box lies over them.
      // I422: on a visited Tower floor, home-storage-feature only creates targets for SDBs (not cabinets/cases),
      // so a non-SDB storage piece for sale on a Tower floor gets a sale hit box for visitors (coverSales yields if one appears).
      const storage = isStorageClass(row.classTsid) && (owner || tower == null || row.classTsid === 'bag_furniture_sdb');
      let box = null;
      if (!storage) {
        // The piece's own art in the room (a visit's piece box, or my room's furniture view), so the pick
        // tests its pixels where pieces overlap. A Snap Frame's box stays a bare hit area: the frame's own
        // target (features/snap-frame-feature.js) names the same art and takes its clicks, as before.
        const art = row.classTsid === SNAP_FRAME_CLASS ? null : row.box ? () => row.box?.art || null : () => homesFeature._state?.()?.scene?.furnitureViews?.get(row.uid)?.art || null;
        box = saleHitBox(PIXI, { x: row.x, y: row.y, w, h, ceiling, art });
        engine.entityLayer.addChild(box);
      }
      let tag = null;
      if (listing) {
        tag = priceTag(listing.price);
        tag.x = Math.round(row.x);
        tag.y = ceiling ? Math.round(row.y) + h + 25 : Math.round(row.y) - h - 2;
        engine.entityLayer.addChild(tag);
      }
      const label = pieceLabel(row, def.label) || itemName(row.classTsid);
      const subtitle = listing ? T.buyTip(listing.price) : 'Yours';
      // chooserIcon (#341, G763): the box is an invisible hit box; the Act/Enter chooser shows the piece's art.
      const chooserIcon = pieceArt(row.classTsid, row.upgradeId)?.path || itemIcon(row.classTsid);
      const target = box ? addTarget({ classId: CLASS_SALE, label, subtitle, sprite: box, chooserIcon, state: { uid: row.uid, owner } }) : null;
      drawn.sales.set(row.uid, { target, box, tag, uid: row.uid, siteUid, tower, classTsid: row.classTsid, label, listing, x: row.x, row: row.source || null });
    }
    coverSales();
  }

  /**
   * #1622: one target per piece, as Glitch had one itemstack per piece (Sit and the sale verbs in one
   * menu: furniture_chair.js verbs, furniture_base.js set_sale_price). A piece another feature already
   * targets by its id (`state.uid`: a seat, a lamp, the fireplace, a Snap Frame) keeps that target; the
   * sale box over it stands aside (absent: game.js interactReach and js/pick.js skip it, so Enter lists
   * the piece once and a click reaches its Sit) and its sale verbs join that target (extraVerbs), as a
   * cabinet's do (Ticket 51). Checked each tick: the other target may be drawn after this box, or go.
   */
  function coverSales() {
    if (!drawn.sales.size) return;
    const byUid = new Map();
    for (const t of engine.interactables || []) {
      if (!t || t.featureId === HOME_STREET_MP_ID || t.absent || !t.sprite || t.sprite.destroyed) continue;
      const uid = Number(t.state?.uid);
      if (Number.isFinite(uid) && !byUid.has(uid)) byUid.set(uid, t);
    }
    for (const e of drawn.sales.values()) {
      if (!e.target) continue;
      const t = byUid.get(Number(e.uid)) || null;
      const by = t && (!t.state.itemClass || t.state.itemClass === e.classTsid) ? t : null;
      e.coveredBy = by;
      e.target.absent = Boolean(by);
    }
  }

  /** #1622: the sale entry whose verbs join this (another feature's) target, or null. */
  function coveredSale(target) {
    const e = target?.state ? drawn.sales.get(Number(target.state.uid)) : null;
    return e && e.coveredBy === target ? e : null;
  }

  function drawPiles() {
    for (const e of drawn.piles.values()) drop(e);
    drawn.piles = new Map();
    const w = where();
    if ((w !== 'house' && w !== 'tower') || !engine.PIXI) return;
    const tower = w === 'tower' ? ownTowerFloor() : null;
    const roomX = w === 'house' ? ownGeometry().house.roomX : 0;
    for (const pile of own.piles) {
      if (salePlaceOf(pile.uid).tower !== tower) continue;
      const { PIXI } = engine;
      const box = new PIXI.Container();
      const spr = new PIXI.Sprite(textureFromUrl(PILE_ART));
      standOnFeet(spr);
      spr.width = 34;
      spr.height = 40;
      box.addChild(spr, hitBox(PIXI, -20, -42, 40, 44));
      box._worldHitW = 40;
      box._worldHitH = 44;
      box.x = Math.round(roomX + pile.x);
      box.y = FLOOR_Y + 2;
      box.zIndex = 16;
      engine.entityLayer.addChild(box);
      const source = T.pileSource(pile.buyer.name, labelOf(pile.class));
      const target = addTarget({ classId: CLASS_PILE, label: T.pile, subtitle: T.pileBump(pile.price, source), sprite: box, state: { op: pile.op } });
      drawn.piles.set(pile.op, { target, pile, source, bumped: false });
    }
  }

  function labelOf(cls) {
    return furnitureDef(cls)?.label || itemName(cls);
  }

  /** My own home: what this scene shows of it. */
  function drawOwn() {
    const w = where();
    clearDrawn();
    drawn.where = w;
    if (!w) return;
    if (w === 'street') {
      const st = homesFeature._state?.();
      const layout = homeStreetLayout(st?.cult);
      if (own.neighbors) drawSignpost(signpostX(layout), STREET_GROUND_Y, own.neighbors, { owner: true, held: own.quarter, ownerName: myName() });
    }
    drawPoles();
    if (w === 'house' || w === 'tower') {
      drawOwnSales();
      drawPiles();
    }
    if (w === 'tower') towerFloorShown();
    publish();
  }

  /** The Tower floor I stand on, mine or one I visit, for its guestbook (features/tower-guestbook-feature.js). */
  function towerFloorShown() {
    const there = where() === 'visit';
    const at = there
      ? { owner: visit.owner, name: visit.name, tower: visit.state?.tower, floor: visit.floor, book: visit.data?.guestbook, placed: visit.pieces.map(({ item }) => item), set: visit.state?.towerDecor?.[0]?.guestbook }
      : { owner: me(), name: myName(), tower: towerApi.state(), floor: ownTowerFloor(), book: own.guestbook, placed: ownSaleRoom()?.decor.placed, set: ownSaleRoom()?.decor.guestbook, own: true };
    const { set, ...here } = at;
    engine.query?.('towerFloorShown', { ...here, x: set?.x, flip: set?.flip === true, hidden: set?.hidden === true, tower: visitedTowerName(at.name, at.tower), poles: currentPoles().map((p) => p.rx), groundY: FLOOR_Y }, engine);
  }

  function signpostX(layout) {
    // locations/home.js:212-218 puts the post at x -328: the home street's one signpost (homes-feature draws the
    // post and its Back to Ur arm), and the Mail Dispatcher stands past its left arms (home-street-fixtures).
    return fixtureSignpostX(layout);
  }

  function drawOwnSales() {
    const room = ownSaleRoom();
    if (!room) return;
    salesKey = salePlacementKey(room.decor.placed, room.roomX);
    drawSales(room.decor.placed.map((p) => ({ uid: p.id, classTsid: p.classTsid, upgradeId: p.upgradeId, x: room.roomX + p.x, y: p.y, source: p })), own.listed, { owner: true, tower: room.tower });
  }

  // —— My own home: the site's word ——

  async function loadOwn({ force = false } = {}) {
    if (own.loading || (!force && Date.now() - own.loadedAt < 4000)) return;
    own.loading = true;
    try {
      const [street, sales] = await Promise.all([site.street(me()), site.sales()]);
      own.neighbors = signpostArms(street?.signpost).filter(Boolean);
      // The quarter arm: my lot on any block (src/HomeStreet.php `quarter`), else none.
      own.quarter = normalizeHeld(street?.quarter);
      own.guestbook = street?.guestbook || null;
      own.listed = normalizeListings(sales?.listed);
      own.piles = normalizePiles(sales?.piles);
      own.loadedAt = Date.now();
      sendTokens(normalizeRestores(street?.restores));
      // G795: my Tower's floor under construction, shared once the server has it.
      own.towers = normalizeTowers(street?.towers);
      sendTokens(own.towers);
      registerOwnTower();
      applySales();
      // locations/home.js:35-37: coming home to a post with five friends on it.
      if (own.neighbors.length >= GOOD_NEIGHBOUR_AT) goodNeighbour();
    } catch (err) {
      console.warn('[home-street]', err?.message || err);
    } finally {
      own.loading = false;
    }
    const w = where();
    if (w && w !== 'visit') drawOwn();
  }

  /**
   * G778 (#360): a cultivation that just wore out (homes-feature wearItem) had no restoration on the
   * realtime server, so putting things in said "There is no such project here" (projects.go) until the
   * next load. Store the save that holds it, then ask the site for its token at once (a few times,
   * while the save is still on its way).
   */
  function ensureRestoreTokens(now) {
    if (own.loading || client.state !== 'online' || now - restoreAskAt < RESTORE_RETRY_MS) return;
    const missing = missingRestoreWires(homesFeature._state?.(), me(), own.tokens).filter((w) => (restoreAsked.get(w) || 0) < RESTORE_RETRIES);
    if (!missing.length) return;
    restoreAskAt = now;
    for (const w of missing) restoreAsked.set(w, (restoreAsked.get(w) || 0) + 1);
    flush(engine).catch(() => false).finally(() => loadOwn({ force: true }));
  }

  function goodNeighbour() {
    if (slice.five) return;
    slice.five = true;
    // home.js achievements_set('signpost', 'num_neighbors', 5).
    engine.resetAchievementCounter?.(GOOD_NEIGHBOUR_COUNTER);
    engine.achievement?.(GOOD_NEIGHBOUR_COUNTER, GOOD_NEIGHBOUR_AT);
    engine.save?.();
  }

  /** The realtime server's restorations at my home (or a visited one): each token once while it is fresh. */
  function sendTokens(restores) {
    if (client.state !== 'online') return;
    const now = Date.now();
    let sent = 0;
    for (const r of restores) {
      const at = own.tokens.get(r.job);
      if (at && now - at < TOKENS_FRESH_MS) continue;
      own.tokens.set(r.job, now);
      client.send('project_home', { token: r.token });
      sent += 1;
    }
    if (sent) setTimeout(() => globalThis.groddleProjects?.sync?.(), 400);
  }

  // —— G795: a Tower floor built together ——

  /** The shared project's hooks for a floor: where it is and what it opens, on my Tower or a friend's. */
  function registerTowerFloor(t, { mine, name = '', target = () => null } = {}) {
    if (projectApi.registered(t.job)) return true;
    const job = towerFloorProject(t.floor - 1, t.job);
    if (!job) return false;
    return projectApi.register(t.job, job, {
      kicker: mine ? 'Your Tower' : `${possessive(name)} Tower`,
      kindLabel: 'Tower Project',
      place: mine ? 'in your Tower' : `in ${possessive(name)} Tower`,
      iconUrl: BENCH_ART,
      target,
      // The project's own end (you put something in): the Tower grows now; home_tower_floor then finds it done.
      onDone: mine ? (eng) => { towerApi.finishShared(eng, t.floor); return ''; } : undefined,
      // Ours (Austin 2026-12-05): the owner's Cancel in the floor's window (a confirm first: home-tower-feature).
      action: mine ? { id: 'cancel-floor', label: 'Cancel this floor', run: (eng) => towerApi.confirmCancel(eng) } : undefined,
    });
  }

  /**
   * Ours (Austin 2026-12-05): my floor under construction as the realtime server shares it, for the
   * Cancel's confirm ({ wire, got }), or null when the floor is mine alone (the site keeps none:
   * openOwnTower's rule), so home-tower-feature cancels it in the save.
   */
  function ownTowerShared() {
    const tw = towerApi.state();
    const wire = tw?.built && tw.expanding ? towerFloorWire(me(), tw.floors) : '';
    if (!wire) return null;
    if (projectApi.registered(wire)) return { wire, got: projectApi.got(wire) };
    if (!own.towers.some((row) => row.job === wire) && own.loadedAt && (towerAsked.get(wire) || 0) >= RESTORE_RETRIES) return null;
    return { wire, got: { ...(tw.expansion || {}) } };
  }

  /**
   * The owner's confirmed Cancel of a shared floor: the save goes up and the site signs the floor
   * afresh, then the server is handed the token (it makes the floor first if nobody had) and the
   * cancel (project_home_drop: home_projects.go towerCancel). The floor goes when the server says
   * home_tower_cancelled; each giver's things come back as project_refund. A site that signs none
   * after all: the floor is mine alone, cancelled in the save.
   */
  function cancelOwnTower() {
    const info = ownTowerShared();
    if (!info) return false;
    if (client.state !== 'online') {
      engine.toast?.(T.towerCancelOffline, 3200);
      return true;
    }
    flush(engine).catch(() => false).finally(() => loadOwn({ force: true }).catch(() => {}).then(() => {
      const t = own.towers.find((row) => row.job === info.wire);
      if (!t && !projectApi.registered(info.wire)) {
        towerApi.cancelSolo(engine);
        return;
      }
      if (t) client.send('project_home', { token: t.token });
      client.send('project_home_drop', { job: info.wire });
    }));
    return true;
  }

  /** My floor under construction, as the site signed it: registered under the server's id. */
  function registerOwnTower() {
    const tw = towerApi.state();
    const wire = tw?.built && tw.expanding ? towerFloorWire(me(), tw.floors) : '';
    const t = wire ? own.towers.find((row) => row.job === wire) : null;
    if (t) projectApi.ready().then(() => registerTowerFloor(t, { mine: true }));
  }

  /**
   * My Workbench's construct (home-tower-feature, multiplayer): the shared floor when the server has
   * it (true); while it is on its way, the save goes up and the site is asked again (true, with a
   * line); null once the site has been asked enough and keeps none (no realtime secret), so the
   * Workbench runs the floor alone as before.
   */
  function openOwnTower() {
    const tw = towerApi.state();
    const wire = tw?.built && tw.expanding ? towerFloorWire(me(), tw.floors) : '';
    if (!wire) return null;
    if (projectApi.registered(wire)) {
      projectApi.open(engine, wire);
      return true;
    }
    const asked = towerAsked.get(wire) || 0;
    if (asked >= RESTORE_RETRIES && own.loadedAt && !own.towers.some((row) => row.job === wire)) return null;
    towerAsked.set(wire, asked + 1);
    engine.toast?.(T.towerReady, 3200);
    flush(engine).catch(() => false).finally(() => loadOwn({ force: true }).then(() => {
      if (projectApi.registered(wire)) projectApi.open(engine, wire);
    }));
    return true;
  }

  /** A friend's Workbench on their floor under construction: their shared floor (true), or null while it cannot be had. */
  function openVisitTower({ owner, name, target }) {
    const ownerId = Number(owner) || 0;
    if (!ownerId || client.state !== 'online') return null;
    (async () => {
      let towers = [];
      try {
        towers = normalizeTowers((await site.street(ownerId))?.towers);
      } catch (err) {
        console.warn('[home-street]', err?.message || err);
      }
      const t = towers.find((row) => row.owner === ownerId);
      if (!t) {
        engine.toast?.(T.towerNotNow, 3200);
        return;
      }
      await projectApi.ready();
      if (!registerTowerFloor(t, { mine: false, name, target: () => target })) return;
      sendTokens([t]);
      projectApi.open(engine, t.job);
    })();
    return true;
  }

  /** furn_sold, or a sale I missed: the piece leaves my house or Tower floor (once: the trade slice remembers op-o). */
  function applySales() {
    const st = homesFeature._state?.();
    const decor = st?.houseDecor;
    if (!decor) return;
    let changed = false;
    for (const pile of own.piles) {
      if (slice.sold.includes(pile.op)) continue;
      const receipt = engine.query?.('ledgerReceipt', `${pile.op}-o`, engine);
      noteSold(slice, pile.op);
      changed = true;
      // false: a load applied it already (the site's catch-up took the piece out).
      if (receipt === false || receipt == null) continue;
      const place = salePlaceOf(pile.uid);
      const room = place.tower != null ? st?.towerDecor?.[place.tower] || null : decor;
      const i = room?.placed ? room.placed.findIndex((p) => p.id === place.id && p.classTsid === pile.class) : -1;
      if (i >= 0) {
        room.placed.splice(i, 1);
        for (const p of room.placed) if (p.on === place.id) p.on = null;
      } else if (decor.storage[pile.class] > 0) {
        decor.storage[pile.class] -= 1;
        if (decor.storage[pile.class] <= 0) delete decor.storage[pile.class];
      } else if (countItem(engine.inv, pile.class) > 0) {
        removeItem(engine.inv, pile.class, 1);
      }
      own.listed.delete(pile.uid);
      changed = true;
    }
    if (changed) {
      engine.save?.();
      const w = where();
      if (w === 'house' || w === 'tower') engine.refreshHomeScene?.();
    }
  }

  // —— Visiting ——

  /** I1220: the visited street's answer, asked for as its loading card goes up, so the arrival need not ask again. */
  let early = null;
  function takeEarly(owner) {
    const e = early;
    early = null;
    return e?.owner === owner && Date.now() - e.at < EARLY_KEEP_MS ? e.answer : null;
  }

  /**
   * I1220: a promise of the faces for a home street's loading card: the friends on `owner`'s signpost (0: my own),
   * as the post itself shows them, less anyone I block. [{ name, faceUrl }].
   */
  function neighbourFaces(owner) {
    let arms;
    if (owner > 0) {
      const answer = site.street(owner);
      early = { owner, at: Date.now(), answer };
      arms = answer.then((data) => data?.signpost);
    } else arms = own.neighbors ? Promise.resolve(own.neighbors) : site.signpost().then((a) => a?.neighbors);
    return arms.then((list) => signpostFaces(list, (id) => globalThis.groddleBuddies?.isIgnoring?.(id) === true)).catch(() => []);
  }

  async function onVisit(info) {
    // Ticket 51: the storage feature draws the visited house's cabinets and boxes (a Tower floor called it directly).
    if (info.room !== 'tower') engine.query?.('homeStorageVisit', info, engine);
    // R5 (G1313): an upper floor of the house (floor 1 or 2) is the house too, its x its own; its Note
    // Poles, sales and restorations are the ground floor's and the yard's, so none show up there.
    // I422: a built Tower floor (room === 'tower', !construction) shows its furniture for sale.
    visit = { owner: info.owner, name: info.name, room: info.room, floor: info.room === 'interior' || info.room === 'tower' ? Number(info.floor) || 0 : 0, construction: info.room === 'tower' && info.construction === true, key: info.key === true, via: String(info.via || ''), fromLot: info.fromLot || null, view: info.view, data: null, listed: new Map(),
      pieces: info.spots?.pieces || [], roomX: Number(info.spots?.roomX) || 0, houseX: 0, door: info.room === 'street' ? info.spots?.door || null : null };
    const v = visitorHomeState(info.view);
    visit.houseX = homeStreetLayout(v.cult).houseX;
    visit.yardHouseX = homeStreetLayout(v.backCult).houseX;
    visit.state = v;
    clearDrawn();
    drawn.where = 'visit';
    const owner = visit.owner;
    const room = visit.room;
    const floor = visit.floor;
    let data;
    try {
      data = await (takeEarly(owner) || site.street(owner));
    } catch (err) {
      console.warn('[home-street]', err?.message || err);
      return;
    }
    if (!visit || visit.owner !== owner || visit.room !== room || visit.floor !== floor || where() !== 'visit') return;
    visit.data = data;
    visit.listed = normalizeListings(data?.sales);
    drawVisit();
  }

  function drawVisit() {
    if (!visit?.data || where() !== 'visit') return;
    if (visit.room === 'tower') {
      if (visit.construction) return;
      drawSales(visit.pieces.map(({ item, box }) => ({ uid: Number(item.id), classTsid: item.classTsid, upgradeId: item.upgradeId, x: visit.roomX + Number(item.x), y: Number(item.y), box })), visit.listed, { owner: false, tower: visit.floor });
      drawPoles();
      towerFloorShown();
      publish();
      return;
    }
    if (visit.floor > 0) {
      drawPoles(); // I880
      publish();
      return;
    }
    for (const e of drawn.protos.values()) drop(e);
    drawn.protos = new Map();
    if (visit.room === 'street') {
      const layout = homeStreetLayout(visit.state.cult);
      // #1918: when visiting a hidden-name Quarter house directly from its lot, still draw the return arm back to that Quarter block.
      const held = normalizeHeld(visit.data.quarter) || (visit.via === 'lot' ? normalizeHeld(visit.fromLot) : null);
      drawSignpost(signpostX(layout), STREET_GROUND_Y, signpostArms(visit.data.signpost).filter(Boolean), { owner: false, held, ownerName: visit.name || '' });
      drawApartmentMark();
    }
    drawPoles();
    if (visit.room === 'interior') {
      drawSales(visit.pieces.map(({ item, box }) => ({ uid: Number(item.id), classTsid: item.classTsid, upgradeId: item.upgradeId, x: visit.roomX + Number(item.x), y: Number(item.y), box })), visit.listed, { owner: false, tower: null });
    }
    drawVisitProtos();
    publish();
  }

  /**
   * #1024 (ours, Austin 2026-12-05; inventions friend-apartment-door): the apartment the owner of the
   * home street I visit holds (the site's HomeStreet `apartment`), or null: on their home street only,
   * never my own (where() 'visit'), and only as the site tells it (none while they hide their name on
   * its door from me, Quarter::apartmentFor).
   */
  function visitApartment() {
    if (where() !== 'visit' || visit?.room !== 'street' || visit.floor > 0) return null;
    return friendApartment(visit.data?.apartment);
  }

  /** Their house door's verb after Go inside / Knock: to their apartment's door. */
  function apartmentDoorVerbs() {
    const apt = visitApartment();
    if (!apt) return null;
    return [{ id: GO_APARTMENT, label: APARTMENT_TEXT.friendVerb(possessive(visit.name)), tooltip: APARTMENT_TEXT.friendTip(apt.label), enabled: true, reason: '' }];
  }

  function goApartment() {
    const apt = visitApartment();
    if (!apt) return false;
    if (engine.query?.('friendApartmentGo', { street: apt.tsid, lot: apt.lot }, engine) == null) notice(QUARTER_TEXT.off, 2600);
    return true;
  }

  /**
   * The small tower at their door (Tiny Speck's tower decos, as the Home window pictures your own:
   * js/apartment-tower-look.js towerMark), over the door's top, clear of the house's number plaque
   * beside it, so a visitor can tell they have an apartment. Only while they hold one.
   */
  function drawApartmentMark() {
    drop(drawn.aptMark);
    drawn.aptMark = null;
    const apt = visitApartment();
    const door = visit?.door;
    if (!apt || !door || !Number.isFinite(door.x) || !engine.PIXI || !engine.entityLayer) return;
    const box = towerMark(engine.PIXI, apt.tower, { h: APT_MARK.h, restored: engine.query?.('apartmentTowerRestored', apt.tower) === true });
    // The door's hit box reaches from the ground to the door piece's top (homes-feature visitor populate).
    // #2122: lift the mark above the house roof/gable too so hovering the house never hits "<Owner>'s apartment".
    const doorH = Number(door.height) > 0 ? Number(door.height) : 150;
    const houseTop = visit?.state?.house
      ? Math.max(0, -(houseLot(visit.state.house.chassis, visit.state.house.config, visit.state.house.facingRight)?.bounds?.t || 0))
      : 0;
    const clearance = Math.max(doorH + APT_MARK.gap, houseTop > 0 ? houseTop + APT_MARK.roofGap : 0);
    box.x = Math.round(door.x);
    box.y = Math.round((Number.isFinite(door.y) ? door.y : STREET_GROUND_Y) - clearance);
    box.zIndex = 10;
    box.eventMode = 'none';
    // #1026: hovered and clicked as their Tower is (the box's bottom middle at its foot: js/pick.js spriteWorldHitBox).
    box._worldHitW = Math.max(APT_MARK.h, Number(box._markW) || 0) + APT_MARK.pad * 2;
    box._worldHitH = APT_MARK.h + APT_MARK.pad * 2;
    box._worldHitBelow = APT_MARK.pad;
    engine.entityLayer.addChild(box);
    const target = addTarget({ classId: APT_MARK_CLASS, label: APARTMENT_TEXT.friendMark(possessive(visit.name)), subtitle: apt.label, sprite: box, state: { owner: visit.owner, tsid: apt.tsid, lot: apt.lot } });
    drawn.aptMark = { box, apt, target };
  }

  /** #2241: locate the proto container drawn by homes-feature drawVisitorYard so our hit box matches its exact (x, y, depth). */
  function findDrawnProto(id, protoClass) {
    for (const child of engine.entityLayer?.children || []) {
      const vp = child?._visitProto;
      if (vp && Number(vp.id) === Number(id) && vp.protoClass === protoClass && !child.destroyed) return vp;
    }
    return null;
  }

  /** #2241: fallback ground Y for a proto when drawVisitorYard's container is absent (e.g., unit tests). */
  function fallbackProtoY(yard, rx, defaultY) {
    const base = String(yard || '').split(':')[0];
    if (base === 'bog_cellar') return BOG_CELLAR_BED.groundY;
    if (base === 'balcony') return balconySpotY(rx);
    if (base === 'tree') return treehouseYard().floorY;
    if (base === 'back' || base === 'lot') return BACK_YARD_GROUND_Y;
    return defaultY;
  }

  /** A friend's worn-out cultivations here: their shared Restore project (quest.js type 5), across all home types (#2241). */
  function drawProtosFor({ data, room, floor = 0, name = 'Someone', cult = null, houseX = 0, groundY = STREET_GROUND_Y }) {
    for (const e of drawn.protos.values()) drop(e);
    drawn.protos = new Map();
    repairBubbles.clear();
    const restores = normalizeRestores(data?.restores).filter((r) => restoreYardMatchesPlace(r.yard, room, floor));
    if (!restores.length || !engine.PIXI) return;
    const { PIXI } = engine;
    const bubbles = [];
    for (const r of restores) {
      const vp = findDrawnProto(r.item, r.proto);
      let x;
      let y;
      let depth = null;
      if (vp) {
        x = vp.x;
        y = vp.y;
        depth = vp.depth ?? null;
      } else {
        const item = (cult?.items || []).find((row) => Number(row.id) === r.item && row.depleted);
        const rx = item ? Number(item.rx) : (Number.isFinite(r.rx) ? r.rx : null);
        if (rx == null) continue;
        x = houseX + rx;
        y = fallbackProtoY(r.yard, rx, groundY);
        depth = r.yard === 'balcony' || r.yard.startsWith('balcony:') ? balconySpotDepth(rx) : null;
      }
      if (!registerVisitRestore(r, name)) continue;
      const art = PROTO_DEPLETED_ART[r.proto];
      const [, ox, oy, w, h] = art || ['', 40, 60, 80, 60];
      const box = new PIXI.Container();
      box.x = Math.round(x);
      box.y = y + 6;
      box.zIndex = depthZ(15, depth);
      box.addChild(hitBox(PIXI, -ox, -oy, w, h));
      box._worldHitW = w;
      box._worldHitH = h;
      engine.entityLayer.addChild(box);
      const label = cultivationDef(r.proto)?.label || 'Worn out';
      // #341: the hit box has no art of its own; the chooser shows the proto's worn-out frame.
      const chooserIcon = art ? `assets/sprites/cultivation/proto/${art[0]}` : null;
      const target = addTarget({ classId: CLASS_PROTO, label, subtitle: T.wornOut, sprite: box, chooserIcon, state: { wire: r.job } });
      drawn.protos.set(r.job, { target, wire: r.job });
      bubbles.push({ job: r.job, x: box.x, top: box.y - oy });
    }
    repairBubbles.show(engine, bubbles);
    sendTokens(restores);
  }

  function drawVisitProtos() {
    if (!visit?.data) return;
    drawProtosFor({
      data: visit.data,
      room: visit.room,
      floor: visit.floor,
      name: visit.name,
      cult: visit.room === 'interior' ? visit.state.backCult : visit.state.cult,
      houseX: visit.room === 'interior' ? visit.yardHouseX : visit.houseX,
      groundY: visit.room === 'interior' ? BACK_YARD_GROUND_Y : STREET_GROUND_Y,
    });
  }

  function drawRoomVisitProtos() {
    if (!roomVisit?.data) return;
    drawProtosFor({
      data: roomVisit.data,
      room: roomVisit.room,
      floor: roomVisit.floor,
      name: roomVisit.name,
      groundY: roomVisit.room === 'lot' ? BACK_YARD_GROUND_Y : STREET_GROUND_Y,
    });
  }

  async function loadRoomVisit(seen, tsid) {
    const place = placeName(seen.room, seen.floor);
    if (!place) return;
    roomVisit = { owner: seen.owner, name: '', room: seen.room, floor: seen.floor, place, tsid, data: null };
    try {
      const data = await site.street(seen.owner, place);
      if (!roomVisit || roomVisit.tsid !== tsid || engine.streetTsid !== tsid) return;
      roomVisit.data = data;
      roomVisit.name = data?.owner?.name || engine.query?.('homeVisitHere', engine)?.name || 'Someone';
      drawRoomVisitProtos();
      publish();
    } catch (err) {
      console.warn('[home-street]', err?.message || err);
    }
  }

  /** projectApi: the friend's restoration under the server's id, so the board's shared path runs it. */
  function registerVisitRestore(r, ownerName = visit?.name || roomVisit?.name || 'Someone') {
    if (projectApi.registered(r.job)) return true;
    const cat = projectApi.catalog?.();
    const rest = cat?.restorations?.[r.proto];
    if (!rest) return false;
    const first = cat.classes[rest.phases[0].classTsid];
    const name = ownerName;
    const job = {
      kind: 'restore',
      title: first?.title || rest.label,
      label: cultivationDef(r.proto)?.label || rest.label,
      desc: restoreDescription(r.proto),
      phases: rest.phases,
      divisor: 1,
      rewardMultiplier: r.mult,
      wire: r.job,
    };
    return projectApi.register(r.job, job, {
      kicker: T.restoreKicker(name, r.yard),
      place: T.restorePlace(name, r.yard),
      iconUrl: `assets/sprites/cultivation/proto/${PROTO_DEPLETED_ART[r.proto]?.[0] || `${r.proto}.webp`}`,
      target: () => drawn.protos.get(r.job)?.target || null,
    });
  }

  // —— Verbs ——

  function verbsFor(target) {
    const w = where();
    if (target.classId === CLASS_SIGNPOST) {
      const arms = drawn.signpost?.neighbors || [];
      // The arm to the home you stand on is locked. Report 114: ask where(), not the visit alone,
      // which outlives the trip home (left() runs on a street clear, before the home's tsid is set).
      const here = w === 'visit' ? visit.owner : 0;
      const out = arms.map((n) => ({ id: `sign_go_${n.position}`, label: T.goVerb(n.name), tooltip: homeStreetName(n.name), enabled: n.id !== here, reason: '' }));
      const q = drawn.signpost?.quarter;
      if (q) out.push({ id: 'sign_quarter', label: QUARTER_TEXT.armVerb(q.label), tooltip: q.tip, enabled: true, reason: '' });
      if (w === 'street') out.push({ id: 'sign_edit', label: T.editVerb, tooltip: T.editTip, enabled: true, reason: '' });
      return out;
    }
    if (target.classId === CLASS_POLE) {
      const e = [...drawn.poles.values()].find((p) => p.target === target);
      if (!e) return [];
      if (w === 'visit') return poleVerbs({ owner: false, hasNote: Boolean(e.pole.note) });
      return poleVerbs({
        owner: true,
        hasNote: Boolean(e.pole.note),
        notes: writtenCarriedNotes(engine).length,
        packFull: packPickupFull(engine, poleTake(e.pole)),
        noteFull: e.pole.note ? packPickupFull(engine, POLE_NOTE_TAKE) : '',
        editWhy: e.pole.note ? noteWriteWhy(engine, carriedFromPole(e.pole.note, me())) : '',
      });
    }
    if (target.classId === CLASS_SALE) {
      const e = drawn.sales.get(target.state?.uid);
      if (!e) return [];
      const ownRoom = w === 'house' || w === 'tower';
      // G369: the piece's own menu has its style too, for its owner (home-feature pieceStyleVerb).
      const style = w === 'house' ? homesFeature.pieceStyleVerb?.(e.uid, engine) : null;
      const towerStyle = !style && w === 'tower' ? homesFeature.pieceStyleVerb?.(e.uid, engine) : null;
      const verbs = saleVerbs({ owner: ownRoom, listing: e.listing, full: storageHasContents(e.row) });
      const extra = style || towerStyle;
      return extra ? [...verbs, extra] : verbs;
    }
    if (target.classId === CLASS_PILE) return [{ id: 'pile_collect', label: T.collectVerb, tooltip: T.collectTip, enabled: true, reason: '', primary: true }];
    if (target.classId === CLASS_PROTO) return [{ id: 'restore', label: T.restoreVerb, tooltip: T.restoreTip, enabled: true, reason: '', primary: true }];
    // #1026: the apartment mark's one verb, the house door's apartment row (a menu of one, as their Tower's Enter).
    if (target.classId === APT_MARK_CLASS) return apartmentDoorVerbs() || [];
    return [];
  }

  function runVerb(target, verbId) {
    if (verbId.startsWith('sign_go_')) {
      const n = (drawn.signpost?.neighbors || []).find((a) => `sign_go_${a.position}` === verbId);
      if (n) engine.query?.('visitHome', n.id, n.name, engine);
      return true;
    }
    if (verbId === 'sign_quarter') {
      const q = drawn.signpost?.quarter;
      if (q && engine.query?.('quarterGo', q.held, engine) == null) notice(QUARTER_TEXT.off, 2600);
      return true;
    }
    if (verbId === 'sign_edit') return openSignpost(), true;
    if (target.classId === CLASS_POLE) return runPole(target, verbId), true;
    if (target.classId === CLASS_SALE && (verbId === 'upgrade' || verbId === 'change_style')) {
      const style = homesFeature.pieceStyleVerb?.(target.state?.uid, engine);
      if (style?.enabled) homesFeature.openPieceStyle(target.state?.uid, engine);
      else if (style?.reason) engine.toast?.(style.reason, 2600);
      return true;
    }
    if (target.classId === CLASS_SALE) return runSale(target, verbId), true;
    if (target.classId === CLASS_PILE) return collectPile(target.state?.op), true;
    if (target.classId === CLASS_PROTO) return projectApi.open(engine, target.state?.wire), true;
    if (target.classId === APT_MARK_CLASS && verbId === GO_APARTMENT) return goApartment(), true;
    return false;
  }

  // —— The signpost dialog (SignpostDialog.as) ——
  const style = el('style', { id: 'hs-css' });
  style.textContent = STYLE + FRIENDS_SIGNPOST_STYLE;
  document.head.append(style);
  const shade = el('div', { class: 'hs-shade', hidden: true, 'data-hs-shade': '' });
  const panel = el('div', { class: 'hs-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hs-title', 'data-hs-panel': '' });
  shade.append(panel);
  document.body.append(shade);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) closePanel(); });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closePanel();
  });
  let panelKind = '';

  function closePanel() {
    shade.hidden = true;
    shade.classList.remove('is-beside', 'is-row');
    panel.style.left = '';
    panel.style.top = '';
    panelKind = '';
    engine.setData?.('hsPanel', '');
    // I841: every way out but Save (Cancel, Escape, a click outside, another window) puts the saved look back.
    if (poleDraft) {
      poleDraft = null;
      drawPoles();
    }
  }

  function openPanel(kind, title, build) {
    if (poleDraft) closePanel();
    panel.replaceChildren();
    const x = el('button', { type: 'button', class: 'hs-close', 'aria-label': 'Close' }, '×');
    x.addEventListener('click', closePanel);
    panel.append(x, el('h2', { id: 'hs-title' }, title));
    build(panel);
    panelKind = kind;
    shade.hidden = false;
    engine.setData?.('hsPanel', kind);
    panel.querySelector('input, select, button.hs-act')?.focus();
  }

  function panelNote(text) {
    let n = panel.querySelector('.hs-note');
    if (!n) {
      n = el('p', { class: 'hs-note', role: 'status' });
      panel.append(n);
    }
    n.textContent = text || '';
  }

  /** The arms, or (`choosingFor`) the friends one can hold. `at`: the arm the keyboard is put on, the one just seen to. */
  function openSignpost(choosingFor = null, at = 0) {
    if (where() !== 'street') return notice(T.notAtHome, 2600);
    const arms = signpostArms(own.neighbors || []);
    openPanel('signpost', T.editTitle, (p) => {
      if (choosingFor != null) {
        p.append(el('p', {}, arms[choosingFor] ? T.chooseInstead(arms[choosingFor].name) : T.chooseFriend));
        const friends = signpostCandidates(globalThis.groddleBuddies?.list?.buddies || [], own.neighbors || []);
        if (!friends.length) p.append(el('p', {}, T.noFriends));
        const ul = el('ul', { 'data-hs-friends': '' });
        for (const f of friends) {
          const li = el('li');
          li.append(el('span', { class: 'hs-what' }, f.name));
          const b = el('button', { type: 'button', class: 'hs-act', 'data-hs-pick': String(f.id) }, 'Add');
          b.addEventListener('click', () => addNeighbor(choosingFor, f));
          li.append(b);
          ul.append(li);
        }
        p.append(ul);
        const actions = el('div', { class: 'hs-actions' });
        const back = el('button', { type: 'button', class: 'hs-act' }, 'Back');
        back.addEventListener('click', () => openSignpost(null, choosingFor));
        actions.append(back);
        p.append(actions);
        return;
      }
      p.append(el('p', { class: 'hs-post-how' }, T.signHow), friendsSignpost(el, { arms, busy, T, onSign: (i) => openSignpost(i), onRemove: confirmRemove }));
      const actions = el('div', { class: 'hs-actions' });
      const done = el('button', { type: 'button', class: 'hs-act' }, T.done);
      done.addEventListener('click', closePanel);
      actions.append(done);
      p.append(actions);
    });
    if (choosingFor == null) panel.querySelector(`[data-hs-arm="${at}"] .hs-sign`)?.focus();
  }

  async function signpostChange(run, ok, at) {
    if (busy) return;
    busy = true;
    let changed = false;
    try {
      const answer = await run();
      own.neighbors = signpostArms(answer?.neighbors).filter(Boolean);
      ok?.(answer);
      if (answer?.five === true || own.neighbors.length >= GOOD_NEIGHBOUR_AT) goodNeighbour();
      client.send('home_refresh', { what: 'signpost' });
      changed = true;
    } catch (err) {
      panelNote(err?.message || T.couldNotAdd);
      notice(err?.message || T.couldNotAdd, 3000);
    } finally {
      busy = false;
      if (where() === 'street') drawOwn();
    }
    // Ticket 56: back to the arms once the change is done, so their Add and Remove buttons are live
    // (drawn while still busy, they stayed disabled until the panel was closed and opened again).
    if (changed) openSignpost(null, at);
  }

  function addNeighbor(position, friend) {
    return signpostChange(() => site.addNeighbor(position, friend.id), () => engine.pushActivity?.(`You put ${homeStreetName(friend.name)} on your signpost.`), position);
  }

  function confirmRemove(n) {
    const yes = () => signpostChange(() => site.removeNeighbor(n.position), () => engine.pushActivity?.(`You took ${homeStreetName(n.name)} off your signpost.`), n.position);
    if (!engine.prompt) return yes();
    closePanel();
    engine.prompt({ modal: true, text: T.removeConfirm(n.name), choices: [{ label: T.yes, value: true }, { label: T.no, value: false }], onChoice: (v) => (v === true ? yes() : openSignpost(null, n.position)) });
    return true;
  }

  // —— Note Poles ——

  function poleOf(target) {
    return [...drawn.poles.values()].find((p) => p.target === target)?.pole || null;
  }

  function myPole(id) {
    return slice.poles.find((p) => p.id === id) || null;
  }

  function runPole(target, verbId) {
    const pole = poleOf(target);
    if (!pole) return;
    if (verbId === 'pole_read') return readPole(pole, where() !== 'visit');
    if (where() === 'visit') return;
    const mine = myPole(pole.id);
    if (!mine) return;
    if (verbId === 'pole_edit') return writeOnPole(mine, { startEdit: true });
    if (verbId === 'pole_take') return takePoleNote(mine);
    if (verbId === 'pole_flip') return flipPole(mine);
    if (verbId === 'pole_post') return postOnPole(mine);
    if (verbId === 'pole_customize') return customizePole(mine);
    if (verbId === 'pole_pickup') return pickUpPole(mine);
  }

  /** note_pole.js readHelper: the note_view, read-only for anyone but the owner. */
  function readPole(pole, owner) {
    if (!pole.note) return notice(T.nothingPosted, 2400);
    if (owner) return writeOnPole(myPole(pole.id));
    const when = pole.note.at ? new Date(pole.note.at).toLocaleDateString() : '';
    const by = pole.note.by?.name ? `${pole.note.by.name}${when ? ` · ${when}` : ''}` : when;
    openNoteView({ kicker: T.pole, title: pole.note.title || T.aNote, body: pole.note.body, byline: by, reason: T.notYours, editable: false });
    engine.setData?.('hsRead', pole.note.title || T.aNote);
    engine.pushActivity?.(`You read ${possessive(visit?.name || 'their')} Note Pole.`);
  }

  /**
   * #1861: the owner's note_view on the pole, writable as Glitch's was (readHelper 419-465): with
   * Penpersonship and a working Quill, and only on words of their own (onInputBoxResponse 325-352: another
   * last_editor is refused, one use of the Quill). `startEdit` opens it at the writing (Edit note, ours).
   */
  function writeOnPole(pole, { startEdit = false } = {}) {
    if (!pole?.note) return notice(T.nothingPosted, 2400);
    const words = carriedFromPole(pole.note, me());
    if (startEdit) {
      const why = noteWriteWhy(engine, words);
      if (why) return notice(why, 2400);
    }
    readNoteWords(engine, words, {
      kicker: T.pole,
      startEdit,
      // A pole keeps no blank note: taking it off is how it goes.
      check: (title, body) => (String(title).trim() || String(body).trim() ? '' : T.blankNote),
      save: (next) => {
        const mine = myPole(pole.id);
        const note = mine?.note ? asPoleNote(next) : null;
        if (!note) return;
        mine.note = note;
        saved('poles');
        drawPoles();
      },
    });
    engine.setData?.('hsRead', pole.note.title || T.aNote);
    return undefined;
  }

  /** A carried note as the pole keeps it, its writer named (me, the name it carries, or a buddy's). */
  function asPoleNote(note) {
    return poleNoteFrom(note, { me: { id: me(), name: myName() }, nameOf: (id) => (globalThis.groddleBuddies?.list?.buddies || []).find((b) => Number(b.id) === id)?.name || '' });
  }

  /** The posted note, back in the pack as it was: its title, words, writer and copier. */
  function noteToPack(note) {
    giveCarriedNote(engine, carriedFromPole(note, me()));
  }

  /** #1861 (ours): the note off the pole and into the pack; a full pack refuses and it stays up. */
  function takePoleNote(pole) {
    if (!pole.note) return notice(T.nothingPosted, 2400);
    if (packPickupRefused(engine, POLE_NOTE_TAKE)) return undefined;
    const note = pole.note;
    pole.note = null;
    noteToPack(note);
    engine.pushActivity?.(T.tookNote(note.title));
    saved('poles');
    drawPoles();
    return undefined;
  }

  /** note_pole.js flip 90-122: turned the other way round. */
  function flipPole(pole) {
    pole.cfg = poleConfig({ ...pole.cfg, flip: !pole.cfg.flip });
    saved('poles');
    drawPoles();
  }

  /** note_pole.js post 117-171: the note leaves the pack; one already there comes back. */
  function postOnPole(pole) {
    const notes = writtenCarriedNotes(engine);
    if (!notes.length) return notice(T.noNotes, 2400);
    const post = (id) => {
      const note = takeCarriedNote(engine, id);
      if (!note) return;
      if (pole.note) {
        noteToPack(pole.note);
        engine.pushActivity?.(T.backInPack);
      }
      pole.note = asPoleNote(note);
      engine.pushActivity?.(T.posted(pole.note.title));
      saved('poles');
      drawPoles();
    };
    if (notes.length === 1) return post(notes[0].id);
    openNotePicker({ kicker: T.pole, title: 'Which note?', notes: notes.map((n) => ({ id: n.id, title: n.title })), onPick: post });
    return undefined;
  }

  /** I841: the Customize window beside its pole, as Glitch's (ItemstackConfigDialog.as _place 253-271); over or under it on a phone (ours). */
  function placeByPole() {
    const spr = poleDraft && drawn.poles.get(poleDraft.id)?.target?.sprite;
    const page = engine.canvas?.getBoundingClientRect?.();
    const screenW = engine.renderer?.screen?.width;
    if (!spr || spr.destroyed || !page || !screenW) return;
    // The hit box, the last child, is the same whatever look is tried; the widest art is POLE_ART_W across it.
    const b = spr.children[spr.children.length - 1].getBounds();
    const k = page.width / screenW;
    const half = (b.width * k * POLE_ART_W) / 52 / 2;
    const midX = page.left + (b.x + b.width / 2) * k;
    const at = { left: midX - half, top: page.top + b.y * k, right: midX + half, bottom: page.top + (b.y + b.height) * k };
    const pad = getComputedStyle(shade);
    const view = { left: 8, top: Math.max(8, parseFloat(pad.paddingTop) - 8), right: globalThis.innerWidth - 8, bottom: globalThis.innerHeight - Math.max(8, parseFloat(pad.paddingBottom) - 8) };
    shade.classList.add('is-beside');
    const size = (row) => {
      shade.classList.toggle('is-row', row);
      return { w: panel.offsetWidth, h: panel.offsetHeight };
    };
    const to = besidePole(at, size(false), size(true), view);
    shade.classList.toggle('is-row', to.row);
    panel.style.left = `${to.left}px`;
    panel.style.top = `${to.top}px`;
  }
  globalThis.addEventListener?.('resize', placeByPole);

  function customizePole(pole) {
    openPanel('customize', T.customizeTitle, (p) => {
      const pick = (label, name, values, current) => {
        const l = el('label', {}, label);
        const s = el('select', { [`data-hs-${name}`]: '' });
        for (const v of values) {
          const o = el('option', { value: v }, v);
          if (v === current) o.selected = true;
          s.append(o);
        }
        l.append(s);
        parts.append(l);
        s.addEventListener('change', tryOn);
        return s;
      };
      const parts = el('div', { class: 'hs-parts' });
      const picked = () => poleConfig({ ...(myPole(pole.id) || pole).cfg, pole: poleSel.value, sign: signSel.value, size: sizeSel.value });
      const tryOn = () => {
        if (!poleDraft) return;
        poleDraft.cfg = picked();
        drawPoles();
      };
      p.append(parts);
      const poleSel = pick(T.poleLabel, 'pole', Array.from({ length: POLE_STYLES }, (_, i) => String(i + 1)), pole.cfg.pole);
      const signSel = pick(T.signLabel, 'sign', Array.from({ length: POLE_SIGNS }, (_, i) => String(i + 1)), pole.cfg.sign);
      const sizeSel = pick(T.sizeLabel, 'size', POLE_SIZES, pole.cfg.size);
      const actions = el('div', { class: 'hs-actions' });
      const cancel = el('button', { type: 'button', class: 'hs-act' }, T.cancel);
      cancel.addEventListener('click', closePanel);
      const save = el('button', { type: 'button', class: 'hs-act', 'data-hs-save': '' }, T.save);
      save.addEventListener('click', () => {
        const mine = myPole(pole.id);
        if (mine) mine.cfg = picked();
        closePanel();
        if (mine) saved('poles');
        drawPoles();
      });
      actions.append(cancel, save);
      p.append(actions);
    });
    poleDraft = { id: pole.id, cfg: pole.cfg, x: engine.player?.x || 0 };
    drawPoles();
    placeByPole();
  }

  /**
   * takeable pickup (note_pole.js canPickup: at home). The posted note comes back to the pack (ours: a pack item
   * keeps no note). #1861: the pole's look goes with it, on its copy (js/copy-tags.js `pole`), as Glitch's
   * instanceProps stayed on the item.
   */
  function pickUpPole(pole) {
    if (packPickupRefused(engine, poleTake(pole))) return;
    slice.poles = slice.poles.filter((p) => p.id !== pole.id);
    addItem(engine.inv, NOTE_POLE_CLASS, 1);
    if (engine.toolState) setCopyTag(engine.toolState, NOTE_POLE_CLASS, countItem(engine.inv, NOTE_POLE_CLASS) - 1, poleLook(pole.cfg));
    if (pole.note) {
      noteToPack(pole.note);
      engine.pushActivity?.(T.backInPack);
    }
    engine.refreshPack?.();
    engine.pushActivity?.('You picked up a Note Pole.');
    saved('poles');
    drawPoles();
  }

  /** note_pole.js place: only at home (street, house, or a finished Tower floor); it stands where you are, looking as it did (#1861). `copy`: the pole picked in the pack. */
  function placePole(copy = null) {
    const w = where();
    if (w !== 'street' && w !== 'house' && w !== 'tower' && w !== 'upper') return notice(T.placeHome, 2600);
    if (countItem(engine.inv, NOTE_POLE_CLASS) < 1) return false;
    if (slice.poles.length >= POLES_MAX) return notice('You have a lot of Note Poles out already.', 2600);
    const geo = ownGeometry();
    const x = Math.round(engine.player?.x || 0);
    const rx = x - (w === 'street' ? geo.street.houseX : w === 'house' ? geo.house.roomX : 0);
    let look = null;
    if (engine.toolState) {
      const at = copyForVerb(engine.toolState, NOTE_POLE_CLASS, copy);
      look = copyTag(engine.toolState, NOTE_POLE_CLASS, at);
      engine.query?.('packTakeUnit', NOTE_POLE_CLASS, at, 1, engine);
      takeToolCopy(engine.toolState, NOTE_POLE_CLASS, { copy: at });
    }
    removeItem(engine.inv, NOTE_POLE_CLASS, 1);
    engine.refreshPack?.();
    slice.poles.push({ id: slice.nextPole, room: w === 'upper' ? 'house' : w, ...(w === 'tower' ? { floor: ownTowerFloor() } : w === 'upper' ? { floor: ownUpperFloor() } : {}), rx, cfg: poleConfig(look || {}), note: null });
    slice.nextPole += 1;
    engine.pushActivity?.('You put a Note Pole here.');
    saved('poles');
    drawPoles();
    return true;
  }

  /** The save first, then everyone at my home reads the site again (homes_street.go home_refresh). */
  async function saved(what) {
    engine.save?.();
    publish();
    try {
      await flush(engine);
    } catch { /* the refresh still goes; visitors read the last stored save */ }
    client.send('home_refresh', { what });
  }

  // —— Furniture for sale ——

  function runSale(target, verbId) {
    const e = drawn.sales.get(target.state?.uid);
    if (!e) return;
    if (verbId === 'furn_set_price' || verbId === 'furn_edit_price') return priceDialog(e);
    if (verbId === 'furn_dont_sell') return setPrice(e, 0);
    if (verbId === 'furn_buy') return buy(e);
  }

  /** set_sale_price's input (furniture_bed.js 149-163): Price, digits only, at most 6, Set price. */
  function priceDialog(e) {
    openPanel('price', T.priceTitle, (p) => {
      p.append(el('p', {}, e.label));
      const row = el('label', { class: 'hs-price' }, '');
      const input = el('input', { type: 'text', inputmode: 'numeric', maxlength: '6', 'data-hs-price': '', 'aria-label': T.priceTitle });
      input.value = String(e.listing?.price || 1);
      input.addEventListener('input', () => { input.value = input.value.replace(/[^0-9]/g, '').slice(0, 6); });
      row.append(input, document.createTextNode('currants'));
      p.append(row);
      const actions = el('div', { class: 'hs-actions' });
      const cancel = el('button', { type: 'button', class: 'hs-act' }, T.cancel);
      cancel.addEventListener('click', closePanel);
      const ok = el('button', { type: 'button', class: 'hs-act', 'data-hs-setprice': '' }, T.setPrice);
      ok.addEventListener('click', () => {
        const price = parsePrice(input.value);
        if (price == null) return panelNote('Name a price of 1 to 999999 currants.');
        closePanel();
        return setPrice(e, price);
      });
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ok.click(); });
      actions.append(cancel, ok);
      p.append(actions);
    });
  }

  async function setPrice(e, price) {
    if (busy) return false;
    busy = true;
    try {
      // The site checks the stored house or Tower floor: what is placed now must be saved first.
      await flush(engine);
      const siteUid = e.siteUid || e.uid;
      const answer = price > 0 ? await site.price(siteUid, price) : await site.dontSell(siteUid);
      own.listed = normalizeListings(answer?.listed);
      own.piles = normalizePiles(answer?.piles);
      notice(price > 0 ? T.forSale(e.label, price) : T.stopped(e.label), 3000);
      client.send('home_refresh', { what: 'tags' });
      return true;
    } catch (err) {
      notice(err?.message || T.failed, 3200);
      return false;
    } finally {
      busy = false;
      const w = where();
      if (w === 'house' || w === 'tower') drawOwnSales();
      publish();
    }
  }

  /** buy (furniture_bed.js 344-375): the store window's one item, here a confirm; the server and the site do the rest. */
  function buy(e) {
    if (!visit || !e.listing) return;
    if ((engine.pc?.currants || 0) < e.listing.price) return notice(T.afford, 2600);
    const go = () => {
      if (!client.send('furn_buy', { owner: visit.owner, op: e.listing.op, price: e.listing.price })) notice(T.offline, 2600);
    };
    if (!engine.prompt) return go();
    engine.prompt({ modal: true, title: T.buying(e.label), text: T.buyConfirm(e.label, e.listing.price), choices: [{ label: T.buy, value: true }, { label: T.cancel, value: false }], onChoice: (v) => { if (v === true) go(); } });
    return undefined;
  }

  function bought(msg) {
    if (!visit || Number(msg.owner) !== visit.owner) return;
    if (msg.status !== 'settled') return notice(String(msg.text || T.failed), 3600);
    const price = Math.max(0, Math.floor(Number(msg.price) || 0));
    const cls = String(msg.class || '');
    // Once per sale: the trade slice remembers the op (the ledger's own id for the buyer's side).
    const receipt = engine.query?.('ledgerReceipt', String(msg.op || ''), engine);
    if (receipt !== false && cls) {
      engine.pc.currants = Math.max(0, (engine.pc.currants || 0) - price);
      noteCurrants(engine.pc, -price, 'shop', { c: cls, n: 1 });
      ensureItem(cls);
      addItem(engine.inv, cls, 1);
      engine.refreshPack?.();
      engine.updateHud?.();
      engine.playSound?.('PURCHASE_ITEM', { volume: 0.6 });
      // furniture_bed.js 614-624.
      for (const [at, badge] of BIG_SPENDERS) if (price >= at) engine.grantAchievement?.(badge);
    }
    notice(T.bought(labelOf(cls), visit.name), 3600);
    gone(Number(msg.uid));
    engine.save?.();
  }

  /** furn_gone / my own purchase: the piece leaves this copy of the house or Tower floor. */
  function gone(siteUid) {
    visit?.listed.delete(siteUid);
    const place = salePlaceOf(siteUid);
    const here = visit?.room === 'tower' ? place.tower === visit.floor : visit?.room === 'interior' && !visit.floor && place.tower === null;
    if (!here || place.id <= 0) {
      publish();
      return;
    }
    const e = drawn.sales.get(place.id);
    if (e) {
      drop(e);
      drawn.sales.delete(place.id);
    }
    for (const p of visit?.pieces || []) if (Number(p.item.id) === place.id && p.box && !p.box.destroyed) p.box.visible = false;
    publish();
  }

  async function sold(msg) {
    // owner.prompts_add_simple (furniture_bed.js:606).
    const text = T.soldToYou(String(msg.buyer?.name || 'Someone'), labelOf(String(msg.class || '')), Number(msg.price) || 0);
    last = text;
    engine.pushActivity?.(text);
    engine.prompt?.({ text, choices: [{ label: T.ok, value: 'ok' }] });
    await loadOwn({ force: true });
  }

  /** pile_of_currants.js collect: "Here are N currants from …", OK, then the currants. */
  function collectPile(op) {
    const e = drawn.piles.get(op);
    if (!e) return;
    const text = T.pileHere(e.pile.price, e.source);
    const go = async () => {
      try {
        const a = await site.collect(op);
        if (a?.credit && engine.query?.('ledgerReceipt', String(a.credit), engine) !== false) {
          engine.pc.currants = (engine.pc.currants || 0) + (Number(a.currants) || 0);
          noteCurrants(engine.pc, Number(a.currants) || 0, 'shop', { l: 'Furniture sold' });
          engine.updateHud?.();
        }
        own.piles = own.piles.filter((p) => p.op !== op);
        drop(e);
        drawn.piles.delete(op);
        notice(T.pileCollected(e.pile.price, e.source), 3600);
        engine.save?.();
      } catch (err) {
        notice(err?.message || T.failed, 3200);
      }
    };
    if (!engine.prompt) return go();
    engine.prompt({ modal: true, title: T.pile, text, choices: [{ label: T.ok, value: true }], onChoice: () => go() });
    return undefined;
  }

  // —— Messages ——
  client.on('msg:furn_bought', (msg) => bought(msg));
  client.on('msg:furn_sold', (msg) => sold(msg));
  client.on('msg:furn_gone', (msg) => {
    if (visit && Number(msg.owner) === visit.owner) gone(Number(msg.uid));
  });
  client.on('msg:home_refresh', async (msg) => {
    if (roomVisit && Number(msg.owner) === roomVisit.owner && engine.streetTsid === roomVisit.tsid) {
      try {
        const data = await site.street(roomVisit.owner, roomVisit.place);
        if (!roomVisit || Number(msg.owner) !== roomVisit.owner || engine.streetTsid !== roomVisit.tsid) return;
        roomVisit.data = data;
        drawRoomVisitProtos();
        publish();
      } catch (err) {
        console.warn('[home-street]', err?.message || err);
      }
      return;
    }
    if (!visit || Number(msg.owner) !== visit.owner || where() !== 'visit') return;
    try {
      const data = await site.street(visit.owner);
      if (!visit || Number(msg.owner) !== visit.owner) return;
      visit.data = data;
      visit.listed = normalizeListings(data?.sales);
      drawVisit();
    } catch (err) {
      console.warn('[home-street]', err?.message || err);
    }
  });
  client.on('msg:project_reward', (msg) => {
    // players/inc_jobs.js:459-463, decided by the realtime server.
    if (philanthropicReward(msg, me())) engine.grantAchievement?.(PHILANTHROPIC_BADGE);
  });
  // G795: the realtime server says my floor is built (owed until acked): the Tower grows, once.
  client.on('msg:home_tower_floor', (msg) => {
    const id = String(msg.id || '');
    const parsed = readTowerFloorWire(msg.job);
    if (!parsed || parsed.owner !== me()) return;
    towerApi.finishShared(engine, parsed.floor);
    projectApi.unregister(String(msg.job));
    engine.save?.();
    flush(engine).catch(() => {}).finally(() => client.send('project_ack', { id }));
  });

  // Ours (Austin 2026-12-05): the server cancelled my floor (owed until acked): it goes, once.
  client.on('msg:home_tower_cancelled', (msg) => {
    const id = String(msg.id || '');
    const parsed = readTowerFloorWire(msg.job);
    if (!parsed || parsed.owner !== me()) return;
    if (towerApi.cancelShared(engine, parsed.floor)) projectApi.unregister(String(msg.job), { dropRow: true });
    engine.save?.();
    flush(engine).catch(() => {}).finally(() => client.send('project_ack', { id }));
  });

  function ownCultForYard(st, yardName) {
    if (!st || !yardName) return null;
    if (yardName === 'street') return st.cult;
    if (yardName === 'back') return st.backCult;
    const [base, roomStr] = String(yardName).split(':', 2);
    const room = roomStr ? Number(roomStr) || 0 : 0;
    if (base === 'balcony') return st.roomParts?.('apartment', room)?.cult || null;
    if (base === 'bog_cellar') return st.roomParts?.('apartment', room)?.bog || null;
    if (base === 'tree') return st.roomParts?.('treehouse', room)?.cult || null;
    if (base === 'model') return st.roomParts?.('model', room)?.cult || null;
    if (base === 'lot') return st.roomParts?.('lot', room)?.cult || null;
    return null;
  }

  client.on('msg:home_restored', (msg) => {
    const id = String(msg.id || '');
    // doJobEffects type 5: my item comes back through its Restore project's own hook; acked once it took.
    // #860: `by` names who finished it (quest.js 1897-1904: the finisher is its restorer), so my own
    // finish keeps me its restorer though this comes before my project_reward.
    const byMe = Number(msg.by) > 0 && Number(msg.by) === Number(me());
    if (projectApi.restored(engine, String(msg.job || ''), { end: typeof msg.end === 'string' ? msg.end : '', byMe })) {
      engine.save?.();
      flush(engine).catch(() => {}).finally(() => client.send('project_ack', { id }));
      return;
    }
    // Not registered here yet (away from home): it comes again on a later sync. A proto that is already gone is acked.
    const parsed = readWireId(msg.job);
    const st = homesFeature._state?.();
    const yard = ownCultForYard(st, parsed?.yard);
    const item = yard?.items?.find((row) => Number(row.id) === parsed?.item);
    if (!item?.depleted || (item.cycle || 1) !== parsed.cycle) client.send('project_ack', { id });
  });

  // #1872: when the server drops a home restoration (Wine of the Dead cancel), clear the cached
  // token entry so ensureRestoreTokens re-registers a fresh 0% restoration if the depleted item
  // is still standing on the home street (preventing "There is no such project here.").
  client.on('msg:project_state', (msg) => {
    if (msg?.gone !== true) return;
    const job = String(msg.job || '');
    const parsed = readWireId(job);
    if (!parsed || parsed.owner !== me()) return;
    own.tokens.delete(job);
    restoreAsked.delete(job);
    restoreAskAt = 0;
    const w = where();
    if (w === 'street' || w === 'house' || engine.homeContext?.()?.owned) ensureRestoreTokens(Date.now());
  });

  savedSlice = null;
  const initWhere = where();
  if (initWhere === 'street' || initWhere === 'house' || initWhere === 'tower' || initWhere === 'upper') loadOwn({ force: true });

  return {
    client,
    get slice() { return slice; },
    get own() { return own; },
    get visit() { return visit; },
    get drawn() { return drawn; },
    where,
    verbsFor,
    runVerb,
    /** Ticket 51: a cabinet's or a box's sale verbs, on the storage feature's own target (by piece id). */
    storageSaleVerbs(uid) {
      const e = drawn.sales.get(Number(uid));
      if (!e) return [];
      const w = where();
      return saleVerbs({ owner: w === 'house' || w === 'tower', listing: e.listing, full: storageHasContents(e.row) });
    },
    storageSaleRun(uid, verbId) {
      if (!drawn.sales.has(Number(uid))) return false;
      runSale({ state: { uid: Number(uid) } }, verbId);
      return true;
    },
    /** #1622: a covered piece's sale verbs, on its own target (coverSales). */
    coveredSaleVerbs(target) {
      const e = coveredSale(target);
      if (!e) return null;
      const w = where();
      return saleVerbs({ owner: w === 'house' || w === 'tower', listing: e.listing, full: storageHasContents(e.row) });
    },
    coveredSaleRun(target, verbId) {
      const e = coveredSale(target);
      if (!e) return false;
      runSale({ state: { uid: e.uid } }, verbId);
      return true;
    },
    /** #1024: a visited house door's extra verb (neighbours-mp-feature's door), and running it. */
    apartmentDoorVerbs,
    goApartment,
    /** QA: the friend's apartment their door leads to ({ label, tsid, lot, tower }), or null. */
    visitApartment,
    onVisit,
    neighbourFaces,
    placePole,
    polesPlaced,
    towerGuestbook: site.towerGuestbook,
    swaps: (path, opts) => site.swaps(path, opts),
    placesOf: async (owner, at) => (await site.places(owner, at))?.places,
    loadOwn,
    left() {
      // I841: the street the pole stood on is gone, and the look being tried with it.
      if (poleDraft) {
        poleDraft = null;
        closePanel();
      }
      if (visit && !readVisitScene(engine.streetTsid)) visit = null;
      if (roomVisit) {
        for (const e of drawn.protos.values()) drop(e);
        drawn.protos = new Map();
        roomVisit = null;
      }
      repairBubbles.clear();
    },
    restoreWire(item, yard) {
      return restoreWireId(me(), item, yard) || null;
    },
    /** G795: my Workbench's construct (towerFloorOwn). */
    openOwnTower,
    /** G795: a friend's Workbench's construct (towerFloorVisit). */
    openVisitTower,
    /** Ours: the Cancel's confirm and the cancel of my shared floor (towerFloorShared / towerFloorCancel). */
    ownTowerShared,
    cancelOwnTower,
    /** The home street I stand on, mine or one I visit: whose it is and the house's x as drawn here. */
    streetOrigin() {
      const w = where();
      if (w === 'street') return { owner: me(), houseX: ownGeometry().street.houseX, own: true };
      if (w === 'visit' && visit.room === 'street' && readVisitScene(engine.streetTsid)?.room === 'street') return { owner: visit.owner, houseX: visit.houseX, own: false };
      return null;
    },
    /**
     * G1190: the home place I stand in, mine or one I visit, for drops-mp-feature: { owner, room
     * ('street' | 'interior' | 'tower'), floor, houseX (the house's x as drawn here: on the street,
     * or the house's left end on its ground floor; an upper floor and a Tower floor start at 0), own },
     * or null anywhere else. Every floor of the house is the house (R5, G1313).
     */
    dropOrigin() {
      const w = where();
      if (w === 'street') return { owner: me(), room: 'street', floor: 0, houseX: ownGeometry().street.houseX, own: true };
      if (w === 'house') return { owner: me(), room: 'interior', floor: 0, houseX: ownGeometry().house.roomX, own: true };
      const seen = readVisitScene(engine.streetTsid);
      if (seen?.room === 'tower') return { owner: seen.owner, room: 'tower', floor: seen.floor, houseX: 0, own: false };
      if (seen?.room === 'lot') return { owner: seen.owner, room: 'lot', floor: seen.floor, houseX: Number(engine.query?.('homeVisitHere', engine)?.roomX) || 0, own: false };
      if (w === 'visit') {
        if (visit.room === 'street' && seen?.room === 'street') return { owner: visit.owner, room: 'street', floor: 0, houseX: visit.houseX, own: false };
        if (visit.room === 'interior' && seen?.room === 'interior' && seen.floor === (visit.floor || 0)) return { owner: visit.owner, room: 'interior', floor: seen.floor, houseX: seen.floor ? 0 : visit.roomX, own: false };
        return null;
      }
      // My own Tower floor, upper house floor, or extra Quarter lot house.
      const home = engine.homeContext?.() || {};
      const scene = homesFeature._state?.()?.scene;
      if (home.inHome && scene?.room === 'interior' && Number.isInteger(scene.tower) && scene.tower >= 0) return { owner: me(), room: 'tower', floor: scene.tower, houseX: 0, own: true };
      if (home.inHome && scene?.room === 'interior' && scene.tower == null && Number(scene.houseFloor) > 0) return { owner: me(), room: 'interior', floor: Number(scene.houseFloor), houseX: 0, own: true };
      if (home.inHome && scene?.room === 'interior' && scene.lot === true && Number(scene.lotRoom) > 0) return { owner: me(), room: 'lot', floor: Number(scene.lotRoom), houseX: Number(scene.background?.houseX) || 0, own: true };
      return null;
    },
    saleLock(decor, id) {
      const st = homesFeature._state?.();
      if (!st || !decor) return null;
      let tower = null;
      if (decor !== st.houseDecor) {
        const idx = Array.isArray(st.towerDecor) ? st.towerDecor.indexOf(decor) : -1;
        if (idx < 0) return null;
        tower = idx;
      }
      const siteUid = saleSiteUid(id, tower);
      return siteUid > 0 && own.listed.has(siteUid) ? T.stopFirst : null;
    },
    openSignpost: () => openSignpost(),
    tick(now) {
      coverSales();
      repairBubbles.tick();
      const w = where();
      const st = homesFeature._state?.();
      const key = w === 'visit' ? '' : `${w}:${w === 'tower' ? ownTowerFloor() : ownUpperFloor() || ''}:${engine.streetTsid}`;
      if ((w === 'street' || w === 'house' || w === 'tower' || w === 'upper') && (st?.scene !== drawnScene || key !== lastSceneKey)) {
        lastSceneKey = key;
        drawnScene = st?.scene || null;
        drawOwn();
        loadOwn();
      } else if (!w && lastSceneKey) {
        lastSceneKey = '';
      }
      const seenRoom = readVisitScene(engine.streetTsid);
      if (seenRoom && ROOM_RESTORE_KINDS.has(seenRoom.room)) {
        if (!roomVisit || roomVisit.tsid !== engine.streetTsid) loadRoomVisit(seenRoom, engine.streetTsid);
      } else if (roomVisit) {
        for (const e of drawn.protos.values()) drop(e);
        drawn.protos = new Map();
        repairBubbles.clear();
        roomVisit = null;
      }
      if (w === 'street' || w === 'house') ensureRestoreTokens(now);
      else if (engine.homeContext?.()?.inHome && engine.homeContext?.()?.owned) ensureRestoreTokens(now);
      syncEditHover();

      // Ticket 55: a piece moved (or restyled) in the house or Tower takes its price tag and hit box along.
      const saleRoom = ownSaleRoom();
      if (saleRoom && salePlacementKey(saleRoom.decor.placed, saleRoom.roomX) !== salesKey) drawOwnSales();
      if (now - tickAt < 250) return;
      tickAt = now;
      if (poleDraft && Math.abs((engine.player?.x || 0) - poleDraft.x) > POLE_LEAVE) closePanel();
      // pile_of_currants.js onPlayerCollision: the pile speaks up to its owner.
      const p = engine.player;
      for (const e of drawn.piles.values()) {
        const near = p && e.target?.sprite && Math.abs(p.x - e.target.sprite.x) < 60;
        if (near && !e.bumped) {
          e.bumped = true;
          engine.say?.(e.target, T.pileBump(e.pile.price, e.source), 5000);
        } else if (!near) e.bumped = false;
      }
    },
    /** QA: stand beside something this feature drew ('signpost', 'pole', 'pile', 'sale:<uid>', 'proto'). */
    standNear(what = 'signpost') {
      const p = engine.player;
      let x = null;
      if (what === 'signpost') x = drawn.signpost?.target?.sprite?.x;
      else if (what === 'pole') x = [...drawn.poles.values()][0]?.target?.sprite?.x;
      else if (what === 'pile') x = [...drawn.piles.values()][0]?.target?.sprite?.x;
      else if (what === 'proto') x = [...drawn.protos.values()][0]?.target?.sprite?.x;
      else if (what.startsWith('sale:')) x = drawn.sales.get(Number(what.slice(5)))?.target?.sprite?.x;
      if (!p || !Number.isFinite(x)) return false;
      p.x = x - 30;
      p.vx = 0;
      return true;
    },
    /** QA: stand at a world x (dx from where you are when relative). */
    standAt(x, relative = false) {
      const p = engine.player;
      if (!p || !Number.isFinite(Number(x))) return false;
      p.x = relative ? p.x + Number(x) : Number(x);
      p.vx = 0;
      return true;
    },
    /** QA: run a verb on something drawn here. */
    act(what, verbId) {
      let t = null;
      if (what === 'signpost') t = drawn.signpost?.target;
      else if (what === 'pole') t = [...drawn.poles.values()][0]?.target;
      else if (what === 'pile') t = [...drawn.piles.values()][0]?.target;
      else if (what === 'proto') t = [...drawn.protos.values()][0]?.target;
      else if (what.startsWith('sale:')) t = drawn.sales.get(Number(what.slice(5)))?.target;
      if (!t) return false;
      if (!verbId) return verbsFor(t).map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      return runVerb(t, verbId);
    },
    /** QA: what where() reads. */
    debug() {
      const st = homesFeature._state?.();
      return { home: engine.homeContext?.(), scene: st?.scene ? { room: st.scene.room, tower: st.scene.tower ?? null, floor: st.scene.houseFloor ?? null } : null, me: me() };
    },
    /** QA: whether a piece of my house or current Tower floor is held by its sale (homes-feature's pickup asks the same). */
    locked(uid) {
      const room = ownSaleRoom();
      return this.saleLock(room?.decor || homesFeature._state?.()?.houseDecor, uid);
    },
    setPrice: (uid, price) => {
      const e = drawn.sales.get(Number(uid));
      return e ? setPrice(e, price) : Promise.resolve(false);
    },
    get panel() { return panelKind; },
  };
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleHomeStreet = session;
  return session;
}

/** Recipe 303 joins the Construction Tool in multiplayer only (solo's catalog stays as build-recipes.mjs wrote it). */
function addRecipe() {
  if (recipeAdded || !isRecipeCatalogReady()) return;
  recipeAdded = true;
  ensureItem(NOTE_POLE_CLASS, { ...NOTE_POLE_ITEM });
  if (!RECIPE_CATALOG[NOTE_POLE_CLASS]) setRecipeCatalog({ ...RECIPE_CATALOG, [NOTE_POLE_CLASS]: { ...NOTE_POLE_RECIPE } });
}

export const homeStreetMpFeature = {
  id: HOME_STREET_MP_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    addRecipe();
    ensure(engine)?.tick(now);
  },

  onStreetClear() {
    session?.left();
  },

  save() {
    const s = session?.slice || (savedSlice ? normalizeHomeStreetSlice(savedSlice) : null);
    if (!s || (!s.poles.length && !s.five && !s.sold.length)) return undefined;
    return { poles: s.poles, nextPole: s.nextPole, five: s.five, sold: s.sold };
  },

  restore(slice, engine) {
    savedSlice = engine?.mode === 'multiplayer' ? slice || null : null;
  },

  /** I1220, a home street's loading card: a promise of the faces on `owner`'s signpost (0: mine); null offline. */
  homeNeighbourFaces(owner, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.neighbourFaces(Number(owner) || 0) ?? null;
  },

  /** neighbours-mp-feature: a visit scene was built ({ owner, name, room, key, view, built, spots }). */
  homeStreetVisit(info, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    if (!s || !info?.owner) return null;
    s.onVisit(info);
    return true;
  },

  /**
   * drops-mp-feature (report #173): the home street the player stands on, { owner, houseX, own },
   * or null anywhere else. A stack dropped for everyone there keeps its x from the house.
   */
  homeStreetOrigin(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.streetOrigin() || null;
  },

  /** G1190, drops-mp-feature: the home place stood in (home street, house, Tower floor), or null. */
  homeDropOrigin(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.dropOrigin() || null;
  },

  /** homes-feature registerRestore: the realtime server's id for my restoration (multiplayer only). */
  homeRestoreWire(item, yard, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.restoreWire(item, yard) || null;
  },

  /** G795: home-tower-feature's Workbench, multiplayer: my floor's shared project (true), or null to run it alone. */
  towerFloorOwn(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.openOwnTower() || null;
  },

  /** Ours (Austin 2026-12-05): home-tower-feature's Cancel: my floor as the server shares it ({ wire, got }), or null to cancel it alone. */
  towerFloorShared(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.ownTowerShared() || null;
  },

  /** Ours: the confirmed Cancel of my shared floor (true when it was asked of the server). */
  towerFloorCancel(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.cancelOwnTower() || null;
  },

  /** G795: neighbours-mp-feature's Workbench on a friend's floor under construction. */
  towerFloorVisit(info, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.openVisitTower(info || {}) || null;
  },

  /** #2006: your Note Poles indoors, for Decorate to move as it does an Icon (homes-feature placedThings). */
  homePlacedThings(engine) {
    return ensure(engine)?.polesPlaced?.() || null;
  },

  /** I947: features/places-signpost-feature.js: `owner`'s places as the site tells them to me standing `at` one, a promise. */
  homePlacesAsk(owner, at, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.placesOf(owner, at) || null;
  },

  /** I1328: features/home-swap-feature.js: the site's routes for swapping homes, a promise. */
  homeSwapCall({ path = '', opts = {} } = {}, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.swaps(path, opts) || null;
  },

  /** features/tower-guestbook-feature.js: the site's guestbook routes for `owner`'s Tower, a promise. */
  towerGuestbookCall({ owner, path = '', opts = {} } = {}, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.towerGuestbook(owner, path, opts) || null;
  },

  /** homes-feature runFurnitureAction: a piece on sale can't be picked up. */
  furnitureSaleLock(decor, id, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return session?.saleLock(decor, id) || null;
  },

  verbsFor(target) {
    return session ? session.verbsFor(target) : [];
  },

  runVerb(target, verbId) {
    return session ? session.runVerb(target, verbId) : false;
  },

  /**
   * Ticket 51: furniture_base's sale verbs on a cabinet or a box (the storage feature owns their target).
   * #1024: a visited house door (neighbours-mp-feature's) gains "Go to <name>'s apartment" when they hold one.
   */
  extraVerbs(target) {
    if (!session) return null;
    if (target?.classId === VISIT_DOOR_CLASS) return session.apartmentDoorVerbs();
    // #1622: a seat, a lamp, a fireplace... whose sale box stands aside (coverSales).
    if (target?.classId !== 'home_storage') return session.coveredSaleVerbs(target);
    return session.storageSaleVerbs(target.state?.uid);
  },

  /**
   * #1462: on your own home street, also include Edit your signpost in the Back to Ur signpost's
   * verb menu so clicking or pressing Enter anywhere on the signpost reaches neighbour setup.
   */
  decorateVerbs(target, verbs) {
    if (!session || target?.classId !== 'home_return_marker' || session.where() !== 'street') return verbs;
    const list = Array.isArray(verbs) ? verbs : [];
    if (list.some((v) => v?.id === 'sign_edit')) return list;
    return [...list, { id: 'sign_edit', label: T.editVerb, tooltip: T.editTip, enabled: true, reason: '' }];
  },

  runVerbOverride(target, verbId) {
    if (session && target?.classId === 'home_return_marker' && verbId === 'sign_edit' && session.where() === 'street') {
      session.openSignpost();
      return true;
    }
    if (session && target?.classId === VISIT_DOOR_CLASS && verbId === GO_APARTMENT) return session.goApartment() ? true : null;
    if (!session || !String(verbId).startsWith('furn_')) return null;
    if (target?.classId !== 'home_storage') return session.coveredSaleRun(target, verbId) ? true : null;
    return session.storageSaleRun(target.state?.uid, verbId) ? true : null;
  },

  /** R64: note_pole.js canDrop {ok: 0}: Place is its only way down (Drop, a drag and Decoration Mode refused). */
  packDropBlockReason(classTsid) {
    return classTsid === NOTE_POLE_CLASS ? T.useInstead : null;
  },

  /** note_pole.js place (pack). */
  packVerbs(classTsid, engine) {
    if (classTsid !== NOTE_POLE_CLASS || engine?.mode !== 'multiplayer' || countItem(engine.inv, NOTE_POLE_CLASS) < 1) return [];
    const s = ensure(engine);
    const w = s?.where();
    const ok = w === 'street' || w === 'house' || w === 'tower' || w === 'upper';
    return [{ id: 'place_note_pole', label: T.placeVerb, tooltip: T.placeTip, enabled: ok, reason: ok ? '' : T.placeHome, primary: true }];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (classTsid !== NOTE_POLE_CLASS || verbId !== 'place_note_pole') return false;
    ensure(engine)?.placePole(opts?.copy ?? null);
    return true;
  },

  /** #1861: a pole with a look of its own says which one it is, in the pack card and its slot. */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (classTsid !== NOTE_POLE_CLASS) return null;
    const state = engine?.toolState;
    const kind = poleLookText(tag !== undefined ? tag : state ? copyTag(state, NOTE_POLE_CLASS, Math.max(0, copyForVerb(state, NOTE_POLE_CLASS, copy))) : null);
    return kind ? { label: NOTE_POLE_ITEM.label, kind, one: true } : null;
  },
};
