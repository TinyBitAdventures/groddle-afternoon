/**
 * Live report 2026-12-12: a player threw a Party Space, took Teleport home, and every home Chicken
 * left for good. The party's place hold (engine.instanceHold 'party', party-spaces-feature enterParty
 * and setupSpace) was cleared only by Leave party, the party ending, or the feature's onStreetEnter on
 * a real street. A home is a scene (game.js teleportHome -> renderHomeScene), with no onStreetEnter,
 * so the hold came home: engine.transientInstance() was true there, the home street counted as an
 * instance, and an instance is a gloomy place (animal-mood.js locationIsDepressing). On load in a
 * gloomy place Chickens leave and Butterflies vanish (gloomOnLoad), and their husbandry slot rows go
 * for good (animal-husbandry-feature vanishExtra); Piggies were sad by place. The birthday room's
 * hold came home the same way.
 *
 * The guard: a place you own is never gloomy (animal-mood-feature animalPlaceIsDepressing, ownsPlace).
 * Glitch ran locationIsDepressing on the animal's real location (items/include/animal_sadness.js
 * 1-62), and a home was never one of its gloomy places.
 * The leak: a scene clear (feature-host streetClear with no street arriving) runs the features'
 * onSceneEnter, where the party lets go of its hold; tests/place-holds-scene.test.js has every
 * PLACE_HOLD and game.js's side.
 *
 * Run: node --test tests/home-animals-party-hold.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { startParty, PARTY_SPACES } from '../public/js/party-spaces.js?v=53d849e2';
import { partySpacesFeature } from '../public/js/features/party-spaces-feature.js?v=99fe9071';
import { animalMoodFeature, animalPlaceIsDepressing } from '../public/js/features/animal-mood-feature.js?v=b25067dc';
import { createAnimalState } from '../public/js/animals.js?v=e945abf0';

const MOON = PARTY_SPACES.moon.streetTsid;
const HOME = 'RH_HOME_EXT';
const FROM = { tsid: 'GLI32G3NUTD100I', label: 'Somewhere', x: 1234, y: -89 };
const ALL_ROWS = ['a33', 'a46', 'a47', 'a48', 'a49'];

/** A home animal as animal-husbandry-feature draws it (husbandryAnimal; husbandryVanish drops its slot row). */
function homeAnimal(classId, id, slotRows) {
  const row = { id, classId };
  slotRows.push(row);
  return {
    classId,
    husbandryAnimal: true,
    row,
    state: createAnimalState(classId, {}),
    sprite: { x: 400, y: 500, vx: 0, range: 90, baseX: 400, scale: { x: 1 }, anchor: { y: 1 }, visible: true, destroyed: false },
    husbandryVanish() {
      const i = slotRows.indexOf(row);
      if (i >= 0) slotRows.splice(i, 1);
      return () => {};
    },
  };
}

/** game.js's engine, as far as these features read it (transientInstance is game.js engine.transientInstance's formula). */
function makeEngine(home = {}) {
  const data = {};
  const engine = {
    data,
    mode: 'solo',
    started: true,
    instanceHold: null,
    sceneTsid: null,
    streetTsid: FROM.tsid,
    street: { tsid: FROM.tsid, hubId: '58', hubName: 'Groddle Forest', bounds: { l: 0, r: 3000 } },
    worldW: 3000,
    groundY: 500,
    pc: { energy: 80, mood: 50, imaginationUpgrades: [] },
    inv: {},
    learnedSkills: [],
    interactables: [],
    droppedItems: { streets: {} },
    textures: {},
    platforms: [],
    player: { x: 0, y: 0 },
    inScene() { return Boolean(engine.sceneTsid && engine.streetTsid === engine.sceneTsid); },
    // anyTransientInstance() and instanceTripHeld() are false here (no quest instance, no #1160 trip).
    transientInstance: () => engine.inScene() || Boolean(engine.instanceHold),
    homeContext: () => ({ inHome: engine.streetTsid === HOME, owned: true, place: 'street', ...home }),
    acting: () => false,
    actingOn: () => false,
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    say() {}, save() {}, toast() {}, pushActivity() {}, playSound() {}, unregister() {},
  };
  return engine;
}

