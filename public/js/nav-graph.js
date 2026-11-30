/**
 * A walker's way across a street's floors: nodes along each platform, edges for walking along it,
 * jumping up or across to another, dropping off an end, and climbing ladders (moved here from
 * js/game-of-crowns.js, #836). Game of Crowns' stand-in players run it (features/crowns-feature.js)
 * and the Rube walks it to the player (features/rube-feature.js, js/rube-path.js), as Glitch's
 * npc_rube.js pathToPlayer did with the server's apiFindPath.
 * All in screen space; platforms are { x1, y1, x2, y2 }, ladders (walls) { x, yTop, yBot }.
 */


/** The stand-ins' own reach model (not the avatar's stepper, js/avatar-step.js); crowns-feature scales its jump. */
const NAV = Object.freeze({ runSpeed: 4.4, jumpVelocity: 9.6, gravity: 0.42, spacing: 90 });

function yAt(p, x) {
  const dx = p.x2 - p.x1;
  if (Math.abs(dx) < 1e-6) return Math.min(p.y1, p.y2);
  return p.y1 + ((x - p.x1) / dx) * (p.y2 - p.y1);
}

function outside(x, p) {
  return x < Math.min(p.x1, p.x2) - 8 || x > Math.max(p.x1, p.x2) + 8;
}

function jumpable(dx, rise, margin = 0.85, jumpScale = 1) {
  const g = NAV.gravity;
  const v = NAV.jumpVelocity * jumpScale;
  if (rise > ((v * v) / (2 * g)) * margin) return false;
  const disc = v * v - 2 * g * rise;
  if (disc < 0) return false;
  const frames = (v + Math.sqrt(disc)) / g;
  return Math.abs(dx) <= frames * NAV.runSpeed * margin;
}

/**
 * Nodes every ~90 px along each walkable platform; edges for walking along a
 * platform, jumping up or across to another, and dropping off an end.
 * Climb walls add vertical edges.
 */
export function buildNavGraph(platforms = [], walls = [], opts = {}) {
  const js = opts.jumpScale || 1;
  const nodes = [];
  const byPlatform = [];
  platforms.forEach((p, pi) => {
    const len = Math.abs(p.x2 - p.x1);
    if (len < 24) {
      byPlatform.push([]);
      return;
    }
    const ids = [];
    const count = Math.max(1, Math.round(len / NAV.spacing));
    for (let i = 0; i <= count; i += 1) {
      const x = Math.min(p.x1, p.x2) + 10 + ((len - 20) * i) / count;
      ids.push(nodes.length);
      nodes.push({ id: nodes.length, x: Math.round(x), y: Math.round(yAt(p, x)), platform: pi, end: i === 0 ? -1 : i === count ? 1 : 0 });
    }
    byPlatform.push(ids);
  });
  const edges = nodes.map(() => []);
  const link = (a, b, mode, cost) => edges[a].push({ to: b, mode, cost });
  for (const ids of byPlatform) {
    for (let i = 1; i < ids.length; i += 1) {
      const a = nodes[ids[i - 1]];
      const b = nodes[ids[i]];
      const cost = Math.hypot(b.x - a.x, b.y - a.y) / NAV.runSpeed;
      link(a.id, b.id, 'walk', cost);
      link(b.id, a.id, 'walk', cost);
    }
  }
  for (const a of nodes) {
    for (const b of nodes) {
      if (a.platform === b.platform) continue;
      const dx = b.x - a.x;
      const rise = a.y - b.y;
      if (Math.abs(dx) > 240) continue;
      if (rise > 0) {
        if (jumpable(dx, rise, 0.85, js)) link(a.id, b.id, 'jump', 18 + Math.abs(dx) / NAV.runSpeed + rise / 6);
      } else if (rise < -8) {
        // Run off a ledge end outward, or jump and land lower down.
        const fallFrames = Math.sqrt((2 * -rise) / NAV.gravity);
        if (a.end !== 0 && Math.sign(dx) === a.end && Math.abs(dx) >= 16 && Math.abs(dx) <= 20 + fallFrames * NAV.runSpeed * 0.8) {
          link(a.id, b.id, 'drop', 12 + Math.abs(dx) / NAV.runSpeed + Math.sqrt(-rise));
        } else if (Math.abs(dx) > 30 && outside(b.x, platforms[a.platform]) && jumpable(dx, rise, 0.85, js)) {
          // A jump down must clear the take-off ledge (one-way from above).
          link(a.id, b.id, 'jump', 20 + Math.abs(dx) / NAV.runSpeed + Math.sqrt(-rise));
        }
      } else if (Math.abs(dx) > 30 && jumpable(dx, 0, 0.85, js)) {
        link(a.id, b.id, 'jump', 18 + Math.abs(dx) / NAV.runSpeed);
      }
    }
  }
  // Ladders: rungs every ~80 px; step on from a ledge, climb, or jump off
  // sideways at any rung (game.js stopClimb jump-off) onto a ledge in reach.
  const ground = nodes.slice();
  for (const w of walls) {
    const rungs = [];
    const count = Math.max(1, Math.round((w.yBot - w.yTop) / 80));
    for (let i = 0; i <= count; i += 1) {
      const y = Math.round(w.yBot - ((w.yBot - w.yTop) * i) / count);
      const id = nodes.length;
      nodes.push({ id, x: Math.round(w.x), y, platform: -1, end: 0, wall: w.id || true });
      edges.push([]);
      rungs.push(id);
    }
    for (let i = 1; i < rungs.length; i += 1) {
      const cost = (nodes[rungs[i - 1]].y - nodes[rungs[i]].y) / 2.35;
      link(rungs[i - 1], rungs[i], 'climb', cost);
      link(rungs[i], rungs[i - 1], 'climb', cost);
    }
    for (const r of rungs) {
      const rung = nodes[r];
      for (const n of ground) {
        const dx = n.x - rung.x;
        const dy = n.y - rung.y;
        if (Math.abs(dx) < 70 && Math.abs(dy) < 34) {
          link(n.id, r, 'climb', 6 + Math.abs(dx) / NAV.runSpeed);
          link(r, n.id, 'climb', 6 + Math.abs(dx) / NAV.runSpeed);
        } else if (Math.abs(dx) >= 24 && Math.abs(dx) <= 240 && jumpable(dx, -dy, 0.85, js)) {
          link(r, n.id, 'jump', 20 + Math.abs(dx) / NAV.runSpeed);
        }
      }
    }
  }
  return { nodes, edges };
}

