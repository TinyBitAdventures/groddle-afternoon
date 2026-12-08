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
  const { HALL_LAST_CALL_MS, lotClaimView } = await import('../public/js/street-jobs-mp.js?v=a8fd4cf5');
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

describe('#5 the claim window: what you get, the clock, phase 2 and the skills', async () => {
  const { HALL_CLAIM_TEXT, hallPhaseAsks, hallWorkSkills, mergeHalls } = await import('../public/js/street-jobs-mp.js?v=a8fd4cf5');
  const { normalizeStreetJobState, phaseRequirements } = await import('../public/js/street-jobs.js?v=e1a110d6');
  const catalog = JSON.parse(src('assets/content/street-jobs.json'));
  mergeHalls(catalog);
  const state = normalizeStreetJobState({ initialized: true });
  const phases = catalog.jobs['694'].phases.length;
  it('lists each tool-work skill once, with its tools and phase (Addingfoot Trip asks Mining IV in phase 1)', () => {
    const needs = hallWorkSkills((i) => phaseRequirements(state, catalog, '694', i), phases);
    const mining = needs.find((n) => n.skill === 'mining_4');
    assert.ok(mining, needs.map((n) => n.skill).join(', '));
    assert.equal(mining.phase, 1);
    assert.ok(mining.tools.length >= 1);
    assert.equal(new Set(needs.map((n) => n.skill)).size, needs.length, 'once each');
    assert.ok(needs.some((n) => n.phase === 2), 'phase 2 kitchen tools too');
  });
  it('says what phase 2 asks before the claim, and that only phase 1 has a clock', () => {
    const asks = hallPhaseAsks(phaseRequirements(state, catalog, '694', 1));
    assert.ok(asks.items.length >= 5 && asks.tools.length >= 5, JSON.stringify(asks));
    assert.match(HALL_CLAIM_TEXT.clock(180, 2), /^Phase 1 must be finished within 3 hours of the claim, or everything put in is lost\. The phases after it have no clock\.$/);
    assert.match(HALL_CLAIM_TEXT.get, /Community Machine Room/);
  });
  it('the window drops the street projects\' amounts note for a hall', () => {
    const feature = src('js/features/street-jobs-feature.js');
    assert.match(feature, /else if \(unclaimed\) statusLine\.textContent = job\.kind === 'hall' \? '' : MP_TEXT\.note;/);
    assert.match(feature, /HALL_CLAIM_TEXT\.nobody\(chosen\?\.name/);
  });
});
