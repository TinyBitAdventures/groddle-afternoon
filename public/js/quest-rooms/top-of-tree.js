/**
 * The High Jumper (quests/high_jump.js): the Magic Rock's memory-place tree.
 *
 * Source: onStarted creates instance `top_of_tree` from template
 * LLI19Q27KMF175V (dev LHH37ET29CT1CBO) at -315,-53 with exit_delay 2*60 (high_jump.js
 * 74): the "Are you stuck?" prompt after two minutes (players/inc_instances.js 317-357), not a
 * clock, so the climb has no time limit.
 * players/inc_announcements.js overlay_script_top_of_tree adds 50 energy and
 * the rock says "Trial and error, baby. Just get started…"; if no Spinach has
 * been activated it nags at 30 s ("Sigh. Activate a spinach then jump.") and
 * 45 s ("Oy! Activate a spinach. Then jump. It’s easy!!"). The location sets
 * ignore_quoin_limit and its quoins never respawn (items/quoin.js). The only
 * requirement is the `top_of_tree` flag; onComplete_custom then prompts "Just
 * jump off the tree to go back to where you were…"; completeQuest shows rainbow_youdidit
 * over the player at the same moment (players/inc_quests.js 413-415).
 *
 * The place itself: the street file was never released, but players took its whole picture (1400 x 3200: mackenzie's
 * and cleops', reference only), so the room is built in the picture's own px, each of Tiny Speck's tree_stack and
 * platform_branch pieces where the picture has it (top-of-tree-art.js, js/measured-room.js): pure white, one bark trunk
 * in the right third running off the top edge, boughs at their own heights, dead twigs between them. The source spawn
 * (-315, -53) lands where cleops' Glitchen stands, and gives the floor.
 *
 * From the recording (cY1G2GIoJ94) and cleops' second picture: the three stacks of Spinach (3 on the ground, 1 on the
 * right bough, 1 on the small left one), the nine quoins, and that landing on the big left bough near the top
 * completes the quest; the last bough, over it on the right, has a favor quoin of its own. Only boughs were stood on;
 * that the needle fans and the dead twigs hold nobody is ours, and so are the ground stack filling up again when you
 * run out (or you would be stuck) and where an upright phone starts.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { packSlotFor } from '../pack-slot-qa.js?v=1d74bf2d';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { rainbowSound, showRainbow } from '../overlays.js?v=40d97713';
import { LAYOUT as TREE_ART } from './top-of-tree-art.js?v=72ebe229';

export const TREE_W = 1400;
export const TREE_H = 3200;
/** The floor: the source spawn's y (-53), where cleops' Glitchen has its feet. */
export const GROUND = 3147;
export const TRUNK_X = 1027;
/** The big left bough near the top: landing on it completes the quest (recording, 1:29). */
export const CROWN_Y = 422;
/**
 * G1148: how far under the ground the memory-place ends for a phone's camera (js/location-view.js
 * sceneGroundLine): the location's own bottom, which Glitch's camera never went past (CameraMan.as 451-453).
 */
export const GROUND_BELOW = TREE_H - GROUND;
/** source: quests/high_jump.js 74, x -315 from the middle. */
export const SPAWN_X = TREE_W / 2 - 315;
/**
 * G1148 (ours): an upright phone sees about 400 px across, so from the source spawn the player stood alone in white.
 * There the player arrives at the trunk's foot, between the Spinach and the roots.
 */
export const NARROW_VIEW = 900;
export const NARROW_SPAWN_X = 890;
export const spawnX = (viewWidth) => (viewWidth > 0 && viewWidth < NARROW_VIEW ? NARROW_SPAWN_X : SPAWN_X);
/**
 * source: quests/high_jump.js onStarted 74, instances_create_delayed exit_delay 2*60. That exit
 * delay is the "Are you stuck?" prompt (players/inc_instances.js 317-357), not a clock.
 */
export const EXIT_PROMPT_MS = 2 * 60 * 1000;
export const NAG = Object.freeze([
  { atMs: 30_000, text: 'Sigh. Activate a spinach then jump.' },
  { atMs: 45_000, text: 'Oy! Activate a spinach. Then jump. It’s easy!!' },
]);
export const PLACE_NAME = 'The Gold Hatted, Bouncing, High Jumping Memory Place';
export const ROCK_LINE = 'Trial and error, baby. Just get started…';
export const JUMP_OFF_LINE = 'Just jump off the tree to go back to where you were…';

/**
 * The boughs, bottom to top: the line feet stand on, just under the tops of the needles. The gaps are Glitch's: the
 * widest is 690 px, and Spinach (buffs.js high_jumper) lifts you about 720.
 */
