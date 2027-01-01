/**
 * CLIMB LAB (lane climblab, Austin 2026-12-12; ours): the lab street's rock wall, its ropes and the
 * climber, plus the lab panel. Rules in js/climb-lab.js (pure); the street in js/climb-lab-street.js;
 * the art in tools/climb-art (our own pack). Only on the lab street, which exists only on a solo page
 * opened with ?climblab= (js/climb-lab-boot.js); everywhere else this feature does nothing.
 *
 * Open: /play/?climblab=novice|intermediate|expert[&climblook=auto|walk|free][&climbat=<spot>]
 *
 * Controls on the wall: Up/Down (W/S) climb, Space pushes off (roped wall-walk: the game's jump with
 * the wall as its floor, out and back) or lunges for a hold (free climb: a miss is a fall), Left held lets go, Right/Left walk
 * along a ledge. On the rope: Down lets rope out, Up takes it in, Left/Right swing. At the foot of
 * the wall click the rock: Rope up (roped tiers, needs a Climbing Rope, a few seconds) or Climb; or
 * press Up there once roped up (the expert needs nothing).
 *
 * game.js asks `ownsAvatarMove` each sub-step: while the climber is on the wall, on the rope or falling
 * with no rope, this feature moves the avatar (handleInput and physics hand it the keys and the frame).
 */
import {
  attach,
  buildProfile,
  CLIMB_ITEMS,
  CLIMB_LAB_FEATURE_ID,
  CLIMB_LAB_TSID,
  CLIMB_LOOKS,
  CLIMB_RECORDS_KEY,
  CLIMB_TIERS,
  CLIMB_TUNING,
  climbAnimState,
  climbLook,
  climbQuoins,
  climbTuning,
  closestOnProfile,
  emptyClimbRecords,
  floorBetween,
  formatClimbTime,
  holdsOf,
  invalidateClimbRun,
  letGo,
  newClimber,
  onRope,
  parseClimbRecords,
  pointAt,
  quoinInReach,
  quoinPoint,
  recordSummitClear,
  refillGroundStamina,
  restStopAt,
  restStops,
  ropePivot,
  segmentAt,
  serializeClimbRecords,
  settleUpright,
  spotS,
  startClimbRun,
  startFall,
  stepBound,
  stepFall,
  stepSwing,
  stepWall,
  tierTuning,
  topAnchor,
  wallHitBoxFor,
} from '../climb-lab.js?v=90d82746';
import { climbLabLandmarks } from '../climb-lab-street.js?v=31f25864';
import { climbLabSession } from '../climb-lab-boot.js?v=1e54f1d8';
import { mapVisit } from '../map-visit.js?v=258d6ccd';
import { addItem, countItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { onArrives, sourceFromUrl, textureFromUrl } from '../textures.js?v=fd83a729';
import { QUOIN_SHEET } from '../quoins.js?v=73c94511';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';

const ART = 'assets/sprites/made/climb-lab/';
const art = (id) => `${ART}${id}@3x.webp`;
const WALL_CLASS = 'climb_lab_wall';
/** Height of the harness's waist over the feet, and of the hands over a free climber's feet (avatar px). */
const WAIST_H = 30;
const HAND_H = 62;
/** Airborne this far over the ground line, the lab catches a fall (a plain jump from the ground stays the game's). */
const CATCH_ABOVE = 180;
const HOLD_INSET = 30;
/** Up this close to the rock's edge (px from the feet) gets on it: the foot of the wall's barrier stands you about 49 px off. */
const REACH = 72;
/** The rope strip is 8 px (1x); drawn at 0.75 it is 6 px across. The pack's art is 3x files at resolution 3, so 1x in the world. */
const ROPE_THIN = 0.75;
/** Tiny Speck's al1 cliff faces for the rock's mass: [deco, native w, native h] (their cliff streets). */
const ROCK_FACES = Object.freeze([
  ['cliff_face_mountaineering_01b_al1', 974, 834],
  ['cliff_face_mountaineering_01b_al1', 974, 834],
  ['cliff_face_mountaineering_01c_al1', 620, 846],
  ['cliff_face_mountaineering_01e_al1', 470, 514],
  ['cliff_face_mountaineering_01a_al1', 1336, 878],
]);
/** Their average colour (opaque pixels), under the faces so a gap never shows sky. */
const ROCK_BASE = 0x92897c;
const ROCK_ROW = 230;
const ROCK_COL = 330;
/** The lit edge strips: [deco, shown width, native height, anchor x of the lit side]. */
const EDGE_FACE = Object.freeze(['cliff_side_highlight_long_mountaineering_01a_al1', 110, 400, 0.04]);
const EDGE_OVERHANG = Object.freeze(['cliff_side_highlight_overhang_01a_al1', 130, 210, 0.1]);
/** Where a mountaineering ledge's walking line is, down its picture (its flat top, seen a little from above). */
const LEDGE_WALK = 0.2;
const HOLD_ROCKS = Object.freeze([
  ['rock_rubble_01d_al1', 140, 96],
  ['rock_rubble_01f_al1', 178, 88],
  ['rock_rubble_01g_al1', 146, 98],
  ['rock_rubble_01b_al1', 300, 218],
]);
const DECO_DIR = 'assets/decos/groddle/';

/** A seeded random (mulberry32): the rock is laid the same way every visit. */
function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deco(engine, name) {
  return new engine.PIXI.Sprite(textureFromUrl(`${DECO_DIR}${name}.webp`));
}

/** Size a sprite once its picture has arrived (keeping any flip set meanwhile). */
function sized(spr, w, h) {
  const apply = () => {
    if (spr.destroyed) return;
    const fx = Math.sign(spr.scale.x) || 1;
    const fy = Math.sign(spr.scale.y) || 1;
    const fw = spr.texture.orig?.width || spr.texture.width || 1;
    const fh = spr.texture.orig?.height || spr.texture.height || 1;
    spr.scale.set((fx * w) / fw, (fy * h) / fh);
  };
  onArrives(spr.texture, apply);
  apply();
}

const DEFAULT_TUNING_JSON = JSON.stringify(CLIMB_TUNING);
const SUMMIT_BANNER_MS = 7000;
/** On the wall the camera looks this far up the climb; at the summit, down the drop for SUMMIT_LOOK_MS. */
const CLIMB_LOOK = -150;
const SUMMIT_LOOK = 120;
const SUMMIT_LOOK_MS = 4500;
/** The wisps in front of the climb, at their thinnest while you are in the cloud band (thinWisps). */
const WISPS_THIN = 0.35;
const WISPS_EDGE = 260;
const CONFETTI_COLORS = [0xf2b705, 0xe85d3f, 0x4ca66b, 0x3f88c5, 0xf7e3af, 0xd96b9d];

const st = {
  on: false,
  data: null,
  profile: null,
  tuning: climbTuning(),
  tier: 'novice',
  lookPick: 'auto',
  overhangNeedsRope: false,
  c: null,
  holds: [],
  groundY: 0,
  base: null,
  top: null,
  root: null,
  holdsLayer: null,
  anchorsLayer: null,
  rope: null,
  ropeG: null,
  overlay: null,
  harness: null,
  chalkbag: null,
  ring: null,
  puffs: [],
  target: null,
  panel: null,
  keyHandler: null,
  lastEvent: '',
  lastAnim: '',
  moving: 0,
  anchorsDrawn: -1,
  holdsKey: '',
  log: [],
  spaceAt: -1e9,
  lungeAt: 0,
  // After a fall or a swing ends on a floor, the body turns the rest of the way upright (settleUpright).
  settling: false,
  trace: null,
  // I519: Climb Lab summit timer, personal best records, and celebration banner.
  records: emptyClimbRecords(),
  run: null,
  lastSummit: null,
  summitBanner: null,
  summitBannerText: '',
  summitBannerTimer: null,
  // Rest stops (the ledges): the highest one reached this climb, which catches an unroped fall.
  rest: null,
  restSaid: new Set(),
  // The free climber's hints, and the camera's look up the climb (world px; up is negative).
  stuckFor: 0,
  hintSaid: new Set(),
  look: 0,
  lookSet: 0,
  summitLookUntil: 0,
  gauge: null,
  gaugeKey: '',
  // The lab's quoins (Austin 2026-12-18): a tally for the climb, never paid into the save.
  quoins: [],
  quoinGot: new Set(),
  quoinLayer: null,
  quoinViews: new Map(),
  // The longest bound chain this climb, and the one-time bounding hint.
  bestChain: 0,
  boundHintSaid: false,
};

function isTuningDirty() {
  return JSON.stringify(st.tuning) !== DEFAULT_TUNING_JSON;
}

function loadRecords() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem?.(CLIMB_RECORDS_KEY) : null;
    return parseClimbRecords(raw);
  } catch {
    return emptyClimbRecords();
  }
}

function saveRecords(rec) {
  try {
    if (typeof window !== 'undefined' && window.localStorage?.setItem) {
      window.localStorage.setItem(CLIMB_RECORDS_KEY, serializeClimbRecords(rec));
    }
  } catch {
    /* storage blocked or full */
  }
}

function invalidateActiveRun(reason) {
  if (st.run && !st.run.finished) {
    invalidateClimbRun(st.run, reason);
  }
}

const tune = () => {
  const t = tierTuning(st.tuning, st.tier);
  return { ...t, overhangNeedsRope: st.overhangNeedsRope };
};

function inLab(engine) {
  return Boolean(st.on && engine?.streetTsid === CLIMB_LAB_TSID);
}

// ---------------------------------------------------------------- drawing the wall

