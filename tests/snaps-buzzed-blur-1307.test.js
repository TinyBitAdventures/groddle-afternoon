/**
 * Report #1307 (Glitch CameraMan.as 513-538, 729-744):
 * When taking a viewport Snap while buff_buzzed or buff_smashed is active,
 * apply a 50/50 random horizontal or vertical 64 px 1D blur, with the sharp
 * photo overlaid at 50% alpha (Glitch's double-vision / motion-smear drunk Snap).
 * Whole-house Snaps (G1284) stay crisp so home portraits stay sharp.
 *
 * Run: node --test tests/snaps-buzzed-blur-1307.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUZZED_BLUR_PX,
  BUZZED_SHARP_ALPHA,
  BUZZED_SNAP_BUFFS,
  applyBuzzedBlur,
  isSnapBuzzed,
} from '../public/js/snap-filters.js?v=5723b041';
import { snapsFeature } from '../public/js/features/snaps-feature.js?fresh=1307';
import { roomPieces } from '../public/js/home-wallpaper.js?v=060cf920';
import { createHomeDecorState, INTERIOR } from '../public/js/home-decor.js?v=befb6ceb';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CAMERA_MAN = join(root, '..', 'glitch-client', 'com', 'tinyspeck', 'engine', 'view', 'gameoverlay', 'CameraMan.as');

function makeImg(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) data.set(fn(x, y), (y * w + x) * 4);
  }
  return { width: w, height: h, data };
}

const px = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

/* ------------------------------------------------------------------ */
/* 1. Buff detection (CameraMan.as 729-744 isBuzzed)                   */
/* ------------------------------------------------------------------ */

describe('isSnapBuzzed (CameraMan.as 729-744)', () => {
  it('matches buff_buzzed and buff_smashed only', () => {
    assert.deepEqual(BUZZED_SNAP_BUFFS, ['buff_buzzed', 'buff_smashed']);
    assert.equal(isSnapBuzzed({ hasBuff: (id) => id === 'buff_buzzed' }), true);
    assert.equal(isSnapBuzzed({ hasBuff: (id) => id === 'buff_smashed' }), true);
    assert.equal(isSnapBuzzed({ hasBuff: (id) => id === 'buff_buzzed' || id === 'buff_smashed' }), true);
    assert.equal(isSnapBuzzed((id) => id === 'buff_buzzed'), true);
    assert.equal(isSnapBuzzed(new Set(['buff_smashed'])), true);
    assert.equal(isSnapBuzzed(['buff_buzzed']), true);

    assert.equal(isSnapBuzzed(null), false);
    assert.equal(isSnapBuzzed(undefined), false);
    assert.equal(isSnapBuzzed({}), false);
    assert.equal(isSnapBuzzed({ hasBuff: () => false }), false);
    for (const other of ['purple_flower', 'no_no_powder', 'buff_hungover', 'camera_recharging']) {
      assert.equal(isSnapBuzzed({ hasBuff: (id) => id === other }), false, `${other} must not blur Snaps`);
    }
  });
});

/* ------------------------------------------------------------------ */
/* 2. 50/50 1D 64 px blur + 50% sharp overlay (CameraMan.as 513-538)   */
/* ------------------------------------------------------------------ */

