/**
 * /code (lane devlook, Austin 2026-12-12: "The /code command put my avatar in sit mode with a laptop out and
 * coding happening"; ours, inventions code-command). Glitch had no such command and no laptop. PURE: who may,
 * what the command does, where the laptop sits on a seated Glitch and when the little coding effects come.
 * features/code-mode-feature.js draws it; js/slash-commands.js answers the line.
 *
 * - Who: the team only, the site's word (groddle-afternoon-site src/Team.php is, as the Staff plaque
 *   decides who is staff): groddle/v1/me `team` in the boot data for your own command, and the realtime
 *   ticket's `team` claim, without which the server refuses the laptop sit (groddle-afternoon-server seats.go
 *   codeSeat). For anyone else /code is an unknown command, as the staff commands are (slash-commands.js
 *   STAFF_COMMANDS: "Unknown command: /code"), so players never learn it is there. Solo it is unknown too,
 *   but on a developer's own machine with ?teamlook=1 (teamPreview below).
 * - What: the ground sit (js/sit-lie.js groundSeat, the sit_ground pose, the same refusals: not on a ladder,
 *   in the air, in water, moving or in the middle of something) with its seat id CODE_SEAT_ID, so online the
 *   seat message (features/seats-feature.js sendSeat, f "code") tells the street, and everyone there draws the
 *   laptop on that Glitch; a player arriving later is told by the server's seats list. Up like any sit: jump
 *   or walk off (or /stand); /code again puts the laptop away and stands you up; /sit turns you round.
 * - The look: a small laptop open on the lap, its lid's back (with stickers) to us and its screen to the
 *   Glitch, a soft screen glow, now and then a little code glyph or spark rising from it, and once in a while a
 *   tiny bug popping out. The art in assets/sprites/code-mode/ was drawn by Grok Bot (art queue job 30,
 *   research/art-briefs/devlook-2026-12-12/drop/) and accepted by Austin on 2026-12-12, cut to CODE_ART's sizes
 *   (alpha-trimmed, Lanczos); swapping it is a file drop (same names and sizes).
 */
import { GROUND_POSE, groundSeat, groundSitBlock } from './sit-lie.js?v=9725f46c';
import { isLocalHost } from './qa-gate.js?v=49b01be4';
import { testerLabPreview } from './tester-lab.js?v=eeb6b6ee';

/** The QA switch (solo, this machine only): ?teamlook=1. */
export const TEAM_LOOK_PARAM = 'teamlook';

/**
 * PURE: whether this page may preview /code solo: a solo game on a developer's own machine
 * (127.0.0.1, *.localhost) with ?teamlook=1. Never online, never on the hosted game.
 */
export function teamPreview(engine, { hostname = globalThis.location?.hostname } = {}) {
  if (!engine || engine.mode === 'multiplayer') return false;
  return isLocalHost(hostname) && String(engine.param?.(TEAM_LOOK_PARAM) || '') === '1';
}

/** The laptop sit's seat id (online, the seat message's f; groddle-afternoon-server seats.go codeSeat). */
export const CODE_SEAT_ID = 'code';
export const CODE_COMMAND = '/code';

export const CODE_TEXT = Object.freeze({
  /** The first time: how to get up (SIT_LIE_TEXT.standTip's words, with the laptop). */
  standTip: 'Jump or walk off to put the laptop away.',
});

/**
 * The art, drawn at 3x (sprite scale 1/3): the laptop open and closed (96 x 84; its base's left end at the
 * Glitch's lap, the lid hinged at the right end), the rising glyphs and the bug (48 x 48, centred).
 */
export const CODE_ART = Object.freeze({
  dir: 'assets/sprites/code-mode/',
  scale: 1 / 3,
  laptopOpen: 'laptop_open.png',
  laptopClosed: 'laptop_closed.png',
  laptopSize: Object.freeze([96, 84]),
  glyphs: Object.freeze(['glyph_code.png', 'glyph_braces.png', 'glyph_semicolon.png', 'glyph_spark.png']),
  bug: 'bug.png',
  glyphSize: Object.freeze([48, 48]),
});

/**
 * Where things go on a seated Glitch facing right (x mirrored facing left), in world px from the seat's
 * contact point (the sit_ground pose's anchor, js/avatar-poses.js): the laptop sprite's bottom-left, the
 * screen's middle (the glow and where glyphs start) and the glow's size.
 */
export const CODE_PLACE = Object.freeze({
  laptop: Object.freeze({ x: 6, y: -8 }),
  screen: Object.freeze({ x: 26, y: -24 }),
  glow: Object.freeze({ rx: 6, ry: 5, color: 0x8fd8ff }),
});

/** Timings (ms) and motion (px) of the effects. */
export const CODE_FX = Object.freeze({
  /** The lid opening when the laptop comes out (the closed picture first). */
  openMs: 260,
  /** A glyph every this long (between the two), from the screen. */
  glyphEvery: Object.freeze([650, 1500]),
  /** One glyph in this many is a bug instead (the bug hops off, the glyphs rise). */
  bugOneIn: 11,
  /** A glyph rises this far, drifting sideways up to this much, over this long, fading in its last half. */
  rise: 24,
  drift: 7,
  glyphMs: 1500,
  /** The bug's hop: out this far, up this high, over this long. */
  bugHop: Object.freeze({ x: 22, y: 14, ms: 900 }),
  /** The screen glow breathes between these alphas, this often, with a little flicker of typing. */
  glowAlpha: Object.freeze([0.14, 0.26]),
  glowHz: 0.9,
  /** At most this many effects in the air at once on one laptop. */
  maxLive: 4,
});

