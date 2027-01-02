/**
 * #793: the plot card, Glitch's GardenPlotDetails.as (glitch-client view/ui/garden), shown by
 * GardenView.as highlightPlot 395-431 over the plot under the pointer, or the plot lit while tending
 * from the keyboard. It says what a click on the plot will do (a title and a tip, the tip red when the
 * tool or seed is missing) and shows the plot's water and growth bars and its name.
 *
 * Its titles come in plotClickAction's order (js/garden.js, GardenView.as onPlotClick 476-528), so the
 * card always names the click's action: harvest, clear, (depleted), plant, water, fertilize, all good.
 *
 * When it shows and goes (GardenView.as):
 * - the pointer over a plot, only after the mouse moved in the last second (onPlotMouseOver 393-398);
 *   the plot lit while tending (is_tending's highlightPlot 727, onKeyDown 670);
 * - it fades in over 0.1 s (424) and, when the pointer leaves or tending stops, fades out over 0.3 s
 *   after 0.5 s (447-448, 727-728); a new plot in the meantime takes it at once (423).
 * - only for a player who may work the bed (is_owner 387-396).
 * Placed as highlightPlot 410-421: centred on the plot, 30 px below the bed's foot, kept off the left edge.
 * The remake keeps it off the pack too (it goes above the bed when there is no room below).
 *
 * Phones have no hover: the card follows the plot lit while tending (Act, then the stick), as the
 * client's followed the keyboard's, and a tap on a plot (which acts at once, G1305) shows its card for
 * TAP_MS, as a tap shows a name tip (js/world-name-tip.js).
 */

import {
  FERTILIZE_TEXT,
  GARDEN_FERTILIZER,
  GARDEN_FERTILIZE_PERC,
  SEED_CATALOG,
  hasHoe,
  hasWateringCan,
  plantSeedChoices,
  plotClickOpensMenu,
  plotNeedsWater,
  plotStageMs,
  plotWaterFraction,
  plotWaterLeftMs,
  stageElapsedMs,
} from './garden.js?v=4e573b5b';
import { ITEM_CATALOG, countItem } from './inventory.js?v=f2b875a0';

export { TAP_MS } from './world-name-tip.js?v=78a0ca81';

/** GardenPlotDetails.as 101-183: each title with its tip. */
export const PLOT_CARD_TEXT = Object.freeze({
  harvest: Object.freeze({ title: 'Harvest this plot!', tip: 'Get them goodies' }),
  clear: Object.freeze({ title: 'Clear this plot', tip: 'Hoe that mess', error: 'You need a Hoe!' }),
  depleted: Object.freeze({ title: 'Depleted plot', tip: 'Nothing gonna grow' }),
  plant: Object.freeze({ title: 'Plant some seeds', tip: 'Make things grow' }),
  water: Object.freeze({ title: 'Water this plot', tip: 'Nourish the soil', error: 'Get a Watering Can!' }),
  // I1382: a click on a growing plot that is still wet opens its menu (js/garden.js plotClickOpensMenu).
  topUp: Object.freeze({ title: 'Still wet', tip: 'You can top it up' }),
  fertilize: Object.freeze({ title: FERTILIZE_TEXT.tipOk, tip: 'Uses 1 Guano to speed up the growing' }),
  none: Object.freeze({ title: 'All good', tip: 'Nothing to do' }),
});

/** GardenView.as 424, 448: the fade in, and the fade out with its wait. */
export const PLOT_CARD_FADE_IN_MS = 100;
export const PLOT_CARD_FADE_OUT_MS = 300;
export const PLOT_CARD_FADE_DELAY_MS = 500;
/** GardenView.as 396: a plot under a pointer that has not moved for a second shows nothing. */
export const PLOT_CARD_MOUSE_IDLE_MS = 1000;
/** GardenView.as 410: the card's top, below the bed's foot (client px = world px). */
export const PLOT_CARD_GAP = 30;

/** GardenPlotDetails.as 153: "You need herb seeds!" on an herb bed, "crop" on the rest. */
export function plotCardSeedLine(gardenType = 'default') {
  return `You need ${gardenType === 'herb' ? 'herb' : 'crop'} seeds!`;
}

