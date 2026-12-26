import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { avatarHeadReach, headCeiling, isSolidFromBelow } from '../public/js/street-model.js?v=4ded635c';
import {
  BOG_APARTMENT_STYLES,
  bogApartmentCeilingLines,
  bogApartmentFloorLines,
  bogStyleSpec,
  bogUpperEarthMaskPoints,
} from '../public/js/bog-apartment.js?v=0be8c568';
import {
  listTransformVerbs,
  runTransform,
  transformAffordableMax,
  transformCheck,
} from '../public/js/item-transforms.js?v=70f9f909';
import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { advanceCubimalRacer, cubimalRacePlanks, ensureCubimalItems } from '../public/js/cubimals.js?v=82649e36';
import { cubimalRaceFeature } from '../public/js/features/cubimal-race-feature.js?v=6ed00291';
import { cubimalBattleFeature } from '../public/js/features/cubimal-battle-feature.js?v=7b16480c';

ensureCubimalItems();

describe('#1769: Firebog apartment ceiling collision and upper earth mask', () => {
  it('isSolidFromBelow falls back to pc_perm and every Bog apartment ceiling is solid from below', () => {
    assert.equal(isSolidFromBelow({ pc_perm: 1 }), true);
    assert.equal(isSolidFromBelow({ pc_perm: null }), true);
    assert.equal(isSolidFromBelow({ pc_perm: -1 }), false);
    assert.equal(isSolidFromBelow({ pc_perm: 0 }), false);

    for (const style of BOG_APARTMENT_STYLES) {
      const ceilings = bogApartmentCeilingLines(style);
      assert.ok(ceilings.length > 0, `${style} should have ceilings`);
      for (const c of ceilings) {
        assert.equal(isSolidFromBelow(c), true, `${style} ceiling ${c.id} must stop a rising head`);
        assert.equal(c.pcPerm, 1, `${style} ceiling ${c.id} should populate pcPerm`);
      }
    }
  });

  it('headCeiling stops a rising jump in stacked upper pod (x=616, y=294) below inner ceiling y=54', () => {
    const plats = [...bogApartmentFloorLines('stacked'), ...bogApartmentCeilingLines('stacked')];
    const head = avatarHeadReach(1);
    const stopY = headCeiling(plats, 616, 294, 616, 100, head);
    assert.equal(stopY, 54 + head.reach, 'jump must stop at stacked upper ceiling + head reach (165)');
  });

  it('bogUpperEarthMaskPoints covers above every upper pod without intruding into pod interiors or cellar', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const pts = bogUpperEarthMaskPoints(spec);
      assert.ok(pts.length >= 12, `${style} should build an upper earth mask polygon`);
      const cellarY = spec.cellarMask?.y ?? 400;
      for (let i = 4; i < pts.length; i += 2) {
        const x = pts[i];
        const y = pts[i + 1];
        assert.ok(y < cellarY, `${style} mask point y=${y} must stay above cellarMask.y=${cellarY}`);
        for (const pod of spec.pods) {
          const { x: ix, y: iy, w: iw, r } = pod.inner;
          if (x > ix + r && x < ix + iw - r && pod.inner.y < cellarY - 60) {
            assert.ok(y <= iy + 0.1, `${style} mask at x=${x} must not dip into ${pod.id} inner top ${iy} (got ${y})`);
          }
        }
      }
    }
  });
});

