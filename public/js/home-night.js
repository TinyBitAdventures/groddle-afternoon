/**
 * HOMES AT NIGHT (ours, Austin 2026-12-08: "I don't think Glitch had night however I think this makes a
 * lot of sense to build. Let's build it under a feature flag to activate in a future release.")
 *
 * Glitch lit every room the same at every hour. Here a home's rooms (the house, Tower floors, the
 * apartment, treehouse rooms, group hall rooms and party spaces) darken with Ur's clock, as the streets
 * do (js/game-day.js daylightState, js/sky-clock.js), and the room's own lamps light them: each placed
 * lamp, fireplace, fire, firefly jar, LCD screen, fish tank and the Disco Ball gives a soft pool of light
 * in its own colour (js/home-night-lights-data.js, read from the art by tools/home-night/build.mjs), and
 * the windows show the night sky and let a little moonlight in.
 *
 * THE FLAG. On by default since v0.101.0 (HOME_NIGHT_DEFAULT; it shipped off in v0.100.0). The switch is
 * the same online and solo: localStorage['groddle.homeNight'] = 'off' or 'on' (a device setting, as
 * js/night-tint.js keeps its own), and in solo the QA parameter `?homenight=0` (or 1) wins
 * over it for the page (multiplayer strips every query, play/online/index.html). NIGHT TINT off (the
 * player turned the world's clock tint off) turns this off too.
 *
 * HOW IT DRAWS. A light map: the room's light where no lamp reaches (homeNightAmbient: warm at dusk and
 * dawn, cool blue at night, white by day) with every light added on it ('lighter'), painted on a small
 * canvas (a quarter of the room's size; lite: an eighth) and laid over the room's inside only with a
 * multiply blend (homeNightScope: under the top frame, over the floor frame's foot, past the yard's wall, or
 * the treehouse inside its log ring; a rim of open air round it in the Dametime atmosphere's own colour,
 * which steps aside for the map: homeNightGrid); the sky, the roof, the attic, the treehouse's logs and the
 * yard keep the world's night. It lies
 * between the room, its avatars and its front layers and the speech bubbles (game.js fxLayer), as the
 * Dametime atmosphere is. The same picture draws on WebGL and on Pixi's Canvas 2D fallback (multiply
 * there is the context's own, js/pixi-fixes.js installCanvasBlendSync). It is painted again only when
 * the lights, the room or the hour's light change (signature, checked four times a second), never per
 * frame. Over it each light has a small additive halo (its core glow; fires flicker and the Disco Ball
 * turns its colours, both still under reduced motion). Text in the room (name plates) is drawn after the
 * dark through a RenderLayer: text, bubbles and the interface are never darkened.
 *
 * PHONES. On a phone or in lite graphics (game.js LITE_MEMORY) the cheap version: the map at an eighth,
 * all room lights, no halos, no flicker.
 */

import { HOME_NIGHT_GLASS, HOME_NIGHT_LIGHTS } from './home-night-lights-data.js?v=aaed28e4';
import { isLoaded, textureFromUrl } from './textures.js?v=11bd5173';

export const HOME_NIGHT_STORAGE_KEY = 'groddle.homeNight';
/** Off until a release turns it on. */
export const HOME_NIGHT_DEFAULT = true;
export const HOME_NIGHT_PARAM = 'homenight';

/** PURE: stored or asked words as on (true), off (false) or nothing said (null). */
export function parseHomeNight(v) {
  if (v === true || v === 'on' || v === '1' || v === 'true') return true;
  if (v === false || v === 'off' || v === '0' || v === 'false') return false;
  return null;
}

/**
 * PURE: whether homes darken at night on this page: the solo QA parameter, else this device's setting,
 * else HOME_NIGHT_DEFAULT (off). `search` is the page's query (multiplayer's is always empty).
 */
export function homeNightFlag({ search = '', stored = null } = {}) {
  let asked = null;
  try { asked = parseHomeNight(new URLSearchParams(String(search || '')).get(HOME_NIGHT_PARAM)); } catch { asked = null; }
  if (asked !== null) return asked;
  const kept = parseHomeNight(stored);
  return kept !== null ? kept : HOME_NIGHT_DEFAULT;
}

