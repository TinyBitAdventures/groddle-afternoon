/**
 * Idea I342 (Austin 2026-12-11, players: crop snaps, smaller frames, touch a Snap up after taking it):
 * Crop on the snap card, the Darkroom for your own Snaps, Snap Frame sizes and Fit in the frame, all
 * tied to Snapshottery (the imagination upgrade `snapshotting`) and its four filter packs.
 *
 * - Crop maths (js/snap-darkroom.js): boxes stay inside the picture, keep their shape and never go under
 *   the least a Snap may be (the site's SnapImage::MIN_W x MIN_H); shares round-trip.
 * - The card (features/snaps-feature.js on a fake page): Crop, its shapes and keys, Done; Save sends the
 *   cropped picture, its recipe and the picture as taken (only when it differs).
 * - The Darkroom: who may open it (never a Snap moderators hid, only with Snapshottery), which filters
 *   (the packs you own), what a save sends (the caption alone, or the picture and its recipe), and the
 *   frames told (edited:<id>).
 * - Frame sizes: Small, Medium, Large as Change style choices, the SWF's frame drawn round each picture
 *   size with the border at its own width (tools/snap-frame/build.mjs).
 * - Fit in the frame: kept on the frame's row, carried to a visitor's copy, drawn from it.
 * - The site (groddle-afternoon-site src/Snaps.php, src/PlayerPages.php) on a throwaway database
 *   (tests/fixtures/snaps/snap-darkroom-route.php): originals kept and served to their owner only,
 *   recipes, filter packs gated, hidden Snaps never edited, frames see the new version.
 *
 * Run: node --test tests/snapframe-342.test.js (GRODDLE_SITE_DIR for a site worktree; MariaDB as
 * tests/snap-frame.test.js finds it).
 */
import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  CROP_SHAPES, DARKROOM_UPGRADE, canCrop, clampCrop, cleanRecipe, cropFromShares, cropMin, cropShares, darkroomChange, darkroomFilters,
  darkroomState, growCrop, isWhole, mayUseFilter, moveCrop, resizeCrop, sameRecipe, shapeCrop, shapeOf, shapeRatio, wholeCrop,
} from '../public/js/snap-darkroom.js?v=abdb36eb';
import { FILTER_PACKS } from '../public/js/snap-filters.js?v=5723b041';
import { SNAP_MIN_H, SNAP_MIN_W, isSnapUrl } from '../public/js/snaps.js?v=6b6ed85c';
import {
  FIT_DEFAULT, FIT_ZOOM_MAX, SNAP_FRAME, SNAP_FRAME_CLASS, SNAP_FRAME_SIZES, SNAP_FRAME_SIZE_CREDITS, SNAP_FRAME_UPGRADES,
  cleanFit, coverScale, fitLayout, frameFit, panFit, snapFrameGeometry, snapFrameSize, zoomFit,
} from '../public/js/snap-frame.js?v=c0ad0a82';
import { FURNITURE_UPGRADES, listUpgrades, pieceLabel, upgradeVerb } from '../public/js/furniture-upgrades.js?v=245e8421';
import { furnitureSize, normalizeHomeDecorState, pieceArt } from '../public/js/home-decor.js?v=1e6d1d0a';
import { snapsFeature } from '../public/js/features/snaps-feature.js?v=e5495918';
import { homesFeature, visitorHomeState } from '../public/js/features/homes-feature.js?v=ac4428b7';
import { snapFrameFeature, CLASS_SNAP_FRAME_TARGET } from '../public/js/features/snap-frame-feature.js?v=dfe3b018';
import { imageSize } from '../tools/image-size.mjs';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const read = (f) => readFileSync(join(GAME_DIR, f), 'utf8');
const HAS_SITE = existsSync(join(SITE_DIR, 'src/Snaps.php'));

/* ------------------------------------------------------------------ */
/* Crop maths                                                           */
/* ------------------------------------------------------------------ */

