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
 * - Slice 3: a String of Lights wound round it (the row's `strung`) hangs 21 little bulbs on its
 *   garlands: glowing on the fx layer and twinkling when the tree is lit, their glass shown in the
 *   room (under the darkening) when it is not. Taken down, the String goes back in the pack.
 *
 * QA: window.groddleKeepsake: state(), toggle(uid), lit(uid, on), string(uid, on), giveString(), place(x, lit) (one set straight into the room
 * on show, for shots); canvas data keepsakes (uid:lit, ';'),
 * keepsakesVisit (count lit in a visited house).
 */

import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { anchorBottomCentre } from '../sprite-feet.js?v=209db06c';
import { textureFromUrl } from '../textures.js?v=a795644d';
import { homesFeature } from './homes-feature.js?v=dbc291b2';
import { INTERIOR } from '../home-decor.js?v=58e390b3';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=a765eb41';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_LIGHTS, KEEPSAKE_STAR, KEEPSAKE_TEXT as T, STRING_BULB, STRING_BULB_ART, STRING_CLASS, STRING_COLOURS, STRING_ITEM, STRING_SPOTS, keepsakeLit, keepsakeStrung, keepsakeTwinkle } from '../glitchmas-keepsake.js?v=a141706a';

export const GLITCHMAS_KEEPSAKE_ID = 'glitchmas-keepsake';
export const CLASS_KEEPSAKE_TARGET = 'glitchmas_keepsake';
const VERB_ON = 'keepsake_light_up';
const VERB_OFF = 'keepsake_lights_out';
const VERB_STRING = 'keepsake_string_on';
const VERB_UNSTRING = 'keepsake_string_off';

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
    .filter((p) => (keepsakeLit(p?.item) || keepsakeStrung(p?.item)) && p.box && !p.box.destroyed)
    .map(({ item, box }) => ({ row: item, x: (box.parent?.x || 0) + box.x, y: box.y }));
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    for (const c of [e.box, e.lights, e.string]) if (c && !c.destroyed) c.destroy({ children: true });
  }
  drawn = new Map();
}

function sceneKey(engine) {
  const here = treesHere(engine);
  const away = visitTreesHere(engine);
  if (!here.length && !away.length) return '';
  const st = homesFeature._state?.();
  if (st?.scene && !st.scene.__keepsakeId) st.scene.__keepsakeId = Math.random().toString(36).slice(2);
  const own = here.map(({ row, x, y }) => `${row.id}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}:${keepsakeStrung(row)}`).join(',');
  const theirs = away.map(({ row, x, y }) => `v${row.id}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}:${keepsakeStrung(row)}`).join(',');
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
    anchorBottomCentre(s, 'held');
    s.width = KEEPSAKE_ART.w;
    s.height = KEEPSAKE_ART.h;
    if (row.facingRight === false) s.scale.x *= -1;
    c.addChild(s);
  }
  (engine.fxLayer || engine.entityLayer).addChild(c);
  return c;
}

/**
 * The String of Lights' bulbs over one tree, mirrored with it: lit, their glowing art on the fx layer
 * (above the darkening, twinkling); dark, their glass in the room just in front of the tree.
 */
