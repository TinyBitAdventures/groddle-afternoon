/**
 * Chat 12-04 (players on Kikal Kalzo's street project): the encyclopedia's job pages were "not totally
 * correct". Every page was right for its own class, but a project board names each phase by its
 * per-street label ("Gas!", js/street-jobs.js phaseName) and the encyclopedia named its pages by the
 * class title, so searching the board's word "Gas" landed on job_street_baq_2 (Baqala's amounts) when
 * Kikal Kalzo's board asks job_street_mine_2 (about double). 91 board names stand for 2 to 14 classes
 * each. Now (tools/encyclopedia/feats.mjs, public/encyclopedia/search-core.js, streets.mjs):
 *  - each phase page lists the board names it goes by and the streets using each, and the other
 *    phases a name also stands for;
 *  - those names are in search.json (`b`), so a board name finds every phase it can mean, each hit
 *    showing that name's regions and streets so a player picks the one their street asks;
 *  - the mine_* pages are named for both their regions (Pollokoo and Callopee);
 *  - each street's page links each of its project phases to that phase's own page;
 *  - (Austin approved, 12-04) the board itself links its phase to the page of the class it uses.
 * Fails on main 7666e2dde42 (trace: scratchpad trace/ency-labels).
 *
 * Run: node --test tests/ency-board-labels.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { phaseName, soloNeed } from '../public/js/street-jobs.js?v=69601e19';
import { createEncyclopedia } from '../public/js/encyclopedia-links.js?v=ab4fa21e';
import { JOB_ASK_TEXT, phasePageSubject } from '../public/js/street-job-asks.js?v=00b5449f';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=ac3b866a';
import { createToolConditionState } from '../public/js/tools.js?v=a4443966';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { addFacts, createIndex, search } from '../public/encyclopedia/search-core.js?v=b6639d60';

const pub = join(import.meta.dirname, '..', 'public');
const dir = join(pub, 'encyclopedia');
const read = (rel) => readFileSync(join(dir, rel), 'utf8');
const c = JSON.parse(readFileSync(join(pub, 'assets/content/street-jobs.json'), 'utf8'));
const data = JSON.parse(read('search.json'));
const index = createIndex(data.entries, data.sections);
for (const [s, path] of Object.entries(data.facts || {})) addFacts(index, s, JSON.parse(read(path)));
const asks = (k) => c.classes[k].requirements.map((r) => `${r.classId || r.type}:${soloNeed(r.num)}`).join(',');

/** Board name -> class -> the jobs (street and upgrade) that show that class under that name. */
const byLabel = new Map();
for (const job of Object.values(c.jobs)) {
  if (job.kind !== 'street' && job.kind !== 'upgrade') continue;
  for (const p of job.phases) {
    const l = phaseName(job, p, c.classes[p.classTsid]);
    if (!byLabel.has(l)) byLabel.set(l, new Map());
    const m = byLabel.get(l);
    m.set(p.classTsid, [...(m.get(p.classTsid) || []), job]);
  }
}