/**
 * include/garden.js getPlotStatus 1155-1210: the plot's name under the bars. Seeds and shoots are the
 * seed's name_plural, a crop the crop's name_single, else A Dirty / Wet / Clean Plot ("Plot" for a
 * depleted bed's plot, which is none of those).
 */
export function plotCardLabel(plot, garden = null) {
  const seed = plot?.seed ? SEED_CATALOG[plot.seed] : null;
  if (seed && (plot.state === 'seeds' || plot.state === 'shoots')) {
    return ITEM_CATALOG[seed.seedId]?.namePlural || `${seed.label}s`;
  }
  if (seed && plot.state === 'crop') return ITEM_CATALOG[seed.cropId]?.label || seed.cropLabel || seed.label;
  if (plot?.state === 'dirty') return 'A Dirty Plot';
  if (plot?.wet) return 'A Wet Plot';
  if (plot?.state === 'clean' && !garden?.depleted) return 'A Clean Plot';
  return 'Plot';
}

/**
 * GardenPlotDetails.as show 81-99: the growth bar, the share of the crop's whole grow time (both
 * stages) gone; full on a ripe plot, empty on the rest.
 */
export function plotGrowthFraction(plot, now = Date.now()) {
  if (plot?.state === 'crop') return 1;
  if (plot?.state !== 'seeds' && plot?.state !== 'shoots') return 0;
  const first = plotStageMs(plot, 'seeds');
  const total = first + plotStageMs(plot, 'shoots');
  if (!(total > 0)) return 0;
  const done = (plot.state === 'shoots' ? first : 0) + Math.min(plotStageMs(plot), stageElapsedMs(plot, now));
  return Math.max(0, Math.min(1, done / total));
}

/**
 * PURE (#793): what the card says about one plot, GardenPlotDetails.as show 76-183.
 * @returns {{ action: string, title: string, tip: string, error: boolean, water: number,
 *   waterLeftMs: number, growth: number, label: string }}
 */
export function plotCardInfo(plot, inv, { garden = null, gardenType = garden?.gardenType || 'default', now = Date.now() } = {}) {
  const say = (action, error = '', words = action) => {
    const text = PLOT_CARD_TEXT[words];
    return {
      action,
      title: text.title,
      tip: error || text.tip,
      error: Boolean(error),
      water: plotWaterFraction(plot, now),
      waterLeftMs: plotWaterLeftMs(plot, now),
      growth: plotGrowthFraction(plot, now),
      label: plotCardLabel(plot, garden),
    };
  };
  if (!plot) return say('none');
  if (plot.state === 'crop') return say('harvest');
  if (plot.state === 'dirty') return say('clear', hasHoe(inv) ? '' : PLOT_CARD_TEXT.clear.error);
  if (plot.state === 'clean' && garden?.depleted) return say('depleted');
  if (plot.state === 'clean' && plotWaterLeftMs(plot, now) > 0) {
    return say('plant', plantSeedChoices(inv, gardenType).length ? '' : plotCardSeedLine(gardenType));
  }
  if ((plot.state === 'clean' || plot.state === 'seeds' || plot.state === 'shoots') && plotNeedsWater(plot, now, garden)) {
    return say('water', hasWateringCan(inv) ? '' : PLOT_CARD_TEXT.water.error, plotClickOpensMenu(plot, now) ? 'topUp' : 'water');
  }
  if ((plot.state === 'seeds' || plot.state === 'shoots') && !plot.fertilized
    && countItem(inv, GARDEN_FERTILIZER) > 0 && plotWaterFraction(plot, now) >= GARDEN_FERTILIZE_PERC) {
    return say('fertilize');
  }
  return say('none');
}

/**
 * PURE (#793): where the card goes, in px of #game-root. GardenView.as highlightPlot 410-421: centred
 * on the plot, PLOT_CARD_GAP (times the stage's scale) below the bed's foot, no further left than the
 * side room. The remake also keeps it off the right side and off the pack (above the bed when it would reach it).
 * @param {{ plot: {left:number,right:number}, bed: {top:number,bottom:number}, size: {w:number,h:number},
 *   room: {w:number, floor:number, top?:number, left?:number, right?:number}, scale?: number }} o
 */
