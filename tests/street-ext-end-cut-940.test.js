/**
 * #940 (Marylpole Mount Quarter, 1200 block: "weird grass with breaks in it at end of street", at
 * 1687 x 967 with the Social rail): the street's own grass slabs, hidden in the street under its dirt
 * bank, hang past its right end; the bank's art stops first, so past the end they showed as green
 * shards over the dirt the extension carries on. END CUT (tools/street-ext/build.mjs, street-render
 * EXT_END_CLIP): on the streets whose end shows art it hides (hiddenOverhang, tools/street-ext/cut.json)
 * the walking layer's own art is clipped at the end while the end shows, and its copies join at the
 * end, lined up by the art (cutJoinLift). Lane ext4's clip of every street's overhang (50b57243f69)
 * cut Samdol Habitat, Jonna Jinx and Empty Via 6 into straight seams: those keep their overhang.
 * Run: node --test tests/street-ext-end-cut-940.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildExtension, cutJoinLift, decoBox, decoKind, extensionFile, hiddenOverhang, layerJoinLift, readRepair } from '../tools/street-ext/build.mjs';
import { extCutsLayer } from '../public/js/street-ext.js?v=fcaea409';
import { decoWhollyAboveTop, edgeMirrorGroundY } from '../public/js/street-render.js?v=cdbe8ea1';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const manifest = new Set(json('public/assets/decos/manifest.json'));
const MARYLPOLE = 'GQRMM1200BLOCK1';
/** Lane ext4's clip made these worse (a tree, cliff faces, an acacia over the end): none is cut. */
const SAMDOL = 'GA582EG1QLS20BF';
const JONNA = 'GA55645B8O528MI';
const EMPTY_VIA = 'GA510IHD1F426DS';
const VP_W = 1500;
const VP_H = 900;

/** A street's middleground pieces as the builder reads them (street px). */
function pieces(tsid) {
  const s = json(`public/assets/streets/${tsid}.json`);
  const mg = s.layers.find((l) => l.id === 'middleground');
  const all = mg.decos.map((deco, index) => ({ deco, index, at: { x: deco.x - s.bounds.l, y: deco.y - s.bounds.t } }))
    .filter((p) => manifest.has(p.deco.sprite) && !decoWhollyAboveTop(p.deco, s.bounds.t));
  for (const p of all) p.box = decoBox(p.deco, p.at);
  return { s, all, W: s.bounds.r - s.bounds.l, H: s.bounds.b - s.bounds.t };
}

