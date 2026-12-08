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

describe('#9 and #6 the lot while a group builds its hall', async () => {
  const { HALL_LAST_CALL_MS, lotClaimView } = await import('../public/js/street-jobs-mp.js?v=a89c5802');
  const base = { kind: 'progress', main: ['6.3%', 'of phase 1'], alt: 'Project available', percent: 0.063, clickable: true, featured: false, key: 'x' };
  const hall = (until) => ({ claimed: true, owned: false, until, group: { id: 5, name: 'Walk Club' } });
  it('names the group and the whole build\'s share in the bubble', () => {
    const v = lotClaimView(base, hall(Date.now() + 2 * 3600e3), 0.0315);
    assert.deepEqual(v.main, ['Being built by Walk Club: 3%']);
    assert.equal(v.alt, '', 'no "Project available" flip while it is claimed');
    assert.notEqual(v.key, base.key);
  });
  it('counts down the claim in its last 30 minutes', () => {
    const now = Date.now();
    assert.deepEqual(lotClaimView(base, hall(now + 12 * 60e3 - 1), 0.5, now).main, ['Being built by Walk Club: 50%', '12 minutes left!']);
    assert.equal(lotClaimView(base, hall(now + HALL_LAST_CALL_MS + 60e3), 0.5, now).main.length, 1);
  });
  it('leaves an unclaimed lot and a built one as they were', () => {
    assert.equal(lotClaimView(base, null, 0), base);
    assert.equal(lotClaimView(base, { ...hall(0), owned: true }, 1), base);
  });
  it('the lot\'s sign names the group while it builds', () => {
    const feature = src('js/features/street-jobs-feature.js');
    assert.match(feature, /HALL_TEXT\.buildingName\(hall\.group\.name\)/);
  });
});
