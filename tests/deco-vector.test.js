/**
 * Playing decos drawn from their vector timeline (Austin 2026-12-06, a 2x screen: Hell One's stone
 * face "a bit blurry", the hanging grass on Mahatam Audarika "slightly blurry ... maybe also
 * pixelated"). Their frame strips hold every frame of the loop, so the byte budget left the face
 * 0.79 texels per world px and the grass 0.28; tools/deco-pipeline/vector.py ships the timeline as
 * Tiny Speck's own shapes and js/deco-vector.js draws the clock's look at the screen's need.
 * Run: node --test tests/deco-vector.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { python311 } from './python311.js';
import { ANIM_DECOS } from '../public/js/deco-anim-list.js?v=e5f4d34a';
import { VECTOR_DECOS } from '../public/js/deco-vector-list.js?v=925dc5ab';
import {
  VECTOR_MAX_SIDE, clipResolution, createVectorClips, isVectorDeco, placementScale, scaleBand, vectorRenderer, wantsVector,
} from '../public/js/deco-vector.js?v=298f6bdc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const streetsDir = join(root, 'public/assets/streets');
const vec = (n) => JSON.parse(read(`public/assets/decos/vector/${n}.json`));
const strip = (n) => JSON.parse(read(`public/assets/decos/animated/${n}.json`));

/** Every flagged placement of `name`: { street, layer, far, blur, w, h }. */
function placements(name) {
  const out = [];
  for (const f of readdirSync(streetsDir)) {
    if (!/^[GL][A-Z0-9]+\.json$/.test(f)) continue;
    const s = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
    const layers = s.layers || [];
    const mi = layers.findIndex((l) => l.id === 'middleground');
    const mz = mi < 0 ? null : (layers[mi].z ?? mi);
    layers.forEach((l, li) => {
      const b = Math.trunc(Number(l.filters?.blur) || 0);
      for (const d of l.decos || []) {
        if (d.sprite !== name || !d.animated) continue;
        out.push({ street: s.label, layer: l.id, far: mz !== null && (l.z ?? li) < mz, blur: b > 1 ? b : 0, w: d.w, h: d.h });
      }
    });
  }
  return out;
}

describe('the face and the grass draw sharp at 3 device px a world px', () => {
  for (const [name, street] of [['hell_yelling_head_v2', 'Hell One'], ['grass_solid_5_1', 'Mahatam Audarika']]) {
    it(`${name} on ${street}: its strip falls short, its vector timeline does not`, () => {
      const places = placements(name).filter((p) => p.street === street);
      assert.ok(places.length, `${name} placed animated on ${street}`);
      assert.ok(isVectorDeco(name), `${name} in js/deco-vector-list.js`);
      const s = strip(name);
      const v = vec(name);
      assert.deepEqual(v.size, s.size, 'the vector clip has the still\'s logical size');
      for (const p of places) {
        assert.equal(p.blur, 0, 'an unblurred layer (blurred ones keep the strip)');
        const scale = placementScale(p, v.size);
        // What the shipped strips give this placement (texels per world px): the reason for vectors.
        const best = Math.max(...s.strips.map((x) => x.res)) / scale;
        assert.ok(best < 1.5, `${name}: strip ${best.toFixed(2)} texels per world px`);
        // A 2x screen with the view zoomed to a 1440 px window draws 2.9 backing px per world px.
        assert.equal(wantsVector(name, p, 2.9, p), true, `${name}: drawn from its vector timeline`);
        // The clip's texture at a Retina need of 3 backing px per world px.
        const res = clipResolution(scale, 3, v.size);
        const texels = res / scale;
        assert.ok(texels >= 3 - 1e-6, `${name} ${p.w}x${p.h}: ${texels.toFixed(2)} texels per world px`);
        assert.ok(Math.round(v.size[0] * res) >= Math.abs(p.w) * 3 - 1 && Math.round(v.size[1] * res) >= Math.abs(p.h) * 3 - 1,
          `${name}: a texture as big as the drawn size x 3`);
      }
    });
  }

  it('every vector deco covers its loop with shapes PixiJS reads', () => {
    assert.ok(VECTOR_DECOS.size >= 2);
    for (const [name, [shapes, looks]] of VECTOR_DECOS) {
      const v = vec(name);
      const [frames, loopFrom] = ANIM_DECOS.get(name);
      assert.equal(v.frames, frames, name);
      assert.equal(v.loopFrom, loopFrom, name);
      assert.equal(v.seq.length, frames, `${name}: one look per timeline frame`);
      assert.equal(v.shapes.length, shapes, name);
      assert.equal(v.looks.length, looks, name);
      assert.equal(Math.max(...v.seq) + 1, looks, `${name}: every look is used`);
      for (const look of v.looks) for (const u of look) {
        assert.equal(u.length, 7, `${name}: [shape, a, b, c, d, tx, ty]`);
        assert.ok(u[0] < v.shapes.length, `${name}: shape ${u[0]}`);
      }
      for (const svg of v.shapes) {
        // PixiJS's SVG reader takes paths and plain gradients: no <use>, no gradient matrices, no bitmaps.
        assert.doesNotMatch(svg, /<use|gradientTransform|<image|<filter|clip-path|mask=/, name);
        assert.match(svg, /<path /, name);
      }
    }
    // Hell One's face: 40 frame pictures are its 11 drawings moved about.
    assert.deepEqual(VECTOR_DECOS.get('hell_yelling_head_v2').slice(0, 2), [11, 40]);
  });

  it('places every vector deco only where the street draws it unblurred, beside its strip', () => {
    for (const name of VECTOR_DECOS.keys()) {
      assert.ok(ANIM_DECOS.has(name), `${name} keeps its strip as the fallback`);
      assert.ok(placements(name).length, `${name} is placed animated somewhere`);
    }
  });

  it('vector.py --check: timelines, plan and list current', { skip: !existsSync(python311) && 'needs python3.11' }, () => {
    const out = execFileSync(python311, ['-I', join(root, 'tools/deco-pipeline/vector.py'), '--check'], { encoding: 'utf8', timeout: 120000 });
    assert.match(out, / 0 problems$/m);
  });
});