describe('chat 12-04: the board\'s phase names in the encyclopedia', () => {
  it('Kikal Kalzo phase 2: searching the board\'s word offers the page that asks what the board asks, named by its streets', () => {
    const job = c.jobs['703'];
    const ph = job.phases[1];
    const board = phaseName(job, ph, c.classes[ph.classTsid]);
    assert.equal(board, 'Gas!');
    assert.notEqual(asks('job_street_mine_2'), asks('job_street_baq_2'), 'the two Gas phases ask different amounts');
    for (const q of [board, 'Gas', 'gas kikal kalzo']) {
      const { hits } = search(index, q, { section: 'feats' });
      const hit = hits.find((h) => h.e.id === ph.classTsid);
      assert.ok(hit, `"${q}" offers ${ph.classTsid}: ${hits.map((h) => h.e.id).join(', ')}`);
      assert.match(hit.why, /Pollokoo: .*Kikal Kalzo/, `"${q}": ${hit.why}`);
    }
    // The other Gas offers itself with its own regions, so a Pollokoo player can tell them apart.
    const baq = search(index, 'Gas', { section: 'feats' }).hits.find((h) => h.e.id === 'job_street_baq_2');
    assert.ok(baq && /^Gas!: /.test(baq.why) && /Baqala/.test(baq.why) && !/Pollokoo/.test(baq.why), baq?.why);
    // Only the two Gas phases come first: another phase's page names "Gas" only as a link, not a fact.
    assert.deepEqual(search(index, 'Gas', { section: 'feats' }).hits.slice(0, 2).map((h) => h.e.id).sort(), ['job_street_baq_2', 'job_street_mine_2']);
    // The page itself names the board's word and the street, and links the other Gas phase.
    const html = read('feats/job_street_mine_2/index.html');
    assert.match(html, /<dt>Gas!<\/dt><dd>Pollokoo: [^]*?Kikal Kalzo/);
    assert.match(html, /“Gas!” also names another phase, asking for other things: <a href="[./]*encyclopedia\/feats\/job_street_baq_2\/">Gas<\/a>/);
  });

  it('every board name offers every phase class it stands for, each with that name\'s line', () => {
    const missing = [];
    for (const [label, classes] of byLabel) {
      const { hits } = search(index, label, { section: 'feats' });
      for (const [cls, jobs] of classes) {
        const hit = hits.find((h) => h.e.id === cls);
        if (!hit) { missing.push(`${label}: ${cls} not offered`); continue; }
        if (!hit.why.startsWith(`${label}: `)) { missing.push(`${label}: ${cls} why "${hit.why}"`); continue; }
        // The line names the region of the streets it is on (the first one at least: lines are cut at 320).
        if (!hit.why.includes(jobs[0].hub) && !hit.why.endsWith('…')) missing.push(`${label}: ${cls} no ${jobs[0].hub} in "${hit.why}"`);
      }
    }
    assert.deepEqual(missing, []);
    assert.ok([...byLabel.values()].filter((m) => m.size > 1).length >= 90, 'the shared names are still there to find');
  });

  it('names the mine phases for both their regions', () => {
    const mine = data.entries.filter((e) => e.s === 'feats' && /^job_street_mine_/.test(e.id));
    assert.equal(mine.length, 11);
    for (const e of mine) assert.match(e.n, / \(Pollokoo and Callopee\)$/, e.id);
    const hubs = new Set(Object.values(c.jobs).filter((j) => j.phases.some((p) => /^job_street_mine_/.test(p.classTsid))).map((j) => j.hub));
    assert.deepEqual([...hubs].sort(), ['Callopee', 'Pollokoo']);
  });

  it('links each street\'s project phases to their own pages', () => {
    const kikal = read('streets/kikal-kalzo/index.html');
    assert.match(kikal, /href="\.\.\/\.\.\/feats\/job_street_mine_11\/">1\. Compounds!<\/a>, <a href="\.\.\/\.\.\/feats\/job_street_mine_2\/">2\. Gas!<\/a>/);
    // Every street page with a project: one link per phase, in order, to that phase's class.
    let pages = 0;
    const wrong = [];
    for (const e of data.entries.filter((x) => x.s === 'streets' && x.t)) {
      const job = Object.values(c.jobs).find((j) => j.kind === 'street' && j.street === e.t);
      if (!job) continue;
      const file = join(dir, 'streets', e.id, 'index.html');
      if (!existsSync(file)) continue;
      const html = readFileSync(file, 'utf8');
      const block = /<h3>Its project phases<\/h3>([^]*?)<\/div>/.exec(html)?.[1] || '';
      const linked = [...block.matchAll(/href="\.\.\/\.\.\/feats\/([^/]+)\/"/g)].map((m) => m[1]);
      for (const id of linked) assert.ok(existsSync(join(dir, 'feats', id, 'index.html')), `${e.id}: ${id}`);
      const want = job.phases.map((p) => p.classTsid);
      if (linked.slice(0, want.length).join() !== want.join()) wrong.push(`${e.id}: ${linked.join()} vs ${want.join()}`);
      pages += 1;
    }
    assert.deepEqual(wrong, []);
    assert.ok(pages > 600, `${pages} street pages with a project`);
  });

  it('keeps the board names out of the street pages\' facts (a name finds the phases, not hundreds of streets)', () => {
    const { hits } = search(index, 'Finish the Job');
    const top = hits.slice(0, byLabel.get('Finish the Job').size);
    assert.ok(top.every((h) => h.e.s === 'feats'), top.map((h) => `${h.e.s}:${h.e.id}`).join(', '));
  });
});

describe('chat 12-04: the project board links its phase to that phase\'s own page', () => {
  const KIKAL = '703';
  let engine;
  const saved = {};
  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/play/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(pub, rel), 'utf8')) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    // The game's own Encyclopedia (game.js encyclopedia = createEncyclopedia), on the built index.
    const ency = createEncyclopedia({ fetchJson: async () => data, resolve: (h) => `https://groddle.localhost/${h}` });
    await ency.load();
    const board = c.jobs[KIKAL].connecting[0];
    engine = {
      mode: 'solo', PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: board, street: { tsid: board }, player: { x: 500, y: 800 },
      interactables: [], inv: {}, pc: { level: 1, energy: 100, mood: 100, currants: 0 }, learnedSkills: [], unlockedAchievements: [],
      param: () => null, placement: () => [], toolState: createToolConditionState(), query: () => null, register: (t) => t,
      say() {}, setData() {}, toast() {}, prompt() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshPack() {}, playSound() {},
      award() {}, save() {}, achievement() {}, grantAchievement() {},
      encyclopediaReady: true,
      encyclopediaLink: (subject, className = '') => ency.link(globalThis.document, subject, className),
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

  const phaseLink = () => globalThis.document.body.all().find((n) => n.dataset?.sjPhaseClass);

  for (const mode of ['solo', 'multiplayer']) {
    it(`${mode}: phase 1 "Compounds!" and phase 2 "Gas!" each open their own class's page`, () => {
      engine.mode = mode;
      streetJobsFeature.restore({}, engine);
      projectApi.open(engine, KIKAL);
      let a = phaseLink();
      assert.ok(a, 'the phase has its link');
      assert.equal(a.textContent, JOB_ASK_TEXT.phasePage);
      assert.equal(a.href, 'https://groddle.localhost/encyclopedia/feats/job_street_mine_11/');
      const { state } = streetJobsFeature._state();
      state.jobs[KIKAL] = { phase: 1, got: {}, mine: {}, startedAt: 1 };
      projectApi.open(engine, KIKAL);
      a = phaseLink();
      assert.equal(a.dataset.sjPhaseClass, 'job_street_mine_2');
      assert.equal(a.href, 'https://groddle.localhost/encyclopedia/feats/job_street_mine_2/');
      assert.notEqual(asks('job_street_mine_2'), asks('job_street_baq_2'));
    });
  }

  it('every street and upgrade phase has a page to link, and nothing else is linked', () => {
    const pages = new Set(data.entries.filter((e) => e.s === 'feats').map((e) => e.id));
    const missing = Object.values(c.jobs).flatMap((j) => j.phases).map((p) => p.classTsid).filter((id) => !pages.has(phasePageSubject({ classTsid: id }).id));
    assert.deepEqual([...new Set(missing)], []);
    assert.equal(phasePageSubject({}), null);
  });
});
