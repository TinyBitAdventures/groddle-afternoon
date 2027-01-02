/**
 * The 35 deco classes shipped streets place but no CC0 source draws (public/assets/streets/
 * missing-decos.json; research/coverage/missing-decos-2026-11-29.md). The 2012 client drew
 * nothing for a class it could not find (DecoAssetManager.isAssetAvailable, SurfaceView.as 135;
 * DecoRenderer.as 71 drew red boxes in the editor only), so:
 * 1. street-render.js draws nothing for a missing deco, never a see-through green box (50 of them
 *    stood on 5 streets, 42 on The Greedy Street Spirit, from names with "patch" or "platform").
 * 2. Forking a street into the level builder leaves those known-missing decos out, so the fork
 *    opens without a fatal AST-001 (Hechey Track's bush_ribbon_2), while a newly placed sprite
 *    with no art is still an error.
 * Run: node --test tests/missing-decos-gap.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyOps } from '../public/js/builder/ops.js?v=8b7d3488';
import { forkOps, forkStreet, forkGapList } from '../public/js/builder/zone.js?v=7c72f168';
import { validateZone } from '../public/js/builder/validate.js?v=e31cd0d4';
import { loadValidatorContext } from '../tools/builder/validator-context.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const street = (tsid) => json(`public/assets/streets/${tsid}.json`);
const manifest = new Set(json('public/assets/decos/manifest.json'));
// What a fork leaves out: the missing names and those a made deco stands in for (forkGapList).
const knownMissing = forkGapList(json('public/assets/streets/missing-decos.json'));
const catalog = new Map(json('public/assets/content/deco-catalog.json').decos.map((d) => [d.name, d]));
const ecology = json('public/assets/content/street-ecology.json').streets;

/** The Pixi pieces buildStreetView touches; every drawn shape records its calls. */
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
  class Graphics extends Container {
    constructor() {
      super();
      this.calls = [];
    }
  }
  for (const verb of ['rect', 'fill', 'ellipse', 'roundRect', 'moveTo', 'lineTo', 'stroke', 'circle', 'poly', 'clear']) {
    Graphics.prototype[verb] = function record(...args) {
      this.calls.push([verb, ...args]);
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
    emit(name, ...args) {
      for (const fn of this.handlers[name] || []) fn(...args);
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
  class ColorMatrixFilter {}
  // The Greedy Street Spirit's sign decos print their words.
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
  return { Container, Graphics, Sprite, ImageSource, Texture, ColorMatrixFilter, Text, TextStyle, CanvasTextMetrics, Rectangle: class {} };
}

/** Every Graphics under `node`. */
function shapes(node, out = []) {
  for (const kid of node.children || []) {
    if (Array.isArray(kid.calls)) out.push(kid);
    shapes(kid, out);
  }
  return out;
}

async function build(tsid) {
  globalThis.PIXI = fakePixi();
  globalThis.Image = class {
    set src(v) {
      this._src = v;
      this.naturalWidth = 64;
      this.naturalHeight = 64;
      setTimeout(() => this.onload?.(), 0);
    }
  };
  const { buildStreetView } = await import('../public/js/street-render.js?v=5645d70c');
  // Colour and blur filters need a GPU; what is drawn where does not depend on them.
  const raw = street(tsid);
  const s = { ...raw, gradient: null, signposts: [], layers: raw.layers.map(({ filters, ...layer }) => layer) };
  return { s, view: buildStreetView(s, globalThis.PIXI, { available: manifest }) };
}

describe('a deco with no art draws nothing (street-render.js)', () => {
  for (const [tsid, name, count] of [
    ['GNVD57N9ERF3TNH', 'The Greedy Street Spirit', 42],
    ['GLI32J0SVTD114U', 'Estevan Meadows', 2],
  ]) {
    it(`${name}: no box stands where its ${count} missing patch decos are`, async () => {
      const { s, view } = await build(tsid);
      const missing = s.layers.flatMap((l) => l.decos || []).filter((d) => !manifest.has(d.sprite) && /patch|platform/i.test(d.sprite));
      assert.equal(missing.length, count, 'the street still places them');
      for (const d of missing) assert.ok(view.missingSprites.has(d.sprite), `${d.sprite} is still reported as missing`);
      const sizes = new Set(missing.map((d) => `${d.w || 48}x${d.h || 32}`));
      const boxes = [...shapes(view), ...shapes(view.frontView)].filter((g) => g.calls.some(([verb, , , w, h]) => (verb === 'roundRect' || verb === 'rect') && sizes.has(`${w}x${h}`)));
      assert.deepEqual(boxes.map((g) => g.calls), [], 'a placeholder box was drawn for a missing deco');
    });
  }

  it('keeps no placeholder path in the player build', () => {
    const src = read('public/js/street-render.js');
    assert.ok(!/makePlaceholder/.test(src), 'makePlaceholder is gone');
    assert.ok(!/patch\|trunk\|ladder/.test(src), 'no name pattern picks decos to box');
  });
});

describe('forking a street leaves the known-missing decos out (builder/zone.js)', () => {
  const ctx = loadValidatorContext({ publish: true, zones: false });

  /** A zone holding a fork of Hechey Track, the map maker's default street. */
  function forked(opts = {}) {
    const zone = { format: 'groddle-zone/1', id: 'zz-gap', title: 'Gap', rev: 1, streets: [], edits: [], assets: {} };
    const fork = forkStreet(street('GLI2V0UN7RD1T2J'), {
      zoneId: zone.id, key: 'hechey', label: 'Copy of Hechey Track', tsid: 'GZ0000000000001',
      catalog, twins: ctx.twins, ecologyRow: ecology.GLI2V0UN7RD1T2J, ...opts,
    });
    applyOps(zone, forkOps(zone, fork));
    return { zone, fork };
  }
  const ast001 = (zone) => validateZone(zone, ctx).findings.filter((f) => f.rule === 'AST-001');

  it('Hechey Track forks with no fatal AST-001: bush_ribbon_2 stays behind', () => {
    const { zone, fork } = forked({ knownMissing });
    const decos = zone.streets[0].street.layers.flatMap((l) => l.decos || []);
    assert.ok(!decos.some((d) => d.sprite === 'bush_ribbon_2'));
    assert.deepEqual(fork.dropped, ['bush_ribbon_2']);
    assert.deepEqual(ast001(zone).map((f) => f.message), []);
    // Ids stay d_1..d_n and the stats count what is left.
    assert.deepEqual(decos.map((d) => d.id), decos.map((_, i) => `d_${i + 1}`));
    assert.equal(zone.streets[0].street.stats.decoCount, decos.length);
    const shipped = street('GLI2V0UN7RD1T2J').layers.flatMap((l) => l.decos || []);
    assert.equal(decos.length, shipped.length - 1);
  });

  it('drops only names on the gap list, on every street that places one', () => {
    const index = json('public/assets/streets/index.json').streets;
    let streets = 0;
    for (const [tsid, meta] of Object.entries(index)) {
      if (!meta.file) continue;
      let s;
      try { s = json(`public/${meta.file}`); } catch { continue; }
      const placed = (s.layers || []).flatMap((l) => l.decos || []);
      const gap = placed.filter((d) => knownMissing.includes(d.sprite));
      if (!gap.length) continue;
      streets += 1;
      const fork = forkStreet(s, { zoneId: 'z', key: 'k', label: 'L', tsid: 'GZ0000000000002', catalog, twins: ctx.twins, knownMissing });
      const left = fork.draftStreet.street.layers.flatMap((l) => l.decos || []);
      assert.equal(left.length, placed.length - gap.length, tsid);
      assert.ok(!left.some((d) => knownMissing.includes(d.sprite)), tsid);
    }
    assert.equal(streets, 28); // + Tii Street Treehouses' 1400 block (2026-12-30) + Pasha's Place Treehouses' 1200 block (2026-12-28) + Tii Street Treehouses' 1200 and 1300 blocks (2026-12-23) + its 1100 block (treeq 2026-12-09); the Event Room and Party Hall left it 2027-01-02, when their way out got a door there is art for
  });

  it('a newly placed sprite with no art is still a fatal AST-001, gap-list names included', () => {
    for (const sprite of ['gz_not_a_thing', 'bush_ribbon_2']) {
      const { zone } = forked({ knownMissing });
      const mg = zone.streets[0].street.layers.find((l) => l.id === 'middleground');
      mg.decos.push({ id: 'd_new', sprite, x: 0, y: -60, w: 100, h: 50, z: 1, r: 0 });
      const found = ast001(zone);
      assert.equal(found.length, 1, sprite);
      assert.equal(found[0].severity, 'fatal');
      assert.equal(found[0].data.sprite, sprite);
    }
  });

  it('the map maker and the CLI fork with the repo gap list', () => {
    const editor = read('public/js/builder/editor.js');
    const cli = read('tools/builder/cli.mjs');
    assert.ok(/assets\/streets\/missing-decos\.json/.test(editor) && /knownMissing:/.test(editor), 'editor.js passes the gap list');
    assert.ok(/assets\/streets\/missing-decos\.json/.test(cli) && /knownMissing/.test(cli), 'cli.mjs passes the gap list');
  });
});
