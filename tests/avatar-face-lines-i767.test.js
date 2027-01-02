// I767: the lines an older face wears, a part of the look of their own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DEPTHS, LINES, linesArticle, linesFiles, linesRows, withLines } from '../tools/face-lines/build.mjs';
import { ARTICLE_CONTAINERS, SLOT_PARTS, rowsWithLines, slotAssignments } from '../public/js/avatar-rig.js?v=c3559f28';
import { LOOK_TYPES, OPTIONAL_TYPES, expandCatalog, lookKey, normalizeVectorFields, randomVectorFields, resolveLook } from '../public/js/avatar-looks.js?v=e43f1b38';
import { NONE_TYPES, pickPart, tileFields, tileFrame } from '../public/js/avatar-tiles.js?v=2e442dbb';
import { CLOTHING_TYPES, FACE_LOOK_TYPES } from '../public/js/clothing-sets.js?v=1df5bdea';

const root = new URL('..', import.meta.url).pathname;
const file = (f) => `${root}public/assets/avatar/${f}`;
const catalog = () => expandCatalog(JSON.parse(readFileSync(file('catalog.json'), 'utf8')));

test('the sets on disk and in the catalog are the ones drawn', () => {
  for (const [f, text] of Object.entries(linesFiles())) assert.equal(existsSync(file(f)) && readFileSync(file(f), 'utf8'), text, f);
  const raw = JSON.parse(readFileSync(file('catalog.json'), 'utf8'));
  assert.deepEqual(raw.types.lines, linesRows());
  assert.deepEqual(withLines(raw), raw);
  assert.equal(new Set(LINES.map((l) => l.label)).size, 8);
  assert.ok(LINES.every((l) => !/[–—]|glitch/i.test(l.label)));
});

test('every shape is on the head, and only in the parts the rig knows', () => {
  const parts = SLOT_PARTS.lines.map(([p]) => p);
  for (const l of LINES) {
    const a = linesArticle(l);
    assert.ok(Object.keys(a.parts).every((p) => parts.includes(p)), l.name);
    for (const s of Object.values(a.shapes)) assert.ok(s.b[0] > -26 && s.b[1] > -52 && s.b[2] < 36 && s.b[3] < 6, `${l.name} ${s.b}`);
  }
  // Glitch's own containers stay its own.
  assert.ok(SLOT_PARTS.lines.every(([, c]) => !ARTICLE_CONTAINERS.includes(c)));
});

test('they lie right on the head, under the eyes, nose, mouth, glasses and hair, and never behind it', () => {
  const o = { lines: { name: 'lines_lived', parts: SLOT_PARTS.lines.map(([p]) => p) } };
  const assign = slotAssignments(o);
  const m = [1, 0, 0, 1, 0, 0];
  const rows = [{ n: 0, m }, { slot: 'sideEyeCloseContainer_mc', m }, { slot: 'sideNoseContainer_mc', m, pm: m }, { slot: 'sideHairContainer_mc', m }];
  const got = rowsWithLines(rows, assign, (r) => r.n === 0).map((r) => r.slot || 'head');
  assert.deepEqual(got, ['head', ...SLOT_PARTS.lines.map(([, c]) => c), 'sideEyeCloseContainer_mc', 'sideNoseContainer_mc', 'sideHairContainer_mc']);
  const back = [{ n: 0, m }, { slot: 'backHairContainer_mc', m }];
  assert.equal(rowsWithLines(back, assign, (r) => r.n === 0), back);
  assert.equal(rowsWithLines(rows, slotAssignments({}), (r) => r.n === 0), rows);
});

test('a look keeps its lines and their depth; one saved before has none and is the same look as ever', () => {
  const cat = catalog();
  const f = normalizeVectorFields({ outfit: { lines: 'lines_lived' }, variant: { lines: 2 } }, cat);
  assert.deepEqual([f.outfit.lines, f.variant.lines], ['lines_lived', 2]);
  const look = resolveLook(f, cat);
  assert.equal(look.outfit.lines.colors.color_1.alpha, String(DEPTHS[2].alpha));
  assert.notEqual(lookKey(look), lookKey(resolveLook({ ...f, variant: {} }, cat)));
  assert.equal(resolveLook({}, cat).outfit.lines, undefined);
  assert.ok(!lookKey(resolveLook({}, cat)).includes('lines'));
  assert.equal(normalizeVectorFields({ outfit: { lines: 'lines_nobody_drew' } }, cat).outfit.lines, undefined);
  for (let i = 0; i < 40; i += 1) assert.equal(randomVectorFields(cat, Math.random, { glasses: true, bracelet: true }).outfit.lines, undefined);
});

