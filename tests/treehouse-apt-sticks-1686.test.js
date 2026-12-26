import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

import {
  APARTMENT_HERD,
  HERDKEEPING,
  REMOTE_MACHINES,
  STICK_PLACE_ONLY,
  TREEHOUSE_HERD,
  herdHomeKey,
  herdPlaceOf,
  isHerdHomeKey,
  stickPlaceState,
} from '../public/js/animal-husbandry.js?v=6718ff8d';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

describe('#1686: Magic Sticks and Remote Herdkeeping work in owned Treehouses and Apartments', () => {
  it('recognizes RH_HOME_TREE and RH_HOME_APT as herd home keys and places', () => {
    assert.equal(isHerdHomeKey(TREEHOUSE_HERD), true);
    assert.equal(isHerdHomeKey(APARTMENT_HERD), true);
    assert.deepEqual(herdPlaceOf(TREEHOUSE_HERD), { herd: TREEHOUSE_HERD, floor: 0 });
    assert.deepEqual(herdPlaceOf(APARTMENT_HERD), { herd: APARTMENT_HERD, floor: 0 });
  });

  it('herdHomeKey enables sticks in owned treehouse/apartment and refuses visited ones', () => {
    assert.equal(herdHomeKey({ streetTsid: 'RH_HOME_TREE', homeContext: () => ({ inHome: true, owned: true }) }), 'RH_HOME_TREE');
    assert.equal(herdHomeKey({ streetTsid: 'RH_HOME_APT', homeContext: () => ({ inHome: true, owned: true }) }), 'RH_HOME_APT');
    assert.equal(herdHomeKey({ streetTsid: 'RH_HOME_TREE', homeContext: () => ({ inHome: true, owned: false }) }), '');
    assert.equal(herdHomeKey({ streetTsid: 'RH_HOME_APT', homeContext: () => ({ inHome: true, owned: false }) }), '');
  });

  it('stickPlaceState allows placing magic_chicken_stick in owned treehouse and copy names treehouse and apartment', () => {
    const ok = stickPlaceState('magic_chicken_stick', {
      learned: [HERDKEEPING.skill],
      ownYard: Boolean(herdHomeKey({ streetTsid: 'RH_HOME_TREE', homeContext: () => ({ inHome: true, owned: true }) })),
      placed: [],
    });
    assert.deepEqual(ok, { enabled: true, reason: '' });
    assert.match(STICK_PLACE_ONLY, /treehouse/);
    assert.match(STICK_PLACE_ONLY, /apartment/);
    assert.match(REMOTE_MACHINES.meat_collector.inoperable, /treehouse/);
    assert.match(REMOTE_MACHINES.meat_collector.inoperable, /apartment/);
  });

  it('HomeYard::placeAnimalsView returns placed sticks and machines for treehouse and apartment visitors', { skip: skipWithoutSite }, () => {
    const save = {
      world: {
        streets: {
          RH_HOME_TREE: {
            features: {
              'animal-husbandry': {
                animals: [],
                sticks: [{ classTsid: 'magic_chicken_stick', x: -640, distance: 250 }],
                machines: [{ classTsid: 'piggy_feeder', x: -500 }],
              },
            },
          },
          RH_HOME_APT: {
            features: {
              'animal-husbandry': {
                animals: [],
                sticks: [{ classTsid: 'magic_butterfly_stick', x: -200, distance: 250 }],
                machines: [],
              },
            },
          },
        },
      },
    };
    const code = `require ${JSON.stringify(SITE_DIR)} . '/src/HomePool.php'; require ${JSON.stringify(SITE_DIR)} . '/src/HomeYard.php'; $s = json_decode(${JSON.stringify(JSON.stringify(save))}); echo json_encode(['tree' => Groddle\\Minn\\HomeYard::placeAnimalsView($s, 'treehouse', []), 'apt' => Groddle\\Minn\\HomeYard::placeAnimalsView($s, 'apartment', [])]);`;
    const res = JSON.parse(execFileSync('/usr/bin/php', ['-r', code], { encoding: 'utf8' }));
    assert.deepEqual(res.tree.sticks, [{ classTsid: 'magic_chicken_stick', x: -640, distance: 250 }]);
    assert.deepEqual(res.tree.machines, [{ classTsid: 'piggy_feeder', x: -500 }]);
    assert.deepEqual(res.apt.sticks, [{ classTsid: 'magic_butterfly_stick', x: -200, distance: 250 }]);
    assert.deepEqual(res.apt.machines, []);
  });
});
