/**
 * A Group Hall's Library (lane library408, idea I408; ours, inventions hall-library-art). The rules and the
 * room's geometry are js/group-hall-library.js; the room itself (its scene, its decor, its way out) is
 * features/group-hall-social-feature.js's, as the Hall Room is; the shelves are the site's
 * (groddle-afternoon-site HallLibrary.php), read and changed through the Bookcase's account
 * (features/hall-books-feature.js hallBooksAccount).
 *
 * - On the hall street, where the Bookcase stands (js/group-hall-books.js HALL_BOOK_PLACES): while the
 *   Library's project runs, its timber build stage, the Bookcase still in front of it; once it is built,
 *   the Library Annex of the hall's hub (Forest or Meadow) in the Bookcase's place (hall-books-feature puts
 *   the Bookcase away: hallBookcaseHidden). The Annex's door leads into the reading room (hallLibraryEnter).
 * - In the reading room (hallLibraryShown): the three bays' Books on their shelves (each its cover's shelf
 *   book), each bay's sign on the back wall (#1597: its number on the arch, or its name on the plinth), and the two windows' sky at Ur's hour (#1150: stars at night).
 *   A bay opens its own Bookcase window: read, take out and shelve into that bay (sixty each); the
 *   administrator and officers name it there.
 * - The realtime server's hall_library (a Book shelved, taken out, a bay named) reads the shelves again.
 *
 * QA (solo): ?autostart=1&fresh=1&questoffer=off&halldemo=built&halllib=build|built&hallstart=library
 * (built: straight into the reading room). Canvas data hallLibrary (street:<job>:<annex|stage> |
 * room:<job> | ''), hallLibraryBays (count;count;count), hallLibraryLast.
 */

import { asWritten } from '../html-text.js?v=4835aba1';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { dametimeParts } from '../game-day.js?v=fbd5cf0d';
import { markHomeLight } from '../home-night.js?v=3b95c056';
import { starField } from '../sky-clock.js?v=1cff67cf';
import { HALL_BOOK_PLACES, HALL_BOOKS_TEXT, hallBooksJob, libraryRows } from '../group-hall-books.js?v=b5b118da';
import { bookCover, bookFromSite, bookIcon, shelvePayload } from '../books.js?v=19bce10a';
import { bookFront } from '../ui/book-front.js?v=8d3a234d';
import { closeBookView, openBookPicker, openBookcaseView } from '../book-view.js?v=5be288da';
import { mountNoteView } from '../note-view.js?v=8406cba4';
import {
  CARD_CATALOG_TEXT,
  buildCardCatalogIndex,
  searchCardCatalog,
} from '../library-card-catalog.js?v=22a1aea8';
import { hallLive } from '../hall-demo.js?v=3fe4480a';
import { hallOwnerOf } from '../group-hall-street.js?v=22ed396c';
import {
  LIBRARY_BAY_CAPACITY,
  LIBRARY_BAY_NAME_MAX,
  LIBRARY_ROOM,
  LIBRARY_TEXT,
  SHELF_BOOK,
  bookBay,
  bookcaseStands,
  cleanBayName,
  LIBRARY_ROOF_PREFIX,
  libraryAnnexBaseY,
  libraryAnnexFor,
  libraryAnnexRoofLines,
  libraryAnnexX,
  LIBRARY_BAY_NUMBER,
  libraryBayPlaque,
  libraryBaySign,
  libraryBays,
  libraryJob,
  libraryShelfSpots,
  librarySkyAt,
  mayNameBays,
  shelfBookUrl,
} from '../group-hall-library.js?v=17f3ae4e';
import { giveBook, packBooks, readBook, takePackBook } from './hall-books-feature.js?v=85c9a7cd';

export const HALL_LIBRARY_FEATURE_ID = 'hall-library';
const CLASS_ANNEX_DOOR = 'hall_library_annex_door';
const CLASS_BAY = 'hall_library_bay';
const CLASS_CARD_CATALOG = 'hall_library_card_catalog';
const CARD_CATALOG_PIECE = 'library_furniture_card_catalog';
/** The bays' shelves and hit boxes: behind the furniture (homes-feature's holders, 12 and up) and the avatars. */
const SHELF_Z = 7;
/**
 * #1597 (Austin 2026-12-19, of "Bay 2" over his avatar: "it's showing in front of the player not behind"): a bay's
 * sign is painted on the back wall, so the avatars and the furniture stand in front of it. In the room's
 * backdrop (over its wall art, under everything in the entity layer, and never lifted over the night's dark,
 * js/home-night.js liftText lifts only the entity layer's words); with no backdrop, in the entity layer
 * just over the shelves and under the furniture holders (12) and the avatars (50). This undoes #1378's
 * BAY_LABEL_Z 92 (names over the furniture and the avatars).
 */
export const BAY_LABEL_Z = SHELF_Z + 0.5;

let street = null; // { job, state, root, target, x, y, bounds }
let lib = null; // { job, group, name, data, bays, shelves: Map(bay -> container), labels, targets, sky }
let last = '';
let bound = null;

const mpLive = (engine) => hallLive(engine);
const account = (engine) => engine.query?.('hallBooksAccount', engine) || null;
const say = (engine, text, ms = 3200) => {
  if (!text) return;
  engine?.toast?.(text, ms);
};

function publish(engine) {
  engine?.setData?.('hallLibrary', lib ? `room:${lib.job}` : street ? `street:${street.job}:${street.state === 'built' ? 'annex' : street.state === 'build' ? 'stage' : 'none'}` : '');
  engine?.setData?.('hallLibraryBays', lib?.bays ? lib.bays.map((b) => b.count).join(';') : '');
  engine?.setData?.('hallLibraryLast', last);
}