describe('sizes and bands (js/deco-vector.js)', () => {
  it('scales a placement from the still, bands placements within 2x, caps the texture side', () => {
    assert.equal(placementScale({ w: 443, h: 524 }, [348, 414]), Math.max(443 / 348, 524 / 414));
    assert.equal(placementScale({ w: -500, h: 424 }, [250, 212]), 2);
    assert.equal(scaleBand(1), 0);
    assert.equal(scaleBand(1.3), 0);
    assert.equal(scaleBand(2.53), 1);
    assert.equal(scaleBand(0.5), -1);
    assert.equal(clipResolution(2, 3, [100, 50]), 6);
    assert.equal(clipResolution(20, 3, [400, 300]), VECTOR_MAX_SIDE / 400);
    // The strip where it holds enough for the screen: small grass at a 1x need, any blurred layer.
    assert.equal(wantsVector('grass_solid_5_1', { w: 125, h: 106 }, 2.9), true);
    assert.equal(wantsVector('grass_solid_5_1', { w: 125, h: 106 }, 1.2), false);
    assert.equal(wantsVector('grass_solid_5_1', { w: 633, h: 537 }, 2.9, { blur: 4 }), false);
    assert.equal(wantsVector('WindCurl', { w: 600, h: 140 }, 2.9), false);
    assert.equal(vectorRenderer({ name: 'webgl' }), true);
    assert.equal(vectorRenderer({ name: 'webgpu' }), true);
    assert.equal(vectorRenderer({ name: 'canvas' }), false);
    assert.equal(vectorRenderer(null), false);
  });
});

