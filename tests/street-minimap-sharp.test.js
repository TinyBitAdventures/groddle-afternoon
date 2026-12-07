/**
 * SHARP MAP (Austin 2026-12-06, live on a 2x Mac at Magha Pleat, one of the rebuilt Enchanted Forest
 * hollows: "The mini map also looks a bit pixelated"). The street map's picture is no file: it is the
 * street's own layers drawn small (js/ui/street-minimap.js snapshotStreetView). It was drawn onto a
 * canvas of the card's size x 2 whatever the screen, in one pass that shrank the whole street 3x to
 * 30x with no mipmaps. Now the canvas follows the screen's density (picturePixels) and the street is
 * drawn larger and shrunk by halves (snapshotScale, downsampleCanvas).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  PICTURE_MAX_SIDE,
  SNAP_MAX_SIDE,
  SNAP_PIXEL_BUDGET,
  createStreetMinimap,
  downsampleCanvas,
  mapGeometry,
  pictureDensity,
  picturePixels,
  snapshotScale,
  snapshotStreetView,
} from '../public/js/ui/street-minimap.js?fresh=street-minimap-sharp';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const streetsDir = join(root, 'public/assets/streets');
const STREETS = readdirSync(streetsDir)
  .filter((f) => /^[GL][A-Z0-9]+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(streetsDir, f), 'utf8')))
  .filter((s) => s && s.bounds);
/** The three rebuilt Enchanted Forest hollows (Magha Pleat is GUVNMB7AOOS28EK). */
const HOLLOWS = ['GDODG1KQLOS2GNO', 'GDOLMQFMNOS24AJ', 'GUVNMB7AOOS28EK'];
/** Card widths in CSS px: Modern (style.css --mm-w 192), Classic at 1x (160) and a large Classic window. */
const CARD_WIDTHS = [192, 160, 400];
/** Streets whose picture may fall short, with the reason. None today: the tallest map at 400 x 3 is 7500 px. */
const LEFT_OUT = new Map();

let cardW = 192;
function fakeEl(tag = 'div') {
  const el = {
    tagName: tag.toUpperCase(), hidden: false, inert: false, dataset: {}, attrs: {}, children: [], parentElement: null,
    style: { setProperty() {} },
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); }, toggle() {} },
    sel: new Map(),
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {},
    append(...kids) { for (const k of kids) { k.parentElement = el; el.children.push(k); } },
    prepend(...kids) { el.append(...kids); },
    replaceChildren() { el.children = []; },
    remove() {}, contains: () => false, closest: () => null, focus() {},
    querySelector(s) { if (!el.sel.has(s)) el.sel.set(s, fakeEl()); return el.sel.get(s); },
    querySelectorAll: () => [],
    decode: () => Promise.resolve(),
    getBoundingClientRect: () => ({ left: 0, top: 0, right: cardW, bottom: 100, width: cardW, height: 100 }),
    get clientWidth() { return cardW; },
    set innerHTML(v) { el._html = v; },
    get innerHTML() { return el._html || ''; },
  };
  if (tag === 'canvas') {
    el.width = 300;
    el.height = 150;
    el.getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, drawImage() {} });
    el.toDataURL = () => 'data:image/png;base64,AAAA';
  }
  return el;
}
const fakeDoc = () => ({ createElement: (tag) => fakeEl(tag), documentElement: { clientWidth: 1280 }, activeElement: null });

describe('SHARP MAP: the picture is at least the expanded map x the screen density, on every street', () => {
  for (const dpr of [2, 3]) {
    it(`devicePixelRatio ${dpr}: every street, Modern and Classic widths, expanded (the whole street) and collapsed`, () => {
      const short = [];
      for (const w of CARD_WIDTHS) {
        cardW = w;
        const view = createStreetMinimap(fakeDoc(), fakeEl(), { raf: (fn) => fn(0), dpr: () => dpr });
        for (const s of STREETS) {
          if (LEFT_OUT.has(s.tsid)) continue;
          view.setStreet(s);
          const geom = mapGeometry(s, { width: w });
          const { width, height } = view.pictureSize();
          // Expanded, the card draws the whole picture at w x mapH CSS px; collapsed it shows a slice of
          // the same picture at the same scale, so the expanded check covers it.
          if (width < Math.floor(geom.w * dpr) || height < Math.floor(geom.mapH * dpr)) short.push(`${s.tsid}@${w}: ${width}x${height} < ${(geom.w * dpr).toFixed(0)}x${(geom.mapH * dpr).toFixed(0)}`);
        }
        view.destroy();
      }
      cardW = 192;
      assert.deepEqual(short.slice(0, 10), [], `${short.length} street pictures short of the drawn size x ${dpr}`);
    });
  }

  it('Magha Pleat (the report) at 2x and 3x: 384 x 768 and 576 x 1152 for its 192 x 384 card', () => {
    const magha = STREETS.find((s) => s.tsid === 'GUVNMB7AOOS28EK');
    const geom = mapGeometry(magha, { width: 192 });
    assert.deepEqual([geom.w, geom.mapH], [192, 384]);
    assert.deepEqual([picturePixels(geom, 2).width, picturePixels(geom, 2).height], [384, 768]);
    assert.deepEqual([picturePixels(geom, 3).width, picturePixels(geom, 3).height], [576, 1152]);
  });

  it('density: 2 at least (a 1x screen keeps the old picture), the screen\'s own up to 4, bounded by PICTURE_MAX_SIDE', () => {
    assert.equal(pictureDensity(1), 2);
    assert.equal(pictureDensity(undefined), 2);
    assert.equal(pictureDensity(2.5), 2.5);
    assert.equal(pictureDensity(6), 4);
    const tall = picturePixels({ w: 400, mapH: 5000 }, 3);
    assert.equal(tall.capped, true);
    assert.ok(tall.height <= PICTURE_MAX_SIDE);
  });

  it('a new screen density (a window moved to another display, a page zoom) makes the picture again', () => {
    let dpr = 2;
    const resnaps = [];
    const view = createStreetMinimap(fakeDoc(), fakeEl(), { raf: (fn) => fn(0), dpr: () => dpr, onResnap: () => resnaps.push(1) });
    view.setStreet(STREETS.find((s) => s.tsid === 'GUVNMB7AOOS28EK'));
    view.setState('shown');
    assert.equal(view.pictureSize().width, 384);
    dpr = 3;
    view.relayout();
    assert.equal(view.pictureSize().width, 576);
    assert.equal(resnaps.length, 1);
    view.destroy();
  });
});

