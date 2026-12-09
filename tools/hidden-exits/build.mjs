#!/usr/bin/env node
/**
 * #973: the streets whose exits are hidden. Glitch drew no post for a signpost marked
 * `<int id="invisible">1</int>` in the location XML (tinyspeck/glitch-locations G*.xml, CC0); the
 * remake's import kept the post, and on the gut streets it stands behind the front wall, the avatar
 * with it, so the way out can't be seen. This lists every imported street's invisible post that a
 * deco on a layer in front of the avatar (z > 0) covers, at the post's foot or 100 px up its pole
 * (a deco's x is its middle, y its bottom edge, r its turn about that point), for the hint chip
 * game.js shows there (js/hidden-exits.js).
 *
 * #997: the chip shows only where Enter reaches the post (game.js signpostNear(.., 140, feet)), so
 * a covered post is listed only when the feet reach it from a floor. One no floor reaches (Duodenal
 * Browns' Shim Shiri post stands 76 px under the heart's floor) needs another way out: a buried post
 * is a hole to drop into (avatar-step.js), or the street's own end box teleports there
 * (assets/content/puzzle-triggers.json, should_tp_top/should_tp_bottom). A post with neither stops
 * the build, and --check fails on a listed post no floor reaches.
 *
 *   node tools/hidden-exits/build.mjs           write public/js/hidden-exits.js
 *   node tools/hidden-exits/build.mjs --check   exit 1 when it is stale or lists a post out of reach
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isBuriedSignpost, isStandable, platformsScreen, signpostNear, streetWidth } from '../../public/js/street-model.js?v=b305b14d';
import { walkUpSignpostStreet } from '../../public/js/ladder-top-signposts.js?v=9db58ded';
import { STREET_END_FEET } from '../../public/js/avatar-step.js?v=c5731e93';

const root = join(import.meta.dirname, '..', '..');
const xmlRoot = join(root, '..', 'streets', 'mnt', 'stos', 'location_data');
const streetsDir = join(root, 'public', 'assets', 'streets');
const puzzlePath = join(root, 'public', 'assets', 'content', 'puzzle-triggers.json');
const out = join(root, 'public', 'js', 'hidden-exits.js');

/** game.js: Enter takes the post signpostNear finds within 140 px of the feet. */
export const POST_REACH = 140;
const gTsid = (t) => (String(t || '').startsWith('L') ? `G${String(t).slice(1)}` : String(t || ''));

/**
 * Streets left out on purpose. Shim Shiri (GA9BT2I0ILD340S): its five tube posts sit under the
 * dinosaurs' tails, and the way in is the light-beam puzzle (puzzles-feature); a chip would give it
 * away. Austin 2026-12-04 (#973): leave Shim Shiri out.
 */
export const EXCLUDED = Object.freeze({ GA9BT2I0ILD340S: 'Shim Shiri: keeps its light-beam puzzle hidden' });

/** The signpost ids a location XML marks invisible. */
export function invisiblePosts(xml) {
  const start = xml.indexOf('<object id="signposts">');
  if (start < 0) return [];
  // Each post's text runs to the next post's start; the last one's to the block's end (its depth).
  const ids = [];
  const heads = [...xml.slice(start).matchAll(/<object id="(signpost_\d+)">/g)].map((m) => ({ id: m[1], at: start + m.index }));
  heads.forEach((h, i) => {
    let end = i + 1 < heads.length ? heads[i + 1].at : -1;
    if (end < 0) {
      // The last post: to the </object> that closes it (count nesting from its head).
      let depth = 0;
      const tag = /<(\/?)object\b[^>]*?(\/?)>/g;
      tag.lastIndex = h.at;
      for (let m = tag.exec(xml); m; m = tag.exec(xml)) {
        if (m[2]) continue;
        depth += m[1] ? -1 : 1;
        if (depth === 0) { end = tag.lastIndex; break; }
      }
    }
    if (/<int id="invisible">1<\/int>/.test(xml.slice(h.at, end < 0 ? undefined : end))) ids.push(h.id);
  });
  return ids;
}

/** Whether layer point (px, py) is inside a deco (middle-bottom anchored, turned r degrees about it). */
function inside(px, py, d) {
  const a = (-(Number(d.r) || 0) * Math.PI) / 180;
  const dx = px - d.x;
  const dy = py - d.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return lx >= -d.w / 2 && lx <= d.w / 2 && ly >= -d.h && ly <= 0;
}

/** The invisible posts of one street that a front deco covers. */
export function coveredPosts(street, ids) {
  const b = street.bounds;
  const W = b.r - b.l;
  const H = b.b - b.t;
  return (street.signposts || []).filter((s) => ids.includes(s.id)).filter((s) => (street.layers || []).some((L) => {
    if (!(Number(L.z) > 0)) return false;
    const sx = (Number(L.w) || W) / W;
    const sy = (Number(L.h) || H) / H;
    return [0, -100].some((up) => (L.decos || []).some((d) => inside((s.x - b.l) * sx, (s.y + up - b.t) * sy, d)));
  })).map((s) => s.id);
}

/**
 * The posts of `ids` Enter reaches from some floor: the feet walked along every standable line in
 * 4 px steps (never nearer the street's ends than STREET_END_FEET), asking what game.js asks.
 */
