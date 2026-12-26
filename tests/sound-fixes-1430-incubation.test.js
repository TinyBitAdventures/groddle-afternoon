/**
 * Regression tests for:
 *  - #1430: Blockmaker/machine COLLECT (1302285989-collect_30.mp3) vs Still STILL_COLLECT
 *    (1322173667-Collect_1.3.mp3), plus machine ACTIVE loop (1302285781-active_30.mp3).
 *  - kevbob incubation report: hatching a Caterpillar, Piglet, or Chick must not play
 *    HAPPY_CHICKEN (which npc_chicken.js reserves strictly for butter_up), and chicken verbs
 *    other than butter_up/squeeze must not default to HAPPY_CHICKEN.
 *
 * Run: node --test tests/sound-fixes-1430-incubation.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SOUND_FILES } from '../public/js/sound-keys.js?v=c5e48df6';
import { soundForVerb } from '../public/js/sound-moments.js?v=b83975f8';
import { createInventory, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=29cb43a8';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');
const catalog = JSON.parse(readFileSync(join(PUB, 'assets/content/sound-keys.json'), 'utf8')).keys;
const sha256 = (rel) => createHash('sha256').update(readFileSync(join(PUB, rel))).digest('hex');

describe('#1430: machine COLLECT and ACTIVE use the 2011-04-08 _30 server batch', () => {
  it('COLLECT.mp3 is distinct from STILL_COLLECT.mp3 and matches 1302285989-collect_30.mp3', () => {
    const collectSha = sha256(SOUND_FILES.COLLECT);
    const stillCollectSha = sha256(SOUND_FILES.STILL_COLLECT);
    assert.notEqual(collectSha, stillCollectSha);
    assert.equal(collectSha, 'df8da8d18c3a1bf11b2f76b9a3e66409d32d3a76f86f797f5208cc1417dd1082');
    assert.equal(catalog.COLLECT.origin, 'sounds-zip');
    assert.equal(catalog.COLLECT.zipFile, '1302285989-collect_30.mp3');
    assert.equal(catalog.STILL_COLLECT.origin, 'sounds-zip');
    assert.equal(catalog.STILL_COLLECT.zipFile, '1322173667-Collect_1.3.mp3');
  });

  it('ACTIVE.mp3 matches Tiny Speck\'s 1302285781-active_30.mp3 loop, not archive.org blockmaker.mp3', () => {
    assert.equal(sha256(SOUND_FILES.ACTIVE), '8ed34dd98458d8c65b9fdc31c5b61d3874d4f84f320d84ae42024e1297a57cea');
    assert.equal(catalog.ACTIVE.origin, 'sounds-zip');
    assert.equal(catalog.ACTIVE.zipFile, '1302285781-active_30.mp3');
  });
});

describe('kevbob incubation report: HAPPY_CHICKEN only on butter_up, never on incubation', () => {
  it('soundForVerb narrows npc_chicken HAPPY_CHICKEN to butter_up only', () => {
    assert.equal(soundForVerb('npc_chicken', 'butter_up'), 'HAPPY_CHICKEN');
    assert.equal(soundForVerb('npc_chicken', 'squeeze'), 'CHICKEN_SQUEEZED');
    assert.equal(soundForVerb('npc_chicken', 'incubate'), 'CLICK_SUCCESS');
    assert.equal(soundForVerb('npc_chicken', 'incubate:butterfly_egg'), 'CLICK_SUCCESS');
    assert.notEqual(soundForVerb('npc_chicken', 'incubate'), 'HAPPY_CHICKEN');
    assert.equal(soundForVerb('npc_chicken', 'talk_to'), 'CLICK_SUCCESS');
    assert.equal(soundForVerb('npc_chicken', 'name'), null);
    assert.equal(soundForVerb('npc_chicken', 'rename'), null);
  });

  it('watchIncubations never plays HAPPY_CHICKEN when hatching a caterpillar, piglet, or chick', () => {
    const cases = [
      ['butterfly_egg', 'caterpillar'],
      ['piggy_egg', 'piglet'],
      ['chicken_egg', 'chick'],
    ];
    for (const [eggClass, babyClass] of cases) {
      const played = [];
      const inv = createInventory({});
      const chicken = {
        classId: 'npc_chicken',
        subtitle: '',
        state: {
          incubatingEgg: eggClass,
          incubationStartedAt: Date.now() - 120_000,
          incubationHalfwaySaid: true,
        },
      };
      const engine = {
        inv,
        pc: { imaginationUpgrades: [] },
        player: { x: 100, y: 200 },
        interactables: [chicken],
        param: () => null,
        say() {},
        playSound: (key, opts) => played.push({ key, opts }),
        floatText() {},
        pushActivity() {},
        achievement() {},
        emit() {},
        updateHud() {},
        save() {},
        setData() {},
        streetSlot: () => ({}),
        streetTsid: 'TEST_STREET',
      };
      animalHusbandryFeature._watchIncubations(engine);
      assert.ok(countItem(inv, babyClass) >= 1, `${eggClass} should hatch ${babyClass}`);
      assert.ok(!played.some((p) => p.key === 'HAPPY_CHICKEN'), `${eggClass} hatch must not play HAPPY_CHICKEN`);
      assert.deepEqual(played, [{ key: 'ITEM_PICKUP', opts: { volume: 0.45 } }], `${eggClass} hatch sound`);
    }
    assert.ok(SOUND_FILES.ITEM_PICKUP, 'ITEM_PICKUP must have a real recording');
  });
});
