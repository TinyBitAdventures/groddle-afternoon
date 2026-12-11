/**
 * Report #242 (c0b2d7fba8): shared project work wears the tool each unit used. A work step that takes
 * either variant (hatchet or Class Axe) goes on with the second tool when the first breaks mid-run;
 * mpWorked charged every unit to the tool the run started with, so the broken Hatchet was "charged"
 * (nothing, it was broken) and the Class Axe never wore. Now mpTickWork keeps the unit's tool from
 * workCheck (work.unitTool) and mpWorked wears that one, as solo applyWorkUnit does.
 *
 * A difference from Glitch, kept as it is: items/include/jobs.js 388-392 stopped the run when no tool of
 * the class it started with still worked; our per-unit workCheck goes on with any variant the step
 * accepts.
 *
 * Runs the real feature (board, Work button, work loop) on a fake page, online against a fake client.
 * Run: node --test tests/project-tool-wear-242.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=832bf502';
import { soloNeed } from '../public/js/street-jobs.js?v=69601e19';
import { createToolConditionState, toolCopies } from '../public/js/tools.js?v=a4443966';
import { soloTerms } from '../public/js/street-jobs-solo.js?v=fcc6da7e';
import { FakeEl, fakePixi, Display } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const JOB = '62'; // Build Lowland Slough: one phase, a Hatchet work step
const BOARD_STREET = catalog.jobs[JOB].connecting[0];
const CLS = catalog.jobs[JOB].phases[0].classTsid;
const REQS = catalog.classes[CLS].requirements;
const WORK = REQS.find((r) => r.type === 'work' && r.classId === 'hatchet');
const NEED = soloNeed(WORK.num);
const UNIT_MS = 1500;

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('#242 shared project work wears the tool each unit used', () => {
  const saved = {};
  let engine;
  let client;
  let body;

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'groddleProjects', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8')) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    const listeners = new Map();
    client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      sent: [],
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
      send(t, payload = {}) { client.sent.push({ t, ...payload }); return true; },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: BOARD_STREET,
      street: { tsid: BOARD_STREET },
      player: { x: 500, y: 800 },
      // A Hatchet one unit from breaking, and a new Class Axe.
      inv: { hatchet: 1, class_axe: 1 },
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      toolState: createToolConditionState({ condition: { hatchet: { copies: [WORK.wear] } } }),
      param: () => null,
      placement: () => [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      register: (t) => t,
      say() {},
      setData() {},
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [BOARD_STREET],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    const cat = projectApi.catalog();
    const far = cat.jobs[JOB];
    delete far.hops;
    far.solo = soloTerms(null);
    // The step takes either variant, as the catalog's hatchet-or-Class-Axe steps do (classIds).
    cat.classes[CLS].requirements.find((r) => r.id === WORK.id).classIds = ['hatchet', 'class_axe'];
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const workButton = () => {
    body.all().find((n) => n.dataset?.sjQtyMax === 'work' && !n.disabled)?.fire('click');
    return body.all().find((n) => n.dataset?.sjAct === 'work' && !n.disabled);
  };
  const left = (cls) => toolCopies(engine.toolState, cls)[0];

  it('the first tool breaks mid-run and the wear lands on the second', async () => {
    const got = {};
    for (const r of REQS) if (Number(r.group) < Number(WORK.group)) got[r.id] = soloNeed(r.num);
    got[WORK.id] = 0;
    const row = { phase: 0, got, held: {}, mine: {}, started: Date.now() - 60_000, ready: 0, done: 0, top: [], count: 1 };
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    client.msg({ t: 'project_world', now: Date.now(), built: {}, rest: {} });
    client.msg({ t: 'project_street', street: BOARD_STREET, now: Date.now(), jobs: { [JOB]: row } });
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    assert.ok(streetJobsFeature._state().board, 'the board stands on the street');
    projectApi.open(engine, JOB);
    workButton().fire('click');
    const work = streetJobsFeature._state().work;
    assert.ok(work?.mp, 'shared work');
    assert.equal(work.tool, 'hatchet', 'the run starts with the Hatchet');
    const axeFull = left('class_axe').remaining;
    const t0 = Date.now();
    const units = () => client.sent.filter((m) => m.t === 'project_work');
    for (let i = 1; i <= 3; i += 1) {
      streetJobsFeature.onTick(16, t0 + i * UNIT_MS + 5, engine);
      assert.equal(units().length, i, `unit ${i} sent`);
      client.msg({ t: 'project_worked', job: units().at(-1).job, req: WORK.id, cost: WORK.baseCost, left: NEED - i });
      if (i === 1) {
        assert.equal(left('hatchet').broken, true, 'unit 1 broke the Hatchet');
        assert.equal(left('class_axe').remaining, axeFull, 'the Class Axe untouched so far');
      } else {
        assert.equal(streetJobsFeature._state().work?.unitTool, 'class_axe', `unit ${i} used the Class Axe`);
        assert.equal(left('class_axe').remaining, axeFull - (i - 1) * WORK.wear, `unit ${i} wore the Class Axe`);
      }
    }
    assert.ok(streetJobsFeature._state().work, 'the run goes on with the second tool');
    streetJobsFeature.onStreetClear(engine);
  });
});
