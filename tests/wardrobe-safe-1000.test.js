/**
 * #1000 follow-up (Wardrobe / Avatar Picker lag and Intel D3D11 GPU context loss in
 * Simple/Canvas 2D + Safe/Lite mode):
 *  1. public/js/avatar-tiles.js uses CPU-backed 2D contexts ({ willReadFrequently: true })
 *     for paintTile and blit, zeroes width/height on evicted/cleared canvases, and caps the
 *     tile cache at TILE_CACHE_MAX_LITE (48) in Safe/Simple/Lite mode.
 *  2. public/js/avatar-builder-ui.js coalesces rapid face-slider drags (FACE_DIM_COALESCE_MS)
 *     so dragging a slider does not rebuild all 12 DOM tile canvases on every pixel move,
 *     while keeping single clicks/steps instant and flushing on `change`.
 *  3. public/game.js:
 *     - renderStyleChips uses artDpr() and applies TILE_CACHE_MAX_LITE in Safe/Simple/Lite mode.
 *     - paintVectorAvatarPreview caps DPR via artDpr(), avoids reallocating canvas.width/height
 *       when unchanged, and renders a static standing frame on change in Safe/Simple/Lite mode
 *       (still animating emotes on click and stopping the timer afterward).
 *     - lookPortraitUrl scales by artDpr() (1x in Safe/Simple/Lite) and releases its scratch canvas.
 *     - app.ticker pauses while #avatar-panel is open in SAFE_GRAPHICS || CANVAS_CHOSEN and
 *       always resumes on Done, Cancel, Escape, street change, or tab visibility transitions.
 *
 * Run: node --test tests/wardrobe-safe-1000.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FakeEl } from './social-fake-dom.js';
import {
  TILE_CACHE_MAX,
  TILE_CACHE_MAX_LITE,
  createTileArt,
  paintTile,
  renderPartTiles,
} from '../public/js/avatar-tiles.js?v=c743e830';
import {
  FACE_DIM_COALESCE_MS,
  renderFaceDims,
} from '../public/js/avatar-builder-ui.js?v=a551d06f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const tilesSrc = read('public/js/avatar-tiles.js');
const gameSrc = read('public/game.js');

class El extends FakeEl {
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = String(v); }
  appendChild(k) { this.append(k); return k; }
}

beforeEach(() => {
  globalThis.document = { activeElement: null, createElement: (t) => new El(t) };
});

describe('#1000 avatar-tiles.js CPU 2D contexts and canvas backing-store release', () => {
  it('has no GPU-backed getContext("2d") calls anywhere in avatar-tiles.js', () => {
    const bad = [];
    tilesSrc.split('\n').forEach((line, idx) => {
      if (!/getContext\s*\(\s*['"]2d['"]/.test(line)) return;
      if (/willReadFrequently\s*:\s*true/.test(line)) return;
      bad.push(`public/js/avatar-tiles.js:${idx + 1}: ${line.trim()}`);
    });
    assert.deepEqual(bad, []);
  });

  it('requests { willReadFrequently: true } in both paintTile and createTileArt blit', async () => {
    const ctxCalls = [];
    const makeCanvas = (px = 4) => ({
      width: px,
      height: px,
      dataset: {},
      isConnected: true,
      getContext(type, opts) {
        ctxCalls.push({ type, opts });
        return {
          setTransform() {},
          clearRect() {},
          drawImage() {},
          save() {},
          restore() {},
          beginPath() {},
          clip() {},
          fill() {},
          stroke() {},
        };
      },
    });

    // 1. paintTile directly
    const prep = {
      rig: {
        frames: [],
        parts: {},
        shapes: {},
        order: [],
      },
      sources: new Map(),
      shapeOf: () => null,
    };
    paintTile(prep, makeCanvas(64), 'hair', 'Buzzcut');
    assert.equal(ctxCalls.length, 1);
    assert.deepEqual(ctxCalls[0], { type: '2d', opts: { willReadFrequently: true } });

    // 2. createTileArt blit
    ctxCalls.length = 0;
    const frames = [];
    const art = createTileArt({
      prepare: async () => prep,
      paint: (_p, c) => c,
      frame: (fn) => frames.push(fn),
      now: () => 0,
      makeCanvas,
    });
    const domCanvas = makeCanvas(2);
    art.request(domCanvas, { type: 'hair', name: 'a', px: 56, look: 'L1', key: 'a@56|L1', family: 'a@56' });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    frames.shift()?.();
    assert.equal(ctxCalls.length, 1);
    assert.deepEqual(ctxCalls[0], { type: '2d', opts: { willReadFrequently: true } });
  });

  it('zeroes width and height on LRU eviction, clear(), and setMax(), and defaults lite mode to 48', async () => {
    assert.equal(TILE_CACHE_MAX, 180);
    assert.equal(TILE_CACHE_MAX_LITE, 48);

    const liteArt = createTileArt({ lite: true });
    assert.equal(liteArt.max, 48);

    const created = [];
    const makeCanvas = (px = 56) => {
      const c = {
        width: px,
        height: px,
        dataset: {},
        isConnected: true,
        getContext: () => ({ setTransform() {}, clearRect() {}, drawImage() {} }),
      };
      created.push(c);
      return c;
    };
    const frames = [];
    const art = createTileArt({
      prepare: async (look) => ({ look }),
      paint: (_prep, c) => c,
      frame: (fn) => frames.push(fn),
      now: () => 0,
      makeCanvas,
      max: 3,
    });
    const job = (n) => ({ type: 'hair', name: n, px: 56, look: n, key: `${n}@56`, family: `${n}@56` });
    for (const n of ['a', 'b', 'c', 'd', 'e']) {
      art.request({ width: 2, height: 2, dataset: {}, isConnected: true, getContext: () => ({ setTransform() {}, clearRect() {}, drawImage() {} }) }, job(n));
    }
    for (let i = 0; i < 4; i += 1) {
      await new Promise((r) => setTimeout(r, 0));
      while (frames.length) frames.shift()();
    }
    assert.equal(art.size, 3);
    // First two offscreen canvases were evicted and must be zeroed.
    assert.equal(created[0].width, 0);
    assert.equal(created[0].height, 0);
    assert.equal(created[1].width, 0);
    assert.equal(created[1].height, 0);
    // Still-cached canvases retain their dimensions.
    assert.equal(created[2].width, 56);
    assert.equal(created[4].width, 56);

    // Lowering the cap via setMax evicts and zeroes the oldest remaining canvas.
    art.setMax(2);
    assert.equal(art.size, 2);
    assert.equal(created[2].width, 0);
    assert.equal(created[2].height, 0);
    assert.equal(created[3].width, 56);

    // clear() zeroes all remaining cached canvases.
    art.clear();
    assert.equal(art.size, 0);
    assert.equal(created[3].width, 0);
    assert.equal(created[3].height, 0);
    assert.equal(created[4].width, 0);
    assert.equal(created[4].height, 0);
  });

  it('zeroes detached DOM tile canvases when turning pages in renderPartTiles', () => {
    const b = new El('div');
    b.ownerDocument = globalThis.document;
    const options = Array.from({ length: 24 }, (_, i) => ({ name: `p${i}`, label: `Part ${i}` }));
    renderPartTiles(b, {
      type: 'hair',
      title: 'Hair',
      options,
      worn: 'p0',
      state: {},
      onPick: () => {},
      draw: (c) => { c.width = 56; c.height = 56; },
    });
    const firstPageCanvases = b.querySelectorAll('canvas');
    assert.equal(firstPageCanvases.length, 12);
    assert.ok(firstPageCanvases.every((c) => c.width === 56 && c.height === 56));

    b.querySelector('.avatar-page-next').click();
    assert.ok(firstPageCanvases.every((c) => c.width === 0 && c.height === 0), 'page 1 tile canvases released');
  });
});

describe('#1000 avatar-builder-ui.js face slider coalescing', () => {
  it('coalesces rapid drag input events and flushes final value on timer or change', async () => {
    assert.equal(FACE_DIM_COALESCE_MS, 80);
    const box = new El('div');
    const changes = [];
    let t = 1000;
    renderFaceDims(box, {
      face: { eye_height: 0 },
      onChange: (k, v) => changes.push([k, v]),
      debounceMs: 40,
      now: () => t,
    });
    const height = box.querySelector('[data-dim="eye_height"]');

    // First input fires immediately (snappy click/keyboard step).
    height.value = '-1';
    height.dispatch('input');
    assert.deepEqual(changes, [['eye_height', 1]]);

    // Rapid drag events within the debounce window are coalesced (no extra callbacks yet).
    for (const v of ['-2', '-3', '-4', '-5']) {
      t += 5;
      height.value = v;
      height.dispatch('input');
    }
    assert.equal(changes.length, 1, 'rapid pixel drags do not spam onChange');

    // Releasing the slider (`change`) flushes the latest value immediately.
    height.dispatch('change');
    assert.deepEqual(changes, [['eye_height', 1], ['eye_height', 5]]);

    // A second `change` with nothing pending does not double-emit.
    height.dispatch('change');
    assert.equal(changes.length, 2);

    // Rapid drag that stops without `change` still flushes after the debounce window.
    t += 5;
    height.value = '-3';
    height.dispatch('input');
    t += 5;
    height.value = '-2';
    height.dispatch('input');
    assert.equal(changes.length, 2);
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(changes, [['eye_height', 1], ['eye_height', 5], ['eye_height', 2]]);
  });

  it('external renderFaceDims update (e.g. Reset) cancels stale pending drag updates', async () => {
    const box = new El('div');
    const changes = [];
    let t = 1000;
    renderFaceDims(box, {
      face: { eye_scale: 1 },
      onChange: (k, v) => changes.push([k, v]),
      debounceMs: 40,
      now: () => t,
    });
    const size = box.querySelector('[data-dim="eye_scale"]');
    size.value = '1.05';
    size.dispatch('input');
    t += 5;
    size.value = '1.15';
    size.dispatch('input');
    assert.equal(changes.length, 1);

    // Reset happens before timer fires.
    renderFaceDims(box, { face: { eye_scale: 0.9 }, onChange: (k, v) => changes.push([k, v]) });
    assert.equal(size.value, '0.9');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(changes.length, 1, 'cancelled drag timer does not overwrite Reset');
  });
});

describe('#1000 game.js Wardrobe DPR caps, static Safe/Lite preview, portraits and ticker pause', () => {
  it('renderStyleChips uses artDpr() and TILE_CACHE_MAX_LITE in Safe/Simple/Lite mode', () => {
    const fn = gameSrc.slice(gameSrc.indexOf('function renderStyleChips('), gameSrc.indexOf('// —— Builder preview'));
    assert.match(fn, /TILE_CACHE_MAX_LITE/);
    assert.match(fn, /SAFE_GRAPHICS \|\| CANVAS_CHOSEN \|\| LITE_MEMORY/);
    assert.match(fn, /artDpr\(\)/);
    assert.doesNotMatch(fn, /window\.devicePixelRatio/);
  });

  it('paintVectorAvatarPreview caps DPR via artDpr(), avoids redundant resize, and uses static idle frame in Safe/Simple/Lite mode', async () => {
    const fn = gameSrc.slice(gameSrc.indexOf('async function paintVectorAvatarPreview('), gameSrc.indexOf('/** The preview walks unless reduced motion'));
    assert.match(fn, /artDpr\(\)/);
    assert.doesNotMatch(fn, /window\.devicePixelRatio/);
    assert.match(fn, /if \(canvas\.width !== targetW\) canvas\.width = targetW;/);
    assert.match(fn, /if \(canvas\.height !== targetH\) canvas\.height = targetH;/);
    assert.match(fn, /const staticPreview = SAFE_GRAPHICS \|\| CANVAS_CHOSEN \|\| LITE_MEMORY \|\| !avatarPreviewWalking;/);
    assert.match(fn, /if \(!staticPreview \|\| avatarPreviewEmote\) startTimer\(\);/);
    const playEmote = gameSrc.slice(gameSrc.indexOf('function playAvatarPreviewEmote('), gameSrc.indexOf('function stopAvatarPreviewLoop('));
    assert.match(playEmote, /avatarPreviewKick\?\.\(\);/);

    // Behavioral verification of static mode vs emote wakeup vs dimension reuse
    const previewBlock = gameSrc.slice(
      gameSrc.indexOf('let avatarPreviewRun = 0;'),
      gameSrc.indexOf('/** The preview walks unless reduced motion'),
    );
    const makePreviewEnv = ({ safe = false, canvasMode = false, lite = false, dpr = 2 } = {}) => {
      let widthWrites = 0;
      let heightWrites = 0;
      let _w = 0;
      let _h = 0;
      const canvas = {
        clientWidth: 140,
        clientHeight: 200,
        dataset: {},
        get width() { return _w; },
        set width(v) { widthWrites += 1; _w = v; },
        get height() { return _h; },
        set height(v) { heightWrites += 1; _h = v; },
      };
      const painted = [];
      let nextId = 1;
      const timers = new Map();
      const setIntervalStub = (cb, ms) => { const id = nextId++; timers.set(id, { cb, ms }); return id; };
      const clearIntervalStub = (id) => { timers.delete(id); };
      const api = new Function(
        'ANIMS', 'CORE_FRAMES', 'document', 'SAFE_GRAPHICS', 'CANVAS_CHOSEN', 'LITE_MEMORY',
        'artDpr', 'avatarCatalog', 'loadAvatarCatalog', 'prepareLook', 'resolveLook',
        'playerAppearance', 'avatarPreviewWalking', 'paintVectorPreview', 'prepareIdle',
        'setInterval', 'clearInterval', 'madeLook', 'ownMade', 'builderMade',
        `${previewBlock}\nreturn { paintVectorAvatarPreview, playAvatarPreviewEmote, stopAvatarPreviewLoop };`,
      )(
        { walk2x: [101, 102, 103], happy: [201, 202] },
        [101, 102, 103, 201, 202, 801],
        { getElementById: (id) => (id === 'avatar-preview' ? canvas : null) },
        safe,
        canvasMode,
        lite,
        () => dpr,
        { ok: true },
        async () => ({ ok: true }),
        async () => ({ idleReady: true }),
        (v) => v,
        { vector: {} },
        true,
        (_prep, _c, f) => painted.push(f),
        async () => {},
        setIntervalStub,
        clearIntervalStub,
        (look) => look, // I838: no piece made for them
        () => 0,
        () => 0,
      );
      return {
        api,
        canvas,
        painted,
        timers,
        get resizeCounts() { return { widthWrites, heightWrites }; },
        tickTimers() { for (const { cb } of [...timers.values()]) cb(); },
      };
    };

    // Safe/Canvas/Lite mode: paints static frame 801, zero background interval, reuses canvas size
    const safeEnv = makePreviewEnv({ canvasMode: true, lite: true, dpr: 1 });
    await safeEnv.api.paintVectorAvatarPreview(safeEnv.canvas);
    assert.deepEqual(safeEnv.painted, [801]);
    assert.equal(safeEnv.timers.size, 0, 'no continuous 30fps interval in Safe/Simple/Lite mode');
    assert.equal(safeEnv.canvas.width, 140);
    assert.equal(safeEnv.canvas.height, 200);
    assert.deepEqual(safeEnv.resizeCounts, { widthWrites: 1, heightWrites: 1 });

    // Repainting on a look change does NOT reallocate unchanged width/height
    await safeEnv.api.paintVectorAvatarPreview(safeEnv.canvas);
    assert.deepEqual(safeEnv.resizeCounts, { widthWrites: 1, heightWrites: 1 });
    assert.equal(safeEnv.timers.size, 0);

    // Emote click wakes the timer, plays frames, returns to 801, and stops the timer again
    safeEnv.painted.length = 0;
    safeEnv.api.playAvatarPreviewEmote('happy');
    assert.deepEqual(safeEnv.painted, [201]);
    assert.equal(safeEnv.timers.size, 1, 'emote wakes preview timer');
    safeEnv.tickTimers();
    assert.deepEqual(safeEnv.painted, [201, 202, 801]);
    assert.equal(safeEnv.timers.size, 0, 'timer stops again once emote finishes');

    // Normal mode: walks continuously at 30fps tick (15fps walk) and caps DPR to min(2, artDpr)
    const normalEnv = makePreviewEnv({ safe: false, canvasMode: false, lite: false, dpr: 3 });
    await normalEnv.api.paintVectorAvatarPreview(normalEnv.canvas);
    assert.equal(normalEnv.canvas.width, 280, 'capped at 2x even when artDpr is 3');
    assert.equal(normalEnv.timers.size, 1);
    normalEnv.api.stopAvatarPreviewLoop();
    assert.equal(normalEnv.timers.size, 0);
  });

  it('lookPortraitUrl scales by artDpr() (1x in Safe/Simple/Lite) and zeroes its scratch canvas', () => {
    const block = gameSrc.slice(gameSrc.indexOf('const lookPortraits = createKeptCache('), gameSrc.indexOf('function ownerPortraitUrl()'));
    assert.match(block, /SAFE_GRAPHICS \|\| CANVAS_CHOSEN \|\| LITE_MEMORY \? 1 : 2/);
    assert.match(block, /artDpr\(\)/);
    assert.match(block, /canvas\.width = 0;\s*canvas\.height = 0;/);
    assert.doesNotMatch(block, /size\.w \* 2/);
  });

  it('pauses app.ticker while #avatar-panel is open in SAFE_GRAPHICS || CANVAS_CHOSEN and always resumes on close, street change, and visibility transitions', () => {
    // Structural wiring checks
    const openFn = gameSrc.slice(gameSrc.indexOf('function openAvatarPanel()'), gameSrc.indexOf('function closeAvatarPanel()'));
    const closeFn = gameSrc.slice(gameSrc.indexOf('function closeAvatarPanel()'), gameSrc.indexOf('/** Vanity.as areChanges'));
    const clearFn = gameSrc.slice(gameSrc.indexOf('function clearWorldEntities('), gameSrc.indexOf('function clearWorldEntities(') + 1200);
    assert.match(openFn, /panel\.hidden = false;[\s\S]{0,200}?syncAvatarTickerPause\(\);/);
    assert.match(closeFn, /if \(panel\) panel\.hidden = true;\s*syncAvatarTickerPause\(\);/);
    assert.match(clearFn, /if \(isAvatarOpen\(\)\) closeAvatarPanel\(\);\s*else syncAvatarTickerPause\(\);/);

    // Behavioral verification of the extracted pause/resume state machine
    const pauseFnSrc = gameSrc.slice(
      gameSrc.indexOf('let tickerPausedForAvatar = false;'),
      gameSrc.indexOf('function isAvatarOpen()'),
    );
    const visFnSrc = gameSrc.slice(
      gameSrc.indexOf('let tickerPausedForHidden = false;'),
      gameSrc.indexOf("document.addEventListener('visibilitychange', syncVisibilityTicker);"),
    );

    const makeHarness = ({ safe = false, canvas = false } = {}) => {
      const appTicker = { started: true, stops: 0, starts: 0, stop() { this.started = false; this.stops += 1; }, start() { this.started = true; this.starts += 1; } };
      const sharedTicker = { started: true, stops: 0, starts: 0, stop() { this.started = false; this.stops += 1; }, start() { this.started = true; this.starts += 1; } };
      const doc = { hidden: false };
      let avatarOpen = false;
      const run = new Function(
        'SAFE_GRAPHICS', 'CANVAS_CHOSEN', 'app', 'PIXI', 'document', 'isAvatarOpen',
        `${pauseFnSrc}\n${visFnSrc}\nreturn { syncAvatarTickerPause, syncVisibilityTicker };`,
      )(safe, canvas, { ticker: appTicker }, { Ticker: { shared: sharedTicker } }, doc, () => avatarOpen);
      return {
        appTicker,
        sharedTicker,
        doc,
        openAvatar() { avatarOpen = true; run.syncAvatarTickerPause(); },
        closeAvatar() { avatarOpen = false; run.syncAvatarTickerPause(); },
        setHidden(h) { doc.hidden = h; run.syncVisibilityTicker(); },
      };
    };

    // 1. Normal mode: opening Wardrobe does NOT pause app.ticker
    const normal = makeHarness({ safe: false, canvas: false });
    normal.openAvatar();
    assert.equal(normal.appTicker.started, true);
    assert.equal(normal.appTicker.stops, 0);
    normal.closeAvatar();
    assert.equal(normal.appTicker.started, true);

    // 2. Canvas 2D / Safe mode: open pauses, close resumes
    const simple = makeHarness({ safe: false, canvas: true });
    simple.openAvatar();
    assert.equal(simple.appTicker.started, false);
    assert.equal(simple.sharedTicker.started, false);
    simple.closeAvatar();
    assert.equal(simple.appTicker.started, true);
    assert.equal(simple.sharedTicker.started, true);

    // 3. Open in Safe mode -> hide tab -> show tab (still open => stays paused) -> close Wardrobe (resumes!)
    const safe = makeHarness({ safe: true, canvas: false });
    safe.openAvatar();
    assert.equal(safe.appTicker.started, false);
    safe.setHidden(true);
    assert.equal(safe.appTicker.started, false);
    safe.setHidden(false);
    assert.equal(safe.appTicker.started, false, 'stays paused while Wardrobe is still open');
    safe.closeAvatar();
    assert.equal(safe.appTicker.started, true, 'resumes immediately when Wardrobe closes');
    assert.equal(safe.sharedTicker.started, true);

    // 4. Open in Safe mode -> hide tab -> close Wardrobe while hidden -> show tab (resumes!)
    const hiddenClose = makeHarness({ safe: true, canvas: false });
    hiddenClose.openAvatar();
    hiddenClose.setHidden(true);
    hiddenClose.closeAvatar();
    assert.equal(hiddenClose.appTicker.started, false, 'does not resume while browser tab is hidden');
    hiddenClose.setHidden(false);
    assert.equal(hiddenClose.appTicker.started, true, 'resumes when tab becomes visible after Wardrobe closed while hidden');
    assert.equal(hiddenClose.sharedTicker.started, true);

    // 5. Hide tab first -> open Wardrobe -> show tab (transfers pause to Wardrobe) -> close Wardrobe (resumes!)
    const hideFirst = makeHarness({ safe: false, canvas: true });
    hideFirst.setHidden(true);
    hideFirst.openAvatar();
    hideFirst.setHidden(false);
    assert.equal(hideFirst.appTicker.started, false, 'stays paused on tab return when Wardrobe opened while hidden');
    hideFirst.closeAvatar();
    assert.equal(hideFirst.appTicker.started, true, 'resumes when Wardrobe closes');
    assert.equal(hideFirst.sharedTicker.started, true);
  });
});
