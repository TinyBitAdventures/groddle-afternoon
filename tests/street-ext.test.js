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
  STREET_EXT_FORMAT,
  STREET_EXT_W,
  extDecosFor,
  extFadeSpan,
  extLayerWidth,
  usableStreetExt,
} from '../public/js/street-ext.js?v=476c74c3';
import { OBJECT_NAME, TREE_NAME, backstopLine, buildExtension, chooseShift, decoBox, decoKind, extensionFile, fileHash, isLedge, joinLift, layerJoinLift, readGate, shipsExtension } from '../tools/street-ext/build.mjs';
import { GATE_SCREENS, GATE_SCREENS_BEFORE_RAIL, gatedScreens, verdict } from '../tools/street-ext/gate.mjs';
import { FOREIGN_MIN, STEP_OK_MAX, edgeDefects, knownFor } from '../tools/edge-sweep/score.mjs';
import { edgeMirrorGroundY } from '../public/js/street-render.js?v=19cd6a9e';
import { platformsScreen } from '../public/js/street-model.js?v=d92cdb5d';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const EXT_DIR = join(root, 'public/assets/street-ext');
const manifest = new Set(json('public/assets/decos/manifest.json'));
const listed = existsSync(join(EXT_DIR, 'index.json')) ? Object.keys(json('public/assets/street-ext/index.json').streets) : [];
/** The shipped streets and the defect classes' own streets, checked whether shipped or not. */
const checked = [...new Set([...listed, 'GLI32G3NUTD100I', 'GCR17BAC6OL11L8', 'GLI2V0UN7RD1T2J', 'GUV2SSTOU8A30RS', 'GLI1D5DO1671QPA', 'GA5PPFP86NF2FOS', 'GCR241CP4Q129I1', 'GDODG1KQLOS2GNO'])];
/** A street's extension as the builder makes it (shipped or not: the gate decides that). */
const extOf = (tsid) => JSON.parse(extensionFile(tsid, manifest));
const GRANGE = 'GLI32G3NUTD100I';
const COLDTHORP = 'GCR17BAC6OL11L8';
const HECHEY = 'GLI2V0UN7RD1T2J';
const INDRI = 'GUV2SSTOU8A30RS';
const OTHER_DROP = 'GLI1D5DO1671QPA';
const HELL_ONE = 'GA5PPFP86NF2FOS';
const TORPAN = 'GCR241CP4Q129I1';

/** The most any measured screen shows past a right end (world px): a sideways Android with the drawer open (plan section 1). */
const MOST_REACH = 455;

