/**
 * METEOR SHOWERS AND SHOOTING STARS (ours, Austin 2026-11-27; inventions register meteor-shower).
 *
 * Glitch had neither: no code, art or snaps of a meteor or a shooting star in the client, GSJS or
 * the archived snaps. A rare show for the night sky we built for #749 (js/sky-clock.js), in two
 * looks that read differently at a glance (Austin 2026-11-27: "I don't really see much differences"):
 *
 * - A meteor shower (3 to 4 real minutes): many quick streaks, one every 2.5 to 5 s with now and then
 *   a burst of two or three close together, all radiating from one radiant point near the top of the
 *   sky (picked from the seed, as the Perseids radiate from Perseus); each 1.5 to 2 s with a short
 *   trail, mostly faint with a few bright ones. 50 to 90 streaks in all: plenty of chances to snap one.
 * - A lone shooting star: one big, rare moment. Slower (4 s), a long trail across a good part of the
 *   sky, a brighter, bigger head that flickers with a little four-point sparkle, and a faint glowing
 *   train left along its path that lingers about 2.5 s after the head has gone.
 *
 * One shower each Glitch night, at a random time (Austin 2026-11-28, in chat: "once randomly per
 * Glitch night"; nightlyMeteor): night n, the one that starts on game day n's evening, picks its
 * start, length and seed from n alone (a hash, the same as the realtime server's meteor.go
 * meteorNightly), on a whole game minute from 21:30 to 4:00 on Ur's clock (NIGHTLY: never in full
 * night's first or last quarter hour, 21:15 to 4:45, and a 4 minute shower is over by 4:24). One game
 * hour (10 real minutes) before it starts, everyone online gets the event from the server. A solo
 * page needs no server: it picks the same shower for the same night from its own clock. It comes
 * quietly, with no activity feed line, toast or chat line (Austin 2026-11-30: "While pretty, it really
 * doesn't need to be bugging people about it"); only an administrator's hinted shower is announced.
 * An administrator can also start one from the console (the site's AdminSky, the realtime server's
 * meteor.go), now or in two minutes with a hint in the activity feed first; one started in a night's
 * sky before that night's own takes its place online. Lone shooting stars come only from the console.
 *
 * Everyone sees the same streaks at the same moment: the server sends one event, { id, kind, seed,
 * start, dur }, to every game online and to each that connects while it runs, and every streak
 * (when, where, which way, how long, how bright) is drawn from the seed here (meteorSchedule), so
 * two pages on the server's clock draw the same sky. A late joiner simply finds the streaks still
 * to come.
 *
 * Seen only where the sky is the clock's (#749 applySkyClock: outdoor streets, the home street and
 * back yard), as strongly as its stars are out (meteorStrength: whole at night, faint at dusk and
 * dawn, none by day); indoors, own-sky streets and NIGHT TINT off show none. prefers-reduced-motion
 * slows the streaks and dims them (METEOR.reducedSlow, reducedDim), never hides them.
 *
 * Drawn in code like the stars (drawMeteorStreaks): a tapered trail from pale blue to white, a
 * soft glowing head, added to the sky's light; the lone star adds its sparkle and its train. Pure apart from drawMeteorStreaks, which draws into a Pixi Graphics it is given.
 */

import { starRandom } from './sky-clock.js?v=98daf61b';

