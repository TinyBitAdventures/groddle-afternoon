/**
 * WEATHER (#796, ours): the drawing side of js/weather.js, loaded only by a solo page with
 * `?weather=<name>` or `?weather=auto`, or when a community map's viewer picks a preset in the
 * Time and weather panel (#799, js/map-view-panel.js); game.js loadWeatherView is the one gate.
 * Never on /play/online/.
 *
 * Layers, all in the world container just under the day/night atmosphere (game.js world: bgLayer,
 * entityLayer, streetFrontLayer, [weather], atmosphere, [flash], fxLayer), so rain, snow and
 * embers fall in front of the street's middle layers, its avatars and its front layers, the
 * day/night tint lies over them as over the street, and the speech bubbles, hints and HUD stay on
 * top. Inside the weather layer, back to front: the tint, the warm glow, the fog, the particles.
 * The lightning flash sits just over the atmosphere so a night storm still flashes.
 *
 * One pooled ParticleContainer per preset (made again only when the preset changes): particles
 * are moved, never made or freed, while it runs. Their three textures are drawn in code into one
 * small canvas (a rain streak, a snowflake dot, an ember glow); fog is a dozen soft puffs from one
 * more canvas. No art files. Counts follow weather.js particleBudget (screen area, phones far
 * fewer, prefers-reduced-motion fewer again and slower, with no flashes drawn). Nothing moves while the
 * tab is hidden. The layer follows the camera, and particles shift against camera moves by their
 * depth, so the rain stays in the street rather than on the glass: js/world-particles.js, the model the
 * Glitchmas snow keeps too (lane worldfx, 2026-12-12). Depths run from half the street's parallax (far) to
 * WEATHER_DEPTH's top (nearer the eye than the street, streaming past faster), so running and jumping
 * change the perspective of the rain and snow as they do the street's.
 *
 * Sound (js/weather-beds.js): Tiny Speck's Fireplace_1.1 (Sounds.zip, AMBIENT_FIREPLACE) still
 * crackles quietly under the fire presets. No Tiny Speck rain, wind or thunder recording survives:
 * the wind and air beds are filtered noise in Web Audio; the rain is one of three candidates
 * (Tiny Speck's waterfall recording processed live, synthesized droplets, or both; the solo QA
 * switch &weathersound=a|b|c picks one), all through the SFX bus and Mute, fading on a change,
 * stopped while muted or hidden, muffled indoors. Every lightning strike reaches the sound (a
 * distant roll a second or two later), drawn or not: prefers-reduced-motion only stops the flash
 * being drawn.
 *
 * QA: canvas data weather (the preset, clear or none), weatherMode (fixed | auto), weatherWhere
 * (why it shows or not), weatherRegion, weatherParticles (drawn now), weatherFog (fog puffs), weatherBudget, weatherFlashes,
 * weatherSound (AMBIENT_FIREPLACE, bed:<name>, both joined by +, or none), weatherThunder (rumbles
 * started), weatherSoundCandidate (a | b | c). window.groddleWeather: state(), set(name | 'auto'), flash().
 */

import { dametimeParts } from './game-day.js?v=6b6d7d80';
import {
  FLASH_MS,
  autoWeather,
  flashLevel,
  nextFlashAt,
  particleBudget,
  particleCount,
  weatherPlace,
  weatherPreset,
  WEATHER_REGIONS,
} from './weather.js?v=e3a3dc19';
import { createWeatherSound, WEATHER_CRACKLE } from './weather-beds.js?v=299379fb';
import { cameraStep, shiftAgainstCamera, wrapSpan, WEATHER_DEPTH } from './world-particles.js?v=fe800e0e';

/** The fire presets crackle with Tiny Speck's Fireplace recording (quietly); the beds are js/weather-beds.js. */
export const WEATHER_SOUNDS = Object.freeze(Object.fromEntries(Object.entries(WEATHER_CRACKLE).map(([k, v]) => [k, v.key])));

