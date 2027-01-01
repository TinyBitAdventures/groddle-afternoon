/**
 * I1421: the thank you bar over the foot of a project's window: "You contributed 11 Boards. Thanks.", for a street's
 * project and a worn out garden's alike, for items, currants and work. Sources: JobDialog.as 531 (items and currants)
 * and 757, JobWorkUI.as 227-236 (work), Toast.as (up in .6 s, 3 s, down).
 * Run: node --test tests/project-thanks-i1421.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as jobs from '../public/js/features/street-jobs-feature.js?v=3bc0100f';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const { projectApi, streetJobsFeature, thanksWords, THANKS_MS } = jobs;
const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-jobs.json'));
const HAZY = '552';
const say = (w) => w.lead + w.b + w.tail;

describe('I1421: the words', () => {
  it('items, currants and work, one and many', () => {
    assert.equal(say(thanksWords({ n: 11, label: 'Boards' })), 'You contributed 11 Boards. Thanks.');
    assert.equal(say(thanksWords({ n: 1500, label: 'Currants' })), 'You contributed 1,500 Currants. Thanks.');
    assert.equal(say(thanksWords({ n: 1, tool: 'Shovel' })), 'You contributed 1 work unit with your Shovel. Thanks.');
    assert.equal(say(thanksWords({ n: 6, tool: 'Shovel' })), 'You contributed 6 work units with your Shovel. Thanks.');
    assert.equal(thanksWords({ n: 11, label: 'Boards' }).b, '11 Boards', 'the bold part');
  });
});

describe('I1421: the bar in the window', () => {
  const saved = {};
  let engine;
  const logged = [];
  const noticed = [];
  const line = () => globalThis.document.body.children.map((n) => n.slots?.get('[data-sj-thanks-line]')).find(Boolean);
  const text = () => (line()?.children || []).flatMap((c) => (c.tagName === 'SPAN' ? c.children : [])).map((c) => (typeof c === 'string' ? c : c.textContent ?? c.text ?? '')).join('');
  const first = (type) => projectApi.requirements(HAZY).find((r) => r.type === type && r.open && !r.done);
  const give = () => {
    const b = globalThis.document.body.all().find((n) => n.tagName === 'BUTTON' && n.dataset?.sjAct === 'give');
    assert.ok(b, 'a give button');
    b.fire('click');
  };
  /** A press beside the card shuts the window. */
  const shut = () => globalThis.document.body.children.find((n) => n.slots?.has('[data-sj-thanks-line]')).fire('click');
  before(async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      try {
        const body = read(join('public', String(url).split('?')[0].replace(/^\//, '')));
        return { ok: true, status: 200, json: async () => JSON.parse(body) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    engine = {
      mode: 'solo', PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: catalog.jobs[HAZY].connecting[0], street: { tsid: catalog.jobs[HAZY].connecting[0] }, player: { x: 500, y: 800 },
      interactables: [], inv: {}, pc: { level: 1, energy: 100, mood: 100, currants: 5000 }, learnedSkills: [], unlockedAchievements: [],
      param: () => null, placement: () => [], toolState: createToolConditionState(), query: () => null, register: (t) => t,
      say() {}, setData() {}, toast() {}, prompt() {}, pushActivity: (t) => noticed.push(t), notify: { log: (t) => logged.push(t) }, floatText() {}, updateHud() {}, refreshPack() {}, playSound() {},
      award() {}, save() {}, achievement() {}, grantAchievement() {},
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });
  after(() => {
    mock.timers.reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('thanks you for what was taken, goes by itself, and goes with the window', () => {
    const r = first('item');
    engine.inv[r.classId] = 5;
    projectApi.open(engine, HAZY);
    assert.equal(text(), '', 'nothing before you give');
    give();
    assert.match(text(), /^You contributed \d+ .+\. Thanks\.$/);
    assert.equal(logged.length, 1, 'Activity keeps its line');
    assert.deepEqual(noticed, [], 'and no notice says it again over the window');
    mock.timers.tick(THANKS_MS);
    assert.notEqual(text(), '', 'still up three seconds on');
    mock.timers.tick(1300);
    assert.equal(text(), '', 'gone by itself');
    give();
    assert.notEqual(text(), '');
    shut();
    assert.equal(text(), '', 'gone with the window');
    projectApi.open(engine, HAZY);
    assert.equal(text(), '', 'and not back when it opens');
  });
});

describe('I1421: where it is said (source)', () => {
  const src = read('public/js/features/street-jobs-feature.js');
  const fn = (name, end) => src.slice(src.indexOf(name), src.indexOf(end, src.indexOf(name)));
  it('a run of work, kept for a window that stepped aside; a helper you hire is not your work', () => {
    assert.match(fn('function stopWork(', '\nfunction tickWork'), /if \(w\.units\) thank\(w\.jobId, .*\{ keep: true \}\);/);
    assert.doesNotMatch(fn('function doHire(', '\n}\n'), /thank/);
  });
  it('online: once the server took it, and never for the currants a group hall claim costs', () => {
    assert.match(fn('async function applyGiven(', "client.send('project_ack', { id });\n  }"), /if \(msg\.claim !== true\) \{\n\s+if \(c\) thankItems/);
  });
});