describe('I342 crop maths', () => {
  const W = 1920;
  const H = 1200;
  const FRAME = 144 / 70;

  it('three shapes: Free, the Snap Frame\'s 144 : 70, Square', () => {
    assert.deepEqual(CROP_SHAPES.map((s) => s.id), ['free', 'frame', 'square']);
    assert.equal(shapeRatio('frame'), FRAME);
    assert.equal(shapeRatio('square'), 1);
    assert.equal(shapeRatio('free'), 0);
    assert.equal(shapeRatio('nonsense'), 0);
  });

  it('never smaller than a Snap may be, its shape kept', () => {
    assert.deepEqual(cropMin(W, H, 0), { w: SNAP_MIN_W, h: SNAP_MIN_H });
    assert.deepEqual(cropMin(W, H, 1), { w: 320, h: 320 });
    const f = cropMin(W, H, FRAME);
    assert.ok(f.h >= SNAP_MIN_H && f.w >= SNAP_MIN_W, JSON.stringify(f));
    assert.ok(Math.abs(f.w / f.h - FRAME) < 0.02);
    assert.deepEqual(clampCrop({ x: 10, y: 10, w: 20, h: 20 }, W, H, 0), { x: 10, y: 10, w: 320, h: 160 }, 'a tiny box grows to the least');
    assert.equal(canCrop(320, 160), false, 'already the least: nothing to crop');
    assert.equal(canCrop(960, 540), true);
    assert.equal(canCrop(200, 600), false);
  });

  it('a box stays inside the picture and in its shape', () => {
    assert.deepEqual(clampCrop({ x: -50, y: 1100, w: 600, h: 300 }, W, H, 0), { x: 0, y: 900, w: 600, h: 300 });
    const sq = clampCrop({ x: 1800, y: 0, w: 900, h: 10 }, W, H, 1);
    assert.equal(sq.w, sq.h, 'Square');
    assert.ok(sq.x + sq.w <= W && sq.y + sq.h <= H);
    const big = clampCrop({ x: 0, y: 0, w: 5000, h: 5000 }, W, H, 1);
    assert.deepEqual(big, { x: 0, y: 0, w: 1200, h: 1200 }, 'never past the picture');
  });

  it('a shape\'s largest box, centred on the box before', () => {
    const f = shapeCrop(W, H, FRAME);
    assert.equal(f.w, W);
    assert.equal(f.h, Math.round(W / FRAME));
    assert.ok(Math.abs(f.y - (H - f.h) / 2) <= 1, 'centred');
    assert.equal(shapeOf(f), 'frame');
    const sq = shapeCrop(W, H, 1, { x: 1500, y: 0, w: 400, h: 400 });
    assert.deepEqual([sq.w, sq.h, sq.x + sq.w], [1200, 1200, W], 'pushed back inside');
    assert.equal(shapeOf(sq), 'square');
    assert.deepEqual(shapeCrop(W, H, 0), wholeCrop(W, H), 'Free: the whole picture');
  });

  it('moving and resizing by a corner keep the far corner, the bounds and the shape', () => {
    const b = { x: 400, y: 300, w: 640, h: 400 };
    assert.deepEqual(moveCrop(b, 5000, -5000, W, H), { x: W - 640, y: 0, w: 640, h: 400 });
    const se = resizeCrop(b, 'se', 100, 50, W, H, 0);
    assert.deepEqual(se, { x: 400, y: 300, w: 740, h: 450 });
    const nw = resizeCrop(b, 'nw', -100, -1000, W, H, 0);
    assert.deepEqual([nw.x + nw.w, nw.y + nw.h, nw.y], [1040, 700, 0], 'the south-east corner stays; the top stops at the edge');
    const sq = resizeCrop({ x: 400, y: 300, w: 400, h: 400 }, 'ne', 300, 0, W, H, 1);
    assert.equal(sq.w, sq.h);
    assert.deepEqual([sq.x, sq.y + sq.h], [400, 700], 'the south-west corner stays');
    const tiny = resizeCrop(b, 'se', -2000, -2000, W, H, 0);
    assert.deepEqual([tiny.w, tiny.h], [320, 160], 'never under the least');
    const grown = growCrop(b, 38, 0, W, H, 0);
    assert.deepEqual([grown.x, grown.y, grown.w], [400, 300, 678], 'Shift and the arrows grow it from its top-left');
  });

  it('shares round-trip at any size; the whole picture is no crop', () => {
    const b = { x: 192, y: 120, w: 960, h: 600 };
    const shares = cropShares(b, W, H);
    assert.deepEqual(shares, [0.1, 0.1, 0.5, 0.5]);
    assert.deepEqual(cropFromShares(shares, W, H), b);
    assert.deepEqual(cropFromShares(shares, 960, 600), { x: 96, y: 60, w: 480, h: 300 }, 'the same part of a smaller copy');
    assert.equal(isWhole(wholeCrop(W, H), W, H), true);
    assert.equal(isWhole(b, W, H), false);
  });
});

/* ------------------------------------------------------------------ */
/* The Darkroom's rules                                                 */
/* ------------------------------------------------------------------ */

const snapRow = (id, over = {}) => ({
  id,
  url: `/players/910/snaps/${id}/picture`,
  small: `/players/910/snaps/${id}/small`,
  download: `/players/910/snaps/${id}/download`,
  street: 'GLI3272LOTD1B1F',
  caption: `Snap ${id}`,
  width: 960,
  height: 600,
  at: '2026-12-11T13:37:28Z',
  public: false,
  page: null,
  original: null,
  recipe: null,
  ...over,
});

