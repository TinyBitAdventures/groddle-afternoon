/**
 * Report #1892: the looks history kept looks the player already has as a saved outfit and a saved look, and
 * exact doubles, so they were removed by hand. Two looks are one when the same thing is worn (js/your-looks.js
 * wornKey on the real catalog), and a look the saves already hold stays off file (js/clothing-sets.js isLookSaved).
 *
 * Run: node --test tests/looks-history-1892.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { YOUR_LOOKS_KEEP_MS as KEPT, YOUR_LOOKS_MAX, createYourLooks, lookId, mergeDoubles, noteWear, pastLooks, recordLook, wearLook, wornKey } from '../public/js/your-looks.js?v=c91b9ed9';
import { createClothingSets, isLookSaved, overwriteClothingSet, removeFaceLook, saveClothingSet, saveFaceLook, setOutfitHair } from '../public/js/clothing-sets.js?v=91d1c1da';
import { expandCatalog } from '../public/js/avatar-looks.js?v=d38f03e5';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { yourLooksFeature } from '../public/js/features/your-looks-feature.js?v=0ff7a850';
import { clothingSetsFeature } from '../public/js/features/clothing-sets-feature.js?v=43f1f06c';

const text = readFileSync(new URL('../public/assets/avatar/catalog.json', import.meta.url), 'utf8');
const catalog = expandCatalog(JSON.parse(text));
const keyOf = (v) => wornKey(v, catalog);
const names = (type) => catalog.types[type].filter((i) => (i.variants?.length || 0) > 1).map((i) => i.name);
const any = (type) => catalog.types[type].map((i) => i.name);
const [hat1, hat2] = names('hat');
const [shirt1, shirt2] = names('shirt');
const DAY = { outfit: { eyes: any('eyes')[1], hair: any('hair')[1], hat: hat1, shirt: shirt1 }, variant: { hat: 1, shirt: 1 }, skinColor: 63, hairColor: 73, face: { eye_scale: 0.9 } };
const NIGHT = { ...DAY, outfit: { ...DAY.outfit, hat: hat2, shirt: shirt2 }, variant: {} };
const other = (v, patch) => ({ ...v, ...patch, outfit: { ...v.outfit, ...patch.outfit }, variant: { ...v.variant, ...patch.variant } });
/** Five minutes in a look. */
const wear = (s, v, now, sets = null) => noteWear(s, v, KEPT, now, { keyOf, isSaved: (l) => Boolean(sets) && isLookSaved(sets, l, keyOf) });

describe('the same look (wornKey)', () => {
  it('the order of the fields, what is left out, and what is kept for a piece no longer on change nothing', () => {
    const same = {
      order: { hairColor: 73, face: { eye_scale: 0.9 }, variant: { shirt: 1, hat: 1 }, outfit: { shirt: shirt1, hat: hat1, hair: DAY.outfit.hair, eyes: DAY.outfit.eyes }, skinColor: 63 },
      'glasses, lines and bracelet taken off': other(DAY, { outfit: { glasses: 'none', lines: 'none', bracelet: 'none', coat: 'none' } }),
      'a colourway for a coat not on': other(DAY, { variant: { coat: 2 } }),
      'a slider back at its middle': { ...DAY, face: { ...DAY.face, nose_scale: 1, mouth_height: 0 } },
      'the default nose, named': other(DAY, { outfit: { nose: catalog.defaultLook.outfit.nose } }),
    };
    for (const [why, v] of Object.entries(same)) assert.equal(keyOf(v), keyOf(DAY), why);
    assert.equal(keyOf(other(NIGHT, { variant: { hat: 0 } })), keyOf(NIGHT), 'colourway 0');
    assert.equal(keyOf({}), keyOf(catalog.defaultLook), 'the default look');
  });

  it('anything worn that differs makes another look', () => {
    const list = [DAY, NIGHT,
      other(DAY, { outfit: { glasses: any('glasses')[0] } }), other(DAY, { outfit: { lines: any('lines')[0] } }), other(DAY, { outfit: { bracelet: any('bracelet')[0] } }),
      other(DAY, { variant: { hat: 0 } }), other(DAY, { outfit: { hat: 'none' } }), { ...DAY, tint: { shirt: 'ff0000' } }, { ...DAY, skinColor: 64 }, { ...DAY, face: { eye_scale: 0.91 } }];
    assert.equal(new Set(list.map(keyOf)).size, list.length);
  });

  it('a piece or colour this catalog does not know is never taken for another', () => {
    const gone = (hat) => other(DAY, { outfit: { hat } });
    assert.notEqual(keyOf(gone('hat_gone_1')), keyOf(gone('hat_gone_2')));
    assert.notEqual(keyOf(gone('hat_gone_1')), keyOf(gone('none')));
    assert.notEqual(keyOf({ ...DAY, skinColor: 9001 }), keyOf({ ...DAY, skinColor: 9002 }));
    assert.equal(wornKey(DAY), lookId(DAY), 'no catalog yet: the saved fields');
  });
});

