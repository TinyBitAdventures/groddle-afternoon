/**
 * Repairing tools one after another (#1955, I872; ours: Glitch repaired one tool from its own menu). Which tools
 * need it and what each costs, and the run itself, a second at a time (js/tools.js startToolRepair), so it can be
 * stopped between any two and keeps what it fixed. The window is js/ui/repair-window.js; the pack's own Repair
 * (game.js beginToolRepair) runs through the same runner.
 *
 * Costs and rules are Glitch's Tinkertool's (js/tools.js): this file adds only the list and the order.
 */

import {
  brokenToolIcon,
  findRepairCopy,
  finishToolRepair,
  getToolCondition,
  quoteToolRepair,
  repairEnergyRefusal,
  repairingTinkertool,
  startToolRepair,
  tickToolRepair,
  tinkertoolRefusal,
  toolCopies,
  toolRepairPlan,
} from './tools.js?v=4c56dd02';
import { energyMax } from './metabolics.js?v=48f784bf';
import { LOW_ENERGY_WARNING_PERCENT } from './hell.js?v=500c9a3c';

export const REPAIR_TEXT = Object.freeze({
  title: 'Repair',
  open: 'Repair all tools',
  openTip: 'Every worn tool in your pack and bags, to repair one by one or all at once',
  close: 'Close Repair (Esc)',
  pack: 'Your pack',
  broken: 'Broken',
  repair: 'Repair',
  waiting: 'Waiting',
  waitingTip: 'Next in line. Press to leave it out.',
  stop: 'Stop',
  done: 'Done',
  all: 'Repair all',
  stopAll: 'Stop all',
  none: 'Nothing needs repairing.',
  noSkill: 'You need to know Tinkering I to repair tools.',
  noTinkertool: 'You need a working Tinkertool to repair these.',
  byOther: 'Your other Tinkertool does the work.',
  selfSkill: 'Needs Tinkering III, or another Tinkertool',
  busyMaking: 'You are too busy making something.',
  energy: (n) => `${n} energy`,
  seconds: (n) => (n === 1 ? '1 second left' : `${n} seconds left`),
  tinkertool: (left, cap) => `Tinkertool: ${left} of ${cap} left.`,
  counts: (broken, worn) => [broken ? `${broken} broken` : '', worn ? `${worn} worn` : ''].filter(Boolean).join(', '),
  toGo: (n) => (n === 1 ? '1 more to go.' : `${n} more to go.`),
  total: (n, energy, have) => `${n === 1 ? 'It takes' : n === 2 ? 'Both take' : `All ${n} take`} ${energy} energy. You have ${have}.`,
  short: 'It stops when you run low.',
  low: 'Your energy is very low. Eat something, then go on.',
  running: (i, n) => `Repairing ${i} of ${n}. Eat if you run low.`,
  allDone: 'Everything is repaired.',
});

const TINKERTOOL = 'tinkertool';

/** How many broken tools a bag's line names before "and 2 more". */
const BAG_NAMES_SHOWN = 2;

/**
 * PURE (I1300, Austin 2026-12-31): why a bag has a red dot. `names`: the broken tools in it that can be mended, one
 * each. { note } for its hover tip, { line } under its open tray; null when none is broken.
 */
export function brokenBagWords(names) {
  const n = names?.length || 0;
  if (!n) return null;
  const note = n === 1 ? 'A tool in here is broken' : `${n} tools in here are broken`;
  const kinds = [...new Set(names)];
  const shown = kinds.slice(0, BAG_NAMES_SHOWN);
  const more = kinds.length - shown.length;
  const list = more ? `${shown.join(', ')} and ${more} more` : shown.join(' and ');
  return { note, line: `${note}: ${list}` };
}

/** PURE: does this line say a tool broke, or is broken (js/tools.js canUseTool, useToolCondition, and the verbs' own)? */
export function saysToolBroke(text) {
  return /You done broke your |has become broken, and must be repaired/.test(String(text || ''));
}

/**
 * The options a repair of this tool takes. A Tinkertool is mended by another that works, the least worn one, which pays
 * for it (Austin 2026-12-30); alone it mends itself, which takes Tinkering III. Ours: Glitch's Repair on a Tinkertool
 * was always its own (tinkertool.js handler 302-306), and the other did it only when dropped on it (G794).
 */
export function repairOpts(state, cls, copy) {
  if (cls !== TINKERTOOL) return { copy };
  let by = -1;
  toolCopies(state, TINKERTOOL).forEach((c, i, all) => {
    if (i !== copy && c.remaining >= 1 && (by < 0 || c.remaining > all[by].remaining)) by = i;
  });
  return by >= 0 ? { copy, by } : { copy };
}

/** PURE: what stands in the way of a repair right now ('' when it can start), in the pack menu's own words. */
function refusal(state, quote, opts, pc, making = false) {
  if (!quote.ok) return quote.reason === 'self_skill' ? REPAIR_TEXT.selfSkill : quote.reason === 'skill' ? REPAIR_TEXT.noSkill : REPAIR_TEXT.none;
  const tinker = repairingTinkertool(state, quote.classTsid, quote, opts);
  if (!tinker) return tinkertoolRefusal();
  if (!toolRepairPlan(quote, pc?.energy, { self: tinker.self, tinkertool: tinker.points }).ok) return repairEnergyRefusal(quote, pc);
  if (making) return REPAIR_TEXT.busyMaking;
  return '';
}

