/**
 * Lane treestyle (Austin 2026-12-07: "Is it possible there are different treehouse styles from Glitch? If so can we
 * allow folks to customize their treehouse to pick one of the different styles?"; ours, inventions
 * treehouse-change-style). Glitch had nine treehouses (inc_data_pols_prod.js 178-274: gf01..gf09, LHang, RHang and
 * Ground) and never let an owner change one; here the owner picks any of the six hanging ones for their lot, free.
 *
 * - js/treehouse.js: the picks, their names, the slice's `treeStyle` (none: the lot's own).
 * - js/treehouse-quarter.js lotStyled: every lot of every block drawn as every pick keeps its door on the lot's door,
 *   its sill on the porch's walk line, its pine through its trunk piece and its vine at the porch's open end.
 * - The built blocks: both ends' vines, the other end's hidden; the porch lines the same for every style.
 * - features/treehouse-feature.js: solo and online, the pick drawn on the lot (house, pine, vine, ladder), saved
 *   (the slice, the site's look route), and seen by a visitor; lots nobody changed keep their look.
 *
 * The site's half (tree_style, quarter/look, the block answer, the Homes page) is in treehouse-site.test.js.
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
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

const { TREEHOUSE_BLOCKS, TREEHOUSE_PICKS, TREEHOUSE_STYLES, TREEHOUSE_STYLE_NAMES, TREEHOUSE_TEXT, isTreehousePick, normalizeTreehouseHeld, normalizeTreehouseSlice, treehouseLot } = await import('../public/js/treehouse.js?v=da61bcbe');
const { HANG_ART, PORCH_DOOR_FOOT, QUARTER_ART, floorYAt, lotStyled, vineSideOf } = await import('../public/js/treehouse-quarter.js?v=33bd457f');
const { treehouseFeature, resetTreehouseForTests, setTreehouseStyle, _treehouseOnline } = await import('../public/js/features/treehouse-feature.js?v=aaede561');
const { treehousePickerCards } = await import('../public/js/ui/treehouse-picker.js?v=8d259808');

/** Every block's street JSON as built (two or more once more blocks are built: nothing here is the 1100's alone). */
// Lane treeq: the hanging quarters' blocks (Tii Street's ground block: tests/treehouse-quarters-treeq.test.js).
const STREETS = TREEHOUSE_BLOCKS.map((b) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${b.tsid}.json`), 'utf8'))).filter((s) => !['ground', 'tall'].includes(s.treehouses.layout)); // the tall block: tests/treehouse-tall-i1649.test.js
const settle = () => new Promise((r) => setTimeout(r, 0));
const mg = (street) => street.layers.find((l) => (l.id || l.name) === 'middleground');
const porchLine = (street, lot) => street.platforms.filter((p) => String(p.id).startsWith(`plat_treehouse_${lot}_`));
const r1 = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);

describe('the picks (js/treehouse.js)', () => {
  it('the six hanging treehouses, each named and with its art (CC0 decos); the Ground ones are not offered', () => {
    assert.deepEqual(TREEHOUSE_PICKS, ['gf01', 'gf02', 'gf03', 'gf04', 'gf05', 'gf06']);
    for (const id of TREEHOUSE_PICKS) {
      assert.ok(HANG_ART[id], `${id} hangs`);
      assert.ok(TREEHOUSE_STYLE_NAMES[id], `${id} named`);
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${TREEHOUSE_STYLES[id].sprite}.webp`)), `${id} art`);
    }
    for (const id of ['gf07', 'gf08', 'gf09', 'treehouse_oak', '', null]) assert.equal(isTreehousePick(id), false, String(id));
  });

  it('the slice: `treeStyle` kept when it is a pick other than the lot\'s own, `style` the one drawn', () => {
    const street = TREEHOUSE_BLOCKS[0].tsid;
    const lot = TREEHOUSE_BLOCKS[0].lots[3];
    const own = normalizeTreehouseHeld({ street, lot: lot.lot });
    assert.equal(own.style, lot.style, 'no pick: the lot\'s own');
    assert.equal(own.treeStyle, undefined);
    const other = TREEHOUSE_PICKS.find((s) => s !== lot.style);
    assert.deepEqual(normalizeTreehouseHeld({ street, lot: lot.lot, treeStyle: other }), { street, lot: lot.lot, style: other, treeStyle: other });
    assert.equal(normalizeTreehouseHeld({ street, lot: lot.lot, treeStyle: lot.style }).treeStyle, undefined, 'its own is no pick');
    assert.equal(normalizeTreehouseHeld({ street, lot: lot.lot, treeStyle: 'gf09' }).style, lot.style, 'a Ground one is refused');
    assert.equal(normalizeTreehouseHeld({ street, lot: lot.lot, style: other }).style, lot.style, 'a saved `style` alone changes nothing');
    const again = normalizeTreehouseSlice({ v: 2, held: normalizeTreehouseHeld({ street, lot: lot.lot, treeStyle: other }) });
    assert.equal(again.held.style, other, 'a reload keeps it');
  });
});

