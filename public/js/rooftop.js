/**
 * Rooftops (#1008 / #1009; ours, inventions flat-roof-lines, tower-flat-top-line, rooftop-jump-off).
 * Austin 2026-12-05: "Similar to the apartments, I like the idea of being able to jump off of houses/towers
 * roofs. Maybe we extend houses/towers to be able to go up on the roof but only if it's a flat design";
 * then "The idea is this turns into the perfect place to view the night sky. Also want to allow jumping off
 * the roof like the apartment jump off."
 *
 * The roofs themselves are lines a flat-roofed house (lot-houses.js lotHouseRoofLines) or a flat Tower top
 * (home-tower.js towerRoofLines) stands, each marked `roof: true`. PURE: which roof a player stands on, and
 * when a drop off one counts as a jump off (the apartment balcony's way down, features/balcony-jump-feature.js).
 */

/** A drop this far below the roof the feet left (px) is a jump off; a hop between a roof's own tiers is not. */
export const ROOF_JUMP = Object.freeze({
  minDrop: 120,
  /** Feet this close over a roof line (px) stand on it. */
  footSlack: 2,
  /** Walking off a roof's edge the feet still count as on the ground a frame or two, a few px down: not a landing yet. */
  edgeSlack: 24,
});

/** PURE: the roof line under the feet `p` ({ x, y, onGround }) among `platforms`, or null. */
export function roofUnder(platforms, p) {
  if (!p || p.onGround !== true || !Array.isArray(platforms)) return null;
  for (const l of platforms) {
    if (l?.roof !== true) continue;
    const lo = Math.min(l.x1, l.x2);
    const hi = Math.max(l.x1, l.x2);
    if (p.x < lo || p.x > hi) continue;
    const y = l.x2 === l.x1 ? l.y1 : l.y1 + ((l.y2 - l.y1) * (p.x - l.x1)) / (l.x2 - l.x1);
    if (Math.abs(p.y - y) <= ROOF_JUMP.footSlack) return l;
  }
  return null;
}

/**
 * PURE: one tick of the jump-off watch. `state` null or { fromY } (the roof the feet last stood on), `p`
 * the player, `platforms` the street's lines. Returns { state, landed }: landed true once, on the tick
 * the feet come down on a floor at least ROOF_JUMP.minDrop under that roof. A climb (a ladder down) is
 * never a jump off.
 */
export function roofJumpStep(state, p, platforms) {
  if (!p || p.climbing) return { state: null, landed: false };
  const roof = roofUnder(platforms, p);
  if (roof) return { state: { fromY: p.y }, landed: false };
  if (!state || p.onGround !== true) return { state, landed: false };
  const drop = p.y - state.fromY;
  if (drop >= 0 && drop < ROOF_JUMP.edgeSlack) return { state, landed: false };
  return { state: null, landed: drop >= ROOF_JUMP.minDrop };
}

/**
 * Stargazing (ours, inventions rooftop-stargazing; Austin 2026-12-05: "The idea is this turns into the perfect
 * place to view the night sky"). Stand still on a roof under a night sky (the clock's sky, its stars at least
 * `minSky` strong: meteor-shower.js meteorStrength) for `stillMs`, and the camera eases `lookUp` world px up
 * into the sky (as Camera Mode's look does, engine.setCameraLook; less where the feet would sink under the
 * pack row, stargazeLookFor), and now and then a lone shooting star
 * crosses it (meteor-shower.js's lone star): the first `firstStarMs` after you settle, then one every
 * `starGapMinMs` to `starGapMaxMs`. Moving, stepping off or the sky growing light eases the camera back.
 * Nothing is said and nothing is given: it is only a better look at the sky. The night's own shower and an
 * administrator's go on as ever (a lone star waits for them to end).
 */
export const STARGAZE = Object.freeze({
  stillMs: 2000,
  minSky: 0.6,
  lookUp: -240,
  /** The look eases this share of the way each 16 ms frame. */
  ease: 0.06,
  /** The feet stay at least this share of the view's height over its bottom (clear of the pack row). */
  feetKeep: 0.12,
  firstStarMs: 3000,
  starGapMinMs: 25000,
  starGapMaxMs: 45000,
});

/** PURE: the gap to the next lone star, from a 0..1 roll. */
export function stargazeGap(roll) {
  const r = Math.max(0, Math.min(1, Number(roll) || 0));
  return Math.round(STARGAZE.starGapMinMs + r * (STARGAZE.starGapMaxMs - STARGAZE.starGapMinMs));
}

/**
 * PURE: one tick of stargazing. `state` null or { since, gazing, nextStar }; `onRoof` the feet on a roof line,
 * `still` standing still on it, `sky` the sky's star strength (0..1), `now` ms, `roll` a 0..1 roll for the next
 * star's gap. Returns { state, star }: `star` true on the tick a lone star is due (the caller starts one, or
 * waits a tick when the sky is busy). Settled after stillMs of standing still under a night sky; anything else
 * ends it.
 */
