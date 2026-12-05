/**
 * Report #992 (Dr Flavius): the hot spring in Kristel Kaos (The Seams) should lift you. It was a
 * Collision-triggered Physics Changer (items/physics.js, IDOCHLLM1ID23SA) whose position and props
 * were never archived, so nothing on the street touched you there. The census covers all 20
 * changers the location files list (js/physics-changers.js); Oppidan Avenue's four shrink you in
 * the model town (footage QTq-0yyx_JU).
 * On main: js/physics-changers.js does not exist and the spring does nothing (every test fails).
 * Run: node --test tests/physics-changers-992.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { AVATAR_BODY_H, NORMAL_BUFF, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=8d5344ca';
import { platformsScreen, worldToScreen } from '../public/js/street-model.js?v=c2032552';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import('../public/js/physics-changers.js?v=3e5ce031').catch(() => ({}));
const feat = await import('../public/js/features/physics-changers-feature.js?v=5ae28b88').catch(() => ({}));
const {
  KRISTEL_KAOS_TSID, OPPIDAN_AVENUE_TSID, PHYSICS_CHANGERS, PHYSICS_CHANGER_CENSUS,
  addChanger, changerCheck, changersOn, regionScaleAt, stackedChangers,
} = mod;
const { physicsChangersFeature } = feat;
const LOC = [join(root, '../streets/mnt/stos/location_data'), join(homedir(), 'Documents/glitch-audit/streets/mnt/stos/location_data')].find((d) => existsSync(d));
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));

/** A fake engine: the player and the hooks the feature reads. */
function fakeEngine(x, y) {
  const data = {};
  return {
    started: true,
    player: { x, y, baseScale: 1, destroyed: false },
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    setData: (k, v) => { data[k] = v; },
    data,
  };
}

describe('#992 the Kristel Kaos hot spring', () => {
  it('stands in the stump\'s pool: its floor under the steam, between the bowl\'s sides', () => {
    assert.ok(changersOn, 'no physics changers module');
    const [spring] = changersOn(KRISTEL_KAOS_TSID);
    assert.equal(spring.id, 'IDOCHLLM1ID23SA');
    const s = street(KRISTEL_KAOS_TSID);
    const floor = s.platforms.find((p) => p.id === 'plat_1317843356782');
    const left = worldToScreen(s, floor.x1, floor.y1);
    const right = worldToScreen(s, floor.x2, floor.y2);
    assert.ok(spring.x - spring.w / 2 <= left.x && spring.x + spring.w / 2 >= right.x, 'the box spans the pool floor');
    assert.ok(Math.abs(spring.y - left.y) <= 3, `the box sits on the pool floor (${spring.y} vs ${left.y})`);
    if (LOC) assert.match(readFileSync(join(LOC, `L${KRISTEL_KAOS_TSID.slice(1)}.xml`), 'utf8'), /IDOCHLLM1ID23SA" label="Collision-triggered Physics Changer"/);
  });

  it('dropping into the pool throws you up past the floating islands, then you fall back', () => {
    const s = street(KRISTEL_KAOS_TSID);
    const platforms = platformsScreen(s);
    const [spring] = changersOn(KRISTEL_KAOS_TSID);
    const islandTop = Math.min(...s.platforms.filter((p) => p.x2 > -200 && p.x1 < 60 && p.y1 < -1400).map((p) => worldToScreen(s, 0, Math.min(p.y1, p.y2)).y));
    const body = { x: spring.x, y: spring.y - 120, vx: 0, vy: 0, onGround: false };
    let prev = { x: body.x, y: body.y };
    let inside = new Set();
    let effects = {};
    let top = body.y;
    let throws = 0;
    let t = 0;
    for (let f = 0; f < 60 * 8; f += 1, t += 1000 / 60) {
      const g = stackedChangers(effects, t).gravity;
      stepAvatar(body, { dt: 1, buff: { ...NORMAL_BUFF, gravity: g }, platforms, worldW: 2000, worldH: 2000, ground: (x, y, vy) => avatarGround(platforms, x, y, vy ?? 0, { street: s, fallback: 2000 }) });
      const check = changerCheck([spring], prev, { x: body.x, y: body.y }, inside, AVATAR_BODY_H);
      inside = check.inside;
      for (const c of check.entered) { effects = addChanger(effects, c, t); throws += 1; }
      prev = { x: body.x, y: body.y };
      if (throws === 1) top = Math.min(top, body.y);
    }
    assert.ok(throws >= 2, `thrown ${throws} times (lands back in the pool and goes up again, as 2zU1cFB08wc shows)`);
    assert.ok(top < islandTop, `apex feet ${top.toFixed(0)} clear the islands' top ${islandTop}`);
  });

  it('the feature hands you the throw when you walk in (gravity x-2 for 1.8 s)', () => {
    assert.ok(physicsChangersFeature, 'no physics changers feature');
    const [spring] = changersOn(KRISTEL_KAOS_TSID);
    const engine = fakeEngine(spring.x - 200, spring.y);
    physicsChangersFeature.onStreetEnter({ tsid: KRISTEL_KAOS_TSID }, engine);
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.equal(physicsChangersFeature.physics(), null);
    engine.player.x = spring.x;
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(physicsChangersFeature.physics(), { speed: 1, jump: 1, gravity: -2 });
    assert.equal(engine.data.physicsChangerLast, 'IDOCHLLM1ID23SA');
    physicsChangersFeature.onStreetEnter({ tsid: 'GLI32G3NUTD100I' }, engine);
    assert.equal(physicsChangersFeature.physics(), null, 'is_permanent 0: gone when you leave');
  });
});

describe('#992 Oppidan Avenue: the model town', () => {
  it('shrinks you in the city and puts you back in either cave', () => {
    const engine = fakeEngine(400, 850);
    physicsChangersFeature.onStreetEnter({ tsid: OPPIDAN_AVENUE_TSID }, engine);
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.player.baseScale, 1);
    // The left cave's beam (js/seam-teleporters.js) lands you at the city's left end.
    engine.player.x = 1620; engine.player.y = 783;
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.player.baseScale, 0.35);
    assert.equal(physicsChangersFeature.avatarBodyScale(), 0.35);
    engine.player.x = 4380;
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.player.baseScale, 0.35);
    engine.player.x = 5600; engine.player.y = 833;
    physicsChangersFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.player.baseScale, 1);
    assert.equal(physicsChangersFeature.avatarBodyScale(), null);
  });

  it('draws another player small while they stand in the town', () => {
    const changers = changersOn(OPPIDAN_AVENUE_TSID);
    assert.equal(regionScaleAt(changers, 2500, 780), 0.35);
    assert.equal(regionScaleAt(changers, 400, 850), 1);
    assert.equal(physicsChangersFeature.remoteAvatarScale(7, { x: 2500, y: 780 }), 0.35);
    assert.equal(physicsChangersFeature.remoteAvatarScale(7, { x: 400, y: 850 }), null);
  });

  it('every region box covers its part of the street with no gap in the city', () => {
    const [cave1, city1, city2, cave2] = changersOn(OPPIDAN_AVENUE_TSID);
    assert.ok(Math.abs(city1.x + city1.w / 2 - (city2.x - city2.w / 2)) <= 1);
    assert.ok(cave1.x + cave1.w / 2 < city1.x - city1.w / 2 && city2.x + city2.w / 2 < cave2.x - cave2.w / 2);
  });
});