/** This page's flag: { get, set(on) } (set keeps it on this device, for online QA). */
export function createHomeNightFlag({ win = globalThis } = {}) {
  const storage = (() => { try { return win?.localStorage || null; } catch { return null; } })();
  const read = () => { try { return storage?.getItem(HOME_NIGHT_STORAGE_KEY) ?? null; } catch { return null; } };
  let on = homeNightFlag({ search: win?.location?.search || '', stored: read() });
  return {
    get: () => on,
    set(v) {
      on = Boolean(v);
      try { storage?.setItem(HOME_NIGHT_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* not kept */ }
      return on;
    },
  };
}

/* ------------------------------------------------------------------ */
/* The clock                                                          */
/* ------------------------------------------------------------------ */

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The room's light where no lamp reaches, by game hour (0..24): white by day, warm as the sun goes
 * (17:30 to 20:00) and comes (5:00 to 7:45), cool blue at night. Keys between, eased (smoothstep). The
 * night key is dark enough for lamps to matter and light enough that an avatar is still read.
 */
export const AMBIENT_KEYS = Object.freeze([
  [0, [118, 126, 174]],
  [4.75, [118, 126, 174]],
  [5.75, [154, 144, 182]],
  [6.75, [230, 192, 172]],
  [7.75, [255, 255, 255]],
  [17.5, [255, 255, 255]],
  [18.75, [238, 200, 176]],
  [20, [172, 150, 178]],
  [21, [118, 126, 174]],
  [24, [118, 126, 174]],
]);

/** PURE: the ambient light [r, g, b] (0..255) at a game hour. */
export function homeNightAmbient(hour) {
  const h = ((Number(hour) % 24) + 24) % 24 || 0;
  for (let i = 1; i < AMBIENT_KEYS.length; i++) {
    const [h1, c1] = AMBIENT_KEYS[i];
    if (h <= h1) {
      const [h0, c0] = AMBIENT_KEYS[i - 1];
      const k = smooth(h0, h1, h);
      return c0.map((c, j) => Math.round(c + (c1[j] - c) * k));
    }
  }
  return [...AMBIENT_KEYS[AMBIENT_KEYS.length - 1][1]];
}

/**
 * DARK NIGHTS UNDERGROUND (#1755, I756; Austin 2026-12-23, Explainer dec-23-afternoon-calls, A). Ours, on
 * a player's ask: with its lights off a Bog apartment is really dark at night, light enough to find your way.
 * Lamps light the whole room a little as well as their own pool (bounce): LIT_ROOM full lamps' worth and
 * the room is as light as any other home at that hour.
 */
export const DEEP_NIGHT = Object.freeze([46, 51, 80]);
export const LIT_ROOM = 3;

/** PURE: how lit a room is by its lamps, 0 (none) to 1 (`list`: gather's rows; a window's moonlight is no lamp). */
export function litShare(list) {
  const sum = (list || []).reduce((n, { L }) => (L.kind === 'window' ? n : n + L.strength), 0);
  return Math.min(1, sum / LIT_ROOM);
}

/** PURE: an ambient light deepened toward DEEP_NIGHT at this night `level`, less the more its lamps are on (`lit`). */
export function deepenNight(ambient, level, lit = 0) {
  const k = Math.max(0, Math.min(1, level)) * (1 - Math.max(0, Math.min(1, lit)));
  return ambient.map((c, i) => Math.round(c * (1 - k + (k * DEEP_NIGHT[i]) / AMBIENT_KEYS[0][1][i])));
}

/** PURE: how dark the room is at a game hour, 0 by day to 1 at night (the ambient's lost brightness). */
export function homeNightLevel(hour) {
  const [r, g, b] = homeNightAmbient(hour);
  const night = AMBIENT_KEYS[0][1];
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return Math.round(Math.max(0, Math.min(1, (255 - luma([r, g, b])) / (255 - luma(night)))) * 1e4) / 1e4;
}

/**
 * PURE: where a place darkens, or null where it does not: { area, edge, shapes }. `area` { l, t, r, b } in
 * world px is the room's inside (±Infinity: no edge that side); `edge` the split scene's door to the open
 * air (js/sky-clock.js homePlaceAt's: -Infinity in a room); `shapes` (a room drawn as pictures) the
 * pictures whose outline is the inside, the dark being the area's part of them. Only the inside of a room
 * darkens: the sky over it, its roof top, a back yard, a balcony and anything else in the open air keep
 * the world's own night (the Dametime atmosphere, js/night-tint.js), so the dark never cuts across the sky
 * (Austin 2026-12-09: a vertical seam over a house's roof at 11:30 PM, and the avatar on the roof under
 * the dark with its lift).
 *
 * The places: a home scene's room (homePlace 'room': the house's rooms, Tower floors, group hall rooms),
 * the room past the open air of a split scene (the house past its back yard, the apartment and treehouse
 * past their balconies), and the party spaces (hub 108, the whole place). Never a place with its own light
 * (the birthday party and the interrogation room keep their own dark), a home street or any other street.
 *
 * The bounds come from the scene (homes-feature.js). A scene that knows its inside says so (`inside`:
 * { area, shapes, polys }: the apartment, the treehouse; `polys` outlines in world px, js/treehouse.js
 * treehouseInside). Else the room's shell (`room`, home-wallpaper.js roomPieces, drawn from houseX, houseY):
 * from its left end (in a split scene from the edge) to its right end, from the room's inside top
 * (`insideTop`: its top frame, or the floor above's) down to its floor frame's foot (`insideBottom`). The
 * house's outside keeps the world's night with the sky (Austin 2026-12-09: "I'd like the roofs to also stay
 * light as the outdoors"): the roof, the attic under it, the chimney, the basement, a Tower's dark cap.
 */
export function homeNightScope(street, { houseX, outsideX, houseY = 0, room = null, inside = null } = {}) {
  if (!street || street.ownLight) return null;
  const place = typeof street.homePlace === 'string' ? street.homePlace : null;
  // own-a-model-home: a model home of yours is drawn as a street is (homePlace 'street') and says its rooms the same way.
  if (place === null || (place === 'street' && inside?.hallway)) {
    // A street that is a room, or has rooms in it (`polys`: the model homes'), says so itself: a feature's homeNightInside.
    // `airy` rooms stand open to the street round them: they keep its night, and only their lamps lighten it.
    const rooms = (inside?.polys || []).filter((p) => Array.isArray(p) && p.length >= 6);
    if (inside?.hallway && inside?.area) return { area: homeNightArea(inside.area), edge: -Infinity, ...(inside.bounds ? { bounds: inside.bounds } : {}), ...(rooms.length ? { polys: rooms } : {}), ...(inside.airy ? { airy: true } : {}) };
    return place === null && String(street.hubId ?? '') === '108' ? { area: homeNightArea(), edge: -Infinity } : null;
  }
  if (place !== 'room' && place !== 'yard' && place !== 'balcony' && place !== 'bog_cellar') return null;
  let edge = -Infinity;
  if (place !== 'room' && place !== 'bog_cellar') {
    edge = Number.isFinite(outsideX) ? outsideX : houseX;
    if (!Number.isFinite(edge)) return null;
  }
  const shapes = (inside?.shapes || []).filter(Boolean);
  const polys = (inside?.polys || []).filter((p) => Array.isArray(p) && p.length >= 6);
  const mask = { ...(shapes.length ? { shapes } : {}), ...(polys.length ? { polys } : {}) };
  if (inside?.area) {
    return { area: homeNightArea(inside.area), edge, ...mask, ...(inside.deep ? { deep: true } : {}) };
  }
  const x0 = Number.isFinite(houseX) ? houseX : 0;
  const y0 = Number.isFinite(houseY) ? houseY : 0;
  const top = Number.isFinite(room?.insideTop) ? room.insideTop : Number.isFinite(room?.roofY) ? room.roofY : room?.top;
  const wide = Number.isFinite(room?.width);
  return {
    area: homeNightArea({
      l: Math.max(edge, wide ? x0 : -Infinity),
      t: Number.isFinite(top) ? y0 + top : -Infinity,
      r: wide ? x0 + room.width : Infinity,
      b: Number.isFinite(room?.insideBottom) ? y0 + room.insideBottom : Infinity,
    }),
    edge,
    ...mask,
  };
}

/** PURE: is an avatar's foot inside the dark: in the area, past the split scene's edge? A foot on the roof line stands outside. */
export function homeNightInside(scope, x, y) {
  return Boolean(scope) && x >= (Number.isFinite(scope.edge) ? scope.edge : -Infinity) && insideHomeNight(scope.area, x, y);
}

/** PURE: an area { l, t, r, b } with any side not given open (±Infinity). */
export function homeNightArea({ l = -Infinity, t = -Infinity, r = Infinity, b = Infinity } = {}) {
  return { l, t, r, b };
}

/** PURE: is the point (x, y) inside the dark? A foot on the roof line (y = t) stands outside it. */
export function insideHomeNight(area, x, y) {
  if (!area) return false;
  return x >= area.l && x <= area.r && y > area.t && y <= area.b;
}

/* ------------------------------------------------------------------ */
/* Lights                                                             */
/* ------------------------------------------------------------------ */

/**
 * Each kind's light: radius in world px, strength (0..1, the light map's lift at its centre), the halo's
 * strength, and whether it flickers. A ceiling lamp's pool is the widest and hangs below it.
 */
export const LIGHT_KINDS = Object.freeze({
  lamp: { radius: 190, strength: 1.0, halo: 0.32, flicker: false },
  fire: { radius: 220, strength: 1.0, halo: 0.34, flicker: true },
  glow: { radius: 170, strength: 0.78, halo: 0.24, flicker: false },
  screen: { radius: 175, strength: 0.68, halo: 0.16, flicker: false },
  disco: { radius: 300, strength: 0.78, halo: 0.2, flicker: false, turns: true },
  window: { radius: 220, strength: 0.55, halo: 0, flicker: false },
  // #1152 (ours, I413): an under-shelf light, a soft warm strip as wide as its shelf, shining down.
  strip: { radius: 135, strength: 0.7, halo: 0.2, flicker: false, stretch: true },
});
/** The under-shelf strip's colour (a warm white) and how far below the shelf's bottom its pool sits (share of its radius). */
export const STRIP_COLOR = 0xffe6bc;
const STRIP_DROP = 0.45;
/** Lights for made (non-CC0) room pieces not indexed by tools/home-night/build.mjs. */
const MADE_LIGHTS = Object.freeze({
  library_furniture_lamp: Object.freeze(['lamp', 'art', 0.5, 0.32, 0xffe59a]),
});
const CLASS_RADIUS = Object.freeze({
  furniture_ceilinglamp: 320,
  furniture_floorlamp: 275,
  furniture_walllamp: 235,
  furniture_tablelamp: 215,
  library_furniture_lamp: 245,
  furniture_tabledeco: 165,
  furniture_roomdeco: 165, // the Lab's Fire Egg, as big as the Firebog Fire Bowl
});
/** How far below its source a light's pool sits, as a share of its radius (lamps light down). */
const CLASS_DROP = Object.freeze({ furniture_ceilinglamp: 0.3, furniture_walllamp: 0.12, furniture_largewindow: 0.35, furniture_smallwindow: 0.35 });

/** PURE: a piece's light, or null when it gives none: { kind, frame, fx, fy, color, radius, strength, halo, flicker, drop }. */
export function lightFor(classTsid, upgradeId = '') {
  const row = (upgradeId && HOME_NIGHT_LIGHTS[`${classTsid}/${upgradeId}`])
    || HOME_NIGHT_LIGHTS[classTsid]
    || MADE_LIGHTS[classTsid]
    || (classTsid === 'furniture_lamp' ? HOME_NIGHT_LIGHTS.furniture_ceilinglamp : null);
  if (!row) return null;
  const [kind, frame, fx, fy, color] = row;
  const k = LIGHT_KINDS[kind];
  if (!k) return null;
  const radius = kind === 'lamp' || kind === 'fire' ? CLASS_RADIUS[classTsid] || k.radius : k.radius;
  return { kind, frame, fx, fy, color, radius, strength: k.strength, halo: k.halo, flicker: k.flicker, turns: Boolean(k.turns), drop: CLASS_DROP[classTsid] || 0 };
}

/** PURE: an under-shelf light (#1152, I413): lit from the piece's bottom middle, its pool below and as wide as the piece. */
export function stripLight() {
  const k = LIGHT_KINDS.strip;
  return { kind: 'strip', frame: 'art', fx: 0.5, fy: 1, color: STRIP_COLOR, radius: k.radius, strength: k.strength, halo: k.halo, flicker: false, turns: false, drop: STRIP_DROP, stretch: true };
}

/**
 * PURE (#1152, I412): a light at a dimmer level (0..1; js/home-lights.js): its pool's strength and its halo
 * scale by it (before the map's soft ceiling), or null when it is off. A window has no switch.
 * #1755: by its square, so each step shows: the map's soft ceiling had pressed Full, Bright and Soft into
 * nearly one brightness (212, 208 and 200 of 255 under the lamp; now 212, 203 and 179).
 */
export function dimmedLight(light, level = 1) {
  if (!light) return null;
  if (light.kind === 'window') return light;
  const k = Number.isFinite(Number(level)) ? Math.max(0, Math.min(1, Number(level))) : 1;
  if (k <= 0) return null;
  return { ...light, strength: light.strength * k * k, halo: light.halo * k * k, level: k };
}

/** A window's night glass picture, or null. */
export const glassFor = (classTsid) => HOME_NIGHT_GLASS[classTsid] || null;

/** The pieces drawn in rooms that give light (markHomeLight). */
const lights = new Set();
/** Whether this page darkens homes (game.js sets it from the flag at boot); off, markHomeLight does nothing. */
let enabled = false;
export function enableHomeNight(on) {
  enabled = Boolean(on);
  if (!enabled) lights.clear();
}

/**
 * homes-feature furnitureView: a placed piece that gives light says so (box.homeLight). Nothing at all
 * while the flag is off: no mark, no registry, no picture loaded. A window's night glass is made by the
 * view the first time the room darkens. #1152: `level` is the piece's dimmer (js/home-lights.js; 0, Off,
 * marks nothing), `under` its under-shelf light (a strip in place of a light of its own). homelights: `light`
 * a light of the piece's own, as lightFor's (the Glitchmas Tree keepsake's while lit, made art with no row here).
 */
export function markHomeLight(PIXI, box, spr, classTsid, upgradeId = '', { level = 1, under = false, outdoor = false, light: own = null } = {}) {
  if (!enabled || !box || !spr) return null;
  const light = dimmedLight(own || (under ? stripLight() : lightFor(classTsid, upgradeId)), level);
  if (!light) return null;
  box.homeLight = { ...light, sprite: spr, glassPath: glassFor(classTsid), ...(outdoor ? { outdoor: true } : {}) };
  if (lights.size > 256) liveLights();
  lights.add(box);
  return box.homeLight;
}

/** A window's night glass over its picture, hidden until shown (made once per piece). */
function glassOf(PIXI, box) {
  const L = box.homeLight;
  if (!L.glassPath || L.glass === null) return null;
  if (L.glass && !L.glass.destroyed) return L.glass;
  const spr = L.sprite;
  if (!spr || spr.destroyed || !PIXI?.Sprite) return (L.glass = null);
  const g = new PIXI.Sprite(textureFromUrl(L.glassPath));
  g.label = 'home-night-glass';
  g.eventMode = 'none';
  g.anchor.copyFrom(spr.anchor);
  g.scale.copyFrom(spr.scale);
  g.x = spr.x;
  g.y = spr.y;
  g.alpha = 0;
  box.addChildAt(g, box.getChildIndex(spr) + 1);
  L.glass = g;
  return g;
}

/**
 * #1189 (ours, js/home-campfire.js): a light out in the open air (a Camp Fire Pit in the yard, markHomeLight's
 * `outdoor`) glows over the world's night: no room's light map reaches it, so a warm pool (`pool`: its size as
 * a share of the light's radius, its strength at full night) lies over the yard round it with the room lights'
 * own halo over that, both added on the Dametime atmosphere, as a lamp's pool and halo light a room.
 */
export const OUTDOOR_POOL = Object.freeze({ size: 2.4, strength: 0.42, lift: 0.3 });

/** The registered pieces still drawn (destroyed ones leave). */
export function liveLights() {
  for (const box of lights) if (box.destroyed || !box.homeLight) lights.delete(box);
  return [...lights];
}

/* ------------------------------------------------------------------ */
/* The view                                                           */
/* ------------------------------------------------------------------ */

const SCALE = 4;
const LITE_SCALE = 8;
const CHECK_MS = 250;
const TEXT_SCAN_MS = 500;

const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** PURE: a light's colour scaled for the map at this level (0..255 channels). */
export function lightInk(color, strength, level) {
  const k = Math.max(0, Math.min(1, strength * level));
  return rgb(color).map((c) => Math.round(c * k));
}

/**
 * Light balance (Austin 2026-12-10: "balance the light inside so that the room doesn't get so washed out").
 * Lights add on the map, so a room with many lamps reached full daylight (the map's white) and the halos
 * pushed past it into a hazy white. At full night the map now eases toward NIGHT_LIGHT_CAP instead of white:
 * values up to the knee are untouched (the dark and a single lamp's falloff), brighter ones bend smoothly
 * toward the cap, so lamps still read as warm pools on a room that stays evening. Both ease back to white as
 * night fades (level 0), so dusk and dawn have no step.
 */
export const NIGHT_LIGHT_CAP = 212;
export const NIGHT_LIGHT_KNEE = 150;

/** PURE: the brightest channel a map pixel may reach and the knee where the bend starts, at this night level. */
export function nightLightCeiling(level) {
  const k = Math.max(0, Math.min(1, level));
  return { cap: 255 - (255 - NIGHT_LIGHT_CAP) * k, knee: 255 - (255 - NIGHT_LIGHT_KNEE) * k };
}

/**
 * PURE: the ceiling of rooms open to the air (homeNightScope's `airy`): the world's own night is their dark, lighter than a
 * home's, so the knee stands on it (a room with no lamp near is as light as the yard beside it, with no edge between) and
 * the cap leaves its lamps room to show.
 */
export const AIRY_LIFT = 44;
export function airyCeiling(ambient, level) {
  const { cap, knee } = nightLightCeiling(level);
  const floor = Math.max(...ambient);
  return { cap: Math.min(255, Math.max(cap, floor + AIRY_LIFT)), knee: Math.max(knee, floor) };
}

/** PURE: one map value (its brightest channel, 0..255+) after the soft ceiling. */
export function softLight(v, { cap, knee }) {
  if (v <= knee || cap <= knee) return Math.min(v, cap);
  const room = cap - knee;
  return knee + room * (1 - Math.exp(-(v - knee) / room));
}

/** Bend a light map's room rectangle in place (hue kept: all three channels scale by the brightest one's bend). */
export function balanceLight(px, ceiling) {
  for (let i = 0; i < px.length; i += 4) {
    const m = Math.max(px[i], px[i + 1], px[i + 2]);
    if (m <= ceiling.knee) continue;
    const f = softLight(m, ceiling) / m;
    px[i] = Math.round(px[i] * f);
    px[i + 1] = Math.round(px[i + 1] * f);
    px[i + 2] = Math.round(px[i + 2] * f);
  }
  return px;
}

/**
 * PURE: each light's halo share when lights crowd: a halo alone keeps its full strength; lights whose halos
 * overlap (centres closer than the larger halo's size) share the glow, 1/sqrt(1 + overlapping neighbours), so
 * a lamp cluster glows like one bright corner instead of stacking into haze.
 */
export function haloShares(list) {
  return list.map((a) => {
    let n = 0;
    for (const b of list) {
      if (b === a) continue;
      const reach = Math.max(a.L.radius, b.L.radius) * 0.9;
      if (Math.hypot(a.src.x - b.src.x, a.src.y - b.src.y) < reach) n++;
    }
    return 1 / Math.sqrt(1 + n);
  });
}

/** How far past the scene's bounds an open side of the light map reaches at least (the camera's own reach over the top is in bounds.t). */
const MAP_MARGIN = Object.freeze({ side: 200, top: 400, bottom: 200 });
/** The open air's texels the map keeps past each edge of the room (the soft step's outer side). */
const MAP_PAD = 2;

/**
 * PURE: the light map's grid over a room. The map covers the area (an open side as far past the scene's
 * bounds as the camera can see, `reach`) and MAP_PAD texels of open air round its edges, painted in the
 * Dametime atmosphere's own colour (outsideInk; game.js keeps the atmosphere off what the map covers, so
 * those match it exactly). Each axis is cut into texels of about `scale` px whose middles land on the
 * area's edges: the edge texel is the open air's, the next one in the room's, so the soft step between
 * them (the texture's linear filter, one texel: 4 px, lite 8) lies wholly inside the room and nothing over
 * the roof line or past the house's wall darkens. Null when the area has no room in view. { x, y } each
 * { origin, step, count, dark0, dark1, lo, hi }: texel i spans origin + i * step, the dark texels are
 * dark0 .. dark1 - 1, lo .. hi the area inside the map.
 */
export function homeNightGrid(area, bounds, scale, reach = null) {
  const a = area || homeNightArea();
  const far = (near, see) => Math.max(near, Math.ceil((Number(see) || 0) / 100) * 100);
  const axis = (a0, a1, s0, s1) => {
    const lo = Math.max(a0, s0);
    const hi = Math.min(a1, s1);
    if (!(hi - lo >= 2 * scale)) return null;
    const realLo = a0 > s0;
    const realHi = a1 < s1;
    const n = Math.max(2, Math.round((hi - lo) / scale));
    const step = (hi - lo) / n;
    const before = realLo ? MAP_PAD - 1 : 0;
    const after = realHi ? MAP_PAD - 1 : 0;
    return { origin: lo - step / 2 - before * step, step, count: before + n + 1 + after, dark0: before + (realLo ? 1 : 0), dark1: before + n + (realHi ? 0 : 1), lo, hi };
  };
  const x = axis(a.l, a.r, bounds.l - far(MAP_MARGIN.side, reach?.x), bounds.r + far(MAP_MARGIN.side, reach?.x));
  const y = axis(a.t, a.b, bounds.t - far(MAP_MARGIN.top, reach?.y), bounds.b + far(MAP_MARGIN.bottom, reach?.y));
  return x && y ? { x, y } : null;
}

/** PURE: the colour a multiply layer of `color` at `opacity` darkens by (the Dametime atmosphere's), 0..255. */
export function outsideInk(color = [255, 255, 255], opacity = 0) {
  const a = Math.max(0, Math.min(1, Number(opacity) || 0));
  return [0, 1, 2].map((i) => Math.round(255 * (1 - a) + a * Math.max(0, Math.min(255, Number(color[i]) || 0))));
}

/** A soft round spot (white at the middle to clear at the edge), shared by every halo and lift. */
function spotTexture(doc, makeTexture) {
  const c = doc.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return makeTexture(c);
}

/** Is `obj` drawn inside `root`? */
function under(obj, root) {
  for (let p = obj, n = 0; p && n < 40; p = p.parent, n++) {
    if (p === root) return true;
    if (p.visible === false) return false;
  }
  return false;
}

/** Is obj still in root's tree (shown or not)? A place change takes things off without destroying them. */
function inTree(obj, root) {
  for (let p = obj, n = 0; p && n < 64; p = p.parent, n++) if (p === root) return true;
  return false;
}

/**
 * The view over a room: create once with the world container and the layer the dark goes under (game.js
 * fxLayer: speech and effects stay over it). update() every frame (cheap: it repaints only on change).
 */
export function createHomeNightView({ PIXI, world, before, doc = globalThis.document, now = () => performance.now(), makeTexture = (c) => PIXI.Texture.from(c) } = {}) {
  const host = new PIXI.Container();
  host.label = 'home-night';
  host.eventMode = 'none';
  host.visible = false;
  const dark = new PIXI.Sprite(PIXI.Texture.EMPTY);
  dark.label = 'home-night-dark';
  dark.blendMode = 'multiply';
  dark.eventMode = 'none';
  const halos = new PIXI.Container();
  halos.label = 'home-night-halos';
  const lifts = new PIXI.Container();
  lifts.label = 'home-night-lifts';
  // #1189: the open air's lights (a Camp Fire Pit in the yard): their pools under the halos.
  const pools = new PIXI.Container();
  pools.label = 'home-night-pools';
  host.addChild(dark, pools, halos, lifts);
  const text = typeof PIXI.RenderLayer === 'function' ? new PIXI.RenderLayer() : null;
  if (text) text.label = 'home-night-text';
  const at = before && world.children.includes(before) ? world.getChildIndex(before) : world.children.length;
  world.addChildAt(host, at);
  if (text) world.addChildAt(text, at + 1);

  let canvas = null;
  let tex = null;
  let spot = null;
  let sig = '';
  let checkAt = -Infinity;
  let textAt = -Infinity;
  const attached = new Set();
  let shown = [];
  const st = { active: false, level: 0, lights: 0, glass: 0, points: [], paints: 0, paintMs: 0, lite: false, scale: SCALE, text: 0, area: null, rect: null, size: '', lifts: 0, shapes: 0, outdoor: 0 };

  function spotTex() {
    if (!spot) spot = spotTexture(doc, makeTexture);
    return spot;
  }

  /** Each light's world point, colour and size this moment (#1152: phones/lite keep all room lights too). */
  function gather(inner, outdoor = null) {
    const out = [];
    for (const box of liveLights()) {
      const L = box.homeLight;
      if (!under(box, world)) continue;
      const spr = L.frame === 'lit' && box.lit && !box.lit.destroyed ? box.lit : L.sprite;
      if (!spr || spr.destroyed) continue;
      const b = spr.getLocalBounds();
      const p = world.toLocal(spr.toGlobal({ x: b.minX + L.fx * (b.maxX - b.minX), y: b.minY + L.fy * (b.maxY - b.minY) }));
      const y = p.y + L.radius * L.drop;
      // Only a light inside the room: one out in the open air (the yard, the balcony) lights nothing here;
      // #1189: a piece set out in the yard glows there instead (its pool and halo, syncPools).
      if (p.x < inner.l || p.x > inner.r || p.y < inner.t || p.y > inner.b) {
        if (L.outdoor && outdoor) outdoor.push({ x: Math.round(p.x), y: Math.round(p.y), src: { x: Math.round(p.x), y: Math.round(p.y) }, L, box, span: 0 });
        continue;
      }
      // #1152: an under-shelf strip is as wide as its piece (world px).
      const span = L.stretch ? Math.round(Math.abs(world.toLocal(spr.toGlobal({ x: b.maxX, y: b.maxY })).x - world.toLocal(spr.toGlobal({ x: b.minX, y: b.maxY })).x)) : 0;
      out.push({ x: Math.round(p.x), y: Math.round(y), src: { x: Math.round(p.x), y: Math.round(p.y) }, L, box, span });
    }
    return out;
  }

  /** World px to the map's texels. */
  const mapPoint = (obj, x, y, grid) => {
    const p = world.toLocal(obj.toGlobal({ x, y }));
    return [(p.x - grid.x.origin) / grid.x.step, (p.y - grid.y.origin) / grid.y.step];
  };

  /** Fill world-px polygons (scope.polys: the treehouse's room inside its log ring) on `ctx` in map texels. */
  function drawPolys(ctx, polys, grid) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fff';
    let drawn = 0;
    for (const pts of polys) {
      ctx.beginPath();
      for (let i = 0; i + 1 < pts.length; i += 2) {
        const x = (pts[i] - grid.x.origin) / grid.x.step;
        const y = (pts[i + 1] - grid.y.origin) / grid.y.step;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      drawn++;
    }
    return drawn;
  }

  /**
   * The room art's own alpha on `ctx` in the map's texels: every loaded sprite under a shape (scope.shapes)
   * drawn into the mask with 'lighter' so adjacent tiles on fractional texels sum coverage to 1.0 (no
   * vertical seams between wallpaper segments) while open holes stay 0. Returns how many pictures were drawn
   * (a picture that loads later paints again).
   */
  function drawShapes(ctx, shapes, grid) {
    let drawn = 0;
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    const walk = (o) => {
      if (!o || o.destroyed || o.visible === false) return;
      const tx = o.texture;
      const src = tx?.source;
      const res = src?.resource;
      if (tx && tx !== PIXI.Texture.EMPTY && res && isLoaded(tx) && src.width > 0 && tx.frame?.width > 0 && typeof o.getLocalBounds === 'function') {
        const pic = smallPic(tx);
        if (pic) {
          const b = o.getLocalBounds();
          const [x0, y0] = mapPoint(o, b.minX, b.minY, grid);
          const [x1, y1] = mapPoint(o, b.maxX, b.minY, grid);
          const [x2, y2] = mapPoint(o, b.minX, b.maxY, grid);
          ctx.setTransform(x1 - x0, y1 - y0, x2 - x0, y2 - y0, x0, y0);
          try {
            ctx.drawImage(pic.image, pic.sx, pic.sy, pic.sw, pic.sh, 0, 0, 1, 1);
            drawn++;
          } catch { /* not drawable yet */ }
        }
      }
      for (const c of o.children || []) if (c !== o.mask) walk(c);
    };
    ctx.fillStyle = '#fff';
    for (const s of shapes) walk(s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = prevOp;
    return drawn;
  }

  /**
   * A shape's picture small (twice the map's detail at most), made once off the main thread
   * (createImageBitmap) for huge full-scene art: drawing the treehouse's 2706 x 1474 backdrop into the map
   * on every paint took 80 ms; smaller room pieces (wallpaper tiles, frames) draw directly on the first
   * paint with no delay. Null while a large bitmap is being cut (the next frame paints once it resolves).
   */
  const SMALL_PIC_PX = 600_000;
  const pics = new Map();
  function smallPic(tx) {
    const src = tx.source;
    const res = src.resource;
    const k = (res.width || src.pixelWidth || src.width) / src.width;
    const f = tx.frame;
    const whole = { image: res, sx: f.x * k, sy: f.y * k, sw: f.width * k, sh: f.height * k };
    const make = globalThis.createImageBitmap;
    if (typeof make !== 'function' || whole.sw * whole.sh <= SMALL_PIC_PX) return whole;
    const key = `${src.uid}:${f.x},${f.y},${f.width},${f.height}`;
    const got = pics.get(key);
    if (got) return got.image ? got : null;
    const entry = { image: null };
    pics.set(key, entry);
    const w = Math.max(1, Math.min(1024, Math.round(f.width / 2)));
    const h = Math.max(1, Math.min(1024, Math.round(f.height / 2)));
    Promise.resolve()
      .then(() => make(res, whole.sx, whole.sy, whole.sw, whole.sh, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' }))
      .then((bmp) => { Object.assign(entry, { image: bmp, sx: 0, sy: 0, sw: bmp.width, sh: bmp.height }); checkAt = -Infinity; })
      .catch(() => { Object.assign(entry, whole); checkAt = -Infinity; });
    if (pics.size > 64) {
      const [old, gone] = pics.entries().next().value;
      pics.delete(old);
      gone.image?.close?.();
    }
    return null;
  }

  /** Signature of the shapes' loaded textures and readiness (repaints on load or wallpaper swap). */
  function shapesSig(shapes) {
    let n = 0;
    let hash = 0;
    const mix = (v) => { hash = ((hash * 33) ^ v) >>> 0; };
    const walk = (o) => {
      if (!o || o.destroyed || o.visible === false) return;
      const tx = o.texture;
      if (tx && tx !== PIXI.Texture.EMPTY && tx.source?.resource && isLoaded(tx)) {
        const src = tx.source;
        const res = src.resource;
        const k = (res.width || src.pixelWidth || src.width) / src.width;
        const f = tx.frame;
        const big = typeof globalThis.createImageBitmap === 'function' && (f.width * k) * (f.height * k) > SMALL_PIC_PX;
        const pic = big ? pics.get(`${src.uid}:${f.x},${f.y},${f.width},${f.height}`) : true;
        const ready = pic && (pic === true || pic.image) ? 2 : 1;
        n += ready;
        mix(src.uid || 0);
        mix(Math.round(f.width));
        mix(Math.round(f.height));
        mix(ready);
      }
      for (const c of o.children || []) if (c !== o.mask) walk(c);
    };
    for (const s of shapes) walk(s);
    return `${n}:${hash.toString(36)}`;
  }

  let maskCanvas = null;
  let lightCanvas = null;
  const scratch = (c, w, h) => {
    if (!c || c.width !== w || c.height !== h) {
      c = doc.createElement('canvas');
      c.width = w;
      c.height = h;
    }
    return c;
  };

  function paint(list, ambient, outside, level, grid, shapes = null, polys = null, ceiling = nightLightCeiling(level)) {
    const t0 = now();
    const { x: gx, y: gy } = grid;
    const w = gx.count;
    const h = gy.count;
    if (!canvas || canvas.width !== w || canvas.height !== h) {
      canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const old = tex;
      tex = makeTexture(canvas);
      dark.texture = tex;
      old?.destroy(true);
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const out = `rgb(${outside.join(',')})`;
    const rx = gx.dark0;
    const ry = gy.dark0;
    const rw = gx.dark1 - gx.dark0;
    const rh = gy.dark1 - gy.dark0;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = out;
    ctx.fillRect(0, 0, w, h);
    // #1150: a room masked by its own art alpha (shapes) and/or inside outline (polys): the room's light
    // is painted on its own canvas, kept only inside the mask (intersected with area, and with polys when
    // both are given), then laid on the open air; open doorways and windows stay plain outdoor night.
    const masked = Boolean(shapes || polys);
    let lit = ctx;
    if (masked) {
      maskCanvas = scratch(maskCanvas, w, h);
      const m = maskCanvas.getContext('2d', { willReadFrequently: true }) || maskCanvas.getContext('2d');
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, w, h);
      st.shapes = shapes ? drawShapes(m, shapes, grid) : drawPolys(m, polys, grid);
      m.globalCompositeOperation = 'destination-in';
      m.fillStyle = '#fff';
      m.fillRect(rx, ry, rw, rh);
      m.globalCompositeOperation = 'source-over';
      lightCanvas = scratch(lightCanvas, w, h);
      lit = lightCanvas.getContext('2d', { willReadFrequently: true }) || lightCanvas.getContext('2d');
      lit.setTransform(1, 0, 0, 1, 0, 0);
      lit.globalCompositeOperation = 'source-over';
      lit.clearRect(0, 0, w, h);
      if (shapes && polys) {
        st.shapes += drawPolys(lit, polys, grid);
        m.globalCompositeOperation = 'destination-in';
        m.drawImage(lightCanvas, 0, 0);
        m.globalCompositeOperation = 'source-over';
        lit.clearRect(0, 0, w, h);
      }
    } else {
      st.shapes = 0;
    }
    lit.fillStyle = `rgb(${ambient.join(',')})`;
    lit.fillRect(rx, ry, rw, rh);
    lit.globalCompositeOperation = 'lighter';
    const unit = (gx.step + gy.step) / 2;
    for (const { x, y, L, span } of list) {
      const [r, g, b] = lightInk(L.color, L.strength, level);
      const cx = (x - gx.origin) / gx.step;
      const cy = (y - gy.origin) / gy.step;
      const rad = L.radius / unit;
      // #1152: an under-shelf strip's pool is an ellipse as wide as its shelf (and a little past each end).
      const sx = span > 0 && typeof lit.setTransform === 'function' ? Math.max(1, (span / 2 + L.radius * 0.55) / L.radius) : 1;
      if (sx !== 1) lit.setTransform(sx, 0, 0, 1, cx * (1 - sx), 0);
      const grad = lit.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgb(${r},${g},${b})`);
      grad.addColorStop(0.35, `rgba(${r},${g},${b},0.85)`);
      grad.addColorStop(0.7, `rgba(${r},${g},${b},0.38)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      lit.fillStyle = grad;
      lit.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      if (sx !== 1) lit.setTransform(1, 0, 0, 1, 0, 0);
    }
    st.balanced = 0;
    if (list.length && typeof lit.getImageData === 'function') {
      // The soft ceiling over the room's rectangle (painted only when the lights change, so cheap).
      const x0 = Math.max(0, Math.floor(rx));
      const y0 = Math.max(0, Math.floor(ry));
      const bw = Math.min(w, Math.ceil(rx + rw)) - x0;
      const bh = Math.min(h, Math.ceil(ry + rh)) - y0;
      if (bw > 0 && bh > 0) {
        lit.globalCompositeOperation = 'source-over';
        const img = lit.getImageData(x0, y0, bw, bh);
        balanceLight(img.data, ceiling);
        lit.putImageData(img, x0, y0);
        st.balanced = bw * bh;
      }
    }
    if (masked) {
      lit.globalCompositeOperation = 'destination-in';
      lit.drawImage(maskCanvas, 0, 0);
      lit.globalCompositeOperation = 'source-over';
      ctx.drawImage(lightCanvas, 0, 0);
    }
    // The open air round the room again: a lamp's pool stops at the room's walls and roof line.
    ctx.globalCompositeOperation = 'source-over';
    if (list.length && !masked) {
      ctx.fillStyle = out;
      ctx.fillRect(0, 0, w, ry);
      ctx.fillRect(0, ry + rh, w, h - ry - rh);
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, w - rx - rw, rh);
    }
    tex.source.update();
    dark.x = gx.origin;
    dark.y = gy.origin;
    dark.width = w * gx.step;
    dark.height = h * gy.step;
    st.rect = { x: dark.x, y: dark.y, w: w * gx.step, h: h * gy.step };
    st.paints++;
    st.paintMs = Math.round((now() - t0) * 100) / 100;
  }

  function syncHalos(list, level, lite) {
    const want = lite ? [] : list.filter((l) => l.L.halo > 0);
    while (halos.children.length > want.length) halos.removeChildAt(halos.children.length - 1).destroy();
    while (halos.children.length < want.length) {
      const s = new PIXI.Sprite(spotTex());
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.eventMode = 'none';
      halos.addChild(s);
    }
    const share = haloShares(want);
    want.forEach((l, i) => {
      const s = halos.children[i];
      s.x = l.src.x;
      s.y = l.src.y;
      s.tint = l.L.color;
      s.baseAlpha = l.L.halo * level * share[i];
      s.alpha = s.baseAlpha;
      s.flicker = l.L.flicker;
      s.turns = l.L.turns;
      s.seed = (l.src.x * 7 + l.src.y * 13) % 97;
      s.width = s.height = l.L.radius * 0.9;
      // #1152: an under-shelf strip's halo is a thin glow along the shelf's underside.
      if (l.span > 0) {
        s.width = l.span * 1.1;
        s.height = l.L.radius * 0.3;
        s.y = l.src.y + s.height * 0.22;
      }
      s.baseSize = s.width;
    });
    shown = want;
  }

  /**
   * #1189: each outdoor light's pool (a soft warm spot over the ground round it, wider than tall) and its halo
   * (the room lights' own, over its source), added on the world's night. Phones and lite keep the pool (it is
   * the only light out there), without the halo or the flicker, as lite keeps a room's map without halos.
   */
  function syncPools(list, level, lite) {
    const want = list.length * (lite ? 1 : 2);
    while (pools.children.length > want) pools.removeChildAt(pools.children.length - 1).destroy();
    while (pools.children.length < want) {
      const s = new PIXI.Sprite(spotTex());
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.eventMode = 'none';
      pools.addChild(s);
    }
    list.forEach((l, i) => {
      const pool = pools.children[i * (lite ? 1 : 2)];
      pool.x = l.src.x;
      pool.y = l.src.y + l.L.radius * OUTDOOR_POOL.lift;
      pool.tint = l.L.color;
      pool.width = l.L.radius * OUTDOOR_POOL.size;
      pool.height = l.L.radius * OUTDOOR_POOL.size * 0.62;
      pool.baseAlpha = OUTDOOR_POOL.strength * l.L.strength * level;
      pool.alpha = pool.baseAlpha;
      pool.flicker = !lite && l.L.flicker;
      pool.seed = (l.src.x * 5 + l.src.y * 11) % 89;
      pool.baseSize = pool.width;
      pool.baseH = pool.height;
      if (lite) return;
      const halo = pools.children[i * 2 + 1];
      halo.x = l.src.x;
      halo.y = l.src.y;
      halo.tint = l.L.color;
      halo.width = halo.height = l.L.radius * 0.9;
      halo.baseAlpha = l.L.halo * level;
      halo.alpha = halo.baseAlpha;
      halo.flicker = l.L.flicker;
      halo.seed = (l.src.x * 7 + l.src.y * 13) % 97;
      halo.baseSize = halo.width;
      halo.baseH = halo.height;
    });
  }

  /** Fire flickers, the Disco Ball turns its colours: halos only, the map stays (never under reduced motion). */
  function animate(t, reduced) {
    if (reduced) return;
    // #1189: an outdoor fire's pool and halo flicker as a hearth's halo does.
    for (const s of pools.children) {
      if (!s.flicker) continue;
      const f = 0.82 + 0.1 * Math.sin(t / 97 + s.seed) + 0.08 * Math.sin(t / 41 + s.seed * 3);
      s.alpha = s.baseAlpha * f;
      s.width = s.baseSize * (0.96 + 0.04 * f);
      s.height = s.baseH * (0.96 + 0.04 * f);
    }
    for (const s of halos.children) {
      if (s.flicker) {
        const f = 0.82 + 0.1 * Math.sin(t / 97 + s.seed) + 0.08 * Math.sin(t / 41 + s.seed * 3);
        s.alpha = s.baseAlpha * f;
        s.width = s.height = s.baseSize * (0.96 + 0.04 * f);
      } else if (s.turns) {
        const hue = ((t / 4000 + s.seed / 97) % 1) * 6;
        const c = [0, 0, 0].map((_, j) => Math.round(255 * (0.55 + 0.45 * Math.max(0, Math.min(1, Math.abs(((hue + j * 2) % 6) - 3) - 1)))));
        s.tint = (c[0] << 16) | (c[1] << 8) | c[2];
      }
    }
  }

  /** Avatar lift halo removed: avatars read cleanly against the lighter indoor ambient without a blurry blob. */
  function syncLifts() {
    st.lifts = 0;
    while (lifts.children.length) lifts.removeChildAt(lifts.children.length - 1).destroy();
  }

  /** Name plates and any other words in the room draw after the dark (a Text and the plate before it). */
  function liftText(roots) {
    if (!text) return;
    // #1827: a Pixi v8 RenderLayer only renders children in its own RenderGroup; never attach across
    // a RenderGroup boundary (e.g. a filtered container) or Pixi skips them in both groups.
    const layerGroup = text.renderGroup || text.parentRenderGroup;
    for (const root of roots) {
      if (!root || root.destroyed) continue;
      const stack = [root];
      while (stack.length) {
        const o = stack.pop();
        if (!o || o.destroyed || o === host) continue;
        const isText = o instanceof PIXI.Text || (PIXI.BitmapText && o instanceof PIXI.BitmapText) || (PIXI.HTMLText && o instanceof PIXI.HTMLText);
        if (isText) {
          if (layerGroup && o.parentRenderGroup && o.parentRenderGroup !== layerGroup) continue;
          if (!attached.has(o)) {
            text.attach(o);
            attached.add(o);
            // #2236: a Text placed directly on a textRoot (e.g. #2187 gardenTag on entityLayer) has no
            // sibling nameplate backing Graphics; only lift a preceding Graphics inside a label container.
            const sibs = o.parent && o.parent !== root ? (o.parent.children || []) : [];
            const prev = sibs[sibs.indexOf(o) - 1];
            if (prev instanceof PIXI.Graphics && !attached.has(prev) && (!layerGroup || !prev.parentRenderGroup || prev.parentRenderGroup === layerGroup)) {
              text.detach?.(o);
              text.attach(prev, o);
              attached.add(prev);
            }
          }
          continue;
        }
        if (o.children?.length) for (const c of o.children) stack.push(c);
      }
    }
    releaseGone();
  }

  /**
   * #1157: words taken out of the world without being destroyed (a place change empties the entity layer,
   * decorating rebuilds a room) are let go, so the layer never draws them where they no longer are nor keeps
   * them in memory. Checked every frame (a few dozen labels: cheap), so a new place never shows the old ones.
   */
  function releaseGone() {
    for (const o of attached) {
      if (o.destroyed) attached.delete(o);
      else if (!inTree(o, world)) {
        text.detach(o);
        attached.delete(o);
      }
    }
    st.text = attached.size;
  }

  function dropText() {
    if (!text) return;
    for (const o of attached) if (!o.destroyed) text.detach(o);
    attached.clear();
    st.text = 0;
  }

  function off() {
    if (!st.active) return;
    st.active = false;
    host.visible = false;
    for (const box of liveLights()) if (box.homeLight.glass && !box.homeLight.glass.destroyed) box.homeLight.glass.visible = false;
    dropText();
    sig = '';
    st.rect = null;
  }

  /**
   * opts: { active, hour, scope (homeNightScope's { area, edge, shapes }; none: the whole place), bounds:
   * { l, r, t, b }, reach: { x, y } (how far the camera sees past the bounds), outside: { color, opacity }
   * (the Dametime atmosphere the open air keeps), avatars: [{ x, y }], lite, reducedMotion, textRoots:
   * containers whose words stay undarkened, noLights: the dark alone (QA) }.
   * The state's `rect` is what the map covers (game.js shapeAtmosphere keeps the atmosphere off it).
   */
  function update(opts = {}) {
    const t = now();
    const level = opts.active ? homeNightLevel(opts.hour) : 0;
    if (!opts.active || level < 0.01) {
      off();
      st.level = level;
      return st;
    }
    const lite = Boolean(opts.lite);
    const scope = opts.scope || { area: homeNightArea(), edge: -Infinity };
    const area = scope.area || homeNightArea();
    const shapes = scope.shapes?.length ? scope.shapes : null;
    const polys = scope.polys?.length ? scope.polys : null;
    if (t - checkAt >= CHECK_MS || !st.active) {
      checkAt = t;
      const scale = lite ? LITE_SCALE : SCALE;
      const grid = homeNightGrid(area, opts.bounds, scale, opts.reach);
      if (!grid) {
        off();
        st.level = level;
        return st;
      }
      const inner = { l: grid.x.lo, r: grid.x.hi, t: grid.y.lo, b: grid.y.hi };
      const edge = Number.isFinite(scope.edge) ? scope.edge : -Infinity;
      const outdoor = [];
      const list = opts.noLights ? [] : gather({ ...inner, l: Math.max(inner.l, edge) }, outdoor);
      const hourly = homeNightAmbient(opts.hour);
      const outside = outsideInk(opts.outside?.color, opts.outside?.opacity);
      const ambient = scope.airy ? outside : scope.deep ? deepenNight(hourly, level, litShare(list)) : hourly;
      const next = [grid.x.origin, grid.x.step, grid.x.count, grid.x.dark0, grid.x.dark1, grid.y.origin, grid.y.step, grid.y.count, grid.y.dark0, grid.y.dark1, ambient.join(','), outside.join(','), Math.round(level * 200), shapes ? shapesSig(shapes) : '-', polys ? polys.length : 0, ...list.map((x) => `${x.x},${x.y},${x.L.color},${x.L.strength},${x.L.halo},${x.span || 0}`), ...outdoor.map((x) => `o${x.x},${x.y},${x.L.color},${x.L.strength},${x.L.halo}`), lite ? 'lite' : ''].join('|');
      if (next !== sig) {
        sig = next;
        paint(list, ambient, outside, level, grid, shapes, polys, scope.airy ? airyCeiling(ambient, level) : undefined);
        syncHalos(list, level, lite);
        syncPools(outdoor, level, lite);
        st.lights = list.length;
        st.outdoor = outdoor.length;
        st.points = [
          ...list.map((x) => ({ x: x.src.x, y: x.src.y, kind: x.L.kind, color: x.L.color, level: x.L.level ?? 1, strength: Math.round(x.L.strength * 1000) / 1000, ...(x.span ? { span: x.span } : {}) })),
          ...outdoor.map((x) => ({ x: x.src.x, y: x.src.y, kind: x.L.kind, color: x.L.color, level: x.L.level ?? 1, strength: Math.round(x.L.strength * 1000) / 1000, outdoor: true })),
        ];
        st.scale = scale;
        const fin = (v) => (Number.isFinite(v) ? v : null);
        st.area = { l: fin(area.l), t: fin(area.t), r: fin(area.r), b: fin(area.b) };
        st.size = `${canvas.width}x${canvas.height}`;
      }
      // Windows: a room drawn again (decorating) has new pieces at the same places, so the glass is
      // checked every time, not only when the map is painted.
      st.glass = 0;
      for (const box of liveLights()) {
        const g = under(box, world) ? glassOf(PIXI, box) : null;
        if (g) {
          g.visible = true;
          g.alpha = level;
          st.glass++;
        }
      }
    }
    st.active = true;
    st.lite = lite;
    st.level = Math.round(level * 1000) / 1000;
    host.visible = true;
    animate(t, opts.reducedMotion || lite);
    syncLifts();
    if (t - textAt >= TEXT_SCAN_MS) {
      textAt = t;
      liftText(opts.textRoots || []);
    } else if (text && attached.size) releaseGone();
    return st;
  }

  return {
    update,
    off,
    state: () => ({ ...st, halos: shown.length, pools: pools.children.length }),
    host,
  };
}