describe('every lot drawn as every pick (treehouse-quarter lotStyled)', () => {
  for (const street of STREETS) {
    for (const l of street.treehouses.lots) {
      it(`${street.tsid} ${l.lot}: the door on the lot's door, the sill on the porch, the pine through the trunk, the vine at the open end`, () => {
        const line = porchLine(street, l.lot);
        assert.ok(line.length >= 5, 'the porch walk line is built');
        const atDoor = floorYAt(line, l.door.x);
        // The walk line meets the door's foot (the line re-derived from Glitch's boards, #1060).
        r1(atDoor, l.door.y, 'the porch line at the door');
        for (const style of TREEHOUSE_PICKS) {
          const s = lotStyled(l, style);
          const art = HANG_ART[style];
          const st = TREEHOUSE_STYLES[style];
          assert.equal(s.sprite, st.sprite);
          assert.deepEqual([s.w, s.h], [st.w, st.h], `${style}: Glitch's asset size`);
          r1(s.x + (art.doorX - 0.5) * st.w, l.door.x, `${style}: the door's middle`);
          r1(s.y - (1 - art.sill) * st.h, l.door.y - PORCH_DOOR_FOOT, `${style}: the sill`);
          const trunk = s.x + (art.trunkX - 0.5) * st.w;
          const pineTrunk = s.pineX + (QUARTER_ART.pine.trunkX - 0.5) * QUARTER_ART.pine.w;
          r1(pineTrunk, trunk, `${style}: the pine's trunk through the house's`);
          assert.equal(s.trunkSide, art.trunkX > 0.5 ? 'right' : 'left');
          const side = vineSideOf(style);
          assert.deepEqual(s.vine, { x: l.vines[side].x, top: l.vines[side].top }, `${style}: the vine at the open end`);
          assert.ok(side === 'left' ? s.vine.x < l.door.x : s.vine.x > l.door.x, `${style}: away from the trunk`);
        }
      });
    }
  }

  it('the lot\'s own style (and anything that is no pick) is the lot as built: existing lots keep their look', () => {
    for (const street of STREETS) {
      for (const l of street.treehouses.lots) {
        for (const style of [l.style, '', 'gf09', undefined]) {
          const s = lotStyled(l, style);
          assert.deepEqual([s.style, s.sprite, s.x, s.y, s.w, s.h, s.trunkSide, s.vine, s.pineX], [l.style, l.sprite, l.x, l.y, l.w, l.h, l.trunkSide, l.vine, l.pine.x]);
        }
      }
    }
  });

  it('built: both ends\' vines, the other end hidden; the ladder at the built end; the pine where its own style has it', () => {
    for (const street of STREETS) {
      const decos = new Map(mg(street).decos.map((d) => [d.id, d]));
      for (const l of street.treehouses.lots) {
        const own = vineSideOf(l.style);
        const other = own === 'left' ? 'right' : 'left';
        assert.ok(l.vines[own].ids.length && l.vines[other].ids.length);
        for (const id of l.vines[own].ids) assert.equal(decos.get(id)?.hidden, undefined, id);
        for (const id of l.vines[other].ids) assert.equal(decos.get(id)?.hidden, true, id);
        const ladder = street.ladders.find((x) => x.id === `ladder_treehouse_${l.lot}`);
        assert.deepEqual([ladder.x, ladder.y, ladder.h], [l.vines[own].x, l.vines[own].bottom, l.vines[own].bottom - l.vines[own].top]);
        assert.equal(decos.get(`treehouse_pine_${l.lot}`).x, l.pine.x);
        // Each vine stands on the forest floor under it.
        for (const v of Object.values(l.vines)) assert.ok(v.bottom > v.top + 200, 'a vine reaches down from the porch');
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

const QUARTER = STREETS[0];
const B = QUARTER.bounds;

/** The block's built deco sprites (engine.decoViews) and climb walls (engine.climbWalls), as game.js keeps them. */
function streetEngine(mode = 'solo') {
  const targets = new Set();
  const log = { toasts: [], data: {} };
  const decoViews = new Map(mg(QUARTER).decos.filter((d) => String(d.id).startsWith('treehouse_')).map((d) => {
    const spr = new Display();
    spr.x = d.x - B.l;
    spr.y = d.y - B.t;
    spr.visible = !d.hidden;
    return [d.id, spr];
  }));
  const climbWalls = QUARTER.ladders.map((x) => ({ id: x.id, x: x.x - B.l, yTop: x.y - x.h - B.t, yBot: x.y - B.t, source: 'ladder' }));
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), street: QUARTER, decoViews, climbWalls,
    player: { x: 0, y: 0 }, pc: { currants: 5000 },
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() { log.saved = (log.saved || 0) + 1; }, toast: (t) => log.toasts.push(t), pushActivity() {}, playSound() {},
    busy: () => false, acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    homeShortcutsChanged() {},
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.classId === 'treehouse_door' && t.state.lot === lot);
const styles = (engine) => Object.fromEntries(String(engine.log.data.treehouseStyles || '').split(',').filter(Boolean).map((p) => p.split(':')).map(([l, s]) => [Number(l), s]));

/** What the street shows for a lot: its door's art and place, the pine's x, the vines shown, the ladder's x. */
function shown(engine, lot) {
  const l = QUARTER.treehouses.lots.find((x) => x.lot === lot);
  const door = doorOf(engine, lot);
  const visible = (side) => l.vines[side].ids.every((id) => engine.decoViews.get(id).visible);
  return {
    sprite: door.sprite,
    pineX: engine.decoViews.get(`treehouse_pine_${lot}`).x + B.l,
    vine: visible('left') && !visible('right') ? 'left' : visible('right') && !visible('left') ? 'right' : 'both?',
    ladderX: engine.climbWalls.find((w) => w.id === `ladder_treehouse_${lot}`).x + B.l,
  };
}

/** The lot's expected look as `style` (lotStyled). */
function expected(lot, style) {
  const l = QUARTER.treehouses.lots.find((x) => x.lot === lot);
  const s = lotStyled(l, style);
  const side = vineSideOf(s.style);
  return { pineX: s.pineX, vine: side, ladderX: l.vines[side].x, sprite: s.sprite };
}

beforeEach(() => resetTreehouseForTests());

describe('Change your treehouse, solo (the slice)', () => {
  /** The 1135 (a player's question): RHang 02, the tall one; its owner turns it into a hanging-left one and back. */
  const LOT = QUARTER.treehouses.lots[3].lot;
  const OWN = QUARTER.treehouses.lots[3].style;
  const OTHER_SIDE = TREEHOUSE_PICKS.find((s) => vineSideOf(s) !== vineSideOf(OWN));

  it('your door\'s menu has Change your treehouse; another\'s and an empty one\'s do not', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore({ v: 2, held: { street: QUARTER.tsid, lot: LOT, paid: 2000 } }, solo);
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    const verb = treehouseFeature.verbsFor(doorOf(solo, LOT), solo).find((v) => v.id === 'treehouse_style');
    assert.equal(verb?.label, TREEHOUSE_TEXT.styleVerb);
    assert.equal(verb.enabled, true);
    const empty = QUARTER.treehouses.lots.find((l) => l.lot !== LOT).lot;
    assert.equal(treehouseFeature.verbsFor(doorOf(solo, empty), solo).some((v) => v.id === 'treehouse_style'), false);
  });

  it('a pick redraws the lot (house, pine, vine and its ladder), is saved, and comes back after a reload; the other lots keep theirs', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore({ v: 2, held: { street: QUARTER.tsid, lot: LOT, paid: 2000 } }, solo);
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    const before = styles(solo);
    assert.deepEqual(before, Object.fromEntries(QUARTER.treehouses.lots.map((l) => [l.lot, l.style])), 'every lot its own');
    const { sprite: s0, ...own0 } = shown(solo, LOT);
    assert.equal(s0.label, 'treehouse-door');
    assert.deepEqual(own0, (({ sprite, ...e }) => e)(expected(LOT, OWN)));
    assert.equal(await setTreehouseStyle(solo, OTHER_SIDE), true);
    await settle();
    assert.equal(styles(solo)[LOT], OTHER_SIDE);
    const { sprite: s1, ...now } = shown(solo, LOT);
    assert.deepEqual(now, (({ sprite, ...e }) => e)(expected(LOT, OTHER_SIDE)), 'the pine, the vine and the ladder moved to the style\'s side');
    assert.notEqual(now.vine, own0.vine);
    for (const l of QUARTER.treehouses.lots) if (l.lot !== LOT) assert.equal(styles(solo)[l.lot], l.style, `${l.lot} untouched`);
    assert.match(solo.log.toasts.at(-1), new RegExp(TREEHOUSE_STYLE_NAMES[OTHER_SIDE]));
    const saved = treehouseFeature.save();
    assert.equal(saved.held.treeStyle, OTHER_SIDE);
    // A reload: the slice draws it again.
    resetTreehouseForTests();
    const again = streetEngine();
    treehouseFeature.init(again);
    treehouseFeature.restore(saved, again);
    treehouseFeature.onStreetEnter(QUARTER, again);
    await settle();
    assert.equal(styles(again)[LOT], OTHER_SIDE);
    // Back to the lot's own: no pick kept.
    assert.equal(await setTreehouseStyle(again, OWN), true);
    await settle();
    assert.equal(treehouseFeature.save().held.treeStyle, undefined);
    assert.deepEqual((({ sprite, ...e }) => e)(shown(again, LOT)), own0);
  });

  it('a Ground one, a made-up one or no treehouse: nothing changes', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    assert.equal(await setTreehouseStyle(solo, 'gf02'), false, 'none held');
    treehouseFeature.restore({ v: 2, held: { street: QUARTER.tsid, lot: LOT } }, solo);
    assert.equal(await setTreehouseStyle(solo, 'gf09'), false);
    assert.equal(await setTreehouseStyle(solo, 'treehouse_oak'), false);
    assert.equal(treehouseFeature.treehouseHeld().style, OWN);
  });

  it('the window\'s cards: the six, the one drawn pressed, the lot\'s own marked', () => {
    const cards = treehousePickerCards('gf04', 'gf05');
    assert.deepEqual(cards.map((c) => c.id), TREEHOUSE_PICKS);
    assert.deepEqual(cards.filter((c) => c.pressed).map((c) => c.id), ['gf04']);
    assert.deepEqual(cards.filter((c) => c.own).map((c) => c.id), ['gf05']);
    for (const c of cards) assert.ok(existsSync(join(root, 'public', c.img)), c.img);
  });
});

describe('Change your treehouse, online (the site keeps it; the block sees it)', () => {
  const [A, Bo, Cy] = QUARTER.treehouses.lots;
  const pick = (l) => TREEHOUSE_PICKS.find((s) => vineSideOf(s) !== vineSideOf(l.style));

  /** An online page on the block: the site's block answer (a function, read each time) and a fake realtime client. */
  async function onlineBlock(answer, me) {
    const mp = streetEngine('multiplayer');
    const handlers = {};
    const emotes = [];
    const client = { me: { id: me }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: () => () => {}, send: () => true, emote: (e) => { emotes.push(e); } };
    mp.query = (hook) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? true : null);
    treehouseFeature.init(mp);
    treehouseFeature.restore(undefined, mp);
    const looks = [];
    const o = _treehouseOnline(mp);
    o.account = { quarter: async () => answer(), quarterLook: async (change) => { looks.push(change); return { status: 'saved', treeStyle: change.treeStyle }; } };
    treehouseFeature.onStreetEnter(QUARTER, mp);
    for (let i = 0; i < 4; i++) await settle();
    return { mp, emotes, looks, overlay: async (e) => { handlers.overlay?.({ e, id: 99 }); for (let i = 0; i < 4; i++) await settle(); } };
  }

  /** The site's rows: Ada (7) on the first lot with `adaStyle`, Bo (8) on the second with none. */
  const rows = { adaStyle: '' };
  const site = (me) => ({
    street: QUARTER.tsid,
    lots: [
      { lot: A.lot, owner: { id: 7, name: 'Ada' }, showName: true, ...(rows.adaStyle ? { treeStyle: rows.adaStyle } : {}) },
      { lot: Bo.lot, owner: { id: 8, name: 'Bo' }, showName: true },
    ],
    held: { lot: null, apartment: null, treehouse: me === 7 ? { street: QUARTER.tsid, lot: A.lot, paid: 2000, ...(rows.adaStyle ? { treeStyle: rows.adaStyle } : {}) } : me === 8 ? { street: QUARTER.tsid, lot: Bo.lot, paid: 2000 } : null },
  });

  it('the owner\'s pick goes to the site (quarter/look kind treehouse), is drawn, and the block is told', async () => {
    rows.adaStyle = '';
    const { mp, emotes, looks } = await onlineBlock(() => site(7), 7);
    assert.equal(doorOf(mp, A.lot).state.owned, true);
    assert.equal(styles(mp)[A.lot], A.style);
    assert.equal(await setTreehouseStyle(mp, pick(A)), true);
    assert.deepEqual(looks.at(-1), { kind: 'treehouse', treeStyle: pick(A) });
    assert.deepEqual(emotes, ['quarter_lot']);
    assert.equal(styles(mp)[A.lot], pick(A));
    assert.deepEqual((({ sprite, ...e }) => e)(shown(mp, A.lot)), (({ sprite, ...e }) => e)(expected(A.lot, pick(A))));
    // Back to its own: '' to the site.
    assert.equal(await setTreehouseStyle(mp, A.style), true);
    assert.deepEqual(looks.at(-1), { kind: 'treehouse', treeStyle: '' });
  });

  it('a visitor on the block sees the pick, and reads it again when the owner changes it (the quarter_lot word)', async () => {
    rows.adaStyle = pick(A);
    const { mp, overlay } = await onlineBlock(() => site(30), 30);
    assert.equal(styles(mp)[A.lot], pick(A), 'the pick, as the site tells everyone');
    assert.deepEqual((({ sprite, ...e }) => e)(shown(mp, A.lot)), (({ sprite, ...e }) => e)(expected(A.lot, pick(A))));
    assert.equal(styles(mp)[Bo.lot], Bo.style, 'Bo picked none: his lot\'s own');
    assert.equal(styles(mp)[Cy.lot], Cy.style, 'a lot nobody holds: its own');
    rows.adaStyle = '';
    await overlay('quarter_lot');
    assert.equal(styles(mp)[A.lot], A.style, 'back to its own without a reload');
    assert.deepEqual((({ sprite, ...e }) => e)(shown(mp, A.lot)), (({ sprite, ...e }) => e)(expected(A.lot, A.style)));
  });

  it('the owner\'s own page draws the pick from the site\'s held treehouse; a site word that is no pick draws the lot\'s own', async () => {
    rows.adaStyle = pick(A);
    const { mp } = await onlineBlock(() => site(7), 7);
    assert.equal(treehouseFeature.treehouseHeld().treeStyle, pick(A));
    assert.equal(styles(mp)[A.lot], pick(A));
    rows.adaStyle = 'gf09';
    resetTreehouseForTests();
    const again = await onlineBlock(() => site(30), 30);
    assert.equal(styles(again.mp)[A.lot], A.style);
  });
});

describe('every block keeps its lots\' own styles (treehouse.js)', () => {
  it('the built lots are the block\'s own (treehouseLot), so a lot nobody changed looks as it did', () => {
    for (const street of STREETS) {
      for (const l of street.treehouses.lots) assert.equal(l.style, treehouseLot(street.tsid, l.lot).style);
    }
  });
});
