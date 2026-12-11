/**
 * The Firebog House's flames, alive (idea I440, ours, Austin 2026-12-11: "Glow and embers"). In Glitch
 * they were still: furniture_chassis_firebog_house.swf has 826 sprites and none with a second frame,
 * and the chassis code moves nothing.
 *
 * tools/house-flames cut each flame out of the house's branches (js/home-house-flames.js) and
 * js/home-house.js composeHouse({ flames: true }) draws them as pieces of their own just behind the cut
 * branches, so the leaf cups hide their bases. Here each one moves as the approved mockup has it:
 * - flicker: a lean (skew about its bottom centre) and a stretch (taller and thinner, then shorter and
 *   wider) from sums of sines, every flame on its own phase and every house on its own;
 * - a brightening copy of the flame added over it ('add') as it stretches;
 * - a warm glow round each flame, pulsing, added over the branches;
 * - embers rising from each flame's top, drifting and fading, a few at a time (EMBER_CAP a house).
 * Facing left mirrors the lean. Sizes are world px (the mockup's at 1.5 px per world px, divided).
 *
 * Keeping it cheap (as js/furniture-anim.js): one clock for every house, ticked from the homes
 * feature's onTick; a house off screen (checked every ON_SCREEN_CHECK_MS) or every house while the tab
 * is hidden stays as it is; reduced motion (the system setting) and lite graphics show the still
 * flames, Glitch's look. Nothing loads: the two soft textures are drawn once on a canvas.
 */

import { furnitureAnimAllowed } from './furniture-anim-core.js?v=eba4657f';

/** How often (ms) a house looks again at whether it is on screen. */
export const ON_SCREEN_CHECK_MS = 250;
/** Most embers in the air over one house at once. */
export const EMBER_CAP = 18;
/** World px per mockup px (the mockup drew the 3x art at 1.5 px per 1x px). */
const MOCK = 1 / 1.5;

/** The mockup's motion, in world px and seconds. */
export const FLAME_MOTION = Object.freeze({
  leanFreq: 3.2,
  stretchFreq: 5.5,
  lean: 0.06,
  stretch: 0.085,
  thin: 0.035,
  lit: 0.35,
  litAlpha: 0.5,
  glowRadius: 1.9,
  glowAlpha: 0.2,
  glowPulse: 0.07,
  glowFreq: 4,
  glowY: 0.55,
  emberRate: 1.3,
  emberLife: [1.1, 2.2],
  emberRise: [28 * MOCK, 54 * MOCK],
  emberDrift: 14 * MOCK,
  emberWobble: 8 * MOCK,
  emberRadius: [2 * MOCK, 4.2 * MOCK],
  emberY: 0.25,
});

/** PURE: smooth noise from summed sines, -1..1 (the mockup's nz). */
export function flameNoise(t, p, f) {
  return 0.5 * Math.sin(t * 1.7 * f + p) + 0.3 * Math.sin(t * 3.1 * f + p * 1.3) + 0.2 * Math.sin(t * 5.3 * f + p * 0.7);
}

/** PURE: flame k's phase in a house with `seed` (the mockup's golden-angle steps, shifted per house). */
export function flamePhase(k, seed = 0) {
  return k * 2.399 + 0.7 + seed;
}

/**
 * PURE: one flame's shape at time t (s): { lean (horizontal shear per px of height), sx, sy (scales),
 * lit (the brightening copy's strength, 0..lit) }. `mirrored` turns the lean round (facing left).
 */
export function flameShape(t, phase, mirrored = false, m = FLAME_MOTION) {
  const a = flameNoise(t, phase, m.leanFreq);
  const b = flameNoise(t + 3, phase * 1.9, m.stretchFreq);
  return {
    lean: (mirrored ? -1 : 1) * m.lean * a,
    sx: 1 - m.thin * b,
    sy: 1 + m.stretch * b,
    lit: Math.max(0, b) * m.lit,
  };
}

/** PURE: a flame's glow strength at time t (s). */
export function glowAlpha(t, phase, m = FLAME_MOTION) {
  return Math.max(0, m.glowAlpha + m.glowPulse * flameNoise(t, phase, m.glowFreq));
}

/**
 * PURE: new embers for one step of `dt` s over flame boxes [{ l, t, w, h }] (house px), at most `cap`
 * in the air: pushed onto `list` as { x, y, vx, vy, age, life, r, wob }. `rand` is Math.random.
 */
export function spawnEmbers(list, boxes, dt, { cap = EMBER_CAP, rand = Math.random, m = FLAME_MOTION } = {}) {
  if (!(dt > 0)) return list;
  for (const f of boxes) {
    if (list.length >= cap) break;
    if (rand() >= dt * m.emberRate) continue;
    list.push({
      x: f.l + f.w * (0.3 + rand() * 0.4),
      y: f.t + f.h * m.emberY,
      vx: (rand() - 0.5) * m.emberDrift,
      vy: -(m.emberRise[0] + rand() * (m.emberRise[1] - m.emberRise[0])),
      age: 0,
      life: m.emberLife[0] + rand() * (m.emberLife[1] - m.emberLife[0]),
      r: m.emberRadius[0] + rand() * (m.emberRadius[1] - m.emberRadius[0]),
      wob: rand() * 6,
    });
  }
  return list;
}

