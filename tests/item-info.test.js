// The Get Info window (the audit's "Get Info window" and "Trophy Get Info" rows, live report #812,
// the Ideas thread "Energy/mood visible on recipes"). Glitch's item card was GetInfoDialog.as with
// ItemInfoUI.as inside (glitch-client com/tinyspeck/engine/port/): the description, getDescExtras'
// warnings and tips, "Worth about N currants", "Fits up to N in a backpack slot", "Durable for around
// N units of wear", "Takes around T to fully grow". It opened from MakingDetailsUI's Info button, the
// vendor's Buy pane (StoreBuyUI.as 534-538 drew ItemInfoUI) and the pack's Info verb; a trophy's
// Examine opened TrophyGetInfoDialog.as.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatInfoTime, guardHolds, itemInfoCard, trophyInfoCard, useHtml } from '../public/js/item-info.js?v=81fa8431';
import { slotFitHtml } from '../public/js/pack-slots.js?v=faee49b7';
import { ITEM_CATALOG, getItemUseInfo } from '../public/js/inventory.js?v=f2b875a0';
import { TOOL_CONDITION_CATALOG } from '../public/js/tools.js?v=b7d8e78e';
import { SEED_CATALOG } from '../public/js/garden.js?v=e14b05cc';
import { itemBaseCost } from '../public/js/vendor.js?v=bbd0153d';
import { COLLECTION_TROPHIES } from '../public/js/collection-trophies.js?v=a67c4657';
import { badgeOfTrophy } from '../public/js/home-trophies.js?v=32b2753f';
import { trophyInfoFeature, CLASS_TROPHY } from '../public/js/features/trophy-info-feature.js?v=967ea732';

const root = fileURLToPath(new URL('..', import.meta.url));
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const extras = JSON.parse(readFileSync(join(root, 'public/assets/content/item-info.json'), 'utf8')).items;
const noSkills = { skill: () => false, recipeKnown: () => true, has: () => false, badge: () => false, level: 1, energy: 50 };
const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

/** The card as game.js itemInfoCardFor builds it, from the remake's own numbers. */
function card(cls, ctx = noSkills) {
  const tool = TOOL_CONDITION_CATALOG[cls];
  const seed = SEED_CATALOG[cls];
  return itemInfoCard(cls, {
    desc: ITEM_CATALOG[cls]?.desc || '',
    baseCost: itemBaseCost(cls),
    extras: extras[cls] || [],
    ctx,
    wear: tool && !tool.fuel && !tool.contents ? tool.capacity : 0,
    growSec: seed ? Math.round((seed.grow1Ms + seed.grow2Ms) / 1000) : 0,
    use: getItemUseInfo(cls),
  });
}
const row = (c, kind) => strip(c.rows.find((r) => r.kind === kind)?.html || '');

describe('Get Info window: the card\'s lines', () => {
  it('a food: worth, slot, what eating gives, and its tips', () => {
    const c = card('apple');
    assert.match(c.body, /boldly red/);
    assert.equal(row(c, 'currants'), 'Worth about 5 currants');
    assert.equal(row(c, 'pack_slot'), 'Fits up to 100 in a backpack slot');
    assert.equal(row(c, 'use'), 'Eating gives 5 energy');
    assert.ok(c.tips.some((t) => /Apple a Day buff/.test(t)), 'the buff tip (apple.js getDescExtras)');
    assert.deepEqual(c.rows.map((r) => r.kind), ['currants', 'pack_slot', 'use'], 'ItemInfoUI order, the use row last');
  });

  it('a drink says it in drink.js drink_get_tooltip\'s words', () => {
    assert.equal(row(card('orange_juice'), 'use'), 'Gives 20 mood & 15 energy');
    assert.equal(strip(useHtml({ usable: true, kind: 'drink', effects: { mood: 4 } })), 'Gives 4 mood');
    assert.equal(strip(useHtml({ usable: true, kind: 'food', effects: { energy: 10 } }, { bonusImg: 3 })), 'Eating gives 10 energy and 3 iMG');
  });

  it('a tool with durability: "only one" in a slot and its wear', () => {
    const c = card('hatchet');
    assert.equal(row(c, 'pack_slot'), 'Fits only one in a backpack slot');
    assert.equal(row(c, 'durable'), 'Durable for around 100 units of wear');
    assert.equal(row(c, 'currants'), 'Worth about 100 currants');
    assert.ok(!c.rows.some((r) => r.kind === 'use'), 'a tool is not eaten');
  });

  it('a seed with grow time, at the remake\'s garden speed', () => {
    const c = card('seed_spinach');
    // seed_spinach.js time_grow1 0.5 + time_grow2 0.25 hours, 6 minutes a source hour (GARDEN_SPEEDUP 10).
    assert.equal(row(c, 'grow_time'), 'Takes around 4 mins 30 secs to fully grow');
    assert.equal(formatInfoTime(4140), '1 hour 9 mins');
    assert.equal(formatInfoTime(90061), '1 day 1 hour 1 min 1 sec');
  });

  it('warnings and tips follow the player (getDescExtras guards)', () => {
    const fresh = card('pick');
    assert.equal(fresh.warnings.length, 1);
    assert.match(strip(fresh.warnings[0]), /You need the skill Mining I to use this\./);
    const miner = card('pick', { ...noSkills, skill: (id) => id === 'mining_1' });
    assert.equal(miner.warnings.length, 0, 'gone once Mining I is learned');
    assert.equal(guardHolds(['lt', 'level', 8], { level: 3 }), true);
    assert.equal(guardHolds(['not', ['has', 'bag_spicerack', 1]], { has: () => true }), false);
  });

  it('a fraction of a currant is no worth (ItemInfoUI base_cost is an int)', () => {
    assert.equal(row(card('element_red'), 'currants'), 'Vendors will not buy this item');
  });

  it('one line builder: the card\'s slot line is the Buy pane\'s', () => {
    for (const cls of ['apple', 'hatchet', 'black_pepper']) {
      assert.equal(card(cls).rows.find((r) => r.kind === 'pack_slot').html, slotFitHtml(cls, ITEM_CATALOG));
    }
    assert.match(game, /const slotFit = isBuy \? slotFitHtml\(vendorSelected, ITEM_CATALOG\) : ''/);
  });

  it('a trophy: its description, the date line and its collection\'s pieces', () => {
    assert.equal(badgeOfTrophy('trophy_gem'), 'collection_gems');
    const t = trophyInfoCard({ desc: COLLECTION_TROPHIES.collection_gems.desc, pieces: [{ classTsid: 'gem_ruby', label: 'Ruby' }, { classTsid: 'musicblock_d_green_01', label: 'DG-1', sound: 'MUSICBLOCK_D_GREEN_01' }] });
    assert.match(t.body, /shiny things/);
    assert.equal(t.date, 'Date acquired unknown', 'TrophyGetInfoDialog.as 170');
    assert.equal(t.pieces.length, 2);
    assert.equal(t.pieces[1].sound, 'MUSICBLOCK_D_GREEN_01');
  });
});

