/**
 * I469: "Tell me when it opens" on a street project's card, the Next stage needs list, and a cleanup you helped with
 * in the Projects panel. The server's half is groddle-afternoon-server project_bells_test.go.
 * Run: node --test tests/project-bells-i469.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BELLS_MAX, BELL_TEXT, bellRefusal, openedHtml, openedLine, ringBells, setBell } from '../public/js/project-bells.js?v=53c09a03';
import { TRACKED_KINDS, contributedJobs, projectEntry, projectList, shareLine } from '../public/js/projects-tracker.js?v=5abbdbf5';
import { bellRow, nextNeeds } from '../public/js/ui/project-bell.js?v=c2f5016f';
import { needRow, projectCard } from '../public/js/ui/projects-sheet.js?v=39d11533';
import { normalizeStreetJobState, phaseRequirements } from '../public/js/street-jobs.js?v=3b80f664';
import { mergeHalls } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { UPKEEP_IDS, mergeUpkeep } from '../public/js/upkeep.js?v=3b531a5b';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const fresh = () => JSON.parse(read('public/assets/content/street-jobs.json'));
const catalog = fresh();
const NOW = Date.UTC(2026, 11, 24, 15);
const MIN = 60_000;
const TUMBLE = '377'; // Build Tumble Rd 1 (Choru): four phases
const ONE = '351'; // Build Empty Via 5: one phase
const row = (o = {}) => ({ phase: 0, got: {}, mine: {}, hired: {}, startedAt: NOW - MIN, readyAt: 0, doneAt: 0, option: null, ...o });
const mine = (cls) => ({ [cls]: 30 });
const first = (id, c = catalog) => c.jobs[id].phases[0].classTsid;
const entry = (state, id = TUMBLE, c = catalog) => projectEntry(state, c, id, state.jobs[id] || null, { now: NOW, labels: {}, ctx: { inv: {}, learned: [] } });

class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.dataset = {}; this.style = {}; this.on = {}; this.own = ''; this.className = ''; this.hidden = false; }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = v; }
  setAttribute(k, v) { this.attrs[k] = v; if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(.)/g, (_, c) => c.toUpperCase())] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = n; }
  querySelector() { return null; }
  addEventListener(t, fn) { this.on[t] = fn; }
  get childElementCount() { return this.children.length; }
  set textContent(t) { this.own = String(t); this.children = []; }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); }
  all(fn) { return [this, ...this.children.flatMap((c) => (c.all ? c.all(fn) : []))].filter(fn); }
}
const doc = { createElement: (t) => new El(t), createTextNode: (t) => ({ textContent: String(t) }) };

describe('I469: the switch', () => {
  it('starts off, is there only where something opens later, and helping does not turn it on', () => {
    const state = normalizeStreetJobState({ jobs: { [TUMBLE]: row({ mine: mine(first(TUMBLE)) }), [ONE]: row({ mine: mine(first(ONE)) }) } });
    assert.equal(state.bells, undefined, 'a save without any keeps its shape');
    assert.equal(entry(state).later, true);
    assert.equal(entry(state, ONE).later, false, 'a one phase project has nothing that opens later');
    state.jobs[TUMBLE].phase = 3;
    assert.equal(entry(state).later, false, 'nor has the last phase');
    state.jobs[TUMBLE].readyAt = NOW + MIN;
    assert.equal(entry(state).later, true, 'unless it is still shut');
    assert.deepEqual(setBell(state, catalog, ONE, true, NOW), { ok: false, why: 'none' });
  });

  it('solo: rings once each time the project opens, by the save\'s own clock, and off after the last', () => {
    const state = normalizeStreetJobState({ jobs: { [TUMBLE]: row({ mine: mine(first(TUMBLE)) }) } });
    assert.equal(setBell(state, catalog, TUMBLE, true, NOW).ok, true);
    assert.deepEqual(ringBells(state, catalog, NOW), { changed: false, opened: [] });
    Object.assign(state.jobs[TUMBLE], { phase: 1, readyAt: NOW + 20 * MIN });
    assert.deepEqual(ringBells(state, catalog, NOW + 19 * MIN).opened, []);
    // Kept through a save, and rung when the save is opened later.
    const later = normalizeStreetJobState(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(later.bells, { [TUMBLE]: { phase: 1, shut: true } });
    assert.deepEqual(ringBells(later, catalog, NOW + 20 * MIN).opened, [{ job: TUMBLE, phase: 1, phases: 4 }]);
    assert.deepEqual(ringBells(later, catalog, NOW + 21 * MIN), { changed: false, opened: [] }, 'once');
    Object.assign(later.jobs[TUMBLE], { phase: 3, readyAt: 0 });
    assert.equal(ringBells(later, catalog, NOW + 22 * MIN).opened.length, 1, 'a phase that opens at once is told too');
    assert.deepEqual(later.bells, {}, 'nothing left to open');
    assert.equal(setBell(state, catalog, TUMBLE, true, NOW).ok, true);
    state.jobs[TUMBLE].doneAt = NOW;
    assert.deepEqual(ringBells(state, catalog, NOW).opened, []);
    assert.deepEqual(state.bells, {}, 'a finished project turns it off');
  });

  it('keeps at most BELLS_MAX, the server\'s number', { skip: skipWithoutServer }, () => {
    const state = normalizeStreetJobState({});
    const many = Object.keys(catalog.jobs).filter((id) => entry(state, id)?.finished === false && catalog.jobs[id].phases.length > 1);
    for (const id of many.slice(0, BELLS_MAX)) assert.equal(setBell(state, catalog, id, true, NOW).ok, true, id);
    assert.equal(setBell(state, catalog, many[BELLS_MAX], true, NOW).why, 'full');
    assert.match(bellRefusal('full'), /You can have 20/);
    assert.match(readFileSync(join(SERVER_DIR, 'project_bells.go'), 'utf8'), new RegExp(`projectBellMax\\s+= ${BELLS_MAX}\\b`));
  });

  it('says what opened: one line, one for several, and the button to it', () => {
    const name = (id) => ({ a: 'Clean Up Doon Way', b: 'Build Ex Lane', c: 'C', d: 'D' })[id];
    const r = (job, phase = 1, phases = 2) => ({ job, phase, phases });
    assert.equal(openedLine([r('a')], { name }), 'Clean Up Doon Way: phase 2 of 2 is open now.');
    assert.equal(openedLine([r('a', 0, 1)], { name, away: true }), 'Clean Up Doon Way opened while you were away.');
    assert.equal(openedLine([r('a'), r('b')], { name, away: true }), '2 projects opened while you were away: Clean Up Doon Way and Build Ex Lane.');
    assert.equal(openedLine([r('a'), r('b'), r('c'), r('d')], { name }), '4 projects are open now: Clean Up Doon Way, Build Ex Lane, C and 1 more.');
    assert.equal(openedLine([]), '');
    const html = openedHtml('<b>&', ['1', '2']);
    assert.match(html, /&lt;b&gt;&amp;/);
    assert.match(html, /data-pj-open="1,2">See the projects</);
    for (const t of Object.values(BELL_TEXT)) assert.doesNotMatch(typeof t === 'function' ? t() : t, /[\u2013\u2014]/);
  });

  it('draws a labelled switch that says what it does and tells the card', () => {
    const state = normalizeStreetJobState({ jobs: { [TUMBLE]: row({ mine: mine(first(TUMBLE)) }) } });
    const got = [];
    const label = bellRow(doc, entry(state), { on: true, note: BELL_TEXT.online }, (on, e) => got.push([on, e.jobId]));
    const sw = label.all((n) => n.dataset.pjBell)[0];
    assert.equal(label.tagName, 'LABEL');
    assert.equal(sw.getAttribute('role'), 'switch');
    assert.equal(sw.checked, true);
    assert.match(sw.getAttribute('aria-label'), /next stage opens: Build Tumble Rd 1/);
    sw.checked = false;
    sw.on.change();
    assert.deepEqual(got, [[false, TUMBLE]]);
    assert.equal(bellRow(doc, entry(state), null), null);
    // And on the card itself, under your part.
    const card = projectCard(doc, entry(state), { now: NOW, bell: () => ({ on: false, note: '' }) });
    assert.equal(card.all((n) => n.dataset.pjBell).length, 1);
    assert.equal(card.all((n) => 'pjNext' in n.dataset).length, 1);
  });
});

describe('I469: Next stage needs', () => {
  it('is the next phase\'s own list while a phase runs, closed, and not there while it waits or at the last', () => {
    const state = normalizeStreetJobState({ jobs: { [TUMBLE]: row({ mine: mine(first(TUMBLE)) }) } });
    const e = entry(state);
    const next = { ...state, jobs: { [TUMBLE]: row({ phase: 1 }) } };
    assert.deepEqual(e.next.map((n) => [n.id, n.left]), phaseRequirements(next, catalog, TUMBLE).map((r) => [r.id, r.need]), 'what the board will ask then');
    const box = nextNeeds(doc, e, needRow);
    assert.equal(box.open, undefined);
    assert.equal(box.children[0].textContent, `Next stage needs (${e.next.length})`);
    assert.ok(e.next.every((n) => n.mark !== 'You can do this'), 'nothing in it can be done now');
    state.jobs[TUMBLE] = row({ phase: 1, readyAt: NOW + MIN });
    assert.deepEqual(entry(state).next, []);
    state.jobs[TUMBLE] = row({ phase: 3 });
    assert.deepEqual(entry(state).next, []);
  });

  it('online, every phase of every project asks what the server\'s table holds', { skip: skipWithoutServer }, () => {
    const table = JSON.parse(readFileSync(join(SERVER_DIR, 'data/projects.json'), 'utf8'));
    const c = fresh();
    mergeHalls(c);
    let phases = 0;
    const check = (id) => {
      const job = table.jobs[id];
      job.phases.forEach((p, i) => {
        const want = table.classes[`${p.c}/${job.divisor}`].reqs.map((r) => [r.id, r.need]);
        const got = phaseRequirements({ jobs: {} }, c, id, i).map((r) => [r.id, r.need]);
        assert.deepEqual(got, want, `${id} phase ${i + 1}`);
        assert.equal(c.jobs[id].phases[i].delaySeconds || 0, p.delay || 0, `${id} phase ${i + 1} delay`);
        phases += 1;
      });
    };
    for (const [id, job] of Object.entries(table.jobs)) if (['street', 'upgrade', 'hall'].includes(job.kind) && c.jobs[id]) check(id);
    for (const id of UPKEEP_IDS) {
      mergeUpkeep(c, id, { online: true });
      check(id);
    }
    assert.ok(phases > 1500, `${phases} phases`);
  });
});

describe('I469: online, the server keeps the switches', () => {
  it('shows none on a server without them, asks with project_bell, takes project_bells, and tells project_open', async () => {
    const was = Object.fromEntries(['document', 'window', 'fetch', 'PIXI'].map((k) => [k, globalThis[k]]));
    const page = new El('div');
    page.id = 'game-root';
    globalThis.document = { ...doc, baseURI: 'https://groddle.localhost/', body: page, head: new El('head'), activeElement: null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: (id) => page.all((n) => n.id === id)[0] || null };
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.fetch = async (url) => {
      try { return { ok: true, status: 200, json: async () => JSON.parse(read(join('public', String(url).split('?')[0]))) }; } catch { return { ok: false, status: 404, json: async () => null }; }
    };
    try {
      const { projectApi, streetJobsFeature } = await import('../public/js/features/street-jobs-feature.js?v=87c1be3c');
      const on = {};
      const owed = {};
      const client = {
        state: 'online', street: 'GX', me: { id: 7 }, sent: [], up: true,
        on(t, fn) { (on[t] ||= []).push(fn); },
        owed(t, fn) { owed[t] = fn; },
        send(t, o = {}) { if (this.up) this.sent.push({ t, ...o }); return this.up; },
        msg(m) { for (const fn of on[`msg:${m.t}`] || []) fn(m); },
      };
      const said = [];
      const notices = [];
      const logged = [];
      const engine = {
        mode: 'multiplayer', streetTsid: 'GX', street: { tsid: 'GX', layers: [] }, inv: {}, pc: {}, learnedSkills: [], player: { x: 0, y: 0 }, interactables: [], platforms: [],
        query: (n) => (n === 'realtimeClient' ? client : null), param: () => null, placement: () => [{ x: 0, y: 0 }], setData() {}, save() {}, toast: (t) => said.push(t), pushActivity() {}, updateHud() {},
        notify: { notice: (t, o) => notices.push([t, o]), log: (t) => logged.push(t) },
      };
      streetJobsFeature.init(engine);
      streetJobsFeature.restore({}, engine);
      await projectApi.ready();
      streetJobsFeature.projectsPanel('open', engine);
      const mineRow = { [TUMBLE]: { phase: 1, ready: Date.now() + MIN, started: 1, mine: mine(first(TUMBLE)) } };
      const world = (o = {}) => client.msg({ t: 'project_world', now: Date.now(), built: {}, rest: {}, ...o });
      const switches = () => page.all((n) => n.dataset.pjBell).map((n) => [n.dataset.pjBell, n.checked]);
      world();
      client.msg({ t: 'project_mine', now: Date.now(), jobs: mineRow });
      assert.equal(page.all((n) => n.dataset.project === TUMBLE).length, 1);
      assert.deepEqual(switches(), [], 'an older server keeps none');
      world({ bells: [], bellMax: 20 });
      assert.deepEqual(switches(), [[TUMBLE, false]], 'off to start with, helping or not');
      const press = (v) => { const sw = page.all((n) => n.dataset.pjBell)[0]; sw.checked = v; sw.on.change(); };
      press(true);
      assert.deepEqual(client.sent.at(-1), { t: 'project_bell', job: TUMBLE, on: true });
      assert.deepEqual(switches(), [[TUMBLE, true]]);
      client.msg({ t: 'project_bells', bells: [], bellMax: 20, why: 'full' });
      assert.deepEqual(switches(), [[TUMBLE, false]], 'the server has the last word');
      assert.match(said.at(-1), /You can have 20/);
      client.up = false;
      press(true);
      assert.deepEqual(switches(), [[TUMBLE, false]], 'not connected: it stays as it was');
      client.up = true;
      let screen = true;
      engine.screenFxScreenUp = () => screen;
      owed.project_open({ t: 'project_open', oid: 'project_open:1', away: true, jobs: [{ job: TUMBLE, phase: 1, phases: 4 }] });
      assert.equal(notices.length, 0, 'it waits for the new day screen');
      screen = false;
      streetJobsFeature.onTick(16, Date.now(), engine);
      streetJobsFeature.onTick(16, Date.now(), engine);
      assert.equal(notices.length, 1, 'and is said once');
      assert.equal(notices[0][0], 'Build Tumble Rd 1 In Choru: phase 2 of 4 opened while you were away.');
      assert.match(notices[0][1].html, /data-pj-open="377"/);
      assert.deepEqual(logged, [notices[0][0]]);
      // Yesterday's cleanup of yours stays under Done though the board holds only today's.
      client.msg({ t: 'project_mine', now: Date.now(), jobs: { ...mineRow, 'clean-s03': { phase: 1, started: 1, done: Date.now() - MIN, mine: { job_upkeep_street_1: 50 } } } });
      assert.equal(projectApi.catalog().jobs['clean-s03'], undefined);
      page.all((n) => n.dataset.pjFilter === 'done' && n.on.click)[0].on.click();
      assert.deepEqual(page.all((n) => n.dataset.project).map((n) => [n.dataset.project, n.dataset.status]), [['clean-s03', 'done']]);
    } finally {
      for (const [k, v] of Object.entries(was)) globalThis[k] = v;
    }
  });
});

describe('I469: a cleanup you helped with is in the Projects panel', () => {
  const ID = UPKEEP_IDS.find((id) => id.startsWith('clean-s'));
  const c = fresh();
  mergeUpkeep(c, ID, { online: true });
  it('shows under way, with its switch, and by this run alone', () => {
    assert.ok(TRACKED_KINDS.includes('upkeep'));
    const state = normalizeStreetJobState({ jobs: { [ID]: row({ mine: mine(first(ID, c)) }) } });
    const list = projectList(state, c, state.jobs, { now: NOW });
    assert.deepEqual(list.active.map((e) => [e.jobId, e.later]), [[ID, true]]);
    // The save remembers a phase of the last time this street was cleaned: that is not this run.
    const old = normalizeStreetJobState({ phasesContributed: [`${ID}-${first(ID, c)}`] });
    assert.equal(contributedJobs(old, c, {}).size, 0);
    state.jobs[ID].doneAt = NOW - 5 * MIN;
    assert.deepEqual(projectList(state, c, state.jobs, { now: NOW }).done.map((e) => e.jobId), [ID]);
  });
  it('a project with only your switch on has a card too, and claims no part of yours', () => {
    const state = normalizeStreetJobState({ jobs: { [TUMBLE]: row() } });
    const list = projectList(state, catalog, state.jobs, { now: NOW, also: [TUMBLE, 'nope'] });
    assert.deepEqual(list.active.map((e) => [e.jobId, e.asked, shareLine(e)]), [[TUMBLE, true, '']]);
    assert.equal(shareLine(projectList(state, catalog, {}, { now: NOW, also: [TUMBLE] }).active[0]), '');
  });
});
