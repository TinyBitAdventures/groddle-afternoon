/**
 * I1322 (Austin 2026-12-30): Keeps the Doctor Away, a badge for starting Apple a Day 101 times, with Mab.
 * Run: node --test tests/i1322-keeps-the-doctor-away.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPLE_A_DAY, APPLE_A_DAY_STARTED, DOCTOR_AWAY, DOCTOR_AWAY_COUNT } from '../public/js/apple-a-day.js?v=d71ae341';
import { buffTriggersFeature } from '../public/js/features/buff-triggers-feature.js?v=becad3e8';
import { applyBuff, createBuffState, hasBuff, removeBuff } from '../public/js/buffs.js?v=fb2640f6';
import { applyAchievementProgress, createAchievementState, getAchievementProgress } from '../public/js/achievements.js?v=7bfae258';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=3a86ad8f';

const pub = join(import.meta.dirname, '../public');
before(async () => { await loadContentCatalogsFromDir(join(pub, 'assets/content')); });

function rig() {
  const buffs = createBuffState();
  const state = createAchievementState();
  const unlocked = [];
  const engine = {
    hasBuff: (id) => hasBuff(buffs, id), applyBuff: (id) => applyBuff(buffs, id), removeBuff: (id) => removeBuff(buffs, id),
    buffRow: (id) => buffs.active[id], achievement: (c, n) => unlocked.push(...applyAchievementProgress(state, c, n).filter((u) => u.unlocked)),
    pushActivity() {}, setData() {}, query() {}, param: () => null,
  };
  return { buffs, engine, unlocked, have: () => getAchievementProgress(state, DOCTOR_AWAY).conditions[0].current };
}
const eat = (r, n = 1) => buffTriggersFeature.onEvent('apple:eat', n, r.engine);

describe('I1322: Keeps the Doctor Away', () => {
  it('counts the buff starting, never an apple eaten while it runs, and a handful as one', () => {
    const r = rig();
    eat(r);
    assert.equal(r.have(), 1);
    eat(r);
    eat(r, 5);
    assert.equal(r.have(), 1, 'still running');
    assert.ok(r.engine.hasBuff(APPLE_A_DAY));
    r.engine.removeBuff(APPLE_A_DAY);
    eat(r, 12);
    assert.equal(r.have(), 2);
    buffTriggersFeature.onEvent('cherry:eat', 1, r.engine);
    assert.equal(r.have(), 2);
  });

  it('the 101st start unlocks it once', () => {
    const r = rig();
    for (let i = 0; i < DOCTOR_AWAY_COUNT - 1; i += 1) { eat(r); r.engine.removeBuff(APPLE_A_DAY); }
    assert.equal(r.unlocked.length, 0);
    eat(r);
    assert.equal(r.unlocked.length, 1);
    r.engine.removeBuff(APPLE_A_DAY);
    eat(r);
    assert.equal(r.unlocked.length, 1);
  });

  it('is in the catalog under Cooking with Mab, has words for its count and a picture', () => {
    const def = JSON.parse(readFileSync(join(pub, 'assets/content/achievements.json'), 'utf8'))[DOCTOR_AWAY];
    assert.equal(def.category, 'cooking');
    assert.deepEqual(def.rewards, { xp: 150, favor: { giant: 'mab', points: 20 } });
    assert.equal(`${def.conditions[0].group}:${def.conditions[0].name}`, APPLE_A_DAY_STARTED);
    assert.ok(readFileSync(join(pub, 'js/achievement-words.js'), 'utf8').includes(`"${APPLE_A_DAY_STARTED}": "Apple a Day"`));
    assert.ok(existsSync(join(pub, `assets/badges/${DOCTOR_AWAY}.webp`)));
    const icons = JSON.parse(readFileSync(join(pub, 'assets/content/badge-icons-generated.json'), 'utf8'));
    assert.equal(icons[DOCTOR_AWAY].path, `assets/badges/${DOCTOR_AWAY}.webp`);
  });
});
