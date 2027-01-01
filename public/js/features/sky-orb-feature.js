/**
 * SKY ORB (ours, Austin 2026-12-12; the rules are js/sky-orb.js): a sun by day and a moon by night crossing an
 * outdoor street's sky with Ur's clock, for everyone, solo and online. Settings' "Sun and moon in the sky"
 * (js/sky-orb-setting.js) turns it off on this device, at once; in solo `?skyorb=0` does for QA.
 *
 * Drawn into the view's sky orb layer (street-render.js skyOrbLayer, or a home street's sky-clock-view.js one: over
 * the gradient and the stars, behind every layer), at the arc's place for the hour the sky shows (game.js
 * engine.skyOrbSky, which a pinned `skyorbtime` moves too), riding the street's farthest painted layer (sky-orb.js orbInSky).
 * Nothing pulses or twinkles: besides the camera the only movement is the clock's, about a pixel every few
 * seconds, so prefers-reduced-motion needs nothing taken away.
 *
 * Cheap on a phone: two containers of one or two sprites each, built once per look. The place, the hour, the
 * arc, the sun's warmth and the QA data are asked again only every ASK_MS; a frame only moves the bodies with the
 * camera, into objects kept for it, so it allocates nothing. Nothing is sent to the server: every client
 * reads the same shared game clock (game-day.js), so everyone on a street sees the same hour's sky.
 *
 * QA (solo): /play/?autostart=1&questoffer=off[&skyorb=0|1][&skyorbstyle=soft|classic|minimal][&skyorbsize=s|m|l]
 * [&skyorbtime=<0-24>][&skyorbmoon=full|half|crescent][&skyorbdepth=layer|auto|<0-1>][&skyorbpanel=1]
 * [&streetdemo=<tsid>]. Canvas: skyOrb (on, or why not), skyOrbStyle, skyOrbBodies ("sun@x,y,alpha;moon@...": x a
 * fraction of the sky layer's width, y of the view's height), skyOrbPx ("sun@x,y;..." where it is drawn, in view
 * px), skyOrbHour. window.groddleSkyOrb.state().
 */

import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { snowSkyHome } from '../snow-homes.js?v=2b7b128e';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { dametimeParts } from '../game-day.js?v=fbd5cf0d';
import { onSkyOrbChange, skyOrbOn } from '../sky-orb-setting.js?v=85bf37d6';
import {
  ORB_DEPTH,
  ORB_FLOOR,
  SKY_ORB_PHASES,
  SKY_ORB_SIZES,
  SKY_ORB_STYLES,
  moonPhaseForDay,
  orbArtFor,
  orbCameraStep,
  orbFloorLift,
  orbFloorStep,
  orbHomeLine,
  orbInSky,
  sceneOrbDepth,
  skyOrbOptions,
  skyOrbReason,
  skyOrbsAt,
  streetOwnOrb,
} from '../sky-orb.js?v=f8a85fad';

export const SKY_ORB_FEATURE_ID = 'sky-orb';

const ART = (name) => `assets/decos/groddle/${name}.webp`;
/** How often the setting, the place (indoors, the sky) and the hour are asked again (ms). */
const ASK_MS = 250;

const run = {
  layer: null, // the street view's sky orb layer drawn into
  built: '', // the style|size|phase the bodies were built for
  bodies: null, // { sun, moon } containers
  ownOrb: { street: null, deco: null },
  askedAt: -Infinity,
  sky: null, // { hour, followsClock, indoor }
  options: null, // skyOrbOptions, asked with the place
  up: [], // skyOrbsAt(hour), asked with the place
  at: { sun: null, moon: null }, // each body's arc place from `up`, or null while it is down
  out: { sun: { x: 0, y: 0 }, moon: { x: 0, y: 0 } }, // orbInSky's answer, kept per body
  skyIn: { layerX: 0, layerY: 0, layerW: 0, layerH: 0, horizonY: 0, skyBandH: 0, vpW: 0, vpH: 0, camX: 0, streetW: 0, depth: ORB_DEPTH },
  floor: { at: null, y: null }, // #2222: the floor the horizon goes by (sky-orb.js orbFloorStep)
  view: { cam: null, last: null, jump: false, air: false }, // the same in a home with a roof to climb on: the camera its sky goes by (orbCameraStep)
  line: null, // and where the horizon is in that view (orbHomeLine), or null anywhere else
  lift: 0, // how far up the sun and moon go for it, this frame
  reason: 'off',
  last: '',
  panel: null,
  shown: [],
};

