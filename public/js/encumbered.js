/**
 * Encumbered (I780, Austin 2026-12-24, ours; a Testers' Lab opt-in, off unless a tester turns it on): while the
 * magic rock holds what your full pack could not take, you walk and jump at half, as Pooped does
 * (js/hell.js HELL_BUFFS), and the rock in the pack row opens a menu to drop what it holds.
 *
 * Only what can be put down here weighs you down: a rock holding nothing but quest items and the like never slows
 * anyone, for they would have no way out of it.
 *
 * Pure rules and words. No DOM. features/encumbered-feature.js runs them.
 */
import { HELL_BUFFS } from './hell.js?v=28a3c81f';
import { layoutHeld, splitStacks } from './pack-slots.js?v=6fbee0de';
import { testerLabAllowed } from './tester-lab.js?v=01482d9d';

export const ENCUMBERED_FEATURE_ID = 'encumbered';

/** How many stacks go down at a time: the drop queue takes 12 (js/drops-mp.js DROP_QUEUE_MAX). */
export const DROP_AT_ONCE = 8;

export const ENCUMBERED_TEXT = Object.freeze({
  name: 'Encumbered',
  desc: 'You are carrying more than your pack can hold, so you walk and jump at half speed. Click the magic rock beside your pack to drop what it holds, or make room in your pack.',
  until: 'half speed until you lighten your rock',
  start: 'You are encumbered! Your magic rock is holding too much, so you walk and jump at half speed. Click the rock to drop things, or make room in your pack.',
  end: 'Your load is lighter. You are back to full speed.',
  title: 'Your magic rock is holding',
  dropAll: 'Drop it all here',
  dropAllTip: 'Puts everything on the ground at your feet.',
  dropSomeTip: 'Puts down everything it can. The rest stays with your rock.',
  dropNoneTip: 'Nothing it holds can be dropped here.',
  dropKind: (name) => `Drop ${name}`,
  dropKindTip: 'Puts it on the ground at your feet.',
  shared: 'Anyone here can pick it up.',
  keep: (name) => `Keeping ${name}`,
  ownWay: 'It has to be placed from your pack. Make room for it there.',
  bagKept: 'This bag was renamed or sorted. Make room for it in your pack.',
  hidden: "This item can't be dropped.",
  enabledToast: 'Encumbered enabled! When your magic rock holds things, you slow down. Click the rock to drop them.',
  disabledToast: 'Encumbered disabled. Your magic rock carries things for free again.',
});

let on = false;

export const encumberedChoice = () => ({ on });
export function setEncumberedChoice(next) {
  on = next === true;
  return encumberedChoice();
}

/** Whether this player may turn it on, and has (or solo QA: ?encumbered=1). */
export function encumberedEnabled(engine) {
  if (!engine) return false;
  if (engine.mode !== 'multiplayer' && String(engine.param?.('encumbered') || '') === '1') return true;
  return on && testerLabAllowed(engine);
}

/**
 * What the magic rock holds, a row a class: { cls, n, free, bags, why }. `free` is how many of them can be put
 * down here and `why` what keeps the rest (none free). `block(cls)` is Drop's own reason for the class, or ''.
 * Drops still waiting for the server's answer are off it already (`held`, `marks`: layoutHeld).
 */
export function rockRows(layout, { held = null, marks = [], block = () => '' } = {}) {
  if (!layout) return [];
  const view = layoutHeld(layout, held, marks);
  const kept = new Map((layout.prefs?.bags || []).map((b) => [b.key, b]));
  return Object.entries(view.rock || {}).filter(([, n]) => n > 0).map(([cls, n]) => {
    const own = (view.rockBags || []).filter((b) => b.cls === cls);
    // A bag's name and sort would be lost on the shared ground, so such a bag waits for a slot.
    const bags = own.filter((b) => !b.name && !kept.get(b.key)?.sort).map((b) => b.key);
    const why = block(cls) || (own.length && !bags.length ? ENCUMBERED_TEXT.bagKept : '');
    return { cls, n, free: why ? 0 : own.length ? bags.length : n, bags, why };
  });
}

/** Whether these rows slow you: something in them can be put down here. */
export const weighsDown = (rows) => rows.some((r) => r.free > 0);

/** The multipliers: half, as Pooped's; nothing more while Pooped already halves them. */
export function encumberedPhysics(active, pooped) {
  return active && !pooped ? HELL_BUFFS.pooped.physics : null;
}

/**
 * The stacks to put down next, at most `most`: { cls, n, bag? }. `want` ({ class: n }) is what was asked for; what
 * arrived since stays.
 */
export function dropPlan(rows, want, stackMax, most = DROP_AT_ONCE) {
  const out = [];
  for (const r of rows) {
    const n = Math.min(r.free, Math.max(0, Math.floor(Number(want?.[r.cls]) || 0)));
    if (n < 1) continue;
    if (r.bags.length) for (const bag of r.bags.slice(0, n)) out.push({ cls: r.cls, n: 1, bag });
    else for (const k of splitStacks(n, stackMax(r.cls))) out.push({ cls: r.cls, n: k });
  }
  return out.slice(0, most);
}
