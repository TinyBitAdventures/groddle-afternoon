/**
 * Wave 2 zero-visual-loss performance optimizations:
 * - Wave 2.5: idle-alloc GC cleanup (frameRef, flierAt, barriersScreen, resolveGroundY,
 *   easeCameraAxis, memoized homeContext/lotHere, dirty-checked realtime lookOf),
 *   off-screen creature/quoin sleep, default 60 Hz ticker cap, and hidden-tab pause/resume.
 * - Wave 2.3: baked static GPS route-door-glow and route-sign-glow textures + #1216 context restore.
 * - Wave 2.2a: 2x custom avatar bake tier for DPR * STAGE_SCALE <= 2.25.
 *
 * Run: node --test tests/perf-wave2.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { AVATAR_BAKE_2X_MAX, avatarBakeScaleFor } from '../public/js/avatar-compositor.js?v=491baaae';
import { frameRef } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { flierAt, flierPlan } from '../public/js/street-creatures.js?v=e5e32d32';
import { barriersScreen, resolveGround, resolveGroundY } from '../public/js/street-model.js?v=f049b36b';
import { easeCameraAxis } from '../public/js/camera-feel.js?v=b4da5b89';
import { bakeDoorGlowTexture, bakeSignArmGlowTexture, mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=00305956';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('Wave 2.2a: 2x avatar bake tier for DPR <= 2.25', () => {
  it('picks 1x below 1.5, 2x up to 2.25 (matching HIRES_DECO_SCALE), and 3x above', () => {
    assert.equal(AVATAR_BAKE_2X_MAX, 2.25);
    assert.equal(avatarBakeScaleFor(1, 1), 1);
    assert.equal(avatarBakeScaleFor(1.49, 1), 1);
    assert.equal(avatarBakeScaleFor(1.5, 1), 2);
    assert.equal(avatarBakeScaleFor(1.6, 1), 2);
    assert.equal(avatarBakeScaleFor(2, 1), 2);
    assert.equal(avatarBakeScaleFor(2.25, 1), 2);
    assert.equal(avatarBakeScaleFor(2.26, 1), 3);
    assert.equal(avatarBakeScaleFor(3, 1), 3);
    // Magnified stage scale crosses 2.25 into 3x
    assert.equal(avatarBakeScaleFor(2, 1.25), 3);
    assert.equal(avatarBakeScaleFor(1.5, 1.5), 2);
    assert.equal(avatarBakeScaleFor(1.5, 1.6), 3);
  });

  it('game.js wires vectorBakeScale through avatarBakeScaleFor and keeps hires NPC glitches & #1216 repaint', () => {
    const game = read('public/game.js');
    assert.match(game, /function vectorBakeScale\(\) \{\n\s+const dpr = artDpr\(\);[\s\S]{0,200}return avatarBakeScaleFor\(dpr, STAGE_SCALE\);/);
    assert.match(game, /createNpcGlitchKit\(\{ PIXI, ticker: app\.ticker, stage: app\.stage, hires: vectorBakeScale\(\) > 1,/);
    assert.match(game, /repaintSheet\(bake\.prep, base\.lookSheet, bake\.scale, base\.resource,/);
  });
});

describe('Wave 2.5: idle-alloc GC cleanup, off-screen sleep, 60 Hz cap and hidden-tab pause', () => {
  it('frameRef returns cached frozen references with zero per-call allocations', () => {
    const a = frameRef(801);
    const b = frameRef(801);
    assert.ok(a && a.sheet === 'base' && a.index >= 0);
    assert.equal(a, b, 'same cached object reference');
    assert.equal(Object.isFrozen(a), true);
    assert.equal(frameRef(-999999), null);
  });

  it('flierAt caches plans without string keys and writes into optional scratch out', () => {
    const home = { kind: 'butterfly', seed: 42, worldW: 3200, floor: null, groundY: 650 };
    const planA = flierPlan(home);
    const planB = flierPlan(home);
    assert.equal(planA, planB);
    const fresh = flierAt(home, 12345);
    const scratch = { x: 0, y: 0, h: 0, dir: 1 };
    const reused = flierAt(home, 12345, scratch);
    assert.equal(reused, scratch);
    assert.deepEqual(reused, fresh);
  });

  it('barriersScreen reuses cached arrays without .map/.join and invalidates when pc_perm changes', () => {
    const emptyA = barriersScreen({ bounds: { l: 0, t: 0, r: 1000, b: 800 }, barriers: [] });
    const emptyB = barriersScreen({ bounds: { l: 0, t: 0, r: 1000, b: 800 }, barriers: [] });
    assert.equal(emptyA, emptyB);
    assert.equal(emptyA.length, 0);

    const wall = { id: 'w1', x: 400, y: -200, h: 200, pc_perm: null };
    const street = { bounds: { l: 0, t: -400, r: 1000, b: 0 }, barriers: [wall] };
    const list1 = barriersScreen(street);
    const list2 = barriersScreen(street);
    assert.equal(list1, list2, 'same cached list when pc_perm is unchanged');
    assert.equal(list1.length, 1);

    wall.pc_perm = 0;
    const list3 = barriersScreen(street);
    assert.notEqual(list3, list1);
    assert.equal(list3.length, 0, 'opening a wall invalidates cache immediately');
  });

  it('resolveGroundY matches resolveGround without allocating a wrapper object', () => {
    const platforms = [
      { x1: 0, y1: 500, x2: 1000, y2: 500, pc_perm: -1 },
      { x1: 200, y1: 350, x2: 600, y2: 350, pc_perm: -1 },
    ];
    assert.equal(resolveGroundY(platforms, 300, 345, 0), resolveGround(platforms, 300, 345, 0).y);
    assert.equal(resolveGroundY(platforms, 100, 495, 0), resolveGround(platforms, 100, 495, 0).y);
    assert.equal(resolveGroundY(platforms, 100, 100, 0), null);
  });

  it('easeCameraAxis writes in place when out is given and matches fresh allocation', () => {
    const fresh = easeCameraAxis(100, 220, 0.08, 2, { rest: false, dir: 1 });
    const out = { value: 0, rest: false, dir: 1 };
    const ret = easeCameraAxis(100, 220, 0.08, 2, out, out);
    assert.equal(ret, out);
    assert.deepEqual(out, fresh);
  });

  it('wires memoized homeContext/lotHere, dirty-flagged realtime look, off-screen anim sleep, 60 Hz cap and hidden-tab pause', () => {
    const game = read('public/game.js');
    const shrine = read('public/js/features/group-hall-shrine-feature.js');
    const realtime = read('public/js/features/realtime-feature.js');

    // Memoized homeContext; which places are a home comes from the one table (js/home-kinds.js)
    assert.match(game, /let homeContextCache = null;/);
    assert.match(game, /function homeIsInstanced\(\) \{\n  return homeState\.inHome === true && isHomePlaceTsid\(currentStreetTsid\);/);
    assert.match(game, /const result = Object\.freeze\(\{[\s\S]{0,300}if \(!reentrant\) homeContextCache = result;/);

    // Memoized lotHere
    assert.match(shrine, /const LOT_JOB_BY_BODY = new Map\(\);/);
    assert.match(shrine, /if \(tsid === lastLotTsid\) return lastLotJob;/);

    // Dirty-checked realtime look
    assert.match(realtime, /if \(appRef !== lookAppRef \|\| vecRef !== lookVecRef \|\| ownMade\(\) !== lookMade\)/);

    // Off-screen AnimatedSprite sleep & culled quoin skip
    assert.match(game, /function setCulledAnimSleep\(node, culled\)/);
    assert.match(game, /anim\._cullSleptAnim = true;\n\s+anim\.autoUpdate = false;/);
    assert.match(game, /if \(q\.culled\) continue;/);

    // Default 60 Hz cap (30 Hz in Lite graphics, W188) & hidden-tab pause/resume
    assert.match(game, /const fps = targetFpsFor\(\{ lite: LITE_MEMORY, qaRaw: qaParam\('maxfps'\) \}\);/);
    assert.match(game, /app\.ticker\.maxFPS = fps;/);
    assert.match(game, /if \(PIXI\.Ticker\?\.shared\) PIXI\.Ticker\.shared\.maxFPS = fps;/);
    assert.match(game, /document\.addEventListener\('visibilitychange', syncVisibilityTicker\);/);
    assert.match(game, /if \(document\.hidden\) \{\n\s+if \(app\.ticker\.started\) \{\n\s+app\.ticker\.stop\(\);/);
  });
});

describe('Wave 2.3: baked static GPS route glows', () => {
  function makeMockPixi() {
    class Point {
      constructor(x = 0, y = 0) { this.x = x; this.y = y; }
      set(x, y = x) { this.x = x; this.y = y; }
    }
    class Container {
      constructor() {
        this.children = [];
        this.x = 0;
        this.y = 0;
        this.rotation = 0;
        this.alpha = 1;
        this.scale = new Point(1, 1);
        this.destroyed = false;
      }
      addChild(c) { c.parent = this; this.children.push(c); return c; }
      addChildAt(c, i) { c.parent = this; this.children.splice(i, 0, c); return c; }
      removeChild(c) { const idx = this.children.indexOf(c); if (idx >= 0) this.children.splice(idx, 1); c.parent = null; }
      getChildIndex(c) { return this.children.indexOf(c); }
      destroy() { this.destroyed = true; }
    }
    class Sprite extends Container {
      constructor(texture) {
        super();
        this.texture = texture;
        this.anchor = new Point(0, 0);
        this.filters = null;
      }
      get width() { return (this.texture?.width || 0) * Math.abs(this.scale.x); }
      get height() { return (this.texture?.height || 0) * Math.abs(this.scale.y); }
    }
    class Graphics extends Container {
      roundRect(x, y, w, h, r) { this.rect = { x, y, w, h, r }; return this; }
      fill(opts) { this.filled = opts; return this; }
      stroke(opts) { this.stroked = opts; return this; }
    }
    class Rectangle {
      constructor(x, y, width, height) { this.x = x; this.y = y; this.width = width; this.height = height; }
    }
    class ColorMatrixFilter { constructor() { this.matrix = null; } }
    class BlurFilter { constructor(opts) { Object.assign(this, opts); } }
    return { Container, Sprite, Graphics, Rectangle, ColorMatrixFilter, BlurFilter, RendererType: { WEBGL: 1, WEBGPU: 2, CANVAS: 3 } };
  }

  function makeMockRenderer(type = 1) {
    const calls = [];
    const textures = [];
    const renderer = {
      type,
      resolution: 2,
      generateTexture(opts) {
        calls.push(opts);
        const tex = {
          width: opts.frame.width,
          height: opts.frame.height,
          destroyed: false,
          destroy(destroySource) { this.destroyed = true; this.destroyedSource = destroySource; },
        };
        textures.push(tex);
        return tex;
      },
    };
    return { renderer, calls, textures };
  }

  it('bakeDoorGlowTexture bakes 3 filters into one padded RenderTexture with exact anchor alignment', () => {
    const PIXI = makeMockPixi();
    const { renderer, calls } = makeMockRenderer();
    const view = new PIXI.Sprite({ width: 350, height: 298, source: { uid: 7, pixelWidth: 350 } });
    view.anchor.set(0.5, 1);

    const baked = bakeDoorGlowTexture(PIXI, renderer, view, 1.04, 1.0235);
    assert.ok(baked);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].resolution, 2);
    assert.ok(baked.fw >= 350 * 1.04 + 48, `padded width ${baked.fw}`);
    assert.ok(baked.fh >= 298 * 1.0235 + 48, `padded height ${baked.fh}`);
    assert.ok(Math.abs(baked.anchorX * baked.fw + baked.fx) < 1e-9, 'origin x maps to anchor');
    assert.ok(Math.abs(baked.anchorY * baked.fh + baked.fy) < 1e-9, 'origin y maps to anchor');

    // Unloaded 1x1 placeholder texture is skipped until loaded
    const unloaded = new PIXI.Sprite({ width: 1, height: 1, source: { uid: 8, pixelWidth: 1 } });
    assert.equal(bakeDoorGlowTexture(PIXI, renderer, unloaded, 1, 1), null);

    // Canvas 2D renderer skips baking
    const canvasRenderer = makeMockRenderer(PIXI.RendererType.CANVAS).renderer;
    assert.equal(bakeDoorGlowTexture(PIXI, canvasRenderer, view, 1, 1), null);
  });

  it('bakeSignArmGlowTexture bakes blurred sign arm rect with exact padding and anchor', () => {
    const PIXI = makeMockPixi();
    const { renderer, calls } = makeMockRenderer();
    const baked = bakeSignArmGlowTexture(PIXI, renderer, { x: 0, y: -15, width: 120, height: 30 }, 1);
    assert.ok(baked);
    assert.equal(calls.length, 1);
    assert.equal(baked.fx, -7 - 32);
    assert.equal(baked.fy, -21 - 32);
    assert.equal(baked.fw, 120 + 14 + 64);
    assert.equal(baked.fh, 30 + 12 + 64);
    assert.ok(Math.abs(baked.anchorX * baked.fw + baked.fx) < 1e-9);
    assert.ok(Math.abs(baked.anchorY * baked.fh + baked.fy) < 1e-9);
  });

  it('mapRoutesFeature bakes door & sign glows with zero live filters, destroys on clear, and re-bakes on #1216 context restore', () => {
    const PIXI = makeMockPixi();
    const { renderer, calls, textures } = makeMockRenderer();
    const world = new PIXI.Container();
    const entityLayer = new PIXI.Container();
    world.addChild(entityLayer);
    const doorSprite = new PIXI.Sprite({ width: 350, height: 298, source: { uid: 99, pixelWidth: 350 } });
    doorSprite.anchor.set(0.5, 1);
    doorSprite.x = 500;
    doorSprite.y = 600;
    doorSprite.zIndex = 3;
    entityLayer.addChild(doorSprite);

    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph({
      streets: { G_START: [], G_ROOM: [] },
      doors: { G_START: ['G_ROOM'], G_ROOM: ['G_START'] },
    });
    const engine = {
      PIXI,
      renderer,
      started: true,
      streetTsid: 'G_START',
      street: { tsid: 'G_START', label: 'Start Street', hubName: 'Hub 1' },
      entityLayer,
      signViews: [],
      interactables: [{ classId: 'street_door', sprite: doorSprite, door: { w: 350, h: 298, x: 500, y: 600, connect: { street: 'G_ROOM' } } }],
      player: { x: 100, y: 600, onGround: true },
      data: {},
      setData(k, v) { this.data[k] = v; },
      query() { return null; },
      save() {},
    };

    mapRoutesFeature.mapRoute('set', { to: 'G_ROOM', source: 'player' }, engine);
    mapRoutesFeature.onStreetEnter(engine.street, engine);
    const hl = mapRoutesFeature._highlight();
    assert.equal(hl.kind, 'door');
    assert.equal(hl.glow.filters, null, 'door glow runs 0 live filters after baking');
    const doorTex1 = hl.glow.texture;
    assert.ok(textures.includes(doorTex1) && !doorTex1.destroyed);
    const beforeRestore = calls.length;

    // GPU context restore (#1216) re-bakes cleanly and destroys the old texture
    mapRoutesFeature.onContextRestored(engine);
    assert.equal(calls.length, beforeRestore + 1, 're-baked on context restore');
    assert.equal(doorTex1.destroyed, true, 'previous baked texture freed');
    const doorTex2 = hl.glow.texture;
    assert.notEqual(doorTex2, doorTex1);
    assert.equal(hl.glow.filters, null);

    // Clearing route destroys baked texture
    mapRoutesFeature.mapRoute('clear', { reason: 'test' }, engine);
    assert.equal(doorTex2.destroyed, true, 'baked texture freed on clearHighlight');

    // Signpost route glow baking + #1216 restore
    mapRoutesFeature._setGraph({
      streets: { G_START: ['G_NEXT'], G_NEXT: ['G_START'] },
      doors: {},
    });
    const signView = new PIXI.Container();
    signView.x = 800;
    signView.y = 600;
    signView.signScale = 1;
    signView.signBoards = [{ index: 0, x: 0, y: -120, rotation: 0, hitArea: { x: 0, y: -15, width: 120, height: 30 }, connection: { tsid: 'G_NEXT' } }];
    engine.interactables = [];
    engine.signViews = [signView];
    mapRoutesFeature.mapRoute('set', { to: 'G_NEXT', source: 'player' }, engine);
    mapRoutesFeature.onStreetEnter(engine.street, engine);
    const signGlow = signView.children.find((c) => c.label === 'route-sign-glow');
    assert.ok(signGlow);
    assert.equal(signGlow.children.length, 1, 'preserves arm count for routeSigns');
    assert.equal(signGlow.children[0].filters, null, 'sign arm glow runs 0 live filters');
    const firstSignTex = signGlow.children[0].texture;
    assert.ok(textures.includes(firstSignTex) && !firstSignTex.destroyed);
    const beforeSignRestore = calls.length;
    mapRoutesFeature.onContextRestored(engine);
    assert.equal(firstSignTex.destroyed, true, 'old sign glow texture freed on context restore');
    assert.equal(calls.length, beforeSignRestore + 1, 'sign glow re-baked on context restore');
    const secondSignTex = textures[textures.length - 1];
    assert.notEqual(secondSignTex, firstSignTex);
    mapRoutesFeature.mapRoute('clear', { reason: 'test' }, engine);
    assert.equal(secondSignTex.destroyed, true, 'sign glow texture freed on clear');
  });
});
