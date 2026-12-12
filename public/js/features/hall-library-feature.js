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
 *   book), each bay's name over its arch, and the two windows' sky at Ur's hour (#1150: stars at night).
 *   A bay opens its own Bookcase window: read, take out and shelve into that bay (sixty each); the
 *   administrator and officers name it there.
 * - The realtime server's hall_library (a Book shelved, taken out, a bay named) reads the shelves again.
 *
 * QA (solo): ?autostart=1&fresh=1&questoffer=off&halldemo=built&halllib=build|built&hallstart=library
 * (built: straight into the reading room). Canvas data hallLibrary (street:<job>:<annex|stage> |
 * room:<job> | ''), hallLibraryBays (count;count;count), hallLibraryLast.
 */

import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { textureFromUrl } from '../textures.js?v=0b52501e';
import { floorYAt } from '../group-hall-lot.js?v=25fd8b34';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';
import { dametimeParts } from '../game-day.js?v=1d62b128';
import { starField } from '../sky-clock.js?v=98daf61b';
import { HALL_BOOK_PLACES, hallBooksJob, libraryRows } from '../group-hall-books.js?v=8af351e2';
import { bookCover, bookFromSite, shelvePayload } from '../books.js?v=c97fb999';
import { closeBookView, openBookPicker, openBookcaseView } from '../book-view.js?v=8096d18a';
import { hallLive } from '../hall-demo.js?v=d392d3d2';
import { hallOwnerOf } from '../group-hall-street.js?v=f386afed';
import {
  LIBRARY_BAY_CAPACITY,
  LIBRARY_BAY_LABEL,
  LIBRARY_BAY_NAME_MAX,
  LIBRARY_ROOM,
  LIBRARY_TEXT,
  SHELF_BOOK,
  bookBay,
  bookcaseStands,
  cleanBayName,
  LIBRARY_ROOF_PREFIX,
  libraryAnnexFor,
  libraryAnnexRoofLines,
  libraryAnnexX,
  libraryBays,
  libraryJob,
  libraryShelfSpots,
  librarySkyAt,
  mayNameBays,
  shelfBookUrl,
} from '../group-hall-library.js?v=d1d00013';
import { giveBook, packBooks, readBook, takePackBook } from './hall-books-feature.js?v=35071eb1';

export const HALL_LIBRARY_FEATURE_ID = 'hall-library';
const CLASS_ANNEX_DOOR = 'hall_library_annex_door';
const CLASS_BAY = 'hall_library_bay';
/** The bays' shelves and names: behind the furniture (homes-feature's holders, 12 and up) and the avatars. */
const SHELF_Z = 7;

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
  const y = floorYAt(engine.platforms, x, place.y - (Number(bounds?.t) || 0));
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

/** Paint the sky behind each window's glass (in the room's backdrop, under the wall, so the frames stay over it). */
function paintSky(engine) {
  const g = lib?.sky;
  if (!g || g.destroyed) return;
  const look = skyNow();
  if (g.lookKey === look.key) return;
  g.lookKey = look.key;
  g.clear();
  const [top, mid, bottom] = look.stops;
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
  }
  engine?.setData?.('hallLibrarySky', look.key === 'day' ? 'day' : look.stars > 0.05 ? 'night' : 'dusk');
}

/** The room's backdrop container (homes-feature interiorBackground's house), where the sky goes under the wall. */
function backdropOf(background) {
  const kids = background?.children || [];
  return kids.find((c) => (c.children?.length || 0) >= 2) || background || null;
}

function clearRoom(engine) {
  if (!lib) return;
  for (const t of lib.targets || []) engine?.unregister?.(t);
  for (const c of [...(lib.shelves?.values() || []), ...(lib.labels || [])]) if (c && !c.destroyed) c.destroy({ children: true });
  if (lib.sky && !lib.sky.destroyed) lib.sky.destroy();
  lib = null;
}

/** Draw the reading room's own parts once its scene is up (group-hall-social-feature showLibrary). */
function showRoom(engine, info) {
  clearRoom(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  lib = { job: String(info.job), group: Number(info.group) || 0, name: String(info.name || ''), data: null, bays: libraryBays({}), shelves: new Map(), labels: [], targets: [], sky: null };
  // The windows' sky, under the wall.
  const house = backdropOf(info.background);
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
    // Its name, on the alcove's plinth under its sill (eye level: the camera never crops it).
    const label = new PIXI.Text({ text: LIBRARY_TEXT.bay(B.bay), style: { fontFamily: WORLD_FONT_FAMILY, fontSize: LIBRARY_BAY_LABEL.fontSize, fontWeight: '700', fill: 0xfff3d6, stroke: { color: 0x3b2410, width: LIBRARY_BAY_LABEL.stroke }, align: 'center', padding: 2 } });
    label.resolution = 3;
    label.anchor?.set(0.5, 0.5);
    label.x = B.outer[0] + B.outer[2] / 2;
    label.y = B.outer[1] + B.outer[3] + LIBRARY_BAY_LABEL.dy;
    label.zIndex = SHELF_Z;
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
    engine.entityLayer.addChild(shelf, label, hit);
    lib.labels.push(hit);
    const target = engine.register?.({ featureId: HALL_LIBRARY_FEATURE_ID, classId: CLASS_BAY, label: LIBRARY_TEXT.bay(B.bay), subtitle: LIBRARY_TEXT.baySub(0), sprite: hit, state: { bay: B.bay, job: lib.job } });
    if (target) lib.targets.push(target);
  }
  last = `room:${lib.job}`;
  publish(engine);
  readShelves(engine);
}

