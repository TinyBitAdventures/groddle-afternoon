// I325: Tiny Speck's fuzzy bracelet, which Glitch drew and never let anyone wear, as a kind of piece in the wardrobe.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  applyCM, BRACELET_ROW, colorMatrixFor, expandRig, frameDrawList, lookMatrices, mergeIdleRig, rowsWithBracelet, sleeveHidesBracelet, slotAssignments, transformBounds,
} from '../public/js/avatar-rig.js?v=c3559f28';
import { catalogItem, defaultVectorFields, expandCatalog, lookKey, normalizeVectorFields, randomVectorFields, resolveLook } from '../public/js/avatar-looks.js?v=d38f03e5';
import { applyClothing, applyFaceLook, clothingKey, extractClothing, takeOffClothes } from '../public/js/clothing-sets.js?v=ecdc8794';
import { POSE_FRAMES, posedDrawList } from '../public/js/avatar-poses.js?v=4606154a';
import { braceletNote, tileFields } from '../public/js/avatar-tiles.js?v=5efe27b2';
import { appearanceToJson, normalizeAppearance } from '../public/js/character-builder.js?v=77928030';
import { cleanLook } from '../public/js/your-looks.js?v=2cb30481';
import { buildAiDesignPrompt, buildCustomArticle, parseDesignPack, sandboxSlot, serializeDesignPack } from '../public/js/clothing-sandbox.js?v=f09ed477';
import { buildReskinArticle, RESKIN_SLOTS } from '../public/js/clothing-reskin.js?v=a8b707a0';
import { drawnArticle, normalizeDrawnRecord, readOutfit } from '../public/js/outfit-svg.js?v=3b68e7cd';
import { withBracelets } from '../tools/bracelets/build.mjs';

const text = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const read = (p) => JSON.parse(text(`../public/assets/avatar/${p}`));
const packed = read('catalog.json');
const catalog = expandCatalog(read('catalog.json'));
const rig = mergeIdleRig(expandRig(read('base.json')), read('base.idle.json'));
const B = 'fuzzy_bracelet';
const art = read(`articles/bracelet/${B}.json`);
const flat = (items) => items.flatMap((it) => (it.items ? flat(it.items) : [it]));
const mine = (items, name = B) => flat(items).filter((it) => it.src === name);
const wearing = (outfit = {}, variant = {}) => ({ ...defaultVectorFields(catalog), outfit: { ...defaultVectorFields(catalog).outfit, shirt: 'none', bracelet: B, ...outfit }, variant });
const prepped = (fields) => {
  const look = resolveLook(fields, catalog);
  const outfit = Object.fromEntries(Object.entries(look.outfit).filter(([t]) => ['bracelet', 'shirt', 'coat', 'dress'].includes(t)));
  return { assign: slotAssignments(outfit), articles: new Map(Object.entries(outfit).map(([t, a]) => [a.name, read(`articles/${t}/${a.name}.json`)])), matrices: lookMatrices({ ...look, outfit }), face: {} };
};
const node = (rows, name) => rows.find((r) => r.n !== undefined && rig.nodes[r.n].name === name);

