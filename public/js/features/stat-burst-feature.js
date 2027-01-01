/**
 * The player's meters as they move: a white circle and the amount at the one that changed (I1083,
 * js/stat-burst.js), the numbers counting to the new amount (I1084, js/stat-roll.js) and whose face
 * Classic's portrait shows (I1085, js/mood-face.js).
 *
 * It only watches: each frame it reads the player's own numbers, so whatever changed them (a quoin,
 * a verb, a shop, a ticket, dying) shows without telling this file. Left silent: the first numbers of
 * a page (a save loading), and the energy and mood an idle minute drains (features/energy-decay and
 * mood-decay publish what they took), which Glitch lost quietly too.
 *
 * QA: &statdemo=imagination:1,energy:-4,mood:1 changes the meters 3 s after the start (a number with
 * = sets it first: energy=72:-4); &statevery=5000 repeats it. window.groddleStats('mood:-60') then
 * does any other. Data: statBursts (how many popped), statBurstLast ("energy:-4").
 */
import { createStatWatch, mountStatBursts, STATS } from '../stat-burst.js?v=04a59511';
import { reducedMotion, statRollsLive } from '../stat-roll.js?v=6efb69a0';
import { setFaceLook } from '../mood-face.js?v=204c8f12';
import { forceMetabolic } from '../metabolics.js?v=48f784bf';
import { streetCardUp } from '../screen-fx.js?v=d2984d00';

/** What moves in the first second is the page settling (a save's catch-up, a demo's kit), not news. */
const SETTLE_MS = 1000;
/** A burst a loading card covers sooner than this was not seen. */
const SEEN_MS = 1000;

let watch = createStatWatch();
let bursts = null;
/** Changes the street's loading card hid, shown once it has gone: what it covers, a ride's fare, would never be seen. */
let hidden = [];
let recent = [];
let startedAt = 0;
let canvas = null;
let popped = 0;
let drained = { energy: '', mood: '' };
let demo = null;

const whole = (v) => Math.round(Number(v) || 0);
/** The numbers as the meters write them (js/ui/topbar.js), so a burst is always what the meter moved. */
function metersOf(pc) {
  return { energy: whole(pc.energy), mood: whole(pc.mood), imagination: Math.floor(Number(pc.imagination) || 0), currants: Math.floor(Number(pc.currants) || 0) };
}

/** What the two idle drains took since the last frame. */
function quietLoss() {
  const d = canvas?.dataset;
  if (!d) return {};
  const out = {};
  if (d.energyLossTicks !== drained.energy) out.energy = Number(d.energyLossLast) || 0;
  if (d.moodDecayTicks !== drained.mood) out.mood = Number(d.moodDecayLast) || 0;
  drained = { energy: d.energyLossTicks, mood: d.moodDecayTicks };
  return out;
}

/** PURE: one burst a meter, its amounts added up. */
export function mergeBursts(list) {
  const sum = new Map();
  for (const b of list) sum.set(b.stat, (sum.get(b.stat) || 0) + b.delta);
  return [...sum].filter(([, delta]) => delta).map(([stat, delta]) => ({ stat, delta }));
}

/** PURE: "energy=72:-4,mood:1" -> [{ stat, set, by }]. */
export function parseStatDemo(spec) {
  return String(spec || '').split(',').map((part) => {
    const m = /^(\w+)(?:=(\d+))?(?::([+-]?\d+))?$/.exec(part.trim());
    return m && STATS.includes(m[1]) ? { stat: m[1], set: m[2] === undefined ? null : Number(m[2]), by: Number(m[3] || 0) } : null;
  }).filter(Boolean);
}

function applyDemo(engine, rows, key) {
  if (engine.mode === 'multiplayer') return;
  for (const row of rows) {
    const n = row[key];
    if (n === null || (key === 'by' && !n)) continue;
    const now = metersOf(engine.pc)[row.stat];
    const to = Math.max(0, key === 'set' ? n : now + n);
    if (row.stat === 'energy' || row.stat === 'mood') forceMetabolic(engine.pc, row.stat, to);
    else if (row.stat === 'imagination') engine.pc.imagination = to;
    else {
      const purseQA = to;
      engine.pc.currants = Math.max(0, Math.floor(Number(purseQA) || 0));
    }
  }
  engine.updateHud?.();
}

export const statBurstFeature = {
  id: 'stat-burst',

  init(engine) {
    setFaceLook(() => engine.playerAppearance?.vector);
    // The demo sets a player's own numbers, the purse too: solo only, whatever the address says.
    if (engine.mode === 'multiplayer') return;
    const spec = engine.param('statdemo');
    if (spec === null || spec === undefined) return;
    demo = { rows: parseStatDemo(spec), every: Number(engine.param('statevery')) || 0, at: 0, set: false };
    globalThis.groddleStats = (words) => {
      const rows = parseStatDemo(words);
      applyDemo(engine, rows, 'set');
      applyDemo(engine, rows, 'by');
    };
  },

  onTick(dtMs, now, engine) {
    if (!engine.started || !engine.pc) return;
    if (!startedAt) startedAt = now;
    if (canvas !== engine.canvas) {
      canvas = engine.canvas;
      // Told of every bubble's amounts, the same ones twice running too.
      if (canvas && typeof MutationObserver === 'function') {
        new MutationObserver(() => {
          if (!reducedMotion()) watch.bubble(canvas.dataset.lastSpeechSlugRow, Date.now());
        }).observe(canvas, { attributes: true, attributeFilter: ['data-last-speech-slug-row'] });
      }
    }
    const quiet = quietLoss();
    if (demo && !demo.set) {
      demo.set = true;
      applyDemo(engine, demo.rows, 'set');
    }
    if (now - startedAt < SETTLE_MS) {
      watch.reset();
      watch.step(metersOf(engine.pc), now);
      return;
    }
    statRollsLive(true);
    let due = watch.step(metersOf(engine.pc), now, quiet);
    if (due.length || hidden.length || recent.length) {
      if (streetCardUp()) {
        hidden = mergeBursts([...hidden, ...recent, ...due]);
        recent = [];
        return;
      }
      due = mergeBursts([...hidden, ...due]);
      hidden = [];
      recent = recent.filter((b) => now - b.at < SEEN_MS);
      bursts ||= mountStatBursts({ still: reducedMotion });
    }
    for (const { stat, delta } of due) {
      if (!bursts.pop(stat, delta)) continue;
      popped += 1;
      recent.push({ stat, delta, at: now });
      engine.setData('statBursts', popped);
      engine.setData('statBurstLast', `${stat}:${delta}`);
    }
    if (demo && now - startedAt >= 3000 && (!demo.at || (demo.every && now - demo.at >= demo.every))) {
      demo.at = now;
      applyDemo(engine, demo.rows, 'by');
    }
  },

  /** A save took the place of these numbers: the next ones are only remembered. */
  restore() {
    watch.reset();
  },

  /** Tests. */
  _reset() {
    watch = createStatWatch();
    bursts = null;
    hidden = [];
    recent = [];
    startedAt = 0;
    canvas = null;
    popped = 0;
    drained = { energy: '', mood: '' };
    demo = null;
  },
};
