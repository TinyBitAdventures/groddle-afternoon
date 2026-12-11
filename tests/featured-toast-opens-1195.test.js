/**
 * Report #1195: a stand-in featured project is built (or its phase ends) while the featured one
 * waits between phases, and nothing else is open. The server features the waiting one again with
 * its "ready" still ahead (projects_featured.go refeature, case 1), and the toast said "The next
 * phase of X is open" without checking (featured-project.js featuredToast / FEATURED_TEXT.again).
 * Austin 2026-12-11: until the phase opens, say when it opens ("Phase 3 opens in 2 hours", the
 * game's own time words, hall-goals.js inWords), and say "open" only once it is.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURED_TEXT, featuredFromServer, featuredOpenedToast, featuredStatus, featuredToast } from '../public/js/featured-project.js?v=fa76f44a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOW = Date.UTC(2026, 11, 11, 18, 24);
const WAITING = { job: '558', label: 'Aippasi Massy', kind: 'street', ready: NOW + 30 * 60_000 };
const base = { t: 'project_featured', now: NOW, kind: 'street', hub: 'Rasana', phases: 4, perc: 0, percent: 25, since: NOW - 5000, by: 'auto' };
const standIn = featuredFromServer({ ...base, job: '377', label: 'Tumble Rd 1', phase: 3, back: WAITING }, 0);

describe('#1195: the featured project back while its next phase still waits', () => {
  it('the trace: not called open while it still waits 30 min', () => {
    const again = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 1, ready: WAITING.ready }, 0);
    assert.equal(featuredStatus(again, NOW), 'Phase 2 of 4 opens in 30 min', 'the panel knows it waits');
    const toast = featuredToast(standIn, again, NOW);
    assert.doesNotMatch(toast, /is open/, `toast while it still waits 30 min: "${toast}"`);
    assert.equal(toast, 'Phase 2 of Aippasi Massy opens in 30 minutes. It is the featured street project again.');
  });

  it('hours read as hours; an upgrade by its name', () => {
    const later = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 2, ready: NOW + 2 * 3600_000 }, 0);
    assert.equal(featuredToast(standIn, later, NOW), 'Phase 3 of Aippasi Massy opens in 2 hours. It is the featured street project again.');
    const up = featuredFromServer({ ...base, job: '558', kind: 'upgrade', label: 'Grand Mile', phase: 0, ready: NOW + 2 * 3600_000 }, 0);
    assert.match(featuredToast(standIn, up, NOW), /^Phase 1 of the upgrade of Grand Mile opens in 2 hours\./);
  });

  it('back at its ready time (open): "open", as before', () => {
    const open = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 1 }, 0);
    assert.equal(featuredToast(standIn, open, NOW), FEATURED_TEXT.again('Aippasi Massy'));
    const past = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 1, ready: NOW - 1000 }, 0);
    assert.match(featuredToast(standIn, past, NOW), /is open/);
  });

  it('other changes keep their words', () => {
    const fresh = featuredFromServer({ ...base, job: '900', label: 'Ex Lane', phase: 0, ready: NOW + 600_000 }, 0);
    assert.equal(featuredToast(standIn, fresh, NOW), FEATURED_TEXT.toast('Ex Lane'));
    assert.match(featuredToast(null, standIn, NOW), /waits for its next phase/);
  });

  it('once the wait is over, "open" is said for the same project only', () => {
    const told = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 1, ready: WAITING.ready }, 0);
    assert.equal(featuredOpenedToast(told, told, NOW), '', 'still waiting');
    assert.equal(featuredOpenedToast(told, told, WAITING.ready + 1), 'The next phase of Aippasi Massy is open.');
    const moved = featuredFromServer({ ...base, job: '558', label: 'Aippasi Massy', phase: 1, percent: 30 }, 0);
    assert.equal(featuredOpenedToast(told, moved, NOW), 'The next phase of Aippasi Massy is open.', 'a later message with no ready');
    const other = featuredFromServer({ ...base, job: '900', label: 'Ex Lane', phase: 0 }, 0);
    assert.equal(featuredOpenedToast(told, other, WAITING.ready + 1), '');
    assert.equal(featuredOpenedToast(null, told, WAITING.ready + 1), '');
  });

  it('wired: the feature says it from the redraw the wait\'s end brings', () => {
    const src = readFileSync(join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
    assert.match(src, /featuredToast\(prev, featured, now\)/);
    assert.match(src, /featuredWaitTold = prev\?\.back\?\.jobId === featured\.jobId && featuredWaitMins\(featured, now\) \? featured : null;/);
    assert.match(src, /const said = featuredOpenedToast\(featuredWaitTold, f, now\);/);
  });
});