describe('the history', () => {
  it('worn again in other words, a look moves to the front', () => {
    const s = createYourLooks();
    wear(s, DAY, 1000);
    wear(s, NIGHT, 2000);
    wear(s, other(DAY, { outfit: { glasses: 'none' } }), 3000);
    assert.deepEqual(s.list.map((e) => keyOf(e.look)), [keyOf(DAY), keyOf(NIGHT)]);
    assert.equal(s.list[0].at, 3000);
    assert.deepEqual(pastLooks(s, DAY, keyOf).map((e) => keyOf(e.look)), [keyOf(NIGHT)], 'the one you wear is not offered');
    assert.ok(wearLook(s, NIGHT, 4000, { keyOf }));
    assert.equal(keyOf(s.list[0].look), keyOf(NIGHT));
  });

  it('exact doubles on file become one, the last worn; every other look stays', () => {
    const s = createYourLooks();
    recordLook(s, DAY, 1);
    recordLook(s, NIGHT, 2);
    recordLook(s, other(DAY, { outfit: { glasses: 'none' } }), 3);
    assert.equal(s.list.length, 3);
    assert.equal(mergeDoubles(s, keyOf), 1);
    assert.deepEqual(s.list.map((e) => e.at), [3, 2]);
    assert.equal(mergeDoubles(s, keyOf), 0);
    assert.equal(YOUR_LOOKS_MAX, 37);
  });

  it('a saved look in a saved outfit is not put on file; the outfit in another face is', () => {
    const sets = createClothingSets();
    saveClothingSet(sets, DAY, 'Day');
    assert.equal(isLookSaved(sets, DAY, keyOf), false, 'the face is saved nowhere');
    saveFaceLook(sets, NIGHT, 'Me');
    assert.equal(isLookSaved(sets, DAY, keyOf), true);
    assert.equal(isLookSaved(sets, other(DAY, { outfit: { glasses: 'none' } }), keyOf), true);
    const wink = other(DAY, { outfit: { eyes: any('eyes')[2] } });
    const specs = other(DAY, { outfit: { glasses: any('glasses')[0] } });
    const s = createYourLooks();
    wear(s, DAY, 1000, sets);
    assert.equal(s.list.length, 0);
    wear(s, wink, 2000, sets);
    wear(s, specs, 3000, sets);
    wear(s, NIGHT, 4000, sets);
    assert.deepEqual(s.list.map((e) => keyOf(e.look)), [NIGHT, specs, wink].map(keyOf));
  });

  it('an outfit with its own hair counts with that hair', () => {
    const sets = createClothingSets();
    saveClothingSet(sets, DAY, 'Day');
    const bald = other(DAY, { outfit: { hair: any('hair')[3] } });
    saveFaceLook(sets, bald, 'Me');
    assert.equal(isLookSaved(sets, DAY, keyOf), false);
    setOutfitHair(sets, 0, true);
    assert.equal(isLookSaved(sets, DAY, keyOf), true);
  });

  it('one already on file stays there when saved as an outfit, and moves to the front', () => {
    const s = createYourLooks();
    wear(s, DAY, 1000);
    wear(s, NIGHT, 2000);
    const sets = createClothingSets();
    saveClothingSet(sets, DAY);
    saveFaceLook(sets, DAY);
    wear(s, DAY, 3000, sets);
    assert.deepEqual(s.list.map((e) => keyOf(e.look)), [DAY, NIGHT].map(keyOf));
  });

  it('left out as saved, then no longer saved: on file when you change out of it', () => {
    for (const [why, lose] of [['updated', (x) => overwriteClothingSet(x, 0, NIGHT)], ['removed', (x) => removeFaceLook(x, 0)]]) {
      const sets = createClothingSets();
      saveClothingSet(sets, DAY);
      saveFaceLook(sets, DAY);
      const s = createYourLooks();
      wear(s, DAY, 1000, sets);
      assert.equal(s.list.length, 0, why);
      lose(sets);
      noteWear(s, NIGHT, 16, 2000, { keyOf, isSaved: (l) => isLookSaved(sets, l, keyOf) });
      assert.deepEqual(s.list.map((e) => keyOf(e.look)), [keyOf(DAY)], why);
    }
    const s = createYourLooks();
    noteWear(s, DAY, KEPT - 1, 1000, { keyOf });
    noteWear(s, NIGHT, 16, 2000, { keyOf });
    assert.equal(s.list.length, 0, 'under five minutes is not kept');
  });
});

describe('in the game (features/your-looks-feature.js beside clothing-sets-feature.js)', () => {
  const real = globalThis.fetch;
  before(() => { globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(text) }); });
  after(() => { globalThis.fetch = real; });

  it('the catalog comes, doubles go, and a saved outfit worn with a saved look stays off file', async () => {
    const host = createFeatureHost([yourLooksFeature, clothingSetsFeature]);
    const engine = { started: true, wornLook: NIGHT, setData() {}, param: () => null, save() {}, query: (hook, ...a) => host.query(hook, ...a) };
    const sets = createClothingSets();
    saveClothingSet(sets, DAY);
    saveFaceLook(sets, DAY);
    const twin = other(NIGHT, { outfit: { glasses: 'none' } });
    host.restore({ 'your-looks': { v: 1, list: [{ look: NIGHT, at: 9, n: 1 }, { look: twin, at: 5, n: 1 }], wearing: { id: '', ms: 0 } }, 'clothing-sets': sets }, engine);
    host.tick(16, 10, engine);
    await new Promise((done) => setTimeout(done, 50));
    const list = () => host.save()['your-looks'].list;
    assert.deepEqual(list().map((e) => e.at), [9]);
    engine.wornLook = DAY;
    host.tick(KEPT, 20, engine);
    assert.equal(list().length, 1, 'saved already');
    engine.wornLook = other(DAY, { outfit: { glasses: any('glasses')[0] } });
    host.tick(KEPT, 30, engine);
    assert.equal(list().length, 2);
  });
});