/**
 * PURE: the tools that a repair would help, of the pack's `stacks` ({ classTsid, copy, label, icon, where }): broken
 * ones first, then the most worn. A Tinkertool goes last: the others need it first. Each row: its key, name and
 * place, its wear, `energy` (what the whole repair takes), `step` (what it takes at a time) and `reason` (why it can't start now, or '').
 */
export function repairRows(state, stacks, { learned = [], pc = null, making = false } = {}) {
  const rows = [];
  for (const s of stacks || []) {
    const { classTsid: cls, copy } = s || {};
    if (!cls || !Number.isInteger(copy)) continue;
    const c = getToolCondition(state, cls, { copy });
    if (!c.tracked || !c.needsRepair || !c.repairable || c.copy !== copy) continue;
    const opts = repairOpts(state, cls, copy);
    const quote = quoteToolRepair(state, cls, learned, opts);
    // Every repair wears the Tinkertool, and with no way to mend it that would be on the list for good: only once it breaks.
    if (quote.reason === 'self_skill' && !c.broken) continue;
    const self = cls === TINKERTOOL && opts.by == null;
    // With all the energy and wear it could want. A Tinkertool that repairs itself ends a point short of full
    // (tinkertool.js onTick), so one there already has nothing to gain.
    const whole = quote.ok ? toolRepairPlan(quote, Infinity, { self }) : null;
    // One mended by another is left alone once it would gain no more than the other wears, or the two would take turns.
    if (whole && whole.points <= (opts.by != null ? whole.ticks : 0)) continue;
    rows.push({
      key: `${cls}:${copy}`,
      classTsid: cls,
      copy,
      label: s.label || c.label,
      icon: (c.broken && brokenToolIcon(cls)) || s.icon || '',
      wholeIcon: s.icon || '',
      where: s.where || REPAIR_TEXT.pack,
      remaining: c.remaining,
      capacity: c.capacity,
      percent: c.percent,
      broken: c.broken,
      energy: whole?.energy || 0,
      step: quote.energyPerTwoTicks || 0,
      reason: refusal(state, quote, opts, pc, making),
    });
  }
  const last = (r) => (r.classTsid === TINKERTOOL ? 1 : 0);
  return rows.sort((a, b) => last(a) - last(b) || Number(b.broken) - Number(a.broken) || a.percent - b.percent || a.label.localeCompare(b.label));
}

/** PURE: a worn tool's colour: `bad` broken or nearly, `low`, `mid`, `good`. */
export function wearTone({ broken, percent }) {
  return broken || percent <= 0 ? 'bad' : percent < 0.25 ? 'low' : percent < 0.5 ? 'mid' : 'good';
}

/** The most often the run does its ticks (ms): a quick repair does several at once. */
const STEP_MS = 100;

/**
 * Runs repairs, one at a time. `game` gives it the state as it is now ({ state(), pc(), learned(), hasTinkertool(),
 * rows() }) and hears of it: started({ run, plan, by }), ticked(run), ended(result, run, { stopped }), idle({ all, done, why }).
 *
 * repair(cls, copy, { by }): starts it, or puts it next in line while another runs; { ok } or why not ({ msg, reason }).
 * repairAll(): every row there is, in repairRows order, asked again after each, until none can start.
 */