describe('applyBuzzedBlur (CameraMan.as 513-538)', () => {
  it('matches Glitch CameraMan.as constants and branches', { skip: existsSync(CAMERA_MAN) ? false : 'needs glitch-client beside the repo' }, () => {
    const src = readFileSync(CAMERA_MAN, 'utf8');
    assert.equal(BUZZED_BLUR_PX, 64);
    assert.equal(BUZZED_SHARP_ALPHA, 0.5);
    assert.match(src, /Math\.random\(\)\s*>\s*0\.5[\s\S]*?xBlur\s*=\s*0;\s*yBlur\s*=\s*64;[\s\S]*?xBlur\s*=\s*64;\s*yBlur\s*=\s*0;/);
    assert.match(src, /new\s+BlurFilter\(xBlur,\s*yBlur,\s*BitmapFilterQuality\.HIGH\)/);
    assert.match(src, /new\s+ColorTransform\(1,\s*1,\s*1,\s*0\.5\)/);
    assert.match(src, /buffs\['buff_buzzed'\]/);
    assert.match(src, /buffs\['buff_smashed'\]/);
  });

  it('picks horizontal vs vertical 50/50 matching Math.random() > 0.5', () => {
    const img = makeImg(8, 8, () => [100, 120, 140, 255]);
    assert.equal(applyBuzzedBlur(img, { rng: () => 0.0 }).axis, 'x');
    assert.equal(applyBuzzedBlur(img, { rng: () => 0.5 }).axis, 'x');
    assert.equal(applyBuzzedBlur(img, { rng: () => 0.5001 }).axis, 'y');
    assert.equal(applyBuzzedBlur(img, { rng: () => 0.99 }).axis, 'y');

    let xCount = 0;
    let yCount = 0;
    for (let i = 0; i < 100; i += 1) {
      const r = (i + 0.5) / 100;
      const { axis } = applyBuzzedBlur(img, { rng: () => r });
      if (axis === 'x') xCount += 1;
      else yCount += 1;
    }
    assert.equal(xCount, 50);
    assert.equal(yCount, 50);
  });

  it('horizontal 64 px blur smears X with 50% sharp overlay and leaves Y unblurred', () => {
    // Vertical step edge at x = 150: left is 0, right is 200 (wide enough that center has full blur support).
    const step = makeImg(300, 16, (x) => (x < 150 ? [0, 0, 0, 255] : [200, 200, 200, 255]));
    const out = applyBuzzedBlur(step, { rng: () => 0.25 });
    assert.equal(out.axis, 'x');
    assert.equal(out.width, 300);
    assert.equal(out.height, 16);

    // 50% sharp overlay: just left of edge (x=149) is ~50 (0.5*100 + 0.5*0), just right (x=150) is ~150 (0.5*100 + 0.5*200).
    const leftEdge = px(out, 149, 8)[0];
    const rightEdge = px(out, 150, 8)[0];
    assert.ok(Math.abs(leftEdge - 50) <= 3, `left of edge should be ~50, got ${leftEdge}`);
    assert.ok(Math.abs(rightEdge - 150) <= 3, `right of edge should be ~150, got ${rightEdge}`);
    assert.ok(Math.abs((rightEdge - leftEdge) - 100) <= 3, `sharp 50% jump should be ~100, got ${rightEdge - leftEdge}`);

    // 64 px motion smear extends well past 25 px on both sides of the edge, and decays monotonically.
    const smearLeft25 = px(out, 125, 8)[0];
    const smearLeft45 = px(out, 105, 8)[0];
    const farLeft = px(out, 10, 8)[0];
    assert.ok(smearLeft25 > 10 && smearLeft25 < leftEdge, `25 px left smear=${smearLeft25}`);
    assert.ok(smearLeft45 > 0 && smearLeft45 < smearLeft25, `45 px left smear=${smearLeft45}`);
    assert.equal(farLeft, 0, 'far from edge stays 0');

    const smearRight25 = px(out, 175, 8)[0];
    assert.ok(smearRight25 > rightEdge && smearRight25 < 190, `25 px right smear=${smearRight25}`);

    // Pure 1D horizontal blur: a horizontal stripe has zero vertical bleed.
    const hStripe = makeImg(80, 40, (_, y) => (y === 20 ? [240, 120, 60, 255] : [0, 0, 0, 255]));
    const hOut = applyBuzzedBlur(hStripe, { rng: () => 0.1 });
    assert.equal(hOut.axis, 'x');
    assert.deepEqual(px(hOut, 40, 20), [240, 120, 60, 255], 'horizontal stripe stays intact');
    assert.deepEqual(px(hOut, 40, 19), [0, 0, 0, 255], 'no vertical bleed above');
    assert.deepEqual(px(hOut, 40, 21), [0, 0, 0, 255], 'no vertical bleed below');
  });

  it('vertical 64 px blur smears Y with 50% sharp overlay and leaves X unblurred', () => {
    // Horizontal step edge at y = 150: top is 0, bottom is 200.
    const step = makeImg(16, 300, (_, y) => (y < 150 ? [0, 0, 0, 255] : [200, 200, 200, 255]));
    const out = applyBuzzedBlur(step, { rng: () => 0.75 });
    assert.equal(out.axis, 'y');

    const topEdge = px(out, 8, 149)[0];
    const botEdge = px(out, 8, 150)[0];
    assert.ok(Math.abs(topEdge - 50) <= 3, `above edge should be ~50, got ${topEdge}`);
    assert.ok(Math.abs(botEdge - 150) <= 3, `below edge should be ~150, got ${botEdge}`);
    assert.ok(Math.abs((botEdge - topEdge) - 100) <= 3, `sharp 50% jump should be ~100, got ${botEdge - topEdge}`);

    const smearUp25 = px(out, 8, 125)[0];
    assert.ok(smearUp25 > 10 && smearUp25 < topEdge, `25 px above smear=${smearUp25}`);
    assert.equal(px(out, 8, 10)[0], 0, 'far above stays 0');

    // Pure 1D vertical blur: a vertical stripe has zero horizontal bleed.
    const vStripe = makeImg(40, 80, (x) => (x === 20 ? [60, 180, 240, 255] : [0, 0, 0, 255]));
    const vOut = applyBuzzedBlur(vStripe, { rng: () => 0.9 });
    assert.equal(vOut.axis, 'y');
    assert.deepEqual(px(vOut, 20, 40), [60, 180, 240, 255], 'vertical stripe stays intact');
    assert.deepEqual(px(vOut, 19, 40), [0, 0, 0, 255], 'no horizontal bleed left');
    assert.deepEqual(px(vOut, 21, 40), [0, 0, 0, 255], 'no horizontal bleed right');
  });

  it('preserves flat colors without edge darkening and keeps opaque images opaque', () => {
    const flat = makeImg(160, 120, () => [84, 156, 210, 255]);
    for (const axis of ['x', 'y']) {
      const out = applyBuzzedBlur(flat, { axis });
      assert.deepEqual(px(out, 0, 0), [84, 156, 210, 255], `${axis} corner`);
      assert.deepEqual(px(out, 80, 60), [84, 156, 210, 255], `${axis} center`);
      assert.deepEqual(px(out, 159, 119), [84, 156, 210, 255], `${axis} far corner`);
      for (let i = 3; i < out.data.length; i += 4) assert.equal(out.data[i], 255);
    }
  });

  it('handles semi-transparent images cleanly without NaN or corruption', () => {
    const img = makeImg(80, 16, (x) => (x >= 30 && x < 50 ? [200, 100, 50, 180] : [0, 0, 0, 0]));
    const out = applyBuzzedBlur(img, { axis: 'x' });
    assert.equal(out.width, 80);
    assert.equal(out.height, 16);
    assert.ok(px(out, 20, 8)[3] > 0, 'blurred alpha spreads outward');
    assert.ok(px(out, 40, 8)[0] > 150, 'color stays intact in opaque region');
  });
});

