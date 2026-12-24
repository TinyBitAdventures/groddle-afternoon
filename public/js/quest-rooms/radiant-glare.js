/**
 * Radiant Glare (quests/radiant_glare.js + radiant_glare_rem.js).
 *
 * Source: onStarted makes a private copy of LIFFFRAHB4A3JHJ (the reminisce
 * copy LIFQ6PP37QB3PDA, both hub 135 "Radiant Glare" in inc_data_maps_prod.js)
 * at its marker_teleport, with a 5 * 60 second exit delay and preserve_links.
 * Leaving before the quest is complete fails it (onExitLocation sets `leave`,
 * then failQuest). The requirements are the flags `solved_puzzle` ("You made
 * it!") and `leave` ("Complete the Journey"). First run: 1500 currants,
 * 200 mood, 200 energy, 150 Alph favor; reminisce: 350 currants, 200 mood,
 * 50 Alph favor. items/focusing_orb.js refuses to work inside either copy
 * ("I'd say, doing that would give you an unfair advantage.").
 *
 * Neither template (nor any instantiated copy) is in the locations dump, and
 * the level's lamps, orbs and colour panels were location scripts, not items,
 * so the level is rebuilt from the level designer's own run-through
 * (reference video ZQQydNM9THI): one tall dark shaft climbed floor by floor
 * "toward the radiant glare above". Platforms only exist while light of their
 * colour falls on them.
 *  1. Three lamps. Touching a glowing orb switches on the wall lamp of its
 *     colour for about ten seconds (timed from the footage, where a slow climb
 *     drops the player back to the floor): yellow leads to the blue orb, blue
 *     to the red one, red to the ladder.
 *  2. The mixer. A console with two banks of red, yellow and blue bulbs; the
 *     lamp shows the mix (red + yellow orange, red + blue purple, yellow +
 *     blue green). Green climbs to the ladder; purple to a bonus quoin.
 *  3. The totem. The same mixer stood on end, its top bank out of reach:
 *     "Can't reach a button? I heard clicking on it works just as well."
 *     Blue climbs halfway; switching to purple from up there (clicking the
 *     red bulb from afar) carries on to the ladder.
 *  4. The glare. A rainbow over the EXIT door, quoins along its arch.
 * No recovered deco matches the wall spotlights, disc platforms, stone
 * floors, console bulbs or pipe knobs, so they are made for Groddle
 * (light-rig-art.js, shared with Walk Toward the Light; provenance in
 * tools/provenance/made-decos.json); the rails, stems and light cones
 * are vectors in the footage's palette. The EXIT is Tiny Speck's striped door
 * under a grey firebog plank (drawDoor). The rainbow is Tiny Speck's own `rainbow`
 * deco (quest02.swf in tinyspeck/glitch-locations, CC0; the shipped
 * decos/groddle/rainbow is the byte-identical copy in groddle1.swf), whose
 * soft, faded bands match players' Snaps of this room (round3-levels-2026-10-29
 * LIFFFRAHB4A3JHJ, reference only).
 */

