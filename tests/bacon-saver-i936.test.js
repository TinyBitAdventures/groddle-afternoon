/**
 * I936 (Austin 2026-12-29): Bacon Saver, a badge for feeding 17 starving street Piggies.
 * Remake: js/bacon-saver.js, content.js runVerb feed, js/achievements.js, js/features/street-objects-feature.js, game.js.
 * The server's half (two people at one Piggy): groddle-afternoon-server objects_pigs_starving_test.go.
 * Run: node --test tests/bacon-saver-i936.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runVerb } from '../public/content.js?v=f9555841';
import { applyAchievementProgress, createAchievementState, getAchievementProgress, achievementConditionText, worldVerbAchievementCounters } from '../public/js/achievements.js?v=0821474e';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=102d746f';
import { PIGGY_TICK_MS, advancePiggies, piggyMoodLabel } from '../public/js/animal-mood.js?v=c8cc8797';
import { BACON_SAVER, BACON_SAVER_BADGES, BACON_SAVER_COUNT, STARVING_FED, fedFromStarving, isStarving, starvingFeedCounts } from '../public/js/bacon-saver.js?v=523362c7';
import { imageSize } from '../tools/image-size.mjs';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const STREET = 'GA5101HF7F429V5';
const pig = (hunger, over = {}) => ({ classId: 'npc_piggy', animalKey: `${STREET}:npc_piggy:2`, state: { hunger, mood: 1, hungerAt: Date.now() + PIGGY_TICK_MS, moodVersion: 1 }, ...over });
const feed = (target, food = 'corn', n = 1, inv = { [food]: 5 }) => runVerb(target, `feed:${food}:${n}`, { pc: { level: 1, xp: 0, mood: 100, maxMood: 100 }, inv, learned: [] });

before(async () => { await loadContentCatalogsFromDir(join(pub, 'assets/content')); });

/** game.js: what a feed adds to the badge. */
function count(state, target, result, { online = false, grant = null, street = STREET } = {}) {
  if (result.starvingFed) result.starvingFed = starvingFeedCounts({ starvingFed: true, target, streetTsid: street, online, grant });
  return worldVerbAchievementCounters('npc_piggy', 'feed:corn:1', result).flatMap((e) => applyAchievementProgress(state, e.counter, e.amount));
}
const have = (state) => getAchievementProgress(state, BACON_SAVER).conditions[0].current;