function drawRock(engine) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.zIndex = -900;
  root.eventMode = 'none';
  root.label = 'climb-lab-rock';
  const W = Number(st.data.width);
  const pts = st.profile.points;
  const bottom = st.groundY + 160;
  // The rock runs on past the street's right edge (a view wider than the street shows it, not sky).
  const far = W + 520;
  // The mass: everything right of the climbing edge, built from Tiny Speck's Mountaineering cliff faces
  // (the al1 set: cliff_face_mountaineering_*, as their cliff streets lay them, squashed and flipped),
  // over a fill of their average colour so no gap shows sky, all inside the edge's outline.
  const poly = [];
  for (const p of pts) poly.push(p.x, p.y);
  const top = pts[pts.length - 1];
  poly.push(far, top.y, far, bottom, pts[0].x, bottom);
  const minX = Math.min(...pts.map((p) => p.x));
  const mass = new PIXI.Container();
  mass.addChild(new PIXI.Graphics().poly(poly).fill({ color: ROCK_BASE }));
  const pick = rand(0x51ab);
  for (let y = top.y - 160, row = 0; y < bottom + 40; y += ROCK_ROW, row += 1) {
    for (let x = minX - 120 + (row % 2) * (ROCK_COL / 2); x < far; x += ROCK_COL) {
      const [name, w, h] = ROCK_FACES[Math.floor(pick() * ROCK_FACES.length)];
      const spr = deco(engine, name);
      spr.anchor.set(0.5);
      const k = 0.5 + pick() * 0.14;
      sized(spr, w * k, h * k * (0.62 + pick() * 0.12));
      spr.x = x + (pick() - 0.5) * 60;
      spr.y = y + (pick() - 0.5) * 50;
      if (pick() < 0.5) spr.scale.x *= -1;
      if (pick() < 0.2) spr.rotation = Math.PI;
      mass.addChild(spr);
    }
  }
  // The snowy top (from the cloud band up): Tiny Speck's snow-covered faces over the rock.
  const snowFrom = st.groundY - Number(st.data.cloudBand?.to ?? 5250);
  for (let y = top.y - 60, i = 0; y < snowFrom; y += 300, i += 1) {
    for (let x = minX + 40 + (i % 2) * 180; x < far; x += 360) {
      const spr = deco(engine, i % 2 ? 'snow_cliffface_01a_al1' : 'snow_cliffface_01b_al1');
      spr.anchor.set(0.5);
      sized(spr, 420, 300);
      spr.x = x + (pick() - 0.5) * 60;
      spr.y = y + (pick() - 0.5) * 40;
      spr.alpha = Math.min(1, Math.max(0.25, (snowFrom - y) / 600));
      if (pick() < 0.5) spr.scale.x *= -1;
      mass.addChild(spr);
    }
  }
  // Shade deeper in, as the al1 faces darken away from their lit edge.
  const shade = new PIXI.Graphics();
  const inner = [];
  for (const p of pts) inner.push(p.x + 150, p.y);
  inner.push(far, top.y, far, bottom, pts[0].x + 150, bottom);
  shade.poly(inner).fill({ color: 0x3d3833, alpha: 0.16 });
  mass.addChild(shade);
  // The lit edge along the climbing line: Tiny Speck's side highlights, turned to each stretch.
  for (const seg of st.profile.segs) {
    if (seg.kind === 'ledge') continue;
    const [name, w, h, inset] = seg.kind === 'overhang' ? EDGE_OVERHANG : EDGE_FACE;
    const n = Math.max(1, Math.round(seg.len / h));
    const each = seg.len / n;
    const rot = Math.atan2(seg.ty, seg.tx);
    for (let i = 0; i < n; i += 1) {
      const spr = deco(engine, name);
      spr.anchor.set(inset, 1);
      sized(spr, w, each + 8);
      // The strip stands up the wall: its length along the edge, its lit side at the edge.
      spr.rotation = rot + Math.PI / 2;
      spr.x = seg.ax + seg.tx * (each * i - 4);
      spr.y = seg.ay + seg.ty * (each * i - 4);
      spr.alpha = 0.85;
      mass.addChild(spr);
    }
  }
  const outline = new PIXI.Graphics().poly(poly).fill({ color: 0xffffff });
  mass.mask = outline;
  root.addChild(mass, outline);
  // Outside the outline: a soft dark line along the edge (al1 rock's own edge shade), the ledges'
  // tops (Tiny Speck's mountaineering ledge pieces).
  const lip = new PIXI.Graphics();
  lip.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) lip.lineTo(p.x, p.y);
  lip.stroke({ width: 3, color: 0x5d544a, alpha: 0.55 });
  root.addChild(lip);
  const edges = new PIXI.Container();
  for (const seg of st.profile.segs) {
    if (seg.kind === 'ledge') {
      const spr = deco(engine, 'platform_horizontal_ledge_mountaineering_01b_al1');
      const w = seg.len + 70;
      spr.anchor.set(0.5, LEDGE_WALK);
      sized(spr, w, w * (126 / 297));
      spr.x = seg.ax + seg.tx * seg.len * 0.5 + 10;
      spr.y = seg.ay + seg.ty * seg.len * 0.5;
      spr.rotation = Math.atan2(seg.ty, seg.tx);
      edges.addChild(spr);
    }
  }
  root.addChild(edges);
  // What stands on the ledges and hangs off the lips, over the ledge tops (js/climb-lab-street.js).
  const scenery = new PIXI.Container();
  scenery.label = 'climb-lab-scenery';
  for (const l of climbLabLandmarks(st.profile, { snowFrom: Number(st.data.cloudBand?.to ?? 5250), groundY: st.groundY })) {
    const spr = l.src ? new PIXI.Sprite(textureFromUrl(l.src)) : deco(engine, l.sprite);
    spr.anchor.set(l.anchor[0], l.anchor[1]);
    sized(spr, l.w, l.h);
    spr.x = l.x;
    spr.y = l.y;
    spr.rotation = l.r || 0;
    scenery.addChild(spr);
  }
  root.addChild(scenery);
  st.holdsLayer = new PIXI.Container();
  st.anchorsLayer = new PIXI.Container();
  st.quoinLayer = new PIXI.Container();
  st.quoinLayer.label = 'climb-lab-quoins';
  root.addChild(st.holdsLayer, st.anchorsLayer, st.quoinLayer);
  buildQuoins(engine);
  // The rope, drawn from our rope segment tiled along it (a MeshRope; its holder thins the 8 px strip to 6).
  const ropeHolder = new PIXI.Container();
  ropeHolder.scale.set(ROPE_THIN);
  st.ropeG = new PIXI.Graphics();
  if (PIXI.MeshRope) {
    const tex = textureFromUrl(art('climb_rope_segment'));
    onArrives(tex, () => { if (tex.source?.style) tex.source.style.addressMode = 'repeat'; });
    const points = Array.from({ length: 14 }, () => new PIXI.Point(0, 0));
    st.rope = new PIXI.MeshRope({ texture: tex, points, textureScale: 1 });
    st.rope.ropePoints = points;
    ropeHolder.addChild(st.rope);
  }
  root.addChild(st.ropeG, ropeHolder);
  st.ropeHolder = ropeHolder;
  engine.entityLayer.addChild(root);
  st.root = root;
  // Over the avatar: the harness (wall-walk) and the chalk bag (free climb), following its transform.
  const overlay = new PIXI.Container();
  overlay.eventMode = 'none';
  overlay.label = 'climb-lab-gear';
  st.harness = new PIXI.Sprite(textureFromUrl(art('harness_worn')));
  st.harness.anchor.set(0.5, 6 / 22);
  st.harness.y = -WAIST_H;
  st.chalkbag = new PIXI.Sprite(textureFromUrl(art('chalkbag_worn')));
  st.chalkbag.anchor.set(0.5, 3 / 22);
  st.chalkbag.y = -WAIST_H - 4;
  overlay.addChild(st.harness, st.chalkbag);
  engine.entityLayer.addChild(overlay);
  st.overlay = overlay;
  st.ring = new PIXI.Graphics();
  st.ring.zIndex = 9000;
  engine.entityLayer.addChild(st.ring);
}

function drawHolds(engine) {
  const t = tune();
  const roped = Boolean(t.roped && st.c?.ropedUp);
  const key = `${st.c?.look}|${t.holdSpacing}|${roped}|${t.overhangNeedsRope}`;
  st.holds = holdsOf(st.profile, { spacing: t.holdSpacing, roped, overhangNeedsRope: t.overhangNeedsRope });
  if (key === st.holdsKey) return;
  st.holdsKey = key;
  const layer = st.holdsLayer;
  if (!layer) return;
  for (const ch of layer.removeChildren()) ch.destroy();
  // Holds are drawn where free climbing works (any look: the wall-walker sees the route too): knobs of
  // rock (Tiny Speck's small al1 rubble), a shade lighter than the face so the route reads.
  st.holds.forEach((s, i) => {
    const p = pointAt(st.profile, s);
    const seg = p.seg;
    if (seg.kind === 'ledge') return;
    const [name, w, h] = HOLD_ROCKS[(i * 7 + seg.i * 3) % HOLD_ROCKS.length];
    const k = (24 + ((i * 13) % 5) * 1.5) / w;
    const spr = deco(engine, name);
    spr.anchor.set(0.5);
    sized(spr, w * k, h * k);
    if ((i * 5 + seg.i) % 2) spr.scale.x *= -1;
    spr.x = p.x - seg.nx * HOLD_INSET;
    spr.y = p.y - seg.ny * HOLD_INSET;
    spr.rotation = ((i * 37) % 40 - 20) * (Math.PI / 180);
    spr.tint = 0xf2ece2;
    layer.addChild(spr);
  });
}

function drawAnchors(engine) {
  const c = st.c;
  if (!st.anchorsLayer || !c) return;
  const n = c.ropedUp ? c.anchors.length : 0;
  const key = c.ropedUp ? c.anchors.map((x) => Math.round(x)).join(',') : '';
  if (key === st.anchorsDrawn) return;
  st.anchorsDrawn = key;
  for (const ch of st.anchorsLayer.removeChildren()) ch.destroy();
  const { PIXI } = engine;
  for (let i = 0; i < n; i += 1) {
    const p = pointAt(st.profile, c.anchors[i]);
    const spr = new PIXI.Sprite(textureFromUrl(art('climb_anchor')));
    spr.anchor.set(0.5, 0.12);
    spr.x = p.x - p.seg.nx * 5;
    spr.y = p.y - p.seg.ny * 5;
    st.anchorsLayer.addChild(spr);
  }
}

/** The rope: from the harness to the top anchor, taut on a swing that pulls, sagging when slack. */
function drawRope(engine) {
  const c = st.c;
  const t = tune();
  const g = st.ropeG;
  g.clear();
  // On the rock or hanging from it, and on a floor while still clipped (the summit's anchor; a ledge a swing landed on).
  const show = c && ((c.mode === 'wall' && t.roped && c.ropedUp && c.anchors.length && c.look === 'walk') || c.mode === 'swing' || c.mode === 'bound' || (c.mode === 'fall' && c.ropedUp && c.anchors.length) || (c.mode === 'off' && t.roped && c.ropedUp && c.anchors.length));
  if (st.ropeHolder) st.ropeHolder.visible = Boolean(show);
  if (!show) return;
  const player = engine.player;
  const pivot = ropePivot(c, st.profile);
  if (!pivot) {
    if (st.ropeHolder) st.ropeHolder.visible = false;
    return;
  }
  const r = player.rotation || 0;
  const wx = player.x + Math.sin(r) * WAIST_H;
  const wy = player.y - Math.cos(r) * WAIST_H;
  const d = Math.hypot(pivot.x - wx, pivot.y - wy);
  // On a bound the rope is paid out as the climber goes: near taut, a little give.
  const len = c.mode === 'swing' ? c.ropeLen : c.mode === 'bound' ? d + 8 : d + 24;
  const sag = c.taut ? 0 : Math.min(70, Math.sqrt(Math.max(0, len * len - d * d)) / 2);
  const pts = st.rope?.ropePoints;
  const n = pts ? pts.length : 14;
  const at = (k) => {
    const u = k / (n - 1);
    return { x: wx + (pivot.x - wx) * u, y: wy + (pivot.y - wy) * u + sag * 4 * u * (1 - u) };
  };
  if (pts) {
    for (let k = 0; k < n; k += 1) {
      const p = at(k);
      pts[k].set(p.x / ROPE_THIN, p.y / ROPE_THIN);
    }
  } else {
    g.moveTo(wx, wy);
    for (let k = 1; k < n; k += 1) {
      const p = at(k);
      g.lineTo(p.x, p.y);
    }
    g.stroke({ width: 3, color: 0xd8572a });
  }
}

function standingOnLedge(c) {
  return Boolean(c && c.mode === 'wall' && c.look === 'free' && !c.move && segmentAt(st.profile, c.s)?.kind === 'ledge');
}

function drawGear(engine) {
  const c = st.c;
  const player = engine.player;
  if (!st.overlay || !player) return;
  const t = tune();
  const roped = Boolean(t.roped && c?.ropedUp);
  st.overlay.x = player.x;
  st.overlay.y = player.y + 0.01;
  st.overlay.zIndex = player.zIndex || 0;
  st.overlay.rotation = player.rotation || 0;
  st.harness.visible = roped && c.look === 'walk';
  // The free climber's back is to us: the chalk bag shows on any climber in the free look, except standing on a ledge.
  st.chalkbag.visible = Boolean(c && c.look === 'free' && (c.mode === 'wall' || c.mode === 'fall') && !standingOnLedge(c));
  const ring = st.ring;
  ring.clear();
  if (c && t.stamina && (c.mode === 'wall' || c.stamina < t.staminaMax)) {
    const k = Math.max(0, c.stamina / t.staminaMax);
    const x = player.x - 40;
    const y = player.y - 80;
    ring.circle(x, y, 13).fill({ color: 0xfbf8f0, alpha: 0.7 }).stroke({ width: 5, color: 0x2b2b2b, alpha: 0.3 });
    ring.moveTo(x, y - 13).arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).stroke({ width: 5, color: k > 0.3 ? 0x7cc45a : 0xe5502d, cap: 'round' });
    ring.y = 0;
  }
}

