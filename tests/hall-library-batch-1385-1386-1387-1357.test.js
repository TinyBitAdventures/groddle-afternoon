/**
 * Group Hall & Group Library batch tests:
 * 1. #1386: Library Lamp tabletop placement + front-plat rider holder inheritance + Library exit door clearing (no phantom Bay 2 door).
 * 2. #1387: Full 12-piece Hall & Library furniture foot sweep (zero floor hoverers, starter sink adjusted 18->3).
 * 3. #1357: Group Hall Decorating ergonomics (tabletop on Hall tables, placed-piece Change Style, optimistic drag/rider ghost, Machine Room Hopper hint, Member Notes on Hall Bulletin Board).
 * 4. #1385: Local Group Library Card Catalog behind Testing Lab feature flag (Testers' Lab card + searchable modal indexing all shelved books).
 *
 * Run: node --test tests/hall-library-batch-1385-1386-1387-1357.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HALL_FURNITURE_DECOR, LIBRARY_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=efc6c979';
import {
  LIBRARY_EXIT,
  LIBRARY_ROOM,
  LIBRARY_STARTER,
  libraryDoorClearX,
  libraryRoomDecor,
} from '../public/js/group-hall-library.js?v=e8c3646b';
import {
  HALL_TEXT,
  hallDragSnap,
  hallPiecesAt,
  hallRoomDecor,
} from '../public/js/group-hall-social.js?v=b2750b0a';
import {
  INTERIOR,
  PLACED_NORMALLY,
  createHomeDecorState,
  furnitureDrawsInFront,
  furnitureSize,
  moveFurniture,
  placeFurniture,
  platLineY,
  renderOrder,
  restLines,
  restY,
  snapPlacement,
} from '../public/js/home-decor.js?v=ec345cb3';
import { EXTRAS_TEXT } from '../public/js/hall-extras.js?v=7c2c73d1';
import {
  HALL_BOARD_NOTES_MAX,
  HALL_BOARD_NOTE_MAX_CHARS,
  HALL_GOALS_TEXT,
  canDeleteHallBoardNote,
  cleanHallBoardNote,
  normalizeHallBoardNotes,
  setHallGoals,
} from '../public/js/hall-goals.js?v=1cb0ce8b';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { hallGoalsFeature, openBoard } from '../public/js/features/hall-goals-feature.js?v=37606d98';
import {
  CARD_CATALOG_FEATURE_ID,
  CARD_CATALOG_FLAG_KEY,
  CARD_CATALOG_TEXT,
  bookBlurb,
  buildCardCatalogIndex,
  cardCatalogEnabled,
  cardCatalogFlagOn,
  matchSnippet,
  searchCardCatalog,
  setCardCatalogFlag,
  shelfRowForIndex,
} from '../public/js/library-card-catalog.js?v=4e9fd912';
import { libraryRows } from '../public/js/group-hall-books.js?v=f91e741a';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=2c033b96';
import { hallLibraryFeature } from '../public/js/features/hall-library-feature.js?v=c7370a02';
import { demoAccount } from '../public/js/features/hall-books-feature.js?v=3ee65838';
import { closeNoteView } from '../public/js/note-view.js?v=309ed2ae';
import { SITE_DIR } from '../tools/repos.mjs';

const HAS_SITE = existsSync(join(SITE_DIR, 'src/HallSocial.php'));
const PHP = '/usr/bin/php';

describe('#1386: Library Lamp tabletop placement, front-plat rider inheritance, and Library door clearing', () => {
  it('library_furniture_lamp is tabletop: true and in PLACED_NORMALLY, and snaps onto Reading Tables and Hall Tables', () => {
    const def = LIBRARY_FURNITURE_DECOR.library_furniture_lamp;
    assert.equal(def.tabletop, true);
    assert.ok(PLACED_NORMALLY.includes('library_furniture_lamp'));

    // Place Reading Lamp onto a front-plat Reading Table in the Library.
    const lib = createHomeDecorState(libraryRoomDecor(null));
    const table = lib.placed.find((p) => p.classTsid === 'library_furniture_table');
    const lamp = lib.placed.find((p) => p.classTsid === 'library_furniture_lamp');
    assert.ok(table && lamp);
    const [topLine] = restLines(table);
    assert.ok(topLine, 'Reading Table exposes a top restLine');

    const res = moveFurniture(lib, lamp.id, { x: table.x, y: topLine.top - 5 });
    assert.equal(res.ok, true);
    assert.equal(lamp.on, table.id, 'Reading Lamp rests on Reading Table');
    assert.equal(lamp.y, topLine.top);

    // Rider on front-plat table inherits host front holder via renderOrder() and furnitureDrawsInFront().
    const ordered = renderOrder(lib);
    const lampInOrder = ordered.find((r) => r.id === lamp.id);
    const tableInOrder = ordered.find((r) => r.id === table.id);
    assert.equal(furnitureDrawsInFront(tableInOrder), true, 'front Reading Table draws in front');
    assert.equal(furnitureDrawsInFront(lampInOrder), true, 'Reading Lamp rider inherits front holder from table');
    assert.equal(furnitureDrawsInFront(lamp, lib), true, 'furnitureDrawsInFront(item, state) also resolves root host');
    assert.ok(ordered.indexOf(lampInOrder) > ordered.indexOf(tableInOrder), 'lamp draws immediately above its table');

    // Hit-testing picks the lamp ahead of the table underneath it.
    const hits = hallPiecesAt(lib, { x: lamp.x, y: lamp.y - 20 });
    assert.equal(hits[0]?.id, lamp.id, 'lamp wins hit-test over front-plat table');

    // Standing directly on the floor (not on a table), Reading Lamp stays behind the avatar (#1362).
    const floorRes = moveFurniture(lib, lamp.id, { x: 420, y: platLineY('front') });
    assert.equal(floorRes.ok, true);
    assert.equal(lamp.on, null);
    assert.equal(furnitureDrawsInFront(lamp), false);
    const orderedFloor = renderOrder(lib);
    assert.equal(furnitureDrawsInFront(orderedFloor.find((r) => r.id === lamp.id)), false);
  });

  it('hallDragSnap in the Group Library allows Bay 2 (x=750) and clears the real Library exit door (x=201)', () => {
    const lib = createHomeDecorState(libraryRoomDecor(null));
    const table = lib.placed.find((p) => p.classTsid === 'library_furniture_table');
    // Dragging the Reading Table dead-center on Bay 2 (x=750) MUST NOT be pushed away by a phantom Hall Machine Room door.
    const bay2 = hallDragSnap(lib, table, { x: 750, y: platLineY('front') }, null, { library: true });
    assert.ok(bay2);
    assert.equal(bay2.snap.x, 750, 'Library Bay 2 center x=750 is free (no phantom Machine Room door)');

    // Dragging directly over the real Library exit door (x=201) clears it!
    const half = Math.ceil(furnitureSize(table.classTsid).w / 2);
    const onDoor = hallDragSnap(lib, table, { x: LIBRARY_EXIT.x, y: platLineY('chair') }, null, { library: true });
    assert.ok(onDoor);
    assert.ok(Math.abs(onDoor.snap.x - LIBRARY_EXIT.x) >= LIBRARY_EXIT.w / 2 + 12 + half, `cleared Library exit door (got x=${onDoor.snap.x})`);

    // Direct helper test: narrow piece left of door vs center of door.
    assert.equal(libraryDoorClearX(750, 60), 750);
    assert.ok(libraryDoorClearX(LIBRARY_EXIT.x, 40) >= LIBRARY_EXIT.x + LIBRARY_EXIT.w / 2 + 12 + 40);

    // Meanwhile in the Hall Room, the middle Machine Room door at x=750 IS still cleared.
    const hall = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } }));
    const hTable = placeFurniture(hall, {}, 'hall_furniture_table', { x: 1000, plat: 'front' }).item;
    const onHallMid = hallDragSnap(hall, hTable, { x: 750, y: platLineY('front') }, null, { library: false });
    assert.notEqual(onHallMid.snap.x, 750, 'Hall Room still clears real middle Machine Room door at x=750');
  });
});

describe('#1387: Full 12-piece Hall & Library furniture foot offset sweep', () => {
  it('sets measured foot offsets for all hovering Hall & Library pieces and keeps every front plat inside floorFront', () => {
    const expected = {
      hall_furniture_table: -12,
      hall_furniture_bench: -10,
      hall_furniture_lectern: -7,
      hall_furniture_banner: -3,
      hall_furniture_plinth: 0,
      hall_furniture_coat_stand: -2,
      library_furniture_table: -15,
      library_furniture_armchair: -6,
      library_furniture_lamp: 0,
      library_furniture_ladder: 0,
      library_furniture_card_catalog: -9,
      library_furniture_globe: -7,
    };
    const all = { ...HALL_FURNITURE_DECOR, ...LIBRARY_FURNITURE_DECOR };
    assert.equal(Object.keys(all).length, 12);
    for (const [cls, wantFoot] of Object.entries(expected)) {
      assert.equal(all[cls].art.foot, wantFoot, `${cls} foot`);
      const backY = restY(cls, 'bookshelf');
      assert.equal(backY, platLineY('bookshelf') - wantFoot, `${cls} bookshelf y`);
      const frontY = restY(cls, 'front');
      assert.ok(frontY <= INTERIOR.floorFront, `${cls} front y (${frontY}) <= floorFront (${INTERIOR.floorFront})`);
    }
  });

  it('adjusts Library starter Reading Table sink from 18 to 3 so its final y stays 658 (within floorFront)', () => {
    const starterTable = LIBRARY_STARTER.find((r) => r.classTsid === 'library_furniture_table');
    assert.equal(starterTable.sink, 3);
    const room = libraryRoomDecor(null);
    const table = room.placed.find((r) => r.classTsid === 'library_furniture_table');
    assert.equal(table.y, 658);
    assert.ok(table.y <= INTERIOR.floorFront);
  });
});

describe('#1357: Hall tabletop items, Hopper hint, and Member Notes on Bulletin Board', () => {
  it('Hall tables accept tabletop lamps and tabletop riders inherit front-plat depth', () => {
    const hall = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } }));
    const table = placeFurniture(hall, {}, 'hall_furniture_table', { x: 1050, plat: 'front' }).item;
    const lamp = placeFurniture(hall, { furniture_tablelamp: 1 }, 'furniture_tablelamp', { x: 1060 }, { from: 'pack' }).item;
    assert.equal(lamp.on, table.id);
    assert.equal(lamp.y, table.y - 84);
    const ordered = renderOrder(hall);
    assert.equal(furnitureDrawsInFront(ordered.find((r) => r.id === lamp.id)), true);
  });

  it('Machine Room Hopper provides a clear tooltip/hint with no em-dashes or en-dashes', () => {
    assert.ok(EXTRAS_TEXT.hopperSub.includes('Fuel Cells'));
    assert.ok(EXTRAS_TEXT.hopperHint.includes('pack'));
    assert.ok(EXTRAS_TEXT.hopperHint.includes('group machines'));
    for (const text of [EXTRAS_TEXT.hopper, EXTRAS_TEXT.hopperSub, EXTRAS_TEXT.hopperHint, EXTRAS_TEXT.hopperEmpty]) {
      assert.doesNotMatch(text, /[—–]/, `no em/en dash in: ${text}`);
    }
  });

  it('Member Notes pure helpers clean, normalize, cap length/count, and enforce delete permissions', () => {
    assert.equal(cleanHallBoardNote('  <b>Hello</b>\n\n\nworld!  '), 'bHello/b\n\nworld!'.replace('bHello/b', 'bHello/b'));
    assert.equal(cleanHallBoardNote('   <b>Hello</b>   '), 'bHello/b');
    assert.equal(cleanHallBoardNote('x'.repeat(400)).length, HALL_BOARD_NOTE_MAX_CHARS);

    const payload = normalizeHallBoardNotes({
      notes: [
        { id: 10, body: 'Party tonight!', author: { id: 5, name: 'Ada' }, at: '2026-12-16T01:00:00Z' },
        { id: 0, body: 'Bad id' },
        { id: 11, body: '   ' },
      ],
    });
    assert.equal(payload.notes.length, 1);
    assert.equal(payload.max, HALL_BOARD_NOTES_MAX);
    assert.equal(canDeleteHallBoardNote(payload.notes[0], 5, false), true, 'author can delete own note');
    assert.equal(canDeleteHallBoardNote(payload.notes[0], 99, false), false, 'regular member cannot delete others note');
    assert.equal(canDeleteHallBoardNote(payload.notes[0], 99, true), true, 'officer/admin can delete any note');

    for (const [k, v] of Object.entries(HALL_GOALS_TEXT)) {
      const sample = typeof v === 'function' ? (k === 'stageNeeds' ? v(['Water'], 2) : v('alph', 'test', 3, 20)) : String(v);
      assert.doesNotMatch(sample, /[—–]/, `no em/en dash in HALL_GOALS_TEXT.${k}: ${sample}`);
    }
  });

  it('Bulletin Board modal renders Member Notes even with no active Giant request, and supports post & delete', async () => {
    const saved = { document: globalThis.document, window: globalThis.window, PIXI: globalThis.PIXI };
    const made = [];
    const bodyKids = [];
    globalThis.PIXI = fakePixi;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = {
      baseURI: 'http://localhost/',
      createElement: (tag) => {
        const el = new FakeEl(tag);
        made.push(el);
        return el;
      },
      getElementById: () => null,
      querySelector: () => null,
      head: { appendChild() {}, append() {} },
      body: {
        appendChild(n) { bodyKids.push(n); return n; },
        append(...ns) { bodyKids.push(...ns); },
      },
      addEventListener() {},
      removeEventListener() {},
    };
    try {
      setHallFeatures(true);
      hallGoalsFeature._reset();
      setHallGoals(true);
      let notes = [{ id: 1, body: 'Welcome everyone!', author: { id: 2, name: 'Mabbie' }, at: '2026-12-15T12:00:00Z', canDelete: false }];
      const fakeNotesApi = {
        async hallBoardNotes() { return { notes: [...notes], max: 20, maxChars: 280, canPost: true }; },
        async postHallBoardNote(_gid, body) {
          const n = { id: 2, body, author: { id: 1, name: 'You' }, at: '2026-12-16T00:00:00Z', canDelete: true };
          notes = [n, ...notes];
          return { note: n, notes: [...notes], max: 20, maxChars: 280, canPost: true };
        },
        async deleteHallBoardNote(_gid, id) {
          notes = notes.filter((x) => x.id !== id);
          return { deleted: id, notes: [...notes], max: 20, maxChars: 280, canPost: true };
        },
      };
      const listeners = new Map();
      const fakeClient = {
        state: 'online',
        me: { id: 1, name: 'You' },
        on(evt, fn) {
          listeners.set(evt, fn);
          return () => listeners.delete(evt);
        },
        send() { return true; },
      };
      const streetTsid = HALL_STREET_JOBS[692].tsid;
      const engine = {
        mode: 'multiplayer',
        streetTsid,
        PIXI: fakePixi,
        entityLayer: new Display(),
        platforms: [{ x1: -3000, y1: 0, x2: 3000, y2: 0 }],
        inv: {},
        setData() {},
        toast() {},
        pushActivity() {},
        register: (t) => t,
        unregister() {},
        query(hook) {
          if (hook === 'myGroupList') return [{ id: 7, name: 'Test Club', role: 'member', hall: { job: '692' } }];
          if (hook === 'groupHallOwner') return { group: { id: 7, name: 'Test Club' } };
          return null;
        },
      };
      hallGoalsFeature._setNotesApi(fakeNotesApi);
      hallGoalsFeature._setClient(fakeClient, engine);
      hallGoalsFeature.onStreetEnter({ tsid: streetTsid, bounds: { l: -3000, t: -1000, r: 3000, b: 0 } }, engine);
      // Emit hall_goals with NO active Giant request (req: null)!
      listeners.get('msg:hall_goals')({ on: true, group: 7, job: '692', week: { n: 1, start: 0, end: 0 }, active: 3, fulfilled: 2, req: null, seed: null, garden: false });

      assert.equal(openBoard(engine), true, 'Bulletin Board opens even with no active Giant request');
      await new Promise((r) => setTimeout(r, 20));

      const card = made.find((n) => n.dataset?.hallGoalBoard === 'notes');
      assert.ok(card, 'Board card rendered with notes mode');
      assert.ok(card.all().some((n) => n.attrs['data-hall-goal-none'] === ''), 'Shows no-active-request copy');
      assert.ok(card.all().some((n) => n.attrs['data-hall-board-note'] === '1'), 'Shows existing member note');

      // Post a new note.
      const ta = card.all().find((n) => n.attrs['data-hall-board-input'] === '');
      const form = card.all().find((n) => n.attrs['data-hall-board-form'] === '');
      assert.ok(ta && form);
      ta.value = 'Mining run at 7pm!';
      form.fire('submit', { preventDefault() {} });
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(card.all().some((n) => n.attrs['data-hall-board-note'] === '2'), 'Newly posted note rendered');

      // Delete own posted note.
      const del = card.all().find((n) => n.attrs['data-hall-board-note-del'] === '2');
      assert.ok(del, 'Delete button rendered for own note');
      del.fire('click');
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(card.all().some((n) => n.attrs['data-hall-board-note'] === '2'), false, 'Deleted note removed');

      closeNoteView({ silent: true });
      hallGoalsFeature._reset();
    } finally {
      globalThis.document = saved.document;
      globalThis.window = saved.window;
      globalThis.PIXI = saved.PIXI;
    }
  });
});

describe('#1385: Local Group Library Card Catalog behind Testers\' Lab feature flag', () => {
  const store = new Map();
  let savedStorage;
  let savedBoot;

  before(() => {
    savedStorage = globalThis.localStorage;
    savedBoot = globalThis.GRODDLE_MP_BOOT;
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
  });

  after(() => {
    if (savedStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = savedStorage;
    if (savedBoot === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = savedBoot;
  });

  beforeEach(() => {
    store.clear();
    globalThis.GRODDLE_MP_BOOT = { testerLab: false, testerPoints: 0, admin: false };
  });

  it('is listed in TESTER_LAB_PROTOTYPES and gated by Testers\' Lab eligibility + feature flag', () => {
    const proto = TESTER_LAB_PROTOTYPES.find((p) => p.id === CARD_CATALOG_FEATURE_ID);
    assert.ok(proto, 'Card Catalog prototype listed in TESTER_LAB_PROTOTYPES');
    assert.equal(proto.action, 'library-card-catalog');
    assert.doesNotMatch(proto.desc, /[—–]/);

    // Off by default even for eligible testers until toggled ON.
    globalThis.GRODDLE_MP_BOOT = { testerLab: true, testerPoints: 100, admin: false };
    const mpEng = { mode: 'multiplayer', param: () => '' };
    assert.equal(cardCatalogFlagOn(), false);
    assert.equal(cardCatalogEnabled(mpEng), false);

    // Toggle flag ON -> enabled for eligible tester!
    setCardCatalogFlag(true);
    assert.equal(store.get(CARD_CATALOG_FLAG_KEY), '1');
    assert.equal(cardCatalogEnabled(mpEng), true);

    // Ineligible player online stays OFF even if flag key is set in localStorage.
    globalThis.GRODDLE_MP_BOOT = { testerLab: false, testerPoints: 5, admin: false };
    assert.equal(cardCatalogEnabled(mpEng), false);

    // Solo QA ?cardcatalog=1 enables for QA previews.
    assert.equal(cardCatalogEnabled({ mode: 'solo', param: (k) => (k === 'cardcatalog' ? '1' : '') }), true);

    // Copy has zero em/en-dashes.
    for (const v of Object.values(CARD_CATALOG_TEXT)) {
      const sample = typeof v === 'function' ? v('History', 2, 5) : String(v);
      assert.doesNotMatch(sample, /[—–]/, `no em/en dash in CARD_CATALOG_TEXT: ${sample}`);
    }
  });

  it('indexes books with blurb, bay label, and shelf row, and searches across title, author, blurb, and bay', () => {
    assert.equal(bookBlurb([{ title: 'Ch1', body: '\n  First real line.\nSecond line.' }]), 'First real line.');
    assert.equal(shelfRowForIndex(0), 1);
    assert.equal(shelfRowForIndex(11), 1);
    assert.equal(shelfRowForIndex(12), 2);

    const rows = {
      books: [
        { key: '0000000000000001', title: 'A History of Groddle', by: 'Mabbie Grendel', blurb: 'Nobody remembers.', pages: 2, cover: 'burgundy', bay: 1, shelvedBy: { id: 2, name: 'Mabbie' } },
        { key: '0000000000000002', title: 'Field Notes on Moss', by: 'Tinker Pot', blurb: 'Moss grows on the north side.', pages: 1, cover: 'forest', bay: 2, shelvedBy: { id: 3, name: 'Tinker' } },
      ],
    };
    const bays = [
      { bay: 1, name: 'History', label: 'History', count: 1 },
      { bay: 2, name: 'Botany', label: 'Botany', count: 1 },
      { bay: 3, name: '', label: 'Bay 3', count: 0 },
    ];
    const index = buildCardCatalogIndex(rows, bays);
    assert.equal(index.length, 2);
    assert.equal(index[0].bayLabel, 'History');
    assert.equal(index[0].shelf, 1);
    assert.equal(index[1].location, 'Botany · Shelf 1');

    assert.equal(searchCardCatalog(index, 'moss').length, 1);
    assert.equal(searchCardCatalog(index, 'mabbie').length, 1);
    assert.equal(searchCardCatalog(index, 'north side').length, 1);
    assert.equal(searchCardCatalog(index, 'botany').length, 1);
    assert.equal(searchCardCatalog(index, '', 2).map((b) => b.key).join(','), '0000000000000002');
    assert.equal(searchCardCatalog(index, 'nonexistent').length, 0);
  });

  it('registers Card Catalog click target ONLY when Lab flag is ON, and opens searchable modal when clicked', async () => {
    const savedDoc = globalThis.document;
    const savedPixi = globalThis.PIXI;
    const made = [];
    globalThis.PIXI = fakePixi;
    globalThis.document = {
      baseURI: 'http://localhost/',
      createElement: (tag) => {
        const el = new FakeEl(tag);
        made.push(el);
        return el;
      },
      getElementById: () => null,
      querySelector: () => null,
      head: { appendChild() {}, append() {} },
      body: { appendChild() {}, append() {} },
      addEventListener() {},
      removeEventListener() {},
    };
    try {
      globalThis.GRODDLE_MP_BOOT = { testerLab: true, testerPoints: 150, admin: false };
      const acc = demoAccount({ groupName: 'Doon-Doon-Doon', library: true });
      const registered = [];
      const engine = {
        mode: 'multiplayer',
        PIXI: fakePixi,
        entityLayer: new Display(),
        streetTsid: 'HALLLIB_692',
        param: () => '',
        setData() {},
        toast() {},
        register(t) { registered.push(t); return t; },
        unregister(t) {
          const i = registered.indexOf(t);
          if (i >= 0) registered.splice(i, 1);
        },
        query: (hook) => (hook === 'hallBooksAccount' ? acc : null),
      };
      const catalogBox = new Display();
      const pieces = [{ item: { id: 2, classTsid: 'library_furniture_card_catalog' }, box: catalogBox }];

      // 1. Flag OFF -> zero Card Catalog targets registered, openCardCatalog refused!
      hallLibraryFeature._reset();
      hallLibraryFeature.hallLibraryShown({ job: '692', group: 9, name: 'Doon-Doon-Doon', background: null }, engine);
      hallLibraryFeature.hallRoomShown({ library: true, pieces, decorating: () => false }, engine);
      assert.equal(registered.some((t) => t.classId === 'hall_library_card_catalog'), false, 'flag off: decorative only');
      assert.equal(await hallLibraryFeature._api(engine).openCardCatalog(), false);

      // 2. Toggle flag ON -> Card Catalog target registers live!
      setCardCatalogFlag(true);
      hallLibraryFeature.cardCatalogToggle(true, engine);
      const target = registered.find((t) => t.classId === 'hall_library_card_catalog');
      assert.ok(target, 'flag on: Card Catalog target registered');
      const verbs = hallLibraryFeature.verbsFor(target, engine);
      assert.equal(verbs?.[0]?.id, 'hall_library_catalog');

      // 3. Clicking it opens the searchable modal indexing all shelved books.
      hallLibraryFeature.runVerb(target, 'hall_library_catalog', engine);
      await new Promise((r) => setTimeout(r, 25));
      const modal = made.find((n) => n.attrs['data-hall-card-catalog'] === '692');
      assert.ok(modal, 'Card Catalog modal opened');
      const booksShown = modal.all().filter((n) => n.attrs['data-catalog-book']);
      assert.equal(booksShown.length, 2, 'Both shelved books indexed');
      assert.ok(modal.all().some((n) => n.attrs['data-catalog-blurb']), 'Blurb rendered');

      // Search filters live.
      const input = modal.all().find((n) => n.attrs['data-catalog-search'] === '');
      input.value = 'Moss';
      input.fire('input');
      const filtered = modal.all().filter((n) => n.attrs['data-catalog-book']);
      assert.equal(filtered.length, 1, 'Search narrowed to Field Notes on Moss');

      // Toggle flag OFF -> target unregisters cleanly.
      setCardCatalogFlag(false);
      hallLibraryFeature.cardCatalogToggle(false, engine);
      assert.equal(registered.some((t) => t.classId === 'hall_library_card_catalog'), false, 'flag disabled: target removed');

      closeNoteView({ silent: true });
      hallLibraryFeature._reset();
    } finally {
      globalThis.document = savedDoc;
      globalThis.PIXI = savedPixi;
    }
  });

  it('#1422: indexes and searches all book page headings and body text, ranking headings above body and returning snippets + page numbers', () => {
    const constitutionPages = [
      { title: 'Preamble', body: 'We the members of the Greater Groddle Historical Society gather to preserve Ur.' },
      { title: 'ARTICLE 2. MEMBERSHIP', body: 'Any citizen of Groddle may apply for membership.' },
      { title: 'ARTICLE 3. DUES', body: 'Annual dues are paid in currants at the Hall.' },
      { title: 'ARTICLE 4. ORGANIZATION', body: 'The society shall be governed by a council of five archivists.' },
      { title: 'ARTICLE 5. AMENDMENTS', body: 'Amendments to these bylaws require a two-thirds vote of all active archivists present.' },
    ];
    const commentaryPages = [
      { title: 'Introduction', body: 'A brief review of local club charters.' },
      { title: 'Commentary', body: 'Many societies model their council after the Article 4 organization rules in Groddle.' },
    ];

    // libraryRows preserves pageTexts when present and defaults to [] when absent.
    const normalized = libraryRows({
      group: { id: 9, name: 'Greater Groddle Historical Society' },
      capacity: 60,
      books: [
        {
          key: '0000000000000010',
          title: 'Constitution of the Greater Groddle Historical Society',
          authors: [{ id: 2, name: 'Mabbie Grendel' }],
          pages: constitutionPages.length,
          blurb: constitutionPages[0].body,
          pageTexts: constitutionPages,
          bay: 1,
          cover: 'navy',
        },
        {
          key: '0000000000000011',
          title: 'A Commentary on Club Charters',
          authors: [{ id: 3, name: 'Tinker Pot' }],
          pages: commentaryPages.length,
          blurb: commentaryPages[0].body,
          pageTexts: commentaryPages,
          bay: 2,
          cover: 'forest',
        },
        {
          key: '0000000000000012',
          title: 'Legacy Book Without PageTexts',
          authors: [{ id: 3, name: 'Tinker Pot' }],
          pages: 1,
          blurb: 'Older cached payload.',
          bay: 1,
        },
      ],
    });
    assert.equal(normalized.books[0].pageTexts.length, 5);
    assert.equal(normalized.books[2].pageTexts.length, 0);

    const bays = [
      { bay: 1, name: 'Charters', label: 'Charters', count: 2 },
      { bay: 2, name: 'Essays', label: 'Essays', count: 1 },
    ];
    const index = buildCardCatalogIndex(normalized, bays);
    assert.equal(index[0].pageTexts[3].page, 4);
    assert.equal(index[0].pageTexts[3].title, 'ARTICLE 4. ORGANIZATION');

    // Also supports raw `pages` array fallback when passed directly in tests.
    const rawFallbackIndex = buildCardCatalogIndex({
      books: [{ key: '0000000000000019', title: 'Raw Pages Book', by: 'Ada', pages: constitutionPages, bay: 1 }],
    }, bays);
    assert.equal(rawFallbackIndex[0].pageTexts.length, 5);
    assert.equal(rawFallbackIndex[0].pages, 5);

    // Search with exact punctuation/casing: heading match (Constitution, rank 4) beats body-only match (Commentary, rank 5) despite alphabetical order!
    const exactRes = searchCardCatalog(index, 'ARTICLE 4. ORGANIZATION');
    assert.equal(exactRes.length, 2);
    assert.equal(exactRes[0].key, '0000000000000010', 'Heading match ranks ahead of body-only match');
    assert.equal(exactRes[0].matchPage, 4);
    assert.ok(exactRes[0].matchSnippet.includes('ARTICLE 4. ORGANIZATION'));
    assert.equal(exactRes[1].key, '0000000000000011');
    assert.equal(exactRes[1].matchPage, 2);
    assert.ok(exactRes[1].matchSnippet.includes('Article 4 organization'));

    // Case-insensitive and punctuation-free search matches identically.
    const looseRes = searchCardCatalog(index, 'article 4 organization');
    assert.equal(looseRes[0].key, '0000000000000010');
    assert.equal(looseRes[0].matchPage, 4);
    assert.ok(looseRes[0].matchSnippet.includes('ARTICLE 4. ORGANIZATION'));

    // Page 5 body clause search returns matchPage 5 and body snippet.
    const bodyRes = searchCardCatalog(index, 'two-thirds vote');
    assert.equal(bodyRes.length, 1);
    assert.equal(bodyRes[0].key, '0000000000000010');
    assert.equal(bodyRes[0].matchPage, 5);
    assert.ok(bodyRes[0].matchSnippet.includes('two-thirds vote'));

    // matchSnippet trims long lines around the match within maxChars and returns null when absent.
    const longEntry = {
      pageTexts: [{
        page: 3,
        title: 'Long Chapter',
        body: `${'Background preamble words here. '.repeat(8)}Special clause: ARTICLE 4. ORGANIZATION applies to every guild member.`,
      }],
    };
    const trimmed = matchSnippet(longEntry, 'ARTICLE 4. ORGANIZATION', 70);
    assert.ok(trimmed);
    assert.equal(trimmed.page, 3);
    assert.ok(trimmed.text.length <= 70, `snippet capped at 70 chars (got ${trimmed.text.length})`);
    assert.ok(trimmed.text.includes('ARTICLE 4. ORGANIZATION'));
    assert.equal(matchSnippet(longEntry, 'unmatched phrase'), null);
  });

  it('#1422: Card Catalog modal passes { catalog: true }, renders Page N snippet, and clicking Read jumps directly to the matching page', async () => {
    const savedDoc = globalThis.document;
    const savedPixi = globalThis.PIXI;
    const made = [];
    globalThis.PIXI = fakePixi;
    globalThis.document = {
      baseURI: 'http://localhost/',
      createElement: (tag) => {
        const el = new FakeEl(tag);
        made.push(el);
        return el;
      },
      getElementById: () => null,
      querySelector: () => null,
      head: { appendChild() {}, append() {} },
      body: { appendChild() {}, append() {} },
      addEventListener() {},
      removeEventListener() {},
    };
    try {
      globalThis.GRODDLE_MP_BOOT = { testerLab: true, testerPoints: 150, admin: false };
      setCardCatalogFlag(true);
      const author = { id: 2, name: 'Mabbie Grendel' };
      const constitutionPages = [
        { title: 'Preamble', body: 'We the members of the Greater Groddle Historical Society gather to preserve Ur.', author },
        { title: 'ARTICLE 2. MEMBERSHIP', body: 'Membership is open to all Groddle citizens.', author },
        { title: 'ARTICLE 3. DUES', body: 'Dues are paid in currants.', author },
        { title: 'ARTICLE 4. ORGANIZATION', body: 'The society shall be governed by a council of five archivists.', author },
        { title: 'ARTICLE 5. AMENDMENTS', body: 'Amendments require a two-thirds vote.', author },
      ];
      const bookKey = '0000000000000042';
      const hallLibraryCalls = [];
      const acc = {
        async hallLibrary(job, opts = {}) {
          hallLibraryCalls.push({ job, opts });
          const withText = Boolean(opts?.catalog);
          return {
            group: { id: 9, name: 'Greater Groddle Historical Society' },
            admin: false,
            officer: false,
            capacity: 60,
            bays: [{ bay: 1, name: 'Charters', count: 1 }, { bay: 2, name: '', count: 0 }, { bay: 3, name: '', count: 0 }],
            books: [{
              key: bookKey,
              title: 'Constitution of the Greater Groddle Historical Society',
              authors: [author],
              pages: constitutionPages.length,
              blurb: constitutionPages[0].body,
              shelvedBy: author,
              cover: 'navy',
              bay: 1,
              ...(withText ? { pageTexts: constitutionPages.map((p) => ({ title: p.title, body: p.body })) } : {}),
            }],
            log: [],
          };
        },
        async hallBook(key) {
          assert.equal(key, bookKey);
          return {
            key: bookKey,
            title: 'Constitution of the Greater Groddle Historical Society',
            authors: [author],
            pages: constitutionPages,
            shelvedBy: author,
            cover: 'navy',
            bay: 1,
          };
        },
      };
      const engine = {
        mode: 'multiplayer',
        PIXI: fakePixi,
        entityLayer: new Display(),
        streetTsid: 'HALLLIB_692',
        param: () => '',
        setData() {},
        toast() {},
        register: (t) => t,
        unregister() {},
        query: (hook) => (hook === 'hallBooksAccount' ? acc : null),
      };

      hallLibraryFeature._reset();
      hallLibraryFeature.hallLibraryShown({ job: '692', group: 9, name: 'Greater Groddle Historical Society', background: null }, engine);
      await new Promise((r) => setTimeout(r, 15));

      const opened = await hallLibraryFeature._api(engine).openCardCatalog();
      assert.equal(opened, true);
      assert.equal(hallLibraryCalls.at(-1)?.opts?.catalog, true, 'openCardCatalog passes { catalog: true } to hallLibrary');

      const modal = made.find((n) => n.attrs['data-hall-card-catalog'] === '692');
      assert.ok(modal);
      const input = modal.all().find((n) => n.attrs['data-catalog-search'] === '');
      input.value = 'ARTICLE 4. ORGANIZATION';
      input.fire('input');

      const snippetEl = modal.all().find((n) => n.attrs['data-catalog-snippet'] === bookKey);
      assert.ok(snippetEl, 'Matching page snippet element rendered');
      assert.equal(snippetEl.textContent, 'Page 4: ARTICLE 4. ORGANIZATION');

      // Clicking Read opens the book reader directly to leaf 4 (Page 4)!
      const readBtn = modal.all().find((n) => n.attrs['data-catalog-read'] === bookKey);
      assert.ok(readBtn);
      readBtn.fire('click');
      await new Promise((r) => setTimeout(r, 25));

      const reader = made.find((n) => n.dataset?.bookLeaf === '4');
      assert.ok(reader, 'Book reader opened directly to Page 4 (leaf index 4)');
      assert.ok(reader.all().some((n) => n.textContent === 'ARTICLE 4. ORGANIZATION'), 'Page 4 heading displayed in reader');

      closeNoteView({ silent: true });
      hallLibraryFeature._reset();
    } finally {
      globalThis.document = savedDoc;
      globalThis.PIXI = savedPixi;
    }
  });
});

describe('PHP pure checks (HallSocial::cleanBoardNote & HallLibrary::blurb / pageTexts / card)', () => {
  it('validates HallSocial::cleanBoardNote, HallLibrary::blurb, HallLibrary::pageTexts, and HallLibrary::card in PHP', { skip: !HAS_SITE && 'no site checkout' }, () => {
    const script = `<?php
require ${JSON.stringify(join(SITE_DIR, 'src/WordFilter.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/LedgerGift.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/SaveShape.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/HallSocial.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/HallLibrary.php'))};
use Groddle\\Minn\\HallSocial;
use Groddle\\Minn\\HallLibrary;

assert(HallSocial::cleanBoardNote("  <b>Hello</b>\\nworld  ") === "bHello/b\\nworld");
assert(HallSocial::cleanBoardNote("   ") === "");
assert(mb_strlen(HallSocial::cleanBoardNote(str_repeat("a", 400))) === HallSocial::NOTE_MAX_CHARS);

$pages = json_encode([['title' => 'Ch 1', 'body' => "\\n  First line of story.\\nSecond line."]]);
assert(HallLibrary::blurb($pages) === "First line of story.");
assert(HallLibrary::blurb(json_encode([['title' => 'Fallback Title', 'body' => '']])) === "Fallback Title");
assert(mb_strlen(HallLibrary::blurb(json_encode([['title' => 'T', 'body' => str_repeat('x', 200)]]))) === 120);

// #1422: pageTexts slices to HallLibrary::PAGES (10) and extracts title + body.
$twelve = [];
for ($i = 1; $i <= 12; $i++) {
    $twelve[] = ['title' => "ARTICLE {$i}. SECTION", 'body' => "Body of page {$i}", 'author' => 2];
}
$pt = HallLibrary::pageTexts(json_encode($twelve));
assert(count($pt) === HallLibrary::PAGES);
assert($pt[3] === ['title' => 'ARTICLE 4. SECTION', 'body' => 'Body of page 4']);
assert(HallLibrary::pageTexts('not-json') === []);
assert(HallLibrary::pageTexts([['title' => 'Only Heading']]) === [['title' => 'Only Heading', 'body' => '']]);

// #1422: card($r, $names, $withText) includes pageTexts iff $withText === true.
$row = [
    'book_key' => '0000000000000042',
    'title' => 'Constitution of the Greater Groddle Historical Society',
    'authors' => '2',
    'page_count' => 10,
    'pages' => json_encode($twelve),
    'poster_id' => 2,
    'shelved_at' => '2026-12-16 12:00:00',
    'cover' => 'navy',
    'bay' => 1,
];
$names = [2 => 'Mabbie Grendel'];
$cardPlain = HallLibrary::card($row, $names, false);
assert(!array_key_exists('pageTexts', $cardPlain));
assert($cardPlain['title'] === 'Constitution of the Greater Groddle Historical Society');
assert($cardPlain['blurb'] === 'Body of page 1');

$cardCatalog = HallLibrary::card($row, $names, true);
assert(array_key_exists('pageTexts', $cardCatalog));
assert(count($cardCatalog['pageTexts']) === HallLibrary::PAGES);
assert($cardCatalog['pageTexts'][3]['title'] === 'ARTICLE 4. SECTION');
echo "OK";
`;
    const out = execFileSync(PHP, ['-d', 'zend.assertions=1', '-d', 'assert.exception=1'], { input: script, encoding: 'utf8' });
    assert.equal(out.trim(), 'OK');
  });
});
