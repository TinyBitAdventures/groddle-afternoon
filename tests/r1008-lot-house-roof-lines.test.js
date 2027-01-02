/**
 * #1008 ("Alakol home plats") and #1009 ("Can we make houses in quarters something you
 * can jump on?"): a Quarter lot house was drawn as a picture with no lines, on its block and on a home street,
 * so nobody could stand on its roof; the Tower had none either (Glitch's had none: furniture_tower_chassis.js
 * 466-473, catalog_furniture plats {}). Austin 2026-12-05: "Similar to the apartments, I like the idea of being
 * able to jump off of houses/towers roofs. Maybe we extend houses/towers to be able to go up on the roof but
 * only if it's a flat design, like the new house styles recently added. Most houses do not have a flat roof
 * and shouldn't have an option to go up top." Ours (inventions: flat-roof-lines).
 * Repro from the trace (tr1008), then the rule: flat roofs only, read off the art, turned with the house,
 * landed on from below and walked off as the apartment balcony's ledge (#854).
 * Run: node --test tests/r1008-lot-house-roof-lines.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOUSE_STYLE_IDS, houseLines, houseLot, lotHouse } from '../public/js/home-house.js?v=f74f5080';
import { ALAKOL_HOUSES, SNOW_HOUSES, MEADOW_HOUSES, QUARTER_HOUSES, LOT_HOUSE_ROOFS, lotHouseRoofLines } from '../public/js/lot-houses.js?v=8c5e4115';
import { QUARTER_HOUSE_LINE_PREFIX, lotHouseLines, lotHouse as quarterLotHouse, quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=759da0ec';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=d8fed002';
import { settleStackY } from '../public/js/walk-surface.js?v=16fd1968';
import { platformsScreen } from '../public/js/street-model.js?v=baab7932';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const readStreet = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const G = 870;
const ground = (w = 8000) => ({ id: 'ground', x1: -w, y1: G, x2: w, y2: G, pc_perm: -1 });
const mid = (l) => Math.round((l.x1 + l.x2) / 2);
/** Baby Triple Jump at its best (movement.js: 1 + 0.8 x 0.7), the gentlest upgrade's top; High Jumper III a plain jump. */
const BABY_TRIPLE = 1.56;
const HIGH_JUMPER_III = 1.11;

/** Jump straight up from the floor at x; where the feet come to rest. */
function jumpOn(lines, x, floor, { multiplier = 1, triple = false } = {}) {
  const body = { x, y: floor, vx: 0, vy: JUMP_SPEED * multiplier, onGround: false, tripleJumping: triple };
  const groundAt = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: floor });
  for (let i = 0; i < 240; i += 1) {
    steerBody(body, 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 8000, worldL: -8000, ground: groundAt });
  }
  return body;
}

/** Stand on `line` and walk off its `dir` end (the apartment ledge's way down); where the feet come to rest. */
function walkOff(lines, line, dir, floor) {
  const body = { x: dir < 0 ? line.x1 + 20 : line.x2 - 20, y: line.y1, vx: 0, vy: 0, onGround: true };
  const groundAt = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: floor });
  for (let i = 0; i < 240; i += 1) {
    steerBody(body, i < 40 ? dir : 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 8000, worldL: -8000, ground: groundAt });
  }
  return body;
}

describe('#1008 / #1009 repro (tr1008)', () => {
  it('the Frog House (what #1009 had) stands a roof line', () => {
    assert.ok(houseLines({ chassis: 'frog' }, 0, 0).some((l) => Math.min(l.y1, l.y2) < -200));
  });

  it('#1009: the Alakol lot house on a home street stands a roof line', () => {
    const h = lotHouse('door_asset_alakol_3'); // lot 1134's house
    const { bounds } = houseLot(h.chassis, h.config, h.facingRight);
    const roof = houseLines(h, 0, 0).filter((l) => Math.min(l.y1, l.y2) <= bounds.t + 40);
    assert.ok(roof.length > 0, `no line near its roof (top ${bounds.t}); lines: ${JSON.stringify(houseLines(h, 0, 0))}`);
  });

  it('#1008: Isalan Interval lot 1151 (door_asset_alakol_2) stands a roof line on the block', () => {
    const spot = { lot: 1151, x: 60, y: -100, sprite: 'door_asset_alakol_2', w: 658, h: 370 };
    const lines = lotHouseLines(spot, quarterLotHouse(spot));
    assert.ok(lines.length > 0, 'no lines: nobody can stand on its roof');
  });
});

