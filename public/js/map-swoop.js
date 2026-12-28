/**
 * COMMUNITY MAPS: a creature that swoops (Austin 2026-12-24, Attack of the Buzzards). It leaves what it was doing, dives at
 * whoever is within its range, and goes back to its rounds. Nobody is hurt: a peck costs a little energy or mood, never the
 * last of it, and it can be dodged, foiled, or slept through.
 *
 *   swoop  { range    px to either side of where it is now, within which you are fair game
 *            every    [least, most] seconds between two swoops
 *            speed    px a second
 *            clip     what it plays on the way (else its walk)
 *            at, hit  the id of a bystander on its street it goes for as well, and the clip THEY play when it lands
 *            when     conditions: it swoops only while they hold
 *            energy, mood   what a peck costs you (0 or less)
 *            says     lines, in turn, when it lands on you; sound; sets: flags that go up then
 *            sitting  true: it goes for you sitting and lying down too. Without it, sit down and it leaves you alone
 *            foiled   { when, says, sound, lasts, breaks }: while these hold it comes all the same, and bounces off. lasts: what you
 *                     have on (its when names it, wearing:<outfit>) takes so many knocks, from anybody on the map, and then it
 *                     breaks and comes off; breaks { says, sound, sets } is what is said and set then (a flag to mend it by) }
 *
 * It never comes while you talk, choose or work, nor in the first moments on a street; two never come at you at once; and
 * under prefers-reduced-motion it does not come at all.
 *
 * All pure (no Pixi, no DOM): js/map-creatures.js flies it, features/map-creatures-feature.js decides and lands it.
 */
export const SWOOP_RANGES = Object.freeze({ range: [60, 1500], every: [1, 120], speed: [100, 700], energy: [-20, 0], mood: [-20, 0], lasts: [1, 99] });
export const SWOOP_SAYS = 4;
/** Below this much energy or mood a peck costs no more of it. */
export const SWOOP_MERCY = 20;
/** How near the beak has to come, across and down, to be a hit. */
export const SWOOP_REACH = Object.freeze({ x: 58, y: 110 });
/** The part of the dive in which it still corrects for where you are going; after that you can step aside. */
export const SWOOP_AIMS = 0.34;

const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const within = (v, d, [lo, hi]) => Math.max(lo, Math.min(hi, num(v, d)));

/** What it bounces off wears out: { lasts, breaks }, only for something worn. */
function breaking(f, when, read) {
  if (!foilWorn(when) || !Number.isFinite(f.lasts)) return {};
  const b = f.breaks && typeof f.breaks === 'object' ? f.breaks : {};
  return { lasts: Math.round(within(f.lasts, 10, SWOOP_RANGES.lasts)), breaks: { says: read.says(b.says, SWOOP_SAYS), sound: read.sound(b.sound), sets: read.sets(b.sets) } };
}

/** PURE: a creature's swoop with every field in range, or null. `read`: map-routines.js's own { clip, says, conds, sets, sound }. */
export function normaliseSwoop(s, read) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const R = SWOOP_RANGES;
  const every = (Array.isArray(s.every) && s.every.length === 2 ? s.every : [4, 9]).map((v) => within(v, 5, R.every)).sort((a, b) => a - b);
  const f = s.foiled && typeof s.foiled === 'object' ? s.foiled : null;
  const when = f ? read.conds(f.when) : [];
  return {
    range: within(s.range, 600, R.range), every, speed: within(s.speed, 420, R.speed), clip: read.clip(s.clip),
    at: /^creature_[0-9]{1,6}$/.test(String(s.at || '')) ? s.at : '', hit: typeof s.hit === 'string' ? s.hit.slice(0, 24) : '',
    when: read.conds(s.when), energy: Math.round(within(s.energy, 0, R.energy)), mood: Math.round(within(s.mood, 0, R.mood)),
    says: read.says(s.says, SWOOP_SAYS), sets: read.sets(s.sets), sound: read.sound(s.sound), sitting: s.sitting === true,
    foiled: when.length ? { when, says: read.says(f.says, SWOOP_SAYS), sound: read.sound(f.sound), ...breaking(f, when, read) } : null,
  };
}

/** PURE: the outfit a swoop's `foiled` is about (its first wearing:<outfit>), or ''. */
export const foilWorn = (when) => (when || []).find((c) => c.startsWith('wearing:'))?.slice(8) || '';

/** PURE: where a dive from `a` through `b` to `c` is at u (0..1): it passes b at exactly one half, low point there. */
export function divePoint(a, b, c, u) {
  const across = (p, q, r) => 2 * (u - 0.5) * (u - 1) * p - 4 * u * (u - 1) * q + 2 * u * (u - 0.5) * r;
  const line = a.dy + (c.dy - a.dy) * u;
  const mid = (a.dy + c.dy) / 2;
  return { x: across(a.x, b.x, c.x), dy: line + (b.dy - mid) * Math.max(0, Math.sin(Math.PI * u)) ** 1.7 };
}

/** PURE: how long the whole dive takes, there and back up, seconds. */
export function diveSecs(a, b, c, speed) {
  const leg = (p, q) => Math.hypot(q.x - p.x, q.dy - p.dy);
  return Math.max(0.7, Math.min(6, (leg(a, b) + leg(b, c)) / Math.max(1, speed)));
}

/**
 * PURE: whom it goes for now: 'you', 'them' (its bystander), or ''. you: { dx, seated, busy }; soon: somebody else is diving at
 * you already; toss 0..1: with both to choose from it is you a little more often.
 */
export function swoopAim(s, { you, them = false, soon = false, toss = 0 }) {
  const fair = Boolean(you) && !you.busy && !soon && Math.abs(you.dx) <= s.range && (s.sitting || !you.seated);
  if (fair && (!them || toss < 0.6)) return 'you';
  return them ? 'them' : '';
}

/** PURE: what a landed peck comes to: { energy, mood } to take, never below SWOOP_MERCY. */
export function peckCost(s, { energy = 0, mood = 0 } = {}) {
  const take = (cost, have) => (cost < 0 && have + cost > SWOOP_MERCY ? cost : 0);
  return { energy: take(s.energy, energy), mood: take(s.mood, mood) };
}
