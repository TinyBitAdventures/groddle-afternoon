/**
 * #952: the Make window's bars for a crush raced and finished early. The batch bar counted finished
 * units, not time: a crush's first unit takes 1.4 s and the rest 0.1-0.2 s (craftUnitDurations,
 * verbUnitAddMs), so it crawled, then raced; the Current item bar eased over 0.12 s, longer than a
 * 0.1 s unit, and never filled. Glitch ran a crush, smelt or spin as one timed run with one bar
 * (ore_grinder.js 505-531, smelter.js 524-540, spindle.js 389-400). Austin (12-03): one timed bar per
 * batch for those, no Current item bar.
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
} from '../public/js/making.js?v=5356f31e';

const root = join(dirname(fileURLToPath(import.meta.url)), '../public');
before(() => setRecipeCatalog(JSON.parse(readFileSync(join(root, 'assets/content/recipes.json'), 'utf8'))));

function run(key, qty, learned) {
  const r = RECIPE_CATALOG[key];
  const durations = craftUnitDurations(r, qty, learned, []);
  const total = (durations || []).reduce((a, b) => a + b, 0) || craftDurationFor(r, learned) * qty;
  let s = createCraftSession({ qty, durationMs: craftDurationFor(r, learned), durations });
  const frames = [];
  let t = 0;
  while (s.status === 'running') {
    s = advanceCraftSession(s, 1000 / 60).session;
    t += 1000 / 60;
    frames.push({ t, view: makeProgressView(s, r) });
  }
  return { frames, total };
}

describe('#952 Make progress: one timed bar for a crush, a smelt and a spin', () => {
  for (const [key, learned] of [['crush_sparkly', ['refining_1']], ['plain_metal', ['smelting_1']]]) {
    it(`${key} x20: one bar, and it follows time`, () => {
      const { frames, total } = run(key, 20, learned);
      assert.ok(frames.every((f) => f.view.oneBar), 'one bar');
      for (const f of [0.25, 0.5, 0.75]) {
        const at = frames.find((x) => x.t >= f * total);
        assert.ok(Math.abs(at.view.batch - f) < 0.02, `at ${f * 100}% of the time the bar says ${Math.round(at.view.batch * 100)}%`);
      }
      assert.equal(frames.at(-1).view.batch, 1);
    });
  }

  it('a spin is one bar too; a cooked dish keeps its item bar and batch bar', () => {
    const spin = Object.values(RECIPE_CATALOG).find((r) => r.tool === 'spindle');
    assert.ok(spin, 'a Spindle recipe');
    assert.equal(makeProgressView(createCraftSession({ qty: 5, durationMs: 1000 }), spin).oneBar, true);
    const dish = Object.values(RECIPE_CATALOG).find((r) => r.tool === 'frying_pan');
    assert.equal(makeProgressView(createCraftSession({ qty: 5, durationMs: 1000 }), dish).oneBar, false);
  });

  it('the window draws that one bar with no Current item bar and no easing behind it', () => {
    const game = readFileSync(join(root, 'game.js'), 'utf8');
    const stage = game.slice(game.indexOf('function renderMakeProgressStage'), game.indexOf('function updateMakeProgressUi'));
    assert.match(stage, /makeProgressView\(timer, recipe\)\.oneBar/);
    assert.match(stage, /class="mp-bar mp-time-bar"[^>]*data-mp-one-bar><i data-mp-total-bar><\/i>/);
    const update = game.slice(game.indexOf('function updateMakeProgressUi'), game.indexOf('function finishMakeCraft'));
    assert.match(update, /const view = makeProgressView\(timer, recipe\);/);
    const css = readFileSync(join(root, 'style.css'), 'utf8');
    assert.match(css, /\.make-progress \.mp-time-bar > i \{ transition: none; \}/);
  });
});
