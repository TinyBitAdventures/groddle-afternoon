/**
 * #1107 (Dr Flavius, Doon Way Treehouses, the 1100 block: to stand on top of the Plank Roof treehouse, as players
 * can on a flat lot house's roof, #1008 / #1009, and the Tower top). Austin 2026-12-08: "Plank Roof only". Glitch
 * had no walkable treehouse roofs (ours, inventions flat-roof-lines). Only the Plank Roof (gf02,
 * door_asset_treehouse_02) stands a roof line, on its slab, read off the art; the other styles stay scenery. The
 * line follows the style a lot is drawn as (the owner's pick, solo or online, and a visitor's view of it), and is
 * reached as a lot house's roof is: a plain jump (High Jumper III) never, a Baby Triple Jump at its best does, here
 * from the porch under it; walking off either end drops to the porch.
 * Run: node --test tests/r1107-plank-roof-treehouse.test.js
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
after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const { TREEHOUSE_BLOCKS, TREEHOUSE_PICKS, TREEHOUSE_STYLES } = await import('../public/js/treehouse.js?v=fa707e58');
const { HANG_ART, PORCH_DOOR_FOOT, TREEHOUSE_ROOFS, TREEHOUSE_ROOF_LINE_PREFIX, lotLayout, lotStyled, treehouseHasRoof, treehouseRoofLines } = await import('../public/js/treehouse-quarter.js?v=823d8e20');
const { treehouseFeature, resetTreehouseForTests, setTreehouseStyle, _treehouseOnline } = await import('../public/js/features/treehouse-feature.js?v=2488a098');
const { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=d8fed002');
const { lotHouseHasRoof } = await import('../public/js/lot-houses.js?v=8c5e4115');

const STREETS = TREEHOUSE_BLOCKS.map((b) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${b.tsid}.json`), 'utf8'))).filter((s) => s.treehouses.layout !== 'tall'); // a tall block has branches, no porches: tests/treehouse-tall-i1649.test.js
// Lane treeq: Tii Street's lots are Ground treehouses (gf07-gf09), which hang from no trunk and are never drawn as the Plank Roof.
const hanging = (l) => !l.ground;
const settle = () => new Promise((r) => setTimeout(r, 0));
const porchLines = (street, lot) => street.platforms.filter((p) => String(p.id).startsWith(`plat_treehouse_${lot}_`));
const yOn = (line, x) => line.y1 + ((x - line.x1) / (line.x2 - line.x1)) * (line.y2 - line.y1);
const porchY = (street, lot, x) => { const p = porchLines(street, lot).find((l) => x >= Math.min(l.x1, l.x2) && x <= Math.max(l.x1, l.x2)); return p ? yOn(p, x) : null; };
/** Baby Triple Jump at its best (movement.js: 1 + 0.8 x 0.7), the gentlest upgrade's top; High Jumper III a plain jump (r1008's). */
const BABY_TRIPLE = 1.56;
const HIGH_JUMPER_III = 1.11;
/** Frames of steering that edge the feet just past a roof's end (a careful step; at walking speed you sail past the porch). */
const STEP_OFF = 4;

/** Run the avatar for 4 s from `body` on `lines` (world px), steering `dir` for the first `steer` frames. */
function run(lines, body, { dir = 0, steer = 0, bounds = null } = {}) {
  const groundAt = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: 0 });
  for (let i = 0; i < 240; i += 1) {
    steerBody(body, i < steer ? dir : 0, NORMAL_BUFF);
    // `bounds`: the street's ends hold you, as in the game (lane treeq: Pasha's Place's last lot is near its right end).
    stepAvatar(body, { platforms: lines, worldW: bounds ? bounds.r : 8000, worldL: bounds ? bounds.l : -8000, ground: groundAt });
  }
  return body;
}
const jump = (lines, x, y, multiplier, triple) => run(lines, { x, y, vx: 0, vy: JUMP_SPEED * multiplier, onGround: false, tripleJumping: triple });

