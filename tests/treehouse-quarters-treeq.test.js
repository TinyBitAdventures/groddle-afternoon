/**
 * Lane treeq (Austin 2026-12-08: "open the other three"; "cap them to 7 each"; "Tii Street on the ground. Keep Doon
 * Way as-is with hanging trees."): Groddle Forest's other three treehouse quarters, one block of seven lots each,
 * made as Doon Way Treehouses' blocks are (js/treehouse.js TREEHOUSE_QUARTERS, js/treehouse-quarter.js, node
 * tools/build-treehouse-quarter.mjs): Pasha's Place and Fairgower Lane Treehouses hanging up their pines, Tii Street
 * Treehouses Glitch's three Ground treehouses on the forest floor. Each block's lots, its street sign, the QUARTER
 * signpost on its parent street, the Map's line (the parent's, #1109), a lot bought online through the realtime
 * server's quarter claim, the style picker by quarter kind, and an existing Doon Way owner left as they were.
 *
 * Run: GRODDLE_SERVER_DIR=<server checkout> node --test tests/treehouse-quarters-treeq.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

const {
  TREEHOUSE_QUARTERS, TREEHOUSE_QUARTER, TREEHOUSE_BLOCKS, TREEHOUSE_LOTS, TREEHOUSE_STYLES, TREEHOUSE_STYLE_NAMES, TREEHOUSE_PICKS, TREEHOUSE_GROUND_PICKS,
  isTreehousePick, normalizeTreehouseHeld, normalizeTreehouseSlice, treehouseBlockOf, treehouseLotName, treehouseQuarterOf, treehouseQuarterFrom, treehouseWayThere,
} = await import('../public/js/treehouse.js?v=fa707e58');
const { GROUND_ART, GROUND_ROOTS, floorYAt, lotDoorSpot, lotStyled } = await import('../public/js/treehouse-quarter.js?v=823d8e20');
const { buildTreehouseQuarter } = await import('../tools/build-treehouse-quarter.mjs');
const { treehouseFeature, resetTreehouseForTests, _treehouseOnline, buyTreehouse } = await import('../public/js/features/treehouse-feature.js?v=2488a098');
const { LISTING_DAY_MS, LISTING_EPOCH_MS, heldKey, listingDay, treehouseListing } = await import('../public/js/treehouse-listing.js?v=64292848');
const { loadStreetData } = await import('../public/js/street-loader.js?v=cb1145ad');
const { ladderTopDeck } = await import('../public/js/street-model.js?v=baab7932');
const { blockMapStreet, mapSearchStreets, pickMapSpot } = await import('../public/js/map-graph.js?v=7f854de5');
const { treehousePickerCards } = await import('../public/js/ui/treehouse-picker.js?v=3906ec8a');
const { HAS_SERVER, serverPath } = await import('../tools/repos.mjs');
const { execFileSync } = await import('node:child_process');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const file = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid.replace(/^L/, 'G')}.json`), 'utf8'));
const settle = () => new Promise((r) => setTimeout(r, 0));
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const DAY = listingDay(NOW);
const realNow = Date.now;
const landing = (street, arrive) => ({ x: arrive.x + street.bounds.l, y: arrive.y + street.bounds.t });

/** The four later quarters: [id, label, parent, parent's label, layout, hubId, hubName]. */
const NEW = [
  ['PP', "Pasha's Place Treehouses", 'GLI2HVHUM4F16B0', "Pasha's Place", 'hanging', '56', 'Groddle Forest'],
  ['FL', 'Fairgower Lane Treehouses', 'GCR103UREMK11MT', 'Fairgower Lane', 'hanging', '56', 'Groddle Forest'],
  ['TS', 'Tii Street Treehouses', 'GLI23TBNDHD19F2', 'Tii Street', 'ground', '56', 'Groddle Forest'],
  ['VB', 'Vuos Bosca Treehouses', 'GIFU7EN0HN12ETM', 'Vuos Bosca', 'hanging', '75', 'Bortola'],
];
const quarterOf = (id) => TREEHOUSE_QUARTERS.find((q) => q.id === id);

