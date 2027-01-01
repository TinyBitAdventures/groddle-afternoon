/**
 * A racer who runs a measured course by its keys: Left or Right held, jumps at the stops the route jumps from, Up on a
 * ladder. Every frame is the game's own step (js/avatar-step.js), at the course's speed and gravity, with its rock faces.
 */
import { JUMP_SPEED, NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=256ba8e8';

/** In the air: which way to hold so that the feet are over the stop when they are down at its height. */
function steer(b, to, gap, gravity) {
  const g = (1190 / 3600) * gravity;
  const frames = Math.max(1, (-b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * g * Math.max(0, to.y - b.y)))) / g);
  const off = gap / frames - b.vx;
  return Math.abs(off) < 0.3 ? 0 : Math.sign(off);
}

/** Runs `route` from the feet at `from`: { done, stop (the route index it got to), at, seconds }. */
export function racerRun(course, from, route) {
  const buff = { ...NORMAL_BUFF, speed: course.speed ?? 1, gravity: course.gravity ?? 1 };
  const ctx = {
    buff,
    platforms: course.platforms,
    barriers: (course.barriers || []).map((b) => ({ x: b.x, yTop: b.y, yBot: b.y + b.h, fromLeft: b.pc_perm !== 1, fromRight: b.pc_perm !== -1 })),
    worldW: course.width,
    worldH: course.height,
    ground: (x, y, vy) => avatarGround(course.platforms, x, y, vy, { fallback: course.height }),
  };
  const run = WALK_MAX * buff.speed;
  const b = { x: from.x, y: from.y, vx: 0, vy: 0, onGround: true, accelPerc: 0, steerDir: 0 };
  let frames = 0;
  let ladder = false;
  const step = (dir) => { steerBody(b, dir, buff, 1); stepAvatar(b, ctx); frames += 1; };
  const end = (stop, done = false) => ({ done, stop, at: { x: Math.round(b.x), y: Math.round(b.y) }, seconds: Math.round(frames / 6) / 10 });
  for (let i = 1; i < route.length; i += 1) {
    const to = route[i];
    const next = route[i + 1];
    if (to.mode === 'climb') {
      if (Math.abs(b.x - to.x) > 28) return end(i);
      Object.assign(b, { x: to.x, vx: 0, vy: 0, onGround: false });
      frames += Math.max(0, b.y - to.y) / run;
      b.y = to.y;
      ladder = true;
      continue;
    }
    const way = Math.sign(to.x - b.x) || 1;
    if (to.mode === 'jump') {
      if (!ladder && !b.onGround) return end(i);
      b.vy = ladder ? JUMP_SPEED / 10 : JUMP_SPEED;
      if (ladder) b.vx = way * run * (300 / 335);
      b.onGround = false;
      ladder = false;
    }
    let left = 600;
    for (; left > 0; left -= 1) {
      const gap = to.x - b.x;
      const air = !b.onGround;
      // On the ground a stop is passed at a run; in the air the racer steers to come down on it.
      if (!air && gap * way <= run / 2 && (to.mode === 'walk' || Math.abs(b.y - to.y) < 40)) break;
      step(air ? steer(b, to, gap, buff.gravity) : Math.sign(gap));
    }
    // Come down on the line the stop is on, or the leap fell short.
    if (left <= 0 || Math.abs(b.y - to.y) > 45) return end(i);
    if (!next) return end(i, true);
    // The stops of the walk that the leap already took them over.
    while (to.mode !== 'walk' && route[i + 1]?.mode === 'walk' && route[i + 2] && (route[i + 1].x - b.x) * way <= 0 && Math.sign(route[i + 1].x - to.x) === way) i += 1;
  }
  return end(route.length - 1, true);
}