const sunWarm = 0xffb27a;

/**
 * #1464 / I528: Per-hub daytime sun atmosphere softening for misty, overcast, and smoky hubs.
 * Grounded in each hub's actual painted sky gradients:
 * - smoky-bog (Firebog: Shimla Mirch 63, Jethimadh 71, Chakra Phool 72, Kalavana 99): murky olive/ochre bog haze
 * - misty-overcast (Salatu 93, Alakol 76, Rasana 109, Firozi 114, Brillah 112): desaturated grey-slate mist skies
 * - hazy-mist (Sura 121, Bortola 75, Haraiva 116, Nottis 137, Drifa 141, Balzare 128): muted conifer/alpine/winter haze
 * Sunny hubs (Groddle 56/58/64/28, Savanna, Lida, Karnata, homes, etc.) keep CLEAR_SUN_ATMOSPHERE (alpha 1, no tint).
 */
export const CLEAR_SUN_ATMOSPHERE = Object.freeze({ alpha: 1, tint: null, tintMix: 0, kind: 'clear' });
const SMOKY_BOG_SUN = Object.freeze({ alpha: 0.42, tint: 0xd0c48e, tintMix: 0.38, kind: 'smoky-bog' });
const MISTY_OVERCAST_SUN = Object.freeze({ alpha: 0.46, tint: 0xdce4ea, tintMix: 0.35, kind: 'misty-overcast' });
const HAZY_MIST_SUN = Object.freeze({ alpha: 0.62, tint: 0xe2eaf0, tintMix: 0.24, kind: 'hazy-mist' });

export const HUB_SUN_ATMOSPHERE = Object.freeze({
  // Firebog (smoky, murky swampy skies)
  63: SMOKY_BOG_SUN, // Shimla Mirch
  71: SMOKY_BOG_SUN, // Jethimadh
  72: SMOKY_BOG_SUN, // Chakra Phool
  99: SMOKY_BOG_SUN, // Kalavana
  // Misty / overcast grey-slate mountain & highland skies
  76: MISTY_OVERCAST_SUN, // Alakol
  93: MISTY_OVERCAST_SUN, // Salatu
  109: MISTY_OVERCAST_SUN, // Rasana
  112: MISTY_OVERCAST_SUN, // Brillah
  114: MISTY_OVERCAST_SUN, // Firozi
  // Softly hazy conifer, alpine, polar & dim skies
  75: HAZY_MIST_SUN, // Bortola
  116: HAZY_MIST_SUN, // Haraiva
  121: HAZY_MIST_SUN, // Sura
  128: HAZY_MIST_SUN, // Balzare
  137: HAZY_MIST_SUN, // Nottis
  141: HAZY_MIST_SUN, // Drifa
});

/**
 * PURE (#1464): daytime sun atmospheric softening for a hub id or street object ({ hubId }).
 * Returns CLEAR_SUN_ATMOSPHERE (untouched) for sunny hubs, homes, and unknown/missing inputs.
 */
export function sunAtmosphereForHub(hubIdOrStreet) {
  const raw = hubIdOrStreet && typeof hubIdOrStreet === 'object' ? hubIdOrStreet.hubId : hubIdOrStreet;
  const key = String(raw ?? '').trim();
  if (!key) return CLEAR_SUN_ATMOSPHERE;
  return Object.prototype.hasOwnProperty.call(HUB_SUN_ATMOSPHERE, key) ? HUB_SUN_ATMOSPHERE[key] : CLEAR_SUN_ATMOSPHERE;
}

function mix(a, b, k) {
  let out = 0;
  for (let s = 16; s >= 0; s -= 8) {
    const ca = (a >> s) & 255;
    const cb = (b >> s) & 255;
    out |= Math.round(ca + (cb - ca) * k) << s;
  }
  return out;
}

