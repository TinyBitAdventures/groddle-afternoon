/** I604 (ours): the moon painted on the Dark Uralia Wallpaper glows at night, dimmer than a lamp, with nothing to switch. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOON_PIECES, lightMoon } from '../public/js/moon-wallpaper.js?v=d4f73225';
import { LIGHT_KINDS, enableHomeNight, litShare, liveLights } from '../public/js/home-night.js?v=73bec679';
import { WALLPAPER_MAPS, WALLPAPER_PIECES } from '../public/js/home-wallpaper-art.js?v=a8b5d165';
import { houseWallField } from '../public/js/home-wallpaper.js?v=060cf920';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('the Dark Uralia moon', () => {
  it('is on the wallpaper\'s own pieces, a row of it and a segment alone', () => {
    const map = WALLPAPER_MAPS.walls.dark_uralia;
    for (const piece of Object.keys(MOON_PIECES)) assert.ok(WALLPAPER_PIECES[piece] && Object.values(map).includes(piece), piece);
    const row = Array(6).fill('dark_uralia');
    assert.ok(row.some((_, i) => MOON_PIECES[map[houseWallField(row, i)]]));
    const alone = ['creamy_stripes', 'creamy_stripes', 'dark_uralia', 'creamy_stripes', 'creamy_stripes'];
    assert.ok(MOON_PIECES[map[houseWallField(alone, 2)]]);
  });

  it('is dimmer than a lamp, and no lamp', () => {
    for (const L of Object.values(MOON_PIECES)) {
      assert.ok(L.strength < LIGHT_KINDS.lamp.strength * 0.6 && L.halo < LIGHT_KINDS.lamp.halo && L.radius < LIGHT_KINDS.lamp.radius);
      assert.equal(litShare([{ L }]), 0);
      assert.ok(L.fx > 0 && L.fx < 1 && L.fy > 0 && L.fy < 0.5);
    }
  });

  it('lights that piece and no other, and only where homes have a night', () => {
    const PIXI = {};
    enableHomeNight(false);
    assert.equal(lightMoon(PIXI, {}, 'dark_uralia_wall_left'), null);
    enableHomeNight(true);
    try {
      const spr = {};
      assert.equal(lightMoon(PIXI, {}, 'dark_uralia_wall_2'), null);
      const L = lightMoon(PIXI, spr, 'dark_uralia_wall_left');
      assert.equal(L.strength, MOON_PIECES.dark_uralia_wall_left.strength);
      assert.ok(liveLights().includes(spr) && !L.glassPath);
      spr.destroyed = true;
      assert.ok(!liveLights().includes(spr));
    } finally {
      enableHomeNight(false);
    }
  });

  it('every room draws its walls through it', () => {
    assert.match(readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8'), /lightMoon\(PIXI, piece, row\.piece\)/);
  });
});
