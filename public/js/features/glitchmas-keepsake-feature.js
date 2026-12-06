/**
 * The Glitchmas Tree keepsake in a home (G1375 slice 2; ours, CC0 tree_xmas): Light up / Lights out
 * on each one placed in your own house, and its lights drawn for everyone who sees it (your house,
 * and a house you visit, from the owner's saved rows). The rules and words are js/glitchmas-keepsake.js;
 * homes-feature draws the felt tree itself (furnitureView, from KEEPSAKE_DECOR's art), this module
 * only its lights.
 *
 * - The lights (three groups of garland stitches and the star's glow, each on the tree's own canvas)
 *   go on the fx layer, above the house's Dametime darkening, so a lit tree glows at night. They
 *   breathe in three groups (keepsakeTwinkle); steady under reduced motion.
 * - The switch is the placed row's `lit` (home-decor normalizePlaced), saved with the house; a tree
 *   picked up goes back dark.
 *
 * QA: window.groddleKeepsake: state(), toggle(uid), lit(uid, on), place(x, lit) (one set straight into the room
 * on show, for shots); canvas data keepsakes (uid:lit, ';'),
 * keepsakesVisit (count lit in a visited house).
 */

import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { textureFromUrl } from '../textures.js?v=612c749b';
import { homesFeature } from './homes-feature.js?v=38a62fef';
import { INTERIOR } from '../home-decor.js?v=74894a3b';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_LIGHTS, KEEPSAKE_STAR, KEEPSAKE_TEXT as T, keepsakeLit, keepsakeTwinkle } from '../glitchmas-keepsake.js?v=b5a3cb3e';

export const GLITCHMAS_KEEPSAKE_ID = 'glitchmas-keepsake';
export const CLASS_KEEPSAKE_TARGET = 'glitchmas_keepsake';
const VERB_ON = 'keepsake_light_up';
const VERB_OFF = 'keepsake_lights_out';

let engineRef = null;
/** Drawn now: key -> { target?, box, lights: Container, row }. */
let drawn = new Map();
let drawnKey = '';
/** The house you visit now (from neighbours-mp-feature's query snapFrameVisit): { tsid, owner, name, pieces, seq } or null. */
let visit = null;

const motion = () => !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

/** The room of your own house on show (outside Decorate and Cultivate), else null (as snap-frame-feature's). */
function ownRoom(engine) {
  if (!engine?.homeContext?.()?.inHome) return null;
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction || st.mode) return null;
  return st;
}

function ownRow(engine, uid) {
  return ownRoom(engine)?.decor?.placed?.find((p) => p.id === Number(uid) && p.classTsid === KEEPSAKE_CLASS) || null;
}

/** Your keepsakes on show here, each with the world point its furniture view stands on. */
function treesHere(engine) {
  const st = ownRoom(engine);
  if (!st) return [];
  const views = st.scene?.furnitureViews;
  return (st.decor?.placed || [])
    .filter((p) => p.classTsid === KEEPSAKE_CLASS)
    .map((row) => {
      const view = views?.get(row.id);
      if (!view || view.destroyed) return null;
      return { row, x: (view.parent?.x || 0) + view.x, y: view.y };
    })
    .filter(Boolean);
}

/** The lit keepsakes of the house you visit, on show here. */
function visitTreesHere(engine) {
  if (!visit || visit.tsid !== engine?.streetTsid) return [];
  return (visit.pieces || [])
    .filter((p) => keepsakeLit(p?.item) && p.box && !p.box.destroyed)
    .map(({ item, box }) => ({ row: item, x: (box.parent?.x || 0) + box.x, y: box.y }));
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    for (const c of [e.box, e.lights]) if (c && !c.destroyed) c.destroy({ children: true });
  }
  drawn = new Map();
}

function sceneKey(engine) {
  const here = treesHere(engine);
  const away = visitTreesHere(engine);
  if (!here.length && !away.length) return '';
  const st = homesFeature._state?.();
  if (st?.scene && !st.scene.__keepsakeId) st.scene.__keepsakeId = Math.random().toString(36).slice(2);
  const own = here.map(({ row, x, y }) => `${row.id}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}`).join(',');
  const theirs = away.map(({ row, x, y }) => `v${row.id}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}`).join(',');
  return `${engine.streetTsid}:${st?.scene?.__keepsakeId || ''}:${visit?.seq || 0}|${own}|${theirs}`;
}