beforeEach(() => resetTreehouseForTests());

async function blockPage(tsid, { mode = 'solo', answer = null, query = null, currants = 5000 } = {}) {
  const street = await loadStreetData(tsid);
  const targets = new Set();
  const handlers = {};
  const sent = [];
  const client = { me: { id: 7 }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: (k, fn) => { handlers[`owed:${k}`] = fn; return () => {}; }, send: (t, body) => { sent.push([t, body]); return true; } };
  const log = { data: {}, toasts: [] };
  const e = {
    mode, started: true, PIXI: testPixi, entityLayer: new Display(), street, log, sent, handlers,
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    pc: { currants },
    inv: {},
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    updateHud() {},
    refreshPack() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    targets,
    scriptedDialogue: (o) => o.onComplete(),
    query: (hook, ...args) => {
      if (query) { const v = query(hook, ...args); if (v !== undefined) return v; }
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return true;
      if (hook === 'treehouseGiveBack') return { ok: true };
      return null;
    },
  };
  treehouseFeature.init(e);
  treehouseFeature.restore(undefined, e);
  if (mode === 'multiplayer') {
    _treehouseOnline(e).account = { quarter: async () => (typeof answer === 'function' ? answer() : answer), quarterLook: async () => ({ status: 'saved' }) };
  }
  treehouseFeature.onStreetEnter(street, e);
  await settle();
  await settle();
  e.deliver = async (kind, msg) => { handlers[`msg:${kind}`]?.({ t: kind, ...msg }); await settle(); await settle(); };
  return e;
}

const doors = (e) => [...e.targets].filter((t) => t.classId === 'treehouse_door');