export const METEOR = Object.freeze({
  /** A shower's length (the server picks it in this range: meteor.go meteorShowerMin, meteorShowerMax). */
  showerMinMs: 180000,
  showerMaxMs: 240000,
  /** A shower: from one streak (or burst) to the next. */
  gapMinMs: 2500,
  gapMaxMs: 5000,
  /** The chance a streak brings one or two more close behind it (a burst), and how close. */
  burstChance: 0.18,
  burstGapMinMs: 250,
  burstGapMaxMs: 700,
  /** The first streak this long after the shower starts. */
  firstMs: 1000,
  /** A shower streak, start to fade. */
  streakMinMs: 1500,
  streakMaxMs: 2000,
  /** A lone shooting star: its head this long after the event's start, crossing for starMs; its train lingers trainMs after. */
  starAtMs: 600,
  starMs: 4000,
  trainMs: 2500,
  /** The lone star's event length (meteor.go meteorStarDur); its train may glow past it (meteorPhase). */
  starDurMs: 6000,
  /** A lone star's head brightness, and its size against a shower streak's. */
  starBright: 1.3,
  starSize: 1.7,
  /** An event stays drawn this long past its length: a slowed last streak, the star's train. */
  tailMs: 6000,
  /** How far ahead the console's "in 2 minutes" starts a shower (the hint goes out at once). */
  hintLeadMs: 120000,
  /** prefers-reduced-motion: each streak this much slower, and dimmed to this share. */
  reducedSlow: 1.6,
  reducedDim: 0.6,
  /** Below this strength (the sky's stars) nothing is drawn, and a Snap does not count it. */
  minStrength: 0.05,
  /** A streak counts as on screen for a Snap from this brightness (after the sky's strength)... */
  snapAlpha: 0.15,
  /** ...once its trail shows this many css px (the review 2026-11-27: a snap of a 3 px speck got the tag). */
  snapTrailCss: 24,
  /** On screen, a shower streak's trail at its longest is at least this many css px, and every head this wide (a phone's view is shrunk to fit: the review saw 16 px streaks on an iPhone). */
  minTrailCss: 70,
  minHeadCss: 1.3,
  /** The star preview (?meteordemo=star): this long between one lone star and the next. */
  demoStarGapMs: 20000,
});

export const METEOR_KINDS = Object.freeze(['shower', 'star']);

/** Our words (plain, no dashes). */
export const METEOR_TEXT = Object.freeze({
  /** An administrator's shower in two minutes; the night's own shower says nothing. */
  hint: 'The sky feels restless tonight. Look up in a couple of minutes.',
  tag: 'Shooting star',
});

/**
 * The night's own shower (meteor.go meteorNightFrom, meteorNightSpan, meteorWarnLead, meteorNightSalt):
 * Ur's clock (js/game-day.js GAME_EPOCH_MS, GAME_DAY_MS, GAME_MINUTE_MS), the earliest start after the
 * game day's start (21:30), how many game minutes later it may start (to 4:00 the next day), the
 * lead the event comes with (one game hour, 10 real minutes; meteorWarnLead, though nothing is said now) and the hash's salt.
 */
export const NIGHTLY = Object.freeze({
  epochMs: 1_238_562_000_000,
  dayMs: 14_400_000,
  minuteMs: 10_000,
  fromMs: (21 * 60 + 30) * 10_000,
  spanMinutes: 390,
  warnMs: 60 * 10_000,
  salt: 0x6d657465,
});

