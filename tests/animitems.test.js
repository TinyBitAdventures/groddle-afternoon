/**
 * Animated items beyond the upgrade styles (lane animitems, 2026-12-08): the plain Fireplace's hearth
 * flickers as in Glitch, and every loop the remake plays lines up with the still it replaces.
 *
 * - Sweep: every built animation's frame 1 (its first atlas cell) lies on the still's band within 1 px.
 * - The plain Fireplace: its base SWF's 22 frames (scene "1", loopers ["1"]) are a loop keyed
 *   "furniture_fireplace/base"; a plain piece of any other class stays still.
 * - The audit's still list: item SWFs whose loops play only on a state change, or that a new system
 *   would need, are not in the data.
 * Run: node --test tests/animitems.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { readImage, resize } from '../tools/builder/art-image.mjs';
import { FURNITURE_ANIM } from '../public/js/furniture-anim-data.js?v=bdb23c9e';
import { BASE_ANIM_ID, furnitureAnim } from '../public/js/furniture-anim-core.js?v=45e692ad';
import { ITEM_ANIM } from '../public/js/item-anim-data.js?v=3e298536';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=021ff424';

const ROOT = join(import.meta.dirname, '..');
/** item-anim.js's module key, read from the file so the test imports the module the game does. */
const ITEM_ANIM_KEY = readFileSync(join(ROOT, 'public/js/features/door-drink-feature.js'), 'utf8').match(/item-anim\.js\?v=(\w+)/)[1];
const PUBLIC = join(ROOT, 'public');
const ANIM = JSON.parse(readFileSync(join(ROOT, 'tools/furniture-anim/anim.json'), 'utf8'));

/** The still's 3x file: assets/sprites/furniture/<class>@3x.webp for a plain piece, upgrades/<class>/<id>@3x.webp for a style. */
function stillFile(key) {
  const [cls, id] = key.split('/');
  return id === BASE_ANIM_ID
    ? join(PUBLIC, 'assets/sprites/furniture', `${cls}@3x.webp`)
    : join(PUBLIC, 'assets/sprites/furniture/upgrades', cls, `${id}@3x.webp`);
}

/** Alpha-weighted mean difference of a cell laid on the still at (ox + dx, oy + dy); outside the still is clear. */
function meanDiff(cell, cx, cy, w, h, still, ox, oy) {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = ((cy + y) * cell.w + cx + x) * 4;
      const sx = ox + x;
      const sy = oy + y;
      const inside = sx >= 0 && sy >= 0 && sx < still.w && sy < still.h;
      const b = (sy * still.w + sx) * 4;
      for (let k = 0; k < 4; k++) {
        const va = cell.px[a + k] * (k === 3 ? 1 : cell.px[a + 3] / 255);
        const vb = inside ? still.px[b + k] * (k === 3 ? 1 : still.px[b + 3] / 255) : 0;
        sum += Math.abs(va - vb);
      }
      n += 1;
    }
  }
  return sum / (n * 4);
}

describe('animitems: every loop starts on its still', () => {
  it('sweep: frame 1 of every built animation lies on the still within 1 px (1x atlas against the still at 1x)', () => {
    const REACH = 2;
    const keys = Object.keys(FURNITURE_ANIM);
    assert.ok(keys.length >= 26, `${keys.length} loops`);
    for (const key of keys) {
      const row = FURNITURE_ANIM[key];
      const [W, H] = row.still;
      const [bx, by, bw, bh] = row.band;
      const atlas = readImage(join(PUBLIC, row.sheets[0]));
      const still = resize(readImage(stillFile(key)), W, H);
      const c = row.seq[0];
      const cx = (c % row.cols) * bw;
      const cy = Math.floor(c / row.cols) * bh;
      let best = null;
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          const d = meanDiff(atlas, cx, cy, bw, bh, still, bx + dx, by + dy);
          if (!best || d < best.d) best = { d, dx, dy };
        }
      }
      assert.ok(Math.abs(best.dx) <= 1 && Math.abs(best.dy) <= 1, `${key}: frame 1 lies best ${best.dx},${best.dy} px off the still (diff ${best.d.toFixed(2)})`);
    }
  });
});