describe('three more quarters, one block of seven lots each (Doon Way first, its three blocks as they were)', () => {
  it('Doon Way, then Pasha\'s Place, Fairgower Lane, Tii Street and Vuos Bosca: seven lots each across their blocks', () => {
    const blocksOf = { TS: [1100, 1200, 1300, 1400], PP: [1100, 1200], VB: [1100, 1200], FL: [1100] };
    assert.deepEqual(TREEHOUSE_QUARTERS.map((q) => [q.id, q.label, q.parent, q.blocks.length, q.layout]), [
      ['DW', 'Doon Way Treehouses', 'GLIF37ASJFE1AVQ', 4, 'hanging'],
      ...NEW.map(([id, label, parent, , layout]) => [id, label, parent, blocksOf[id].length + (id === 'PP' ? 1 : 0), layout]),
    ]);
    for (const [id, label, , , , hubId] of NEW) {
      const q = quarterOf(id);
      assert.equal(q.hubId, hubId);
      const block = (n) => [`GTR${id}${n}BLOCK1`, `${label}, ${n} block`, [5, 15, 25, 35, 45, 55, 65].map((d) => n + d).join(' ')];
      // Pasha's Place also has a tall block of twelve (I1649): tests/treehouse-tall-i1649.test.js.
      assert.deepEqual(q.blocks.filter((b) => b.layout !== 'tall').map((b) => [b.tsid, b.label, b.lots.map((l) => l.lot).join(' ')]), blocksOf[id].map(block));
    }
    assert.equal(TREEHOUSE_BLOCKS.length, 14);
    assert.equal(TREEHOUSE_LOTS.length, 103, "Doon Way's 28, Tii Street's 28, Pasha's Place's 14 and its tall block's 12, Vuos Bosca's 14 and Fairgower Lane's 7");
  });

  it('the built streets are current (tools/build-treehouse-quarter.mjs), in the index under their hub, and load', async () => {
    const files = buildTreehouseQuarter();
    for (const [f, text] of Object.entries(files)) assert.equal(text, readFileSync(join(root, 'public/assets/streets', f), 'utf8'), f);
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
    for (const [id, label, , , , hubId, hubName] of NEW) {
      const tsid = `GTR${id}1100BLOCK1`;
      assert.deepEqual([index[tsid].label, index[tsid].hubId, index[tsid].hubName], [`${label}, 1100 block`, hubId, hubName]);
      const s = await loadStreetData(tsid);
      assert.equal(s.label, `${label}, 1100 block`);
      assert.deepEqual([s.quarter.style, s.quarter.price, s.quarter.lots.length], ['treehouse', 2000, 7]);
    }
  });

  it("each is its parent street's own sky, layers and floor, never Doon Way's", () => {
    for (const [id, , parent] of NEW) {
      const s = file(`GTR${id}1100BLOCK1`);
      const p = file(parent);
      assert.deepEqual(s.gradient, p.gradient, `${id}: its parent's sky`);
      assert.deepEqual(s.bounds, p.bounds);
      assert.deepEqual(s.layers.filter((l) => !['middleground', 'foreground'].includes(l.id || l.name)), p.layers.filter((l) => !['middleground', 'foreground'].includes(l.id || l.name)), `${id}: its far layers as they are`);
    }
    assert.deepEqual(file('GTRTS1100BLOCK1').gradient, { top: 'E9F9FD', bottom: '68FDFB' }, "Tii Street's");
    assert.ok(file('GTRTS1100BLOCK1').layers.some((l) => l.decos.some((d) => d.sprite === 'light_shafts')), "Tii Street's light shafts kept");
    assert.ok(file('GTRPP1100BLOCK1').layers.some((l) => l.decos.some((d) => d.sprite.startsWith('mound_dirt'))), "Pasha's Place's dirt mounds kept");
    assert.ok(!file('GTRPP1100BLOCK1').layers.some((l) => l.decos.some((d) => /^(trunk_ladder_|platform_branch_a|tree_stack_)/.test(d.sprite))), "Pasha's Place's climbing trees left out");
  });

  it('seven lots spread across the street, clear of the signpost: Doon Way\'s 700 px apart, the new ones wider', () => {
    assert.deepEqual(TREEHOUSE_QUARTER.blocks[0].lots.map((l) => l.x), [-2050, -1350, -650, 50, 750, 1450, 2150], 'Doon Way as it was');
    assert.deepEqual(quarterOf('FL').blocks[0].lots.map((l) => l.x), [-2050, -1283, -517, 250, 1017, 1783, 2480]);
    for (const b of quarterOf('TS').blocks) assert.deepEqual(b.lots.map((l) => l.x), [-2050, -1283, -517, 250, 1017, 1783, 2480]);
    assert.deepEqual(quarterOf('PP').blocks[0].lots.map((l) => l.x), [-2050, -1450, -850, -250, 1340, 1915, 2490], 'off its hill');
    assert.deepEqual(quarterOf('VB').blocks[0].lots.map((l) => l.x), [-1370, -796, -222, 352, 926, 1500, 2074], 'clear of its cave wall');
    for (const b of TREEHOUSE_BLOCKS.filter((x) => x.layout !== 'tall')) {
      const s = file(b.tsid);
      for (const l of s.treehouses.lots) assert.ok(Math.abs(l.door.x - s.signposts[0].x) > 300 && l.x + l.w / 2 < s.bounds.r, `${b.tsid} ${l.lot}: clear of the sign, inside the street`);
    }
  });
});