/* ------------------------------------------------------------------ */
/* 3. snaps-feature integration: viewport blurred, whole-house crisp   */
/* ------------------------------------------------------------------ */

/** A minimal pixel-backed fake canvas supporting drawImage, getImageData, putImageData, toDataURL. */
function pixelCanvas(w = 0, h = 0, initialData = null) {
  let width = w;
  let height = h;
  let pixels = initialData ? new Uint8ClampedArray(initialData) : new Uint8ClampedArray(Math.max(0, w * h * 4));
  const ensureSize = () => {
    const want = Math.max(0, width * height * 4);
    if (pixels.length !== want) pixels = new Uint8ClampedArray(want);
  };
  const ctx = {
    fillStyle: '',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillRect() { ensureSize(); },
    drawImage(src) {
      ensureSize();
      if (src?._pixels && src.width === width && src.height === height) {
        pixels.set(src._pixels);
      } else if (src?._pixels) {
        pixels.set(src._pixels.subarray(0, Math.min(pixels.length, src._pixels.length)));
      }
    },
    getImageData() {
      ensureSize();
      return { width, height, data: new Uint8ClampedArray(pixels) };
    },
    putImageData(imgData) {
      ensureSize();
      pixels.set(imgData.data.subarray(0, pixels.length));
    },
  };
  const c = {
    get width() { return width; },
    set width(v) { width = v; ensureSize(); },
    get height() { return height; },
    set height(v) { height = v; ensureSize(); },
    get _pixels() { ensureSize(); return pixels; },
    getContext: () => ctx,
    toDataURL() {
      // Encode raw pixel bytes in base64 so tests can inspect the exact encoded pixels.
      ensureSize();
      return `data:image/jpeg;base64,${Buffer.from(pixels).toString('base64')}`;
    },
  };
  return c;
}

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
    if (tag === 'canvas') return pixelCanvas();
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); }
  append(...kids) { for (const k of kids) if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } }
  insertBefore(k) { this.append(k); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  click() { if (!this.disabled) for (const fn of this.listeners.click || []) fn({ target: this, preventDefault() {}, stopPropagation() {} }); }
  focus() {}
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  querySelectorAll() { return []; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}

function matches(n, sel) {
  if (sel.startsWith('[')) {
    const [k, v] = sel.slice(1, -1).split('=');
    return Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v.replace(/"/g, ''));
  }
  if (sel.startsWith('.')) return String(n.attrs.class || '').split(' ').includes(sel.slice(1));
  return n.tag === sel;
}

function fakePage() {
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const gameRoot = new FakeEl('div');
  gameRoot.id = 'game-root';
  body.append(gameRoot);
  const saved = [];
  globalThis.document = {
    baseURI: 'https://groddle.localhost/',
    body,
    head,
    createElement: (tag) => new FakeEl(tag),
    createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    const b = init.body ? JSON.parse(init.body) : undefined;
    saved.push({ path, body: b });
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ snap: { id: 1 }, snaps: [], max: 60 }), text: async () => '' };
  };
  return {
    body,
    saved,
    done() {
      for (const k of ['document', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnaps']) delete globalThis[k];
    },
  };
}

/** A crisp checkerboard-cross test image that clearly changes under either horizontal or vertical 1D blur. */
function crispCross(w = 160, h = 160) {
  return makeImg(w, h, (x, y) => (x < w / 2 && y < h / 2 ? [240, 40, 40, 255] : [20, 20, 20, 255]));
}

function decodeImgSrc(src) {
  const b64 = String(src || '').replace(/^data:image\/jpeg;base64,/, '');
  return new Uint8ClampedArray(Buffer.from(b64, 'base64'));
}

describe('snaps-feature: viewport Snaps blur when buzzed/smashed, whole-house Snaps stay crisp', () => {
  it('viewport Snap is blurred with buff_buzzed or buff_smashed and sharp when sober', async () => {
    const page = fakePage();
    try {
      const source = crispCross(160, 160);
      const takeWithBuffs = async (buffs, mode = 'multiplayer') => {
        const engine = {
          mode,
          started: true,
          inv: {},
          pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
          player: { x: 100, y: 100 },
          streetTsid: 'LA5101HF7F429W',
          viewWidth: 960,
          renderer: { resolution: 1 },
          hasBuff: (id) => buffs.includes(id),
          snapshotView: () => pixelCanvas(source.width, source.height, source.data),
          playSound: () => {},
          toast: () => {},
          setData: () => {},
          query: () => null,
        };
        snapsFeature.init(engine);
        assert.equal(snapsFeature.cameraSnap(engine, {}), true);
        // Wait past flash() 110 ms timer so openPolaroid mounts the <img>.
        await new Promise((r) => setTimeout(r, 150));
        const img = page.body.querySelector('.snap-polaroid')?.querySelector('img');
        assert.ok(img, 'polaroid image mounted');
        const pixels = decodeImgSrc(img.attrs.src);
        // Clean up dialog before next shot.
        page.body.querySelector('[data-snap-discard]')?.click();
        page.body.querySelector('[data-snap-close]')?.click();
        return pixels;
      };

      const sober = await takeWithBuffs([]);
      assert.deepEqual(sober, source.data, 'sober viewport Snap stays exact sharp pixels');

      const otherBuff = await takeWithBuffs(['purple_flower', 'no_no_powder']);
      assert.deepEqual(otherBuff, source.data, 'non-alcohol buffs do not blur viewport Snaps');

      const buzzed = await takeWithBuffs(['buff_buzzed']);
      assert.notDeepEqual(buzzed, source.data, 'buff_buzzed blurs viewport Snap');
      // 50% sharp overlay check: interior of bright quadrant keeps high red value even after blur.
      assert.ok(buzzed[(40 * 160 + 40) * 4] > 140, 'bright quadrant retains sharp intensity');

      const smashed = await takeWithBuffs(['buff_smashed']);
      assert.notDeepEqual(smashed, source.data, 'buff_smashed blurs viewport Snap');

      const soloBuzzed = await takeWithBuffs(['buff_buzzed'], 'solo');
      assert.notDeepEqual(soloBuzzed, source.data, 'solo viewport Snap also blurs when buzzed');
    } finally {
      page.done();
    }
  });

  it('whole-house Snap stays completely crisp even while both buff_buzzed and buff_smashed are active', async () => {
    const page = fakePage();
    try {
      const state = createHomeDecorState({ layout: 'house', wallSegments: 7 });
      const room = roomPieces(state, { floorY: INTERIOR.floorY, leftOpen: true });
      const floors = [{ index: 0, top: room.top, bottom: room.bottom, frameTop: room.frameTop, bound: room.bound, pitch: room.pitch, width: room.width, x0: 600, live: true }];
      const world = { x: 0, y: 0 };

      let readPixels = null;
      const io = {
        read(_container, opts) {
          const w = Math.round(opts.width * opts.resolution);
          const h = Math.round(opts.height * opts.resolution);
          const img = crispCross(w, h);
          readPixels = img.data;
          return pixelCanvas(w, h, img.data);
        },
        canvas: (w, h) => pixelCanvas(w, h),
      };

      const engine = {
        mode: 'multiplayer',
        started: true,
        inv: {},
        worldW: 2000,
        entityLayer: { parent: world },
        viewAt(_frame, fn) { return fn(); },
        homeShotIo: io,
        pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
        player: { x: 700, y: 620 },
        streetTsid: 'RH_HOME_INT',
        renderer: { resolution: 0.2 }, // small resolution for fast exact pixel comparison
        hasBuff: (id) => id === 'buff_buzzed' || id === 'buff_smashed',
        homeContext: () => ({ inHome: true, owned: true, room: 'interior' }),
        playSound: () => {},
        toast: () => {},
        setData: () => {},
        query(hook) {
          if (hook === 'neighboursVisiting') return false;
          if (hook === 'homeShotSource') return { kind: 'house', width: floors[0].width, floors };
          return null;
        },
      };

      snapsFeature.init(engine);
      assert.equal(await snapsFeature.cameraWholeSnap(engine, {}), true);
      await new Promise((r) => setTimeout(r, 150));
      const img = page.body.querySelector('.snap-polaroid')?.querySelector('img');
      assert.ok(img, 'whole-house polaroid mounted');
      const got = decodeImgSrc(img.attrs.src);
      assert.ok(readPixels && readPixels.length === got.length, 'whole-house dimensions matched');
      assert.deepEqual(got, readPixels, 'whole-house Snap stays completely crisp when buzzed/smashed');
    } finally {
      page.done();
    }
  });
});