describe('#1107 repro (check1208b)', () => {
  it('lot 1125 (the 1100 block\'s Plank Roof, gf02) stands a roof line on its flat top', () => {
    const l = STREETS[0].treehouses.lots.find((x) => x.lot === 1125);
    assert.equal(l.style, 'gf02');
    const lines = treehouseRoofLines(lotStyled(l, ''));
    assert.equal(lines.length, 1, 'no roof line: only the porch lines (plat_treehouse_*)');
    assert.equal(lines[0].roof, true);
  });
});

describe('Plank Roof only (Austin 2026-12-08), read off the art', () => {
  it('only gf02 has a flat top; the other five picks and the three Ground treehouses stand none', () => {
    assert.deepEqual(Object.keys(TREEHOUSE_ROOFS), ['gf02']);
    for (const id of Object.keys(TREEHOUSE_STYLES)) assert.equal(treehouseHasRoof(id), id === 'gf02', id);
    // Not a lot house: the lot-house roofs (and their hatches) are unchanged.
    assert.equal(lotHouseHasRoof('door_asset_treehouse_02'), false);
    for (const street of STREETS) {
      for (const l of street.treehouses.lots) {
        for (const style of TREEHOUSE_PICKS) assert.equal(treehouseRoofLines(lotStyled(l, style)).length, style === 'gf02' && hanging(l) ? 1 : 0, `${street.tsid} ${l.lot} as ${style}`);
      }
    }
  });

  it('the line lies on the plank slab (643 x 761 art: halfway back at y 48.7, from x 29 to the trunk at x 569), over the door', () => {
    assert.deepEqual(TREEHOUSE_ROOFS.gf02.map((r) => [...r]), [[0.045, 0.885, 0.064]]);
    const st = TREEHOUSE_STYLES.gf02;
    for (const street of STREETS) {
      for (const l of street.treehouses.lots.filter(hanging)) {
        const s = lotStyled(l, 'gf02');
        const [line] = treehouseRoofLines(s);
        assert.equal(line.id, `${TREEHOUSE_ROOF_LINE_PREFIX}${l.lot}-0`);
        assert.equal(line.y1, line.y2, 'flat');
        assert.equal(line.y1, Math.round(s.y - (1 - 0.064) * st.h), 'its y on the slab');
        assert.ok(line.x1 >= s.x - st.w / 2 && line.x2 <= s.x + st.w / 2, 'within the house');
        assert.ok(line.x1 < l.door.x && line.x2 > l.door.x, 'over the door');
        const sill = s.y - (1 - HANG_ART.gf02.sill) * st.h;
        assert.ok(Math.abs(l.door.y - PORCH_DOOR_FOOT - sill) <= 1);
        assert.ok(l.door.y - line.y1 > 200 && l.door.y - line.y1 < 260, `${l.lot}: ${l.door.y - line.y1} px over the porch at the door`);
        assert.deepEqual([line.pc_perm, line.item_perm, line.reachOpen], [-1, 0, true]);
        // The whole roof is over the porch: off either end is onto the boards.
        assert.ok(porchY(street, l.lot, line.x1 - 4) != null && porchY(street, l.lot, line.x2 + 4) != null, `${l.lot}: the porch under both ends`);
      }
    }
  });

  it('lotLayout\'s and lotStyled\'s lot give the same line, shifted into screen px by the street\'s bounds', () => {
    const street = STREETS[0];
    const l = street.treehouses.lots.find((x) => x.lot === 1125);
    const lay = lotLayout({ lot: l.lot, x: l.door.x, style: l.style }, l.floorY);
    assert.deepEqual(treehouseRoofLines(lay), treehouseRoofLines(lotStyled(l, '')));
    const [w] = treehouseRoofLines(lay);
    const [scr] = treehouseRoofLines(lay, { dx: -street.bounds.l, dy: -street.bounds.t });
    assert.deepEqual([scr.x1 + street.bounds.l, scr.y1 + street.bounds.t, scr.x2 + street.bounds.l], [w.x1, w.y1, w.x2]);
  });
});

