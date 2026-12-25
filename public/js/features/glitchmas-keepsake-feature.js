/**
 * The Glitchmas Tree keepsake in a home (G1375 slice 2; ours, CC0 tree_xmas): Light up / Lights out
 * on each one placed in your own house, and its lights drawn for everyone who sees it (your house,
 * and a house you visit, from the owner's saved rows). The rules and words are js/glitchmas-keepsake.js;
 * homes-feature draws the felt tree itself (furnitureView, from KEEPSAKE_DECOR's art), this module
 * only its lights.
 *
 * - The lights (three groups of garland stitches and the star's glow, each on the tree's own canvas)
 *   draw in the tree's own furniture view, just over its art (homelights, Austin 2026-12-12: "Home tree
 *   lights: draw them with the tree"): in its furniture layer, so the avatar stands in front of a tree
 *   on the back strips and behind one on the front strip, and they go wherever the tree goes (moved,
 *   flipped, tilted, nudged, to the other layer) and hide with it under the furniture cull (#1232). They
 *   were on the fx layer, over every avatar (a tree behind the player had its lights across the player).
 *   At night a lit tree is a light in the room (home-night markHomeLight, as a lamp: KEEPSAKE_GLOW), so
 *   the room's night map stays light round it and its lights keep their brightness under the darkening.
 *   They breathe in three groups (keepsakeTwinkle); steady under reduced motion.
 * - The switch is the placed row's `lit` (home-decor normalizePlaced), saved with the house; a tree
 *   picked up goes back dark.
 * - Slice 3: a String of Lights wound round it (the row's `strung`) hangs 21 little bulbs on its
 *   garlands, over the tree's lights in its view: glowing and twinkling when the tree is lit, their
 *   glass shown when it is not. Taken down, the String goes back in the pack.
 *
 * - lights1212: the String of Lights' pack card has String round your tree (packVerbs), the same as
 *   the placed tree's own String the lights on the nearest tree here with no string yet; with no tree
 *   in your room (or away from home, or in Decorate) it is shown locked, its reason saying what to do.
 *
 * QA: window.groddleKeepsake: state(), packVerb() (the pack card's row), toggle(uid), lit(uid, on), string(uid, on), giveString(), place(x, lit) (one set straight into the room
 * on show, for shots); canvas data keepsakes (uid:lit, ';'),
 * tests/keepsake-house-lights-browser.test.js (draw order, the cull and the night, in Chrome);
 * keepsakesVisit (count lit in a visited house).
 */

import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { anchorBottomCentre } from '../sprite-feet.js?v=8ed95d2e';
import { textureFromUrl } from '../textures.js?v=68c7cf1a';
import { homesFeature } from './homes-feature.js?v=4d6ad394';
import { INTERIOR } from '../home-decor.js?v=ec345cb3';
import { isYardPiece } from '../home-campfire.js?v=a181dd48';
import { markHomeLight } from '../home-night.js?v=eca63afa';
import { addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { saveStore } from '../save-store.js?v=73050a51';
import { isTouchDevice } from '../touch-controls.js?v=f92dbb0c';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_GLOW, KEEPSAKE_ITEM, KEEPSAKE_LIGHTS, KEEPSAKE_STAR, KEEPSAKE_TEXT as T, STRING_BULB, STRING_BULB_ART, STRING_CLASS, STRING_COLOURS, STRING_ITEM, STRING_SPOTS, STRING_TEXT, keepsakeLit, keepsakeStrung, keepsakeTwinkle } from '../glitchmas-keepsake.js?v=d540a171';
import { TREE_BADGE, TREE_BADGE_COUNTER, TREE_SEASON } from '../glitchmas-tree.js?v=ac718de1';
import { activeSeasons, parseSeasonDate } from '../seasons.js?v=f56d18d5';

export const GLITCHMAS_KEEPSAKE_ID = 'glitchmas-keepsake';
export const CLASS_KEEPSAKE_TARGET = 'glitchmas_keepsake';
const VERB_ON = 'keepsake_light_up';
const VERB_OFF = 'keepsake_lights_out';
const VERB_STRING = 'keepsake_string_on';
const VERB_UNSTRING = 'keepsake_string_off';
/** lights1212: the String of Lights' own pack verb. */
export const VERB_PACK_STRING = 'keepsake_string_pack';
/** #1409: plain-English disabled reason when a non-decorator inspects a Group Hall's Glitchmas Tree. */
export const HALL_DECORATE_REASON = "Only group decorators can change the hall's Glitchmas tree.";