let reducedMm = null;
let reducedMql = null;
const reducedMotion = () => {
  try {
    const mm = globalThis.matchMedia;
    if (typeof mm !== 'function') return false;
    if (mm !== reducedMm || !reducedMql) {
      reducedMm = mm;
      reducedMql = mm.call(globalThis, '(prefers-reduced-motion: reduce)');
    }
    return Boolean(reducedMql?.matches);
  } catch { return false; }
};
const coarsePhone = () => {
  try {
    const small = Math.min(globalThis.screen?.width || 9999, globalThis.screen?.height || 9999) <= 820;
    return small && Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);
  } catch { return false; }
};

/** The atlas: three sprites drawn in code (frames in canvas px). */
const ATLAS = { w: 64, h: 32, rain: [1, 1, 3, 30], snow: [8, 1, 12, 12], ember: [24, 1, 16, 16] };

function makeCanvas(w, h) {
  const c = globalThis.document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawAtlas() {
  const c = makeCanvas(ATLAS.w, ATLAS.h);
  const g = c.getContext('2d');
  const [rx, ry, rw, rh] = ATLAS.rain;
  const rg = g.createLinearGradient(0, ry, 0, ry + rh);
  rg.addColorStop(0, 'rgba(255,255,255,0)');
  rg.addColorStop(0.7, 'rgba(235,242,255,0.7)');
  rg.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = rg;
  g.fillRect(rx + 0.5, ry, rw - 1, rh);
  const dot = ([x, y, w, h], stops) => {
    const r = Math.min(w, h) / 2;
    const gr = g.createRadialGradient(x + r, y + r, 0, x + r, y + r, r);
    for (const [at, col] of stops) gr.addColorStop(at, col);
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  // A snowflake: a white core with a faint cool grey rim, so a flake still shows over white snow
  // (Austin 2026-11-29: flurries were lost against snowy streets).
  dot(ATLAS.snow, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.95)'], [0.62, 'rgba(150,166,190,0.55)'], [1, 'rgba(150,166,190,0)']]);
  dot(ATLAS.ember, [[0, 'rgba(255,250,215,1)'], [0.25, 'rgba(255,196,96,0.95)'], [0.55, 'rgba(255,110,30,0.45)'], [1, 'rgba(255,60,0,0)']]);
  return c;
}

function drawPuff() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.translate(128, 64);
  g.scale(1, 0.5);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(-128, -128, 256, 256);
  return c;
}

function drawRamp() {
  const c = makeCanvas(4, 128);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 128);
  return c;
}

const lerp = (a, b, k) => a + (b - a) * k;

/**
 * Start the preview. `host` (game.js): PIXI, ticker, world, atmosphere (the day/night Graphics), canvas,
 * view() -> { w, h, locH, cssW, cssH } in world px and CSS px, camera() -> { x, y }, phone,
 * place() -> { street, interior, place }, isMuted(), playSoundLoop(key, opts), pushActivity(text),
 * audio() -> { ctx, destination (the SFX bus), volume (the board's) }, request: { name, seed }. Returns { stop(), state(), set(name) } or null when it cannot run.
 */