describe('getting up and down, as a flat lot house\'s roof (r1008)', () => {
  const cases = STREETS.flatMap((street) => street.treehouses.lots.filter(hanging).map((l) => [street, l]));

  it('every lot drawn as the Plank Roof: from the porch at its door a plain jump (High Jumper III) lands back on the porch; a Baby Triple Jump at its best lands on the roof', () => {
    for (const [street, l] of cases) {
      const roof = treehouseRoofLines(lotStyled(l, 'gf02'));
      const lines = [...street.platforms, ...roof];
      for (const x of [l.door.x, Math.round((roof[0].x1 + roof[0].x2) / 2), roof[0].x1 + 10]) {
        const y = porchY(street, l.lot, x);
        const plain = jump(lines, x, y, HIGH_JUMPER_III, false);
        assert.ok(Math.abs(plain.y - y) <= 1.5, `${l.lot} x ${x}: a plain jump is back on the porch (${plain.y} vs ${y})`);
        const up = jump(lines, x, y, BABY_TRIPLE, true);
        assert.ok(up.onGround && Math.abs(up.y - roof[0].y1) <= 1.5, `${l.lot} x ${x}: on the roof (y ${up.y}, roof ${roof[0].y1})`);
      }
    }
  });

  it('edging off either end of the roof drops onto the porch; walking off at speed sails past it to the forest floor (no fall damage; the vine back up)', () => {
    for (const [street, l] of cases) {
      const [roof] = treehouseRoofLines(lotStyled(l, 'gf02'));
      const lines = [...street.platforms, roof];
      for (const dir of [-1, 1]) {
        const end = dir < 0 ? 'left' : 'right';
        const step = run(lines, { x: dir < 0 ? roof.x1 + 6 : roof.x2 - 6, y: roof.y1, vx: 0, vy: 0, onGround: true }, { dir, steer: STEP_OFF });
        const y = porchY(street, l.lot, step.x);
        assert.ok(step.onGround && y != null && Math.abs(step.y - y) <= 2, `${l.lot} edging off the ${end} end: on the porch (${step.x}, ${step.y})`);
        const ran = run(lines, { x: dir < 0 ? roof.x1 + 20 : roof.x2 - 20, y: roof.y1, vx: 0, vy: 0, onGround: true }, { dir, steer: 60, bounds: street.bounds });
        // Lane treeq: Pasha's Place's own ledges (and lot 1115's porch under 1105's right end) catch you before the forest floor does.
        const under = street.platforms.filter((p) => !String(p.id).startsWith(`plat_treehouse_${l.lot}_`) && ran.x >= Math.min(p.x1, p.x2) && ran.x <= Math.max(p.x1, p.x2)).map((p) => yOn(p, ran.x));
        assert.ok(ran.onGround && under.some((y) => Math.abs(ran.y - y) <= 2) && ran.y > roof.y1, `${street.tsid} ${l.lot} walking off the ${end} end: down on a street line below the roof (${ran.x}, ${ran.y})`);
        assert.ok(porchY(street, l.lot, ran.x) == null, `${l.lot} walking off the ${end} end: past its own porch`);
      }
    }
  });

  it('as any other style the roof is not there: the same Baby Triple Jump comes back down', () => {
    for (const [street, l] of cases) {
      for (const style of TREEHOUSE_PICKS.filter((s) => s !== 'gf02')) {
        const lines = [...street.platforms, ...treehouseRoofLines(lotStyled(l, style))];
        const y = porchY(street, l.lot, l.door.x);
        const body = jump(lines, l.door.x, y, BABY_TRIPLE, true);
        assert.ok(Math.abs(body.y - y) <= 1.5, `${l.lot} as ${style}: back on the porch`);
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/* The feature: the line follows the style drawn                        */
/* ------------------------------------------------------------------ */

const QUARTER = STREETS[0];
const B = QUARTER.bounds;
const GF02 = QUARTER.treehouses.lots.find((l) => l.style === 'gf02');
const OTHER = QUARTER.treehouses.lots.find((l) => l.style !== 'gf02');

/** A block's engine, as treehouse-style.test.js's, with the street's lines (screen px) in engine.platforms. */
function streetEngine(mode = 'solo') {
  const targets = new Set();
  const log = { toasts: [], data: {} };
  const mg = QUARTER.layers.find((l) => (l.id || l.name) === 'middleground');
  const decoViews = new Map(mg.decos.filter((d) => String(d.id).startsWith('treehouse_')).map((d) => {
    const spr = new Display();
    spr.x = d.x - B.l;
    spr.y = d.y - B.t;
    spr.visible = !d.hidden;
    return [d.id, spr];
  }));
  const climbWalls = QUARTER.ladders.map((x) => ({ id: x.id, x: x.x - B.l, yTop: x.y - x.h - B.t, yBot: x.y - B.t, source: 'ladder' }));
  const platforms = QUARTER.platforms.map((p) => ({ ...p, x1: p.x1 - B.l, x2: p.x2 - B.l, y1: p.y1 - B.t, y2: p.y2 - B.t }));
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), street: QUARTER, decoViews, climbWalls, platforms,
    player: { x: 0, y: 0 }, pc: { currants: 5000 },
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {}, toast: (t) => log.toasts.push(t), pushActivity() {}, playSound() {},
    busy: () => false, acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    homeShortcutsChanged() {},
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
/** The roof lines standing in the engine's lines, by lot (street px). */
const roofsOf = (engine) => Object.fromEntries(engine.platforms.filter((p) => String(p.id).startsWith(TREEHOUSE_ROOF_LINE_PREFIX)).map((p) => [Number(p.id.split('-')[2]), { x1: p.x1 + B.l, x2: p.x2 + B.l, y: p.y1 + B.t, roof: p.roof }]));
const want = (l) => { const [w] = treehouseRoofLines(lotStyled(l, 'gf02')); return { x1: w.x1, x2: w.x2, y: w.y1, roof: true }; };
const builtGf02 = (street) => Object.fromEntries(street.treehouses.lots.filter((l) => l.style === 'gf02').map((l) => [l.lot, want(l)]));

beforeEach(() => resetTreehouseForTests());

describe('solo: your own treehouse', () => {
  it('a lot built as the Plank Roof stands its roof whoever holds it (for sale too); the others none', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    assert.deepEqual(roofsOf(solo), builtGf02(QUARTER));
    assert.match(solo.log.data.treehouseRoofs, new RegExp(`^${GF02.lot}:`));
    // Drawn again (a refresh): still one line per roof, none doubled.
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    assert.equal(solo.platforms.filter((p) => String(p.id).startsWith(TREEHOUSE_ROOF_LINE_PREFIX)).length, Object.keys(builtGf02(QUARTER)).length);
  });

  it('picking the Plank Roof brings the roof; picking another style takes it away; back again brings it back (and a reload keeps it)', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore({ v: 2, held: { street: QUARTER.tsid, lot: OTHER.lot, paid: 2000 } }, solo);
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    assert.equal(roofsOf(solo)[OTHER.lot], undefined, `${OTHER.style}: no roof`);
    assert.equal(await setTreehouseStyle(solo, 'gf02'), true);
    assert.deepEqual(roofsOf(solo)[OTHER.lot], want(OTHER), 'Plank Roof: its roof');
    const saved = treehouseFeature.save();
    assert.equal(await setTreehouseStyle(solo, 'gf03'), true);
    assert.equal(roofsOf(solo)[OTHER.lot], undefined, 'Thatch: gone');
    // A reload with the Plank Roof saved.
    resetTreehouseForTests();
    const again = streetEngine();
    treehouseFeature.init(again);
    treehouseFeature.restore(saved, again);
    treehouseFeature.onStreetEnter(QUARTER, again);
    await settle();
    assert.deepEqual(roofsOf(again)[OTHER.lot], want(OTHER));
  });

  it('the Plank Roof lot\'s owner picking another style takes its roof away', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore({ v: 2, held: { street: QUARTER.tsid, lot: GF02.lot, paid: 2000 } }, solo);
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    assert.deepEqual(roofsOf(solo)[GF02.lot], want(GF02));
    assert.equal(await setTreehouseStyle(solo, 'gf05'), true);
    assert.equal(roofsOf(solo)[GF02.lot], undefined);
    assert.equal(await setTreehouseStyle(solo, 'gf02'), true);
    assert.deepEqual(roofsOf(solo)[GF02.lot], want(GF02));
  });

  it('every block: the lots built as the Plank Roof stand theirs', async () => {
    for (const street of STREETS) {
      resetTreehouseForTests();
      const e = streetEngine();
      e.street = street;
      e.platforms = street.platforms.map((p) => ({ ...p, x1: p.x1 - street.bounds.l, x2: p.x2 - street.bounds.l, y1: p.y1 - street.bounds.t, y2: p.y2 - street.bounds.t }));
      treehouseFeature.init(e);
      treehouseFeature.restore(undefined, e);
      treehouseFeature.onStreetEnter(street, e);
      const got = Object.fromEntries(e.platforms.filter((p) => String(p.id).startsWith(TREEHOUSE_ROOF_LINE_PREFIX)).map((p) => [Number(p.id.split('-')[2]), { x1: p.x1 + street.bounds.l, x2: p.x2 + street.bounds.l, y: p.y1 + street.bounds.t, roof: p.roof }]));
      // A block of Ground treehouses (Tii Street) has no Plank Roof, so no roof line.
      if (street.treehouses.lots.some(hanging)) assert.ok(Object.keys(got).length >= 1, street.tsid);
      assert.deepEqual(got, builtGf02(street), street.tsid);
    }
  });
});

describe('online: your own, and visiting another player\'s', () => {
  const rows = { style: '' };
  const site = (me) => ({
    street: QUARTER.tsid,
    lots: [{ lot: OTHER.lot, owner: { id: 7, name: 'Ada' }, showName: true, ...(rows.style ? { treeStyle: rows.style } : {}) }],
    held: { lot: null, apartment: null, treehouse: me === 7 ? { street: QUARTER.tsid, lot: OTHER.lot, paid: 2000, ...(rows.style ? { treeStyle: rows.style } : {}) } : null },
  });
  async function onlineBlock(me) {
    const mp = streetEngine('multiplayer');
    const handlers = {};
    const client = { me: { id: me }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: () => () => {}, send: () => true, emote: () => {} };
    mp.query = (hook) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? true : null);
    treehouseFeature.init(mp);
    treehouseFeature.restore(undefined, mp);
    const o = _treehouseOnline(mp);
    o.account = { quarter: async () => site(me), quarterLook: async (change) => ({ status: 'saved', treeStyle: change.treeStyle }) };
    treehouseFeature.onStreetEnter(QUARTER, mp);
    for (let i = 0; i < 4; i++) await settle();
    return { mp, overlay: async (e) => { handlers.overlay?.({ e, id: 99 }); for (let i = 0; i < 4; i++) await settle(); } };
  }

  it('the owner picks the Plank Roof: the roof is theirs to stand on, and goes when they pick another', async () => {
    rows.style = '';
    const { mp } = await onlineBlock(7);
    assert.equal(roofsOf(mp)[OTHER.lot], undefined);
    assert.equal(await setTreehouseStyle(mp, 'gf02'), true);
    assert.deepEqual(roofsOf(mp)[OTHER.lot], want(OTHER));
    assert.equal(await setTreehouseStyle(mp, OTHER.style), true);
    assert.equal(roofsOf(mp)[OTHER.lot], undefined);
  });

  it('a visitor stands on the roof of another player\'s Plank Roof, and it goes when its owner changes style (no reload)', async () => {
    rows.style = 'gf02';
    const { mp, overlay } = await onlineBlock(30);
    assert.deepEqual(roofsOf(mp)[OTHER.lot], want(OTHER), 'the owner\'s pick, as the site tells everyone');
    assert.deepEqual(roofsOf(mp)[GF02.lot], want(GF02), 'a lot nobody holds built as the Plank Roof');
    rows.style = 'gf06';
    await overlay('quarter_lot');
    assert.equal(roofsOf(mp)[OTHER.lot], undefined, 'Beehive: gone');
    assert.deepEqual(roofsOf(mp)[GF02.lot], want(GF02));
  });
});
