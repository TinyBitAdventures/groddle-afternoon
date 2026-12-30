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
 * The template geometry is lost. The supplied recording (cY1G2GIoJ94) shows a
 * white memory space, one tall straight trunk and needle-fan branches that
 * alternate sides, too far apart for an ordinary jump: Spinach (buffs.js
 * high_jumper, 1.5x jump) closes each gap. Branch art is the recovered
 * platform_branch_* deco family; the walking line sits on the needle tops.
 * The look follows a player's Snap (research/wayback/raw/snaps/top_of_tree/,
 * reference only): pure white with no floor band, a straight bark trunk on
 * Tiny Speck's tree_stack_base roots, and the place's own name.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { packSlotFor } from '../pack-slot-qa.js?v=1d74bf2d';
import { rainbowSound, showRainbow } from '../overlays.js?v=e70fb683';

export const TREE_W = 1400;
export const TREE_H = 2320;
export const GROUND = 2160;
export const TRUNK_X = 700;
export const CROWN_Y = 380;
/**
 * G1148: how far under the ground the memory-place ends for a phone's camera (js/location-view.js
 * sceneGroundLine). quests/high_jump.js 74 sets the player down at y -53, a floor 53 px over the
 * location's bottom, which Glitch's camera never went past (CameraMan.as 451-453); the Snap shows
 * about that much white under the feet. The room runs on 160 px under the ground, and an upright
 * phone showed all of it and the pack reserve too: the player stood in an empty white field.
 */
export const GROUND_BELOW = 53;
/**
 * G1148: the player arrives just right of the trunk, as the Snap shows a player at its foot, so the
 * tree is in view at once on an upright phone (from x 420 its foot sat behind the touch buttons at
 * the screen's right edge, and the player stood alone in white).
 */
export const SPAWN_X = TRUNK_X + 190;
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

/** Branch art: [deco, width, height, side the trunk end is on]. */
const LEFT_ART = [['platform_branch_4', 602, 206], ['platform_branch_a02', 664, 186], ['platform_branch_a04', 730, 208]];
const RIGHT_ART = [['platform_branch_a01', 520, 230], ['platform_branch_a03', 300, 108]];

/** Alternating branches 200 px apart: one ordinary jump (about 110 px) short, one Spinach jump (about 296 px) clear. */
export function treeBranches() {
  const rows = [
    [1960, 'R'], [1760, 'L'], [1560, 'R'], [1360, 'L'], [1160, 'R'], [960, 'L'], [760, 'R'], [560, 'L'],
  ];
  return rows.map(([y, side], i) => ({
    id: `branch_${i}`,
    side,
    y,
    x1: side === 'L' ? TRUNK_X - 300 : TRUNK_X + 6,
    x2: side === 'L' ? TRUNK_X - 6 : TRUNK_X + 300,
  }));
}

export function treePlatforms(kit) {
  const out = [kit.plat(0, GROUND, TREE_W, GROUND, 'invisible', { id: 'tree_ground' })];
  for (const b of treeBranches()) out.push(kit.plat(b.x1, b.y, b.x2, b.y, 'invisible', { id: b.id }));
  out.push(kit.plat(TRUNK_X - 170, CROWN_Y, TRUNK_X + 170, CROWN_Y, 'invisible', { id: 'tree_crown' }));
  return out;
}

/** Spinach on the ground (three) and on three branches. */
export function spinachSpots() {
  const b = treeBranches();
  return [
    { id: 'ground', x: 1010, y: GROUND, count: 3, refill: true },
    { id: 'b2', x: b[2].x2 - 70, y: b[2].y, count: 1 },
    { id: 'b4', x: b[4].x2 - 60, y: b[4].y, count: 1 },
    { id: 'b6', x: b[6].x2 - 60, y: b[6].y, count: 1 },
  ];
}

