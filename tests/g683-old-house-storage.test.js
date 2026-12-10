/**
 * G683 (Austin 2026-11-29, audit systems-2026-11-29 rows "Old-house storage", "Moving Box",
 * "Homesteader"): what the 2011 houses came with, back with the old apartments and Quarter lots.
 * One describe per item family: the cabinets (items/bag_cabinet_*.js), the trophy cases
 * (items/bag_trophycase_*.js), the old Storage Display Box (items/bag_sdb.js), the Moving Box
 * (items/bag_moving_box.js, inc_pols.js pack_moving_boxes) and the Homesteader badge with the
 * furnishings a first claim brings. Rules: js/old-house-storage.js.
 * Run: node --test tests/g683-old-house-storage.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import {
  CASE_ICON,
  HOMESTEADER,
  HOUSE_FURNISHINGS,
  MOVING_BOX_CAPACITY,
  OLD_CABINETS,
  OLD_STORAGE_DECOR,
  OLD_STORAGE_TEXT,
  OLD_TROPHY_CASES,
  caseHasTrophies,
  caseMove,
  casePut,
  caseTake,
  caseTrophySpot,
  furnishedText,
  grantFurnishings,
  movingBoxSpots,
  normalizeCaseTrophies,
  normalizeMovingBox,
  packMovingBox,
  privateTrophies,
  unpackSpots,
} from '../public/js/old-house-storage.js?v=76794552';
import { CABINETS, STORAGE_TEXT, cabinetDef, cabinetRefusal, isSdbClass, normalizeContents, sdbSelling, sdbVerbs, storagePickupLock } from '../public/js/home-storage.js?v=43982b39';
import { createHomeDecorState, displayDeposit, furnitureDef, listPlaceable, normalizeHomeDecorState } from '../public/js/home-decor.js?v=ced1c477';
import { QUARTERS } from '../public/js/quarter.js?v=3f25d223';
import { quarterFeature, _quarterAnswered, _resetQuarter } from '../public/js/features/quarter-feature.js?v=437bd2a3';
import { Display, fakePixi } from './fake-scene.js';
import { HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const GSJS = join(root, '..', 'glitch-GameServerJS');
const HAS_GSJS = existsSync(join(GSJS, 'items'));
const skipGsjs = HAS_GSJS ? false : 'needs tinyspeck glitch-GameServerJS beside the game';
const skipPhp = skipWithoutSite || (!HAS_PHP && 'no php');

/** classProps of a GameServerJS item file. */
function classProps(cls) {
  const ctx = { log: { info() {} }, config: {}, apiFindObject() {}, intval: (v) => parseInt(v, 10) };
  vm.runInNewContext(readFileSync(join(GSJS, 'items', `${cls}.js`), 'utf8'), ctx, { timeout: 2000 });
  return ctx.classProps;
}

const trophyRoom = (rows = [], storage = {}) => {
  const st = createHomeDecorState({});
  st.placed.length = 0;
  st.placed.push(...rows);
  st.storage = { ...storage };
  return st;
};

