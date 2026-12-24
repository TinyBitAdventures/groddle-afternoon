/**
 * Moving house (js/home-move.js; Austin 2026-12-21): "a way for them to safely move their house and keep
 * everything intact, assuming the new place matches the old place."
 *
 * What is held here: a move leaves the home's save the same to the letter (every piece, cabinet, wall and
 * plant), solo and online, for each kind; it costs what selling and buying would; it is refused, with
 * nothing changed, between homes of different shapes; and at the site (a real database) the address, the
 * currants, the sign, the keys and a repeated ask all come out right.
 *
 * Run: node --test tests/home-move.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeSprite extends Display { constructor() { super(); this.visible = true; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const pixiBefore = globalThis.PIXI;
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
// The deco manifest and block streets the doors are drawn from (street-render.js, street-loader.js), from disk.
// Online the site's routes (groddle/v1/...) answer from `site` when a test sets it (minn-account-core fetches them).
let site = null;
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (site && String(url).includes('/groddle/v1/')) {
    const data = await site(String(url), init.method || 'GET', init.body ? JSON.parse(init.body) : null);
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => data, text: async () => JSON.stringify(data) };
  }
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

const { MOVING_FEE, homeShape, moveCost, moveText, moveWhy, movedTreeStyle } = await import('../public/js/home-move.js?v=f9257f04');
const { QUARTER_TSID } = await import('../public/js/quarter.js?v=b53308d9');
const { quarterFeature, _quarterState, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=8f150ce5');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=d6b33cd4');
const { TREEHOUSE_BLOCKS } = await import('../public/js/treehouse.js?v=16600f17');
const { treehouseFeature, resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=51e7b443');
const { LISTING_DAY_MS, LISTING_EPOCH_MS, listingDay } = await import('../public/js/treehouse-listing.js?v=6bfae890');
const { GAME_DAY_MS } = await import('../public/js/game-day.js?v=6b6d7d80');
const mb = await import('../public/js/features/moving-box-feature.js?v=1787f476');
const { createDroppedItemState } = await import('../public/js/world-items.js?v=79bac825');

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const streetJson = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const settle = () => new Promise((r) => setTimeout(r, 0));

/** The game's clock, held still (a game day is GAME_DAY_MS of it). */
const realNow = Date.now;
const T0 = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
let clock = T0;

