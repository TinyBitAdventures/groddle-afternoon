/**
 * Sliding down a snowy roof (I1391; js/roof-slide.js has the rule and the numbers): hold Down on the slope of the gingerbread
 * house's or the log cabin's roof, on the street of winter model houses and on the Quarter's own. The slide has the avatar
 * while it lasts (game.js `ownsAvatarMove`), seated as on the ground and tipped to the roof, and lets go over the eave: from
 * there it is an ordinary fall. Snow comes up behind and where you land. The other players see where you are, as ever.
 *
 * QA: canvas data roofSlide ('on', 'off:<px a second>' at the eave, 'jump', 'landed').
 */
import { GROUND_POSE } from '../sit-lie.js?v=8af034e8';
import { poseSheetFor } from '../avatar-anims.js?v=6f84ecbc';
import { slideHeading, slideUnder, startSlide, stepSlide } from '../roof-slide.js?v=f454d860';

export const ROOF_SLIDE_FEATURE_ID = 'roof-slide';

/** The slide under way, its street, and whether a fall off a roof has yet to land. */
let slide = null;
let street = '';
let falling = false;
/** Flakes in the air: { g, vx, vy, left }. */
let flakes = [];
let sprayIn = 0;

const calm = () => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true; } catch { return false; } };

function spray(engine, x, y, n, dir = 0) {
  const { PIXI, entityLayer } = engine;
  if (!PIXI?.Graphics || !entityLayer || calm()) return;
  for (let i = 0; i < n; i += 1) {
    const g = new PIXI.Graphics();
    g.circle(0, 0, 2 + Math.random() * 3.5).fill({ color: 0xffffff, alpha: 0.9 });
    g.position.set(x + (Math.random() - 0.5) * 22, y - Math.random() * 6);
    g.zIndex = 60;
    g.eventMode = 'none';
    entityLayer.addChild(g);
    flakes.push({ g, vx: (Math.random() - 0.5) * 2.6 - dir * 1.2, vy: -1 - Math.random() * 2.2, left: 1 });
  }
}

function clearFlakes() {
  for (const { g } of flakes) if (!g.destroyed) g.destroy();
  flakes = [];
}

function stepFlakes(dt) {
  if (!flakes.length) return;
  flakes = flakes.filter((f) => {
    if (f.g.destroyed) return false;
    f.left -= dt / 34;
    if (f.left <= 0) {
      f.g.destroy();
      return false;
    }
    f.vy += 0.14 * dt;
    f.g.x += f.vx * dt;
    f.g.y += f.vy * dt;
    f.g.alpha = Math.min(1, f.left * 1.6);
    return true;
  });
}

/** Up off the roof: the avatar is the game's again, moving as it was. */
function letGo(engine, how) {
  const p = engine.player;
  slide = null;
  if (!p) return;
  p.rotation = 0;
  p.glitchState = null;
  p.onGround = false;
  engine.setPlayerAnim?.('idle');
  engine.setData?.('roofSlide', how);
}

const owner = {
  input({ jump }, engine) {
    if (!jump || !slide) return undefined;
    const { vx } = slideHeading(slide);
    letGo(engine, 'jump');
    Object.assign(engine.player, { vx, vy: -6 });
    falling = true;
    return 'jumped';
  },

  physics(dt, engine) {
    const p = engine.player;
    if (!slide || !p) return;
    stepSlide(slide, engine.platforms, dt);
    const { vx, vy, angle } = slideHeading(slide);
    Object.assign(p, { x: slide.x, y: slide.y, vx, vy: 0, onGround: true, facing: slide.dir < 0 ? 'left' : 'right' });
    if (slide.off) {
      const speed = Math.round(slide.speed * 60);
      letGo(engine, `off:${speed}`);
      Object.assign(p, { vx, vy });
      falling = true;
      return;
    }
    // Seated, legs to the way down; standing with the sheet still on its way.
    const sheet = poseSheetFor(GROUND_POSE);
    if (p.anims && p.pack) engine.glitchIdleSheet?.(p.pack, sheet);
    if (p.anims?.[GROUND_POSE]?.length) engine.setPlayerGlitchState?.(GROUND_POSE);
    else engine.setPlayerAnim?.('idle');
    p.rotation = slide.dir * angle;
    engine.applyPlayerFacing?.();
    sprayIn -= dt;
    if (sprayIn <= 0) {
      sprayIn = 4;
      spray(engine, p.x - slide.dir * 14, p.y, 2, slide.dir);
    }
  },
};

export const roofSlideFeature = {
  id: ROOF_SLIDE_FEATURE_ID,

  onStreetEnter(next) {
    street = next?.tsid || '';
  },

  onStreetClear(engine) {
    if (slide && engine?.player) letGo(engine, '');
    slide = null;
    falling = false;
    street = '';
    clearFlakes();
  },

  ownsAvatarMove(engine) {
    if (slide) return owner;
    const p = engine.player;
    if (!street || engine.holdingDown !== true || !p || p.climbing || !(p.vy >= 0) || engine.acting?.()) return null;
    const under = slideUnder(engine.platforms, p.x, p.y);
    if (!under) return null;
    slide = startSlide(under, p.x);
    falling = false;
    sprayIn = 0;
    engine.setData?.('roofSlide', 'on');
    return owner;
  },

  onTick(dtMs, now, engine) {
    stepFlakes((Math.min(100, Number(dtMs) || 0) * 60) / 1000);
    if (!falling || slide || engine.player?.onGround !== true) return;
    falling = false;
    spray(engine, engine.player.x, engine.player.y, 14);
    engine.playSound?.('PROTO_PUFF', { volume: 0.35 });
    engine.setData?.('roofSlide', 'landed');
  },
};
