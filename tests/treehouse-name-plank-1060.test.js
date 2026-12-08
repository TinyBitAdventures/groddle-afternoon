/**
 * #1060 (Wren: "So far my name does not appear outside the tree house regardless of choosing show or hide my
 * name"; Austin 2026-12-07 picked the plank from four mockups): an owner who shows their name has it on Tiny
 * Speck's blank plank under their porch's open end, and the door's hint says "<Name>'s treehouse"; a hidden
 * name has neither, for everyone. Online the block's rows carry each owner's showName (site src/Quarter.php,
 * kind "treehouse"), and a flip is said on the block with the emote word QUARTER_LOT_WORD so every visitor
 * reads the block again. js/treehouse-name-plank.js, features/treehouse-feature.js.
 *
 * The first describe needs only the feature (it failed on main before the fix: no plank, a plain hint).
 *
 * Run: node --test tests/treehouse-name-plank-1060.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

/** A Text that measures itself: Nunito 700 is about 0.62 em a letter (a W about 0.95), lines 1.3 em. */
class MeasuredText extends Display {
  constructor(o = {}) {
    super();
    this.text = String(o.text ?? '');
    const size = Number(o.style?.fontSize) || 14;
    const lines = this.text.split('\n');
    const em = (s) => [...s].reduce((n, c) => n + (c === 'W' || c === 'M' ? 0.95 : c === ' ' ? 0.28 : 0.62), 0);
    this.width = Math.max(...lines.map(em)) * size;
    this.height = lines.length * size * 1.3;
    const self = this;
    this.scale = { x: 1, y: 1, set(a, b = a) { this.x = a; this.y = b; self.width *= a; self.height *= b; } };
  }
}
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Text: MeasuredText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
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

const { TREEHOUSE_BLOCKS } = await import('../public/js/treehouse.js?v=e897486d');
const { treehouseFeature, resetTreehouseForTests, _treehouseOnline } = await import('../public/js/features/treehouse-feature.js?v=afc5d245');
const { LISTING_DAY_MS, LISTING_EPOCH_MS } = await import('../public/js/treehouse-listing.js?v=b99c9e71');
// The plank's own module (absent before the fix: the first two describes are the red check, run without it).
const { TREEHOUSE_PLANK, plankAt, plankFit, plankName, plankTextPose, plankTwoLines, plankWords, treehousePlankView } = await import('../public/js/treehouse-name-plank.js?v=dff9b5e9');