/** PURE: murmur3's 32-bit finaliser (meteor.go meteorMix). */
export function mix32(x) {
  let h = x >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** PURE: night n's k-th pick (0 the start, 1 the length, 2 the seed, 3 the id; meteor.go meteorNightDraw). */
const nightDraw = (n, k) => mix32(((n * 4 + k) ^ NIGHTLY.salt) >>> 0);
const hex8 = (v) => (v >>> 0).toString(16).padStart(8, '0');

/** PURE: the game day `ms` falls on (0 at Glitch's epoch). */
export const gameDayOf = (ms) => Math.floor((Number(ms) - NIGHTLY.epochMs) / NIGHTLY.dayMs);

/**
 * PURE: night n's own shower, from n alone, the same on every page and on the server (meteor.go
 * meteorNightly): { id, kind: 'shower', seed, start, dur, hint: false, nightly: true, night, warn }.
 */
export function nightlyMeteor(n) {
  const night = Math.floor(Number(n));
  if (!Number.isFinite(night) || night < 0) return null;
  const start = NIGHTLY.epochMs + night * NIGHTLY.dayMs + NIGHTLY.fromMs + (nightDraw(night, 0) % (NIGHTLY.spanMinutes + 1)) * NIGHTLY.minuteMs;
  const span = (METEOR.showerMaxMs - METEOR.showerMinMs) / 1000;
  return {
    id: 'mt-' + hex8(night) + hex8(nightDraw(night, 3)),
    kind: 'shower',
    seed: (nightDraw(night, 2) % SEED_MAX) + 1,
    start,
    dur: METEOR.showerMinMs + (nightDraw(night, 1) % (span + 1)) * 1000,
    hint: false,
    nightly: true,
    night,
    warn: start - NIGHTLY.warnMs,
  };
}

/**
 * PURE: the night's own shower at `now`, from its lead (a game hour before it starts, when the page takes it up) to the end
 * of its last fade (METEOR.tailMs), else null: tonight's, or last evening's in the small hours.
 */
export function nightlyMeteorAt(now) {
  const day = gameDayOf(now);
  for (const n of [day - 1, day]) {
    const ev = nightlyMeteor(n);
    if (ev && now >= ev.warn && now < ev.start + ev.dur + METEOR.tailMs) return ev;
  }
  return null;
}

const ID_RE = /^mt-[0-9a-f]{16}$/;
const SEED_MAX = 2147483646;

/**
 * PURE: the server's meteor frame as an event, or null when it is not a good one.
 * { t:'meteor', id:'mt-<16 hex>', kind:'shower'|'star', seed:1..2^31-2, start:ms, dur:ms, hint?, nightly? }
 * (nightly: the night's own shower, which comes with no announcement).
 * A shower runs METEOR.showerMinMs..showerMaxMs, a lone star METEOR.starDurMs.
 */
export function meteorEventOf(frame) {
  if (!frame || typeof frame !== 'object') return null;
  const { id, kind, seed, start, dur } = frame;
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  if (!METEOR_KINDS.includes(kind)) return null;
  if (!Number.isInteger(seed) || seed < 1 || seed > SEED_MAX) return null;
  if (!Number.isFinite(start) || start <= 0) return null;
  if (!Number.isInteger(dur)) return null;
  if (kind === 'shower' && (dur < METEOR.showerMinMs || dur > METEOR.showerMaxMs)) return null;
  if (kind === 'star' && dur !== METEOR.starDurMs) return null;
  return { id, kind, seed, start, dur, hint: frame.hint === true, ...(frame.nightly === true && kind === 'shower' ? { nightly: true } : {}) };
}

const round4 = (v) => Math.round(v * 10000) / 10000;
const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);

/**
 * A shower streak from the radiant (rx, ry, shares of the view): it heads out from it at an angle
 * below level (12 to 168 degrees: away from the radiant, downward), starting `from` units out.
 * Mostly faint: brightness 0.35 to 1 weighted toward the faint end (rnd ** 2.5).
 */
function showerStreak(rnd, at, rx, ry) {
  const angle = between(rnd, 12, 168) * (Math.PI / 180);
  return {
    kind: 'shower',
    at,
    dur: Math.round(between(rnd, METEOR.streakMinMs, METEOR.streakMaxMs)),
    x: round4(rx),
    y: round4(ry),
    from: round4(between(rnd, 0.04, 0.22)),
    dx: round4(Math.cos(angle)),
    dy: round4(Math.sin(angle)),
    travel: round4(between(rnd, 0.1, 0.2)),
    tail: round4(between(rnd, 0.04, 0.08)),
    bright: round4(0.35 + 0.65 * Math.pow(rnd(), 2.5)),
    size: 1,
    train: 0,
  };
}

/** The lone star: high across the top of the sky toward the middle, a long way, a long trail. */
function loneStar(rnd) {
  const x = between(rnd, 0.08, 0.92);
  const y = between(rnd, 0.03, 0.12);
  const left = x > 0.5 ? rnd() < 0.9 : rnd() < 0.1;
  const slope = between(rnd, 8, 22) * (Math.PI / 180);
  return {
    kind: 'star',
    at: METEOR.starAtMs,
    dur: METEOR.starMs,
    x: round4(x),
    y: round4(y),
    from: 0,
    dx: round4((left ? -1 : 1) * Math.cos(slope)),
    dy: round4(Math.sin(slope)),
    travel: round4(between(rnd, 0.55, 0.7)),
    tail: round4(between(rnd, 0.28, 0.38)),
    bright: METEOR.starBright,
    size: METEOR.starSize,
    train: METEOR.trainMs,
  };
}

/**
 * PURE: an event's radiant (a shower's): { x, y } shares of the view, near the top of the sky
 * (x 0.2 to 0.8, y 0.02 to 0.1 of the sky band below the top bar), from the seed. Null for a lone star.
 */
