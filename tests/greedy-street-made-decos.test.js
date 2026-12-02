/**
 * The Greedy Street Spirit's story screens (GNVD57N9ERF3TNH) load their sky panels, hill crests,
 * grass tufts and river from corey2.swf, which was never archived, so five classes drew nothing and
 * the theatre's brick wall showed through every screen (research/coverage/missing-decos-2026-11-29.md).
 * Made pictures stand in for them (lane gssart, proposed, not kept): gz_ai_gss_ decos with their
 * provenance in tools/provenance/made-decos.json (`standsFor`), drawn through street-render.js
 * DECO_TWINS. The level builder's library still has no art for them, so a fork leaves them out
 * with the missing ones (missing-decos.json madeStandIns, builder/zone.js forkGapList).
 * Run: node --test tests/greedy-street-made-decos.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECO_TWINS } from '../public/js/street-render.js?v=5ea9cc1a';
import { NEW_DECOS, NEW_DECOS_HIRES } from '../public/js/deco-new-list.js?v=1647d194';
import { forkGapList, forkStreet } from '../public/js/builder/zone.js?v=cddeed9c';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const TSID = 'GNVD57N9ERF3TNH';
const LOST = {
  sky_ceruleanGradient: 'gz_ai_gss_sky_cerulean',
  corey2_sky_purpleGradient: 'gz_ai_gss_sky_purple',
  patch_hill4: 'gz_ai_gss_hill',
  gPatch_g1: 'gz_ai_gss_tuft',
  corey2_sky_borealis: 'gz_ai_gss_river',
};
const manifest = new Set(json('public/assets/decos/manifest.json'));
const street = json(`public/assets/streets/${TSID}.json`);
const placed = street.layers.flatMap((l) => l.decos || []);
const made = json('tools/provenance/made-decos.json').art;
const gaps = json('public/assets/streets/missing-decos.json');

describe("The Greedy Street Spirit's five lost story-screen decos", () => {
  it('are placed by the street and have no Tiny Speck art', () => {
    for (const [lost, n] of [['sky_ceruleanGradient', 2], ['corey2_sky_purpleGradient', 3], ['patch_hill4', 28], ['gPatch_g1', 14], ['corey2_sky_borealis', 2]]) {
      assert.equal(placed.filter((d) => d.sprite === lost).length, n, lost);
      assert.ok(!manifest.has(lost), `${lost} is in the library now: drop its stand-in`);
    }
  });

  it('each draws a made deco through DECO_TWINS, shipped at 2x and 3x with its provenance', () => {
    for (const [lost, art] of Object.entries(LOST)) {
      assert.equal(DECO_TWINS[lost], art, lost);
      assert.ok(NEW_DECOS.has(art) && NEW_DECOS_HIRES.has(art), `${art} is listed in js/deco-new-list.js`);
      const row = made[art];
      assert.ok(row, `${art}: no row in made-decos.json`);
      assert.equal(row.standsFor, lost);
      assert.deepEqual(row.streets, [TSID]);
      assert.equal(row.licence, 'ai-generated');
      assert.ok(row.model && row.tool && row.made && row.prompt && row.inputs.length, `${art}: model, tool, date, prompt, inputs`);
      for (const f of [row.file, row.file3]) assert.ok(existsSync(join(root, f)), f);
    }
    // Every made deco that stands in for a class is one of these (no stand-in without its test).
    assert.deepEqual(Object.entries(made).filter(([, r]) => r.standsFor).map(([n]) => n).sort(), Object.values(LOST).sort());
  });

  it('the street draws all five: none is reported missing', async () => {
    globalThis.PIXI = fakePixi();
    globalThis.Image = class {
      set src(v) {
        this._src = v;
        this.naturalWidth = 64;
        this.naturalHeight = 64;
      }
    };
    const { buildStreetView } = await import('../public/js/street-render.js?v=5ea9cc1a');
    const s = { ...street, gradient: null, signposts: [], layers: street.layers.map(({ filters, ...layer }) => layer) };
    const available = new Set([...manifest, ...NEW_DECOS]);
    const view = buildStreetView(s, globalThis.PIXI, { available });
    for (const lost of Object.keys(LOST)) assert.ok(!view.missingSprites.has(lost), `${lost} still draws nothing`);
  });

  it('are off the missing list but still left out of a level-builder fork', () => {
    assert.deepEqual(gaps.madeStandIns, Object.fromEntries(Object.entries(LOST).sort(([a], [b]) => (a < b ? -1 : 1))));
    for (const lost of Object.keys(LOST)) assert.ok(!gaps.missing.includes(lost), lost);
    assert.equal(gaps.missingCount, gaps.missing.length);
    assert.ok(readFileSync(join(root, 'public/assets/decos/_missing_now.txt'), 'utf8').split('\n').every((n) => !LOST[n]));
    const catalog = new Map(json('public/assets/content/deco-catalog.json').decos.map((d) => [d.name, d]));
    const fork = forkStreet(street, { zoneId: 'z', key: 'k', label: 'L', tsid: 'GZ0000000000003', catalog, twins: DECO_TWINS, knownMissing: forkGapList(gaps) });
    assert.deepEqual(fork.dropped.sort(), Object.keys(LOST).sort());
  });
});

/** The Pixi pieces buildStreetView touches (as tests/missing-decos-gap.test.js). */
function fakePixi() {
  class Container {
    constructor() {
      Object.assign(this, { children: [], parent: null, destroyed: false, listeners: {}, x: 0, y: 0, visible: true });
      for (const k of ['anchor', 'scale', 'pivot', 'skew']) this[k] = { x: k === 'scale' ? 1 : 0, y: k === 'scale' ? 1 : 0, set(x, y = x) { Object.assign(this, { x, y }); } };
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
    on(name, fn) {
      (this.listeners[name] ||= []).push(fn);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  class Graphics extends Container {}
  for (const verb of ['rect', 'fill', 'ellipse', 'roundRect', 'moveTo', 'lineTo', 'stroke', 'circle', 'poly', 'clear']) Graphics.prototype[verb] = function chain() { return this; };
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
  return { Container, Graphics, Sprite, ImageSource, Texture, ColorMatrixFilter: class {}, Text, TextStyle, CanvasTextMetrics, Rectangle: class {}, AnimatedSprite: Sprite };
}
