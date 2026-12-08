/**
 * Group Halls UX fixes from the three-player walk before v0.100.0 (lane hallux, 2026-12-08). The walk's
 * findings are numbered as it numbered them; behaviour checks sit with each module's own tests where one
 * exists, and the checks of how things are drawn (CSS, which buttons a strip carries) are here.
 *
 * Run: node --test tests/hallux-halls-ux.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = (rel) => readFileSync(join(root, 'public', rel), 'utf8');

describe('#4 the group card\'s hall strip', () => {
  const extras = src('js/features/hall-extras-feature.js');
  it('spans the row under the name, with the window\'s own buttons, on desktop, phone and Classic', () => {
    assert.match(extras, /\.sw-row > \.hx-strip \{ grid-column: 2 \/ -1;/);
    assert.match(extras, /:root\.touch-phone \.sw-row > \.hx-strip \{ grid-column: 1 \/ -1; \}/);
    assert.match(extras, /:root\[data-ui="classic"\] \.sw-row > \.hx-strip \{ grid-column: 1 \/ -1;/);
    assert.match(extras, /b\.className = 'sw-btn is-quiet'/);
  });
  it('shows the hopper only once the group owns a hall', () => {
    assert.match(extras, /if \(group\.hall\) row\.append\(sw\(T\.hopper/);
  });
});