export function reachablePosts(street, ids) {
  const near = walkUpSignpostStreet(street);
  const lo = STREET_END_FEET;
  const hi = streetWidth(street) - STREET_END_FEET;
  const found = new Set();
  for (const p of platformsScreen(street).filter(isStandable)) {
    const x0 = Math.max(lo, Math.min(p.x1, p.x2));
    const x1 = Math.min(hi, Math.max(p.x1, p.x2));
    for (let x = x0; x <= x1; x += 4) {
      const y = p.x2 === p.x1 ? Math.min(p.y1, p.y2) : p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
      const id = signpostNear(near, x, POST_REACH, y)?.signpost?.id;
      if (id && ids.includes(id)) found.add(id);
    }
    if (ids.every((id) => found.has(id))) break;
  }
  return ids.filter((id) => found.has(id));
}

/** Street tsid -> { destination G tsid: box id } for the end boxes that teleport there (puzzle-triggers.json). */
export function endBoxes(puzzles, street) {
  const def = puzzles?.streets?.[street.tsid];
  if (!def) return {};
  const events = { ...(street.events || {}), ...(def.events || {}) };
  const dests = (name, depth = 0) => {
    const outTo = [];
    for (const act of events[name] || []) {
      if (act.type === 'event' && depth < 4) outTo.push(...dests(act.event, depth + 1));
      const steps = act.code?.type === 'steps' ? act.code.steps : act.code ? [act.code] : [];
      for (const s of steps) if (s?.type === 'teleport') outTo.push(gTsid(s.street || s.tsid));
    }
    return outTo;
  };
  const boxes = {};
  for (const t of def.triggers || []) {
    if (t.verb) continue;
    for (const name of t.onEnter || []) for (const to of dests(name)) boxes[to] ||= t.id;
  }
  return boxes;
}

/** How a covered post no floor reaches is left: 'box <id>', 'hole', or null (no way out). */
export function otherWayOut(street, post, boxes) {
  for (const c of post.connects || []) if (boxes[gTsid(c.tsid)]) return `box ${boxes[gTsid(c.tsid)]}`;
  return isBuriedSignpost(street, post) ? 'hole' : null;
}

export function build() {
  const rows = {};
  const left = [];
  const errors = [];
  const puzzles = JSON.parse(readFileSync(puzzlePath, 'utf8'));
  for (const file of readdirSync(xmlRoot).filter((f) => /^G.*\.xml$/.test(f)).sort()) {
    const xml = readFileSync(join(xmlRoot, file), 'utf8');
    if (!xml.includes('<int id="invisible">1</int>')) continue;
    const tsid = file.slice(0, -4);
    if (EXCLUDED[tsid]) continue;
    const json = join(streetsDir, `${tsid}.json`);
    if (!existsSync(json)) continue;
    const street = JSON.parse(readFileSync(json, 'utf8'));
    const covered = coveredPosts(street, invisiblePosts(xml));
    if (!covered.length) continue;
    const reached = reachablePosts(street, covered);
    const boxes = endBoxes(puzzles, street);
    for (const id of covered.filter((c) => !reached.includes(c))) {
      const post = street.signposts.find((s) => s.id === id);
      const to = (post.connects || []).map((c) => c.label || c.tsid).join(', ');
      const way = otherWayOut(street, post, boxes);
      if (way) left.push(`${street.label} ${id} (${to}): no floor reaches it; ${way === 'hole' ? 'a hole to drop into' : `its end ${way}`}`);
      else errors.push(`${street.label} (${tsid}) ${id} to ${to}: no floor reaches it and no end box or hole leads there`);
    }
    if (reached.length) rows[tsid] = { label: street.label, posts: reached };
  }
  if (errors.length) throw new Error(`hidden exits out of reach:\n  ${errors.join('\n  ')}`);
  const lines = Object.entries(rows).map(([t, r]) => `  ${t}: Object.freeze(${JSON.stringify(r.posts)}), // ${r.label}`);
  return `// GENERATED by tools/hidden-exits/build.mjs (#973, #997): don't edit by hand.
// Signposts Glitch drew no post for (location XML invisible 1) that a deco in front of the avatar
// covers and Enter reaches from a floor: there game.js shows a hint chip naming the way out.
// Left out, no floor reaching them:
${left.map((l) => `//   ${l}`).join('\n')}
export const HIDDEN_EXITS = Object.freeze({
${lines.join('\n')}
});

/** Whether a street's signpost is a hidden exit. */
export function isHiddenExit(tsid, signpostId) {
  return Boolean(HIDDEN_EXITS[String(tsid || '')]?.includes(signpostId));
}
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(xmlRoot)) {
    console.error(`no location XML at ${xmlRoot}`);
    process.exit(2);
  }
  let text;
  try {
    text = build();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  if (process.argv.includes('--check')) {
    // #997: a listed post the feet cannot reach shows no chip; say so before staleness.
    const { HIDDEN_EXITS } = await import(`${out}?check=${Date.now()}`);
    const far = [];
    for (const [tsid, ids] of Object.entries(HIDDEN_EXITS)) {
      const json = join(streetsDir, `${tsid}.json`);
      if (!existsSync(json)) continue;
      const street = JSON.parse(readFileSync(json, 'utf8'));
      for (const id of ids) if (!reachablePosts(street, [id]).length) far.push(`${street.label} ${id}`);
    }
    if (far.length) {
      console.error(`public/js/hidden-exits.js lists posts no floor reaches: ${far.join(', ')}`);
      process.exit(1);
    }
    const now = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (now !== text) {
      console.error('public/js/hidden-exits.js is stale: run node tools/hidden-exits/build.mjs');
      process.exit(1);
    }
    console.log('hidden exits are current');
  } else {
    writeFileSync(out, text);
    console.log(`wrote ${out}`);
  }
}