describe('#940: art a street end hides never shows past it', () => {
  it('Marylpole Mount Quarter\'s end hides grass slabs under its dirt bank that show past it (the break)', () => {
    const { all, W } = pieces(MARYLPOLE);
    assert.ok(hiddenOverhang(all, W) >= 24, 'rows past the end show a slab the bank hides at the end');
    assert.ok(all.some((p) => /^patch_rough/.test(p.deco.sprite) && p.box.x1 > W + 200), 'the slabs run on 200 px and more');
  });

  it('the ends lane ext4\'s clip broke are no break: they keep their overhang', () => {
    for (const tsid of [SAMDOL, JONNA, EMPTY_VIA]) {
      const { all, W } = pieces(tsid);
      assert.equal(hiddenOverhang(all, W), 0, tsid);
      assert.equal(JSON.parse(extensionFile(tsid, manifest, readRepair(), new Set())).right.cut, undefined, `${tsid}: not cut`);
    }
  });

  it('a cut street\'s copies join at its end, lined up by the art, not 35 px over its hill', () => {
    const { s, all, W, H } = pieces(MARYLPOLE);
    // The builder's own cut end (the street ships its hand end since #940's hand pass, below).
    const ext = buildExtension(s, { available: manifest, repair: readRepair().has(MARYLPOLE), cut: true });
    assert.deepEqual(ext.right.cut, ['middleground']);
    assert.equal(extCutsLayer(ext, 'middleground'), true);
    assert.equal(extCutsLayer(ext, 'middleplus'), false);
    const gy = edgeMirrorGroundY(platformsScreen(s), 'right', H);
    const carried = all.filter((p) => decoKind(p.deco) === 'carry');
    const byTops = layerJoinLift(carried, W, ext.right.shift, gy, ext.right.dy, 0);
    const lift = cutJoinLift(carried, W, ext.right.shift, gy, byTops);
    assert.equal(ext.right.lifts.middleground, lift);
    assert.ok(lift < 0 && lift > byTops, `${lift}: the bank rises at the end, and the art lines up under the box tops' ${byTops}`);
    const plain = buildExtension(s, { available: manifest, repair: readRepair().has(MARYLPOLE) });
    assert.equal(plain.right.cut, undefined, 'unlisted, the street builds as before');
    assert.equal(plain.right.lifts.middleground, 0, 'where the slab running on decided the join');
  });

  it('the cut layer masks at its end while the end is on screen, and not mid-street', async () => {
    const { view, W } = await buildFake(MARYLPOLE, true);
    const mg = layer(view, 'middleground');
    const clip = mg.extEndClip;
    assert.ok(clip, 'the layer has an end clip');
    assert.equal(clip.parent, mg, 'a child of the layer, moving with it');
    assert.equal(clip.endX, W, 'at the street\'s end');
    assert.equal(clip.edgeClip, true, 'which bakes, art boxes and strips pass by');
    view.updateParallax(W - VP_W + 300, 0, VP_W, VP_H);
    assert.equal(mg.mask, clip, 'at the end: clipped there');
    assert.equal(clip.visible, true);
    view.updateParallax(0, 0, VP_W, VP_H);
    assert.equal(mg.mask, null, 'at the left end: unmasked, as before');
    assert.equal(clip.visible, false, 'and the clip draws nothing');
    view.updateParallax(W - VP_W, 0, VP_W, VP_H);
    assert.equal(mg.mask, clip, 'the end just on screen');
    for (const lc of view.layerContainers.filter((c) => c.label !== 'middleground' && !c.extOf)) assert.equal(lc.extEndClip, undefined, `${lc.label} is not cut`);
  });

  it('an uncut street draws as before (no clip anywhere), with an extension or without', async () => {
    for (const [tsid, withExt] of [[JONNA, true], [MARYLPOLE, false]]) {
      const { view, W } = await buildFake(tsid, withExt, new Set());
      assert.ok(view.layerContainers.every((lc) => !lc.extEndClip && !lc.children.some((c) => c.label === 'street-ext-end-clip')), tsid);
      view.updateParallax(W - VP_W + 300, 0, VP_W, VP_H);
      assert.ok(view.layerContainers.every((lc) => !lc.mask || lc.mask.label === 'edge-clip'), tsid);
    }
  });

  it('Marylpole Mount Quarter ships cut, passed by the sweep at every gated screen, rail included', () => {
    assert.deepEqual(Object.keys(json('tools/street-ext/cut.json').streets).includes(MARYLPOLE), true);
    const shipped = json(`public/assets/street-ext/${MARYLPOLE}.json`);
    assert.deepEqual(shipped.right.cut, ['middleground']);
    assert.ok(json('public/assets/street-ext/index.json').streets[MARYLPOLE], 'in the index');
    const g = json('tools/street-ext/gate.json').streets[MARYLPOLE];
    assert.equal(g.pass, true);
    assert.ok(g.screens.rail, 'gated at the Social rail screen');
    for (const t of [SAMDOL, JONNA, EMPTY_VIA]) assert.equal(json('tools/street-ext/cut.json').streets[t], undefined);
  });

  it('the edge mirrors\' clip keeps the end clipped and hands back to it; the bakes leave it out', () => {
    const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(src, /if \(extCutsLayer\(streetExt, layer\.id\)\) lc\.extEndClip = lc\.addChild\(extEndClip\(PIXI, lw\)\);/);
    assert.match(src, /const x1 = sides\.has\('right'\) \|\| lc\.extEndClip \? lw : lw \+ EDGE_CLIP_FAR;/);
    assert.match(src, /const want = shown && lc\.visible \? clip : end;/);
    assert.match(src, /const decos = all\.filter\(\(child\) => !child\.edgeClip\);/, 'the blur bake');
    assert.match(src, /const decos = sprites\.filter\(\(child\) => .*!child\.edgeClip && !child\.decoVector\?\.ready\);/, 'the colour bake (a vector-drawn deco takes the colour as drawn, hellface1206)');
  });
});

const layer = (view, id) => view.layerContainers.find((lc) => lc.label === id);

async function buildFake(tsid, withExt, cuts = new Set([MARYLPOLE])) {
  globalThis.PIXI = fakePixi();
  const { buildStreetView } = await import('../public/js/street-render.js?v=cdbe8ea1');
  const raw = json(`public/assets/streets/${tsid}.json`);
  const s = { ...raw, gradient: null, signposts: [], layers: raw.layers.map(({ filters, ...l }) => l) };
  const streetExt = withExt ? JSON.parse(extensionFile(tsid, manifest, readRepair(), cuts)) : null;
  return { view: buildStreetView(s, globalThis.PIXI, { available: manifest, streetExt }), s, W: s.bounds.r - s.bounds.l };
}

/** The fake Pixi of tests/street-ext.test.js (no GPU: no filters, fade or mirrors). */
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
    removeChildren() {
      return this.children.splice(0);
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