import { BODY_H, JUMP_GAP, JUMP_RISE, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=a78c7f9c';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { EXIT_DOOR, bulbSprite, dishSprite, exitDoorSprite, knobSprite, ledgeStrip, spotlightBeamX, spotlightSprite } from './light-rig-art.js?v=8ce26733';

export const W = 1100;
export const H = 3400;
/** Walking surfaces of the four floors, bottom to top. */
export const FLOORS = Object.freeze({ lamps: 3240, mixer: 2210, totem: 1390, glare: 390 });
/** The dark slab under each upper floor. */
export const SLAB = 120;
/** Wall lamps in the first room stay on this long after their orb is touched (footage: about ten seconds). */
export const LAMP_MS = 10_000;
/** The last stretch of a lamp's time flickers. */
export const LAMP_WARN_MS = 2_500;
/**
 * source: quests/radiant_glare.js onStarted 107-110 (and _rem 120-123): questInstanceLocation(..., 5*60, {preserve_links: true}). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
export const HINT = "Can't reach a button? I heard clicking on it works just as well.";

export const LIGHT = Object.freeze({
  red: { hex: 0xe8584a, css: '#e8584a', glow: 0xff6a55, label: 'Red' },
  yellow: { hex: 0xe8d54a, css: '#e8d54a', glow: 0xfff07a, label: 'Yellow' },
  blue: { hex: 0x4f6fe0, css: '#6f8cff', glow: 0x6f8cff, label: 'Blue' },
  orange: { hex: 0xf09a3a, css: '#f09a3a', glow: 0xffb055, label: 'Orange' },
  purple: { hex: 0xb45ad6, css: '#c77ae6', glow: 0xd27cff, label: 'Purple' },
  green: { hex: 0x4fc45a, css: '#5fd36a', glow: 0x6fe07a, label: 'Green' },
});
export const PRIMARIES = Object.freeze(['red', 'yellow', 'blue']);

const MIXES = Object.freeze({ 'red+yellow': 'orange', 'blue+red': 'purple', 'blue+yellow': 'green' });

/** The colour a mixer shows for its two banks' bulbs (either may be null). */
export function mixColor(a, b) {
  if (!a && !b) return null;
  if (!a || !b || a === b) return a || b;
  return MIXES[[a, b].sort().join('+')] || null;
}

/** Which floor a y (feet) belongs to. */
export function tierAt(y) {
  if (y > FLOORS.mixer + 20) return 'lamps';
  if (y > FLOORS.totem + 20) return 'mixer';
  if (y > FLOORS.glare + 20) return 'totem';
  return 'glare';
}

/* ------------------------------------------------------------------ */
/* Layout                                                               */
/* ------------------------------------------------------------------ */

const PW = 150;

/** The rainbow's walking line over the EXIT: ends 80 px up (a hop), crown 230 px up. */
export function rainbowY(x) {
  const t = (x - 200) / 700;
  if (t < 0 || t > 1) return null;
  return FLOORS.glare - 80 - 150 * Math.sin(Math.PI * t);
}

export function radiantLayout() {
  const F = FLOORS;
  const platforms = [];
  const add = (tier, colors, cx, y, w = PW, extra = {}) => {
    const list = Array.isArray(colors) ? colors : [colors];
    platforms.push({ id: `${tier}_${list.join('-')}_${cx}_${y}`, tier, colors: list, x1: cx - w / 2, x2: cx + w / 2, y, cx, ...extra });
  };
  // 1. Three lamps: yellow -> blue orb, blue -> red orb, red -> ladder.
  add('lamps', 'yellow', 700, 3150);
  add('lamps', 'yellow', 900, 3060);
  add('lamps', 'yellow', 1020, 2970);
  add('lamps', 'blue', 860, 2880);
  add('lamps', 'blue', 640, 2790);
  add('lamps', 'blue', 420, 2700);
  add('lamps', 'red', 600, 2610);
  add('lamps', 'red', 820, 2520);
  add('lamps', 'red', 1010, 2430);
  // 2. The mixer (console top 2140). Green is the way; purple a bonus; the rest dead ends.
  add('mixer', 'green', 830, 2060);
  add('mixer', 'green', 1010, 1970);
  add('mixer', 'green', 820, 1880);
  add('mixer', 'green', 590, 1790);
  add('mixer', 'green', 370, 1700);
  add('mixer', 'green', 150, 1610);
  add('mixer', 'purple', 280, 2060);
  add('mixer', 'purple', 110, 1970);
  add('mixer', 'purple', 320, 1880);
  add('mixer', 'purple', 540, 1795);
  add('mixer', 'purple', 760, 1710);
  add('mixer', 'purple', 980, 1625);
  add('mixer', 'red', 850, 2050);
  add('mixer', 'red', 1020, 1960);
  add('mixer', 'yellow', 270, 2050);
  add('mixer', 'yellow', 100, 1960);
  add('mixer', 'blue', 840, 2055);
  add('mixer', 'blue', 1010, 1965);
  add('mixer', 'blue', 860, 1875);
  add('mixer', 'orange', 260, 2055);
  add('mixer', 'orange', 90, 1965);
  add('mixer', 'orange', 300, 1875);
  // 3. The totem (slab 1295). Blue to the two-tone platform, purple on to the ledge.
  add('totem', 'blue', 790, 1210);
  add('totem', 'blue', 980, 1120);
  add('totem', 'blue', 800, 1030);
  add('totem', ['blue', 'purple'], 600, 940, PW, { junction: true });
  add('totem', 'purple', 800, 850);
  add('totem', 'purple', 990, 760);
  add('totem', 'purple', 410, 1210);
  add('totem', 'purple', 210, 1120);
  add('totem', 'orange', 400, 1205);
  add('totem', 'orange', 190, 1115);
  add('totem', 'orange', 380, 1025);
  add('totem', 'orange', 180, 935);
  add('totem', 'green', 790, 1205);
  add('totem', 'green', 990, 1115);
  add('totem', 'red', 420, 1210);
  add('totem', 'red', 230, 1120);
  add('totem', 'yellow', 800, 1205);
  add('totem', 'yellow', 990, 1115);

  const console = { cx: 550, x1: 390, x2: 710, top: F.mixer - 70 };
  // The upper bank hangs on a tall stem, just under the two-tone disc: out of reach, but in view from up there.
  const totem = { cx: 600, x1: 520, x2: 680, top: F.totem - 95, bankA: F.totem - 38, bankB: 1010 };
  return {
    platforms,
    // Permanent walking lines: the floors, the console, the totem slab, the ledge under the last ladder.
    solids: [
      { id: 'rg_floor_lamps', x1: 0, x2: W, y: F.lamps },
      { id: 'rg_floor_mixer', x1: 0, x2: W, y: F.mixer },
      { id: 'rg_floor_totem', x1: 0, x2: W, y: F.totem },
      { id: 'rg_floor_glare', x1: 0, x2: W, y: F.glare },
      { id: 'rg_console', x1: console.x1, x2: console.x2, y: console.top },
      { id: 'rg_totem_slab', x1: totem.x1, x2: totem.x2, y: totem.top },
      { id: 'rg_ledge', x1: 930, x2: W, y: 670 },
    ],
    console,
    totem,
    ladders: [
      { id: 'lamps', x: 1040, yTop: F.mixer, yBot: 2430 },
      { id: 'mixer', x: 120, yTop: F.totem, yBot: 1610 },
      { id: 'totem', x: 1040, yTop: F.glare, yBot: 670 },
    ],
    // Touch an orb to light its lamp (room 1).
    orbs: [
      { color: 'yellow', x: 480, y: F.lamps - 46 },
      { color: 'blue', x: 1020, y: 2970 - 62 },
      { color: 'red', x: 400, y: 2700 - 92 },
    ],
    lamps: [
      { id: 'yellow', tier: 'lamps', side: 'L', y: 3080 },
      { id: 'blue', tier: 'lamps', side: 'R', y: 2800 },
      { id: 'red', tier: 'lamps', side: 'L', y: 2540 },
      { id: 'mixer', tier: 'mixer', side: 'R', y: 1880 },
      { id: 'totem', tier: 'totem', side: 'L', y: 1040 },
    ],
    // Bulbs: bank a / b of each panel, three primaries each.
    bulbs: [
      ...PRIMARIES.map((color, i) => ({ id: `mixer_a_${color}`, panel: 'mixer', bank: 'a', color, x: 430 + i * 40, y: F.mixer - 30 })),
      ...PRIMARIES.map((color, i) => ({ id: `mixer_b_${color}`, panel: 'mixer', bank: 'b', color, x: 590 + i * 40, y: F.mixer - 30 })),
      ...PRIMARIES.map((color, i) => ({ id: `totem_a_${color}`, panel: 'totem', bank: 'a', color, x: totem.cx - 40 + i * 40, y: totem.bankA })),
      ...PRIMARIES.map((color, i) => ({ id: `totem_b_${color}`, panel: 'totem', bank: 'b', color, x: totem.cx - 40 + i * 40, y: totem.bankB })),
    ],
    quoins: [
      { x: 600, y: 2535, type: 'xp' },
      { x: 980, y: 1555, type: 'xp' },
      { x: 180, y: 865, type: 'xp' },
      { x: 1000, y: 608, type: 'xp' },
      ...[0.15, 0.5, 0.85].map((t) => ({ x: Math.round(200 + 700 * t), y: Math.round(rainbowY(200 + 700 * t) - 44), type: 'xp' })),
    ],
    door: { x: 470, y: F.glare },
    spawn: { x: 150, y: F.lamps },
    // The lighting a player follows, room by room (tests walk it).
    solution: {
      lamps: [['yellow'], ['yellow', 'blue'], ['blue', 'red']],
      mixer: { a: 'yellow', b: 'blue' },
      totem: [{ a: 'blue', b: null }, { a: 'blue', b: 'red' }],
    },
  };
}

/** Lit colours per floor for a light state at `now`. */
export function litByTier(state, now = Date.now()) {
  const lamps = new Set();
  for (const [color, until] of Object.entries(state?.lampUntil || {})) if (until > now) lamps.add(color);
  const mixer = mixColor(state?.mixer?.a, state?.mixer?.b);
  const totem = mixColor(state?.totem?.a, state?.totem?.b);
  return { lamps, mixer: new Set(mixer ? [mixer] : []), totem: new Set(totem ? [totem] : []), glare: new Set() };
}

export function isLit(platform, lit) {
  const on = lit?.[platform.tier];
  return Boolean(on && platform.colors.some((c) => on.has(c)));
}

/** Every walking line for a lighting: the permanent ones and the lit platforms. */
export function walkable(layout, lit) {
  const out = layout.solids.map((s) => ({ id: s.id, x1: s.x1, y1: s.y, x2: s.x2, y2: s.y, style: 'invisible' }));
  // The rainbow, as short segments along its arch.
  for (let x = 200; x < 900; x += 35) {
    const x2 = Math.min(900, x + 35);
    out.push({ id: `rg_rainbow_${x}`, x1: x, y1: Math.round(rainbowY(x)), x2, y2: Math.round(rainbowY(x2)), style: 'invisible' });
  }
  for (const p of layout.platforms) {
    if (isLit(p, lit)) out.push({ id: `rg_${p.id}`, x1: p.x1, y1: p.y, x2: p.x2, y2: p.y, style: 'invisible' });
  }
  return out;
}

/**
 * Surfaces a standing avatar can reach from `start` with the ordinary jump
 * (rise <= JUMP_RISE, edge gap <= JUMP_GAP) or by dropping, among the given
 * level surfaces ({ id, x1, x2, y }). Returns the reached ids.
 */
export function reachable(surfaces, startId, rise = JUMP_RISE, gap = JUMP_GAP) {
  const byId = new Map(surfaces.map((s) => [s.id, s]));
  const seen = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const a = byId.get(queue.shift());
    for (const b of surfaces) {
      if (seen.has(b.id)) continue;
      const dx = Math.max(0, b.x1 - a.x2, a.x1 - b.x2);
      const up = a.y - b.y;
      const ok = up >= 0 ? up <= rise && dx <= gap : dx <= gap + Math.min(200, -up * 0.6) || dx === 0;
      if (ok) {
        seen.add(b.id);
        queue.push(b.id);
      }
    }
  }
  return seen;
}

