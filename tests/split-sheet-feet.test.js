// A sheet whose 3x render is split into part files (js/sprite-hires.js SPLIT_SPRITES) keeps every
// frame standing on its 1x foot once the frame moves to a part. The Spinning Wheel's spin sheets are
// split, its appear and prize sheets are not: on a sharp screen the wheel hopped up 12 cell px for
// the spin and dropped back for the prize (Gameshow Ticket wheel report, 2026-12-01).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const PUBLIC = join(root, 'public');
// The wheel's 514x450 cell, stored cropped to its 172x267 art box (game.js WHEEL_TRIM).
const WHEEL_TRIM = { x: 170, y: 181, w: 514, h: 450 };
const WHEEL = 'assets/sprites/spinning-wheel/';

async function setup() {
  // A small stand-in for Pixi: sources and textures as js/textures.js and js/sprite-hires.js make them.
  class ImageSource {
    constructor(o) { Object.assign(this, o); }
    once() {}
    on() {}
  }
  class Texture {
    constructor({ source, frame, orig, trim }) {
      this.source = source;
      this.frame = { ...frame };
      this.orig = orig || frame || { width: 1, height: 1 };
      this.trim = trim || null;
    }
    once() {}
    update() {}
  }
  globalThis.PIXI = { ImageSource, Texture };
  // The part files are fetched and decoded; only that they exist matters here.
  globalThis.fetch = async (url) => {
    const path = String(url).replace(/^.*?(assets\/)/, '$1');
    return existsSync(join(PUBLIC, path)) ? new Response(new Uint8Array(1)) : new Response('', { status: 404 });
  };
  globalThis.createImageBitmap = async () => ({ close() {} });
  const textures = await import('../public/js/textures.js?v=876c267d');
  const hires = await import('../public/js/sprite-hires.js?v=f1632931');
  const feet = await import('../public/js/sprite-feet.js?v=73835e56');
  // A 1352 px wide window at 2 device pixels draws the 3x sheets.
  hires.installHiresSprites(textures, { dpr: 2, viewWidth: 1352 });
  return { textures, hires, feet };
}

function cutter(textures) {
  return (url, i, { fw, fh, cols, trim = null }) => {
    const frame = { x: (i % cols) * fw, y: Math.floor(i / cols) * fh, width: fw, height: fh };
    const layout = trim ? { orig: { x: 0, y: 0, width: trim.w, height: trim.h }, trim: { x: trim.x, y: trim.y, width: fw, height: fh } } : {};
    return textures.frameTexture(textures.sourceFromUrl(url), frame, layout);
  };
}

test('the Spinning Wheel stands on one base line through appear, spin and prize at 3x', async () => {
  const { textures, hires, feet } = await setup();
  const cut = cutter(textures);
  const art = { fw: 172, fh: 267, trim: WHEEL_TRIM };
  const appear = Array.from({ length: 14 }, (_, i) => cut(`${WHEEL}appear.webp`, i, { ...art, cols: 7 }));
  const spin = Object.fromEntries(['white', 'green', 'red'].map((c) => [c, Array.from({ length: 53 }, (_, i) => cut(`${WHEEL}${c}-spin.webp`, i, { ...art, cols: 7 }))]));
  const end = cut(`${WHEEL}green-end.webp`, 7, { ...art, cols: 1 });
  // The disappear keeps the whole cell (its smoke fills it); its first frame is the wheel still standing.
  const gone = cut(`${WHEEL}disappear.webp`, 0, { fw: 514, fh: 450, cols: 6 });
  // The wheel's spawn fetches the spin's 3x (game.js preloadWheelSheets): its frames move to the parts.
  for (const c of Object.keys(spin)) {
    const url = `${WHEEL}${c}-spin.webp`;
    const source = spin[c][0].source;
    assert.ok(hires.SPLIT_SPRITES.has(url), `${c} spin is a split sheet`);
    assert.equal(await hires.upgradeSource(source, url, () => Promise.resolve(source)), true, `${c} spin parts arrived`);
    assert.notEqual(spin[c][0].source, source, `${c} spin frame 0 draws from its 3x part`);
  }
  const anchor = () => ({ x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } });
  class Wheel {
    constructor(list) { this.anchor = anchor(); this._list = list; }
    get textures() { return this._list; }
    set textures(v) { this._list = v; }
  }
  const wheel = feet.standOnFeet(new Wheel(appear));
  const base = () => Math.round(wheel.anchor.y * WHEEL_TRIM.h * 100) / 100;
  const seen = { appear: base() };
  assert.equal(seen.appear, 438, 'the stand is drawn 438 px down its 450 px cell');
  for (const c of Object.keys(spin)) {
    wheel.textures = spin[c];
    seen[`${c}_spin`] = base();
  }
  wheel.textures = [end];
  seen.green_end = base();
  wheel.textures = [gone];
  seen.disappear = base();
  for (const [phase, y] of Object.entries(seen)) assert.equal(y, 438, `${phase}: the base stays on the ground (${JSON.stringify(seen)})`);
  assert.equal(Math.round(wheel.anchor.x * WHEEL_TRIM.w * 10) / 10, 252.5, 'and in the same place across');
  delete globalThis.PIXI;
});

test('every split 3x sheet keeps its frames on their measured 1x foot', async () => {
  const { textures, hires, feet } = await setup();
  const { SPRITE_FEET } = await import('../public/js/sprite-feet-data.js?v=20023ce9');
  const cut = cutter(textures);
  const trims = new Map(['white', 'green', 'red'].map((c) => [`${WHEEL}${c}-spin.webp`, WHEEL_TRIM]));
  const moved = [];
  for (const [url, split] of hires.SPLIT_SPRITES) {
    const trim = trims.get(url) || null;
    const cell = trim ? { width: trim.w, height: trim.h } : { width: split.fw, height: split.fh };
    const row = SPRITE_FEET[url];
    // Only sheets measured at their cell size have a foot of their own to keep.
    const cuts = !row ? [] : Array.isArray(row[0]) ? row : [row];
    if (!cuts.some((c) => Math.abs(c[0] - cell.width) < 0.6 && Math.abs(c[1] - cell.height) < 0.6)) continue;
    const want = feet.footOf(url, cell);
    const source = textures.sourceFromUrl(url);
    const frame = cut(url, 0, { fw: split.fw, fh: split.fh, cols: split.cols, trim });
    assert.equal(await hires.upgradeSource(source, url, () => Promise.resolve(source)), true, `${url}: parts arrived`);
    assert.notEqual(frame.source, source, `${url}: frame 0 moved to its part`);
    // A frame cut once the parts are in moves to its part at once (js/textures.js trackFrameTextures).
    const late = cut(url, 0, { fw: split.fw, fh: split.fh, cols: split.cols, trim });
    for (const [which, t] of [['moved', frame], ['cut late', late]]) {
      const got = feet.textureFoot(t);
      assert.ok(Math.abs(got.x - want.x) < 1e-9 && Math.abs(got.y - want.y) < 1e-9,
        `${url} (${which}): foot ${JSON.stringify(got)}, its 1x foot ${JSON.stringify(want)}`);
    }
    moved.push(url);
  }
  assert.ok(moved.length >= 40, `split sheets checked: ${moved.length}`);
  delete globalThis.PIXI;
});