export function createRepairRunner(game, { now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = (t) => clearTimeout(t) } = {}) {
  /** { run, startedAt, stepMs, ticked } */
  let live = null;
  let timer = null;
  let all = false;
  let done = 0;
  /** In line, and in Repair all those stopped by hand: { classTsid, copy, points, held, by }. */
  let line = [];
  let skipped = [];

  const ref = (cls, copy, by = null) => {
    const copies = toolCopies(game.state(), cls);
    return { classTsid: cls, copy, points: copies[copy]?.remaining ?? 0, held: copies.length, by };
  };
  /** Where a tool noted before is now (-1: gone from the pack). */
  const at = (r) => findRepairCopy(toolCopies(game.state(), r.classTsid).map((c) => c.remaining), r);
  const has = (list, cls, copy) => list.some((r) => r.classTsid === cls && at(r) === copy);

  function begin(cls, copy, by = null) {
    if (game.making?.()) return { ok: false, reason: 'making', msg: REPAIR_TEXT.busyMaking };
    const opts = by != null ? { copy, by } : repairOpts(game.state(), cls, copy);
    const out = startToolRepair(game.state(), cls, game.pc(), { ...opts, learned: game.learned(), hasTinkertool: game.hasTinkertool() });
    if (!out.ok) return out;
    live = { run: out.run, above: !low(0), startedAt: now(), stepMs: out.plan.durationMs / Math.max(1, out.plan.ticks), ticked: 0 };
    game.started?.(out);
    timer = later(step, Math.max(STEP_MS, live.stepMs));
    return { ok: true };
  }

  function step() {
    timer = null;
    if (!live) return;
    const due = Math.floor((now() - live.startedAt) / live.stepMs + 1e-6);
    let going = true;
    let spent = false;
    // A tab asleep for a while catches up here, as far as the energy goes.
    while (going && live.ticked < due) {
      live.ticked += 1;
      spent = tired(live.run.s.cost);
      going = !spent && tickToolRepair(game.state(), live.run, game.pc());
    }
    if (!going) {
      end(false, spent && !all);
      return;
    }
    game.ticked?.(live.run);
    timer = later(step, Math.max(STEP_MS, live.startedAt + (live.ticked + 1) * live.stepMs - now()));
  }

  function end(stopped, spent = false) {
    if (timer != null) cancel(timer);
    timer = null;
    const { run } = live;
    live = null;
    const result = finishToolRepair(game.state(), run);
    if (result.plan.ticks > 0) done += 1;
    if (all && stopped) skipped.push({ classTsid: run.classTsid, ...run.tool });
    game.ended?.(result, run, { stopped });
    if (spent) line = []; // the line ends where the energy does
    next(spent ? REPAIR_TEXT.low : '');
  }

  /** The next one in line, then with Repair all the first that can start. */
  function next(why = '') {
    while (!live && line.length) {
      const r = line.shift();
      const copy = at(r);
      if (copy >= 0 && low(0)) {
        why = REPAIR_TEXT.low;
        line = [];
        break;
      }
      const out = copy >= 0 ? begin(r.classTsid, copy, r.by) : { ok: true };
      if (!out.ok) why = out.msg || why;
      else if (live) live.many = true; // the last of a line is still one of several
    }
    if (!live && all) {
      const rows = left();
      for (const row of rows) {
        if (row.reason || tired(row.step) || !begin(row.classTsid, row.copy).ok) continue;
        return;
      }
      why = rows.some((row) => !row.reason) ? REPAIR_TEXT.low : rows[0]?.reason || '';
    }
    if (live) return;
    const was = { all, done, why };
    all = false;
    done = 0;
    skipped = [];
    game.idle?.(was);
  }

  /** Would `cost` take you to the energy you are warned about ("You are about to croak!", js/hell.js)? */
  const low = (cost) => ((Number(game.pc()?.energy) || 0) - cost) * 100 <= LOW_ENERGY_WARNING_PERCENT * energyMax(game.pc());
  /**
   * Repair all, and several in line (Austin 2026-12-29), stop short of it, so a few presses never take you there. One tool's own
   * Repair goes as far as Glitch's did, and so does one you began when already that low.
   */
  const tired = (cost) => (all || ((line.length > 0 || live?.many) && live?.above !== false)) && low(cost);

  /** What Repair all still has to do, the one under way left out. */
  function left() {
    return game.rows().filter((r) => !has(skipped, r.classTsid, r.copy) && !(live && live.run.classTsid === r.classTsid && live.run.tool.copy === r.copy));
  }

  return {
    repair(cls, copy, { by = null } = {}) {
      if (game.making?.()) return { ok: false, reason: 'making', msg: REPAIR_TEXT.busyMaking };
      if (!live) {
        skipped = [];
        return begin(cls, copy, by);
      }
      if (has(line, cls, copy) || (live.run.classTsid === cls && live.run.tool.copy === copy)) return { ok: false, reason: 'busy' };
      line.push(ref(cls, copy, by));
      return { ok: true, waiting: true };
    },
    /** Out of the line again. */
    leave(cls, copy) {
      const was = line.length;
      line = line.filter((r) => !(r.classTsid === cls && at(r) === copy));
      return line.length < was;
    },
    repairAll() {
      if (game.making?.()) {
        game.idle?.({ all: true, done: 0, why: REPAIR_TEXT.busyMaking });
        return false;
      }
      all = true;
      skipped = [];
      if (!live) next();
      return Boolean(live);
    },
    /** The one under way stops, keeping what it fixed; the next in line goes on. */
    stop() {
      if (!live) return false;
      end(true);
      return true;
    },
    stopAll() {
      line = [];
      all = false;
      return this.stop();
    },
    /**
     * What is going on: { classTsid, copy, seconds (left), all, index, total } or null. With Repair all, `index` of
     * `total` is where it is; the count follows what still needs it.
     */
    now() {
      if (!live) return null;
      const { run } = live;
      const planned = toolRepairPlan({ ...run.quote, condition: { ...run.quote.condition, remaining: run.tool.points } }, game.pc()?.energy, { self: run.self, tinkertool: run.tinker?.points });
      return {
        classTsid: run.classTsid,
        copy: run.tool.copy,
        seconds: Math.max(1, Math.ceil((planned.ticks * live.stepMs) / 1000)),
        all,
        index: done + 1,
        total: done + 1 + (all ? left().length : line.length),
      };
    },
    waiting: (cls, copy) => has(line, cls, copy),
    inLine: () => line.length,
  };
}