/** The crown's quoins (ignore_quoin_limit): a ring of mixed quoins, two of them time. */
export function crownQuoins() {
  const types = ['xp', 'mood', 'currants', 'energy', 'time', 'xp', 'mood', 'currants', 'time', 'xp'];
  return types.map((type, i) => {
    const a = Math.PI * (0.08 + (0.84 * i) / (types.length - 1));
    return { id: `q${i}`, type, x: Math.round(TRUNK_X - Math.cos(a) * 250), y: Math.round(CROWN_Y - 40 - Math.sin(a) * 150) };
  });
}

/**
 * The trunk as players' Snap PIF3L2MLDT53HEF_52894 shows it: a straight bark trunk (the CC0
 * tree_stack_trunk deco, 88 x 700 stage, stacked) about 0.7 of an avatar wide, on Tiny Speck's
 * flared root base, standing on nothing: the memory is pure white.
 */
export const TRUNK_W = 90;
// Bark tone sampled from the tree_stack_trunk render (its middle), for the tapered tip.
const BARK_MID = 0x49320e;
/**
 * The root base: Tiny Speck's tree_stack_base (groddle1.swf, 229 x 410 stage; the file is the 2x
 * render, 458 x 820). Austin 2026-12-19, quick fixes after #1576: it replaces a hand-drawn root
 * flare and a flat grey contact ellipse (research/wayback/raw/snaps/top_of_tree/
 * PIF3L2MLDT53HEF_52894-423c3abebb_o.png shows these roots and the piece's own soft shadow).
 * The archived street GA53SMVHGD13MA5 sets it at stage scale under an 88-wide tree_stack_trunk,
 * in front of it; this room's trunk is TRUNK_W wide, so it is drawn at TRUNK_W / 88 of stage size. Its trunk
 * column (file columns 168-331 at the top) is centred on the trunk (`ax`), and the root tips
 * (file row ~795 of 820) touch the walking line.
 */
export const TREE_BASE = Object.freeze({
  name: 'tree_stack_base',
  scale: 0.5 * (TRUNK_W / 88),
  ax: 249.5 / 458,
  ay: 1,
  /** World px under the ground the file's bottom edge sits: (820 - 795) * scale is about 13. */
  below: 12,
});

/** I1054 completeQuest (players/inc_quests.js 413-415): "You did it!" over the player as the Rock's talk ends. */
function youDidIt(ctx) {
  const p = ctx.player;
  const layer = ctx.engine?.fxLayer || ctx.engine?.entityLayer;
  if (!p || !ctx.PIXI || !layer) return;
  showRainbow(ctx.PIXI, 'rainbow_youdidit', { layer, at: () => ({ x: p.x, y: p.y }), resolution: ctx.engine.resolution || 1 });
  ctx.sound(rainbowSound('rainbow_youdidit'), { volume: 0.5 });
  ctx.engine.setData?.('rainbow', 'rainbow_youdidit');
}

