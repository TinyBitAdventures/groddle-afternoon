/**
 * The Snow Castle's own roof (I1620): battlements, a flat place for the chimney and the hatch, and a turret a plain jump reaches,
 * by the game's own step; the hatch between it and the loft; and the way down the chimney into the great room (I1619).
 * Run: node --test tests/snow-castle-roof-i1620.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=69c3b8bb';
import { balconyJumpFeature, _resetBalconyJump } from '../public/js/features/balcony-jump-feature.js?v=43fe1955';
import { modelHomeFeature } from '../public/js/features/model-home-feature.js?v=49df4967';
import { floorBetween } from '../public/js/reach.js?v=1cb48301';
import { chimneyAt, CHIMNEY_CLIMB } from '../public/js/snow-chimney.js?v=57ac48e3';
import { CHIMNEY_ART, SNOW_WAY_CLASS, hangSnowWays, snowWayVerbs, snowWays } from '../public/js/snow-hatch.js?v=f1453098';
import { SNOW_HATCH, SNOW_HEARTH, SNOW_ROOFS, SNOW_SHOW_HOMES, snowChimney } from '../public/js/snow-homes.js?v=2b7b128e';
import { barriersScreen, platformYAt, platformsScreen } from '../public/js/street-model.js?v=f049b36b';

const pub = join(import.meta.dirname, '../public');
const read = (tsid) => JSON.parse(readFileSync(join(pub, `assets/streets/${tsid}.json`), 'utf8'));
const show = (house) => read(SNOW_SHOW_HOMES.find((h) => h.house === house).tsid);

const street = show('castle');
const [W, H] = street.bounds && [street.bounds.r - street.bounds.l, street.bounds.b - street.bounds.t];
const platforms = platformsScreen(street);
const barriers = barriersScreen(street);
const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { bottom: H });
const drive = (x, y, keys, frames = 900, until = () => false) => {
  const b = { x, y, vx: 0, vy: 0, onGround: true };
  for (let i = 0; i < frames; i += 1) {
    const k = keys(b, i);
    steerBody(b, k.dir || 0, NORMAL_BUFF);
    if (k.jump && b.onGround) Object.assign(b, { vy: JUMP_SPEED * Number(k.jump), onGround: false, tripleJumping: Number(k.jump) > 1 });
    stepAvatar(b, { platforms, barriers, worldW: W, worldH: H, ground });
    if (until(b)) break;
  }
  return b;
};
const castle = SNOW_ROOFS.castle;
const floor = castle.up[0][1];
const [corner, turret] = castle.more.map((pts) => pts[0][1]);

// js/textures.js takes the page's own.
globalThis.PIXI = { Texture: class { constructor(o) { Object.assign(this, o); } }, ImageSource: class { on() {} once() {} }, TextureSource: class { on() {} once() {} }, Rectangle: class {}, Assets: { load: async () => null } };

describe('the Snow Castle\'s battlements', () => {
  it('are level from end to end, and the turret\'s wall stops a walk', () => {
    const far = drive(2360, floor, () => ({ dir: 1 }));
    assert.ok(far.onGround && far.y === floor && far.x > 3200 && far.x < 3242, `${far.x}, ${far.y}`);
  });

  it('a plain jump at the turret gets you up on it, and you walk back down', () => {
    let up = 0;
    for (let x = 3130; x < 3236; x += 10) {
      const b = drive(x, floor, (_, i) => ({ dir: 1, jump: i === 0 }), 120);
      if (b.onGround && b.y === turret) up += 1;
    }
    assert.ok(up >= 5, `from ${up} places`);
    const down = drive(3330, turret, () => ({ dir: -1 }), 120, (b) => b.onGround && b.y === floor);
    assert.equal(down.y, floor);
  });

  it('nobody gets off its far side, at a walk or the highest jump, from the turret, the battlements or the loft', () => {
    for (const jump of [0, 1, 1.42, 1.8, 2.2]) {
      for (const [x, y] of [[3220, turret], [3330, turret], [3420, turret], [3000, floor], [3180, floor], [3230, floor], [2600, 870], [3000, 870], [3200, 870], [3300, 870]]) {
        for (const held of [20, 60, 900]) {
          const b = drive(x, y, (_, i) => ({ dir: i < held ? 1 : 0, jump: i === 0 && jump }), 900);
          assert.ok(b.onGround && b.x <= castle.end && [turret, floor, 870].includes(Math.round(b.y)), `jump ${jump} from ${x}, ${y} held ${held}: ${b.x}, ${b.y}`);
        }
      }
    }
  });

  it('off the near end you drop past the corner tower to the balcony, or onto the tower if you turn back', () => {
    const past = drive(2400, floor, () => ({ dir: -1 }), 900, (q) => q.onGround && q.y > corner);
    assert.ok(past.onGround && past.y >= 860 && past.y <= 870, `${past.x}, ${past.y}`);
    const onto = drive(2400, floor, (q) => ({ dir: q.y > floor ? 1 : -1 }), 900, (q) => q.onGround && q.y > floor);
    assert.equal(onto.y, corner);
  });

  it('from the balcony the smallest Triple Jump gets you onto the corner tower', () => {
    let up = 0;
    for (let x = 2100; x < 2330; x += 15) if (drive(x, 866, (_, i) => ({ dir: i < 30 ? 1 : 0, jump: i === 0 && 1.42 }), 200).y === corner) up += 1;
    assert.ok(up >= 3, `from ${up} places`);
  });

  it('the art: its own strips of the house and the chimney by itself', () => {
    for (const s of [CHIMNEY_ART.src, ...[3, 4, 5].map((n) => `assets/home-interiors/snow-home/castle/snow_home_shell_${n}.webp`)]) assert.ok(existsSync(join(pub, s)), s);
  });
});

describe('the ways over the rooms', () => {
  it('a hatch in the castle only; a chimney in all but the Gingerbread House, whose way is only down', () => {
    assert.deepEqual(['igloo', 'castle', 'cabin', 'ginger'].map((h) => snowWays(h).map((w) => w.way)), [['chimney'], ['up', 'in', 'chimney'], ['chimney'], []]);
  });

  it('each lets you out on a floor, and is out of reach through the roof', () => {
    for (const { house } of SNOW_SHOW_HOMES) {
      const lines = platformsScreen(show(house));
      const on = (x, y) => lines.some((l) => Math.abs((platformYAt(l, x) ?? 1e9) - y) <= 3);
      const roofAt = (x) => Math.min(...lines.filter((l) => l.roof && x >= l.x1 && x <= l.x2).map((l) => platformYAt(l, x)));
      for (const w of snowWays(house)) {
        assert.ok(on(w.to.x, w.to.y), `${house} ${w.way}`);
        if (w.way === 'up') continue;
        assert.ok(floorBetween(lines, w.x, 870, w.x, w.y), `${house} ${w.way} from the loft`);
        for (const side of [-60, 40]) assert.equal(floorBetween(lines, w.x + side, roofAt(w.x + side), w.x, w.y), null, `${house} ${w.way} from beside it`);
      }
    }
  });

  it('the hatch and the chimney stand on the flat place, clear of each other', () => {
    const { roof } = SNOW_HATCH;
    assert.equal(roof.y, floor);
    assert.ok(roof.x - 30 > snowChimney('castle').x + 58, 'the hatch is clear of the chimney');
  });

  const engineAt = (x, y) => {
    class Node {
      constructor() { this.children = []; this.position = { set: (a, b) => Object.assign(this, { x: a, y: b }) }; this.anchor = { set() {} }; }
      addChild(c) { this.children.push(c); return c; }
      destroy() { this.destroyed = true; }
      rect() { return this; } ellipse() { return this; } fill() { return this; }
    }
    const said = {};
    const targets = [];
    return { PIXI: { Container: Node, Graphics: Node, Sprite: Node, Texture: { EMPTY: {}, from: () => ({}) }, Assets: { load: async () => null } }, entityLayer: new Node(), said, targets, player: { x, y }, snaps: 0,
      register(t) { targets.push(t); return t; }, setData(k, v) { said[k] = v; }, snapCamera() { this.snaps += 1; }, playSound() {}, setPlayerAnim() {} };
  };

  it('the hatch: up over the loft, and in again under it, with one verb each', () => {
    const engine = engineAt(2680, 870);
    const way = (w) => ({ featureId: 'model-home', classId: SNOW_WAY_CLASS, state: { way: snowWays('castle').find((q) => q.way === w) } });
    assert.deepEqual(modelHomeFeature.verbsFor(way('up')).map((v) => v.label), ['Climb out onto the roof']);
    assert.ok(modelHomeFeature.runVerb(way('up'), 'snow_way', engine));
    assert.deepEqual([engine.player.x, engine.player.y, engine.snaps], [SNOW_HATCH.roof.x, floor, 1]);
    assert.ok(modelHomeFeature.runVerb(way('in'), 'snow_way', engine));
    assert.deepEqual([engine.player.x, engine.player.y], [SNOW_HATCH.x, SNOW_HATCH.floor]);
  });

  it('the chimney: in feet first, out on the hearth; nobody else moves you meanwhile, and leaving drops it', () => {
    const [way] = snowWays('cabin');
    assert.deepEqual(snowWayVerbs({ classId: SNOW_WAY_CLASS, state: { way } }).map((v) => v.label), ['Climb down the chimney']);
    const from = { x: 2540, y: 440 };
    const seen = [];
    for (let t = 0; t <= CHIMNEY_CLIMB.hop + CHIMNEY_CLIMB.sink; t += 1) seen.push(chimneyAt(t, from, way.mouth));
    assert.deepEqual([seen[0].x, seen[0].y], [from.x, from.y]);
    assert.ok(seen.at(-1).done && seen.at(-1).y - 115 >= way.mouth.y, 'the whole of you is in it');
    const target = { classId: SNOW_WAY_CLASS, state: { way } };
    const owner = () => modelHomeFeature.ownsAvatarMove();
    const engine = engineAt(from.x, from.y);
    assert.equal(owner(), null);
    assert.ok(modelHomeFeature.runVerb(target, 'snow_way', engine));
    assert.equal(modelHomeFeature.runVerb(target, 'snow_way', engine), false, 'one at a time');
    assert.ok(owner());
    engine.PIXI = null; // the puffs need the real thing
    for (let i = 0; i < 200 && owner(); i += 1) owner().physics(1, engine);
    assert.equal(owner(), null);
    assert.deepEqual([engine.player.x, engine.player.y, engine.said.snowChimney, engine.snaps], [SNOW_HEARTH.x, SNOW_HEARTH.y, 'out', 1]);
    const other = engineAt(from.x, from.y);
    modelHomeFeature.runVerb(target, 'snow_way', other);
    modelHomeFeature.onStreetClear(other);
    assert.equal(owner(), null);
    assert.ok(other.entityLayer.children.every((c) => c.destroyed));
  });

  it('neither is a jump off a roof, which has its own thump and smile', () => {
    _resetBalconyJump();
    const engine = engineAt(SNOW_HATCH.roof.x, floor);
    const faces = [];
    Object.assign(engine, { platforms, street, streetTsid: street.tsid, playEmotion: (f) => faces.push(f), query: (name, ...args) => balconyJumpFeature[name]?.(...args) });
    engine.player.onGround = true;
    balconyJumpFeature.onTick(16, 0, engine);
    modelHomeFeature.runVerb({ classId: SNOW_WAY_CLASS, state: { way: snowWays('castle')[1] } }, 'snow_way', engine);
    balconyJumpFeature.onTick(16, 16, engine);
    assert.deepEqual(faces, []);
    Object.assign(engine.player, { x: 2900, y: floor });
    balconyJumpFeature.onTick(16, 32, engine);
    Object.assign(engine.player, { x: 1000, y: 1285 });
    balconyJumpFeature.onTick(16, 48, engine);
    assert.deepEqual(faces, ['happy'], 'a jump off still has them');
  });

  it('hang in a home with what answers for them', () => {
    const engine = engineAt(0, 0);
    hangSnowWays(engine, 'castle');
    assert.deepEqual(engine.targets.map((t) => [t.featureId, t.classId, t.firstVerb]), Array(3).fill(['model-home', SNOW_WAY_CLASS, true]));
    assert.deepEqual(hangSnowWays(engine, 'ginger'), []);
  });
});