describe('flat roofs only, read off the art (Austin 2026-12-05)', () => {
  it('the five Alakol houses and the five small meadow houses are flat; the large and medium meadow houses are pitched (I367: sloped lines)', () => {
    // The ice houses of the winter block (tests/winter-block.test.js) are not of this rule.
    const flat = Object.keys(LOT_HOUSE_ROOFS).filter((s) => !(s in SNOW_HOUSES)).sort();
    const want = [...Object.keys(ALAKOL_HOUSES), ...Object.keys(MEADOW_HOUSES).filter((s) => /_small_/.test(s))].sort();
    assert.deepEqual(flat, want);
    // I367 (Austin 2026-12-10, "Allow jumping on Quarter house roofs"): a pitched house's roof follows its slopes
    // (tests/quarter-roofs-367.test.js); it was [] here until then.
    for (const s of Object.keys(MEADOW_HOUSES).filter((x) => /_(large|medium)_/.test(x))) {
      assert.ok(lotHouseRoofLines(s, ...QUARTER_HOUSES[s]).some((l) => l.y1 !== l.y2), s);
      assert.ok(houseLines(lotHouse(s), 0, G).some((l) => l.y1 !== l.y2), `${s} on a home street`);
    }
    for (const [s, rows] of Object.entries(LOT_HOUSE_ROOFS)) {
      if (s in SNOW_HOUSES) continue; // two towers side by side
      for (const [a, b, y] of rows) assert.ok(a >= 0 && b <= 1 && b - a > 0.5 && y > 0 && y < 0.3, `${s} ${[a, b, y]}`);
    }
  });

  it("Glitch's ten house styles keep their own lines; the three without any have their roof (W385)", () => {
    const counts = Object.fromEntries(HOUSE_STYLE_IDS.map((id) => [id, houseLines({ chassis: id }, 0, G).length]));
    assert.deepEqual(counts, { cottage: 8, frog: 9, creepy: 3, hominid: 11, firebog: 5, whimsy: 7, orient: counts.orient, shipwreck: 4, tipi: 0, bone: 4 });
  });

  it("a flat roof line lies on the house's art, under its top and over its foot, and turns with it", () => {
    for (const s of Object.keys(LOT_HOUSE_ROOFS)) {
      const [w, h] = QUARTER_HOUSES[s];
      const lines = lotHouseRoofLines(s, w, h, { x: 1000, y: G });
      const turned = lotHouseRoofLines(s, w, h, { x: 1000, y: G, mirrored: true });
      lines.forEach((l, i) => {
        assert.ok(l.x1 >= 1000 - w / 2 && l.x2 <= 1000 + w / 2 && l.y1 > G - h && l.y1 < G - 0.6 * h, `${s} ${JSON.stringify(l)}`);
        assert.equal(l.y1, l.y2);
        assert.deepEqual([turned[i].x1, turned[i].x2], [2000 - l.x2, 2000 - l.x1], `${s} mirrored`);
        assert.equal(l.pc_perm, -1);
        assert.equal(l.item_perm, 0);
        assert.equal(l.reachOpen, true);
      });
    }
  });
});

