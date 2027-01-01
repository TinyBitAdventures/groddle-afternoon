/**
 * I1382 (Austin 2026-12-31): a click on a growing plot that is still wet opens its menu (Water,
 * Fertilize, Check); only a fully dry plot is watered at once. The menu's Water row says which it is.
 * Run: node --test tests/garden-wet-plot-menu-i1382.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getVerbsFor } from '../public/content.js?v=fb149d63';
import { GARDEN_HOUR_MS, createGarden, plotClickAction, plotClickOpensMenu, plotWaterMs, sowPlot, wetPlot } from '../public/js/garden.js?v=61c570c5';
import { plotCardInfo } from '../public/js/garden-plot-card.js?v=b5d817fd';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';

const NOW = Date.now();
const pack = () => createInventory({ watering_can: 1, guano: 1 });
function growing(state, wetAgoMs = null) {
  const garden = createGarden({ cols: 1, rows: 1 });
  const key = Object.keys(garden.plots)[0];
  const plot = garden.plots[key];
  sowPlot(plot, 'seed_potato', NOW);
  plot.state = state;
  if (wetAgoMs != null) wetPlot(plot, NOW - wetAgoMs);
  return { garden, plot, target: { classId: 'garden_plot', label: 'Plot 1-1', state: { garden, plotKey: key, plot, gardenEntity: {} } } };
}
const verbs = (g, inv = pack()) => getVerbsFor(g.target, { inv, pc: { energy: 50, mood: 50 } });

describe('I1382: a wet plot asks, a dry one is watered', () => {
  for (const state of ['seeds', 'shoots']) {
    it(`${state}: the menu while any water is left, the pour once it is gone`, () => {
      const full = plotWaterMs(growing(state, 0).plot);
      for (const ago of [0, 1000, GARDEN_HOUR_MS + 1000, full - 1000]) {
        assert.equal(plotClickOpensMenu(growing(state, ago).plot, NOW), true, `watered ${ago} ms ago`);
      }
      for (const ago of [null, full, full + 1000]) {
        const { plot } = growing(state, ago);
        assert.equal(plotClickOpensMenu(plot, NOW), false, `dry (${ago})`);
        assert.equal(plotClickAction(plot, pack(), { now: NOW }).action, 'water');
      }
    });
  }

  it('leaves ripe, dirty and empty plots to their one click', () => {
    for (const state of ['crop', 'dirty', 'clean']) assert.equal(plotClickOpensMenu({ ...growing('seeds', 1000).plot, state }, NOW), false, state);
    assert.equal(plotClickOpensMenu(null), false);
  });

  it('the menu it opens is never empty, and Water says the plot is still wet', () => {
    const wet = verbs(growing('shoots', GARDEN_HOUR_MS + 60_000));
    assert.deepEqual(wet.map((v) => v.id), ['water', 'fertilize', 'talk_to']);
    assert.equal(wet[0].tooltip, 'Still wet. This tops it up');
    assert.deepEqual(verbs(growing('shoots', 1000), createInventory({})).map((v) => v.id), ['talk_to'], 'just watered: Check alone');
    const dry = verbs(growing('shoots'));
    assert.equal(dry.find((v) => v.id === 'water').tooltip, 'Water so this plot can grow');
  });

  it('the card over the plot no longer promises a pour', () => {
    const card = (ago) => { const g = growing('shoots', ago); return plotCardInfo(g.plot, createInventory({ watering_can: 1 }), { garden: g.garden, now: NOW }); };
    assert.equal(card(GARDEN_HOUR_MS + 60_000).title, 'Still wet');
    assert.equal(card(null).title, 'Water this plot');
  });

  it('game.js opens the menu before it runs the click\'s action; Water all is untouched', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const fn = game.slice(game.indexOf('function clickGardenPlot(target)'), game.indexOf('function gardenSlowDown'));
    const menu = fn.indexOf('if (plotClickOpensMenu(plot) && menuVerbsFor(target).length) return openVerbMenu(target);');
    assert.ok(menu > 0 && menu < fn.indexOf('return requestVerb(target, verb)'));
  });
});
