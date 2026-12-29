/**
 * Two puzzle levels whose streets were never archived, rebuilt as feature
 * scenes (pure data and rules; features/puzzle-scenes-feature.js draws them).
 *
 * - Constellation ("lvl_constellation_connect_dots", LHFNN2C4NC73G1P in the
 *   map data, no geometry): reference video -iW1b8ix3W8 shows the avatar on a
 *   cloud bank under a star field, clicking stars one after another; each
 *   click draws a line from the last star, and the closed outline is a piggy
 *   whose eye lights up as a moon. The star placement here is a fresh piggy
 *   (no video pixels): click its stars in order around the outline.
 * - Beam Me Down (Paradise, template LHF12N7BER53E0U, not archived): video
 *   JyE3RpWp9nc starts on a cloud ("Everyone's friendly here!"), drops the
 *   avatar past green flying saucers whose tractor beams slow the fall and
 *   hold quoins (+4 iMG, mood, energy, currants at the recorder's x4), and ends on a cloud floor at
 *   "Bravo! You made it!" with an EXIT door (+138 iMG). Saucer art is the CoU
 *   tower_quest ufo_1 (CC0).
 */

export const SCENE_PREFIX = 'PUZZLESCENE_';
export const sceneTsid = (id) => `${SCENE_PREFIX}${String(id).toUpperCase()}`;
export const isPuzzleSceneTsid = (tsid) => String(tsid || '').startsWith(SCENE_PREFIX);
export const sceneIdFromTsid = (tsid) => (isPuzzleSceneTsid(tsid) ? String(tsid).slice(SCENE_PREFIX.length).toLowerCase() : null);