/** Level surfaces (no rainbow) for one floor under a lighting. */
export function tierSurfaces(layout, tier, lit) {
  const top = { lamps: FLOORS.mixer + SLAB, mixer: FLOORS.totem + SLAB, totem: FLOORS.glare + SLAB, glare: 0 }[tier];
  const bottom = { lamps: FLOORS.lamps, mixer: FLOORS.mixer, totem: FLOORS.totem, glare: FLOORS.glare }[tier];
  const out = layout.solids.filter((s) => s.y <= bottom && s.y > top);
  for (const p of layout.platforms) if (p.tier === tier && isLit(p, lit)) out.push({ id: p.id, x1: p.x1, x2: p.x2, y: p.y });
  return out;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

function coneTexture(PIXI) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.save();
  g.translate(0, 128);
  g.scale(1, 0.38);
  const grad = g.createRadialGradient(10, 0, 6, 120, 0, 470);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.62)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, -20);
  g.quadraticCurveTo(260, -330, 512, -300);
  g.lineTo(512, 300);
  g.quadraticCurveTo(260, 330, 0, 20);
  g.closePath();
  g.fill();
  g.restore();
  return PIXI.Texture.from(c);
}

/**
 * The top floor's dark: players' Snaps of it (research/wayback/raw/snaps/radiant_glare/
 * PHVSGKDV7SA2FK8_98916) show it near black (27,21,29) round the rainbow, darker than the floors
 * below (44,40,52 in PHVSGKDV7SA2FK8_98906), with no glare of light from above. Austin 2026-12-19,
 * Explainer dec-19-rooms-vs-glitch call 4: it replaces a cream glare gradient over this floor.
 */
