/**
 * The Group Hall grand opening (Austin 2026-12-09): five halls on live (jobs 689, 691, 692, 694, 697)
 * were finished before the finish moment existed (bc3f485ebf7, game v0.100.0: the lot's party, the
 * members' "Your hall is built!" card with Go in now, the administrator's What next list). The first
 * time a member of the owning group stands on its lot street, the party plays once and the card shows,
 * exactly as a new finish does; remembered in that member's save. The data tells which halls: one
 * finished (its row's done) before v0.100.0 went live. Nothing is granted.
 *
 * Run: node --test tests/hall-grand-opening.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { LOT_PLACEMENT, setHallFeatures } from '../public/js/group-hall-lot.js?v=f40bc957';
import { HALL_MOMENT_LIVE, HALL_TEXT, cleanOpenings, grandOpeningDue } from '../public/js/group-hall-social.js?v=bbcfad70';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=f50dc6ce';
import { groupHallSocialFeature as social, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=c826300e';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const DOON = 'GLIF37ASJFE1AVQ';
const DAY = 24 * 3600 * 1000;
const OLD = HALL_MOMENT_LIVE - 3 * DAY; // finished before the moment went live (as 689-697 were)

describe('grandOpeningDue (pure)', () => {
  const row = { job: '697', group: { id: 5, name: 'Walk Club' }, doneAt: OLD };
  it('a member of the owning group, a hall finished before v0.100.0 went live, not seen yet', () => {
    assert.equal(grandOpeningDue(row, [{ id: 5 }], []), true);
    assert.equal(grandOpeningDue(row, [{ id: 9 }], []), false, 'not a member');
    assert.equal(grandOpeningDue(row, [{ id: 5 }], ['697']), false, 'seen');
    assert.equal(grandOpeningDue({ ...row, doneAt: HALL_MOMENT_LIVE + 1000 }, [{ id: 5 }], []), false, 'finished since: the real moment');
    assert.equal(grandOpeningDue({ ...row, doneAt: 0 }, [{ id: 5 }], []), false, 'not known yet');
  });
  it('the save keeps hall ids only, a bounded list', () => {
    assert.deepEqual(cleanOpenings(['697', 697, '', null, '<x>', '689']), ['697', '689']);
    assert.ok(cleanOpenings(Array.from({ length: 100 }, (_, i) => String(i))).length <= 40);
  });
});

describe('on the lot street (multiplayer): the grand opening once per member per hall', () => {
  let engine;
  let groups = [];
  let done = OLD;
  let nowAt = Date.now();
  const data = {};
  const toasts = [];
  const answers = [];
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const row = () => ({ phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 5, name: 'Walk Club' } } });
  const cards = () => globalThis.document.body.children.filter((c) => c?.attrs?.['data-hall-built'] === '697');
  const tick = () => { nowAt += 1500; streetJobsFeature.onTick(16, nowAt, engine); };
  async function arrive() {
    streetJobsFeature.onStreetClear(engine);
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    emit({ t: 'project_street', now: Date.now(), jobs: { 697: row() } });
    tick();
    tick();
  }

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(String(url).split('?')[0].replace(/^\//, ''))) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { 697: { at: done, option: '' } }, rest: {} })); return true; },
    };
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: DOON, street: { tsid: DOON }, player: { x: 500, y: 900 }, interactables: [], inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0, xp: 0 }, learnedSkills: [], unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: (key) => (key === LOT_PLACEMENT.key ? [{ x: 1400, y: 960 }] : []),
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'groupHallOwner') return streetJobsFeature.groupHallOwner(...args);
        if (hook === 'myGroupList') return groups;
        if (hook === 'myGroupIds') return groups.map((g) => g.id);
        if (hook === 'hallGrandOpening' || hook === 'hallBuilt') {
          const a = social[hook](...args);
          answers.push([hook, a]);
          return a;
        }
        return null;
      },
      register: (t) => t, unregister: (t) => t.sprite?.destroy?.(), travel() {}, say() {},
      setData: (k, v) => { data[k] = v; }, toast: (t) => toasts.push(t),
      award() { throw new Error('nothing is granted'); }, achievement() { throw new Error('nothing is granted'); }, grantAchievement() { throw new Error('nothing is granted'); },
      playSound() {}, prompt() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshPack() {}, save() {},
      visitedStreets: () => [DOON],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });

  beforeEach(() => {
    resetHallSocial();
    social.restore({});
    globalThis.document.body.children.length = 0;
    answers.length = 0;
    toasts.length = 0;
    delete data.streetJobLotParty;
    delete data.streetJobGrandOpening;
    done = OLD;
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it("a member's first visit: the lot's party and the members' card, once; nothing granted", async () => {
    groups = [{ id: 5, name: 'Walk Club', role: 'member' }];
    const pc = JSON.stringify(engine.pc);
    await arrive();
    assert.equal(cards().length, 1, 'the "Your hall is built!" card');
    assert.equal(cards()[0].children[0].textContent || cards()[0].children[0].children?.[0], HALL_TEXT.builtKicker);
    assert.ok(!cards()[0].all().some((e) => e.attrs?.['data-hall-next'] === ''), 'a member: no What next list');
    assert.ok(Number(data.streetJobLotParty) > 0, 'the party over the lot');
    assert.equal(data.streetJobGrandOpening, '697');
    assert.deepEqual(social.save(), { openings: ['697'] });
    assert.equal(JSON.stringify(engine.pc), pc, 'no currants, xp or anything else');
    // Standing on: no second one.
    delete data.streetJobLotParty;
    for (let i = 0; i < 4; i++) tick();
    assert.equal(cards().length, 1);
    assert.equal(data.streetJobLotParty, undefined);
    assert.equal(answers.filter(([, a]) => a === true).length, 1);
  });

  it('a reload or a second visit: never again', async () => {
    groups = [{ id: 5, name: 'Walk Club', role: 'member' }];
    await arrive();
    const kept = JSON.parse(JSON.stringify(social.save()));
    globalThis.document.body.children.length = 0;
    delete data.streetJobLotParty;
    resetHallSocial();
    social.restore(kept); // a reload
    await arrive();
    await arrive(); // and another visit
    assert.equal(cards().length, 0);
    assert.equal(data.streetJobLotParty, undefined);
  });

  it("the group's administrator gets the What next list", async () => {
    groups = [{ id: 5, name: 'Walk Club', role: 'admin' }];
    await arrive();
    assert.equal(cards().length, 1);
    assert.ok(cards()[0].all().some((e) => e.attrs?.['data-hall-next'] === ''), 'What next');
  });

  it('a non-member never sees it', async () => {
    groups = [{ id: 9, name: 'Other Club', role: 'admin' }];
    await arrive();
    await arrive();
    assert.equal(cards().length, 0);
    assert.equal(data.streetJobLotParty, undefined);
    assert.deepEqual(social.save(), { openings: [] });
  });

  it('a hall finished after this sees only the normal moment', async () => {
    groups = [{ id: 5, name: 'Walk Club', role: 'member' }];
    done = Date.now();
    await arrive();
    assert.equal(cards().length, 0, 'no grand opening for a hall finished since v0.100.0');
    emit({ t: 'project_built', now: Date.now(), job: '697', at: Date.now(), hall: { group: { id: 5, name: 'Walk Club' } } });
    assert.equal(cards().length, 1, 'the real moment');
    assert.deepEqual(social.save(), { openings: ['697'] }, 'marked seen there too');
    globalThis.document.body.children.length = 0;
    done = OLD; // even a row that reads old later: seen
    await arrive();
    assert.equal(cards().length, 0);
  });
});

describe('the grand opening is a surprise (Austin 2026-12-09)', () => {
  it('no release notes, What\'s new or restoration history name it: tools/release/held-back.json keeps its subject out', async () => {
    const { forNotes, heldBack } = await import('../tools/release/notes.mjs');
    const subject = '📦 NEW: Group Halls built before the finish moment get a grand opening';
    assert.equal(heldBack(subject), true);
    assert.equal(forNotes({ subject }), false);
    for (const f of ['public/play/whats-new-all.json', 'public/restoration/data.json']) {
      assert.doesNotMatch(readFileSync(join(import.meta.dirname, '..', f), 'utf8'), /grand opening/i, f);
    }
  });
});