export function plotCardPlace({ plot, bed, size, room, scale = 1, avoid = null }) {
  const gap = PLOT_CARD_GAP * scale;
  const left = room.left ?? 8;
  const right = room.right ?? 8;
  const top = room.top ?? 0;
  const x = Math.round(Math.max(left, Math.min((plot.left + plot.right) / 2 - size.w / 2, room.w - right - size.w)));
  let y = bed.bottom + gap;
  let below = true;
  if (y + size.h > room.floor) {
    below = false;
    y = bed.top - 8 * scale - size.h;
    // Above the bed it would hide the avatar tending it (`avoid`): above the avatar's head instead.
    const hits = avoid && avoid.left < x + size.w && avoid.right > x && avoid.top < y + size.h && avoid.bottom > y;
    if (hits && avoid.top - 8 * scale - size.h >= top) y = avoid.top - 8 * scale - size.h;
    if (y < top) y = Math.max(top, room.floor - size.h);
  }
  return { x, y: Math.round(y), below };
}

/** A bar's width; the stylesheets give it the client's 5 px least and hide it at 0 (ProgressBar.as update 150-165). */
function barWidth(f) {
  return `${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%`;
}

/**
 * The card's element (one for the page, in #game-root): title, tip, water bar, growth bar, plot name.
 * Both skins style it (style.css Modern, css/classic.css Classic: GardenPlotDetails' white card).
 */
export function createPlotCard(doc = globalThis.document) {
  let el = null;
  let hideTimer = 0;
  const parts = {};
  function build() {
    if (el?.isConnected) return el;
    const root = doc.getElementById('game-root') || doc.body;
    el = doc.createElement('div');
    el.id = 'plot-card';
    el.className = 'plot-card';
    el.setAttribute('role', 'tooltip');
    el.hidden = true;
    el.innerHTML = '<p class="plot-card-title"></p><p class="plot-card-tip"></p>'
      + '<span class="plot-card-bar is-water"><i></i></span><span class="plot-card-bar is-growth"><i></i></span>'
      + '<p class="plot-card-label"></p>';
    parts.title = el.querySelector('.plot-card-title');
    parts.tip = el.querySelector('.plot-card-tip');
    parts.water = el.querySelector('.is-water i');
    parts.growth = el.querySelector('.is-growth i');
    parts.label = el.querySelector('.plot-card-label');
    root.appendChild(el);
    return el;
  }
  function fill(info) {
    build();
    if (parts.title.textContent !== info.title) parts.title.textContent = info.title;
    if (parts.tip.textContent !== info.tip) parts.tip.textContent = info.tip;
    parts.tip.classList.toggle('is-error', Boolean(info.error));
    if (parts.label.textContent !== info.label) parts.label.textContent = info.label;
    const water = barWidth(info.water);
    const growth = barWidth(info.growth);
    if (parts.water.style.width !== water) parts.water.style.width = water;
    if (parts.growth.style.width !== growth) parts.growth.style.width = growth;
    parts.water.parentElement.classList.toggle('is-empty', !(info.water > 0));
    parts.growth.parentElement.classList.toggle('is-empty', !(info.growth > 0));
    el.dataset.action = info.action;
  }
  return {
    get el() { return build(); },
    /** Fills the card and fades it in (a card fading out comes back at once, GardenView.as 423). */
    show(info) {
      fill(info);
      clearTimeout(hideTimer);
      hideTimer = 0;
      if (el.hidden) {
        el.hidden = false;
        el.classList.remove('is-shown');
        void el.offsetWidth;
      }
      el.classList.add('is-shown');
    },
    /** New numbers on a card already up. */
    update(info) {
      if (el && !el.hidden) fill(info);
    },
    place({ x, y, below }) {
      build();
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.classList.toggle('is-above', !below);
    },
    size() {
      build();
      return { w: el.offsetWidth, h: el.offsetHeight };
    },
    /** Fades out after its wait (now: at once, with nothing left behind). */
    hide({ now = false } = {}) {
      if (!el || el.hidden) return;
      el.classList.remove('is-shown');
      clearTimeout(hideTimer);
      const done = () => {
        hideTimer = 0;
        el.hidden = true;
      };
      if (now) done();
      else hideTimer = setTimeout(done, PLOT_CARD_FADE_DELAY_MS + PLOT_CARD_FADE_OUT_MS);
    },
    get shown() {
      return Boolean(el && !el.hidden && el.classList.contains('is-shown'));
    },
  };
}
