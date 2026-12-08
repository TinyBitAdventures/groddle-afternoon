/**
 * I390 (report #1087, Austin 2026-12-08): online, "I'm stuck" (the Menu's row) and /stuck also tell the team where
 * the player got stuck, quietly and with no extra step. Before the move, the game takes what it knows here: the
 * street and the exact place, a small picture of the street (as a report's picture, other players' Glitches, their
 * name plates and every speech bubble left out), the build and screen (a report's context, js/features/
 * bug-report-feature.js reportContext), the gravity and the street's event physics in force, the last positions
 * and speeds (the trail, sampled while playing), and the line under the feet. After the move it is sent to the
 * site (groddle-afternoon-site src/StuckPresses.php, POST groddle/v1/stuck): no ticket, one row the console's
 * Stuck tab gathers by street and spot. The player sees one line, STUCK_TEXT.noted, when the site kept it;
 * otherwise the move's usual line. Solo (no account) sends nothing and keeps today's lines.
 *
 * At most STUCK_REPORT.perDay presses a character in any 24 hours are sent (the site refuses more with 429); the
 * times sent are kept in localStorage per character (stuckSentKey). Nothing about chat, IMs or other players is
 * sent; the player's id and name come from the session on the site, shown only to administrators.
 */

import { platformYAt } from './street-model.js?v=b305b14d';

/** The limits: presses sent a day, the trail's length and spacing, how long the line waits for the site. */
export const STUCK_REPORT = Object.freeze({
  perDay: 10,
  dayMs: 24 * 60 * 60 * 1000,
  trailMax: 8,
  trailEveryMs: 250,
  sendTimeoutMs: 4000,
  /** How far below the feet a line counts as the one under them (px). */
  underReach: 600,
});

/** The press's picture: small, a JPEG within the site's report picture checks (src/ReportPicture.php). */
export const STUCK_PICTURE = Object.freeze({
  maxWidth: 640,
  maxHeight: 640,
  widths: Object.freeze([640, 480]),
  qualities: Object.freeze([0.7, 0.6, 0.5]),
  maxBytes: 98304,
  type: 'image/jpeg',
});

const r2 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/** PURE: the trail with one more sample of the player (newest last, at most `max`); the same list, changed. */
export function trailPush(trail, player, at, max = STUCK_REPORT.trailMax) {
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.y)) return trail;
  trail.push({ at, x: player.x, y: player.y, vx: Number(player.vx) || 0, vy: Number(player.vy) || 0, g: player.onGround !== false });
  if (trail.length > max) trail.splice(0, trail.length - max);
  return trail;
}

/** PURE: the trail as sent: each sample's time in ms before `now` (negative), numbers to two places. */
export function trailOut(trail, now) {
  return (Array.isArray(trail) ? trail : []).map((s) => ({ t: Math.round(s.at - now), x: r2(s.x), y: r2(s.y), vx: r2(s.vx), vy: r2(s.vy), g: s.g === true }));
}

/**
 * PURE: the line under the feet: of the street's lines (screen space, street-model platformsScreen rows) that run
 * under x, the nearest at or below y (within 2 px above, the floor's slack) and within `reach`, as { id, y, dy, perm }
 * (perm: the line's pcPerm, -1 a floor you jump up through, 1 an underside, 0 soft, null hard both ways); null for none.
 */
