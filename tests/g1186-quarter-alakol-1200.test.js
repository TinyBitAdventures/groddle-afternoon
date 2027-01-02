/**
 * G1186, Isalan Interval Quarter's 1200 block (Austin 2026-12-07: "Let's open a second block for Isalan
 * Interval Quarter."; seven of the 1100 block's lots sold on live; "Isalan's 1200 block: add 7 more lots": seven lots
 * a block, as the 1100 block has). Glitch's blocks were clones of their
 * quarter's templates, any template on any block (groups/quarter.js add_street 170-183); Alakol's three
 * (inc_data_pols_prod.js alakol_01..03) are lost, so the 1200 block is the 1100 block's own composition
 * of Isalan Interval (CC0) again, 6000 px as it is, for seven lots of Tiny Speck's Alakol houses
 * (pol_ext_alakol, CC0), numbered by their place along the block as the 1100's are (inventions
 * alakol-quarter-1200-block). The two blocks are joined by their signposts (locations/quarter.js
 * set_quarter_signposts 58-87: every signpost on a block was the way to the quarter's other blocks): the
 * 1100 block's signpost gains an arm to the 1200 block, and the 1200 block's, between its third and fourth
 * house as the 1100's stands, leads back to Isalan Interval and to the 1100 block. Glitch's naming, the price and one lot per player across every
 * block hold as on the other blocks.
 * Browser part (solo, 1280 x 800): walk 1100 -> 1200 -> 1100 -> 1200 by the signposts' number keys, landing
 * on the floor each time, and buy a lot on the 1200 block by its verb.
 * Run: node --test tests/g1186-quarter-alakol-1200.test.js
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
} from '../public/js/quarter.js?v=4de23e97';
import { HOUSE_STYLE_IDS, houseLot } from '../public/js/home-house.js?v=836c4cca';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=e9759562';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import { closedForEveryone, freeWays, openWorld } from '../public/js/open-roads.js?v=47e24943';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=b2573d6b';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=911d0710';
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
const II = QUARTERS.find((q) => q.id === 'II');
const BLOCK1 = II.blocks.find((b) => b.tsid === B1);
const BLOCK2 = II.blocks.find((b) => b.tsid === B2);
const parent = street(ISALAN);
const block1 = street(B1);
const block2 = street(B2);
const LOTS = [1210, 1223, 1235, 1252, 1265, 1277, 1290];
const same = (a, b) => String(a).slice(1) === String(b).slice(1);
const signTo = (s, tsid) => s.signposts.find((p) => p.connects.some((c) => same(c.tsid, tsid)));
const armTo = (s, tsid) => signTo(s, tsid).connects.find((c) => same(c.tsid, tsid));
// A connect's arrive is the target's screen space; back to its world space.
const world = (s, at) => ({ x: at.x + s.bounds.l, y: at.y + s.bounds.t });

describe('Isalan Interval Quarter, 1200 block: one more entry in the quarters list', () => {
  it('its tsid, grid cell, Glitch\'s name and seven lots numbered by their place along the block', () => {
    assert.ok(BLOCK2, 'QUARTERS has the 1200 block');
    assert.deepEqual([BLOCK2.quarter, BLOCK2.x, BLOCK2.y], ['II', 1, 2]);
    assert.deepEqual(II.blocks.map((b) => b.tsid), [B1, B2, 'GQRII1300BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']); // + 1300 (2026-12-08) & 1400 (2026-12-28)
    assert.ok(QUARTER_BLOCKS.includes(BLOCK2));
    assert.equal(block2.label, 'Isalan Interval Quarter, 1200 block');
    assert.equal(blockLabel(II.name, 1, 2), block2.label);
    assert.deepEqual(block2.quarter.lots.map((l) => l.lot), LOTS);
    assert.deepEqual(blockLots(BLOCK2), LOTS);
    for (const [i, l] of block2.quarter.lots.entries()) {
      const along = Math.round(((l.x - block2.bounds.l) / (block2.bounds.r - block2.bounds.l)) * 100);
      assert.equal(along, BLOCK2.nums[i], `${l.lot} stands ${along} hundredths along`);
    }
    assert.deepEqual([block2.hubId, block2.hubName], ['76', 'Alakol']);
    assert.equal(quarterOfStreet(`L${B2.slice(1)}`), II);
    assert.equal(lotName(1235, B2), '1235 Isalan Interval Quarter');
    // Five rows since the 1500 block (2026-12-30).
    assert.deepEqual(quarterInfo(II), { style: 'normal', label: 'Isalan Interval Quarter', cols: 1, rows: 5 });
    assert.deepEqual(block2.quarter.block, { x: 1, y: 2 });
    const index = readJson('public/assets/streets/index.json').streets;
    assert.deepEqual([index[B2].label, index[B2].hubId, index[B2].file], [block2.label, '76', `assets/streets/${B2}.json`]);
  });

  it('at the normal Quarter price (one price per quarter), and each lot\'s house is its Alakol deco', () => {
    assert.equal(block2.quarter.price, 4000);
    assert.equal(block2.quarter.pol, 'gf01');
    assert.equal(block2.quarter.price, block1.quarter.price);
    for (const l of block2.quarter.lots) assert.equal(lotHouseOf(B2, l.lot), l.sprite);
  });
});

describe('the street: the 1100 block\'s composition of Isalan Interval again, seven lots (ours)', () => {
  it('is what the builder writes, and names its source', () => {
    assert.deepEqual(buildQuarter(II, { read: (f) => JSON.parse(read(`public/assets/streets/${f}`)) }).rooms[1], block2);
    assert.match(block2.source, /^reconstruction: Isalan Interval Quarter, 1200 block .*Alakol's quarter templates are lost\); composed as the 1100 block is, from Isalan Interval's sky, layers, filters and decos \(GCR137T2HK123RR, tinyspeck\/glitch-locations locations-xml\.zip, CC0\)/);
    assert.match(block2.source, /6000 px wide as it is, with seven Alakol house decos \(pol_ext_alakol, CC0\) as the lots$/);
    assert.match(block2.why.geometry, /the same as the 1100 block/);
    assert.match(block2.why.otherBlocks, /set_quarter_signposts/);
    const reg = readJson('tools/inventions/inventions.json').entries.find((e) => e.id === 'alakol-quarter-1200-block');
    assert.ok(reg?.where.some((w) => w.file === `public/assets/streets/${B2}.json`), 'inventions alakol-quarter-1200-block');
  });

  it('Isalan Interval\'s sky and layers, the same pieces left out as on the 1100 block, 6000 px on one flat floor', () => {
    assert.deepEqual(BLOCK2.compose.drop, BLOCK1.compose.drop);
    assert.deepEqual(BLOCK2.compose.dropIn, BLOCK1.compose.dropIn);
    assert.equal(BLOCK2.compose.base, BLOCK1.compose.base);
    assert.deepEqual(block2.gradient, parent.gradient);
    assert.deepEqual(block2.layers.map((l) => [l.name, l.z, l.filters]), block1.layers.map((l) => [l.name, l.z, l.filters]));
    assert.deepEqual(block2.bounds, { l: -3000, r: 3000, t: parent.bounds.t, b: parent.bounds.b });
    assert.deepEqual(block2.platforms, [{ id: 'plat_quarter_floor', x1: -3000, y1: -100, x2: 3000, y2: -100, pc_perm: -1, item_perm: -1 }]);
    const sprites = (name) => new Set((block2.layers.find((l) => l.name === name)?.decos || []).map((d) => d.sprite));
    for (const gone of BLOCK1.compose.drop) assert.ok(!sprites('middleground').has(gone), `no ${gone}`);
    assert.ok(!sprites('middleplus').has('heights_mound_3'), 'the cave\'s front pieces are gone too');
    // Not widened: each layer the 1100 block's, its art the same but for the houses standing on the lots.
    const mid = block2.layers.find((l) => l.name === 'middleground');
    assert.equal(mid.w, 6000);
    const houses = new Set(Object.keys(ALAKOL_HOUSES));
    const art = (s) => s.layers.map((l) => [l.name, l.w, (l.decos || []).filter((d) => !houses.has(d.sprite)).length]);
    assert.deepEqual(art(block2), art(block1));
  });

  it('seven lots of all five Alakol houses with their For Sale signs, never two large ones side by side, an owner\'s house fitting between any two', () => {
    const lots = block2.quarter.lots;
    assert.deepEqual(new Set(lots.map((l) => l.sprite)), new Set(Object.keys(ALAKOL_HOUSES)));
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
      assert.ok(arrivalInTarget(block2, lot.x, lot.y - 4)?.snapped, `${lot.lot} on the floor`);
      assert.ok(lot.x - lot.w / 2 > block2.bounds.l && lot.x + lot.w / 2 < block2.bounds.r, `${lot.lot} inside the street`);
      if (!i) return;
      const prev = lots[i - 1];
      assert.ok(prev.x + prev.w / 2 < lot.x - lot.w / 2, `${prev.lot} and ${lot.lot} do not touch`);
      assert.ok(lot.x - prev.x >= maxL + maxR, `an owner's house fits between ${prev.lot} and ${lot.lot}`);
      assert.ok(!(prev.sprite === 'door_asset_alakol_1' && lot.sprite === 'door_asset_alakol_1'), 'two large houses side by side');
    });
  });
});

describe('getting there: Isalan Interval\'s QUARTER signpost, and signposts between the two blocks', () => {
  const sign = parent.signposts.find((p) => p.id === QUARTER_PARENT_SIGN_ID);
  const onFloor = (s, at, label) => {
    const w = world(s, at);
    assert.ok(arrivalInTarget(s, w.x, w.y - 4)?.snapped, `${label} lands on the floor`);
    assert.equal(w.y, -100, `${label} lands at the floor's height`);
  };

  it('the QUARTER signpost on Isalan Interval offers both blocks; the 1200 block\'s button is row 2', () => {
    // 1100-1400 blocks.
    assert.deepEqual(sign.connects.map((c) => c.label), ['Isalan Interval Quarter, 1100 block', 'Isalan Interval Quarter, 1200 block', 'Isalan Interval Quarter, 1300 block', 'Isalan Interval Quarter, 1400 block', 'Isalan Interval Quarter, 1500 block']);
    assert.deepEqual(sign.quarter, quarterInfo(II));
    const c = sign.connects[1];
    assert.equal(c.tsid, `L${B2.slice(1)}`);
    onFloor(block2, c.arrive, 'Isalan Interval to the 1200 block');
    assert.deepEqual(blockChoice(c), { tsid: B2, label: '1200 block', col: 1, row: 2 });
  });

  it('the 1100 block\'s signpost, where the picture has it, gains a second arm: the 1200 block', () => {
    const post = block1.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
    assert.ok(post, 'middle block signpost');
    assert.equal(block1.stats.signpostCount, block1.signposts.length);
    assert.deepEqual([post.id, post.x, post.y], [QUARTER_BLOCK_SIGN_ID, -444, -100]);
    // Arms to 1200, 1300, and 1400 blocks.
    assert.deepEqual(post.connects.map((c) => [c.label, c.hub_id]), [['Isalan Interval', '76'], ['Isalan Interval Quarter, 1200 block', '76'], ['Isalan Interval Quarter, 1300 block', '76'], ['Isalan Interval Quarter, 1400 block', '76'], ['Isalan Interval Quarter, 1500 block', '76']]);
  });

  it('the 1200 block\'s signpost stands between the third house and the fourth, as the 1100 block\'s, back to Isalan Interval and to the 1100 block', () => {
    const post = block2.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
    assert.ok(post, 'middle block signpost');
    assert.deepEqual([post.id, post.x, post.y], [QUARTER_BLOCK_SIGN_ID, -378, -100]);
    assert.deepEqual(post.connects.map((c) => [c.label, c.hub_id]), [['Isalan Interval', '76'], ['Isalan Interval Quarter, 1100 block', '76'], ['Isalan Interval Quarter, 1300 block', '76'], ['Isalan Interval Quarter, 1400 block', '76'], ['Isalan Interval Quarter, 1500 block', '76']]);
    const [three, four] = [block2.quarter.lots[2], block2.quarter.lots[3]];
    assert.ok(three.x + three.w / 2 < post.x - 100 && post.x + 100 < four.x - four.w / 2, 'clear of both houses by more than a post');
    const post1 = block1.signposts.find((p) => p.id === QUARTER_BLOCK_SIGN_ID);
    assert.deepEqual(post.connects[0].arrive, post1.connects[0].arrive, 'out to Isalan Interval beside its QUARTER signpost, as from the 1100 block');
  });

  it('each way lands on the floor just right of the signpost that leads back, as the way in from Isalan Interval does', () => {
    const to2 = armTo(block1, B2).arrive;
    const to1 = armTo(block2, B1).arrive;
    onFloor(block2, to2, '1100 to 1200');
    onFloor(block1, to1, '1200 to 1100');
    const back2 = signTo(block2, B1);
    const back1 = signTo(block1, B2);
    assert.equal(world(block2, to2).x - back2.x, 100, 'beside the 1200 block\'s signpost');
    assert.equal(world(block1, to1).x - back1.x, 100, 'beside the 1100 block\'s signpost');
    assert.deepEqual(to2, armTo(parent, B2).arrive, 'where the QUARTER signpost lands you too');
    assert.deepEqual(to1, armTo(parent, B1).arrive);
  });

  it('the road graph, the street arrivals and the realtime server\'s street projects join the two blocks', () => {
    const g = readJson('public/assets/content/signpost-graph.json').streets;
    assert.deepEqual(g[B1], [ISALAN, B2, 'GQRII1300BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']);
    assert.deepEqual(g[B2], [ISALAN, B1, 'GQRII1300BLOCK1', 'GQRII1400BLOCK1', 'GQRII1500BLOCK1']);
    assert.ok(g[ISALAN].includes(B2));
    if (HAS_SERVER) {
      const projects = readFileSync(serverPath('data', 'projects.json'), 'utf8');
      assert.ok(projects.includes(`"${B2}":["${ISALAN}","${B1}","GQRII1300BLOCK1","GQRII1400BLOCK1","GQRII1500BLOCK1"]`), 'run node tools/build-realtime-projects.mjs');
    }
  });

  it('reachable on the live world by road, as the 1100 block is (Isalan Interval built, job 284)', () => {
    const catalog = readJson('public/assets/content/street-jobs.json');
    const index = readJson('public/assets/streets/index.json');
    const graph = readJson('public/assets/content/signpost-graph.json');
    const rows = Object.fromEntries(readJson('tests/fixtures/quarter/live-built-2026-12-04.json').jobs.map((id) => [id, { doneAt: 1 }]));
    for (const [id, j] of Object.entries(catalog.jobs)) if (j.builtFromStart) rows[id] = { doneAt: 1 };
    const closed = closedForEveryone(catalog, rows, { starters: [index.default] });
    const reach = openWorld(graph, { closed, starter: index.default, free: freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]) });
    assert.ok(reach.has(B2));
    assert.ok(!Object.values(catalog.jobs).some((j) => same(j.street, B2)), 'no street project builds it');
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

describe('lots on the 1200 block are claimable, one lot per player across every block', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('solo: seven For Sale lots; buy 1235 for 4,000 and sell it back for 3,200', () => {
    const engine = fakeEngine(block2);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block2, engine);
    assert.equal(engine.targets.size, 7);
    const t = lotTarget(engine, 1235);
    assert.equal(t.label, '1235 Isalan Interval Quarter');
    assert.equal(t.subtitle, QUARTER_TEXT.forSale);
    quarterFeature.runVerb(t, 'quarter_claim', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.claimed('1235 Isalan Interval Quarter', 4000));
    assert.deepEqual(quarterFeature.save(), { street: B2, lot: 1235, paid: 4000 });
    quarterFeature.runVerb(lotTarget(engine, 1235), 'quarter_release', engine);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.released('1235 Isalan Interval Quarter', 3200));
  });

  it('a lot on the 1100 block (or any quarter) refuses one here; none, and the lot is yours', () => {
    const none = new Map();
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1235, mine: { street: B1, lot: 1151 }, street: B2 }), 'have');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1235, mine: { street: 'GQRMM1200BLOCK1', lot: 1235 }, street: B2 }), 'have');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1151, mine: null, street: B2, all: LOTS }), 'lot', 'the 1100 block\'s numbers are not here');
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1235, mine: null, street: B2, all: LOTS }), null);
  });

  it('the realtime server knows the block and its seven lots (data/quarters.json): its claims and its shared animals', () => {
    const data = quartersData();
    assert.deepEqual(data.streets[B2], { label: 'Isalan Interval Quarter, 1200 block', kind: 'lot', lots: LOTS, parent: 'GCR137T2HK123RR', parentLabel: 'Isalan Interval', quarterLabel: 'Isalan Interval Quarter' });
    if (HAS_SERVER) assert.equal(readFileSync(serverPath('data', 'quarters.json'), 'utf8'), `${JSON.stringify(data)}\n`, 'run node tools/build-realtime-quarters.mjs');
  });
});

/* ------------------------------------------------------------------ */
/* In the browser: 1100 -> 1200 -> 1100 by the signposts, then a claim */
/* ------------------------------------------------------------------ */

