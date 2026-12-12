/**
 * The screen rooks of a Rook attack (Austin 2026-12-01: as Glitch had them): after the Rook's wing
 * beat, rooks walk onto the screen, rake tears across it and peck holes in it, and the damage heals
 * over the next minutes, on whatever street the player is on by then (RookManager.as; the rules and
 * the numbers are js/rook-scratch.js, the art js/rook-scratch-art.js from tools/rook-scratch/build.mjs).
 *
 * The attack itself stays rook-attack-feature's: this asks it for this street's attack
 * (query rookScreenState: phase, wing beats, swoop), solo or online, so online every player's
 * screen plays its own rooks from the shared attack, as each Glitch client did (no server part).
 *
 * Drawn over the street view on a stage layer (label 'world-overlay', so the interaction hint
 * stays above it; the client's rook_damage_container and rook_attack_container were
 * mouseEnabled = mouseChildren = false, TSMainView.as 313-320): nothing here takes a click, and
 * windows and the verb menu are page elements over the canvas, never under it. With
 * prefers-reduced-motion nothing is drawn at all.
 *
 * The art loads when a herald starts on the street (or an attack is found under way), with the
 * Rook's own sheets, and is let go once the attack is over and the last scar has healed.
 *
 * QA: &rookdemo=attack&scratchdemo=1 (a rook rakes a tear at once; heals every 1.5 s), =peck (a rook
 *   walks in and pecks), =attack (the rooks come as after a wing beat), =manual (nothing until
 *   window.groddleScratch.scratch(x, y) or .peck() asks, view px), &scratchheal=<ms> the heal
 *   step, &scratchseed=<n> a repeatable run. Canvas data: scratchState (off | wait | scatter | on |
 *   reduced), scratchArt (none | loading | ready | failed), scratchRooks, scratchDamage, scratchBeats,
 *   scratchLast, scratchMemory (decoded bytes held), scratchView (the view, w x h), scratchAt (damage spots).
 */

import { ROOK_SCRATCH_ART } from '../rook-scratch-art.js?v=cba8ad5a';
import { ROOK_SCRATCH_SETTINGS, allowedRooks, createRookScratch, peckStage, screenAttackWindow, sequenceFrame, tearSpan } from '../rook-scratch.js?v=351cd812';
import { frameTexture, loadHeldTexture, releaseTexture } from '../textures.js?v=0b52501e';

export const ROOK_SCRATCH_FEATURE_ID = 'rook-scratch';
/** How long the art is kept after the attack and the damage are both gone. */
const RELEASE_AFTER_MS = 20000;
const now = () => Date.now();

/** The art's pages: decoded bytes (what the GPU holds while it is loaded). */
export function scratchArtBytes(art = ROOK_SCRATCH_ART) {
  return [...art.rook.pages, art.fx.page].reduce((a, p) => a + p.w * p.h * 4, 0);
}

let reducedWin = null;
let reducedMm = null;
let reducedMql = null;

/** prefers-reduced-motion: no screen rooks and no damage. */
export function reducedMotion(win = globalThis) {
  try {
    const mm = win?.matchMedia;
    if (typeof mm !== 'function') return false;
    if (win !== reducedWin || mm !== reducedMm || !reducedMql) {
      reducedWin = win;
      reducedMm = mm;
      reducedMql = mm.call(win, '(prefers-reduced-motion: reduce)');
    }
    return Boolean(reducedMql?.matches);
  } catch {
    return false;
  }
}

/** QA settings for &scratchdemo: the heal steps come quickly and always. */
export function demoSettings(base = ROOK_SCRATCH_SETTINGS, healMs = 1500) {
  return Object.freeze({ ...base, healLoopMs: healMs, healIdleChance: 0, attackIdleChance: 0 });
}

