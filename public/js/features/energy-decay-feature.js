/**
 * Periodic energy loss (G258; players/player.js onPeriodicEnergyLoss
 * 2358-2380): every 90 s of play, energy drops by round(max x 0.008), 1 on
 * a 100 tank. Rules live in js/energy-decay.js; this feature counts the
 * 90 s and reads the world state the source skips on. It replaces the
 * remake's old walking drain and standing top-up (game.js physics), which
 * the source never had: energy now only comes back from food, drink and
 * the other real sources, so Pooped stays until you eat (any gain that
 * takes you over 5%) and Super Pooped until the new game day.
 *
 * The timer counts only while the game runs and the tab is visible (the
 * frame ticker stops in a hidden tab and its delta is capped), the remake's
 * isOnline(). Nothing is saved: the source re-armed the 90 s timer on every
 * login (player.js 189-190), and a reload starts a fresh 90 s here.
 *
 * Skips, as in source:
 *   house deco mode   Decorate or Cultivate open (as the mood decay feature)
 *   Paradise          PARADISE_* courses and the Beam Me Down scene
 *   transcendental meditation  while radiating (player.js:799), which
 *                     happens between real players in multiplayer only (G330)
 *   before the intro  loss only above 50% and never in the three tutorial
 *                     scenes (newxp_intro / training1 / training2)
 *   (large Social)    ours (I1392, Austin 2026-12-31): the clock itself stands still while you talk and stay put
 *   resting           ours (Austin 2026-12-10): lying down or napping on a sofa or a bed
 *                     (js/sit-lie.js; the nap's energy is features/seats-feature.js's)
 * engine.metabolicGate('energy', 'loss') also stops it while dead in Naraka
 * and in the tutorial's first two scenes (metabolics_lose_energy 108-121).
 * No AFK skip: the source has none.
 *
 * QA: ?autostart=1&fresh=1&energytick=1500 runs a 90 s tick every 1.5 s.
 * With &resetgame=1&helldemo=pooped (or superpooped) the next tick brings the
 * Pooped (Super Pooped) prompt, and standing still no longer clears it.
 * Canvas data: data-energy-loss-tick (period ms), -ticks, -last (energy lost
 * on the last tick), -skip, -energy.
 */
import { lyingOnGround } from '../sit-lie.js?v=d3b9e1fa';
import { createEnergyLossClock, ENERGY_LOSS_TICK_MS, energyLossSkip, periodicEnergyLoss } from '../energy-decay.js?v=99298048';
import { energyMax, loseEnergy } from '../metabolics.js?v=48f784bf';
import { isNewxpSceneTsid } from '../newxp.js?v=bd03ae5a';
import { homesFeature } from './homes-feature.js?v=220318f0';
import { meditationFeature } from './meditation-feature.js?v=a9222225';
import { newxpFeature } from './newxp-feature.js?v=197fec42';

export const ENERGY_DECAY_FEATURE_ID = 'energy-decay';
const BEAM_ME_DOWN_TSID = 'PUZZLESCENE_BEAM_ME_DOWN';
const MIN_QA_TICK_MS = 250;

let clock = createEnergyLossClock(ENERGY_LOSS_TICK_MS);
let ticks = 0;
/** I1392: the clock stands still now. */
let resting = false;

function introDone() {
  return newxpFeature.save?.()?.status !== 'active';
}

/** The world state onPeriodicEnergyLoss checks, read from the engine. */
export function energyDecayContext(engine) {
  const tsid = String(engine.streetTsid || '');
  const homeMode = homesFeature._state?.()?.mode || null;
  return {
    decoMode: homeMode === 'decorate' || homeMode === 'cultivate',
    paradise: tsid.startsWith('PARADISE_') || tsid === BEAM_ME_DOWN_TSID,
    transcendental: meditationFeature._session?.()?.kind === 'transcendental',
    newxpInstance: isNewxpSceneTsid(tsid),
    // Ours: lying down or napping (features/seats-feature.js, game.js engine.playerSeat).
    // I918: not on the ground, or /lie anywhere would stop it.
    resting: /^(lie|nap)_/.test(String(engine.playerSeat?.()?.pose || '')) && !lyingOnGround(engine.playerSeat?.()),
    // Ours (#1980, Austin 2026-12-28, inventions afk-decay-pause): /afk or auto-snooze pauses energy loss.
    afk: engine.playerAfk === true,
  };
}

/** One onPeriodicEnergyLoss tick. Returns what happened (tests and QA data). */
export function runEnergyLossTick(engine) {
  const pc = engine.pc;
  if (!pc) return { skip: 'nopc', loss: 0 };
  const ctx = energyDecayContext(engine);
  const skip = energyLossSkip(ctx);
  if (skip) return { skip, loss: 0 };
  const before = Math.max(0, Number(pc.energy) || 0);
  const res = periodicEnergyLoss({ energy: before, energyMax: energyMax(pc), introDone: introDone(), newxpInstance: ctx.newxpInstance });
  if (!res.loss) return { skip: null, ...res };
  // metabolics_lose_energy: refused while dead, and in the intro and training1.
  if (engine.metabolicGate?.('energy', 'loss')?.ok === false) return { skip: 'gate', ...res, loss: 0 };
  // Asked above without a word (player.js onPeriodicEnergyLoss), so the door is asked quietly.
  loseEnergy(pc, res.loss, { quiet: true });
  engine.updateHud?.();
  return { skip: null, ...res };
}

function publish(engine, out) {
  engine.setData('energyLossTick', clock.period);
  engine.setData('energyLossTicks', ticks);
  engine.setData('energyLossSkip', out.skip || '');
  engine.setData('energyLossLast', out.loss || 0);
  engine.setData('energyLossEnergy', Math.round(Number(engine.pc?.energy) || 0));
}

export const energyDecayFeature = {
  id: ENERGY_DECAY_FEATURE_ID,

  init(engine) {
    const tick = Number(engine.param('energytick'));
    clock = createEnergyLossClock(tick > 0 ? Math.max(MIN_QA_TICK_MS, tick) : ENERGY_LOSS_TICK_MS);
    ticks = 0;
    engine.setData('energyLossTick', clock.period);
  },

  onTick(dtMs, now, engine) {
    if (!engine.started || !engine.pc) return;
    // On purpose (Austin 2026-11-12, kept): a hidden tab drains nothing, so a forgotten background
    // tab never runs you down; Glitch (players/player.js onPeriodicEnergyLoss 2358-2359 drained whenever isOnline()). Known gaps P6.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    // Ours (I1392, Austin 2026-12-31, inventions large-social): in the large Social, staying put, the clock stands
    // still, so talking costs nothing; it goes on from where it was once you walk or do something (js/ui/social-big.js).
    const rests = engine.socialRests?.() === true;
    if (rests !== resting) {
      resting = rests;
      engine.setData('energyLossRests', rests ? 'social' : '');
    }
    if (rests) return;
    const due = clock.advance(dtMs);
    for (let i = 0; i < due; i++) {
      ticks += 1;
      publish(engine, runEnergyLossTick(engine));
    }
  },

  /** Tests. */
  _reset() {
    clock = createEnergyLossClock(ENERGY_LOSS_TICK_MS);
    ticks = 0;
    resting = false;
  },
};