/** A Tiny Speck deco as a centred sprite, sized each frame once its picture has come (fitArt). */
function artSprite(PIXI, name) {
  const s = new PIXI.Sprite(textureFromUrl(ART(name)));
  s.anchor.set(0.5);
  s.label = `sky-orb-${name}`;
  return s;
}

function fitArt(sprite, px) {
  const t = sprite?.texture;
  const side = Math.max(t?.width || 0, t?.height || 0);
  if (side > 2) sprite.scale.set(px / side);
}

/** A disc of ours, radius r, with a faint ring of light round it (`glow` its alpha; 0 for none). */
function disc(PIXI, r, colour, glow = 0) {
  const g = new PIXI.Graphics();
  if (glow > 0) {
    for (let i = 5; i >= 1; i--) g.circle(0, 0, r * (1 + i * 0.28)).fill({ color: colour, alpha: glow / 5 });
  }
  g.circle(0, 0, r).fill({ color: colour, alpha: 1 });
  return g;
}

/**
 * The crescent's outline for a moon of radius r: the outer circle's right-hand arc, then back up the arc of the
 * circle that shades it (centre (-0.62r, -0.08r), radius 1.02r). A polygon, as a Graphics mask with a cut hole
 * still masks the whole disc.
 */
export function crescentPoints(r, steps = 96) {
  const cx = -r * 0.62;
  const cy = -r * 0.08;
  const r2 = r * 1.02;
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI + (2 * Math.PI * i) / steps;
    const ox = Math.cos(a) * r;
    const oy = Math.sin(a) * r;
    if (Math.hypot(ox - cx, oy - cy) >= r2) outer.push(ox, oy);
    const ix = cx + Math.cos(a) * r2;
    const iy = cy + Math.sin(a) * r2;
    if (Math.hypot(ix, iy) < r) inner.push([ix, iy]);
  }
  for (const [x, y] of inner.reverse()) outer.push(x, y);
  return outer;
}

/** The lit part of a moon of radius r in a phase: the right half, or a crescent on the right. */
function phaseMask(PIXI, r, phase) {
  const m = new PIXI.Graphics();
  if (phase === 'half') m.rect(0, -r - 2, r + 2, 2 * r + 4).fill(0xffffff);
  else m.poly(crescentPoints(r + 0.5)).fill(0xffffff);
  return m;
}

/** One body's picture in a style: a container whose children are its glow, its ghost (the dark part) and its face. */
function buildBody(PIXI, style, body, phase, size) {
  const spec = orbArtFor(style, body, { phase, size });
  const c = new PIXI.Container();
  c.label = `sky-orb-${body}`;
  c.spec = spec;
  const r = spec.px / 2;
  if (body === 'moon' && phase !== 'full') {
    // #1717: opaque sky-tinted occulting disc behind a half or crescent moon so night stars never shine through
    // the dark portion of the moon's disk. Radius stays slightly inside `r` (`0.96r`) behind the lit rim.
    const occult = new PIXI.Graphics();
    occult.label = 'sky-orb-moon-occult';
    occult.circle(0, 0, r * 0.96).fill({ color: 0xffffff, alpha: 1 });
    occult.visible = false;
    c.addChild(occult);
    c.occult = occult;
  }
  if (body === 'moon' && spec.glow) {
    // The moon's soft light: Tiny Speck's glowing sun picture, cooled and faint.
    const glow = artSprite(PIXI, 'sun_01a_newxp');
    glow.tint = 0xbfd2ff;
    glow.alpha = spec.glow;
    glow.fitPx = spec.px * 3.2;
    c.addChild(glow);
  }
  const face = () => (spec.art ? artSprite(PIXI, spec.art) : disc(PIXI, r, spec.colour, style === 'minimal' ? 0.18 : 0));
  if (spec.masked) {
    // The dark side shows faintly (earthshine), the lit side whole.
    const ghost = face();
    ghost.alpha = style === 'minimal' ? 0.08 : 0.14;
    if (spec.art) ghost.fitPx = spec.px;
    c.addChild(ghost);
  }
  const lit = face();
  if (spec.art) lit.fitPx = spec.px;
  c.addChild(lit);
  // The night's world tint (game.js setAtmosphere, about a third navy) greys the moon like everything else: a
  // copy added on top gives back the light it takes, so the moon still reads as the brightest thing in the sky.
  let lift = null;
  if (body === 'moon' && spec.lift) {
    // #1358: lift illustrated moons with their own art rather than a flat white disc, so bright areas
    // gain light while dark craters keep their contrast all night instead of washing out to plain white.
    const useDisc = !spec.art;
    lift = useDisc ? disc(PIXI, r * 0.97, 0xfff6e6) : face();
    lift.blendMode = 'add';
    lift.alpha = spec.art === 'moon_asset_plain' ? spec.lift * 0.6 : spec.lift;
    if (!useDisc) lift.fitPx = spec.px;
    c.addChild(lift);
  }
  if (spec.masked) {
    const mask = phaseMask(PIXI, r, phase);
    c.addChild(mask);
    lit.mask = mask;
    if (lift) {
      const liftMask = phaseMask(PIXI, r, phase);
      c.addChild(liftMask);
      lift.mask = liftMask;
    }
  }
  c.face = lit;
  return c;
}

