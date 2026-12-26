// Region quoins (Austin's pick 2026-12-04; I360): Baqala's 'random baqala *' and the four quoin jumping
// regions' 'quoin hub fast *' classes with their big iMG quoins (items/quoin.js 400, 509-573), laid by whole region,
// the same in solo (game.js naturalQuoinPlan / naturalQuoinClass) and online (the server's
// data/quoins.json, tools/build-realtime-quoins.mjs).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  QUOIN_CLASSES,
  QUOIN_HUB_BETTER_CHANCE,
  QUOIN_HUB_BIG_IMG,
  QUOIN_HUB_CLASSES,
  QUOIN_HUB_KIND_SHARES,
  QUOIN_HUB_SEEN_CLASSES,
  REGION_QUOIN_CLASSES,
  hubBigQuoins,
  isQuoinHub,
  mysteryClassFor,
  quoinClassAmount,
  quoinRespawnMs,
  regionQuoinType,
  streetQuoinClass,
} from '../public/js/quoins.js?v=436447bc';
import { QUOIN_SPOTS } from '../public/js/quoin-spots-data.js?v=f23a39a6';
import { HAS_SERVER, serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
const BAQALA = '86';
const ROOBRIK = '126';
const BALZARE = '128';
const HAOMA = '131';
const KLORO = '133';
const HUBS = [ROOBRIK, BALZARE, HAOMA, KLORO];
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

  it('the four quoin jumping regions are the same hub: Roobrik, Balzare, Haoma and Kloro', () => {
    assert.deepEqual(HUBS.map((h) => index[streetsOf(h)[0]].hubName), ['Roobrik', 'Balzare', 'Haoma', 'Kloro']);
    assert.deepEqual(HUBS.map((h) => streetsOf(h).length), [21, 21, 20, 20]);
    assert.deepEqual(Object.keys(REGION_QUOIN_CLASSES).sort(), [...HUBS, BAQALA].sort());
    for (const h of HUBS) assert.ok(isQuoinHub(h) && isQuoinHub(Number(h)), h);
    for (const h of [BAQALA, '27', '', null, undefined]) assert.equal(isQuoinHub(h), false, String(h));
  });

  it('a hub quoin is iMG or currants 1 to 3 every 60 and 40 s, energy or mood 1, and a few are 2 to 6', () => {
    assert.equal(quoinRespawnMs('quoin hub fast currants'), 40 * 1000);
    assert.equal(quoinRespawnMs('quoin hub fast iMG'), 60 * 1000);
    for (const [kind, [ordinary, better]] of Object.entries(QUOIN_HUB_CLASSES)) {
      assert.equal(QUOIN_CLASSES[ordinary].type, kind);
      assert.equal(QUOIN_CLASSES[better].type, kind);
      let n = 0;
      for (const hub of HUBS) {
        for (const t of streetsOf(hub)) {
          for (let i = 0; i < 30; i += 1) {
            const cls = streetQuoinClass(t, i, kind, { hubId: hub });
            assert.ok([ordinary, better].includes(cls), cls);
            assert.equal(streetQuoinClass(t, i, kind, { hubId: hub }), cls, 'stable');
            if (cls === better) n += 1;
          }
        }
      }
      if (better !== ordinary) assert.ok(Math.abs(n / (82 * 30) - QUOIN_HUB_BETTER_CHANCE) < 0.03, `${kind}: ${n}`);
    }
  });

  it('an unmeasured hub spot takes its kind from the mix the 2012 snaps show; qurazy stays', () => {
    assert.equal(QUOIN_HUB_KIND_SHARES.reduce((n, [, share]) => n + share, 0), 100);
    // The mix is Roobrik's and Kloro's own measured quoins, rounded to a point or so.
    const seen = {};
    let all = 0;
    for (const hub of [ROOBRIK, KLORO]) {
      for (const t of streetsOf(hub)) for (const [, , kind] of QUOIN_SPOTS[t]) { seen[kind] = (seen[kind] || 0) + 1; all += 1; }
    }
    assert.ok(all > 1100, `${all} measured`);
    assert.equal(seen.mystery || seen.favor || 0, 0, 'no mystery and no favor quoin hung there');
    for (const [kind, share] of QUOIN_HUB_KIND_SHARES) assert.ok(Math.abs((100 * seen[kind]) / all - share) < 1, `${kind} ${seen[kind]}/${all}`);
    const got = {};
    for (const hub of HUBS) {
      for (const t of streetsOf(hub)) {
        for (let i = 0; i < 30; i += 1) {
          const kind = regionQuoinType(t, i, 'favor', hub);
          assert.equal(regionQuoinType(t, i, 'xp', hub), kind, 'whatever the planner had there');
          got[kind] = (got[kind] || 0) + 1;
        }
        assert.equal(regionQuoinType(t, 1, 'qurazy', hub), 'qurazy');
      }
    }
    for (const [kind, share] of QUOIN_HUB_KIND_SHARES) assert.ok(Math.abs((100 * got[kind]) / (82 * 30) - share) < 4, `${kind} ${got[kind]}`);
  });

  it('a hub street has one or two big iMG quoins, 25 every 30 minutes; one seen on film is where it was seen', () => {
    assert.equal(quoinClassAmount(QUOIN_HUB_BIG_IMG, 'xp'), 25);
    assert.equal(quoinRespawnMs(QUOIN_HUB_BIG_IMG), 30 * 60 * 1000);
    const types = ['xp', 'currants', 'xp', 'xp', 'energy', 'xp', 'mood', 'xp', 'xp'];
    const counts = new Set();
    for (const t of streetsOf(HAOMA)) {
      const bigs = hubBigQuoins(t, types);
      counts.add(bigs.length);
      assert.ok(bigs.length === 1 || bigs.length === 2, `${t} ${bigs}`);
      types.forEach((kind, i) => {
        assert.equal(streetQuoinClass(t, i, kind, { hubId: HAOMA, types }) === QUOIN_HUB_BIG_IMG, bigs.includes(i), `${t} ${i}`);
      });
    }
    assert.deepEqual([...counts].sort(), [1, 2]);
    assert.deepEqual(hubBigQuoins('X', ['currants', 'mood']), [], 'no iMG quoin, no big one');
    for (const [t, rows] of Object.entries(QUOIN_HUB_SEEN_CLASSES)) {
      for (const [x, y, cls] of rows) {
        const kind = QUOIN_CLASSES[cls].type;
        assert.ok(QUOIN_SPOTS[t].some((s) => s[0] === x && s[1] === y && s[2] === kind), `${t} ${x},${y} is a measured ${kind} spot`);
      }
    }
  });

  it('every other region is unchanged', () => {
    const t = 'GLI2V0UN7RD1T2J';
    assert.equal(streetQuoinClass(t, 2, 'currants', { hubId: '27' }), streetQuoinClass(t, 2, 'currants'));
    assert.equal(regionQuoinType(t, 2, 'mood', '27'), 'mood');
    assert.equal(regionQuoinType(t, 2, 'mood', ''), 'mood');
  });

  it('solo lays them by the street\'s hub', () => {
    assert.match(game, /regionQuoinType\(currentStreetTsid, i, t, hubId\)/);
    assert.match(game, /streetQuoinClass\(currentStreetTsid, index, typeId, \{\s*party: isPartyStreet\(currentStreetTsid\), hubId: currentStreet\?\.hubId, types: naturalQuoins\.plan, points: naturalQuoins\.points,\s*\}\)/);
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

  it('every hub street: its file\'s count, the hub\'s kinds and classes, one or two big iMG quoins', () => {
    for (const hub of HUBS) {
      const n = {};
      for (const t of streetsOf(hub)) {
        const quoins = data.streets[t];
        assert.ok(quoins.length >= 25 && quoins.length <= 40, `${index[t].label}: ${quoins.length}`);
        const big = quoins.filter((q) => q[3] === QUOIN_HUB_BIG_IMG);
        assert.ok(big.length === 1 || big.length === 2, `${index[t].label}: ${big.length} big iMG quoins`);
        for (const [x, y, type, cls] of quoins) {
          n[type] = (n[type] || 0) + 1;
          if (type === 'time') continue; // two of Roobrik's, as the snaps show them
          const seen = QUOIN_HUB_SEEN_CLASSES[t]?.find((s) => s[0] === x && s[1] === y);
          if (seen) assert.equal(cls, seen[2]);
          else assert.ok([...QUOIN_HUB_CLASSES[type], ...(type === 'xp' ? [QUOIN_HUB_BIG_IMG] : [])].includes(cls), `${index[t].label} ${type} ${cls}`);
        }
      }
      assert.ok(n.xp > 370 && n.currants > 120 && n.energy > 30 && n.mood > 20, JSON.stringify(n));
      assert.equal((n.mystery || 0) + (n.favor || 0), 0, 'no mystery and no favor quoins');
    }
    for (const cls of ['quoin hub fast iMG', 'quoin hub fast currants']) {
      assert.deepEqual([data.classes[cls].floor, data.classes[cls].ceil], [1, 3]);
    }
    assert.deepEqual([data.classes[QUOIN_HUB_BIG_IMG].benefit, data.classes[QUOIN_HUB_BIG_IMG].respawn], [25, 1800]);
  });

  it('solo works out the same classes from the plan it draws', async () => {
    for (const t of ['GIFG0VETDF43E95', 'GIFL56303J33S8H']) {
      const layout = data.streets[t];
      const types = layout.map((q) => q[2]);
      const points = layout.map((q) => ({ x: q[0], y: q[1] }));
      layout.forEach(([, , type, cls], i) => assert.equal(streetQuoinClass(t, i, type, { hubId: index[t].hubId, types, points }), cls, `${t} ${i}`));
    }
  });

  it('no other region carries a hub class', () => {
    for (const [t, quoins] of Object.entries(data.streets)) {
      if (HUBS.includes(String(index[t].hubId))) continue;
      assert.ok(!quoins.some((q) => q[3].startsWith('quoin hub')), t);
    }
  });
});