/** Deterministic pseudo-random sequence (field stars, quoin types). */
export function seeded(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Constellation                                                      */
/* ------------------------------------------------------------------ */

/**
 * The piggy, nose to tail and round under its belly back to the nose, laid
 * out to fit what the location camera shows with the HUD panel open (about
 * 711x306 above the feet): the whole sky at once, as in the video.
 */
const fit = ([x, y]) => Object.freeze({ x: Math.round(40 + (x - 250) * 0.62), y: Math.round(16 + (y - 220) * 0.52) });
export const PIGGY_STARS = Object.freeze([
  [292, 352], [368, 318], [426, 226], [478, 312], [642, 286], [858, 272],
  [1056, 300], [1158, 246], [1132, 372], [1112, 520], [1084, 622], [980, 560],
  [760, 584], [562, 560], [482, 634], [452, 520], [334, 474], [286, 430],
].map(fit));
export const PIGGY_EYE = fit([392, 378]);

export const CONSTELLATION = Object.freeze({
  id: 'constellation',
  name: 'Constellation',
  width: 700,
  height: 340,
  floorY: 306,
  avatarScale: 0.42,
  spawn: Object.freeze({ x: 640, y: 306 }),
  exit: Object.freeze({ x: 62, y: 306 }),
  stars: PIGGY_STARS,
  eye: PIGGY_EYE,
  hitRadius: 17,
  starSize: 21,
  fieldCount: 46,
  objective: 'Click the stars in order to draw the shape in the sky',
  completion: 'The piggy in the sky winks at you!',
  reward: Object.freeze({ xp: 150, mood: 50 }),
});

/**
 * Ticket 61: the piggy (its stars, the lines and the eye) is one layer the feature fits
 * into the part of the view no window covers (fitSky); SKY_BOX is its box in scene pixels,
 * the stars and the eye with room for a star's glow. The field stars are then scattered
 * over the clear sky around it (fieldStarsIn). The EXIT door's box is kept clear of both.
 */
export const SKY_BOX = (() => {
  const pts = [...PIGGY_STARS, PIGGY_EYE];
  const pad = 22;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  return Object.freeze({ x: x0, y: y0, w: Math.max(...pts.map((p) => p.x)) + pad - x0, h: Math.max(...pts.map((p) => p.y)) + pad - y0 });
})();
export function doorBox(scene = CONSTELLATION, pad = 12) {
  return { x: scene.exit.x - 34 - pad, y: scene.exit.y - 108 - pad, w: 68 + 2 * pad, h: 108 + 2 * pad };
}

/** Field stars that never crowd the constellation's own (seeded). */
export function fieldStars(scene = CONSTELLATION, seed = 7) {
  const rnd = seeded(seed);
  const out = [];
  let guard = 0;
  const door = doorBox(scene);
  while (out.length < scene.fieldCount && guard < 5000) {
    guard += 1;
    const x = 12 + rnd() * (scene.width - 24);
    const y = 8 + rnd() * (scene.floorY - 76);
    const near = (p) => Math.hypot(p.x - x, p.y - y) < 30;
    // Ticket 61: none behind the EXIT door either (a star half hidden by it read as a lost one).
    if (x > door.x && x < door.x + door.w && y > door.y) continue;
    if (scene.stars.some(near) || near(scene.eye) || out.some((p) => Math.hypot(p.x - x, p.y - y) < 26)) continue;
    out.push({ x: Math.round(x), y: Math.round(y), size: 0.45 + rnd() * 0.35 });
  }
  return out;
}

/**
 * Ticket 61: where the sky layer goes so no star is under a window. `area` is the part of
 * the view the sky may use and `obstacles` what covers it (both in scene pixels: the HUD
 * pills, the minimap, the side panels, the EXIT door); the largest clear rectangle (on a
 * `step` grid) takes `box` at the biggest scale that fits, at most `maxScale`, centred.
 * Returns { scale, x, y, rect } (a point p of the box draws at x + (p.x - box.x) * scale).
 */
export function fitSky({ box = SKY_BOX, area, obstacles = [], step = 8, maxScale = 1, minScale = 0.5 } = {}) {
  if (!area || area.w <= 0 || area.h <= 0) return { scale: 1, x: box.x, y: box.y, rect: null };
  const cols = Math.max(1, Math.floor(area.w / step));
  const rows = Math.max(1, Math.floor(area.h / step));
  const blocked = (c, r) => {
    const x0 = area.x + c * step;
    const y0 = area.y + r * step;
    return obstacles.some((o) => x0 < o.x + o.w && x0 + step > o.x && y0 < o.y + o.h && y0 + step > o.y);
  };
  // Largest rectangle of clear cells: a histogram per row (the classic stack method),
  // scored by the area the box would get at its fitting scale.
  const heights = new Array(cols).fill(0);
  let best = null;
  const score = (w, h) => Math.min(maxScale, (w * step) / box.w, (h * step) / box.h);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) heights[c] = blocked(c, r) ? 0 : heights[c] + 1;
    const stack = [];
    for (let c = 0; c <= cols; c += 1) {
      const h = c < cols ? heights[c] : 0;
      let start = c;
      while (stack.length && stack[stack.length - 1][1] >= h) {
        const [at, hh] = stack.pop();
        const w = c - at;
        const sc = score(w, hh);
        if (hh > 0 && (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) < 1e-9 && w * hh > best.w * best.h))) {
          best = { sc, c0: at, r0: r - hh + 1, w, h: hh };
        }
        start = at;
      }
      stack.push([start, h]);
    }
  }
  if (!best) return { scale: 1, x: box.x, y: box.y, rect: null };
  const rect = { x: area.x + best.c0 * step, y: area.y + best.r0 * step, w: best.w * step, h: best.h * step };
  const scale = Math.max(minScale, best.sc);
  return {
    scale,
    x: Math.round(rect.x + (rect.w - box.w * scale) / 2),
    y: Math.round(rect.y + (rect.h - box.h * scale) / 2),
    rect,
  };
}