describe('the 2011 cabinets (items/bag_cabinet_*.js)', () => {
  it('every bag_cabinet_* file is a cabinet with its own width, height and rows_display', { skip: skipGsjs }, () => {
    const files = readdirSync(join(GSJS, 'items')).filter((f) => /^bag_cabinet_.*\.js$/.test(f)).map((f) => f.slice(0, -3));
    assert.equal(files.length, 14);
    for (const cls of files) {
      const p = classProps(cls);
      assert.deepEqual(CABINETS[cls], { cols: Number(p.width), rows: Number(p.height), rowsDisplay: Number(p.rows_display) }, cls);
      assert.equal(cabinetDef(cls).capacity, Number(p.width) * Number(p.height));
    }
  });

  it('they hold what a cabinet holds (canContain refuses trophies and elements) and keep their slots in the house', () => {
    assert.equal(cabinetRefusal('trophy_gem', { trophy: true }) !== null, true);
    const contents = normalizeContents('bag_cabinet_ok_3_3', [{ classTsid: 'apple', count: 3 }]);
    assert.equal(contents.length, 18);
    const decor = normalizeHomeDecorState({ placed: [{ id: 1, classTsid: 'bag_cabinet_ok_3_3', x: 400, y: 620, contents: [{ classTsid: 'apple', count: 3 }] }] });
    assert.equal(decor.placed[0].contents[0].count, 3);
    assert.equal(storagePickupLock(decor.placed[0]), STORAGE_TEXT.emptyCabinet);
  });

  it('the data module is current (tools/old-house-storage/build.mjs --check)', { skip: (!HAS_GSJS || !existsSync(join(root, '..', 'opengameart/extracted_g174/glitch-assets/bag_cabinet_barrel'))) && 'needs GameServerJS and the OGA frames' }, () => {
    execFileSync(process.execPath, [join(root, 'tools/old-house-storage/build.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('they are pieces of furniture with their own art, placed through Decorate', () => {
    for (const [cls, d] of Object.entries(OLD_CABINETS)) {
      const def = furnitureDef(cls);
      assert.equal(def?.slot, 'floor', cls);
      assert.equal(def.label, d.label);
      assert.ok(existsSync(join(root, 'public', def.art.path)), def.art.path);
    }
    const st = trophyRoom([], { bag_cabinet_barrel: 1 });
    assert.ok(listPlaceable(st).some((r) => r.classTsid === 'bag_cabinet_barrel'));
  });

  it("the site's key-holder moves know the same cabinets (LedgerBoxes::CABINETS)", { skip: skipWithoutSite }, () => {
    const php = readFileSync(join(SITE_DIR, 'src/LedgerBoxes.php'), 'utf8');
    for (const [cls, d] of Object.entries(CABINETS)) assert.match(php, new RegExp(`'${cls}' => \\[${d.cols}, ${d.rows}\\]`), cls);
  });
});

describe('the trophy cases (items/bag_trophycase_*.js)', () => {
  it('eight cases of five, wall pieces with their own art', { skip: skipGsjs }, () => {
    assert.equal(Object.keys(OLD_TROPHY_CASES).length, 8);
    for (const [cls, d] of Object.entries(OLD_TROPHY_CASES)) {
      const p = classProps(cls);
      assert.equal(d.cols * d.rows, Number(p.width) * Number(p.height));
      assert.equal(d.cols * d.rows, 5);
      assert.equal(furnitureDef(cls).slot, 'wall');
      assert.ok(existsSync(join(root, 'public', d.art.path)), d.art.path);
    }
  });

  it('puts a stored trophy on show, takes it down, moves it, and refuses what is no trophy', () => {
    const row = { id: 1, classTsid: 'bag_trophycase_nice', x: 500, y: 400 };
    const st = trophyRoom([row], { trophy_gem: 1, trophy_fruit: 2, furniture_chair: 1 });
    assert.deepEqual(privateTrophies(st).map((t) => [t.classTsid, t.count]), [['trophy_fruit', 2], ['trophy_gem', 1]]);
    assert.equal(casePut(st, row, 'furniture_chair').msg, OLD_STORAGE_TEXT.onlyTrophies);
    assert.equal(casePut(st, row, 'trophy_gem', 2).slot, 2);
    assert.equal(st.storage.trophy_gem, undefined, 'out of storage');
    assert.equal(casePut(st, row, 'trophy_gem').msg, OLD_STORAGE_TEXT.notStored);
    assert.equal(casePut(st, row, 'trophy_fruit').slot, 0, 'the first free slot');
    assert.deepEqual(row.trophies, ['trophy_fruit', null, 'trophy_gem', null, null]);
    assert.equal(caseMove(row, 2, 4).ok, true);
    assert.deepEqual(row.trophies, ['trophy_fruit', null, null, null, 'trophy_gem']);
    assert.equal(storagePickupLock(row), OLD_STORAGE_TEXT.emptyCase, 'a case with trophies stays up');
    assert.ok(caseHasTrophies(row));
    caseTake(st, row, 4);
    caseTake(st, row, 0);
    assert.equal(row.trophies, undefined);
    assert.deepEqual(st.storage, { trophy_gem: 1, trophy_fruit: 2, furniture_chair: 1 });
    assert.equal(storagePickupLock(row), '');
  });

  it('a full case refuses a sixth', () => {
    const row = { id: 1, classTsid: 'bag_trophycase_ok', trophies: ['trophy_gem', 'trophy_gas', 'trophy_fruit', 'trophy_spice', 'trophy_bubble'] };
    const st = trophyRoom([row], { trophy_emblems: 1 });
    assert.equal(casePut(st, row, 'trophy_emblems').msg, OLD_STORAGE_TEXT.caseFull);
  });

  it('its trophies survive the house load, and stand where placeTrophies stood them', () => {
    const decor = normalizeHomeDecorState({ placed: [{ id: 3, classTsid: 'bag_trophycase_fancy', x: 300, y: 400, trophies: [null, 'trophy_gem', 'apple'] }] });
    assert.deepEqual(decor.placed[0].trophies, [null, 'trophy_gem', null, null, null], 'only trophies, always five');
    assert.deepEqual(normalizeCaseTrophies('bag_trophycase_fancy', null), [null, null, null, null, null]);
    // LocationItemstackView.as 374-375: x = slot*50 - width/2 + 50 - 9, foot 7 px into the top.
    assert.deepEqual(caseTrophySpot(287, 0), { dx: -102, footBelowTop: 7 }, 'Math.round(-102.5)');
    assert.equal(caseTrophySpot(287, 4).dx - caseTrophySpot(287, 0).dx, 4 * CASE_ICON);
  });
});

describe('the old Storage Display Box (items/bag_sdb.js)', () => {
  it('shows and keeps one kind, with remove and deposit only: no selling', () => {
    assert.ok(isSdbClass('bag_sdb'));
    assert.equal(furnitureDef('bag_sdb').slot, 'wall');
    const st = createHomeDecorState({});
    st.placed.length = 0;
    st.placed.push({ id: 5, classTsid: 'bag_sdb', x: 300, y: 400 });
    const inv = { apple: 4 };
    assert.equal(displayDeposit(st, inv, 5, 'apple', 3).ok, true);
    const box = { ...st.placed[0], price: 9, selling: true };
    assert.equal(sdbSelling(box), false);
    assert.deepEqual(sdbVerbs(box, { owner: true }).map((v) => v.id), ['sdb_remove', 'sdb_deposit']);
    assert.deepEqual(sdbVerbs(box, { owner: false }), [], 'a visitor buys nothing from it');
    const decor = normalizeHomeDecorState({ placed: [box] });
    assert.deepEqual([decor.placed[0].display, decor.placed[0].price, decor.placed[0].selling], [{ classTsid: 'apple', count: 3 }, undefined, undefined]);
    assert.equal(storagePickupLock(decor.placed[0]), STORAGE_TEXT.emptySdb);
  });

  it('the 2012 box still sells', () => {
    const verbs = sdbVerbs({ classTsid: 'bag_furniture_sdb', display: { classTsid: 'apple', count: 2 } }, { owner: true }).map((v) => v.id);
    assert.ok(verbs.includes('sdb_set_price') && verbs.includes('sdb_collect'));
  });
});

describe('the Moving Box (bag_moving_box.js, inc_pols.js pack_moving_boxes)', () => {
  it('packs a place: things as they are, animals as their eggs, a cabinet and its contents, trophies to storage', () => {
    const { boxes, trophies } = packMovingBox({
      where: '1105 Marylpole Mount Quarter',
      stacks: [{ classTsid: 'apple', count: 5 }, { classTsid: 'pick', count: 1, points: [40] }],
      pieces: [
        { classTsid: 'bag_cabinet_ok_2_3', contents: [{ classTsid: 'plank', count: 2 }, null] },
        { classTsid: 'bag_sdb', display: { classTsid: 'cherry', count: 9 } },
        { classTsid: 'bag_trophycase_ok', trophies: ['trophy_gem', null] },
      ],
      animals: [{ classTsid: 'npc_piggy' }, { classTsid: 'npc_chicken' }, { classTsid: 'npc_fox' }],
    });
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].label, 'Moving Box from 1105 Marylpole Mount Quarter');
    assert.deepEqual(boxes[0].items.map((s) => `${s.classTsid}:${s.count}`), ['apple:5', 'pick:1', 'piggy_egg:1', 'chicken_egg:1', 'plank:2', 'cherry:9']);
    assert.deepEqual(boxes[0].items[1].points, [40]);
    assert.deepEqual(boxes[0].furniture, { bag_cabinet_ok_2_3: 1, bag_sdb: 1, bag_trophycase_ok: 1 });
    assert.deepEqual(trophies, { trophy_gem: 1 });
    assert.deepEqual(packMovingBox({}).boxes, [], 'an empty place packs no box');
  });

  it('a box holds 1000 stacks and the next takes the rest', () => {
    const stacks = Array.from({ length: MOVING_BOX_CAPACITY + 3 }, (_, i) => ({ classTsid: 'apple', count: i + 1 }));
    const { boxes } = packMovingBox({ stacks });
    assert.deepEqual(boxes.map((b) => b.items.length), [1000, 3]);
  });

  it('comes down 200 px left of the arrival, unpacks across a range kept off the walls', () => {
    assert.deepEqual(movingBoxSpots(1000, 3), [800, 600, 400]);
    const box = { items: Array.from({ length: 40 }, () => ({ classTsid: 'apple', count: 1 })) };
    // range = max(min(200 * 40 / 10, 600), 200) = 600; near the right wall the centre moves in.
    const spots = unpackSpots(box, { x: 1900, l: 0, r: 2000, rand: () => 1 - 1e-9 });
    assert.ok(spots.every((s) => s.x <= 2000 - 150), 'clear of the right wall');
    const low = unpackSpots({ items: [{ classTsid: 'apple', count: 1 }] }, { x: 1000, l: 0, r: 4000, rand: () => 0 });
    assert.equal(low[0].x, 800, 'one stack: the 200 px floor');
  });

  it('a saved box keeps what it holds, and an empty one is dropped', () => {
    assert.equal(normalizeMovingBox({ items: [], furniture: {} }), null);
    const b = normalizeMovingBox({ id: 'mb1', label: 'Moving Box', items: [{ classTsid: 'apple', count: 2 }, { classTsid: '', count: 3 }], furniture: { bag_sdb: 1 }, x: 400.4 });
    assert.deepEqual(b, { id: 'mb1', label: 'Moving Box', items: [{ classTsid: 'apple', count: 2 }], furniture: { bag_sdb: 1 }, x: 400 });
  });

  it("the site's ledger counts what a packed box holds (LedgerMath::holdings)", { skip: skipPhp }, () => {
    const state = (boxed) => ({
      inventory: boxed ? {} : { apple: 4, plank: 2 },
      player: { currants: 0 },
      systems: { features: boxed ? { 'moving-box': { boxes: [{ id: 'mb1', items: [{ classTsid: 'apple', count: 4 }, { classTsid: 'plank', count: 2 }], furniture: {} }] } } : {} },
    });
    const run = (boxed) => {
      const entries = JSON.stringify({ playerState: JSON.stringify(state(boxed)) });
      const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`;
      return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    };
    assert.deepEqual(run(true).items, run(false).items, 'packing is a move, not a loss and a later gain');
    assert.equal(run(true).items.apple, 4);
  });
});

/* ------------------------------------------------------------------ */
/* Homesteader and the furnishings a first claim brings                */
/* ------------------------------------------------------------------ */

const block = JSON.parse(readFileSync(join(root, 'public/assets/streets/GQRMM1100BLOCK1.json'), 'utf8'));
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine({ mode = 'solo', owned = true, client = null } = {}) {
  const targets = new Set();
  const badges = new Set();
  const decor = { storage: {} };
  const log = { toasts: [], activity: [], badges: [], data: {} };
  const engine = {
    log,
    decor,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: block.tsid,
    street: block,
    pc: { name: 'Ur', currants: 100000 }, // enough for a lot (2026-11-30: lots cost currants)
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity: (t) => log.activity.push(t),
    homeOwned: () => owned,
    homeContext: () => ({ owned, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: () => Promise.resolve(true),
    grantAchievement(id) {
      if (badges.has(id)) return false;
      badges.add(id);
      log.badges.push(id);
      return true;
    },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      // homes-feature homeFurnish(quarterId, engine): into this house's furniture storage.
      if (hook === 'homeFurnish') return grantFurnishings(decor, args[0]);
      return null;
    },
  };
  return engine;
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

describe('Homesteader on a first claim (achievements/homesteader.js), with the house\'s furnishings', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('every quarter names a trophy case and a cabinet its houses came with', () => {
    for (const q of QUARTERS) {
      const [kase, cab] = HOUSE_FURNISHINGS[q.id] || [];
      assert.ok(OLD_TROPHY_CASES[kase] && OLD_CABINETS[cab], q.id);
    }
    // The wiki's table: apartments and tree houses had an 18-slot cabinet.
    assert.equal(cabinetDef(HOUSE_FURNISHINGS.SD[1]).capacity, 18);
    assert.equal(cabinetDef(HOUSE_FURNISHINGS.ME[1]).capacity, 18);
  });

  it('solo: the first claim grants Homesteader and the furnishings, once', () => {
    const engine = fakeEngine();
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    quarterFeature.runVerb(lotTarget(engine, 1135), 'quarter_claim', engine);
    assert.deepEqual(engine.log.badges, [HOMESTEADER]);
    assert.deepEqual(engine.decor.storage, { bag_trophycase_ok: 1, bag_cabinet_ok_3_3: 1 });
    assert.equal(engine.log.activity.at(-1), furnishedText(['bag_trophycase_ok', 'bag_cabinet_ok_3_3']));
    assert.match(engine.log.activity.at(-1), /came with an Ok Trophy Case and an OK 3x6 Cabinet\./);
    // Give it up and claim again: no second badge, no second set.
    quarterFeature.runVerb(lotTarget(engine, 1135), 'quarter_release', engine);
    quarterFeature.runVerb(lotTarget(engine, 1145), 'quarter_claim', engine);
    assert.deepEqual(engine.log.badges, [HOMESTEADER]);
    assert.deepEqual(engine.decor.storage, { bag_trophycase_ok: 1, bag_cabinet_ok_3_3: 1 });
  });

  it('solo: a lot claimed before Homesteader came back gets it on the next street', () => {
    const engine = fakeEngine();
    quarterFeature.restore({ street: block.tsid, lot: 1105 }, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.deepEqual(engine.log.badges, [HOMESTEADER]);
  });

  it('online: only when the server says the claim settled', () => {
    const handlers = {};
    const client = { state: 'online', me: { id: 9 }, sent: [], on(k, fn) { (handlers[k] ||= []).push(fn); return () => {}; }, send(k, p = {}) { this.sent.push({ t: k, ...p }); return true; } };
    const engine = fakeEngine({ mode: 'multiplayer', client });
    globalThis.document = { baseURI: 'https://example.test/play/online/' };
    try {
      quarterFeature.restore(undefined, engine);
      _quarterAnswered(block.tsid); // the site has answered who owns the block (#1031 ownersPending)
      quarterFeature.onStreetEnter(block, engine);
      quarterFeature.runVerb(lotTarget(engine, 1155), 'quarter_claim', engine);
      assert.deepEqual(engine.log.badges, [], 'asked, not yet settled');
      for (const fn of handlers['msg:quarter_claimed'] || []) fn({ t: 'quarter_claimed', lot: 1155, status: 'refused', why: 'taken', text: 'taken' });
      assert.deepEqual(engine.log.badges, [], 'a refusal grants nothing');
      quarterFeature.runVerb(lotTarget(engine, 1165), 'quarter_claim', engine);
      for (const fn of handlers['msg:quarter_claimed'] || []) fn({ t: 'quarter_claimed', lot: 1165, status: 'settled' });
      assert.deepEqual(engine.log.badges, [HOMESTEADER]);
      assert.deepEqual(engine.decor.storage, { bag_trophycase_ok: 1, bag_cabinet_ok_3_3: 1 });
    } finally {
      delete globalThis.document;
    }
  });

  it('QA &homesteaderdemo=1: a returning holder (a lot held from before) gets the badge and the pieces', () => {
    const engine = fakeEngine();
    engine.param = (k) => (k === 'homesteaderdemo' ? '1' : null);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter({ tsid: 'RH_HOME_INT' }, engine);
    assert.deepEqual(engine.log.badges, [HOMESTEADER]);
    assert.deepEqual(engine.decor.storage, { bag_trophycase_ok: 1, bag_cabinet_ok_3_3: 1 });
  });

  it('no home, no claim, no badge', () => {
    const engine = fakeEngine({ owned: false });
    quarterFeature.restore({ street: block.tsid, lot: 1105 }, engine);
    quarterFeature.onStreetEnter(block, engine);
    assert.deepEqual(engine.log.badges, []);
  });

  it('the decor rows say where each piece came from', () => {
    for (const [cls, def] of Object.entries(OLD_STORAGE_DECOR)) {
      // #960: the made Trophy Case is ours (js/trophy-case-styles.js), drawn as the Ok case.
      if (cls === 'bag_trophycase_made') assert.match(def.source, /^ours \(#960\).*items\/bag_trophycase_ok\.js/, cls);
      else assert.match(def.source, new RegExp(`items/${cls}\\.js`), cls);
    }
  });
});
