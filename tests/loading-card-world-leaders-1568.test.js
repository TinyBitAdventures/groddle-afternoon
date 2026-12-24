// #1568 call 4 (Austin 2026-12-19, Explainer dec-19-afternoon-check, A): "Server sends the top 3 with
// the world list, so the card has them on every visit." On a first visit to an upgraded street the
// street's own row (project_street) has not arrived when the loading card asks, so the card showed
// only "Upgraded N ago". The world list (project_world, and project_built) now carries a finished
// upgrade's top 3 (groddle-afternoon-server projects.go upgradeLeaders: name and base cost only), kept
// on the row as `lead` (street-jobs-mp.js applyWorld) for upgradeLeadersOf. Glitch sent them with the
// loading info (GSJS locations/location.js 3201-3229). An old server without top: as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyWorld, leadFromServer, rowFromServer, upgradeLeadersOf } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { jobDivisor, normalizeStreetJobState, phaseClass } from '../public/js/street-jobs.js?v=3b80f664';
import { loadingCardDetails } from '../public/js/exploration.js?v=a3d4c57f';

const ROOT = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-jobs.json'));
const JOB = '50'; // Upgrade Middle Arbor To Level 3
const job = catalog.jobs[JOB];
const now = Date.UTC(2026, 11, 19, 9, 0);
const at = now - (41 * 24 + 7) * 3_600_000;
const top = [{ name: 'Ada', cost: 260 }, { name: 'Bo', cost: 205 }, { name: 'Cy', cost: 120 }];

/** streetProjectInfo's path (street-jobs-feature.js upgradeLeaders), online. */
function card(state) {
  const row = state.jobs[JOB];
  const def = phaseClass(catalog, JOB, job.phases.length - 1)?.def;
  const leaders = upgradeLeadersOf(row, job, def, jobDivisor(job), { shared: true, playerLabel: 'Viewer' });
  return { leaders, html: loadingCardDetails({ upgradedAt: row.doneAt, leaders, now }).upgradeHtml };
}

test('the world list alone (a first visit) names the upgrade\'s top 3, with shares', () => {
  assert.equal(job.kind, 'upgrade');
  const state = normalizeStreetJobState({ initialized: true });
  applyWorld(state, catalog, { built: { [JOB]: { at, option: '', top } } }, 0);
  const { leaders, html } = card(state);
  assert.deepEqual(leaders.map((l) => l.name), ['Ada', 'Bo', 'Cy']);
  assert.ok(leaders.every((l) => l.contributions > 0 && l.contributions <= 100));
  assert.ok(leaders[0].contributions > leaders[1].contributions && leaders[1].contributions > leaders[2].contributions);
  assert.match(html, /^<b>Upgraded 41 days 7 hours ago\.<\/b> Led by:<br>/);
  assert.match(html, /<b>Ada<\/b>&nbsp;&nbsp;&nbsp;[\d.]+%.*<b>Bo<\/b>.*<b>Cy<\/b>/);
  assert.doesNotMatch(html, /Viewer/);
});

test('an old server (no top): the card falls back to the time alone, as before', () => {
  const state = normalizeStreetJobState({ initialized: true });
  applyWorld(state, catalog, { built: { [JOB]: { at, option: '' } } }, 0);
  const { leaders, html } = card(state);
  assert.deepEqual(leaders, []);
  assert.equal(html, '<b>Upgraded 41 days 7 hours ago.</b>');
});

test('project_built carries them too, and the street\'s own row wins once it comes', () => {
  const state = normalizeStreetJobState({ initialized: true });
  applyWorld(state, catalog, { built: { [JOB]: { at, option: '', top } } }, 0);
  // project_street: the full row (its own top, ids and all) replaces the world list's.
  state.jobs[JOB] = rowFromServer({ done: at, top: [{ id: 9, name: 'Di', cost: 9000 }], count: 1 }, 0);
  assert.deepEqual(card(state).leaders.map((l) => l.name), ['Di']);
  // A later sync's world list keeps the row's own top first.
  applyWorld(state, catalog, { built: { [JOB]: { at, option: '', top } } }, 0);
  assert.deepEqual(card(state).leaders.map((l) => l.name), ['Di']);
  // The feature passes project_built's top through applyWorld.
  assert.match(read('public/js/features/street-jobs-feature.js'), /applyWorld\(state, catalog, \{ built: \{ \[jobId\]: \{ at: msg\.at, option: msg\.option, top: msg\.top \} \}, rest: msg\.rest \}, offset\)/);
});

test('leadFromServer keeps names and counts only, at most 3, and drops bad rows', () => {
  const lead = leadFromServer([
    { name: 'Ada', cost: 50, id: 7, email: 'x@example.com' },
    { name: '', cost: 40 },
    { name: 'Bo', cost: 0 },
    { cost: 30 },
    { name: 'C'.repeat(80), cost: 20 },
    { name: 'Di', cost: 10 },
    { name: 'Ed', cost: 5 },
  ]);
  assert.deepEqual(lead, [{ name: 'Ada', cost: 50 }, { name: 'C'.repeat(40), cost: 20 }, { name: 'Di', cost: 10 }]);
  assert.deepEqual(leadFromServer(undefined), []);
  assert.deepEqual(leadFromServer('nope'), []);
});

test('a hostile name from the world list is escaped on the card', () => {
  const state = normalizeStreetJobState({ initialized: true });
  applyWorld(state, catalog, { built: { [JOB]: { at, option: '', top: [{ name: '<img src=x onerror=1>', cost: 10 }] } } }, 0);
  const { html } = card(state);
  assert.match(html, /<b>&lt;img src=x onerror=1&gt;<\/b>/);
  assert.doesNotMatch(html, /<img/);
});