function chalkPuff(engine) {
  const { PIXI } = engine;
  const player = engine.player;
  const r = player.rotation || 0;
  const spr = new PIXI.Sprite(textureFromUrl(art('chalk_puff')));
  spr.anchor.set(0.5);
  spr.scale.set(0.6);
  spr.x = player.x + Math.sin(r) * HAND_H;
  spr.y = player.y - Math.cos(r) * HAND_H;
  spr.zIndex = 9000;
  spr.life = 0;
  engine.entityLayer.addChild(spr);
  st.puffs.push(spr);
}

// ---------------------------------------------------------------- the lab's quoins

/** Tiny Speck's mood quoin (QUOIN_SHEET row 1), its 24 spinning frames. */
let quoinFrames = null;
function quoinFrame(engine, i) {
  const { PIXI } = engine;
  if (!quoinFrames) {
    const base = sourceFromUrl(QUOIN_SHEET.url);
    const row = 1;
    quoinFrames = [];
    for (let col = 0; col < QUOIN_SHEET.columns; col += 1) {
      quoinFrames.push(new PIXI.Texture({ source: base, frame: new PIXI.Rectangle(col * QUOIN_SHEET.frameWidth, row * QUOIN_SHEET.frameHeight, QUOIN_SHEET.frameWidth, QUOIN_SHEET.frameHeight) }));
    }
  }
  return quoinFrames[((i % quoinFrames.length) + quoinFrames.length) % quoinFrames.length];
}

/** Lay the quoins up the wall (climbQuoins), all there again. */
function buildQuoins(engine) {
  const { PIXI } = engine;
  const layer = st.quoinLayer;
  if (!PIXI || !layer) return;
  for (const ch of layer.removeChildren()) ch.destroy();
  st.quoinViews = new Map();
  st.quoins = climbQuoins(st.profile, tune().quoins);
  st.quoinGot = new Set();
  for (const q of st.quoins) {
    const p = quoinPoint(st.profile, q, tune().cornerBlend);
    const spr = new PIXI.Sprite(quoinFrame(engine, 0));
    spr.anchor.set(0.5, 0.5);
    spr.x = p.x;
    spr.y = p.y;
    spr.label = `climb-quoin-${q.id}`;
    layer.addChild(spr);
    st.quoinViews.set(q.id, { spr, baseY: p.y, phase: (q.s % 97) / 15 });
  }
}

/** Every quoin back on the wall (back on the ground, ready for the next climb). */
function resetQuoins(engine) {
  if (!st.quoinGot.size && !st.bestChain) return;
  st.quoinGot = new Set();
  st.bestChain = 0;
  for (const v of st.quoinViews.values()) {
    v.spr.visible = true;
    v.spr.alpha = 1;
    v.spr.scale.set(1);
    v.taken = 0;
  }
}

/** Spin and bob the quoins; a climber in reach takes one (a tally only: nothing is paid into the save). */
function tickQuoins(engine, dtMs, now) {
  const frame = Math.floor(now / 42);
  const c = st.c;
  const t = tune();
  for (const q of st.quoins) {
    const v = st.quoinViews.get(q.id);
    if (!v || v.spr.destroyed) continue;
    if (v.taken) {
      v.taken += dtMs;
      const k = Math.min(1, v.taken / 320);
      v.spr.scale.set(1 + k * 0.8);
      v.spr.alpha = 1 - k;
      v.spr.y = v.baseY - k * 26;
      if (k >= 1) v.spr.visible = false;
      continue;
    }
    if (st.quoinGot.has(q.id)) continue;
    v.spr.texture = quoinFrame(engine, frame + Math.round(v.phase * 4));
    v.spr.y = v.baseY + Math.sin(now / 380 + v.phase) * 3;
    if (quoinInReach(c, q, t, { point: { x: v.spr.x, y: v.spr.y }, rotation: engine.player?.rotation || 0 })) {
      st.quoinGot.add(q.id);
      v.taken = 1;
      engine.playSound?.('QUOIN_GOT', { volume: 0.45 });
      st.log.push(`quoin ${q.id}`);
      if (st.log.length > 40) st.log.shift();
    }
  }
}

/** A little dust where the feet leave or meet the rock (a bound's push and its touch). */
function footPuff(engine, scale = 0.45) {
  const { PIXI } = engine;
  const player = engine.player;
  if (!PIXI || !player || !engine.entityLayer) return;
  const spr = new PIXI.Sprite(textureFromUrl(art('chalk_puff')));
  spr.anchor.set(0.5);
  spr.scale.set(scale);
  spr.x = player.x;
  spr.y = player.y;
  spr.zIndex = 9000;
  spr.life = 0;
  engine.entityLayer.addChild(spr);
  st.puffs.push(spr);
}

/** A chained bound's count, floating up off the climber and fading (x2, x3, ...). */
function chainPop(engine, n) {
  const { PIXI } = engine;
  const player = engine.player;
  if (!PIXI?.Text || !player || !engine.entityLayer) return;
  const label = makeWorldLabel(PIXI, {
    text: n >= 4 ? `x${n}!` : `x${n}`,
    style: {
      fontFamily: WORLD_FONT_FAMILY,
      fontSize: 18 + n * 2,
      fontWeight: '800',
      fill: [0xfbf8f0, 0xf7e3af, 0xf2b705, 0xf08a24, 0xe85d3f][Math.min(4, n)],
      stroke: { color: 0x3f2f24, width: 4 },
      padding: 4,
    },
  });
  label.anchor?.set?.(0.5, 0.5);
  const r = player.rotation || 0;
  label.x = player.x + Math.sin(r) * 90;
  label.y = player.y - Math.cos(r) * 90;
  label.zIndex = 9060;
  label.life = 0;
  label.isPop = true;
  engine.entityLayer.addChild(label);
  st.puffs.push(label);
}

function summitConfetti(engine) {
  if (!engine?.PIXI || !engine.entityLayer || !st.top) return;
  const { PIXI } = engine;
  const cx = st.top.x + 95;
  const cy = st.top.y - 48;
  for (let i = 0; i < 14; i += 1) {
    const g = new PIXI.Graphics();
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    g.rect(-4, -2.5, 8, 5).fill({ color });
    const angle = (-Math.PI * 0.85) + (Math.PI * 0.7 * i) / 13;
    const speed = 2.4 + (i % 4) * 0.85;
    g.x = cx + ((i % 5) - 2) * 8;
    g.y = cy + ((i % 3) - 1) * 6;
    g.zIndex = 9050;
    g.vx = Math.cos(angle) * speed;
    g.vy = Math.sin(angle) * speed - 1.4;
    g.vr = ((i % 2 === 0 ? 1 : -1) * (0.08 + (i % 3) * 0.04));
    g.life = 0;
    g.maxLife = 1200 + (i % 4) * 200;
    g.isConfetti = true;
    engine.entityLayer.addChild(g);
    st.puffs.push(g);
  }
  for (let i = 0; i < 3; i += 1) {
    const spr = new PIXI.Sprite(textureFromUrl(art('chalk_puff')));
    spr.anchor.set(0.5);
    spr.scale.set(0.7);
    spr.x = cx + (i - 1) * 28;
    spr.y = cy + 10;
    spr.zIndex = 9040;
    spr.life = 0;
    engine.entityLayer.addChild(spr);
    st.puffs.push(spr);
  }
}

function tickPuffs(dtMs) {
  const dt = Math.max(0, dtMs) / (1000 / 60);
  st.puffs = st.puffs.filter((spr) => {
    if (spr.destroyed) return false;
    spr.life += dtMs;
    if (spr.isConfetti) {
      const k = spr.life / (spr.maxLife || 1400);
      if (k >= 1) {
        spr.destroy();
        return false;
      }
      spr.x += spr.vx * dt;
      spr.vy += 0.14 * dt;
      spr.y += spr.vy * dt;
      spr.rotation += spr.vr * dt;
      spr.alpha = Math.max(0, 1 - k * k);
      return true;
    }
    if (spr.isPop) {
      const k = spr.life / 700;
      if (k >= 1) {
        spr.destroy();
        return false;
      }
      spr.y -= dtMs * 0.05;
      spr.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      spr.scale.set(k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15) * 0.3));
      return true;
    }
    const k = spr.life / 650;
    if (k >= 1) {
      spr.destroy();
      return false;
    }
    spr.scale.set(0.6 + 0.8 * k);
    spr.alpha = 1 - k;
    spr.y -= dtMs * 0.01;
    return true;
  });
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function dismissSummitBanner(engine) {
  if (st.summitBannerTimer) {
    clearTimeout(st.summitBannerTimer);
    st.summitBannerTimer = null;
  }
  if (st.summitBanner && typeof st.summitBanner.remove === 'function') {
    st.summitBanner.remove();
  }
  st.summitBanner = null;
  st.summitBannerText = '';
  if (engine) engine.setData?.('climbSummitBanner', '');
}

/** The summit banner's line for this climb's quoins and longest bound chain. */
function climbExtrasHtml() {
  const parts = [];
  if (st.quoins.length) parts.push(`Quoins: <b>${st.quoinGot.size} of ${st.quoins.length}</b>`);
  if (st.bestChain > 0) parts.push(`Longest chain: <b>x${st.bestChain + 1}</b>`);
  return parts.length ? `<div style="margin-top:2px;color:#624f3c">${parts.join(' · ')}</div>` : '';
}

function showSummitBanner(engine, result, { fromJump = false } = {}) {
  dismissSummitBanner();
  const modeLabel = result.bucket === 'expert' ? 'Expert (Free)' : 'Normal (Roped)';
  let title = '';
  let detailHtml = '';
  let bannerText = '';
  if (result.counted) {
    const timeStr = formatClimbTime(result.elapsedMs);
    title = result.isNewBest && !result.isFirstClear ? 'New Personal Best!' : 'Summit Conquered!';
    const tierNote = result.bucket === 'normal'
      ? ` · ${result.tier === 'intermediate' ? 'Intermediate' : 'Novice'}`
      : '';
    const improveLine = result.isFirstClear
      ? 'First clear!'
      : result.isNewBest && result.prevBestMs != null
        ? `Improved by ${formatClimbTime(result.prevBestMs - result.elapsedMs)}!`
        : `Personal best: ${formatClimbTime(result.bestMs)}`;
    const clearsLine = `${result.clears} ${result.clears === 1 ? 'clear' : 'clears'}`;
    const bothLine = result.bothConquered
      ? '<div style="margin-top:6px;padding:4px 8px;border-radius:8px;background:#f4d56e;color:#4a3306;font-weight:700;text-align:center">Both Normal &amp; Expert conquered!</div>'
      : '';
    detailHtml = `<div style="margin-top:4px"><b>${escHtml(modeLabel)}${escHtml(tierNote)}</b> · Time: <b>${escHtml(timeStr)}</b></div>`
      + `<div style="margin-top:2px;color:#624f3c">${escHtml(improveLine)} · ${escHtml(clearsLine)}</div>`
      + climbExtrasHtml()
      + bothLine;
    bannerText = `${title} ${modeLabel} ${timeStr}${result.bothConquered ? ' · Both Normal & Expert conquered!' : ''}`;
  } else {
    title = fromJump
      ? 'Reached the summit (practice jump, not timed)'
      : 'Reached the summit (practice run, not timed)';
    detailHtml = '<div style="margin-top:4px;color:#624f3c">Climb from the base with default settings to set a personal best.</div>'
      + climbExtrasHtml();
    bannerText = title;
  }
  st.summitBannerText = bannerText;
  if (typeof document !== 'undefined' && document.body) {
    document.getElementById?.('climb-lab-summit-banner')?.remove?.();
    const el = document.createElement('div');
    el.id = 'climb-lab-summit-banner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const border = result.counted ? '#d49b27' : '#c5b89e';
    el.style.cssText = [
      'position:fixed', 'left:50%', 'top:64px', 'transform:translateX(-50%)', 'z-index:40',
      'min-width:260px', 'max-width:360px', 'padding:12px 14px', 'border-radius:12px',
      `border:2px solid ${border}`, 'background:rgba(251,248,240,0.96)', 'color:#3f2f24',
      'font:13px/1.4 Nunito,system-ui,sans-serif', 'box-shadow:0 4px 16px rgba(0,0,0,0.28)',
    ].join(';');
    el.innerHTML = `<div style="font-size:15px;font-weight:800;color:${result.counted ? '#8a5a00' : '#4a3f35'}">${escHtml(title)}</div>`
      + detailHtml
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">'
      + '<button type="button" data-cl-banner="base" style="font:inherit;padding:4px 10px;border-radius:7px;border:1px solid #c5b89e;background:#fff;color:#3f2f24;cursor:pointer">Drop to base</button>'
      + '<button type="button" data-cl-banner="close" style="font:inherit;padding:4px 10px;border-radius:7px;border:1px solid #c5b89e;background:#f3ede0;color:#3f2f24;cursor:pointer">Close</button>'
      + '</div>';
    el.addEventListener('click', (e) => {
      const act = e.target?.dataset?.clBanner;
      if (act === 'base') {
        dismissSummitBanner(engine);
        jumpTo(engine, 'base');
      } else if (act === 'close') {
        dismissSummitBanner(engine);
      }
    });
    document.body.append(el);
    st.summitBanner = el;
  } else {
    st.summitBanner = { headless: true, text: bannerText };
  }
  st.summitBannerTimer = setTimeout(() => {
    dismissSummitBanner(engine);
  }, SUMMIT_BANNER_MS);
  st.summitBannerTimer?.unref?.();
  engine.setData?.('climbSummitBanner', st.summitBannerText);
}

