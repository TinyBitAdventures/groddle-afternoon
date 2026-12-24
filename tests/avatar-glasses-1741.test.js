// #1741 (I738, Austin 2026-12-22, call 300 option A): a glasses slot on the avatar, four pairs in the wardrobe, and
// glasses in the Clothing maker.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ARTICLE_CONTAINERS, expandRig, frameDrawList, GLASSES_ROWS, lookMatrices, mergeIdleRig, rowsWithGlasses, slotAssignments,
} from '../public/js/avatar-rig.js?v=e0a74256';
import { defaultVectorFields, expandCatalog, lookKey, normalizeVectorFields, randomVectorFields, resolveLook } from '../public/js/avatar-looks.js?v=6dbb14ca';
import { applyClothing, applyFaceLook, extractClothing } from '../public/js/clothing-sets.js?v=2e44cc99';
import { POSE_FRAMES, posedDrawList } from '../public/js/avatar-poses.js?v=58d83a5d';
import { drawnArticle, normalizeDrawnRecord, readOutfit } from '../public/js/outfit-svg.js?v=e56e86aa';
import { GLASSES, glassesArticle } from '../tools/glasses/build.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../public/assets/avatar/${p}`, import.meta.url), 'utf8'));
const catalog = expandCatalog(read('catalog.json'));
const rig = mergeIdleRig(expandRig(read('base.json')), read('base.idle.json'));
const NAMES = GLASSES.map((g) => g.name);
const lookOf = (fields) => {
  const look = resolveLook(fields, catalog);
  const outfit = Object.fromEntries(Object.entries(look.outfit).filter(([t]) => t === 'glasses' || t === 'eyes'));
  return { assign: slotAssignments(outfit), articles: new Map(Object.entries(outfit).map(([t, a]) => [a.name, read(`articles/${t}/${a.name}.json`)])), matrices: lookMatrices({ ...look, outfit }), face: look.face };
};
const flat = (items) => items.flatMap((it) => (it.items ? flat(it.items) : [it]));
const wearing = (name, face = {}) => ({ ...defaultVectorFields(catalog), outfit: { ...defaultVectorFields(catalog).outfit, glasses: name }, face });

