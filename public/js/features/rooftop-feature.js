/**
 * Stargazing on a roof (#1008 / #1009; ours, inventions rooftop-stargazing; the rules in js/rooftop.js
 * STARGAZE / stargazeStep). Austin 2026-12-05: "The idea is this turns into the perfect place to view the
 * night sky." Stand still on a flat house roof or a flat Tower top under a night sky and the camera eases up
 * into the sky; now and then a lone shooting star crosses it (features/meteor-shower-feature.js stargazeStar,
 * drawn on this page alone, online too). Move, step off or let the sky grow light and the camera eases back.
 * Camera Mode keeps its own look: while it is on this leaves the camera alone.
 * QA: canvas data stargaze (off | settling | on), stargazeLook (the look's y), stargazeStars (lone stars asked).
 */
import { STARGAZE, easeLook, roofUnder, stargazeLookFor, stargazeStep } from '../rooftop.js?v=b2264ed0';
import { meteorStrength } from '../meteor-shower.js?v=8c9dadb2';

export const ROOFTOP_FEATURE_ID = 'rooftop';

const run = { state: null, look: 0, ours: false, stars: 0, last: '' };

function publish(engine) {
  const phase = run.state?.gazing ? 'on' : run.state ? 'settling' : 'off';
  const sig = `${phase}|${Math.round(run.look)}|${run.stars}`;
  if (sig === run.last) return;
  run.last = sig;
  engine.setData?.('stargaze', phase);
  engine.setData?.('stargazeLook', String(Math.round(run.look)));
  engine.setData?.('stargazeStars', String(run.stars));
}

/** The look this feature set back to nothing (a new street, Camera Mode taking over). */
function letGo(engine, { reset = true } = {}) {
  if (run.ours && reset) engine.setCameraLook?.(0, 0);
  run.ours = false;
  run.look = 0;
  run.state = null;
}

export const rooftopFeature = {
  id: ROOFTOP_FEATURE_ID,

  onStreetClear(engine) {
    letGo(engine);
  },

  onTick(dtMs, now, engine) {
    const p = engine.player;
    if (!p || !engine.started) return;
    if (engine.query?.('cameraModeActive', engine) === true) {
      // Camera Mode owns the look; it sets its own.
      letGo(engine, { reset: false });
      publish(engine);
      return;
    }
    const onRoof = roofUnder(engine.platforms, p) != null;
    const still = onRoof && Math.abs(Number(p.vx) || 0) < 0.05 && !p.climbing;
    const sky = meteorStrength(engine.meteorSky?.()?.look);
    const t = Date.now();
    const step = stargazeStep(run.state, { onRoof, still, sky, now: t, roll: Math.random() });
    run.state = step.state;
    if (step.star && engine.query?.('stargazeStar', engine) === true) run.stars += 1;
    const cam = engine.camera;
    const target = run.state?.gazing ? stargazeLookFor({ camY: cam?.y, camH: cam?.h, feetY: p.y, look: run.look, anchorY: engine.cameraAnchorY, topY: engine.cameraTopY }) : 0;
    if (target || run.ours) {
      run.look = easeLook(run.look, target, dtMs);
      run.ours = run.look !== 0;
      engine.setCameraLook?.(0, run.look);
    }
    publish(engine);
  },
};

/** Tests: the run state, and back to a fresh page. */
export const rooftopRun = () => run;
export function resetRooftop() {
  Object.assign(run, { state: null, look: 0, ours: false, stars: 0, last: '' });
}