function stringFor(engine, { row, x, y }, lit) {
  const { PIXI } = engine;
  const c = new PIXI.Container();
  c.x = Math.round(x);
  c.y = Math.round(y);
  c.label = 'keepsake-string';
  c.zIndex = 14;
  const flip = row.facingRight === false ? -1 : 1;
  STRING_SPOTS.forEach((p, i) => {
    const s = new PIXI.Sprite(textureFromUrl(STRING_BULB_ART(STRING_COLOURS[i % STRING_COLOURS.length], lit)));
    s.anchor.set(STRING_BULB.anchorX, STRING_BULB.anchorY);
    s.width = STRING_BULB.w;
    s.height = STRING_BULB.h;
    s.x = p.x * flip;
    s.y = p.y + 1;
    s.rotation = ((i * 5) % 7 - 3) / 14; // each hangs a little its own way
    c.addChild(s);
  });
  (lit ? engine.fxLayer || engine.entityLayer : engine.entityLayer).addChild(c);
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
      subtitle: keepsakeLit(t.row) ? (keepsakeStrung(t.row) ? T.subtitleStrung : T.subtitleLit) : T.subtitleDark,
      sprite: box,
      chooserIcon: KEEPSAKE_ART.path,
      // uid: the piece's id, so pressing on it still lifts it to move (homes-feature targetIsPiece).
      state: { uid: t.row.id, itemClass: KEEPSAKE_CLASS },
    });
    const lit = keepsakeLit(t.row);
    drawn.set(t.row.id, { target, box, lights: lit ? lightsFor(engine, t) : null, string: keepsakeStrung(t.row) ? stringFor(engine, t, lit) : null, row: t.row });
  }
  for (const t of visitTreesHere(engine)) {
    const lit = keepsakeLit(t.row);
    drawn.set(`v${t.row.id}`, { lights: lit ? lightsFor(engine, t) : null, string: keepsakeStrung(t.row) ? stringFor(engine, t, lit) : null, row: t.row });
  }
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
  // A lit String's bulbs breathe in the same three groups, one bulb in three each.
  for (const e of drawn.values()) {
    if (!e.string || e.string.destroyed || !keepsakeLit(e.row)) continue;
    e.string.children.forEach((b, i) => { b.alpha = 0.55 + 0.45 * a[i % 3]; });
  }
}

/** Wind your String of Lights round your tree `uid` (one from the pack), or take it down (back to the pack). */
function setStrung(engine, uid, on) {
  const row = ownRow(engine, uid);
  if (!row || keepsakeStrung(row) === on) return false;
  if (on) {
    if (countItem(engine.inv, STRING_CLASS) < 1) return false;
    removeItem(engine.inv, STRING_CLASS, 1);
    row.strung = true;
  } else {
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
    if (addItem(engine.inv, STRING_CLASS, 1) === false) return false;
    delete row.strung;
  }
  engine.updateHud?.();
  engine.save?.();
  engine.playSound?.('CLICK_SUCCESS');
  engine.pushActivity?.(on ? T.strungLine : T.unstrungLine);
  redraw(engine, true);
  return true;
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
  engine.setData('keepsakes', treesHere(engine).map(({ row }) => `${row.id}:${keepsakeLit(row) ? 1 : 0}${keepsakeStrung(row) ? 's' : ''}`).join(';'));
  engine.setData('keepsakesVisit', String(visitTreesHere(engine).length));
}

export const glitchmasKeepsakeFeature = {
  id: GLITCHMAS_KEEPSAKE_ID,

  init(engine) {
    engineRef = engine;
    exposeQA('groddleKeepsake', {
      state: () => ({ here: treesHere(engine).map(({ row, x, y }) => ({ uid: row.id, lit: keepsakeLit(row), strung: keepsakeStrung(row), x, y })), visit: visitTreesHere(engine).length, drawn: drawn.size }),
      toggle: (uid) => setLit(engine, uid, !keepsakeLit(ownRow(engine, uid))),
      lit: (uid, on = true) => setLit(engine, uid, on),
      string: (uid, on = true) => setStrung(engine, uid, on),
      giveString: () => { ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] }); addItem(engine.inv, STRING_CLASS, 1); engine.updateHud?.(); return countItem(engine.inv, STRING_CLASS); },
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
    const verbs = [on
      ? { id: VERB_OFF, label: T.lightsOut, tooltip: T.lightsOutTip, enabled: true, primary: true, durationMs: 0 }
      : { id: VERB_ON, label: T.lightUp, tooltip: T.lightUpTip, enabled: true, primary: true, durationMs: 0 }];
    if (keepsakeStrung(row)) verbs.push({ id: VERB_UNSTRING, label: T.stringOff, tooltip: T.stringOffTip, enabled: true, durationMs: 0 });
    else if (countItem(engine.inv, STRING_CLASS) > 0) verbs.push({ id: VERB_STRING, label: T.stringOn, tooltip: T.stringOnTip, enabled: true, durationMs: 0 });
    return verbs;
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS_KEEPSAKE_TARGET) return false;
    if (verbId === VERB_STRING || verbId === VERB_UNSTRING) {
      setStrung(engine, target?.state?.uid, verbId === VERB_STRING);
      return true;
    }
    if (verbId !== VERB_ON && verbId !== VERB_OFF) return false;
    setLit(engine, target?.state?.uid, verbId === VERB_ON);
    return true;
  },
};

void engineRef;
