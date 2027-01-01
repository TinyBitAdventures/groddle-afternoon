// I1404: the name and lifespan tag over each thing in Cultivate (js/home-life-tags.js; CultLifespanIndicator.as).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIFE_TAG, layoutLifeTags, lifePercent, lifeTagText } from '../public/js/home-life-tags.js?v=d7f81a23';

const homes = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
const tag = (x, over = {}) => ({ ...lifeTagText({ name: 'Metal Rock', left: 0.5 }), x, bottom: 500, selected: false, ...over });
const hits = (a, b) => a.mode !== 'none' && b.mode !== 'none' && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const noneOver = (rows) => rows.every((a, i) => rows.every((b, k) => k <= i || !hits(a, b)));

describe('I1404: what a tag says', () => {
  it('the original words, rounded up, and the low colour from 20% down', () => {
    assert.equal(lifeTagText({ name: 'Herb Garden', left: 0.17 }).line, '17% lifespan remaining');
    assert.equal(lifeTagText({ name: 'Herb Garden', left: 0.0005 }).line, '1% lifespan remaining');
    assert.deepEqual([0.07, 0.29, 0.57, 1].map(lifePercent), [7, 29, 57, 100], 'no stray float rounds 7% up to 8');
    assert.deepEqual([0.21, 0.2, 0.05].map((left) => lifeTagText({ name: 'x', left }).tone), ['life', 'low', 'low']);
  });
  it('a tree, a Tower and a worn out thing', () => {
    assert.equal(lifeTagText({ name: 'Bean Tree', left: 0.9, tree: true }).line, 'Lifespan: 1 tree');
    const tower = lifeTagText({ name: 'Tower', left: null });
    assert.deepEqual([tower.line, tower.short, tower.bar], ['', '', null], 'its name alone');
    assert.equal(lifeTagText({ name: 'x', depleted: true }).line, 'Worn out');
    const half = lifeTagText({ name: 'x', depleted: true, restored: 0.5 });
    assert.deepEqual([half.line, half.tone, half.bar], ['50% restored', 'restore', 0.5]);
  });
});

describe('I1404: no wall of tags', () => {
  it('roomy: every tag whole', () => {
    const rows = layoutLifeTags([0, 250, 500].map((x) => tag(x)));
    assert.ok(rows.every((r) => r.mode === 'full' && r.w === LIFE_TAG.width));
  });
  it('crowded: none lies over another, each still shows its number, the picked and the low ones first', () => {
    const tags = Array.from({ length: 12 }, (_, i) => tag(i * 60, i === 5 ? { selected: true } : i === 8 ? { tone: 'low' } : {}));
    const rows = layoutLifeTags(tags);
    assert.ok(noneOver(rows));
    assert.ok(rows.every((r) => r.mode !== 'none'));
    assert.equal(rows[5].mode, 'full');
    assert.ok(rows.some((r) => r.mode === 'short'));
  });
  it('two in one place step apart', () => {
    const rows = layoutLifeTags([tag(100), tag(100), tag(104)]);
    assert.ok(noneOver(rows));
  });
  it('a small screen: numbers only', () => {
    const rows = layoutLifeTags([tag(0), tag(300), { ...tag(600), ...lifeTagText({ name: 'Tower', left: null }) }], { small: true });
    assert.deepEqual(rows.map((r) => r.mode), ['short', 'short', 'none']);
  });
});

describe('I1404: in the yard', () => {
  it('only in Cultivate, put away while carrying, looked at twice a second at most, and left out of pictures', () => {
    const fn = homes.slice(homes.indexOf('function syncLifeTags('), homes.indexOf('function cultivationAt('));
    assert.match(fn, /if \(mode !== 'cultivate' \|\| placing \|\| !inYard\(\)\) return clearLifeTags\(\);/);
    assert.match(fn, /now - lifeTagsAt < 500/);
    assert.match(homes, /if \(mode === 'cultivate'\) syncLifeTags\(engine, now\);/);
    assert.match(homes, /scene\.markers, scene\.lifeTags,/);
  });
});