/**
 * Ticket 61: field stars over the clear sky of `area` (scene pixels), none under an
 * obstacle, none within 30 px of `avoid` (the fitted piggy's stars and eye) or 26 px of
 * each other; as many as the original field's density gives (46 over the 700 x 230 sky).
 */
export function fieldStarsIn(area, obstacles = [], avoid = [], seed = 7) {
  if (!area || area.w <= 0 || area.h <= 0) return [];
  const rnd = seeded(seed);
  const want = Math.max(12, Math.min(90, Math.round((CONSTELLATION.fieldCount * area.w * area.h) / (700 * 230))));
  const out = [];
  let guard = 0;
  while (out.length < want && guard < 6000) {
    guard += 1;
    const x = area.x + 8 + rnd() * (area.w - 16);
    const y = area.y + 8 + rnd() * (area.h - 16);
    const size = 0.45 + rnd() * 0.35;
    const r = 11 * size;
    if (obstacles.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h)) continue;
    if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < 30) || out.some((p) => Math.hypot(p.x - x, p.y - y) < 26)) continue;
    out.push({ x: Math.round(x), y: Math.round(y), size });
  }
  return out;
}

/** A sky point drawn through a fitSky transform. */
export function skyPoint(fit, p, box = SKY_BOX) {
  return { x: fit.x + (p.x - box.x) * fit.scale, y: fit.y + (p.y - box.y) * fit.scale };
}

export function createConstellationRun() {
  return { connected: [], misses: 0, complete: false };
}

/**
 * A click in the sky. The first click must be star 0 (it pulses); each next
 * must be the following star; the last closes the loop back to star 0.
 * @returns {{ result: 'connect'|'close'|'miss'|'empty'|'done', index?: number }}
 */
export function clickConstellation(run, scene, x, y) {
  if (run.complete) return { result: 'done' };
  const r = scene.hitRadius;
  const hit = scene.stars.findIndex((s) => Math.hypot(s.x - x, s.y - y) <= r);
  if (hit < 0) return { result: 'empty' };
  const next = run.connected.length;
  if (next === scene.stars.length && hit === 0) {
    run.complete = true;
    return { result: 'close', index: 0 };
  }
  if (hit === next % scene.stars.length && next < scene.stars.length) {
    run.connected.push(hit);
    return { result: 'connect', index: hit };
  }
  run.misses += 1;
  return { result: 'miss', index: hit };
}

/** Which star to hint: the next one after a miss or a long pause. */
export function nextStarIndex(run, scene) {
  if (run.complete) return -1;
  return run.connected.length >= scene.stars.length ? 0 : run.connected.length;
}

/* ------------------------------------------------------------------ */
/* Beam Me Down                                                       */
/* ------------------------------------------------------------------ */

// #987: the course as the full-street snaps lay it out (research/art-briefs/quest-rooms-pack3-2026-11-17/
// 04-beam-me-down/ref/street-snap-beam-me-down-1.png and -2.png, 900 x 5000, 1 px = 1 unit; reference
// only): four saucers, their centres read off the snaps' saucer pixels, not seven invented ones over
// 1400 px. Scene units are the snap's pixels.
const SAUCERS = [
  [542, 690], [311, 1830], [575, 2845], [400, 3755],
];

/**
 * W264: all 21 quoins from Beam Me Down_zoi.png (20 colored quoins across all 5 types: iMG, mood,
 * energy, currants, favor + the 21st Qurazy quoin floating right above the landing cloud).
 */
const SNAP_QUOINS = [
  [0, 542, 610, 'xp', 1],
  [0, 548, 825, 'mood', 1],
  [0, 490, 1010, 'xp', 1],
  [0, 600, 1215, 'xp', 2],
  [0, 470, 1445, 'energy', 1],
  [0, 362, 1655, 'xp', 1],
  [1, 286, 1955, 'currants', 1],
  [1, 362, 2135, 'xp', 2],
  [1, 250, 2260, 'xp', 2],
  [1, 383, 2414, 'currants', 2],
  [1, 516, 2663, 'favor', 1],
  [2, 615, 2970, 'currants', 2],
  [2, 526, 3145, 'xp', 2],
  [2, 650, 3260, 'xp', 3],
  [2, 510, 3425, 'currants', 2],
  [2, 438, 3620, 'xp', 3],
  [3, 368, 3865, 'energy', 2],
  [3, 460, 4010, 'xp', 3],
  [3, 341, 4188, 'mood', 2],
  [3, 465, 4340, 'xp', 4],
  [3, 450, 4545, 'qurazy', 1],
];

