/**
 * The Disco Ball's light in a hosted event's room (I1312, I1362, Austin 2026-12-31): soft spots that drift over
 * the wall and the floor as the ball turns, behind the furniture and the people. Ours: Glitch's ball
 * (catalog_furniture.js, its turning art is Tiny Speck's) lit nothing.
 *
 * The spots are what a mirror ball really does: rows of little mirrors round it, each throwing one spot on a flat
 * wall behind, so they stand close together by the ball, spread out and grow away from it, and pass the middle
 * slowly. Nothing flashes: a spot keeps its light the whole way and only fades out softly far to the sides.
 *
 * Cheap: one small picture drawn once, and about 110 sprites of it (a third on phones). Reduced motion: the same
 * spots, still.
 */

/** Seconds a whole turn takes: slow enough that a spot near the ball moves about 30 px a second. */
export const DISCO_TURN_S = 60;
/** How bright the brightest spots are (0 to 1): names and signs in front stay easy to read. */
export const DISCO_SPOT_ALPHA = 0.5;
/** The wall is this far behind the ball: it sets how far apart the spots stand. */
const WALL_FAR = 290;
/** Spots past this angle to a side are not drawn; they fade from FADE_FROM on. */
const SIDE_MAX = 1.3;
const FADE_FROM = 0.95;
/** Each row's tilt (radians, down is more) and how many mirrors it has round the ball. */
const ROWS = Object.freeze([-0.3, -0.14, 0.02, 0.18, 0.33, 0.47, 0.6, 0.72, 0.83, 0.93]);
const ROUND = 26;
/** White most of all, with a little of the party's colours. */
const TINTS = Object.freeze([0xffffff, 0xffffff, 0xbfdcff, 0xffffff, 0xffe2a0, 0xffffff, 0xffc4ec, 0xffffff]);
/** The beams: faint and few, from the ball to the floor. */
const BEAMS = 5;
const BEAM_ALPHA = 0.07;
const TURN = Math.PI * 2;

/** The mirrors that throw a spot. `lite` (phones, lite graphics) keeps about a third, spread evenly. */
export function discoSpots({ lite = false } = {}) {
  const out = [];
  ROWS.forEach((tilt, r) => {
    if (lite && r % 2) return;
    const step = lite ? 1.5 : 1;
    const n = Math.floor(ROUND / step);
    for (let i = 0; i < n; i += 1) {
      const k = (i * 7 + r * 3) % 16;
      out.push({ turn: ((i + (r % 2) / 2) / n) * TURN, tilt, tint: TINTS[k % TINTS.length], light: 0.55 + 0.45 * (((i * 5 + r * 11) % 9) / 8) });
    }
  });
  return out;
}

/**
 * Where a mirror's spot is now: `room` is { x, y } the ball's middle, { l, r, top, floor, bottom } the wall and the
 * floor under it. Writes { x, y, s, sy, a } into `out` (a 0: not on the wall) so a frame makes no garbage.
 */
export function spotAt(spot, angle, room, out) {
  let side = (spot.turn + angle) % TURN;
  if (side > Math.PI) side -= TURN;
  if (side < -Math.PI) side += TURN;
  const abs = Math.abs(side);
  out.a = 0;
  if (abs >= SIDE_MAX) return out;
  const far = 1 / Math.cos(side);
  const x = room.x + WALL_FAR * Math.tan(side);
  let y = room.y + WALL_FAR * Math.tan(spot.tilt) * far;
  if (x < room.l + 14 || x > room.r - 14 || y < room.top + 10) return out;
  let a = abs <= FADE_FROM ? 1 : 1 - (abs - FADE_FROM) / (SIDE_MAX - FADE_FROM);
  // Soft edges at the room's sides too, so a spot never pops in or out.
  a *= Math.min(1, (x - room.l - 14) / 110, (room.r - 14 - x) / 110);
  // Down by the floor a spot flattens and dims a little, so it slides from the wall onto the floor without a jump.
  const near = Math.min(1, Math.max(0, (room.floor - y) / 40));
  const flat = 0.38 + 0.62 * near;
  if (y > room.floor) {
    // It fell on the floor: seen from low down, so it comes much less far and lies flat.
    y = room.floor + (y - room.floor) * 0.24;
    if (y > room.bottom - 8) return out;
    a *= Math.min(1, (room.bottom - 8 - y) / 30) * 0.8;
  } else {
    a *= Math.min(1, (y - room.top - 10) / 60) * (0.8 + 0.2 * near);
  }
  out.x = x;
  out.y = y;
  out.s = Math.min(1.9, far ** 0.6);
  out.sy = out.s * flat;
  out.a = Math.max(0, a) * spot.light;
  return out;
}

