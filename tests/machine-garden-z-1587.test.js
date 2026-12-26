/**
 * #1587b: a home machine (the Blockmaker) beside a herb garden drew behind the garden's edge: machines
 * stood at a fixed z 14 (home-machines-feature drawOne, homeShotMachineSprite), under the garden's
 * 17-19 (garden-view.js gardenPartZ; garden_new is in_background). Glitch drew a machine in the normal
 * item holder (blockmaker.js in_background/in_foreground false; LocationRenderer.placeItemstackInMG
 * 1508-1517), in front of every background item. Run: node --test tests/machine-garden-z-1587.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeShotMachineSprite, machineZ } from '../public/js/features/home-machines-feature.js?v=f67b8312';
import { gardenPartZ } from '../public/js/garden-view.js?v=3b210982';
import { BAND_Z, itemZ } from '../public/js/item-bands.js?v=ef8603a4';

class Obj {
  constructor(texture) {
    this.texture = texture;
    this.children = [];
    this.anchor = { set: (x, y) => { this.anchor.x = x; this.anchor.y = y ?? x; } };
    this.scale = { x: 1, y: 1, set: (x, y) => { this.scale.x = x; this.scale.y = y ?? x; } };
  }
  addChild(c) { this.children.push(c); return c; }
}
const PIXI = {
  Container: Obj,
  Sprite: Obj,
  AnimatedSprite: Obj,
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } },
  ImageSource: class { on() {} emit() {} once() {} },
  Texture: class { constructor(o) { Object.assign(this, o); } once() {} },
};
const withPixi = (fn) => {
  const prev = globalThis.PIXI;
  globalThis.PIXI = PIXI;
  try { return fn(); } finally { globalThis.PIXI = prev; }
};

const MACHINES = ['blockmaker', 'woodworker', 'metal_machine', 'fuelmaker', 'machine_stand'];
const gardenZs = () => {
  const out = { foot: gardenPartZ('foot'), bed: gardenPartZ('bed') };
  for (let r = 1; r <= 4; r += 1) out[`plot${r}`] = gardenPartZ('plot', { r });
  // The balcony's front bed (two depths) too.
  out.frontBed = gardenPartZ('bed', { depth: { rank: 1, of: 2 } });
  out.frontPlot = gardenPartZ('plot', { r: 4, depth: { rank: 1, of: 2 } });
  return out;
};

describe('#1587b: a home machine draws over the garden beside it', () => {
  it('machines are in the normal item band, over every part of a garden', () => {
    for (const cls of MACHINES) {
      const z = machineZ(cls);
      assert.equal(z, itemZ(cls), cls);
      assert.ok(z >= BAND_Z.normal && z < BAND_Z.foreground, `${cls} z ${z} in the normal band`);
      for (const [part, gz] of Object.entries(gardenZs())) assert.ok(z > gz, `${cls} z ${z} over the garden's ${part} z ${gz}`);
    }
  });

  it('the room and the whole-house picture both use it', () => withPixi(() => {
    const spr = homeShotMachineSprite(PIXI, { id: 'hm-1', classTsid: 'blockmaker', place: 'house', rx: 300 }, 0, 1_000_000);
    assert.equal(spr.zIndex, machineZ('blockmaker'));
    const src = readFileSync(join(import.meta.dirname, '..', 'public/js/features/home-machines-feature.js'), 'utf8');
    assert.doesNotMatch(src, /sprite\.zIndex = 1[45];/, 'no fixed background-band z left');
    assert.match(src, /sprite\.zIndex = machineZ\(m\.classTsid\);\n\s+engine\.entityLayer\.addChild\(sprite\);/, 'drawOne');
  }));
});