export const BEAM_ME_DOWN = Object.freeze({
  id: 'beam_me_down',
  name: 'Beam Me Down',
  width: 900,
  height: 5000,
  // The snaps' landing: a player's feet at y 4905, the cloud tops 50 to 120 over them.
  floorY: 4905,
  // A player in the snaps stands 95 px (the landing), 0.8 of ours at full size (BEAM_ART.doorHeight).
  avatarScale: 0.8,
  // The start: the cloud ledge running right from the hoop at the top left (snap rows 460-560).
  spawn: Object.freeze({ x: 220, y: 460 }),
  startCloud: Object.freeze({ x0: 140, x1: 300, y: 460 }),
  // G962: the full-street snaps stand the EXIT at the far right against the right cloud bank (x 868 of 900).
  exit: Object.freeze({ x: 868, y: 4905 }),
  /**
   * #987: the landing's "Back to Top" (both street snaps: the words at x 222-360, y 4797, an arrow
   * pointing left into the hollow in the left cloud bank, x 60-150). Walking into the hollow takes
   * you back up to the start cloud, as Sky Plunge's landing door does (js/paradise-courses.js
   * SKY_PLUNGE_BACK_TO_TOP), so the quoins a fall missed can be had on the next.
   */
  backToTop: Object.freeze({ x: 100, y: 4905, reach: 50, label: 'Back to Top', sign: Object.freeze({ x: 291, y: 4797 }), arrowX: 180 }),
  // paradise_ticket_beam_me_down.js 296 (every Ticket to Paradise): instances_schedule_exit_prompt(id,
  // 4*60), "Are you stuck?" four minutes after the ticket takes you in (features/puzzle-scenes-feature).
  exitPromptMs: 4 * 60 * 1000,
  // The players' snaps (101273, 95023, 94496, 58487): a beam about as wide as the saucer's underside at
  // the top, twice that 500 px down, still lit at the snap's foot (snap units, the old 1400-wide
  // values over 0.745, the old scene's size against the snap's).
  beamLength: 725,
  beamTop: 200,
  beamBottom: 400,
  saucers: SAUCERS.map(([x, y]) => Object.freeze({ x, y })),
  quoins: SNAP_QUOINS.map(([saucer, x, y, type, benefit]) => Object.freeze({ saucer, x, y, type, benefit })),
  quoinTypes: Object.freeze(['xp', 'mood', 'energy', 'currants']),
  // #560 / #1688: fallback benefit for synthetic courses without per-quoin benefits; paid times the
  // player's own multiplier (items/quoin.js 171-174).
  quoinBenefit: 1,
  objective: 'Drop through the saucers’ beams and gather all 21 quoins',
  completion: 'Bravo! You made it!',
  reward: Object.freeze({ xp: 0 }),
  sign: 'Everyone’s friendly here!',
  signPos: Object.freeze({ x: 542, y: 465 }),
});

/** Tractor beam under a saucer: a cone from beamTop wide to beamBottom wide. */
export function beamAt(scene, x, y) {
  for (const s of scene.saucers) {
    const top = s.y + 30;
    const t = (y - top) / scene.beamLength;
    if (t < 0 || t > 1) continue;
    const half = (scene.beamTop + (scene.beamBottom - scene.beamTop) * t) / 2;
    if (Math.abs(x - s.x) <= half) return s;
  }
  return null;
}