export const TOP_DARK = 0x1f1a24;

function drawTopDark(PIXI) {
  const g = new PIXI.Graphics();
  g.rect(0, 0, W, FLOORS.glare + 8).fill(TOP_DARK);
  return g;
}

/** A wall spotlight (made art), facing into the shaft; its lens (the two bulbs) takes the light's colour. */
function drawLamp(PIXI, side, x, y) {
  return spotlightSprite(PIXI, side, x, y);
}

/**
 * A disc platform: Tiny Speck's floating dish, recoloured by its light (light-rig-art.js dishSprite;
 * Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 3).
 */
function drawDisc(PIXI, w, color) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.ellipse(0, 12, w / 2 + 12, 18).fill({ color, alpha: 0.16 });
  c.addChild(g, dishSprite(PIXI, w, color));
  return c;
}

/** Floor under the stone (the ledge's dark front, carried down). */
const STONE = 0x17161b;

/** A stone floor slab: the made ledge along its top, its dark body below. */
function drawSlab(PIXI, y, depth = SLAB, x1 = 0, x2 = W, ends = {}) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.rect(x1, y + 30, x2 - x1, depth - 30).fill(STONE);
  c.addChild(g, ledgeStrip(PIXI, x1, x2, y, { h: 48, left: false, right: false, ...ends }));
  return c;
}

/**
 * Where the CC0 rainbow deco sits: its top-left at x, `up` px above the top floor, at `scale` on the
 * deco's file (kit.deco). The fit:
 * the top of its outer band (alpha over 40) follows rainbowY from x 200 to 900 (mean
 * error 7 px, worst 19 px), so you walk along the top of the bands.
 */
export const RAINBOW_ART = Object.freeze({ name: 'rainbow', x: 54, up: 250, scale: 1.22 });

function drawRainbow(PIXI, kit) {
  const a = RAINBOW_ART;
  const c = new PIXI.Container();
  c.addChild(kit.deco(PIXI, a.name, a.x, FLOORS.glare - a.up, { ax: 0, ay: 0, scale: a.scale }));
  // Its faintest leg ends would show under the slab, in the floor below: cut at the floor.
  const clip = new PIXI.Graphics();
  clip.rect(0, 0, W, FLOORS.glare + 4).fill(0xffffff);
  c.addChild(clip);
  c.mask = clip;
  return c;
}

/**
 * The EXIT door and its sign as players' Snaps of this room show them
 * (research/wayback/raw/snaps/radiant_glare/PHVSGKDV7SA2FK8_98916-c34c714cd1_o.png): Tiny Speck's
 * striped door (door_asset_striped_01a_newxpblack, groddle1.swf) under a grey wooden plank with
 * EXIT lettered on it, tilted. The plank is drawn exactly as Walk Toward the Light draws its EXIT
 * plank (light-perspective.js: firebog_sign_blank_plank, firebog.swf, tinted 0x4a474e, scale 0.24,
 * the same EXIT lettering). Austin 2026-12-19, quick fixes after #1576: it replaces a lit modern
 * sign_exit_starter_01a box over a door drawn in code. The click box (doorHit) is unchanged. The
 * door (EXIT_DOOR, exitDoorSprite) lives in light-rig-art.js: Walk Toward the Light draws it too.
 */
export { EXIT_DOOR };

/** The EXIT plank's lift: desaturated, then brightened this much to the Snaps' mid grey (the wood itself is dark). */
export const PLANK_BRIGHTNESS = 1.35;

function drawDoor(PIXI, kit, x, y) {
  const c = new PIXI.Container();
  c.addChild(exitDoorSprite(PIXI, x, y));
  const signY = y - EXIT_DOOR.h - 14;
  // Radiant Glare's Snaps (PHVSGKDV7SA2FK8_98906) show this plank mid grey, lighter than Walk Toward the Light's dark one.
  const plank = kit.deco(PIXI, 'firebog_sign_blank_plank', x, signY, { ay: 0.5, scale: 0.24, rotation: -0.08 });
  if (PIXI.ColorMatrixFilter) {
    const grey = new PIXI.ColorMatrixFilter();
    grey.desaturate();
    grey.brightness(PLANK_BRIGHTNESS, true);
    plank.filters = [grey];
  }
  c.addChild(plank);
  const exitText = kit.label(PIXI, 'EXIT', x, signY - 1, { size: 15, fill: 0xf4f1ea, stroke: { color: 0x1d1b22, width: 2 }, weight: '800' });
  exitText.rotation = -0.08;
  c.addChild(exitText);
  return c;
}

/** The mixer console: a stone block (made ledge) with the rail on top and its two knobs (made art). */
function drawConsole(PIXI, k) {
  const c = new PIXI.Container();
  const y = k.top;
  const g = new PIXI.Graphics();
  // The rail on top: two posts and a bar between the bank knobs.
  g.moveTo(k.x1 + 40, y);
  g.lineTo(k.x1 + 40, y - 36);
  g.lineTo(k.x2 - 40, y - 36);
  g.lineTo(k.x2 - 40, y);
  g.stroke({ width: 4, color: 0x8f8b9b, alpha: 1 });
  c.addChild(g);
  c.addChild(ledgeStrip(PIXI, k.x1, k.x2, y, { h: FLOORS.mixer - y + 6 }));
  for (const kx of [k.x1 + 80, k.x2 - 80]) c.addChild(knobSprite(PIXI, kx, y - 36, 28));
  return c;
}

