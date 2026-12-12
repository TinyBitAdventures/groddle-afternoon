// Lane yardcrowd (2026-12-11): chickens in your back yard sulked and some puffed away, because
// the crowding limit was halved everywhere but the home street. Glitch halves it only off a POL
// (GSJS items/include/animal_sadness.js getSadnessMax 126-151): every place you own keeps the full
// limit and the owner's Happy Animals cards. The back yard is RH_HOME_INT (homes-feature yardTsid).
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isCrowdSad, streetWidth } from '../public/js/animal-crowding.js?v=194c54a6';
import { createAnimalState } from '../public/js/animals.js?v=6d40e648';
import { animalCrowdChanged, animalMoodFeature, crowdLimit } from '../public/js/features/animal-mood-feature.js?v=98aba64c';

const HOUR = 60 * 60 * 1000;
/** Widths that give the brief's numbers: a starter back yard holds 8 Chickens, an expanded one 16. */
const STARTER = { l: 0, r: 2000 };
const EXPANDED = { l: 0, r: 4000 };
const OWN = { inHome: true, owned: true, room: 'interior', place: 'house' };

describe('Crowding in places you own (lane yardcrowd)', () => {
  const realNow = Date.now;
  let clock = 1_800_000_000_000;
  afterEach(() => {
    Date.now = realNow;
    animalMoodFeature.onStreetClear();
  });

  function place(targets, { tsid = 'RH_HOME_INT', bounds = STARTER, home = OWN, roll = '0.5', pc = {} } = {}) {
    const data = {};
    return {
      data,
      started: true,
      street: { tsid, hubId: '56', hubName: 'Groddle Forest', bounds },
      streetTsid: tsid,
      worldW: streetWidth(bounds),
      groundY: 500,
      pc: { energy: 80, mood: 50, imaginationUpgrades: [], ...pc },
      inv: {},
      learnedSkills: ['herdkeeping_1'],
      inScene: () => false,
      transientInstance: () => false,
      ...(home ? { homeContext: () => ({ ...home }) } : {}),
      interactables: [...targets],
      droppedItems: { streets: {} },
      textures: {},
      platforms: [],
      player: { x: 0, y: 0 },
      acting: () => false,
      param: (k) => (k === 'animalcrowdroll' ? roll : null),
      setData: (k, v) => { data[k] = v; },
      say: () => {},
      save: () => {},
    };
  }
  const chicken = () => ({
    classId: 'npc_chicken',
    state: createAnimalState('npc_chicken', {}),
    sprite: { x: 400, y: 500, vx: 0.45, range: 90, baseX: 400, scale: { x: 1 }, anchor: { y: 1 }, visible: true, destroyed: false },
  });
  const flock = (n) => Array.from({ length: n }, chicken);
  const tick = (engine, ms = 16) => {
    clock += ms;
    animalMoodFeature.onTick(ms, clock, engine);
  };
  /** Six chickens arrive one after another, then 30 game minutes pass (every sulk and recheck has run). */
  function settle(engine, chickens) {
    Date.now = () => clock;
    tick(engine);
    for (const c of chickens) animalCrowdChanged(engine, 'npc_chicken', { exclude: c });
    for (let t = 0; t < 30 * 60; t += 1) tick(engine, 1000);
  }

  it('a starter back yard holds the full limit: 6 chickens, none sulk or leave', () => {
    const chickens = flock(6);
    const engine = place(chickens);
    assert.equal(crowdLimit(engine, 'npc_chicken'), 8, 'not halved to 4');
    settle(engine, chickens);
    assert.equal(engine.interactables.length, 6, 'none puffed away');
    assert.ok(chickens.every((c) => !isCrowdSad(c.state, clock) && !c.state.crowdGone), 'none sulk');
    assert.equal(animalMoodFeature._state().crowdStats.gone, 0);
  });

  it('an expanded back yard holds 16: 6 chickens never sulk, even on the worst roll', () => {
    const chickens = flock(6);
    const engine = place(chickens, { bounds: EXPANDED, roll: '0' });
    assert.equal(crowdLimit(engine, 'npc_chicken'), 16, 'not halved to 8');
    settle(engine, chickens);
    assert.equal(engine.interactables.length, 6);
    assert.ok(chickens.every((c) => !isCrowdSad(c.state, clock) && !c.state.crowdGone));
    assert.equal(engine.data.animalCrowdSad, '0');
  });

  it('a public street of the same width still halves it, and its chickens sulk', () => {
    const chickens = flock(6);
    const engine = place(chickens, { tsid: 'GLI2V0UN7RD1T2J', home: { inHome: false, owned: true } });
    assert.equal(crowdLimit(engine, 'npc_chicken'), 4);
    Date.now = () => clock;
    tick(engine);
    animalCrowdChanged(engine, 'npc_chicken', { exclude: chickens[5] });
    tick(engine, 12000);
    assert.ok(chickens.slice(0, 5).some((c) => isCrowdSad(c.state, clock)), 'over a halved limit they sulk');
  });

  it('every place you own keeps the full limit and your Happy Animals cards; a visit does not', () => {
    const cards = { imaginationUpgrades: ['herdkeeping_animal_sadness_1', 'herdkeeping_animal_sadness_2'] };
    for (const [tsid, home] of [
      ['RH_HOME_EXT', { inHome: true, owned: true, place: 'street' }],
      ['RH_HOME_INT', OWN],
      ['RH_HOME_FLOOR_1', { inHome: true, owned: true, place: 'house' }],
      ['RH_HOME_TOWER_2', { inHome: true, owned: true, place: 'tower' }],
      ['RH_TREEHOUSE', { inHome: true, owned: true, place: 'treehouse' }],
      ['RH_APARTMENT', { inHome: true, owned: true, place: 'apartment' }],
    ]) {
      assert.equal(crowdLimit(place([], { tsid, home }), 'npc_chicken'), 8, tsid);
      // Super Happy Animals: round(8 * 0.2) more.
      assert.equal(crowdLimit(place([], { tsid, home, pc: cards }), 'npc_chicken'), 10, `${tsid} with the card`);
    }
    assert.equal(crowdLimit(place([], { tsid: 'RH_HOME_INT', home: { inHome: false, owned: true }, pc: cards }), 'npc_chicken'), 4, "someone else's home");
  });

  it('the back yard reads out your best Happy Animals card (QA animalCrowdCard)', () => {
    Date.now = () => clock;
    const engine = place(flock(2), { pc: { imaginationUpgrades: ['herdkeeping_animal_sadness_1'] } });
    tick(engine);
    animalCrowdChanged(engine, 'npc_chicken');
    assert.equal(engine.data.animalCrowdCard, 'herdkeeping_animal_sadness_1');
  });
});

