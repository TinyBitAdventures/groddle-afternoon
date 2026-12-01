/**
 * Symphonious Maximus (register row G90): the rebuilt street behind
 * Cebarkul's wooden door (data and layout in js/symphonious-maximus.js,
 * street JSON from tools/build-symphonious-maximus.mjs).
 *
 * - Ecology: the video shows no animals, trees, vendor or shrine, so the
 *   street gets an empty population (no fallback piggies).
 * - Star-Jinglers (items/toy_star_1.js): touching one plays its note for
 *   everyone on the street (announce_sound_to_all) and sets its state to
 *   "glow", which nothing resets, so a touched star keeps cycling its
 *   29-frame glow. Glowing stars are remembered in the street's slot. Each
 *   star's note is the street data's `sound` (js/symphonious-maximus.js
 *   STAR_NOTES: one fixed note a star, as the toy_star items fixed theirs);
 *   the three big stars in the island gaps play Uralia_Big_Star_1-3 the
 *   same way (BIG_STARS).
 * - Online: other players' positions are already on the street (realtime
 *   feature minimapPlayers), so each page plays the note of a star another
 *   player walks or bounces into and sets its glow, as announce_sound_to_all
 *   and setAndBroadcastState did; nothing new goes over the wire.
 * - The craters' bounce is street event data (location-events feature).
 * - Sound pads (report #824, js/symphonious-maximus.js soundPads): craters c6
 *   and c7's bowls sound their low drum on a bounce, and the oval of light
 *   over the blue mushroom tree plays guiro_short_1.2 when an avatar passes
 *   through it; on the same touch path, yours or another player's, with the
 *   drums' cooldown and no change on screen. Data: symphoniousPads,
 *   symphoniousPadHits.
 * - Glow orbs and soil notes (G104, from four player Snaps): the street's
 *   `glowOrbs` are clean vector discs (white disc, dark gap, pale ring; no
 *   CC0 art has them) drawn into the middleground behind the trees and
 *   islands, drifting slowly; `soilArt` places the music-note burrow
 *   (zutto1.swf ground_large_2's top) in the soil band. Data: symphoniousOrbs.
 * - Orb drums (js/symphonious-maximus.js ORB_DRUMS): each orb is a drum pad
 *   on the stars' own touch path (ring): a touch, yours or another
 *   player's, plays the orb's drum one-shot, at most once per
 *   `drumCooldownMs`; nothing on screen changes (no glow). The touch box
 *   follows the orb's drift. Data: symphoniousDrums, symphoniousDrumHits.
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GUVR3SGQ6EF3400 (or through
 * Cebarkul's door: doordemo=GIF12PMQ5121D68&doorautoplay=1). Add
 * &symphoniousreset=1 to clear the glowing stars. Data: symphoniousStars,
 * symphoniousGlowing, symphoniousTouches, symphoniousLast (star id),
 * symphoniousLastSound (its key), symphoniousRemoteTouches.
 */

import { textureFromUrl } from '../textures.js?v=876c267d';
import { ORB_DRUM_COOLDOWN_MS, STAR_JINGLER, SYMPHONIOUS_LABEL, SYMPHONIOUS_SOURCE_TSID, glowAlpha, isSymphoniousTsid, touchesPad, touchesStar } from '../symphonious-maximus.js?v=3c61f67b';

export const SYMPHONIOUS_FEATURE_ID = 'symphonious-maximus';
const STAR_Z = 12;
const DATA_MS = 250;

let views = []; // { star, base, glow, touching, remote; orbs: drum, orb, rungAt; pads: pad, rungAt }
let orbs = []; // { g, x, y, phase }
let extras = []; // soil sprites
let orbDrift = { amp: 0, periodMs: 1 };
let slot = null;
let active = false;
let touches = 0;
let remoteTouches = 0;
let last = '';
let lastSound = '';
let starSound = STAR_JINGLER.sound;
let drumCooldownMs = ORB_DRUM_COOLDOWN_MS;
let drumHits = 0;
let padHits = 0;
let lastData = 0;

export const isSymphonious = isSymphoniousTsid;

function clear() {
  for (const v of views) {
    for (const s of [v.base, v.glow]) if (s && !s.destroyed) s.destroy();
  }
  views = [];
  for (const o of [...orbs.map((v) => v.g), ...extras]) if (o && !o.destroyed) o.destroy();
  orbs = [];
  extras = [];
  slot = null;
  active = false;
}

