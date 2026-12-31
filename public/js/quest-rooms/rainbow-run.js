/**
 * Rainbow Run (The Numismatic Hustle, quests/numismatic_hustle.js).
 *
 * Source: onStarted creates instance `rainbow_run` from template
 * LIF9NRCLF273JBA with exit_delay 0. locations/location.js shows "Get ready
 * to grab those coins! (CLICK WHEN READY)"; players/inc_quests.js
 * rainbow_run_ready plays the 3-2-1 countdown, rainbow_run_start runs a
 * 30-second clock with the FUTURE_SWING_30 cue and a "Coins N/30 · Time 0:SS"
 * counter; every quoin collected meanwhile adds to the quest's
 * `quoins_collected` counter (items/quoin.js). At the end: "Success! You got
 * them coins but good." or "Failure! How embarrassing.", then the exit.
 * Leaving short of 30 fails the quest with "My Grandma has more Hustle than
 * that." The room is Glitch's own, 8000 x 2000, every piece where the
 * players' whole-room pictures have it (rainbow-run-layout.js, measured by
 * tools/room-pieces); its lines, ladders and quoins are in
 * rainbow-run-scene.js. The run starts on the column by the big head and
 * goes either way. At the end inc_quests.js 1282-1285 shows the rainbow "You
 * did it!!!", and the card comes 2500 ms later; a failed run has its card at
 * once. Laid out at the client's scale, so it has Glitch's own jump
 * (clientJump).
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { rainbowSound, showRainbow } from '../overlays.js?v=924ecd7a';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT } from './rainbow-run-layout.js?v=750848bd';
import { H, SPAWN, W, rainbowCoins, rainbowLadders, rainbowPlatforms } from './rainbow-run-scene.js?v=b648e462';
import { touchesQuoin } from './kit.js?v=b71a4b37';

export { rainbowCoins, rainbowPlatforms };
export const RUN_MS = 30_000;
export const COINS_NEEDED = 30;
/** inc_quests.js 1284: "You did it!!!" plays this long before the card. */
export const WIN_CARD_MS = 2500;
const WIN_RAINBOW = 'rainbow_youdidit';
/**
 * G261: the run's coins are class 'rainbow run' (spawner_moving_quoin.js 189
 * setInstanceProp("class_name", "rainbow run")): items/quoin.js 448-452 makes
 * that a mood quoin worth 1, back 15 s after a grab (respawn_time 15; quoin.js
 * 289 only skips the respawn in races, games, Cloudhopolis and Top of the
 * Tree). The rainbow_run instance ignores the daily quoin limit and does not
 * count toward it (quoin.js 198, 234).
 */
export const COIN_CLASS = 'rainbow run';
export const COIN_TYPE = 'mood';
export const COIN_BACK_MS = 15_000;
/** The Snaps' quoins are the sheet's own size; the scene has their faces' places, and a face hangs this far under its frame's middle. */
const FACE_DY = 5;
const RUN_MUSIC_URL = 'assets/audio/ambient/Rainbow-Run_1291879159.mp3';

function startMusic(ctx) {
  stopMusic(ctx);
  const token = (ctx.data.musicToken = (ctx.data.musicToken || 0) + 1);
  if (typeof ctx.engine?.playCue === 'function') {
    Promise.resolve(ctx.engine.playCue(RUN_MUSIC_URL, { volume: 0.55 })).then((stop) => {
      if (ctx.data.musicToken !== token) stop?.();
      else ctx.data.stopMusic = stop;
    }).catch(() => {});
  } else {
    ctx.sound('FUTURE_SWING_30', { volume: 0.6 });
  }
}

function stopMusic(ctx) {
  ctx.data.musicToken = (ctx.data.musicToken || 0) + 1;
  ctx.data.stopMusic?.();
  ctx.data.stopMusic = null;
}

