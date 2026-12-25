/**
 * Call #4: per-player contribution cap per phase on community street projects, relaxing after 12h.
 * Tests pure cap parsing/formatting in js/street-jobs-mp.js and board stepper clamping + hints in
 * js/features/street-jobs-feature.js.
 * Run: node --test tests/street-jobs-cap.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  capLiftWaitText,
  reqCapHint,
  reqCapInfo,
  rowFromServer,
} from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { REFRESH_MS, projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=ce75e52d';
import { createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');

describe('Call #4: cap metadata and helpers (js/street-jobs-mp.js)', () => {
  const NOW = 1_700_000_000_000;

  it('rowFromServer parses cap, capLeft (including 0) and capLiftsAt on the page clock', () => {
    const row = rowFromServer(
      {
        phase: 0,
        got: { r133: 3, r136: 60 },
        cap: { r133: 3, r136: 100, r138: 2 },
        capLeft: { r133: 0, r136: 40, r138: 2 },
        capLiftsAt: NOW + 12 * 3_600_000 + 2000,
      },
      2000,
    );
    assert.deepEqual(row.cap, { r133: 3, r136: 100, r138: 2 });
    assert.deepEqual(row.capLeft, { r133: 0, r136: 40, r138: 2 });
    assert.equal(row.capLiftsAt, NOW + 12 * 3_600_000);

    // Rows without cap omit cap fields cleanly.
    const uncapped = rowFromServer({ phase: 0, got: { r133: 1 } });
    assert.equal(uncapped.cap, undefined);
    assert.equal(uncapped.capLeft, undefined);
    assert.equal(uncapped.capLiftsAt, undefined);
  });

  it('reqCapInfo returns active cap info and drops it once capLiftsAt passes', () => {
    const liftsAt = NOW + 12 * 3_600_000;
    const row = rowFromServer({
      cap: { r133: 3, r136: 100 },
      capLeft: { r133: 0, r136: 40 },
      capLiftsAt: liftsAt,
    });
    assert.deepEqual(reqCapInfo(row, 'r133', NOW), { cap: 3, capLeft: 0, capLiftsAt: liftsAt });
    assert.deepEqual(reqCapInfo(row, 'r136', NOW), { cap: 100, capLeft: 40, capLiftsAt: liftsAt });
    assert.equal(reqCapInfo(row, 'r999', NOW), null);

    // Before lift: still active. At/after lift: relaxed to null.
    assert.ok(reqCapInfo(row, 'r133', liftsAt - 1000));
    assert.equal(reqCapInfo(row, 'r133', liftsAt), null);
    assert.equal(reqCapInfo(row, 'r133', liftsAt + 60_000), null);

    // Unstarted phase (capLiftsAt === 0): still active until first contribution starts the 12h clock.
    const fresh = rowFromServer({ cap: { r133: 3 }, capLeft: { r133: 3 } });
    assert.deepEqual(reqCapInfo(fresh, 'r133', NOW), { cap: 3, capLeft: 3, capLiftsAt: 0 });
  });

  it('reqCapHint and capLiftWaitText produce clear friendly text without em-dashes or en-dashes', () => {
    assert.equal(capLiftWaitText(NOW + 12 * 3_600_000, NOW), '12 hours');
    assert.equal(capLiftWaitText(NOW + 3_600_000, NOW), '1 hour');
    assert.equal(capLiftWaitText(NOW + 45 * 60_000, NOW), '45 minutes');
    assert.equal(capLiftWaitText(NOW + 30_000, NOW), '1 minute');

    const remaining = reqCapHint({ cap: 100, capLeft: 40, capLiftsAt: NOW + 6 * 3_600_000 }, NOW);
    assert.equal(remaining, 'Your share this phase: 40 of 100 left.');
    assert.doesNotMatch(remaining, /[–—]/);

    const full = reqCapHint({ cap: 3, capLeft: 0, capLiftsAt: NOW + 11 * 3_600_000 + 30 * 60_000 }, NOW);
    assert.equal(full, 'You have reached your share for this phase so others can join in. Limit lifts in 12 hours.');
    assert.doesNotMatch(full, /[–—]/);

    const fullMins = reqCapHint({ cap: 3, capLeft: 0, capLiftsAt: NOW + 12 * 60_000 }, NOW);
    assert.equal(fullMins, 'You have reached your share for this phase so others can join in. Limit lifts in 12 minutes.');
    assert.doesNotMatch(fullMins, /[–—]/);
  });
});

describe('Call #4: board UI clamps donation stepper and renders friendly cap hints', () => {
  const JOB_ID = '62'; // Build Lowland Slough on GLI57DI72HI153U
  const BOARD_STREET = 'GLI57DI72HI153U';
  let engine;
  let client;
  const saved = {};

  function fakeClient() {
    const handlers = new Map();
    return {
      state: 'open',
      me: { id: 42, name: 'Ada' },
      sent: [],
      on(type, fn) {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type).add(fn);
        return () => handlers.get(type)?.delete(fn);
      },
      send(t, payload) {
        this.sent.push({ t, ...payload });
        return true;
      },
      msg(m) {
        for (const fn of handlers.get(`msg:${m.t}`) || []) fn(m);
      },
    };
  }

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const body = new FakeEl('body');
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new FakeEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new FakeEl('head'),
      body,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8')) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    client = fakeClient();
    engine = {
      mode: 'multiplayer',
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: BOARD_STREET,
      street: { tsid: BOARD_STREET },
      player: { x: 500, y: 800 },
      interactables: [],
      inv: { ginger: 50, cheese_very_very_stinky: 20 },
      pc: { level: 10, energy: 200, mood: 200, currants: 5000, xp: 0, imagination: 0 },
      learnedSkills: ['tinkering_3', 'light_green_thumb_3', 'mining_2'],
      unlockedAchievements: [],
      param: () => null,
      placement: () => [],
      toolState: createToolConditionState(),
      query: (name) => (name === 'realtimeClient' ? client : null),
      register: (t) => t,
      unregister() {},
      say() {},
      setData() {},
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      playSound() {},
      award() {},
      save() {},
      achievement() {},
      grantAchievement() {},
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('clamps stepper max to capLeft, shows remaining share, disables when capLeft is 0, and lifts after 12h', async () => {
    const now = Date.now();
    const liftsAt = now + 8 * 3_600_000;
    client.msg({
      t: 'project_street',
      street: BOARD_STREET,
      now,
      jobs: {
        [JOB_ID]: {
          phase: 0,
          got: { r133: 3, r136: 60 },
          held: {},
          mine: {},
          started: now - 4 * 3_600_000,
          ready: 0,
          done: 0,
          top: [],
          count: 1,
          // r133 (need 10): cap 3, capLeft 0 (full!).
          // r134 (need 5): cap 2, capLeft 2 (player has 20 cheese, stepper clamps max to 2).
          // r136 (need 400 currants): cap 100, capLeft 40 (player has 5000 currants, stepper clamps max to 40).
          cap: { r133: 3, r134: 2, r136: 100 },
          capLeft: { r133: 0, r134: 2, r136: 40 },
          capLiftsAt: liftsAt,
        },
      },
    });

    projectApi.open(engine, JOB_ID);
    const panelEl = globalThis.document.body.all().find((n) => n.id === 'street-job-panel');
    assert.ok(panelEl && !panelEl.hidden);

    const rowOf = (rid) => panelEl.all().find((n) => n.dataset?.sjReq === rid);

    // r133: capLeft === 0 -> Contribute disabled, cap hint explains limit lifts in 8 hours, no dashes.
    const r133 = rowOf('r133');
    const r133Cap = r133.all().find((n) => n.dataset?.sjCap === 'r133');
    assert.ok(r133Cap, 'r133 shows cap hint');
    assert.match(r133Cap.textContent, /reached your share.*Limit lifts in 8 hours\./);
    assert.doesNotMatch(r133Cap.textContent, /[–—]/);
    const r133Go = r133.all().find((n) => n.dataset?.sjAct === 'give');
    assert.equal(r133Go.getAttribute('aria-disabled'), 'true');

    // r134: capLeft === 2 (player has 20, step needs 5) -> stepper max clamped to 2!
    const r134 = rowOf('r134');
    const r134Input = r134.all().find((n) => n.tagName === 'INPUT');
    assert.equal(r134Input.getAttribute('max'), '2');
    const r134Cap = r134.all().find((n) => n.dataset?.sjCap === 'r134');
    assert.equal(r134Cap.textContent, 'Your share this phase: 2 of 2 left.');

    // r136: capLeft === 40 (player has 5000 currants, step needs 340) -> stepper max clamped to 40!
    const r136 = rowOf('r136');
    const r136Input = r136.all().find((n) => n.tagName === 'INPUT');
    assert.equal(r136Input.getAttribute('max'), '40');
    const r136Cap = r136.all().find((n) => n.dataset?.sjCap === 'r136');
    assert.equal(r136Cap.textContent, 'Your share this phase: 40 of 100 left.');

    // Once capLiftsAt has passed: stepper unclamps to full remaining need and cap hints disappear!
    client.msg({
      t: 'project_state',
      job: JOB_ID,
      now,
      row: {
        phase: 0,
        got: { r133: 3, r136: 60 },
        held: {},
        mine: {},
        started: now - 13 * 3_600_000,
        ready: 0,
        done: 0,
        top: [],
        count: 1,
        cap: { r133: 3, r134: 2, r136: 100 },
        capLeft: { r133: 0, r134: 2, r136: 40 },
        capLiftsAt: now - 1000, // already elapsed!
      },
    });
    // Wait past R59b's REFRESH_MS debounce so the panel redraws and no timer outlives the test.
    await new Promise((r) => setTimeout(r, REFRESH_MS + 30));
    const r133After = rowOf('r133');
    assert.equal(r133After.all().find((n) => n.dataset?.sjCap === 'r133'), undefined, 'cap hint disappears once lifted');
    const r133InputAfter = r133After.all().find((n) => n.tagName === 'INPUT');
    assert.equal(r133InputAfter.getAttribute('max'), '7', 'unclamped to full remaining 7 ginger');
  });
});
