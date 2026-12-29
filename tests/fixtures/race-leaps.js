/**
 * A measured race course's leaps, run with the game's own step (js/avatar-step.js) at the course's own run and gravity:
 * a plain jump, no Triple Jump.
 */
import { JUMP_SPEED, NORMAL_BUFF, OFF_LADDER_RATIO, WALK_MAX, avatarGround, stepAvatar, steerBody } from '../../public/js/avatar-step.js?v=a8bbd053';

const yAt = (p, x) => p.y1 + ((x - p.x1) / Math.max(1, p.x2 - p.x1)) * (p.y2 - p.y1);
const nameOf = (p) => (p.floor ? 'floor' : p.line);

function sim(course) {
  const buff = { ...NORMAL_BUFF, speed: course.speed, gravity: course.gravity };
  const ground = (x, y, vy) => avatarGround(course.platforms, x, y, vy, { fallback: course.height });
  const ctx = { buff, platforms: course.platforms, worldW: course.width, worldH: course.height, ground };
  const under = (x, y) => course.platforms.filter((p) => x >= p.x1 - 8 && x <= p.x2 + 8 && Math.abs(yAt(p, Math.max(p.x1, Math.min(p.x2, x))) - y) < 4).map(nameOf);
  /** From x, y at vx, vy: `dir` held for `hold` frames, then let go. The lines the feet come down on. */
  const fly = (x, y, vx, vy, dir, hold) => {
    const b = { x, y, vx, vy, onGround: false, accelPerc: 0.1, steerDir: Math.sign(vx) };
    for (let f = 0; f < 400; f += 1) {
      steerBody(b, f < hold ? dir : 0, buff, 1);
      stepAvatar(b, ctx);
      if (b.onGround) return under(b.x, b.y);
    }
    return [];
  };
  return { fly, under, run: WALK_MAX * course.speed };
}

/** Where a racer on `line` can take off, every `step` px, and the speeds it can have there (a standing start, or a run up of 50 px). */
function takeOffs(course, line, dir, run, step = 4) {
  const segs = course.platforms.filter((p) => nameOf(p) === line);
  const on = (x) => segs.find((p) => x >= p.x1 && x <= p.x2);
  const out = [];
  for (let x = Math.max(24, Math.min(...segs.map((p) => p.x1))); x <= Math.min(course.width - 24, Math.max(...segs.map((p) => p.x2))); x += step) {
    const p = on(x);
    if (p) out.push({ x, y: yAt(p, x), speeds: on(x - dir * 50) ? [0, dir * run] : [0] });
  }
  return out;
}

/** How many px of the ledge a leap from node `a` to node `b` can be taken from. */
export function leapWindow(course, a, b) {
  const { fly, under, run } = sim(course);
  const dir = Math.sign(b.x - a.x) || 1;
  const from = under(a.x, a.y)[0];
  const to = under(b.x, b.y);
  const good = takeOffs(course, from, dir, run, 8).filter(({ x, y, speeds }) => Math.abs(x - a.x) <= 260
    && speeds.some((vx) => { for (let h = 0; h <= 130; h += 10) if (fly(x, y, vx, JUMP_SPEED, dir, h).some((n) => to.includes(n))) return true; return false; }));
  return good.length * 8;
}

/** Every line from which `goal` can be reached by jumps, walking off, and climbs; `stuck` are the rest. */
export function linesThatCanFinish(course, goal) {
  const { fly, under, run } = sim(course);
  const names = [...new Set(course.platforms.filter((p) => !p.hazard).map(nameOf))];
  const next = new Map(names.map((n) => [n, new Set()]));
  for (const n of names) {
    for (const dir of [-1, 1]) {
      const spots = takeOffs(course, n, dir, run, 24);
      for (const { x, y, speeds } of [...spots, ...takeOffs(course, n, dir, run, 4).slice(-3), ...takeOffs(course, n, dir, run, 4).slice(0, 3)]) {
        for (const vx of speeds) for (const h of [0, 12, 24, 40, 60, 130]) for (const to of fly(x, y, vx, JUMP_SPEED, dir, h)) next.get(n).add(to);
      }
    }
    for (const w of course.walls) {
      if (!under(w.x, w.yBot).includes(n)) continue;
      for (const to of under(w.x, w.yTop)) next.get(n).add(to);
      for (const dir of [-1, 1]) for (const to of fly(w.x, w.yTop, dir * run * OFF_LADDER_RATIO, JUMP_SPEED / 10, dir, 130)) next.get(n).add(to);
    }
  }
  const can = new Set([goal]);
  for (let grew = true; grew;) {
    grew = false;
    for (const n of names) if (!can.has(n) && [...next.get(n)].some((t) => can.has(t))) { can.add(n); grew = true; }
  }
  return { stuck: names.filter((n) => !can.has(n)), next };
}