function clearBodies() {
  if (run.bodies) {
    for (const b of Object.values(run.bodies)) {
      if (b && !b.destroyed) b.destroy({ children: true });
    }
  }
  run.bodies = null;
  run.built = '';
}

function phaseOf(options) {
  return options.phase || moonPhaseForDay(dametimeParts(Date.now()).dayOfYear);
}

function ensureBodies(engine, layer, options) {
  const PIXI = engine.PIXI || globalThis.PIXI;
  const phase = phaseOf(options);
  const key = `${options.style}|${options.size}|${phase}`;
  if (run.bodies && run.built === key && run.layer === layer && !run.bodies.sun.destroyed) return;
  clearBodies();
  run.layer = layer;
  run.bodies = {
    sun: buildBody(PIXI, options.style, 'sun', phase, options.size),
    moon: buildBody(PIXI, options.style, 'moon', phase, options.size),
  };
  layer.addChild(run.bodies.sun, run.bodies.moon);
  layer.onPlaced = () => { if (run.layer === layer) follow(layer); };
  run.built = key;
}

/** Where the place stands now (asked every ASK_MS by onTick). */
function askSky(engine) {
  const s = engine.skyOrbSky?.() || {};
  // The view's own answer when it gives one (game.js skyOrbSky: the scene, so the house's room shows the yard's
  // moon), else where the avatar stands.
  let indoor = null;
  if ('indoor' in s) indoor = s.indoor || null;
  else try { indoor = typeof engine.indoorReason === 'function' ? engine.indoorReason() : null; } catch { indoor = null; }
  const street = engine.street || null;
  if (run.ownOrb.street !== street) run.ownOrb = { street, deco: streetOwnOrb(street) };
  run.sky = {
    hour: Number(s.hour) || 0,
    followsClock: s.followsClock === true,
    layer: s.layer || null,
    indoor,
    sunAtm: sunAtmosphereForHub(street),
  };
  return run.sky;
}

function hide() {
  if (run.bodies) {
    run.bodies.sun.visible = false;
    run.bodies.moon.visible = false;
  }
  if (run.shown.length) run.shown = [];
}

/** #1717: tint the moon's dark-disk star occluder to match the sky gradient directly behind it. */
function syncMoonOccult(layer, moon, at) {
  const occ = moon?.occult;
  if (!occ) return;
  const skyCol = moon.visible && at && typeof layer?.skyColourAt === 'function' ? layer.skyColourAt(moon.y) : null;
  occ.visible = Number.isFinite(skyCol);
  if (occ.visible) occ.tint = skyCol;
}

function publish(engine, options) {
  const bodies = run.shown.map((b) => `${b.body}@${b.x.toFixed(3)},${b.y.toFixed(3)},${b.alpha.toFixed(2)}`).join(';');
  const px = run.shown.map((b) => `${b.body}@${b.px},${b.py}`).join(';');
  const sig = `${run.reason}|${bodies}|${px}|${options?.style || ''}|${options ? phaseOf(options) : ''}`;
  if (sig === run.last || !engine?.setData) return;
  run.last = sig;
  engine.setData('skyOrb', run.reason || 'on');
  engine.setData('skyOrbStyle', options ? `${options.style}/${options.size}/${phaseOf(options)}` : '');
  engine.setData('skyOrbBodies', bodies);
  engine.setData('skyOrbPx', px);
  engine.setData('skyOrbHour', run.sky ? run.sky.hour.toFixed(2) : '');
}

