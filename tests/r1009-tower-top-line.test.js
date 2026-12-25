/**
 * #1009: the Tower stood no lines outside, so nobody could get on top of it (Glitch's had none:
 * furniture_tower_chassis.js 466-473 getPlatsAndWalls, catalog_furniture plats {}). Austin 2026-12-05: "Similar
 * to the apartments, I like the idea of being able to jump off of houses/towers roofs. Maybe we extend
 * houses/towers to be able to go up on the roof but only if it's a flat design, like the new house styles
 * recently added. Most houses do not have a flat roof and shouldn't have an option to go up top."
 * Ours (inventions: tower-flat-top-line): a Top Floor with a level surface drawn on it stands a line on each, riding
 * on the top with its floors and Flip. Austin 2026-12-19: "Yes, let's make more towers able to stand on" (the railed
 * walks, funnel rims and level ledges too; tests/tower-roofs-more.test.js). Run: node --test tests/r1009-tower-top-line.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { TOWER_FLAT_TOPS, TOWER_PART_CHOICES, TOWER_STYLES, composeTower, towerBounds, towerRoofLines } from '../public/js/home-tower.js?v=18a7e37b';
import { visitorTowerView } from '../public/js/features/home-tower-feature.js?v=2a6e9ae9';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=91deacc2';
import { Display, fakePixi } from './fake-scene.js';

const G = 870;
const ground = (w = 8000) => ({ id: 'ground', x1: -w, y1: G, x2: w, y2: G, pc_perm: -1 });
const mid = (l) => Math.round((l.x1 + l.x2) / 2);
const BABY_TRIPLE = 1.56;
const HIGH_JUMPER_III = 1.11;

function jumpOn(lines, x, floor, { multiplier = 1, triple = false } = {}) {
  const body = { x, y: floor, vx: 0, vy: JUMP_SPEED * multiplier, onGround: false, tripleJumping: triple };
  const groundAt = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: floor });
  for (let i = 0; i < 240; i += 1) {
    steerBody(body, 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 8000, worldL: -8000, ground: groundAt });
  }
  return body;
}

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });

describe('#1009 the Tower top: only a level one stands a line, at its height, turned with it', () => {
  it('classes every Top Floor choice of every style', () => {
    const flat = [];
    for (const style of Object.keys(TOWER_STYLES)) {
      const n = (TOWER_PART_CHOICES[style] || TOWER_PART_CHOICES.base).floor_top || 1;
      for (let c = 1; c <= n; c += 1) if (towerRoofLines(style, 0, { floor_top: c }).length) flat.push(`${style} ${c}`);
    }
    assert.deepEqual(flat, ['base 1', 'base 2', 'base 5', 'base 6', 'tree 5', 'quarry 1', 'quarry 2', 'quarry 3', 'spaceship 1', 'spaceship 2', 'spaceship 3', 'spaceship 4', 'adobe 1', 'adobe 2', 'adobe 3']);
    assert.deepEqual(Object.keys(TOWER_FLAT_TOPS).sort(), ['adobe', 'base', 'quarry', 'spaceship', 'tree']);
  });

  it('rides on the top article: one floor higher per floor, inside the art, mirrored by Flip', () => {
    for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
      for (const c of Object.keys(tops)) {
        const cfg = { floor_top: Number(c) };
        let prev = null;
        for (let extra = 0; extra <= 7; extra += 1) {
          const lines = towerRoofLines(style, extra, cfg, true, 500, G);
          const top = towerBounds([composeTower(style, extra, cfg, true).find((op) => op.part === 'floor_top')]);
          const flipped = towerRoofLines(style, extra, cfg, false, 500, G);
          assert.equal(lines.length, tops[c].length, `${style} ${c}: a line per surface`);
          lines.forEach((l, i) => {
            assert.ok(l.y1 > G + top.t && l.y1 < G + top.b && l.x1 >= 500 + top.l && l.x2 <= 500 + top.r && l.x2 - l.x1 >= 60, `${style} ${c} +${extra} line ${i} inside its top`);
            if (prev) assert.ok(l.y1 < prev[i].y1 - 60, `${style} ${c} rises with floor ${extra}`);
            const m = flipped[i];
            assert.deepEqual([m.x1, m.x2, m.y1], [1000 - l.x2, 1000 - l.x1, l.y1], `${style} ${c} flipped`);
          });
          prev = lines;
        }
      }
    }
    assert.deepEqual(towerRoofLines('mushroom', 2, { floor_top: 1 }, true, 0, G), []);
    assert.deepEqual(towerRoofLines('base', 2, { floor_top: 3 }, true, 0, G), [], 'a pitched slate roof');
  });

  it("a two-floor flat Tower's top is a triple jump from the street, and a visitor's view stands it in the street's lines", () => {
    const [l] = towerRoofLines('adobe', 0, { floor_top: 1 }, true, 0, G);
    const lines = [ground(), l];
    assert.equal(Math.round(jumpOn(lines, mid(l), G, { multiplier: HIGH_JUMPER_III }).y), G);
    assert.ok(Math.abs(jumpOn(lines, mid(l), G, { multiplier: BABY_TRIPLE, triple: true }).y - l.y1) <= 1.5);
    const engine = { PIXI: testPixi, entityLayer: new Display(), platforms: [ground()] };
    const state = { built: true, style: 'adobe', floors: 4, config: { floor_top: 1 }, facingRight: true, name: '' };
    visitorTowerView(engine, state, { x: 0, groundY: G, built: true });
    const roof = engine.platforms.filter((p) => String(p.id).startsWith('home-tower-roof-'));
    assert.equal(roof.length, 1);
    visitorTowerView(engine, { ...state, style: 'mushroom', config: { floor_top: 1 } }, { x: 0, groundY: G, built: true });
    assert.equal(engine.platforms.filter((p) => String(p.id).startsWith('home-tower-roof-')).length, 0, 'a rounded cap stands none');
  });
});