describe('I342 the Darkroom: who, from what, with which filters', () => {
  const CARD = ['snapshotting', 'snapshottery_basic_filter_pack'];

  it('needs only Snapshottery (no new upgrade, a call for Austin)', () => {
    assert.equal(DARKROOM_UPGRADE, 'snapshotting');
    assert.equal(darkroomState(snapRow(1), []).ok, false);
    assert.match(darkroomState(snapRow(1), []).reason, /Snapshottery/);
    assert.equal(darkroomState(snapRow(1), ['snapshotting']).ok, true);
  });

  it('a Snap with its picture as taken starts clean, from its recipe; an older one goes on top', () => {
    const clean = darkroomState(snapRow(1, { original: '/players/910/snaps/1/original?v=0123abcd', recipe: { c: [0, 0, 0.5, 0.5], f: 'boost_filter', a: 0.8 } }), CARD);
    assert.deepEqual([clean.ok, clean.mode, clean.base], [true, 'clean', '/players/910/snaps/1/original?v=0123abcd']);
    assert.deepEqual(clean.recipe, { c: [0, 0, 0.5, 0.5], f: 'boost_filter', a: 0.8 });
    const old = darkroomState(snapRow(2), CARD);
    assert.deepEqual([old.ok, old.mode, old.base], [true, 'onTop', '/players/910/snaps/2/picture']);
    assert.deepEqual(old.recipe, { c: null, f: '', a: 1 }, 'an older Snap starts as it looks now');
    assert.equal(darkroomState(snapRow(3, { original: 'https://evil.example/x.jpg' }), CARD).mode, 'onTop', 'only the site\'s own route');
  });

  it('a Snap moderators hid never opens (it stays hidden)', () => {
    const st = darkroomState(snapRow(1, { hidden: true, original: '/players/910/snaps/1/original' }), CARD);
    assert.equal(st.ok, false);
    assert.match(st.reason, /Moderators hid this Snap/);
  });

  it('only the filter packs you own', () => {
    assert.deepEqual(darkroomFilters(['snapshotting']).map((f) => f.tsid), [''], 'no packs: Normal only');
    assert.deepEqual(darkroomFilters(CARD).map((f) => f.tsid), ['', ...FILTER_PACKS.snapshottery_basic_filter_pack.map((f) => f.tsid)]);
    assert.equal(mayUseFilter('boost_filter', CARD), true);
    assert.equal(mayUseFilter('piggy_filter', CARD), false, 'Do Hue Want This is not owned');
    assert.equal(mayUseFilter('', []), true);
  });

  it('the site gates the same packs (Snaps::FILTER_PACKS is js/snap-filters.js FILTER_PACKS)', { skip: !HAS_SITE && 'no site repo' }, () => {
    const php = readFileSync(join(SITE_DIR, 'src/Snaps.php'), 'utf8');
    const block = php.match(/FILTER_PACKS = \[([\s\S]*?)\];/)?.[1] || '';
    const site = Object.fromEntries([...block.matchAll(/'(\w+)' => '(\w+)'/g)].map((m) => [m[1], m[2]]));
    const game = Object.fromEntries(Object.entries(FILTER_PACKS).flatMap(([pack, list]) => list.map((f) => [f.tsid, pack])));
    assert.deepEqual(site, game);
    assert.match(php, /public const DARKROOM_UPGRADE = self::UPGRADE;/, 'no new upgrade on the site either');
  });

  it('a recipe is kept clean; a save sends only what changed', () => {
    assert.deepEqual(cleanRecipe({ c: [0, 0, 1, 1], f: 'nope', a: 3 }), { c: null, f: '', a: 1 }, 'the whole picture and an unknown filter are nothing');
    assert.deepEqual(cleanRecipe({ c: [0.25, 0, 0.5, 1], f: 'holga_filter', a: 0.333 }), { c: [0.25, 0, 0.5, 1], f: 'holga_filter', a: 0.33 });
    assert.equal(cleanRecipe({ c: [0.8, 0, 0.5, 1] }).c, null, 'past the edge');
    assert.equal(sameRecipe({ c: null, f: '' }, null), true);
    assert.equal(darkroomChange({ caption: 'Snap 1', was: 'Snap 1', recipe: { c: null, f: '' }, wasRecipe: { c: null, f: '', a: 1 } }), null);
    assert.deepEqual(darkroomChange({ caption: 'New words', was: 'Snap 1', recipe: { c: null, f: '' }, wasRecipe: null }), { caption: 'New words' });
    assert.deepEqual(darkroomChange({ caption: '', was: '', recipe: { c: [0, 0, 0.5, 0.5], f: '' }, wasRecipe: null }), { recipe: { c: [0, 0, 0.5, 0.5], f: '', a: 1 } });
    assert.deepEqual(darkroomChange({ caption: '', was: '', recipe: { c: null, f: 'boost_filter', a: 1 }, wasRecipe: { c: null, f: 'boost_filter', a: 1 }, mode: 'clean' }), null, 'the same recipe again: no new picture');
    assert.deepEqual(darkroomChange({ caption: '', was: '', recipe: { c: null, f: 'boost_filter', a: 1 }, wasRecipe: null, mode: 'onTop' }).recipe.f, 'boost_filter', 'on top: a filter is a change');
  });

  it('pictures of an edited Snap carry their version; the picture as taken is a route too', () => {
    assert.ok(isSnapUrl('/players/910/snaps/12/picture?v=0b8417dd'));
    assert.ok(isSnapUrl('/players/910/snaps/12/small?v=0b8417dd'));
    assert.ok(isSnapUrl('/players/910/snaps/12/original?v=0b8417dd'));
    for (const bad of ['/players/910/snaps/12/picture?v=zz', '/players/910/snaps/12/picture?x=1', '/players/910/snaps/12/original.jpg']) assert.equal(isSnapUrl(bad), false, bad);
  });
});

/* ------------------------------------------------------------------ */
/* The card and the Darkroom on a fake page                             */
/* ------------------------------------------------------------------ */

function fakeCanvas(w = 0, h = 0) {
  return {
    width: w,
    height: h,
    getContext: () => ({
      fillRect() {}, drawImage() {}, putImageData() {},
      getImageData: (x, y, cw, ch) => ({ data: new Uint8ClampedArray(Math.max(1, cw * ch * 4)), width: cw, height: ch }),
      set fillStyle(v) {}, set imageSmoothingEnabled(v) {}, set imageSmoothingQuality(v) {},
    }),
    toDataURL: () => `data:image/jpeg;base64,${'A'.repeat(4000)}`,
  };
}

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    this.style = {};
    this.dataset = {};
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
    if (tag === 'canvas') Object.assign(this, fakeCanvas());
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'id') this.id = String(v);
  }
  getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n.tag === 'body'; }
  append(...kids) { for (const k of kids) if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } }
  insertBefore(k) { this.append(k); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() { globalThis.document.activeElement = this; }
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  querySelectorAll(sel) { return this.all().filter((n) => matches(n, sel)); }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}
function matches(n, sel) {
  if (sel.startsWith('[')) {
    const [k, v] = sel.slice(1, -1).split('=');
    return Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v.replace(/^"|"$/g, ''));
  }
  if (sel.startsWith('.')) return String(n.attrs.class || '').split(' ').includes(sel.slice(1));
  if (sel.startsWith('#')) return n.id === sel.slice(1);
  return n.tag === sel;
}