describe('getting up and down, as the apartment balcony ledge (#854)', () => {
  const cases = Object.keys(LOT_HOUSE_ROOFS).flatMap((s) => {
    const [w, h] = QUARTER_HOUSES[s];
    const block = lotHouseRoofLines(s, w, h, { x: 0, y: G });
    const home = houseLines(lotHouse(s), 0, G);
    return [[`${s} on its block`, block], [`${s} on a home street`, home]];
  });

  it('a plain jump (High Jumper III) never reaches a roof from the street; a Baby Triple Jump at its best does', () => {
    for (const [name, roofs] of cases) {
      const lines = [ground(), ...roofs];
      const low = roofs.reduce((a, l) => (l.y1 > a.y1 ? l : a));
      const plain = jumpOn(lines, mid(low), G, { multiplier: HIGH_JUMPER_III });
      assert.equal(Math.round(plain.y), G, `${name}: a plain jump lands back on the street`);
      const up = jumpOn(lines, mid(low), G, { multiplier: BABY_TRIPLE, triple: true });
      assert.ok(up.onGround && roofs.some((l) => Math.abs(up.y - l.y1) <= 1.5), `${name}: on the roof (y ${up.y}, roof ${low.y1})`);
    }
  });

  it('a Baby Triple Jump reaches the Cottage\'s, the Tiny Hominid House\'s and the House of Orient\'s roof (W385)', () => {
    for (const chassis of ['cottage', 'hominid', 'orient']) for (const facingRight of [true, false]) {
      const roofs = houseLines({ chassis, facingRight }, 0, G);
      const reached = roofs.some((l) => { const up = jumpOn([ground(), ...roofs], mid(l), G, { multiplier: BABY_TRIPLE, triple: true }); return up.onGround && up.y < G - 100; });
      assert.ok(reached, `${chassis} ${facingRight}`);
    }
  });

  it('a two-tier roof (Alakol 1, Alakol 4) is a plain jump from its lower tier to its upper', () => {
    for (const s of ['door_asset_alakol_1', 'door_asset_alakol_4']) {
      const [lowT, upT] = lotHouseRoofLines(s, ...QUARTER_HOUSES[s], { x: 0, y: G }).sort((a, b) => b.y1 - a.y1);
      const body = jumpOn([ground(), lowT, upT], mid(upT), lowT.y1, { multiplier: 1 });
      assert.ok(Math.abs(body.y - upT.y1) <= 1.5, `${s}: on the upper tier (y ${body.y})`);
    }
  });

  it('walking off either end of a roof is a fall to the street; Alakol roofs on a home street hold dropped stacks, while block roofs and meadow roofs drop them to the street', () => {
    for (const [name, roofs] of cases) {
      const lines = [ground(), ...roofs];
      const holdsOnHome = /^door_asset_alakol_/.test(name) && name.endsWith('on a home street');
      for (const roof of roofs) {
        for (const dir of [-1, 1]) {
          const body = walkOff(lines, roof, dir, G);
          // A two-tier roof may catch the fall on its lower tier: then off that one too.
          const landed = roofs.some((r) => r !== roof && Math.abs(body.y - r.y1) <= 1.5) ? walkOff(lines, roofs.find((r) => Math.abs(body.y - r.y1) <= 1.5), dir, G) : body;
          assert.ok(Math.abs(landed.y - G) <= 1.5, `${name} ${roof.id} ${dir}: fell to the street (y ${landed.y})`);
        }
        if (holdsOnHome) {
          assert.equal(roof.item_perm, -1, `${name}: Alakol roof on a home street holds items`);
          assert.ok(Math.abs(settleStackY(lines, mid(roof), roof.y1 - 30) - roof.y1) <= 2, `${name}: the stack rests on the roof`);
        } else {
          assert.equal(roof.item_perm, 0, `${name}: players only`);
          assert.ok(Math.abs(settleStackY(lines, mid(roof), roof.y1 - 30) - G) <= 2, `${name}: the stack drops to the street`);
        }
      }
    }
  });
});

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });

describe('#1008 on the blocks: every flat lot house stands its roof, for sale or claimed', () => {
  it("Isalan Interval's Alakol lots, drawn by the quarter feature", () => {
    _resetQuarter();
    const street = readStreet('GQRII1100BLOCK1');
    const engine = {
      targets: new Set(), mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), streetTsid: street.tsid, street,
      platforms: platformsScreen(street), pc: { name: 'Ur', currants: 0 }, setData() {}, param: () => null, save() {}, toast() {}, pushActivity() {},
      homeContext: () => ({ owned: true, style: 'cottage', house: { chassis: 'cottage', config: {}, facingRight: false } }),
      homeTravel: () => Promise.resolve(true), register(t) { this.targets.add(t); return t; }, unregister(t) { this.targets.delete(t); }, query: () => null,
    };
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(street, engine);
    const got = engine.platforms.filter((l) => String(l.id).startsWith(QUARTER_HOUSE_LINE_PREFIX));
    const lots = street.quarter.lots;
    assert.ok(lots.length > 0 && lots.every((l) => /^door_asset_alakol_/.test(l.sprite)));
    const want = lots.reduce((n, l) => n + LOT_HOUSE_ROOFS[l.sprite].length, 0);
    assert.equal(got.length, want, 'one line per roof tier on every lot');
    quarterFeature.onStreetEnter(street, engine);
    assert.equal(engine.platforms.filter((l) => String(l.id).startsWith(QUARTER_HOUSE_LINE_PREFIX)).length, want, 'drawn again, never doubled');
    quarterFeature.onStreetClear(engine);
  });
});