describe('animitems: the plain Fireplace', () => {
  it("its base SWF's 22-frame scene \"1\" is a loop at 30 fps; the flicker band sits on the hearth", () => {
    const a = ANIM['furniture_fireplace/base'];
    assert.ok(a, 'rendered');
    assert.deepEqual(a.loop, [1, 22]);
    assert.equal(a.fps, 30);
    const row = furnitureAnim('furniture_fireplace', '');
    assert.equal(row, FURNITURE_ANIM['furniture_fireplace/base']);
    assert.equal(furnitureAnim('furniture_fireplace', null), row);
    assert.equal(furnitureAnim('furniture_fireplace', undefined), row);
    assert.deepEqual(row.still, [FURNITURE_CATALOG.furniture_fireplace.art.w, FURNITURE_CATALOG.furniture_fireplace.art.h]);
    // The firelight on the hearth: the band is the lower middle of the piece, not the whole still.
    const [x, y, w, h] = row.band;
    assert.ok(y > row.still[1] / 2 && w < row.still[0] / 2 && h < row.still[1] / 3, `band ${row.band}`);
    assert.ok(x > 0 && x + w < row.still[0], `band ${row.band}`);
  });

  it('a plain piece of every other class stays still, and a style keeps its own row', () => {
    for (const cls of Object.keys(FURNITURE_CATALOG)) {
      if (cls === 'furniture_fireplace') continue;
      assert.equal(furnitureAnim(cls, ''), null, cls);
    }
    assert.equal(furnitureAnim('furniture_fireplace', '713'), null, 'the Wood Burning Stove stays still');
    assert.equal(furnitureAnim('furniture_coffeetable', '194'), FURNITURE_ANIM['furniture_coffeetable/194']);
    assert.equal(furnitureAnim('', ''), null);
  });

  it('the sheets are small: under 80 KB for all three densities', () => {
    const a = ANIM['furniture_fireplace/base'];
    const total = Object.values(a.sheets).reduce((n, s) => n + (s?.bytes || 0), 0);
    assert.ok(total < 80_000, `${total} bytes`);
  });
});

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(PUBLIC, 'vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

describe('animitems: the Hyperspacetime Portal Door turns its rays while shut', () => {
  let PIXI;
  let T;
  let I;
  let C;
  const requested = [];
  before(async () => {
    PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    globalThis.Image = class {
      set src(url) {
        this._src = url;
        requested.push(url);
        this.naturalWidth = 2192;
        this.naturalHeight = 1665;
        setTimeout(() => this.onload?.(), 0);
      }
      get src() { return this._src; }
    };
    T = await import('../public/js/textures.js?v=f4e1649e');
    I = await import(`../public/js/item-anim.js?v=${ITEM_ANIM_KEY}`);
    C = await import('../public/js/furniture-anim-core.js?v=45e692ad');
  });
  const wait = () => new Promise((r) => setTimeout(r, 5));
  const SCREEN = { width: 1000, height: 600 };

  /** A shut door as door-drink-feature spawnDoor draws one: sheet cell 0 at half scale, on its feet. */
  function door() {
    const stage = new PIXI.Container();
    const src = T.sourceFromUrl('assets/sprites/door-drink/portal_sheet.webp');
    const spr = new PIXI.Sprite(T.frameTexture(src, new PIXI.Rectangle(0, 0, 274, 333)));
    spr.anchor.set(121.5 / 274, 318 / 333);
    spr.scale.set(0.5);
    spr.x = 300;
    spr.y = 400;
    stage.addChild(spr);
    let mode = 'closed';
    const handle = I.attachItemAnim(PIXI, spr, 'portal/closed', { playing: () => mode === 'closed' });
    return { stage, spr, handle, setMode: (m) => { mode = m; } };
  }

  it('the data: 29 frames of the "closed" label at 30 fps, the band inside the still cell', () => {
    const row = ITEM_ANIM['portal/closed'];
    assert.equal(row.fps, 30);
    assert.deepEqual(row.swfFrames, [1, 29]);
    assert.equal(row.seq.length, 29);
    assert.deepEqual(row.still, [137, 166.5]);
    const [x, y, w, h] = row.band;
    assert.ok(x >= 0 && y >= 0 && x + w <= 137 && y + h <= 166.5, `band ${row.band}`);
    assert.ok(row.sheets.every(Boolean), 'atlases at 1x, 2x and 3x');
    execFileSync('python3', ['-I', join(ROOT, 'tools/item-anim/render.py'), '--check'], { stdio: 'pipe' });
  });

  it('sweep: frame 1 lies on the still cell within 1 px (the door body, 2x atlas against the 2x sheet)', () => {
    const row = ITEM_ANIM['portal/closed'];
    const sheet = readImage(join(PUBLIC, row.stillUrl));
    const atlas = readImage(join(PUBLIC, row.sheets[1]));
    const d = row.stillDensity;
    const [bx, by, bw, bh] = row.band.map((v) => v * d);
    const c = row.seq[0];
    const cx = (c % row.cols) * bw;
    const cy = Math.floor(c / row.cols) * bh;
    let best = null;
    for (let dy = -2 * d; dy <= 2 * d; dy++) {
      for (let dx = -2 * d; dx <= 2 * d; dx++) {
        let sum = 0;
        let n = 0;
        for (let y = 0; y < bh; y += 2) {
          for (let x = 0; x < bw; x += 2) {
            const a = ((cy + y) * atlas.w + cx + x) * 4;
            const sx = row.stillCell[0] + bx + x + dx;
            const sy = row.stillCell[1] + by + y + dy;
            const b = (sy * sheet.w + sx) * 4;
            // The door's opaque body: the rays were cut from another render of the turning glow.
            if (atlas.px[a + 3] < 250 || sheet.px[b + 3] < 250) continue;
            for (let k = 0; k < 3; k++) sum += Math.abs(atlas.px[a + k] - sheet.px[b + k]);
            n += 1;
          }
        }
        if (n > 500 && (!best || sum / n < best.d)) best = { d: sum / n, dx, dy };
      }
    }
    assert.ok(Math.abs(best.dx) <= d && Math.abs(best.dy) <= d, `frame 1 lies ${best.dx / d},${best.dy / d} px off the still`);
  });

  it('loads nothing until a tick sees it on screen, then plays on the one clock with the still kept for hits', async () => {
    C.setFurnitureAnimReducedMotion(false);
    const { spr, handle } = door();
    assert.ok(handle);
    const asks = () => requested.filter((u) => u.includes('/item-anim/')).length;
    const before0 = asks();
    I.tickItemAnims(0, { screen: SCREEN, hidden: false, resolution: 2 });
    await wait();
    I.tickItemAnims(300, { screen: SCREEN, hidden: false, resolution: 2 });
    assert.equal(asks(), before0 + 1, 'one atlas asked');
    assert.ok(requested.some((u) => u.includes('item-anim/portal/closed@2x.webp')), 'the 2x atlas for a 2x back buffer');
    await wait();
    I.tickItemAnims(334, { screen: SCREEN, hidden: false, resolution: 2 });
    assert.equal(spr.renderable, false, 'the layer draws it');
    assert.equal(spr.drawnBy, 'item-anim', 'the still stays the body the pointer picks');
    const s = I.itemAnimState();
    assert.ok(s.playing >= 1);
    assert.ok(s.frames.includes('portal/closed:10'), s.frames.join(','));
    I.detachItemAnim(spr);
  });

  it('opening the door, reduced motion, or a phone gives the frames back and shows the still', async () => {
    const { spr, setMode } = door();
    I.tickItemAnims(0, { screen: SCREEN, hidden: false, resolution: 1 });
    await wait();
    I.tickItemAnims(400, { screen: SCREEN, hidden: false, resolution: 1 });
    await wait();
    I.tickItemAnims(800, { screen: SCREEN, hidden: false, resolution: 1 });
    assert.equal(spr.renderable, false);
    setMode('opening');
    I.tickItemAnims(900, { screen: SCREEN, hidden: false, resolution: 1 });
    assert.equal(spr.renderable, true, 'opening: the door draws its own frames');
    setMode('closed');
    C.setFurnitureAnimReducedMotion(true);
    const loads = I.itemAnimState().loads;
    I.tickItemAnims(1300, { screen: SCREEN, hidden: false, resolution: 1 });
    assert.equal(spr.renderable, true, 'reduced motion: the still');
    assert.equal(I.itemAnimState().loads, loads, 'nothing loaded');
    C.setFurnitureAnimReducedMotion(false);
    C.setFurnitureAnimLite(true);
    I.tickItemAnims(1700, { screen: SCREEN, hidden: false, resolution: 1 });
    assert.equal(spr.renderable, true, 'lite graphics: the still');
    C.setFurnitureAnimLite(false);
    I.detachItemAnim(spr);
    assert.equal(I.itemAnimState().sheets, 0, 'the atlas given back');
  });

  it('door-drink-feature attaches the loop to each door, ticks it after the doors and frees it with the door', () => {
    const src = readFileSync(join(PUBLIC, 'js/features/door-drink-feature.js'), 'utf8');
    assert.match(src, /attachItemAnim\(PIXI, sprite, 'portal\/closed', \{ playing: \(\) => v\.mode === 'closed' \}\)/);
    assert.ok(src.indexOf('tickItemAnims(now') > src.indexOf('tickDoors(engine, now);'), 'after the doors swap frames');
    assert.match(src, /detachItemAnim\(v\.sprite\)/);
  });
});