let engineRef = null;
/** Drawn now: key -> { target?, box, lights: Container (in the tree's view), string, view, row }. */
let drawn = new Map();
let drawnKey = '';
/** The house you visit now (from neighbours-mp-feature's query snapFrameVisit): { tsid, owner, name, pieces, seq } or null. */
let visit = null;
/** #1409: the active Group Hall Room or Library (from group-hall-social-feature's hallRoomShown): { tsid, pieces, decor, decorate, decorating, seq } or null. */
let hall = null;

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

/** Each furniture view's own number: a room drawn again (renderFurniture) makes new views, so the lights go on again. */
let viewSeq = 0;
const viewKey = (view) => (view ? (view.keepsakeView ||= ++viewSeq) : 0);

/** Your keepsakes on show here, each with its furniture view and the world point it stands on. */
function treesHere(engine) {
  const st = ownRoom(engine);
  if (!st) return [];
  const views = st.scene?.furnitureViews;
  return (st.decor?.placed || [])
    .filter((p) => p.classTsid === KEEPSAKE_CLASS)
    .map((row) => {
      const view = views?.get(row.id);
      if (!view || view.destroyed) return null;
      return { row, view, x: (view.parent?.x || 0) + view.x, y: (view.parent?.y || 0) + view.y };
    })
    .filter(Boolean);
}

/** The active Group Hall Room or Library on show here, else null. */
function activeHall(engine) {
  return hall && hall.tsid === engine?.streetTsid ? hall : null;
}

function hallDecorating(engine) {
  return Boolean(activeHall(engine)?.decorating?.());
}

function hallRow(engine, uid) {
  const h = activeHall(engine);
  if (!h) return null;
  const id = Number(uid);
  return (h.pieces || []).find((p) => p?.item?.id === id && p.item.classTsid === KEEPSAKE_CLASS)?.item
    || (h.decor?.placed || []).find((p) => p.id === id && p.classTsid === KEEPSAKE_CLASS)
    || null;
}

/** Keepsakes standing in the active Group Hall Room or Library, each with its furniture view and world point. */
function hallTreesHere(engine) {
  const h = activeHall(engine);
  if (!h) return [];
  return (h.pieces || [])
    .filter((p) => p?.item?.classTsid === KEEPSAKE_CLASS && p.box && !p.box.destroyed)
    .map(({ item, box }) => ({ row: item, view: box, x: (box.parent?.x || 0) + box.x, y: (box.parent?.y || 0) + box.y }));
}

/** The lit keepsakes of the house you visit, on show here. */
function visitTreesHere(engine) {
  if (!visit || visit.tsid !== engine?.streetTsid) return [];
  return (visit.pieces || [])
    .filter((p) => (keepsakeLit(p?.item) || keepsakeStrung(p?.item)) && p.box && !p.box.destroyed)
    .map(({ item, box }) => ({ row: item, view: box, x: (box.parent?.x || 0) + box.x, y: (box.parent?.y || 0) + box.y }));
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    for (const c of [e.box, e.lights, e.string]) if (c && !c.destroyed) c.destroy({ children: true });
    // Its light in the room's night map goes out with its lights (drawn again while lit).
    if (e.view && !e.view.destroyed && e.view.homeLight?.keepsake) delete e.view.homeLight;
  }
  drawn = new Map();
}

function sceneKey(engine) {
  const here = treesHere(engine);
  const hallTrees = hallTreesHere(engine);
  const away = visitTreesHere(engine);
  if (!here.length && !hallTrees.length && !away.length) return '';
  const st = homesFeature._state?.();
  if (st?.scene && !st.scene.__keepsakeId) st.scene.__keepsakeId = Math.random().toString(36).slice(2);
  const own = here.map(({ row, view, x, y }) => `${row.id}@${viewKey(view)}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}:${keepsakeStrung(row)}`).join(',');
  const hallPart = hallTrees.map(({ row, view, x, y }) => `h${row.id}@${viewKey(view)}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}:${keepsakeStrung(row)}`).join(',');
  const theirs = away.map(({ row, view, x, y }) => `v${row.id}@${viewKey(view)}:${Math.round(x)}:${Math.round(y)}:${row.facingRight !== false}:${keepsakeLit(row)}:${keepsakeStrung(row)}`).join(',');
  const hState = activeHall(engine) ? `${hall.seq || 0}:${hallDecorating(engine) ? 1 : 0}:${hall.decorate ? 1 : 0}` : '';
  return `${engine.streetTsid}:${st?.scene?.__keepsakeId || ''}:${visit?.seq || 0}:${hState}|${own}|${hallPart}|${theirs}`;
}