function handleSummit(engine, { fromJump = false } = {}) {
  const runForRecord = fromJump ? null : st.run;
  const result = recordSummitClear(st.records, runForRecord, Date.now());
  if (result.counted) {
    st.records = result.records;
    saveRecords(st.records);
    engine.playSound?.('QUEST_COMPLETE', { volume: 0.55 });
    const modeLabel = result.bucket === 'expert' ? 'Expert' : 'Normal';
    const lead = result.isNewBest && !result.isFirstClear ? 'New Personal Best!' : 'Summit Conquered!';
    engine.toast?.(`${lead} ${modeLabel} in ${formatClimbTime(result.elapsedMs)}.`, 3000);
  } else {
    engine.playSound?.('CLICK_SUCCESS', { volume: 0.35 });
    engine.toast?.(
      fromJump ? 'Reached the summit (practice jump, not timed).' : 'Reached the summit (practice run, not timed).',
      2600,
    );
  }
  summitConfetti(engine);
  // The view from the top: the camera looks back down the drop for a few seconds.
  st.summitLookUntil = -1;
  st.lastSummit = { ...result, fromJump: Boolean(fromJump) };
  showSummitBanner(engine, result, { fromJump });
  publish(engine);
}

function clearRecords(engine) {
  st.records = emptyClimbRecords();
  try {
    if (typeof window !== 'undefined' && window.localStorage?.removeItem) {
      window.localStorage.removeItem(CLIMB_RECORDS_KEY);
    }
  } catch {
    /* storage blocked */
  }
  st.lastSummit = null;
  dismissSummitBanner(engine);
  publish(engine);
  engine?.toast?.('Climb Lab personal bests cleared.', 1800);
  return parseClimbRecords(st.records);
}

// ---------------------------------------------------------------- the climber

function setTier(engine, tier, { keepPlace = true } = {}) {
  if (!CLIMB_TIERS.includes(tier)) return;
  if (tier !== st.tier) invalidateActiveRun('tier');
  st.tier = tier;
  applyLook(engine, keepPlace);
}

function setLook(engine, look, { keepPlace = true } = {}) {
  if (!CLIMB_LOOKS.includes(look)) return;
  if (look !== st.lookPick) invalidateActiveRun('look');
  st.lookPick = look;
  applyLook(engine, keepPlace);
}

function applyLook(engine, keepPlace) {
  const c = st.c;
  if (!c) return;
  c.tier = st.tier;
  c.lookPick = st.lookPick;
  c.look = climbLook(st.tier, st.lookPick, st.tuning);
  const t = tune();
  if (!t.roped) {
    c.ropedUp = false;
    c.anchors = [];
  }
  st.holdsKey = '';
  drawHolds(engine);
  if (keepPlace && c.mode === 'wall') {
    if (t.roped && !c.ropedUp) {
      c.ropedUp = true;
      c.anchors = [];
    }
    emit(engine, attach(c, st.profile, c.s, t, st.holds));
  }
  publish(engine);
}

function ready(engine) {
  const t = tune();
  return !t.roped || st.c.ropedUp;
}

/** On the wall at arc length s (from the foot, a ledge, or the lab's jump list). */
function getOn(engine, s, { force = false } = {}) {
  const c = st.c;
  const t = tune();
  if (!force && !ready(engine)) {
    engine.toast?.(`Rope up first: click the rock at the foot of the wall.`, 2600);
    return false;
  }
  if (force && t.roped && !c.ropedUp) {
    c.ropedUp = true;
    c.anchors = [];
  }
  drawHolds(engine);
  const evs = attach(c, st.profile, s, t, st.holds);
  if (!force && s <= 40 && (!st.run || st.run.finished)) {
    st.run = startClimbRun(Date.now(), {
      tier: st.tier,
      look: c.look,
      fromBase: true,
      tuningDirty: isTuningDirty(),
    });
    dismissSummitBanner(engine);
  }
  emit(engine, evs);
  syncPlayer(engine, 0);
  syncWallSprite(engine);
  if (!force && t.roped) {
    if (c.look === 'walk' && t.boundUp > 0 && !st.boundHintSaid) {
      st.boundHintSaid = true;
      // Short: a toast holds its reading time, and the long line stayed up 10 s into the climb (playtest 2026-12-18).
      engine.toast?.('Hold Up to climb. Space to bound, Space again as you land to chain.', 4000);
    } else {
      engine.toast?.('On the wall. Hold Up or W to climb continuously and auto-clip each anchor.', 2800);
    }
  }
  publish(engine);
  return true;
}

function stepOff(engine, where, { fromJump = false } = {}) {
  const c = st.c;
  const player = engine.player;
  c.mode = 'off';
  c.rot = 0;
  c.move = null;
  // Stepping off the rock unclips: the next climb fixes its own first anchor. At the top a roped climber
  // is tied to the top anchor but not on the rope (Austin 2026-12-18: walk and jump off normally, the rope
  // running out the moment you fall, then swinging you back to the wall): stepFall clips it below the lip.
  c.anchors = [];
  c.topTie = where === 'top' && tune().roped && c.ropedUp ? st.profile.length : null;
  c.payout = 0;
  st.anchorsDrawn = -1;
  if (where === 'top') {
    player.x = st.top.x + 26;
    player.y = st.top.y;
  } else {
    player.x = st.base.x - 26;
    player.y = st.groundY;
    st.run = null;
  }
  player.vx = 0;
  player.vy = 0;
  player.rotation = 0;
  player.onGround = true;
  st.settling = false;
  engine.setPlayerAnim?.('idle');
  syncWallSprite(engine);
  emit(engine, [{ type: where === 'top' ? 'summit' : 'ground', fromJump: Boolean(fromJump) }]);
}

/** A bound over the top: the climb is done (stepOff 'top'), and the hop carries on from where you are. */
function vaultOntoSummit(engine, vault) {
  const c = st.c;
  const player = engine.player;
  const x = c.x;
  const y = c.y;
  const rot = c.rot;
  // A climb, not a practice jump: the bound came up the wall (handleSummit times it as any climb).
  stepOff(engine, 'top');
  player.x = x;
  player.y = y;
  // The body turns upright in the air (stepFall), not in one frame.
  c.rot = rot;
  player.rotation = rot;
  player.onGround = false;
  emit(engine, startFall(c, st.profile, tune(), { x, y, vx: vault.vx, vy: vault.vy }));
  syncPlayer(engine, 0);
}

function ropeUpNow(engine, { fromVerb = false } = {}) {
  const c = st.c;
  if (!c) return false;
  const t = tune();
  if (!t.roped) {
    c.ropedUp = false;
    c.anchors = [];
    st.anchorsDrawn = -1;
    st.run = null;
    engine.toast?.('The expert climbs with no rope.', 1500);
    syncWallSprite(engine);
    publish(engine);
    return true;
  }
  // In the air (a jump, or a fall with no rope): rope up right there (Austin 2026-12-18, "If I jump and
  // rope up in mid air, I should start from that position").
  if (airborne(engine)) return ropeUpInAir(engine, { fromVerb });
  // #1390: never clear anchors while on the wall/rope; safely detach back to the wall base first.
  const wasClimbing = c.mode !== 'off';
  if (wasClimbing) stepOff(engine, 'bottom');
  st.run = null;
  c.ropedUp = true;
  c.anchors = [];
  st.anchorsDrawn = -1;
  if (fromVerb) {
    engine.toast?.(wasClimbing ? 'Returned to the base and roped up.' : 'Roped up. Click Climb or press Up at the rock, then hold Up or W to climb and auto-clip anchors.', 3200);
    emit(engine, [{ type: 'ropedup' }]);
  } else {
    engine.toast?.(wasClimbing ? 'Returned to the base and roped up.' : 'Roped up.', 1800);
  }
  syncWallSprite(engine);
  publish(engine);
  return true;
}

/** Off the rock and off any floor: a jump from the ground or a ledge, or a fall with no rope. */
function airborne(engine) {
  const c = st.c;
  const player = engine.player;
  if (!c || !player) return false;
  return c.mode === 'fall' || (c.mode === 'off' && player.onGround === false);
}

/** In the air this close to the rock (px) a rope-up puts you on it; out to AIR_ROPE the rope catches you. */
const AIR_GRAB = 40;
const AIR_ROPE = 260;

/**
 * Rope up in the air, at once: right beside the rock you are on it where you are (a pitch's anchor
 * above); further out (to AIR_ROPE) the rope takes an anchor just above the nearest rock and catches you,
 * and the swing brings you onto it; further still you are tied in and land as you would have.
 */
function ropeUpInAir(engine, { fromVerb = false } = {}) {
  const c = st.c;
  const t = tune();
  const player = engine.player;
  st.run = null;
  c.ropedUp = true;
  c.anchors = [];
  st.anchorsDrawn = -1;
  const hit = closestOnProfile(st.profile, player.x, player.y - 4);
  if (hit && hit.dist <= AIR_GRAB) {
    getOn(engine, hit.s, { force: true });
  } else if (hit && hit.dist <= AIR_ROPE) {
    c.anchors = [Math.min(st.profile.length, hit.s + 60)];
    const vx = c.mode === 'fall' ? c.vx : player.vx || 0;
    const vy = c.mode === 'fall' ? c.vy : player.vy || 0;
    emit(engine, startFall(c, st.profile, t, { x: player.x, y: player.y, vx, vy }));
    syncPlayer(engine, 0);
  }
  engine.toast?.(fromVerb ? 'Roped up in mid-air.' : 'Roped up.', 1600);
  emit(engine, [{ type: 'ropedup', air: true }]);
  syncWallSprite(engine);
  publish(engine);
  return true;
}

