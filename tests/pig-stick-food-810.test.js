/**
 * #810: Piggies escaped the Pig Stick to eat. Working a fruiting tree (or dropping food) far from a
 * placed Magic Pig Stick sent every hungry Piggy of yours off to it, and the yard walk then put a Piggy
 * more than 1,400 px from its path straight back (YARD_SNAP_PX), so it seemed to vanish.
 * Glitch: npc_piggy.js onContainerItemAdded 1395-1406, onContainerItemStateChanged 1417-1430 and
 * onTwiceDaily 1880-1910 skip food outside move_limits (x - w .. x + w): one check
 * (animal-husbandry.js insideStickWindow) for a food drop, a tree worked, the tick and the away-time yard.
 * Run: node --test tests/pig-stick-food-810.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAnimalState } from '../public/js/animals.js?v=83b08edb';
import { advanceYard, insideStickWindow } from '../public/js/animal-husbandry.js?v=53fbae26';
import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=7b105435';
import { followYardPath, yardPathTime, yardWanderAt } from '../public/js/yard-wander.js?v=79ad0b9a';

const STICK = { x: 300, w: 250 };

function homeEngine(targets, stick = STICK) {
  return {
    started: true,
    street: { tsid: 'HOME_595', hubId: 'home', hubName: 'Homes' },
    streetTsid: 'HOME_595',
    inScene: () => false,
    transientInstance: () => false,
    interactables: targets,
    droppedItems: { streets: {} },
    textures: {},
    platforms: [],
    player: { x: 2000, y: 500 },
    acting: () => false,
    param: () => null,
    setData: () => {},
    say: () => {},
    save: () => {},
    // animal-husbandry-feature piggyStickLimits: a Piggy of yours and the placed Magic Pig Stick.
    query: (name, target) => (name === 'piggyStickLimits' && target?.husbandryAnimal ? stick : null),
  };
}

function hungryPig(x) {
  return {
    classId: 'npc_piggy',
    husbandryAnimal: 'a1',
    state: createAnimalState('npc_piggy', { hunger: 3, mood: 1, hungerAt: Date.now() + 3600e3 }),
    sprite: { x, y: 500, scale: { x: 1 }, visible: true, destroyed: false },
  };
}

function workTree(treeX, stick = STICK) {
  animalMoodFeature.onStreetClear();
  const pig = hungryPig(320);
  const egg = { classId: 'trant_egg', state: { fruitCount: 6 }, sprite: { x: treeX, y: 500, destroyed: false } };
  const engine = homeEngine([pig, egg], stick);
  engine.player.x = treeX;
  animalMoodFeature.onEvent('trant_egg:pet', 1, engine);
  const last = String(animalMoodFeature._state().lastEvent || '');
  const held = pig.sprite._moodHold === true;
  animalMoodFeature.onStreetClear();
  return { last, held };
}

describe('#810 the Pig Stick keeps a hungry Piggy from food outside its window', () => {
  it('the window is the stick\'s x ± its distance (move_limits)', () => {
    assert.equal(insideStickWindow(STICK, 50), true);
    assert.equal(insideStickWindow(STICK, 550), true);
    assert.equal(insideStickWindow(STICK, 551), false);
    assert.equal(insideStickWindow({ x: 300, distance: 100 }, 401), false, 'a placed stick row');
    assert.equal(insideStickWindow(null, 9999), true, 'no stick: anywhere');
    assert.equal(insideStickWindow(STICK, undefined), true, 'no x known: counts');
  });

  it('working a fruiting Egg Plant 1,700 px from the stick does not send the stick-bound Piggy', () => {
    const { last, held } = workTree(2000);
    assert.doesNotMatch(last, /^seek:trant/, `the Piggy set off for the tree (${last})`);
    assert.equal(held, false, 'the Piggy was taken off its yard walk');
  });

  it('a tree inside the window still calls it', () => {
    const { held } = workTree(450);
    assert.equal(held, true, 'the Piggy walks to a tree inside its window');
  });

  it('with no stick placed it goes for the far tree, as before', () => {
    const { held } = workTree(2000, null);
    assert.equal(held, true);
  });

  it('away from home, the yard\'s trees with an x keep to the window too', () => {
    const p = { id: 'p1', classId: 'npc_piggy', state: createAnimalState('npc_piggy', { hunger: 3, mood: 3, hungerAt: 1000 }) };
    const far = { classTsid: 'trant_fruit', fruitCount: 2, x: 2000 };
    const events = advanceYard({ animals: [p], machines: [] }, 1001, { food: { stacks: [], trees: [far], stick: { x: 500, distance: 300 } } });
    assert.equal(events.filter((e) => e.type === 'ate').length, 0);
    assert.equal(far.fruitCount, 2);
  });

  it('a Piggy far from its path walks back instead of vanishing', () => {
    const animal = { id: 'a1', classId: 'npc_piggy', homeX: STICK.x, stick: { x: STICK.x, distance: STICK.w }, worldW: 4000, wall: null };
    const t = Date.now();
    const at = yardWanderAt(animal, yardPathTime(t));
    const spr = { x: at.x + 1700, y: 500, scale: { x: 1 }, baseScale: 0.97 };
    const before = spr.x;
    followYardPath(spr, { holdUntil: 0 }, { animal, nowMs: t, dtMs: 16.67, groundAt: () => 500 });
    const moved = Math.abs(spr.x - before);
    assert.ok(moved > 0 && moved < 50, `one frame moved it ${Math.round(moved)} px`);
    assert.ok(spr.x < before, 'towards its path');
  });
});