const BOUGHS = [
  ['R', [[1080, 2886], [1200, 2918]]],
  ['L', [[752, 2654], [890, 2654], [985, 2682]]],
  ['R', [[1096, 2068], [1304, 2072]]],
  ['L', [[656, 1638], [704, 1612], [920, 1616], [985, 1640]]],
  ['L', [[860, 923], [985, 921]]],
  ['L', [[708, 428], [750, CROWN_Y - 4], [890, CROWN_Y], [985, 396]]],
  ['R', [[1092, 232], [1118, 214], [1288, 216]]],
];
export function treeBranches() {
  return BOUGHS.map(([side, line], i) => ({ id: `branch_${i}`, side, line, y: Math.min(...line.map((p) => p[1])), x1: line[0][0], x2: line.at(-1)[0] }));
}
/** The bough that completes the quest. */
export const CROWN_BRANCH = 5;

export function treePlatforms(kit) {
  const out = [kit.plat(0, GROUND, TREE_W, GROUND, 'invisible', { id: 'tree_ground' })];
  for (const b of treeBranches()) {
    b.line.slice(1).forEach(([x, y], k) => out.push(kit.plat(b.line[k][0], b.line[k][1], x, y, 'invisible', { id: `${b.id}_${k}` })));
  }
  return out;
}

/** The three stacks of the recording and cleops' second picture. */
export function spinachSpots() {
  return [
    { id: 'ground', x: 817, y: GROUND, count: 3, refill: true },
    { id: 'right', x: 1185, y: 2070, count: 1 },
    { id: 'left', x: 937, y: 922, count: 1 },
  ];
}

/** The quoins (ignore_quoin_limit) where cleops' second picture has them, kinds and all. */
export function crownQuoins() {
  return [
    ['time', 729, 257], ['mood', 822, 260], ['favor', 873, 283], ['favor', 776, 325], ['xp', 831, 333],
    ['time', 925, 317], ['currants', 882, 369], ['energy', 788, 388], ['favor', 1187, 117],
  ].map(([type, x, y], i) => ({ id: `q${i}`, type, x, y }));
}

/** I1054 completeQuest (players/inc_quests.js 413-415): "You did it!" over the player as the Rock's talk ends. */
function youDidIt(ctx) {
  const p = ctx.player;
  const layer = ctx.engine?.fxLayer || ctx.engine?.entityLayer;
  if (!p || !ctx.PIXI || !layer) return;
  showRainbow(ctx.PIXI, 'rainbow_youdidit', { layer, at: () => ({ x: p.x, y: p.y }), resolution: ctx.engine.resolution || 1 });
  ctx.sound(rainbowSound('rainbow_youdidit'), { volume: 0.5 });
  ctx.engine.setData?.('rainbow', 'rainbow_youdidit');
}