describe('#1770: Milk/butter/cheese transform energy safety and pack Max cap', () => {
  it('refuses exact-energy batches on shake/compress/age/poke so energy never drops to 0', () => {
    const cases = [
      { item: 'milk_butterfly', verb: 'shake', count: 5, energy: 10, expectedMax: 4 }, // 2e each -> 5*2=10 lethal, 4*2=8 safe
      { item: 'butterfly_butter', verb: 'compress', count: 5, energy: 25, expectedMax: 4 }, // 5e each -> 5*5=25 lethal
      { item: 'cheese', verb: 'age', count: 4, energy: 20, expectedMax: 3 }, // 5e each
      { item: 'cheese_stinky', verb: 'age', count: 3, energy: 30, expectedMax: 2 }, // 10e each
      { item: 'cheese_very_stinky', verb: 'age', count: 2, energy: 40, expectedMax: 1 }, // 20e each
    ];
    for (const c of cases) {
      const inv = createInventory();
      addItem(inv, c.item, 20);
      const pc = { energy: c.energy, mood: 100 };
      const lethal = transformCheck(c.item, c.verb, c.count, inv, pc, []);
      assert.equal(lethal.ok, false, `${c.item}:${c.verb} x${c.count} at ${c.energy} energy must be refused`);
      assert.equal(
        transformAffordableMax(c.item, c.verb, 20, pc, []),
        c.expectedMax,
        `${c.item}:${c.verb} affordableMax at ${c.energy} energy`
      );
      const verbs = listTransformVerbs(c.item, inv, pc, [], { stackCount: 20 });
      const row = verbs.find((v) => String(v.id || '').includes(`:${c.verb}:`)) || verbs[0];
      assert.ok(row?.count, `${c.item}:${c.verb} should expose count metadata`);
      assert.equal(row.count.affordableMax, c.expectedMax, `${c.item}:${c.verb} count.affordableMax`);

      const safe = runTransform(c.item, c.verb, c.expectedMax, inv, pc, [], () => 0.5);
      assert.equal(safe.ok, true, `${c.item}:${c.verb} x${c.expectedMax} should succeed`);
      assert.ok(pc.energy >= 1, `${c.item}:${c.verb} must leave at least 1 energy (got ${pc.energy})`);
    }

    // Single-action poke (10e) refuses exact 10 energy and succeeds at 11 energy leaving 1 energy.
    const inv = createInventory();
    addItem(inv, 'cheese_very_stinky', 2);
    assert.equal(transformCheck('cheese_very_stinky', 'poke', 1, inv, { energy: 10, mood: 100 }, []).ok, false);
    const pc11 = { energy: 11, mood: 100 };
    assert.equal(runTransform('cheese_very_stinky', 'poke', 1, inv, pc11, [], () => 0.5).ok, true);
    assert.equal(pc11.energy, 1);
  });

  it('caps milk_butterfly shake Max to floor((energy - 1) / 2) when carrying a full stack', () => {
    const inv = createInventory();
    addItem(inv, 'milk_butterfly', 50);
    const pc = { energy: 100, mood: 100 };
    const [shake] = listTransformVerbs('milk_butterfly', inv, pc, [], { stackCount: 50 });
    assert.equal(shake.count.max, 50);
    assert.equal(shake.count.affordableMax, 49, '49 * 2 = 98 energy, leaving 2 energy alive instead of dying at 50 * 2 = 100');
  });
});

function makeCubimalEngine({ streetTsid = 'RH_HOME_INT', home = true, editMode = null, client = null } = {}) {
  const inv = createInventory();
  addItem(inv, 'npc_cubimal_chick', 2);
  const toasts = [];
  const registered = [];
  const engine = {
    started: true,
    mode: client ? 'multiplayer' : 'solo',
    streetTsid,
    inv,
    player: { x: 400, y: 300, facing: 1 },
    platforms: [{ x1: 0, y1: 300, x2: 2000, y2: 300, pc_perm: -1 }],
    worldW: 2000,
    entityLayer: { addChild() {} },
    fxLayer: { addChild() {} },
    PIXI: {
      Container: class { constructor() { this.children = []; } addChild(c) { this.children.push(c); } destroy() { this.destroyed = true; } },
      AnimatedSprite: class { constructor() { this.anchor = { set() {} }; this.scale = { set() {} }; } gotoAndStop() {} play() {} destroy() { this.destroyed = true; } },
      Graphics: class { clear() { return this; } circle() { return this; } fill() { return this; } destroy() { this.destroyed = true; } },
      Texture: { EMPTY: {} },
    },
    busy({ ignoreHome = false, ignoreInstance = false } = {}) {
      if (home && !ignoreHome) return true;
      if (streetTsid.startsWith('MPH_') && !ignoreInstance) return true;
      return false;
    },
    query(name) {
      if (name === 'homeEditMode') return editMode;
      if (name === 'realtimeClient') return client;
      return null;
    },
    param: () => null,
    register(t) { registered.push(t); return t; },
    unregister(t) { const i = registered.indexOf(t); if (i >= 0) registered.splice(i, 1); },
    toast: (m) => toasts.push(m),
    playSound() {},
    addActivity() {},
    refreshPack() {},
    save() {},
    setState() {},
  };
  return { engine, toasts, registered };
}