describe('Get Info window: where it opens', () => {
  it('the Make panel\'s product has an Info button (MakingDetailsUI.as 67-84)', () => {
    assert.match(game, /\$\{outId \? itemInfoButtonHtml\(outId, 'make-detail-info'\) : ''\}/);
  });
  it('the vendor\'s Buy pane has one', () => {
    assert.match(game, /\$\{isBuy \? `\s*\$\{itemInfoButtonHtml\(vendorSelected, 'vendor-detail-info'\)\}` : ''\}/);
  });
  it('the pack\'s item card has one, as an icon only (Austin 2026-11-30: the label took too much room)', () => {
    assert.match(game, /\$\{itemInfoButtonHtml\(classTsid, 'pack-pop-info', \{ iconOnly: true \}\)\}/);
    // W534: half over the menu's top edge, as in Glitch (InteractionMenu.as 936-940); Classic's card must not cut it off.
    const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
    assert.match(css, /#verb-menu \.verb-menu-info,\n#pack-popover \.pack-pop-info \{\n  position: absolute;[^}]*top: 0;[^}]*translateY\(-50%\)/);
    assert.match(readFileSync(new URL('../public/css/classic.css', import.meta.url), 'utf8'), /#verb-menu \.verb-menu-card \{ position: relative; pointer-events: auto; overflow: visible; \}/);
    // Icon only keeps "Info" as the button's name and drops the visible label.
    assert.match(game, /const name = iconOnly \? ` aria-label="\$\{label\}"` : ''/);
    assert.match(game, /\$\{iconOnly \? '' : label\}<\/button>/);
  });
  it('every Info button opens the window', () => {
    assert.match(game, /closest\?\.\('\[data-item-info-open\]'\)[\s\S]{0,120}openItemInfo\(btn\.dataset\.itemInfoOpen\)/);
  });
  it('a placed trophy\'s Examine opens its card (trophy_base verbs.examine)', () => {
    const verbs = trophyInfoFeature.verbsFor({ classId: CLASS_TROPHY });
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.tooltip]), [['examine', 'Examine', 'Have a look at the trophies']]);
    const opened = [];
    const ok = trophyInfoFeature.runVerb({ classId: CLASS_TROPHY, state: { trophy: 'trophy_gem' } }, 'examine', { openTrophyInfo: (o) => opened.push(o) });
    assert.equal(ok, true);
    assert.equal(opened[0].badge, 'collection_gems');
    assert.equal(opened[0].title, 'Gem Trophy');
  });
});

describe('Get Info window: the warnings and tips data', () => {
  it('item-info.json is what tools/item-info/build.mjs writes', { skip: !existsSync(join(root, '..', 'glitch-GameServerJS', 'items')) && 'needs glitch-GameServerJS beside the repo' }, async () => {
    const { itemInfoJson } = await import('../tools/item-info/build.mjs');
    assert.equal(readFileSync(join(root, 'public/assets/content/item-info.json'), 'utf8'), itemInfoJson());
  });
});
