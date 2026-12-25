/**
 * The players who claimed an apartment before v0.86.0 keep everything (Austin 2026-11-30: "The first
 * time they try going back to their apartment, it should be a brand new thing with all of their
 * previous work left for their house").
 *
 * Before v0.86.0 an apartment door led to your home street: a player held one home of the Quarter, the
 * apartment was only a name on a door, and everything they made lived in their house. v0.86.0 gives the
 * apartment a room of its own (homes-feature apartmentScene) and its balcony a garden. The save here,
 * tests/fixtures/apartment-holders/lived-in-save.json, is such a player in the live shape (player-save
 * v7): the old single holding (systems.features.quarter { street, lot } on an apartment floor, nothing
 * paid), a house with 24 placed pieces (a cabinet holding plums) and the two Homesteader pieces in
 * storage (bag_trophycase_crap, bag_cabinet_crap_3_3; v0.85.0 gave them with the badge), a home street
 * with a crop garden (one ripe crop) and a built Tower (four floors, a name, two furnished floors), a
 * back yard with an herb garden.
 *
 * Solo (the game's own features on a fake scene): loaded, through the apartment's own door, in, then
 * home; the apartment is new and empty with its balcony's garden; the house, its storage, the street,
 * the back yard, the Tower and its floors read back deep-equal; no piece of furniture is gained or lost
 * anywhere; giving the apartment up pays nothing and moves nothing. Online: the same visit with the
 * site's answer for a paid-0 apartment, and the site itself (a throwaway database, live's table from
 * before: Quarter::migrate gives the row its kind and paid 0, the saves untouched, the ledger counting
 * the same furniture before and after the visit, a give-up paying 0 with no trade).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/apartment-holders-keep-home.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; this.scale.copyFrom = function copyFrom(o) { this.x = o.x; this.y = o.y; }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { normalizePlayerSave } = await import('../public/js/player-save.js?v=4ab28101');
const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=9acdc1e8');
const { normalizeHomeDecorState } = await import('../public/js/home-decor.js?v=9ca52f04');
const { BALCONY_BED } = await import('../public/js/home-cultivation.js?v=25da7094');
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=1dd23475');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=70b675d5');
const { homeTowerFeature } = await import('../public/js/features/home-tower-feature.js?v=43abe497');
const { createGarden } = await import('../public/js/garden.js?v=991fb1ed');
const mbMod = await import('../public/js/features/moving-box-feature.js?v=af9794e8');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const RAW = JSON.parse(readFileSync(join(root, 'tests/fixtures/apartment-holders/lived-in-save.json'), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2: the apartment's hall
const LOT = 240;
const clone = (v) => JSON.parse(JSON.stringify(v));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Every piece of furniture the homes slice holds: placed in the house, its floors, the Tower and the apartment, and in storage. */
function furnitureTotals(homes) {
  const out = {};
  const add = (cls, n) => { out[cls] = (out[cls] || 0) + n; };
  const decors = [homes.decor, ...(homes.towerDecor || []), ...(homes.floors?.upper || []), homes.apartment].filter(Boolean);
  for (const d of decors) {
    for (const row of d.placed || []) add(row.classTsid, 1);
    for (const [cls, n] of Object.entries(d.storage || {})) add(cls, n);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * What the house, its yard and its Tower are, from the homes slice and the Tower's (what must never
 * change), as the next load reads them. The house's decor goes through the game's own normalize: in
 * play, opening the apartment hangs an empty `styles: {}` on the house's decor (homes-feature
 * apartmentDecor shares the house's upgraded-piece styles), which holds nothing and is not saved back.
 */
function homeParts(homes, tower) {
  return clone({ decor: normalizeHomeDecorState(clone(homes.decor)), cult: homes.cult, backYard: homes.backYard, towerDecor: homes.towerDecor, floors: homes.floors, tower });
}

/** The home scenes' engine (homes-feature's own drawing on the fake Pixi), its gardens made for real. */
function homeEngine({ mode = 'solo', pc } = {}) {
  const gardens = [];
  const base = {
    mode,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc,
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    grantAchievement: () => false,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    spawnGarden(opts) {
      const garden = opts.garden || createGarden({ cols: opts.cols, rows: opts.rows, gardenType: opts.gardenType });
      const target = { classId: 'garden_new', opts, sprite: new Display(), state: { garden } };
      target.sprite.x = opts.x;
      gardens.push(target);
      return target;
    },
    gardens,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** A room drawn as game.js renderHomeScene draws it: the scene, its targets, then enter(). */
function show(room, eng) {
  const scene = homesFeature.homeScene(room, eng);
  scene.spawnTargets?.();
  scene.enter?.();
  return scene;
}

/**
 * The apartment's hall as quarter-feature sees it. Its home travel is the game's trip home
 * (game.js homeTravel 'teleport-inside'): the interior drawn, which is the apartment once the door
 * named it (homes-feature enterApartment).
 */
function hallEngine({ mode = 'solo', me = -1, pc, query = null, achievements = [] } = {}) {
  const s = street(GT2);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new Display();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], trips: [], scenes: [], prompts: [], furnished: [] };
  const engine = {
    log,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    decoViews,
    street: s,
    streetTsid: GT2,
    pc,
    me,
    setData() {},
    param: () => null,
    save() {},
    updateHud() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    prompt: (p) => { log.prompts.push(p); return 'p1'; },
    // The badge Homesteader settles (quarter-feature settleHomestead): true only when newly granted.
    grantAchievement: (id) => {
      if (achievements.includes(id)) return false;
      achievements.push(id);
      return true;
    },
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: async (how, opts) => {
      log.trips.push([how, opts]);
      log.scenes.push(show(how === 'teleport-inside' ? 'interior' : 'street', homeEngine({ mode, pc })));
      return { ok: true };
    },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      if (hook === 'homeFurnish') {
        const given = homesFeature.homeFurnish(args[0], homeEngine({ mode, pc }));
        log.furnished.push(given);
        return given;
      }
      if (hook === 'movingBoxPack') return mbMod.movingBoxFeature.movingBoxPack(args[0], engine);
      return query ? query(hook, ...args) : null;
    },
  };
  return engine;
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

/** The save as the game loads it (player-save normalize), each feature handed its slice. */
function load(raw, { mode = 'solo' } = {}) {
  const save = normalizePlayerSave(clone(raw));
  assert.ok(save, 'the save loads');
  const f = save.systems.features;
  const eng = homeEngine({ mode, pc: save.player });
  homesFeature.restore(f.homes, eng);
  homeTowerFeature.restore(f['home-tower'], eng);
  return save;
}

describe('the lived-in save from before apartments (fixture)', () => {
  it('is the live shape: the old single holding on an apartment floor, a furnished house, storage, yard, garden and Tower', () => {
    const save = normalizePlayerSave(clone(RAW));
    const f = save.systems.features;
    assert.deepEqual(f.quarter, { street: GT2, lot: LOT }, 'one `lot` slot, nothing paid (homes were free)');
    assert.equal(f.homes.decor.placed.length, 24);
    assert.deepEqual(f.homes.decor.storage, { bag_trophycase_crap: 1, bag_cabinet_crap_3_3: 1 });
    assert.ok(f.homes.cult.items.some((i) => i.endClass === 'garden_new') && Object.keys(f.homes.cult.gardens).length === 1);
    assert.ok(f.homes.cult.items.some((i) => i.endClass === 'furniture_tower_chassis'), 'a built Tower');
    assert.equal(f['home-tower'].built, true);
    assert.equal(f['home-tower'].floors, 4);
    assert.equal(f.homes.towerDecor.length, 2);
    assert.equal(f.homes.apartment, undefined, 'no apartment of its own yet');
    assert.equal(save.systems.home.owned, true);
    assert.ok(save.systems.achievements.unlocked.includes('homesteader'), 'v0.85.0 gave Homesteader and its two pieces');
  });

  it('loads without losing anything: the features read back what the save holds', () => {
    load(RAW);
    const homes = clone(homesFeature.save());
    const raw = RAW.systems.features.homes;
    assert.deepEqual(homes.decor.placed, raw.decor.placed);
    assert.deepEqual(homes.decor.storage, raw.decor.storage);
    assert.deepEqual(homes.cult.items, raw.cult.items);
    assert.deepEqual(homes.cult.gardens, raw.cult.gardens);
    assert.deepEqual(homes.backYard.items, raw.backYard.items);
    assert.deepEqual(homes.towerDecor.map((d) => d.placed), raw.towerDecor.map((d) => d.placed));
    assert.deepEqual(furnitureTotals(homes), furnitureTotals(raw));
  });
});

/** Solo and online: the visit through the apartment door, then home. Returns what the test reads. */
async function visit({ mode = 'solo', hallQuery = null, me = -1 } = {}) {
  const save = load(RAW, { mode });
  const pc = save.player;
  const currants = pc.currants;
  const homesBefore = clone(homesFeature.save());
  const partsBefore = homeParts(homesBefore, homeTowerFeature.save());
  const totalsBefore = furnitureTotals(homesBefore);

  // In the hall, at the apartment's own door.
  const hall = hallEngine({ mode, me, pc, query: hallQuery, achievements: save.systems.achievements.unlocked });
  quarterFeature.restore(save.systems.features.quarter, hall);
  quarterFeature.onStreetEnter(hall.street, hall);
  await wait(20);
  const door = doorOf(hall, LOT);
  const doorVerbs = quarterFeature.verbsFor(door, hall).map((v) => v.label);
  quarterFeature.runVerb(door, 'quarter_apt_enter', hall);
  await wait(10);
  const inside = hall.log.scenes.at(-1);
  const st = homesFeature._state();
  const apartment = {
    scene: inside,
    trips: clone(hall.log.trips),
    decorIsApartment: st.decor === st.aptDecor,
    placed: clone(st.aptDecor?.placed || []),
    storageShared: st.aptDecor?.storage === st.houseDecor.storage,
    balcony: clone(st.aptCult?.items || []),
    balconyGardens: clone(st.aptCult?.gardens || {}),
    furnished: clone(hall.log.furnished),
  };
  const homesInside = clone(homesFeature.save());

  // Then home: the home street (Home), then the house's own door.
  const streetScene = show('street', homeEngine({ mode, pc }));
  const houseScene = show('interior', homeEngine({ mode, pc }));
  const homesAfter = clone(homesFeature.save());
  return { save, pc, currants, hall, door, doorVerbs, apartment, homesBefore, homesInside, homesAfter, partsBefore, totalsBefore, streetScene, houseScene };
}

describe('solo: through the apartment door, then home (the game\'s own features)', () => {
  let r;
  before(async () => {
    _resetQuarter();
    mbMod._resetMovingBox();
    r = await visit();
  });

  it('the door is theirs, held from before prices: Enter your apartment, then Give up (not Sell)', () => {
    assert.deepEqual(r.doorVerbs, ['Enter your apartment', 'Hide my name on the door', 'Give up this apartment']);
  });

  it('the door leads into the apartment, a new and empty room: no house furniture copied into it', () => {
    assert.deepEqual(r.apartment.trips, [['teleport-inside', { door: '240 Gregarious Towers', throughDoor: true }]]);
    assert.equal(r.apartment.scene.tsid, APARTMENT_TSID);
    assert.equal(r.apartment.scene.apartment, true);
    assert.equal(r.apartment.decorIsApartment, true);
    assert.deepEqual(r.apartment.placed, [], 'nothing stands in it');
    assert.equal(r.apartment.storageShared, true, 'its Furniture tab is the house\'s storage (shared, not copied)');
    assert.deepEqual(r.apartment.furnished, [], 'Homesteader is held already: nothing is furnished again');
    assert.deepEqual(r.homesInside.apartment.placed, []);
    assert.equal('storage' in r.homesInside.apartment, false, 'the apartment saves no storage of its own');
  });

  it('the balcony has its default garden: Glitch\'s 2 x 2 bed in its front spot, bare', () => {
    assert.deepEqual(r.apartment.balcony.map((i) => [i.protoClass, i.rx]), [['proto_crop_garden_small', BALCONY_BED.spots[1].x]]);
    for (const g of Object.values(r.apartment.balconyGardens)) {
      for (const p of Object.values(g.plots)) assert.equal(p.state, 'clean');
    }
  });

  it('going home: the house, its storage, the home street, the back yard, the Tower and its floors are deep-equal to before', () => {
    assert.notEqual(r.houseScene.tsid, APARTMENT_TSID, 'the house\'s door brings the house');
    assert.equal(homesFeature._state().decor, homesFeature._state().houseDecor);
    const after = homeParts(r.homesAfter, homeTowerFeature.save());
    assert.deepEqual(after.decor, r.partsBefore.decor, 'placed furniture and storage counts');
    assert.deepEqual(r.homesAfter.decor.placed, r.homesBefore.decor.placed, 'every placed piece, as saved');
    assert.deepEqual(r.homesAfter.decor.storage, r.homesBefore.decor.storage, 'storage counts, as saved');
    assert.deepEqual(r.homesAfter.decor.styles ?? {}, {}, 'only an empty styles map was added in play');
    assert.deepEqual(after.cult, r.partsBefore.cult, 'the home street: its garden (the ripe crop) and its Tower');
    assert.deepEqual(after.backYard, r.partsBefore.backYard);
    assert.deepEqual(after.towerDecor, r.partsBefore.towerDecor, 'the Tower\'s furnished floors');
    assert.deepEqual(after.floors, r.partsBefore.floors);
    assert.deepEqual(after.tower, r.partsBefore.tower, 'the Tower: built, four floors, its style, config and name');
    assert.equal(r.homesAfter.apartmentAt, undefined, 'home ends the apartment visit');
  });

  it('no piece of furniture gained or lost: placed + storage + Tower floors + apartment', () => {
    assert.deepEqual(furnitureTotals(r.homesInside), r.totalsBefore);
    assert.deepEqual(furnitureTotals(r.homesAfter), r.totalsBefore);
    assert.equal(Object.values(r.totalsBefore).reduce((a, b) => a + b, 0), 24 + 2 + 4);
  });

  it('giving the apartment up refunds 0 and leaves the house as it was', async () => {
    const hall = hallEngine({ pc: r.pc, achievements: r.save.systems.achievements.unlocked });
    quarterFeature.onStreetEnter(hall.street, hall);
    const door = doorOf(hall, LOT);
    const give = quarterFeature.verbsFor(door, hall).find((v) => /Give up/.test(v.label));
    assert.ok(give);
    const before = clone(homesFeature.save());
    quarterFeature.runVerb(door, give.id, hall);
    // Glitch asked first (pols_sellHouse); a free one asks "Give up" and names nothing coming back.
    const ask = hall.log.prompts.at(-1);
    if (ask?.onChoice) ask.onChoice(ask.choices?.find((c) => c.value !== false)?.value ?? true);
    await wait(10);
    assert.equal(r.pc.currants, r.currants, 'nothing back: it was free');
    assert.equal(quarterFeature.save(), undefined, 'nothing held now');
    const after = clone(homesFeature.save());
    assert.deepEqual(after.decor, before.decor, 'the house, its storage included, untouched');
    assert.deepEqual(after.cult, before.cult);
    assert.deepEqual(furnitureTotals(after), r.totalsBefore);
    assert.equal(mbMod._movingBoxState().boxes.length, 0, 'an empty apartment brings no Moving Box');
  });

  it('a holder who never got Homesteader is only given to: the house\'s furniture stays, its storage gains', async () => {
    const raw = clone(RAW);
    raw.systems.achievements.unlocked = [];
    raw.systems.features.homes.decor.storage = {};
    const save = load(raw);
    const before = clone(homesFeature.save());
    _resetQuarter();
    const hall = hallEngine({ pc: save.player, achievements: [] });
    quarterFeature.restore(save.systems.features.quarter, hall);
    quarterFeature.onStreetEnter(hall.street, hall);
    const after = clone(homesFeature.save());
    assert.deepEqual(after.decor.placed, before.decor.placed);
    for (const [cls, n] of Object.entries(furnitureTotals(before))) assert.ok((furnitureTotals(after)[cls] || 0) >= n, cls);
    assert.ok(Object.keys(after.decor.storage).length > 0, 'Homesteader\'s furnishings, into storage');
  });
});

describe('online: the same door with the site\'s answer for a paid-0 apartment', () => {
  let r;
  const fetchSaved = globalThis.fetch;
  const sent = [];
  const listeners = new Map();
  before(async () => {
    _resetQuarter();
    mbMod._resetMovingBox();
    const client = { me: { id: 956 }, state: 'online', on: (t, fn) => { listeners.set(t, fn); return () => {}; }, send: (t, p) => { sent.push({ t, ...p }); return true; } };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 956 }, nonce: '' };
    // groddle/v1/quarter/<floor> after Quarter::migrate: the row an apartment, paid 0 (the site's fixture below).
    globalThis.fetch = async () => new Response(JSON.stringify({
      street: GT2,
      lots: [{ lot: LOT, owner: { id: 956, name: 'Zz Holder' } }],
      mine: { street: GT2, lot: LOT, paid: 0 },
      held: { lot: null, apartment: { street: GT2, lot: LOT, paid: 0 } },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    r = await visit({ mode: 'multiplayer', me: 956, hallQuery: (hook) => (hook === 'realtimeClient' ? client : null) });
  });
  after(() => {
    globalThis.fetch = fetchSaved;
    delete globalThis.GRODDLE_MP_BOOT;
  });

  it('the door reads the site\'s holding: theirs, free, Give up', () => {
    assert.deepEqual(r.doorVerbs, ['Enter your apartment', 'Who can come in', 'Give up this apartment']);
  });

  it('in: a new empty apartment with its balcony\'s garden; home: everything deep-equal; no furniture gained or lost', () => {
    assert.equal(r.apartment.scene.tsid, APARTMENT_TSID);
    assert.deepEqual(r.apartment.placed, []);
    assert.deepEqual(r.apartment.balcony.map((i) => i.protoClass), ['proto_crop_garden_small']);
    const after = homeParts(r.homesAfter, homeTowerFeature.save());
    assert.deepEqual(after, r.partsBefore);
    assert.deepEqual(furnitureTotals(r.homesAfter), r.totalsBefore);
  });

  it('the site holding it still (the next block read) moves nothing out of the apartment or the house', async () => {
    const hall = hallEngine({ mode: 'multiplayer', me: 956, pc: r.pc, achievements: r.save.systems.achievements.unlocked, query: (hook) => (hook === 'realtimeClient' ? { me: { id: 956 }, state: 'online', on: () => () => {}, send: () => true } : null) });
    quarterFeature.onStreetEnter(hall.street, hall);
    await wait(20);
    assert.deepEqual(furnitureTotals(clone(homesFeature.save())), r.totalsBefore);
    assert.deepEqual(homeParts(clone(homesFeature.save()), homeTowerFeature.save()).decor, r.partsBefore.decor);
  });

  // Write the save as the game wrote it after the visit, for the site's ledger check below.
  it('hands the site the save before and after the visit', () => {
    const afterSave = clone(r.save);
    afterSave.systems.features.homes = r.homesAfter;
    afterSave.systems.features['home-tower'] = homeTowerFeature.save();
    savesForSite.before = clone(RAW);
    savesForSite.after = afterSave;
    assert.ok(savesForSite.after.systems.features.homes.apartment, 'the apartment is in the save now');
  });
});

// —— The site on a throwaway database ——
const savesForSite = {};
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('online: the site keeps the four holders\' apartments and houses (Quarter::migrate, LedgerMath, a throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    const dir = mkdtempSync(join(tmpdir(), 'groddle-aptkeep-'));
    try {
      const file = join(dir, 'saves.json');
      // Run alone, the online describe above may not have run: the save before stands for both.
      writeFileSync(file, JSON.stringify({ before: savesForSite.before || RAW, after: savesForSite.after || RAW }));
      r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/quarter/apartment-holders-keep-home.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass, file], { timeout: 60000 }).toString());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('the migration names each row an apartment, paid 0, and touches no save', () => {
    assert.deepEqual(r.migrated.rows, [
      [955, 'GDOBRLULU2V24DS', 110, 'apartment', 0],
      [956, GT2, LOT, 'apartment', 0],
      [957, 'GNV6ECKIS2V26JU', 220, 'apartment', 0],
      [958, 'GNV6EEAJS2V26B2', 410, 'apartment', 0],
    ]);
    assert.equal(r.migrated.savesUntouched, true);
    assert.equal(r.migrated.option, '1');
  });

  it('the block route says it is theirs, paid 0; the home street\'s Quarter lot sign never names it (#854)', () => {
    assert.deepEqual(r.block.mine, { street: GT2, lot: LOT, paid: 0 });
    assert.equal(r.block.owner, 956);
    // Austin 2026-12-01: "I don't think the apartment should ever be listed on a quarter lot sign".
    assert.equal(r.homeStreetArm, null);
  });

  it('the ledger counts the same furniture in the save before and after the apartment visit', () => {
    assert.deepEqual(r.holdings.after, r.holdings.before);
    // The tradeable pieces (data/economy.json) are counted wherever they stand: three chairs (house and
    // two Tower floors), the cabinet and the plums in it. The Homesteader pieces and paintings are not
    // tradeable, so the ledger never counts them either way.
    assert.equal(r.holdings.before.items.furniture_chair, 3, JSON.stringify(r.holdings.before.items));
    assert.equal(r.holdings.before.items.bag_furniture_cabinet, 1);
    assert.equal(r.holdings.before.items.plum, 4);
  });

  it('giving it up pays 0, writes no trade, and leaves the save and the other holders alone', () => {
    assert.deepEqual(r.release, { http: 200, status: 'settled', street: GT2, lot: LOT, currants: 0, room: 0 });
    assert.equal(r.purseAfter, r.purseBefore);
    assert.equal(r.trades956, 0);
    assert.equal(r.row956, null);
    assert.equal(r.savesUntouchedByRelease, true);
    assert.deepEqual(r.othersKept, [[955, 'apartment', 0], [957, 'apartment', 0], [958, 'apartment', 0]]);
  });
});