/** The Pixi pieces createVectorClips uses: renders are recorded, not drawn. */
function fakePixi() {
  class Node {
    constructor() {
      Object.assign(this, { children: [], destroyed: false, filters: null });
      this.scale = { x: 1, y: 1, set: (x, y = x) => Object.assign(this.scale, { x, y }) };
    }
    addChild(c) { this.children.push(c); return c; }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Node {
    constructor(ctx) { super(); this.context = ctx; }
    setFromMatrix(m) { this.matrix = m; }
  }
  let made = 0;
  class GraphicsContext {
    svg(text) { this.text = text; made += 1; return this; }
    destroy() { this.destroyed = true; }
  }
  class RenderTexture {
    static create(o) {
      const t = new RenderTexture();
      t.o = o;
      t.source = { pixelWidth: Math.round(o.width * o.resolution), pixelHeight: Math.round(o.height * o.resolution) };
      return t;
    }
    destroy() { this.destroyed = true; }
  }
  return {
    Container: Node, Graphics, GraphicsContext, RenderTexture,
    Matrix: class { constructor(...v) { this.v = v; } },
    ColorMatrixFilter: class { destroy() {} },
    made: () => made,
  };
}

describe('vector clips draw the clock\'s look, in the layer\'s colour, only on screen', () => {
  it('draws on a look change, recolours with the layer, skips culled clips, frees on destroy', async () => {
    const PIXI = fakePixi();
    const renders = [];
    const renderer = { name: 'webgl', resolution: 2.9, render: (o) => renders.push({ target: o.target, filters: o.container.filters, n: o.container.children.length }) };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const m = /assets\/decos\/vector\/([^/?]+)\.json/.exec(String(url));
      return m ? { ok: true, json: async () => vec(m[1]) } : { ok: false };
    };
    try {
      const clips = createVectorClips(PIXI, renderer, { clock: 0, resolution: () => 2.9, colourFilter: (matrix) => ({ matrix, flash: true, destroy() {} }) });
      const layer = { uid: 7, recoloured: null };
      const spr = { texture: 'still', culled: false, visible: true, destroyed: false };
      let sized = 0;
      const fell = [];
      clips.attach(spr, 'hell_yelling_head_v2', { layer, deco: { w: 443, h: 524 }, size: () => { sized += 1; }, fallback: () => fell.push(1) });
      for (let i = 0; i < 50 && !spr.decoVector?.ready; i++) await new Promise((r) => setTimeout(r, 5));
      assert.equal(spr.decoVector.ready, true);
      assert.equal(fell.length, 0);
      assert.ok(spr.texture instanceof PIXI.RenderTexture);
      assert.ok(sized >= 1, 'the placement is sized again on its new texture');
      const [w, h] = vec('hell_yelling_head_v2').size;
      // 443 x 524 drawn at 2.9 device px a world px: the texture is that size (whole device px).
      assert.ok(Math.abs(spr.texture.source.pixelWidth - 443 * 2.9) < 2, `${spr.texture.source.pixelWidth}`);
      assert.ok(Math.abs(spr.texture.o.height * spr.texture.o.resolution - h * placementScale({ w: 443, h: 524 }, [w, h]) * 2.9) < 2);
      assert.equal(spr.texture.o.width, w);
      assert.equal(spr.texture.o.antialias, true);
      // Drawn once as it arrives (a view nobody culls shows it too).
      assert.equal(renders.length, 1);
      const seq = vec('hell_yelling_head_v2').seq;
      const at = (frame) => frame * 1000 / 30 + 1;
      // Frame 0, then frame 3 (the face's rest look): one draw each change, none while the look holds.
      clips.tick(at(0));
      const n0 = renders.length;
      clips.tick(at(0) + 5);
      assert.equal(renders.length, n0);
      assert.notEqual(seq[3], seq[0]);
      clips.tick(at(3));
      assert.equal(renders.length, n0 + 1);
      assert.equal(renders.at(-1).filters, null);
      // The layer bakes its colour: the clip draws through the same matrix.
      layer.recoloured = { key: 'k1', colour: { matrix: new Array(20).fill(0.5) } };
      clips.tick(at(3) + 1);
      assert.equal(renders.length, n0 + 2);
      assert.equal(renders.at(-1).filters.length, 1);
      assert.deepEqual(renders.at(-1).filters[0].matrix, new Array(20).fill(0.5));
      assert.equal(renders.at(-1).filters[0].flash, true, 'the layers\' own Flash colour filter');
      // Off screen: nothing drawn however the clock moves.
      const other = seq.findIndex((look, i) => i > 3 && look !== seq[3]);
      spr.culled = true;
      clips.tick(at(other));
      assert.equal(renders.length, n0 + 2);
      // Back on screen on another look: drawn.
      spr.culled = false;
      clips.tick(at(other));
      assert.equal(renders.length, n0 + 3);
      // A lost context: the look is drawn again.
      clips.redraw();
      clips.tick(at(other));
      assert.equal(renders.length, n0 + 4);
      // 11 drawings, each read once however often it is drawn.
      assert.ok(PIXI.made() <= 11);
      const report = clips.report();
      assert.equal(report.length, 1);
      assert.equal(report[0].coloured, true);
      const tex = spr.texture;
      clips.destroy();
      assert.equal(tex.destroyed, true);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('a placement whose timeline does not load plays its strip', async () => {
    const PIXI = fakePixi();
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    try {
      const clips = createVectorClips(PIXI, { name: 'webgl', render() {} }, { clock: 0, resolution: () => 2 });
      const spr = { texture: 'still' };
      let fell = 0;
      clips.attach(spr, 'grass_solid_5_1', { layer: { uid: 1 }, deco: { w: 250, h: 212 }, fallback: () => { fell += 1; } });
      for (let i = 0; i < 400 && !fell; i++) await new Promise((r) => setTimeout(r, 5));
      assert.equal(fell, 1);
      assert.equal(spr.decoVector, null);
      assert.equal(spr.texture, 'still');
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