describe('street extension data (public/assets/street-ext)', () => {
  it('is current: the builder rebuilds every listed file byte for byte (--check)', () => {
    execFileSync(process.execPath, ['tools/street-ext/build.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  });

  it('makes each street\'s file its own street at this format', () => {
    for (const tsid of checked) {
      const ext = extOf(tsid);
      assert.equal(ext.v, STREET_EXT_FORMAT);
      assert.equal(ext.tsid, tsid);
      assert.match(ext.street, /^[0-9a-f]{8}$/, 'carries the street file it was made from');
      assert.ok(ext.right.w >= MOST_REACH, `${tsid}: ${ext.right.w} px covers every measured screen`);
    }
  });

  /** Hand ends that carry a sprite the name rules call a thing, on purpose: street, sprite, why. */
  const HAND_THINGS = {
    // Lane ext9: Penumbra's floor and ledge are the newxp black cover itself, not a shade at the end.
    GIFM2QAIQ1C31JV: new Set(['newxpblack_blackcover_01a']),
    // Lane edgepass: Balbemo Ghee's far cave layers lay penaltybox_roof flat as rock bands; copied as bands, no roof stands.
    GA510OD56BH2CBJ: new Set(['penaltybox_roof']),
    // #2101: Apt Tree Basement's room stops at its side wall; past it one plain black cover, which the street itself hasn't.
    GA9QE7H9V4F345H: new Set(['newxpblack_blackcover_01a']),
  };

  it('holds only decos of the street\'s own art, never a platform, wall, ladder, box or signpost', () => {
    for (const tsid of checked) {
      const ext = extOf(tsid);
      // `cut` (END CUT, #940): the walking layers whose own art is clipped at the end, on cut.json's streets only.
      assert.ok(!('cut' in ext.right) || Array.isArray(ext.right.cut), `${tsid}: cut is a list of layers`);
      assert.deepEqual(Object.keys(ext.right).filter((k) => k !== 'cut').sort(), ['backstop', 'dy', 'fade', 'flags', 'groundTop', 'layers', 'lifts', 'shift', 'w'], `${tsid}: an extension is decos, its lifts, its backstop line, its fade and its cut layers only`);
      if ('cut' in ext.right) for (const id of ext.right.cut) assert.ok(ext.right.layers[id] || ext.right.lifts[id] !== undefined, `${tsid}: cuts its own layer ${id}`);
      const street = json(`public/assets/streets/${tsid}.json`);
      for (const [layerId, decos] of Object.entries(ext.right.layers)) {
        const layer = street.layers.find((l) => l.id === layerId);
        assert.ok(layer, `${tsid}: ${layerId} is one of the street's own layers`);
        const own = new Set((layer.decos || []).map((d) => d.sprite));
        for (const d of decos) {
          assert.deepEqual(Object.keys(d).filter((k) => !['sprite', 'x', 'y', 'w', 'h', 'z', 'r', 'flip'].includes(k)), [], `${tsid} ${d.sprite}: deco fields only`);
          assert.ok(manifest.has(d.sprite), `${tsid}: ${d.sprite} has art`);
          assert.ok(own.has(d.sprite) || (ext.made === 'hand' && HAND_THINGS[tsid]?.has(d.sprite)), `${tsid}: ${d.sprite} comes from the same layer`);
        }
      }
    }
  });

  it('never copies a building, sign or other thing, nor a tree on a walking layer: nothing stands twice', () => {
    for (const tsid of checked) {
      const ext = extOf(tsid);
      const street = json(`public/assets/streets/${tsid}.json`);
      const mz = street.layers.findIndex((l) => l.id === 'middleground');
      for (const [layerId, decos] of Object.entries(ext.right.layers)) {
        const li = street.layers.findIndex((l) => l.id === layerId);
        const far = (street.layers[li].z ?? li) < (street.layers[mz].z ?? mz);
        for (const d of decos) {
          const allowed = ext.made === 'hand' && HAND_THINGS[tsid]?.has(d.sprite);
          assert.ok(allowed || !OBJECT_NAME.test(d.sprite), `${tsid}: ${d.sprite} is a thing`);
          if (!far) assert.ok(!TREE_NAME.test(d.sprite), `${tsid} ${layerId}: ${d.sprite} is a tree on a walking layer`);
        }
      }
    }
  });

  it('places every copy so it reaches past the end, and none past the extension (EXT_CLIP hides what reaches back)', () => {
    for (const tsid of checked) {
      const ext = extOf(tsid);
      const street = json(`public/assets/streets/${tsid}.json`);
      const W = street.bounds.r - street.bounds.l;
      for (const [layerId, decos] of Object.entries(ext.right.layers)) {
        const mg = layerId === 'middleground';
        const lw = mg ? W : street.layers.find((l) => l.id === layerId).w;
        const reach = extLayerWidth(lw, W, ext.right.w);
        for (const d of decos) {
          const b = decoBox(d, { x: mg ? d.x - street.bounds.l : d.x, y: d.y });
          assert.ok(b.x1 > lw, `${tsid} ${layerId} ${d.sprite} reaches past ${lw}`);
          assert.ok(b.x0 < lw + reach, `${tsid} ${layerId} ${d.sprite} starts within ${lw + reach}`);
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

  it('carries nothing past the end of a room with no sky of its own (Gregarious Towers)', () => {
    const street = json('public/assets/streets/GA5134UPLRU29OH.json');
    assert.equal(street.gradient, undefined, 'drawn over the game\'s default sky');
    const ext = buildExtension(street, { available: manifest });
    assert.deepEqual(ext.right.layers, {});
    assert.deepEqual(ext.right.flags, ['no-sky', 'fade-only']);
  });

  it('carries Gregarious Grange\'s ground on past its end, with no trees', () => {
    const street = json(`public/assets/streets/${GRANGE}.json`);
    const ext = buildExtension(street, { available: manifest });
    const mg = ext.right.layers.middleground || [];
    assert.ok(mg.filter((d) => /evenground/.test(d.sprite)).length >= 3, 'the meadow\'s ground pieces carry on');
    assert.ok(!mg.some((d) => TREE_NAME.test(d.sprite)), 'no tree is copied');
    assert.deepEqual(ext.right.flags, []);
  });

  it('copies the end window at least MIN_SHIFT on, keeping its own arrangement (no level step at the joint: Hechey Track, ext2 defect 1)', () => {
    const street = json(`public/assets/streets/${HECHEY}.json`);
    const ext = buildExtension(street, { available: manifest });
    assert.ok(ext.right.shift >= 600, `${ext.right.shift}`);
    // Every copy is one of the layer's own pieces moved by the shift and the lift: the rows keep
    // their own spacing, turn and stacking, so no copied row meets the end at another height.
    const own = street.layers.find((l) => l.id === 'middleground').decos;
    const lift = ext.right.lifts.middleground;
    for (const d of ext.right.layers.middleground) {
      assert.ok(own.some((o) => o.sprite === d.sprite && o.x + ext.right.shift === d.x && (o.y + lift === d.y || o.y === d.y) && (o.r || 0) === (d.r || 0)), `${d.sprite} at ${d.x},${d.y} is a moved piece`);
    }
  });

  it('lines the copy\'s lip and soil band up with the end\'s at the join (Hechey Track at 1920, main\'s review 2026-12-03)', () => {
    const street = json(`public/assets/streets/${HECHEY}.json`);
    const ext = extOf(HECHEY);
    const W = street.bounds.r - street.bounds.l;
    const H = street.bounds.b - street.bounds.t;
    const gy = edgeMirrorGroundY(platformsScreen(street), 'right', H);
    const join = [];
    for (const l of street.layers) {
      const mg = l.id === 'middleground';
      if (!mg && l.w !== W) continue;
      const off = mg ? 0 : H - l.h;
      for (const d of l.decos || []) {
        const b = decoBox(d, mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
        join.push({ box: { x0: b.x0, x1: b.x1, y0: b.y0 + off, y1: b.y1 + off } });
      }
    }
    const j = joinLift(join, W, ext.right.shift, gy);
    assert.ok(Math.abs(j.dy - ext.right.dy) <= 2, `lifted ${ext.right.dy}, the edges line up at ${j.dy}`);
    assert.ok(j.off <= 8, `the edges either side of the join stay ${j.off.toFixed(1)} px apart`);
    // Each walking layer meets its own top edge: the soil band (middleplus, in front of the grass) by its own lift.
    assert.ok(ext.right.lifts.middleplus <= -50 && Math.abs(ext.right.lifts.middleground) <= 12, JSON.stringify(ext.right.lifts));
    const strip = [{ box: { x0: 4000, x1: 6100, y0: 840, y1: 1000 } }, { box: { x0: 4800, x1: 5300, y0: 900, y1: 1000 } }];
    assert.equal(layerJoinLift(strip, 6000, 800, 820, 0), 0, 'the top piece runs on past the end: met where it stops');
    const flat = [{ box: { x0: 0, x1: 2000, y0: 500, y1: 520 } }, { box: { x0: 0, x1: 2000, y0: 600, y1: 900 } }];
    assert.deepEqual(joinLift(flat, 2000, 800, 520), { dy: 0, off: 0 }, 'level ground: no lift');
  });

  it('lifts the copy with the walk line on a sloping end (ext2 defect 6: rows follow the slope)', () => {
    const plats = [{ x1: 0, y1: 1100, x2: 2000, y2: 900 }];
    const ground = [];
    for (let x = 0; x < 2000; x += 100) {
      const y = 1100 - x / 10;
      ground.push({ box: { x0: x - 100, x1: x + 100, y0: y - 40, y1: y + 20 } });
    }
    const { shift, dy } = chooseShift({ W: 2000, gy: 900, plats, ground });
    assert.ok(Math.abs(dy + shift / 10) <= 12, `lifted ${dy} over a shift of ${shift}: the slope's own rise`);
  });

  it('carries a far layer that ends with the street (Indri Slope\'s kelp bed, ext2 defect 2)', () => {
    const ext = extOf(INDRI);
    assert.ok((ext.right.layers.T_1348180725903 || []).some((d) => d.sprite === 'grass_transparent'), 'the kelp carries on');
    assert.equal(decoKind({ sprite: 'grass_transparent', w: 161, h: 227 }, { far: true, repeats: 5 }), 'carry');
    assert.equal(decoKind({ sprite: 'tree_coniferous_fg_1', w: 495, h: 1091 }, { far: true, repeats: 3 }), 'carry', 'a far wood of one fir is a pattern');
    assert.equal(decoKind({ sprite: 'tree_coniferous_fg_1', w: 495, h: 1091 }, { far: false, repeats: 9 }), 'object', 'never a tree on a walking layer');
    assert.equal(decoKind({ sprite: 'cliff_big', w: 900, h: 1200 }, { far: false, repeats: 1 }), 'object', 'a landmark standing once');
  });

  it('keeps a bottom rim the end shares at its own depth, and lifts the rest with the ground (The Other Drop, Hechey Track: ext2 defects 1 and 3)', () => {
    for (const [tsid, layerId] of [[OTHER_DROP, 'middleground'], [HECHEY, 'middleplus']]) {
      const street = json(`public/assets/streets/${tsid}.json`);
      const ext = extOf(tsid);
      const lift = ext.right.lifts[layerId];
      assert.ok(lift < 0, `${tsid} ${layerId}: the end rises, so the copy is lifted`);
      const layer = street.layers.find((l) => l.id === layerId);
      const mg = layerId === 'middleground';
      const at = (d) => (mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
      const lw = mg ? street.bounds.r - street.bounds.l : layer.w;
      const lh = mg ? street.bounds.b - street.bounds.t : layer.h;
      const endRims = layer.decos.map((d) => ({ d, b: decoBox(d, at(d)) })).filter((e) => e.b.y1 >= lh - 2 && e.b.x1 > lw - 300 && e.b.x0 < lw);
      let rims = 0;
      let lifted = 0;
      for (const d of ext.right.layers[layerId].filter((c) => c.z % 1 === 0)) {
        const src = layer.decos.find((o) => o.sprite === d.sprite && o.x + ext.right.shift === d.x && (o.y === d.y || o.y + lift === d.y));
        assert.ok(src, `${tsid} ${d.sprite} is a moved piece`);
        const sb = decoBox(src, at(src));
        const rim = sb.y1 >= lh - 2 && endRims.some((e) => e.d.sprite === src.sprite && Math.abs(e.b.y1 - sb.y1) <= 12);
        assert.equal(d.y, rim ? src.y : src.y + lift, `${tsid} ${d.sprite}: ${rim ? 'a rim stays' : 'lifted with the ground'}`);
        if (rim) rims += 1;
        else lifted += 1;
      }
      assert.ok(lifted > 0, `${tsid}: the ground lifts`);
      if (tsid === OTHER_DROP) assert.ok(rims > 0, 'The Other Drop keeps its bottom rim');
    }
  });

  it('copies only at heights the end itself fills, and never a ledge (no floating pieces: The Other Drop, Torpan Cleft)', () => {
    const street = json(`public/assets/streets/${OTHER_DROP}.json`);
    const ext = extOf(OTHER_DROP);
    // Its walkable ledges far over the end's snow (cave_gr_platform_1 at the street's 1419) stay in the street.
    const H = street.bounds.b - street.bounds.t;
    assert.ok(!ext.right.layers.middleground.some((d) => d.sprite === 'cave_gr_platform_1'), 'the upper ledges stay in the street');
    assert.ok(H > 3000);
    const plats = [{ x1: 0, y1: 500, x2: 1000, y2: 500 }, { x1: 300, y1: 300, x2: 700, y2: 300 }];
    assert.equal(isLedge(plats, { x0: 350, x1: 650, y0: 305, y1: 360 }, 500), true, 'a piece on the upper platform');
    assert.equal(isLedge(plats, { x0: 100, x1: 300, y0: 495, y1: 560 }, 500), false, 'the walk line\'s own ground');
    assert.ok(street && Array.isArray(extOf(TORPAN).right.backstop));
  });

  it('stores a backstop line under the ground past the end (Hell One\'s red sky, Coldthorp Lam\'s cave, ext2 defect 4)', () => {
    for (const tsid of [HELL_ONE, COLDTHORP]) {
      const { right } = extOf(tsid);
      assert.equal(right.backstop.length, right.w / 40 + 1);
      const street = json(`public/assets/streets/${tsid}.json`);
      const H = street.bounds.b - street.bounds.t;
      assert.ok(right.backstop.every((y) => y > 0 && y < H), `${tsid}: under the street's top, over its bottom`);
    }
    const boxes = [{ x0: 900, x1: 1100, y0: 500, y1: 800 }, { x0: 1180, x1: 1600, y0: 520, y1: 800 }];
    const line = backstopLine(boxes, 1000, 480, 790, 600);
    assert.ok(line.every((y) => y <= 544 + 1), `a gap between pieces is filled over: ${line}`);
  });

  it('sizes a layer wider than its street for how much faster it slides', () => {
    assert.equal(extLayerWidth(6000, 6000), STREET_EXT_W);
    const front = extLayerWidth(6500, 6000);
    assert.ok(front > STREET_EXT_W && front <= 2 * STREET_EXT_W, `${front}`);
    assert.ok(extLayerWidth(5500, 6000) < STREET_EXT_W);
  });
});

describe('drawing it (street-render buildStreetView)', () => {
  it('draws every stored deco in its layer\'s extension, clipped at the layer\'s end, with no column strip (ext2 defect 5)', async () => {
    const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(src, /extDecosFor\(streetExt, layer\.id\)/, 'each layer adds its stored decos');
    assert.match(src, /if \(extLayers === true \|\| extLayers\?\.has\?\.\(lc\.label\)\) widths\.right = 0;/, 'no right strip with an extension');
    assert.match(src, /\{ extLayers: streetExt \? true : null \}/, 'on every layer');
    const ext = extOf(GRANGE);
    const n = Object.values(ext.right.layers).reduce((s, l) => s + l.length, 0);
    const { view } = await buildFake(GRANGE, ext);
    assert.equal(view.streetExt.drawn, n, 'every extension deco is drawn');
    const holder = view.children.find((c) => c.label === 'street-ext-middleground');
    assert.ok(holder && holder.mask && holder.mask.label === 'street-ext-clip', 'the middleground\'s copies sit behind a clip');
    assert.ok(holder.zIndex < view.children.find((c) => c.label === 'middleground').zIndex, 'behind the layer\'s own art');
    assert.ok(view.streetExt.backstop, 'the backstop is drawn');
    const backstop = view.children.find((c) => c.label === 'street-ext-backstop');
    assert.ok(backstop.zIndex < Math.min(...view.children.filter((c) => c.skirtLayer).map((c) => c.zIndex)), 'behind every layer');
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

/** buildStreetView over the fake Pixi tests/missing-decos-gap.test.js uses (no GPU: no filters, fade or mirrors). */
async function buildFake(tsid, streetExt) {
  globalThis.PIXI = fakePixi();
  const { buildStreetView } = await import('../public/js/street-render.js?v=19cd6a9e');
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

describe('the gate (Austin 2026-12-03, v0.92.0: only extensions that passed the edge check ship)', () => {
  const gate = readGate();
  it('lists only streets whose swept file passed at all four screens (five with the rail), with nothing new past the end', () => {
    const known = json('tools/edge-sweep/known.json');
    for (const tsid of listed) {
      const g = gate.streets[tsid];
      assert.ok(g && g.pass, `${tsid}: shipped without a pass`);
      assert.equal(g.file, fileHash(readFileSync(join(EXT_DIR, `${tsid}.json`), 'utf8')), `${tsid}: shipped file is not the one swept`);
      // RAIL (v0.94; rail-1440, #1114): a record is gated on each later screen its root swept; one from before stands on the four.
      for (const sc of gatedScreens((s) => s in g.screens)) {
        const r = g.screens[sc];
        assert.ok(r && !r.missing, `${tsid}: not swept at ${sc}`);
        // SMALL STEP, OLD COMPANY (lane ext6): a small step the gate let by is marked smallStep.
        const allowed = new Set([...r.before, ...(knownFor(known, sc)[tsid] || []), ...(r.smallStep ? ['seam'] : [])]);
        assert.deepEqual(r.after.filter((c) => !allowed.has(c)), [], `${tsid} at ${sc}`);
      }
    }
  });

  it('ships a street only with the bytes the sweep passed, never a fade-only one', () => {
    const text = extensionFile(GRANGE, manifest);
    const pass = { streets: { [GRANGE]: { pass: true, file: fileHash(text) } } };
    assert.equal(shipsExtension(pass, GRANGE, text), true);
    assert.equal(shipsExtension(pass, GRANGE, text.replace('"v":1', '"v":1 ')), false, 'other bytes need the sweep again');
    assert.equal(shipsExtension({ streets: { [GRANGE]: { pass: false, file: fileHash(text) } } }, GRANGE, text), false);
    assert.equal(shipsExtension({ streets: {} }, GRANGE, text), false, 'not swept: the v0.91.0 edge');
    const fade = extensionFile('GM4109NI2R640', manifest);
    assert.equal(shipsExtension({ streets: { GM4109NI2R640: { pass: true, file: fileHash(fade) } } }, 'GM4109NI2R640', fade), false);
  });

  it('passes a street only with every screen swept both ways and no class it did not have before', () => {
    const rec = (classes) => ({ score: { rows: 100, streaks: classes.includes('streaks') ? 40 : 0, flat: classes.includes('flat') ? 40 : 0, seam: classes.includes('seam') ? 80 : 0, doubles: classes.includes('doubles') ? 5 : 0, bare: classes.includes('bare') ? 40 : 0 } });
    const all = (before, after) => Object.fromEntries(GATE_SCREENS.map((sc) => [sc, { before: rec(before), after: rec(after) }]));
    assert.equal(verdict(all(['streaks'], [])).pass, true, 'a defect gone');
    assert.equal(verdict(all(['flat'], ['flat'])).pass, true, 'one it already had');
    const v = verdict(all([], ['seam']));
    assert.equal(v.pass, false);
    assert.deepEqual(v.fails, GATE_SCREENS.map((sc) => `${sc}:seam`));
    assert.equal(verdict(all([], ['seam']), { streets: { X: ['seam'] } }, 'X').pass, true, 'a reviewed end (known.json)');
    const missing = all([], []);
    delete missing.phone;
    assert.equal(verdict(missing).pass, false, 'every screen or none');
    // Colours past the end the street never had (Gregarious Towers' outdoor sky, Footlands Heath's slab).
    const tinted = all([], []);
    tinted.austin.after = { ...tinted.austin.after, foreign: FOREIGN_MIN };
    assert.deepEqual(verdict(tinted).fails, ['austin:foreign']);
    tinted.austin.after.foreign = FOREIGN_MIN / 2;
    assert.equal(verdict(tinted).pass, true, 'a few new pixels are no class');
  });

  it('sweeps party spaces, rides, hall rooms, shaded ends and streets with a teleporter at the end (lane ext7)', () => {
    // A party space sends anyone without a party back, and a walk-in teleporter at the end took the
    // avatar to another street: the sweep waited for a camera that never came (21 never checked).
    const src = readFileSync(join(root, 'tools/edge-sweep/sweep.mjs'), 'utf8');
    assert.match(src, /partydemo=\$\{party\.id\}/);
    assert.match(src, /STAND_BACK = Object\.freeze\(\[30, 180, 330\]\)/);
    assert.match(src, /if \(now && now !== t\) return 'gone';/);
    // The subway car (a ride bought by its demo), the held-back hall rooms (&halls=1), and an END SHADE
    // street (#914: no edge mirror, the shade alone) settle too.
    assert.match(src, /subwaydemo=1&subwayautoplay=ride&subwayhold=1/);
    assert.match(src, /hallHeld\(st\.tsid\) \? '&halls=1' : ''/);
    assert.match(src, /window\.groddleQA\?\.endShade\?\.\(\)/);
  });

  it('scores the street without the avatar (lane ext8: its edge on the end column read as a seam)', () => {
    // Clavatus Stippe and Jeban Journey failed on seam rows that ran beside the avatar alone.
    const src = readFileSync(join(root, 'tools/edge-sweep/sweep.mjs'), 'utf8');
    assert.match(src, /'onGround' in k && 'vx' in k && k\.x === me\.x && k\.y === me\.y/);
    assert.ok(src.indexOf('edgeSweepNoAvatar?.(true)') < src.indexOf("const png = (await tab.screenshot())"), 'hidden before the scored picture');
    assert.ok(src.indexOf("path: join(out, 'ends'") < src.indexOf('edgeSweepNoAvatar(false)'), "the end's picture is the scored one");
    assert.match(src, /noAvatar \? \{ noAvatar: true \} : \{\}/);
  });

  it('gates the Social rail screen (#993: a dark block past the end showed only with the drawer as its rail)', () => {
    assert.ok(GATE_SCREENS.includes('rail'));
    // The sweep's preset (tools/edge-sweep/sweep.mjs runs a sweep when imported: read as text).
    assert.match(readFileSync(join(root, 'tools/edge-sweep/sweep.mjs'), 'utf8'), /rail: \{ viewport: \{ width: 1912, height: 914 \}, deviceScaleFactor: 1\.7, zoom: 0, drawer: 'rail' \}/);
    const rec = (classes) => ({ score: { rows: 100, streaks: 0, flat: classes.includes('flat') ? 40 : 0, seam: 0, doubles: 0, bare: 0 } });
    const per = Object.fromEntries(GATE_SCREENS.map((sc) => [sc, { before: rec([]), after: rec([]) }]));
    per.rail.after = rec(['flat']);
    assert.deepEqual(verdict(per).fails, ['rail:flat'], 'new at the rail alone fails');
    assert.equal(verdict(per, {}, '', GATE_SCREENS_BEFORE_RAIL).pass, true, 'a root swept before the rail stands on the four');
    delete per.rail;
    assert.equal(verdict(per).pass, false, 'a root with the rail needs every street swept at it');
  });

  it('gates a laptop rail screen too (#1114: Seeyam Far\'s seam showed at 1440 x 900 and 1687 x 967 with the drawer as its rail)', () => {
    assert.ok(GATE_SCREENS.includes('rail-1440'));
    assert.match(readFileSync(join(root, 'tools/edge-sweep/sweep.mjs'), 'utf8'), /'rail-1440': \{ viewport: \{ width: 1440, height: 900 \}, deviceScaleFactor: 2, zoom: 0, drawer: 'rail' \}/);
    const rec = (classes) => ({ score: { rows: 100, streaks: 0, flat: 0, seam: classes.includes('seam') ? 70 : 0, step: 0, doubles: 0, bare: 0 } });
    const per = Object.fromEntries(GATE_SCREENS.map((sc) => [sc, { before: rec([]), after: rec([]) }]));
    per['rail-1440'].after = rec(['seam']);
    assert.deepEqual(verdict(per).fails, ['rail-1440:seam'], 'new at the laptop rail alone fails');
    assert.deepEqual(gatedScreens((sc) => sc === 'rail'), [...GATE_SCREENS_BEFORE_RAIL, 'rail'], 'a root swept before it stands on the screens it had');
    assert.deepEqual(gatedScreens(() => true), [...GATE_SCREENS]);
  });

  it('passes a small step beside a class the old edge already had (lane ext6: Brinlow Vale, Welldale)', () => {
    // fhd-wide: the old edge's flat band (24 rows) stood before and after; the extension added an 8 px step.
    const flat = { rows: 475, streaks: 0, flat: 24, seam: 6, step: 0, steps: 0, doubles: 0, bare: 27 };
    const per = Object.fromEntries(GATE_SCREENS.map((sc) => [sc, { before: { score: flat }, after: { score: flat } }]));
    per['fhd-wide'].after = { score: { ...flat, step: 8, steps: 1 } };
    assert.deepEqual(edgeDefects(per['fhd-wide'].after.score), ['flat', 'seam', 'bare'], 'score.mjs alone: a seam, as the end is not clean');
    assert.equal(verdict(per).pass, true);
    assert.equal(verdict(per).screens['fhd-wide'].smallStep, true, 'the record says why the seam went by');
    per['fhd-wide'].after = { score: { ...flat, step: STEP_OK_MAX + 1, steps: 1 } };
    assert.deepEqual(verdict(per).fails, ['fhd-wide:seam'], 'a bigger step is still a seam');
    per['fhd-wide'].after = { score: { ...flat, seam: 60, step: 8, steps: 1 } };
    assert.deepEqual(verdict(per).fails, ['fhd-wide:seam'], 'so is a hard edge run');
    per['fhd-wide'].before = { score: { ...flat, flat: 0 } };
    per['fhd-wide'].after = { score: { ...flat, step: 8, steps: 1 } };
    assert.deepEqual(verdict(per).fails, ['fhd-wide:flat', 'fhd-wide:seam'], 'a class new with it keeps the step a seam');
  });
});

// A file left in the folder for a street no longer listed fails --check; the folder holds only listed ones.
describe('the folder', () => {
  it('holds the index and one file per listed street', () => {
    const files = readdirSync(EXT_DIR).filter((f) => f.endsWith('.json')).sort();
    assert.deepEqual(files, ['index.json', ...listed.map((t) => `${t}.json`)].sort());
  });
});
