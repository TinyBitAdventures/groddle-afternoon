/**
 * R59b (rook fight lag, 2026-12-01: a street project was being worked during the attack): each
 * project_state the server sends for a unit of work redrew the board, its bubbles and the panel,
 * and wrote the QA attributes, for every player's every unit. Now at most every REFRESH_MS (the
 * first at once, the last always); a built project and a new world still redraw at once.
 * Run: node --test tests/street-project-burst-r59b.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { REFRESH_MS, streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=93515549';
import { createToolConditionState } from '../public/js/tools.js?v=e147c237';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const catalog = JSON.parse(read('assets/content/street-jobs.json'));
const ecology = JSON.parse(read('assets/content/street-ecology.json')).streets;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// A street with a spirit offering one street project (as in street-job-giver.test.js).
const SPIRIT_STREET = Object.keys(catalog.byStreet).find((t) => {
  const ids = catalog.byStreet[t];
  const job = catalog.jobs[ids[0]];
  return ids.length === 1 && ecology[t]?.counts?.street_spirit > 0 && job?.kind === 'street' && job.phases.length > 1;
});
const SPIRIT_JOB = catalog.byStreet[SPIRIT_STREET][0];
// A street with no spirit in the archive whose only projects are street projects: the Job Board's.
const BARE_STREET = Object.keys(catalog.byStreet).find((t) => !(ecology[t]?.counts?.street_spirit > 0)
  && catalog.byStreet[t].length === 1 && catalog.jobs[catalog.byStreet[t][0]]?.kind === 'street');
const BARE_JOB = catalog.byStreet[BARE_STREET][0];
// The new street a project builds: closed until it is built (not one off the starter street, which stands).
const START = JSON.parse(read('assets/streets/index.json')).default;
const NEW_JOB = Object.keys(catalog.jobs).find((id) => {
  const j = catalog.jobs[id];
  return j.kind === 'street' && j.street && !j.builtFromStart && !j.connecting.includes(START);
});
const NEW_STREET = catalog.jobs[NEW_JOB].street;

describe('R59b: a busy street project redraws its board and panel a few times a second', () => {
  const saved = {};
  let engine;
  let data;
  let client;
  const spirit = { classId: 'street_spirit_groddle', label: 'Street Spirit', state: { vendorKey: 'groceries' }, sprite: null };

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI', 'groddleProjects']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) };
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
    data = {};
    spirit.sprite = new Display();
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: SPIRIT_STREET,
      street: { tsid: SPIRIT_STREET },
      player: { x: 500, y: 800 },
      interactables: [spirit],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      toolState: createToolConditionState(),
      param: () => null,
      placement: () => [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      register: (t) => t,
      unregister: (t) => t.sprite?.destroy?.({ children: true }),
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** A fresh login: the save loaded (no shared rows, the world unknown), then the street entered. */
  const login = async (tsid, here = []) => {
    streetJobsFeature.onStreetClear(engine);
    streetJobsFeature.restore({}, engine);
    for (const k of Object.keys(data)) delete data[k];
    engine.streetTsid = tsid;
    engine.street = { tsid };
    engine.interactables = here;
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(10);
  };
  const world = (m = {}) => client.msg({ t: 'project_world', now: Date.now(), built: {}, rest: {}, ...m });

  it('a burst of project_state (one per unit of work) draws the board once, then once more at the end', async () => {
    await login(BARE_STREET, []);
    world();
    let draws = 0;
    const setData = engine.setData;
    engine.setData = (k, v) => { if (k === 'streetJobBoard') draws += 1; setData(k, v); };
    try {
      const row = { phase: 0, mine: {}, given: {}, done: false };
      for (let i = 0; i < 20; i += 1) client.msg({ t: 'project_state', now: Date.now(), job: BARE_JOB, row });
      assert.ok(draws <= 1, `drawn ${draws} times for 20 messages at once`);
      await wait(REFRESH_MS + 60);
      assert.equal(draws, 2, 'and once after the burst, with the last state');
    } finally {
      engine.setData = setData;
    }
  });
});
