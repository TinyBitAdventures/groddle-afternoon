/**
 * #828: the Skills panel and the Upgrades window name an upgrade card's badge locks, read from the
 * card data (js/upgrade-badge-locks.js): Watering Whiz and Tendy Gonzales wait on Aggressive
 * Agrarian and Not-So-Grim Reaper, and Master Gardener waits on those cards.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { IMAGINATION_UPGRADES } from '../public/js/imagination-data.js?v=4a85e7fe';
import { createSkillState } from '../public/js/skills.js?v=c74888e2';
import { prerequisiteRows } from '../public/js/skill-tree.js?v=91da17f4';
import { badgeGatedCards, cardBadgeGates, cardBadgeLine, cardBadgeLock, lockedBadgeCards, upgradeCardName } from '../public/js/upgrade-badge-locks.js?v=982bb332';

const pub = join(import.meta.dirname, '..', 'public');

before(async () => {
  await loadContentCatalogsFromDir(join(pub, 'assets/content'));
});

describe('badge gates come from the card data', () => {
  it('finds every dealable card with a type 5 condition, Watering Whiz and Tendy Gonzales among them', () => {
    const fromData = Object.entries(IMAGINATION_UPGRADES)
      .filter(([, u]) => (u.conditions || []).some((c) => c.type === 5) && !u.is_secret)
      .map(([id]) => id);
    assert.ok(fromData.length > 30);
    for (const id of fromData) assert.ok(badgeGatedCards().includes(id), id);
    assert.deepEqual(cardBadgeGates('croppery_herbalism_watering_time').sort(), ['aggressive_agrarian', 'notsogrim_reaper']);
    assert.deepEqual(cardBadgeGates('croppery_herbalism_clearing_time').sort(), ['aggressive_agrarian', 'notsogrim_reaper']);
    assert.equal(upgradeCardName('croppery_herbalism_watering_time'), 'Watering Whiz');
    assert.equal(upgradeCardName('brain_capacity'), 'Increase your Brain Capacity');
  });

  it('says which badges a card needs, what each asks, and which the player has', () => {
    const lock = cardBadgeLock('croppery_herbalism_watering_time', { achievements: ['notsogrim_reaper'] });
    assert.equal(lock.missing, 1);
    const line = cardBadgeLine(lock);
    assert.match(line, /^Watering Whiz is dealt once you have the badges /);
    assert.match(line, /Aggressive Agrarian \(Planted 157 Herbs, not yet\)/);
    assert.match(line, /Not-So-Grim Reaper \(Planted 151 Crops, you have it\)/);
    assert.doesNotMatch(line, /—/, 'no em dashes');
  });

  it('lists for the Upgrades window the cards still waiting on a badge, not ones owned for good or not dealt here', () => {
    const ctx = { achievements: ['notsogrim_reaper'], owned: [], learned: [], level: 60 };
    const ids = lockedBadgeCards(ctx).map((l) => l.id);
    assert.ok(ids.includes('croppery_herbalism_watering_time'));
    assert.ok(ids.includes('croppery_herbalism_clearing_time'));
    // Both badges: the two gardening cards are no longer waiting on a badge.
    const both = lockedBadgeCards({ ...ctx, achievements: ['notsogrim_reaper', 'aggressive_agrarian'] }).map((l) => l.id);
    assert.equal(both.includes('croppery_herbalism_watering_time'), false);
    // A once-only card you own drops out; a card the deck leaves out here is not listed.
    assert.equal(lockedBadgeCards({ ...ctx, owned: ['croppery_herbalism_watering_time'] }).some((l) => l.id === 'croppery_herbalism_watering_time'), false);
    assert.equal(lockedBadgeCards({ ...ctx, offerable: (id) => id !== 'walk_speed_4' }).some((l) => l.id === 'walk_speed_4'), false);
  });
});

describe('the Skills panel (skill-tree.js prerequisiteRows)', () => {
  it("names Master Gardener's upgrade cards and the badges each waits on", () => {
    const rows = prerequisiteRows(createSkillState(), 'mastergardener_1', { unlockedAchievements: ['notsogrim_reaper'], upgrades: [], level: 30 })
      .filter((r) => r.kind === 'upgrade');
    assert.deepEqual(rows.map((r) => r.label).sort(), ['Upgrade card: Tendy Gonzales', 'Upgrade card: Watering Whiz']);
    for (const r of rows) {
      assert.equal(r.met, false);
      const line = cardBadgeLine(r.badgeLock, { withName: false });
      assert.match(line, /^Dealt once you have the badges /);
      assert.match(line, /Aggressive Agrarian \(Planted 157 Herbs, not yet\)/);
      assert.match(line, /Not-So-Grim Reaper \(Planted 151 Crops, you have it\)/);
    }
    // An owned card needs no lock line.
    const owned = prerequisiteRows(createSkillState(), 'mastergardener_1', { upgrades: ['croppery_herbalism_watering_time'] }).find((r) => r.id === 'croppery_herbalism_watering_time');
    assert.equal(owned.met, true);
    assert.equal(owned.badgeLock, undefined);
  });

  it('draws the line under the row in both skins, and the Upgrades window lists them', () => {
    const panel = readFileSync(join(pub, 'js/skills-panel.js'), 'utf8');
    assert.match(panel, /skill-prereq-badges/);
    assert.match(readFileSync(join(pub, 'style.css'), 'utf8'), /\.skill-prereq-badges \{/);
    assert.match(readFileSync(join(pub, 'css/classic.css'), 'utf8'), /\.skill-prereq-badges/);
    const feature = readFileSync(join(pub, 'js/features/imagination-feature.js'), 'utf8');
    assert.match(feature, /Cards waiting on badges/);
    assert.match(feature, /\.img-locks\{/);
  });
});