function untieNow(engine) {
  const c = st.c;
  if (!c) return false;
  // #1390: untying while on the wall or rope cleanly detaches the climber back to the wall base.
  const wasClimbing = c.mode !== 'off';
  if (wasClimbing) stepOff(engine, 'bottom');
  st.run = null;
  c.ropedUp = false;
  c.anchors = [];
  c.topTie = null;
  st.anchorsDrawn = -1;
  engine.toast?.(wasClimbing ? 'Untied and returned to the base.' : 'Untied.', 1600);
  syncWallSprite(engine);
  publish(engine);
  return true;
}

function emit(engine, events) {
  for (const ev of events || []) {
    st.lastEvent = ev.type;
    st.log.push(ev.type);
    if (st.log.length > 40) st.log.shift();
    if (ev.type === 'grab') {
      chalkPuff(engine);
      engine.playSound?.('CLICK_SUCCESS', { volume: 0.12 });
    } else if (ev.type === 'anchor') {
      engine.playSound?.('CLICK_SUCCESS', { volume: ev.moving ? 0.18 : 0.3, rate: ev.moving ? 1.25 : 1 });
    } else if (ev.type === 'bound' && ev.dir) {
      engine.playSound?.('JUMP', { volume: 0.3, rate: 1 + 0.1 * (ev.chain || 0) });
      footPuff(engine, 0.4 + 0.05 * (ev.chain || 0));
    } else if (ev.type === 'touch' && ev.from === 'bound' && ev.dir) {
      footPuff(engine, 0.35);
    } else if (ev.type === 'chain') {
      st.bestChain = Math.max(st.bestChain, ev.chain);
      // Once at the chain's top each further bound keeps it: no "x5!" on every one (playtest 2026-12-18).
      if (ev.up !== false) chainPop(engine, ev.chain + 1);
    } else if (ev.type === 'clip') {
      engine.toast?.('Fixing the next anchor...', Math.max(700, ev.ms));
    } else if (ev.type === 'miss') {
      engine.toast?.('Missed the hold!', 1600);
    } else if (ev.type === 'release' && ev.why === 'stamina') {
      engine.toast?.('Your grip gives out.', 1800);
    } else if (ev.type === 'summit') {
      handleSummit(engine, { fromJump: Boolean(ev.fromJump) });
    }
  }
}

/** Put the avatar where the climber is, with its pose. */
function syncPlayer(engine, moving) {
  const c = st.c;
  const player = engine.player;
  if (!player || !c) return;
  player.x = c.x;
  player.y = c.y;
  player.rotation = c.rot;
  st.moving = moving;
  if (c.mode === 'wall') {
    if (c.look === 'free' && !standingOnLedge(c)) {
      player.onGround = false;
      player.vy = c.move ? (c.move.to > c.move.from ? -1 : 1) : 0;
      player.vx = 0;
      engine.setPlayerAnim?.('climb');
    } else {
      // The wall-walk (or a free climber standing on a ledge): on its feet; up the wall is facing right, down is facing left.
      player.onGround = true;
      player.vy = 0;
      player.vx = moving ? moving * Math.max(1.2, tune().climbSpeed) : (c.facing || 1) * 0.06;
      engine.setPlayerAnim?.(moving ? 'walk' : 'idle');
    }
  } else if (c.mode === 'bound' || c.mode === 'swing') {
    // In the air on the rope: the frames come from the wall's frame (climbLab climbAnimState), and the
    // climber keeps facing the way it was going along the wall (a swing's screen speed never turns it).
    player.onGround = false;
    player.vx = (c.facing || 1) * 0.06;
    player.vy = c.mode === 'bound' ? -c.vh : c.vy;
    const want = climbAnimState(c, player.glitchState || 'stand');
    if (engine.setPlayerGlitchState) engine.setPlayerGlitchState(want);
    else engine.setPlayerAnim?.('idle');
  } else {
    // A fall with no rope is a plain fall in the street: the game picks its frames and facing.
    player.onGround = false;
    player.vx = c.vx;
    player.vy = c.vy;
    engine.setPlayerAnim?.('idle');
  }
  engine.applyPlayerFacing?.();
}

/** A fall or a swing ended on a floor: the game's walking from here, the body easing upright (onTick). */
function landOnFloor(engine) {
  const c = st.c;
  const player = engine.player;
  player.x = c.x;
  player.y = c.y;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.rotation = c.rot;
  st.settling = true;
  if (Math.abs(player.y - st.groundY) <= 12 && st.run && !st.run.finished) {
    st.run = null;
  }
  engine.setPlayerAnim?.('idle');
  syncWallSprite(engine);
}

/** The rest stop the climber is on now: on a ledge's stretch of the wall, or standing on its floor. */
function restStopHere(engine) {
  const c = st.c;
  const player = engine.player;
  if (!c || !player) return null;
  if (c.mode === 'wall') return restStopAt(st.profile, c.s);
  if (c.mode !== 'off' || !player.onGround) return null;
  return restStops(st.profile).find((r) => Math.abs(r.y - player.y) < 24 && Math.abs(r.x - player.x) < 140) || null;
}

/** Keep the highest rest stop reached; the ground clears it. The first visit says so once. */
function updateRestStop(engine) {
  const player = engine.player;
  if (st.c?.mode === 'off' && player?.onGround && Math.abs(player.y - st.groundY) <= 12) {
    st.rest = null;
    st.restSaid.clear();
    st.hintSaid.clear();
    resetQuoins(engine);
    return;
  }
  const r = restStopHere(engine);
  if (!r || (st.rest && r.y >= st.rest.y)) return;
  st.rest = r;
  if (st.restSaid.has(r.seg)) return;
  st.restSaid.add(r.seg);
  const name = r.name ? r.name.charAt(0).toUpperCase() + r.name.slice(1) : 'a ledge';
  engine.toast?.(`Rest stop: ${name}. A fall from higher up lands you back here.`, 3200);
  st.log.push(`rest ${r.name}`);
}

/**
 * The free climber's two hints (said once each a climb): Up held with no hold in reach (a gap: a lunge
 * crosses it), and stamina running low (a ledge refills it).
 */
function freeClimbHints(engine, keys, moved, dt) {
  const c = st.c;
  const t = tune();
  if (!c || c.look !== 'free' || c.mode !== 'wall') return;
  if (keys.up && !moved && !c.move && !c.clip) st.stuckFor += (dt * 1000) / 60;
  else st.stuckFor = 0;
  if (st.stuckFor > 450 && !st.hintSaid.has('lunge')) {
    st.hintSaid.add('lunge');
    engine.toast?.('No hold in reach: press Space to lunge for the next one.', 3600);
  }
  if (t.stamina && c.stamina < t.staminaMax * 0.3 && !st.hintSaid.has('tired')) {
    st.hintSaid.add('tired');
    engine.toast?.('Your arms are tiring: rest on a ledge to get your strength back.', 3600);
  }
}

/** The camera on the wall looks a little up the climb; at the summit it looks back down the drop. */
/**
 * PURE: how see-through the wisps in front of the climb are for a climber this high (px above the ground):
 * 1 outside the cloud band, down to WISPS_THIN inside it, eased over WISPS_EDGE px at its edges.
 */
export function wispsAlpha(height, band) {
  const from = Number(band?.from ?? 4300) - WISPS_EDGE;
  const to = Number(band?.to ?? 5250) + WISPS_EDGE;
  const into = Math.min(height - from, to - height);
  if (!(into > 0)) return 1;
  return 1 - (1 - WISPS_THIN) * Math.min(1, into / WISPS_EDGE);
}

/** The wisps in front of the climb thin out while the climber is in them, so you never lose yourself or the rope (playtest 2026-12-18). */
function thinWisps(engine) {
  const front = engine.streetView?.frontView;
  const player = engine.player;
  if (!front || !player) return;
  const wisps = front.children?.find((ch) => ch.label === 'climblab_wisps');
  if (!wisps) return;
  const a = wispsAlpha(st.groundY - player.y, st.data?.cloudBand);
  wisps.alpha += (a - wisps.alpha) * 0.12;
  if (Math.abs(a - wisps.alpha) < 0.01) wisps.alpha = a;
}

function cameraLook(engine, now) {
  const c = st.c;
  let want = 0;
  if (st.summitLookUntil === -1) st.summitLookUntil = now + SUMMIT_LOOK_MS;
  if (st.summitLookUntil > now) want = SUMMIT_LOOK;
  else if (c && (c.mode === 'wall' || c.mode === 'bound' || c.mode === 'swing')) want = CLIMB_LOOK;
  st.look += (want - st.look) * 0.06;
  if (Math.abs(want - st.look) < 0.5) st.look = want;
  if (st.look === st.lookSet) return;
  st.lookSet = st.look;
  engine.setCameraLook?.(0, Math.round(st.look));
}

/**
 * The height gauge: a slim bar at the right of the view (left of the Social drawer) with the rest stops
 * as ticks, the summit's flag at the top and a marker for you, so a climb always shows how far is left.
 */
function mountGauge() {
  if (typeof document === 'undefined' || !document.body) return;
  document.getElementById('climb-lab-gauge')?.remove();
  const el = document.createElement('div');
  el.id = 'climb-lab-gauge';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = [
    'position:fixed', 'right:18px', 'top:50%', 'transform:translateY(-50%)',
    'width:30px', 'height:260px', 'z-index:20', 'pointer-events:none',
  ].join(';');
  const groundY = st.groundY;
  const topH = groundY - st.top.y;
  const pct = (y) => Math.max(0, Math.min(100, ((groundY - y) / topH) * 100));
  const ticks = restStops(st.profile).map((r) => `<div data-rest="${r.seg}" style="position:absolute;left:9px;bottom:calc(${pct(r.y).toFixed(1)}% - 6px);width:12px;height:12px;border-radius:50%;border:2px solid #6b5d4f;background:#fbf8f0;box-sizing:border-box"></div>`).join('');
  el.innerHTML = '<div style="position:absolute;left:12px;top:0;bottom:0;width:6px;border-radius:3px;background:rgba(251,248,240,0.75);box-shadow:0 1px 4px rgba(0,0,0,0.25)"></div>'
    + '<div data-fill style="position:absolute;left:12px;bottom:0;width:6px;height:0;border-radius:3px;background:#7cc45a"></div>'
    + ticks
    + `<img src="${art('summit_flag')}" alt="" style="position:absolute;left:8px;top:-34px;width:18px;height:38px">`
    + '<div data-me style="position:absolute;left:5px;bottom:0;width:20px;height:20px;margin-bottom:-10px;border-radius:50%;border:3px solid #3f2f24;background:#f2b705;box-sizing:border-box;box-shadow:0 1px 4px rgba(0,0,0,0.35)"></div>'
    // The climb's quoins under the gauge: the mood quoin's first frame (QUOIN_SHEET row 1, at half size).
    + `<div data-quoins style="position:absolute;left:50%;top:calc(100% + 16px);transform:translateX(-50%);display:flex;align-items:center;gap:1px;padding:1px 7px 1px 1px;border-radius:12px;background:rgba(251,248,240,0.9);box-shadow:0 1px 4px rgba(0,0,0,0.25);font:800 13px/1 Nunito,system-ui,sans-serif;color:#3f2f24;white-space:nowrap"><span style="display:block;width:20px;height:22.5px;background:url(${QUOIN_SHEET.url}) 0 -22.5px / ${(QUOIN_SHEET.columns * QUOIN_SHEET.frameWidth) / 2}px ${(QUOIN_SHEET.rows * QUOIN_SHEET.frameHeight) / 2}px no-repeat"></span><span data-quoin-count>0/0</span></div>`;
  document.body.appendChild(el);
  st.gauge = el;
  st.gaugeKey = '';
}

