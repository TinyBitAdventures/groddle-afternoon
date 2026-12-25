/**
 * Saved clothing sets ("Saved outfits"): pure logic + feature + /clothing & /outfit slash commands.
 */
import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import {
  CLOTHING_SETS_MAX,
  CLOTHING_SETS_TEXT,
  CLOTHING_TYPES,
  applyClothing,
  clothingKey,
  clothingListLines,
  createClothingSets,
  extractClothing,
  findClothingSet,
  moveClothingSet,
  normalizeClothingSets,
  outfitDisplayName,
  overwriteClothingSet,
  parseClothingCommand,
  removeClothingSet,
  renameClothingSet,
  sanitizeOutfitName,
  saveClothingSet,
} from '../public/js/clothing-sets.js?v=2e44cc99';
import { clothingSetsFeature } from '../public/js/features/clothing-sets-feature.js?v=0cb6dbaa';
import { SLASH_TEXT, slashPlan } from '../public/js/slash-commands.js?v=1c51f55a';
import { slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=cb2921ec';

const FACE_A = {
  outfit: {
    hair: 'hair_07',
    eyes: 'eyes_01',
    mouth: 'mouth_09',
    nose: 'nose_0001',
    ears: 'ears_0003',
  },
  skinColor: 13,
  hairColor: 74,
  face: { eye_scale: 1.05, eye_height: 2, nose_scale: 0.9 },
};

const FACE_B = {
  outfit: {
    hair: 'Curly_pixie_hair',
    eyes: 'eyes_girly_2',
    mouth: 'mouth_little_lady',
    nose: 'nose_skinny_1',
    ears: 'ears_fish',
  },
  skinTint: 'aabbcc',
  hairTint: 'ff5500',
  face: { eye_scale: 0.85, mouth_height: -2, ears_scale: 1.1 },
};

const OUTFIT_DRESS = {
  outfit: {
    hat: 'cosma_hat',
    coat: 'cosma_coat',
    dress: 'fancy_dress',
    shirt: 'none',
    pants: 'none',
    skirt: 'none',
    shoes: 'khussa',
  },
  variant: { coat: 2, shoes: 3 },
  tint: { dress: '33aa77' },
};

const OUTFIT_CASUAL = {
  outfit: {
    hat: 'none',
    shirt: 'plain_tee_dark',
    pants: 'plain_trousers',
    shoes: 'steeltoe_boots',
  },
  variant: { shirt: 4, pants: 7 },
};

describe('saved clothing sets pure rules (js/clothing-sets.js)', () => {
  it('extractClothing keeps only the 7 clothing slots and strips face, hair, skin, and dims', () => {
    const combined = {
      outfit: { ...FACE_A.outfit, ...OUTFIT_DRESS.outfit },
      variant: { hair: 2, ...OUTFIT_DRESS.variant },
      tint: { eyes: '112233', ...OUTFIT_DRESS.tint },
      skinColor: FACE_A.skinColor,
      hairColor: FACE_A.hairColor,
      face: FACE_A.face,
    };
    const clothes = extractClothing(combined);
    for (const k of Object.keys(clothes.outfit)) assert.ok(CLOTHING_TYPES.includes(k), `unexpected slot ${k}`);
    assert.equal(clothes.outfit.hair, undefined);
    assert.equal(clothes.outfit.eyes, undefined);
    assert.equal(clothes.variant?.hair, undefined);
    assert.equal(clothes.tint?.eyes, undefined);
    assert.equal(clothes.skinColor, undefined);
    assert.equal(clothes.face, undefined);
    assert.deepEqual(clothes.outfit, OUTFIT_DRESS.outfit);
    assert.deepEqual(clothes.variant, OUTFIT_DRESS.variant);
    assert.deepEqual(clothes.tint, OUTFIT_DRESS.tint);
  });

  it('applyClothing swaps ONLY clothing slots and preserves current face, hair, skin, and dims', () => {
    const baseWearingDress = {
      outfit: { ...FACE_B.outfit, ...OUTFIT_DRESS.outfit },
      variant: { ...OUTFIT_DRESS.variant },
      tint: { ...OUTFIT_DRESS.tint },
      skinTint: FACE_B.skinTint,
      hairTint: FACE_B.hairTint,
      face: FACE_B.face,
    };
    const merged = applyClothing(baseWearingDress, OUTFIT_CASUAL);
    // Face, hair, skin, and facial dimensions stay 100% FACE_B.
    assert.equal(merged.outfit.hair, FACE_B.outfit.hair);
    assert.equal(merged.outfit.eyes, FACE_B.outfit.eyes);
    assert.equal(merged.outfit.mouth, FACE_B.outfit.mouth);
    assert.equal(merged.outfit.nose, FACE_B.outfit.nose);
    assert.equal(merged.outfit.ears, FACE_B.outfit.ears);
    assert.equal(merged.skinTint, FACE_B.skinTint);
    assert.equal(merged.hairTint, FACE_B.hairTint);
    assert.deepEqual(merged.face, FACE_B.face);
    // Clothes became OUTFIT_CASUAL, and stale dress/coat/skirt + old variants/tints are gone!
    assert.equal(merged.outfit.hat, 'none');
    assert.equal(merged.outfit.shirt, 'plain_tee_dark');
    assert.equal(merged.outfit.pants, 'plain_trousers');
    assert.equal(merged.outfit.shoes, 'steeltoe_boots');
    assert.equal(merged.outfit.dress, undefined);
    assert.equal(merged.outfit.coat, undefined);
    assert.equal(merged.outfit.skirt, undefined);
    assert.deepEqual(merged.variant, OUTFIT_CASUAL.variant);
    assert.deepEqual(merged.tint, {});
  });

  it('manages saving, renaming, overwriting, reordering, removing, and max cap', () => {
    const state = createClothingSets();
    const r1 = saveClothingSet(state, { ...FACE_A, outfit: { ...FACE_A.outfit, ...OUTFIT_CASUAL.outfit } }, '  Work\n\tWear  ', 1000);
    assert.equal(r1.ok, true);
    assert.equal(r1.index, 0);
    assert.equal(r1.set.name, 'Work Wear');

    const r2 = saveClothingSet(state, OUTFIT_DRESS, '', 2000);
    assert.equal(r2.ok, true);
    assert.equal(outfitDisplayName(r2.set, 1), 'Outfit 2');

    assert.equal(renameClothingSet(state, 1, 'Glitchmas Gala').ok, true);
    assert.equal(state.sets[1].name, 'Glitchmas Gala');

    assert.equal(moveClothingSet(state, 1, 0), true);
    assert.equal(state.sets[0].name, 'Glitchmas Gala');
    assert.equal(state.sets[1].name, 'Work Wear');

    assert.equal(overwriteClothingSet(state, 1, OUTFIT_DRESS, 3000).ok, true);
    assert.equal(clothingKey(state.sets[1].clothes), clothingKey(OUTFIT_DRESS));
    assert.equal(state.sets[1].name, 'Work Wear');

    // Normalize round-trip keeps everything cleanly.
    const restored = normalizeClothingSets(JSON.parse(JSON.stringify(state)));
    assert.equal(restored.sets.length, 2);
    assert.equal(restored.sets[0].name, 'Glitchmas Gala');

    const gone = removeClothingSet(state, 0);
    assert.equal(gone.name, 'Glitchmas Gala');
    assert.equal(state.sets.length, 1);

    // Cap at CLOTHING_SETS_MAX.
    for (let i = state.sets.length; i < CLOTHING_SETS_MAX; i += 1) {
      assert.equal(saveClothingSet(state, OUTFIT_CASUAL, `Set ${i + 1}`, 4000 + i).ok, true);
    }
    assert.deepEqual(saveClothingSet(state, OUTFIT_DRESS, 'Overflow', 9999), { ok: false, reason: 'full' });
  });

  it('finds saved outfits by 1-based slot number, exact name, or prefix', () => {
    const state = createClothingSets();
    saveClothingSet(state, OUTFIT_CASUAL, 'Harvesting', 100);
    saveClothingSet(state, OUTFIT_DRESS, 'Glitchmas', 200);
    saveClothingSet(state, OUTFIT_CASUAL, '', 300);

    assert.equal(findClothingSet(state, '1')?.index, 0);
    assert.equal(findClothingSet(state, '3')?.index, 2);
    assert.equal(findClothingSet(state, '0'), null);
    assert.equal(findClothingSet(state, '4'), null);
    assert.equal(findClothingSet(state, 'glitchmas')?.index, 1);
    assert.equal(findClothingSet(state, 'Harv')?.index, 0);
    assert.equal(findClothingSet(state, 'Outfit 3')?.index, 2);
    assert.equal(findClothingSet(state, 'nope'), null);
  });

  it('parses /clothing and /outfit commands and formats lists cleanly', () => {
    assert.deepEqual(parseClothingCommand('/clothing'), { action: 'list' });
    assert.deepEqual(parseClothingCommand('/outfit'), { action: 'list' });
    assert.deepEqual(parseClothingCommand('/clothing list'), { action: 'list' });
    assert.deepEqual(parseClothingCommand('/clothing save'), { action: 'save', name: '' });
    assert.deepEqual(parseClothingCommand('/clothing save Glitchmas Party'), { action: 'save', name: 'Glitchmas Party' });
    assert.deepEqual(parseClothingCommand('/outfit save Winter'), { action: 'save', name: 'Winter' });
    assert.deepEqual(parseClothingCommand('/clothing 2'), { action: 'wear', query: '2' });
    assert.deepEqual(parseClothingCommand('/outfit Glitchmas'), { action: 'wear', query: 'Glitchmas' });
    assert.equal(parseClothingCommand('/home'), null);
    assert.equal(sanitizeOutfitName('  A\nB  '), 'A B');

    const empty = createClothingSets();
    assert.deepEqual(clothingListLines(empty), [CLOTHING_SETS_TEXT.listEmpty]);

    saveClothingSet(empty, OUTFIT_CASUAL, 'Everyday', 1);
    saveClothingSet(empty, OUTFIT_DRESS, 'Party', 2);
    const lines = clothingListLines(empty, OUTFIT_DRESS);
    assert.equal(lines[0], CLOTHING_SETS_TEXT.listHead);
    assert.equal(lines[1], '1. Everyday');
    assert.equal(lines[2], '2. Party (wearing)');
  });
});

describe('/clothing and /outfit slash command integration', () => {
  beforeEach(() => {
    clothingSetsFeature._reset();
    slashCommandsFeature._reset();
  });

  it('slashPlan routes /clothing and /outfit and enforces dead/busy refusals', () => {
    assert.deepEqual(slashPlan('/clothing 1', {}), { command: '/clothing', clothing: true });
    assert.deepEqual(slashPlan('/outfit save Cozy', {}), { command: '/outfit', clothing: true });
    assert.deepEqual(slashPlan('/clothing 1', { dead: true }), { command: '/clothing', say: SLASH_TEXT.dead });
    assert.deepEqual(slashPlan('/outfit 1', { busy: true }), { command: '/outfit', say: SLASH_TEXT.busy });
  });

  it('saves, lists, and switches clothing sets through slashCommandsFeature without changing face/hair/skin', () => {
    let worn = {
      outfit: { ...FACE_A.outfit, ...OUTFIT_DRESS.outfit },
      variant: { ...OUTFIT_DRESS.variant },
      tint: { ...OUTFIT_DRESS.tint },
      skinColor: FACE_A.skinColor,
      hairColor: FACE_A.hairColor,
      face: { ...FACE_A.face },
    };
    let saves = 0;
    const activities = [];
    const logged = [];
    const engine = {
      mode: 'solo',
      get wornLook() { return worn; },
      wearLook(next) { worn = next; return true; },
      save() { saves += 1; },
      pushActivity(line) { activities.push(line); },
      toast() {},
      notify: { log(text, opts) { logged.push({ text, ...opts }); } },
      query(name, ...args) {
        if (name === 'clothingCommand') return clothingSetsFeature.clothingCommand(...args);
        return null;
      },
    };

    // 1. Save current outfit via /clothing save Glitchmas
    assert.equal(slashCommandsFeature.chatCommand('/clothing save Glitchmas', engine), true);
    assert.equal(saves, 1);
    assert.match(activities.at(-1), /Saved outfit #1: Glitchmas/);

    // 2. Player changes face, hair, skin, AND clothes to casual
    worn = {
      outfit: { ...FACE_B.outfit, ...OUTFIT_CASUAL.outfit },
      variant: { ...OUTFIT_CASUAL.variant },
      tint: {},
      skinTint: FACE_B.skinTint,
      hairTint: FACE_B.hairTint,
      face: { ...FACE_B.face },
    };

    // 3. Save casual outfit too via /outfit save Everyday
    assert.equal(slashCommandsFeature.chatCommand('/outfit save Everyday', engine), true);
    assert.equal(clothingSetsFeature.save().sets.length, 2);

    // 4. List outfits via /clothing
    assert.equal(slashCommandsFeature.chatCommand('/clothing', engine), true);
    assert.equal(logged.length, 1);
    assert.match(logged[0].text, /1\. Glitchmas/);
    assert.match(logged[0].text, /2\. Everyday \(wearing\)/);

    // 5. Switch back to outfit 1 via /clothing 1
    assert.equal(slashCommandsFeature.chatCommand('/clothing 1', engine), true);
    assert.match(activities.at(-1), /Changed into Glitchmas/);
    // Clothes are back to OUTFIT_DRESS...
    assert.equal(worn.outfit.hat, 'cosma_hat');
    assert.equal(worn.outfit.dress, 'fancy_dress');
    assert.equal(worn.tint.dress, '33aa77');
    // ...while FACE_B stayed 100% intact!
    assert.equal(worn.outfit.hair, FACE_B.outfit.hair);
    assert.equal(worn.outfit.eyes, FACE_B.outfit.eyes);
    assert.equal(worn.skinTint, FACE_B.skinTint);
    assert.equal(worn.hairTint, FACE_B.hairTint);
    assert.deepEqual(worn.face, FACE_B.face);

    // 6. Switch by name prefix via /outfit every
    assert.equal(slashCommandsFeature.chatCommand('/outfit every', engine), true);
    assert.equal(worn.outfit.shirt, 'plain_tee_dark');
    assert.equal(worn.outfit.dress, undefined);
    assert.equal(worn.outfit.hair, FACE_B.outfit.hair);

    // 7. Unknown outfit gives helpful feedback
    assert.equal(slashCommandsFeature.chatCommand('/clothing 99', engine), true);
    assert.match(activities.at(-1), /No saved outfit matching "99"/);

    // 8. Save/restore round-trip
    const savedSlice = clothingSetsFeature.save();
    clothingSetsFeature._reset();
    assert.equal(clothingSetsFeature.save().sets.length, 0);
    clothingSetsFeature.restore(savedSlice, engine);
    assert.equal(clothingSetsFeature.save().sets.length, 2);
    assert.equal(clothingSetsFeature.save().sets[0].name, 'Glitchmas');
  });
});