/**
 * PURE: whether this player may use /code: online when the site said they are on the team,
 * an admin, or have Testers' Lab access (groddle/v1/me `team` / `testerLab` / `admin` in boot data),
 * or solo QA preview (?teamlook=1 on localhost or ?qa=testerlab).
 */
export function codeAllowed(engine, boot = globalThis.GRODDLE_MP_BOOT, opts = {}) {
  if (engine?.mode === 'multiplayer') return boot?.team === true || boot?.testerLab === true || boot?.admin === true;
  return teamPreview(engine, opts) || testerLabPreview(engine, opts);
}

/** PURE: the laptop sit at feet x, y facing 1 right or -1 left (groundSeat with its own id). */
export function codeSeat({ x = 0, y = 0, facing = 1 } = {}) {
  return { ...groundSeat({ x, y, facing }), id: CODE_SEAT_ID };
}

/** PURE: whether a seat (yours, engine.playerSeat; or another player's, { f, pose }) is the laptop sit. */
export function isCodeSeat(seat) {
  if (!seat) return false;
  // Another player's seat names its piece f (its id is the player's); yours names it id.
  const key = typeof seat.f === 'string' ? seat.f : seat.id;
  return key === CODE_SEAT_ID && (seat.pose == null || seat.pose === GROUND_POSE || seat.pose === 'doze_ground');
}

/**
 * PURE: what /code does for a team member. ctx: { seated: your seat or null, body: engine.seatBody() }.
 *   { stand: true }       already at the laptop: put it away and get up
 *   { say: '...' }        can't sit down here (js/sit-lie.js groundSitBlock's words)
 *   { code: true }        sit down with the laptop (from a seat: where you got on)
 */
export function codePlan({ seated = null, body = {} } = {}) {
  if (isCodeSeat(seated)) return { stand: true };
  if (!seated) {
    const block = groundSitBlock(body);
    if (block) return { say: block };
  }
  return { code: true };
}

/** PURE: a number in [a, b) from rng. */
const between = ([a, b], rng) => a + (b - a) * rng();

/**
 * PURE: one step of a laptop's effects. state { at: ms since it opened, next: when the next glyph comes,
 * live: how many are in the air }; returns { state, spawn } where spawn is null or { kind: 'glyph' | 'bug',
 * art (a CODE_ART file), drift (px, signed) }.
 */
export function codeFxStep(state, dtMs, rng = Math.random) {
  const s = { at: (state?.at || 0) + Math.max(0, dtMs), next: state?.next ?? CODE_FX.openMs + between(CODE_FX.glyphEvery, rng) * 0.5, live: state?.live || 0 };
  if (s.at < s.next || s.at < CODE_FX.openMs) return { state: s, spawn: null };
  s.next = s.at + between(CODE_FX.glyphEvery, rng);
  if (s.live >= CODE_FX.maxLive) return { state: s, spawn: null };
  const bug = Math.floor(rng() * CODE_FX.bugOneIn) === 0;
  const spawn = bug
    ? { kind: 'bug', art: CODE_ART.bug, drift: CODE_FX.bugHop.x * (rng() < 0.5 ? -1 : 1) }
    : { kind: 'glyph', art: CODE_ART.glyphs[Math.floor(rng() * CODE_ART.glyphs.length) % CODE_ART.glyphs.length], drift: (rng() * 2 - 1) * CODE_FX.drift };
  return { state: s, spawn };
}

/**
 * PURE: where a rising effect is `t` ms after it left the screen (x, y from the screen's middle, alpha, scale),
 * or null once it is gone. A glyph rises and fades; a bug hops out in an arc and fades as it lands.
 */
export function codeFxAt(fx, t) {
  if (fx.kind === 'bug') {
    const { x, y, ms } = CODE_FX.bugHop;
    if (t >= ms) return null;
    const k = t / ms;
    return { x: Math.sign(fx.drift || 1) * x * k, y: -4 * y * k * (1 - k) + 10 * k, alpha: k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3, scale: 0.8 + 0.2 * Math.min(1, k * 4) };
  }
  if (t >= CODE_FX.glyphMs) return null;
  const k = t / CODE_FX.glyphMs;
  return { x: (fx.drift || 0) * k, y: -CODE_FX.rise * k - 4, alpha: k < 0.5 ? Math.min(1, k * 6) : 1 - (k - 0.5) / 0.5, scale: 0.7 + 0.3 * Math.min(1, k * 3) };
}

/** PURE: the glow's alpha `t` ms after the laptop opened (breathing, with a small flicker as lines are typed). */
export function codeGlowAlpha(t) {
  if (t < CODE_FX.openMs) return 0;
  const [lo, hi] = CODE_FX.glowAlpha;
  const breath = 0.5 + 0.5 * Math.sin(2 * Math.PI * CODE_FX.glowHz * (t / 1000));
  const flicker = Math.sin(t / 37) * Math.sin(t / 91) > 0.82 ? 0.08 : 0;
  return Math.min(1, lo + (hi - lo) * breath + flicker);
}