describe('#1774: Cubimal racing and battles work in owned and visited homes', () => {
  it('allows racing at home (interior/yard) and in visited homes (MPH_*), but still blocks Decorate/Cultivate mode', () => {
    const own = makeCubimalEngine({ streetTsid: 'RH_HOME_INT', home: true, editMode: null });
    cubimalRaceFeature.restore({}, own.engine);
    assert.equal(cubimalRaceFeature.runPackVerb('npc_cubimal_chick', 'cubimal_race', own.engine), true);
    assert.equal(countItem(own.engine.inv, 'npc_cubimal_chick'), 1);
    assert.equal(own.toasts.length, 0);
    cubimalRaceFeature.onStreetClear(own.engine);

    const visit = makeCubimalEngine({ streetTsid: 'MPH_42_IN', home: false, editMode: null });
    cubimalRaceFeature.restore({}, visit.engine);
    assert.equal(cubimalRaceFeature.runPackVerb('npc_cubimal_chick', 'cubimal_race', visit.engine), true);
    assert.equal(countItem(visit.engine.inv, 'npc_cubimal_chick'), 1);
    cubimalRaceFeature.onStreetClear(visit.engine);

    const deco = makeCubimalEngine({ streetTsid: 'RH_HOME_INT', home: true, editMode: 'decorate' });
    cubimalRaceFeature.restore({}, deco.engine);
    cubimalRaceFeature.runPackVerb('npc_cubimal_chick', 'cubimal_race', deco.engine);
    assert.equal(countItem(deco.engine.inv, 'npc_cubimal_chick'), 2);
    assert.deepEqual(deco.toasts, ['Not right now.']);
  });

  it('allows cubimal battles at home and in visited homes, while still blocking Decorate mode', () => {
    const own = makeCubimalEngine({ streetTsid: 'RH_HOME_EXT', home: true, editMode: null });
    cubimalBattleFeature.restore({}, own.engine);
    assert.equal(cubimalBattleFeature.runPackVerb('npc_cubimal_chick', 'cubimal_battle_p', own.engine), true);
    assert.equal(countItem(own.engine.inv, 'npc_cubimal_chick'), 1);
    cubimalBattleFeature.onStreetClear(own.engine);

    const deco = makeCubimalEngine({ streetTsid: 'RH_HOME_EXT', home: true, editMode: 'cultivate' });
    cubimalBattleFeature.restore({}, deco.engine);
    cubimalBattleFeature.runPackVerb('npc_cubimal_chick', 'cubimal_battle_p', deco.engine);
    assert.equal(countItem(deco.engine.inv, 'npc_cubimal_chick'), 2);
    assert.equal(deco.toasts.length, 1);
  });

  it('accepts online cubi_races and cubi_fighters snapshots keyed by server home street (HOUSE_42) while client streetTsid is RH_HOME_INT', () => {
    const handlers = new Map();
    const client = {
      state: 'online',
      street: 'HOUSE_42',
      me: { id: 1 },
      on(kind, fn) {
        if (!handlers.has(kind)) handlers.set(kind, []);
        handlers.get(kind).push(fn);
        return () => {};
      },
      send() { return true; },
    };
    const { engine, registered } = makeCubimalEngine({ streetTsid: 'RH_HOME_INT', home: true, client });
    cubimalRaceFeature.restore({}, engine);
    cubimalRaceFeature.onTick(16, 0, engine);
    cubimalBattleFeature.restore({}, engine);
    cubimalBattleFeature.onTick(16, 0, engine);

    for (const fn of handlers.get('msg:cubi_races') || []) {
      fn({ street: 'HOUSE_42', races: [{ id: 'r1', owner: 9, name: 'Ada', c: 'npc_cubimal_chick', x: 500, y: 300, speed: 40, secs: 4, ago: 0 }] });
    }
    assert.ok(registered.some((r) => r.classId === 'cubimal_racer'), 'online home cubi_races snapshot must register other player racer');

    for (const fn of handlers.get('msg:cubi_fighters') || []) {
      fn({ street: 'HOUSE_42', fighters: [{ id: 9, owner: 9, c: 'npc_cubimal_chick', label: 'Chick Cubimal Lvl.1', level: 1, style: 'p', x: 600, y: 300, state: 'waiting', ego: 10, vs: 0 }] });
    }
    assert.ok(registered.some((r) => r.classId === 'cubimal_fighter'), 'online home cubi_fighters snapshot must register other player fighter');

    // Stale snapshot from a different street must still be ignored.
    const countBefore = registered.length;
    for (const fn of handlers.get('msg:cubi_races') || []) {
      fn({ street: 'HOME_99', races: [] });
    }
    assert.equal(registered.length, countBefore, 'stale snapshot for another street must not clear current home racers');
    cubimalRaceFeature.onStreetClear(engine);
    cubimalBattleFeature.onStreetClear(engine);
  });
});

