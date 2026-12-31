/**
 * #1060 (Austin 2026-12-08): placed lamps show lit, as Glitch did. A two-frame lamp SWF opens on its
 * "iconic" pack picture (unlit) and draws the placed scene "1" lit on frame 2;
 * tools/furniture-upgrades/render.py writes that frame beside the unlit art, laid on the unlit body
 * (art.lit), and js/lamp-lit.js draws it in a room while the unlit sprite stays the piece's body.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { readImage } from '../tools/builder/art-image.mjs';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import { furnitureSize, pieceArt, pieceScale, placedScale } from '../public/js/home-decor.js?v=5f46d8b6';
import { pickFront } from '../public/js/pick.js?v=61202858';

const ROOT = new URL('..', import.meta.url).pathname;
const PUBLIC = join(ROOT, 'public');
const read = (rel) => readFileSync(join(PUBLIC, rel), 'utf8');

/** Every upgrade SWF with two root frames, "iconic" then "1" (tools/furniture-upgrades/plan.json). */
const TWO_FRAME_LAMPS = [
  'furniture_ceilinglamp/491', 'furniture_ceilinglamp/536', 'furniture_ceilinglamp/543', 'furniture_ceilinglamp/576',
  'furniture_ceilinglamp/578', 'furniture_ceilinglamp/593', 'furniture_ceilinglamp/594', 'furniture_ceilinglamp/595',
  'furniture_ceilinglamp/596', 'furniture_ceilinglamp/637', 'furniture_ceilinglamp/661', 'furniture_ceilinglamp/84',
  'furniture_ceilinglamp/85', 'furniture_ceilinglamp/86',
  'furniture_floorlamp/116', 'furniture_floorlamp/155', 'furniture_floorlamp/487', 'furniture_floorlamp/535',
  'furniture_floorlamp/597', 'furniture_floorlamp/598', 'furniture_floorlamp/638', 'furniture_floorlamp/639',
  'furniture_floorlamp/659', 'furniture_floorlamp/83', 'furniture_floorlamp/91',
  'furniture_tablelamp/492', 'furniture_tablelamp/690',
  'furniture_walllamp/144', 'furniture_walllamp/145', 'furniture_walllamp/146', 'furniture_walllamp/542',
  'furniture_walllamp/600', 'furniture_walllamp/601',
];
/** The Rook Claw Ceiling Lamp's iconic frame is the lamp at about half its placed size: a room draws it larger. */
const ROOK_CLAW = 'furniture_ceilinglamp/661';

const artOf = (key) => {
  const [cls, id] = key.split('/');
  return FURNITURE_UPGRADES[cls].upgrades[id].art;
};
const litKeys = () => Object.entries(FURNITURE_UPGRADES).flatMap(([cls, c]) =>
  Object.entries(c.upgrades).filter(([, u]) => u.art?.lit).map(([id]) => `${cls}/${id}`));

/** Body pixels (alpha over 200: a glow is fainter) of a 3x art file, as a set of "x,y". */
function body(path) {
  const img = readImage(join(PUBLIC, path));
  const px = new Set();
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[(y * img.w + x) * 4 + 3] > 200) px.add(x + y * 100000);
  return { img, px };
}

/** A body k times larger (nearest px), as a room draws the unlit art at its placed scale. */
function scaled(b, k) {
  const px = new Set();
  const W = Math.round(b.img.w * k);
  const H = Math.round(b.img.h * k);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.px.has(Math.floor(x / k) + Math.floor(y / k) * 100000)) px.add(x + y * 100000);
  return { img: { w: W, h: H }, px };
}

