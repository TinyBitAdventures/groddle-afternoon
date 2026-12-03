/**
 * STREET EXTENSIONS (root R34; Austin's rulings 2026-12-02 on the street-ends decision page: a stored
 * extension for every street, generated once from the street's own Tiny Speck decos, ending in a soft
 * fade; the 21 narrow streets framed like Glitch's grey page margins). Phase 1: the data format
 * (public/js/street-ext.js), the builder (tools/street-ext/build.mjs, --check), street-render drawing
 * the stored decos in place of the right end's mirrored strips, and the narrow frame.
 * Run: node --test tests/street-ext.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  NARROW_FRAME_COLOUR,
  STREET_EXT_FORMAT,
  STREET_EXT_W,
  extDecosFor,
  extFadeSpan,
  extLayerWidth,
  narrowFrameRect,
  usableStreetExt,
} from '../public/js/street-ext.js?v=86afb67d';
import { buildExtension, carryRow, decoKind, groundRows } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const EXT_DIR = join(root, 'public/assets/street-ext');
const manifest = new Set(json('public/assets/decos/manifest.json'));
const listed = existsSync(join(EXT_DIR, 'index.json')) ? Object.keys(json('public/assets/street-ext/index.json').streets) : [];
const GRANGE = 'GLI32G3NUTD100I';
const COLDTHORP = 'GCR17BAC6OL11L8';

/** The most any measured screen shows past a right end (world px): a sideways Android with the drawer open (plan section 1). */
const MOST_REACH = 455;