const newOp = () => {
  const bytes = new Uint8Array(8);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (!bytes.some(Boolean)) for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return `hb-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};

/* ------------------------------------------------------------------ */
/* The hall street: the build stage, then the Annex                     */
/* ------------------------------------------------------------------ */

const libraryState = (engine, job) => (mpLive(engine) ? engine.query?.('groupHallLibrary', job) ?? null : null);

/**
 * The Annex's (or the stage's) roof lines now in the street's lines (engine.platforms): every roof line it put in taken
 * out, then `lines` put in (none: the Library not started, or the street left). Every client on the hall street
 * reads the same Library state (groupHallLibrary), so everyone stands on the same roof; the realtime server only
 * relays where players are, as on the Quarters' roofs (I367).
 */
function setRoofLines(engine, lines = []) {
  const plats = engine?.platforms;
  if (!Array.isArray(plats)) return;
  for (let i = plats.length - 1; i >= 0; i -= 1) {
    if (String(plats[i]?.id || '').startsWith(LIBRARY_ROOF_PREFIX)) plats.splice(i, 1);
  }
  plats.push(...lines);
}

function clearStreet(engine) {
  setRoofLines(engine);
  if (!street) return;
  if (street.target) engine?.unregister?.(street.target);
  if (street.root && !street.root.destroyed) street.root.destroy({ children: true });
  street = null;
}

/** Draw what stands at the Bookcase's spot for the Library's `state` (nothing before it is started). */
function drawStreet(engine, job, state, bounds) {
  clearStreet(engine);
  street = { job, state, root: null, target: null, bounds };
  const look = libraryAnnexFor(job, state);
  const place = HALL_BOOK_PLACES[job]?.bookcase;
  const { PIXI } = engine;
  if (!look || !place || !PIXI || !engine.entityLayer) {
    publish(engine);
    return;
  }
  // The places are the street's world px; the game draws in screen space (x - bounds.l, y - bounds.t).
  const x = libraryAnnexX(place.x - (Number(bounds?.l) || 0));
  const y = libraryAnnexBaseY(engine.platforms, x, place.y - (Number(bounds?.t) || 0), look.w);
  const root = new PIXI.Container();
  root.label = state === 'built' ? 'hall-library-annex' : 'hall-library-stage';
  // The @2x file draws at its 1x size (js/textures.js reads the resolution from the name).
  const art = new PIXI.Sprite(textureFromUrl(look.url));
  art.x = -look.w / 2;
  art.y = -look.h + look.foot;
  art.eventMode = 'none';
  root.addChild(art);
  root.x = x;
  root.y = y;
  // Behind the Bookcase (which stands in front of the stage while the Library is built) and the avatars.
  root.zIndex = itemZ('furniture_bookcase') - 1;
  engine.entityLayer.addChild(root);
  street.root = root;
  street.x = x;
  street.y = y;
  // Its roof (and the stage's walkway), to stand on: in the street's lines while it stands.
  setRoofLines(engine, libraryAnnexRoofLines(look, { x, y }));
  if (state === 'built') {
    // Its door: the Annex's way in (the leaf over its top step).
    const door = new PIXI.Container();
    door.label = 'hall-library-annex-door';
    door.x = x + look.door.dx;
    door.y = y - look.door.foot + look.foot;
    door._worldHitW = look.door.w + 12;
    door._worldHitH = look.door.h + look.door.foot;
    door._worldHitBelow = look.door.foot;
    door.zIndex = root.zIndex;
    engine.entityLayer.addChild(door);
    root.door = door;
    root.on?.('destroyed', () => door.destroy?.());
    const name = String(hallOwnerOf(engine, job)?.group?.name || '');
    street.target = engine.register?.({ featureId: HALL_LIBRARY_FEATURE_ID, classId: CLASS_ANNEX_DOOR, label: LIBRARY_TEXT.annex, subtitle: LIBRARY_TEXT.annexSub(name), sprite: door, state: { job } }) || null;
  }
  last = `street:${state}`;
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* The reading room                                                    */
/* ------------------------------------------------------------------ */

const hex = (c) => (typeof c === 'number' ? c : parseInt(String(c || '').replace('#', ''), 16) || 0);
function mix(a, b, k) {
  const A = hex(a);
  const B = hex(b);
  const ch = (s) => Math.round(((A >> s) & 255) + ((((B >> s) & 255) - ((A >> s) & 255)) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** The windows' sky now (js/sky-clock.js skyLook at Ur's hour): its colours and how bright its stars are. */
function skyNow() {
  const p = dametimeParts();
  return librarySkyAt(p.hour24 + p.minute / 60);
}

/** Soft moonlight filtering through each of the Library's two arched windows at night (home-night.js). */
export const LIBRARY_WINDOW_LIGHT = Object.freeze({
  kind: 'window',
  frame: 'art',
  fx: 0.5,
  fy: 0.6,
  color: 0xa4c0ff,
  radius: 260,
  strength: 0.55,
  halo: 0,
  flicker: false,
  turns: false,
  drop: 0.35,
});

/** Paint the sky behind each window's glass (in the room's backdrop, under the wall, so the frames stay over it). */
function paintSky(engine) {
  const g = lib?.sky;
  if (!g || g.destroyed) return;
  const look = skyNow();
  if (g.lookKey === look.key) return;
  g.lookKey = look.key;
  g.clear();
  const [top, mid, bottom] = look.stops;
  const { PIXI } = engine || {};
  const parent = g.parent;
  const needLights = Boolean(PIXI && parent?.addChild && lib.windowLights.length < LIBRARY_ROOM.windows.length);
  for (const [i, win] of LIBRARY_ROOM.windows.entries()) {
    const [x, y, w, h] = win.glass;
    const bands = 12;
    for (let k = 0; k < bands; k += 1) {
      const t = k / (bands - 1);
      const colour = t < 0.5 ? mix(top, mid, t * 2) : mix(mid, bottom, (t - 0.5) * 2);
      g.rect(x - 2, y - 2 + ((h + 4) * k) / bands, w + 4, (h + 4) / bands + 1).fill({ color: colour });
    }
    if (look.stars > 0.05) {
      for (const s of starField(w * 3, h * 3, 40 + i)) g.circle(x + s.x / 3, y + s.y / 3, s.r * 0.8).fill({ color: 0xffffff, alpha: s.alpha * look.stars });
    }
    if (needLights && !lib.windowLights[i]) {
      const box = new PIXI.Container();
      box.label = `hall-library-window-light-${i}`;
      box.eventMode = 'none';
      box.x = x;
      box.y = y;
      const pane = new PIXI.Graphics();
      pane.rect(0, 0, w, h).fill({ color: LIBRARY_WINDOW_LIGHT.color, alpha: 0.001 });
      box.addChild(pane);
      parent.addChild(box);
      markHomeLight(PIXI, box, pane, 'hall_library_window', '', { level: 1, light: LIBRARY_WINDOW_LIGHT });
      lib.windowLights[i] = box;
    }
  }
  engine?.setData?.('hallLibrarySky', look.key === 'day' ? 'day' : look.stars > 0.05 ? 'night' : 'dusk');
}

/** The room's backdrop container (homes-feature interiorBackground's house), where the sky goes under the wall. */
function backdropOf(background) {
  const kids = background?.children || [];
  return kids.find((c) => (c.children?.length || 0) >= 2) || background || null;
}

function clearCatalogTargets(engine) {
  if (!lib?.catalogTargets?.length) return;
  for (const t of lib.catalogTargets) engine?.unregister?.(t);
  lib.catalogTargets = [];
}

/**
 * #1385: the placed Card Catalog pieces answer a click, as the bays do.
 */
function syncCardCatalogTargets(engine) {
  if (!lib) return;
  clearCatalogTargets(engine);
  for (const p of lib.pieces || []) {
    if (p?.item?.classTsid !== CARD_CATALOG_PIECE || !p.box || p.box.destroyed) continue;
    const t = engine?.register?.({
      featureId: HALL_LIBRARY_FEATURE_ID,
      classId: CLASS_CARD_CATALOG,
      label: CARD_CATALOG_TEXT.label,
      subtitle: CARD_CATALOG_TEXT.subtitle,
      sprite: p.box,
      state: { job: lib.job, pieceId: p.item.id },
    });
    if (t) lib.catalogTargets.push(t);
  }
}

function clearRoom(engine) {
  if (!lib) return;
  clearCatalogTargets(engine);
  for (const t of lib.targets || []) engine?.unregister?.(t);
  for (const c of [...(lib.shelves?.values() || []), ...(lib.labels || []), ...(lib.windowLights || [])]) {
    if (c) c.homeLight = null;
    if (c && !c.destroyed) c.destroy({ children: true });
  }
  if (lib.sky && !lib.sky.destroyed) lib.sky.destroy();
  lib = null;
}

/**
 * #1597: a bay's sign where libraryBaySign puts it, at its size and colour: its number on the keystone's plaque
 * (shown only then), or its name on the plinth.
 */
function placeSign(label, sign) {
  label.x = sign.x;
  label.y = sign.y;
  label.signAt = sign.at;
  const arch = sign.at === 'arch';
  const look = arch ? { fill: LIBRARY_BAY_NUMBER.fill, stroke: LIBRARY_BAY_NUMBER.outline } : { fill: BAY_NAME_FILL, stroke: BAY_NAME_OUTLINE };
  if (label.style) {
    if (label.style.fontSize !== sign.fontSize) label.style.fontSize = sign.fontSize;
    if (label.style.fill !== look.fill) label.style.fill = look.fill;
    if (label.style.stroke && typeof label.style.stroke === 'object' && label.style.stroke.color !== look.stroke) label.style.stroke = { color: look.stroke, width: sign.stroke };
  }
  if (label.plaque && !label.plaque.destroyed) label.plaque.visible = arch;
}

const BAY_NAME_FILL = 0xfff3d6;
const BAY_NAME_OUTLINE = 0x3b2410;

/** #1597: the walnut plaque with a brass rim on bay `bay`'s keystone, under its number (LIBRARY_BAY_NUMBER.plaque). */
function makePlaque(PIXI, bay) {
  const at = libraryBayPlaque(bay);
  const P = LIBRARY_BAY_NUMBER.plaque;
  const g = new PIXI.Graphics();
  g.label = `hall-library-bay-${bay}-plaque`;
  g.eventMode = 'none';
  g.zIndex = BAY_LABEL_Z;
  g.roundRect(at.x, at.y, at.w, at.h, at.r).fill({ color: P.fill }).stroke({ width: P.rim, color: P.rimColor });
  return g;
}

/** #2263: last loaded library shelves by job so lamp/decor rebuilds redraw books without flashing 1/2/3. */
const shelfCache = new Map();

/** Draw the reading room's own parts once its scene is up (group-hall-social-feature showLibrary). */
function showRoom(engine, info) {
  clearRoom(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  lib = { job: String(info.job), group: Number(info.group) || 0, name: String(info.name || ''), data: null, bays: libraryBays({}), shelves: new Map(), labels: [], targets: [], catalogTargets: [], windowLights: [], pieces: [], decorating: null, sky: null };
  // The windows' sky, under the wall.
  const house = backdropOf(info.background);
  // #1597: the bays' signs go on the back wall (BAY_LABEL_Z).
  const wall = house?.addChild && house.children ? house : null;
  if (house?.addChildAt) {
    const g = new PIXI.Graphics();
    g.label = 'hall-library-sky';
    house.addChildAt(g, 0);
    lib.sky = g;
    paintSky(engine);
  }
  for (const B of LIBRARY_ROOM.bays) {
    const shelf = new PIXI.Container();
    shelf.label = `hall-library-bay-${B.bay}-books`;
    shelf.zIndex = SHELF_Z;
    shelf.eventMode = 'none';
    lib.shelves.set(B.bay, shelf);
    // #1597: its sign on the back wall (libraryBaySign): its number on the arch, or its name on the plinth.
    const sign = libraryBaySign(B.bay);
    const label = new PIXI.Text({ text: sign.text, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: sign.fontSize, fontWeight: '700', fill: BAY_NAME_FILL, stroke: { color: BAY_NAME_OUTLINE, width: sign.stroke }, align: 'center', padding: 2 } });
    label.plaque = makePlaque(PIXI, B.bay);
    label.resolution = 3;
    label.anchor?.set(0.5, 0.5);
    placeSign(label, sign);
    label.zIndex = BAY_LABEL_Z;
    label.eventMode = 'none';
    label.label = `hall-library-bay-${B.bay}-name`;
    lib.labels.push(label);
    // The bay itself: what you click to open it.
    const hit = new PIXI.Container();
    hit.label = `hall-library-bay-${B.bay}`;
    hit.x = B.inner[0] + B.inner[2] / 2;
    hit.y = B.inner[1] + B.inner[3];
    hit._worldHitW = B.inner[2];
    hit._worldHitH = B.inner[3];
    hit.zIndex = SHELF_Z;
    if (wall?.addChild) {
      wall.addChild(label.plaque, label);
      engine.entityLayer.addChild(shelf, hit);
    } else engine.entityLayer.addChild(shelf, label.plaque, label, hit);
    lib.labels.push(label.plaque);
    lib.labels.push(hit);
    const target = engine.register?.({ featureId: HALL_LIBRARY_FEATURE_ID, classId: CLASS_BAY, label: LIBRARY_TEXT.bay(B.bay), subtitle: LIBRARY_TEXT.baySub(0), sprite: hit, state: { bay: B.bay, job: lib.job } });
    if (target) lib.targets.push(target);
  }
  last = `room:${lib.job}`;
  if (shelfCache.has(lib.job)) drawShelves(engine, shelfCache.get(lib.job));
  else publish(engine);
  readShelves(engine);
}

/** The shelves as the site has them now: each bay's Books, names and counts. */
async function readShelves(engine, { catalog = false } = {}) {
  const job = lib?.job;
  const acc = account(engine);
  if (!job || !acc) return null;
  let data;
  try {
    data = await acc.hallLibrary(job, { catalog });
  } catch (err) {
    say(engine, err?.message || LIBRARY_TEXT.failed);
    return null;
  }
  if (lib?.job !== job) return null;
  drawShelves(engine, data);
  return data;
}

/**
 * Lane annexroof (the two-player check: a bay renamed by an officer kept its old name painted on the alcove for
 * everyone in the room until they came back in, its target and menu already renamed). At dusk and night Homes at
 * Night lifts the room's words over its dark through a Pixi RenderLayer (js/home-night.js liftText), and Pixi
 * leaves a Text attached to one undrawn when its words change (or its font arrives after it was attached: the names
 * were missing at night): its group's draw list is built again here, so the new words show at once.
 */
/** How many seconds running a newly lifted name is drawn again (its font can land after it was lifted). */
const LIFT_DRAWS = 3;
function redrawLifted(label) {
  const layer = label?.parentRenderLayer;
  if (!layer) return false;
  const group = layer.renderGroup || layer.parentRenderGroup || label.parentRenderGroup;
  if (!group) return false;
  group.structureDidChange = true;
  return true;
}

function drawShelves(engine, data) {
  if (!lib) return;
  if (lib.job && data) shelfCache.set(lib.job, data);
  lib.data = data;
  lib.rows = libraryRows(data);
  lib.bays = libraryBays(data);
  const { PIXI } = engine;
  for (const b of lib.bays) {
    const shelf = lib.shelves.get(b.bay);
    if (!shelf || shelf.destroyed) continue;
    shelf.removeChildren().forEach((c) => c.destroy());
    const books = lib.rows.books.filter((x) => bookBay(x) === b.bay);
    libraryShelfSpots(b.bay, books.length).forEach((spot, i) => {
      const s = new PIXI.Sprite(textureFromUrl(shelfBookUrl(books[i].cover)));
      // Scaled, not sized: a sprite sized before its picture loads keeps the wrong size.
      s.scale.set(spot.scale);
      s.x = spot.x - (SHELF_BOOK.w * spot.scale) / 2;
      s.y = spot.y - (SHELF_BOOK.h - SHELF_BOOK.foot) * spot.scale;
      shelf.addChild(s);
    });
    const label = lib.labels.find((l) => l.label === `hall-library-bay-${b.bay}-name`);
    const sign = b.sign || libraryBaySign(b.bay, b.name);
    if (label && !label.destroyed && sign && (label.text !== sign.text || label.signAt !== sign.at)) {
      label.text = sign.text;
      placeSign(label, sign);
      redrawLifted(label);
    }
    const target = lib.targets.find((t) => t?.state?.bay === b.bay);
    if (target) {
      target.label = b.label;
      target.subtitle = LIBRARY_TEXT.baySub(b.count);
    }
  }
  publish(engine);
}

const CATALOG_STYLE_ID = 'hall-card-catalog-style';
const CATALOG_CSS = `
.note-view .catalog-card { width: min(600px, 94vw); }
.note-view .catalog-controls { display: grid; gap: var(--sp-3); margin: var(--sp-3) 0 var(--sp-4); }
.note-view .catalog-search { width: 100%; font: inherit; padding: var(--sp-3) var(--sp-4); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: var(--surface-bright); color: var(--c-sand-33); box-sizing: border-box; }
.note-view .catalog-bays { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.note-view .catalog-bay-btn { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-pill, 999px); padding: var(--sp-1) var(--sp-4); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.note-view .catalog-bay-btn[aria-pressed="true"] { background: var(--surface-moss); border-color: var(--c-lime-77b); font-weight: 700; }
.note-view .catalog-count { font-size: var(--fs-sm); color: var(--c-gold-59); }
.note-view .catalog-list { display: grid; gap: var(--sp-3); max-height: 52vh; overflow: auto; padding-right: 2px; }
.note-view .catalog-row { display: flex; gap: var(--sp-4); align-items: flex-start; justify-content: space-between; flex-wrap: wrap; border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: var(--sp-4) var(--sp-5); }
.note-view .catalog-main { flex: 1 1 16rem; min-width: 0; display: flex; gap: var(--sp-3); align-items: flex-start; }
.note-view .catalog-main > img { width: 42px; height: 21px; flex: none; margin-top: 3px; }
.note-view .catalog-info { min-width: 0; display: grid; gap: 3px; }
.note-view .catalog-info strong { font-size: var(--fs-lg); color: var(--c-sand-33); overflow-wrap: anywhere; }
.note-view .catalog-meta { font-size: var(--fs-sm); color: var(--c-gold-59); font-style: italic; overflow-wrap: anywhere; }
.note-view .catalog-blurb { font-size: var(--fs-sm); color: var(--c-sand-44b); overflow-wrap: anywhere; }
.note-view .catalog-snippet { color: var(--c-sand-33); font-weight: 600; }
.note-view .catalog-loc { display: inline-block; width: fit-content; font-size: var(--fs-xs, 12px); font-weight: 700; color: var(--c-umber-48b); background: var(--c-cream-91); border-radius: var(--radius-sm); padding: 2px 7px; margin-top: 2px; }
.note-view .catalog-actions { display: flex; gap: var(--sp-2); align-items: center; margin-left: auto; flex: none; }
.note-view .catalog-actions button { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-2) var(--sp-4); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.note-view .catalog-actions button.is-primary { background: var(--accent, var(--c-lime-77b)); color: var(--text-inverse); border-color: transparent; }
`;

function ensureCatalogStyle() {
  if (typeof document === 'undefined' || document.getElementById(CATALOG_STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = CATALOG_STYLE_ID;
  s.textContent = CATALOG_CSS;
  document.head.appendChild(s);
}

function domEl(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * #1385: open the searchable Card Catalog modal indexing every book currently
 * shelved across all bays of this Group Library.
 */
async function openCardCatalog(engine) {
  if (!lib || typeof document === 'undefined') return false;
  const data = await readShelves(engine, { catalog: true });
  if (!data || !lib) return false;
  ensureCatalogStyle();
  const groupName = lib.rows?.group?.name || lib.name;
  const entries = buildCardCatalogIndex(lib.rows, lib.bays);
  const title = CARD_CATALOG_TEXT.title(groupName);
  const card = domEl('div', { className: 'note-card catalog-card', 'data-hall-card-catalog': lib.job });
  card.appendChild(domEl('div', { className: 'note-kicker' }, CARD_CATALOG_TEXT.kicker));
  card.appendChild(domEl('h2', {}, title));

  let query = '';
  let bayFilter = 0;

  const controls = domEl('div', { className: 'catalog-controls' });
  const search = domEl('input', {
    type: 'search',
    className: 'catalog-search',
    placeholder: CARD_CATALOG_TEXT.searchPlaceholder,
    'aria-label': CARD_CATALOG_TEXT.searchPlaceholder,
    autocomplete: 'off',
    'data-catalog-search': '',
  });
  controls.appendChild(search);

  const bayBar = domEl('div', { className: 'catalog-bays', role: 'group', 'aria-label': 'Filter by bay' });
  const bayButtons = [];
  const addBayBtn = (bayNum, label, count) => {
    const b = domEl('button', {
      type: 'button',
      className: 'catalog-bay-btn',
      'aria-pressed': bayNum === 0 ? 'true' : 'false',
      'data-catalog-bay': String(bayNum),
    }, `${label} (${count})`);
    b.addEventListener('click', () => {
      bayFilter = bayNum;
      for (const item of bayButtons) item.btn.setAttribute('aria-pressed', item.bay === bayFilter ? 'true' : 'false');
      renderResults();
    });
    bayButtons.push({ bay: bayNum, btn: b });
    bayBar.appendChild(b);
  };
  addBayBtn(0, CARD_CATALOG_TEXT.allBays, entries.length);
  for (const b of lib.bays || []) addBayBtn(b.bay, b.label, b.count);
  controls.appendChild(bayBar);

  const countLine = domEl('div', { className: 'catalog-count', 'data-catalog-count': '' });
  controls.appendChild(countLine);
  card.appendChild(controls);

  const list = domEl('div', { className: 'catalog-list', 'data-catalog-list': '' });
  card.appendChild(list);

  function renderResults() {
    if (list.replaceChildren) list.replaceChildren();
    else if (list.children) list.children.length = 0;
    const matches = searchCardCatalog(entries, query, bayFilter);
    countLine.textContent = (!query.trim() && bayFilter === 0)
      ? CARD_CATALOG_TEXT.countAll(entries.length)
      : CARD_CATALOG_TEXT.countShown(matches.length, entries.length);
    if (!entries.length) {
      list.appendChild(domEl('div', { className: 'note-byline', 'data-catalog-empty': '' }, CARD_CATALOG_TEXT.emptyLibrary));
      return;
    }
    if (!matches.length) {
      const empty = domEl('div', { className: 'note-byline', 'data-catalog-no-match': '' });
      const activeBay = (lib.bays || []).find((b) => b.bay === bayFilter);
      empty.textContent = query.trim()
        ? CARD_CATALOG_TEXT.noMatches(query.trim())
        : CARD_CATALOG_TEXT.noMatchesInBay(activeBay?.label || LIBRARY_TEXT.bay(bayFilter));
      list.appendChild(empty);
      if (query.trim() || bayFilter !== 0) {
        const clear = domEl('button', { type: 'button', className: 'catalog-bay-btn', 'data-catalog-clear': '' }, CARD_CATALOG_TEXT.clearSearch);
        clear.addEventListener('click', () => {
          query = '';
          bayFilter = 0;
          search.value = '';
          for (const item of bayButtons) item.btn.setAttribute('aria-pressed', item.bay === 0 ? 'true' : 'false');
          renderResults();
        });
        list.appendChild(clear);
      }
      return;
    }
    for (const entry of matches) {
      const row = domEl('div', { className: 'catalog-row', 'data-catalog-book': entry.key });
      const main = domEl('div', { className: 'catalog-main' });
      main.appendChild(entry.pic ? bookFront(entry, { small: true }) : domEl('img', { src: bookIcon(entry.cover), alt: '', width: '42', height: '21' }));
      const info = domEl('div', { className: 'catalog-info' });
      info.appendChild(domEl('strong', {}, entry.title));
      const metaParts = [];
      if (entry.by) metaParts.push(`by ${entry.by}`);
      if (entry.pages) metaParts.push(HALL_BOOKS_TEXT.pages(entry.pages));
      if (metaParts.length) info.appendChild(domEl('span', { className: 'catalog-meta' }, metaParts.join(' · ')));
      if (entry.matchSnippet) {
        const snippetText = entry.matchPage ? `Page ${entry.matchPage}: ${entry.matchSnippet}` : entry.matchSnippet;
        info.appendChild(domEl('span', { className: 'catalog-blurb catalog-snippet', 'data-catalog-snippet': entry.key, 'data-catalog-match-page': String(entry.matchPage || 0) }, snippetText));
      } else if (entry.blurb) {
        info.appendChild(domEl('span', { className: 'catalog-blurb', 'data-catalog-blurb': entry.key }, entry.blurb));
      }
      info.appendChild(domEl('span', { className: 'catalog-loc', 'data-catalog-loc': entry.key }, entry.location));
      main.appendChild(info);
      row.appendChild(main);

      const actions = domEl('div', { className: 'catalog-actions' });
      const readBtn = domEl('button', { type: 'button', className: 'is-primary', 'data-catalog-read': entry.key }, CARD_CATALOG_TEXT.read);
      readBtn.addEventListener('click', () => readShelved(engine, entry.key, { at: entry.matchPage || 0 }));
      const bayBtn = domEl('button', { type: 'button', 'data-catalog-open-bay': `${entry.bay}:${entry.key}` }, CARD_CATALOG_TEXT.inspectBay);
      bayBtn.addEventListener('click', () => openBay(engine, entry.bay));
      actions.appendChild(readBtn);
      actions.appendChild(bayBtn);
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  search.addEventListener('input', () => {
    query = String(search.value || '');
    renderResults();
  });
  renderResults();
  mountNoteView(card, { label: title });
  search.focus?.();
  last = `catalog:${entries.length}`;
  publish(engine);
  return true;
}

/** A bay's own Bookcase window: its Books, Shelve a book into it, and (an officer) its name. */
async function openBay(engine, bay, { note = '' } = {}) {
  if (!lib) return false;
  const data = await readShelves(engine);
  if (!data || !lib) return false;
  const B = lib.bays.find((b) => b.bay === bay);
  const rows = { ...lib.rows, capacity: LIBRARY_BAY_CAPACITY, books: lib.rows.books.filter((b) => bookBay(b) === bay) };
  const readOnly = data.member === false;
  const mine = readOnly ? [] : packBooks(engine).filter(Boolean);
  const full = rows.books.length >= LIBRARY_BAY_CAPACITY;
  openBookcaseView({
    title: `${LIBRARY_TEXT.roomName(lib.rows.group.name || lib.name)}: ${B.label}`,
    kind: B.label,
    rows,
    note,
    readOnly,
    shelveEnabled: !readOnly && mine.length > 0 && !full,
    shelveReason: full ? LIBRARY_TEXT.full : mine.length ? '' : 'You have no books to shelve. Open a written note\'s menu in your pack and pick Bind into a book first.',
    onRead: (key) => readShelved(engine, key),
    onTake: readOnly ? null : (key) => takeShelved(engine, bay, key),
    onShelve: readOnly ? null : () => pickToShelve(engine, bay),
    rename: !readOnly && mayNameBays(data) ? { value: B.name, max: LIBRARY_BAY_NAME_MAX, label: LIBRARY_TEXT.nameBay, save: LIBRARY_TEXT.nameSave, onSave: (name) => nameBay(engine, bay, name) } : null,
  });
  last = `bay:${bay}:${rows.books.length}`;
  publish(engine);
  return true;
}

async function readShelved(engine, key, { at = 0 } = {}) {
  try {
    const book = bookFromSite(await account(engine).hallBook(key), Number(engine.query?.('realtimeClient')?.me?.id) || 0);
    if (book) readBook(engine, book, { at, onClose: null });
    // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
    if (book) engine.query?.('hallTourDid', 'read', { job: lib?.job }, engine);
  } catch (err) {
    say(engine, err?.message || LIBRARY_TEXT.failed);
  }
}

async function takeShelved(engine, bay, key) {
  if (!lib) return;
  let out;
  try {
    out = await account(engine).takeHallBook(lib.job, key);
  } catch (err) {
    await openBay(engine, bay, { note: err?.data?.text || err?.message || LIBRARY_TEXT.failed });
    return;
  }
  const me = Number(engine.query?.('realtimeClient')?.me?.id) || 0;
  const book = out?.status === 'taken' ? bookFromSite(out.book, me) : null;
  if (!book) {
    await openBay(engine, bay, { note: out?.text || LIBRARY_TEXT.failed });
    return;
  }
  giveBook(engine, book);
  engine.save?.();
  engine.pushActivity?.(`You took ${asWritten(book.title)} out.`);
  last = `took:${key}`;
  await openBay(engine, bay, { note: `You took ${book.title} out.` });
}

function pickToShelve(engine, bay) {
  const books = packBooks(engine).map((b, copy) => (b ? { copy, title: b.title, cover: bookCover(b) } : null)).filter(Boolean);
  if (!books.length) return;
  if (books.length === 1) {
    shelve(engine, bay, books[0].copy);
    return;
  }
  openBookPicker({ books, onPick: (copy) => shelve(engine, bay, copy), onClose: () => openBay(engine, bay) });
}

/** Shelve the pack's Book `copy` into `bay` (the site checks the bay's sixty and, past the first, the Library). */
async function shelve(engine, bay, copy) {
  const words = packBooks(engine)[copy];
  if (!lib || !words) return;
  let out;
  try {
    out = await account(engine).shelveHallBook(lib.job, { op: newOp(), book: shelvePayload(words), bay });
  } catch (err) {
    await openBay(engine, bay, { note: err?.data?.text || err?.message || LIBRARY_TEXT.failed });
    return;
  }
  if (out?.status !== 'shelved') {
    last = `shelve:refused:${out?.why || ''}`;
    await openBay(engine, bay, { note: out?.text || LIBRARY_TEXT.failed });
    return;
  }
  const want = JSON.stringify(words);
  const at = packBooks(engine).findIndex((b) => JSON.stringify(b) === want);
  if (at >= 0) takePackBook(engine, at);
  engine.save?.();
  const title = out.book?.title || words.title;
  engine.pushActivity?.(`You put ${asWritten(title)} on the shelf.`);
  last = `shelved:${bay}:${out.book?.key || ''}`;
  // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
  engine.query?.('hallTourDid', 'shelve', { job: lib.job }, engine);
  await openBay(engine, bay, { note: `You put ${title} on the shelf.` });
}

/** Name bay `bay` (the administrator and officers; '' gives it back its number). */
async function nameBay(engine, bay, raw) {
  if (!lib) return;
  const name = cleanBayName(raw);
  let note;
  let done;
  try {
    const out = await account(engine).nameHallBay(lib.job, bay, name);
    if (lib) drawShelves(engine, { ...lib.data, bays: out?.bays || lib.data?.bays });
    note = name ? LIBRARY_TEXT.named(name) : LIBRARY_TEXT.unnamed(bay);
    done = `named:${bay}:${name}`;
  } catch (err) {
    note = err?.status === 403 ? LIBRARY_TEXT.nameOfficers : err?.data?.text || err?.message || LIBRARY_TEXT.failed;
    done = `named:refused:${bay}`;
  }
  await openBay(engine, bay, { note });
  last = done;
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

function bind(engine) {
  const c = engine.mode === 'multiplayer' ? engine.query?.('realtimeClient') : null;
  if (!c || bound === c) return;
  bound = c;
  // A Book shelved or taken out, a bay named (the site tells the server, which tells the Library and the street).
  c.on('msg:hall_library', (msg) => {
    if (lib && String(msg?.job) === lib.job) readShelves(engine);
  });
}

export const hallLibraryFeature = {
  id: HALL_LIBRARY_FEATURE_ID,

  onStreetEnter(s, engine) {
    clearStreet(engine);
    clearRoom(engine);
    const job = hallBooksJob(s?.tsid);
    if (job && mpLive(engine) && !engine.transientInstance?.()) {
      street = { job, state: undefined, bounds: s?.bounds || null };
      drawStreet(engine, job, libraryState(engine, job), s?.bounds || null);
    }
    publish(engine);
  },

  onStreetClear(engine) {
    clearStreet(engine);
    clearRoom(engine);
    publish(engine);
  },

  onTick(_dt, now, engine) {
    if (!mpLive(engine)) return;
    bind(engine);
    // The project's row can come after the street is drawn, and the project can finish while you stand there.
    if (street && now - (hallLibraryFeature._at || 0) > 1000) {
      hallLibraryFeature._at = now;
      const state = libraryState(engine, street.job);
      if (state !== street.state) drawStreet(engine, street.job, state, street.bounds);
    }
    // A name newly lifted over the night's dark is drawn again for its first few seconds there (redrawLifted).
    if (lib && now - (hallLibraryFeature._liftAt || 0) > 1000) {
      hallLibraryFeature._liftAt = now;
      for (const l of lib.labels || []) {
        if (l.destroyed || typeof l.text !== 'string') continue;
        const layer = l.parentRenderLayer || null;
        if (l._liftLayer !== layer) {
          l._liftLayer = layer;
          l._liftDraws = 0;
        }
        if (layer && l._liftDraws < LIFT_DRAWS && redrawLifted(l)) l._liftDraws += 1;
      }
    }
    if (lib && now - (hallLibraryFeature._skyAt || 0) > 5000) {
      hallLibraryFeature._skyAt = now;
      if (libraryJob(engine.streetTsid) !== lib.job) clearRoom(engine);
      else paintSky(engine);
    }
  },

  /** hall-books-feature: the Bookcase is put away once the Annex has replaced it. */
  hallBookcaseHidden(job, engine) {
    if (!engine || !mpLive(engine)) return null;
    return bookcaseStands(libraryState(engine, String(job || ''))) ? null : true;
  },

  /** group-hall-social-feature showLibrary: the reading room is up. */
  hallLibraryShown(info, engine) {
    showRoom(engine, info || {});
    // QA (solo pages only: qa-gate): open a bay's window, search the Card Catalog, name a bay, read the state.
    exposeQA('groddleHallLibrary', {
      state: () => hallLibraryFeature._state(),
      openBay: (bay) => openBay(engine, Number(bay) || 1),
      openCardCatalog: () => openCardCatalog(engine),
      nameBay: (bay, name) => nameBay(engine, Number(bay) || 1, String(name ?? '')),
    });
    return true;
  },

  /** #1385: bind placed Card Catalog pieces in the Library reading room. */
  hallRoomShown({ library = false, pieces = [], decorating = null } = {}, engine) {
    if (!library || !lib) return null;
    lib.pieces = Array.isArray(pieces) ? pieces : [];
    lib.decorating = typeof decorating === 'function' ? decorating : null;
    syncCardCatalogTargets(engine);
    return null;
  },

  /** The hall bar's Card Catalog button (group-hall-social-feature.js renderBar): the way in from anywhere in the room. */
  hallLibraryCatalog(engine) {
    openCardCatalog(engine);
    return true;
  },

  verbsFor(target, engine) {
    if (target?.featureId !== HALL_LIBRARY_FEATURE_ID) return null;
    if (target.classId === CLASS_ANNEX_DOOR) {
      // Mogen chat 2026-12-29 + Austin Option A: during an Open House, non-member visitors may
      // enter the Library in read-only mode; otherwise show the door locked with the members-only reason.
      const owner = hallOwnerOf(engine, target.state?.job);
      const mine = engine?.query?.('myGroupIds', engine);
      const outsider = Boolean(owner?.group?.id && Array.isArray(mine) && !mine.some((g) => Number(g) === Number(owner.group.id)));
      const openMin = Number(engine?.query?.('hallOpenMinutes', target.state?.job)) || 0;
      if (outsider && !(openMin > 0)) {
        const why = LIBRARY_TEXT.members(owner.group.name);
        return [{ id: 'hall_library_enter', label: LIBRARY_TEXT.enterVerb, tooltip: why, reason: why, enabled: false, durationMs: 0, primary: true }];
      }
      const tip = outsider && openMin > 0 ? `${LIBRARY_TEXT.enterTip} (Open House: read-only)` : LIBRARY_TEXT.enterTip;
      return [{ id: 'hall_library_enter', label: LIBRARY_TEXT.enterVerb, tooltip: tip, enabled: true, durationMs: 0, primary: true }];
    }
    if (target.classId === CLASS_BAY) return [{ id: 'hall_library_browse', label: LIBRARY_TEXT.browse, tooltip: LIBRARY_TEXT.browseTip, enabled: true, durationMs: 0, primary: true }];
    if (target.classId === CLASS_CARD_CATALOG) {
      if (lib?.decorating?.()) return null;
      return [{ id: 'hall_library_catalog', label: CARD_CATALOG_TEXT.verb, tooltip: CARD_CATALOG_TEXT.verbTip, enabled: true, durationMs: 0, primary: true }];
    }
    return null;
  },

  runVerb(target, _verbId, engine) {
    if (target?.featureId !== HALL_LIBRARY_FEATURE_ID) return false;
    if (target.classId === CLASS_ANNEX_DOOR) {
      engine.query?.('hallLibraryEnter', target.state?.job, engine);
      return true;
    }
    if (target.classId === CLASS_BAY) {
      openBay(engine, Number(target.state?.bay) || 1);
      return true;
    }
    if (target.classId === CLASS_CARD_CATALOG) {
      openCardCatalog(engine);
      return true;
    }
    return false;
  },

  /** Tests and QA. */
  _state() {
    return { last, street: street ? { job: street.job, state: street.state ?? null, x: street.x ?? null, y: street.y ?? null, door: Boolean(street.target) } : null, room: lib ? { job: lib.job, bays: lib.bays.map((b) => ({ ...b })), sky: Boolean(lib.sky), catalogTargets: lib.catalogTargets?.length || 0 } : null };
  },
  _api(engine) {
    return { openBay: (bay) => openBay(engine, bay), openCardCatalog: () => openCardCatalog(engine), shelve: (bay, copy = 0) => shelve(engine, bay, copy), nameBay: (bay, name) => nameBay(engine, bay, name), read: () => readShelves(engine) };
  },
  _reset() {
    street = null;
    lib = null;
    last = '';
    bound = null;
    closeBookView({ silent: true });
  },
};
