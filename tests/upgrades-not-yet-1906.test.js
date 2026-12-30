/**
 * I859 (#1906): the Upgrade window lists every other card you don't have yet, with what each waits on
 * (imagination.js missingUpgrades, repeatableUpgrades), beside the badge and quest lists. A card is in
 * one list only, and a secret card nobody is dealt is never listed or named.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=3b434a98';
import {
  BRAIN_CAPACITY_LIMIT, buildDeck, DEALT_SECRET_CARDS, IMAGINATION_UPGRADES, MISSING_CARD_GROUPS, missingUpgrades,
  QUOIN_MULTIPLIER_LIMIT, repeatableUpgrades, STARTER_UPGRADES,
} from '../public/js/imagination.js?v=ae8fe7ed';
import { isOfferedInRemake, isOfferedOnline } from '../public/js/imagination-remake.js?v=da30679f';
import { lockedBadgeCards, lockedQuestCards } from '../public/js/upgrade-badge-locks.js?v=6d37ea8f';

const pub = join(import.meta.dirname, '..', 'public');
const ids = (list) => list.map((c) => c.id);
const all = Object.keys(IMAGINATION_UPGRADES);
const undealt = all.filter((id) => IMAGINATION_UPGRADES[id].is_secret && !DEALT_SECRET_CARDS.has(id));
const every = (type, key) => [...new Set(all.flatMap((id) => IMAGINATION_UPGRADES[id].conditions.filter((c) => c.type === type).map((c) => c[key])))];
const rich = {
  level: 60, learned: every(4, 'skill_id'), achievements: every(5, 'achievement_id'), questsDone: every(6, 'quest_id'), maxEnergy: 5000,
};
const players = {
  fresh: { level: 1, owned: [...STARTER_UPGRADES] },
  middling: { level: 18, owned: [...STARTER_UPGRADES, 'jump_1'], learned: rich.learned.filter((_, i) => i % 2), achievements: rich.achievements.filter((_, i) => i % 3 === 0) },
  rich: { ...rich, owned: [...STARTER_UPGRADES] },
};

before(async () => {
  await loadContentCatalogsFromDir(join(pub, 'assets/content'));
});

describe('the cards you do not have yet', () => {
  for (const [mode, offerable] of [['solo', isOfferedInRemake], ['online', isOfferedOnline]]) {
    for (const [who, player] of Object.entries(players)) {
      it(`puts each card in exactly one list (${who}, ${mode})`, () => {
        const ctx = { ...player, offerable };
        const shown = [...ids(missingUpgrades(ctx)), ...ids(lockedBadgeCards(ctx)), ...ids(lockedQuestCards(ctx)), ...ids(repeatableUpgrades(ctx))];
        assert.equal(new Set(shown).size, shown.length, 'no card twice');
        const expected = all.filter((id) => offerable(id) && !player.owned.includes(id) && !undealt.includes(id));
        assert.deepEqual(shown.slice().sort(), expected.sort());
      });

      it(`calls "in the deck" exactly the once-only cards the deck holds (${who}, ${mode})`, () => {
        const ctx = { ...player, offerable };
        const deck = new Set(buildDeck(ctx).map((c) => c.class_tsid).filter((id) => IMAGINATION_UPGRADES[id].max_uses));
        assert.deepEqual(ids(missingUpgrades(ctx).filter((c) => c.group === 'deck')).sort(), [...deck].sort());
      });
    }
  }

  it('never lists or names a secret card that is not dealt, nor one not offered', () => {
    assert.ok(undealt.length >= 5);
    const secretNames = undealt.map((id) => IMAGINATION_UPGRADES[id].name);
    for (const player of Object.values(players)) {
      // Even with every card allowed, a secret one stays out.
      const list = missingUpgrades(player);
      for (const row of list) {
        assert.ok(!undealt.includes(row.id), row.id);
        assert.ok(!secretNames.includes(row.name), row.name);
        for (const r of row.needs) assert.ok(!undealt.includes(r.imagination_id), `${row.id} names ${r.imagination_id}`);
      }
      assert.ok(!ids(missingUpgrades({ ...player, offerable: isOfferedOnline })).includes('potionmaking_imagination'));
      assert.ok(!ids(repeatableUpgrades(player)).some((id) => undealt.includes(id)));
    }
  });

  it('sorts the deck first, then skill, level and another card, each by what is unmet', () => {
    const list = missingUpgrades({ ...players.fresh, offerable: isOfferedInRemake });
    const order = Object.keys(MISSING_CARD_GROUPS);
    assert.deepEqual(order, ['deck', 'skill', 'level', 'card']);
    const seen = list.map((c) => order.indexOf(c.group));
    assert.deepEqual(seen, seen.slice().sort((a, b) => a - b));
    for (const c of list) {
      const types = c.needs.map((r) => r.type);
      assert.deepEqual(types, types.slice().sort((a, b) => [4, 2, 3, 7].indexOf(a) - [4, 2, 3, 7].indexOf(b)), `${c.id} names its needs in the one order`);
      if (c.group === 'deck') assert.deepEqual(types, []);
      if (c.group === 'skill') assert.ok(types.includes(4));
      if (c.group === 'level') assert.ok(types.includes(2) && !types.includes(4));
      if (c.group === 'card') assert.ok(types.every((t) => t === 3 || t === 7) && types.length);
    }
  });

  it('is empty once every card is taken', () => {
    assert.deepEqual(missingUpgrades({ ...rich, owned: all, offerable: isOfferedOnline }), []);
  });
});

describe('the cards that never run out', () => {
  it('reads the two caps from the rules and says when they are reached', () => {
    const at = (quoinMultiplier, brainCapacity) => Object.fromEntries(repeatableUpgrades({ ...rich, quoinMultiplier, brainCapacity, offerable: isOfferedInRemake }).map((c) => [c.id, c]));
    const below = at(4.25, 30);
    assert.deepEqual([below.quoin_multiplier.value, below.quoin_multiplier.cap, below.quoin_multiplier.full], [4.25, QUOIN_MULTIPLIER_LIMIT, false]);
    assert.deepEqual([below.brain_capacity.value, below.brain_capacity.cap, below.brain_capacity.full], [30, BRAIN_CAPACITY_LIMIT, false]);
    const top = at(QUOIN_MULTIPLIER_LIMIT, BRAIN_CAPACITY_LIMIT);
    assert.ok(top.quoin_multiplier.full && top.brain_capacity.full);
    assert.equal(top.energy_tank.cap, undefined);
    assert.ok(Object.values(top).every((c) => c.level === 0));
  });

  it('gives the level of a card a new player has to wait for, and leaves a badge card to the badge list', () => {
    const list = repeatableUpgrades({ ...players.fresh, offerable: isOfferedInRemake });
    assert.equal(list.find((c) => c.id === 'keepable_reshuffle').level, 5);
    assert.equal(list.some((c) => c.id === 'brain_capacity'), false);
    assert.ok(ids(lockedBadgeCards({ ...players.fresh, offerable: isOfferedInRemake })).includes('brain_capacity'));
  });
});

describe('the Upgrade window', () => {
  const src = readFileSync(join(pub, 'js/features/imagination-feature.js'), 'utf8');
  const block = src.slice(src.indexOf('const andWords'), src.indexOf('function renderOwned'));

  it('draws the list after the badge and quest lists and keeps its parts open across redraws', () => {
    assert.ok(src.indexOf('body.append(questLocks)') < src.indexOf('body.append(missingCardsBlock('));
    assert.match(block, /box\.open = missingOpen/);
    assert.match(block, /part\.open = Boolean\(missingGroupsOpen\[group\]\)/);
  });

  it('says it in plain words, with the caps read from the rules', () => {
    const words = [...block.matchAll(/`[^`]*`|'[^'\n]*'/g)].map((m) => m[0]).join('\n') + Object.values(MISSING_CARD_GROUPS).join('\n');
    assert.doesNotMatch(words, /[—–]/);
    assert.doesNotMatch(words, /Glitch/);
    assert.doesNotMatch(block, /\b(60|100)\b/);
  });
});
