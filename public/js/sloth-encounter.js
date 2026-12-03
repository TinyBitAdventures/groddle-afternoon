/**
 * The Sloth's encounter as Glitch played it (register G889, report #245): which of its
 * animations plays when, from GSJS items/npc_sloth.js (setState 642-794, setStateComplete
 * 796-850, onIdleTick 575-582, hideSloth 510-519, metalizeComplete 537-561, createSnail 367-421,
 * the feed handler 249-305) and items/sloth_knocker.js (knock 44-63).
 *
 * Pure: slothTimeline() turns one event into steps { at (ms from now), anim?, say?, ms?, idle?,
 * hidden? }
 * that js/features/resource-nodes-feature.js plays on the Sloth it draws from js/sloth-art.js.
 * A new timeline replaces the one playing, as setState cancels the state timers (npc_sloth.js
 * 647-650). `idle: true` hands the Sloth to the idle ticks: hangIdle1 or hangIdle2 every 3-6 s
 * (onIdleTick). `hidden: true` leaves it hidden up in the leaves. `say` names one of SLOTH_LINES,
 * spoken in a bubble for `ms` (talk 852-881: an itemstack_bubble, never an Activity line); a
 * Sloth hanging idle when it speaks talks with its talk animation for that long (talk 874-877).
 * `sound` is the key it announces then; `eatSound` starts the SLOTH_EAT loop that each spit
 * (`stopEat`) and every new state stop (setState 652-655, createSnail 369); `rod` is the rod now in
 * its hand (rod1 when fed, feed handler 259; rod<count> after each spit, createSnail 400-404).
 * `keep: true` marks the drop line's own timer (apiSetTimerX('talk'), 695), which a later
 * setState does not cancel: fed before it is said, the Sloth still says it.
 */

import { SLOTH_FPS, SLOTH_SHEETS, SLOTH_STEP } from './sloth-art.js?v=01556b75';

/** A label's own length on the 30 fps timeline. */
export function slothLabelMs(label) {
  const sheet = SLOTH_SHEETS[label];
  return sheet ? Math.round((sheet.swf[1] / SLOTH_FPS) * 1000) : 0;
}

/** The cell of `label` to draw `ms` after it began (loopers wrap, the rest hold the last). */
export function slothCellAt(label, ms, loop = false) {
  const sheet = SLOTH_SHEETS[label];
  if (!sheet) return 0;
  const n = Math.max(0, Math.floor((Math.max(0, ms) * SLOTH_FPS) / (1000 * SLOTH_STEP)));
  return loop ? n % sheet.count : Math.min(sheet.count - 1, n);
}

/** onIdleTick: hangIdle1 or hangIdle2, then the next tick 3, 4, 5 or 6 s later. */
export function slothIdleTick(rng = Math.random) {
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  return { anim: pick(['hangIdle1', 'hangIdle2']), nextMs: pick([3, 4, 5, 6]) * 1000 };
}

/** What the Sloth says (npc_sloth.js), each set by the moment it is said in. */
export const SLOTH_LINES = Object.freeze({
  /** setState idle from hidden 686-691: as it drops onto the branch, 1.5 s in, for 3 s. */
  drop: Object.freeze([
    'Alright, Dude! I\'m waaay into metal!',
    'Oh yeah! Gimme somma that Metal... Rod!',
    'Is that a Metal Rod in your pocket, brah?',
    'I love Metal! Rods, that is.',
  ]),
  /** metalizeComplete 553-560: done with a rod, for 5 s. */
  thanks: Object.freeze([
    'That was SO METAL! Thanks for the Rods, brah!',
    'Mmm, nothing beats Metal Rods in the morning! Or evening!',
    'I don\'t care what you say, Metal is forever!',
    'Woah, that was almost too much Rod for me to handle! Metal Mania!',
  ]),
  /** hideSloth 516: climbing back up, for 5 s. */
  yawn: Object.freeze(['Yawn... See ya']),
  /** callSloth 321-324: knocked within 3 minutes of its last rod; it stays up, for 5 s. */
  full: Object.freeze([
    'Sod off, I\'m full!',
    'I just ate and don\'t want to move. Maybe later.',
    'Ugh, I was just down there. Maybe later',
  ]),
  /** callSloth 328-335: knocked by someone with no Metal Rod; it stays up, for 5 s. */
  noRod: Object.freeze([
    'I ain\'t comin\' down, brah. You don\'t have any Metal Rods!',
    'I wanna see some Metal Rods before I come hang with you...',
    'I ain\'t coming down... until you show me the Metal! Rods, dude.',
    'Knock when you got a Rod. I\'m only into Metal!',
  ]),
});