describe("the hanging quarters' lots (Pasha's Place, Fairgower Lane, Vuos Bosca): porches up their pines, as Doon Way's", () => {
  for (const id of ['PP', 'FL', 'VB']) {
    it(`${id}: every door on its porch, a trip lands there, the vine reaches it; the six hanging styles`, async () => {
      const s = await loadStreetData(`GTR${id}1100BLOCK1`);
      for (const l of s.treehouses.lots) {
        assert.ok(TREEHOUSE_PICKS.includes(l.style));
        const porch = s.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${l.lot}_`));
        assert.ok(Math.abs(floorYAt(porch, l.door.x) - l.door.y) <= 12, `${l.lot}: the door on its porch`);
        const spot = lotDoorSpot(s, l.lot);
        assert.ok(Math.abs(floorYAt(porch, spot.spawnX + s.bounds.l) - (spot.spawnY + s.bounds.t)) <= 12, `${l.lot}: a trip lands on the porch`);
        const ladder = s.ladders.find((d) => d.id === `ladder_treehouse_${l.lot}`);
        assert.ok(Number.isFinite(ladderTopDeck(s.platforms, ladder.x, ladder.y - ladder.h + 4, ladder.y)), `${l.lot}: the vine reaches the porch`);
      }
    });
  }
});

describe("Tii Street Treehouses: Glitch's three Ground treehouses on the forest floor", () => {
  const s = file('GTRTS1100BLOCK1');
  it("each door's foot on the floor line; the house's roots a few px into the floor where it is lowest; no pines, porches or vines", () => {
    assert.equal(s.treehouses.layout, 'ground');
    assert.deepEqual(s.treehouses.lots.map((l) => l.style), ['gf07', 'gf08', 'gf09', 'gf07', 'gf08', 'gf09', 'gf07'], 'the three in turn, fixed per lot');
    for (const l of s.treehouses.lots) {
      const st = TREEHOUSE_STYLES[l.style];
      assert.equal(l.door.y, floorYAt(s.platforms, l.door.x), `${l.lot}: the door's foot on the floor`);
      assert.ok(Math.abs(l.x + (GROUND_ART[l.style].doorX - 0.5) * st.w - l.door.x) <= 0.5, `${l.lot}: the door's middle at the lot`);
      const under = Math.max(l.door.y, floorYAt(s.platforms, l.x - st.w * 0.35), floorYAt(s.platforms, l.x + st.w * 0.35));
      assert.equal(l.y, under + GROUND_ROOTS, `${l.lot}: no side floats`);
      assert.deepEqual([l.w, l.h, l.sprite], [st.w, st.h, st.sprite], "Glitch's asset size");
      const spot = lotDoorSpot(s, l.lot);
      assert.equal(spot.spawnY + s.bounds.t, l.door.y, `${l.lot}: a trip lands on the floor at the door`);
    }
    const ids = s.layers.flatMap((l) => l.decos.map((d) => d.id || ''));
    assert.ok(!ids.some((i) => /^treehouse_(pine|porch|vine)_/.test(i)), 'no pine, porch or vine');
    assert.equal(s.ladders.length, 0);
    assert.ok(!s.platforms.some((p) => p.id.startsWith('plat_treehouse_')), 'its walk line is the forest floor');
    assert.deepEqual(s.platforms, file('GLI23TBNDHD19F2').platforms, "Tii Street's own floor");
  });

  it('a ground lot drawn as another Ground style keeps its door at the lot', () => {
    for (const l of s.treehouses.lots) {
      for (const style of TREEHOUSE_GROUND_PICKS) {
        const d = lotStyled(l, style);
        assert.equal(d.sprite, TREEHOUSE_STYLES[style].sprite);
        assert.ok(Math.abs(d.x + (GROUND_ART[style].doorX - 0.5) * d.w - l.door.x) <= 1, `${l.lot} ${style}`);
      }
      assert.deepEqual(lotStyled(l, 'gf02').sprite, l.sprite, 'a hanging style is no pick here');
    }
  });
});

describe("the picker by quarter kind: a ground lot's three Ground styles, a hanging lot's six", () => {
  it('names (ours, from the art) and the cards', () => {
    assert.deepEqual(TREEHOUSE_GROUND_PICKS.map((s) => TREEHOUSE_STYLE_NAMES[s]), ['Stone Step', 'Stump Step', 'Leaf Door']);
    assert.deepEqual(treehousePickerCards('gf08', 'gf07').map((c) => [c.id, c.name, c.pressed, c.own]), [['gf07', 'Stone Step', false, true], ['gf08', 'Stump Step', true, false], ['gf09', 'Leaf Door', false, false]]);
    assert.deepEqual(treehousePickerCards('gf01', 'gf01').map((c) => c.id), TREEHOUSE_PICKS, 'a hanging lot: the six, as before');
    assert.equal(isTreehousePick('gf09', 'gf07'), true);
    assert.equal(isTreehousePick('gf02', 'gf07'), false);
    assert.equal(isTreehousePick('gf08', 'gf04'), false);
    assert.equal(isTreehousePick('gf05'), true, "without a lot: a hanging lot's");
  });

  it("a held treehouse keeps only a pick of its own lot's kind", () => {
    assert.equal(normalizeTreehouseHeld({ street: 'GTRTS1100BLOCK1', lot: 1115, treeStyle: 'gf09' }).style, 'gf09');
    assert.equal(normalizeTreehouseHeld({ street: 'GTRTS1100BLOCK1', lot: 1115, treeStyle: 'gf02' }).style, 'gf08', 'its own');
    assert.equal(normalizeTreehouseHeld({ street: 'GTRFL1100BLOCK1', lot: 1115, treeStyle: 'gf09' }).style, quarterOf('FL').blocks[0].lots[1].style, 'its own');
  });
});

describe("each block's sign, and the door to it on its parent street", () => {
  for (const [id, label, parent, parentLabel, , hubId] of NEW) {
    it(`${parentLabel}: one QUARTER signpost to ${label}; the block's way back lands beside it`, () => {
      const p = file(parent);
      const q = quarterOf(id);
      const signs = p.signposts.filter((x) => x.id === 'signpost_treehouses');
      assert.equal(signs.length, 1);
      const [sign] = signs;
      assert.equal(sign.x, q.parentSignX);
      assert.equal(sign.y, floorYAt(p.platforms, q.parentSignX), 'on its floor');
      assert.deepEqual(sign.quarter, { style: 'normal', label, cols: 1, rows: q.blocks.length });
      assert.deepEqual(sign.connects.map((c) => [c.tsid, c.label, c.hub_id]), q.blocks.map((b) => [b.tsid.replace(/^G/, 'L'), b.label, hubId]));
      assert.equal(p.stats.signpostCount, p.signposts.length);
      for (const other of p.signposts.filter((x) => x.id !== 'signpost_treehouses')) assert.ok(Math.abs(other.x - sign.x) > 150, `clear of ${other.id}`);
      // The block's signposts, one at each end (Austin 2026-12-22): back to the parent, landing beside its QUARTER signpost; the way in lands by it.
      const b = file(`GTR${id}1100BLOCK1`);
      assert.equal(b.signposts.length, 2);
      if (q.blocks.length === 1) assert.equal(b.signposts[1].quarter, undefined, 'nowhere else to go: a plain arm');
      else assert.deepEqual(b.signposts[1].quarter, sign.quarter, 'the quarter\'s board');
      assert.deepEqual(b.signposts[1].connects, b.signposts[0].connects, 'the same ways from both ends');
      const back = b.signposts[0];
      assert.equal(back.id, 'signpost_treehouses_exit');
      assert.deepEqual(back.connects.map((c) => [c.tsid, c.label]), [...q.blocks.slice(1).map((o) => [`L${o.tsid.slice(1)}`, o.label]), [`L${parent.slice(1)}`, parentLabel]]);
      const there = landing(p, back.connects.at(-1).arrive);
      assert.ok(Math.abs(there.x - sign.x) <= 200 && Math.abs(there.y - floorYAt(p.platforms, there.x)) <= 30, 'lands beside the signpost there');
      const here = landing(b, sign.connects[0].arrive);
      assert.ok(Math.abs(here.x - back.x) <= 200 && Math.abs(here.y - floorYAt(b.platforms, here.x)) <= 30, "the way in lands by the block's signpost");
      assert.equal(treehouseQuarterFrom(parent), q);
      assert.equal(treehouseWayThere(`GTR${id}1100BLOCK1`, 1125), `${label}, ${q.blocks.length > 1 ? '1st block, ' : ''}the third tree from the signpost`);
    });
  }
});

describe('the Map (#1109): a treehouse or Quarter block is on no map; the Map stands you on its parent street', () => {
  it("every treehouse block maps to its parent on its hub's map, a Quarter block to its own parent", () => {
    const hubMaps = {
      56: new Set(JSON.parse(readFileSync(join(root, 'public/assets/maps/hub-56-groddle-forest.json'), 'utf8')).streets.map((s) => `G${s.tsid.slice(1)}`)),
      75: new Set(JSON.parse(readFileSync(join(root, 'public/assets/maps/hubs/hub-75.json'), 'utf8')).streets.map((s) => `G${s.tsid.slice(1)}`)),
    };
    for (const q of TREEHOUSE_QUARTERS) {
      const drawn = hubMaps[q.hubId];
      assert.ok(drawn?.has(q.parent), `${q.parentLabel} is drawn on its hub ${q.hubId} map`);
      for (const b of q.blocks) {
        assert.deepEqual(blockMapStreet(b.tsid), { tsid: q.parent, hubId: q.hubId }, b.tsid);
        assert.deepEqual(blockMapStreet(`L${b.tsid.slice(1)}`), { tsid: q.parent, hubId: q.hubId });
        const spot = pickMapSpot([{ tsid: b.tsid, hubId: q.hubId }], () => true, (hub, t) => hub === q.hubId && drawn.has(t));
        assert.deepEqual(spot, { tsid: q.parent, hubId: q.hubId, onMap: true }, `${b.tsid}: you on ${q.parentLabel}`);
      }
    }
    assert.deepEqual(blockMapStreet('GQRII1200BLOCK1'), { tsid: 'GCR137T2HK123RR', hubId: '76' }, "Isalan Interval Quarter's block: Isalan Interval");
    assert.equal(blockMapStreet('GLIF37ASJFE1AVQ'), null, 'a street on the map is itself');
  });

  it("the Map's street search lists every block under its hub", () => {
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
    const rows = mapSearchStreets(index, [{ hubId: '56', hubName: 'Groddle Forest' }, { hubId: '75', hubName: 'Bortola' }]);
    for (const q of TREEHOUSE_QUARTERS) {
      for (const b of q.blocks) {
        assert.ok(rows.some((r) => r.value === `street:${q.hubId}:${b.tsid}` && r.label === b.label && r.hint === q.hubName), b.label);
      }
    }
  });
});

describe('buying a lot in a new quarter, solo and online; an existing Doon Way owner keeps theirs', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });

  it('solo: every new lot is listed and can be bought, named by its own quarter', async () => {
    for (const [id, label] of NEW) {
      const b = quarterOf(id).blocks[0];
      const l = b.lots[2];
      resetTreehouseForTests();
      const e = await blockPage(b.tsid);
      assert.equal(doors(e).find((d) => d.state.lot === l.lot)?.state.sale, true);
      assert.equal(doors(e).find((d) => d.state.lot === l.lot)?.label, `${l.lot} ${label}`);
      buyTreehouse(e, l.lot);
      await settle();
      assert.deepEqual(treehouseFeature.treehouseHeld(e), { street: b.tsid, lot: l.lot, style: l.style, paid: 2000, day: DAY });
      assert.ok(e.log.toasts.some((t) => t.startsWith(`${l.lot} ${label} is yours!`)), e.log.toasts.join(' | '));
    }
  });

  it("online: the claim goes to the realtime server from the block, the site's answer holds it; Doon Way's 1125 is another lot", async () => {
    const tsid = 'GTRTS1100BLOCK1';
    // Someone holds Doon Way's 1125 already: Tii Street's 1125 is still for sale.
    const held = { [heldKey('GTRDW1100BLOCK1', 1125)]: DAY - 9 };
    const L = treehouseListing({ day: DAY, held });
    assert.ok(L.listed.some((r) => r.street === tsid && r.lot === 1125) && !L.listed.some((r) => r.street === 'GTRDW1100BLOCK1' && r.lot === 1125));
    const site = { lots: [], held: { lot: null, apartment: null, treehouse: null } };
    const e = await blockPage(tsid, { mode: 'multiplayer', answer: () => site });
    await e.deliver('treehouse_listing', { day: DAY, listed: L.listed, sold: [], endsIn: 60000 });
    assert.equal(doors(e).find((d) => d.state.lot === 1125)?.state.sale, true);
    buyTreehouse(e, 1125);
    assert.deepEqual(e.sent.at(-1), ['quarter_claim', { lot: 1125 }]);
    site.held = { ...site.held, treehouse: { street: tsid, lot: 1125, style: 'gf09', paid: 2000 } };
    site.lots = [{ lot: 1125, owner: { id: 7, name: 'Me' } }];
    await e.deliver('quarter_claimed', { status: 'settled', lot: 1125, currants: 2000, op: 'op-ts' });
    assert.deepEqual(treehouseFeature.treehouseHeld(e), { street: tsid, lot: 1125, style: 'gf09', paid: 2000, day: DAY });
    assert.equal(e.pc.currants, 3000);
  });

  it("the realtime server's data holds the new blocks (kind treehouse, seven lots) and its quarter tests do too", { skip: !HAS_SERVER && 'no groddle-afternoon-server clone beside the game' }, () => {
    const q = JSON.parse(readFileSync(serverPath('data/quarters.json'), 'utf8')).streets;
    for (const [id, label] of NEW) {
      const parent = quarterOf(id);
      assert.deepEqual(q[`GTR${id}1100BLOCK1`], { label: `${label}, 1100 block`, kind: 'treehouse', lots: [1105, 1115, 1125, 1135, 1145, 1155, 1165], parent: parent.parent, parentLabel: parent.parentLabel, quarterLabel: label });
    }
    const go = readFileSync(serverPath('quarter_treehouse_quarters_test.go'), 'utf8');
    assert.match(go, /TestALotInANewQuarterSellsOnlineAndDoonWaysOwnersKeepTheirs/);
  });

  it('a Doon Way owner keeps their treehouse as it was: lot, style, pick, name and its street', () => {
    for (const held of [{ street: 'GTRDW1100BLOCK1', lot: 1125, paid: 2000, day: 30000 }, { street: 'GTRDW1300BLOCK1', lot: 1345, treeStyle: 'gf05', showName: false }]) {
      const slice = normalizeTreehouseSlice({ v: 2, held });
      const lot = TREEHOUSE_QUARTER.blocks.flatMap((b) => b.lots).find((l) => l.lot === held.lot);
      assert.deepEqual(slice.held, { street: held.street, lot: held.lot, style: held.treeStyle || lot.style, ...(held.treeStyle ? { treeStyle: held.treeStyle } : {}), ...(held.paid ? { paid: held.paid } : {}), ...(held.day ? { day: held.day } : {}), ...(held.showName === false ? { showName: false } : {}) });
      assert.equal(treehouseQuarterOf(held.street), TREEHOUSE_QUARTER);
      assert.equal(treehouseLotName(held.lot, held.street), `${held.lot} Doon Way Treehouses`);
    }
    assert.equal(treehouseLotName(1125), '1125 Doon Way Treehouses', 'without a street: Doon Way');
    assert.equal(treehouseBlockOf('GTRDOONWAYTREES'), TREEHOUSE_BLOCKS[0], "round 2's street is still Doon Way's 1100 block");
    // Doon Way's block streets keep their geometry, art and lots unchanged since 6fcc1e18a8a (#1139 added the right-end row signposts).
    const withoutSignposts = (s) => ({
      ...s,
      signposts: undefined,
      stats: { ...s.stats, signpostCount: undefined },
      why: { ...s.why, wayOut: undefined },
    });
    for (const b of TREEHOUSE_QUARTER.blocks) {
      let before = null;
      try {
        before = execFileSync('git', ['show', `6fcc1e18a8a:public/assets/streets/${b.tsid}.json`], { cwd: root, maxBuffer: 1 << 26 }).toString();
      } catch {
        continue; // a shallow clone without that commit
      }
      assert.deepEqual(withoutSignposts(file(b.tsid)), withoutSignposts(JSON.parse(before)), `${b.tsid} geometry/lots unchanged`);
    }
  });
});