function publish(engine, now = Date.now(), force = false) {
  if (!force && now - lastData < DATA_MS) return;
  lastData = now;
  engine.setData('symphoniousStars', active ? views.filter((v) => !v.big && !v.drum && !v.pad).length : 0);
  engine.setData('symphoniousDrums', active ? views.filter((v) => v.drum).length : 0);
  engine.setData('symphoniousDrumHits', drumHits);
  engine.setData('symphoniousPads', active ? views.filter((v) => v.pad).length : 0);
  engine.setData('symphoniousPadHits', padHits);
  engine.setData('symphoniousGlowing', active ? Object.keys(slot?.glowing || {}).length : 0);
  engine.setData('symphoniousTouches', touches);
  engine.setData('symphoniousLast', last);
  engine.setData('symphoniousLastSound', lastSound);
  engine.setData('symphoniousRemoteTouches', remoteTouches);
  engine.setData('symphoniousOrbs', active ? orbs.length : 0);
}

function starSprite(engine, url, x, y, scale) {
  const sprite = new engine.PIXI.Sprite(textureFromUrl(url));
  sprite.anchor.set(0.5, 0.5);
  sprite.width = STAR_JINGLER.w * scale;
  sprite.height = STAR_JINGLER.h * scale;
  sprite.x = x;
  sprite.y = y;
  sprite.zIndex = STAR_Z;
  engine.entityLayer.addChild(sprite);
  return sprite;
}

/** A street layer's container, found through one of its decos (orbs: the middleground, behind its trees and islands). */
function layerOf(engine, decoId) {
  return engine.decoViews?.get?.(decoId)?.parent || null;
}

/** One orb: pale ring, dark gap, white disc (the Snaps' shape), centred on 0,0. */
function orbGraphic(PIXI, r, shape) {
  const g = new PIXI.Graphics();
  g.circle(0, 0, r).fill({ color: 0xffffff, alpha: shape.ringAlpha });
  g.circle(0, 0, r * shape.gap).fill({ color: shape.gapColor, alpha: shape.gapAlpha });
  g.circle(0, 0, r * shape.disc).fill({ color: 0xffffff, alpha: 1 });
  return g;
}

function drawExtras(street, engine) {
  const PIXI = engine.PIXI;
  const parent = layerOf(engine, 'island_teal');
  const host = parent || engine.entityLayer;
  const soil = layerOf(engine, 'sym_soil_1');
  const data = street.glowOrbs;
  if (data?.orbs?.length && data.shape) {
    orbDrift = data.drift || orbDrift;
    data.orbs.forEach((o, i) => {
      const g = orbGraphic(PIXI, o.r, data.shape);
      g.x = o.x;
      g.y = o.y;
      g.zIndex = parent ? 5 : 1;
      host.addChild(g);
      orbs.push({ g, x: o.x, y: o.y, phase: (i * 0.37) % 1, data: o });
    });
  }
  for (const a of street.soilArt || []) {
    const spr = new PIXI.Sprite(textureFromUrl(a.file));
    spr.anchor.set(0.5, 0);
    spr.width = a.w;
    spr.height = a.h;
    spr.x = a.x;
    spr.y = a.y;
    spr.zIndex = soil ? 3 : 0;
    (soil || engine.entityLayer).addChild(spr);
    extras.push(spr);
  }
}

/** Other players on the street (online), as feet x, y; [] in solo. */
function remotePlayers(engine) {
  const list = engine.query?.('minimapPlayers');
  return Array.isArray(list) ? list : [];
}

/** Does feet (x, y) touch a view's star, orb or pad? */
const hits = (v, x, y) => (v.pad ? touchesPad(v.star, x, y) : touchesStar(v.star, x, y));

/** Ids of the other players touching a view. */
function remotesIn(v, engine) {
  return remotePlayers(engine).filter((r) => hits(v, r.x, r.y)).map((r) => r.id);
}

/**
 * onPlayerCollision: announce_sound_to_all(<the star's note>), setAndBroadcastState('glow').
 * An orb drum (ours, ORB_DRUMS) or a sound pad plays the same way but sets no glow, and not again inside its cooldown.
 */
function ring(v, engine, t, remote) {
  if (v.drum || v.pad) {
    if (t - v.rungAt < drumCooldownMs) return;
    v.rungAt = t;
  }
  const sound = v.star.sound || starSound;
  engine.playSound(sound, { volume: remote ? 0.45 : 0.6, allowMultiple: true });
  // Setting the state again restarts the glow from its first frame.
  if (v.drum) drumHits += 1;
  else if (v.pad) padHits += 1;
  else slot.glowing[v.star.id] = t;
  if (remote) remoteTouches += 1;
  else touches += 1;
  last = v.star.id;
  lastSound = sound;
}

