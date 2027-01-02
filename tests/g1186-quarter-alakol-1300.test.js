/**
 * G1186, Isalan Interval Quarter's 1300 block (Austin 2026-12-08: "Yes I'd like another block added to Isalan
 * Interval Quarter for the next release (7 new properties)."). As the 1200 block (tests/g1186-quarter-alakol-1200.test.js),
 * it is the 1100 block's own composition of Isalan Interval (CC0) again, 6000 px as it is, for seven lots of Tiny
 * Speck's Alakol houses (pol_ext_alakol, CC0) at the 1200 block's places, in another order (inventions
 * alakol-quarter-1300-block). Every block's signpost is the way to each of the quarter's other blocks
 * (locations/quarter.js set_quarter_signposts 58-87): the 1100 and 1200 blocks' signposts gain an arm to the
 * 1300 block, and the 1300 block's leads back to Isalan Interval and to both. Nothing on the 1100 or 1200 block
 * moves for the people who live there: their lots, houses, floors and signposts stand where they stood.
 * Browser part (solo, 1280 x 800): walk 1100 -> 1300 -> 1200 -> 1300 by the signposts' number keys, landing
 * on the floor each time, and buy a lot on the 1300 block by its verb.
 * Run: node --test tests/g1186-quarter-alakol-1300.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ALAKOL_HOUSES,
  QUARTERS,
  QUARTER_BLOCKS,
  QUARTER_BLOCK_SIGN_ID,
  QUARTER_PARENT_SIGN_ID,
  QUARTER_TEXT,
  blockChoice,
  blockLabel,
  blockLots,
  composeBlockBase,
  judgeClaim,
  lotHouseOf,
  lotName,
  quarterInfo,
  quarterOfStreet,
  quarterStreet,
} from '../public/js/quarter.js?v=ad7593a3';
import { HOUSE_STYLE_IDS, houseLot } from '../public/js/home-house.js?v=836c4cca';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=e9759562';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import { closedForEveryone, freeWays, openWorld } from '../public/js/open-roads.js?v=47e24943';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=b2573d6b';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=45874bb2';
import { quartersData } from '../tools/build-realtime-quarters.mjs';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';
import { Display, fakePixi } from './fake-scene.js';

import { buildQuarter } from '../tools/quarter-streets.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const street = (tsid) => readJson(`public/assets/streets/${tsid}.json`);

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const ISALAN = 'GCR137T2HK123RR';
const B1 = 'GQRII1100BLOCK1';
const B2 = 'GQRII1200BLOCK1';
const B3 = 'GQRII1300BLOCK1';
const II = QUARTERS.find((q) => q.id === 'II');
const BLOCK1 = II.blocks.find((b) => b.tsid === B1);
const BLOCK2 = II.blocks.find((b) => b.tsid === B2);
const BLOCK3 = II.blocks.find((b) => b.tsid === B3);
const parent = street(ISALAN);
const block1 = street(B1);
const block2 = street(B2);
const block3 = street(B3);
const LOTS = [1310, 1323, 1335, 1352, 1365, 1377, 1390];
const same = (a, b) => String(a).slice(1) === String(b).slice(1);
const signTo = (s, tsid) => s.signposts.find((p) => p.connects.some((c) => same(c.tsid, tsid)));
const armTo = (s, tsid) => signTo(s, tsid).connects.find((c) => same(c.tsid, tsid));
// A connect's arrive is the target's screen space; back to its world space.
const world = (s, at) => ({ x: at.x + s.bounds.l, y: at.y + s.bounds.t });

// Where the 1100 and 1200 blocks' lots and posts stood before the 1300 block (v0.100.0, 2026-12-08).
const KEPT = {
  [B1]: { sign: -444, lots: [[1108, -2520, 'door_asset_alakol_1'], [1122, -1680, 'door_asset_alakol_4'], [1134, -960, 'door_asset_alakol_3'], [1151, 60, 'door_asset_alakol_2'], [1164, 840, 'door_asset_alakol_5'], [1179, 1740, 'door_asset_alakol_1'], [1191, 2460, 'door_asset_alakol_5']] },
  [B2]: { sign: -378, lots: [[1210, -2394, 'door_asset_alakol_3'], [1223, -1638, 'door_asset_alakol_1'], [1235, -882, 'door_asset_alakol_4'], [1252, 126, 'door_asset_alakol_2'], [1265, 882, 'door_asset_alakol_5'], [1277, 1638, 'door_asset_alakol_1'], [1290, 2394, 'door_asset_alakol_4']] },
};

describe('Isalan Interval Quarter, 1300 block: one more entry in the quarters list', () => {
  it('its tsid, grid cell, Glitch\'s name and seven lots numbered by their place along the block', () => {
    assert.ok(BLOCK3, 'QUARTERS has the 1300 block');
    assert.deepEqual([BLOCK3.quarter, BLOCK3.x, BLOCK3.y], ['II', 1, 3]);
    assert.deepEqual(II.blocks.map((b) => b.tsid), [B1, B2, B3, 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']);
    assert.ok(QUARTER_BLOCKS.includes(BLOCK3));
    assert.equal(block3.label, 'Isalan Interval Quarter, 1300 block');
    assert.equal(blockLabel(II.name, 1, 3), block3.label);
    assert.deepEqual(block3.quarter.lots.map((l) => l.lot), LOTS);
    assert.deepEqual(blockLots(BLOCK3), LOTS);
    for (const [i, l] of block3.quarter.lots.entries()) {
      const along = Math.round(((l.x - block3.bounds.l) / (block3.bounds.r - block3.bounds.l)) * 100);
      assert.equal(along, BLOCK3.nums[i], `${l.lot} stands ${along} hundredths along`);
    }
    assert.deepEqual([block3.hubId, block3.hubName], ['76', 'Alakol']);
    assert.equal(quarterOfStreet(`L${B3.slice(1)}`), II);
    assert.equal(lotName(1335, B3), '1335 Isalan Interval Quarter');
    assert.deepEqual(quarterInfo(II), { style: 'normal', label: 'Isalan Interval Quarter', cols: 1, rows: 5 });
    assert.deepEqual(block3.quarter.block, { x: 1, y: 3 });
    const index = readJson('public/assets/streets/index.json').streets;
    assert.deepEqual([index[B3].label, index[B3].hubId, index[B3].file], [block3.label, '76', `assets/streets/${B3}.json`]);
  });

  it('at the normal Quarter price (one price per quarter), and each lot\'s house is its Alakol deco', () => {
    assert.equal(block3.quarter.price, 4000);
    assert.equal(block3.quarter.pol, 'gf01');
    assert.equal(block3.quarter.price, block1.quarter.price);
    for (const l of block3.quarter.lots) assert.equal(lotHouseOf(B3, l.lot), l.sprite);
  });
});

describe('nothing moves on the 1100 and 1200 blocks for the people who live there', () => {
  for (const [tsid, s] of [[B1, block1], [B2, block2]]) {
    it(`${tsid}: its lots, houses, floor and signpost stand where they stood; its board lists the other blocks and out last`, () => {
      assert.deepEqual(s.quarter.lots.map((l) => [l.lot, l.x, l.sprite]), KEPT[tsid].lots);
      assert.ok(s.quarter.lots.every((l) => l.y === -100));
      for (const l of s.quarter.lots) assert.equal(lotHouseOf(tsid, l.lot), l.sprite);
      assert.deepEqual(s.platforms, [{ id: 'plat_quarter_floor', x1: -3000, y1: -100, x2: 3000, y2: -100, pc_perm: -1, item_perm: -1 }]);
      const midPost = s.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
      assert.ok(midPost, `${tsid} keeps its middle signpost`);
      assert.deepEqual([midPost.x, midPost.y], [KEPT[tsid].sign, -100]);
      assert.equal(s.quarter.price, 4000);
      // Austin 2027-01-01: the quarter's board, whose menu is the same at every post.
      assert.deepEqual(midPost.quarter, quarterInfo(II));
      assert.deepEqual(midPost.connects.map((c) => c.label), [tsid === B1 ? '1200 block' : '1100 block', '1300 block', '1400 block', '1500 block', 'Isalan Interval']);
    });
  }
});

describe('the street: the 1100 block\'s composition of Isalan Interval again, laid as the 1200 block (ours)', () => {
  it('is what the builder writes, and names its source', () => {
    assert.deepEqual(buildQuarter(II, { read: (f) => JSON.parse(read(`public/assets/streets/${f}`)) }).rooms[2], block3);
    assert.match(block3.source, /^reconstruction: Isalan Interval Quarter, 1300 block .*composed as the 1100 block is, from Isalan Interval's sky, layers, filters and decos \(GCR137T2HK123RR/);
    assert.match(block3.source, /6000 px wide as it is, with seven Alakol house decos \(pol_ext_alakol, CC0\) as the lots$/);
    assert.match(block3.why.geometry, /the same as the 1100 block/);
    assert.match(block3.why.geometry, /6000 px wide as it is \(ours\)\.$/);
    assert.match(block3.why.otherBlocks, /set_quarter_signposts.*1100 block, Isalan Interval Quarter, 1200 block/);
    const reg = readJson('tools/inventions/inventions.json').entries.find((e) => e.id === 'alakol-quarter-1300-block');
    assert.ok(reg?.where.some((w) => w.file === `public/assets/streets/${B3}.json`), 'inventions alakol-quarter-1300-block');
  });

  it('Isalan Interval\'s sky and layers, the same pieces left out as on the other blocks, 6000 px on one flat floor', () => {
    assert.deepEqual(BLOCK3.compose.drop, BLOCK1.compose.drop);
    assert.deepEqual(BLOCK3.compose.dropIn, BLOCK1.compose.dropIn);
    assert.equal(BLOCK3.compose.base, BLOCK1.compose.base);
    assert.deepEqual(block3.gradient, parent.gradient);
    assert.deepEqual(block3.layers.map((l) => [l.name, l.z, l.filters]), block1.layers.map((l) => [l.name, l.z, l.filters]));
    assert.deepEqual(block3.bounds, { l: -3000, r: 3000, t: parent.bounds.t, b: parent.bounds.b });
    assert.deepEqual(block3.platforms, [{ id: 'plat_quarter_floor', x1: -3000, y1: -100, x2: 3000, y2: -100, pc_perm: -1, item_perm: -1 }]);
    const houses = new Set(Object.keys(ALAKOL_HOUSES));
    const art = (s) => s.layers.map((l) => [l.name, l.w, (l.decos || []).filter((d) => !houses.has(d.sprite)).length]);
    assert.deepEqual(art(block3), art(block1));
  });

  it('seven lots at the 1200 block\'s places, all five Alakol houses in an order of its own, For Sale signs, never two large ones side by side, an owner\'s house fitting between any two', () => {
    const lots = block3.quarter.lots;
    assert.deepEqual(lots.map((l) => l.x), block2.quarter.lots.map((l) => l.x));
    assert.deepEqual(new Set(lots.map((l) => l.sprite)), new Set(Object.keys(ALAKOL_HOUSES)));
    for (const other of [block1, block2]) assert.notDeepEqual(lots.map((l) => l.sprite), other.quarter.lots.map((l) => l.sprite));
    const manifest = readJson('public/assets/decos/manifest.json');
    let maxL = 0;
    let maxR = 0;
    for (const id of HOUSE_STYLE_IDS) for (const facing of [false, true]) {
      const { bounds } = houseLot(id, null, facing);
      maxL = Math.max(maxL, -bounds.l);
      maxR = Math.max(maxR, bounds.r);
    }
    lots.forEach((lot, i) => {
      assert.equal(lot.y, -100);
      assert.deepEqual([lot.w, lot.h], ALAKOL_HOUSES[lot.sprite]);
      assert.ok(manifest.includes(lot.sprite));
      assert.ok(doorSaleArt(lot.sprite), `${lot.sprite} has its For Sale sign`);
      assert.ok(arrivalInTarget(block3, lot.x, lot.y - 4)?.snapped, `${lot.lot} on the floor`);
      assert.ok(lot.x - lot.w / 2 > block3.bounds.l && lot.x + lot.w / 2 < block3.bounds.r, `${lot.lot} inside the street`);
      if (!i) return;
      const prev = lots[i - 1];
      assert.ok(prev.x + prev.w / 2 < lot.x - lot.w / 2, `${prev.lot} and ${lot.lot} do not touch`);
      assert.ok(lot.x - prev.x >= maxL + maxR, `an owner's house fits between ${prev.lot} and ${lot.lot}`);
      assert.ok(!(prev.sprite === 'door_asset_alakol_1' && lot.sprite === 'door_asset_alakol_1'), 'two large houses side by side');
    });
  });
});

describe('getting there: Isalan Interval\'s QUARTER signpost, and signposts between the three blocks', () => {
  const sign = parent.signposts.find((p) => p.id === QUARTER_PARENT_SIGN_ID);
  const onFloor = (s, at, label) => {
    const w = world(s, at);
    assert.ok(arrivalInTarget(s, w.x, w.y - 4)?.snapped, `${label} lands on the floor`);
    assert.equal(w.y, -100, `${label} lands at the floor's height`);
  };

  it('the QUARTER signpost on Isalan Interval offers all three blocks; the 1300 block\'s button is row 3', () => {
    assert.deepEqual(sign.connects.map((c) => c.label), ['Isalan Interval Quarter, 1100 block', 'Isalan Interval Quarter, 1200 block', 'Isalan Interval Quarter, 1300 block', 'Isalan Interval Quarter, 1400 block', 'Isalan Interval Quarter, 1500 block']);
    assert.deepEqual(sign.quarter, quarterInfo(II));
    const c = sign.connects[2];
    assert.equal(c.tsid, `L${B3.slice(1)}`);
    onFloor(block3, c.arrive, 'Isalan Interval to the 1300 block');
    assert.deepEqual(blockChoice(c), { tsid: B3, label: '1300 block', col: 1, row: 3 });
  });

  it('the 1300 block\'s signpost stands between the third house and the fourth, back to Isalan Interval and to the 1100 and 1200 blocks', () => {
    const post = block3.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
    assert.ok(post, 'middle block signpost');
    assert.deepEqual([post.id, post.x, post.y], [QUARTER_BLOCK_SIGN_ID, -378, -100]);
    assert.deepEqual(post.connects.map((c) => [c.label, c.hub_id]), [['1100 block', '76'], ['1200 block', '76'], ['1400 block', '76'], ['1500 block', '76'], ['Isalan Interval', '76']]);
    const [three, four] = [block3.quarter.lots[2], block3.quarter.lots[3]];
    assert.ok(three.x + three.w / 2 < post.x - 100 && post.x + 100 < four.x - four.w / 2, 'clear of both houses by more than a post');
    const post1 = block1.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
    assert.deepEqual(post.connects.at(-1).arrive, post1.connects.at(-1).arrive, 'out to Isalan Interval beside its QUARTER signpost, as from the other blocks');
  });

  it('each way lands on the floor: a neighbour by its facing end, any other block by its middle signpost', () => {
    const streets = { [B1]: block1, [B2]: block2, [B3]: block3 };
    for (const [from, to] of [[B1, B3], [B2, B3], [B3, B1], [B3, B2]]) {
      const at = armTo(streets[from], to).arrive;
      onFloor(streets[to], at, `${from} to ${to}`);
      const xs = streets[to].signposts.map((p) => p.x).sort((a, b) => a - b);
      const step = Number(to.slice(5, 9)) - Number(from.slice(5, 9));
      const want = step === 100 ? xs[0] + 100 : step === -100 ? xs.at(-1) - 100 : streets[to].signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID).x + 100;
      assert.equal(world(streets[to], at).x, want, `${from} to ${to}: beside its post`);
    }
  });

  it('the road graph and the realtime server\'s street projects join the three blocks', () => {
    const g = readJson('public/assets/content/signpost-graph.json').streets;
    assert.deepEqual([...g[B1]].sort(), [ISALAN, B2, B3, 'GQRII1400BLOCK1', 'GQRII1500BLOCK1'].sort());
    assert.deepEqual([...g[B2]].sort(), [ISALAN, B1, B3, 'GQRII1400BLOCK1', 'GQRII1500BLOCK1'].sort());
    assert.deepEqual([...g[B3]].sort(), [ISALAN, B1, B2, 'GQRII1400BLOCK1', 'GQRII1500BLOCK1'].sort());
    assert.ok(g[ISALAN].includes(B3));
    const arr3 = readJson('public/assets/content/street-arrivals.json')[B3];
    assert.ok(Array.isArray(arr3) && arr3.length >= 2, '1300 block has arrivals from parent and sibling blocks');
    if (HAS_SERVER) {
      const projects = JSON.parse(readFileSync(serverPath('data', 'projects.json'), 'utf8'));
      const adj = Object.values(projects).find((v) => v && typeof v === 'object' && Array.isArray(v[B3]))?.[B3] || projects.adj?.[B3] || projects.streets?.[B3];
      assert.ok(Array.isArray(adj) && [ISALAN, B1, B2].every((x) => adj.includes(x)), 'run node tools/build-realtime-projects.mjs');
    }
  });

  it('reachable on the live world by road, as the other blocks are (Isalan Interval built, job 284)', () => {
    const catalog = readJson('public/assets/content/street-jobs.json');
    const index = readJson('public/assets/streets/index.json');
    const graph = readJson('public/assets/content/signpost-graph.json');
    const rows = Object.fromEntries(readJson('tests/fixtures/quarter/live-built-2026-12-04.json').jobs.map((id) => [id, { doneAt: 1 }]));
    for (const [id, j] of Object.entries(catalog.jobs)) if (j.builtFromStart) rows[id] = { doneAt: 1 };
    const closed = closedForEveryone(catalog, rows, { starters: [index.default] });
    const reach = openWorld(graph, { closed, starter: index.default, free: freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]) });
    assert.ok(reach.has(B3));
    assert.ok(!Object.values(catalog.jobs).some((j) => same(j.street, B3)), 'no street project builds it');
  });
});

/* ------------------------------------------------------------------ */
/* Claims: the game's rules, the server's data                         */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(where) {
  const targets = new Set();
  const log = { toasts: [] };
  return {
    log,
    targets,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: where.tsid,
    street: where,
    pc: { name: 'Ur', currants: 100000 },
    setData() {},
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

describe('lots on the 1300 block are claimable, one lot per player across every block', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('solo: seven For Sale lots; buy 1335 for 4,000 and sell it back for 3,200', () => {
    const engine = fakeEngine(block3);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block3, engine);
    assert.equal(engine.targets.size, 7);
    const t = lotTarget(engine, 1335);
    assert.equal(t.label, '1335 Isalan Interval Quarter');
    assert.equal(t.subtitle, QUARTER_TEXT.forSale);
    quarterFeature.runVerb(t, 'quarter_claim', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.claimed('1335 Isalan Interval Quarter', 4000));
    assert.deepEqual(quarterFeature.save(), { street: B3, lot: 1335, paid: 4000 });
    quarterFeature.runVerb(lotTarget(engine, 1335), 'quarter_release', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.released('1335 Isalan Interval Quarter', 3200));
  });

  it('a lot on the 1100 or 1200 block (or any quarter) refuses one here; none, and the lot is yours', () => {
    const none = new Map();
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1335, mine: { street: B1, lot: 1151 }, street: B3 }), 'have');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1335, mine: { street: B2, lot: 1235 }, street: B3 }), 'have');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1235, mine: null, street: B3, all: LOTS }), 'lot', 'the 1200 block\'s numbers are not here');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1335, mine: null, street: B3, all: LOTS }), null);
  });

  it('the realtime server knows the block and its seven lots (data/quarters.json): its claims and its shared animals', () => {
    const data = quartersData();
    assert.deepEqual(data.streets[B3], { label: 'Isalan Interval Quarter, 1300 block', kind: 'lot', lots: LOTS, parent: 'GCR137T2HK123RR', parentLabel: 'Isalan Interval', quarterLabel: 'Isalan Interval Quarter' });
    assert.deepEqual(data.streets[B2].lots, KEPT[B2].lots.map(([lot]) => lot));
    assert.deepEqual(data.streets[B1].lots, KEPT[B1].lots.map(([lot]) => lot));
    if (HAS_SERVER) assert.equal(readFileSync(serverPath('data', 'quarters.json'), 'utf8'), `${JSON.stringify(data)}\n`, 'run node tools/build-realtime-quarters.mjs');
  });
});