function updateGauge(engine) {
  const el = st.gauge;
  const player = engine.player;
  if (!el || !player || !st.top) return;
  const topH = st.groundY - st.top.y;
  const p = Math.max(0, Math.min(100, ((st.groundY - player.y) / topH) * 100));
  // Beside whatever stands at the right of the view (the Social panel when it is open).
  const dock = document.getElementById('local-chat-dock');
  const box = dock && dock.getClientRects().length ? dock.getBoundingClientRect() : null;
  const right = box && box.width > 0 && box.left > window.innerWidth / 2 ? Math.round(window.innerWidth - box.left + 16) : 18;
  const key = `${p.toFixed(1)}|${st.rest?.seg ?? ''}|${right}|${st.quoinGot.size}/${st.quoins.length}`;
  if (key === st.gaugeKey) return;
  const count = el.querySelector('[data-quoin-count]');
  if (count) count.textContent = `${st.quoinGot.size}/${st.quoins.length}`;
  el.style.right = `${right}px`;
  st.gaugeKey = key;
  el.querySelector('[data-me]').style.bottom = `${p.toFixed(1)}%`;
  el.querySelector('[data-fill]').style.height = `${p.toFixed(1)}%`;
  for (const t of el.querySelectorAll('[data-rest]')) {
    const reached = st.rest && Number(t.dataset.rest) <= st.rest.seg;
    t.style.background = reached ? '#7cc45a' : '#fbf8f0';
  }
}

const owner = {
  input(input, engine) {
    let keys = input;
    const c = st.c;
    const t = tune();
    const dt = keys.dt;
    const ctx = {
      profile: st.profile,
      tune: t,
      dt,
      holds: st.holds,
      floorBetween: (x, y0, y1) => floorBetween(engine.platforms, x, y0, y1),
      // The last rest stop reached catches an unroped fall (the rope does the catching otherwise).
      restStop: c.ropedUp && c.anchors?.length ? null : st.rest,
      minX: 12,
      maxX: Number(st.data.width) - 12,
    };
    let jumped = false;
    // The game's jump queue holds Up and W too; on the wall a jump is Space only (st.spaceAt), but the
    // queue is cleared either way so an Up that got you on the rock never pushes you off it.
    const queued = Boolean(keys.jump);
    keys = { ...keys, jump: queued && performance.now() - st.spaceAt < 400 };
    if (queued && !keys.jump) jumped = true;
    // Space mid-reach (a free climber between holds) is kept a moment and lunges from the next hold.
    const now = performance.now();
    if (keys.jump && c.mode === 'wall' && c.move) st.lungeAt = now;
    else if (!keys.jump && st.lungeAt && c.mode === 'wall' && !c.move) {
      if (now - st.lungeAt < 500) keys = { ...keys, jump: true };
      st.lungeAt = 0;
    }
    if (c.mode === 'wall') {
      if (keys.up && c.s >= st.profile.length - 2 && !c.clip) {
        stepOff(engine, 'top');
        return keys.jump ? 'jumped' : undefined;
      }
      if (keys.down && c.s <= 0.5) {
        stepOff(engine, 'bottom');
        return undefined;
      }
      const before = c.s;
      const evs = stepWall(c, keys, ctx);
      if (evs.some((ev) => ev.type === 'top')) {
        stepOff(engine, 'top');
        return keys.jump ? 'jumped' : undefined;
      }
      emit(engine, evs);
      jumped = jumped || Boolean(keys.jump);
      const moved = c.mode === 'wall' ? Math.sign(c.s - before) : 0;
      freeClimbHints(engine, keys, moved, dt);
      syncPlayer(engine, moved);
    } else if (c.mode === 'bound') {
      const evs = stepBound(c, keys, ctx);
      const top = evs.find((ev) => ev.type === 'top');
      if (top) {
        emit(engine, evs.filter((ev) => ev !== top));
        vaultOntoSummit(engine, top.vault);
        return 'jumped';
      }
      emit(engine, evs);
      jumped = jumped || Boolean(keys.jump);
      syncPlayer(engine, 0);
    } else if (c.mode === 'swing') {
      emit(engine, stepSwing(c, keys, ctx));
      jumped = jumped || Boolean(keys.jump);
      if (c.mode === 'off') landOnFloor(engine);
      else syncPlayer(engine, 0);
    } else if (c.mode === 'fall') {
      emit(engine, stepFall(c, keys, ctx));
      if (c.mode === 'off') landOnFloor(engine);
      else syncPlayer(engine, 0);
      jumped = jumped || Boolean(keys.jump);
    }
    return jumped ? 'jumped' : undefined;
  },
  // Input moved the climber (the rules step once per sub-step in input); physics has nothing more to do.
  physics() {},
};

// ---------------------------------------------------------------- verbs, keys, the panel

function hasGear(engine) {
  const t = tune();
  return t.needs.every((id) => countItem(engine.inv, id) > 0);
}

function giveGear(engine) {
  for (const id of Object.keys(CLIMB_ITEMS)) if (countItem(engine.inv, id) < 1) addItem(engine.inv, id, id === 'climb_piton' ? 6 : 1);
  engine.refreshPack?.();
  engine.toast?.('Climbing gear in your pack.', 1800);
}

/** #1485: keep the clickable wall hitbox positioned beside the climber and active anchor at any height. */
function syncWallSprite(engine) {
  const spr = st.wallSprite;
  if (!spr || spr.destroyed || !st.profile) return;
  const box = wallHitBoxFor(st.profile, st.c, engine?.player, st.groundY, tune());
  spr.x = box.x;
  spr.y = box.y;
  if (spr._worldHitW !== box.w || spr._worldHitH !== box.h || !spr.hitArea) {
    spr._worldHitW = box.w;
    spr._worldHitH = box.h;
    if (engine?.PIXI?.Rectangle) {
      spr.hitArea = new engine.PIXI.Rectangle(-box.w / 2, -box.h, box.w, box.h);
    }
  }
}

function registerWall(engine) {
  const { PIXI } = engine;
  const spr = new PIXI.Container();
  spr.eventMode = 'static';
  spr.cursor = 'pointer';
  engine.entityLayer.addChild(spr);
  st.wallSprite = spr;
  syncWallSprite(engine);
  st.target = engine.register({
    classId: WALL_CLASS,
    featureId: CLIMB_LAB_FEATURE_ID,
    label: 'Rock wall',
    subtitle: 'Climb lab: rope up, or climb',
    sprite: spr,
  });
}

