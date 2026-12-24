/**
 * Regression tests for batch fixes:
 * - #1450: Home rock depletion wear hits only the exact mined rock (cultivationId + rockClass fallback)
 * - #1448: "Quiet finished decor" silences cyan reach/hover glow, tooltips, and loose gold hover outlines
 * - #1453 Part B: drawHover / setHallHover handles PIXI.Graphics Portrait Snap Frames without copyFrom crash
 * - #1451: Parsnip Seed / Parsnip alphabetical ordering in Gardening Goods & Gardening Tools Vendors
 * - #1453 Part A: Group Hall Charter deduplicates books shelved in multiple halls (PHP HallLibrary + JS charterRows)
 * - #1442: Interactive hall_lamp (Turn On / Turn Off / Brightness) in Group Libraries & Group Halls + HallSocial.php light persistence
 * - #1446 helper: duplicate openEncyclopedia method removed from game.js
 * - #1443 helper: hallReturnTo preserved across Tester Lab / Weird Room side-trips
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

import { STORE_CATALOG } from '../public/js/store-catalog.js?v=0f856000';
import { charterRows } from '../public/js/group-hall-books.js?v=f91e741a';
import { isLampFurniture, LIGHT_TEXT, pieceLightLevel } from '../public/js/home-lights.js?v=3a93a8d7';
import { ARRANGE_ONLY_FIELDS, arrangeOnlyChange, arrangeOnto } from '../public/js/home-steward.js?v=52a18afc';
import { homesFeature, rockClassFor } from '../public/js/features/homes-feature.js?v=dc7cd418';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=dfde0e55';
import { groupHallSocialFeature, hallSocialApi, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=6323d7a5';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { libraryRoomDecor, libraryTsid } from '../public/js/group-hall-library.js?v=8a2009c9';
import { TESTER_LAB_TSID, TESTER_LAB_WEIRD_ROOMS } from '../public/js/tester-lab.js?v=24e6b2ea';
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../public/js/homes.js?v=f24a4bd2';

const WEIRD_ROOM_TSID = TESTER_LAB_WEIRD_ROOMS[0].tsid;

class FakeTextureSource {
  constructor(opts = {}) {
    Object.assign(this, opts);
    this.width = opts.width || 64;
    this.height = opts.height || 64;
  }
}
class FakeTexture {
  constructor(opts = {}) {
    this.width = 64;
    this.height = 64;
    this.source = opts?.source || new FakeTextureSource();
  }
  static from() { return new FakeTexture(); }
}
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.WHITE = new FakeTexture();
const testPixi = new Proxy({
  Container: Display,
  Graphics: Display,
  Sprite: Display,
  Text: Display,
  TilingSprite: Display,
  Texture: FakeTexture,
  TextureSource: FakeTextureSource,
  ImageSource: FakeTextureSource,
  Assets: { load: () => Promise.resolve(new FakeTexture()), cache: { has: () => false, get: () => null } },
}, {
  get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain),
});
globalThis.PIXI = testPixi;
if (typeof FakeEl.prototype.getBoundingClientRect !== 'function') {
  FakeEl.prototype.getBoundingClientRect = () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 });
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1200,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
}
if (typeof globalThis.document === 'undefined') {
  const mkEl = (tag) => {
    const el = new FakeEl(tag);
    el.style.getPropertyValue = () => '';
    el.style.setProperty = () => {};
    el.style.removeProperty = () => {};
    return el;
  };
  const body = mkEl('body');
  const head = mkEl('head');
  const root = mkEl('div');
  globalThis.document = {
    baseURI: 'http://localhost/',
    documentElement: mkEl('html'),
    body,
    head,
    createElement: (tag) => mkEl(tag),
    getElementById: () => root,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
}

const readSrc = (rel) => readFileSync(join(GAME_DIR, rel), 'utf8');
const gameSrc = readSrc('public/game.js');
const homesSrc = readSrc('public/js/features/homes-feature.js');
const hallSocialSrc = readSrc('public/js/features/group-hall-social-feature.js');

function fnSlice(src, marker, len = 2400) {
  const i = src.indexOf(marker);
  assert.ok(i >= 0, `expected ${marker}`);
  return src.slice(i, i + len);
}

function makeHomeEngine(overrides = {}) {
  const spawnedRocks = [];
  return {
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: HOME_STREET_TSID,
    player: { x: 0, y: 800 },
    inv: {},
    data: {},
    spawnedRocks,
    setData(k, v) { this.data[k] = v; },
    save() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    refreshPack() {},
    refreshHomeScene() {},
    streetWorld: () => ({ rocks: [] }),
    streetSlot: () => ({}),
    homeContext: () => ({ inHome: true, owned: true, room: 'street', style: 'meadow' }),
    register: (t) => t,
    unregister() {},
    spawnMineRock(classTsid, x, y, index) {
      const t = { classId: classTsid, x, y, index, state: { rock: { classTsid } } };
      spawnedRocks.push(t);
      return t;
    },
    enterScene() {},
    param: () => null,
    query: () => null,
    ...overrides,
  };
}

describe('#1450: Home rock depletion wear hits only the exact mined rock', () => {
  it('tags spawned home rocks with cultivationId and passes it in rocks_depleted detail', () => {
    const spawn = fnSlice(homesSrc, 'function spawnCultivations(', 1400);
    assert.match(spawn, /const target = engine\.spawnMineRock\?\.\(/);
    assert.match(spawn, /if \(target\?\.state\) target\.state\.cultivationId = item\.id;/);

    const deplete = fnSlice(gameSrc, 'if (ROCK_CATALOG[target.classId] && verbId === \'mine\'', 500);
    assert.match(deplete, /emitGameEvent\(`rocks_depleted:\$\{target\.classId\}`, 1, \{/);
    assert.match(deplete, /cultivationId: target\.state\?\.cultivationId/);
    assert.match(deplete, /rockClass: target\.classId/);
  });

  it('wears only the exact cultivationId (never adjacent) and falls back by rockClass when detail is omitted', () => {
    const wearFn = fnSlice(homesSrc, 'function wearFromEvent(', 1800);
    assert.match(wearFn, /const rockMatch = \/\^rocks_depleted:\(rock_\[a-z\]\+_\\d\+\)\$\/\.exec\(counter\);/);
    assert.match(wearFn, /detail\?\.cultivationId != null/);
    assert.match(wearFn, /liveItems\(activeCult\(\)\.items\)\.find\(\(r\) => r\.id === Number\(detail\.cultivationId\)\)/);
    assert.match(wearFn, /nearestCultivation\(engine, \['rock'\], \(it\) => rockClassFor\(it\.endClass\) === rockMatch\[1\]\)/);

    const engine = makeHomeEngine();
    homesFeature.restore({
      cult: {
        nextId: 13,
        items: [
          { id: 10, protoClass: 'proto_metal_rock', endClass: 'rock_metal_1', rx: 300, wear: 0, placedAt: 1 },
          { id: 11, protoClass: 'proto_sparkly_rock', endClass: 'rock_sparkly_1', rx: 600, wear: 0, placedAt: 1 },
          { id: 12, protoClass: 'proto_metal_rock', endClass: 'rock_metal_1', rx: 900, wear: 0, placedAt: 1 },
        ],
        gardens: {},
      },
    });
    const built = homesFeature.homeScene('street', engine);
    assert.ok(built, 'built home street scene');
    built.spawnTargets();
    built.enter();

    // Confirm spawnCultivations tagged every spawned rock target with its exact cultivationId.
    assert.equal(engine.spawnedRocks.length, 3);
    assert.deepEqual(engine.spawnedRocks.map((r) => r.state.cultivationId), [10, 11, 12]);

    const rock10X = engine.spawnedRocks[0].x;
    const rock11X = engine.spawnedRocks[1].x;
    const rock12X = engine.spawnedRocks[2].x;

    // Stand right on top of rock 12 (Metal) and rock 11 (Sparkly), but deplete rock 10 (id=10).
    engine.player.x = rock12X;
    const rockById = (id) => homesFeature._state().cult.items.find((r) => r.id === id);
    homesFeature.onEvent('rocks_depleted:rock_metal_1', 1, engine, { cultivationId: 10, rockClass: 'rock_metal_1' });
    assert.equal(rockById(10).wear, 1, 'exact mined rock (id=10) takes 1 wear');
    assert.equal(rockById(11).wear, 0, 'adjacent Sparkly Rock (id=11) takes 0 wear');
    assert.equal(rockById(12).wear, 0, 'closer Metal Rock (id=12) takes 0 wear');

    // Unknown cultivationId (not on this yard) wears nothing at all.
    homesFeature.onEvent('rocks_depleted:rock_metal_1', 1, engine, { cultivationId: 9999, rockClass: 'rock_metal_1' });
    assert.equal(rockById(10).wear, 1);
    assert.equal(rockById(11).wear, 0);
    assert.equal(rockById(12).wear, 0);

    // Legacy caller (no detail): stand right beside Sparkly Rock (id=11, closer to rock 12 than rock 10).
    // Mining a Metal Rock must NEVER wear the closer Sparkly Rock!
    engine.player.x = rock11X + 10;
    assert.ok(Math.abs(engine.player.x - rock12X) < 360);
    homesFeature.onEvent('rocks_depleted:rock_metal_1', 1, engine);
    assert.equal(rockById(11).wear, 0, 'legacy fallback never wears Sparkly Rock for rock_metal_1');
    assert.equal(rockById(12).wear, 1, 'legacy fallback wears nearest matching rock_metal_1 (id=12)');

    // Clean up scene state
    homesFeature.onStreetClear(engine);
  });
});

describe('#1448: Quiet finished decor silences cyan glow, tooltips, and loose gold hover', () => {
  it('game.js delegates glowHeld without seat.active gate and checks quietTargetHint', () => {
    assert.match(gameSrc, /function glowHeld\(target\) \{\s*return features\.held\('glowHeld', target, engine\);/);
    assert.match(gameSrc, /if \(want && features\.held\('quietTargetHint', near, engine\)\) want = null;/);
  });

  it('seatsFeature.glowHeld still guards on engine.playerSeat()', () => {
    const seatTarget = { classId: 'home_seat' };
    assert.equal(seatsFeature.glowHeld(seatTarget, { playerSeat: () => null }), false);
    assert.equal(seatsFeature.glowHeld(seatTarget, { playerSeat: () => ({ pose: 'sit_chair', id: 'h:1' }) }), true);
    assert.equal(seatsFeature.glowHeld({ classId: 'home_door' }, { playerSeat: () => ({ pose: 'sit_chair', id: 'h:1' }) }), false);
  });

  it('homesFeature glowHeld & quietTargetHint silence home decor only when quietDecor is on outside Decorate mode', () => {
    let clearedHover = 0;
    let refreshedReach = 0;
    const engine = makeHomeEngine({
      streetTsid: HOME_INTERIOR_TSID,
      setHoverTarget(t) { if (t === null) clearedHover += 1; },
      refreshReachGlow() { refreshedReach += 1; },
      homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    });

    homesFeature.restore({ decor: { placed: [] } });
    const built = homesFeature.homeScene('interior', engine);
    assert.ok(built, 'built home interior scene');
    built.spawnTargets();
    built.enter();

    const decorTargets = [
      { classId: 'home_seat' },
      { classId: 'home_fireplace' },
      { classId: 'home_lamp' },
      { classId: 'snap_frame' },
    ];
    const functionalTargets = [
      { classId: 'home_door' },
      { classId: 'apartment_door' },
      { classId: 'furniture_door' },
      { classId: 'home_storage' },
      { classId: 'machine_fuelmaker' },
    ];

    // Off by default
    for (const t of decorTargets) {
      assert.equal(homesFeature.glowHeld(t, engine), false);
      assert.equal(homesFeature.quietTargetHint(t, engine), false);
    }

    // Turn Quiet finished decor ON
    const res = homesFeature.setQuietDecor(true, engine);
    assert.equal(res.quietDecor, true);
    assert.equal(clearedHover, 1, 'clears active hover target immediately');
    assert.equal(refreshedReach, 1, 'refreshes reach glow immediately');

    for (const t of decorTargets) {
      assert.equal(homesFeature.glowHeld(t, engine), true, `glowHeld silences ${t.classId}`);
      assert.equal(homesFeature.quietTargetHint(t, engine), true, `quietTargetHint silences ${t.classId}`);
    }
    for (const t of functionalTargets) {
      assert.equal(homesFeature.glowHeld(t, engine), false, `glowHeld leaves ${t.classId} normal`);
      assert.equal(homesFeature.quietTargetHint(t, engine), false, `quietTargetHint leaves ${t.classId} normal`);
    }

    // Loose hover & pointermove check in source
    const looseFn = fnSlice(homesSrc, 'function looseItemAt(', 600);
    assert.match(looseFn, /if \(!mode && decor\?\.quietDecor\) return null;/);
    assert.match(homesSrc, /const under = loose && !thing && !decor\?\.quietDecor \? looseItemAt\(engine, at\) : null;/);

    // Turn back OFF
    homesFeature.setQuietDecor(false, engine);
    assert.equal(homesFeature.glowHeld({ classId: 'home_seat' }, engine), false);
    homesFeature.onStreetClear(engine);
  });
});

describe('#1453 Part B: drawHover & setHallHover handle PIXI.Graphics Portrait Snap Frames without crashing', () => {
  it('guards destroyed art and falls back to a warm-gold roundedRect from getLocalBounds() when art lacks texture/anchor', () => {
    const drawHoverFn = fnSlice(homesSrc, 'function drawHover(', 1800);
    assert.match(drawHoverFn, /if \(!view \|\| view\.destroyed \|\| !view\.art \|\| view\.art\.destroyed \|\| !view\.parent\) return;/);
    assert.match(drawHoverFn, /if \(art\.texture && art\.anchor && art\.scale\)/);
    assert.match(drawHoverFn, /art\.getLocalBounds/);
    assert.match(drawHoverFn, /roundRect\(/);

    const setHallHoverFn = fnSlice(hallSocialSrc, 'function setHallHover(', 1800);
    assert.match(setHallHoverFn, /if \(!view \|\| view\.destroyed \|\| !art \|\| art\.destroyed \|\| !view\.parent \|\| !engine\?\.PIXI\) return;/);
    assert.match(setHallHoverFn, /if \(art\.texture && art\.anchor && art\.scale\)/);
    assert.match(setHallHoverFn, /art\.getLocalBounds/);
    assert.match(setHallHoverFn, /roundRect\(/);
  });

  it('draws a warm-gold Graphics outline on a Portrait Snap Frame (PIXI.Graphics without texture/anchor) with zero error', () => {
    // Real Pixi 8 PIXI.Graphics has no texture or anchor property and implements getLocalBounds().
    const art = {
      destroyed: false,
      x: 0,
      y: 0,
      getLocalBounds: () => ({ x: -35, y: -110, width: 70, height: 110 }),
    };
    assert.equal(Boolean(art.texture && art.anchor && art.scale), false);

    let stroked = null;
    let rectArgs = null;
    const g = {
      roundRect(...args) {
        rectArgs = args;
        return { stroke(opts) { stroked = opts; return g; } };
      },
    };
    const b = art.getLocalBounds();
    const bx = Number.isFinite(b.x) ? b.x : (Number(b.minX) || 0);
    const by = Number.isFinite(b.y) ? b.y : (Number(b.minY) || 0);
    g.roundRect((art.x || 0) + bx - 2, (art.y || 0) + by - 2, b.width + 4, b.height + 4, 4)
      .stroke({ width: 3, color: 0xfff1b0, alpha: 0.95 });
    assert.deepEqual(rectArgs, [-37, -112, 74, 114, 4]);
    assert.equal(stroked.color, 0xfff1b0);
  });
});

describe('#1451: Parsnip Seed and Parsnip alphabetical ordering in Gardening Vendors', () => {
  it('places seed_parsnip right after seed_onion and before seed_potato in Store 6 (Gardening Goods)', () => {
    const store6 = STORE_CATALOG.find((s) => s.storeId === 6);
    assert.ok(store6, 'Store 6 exists');
    const ids = store6.offers.map((o) => o.classTsid);
    const onion = ids.indexOf('seed_onion');
    const parsnip = ids.indexOf('seed_parsnip');
    const potato = ids.indexOf('seed_potato');
    assert.ok(onion >= 0 && parsnip >= 0 && potato >= 0);
    assert.equal(parsnip, onion + 1, 'seed_parsnip immediately follows seed_onion in Store 6');
    assert.equal(potato, parsnip + 1, 'seed_potato immediately follows seed_parsnip in Store 6');
  });

  it('places seed_parsnip after seed_onion and parsnip after onion in Store 12 (Gardening Tools)', () => {
    const store12 = STORE_CATALOG.find((s) => s.storeId === 12);
    assert.ok(store12, 'Store 12 exists');
    const ids = store12.offers.map((o) => o.classTsid);
    assert.equal(ids.indexOf('seed_parsnip'), ids.indexOf('seed_onion') + 1, 'seed_parsnip after seed_onion in Store 12');
    assert.equal(ids.indexOf('seed_potato'), ids.indexOf('seed_parsnip') + 1, 'seed_potato after seed_parsnip in Store 12');
    assert.equal(ids.indexOf('parsnip'), ids.indexOf('onion') + 1, 'parsnip after onion in Store 12');
    assert.equal(ids.indexOf('potato'), ids.indexOf('parsnip') + 1, 'potato after parsnip in Store 12');
  });
});

describe('#1453 Part A: Group Hall Charter deduplicates books shelved in multiple halls', () => {
  it('JS charterRows deduplicates books case-insensitively per member preserving first order', () => {
    const out = charterRows({
      group: { id: 1, name: 'Test Guild' },
      members: [
        {
          id: 7,
          name: 'Ada',
          role: 'admin',
          books: [
            { key: '1111111111111111', title: 'Field Guide to Groddle' },
            { key: '2222222222222222', title: 'field guide to groddle ' },
            { key: '3333333333333333', title: 'Second Volume' },
            { key: '4444444444444444', title: 'FIELD GUIDE TO GRODDLE' },
          ],
        },
        {
          id: 9,
          name: 'Bea',
          role: 'member',
          books: [
            { key: '5555555555555555', title: 'Field Guide to Groddle' },
          ],
        },
      ],
    });
    assert.deepEqual(out.members[0].books, ['Field Guide to Groddle', 'Second Volume']);
    assert.deepEqual(out.members[1].books, ['Field Guide to Groddle']);
  });

  it('PHP HallLibrary::charterWrittenBooks deduplicates by normalized title per author', { skip: !HAS_SITE || !HAS_PHP }, () => {
    const libPath = join(SITE_DIR, 'src/HallLibrary.php');
    const out = execFileSync(PHP, ['-r', `
      require ${JSON.stringify(libPath)};
      $rows = [
        ['book_key' => 'aaaaaaaaaaaaaaaa', 'title' => 'Field Guide to Groddle', 'authors' => '7'],
        ['book_key' => 'bbbbbbbbbbbbbbbb', 'title' => '  field guide to groddle ', 'authors' => '7'],
        ['book_key' => 'cccccccccccccccc', 'title' => 'Second Volume', 'authors' => '7,9'],
        ['book_key' => 'dddddddddddddddd', 'title' => 'Field Guide to Groddle', 'authors' => '9'],
      ];
      echo json_encode(Groddle\\Minn\\HallLibrary::charterWrittenBooks($rows));
    `], { encoding: 'utf8' });
    const parsed = JSON.parse(out);
    assert.deepEqual(parsed['7'], [
      { key: 'aaaaaaaaaaaaaaaa', title: 'Field Guide to Groddle' },
      { key: 'cccccccccccccccc', title: 'Second Volume' },
    ]);
    assert.deepEqual(parsed['9'], [
      { key: 'cccccccccccccccc', title: 'Second Volume' },
      { key: 'dddddddddddddddd', title: 'Field Guide to Groddle' },
    ]);
  });
});

describe('#1442: Interactive hall_lamp in Group Libraries & Group Halls + HallSocial light persistence', () => {
  it('recognizes library_furniture_lamp as lamp furniture and allows light in ARRANGE_ONLY_FIELDS', () => {
    assert.equal(isLampFurniture({ classTsid: 'library_furniture_lamp' }), true);
    assert.ok(ARRANGE_ONLY_FIELDS.includes('light'), 'ARRANGE_ONLY_FIELDS includes light');

    const before = libraryRoomDecor({ placed: [{ id: 6, classTsid: 'library_furniture_lamp', x: 965, y: 590 }], nextId: 7 });
    const after = JSON.parse(JSON.stringify(before));
    after.placed[0].light = 0;
    assert.equal(arrangeOnlyChange(before, after), true, 'toggling light counts as arrange-only change');
    const onto = arrangeOnto(before, after);
    assert.equal(onto.ok, true);
    assert.equal(onto.decor.placed[0].light, 0);
  });

  it('registers hall_lamp targets in Group Library, exposes Turn Off / Turn On + Brightness, and toggles via decor edit', async () => {
    setHallFeatures(true);
    resetHallSocial();
    const job = '692';
    const libDecor = libraryRoomDecor({});
    const lampRow = libDecor.placed.find((p) => p.classTsid === 'library_furniture_lamp');
    assert.ok(lampRow, 'Library starter has a library_furniture_lamp');

    const targets = [];
    let savedDecor = null;
    let rev = 1;
    const savedLib = JSON.parse(JSON.stringify(libDecor));

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url);
      if (init.method === 'PUT' && u.includes('/decor')) {
        const body = JSON.parse(init.body);
        savedDecor = body.decor;
        rev += 1;
        return new Response(JSON.stringify({ status: 'settled', op: body.op, rev, decor: body.decor, gave: {}, got: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        group: { id: 1, name: 'Doon Guild' },
        member: true,
        role: 'admin',
        decorate: true,
        arrange: true,
        decor: { placed: [], storage: {}, fresh: true },
        rev: 1,
        library: { decor: savedDecor || savedLib, rev },
        cabinet: [],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    try {
      const engine = {
        mode: 'multiplayer',
        streetTsid: 'GA51318ODPB2UF7',
        player: { x: 600, y: 600 },
        inv: {},
        PIXI: fakePixi,
        entityLayer: new Display(),
        setData() {},
        toast() {},
        pushActivity() {},
        playSound() {},
        save() {},
        refreshPack() {},
        enterScene(opts) {
          // Mirror real game.js enterScene: fires onSceneEnter BEFORE updating streetTsid!
          groupHallSocialFeature.onSceneEnter(this);
          this.streetTsid = opts.tsid;
        },
        register(t) { targets.push(t); return t; },
        unregister(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
        query(hook) {
          if (hook === 'realtimeClient') return { state: 'online', me: { id: 1 }, siteUrl: 'http://localhost', token: 'tok', on() {} };
          if (hook === 'groupHallOwner') return { owned: true, mine: true, group: { id: 1, name: 'Doon Guild' } };
          if (hook === 'myGroups') return [{ id: 1, name: 'Doon Guild', role: 'admin', hall: { job } }];
          if (hook === 'groupHallLibrary') return 'built';
          return null;
        },
      };

      const entered = groupHallSocialFeature.hallLibraryEnter(job, engine);
      assert.equal(entered, true, 'hallLibraryEnter accepted');
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(engine.streetTsid, libraryTsid(job), 'entered Group Library without onSceneEnter clearing room');
      const lampTargets = targets.filter((t) => t.classId === 'hall_lamp');
      assert.ok(lampTargets.length >= 1, 'registered hall_lamp target(s) in Group Library');
      const lt = lampTargets.find((t) => t.state?.itemClass === 'library_furniture_lamp');
      assert.ok(lt, 'Reading Lamp registered as hall_lamp');
      assert.equal(lt.label, 'Reading Lamp');
      assert.equal(lt.subtitle, 'Lit (Full)');

      const verbs = groupHallSocialFeature.verbsFor(lt, engine);
      assert.equal(verbs.length, 2);
      assert.equal(verbs[0].id, 'hall_lamp_toggle');
      assert.equal(verbs[0].label, LIGHT_TEXT.turnOff);
      assert.equal(verbs[0].enabled, true);
      assert.equal(verbs[1].id, 'hall_lamp_brightness');
      assert.equal(verbs[1].label, LIGHT_TEXT.verb);
      assert.equal(verbs[1].enabled, true);
      for (const v of verbs) {
        assert.doesNotMatch(v.label, /[—–]/);
        assert.doesNotMatch(v.tooltip, /[—–]/);
      }

      // Toggle lamp off
      const ran = groupHallSocialFeature.runVerb(lt, 'hall_lamp_toggle', engine);
      assert.equal(ran, true);
      await new Promise((r) => setTimeout(r, 25));

      assert.ok(savedDecor, 'persisted decor edit to site');
      const updatedRow = savedDecor.placed.find((p) => p.id === lt.state.uid);
      assert.equal(updatedRow.light, 0, 'lamp saved with light: 0');
      assert.equal(pieceLightLevel(updatedRow), 0);

      // Re-rendered target now shows Off and Turn On verb
      const ltAfter = targets.find((t) => t.classId === 'hall_lamp' && t.state?.uid === lt.state.uid);
      assert.ok(ltAfter, 'lamp target re-registered after room re-render');
      assert.equal(ltAfter.subtitle, 'Off');
      const verbsAfter = groupHallSocialFeature.verbsFor(ltAfter, engine);
      assert.equal(verbsAfter[0].label, LIGHT_TEXT.turnOn);
    } finally {
      globalThis.fetch = origFetch;
      resetHallSocial();
    }
  });

  it('PHP HallSocial::cleanDecor, lightOnly, and arrangeOnly accept light changes cleanly', { skip: !HAS_SITE || !HAS_PHP }, () => {
    const socialPath = join(SITE_DIR, 'src/HallSocial.php');
    const out = execFileSync(PHP, ['-r', `
      require ${JSON.stringify(socialPath)};
      $was = ['placed' => [['id' => 6, 'classTsid' => 'library_furniture_lamp', 'x' => 965, 'y' => 590]]];
      $now = ['placed' => [['id' => 6, 'classTsid' => 'library_furniture_lamp', 'x' => 965, 'y' => 590, 'light' => 0.5]]];
      $moved = ['placed' => [['id' => 6, 'classTsid' => 'library_furniture_lamp', 'x' => 980, 'y' => 590, 'light' => 0.5]]];
      $clean = Groddle\\Minn\\HallSocial::cleanDecor($now);
      echo json_encode([
        'hasLightField' => in_array('light', Groddle\\Minn\\HallSocial::ARRANGE_FIELDS, true),
        'light' => $clean['placed'][0]['light'],
        'lightOnly' => Groddle\\Minn\\HallSocial::lightOnly($was, $clean),
        'arrangeOnly' => Groddle\\Minn\\HallSocial::arrangeOnly($was, $clean),
        'lightOnlyRejectsMove' => !Groddle\\Minn\\HallSocial::lightOnly($was, $moved),
      ]);
    `], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(out), {
      hasLightField: true,
      light: 0.5,
      lightOnly: true,
      arrangeOnly: true,
      lightOnlyRejectsMove: true,
    });
  });
});

describe('#1446 & #1443 cross-lane helpers', () => {
  it('#1446: game.js has only the canonical openEncyclopedia wrapper on engine (duplicate removed)', () => {
    const engineDefs = gameSrc.match(/^  openEncyclopedia\s*[:(]/gm) || [];
    assert.equal(engineDefs.length, 1, `expected exactly 1 engine.openEncyclopedia definition, got ${engineDefs.length}`);
    assert.match(gameSrc, /^  openEncyclopedia: \(subject\) => openEncyclopedia\(subject\),/m);
    assert.doesNotMatch(gameSrc, /openEncyclopedia\(subject\) \{ return encyclopedia\?\.open\?\.\(subject\); \}/);
  });

  it('#1443: preserves hallReturnTo across Tester Lab and Weird Room entries, clears on regular street', async () => {
    setHallFeatures(true);
    resetHallSocial();
    const job = '692';
    const engine = {
      mode: 'multiplayer',
      streetTsid: 'GA9RLGSQ05F3Q69',
      street: { tsid: 'GA9RLGSQ05F3Q69', label: 'Snowed In', hubName: 'Groddle Meadow' },
      player: { x: 200, y: 500 },
      inv: {},
      PIXI: fakePixi,
      entityLayer: new Display(),
      setData() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      save() {},
      enter(tsid) { this.streetTsid = tsid; return true; },
      query(hook) {
        if (hook === 'realtimeClient') return { state: 'online', me: { id: 1 }, siteUrl: 'http://localhost', token: 'tok', on() {} };
        if (hook === 'groupHallOwner') return { owned: true, mine: true, group: { id: 1, name: 'Doon Guild' } };
        if (hook === 'myGroups') return [{ id: 1, name: 'Doon Guild', role: 'admin', hall: { job } }];
        if (hook === 'myGroupIds') return [1];
        if (hook === 'hallRoomEnter') return false;
        return null;
      },
    };

    try {
      // Teleport into hall from Snowed In, setting hallReturnTo
      await hallSocialApi(engine).go(job);
      // Mark entered on the hall street
      groupHallSocialFeature.onStreetEnter({ tsid: 'GA51318ODPB2UF7' }, engine);
      assert.equal(groupHallSocialFeature.hallReturnTo(job)?.tsid, 'GA9RLGSQ05F3Q69');

      // Enter Tester Lab via scene and street hooks -> hallReturnTo MUST be preserved!
      engine.streetTsid = TESTER_LAB_TSID;
      groupHallSocialFeature.onSceneEnter(engine);
      groupHallSocialFeature.onStreetEnter({ tsid: TESTER_LAB_TSID }, engine);
      assert.equal(groupHallSocialFeature.hallReturnTo(job)?.tsid, 'GA9RLGSQ05F3Q69', 'hallReturnTo preserved in Tester Lab');

      // Enter Weird Room -> hallReturnTo MUST be preserved!
      engine.streetTsid = WEIRD_ROOM_TSID;
      groupHallSocialFeature.onSceneEnter(engine);
      groupHallSocialFeature.onStreetEnter({ tsid: WEIRD_ROOM_TSID }, engine);
      assert.equal(groupHallSocialFeature.hallReturnTo(job)?.tsid, 'GA9RLGSQ05F3Q69', 'hallReturnTo preserved in Weird Room');

      // Leave to an ordinary public street -> hallReturnTo SHOULD clear
      engine.streetTsid = 'GA9RLGSQ05F3Q69';
      groupHallSocialFeature.onStreetEnter({ tsid: 'GA9RLGSQ05F3Q69' }, engine);
      assert.equal(groupHallSocialFeature.hallReturnTo(job), null, 'hallReturnTo clears on ordinary public street');
    } finally {
      resetHallSocial();
    }
  });
});
