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
 * THE FLAG. Off by default (HOME_NIGHT_DEFAULT): nothing changes for players until a release turns it
 * on. The switch is the same online and solo: localStorage['groddle.homeNight'] = 'on' (a device setting
 * kept off, as js/night-tint.js keeps its own), and in solo the QA parameter `?homenight=1` (or 0) wins
 * over it for the page (multiplayer strips every query, play/online/index.html). NIGHT TINT off (the
 * player turned the world's clock tint off) turns this off too.
 *
 * HOW IT DRAWS. A light map: the room's light where no lamp reaches (homeNightAmbient: warm at dusk and
 * dawn, cool blue at night, white by day) with every light added on it ('lighter'), painted on a small
 * canvas (a quarter of the room's size; lite: an eighth) and laid over the room with a multiply blend,
 * between the room, its avatars and its front layers and the speech bubbles (game.js fxLayer), as the
 * Dametime atmosphere is. The same picture draws on WebGL and on Pixi's Canvas 2D fallback (multiply
 * there is the context's own, js/pixi-fixes.js installCanvasBlendSync). It is painted again only when
 * the lights, the room or the hour's light change (signature, checked four times a second), never per
 * frame. Over it each light has a small additive halo (its core glow; fires flicker and the Disco Ball
 * turns its colours, both still under reduced motion), and each avatar a faint lift so it stays
 * readable. Text in the room (name plates) is drawn after the dark through a RenderLayer: text, bubbles
 * and the interface are never darkened.
 *
 * PHONES. On a phone or in lite graphics (game.js LITE_MEMORY) the cheap version: the map at an eighth,
 * the four strongest lights, no halos, no lifts, no flicker.
 */

import { HOME_NIGHT_GLASS, HOME_NIGHT_LIGHTS } from './home-night-lights-data.js?v=1d43bfd4';
import { textureFromUrl } from './textures.js?v=6850f108';

export const HOME_NIGHT_STORAGE_KEY = 'groddle.homeNight';
/** Off until a release turns it on. */
export const HOME_NIGHT_DEFAULT = false;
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
  [0, [72, 80, 132]],
  [4.75, [72, 80, 132]],
  [5.75, [118, 104, 142]],
  [6.75, [222, 176, 150]],
  [7.75, [255, 255, 255]],
  [17.5, [255, 255, 255]],
  [18.75, [232, 186, 156]],
  [20, [140, 112, 140]],
  [21, [72, 80, 132]],
  [24, [72, 80, 132]],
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

/** PURE: how dark the room is at a game hour, 0 by day to 1 at night (the ambient's lost brightness). */
export function homeNightLevel(hour) {
  const [r, g, b] = homeNightAmbient(hour);
  const night = AMBIENT_KEYS[0][1];
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return Math.round(Math.max(0, Math.min(1, (255 - luma([r, g, b])) / (255 - luma(night)))) * 1e4) / 1e4;
}

/**
 * PURE: where a place darkens, or null where it does not: { edge } with the room from world x `edge` on
 * (-Infinity: the whole place). A home scene's room (homePlace 'room': the house's rooms, Tower floors,
 * group hall rooms), the room past the open air of a split scene (the house past its back yard, the
 * apartment and treehouse past their balconies: js/sky-clock.js homePlaceAt's edge), and the party
 * spaces (hub 108). Never a place with its own light (the birthday party and the interrogation room
 * keep their own dark), a home street or any other street.
 */
export function homeNightScope(street, { houseX, outsideX } = {}) {
  if (!street || street.ownLight) return null;
  const place = typeof street.homePlace === 'string' ? street.homePlace : null;
  if (place === 'room') return { edge: -Infinity };
  if (place === 'yard' || place === 'balcony') {
    const edge = Number.isFinite(outsideX) ? outsideX : houseX;
    return Number.isFinite(edge) ? { edge } : null;
  }
  if (place === null && String(street.hubId ?? '') === '108') return { edge: -Infinity };
  return null;
}

/* ------------------------------------------------------------------ */
/* Lights                                                             */
/* ------------------------------------------------------------------ */

/**
 * Each kind's light: radius in world px, strength (0..1, the light map's lift at its centre), the halo's
 * strength, and whether it flickers. A ceiling lamp's pool is the widest and hangs below it.
 */
export const LIGHT_KINDS = Object.freeze({
  lamp: { radius: 190, strength: 0.82, halo: 0.22, flicker: false },
  fire: { radius: 220, strength: 0.85, halo: 0.28, flicker: true },
  glow: { radius: 130, strength: 0.55, halo: 0.2, flicker: false },
  screen: { radius: 140, strength: 0.5, halo: 0.16, flicker: false },
  disco: { radius: 260, strength: 0.6, halo: 0.2, flicker: false, turns: true },
  window: { radius: 190, strength: 0.42, halo: 0, flicker: false },
});
const CLASS_RADIUS = Object.freeze({
  furniture_ceilinglamp: 240,
  furniture_floorlamp: 210,
  furniture_walllamp: 180,
  furniture_tablelamp: 160,
  furniture_tabledeco: 130,
});
/** How far below its source a light's pool sits, as a share of its radius (lamps light down). */
const CLASS_DROP = Object.freeze({ furniture_ceilinglamp: 0.3, furniture_walllamp: 0.12, furniture_largewindow: 0.35, furniture_smallwindow: 0.35 });

/** PURE: a piece's light, or null when it gives none: { kind, frame, fx, fy, color, radius, strength, halo, flicker, drop }. */
export function lightFor(classTsid, upgradeId = '') {
  const row = (upgradeId && HOME_NIGHT_LIGHTS[`${classTsid}/${upgradeId}`]) || HOME_NIGHT_LIGHTS[classTsid];
  if (!row) return null;
  const [kind, frame, fx, fy, color] = row;
  const k = LIGHT_KINDS[kind];
  if (!k) return null;
  const radius = kind === 'lamp' || kind === 'fire' ? CLASS_RADIUS[classTsid] || k.radius : k.radius;
  return { kind, frame, fx, fy, color, radius, strength: k.strength, halo: k.halo, flicker: k.flicker, turns: Boolean(k.turns), drop: CLASS_DROP[classTsid] || 0 };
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
 * view the first time the room darkens.
 */
export function markHomeLight(PIXI, box, spr, classTsid, upgradeId = '') {
  if (!enabled || !box || !spr) return null;
  const light = lightFor(classTsid, upgradeId);
  if (!light) return null;
  box.homeLight = { ...light, sprite: spr, glassPath: glassFor(classTsid) };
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
const LITE_LIGHTS = 4;
const CHECK_MS = 250;
const TEXT_SCAN_MS = 500;
/** The lift round an avatar (screen blend): a little light to read it by. */
const AVATAR_LIFT = { color: 0x9aa2c8, alpha: 0.32, radius: 80, rise: 48 };

const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** PURE: a light's colour scaled for the map at this level (0..255 channels). */
export function lightInk(color, strength, level) {
  const k = Math.max(0, Math.min(1, strength * level));
  return rgb(color).map((c) => Math.round(c * k));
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
  host.addChild(dark, halos, lifts);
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
  const st = { active: false, level: 0, lights: 0, glass: 0, points: [], paints: 0, paintMs: 0, lite: false, scale: SCALE, text: 0, edge: null, size: '' };

  function spotTex() {
    if (!spot) spot = spotTexture(doc, makeTexture);
    return spot;
  }

  /** Each light's world point, colour and size this moment. */
  function gather(edge, bounds, lite) {
    const out = [];
    for (const box of liveLights()) {
      const L = box.homeLight;
      if (!under(box, world)) continue;
      const spr = L.frame === 'lit' && box.lit && !box.lit.destroyed ? box.lit : L.sprite;
      if (!spr || spr.destroyed) continue;
      const b = spr.getLocalBounds();
      const p = world.toLocal(spr.toGlobal({ x: b.minX + L.fx * (b.maxX - b.minX), y: b.minY + L.fy * (b.maxY - b.minY) }));
      const y = p.y + L.radius * L.drop;
      if (p.x < edge - L.radius * 0.5 || p.x < bounds.l - L.radius || p.x > bounds.r + L.radius) continue;
      out.push({ x: Math.round(p.x), y: Math.round(y), src: { x: Math.round(p.x), y: Math.round(p.y) }, L, box });
    }
    if (lite) out.sort((a, b) => b.L.strength * b.L.radius - a.L.strength * a.L.radius).splice(LITE_LIGHTS);
    return out;
  }

  function paint(list, ambient, level, area, scale) {
    const t0 = now();
    const w = Math.max(1, Math.ceil(area.w / scale));
    const h = Math.max(1, Math.ceil(area.h / scale));
    if (!canvas || canvas.width !== w || canvas.height !== h) {
      canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const old = tex;
      tex = makeTexture(canvas);
      dark.texture = tex;
      old?.destroy(true);
    }
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${ambient.join(',')})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, L } of list) {
      const [r, g, b] = lightInk(L.color, L.strength, level);
      const cx = (x - area.x) / scale;
      const cy = (y - area.y) / scale;
      const rad = L.radius / scale;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgb(${r},${g},${b})`);
      grad.addColorStop(0.25, `rgba(${r},${g},${b},0.66)`);
      grad.addColorStop(0.6, `rgba(${r},${g},${b},0.2)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    tex.source.update();
    dark.x = area.x;
    dark.y = area.y;
    dark.width = w * scale;
    dark.height = h * scale;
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
    want.forEach((l, i) => {
      const s = halos.children[i];
      s.x = l.src.x;
      s.y = l.src.y;
      s.tint = l.L.color;
      s.baseAlpha = l.L.halo * level;
      s.alpha = s.baseAlpha;
      s.flicker = l.L.flicker;
      s.turns = l.L.turns;
      s.seed = (l.src.x * 7 + l.src.y * 13) % 97;
      s.width = s.height = l.L.radius * 0.9;
      s.baseSize = s.width;
    });
    shown = want;
  }

  /** Fire flickers, the Disco Ball turns its colours: halos only, the map stays (never under reduced motion). */
  function animate(t, reduced) {
    if (reduced) return;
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

  function syncLifts(avatars, level, lite) {
    const want = lite || level < 0.05 ? [] : avatars;
    while (lifts.children.length > want.length) lifts.removeChildAt(lifts.children.length - 1).destroy();
    while (lifts.children.length < want.length) {
      const s = new PIXI.Sprite(spotTex());
      s.anchor.set(0.5);
      s.blendMode = 'screen';
      s.eventMode = 'none';
      s.tint = AVATAR_LIFT.color;
      s.width = s.height = AVATAR_LIFT.radius * 2;
      lifts.addChild(s);
    }
    want.forEach((a, i) => {
      const s = lifts.children[i];
      s.x = a.x;
      s.y = a.y - AVATAR_LIFT.rise;
      s.alpha = AVATAR_LIFT.alpha * level;
    });
  }

  /** Name plates and any other words in the room draw after the dark (a Text and the plate before it). */
  function liftText(roots) {
    if (!text) return;
    for (const root of roots) {
      if (!root || root.destroyed) continue;
      const stack = [root];
      while (stack.length) {
        const o = stack.pop();
        if (!o || o.destroyed || o === host) continue;
        const isText = o instanceof PIXI.Text || (PIXI.BitmapText && o instanceof PIXI.BitmapText) || (PIXI.HTMLText && o instanceof PIXI.HTMLText);
        if (isText) {
          if (!attached.has(o)) {
            text.attach(o);
            attached.add(o);
            const sibs = o.parent?.children || [];
            const prev = sibs[sibs.indexOf(o) - 1];
            if (prev instanceof PIXI.Graphics && !attached.has(prev)) {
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
    for (const o of attached) if (o.destroyed) attached.delete(o);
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
  }

  /**
   * opts: { active, hour, edge, bounds: { l, r, t, b }, avatars: [{ x, y }], lite, reducedMotion,
   * textRoots: containers whose words stay undarkened, noLights: the dark alone (QA) }.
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
    st.active = true;
    st.lite = lite;
    st.level = Math.round(level * 1000) / 1000;
    host.visible = true;
    if (t - checkAt >= CHECK_MS) {
      checkAt = t;
      const scale = lite ? LITE_SCALE : SCALE;
      const b = opts.bounds;
      const edge = Number.isFinite(opts.edge) ? opts.edge : -Infinity;
      const l = Math.max(b.l - 200, edge);
      const area = { x: Math.floor(l), y: Math.floor(b.t - 400), w: Math.ceil(b.r + 200 - l), h: Math.ceil(b.b - b.t + 600) };
      const list = opts.noLights ? [] : gather(edge, b, lite);
      const ambient = homeNightAmbient(opts.hour);
      const next = [area.x, area.y, area.w, area.h, scale, ambient.join(','), Math.round(level * 200), ...list.map((x) => `${x.x},${x.y},${x.L.color}`)].join('|');
      if (next !== sig) {
        sig = next;
        paint(list, ambient, level, area, scale);
        syncHalos(list, level, lite);
        st.lights = list.length;
        st.points = list.map((x) => ({ x: x.src.x, y: x.src.y, kind: x.L.kind, color: x.L.color }));
        st.scale = scale;
        st.edge = Number.isFinite(edge) ? edge : null;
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
    animate(t, opts.reducedMotion || lite);
    const edgeNow = Number.isFinite(opts.edge) ? opts.edge : -Infinity;
    syncLifts((opts.avatars || []).filter((a) => a.x >= edgeNow), level, lite);
    if (t - textAt >= TEXT_SCAN_MS) {
      textAt = t;
      liftText(opts.textRoots || []);
    }
    return st;
  }

  return {
    update,
    off,
    state: () => ({ ...st, halos: shown.length }),
    host,
  };
}