/**
 * The lights over one tree: its three groups and the star, mirrored with the tree, in the tree's own
 * view just over its art (its feet are the view's origin, as the art's). Lit at night, the tree is a
 * light in the room (KEEPSAKE_GLOW), so the darkening stays light over it as over a lamp.
 */
function lightsFor(engine, { row, view }) {
  const { PIXI } = engine;
  const c = new PIXI.Container();
  c.label = 'keepsake-lights';
  c.eventMode = 'none';
  for (const url of [...KEEPSAKE_LIGHTS, KEEPSAKE_STAR]) {
    const s = new PIXI.Sprite(textureFromUrl(url));
    anchorBottomCentre(s, 'held');
    s.width = KEEPSAKE_ART.w;
    s.height = KEEPSAKE_ART.h;
    if (row.facingRight === false) s.scale.x *= -1;
    c.addChild(s);
  }
  view.addChild(c);
  // #1492: a lit Glitchmas Tree out in a back yard or treehouse yard glows over the night sky (outdoor pool + halo);
  // inside a house or Bog Apartment root cellar it lights the room map cleanly.
  const light = markHomeLight(PIXI, view, view.art, KEEPSAKE_CLASS, '', { light: KEEPSAKE_GLOW, outdoor: isYardPiece(row) });
  if (light) light.keepsake = true;
  return c;
}

/**
 * The String of Lights' bulbs over one tree, mirrored with it, in the tree's view over its lights: lit,
 * their glowing art (twinkling); dark, their glass.
 */