let spotTex = null;
let beamTex = null;

/** The one picture: a soft rounded square (a little mirror's own shape) in a faint halo. */
function spotTexture(PIXI) {
  if (spotTex && !spotTex.destroyed) return spotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const halo = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  halo.addColorStop(0, 'rgba(255,255,255,0.42)');
  halo.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 64, 64);
  // Drawn as a few squares inside each other: soft edges without a canvas filter (Safari has none).
  for (let i = 0; i < 6; i += 1) {
    const r = 14 - i;
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.beginPath();
    g.moveTo(32 - r + 4, 32 - r);
    g.arcTo(32 + r, 32 - r, 32 + r, 32 + r, 4);
    g.arcTo(32 + r, 32 + r, 32 - r, 32 + r, 4);
    g.arcTo(32 - r, 32 + r, 32 - r, 32 - r, 4);
    g.arcTo(32 - r, 32 - r, 32 + r, 32 - r, 4);
    g.fill();
  }
  spotTex = PIXI.Texture.from(c);
  return spotTex;
}

/** A beam: a thin wedge, bright by the ball and gone before the floor, soft at its edges. */
function beamTexture(PIXI) {
  if (beamTex && !beamTex.destroyed) return beamTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i += 1) {
    const w = 30 - i * 3;
    const down = g.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, 'rgba(255,255,255,0.3)');
    down.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = down;
    g.beginPath();
    g.moveTo(31, 0);
    g.lineTo(33, 0);
    g.lineTo(32 + w, 256);
    g.lineTo(32 - w, 256);
    g.fill();
  }
  beamTex = PIXI.Texture.from(c);
  return beamTex;
}

const at = { x: 0, y: 0, s: 1, sy: 1, a: 0 };

/**
 * The light of one ball: { view, tick(now) }. `room` as in spotAt. `pale` (a light wall) draws a little stronger,
 * or the spots would be lost on it. Null without a page to draw the picture on (tests).
 */
export function createDiscoLight(PIXI, room, { lite = false, pale = false } = {}) {
  if (typeof document === 'undefined' || !PIXI?.Sprite || !PIXI.Texture?.from) return null;
  let tex;
  let beam;
  try {
    tex = spotTexture(PIXI);
    beam = beamTexture(PIXI);
  } catch {
    return null; // No 2D canvas: the room is as it was, without the spots.
  }
  const view = new PIXI.Container();
  view.label = 'disco-light';
  view.eventMode = 'none';
  const strong = DISCO_SPOT_ALPHA * (pale ? 1.6 : 1);
  const beams = [];
  for (let i = 0; i < (lite ? 0 : BEAMS); i += 1) {
    const sp = new PIXI.Sprite(beam);
    sp.anchor.set(0.5, 0);
    sp.x = room.x;
    sp.y = room.y;
    sp.blendMode = 'add';
    view.addChild(sp);
    beams.push({ sp, turn: (i / BEAMS) * TURN });
  }
  const list = discoSpots({ lite }).map((spot) => {
    const sp = new PIXI.Sprite(tex);
    sp.anchor.set(0.5, 0.5);
    sp.tint = spot.tint;
    sp.blendMode = 'add';
    sp.visible = false;
    view.addChild(sp);
    return { spot, sp };
  });
  let drawn = null;
  return {
    view,
    count: list.length,
    /** Draw the spots for `now` (ms); `still` (reduced motion) keeps them where they are. */
    tick(now, { still = false } = {}) {
      const angle = still ? 0.05 : ((now / 1000 / DISCO_TURN_S) % 1) * TURN;
      if (view.destroyed || angle === drawn) return;
      drawn = angle;
      for (const { spot, sp } of list) {
        spotAt(spot, angle, room, at);
        const on = at.a > 0.01;
        sp.visible = on;
        if (!on) continue;
        sp.x = at.x;
        sp.y = at.y;
        sp.scale.set(0.62 * at.s, 0.62 * at.sy);
        sp.rotation = at.sy < at.s ? 0 : (at.x - room.x) * 0.0004;
        sp.alpha = Math.min(1, at.a * strong);
      }
      for (const { sp, turn } of beams) {
        // Leaning slowly from side to side, each in its own time: never a sweep over the room.
        const lean = Math.sin(turn + angle * 2) * 1.05;
        sp.rotation = -lean;
        const len = Math.min(640, (room.floor - room.y) / Math.max(0.35, Math.cos(lean)));
        sp.scale.set(1.5, len / 256);
        sp.alpha = BEAM_ALPHA * strong * 2;
      }
    },
  };
}
