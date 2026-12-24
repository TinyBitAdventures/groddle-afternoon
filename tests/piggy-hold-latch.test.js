/**
 * 2026-12-18 (live chat): a Piggy frozen at the yard doorway. A yard Piggy (animal-husbandry extra,
 * or the visitor's copy in yard-verbs-mp) mid look_screen / sniff (piggyPathPose 'look' / 'sniff',
 * playClip restore:false: loop false, _piggyPathIdle) that a player then opens the menu on got pose
 * 'stand', which cleared _piggyPathIdle but left the stopped clip. From the next frame stepExtra
 * (and stepAnimals) read !loop && !piggyIdle as a verb's one-shot: held for good with no one at it,
 * and piggyPathPose was never asked to walk it again. Since v0.111.0 (#1354). Now the walk frames
 * come back when the idle clip is cut short.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=e13633b2';

/** The yard hold test (animal-husbandry-feature.js stepExtra, yard-verbs-mp-feature.js stepAnimals). */
const yardHeld = (spr, acting) => {
  const piggyIdle = Boolean(spr._piggyPathIdle);
  const oneShot = !spr.loop && !piggyIdle;
  return { oneShot, held: acting || oneShot };
};

const fakeSprite = () => ({
  x: 790,
  y: 620,
  loop: false,
  playing: false,
  textures: [{ look: 1 }],
  scale: { x: 1 },
  gotoAndStop() { this.playing = false; },
  gotoAndPlay() { this.playing = true; },
  play() { this.playing = true; },
});

const setup = (target, walk = [{ w: 1 }, { w: 2 }]) => {
  const engine = { textures: { piggyWalk: { frames: walk } }, query: () => null, param: () => null, setData() {} };
  // The record's pathPose is 'look' (no clip sheet loads in node) ...
  animalMoodFeature.piggyPathPose(target, 'look', engine);
  // ... and the sprite as playClip(lookScreen, { restore: false }) leaves it once the clip ends.
  Object.assign(target.sprite, { loop: false, playing: false, textures: [{ look: 1 }], _piggyPathIdle: true });
  return { engine, walk };
};

const owners = {
  'the owner\'s yard Piggy': () => ({ classId: 'npc_piggy', husbandryAnimal: 'a1', featureId: 'animal-husbandry', sprite: fakeSprite(), state: { mood: 0, hunger: 0 } }),
  'a visitor\'s copy': () => ({ classId: 'npc_piggy', featureId: 'yard-verbs-mp', sprite: fakeSprite(), state: { mood: 0, hunger: 0 } }),
};

describe('a yard Piggy whose look idle a player cuts short walks again', () => {
  for (const [name, make] of Object.entries(owners)) {
    it(`${name}: no hold once the menu closes, standing on its walk frames`, () => {
      const target = make();
      const spr = target.sprite;
      const { engine, walk } = setup(target);
      // A player opens its menu: pose 'stand'.
      assert.equal(yardHeld(spr, true).oneShot, false);
      animalMoodFeature.piggyPathPose(target, 'stand', engine);
      assert.equal(spr.textures[0], walk[0], 'back on its walk frames');
      assert.equal(spr.loop, true);
      assert.equal(spr.playing, false, 'standing on the first walk frame');
      // The menu closes: nothing holds it, and the path walks it on.
      assert.equal(yardHeld(spr, false).held, false, `still held: loop=${spr.loop} _piggyPathIdle=${spr._piggyPathIdle}`);
      animalMoodFeature.piggyPathPose(target, 'walk', engine);
      assert.equal(spr.playing, true);
    });
  }

  it('the same for a sniff cut short by a food stop (pose eat)', () => {
    const target = owners['the owner\'s yard Piggy']();
    const { engine, walk } = setup(target);
    animalMoodFeature.piggyPathPose(target, 'eat', engine);
    assert.equal(spr0(target), walk[0]);
    assert.equal(yardHeld(target.sprite, false).held, false);
  });

  it('with no walk frames loaded it keeps the idle mark, so the stopped clip is still no hold', () => {
    const target = owners['the owner\'s yard Piggy']();
    const { engine } = setup(target, []);
    animalMoodFeature.piggyPathPose(target, 'stand', engine);
    assert.equal(yardHeld(target.sprite, false).held, false);
  });
});

function spr0(target) {
  return target.sprite.textures[0];
}