/** The totem: the lower bank hangs from a stone slab (made ledge); the upper on a knob atop a tall stem. */
function drawTotem(PIXI, t) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  const slabY = t.top;
  const knobB = t.bankB + 34;
  for (let i = -1; i <= 1; i++) {
    g.moveTo(t.cx + i * 40, t.bankA - 22);
    g.lineTo(t.cx + i * 40, slabY + 26);
    g.moveTo(t.cx + i * 40, t.bankB);
    g.lineTo(t.cx + i * 40, knobB);
    g.lineTo(t.cx, knobB);
  }
  g.moveTo(t.cx, knobB);
  g.lineTo(t.cx, slabY);
  g.stroke({ width: 4, color: 0x8f8b9b, alpha: 1 });
  c.addChild(g);
  c.addChild(knobSprite(PIXI, t.cx, knobB, 28));
  c.addChild(ledgeStrip(PIXI, t.x1, t.x2, slabY, { h: 32 }));
  return c;
}

/** A panel bulb (made art): a caged bulb in its colour, pale until pressed; `set(lit)` lights it. */
function makeBulb(PIXI, color) {
  const c = new PIXI.Container();
  const glow = new PIXI.Graphics();
  glow.circle(0, -16, 22).fill({ color: LIGHT[color].glow, alpha: 0.35 });
  const body = bulbSprite(PIXI, LIGHT[color].hex, 34);
  const hit = new PIXI.Graphics();
  hit.rect(-18, -38, 36, 46).fill({ color: 0xffffff, alpha: 0.001 });
  c.addChild(hit, glow, body);
  c.set = (on) => {
    glow.visible = on;
    body.set(on);
  };
  c.set(false);
  return c;
}