before(() => { Date.now = () => clock; });
after(() => {
  Date.now = realNow;
  globalThis.PIXI = pixiBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

/**
 * One solo page for every feature here: the street's doors (quarter-feature, treehouse-feature), the
 * home's rooms (homes-feature), the Moving Box; dialogues say yes (Sell, Buy).
 */
function pageOn(tsid) {
  const s = streetJson(tsid);
  const decoViews = new Map();
  for (const d of (s.layers || []).flatMap((l) => l.decos || [])) {
    if (!/^(apt_|lot_|quarter)/.test(String(d.id || ''))) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const slots = new Map();
  const log = { toasts: [], data: {} };
  const base = {
    log, targets, decoViews, mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), street: s,
    pc: { name: 'Ur', currants: 100000, level: 60, imagination: 1_000_000 },
    me: -1,
    inv: {},
    learnedSkills: [],
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    droppedItems: createDroppedItemState(),
    droppedItemsChanged() {},
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {}, updateHud() {}, playSound() {}, floatText() {}, refreshHomeScene() {}, refreshPack() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeOwned: () => true,
    // Homesteader is had already (quarter-feature settleHomestead gives a first home's furnishings once).
    grantAchievement: () => false,
    homeTravel: () => Promise.resolve(true),
    enter() {},
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    streetSlot: (id, t) => {
      const k = `${id}:${t}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    // What a feature asks the others (game.js features.query): the Moving Box, and homes-feature's hooks.
    query(hook, ...args) {
      if (hook === 'movingBoxPack') return mb.movingBoxFeature.movingBoxPack(args[0], page);
      if (typeof homesFeature[hook] === 'function') return homesFeature[hook](...args);
      return null;
    },
    scriptedDialogue(o) { o.onComplete(); },
  };
  // Anything else the features ask of the page answers as a no-op (never as a promise: no `then`).
  const page = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || k === 'then' ? undefined : chain) });
  return page;
}

const lotTarget = (page, lot) => [...page.targets].find((t) => t.quarterLot === lot);
const treeDoor = (page, lot) => [...page.targets].find((t) => t.classId === 'treehouse_door' && t.state.lot === lot);

/** A room's arrangement, ids aside: each piece's place, facing, depth, and what it stands on (by class). */
function arrangement(room) {
  const byId = new Map((room?.placed || []).map((r) => [r.id, r]));
  return (room?.placed || [])
    .map((r) => ({ classTsid: r.classTsid, slot: r.slot, x: r.x, y: r.y, facingRight: r.facingRight, z: r.z, plat: r.plat || null, on: r.on ? byId.get(r.on)?.classTsid || '?' : null }))
    .sort((a, b) => a.classTsid.localeCompare(b.classTsid) || a.x - b.x);
}

/** Every piece of `cls` the player has: in the Furniture tab and set out in any room. */
function owned(cls) {
  const st = homesFeature._state();
  const rooms = [st.houseDecor, ...(st.floors?.upper || []), ...st.towerDecor, st.aptDecor, st.treeDecor].filter(Boolean);
  return (Number(st.houseDecor.storage?.[cls]) || 0) + rooms.reduce((n, r) => n + r.placed.filter((p) => p.classTsid === cls).length, 0);
}

beforeEach(() => {
  clock = T0;
  site = null;
  _resetQuarter();
  resetTreehouseForTests();
  mb._resetMovingBox();
  homesFeature.restore({}, pageOn(GT2));
});

/** The home's whole save as text, so nothing in it can change unseen. */
const homeSave = () => JSON.stringify(homesFeature.save());
const verb = (page, feature, target, start) => feature.verbsFor(target, page).find((v) => v.id.startsWith(start));

const ROOM = {
  placed: [
    { id: 1, classTsid: 'bag_cabinet_crap_3_3', x: 300, z: 6, contents: [{ classTsid: 'cherry', count: 3 }] },
    { id: 2, classTsid: 'furniture_chair', x: 520, facingRight: false, z: 3 },
    { id: 3, classTsid: 'furniture_walllamp', x: 660, y: 300, z: 1 },
    { id: 5, classTsid: 'furniture_table', x: 1000, z: 4 },
    { id: 6, classTsid: 'furniture_tablelamp', x: 1000, z: 5, on: 5 },
  ],
  nextId: 7,
  wall: 'color_brick',
  walls: [],
  floor: 'leopard_skin',
  ceiling: 'bacon_ceiling',
  balcony: { items: [{ protoClass: 'proto_patch', rx: 0, cost: 100 }] },
};
const BOG = 'GQF0100000001';

describe('which homes match', () => {
  it('the same rooms: tower to tower, Bottletree to Bottletree, hanging to hanging, any Quarter lot to any other', () => {
    assert.equal(homeShape(GT2, 240), 'apartment-tower');
    assert.equal(homeShape(BOG, 101), 'apartment-bog');
    assert.equal(homeShape(BLOCK, 1125), 'treehouse-hanging');
    assert.equal(homeShape('GTRTS1100BLOCK1', 1105), 'treehouse-ground');
    assert.equal(homeShape(QUARTER_TSID, 1105), homeShape('GQRII1100BLOCK1', 1108));
    assert.equal(moveWhy({ from: { street: GT2, lot: 240, paid: 1500 }, to: { street: BOG, lot: 101, price: 1500 }, currants: 9999 }), 'shape');
    assert.equal(moveWhy({ from: { street: BLOCK, lot: 1125, paid: 0 }, to: { street: 'GTRTS1100BLOCK1', lot: 1105, price: 0 }, currants: 9999 }), 'shape');
  });

  it("every home for sale has a shape, and the site's reading of its street agrees", { skip: (!HAS_SITE && 'no site') || phpSkip() }, async () => {
    const { QUARTER_BLOCKS } = await import('../public/js/quarter.js?v=b53308d9');
    const all = [...QUARTER_BLOCKS, ...TREEHOUSE_BLOCKS].flatMap((b) => streetJson(b.tsid).quarter.lots.map((l) => [b.tsid, l.lot]));
    assert.ok(all.length > 60);
    const php = `require ${JSON.stringify(`${SITE_DIR}/src/Quarter.php`)}; $out = []; foreach (json_decode(stream_get_contents(STDIN), true) as [$s, $l]) { $out[] = Groddle\\Minn\\Quarter::shapeOf(json_decode(file_get_contents(${JSON.stringify(join(root, 'public/assets/streets/'))} . $s . '.json'), true), $l); } echo json_encode($out);`;
    const res = spawnSync(PHP, ['-r', php], { input: JSON.stringify(all), encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    assert.deepEqual(JSON.parse(res.stdout), all.map(([s, l]) => homeShape(s, l)));
  });

  it('costs what selling and buying would and 1,000 for the move (Austin 2026-12-22), and says so', () => {
    assert.equal(MOVING_FEE, 1000);
    assert.equal(moveCost(1500, 1500), 1300);
    assert.equal(moveCost(1600, 3250), 0);
    assert.equal(moveCost(1500, 4000), -700);
    assert.equal(moveCost(4000, 0), 5000);
    assert.equal(moveWhy({ from: { street: GT2, lot: 240, paid: 1500 }, to: { street: GT2, lot: 210, price: 1500 }, currants: 1299 }), 'currants');
    assert.equal(moveWhy({ from: { street: GT2, lot: 240, paid: 1500 }, to: { street: GT2, lot: 210, price: 1500 }, currants: 1300 }), null);
    const text = moveText({ kind: 'apartment', from: '240 <b>', to: '210 Gregarious Towers', price: 1500, paid: 1500 });
    assert.match(text, /costs 1,300 currants: 1,500 for the new place and 1,000 for the move, less 1,200 back/);
    assert.match(moveText({ kind: 'lot', from: 'a', to: 'b', price: 4000, paid: 0 }), /costs 5,000 currants: 4,000 for the new place and 1,000 for the move\./);
    assert.match(moveText({ kind: 'lot', from: 'a', to: 'b', price: 1500, paid: 4000 }), /get 700 currants back: 3,200 for the old place, less 1,500 for the new one and 1,000 for the move\./);
    assert.doesNotMatch(text, /<b>|[\u2013\u2014]/);
  });
});

describe('solo: the home is the same to the letter, at a new address', () => {
  it('an apartment', () => {
    const page = pageOn(GT2);
    homesFeature.restore({ decor: { storage: { furniture_rug: 1 } }, apartment: structuredClone(ROOM) }, page);
    quarterFeature.restore({ apartment: { street: GT2, lot: 240, paid: 1500, showName: false } }, page);
    quarterFeature.onStreetEnter(page.street, page);
    const was = homeSave();
    assert.equal(JSON.parse(was).apartment.placed.length, 5);
    const asked = [];
    page.scriptedDialogue = (o) => { asked.push(o); o.onComplete(); };
    const v = verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move');
    assert.deepEqual([v.label, v.enabled], ['Move here', true]);
    quarterFeature.runVerb(lotTarget(page, 210), v.id, page);
    assert.match(asked[0].beats[0].text, /^Move from 240 Gregarious Towers to 210 Gregarious Towers\?/);
    assert.equal(homeSave(), was, 'nothing in the home moved');
    assert.deepEqual(_quarterState().slice.apartment, { ..._quarterState().slice.apartment, street: GT2, lot: 210, paid: 1500 });
    assert.equal(quarterFeature.save().apartment.showName, false, 'its plaque as it was');
    assert.equal(page.pc.currants, 100000 - 1300);
    assert.ok(verb(page, quarterFeature, lotTarget(page, 240), 'quarter_claim'), 'the old door is for sale again');
  });

  it('a Quarter lot: the sign, its name and your house pick go along', () => {
    const page = pageOn(QUARTER_TSID);
    homesFeature.restore({}, page);
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105, paid: 1000, showName: false, name: 'Mossy Corner', homeHouse: true }, page);
    quarterFeature.onStreetEnter(page.street, page);
    const was = homeSave();
    quarterFeature.runVerb(lotTarget(page, 1115), verb(page, quarterFeature, lotTarget(page, 1115), 'quarter_move').id, page);
    const saved = quarterFeature.save();
    assert.deepEqual([_quarterState().slice.lot.lot, saved.showName, saved.name, saved.homeHouse], [1115, false, 'Mossy Corner', true]);
    assert.equal(homeSave(), was);
  });

  it('a treehouse: its room, yard, hidden name and the look it had', async () => {
    const page = pageOn(BLOCK);
    homesFeature.restore({ treehouse: { ...structuredClone(ROOM), balcony: undefined, wall: 'grey_brick', yard: { items: [{ protoClass: 'proto_patch', rx: 0, cost: 100 }] } } }, page);
    treehouseFeature.init(page);
    treehouseFeature.restore({ v: 2, held: { street: BLOCK, lot: 1105, paid: 2000, day: listingDay(T0) - 1, showName: false } }, page);
    treehouseFeature.onStreetEnter(page.street, page);
    await settle();
    const was = homeSave();
    const v = verb(page, treehouseFeature, treeDoor(page, 1115), 'treehouse_move');
    assert.equal(v.enabled, true, v.reason);
    treehouseFeature.runVerb(treeDoor(page, 1115), v.id, page);
    const held = treehouseFeature.treehouseHeld(page);
    assert.deepEqual([held.lot, held.showName, held.style], [1115, false, 'gf01'], 'drawn as the treehouse it was');
    assert.equal(homeSave(), was);
    assert.equal(page.pc.currants, 100000 - 1400);
    assert.equal(movedTreeStyle({ street: BLOCK, lot: 1115 }, { street: BLOCK, lot: 1105 }, 'gf01'), '');
  });

  it('a different shape or too few currants: greyed with the reason, and nothing changes if asked anyway', () => {
    const page = pageOn(BOG);
    homesFeature.restore({ apartment: structuredClone(ROOM) }, page);
    quarterFeature.restore({ apartment: { street: GT2, lot: 240, paid: 1500 } }, page);
    quarterFeature.onStreetEnter(page.street, page);
    const was = homeSave();
    const v = verb(page, quarterFeature, lotTarget(page, 101), 'quarter_move');
    assert.equal(v.enabled, false);
    assert.match(v.reason, /different shape/);
    quarterFeature.runVerb(lotTarget(page, 101), v.id, page);
    assert.deepEqual([_quarterState().slice.apartment.lot, page.pc.currants, homeSave()], [240, 100000, was]);
  });

  it('a Bottletree apartment keeps the layout its old number gave it', () => {
    const page = pageOn(BOG);
    homesFeature.restore({ apartment: { ...structuredClone(ROOM), balcony: undefined } }, page);
    quarterFeature.restore({ apartment: { street: BOG, lot: 101, paid: 1500 } }, page);
    quarterFeature.onStreetEnter(page.street, page);
    const before = arrangement(homesFeature._state().aptDecor);
    quarterFeature.runVerb(lotTarget(page, 102), verb(page, quarterFeature, lotTarget(page, 102), 'quarter_move').id, page);
    const after = homesFeature._state().aptDecor;
    assert.ok(after.bogLayout, 'written down');
    assert.deepEqual(arrangement(after), before);
    assert.equal(_quarterState().slice.apartment.lot, 102);
  });

  it('with no home of the kind there is nothing to move', () => {
    const page = pageOn(GT2);
    quarterFeature.restore({ lot: { street: QUARTER_TSID, lot: 1105, paid: 0 } }, page);
    quarterFeature.onStreetEnter(page.street, page);
    assert.equal(verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move'), undefined);
  });
});

describe('online: the site settles it, the home stays the same', () => {
  async function online({ moves = true } = {}) {
    const handlers = {};
    const client = { sent: [], me: { id: 9 }, on(k, fn) { (handlers[k] ||= []).push(fn); return () => {}; }, owed(k, fn) { (handlers[`owed:${k}`] ||= []).push(fn); return () => {}; }, emote() {}, send(t, p = {}) { this.sent.push({ t, ...p }); return true; }, emit(k, m) { for (const fn of handlers[k] || []) fn(m); } };
    const page = pageOn(GT2);
    page.mode = 'multiplayer';
    const homes = page.query;
    const applied = new Set();
    page.query = (hook, ...args) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? !applied.has(args[0]) && Boolean(applied.add(args[0])) : homes.call(page, hook, ...args));
    const at = { lot: 240 };
    site = () => ({ street: GT2, lots: [{ lot: at.lot, owner: { id: 9, name: 'Ur' }, style: 'meadow', showName: true, name: '' }], held: { lot: null, apartment: { street: GT2, lot: at.lot, paid: 1500 } }, holdings: [{ street: GT2, lot: at.lot, kind: 'apartment', paid: 1500, showName: true }], signKinds: ['lot', 'apartment'], ...(moves ? { moves: true } : {}) });
    homesFeature.restore({ apartment: structuredClone(ROOM) }, page);
    quarterFeature.restore(undefined, page);
    quarterFeature.onStreetEnter(page.street, page);
    await new Promise((r) => setTimeout(r, 20));
    return { client, page, at };
  }
  const settled = (op) => ({ t: 'quarter_moved', op, street: GT2, lot: 210, fromStreet: GT2, fromLot: 240, status: 'settled', currants: 1300 });

  it('asks once, moves the currants once, and gives nothing back', async () => {
    const { client, page, at } = await online();
    const was = homeSave();
    quarterFeature.runVerb(lotTarget(page, 210), verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move').id, page);
    assert.deepEqual(client.sent.at(-1), { t: 'quarter_move', lot: 210, fromStreet: GT2, fromLot: 240 });
    assert.equal(page.pc.currants, 100000, 'nothing until the site says so');
    at.lot = 210;
    client.emit('msg:quarter_moved', settled('q-1'));
    client.emit('owed:quarter_moved', settled('q-1'));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(page.pc.currants, 100000 - 1300);
    assert.equal(homeSave(), was);
    assert.equal(quarterFeature.abodeHoldings(page)[0].lot, 210);
  });

  it('refused: says why, and you still hold what you held', async () => {
    const { client, page } = await online();
    const was = homeSave();
    quarterFeature.runVerb(lotTarget(page, 210), verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move').id, page);
    client.emit('msg:quarter_moved', { t: 'quarter_moved', op: '', lot: 210, status: 'refused', why: 'taken', text: 'Someone else has just claimed that lot.' });
    await new Promise((r) => setTimeout(r, 20));
    assert.match(page.log.toasts.at(-1), /just claimed/);
    assert.deepEqual([page.pc.currants, homeSave(), quarterFeature.abodeHoldings(page)[0].lot], [100000, was, 240]);
    assert.equal(verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move').enabled, true, 'and may ask again');
  });

  it('a site that has no move yet: no verb', async () => {
    const { page } = await online({ moves: false });
    assert.equal(verb(page, quarterFeature, lotTarget(page, 210), 'quarter_move'), undefined);
  });
});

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
const skipDb = (!HAS_SITE && 'no site')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');


describe('the site (Quarter::move, a real database)', { skip: skipDb }, () => {
  const lots = (...rows) => rows.map(([lot, extra]) => ({ lot, x: lot, y: 0, sprite: 'door', ...extra }));
  const STREETS = {
    GQRTEST1100BLK1: { style: 'quarter', price: 4000, lots: lots([1105], [1115], [1125]) },
    GAPTTEST000FLR1: { style: 'apartment', price: 1500, lots: lots([110], [120, { price: 2500 }], [130], [140]) },
    GAPTTEST000FLR2: { style: 'apartment', price: 1500, soon: true, lots: lots([210]) },
    GQFTEST00000001: { style: 'apartment', price: 1500, single: true, lots: lots([101]) },
    GQFTEST00000002: { style: 'apartment', price: 1500, single: true, lots: lots([105]) },
    GTRDW1100BLOCK1: { style: 'treehouse', price: 2000, lots: lots([1105, { style: 'gf01' }], [1115, { style: 'gf02' }], [1125, { style: 'gf01' }]) },
    GTRTS1100BLOCK1: { style: 'treehouse', price: 2000, lots: lots([1105, { style: 'gf07' }]) },
  };
  let tmp;
  let out;
  before(() => {
    tmp = mkdtempSync(join(tmpdir(), 'groddle-move-'));
    mkdirSync(join(tmp, 'assets/streets'), { recursive: true });
    for (const [tsid, quarter] of Object.entries(STREETS)) writeFileSync(join(tmp, 'assets/streets', `${tsid}.json`), JSON.stringify({ label: tsid, quarter }));
    const res = spawnSync(PHP, [...phpArgs, join(import.meta.dirname, 'fixtures/quarter/home-move.php'), engineDir, SITE_DIR, tmp, db.host, db.user, db.pass], { encoding: 'utf8' });
    if (res.status !== 0) throw new Error(`fixture failed: ${res.stdout}\n${res.stderr}`);
    out = JSON.parse(res.stdout);
  });
  after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

  it('one row changes address and price; the sign, the keys and its place in line stay; the currants move once', () => {
    assert.deepEqual([out.apt.status, out.apt.currants, out.aptSpent], ['settled', 2300, 2300]);
    assert.equal(out.aptAfter.length, 1);
    assert.deepEqual(out.aptAfter[0], { ...out.aptBefore[0], lot: 120, paid: 2500 });
    assert.ok(out.aptKey, 'the key still opens it');
    assert.deepEqual([out.aptAgain.status, out.aptAgain.currants, out.aptAgainSpent], ['settled', 2300, 2300], 'asked twice, moved once');
    assert.equal(out.cyBuys110, 'settled', 'the old home is for sale');
    assert.deepEqual([out.cheaper.status, out.cheaper.currants, out.cheaper.spent], ['settled', 500, 500], '2,500 paid brings 2,000: 1,500 and half the 1,000 for the move');
    assert.deepEqual([out.dearer.currants, out.dearer.spent], [-700, -700], 'currants come back');
    assert.equal(out.bog.status, 'settled');
    assert.equal(out.says, true);
  });

  it('every refusal changes nothing', () => {
    for (const [k, why] of Object.entries({ taken: 'taken', notMine: 'none', soldAlready: 'none', noLot: 'lot', soon: 'closed', shape: 'shape', kind: 'shape' })) {
      assert.deepEqual([out[k].http, out[k].why, out[k].spent], [409, why, 0], k);
      assert.ok(out[k].text, k);
    }
    assert.equal(out.samePlace.http, 400);
    assert.deepEqual(out.afterRefusals, out.beforeRefusals);
    assert.deepEqual([out.poor.why, out.poor.spent, out.boStill[0].lot], ['currants', 0, 140]);
  });

  it('a lot keeps its name and house pick, a treehouse its look; no way round makes currants', () => {
    const { lot, show_name: show, lot_name: name, home_house: house } = out.lotAfter[0];
    assert.deepEqual([Number(lot), Number(show), name, Number(house)], [1115, 0, 'Mossy Corner', 1]);
    assert.equal(out.lot.spent, 1800);
    assert.equal(out.fromFree.spent, 5000);
    assert.equal(out.treeAfter[0].tree_style, 'gf01');
    assert.equal(out.treeHomeAfter[0].tree_style, '');
    assert.equal(out.treeGround.why, 'shape');
    assert.equal(out.thereAndBack, 2800);
  });
});