function fakePage(routes, calls) {
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const gameRoot = new FakeEl('div');
  gameRoot.id = 'game-root';
  const more = new FakeEl('div');
  more.id = 'more-list';
  body.append(gameRoot, more);
  globalThis.document = {
    baseURI: 'https://groddle.localhost/',
    body,
    head,
    activeElement: null,
    createElement: (tag) => new FakeEl(tag),
    createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  // The Darkroom loads its picture through an Image: here it arrives at once, 960 x 600.
  globalThis.Image = class { set src(v) { this._src = v; this.naturalWidth = 960; this.naturalHeight = 600; setImmediate(() => this.onload?.()); } get src() { return this._src; } };
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    const b = init.body ? JSON.parse(init.body) : undefined;
    const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    calls.push({ path, method, body: b });
    const answer = routes(path, method, b) || { status: 404, body: { code: 'nope', message: 'nope' } };
    return { status: answer.status || 200, ok: (answer.status || 200) < 300, headers: { get: () => null }, json: async () => answer.body, text: async () => '' };
  };
  return { body, done() { for (const k of ['document', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'Image', 'groddleSnaps']) delete globalThis[k]; } };
}

function fakeEngine(over = {}) {
  const log = { toasts: [], data: {}, queries: [] };
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv: {},
    pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
    player: { x: 10, y: 20 },
    streetTsid: 'GLI2V0UN7RD1T2J',
    viewWidth: 960,
    renderer: { resolution: 1 },
    snapshotView: () => fakeCanvas(960, 600),
    toast: (m) => log.toasts.push(m),
    playSound: () => {},
    setData: (k, v) => { log.data[k] = v; },
    query: (hook, ...args) => { log.queries.push([hook, args[0]]); return null; },
    ...over,
  };
  return { engine, log };
}

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('I342 Crop on the snap card (fake page)', () => {
  let page;
  let calls;
  beforeEach(() => {
    calls = [];
    page = fakePage((path, method, body) => (path === 'snaps' && method === 'POST' ? { status: 201, body: { snap: snapRow(9, { caption: body.caption }), snaps: [snapRow(9)], max: 60 } } : null), calls);
  });
  afterEach(() => page.done());

  const card = () => page.body.querySelector('[data-snap-dialog]');

  it('Crop, a shape and the keys, Done: Save sends the crop, its recipe and the picture as taken', async () => {
    const { engine, log } = fakeEngine();
    snapsFeature.init(engine);
    snapsFeature.cameraSnap(engine, {});
    await wait(150);
    assert.ok(card(), 'the polaroid');
    const crop = card().querySelector('[data-snap-crop]');
    assert.ok(crop && !crop.disabled, 'Crop, for anyone with Snapshottery');
    const box = card().querySelector('[data-snap-crop-box]');
    assert.equal(box.hidden, true);
    crop.click();
    assert.equal(box.hidden, false, 'the box over the picture');
    assert.deepEqual(card().querySelectorAll('[data-snap-crop-shape]').map((b) => b.textContent), ['Free', 'Snap Frame', 'Square']);
    card().querySelector('[data-snap-crop-shape="square"]').click();
    assert.equal(log.data.snapCropDraft, '180,0,600,600', 'the largest square, centred');
    box.fire('keydown', { key: 'ArrowRight' });
    assert.equal(log.data.snapCropDraft, '199,0,600,600', 'an arrow moves it 2%');
    box.fire('keydown', { key: 'ArrowLeft', shiftKey: true });
    assert.equal(log.data.snapCropDraft, '199,0,581,581', 'Shift and an arrow size it, still square');
    card().querySelector('[data-snap-crop-done]').click();
    assert.equal(log.data.snapCropped, '199,0,581,581');
    assert.equal(log.data.snapCropShape, 'square');
    card().querySelector('[data-snap-save]').click();
    await wait(50);
    const save = calls.find((c) => c.path === 'snaps' && c.method === 'POST');
    assert.ok(save, 'saved');
    assert.deepEqual(save.body.edit, { c: cropShares({ x: 199, y: 0, w: 581, h: 581 }, 960, 600), f: '', a: 1 });
    assert.equal(typeof save.body.original, 'string', 'the picture as taken, for the Darkroom');
    assert.ok(save.body.image.length > 0);
  });

  it('no crop and no filter: the recipe alone, no second picture', async () => {
    const { engine } = fakeEngine();
    snapsFeature.init(engine);
    snapsFeature.cameraSnap(engine, {});
    await wait(150);
    card().querySelector('[data-snap-save]').click();
    await wait(50);
    const save = calls.find((c) => c.path === 'snaps' && c.method === 'POST');
    assert.deepEqual(save.body.edit, { c: null, f: '', a: 1 });
    assert.equal('original' in save.body, false, 'nothing kept twice');
  });

  it('solo: Crop works before Download, and says the Darkroom is online', async () => {
    const { engine, log } = fakeEngine({ mode: 'solo' });
    snapsFeature.init(engine);
    snapsFeature.cameraSnap(engine, {});
    await wait(150);
    card().querySelector('[data-snap-crop]').click();
    card().querySelector('[data-snap-crop-shape="frame"]').click();
    card().querySelector('[data-snap-crop-done]').click();
    assert.equal(log.data.snapCropShape, 'frame');
    assert.ok(card().querySelector('[data-snap-darkroom-online]'), 'online only, said so');
    card().querySelector('[data-snap-download]').click();
    assert.match(log.data.snapsLast, /^crop:|^downloaded:/);
    assert.equal(calls.length, 0, 'solo sends nothing');
  });
});