export function underFeet(platforms, x, y, reach = STUCK_REPORT.underReach) {
  if (!Array.isArray(platforms) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  let best = null;
  for (const p of platforms) {
    const at = platformYAt(p, x, 0);
    if (at == null) continue;
    const dy = at - y;
    if (dy < -2 || dy > reach) continue;
    if (!best || dy < best.dy) best = { id: String(p.id || ''), y: r2(at), dy: r2(dy), perm: p.pcPerm === undefined ? -1 : p.pcPerm };
  }
  return best;
}

/**
 * PURE: the body POST groddle/v1/stuck takes: { plan, context, stuck, picture? }. `context` is a report's
 * (reportContext); `stuck` what the game knew of the avatar. Never chat, IMs or other players.
 */
export function stuckPayload({ plan, context = {}, player = {}, gravity = 1, physics = [], questRoom = '', trail = [], under = null, picture = null, now = 0 }) {
  const stuck = {
    x: r2(player.x),
    y: r2(player.y),
    vx: r2(Number(player.vx) || 0),
    vy: r2(Number(player.vy) || 0),
    onGround: player.onGround !== false,
    gravity: r2(gravity) ?? 1,
    physics: (Array.isArray(physics) ? physics : []).map(String).slice(0, 8),
    under: under || null,
    trail: trailOut(trail, now),
  };
  if (questRoom) stuck.questRoom = String(questRoom).slice(0, 40);
  return { plan: String(plan || ''), context, stuck, ...(picture?.url ? { picture: picture.url } : {}) };
}

/** The localStorage key for one character's sent presses. */
export function stuckSentKey(playerId) {
  return `groddle.stuckNoted.${String(playerId ?? 'me')}`;
}

/**
 * PURE: whether one more press may be sent at `now`: { ok, sent } with `sent` the times in the last day only
 * (oldest first). At most `perDay` in any 24 hours.
 */
export function allowStuckSend(sent, now, perDay = STUCK_REPORT.perDay, dayMs = STUCK_REPORT.dayMs) {
  const kept = (Array.isArray(sent) ? sent : []).map(Number).filter((t) => Number.isFinite(t) && t > now - dayMs && t <= now).sort((a, b) => a - b);
  return { ok: kept.length < perDay, sent: kept };
}

/** The times sent, from storage ([] when none or unreadable). */
export function readSent(storage, key) {
  try {
    const v = JSON.parse(storage?.getItem?.(key) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeSent(storage, key, sent) {
  try { storage?.setItem?.(key, JSON.stringify(sent)); } catch { /* a private window: the site still limits */ }
}

/**
 * The picture with other players and chat left out: their Glitches (realtime-feature remoteAvatars) and every
 * speech bubble (game.js fxLayer, `_speechFx`) are hidden while `capture` draws, then shown again. Nothing is
 * drawn to the screen between, so the player never sees them go.
 */
export function privatePicture(engine, capture) {
  const hidden = [];
  const hide = (o) => { if (o && o.visible !== false) { o.visible = false; hidden.push(o); } };
  try {
    for (const o of engine?.collect?.('remoteAvatars', engine) || []) hide(o);
    for (const o of engine?.fxLayer?.children || []) if (o?._speechFx) hide(o);
    return capture();
  } catch {
    return null;
  } finally {
    for (const o of hidden) o.visible = true;
  }
}

/**
 * Online, before the move: what to send for this press, or null (solo, no account, or the day's presses used).
 * deps: { context() -> a report's context, capture() -> { url } | null (the picture, drawn now), physics() ->
 * { gravity, names }, trail, now, storage, playerId, post(body) -> Promise }. Answers { payload, send() }:
 * send() posts it and answers true once the site kept it (false when refused, offline or slower than
 * STUCK_REPORT.sendTimeoutMs), and counts it against the day only then.
 */
export function prepareStuckNote(engine, plan, deps = {}) {
  if (engine?.mode !== 'multiplayer' || typeof deps.post !== 'function') return null;
  const now = Number(deps.now) || Date.now();
  const key = stuckSentKey(deps.playerId);
  const allowed = allowStuckSend(readSent(deps.storage, key), now);
  if (!allowed.ok) return null;
  const p = engine.player || {};
  let context = {};
  try { context = deps.context?.() || {}; } catch { context = {}; }
  let physics = { gravity: 1, names: [] };
  try { physics = deps.physics?.() || physics; } catch { /* normal */ }
  let room = null;
  try { room = engine.query?.('questRoomHere', engine) || null; } catch { room = null; }
  const picture = deps.capture ? privatePicture(engine, deps.capture) : null;
  const payload = stuckPayload({
    plan,
    context,
    player: p,
    gravity: physics.gravity,
    physics: physics.names,
    questRoom: room?.title || '',
    trail: deps.trail || [],
    under: underFeet(engine.platforms, p.x, p.y),
    picture,
    now,
  });
  return {
    payload,
    async send() {
      let timer = null;
      const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), STUCK_REPORT.sendTimeoutMs); });
      const sent = Promise.resolve().then(() => deps.post(payload)).then((r) => r?.status === 'noted', () => false);
      const ok = await Promise.race([sent, late]);
      clearTimeout(timer);
      if (ok) writeSent(deps.storage, key, [...allowStuckSend(readSent(deps.storage, key), now).sent, now]);
      return ok;
    },
  };
}