/** The course's quoins (the snap's ten; a scene with no list of its own: three down each beam, types in rotation). */
export function beamQuoins(scene = BEAM_ME_DOWN) {
  if (scene.quoins?.length) {
    const seen = new Map();
    return scene.quoins.map((q) => {
      const k = (seen.get(q.saucer) || 0) + 1;
      seen.set(q.saucer, k);
      const benefit = Number.isFinite(Number(q.benefit)) && Number(q.benefit) > 0 ? Number(q.benefit) : scene.quoinBenefit;
      return { id: `b${q.saucer + 1}_${k}`, x: q.x, y: q.y, type: q.type, benefit };
    });
  }
  const out = [];
  scene.saucers.forEach((s, i) => {
    for (let k = 0; k < 3; k += 1) {
      const t = 0.3 + k * 0.28;
      out.push({
        id: `b${i + 1}_${k + 1}`,
        x: Math.round(s.x + (k - 1) * 0.18 * (scene.beamTop + (scene.beamBottom - scene.beamTop) * t)),
        y: Math.round(s.y + 30 + scene.beamLength * t),
        type: scene.quoinTypes[(i + k) % scene.quoinTypes.length],
        benefit: scene.quoinBenefit,
      });
    }
  });
  return out;
}

/** #987: whether feet on the landing stand in the Back to Top hollow. */
export function atBackToTop(scene, x, y, onGround = true) {
  const b = scene?.backToTop;
  return Boolean(b && onGround && Math.abs(y - b.y) <= 4 && x <= b.x + b.reach);
}

/** Movement multipliers inside / outside a beam (slow, floaty fall in the light; #1641 positive airDrag prevents runaway drift). */
export function beamPhysics(inBeam) {
  return inBeam
    ? { speed: 1.1, jump: 1, gravity: 0.1, vyMax: 0.22, airAccel: 1.2, airDrag: 1.2 }
    : { speed: 1.1, jump: 1, gravity: 0.8, vyMax: 0.85 };
}

export const SCENES = Object.freeze({ constellation: CONSTELLATION, beam_me_down: BEAM_ME_DOWN });

/** Saved slice: { done: { id: n }, returnTo, away? (G904) }. */
export function normalizeSceneSave(seed) {
  const out = { done: {}, returnTo: null };
  if (!seed || typeof seed !== 'object') return out;
  for (const [k, v] of Object.entries(seed.done || {})) if (SCENES[k] && Number(v) > 0) out.done[k] = Math.floor(Number(v));
  const r = seed.returnTo;
  if (r && typeof r.tsid === 'string' && !isPuzzleSceneTsid(r.tsid)) out.returnTo = { tsid: r.tsid, x: Number(r.x) || 0, y: Number(r.y) || 0 };
  const away = normalizeHeldScene(seed.away);
  if (away) out.away = away;
  return out;
}

/**
 * G904: a scene held while you are away at a party (groups/instance.js player_exited_location
 * 343-363 kept the instance): which scene, the spot, the quoins taken (Beam Me Down's skip the day's
 * limit, so they must not be paid twice), landed or solved, and the stars drawn so far.
 */
export function normalizeHeldScene(src) {
  if (!src || typeof src !== 'object' || !SCENES[src.id]) return null;
  const run = src.run && typeof src.run === 'object' ? src.run : null;
  return {
    id: src.id,
    x: Math.round(Number(src.x) || 0),
    y: Math.round(Number(src.y) || 0),
    taken: (Array.isArray(src.taken) ? src.taken : []).map(String).filter(Boolean).slice(0, 200),
    landed: src.landed === true,
    complete: src.complete === true,
    run: run ? {
      connected: (Array.isArray(run.connected) ? run.connected : []).map(Number).filter(Number.isInteger).slice(0, 200),
      misses: Math.max(0, Math.floor(Number(run.misses) || 0)),
      complete: run.complete === true,
    } : null,
  };
}