describe('I342 the Darkroom (fake page)', () => {
  let page;
  let calls;
  let album;
  beforeEach(() => {
    calls = [];
    album = [
      snapRow(3, { original: '/players/910/snaps/3/original', recipe: { c: null, f: '', a: 1 } }),
      snapRow(2),
      snapRow(1, { hidden: true, original: '/players/910/snaps/1/original', recipe: { c: null, f: '', a: 1 } }),
    ];
    page = fakePage((path, method, body) => {
      if (path === 'snaps' && method === 'GET') return { body: { snaps: album, max: 60 } };
      const m = path.match(/^snaps\/(\d+)\/edit$/);
      if (m && method === 'POST') {
        const id = Number(m[1]);
        if (album.find((x) => x.id === id)?.hidden) return { status: 403, body: { code: 'groddle_snap_hidden', message: "Moderators hid this snap, so it can't be edited." } };
        album = album.map((x) => (x.id === id ? { ...x, ...(body.caption != null ? { caption: body.caption } : {}), ...(body.image ? { url: `/players/910/snaps/${id}/picture?v=0b8417dd`, recipe: body.edit } : {}) } : x));
        return { body: { snap: album.find((x) => x.id === id), snaps: album, max: 60 } };
      }
      return null;
    }, calls);
  });
  afterEach(() => page.done());

  const room = () => page.body.querySelector('[data-snap-darkroom]');

  it('Edit on the album\'s cards and in the viewer, never on a Snap moderators hid', async () => {
    const { engine } = fakeEngine();
    snapsFeature.init(engine);
    globalThis.groddleSnaps.openAlbum();
    await flush();
    const win = page.body.querySelector('[data-snaps-window]');
    assert.deepEqual(win.querySelectorAll('[data-snap-edit]').map((b) => b.attrs['data-snap-edit']), ['3', '2'], 'not on the hidden Snap 1');
    globalThis.groddleSnaps.openViewer(0);
    const viewer = page.body.querySelector('[data-snap-viewer]');
    assert.equal(viewer.querySelector('[data-snap-edit]').hidden, false);
    viewer.querySelector('[data-snap-step="next"]').click();
    viewer.querySelector('[data-snap-step="next"]').click();
    assert.equal(viewer.querySelector('[data-snap-edit]').hidden, true, 'hidden by moderators: no Edit');
    assert.equal(globalThis.groddleSnaps.openDarkroom(2), false, 'and it never opens');
    assert.equal(room(), null);
  });

  it('without Snapshottery there is no Darkroom', async () => {
    const { engine } = fakeEngine({ pc: { imaginationUpgrades: [], level: 7 } });
    snapsFeature.init(engine);
    globalThis.groddleSnaps.openAlbum();
    await flush();
    assert.equal(page.body.querySelector('[data-snaps-window]').querySelectorAll('[data-snap-edit]').length, 0);
    assert.equal(globalThis.groddleSnaps.openDarkroom(0), false);
  });

  it('a new caption alone sends the caption alone; the frames are told', async () => {
    const { engine, log } = fakeEngine();
    snapsFeature.init(engine);
    await globalThis.groddleSnaps.album();
    assert.equal(globalThis.groddleSnaps.openDarkroom(0), true);
    await flush();
    assert.equal(room().querySelector('[data-snap-darkroom-mode]').attrs['data-snap-darkroom-mode'], 'clean');
    assert.equal(globalThis.groddleSnaps.state().darkroom.ready, true, 'its picture loaded');
    room().querySelector('[data-snap-darkroom-caption]').value = 'A brand new caption';
    room().querySelector('[data-snap-darkroom-save]').click();
    await wait(50);
    const edit = calls.find((c) => c.path === 'snaps/3/edit');
    assert.deepEqual(edit.body, { caption: 'A brand new caption' });
    assert.equal(room(), null, 'closed after the save');
    assert.equal(log.data.snapsLast, 'edited:3');
    assert.deepEqual(log.queries.find(([h]) => h === 'snapChanged')?.[1], { id: 3, what: 'edited' }, 'snap-frame-feature hears it');
  });

  it('an older Snap says it goes on top; a crop sends the picture and its recipe', async () => {
    const { engine } = fakeEngine();
    snapsFeature.init(engine);
    await globalThis.groddleSnaps.album();
    globalThis.groddleSnaps.openDarkroom(1);
    await flush();
    const note = room().querySelector('[data-snap-darkroom-mode]');
    assert.equal(note.attrs['data-snap-darkroom-mode'], 'onTop');
    assert.match(note.textContent, /cropped smaller, and a filter goes on top/);
    room().querySelector('[data-snap-crop]').click();
    room().querySelector('[data-snap-crop-shape="frame"]').click();
    room().querySelector('[data-snap-crop-done]').click();
    room().querySelector('[data-snap-darkroom-save]').click();
    await wait(50);
    const edit = calls.find((c) => c.path === 'snaps/2/edit');
    assert.ok(edit, `sent: ${room()?.querySelector('[data-snap-darkroom-msg]')?.textContent}`);
    assert.ok(edit.body.image, 'a new picture');
    assert.equal(shapeRatio('frame').toFixed(2), ((edit.body.edit.c[2] * 960) / (edit.body.edit.c[3] * 600)).toFixed(2), 'the Snap Frame\'s shape');
    assert.equal('caption' in edit.body, false, 'the caption did not change');
  });

  it('nothing changed: nothing is sent', async () => {
    const { engine } = fakeEngine();
    snapsFeature.init(engine);
    await globalThis.groddleSnaps.album();
    globalThis.groddleSnaps.openDarkroom(0);
    await flush();
    room().querySelector('[data-snap-darkroom-save]').click();
    await flush();
    assert.equal(calls.filter((c) => c.path.endsWith('/edit')).length, 0);
    assert.equal(room().querySelector('[data-snap-darkroom-msg]').textContent, 'Nothing changed.');
  });
});

/* ------------------------------------------------------------------ */
/* Frame sizes                                                          */
/* ------------------------------------------------------------------ */