/** The sky orb layer's numbers this frame into run.skyIn (orbInSky's input); false while the view has no size. */
function readLayer(layer) {
  const w = layer.viewW || 0;
  const h = layer.viewH || 0;
  if (!(w > 0 && h > 0)) return false;
  const k = run.skyIn;
  k.layerX = layer.layerX || 0;
  k.layerY = layer.layerY || 0;
  k.layerW = layer.layerW || 0;
  k.layerH = layer.layerH || 0;
  k.horizonY = layer.horizonY || 0;
  k.skyBandH = layer.skyBandH || 0;
  k.vpW = w;
  k.vpH = h;
  k.camX = layer.camX || 0;
  k.streetW = layer.streetW || 0;
  // #1627: a home landscape's own drift (its layer's orbDepth), unless a QA ?skyorbdepth= asks for another.
  k.depth = sceneOrbDepth(run.options?.depth, layer.orbDepth);
  // #2222: the horizon and the floor, both in the view (the layer's 0,0 is the camera's).
  if (run.line !== null && run.view.cam !== null) run.lift = k.layerY + k.horizonY - (run.view.cam + run.line - (layer.camY || 0));
  else run.lift = k.horizonY > 0 && run.floor.y !== null ? orbFloorLift(k.layerY + k.horizonY, run.floor.y - (layer.camY || 0)) : 0;
  return true;
}

/** Where a home with a roof to climb on or a tall multi-tier street (#2311) has the horizon in the view (sky-orb.js orbHomeLine), or null on normal flat streets. */
function homeLine(engine, layer) {
  if (!(layer?.viewH > 0) || !(layer.horizonY > 0) || typeof engine.cameraRestY !== 'function') return null;
  let at = snowSkyHome(engine.platforms);
  if (!at && (layer.layerH || 0) > layer.viewH * 1.15 && Array.isArray(engine.platforms) && engine.platforms.length) {
    let ground = -Infinity;
    let top = Infinity;
    for (const p of engine.platforms) {
      if (!p || (p.pcPerm !== undefined && p.pcPerm !== -1 && p.pcPerm !== 0)) continue;
      const y1 = Number(p.y1);
      const y2 = Number(p.y2);
      if (Number.isFinite(y1)) { ground = Math.max(ground, y1); top = Math.min(top, y1); }
      if (Number.isFinite(y2)) { ground = Math.max(ground, y2); top = Math.min(top, y2); }
    }
    if (Number.isFinite(ground) && Number.isFinite(top) && ground - top > ORB_FLOOR.step) {
      at = { ground, top };
    }
  }
  if (!at) return null;
  return orbHomeLine({
    yardY: layer.layerY + (layer.camY || 0) + layer.horizonY - engine.cameraRestY(at.ground),
    vpH: layer.viewH,
    topFeetY: at.top - engine.cameraRestY(at.top),
  });
}

/** Each ASK_MS: which body is up, how bright and warm, its art's size; and the QA list of what shows. */
function settle(layer) {
  run.up = skyOrbsAt(run.sky.hour);
  run.at.sun = null;
  run.at.moon = null;
  for (const b of run.up) run.at[b.body] = b;
  const sized = readLayer(layer);
  const shown = [];
  const sunAtm = run.sky?.sunAtm || CLEAR_SUN_ATMOSPHERE;
  for (const name of ['sun', 'moon']) {
    const c = run.bodies[name];
    const at = run.at[name];
    c.visible = Boolean(sized && at && at.alpha > 0);
    if (!c.visible) continue;
    c.alpha = at.alpha * c.spec.alpha * (name === 'sun' ? sunAtm.alpha : 1);
    for (const child of c.children) if (child.fitPx) fitArt(child, child.fitPx);
    if (name === 'sun') {
      const warmTint = mix(0xffffff, sunWarm, at.warm * 0.85);
      c.face.tint = sunAtm.tint !== null && sunAtm.tintMix > 0 ? mix(warmTint, sunAtm.tint, sunAtm.tintMix) : warmTint;
    }
    const px = orbInSky(at, run.skyIn, run.out[name]);
    c.x = Math.round(px.x);
    c.y = Math.round(px.y - run.lift);
    shown.push({ ...at, px: c.x, py: c.y });
  }
  syncMoonOccult(layer, run.bodies.moon, run.at.moon);
  run.shown = shown;
}

