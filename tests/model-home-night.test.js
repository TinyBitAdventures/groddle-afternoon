/**
 * The model homes at night, and their seats' looks (2026-12-26): lit lamps and their light, a rim that leaves a drawn
 * shadow alone, a picture for every seat in the Enter chooser.
 *
 * Run: node --test tests/model-home-night.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { airyCeiling, homeNightScope, nightLightCeiling, softLight } from '../public/js/home-night.js?v=73bec679';
import { LAB_HOMES, MODEL_HOMES, modelHomeNight } from '../public/js/model-home.js?v=a64e8dce';
import { modelHomeLamps } from '../public/js/features/model-home-feature.js?v=95cc72c8';
import { decoSeatIcon, seatClassIcon, streetDecoSeats } from '../public/js/deco-seats.js?v=04999961';
import { pieceArt } from '../public/js/home-decor.js?v=3b05f44a';
import { HARD_RIM, hardRimMatrix, rimSolidParts } from '../public/js/rim-hard.js?v=71380c5f';
import { pieceDeco } from '../tools/model-home/furniture.mjs';

const pub = join(import.meta.dirname, '..', 'public');
const dir = join(pub, 'assets/streets');
const read = (tsid) => JSON.parse(readFileSync(join(dir, `${tsid}.json`), 'utf8'));
const HOMES = [...MODEL_HOMES, ...LAB_HOMES].map((home) => ({ home, street: read(home.tsid) }));
const inside = (p, x, y) => {
  let odd = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) odd = !odd;
  }
  return odd;
};

describe('lamps in the model homes', () => {
  it('a lamp with a lit frame is drawn lit, its body where the unlit one stood', () => {
    const art = pieceArt('furniture_floorlamp', '91');
    const d = pieceDeco({ n: 'furniture_floorlamp/91' });
    assert.equal(d.src, art.lit.path);
    assert.deepEqual([d.w, d.h], [art.lit.w, art.lit.h]);
    assert.deepEqual([d.dx, d.dy], [art.lit.x + (art.lit.w - art.w) / 2, art.lit.y + art.lit.h - art.h]);
    const table = pieceDeco({ n: 'furniture_tablelamp/239' });
    assert.equal(table.src, pieceArt('furniture_tablelamp', '239').path, 'one frame: Tiny Speck drew it one way');
    for (const { home, street } of HOMES) {
      for (const deco of street.layers.flatMap((l) => l.decos)) {
        const [, cls, style = ''] = /^(furniture_[a-z]+)(?:_([a-z0-9]+))?$/.exec(deco.sprite) || [];
        const lit = cls && pieceArt(cls, style)?.lit;
        if (lit) assert.equal(deco.src, lit.path, `${home.label}: ${deco.sprite}`);
      }
    }
  });

  it('every home with a lamp has rooms for its light, and every light is in one of them', () => {
    let lamps = 0;
    for (const { home, street } of HOMES) {
      const lit = modelHomeLamps(street);
      const has = street.layers.flatMap((l) => l.decos).some((d) => /^furniture_[a-z]*lamp/.test(d.sprite));
      if (has) assert.ok(home.night, `${home.label} has a lamp and no night`);
      assert.equal(lit.length > 0, Boolean(home.night), home.label);
      lamps += lit.length;
      for (const { x, y, w, h, light } of lit) {
        assert.equal(light.kind, 'lamp');
        const at = [x - w / 2 + light.fx * w, y - h + light.fy * h];
        assert.ok(home.night.rooms.some((p) => inside(p, ...at)), `${home.label}: a lamp at ${at} lights no room`);
      }
    }
    assert.ok(lamps >= 8);
  });

  it('js/home-night.js takes a home\'s rooms as a street\'s own, open to the world\'s night', () => {
    const { home, street } = HOMES.find((h) => h.home.layout === 'large-alakol');
    const scope = homeNightScope(street, { inside: modelHomeNight(street) });
    assert.equal(scope.airy, true);
    assert.deepEqual(scope.polys, home.night.rooms);
    assert.deepEqual(scope.bounds, { l: 0, r: 4500, t: 0, b: 1400 });
    assert.deepEqual([scope.area.l, scope.area.t], [2118, 102]);
    const medium = read('GHV3O6D3AG32NTH');
    assert.equal(modelHomeNight(medium), null, 'no lamp, no night of its own');
    assert.equal(homeNightScope(medium, { inside: null }), null);
    assert.equal(homeNightScope({ tsid: 'GX', hubId: '58' }, { inside: { hallway: true, area: { l: 0, t: 0, r: 9, b: 9 } } }).airy, undefined, 'a tower hallway goes dark as before');
  });

  it('a room with no lamp near is exactly as light as the yard, and a lamp is lighter', () => {
    const night = [185, 188, 200];
    const c = airyCeiling(night, 1);
    assert.equal(softLight(200, c), 200, 'no bend, so no edge');
    assert.ok(softLight(455, c) > 230);
    assert.ok(softLight(200, nightLightCeiling(1)) < 200, 'a home\'s own ceiling would have drawn one');
  });
});

describe('the glow round a piece with a drawn shadow (js/rim-hard.js)', () => {
  const m = hardRimMatrix();
  const alpha = (a) => Math.min(1, Math.max(0, m[18] * a + m[19]));
  it('keeps the solid parts and drops the shadow', () => {
    assert.equal(alpha(HARD_RIM.soft), 0);
    assert.equal(alpha(0.1), 0);
    assert.ok(alpha(HARD_RIM.hard) > 0.999);
    assert.equal(alpha(1), 1);
  });
  it('is asked for by the rim, and only where a sprite is marked', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    assert.match(game, /const tex = src\.rimTexture\?\.\(PIXI, app\?\.renderer\) \|\| src\.texture;/);
    const spr = rimSolidParts({ texture: null });
    assert.equal(spr.rimTexture({}, null), null, 'nothing to bake with: the art itself');
  });
  it('bakes once for a picture, again for another, and is freed with the sprite', () => {
    let made = 0;
    const freed = [];
    const PIXI = {
      Texture: { EMPTY: {} },
      ColorMatrixFilter: class {},
      Rectangle: class { constructor(...a) { this.a = a; } },
      Sprite: class { constructor(t) { this.texture = t; this.anchor = { set() {} }; } destroy() {} },
    };
    const renderer = { generateTexture: ({ frame }) => { const n = (made += 1); return { n, frame, destroy() { this.destroyed = true; freed.push(n); } }; } };
    let gone = null;
    const art = (width) => ({ width, height: 50, source: { resolution: 2 } });
    const spr = rimSolidParts({ texture: art(40), once: (name, fn) => { if (name === 'destroyed') gone = fn; } });
    const first = spr.rimTexture(PIXI, renderer);
    assert.deepEqual(first.frame.a, [0, 0, 40, 50]);
    assert.equal(spr.rimTexture(PIXI, renderer), first);
    spr.texture = art(60);
    assert.equal(spr.rimTexture(PIXI, renderer).n, 2);
    assert.deepEqual(freed, [1]);
    gone();
    assert.deepEqual(freed, [1, 2]);
  });
});

describe('a picture for every seat in the Enter chooser', () => {
  it('every street seat in the game names a picture that is there', () => {
    let seats = 0;
    for (const file of readdirSync(dir).filter((f) => /^G.*\.json$/.test(f))) {
      for (const { deco } of streetDecoSeats(JSON.parse(readFileSync(join(dir, file), 'utf8')))) {
        seats += 1;
        const icon = decoSeatIcon(deco);
        assert.ok(icon && existsSync(join(pub, icon)), `${file}: ${deco.sprite || deco.seat?.label} -> ${icon}`);
      }
    }
    assert.ok(seats > 100);
  });
  it('a seat painted into bigger art shows its furniture class, a deco that is no seat none', () => {
    assert.equal(decoSeatIcon({ painted: true, seat: { kind: 'couch', x: 0, y: 0.5, w: 1, label: 'Sofa' } }), 'assets/sprites/icons/furniture_sofa.webp');
    assert.equal(seatClassIcon('Folding Chair'), 'assets/sprites/icons/furniture_chair.webp');
    assert.equal(seatClassIcon('Log', 'couch'), 'assets/sprites/icons/furniture_sofa.webp');
    assert.equal(decoSeatIcon({ sprite: 'bench' }), '');
    assert.ok(existsSync(join(pub, seatClassIcon('Bench'))), 'the subway bench');
  });
});