export function meteorRadiant(ev) {
  if (ev?.kind !== 'shower') return null;
  const rnd = starRandom(ev.seed);
  return { x: round4(between(rnd, 0.2, 0.8)), y: round4(between(rnd, 0.02, 0.1)) };
}

/**
 * PURE: every streak of an event, from its seed: [{ kind, at (ms after start), dur, x, y (shares
 * of the view: a shower's radiant, a star's start), from (units out from the radiant), dx, dy
 * (direction), travel, tail (view units, meteorUnit), bright, size, train (ms the star's train
 * lingers) }]. The same event gives the same streaks on every page. A shower: the first at
 * METEOR.firstMs, then one every gapMinMs to gapMaxMs, a burst of one or two more now and then,
 * each ending inside the shower; a lone star: one, at starAtMs.
 */
export function meteorSchedule(ev) {
  if (!ev || !METEOR_KINDS.includes(ev.kind)) return [];
  if (ev.kind === 'star') return [loneStar(starRandom(ev.seed))];
  const radiant = meteorRadiant(ev);
  const rnd = starRandom(ev.seed);
  rnd();
  rnd(); // the radiant's two draws
  const out = [];
  const fits = (t) => t + METEOR.streakMaxMs <= ev.dur;
  for (let t = METEOR.firstMs; fits(t); t += Math.round(between(rnd, METEOR.gapMinMs, METEOR.gapMaxMs))) {
    out.push(showerStreak(rnd, t, radiant.x, radiant.y));
    if (rnd() < METEOR.burstChance) {
      const more = rnd() < 0.5 ? 1 : 2;
      let bt = t;
      for (let i = 0; i < more; i++) {
        bt += Math.round(between(rnd, METEOR.burstGapMinMs, METEOR.burstGapMaxMs));
        if (fits(bt)) out.push(showerStreak(rnd, bt, radiant.x, radiant.y));
      }
    }
  }
  return out;
}

/** PURE: 'none' (no event), 'soon' (before its start: the hint's time), 'on', or 'over'. */
export function meteorPhase(ev, now) {
  if (!ev) return 'none';
  if (now < ev.start) return 'soon';
  return now < ev.start + ev.dur + METEOR.tailMs ? 'on' : 'over';
}

/**
 * PURE: the streaks in the sky at `now` (the server's clock): [{ streak, p }] with p 0..1 through
 * each head's flight, and past 1 while a lone star's train still glows. `reduced`
 * (prefers-reduced-motion): each takes METEOR.reducedSlow as long, the train too.
 */
export function meteorStreaksAt(ev, now, { reduced = false, schedule = null } = {}) {
  if (!ev) return [];
  const t = now - ev.start;
  if (t < 0) return [];
  const slow = reduced ? METEOR.reducedSlow : 1;
  const out = [];
  for (const streak of schedule || meteorSchedule(ev)) {
    const dur = streak.dur * slow;
    const p = (t - streak.at) / dur;
    if (p >= 0 && p < 1 + (streak.train || 0) / streak.dur) out.push({ streak, p });
  }
  return out;
}

/**
 * PURE: how strongly the sky shows a streak: the clock's sky look's stars (js/sky-clock.js skyLook:
 * 1 at night, about 0.2 at dusk and 0.12 at dawn, 0 by day) where the sky follows the clock (`on`:
 * #749 applySkyClock with NIGHT TINT on), else 0.
 */
export function meteorStrength(look, { on = true } = {}) {
  if (!on || !look || look.day) return 0;
  const s = Number(look.stars) || 0;
  return s < METEOR.minStrength ? 0 : Math.min(1, s);
}

/** PURE: the length a view's streaks are measured in (px): its width, but no wider than 1.8 of its height, and at least 320. */
export function meteorUnit(w, h) {
  return Math.max(320, Math.min(Number(w) || 0, (Number(h) || 0) * 1.8));
}

/**
 * PURE: a streak at p in a w x h view: its head (hx, hy) and the trail's end (tx, ty) in px, the
 * head's radius, its brightness (before the sky's strength; 0 once p passes 1), and for a lone star
 * where it began (sx, sy), its train's brightness (glowing faintly behind it, then fading over its
 * linger) and its sparkle (0..1, a flicker; steady under reduced motion). The head eases in and
 * slows a little; the trail grows over the first third and shortens as it fades; it fades in over
 * the first 12% and out over the last 30% (a lone star's last 20%).
 */