/** Each frame: the bodies that show move with the camera (no allocation). */
function follow(layer) {
  if (!run.bodies || run.reason || run.bodies.sun.destroyed || run.bodies.moon.destroyed || !readLayer(layer)) return;
  for (let i = 0; i < 2; i++) {
    const name = i === 0 ? 'sun' : 'moon';
    const c = run.bodies[name];
    const at = run.at[name];
    if (!c.visible || !at) continue;
    const px = orbInSky(at, run.skyIn, run.out[name]);
    c.x = Math.round(px.x);
    c.y = Math.round(px.y - run.lift);
  }
  syncMoonOccult(layer, run.bodies.moon, run.at.moon);
}

/* ------------------------------------------------------------ the panel (?skyorbpanel=1) */

const PANEL_CSS = `
#sky-orb-panel { position: fixed; left: var(--sp-4); bottom: calc(var(--sp-4) * 12); z-index: var(--z-panel);
  background: var(--surface-card); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-md);
  box-shadow: var(--shadow-2); font: var(--fs-sm) var(--font-ui); padding: var(--sp-3) var(--sp-4); display: grid;
  grid-template-columns: auto 1fr; gap: var(--sp-2) var(--sp-3); align-items: center; max-width: 18rem; }
#sky-orb-panel b { grid-column: 1 / -1; }
#sky-orb-panel label { white-space: nowrap; }
#sky-orb-panel input[type="checkbox"] { justify-self: start; }
#sky-orb-panel input[type="range"] { width: 100%; }
`;

function setParams(changes) {
  const url = new URL(globalThis.location.href);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === '') url.searchParams.delete(k);
    else url.searchParams.set(k, String(v));
  }
  globalThis.history?.replaceState?.(globalThis.history.state, '', url.toString());
}