describe('I342 Snap Frame sizes: Small, Medium, Large', () => {
  it('each keeps the 144 : 70 shape and the 15 px border; Medium is the frame as it was', () => {
    assert.deepEqual(SNAP_FRAME_SIZES.map((s) => s.key), ['small', 'medium', 'large']);
    const m = snapFrameGeometry('');
    assert.deepEqual([m.snapW, m.snapH, m.artW, m.artH, m.pictureDy], [SNAP_FRAME.snapW, SNAP_FRAME.snapH, SNAP_FRAME.artW, SNAP_FRAME.artH, SNAP_FRAME.pictureDy]);
    for (const s of SNAP_FRAME_SIZES) {
      const g = snapFrameGeometry(s.id);
      assert.equal(g.snapW / g.snapH, 144 / 70, s.key);
      assert.deepEqual([g.artW - g.snapW, g.artH - g.snapH], [30, 30], `${s.key}: the border keeps its width`);
      assert.equal(g.pictureDy, -(g.snapH / 2 + 15), `${s.key}: the picture over the matte (getExtraConfig delta_y)`);
    }
    assert.ok(snapFrameGeometry('9201').artW < m.artW && snapFrameGeometry('9202').artW > m.artW);
    assert.equal(snapFrameSize('nonsense').key, 'medium');
  });

  it('Change style on the frame: three free sizes, each drawn from the SWF\'s frame at its own size', () => {
    assert.equal(SNAP_FRAME_SIZE_CREDITS, 0, 'free (a call for Austin)');
    assert.deepEqual(FURNITURE_UPGRADES[SNAP_FRAME_CLASS], SNAP_FRAME_UPGRADES[SNAP_FRAME_CLASS]);
    const piece = { classTsid: SNAP_FRAME_CLASS };
    assert.deepEqual(upgradeVerb(piece), { id: 'change_style', label: 'Change style', tooltip: 'Change it' }, 'Change style from the start');
    const opts = listUpgrades(piece, 'Snap Frame');
    assert.deepEqual(opts.map((o) => o.label).sort(), ['Large Snap Frame', 'Small Snap Frame', 'Snap Frame']);
    assert.ok(opts.every((o) => o.currants === 0 && o.text === 'Free for everyone'));
    for (const s of SNAP_FRAME_SIZES.filter((x) => x.id)) {
      const g = snapFrameGeometry(s.id);
      const art = pieceArt(SNAP_FRAME_CLASS, s.id);
      assert.deepEqual(furnitureSize(SNAP_FRAME_CLASS, s.id), { w: g.artW, h: g.artH }, s.key);
      assert.equal(pieceLabel({ classTsid: SNAP_FRAME_CLASS, upgradeId: s.id }, 'Snap Frame'), s.name);
      const file = join(GAME_DIR, 'public', art.path);
      assert.ok(existsSync(file), art.path);
      const size = imageSize(readFileSync(file));
      assert.deepEqual([size.w, size.h], [g.artW, g.artH], `${art.path} is the size it is drawn`);
      const hires = imageSize(readFileSync(file.replace(/\.webp$/, '@3x.webp')));
      assert.deepEqual([hires.w, hires.h], [g.artW * 3, g.artH * 3]);
    }
    assert.match(read('public/js/sprite-hires.js'), /furniture_snap_frame_small@3x\.webp/);
  });

  it('the frame\'s picture box, hit box and redraw key follow its size', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /const geo = snapFrameGeometry\(upgradeId, frameOrientation\(item\)\);/);
    assert.match(homes, /addFramedSnap\(PIXI, box, item, upgradeId\)/, 'the style the picker previews too');
    const feat = read('public/js/features/snap-frame-feature.js');
    assert.match(feat, /furnitureSize\(SNAP_FRAME_CLASS, row\?\.upgradeId \|\| '', row\)/);
  });
});

/* ------------------------------------------------------------------ */
/* Fit in the frame                                                     */
/* ------------------------------------------------------------------ */

