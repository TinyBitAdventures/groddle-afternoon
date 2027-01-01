/**
 * I1073: the project bubble over each worn-out thing in a yard (a garden, a Patch, a rock, a Peat Bog, a
 * Barnacle Pod...): "Project available", or how far along its repair is, and a click opens the repair's
 * window. Glitch gave its depleted protos the same bubble as a street's projects (glitch-client
 * port/JobManager.as 100-125, JobActionIndicatorView.as), so this is js/job-indicator.js, placed.
 *
 * homes-feature puts them over your own yard; home-street-mp-feature over a friend's, for the repairs the
 * site says this visitor may help with (HomeStreet.php restores), so nobody is asked to one they can't do.
 */
import { createJobIndicator, jobIndicatorView } from './job-indicator.js?v=eb621a81';

/** From a thing's top to the bubble's pointer, and between two bubbles one over the other. */
export const REPAIR_BUBBLE = Object.freeze({ lift: 8, gap: 6, readMs: 250 });

/** What a repair's bubble says now, or null for none (not known yet, or done). `api`: street-jobs-feature projectApi. */
export function repairView(api, job, { now = Date.now(), still = false } = {}) {
  const status = api.status(job);
  if (!status) return null;
  const view = jobIndicatorView(status, { phases: api.catalog()?.jobs?.[job]?.phases?.length || 1, perc: api.percent(job), now });
  // Asked for less motion: the percent alone, not taking turns with "Project available".
  return view && still && view.alt ? { ...view, alt: '', key: `${view.key}|still` } : view;
}

/**
 * Where each bubble's pointer goes so that close ones never cover each other: left to right, one that
 * would lie on another goes up over it. `rows` [{ x, tip, w, h }] in world px; returns their tips.
 */
export function spreadBubbles(rows, gap = REPAIR_BUBBLE.gap) {
  const tips = rows.map((r) => r.tip);
  const set = [];
  for (const i of rows.map((_, n) => n).sort((a, b) => rows[a].x - rows[b].x || a - b)) {
    const r = rows[i];
    for (let moved = true; moved;) {
      moved = false;
      for (const s of set) {
        if (Math.abs(s.x - r.x) < (s.w + r.w) / 2 + gap && tips[i] - r.h < s.tip + gap && s.tip - s.h < tips[i] + gap) {
          tips[i] = s.tip - s.h - gap;
          moved = true;
        }
      }
    }
    set.push({ ...r, tip: tips[i] });
  }
  return tips;
}

/**
 * The bubbles of one yard. `show(engine, rows)`: [{ job, x, top }], a project's id, the middle of its thing and
 * the thing's top; what was there before goes. `tick(now, away)` each frame: reads the projects four
 * times a second, and hides them all while `away`. `clear()` when the yard goes.
 */
export function createRepairBubbles({ api, open, still = () => false }) {
  let engine = null;
  let list = [];
  let readAt = -Infinity;
  const clear = () => {
    for (const b of list) b.bubble.destroy();
    list = [];
  };
  return {
    clear,
    show(eng, rows) {
      clear();
      engine = eng;
      const { PIXI } = engine;
      // Where a street's bubbles are: in front of you too, or standing at your garden hides its words.
      const layer = engine.fxLayer || engine.entityLayer;
      if (!PIXI || !layer) return;
      list = rows.map(({ job, x, top }) => {
        const bubble = createJobIndicator(PIXI, { onClick: () => open(engine, job) });
        bubble.root.label = 'job-indicator-repair';
        bubble.root.x = Math.round(x);
        bubble.root.visible = false;
        layer.addChild(bubble.root);
        return { job, x, top, bubble, view: null };
      });
      readAt = -Infinity;
    },
    tick(away = false, now = Date.now()) {
      if (!list.length) return;
      const read = Math.abs(now - readAt) >= REPAIR_BUBBLE.readMs;
      if (read) readAt = now;
      let moved = false;
      for (const b of list) {
        if (b.bubble.root.destroyed) continue;
        if (read) b.view = repairView(api, b.job, { now, still: still() });
        const was = b.bubble.view?.key || '';
        b.bubble.update(away ? null : b.view, now);
        if ((b.bubble.view?.key || '') !== was) moved = true;
      }
      if (!moved) return;
      const shown = list.filter((b) => b.bubble.view);
      const tips = spreadBubbles(shown.map((b) => ({ x: b.x, tip: b.top - REPAIR_BUBBLE.lift, w: b.bubble.root.hitArea.width, h: b.bubble.root.hitArea.height })));
      shown.forEach((b, i) => { b.bubble.root.y = Math.round(tips[i]); });
    },
    /** What they say, for the tests and the page's own record: "job:words". */
    words: () => list.filter((b) => b.bubble.view).map((b) => `${b.job}:${b.bubble.view.main.join(' ')}`),
  };
}
