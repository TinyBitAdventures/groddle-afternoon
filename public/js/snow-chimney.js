/**
 * Down the chimney of a home on the snow (I1619; ours, inventions snow-chimney-way): a hop up onto it, in feet first, and out on the
 * hearth in two puffs of smoke (the piggy's, less pink). The avatar is this module's while it lasts (features/model-home-feature.js ownsAvatarMove).
 *
 * QA: canvas data snowChimney ('in', 'out').
 */
import { playSheetOverlay } from './overlay-art.js?v=41a46319';
import { CHIMNEY_ART } from './snow-hatch.js?v=f1453098';
import { textureFromUrl } from './textures.js?v=11bd5173';

/** In 60 fps frames: the hop onto it, and going down in it. `deep` is how far the feet go under the opening, past the whole of a Glitch. */
export const CHIMNEY_CLIMB = Object.freeze({ hop: 24, sink: 34, lift: 44, deep: 122 });

/** PURE: where the feet are `t` frames into it, going from { x, y } into `mouth`: { x, y, inside, done }. */
export function chimneyAt(t, from, mouth) {
  const { hop, sink, lift, deep } = CHIMNEY_CLIMB;
  const top = mouth.y + 10;
  if (t < hop) {
    const k = t / hop;
    return { x: from.x + (mouth.x - from.x) * k, y: from.y + (top - from.y) * k - lift * 4 * k * (1 - k), inside: false, done: false };
  }
  const k = Math.min(1, (t - hop) / sink);
  return { x: mouth.x, y: top + (deep - 10) * k * k, inside: true, done: k >= 1 };
}

let climb = null;
const calm = () => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true; } catch { return false; } };

/** The dark of the opening behind you, and the chimney's own front before you. */
function drawFront({ PIXI, entityLayer }, mouth) {
  const hole = new PIXI.Graphics();
  hole.ellipse(0, 0, 34, 10).fill({ color: 0xf3f8fb });
  hole.ellipse(0, 1, 28, 7).fill({ color: 0x2b1708 });
  hole.position.set(mouth.x, mouth.y + CHIMNEY_ART.mouthY);
  hole.zIndex = 30;
  const front = new PIXI.Sprite(textureFromUrl(CHIMNEY_ART.src));
  Object.assign(front, { width: CHIMNEY_ART.w, height: CHIMNEY_ART.h, x: mouth.x - CHIMNEY_ART.mouthX, y: mouth.y, zIndex: 95, visible: false });
  for (const s of [hole, front]) {
    s.eventMode = 'none';
    entityLayer.addChild(s);
  }
  return { hole, front };
}

function arrive(engine, to) {
  Object.assign(engine.player, { x: to.x, y: to.y, vx: 0, vy: 0, onGround: true });
  engine.setPlayerAnim?.('idle');
  engine.snapCamera?.();
  engine.query?.('roofWayTaken', engine);
  engine.playSound?.('PROTO_PUFF', { volume: 0.4 });
  engine.setData?.('snowChimney', 'out');
  const layer = engine.fxLayer || engine.entityLayer;
  if (!engine.PIXI || !layer) return;
  for (const side of [-30, 30]) {
    const puff = playSheetOverlay(engine.PIXI, 'smoke_puff', { layer, at: () => {
      if (puff.sprite) puff.sprite.tint = 0xbde4e8;
      return { x: to.x + side, y: to.y + 6 };
    }, durationMs: 1500, loop: false, zIndex: 70 });
  }
}

/** Into the chimney of `way` (js/snow-hatch.js snowWays), whose `target` is not there to take meanwhile. True when it starts. */
export function climbDownChimney(engine, { mouth, to }, target = null) {
  const p = engine.player;
  if (climb || !p || !mouth) return false;
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  if (calm() || !engine.PIXI || !engine.entityLayer) {
    arrive(engine, to);
    return true;
  }
  climb = { t: 0, from: { x: p.x, y: p.y }, mouth, to, target, ...drawFront(engine, mouth) };
  if (target) target.absent = true;
  engine.setData?.('snowChimney', 'in');
  return true;
}

/** Nothing of it left: it is over, or its home is off screen. */
export function dropChimneyClimb() {
  for (const s of climb ? [climb.hole, climb.front] : []) if (!s.destroyed) s.destroy();
  if (climb?.target) climb.target.absent = false;
  climb = null;
}

const owner = {
  input() { return undefined; },
  physics(dt, engine) {
    if (!climb || !engine.player) return;
    climb.t += dt;
    const at = chimneyAt(climb.t, climb.from, climb.mouth);
    Object.assign(engine.player, { x: at.x, y: at.y, vx: 0, vy: 0, onGround: true });
    engine.setPlayerAnim?.('idle');
    climb.front.visible = at.inside;
    if (!at.done) return;
    const { to } = climb;
    dropChimneyClimb();
    arrive(engine, to);
  },
};
/** Who moves the avatar: this, while you are in it. */
export const chimneyOwner = () => (climb ? owner : null);
