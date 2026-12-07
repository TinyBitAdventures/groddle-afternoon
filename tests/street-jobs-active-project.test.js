// #962: the loading card said "Active project!" for Harbinger Heath while its board showed no
// project under way. street-jobs-feature.js streetProjectInfo counted any started, unfinished row
// (jobInProgress); the board's own status calls Somewhat Sump's job 61 built (a subway street, open
// for everyone, open-roads.js), and the server never finishes such a row once started.
// Glitch (location.js getLoadingInfo 3292-3294) counted started street and upgrade jobs that were
// not hidden or finished.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { jobStatus, normalizeStreetJobState, streetActiveProject } from '../public/js/street-jobs.js?v=9b10c32d';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const HEATH = 'GTJ102GGGJK1VDO';
const started = () => ({ phase: 0, got: { r1: 3 }, mine: {}, hired: {}, startedAt: Date.now() - 30 * 86_400_000, readyAt: 0, doneAt: 0, option: null });

for (const sharedWorld of [true, false]) {
  test(`#962 Harbinger Heath: a started project its board calls built is no active project (${sharedWorld ? 'online' : 'solo'})`, () => {
    const state = normalizeStreetJobState({});
    state.jobs['61'] = started();
    assert.equal(jobStatus(state, catalog, '61', Date.now(), { street: HEATH, sharedWorld }).status, 'built');
    assert.equal(streetActiveProject(state, catalog, HEATH, Date.now(), { sharedWorld }), false);
  });
}

test('#962 a project the board shows under way is an active project', () => {
  const [tsid, ids] = Object.entries(catalog.byStreet).find(([t, list]) => list.some((id) => {
    const s = normalizeStreetJobState({});
    s.jobs[id] = started();
    return jobStatus(s, catalog, id, Date.now(), { street: t }).status === 'active';
  }));
  const state = normalizeStreetJobState({});
  const none = streetActiveProject(state, catalog, tsid);
  assert.equal(none, false, 'nothing started');
  for (const id of ids) state.jobs[id] = started();
  assert.equal(streetActiveProject(state, catalog, tsid), true);
  // The L prefix the loading card may name.
  assert.equal(streetActiveProject(state, catalog, `L${tsid.slice(1)}`), true);
});

test('#962 the loading card asks the board, not jobInProgress', () => {
  const src = fs.readFileSync(path.join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
  const at = src.indexOf('streetProjectInfo(tsid)');
  const body = src.slice(at, src.indexOf('\n  },', at));
  assert.match(body, /streetActiveProject\(state, catalog, tsid, Date\.now\(\), opts\(\)\)/);
  assert.doesNotMatch(body, /jobInProgress/);
});
