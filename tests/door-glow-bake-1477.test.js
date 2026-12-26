/**
 * Regression test for #1477 and #1478:
 * Pixi 8's renderer.generateTexture({ target, frame, resolution }) applies
 * transform: Matrix.shared.translate(-frame.x, -frame.y) to the root target,
 * overriding the root's localTransform (ignoring target.scale and flip).
 *
 * bakeDoorGlowTexture must wrap the scaled/filtered holder Sprite inside an
 * unscaled outer Container so 2x door decos (scale 0.5) and flipped doors
 * (scale -0.5) bake at their true world scale instead of rendering a solid
 * yellow box, and must destroy the outer stage cleanly in finally.
 *
 * Run: node --test tests/door-glow-bake-1477.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bakeDoorGlowTexture } from '../public/js/features/map-routes-feature.js?v=a8ac486c';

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
      this.scale = new Point(1, 1);
      this.destroyed = false;
      this.destroyOpts = null;
    }
    addChild(c) { c.parent = this; this.children.push(c); return c; }
    destroy(opts) {
      this.destroyed = true;
      this.destroyOpts = opts ?? null;
      if (opts?.children) {
        for (const c of this.children) c.destroy?.();
      }
      this.children = [];
    }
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
  class Rectangle {
    constructor(x, y, width, height) { this.x = x; this.y = y; this.width = width; this.height = height; }
  }
  class ColorMatrixFilter { constructor() { this.matrix = null; } }
  class BlurFilter { constructor(opts) { Object.assign(this, opts); } }
  return { Container, Sprite, Rectangle, ColorMatrixFilter, BlurFilter, RendererType: { WEBGL: 1, WEBGPU: 2, CANVAS: 3 } };
}

describe('#1477 & #1478: bakeDoorGlowTexture wraps scaled holder in unscaled Container', () => {
  for (const [label, gsx, gsy] of [
    ['positive 2x deco scale (0.5)', 0.54, 0.52],
    ['flipped 2x deco scale (-0.5)', -0.54, 0.52],
    ['negative vertical scale', -0.5, -0.5],
  ]) {
    it(`preserves child scale and filters inside unscaled stage and destroys stage cleanly: ${label}`, () => {
      const PIXI = makeMockPixi();
      let captured = null;
      const renderer = {
        type: PIXI.RendererType.WEBGL,
        resolution: 2,
        generateTexture(opts) {
          const target = opts.target;
          const child = target?.children?.[0] ?? null;
          captured = {
            target,
            isPlainContainer: target instanceof PIXI.Container && !(target instanceof PIXI.Sprite),
            stageScale: { x: target.scale.x, y: target.scale.y },
            childCount: target.children.length,
            child,
            childIsSprite: child instanceof PIXI.Sprite,
            childScale: child ? { x: child.scale.x, y: child.scale.y } : null,
            childAnchor: child ? { x: child.anchor.x, y: child.anchor.y } : null,
            childFilters: child?.filters ? [...child.filters] : null,
            frame: opts.frame,
            resolution: opts.resolution,
          };
          return { width: opts.frame.width, height: opts.frame.height, destroyed: false, destroy() { this.destroyed = true; } };
        },
      };

      const tex = { width: 700, height: 596, source: { uid: 42, pixelWidth: 700 } };
      const view = new PIXI.Sprite(tex);
      view.anchor.set(0.5, 1);

      const baked = bakeDoorGlowTexture(PIXI, renderer, view, gsx, gsy);
      assert.ok(baked, 'returns baked texture descriptor');
      assert.ok(captured, 'renderer.generateTexture was called');
      assert.equal(captured.isPlainContainer, true, 'root target is an outer Container, not Sprite');
      assert.deepEqual(captured.stageScale, { x: 1, y: 1 }, 'outer stage keeps identity scale');
      assert.equal(captured.childCount, 1, 'outer stage wraps exactly one child');
      assert.equal(captured.childIsSprite, true, 'child is the holder Sprite');
      assert.deepEqual(captured.childScale, { x: gsx, y: gsy }, 'child Sprite keeps exact scaled/flipped transform');
      assert.deepEqual(captured.childAnchor, { x: 0.5, y: 1 }, 'child Sprite keeps view anchor');
      assert.equal(captured.childFilters.length, 3, 'child Sprite carries the 3 door glow filters');
      assert.ok(captured.childFilters[0] instanceof PIXI.ColorMatrixFilter);
      assert.ok(captured.childFilters[1] instanceof PIXI.BlurFilter);
      assert.ok(captured.childFilters[2] instanceof PIXI.ColorMatrixFilter);

      // Anchor maps back to (0, 0) in frame space
      assert.ok(Math.abs(baked.anchorX * baked.fw + baked.fx) < 1e-9);
      assert.ok(Math.abs(baked.anchorY * baked.fh + baked.fy) < 1e-9);

      // Cleanup in finally destroyed the outer stage with { children: true } and cleared holder filters
      assert.equal(captured.target.destroyed, true, 'outer stage destroyed');
      assert.deepEqual(captured.target.destroyOpts, { children: true }, 'stage destroyed with { children: true }');
      assert.equal(captured.child.destroyed, true, 'child holder destroyed via stage');
      assert.equal(captured.child.filters, null, 'holder filters cleared before destroy');
      assert.equal(tex.destroyed, undefined, 'source door texture is not destroyed');
    });
  }

  it('returns null when PIXI.Container is unavailable and cleans up stage on generateTexture error', () => {
    const PIXI = makeMockPixi();
    const view = new PIXI.Sprite({ width: 400, height: 300, source: { uid: 9, pixelWidth: 400 } });
    view.anchor.set(0.5, 1);

    const noContainerPixi = { ...PIXI, Container: undefined };
    const rendererOk = { type: PIXI.RendererType.WEBGL, resolution: 1, generateTexture() { throw new Error('should not run'); } };
    assert.equal(bakeDoorGlowTexture(noContainerPixi, rendererOk, view, 0.5, 0.5), null);

    let thrownStage = null;
    let thrownChild = null;
    const rendererFail = {
      type: PIXI.RendererType.WEBGL,
      resolution: 1,
      generateTexture(opts) {
        thrownStage = opts.target;
        thrownChild = opts.target.children[0];
        throw new Error('gpu error');
      },
    };
    assert.equal(bakeDoorGlowTexture(PIXI, rendererFail, view, -0.5, 0.5), null);
    assert.equal(thrownStage?.destroyed, true, 'stage destroyed on error');
    assert.deepEqual(thrownStage?.destroyOpts, { children: true });
    assert.equal(thrownChild?.destroyed, true, 'child destroyed on error');
    assert.equal(thrownChild?.filters, null, 'child filters cleared on error');
  });
});
