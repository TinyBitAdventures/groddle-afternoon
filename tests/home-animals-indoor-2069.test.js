/**
 * #2069 (Nen, 2026-12-29): "I really liked the idea of the animal tracking tab on the home street but there should also
 * be 1 inside of the house (yard)?" The I847 Animals button now stands beside Decorate in every place of yours too, and
 * says where it counts (js/home-animals.js homeAnimalsPlace, homeAnimalsWhere). Its counts and limits stay the crowding's
 * own (animal-mood-feature homeAnimalCounts: crowdAnimals, crowdLimit), which never go over what the site keeps of a
 * place's animals for a visitor (groddle-afternoon-site src/HomeYard.php herdCap at PLACE_WIDTH).
 * Run: node --test tests/home-animals-indoor-2069.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CROWD_CARDS, POPULATION_CONTROLS, sadnessMax } from '../public/js/animal-crowding.js?v=e19b67ed';
import { HOME_ANIMALS, HOME_ANIMALS_TEXT, homeAnimalsPlace, homeAnimalsWhere } from '../public/js/home-animals.js?v=1d9c8b31';
import { SITE_DIR } from '../tools/repos.mjs';

const PUB = join(import.meta.dirname, '../public');
const src = (f) => readFileSync(join(PUB, f), 'utf8');

describe('#2069 which places', () => {
  it('your street and every room of yours; not a visit', () => {
    const own = (room) => ({ inHome: true, owned: true, room });
    assert.equal(homeAnimalsPlace(own('street'), 'RH_HOME_EXT'), 'street');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_INT'), 'house');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_FLOOR_2'), 'floor');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_TOWER_3'), 'tower');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_TREE'), 'treehouse');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_APT_1'), 'place');
    assert.equal(homeAnimalsPlace(own('interior'), 'RH_HOME_MODEL_1'), 'place');
    assert.equal(homeAnimalsPlace({ inHome: false, room: 'interior' }, 'RH_HOME_INT'), null);
    assert.equal(homeAnimalsPlace(null, 'RH_HOME_INT'), null);
  });

  it('the house ground floor and its back yard are one count (RH_HOME_INT), as the crowding counts one location', () => {
    assert.equal(homeAnimalsWhere('RH_HOME_INT'), 'house');
    assert.equal(HOME_ANIMALS_TEXT.where.house, 'Counted in your house and its back yard.');
    for (const w of ['street', 'house', 'floor', 'tower', 'treehouse', 'place']) {
      assert.ok(HOME_ANIMALS_TEXT.where[w], w);
      assert.ok(HOME_ANIMALS_TEXT.whereShort[w], w);
    }
    assert.equal(HOME_ANIMALS_TEXT.buttonLabel(3, HOME_ANIMALS_TEXT.whereShort.house), 'Animals in your house and yard: 3');
    assert.doesNotMatch(JSON.stringify([HOME_ANIMALS_TEXT.where, HOME_ANIMALS_TEXT.whereShort]), /[–—]/);
  });

  it('counts exactly these: Piggies, Chickens, Butterflies always; Batterflies, Piglets, Chicks, Caterpillars when here', () => {
    assert.deepEqual(HOME_ANIMALS.map((a) => a.id), ['npc_piggy', 'npc_chicken', 'npc_butterfly', 'npc_batterfly', 'piglet', 'chick', 'caterpillar']);
    // The crowding's count: yours drawn here, not a feature's, a Quarter pet or a visited home's (animal-mood-feature crowdAnimals).
    assert.match(src('js/features/animal-mood-feature.js'), /t\?\.classId === classId && !t\.featureId && !t\.quarterPet && !t\.yardVisit/);
  });
});

describe('#2069 wired in', () => {
  it('the interior row asks for it, beside Decorate', () => {
    const fn = src('js/features/homes-feature.js').split('function renderModes(engine) {')[1].split('\n}\n')[0];
    const inside = fn.slice(fn.indexOf("scene.room === 'interior'"), fn.indexOf(': [...yardButtons'));
    assert.match(inside, /\.\.\.\(engine\.query\?\.\('homeModesExtra', engine\) \|\| \[\]\)/);
  });

  it('the feature asks the place, not the street alone', () => {
    const f = src('js/features/home-animals-feature.js');
    assert.match(f, /homeAnimalsPlace\(engine\?\.homeContext\?\.\(\), engine\?\.dropTsid \|\| engine\?\.streetTsid\)/);
    assert.doesNotMatch(f, /room === 'street';/);
  });
});

describe("#2069 limits match the server's", () => {
  const file = join(SITE_DIR, 'data', 'yard-verbs.json');
  it("the site's crowd numbers are the game's", { skip: !existsSync(file) && 'no site repo' }, () => {
    const crowd = JSON.parse(readFileSync(file, 'utf8')).crowd;
    for (const [cls, c] of Object.entries(POPULATION_CONTROLS)) assert.deepEqual(crowd.controls[cls], [c.perWidth, c.minMax, c.maxMax], cls);
    assert.deepEqual(crowd.cards, CROWD_CARDS.map((c) => [c.id, c.share]));
  });

  it('inside, the limit shown is never more than the site keeps for a visitor (herdCap at PLACE_WIDTH)', { skip: !existsSync(file) && 'no site repo' }, () => {
    const crowd = JSON.parse(readFileSync(file, 'utf8')).crowd;
    const php = readFileSync(join(SITE_DIR, 'src', 'HomeYard.php'), 'utf8');
    assert.match(php, /\$width = isset\(\$state->place\) \? self::PLACE_WIDTH/);
    const placeWidth = Number(/PLACE_WIDTH = ([\d.e+]+);/.exec(php)[1]);
    // HomeYard::herdCap, line for line.
    const herdCap = (cls, width, upgrades) => {
      const c = crowd.controls[cls];
      let max = Math.min(Math.max(Math.round(width / 1000) * c[0], c[1]), c[2]);
      const card = crowd.cards.find(([id]) => upgrades.includes(id));
      if (card) max += Math.round(max * card[1]);
      return max;
    };
    for (const cls of Object.keys(POPULATION_CONTROLS)) {
      for (const upgrades of [[], ['herdkeeping_animal_sadness_1'], ['herdkeeping_animal_sadness_2']]) {
        for (const width of [800, 1500, 2400, 3600, 6000, 12000]) {
          const shown = sadnessMax(cls, { width, pol: true, upgrades });
          assert.ok(shown <= herdCap(cls, placeWidth, upgrades), `${cls} ${width} ${upgrades}`);
          // And on the street the two agree for the same width.
          assert.equal(shown, herdCap(cls, width, upgrades), `${cls} ${width} ${upgrades}`);
        }
      }
    }
  });
});
