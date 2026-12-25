/**
 * #1383 (I508, flask): Saved Makeup / Facial Looks ("Saved looks") separate from Saved Outfits.
 * Run: node --test tests/saved-looks-1383.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { LOOK_TYPES } from '../public/js/avatar-looks.js?v=6dbb14ca';
import {
  CLOTHING_TYPES,
  FACE_LOOKS_MAX,
  FACE_LOOKS_TEXT,
  FACE_LOOK_TYPES,
  applyClothing,
  applyFaceLook,
  createClothingSets,
  extractFaceLook,
  faceLookDisplayName,
  faceLookKey,
  findFaceLook,
  moveFaceLook,
  normalizeClothingSets,
  overwriteFaceLook,
  removeFaceLook,
  renameFaceLook,
  saveClothingSet,
  saveFaceLook,
} from '../public/js/clothing-sets.js?v=2e44cc99';
import { clothingSetsFeature } from '../public/js/features/clothing-sets-feature.js?v=0cb6dbaa';

const BASE_FACE = {
  outfit: {
    hair: 'hair_07',
    eyes: 'eyes_01',
    mouth: 'mouth_09',
    nose: 'nose_0001',
    ears: 'ears_0003',
  },
  variant: { hair: 1, eyes: 0 },
  tint: { eyes: '224466' },
  skinColor: 13,
  hairColor: 74,
  face: { eye_scale: 1.05, eye_height: 2, nose_scale: 0.9 },
};

const MAKEUP_LOOK = {
  outfit: {
    hair: 'Curly_pixie_hair',
    eyes: 'eyes_girly_2',
    mouth: 'mouth_little_lady',
    nose: 'nose_skinny_1',
    ears: 'ears_fish',
  },
  variant: { eyes: 3, mouth: 2 },
  tint: { mouth: 'cc1144' },
  skinTint: 'f2d7c9',
  hairTint: '6633aa',
  face: { eye_scale: 1.15, mouth_height: -1, ears_scale: 1.05 },
};

const OUTFIT_A = {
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

const OUTFIT_B = {
  outfit: {
    hat: 'none',
    shirt: 'plain_tee_dark',
    pants: 'plain_trousers',
    shoes: 'steeltoe_boots',
  },
  variant: { shirt: 4, pants: 7 },
};

describe('#1383 Saved Looks (Face, Hair & Makeup) pure rules', () => {
  it('FACE_LOOK_TYPES and CLOTHING_TYPES partition LOOK_TYPES cleanly with zero overlap', () => {
    const overlap = FACE_LOOK_TYPES.filter((t) => CLOTHING_TYPES.includes(t));
    assert.deepEqual(overlap, []);
    assert.deepEqual([...FACE_LOOK_TYPES, ...CLOTHING_TYPES].sort(), [...LOOK_TYPES].sort());
  });

  it('extractFaceLook captures ONLY face, hair, skin, and makeup fields and strips all 7 clothing slots', () => {
    const full = {
      outfit: { ...BASE_FACE.outfit, ...OUTFIT_A.outfit },
      variant: { ...BASE_FACE.variant, ...OUTFIT_A.variant },
      tint: { ...BASE_FACE.tint, ...OUTFIT_A.tint },
      skinColor: BASE_FACE.skinColor,
      hairColor: BASE_FACE.hairColor,
      face: BASE_FACE.face,
    };
    const look = extractFaceLook(full);
    for (const k of Object.keys(look.outfit)) assert.ok(FACE_LOOK_TYPES.includes(k), `unexpected slot ${k}`);
    for (const c of CLOTHING_TYPES) {
      assert.equal(look.outfit[c], undefined, `clothing slot ${c} stripped`);
      assert.equal(look.variant?.[c], undefined);
      assert.equal(look.tint?.[c], undefined);
    }
    assert.deepEqual(look.outfit, BASE_FACE.outfit);
    assert.deepEqual(look.variant, BASE_FACE.variant);
    assert.deepEqual(look.tint, BASE_FACE.tint);
    assert.equal(look.skinColor, BASE_FACE.skinColor);
    assert.equal(look.hairColor, BASE_FACE.hairColor);
    assert.deepEqual(look.face, BASE_FACE.face);
  });

  it('applyFaceLook swaps ONLY face/hair/skin/makeup and keeps current clothing layers 100% untouched', () => {
    // Player is wearing OUTFIT_B + MAKEUP_LOOK (with custom skinTint/hairTint)
    const wearingMakeup = {
      outfit: { ...MAKEUP_LOOK.outfit, ...OUTFIT_B.outfit },
      variant: { ...MAKEUP_LOOK.variant, ...OUTFIT_B.variant },
      tint: { ...MAKEUP_LOOK.tint },
      skinTint: MAKEUP_LOOK.skinTint,
      hairTint: MAKEUP_LOOK.hairTint,
      face: MAKEUP_LOOK.face,
    };

    // Switch back to BASE_FACE in one click
    const restored = applyFaceLook(wearingMakeup, BASE_FACE);

    // Clothing stayed 100% OUTFIT_B
    assert.equal(restored.outfit.hat, 'none');
    assert.equal(restored.outfit.shirt, 'plain_tee_dark');
    assert.equal(restored.outfit.pants, 'plain_trousers');
    assert.equal(restored.outfit.shoes, 'steeltoe_boots');
    assert.equal(restored.outfit.dress, undefined);
    assert.equal(restored.variant.shirt, 4);
    assert.equal(restored.variant.pants, 7);

    // Face, hair, skin, makeup, and proportions became BASE_FACE, with stale tints cleared!
    assert.equal(restored.outfit.hair, BASE_FACE.outfit.hair);
    assert.equal(restored.outfit.eyes, BASE_FACE.outfit.eyes);
    assert.equal(restored.outfit.mouth, BASE_FACE.outfit.mouth);
    assert.equal(restored.outfit.nose, BASE_FACE.outfit.nose);
    assert.equal(restored.outfit.ears, BASE_FACE.outfit.ears);
    assert.equal(restored.variant.hair, 1);
    assert.equal(restored.variant.eyes, 0);
    assert.equal(restored.variant.mouth, undefined);
    assert.equal(restored.tint.eyes, '224466');
    assert.equal(restored.tint.mouth, undefined);
    assert.equal(restored.skinColor, BASE_FACE.skinColor);
    assert.equal(restored.hairColor, BASE_FACE.hairColor);
    assert.equal(restored.skinTint, undefined, 'stale skinTint cleared when switching back to palette skinColor');
    assert.equal(restored.hairTint, undefined, 'stale hairTint cleared when switching back to palette hairColor');
    assert.deepEqual(restored.face, BASE_FACE.face);

    // And applying an outfit afterward keeps BASE_FACE intact too
    const changedClothes = applyClothing(restored, OUTFIT_A);
    assert.equal(faceLookKey(changedClothes), faceLookKey(BASE_FACE));
    assert.equal(changedClothes.outfit.dress, 'fancy_dress');
  });

  it('supports saving, renaming, overwriting, reordering, finding, removing, max cap, and save normalization alongside outfits', () => {
    const state = createClothingSets();
    saveClothingSet(state, OUTFIT_A, 'Party Dress', 500);

    const r1 = saveFaceLook(state, { ...BASE_FACE, outfit: { ...BASE_FACE.outfit, ...OUTFIT_A.outfit } }, 'Base face', 1000);
    assert.equal(r1.ok, true);
    assert.equal(r1.index, 0);
    assert.equal(r1.entry.name, 'Base face');

    const r2 = saveFaceLook(state, MAKEUP_LOOK, '', 2000);
    assert.equal(r2.ok, true);
    assert.equal(faceLookDisplayName(r2.entry, 1), 'Look 2');

    assert.equal(renameFaceLook(state, 1, 'Gala Makeup').ok, true);
    assert.equal(findFaceLook(state, 'gala')?.index, 1);
    assert.equal(findFaceLook(state, '1')?.index, 0);

    assert.equal(moveFaceLook(state, 1, 0), true);
    assert.equal(state.looks[0].name, 'Gala Makeup');
    assert.equal(state.looks[1].name, 'Base face');

    assert.equal(overwriteFaceLook(state, 0, BASE_FACE, 3000).ok, true);
    assert.equal(faceLookKey(state.looks[0].look), faceLookKey(BASE_FACE));

    // Round-trip keeps both outfits and looks; old saves without looks normalize safely
    const roundTrip = normalizeClothingSets(JSON.parse(JSON.stringify(state)));
    assert.equal(roundTrip.sets.length, 1);
    assert.equal(roundTrip.looks.length, 2);
    assert.equal(roundTrip.looks[1].name, 'Base face');

    const legacy = normalizeClothingSets({ v: 1, sets: state.sets });
    assert.equal(legacy.sets.length, 1);
    assert.deepEqual(legacy.looks, []);

    const gone = removeFaceLook(state, 0);
    assert.equal(gone.name, 'Gala Makeup');
    assert.equal(state.looks.length, 1);

    for (let i = state.looks.length; i < FACE_LOOKS_MAX; i += 1) {
      assert.equal(saveFaceLook(state, MAKEUP_LOOK, `Look ${i + 1}`, 4000 + i).ok, true);
    }
    assert.deepEqual(saveFaceLook(state, BASE_FACE, 'Overflow', 9999), { ok: false, reason: 'full' });
  });

  it('FACE_LOOKS_TEXT contains no em-dashes or en-dashes', () => {
    for (const [k, v] of Object.entries(FACE_LOOKS_TEXT)) {
      const sample = typeof v === 'function' ? v('Base face', 1) : v;
      assert.ok(!/[—–]/.test(sample), `unexpected dash in FACE_LOOKS_TEXT.${k}: ${sample}`);
    }
  });
});

describe('#1383 Saved Looks feature persistence (solo & online save slice)', () => {
  beforeEach(() => {
    clothingSetsFeature._reset();
  });

  it('persists saved looks alongside saved outfits through clothingSetsFeature.save() and restore()', () => {
    let worn = {
      outfit: { ...BASE_FACE.outfit, ...OUTFIT_A.outfit },
      variant: { ...BASE_FACE.variant, ...OUTFIT_A.variant },
      tint: { ...BASE_FACE.tint, ...OUTFIT_A.tint },
      skinColor: BASE_FACE.skinColor,
      hairColor: BASE_FACE.hairColor,
      face: { ...BASE_FACE.face },
    };
    const data = {};
    const engine = {
      mode: 'multiplayer',
      get wornLook() { return worn; },
      wearLook(next) { worn = next; return true; },
      save() {},
      toast() {},
      setData(k, v) { data[k] = v; },
    };

    const seed = createClothingSets();
    saveClothingSet(seed, OUTFIT_A, 'Dressy', 100);
    saveFaceLook(seed, BASE_FACE, 'Base face', 200);
    saveFaceLook(seed, MAKEUP_LOOK, 'Glam', 300);

    clothingSetsFeature.restore(seed, engine);
    assert.equal(data.clothingSets, '1');
    assert.equal(data.savedLooks, '2');

    const saved = clothingSetsFeature.save();
    assert.equal(saved.sets.length, 1);
    assert.equal(saved.looks.length, 2);
    assert.equal(saved.looks[0].name, 'Base face');
    assert.equal(saved.looks[1].name, 'Glam');

    clothingSetsFeature._reset();
    assert.equal(clothingSetsFeature.save().looks.length, 0);

    clothingSetsFeature.restore(saved, engine);
    assert.equal(clothingSetsFeature.save().looks.length, 2);
    assert.equal(clothingSetsFeature.save().sets.length, 1);
  });
});