function mountPanel(engine, options) {
  const doc = globalThis.document;
  if (run.panel || !doc?.body) return;
  const style = doc.createElement('style');
  style.textContent = PANEL_CSS;
  doc.head.appendChild(style);
  const box = doc.createElement('div');
  box.id = 'sky-orb-panel';
  const row = (label, el) => {
    const l = doc.createElement('label');
    l.textContent = label;
    box.append(l, el);
    return el;
  };
  const select = (values, now) => {
    const s = doc.createElement('select');
    for (const v of values) s.append(new Option(v, v, false, v === now));
    return s;
  };
  const title = doc.createElement('b');
  title.textContent = 'Sun and moon (QA)';
  box.append(title);
  const styleSel = row('Style', select(SKY_ORB_STYLES, options.style));
  const sizeSel = row('Size', select(Object.keys(SKY_ORB_SIZES), options.size));
  const moonSel = row('Moon', select(['by day', ...SKY_ORB_PHASES], options.phase || 'by day'));
  const live = row('Live clock', doc.createElement('input'));
  live.type = 'checkbox';
  live.checked = options.hour === null;
  const hour = row('Hour', doc.createElement('input'));
  Object.assign(hour, { type: 'range', min: '0', max: '24', step: '0.25' });
  hour.value = String(options.hour ?? (run.sky?.hour || 12));
  const readout = doc.createElement('span');
  readout.style.gridColumn = '1 / -1';
  box.append(readout);
  const show = () => {
    const h = Number(hour.value);
    readout.textContent = live.checked ? 'Following the game clock' : `Pinned at ${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
    hour.disabled = live.checked;
  };
  const apply = () => {
    setParams({
      skyorbstyle: styleSel.value,
      skyorbsize: sizeSel.value,
      skyorbmoon: moonSel.value === 'by day' ? null : moonSel.value,
      skyorbtime: live.checked ? null : hour.value,
    });
    show();
    run.askedAt = -Infinity;
    engine.refreshDametime?.();
  };
  for (const el of [styleSel, sizeSel, moonSel, live]) el.addEventListener('change', apply);
  hour.addEventListener('input', apply);
  // Keys typed into the panel stay in the panel (the game walks on arrows).
  box.addEventListener('keydown', (e) => e.stopPropagation());
  show();
  doc.body.appendChild(box);
  run.panel = box;
}

/* ------------------------------------------------------------ the feature */

export const skyOrbFeature = {
  id: SKY_ORB_FEATURE_ID,

  init() {
    // Settings' switch: asked again on the next frame, so off hides it at once.
    onSkyOrbChange(() => { run.askedAt = -Infinity; });
    exposeQA('groddleSkyOrb', {
      state: () => ({
        reason: run.reason,
        sky: run.sky && { hour: run.sky.hour, followsClock: run.sky.followsClock, indoor: run.sky.indoor },
        sunAtmosphere: run.sky?.sunAtm || CLEAR_SUN_ATMOSPHERE,
        shown: run.shown,
        lift: Math.round(run.lift),
        floor: run.floor.at,
        built: run.built,
        ownOrb: run.ownOrb.deco,
      }),
    });
  },

  onStreetClear() {
    // The view and its layer go with the street; the next street's is asked for afresh.
    clearBodies();
    run.layer = null;
    run.sky = null;
    run.askedAt = -Infinity;
    run.floor.at = null;
    run.floor.y = null;
    run.view.cam = null;
    run.line = null;
    run.lift = 0;
  },

  onTick(dtMs, _now, engine) {
    if (!engine?.started) return;
    orbFloorStep(run.floor, engine.player, dtMs);
    if (run.line !== null && run.sky?.layer?.viewH > 0) orbCameraStep(run.view, engine.player, run.sky.layer.camY || 0, dtMs);
    const now = globalThis.performance?.now?.() ?? Date.now();
    if (now - run.askedAt >= ASK_MS) {
      run.askedAt = now;
      // The setting and, in solo only, the QA flags (online the page has no query and `qa` is false too).
      const options = skyOrbOptions((k) => engine.param?.(k) ?? null, { setting: skyOrbOn(), qa: engine.mode !== 'multiplayer' });
      run.options = options;
      if (!options) {
        if (run.bodies) clearBodies();
        run.reason = 'off';
        if (run.shown.length) run.shown = [];
        publish(engine, null);
        return;
      }
      if (options.panel) mountPanel(engine, options);
      const sky = askSky(engine);
      run.reason = skyOrbReason({ options, followsClock: sky.followsClock, indoor: sky.indoor, ownOrb: run.ownOrb.deco, layer: Boolean(sky.layer) }) || '';
      if (run.reason) {
        hide();
        publish(engine, options);
        return;
      }
      ensureBodies(engine, sky.layer, options);
      run.line = homeLine(engine, sky.layer);
      if (run.line !== null && run.view.cam === null) orbCameraStep(run.view, engine.player, sky.layer.camY || 0, 0);
      settle(sky.layer);
      publish(engine, options);
      return;
    }
    if (!run.options || run.reason || !run.bodies || !run.sky?.layer) return;
    // The sky can rebuild its layer (a zoom, a resize, a graphics reset) and destroy the bodies with it:
    // drop them and ask again next frame rather than move a destroyed body.
    if (run.bodies.sun.destroyed || run.bodies.moon.destroyed || run.sky.layer.destroyed) {
      clearBodies();
      run.layer = null;
      run.askedAt = -Infinity;
      return;
    }
    follow(run.sky.layer);
  },
};

/** Tests: the run state back to a fresh page. */
export function resetSkyOrbRun() {
  clearBodies();
  Object.assign(run, { layer: null, ownOrb: { street: null, deco: null }, askedAt: -Infinity, sky: null, options: null, up: [], at: { sun: null, moon: null }, floor: { at: null, y: null }, view: { cam: null, last: null, jump: false, air: false }, line: null, lift: 0, reason: 'off', last: '', panel: null, shown: [] });
}

/** Tests: the run state. */
export const skyOrbRun = () => run;
