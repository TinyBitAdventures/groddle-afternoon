/**
 * Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch, calls 3 to 5:
 * - 3: the floating dishes of Radiant Glare and Walk Toward the Light are Tiny Speck's
 *   floatingplatform_blue_small_01a_newxpblack (newxp_cloud.swf), recoloured per light underside
 *   included, in place of our made gz_ai_lp_dish. Platform positions and hit boxes are unchanged.
 * - 4: Radiant Glare's top floor is dark, as in the Snaps: no cream glare gradient, lit only by the rainbow.
 * - 5: Walk Toward the Light's EXIT is the striped door Radiant Glare draws, its click box unchanged.
 * Run: node --test tests/quest-room-light-picks-1219.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webpSize } from '../tools/made-art/build-data.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, 'public/js/quest-rooms', f), 'utf8');
const decoFile = (name, three = false) => join(root, 'public/assets/decos/groddle', `${name}${three ? '@1.5x' : ''}.webp`);

const { Display, FakeEl, fakePixi } = await import('./fake-scene.js');
class FakeSource { constructor() { this.destroyed = false; } emit() {} on() {} once() {} resize() { return true; } update() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source; this.destroyed = false; } static from() { return new FakeTexture({ source: new FakeSource() }); } }
class FakeColorMatrix { constructor() { this.matrix = null; this.desaturated = false; } desaturate() { this.desaturated = true; } brightness() {} }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, ColorMatrixFilter: FakeColorMatrix, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI ??= testPixi;
globalThis.document ??= { createElement: (tag) => new FakeEl(tag) };

const art = await import('../public/js/quest-rooms/light-rig-art.js?v=2a65fa01');
const glare = await import('../public/js/quest-rooms/radiant-glare.js?v=d0167b34');
const glareArt = await import('../public/js/quest-rooms/radiant-glare-layout.js?v=a87e978f');
const lp = await import('../public/js/quest-rooms/light-perspective.js?v=7d98238e');
const lpArt = await import('../public/js/quest-rooms/light-perspective-art.js?v=3e20e947');

/** A 0-1 pixel through a 4x5 matrix (offsets 0-1), clamped. */
const apply = (m, [r, g, b]) => [0, 1, 2].map((i) => Math.min(1, Math.max(0, m[i * 5] * r + m[i * 5 + 1] * g + m[i * 5 + 2] * b + m[i * 5 + 4])));
const rgb = (hex) => [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff].map((v) => v / 255);