/** The lights over one tree: its three groups and the star, mirrored with the tree. */
function lightsFor(engine, { row, x, y }) {
  const { PIXI } = engine;
  const c = new PIXI.Container();
  c.x = Math.round(x);
  c.y = Math.round(y);
  c.label = 'keepsake-lights';
  for (const url of [...KEEPSAKE_LIGHTS, KEEPSAKE_STAR]) {
    const s = new PIXI.Sprite(textureFromUrl(url));
    s.anchor.set(0.5, 1);
    s.width = KEEPSAKE_ART.w;
    s.height = KEEPSAKE_ART.h;
    if (row.facingRight === false) s.scale.x *= -1;
    c.addChild(s);
  }
  (engine.fxLayer || engine.entityLayer).addChild(c);
  return c;
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const w = KEEPSAKE_ART.w;
  const h = KEEPSAKE_ART.h;
  for (const t of treesHere(engine)) {
    // An invisible hit box over the tree; its rim is the tree's own art (as the Snap Frame's).
    const box = new PIXI.Container();
    box.x = Math.round(t.x);
    box.y = Math.round(t.y);
    box.zIndex = 13;
    const g = new PIXI.Graphics();
    g.rect(-w * 0.4, -h, w * 0.8, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w * 0.8;
    box._worldHitH = h;
    const views = homesFeature._state?.()?.scene?.furnitureViews;
    box.rimArt = () => views?.get(t.row.id)?.art || null;
    engine.entityLayer.addChild(box);
    const target = engine.register({
      featureId: GLITCHMAS_KEEPSAKE_ID,
      classId: CLASS_KEEPSAKE_TARGET,
      label: T.name,
      subtitle: keepsakeLit(t.row) ? T.subtitleLit : T.subtitleDark,
      sprite: box,
      chooserIcon: KEEPSAKE_ART.path,
      // uid: the piece's id, so pressing on it still lifts it to move (homes-feature targetIsPiece).
      state: { uid: t.row.id, itemClass: KEEPSAKE_CLASS },
    });
    drawn.set(t.row.id, { target, box, lights: keepsakeLit(t.row) ? lightsFor(engine, t) : null, row: t.row });
  }
  for (const t of visitTreesHere(engine)) drawn.set(`v${t.row.id}`, { lights: lightsFor(engine, t), row: t.row });
}

function redraw(engine, force = false) {
  const key = sceneKey(engine);
  if (!force && key === drawnKey) return;
  drawnKey = key;
  draw(engine);
  publish(engine);
}

function twinkle(now) {
  const a = keepsakeTwinkle(now, motion());
  for (const e of drawn.values()) {
    const kids = e.lights?.children;
    if (!kids || e.lights.destroyed) continue;
    for (let k = 0; k < 3; k++) if (kids[k]) kids[k].alpha = a[k];
  }
}

/** Light up or out your tree `uid`; saves the house. */
function setLit(engine, uid, on) {
  const row = ownRow(engine, uid);
  if (!row) return false;
  if (on) row.lit = true;
  else delete row.lit;
  engine.save?.();
  engine.playSound?.('CLICK_SUCCESS');
  engine.pushActivity?.(on ? T.litLine : T.outLine);
  redraw(engine, true);
  return true;
}

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('keepsakes', treesHere(engine).map(({ row }) => `${row.id}:${keepsakeLit(row) ? 1 : 0}`).join(';'));
  engine.setData('keepsakesVisit', String(visitTreesHere(engine).length));
}

export const glitchmasKeepsakeFeature = {
  id: GLITCHMAS_KEEPSAKE_ID,

  init(engine) {
    engineRef = engine;
    exposeQA('groddleKeepsake', {
      state: () => ({ here: treesHere(engine).map(({ row, x, y }) => ({ uid: row.id, lit: keepsakeLit(row), x, y })), visit: visitTreesHere(engine).length, drawn: drawn.size }),
      toggle: (uid) => setLit(engine, uid, !keepsakeLit(ownRow(engine, uid))),
      lit: (uid, on = true) => setLit(engine, uid, on),
      place: (x = 400, on = false) => {
        const st = ownRoom(engine);
        if (!st?.decor?.placed) return null;
        const id = st.decor.placed.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1;
        st.decor.placed.push({ id, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: Math.round(Number(x) || 400), y: INTERIOR.floorY, facingRight: true, z: 0, on: null, ...(on ? { lit: true } : {}) });
        homesFeature.refreshFurniture(engine);
        engine.save?.();
        redraw(engine, true);
        return id;
      },
    });
  },

  onTick(dtMs, now, engine) {
    redraw(engine);
    if (drawn.size) twinkle(Date.now());
  },

  /** neighbours-mp-feature, after it draws a room of a house you visit: its lit keepsakes glow too. Answers null so others hear it. */
  snapFrameVisit(info, engine) {
    const owner = Math.floor(Number(info?.owner) || 0);
    visit = owner > 0 && engine?.mode === 'multiplayer'
      ? { tsid: engine.streetTsid, owner, name: String(info?.name || ''), pieces: Array.isArray(info?.spots?.pieces) ? info.spots.pieces : [], seq: (visit?.seq || 0) + 1 }
      : null;
    drawnKey = '';
    redraw(engine);
    return null;
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
    publish(engine);
  },

  verbsFor(target, engine) {
    if (target?.classId !== CLASS_KEEPSAKE_TARGET) return null;
    const row = ownRow(engine, target?.state?.uid);
    if (!row) return [];
    const on = keepsakeLit(row);
    return [on
      ? { id: VERB_OFF, label: T.lightsOut, tooltip: T.lightsOutTip, enabled: true, primary: true, durationMs: 0 }
      : { id: VERB_ON, label: T.lightUp, tooltip: T.lightUpTip, enabled: true, primary: true, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS_KEEPSAKE_TARGET || (verbId !== VERB_ON && verbId !== VERB_OFF)) return false;
    setLit(engine, target?.state?.uid, verbId === VERB_ON);
    return true;
  },
};

void engineRef;