/** PURE: move every ember on by `dt` s and drop the burnt out (in place). Returns the list. */
export function stepEmbers(list, dt, m = FLAME_MOTION) {
  for (let k = list.length - 1; k >= 0; k--) {
    const e = list[k];
    e.age += dt;
    if (e.age > e.life) {
      list.splice(k, 1);
      continue;
    }
    e.x += (e.vx + Math.sin((e.age + e.wob) * 3) * m.emberWobble) * dt;
    e.y += e.vy * dt;
  }
  return list;
}

/** PURE: an ember's look: { q (life left 0..1), tint (0xRRGGBB), alpha, r (world px) }. */
export function emberLook(e) {
  const q = Math.max(0, 1 - e.age / e.life);
  const g = Math.round(120 + 110 * q);
  const b = Math.round(40 * q);
  return { q, tint: (255 << 16) | (g << 8) | b, alpha: q * 0.9, r: e.r * (0.6 + 0.4 * q) };
}

// ---------------------------------------------------------------------------
// Houses in a Pixi street
// ---------------------------------------------------------------------------

/** Every house with flames drawn now. */
const views = new Set();
const textures = new WeakMap();

function softTexture(PIXI, kind) {
  let t = textures.get(PIXI);
  if (!t) textures.set(PIXI, t = {});
  if (t[kind] && !t[kind].destroyed) return t[kind];
  const size = kind === 'glow' ? 64 : 16;
  const canvas = globalThis.document?.createElement?.('canvas');
  const g = canvas?.getContext?.('2d');
  // No 2D canvas (a test's fake page): a plain texture, never drawn as nothing moves there.
  if (!g) return PIXI.Texture?.WHITE || PIXI.Texture?.EMPTY;
  canvas.width = canvas.height = size;
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, kind === 'glow' ? 1 : 0, r, r, r);
  if (kind === 'glow') {
    // The mockup's glow: rgba(255,170,70) at the middle to rgba(255,120,40,0) at the rim.
    grad.addColorStop(0, 'rgba(255,170,70,1)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
  } else {
    // An ember: a round dot, soft only at its very edge (tinted per ember).
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  t[kind] = PIXI.Texture.from(canvas);
  return t[kind];
}

/**
 * Make a house container's flame pieces (children with houseLayer 'flame', from composeHouse
 * { flames: true }) move. `seed` shifts every phase (a different flicker per house; random when not
 * given). Returns the handle, or null when the house has no flames.
 */
export function attachHouseFlames(PIXI, box, { seed = Math.random() * 100 } = {}) {
  if (!PIXI || !box) return null;
  const sprites = box.children.filter((c) => c.houseLayer === 'flame');
  if (!sprites.length) return null;
  const at = box.children.indexOf(sprites[sprites.length - 1]) + 1;
  const flames = sprites.map((spr, k) => {
    // The brightening copy, added over the flame (the mockup's 'lighter' copy); all copies after all flames, one batch.
    const lit = new PIXI.Sprite(spr.texture);
    // The copy takes the flame's own anchor (composeHouse: its bottom centre), so it sits right over it.
    lit.anchor.set(spr.anchor.x, spr.anchor.y);
    lit.x = spr.x;
    lit.y = spr.y;
    lit.scale.set(spr.scale.x, spr.scale.y);
    lit.blendMode = 'add';
    lit.visible = false;
    lit.noRim = true;
    lit.eventMode = 'none';
    lit.houseLayer = 'flame-lit';
    // The flame's box in house px, from its piece (composeHouse: its bottom centre at x, y).
    const op = spr.houseOp || { w: spr.texture.width, h: spr.texture.height };
    const w = Math.abs(spr.scale.x) * op.w;
    const h = Math.abs(spr.scale.y) * op.h;
    return { spr, lit, base: { x: spr.scale.x, y: spr.scale.y }, phase: flamePhase(k, seed), box: { l: spr.x - w / 2, t: spr.y - h, w, h }, glow: null };
  });
  flames.forEach((f, k) => box.addChildAt(f.lit, at + k));
  // Glow and embers over the whole house (the mockup draws them after every part), one additive layer.
  const over = new PIXI.Container();
  over.label = 'house-flames';
  over.noRim = true;
  over.eventMode = 'none';
  over.visible = false;
  const glowTex = softTexture(PIXI, 'glow');
  for (const f of flames) {
    const g = new PIXI.Sprite(glowTex);
    g.anchor.set(0.5);
    g.blendMode = 'add';
    const r = f.box.w * FLAME_MOTION.glowRadius;
    g.width = g.height = 2 * r;
    g.x = f.box.l + f.box.w / 2;
    g.y = f.box.t + f.box.h * FLAME_MOTION.glowY;
    over.addChild(g);
    f.glow = g;
  }
  const emberLayer = new PIXI.Container();
  over.addChild(emberLayer);
  box.addChild(over);
  const v = {
    PIXI, box, flames, over, emberLayer, emberTex: softTexture(PIXI, 'ember'),
    mirrored: sprites[0].scale.x < 0, embers: [], dots: [], last: null, seen: -Infinity, onScreen: false, moving: false,
  };
  box.houseFlames = v;
  views.add(v);
  return v;
}

/** Back to the still flames (Glitch's look): every flame as drawn, no copies, glow or embers. */
function still(v) {
  for (const f of v.flames) {
    if (f.spr.destroyed) continue;
    f.spr.scale.set(f.base.x, f.base.y);
    f.spr.skew.x = 0;
    f.lit.visible = false;
  }
  v.over.visible = false;
  v.embers.length = 0;
  for (const d of v.dots) d.visible = false;
  v.moving = false;
  v.last = null;
}

function onScreen(v, screen) {
  for (let c = v.box; c; c = c.parent) if (c.visible === false) return false;
  if (!screen) return true;
  const b = v.box.getBounds?.();
  if (!b) return true;
  return b.maxX > 0 && b.maxY > 0 && b.minX < screen.width && b.minY < screen.height;
}

function drawEmbers(v) {
  const { PIXI } = v;
  while (v.dots.length < v.embers.length) {
    const d = new PIXI.Sprite(v.emberTex);
    d.anchor.set(0.5);
    d.blendMode = 'add';
    v.emberLayer.addChild(d);
    v.dots.push(d);
  }
  v.dots.forEach((d, k) => {
    const e = v.embers[k];
    d.visible = Boolean(e);
    if (!e) return;
    const look = emberLook(e);
    d.x = e.x;
    d.y = e.y;
    d.tint = look.tint;
    d.alpha = look.alpha;
    d.width = d.height = 2 * look.r;
  });
}

/** One house at `t` s, `dt` s since its last step. */
function stepHouse(v, t, dt) {
  for (const f of v.flames) {
    const s = flameShape(t, f.phase, v.mirrored);
    f.spr.scale.set(f.base.x * s.sx, f.base.y * s.sy);
    // Pixi's skew.x shears by sin(skew) * scale.y; the mockup's shear is lean per px of height.
    f.spr.skew.x = Math.asin(Math.max(-1, Math.min(1, s.lean / s.sy)));
    f.lit.scale.set(f.spr.scale.x, f.spr.scale.y);
    f.lit.skew.x = f.spr.skew.x;
    f.lit.visible = s.lit > 0.002;
    f.lit.alpha = s.lit * FLAME_MOTION.litAlpha;
    f.glow.alpha = glowAlpha(t, f.phase);
  }
  stepEmbers(v.embers, dt);
  spawnEmbers(v.embers, v.flames.map((f) => f.box), dt);
  drawEmbers(v);
  v.over.visible = true;
  v.moving = true;
}

/**
 * Move every house's flames to the shared clock `now` (ms; the homes feature's tick). `screen` is the
 * canvas size in CSS px (houses outside it stay put); `hidden` is the tab's visibility.
 */
export function tickHouseFlames(now, { screen = null, hidden = Boolean(globalThis.document?.hidden) } = {}) {
  if (!views.size) return;
  const allowed = furnitureAnimAllowed();
  for (const v of [...views]) {
    if (v.box.destroyed || v.box.houseFlames !== v || v.flames.some((f) => f.spr.destroyed)) {
      views.delete(v);
      continue;
    }
    if (!allowed) {
      if (v.moving) still(v);
      continue;
    }
    if (hidden) {
      v.last = null;
      continue;
    }
    if (now - v.seen >= ON_SCREEN_CHECK_MS) {
      v.seen = now;
      v.onScreen = onScreen(v, screen);
    }
    if (!v.onScreen) {
      v.last = null;
      continue;
    }
    const dt = v.last == null ? 0 : Math.min(0.05, Math.max(0, (now - v.last) / 1000));
    v.last = now;
    stepHouse(v, now / 1000, dt);
  }
}

/** QA: { houses, moving, flames, embers, glows } over every house drawn now. */
export function houseFlamesState() {
  const list = [...views].filter((v) => !v.box.destroyed);
  return {
    houses: list.length,
    moving: list.filter((v) => v.moving && v.onScreen).length,
    flames: list.reduce((n, v) => n + v.flames.length, 0),
    embers: list.reduce((n, v) => n + v.embers.length, 0),
    allowed: furnitureAnimAllowed(),
  };
}