export const room = {
  id: 'rainbow_run',
  title: 'Rainbow Run',
  kicker: 'Coins in 30 seconds',
  icon: 'assets/sprites/quest-rooms/rainbow_run/coin.webp',
  theme: 'memory',
  hubName: 'The infamous Rainbow Run',
  durationMs: 0, // exit_delay 0: the 30-second clock ends it
  lowMs: 10_000,
  clientJump: true,
  leaveText: 'Leave Rainbow Run? Your coins will not count.',
  doneLabel: 'Leave',

  build(ctx) {
    return {
      label: 'Rainbow Run',
      width: W,
      height: H,
      background: measuredView(ctx.engine, LAYOUT, { tsid: 'rainbow_run', label: 'Rainbow Run' }),
      platforms: rainbowPlatforms(),
      walls: rainbowLadders(),
      spawn: { ...SPAWN },
    };
  },

  enter(ctx) {
    ctx.data.coins = [];
    ctx.data.got = 0;
    ctx.data.phase = ctx.data.phase || 'ready';
    for (const c of rainbowCoins()) {
      const spr = ctx.add(ctx.quoinSprite(COIN_TYPE, c.x, c.y - FACE_DY, 1), 30);
      ctx.data.coins.push({ ...c, spr, taken: false });
    }
    if (ctx.data.phase === 'ready') ready(ctx);
  },

  clock(ctx) {
    if (ctx.data.phase === 'ready' || ctx.data.phase === 'countdown') return RUN_MS;
    if (ctx.data.phase !== 'running') return 0;
    return Math.max(0, ctx.data.endsAt - Date.now());
  },

  tick(ctx) {
    const t = Date.now() / 1000;
    for (const c of ctx.data.coins || []) {
      if (c.taken || !c.spr || c.spr.destroyed) continue;
      c.spr.y = c.y - FACE_DY + Math.sin(t * 3 + c.x / 90) * 5;
    }
    if (ctx.data.phase !== 'running') return;
    const p = ctx.player;
    const now = Date.now();
    for (const c of ctx.data.coins) {
      // onRespawn: a grabbed coin is back COIN_BACK_MS later.
      if (c.taken && c.backAt && now >= c.backAt) {
        c.taken = false;
        c.backAt = 0;
        if (c.spr && !c.spr.destroyed) c.spr.visible = true;
      }
      if (c.taken) continue;
      // items/quoin.js 158 names the rainbow_run instance: its coins take the street quoin's box (kit.js touchesQuoin, ticket 37).
      if (touchesQuoin(ctx, { ...c, type: COIN_TYPE })) {
        c.taken = true;
        c.backAt = now + COIN_BACK_MS;
        c.spr.visible = false;
        ctx.data.got += 1;
        ctx.collectQuoin(COIN_TYPE, c.x, c.y, { className: COIN_CLASS, ignoreLimit: true });
        ctx.progress('quoins_collected', 1);
      }
    }
    if (Date.now() >= ctx.data.endsAt) finish(ctx);
  },

  objective(ctx) {
    const phase = ctx.data.phase;
    const text = phase === 'running'
      ? 'Grab those coins!'
      : phase === 'done'
        ? (ctx.data.got >= COINS_NEEDED ? 'You got them coins but good.' : 'How embarrassing.')
        : 'Get ready to grab those coins!';
    return { text, stats: [['coins', `${Math.min(ctx.data.got || 0, 99)}/${COINS_NEEDED}`]] };
  },

  physics(ctx) {
    // Frozen until GO, like the locking 3-2-1 overlay.
    return ctx.data.phase === 'ready' || ctx.data.phase === 'countdown' ? { speed: 0, jump: 0 } : null;
  },

  onLeave(ctx, outcome) {
    stopMusic(ctx);
    if (outcome !== 'complete') {
      // locations/location.js 386: the retry is the quest log's Try again.
      ctx.activity('My Grandma has more Hustle than that. Open your quest log if you want to try again.');
    }
    return { leaveFlag: 'left_rainbow_run' };
  },

  clear(ctx) {
    stopMusic(ctx);
  },

  publish(ctx) {
    ctx.setData('rainbowPhase', ctx.data.phase || '');
    ctx.setData('rainbowCoins', String(ctx.data.got || 0));
    ctx.setData('rainbowCoinSpots', String(ctx.data.coins?.length || 0));
  },

  /** G971: Ready and the countdown, the coins (30+, or short in fail), the card, then out. */
  autoplaySteps(ctx, mode) {
    if (mode === 'ready') return ['ready'];
    return mode === 'fail' ? ['ready', 'short', 'failed'] : ['ready', 'coins', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    // Click ready, then sweep the coins by placing the avatar on each in turn.
    await ctx.wait(600);
    while (ctx.cardOpen() || ctx.data.phase === 'ready') {
      ctx.clickCard();
      await ctx.wait(300);
      if (ctx.data.phase !== 'ready') break;
    }
    while (ctx.data.phase === 'countdown') await ctx.wait(200);
    if (!ctx.step('ready', ctx.data.phase === 'running')) return 'stuck:ready';
    if (mode === 'ready') return 'ready';
    const order = [...ctx.data.coins].sort((a, b) => a.x - b.x);
    for (const c of order) {
      if (ctx.data.phase !== 'running' || ctx.data.got >= (mode === 'fail' ? 12 : COINS_NEEDED + 2)) break;
      ctx.place(c.x, c.y + 30);
      for (let t = 0; t < 12 && !c.taken; t++) await ctx.wait(100);
    }
    if (mode === 'fail') ctx.data.endsAt = Date.now();
    ctx.step(mode === 'fail' ? 'short' : 'coins', mode === 'fail' ? ctx.data.got < COINS_NEEDED : ctx.data.got >= COINS_NEEDED);
    while (ctx.data.phase === 'running') {
      ctx.data.endsAt = Math.min(ctx.data.endsAt, Date.now() + 300);
      await ctx.wait(200);
    }
    for (let i = 0; i < 80 && !ctx.cardOpen(); i++) await ctx.wait(150);
    await ctx.wait(500);
    ctx.clickCard();
    for (let i = 0; i < 20 && run?.status !== 'left'; i++) await ctx.wait(200);
    if (mode === 'fail') return ctx.step('failed', runOutcome(run) === 'abandoned') ? 'failed' : 'stuck';
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};

async function ready(ctx) {
  await ctx.card({
    kicker: 'Rainbow Run',
    title: 'Get ready to grab those coins!',
    detail: '(CLICK WHEN READY)',
    button: 'Ready',
    icon: 'assets/sprites/quest-rooms/rainbow_run/coin.webp',
  });
  ctx.data.phase = 'countdown';
  await ctx.countdown(['3', '2', '1', 'GO!'], 850);
  ctx.data.phase = 'running';
  ctx.data.endsAt = Date.now() + RUN_MS;
  startMusic(ctx);
}

async function finish(ctx) {
  if (ctx.data.phase !== 'running') return;
  ctx.data.phase = 'done';
  stopMusic(ctx);
  const won = ctx.data.got >= COINS_NEEDED;
  if (won) {
    ctx.solve();
    // inc_quests.js 1282-1285: show_rainbow('rainbow_youdidit') + playEmotionAnimation('happy').
    const p = ctx.player;
    const layer = ctx.engine?.fxLayer || ctx.engine?.entityLayer;
    if (p && ctx.PIXI && layer) {
      showRainbow(ctx.PIXI, WIN_RAINBOW, { layer, at: () => ({ x: p.x, y: p.y }), resolution: ctx.engine?.resolution || 1 });
    }
    ctx.engine.playEmotion?.('happy');
    ctx.sound(rainbowSound(WIN_RAINBOW) || 'ACHIEVEMENT_UNLOCKED', { volume: 0.55 });
    await ctx.wait(WIN_CARD_MS);
  }
  await ctx.card(won
    ? { kicker: 'Rainbow Run', title: 'Success!', detail: 'You got them coins but good.', button: 'OK', icon: 'assets/sprites/quest-rooms/rainbow_run/coin.webp' }
    : { kicker: 'Rainbow Run', title: 'Failure!', detail: 'How embarrassing.', button: 'OK', loss: true });
  ctx.leave({ transition: ctx.fx() });
}