export function streakShape(streak, p, w, h, { reduced = false, scale = 1, top = 0 } = {}) {
  const k = Math.min(1, Math.max(0, p));
  const unit = meteorUnit(w, h);
  const ease = 1 - Math.pow(1 - k, 1.4);
  // `scale`: css px per view px (a phone shows the view shrunk); `top`: view px hidden under the top bar.
  // Heights are shares of the sky band below the bar, and a shower streak never shorter on screen than
  // METEOR.minTrailCss (its travel grown with it).
  const css = Number(scale) > 0 ? Number(scale) : 1;
  const bandTop = Math.max(0, Math.min(h * 0.5, Number(top) || 0));
  const grown = streak.kind === 'star' ? 1 : Math.max(1, METEOR.minTrailCss / css / (streak.tail * unit));
  const sx = streak.x * w + streak.dx * (streak.from || 0) * unit;
  const sy = bandTop + streak.y * (h - bandTop) + streak.dy * (streak.from || 0) * unit;
  const go = streak.travel * unit * grown * ease;
  const hx = sx + streak.dx * go;
  const hy = sy + streak.dy * go;
  const grow = Math.min(1, k / 0.35) * (k > 0.8 ? 1 - ((k - 0.8) / 0.2) * 0.5 : 1);
  const len = Math.min(go, streak.tail * unit * grown * grow);
  const out = streak.kind === 'star' ? 0.2 : 0.3;
  const fade = p >= 1 ? 0 : Math.min(1, k / 0.12) * (k > 1 - out ? (1 - k) / out : 1);
  const dim = reduced ? METEOR.reducedDim : 1;
  const alpha = Math.max(0, streak.bright * fade * dim);
  const size = streak.size || 1;
  const shape = { hx, hy, tx: hx - streak.dx * len, ty: hy - streak.dy * len, r: Math.max((0.9 + Math.min(1, streak.bright) * 1.0) * size, (METEOR.minHeadCss * size) / css), alpha, sx, sy, train: 0, sparkle: 0, trailCss: len * css };
  if (streak.train) {
    // The train: building faintly behind the head, then fading after it over its linger.
    const linger = streak.train / streak.dur;
    const after = p > 1 ? Math.max(0, 1 - (p - 1) / linger) : Math.min(1, k / 0.5);
    shape.train = 0.22 * after * dim;
    const t = p * streak.dur;
    shape.sparkle = reduced ? 0.6 : 0.55 + 0.45 * Math.abs(Math.sin(t / 70) * Math.sin(t / 190 + 1.3));
  }
  return shape;
}

/**
 * PURE: whether a streak shows on screen now, bright enough for a Snap to count it (the snap's
 * "Shooting star" tag): an event on, the sky strong enough, a streak past METEOR.snapAlpha with
 * METEOR.snapTrailCss of trail on screen, whose head is inside the w x h view below the top bar.
 */
export function meteorOnScreen(ev, now, { strength = 0, reduced = false, w = 1280, h = 800, scale = 1, top = 0 } = {}) {
  if (!ev || strength < METEOR.minStrength) return false;
  for (const { streak, p } of meteorStreaksAt(ev, now, { reduced })) {
    const s = streakShape(streak, p, w, h, { reduced, scale, top });
    if (Math.min(1, s.alpha) * strength >= METEOR.snapAlpha && s.trailCss >= METEOR.snapTrailCss && s.hx >= 0 && s.hx <= w && s.hy >= (Number(top) || 0) && s.hy <= h) return true;
  }
  return false;
}

/**
 * PURE: the solo preview's event (QA: ?meteordemo=shower|star): a shower of METEOR.showerMinMs,
 * or a lone star, starting `leadMs` from now on the page's own clock. `n` moves the seed (the star
 * preview runs one lone star, then METEOR.demoStarGapMs of nothing, then the next).
 */