const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const QUARTER = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${BLOCK}.json`), 'utf8'));
const settle = () => new Promise((r) => setTimeout(r, 0));
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const realNow = Date.now;

function streetEngine(mode = 'solo') {
  const targets = new Set();
  const log = { toasts: [], data: {}, queries: [] };
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), street: QUARTER,
    player: { x: 0, y: 0 }, pc: { currants: 5000 },
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {}, toast: (t) => log.toasts.push(t), pushActivity() {}, playSound() {},
    busy: () => false, acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.classId === 'treehouse_door' && t.state.lot === lot);
const planks = (engine) => engine.entityLayer.children.filter((c) => c.treehousePlank === true && !c.destroyed);
const nameVerb = (engine, lot) => treehouseFeature.verbsFor(doorOf(engine, lot), engine).find((v) => v.id === 'treehouse_name');

async function soloBlock(held, pc = {}) {
  const solo = streetEngine();
  Object.assign(solo.pc, pc);
  treehouseFeature.init(solo);
  treehouseFeature.restore({ v: 2, held }, solo);
  treehouseFeature.onStreetEnter(QUARTER, solo);
  await settle();
  return solo;
}

/** An online page: a fake realtime client (its handlers, emotes sent) and the site's block answer (a function: read each time). */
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
  o.account = { quarter: async () => answer(), quarterLook: async (change) => { looks.push(change); return { status: 'saved' }; } };
  treehouseFeature.onStreetEnter(QUARTER, mp);
  for (let i = 0; i < 4; i++) await settle();
  return { mp, handlers, emotes, looks, overlay: async (e) => { handlers.overlay?.({ e, id: 99 }); for (let i = 0; i < 4; i++) await settle(); } };
}

beforeEach(() => resetTreehouseForTests());

describe('#1060: show my name puts it outside the treehouse; hide takes it away', () => {
  it('solo: a plank under the porch and "Your treehouse" while shown; nothing while hidden; back again', async () => {
    const solo = await soloBlock({ street: BLOCK, lot: 1125, paid: 2000 });
    assert.equal(solo.log.data.treehousePlanks, '1125:You', 'the plank is drawn with your name');
    assert.equal(planks(solo).length, 1);
    assert.equal(doorOf(solo, 1125).label, 'Your treehouse');
    assert.equal(doorOf(solo, 1125).subtitle, 'Into your treehouse', 'the verb stays');
    treehouseFeature.runVerb(doorOf(solo, 1125), 'treehouse_name', solo);
    await settle();
    await settle();
    assert.equal(solo.log.data.treehousePlanks, '', 'hidden: no plank');
    assert.equal(planks(solo).length, 0);
    assert.equal(doorOf(solo, 1125).label, 'Treehouse', 'hidden: the plain treehouse');
    treehouseFeature.runVerb(doorOf(solo, 1125), 'treehouse_name', solo);
    await settle();
    await settle();
    assert.equal(solo.log.data.treehousePlanks, '1125:You');
  });

  it('solo with a name of its own: the hint is "<Name>\'s treehouse"', async () => {
    const solo = await soloBlock({ street: BLOCK, lot: 1125, paid: 2000 }, { name: 'Wren' });
    assert.equal(solo.log.data.treehousePlanks, '1125:Wren');
    assert.equal(doorOf(solo, 1125).label, "Wren's treehouse");
  });

  it('a hidden name stays hidden after a reload (the save keeps it)', async () => {
    const solo = await soloBlock({ street: BLOCK, lot: 1125, paid: 2000, showName: false });
    assert.equal(solo.log.data.treehousePlanks, '');
    assert.equal(doorOf(solo, 1125).label, 'Treehouse');
  });
});

describe('#1060 online: every visitor sees each owner\'s plank from the site, and a flip without a reload', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });
  const mine = { street: BLOCK, lot: 1145, style: 'gf05', paid: 2000 };
  const site = (me = 30) => ({
    lots: [
      { lot: 1115, owner: { id: 9, name: 'Wandering Brambleby' }, showName: true },
      { lot: 1135, owner: { id: 11, name: null, hidden: true }, showName: false },
      // A buddy (or a key holder) is told a hidden name; the plank still stays away, the same for everyone.
      { lot: 1155, owner: { id: 12, name: 'Buddy' }, showName: false },
      { lot: 1145, owner: { id: 7, name: 'Wren' }, showName: true },
    ],
    held: { lot: null, apartment: null, treehouse: me === 7 ? mine : null },
  });

  it("a visitor: the shown names on planks and in the hint; hidden ones plain (a buddy's keeps Owned by)", async () => {
    const { mp } = await onlineBlock(() => site(30), 30);
    assert.equal(mp.log.data.treehousePlanks, '1115:Wandering Brambleby|1145:Wren');
    assert.equal(doorOf(mp, 1115).label, "Wandering Brambleby's treehouse");
    assert.equal(doorOf(mp, 1115).subtitle, '', 'the label names the owner, so no Owned by line (LocationRenderer.as 2074)');
    assert.equal(doorOf(mp, 1135).label, '1135 Doon Way Treehouses');
    assert.equal(doorOf(mp, 1135).subtitle, '');
    assert.equal(doorOf(mp, 1155).label, '1155 Doon Way Treehouses', 'hidden: no name in the label for anyone');
    assert.equal(doorOf(mp, 1155).subtitle, 'Owned by Buddy', 'the site told this buddy; the hover keeps it');
  });

  it('the owner: their own plank and "<Name>\'s treehouse"; hiding sends the site the change, takes the plank and tells the block', async () => {
    const { mp, emotes, looks } = await onlineBlock(() => site(7), 7);
    assert.equal(doorOf(mp, 1145).state.owned, true);
    assert.equal(doorOf(mp, 1145).label, "Wren's treehouse");
    assert.equal(doorOf(mp, 1145).subtitle, 'Into your treehouse');
    assert.equal(nameVerb(mp, 1145).label, 'Hide my name on the porch');
    treehouseFeature.runVerb(doorOf(mp, 1145), 'treehouse_name', mp);
    for (let i = 0; i < 4; i++) await settle();
    assert.deepEqual(looks.at(-1), { kind: 'treehouse', showName: false });
    assert.deepEqual(emotes, ['quarter_lot']);
    assert.equal(mp.log.data.treehousePlanks, '1115:Wandering Brambleby');
    assert.equal(doorOf(mp, 1145).label, 'Treehouse');
    assert.equal(nameVerb(mp, 1145).label, 'Show my name on the porch');
  });

  it('a visitor on the block reads it again when the owner flips (the quarter_lot word), no reload', async () => {
    const rows = site();
    const { mp, overlay } = await onlineBlock(() => rows, 30);
    assert.match(mp.log.data.treehousePlanks, /1145:Wren/);
    rows.lots.find((l) => l.lot === 1145).showName = false;
    await overlay('quarter_lot');
    assert.equal(mp.log.data.treehousePlanks, '1115:Wandering Brambleby');
    assert.equal(doorOf(mp, 1145).label, '1145 Doon Way Treehouses');
    rows.lots.find((l) => l.lot === 1145).showName = true;
    await overlay('quarter_lot');
    assert.match(mp.log.data.treehousePlanks, /1145:Wren/);
    await overlay('letter_a');
    assert.match(mp.log.data.treehousePlanks, /1145:Wren/, 'other words change nothing');
  });
});

describe('the plank (js/treehouse-name-plank.js): long names fit, on the porch end', () => {
  const P = TREEHOUSE_PLANK;
  const room = (v) => ({ w: v.boardW * P.roomW + 0.5, h: v.boardH * P.roomH + 0.5 });
  const textOf = (v) => v.children.find((c) => typeof c.text === 'string');
  const lot = QUARTER.treehouses.lots.find((l) => l.lot === 1145);

  it('words: shown names trimmed and cut to the longest character name; hidden or empty is none', () => {
    assert.equal(plankWords({ name: '  Wren  ' }), 'Wren');
    assert.equal(plankWords({ name: 'Wren', showName: false }), '');
    assert.equal(plankWords({ name: '' }), '');
    assert.equal(plankName('A'.repeat(30)).length, P.nameMax);
    assert.equal(plankTwoLines('Wandering Brambleby'), 'Wandering\nBrambleby');
    assert.equal(plankTwoLines('Wren'), '');
  });

  for (const name of ['Wren', 'Wandering Brambleby', 'WWWWWWWWW WWWWWWWWW', 'WWWWWWWWWWWWWWWWWWW', 'Mm Mm Mm Mm Mm Mm M']) {
    it(`"${name}" (${name.length} characters) stays on the board`, () => {
      const v = treehousePlankView(testPixi, name, lot, QUARTER.bounds);
      const t = textOf(v);
      const r = room(v);
      assert.ok(t.width <= r.w, `${t.width} wide in ${r.w}`);
      assert.ok(t.height <= r.h, `${t.height} tall in ${r.h}`);
      assert.ok(v.boardW >= P.w && v.boardW <= P.wMax);
      if (name.length <= 8) assert.equal(v.textScale, 1, 'a short name at full size');
    });
  }

  it('a long name with a space takes two lines bigger than one shrunk line', () => {
    const v = treehousePlankView(testPixi, 'WWWWWWWWW WWWWWWWWW', lot, QUARTER.bounds);
    assert.equal(v.lines, 2);
    const one = plankFit({ w: 19 * 14 * 0.95, h: 18 }, null);
    assert.ok(v.textScale > one.scale);
  });

  it('under the porch at its open end, toward the house; a wider plank keeps its outer edge', () => {
    for (const l of QUARTER.treehouses.lots) {
      const a = plankAt(l, QUARTER.bounds);
      const vx = l.vine.x - QUARTER.bounds.l;
      const openRight = l.trunkSide === 'left';
      assert.equal(a.x, Math.round(vx + (openRight ? -P.inward : P.inward)), `lot ${l.lot}`);
      assert.equal(a.y, Math.round(l.vine.top - QUARTER.bounds.t + P.drop));
      const wide = plankAt(l, QUARTER.bounds, P.wMax);
      const edge = (p) => (openRight ? p.x + p.w / 2 : p.x - p.w / 2);
      assert.ok(Math.abs(edge(wide) - edge(a)) <= 1, `lot ${l.lot}: the outer edge stays`);
    }
  });

  it("the art is Tiny Speck's plank, in the deco manifest's folder", () => {
    assert.ok(readFileSync(join(root, 'public', P.art)).length > 1000);
    assert.equal(P.artW / P.artH, 722 / 267);
  });
});

const { PLANK_ART, measurePlank, webpPixels } = await import('../tools/measure-plank-angle.mjs');
const PLANK_PX = webpPixels(PLANK_ART);

describe("the words follow the plank's slant (Austin 2026-12-07: \"not quite rotated enough\")", () => {
  const P = TREEHOUSE_PLANK;
  const lot = QUARTER.treehouses.lots.find((l) => l.lot === 1145);
  const textOf = (v) => v.children.find((c) => typeof c.text === 'string');
  const deg = (r) => (r * 180) / Math.PI;

  it('the text angle is the slant measured from the art (mean of its top and bottom edges), within 0.5 degrees', { skip: PLANK_PX ? false : 'needs dwebp' }, () => {
    const m = measurePlank(PLANK_PX);
    assert.ok(Math.abs(m.topDeg - m.bottomDeg) < 1.5, `the edges agree: ${m.topDeg} and ${m.bottomDeg}`);
    assert.ok(Math.abs(deg(m.angle) - deg(P.angle)) < 0.05, 'TREEHOUSE_PLANK.angle is the measure (tools/measure-plank-angle.mjs --check)');
    assert.ok(Math.abs(m.faceX - P.faceX) < 0.002 && Math.abs(m.faceY - P.faceY) < 0.002, 'and the face between the nails');
    for (const name of ['Wren', 'Wandering Brambleby', 'WWWWWWWWW WWWWWWWWW']) {
      const v = treehousePlankView(testPixi, name, lot, QUARTER.bounds);
      const t = textOf(v);
      assert.ok(Math.abs(deg(t.rotation) - deg(m.angle)) <= 0.5, `${name}: words at ${deg(t.rotation)} deg, plank ${deg(m.angle)} deg`);
      // Centred on the face between the nails, at the board's drawn size.
      assert.ok(Math.abs(t.x - (m.faceX - 0.5) * v.boardW) <= 0.5 && Math.abs(t.y - (m.faceY - 0.5) * v.boardH) <= 0.5, `${name}: on the face`);
      const nails = { l: (m.nails.left / PLANK_PX.w - 0.5) * v.boardW, r: (m.nails.right / PLANK_PX.w - 0.5) * v.boardW };
      assert.ok(Math.abs(t.x - (nails.l + nails.r) / 2) <= 0.5, `${name}: halfway between the nails`);
    }
  });

  it('mirrored, the words lean the other way on the other side; stretched, they lean as the drawn board does', { skip: PLANK_PX ? false : 'needs dwebp' }, () => {
    const m = measurePlank(PLANK_PX);
    const v = treehousePlankView(testPixi, 'Wren', lot, QUARTER.bounds, { mirror: true });
    const t = textOf(v);
    assert.equal(v.mirrored, true);
    assert.ok(Math.abs(deg(t.rotation) + deg(m.angle)) <= 0.5, `mirrored: ${deg(t.rotation)} deg`);
    assert.ok(Math.abs(t.x + (m.faceX - 0.5) * v.boardW) <= 0.5);
    const plank = v.children.find((c) => c !== t);
    assert.ok(plank.scale.x < 0, 'the board itself flipped');
    // A board drawn twice as wide for its height slants half as steeply (in drawn px): the words with it.
    const wide = plankTextPose(2 * P.artW, P.artH);
    const drawn = Math.atan((Math.tan(m.angle) * 1) / 2);
    assert.ok(Math.abs(deg(wide.rotation) - deg(drawn)) <= 0.5, `stretched: ${deg(wide.rotation)} vs ${deg(drawn)}`);
    const same = plankTextPose(P.w * 1.3);
    assert.ok(Math.abs(deg(same.rotation) - deg(m.angle)) <= 0.5, 'scaled evenly: the same slant');
  });
});

const { cameraKeepOverY } = await import('../public/js/movement.js?v=aed0c7e6');

describe('#1060 on a sideways phone: standing on a porch, its name plank stays over the pack row', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });
  // Every lot owned and shown, so every porch has its plank (trunk-left and trunk-right lots alike).
  const all = () => ({ lots: QUARTER.treehouses.lots.map((l, i) => ({ lot: l.lot, owner: { id: 100 + i, name: 'Wandering Brambleby' }, showName: true })), held: { lot: null, apartment: null, treehouse: null } });
  /** A landscape phone at 844x390 (and the same at 1688x780): the room between the top bar and the pack row, world px. */
  const PHONES = [
    { name: '844x390', scale: 0.715, viewH: 545, topCss: 48, packCss: 326 },
    { name: '1688x780', scale: 1.43, viewH: 545, topCss: 48, packCss: 716 },
  ];

  it('on each lot\'s porch the feature names its plank\'s lowest point; off the porch (on the ground, or another lot) none', async () => {
    const { mp } = await onlineBlock(all, 30);
    const B = QUARTER.bounds;
    for (const l of QUARTER.treehouses.lots) {
      mp.player = { x: l.door.x - B.l, y: l.door.y - B.t };
      const keep = treehouseFeature.cameraKeepOver(mp);
      const plank = planks(mp).find((p) => Math.abs(p.x - plankAt(l, B, p.boardW).x) < 1);
      assert.ok(plank, `lot ${l.lot}: its plank`);
      assert.ok(keep >= plank.y + plank.boardH / 2 && keep <= plank.y + plank.boardH / 2 + 15, `lot ${l.lot}: ${keep}`);
      mp.player = { x: l.door.x - B.l, y: l.floorY - B.t };
      assert.equal(treehouseFeature.cameraKeepOver(mp), null, `lot ${l.lot}: on the ground under it`);
    }
    mp.player = { x: 99999, y: 0 };
    assert.equal(treehouseFeature.cameraKeepOver(mp), null);
  });

  for (const ph of PHONES) {
    it(`${ph.name}: at every door the whole plank shows over the pack, the head under the top bar (the trunk-right lots were half under it)`, async () => {
      const { mp } = await onlineBlock(all, 30);
      const B = QUARTER.bounds;
      const viewBottom = ph.packCss / ph.scale - 8;
      const topCover = ph.topCss / ph.scale;
      let moved = 0;
      for (const l of QUARTER.treehouses.lots) {
        const feet = l.door.y - B.t;
        mp.player = { x: l.door.x - B.l, y: feet };
        const keep = treehouseFeature.cameraKeepOver(mp);
        // The street's own camera: the feet at the phone's anchor (the probe: 339 world px down at 844x390).
        const target = feet - 339;
        const cam = cameraKeepOverY(target, { keepY: keep, viewBottom, headY: feet - 110, topCover, maxY: 1000 });
        assert.ok(keep - cam <= viewBottom + 0.5, `lot ${l.lot}: plank bottom ${keep - cam} over the pack at ${viewBottom}`);
        assert.ok(feet - 110 - cam >= topCover - 0.5, `lot ${l.lot}: the head under the top bar`);
        if (cam !== target) moved += 1;
      }
      if (ph.name === '844x390') assert.equal(moved, 3, 'only the three lots whose plank hung low moved the camera');
    });
  }

  it('the camera only goes down, and never past the head\'s room or the street; nothing to keep, nothing moves', () => {
    assert.equal(cameraKeepOverY(100, { keepY: 400, viewBottom: 450 }), 100, 'already showing');
    assert.equal(cameraKeepOverY(100, { keepY: 600, viewBottom: 450 }), 150);
    assert.equal(cameraKeepOverY(100, { keepY: 600, viewBottom: 450, headY: 220, topCover: 80 }), 140, 'the head first');
    assert.equal(cameraKeepOverY(100, { keepY: 600, viewBottom: 450, maxY: 120 }), 120, 'the street\'s bottom');
    assert.equal(cameraKeepOverY(100, { keepY: 600, viewBottom: 450, headY: 150, topCover: 80 }), 100, 'never up');
    assert.equal(cameraKeepOverY(100, { keepY: null, viewBottom: 450 }), 100);
  });
});