describe('Glasses (#1741)', () => {
  it('the wardrobe has five pairs, in several colours each, and the files match their drawing', () => {
    assert.deepEqual(catalog.types.glasses.map((g) => g.label), ['Rectangular glasses', 'Round glasses', 'Wire-rimmed glasses', 'Sunglasses', 'Safety glasses']);
    for (const g of GLASSES) {
      assert.deepEqual(read(`articles/glasses/${g.name}.json`), glassesArticle(g));
      assert.ok(g.variants.length >= 6);
      for (const v of g.variants) assert.deepEqual(Object.keys(v.colors).sort(), glassesArticle(g).groups);
    }
  });

  it('are on the face in every frame that shows it, and never on the back of the head', () => {
    const look = lookOf(wearing(NAMES[0]));
    rig.table.forEach((rows, i) => {
      const nose = rows.find((r) => r.slot === 'sideNoseContainer_mc');
      const drawn = flat(frameDrawList(rig, look, i)).filter((it) => it.src === NAMES[0]);
      assert.equal(drawn.length > 0, Boolean(nose), `frame ${rig.frames[i]}`);
      // Turned as the head is.
      if (nose) assert.ok(Math.abs(drawn[0].m[0] - nose.m[0]) < 1e-9 && Math.abs(drawn[0].m[1] - nose.m[1]) < 1e-9);
    });
    for (const fn of Object.keys(POSE_FRAMES).map(Number)) assert.ok(flat(posedDrawList(rig, look, fn)).some((it) => it.src === NAMES[0]), `pose ${fn}`);
  });

  it('are drawn over the eyes and nose, and under the hair, the near ear and the hat', () => {
    const { assign } = lookOf(wearing(NAMES[1]));
    const slots = rowsWithGlasses(rig.table[rig.frames.indexOf(801)], assign).map((r) => r.slot).filter(Boolean);
    const at = (s) => slots.indexOf(s);
    for (const under of ['sideEyeCloseContainer_mc', 'sideNoseContainer_mc']) assert.ok(at(under) < at('sideGlassesContainer_mc'));
    for (const over of ['sideHairContainer_mc', 'sideEarCloseContainer_mc', 'sideHatContainer_mc']) assert.ok(at(over) > at('sideGlassesContainer_mc'));
    assert.ok(!ARTICLE_CONTAINERS.includes('sideGlassesContainer_mc'));
  });

  it('follow the Eyes sliders up and down', () => {
    const y = (face) => { const it = flat(frameDrawList(rig, lookOf(wearing(NAMES[0], face)), rig.frames.indexOf(801))).find((x) => x.src === NAMES[0]); return it.m[5]; };
    assert.ok(y({ eye_height: 4 }) - y({}) > 3.5);
    assert.ok(y({}) - y({ eye_height: -4 }) > 3.5);
  });

  it('a look without them is what it was: same rows, same key, nothing saved', () => {
    const plain = defaultVectorFields(catalog);
    assert.equal(plain.outfit.glasses, undefined);
    assert.ok(!lookKey(resolveLook(plain, catalog)).includes('glasses'));
    const rows = rig.table[0];
    assert.equal(rowsWithGlasses(rows, slotAssignments({})), rows);
    assert.equal(normalizeVectorFields({ outfit: { glasses: 'nope' } }, catalog).outfit.glasses, undefined);
  });

  it('a saved outfit keeps them and a saved face leaves them alone', () => {
    const v = { ...wearing(NAMES[2]), variant: { glasses: 3 } };
    const kept = extractClothing(v);
    assert.equal(kept.outfit.glasses, NAMES[2]);
    assert.equal(kept.variant.glasses, 3);
    assert.equal(applyClothing(defaultVectorFields(catalog), kept).outfit.glasses, NAMES[2]);
    assert.equal(applyClothing(v, extractClothing(defaultVectorFields(catalog))).outfit.glasses, undefined, 'an outfit saved without glasses takes them off');
    assert.equal(applyFaceLook(v, defaultVectorFields(catalog)).outfit.glasses, NAMES[2]);
  });

  it('seeded looks never get a pair; the Random button sometimes does', () => {
    const seeded = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
    let on = 0;
    for (let i = 1; i <= 300; i++) {
      const was = randomVectorFields(catalog, seeded(i * 7919));
      assert.equal(was.outfit.glasses, undefined);
      const now = randomVectorFields(catalog, seeded(i * 7919), { glasses: true });
      if (now.outfit.glasses) on += 1;
      delete now.outfit.glasses; delete now.variant.glasses;
      assert.deepEqual(now, was, 'the rest of the look is the same');
    }
    assert.ok(on > 25 && on < 80, `${on} of 300`);
  });

  it('can be drawn in the Clothing maker', () => {
    const svg = (parts) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480" data-groddle-outfit="1" data-name="Star shades"><g data-piece="glasses" data-name="Star shades">${parts}</g></svg>`;
    const got = readOutfit(svg('<g data-part="glasses"><circle cx="458" cy="580" r="90" fill="#222"/><circle cx="676" cy="560" r="60" fill="#222"/></g>'));
    assert.deepEqual([got.ok, got.problems], [true, []]);
    const a = drawnArticle(normalizeDrawnRecord({ ...got.pieces[0], id: 'x' }));
    assert.equal(a.type, 'glasses');
    assert.deepEqual(Object.keys(a.data.parts), ['sideGlasses']);
    assert.deepEqual(a.clears, []);
    // The near lens lands on the near eye.
    const assign = slotAssignments({ glasses: a.outfitEntry });
    const eye = rig.table[rig.frames.indexOf(801)].find((r) => r.slot === 'sideEyeCloseContainer_mc').m;
    const it0 = flat(frameDrawList(rig, { assign, articles: new Map([[a.name, a.data]]), matrices: lookMatrices({ outfit: { glasses: a.outfitEntry }, colors: {} }), face: {} }, rig.frames.indexOf(801))).find((x) => x.src === a.name);
    const lens = a.data.shapes[it0.s].p[0].d.match(/-?[\d.]+ -?[\d.]+/g).map((p) => p.split(' ').map(Number)); // the near circle, drawn first
    const mid = [0, 1].map((k) => (Math.min(...lens.map((p) => p[k])) + Math.max(...lens.map((p) => p[k]))) / 2);
    assert.ok(Math.hypot(it0.m[0] * mid[0] + it0.m[2] * mid[1] + it0.m[4] - eye[4], it0.m[1] * mid[0] + it0.m[3] * mid[1] + it0.m[5] - eye[5]) < 2);
    const back = readOutfit(svg('<g data-part="glasses"><circle cx="458" cy="580" r="90" fill="#222"/></g><g data-part="glasses-back"><rect x="1230" y="540" width="460" height="40" fill="#222"/></g>'));
    assert.deepEqual(Object.keys(back.pieces[0].parts).sort(), ['backGlasses', 'sideGlasses']);
    assert.ok(GLASSES_ROWS.backEarsContainer_mc);
  });

  it('have a tab in the character builder', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /\['hat', 'Hat'\], \['glasses', 'Glasses'\]/);
    assert.match(game, /glasses: \[\['glasses', 'Glasses'\]\]/);
  });
});
