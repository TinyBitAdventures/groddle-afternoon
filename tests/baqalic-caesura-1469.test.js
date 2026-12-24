/**
 * #1469: Baqalic Caesura + Aranna Scramble region triggers (questContext sets `region` to 'Savanna'
 * for Savanna hubs 86/90/91/95 and `street.hubName` for other hubs like Aranna hub 101), and the
 * Upgrades window lists quest-gated cards ("Cards waiting on quests") until their quest is done.
 *
 * Run: node --test tests/baqalic-caesura-1469.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  getQuestCatalog,
  loadContentCatalogsFromDir,
  resetContentCatalogs,
} from '../public/js/content-catalogs.js?v=86521b97';
import { SAVANNA_HUBS } from '../public/js/juju-bandits.js?v=c350ebba';
import { createQuestState } from '../public/js/quests.js?v=ea324825';
import { nextQuestOffer, pendingQuestOffers } from '../public/js/quest-offers.js?v=e2ee9eef';
import { questContext, questRegionForStreet } from '../public/js/features/quest-offers-feature.js?v=391e4f92';
import {
  cardQuestGates,
  cardQuestLine,
  cardQuestLock,
  lockedQuestCards,
  questGatedCards,
} from '../public/js/upgrade-badge-locks.js?v=9e48ef80';
import { isOfferedInRemake, isOfferedOnline } from '../public/js/imagination-remake.js?v=da30679f';

const pub = join(import.meta.dirname, '..', 'public');

function fakeEngine(street, overrides = {}) {
  return {
    mode: 'solo',
    street,
    streetTsid: street.tsid || 'GTEST0000000001',
    pc: { level: 25, xp: 200000, imaginationUpgrades: [], ...(overrides.pc || {}) },
    learnedSkills: overrides.learnedSkills || [],
    unlockedAchievements: overrides.unlockedAchievements || [],
    inv: overrides.inv || {},
    activeBuffIds: () => overrides.buffs || [],
    shrineState: { emblems: {} },
    homeOwned: () => false,
    visitedStreets: () => [],
  };
}

before(async () => {
  await loadContentCatalogsFromDir(join(pub, 'assets/content'));
});

describe('#1469 region triggers: Savanna (Baqalic Caesura) and Aranna (Aranna Scramble)', () => {
  it('maps all 4 Savanna hubs (86, 90, 91, 95) to region "Savanna" and offers baqala_nostalgia', () => {
    const savannaHubs = [
      { hubId: '86', hubName: 'Baqala' },
      { hubId: '90', hubName: 'Choru' },
      { hubId: '91', hubName: 'Zhambu' },
      { hubId: '95', hubName: 'Xalanga' },
    ];
    assert.deepEqual(savannaHubs.map((h) => h.hubId), [...SAVANNA_HUBS]);
    for (const hub of savannaHubs) {
      assert.equal(questRegionForStreet(hub), 'Savanna', `string hubId ${hub.hubId}`);
      assert.equal(questRegionForStreet({ hubId: Number(hub.hubId), hubName: hub.hubName }), 'Savanna', `numeric hubId ${hub.hubId}`);
      const ctx = questContext(fakeEngine({ ...hub, label: `${hub.hubName} Trail` }));
      assert.equal(ctx.region, 'Savanna');
      const qs = createQuestState();
      const pending = pendingQuestOffers(qs, ctx.pc, ctx);
      assert.ok(pending.some((p) => p.def.classTsid === 'baqala_nostalgia'), `hub ${hub.hubId} offers baqala_nostalgia`);
    }
  });

  it('does not trigger baqala_nostalgia on non-Savanna streets', () => {
    const nonSavanna = [
      { hubId: '56', hubName: 'Groddle Forest', label: 'Hechey Track' },
      { hubId: '101', hubName: 'Aranna', label: 'Lotha Harte' },
      { hubId: '76', hubName: 'Uralia', label: 'Wintry Place' },
    ];
    for (const street of nonSavanna) {
      const ctx = questContext(fakeEngine(street));
      assert.equal(ctx.region, street.hubName);
      const qs = createQuestState();
      const pending = pendingQuestOffers(qs, ctx.pc, ctx);
      assert.equal(pending.some((p) => p.def.classTsid === 'baqala_nostalgia'), false, `${street.hubName} must not offer baqala_nostalgia`);
    }
  });

  it('maps Aranna (hub 101) to region "Aranna" and offers rannacramble once master_milker and offerNeeds are met', () => {
    const aranna = { hubId: '101', hubName: 'Aranna', label: 'Aranna Ridge' };
    assert.equal(questRegionForStreet(aranna), 'Aranna');
    const engine = fakeEngine(aranna, {
      learnedSkills: ['animalkinship_5'],
      inv: { watering_can: 1 },
    });
    const ctx = questContext(engine);
    assert.equal(ctx.region, 'Aranna');
    const qs = createQuestState();
    qs.completed.push('master_milker');
    const pending = pendingQuestOffers(qs, ctx.pc, ctx);
    assert.ok(pending.some((p) => p.def.classTsid === 'rannacramble'), 'Aranna offers rannacramble');

    // Off Aranna (e.g. Groddle Forest or Baqala), rannacramble must not be offered.
    for (const away of [{ hubId: '56', hubName: 'Groddle Forest' }, { hubId: '86', hubName: 'Baqala' }]) {
      const awayCtx = questContext(fakeEngine(away, {
        learnedSkills: ['animalkinship_5'],
        inv: { watering_can: 1 },
      }));
      const awayPending = pendingQuestOffers(qs, awayCtx.pc, awayCtx);
      assert.equal(awayPending.some((p) => p.def.classTsid === 'rannacramble'), false, `${away.hubName} must not offer rannacramble`);
    }

    // Also verify nextQuestOffer picks baqala_nostalgia cleanly on a Savanna hub when only it is eligible.
    const savQs = createQuestState();
    const savCtx = questContext(fakeEngine({ hubId: '86', hubName: 'Baqala', label: 'Baqala Outpost' }, { pc: { level: 1, xp: 0 } }));
    const next = nextQuestOffer(savQs, savCtx.pc, savCtx);
    assert.equal(next?.def?.classTsid, 'baqala_nostalgia');
  });
});

describe('#1469 quest-gated imagination cards drawer', () => {
  const EXPECTED_CARDS = [
    'ancestral_lands_time_1',
    'icon_bestow_chance_2',
    'icon_tithe_2',
    'meditative_arts_focus_1',
  ];

  it('finds all 4 quest-gated cards and shows human-readable quest titles when uncompleted', () => {
    assert.deepEqual(questGatedCards().sort(), EXPECTED_CARDS);
    assert.deepEqual(cardQuestGates('ancestral_lands_time_1'), ['baqala_nostalgia']);
    assert.deepEqual(cardQuestGates('icon_bestow_chance_2'), ['create_giant_icon']);
    assert.deepEqual(cardQuestGates('icon_tithe_2'), ['create_giant_icon']);
    assert.deepEqual(cardQuestGates('meditative_arts_focus_1'), ['meditativearts_meditate_for_time_period']);

    const ctx = { level: 60, owned: [], learned: [], achievements: [], questsDone: [], offerable: isOfferedInRemake };
    const locks = lockedQuestCards(ctx);
    assert.deepEqual(locks.map((l) => l.id).sort(), EXPECTED_CARDS);

    const byId = Object.fromEntries(locks.map((l) => [l.id, l]));
    assert.equal(byId.ancestral_lands_time_1.quests[0].title, 'Baqalic Caesura');
    assert.equal(byId.icon_bestow_chance_2.quests[0].title, "Loyalty's Rich Reward");
    assert.equal(byId.icon_tithe_2.quests[0].title, "Loyalty's Rich Reward");
    assert.equal(byId.meditative_arts_focus_1.quests[0].title, 'Blue Ocean');

    for (const lock of locks) {
      const line = cardQuestLine(lock);
      assert.match(line, /is dealt once you complete the quest /);
      assert.doesNotMatch(line, /[—–]/, 'no em-dashes or en-dashes');
    }

    // Online offerable also keeps all 4 cards visible when uncompleted.
    assert.deepEqual(
      lockedQuestCards({ ...ctx, offerable: isOfferedOnline }).map((l) => l.id).sort(),
      EXPECTED_CARDS,
    );
  });

  it('clears each quest-gated card once its quest is completed', () => {
    const base = { level: 60, owned: [], learned: [], achievements: [], questsDone: [], offerable: isOfferedInRemake };

    const afterBaqala = lockedQuestCards({ ...base, questsDone: ['baqala_nostalgia'] }).map((l) => l.id);
    assert.equal(afterBaqala.includes('ancestral_lands_time_1'), false);
    assert.equal(afterBaqala.length, 3);

    const afterIcon = lockedQuestCards({ ...base, questsDone: ['baqala_nostalgia', 'create_giant_icon'] }).map((l) => l.id);
    assert.deepEqual(afterIcon, ['meditative_arts_focus_1']);

    const afterAll = lockedQuestCards({
      ...base,
      questsDone: ['baqala_nostalgia', 'create_giant_icon', 'meditativearts_meditate_for_time_period'],
    });
    assert.deepEqual(afterAll, []);
  });

  it('falls back to cleaned title-case quest names when the quest catalog is not loaded', async () => {
    const prevCatalog = getQuestCatalog();
    assert.ok(prevCatalog.baqala_nostalgia);
    resetContentCatalogs();
    try {
      const lock = cardQuestLock('ancestral_lands_time_1', { level: 10, questsDone: [] });
      assert.equal(lock.quests[0].title, 'Baqala Nostalgia');
      const line = cardQuestLine(lock);
      assert.match(line, /Baqala Nostalgia/);
      assert.match(line, /Level 18/);
      assert.doesNotMatch(line, /[—–]/);
    } finally {
      await loadContentCatalogsFromDir(join(pub, 'assets/content'));
    }
  });

  it('wires "Cards waiting on quests" drawer in imagination-feature.js', () => {
    const src = readFileSync(join(pub, 'js/features/imagination-feature.js'), 'utf8');
    assert.match(src, /lockedQuestCards/);
    assert.match(src, /cardQuestLine/);
    assert.match(src, /Cards waiting on quests/);
  });
});