describe('SHARP MAP: the street is drawn larger, then shrunk by halves', () => {
  it('snapshotScale: up to 4x, never finer than the street\'s own px, within the pixel budget and side', () => {
    assert.equal(snapshotScale({ width: 384, height: 64 }, { W: 6000, H: 1000 }), 4, 'Hechey Track');
    assert.ok(Math.abs(snapshotScale({ width: 384, height: 768 }, { W: 1125, H: 2250 }) - 1125 / 384) < 1e-9, 'Magha Pleat: the street\'s own px');
    assert.equal(snapshotScale({ width: 300, height: 300 }, { W: 300, H: 300 }), 1, 'nothing to gain');
    for (const s of STREETS) {
      const geom = mapGeometry(s, { width: 192 });
      for (const dpr of [2, 3]) {
        const size = picturePixels(geom, dpr);
        const k = snapshotScale(size, geom);
        const dw = Math.round(size.width * k);
        const dh = Math.round(size.height * k);
        assert.ok(k >= 1 && dw * dh <= SNAP_PIXEL_BUDGET * 1.01 && Math.max(dw, dh) <= SNAP_MAX_SIDE + 1, `${s.tsid} @${dpr}: ${dw}x${dh}`);
      }
    }
  });

  it('downsampleCanvas halves until under twice the target, then one smooth step; the large canvas is freed', () => {
    const steps = [];
    const doc = { createElement: () => {
      const c = { width: 0, height: 0, getContext: () => ({ drawImage: (src, x, y, w, h) => steps.push(`${src.width}x${src.height}->${w}x${h}`) }) };
      return c;
    } };
    const src = { width: 1536, height: 256 };
    const out = downsampleCanvas(src, 384, 64, doc);
    assert.deepEqual([out.width, out.height], [384, 64]);
    assert.deepEqual(steps, ['1536x256->768x128', '768x128->384x64']);
    assert.deepEqual([src.width, src.height], [0, 0], 'freed');
    steps.length = 0;
    const odd = downsampleCanvas({ width: 1125, height: 2250 }, 384, 768, doc);
    assert.deepEqual([odd.width, odd.height], [384, 768]);
    assert.deepEqual(steps, ['1125x2250->563x1125', '563x1125->384x768']);
    const same = { width: 10, height: 10 };
    assert.equal(downsampleCanvas(same, 10, 10, doc), same);
  });

  it('snapshotStreetView with supersample draws at the larger size and returns the picture\'s size', () => {
    let drawn = null;
    const view = { worldW: 1125, sourceWorldH: 2250, children: [], updateParallax() {} };
    const PIXI = { RenderTexture: { create: (o) => ({ ...o, destroy() {} }) }, Matrix: class { scale(a, d) { this.a = a; this.d = d; return this; } } };
    const big = { width: 0, height: 0 };
    const renderer = {
      render: ({ transform }) => (drawn = transform),
      extract: { canvas: (rt) => Object.assign(big, { width: drawn ? Math.round(1125 * drawn.a) : 0, height: Math.round(2250 * drawn.d) }) },
    };
    const doc = globalThis.document;
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4).fill(255) }) }) }) };
    try {
      const out = snapshotStreetView(PIXI, renderer, view, { width: 384, height: 768 }, { W: 1125, H: 2250, supersample: 1125 / 384 });
      assert.ok(Math.abs(drawn.a - 1) < 0.01, 'drawn at the street\'s own px');
      assert.deepEqual([out?.width, out?.height], [384, 768]);
    } finally {
      globalThis.document = doc;
    }
  });

  it('the feature asks for the larger drawing on every snapshot', () => {
    const feat = read('public/js/features/street-minimap-feature.js');
    assert.match(feat, /supersample: snapshotScale\(size, \{ W: geom\?\.W, H: geom\?\.H \}\)/);
  });
});

describe('SHARP MAP: the rebuilt Enchanted Forest hollows take the same picture as every street', () => {
  it('each is an ordinary street file (bounds and layers the street renderer draws), with no picture file or map case of its own', () => {
    const feat = read('public/js/features/street-minimap-feature.js');
    const viewSrc = read('public/js/ui/street-minimap.js');
    for (const tsid of HOLLOWS) {
      const s = STREETS.find((x) => x.tsid === tsid);
      assert.ok(s, tsid);
      assert.ok(Array.isArray(s.layers) && s.layers.some((l) => l.name === 'middleground'), `${tsid} has its layers`);
      assert.ok(!feat.includes(tsid) && !viewSrc.includes(tsid), `${tsid} has no case of its own in the map`);
    }
  });
});