function drawTrunk(PIXI, kit) {
  const c = new PIXI.Container();
  const top = CROWN_Y - 30;
  const seg = TRUNK_W * (700 / 88);
  // The lowest segment ends inside the root base's trunk column, so no bark shows under its roots.
  for (let y = GROUND - 200; y > top; y -= seg * 0.97) {
    const spr = kit.deco(PIXI, 'tree_stack_trunk', TRUNK_X, y, {});
    spr.width = TRUNK_W;
    spr.height = seg;
    c.addChild(spr);
  }
  // The tip tapers into the crown fans.
  const tip = new PIXI.Graphics();
  tip.moveTo(TRUNK_X - TRUNK_W / 2, top + 30);
  tip.quadraticCurveTo(TRUNK_X - 20, top - 30, TRUNK_X - 4, top - 70);
  tip.lineTo(TRUNK_X + 6, top - 70);
  tip.quadraticCurveTo(TRUNK_X + 22, top - 30, TRUNK_X + TRUNK_W / 2, top + 30);
  tip.closePath();
  tip.fill(BARK_MID);
  c.addChild(tip);
  // The root base in front of the trunk's foot (as on GA53SMVHGD13MA5, where it is drawn over it).
  const b = TREE_BASE;
  c.addChild(kit.deco(PIXI, b.name, TRUNK_X, GROUND + b.below, { ax: b.ax, ay: b.ay, scale: b.scale }));
  return c;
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
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 2 * 60 (runtime maybeAskStuck)
  doneLabel: 'Go back',
  leaveText: 'Leave the memory-place? You can try the climb again later.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    const root = kit.sceneRoot(PIXI, TREE_W, TREE_H);
    // G1148: a phone's camera stops this far down (location-view.js phoneGroundWorldHeight).
    root.groundLine = GROUND + GROUND_BELOW;
    const sky = root.layer(0, 0);
    // Pure white, as in the Snap: no clouds, no floor band.
    sky.addChild(kit.gradient(PIXI, [[0, '#ffffff'], [1, '#ffffff']], 960, 640));
    const world = root.layer(1, 2);
    // The root base carries its own soft shadow (tree_stack_base): no drawn contact shadow.
    world.addChild(drawTrunk(PIXI, kit));
    // Branches: the needle tops sit on the walking line (about 26% down each sprite).
    treeBranches().forEach((b, i) => {
      if (b.side === 'L') {
        const [name, w, h] = LEFT_ART[i % LEFT_ART.length];
        const s = 330 / w;
        world.addChild(kit.deco(PIXI, name, TRUNK_X + 14, b.y - h * s * 0.26, { ax: 1, ay: 0, scale: s }));
      } else {
        const [name, w, h] = RIGHT_ART[i % RIGHT_ART.length];
        const s = 330 / w;
        world.addChild(kit.deco(PIXI, name, TRUNK_X - 14, b.y - h * s * 0.26, { ax: 0, ay: 0, scale: s }));
      }
    });
    // The crown: two fans either side of the tip and a tuft above.
    world.addChild(kit.deco(PIXI, 'platform_branch_4', TRUNK_X + 18, CROWN_Y - 34, { ax: 1, ay: 0, scale: 0.36 }));
    world.addChild(kit.deco(PIXI, 'platform_branch_a01', TRUNK_X - 18, CROWN_Y - 40, { ax: 0, ay: 0, scale: 0.42 }));
    world.addChild(kit.deco(PIXI, 'bling_branch_pinecone_1', TRUNK_X + 40, CROWN_Y - 20, { ax: 0.15, ay: 1, scale: 0.22, rotation: -1.15 }));
    return {
      // The place's own name (GSJS inc_data_maps_prod.js, template LLI19Q27KMF175V, the one
      // quests/high_jump.js instances); the Snap's Location block prints it too.
      label: PLACE_NAME,
      width: TREE_W,
      height: TREE_H,
      background: root,
      platforms: treePlatforms(kit),
      spawn: { x: SPAWN_X, y: GROUND },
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
    // The crown sets the flag; the quest turns in right there.
    if (!ctx.data.topped && p.onGround && p.y <= CROWN_Y + 4 && Math.abs(p.x - TRUNK_X) <= 175) {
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
    const branch = treeBranches().filter((b) => (ctx.data.highest ?? GROUND) <= b.y + 2).length;
    return {
      text: top
        ? JUMP_OFF_LINE
        : ctx.data.spinachActivated
          ? 'Jump from branch to branch to the top of the tree.'
          : 'Pick up Spinach, Activate it in your pack, then jump.',
      stats: [
        ['branches', `${top ? 8 : branch}/8`],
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
    for (const b of treeBranches()) {
      ctx.place((b.x1 + b.x2) / 2, b.y - 4);
      await ctx.wait(350);
    }
    const last = treeBranches().at(-1);
    ctx.step('branch', Boolean(last) && ctx.data.highest <= last.y + 4);
    if (mode === 'branch') return 'branch';
    ctx.place(TRUNK_X - 40, CROWN_Y - 6);
    for (let i = 0; i < 40 && !ctx.data.topped; i++) await ctx.wait(100);
    if (!ctx.step('top', ctx.data.topped === true)) return 'stuck:top';
    if (mode === 'top') return 'top';
    // Sweep the crown quoins, then the award and the jump-off prompt.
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
    ctx.place(TRUNK_X + 380, GROUND - 40);
    for (let i = 0; i < 40 && ctx.run; i++) await ctx.wait(150);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};
