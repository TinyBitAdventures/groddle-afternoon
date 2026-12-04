// Region quoins (Austin's pick 2026-12-04): Baqala's 'random baqala *' and the June 2012 quoin
// platforming hubs' 'quoin hub fast *' classes (items/quoin.js 509-573), laid by whole region,
// the same in solo (game.js naturalQuoinPlan / naturalQuoinClass) and online (the server's
// data/quoins.json, tools/build-realtime-quoins.mjs).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  QUOIN_CLASSES,
  REGION_QUOIN_CLASSES,
  mysteryClassFor,
  quoinClassAmount,
  quoinRespawnMs,
  regionQuoinType,
  streetQuoinClass,
} from '../public/js/quoins.js?v=d7c4e3ec';
import { HAS_SERVER, serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
const BAQALA = '86';
const ROOBRIK = '126';
const BALZARE = '128';
const streetsOf = (hub) => Object.keys(index).filter((t) => String(index[t].hubId) === hub);

describe('region quoin classes', () => {
  it('Baqala spots of every kind are the Baqala class: 6 to 17 (favor 1 to 4) every 10 minutes', () => {
    const t = streetsOf(BAQALA)[0];
    for (const kind of ['xp', 'mood', 'energy', 'currants', 'favor', 'time']) {
      const cls = streetQuoinClass(t, 3, kind, { hubId: BAQALA });
      assert.equal(cls, `random baqala ${kind}`);
      assert.equal(QUOIN_CLASSES[cls].type, kind);
      assert.equal(quoinRespawnMs(cls), 10 * 60 * 1000);
    }
    assert.equal(quoinClassAmount('random baqala currants', 'currants', () => 0), 6);
    assert.equal(quoinClassAmount('random baqala currants', 'currants', () => 0.9999), 17);
    assert.equal(quoinClassAmount('random baqala favor', 'favor', () => 0.9999), 4);
    // every spot, big tier too: no small random or slow medium-large left in Baqala
    for (let i = 0; i < 40; i += 1) assert.match(streetQuoinClass(t, i, 'currants', { hubId: BAQALA }), /^random baqala /);
    // a mystery spot carries the iMG class and pays by the rolled kind's Baqala class
    assert.equal(streetQuoinClass(t, 4, 'mystery', { hubId: BAQALA }), 'random baqala xp');
    assert.equal(mysteryClassFor('random baqala xp', 'energy'), 'random baqala energy');
    assert.equal(regionQuoinType(t, 4, 'favor', BAQALA), 'favor', 'Baqala keeps every kind');
  });

  it('Roobrik and Balzare are quoin hubs: iMG and currants, 1 to 3 every 60 and 40 s', () => {
    for (const hub of [ROOBRIK, BALZARE]) {
      const t = streetsOf(hub)[0];
      assert.equal(streetQuoinClass(t, 0, 'currants', { hubId: hub }), 'quoin hub fast currants');
      assert.equal(streetQuoinClass(t, 0, 'xp', { hubId: hub }), 'quoin hub fast iMG');
      assert.equal(quoinRespawnMs('quoin hub fast currants'), 40 * 1000);
      assert.equal(quoinRespawnMs('quoin hub fast iMG'), 60 * 1000);
      // a planned spot of another kind is one of the hub's two kinds, stable per spot; qurazy stays
      for (let i = 0; i < 24; i += 1) {
        const kind = regionQuoinType(t, i, 'mood', hub);
        assert.ok(['xp', 'currants'].includes(kind), kind);
        assert.equal(regionQuoinType(t, i, 'mood', hub), kind);
      }
      assert.equal(regionQuoinType(t, 1, 'qurazy', hub), 'qurazy');
      // a kind the hub has no class for (a snap-measured mood quoin) keeps its usual classes
      assert.match(streetQuoinClass(t, 2, 'mood', { hubId: hub }), / mood$/);
    }
    assert.deepEqual(Object.keys(REGION_QUOIN_CLASSES).sort(), [BALZARE, ROOBRIK, BAQALA].sort());
  });

  it('every other region is unchanged', () => {
    const t = 'GLI2V0UN7RD1T2J';
    assert.equal(streetQuoinClass(t, 2, 'currants', { hubId: '27' }), streetQuoinClass(t, 2, 'currants'));
    assert.equal(regionQuoinType(t, 2, 'mood', '27'), 'mood');
    assert.equal(regionQuoinType(t, 2, 'mood', ''), 'mood');
  });

  it('solo lays them by the street\'s hub', () => {
    assert.match(game, /regionQuoinType\(currentStreetTsid, i, t, hubId\)/);
    assert.match(game, /streetQuoinClass\(currentStreetTsid, index, typeId, \{ party: isPartyStreet\(currentStreetTsid\), hubId: currentStreet\?\.hubId \}\)/);
  });
});

describe('the server ships the region classes', { skip: skipWithoutServer }, () => {
  const data = HAS_SERVER ? JSON.parse(readFileSync(serverPath('data/quoins.json'), 'utf8')) : null;
  const classesIn = (hub) => new Set(streetsOf(hub).flatMap((t) => (data.streets[t] || []).map((q) => q[3])));

  it('Baqala\'s shared quoins are all Baqala classes (qurazy aside)', () => {
    const got = classesIn(BAQALA);
    got.delete('');
    assert.ok(got.size > 0);
    for (const cls of got) assert.match(cls, /^random baqala /);
    assert.deepEqual(data.mystery.classes['random baqala xp'], {
      xp: 'random baqala xp', mood: 'random baqala mood', energy: 'random baqala energy', currants: 'random baqala currants',
    });
  });

  it('Roobrik and Balzare\'s iMG and currants quoins are the quoin hub classes', () => {
    for (const hub of [ROOBRIK, BALZARE]) {
      let fast = 0;
      for (const t of streetsOf(hub)) {
        for (const [, , type, cls] of data.streets[t] || []) {
          if (type === 'xp') assert.equal(cls, 'quoin hub fast iMG');
          if (type === 'currants') assert.equal(cls, 'quoin hub fast currants');
          if (type === 'xp' || type === 'currants') fast += 1;
        }
      }
      assert.ok(fast > 400, `${hub}: ${fast}`);
    }
    for (const cls of ['quoin hub fast iMG', 'quoin hub fast currants']) {
      assert.deepEqual([data.classes[cls].floor, data.classes[cls].ceil], [1, 3]);
    }
  });
});