/* ------------------------------------------------------------------ */
/* In the browser: 1100 -> 1300 -> 1200 -> 1300, then a claim         */
/* ------------------------------------------------------------------ */

describe('in the browser (solo, 1280 x 800): walk the blocks and buy a lot on the 1300 block', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'g1186-quarter-alakol-1300', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const snap = () => h.page.evaluate(() => {
    const s = window.groddleQA.snapshot();
    return { tsid: s.street?.tsid || '', player: s.player, signposts: s.signposts };
  });
  // Stand still on the floor of `tsid` (a trip's arrival has landed).
  const landed = (tsid) => h.page.waitForFunction((t) => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street?.tsid === t && s.player.onGround && Math.abs(s.player.vy) < 0.01 && !document.body.classList.contains('is-booting');
  }, tsid, { timeout: 60_000 });
  // Beside the quarter's board: its key opens the menu of ways, and the way to `to` is picked there.
  const takeRoad = async (to) => {
    const s = await snap();
    const near = s.signposts.filter((p) => p.arms.some((a) => same(a.tsid, to))).sort((a, b) => Math.abs(a.x - s.player.x) - Math.abs(b.x - s.player.x))[0];
    assert.ok(near, `a signpost here (${s.tsid}) leads to ${to}: ${JSON.stringify(s.signposts)}`);
    const key = near.arms.find((a) => same(a.tsid, to)).key;
    assert.match(key, /^[1-9]$/);
    await h.page.keyboard.press(key);
    const number = to.match(/(\d{4})BLOCK/)[1];
    await h.page.locator('[role=menu] [role=menuitem]:visible').filter({ hasText: `${number} block` }).first().click();
  };
  // The avatar's world spot (screen space less the street's bounds).
  const at = (s, st) => ({ x: Math.round(s.player.x + st.bounds.l), y: Math.round(s.player.y + st.bounds.t) });

  it('1100 -> 1300 -> 1200 -> 1300 by the signposts, landing on the floor beside the post back; then a lot on the 1300 block bought', { timeout: 300_000 }, async () => {
    const page = h.page;
    const start = armTo(block3, B1).arrive; // beside the 1100 block's signpost
    // openroads=1: Isalan Interval is street project 284; in a fresh world its Quarter is closed with it until built
    // (js/home-quarter-road.js, 2026-12-09), so this walk opens every road, as on live where 284 is built.
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&resetgame=1&homedemo=owned&openroads=1&streetdemo=${B1}&streetx=${start.x}&streety=${start.y - 20}`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 90_000 });
    await landed(B1);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await page.evaluate(() => document.activeElement?.blur?.());

    const streets = { [B1]: block1, [B2]: block2, [B3]: block3 };
    const legs = [[B1, B3, block3], [B3, B2, block2], [B2, B3, block3]];
    for (const [from, to, st] of legs) {
      await takeRoad(to);
      await landed(to);
      const s = await snap();
      const p = at(s, st);
      const want = world(st, armTo(streets[from], to).arrive);
      assert.equal(p.y, -100, `${from} -> ${to}: on the floor (${JSON.stringify(p)})`);
      assert.ok(Math.abs(p.x - want.x) <= 40, `${from} -> ${to}: beside the post back (${p.x} vs ${want.x})`);
      await page.waitForTimeout(800);
    }

    // Buy 1335, the house just left of the 1300 block's signpost, by its verb.
    await page.evaluate(() => window.groddleQA.hudStats({ currants: 10000 }));
    const lot = block3.quarter.lots[2];
    await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [lot.x - block3.bounds.l, lot.y - block3.bounds.t - 20]);
    await landed(B3);
    await page.waitForTimeout(600);
    const menu = await (async () => {
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('e');
        const title = await page.waitForFunction(() => {
          const m = document.getElementById('verb-menu');
          return m && !m.hidden ? document.getElementById('verb-menu-title')?.textContent || 'x' : false;
        }, null, { timeout: 1500 }).then((r) => r.jsonValue(), () => '');
        if (/1335/.test(title)) return title;
        await page.keyboard.press('Escape');
      }
      return '';
    })();
    assert.match(menu, /1335 Isalan Interval Quarter/, 'the lot\'s verbs');
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#verb-menu-list button')].find((el) => /Buy this lot/.test(el.textContent));
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      b.click();
      return true;
    });
    assert.ok(clicked, 'Buy this lot is offered');
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.offsetParent && /^Buy for /.test(b.textContent.trim())), null, { timeout: 5000 });
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.offsetParent && /^Buy for /.test(b.textContent.trim())).click());
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.quarterMine === '1335', null, { timeout: 10_000 });
    const after = await page.evaluate(() => ({ mine: document.querySelector('canvas').dataset.quarterMine, currants: window.groddleQA.hudStats({}).currants }));
    assert.deepEqual(after, { mine: '1335', currants: 6000 });
    await page.screenshot({ path: join(root, 'test-results', 'g1186-quarter-alakol-1300.png') }).catch(() => {});
  });
});