/** A seeded 0-1 generator (Park-Miller), for &scratchseed. */
export function seededRng(seed) {
  let x = Math.max(1, Math.floor(Math.abs(seed)) % 2147483647);
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

/**
 * The layer the rooks are drawn on: nothing in it is hit-tested (eventMode 'none' and no
 * interactive children), so a click goes through to the street and the Rook as if it were not there.
 */
export function makeScratchLayer(PIXI) {
  const root = new PIXI.Container();
  root.label = 'world-overlay';
  root.eventMode = 'none';
  root.interactiveChildren = false;
  const damage = new PIXI.Container();
  damage.eventMode = 'none';
  const rooks = new PIXI.Container();
  rooks.eventMode = 'none';
  root.addChild(damage, rooks);
  return { root, damage, rooks };
}

let sim = null;
let settings = ROOK_SCRATCH_SETTINGS;
let layer = null;
let art = null; // { status, pages: [Texture], fx: Texture, frames: Map }
let views = new Map(); // object id -> { box, sprite, key }
let street = { tsid: '', base: null, seen: 0, beatAt: 0 };
let demo = null; // { mode, done }
let idleSince = 0;
let lastState = '';
let publishAt = 0;

function ensureSim(engine) {
  if (sim) return sim;
  const seed = Number(engine.param?.('scratchseed'));
  const mode = engine.mode === 'multiplayer' ? null : engine.param?.('scratchdemo');
  if (mode) {
    const heal = Number(engine.param?.('scratchheal'));
    settings = demoSettings(ROOK_SCRATCH_SETTINGS, Number.isFinite(heal) && heal > 0 ? heal : 1500);
    demo = { mode: mode === '1' ? 'scratch' : mode, done: false };
  }
  sim = createRookScratch({ settings, rng: Number.isFinite(seed) && seed > 0 ? seededRng(seed) : Math.random });
  // QA handle, only on a &scratchdemo route: a tear or a peck where a check wants it (view px).
  if (demo) globalThis.groddleScratch = { scratch: (x, y) => Boolean(sim?.forceScratch(Date.now(), { x, y })), peck: () => Boolean(sim?.forcePeck(Date.now())) };
  return sim;
}

// ---------------------------------------------------------------------------
// Art (loaded with the herald, let go when all is healed)
// ---------------------------------------------------------------------------

function loadArt() {
  if (art) return art;
  art = { status: 'loading', pages: [], fx: null, frames: new Map() };
  const mine = art;
  Promise.all([...ROOK_SCRATCH_ART.rook.pages.map((p) => loadHeldTexture(p.path)), loadHeldTexture(ROOK_SCRATCH_ART.fx.page.path)])
    .then((textures) => {
      if (art !== mine) {
        for (const tex of textures) releaseTexture(tex);
        return;
      }
      mine.fx = textures.pop();
      mine.pages = textures;
      mine.status = 'ready';
    })
    .catch(() => {
      if (art === mine) mine.status = 'failed';
    });
  return art;
}

function freeArt() {
  if (!art) return;
  for (const v of views.values()) v.box.destroy({ children: true });
  views = new Map();
  for (const tex of art.frames.values()) tex.destroy(false);
  for (const tex of [...art.pages, art.fx]) if (tex) releaseTexture(tex);
  art = null;
}

/** A cell's texture (cached), or the tear cut to texel columns c0-c1. */
function cellTexture(PIXI, kind, index, cols = null) {
  const cells = kind === 'rook' ? ROOK_SCRATCH_ART.rook.cells : ROOK_SCRATCH_ART.fx.cells;
  const c = cells[index];
  if (!c) return null;
  const key = `${kind}:${index}${cols ? `:${cols[0]}-${cols[1]}` : ''}`;
  let tex = art.frames.get(key);
  if (!tex) {
    const [page, x, y, w, h] = c;
    const src = kind === 'rook' ? art.pages[page] : art.fx;
    const rect = cols ? new PIXI.Rectangle(x + cols[0], y, cols[1] - cols[0], h) : new PIXI.Rectangle(x, y, w, h);
    tex = frameTexture(src.source, rect);
    art.frames.set(key, tex);
  }
  return tex;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function ensureLayer(engine) {
  const stage = engine.stage;
  if (!stage) return null;
  if (!layer || layer.root.destroyed) {
    layer = makeScratchLayer(engine.PIXI);
    stage.addChild(layer.root);
  }
  // Above the Rook's own screen layer (it is made at the herald, after this one may be).
  const mineAt = stage.getChildIndex(layer.root);
  let top = mineAt;
  stage.children.forEach((c, i) => {
    if (c !== layer.root && c.label === 'world-overlay' && i > top) top = i;
  });
  if (top > mineAt) stage.setChildIndex(layer.root, top);
  return layer;
}

function viewFor(engine, id, parent) {
  let v = views.get(id);
  if (!v) {
    const { PIXI } = engine;
    const box = new PIXI.Container();
    box.eventMode = 'none';
    const sprite = new PIXI.Sprite();
    sprite.eventMode = 'none';
    box.addChild(sprite);
    parent.addChild(box);
    v = { box, sprite, key: '' };
    views.set(id, v);
  }
  return v;
}

function place(v, obj) {
  v.box.x = obj.x;
  v.box.y = obj.y;
  v.box.rotation = (obj.r * Math.PI) / 180;
  v.box.scale.set(obj.wh / 600);
}

function showCell(engine, v, kind, index, cols = null, left = null) {
  const cells = kind === 'rook' ? ROOK_SCRATCH_ART.rook.cells : ROOK_SCRATCH_ART.fx.cells;
  const c = cells[index];
  if (!c) {
    v.sprite.visible = false;
    return;
  }
  const key = `${kind}:${index}:${cols ? cols.join('-') : ''}`;
  if (v.key !== key) {
    v.sprite.texture = cellTexture(engine.PIXI, kind, index, cols);
    v.key = key;
  }
  const [, , , , , ox, oy, z] = c;
  v.sprite.visible = true;
  v.sprite.scale.set(1 / z);
  v.sprite.x = left ?? ox;
  v.sprite.y = oy;
}

function draw(engine, t) {
  const L = ensureLayer(engine);
  if (!L || art?.status !== 'ready') return;
  const live = new Set();
  for (const d of sim.damages) {
    if (d.kind === 'peck') {
      if (!d.visible) continue;
      const stage = peckStage(d, t, settings);
      const v = viewFor(engine, d.id, L.damage);
      live.add(d.id);
      place(v, d);
      showCell(engine, v, 'fx', stage > 0 ? ROOK_SCRATCH_ART.fx.pecks[d.damageId][stage - 1] : -1);
    } else {
      const span = tearSpan(d, t, settings);
      const v = viewFor(engine, d.id, L.damage);
      live.add(d.id);
      place(v, d);
      if (!span) {
        v.sprite.visible = false;
        continue;
      }
      const cell = ROOK_SCRATCH_ART.fx.tear.cell;
      const [, , , w, , ox, , z] = ROOK_SCRATCH_ART.fx.cells[cell];
      // Texel columns of the tear left in view (whole texels, so a heal step reuses its cuts).
      const c0 = Math.max(0, Math.min(w - 1, Math.round((span.left - ox) * z)));
      const c1 = Math.max(c0 + 1, Math.min(w, Math.round((span.right - ox) * z)));
      showCell(engine, v, 'fx', cell, [c0, c1], ox + c0 / z);
    }
  }
  for (const r of sim.rooks) {
    const v = viewFor(engine, `r${r.id}`, L.rooks);
    live.add(`r${r.id}`);
    v.box.visible = r.visible;
    if (!r.visible) continue;
    place(v, r);
    showCell(engine, v, 'rook', sequenceFrame(r.seq, t, settings).cell);
  }
  for (const [id, v] of views) {
    if (live.has(id)) continue;
    v.box.destroy({ children: true });
    views.delete(id);
  }
}

// ---------------------------------------------------------------------------
// The attack's state
// ---------------------------------------------------------------------------

/** Wing beats this street has shown since the player came (the client counted from startIncident). */
function trackBeats(engine, st, t) {
  if (street.tsid !== engine.streetTsid) street = { tsid: engine.streetTsid, base: null, seen: 0, beatAt: 0 };
  if (!st) {
    street.base = null;
    street.seen = 0;
    return;
  }
  const beats = Math.max(0, Math.floor(st.wingBeats || 0));
  if (street.base == null || beats < street.base) street.base = beats;
  const seen = beats - street.base;
  if (seen > street.seen) street.beatAt = t;
  street.seen = seen;
}

function publish(engine, state, t) {
  if (t < publishAt && state === lastState) return;
  publishAt = t + 250;
  lastState = state;
  engine.setData?.('scratchState', state);
  engine.setData?.('scratchArt', art ? art.status : 'none');
  engine.setData?.('scratchRooks', String(sim ? sim.rooks.filter((r) => r.visible).length : 0));
  engine.setData?.('scratchDamage', sim ? sim.damages.filter((d) => d.kind === 'scratch' || d.visible).map((d) => (d.kind === 'peck' ? `peck:${d.damageId}${d.stage}` : `scratch:${d.heal}`)).join(',') : '');
  engine.setData?.('scratchBeats', String(street.seen));
  engine.setData?.('scratchLast', sim?.log.at(-1) || '');
  engine.setData?.('scratchMemory', String(art?.status === 'ready' ? scratchArtBytes() : 0));
  const cam = engine.camera;
  engine.setData?.('scratchView', cam ? `${Math.round(cam.w)}x${Math.round(cam.h)}` : '');
  engine.setData?.('scratchAt', sim ? sim.damages.slice(0, 4).map((d) => `${Math.round(d.x)},${Math.round(d.y)}`).join(' ') : '');
}

export const rookScratchFeature = {
  id: ROOK_SCRATCH_FEATURE_ID,

  onStreetClear() {
    // RookManager.onExitingALocThatIsRooked: the rooks go with the street; the damage stays on the screen.
    sim?.dropRooks();
    street = { tsid: '', base: null, seen: 0, beatAt: 0 };
  },

  onTick(dtMs, t, engine) {
    if (!engine.started || !engine.stage) return;
    const s = ensureSim(engine);
    if (reducedMotion()) {
      if (s.rooks.length || s.damages.length) s.clear();
      freeArt();
      if (layer && !layer.root.destroyed) layer.root.visible = false;
      publish(engine, 'reduced', t);
      return;
    }
    if (layer && !layer.root.destroyed) layer.root.visible = true;
    const st = engine.query?.('rookScreenState', engine) || null;
    trackBeats(engine, st, t);
    // The art comes with the herald (R59: loaded before the attack, never in the middle of one).
    if (st || demo) loadArt();
    let windowNow = st ? screenAttackWindow({ phase: st.phase, seenBeats: street.seen, beatAt: street.beatAt, swooping: st.swooping, now: t }, settings) : 'off';
    let allowed = allowedRooks(street.seen, settings);
    const ready = art?.status === 'ready';
    if (demo && ready) {
      if (demo.mode === 'attack') {
        windowNow = 'on';
        allowed = settings.rooksMax;
      } else if (!demo.done && demo.mode !== 'manual') {
        demo.done = true;
        if (demo.mode === 'peck') s.forcePeck(t);
        else s.forceScratch(t);
      }
    }
    // No rooks before their pictures are in (startIncident waited for the load).
    if (!ready) windowNow = 'off';
    const cam = engine.camera || { w: 960, h: 408 };
    s.update(t, { window: windowNow, allowed, view: { w: cam.w, h: cam.h } });
    draw(engine, t);
    // Let the art go once nothing needs it.
    if (art && !st && !demo && !s.rooks.length && !s.damages.length) {
      if (!idleSince) idleSince = t;
      else if (t - idleSince > RELEASE_AFTER_MS) freeArt();
    } else idleSince = 0;
    publish(engine, windowNow === 'off' && st ? (street.seen ? 'off' : 'wait') : windowNow, t);
  },

  /** QA / tests. */
  _state() {
    return { sim, art: art?.status || 'none', street: { ...street }, layer, views: views.size, settings };
  },
  _reset() {
    freeArt();
    sim = null;
    settings = ROOK_SCRATCH_SETTINGS;
    demo = null;
    layer = null;
    street = { tsid: '', base: null, seen: 0, beatAt: 0 };
  },
};