export function demoMeteorEvent(kind, now, { leadMs = 800, n = 0 } = {}) {
  if (!METEOR_KINDS.includes(kind)) return null;
  return { id: 'mt-' + (0xdeed0000 + n).toString(16).padStart(16, '0'), kind, seed: 20261127 + n * 7919, start: now + leadMs, dur: kind === 'star' ? METEOR.starDurMs : METEOR.showerMinMs, hint: false, demo: true };
}

/** The trail's colours: pale blue at its end to white at the head. */
const TAIL_COLOUR = 0xa9c4ff;
const HEAD_COLOUR = 0xffffff;
const GLOW_COLOUR = 0xd6e4ff;
const TRAIL_STEPS = 12;
/** The head's glow: [radius in head radii, alpha] from the outside in; added together they fall off smoothly. */
const GLOW_RINGS = Object.freeze([[6, 0.04], [4.5, 0.05], [3.2, 0.08], [2.2, 0.14], [1.5, 0.22]]);

function mix(a, b, k) {
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return out;
}

/**
 * Draws `list` (meteorStreaksAt) into `layer`, a Pixi Container a w x h view at the sky's depth (its
 * `newGraphics()` makes a Graphics), at `strength` (meteorStrength). Nothing shows (and false) when
 * nothing is drawn.
 *
 * #1045: each streak's shapes are built once, the first frame it shows, in the streak's own frame (its
 * trail and train along +x from 0 to 1 with their widths, colours and fades by k as below; its glow
 * rings and core round 0,0 at their own radii), and after that a frame only moves, turns, stretches
 * and fades them (placeBand: the same points band() drew from a to b). Rebuilding every quad and
 * circle each frame cost about 2 MB/s of garbage during a shower; a streak gone is let go.
 */
export function drawMeteorStreaks(layer, list, w, h, { strength = 1, reduced = false, scale = 1, top = 0 } = {}) {
  if (!layer) return false;
  const pool = meteorPool(layer);
  pool.frame += 1;
  let drew = false;
  if (strength >= METEOR.minStrength && list?.length) {
    for (const { streak, p } of list) {
      const s = streakShape(streak, p, w, h, { reduced, scale, top });
      const a = Math.min(1, s.alpha) * strength;
      const ta = s.train * strength;
      const at = streakPieces(layer, pool, streak, s.r);
      if (!at) break;
      at.frame = pool.frame;
      const { pieces } = at;
      // A lone star's train: a faint wide glow along the path it took, fainter toward where it began.
      if (ta >= 0.005) drew = true;
      if (pieces.train) placeBand(pieces.train, s.hx, s.hy, s.sx, s.sy, ta >= 0.005 ? ta : 0);
      if (a < 0.01) {
        hide(pieces.trail, pieces.glow, pieces.core, pieces.armH, pieces.armV);
        continue;
      }
      drew = true;
      // The trail: a tapered band from the head back, narrower, bluer and fainter toward its end.
      placeBand(pieces.trail, s.hx, s.hy, s.tx, s.ty, a);
      // The head: a soft glow (rings fading outward, so it has no edge) and a bright core; a lone
      // star's flickers, with a little four-point sparkle.
      const flick = s.sparkle ? 0.8 + 0.2 * s.sparkle : 1;
      placeAt(pieces.glow, s.hx, s.hy, a * flick);
      if (pieces.armH) {
        const arm = s.r * (3.5 + 3.5 * s.sparkle);
        const armAlpha = s.sparkle ? a * 0.7 * s.sparkle : 0;
        placeBand(pieces.armH, s.hx - arm, s.hy, s.hx + arm, s.hy, armAlpha);
        placeBand(pieces.armV, s.hx, s.hy - arm, s.hx, s.hy + arm, armAlpha);
      }
      placeAt(pieces.core, s.hx, s.hy, Math.min(1, a * 1.1 * flick));
    }
  }
  sweepPool(pool);
  return drew;
}

/** Takes every streak off `layer` (the view changed, or the sky went out). */
export function clearMeteorStreaks(layer) {
  if (!layer?.meteorPool) return;
  layer.meteorPool.frame += 1;
  sweepPool(layer.meteorPool);
}

/** The layer's streaks: [{ streak, r, frame, pieces }], one per streak on screen. */
function meteorPool(layer) {
  layer.meteorPool ||= { frame: 0, rows: [] };
  return layer.meteorPool;
}