describe('I342 Fit in the frame', () => {
  it('a fit is shares and a zoom, kept only when it differs from the plain fill', () => {
    assert.equal(cleanFit({ x: 0, y: 0, z: 1 }), undefined);
    assert.equal(cleanFit(null), undefined);
    assert.deepEqual(cleanFit({ x: 3, y: -0.12345, z: 99 }), { x: 1, y: -0.123, z: FIT_ZOOM_MAX });
    assert.deepEqual(cleanFit({ x: 'a', y: 0.5, z: 0 }), { x: 0, y: 0.5, z: 1 });
    assert.deepEqual(frameFit({}), FIT_DEFAULT);
  });

  it('the picture always covers the box; x and y choose which part shows', () => {
    const box = SNAP_FRAME;
    const plain = fitLayout(960, 600, box);
    assert.equal(plain.scale, coverScale(960, 600));
    assert.deepEqual([plain.x, plain.y], [0, 0]);
    const right = fitLayout(1920, 600, box, { x: 1, y: 0, z: 1 });
    assert.ok(right.w > box.snapW && right.h === box.snapH, 'a wide picture: room to pan sideways only');
    assert.equal(right.x, -(right.w - box.snapW) / 2, 'the right edge on the frame\'s right edge');
    const low = fitLayout(960, 600, box, { x: 0, y: 1, z: 1 });
    assert.equal(low.y, -(low.h - box.snapH) / 2, 'a 16:10 picture pans up and down');
    const zoomed = fitLayout(960, 600, box, { x: -1, y: 1, z: 2 });
    assert.equal(zoomed.scale, coverScale(960, 600) * 2);
    assert.equal(zoomed.x, (zoomed.w - box.snapW) / 2);
    assert.equal(zoomed.y, -(zoomed.h - box.snapH) / 2);
    assert.ok(zoomed.w >= box.snapW && zoomed.h >= box.snapH);
    // The same view at any frame size (shares, not pixels).
    const small = snapFrameGeometry('9201');
    const a = fitLayout(960, 600, small, { x: 0.5, y: 0, z: 1.5 });
    assert.equal(a.x / (a.w - small.snapW), fitLayout(960, 600, box, { x: 0.5, y: 0, z: 1.5 }).x / (fitLayout(960, 600, box, { x: 0.5, y: 0, z: 1.5 }).w - box.snapW));
  });

  it('dragging pans within the picture, zoom stays in range', () => {
    const box = SNAP_FRAME;
    const f = panFit(FIT_DEFAULT, -20, -5, 960, 600, box);
    assert.ok(f.y > 0, 'dragged up: more of the bottom shows');
    assert.equal(f.x, 0, 'a 16:10 picture fills a 144:70 box side to side: nothing to pan at zoom 1');
    assert.ok(panFit({ x: 0, y: 0, z: 2 }, -20, 0, 960, 600, box).x > 0, 'zoomed in, it pans sideways too');
    assert.equal(panFit(FIT_DEFAULT, 0, -99999, 960, 600, box).y, 1, 'stops at the edge');
    assert.deepEqual(zoomFit(FIT_DEFAULT, 9), { x: 0, y: 0, z: FIT_ZOOM_MAX });
    assert.deepEqual(zoomFit({ x: 0.5, y: 0, z: 2 }, 0.2), { x: 0.5, y: 0, z: 1 });
  });

  it('kept on the frame\'s row in the house save, and a visitor\'s copy carries it', () => {
    const st = normalizeHomeDecorState({ placed: [{ id: 3, classTsid: SNAP_FRAME_CLASS, x: 500, y: 300, snap: 11, fit: { x: 0.5, y: -0.25, z: 2 }, upgradeId: '9202' }, { id: 4, classTsid: 'furniture_walldeco', x: 800, y: 300, fit: { x: 1, y: 1, z: 2 } }] });
    const frame = st.placed.find((r) => r.id === 3);
    assert.deepEqual(frame.fit, { x: 0.5, y: -0.25, z: 2 });
    assert.equal(frame.upgradeId, '9202', 'its size too');
    assert.equal(st.placed.find((r) => r.id === 4).fit, undefined, 'only on a Snap Frame');
    const view = { owner: { id: 77, name: 'Zz' }, home: { style: 'meadow' }, homes: { decor: { placed: [{ id: 3, classTsid: SNAP_FRAME_CLASS, x: 500, y: 300, snap: 11, fit: { x: 0.5, y: -0.25, z: 2 }, upgradeId: '9201' }] } } };
    const row = visitorHomeState(view).decor.placed.find((r) => r.classTsid === SNAP_FRAME_CLASS);
    assert.deepEqual([row.snap, row.frameOwner, row.fit, row.upgradeId], [11, 77, { x: 0.5, y: -0.25, z: 2 }, '9201'], 'the visitor draws the owner\'s view');
  });

  it('every frame draws its row\'s fit (yours and a visited one alike)', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /holder\.snapFit = frameFit\(item\);/);
    assert.match(homes, /const at = fitLayout\(spr\.texture\.width, spr\.texture\.height, F, holder\.snapFit\);/);
    assert.match(homes, /spr\.position\.set\(at\.x, at\.y\);/);
  });

  describe('on your own frame, beside Choose a Snap', () => {
    let keep;
    let row;
    let saved = 0;
    let shown = null;
    const engine = () => ({
      mode: 'multiplayer',
      started: true,
      streetTsid: 'HOME_INTERIOR',
      homeContext: () => ({ inHome: true, owned: true }),
      save: () => { saved += 1; },
      toast: () => {},
      setData: () => {},
      register: (t) => t,
      unregister: () => {},
    });
    beforeEach(() => {
      saved = 0;
      shown = null;
      row = { id: 5, classTsid: SNAP_FRAME_CLASS, x: 600, y: 300, facingRight: true, snap: 12 };
      keep = { _state: homesFeature._state, refreshFurniture: homesFeature.refreshFurniture, pieceStyleVerb: homesFeature.pieceStyleVerb };
      const views = new Map([[5, { get snapPicture() { return { snapShown: shown }; } }]]);
      homesFeature._state = () => ({ scene: { room: 'interior', furnitureViews: views }, decor: { placed: [row] }, mode: null });
      homesFeature.refreshFurniture = () => {};
      homesFeature.pieceStyleVerb = (id) => (Number(id) === 5 ? { id: 'change_style', label: 'Change style', sort: 56, tooltip: 'Change it', enabled: true, reason: '' } : null);
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.document = { baseURI: 'https://groddle.localhost/' };
    });
    afterEach(() => {
      Object.assign(homesFeature, keep);
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.document;
      delete globalThis.groddleSnapFrame;
    });

    it('Fit in the frame waits for the Snap\'s picture; Change style offers the sizes', () => {
      const e = engine();
      snapFrameFeature.init(e);
      let verbs = snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e);
      assert.deepEqual(verbs.map((v) => v.label), ['Choose a Snap', 'Fit in the frame', 'Change style']);
      assert.equal(verbs[1].enabled, false, 'no picture in the frame yet');
      shown = { id: 12, picture: '/players/910/snaps/12/small' };
      verbs = snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e);
      assert.equal(verbs[1].enabled, true);
    });

    it('solo: no Fit (solo frames stay empty), the sizes still', () => {
      const e = { ...engine(), mode: 'solo' };
      snapFrameFeature.init(e);
      const verbs = snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e);
      assert.deepEqual(verbs.map((v) => [v.label, v.enabled]), [['Choose a Snap', false], ['Change style', true]]);
    });

    it('a fit is kept on the row and saved; the plain fill keeps nothing', () => {
      const e = engine();
      snapFrameFeature.init(e);
      const out = globalThis.groddleSnapFrame.fit(5, { x: -0.5, y: 0.25, z: 1.75 });
      assert.deepEqual(out, { ok: true, fit: { x: -0.5, y: 0.25, z: 1.75 } });
      assert.deepEqual(row.fit, { x: -0.5, y: 0.25, z: 1.75 });
      assert.equal(saved, 1, 'with the house (visitors read it again: home-live)');
      globalThis.groddleSnapFrame.fit(5, null);
      assert.equal('fit' in row, false);
    });
  });
});