export const symphoniousMaximusFeature = {
  id: SYMPHONIOUS_FEATURE_ID,

  /** No animals, trees, rocks, vendor, shrine or quoins in the recording. */
  ecologyOverride(street) {
    if (!isSymphonious(street?.tsid)) return null;
    return { label: SYMPHONIOUS_LABEL, sourceTsid: SYMPHONIOUS_SOURCE_TSID, counts: {}, empty: true };
  },

  onStreetEnter(street, engine) {
    clear();
    const data = street?.starJinglers;
    if (!isSymphonious(street?.tsid) || !data || engine.transientInstance?.() || engine.homeContext?.().inHome) {
      publish(engine, Date.now(), true);
      return;
    }
    active = true;
    slot = engine.streetSlot(SYMPHONIOUS_FEATURE_ID);
    if (engine.param('symphoniousreset') === '1' || !slot.glowing || typeof slot.glowing !== 'object') slot.glowing = {};
    const p = engine.player;
    starSound = data.sound || STAR_JINGLER.sound;
    const bigs = (data.bigStars || []).map((b, i) => ({ id: `big_star_${i + 1}`, ...b, scale: b.scale || 2 }));
    for (const star of [...(data.stars || []), ...bigs]) {
      const k = star.scale || 1;
      const base = starSprite(engine, STAR_JINGLER.art, star.x, star.y, k);
      const glow = starSprite(engine, STAR_JINGLER.glowArt, star.x, star.y, k);
      glow.zIndex = STAR_Z + 1;
      glow.visible = Boolean(slot.glowing[star.id]);
      // Arriving inside a star is not a touch; nor is another player standing in one when you arrive.
      const v = { star, big: k > 1, base, glow };
      views.push(Object.assign(v, { touching: Boolean(p && hits(v, p.x, p.y)), remote: new Set(remotesIn(v, engine)) }));
    }
    drawExtras(street, engine);
    // Orb drums: the orbs join the stars' touch path, their box following the drawn (drifting) orb.
    drumCooldownMs = street.glowOrbs?.drumCooldownMs ?? ORB_DRUM_COOLDOWN_MS;
    for (const o of orbs) {
      if (!o.data?.sound) continue;
      const star = { id: o.data.id, x: o.x, y: o.y, r: o.data.r, sound: o.data.sound };
      const v = { star, drum: true, orb: o, base: null, glow: null, rungAt: -Infinity };
      views.push(Object.assign(v, { touching: Boolean(p && hits(v, p.x, p.y)), remote: new Set(remotesIn(v, engine)) }));
    }
    // Sound pads (report #824): the drum craters and the shimmer, as boxes.
    for (const pad of street.soundPads || []) {
      if (!pad?.sound) continue;
      const v = { star: { ...pad }, pad: true, base: null, glow: null, rungAt: -Infinity };
      views.push(Object.assign(v, { touching: Boolean(p && hits(v, p.x, p.y)), remote: new Set(remotesIn(v, engine)) }));
    }
    publish(engine, Date.now(), true);
  },

  onStreetClear() {
    clear();
  },

  onTick(dtMs, now, engine) {
    if (!active || !slot) return;
    const p = engine.player;
    const t = Date.now();
    for (const o of orbs) {
      const a = ((t / orbDrift.periodMs + o.phase) % 1) * Math.PI * 2;
      o.g.y = o.y + Math.sin(a) * orbDrift.amp;
      o.g.x = o.x + Math.sin(a * 0.5) * orbDrift.amp * 0.6;
    }
    const others = remotePlayers(engine);
    for (const v of views) {
      if (v.orb) {
        v.star.x = v.orb.g.x;
        v.star.y = v.orb.g.y;
      }
      const inside = Boolean(p && hits(v, p.x, p.y));
      if (inside && !v.touching) ring(v, engine, t, false);
      v.touching = inside;
      const now = new Set();
      for (const r of others) {
        if (!hits(v, r.x, r.y)) continue;
        now.add(r.id);
        if (!v.remote.has(r.id)) ring(v, engine, t, true);
      }
      v.remote = now;
      const since = slot.glowing[v.star.id];
      if (v.glow && !v.glow.destroyed) {
        v.glow.visible = Boolean(since);
        if (since) v.glow.alpha = glowAlpha(t - since);
      }
    }
    publish(engine, t);
  },
};