describe('street extension data (public/assets/street-ext)', () => {
  it('is current: the builder rebuilds every listed file byte for byte (--check)', () => {
    execFileSync(process.execPath, ['tools/street-ext/build.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  });

  it('lists the phase 1 streets, each file its own street at this format', () => {
    assert.ok(listed.includes(GRANGE) && listed.includes(COLDTHORP), 'Gregarious Grange and Coldthorp Lam have extensions');
    for (const tsid of listed) {
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      assert.equal(ext.v, STREET_EXT_FORMAT);
      assert.equal(ext.tsid, tsid);
      assert.match(ext.street, /^[0-9a-f]{8}$/, 'carries the street file it was made from');
      assert.ok(ext.right.w >= MOST_REACH, `${tsid}: ${ext.right.w} px covers every measured screen`);
    }
  });

  it('holds only decos of the street\'s own art, never a platform, wall, ladder, box or signpost', () => {
    for (const tsid of listed) {
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      assert.deepEqual(Object.keys(ext.right).sort(), ['fade', 'flags', 'groundTop', 'layers', 'w'], `${tsid}: an extension is decos and its fade only`);
      const street = json(`public/assets/streets/${tsid}.json`);
      for (const [layerId, decos] of Object.entries(ext.right.layers)) {
        const layer = street.layers.find((l) => l.id === layerId);
        assert.ok(layer, `${tsid}: ${layerId} is one of the street's own layers`);
        const own = new Set((layer.decos || []).map((d) => d.sprite));
        for (const d of decos) {
          assert.deepEqual(Object.keys(d).filter((k) => !['sprite', 'x', 'y', 'w', 'h', 'z', 'r', 'flip'].includes(k)), [], `${tsid} ${d.sprite}: deco fields only`);
          assert.ok(manifest.has(d.sprite), `${tsid}: ${d.sprite} has art`);
          assert.ok(own.has(d.sprite), `${tsid}: ${d.sprite} comes from the same layer`);
        }
      }
    }
  });

  it('never copies a tree, building, sign or other object: nothing stands twice', () => {
    for (const tsid of listed) {
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      for (const decos of Object.values(ext.right.layers)) {
        for (const d of decos) assert.notEqual(decoKind(d), 'object', `${tsid}: ${d.sprite} is an object`);
      }
    }
  });

  it('places everything past the end (no piece mostly over the street\'s own art) and within the extension', () => {
    for (const tsid of listed) {
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      const street = json(`public/assets/streets/${tsid}.json`);
      const W = street.bounds.r - street.bounds.l;
      for (const [layerId, decos] of Object.entries(ext.right.layers)) {
        const mg = layerId === 'middleground';
        const lw = mg ? W : street.layers.find((l) => l.id === layerId).w;
        const reach = extLayerWidth(lw, W, ext.right.w);
        for (const d of decos) {
          const x = mg ? d.x - street.bounds.l : d.x;
          const half = Math.abs(d.w) / 2;
          assert.ok(x + half * 0.5 >= lw - 1, `${tsid} ${layerId} ${d.sprite} at ${x} starts past ${lw}`);
          assert.ok(x - half <= lw + reach + 1, `${tsid} ${layerId} ${d.sprite} at ${x} within ${lw + reach}`);
        }
      }
    }
  });

  it('leaves the shipped street files alone (the builder only reads them)', () => {
    const src = readFileSync(join(root, 'tools/street-ext/build.mjs'), 'utf8');
    assert.ok(!/writeFileSync\([^)]*STREETS/.test(src), 'the builder never writes a street file');
  });
});

describe('the builder (tools/street-ext/build.mjs)', () => {
  it('is deterministic', () => {
    const street = json(`public/assets/streets/${GRANGE}.json`);
    assert.deepEqual(buildExtension(street, { available: manifest }), buildExtension(street, { available: manifest }));
  });

  it('carries Gregarious Grange\'s ground on past its end, under the walk line, with no trees', () => {
    const street = json(`public/assets/streets/${GRANGE}.json`);
    const ext = buildExtension(street, { available: manifest });
    const mg = ext.right.layers.middleground || [];
    assert.ok(mg.filter((d) => /evenground_platform/.test(d.sprite)).length >= 4, 'the meadow\'s ground pieces carry on');
    assert.ok(!mg.some((d) => /tree/.test(d.sprite)), 'no tree is copied');
    assert.deepEqual(ext.right.flags, []);
  });

  it('stops with the fade where a street ends in a unique structure (Guillermo Gamera Way\'s bird bath)', () => {
    const ext = buildExtension(json('public/assets/streets/GM4109NI2R640.json'), { available: manifest });
    assert.deepEqual(ext.right.layers, {});
    assert.deepEqual(ext.right.flags, ['fade-only']);
    assert.equal(usableStreetExt(ext, { tsid: 'GM4109NI2R640' }), false, 'it keeps its v0.90.0 edge until the hand pass');
  });

  it('carries a close-set row at its own step and height, and stops a row that ends short of the end', () => {
    const piece = (x, y = 100, w = 200, sprite = 'evenground_platform_short') => ({ deco: { sprite, x, y, w, h: 50 }, at: { x, y }, box: { x0: x - w / 2, x1: x + w / 2, y0: y - 50, y1: y, w, h: 50 } });
    const [row] = groundRows([piece(800), piece(950), piece(1100, 102)]);
    const out = carryRow(row, 1150, 1630, 'test');
    assert.ok(out.length >= 3, 'fills the 480 px');
    for (let i = 1; i < out.length; i++) assert.ok(out[i].x - out[i - 1].x <= 180 + 1, 'at most 0.9 of a piece apart: no gaps');
    assert.ok(out.every((c) => c.y === 102), 'at the end piece\'s height');
    const [short] = groundRows([piece(400), piece(550)]);
    assert.deepEqual(carryRow(short, 1150, 1630, 'test'), [], 'a ledge that stops short of the end stays stopped');
  });

  it('sizes a layer wider than its street for how much faster it slides', () => {
    assert.equal(extLayerWidth(6000, 6000), STREET_EXT_W);
    const front = extLayerWidth(6500, 6000);
    assert.ok(front > STREET_EXT_W && front <= 2 * STREET_EXT_W, `${front}`);
    assert.ok(extLayerWidth(5500, 6000) < STREET_EXT_W);
  });
});

describe('drawing it (street-render buildStreetView)', () => {
  it('draws every stored deco on its own layer, where the right end\'s mirrored strip stood', async () => {
    const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(src, /extDecosFor\(streetExt, layer\.id\)/, 'each layer adds its stored decos');
    assert.match(src, /if \(extLayers\?\.has\(lc\.label\)\) widths\.right = 0;/, 'a layer with stored decos drops its mirrored strip');
    const ext = json(`public/assets/street-ext/${GRANGE}.json`);
    const n = Object.values(ext.right.layers).reduce((s, l) => s + l.length, 0);
    const { view } = await buildFake(GRANGE, ext);
    assert.equal(view.streetExt.drawn, n, 'every extension deco is drawn');
    const plain = await buildFake(GRANGE, null);
    assert.equal(plain.view.streetExt, null, 'a street without one is drawn as before');
    assert.equal(view.decoDrawn - plain.view.decoDrawn, n);
  });

  it('fades out past the extension\'s far end', () => {
    const span = extFadeSpan({ right: { w: 480, fade: 160 } }, 6000);
    assert.deepEqual(span, { x0: 6320, x1: 6480 });
    assert.ok(span.x0 >= 6000 + 320, 'a computer (at most about 330 px past the end) never sees the fade');
  });

  it('keeps the old edge for a street with no usable file', () => {
    assert.equal(usableStreetExt(null, { tsid: GRANGE }), false);
    assert.equal(usableStreetExt({ v: STREET_EXT_FORMAT + 1, tsid: GRANGE, right: { layers: { middleground: [{}] } } }, { tsid: GRANGE }), false);
    assert.equal(usableStreetExt({ v: STREET_EXT_FORMAT, tsid: 'OTHER', right: { layers: { middleground: [{}] } } }, { tsid: GRANGE }), false);
    assert.deepEqual(extDecosFor(null, 'middleground'), []);
  });
});

describe('the narrow frame (game.js syncNarrowFrame)', () => {
  it('paints Glitch\'s page colour beside a street narrower than the view, the street\'s corners rounded', () => {
    assert.equal(NARROW_FRAME_COLOUR, 0xe6ecee, 'LayoutModel.as bg_color');
    const r = narrowFrameRect({ worldW: 1000, viewW: 1418, camY: 200, viewH: 700, cssPerWorld: 2 });
    assert.deepEqual(r.hole, { x: 0, y: 200, w: 1000, h: 700, r: 3 });
    assert.ok(r.outer.x < -209 && r.outer.x + r.outer.w > 1209, 'covers both gaps');
    assert.equal(narrowFrameRect({ worldW: 1000, viewW: 1000, camY: 0, viewH: 700 }), null, 'a street that fills the view has none');
    assert.equal(narrowFrameRect({ worldW: 6000, viewW: 1680, camY: 0, viewH: 700 }), null);
  });

  it('is drawn over the street and its avatars, for street views only', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(src, /world\.addChild\(bgLayer, entityLayer, streetFrontLayer, atmosphere, narrowFrame, fxLayer\)/);
    assert.match(src, /bgLayer\?\.narrowFrameOk/);
  });
});

/** buildStreetView over the fake Pixi tests/missing-decos-gap.test.js uses (no GPU: no filters, fade or mirrors). */
async function buildFake(tsid, streetExt) {
  globalThis.PIXI = fakePixi();
  const { buildStreetView } = await import('../public/js/street-render.js?v=7eb6b14b');
  const raw = json(`public/assets/streets/${tsid}.json`);
  const s = { ...raw, gradient: null, signposts: [], layers: raw.layers.map(({ filters, ...layer }) => layer) };
  return { view: buildStreetView(s, globalThis.PIXI, { available: manifest, streetExt }) };
}

function fakePixi() {
  class Container {
    constructor() {
      Object.assign(this, { children: [], parent: null, destroyed: false, listeners: {}, x: 0, y: 0, visible: true });
      this.anchor = { x: 0, y: 0, set: (x, y = x) => Object.assign(this.anchor, { x, y }) };
      this.scale = { x: 1, y: 1, set: (x, y = x) => Object.assign(this.scale, { x, y }) };
    }
    addChild(...kids) {
      for (const kid of kids) {
        kid.parent = this;
        this.children.push(kid);
      }
      return kids[0];
    }
    removeChild(kid) {
      const i = this.children.indexOf(kid);
      if (i >= 0) this.children.splice(i, 1);
      return kid;
    }
    once(name, fn) {
      (this.listeners[name] ||= []).push(fn);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  class Graphics extends Container {}
  for (const verb of ['rect', 'fill', 'ellipse', 'roundRect', 'moveTo', 'lineTo', 'stroke', 'circle', 'poly', 'clear']) {
    Graphics.prototype[verb] = function record() {
      return this;
    };
  }
  class Sprite extends Container {
    constructor(texture) {
      super();
      this.texture = texture;
    }
  }
  class ImageSource {
    constructor(o) {
      Object.assign(this, o, { width: 1, height: 1, handlers: {} });
    }
    on(name, fn) {
      (this.handlers[name] ||= []).push(fn);
      return this;
    }
    once(name, fn) {
      return this.on(name, fn);
    }
    off() {
      return this;
    }
    resize(w, h) {
      Object.assign(this, { width: w, height: h });
      return true;
    }
    update() {}
  }
  class Texture {
    constructor(o) {
      Object.assign(this, o);
    }
  }
  class Text extends Container {
    constructor(o = {}) {
      super();
      Object.assign(this, { text: o.text, style: o.style || {}, width: 0, height: 0 });
    }
    onRender() {}
  }
  class TextStyle {
    constructor(o) {
      Object.assign(this, o);
    }
  }
  const CanvasTextMetrics = { measureText: () => ({ width: 0, height: 0, lines: [], lineWidths: [] }) };
  return { Container, Graphics, Sprite, ImageSource, Texture, ColorMatrixFilter: class {}, Text, TextStyle, CanvasTextMetrics, Rectangle: class {} };
}

// A file left in the folder for a street no longer listed fails --check; the folder holds only listed ones.
describe('the folder', () => {
  it('holds the index and one file per listed street', () => {
    const files = readdirSync(EXT_DIR).filter((f) => f.endsWith('.json')).sort();
    assert.deepEqual(files, ['index.json', ...listed.map((t) => `${t}.json`)].sort());
  });
});