function stringFor(engine, { row, view }, lit) {
  const { PIXI } = engine;
  const c = new PIXI.Container();
  c.label = 'keepsake-string';
  c.eventMode = 'none';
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
  view.addChild(c);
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
    drawn.set(t.row.id, { target, box, lights: lit ? lightsFor(engine, t) : null, string: keepsakeStrung(t.row) ? stringFor(engine, t, lit) : null, view: t.view, row: t.row });
  }
  const hDeco = hallDecorating(engine);
  for (const t of hallTreesHere(engine)) {
    let target = null;
    let box = null;
    if (!hDeco) {
      box = new PIXI.Container();
      box.x = Math.round(t.x);
      box.y = Math.round(t.y);
      box.zIndex = 13;
      const g = new PIXI.Graphics();
      g.rect(-w * 0.4, -h, w * 0.8, h).fill({ color: 0xffffff, alpha: 0.001 });
      box.addChild(g);
      box._worldHitW = w * 0.8;
      box._worldHitH = h;
      box.rimArt = () => (t.view && !t.view.destroyed ? t.view.art || null : null);
      engine.entityLayer.addChild(box);
      target = engine.register({
        featureId: GLITCHMAS_KEEPSAKE_ID,
        classId: CLASS_KEEPSAKE_TARGET,
        label: T.name,
        subtitle: keepsakeLit(t.row) ? (keepsakeStrung(t.row) ? T.subtitleStrung : T.subtitleLit) : T.subtitleDark,
        sprite: box,
        chooserIcon: KEEPSAKE_ART.path,
        state: { uid: t.row.id, itemClass: KEEPSAKE_CLASS, hall: true },
      });
    }
    const lit = keepsakeLit(t.row);
    drawn.set(`h${t.row.id}`, { target, box, lights: lit ? lightsFor(engine, t) : null, string: keepsakeStrung(t.row) ? stringFor(engine, t, lit) : null, view: t.view, row: t.row });
  }
  for (const t of visitTreesHere(engine)) {
    const lit = keepsakeLit(t.row);
    drawn.set(`v${t.row.id}`, { lights: lit ? lightsFor(engine, t) : null, string: keepsakeStrung(t.row) ? stringFor(engine, t, lit) : null, view: t.view, row: t.row });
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

function isGlitchmasNow(engine) {
  const viaSeason = engine?.query?.('seasonOn', TREE_SEASON, engine);
  if (typeof viaSeason === 'boolean') {
    if (viaSeason) return true;
    // Online review servers can run Glitchmas on their own clock even outside real dates.
    if (engine?.query?.('glitchmasTreeLine', engine)) return true;
    return false;
  }
  const at = parseSeasonDate(engine?.param?.('seasondate')) ?? Date.now();
  return activeSeasons(at, { override: engine?.param?.('season') || '' }).ids.includes(TREE_SEASON);
}

/**
 * #1348 (Option A): latecomers who missed the town tree lighting can still earn the Tree Lighter
 * badge during Glitchmas by lighting their own home Glitchmas Tree keepsake. Guarded so players
 * who already earned it (from the town tree or an earlier keepsake lighting) never double-increment.
 */
export function maybeAwardTreeLighter(engine) {
  if (!engine || typeof engine.achievement !== 'function') return false;
  if (!isGlitchmasNow(engine)) return false;
  const unlocked = Array.isArray(engine.unlockedAchievements) ? engine.unlockedAchievements : [];
  if (unlocked.includes(TREE_BADGE)) return false;
  engine.achievement(TREE_BADGE_COUNTER, 1);
  return true;
}

/** Light up or out your tree `uid`; saves the house. */
function setLit(engine, uid, on) {
  const row = ownRow(engine, uid);
  if (!row) return false;
  if (on) row.lit = true;
  else delete row.lit;
  if (on) maybeAwardTreeLighter(engine);
  engine.save?.();
  engine.playSound?.('CLICK_SUCCESS');
  engine.pushActivity?.(on ? T.litLine : T.outLine);
  redraw(engine, true);
  return true;
}

/** #1409 (N2 / TEXT_HALLS_OWN): wind a String of Lights on a Group Hall's tree; once strung it belongs to the hall (no unstringing) and flushes save right after hall save succeeds. */
async function setHallStrung(engine, uid, on) {
  if (!on) return false;
  const h = activeHall(engine);
  if (!h) return false;
  if (!h.decorate) {
    engine.toast?.(HALL_DECORATE_REASON, 3200);
    return false;
  }
  const id = Number(uid);
  const row = hallRow(engine, id);
  if (!row || keepsakeStrung(row)) return false;
  if (countItem(engine.inv, STRING_CLASS) < 1) return false;
  const res = await engine.query?.('hallDecorateEdit', (s) => {
    const target = (s?.placed || []).find((p) => p.id === id && p.classTsid === KEEPSAKE_CLASS);
    if (!target || keepsakeStrung(target)) return { ok: false };
    target.strung = true;
    return { ok: true };
  }, engine);
  if (!res?.ok) return false;
  if (countItem(engine.inv, STRING_CLASS) >= 1) removeItem(engine.inv, STRING_CLASS, 1);
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.({ flush: true });
  try { saveStore?.flush?.()?.catch?.(() => {}); } catch { /* store unavailable */ }
  engine.playSound?.('CLICK_SUCCESS');
  engine.pushActivity?.(T.strungLine);
  redraw(engine, true);
  return true;
}

/** #1409: light up or out a Group Hall's tree via the hall decor route. */
async function setHallLit(engine, uid, on) {
  const h = activeHall(engine);
  if (!h) return false;
  if (!h.decorate) {
    engine.toast?.(HALL_DECORATE_REASON, 3200);
    return false;
  }
  const id = Number(uid);
  const row = hallRow(engine, id);
  if (!row) return false;
  const res = await engine.query?.('hallDecorateEdit', (s) => {
    const target = (s?.placed || []).find((p) => p.id === id && p.classTsid === KEEPSAKE_CLASS);
    if (!target) return { ok: false };
    if (on) target.lit = true;
    else delete target.lit;
    return { ok: true };
  }, engine);
  if (!res?.ok) return false;
  if (on) maybeAwardTreeLighter(engine);
  engine.playSound?.('CLICK_SUCCESS');
  engine.pushActivity?.(on ? T.litLine : T.outLine);
  redraw(engine, true);
  return true;
}

/**
 * lights1212: where the String of Lights' pack verb would wind it. `tree`: the tree here with no
 * string yet nearest the avatar (in your own room or a Group Hall on show); else `why` it can't:
 * 'decorating' (room in Decorate or Cultivate, a tree placed), 'hall_decorate' (in a Group Hall
 * without decorate permission), 'strung' (every tree here has one), 'notree' (no tree in the room,
 * or away from home).
 */
export function packStringPlan(engine) {
  if (ownRoom(engine)) {
    const trees = treesHere(engine);
    if (!trees.length) return { why: 'notree' };
    const free = trees.filter(({ row }) => !keepsakeStrung(row));
    if (!free.length) return { why: 'strung' };
    const px = Number(engine.player?.x) || 0;
    const py = Number(engine.player?.y) || 0;
    return { tree: free.reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a)) };
  }
  const h = activeHall(engine);
  if (h) {
    const trees = hallTreesHere(engine);
    if (!trees.length) return { why: 'notree' };
    if (!h.decorate) return { why: 'hall_decorate' };
    if (hallDecorating(engine)) return { why: 'decorating' };
    const free = trees.filter(({ row }) => !keepsakeStrung(row));
    if (!free.length) return { why: 'strung' };
    const px = Number(engine.player?.x) || 0;
    const py = Number(engine.player?.y) || 0;
    return { tree: free.reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a)), hall: true };
  }
  const st = homesFeature._state?.();
  const placed = st?.decor?.placed || [];
  if (engine?.homeContext?.()?.inHome && st?.scene?.room === 'interior' && st.mode && placed.some((p) => p.classTsid === KEEPSAKE_CLASS)) return { why: 'decorating' };
  return { why: 'notree' };
}

