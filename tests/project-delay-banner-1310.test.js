/**
 * #1310 (Groddle Calls Dec 14 B, Call #4, Option A):
 * 1. When a project board is in a phase delay or street cooldown (e.g. the 10-minute wait between
 *    Gregarious Towers phases), show a prominent banner at the top of the board dialog so players
 *    can preview what the next phase needs without mistaking the missing Contribute buttons for a
 *    bug, and give every delayed requirement row a clear tap/click reason.
 * 2. Multi-phase `upgrade` completion cards include G1109's overall share across phases, like
 *    `street` projects do.
 * Run: node --test tests/project-delay-banner-1310.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { askOffReason, phaseDelayNotice } from '../public/js/street-job-asks.js?v=f57a918e';
import { WHY_HOST, WHY_NOTE, WHY_ROW } from '../public/js/ui/why-off.js?v=98613a13';
import {
  TOWER_RESTORES,
  mergeTowerRestores,
  setTowerProjects,
} from '../public/js/apartment-tower-restore.js?v=f0ef2589';
import {
  phaseBaseCost,
  phaseRequirements,
  sharePercent,
} from '../public/js/street-jobs.js?v=3b80f664';
import { projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=773b91d2';
import { createToolConditionState } from '../public/js/tools.js?v=db30273a';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const baseCatalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('#1310 phaseDelayNotice and askOffReason', () => {
  const NOW = 1_700_000_000_000;

  it('builds a clear top banner and row-tap reason for phase delays and street cooldowns', () => {
    const delayed = phaseDelayNotice({ status: 'delayed', phase: 1, until: NOW + 10 * 60_000 }, { phaseCount: 3, now: NOW });
    assert.ok(delayed);
    assert.equal(delayed.title, 'Phase 2 opens in 10 minutes.');
    assert.match(delayed.detail, /The next phase is getting ready\./);
    assert.match(delayed.detail, /Preview what this phase will need below\./);
    assert.equal(delayed.short, 'opens in 10 minutes');
    assert.equal(delayed.reason, 'Phase 2 opens in 10 minutes. Contributions open then.');

    const withLead = phaseDelayNotice({ status: 'delayed', phase: 2, until: NOW + 45_000 }, { phaseCount: 4, delayText: 'Wait!!', now: NOW });
    assert.equal(withLead.title, 'Phase 3 opens in 1 minute.');
    assert.match(withLead.detail, /^Wait!! Preview what this phase will need below\./);
    assert.equal(withLead.short, 'opens in 1 minute');

    const cooldown = phaseDelayNotice({ status: 'cooldown', phase: 0, until: NOW + 2 * 60_000 }, { phaseCount: 1, now: NOW });
    assert.equal(cooldown.title, 'Next project opens in 2 minutes.');
    assert.match(cooldown.detail, /This street just finished a project\./);
    assert.equal(cooldown.reason, 'This street just finished a project. Contributions open in 2 minutes.');

    for (const notice of [delayed, withLead, cooldown]) {
      for (const text of Object.values(notice)) {
        assert.doesNotMatch(text, /[–—]/, `no dashes in copy: ${text}`);
        assert.doesNotMatch(text, /\bwe\b/i, `no "we" in copy: ${text}`);
      }
    }
  });

  it('returns null when the project is open, active, done or built', () => {
    for (const status of ['open', 'active', 'done', 'built']) {
      assert.equal(phaseDelayNotice({ status, phase: 0, until: 0 }, { phaseCount: 3, now: NOW }), null);
    }
  });

  it('askOffReason returns delayReason for delayed rows without breaking done or closed rows', () => {
    const req = { type: 'item', open: true, done: false, classId: 'board' };
    assert.equal(
      askOffReason(req, { open: false, have: 10, left: 5, delayReason: 'Phase 2 opens in 10 minutes. Contributions open then.' }),
      'Phase 2 opens in 10 minutes. Contributions open then.'
    );
    assert.equal(
      askOffReason({ ...req, open: false }, { open: false, have: 10, left: 5, delayReason: 'Phase 2 opens in 10 minutes. Contributions open then.' }),
      'Phase 2 opens in 10 minutes. Contributions open then.'
    );
    assert.equal(askOffReason({ ...req, done: true }, { open: false, delayReason: 'Phase 2 opens in 10 minutes. Contributions open then.' }), '');
    assert.equal(askOffReason(req, { open: false, have: 0, left: 2 }), '');
  });
});

describe('#1310 delayed board UI and multi-phase upgrade completion share', () => {
  const GREG = TOWER_RESTORES.gregarious;
  let engine;
  let client;
  const awards = [];
  const saved = {};

  function fakeClient() {
    const handlers = new Map();
    return {
      state: 'open',
      me: { id: 42, name: 'TestPlayer' },
      sent: [],
      on(type, fn) {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type).add(fn);
        return () => handlers.get(type)?.delete(fn);
      },
      send(t, payload) { this.sent.push({ t, ...payload }); return true; },
      msg(m) { for (const fn of handlers.get(`msg:${m.t}`) || []) fn(m); },
    };
  }

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    setTowerProjects(['gregarious']);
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
      mode: 'solo',
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: GREG.street,
      street: { tsid: GREG.street },
      player: { x: 500, y: 800 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 200, mood: 200, currants: 50000, xp: 0, imagination: 0 },
      learnedSkills: ['mining_1', 'tinkering_3', 'engineering_1'],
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
      award(card) { awards.push(card); },
      save() {},
      achievement() {},
      grantAchievement() {},
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('shows a prominent top delay banner and tap reasons on delayed Gregarious Towers rows, then unlocks when ready', () => {
    engine.mode = 'solo';
    streetJobsFeature.restore({}, engine);
    const { state } = streetJobsFeature._state();
    state.jobs[GREG.jobId] = {
      phase: 1,
      got: {},
      mine: { job_apt_tower_restore_1: 1000 },
      startedAt: Date.now() - 60_000,
      readyAt: Date.now() + 10 * 60_000,
    };

    projectApi.open(engine, GREG.jobId);
    const panelEl = globalThis.document.body.all().find((n) => n.id === 'street-job-panel');
    assert.ok(panelEl && !panelEl.hidden);

    const banner = panelEl.querySelector('[data-sj-delay]');
    assert.ok(banner && !banner.hidden, 'top delay banner is visible');
    const bannerText = banner.all().map((n) => n.textContent).filter(Boolean).join(' ');
    assert.match(bannerText, /Phase 2 opens in 10 minutes\./);
    assert.match(bannerText, /Preview what this phase will need below\./);
    // Banner sits at the top of the card, ahead of the description and requirement list.
    assert.ok(panelEl.innerHTML.indexOf('data-sj-delay') > 0, 'delay banner present in panel markup');
    assert.ok(panelEl.innerHTML.indexOf('data-sj-delay') < panelEl.innerHTML.indexOf('data-sj-desc'), 'delay banner appears above description');
    assert.ok(panelEl.innerHTML.indexOf('data-sj-delay') < panelEl.innerHTML.indexOf('data-sj-reqs'), 'delay banner appears above requirements');
    const reqList = panelEl.querySelector('[data-sj-reqs]');

    const rows = reqList.children;
    assert.ok(rows.length >= 5, 'phase 2 requirements are previewed');
    for (const li of rows) {
      assert.match(li.className, /\bis-delayed\b/, 'delayed row marked');
      assert.equal(li.getAttribute(WHY_HOST), '', 'row is a why-off host');
      assert.equal(li.getAttribute(WHY_ROW), 'Phase 2 opens in 10 minutes. Contributions open then.', 'row has clear tap/click reason');
      const note = li.all().find((n) => n.attrs && Object.hasOwn(n.attrs, WHY_NOTE));
      assert.ok(note, 'row has a live-region note for tap/click feedback');
      assert.equal(li.all().find((n) => n.dataset?.sjAct === 'give'), undefined, 'no active Contribute button while delayed');
      const rowText = li.all().map((n) => n.textContent).filter(Boolean).join(' ');
      assert.match(rowText, /opens in 10 minutes/, 'row metadata notes the wait');
    }

    // Once the phase delay expires, onTick refreshes the open panel: banner hides and Contribute buttons appear.
    state.jobs[GREG.jobId].readyAt = Date.now() - 1000;
    streetJobsFeature.onTick(16, Date.now(), engine);
    assert.equal(banner.hidden, true, 'delay banner hides once phase opens');
    assert.ok(reqList.all().some((n) => n.dataset?.sjAct === 'give'), 'Contribute buttons appear once open');
  });

  it('includes G1109 overall share across phases on multi-phase upgrade completion cards (online with and without server overall)', async () => {
    const cat = structuredClone(baseCatalog);
    mergeTowerRestores(cat, ['gregarious']);
    const job = cat.jobs[GREG.jobId];
    assert.equal(job.kind, 'upgrade');
    assert.equal(job.phases.length, 3);
    const [p0, p1, p2] = job.phases.map((p) => p.classTsid);

    engine.mode = 'multiplayer';
    engine.streetTsid = GREG.street;
    engine.street = { tsid: GREG.street };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    assert.ok(globalThis.groddleProjects, 'shared board active');

    const rewardMsg = (id, extra) => ({
      t: 'project_reward',
      id,
      job: GREG.jobId,
      phase: 2,
      cls: p2,
      final: true,
      share: 0,
      participation: 0,
      rewards: { xp: 4000, currants: 0, mood: 0, energy: 0, favor: [] },
      performance: { xp: 0, mood: 0, energy: 0, currants: 0, items: [], favor: [] },
      winner: false,
      top5: false,
      phases: 2,
      option: 'restored',
      readyAt: 0,
      count: 3,
      cost: 0,
      total: 100,
      finisher: false,
      shares: { [p0]: 100, [p1]: 50, [p2]: 0 },
      complete: true,
      ...extra,
    });

    // Server provides overall share explicitly.
    awards.length = 0;
    client.msg(rewardMsg('job-r-apt-1310-1', { overall: 48.9 }));
    await wait(5);
    let step0 = awards.at(-1)?.steps?.[0]?.text || '';
    assert.match(step0, /You did 48\.9% of the work overall\./);
    assert.match(step0, /Your contributions:/);
    assert.doesNotMatch(step0, /[–—]/);

    // Fallback when an older server omits overall: weighed by phaseBaseCost across all 3 phases.
    const c0 = phaseBaseCost(cat.classes[p0], 1);
    const c1 = phaseBaseCost(cat.classes[p1], 1);
    const c2 = phaseBaseCost(cat.classes[p2], 1);
    const expected = sharePercent((c0 + 0.5 * c1) / (c0 + c1 + c2));
    awards.length = 0;
    client.msg(rewardMsg('job-r-apt-1310-2', {}));
    await wait(5);
    step0 = awards.at(-1)?.steps?.[0]?.text || '';
    assert.match(step0, new RegExp(`You did ${String(expected).replace('.', '\\.')}% of the work overall\\.`));

    // Single-phase upgrade does not repeat an overall line.
    const [singleId, singleJob] = Object.entries(cat.jobs).find(([, j]) => j.kind === 'upgrade' && j.phases.length === 1);
    awards.length = 0;
    client.msg({
      ...rewardMsg('job-r-single-1310', {
        job: singleId,
        phase: 0,
        cls: singleJob.phases[0].classTsid,
        option: cat.upgrades[singleJob.street].options[0].id,
        shares: { [singleJob.phases[0].classTsid]: 100 },
        overall: 100,
      }),
    });
    await wait(5);
    step0 = awards.at(-1)?.steps?.[0]?.text || '';
    assert.doesNotMatch(step0, /of the work overall/);
  });

  it('includes G1109 overall share on solo multi-phase upgrade completion', () => {
    engine.mode = 'solo';
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    const { state, catalog } = streetJobsFeature._state();
    const job = catalog.jobs[GREG.jobId];
    const [p0, p1, p2] = job.phases.map((p) => p.classTsid);
    // Complete phases 0 and 1 already, and fill all of phase 2 so opening the board settles the final phase.
    const reqs2 = phaseRequirements({ jobs: { [GREG.jobId]: { phase: 2, got: {}, mine: {} } } }, catalog, GREG.jobId, 2);
    const got2 = Object.fromEntries(reqs2.map((r) => [r.id, r.need]));
    state.jobs[GREG.jobId] = {
      phase: 2,
      got: got2,
      mine: {
        [p0]: phaseBaseCost(catalog.classes[p0], job.soloDivisor || 1),
        [p1]: phaseBaseCost(catalog.classes[p1], job.soloDivisor || 1),
        [p2]: phaseBaseCost(catalog.classes[p2], job.soloDivisor || 1),
      },
      startedAt: Date.now() - 10_000,
    };
    awards.length = 0;
    projectApi.open(engine, GREG.jobId);
    const step0 = awards.at(-1)?.steps?.[0]?.text || '';
    assert.match(step0, /You did 100% of the work overall\./);
    assert.match(step0, /Your contributions:/);
  });
});