describe('#992 every Collision-triggered Physics Changer on record', () => {
  it('the census names all 20, each once, with what it is in the remake', () => {
    const ids = PHYSICS_CHANGER_CENSUS.flatMap((r) => r.ids);
    assert.equal(ids.length, 20);
    assert.equal(new Set(ids).size, 20);
    for (const r of PHYSICS_CHANGER_CENSUS) {
      assert.ok(['here', 'wired', 'street', 'inert'].includes(r.status), r.label);
      assert.ok(r.how.length > 20, r.label);
      if (r.status === 'here') for (const id of r.ids) assert.ok(PHYSICS_CHANGERS.some((c) => c.id === id), id);
      if (r.status === 'street') assert.ok(street(r.tsid).physics?.setting, `${r.label} has a street setting`);
    }
    if (!LOC) return;
    const onRecord = [];
    for (const f of readdirSync(LOC).filter((n) => /^L.*\.xml$/.test(n))) {
      const xml = readFileSync(join(LOC, f), 'utf8');
      for (const m of xml.matchAll(/tsid="([^"]+)" label="Collision-triggered Physics Changer"/g)) onRecord.push(m[1]);
    }
    assert.deepEqual(onRecord.sort(), [...ids].sort());
  });

  it('Fernucopia\'s changer is the whistle stand the puzzle triggers rebuilt', () => {
    const t = JSON.parse(readFileSync(join(root, 'public/assets/content/puzzle-triggers.json'), 'utf8')).streets.GHVQMS17V813FN7;
    assert.ok(t.triggers.some((x) => x.id === 'whistle_stand' && x.onEnter.includes('jet_pack_01')));
  });

  it('a changer that removes CTPC effects clears the others; percentages average as makeStackedPhysics does', () => {
    const a = { id: 'a', set: { gravity: -2 }, durationMs: 1000, removesOthers: true };
    const b = { id: 'b', set: { gravity: 0.5, pc_scale: 0.5 }, durationMs: 0, removesOthers: false };
    let e = addChanger({}, a, 0);
    e = addChanger(e, b, 10);
    assert.deepEqual(Object.keys(e), ['a', 'b']);
    assert.equal(stackedChangers(e, 20).gravity, (-2 + 0.5) / 2);
    assert.equal(stackedChangers(e, 2000).gravity, 0.5, 'a ended after its duration');
    assert.deepEqual(Object.keys(addChanger(e, a, 30)), ['a']);
  });
});
