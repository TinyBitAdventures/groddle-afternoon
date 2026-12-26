/**
 * Quests offered by a gate of ours wait until the player can do them (Austin 2026-11-30, card
 * quests, part 2). The quest flood research (2026-11-29) found a new player handed, by level 5,
 * quests that could not be started: The Ultimate Smoothie at Blending I (Plums and Strawberries no
 * vendor sells), Rising Moon at level 5 (mooning is the Emotional Bear's verb), Umbrian Black and
 * White (a Spice Mill and a Gassifier), Spreading the Love (the shrines of five Giants, through the
 * re-added Better Learning). None of them came from a 2012 giver: their gates are ours
 * (tools/quest-gates/table.mjs STAND_INS, the inferred triggers in build-quests.mjs, Better Learning).
 * tools/quest-gates/table.mjs OFFER_NEEDS reads each one's steps for the skill, tool or place they
 * need; js/quest-offers.js offerNeedsMet holds the offer until they are met.
 * Run: node --test tests/quest-offer-needs.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OFFER_NEEDS } from '../tools/quest-gates/table.mjs';
import { getQuestCatalog, getSkillCatalog, loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=5d9c47c8';
import { createQuestState } from '../public/js/quests.js?v=146eb86c';
import { ensureQuestOfferState, markOffered, nextQuestOffer, offerNeedsMet, pendingQuestOffers } from '../public/js/quest-offers.js?v=f0cbc36a';
import { levelInfoForXp } from '../public/js/progression.js?v=03407362';
import { canLearnSkill } from '../public/js/skills.js?v=1decc50b';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RECIPES = (() => {
  const raw = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/recipes.json'), 'utf8'));
  const list = Array.isArray(raw) ? raw : raw.recipes || Object.values(raw);
  return new Map(list.map((r) => [String(r.id), r]));
})();
const ATOM = /^(?:item:[a-z0-9_]+|skill:[a-z0-9_]+|upgrade:[a-z0-9_]+|home|shrineGiants:\d+)$/;

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
});

/** Quests the Magic Rock (or an NPC) offers through a gate of ours. */
function gatedByUs() {
  return Object.values(getQuestCatalog()).filter((d) => {
    if (!d.solo) return false;
    const triggers = d.offerTriggers || [];
    if (triggers.length && triggers.every((t) => t.inferred)) return true;
    // Better Learning (js/better-learning.js): a 2011 skill the 2012 game no longer had.
    return triggers.some((t) => t.type === 'skill' && /^betterlearning_/.test(t.skill));
  });
}

const needsOf = (id) => OFFER_NEEDS[id]?.needs || [];
const atoms = (needs) => needs.flatMap((n) => n.any);

describe('every quest offered by a gate of ours has its needs read from its steps', () => {
  it('each one has a row, and each row a quest of that kind', () => {
    const ids = gatedByUs().map((d) => d.classTsid).sort();
    assert.ok(ids.length >= 40, `${ids.length} quests`);
    assert.deepEqual(ids.filter((id) => !OFFER_NEEDS[id]), [], 'quests with no OFFER_NEEDS row');
    assert.deepEqual(Object.keys(OFFER_NEEDS).filter((id) => !ids.includes(id)).sort(), [], 'rows for quests a 2012 giver offers');
  });

  it('each need names the steps it comes from and says why; a row without needs says why', () => {
    for (const [id, row] of Object.entries(OFFER_NEEDS)) {
      const def = getQuestCatalog()[id];
      const stepIds = new Set((def.requirements || []).map((r) => r.id));
      assert.ok(Array.isArray(row.needs), id);
      if (!row.needs.length) assert.ok(row.why, `${id}: why it needs nothing`);
      for (const need of row.needs) {
        assert.ok(need.any?.length && need.any.every((a) => ATOM.test(a)), `${id}: ${JSON.stringify(need.any)}`);
        assert.ok(need.steps?.length && need.steps.every((s) => stepIds.has(s)), `${id}: steps ${need.steps}`);
        assert.ok(need.why, `${id}: why`);
      }
    }
  });

  it('a step that makes something needs that recipe\'s tool and skills', () => {
    for (const def of gatedByUs()) {
      const have = atoms(needsOf(def.classTsid));
      for (const req of def.requirements || []) {
        if (req.type !== 'make') continue;
        const recipe = RECIPES.get(String(req.recipeId));
        assert.ok(recipe, `${def.classTsid} ${req.id}: recipe ${req.recipeId}`);
        assert.ok(have.includes(`item:${recipe.tool}`), `${def.classTsid} ${req.id}: item:${recipe.tool}`);
        for (const s of recipe.skills || []) assert.ok(have.includes(`skill:${s}`), `${def.classTsid} ${req.id}: skill:${s}`);
      }
    }
  });

  it('quests.json carries them (build-quests.mjs offerNeeds)', () => {
    for (const [id, row] of Object.entries(OFFER_NEEDS)) {
      const want = row.needs.map((n) => n.any);
      assert.deepEqual(getQuestCatalog()[id].offerNeeds || [], want, id);
    }
  });
});

