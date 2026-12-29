/**
 * A Group Hall's Library (lane library408, idea I408, Austin 2026-12-10/11; ours, inventions hall-library):
 * an upgrade project any built hall can start at any level, a reading room HALLLIB_<job> with three named
 * bays of sixty Books, and a Library Annex on the hall street in place of the Bookcase.
 *
 * - js/group-hall-upgrades.js HALL_LIBRARY: the project, offered on every built hall's street, beside the
 *   hall's levels (side), started by the founder or an officer as every hall upgrade.
 * - js/group-hall-library.js: the room, its bays and shelves, the Annex and its build stage.
 * - features/hall-library-feature.js: the Annex (or the stage) on the hall street, the room, shelving into
 *   a bay, naming bays (officers only), against a made-up site.
 * - The site (groddle-afternoon-site src/HallLibrary.php) on a throwaway database
 *   (tests/fixtures/hall-library/library.php): the Bookcase's Books carried into the first bay, a bay's
 *   capacity, bays 2 and 3 only once the Library is built, bay names from the administrator and officers.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/hall-library.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR, HAS_SERVER, serverPath } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import { HALL_LIBRARY, HALL_UPGRADES, hallLevel, hallLibraryBuilt, hallUpgradeId, hallUpgradeJobs, hallUpgradeOf } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { OPEN_HALL_STREETS, hallUnlisted, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { mergeHalls } from '../public/js/street-jobs-mp.js?v=0ca1646d';
import { jobStatus, normalizeStreetJobState } from '../public/js/street-jobs.js?v=a45bfb57';
import { projectTable } from '../tools/build-realtime-projects.mjs';
import { joinableStreet } from '../public/js/shared-street.js?v=db8ffbbe';
import { HALL_BOOK_PLACES, libraryRows } from '../public/js/group-hall-books.js?v=20e78a9e';
import { bindBook } from '../public/js/books.js?v=149b8268';
import { addItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=7a614886';
import {
  LIBRARY_ANNEX,
  LIBRARY_BAY_CAPACITY,
  LIBRARY_BAYS,
  LIBRARY_CAPACITY,
  LIBRARY_EXIT,
  LIBRARY_ROOM,
  LIBRARY_STARTER,
  LIBRARY_TEXT,
  SHELF_BOOK,
  bookBay,
  bookcaseStands,
  cleanBayName,
  libraryAnnexFor,
  libraryBays,
  libraryClearOfDoor,
  libraryFrontSpot,
  libraryJob,
  libraryRoomDecor,
  libraryShelfSpots,
  librarySkyAt,
  libraryTsid,
  mayNameBays,
} from '../public/js/group-hall-library.js?v=9a37bedf';
import { LIBRARY_FURNITURE_CLASSES, LIBRARY_KIT, hallFurnitureItem } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { listTextures, setHomeTexture } from '../public/js/home-decor.js?v=b423f842';
import { hallPieceUrl, hallSwatchUrl, isHallPiece } from '../public/js/group-hall-style.js?v=d0fdbcb9';
import { demoAccount, giveBook, hallBooksFeature, packBooks } from '../public/js/features/hall-books-feature.js?v=92b413bc';
import { hallLibraryFeature as L } from '../public/js/features/hall-library-feature.js?v=d79c4469';
import { groupHallSocialFeature as S } from '../public/js/features/group-hall-social-feature.js?v=db3bab1d';

setHallFeatures(true);
// The drawing code makes its textures through the page's Pixi (js/textures.js).
globalThis.PIXI = fakePixi;
const pub = (rel) => join(GAME_DIR, 'public', rel);
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// —— The site (src/HallLibrary.php) on a throwaway database ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const t = readFileSync(cfg, 'utf8');
  const def = (k) => t.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const siteText = HAS_SITE && existsSync(join(SITE_DIR, 'src/HallLibrary.php')) ? readFileSync(join(SITE_DIR, 'src/HallLibrary.php'), 'utf8') : '';
const skipDb = (!HAS_SITE && 'no site repo')
  || (!siteText.includes('nameBayRoute') && 'the site has no Library bays (set GRODDLE_SITE_DIR to the library408 site)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site keeps the Library\'s bays (HallLibrary.php, a throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-library/library.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('the Bookcase\'s Books from before the Library are its first bay: nothing moved, nothing lost', () => {
    const c = r.carried.body;
    assert.equal(r.carried.status, 200);
    assert.deepEqual(c.books.map((b) => b.bay), [1, 1]);
    assert.deepEqual(c.bays, [{ bay: 1, name: '', count: 2 }, { bay: 2, name: '', count: 0 }, { bay: 3, name: '', count: 0 }]);
    assert.equal(c.capacity, 60);
    assert.equal(c.officer, false, 'Di is a member');
  });

  it('a bay holds sixty: the Bookcase says it is full; a named bay says which', () => {
    assert.deepEqual([r.bookcaseFull.status, r.bookcaseFull.body.why, r.bookcaseFull.body.text], [409, 'full', 'The bookcase is full. Take a book out first.']);
    assert.deepEqual([r.bay1Full.status, r.bay1Full.body.text], [409, 'That bay is full. Shelve it in another bay, or take a book out first.']);
    assert.deepEqual([r.bay2Full.status, r.bay2Full.body.why], [409, 'full']);
    assert.equal(r.bay9.status, 400);
  });

  it('bays 2 and 3 take Books only once the realtime server says the Library is built', () => {
    assert.deepEqual([r.bay2Offline.status, r.bay2Offline.body.why], [503, 'offline'], 'no answer: never past the Bookcase');
    assert.deepEqual([r.bay2NoLibrary.status, r.bay2NoLibrary.body.why, r.bay2NoLibrary.body.text], [409, 'library', 'This hall has no Library yet, so its books go in the Bookcase.']);
    assert.ok(r.bay2NoLibrary.asked.some((o) => /[?&]call=hall_upgrades\b/.test(o.url) && o.body.job === '692'));
    assert.deepEqual([r.bay2.status, r.bay2.body.book.bay], [200, 2]);
    assert.deepEqual([r.bay3.status, r.bay3.body.book.bay], [200, 3]);
    // Everyone in the Library and on the hall street is told (hall_note kind library).
    assert.ok(r.bay3.asked.some((o) => /[?&]call=hall_note\b/.test(o.url) && o.body.kind === 'library' && o.body.job === '692'), JSON.stringify(r.bay3.asked));
  });

  it('during an Open House visitors can browse the Library & read shelved books (read-only), and are blocked again when closed', () => {
    const books = r.catalogMember.body.books;
    assert.equal(r.catalogMember.status, 200);
    assert.equal(r.catalogMember.body.member, true);
    assert.equal(books.length, 121);
    for (const b of books) assert.deepEqual(b.pageTexts.map((p) => Object.keys(p).sort()), [['body', 'title']], 'a page\'s title and words, nothing else');
    assert.equal(r.full.body.books.some((b) => 'pageTexts' in b), false, 'only when the catalog asks');
    // Visitor during Open House: read-only catalog + reading works, log stays hidden, mutations stay 403.
    assert.equal(r.catalogCy.status, 200);
    assert.equal(r.catalogCy.body.member, false);
    assert.equal(r.catalogCy.body.officer, false);
    assert.deepEqual(r.catalogCy.body.log, []);
    assert.equal(r.catalogCy.body.books.length, 121);
    assert.equal(r.readCy.status, 200);
    assert.equal(r.readCy.body.title, 'Old aaa 1');
    for (const k of ['shelveCyOpen', 'takeCyOpen', 'nameCyOpen']) assert.deepEqual([r[k].status, r[k].code], [403, 'groddle_hall_not_member'], k);
    // Once Open House closes, visitors and ex-members are blocked again.
    for (const k of ['catalogCyClosed', 'readCyClosed', 'catalogLeft']) assert.deepEqual([r[k].status, r[k].code, r[k].body], [403, 'groddle_hall_not_member', undefined], k);
  });

  it('a Book taken out goes back into the bay it is shelved in', () => {
    assert.equal(r.takenWas, 'taken');
    assert.deepEqual([r.backTo3.status, r.backTo3.body.book.bay, r.backTo3.body.book.title], [200, 3, 'Old aaa 0']);
    const bays = Object.fromEntries(r.full.body.bays.map((b) => [b.bay, b.count]));
    assert.deepEqual(bays, { 1: 59, 2: 60, 3: 2 });
    assert.equal(r.full.body.books.length, 121, 'every Book of every bay is listed');
  });

  it('the administrator and officers name the bays; a member or an outsider cannot; filtered and short', () => {
    assert.equal(r.nameOfficer.status, 200);
    assert.equal(r.nameOfficer.body.bays[0].name, 'Natural History of Grodd', 'one short line (24)');
    assert.equal(r.nameAdmin.status, 200);
    assert.equal(r.nameAdmin.body.bays[1].name, '#!@$ <b>Poems</b>', 'word-filtered');
    assert.deepEqual([r.nameMember.status, r.nameMember.message], [403, 'Only the group\'s administrator and officers can name the bays.']);
    assert.equal(r.nameOutsider.status, 403);
    assert.equal(r.nameBad.status, 400);
    assert.deepEqual(r.named.body.bays.map((b) => b.name), ['Natural History of Grodd', '#!@$ <b>Poems</b>', ''], 'bay 3 named, then cleared');
    assert.equal(r.namedCy.status, 403);
  });

  it('the charter lists the Library among the hall\'s upgrades', () => {
    assert.deepEqual(r.charterLibrary.body.upgrades.map((u) => u.id), ['garden', 'library']);
    assert.equal(r.charterLibrary.body.upgrades[1].label, 'Library');
  });

  it('its tables are declared under the site\'s own names', () => {
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.ok(manifest.tables.groddle_hall_bays.includes('PRIMARY KEY  (group_id,job_id,bay)'));
    assert.ok(manifest.tables.groddle_hall_books.includes('bay tinyint(3) unsigned NOT NULL DEFAULT 1'), 'additive: every Book shelved before is the first bay\'s');
  });
});

// —— The game ——

describe('the project: a Library any built hall can start, beside its levels (js/group-hall-upgrades.js)', () => {
  it('offered on every hall street from the start (no upgrade before it), one phase, a side project', () => {
    const jobs = hallUpgradeJobs();
    for (const job of OPEN_HALL_STREETS) {
      const row = jobs[hallUpgradeId(job, 'library')];
      assert.ok(row, job);
      assert.deepEqual([row.kind, row.side, row.after, row.hall, row.upgrade, row.street], ['hallup', true, '', job, 'library', HALL_STREET_JOBS[job].tsid]);
      assert.deepEqual(row.phases.map((p) => p.classTsid), [HALL_LIBRARY.classTsid]);
      assert.equal(hallUpgradeOf(hallUpgradeId(job, 'library')).upgrade.key, 'library');
    }
    const catalog = JSON.parse(readFileSync(pub('assets/content/street-jobs.json'), 'utf8'));
    mergeHalls(catalog);
    const state = normalizeStreetJobState({ initialized: true });
    assert.equal(jobStatus(state, catalog, 'hall692-library', Date.now(), { sharedWorld: true }).status, 'open', 'at level 0');
    assert.equal(jobStatus(state, catalog, 'hall692-mining', Date.now(), { sharedWorld: true }).status, 'built', 'the levels keep their order');
  });

  it('built, it is the Library: the hall\'s level is the levels\' alone', () => {
    const done = new Set(['hall692-library']);
    assert.equal(hallLibraryBuilt('692', (id) => done.has(id)), true);
    assert.equal(hallLevel('692', (id) => done.has(id)), 0);
    done.add('hall692-garden');
    assert.equal(hallLevel('692', (id) => done.has(id)), 1);
    assert.equal(HALL_UPGRADES.some((u) => u.key === 'library'), false);
  });

  it('the realtime server\'s table carries it as a side project of the halls\' divisor', () => {
    const t = projectTable();
    const row = t.jobs['hall692-library'];
    assert.deepEqual([row.kind, row.side, row.options], ['hallup', true, ['library']]);
    assert.equal(row.divisor, t.jobs['hall692-garden'].divisor);
    if (HAS_SERVER) {
      const go = readFileSync(serverPath('group_hall_library.go'), 'utf8');
      assert.match(go, /hallLibPrefix\s+=\s+"HALLLIB_"/);
    }
  });
});

describe('the reading room (js/group-hall-library.js)', () => {
  it('is HALLLIB_<job>, a street a join may name, kept out of the encyclopedia', () => {
    for (const job of OPEN_HALL_STREETS) {
      assert.equal(libraryJob(libraryTsid(job)), job);
      assert.equal(joinableStreet(libraryTsid(job), { streetExists: () => false }), true);
      assert.equal(hallUnlisted(libraryTsid(job)), true);
    }
    assert.equal(libraryJob('HALLLIB_699'), '');
    assert.equal(libraryJob('HALLCLUB_692'), '');
  });

  it('three bays of sixty: 180 Books; each bay\'s sixty stand on its five boards, inside its sides, under the board above', () => {
    assert.deepEqual([LIBRARY_BAYS, LIBRARY_BAY_CAPACITY, LIBRARY_CAPACITY], [3, 60, 180]);
    for (const B of LIBRARY_ROOM.bays) {
      const spots = libraryShelfSpots(B.bay, 999);
      assert.equal(spots.length, 60, 'never more than a bay holds');
      const keys = new Set(spots.map((s) => `${s.x},${s.y}`));
      assert.equal(keys.size, 60, 'no two in one place');
      for (const s of spots) {
        const row = B.rows.find((r) => r.y === s.y);
        assert.ok(row, 'on a board');
        const half = (SHELF_BOOK.w * s.scale) / 2;
        assert.ok(s.x - half >= row.l && s.x + half <= row.r, `inside the bay: ${s.x}`);
        assert.ok(SHELF_BOOK.body * s.scale <= row.clear, 'under the board above');
      }
      assert.deepEqual(libraryShelfSpots(B.bay, 3).map((s) => s.y), [537, 537, 537], 'the sill first');
    }
    assert.deepEqual(libraryShelfSpots(4, 5), []);
  });

  it('the Bookcase\'s Books are the first bay\'s: a Book with no bay is in bay 1', () => {
    const rows = libraryRows({ books: [{ key: '0000000000000001', title: 'Old' }, { key: '0000000000000002', title: 'New', bay: 3 }, { key: '0000000000000003', title: 'Odd', bay: 9 }] });
    assert.deepEqual(rows.books.map((b) => b.bay), [1, 3, 1]);
    assert.deepEqual([bookBay({}), bookBay({ bay: 2 }), bookBay({ bay: 0 })], [1, 2, 1]);
    const bays = libraryBays({ books: rows.books, bays: [{ bay: 2, name: 'Poetry', count: 7 }] });
    assert.deepEqual(bays.map((b) => [b.bay, b.label, b.count]), [[1, 'Bay 1', 2], [2, 'Poetry', 7], [3, 'Bay 3', 1]]);
  });

  it('its two windows show the sky at Ur\'s hour: day by day, stars at night (#1150)', () => {
    const noon = librarySkyAt(12);
    const night = librarySkyAt(23);
    assert.equal(noon.day, true);
    assert.equal(noon.stars, 0);
    assert.equal(night.day, false);
    assert.ok(night.stars > 0.5, `stars ${night.stars}`);
    assert.notEqual(night.stops[0], noon.stops[0]);
    assert.equal(LIBRARY_ROOM.windows.length, 2);
  });

  it('bay names: one short line; only the administrator and officers name them', () => {
    assert.equal(cleanBayName('  Poetry\n<b>and</b>   Verse of every kind at all '), 'Poetry <b>and</b> Verse');
    assert.equal(cleanBayName('x'.repeat(40)).length, 24);
    assert.equal(mayNameBays({ officer: true }), true);
    assert.equal(mayNameBays({ officer: false }), false);
  });

  it('the Annex replaces the Bookcase once built: the build stage while the project runs, the Bookcase in front', () => {
    assert.equal(libraryAnnexFor('692', null), null);
    assert.equal(libraryAnnexFor('692', 'build'), LIBRARY_ANNEX.stage);
    assert.equal(libraryAnnexFor('692', 'built'), LIBRARY_ANNEX.meadow, 'Archimedes Acres is a Meadow hall');
    assert.equal(libraryAnnexFor('694', 'built'), LIBRARY_ANNEX.forest);
    assert.deepEqual([bookcaseStands(null), bookcaseStands('build'), bookcaseStands('built')], [true, true, false]);
    for (const a of Object.values(LIBRARY_ANNEX)) {
      assert.ok(existsSync(pub(a.url)), a.url);
      // Art job 31 (2026-12-13): redrawn at the hall buildings' angle, the receding side wall widens them from about 386.
      assert.ok(a.w >= 419 && a.w <= 431 && a.h === 340, 'fit by height to about 421-429 x 340');
    }
    assert.deepEqual(libraryFrontSpot({ x: 1000, y: 500 }, LIBRARY_ANNEX.forest), { x: 911, y: 500 }, 'out in front of its door (left of middle: the side wall takes the right)');
  });

  it('its look: its own walls and ceiling, its floor the homes\' swatches too; its pieces cut at 2x', () => {
    const walls = listTextures('wall', { place: 'library' }).map((t) => t.key);
    const floors = listTextures('floor', { place: 'library' }).map((t) => t.key);
    assert.deepEqual(walls, ['library_room']);
    assert.ok(floors[0] === 'library_room_floor' && floors.length > 5);
    const room = libraryRoomDecor(null);
    assert.equal(setHomeTexture(room, 'wall', 'creamy_stripes').ok, false, 'its walls are its bookcases');
    assert.equal(setHomeTexture(room, 'floor', floors[3]).ok, true);
    for (let k = 0; k < 10; k += 1) for (const kind of ['wall', 'floor', 'ceiling']) assert.ok(existsSync(pub(hallPieceUrl(`library_room_${kind}_${k}`))), `${kind} ${k}`);
    assert.equal(isHallPiece('library_room_wall_3'), true);
    assert.match(hallSwatchUrl('floor', 'library_room_floor'), /homes\/library\/library_room_floor_swatch@2x\.webp$/);
  });

  it('the site seeds the same kit for a Library nobody has decorated', { skip: !HAS_SITE && 'no site repo' }, () => {
    const src = readFileSync(join(SITE_DIR, 'src/HallSocial.php'), 'utf8');
    const kit = Object.fromEntries([...(src.match(/LIBRARY_KIT = \[([^\]]*)\]/)?.[1] || '').matchAll(/'(\w+)' => (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    assert.deepEqual(kit, { ...LIBRARY_KIT });
  });

  it('a new Library sets its six pieces out, none on its way out; they are the Library\'s, never traded', () => {
    assert.deepEqual(Object.keys(LIBRARY_KIT).sort(), [...LIBRARY_FURNITURE_CLASSES].sort());
    const room = libraryRoomDecor({ placed: [], storage: { ...LIBRARY_KIT }, fresh: true });
    assert.deepEqual(room.placed.map((p) => p.classTsid).sort(), LIBRARY_STARTER.map((r) => r.classTsid).sort());
    assert.deepEqual(room.storage, {});
    for (const c of LIBRARY_FURNITURE_CLASSES) assert.ok(hallFurnitureItem(c).tags.includes('no_trade'), c);
    const kept = libraryRoomDecor({ placed: [{ id: 1, classTsid: 'library_furniture_globe', x: LIBRARY_EXIT.x, y: 620 }], nextId: 2 });
    assert.ok(kept.placed[0].x > LIBRARY_EXIT.x + LIBRARY_EXIT.w / 2, 'stood beside the door');
    const d = { placed: [{ id: 1, classTsid: 'library_furniture_table', x: 900 }] };
    assert.equal(libraryClearOfDoor(d), 0);
  });
});

describe('the Library on the hall street and inside (features/hall-library-feature.js)', () => {
  const STREET = { tsid: 'GA51318ODPB2UF7', bounds: { l: -3000, t: -1000 } };
  let state = null;
  let acc = null;
  const targets = [];
  const data = {};
  const log = [];
  let engine;
  const fresh = (opts = {}) => {
    state = null;
    targets.length = 0;
    log.length = 0;
    acc = demoAccount({ groupName: 'Zebra Club', ...opts });
    const inv = {};
    const toolState = createToolConditionState();
    bindToolInventory(toolState, inv);
    engine = {
      mode: 'multiplayer',
      streetTsid: STREET.tsid,
      inv,
      toolState,
      platforms: [],
      PIXI: fakePixi,
      entityLayer: new Display(),
      data,
      setData: (k, v) => { data[k] = v; },
      toast: (t) => log.push(t),
      pushActivity: (t) => log.push(t),
      refreshPack() {},
      save() {},
      transientInstance: () => false,
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
      query(hook, ...args) {
        if (hook === 'groupHallLibrary') return state;
        if (hook === 'hallBooksAccount') return acc;
        if (hook === 'hallBookcaseHidden') return L.hallBookcaseHidden(args[0], engine);
        if (hook === 'groupHallOwner') return { owned: true, group: { id: 1, name: 'Zebra Club' } };
        if (hook === 'realtimeClient') return { me: { id: 1 }, state: 'online', on() {} };
        return null;
      },
    };
    L._reset();
    hallBooksFeature._reset();
    hallBooksFeature._setAccount(acc);
  };

  it('not started: the Bookcase alone; started: the build stage behind it; built: the Annex in its place, its door the way in', async () => {
    fresh();
    hallBooksFeature.onStreetEnter(STREET, engine);
    L.onStreetEnter(STREET, engine);
    assert.equal(data.hallLibrary, 'street:692:none');
    assert.equal(targets.filter((t) => t.classId === 'hall_bookcase').length, 1);
    state = 'build';
    L.onTick(16, 5000, engine);
    hallBooksFeature.onTick(16, 5000, engine);
    assert.equal(data.hallLibrary, 'street:692:stage');
    const stage = engine.entityLayer.children.find((c) => c.label === 'hall-library-stage');
    assert.ok(stage, 'the stage stands');
    assert.equal(stage.x, HALL_BOOK_PLACES[692].bookcase.x + 3000, 'on the Bookcase\'s footprint');
    assert.equal(data.hallBookcase, 'shown', 'the Bookcase still in front of it, still in use');
    assert.ok(engine.entityLayer.children.find((c) => c.label === 'hall-bookcase').zIndex > stage.zIndex);
    assert.equal(targets.some((t) => t.classId === 'hall_library_annex_door'), false);
    state = 'built';
    L.onTick(16, 10000, engine);
    hallBooksFeature.onTick(16, 10000, engine);
    assert.equal(data.hallLibrary, 'street:692:annex');
    assert.ok(engine.entityLayer.children.find((c) => c.label === 'hall-library-annex'));
    assert.equal(engine.entityLayer.children.some((c) => c.label === 'hall-library-stage'), false);
    assert.equal(data.hallBookcase, 'annex', 'the Bookcase put away');
    assert.equal(targets.filter((t) => t.classId === 'hall_bookcase').length, 0);
    const door = targets.find((t) => t.classId === 'hall_library_annex_door');
    assert.ok(door);
    assert.deepEqual(L.verbsFor(door).map((v) => v.id), ['hall_library_enter']);
    // Its door asks the hall's room feature to take you in (members only, the Library built).
    let asked = null;
    const q = engine.query;
    engine.query = (hook, ...args) => (hook === 'hallLibraryEnter' ? (asked = args[0]) : q(hook, ...args));
    L.runVerb(door, 'hall_library_enter', engine);
    assert.equal(asked, '692');
    engine.query = q;
  });

  it('the way in: refused before the Library is built, and to anyone not a member; inside it is HALLLIB_<job>, and a reload starts at the lot', async () => {
    fresh();
    const savedFetch = globalThis.fetch;
    const savedDoc = globalThis.document;
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', querySelectorAll: () => [], createElement: () => ({ style: {} }), head: { append() {} }, body: { append() {} } };
    let answer = { group: { id: 1, name: 'Zebra Club' }, job: '692', member: false, library: null };
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => answer });
    try {
      const eng = { ...engine, mode: 'multiplayer', streetTsid: STREET.tsid, playSound() {}, query: (hook, ...args) => (hook === 'groupHallLibrary' ? state : hook === 'myGroupList' ? [{ id: 1, name: 'Zebra Club', role: 'member', hall: { job: '692' } }] : engine.query(hook, ...args)) };
      S.hallLibraryEnter('692', eng);
      await wait(10);
      assert.ok(log.includes(LIBRARY_TEXT.notBuilt), log.join(' | '));
      state = 'built';
      S.hallLibraryEnter('692', eng);
      await wait(20);
      assert.ok(log.includes(LIBRARY_TEXT.members('Zebra Club')), log.join(' | '));
      eng.streetTsid = libraryTsid('692');
      assert.equal(S.realtimeStreet(eng), 'HALLLIB_692');
      assert.deepEqual(S.reloadLocation({ tsid: 'HALLLIB_692' }), { tsid: HALL_STREET_JOBS[692].lot, x: HALL_STREET_JOBS[692].lotOut.x, y: HALL_STREET_JOBS[692].lotOut.y });
    } finally {
      globalThis.fetch = savedFetch;
      if (savedDoc === undefined) delete globalThis.document;
      else globalThis.document = savedDoc;
    }
  });

  const room = () => {
    const house = new Display();
    house.addChild(new Display(), new Display());
    const background = new Display();
    background.addChild(house);
    L.hallLibraryShown({ job: '692', group: 1, name: 'Zebra Club', groundY: 620, width: 1500, background }, engine);
    return house;
  };
  const book = (title) => bindBook([{ title, body: 'Words.', lastEditor: 'player', lastEdited: 1700000000 }], title).book;

  it('inside: each bay\'s Books on its own shelves, the windows\' sky under the wall, a bay opens to read, take out and shelve', async () => {
    fresh({ library: true });
    acc._fill(1, 58);
    acc._fill(2, 5);
    engine.streetTsid = libraryTsid('692');
    const house = room();
    await wait(10);
    assert.equal(house.children[0].label, 'hall-library-sky', 'the sky behind the wall');
    assert.equal(data.hallLibraryBays, '60;5;0', 'the Bookcase\'s two and 58 more in bay 1');
    const shelf = (n) => engine.entityLayer.children.find((c) => c.label === `hall-library-bay-${n}-books`);
    assert.deepEqual([1, 2, 3].map((n) => shelf(n).children.length), [60, 5, 0]);
    const bays = targets.filter((t) => t.classId === 'hall_library_bay');
    assert.deepEqual(bays.map((t) => [t.state.bay, t.subtitle]), [[1, '60 of 60 books'], [2, '5 of 60 books'], [3, '0 of 60 books']]);
    assert.deepEqual(L.verbsFor(bays[1]).map((v) => v.id), ['hall_library_browse']);
    // Shelving into a bay: the third bay takes it; a full bay says so; the pack's Book goes only once shelved.
    giveBook(engine, book('Poems'));
    giveBook(engine, book('Maps'));
    await L._api(engine).shelve(3, 0);
    assert.equal(data.hallLibraryBays, '60;5;1');
    assert.equal(packBooks(engine).length, 1);
    await L._api(engine).shelve(1, 0);
    assert.match(data.hallLibraryLast, /^bay:1:60/);
    assert.equal(data.hallLibraryBays, '60;5;1', 'a full bay takes no more');
    assert.equal(packBooks(engine).length, 1, 'and the Book stays in the pack');
  });

  it('before the Library is built, only the first bay (the Bookcase) takes Books', async () => {
    fresh({ library: false });
    giveBook(engine, book('Early'));
    room();
    await wait(10);
    await L._api(engine).shelve(2, 0);
    assert.equal(packBooks(engine).length, 1);
    assert.equal(data.hallLibraryBays, '2;0;0');
  });

  it('bay names: an officer names a bay (on its plinth, on its target); a member cannot', async () => {
    fresh({ library: true, officer: false });
    room();
    await wait(10);
    await L._api(engine).nameBay(2, 'Poetry');
    assert.equal(data.hallLibraryLast, 'named:refused:2');
    assert.equal(L._state().room.bays[1].label, 'Bay 2');
    fresh({ library: true, officer: true });
    const house = room();
    await wait(10);
    await L._api(engine).nameBay(2, '  Poetry  ');
    assert.equal(data.hallLibraryLast, 'named:2:Poetry');
    assert.equal(L._state().room.bays[1].label, 'Poetry');
    // #1597: painted on the back wall (the room's backdrop), not in the entity layer over the avatars.
    assert.equal(house.children.find((c) => c.label === 'hall-library-bay-2-name').text, 'Poetry');
    assert.equal(engine.entityLayer.children.find((c) => c.label === 'hall-library-bay-2-name'), undefined);
    assert.equal(targets.find((t) => t.state?.bay === 2).label, 'Poetry');
  });
});