describe('#1060: placed lamps show lit', () => {
  it('all 33 two-frame lamps have a lit frame', () => {
    assert.equal(TWO_FRAME_LAMPS.length, 33);
    assert.deepEqual(litKeys().sort(), [...TWO_FRAME_LAMPS].sort());
    for (const key of TWO_FRAME_LAMPS) {
      const a = artOf(key);
      assert.ok(existsSync(join(PUBLIC, a.lit.path)), a.lit.path);
      assert.equal(a.lit.path, a.path.replace('@3x.webp', '-lit@3x.webp'));
      // On the unlit art's whole-px grid, at least its size (a faint edge of the iconic picture, such as
      // the 491's ceiling shadow, may lie outside: the sweep below holds the body).
      assert.ok([a.lit.x, a.lit.y, a.lit.w, a.lit.h].every(Number.isInteger), key);
      const k = placedScale(a);
      assert.ok(a.lit.w * a.lit.h >= a.w * a.h * k * k * 0.8, `${key} ${JSON.stringify(a.lit)} over ${a.w}x${a.h}`);
    }
  });

  it('sweep: every lit body lies on its unlit body within 1 px (the base stays put, nothing shifts sideways)', () => {
    const REACH = 9; // 3x px searched each way
    for (const key of litKeys()) {
      const a = artOf(key);
      const k = placedScale(a);
      // A lamp drawn larger than its picture (the Rook Claw): its unlit body resampled k times larger.
      const u = k === 1 ? body(a.path) : scaled(body(a.path), k);
      const l = body(a.lit.path);
      // The unlit art's 3x px (x, y) is the lit art's (x - 3 lit.x, y - 3 lit.y); find the shift that lays them best.
      const ox = -3 * a.lit.x;
      const oy = -3 * a.lit.y;
      let best = null;
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          let inter = 0;
          for (const p of u.px) {
            const x = (p % 100000) + ox + dx;
            const y = Math.floor(p / 100000) + oy + dy;
            if (l.px.has(x + y * 100000)) inter += 1;
          }
          const iou = inter / (u.px.size + l.px.size - inter);
          if (!best || iou > best.iou) best = { iou, dx, dy };
        }
      }
      assert.ok(Math.abs(best.dx) <= 3 && Math.abs(best.dy) <= 3, `${key}: the lit body sits ${best.dx / 3},${best.dy / 3} px off the unlit`);
      assert.ok(best.iou >= 0.9, `${key}: lit and unlit bodies share ${best.iou.toFixed(2)}`);
      // The base: the body's lowest row, in the same place to 1 px.
      const low = (b) => Math.max(...[...b.px].map((p) => Math.floor(p / 100000)));
      const base = low(u) + oy;
      assert.ok(Math.abs(low(l) - base) <= 3, `${key}: base ${low(l)} against ${base}`);
    }
  });

  it('the hit area and footprint stay the unlit body: furnitureSize, furnitureAt and the hover outline read box.art', () => {
    for (const key of litKeys()) {
      const [cls, id] = key.split('/');
      const a = artOf(key);
      const k = placedScale(a);
      assert.deepEqual(furnitureSize(cls, id), { w: Math.round(a.w * k), h: Math.round(a.h * k) }, key);
      assert.equal(pieceScale(cls, id), k, key);
    }
    // The Rook Claw is placed at Glitch's size, about twice its picture: 159 x 121, not 83 x 63.
    const rook = artOf(ROOK_CLAW);
    assert.ok(rook.lit.scale > 1.85 && rook.lit.scale < 2, String(rook.lit.scale));
    assert.deepEqual(furnitureSize('furniture_ceilinglamp', '661'), { w: 159, h: 121 });
    for (const key of litKeys().filter((k) => k !== ROOK_CLAW)) assert.equal(placedScale(artOf(key)), 1, key);
    const homes = read('js/features/homes-feature.js');
    assert.match(homes, /const b = furnitureBounds\(item\);/);
    assert.match(homes, /views\?\.get\(item\.id\)\?\.art \|\| null\)/);
    // #1152: a light switched Off (js/home-lights.js) skips its lit frame.
    assert.match(homes, /box\.art = spr;\n[\s\S]{0,900}const lit = switchedOff \? null : attachLitFrame\(PIXI, box, spr, art\);/);
  });

  it('a lit lamp is still picked by its unlit body where pieces overlap (js/pick.js drawnBy)', () => {
    const tex = { frame: { x: 0, y: 0, width: 10, height: 10 }, orig: { width: 10, height: 10 }, trim: null, source: { width: 10, resource: { width: 10 }, img: true } };
    const solid = () => ({ rgba: new Uint8Array(400).fill(255), w: 10, h: 10 });
    const sprite = (extra) => ({ texture: tex, anchor: { x: 0, y: 0 }, toLocal: () => ({ x: 5, y: 5 }), parent: null, visible: true, alpha: 1, ...extra });
    const lamp = { id: 1 };
    const behind = { id: 2 };
    const arts = new Map([[1, sprite({ renderable: false, drawnBy: 'lamp-lit' })], [2, sprite({ renderable: true })]]);
    assert.equal(pickFront([lamp, behind], { x: 5, y: 5 }, (it) => arts.get(it.id), solid), lamp);
    arts.set(1, sprite({ renderable: false }));
    assert.equal(pickFront([lamp, behind], { x: 5, y: 5 }, (it) => arts.get(it.id), solid), behind, 'a sprite nothing draws is skipped as before');
  });

  it('the pack, the shop, the pickers and the encyclopedia keep the unlit picture', () => {
    for (const key of litKeys()) {
      const [cls, id] = key.split('/');
      assert.doesNotMatch(pieceArt(cls, id).path, /-lit@/);
    }
    // Only the room's lamp module draws art.lit (js/home-decor.js reads its scale, the room's size).
    const users = [];
    const walk = (dir) => {
      for (const e of readdirSync(join(PUBLIC, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (/\.js$/.test(e.name) && !/-data\.js$|^data-versions\.js$/.test(e.name) && /\bart\??\.lit\b|\.lit\?\.path|-lit@/.test(read(rel))) users.push(rel);
      }
    };
    walk('js');
    // gallery-furniture.js (I825) only names its two lamps' lit pictures, as the furniture data does.
    assert.deepEqual(users, ['js/gallery-furniture.js', 'js/home-decor.js', 'js/lamp-lit.js']);
    assert.doesNotMatch(read('js/home-decor.js').replace(/art\??\.lit\??\.scale/g, ''), /\bart\??\.lit\b/, 'home-decor reads only the scale');
    for (const cls of ['furniture_floorlamp', 'furniture_ceilinglamp', 'furniture_walllamp', 'furniture_tablelamp']) {
      // #1060 (encyclo): the page's picture stays unlit; the lit frame is only its preview's data-lit, shown on hover.
      const page = read(`encyclopedia/items/${cls}/index.html`);
      assert.doesNotMatch(page.replace(/ data-lit="[^"]+"/g, ''), /-lit@3x/);
    }
  });
});

describe('#1060: js/lamp-lit.js in a room', () => {
  let PIXI;
  let L;
  before(async () => {
    const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
    g.window = g;
    g.self = g;
    g.globalThis = g;
    vm.createContext(g);
    vm.runInContext(readFileSync(join(PUBLIC, 'vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
    PIXI = g.PIXI;
    globalThis.PIXI = PIXI;
    globalThis.Image ??= class {
      set src(url) {
        this._src = url;
        this.naturalWidth = 64;
        this.naturalHeight = 32;
        setTimeout(() => this.onload?.(), 0);
      }
      get src() { return this._src; }
    };
    L = await import('../public/js/lamp-lit.js?v=d926d844');
  });

  /** Where a point of the lamp (unlit picture px u, v, k times larger in the lit frame) lands in the box, through a sprite of size w x h with its lit offset. */
  const land = (s, w, h, u, v, off = { x: 0, y: 0 }, k = 1) => ({
    x: s.x + s.scale.x * (u * k - off.x - s.anchor.x * w),
    y: s.y + s.scale.y * (v * k - off.y - s.anchor.y * h),
  });

  for (const [key, slot, flip] of [['furniture_floorlamp/83', 'floor', false], ['furniture_floorlamp/597', 'floor', true], ['furniture_ceilinglamp/596', 'ceiling', true], ['furniture_walllamp/542', 'wall', false], ['furniture_ceilinglamp/661', 'ceiling', false], ['furniture_ceilinglamp/661', 'ceiling', true]]) {
    it(`${key}${flip ? ' (flipped)' : ''}: the lit frame lies on the unlit art's points, the unlit sprite stays box.art`, () => {
      const art = artOf(key);
      const box = new PIXI.Container();
      const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
      spr.anchor.set(0.5, slot === 'ceiling' ? 0 : 1);
      // As furnitureView scales it (pieceScale: the Rook Claw drawn at its placed size).
      const k = placedScale(art);
      spr.scale.set((flip ? -1 : 1) * k, k);
      box.addChild(spr);
      box.art = spr;
      const glow = L.attachLitFrame(PIXI, box, spr, art);
      assert.ok(glow);
      assert.equal(box.art, spr, 'the unlit sprite is still the body');
      assert.equal(spr.renderable, false);
      assert.equal(spr.drawnBy, 'lamp-lit');
      assert.equal(box.getChildIndex(glow), box.getChildIndex(spr) + 1);
      for (const [u, v] of [[0, 0], [art.w, art.h], [art.w / 2, art.h], [art.w / 3, 7]]) {
        const a = land(spr, art.w, art.h, u, v);
        const b = land(glow, art.lit.w, art.lit.h, u, v, art.lit, k);
        assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6, `${key} (${u},${v}): ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
      }
    });
  }

  it('a style with no lit frame draws as before; lit shows whatever the motion setting (a still, no motion check)', () => {
    const box = new PIXI.Container();
    const spr = box.addChild(new PIXI.Sprite(PIXI.Texture.EMPTY));
    assert.equal(L.attachLitFrame(PIXI, box, spr, artOf('furniture_floorlamp/355')), null);
    assert.equal(spr.renderable, true);
    assert.equal(box.children.length, 1);
    assert.doesNotMatch(read('js/lamp-lit.js'), /reducedMotion|liteMemory|furnitureAnimAllowed|matchMedia/);
  });

  it('litAnchor keeps the unlit anchor point', () => {
    assert.equal(L.litAnchor(0.5, 66, -21, 103), (33 + 21) / 103);
    assert.equal(L.litAnchor(1, 182, -125, 307), 1);
    assert.equal(L.litAnchor(0, 101, 0, 165), 0);
  });
});