describe('I936: Bacon Saver', () => {
  it('starving is what the Piggy itself says: Starving, or About to croak', () => {
    for (let h = 0; h <= 10; h += 1) assert.equal(isStarving(h), /^(Starving|About to croak)/.test(piggyMoodLabel({ hunger: h, mood: 1 })), `hunger ${h}`);
    assert.equal(isStarving(undefined), false);
  });

  it('a street Piggy left alone starves 32 hours after it last ate', () => {
    const state = { hunger: 0, mood: 1, isDaily: 1, hungerAt: PIGGY_TICK_MS, moodVersion: 1 };
    const rows = [{ state }];
    advancePiggies(rows, 30 * 3600_000);
    assert.equal(isStarving(state.hunger), false);
    advancePiggies(rows, 32 * 3600_000);
    assert.equal(isStarving(state.hunger), true);
  });

  it('counts a feed that takes a starving Piggy to full, and only that', () => {
    const state = createAchievementState();
    for (const [hunger, food, want] of [[10, 'corn', 1], [9, 'corn', 1], [8, 'corn', 0], [0, 'corn', 0], [10, 'cherry', 0]]) {
      const was = have(state);
      const target = pig(hunger);
      const result = feed(target, food);
      assert.equal(result.ok, true);
      count(state, target, result);
      assert.equal(have(state) - was, want, `${food} at hunger ${hunger}`);
    }
    // The same Piggy again: it is full now. A stack is one feed.
    const target = pig(10);
    const was = have(state);
    count(state, target, feed(target, 'corn', 5));
    count(state, target, feed(target));
    assert.equal(have(state) - was, 1);
  });

  it('only the street\'s own Piggies: not one you own, raised or released, nor one from elsewhere', () => {
    const yes = pig(10);
    assert.equal(starvingFeedCounts({ starvingFed: true, target: yes, streetTsid: STREET }), true);
    for (const target of [pig(10, { husbandryAnimal: true }), pig(10, { featureId: 'x' }), pig(10, { animalKey: `${STREET}:husbandry:7` }), pig(10, { animalKey: '' })]) {
      assert.equal(starvingFeedCounts({ starvingFed: true, target, streetTsid: STREET }), false);
    }
    assert.equal(starvingFeedCounts({ starvingFed: true, target: yes, streetTsid: 'GOTHER' }), false);
  });

  it('online only the server\'s word counts', () => {
    const say = (grant) => starvingFeedCounts({ starvingFed: true, target: pig(10), streetTsid: STREET, online: true, grant });
    assert.equal(say(null), false);
    assert.equal(say({}), false);
    assert.equal(say({ starvingFed: true }), true);
    // obj_ok: the Piggy as the server had it, and as it is. The second of two feeders finds it full.
    assert.equal(fedFromStarving({ hunger: 10 }, { hunger: 0 }), true);
    assert.equal(fedFromStarving({ hunger: 0 }, { hunger: 0 }), false);
    assert.equal(fedFromStarving({ hunger: 9 }, { hunger: 9 }), false, 'a snack');
    assert.equal(fedFromStarving(undefined, { hunger: 0 }), false);
    const feature = read('public/js/features/street-objects-feature.js');
    assert.match(feature, /starvingFed: msg\.verb === 'feed' && fedFromStarving\(msg\.before, msg\.obj\)/);
    assert.match(feature, /if \(grant\.starvingFed\) out\.starvingFed = true;/);
    assert.match(read('public/game.js'), /starvingFeedCounts\(\{ starvingFed: true, target, streetTsid: currentStreetTsid, online: engine\.mode === 'multiplayer', grant: sharedGrant \}\)/);
  });

  it('is earned on the 17th and not before, once', () => {
    const state = createAchievementState();
    let earned = 0;
    for (let i = 0; i < BACON_SAVER_COUNT + 3; i += 1) {
      const target = pig(10);
      const updates = count(state, target, feed(target));
      if (updates.some((u) => u.classTsid === BACON_SAVER && u.unlocked)) { earned += 1; assert.equal(i + 1, BACON_SAVER_COUNT); }
    }
    assert.equal(earned, 1);
  });

  it('is in the badge list with plain words, and its row reads well', () => {
    const def = getAchievementCatalog()[BACON_SAVER];
    assert.deepEqual(def, JSON.parse(JSON.stringify(BACON_SAVER_BADGES[BACON_SAVER])));
    assert.equal(`${def.conditions[0].group}:${def.conditions[0].name}`, STARVING_FED);
    assert.doesNotMatch(`${def.name} ${def.desc} ${def.statusText}`, /glitch|[–—]/i);
    const state = createAchievementState();
    applyAchievementProgress(state, STARVING_FED, 11);
    assert.equal(achievementConditionText(getAchievementProgress(state, BACON_SAVER).conditions[0]), 'Starving Piggies Fed: 11 / 17');
  });

  it('is new: no badge of Glitch\'s counts animals fed', () => {
    const dir = join(root, '../glitch-GameServerJS/achievements');
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /animals_fed/, f);
  });

  it('has its picture at every size the game and the pages draw', () => {
    const row = JSON.parse(read('public/assets/content/badge-icons-generated.json'))[BACON_SAVER];
    const size = (rel) => { const s = imageSize(readFileSync(join(pub, rel))); return [s.w, s.h, s.format]; };
    assert.deepEqual(size(row.path), [180, 180, 'webp']);
    for (const [k, w] of [['2x', 360], ['96w', 96], ['48w', 48]]) assert.deepEqual(size(`assets/page-art/badges/${BACON_SAVER}@${k}.webp`), [w, w, 'webp']);
  });
});