describe('Encyclopedia herd lines (lane yardcrowd)', () => {
  it('draws the crowding limit, the doubled own-place limit, Chicken food and Set Free from game data', async () => {
    const { herdLines } = await import('../tools/encyclopedia/herd-lines.mjs');
    const { POPULATION_CONTROLS } = await import('../public/js/animal-crowding.js?v=194c54a6');
    const { BABY_ANIMALS } = await import('../public/js/animal-husbandry.js?v=2c309b28');
    const c = POPULATION_CONTROLS.npc_chicken;
    const lines = herdLines('animals:npc_chicken', null).join('\n');
    assert.match(lines, new RegExp(`${c.perWidth} npc_chicken for every 1,000 pixels of width \\(at least ${c.minMax}, at most ${c.maxMax}\\)`));
    assert.match(lines, /twice what a public street of the same width holds/);
    assert.match(lines, /back yard/);
    assert.match(lines, new RegExp(`never eats.*feed it ${BABY_ANIMALS.chick.feedsToGrow} Grain`));
    assert.match(lines, /Set Free is how you let a npc_chicken go/);
    for (const key of ['skills:herdkeeping_1', 'skills:remoteherdkeeping_1', 'animals:npc_piggy', 'animals:npc_butterfly']) {
      assert.ok(herdLines(key, null).length >= 2, key);
    }
    assert.deepEqual(herdLines('animals:npc_crab', null), []);
    assert.doesNotMatch(lines, /—/, 'no em-dashes');
  });

  it('the built Chicken, Herdkeeping and Remote Herdkeeping pages carry them', () => {
    for (const page of ['animals/npc_chicken', 'skills/herdkeeping_1', 'skills/remoteherdkeeping_1']) {
      const html = readFileSync(new URL(`../public/encyclopedia/${page}/index.html`, import.meta.url), 'utf8');
      assert.match(html, /Keeping animals/, page);
      assert.match(html, /twice what a public street of the same width holds/, page);
      assert.match(html, /A grown Chicken never eats/, page);
      assert.match(html, /Set Free is how you let/, page);
    }
  });
});