describe('home animals after a Party Space', () => {
  const realNow = Date.now;
  let clock = 1_797_100_000_000;
  afterEach(() => {
    Date.now = realNow;
    animalMoodFeature.onStreetClear();
    partySpacesFeature.restore({});
  });

  /**
   * In a Party Space, then home the way teleportHome draws it: the world cleared with no street
   * arriving (game.js clearWorldEntities -> features.streetClear), the home street drawn, the herd
   * drawn, five seconds of frames. `hold` at home: 'trip' keeps what the trip left, 'none' clears it
   * (as Leave party does), 'leaked' puts the party's hold back whatever the trip did (the live bug).
   */
  function run({ hold = 'trip' } = {}) {
    Date.now = () => clock;
    const party = startParty(null, 'party_pack_toxic_moon', { now: clock }).party;
    party.inside = true;
    party.returnTo = { ...FROM };
    partySpacesFeature.restore(JSON.parse(JSON.stringify({ instructionsRead: true, party })));
    const host = createFeatureHost([partySpacesFeature, animalMoodFeature]);
    const engine = makeEngine();
    // In the party: enterParty / setupSpace set the place hold.
    engine.streetTsid = MOON;
    engine.street = { tsid: MOON, hubId: '', hubName: '', bounds: { l: 0, r: 3000 } };
    engine.instanceHold = 'party';
    host.tick(16, clock, engine);
    assert.equal(engine.transientInstance(), true, 'a Party Space is an instance');
    // Teleport home: renderHomeScene clears the world with no street arriving and draws the home.
    host.streetClear(engine, { arriving: false });
    engine.streetTsid = HOME;
    engine.street = { tsid: HOME, label: 'Your Home Street', hubId: 'home', hubName: 'Homes', bounds: { l: 0, r: 3000 } };
    if (hold === 'none') engine.instanceHold = null;
    if (hold === 'leaked') engine.instanceHold = 'party';
    const rows = [];
    const pigs = [homeAnimal('npc_piggy', 'a33', rows), homeAnimal('npc_piggy', 'a46', rows)];
    const chickens = ['a47', 'a48', 'a49'].map((id) => homeAnimal('npc_chicken', id, rows));
    engine.interactables = [...pigs, ...chickens];
    for (let s = 0; s < 5; s += 1) {
      clock += 1000;
      host.tick(1000, clock, engine);
    }
    return { engine, rows };
  }

  it('control: home with no hold keeps every animal', () => {
    const { rows, engine } = run({ hold: 'none' });
    assert.deepEqual(rows.map((r) => r.id), ALL_ROWS);
    assert.equal(animalPlaceIsDepressing(engine), false);
  });

  it('a hold left over at home does not make your home gloomy', () => {
    const { engine } = run({ hold: 'leaked' });
    assert.equal(engine.transientInstance(), true, 'the leftover hold still reads as an instance');
    assert.equal(animalPlaceIsDepressing(engine), false, 'home is depressing');
    assert.equal(engine.data.animalMoodDepressing, '0');
  });

  it('the saved home Chickens stay (a47-a49 in the slot), the Piggies too', () => {
    const { rows } = run({ hold: 'leaked' });
    assert.deepEqual(rows.map((r) => r.id), ALL_ROWS, 'rows deleted from the husbandry slot');
  });

  it('the trip home leaves the party: no hold, not inside, home is no instance', () => {
    const { engine, rows } = run();
    assert.equal(engine.instanceHold, null, 'the party hold came home');
    assert.equal(engine.transientInstance(), false, 'home counts as an instance');
    assert.equal(engine.data.partyInside, '0', 'still inside the party');
    assert.equal(engine.data.animalMoodDepressing, '0');
    assert.deepEqual(rows.map((r) => r.id), ALL_ROWS);
  });
});

describe('animalPlaceIsDepressing: a place you own is never gloomy', () => {
  afterEach(() => animalMoodFeature.onStreetClear());
  const held = (home, tsid = HOME) => {
    const engine = makeEngine(home);
    engine.streetTsid = tsid;
    engine.street = { tsid, hubId: 'home', hubName: 'Homes', bounds: { l: 0, r: 3000 } };
    engine.instanceHold = 'party';
    return engine;
  };

  for (const place of ['street', 'interior', 'treehouse', 'apartment']) {
    it(`your own ${place}, under an instance flag`, () => {
      animalMoodFeature.onStreetClear();
      assert.equal(animalPlaceIsDepressing(held({ place, inHome: true, owned: true }, `T_${place}`)), false);
    });
  }

  it("someone else's home still follows the rule (an instance there is gloomy)", () => {
    animalMoodFeature.onStreetClear();
    assert.equal(animalPlaceIsDepressing(held({ inHome: true, owned: false }, 'VISIT_1')), true);
  });

  it('a street away from home still follows the rule', () => {
    animalMoodFeature.onStreetClear();
    assert.equal(animalPlaceIsDepressing(held({ inHome: false, owned: true }, FROM.tsid)), true);
  });
});
