/**
 * Regression test for W288: client routing for Teleportation V summons and /follow into
 * apartments (APT_*), treehouses (TREE_*), model homes (MODEL_*), extra Quarter lots (LOT_*),
 * home streets/houses/Towers, and Group Hall rooms/libraries (HALLCLUB_*, HALLLIB_*).
 *
 * Run: node --test tests/follow-summon-homes-halls.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { isHallClubOrLibStreet, readAnyHomeStreet, summonHomePlace } from '../public/js/neighbours-mp.js?v=b346b0a2';

const HERE = dirname(fileURLToPath(import.meta.url));
const SUMMON_SRC = readFileSync(join(HERE, '../public/js/features/summon-mp-feature.js'), 'utf8');
const FOLLOW_SRC = readFileSync(join(HERE, '../public/js/features/follow-mp-feature.js'), 'utf8');
const HALL_SRC = readFileSync(join(HERE, '../public/js/features/group-hall-social-feature.js'), 'utf8');

describe('summonHomePlace and readAnyHomeStreet for all abodes and Group Halls (W288)', () => {
  it('parses home streets, houses, Towers, apartments, treehouses, model homes, and Quarter lots', () => {
    assert.deepEqual(readAnyHomeStreet('HOME_42'), { owner: 42, room: 'street', floor: 0 });
    assert.deepEqual(readAnyHomeStreet('HOUSE_42'), { owner: 42, room: 'interior', floor: 0 });
    assert.deepEqual(readAnyHomeStreet('HOUSE_42_2'), { owner: 42, room: 'interior', floor: 2 });
    assert.deepEqual(readAnyHomeStreet('TOWER_42_3'), { owner: 42, room: 'tower', floor: 3 });
    assert.deepEqual(readAnyHomeStreet('APT_42'), { owner: 42, room: 'apartment', floor: 0 });
    assert.deepEqual(readAnyHomeStreet('APT_42_2'), { owner: 42, room: 'apartment', floor: 2 });
    assert.deepEqual(readAnyHomeStreet('TREE_42'), { owner: 42, room: 'treehouse', floor: 0 });
    assert.deepEqual(readAnyHomeStreet('MODEL_42_1'), { owner: 42, room: 'model', floor: 1 });
    assert.deepEqual(readAnyHomeStreet('LOT_42_1'), { owner: 42, room: 'lot', floor: 1 });
    assert.equal(readAnyHomeStreet('RACE_7'), null);
    assert.equal(readAnyHomeStreet('HALLCLUB_692'), null);
  });

  it('recognizes Group Hall club rooms and libraries', () => {
    assert.equal(isHallClubOrLibStreet('HALLCLUB_692'), true);
    assert.equal(isHallClubOrLibStreet('HALLLIB_692'), true);
    assert.equal(isHallClubOrLibStreet('RACE_692'), false);
    assert.equal(isHallClubOrLibStreet('GA5134UPLRU29OH'), false);
  });

  it('summonHomePlace allows apartments, treehouses, model homes, extra lots, and Group Halls while rejecting unknown home scenes', () => {
    for (const street of ['HOME_7', 'HOUSE_7', 'TOWER_7_1', 'APT_7', 'APT_7_1', 'TREE_7', 'MODEL_7_1', 'LOT_7_1', 'HALLCLUB_692', 'HALLLIB_692']) {
      assert.equal(summonHomePlace({ street, me: 7, inHome: true }), '', `${street} should allow summons`);
    }
    assert.equal(summonHomePlace({ street: 'RACE_1', me: 7, inHome: true }), 'here');
    assert.equal(summonHomePlace({ street: '', me: 7, inHome: false, visiting: false }), null);
  });

  it('wires summon-mp-feature, follow-mp-feature, and group-hall-social-feature for home rooms and Group Halls', () => {
    assert.match(SUMMON_SRC, /readAnyHomeStreet\(street\)/, 'summon_go parses room streets');
    assert.match(SUMMON_SRC, /hallRoomDirectEnter/, 'summon_go enters Group Hall rooms');
    assert.match(FOLLOW_SRC, /readAnyHomeStreet\(go\.street\)/, 'follow pump parses home & room streets');
    assert.match(FOLLOW_SRC, /neighboursFollowed/, 'follow pump uses neighboursFollowed (not summon achievement)');
    assert.match(FOLLOW_SRC, /hallRoomDirectEnter/, 'follow pump enters Group Hall rooms');
    assert.match(HALL_SRC, /hallRoomDirectEnter\(opts, engine\)/, 'group-hall-social-feature exposes hallRoomDirectEnter');
  });
});