/** Lets go of the streaks not drawn this frame (their Graphics and shapes go with them). */
function sweepPool(pool) {
  const rows = pool.rows;
  let keep = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.frame === pool.frame) rows[keep++] = row;
    else dropPieces(row);
  }
  rows.length = keep;
}

function dropPieces(row) {
  for (const k in row.pieces) {
    const g = row.pieces[k];
    if (!g) continue;
    g.parent?.removeChild?.(g);
    g.destroy?.();
  }
}

/** A streak's pieces, built the first frame it shows (again if its head size changed: the view's scale). */
function streakPieces(layer, pool, streak, r) {
  const rows = pool.rows;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.streak !== streak) continue;
    if (row.r === r) return row;
    dropPieces(row);
    rows.splice(i, 1);
    break;
  }
  const make = typeof layer.newGraphics === 'function' ? layer.newGraphics : null;
  if (!make) return null;
  const piece = (build) => {
    const g = make();
    g.blendMode = 'add';
    g.visible = false;
    build(g);
    layer.addChild(g);
    return g;
  };
  const thin = Math.max(0.5, r * 0.22);
  const pieces = {
    train: streak.train ? piece((g) => bandShape(g, (k) => r * 1.4 * (1 - k * 0.5), () => GLOW_COLOUR, (k) => 1 - k * 0.7)) : null,
    trail: piece((g) => bandShape(g, (k) => Math.max(0.3, r * (1 - k * 0.85)), (k) => mix(HEAD_COLOUR, TAIL_COLOUR, k), (k) => Math.pow(1 - k, 1.1))),
    glow: piece((g) => { for (const [k, ga] of GLOW_RINGS) g.circle(0, 0, r * k).fill({ color: GLOW_COLOUR, alpha: ga }); }),
    armH: streak.train ? piece((g) => bandShape(g, (k) => thin * (1 - Math.abs(k - 0.5) * 1.8), () => HEAD_COLOUR, (k) => 1 - Math.abs(k - 0.5) * 1.6, 2)) : null,
    armV: streak.train ? piece((g) => bandShape(g, (k) => thin * (1 - Math.abs(k - 0.5) * 1.8), () => HEAD_COLOUR, (k) => 1 - Math.abs(k - 0.5) * 1.6, 2)) : null,
    core: piece((g) => g.circle(0, 0, r).fill({ color: HEAD_COLOUR, alpha: 1 })),
  };
  const row = { streak, r, frame: 0, pieces };
  rows.push(row);
  return row;
}

function hide(...pieces) {
  for (const g of pieces) if (g) g.visible = false;
}

/** A round piece (glow, core) at x, y, faded to `alpha` (its shapes' own alphas times this). */
function placeAt(g, x, y, alpha) {
  g.x = x;
  g.y = y;
  g.alpha = alpha;
  g.visible = alpha > 0;
}

/**
 * A band piece (bandShape) laid from (ax, ay) to (bx, by): at a, turned toward b and stretched to the
 * length between, faded to `alpha`. Hidden under half a pixel long, as band() drew nothing there.
 */
function placeBand(g, ax, ay, bx, by, alpha) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.5 || !(alpha > 0)) {
    g.visible = false;
    return;
  }
  g.x = ax;
  g.y = ay;
  g.rotation = Math.atan2(by - ay, bx - ax);
  g.scale.set(len, 1);
  g.alpha = alpha;
  g.visible = true;
}

/**
 * A band along +x from 0 to 1 in `steps` quads (no overlaps, so the added light has no beads):
 * half-width (px, across), colour and alpha each a function of k, 0 at x 0 to 1 at x 1. Laid from a to
 * b (placeBand: at a, turned, x stretched by the length) it is band()'s quads from a to b exactly.
 */
export function bandShape(g, half, colour, alpha, steps = TRAIL_STEPS) {
  for (let i = 0; i < steps; i++) {
    const k0 = i / steps;
    const k1 = (i + 1) / steps;
    const w0 = Math.max(0, half(k0));
    const w1 = Math.max(0, half(k1));
    g.poly([k0, w0, k1, w1, k1, -w1, k0, -w0]).fill({ color: colour(k0), alpha: Math.max(0, alpha(k0)) });
  }
}
