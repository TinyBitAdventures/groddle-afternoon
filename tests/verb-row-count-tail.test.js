/**
 * #2057 (Femke, phone 402x812): "Pour: Yellow Crumb Flower Seed (15)" is one line in the pack menu, and at
 * phone width the ellipsis cut it just before the count. A short bracket with a number at the end of a verb's
 * words is drawn apart (js/ui/verb-menu.js verbLabelMarkup) so the count always shows; the name before it
 * takes the ellipsis (style.css .vm-label-split). Rows built the same way: Pour (master-garden-feature),
 * Put in <bag> (n/m) (bags-feature), Feed (n/m) (animal-husbandry-feature), Unleash (n), Focusing (n).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { splitCountTail, verbLabelMarkup, verbRowInner } from '../public/js/ui/verb-menu.js?v=b15bc77b';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

test('a count at the end of a verb is split off', () => {
  assert.deepEqual(splitCountTail('Pour: Yellow Crumb Flower Seed (15)'), { name: 'Pour: Yellow Crumb Flower Seed', tail: '(15)' });
  assert.deepEqual(splitCountTail('Put in Toolbox (3/16)'), { name: 'Put in Toolbox', tail: '(3/16)' });
  assert.deepEqual(splitCountTail('Feed (0/1)'), { name: 'Feed', tail: '(0/1)' });
  assert.deepEqual(splitCountTail('Remove Stock Bulb (1,000 currants)'), { name: 'Remove Stock Bulb', tail: '(1,000 currants)' });
});

test('words without a short numbered bracket at the end stay whole', () => {
  for (const label of ['Pour', 'Drop', 'Repair (unavailable)', 'Revive (3 of 5 have helped)', 'Letter Block (A)', '(15)', 'Pour (15) now', '', null]) {
    assert.equal(splitCountTail(label), null, String(label));
  }
});

test('the markup keeps the same words and escapes them', () => {
  const html = verbLabelMarkup('Pour: Yellow Crumb Flower Seed (15)');
  assert.match(html, /^<span class="vm-label vm-label-split"><span class="vm-label-name">Pour: Yellow Crumb Flower Seed<\/span> <span class="vm-label-tail">\(15\)<\/span><\/span>$/);
  assert.equal(text(html), 'Pour: Yellow Crumb Flower Seed (15)');
  assert.equal(verbLabelMarkup('Drop'), '<span class="vm-label">Drop</span>');
  assert.doesNotMatch(verbLabelMarkup('<b>x</b> (2)'), /<b>/);
  const row = verbRowInner({ key: '2', label: 'Pour: Gandlevery Seed (15)', tip: 'x' });
  assert.match(row, /vm-label-tail">\(15\)</);
  assert.match(row, /^<span class="vm-key kcap"/);
});

test('the count never shrinks; the name takes the ellipsis', () => {
  assert.match(css, /\.vm-label-split > \.vm-label-tail \{ flex: none; white-space: nowrap; \}/);
  assert.match(css, /\.vm-label-split > \.vm-label-name \{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  assert.match(css, /\.vm-label\.vm-label-split \{ display: flex;/);
});
