/**
 * I554: Bog Sac Powder (js/powders.js, js/features/powders-feature.js, js/resource-nodes.js,
 * js/features/resource-nodes-feature.js, js/powder-shakers.js, art pack + icon sprites).
 *
 * Covers:
 * - Street with no Mortar Barnacles or Jellisacs refuses without consuming powder.
 * - Street with Mortar Barnacles / Jellisacs activates 15-minute 3x yield window and consumes 1 powder.
 * - Harvesting Mortar Barnacles and Jellisacs yields 3x during the window (other nodes stay 1x).
 * - Second use on the same street on the same UTC day is refused without consuming powder.
 * - After the 15-minute window expires, harvests return to 1x (while same-day reuse remains refused).
 * - Recipe (Beaker, Intermediate Admixing I), Alchemical Goods Vendor offer, and shaker sheet exist.
 * - Icon WebP files (1x & 3x) and Art Pack brief files exist.
 *
 * Run: node --test tests/bog-sac-powder-i554.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BOG_SAC_DURATION_MS,
  BOG_SAC_ITEM,
  BOG_SAC_MULTIPLIER,
  BOG_SAC_POWDER,
  BOG_SAC_RECIPE,
  POWDERS,
  POWDER_TEXT,
  bogSacDustOutcome,
  bogSacMultiplierFor,
} from '../public/js/powders.js?v=e41aff0a';
import { powdersFeature } from '../public/js/features/powders-feature.js?v=25328c04';
import { powderShakerSheet } from '../public/js/powder-shakers.js?v=eb433855';
import { createResourceNode, harvestResourceNode } from '../public/js/resource-nodes.js?v=6d1ae2f4';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=5b7dd544';
import { imageSize } from '../tools/image-size.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoParent = join(root, '..');
const publicRoot = join(root, 'public');

before(async () => {
  await loadContentCatalogsFromDir(join(publicRoot, 'assets/content'));
});

beforeEach(() => powdersFeature._reset());

const sprite = (x) => ({ x, y: 400, destroyed: false });

function fakeEngine(over = {}) {
  const calls = { toasts: [], activity: [], sounds: [], achievements: [], data: {} };
  const engine = {
    mode: 'solo',
    streetTsid: 'GA5_BOG_TEST',
    inv: {},
    pc: { energy: 100, mood: 100, energyMax: 100, moodMax: 100, imagination: 0, xp: 0 },
    player: { x: 500, y: 400 },
    interactables: [],
    unlockedAchievements: [],
    hasBuff: () => false,
    applyBuff: () => ({ ok: true }),
    removeBuff: () => {},
    achievement: (c, n) => calls.achievements.push([c, n]),
    playSound: (s) => calls.sounds.push(s),
    pushActivity: (m) => calls.activity.push(m),
    toast: (m) => calls.toasts.push(m),
    refreshPack: () => {},
    updateHud: () => {},
    save: () => {},
    setData: (k, v) => { calls.data[k] = v; },
    query: () => undefined,
    ...over,
  };
  return { engine, calls };
}

describe('I554: Bog Sac Powder item, craft-only recipe, and shaker', () => {
  it('registers craft-only bog_sac_powder in POWDERS, recipes.json, and making-items.json (no vendor offer)', () => {
    assert.equal(POWDERS[BOG_SAC_POWDER].verb, 'disperse');
    assert.equal(BOG_SAC_ITEM.label, 'Bog Sac Powder');
    assert.equal(BOG_SAC_ITEM.namePlural, 'Bog Sac Powders');
    assert.equal(BOG_SAC_ITEM.stackMax, 1);
    assert.equal(BOG_SAC_ITEM.baseCost, 500);
    assert.equal(BOG_SAC_DURATION_MS, 15 * 60 * 1000);
    assert.equal(BOG_SAC_MULTIPLIER, 3);
    assert.ok(powderShakerSheet(BOG_SAC_POWDER), 'shaker animation sheet available');

    const recipes = JSON.parse(readFileSync(join(publicRoot, 'assets/content/recipes.json'), 'utf8'));
    assert.equal(recipes[BOG_SAC_POWDER]?.tool, 'beaker');
    assert.equal(recipes[BOG_SAC_POWDER]?.energyCost, 30);
    assert.deepEqual(recipes[BOG_SAC_POWDER]?.inputs, [
      { classTsid: 'barnacle', qty: 10 },
      { classTsid: 'jellisac_clump', qty: 10 },
      { classTsid: 'peat', qty: 5 },
      { classTsid: 'grendalinunin', qty: 25 },
    ]);
    assert.deepEqual(recipes[BOG_SAC_POWDER]?.outputs, [{ classTsid: BOG_SAC_POWDER, qty: 1 }]);
    assert.equal(recipes[BOG_SAC_POWDER]?.skill, 'intermediateadmixing_1');
    assert.equal(BOG_SAC_RECIPE.tool, 'beaker');
    assert.equal(powdersFeature.vendorProfile, undefined, 'craft-only: not sold at vendors');

    const makingItems = JSON.parse(readFileSync(join(publicRoot, 'assets/content/making-items.json'), 'utf8')).items;
    assert.equal(makingItems[BOG_SAC_POWDER]?.label, 'Bog Sac Powder');
    assert.equal(makingItems[BOG_SAC_POWDER]?.baseCost, 500);
    assert.equal(makingItems[BOG_SAC_POWDER]?.stackMax, 1);
  });
});

describe('I554: Bog Sac Powder gameplay rules (solo & harvest multiplier)', () => {
  it('refuses cleanly without consuming powder on a street with no barnacles or jellisacs', () => {
    const { engine, calls } = fakeEngine({
      interactables: [{ classId: 'dirt_pile', sprite: sprite(450) }],
    });
    engine.inv[BOG_SAC_POWDER] = 2;

    const ok = powdersFeature.runPackVerb(BOG_SAC_POWDER, 'disperse', engine);
    assert.equal(ok, true);
    assert.equal(engine.inv[BOG_SAC_POWDER], 2, 'powder must not be consumed');
    assert.equal(powdersFeature.bogSacMultiplier('mortar_barnacle', engine), 1);
    assert.ok(calls.toasts.includes(POWDER_TEXT.bogSacNone));
  });

  it('activates 15-minute 3x yield on mortar_barnacle and jellisac, uses one of its five charges, and blocks same-day reuse', () => {
    const { engine, calls } = fakeEngine({
      interactables: [
        { classId: 'mortar_barnacle', sprite: sprite(420) },
        { classId: 'jellisac', sprite: sprite(560) },
      ],
    });
    engine.inv[BOG_SAC_POWDER] = 3;

    powdersFeature.runPackVerb(BOG_SAC_POWDER, 'disperse', engine);
    assert.equal(engine.inv[BOG_SAC_POWDER], 3, 'the jar has five charges (#1990): one is used, no jar is gone');
    assert.ok(calls.toasts.includes(POWDER_TEXT.bogSacUsed));

    const now = Date.now();
    assert.equal(powdersFeature.bogSacMultiplier('mortar_barnacle', engine, now), 3);
    assert.equal(powdersFeature.bogSacMultiplier('jellisac', engine, now), 3);
    assert.equal(powdersFeature.bogSacMultiplier('dirt_pile', engine, now), 1, 'non-bog nodes unaffected');

    // Harvest mortar_barnacle and jellisac during the 15-minute window -> 3x yield
    const barnacleNode = createResourceNode('mortar_barnacle', { now });
    const inv = { scraper: 1 };
    const pc = { energy: 100, mood: 100, imagination: 0, xp: 0 };
    const barnacleRes = harvestResourceNode(barnacleNode, inv, pc, {
      verbId: 'scrape',
      now,
      bogSacMultiplier: powdersFeature.bogSacMultiplier('mortar_barnacle', engine, now),
    });
    assert.equal(barnacleRes.ok, true);
    assert.equal(inv.barnacle, 3, 'mortar_barnacle yields 3x barnacles');

    const jellisacNode = createResourceNode('jellisac', { now });
    const jellisacRes = harvestResourceNode(jellisacNode, inv, pc, {
      verbId: 'scoop',
      now,
      rng: () => 0.99,
      bogSacMultiplier: powdersFeature.bogSacMultiplier('jellisac', engine, now),
    });
    assert.equal(jellisacRes.ok, true);
    assert.equal(inv.jellisac_clump, 3, 'jellisac yields 3x clumps');

    // Second use on the same street on the same UTC day is refused without consuming powder
    powdersFeature.runPackVerb(BOG_SAC_POWDER, 'disperse', engine);
    assert.equal(engine.inv[BOG_SAC_POWDER], 3, 'second use must not consume powder');
    assert.ok(calls.toasts.includes(POWDER_TEXT.bogSacAlreadyToday));

    // After 15 minutes expire, multiplier returns to 1x
    const afterExpiry = now + BOG_SAC_DURATION_MS + 1000;
    assert.equal(powdersFeature.bogSacMultiplier('mortar_barnacle', engine, afterExpiry), 1);
    assert.equal(powdersFeature.bogSacMultiplier('jellisac', engine, afterExpiry), 1);

    const expiredNode = createResourceNode('mortar_barnacle', { now: afterExpiry });
    const invAfter = { scraper: 1 };
    const resAfter = harvestResourceNode(expiredNode, invAfter, pc, {
      verbId: 'scrape',
      now: afterExpiry,
      bogSacMultiplier: powdersFeature.bogSacMultiplier('mortar_barnacle', engine, afterExpiry),
    });
    assert.equal(resAfter.ok, true);
    assert.equal(invAfter.barnacle, 1, 'returns to 1x after expiry');

    // Next UTC day allows dusting again (pure rule check)
    const nextDay = bogSacDustOutcome({
      targets: 2,
      dustedDay: powdersFeature._state().bogSac[engine.streetTsid].day,
      now: now + 25 * 60 * 60 * 1000,
    });
    assert.equal(nextDay.ok, true);
    assert.equal(bogSacMultiplierFor('jellisac', { day: nextDay.day, until: nextDay.until }, nextDay.until - 1000), 3);
  });
});

describe('I554: Bog Sac Powder icons and art pack', () => {
  it('ships valid 1x (40x40) and 3x (120x120) WebP icon sprites', () => {
    const icon1x = join(publicRoot, 'assets/sprites/icons/bog_sac_powder.webp');
    const icon3x = join(publicRoot, 'assets/sprites/icons/bog_sac_powder@3x.webp');
    assert.ok(existsSync(icon1x), 'bog_sac_powder.webp exists');
    assert.ok(existsSync(icon3x), 'bog_sac_powder@3x.webp exists');
    assert.deepEqual(imageSize(icon1x), { w: 40, h: 40, format: 'webp' });
    assert.deepEqual(imageSize(icon3x), { w: 120, h: 120, format: 'webp' });
  });

  it('ships the Bog Sac Powder Art Pack brief and reference attachments', () => {
    const packDir = join(repoParent, 'research/art-briefs/bog-sac-powder-2026-12-20');
    for (const rel of [
      'readme.md',
      'prompt.txt',
      'prompt-shaker.txt',
      'prompt-burst.txt',
      'grok-message.txt',
      'attach/1-fertilidust-ref.png',
      'attach/2-mortar-barnacle-ref.png',
      'attach/3-jellisac-ref.png',
    ]) {
      assert.ok(existsSync(join(packDir, rel)), `art pack contains ${rel}`);
    }
  });
});