export function startWeather(host) {
  const { PIXI, world, atmosphere } = host || {};
  if (!PIXI || !world || !atmosphere) return null;
  if (host.mode === 'multiplayer' || globalThis.GRODDLE_WEATHER === 'off') return null;
  const request = String(host.request?.name || '').trim().toLowerCase();
  // #799: a community map's Time and weather panel switches between Auto and a preset (set('auto')).
  let auto = request === 'auto';
  if (!auto && !weatherPreset(request)) return null;
  const seed = Number(host.request?.seed) || 0;

  const atlasTex = PIXI.Texture.from(drawAtlas());
  const sub = (f) => new PIXI.Texture({ source: atlasTex.source, frame: new PIXI.Rectangle(f[0], f[1], f[2], f[3]) });
  const tex = { rain: sub(ATLAS.rain), snow: sub(ATLAS.snow), ember: sub(ATLAS.ember) };
  const puffTex = PIXI.Texture.from(drawPuff());
  const rampTex = PIXI.Texture.from(drawRamp());
  const hasParticleContainer = typeof PIXI.ParticleContainer === 'function' && typeof PIXI.Particle === 'function';

  const root = new PIXI.Container();
  root.label = 'weather';
  root.eventMode = 'none';
  const tint = new PIXI.Graphics().rect(0, 0, 4, 4).fill(0xffffff);
  const glow = new PIXI.Sprite(rampTex);
  glow.blendMode = 'add';
  const fogLayer = new PIXI.Container();
  const particleHost = new PIXI.Container();
  root.addChild(tint, glow, fogLayer, particleHost);
  const flash = new PIXI.Graphics().rect(0, 0, 4, 4).fill(0xffffff);
  flash.label = 'weather-flash';
  flash.eventMode = 'none';
  flash.alpha = 0;
  flash.visible = false;

  const run = {
    preset: null, // the drawn preset object, or null for clear
    name: auto ? 'clear' : request,
    region: null,
    until: 0,
    where: '',
    whereKey: '',
    shown: false,
    layers: [], // { cfg, pc, items: [{ p, vx, vy, depth, phase, alpha }] }
    puffs: [],
    budget: 0,
    drawn: 0,
    lastT: 0,
    cam: null, // the camera the particles last moved against
    t: 0,
    flashAt: Infinity,
    flashStart: -Infinity,
    flashes: 0,
    autoSec: NaN,
    size: '',
    hidden: false,
    cost: 0, // the weather's own script time a frame, ms (eased)
  };

  const sound = createWeatherSound({
    audio: host.audio,
    isMuted: host.isMuted,
    playSoundLoop: host.playSoundLoop,
    mode: host.mode,
    candidate: host.request?.sound, // &weathersound=a|b|c (the rain to compare), else the default
  });
  const soundLabel = () => {
    const s = sound.state();
    return [s.crackle !== 'none' ? s.crackle : '', s.bed !== 'none' ? `bed:${s.bed}` : ''].filter(Boolean).join('+') || 'none';
  };

  function order() {
    const i = world.children.indexOf(atmosphere);
    if (i < 0) return;
    if (root.parent !== world || world.children.indexOf(root) !== i - 1) world.addChildAt(root, i);
    const j = world.children.indexOf(atmosphere);
    if (flash.parent !== world || world.children.indexOf(flash) !== j + 1) world.addChildAt(flash, j + 1);
  }

  function clearLayers() {
    for (const L of run.layers) L.pc.destroy({ children: true });
    run.layers = [];
    for (const s of run.puffs) s.destroy();
    run.puffs = [];
  }

  /** (Re)build the pool for the current preset and screen. */
  function build() {
    clearLayers();
    const preset = run.preset;
    const v = host.view();
    const reduced = reducedMotion();
    run.budget = particleBudget({ cssWidth: v.cssW, cssHeight: v.cssH, phone: Boolean(host.phone) || coarsePhone(), reduced });
    run.size = `${Math.round(v.w)}x${Math.round(v.h)}`;
    if (!preset) return;
    for (const cfg of preset.particles || []) {
      const n = particleCount(cfg, run.budget);
      const pc = hasParticleContainer
        ? new PIXI.ParticleContainer({ dynamicProperties: { position: true, color: true, rotation: false, vertex: false, uvs: false } })
        : new PIXI.Container();
      pc.label = `weather-${cfg.kind}`;
      const items = [];
      const calm = reduced ? 0.6 : 1;
      for (let i = 0; i < n; i++) {
        const depth = lerp(WEATHER_DEPTH[0], WEATHER_DEPTH[1], Math.random());
        const scale = lerp(cfg.scale[0], cfg.scale[1], Math.random()) * (0.75 + depth * 0.35);
        const alpha = Math.min(1, lerp(cfg.alpha[0], cfg.alpha[1], Math.random()) * (0.6 + depth * 0.4));
        const vy = lerp(cfg.speed[0], cfg.speed[1], Math.random()) * calm * (0.7 + depth * 0.3);
        const vx = (cfg.wind || 0) * calm * (0.6 + depth * 0.4);
        const props = {
          texture: tex[cfg.kind],
          x: Math.random() * v.w,
          y: Math.random() * v.h,
          scaleX: scale,
          scaleY: scale,
          anchorX: 0.5,
          anchorY: cfg.kind === 'rain' ? 1 : 0.5,
          rotation: cfg.kind === 'rain' ? Math.atan2(-vx, vy) : 0,
          alpha,
          tint: 0xffffff,
        };
        let p;
        if (hasParticleContainer) {
          p = new PIXI.Particle(props);
          pc.addParticle(p);
        } else {
          p = new PIXI.Sprite(props.texture);
          p.anchor.set(props.anchorX, props.anchorY);
          p.scale.set(scale);
          p.rotation = props.rotation;
          p.alpha = alpha;
          p.position.set(props.x, props.y);
          pc.addChild(p);
        }
        items.push({ p, vx, vy, depth, phase: Math.random() * Math.PI * 2, alpha, sway: (cfg.sway || 0) * calm });
      }
      particleHost.addChild(pc);
      run.layers.push({ cfg, pc, items });
    }
    if (preset.fog) {
      const f = preset.fog;
      const n = Math.max(4, Math.round(f.puffs * (run.budget < 0.5 ? 0.6 : 1)));
      for (let i = 0; i < n; i++) {
        const s = new PIXI.Sprite(puffTex);
        s.anchor.set(0.5);
        s.tint = f.color;
        const low = f.low ? 0.62 + Math.random() * 0.4 : Math.random();
        s.position.set(Math.random() * (v.w + 400) - 200, v.locH * low + (f.low ? 40 : 0));
        const big = f.low ? 2.6 + Math.random() * 2.2 : 3 + Math.random() * 3;
        s.scale.set(big, big * (f.low ? 0.75 : 1));
        s.alpha = f.alpha * (0.45 + Math.random() * 0.55);
        fogLayer.addChild(s);
        run.puffs.push(Object.assign(s, { drift: f.drift * (0.6 + Math.random() * 0.8) * (reduced ? 0.5 : 1), depth: 0.3 + Math.random() * 0.4 }));
      }
    }
  }

  function setPreset(name) {
    const preset = name && name !== 'clear' ? weatherPreset(name) : null;
    run.name = preset ? preset.name : 'clear';
    run.preset = preset;
    run.whereKey = '';
    // Strikes come under reduced motion too (the rumble is heard); only their flash is not drawn.
    run.flashAt = preset?.flashes ? nextFlashAt(preset.flashes, run.t * 1000 + 2000) : Infinity;
    build();
  }

  /** Where the current street stands: shown or not, and why (recomputed when the street or place changes). */
  function checkPlace() {
    const at = host.place();
    const key = `${at.street?.tsid || ''}|${at.place || ''}|${at.interior ? 1 : 0}|${run.name}`;
    if (key === run.whereKey) return;
    run.whereKey = key;
    if (!run.preset) {
      run.shown = false;
      run.where = run.name === 'clear' ? 'clear' : 'none';
      return;
    }
    const w = weatherPlace(at.street, { interior: at.interior, place: at.place, preset: run.name });
    run.shown = w.ok;
    run.where = w.reason;
  }

  /** Auto: the region's roll, looked at once a second. */
  function checkAuto(now) {
    const sec = Math.floor(now / 1000);
    if (sec === run.autoSec) return;
    run.autoSec = sec;
    const street = host.place().street;
    const roll = autoWeather(street?.hubId, now, seed);
    run.region = roll.region;
    run.until = roll.until;
    if (roll.preset !== run.name) {
      const was = run.name;
      setPreset(roll.preset);
      if (roll.region && was !== run.name) {
        const label = run.preset?.label || 'Clear skies';
        const t = dametimeParts(roll.until);
        host.pushActivity?.(`Weather test: ${label} over ${WEATHER_REGIONS[roll.region].label} until ${t.time} ${t.ampm}.`);
      }
    }
  }

  function syncSound() {
    sound.sync({ name: run.name, shown: run.shown && Boolean(run.preset), where: run.where, hidden: run.hidden });
  }

  function writeQA() {
    const c = host.canvas;
    if (!c?.dataset) return;
    const d = c.dataset;
    const set = (k, v) => { if (d[k] !== String(v)) d[k] = String(v); };
    set('weather', run.shown ? run.name : run.preset ? 'hidden' : run.name);
    set('weatherMode', auto ? 'auto' : 'fixed');
    set('weatherWhere', run.where);
    set('weatherRegion', run.region || '');
    set('weatherParticles', run.shown ? run.drawn : 0);
    set('weatherFog', run.shown ? run.puffs.length : 0);
    set('weatherBudget', run.budget.toFixed(2));
    set('weatherFlashes', run.flashes);
    set('weatherSound', soundLabel());
    set('weatherThunder', sound.state().thunders);
    set('weatherSoundCandidate', sound.candidate);
  }

  function frame() {
    const t0 = performance.now();
    step();
    run.cost = run.cost * 0.95 + (performance.now() - t0) * 0.05;
  }

  function step() {
    order();
    const nowMs = performance.now();
    if (globalThis.document?.hidden) {
      run.hidden = true;
      run.lastT = 0;
      syncSound();
      return;
    }
    run.hidden = false;
    const dt = run.lastT ? Math.min(0.05, (nowMs - run.lastT) / 1000) : 0;
    run.lastT = nowMs;
    run.t += dt;
    if (auto) checkAuto(Date.now());
    checkPlace();
    syncSound();
    const v = host.view();
    if (`${Math.round(v.w)}x${Math.round(v.h)}` !== run.size) build();
    root.visible = run.shown;
    const cam = host.camera();
    // A new street or a teleport moves nothing (cameraStep's jump).
    const { dx, dy } = cameraStep(run.cam, cam);
    run.cam = { x: cam.x, y: cam.y };
    root.position.set(cam.x, cam.y);
    flash.position.set(cam.x, cam.y);
    if (!run.shown || !run.preset) {
      flash.visible = false;
      run.drawn = 0;
      writeQA();
      return;
    }
    const preset = run.preset;
    // The tint and glow cover the whole view (the pack band too).
    if (preset.tint) {
      tint.visible = true;
      tint.tint = preset.tint.color;
      tint.alpha = preset.tint.alpha;
      tint.blendMode = preset.tint.mode === 'multiply' ? 'multiply' : 'normal';
      tint.scale.set((v.w + 8) / 4, (v.h + 8) / 4);
      tint.position.set(-4, -4);
    } else tint.visible = false;
    if (preset.glow) {
      glow.visible = true;
      glow.tint = preset.glow.color;
      const pulse = reducedMotion() ? 1 : 0.85 + 0.15 * Math.sin(run.t * 1.3);
      glow.alpha = preset.glow.alpha * pulse;
      glow.width = v.w + 8;
      glow.height = v.h * 0.6;
      glow.position.set(-4, v.h * 0.4 + 4);
    } else glow.visible = false;
    for (const s of run.puffs) {
      s.x = shiftAgainstCamera(s.x + s.drift * dt, 0, dx, 0, s.depth).x;
      const half = s.width / 2;
      if (s.x - half > v.w + 50) s.x -= v.w + s.width + 100;
      else if (s.x + half < -50) s.x += v.w + s.width + 100;
    }
    let drawn = 0;
    const W = v.w;
    const H = v.h;
    for (const L of run.layers) {
      const kind = L.cfg.kind;
      for (const it of L.items) {
        const p = it.p;
        let { x, y } = shiftAgainstCamera(p.x + it.vx * dt, p.y + it.vy * dt, dx, dy, it.depth);
        if (it.sway) x += Math.sin(run.t * (0.8 + it.depth) + it.phase) * it.sway * dt;
        if (kind === 'ember') {
          if (y < -20) { y = H + Math.random() * 30; x = Math.random() * W; }
          else if (y > H + 40) y = -10;
          // Embers glow and fade as they rise.
          const rise = Math.max(0, Math.min(1, y / (H * 0.85)));
          p.alpha = it.alpha * (0.35 + 0.65 * rise) * (0.7 + 0.3 * Math.sin(run.t * 5 + it.phase));
        } else if (y > H + 30) {
          y = -Math.random() * 60;
          x = Math.random() * (W + 200) - 100;
        } else if (y < -80) y = H + 20;
        if (x >= W + 60 || x < -60) x = wrapSpan(x, -60, W + 60);
        p.x = x;
        p.y = y;
        drawn++;
      }
    }
    run.drawn = drawn;
    // Lightning: at most one gentle double flash every several seconds, drawn unless reduced
    // motion; the rumble follows every strike either way.
    const tMs = run.t * 1000;
    if (tMs >= run.flashAt) {
      if (!reducedMotion()) {
        run.flashStart = tMs;
        run.flashes += 1;
      }
      run.flashAt = nextFlashAt(preset.flashes, tMs + FLASH_MS);
      sound.strike();
    }
    const level = preset.flashes ? flashLevel(tMs - run.flashStart, preset.flashes.peak) : 0;
    flash.visible = level > 0.002;
    if (flash.visible) {
      flash.alpha = level;
      flash.scale.set((v.w + 8) / 4, (v.h + 8) / 4);
      flash.position.set(cam.x - 4, cam.y - 4);
    }
    writeQA();
  }

  // The app's ticker drives it (a hidden container gets no onRender, and the street may say no
  // weather for a while); the browser stops the ticker's frames while the tab is hidden.
  const ticker = host.ticker;
  ticker?.add?.(frame);
  order();
  if (!auto) setPreset(request);
  else checkAuto(Date.now());
  frame();

  const api = {
    state: () => ({
      name: run.name,
      shown: run.shown,
      where: run.where,
      mode: auto ? 'auto' : 'fixed',
      region: run.region,
      until: run.until,
      particles: run.shown ? run.drawn : 0,
      fog: run.shown ? run.puffs.length : 0,
      budget: run.budget,
      flashes: run.flashes,
      sound: soundLabel(),
      thunders: sound.state().thunders,
      muffled: sound.state().muffled,
      soundNodes: sound.state().nodes,
      soundCandidate: sound.candidate,
      rain: sound.state().rain,
      particleContainer: hasParticleContainer,
      frameMs: Number(run.cost.toFixed(3)),
    }),
    /** QA: the next lightning strike now (thunderstorm only): drawn unless reduced motion, its rumble always. */
    flash() {
      if (!run.preset?.flashes) return false;
      run.flashAt = run.t * 1000;
      return true;
    },
    /** A preset, 'clear', or 'auto' (the region's roll again, #799). */
    set(name) {
      if (name === 'auto') {
        auto = true;
        run.autoSec = NaN;
        checkAuto(Date.now());
        return true;
      }
      if (name !== 'clear' && !weatherPreset(name)) return false;
      auto = false;
      setPreset(name);
      return true;
    },
    stop() {
      ticker?.remove?.(frame);
      sound.stop();
      clearLayers();
      root.destroy({ children: true });
      flash.destroy();
      for (const t of [tex.rain, tex.snow, tex.ember]) t.destroy(false);
      atlasTex.destroy(true);
      puffTex.destroy(true);
      rampTex.destroy(true);
      if (globalThis.groddleWeather === api) delete globalThis.groddleWeather;
    },
  };
  globalThis.groddleWeather = api;
  return api;
}
