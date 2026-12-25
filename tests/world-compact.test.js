import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { compactWorldForSave } from '../public/js/world-compact.js?v=c7b92729';
import {
  createPlayerSave,
  normalizeWorldSnapshot,
  parsePlayerSave,
  serializePlayerSave,
  stringifyCreatedSave,
} from '../public/js/player-save.js?v=4f381bd6';
import { resetStreetQuoinsForNewDay } from '../public/js/quoins.js?v=b62bc1e6';

describe('world-compact: lossless playerState.world compaction', () => {
  it('preserves RH_HOME_* homes, current street, all visited street keys, personal features, jarFlies, player pets, and today daily limits in multiplayer', () => {
    const world = {
      streets: {
        RH_HOME_EXT: {
          gardens: { default: { gardenType: 'default', cols: 2, rows: 2, plots: {} } },
          trees: [{ classId: 'trant_fruit', state: { maturity: 10, fruitCount: 50 } }],
          rocks: [{ classId: 'rock_metal_1', rock: { chunksRemaining: 10, chunksMax: 50 } }],
          features: {
            patches: { plots: { 'patch:0': { state: 'tree' } } },
            'animal-husbandry': { animals: [{ id: 'a1', classId: 'npc_piggy' }], sticks: [], machines: [] },
            'resource-nodes': { nodes: { 'dirt_pile:0': { totalHarvests: 12 } }, jarFlies: [] },
          },
        },
        RH_HOME_TREE_1: {
          features: {
            'animal-husbandry': { animals: [{ id: 'a2', classId: 'npc_chicken' }] },
          },
        },
        // Current public street: kept verbatim while standing on it.
        GA5CURRENT: {
          trees: [{ classId: 'trant_bean', state: { maturity: 7, fruitCount: 12 } }],
          rocks: [{ classId: 'rock_sparkly_1', rock: { chunksRemaining: 42, chunksMax: 50 } }],
          features: { 'street-visits': { visits: 2, lastAt: 1798000000 } },
        },
        // Visited public street with stale server ecology + personal features + today's node + jarFly.
        GLI2V0UN7RD1T2J: {
          gardens: { default: { gardenType: 'default', cols: 2, rows: 2, plots: {} } },
          trees: [{ classId: 'trant_fruit', state: { maturity: 10, fruitCount: 282 } }],
          rocks: [{ classId: 'rock_metal_1', rock: { chunksRemaining: 50, chunksMax: 50 } }],
          collectedQuoins: [0, 2],
          quoinRespawn: { 0: 1798000500 },
          features: {
            'street-visits': { visits: 14, lastAt: 1798090000 },
            crabs: { heard: ['musicblock_b_brown_01'] },
            'enchanted-forest': { trees: { 0: { totalHarvests: 3 } } },
            'heli-kitties': { seen: true },
            'street-furniture': { chair: 1 },
            'tree-death': { replaced: { 7: { classId: 'wood_tree' } } },
            patches: { plots: { 'patch:0': { state: 'empty' } } },
            'rook-attack': { active: true },
            'machine-rooms': { step: 2 },
            'resource-nodes': {
              nodes: {
                'dirt_pile:0': { dayKey: '126-01-08', dailyCounts: { dig: 5 }, totalHarvests: 22 },
                'dirt_pile:1': { dayKey: '126-03-17', dailyCounts: { dig: 3 }, totalHarvests: 8 },
                'peat_bog:0': { dayKey: '', dailyCounts: {}, totalHarvests: 0 },
              },
              jarFlies: [{ n: 1, x: 500, y: -120 }],
            },
            'animal-husbandry': {
              batterflies: { 'batterfly:0': { mood: 1 } },
              guano: [],
              plops: [],
              animals: [{ id: 'a1', classId: 'npc_butterfly', x: 1833 }],
              sticks: [],
              machines: [],
            },
          },
        },
        // Visited public street with ONLY empty stubs and server ecology.
        GLIOEMPTY1: {
          gardens: {},
          trees: [{ classId: 'trant_egg', state: { maturity: 10 } }],
          rocks: [{ classId: 'rock_dullite_1', rock: { chunksRemaining: 50, chunksMax: 50 } }],
          collectedQuoins: [],
          quoinRespawn: {},
          features: {
            'street-visits': { visits: 1, lastAt: 1797000000 },
            'resource-nodes': { nodes: {}, jarFlies: [] },
            'animal-husbandry': { batterflies: {}, guano: [], plops: [], animals: [], sticks: [], machines: [] },
            patches: { plots: {} },
          },
        },
      },
      animals: {
        'RH_HOME_EXT:npc_piggy:0': { classId: 'npc_piggy', state: { petCount: 5, petUsesToday: 0 } },
        'GA5CURRENT:npc_piggy:0': { classId: 'npc_piggy', state: { petCount: 0, petUsesToday: 0 } },
        'GLI2V0UN7RD1T2J:npc_chicken:0': { classId: 'npc_chicken', state: { squeezed: 12, squeezedToday: 0, squeezeUsesToday: 0, userName: 'Rooster Cogburn' } },
        'GLI2V0UN7RD1T2J:npc_chicken:1': { classId: 'npc_chicken', state: { squeezed: 15, squeezedToday: 3, squeezeUsesToday: 3 } },
        'GLIOEMPTY1:npc_piggy:0': { classId: 'npc_piggy', state: { petted: false, nibbled: false, petCount: 0, petUsesToday: 0, hunger: 0 } },
      },
    };

    const snapshotBefore = JSON.stringify(world);
    const out = compactWorldForSave(world, {
      mode: 'multiplayer',
      todayKey: '126-03-17',
      keepStreet: 'GA5CURRENT',
    });

    // Non-mutating: live in-memory persistentWorldState is completely untouched.
    assert.equal(JSON.stringify(world), snapshotBefore);

    // 1. Owned homes preserved verbatim.
    assert.deepEqual(out.streets.RH_HOME_EXT, world.streets.RH_HOME_EXT);
    assert.deepEqual(out.streets.RH_HOME_TREE_1, world.streets.RH_HOME_TREE_1);

    // 2. Current street preserved verbatim.
    assert.deepEqual(out.streets.GA5CURRENT, world.streets.GA5CURRENT);

    // 3. Every visited street key stays present with its visit history & personal features.
    assert.deepEqual(Object.keys(out.streets).sort(), ['GA5CURRENT', 'GLI2V0UN7RD1T2J', 'GLIOEMPTY1', 'RH_HOME_EXT', 'RH_HOME_TREE_1']);
    const pub = out.streets.GLI2V0UN7RD1T2J;
    assert.equal(pub.rocks, undefined);
    assert.equal(pub.trees, undefined);
    assert.equal(pub.gardens, undefined);
    assert.equal(pub.collectedQuoins, undefined);
    assert.deepEqual(pub.features['street-visits'], { visits: 14, lastAt: 1798090000 });
    assert.deepEqual(pub.features.crabs, { heard: ['musicblock_b_brown_01'] });
    assert.deepEqual(pub.features['enchanted-forest'], { trees: { 0: { totalHarvests: 3 } } });
    assert.deepEqual(pub.features['heli-kitties'], { seen: true });
    assert.deepEqual(pub.features['street-furniture'], { chair: 1 });
    assert.deepEqual(pub.features['tree-death'], { replaced: { 7: { classId: 'wood_tree' } } });
    // Server-owned features stripped.
    assert.equal(pub.features.patches, undefined);
    assert.equal(pub.features['rook-attack'], undefined);
    assert.equal(pub.features['machine-rooms'], undefined);
    // Resource nodes: keeps today's dailyCounts + jarFlies, drops past-day & untouched nodes.
    assert.deepEqual(Object.keys(pub.features['resource-nodes'].nodes), ['dirt_pile:1']);
    assert.deepEqual(pub.features['resource-nodes'].jarFlies, [{ n: 1, x: 500, y: -120 }]);
    // Animal husbandry: keeps player-placed animals, strips server batterflies and empty arrays.
    assert.deepEqual(pub.features['animal-husbandry'], { animals: [{ id: 'a1', classId: 'npc_butterfly', x: 1833 }] });

    // Empty-stub street shrinks down to ONLY street-visits.
    assert.deepEqual(out.streets.GLIOEMPTY1, { features: { 'street-visits': { visits: 1, lastAt: 1797000000 } } });

    // Animals: keeps RH_HOME_*, current street, and today's active chicken; drops past-day & untouched public animals.
    assert.deepEqual(Object.keys(out.animals).sort(), [
      'GA5CURRENT:npc_piggy:0',
      'GLI2V0UN7RD1T2J:npc_chicken:1',
      'RH_HOME_EXT:npc_piggy:0',
    ]);
  });

  it('in solo mode preserves local public street trees/rocks/nodes/touched animals while dropping empty stubs and untouched default animals', () => {
    const world = {
      streets: {
        GSOLO1: {
          trees: [{ classId: 'trant_fruit', state: { maturity: 10, fruitCount: 5 } }],
          rocks: [{ classId: 'rock_metal_1', rock: { chunksRemaining: 10, chunksMax: 50 } }],
          features: {
            'street-visits': { visits: 3, lastAt: 100 },
            'animal-husbandry': { batterflies: {}, guano: [], plops: [], animals: [], sticks: [], machines: [] },
            'resource-nodes': { nodes: { 'dirt_pile:0': { units: 3 } }, jarFlies: [] },
            patches: { plots: {} },
          },
        },
      },
      animals: {
        'GSOLO1:npc_piggy:0': { classId: 'npc_piggy', state: { petted: false, nibbled: false, fed: false, hunger: 1, petCount: 0 } },
        'GSOLO1:npc_piggy:1': { classId: 'npc_piggy', state: { petted: false, nibbled: false, fed: false, hunger: 1, petCount: 4 } },
      },
    };
    const out = compactWorldForSave(world, { mode: 'solo', todayKey: '126-03-17' });
    assert.equal(out.streets.GSOLO1.trees.length, 1);
    assert.equal(out.streets.GSOLO1.rocks.length, 1);
    assert.ok(out.streets.GSOLO1.features['resource-nodes'].nodes['dirt_pile:0']);
    assert.equal(out.streets.GSOLO1.features['animal-husbandry'], undefined);
    assert.equal(out.streets.GSOLO1.features.patches, undefined);
    assert.deepEqual(Object.keys(out.animals), ['GSOLO1:npc_piggy:1']);
  });

  it('shrinks a 1,200-street bloated multiplayer world by > 85% and round-trips cleanly through createPlayerSave / parsePlayerSave', () => {
    const streets = {};
    const animals = {};
    for (let i = 0; i < 1200; i += 1) {
      const tsid = `GLI${String(i).padStart(10, '0')}`;
      streets[tsid] = {
        gardens: {},
        trees: [{ classId: 'trant_fruit', state: { classTsid: 'trant_fruit', maturity: 10, health: 10, fruitCount: 200 } }],
        rocks: [{ classId: 'rock_metal_1', rock: { classTsid: 'rock_metal_1', chunksMax: 50, chunksRemaining: 50 } }],
        collectedQuoins: [],
        quoinRespawn: {},
        features: {
          'street-visits': { visits: 2, lastAt: 1798000000 + i },
          'resource-nodes': { nodes: { 'dirt_pile:0': { classTsid: 'dirt_pile', dayKey: '126-01-01', dailyCounts: { dig: 5 } } }, jarFlies: [] },
          'animal-husbandry': { batterflies: {}, guano: [], plops: [], animals: [], sticks: [], machines: [] },
        },
      };
      animals[`${tsid}:npc_piggy:0`] = { classId: 'npc_piggy', state: { petted: false, nibbled: false, petCount: 0, hunger: 0, mood: 2 } };
    }
    const rawSave = createPlayerSave({ inventory: { apple: 5 }, player: { level: 35, xp: 2000000 }, world: { streets, animals }, savedAt: 10 });
    const compactSave = createPlayerSave({
      inventory: { apple: 5 },
      player: { level: 35, xp: 2000000 },
      world: compactWorldForSave({ streets, animals }, { mode: 'multiplayer', todayKey: '126-03-17' }),
      savedAt: 10,
    });
    const rawBytes = stringifyCreatedSave(rawSave).length;
    const compactBytes = stringifyCreatedSave(compactSave).length;
    assert.ok(compactBytes < rawBytes * 0.15, `expected >85% reduction, got ${compactBytes} vs ${rawBytes}`);
    assert.equal(Object.keys(compactSave.world.streets).length, 1200);
    // Idempotent across stringifyCreatedSave / serializePlayerSave / parsePlayerSave.
    assert.equal(stringifyCreatedSave(compactSave), serializePlayerSave(compactSave));
    assert.deepEqual(parsePlayerSave(stringifyCreatedSave(compactSave)), compactSave);
  });

  it('normalizeWorldSnapshot omits empty default street containers and resetStreetQuoinsForNewDay leaves compact streets clean', () => {
    const world = normalizeWorldSnapshot({
      streets: {
        GLI123: { features: { 'street-visits': { visits: 4, lastAt: 1000 } } },
        GLI456: {},
      },
    });
    assert.deepEqual(world.streets.GLI123, { features: { 'street-visits': { visits: 4, lastAt: 1000 } } });
    assert.deepEqual(world.streets.GLI456, {});
    assert.equal(resetStreetQuoinsForNewDay(world.streets.GLI123), 0);
    assert.equal(world.streets.GLI123.collectedQuoins, undefined);
    assert.equal(world.streets.GLI123.quoinRespawn, undefined);
  });
});