export function nearestNavNode(graph, x, y, filter = null) {
  let best = null;
  let bestD = Infinity;
  for (const n of graph.nodes) {
    if (filter && !filter(n)) continue;
    const d = Math.hypot(n.x - x, (n.y - y) * 1.6);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

function dijkstra(graph, from) {
  const dist = new Map([[from.id, 0]]);
  const prev = new Map();
  const open = new Set([from.id]);
  const done = new Set();
  while (open.size) {
    let cur = null;
    let curD = Infinity;
    for (const id of open) {
      const d = dist.get(id);
      if (d < curD) {
        curD = d;
        cur = id;
      }
    }
    open.delete(cur);
    done.add(cur);
    for (const edge of graph.edges[cur]) {
      if (done.has(edge.to)) continue;
      const nd = curD + edge.cost;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { id: cur, mode: edge.mode });
        open.add(edge.to);
      }
    }
  }
  return { dist, prev };
}

function rebuild(graph, from, toId, prev) {
  const out = [];
  let id = toId;
  while (id !== from.id) {
    const step = prev.get(id);
    const n = graph.nodes[id];
    out.unshift({ x: n.x, y: n.y, mode: step.mode });
    id = step.id;
  }
  out.unshift({ x: from.x, y: from.y, mode: 'start' });
  return out;
}

/** Dijkstra over the nav graph: [{ x, y, mode }] from `from` to `to`. */
export function findNavPath(graph, from, to) {
  if (!graph || !from || !to) return [];
  const { dist, prev } = dijkstra(graph, from);
  return dist.has(to.id) ? rebuild(graph, from, to.id, prev) : [];
}

/**
 * Path to the reachable node closest to (x, y): one-way drops can strand a
 * chaser below its quarry, so it closes in as far as the arena allows.
 */
export function findNavPathToward(graph, from, x, y) {
  if (!graph || !from) return [];
  const { dist, prev } = dijkstra(graph, from);
  let best = null;
  let bestD = Infinity;
  for (const id of dist.keys()) {
    const n = graph.nodes[id];
    const d = Math.hypot(n.x - x, (n.y - y) * 1.6);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best == null || best === from.id ? [] : rebuild(graph, from, best, prev);
}


/**
 * A jump as far as the avatar's: the graph's own 9.6 / 0.42 model peaks at 145 px with this scale
 * (123 px with its 0.85 margin), about the player's 142 (crowns-feature RIVAL_JUMP_SCALE).
 */
export const NAV_AVATAR_JUMP_SCALE = 1.15;

/**
 * How long a walker takes over one path step (ms), A to B, at `walk` px per 60 Hz frame (a jump
 * flies at `jump`, a ladder climbs at 2.2, a drop falls by the graph's gravity), as the Crowns
 * stand-ins move (crowns-feature stepActor).
 */
export function navStepMs(a, b, { walk = 3.7, jump = walk } = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (b.mode === 'climb') return Math.max(120, (Math.hypot(dx, dy) / 2.2) * (1000 / 60));
  if (b.mode === 'jump') return Math.max(420, (Math.abs(dx) / jump) * (1000 / 60));
  if (b.mode === 'drop') return Math.max(260, Math.sqrt((2 * Math.max(0, dy)) / NAV.gravity) * (1000 / 60));
  return Math.max(30, (Math.hypot(dx, dy) / walk) * (1000 / 60));
}

/** Where a walker is `u` (0..1) of the way from A to B: a straight line, arced up over a jump. */
export function navStepPoint(a, b, u) {
  const t = Math.max(0, Math.min(1, u));
  const x = a.x + (b.x - a.x) * t;
  let y = a.y + (b.y - a.y) * t;
  if (b.mode === 'jump') y -= Math.max(30, a.y - b.y + 40) * 4 * t * (1 - t);
  return { x, y };
}

/**
 * Every node the walker can start from and still get to `to` (a Set of node ids, `to` included):
 * the graph walked backwards. Drops are one way, so a floor below the player may have no way up.
 */
export function navReachableTo(graph, to) {
  const out = new Set();
  if (!graph || !to) return out;
  if (!graph.reverse) {
    graph.reverse = graph.nodes.map(() => []);
    graph.edges.forEach((list, from) => {
      for (const e of list) graph.reverse[e.to].push(from);
    });
  }
  const queue = [to.id];
  out.add(to.id);
  while (queue.length) {
    const id = queue.pop();
    for (const from of graph.reverse[id]) {
      if (out.has(from)) continue;
      out.add(from);
      queue.push(from);
    }
  }
  return out;
}
