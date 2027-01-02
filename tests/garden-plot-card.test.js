/**
 * Report #793: hovering a garden plot shows Glitch's plot card (GardenPlotDetails.as): a title saying
 * what a click does, its tip (red when the tool or seed is missing), the water and growth bars and the
 * plot's name. And a clean plot's Plant always asks which seed, even with one kind in the pack
 * (InteractionMenuController.as startGardenPlotMenu 1531-1559), on solo beds and the shared street
 * gardens (whose plain plant sent the first seed to the realtime server).
 * Run: node --test tests/garden-plot-card.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PLOT_CARD_TEXT,
  plotCardInfo,
  plotCardLabel,
  plotCardPlace,
  plotGrowthFraction,
} from '../public/js/garden-plot-card.js?v=f9f6d739';
import { GARDEN_WATER_MS, createGarden, plotClickAction, plotStageMs } from '../public/js/garden.js?v=4e573b5b';
import { getVerbsFor } from '../public/content.js?v=a1a1613f';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const NOW = 10_000_000;

function bed(gardenType = 'default') {
  return createGarden({ cols: 2, rows: 1, gardenType });
}
function plotIn(garden, fields) {
  return Object.assign(garden.plots['1-1'], { state: 'clean', seed: null, wet: false, fertilized: false }, fields);
}
const wet = (left = GARDEN_WATER_MS) => ({ wet: true, wetAt: NOW - (GARDEN_WATER_MS - left), wetPace: 10 });

describe('#793 the plot card says what a click does (GardenPlotDetails.as show 101-183)', () => {
  it('each title and tip, in the click\'s order', () => {
    const g = bed();
    const tools = { hoe: 1, watering_can: 1, seed_spinach: 2, guano: 1 };
    const cases = [
      [{ state: 'crop', seed: 'seed_spinach' }, 'harvest'],
      [{ state: 'dirty' }, 'clear'],
      [{ state: 'clean', ...wet() }, 'plant'],
      [{ state: 'clean' }, 'water'],
      [{ state: 'seeds', seed: 'seed_spinach', stageStartedAt: NOW, pace: 10, ...wet() }, 'fertilize'],
      [{ state: 'seeds', seed: 'seed_spinach', stageStartedAt: NOW, pace: 10, fertilized: true, ...wet(GARDEN_WATER_MS * 0.99) }, 'none'],
    ];
    for (const [fields, action] of cases) {
      const plot = plotIn(g, fields);
      const info = plotCardInfo(plot, tools, { garden: g, now: NOW });
      assert.equal(info.action, action, JSON.stringify(fields));
      assert.equal(info.title, PLOT_CARD_TEXT[action].title);
      assert.equal(info.tip, PLOT_CARD_TEXT[action].tip);
      assert.equal(info.error, false);
      // The card names the click's action (js/garden.js plotClickAction, the same order).
      assert.equal(plotClickAction(plot, tools, { garden: g, now: NOW }).action, action === 'none' ? null : action);
    }
    assert.equal(PLOT_CARD_TEXT.fertilize.title, 'Fertilize this plot (1 Guano)');
    assert.equal(PLOT_CARD_TEXT.fertilize.tip, 'Uses 1 Guano to speed up the growing');
  });

  it('a missing tool or seed turns the tip red with the client\'s line', () => {
    const g = bed();
    const say = (fields, inv, gb = g) => plotCardInfo(plotIn(gb, fields), inv, { garden: gb, now: NOW });
    assert.deepEqual([say({ state: 'dirty' }, {}).tip, say({ state: 'dirty' }, {}).error], ['You need a Hoe!', true]);
    assert.equal(say({ state: 'clean' }, {}).tip, 'Get a Watering Can!');
    assert.equal(say({ state: 'clean', ...wet() }, {}).tip, 'You need crop seeds!');
    const herb = bed('herb');
    assert.equal(say({ state: 'clean', ...wet() }, { seed_spinach: 1 }, herb).tip, 'You need herb seeds!');
    // Without Guano a growing, watered plot is "All good" (the fertilize branch needs it in the pack).
    assert.equal(say({ state: 'shoots', seed: 'seed_spinach', stageStartedAt: NOW, pace: 10, ...wet() }, {}).action, 'none');
    g.depleted = true;
    assert.equal(say({ state: 'clean', ...wet() }, { seed_spinach: 1 }).title, 'Depleted plot');
  });

  it('the bars: water left of a full watering, growth of both stages; a crop full', () => {
    const g = bed();
    const plot = plotIn(g, { state: 'seeds', seed: 'seed_spinach', pace: 10, ...wet(GARDEN_WATER_MS / 4) });
    const first = plotStageMs(plot, 'seeds');
    const second = plotStageMs(plot, 'shoots');
    plot.stageStartedAt = NOW - first / 2;
    const info = plotCardInfo(plot, {}, { garden: g, now: NOW });
    assert.ok(Math.abs(info.water - 0.25) < 1e-9);
    assert.ok(Math.abs(info.growth - first / 2 / (first + second)) < 1e-9);
    plot.state = 'shoots';
    plot.stageStartedAt = NOW - second / 2;
    assert.ok(Math.abs(plotGrowthFraction(plot, NOW) - (first + second / 2) / (first + second)) < 1e-9);
    assert.equal(plotGrowthFraction({ state: 'crop' }, NOW), 1);
    assert.equal(plotGrowthFraction({ state: 'dirty' }, NOW), 0);
    assert.equal(plotCardInfo(plotIn(g, { state: 'clean' }), {}, { garden: g, now: NOW }).water, 0);
  });

  it('the name under the bars (include/garden.js getPlotStatus 1155-1210)', () => {
    assert.equal(plotCardLabel({ state: 'seeds', seed: 'seed_spinach' }), 'Spinach Seeds');
    assert.equal(plotCardLabel({ state: 'crop', seed: 'seed_spinach' }), 'Spinach');
    assert.equal(plotCardLabel({ state: 'dirty' }), 'A Dirty Plot');
    assert.equal(plotCardLabel({ state: 'clean', wet: true }), 'A Wet Plot');
    assert.equal(plotCardLabel({ state: 'clean' }), 'A Clean Plot');
  });

  it('placed centred on the plot, 30 below the bed; above the bed when the pack is in the way', () => {
    const size = { w: 140, h: 80 };
    const room = { w: 1000, floor: 600, top: 50, left: 8, right: 8 };
    const plot = { left: 300, right: 340 };
    assert.deepEqual(plotCardPlace({ plot, bed: { top: 300, bottom: 400 }, size, room }), { x: 250, y: 430, below: true });
    assert.deepEqual(plotCardPlace({ plot, bed: { top: 300, bottom: 400 }, size, room, scale: 2 }), { x: 250, y: 460, below: true });
    const high = plotCardPlace({ plot, bed: { top: 440, bottom: 540 }, size, room });
    assert.equal(high.below, false);
    assert.equal(high.y, 440 - 8 - 80);
    assert.equal(plotCardPlace({ plot: { left: 0, right: 20 }, bed: { top: 300, bottom: 400 }, size, room }).x, 8);
    // Above the bed, the avatar standing at it stays in sight: the card goes over its head.
    const avoid = { left: 300, right: 340, top: 300, bottom: 540 };
    assert.equal(plotCardPlace({ plot, bed: { top: 440, bottom: 540 }, size, room, avoid }).y, 300 - 8 - 80);
  });
});

describe('#793 the game shows the card on hover and while tending', () => {
  const game = read('public/game.js');
  it('game.js keeps a plot card, fed by plotCardInfo, on the hovered plot or the lit one', () => {
    assert.match(game, /from '\.\/js\/garden-plot-card\.js/);
    assert.match(game, /function syncPlotCard\(/);
    assert.match(game, /plotCardInfo\(/);
    assert.match(game, /gardenTendPlot\(\)/);
  });
  it('both skins style it', () => {
    assert.match(read('public/style.css'), /\.plot-card\b/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\][^{]*\.plot-card\b/);
  });
});

describe('#793 Plant always asks which seed, as Glitch did', () => {
  const target = () => {
    const garden = bed();
    plotIn(garden, {});
    return { classId: 'garden_plot', label: 'Plot 1-1', state: { garden, plotKey: '1-1', plot: garden.plots['1-1'], gardenEntity: {} } };
  };
  it('one kind of seed: the Plant row opens the seed choice (never plants the first at once)', () => {
    const plant = getVerbsFor(target(), { inv: { seed_spinach: 2 }, pc: { energy: 500, mood: 50, imaginationUpgrades: [] } }).find((v) => v.id === 'plant');
    assert.equal(plant.picker, 'plant');
    assert.equal(plant.enabled, true);
  });
});
