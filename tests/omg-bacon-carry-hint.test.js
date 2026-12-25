/**
 * 2026-12-18 (live chat): OMG, Bacon! counts a Hog-tied Piggy only when it is carried in the pack
 * and your own avatar is in the Snap (js/snap-subjects.js, R64: a Hog-tied Piggy cannot be dropped,
 * as hogtied_piggy.js hid Drop), but the quest step and the greyed Drop said nothing of it.
 * Glitch's omg_bacon.js had no requirements, so the carry rule is ours, and the words now say it.
 *
 * Call 9 (Austin 2026-12-18, "Also count one shown in a Storage Display Box"): Glitch let a Hog-Tied
 * Piggy sit in a Storage Display Box (hogtied_piggy.js has no no_bag tag; released() 220-226 frees it
 * from one), so a box in the Snap that shows one counts as the Hog-Tied Piggy, with or without you in it.
 * The box's target says what it shows (home-storage-feature: state.display { classTsid, count }).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { analyzeSnapSubjects } from '../public/js/snap-subjects.js?v=8ead6553';
import { HERDKEEPING } from '../public/js/animal-husbandry.js?v=54ff1ea2';

const quests = JSON.parse(readFileSync(new URL('../public/assets/content/quests.json', import.meta.url), 'utf8'));
const CAM = { x: 0, y: 0, w: 1000, h: 600 };
const ent = (classId, x, extra = {}) => ({ classId, x, y: 500, w: 60, h: 60, ...extra });
const box = (x, display) => ent('home_storage', x, { state: { uid: 7, owner: 1, itemClass: 'bag_furniture_sdb', ...(display ? { display } : {}) } });
const boxScene = (boxes, { player = { x: 5000, y: 500 }, inv = {} } = {}) => analyzeSnapSubjects({
  cam: CAM,
  player,
  interactables: [ent('npc_piggy', 300), ent('dropped_item', 400, { state: { classTsid: 'piglet' } }), ...boxes],
  inv,
});
const scene = (player) => analyzeSnapSubjects({
  cam: CAM,
  player,
  interactables: [ent('npc_piggy', 300), ent('dropped_item', 400, { state: { classTsid: 'piglet' } })],
  inv: { hogtied_piggy: 1 },
});

describe('OMG, Bacon! carry rule', () => {
  it('a carried Hog-tied Piggy counts with you in the Snap beside a Piggy and a dropped Piglet', () => {
    assert.ok(scene({ x: 500, y: 500 }).events.includes('snap:omg_bacon'));
  });

  it('it does not count with you out of the Snap', () => {
    assert.ok(!scene({ x: 5000, y: 500 }).events.includes('snap:omg_bacon'));
  });

  it('a Storage Display Box in the Snap showing a Hog-Tied Piggy counts as it, you out of the photo', () => {
    const r = boxScene([box(600, { classTsid: 'hogtied_piggy', count: 1 })]);
    assert.ok(r.events.includes('snap:omg_bacon'));
    assert.equal(r.counts.hogtied_piggy, 1);
    assert.equal(boxScene([box(600, { classTsid: 'hogtied_piggy_explorer', count: 2 })]).counts.hogtied_piggy, 2);
  });

  it('a box out of the Snap, empty, or showing something else does not', () => {
    for (const b of [box(5000, { classTsid: 'hogtied_piggy', count: 1 }), box(600, null), box(600, { classTsid: 'cherry', count: 4 }), box(600, { classTsid: 'hogtied_piggy', count: 0 })]) {
      assert.ok(!boxScene([b]).events.includes('snap:omg_bacon'), JSON.stringify(b.state));
    }
    // Only a display box's showing counts: another target's state naming a piggy is not a picture of one.
    const other = ent('home_lamp', 600, { state: { display: { classTsid: 'hogtied_piggy', count: 1 } } });
    assert.ok(!boxScene([other]).events.includes('snap:omg_bacon'));
  });

  it('a box and a carried one add up; Animal Q-razy and the rest are unchanged by a box', () => {
    const r = boxScene([box(600, { classTsid: 'hogtied_piggy', count: 1 })], { player: { x: 500, y: 500 }, inv: { hogtied_piggy: 1 } });
    assert.equal(r.counts.hogtied_piggy, 2);
    assert.equal(r.counts.npc_piggy, 1, 'a box of piggies is no Piggy');
  });

  const step = quests.omg_bacon.requirements.map((r) => r.desc).join(' ');

  it('the quest step says you can carry it and be in the photo yourself', () => {
    assert.match(step, /Snap a Piggy, a Hog-Tied Piggy, and a Piglet in one photo/);
    assert.match(step, /carry the Hog-Tied Piggy/i);
    assert.match(step, /you are in the photo/i);
  });

  it('the greyed Drop names the quest and the carry rule', () => {
    assert.match(HERDKEEPING.useRelease, /^Use Release to set the Piggy down\./);
    assert.match(HERDKEEPING.useRelease, /OMG, Bacon!/);
    assert.match(HERDKEEPING.useRelease, /carry it and be in the photo yourself/);
  });

  it('plain words: no em or en dashes', () => {
    for (const said of [step, HERDKEEPING.useRelease]) assert.doesNotMatch(said, /[–—]/);
  });
});