describe('#1775: Cubimals race in the direction the player is facing', () => {
  it('cubimalRacePlanks and advanceCubimalRacer support left-facing races (dir = -1)', () => {
    assert.equal(cubimalRacePlanks(1000, 625, -1), 3.75);
    assert.equal(cubimalRacePlanks(1000, 1200, -1), 0);
    const surface = (x) => (x >= 250 && x <= 1800 ? 300 : null);
    const run = advanceCubimalRacer({ x: 1000, y: 300, dir: -1 }, 600, surface, 200);
    assert.deepEqual(run, { x: 600, y: 300, blocked: false });
    const edge = advanceCubimalRacer({ x: 400, y: 300, dir: -1 }, 100, surface, 200);
    assert.deepEqual(edge, { x: 250, y: 300, blocked: true });
    const margin = advanceCubimalRacer({ x: 400, y: 300, dir: -1 }, 50, () => 300, 200);
    assert.deepEqual(margin, { x: 200, y: 300, blocked: true });
  });

  it('races left with flipped sprite and sends dir:-1 when player is facing left', () => {
    const sent = [];
    const client = {
      state: 'online',
      street: 'GA5A',
      me: { id: 1 },
      on: () => () => {},
      send(kind, payload) { sent.push({ kind, payload }); return true; },
    };
    const { engine, registered } = makeCubimalEngine({ streetTsid: 'GA5A', home: false, client });
    engine.player.x = 1200;
    engine.player.facing = 'left';
    const data = {};
    engine.setData = (k, v) => { data[k] = v; };
    engine.param = (k) => (k === 'cubimalracespeed' ? '50' : k === 'cubimalracesecs' ? '4' : null);
    const realNow = Date.now;
    let t = 1_000_000;
    Date.now = () => t;
    try {
      cubimalRaceFeature.restore({}, engine);
      assert.equal(cubimalRaceFeature.runPackVerb('npc_cubimal_chick', 'cubimal_race', engine), true);
      const racer = registered.find((r) => r.classId === 'cubimal_racer');
      assert.ok(racer?.sprite, 'racer sprite must be registered');
      assert.ok(racer.sprite.scale.x < 0, 'left-facing racer sprite must flip scale.x < 0');
      const raceMsg = sent.find((m) => m.kind === 'cubi_race');
      assert.equal(raceMsg?.payload?.dir, -1, 'online cubi_race must broadcast dir: -1');

      t += 2000;
      cubimalRaceFeature.onTick(16, t, engine);
      t += 4000;
      cubimalRaceFeature.onTick(16, t, engine);
      assert.equal(racer.sprite.x, 800, '50 speed * 2 px/s * 4s = 400px left from 1200 -> 800');
      assert.equal(data.cubimalRacePlanks, '4');
      cubimalRaceFeature.onStreetClear(engine);
    } finally {
      Date.now = realNow;
    }
  });
});