/** The pack card's row for the String of Lights: always shown, locked with what to do when it can't. */
function packStringVerb(engine) {
  const plan = packStringPlan(engine);
  const reason = plan.tree
    ? ''
    : plan.why === 'hall_decorate'
      ? HALL_DECORATE_REASON
      : plan.why === 'decorating'
        ? STRING_TEXT.packDecorating
        : plan.why === 'strung'
          ? STRING_TEXT.packAllStrung
          : STRING_TEXT.packNoTree(isTouchDevice());
  return { id: VERB_PACK_STRING, label: STRING_TEXT.packVerb, tooltip: plan.tree ? STRING_TEXT.packTip : reason, enabled: Boolean(plan.tree), reason, primary: true, first: true };
}

function publish(engine) {
  if (!engine?.setData) return;
  const shown = [...treesHere(engine), ...hallTreesHere(engine)];
  engine.setData('keepsakes', shown.map(({ row }) => `${row.id}:${keepsakeLit(row) ? 1 : 0}${keepsakeStrung(row) ? 's' : ''}`).join(';'));
  engine.setData('keepsakesVisit', String(visitTreesHere(engine).length));
}

export const glitchmasKeepsakeFeature = {
  id: GLITCHMAS_KEEPSAKE_ID,

  init(engine) {
    engineRef = engine;
    // #1331: register the keepsake and String of Lights in ITEM_CATALOG upfront so the Toy Vendor can stock them during Glitchmas.
    ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
    exposeQA('groddleKeepsake', {
      packVerb: () => packStringVerb(engine),
      state: () => ({ here: treesHere(engine).map(({ row, x, y }) => ({ uid: row.id, lit: keepsakeLit(row), strung: keepsakeStrung(row), x, y })), hall: hallTreesHere(engine).map(({ row, x, y }) => ({ uid: row.id, lit: keepsakeLit(row), strung: keepsakeStrung(row), x, y })), visit: visitTreesHere(engine).length, drawn: drawn.size }),
      toggle: (uid) => (activeHall(engine) ? setHallLit(engine, uid, !keepsakeLit(hallRow(engine, uid))) : setLit(engine, uid, !keepsakeLit(ownRow(engine, uid)))),
      lit: (uid, on = true) => (activeHall(engine) ? setHallLit(engine, uid, on) : setLit(engine, uid, on)),
      string: (uid, on = true) => (activeHall(engine) ? setHallStrung(engine, uid, on) : setStrung(engine, uid, on)),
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

  /** #1409: group-hall-social-feature drew a Group Hall Room or Library: its keepsakes glow and take verbs. Answers null. */
  hallRoomShown(info, engine) {
    hall = info && Array.isArray(info.pieces) && engine?.streetTsid
      ? {
          tsid: engine.streetTsid,
          pieces: info.pieces,
          decor: info.decor || null,
          decorate: Boolean(info.decorate),
          decorating: typeof info.decorating === 'function' ? info.decorating : null,
          seq: (hall?.seq || 0) + 1,
        }
      : null;
    redraw(engine, true);
    return null;
  },

  /** #1409: left a Group Hall Room or Library. Answers null. */
  hallRoomLeft(engine) {
    if (!hall) return null;
    hall = null;
    redraw(engine, true);
    return null;
  },

  /** Clear stale Hall Room state on street transitions. Answers null. */
  streetChanged(info, engine) {
    if (hall && hall.tsid !== engine?.streetTsid) {
      hall = null;
      redraw(engine, true);
    }
    return null;
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
    hall = null;
  },

  onStreetEnter(street, engine) {
    if (hall && hall.tsid !== (street?.tsid || engine?.streetTsid)) hall = null;
    drawnKey = '';
    publish(engine);
  },

  verbsFor(target, engine) {
    if (target?.classId !== CLASS_KEEPSAKE_TARGET) return null;
    if (target?.state?.hall) {
      const h = activeHall(engine);
      const row = hallRow(engine, target?.state?.uid);
      if (!h || !row) return [];
      const can = Boolean(h.decorate);
      const reason = can ? '' : HALL_DECORATE_REASON;
      const on = keepsakeLit(row);
      const verbs = [on
        ? { id: VERB_OFF, label: T.lightsOut, tooltip: can ? T.lightsOutTip : reason, enabled: can, reason, primary: true, durationMs: 0 }
        : { id: VERB_ON, label: T.lightUp, tooltip: can ? T.lightUpTip : reason, enabled: can, reason, primary: true, durationMs: 0 }];
      // N2 (TEXT_HALLS_OWN): lights strung on a Group Hall tree belong to the hall (no Take the lights down).
      if (!keepsakeStrung(row) && countItem(engine.inv, STRING_CLASS) > 0) {
        verbs.push({ id: VERB_STRING, label: T.stringOn, tooltip: can ? T.stringOnTip : reason, enabled: can, reason, durationMs: 0 });
      }
      return verbs;
    }
    const row = ownRow(engine, target?.state?.uid);
    if (!row) return [];
    const on = keepsakeLit(row);
    const verbs = [on
      ? { id: VERB_OFF, label: T.lightsOut, tooltip: T.lightsOutTip, enabled: true, primary: true, durationMs: 0 }
      : { id: VERB_ON, label: T.lightUp, tooltip: T.lightUpTip, enabled: true, primary: true, durationMs: 0 }];
    if (keepsakeStrung(row)) verbs.push({ id: VERB_UNSTRING, label: T.stringOff, tooltip: T.stringOffTip, enabled: true, durationMs: 0 });
    else if (countItem(engine.inv, STRING_CLASS) > 0) verbs.push({ id: VERB_STRING, label: T.stringOn, tooltip: T.stringOnTip, enabled: true, durationMs: 0 });
    // #1492: offer Carry out to the yard / Bring inside on the tree's own menu when the room has a yard or root cellar.
    const yardVerbs = homesFeature.pieceLightVerbs?.(row.id, engine) || [];
    return [...verbs, ...yardVerbs];
  },

  /** homelights: the felt tree's Drop is refused with where it goes instead (Place in house on its card). */
  packDropBlockReason(classTsid) {
    return classTsid === KEEPSAKE_CLASS ? T.noDrop : null;
  },

  /** homes-feature renderFurniture drew the room's pieces again (new views): the lights go back on their trees at once. Answers null. */
  homeFurnitureDrawn(engine) {
    redraw(engine);
    return null;
  },

  /** lights1212: String round your tree on the String of Lights' pack card. */
  packVerbs(classTsid, engine) {
    if (classTsid !== STRING_CLASS || countItem(engine.inv, STRING_CLASS) < 1) return null;
    return [packStringVerb(engine)];
  },

  /** Winds it round the nearest tree here with no string yet, the same as the tree's own verb (setStrung). */
  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== STRING_CLASS || verbId !== VERB_PACK_STRING) return false;
    const plan = packStringPlan(engine);
    if (plan.tree) {
      if (plan.hall) setHallStrung(engine, plan.tree.row.id, true);
      else setStrung(engine, plan.tree.row.id, true);
    } else engine.toast?.(packStringVerb(engine).reason, 3200);
    return true;
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS_KEEPSAKE_TARGET) return false;
    const isHall = Boolean(target?.state?.hall);
    if (verbId === VERB_STRING || verbId === VERB_UNSTRING) {
      if (isHall) {
        if (verbId === VERB_UNSTRING) return false;
        setHallStrung(engine, target?.state?.uid, true);
      } else {
        setStrung(engine, target?.state?.uid, verbId === VERB_STRING);
      }
      return true;
    }
    if (verbId !== VERB_ON && verbId !== VERB_OFF) {
      if (!isHall && homesFeature.runPieceLightVerb?.(target?.state?.uid, verbId, engine)) {
        redraw(engine, true);
        return true;
      }
      return false;
    }
    if (isHall) setHallLit(engine, target?.state?.uid, verbId === VERB_ON);
    else setLit(engine, target?.state?.uid, verbId === VERB_ON);
    return true;
  },
};

void engineRef;