/** callSloth 316-319: a full Sloth peeks at a knock unless it peeked in the last 7 s. */
export const SLOTH_FULL_PEEK_GAP_MS = 7 * 1000;

/**
 * chooseTalk 356-365: one of the lines, never the one it said last (while there is another).
 */
export function chooseSlothLine(key, last = '', rng = Math.random) {
  const lines = SLOTH_LINES[key] || [];
  const pool = lines.length > 1 ? lines.filter((line) => line !== last) : lines;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] || '';
}

/** onPlayerCollision 604-607: a hiding Sloth peeks at most every 20 s. */
export const SLOTH_PEEK_GAP_MS = 20 * 1000;

/**
 * Steps for one event:
 *  - 'arrive': the knock got it down (callSloth 337-346 -> setState idle from hidden 677-699):
 *    drop (1 s) with SLOTH_ARRIVES (698), then idle; 1.5 s in it says a drop line for 3 s.
 *  - 'feed' with opts.plan (resource-nodes.js slothFeedPlan): CHOOSE_ROD and rod1 (feed handler
 *    258-259), eat (looping, SLOTH_EAT 720-727) until each spit, the spit with SLOTH_SPIT (376) and
 *    the next rod, eat again 1.5 s after it with SLOTH_EAT (createSnail 407-421); 1.5 s after the last spit
 *    metalizeComplete: finishedEating and a thanks line for 5 s (talking once the second of
 *    finishedEating is done), or climbUp at once after the 8th rod (opts.full, metalize_count > 7,
 *    543-546; the thanks line is the one left showing, 560).
 *  - 'hide': 20 s with no rod (hideSloth): climbUp (5 s) saying 'Yawn... See ya', hidden.
 *  - 'peek': walked under (onPlayerCollision): peek (1 s); peekIdle a second after it ends
 *    (setStateComplete peeking 818-823); peekWithdraw 5 s after that (setState hidden from peeking).
 *  - 'peekSpit': Friend of Metal (onPlayerCollision 591-601): peek, then peekSpit with its snails
 *    and SLOTH_PEAK_AND_SPIT (743),
 *    peekIdle 1.2 s after, hidden 3 s after (setStateComplete peekSpit 825-834).
 */
export function slothTimeline(event, opts = {}) {
  switch (event) {
    case 'arrive':
      return [{ at: 0, anim: 'drop', sound: 'SLOTH_ARRIVES' }, { at: 1000, idle: true }, { at: 1500, say: 'drop', ms: 3000, keep: true }];
    case 'feed': {
      const rounds = opts.plan?.rounds || [];
      const steps = [{ at: 0, anim: 'eat', sound: 'CHOOSE_ROD', rod: 1, eatSound: true }];
      rounds.forEach((round, i) => {
        steps.push({ at: round.atMs, anim: 'spit', sound: 'SLOTH_SPIT', stopEat: true, rod: round.rod });
        if (i < rounds.length - 1) steps.push({ at: round.atMs + 1500, anim: 'eat', eatSound: true });
      });
      const done = opts.plan?.doneMs ?? 1500;
      if (opts.full) steps.push({ at: done, anim: 'climbUp', say: 'thanks', ms: 5000 }, { at: done + 5000, hidden: true });
      else steps.push({ at: done, anim: 'finishedEating', say: 'thanks', ms: 5000 }, { at: done + 1000, anim: 'talk' }, { at: done + 5000, idle: true });
      return steps;
    }
    case 'hide':
      return [{ at: 0, anim: 'climbUp', say: 'yawn', ms: 5000 }, { at: 5000, hidden: true }];
    case 'peek':
      return [{ at: 0, anim: 'peek' }, { at: 2000, anim: 'peekIdle' }, { at: 6000, anim: 'peekWithdraw' }, { at: 7000, hidden: true }];
    case 'peekSpit':
      return [
        { at: 0, anim: 'peek' },
        { at: 1000, anim: 'peekSpit', sound: 'SLOTH_PEAK_AND_SPIT' },
        { at: 3200, anim: 'peekIdle' },
        { at: 5000, anim: 'peekWithdraw' },
        { at: 6000, hidden: true },
      ];
    default:
      return [];
  }
}
