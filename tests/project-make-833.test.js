/**
 * #833 follow-up: "put a make button on items needed in the street creator menu". Each item a street
 * project's window still asks for carries the Make window's own ingredient Make (v0.86.0, #833):
 * Make (Make More once you carry some) when you know a recipe for it and have its tool, else the
 * reason why not, in the Make window's words (js/make-ingredients.js ingredientAction). Make opens
 * that item's recipe in Make, "Making Planks for <the project>" under its title; its Back pill and the
 * finished pane's button lead back to the project's window.
 * Glitch's job window had no such button (glitch-client view/ui/jobs/*, port/JobDialog.as): ours
 * (inventions project-ask-make).
 * Run: node --test tests/project-make-833.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=c41cab8f';
import { backToLabel } from '../public/js/make-ingredients.js?v=bcbf4899';
import { createToolConditionState } from '../public/js/tools.js?v=b7d8e78e';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-jobs.json'));
const HAZY = '552'; // Hazy Gate 5: its first phase asks for vegetables

describe('#833: a Make on each item a street project asks for', () => {
  let engine;
  const saved = {};
  const opened = [];
  const data = {};
  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(join('public', rel))) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    engine = {
      mode: 'solo', PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: catalog.jobs[HAZY].connecting[0], street: { tsid: catalog.jobs[HAZY].connecting[0] }, player: { x: 500, y: 800 },
      interactables: [], inv: {}, pc: { level: 1, energy: 100, mood: 100, currants: 0 }, learnedSkills: [], unlockedAchievements: [],
      param: () => null, placement: () => [], toolState: createToolConditionState(), query: () => null, register: (t) => t,
      say() {}, setData(k, v) { data[k] = v; }, toast() {}, prompt() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshPack() {}, playSound() {},
      award() {}, save() {}, achievement() {}, grantAchievement() {},
      // game.js engine.makeOffer: the Make window's ingredient Make for an item (itemMakeOffer).
      makeOffer: (cls) => ({
        onion: { key: 'onion_recipe', make: 'Make' },
        corn: { key: 'corn_recipe', make: 'Make More' },
        cabbage: { key: 'cabbage_recipe', reason: 'You need a Knife & Board to make this' },
      })[cls] || null,
      openMakeFor: (key, opts) => { opened.push({ key, ...opts }); return true; },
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

  it('Make (or Make More) on an item a recipe makes that you can make; the reason why not on one you cannot; nothing on the rest', () => {
    projectApi.open(engine, HAZY);
    const nodes = globalThis.document.body.all();
    const makes = nodes.filter((n) => n.dataset?.sjMakeGo);
    assert.deepEqual(makes.map((b) => [b.dataset.sjMakeGo, b.textContent]).sort(), [['corn', 'Make More'], ['onion', 'Make']]);
    for (const b of makes) assert.equal(b.tagName, 'BUTTON');
    const why = nodes.filter((n) => n.dataset?.sjMakeWhy);
    assert.deepEqual(why.map((n) => [n.dataset.sjMakeWhy, n.textContent]), [['cabbage', 'You need a Knife & Board to make this']]);
    // Work steps and currants never get one.
    assert.ok(!makes.some((b) => ['work', 'currants'].includes(b.dataset.sjMakeGo)));
  });

  it('Make closes the project window and opens the recipe, with a way back to the project', () => {
    opened.length = 0;
    projectApi.open(engine, HAZY);
    assert.equal(data.streetJobPanel, HAZY);
    const onion = globalThis.document.body.all().find((n) => n.dataset?.sjMakeGo === 'onion');
    onion.fire('click');
    assert.equal(opened.length, 1);
    assert.equal(opened[0].key, 'onion_recipe');
    assert.equal(opened[0].label, catalog.jobs[HAZY].title);
    assert.equal(data.streetJobPanel, '', 'the project window steps aside for Make');
    opened[0].back();
    assert.equal(data.streetJobPanel, HAZY, 'Back returns to the same project');
  });

  it('a done item ask, and an engine with no Make, show no button', () => {
    const old = engine.makeOffer;
    delete engine.makeOffer;
    projectApi.open(engine, HAZY);
    assert.equal(globalThis.document.body.all().filter((n) => n.dataset?.sjMakeGo).length, 0);
    engine.makeOffer = old;
    const feature = read('public/js/features/street-jobs-feature.js');
    assert.match(feature, /if \(r\.type === 'item' && !r\.done && typeof engine\.makeOffer === 'function'\) \{/);
  });
});

describe('#833: the Make window side (game.js)', () => {
  const game = read('public/game.js');

  it('one offer for an item, the ingredient rows and the project asks alike', () => {
    assert.match(game, /function itemMakeOffer\(classTsid, \{ skip = \[\], check = /);
    assert.match(game, /const offer = itemMakeOffer\(input\.classTsid, \{ skip, check: \(r\) => canCraft\(inv, r, recipeOpts\(r\)\) \}\);/);
    assert.match(game, /makeOffer: \(classTsid\) => \{/);
    assert.match(game, /openMakeFor: \(key, \{ label = '', back = null \} = \{\}\) => openMakeFor\(key, \{ label, back \}\),/);
  });

  it('opened from a project: "Making X for <project>", Back and the finished pane lead back to it', () => {
    assert.equal(backToLabel('Hazy Gate 5'), 'Back to Hazy Gate 5');
    assert.match(game, /let makeReturn = null;/);
    // The pill names the project and Backspace or a click goes back to it.
    assert.match(game, /if \(makeSelected && !makeStack\.length && makeReturn\) \{\n\s+makeBackToReturn\(\);/);
    // Reconciled with Make more (Austin 2026-12-01): opened from a project, the finished pane keeps Make more
    // (never greyed, back to the recipe) and Back to <project> is its way back, the button Enter presses.
    const result = game.slice(game.indexOf('function showMakeResult('), game.indexOf('function makeBlockedLine('));
    assert.match(result, /data-mr-more(?:\s+[^>]*)?>\s*Make more \$\{escapeHtml\(result\.recipeName\)\}\s*<\/button>\s*\$\{makeReturn[\s\S]*?data-mr-return data-enter-primary>\$\{escapeHtml\(backToLabel\(makeReturn\.label\)\)\}<\/button>/);
    assert.match(game, /const forLine = makeStack\.length \? makingForLine\(recipeOutputPlural\(key\), recipeOutputPlural\(makeStack\[makeStack\.length - 1\]\.key\)\) : makeReturn \? makingForLine\(recipeOutputPlural\(key\), makeReturn\.label\) : '';/);
    // Any other way into Make forgets the project (resetMakeStack clears both).
    assert.match(game, /function resetMakeStack\(\) \{\n\s+makeStack = \[\];\n\s+makeReturn = null;/);
    assert.equal((game.match(/^\s+makeStack = \[\];$/gm) || []).length, 1, 'every reset goes through resetMakeStack');
  });
});

describe('#833: ours, in the inventions list', () => {
  it('project-ask-make is registered, kept, with Austin\'s ruling', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const e = inv.entries.find((x) => x.id === 'project-ask-make');
    assert.ok(e, 'entry');
    assert.equal(e.status, 'kept');
    assert.match(e.ruling, /#833/);
  });
});