describe('The fuzzy bracelet (I325)', () => {
  it('is one piece in six colours, the first exactly the pink Tiny Speck drew', () => {
    assert.deepEqual(catalog.types.bracelet.map((b) => [b.label, b.variants.length]), [['Fuzzy bracelet', 6]]);
    assert.deepEqual(withBracelets(packed), packed);
    const fur = art.shapes[art.parts.braceletClose.variants[0][0].s].p.find((p) => p.f[3] === 1).f;
    const pink = applyCM(colorMatrixFor(catalog.types.bracelet[0].variants[0].colors.color_1), fur);
    [253, 152, 154].forEach((v, i) => assert.ok(Math.abs(pink[i] - v) <= 1, `${pink}`)); // bracelet_B010.swf's fur
    for (const p of Object.values(art.parts)) assert.deepEqual(p.variants[0][0].g, ['color_1']);
  });

  it('borrows its other colours from Glitch\'s own clothes', () => {
    const all = new Set(Object.entries(packed.types).filter(([t]) => t !== 'bracelet' && t !== 'glasses').flatMap(([, l]) => l).flatMap((i) => i.variants || []).flatMap((v) => Object.values(v.colors)));
    for (const v of packed.types.bracelet[0].variants.slice(1)) assert.ok(all.has(v.colors.color_1), v.colors.color_1);
  });

  it('sits on the near wrist in every frame and every pose', () => {
    const look = prepped(wearing());
    let side = 0; let back = 0;
    rig.table.forEach((rows, i) => {
      const [arm, hand] = [['sideArmLowerClose_mc', 'sideHandClose_mc'], ['backArmLowerRight_mc', 'backHandRight_mc']].map(([a, h]) => [node(rows, a), node(rows, h)]).find(([a]) => a) || [];
      const drawn = mine(frameDrawList(rig, look, i));
      assert.equal(drawn.length, arm ? 1 : 0, `frame ${rig.frames[i]}`);
      if (!arm) return;
      const seen = rig.nodes[arm.n].name.startsWith('side'); if (seen) side += 1; else back += 1;
      const b = transformBounds(drawn[0].m, art.shapes[drawn[0].s].b);
      const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      assert.ok(Math.hypot(mid[0] - hand.m[4], mid[1] - hand.m[5]) < 5, `frame ${rig.frames[i]}: ${mid} to the hand at ${hand.m[4]}, ${hand.m[5]}`);
    });
    assert.ok(side > 200 && back >= 18, `${side} from the side, ${back} from behind`);
    for (const fn of Object.keys(POSE_FRAMES).map(Number)) assert.equal(mine(posedDrawList(rig, look, fn)).length, 1, `pose ${fn}`);
  });

  it('goes over the arm and a short sleeve, and under a coat', () => {
    const rows = rowsWithBracelet(rig.table[rig.frames.indexOf(801)], slotAssignments({ bracelet: { name: B } }));
    const at = (s) => rows.findIndex((r) => (r.slot || rig.nodes[r.n]?.name) === s);
    for (const under of ['sideArmLowerClose_mc', 'sideHandClose_mc', 'sideShirtSleeveLowerCloseContainer_mc', 'sideDressSleeveLowerCloseContainer_mc']) assert.ok(at(under) >= 0 && at(under) < at(BRACELET_ROW.slot), under);
    assert.ok(at('sideCoatSleeveLowerCloseContainer_mc') > at(BRACELET_ROW.slot));
  });

  it('a sleeve that reaches it hides it from both sides; a short one, or one under a waistcoat, does not', () => {
    const shown = (outfit) => [801, 1145].map((f) => mine(frameDrawList(rig, prepped(wearing(outfit)), rig.frames.indexOf(f))).length);
    assert.deepEqual(shown({ shirt: 'ninja_top' }), [0, 0]);
    for (const coat of ['fur_collar_coat', 'lab_coat', 'bell_hoodie']) assert.deepEqual(shown({ coat }), [0, 0], coat);
    assert.deepEqual(shown({ shirt: 'turtle_neck' }), [0, 0]);
    assert.deepEqual(shown({ dress: 'chinese_buddhist_robe' }), [0, 0]);
    assert.deepEqual(shown({ shirt: 'classic_undershirt' }), [1, 1]);
    assert.deepEqual(shown({ shirt: 'revolution_military_shirt' }), [1, 1]);
    const vest = catalog.types.coat.find((c) => !c.parts.some((p) => /Sleeve/.test(p)) && !/robe|fighting|Fisherman/i.test(c.name));
    assert.deepEqual(shown({ shirt: 'ninja_top', coat: vest.name }), [1, 1], `${vest.name} takes the shirt's sleeves off, as Glitch does`);
  });

  it('a look without one is what it was: same rows, same key, nothing saved', () => {
    const plain = defaultVectorFields(catalog);
    assert.equal(plain.outfit.bracelet, undefined);
    assert.ok(!lookKey(resolveLook(plain, catalog)).includes('bracelet'));
    const rows = rig.table[0];
    assert.equal(rowsWithBracelet(rows, slotAssignments({})), rows);
    assert.equal(sleeveHidesBracelet(prepped({ ...plain, outfit: { ...plain.outfit, shirt: 'ninja_top' } })), false);
    assert.equal(normalizeVectorFields({ outfit: { bracelet: 'nope' } }, catalog).outfit.bracelet, undefined);
  });

  it('is kept by the save, by what other players are sent, by Your looks and by saved outfits', () => {
    const v = wearing({}, { bracelet: 3 });
    const saved = normalizeAppearance(JSON.parse(appearanceToJson({ bodyStyle: 'vector', vector: v })));
    assert.deepEqual([saved.vector.outfit.bracelet, saved.vector.variant.bracelet], [B, 3]);
    assert.notEqual(lookKey(resolveLook(v, catalog)), lookKey(resolveLook(wearing({}, { bracelet: 1 }), catalog)));
    assert.equal(resolveLook(saved.vector, catalog).outfit.bracelet.name, B);
    assert.equal(cleanLook(v).outfit.bracelet, B);
    const kept = extractClothing(v);
    assert.deepEqual([kept.outfit.bracelet, kept.variant.bracelet], [B, 3]);
    assert.equal(applyClothing(defaultVectorFields(catalog), kept).outfit.bracelet, B);
    assert.equal(applyClothing(v, extractClothing(defaultVectorFields(catalog))).outfit.bracelet, undefined, 'an outfit saved without one takes it off');
    assert.equal(applyFaceLook(v, defaultVectorFields(catalog)).outfit.bracelet, B);
    assert.equal(resolveLook(takeOffClothes(v), catalog).outfit.bracelet, undefined);
    // Taken off is the same as never worn, so an outfit saved before bracelets still reads as the one worn.
    assert.equal(clothingKey({ ...v, outfit: { ...v.outfit, bracelet: 'none' }, variant: {} }), clothingKey({ ...v, variant: {}, outfit: Object.fromEntries(Object.entries(v.outfit).filter(([t]) => t !== 'bracelet')) }));
    // The site and the realtime server pass a look on as it came: no list of kinds in either to forget it.
    assert.match(text('../../groddle-afternoon-server/hub.go'), /Look +json\.RawMessage/);
    // A page from before it cannot write over a save that has it (MultiplayerSave.php).
    assert.match(text('../../groddle-afternoon-site/src/MultiplayerSave.php'), /SaveShape::olderBuild\(/);
  });

  it('seeded looks never get one; the Random button sometimes does, and the rest of the look is the same', () => {
    const seeded = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
    let on = 0;
    for (let i = 1; i <= 300; i++) {
      const was = randomVectorFields(catalog, seeded(i * 7919), { glasses: true });
      assert.equal(was.outfit.bracelet, undefined);
      const now = randomVectorFields(catalog, seeded(i * 7919), { glasses: true, bracelet: true });
      if (now.outfit.bracelet) on += 1;
      delete now.outfit.bracelet; delete now.variant.bracelet;
      assert.deepEqual(now, was);
    }
    assert.ok(on > 25 && on < 80, `${on} of 300`);
  });

  it('its tile shows a bare arm, and the builder says when sleeves cover it', async () => {
    const t = tileFields(wearing({ shirt: 'ninja_top', coat: 'fur_collar_coat' }), 'bracelet', B, 'none').outfit;
    assert.deepEqual([t.bracelet, t.shirt, t.coat, t.dress], [B, 'none', 'none', 'none']);
    const said = async (outfit) => {
      const was = globalThis.document;
      globalThis.document = { createElement: () => ({ dataset: {}, setAttribute() {}, removeAttribute() {} }) };
      try { let p; const on = await braceletNote({ appendChild: (n) => { p = n; } }, wearing(outfit), catalog, async () => ({ look: prepped(wearing(outfit)) })); return [on, p.dataset.off]; } finally { globalThis.document = was; }
    };
    assert.deepEqual(await said({ shirt: 'ninja_top' }), [true, undefined]);
    assert.deepEqual(await said({ shirt: 'classic_undershirt' }), [false, '1']);
  });

  it('can be made in the Clothing maker: recoloured, from a picture, and drawn', () => {
    assert.ok(RESKIN_SLOTS.some((s) => s.id === 'bracelet'));
    assert.equal(buildReskinArticle({ base: { type: 'bracelet', name: B, data: art, bitmaps: new Map(), colorway: {} }, colors: { color_1: 'cc2244' } }).type, 'bracelet');
    assert.ok(catalogItem(catalog, 'bracelet', sandboxSlot('bracelet').example));
    assert.match(buildAiDesignPrompt({ slot: 'bracelet' }), /Do not draw a ring/);
    const a = buildCustomArticle({ id: 'b', slot: 'bracelet', sideImage: { width: 640, height: 400 } });
    assert.deepEqual(Object.keys(a.data.parts).sort(), ['backBraceletRight', 'braceletClose']);
    // Each picture's middle is where Tiny Speck's own bracelet has its middle.
    for (const part of Object.keys(a.data.parts)) {
      const mid = (d) => { const o = d.parts[part].variants[0][0]; const b = transformBounds(o.m, d.shapes[o.s].b); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
      const [p, q] = [mid(a.data), mid(art)];
      assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.6, `${part} ${p} ${q}`);
    }
    const url = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(parseDesignPack(JSON.stringify(serializeDesignPack([{ id: 'b', name: 'Mine', slot: 'bracelet', sideDataUrl: url }]))).items[0].slot, 'bracelet');

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480" data-groddle-outfit="1" data-name="Beads"><g data-piece="bracelet" data-name="Beads"><g data-part="band"><rect x="285" y="1035" width="115" height="50" rx="20" fill="#c33"/></g></g></svg>';
    const got = readOutfit(svg);
    assert.deepEqual([got.ok, got.problems], [true, []]);
    const d = drawnArticle(normalizeDrawnRecord({ ...got.pieces[0], id: 'x' }));
    const look = { assign: slotAssignments({ bracelet: d.outfitEntry }), articles: new Map([[d.name, d.data]]), matrices: lookMatrices({ outfit: { bracelet: d.outfitEntry }, colors: {} }), face: {} };
    for (const [frame, hand] of [[801, 'sideHandClose_mc'], [1145, 'backHandRight_mc']]) {
      const i = rig.frames.indexOf(frame); const [it] = mine(frameDrawList(rig, look, i), d.name);
      const b = transformBounds(it.m, d.data.shapes[it.s].b); const h = node(rig.table[i], hand).m;
      assert.ok(Math.hypot((b[0] + b[2]) / 2 - h[4], (b[1] + b[3]) / 2 - h[5]) < 6, `${frame}`);
    }
    assert.match(text('../public/clothing-maker/claude.md'), /\| `bracelet` \| \*\*`band`\*\*/);
    assert.match(text('../../groddle-afternoon-site/src/CommunityClothes.php'), /'bracelet' => 'bracelet'/);
  });

  it('has a tab in the character builder', () => {
    const game = text('../public/game.js');
    assert.ok(/\['glasses', 'Glasses'\], \['bracelet', 'Bracelet'\]\]/.test(game), 'the tab');
    assert.ok(/bracelet: \[\['bracelet', 'Bracelet'\]\]/.test(game), 'what it edits');
    assert.ok(/if \(type === 'bracelet'\) braceletNote\(/.test(game), 'the line about sleeves');
    assert.ok(existsSync(new URL(`../public/assets/avatar/articles/bracelet/${B}.idle.json`, import.meta.url)));
  });
});