describe('in the browser (solo, 1280 x 800): walk the blocks and buy a lot on the 1200 block', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'g1186-quarter-alakol-1200', waitMs: 30 * 60_000 });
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
  // Beside the post that has an arm to `to`: press that arm's number key, as a player takes a road.
  const takeRoad = async (to) => {
    const s = await snap();
    const post = s.signposts.find((p) => p.arms.some((a) => same(a.tsid, to)));
    assert.ok(post, `a signpost here (${s.tsid}) has an arm to ${to}: ${JSON.stringify(s.signposts)}`);
    const arm = post.arms.find((a) => same(a.tsid, to));
    assert.match(arm.key, /^[1-9]$/);
    await h.page.keyboard.press(arm.key);
  };
  // The avatar's world spot (screen space less the street's bounds).
  const at = (s, st) => ({ x: Math.round(s.player.x + st.bounds.l), y: Math.round(s.player.y + st.bounds.t) });

  it('1100 -> 1200 -> 1100 by the signposts, landing on the floor beside the post back; then a lot on the 1200 block bought', { timeout: 300_000 }, async () => {
    const page = h.page;
    const start = armTo(block2, B1).arrive; // beside the 1100 block's signpost
    // openroads=1: Isalan Interval is street project 284; in a fresh world its Quarter is closed with it until built
    // (js/home-quarter-road.js, 2026-12-09), so this walk opens every road, as on live where 284 is built.
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&resetgame=1&homedemo=owned&openroads=1&streetdemo=${B1}&streetx=${start.x}&streety=${start.y - 20}`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 90_000 });
    await landed(B1);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await page.evaluate(() => document.activeElement?.blur?.());

    const legs = [[B1, B2, block2], [B2, B1, block1], [B1, B2, block2]];
    for (const [from, to, st] of legs) {
      await takeRoad(to);
      await landed(to);
      const s = await snap();
      const p = at(s, st);
      const want = world(st, armTo(from === B1 ? block1 : block2, to).arrive);
      assert.equal(p.y, -100, `${from} -> ${to}: on the floor (${JSON.stringify(p)})`);
      assert.ok(Math.abs(p.x - want.x) <= 40, `${from} -> ${to}: beside the post back (${p.x} vs ${want.x})`);
      await page.waitForTimeout(800);
    }

    // Buy 1235, the house just left of the 1200 block's signpost, by its verb.
    await page.evaluate(() => window.groddleQA.hudStats({ currants: 10000 }));
    const lot = block2.quarter.lots[2];
    await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [lot.x - block2.bounds.l, lot.y - block2.bounds.t - 20]);
    await landed(B2);
    await page.waitForTimeout(600);
    const menu = await (async () => {
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('e');
        const title = await page.waitForFunction(() => {
          const m = document.getElementById('verb-menu');
          return m && !m.hidden ? document.getElementById('verb-menu-title')?.textContent || 'x' : false;
        }, null, { timeout: 1500 }).then((r) => r.jsonValue(), () => '');
        if (/1235/.test(title)) return title;
        await page.keyboard.press('Escape');
      }
      return '';
    })();
    assert.match(menu, /1235 Isalan Interval Quarter/, 'the lot\'s verbs');
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#verb-menu-list button')].find((el) => /Buy this lot/.test(el.textContent));
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      b.click();
      return true;
    });
    assert.ok(clicked, 'Buy this lot is offered');
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.offsetParent && /^Buy for /.test(b.textContent.trim())), null, { timeout: 5000 });
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.offsetParent && /^Buy for /.test(b.textContent.trim())).click());
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.quarterMine === '1235', null, { timeout: 10_000 });
    const after = await page.evaluate(() => ({ mine: document.querySelector('canvas').dataset.quarterMine, currants: window.groddleQA.hudStats({}).currants }));
    assert.deepEqual(after, { mine: '1235', currants: 6000 });
    await page.screenshot({ path: join(root, 'test-results', 'g1186-quarter-alakol-1200.png') }).catch(() => {});
  });
});
