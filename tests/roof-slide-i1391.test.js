/**
 * Sliding down the two snowy roofs (I1391) and the Snow Castle's hatch (I1390): the rule on the roofs as the street of model
 * houses has them, and the hatch's two ends.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { SLIDE_ROOFS, lotHouseRoofLines } from '../public/js/lot-houses.js?v=27435189';
import { ROOF_SLIDE, slideHeading, slideUnder, startSlide, stepSlide } from '../public/js/roof-slide.js?v=120b6918';
import { buildEnterChoices } from '../public/js/enter-chooser.js?v=693d90ae';
import { castleRoofSpot } from '../public/js/features/model-home-feature.js?v=b80afee6';
import { roofSlideFeature } from '../public/js/features/roof-slide-feature.js?v=b65b1864';
import { SNOW_HATCH, SNOW_ROOF_PREFIX } from '../public/js/snow-homes.js?v=2b7b128e';
import { barriersScreen, platformYAt, platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { MODEL_HOMES, MODEL_STREET } from '../public/js/model-home.js?v=1c3fabc7';

const file = (tsid) => JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'));
const street = file(MODEL_STREET.tsid);
const lines = platformsScreen(street);
const roof = (house) => lines.filter((l) => l.id.startsWith(`${SNOW_ROOF_PREFIX}${house}_`));
const mid = (l) => ({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 });
const steepest = (house, dir) => roof(house).filter((l) => Math.sign(l.y2 - l.y1) === dir).sort((a, b) => Math.abs(b.y2 - b.y1) - Math.abs(a.y2 - a.y1))[0];

describe('sliding down a snowy roof (I1391)', () => {
  it('the street\'s four roofs hold you, and only the gingerbread house\'s and the log cabin\'s are for sliding', () => {
    for (const house of ['igloo', 'castle', 'cabin', 'ginger']) {
      assert.ok(roof(house).length > 0, house);
      for (const l of roof(house)) assert.deepEqual([l.roof, l.reachOpen, l.slide === true], [true, true, house === 'cabin' || house === 'ginger'], l.id);
    }
    assert.deepEqual([...SLIDE_ROOFS].sort(), ['k03_gingerbreadhouse_01', 'k03_logcabin_01']);
    for (const sprite of SLIDE_ROOFS) assert.ok(lotHouseRoofLines(sprite, 500, 500).every((l) => l.slide), 'and so on the Quarter\'s own lots');
    assert.equal(lotHouseRoofLines('k03_igloo_01', 500, 500).some((l) => l.slide), false);
  });

  for (const house of ['cabin', 'ginger']) {
    for (const dir of [-1, 1]) {
      it(`${house}, ${dir < 0 ? 'left' : 'right'}: down it, faster and faster, off the eave and never back up`, () => {
        const l = steepest(house, -dir * -1);
        const at = mid(l);
        const s = startSlide(slideUnder(lines, at.x, at.y), at.x);
        assert.equal(s.dir, dir);
        let last = { x: s.x, y: s.y, speed: s.speed };
        for (let i = 0; i < 400 && !s.off; i += 1) {
          stepSlide(s, lines, i % 3 ? 1 : 0.4);
          assert.ok((s.x - last.x) * dir > 0 && s.y >= last.y && s.speed >= last.speed && s.speed <= ROOF_SLIDE.max);
          last = { x: s.x, y: s.y, speed: s.speed };
        }
        assert.ok(s.off, 'it ends');
        const eave = dir < 0 ? Math.min(...roof(house).map((q) => q.x1)) : Math.max(...roof(house).map((q) => q.x2));
        assert.equal(Math.round(s.x), eave + dir);
        const { vx, vy } = slideHeading(s);
        assert.ok(vx * dir > 0 && vy > 0);
        assert.equal(lines.some((q) => q.roof && s.x >= q.x1 && s.x <= q.x2 && platformYAt(q, s.x) > s.y), false, 'nothing but the snow under it');
      });
    }
  }

  it('never on a ridge, an igloo, a castle, the ground, or off the line', () => {
    const ridge = roof('cabin').find((l) => Math.abs(l.y2 - l.y1) < 5);
    for (const l of [ridge, ...roof('igloo'), ...roof('castle'), lines.find((q) => q.id === 'plat_floor')]) assert.equal(slideUnder(lines, mid(l).x, mid(l).y), null, l.id);
    const l = steepest('ginger', 1);
    assert.equal(slideUnder(lines, mid(l).x, mid(l).y - ROOF_SLIDE.near - 40), null, 'in the air over it');
  });

  it('only while Down is held, and never while you climb, rise or are busy; Jump lets go with your speed', () => {
    const at = mid(steepest('ginger', 1));
    const engine = { platforms: lines, holdingDown: false, player: { ...at, vx: 0, vy: 0, onGround: true, rotation: 0 }, acting: () => false, setData() {}, setPlayerAnim() {}, setPlayerGlitchState() {}, applyPlayerFacing() {} };
    assert.equal(roofSlideFeature.ownsAvatarMove(engine), null);
    engine.holdingDown = true;
    for (const no of [{ climbing: true }, { vy: -4 }]) assert.equal(roofSlideFeature.ownsAvatarMove({ ...engine, player: { ...engine.player, ...no } }), null);
    assert.equal(roofSlideFeature.ownsAvatarMove({ ...engine, acting: () => true }), null);
    const owner = roofSlideFeature.ownsAvatarMove(engine);
    assert.ok(owner);
    engine.holdingDown = false;
    for (let i = 0; i < 6; i += 1) owner.physics(1, engine);
    assert.ok(engine.player.x > at.x && engine.player.rotation > 0);
    assert.equal(owner.input({ jump: true }, engine), 'jumped');
    assert.ok(engine.player.vx > 0 && engine.player.vy < 0 && engine.player.rotation === 0);
    assert.equal(roofSlideFeature.ownsAvatarMove(engine), null);
    roofSlideFeature.onStreetClear(engine);
  });
});

describe('over the rooms of a pitched winter home', () => {
  for (const house of ['cabin', 'ginger']) {
    it(`${house}: a slide down the far side stops on the roof and does not start again there; down the near side it goes over the eave`, () => {
      const home = file(MODEL_HOMES.find((h) => h.house === house && h.street).tsid);
      const platforms = platformsScreen(home);
      const barriers = barriersScreen(home);
      const wall = barriers.find((b) => b.id.includes('far_side'));
      const slideFrom = (x) => {
        const over = platforms.filter((l) => l.slide === true && x >= l.x1 && x <= l.x2);
        const player = { x, y: Math.min(...over.map((l) => platformYAt(l, x))), vx: 0, vy: 0, onGround: true, rotation: 0 };
        const said = [];
        const engine = { platforms, barriers, holdingDown: true, player, acting: () => false, setData: (k, v) => said.push(v), setPlayerAnim() {}, setPlayerGlitchState() {}, applyPlayerFacing() {} };
        for (let i = 0; i < 900; i += 1) {
          const owner = roofSlideFeature.ownsAvatarMove(engine);
          if (!owner) break;
          owner.physics(1, engine);
          if (player.onGround === false) break;
        }
        roofSlideFeature.onStreetClear(engine);
        return { ...player, said };
      };
      for (const x of [3230, 3320, 3460]) {
        const end = slideFrom(x);
        assert.deepEqual(end.said, ['on', 'stopped'], `from ${x}`);
        assert.ok(end.onGround && end.x < wall.x && end.x > wall.x - 20 && end.rotation === 0);
        assert.ok(platforms.some((l) => Math.abs((platformYAt(l, end.x) ?? 1e9) - end.y) < 1), 'on the roof');
      }
      const near = slideFrom(2340);
      assert.ok(near.said.at(-1).startsWith('off:') && near.x < 2200, JSON.stringify(near));
    });
  }
});

describe('the Snow Castle\'s hatch (I1390)', () => {
  it('leads from the loft\'s floor to the battlements of the castle on the street, and back', () => {
    const castle = MODEL_HOMES.find((h) => h.house === 'castle' && h.street);
    const loft = platformsScreen(file(castle.tsid));
    assert.ok(loft.some((l) => Math.abs((platformYAt(l, SNOW_HATCH.x) ?? 1e9) - SNOW_HATCH.floor) <= 3), 'it lets you down on the loft\'s floor');
    const at = castleRoofSpot(street);
    assert.ok(roof('castle').some((l) => at.x > l.x1 && at.x < l.x2 && Math.abs(platformYAt(l, at.x) - at.y) <= 3));
    assert.equal(castleRoofSpot(null), null);
  });
});

describe('Enter on the battlements', () => {
  it('goes down the hatch, never in at the front door under your feet', () => {
    const hatch = { classId: 'model_home_hatch', enterFirst: true };
    const door = { classId: 'street_door' };
    const tree = { classId: 'trant_bean' };
    const lot = { classId: 'quarter_lot', quarterLot: 1126 };
    const of = (...targets) => buildEnterChoices({ near: targets.map((target) => ({ target, distance: 0 })) }).map((c) => c.target);
    assert.deepEqual(of(door, lot, hatch), [hatch]);
    assert.deepEqual(of(door, tree), [tree, door]);
  });
});
