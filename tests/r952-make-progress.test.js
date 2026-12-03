/**
 * #952: the Make window's bars raced and finished early. The batch bar counted finished units, not
 * time, and a unit shorter than the bars' 0.12 s easing never filled "Current item": a crush's units
 * are 1.4 s then 0.1-0.2 s (verbUnitAddMs), a transmogrification's 2, 1, 0.5, 0.2, 0.1 s (the Fruit
 * Changing Machine, Spice Mill, Bubble Tuner, Gassifier). Glitch ran a batch as one timed run with one
 * bar (ore_grinder.js 505-531, smelter.js 524-540, spindle.js 389-400; inc_making.js making_make_known).
 * Austin (12-03): one timed bar per batch, no Current item bar; the release review: for every tool.
 * Run: node --test tests/r952-make-progress.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RECIPE_CATALOG,
  advanceCraftSession,
  craftDurationFor,
  craftUnitDurations,
  createCraftSession,
  makeProgressView,
  setRecipeCatalog,
} from '../public/js/making.js?v=7ff860c8';

const root = join(dirname(fileURLToPath(import.meta.url)), '../public');
before(() => setRecipeCatalog(JSON.parse(readFileSync(join(root, 'assets/content/recipes.json'), 'utf8'))));

/** A batch of `qty` as game.js runMakeCraft starts it, walked at 60 fps. */
function run(recipe, qty) {
  const learned = recipe.skills || (recipe.skill ? [recipe.skill] : []);
  const durationMs = craftDurationFor(recipe, learned);
  const durations = craftUnitDurations(recipe, qty, learned, []);
  const total = durations ? durations.reduce((a, b) => a + b, 0) : durationMs * qty;
  let s = createCraftSession({ qty, durationMs, durations });
  const frames = [];
  let t = 0;
  while (s.status === 'running') {
    s = advanceCraftSession(s, 1000 / 60).session;
    t += 1000 / 60;
    frames.push({ t, batch: makeProgressView(s).batch });
  }
  return { frames, total };
}

describe('#952 Make progress: one timed bar for every tool', () => {
  const tools = [...new Set(Object.values(RECIPE_CATALOG || {}).map((r) => r.tool))];

  it('walks every tool that runs timed batches at the Make window', () => {
    const all = [...new Set(Object.values(JSON.parse(readFileSync(join(root, 'assets/content/recipes.json'), 'utf8'))).map((r) => r?.tool).filter(Boolean))];
    for (const t of ['fruit_changing_machine', 'spice_mill', 'bubble_tuner', 'gassifier', 'ore_grinder', 'smelter', 'spindle', 'frying_pan', 'construction_tool']) assert.ok(all.includes(t), t);
    assert.ok(all.length >= 30, `${all.length} tools`);
  });

  it('every tool: the one bar follows the batch\'s time, and ends full', () => {
    const byTool = new Map();
    for (const r of Object.values(RECIPE_CATALOG)) if (r?.tool && !byTool.has(r.tool)) byTool.set(r.tool, r);
    assert.ok(byTool.size >= 30);
    for (const [tool, recipe] of byTool) {
      const { frames, total } = run(recipe, 20);
      for (const f of [0.25, 0.5, 0.75]) {
        const at = frames.find((x) => x.t >= f * total);
        assert.ok(Math.abs(at.batch - f) < 0.02, `${tool}: at ${f * 100}% of the time the bar says ${Math.round(at.batch * 100)}%`);
      }
      assert.equal(frames.at(-1).batch, 1, `${tool}: full at the end`);
    }
    assert.ok(tools.length >= 30);
  });

  it('the window draws one bar for every batch: no Current item bar, no easing behind it', () => {
    const game = readFileSync(join(root, 'game.js'), 'utf8');
    const stage = game.slice(game.indexOf('function renderMakeProgressStage'), game.indexOf('function finishMakeCraft'));
    assert.match(stage, /class="mp-bar mp-time-bar"[^>]*data-mp-one-bar><i data-mp-total-bar><\/i>/);
    assert.doesNotMatch(stage, /Current item|data-mp-unit|mp-unit-bar|oneBar/, 'no second path for any tool');
    assert.match(stage, /makeProgressView\(timer\)\.batch/);
    const css = readFileSync(join(root, 'style.css'), 'utf8');
    assert.match(css, /\.make-progress \.mp-time-bar > i \{ transition: none; \}/);
  });
});
