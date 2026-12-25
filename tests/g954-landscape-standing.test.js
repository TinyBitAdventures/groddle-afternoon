/**
 * G954 (#471): on a phone held upright the home street's trees floated with their roots in the
 * air (Bonzai), rocks hovered over a pale band, and the Change Style tiles showed the same.
 *
 * Two causes. The street: the style recipes stand each layer's trees, hills and cliffs up to
 * ~130 px behind the field's back edge and drew nothing under them, so sky showed between their
 * feet and the field at every view size (an upright phone frames the most of it). Each layer now
 * has the ground its pieces stand on (homes-feature.js layerGround). The tiles: the pieces were
 * placed in pixels for a 64 px tile while the field and bands were percent, and a phone's tile is
 * 52 px (stylePreviewLayout now places everything in percent).
 *
 * This draws every built street style and back-yard look with the real drawLandscape on a fake
 * Pixi and checks that every standing piece has ground or field under its feet, that no layer's
 * height depends on the view (an upright and a sideways phone, a desktop), and lays out every
 * style's tile at phone and desktop heights.
 * Lanes yardsky and raisedfoot (Austin 2026-12-13): a picture's base can stand over its bottom edge (a slanted or
 * rounded underside, empty rows under a trunk), so every recipe piece's base is measured on its drawn art and must
 * stand on ground (homes-feature.js ART_BASE_LIFT raises the layer's ground to it).
 * Run: node --test tests/g954-landscape-standing.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { EXTERIOR_STYLES, INTERIOR_STYLES, streetLook, yardLook } from '../public/js/home-styles.js?v=7a8a172f';
import { ART_BASE_LIFT, BACK_YARD_GROUND_Y, STREET_GROUND_Y, drawLandscape, landscapeGeometry, layerGround, stylePreviewLayout } from '../public/js/features/homes-feature.js?v=282168a6';
import { readImage } from '../tools/builder/art-image.mjs';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

/** A fake Graphics that keeps its rectangles' boxes. */
class RectGraphics extends Display {
  constructor() {
    super();
    this.boxes = [];
  }
  rect(x, y, w, h) {
    this.boxes.push({ x, y, w, h });
    return this;
  }
  fill() {
    return this;
  }
}
const rectPixi = new Proxy({ Graphics: RectGraphics }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
const engine = { PIXI: rectPixi, renderer: null };

const SKY = /cloud|moon|haze|flying_platform|light_sha|light_spot|fireflies|treetop|ripple/i;
const OLD_GROUND = 620;
/** Views: an Android phone upright (#471) and sideways, an iPhone upright and sideways, a desktop. */
const VIEWS = [[384, 644], [644, 384], [402, 812], [812, 402], [1280, 800]];

function looks() {
  return [
    ...EXTERIOR_STYLES.filter((r) => r.built).map((r) => ({ key: r.key, look: streetLook(r.key), groundY: STREET_GROUND_Y })),
    ...INTERIOR_STYLES.filter((r) => r.built).map((r) => ({ key: `yard:${r.key}`, look: yardLook(r.key), groundY: BACK_YARD_GROUND_Y })),
  ];
}

function draw({ key, look, groundY }) {
  const root = new rectPixi.Container();
  const land = drawLandscape(engine, root, look, key, { width: 2400, groundY, lift: groundY - OLD_GROUND });
  return { root, land };
}

/** Each standing piece of each parallax layer whose feet show sky: [] when every one stands. */
function floating({ key, look, groundY }, root) {
  const { fieldTop } = landscapeGeometry(look, groundY);
  const layers = root.children.filter((c) => Number.isFinite(c.parallaxF) && c.zIndex > -99);
  const out = [];
  look.layers.forEach((layer, li) => {
    const lc = layers[li];
    const ground = lc.children.filter((c) => Array.isArray(c.homeLayoutFills) && c.boxes?.length).flatMap((g) => g.boxes);
    for (const item of layer.items || []) {
      if (item.hang || item.flipY || SKY.test(item.s)) continue;
      // A slanted base stands its higher end over the picture's bottom (ART_BASE_LIFT): that end's feet.
      const feet = item.y - (ART_BASE_LIFT[item.s] || 0) * item.scale + (groundY - OLD_GROUND) - landscapeGeometry(look, groundY).rise;
      if (feet >= fieldTop - 0.5) continue;
      const held = ground.some((b) => b.y <= feet + 0.5 && b.y + b.h >= fieldTop);
      if (!held) out.push(`${key} layer ${li} ${item.s}: feet ${Math.round(fieldTop - feet)} px above the field, nothing under`);
    }
  });
  return out;
}

/** What a recipe row draws: itself, each of its alts (one per position) and its companion (`beside`), at its y. */
function drawnRows(item) {
  return [item, ...(item.alts || []).map((alt) => ({ ...item, ...alt })), ...(item.beside ? [{ ...item, ...item.beside, scale: item.beside.scale ?? item.scale }] : [])];
}

const bases = new Map();
/**
 * A drawn deco's base, measured on public/assets/decos/groddle/<s>.webp: each column's foot (art px from the
 * picture's bottom to its lowest opaque pixel), the lowest columns, and out from them while the foot climbs at
 * most 1 px a column (a slanted or rounded underside; a branch or canopy over the ground jumps and stops it).
 * { h, top (its higher end, ART_BASE_LIFT's value), feet (each distinct foot along it) }.
 */
function baseOf(s) {
  if (bases.has(s)) return bases.get(s);
  const img = readImage(new URL(`../public/assets/decos/groddle/${s}.webp`, import.meta.url).pathname);
  const feet = new Array(img.w).fill(-1);
  for (let x = 0; x < img.w; x++) {
    for (let y = img.h - 1; y >= 0; y--) {
      if (img.px[(y * img.w + x) * 4 + 3] > 128) {
        feet[x] = img.h - 1 - y;
        break;
      }
    }
  }
  const min = Math.min(...feet.filter((f) => f >= 0));
  const base = new Set();
  for (let x = 0; x < img.w; x++) if (feet[x] >= 0 && feet[x] <= min + 1) base.add(x);
  for (const x0 of [...base]) {
    for (const dir of [-1, 1]) {
      let x = x0;
      while (feet[x + dir] >= 0 && !base.has(x + dir) && Math.abs(feet[x + dir] - feet[x]) <= 1) {
        x += dir;
        base.add(x);
      }
    }
  }
  const along = [...new Set([...base].map((x) => feet[x]))];
  const out = { h: img.h, top: Math.max(...along), feet: along };
  bases.set(s, out);
  return out;
}

describe('home landscapes stand on their ground (G954)', () => {
  const saved = {};
  before(() => {
    saved.document = globalThis.document;
    saved.PIXI = globalThis.PIXI;
    globalThis.PIXI = rectPixi;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.PIXI = saved.PIXI;
  });

  it('#471 Bonzai: the cliffs and bonsai behind the field have ground under them', () => {
    const look = streetLook('pol_ext_bonsai_high');
    const grounds = look.layers.map((layer) => layerGround(look, layer));
    assert.ok(grounds.filter(Boolean).length >= 2, 'the far cliffs and the f 0.2 row');
    const { root } = draw({ key: 'bonsai', look, groundY: STREET_GROUND_Y });
    assert.deepEqual(floating({ key: 'bonsai', look, groundY: STREET_GROUND_Y }, root), []);
  });

  it('every street style and back-yard look: no standing piece shows sky under its feet', () => {
    const all = looks();
    assert.ok(all.length > 60);
    const bad = [];
    for (const row of all) bad.push(...floating(row, draw(row).root));
    assert.deepEqual(bad.slice(0, 12), []);
  });

  it('lanes yardsky and raisedfoot: every piece\'s measured base stands on ground, not over the sky (Austin 2026-12-13)', () => {
    // The blue mountain's left foot hung 30 px over the sky on the default street and yard (live v0.107.0); the same
    // held for 70-odd more pieces (the Kajuu rocks' tongues, the Firebog horizons' ends, the Coral and Bonzai cones,
    // trees with empty rows under the trunk). Measured on the drawn art: each recipe piece's base (its lowest columns
    // and the ground line out from them while it climbs at most 1 px a column) must stand on its own layer's ground,
    // a nearer layer's, or the field, within 2 px, wherever the camera stands (other pieces never count).
    const all = looks();
    const pieces = new Set();
    const bad = [];
    for (const row of all) {
      const { root } = draw(row);
      const { fieldTop, rise } = landscapeGeometry(row.look, row.groundY);
      const lcs = root.children.filter((c) => Number.isFinite(c.parallaxF) && c.zIndex > -99);
      // Each layer's full-width fills (its ground strip, an opaque band) as [top, bottom].
      const fills = lcs.map((lc) => lc.children.flatMap((g) => (Array.isArray(g.homeLayoutFills) ? g.homeLayoutFills : [])).filter((f) => (f[5] ?? 1) >= 0.9).map((f) => [f[1], f[1] + f[3]]));
      row.look.layers.forEach((layer, li) => {
        const spans = [...fills.slice(li).flat(), [fieldTop, Infinity]];
        const onGround = (y) => spans.some(([top, bottom]) => top <= y + 2 && bottom > y);
        for (const item of layer.items || []) {
          for (const piece of drawnRows(item)) {
            if (piece.hang || piece.flipY || SKY.test(piece.s)) continue;
            pieces.add(piece.s);
            const base = baseOf(piece.s);
            const k = (piece.h * piece.scale) / base.h;
            const y0 = piece.y + (row.groundY - OLD_GROUND) - rise;
            const over = base.feet.filter((foot) => !onGround(y0 - foot * k));
            if (over.length) bad.push(`${row.key} layer ${li} ${piece.s}: its base ${Math.max(...over)} art px up stands over the sky (ART_BASE_LIFT ${piece.s}: ${base.top})`);
          }
        }
      });
    }
    assert.ok(pieces.size > 150, `${pieces.size}`);
    assert.deepEqual(bad.slice(0, 12), []);
  });

  it('lanes yardsky and raisedfoot: each base lift is the one measured on the drawn art', () => {
    const wrong = Object.entries(ART_BASE_LIFT).filter(([s, lift]) => baseOf(s).top !== lift).map(([s, lift]) => `${s}: ${lift}, measured ${baseOf(s).top}`);
    assert.deepEqual(wrong, []);
    // Tiny Speck's mountain_blue_1 slopes from the picture's bottom up to its left foot, 72 px over the edge; on every look
    // that stands it (the default street, Heartfelt Heath, and its yard among them) the layer's ground reaches that foot.
    assert.equal(ART_BASE_LIFT.mountain_blue_1, 72);
    const looksWith = looks().filter((row) => row.look.layers.some((l) => (l.items || []).some((i) => i.s === 'mountain_blue_1' && !i.hang)));
    assert.ok(looksWith.length >= 20, `${looksWith.length}`);
    assert.ok(looksWith.some((row) => row.key === 'meadow_ext_default_high') && looksWith.some((row) => row.key === 'yard:meadows_int_default__high'));
    for (const row of looksWith) {
      for (const layer of row.look.layers) {
        for (const item of (layer.items || []).filter((i) => i.s === 'mountain_blue_1' && !i.hang)) assert.ok(layerGround(row.look, layer).y <= item.y - 72 * item.scale + 0.01, row.key);
      }
    }
  });

  it('no layer moves up or down with the view (phones upright and sideways, a desktop)', () => {
    const bad = [];
    for (const row of looks()) {
      const { root, land } = draw(row);
      const ys = () => root.children.filter((c) => Number.isFinite(c.parallaxF)).map((c) => c.y);
      const first = ys().join();
      for (const [w, h] of VIEWS) {
        land.update(300, row.groundY - h * 0.7, w, h);
        if (ys().join() !== first) bad.push(`${row.key} at ${w}x${h}`);
      }
    }
    assert.deepEqual(bad.slice(0, 12), []);
  });

  it('every style tile, at the phone (52 px) and desktop (64 px) heights: the pieces stand where the street stands them', () => {
    const bad = [];
    for (const row of looks()) {
      const { field, parts } = stylePreviewLayout(row.look);
      const grounds = parts.filter((p) => p.band && p.bottom === 0);
      for (const tile of [52, 64]) {
        const px = (v) => (v * tile) / 100;
        for (const piece of parts.filter((p) => !p.band && !p.near && !SKY.test(p.s))) {
          const held = px(piece.bottom) <= px(field) + 0.01 || grounds.some((g) => px(g.height) >= px(piece.bottom) - 0.01);
          if (!held) bad.push(`${row.key} ${piece.s} at ${tile} px: ${px(piece.bottom - field).toFixed(1)} px over the field`);
        }
      }
    }
    assert.deepEqual(bad.slice(0, 12), []);
  });

  it('the tile picture is all percent, so it scales with the tile', () => {
    const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('function stylePreviewEl('), src.indexOf('function ensureStylesUi('));
    assert.doesNotMatch(body, /px[;`]/);
  });
});