function onKey(engine, e) {
  // On the wall only Space pushes off or lunges: the game also queues a jump for Up and W, which climb here.
  if (e.key === ' ' && !e.repeat) st.spaceAt = performance.now();
  if (!inLab(engine) || st.c?.mode !== 'off') return;
  const tag = String(e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
  if (!['ArrowUp', 'w', 'W'].includes(e.key)) return;
  const player = engine.player;
  // Not while a verb runs or the verb menu is open (engine.busy is true all through a lab page: its street is a page-only one).
  if (!player || engine.acting?.()) return;
  // Up beside the rock (the foot of the wall or a ledge's face) gets on it, once ready.
  const hit = closestOnProfile(st.profile, player.x, player.y - 4);
  if (!hit || hit.dist > REACH) return;
  if (!ready(engine)) {
    engine.toast?.(`Rope up first: click the rock and choose Rope up.`, 2400);
    return;
  }
  getOn(engine, hit.s);
}

function panelHtml() {
  const t = tune();
  const opt = (v, cur, label) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
  const spots = Object.keys(st.profile.spots);
  const slider = (path, label, min, max, step) => {
    const v = path.split('.').reduce((o, k) => o?.[k], st.tuning);
    return `<label class="cl-row"><span>${label}</span><input type="range" data-cl-tune="${path}" min="${min}" max="${max}" step="${step}" value="${v}"><b data-cl-val="${path}">${v}</b></label>`;
  };
  const visit = mapVisit();
  const who = visit ? `<p class="cl-who">Playing as <b>${escHtml(visit.name)}</b> · press R to report a bug</p>` : '';
  return `
  <div class="cl-head"><b>Climb lab</b><button type="button" data-cl="fold" title="Fold">-</button></div>
  <div class="cl-body">
    ${who}
    <div class="cl-records" data-cl="records">
      <div class="cl-timer" data-cl="timer">Ready at base</div>
      <div class="cl-plaque" data-cl="plaque" hidden>Summit Conquered · Normal &amp; Expert</div>
      <div class="cl-rec-row"><span>Normal (Roped)</span><span class="cl-rec-val" data-cl="rec-normal">Not yet conquered</span></div>
      <div class="cl-rec-row"><span>Expert (Free)</span><span class="cl-rec-val" data-cl="rec-expert">Not yet conquered</span></div>
      <div class="cl-row"><button type="button" data-cl="clear-bests">Clear bests</button></div>
    </div>
    <label class="cl-row"><span>Tier</span><select data-cl="tier">${CLIMB_TIERS.map((x) => opt(x, st.tier, x[0].toUpperCase() + x.slice(1))).join('')}</select></label>
    <label class="cl-row"><span>Look</span><select data-cl="look">${opt('auto', st.lookPick, 'Auto (tier)')}${opt('walk', st.lookPick, 'Wall-walk (roped)')}${opt('free', st.lookPick, 'Free climb')}</select></label>
    <label class="cl-row"><span>Overhangs need a rope</span><input type="checkbox" data-cl="ohrope"${st.overhangNeedsRope ? ' checked' : ''}></label>
    <div class="cl-row"><button type="button" data-cl="gear">Give gear</button><button type="button" data-cl="ropeup">Rope up now</button><button type="button" data-cl="off">Get off</button></div>
    <div class="cl-row"><button type="button" data-climb-act="reset-stamina">Reset stamina</button></div>
    <label class="cl-row"><span>Go to</span><select data-cl="goto"><option value="">(spot)</option>${spots.map((s) => `<option value="${s}">${s}</option>`).join('')}</select></label>
    <details><summary>${st.tier} numbers</summary>
      ${slider(`${st.tier}.climbSpeed`, 'Climb speed', 0.4, 6, 0.1)}
      ${t.roped ? slider(`${st.tier}.setupMs`, 'Rope-up ms', 0, 8000, 100) : ''}
      ${t.roped ? slider(`${st.tier}.pitch`, 'Pitch px', 80, 900, 10) : ''}
      ${t.roped ? slider(`${st.tier}.clipMs`, 'Clip ms (clip on move off)', 0, 3000, 50) : ''}
      ${t.roped ? slider(`${st.tier}.boundUp`, 'Bound along', 0, 10, 0.1) : ''}
      ${t.roped ? slider(`${st.tier}.boundOut`, 'Bound out', 2, 12, 0.1) : ''}
      ${t.roped ? slider(`${st.tier}.ropeSlack`, 'Fall slack px', 0, 200, 5) : ''}
      ${t.roped ? slider(`${st.tier}.swingRope`, 'Swing rope px', 60, 500, 5) : ''}
    </details>
    <details><summary>Shared numbers</summary>
      ${slider('shared.pushOut', 'Push-off out', 0, 14, 0.2)}
      ${slider('shared.pushUp', 'Push-off up', -4, 8, 0.2)}
      ${slider('shared.wallGravity', 'Rope gravity', 0.1, 1.5, 0.05)}
      ${slider('shared.swingDamping', 'Swing damping', 0, 0.06, 0.002)}
      ${slider('shared.chainEarlyMs', 'Chain early ms', 0, 400, 10)}
      ${slider('shared.chainLateMs', 'Chain late ms', 0, 400, 10)}
      ${slider('shared.chainStep', 'Chain step', 0, 0.6, 0.02)}
      ${slider('shared.chainMax', 'Chain max', 0, 8, 1)}
      ${slider('shared.rampMax', 'Walk speed-up', 1, 2, 0.05)}
      ${slider('shared.leanDeg', 'Lean back deg', 0, 60, 1)}
      ${slider('shared.cornerBlend', 'Corner blend px', 1, 80, 1)}
      ${slider('shared.holdSpacing', 'Hold spacing', 30, 110, 2)}
      ${slider('shared.moveMs', 'Reach ms', 60, 800, 10)}
      ${slider('shared.settleMs', 'Settle ms', 0, 600, 10)}
      ${slider('shared.lungeReach', 'Lunge reach', 60, 360, 5)}
      ${slider('shared.drain.face', 'Drain face /s', 0, 30, 0.5)}
      ${slider('shared.drain.overhang', 'Drain overhang /s', 0, 60, 1)}
    </details>
    <pre class="cl-read" data-cl="read"></pre>
    <p class="cl-help">Up/Down climb · Space with Up or Down bounds (tap again as you land to chain) · Space alone pushes off (rope) or lunges (free) · hold Left to let go · on the rope Down lets out, Up takes in</p>
  </div>`;
}

function mountPanel(engine) {
  if (typeof document === 'undefined' || st.panel) return;
  const el = document.createElement('aside');
  el.id = 'climb-lab-panel';
  el.setAttribute('aria-label', 'Climb lab');
  el.style.cssText = [
    'position:fixed', 'left:12px', 'top:64px', 'z-index:30', 'width:250px', 'max-height:calc(100vh - 140px)', 'overflow:auto',
    'background:rgba(251,248,240,0.94)', 'color:#3f2f24', 'border-radius:12px', 'padding:8px 10px',
    'font:12px/1.35 Nunito,system-ui,sans-serif', 'box-shadow:0 2px 10px rgba(0,0,0,0.25)',
  ].join(';');
  const style = document.createElement('style');
  style.textContent = '#climb-lab-panel .cl-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}'
    + '#climb-lab-panel .cl-who{margin:0 0 6px;padding:4px 6px;border-radius:6px;background:color-mix(in srgb, var(--c-green-48) 10%, transparent);color:var(--c-green-37)}'
    + '#climb-lab-panel .cl-records{margin:0 0 6px;padding:6px 7px;border-radius:8px;background:color-mix(in srgb, var(--c-cream-93b) 85%, transparent);border:1px solid color-mix(in srgb, var(--c-gold-69) 40%, transparent)}'
    + '#climb-lab-panel .cl-timer{font-weight:700;font-variant-numeric:tabular-nums;margin-bottom:4px;color:var(--c-sand-30)}'
    + '#climb-lab-panel .cl-plaque{margin:0 0 5px;padding:3px 6px;border-radius:6px;background:var(--c-gold-87);border:1px solid var(--c-gold-73d);color:var(--c-umber-36);font-weight:700;font-size:var(--fs-xs);text-align:center}'
    + '#climb-lab-panel .cl-rec-row{display:flex;justify-content:space-between;gap:6px;font-size:var(--fs-xs);margin:2px 0}'
    + '#climb-lab-panel .cl-rec-val{text-align:right;color:var(--c-brown-44);font-variant-numeric:tabular-nums}'
    + '#climb-lab-panel .cl-rec-val.conquered{color:var(--c-green-47b);font-weight:700}'
    + '#climb-lab-panel .cl-row{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:3px 0}'
    + '#climb-lab-panel .cl-row input[type=range]{width:90px}#climb-lab-panel .cl-row b{min-width:34px;text-align:right}'
    + '#climb-lab-panel button{font:inherit;padding:2px 6px;border-radius:6px;border:1px solid var(--border);background:var(--c-white);cursor:pointer}'
    + '#climb-lab-panel .cl-read{font-family:var(--font-mono);font-size:var(--fs-xs);line-height:1.3;background:var(--c-cream-93);padding:4px;border-radius:6px;white-space:pre-wrap;margin:6px 0}'
    + '#climb-lab-panel .cl-help{margin:4px 0 0;color:var(--text-muted)}#climb-lab-panel.folded .cl-body{display:none}';
  el.append(style);
  const body = document.createElement('div');
  el.append(body);
  const render = () => {
    body.innerHTML = panelHtml();
    updatePanelRecords();
  };
  render();
  st.renderPanel = render;
  el.addEventListener('change', (e) => {
    const t = e.target;
    const what = t?.dataset?.cl;
    if (what === 'tier') {
      setTier(engine, t.value);
      render();
    } else if (what === 'look') setLook(engine, t.value);
    else if (what === 'ohrope') {
      invalidateActiveRun('overhang-rule');
      st.overhangNeedsRope = Boolean(t.checked);
      st.holdsKey = '';
      drawHolds(engine);
      publish(engine);
    } else if (what === 'goto' && t.value) {
      jumpTo(engine, t.value);
      t.value = '';
    }
  });
  el.addEventListener('input', (e) => {
    const t = e.target;
    const path = t?.dataset?.clTune;
    if (!path) return;
    const keys = path.split('.');
    let o = st.tuning;
    for (let i = 0; i < keys.length - 1; i += 1) o = o[keys[i]];
    o[keys[keys.length - 1]] = Number(t.value);
    invalidateActiveRun('tuning');
    const out = el.querySelector(`[data-cl-val="${path}"]`);
    if (out) out.textContent = t.value;
    if (path === 'shared.holdSpacing') {
      st.holdsKey = '';
      drawHolds(engine);
    }
    publish(engine);
  });
  el.addEventListener('click', (e) => {
    const what = e.target?.dataset?.cl;
    const act = e.target?.dataset?.climbAct;
    if (what === 'fold') el.classList.toggle('folded');
    else if (what === 'gear') giveGear(engine);
    else if (what === 'ropeup') ropeUpNow(engine);
    else if (what === 'off' && st.c.mode !== 'off') stepOff(engine, 'bottom');
    else if (what === 'clear-bests') clearRecords(engine);
    else if (act === 'reset-stamina') resetStamina(engine);
    e.target?.blur?.();
  });
  // Keys typed in the panel stay in the panel.
  el.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(el);
  st.panel = el;
}

function resetStamina(engine) {
  if (!st.c) return 0;
  invalidateActiveRun('reset-stamina');
  st.c.stamina = tune().staminaMax;
  publish(engine);
  return st.c.stamina;
}

function jumpTo(engine, spot) {
  st.rest = null;
  const s = spotS(st.profile, spot);
  if (spot === 'summit') {
    invalidateActiveRun('jump');
    getOn(engine, st.profile.length, { force: true });
    stepOff(engine, 'top', { fromJump: true });
  } else if (spot === 'base') {
    stepOff(engine, 'bottom');
  } else {
    invalidateActiveRun('jump');
    getOn(engine, s, { force: true });
  }
  syncWallSprite(engine);
  engine.snapCamera?.();
  publish(engine);
}

function timerDisplayState() {
  const c = st.c;
  if (st.run && !st.run.finished) {
    if (st.run.eligible) {
      const elapsed = Math.max(0, Date.now() - st.run.startedAt);
      const formatted = formatClimbTime(elapsed);
      return { text: `Timer ${formatted}`, data: formatted };
    }
    return { text: 'Practice jump (not timed)', data: 'practice' };
  }
  if (c && c.mode !== 'off') {
    return { text: 'Practice jump (not timed)', data: 'practice' };
  }
  if (st.run && st.run.finished && st.lastSummit?.counted) {
    const formatted = formatClimbTime(st.lastSummit.elapsedMs);
    return { text: `Summit: ${formatted}`, data: formatted };
  }
  return { text: 'Ready at base', data: '' };
}

function updatePanelRecords(timerInfo = timerDisplayState()) {
  if (!st.panel) return;
  const timerEl = st.panel.querySelector('[data-cl="timer"]');
  if (timerEl) timerEl.textContent = timerInfo.text;
  const plaqueEl = st.panel.querySelector('[data-cl="plaque"]');
  if (plaqueEl) {
    plaqueEl.hidden = !(st.records.normal.clears > 0 && st.records.expert.clears > 0);
  }
  const fmtRow = (b) => (b.clears > 0
    ? `${formatClimbTime(b.bestMs)} · ${b.clears} ${b.clears === 1 ? 'clear' : 'clears'} · Conquered`
    : 'Not yet conquered');
  const normalEl = st.panel.querySelector('[data-cl="rec-normal"]');
  if (normalEl) {
    normalEl.textContent = fmtRow(st.records.normal);
    normalEl.classList?.toggle?.('conquered', st.records.normal.clears > 0);
  }
  const expertEl = st.panel.querySelector('[data-cl="rec-expert"]');
  if (expertEl) {
    expertEl.textContent = fmtRow(st.records.expert);
    expertEl.classList?.toggle?.('conquered', st.records.expert.clears > 0);
  }
}

function publish(engine) {
  const c = st.c;
  if (!c) return;
  const t = tune();
  const seg = segmentAt(st.profile, c.s);
  const h = Math.round(st.groundY - (engine.player?.y ?? c.y));
  const timerInfo = timerDisplayState();
  const vals = {
    climbLab: '1',
    climbMode: c.mode,
    climbTier: st.tier,
    climbLook: c.look,
    climbS: c.s.toFixed(1),
    climbH: String(h),
    climbKind: c.mode === 'wall' ? seg?.kind || '' : '',
    climbRot: ((c.rot * 180) / Math.PI).toFixed(1),
    climbRoped: c.ropedUp ? '1' : '0',
    climbAnchors: String(c.ropedUp ? c.anchors.length : 0),
    climbRope: c.mode === 'swing' ? c.ropeLen.toFixed(0) : '',
    climbStamina: t.stamina ? c.stamina.toFixed(0) : '',
    climbEvent: st.lastEvent,
    climbHolds: String(st.holds.length),
    climbTimer: timerInfo.data,
    climbNormalBest: st.records.normal.bestMs != null ? formatClimbTime(st.records.normal.bestMs) : '',
    climbNormalClears: String(st.records.normal.clears),
    climbExpertBest: st.records.expert.bestMs != null ? formatClimbTime(st.records.expert.bestMs) : '',
    climbExpertClears: String(st.records.expert.clears),
    climbSummitBanner: st.summitBanner ? st.summitBannerText : '',
    climbQuoins: `${st.quoinGot.size}/${st.quoins.length}`,
    climbChain: String(c.chain || 0),
    climbBestChain: String(st.bestChain),
  };
  for (const [k, v] of Object.entries(vals)) engine.setData?.(k, v);
  updatePanelRecords(timerInfo);
  const read = st.panel?.querySelector('[data-cl="read"]');
  if (read) {
    read.textContent = `mode ${c.mode}${c.clip ? ' (clipping)' : ''}${c.move ? ' (reach)' : ''}\n`
      + `height ${h} px · ${vals.climbKind || '-'}\n`
      + `angle ${vals.climbRot} deg · look ${c.look}\n`
      + `${t.roped ? `rope ${c.ropedUp ? `on, anchors ${c.anchors.length}` : 'not tied in'}${c.mode === 'swing' ? `, length ${vals.climbRope}` : ''}` : 'no rope'}\n`
      + `${t.stamina ? `stamina ${vals.climbStamina}` : ''}${st.lastEvent ? ` · last ${st.lastEvent}` : ''}`;
  }
}

function qaApi(engine) {
  if (typeof window === 'undefined') return;
  window.groddleClimbLab = {
    state: () => ({ ...st.c, anchors: [...(st.c?.anchors || [])], tier: st.tier, look: st.c?.look, log: [...st.log], length: st.profile?.length, spots: { ...st.profile?.spots } }),
    setTier: (t) => setTier(engine, t),
    setLook: (l) => setLook(engine, l),
    gear: () => giveGear(engine),
    ropeUp: () => ropeUpNow(engine),
    untie: () => untieNow(engine),
    resetStamina: () => resetStamina(engine),
    goTo: (spot) => jumpTo(engine, spot),
    at: (s) => { invalidateActiveRun('teleport'); const ok = getOn(engine, Number(s), { force: true }); engine.snapCamera?.(); return ok; },
    probe: () => { const p = engine.player; const hit = closestOnProfile(st.profile, p.x, p.y - 4); return { x: p.x, y: p.y, onGround: p.onGround, dist: hit?.dist, s: hit?.s, busy: Boolean(engine.busy?.()), acting: Boolean(engine.acting?.()), mode: st.c?.mode, roped: st.c?.ropedUp }; },
    segs: () => st.profile.segs.map((g) => ({ i: g.i, kind: g.kind, s0: g.s0, len: g.len })),
    set: (path, v) => { const k = path.split('.'); let o = st.tuning; for (let i = 0; i < k.length - 1; i += 1) o = o[k[i]]; o[k[k.length - 1]] = v; invalidateActiveRun('tuning'); st.holdsKey = ''; drawHolds(engine); publish(engine); },
    overhangsNeedRope: (on) => { invalidateActiveRun('overhang-rule'); st.overhangNeedsRope = Boolean(on); st.holdsKey = ''; drawHolds(engine); publish(engine); },
    records: () => parseClimbRecords(st.records),
    resetRecords: () => clearRecords(engine),
    summit: () => (st.lastSummit
      ? {
        ...st.lastSummit,
        records: parseClimbRecords(st.lastSummit.records),
        bannerVisible: Boolean(st.summitBanner),
        bannerText: st.summitBannerText,
      }
      : null),
    // Frame-strip QA: the avatar's place on the page (CSS px), and a per-tick trace of the pose.
    screen: () => {
      const p = engine.player;
      const g = p?.getGlobalPosition?.();
      const cv = document.querySelector('canvas');
      const box = cv?.getBoundingClientRect?.();
      const res = Number(cv?.dataset?.renderResolution) || 1;
      const k = box && cv.width ? box.width / (cv.width / res) : 1;
      return g && box ? { x: box.left + g.x * k, y: box.top + g.y * k, k } : null;
    },
    quoins: () => ({ got: [...st.quoinGot], all: st.quoins.map((q) => ({ ...q })), bestChain: st.bestChain }),
    trace: (on = true) => { st.trace = on ? [] : null; },
    traced: () => [...(st.trace || [])],
  };
}

/** The lab page's first arrival on the lab street (js/climb-lab-boot.js registered it at boot). */
function start(engine) {
  const session = climbLabSession();
  if (!session) return;
  st.on = true;
  st.data = session.data;
  st.profile = buildProfile(session.data);
  st.tier = session.params.tier;
  st.lookPick = session.params.look;
  for (const [id, meta] of Object.entries(CLIMB_ITEMS)) ensureItem(id, { ...meta, icon: art(id) });
  if (typeof window !== 'undefined') {
    st.keyHandler = (e) => onKey(engine, e);
    window.addEventListener('keydown', st.keyHandler, true);
  }
}

export const climbLabFeature = {
  id: CLIMB_LAB_FEATURE_ID,

  onStreetEnter(street, engine) {
    if (!st.on && engine?.streetTsid === CLIMB_LAB_TSID) start(engine);
    if (!inLab(engine)) {
      // Leaving the lab hands the camera back level.
      if (st.lookSet) engine?.setCameraLook?.(0, 0);
      st.look = 0;
      st.lookSet = 0;
      return;
    }
    const H = Number(st.data.height);
    st.groundY = H + Number(st.data.groundY || 0);
    st.base = st.profile.points[0];
    st.top = st.profile.points[st.profile.points.length - 1];
    st.tuning = climbTuning();
    st.overhangNeedsRope = false;
    st.records = loadRecords();
    st.run = null;
    st.lastSummit = null;
    dismissSummitBanner();
    st.c = newClimber({ tier: st.tier, look: st.lookPick, tuning: st.tuning });
    st.holdsKey = '';
    st.anchorsDrawn = -1;
    drawRock(engine);
    drawHolds(engine);
    registerWall(engine);
    // &climbpanel=0 leaves the panel off (clean frames for QA); the lab works the same without it.
    if (climbLabSession()?.params?.panel !== false) mountPanel(engine);
    mountGauge();
    qaApi(engine);
    // A pack to start with: the novice brings its required rope (Give gear in the panel adds the rest).
    for (const id of CLIMB_TUNING.novice.needs) if (countItem(engine.inv, id) < 1) addItem(engine.inv, id, 1);
    engine.refreshPack?.();
    const at = climbLabSession()?.params?.at;
    if (at) setTimeout(() => jumpTo(engine, at), 400);
    publish(engine);
  },

  onStreetClear(engine) {
    dismissSummitBanner(engine);
    st.gauge?.remove?.();
    st.gauge = null;
    st.run = null;
    st.lastSummit = null;
    if (st.target) engine.unregister?.(st.target);
    st.target = null;
    for (const k of ['root', 'overlay', 'ring', 'wallSprite']) {
      if (st[k] && !st[k].destroyed) st[k].destroy({ children: true });
      st[k] = null;
    }
    for (const p of st.puffs) if (!p.destroyed) p.destroy();
    st.puffs = [];
    st.holdsLayer = null;
    st.anchorsLayer = null;
    st.quoinLayer = null;
    st.quoinViews = new Map();
    st.rope = null;
    st.ropeHolder = null;
    st.ropeG = null;
    if (st.c) st.c.mode = 'off';
    if (engine?.player) engine.player.rotation = 0;
  },

  /** game.js: while the climber is on the wall, the rope or falling free, this feature moves the avatar. */
  ownsAvatarMove(engine) {
    if (!inLab(engine) || !st.c) return null;
    return st.c.mode === 'wall' || st.c.mode === 'bound' || st.c.mode === 'swing' || st.c.mode === 'fall' ? owner : null;
  },

  onTick(dtMs, now, engine) {
    if (!inLab(engine) || !st.c || !st.root) return;
    const c = st.c;
    const player = engine.player;
    // I519: Returning to the ground clears any in-progress climb run.
    if (c.mode === 'off' && player && Math.abs(player.y - st.groundY) <= 12 && st.run && !st.run.finished) {
      st.run = null;
    }
    updateRestStop(engine);
    cameraLook(engine, now);
    thinWisps(engine);
    updateGauge(engine);
    // #1419: Standing on the ground off the wall refills stamina for free climbers.
    if (c.mode === 'off' && player?.onGround) {
      refillGroundStamina(c, tune(), dtMs);
    }
    // Off a floor high on the wall (walked or jumped off a ledge): the rope catches, or it is a fall.
    if (c.mode === 'off' && player && player.onGround === false && player.y < st.groundY - CATCH_ABOVE && !engine.acting?.()) {
      emit(engine, startFall(c, st.profile, tune(), { x: player.x, y: player.y, vx: player.vx || 0, vy: player.vy || 0 }));
    }
    if (st.settling) {
      if (c.mode !== 'off' || !player) st.settling = false;
      else {
        player.rotation = settleUpright(player.rotation || 0, dtMs / (1000 / 60));
        c.rot = player.rotation;
        if (player.rotation === 0) st.settling = false;
      }
    }
    drawHolds(engine);
    drawAnchors(engine);
    drawRope(engine);
    drawGear(engine);
    syncWallSprite(engine);
    tickQuoins(engine, dtMs, now);
    tickPuffs(dtMs);
    publish(engine);
    if (st.trace && st.trace.length < 2000) {
      st.trace.push({ t: Math.round(now), mode: c.mode, x: +player.x.toFixed(1), y: +player.y.toFixed(1), h: +c.h.toFixed(1), rot: +(((player.rotation || 0) * 180) / Math.PI).toFixed(1), anim: player.glitchState || '', sx: Math.sign(player.scale?.x || 1), frame: player.currentFrame ?? -1 });
    }
  },

  verbsFor(target, engine) {
    if (target?.classId !== WALL_CLASS || !inLab(engine)) return [];
    const t = tune();
    const c = st.c;
    const out = [];
    if (c.mode === 'off') {
      if (t.roped && !c.ropedUp) {
        const has = hasGear(engine);
        // In the air it is at once (no time to stand and tie in): ropeUpInAir.
        const air = airborne(engine);
        out.push({ id: 'ropeup', label: 'Rope up', sort: 10, enabled: has, tooltip: has ? (air ? 'Tie in right here, in mid-air' : `Tie in and fix the first anchor (${(t.setupMs / 1000).toFixed(1)} s)`) : 'You need a Climbing Rope (the lab panel gives gear)', durationMs: air ? 0 : t.setupMs });
      }
      if (t.roped && c.ropedUp) out.push({ id: 'untie', label: 'Untie', sort: 30, enabled: true, tooltip: 'Take the rope off', durationMs: 0 });
      out.push({ id: 'climb', label: 'Climb', sort: 20, enabled: ready(engine), tooltip: t.roped ? (c.ropedUp ? 'Hold Up or W on the wall to climb and auto-clip anchors' : 'Rope up first') : 'Free climb: no rope, no setup', durationMs: 0 });
    } else {
      // #1485: already on the wall/rope: omit Climb so players do not click it instead of holding Up/W.
      if (c.mode === 'wall' && onRope(c, t)) {
        out.push({ id: 'rappel', label: 'Rappel', sort: 20, enabled: true, tooltip: 'Drop onto your rope to swing or lower down', durationMs: 0 });
      }
      if (c.mode === 'fall' && t.roped && !c.ropedUp) {
        const has = hasGear(engine);
        out.push({ id: 'ropeup', label: 'Rope up', sort: 10, enabled: has, tooltip: has ? 'Tie in right here, in mid-air' : 'You need a Climbing Rope (the lab panel gives gear)', durationMs: 0 });
      }
      if (t.roped && c.ropedUp) {
        out.push({ id: 'untie', label: 'Untie', sort: 30, enabled: true, tooltip: 'Untie and return to the base', durationMs: 0 });
      } else {
        out.push({ id: 'getoff', label: 'Get off', sort: 30, enabled: true, tooltip: 'Return to the base of the wall', durationMs: 0 });
      }
    }
    return out;
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== WALL_CLASS || !inLab(engine)) return false;
    if (verbId === 'ropeup') {
      if (!hasGear(engine)) {
        engine.toast?.('You need a Climbing Rope.', 2000);
        return true;
      }
      ropeUpNow(engine, { fromVerb: true });
      return true;
    }
    if (verbId === 'untie') {
      untieNow(engine);
      return true;
    }
    if (verbId === 'rappel') {
      if (st.c.mode === 'wall' && onRope(st.c, tune())) {
        const seg = segmentAt(st.profile, st.c.s);
        emit(engine, letGo(st.c, st.profile, tune(), { vx: (seg?.nx ?? -1) * 1.5, vy: 0.5, why: 'rappel' }));
        syncPlayer(engine, 0);
        syncWallSprite(engine);
        publish(engine);
        engine.toast?.('Rappelling on your rope. Hold Down to lower, Up to reel in, Right to grab the rock.', 2600);
      }
      return true;
    }
    if (verbId === 'getoff') {
      if (st.c.mode !== 'off') stepOff(engine, 'bottom');
      return true;
    }
    if (verbId === 'climb') {
      if (st.c.mode === 'wall') {
        engine.toast?.('Already on the wall. Hold Up or W to climb continuously.', 2200);
        return true;
      }
      const player = engine.player;
      const hit = closestOnProfile(st.profile, player.x, player.y - 4);
      const onUpper = player && player.y < st.groundY - 40;
      const startS = hit && (onUpper || hit.dist <= REACH) ? hit.s : 0;
      getOn(engine, startS);
      return true;
    }
    return false;
  },
};

// For tests: the feature's state and its owner.
export const climbLabFeatureState = st;
export const climbLabOwner = owner;
export { onRope, topAnchor };
