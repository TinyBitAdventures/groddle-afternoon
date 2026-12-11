/**
 * #1194 (Austin 2026-12-11, "match Glitch"): a Cup of Water set down is gone 5 minutes later
 * (GameServerJS items/cup_of_water.js onContainerChanged 193-198, onLoad/onPrototypeChanged 200-209:
 * apiSetTimer('destroy', 5*60*1000) once it lands in a location, again after a restart). The remake
 * left it lying for good (ground-rules.js said "here it stays where it is"); the realtime server sent a
 * street cup back to the pack after 7 days and kept a house cup forever.
 *
 * Here: the save's own stacks are swept on load and every few seconds (ground-rules-feature), which also
 * clears the cups left lying before the fix (older than 5 minutes, or with no drop time); a cup inside a
 * bag on the ground is in the bag, not the location, and stays; nothing else is touched. The server's
 * shared cups: drops_cups.go (server tests TestR1194*).
 * Run: node --test tests/cup-of-water-1194.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CUP_OF_WATER_GONE_MS, cupOfWaterGone, sweepSetDownCups } from '../public/js/ground-rules.js?v=576f3fbd';
import { groundRulesFeature, sweepCups } from '../public/js/features/ground-rules-feature.js?v=4a11bbd4';
import { GAME_DIR, HAS_SERVER, serverPath } from '../tools/repos.mjs';

const GSJS = join(GAME_DIR, '..', 'glitch-GameServerJS', 'items', 'cup_of_water.js');
const noGsjs = existsSync(GSJS) ? false : 'needs glitch-GameServerJS beside the game';
const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;

const row = (id, classTsid, droppedAt, extra = {}) => ({ id, classTsid, count: 1, x: 10, y: -20, droppedAt, ...extra });

function save() {
  return {
    version: 1,
    nextId: 20,
    streets: {
      // A public street: a fresh cup, an old one, apples and a jug of water.
      LA5PPFP86NF2FOS: [row('d1', 'cup_of_water', NOW - 2 * MIN), row('d2', 'cup_of_water', NOW - 6 * MIN), row('d3', 'apple', NOW - 30 * 24 * 60 * MIN, { count: 4 }), row('d4', 'water', 0)],
      // The house: a cup set on a shelf in Decoration Mode, and a bag holding a cup.
      RH_HOME_INT: [row('d5', 'cup_of_water', NOW - 95 * 60 * MIN, { decor: true, on: 6 }), row('d6', 'bag_generic', NOW - 60 * MIN, { contents: [{ classTsid: 'cup_of_water', count: 1 }] })],
      // A group hall: only old cups, so the place goes.
      HALL_LIF101O8CDQ1AMU: [row('d7', 'cup_of_water', NOW - 534 * 60 * MIN), row('d8', 'cup_of_water', NOW - 643 * 60 * MIN)],
      // A save from before stacks kept a drop time.
      LIF102FDNU11314: [row('d9', 'cup_of_water', 0)],
    },
  };
}

describe('#1194 Cup of Water: gone 5 minutes after it is set down', () => {
  it('keeps cup_of_water.js\'s timer', { skip: noGsjs }, () => {
    const src = readFileSync(GSJS, 'utf8');
    assert.match(src, /function onContainerChanged\(oldContainer, newContainer\)\{[^}]*newContainer\.hubid\)\{\s*this\.not_selectable = true;\s*this\.apiSetTimer\('destroy', 5\*60\*1000\);/);
    assert.match(src, /function destroy\(\)\{[^}]*this\.apiDelete\(\);/);
    assert.equal(CUP_OF_WATER_GONE_MS, 5 * 60 * 1000);
  });

  it('pure: a cup at 5 minutes or with no drop time is gone, a younger one and other classes are not', () => {
    assert.equal(cupOfWaterGone(row('a', 'cup_of_water', NOW - 5 * MIN + 1), NOW), false);
    assert.equal(cupOfWaterGone(row('a', 'cup_of_water', NOW - 5 * MIN), NOW), true);
    assert.equal(cupOfWaterGone(row('a', 'cup_of_water', 0), NOW), true);
    assert.equal(cupOfWaterGone(row('a', 'water', 0), NOW), false);
    assert.equal(cupOfWaterGone(row('a', 'bag_generic', 0, { contents: [{ classTsid: 'cup_of_water', count: 1 }] }), NOW), false);
  });

  it('the save sweep takes exactly the old cups, every place at once, decor on furniture included', () => {
    const state = save();
    const gone = sweepSetDownCups(state, NOW);
    assert.deepEqual(gone.map((g) => `${g.tsid}:${g.id}`).sort(), ['HALL_LIF101O8CDQ1AMU:d7', 'HALL_LIF101O8CDQ1AMU:d8', 'LA5PPFP86NF2FOS:d2', 'LIF102FDNU11314:d9', 'RH_HOME_INT:d5']);
    assert.deepEqual(Object.keys(state.streets).sort(), ['LA5PPFP86NF2FOS', 'RH_HOME_INT']);
    assert.deepEqual(state.streets.LA5PPFP86NF2FOS.map((r) => r.id), ['d1', 'd3', 'd4']);
    assert.deepEqual(state.streets.RH_HOME_INT.map((r) => r.id), ['d6']);
    assert.deepEqual(state.streets.RH_HOME_INT[0].contents, [{ classTsid: 'cup_of_water', count: 1 }]);
    assert.deepEqual(sweepSetDownCups(state, NOW), []);
    // Three minutes later the fresh cup's time is up too.
    assert.deepEqual(sweepSetDownCups(state, NOW + 3 * MIN).map((g) => g.id), ['d1']);
  });

  describe('the feature: on load (first street) and on the tick, solo and online', () => {
    let calls;
    function engine(state, { tsid = 'LA5PPFP86NF2FOS', shared = [] } = {}) {
      calls = { changed: 0, saved: 0, melted: [], data: {} };
      return {
        droppedItems: state,
        streetTsid: tsid,
        dropTsid: tsid,
        collect: (hook) => (hook === 'sharedDroppedStacks' ? shared : []),
        query: (hook, id) => {
          if (hook !== 'sharedSnoConeMelted') return null;
          calls.melted.push(id);
          return true;
        },
        droppedItemsChanged: () => { calls.changed += 1; },
        save: () => { calls.saved += 1; },
        setData: (k, v) => { calls.data[k] = v; },
      };
    }
    beforeEach(() => groundRulesFeature._reset());

    it('the first street of a load clears the cups left lying before, and redraws when one lay here', (t) => {
      t.mock.timers.enable({ apis: ['Date'], now: NOW });
      const state = save();
      groundRulesFeature.onStreetEnter({}, engine(state));
      assert.equal(calls.changed, 1);
      assert.equal(calls.data.cupsGone, '5');
      assert.deepEqual(state.streets.LA5PPFP86NF2FOS.map((r) => r.id), ['d1', 'd3', 'd4']);
    });

    it('a cup gone away from here saves without a redraw; the tick looks every 5 seconds', () => {
      const state = { version: 1, nextId: 3, streets: { HALL_X: [row('h1', 'cup_of_water', NOW - 4 * MIN)] } };
      const e = engine(state);
      groundRulesFeature.onTick(16, NOW, e);
      assert.equal(state.streets.HALL_X.length, 1);
      groundRulesFeature.onTick(16, NOW + MIN, e);
      assert.equal(state.streets.HALL_X, undefined);
      assert.equal(calls.changed, 0);
      assert.equal(calls.saved, 1);
    });

    it('online: a shared cup past its time is drawn no more (the server destroys it), a younger one stays', () => {
      const shared = [
        { id: 'drop-00000000000000a1', classTsid: 'cup_of_water', count: 1, droppedAt: NOW - 6 * MIN, shared: true },
        { id: 'drop-00000000000000a2', classTsid: 'cup_of_water', count: 1, droppedAt: NOW - 1 * MIN, shared: true },
        { id: 'drop-00000000000000a3', classTsid: 'apple', count: 1, droppedAt: NOW - 600 * MIN, shared: true },
      ];
      const out = sweepCups(engine(null, { shared }), NOW);
      assert.deepEqual(calls.melted, ['drop-00000000000000a1']);
      assert.equal(out.shared, 1);
      assert.deepEqual(out.gone, []);
    });
  });

  it('the realtime server destroys a shared cup after the same 5 minutes', { skip: HAS_SERVER ? false : 'needs the server beside the game' }, () => {
    const src = readFileSync(serverPath('drops_cups.go'), 'utf8');
    assert.match(src, /const cupOfWaterClass = "cup_of_water"/);
    assert.match(src, /const cupOfWaterGone = 5 \* time\.Minute/);
  });
});
