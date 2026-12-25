/**
 * Light the fire / Put out the fire on a Fireplace in your own home (#1173, ours: Austin 2026-12-10; the
 * rules are js/home-fireplace.js, the fire drawn by js/fireplace-view.js from homes-feature furnitureView).
 *
 * Each Fireplace in a room of your own home (the house, a Tower floor, the apartment, the treehouse; not
 * while decorating, where the piece's card has the same switch) gets an invisible hit box over its art,
 * as seats-feature's seats do, with its verbs: Light the fire while it is out, Put out the fire while it
 * burns (first), then the piece's dimmer and its style, as the piece's menu has them (homes-feature
 * pieceLightVerbs, pieceStyleVerb). The switch is homes-feature's: the placed row's `lit`, saved with the
 * house, which a visitor sees as the site keeps it. A visitor gets no verb (the fire is the owner's).
 *
 * QA: canvas data fireplaces (id:1 lit, id:0 out, ';').
 */

import { furnitureSize } from '../home-decor.js?v=9ca52f04';
import { pieceLabel } from '../furniture-upgrades.js?v=5b10dd31';
import { FIREPLACE_TEXT as T, fireVerb, fireplaceLit, isFireplace, mayTendFire } from '../home-fireplace.js?v=d9ea6272';
import { homesFeature } from './homes-feature.js?v=c9024860';

export const FIREPLACE_ID = 'fireplace';
export const CLASS_FIREPLACE_TARGET = 'home_fireplace';

let drawn = new Map();
let drawnKey = '';

/** The room of your own home on show (not decorating), else null. */
function ownRoom(engine) {
  if (!mayTendFire(engine?.homeContext?.())) return null;
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction || st.mode) return null;
  return st;
}

function ownRow(engine, id) {
  return ownRoom(engine)?.decor?.placed?.find((p) => p.id === Number(id) && isFireplace(p)) || null;
}

/** Your Fireplaces on show, each with the world point its furniture view stands on. */
function fireplacesHere(engine) {
  const st = ownRoom(engine);
  if (!st) return [];
  const views = st.scene?.furnitureViews;
  return (st.decor?.placed || []).filter(isFireplace).map((row) => {
    const view = views?.get(row.id);
    if (!view || view.destroyed) return null;
    return { row, view, x: (view.parent?.x || 0) + view.x, y: (view.parent?.y || 0) + view.y };
  }).filter(Boolean);
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
  }
  drawn = new Map();
}

function sceneKey(engine) {
  const here = fireplacesHere(engine);
  if (!here.length) return '';
  // The views themselves: a room drawn again (a style, a move, the fire) makes new ones.
  return `${engine.streetTsid}|${here.map(({ row, view, x, y }) => `${row.id}:${Math.round(x)}:${Math.round(y)}:${row.upgradeId || ''}:${fireplaceLit(row) ? 1 : 0}:${view.uid ?? ''}`).join(',')}`;
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer || !engine.register) return;
  for (const f of fireplacesHere(engine)) {
    const { w, h } = furnitureSize(f.row.classTsid, f.row.upgradeId);
    const box = new PIXI.Container();
    box.x = Math.round(f.x);
    box.y = Math.round(f.y);
    box.zIndex = 12;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    // The rim traces the Fireplace's own art (homes-feature furnitureView).
    box.rimArt = () => (f.view && !f.view.destroyed ? f.view.art : null);
    engine.entityLayer.addChild(box);
    const lit = fireplaceLit(f.row);
    const target = engine.register({
      featureId: FIREPLACE_ID,
      classId: CLASS_FIREPLACE_TARGET,
      label: pieceLabel(f.row, 'Fireplace'),
      subtitle: lit ? T.subtitleLit : T.subtitleOut,
      sprite: box,
      // uid: the piece's id, so pressing on it still lifts it to move (homes-feature targetIsPiece).
      state: { uid: f.row.id, itemClass: f.row.classTsid },
    });
    drawn.set(f.row.id, { target, box, row: f.row });
  }
}

function publish(engine) {
  engine?.setData?.('fireplaces', fireplacesHere(engine).map(({ row }) => `${row.id}:${fireplaceLit(row) ? 1 : 0}`).join(';'));
}

function redraw(engine, force = false) {
  const key = sceneKey(engine);
  if (!force && key === drawnKey) return;
  drawnKey = key;
  draw(engine);
  publish(engine);
}

export const fireplaceFeature = {
  id: FIREPLACE_ID,

  onTick(dtMs, now, engine) {
    redraw(engine);
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
  },

  verbsFor(target, engine) {
    if (target?.classId !== CLASS_FIREPLACE_TARGET) return null;
    const uid = target?.state?.uid;
    if (!fireVerb(ownRow(engine, uid))) return [];
    // The piece's own rows (homes-feature pieceLightVerbs: the fire first, then its glow's dimmer) and its
    // style, as the piece's menu has them (this hit box takes the right-click the menu opened on).
    const rows = homesFeature.pieceLightVerbs?.(uid, engine) || [];
    const style = homesFeature.pieceStyleVerb?.(uid, engine);
    return [...rows.map((v, i) => (i === 0 ? { ...v, primary: true } : v)), ...(style ? [style] : [])];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS_FIREPLACE_TARGET) return false;
    const uid = target?.state?.uid;
    if (!ownRow(engine, uid)) return false;
    if (verbId === 'upgrade' || verbId === 'change_style') return homesFeature.openPieceStyle(uid, engine), true;
    if (!homesFeature.runPieceLightVerb?.(uid, verbId, engine)) return false;
    redraw(engine, true);
    return true;
  },
};