export const room = {
  id: 'top_of_tree',
  /** Keeps its own white memory-place light: the world-only Dametime tint stays off (G99). */
  ownLight: true,
  title: 'The High Jumper',
  kicker: 'The Magic Rock’s memory-place',
  icon: 'assets/sprites/icons/spinach.webp',
  theme: 'memory',
  hubName: 'A memory-place',
  durationMs: 0,
  clientJump: true,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 2 * 60 (runtime maybeAskStuck)
  doneLabel: 'Go back',
  leaveText: 'Leave the memory-place? You can try the climb again later.',

  build(ctx) {
    const view = measuredView(ctx.engine, TREE_ART, { tsid: 'top_of_tree', label: PLACE_NAME });
    // G1148: a phone's camera stops this far down (location-view.js phoneGroundWorldHeight).
    view.groundLine = GROUND + GROUND_BELOW;
    return {
      // The place's own name (GSJS inc_data_maps_prod.js, template LLI19Q27KMF175V, the one
      // quests/high_jump.js instances); the Snap's Location block prints it too.
      label: PLACE_NAME,
      width: TREE_W,
      height: TREE_H,
      background: view,
      platforms: treePlatforms(ctx.kit),
      spawn: { x: spawnX(ctx.engine?.viewWidth), y: GROUND },
    };
  },

  start(ctx) {
    const pc = ctx.engine.pc;
    // inc_announcements.js 380: metabolics_add_energy(50), refused while dead
    // or Super Pooped (inc_metabolics.js 40-53).
    gainMetabolic(pc, 'energy', 50);
    ctx.data.enteredAt = Date.now();
    ctx.data.spinachActivated = false;
    ctx.data.nagged = 0;
    ctx.data.highest = GROUND;
  },

  enter(ctx) {
    const { PIXI, kit } = ctx;
    ctx.data.spinach = spinachSpots().map((s) => {
      const spr = ctx.add(kit.icon(PIXI, 'spinach', s.x, s.y - 2, { scale: 0.75 }), 26);
      return { ...s, spr, left: s.count };
    });
    ctx.data.quoins = crownQuoins().map((q) => ({ ...q, spr: ctx.add(ctx.quoinSprite(q.type, q.x, q.y, 0.75), 32), taken: false }));
    ctx.engine.updateHud();
    // inc_announcements.js 378-416 overlay_script_top_of_tree: the pet_rock_rays
    // overlay and a 500 px bubble_familiar under it (G220), not a prompt.
    ctx.converse({ title: 'The High Jumper', kicker: 'Magic Rock', text: ROCK_LINE, choices: [{ label: 'OK', value: 'ok' }], look: 'vog', width: 500 });
  },

  onEvent(ctx, counter) {
    if (counter === 'spinach:use' || counter === 'spinach:activate') ctx.data.spinachActivated = true;
  },

  tick(ctx) {
    const p = ctx.player;
    if (!p) return;
    const t = Date.now() / 1000;
    ctx.data.highest = Math.min(ctx.data.highest, p.y);
    // Spinach pickups (collision, like the dropped stacks).
    for (const s of ctx.data.spinach || []) {
      if (!s.spr || s.spr.destroyed) continue;
      if (s.left <= 0) {
        if (s.refill && ctx.count('spinach') === 0 && !ctx.hasProgress('top_of_tree')) {
          s.left = 1;
          s.spr.visible = true;
        } else continue;
      }
      if (Math.abs(p.x - s.x) < 40 && Math.abs(p.y - s.y) < 30) {
        const n = s.left;
        s.left = 0;
        s.spr.visible = false;
        ctx.give('spinach', n);
        ctx.sound('PICKUP', { volume: 0.5 });
        ctx.floatText(s.x, s.y - 40, `+${n} Spinach`, '#5a9a2f');
        ctx.activity(`You picked up ${n} Spinach. Activate it in your pack to jump so high.`);
      }
    }
    // Crown quoins: ignore_quoin_limit. A time quoin is study acceleration like anywhere else
    // (items/quoin.js 202 skills_start_acceleration): the climb has no clock to add to.
    for (const q of ctx.data.quoins || []) {
      if (q.taken || !q.spr || q.spr.destroyed) continue;
      q.spr.y = q.y + Math.sin(t * 2.6 + q.x / 60) * 6;
      // Ticket 37: the street quoin's own box (kit.js touchesQuoin, items/quoin.js onPlayerCollision 156).
      // items/quoin.js 159: an ignore_quoin_limit place still stops at the day's limit (the quoin
      // stays put), and 236: below it the quoin is not counted toward it.
      if (ctx.kit.touchesQuoin(ctx, q)) {
        if (!ctx.collectQuoin(q.type, q.x, q.y, { uncounted: true })?.ok) continue;
        q.taken = true;
        q.spr.visible = false;
      }
    }
    // The rock nags if no Spinach has been activated yet.
    const since = Date.now() - (ctx.data.enteredAt || Date.now());
    const nag = NAG[ctx.data.nagged];
    if (nag && since >= nag.atMs && !ctx.data.spinachActivated && !ctx.dialogOpen() && !ctx.hasProgress('top_of_tree')) {
      ctx.data.nagged += 1;
      // inc_announcements.js 363-375 activate_spinach_prompt: a prompts_add prompt, timeout 10,
      // timeout_value '' (G304: the bottom-right prompt stack, not a card).
      ctx.prompt({ text: nag.text, choices: [{ label: 'Ok', value: '' }], timeout: 10, timeoutValue: '' });
    } else if (nag && ctx.data.spinachActivated) {
      ctx.data.nagged = NAG.length;
    }
    // The big left bough (or the one over it) sets the flag; the quest turns in right there.
    if (!ctx.data.topped && p.onGround && p.y <= CROWN_Y + 10) {
      ctx.data.topped = true;
      ctx.progress('top_of_tree');
      ctx.solve();
      ctx.sound('ACHIEVEMENT_UNLOCKED', { volume: 0.5 });
      ctx.turnIn().then(() => {
        if (ctx.data.leaving) return;
        youDidIt(ctx);
        ctx.data.jumpOff = true;
        // #2067: keep the exit prompt visible (no 10s timeout) and offer a direct Go back
        // button beside jumping off so players who miss the jump-off hint still have an obvious exit.
        return ctx.prompt({
          text: JUMP_OFF_LINE,
          choices: [
            { label: 'Go back now', value: 'leave' },
            { label: 'Ok', value: '' },
          ],
        }).then((choice) => {
          if (choice === 'leave' && !ctx.data.leaving) {
            ctx.data.leaving = true;
            ctx.leave({ transition: ctx.fx() });
          }
        });
      });
    }
    // Jumping off the tree (landing on the ground once you have topped it) goes back.
    if (ctx.data.jumpOff && !ctx.data.leaving && p.onGround && p.y >= GROUND - 2) {
      ctx.data.leaving = true;
      ctx.leave();
    }
  },

  objective(ctx) {
    const top = ctx.data.topped;
    const branch = treeBranches().slice(0, CROWN_BRANCH + 1).filter((b) => (ctx.data.highest ?? GROUND) <= b.y + 2).length;
    return {
      text: top
        ? JUMP_OFF_LINE
        : ctx.data.spinachActivated
          ? 'Jump from branch to branch to the top of the tree.'
          : 'Pick up Spinach, Activate it in your pack, then jump.',
      stats: [
        ['branches', `${top ? CROWN_BRANCH + 1 : branch}/${CROWN_BRANCH + 1}`],
        ['spinach', String(ctx.count('spinach'))],
      ],
    };
  },

  publish(ctx) {
    ctx.setData('treeTopped', ctx.data.topped ? '1' : '0');
    ctx.setData('treeSpinach', String(ctx.count('spinach')));
    ctx.setData('treeSpinachActivated', ctx.data.spinachActivated ? '1' : '0');
    ctx.setData('treeHighest', String(Math.round(ctx.data.highest ?? GROUND)));
    ctx.setData('treeNagged', String(ctx.data.nagged || 0));
    ctx.setData('treeQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
  },

  /** G971: the Spinach eaten, every branch, the top, the crown quoins and award, then the jump off. */
  autoplaySteps(ctx, mode) {
    const order = ['spinach', 'branch', 'top', 'quoins', 'award', 'exit'];
    const stop = { spinach: 1, branch: 2, top: 3, award: 5 }[mode] ?? order.length;
    return order.slice(0, stop);
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    await ctx.wait(500);
    while (ctx.dialogOpen()) {
      ctx.advanceDialog();
      await ctx.wait(250);
    }
    // Pick up the ground Spinach and activate one through the pack (shift-click quick use).
    const ground = ctx.data.spinach.find((s) => s.id === 'ground');
    ctx.place(ground.x, GROUND - 10);
    for (let i = 0; i < 30 && ground.left > 0; i++) await ctx.wait(100);
    // The Spinach may have landed in a bag: it is opened first (js/pack-slot-qa.js).
    const slot = typeof document !== 'undefined' && packSlotFor(ctx.engine, 'spinach');
    if (slot) slot.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    for (let i = 0; i < 20 && !ctx.data.spinachActivated; i++) await ctx.wait(100);
    if (!ctx.step('spinach', ctx.data.spinachActivated)) return 'stuck:spinach';
    if (mode === 'spinach') return 'spinach';
    // Climb branch by branch (placed: headless frames are too slow to steer jumps).
    const climb = treeBranches().slice(0, CROWN_BRANCH);
    for (const b of climb) {
      ctx.place((b.x1 + b.x2) / 2, b.y - 4);
      await ctx.wait(350);
    }
    const last = climb.at(-1);
    ctx.step('branch', Boolean(last) && ctx.data.highest <= last.y + 4);
    if (mode === 'branch') return 'branch';
    ctx.place(820, CROWN_Y - 8);
    for (let i = 0; i < 40 && !ctx.data.topped; i++) await ctx.wait(100);
    if (!ctx.step('top', ctx.data.topped === true)) return 'stuck:top';
    if (mode === 'top') return 'top';
    // Sweep the quoins, then the award and the jump-off prompt.
    for (const q of ctx.data.quoins) {
      ctx.place(q.x, q.y + 30);
      for (let i = 0; i < 10 && !q.taken; i++) await ctx.wait(100);
    }
    ctx.step('quoins', ctx.data.quoins.every((q) => q.taken));
    for (let i = 0; i < 60 && !ctx.data.jumpOff; i++) {
      if (!ctx.dialogOpen()) {
        const next = typeof document !== 'undefined' && document.querySelector('#award-screen [data-award-next]');
        if (next && !next.hidden && next.offsetParent) next.click();
      }
      await ctx.wait(250);
    }
    ctx.step('award', ctx.data.jumpOff === true);
    if (mode === 'award') return 'award';
    while (ctx.dialogOpen()) {
      ctx.advanceDialog();
      await ctx.wait(250);
    }
    ctx.place(SPAWN_X, GROUND - 40);
    for (let i = 0; i < 40 && ctx.run; i++) await ctx.wait(150);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};