/* ------------------------------------------------------------------ */
/* The site                                                             */
/* ------------------------------------------------------------------ */

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli', 'gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I342 the site\'s Crop and Darkroom routes on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/snaps/snap-darkroom-route.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 120000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a cropped Snap keeps the picture as taken, its recipe, and tells its owner where the Darkroom starts', () => {
    const s = r.saveCropped;
    assert.equal(s.status, 201, s.code);
    assert.deepEqual(s.size, [494, 240], 'only the crop is the Snap');
    assert.equal(s.originalKept, true);
    assert.deepEqual(s.originalSize, [960, 600], 'the picture as taken');
    assert.deepEqual(s.recipe, { c: [0.1, 0.2, 0.5146, 0.4], f: 'boost_filter', a: 0.8 });
    assert.ok(isSnapUrl(s.snap.original) && /\/original\?v=[0-9a-f]{8}$/.test(s.snap.original), s.snap.original);
    assert.deepEqual(s.snap.recipe, s.recipe);
    assert.equal(s.snap.url, '/players/940/snaps/1/picture', 'a Snap never edited keeps its plain address');
  });

  it('an unchanged Snap is its own original; an older game\'s Snap has none; an unneeded original is not kept', () => {
    assert.equal(r.savePlain.row.original, '');
    assert.ok(r.savePlain.row.recipe.length > 0, 'a recipe: the Darkroom can redo it');
    assert.equal(r.savePlain.snap.original, r.savePlain.snap.url);
    assert.deepEqual([r.saveOld.row.recipe, r.saveOld.snap.original, r.saveOld.snap.recipe], ['', null, null]);
    assert.equal(r.saveNoChangeOriginal.original, '');
  });

  it('filter packs are gated and crops checked', () => {
    assert.deepEqual(r.saveNotOwnedFilter, { status: 403, code: 'groddle_snap_filter' });
    assert.deepEqual(r.saveBadCrop, { status: 400, code: 'groddle_snap_recipe' });
    assert.deepEqual([r.editNotOwnedFilter.status, r.editNotOwnedFilter.code, r.editNotOwnedFilter.unchanged], [403, 'groddle_snap_filter', true]);
  });

  it('the picture as taken answers its owner only, never kept between', () => {
    const o = r.originalRoute;
    assert.equal(o.owner.status, 200);
    assert.ok(o.owner.bytes > 1000);
    assert.equal(o.owner.cache, 'private, no-store');
    for (const k of ['other', 'signedOut', 'otherWhenPublic']) assert.equal(o[k].status, 404, k);
  });

  it('the Darkroom: a caption through the word filter; a new picture from the original, the old one gone', () => {
    assert.equal(r.editCaption.status, 200);
    assert.equal(r.editCaption.row.caption, 'Oh #!@$, a rock!');
    const p = r.editPicture;
    assert.equal(p.status, 200, p.code);
    assert.deepEqual(p.size, [700, 340]);
    assert.deepEqual([p.originalSame, p.originalKept, p.oldGone, p.newKept], [true, true, true, true]);
    assert.deepEqual(p.recipe, { c: [0, 0, 0.729, 0.5667], f: '', a: 1 });
    assert.equal(p.public, 1, 'an edit never changes public');
    assert.match(p.snap.url, /\?v=[0-9a-f]{8}$/, 'the new picture has a new address');
  });

  it('frames showing it get the new version', () => {
    assert.equal(r.framed.before.small.includes('?v='), false);
    assert.match(r.framed.after.small, /\?v=[0-9a-f]{8}$/);
    assert.ok(isSnapUrl(r.framed.after.small));
  });

  it('the first change of an unchanged Snap keeps its picture as the original; an older Snap\'s is replaced', () => {
    assert.equal(r.editPlain.status, 200);
    assert.equal(r.editPlain.oldIsOriginal, true);
    assert.match(r.editPlain.snap.original, /\/original\?v=/);
    assert.deepEqual([r.editOld.status, r.editOld.original, r.editOld.recipe, r.editOld.oldGone, r.editOld.snap.original], [200, '', '', true, null]);
  });

  it('someone else\'s Snap, or nothing to change, is refused', () => {
    assert.deepEqual([r.editOthers.status, r.editOthers.caption], [404, 'Oh #!@$, a rock!']);
    assert.deepEqual(r.editNothing, { status: 400, code: 'groddle_snap_edit' });
  });

  it('a Snap moderators hid is never edited, and stays hidden', () => {
    const h = r.editHidden;
    assert.deepEqual(h.caption, { status: 403, code: 'groddle_snap_hidden' });
    assert.deepEqual(h.picture, { status: 403, code: 'groddle_snap_hidden' });
    assert.deepEqual([h.unchanged, h.hidden, h.framed], [true, 1, 'none'], 'no frame shows it');
  });

  it('deleting a Snap takes its original; originals never count as Snaps', () => {
    assert.deepEqual([r.delete.status, r.delete.originalGone, r.delete.max], [200, true, 120]);
  });
});