/** The shelves as the site has them now: each bay's Books, names and counts. */
async function readShelves(engine) {
  const job = lib?.job;
  const acc = account(engine);
  if (!job || !acc) return null;
  let data;
  try {
    data = await acc.hallLibrary(job);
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
    if (label && !label.destroyed && label.text !== b.label) {
      label.text = b.label;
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

/** A bay's own Bookcase window: its Books, Shelve a book into it, and (an officer) its name. */
async function openBay(engine, bay, { note = '' } = {}) {
  if (!lib) return false;
  const data = await readShelves(engine);
  if (!data || !lib) return false;
  const B = lib.bays.find((b) => b.bay === bay);
  const rows = { ...lib.rows, capacity: LIBRARY_BAY_CAPACITY, books: lib.rows.books.filter((b) => bookBay(b) === bay) };
  const mine = packBooks(engine).filter(Boolean);
  const full = rows.books.length >= LIBRARY_BAY_CAPACITY;
  openBookcaseView({
    title: `${LIBRARY_TEXT.roomName(lib.rows.group.name || lib.name)}: ${B.label}`,
    kind: B.label,
    rows,
    note,
    shelveEnabled: mine.length > 0 && !full,
    shelveReason: full ? LIBRARY_TEXT.full : mine.length ? '' : 'You have no books to shelve. Open a written note\'s menu in your pack and pick Bind into a book first.',
    onRead: (key) => readShelved(engine, key),
    onTake: (key) => takeShelved(engine, bay, key),
    onShelve: () => pickToShelve(engine, bay),
    rename: mayNameBays(data) ? { value: B.name, max: LIBRARY_BAY_NAME_MAX, label: LIBRARY_TEXT.nameBay, save: LIBRARY_TEXT.nameSave, onSave: (name) => nameBay(engine, bay, name) } : null,
  });
  last = `bay:${bay}:${rows.books.length}`;
  publish(engine);
  return true;
}

async function readShelved(engine, key) {
  try {
    const book = bookFromSite(await account(engine).hallBook(key), Number(engine.query?.('realtimeClient')?.me?.id) || 0);
    if (book) readBook(engine, book, { onClose: null });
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
  const book = out?.status === 'taken' ? bookFromSite(out.book, 0) : null;
  if (!book) {
    await openBay(engine, bay, { note: out?.text || LIBRARY_TEXT.failed });
    return;
  }
  giveBook(engine, book);
  engine.save?.();
  engine.pushActivity?.(`You took ${book.title} out.`);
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
  engine.pushActivity?.(`You put ${title} on the shelf.`);
  last = `shelved:${bay}:${out.book?.key || ''}`;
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
    // QA (solo pages only: qa-gate): open a bay's window, read the state.
    exposeQA('groddleHallLibrary', { state: () => hallLibraryFeature._state(), openBay: (bay) => openBay(engine, Number(bay) || 1) });
    return true;
  },

  verbsFor(target) {
    if (target?.featureId !== HALL_LIBRARY_FEATURE_ID) return null;
    if (target.classId === CLASS_ANNEX_DOOR) return [{ id: 'hall_library_enter', label: LIBRARY_TEXT.enterVerb, tooltip: LIBRARY_TEXT.enterTip, enabled: true, durationMs: 0, primary: true }];
    if (target.classId === CLASS_BAY) return [{ id: 'hall_library_browse', label: LIBRARY_TEXT.browse, tooltip: LIBRARY_TEXT.browseTip, enabled: true, durationMs: 0, primary: true }];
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
    return false;
  },

  /** Tests and QA. */
  _state() {
    return { last, street: street ? { job: street.job, state: street.state ?? null, x: street.x ?? null, y: street.y ?? null, door: Boolean(street.target) } : null, room: lib ? { job: lib.job, bays: lib.bays.map((b) => ({ ...b })), sky: Boolean(lib.sky) } : null };
  },
  _api(engine) {
    return { openBay: (bay) => openBay(engine, bay), shelve: (bay, copy = 0) => shelve(engine, bay, copy), nameBay: (bay, name) => nameBay(engine, bay, name), read: () => readShelves(engine) };
  },
  _reset() {
    street = null;
    lib = null;
    last = '';
    bound = null;
    closeBookView({ silent: true });
  },
};