/** A context where every trigger and condition of `def` is met but nothing its steps need. */
function offerCtx(def, { met }) {
  const skills = new Set(met ? Object.keys(getSkillCatalog()) : []);
  for (const t of def.offerTriggers || []) {
    if (t.skill) skills.add(t.skill);
    for (const s of t.skills || []) skills.add(s);
  }
  for (const p of def.prerequisites || []) if (p.condition === 'has_skill' && !p.not) skills.add(p.value);
  const inv = {};
  const upgrades = [];
  if (met) {
    for (const a of atoms(needsOf(def.classTsid))) {
      if (a.startsWith('item:')) inv[a.slice(5)] = 1;
      if (a.startsWith('upgrade:')) upgrades.push(a.slice(8));
    }
  }
  const trigger = (def.offerTriggers || [])[0] || {};
  return {
    level: 99,
    xp: 1e9,
    skills: [...skills],
    upgrades,
    achievements: (def.prerequisites || []).filter((p) => p.condition === 'has_achievement').map((p) => p.value),
    inv,
    buffs: [],
    hub: trigger.region || '',
    region: trigger.region || '',
    street: trigger.street || '',
    npc: trigger.npc || null,
    homeOwned: met,
    shrineGiantsSeen: met ? 11 : 0,
    now: Date.UTC(2026, 10, 30),
    includeCustom: true,
    customPrereq: () => true,
  };
}

function stateFor(def) {
  const qs = createQuestState();
  ensureQuestOfferState(qs);
  const done = new Set(def.prereqQuests || []);
  for (const t of def.offerTriggers || []) {
    if (t.quest) done.add(t.quest);
    for (const q of t.quests || []) done.add(q);
  }
  for (const p of def.prerequisites || []) if (p.condition === 'completed_quest' && !p.not) done.add(p.value);
  qs.completed = [...done];
  return qs;
}

describe('offerNeedsMet holds the offer until the needs are met', () => {
  it('each quest with needs: not offered without them, offered with them', () => {
    let checked = 0;
    for (const [id, row] of Object.entries(OFFER_NEEDS)) {
      if (!row.needs.length) continue;
      const def = getQuestCatalog()[id];
      const npc = (def.offerTriggers || []).some((t) => t.npc);
      const offered = (met) => {
        const ctx = offerCtx(def, { met });
        if (npc) return null; // an NPC's offer: checked through offerNeedsMet below
        return pendingQuestOffers(stateFor(def), null, ctx).some((r) => r.classTsid === id);
      };
      assert.equal(offerNeedsMet(def, null, offerCtx(def, { met: false })).ok, false, `${id}: needs unmet`);
      assert.equal(offerNeedsMet(def, null, offerCtx(def, { met: true })).ok, true, `${id}: needs met`);
      if (npc) continue;
      assert.equal(offered(false), false, `${id} offered before its needs are met`);
      assert.equal(offered(true), true, `${id} not offered once its needs are met`);
      checked += 1;
    }
    assert.ok(checked >= 15, `${checked} checked`);
  });

  it('an alternative is enough: Butterfly Milk from Lotion or from Animal Kinship V', () => {
    const def = getQuestCatalog().ultimate_smoothie_1;
    const base = { inv: { fruit_changing_machine: 1 }, skills: ['blending_1'] };
    assert.equal(offerNeedsMet(def, null, base).ok, false);
    assert.equal(offerNeedsMet(def, null, { ...base, inv: { ...base.inv, butterfly_lotion: 1 } }).ok, true);
    assert.equal(offerNeedsMet(def, null, { ...base, skills: ['blending_1', 'animalkinship_5'] }).ok, true);
    const missing = offerNeedsMet(def, null, base).missing;
    assert.deepEqual(missing, ['item:butterfly_lotion', 'skill:animalkinship_5', 'item:milk_butterfly']);
  });

  it('a quest with no needs row is offered as before', () => {
    const def = getQuestCatalog().animalkinship_pet_piggies;
    assert.equal(offerNeedsMet(def, null, {}).ok, true);
  });
});