// #1897: the lightest was still too strong, and every edge was a pen's.
test('the depths: the three a look may have saved keep their place and strength, and Faint is after them', () => {
  assert.deepEqual(DEPTHS.map((d) => [d.label, d.alpha]), [['Deep', 100], ['Medium', 72], ['Soft', 46], ['Faint', 28]]);
  const cat = catalog();
  const alphaOf = (c, i) => resolveLook({ outfit: { lines: 'lines_lived' }, variant: { lines: i } }, c).outfit.lines.colors.color_1.alpha;
  for (const item of cat.types.lines) assert.deepEqual(item.variants.map((v) => v.label), DEPTHS.map((d) => d.label));
  assert.deepEqual([0, 1, 2, 3].map((i) => alphaOf(cat, i)), ['100', '72', '46', '28']);
  assert.equal(normalizeVectorFields({ outfit: { lines: 'lines_lived' }, variant: { lines: 3 } }, cat).variant.lines, 3);
  // A game from before Faint keeps the number and draws its own lightest, Soft.
  const old = structuredClone(cat);
  for (const item of old.types.lines) item.variants.length = 3;
  assert.equal(normalizeVectorFields({ outfit: { lines: 'lines_lived' }, variant: { lines: 3 } }, old).variant.lines, 3);
  assert.equal(alphaOf(old, 3), '46');
});

test('every line fades at its edge: rings one inside the other, darker to the middle, none over another', () => {
  for (const l of LINES) {
    const strokes = Object.values(linesArticle(l).shapes).map((s) => s.p).filter((p) => p.length > 1);
    assert.ok(strokes.length, l.name);
    for (const p of strokes) {
      assert.ok(p.length >= 3 && p.every((q) => q.r === 'evenodd'), l.name);
      assert.ok(p.every((q, i) => !i || q.f[3] >= p[i - 1].f[3]) && p[0].f[3] < p.at(-1).f[3] / 3, `${l.name} ${p.map((q) => q.f[3])}`);
      // Each ring's hole is the next one's outline.
      for (let i = 0; i < p.length - 1; i += 1) assert.equal(p[i].d.slice(p[i].d.indexOf('Z') + 2), p[i + 1].d.slice(0, p[i + 1].d.indexOf('Z') + 1));
    }
    // A single flat shape is only ever a wide, very pale one.
    for (const s of Object.values(linesArticle(l).shapes)) if (s.p.length === 1) assert.ok(s.p[0].f[3] <= 0.1, l.name);
  }
});

test('they are part of the face, not of an outfit, and None takes them off', () => {
  assert.ok(LOOK_TYPES.includes('lines') && OPTIONAL_TYPES.includes('lines') && NONE_TYPES.includes('lines'));
  assert.ok(FACE_LOOK_TYPES.includes('lines') && !CLOTHING_TYPES.includes('lines'));
  assert.deepEqual([...CLOTHING_TYPES, ...FACE_LOOK_TYPES].sort(), [...LOOK_TYPES].sort());
});

test('the picker: another set keeps the depth, None forgets it, and every tile shows the same whole bare face', () => {
  const v = { outfit: { lines: 'lines_soft' }, variant: { lines: 2 } };
  assert.equal(pickPart(structuredClone(v), 'lines', 'lines_lived').variant.lines, 2);
  assert.equal(pickPart(structuredClone(v), 'lines', 'none').variant.lines, undefined);
  const tile = tileFields({ outfit: { hair: 'loopy_bun', hat: 'top_hat' } }, 'lines', 'lines_brow', 'none');
  assert.deepEqual([tile.outfit.hair, tile.outfit.hat], ['none', 'none']);
  assert.deepEqual(tileFrame([0, 0, 1, 1], null, 'lines'), tileFrame([-20, -50, 20, 0], null, 'lines'));
});