export function stargazeStep(state, { onRoof = false, still = false, sky = 0, now = 0, roll = 0.5 } = {}) {
  if (!onRoof || !still || !(sky >= STARGAZE.minSky)) return { state: null, star: false };
  const s = state || { since: now, gazing: false, nextStar: 0 };
  if (!s.gazing) {
    if (now - s.since < STARGAZE.stillMs) return { state: s, star: false };
    return { state: { ...s, gazing: true, nextStar: now + STARGAZE.firstStarMs }, star: false };
  }
  if (now < s.nextStar) return { state: s, star: false };
  return { state: { ...s, nextStar: now + stargazeGap(roll) }, star: true };
}

/**
 * PURE: how far up the stargazer's camera looks (world px, <= 0): STARGAZE.lookUp, or less where that would
 * put the feet within feetKeep of the view's bottom (a short view, a phone). `camY`/`camH` the view as it is
 * now with `look` applied, `feetY` the feet.
 */
export function stargazeLookFor({ camY, camH, feetY, look = 0 } = {}) {
  if (![camY, camH, feetY].every(Number.isFinite) || !(camH > 0)) return STARGAZE.lookUp;
  const margin = camY - (Number(look) || 0) + camH - feetY; // the feet over the view's bottom with no look
  const most = camH * STARGAZE.feetKeep - margin;
  return Math.min(0, Math.max(STARGAZE.lookUp, Math.round(most)));
}

/** PURE: the camera's look eased one frame (`dtMs`) toward `target` (world px; within half a px it lands there). */
export function easeLook(from, target, dtMs = 16) {
  const k = 1 - (1 - STARGAZE.ease) ** (Math.max(0, Number(dtMs) || 0) / 16);
  const v = from + (target - from) * k;
  return Math.abs(target - v) < 0.5 ? target : v;
}

/**
 * Getting up (#1008 / #1009; ours, inventions rooftop-ladder). A roof stands 226 to 790 px over its street,
 * out of a plain jump's reach (142 px), so every flat roof has a ladder up its side: Groddle Ladder's
 * basicWood tiles, as the Group Hall's hut has up to its roof (group-hall-street.js LADDER_ART, its ladder
 * the same climb wall, game.js Up to get on). It stands at the lowest roof line's outer end (the end
 * farther from the house's middle and not under a higher tier), inside the line, so the climb's top steps
 * onto the roof (street-model.js ladderTopDeck); whole 50 px tiles, its top at most one tile over the
 * roof, as a real ladder stands over a roof's edge. A plain jump goes between a roof's own tiers.
 */
export const ROOF_LADDER = Object.freeze({
  foot: 'groddle_ladder_tile_cap_1_basicWood',
  rung: 'groddle_ladder_tile_center_00_basicWood',
  w: 60,
  h: 50,
  /** Its middle this far in from the roof line's end (px). */
  inset: 26,
});

/**
 * PURE: the ladder up to the lowest of `lines` (roof lines, screen space) from the floor at `footY`, the
 * house's middle at `centreX`: { id, x, yTop, yBot, source: 'ladder', tiles: [{ sprite, x, y }] } (a climb
 * wall, as street-model.js wallsScreen; each tile's bottom centre), or null for no roof.
 */
export function roofLadder(lines, footY, { centreX = 0, id = 'roof-ladder' } = {}) {
  const roofs = (lines || []).filter((l) => l?.roof === true && Number.isFinite(l.y1) && l.y1 < footY);
  if (!roofs.length) return null;
  const low = roofs.reduce((a, b) => (b.y1 > a.y1 ? b : a));
  const lo = Math.min(low.x1, low.x2);
  const hi = Math.max(low.x1, low.x2);
  // Not up through a higher tier over that end (the Alakol 1's terrace runs under its upper block).
  const open = (x) => !roofs.some((l) => l !== low && l.y1 < low.y1 && x >= Math.min(l.x1, l.x2) && x <= Math.max(l.x1, l.x2));
  const ends = [hi - ROOF_LADDER.inset, lo + ROOF_LADDER.inset];
  const far = (x) => Math.abs(x - centreX);
  ends.sort((a, b) => (open(b) - open(a)) || (far(b) - far(a)));
  const x = Math.round(ends[0]);
  const n = Math.max(1, Math.ceil((footY - low.y1) / ROOF_LADDER.h));
  const tiles = Array.from({ length: n }, (_, i) => ({ sprite: i === 0 ? ROOF_LADDER.foot : ROOF_LADDER.rung, x, y: footY - i * ROOF_LADDER.h }));
  return { id, x, yTop: footY - n * ROOF_LADDER.h, yBot: footY, source: 'ladder', tiles };
}