/**
 * The quest flood research's new player (scratchpad questflood/sim.mjs): out of the tutorial at
 * level 3 with Animal Kinship I, studying the cheapest skill it may learn, 40 iMG a minute, finishing
 * the quests skills wait on, with an empty pack and no home. Up to level 5 (and an hour on), no quest
 * with needs may be offered before they are met.
 */
function newPlayerRun({ gapMin = 0, minutes = 120 } = {}) {
  const skillsCat = getSkillCatalog();
  const qs = createQuestState();
  ensureQuestOfferState(qs);
  qs.completed.push('animalkinship_1', 'buy_two_bags', 'leave_gentle_island');
  qs.active.buy_bag = { started: true };
  const skills = ['animalkinship_1'];
  let xp = 1218;
  let studying = null;
  let idleUntil = 0;
  const T0 = Date.UTC(2026, 10, 30, 12);
  const skillGates = new Set(Object.values(skillsCat).flatMap((d) => d.reqQuests || []));
  const offeredAt = {};
  const early = [];
  const level = () => levelInfoForXp(xp).level;
  for (let t = 0; t <= minutes * 60_000; t += 30_000) {
    const now = T0 + t;
    xp += 20;
    if (studying && now >= studying.endsAt) {
      skills.push(studying.id);
      studying = null;
      idleUntil = now + gapMin * 60_000;
    }
    if (!studying && now >= idleUntil) {
      const id = Object.keys(skillsCat)
        .filter((k) => canLearnSkill({ learned: skills, queue: {} }, k, { level: level(), completedQuests: qs.completed, unlockedAchievements: [], upgrades: [] }).ok)
        .sort((a, b) => (skillsCat[a].pointCost || 0) - (skillsCat[b].pointCost || 0))[0];
      if (id) studying = { id, endsAt: now + Math.max(1, Math.round((skillsCat[id].pointCost || 0) / 10)) * 1000 };
    }
    for (const [id, at] of Object.entries(offeredAt)) {
      if (!qs.completed.includes(id) && now - at >= 600_000 && skillGates.has(id)) {
        delete qs.offers.offered[id];
        qs.completed.push(id);
      }
    }
    const ctx = { level: level(), xp, skills, upgrades: [], achievements: [], inv: {}, buffs: [], hub: '', street: '', now, managedOnly: true, homeOwned: false, shrineGiantsSeen: 0, customPrereq: () => false };
    const card = nextQuestOffer(qs, null, ctx);
    if (card && !card.waiting) {
      markOffered(qs, card.classTsid, now);
      offeredAt[card.classTsid] = now;
      // The table is the yardstick: a quest with needs is offered only when they are met here.
      const row = OFFER_NEEDS[card.classTsid];
      if (row?.needs.length && !needsMetFromTable(row.needs, ctx)) early.push(`${card.classTsid} at level ${level()}`);
    }
  }
  return { early, offered: Object.keys(offeredAt), level: level() };
}

/** The table's needs checked here on their own, so the run fails when the game ignores them. */
function needsMetFromTable(needs, ctx) {
  const skills = new Set(ctx.skills || []);
  const upgrades = new Set(ctx.upgrades || []);
  const ok = (a) => {
    if (a.startsWith('item:')) return Number(ctx.inv?.[a.slice(5)]) > 0;
    if (a.startsWith('skill:')) return skills.has(a.slice(6));
    if (a.startsWith('upgrade:')) return upgrades.has(a.slice(8));
    if (a === 'home') return ctx.homeOwned === true;
    if (a.startsWith('shrineGiants:')) return Number(ctx.shrineGiantsSeen) >= Number(a.split(':')[1]);
    return false;
  };
  return needs.every((n) => n.any.some(ok));
}

describe('a new player is not offered a quest before its needs are met', () => {
  for (const gapMin of [0, 10]) {
    it(`studying with ${gapMin} min between skills, two hours from the tutorial`, () => {
      const run = newPlayerRun({ gapMin });
      assert.ok(run.level >= 5, `reached level ${run.level}`);
      assert.ok(run.offered.length >= 8, `${run.offered.length} offers`);
      assert.deepEqual(run.early, []);
    });
  }
});
