/**
 * A race course from a measured picture (tools/room-pieces/readme.md): the art is a layout (js/measured-room.js) and the
 * ground is read off it, so nothing here draws. Everything is in the picture's px, y down, y the walking surface.
 *
 *   {
 *     id, layout, gravity (1: Glitch's own 1190 px/s2 and its 142 px jump; .6 floaty), speed, rivalPace, source, theme (its loading card colours, race-render.js RACE_THEME_LOADING),
 *     gate: 'rock' | 'arbito'                the finish posts it has (race-render.js FINISH_GATES; by its theme when left out)
 *     lines:   { name: [[x, y], ..] }        walk lines, left to right; a line may slope
 *     moving:  { name: { axis, amp, speed, phase, art: 'deco id' } }   a line that moves, and the piece that moves with it
 *     comes:   { name: { anim, from, to } }  a line that is there only while its animated piece shows (frames of its own loop)
 *     walls:   [{ x, yTop, yBot }]           what can be climbed
 *     barriers: [{ x, yTop, yBot }]          rock nobody walks into
 *     spawn:   { player: [x, y], rival: [x, y] }
 *     route:   [[x, y, mode], ..]            how the stand in racer goes: start, walk, jump, climb, fall
 *     rivalRoute                             its own, on a course with two ways up
 *     checkpoints: [[x, y], ..] (rivalCheckpoints: slot 1's own, when the course is not a mirror of itself), finish: [x, y], quoins: [{ x, y, type, at, giantId? }]
 *     floor:   { y, kind }                   only where the picture has one under everything (ground, lava, void, pit)
 *   }
 */
/** Everybody ran at 335 px/s when the courses were cut (GSJS config_base.js physics normal vx_max); the remake's walk is 264. */
export const GLITCH_RUN = 335 / 264;

let nextId = 0;

const at = ([x, y]) => ({ x: Math.round(x), y: Math.round(y) });
const node = ([x, y, mode = 'walk']) => ({ ...at([x, y]), mode });

/** The course as race-courses.js builds one. */
export function measuredCourse(def) {
  const [width, height] = def.layout.size;
  const platforms = [];
  for (const [name, pts] of Object.entries(def.lines)) {
    pts.slice(1).forEach(([x2, y2], i) => {
      const [x1, y1] = pts[i];
      platforms.push({ id: `m${(nextId += 1)}_${name}`, x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), style: 'measured', line: name, ...(def.moving?.[name] ? { moving: { ...def.moving[name] } } : {}), ...(def.comes?.[name] ? { comes: { ...def.comes[name] } } : {}) });
      const p = platforms.at(-1);
      if (p.moving || p.comes) p.home = Object.freeze({ x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 }); // a course is kept between races
    });
  }
  if (def.floor) platforms.push({ id: `m${(nextId += 1)}_floor`, x1: 0, y1: def.floor.y, x2: width, y2: def.floor.y, style: 'measured', floor: true, hazard: def.floor.kind !== 'ground' });
  return Object.freeze({
    id: def.id,
    kind: def.kind,
    layout: def.layout,
    width,
    height,
    theme: def.theme,
    gate: def.gate,
    rivalPace: def.rivalPace ?? 0.72,
    source: def.source,
    ...(def.floor ? { floor: def.floor } : { floor: { y: height, kind: 'ground' } }),
    gravity: def.gravity ?? 1,
    speed: def.speed ?? 1, // GLITCH_RUN: leaps cut for Glitch's 335 px/s
    platforms,
    walls: (def.walls || []).map((w) => ({ id: `mw${(nextId += 1)}`, x: Math.round(w.x), yTop: Math.round(w.yTop), yBot: Math.round(w.yBot), style: 'measured' })),
    barriers: (def.barriers || []).map((b, i) => ({ id: `mb_${i}`, x: Math.round(b.x), y: Math.round(b.yTop), h: Math.round(b.yBot - b.yTop), pc_perm: null })),
    route: def.route.map(node),
    rivalRoute: def.rivalRoute ? def.rivalRoute.map(node) : null,
    checkpoints: (def.checkpoints || []).map((p, index) => ({ index, ...at(p) })),
    rivalCheckpoints: def.rivalCheckpoints ? def.rivalCheckpoints.map((p, index) => ({ index, ...at(p) })) : null,
    finish: at(def.finish),
    spawn: { player: at(def.spawn.player), rival: at(def.spawn.rival) },
    decor: [],
    props: [],
    quoins: (def.quoins || []).map((q) => ({ at: 0, ...q })),
  });
}