describe('call 3: Tiny Speck\'s floating dish, recoloured per light', () => {
  it('the dish is floatingplatform_blue_small_01a_newxpblack and ships at 2x and 3x', () => {
    assert.equal(art.DISH.name, 'floatingplatform_blue_small_01a_newxpblack');
    assert.deepEqual(webpSize(readFileSync(decoFile(art.DISH.name))), { w: art.DISH.w * 2, h: art.DISH.h * 2 });
    assert.ok(existsSync(decoFile(art.DISH.name, true)));
    assert.ok(!('dish' in art.RIG_ART), 'the made dish is retired from the rig');
    for (const f of ['light-rig-art.js', 'radiant-glare.js', 'light-perspective.js']) {
      assert.doesNotMatch(read(f), /name: 'gz_ai_lp_dish'|deco\(PIXI, 'gz_ai_lp_dish'/, f);
    }
  });

  it('the dish is drawn the platform\'s width, its walking line on its top', () => {
    for (const w of [100, 120, 160]) {
      const spr = art.dishSprite(testPixi, w, 0x4d6bff);
      assert.ok(Math.abs(spr.scale.x * art.DISH.w * 2 - w) < 1e-9, `${w}`);
      assert.equal(spr.anchor.y, art.DISH_FEET);
      assert.equal(spr.x, 0);
      assert.equal(spr.y, 0);
    }
    assert.ok(art.DISH_FEET > 0.15 && art.DISH_FEET < 0.35);
  });

  it('recolours by a colour matrix: the top takes the light, the brown underside too, alpha kept', () => {
    const blueTop = [97, 145, 215].map((v) => v / 255);
    const underside = [90, 82, 66].map((v) => v / 255);
    for (const hex of [0xff5b4d, 0xf3d33c, 0x4d6bff, 0xf59a2c, 0x3fbf5a, 0xb34fd8, 0xe8584a, 0x4fc45a]) {
      const m = art.dishMatrix(hex);
      assert.equal(m.length, 20);
      assert.deepEqual(m.slice(15), [0, 0, 0, 1, 0]);
      const want = rgb(hex);
      const top = apply(m, blueTop);
      const under = apply(m, underside);
      // The light's strongest channel leads on the top and underneath (no blue left on a red dish).
      const lead = want.indexOf(Math.max(...want));
      assert.equal(top.indexOf(Math.max(...top)), lead, `top ${hex.toString(16)}`);
      assert.equal(under.indexOf(Math.max(...under)), lead, `underside ${hex.toString(16)}`);
      // The underside stays darker than the top.
      assert.ok(under.reduce((a, b) => a + b) < top.reduce((a, b) => a + b));
    }
    // The orange Snap (PHVC70RF0C52KLS_261959): top about 175,119,49.
    const orange = apply(art.dishMatrix(0xf59a2c), blueTop).map((v) => v * 255);
    assert.ok(orange[0] > 150 && orange[1] > 100 && orange[1] < 160 && orange[2] < 90, orange.join());
  });

  it('a dish sprite carries the recolour filter for its light', () => {
    const spr = art.dishSprite(testPixi, 120, 0x3fbf5a);
    assert.equal(spr.filters.length, 1);
    assert.deepEqual(spr.filters[0].matrix, art.dishMatrix(0x3fbf5a));
  });

  it('both rooms draw the dish with the light\'s own colour (no white mix)', () => {
    // Radiant Glare's are the pictures' own floating platforms too (radiant-glare-layout.js), in their light's colour.
    const rgDishes = glareArt.LAYOUT.layers.filter((l) => l.decos.some((d) => d[7]?.startsWith('dish_')));
    assert.ok(rgDishes.length >= 6);
    for (const l of rgDishes) {
      assert.ok(l.decos.every((d) => /^floatingplatform_(red|yellow|blue)_small_01a_newxpblack$/.test(d[0])));
      assert.ok(l.filters.tintAmount > 0);
    }
    // Walk Toward the Light's are the pictures' own dishes (light-perspective-art.js), each cloud's layer in its light's colour.
    const lpDishes = lpArt.LAYOUT.layers.filter((l) => l.decos.some((d) => d[7]?.startsWith('cloud_')));
    assert.ok(lpDishes.length >= 5);
    for (const l of lpDishes) {
      assert.ok(l.decos.every((d) => d[0] === 'floatingplatform_blue_small_01a_newxpblack'));
      assert.ok(l.filters.tintAmount > 0);
    }
  });

  it('platforms are where the pictures have them', () => {
    // Radiant Glare's moved there on 2026-12-30.
    const rg = glare.radiantLayout().platforms;
    assert.equal(rg.length, 29);
    assert.deepEqual([rg[0], rg[12], rg[28]].map((p) => [p.id, p.x1, p.x2, p.y]), [['lamps_yellow_0', 251, 403, 3559], ['mixer_red_0', 53, 185, 2337], ['totem_blue_3', 426, 558, 1001]]);
    // Walk Toward the Light's moved to where the pictures have them (tools/room-pieces, 2026-12-29): the dish's lit
    // top, the middle four fifths of each.
    const clouds = lp.lightLayout().clouds;
    assert.equal(clouds.length, 25);
    assert.deepEqual([clouds[0], clouds[24]].map((c) => [c.id, c.x1, c.x2, c.y]), [['y1', 780, 931, 541], ['f3', 7288, 7540, 441]]);
  });
});

describe('call 4: Radiant Glare\'s top floor is dark', () => {
  it('no cream glare gradient; the pictures\' own dark behind it, darker than the floors below, lit only by the rainbow', () => {
    assert.doesNotMatch(read('radiant-glare.js'), /#fff6d8|gradient\(/);
    const [top, bottom] = glareArt.LAYOUT.sky.map((h) => parseInt(h, 16));
    const lum = (hex) => rgb(hex).reduce((a, b) => a + b);
    assert.ok(lum(top) < 0.36 && lum(top) < lum(bottom));
    assert.equal(glareArt.LAYOUT.layers[0].decos[0][0], 'rainbow', 'behind everything');
    // No light falls on the top floor.
    assert.ok(!glareArt.LAYOUT.layers.flatMap((l) => l.decos).some((d) => d[0] === 'rookhall_spotlight' && d[2] < glare.FLOORS.glare));
  });
});

describe('call 5: Walk Toward the Light\'s EXIT is the striped door', () => {
  it('draws the striped door, greyed, as Radiant Glare does; its click box is unchanged', () => {
    const src = read('light-perspective.js');
    assert.doesNotMatch(src, /kit\.deco\(PIXI, 'door_asset_gray'/);
    // Walk Toward the Light's is the pictures' own (light-perspective-art.js), greyed, where they have it; the click box is unchanged.
    const lpDoor = lpArt.LAYOUT.layers.find((l) => l.decos.some((d) => d[0] === art.EXIT_DOOR.name));
    assert.equal(lpDoor.filters.saturation, -100);
    assert.ok(!lpArt.LAYOUT.layers.some((l) => l.decos.some((d) => d[0] === 'door_asset_gray')));
    assert.match(src, /doorHit\.rect\(-55, -150, 110, 150\)/);
    const rgDoor = glareArt.LAYOUT.layers.find((l) => l.decos.some((d) => d[0] === art.EXIT_DOOR.name));
    assert.equal(rgDoor.filters.saturation, -100);
    const door = art.exitDoorSprite(testPixi, 7450, 1000);
    assert.equal(door.filters[0].desaturated, true);
    assert.equal(door.anchor.x, art.EXIT_DOOR.ax);
    assert.equal(door.y, 1002);
    assert.ok(existsSync(decoFile(art.EXIT_DOOR.name)));
  });
});