/** The mixer's own lamp (on the console rail / in the totem slab): a caged bulb (made art) lit in the mix. */
function makeMixLamp(PIXI) {
  const c = new PIXI.Container();
  const glow = new PIXI.Graphics();
  const body = bulbSprite(PIXI, null, 30);
  body.y = 15;
  c.addChild(glow, body);
  let shown;
  c.set = (color) => {
    if (color === shown) return;
    shown = color;
    glow.clear();
    if (color) glow.circle(0, 0, 24).fill({ color: LIGHT[color].glow, alpha: 0.35 });
    body.setColor(color ? LIGHT[color].hex : null);
    body.set(Boolean(color));
  };
  c.set(null);
  return c;
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

function syncPlatforms(ctx) {
  const list = ctx.engine.platforms;
  if (!list) return;
  const keep = list.filter((p) => !String(p.id).startsWith('rg_'));
  list.length = 0;
  list.push(...keep, ...walkable(ctx.data.layout, ctx.data.lit));
}

function lightKey(lit) {
  return ['lamps', 'mixer', 'totem'].map((t) => [...lit[t]].sort().join('+')).join('|');
}

function refreshLight(ctx, now = Date.now()) {
  const lit = litByTier(ctx.data.light, now);
  ctx.data.lit = lit;
  const key = lightKey(lit);
  if (key !== ctx.data.litKey) {
    ctx.data.litKey = key;
    syncPlatforms(ctx);
  }
  return lit;
}

export const room = {
  id: 'radiant_glare',
  title: 'Radiant Glare',
  kicker: 'Hone your skills as you travel toward the radiant glare above',
  icon: 'assets/sprites/icons/play_cube.webp',
  theme: 'lab',
  // G315: hub 135 'Puzzles' (inc_data_maps_prod.js 1197), the template's hub.
  hubName: 'Puzzles',
  /**
   * Avatars draw in grey here: the designer's run-through (ZQQydNM9THI) and every player's Snap
   * (round3-levels-2026-10-29 LIFFFRAHB4A3JHJ, reference only) show each Glitch in grey while the HUD
   * portrait keeps its colours, as the client did when a location's middleground carried
   * saturation -100 (its filters go to every avatar: game.js setAvatarTone).
   */
  avatarFilters: Object.freeze({ saturation: -100 }),
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Leave before you reach the glare? You will have to start over.',
  travelText: 'Find the EXIT, or use Leave.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    const layout = radiantLayout();
    ctx.data.layout = layout;
    ctx.data.light = { lampUntil: { yellow: 0, blue: 0, red: 0 }, mixer: { a: null, b: null }, totem: { a: null, b: null } };
    ctx.data.lit = litByTier(ctx.data.light);
    ctx.data.litKey = lightKey(ctx.data.lit);
    const root = kit.sceneRoot(PIXI, W, H);
    const sky = root.layer(0, 0);
    sky.addChild(kit.gradient(PIXI, [[0, '#3f3b4d'], [0.55, '#37343f'], [1, '#2e2c35']], 960, 640));
    const world = root.layer(1, 2);
    // Walls: a faint frame either side of the shaft.
    const walls = new PIXI.Graphics();
    walls.rect(0, 0, 8, H);
    walls.rect(W - 8, 0, 8, H);
    walls.fill({ color: 0x2a2832, alpha: 0.9 });
    world.addChild(walls);
    // The top floor is dark, lit only by the rainbow (drawn over it), darker than the floors below.
    world.addChild(drawTopDark(PIXI));
    // Light cones live under the platforms.
    const cones = new PIXI.Container();
    world.addChild(cones);
    const coneTex = coneTexture(PIXI);
    ctx.data.cones = {};
    for (const lamp of layout.lamps) {
      const spr = new PIXI.Sprite(coneTex);
      spr.anchor.set(0, 0.5);
      spr.blendMode = 'add';
      const len = W - 30;
      spr.scale.set((lamp.side === 'L' ? 1 : -1) * (len / 512), 1.35);
      spr.x = spotlightBeamX(lamp.side, lamp.side === 'L' ? 0 : W);
      spr.y = lamp.y;
      spr.alpha = 0;
      spr.targetAlpha = 0;
      cones.addChild(spr);
      ctx.data.cones[lamp.id] = spr;
    }
    // The rainbow's soft legs fade out behind the top floor's slab.
    world.addChild(drawRainbow(PIXI, kit));
    for (const y of [FLOORS.mixer, FLOORS.totem, FLOORS.glare]) world.addChild(drawSlab(PIXI, y));
    // The bottom floor.
    world.addChild(drawSlab(PIXI, FLOORS.lamps, H - FLOORS.lamps));
    // The stone ledge under the last ladder (its right end runs into the wall).
    const ledge = layout.solids.find((s) => s.id === 'rg_ledge');
    world.addChild(ledgeStrip(PIXI, ledge.x1, ledge.x2, ledge.y, { h: 32, right: false }));
    // Ladder shafts through the slabs, then the ladders.
    const g = new PIXI.Graphics();
    for (const l of layout.ladders) {
      g.rect(l.x - 26, l.yTop, 52, SLAB).fill(0x0f0e12);
    }
    world.addChild(g);
    const lg = new PIXI.Graphics();
    for (const l of layout.ladders) kit.drawLadder(lg, kit.ladder(l.x, l.yTop - 6, l.yBot), { rail: 0xb9b6c2, rung: 0x9c99a6, half: 15 });
    world.addChild(lg);
    world.addChild(drawDoor(PIXI, kit, layout.door.x, layout.door.y));
    world.addChild(drawConsole(PIXI, layout.console));
    world.addChild(drawTotem(PIXI, layout.totem));
    // Platforms (one disc per colour; the two-tone one has both).
    const plats = new PIXI.Container();
    world.addChild(plats);
    ctx.data.discs = [];
    for (const p of layout.platforms) {
      for (const color of p.colors) {
        const d = drawDisc(PIXI, p.x2 - p.x1, LIGHT[color].hex);
        d.x = p.cx;
        d.y = p.y;
        d.alpha = 0;
        d.visible = false;
        plats.addChild(d);
        ctx.data.discs.push({ p, color, d });
      }
    }
    // Lamps on the walls, over their cones.
    ctx.data.lampSprites = {};
    for (const lamp of layout.lamps) {
      const spr = drawLamp(PIXI, lamp.side, lamp.side === 'L' ? 0 : W, lamp.y);
      world.addChild(spr);
      ctx.data.lampSprites[lamp.id] = spr;
    }
    // Mix lamps.
    ctx.data.mixLamps = { mixer: makeMixLamp(PIXI), totem: makeMixLamp(PIXI) };
    ctx.data.mixLamps.mixer.x = layout.console.cx;
    ctx.data.mixLamps.mixer.y = layout.console.top - 36;
    ctx.data.mixLamps.totem.x = layout.totem.cx;
    ctx.data.mixLamps.totem.y = layout.totem.top + 13;
    world.addChild(ctx.data.mixLamps.mixer, ctx.data.mixLamps.totem);
    // Orbs.
    ctx.data.orbSprites = layout.orbs.map((o) => {
      const s = kit.glow(PIXI, o.x, o.y, LIGHT[o.color].glow, 13);
      world.addChild(s);
      return { ...o, s };
    });
    const platforms = walkable(layout, ctx.data.lit);
    const qa = ctx.param?.('rgtier');
    const spawn = qa && FLOORS[qa] ? { x: qa === 'lamps' ? 150 : qa === 'mixer' ? 1040 : qa === 'totem' ? 200 : 1040, y: FLOORS[qa] } : layout.spawn;
    return {
      label: 'Radiant Glare',
      width: W,
      height: H,
      background: root,
      platforms,
      walls: layout.ladders.map((l) => ctx.kit.ladder(l.x, l.yTop, l.yBot)),
      spawn,
    };
  },

  enter(ctx) {
    const layout = ctx.data.layout;
    ctx.data.quoins = spawnQuoins(ctx, layout.quoins);
    ctx.data.bulbs = layout.bulbs.map((b) => {
      const spr = makeBulb(ctx.PIXI, b.color);
      spr.x = b.x;
      spr.y = b.y;
      const target = ctx.register({
        classId: 'radiant_bulb',
        label: `${LIGHT[b.color].label} Bulb`,
        subtitle: b.panel === 'totem' ? 'Clicking works from anywhere' : 'Mix the light',
        sprite: spr,
        rgBulb: b,
        // HINT: "clicking on it works just as well". game.js skips the floor test and the verb's
        // range for it (behindFloorFromPlayer, verbReachFrom); report #318.
        reachAnywhere: true,
      });
      return { ...b, spr, target };
    });
    const doorHit = new ctx.PIXI.Graphics();
    doorHit.rect(-40, -116, 80, 116).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = layout.door.x;
    doorHit.y = layout.door.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.touches = [];
    ctx.data.presses = [];
    ctx.data.tier = tierAt(ctx.player?.y ?? layout.spawn.y);
    ctx.data.best = ctx.data.tier;
    ctx.data.falls = 0;
    ctx.data.phase = 'play';
    syncPlatforms(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    const layout = ctx.data.layout;
    if (!p || !layout) return;
    const now = Date.now();
    const lit = refreshLight(ctx, now);
    // Orbs: touching one lights its lamp for LAMP_MS (again refreshes it).
    const t = now / 1000;
    for (const o of ctx.data.orbSprites || []) {
      o.s.y = o.y + Math.sin(t * 2.2 + o.x / 90) * 4;
      if (Math.abs(p.x - o.x) < 30 && p.y - BODY_H < o.y + 16 && p.y + 4 > o.y - 16) touchOrb(ctx, o, now);
    }
    // Cones and lamp lenses follow the light; the first room's lamps flicker as they run out.
    for (const lamp of layout.lamps) {
      const cone = ctx.data.cones[lamp.id];
      let color = null;
      let alpha = 0;
      if (lamp.tier === 'lamps') {
        if (lit.lamps.has(lamp.id)) {
          color = lamp.id;
          const left = ctx.data.light.lampUntil[lamp.id] - now;
          alpha = left < LAMP_WARN_MS ? 0.35 + 0.35 * (Math.sin(now / 55) > 0 ? 1 : 0.2) : 0.7;
        }
      } else {
        color = [...lit[lamp.tier]][0] || null;
        alpha = color ? 0.7 : 0;
      }
      if (color) cone.tint = LIGHT[color].glow;
      cone.alpha += (alpha - cone.alpha) * 0.25;
      const lens = ctx.data.lampSprites[lamp.id]?.lens;
      if (lens) {
        if (color) lens.tint = LIGHT[color].glow;
        lens.alpha = color ? Math.min(0.9, cone.alpha * 1.3) : 0;
      }
    }
    for (const { p: plat, color, d } of ctx.data.discs || []) {
      const want = lit[plat.tier]?.has(color) ? 1 : 0;
      d.alpha += (want - d.alpha) * 0.3;
      d.visible = d.alpha > 0.03;
    }
    ctx.data.mixLamps?.mixer.set([...lit.mixer][0] || null);
    ctx.data.mixLamps?.totem.set([...lit.totem][0] || null);
    // Floors: hints on arrival, falls counted.
    const tier = tierAt(p.y);
    if (tier !== ctx.data.tier) {
      const order = ['lamps', 'mixer', 'totem', 'glare'];
      if (order.indexOf(tier) < order.indexOf(ctx.data.tier) && p.vy >= 0) ctx.data.falls += 1;
      ctx.data.tier = tier;
      if (order.indexOf(tier) > order.indexOf(ctx.data.best)) {
        ctx.data.best = tier;
        if (tier === 'totem') ctx.toast(HINT, 6000);
        if (tier === 'glare') ctx.floatText(p.x, p.y - 100, 'The radiant glare!', '#fff2b8');
      }
    }
    takeQuoins(ctx, ctx.data.quoins || []);
  },

  verbs(ctx, target) {
    if (target.rgBulb) {
      const b = target.rgBulb;
      const on = ctx.data.light?.[b.panel]?.[b.bank] === b.color;
      return [{ id: 'press', label: on ? 'Switch off' : 'Press', enabled: true, tooltip: on ? 'Turn this bulb off' : 'Light this bulb', durationMs: 0 }];
    }
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Enter', enabled: true, tooltip: 'Leave through the EXIT', durationMs: 0 }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.rgBulb && verbId === 'press') {
      pressBulb(ctx, target.rgBulb.id);
      return true;
    }
    if (target === ctx.data.door && verbId === 'enter') {
      exit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const got = (ctx.data.quoins || []).filter((q) => q.taken).length;
    const tier = ctx.data.tier || 'lamps';
    const text = ctx.data.phase === 'done'
      ? 'You made it!'
      : {
        lamps: 'Touch the glowing orbs to switch on the lamps. Light shows the way up.',
        mixer: 'Press the bulbs to mix a colour of light. Find the colour that reaches the ladder.',
        totem: `Mix the light to climb. ${HINT}`,
        glare: 'You reached the radiant glare. Walk through the EXIT.',
      }[tier];
    const floor = { lamps: 1, mixer: 2, totem: 3, glare: 4 }[tier];
    const lit = ctx.data.lit ? [...(ctx.data.lit[tier] || [])].map((c) => LIGHT[c].label).join(' + ') : '';
    const light = tier === 'glare' ? 'radiant' : lit || 'dark';
    return { text, stats: [['floor', `${floor}/4`], ['light', light], ['quoins', `${got}/${(ctx.data.quoins || []).length}`]] };
  },

  publish(ctx) {
    const light = ctx.data.light || {};
    const lit = ctx.data.lit || litByTier(light);
    ctx.setData('rgTier', ctx.data.tier || '');
    ctx.setData('rgBest', ctx.data.best || '');
    ctx.setData('rgLamps', [...lit.lamps].sort().join(','));
    ctx.setData('rgMixer', [...lit.mixer].join(','));
    ctx.setData('rgTotem', [...lit.totem].join(','));
    ctx.setData('rgTouches', (ctx.data.touches || []).join(','));
    ctx.setData('rgPresses', (ctx.data.presses || []).join(','));
    ctx.setData('rgQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('rgFalls', String(ctx.data.falls || 0));
    ctx.setData('rgPhase', ctx.data.phase || '');
  },

  /** G971: the three lamps' orbs and their lit discs, the mixer's presses and green discs, the totem's, then the EXIT. */
  autoplaySteps(ctx, mode = 'exit') {
    const out = ['orb:yellow', ...Array(3).fill('on:lamps'), 'orb:blue', ...Array(3).fill('on:lamps'), 'orb:red', ...Array(3).fill('on:lamps')];
    if (mode === 'lamps') return out;
    out.push('press:mixer_a_red', 'press:mixer_a_red', 'press:mixer_a_yellow', 'press:mixer_b_blue', ...Array(6).fill('on:mixer'));
    if (mode === 'mixer') return out;
    out.push('press:totem_a_blue', ...Array(4).fill('on:totem'), 'press:totem_b_red');
    if (mode === 'totem') return out;
    out.push(...Array(2).fill('on:totem'), 'door');
    return mode === 'top' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode = 'exit') {
    const run = ctx.run;
    const layout = ctx.data.layout;
    const plat = (tier, color, i) => layout.platforms.filter((p) => p.tier === tier && p.colors.includes(color))[i];
    const go = async (x, y, ms = 420) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    // Still standing on the disc after the wait: its light made it solid.
    const on = async (p, dx = 0) => {
      await go(p.cx + dx, p.y);
      ctx.step(`on:${p.tier}`, Math.abs(ctx.player.y - p.y) < 8);
    };
    const press = async (id) => {
      const b = ctx.data.bulbs.find((x) => x.id === id);
      const before = ctx.data.presses.length;
      room.runVerb(ctx, b.target, 'press');
      ctx.step(`press:${id}`, ctx.data.presses.length === before + 1);
      await ctx.wait(450);
    };
    const climb = async (l) => go(l.x, l.yTop, 500);
    await ctx.wait(500);
    // 1. Yellow orb on the floor, blue over the last yellow disc, red over the last blue.
    // Orbs are touched outright: a slow renderer can miss the tick at a placed point.
    const orb = (color) => {
      touchOrb(ctx, layout.orbs.find((o) => o.color === color));
      ctx.step(`orb:${color}`, ctx.data.light.lampUntil[color] > Date.now());
    };
    await go(layout.orbs[0].x, FLOORS.lamps);
    orb('yellow');
    for (let i = 0; i < 3; i++) await on(plat('lamps', 'yellow', i));
    orb('blue');
    for (let i = 0; i < 3; i++) await on(plat('lamps', 'blue', i));
    orb('red');
    for (let i = 0; i < 3; i++) await on(plat('lamps', 'red', i));
    if (mode === 'lamps') return 'lamps';
    await climb(layout.ladders[0]);
    // 2. Yellow + blue = green.
    await go(layout.console.cx + 60, layout.console.top);
    await press('mixer_a_red');
    await press('mixer_a_red');
    await press('mixer_a_yellow');
    await press('mixer_b_blue');
    for (let i = 0; i < 6; i++) await on(plat('mixer', 'green', i));
    if (mode === 'mixer') return 'mixer';
    await climb(layout.ladders[1]);
    // 3. Blue to the two-tone disc, then add red for purple.
    await go(layout.totem.cx, layout.totem.top);
    await press('totem_a_blue');
    for (let i = 0; i < 4; i++) await on(plat('totem', 'blue', i));
    await press('totem_b_red');
    if (mode === 'totem') return 'totem';
    for (let i = 1; i < 3; i++) await on(plat('totem', 'purple', i));
    await go(1000, 670);
    await climb(layout.ladders[2]);
    // 4. Over the rainbow, then the EXIT.
    for (const q of layout.quoins.slice(-3)) await go(q.x, rainbowY(q.x), 350);
    await go(layout.door.x + 10, FLOORS.glare);
    ctx.step('door', ctx.near(layout.door.x, layout.door.y, 120));
    if (mode === 'top') return 'top';
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

/** An orb touched: its lamp burns for LAMP_MS (a touch while lit tops it up). */
function touchOrb(ctx, o, now = Date.now()) {
  const until = ctx.data.light.lampUntil[o.color];
  if (until - now >= LAMP_MS - 600) return;
  ctx.data.light.lampUntil[o.color] = now + LAMP_MS;
  ctx.data.touches.push(o.color);
  ctx.sound('GLOWING_ORB_COLLIDE', { volume: 0.5 });
  if (until <= now) ctx.floatText(o.x, o.y - 40, `${LIGHT[o.color].label} light!`, LIGHT[o.color].css);
  refreshLight(ctx, now);
}

function pressBulb(ctx, id) {
  const b = ctx.data.layout.bulbs.find((x) => x.id === id);
  if (!b) return;
  const panel = ctx.data.light[b.panel];
  panel[b.bank] = panel[b.bank] === b.color ? null : b.color;
  ctx.data.presses.push(id);
  for (const bulb of ctx.data.bulbs || []) {
    if (bulb.panel === b.panel) bulb.spr.set(ctx.data.light[bulb.panel][bulb.bank] === bulb.color);
  }
  const mix = mixColor(panel.a, panel.b);
  ctx.sound('SWITCH_PRESS_BLOOIAN', { volume: 0.45 });
  ctx.floatText(b.x, b.y - 50, mix ? `${LIGHT[mix].label} light` : 'Dark', mix ? LIGHT[mix].css : '#c8c4d2');
  refreshLight(ctx);
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  const door = ctx.data.layout.door;
  if (!ctx.near(door.x, door.y, 120)) {
    ctx.toast('Walk up to the EXIT first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.progress('solved_puzzle');
  ctx.solve();
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(400);
  // #674: out by the exit door, a door move (main.js 1172-1182), not a teleport.
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}

export const RADIANT_FACTS = Object.freeze({ W, H, FLOORS, SLAB, LAMP_MS, JUMP_RISE, JUMP_GAP, BODY_H });
