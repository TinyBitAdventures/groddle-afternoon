/**
 * What a closed street tells you to do about it (the Map, a teleport, a summon, a signpost). Most
 * streets still being built have their project board on a street that is still being built too, so
 * the words name a project you can work on now and the open street its board is on.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { closedRoadText, closedStreets, firstBuilds, initializeStreetJobs, normalizeStreetJobState, roadClosure } from '../public/js/street-jobs.js?fresh=first-build';
import { reachableStreets, streetGraph } from '../public/js/street-graph.js?fresh=first-build';
import { SUBWAY_STREETS } from '../public/js/open-roads.js?fresh=first-build';
import { TELEPORTERS } from '../public/js/hidden-floors.js?fresh=first-build';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const catalog = json('public/assets/content/street-jobs.json');
const roads = json('public/assets/content/signpost-graph.json');
const index = json('public/assets/streets/index.json');
const START = index.default;
const opts = { exemptFrom: [START] };
const g = (t) => String(t).replace(/^L/, 'G');
const label = (t) => index.streets[t]?.label || t;
const projects = Object.entries(catalog.jobs).filter(([, job]) => job.kind === 'street');
const jobOf = (street) => projects.find(([, job]) => job.street === street);
const boardsOf = (street) => projects.filter(([, job]) => job.street === street).flatMap(([, job]) => job.connecting.map(g));
const DONE = () => ({ doneAt: 1, got: {}, mine: {}, hired: {}, phase: 0 });

/** The ways that are not roads: the teleporters, and with papers the subway. */
function waysFree(papers) {
  const free = {};
  for (const t of TELEPORTERS) (free[g(t.from)] ||= []).push(g(t.to));
  if (papers) for (const a of SUBWAY_STREETS) (free[a] ||= []).push(...SUBWAY_STREETS.filter((b) => b !== a));
  return free;
}

/** A world with about `part` of its projects done, the same ones every run. */
function world(part) {
  const state = normalizeStreetJobState({});
  initializeStreetJobs(state, [START]);
  let seed = 7;
  for (const [id] of projects) {
    seed = (seed * 16807) % 2147483647;
    if (seed / 2147483647 < part) state.jobs[id] = DONE();
  }
  return state;
}
const firstOf = (state, papers = true) => firstBuilds(state, catalog, roads, { starts: [START], free: waysFree(papers), opts });
const say = (state, street, extra = {}) => closedRoadText(state, catalog, roadClosure(state, catalog, street, [street], opts), { label, opts, via: 'map', ...extra });

describe('a closed street names a project you can work on now', () => {
  for (const [name, part] of [['a new world', 0], ['a half built one', 0.5], ['a mostly built one', 0.9]]) {
    for (const papers of [false, true]) {
      it(`${name}, ${papers ? 'with' : 'without'} papers: the board is always on an open street you can walk to`, () => {
        const state = world(part);
        const closed = closedStreets(state, catalog, opts);
        const walk = reachableStreets(streetGraph(roads, { closed }), { starts: [START], free: waysFree(papers), keyed: 'held' });
        const next = firstOf(state, papers);
        assert.ok(next.size > 0);
        const names = new Set(closed.map((t) => label(t)));
        for (const street of closed) {
          const project = next.get(street);
          const text = say(state, street, { next });
          if (!project) {
            assert.equal(text, "Still under construction. You can't reach its project board yet.");
            continue;
          }
          assert.ok(closed.includes(project.street), `${label(project.street)} is still to build`);
          assert.ok(boardsOf(project.street).includes(project.board), `${label(project.board)} has its board`);
          assert.ok(walk.has(project.board) && !closed.includes(project.board), `${label(project.board)} is open to reach`);
          assert.ok(text.endsWith(` on ${label(project.board)}.`), text);
          assert.ok(!names.has(text.match(/ on (.+)\.$/)[1]), text);
          assert.doesNotMatch(text, /[–—]|undefined/);
        }
        // In a brand new world two streets' boards are behind roads nothing opens yet.
        if (papers || part >= 0.5) assert.ok(closed.length - next.size <= (part ? 0 : 2), 'nothing else is out of reach');
      });
    }
  }

  it('doing what it says, one project after another, builds the street', () => {
    const state = world(0);
    const far = closedStreets(state, catalog, opts).filter((t) => firstOf(state).get(t)?.street !== t).slice(0, 200).filter((_, i) => i % 100 === 0);
    for (const street of far) {
      const s = structuredClone(state);
      let steps = 0;
      for (;;) {
        const project = firstOf(s).get(street);
        assert.ok(project, `${label(street)} after ${steps}`);
        s.jobs[jobOf(project.street)[0]] = DONE();
        steps += 1;
        if (project.street === street) break;
        assert.ok(steps < 700);
      }
      assert.ok(steps > 1);
    }
  });
});

describe('the words', () => {
  const state = world(0);
  const next = firstOf(state);
  const near = [...next].find(([street, p]) => p.street === street)[0];
  const far = [...next].find(([street, p]) => p.street !== street)[0];

  it('its own board open: help build it there', () => {
    const board = label(next.get(near).board);
    assert.equal(say(state, near, { next }), `Still under construction. Help build it at the project board on ${board}.`);
    assert.equal(say(state, near, { next, via: 'signpost', here: next.get(near).board }), `The road to ${label(near)} is still under construction. Help build it at the project board here on ${board}, and the road opens when the project is done.`);
  });

  it('its board on a closed street: which street to start with, and where', () => {
    const { street, board } = next.get(far);
    const help = `Start with ${catalog.jobs[jobOf(street)[0]].label || label(street)}, at the project board on ${label(board)}.`;
    assert.equal(say(state, far, { next }), `Still under construction. ${help}`);
    assert.equal(say(state, far, { next, via: 'route' }), help);
    assert.match(say(state, far, { next, via: 'teleport' }), /so you can't teleport there yet\. Start with /);
  });

  it('nothing on the way can be built, or the roads are not loaded yet: no street is named', () => {
    assert.equal(say(state, far, { next: new Map() }), "Still under construction. You can't reach its project board yet.");
    assert.equal(say(state, far, { next: null }), 'Still under construction.');
    assert.equal(say(state, far, { next: null, via: 'route' }), '');
  });

  it('the first project resting after another: it says when, not to help now', () => {
    const now = 10 ** 12;
    const resting = world(0);
    const { board } = next.get(far);
    resting.streetDone[board] = now - 5 * 60_000;
    const text = say(resting, far, { next, now });
    assert.match(text, /just finished a project, so the one for .+ opens for help in about 25 minutes\.$/);
    assert.doesNotMatch(text, /Start with/);
  });

  it('the game hands the closed road the first builds (street-jobs-feature.js)', () => {
    const feature = read('public/js/features/street-jobs-feature.js');
    assert.equal(feature.match(/next: firstBuildsNow\(engine\)|const next = firstBuildsNow\(engine\);/g)?.length, 2);
  });
});
