/**
 * The rooms rebuilt from players' pictures (register rows G157 Snowed In and
 * Growing Stuff, G158 Martleby Hare, G159 Ethereal Endeavour; street data in
 * js/rebuilt-rooms.js, written by tools/build-rebuilt-rooms.mjs).
 *
 * - Ecology: none of the four has location XML, so build-street-ecology.mjs
 *   has no row and the fallback would put piggies, a vendor and a shrine in
 *   them. Snowed In, Growing Stuff and Ethereal Endeavour are rooms (nothing spawned;
 *   Ethereal Endeavour keeps the quoins its snap shows); Martleby Hare is the
 *   bare cliff Zog's Glitchy Tools lists nothing on.
 * - QA data while in one: rebuiltRoom (its TSID, '' elsewhere).
 * - Winter Walk's caption line (G352, js/winter-walk-streets.js WINTER_WALK_CAPTION; Austin
 *   2026-10-28: one-off approval), placed in the street like the source's deco sign text.
 *   QA data: winterCaption ('1' while drawn).
 *
 * QA: ?autostart=1&questoffer=off&doordemo=GA9R6BM705F3L3N&doorautoplay=1 (Snowed In),
 *   doordemo=GA94GCF7H3D30IM&doorkey=1&doorautoplay=1 (Ethereal Endeavour),
 *   doordemo=GCR169OSLQL13JR&doorkey=2&doorautoplay=1 (Martleby Hare),
 *   doordemo=GA9R4OR505F3PSL&doorautoplay=1 (Growing Stuff),
 *   doordemo=GLIFIG7BP8G1MU9&doorautoplay=1 (Louise Pasture Villa, G371: js/louise-pasture-villa.js,
 *   an empty hall indoors like the others).
 * - G472: Winter Walk's big icicles fall when you walk under them and stand in the snow as
 *   pillars you can climb (js/winter-icicles.js, from the recording 2Xko9Hy-cLE 1:25-1:29).
 *   2026-12-29: the walk is measured (js/winter-walk-art.js), so each one is the picture's own
 *   piece, moved down to where Cleops' pictures show it landed (WINTER_WALK_ICICLES drop, stand);
 *   the floor slopes a little, so the feet are read against its line (winterWalkFloorAt).
 * - Winter Haven (measured, js/winter-haven-art.js): the EXIT plank's word, drawn as the client
 *   drew a deco's sign text (WINTER_HAVEN_EXIT_SIGN), and game.js's own exit ladder and sign at the
 *   route's last spot hidden, since the picture's ladder and plank stand there already (ours:
 *   game.js draws them for every haven; a street that has its own should say so).
 * - Winter Haven's pillars (I1055, Austin 2026-12-30): a jump into an icicle on a branch burns one pillar away and it comes
 *   back at its next height (js/winter-haven-pillars.js). QA data: winterHavenPillars ("short,middle*,short+4", * changing).
 *   QA: ?…&questdemo=winter&havenicicle=1..4 drops you through that icicle as the haven starts.
 * - Winter Walk's far three pillars (Austin 2026-12-29, as the pictures show): they hang from the
 *   overhang until you come back from Winter Haven, their caps out of the street, and stand in the
 *   snow on the way home (WINTER_WALK_PILLARS drop). The street keeps their caps, so the way
 *   home's route (game.js winterRouteCandidates) still pays on them; on the way out the one mote
 *   that the route puts on the first pillar floats where its cap will be, in a jump's reach.
 *   QA data: winterPillars ('hang' or 'stand').
 *   QA data: winterIcicles ("1:hang,2:down,..."). QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off
 *   &questdemo=winter&wintericicles=near sets you down on the floor 220 px short of the first
 *   icicle (walk right under it); &wintericicles=drop drops them all on arrival (screenshots).
 *   G1203 (an invention, Austin 2026-11-23): a click or a tap on a hanging icicle chimes
 *   (js/winter-icicles.js ICICLE_CHIME): an invisible tap box on each, like the street toys'
 *   (features/street-toys-feature.js), run as a one-click clickable_broadcaster from any distance.
 *   QA data: winterIcicleChimes (taps that chimed), winterIcicleTapAt (i:x,y,w,h of each box in
 *   world space, x, y its middle).
 * - G682: the two skill-quest practice streets (js/practice-streets.js) are empty too (the
 *   quest rooms place what their scripts did), and their wooden EXIT arrows carry the word the
 *   snaps show (drawn here, as the client drew a deco's sign text). QA data: practiceExit.
 *   QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&questdemo=ezcooking_1 (or
 *   soilappreciation_1); the tutorial's pick: &newxp=skill&newxpskill=ezcooking_1.
 */

import { isRebuiltRoomTsid, rebuiltRoomEcology } from '../rebuilt-rooms.js?v=b4dafbff';
import { isLouiseVillaTsid, louiseVillaEcology } from '../louise-pasture-villa.js?v=1d123f74';
import { aptTreeEcology, isAptTreeTsid } from '../apt-tree.js?v=3cc15252';
import { isPracticeStreetTsid, practiceExitSign, practiceStreetEcology } from '../practice-streets.js?v=35465121';
import {
  ICICLE_CHIME,
  ICICLE_CHIME_VERB,
  ICICLE_SOUND,
  createIcicleState,
  icicleTapBox,
  icicleTappable,
  fallProgress,
  icicleSummary,
  stepIcicles,
} from '../winter-icicles.js?v=5d9616ef';
import { WINTER_HAVEN_BOUNDS, WINTER_HAVEN_EXIT_SIGN, WINTER_HAVEN_TSID, WINTER_WALK_FLOOR_Y, WINTER_WALK_ICICLES, WINTER_WALK_PILLARS, WINTER_WALK_PILLAR_PLATFORM, WINTER_WALK_BOUNDS, WINTER_WALK_CAPTION, WINTER_WALK_TSID, winterStreetEcology, winterWalkFloorAt } from '../winter-walk-streets.js?v=b00dd0c7';
import {
  HAVEN_FLAMES,
  HAVEN_FLAME_ART,
  HAVEN_FLAME_FOOT,
  HAVEN_FLAME_FRAMES,
  HAVEN_FOURTH,
  HAVEN_PILLARS,
  createHavenState,
  fourthNow,
  havenSummary,
  pillarNow,
  stepHaven,
} from '../winter-haven-pillars.js?v=4f040f3c';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { isLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';

export const REBUILT_ROOMS_FEATURE_ID = 'rebuilt-rooms';

const isRoom = (tsid) => isRebuiltRoomTsid(tsid) || isLouiseVillaTsid(tsid) || isAptTreeTsid(tsid);

let caption = null;
let icicles = null;

/* ------------------------------------------------------------------ */
/* G472: Winter Walk's falling icicles                                 */
/* ------------------------------------------------------------------ */

const toScreen = (x, y) => ({ x: x - WINTER_WALK_BOUNDS.l, y: y - WINTER_WALK_BOUNDS.t });
const icicleView = (engine, i) => engine.decoViews?.get(`walk_icicle_${i + 1}`) || null;

function startIcicles(engine) {
  clearTaps(engine);
  icicles = { state: createIcicleState(WINTER_WALK_ICICLES.length), hangY: [], taps: [], chimes: 0 };
  engine.setData('winterIcicles', icicleSummary(icicles.state));
  engine.setData('winterIcicleChimes', 0);
}

/* G1203: tap a hanging icicle and it chimes. */
function clearTaps(engine) {
  for (const t of icicles?.taps || []) {
    if (!t) continue;
    if (t.target) engine?.unregister?.(t.target);
    if (t.sprite && !t.sprite.destroyed) t.sprite.destroy();
  }
  if (icicles) icicles.taps = [];
}

/** Icicle i's tap box in entity space, from where its deco is drawn now, or null. */
function placeTap(engine, i) {
  const view = icicleView(engine, i);
  const layer = view?.parent;
  const P = engine.PIXI;
  if (!view || view.destroyed || !layer || !engine.entityLayer || !P) return null;
  const box = icicleTapBox(view.x, view.y, WINTER_WALK_ICICLES[i].h);
  const foot = engine.entityLayer.toLocal(layer.toGlobal(new P.Point(box.x, box.y)));
  const top = engine.entityLayer.toLocal(layer.toGlobal(new P.Point(box.x, box.y - box.h)));
  const h = Math.max(20, foot.y - top.y);
  return { x: foot.x, y: foot.y, w: Math.max(20, box.w * (h / box.h)), h };
}

function syncTaps(engine) {
  const { state } = icicles;
  WINTER_WALK_ICICLES.forEach((_ic, i) => {
    let t = icicles.taps[i];
    if (!icicleTappable(state, i)) {
      if (t) {
        if (t.target) engine.unregister?.(t.target);
        if (t.sprite && !t.sprite.destroyed) t.sprite.destroy();
        icicles.taps[i] = null;
      }
      return;
    }
    const at = placeTap(engine, i);
    if (!at) return;
    if (!t || !t.sprite || t.sprite.destroyed || !t.sprite.parent) {
      if (t?.target) engine.unregister?.(t.target);
      // A unit box (bottom-centre at 0, 0) scaled to the tap box each frame; all but invisible.
      const sprite = new engine.PIXI.Graphics().rect(-0.5, -1, 1, 1).fill({ color: 0xffffff, alpha: 0.001 });
      sprite.zIndex = 940;
      engine.entityLayer.addChild(sprite);
      t = { sprite, target: null };
      t.target = engine.register?.({
        featureId: REBUILT_ROOMS_FEATURE_ID,
        classId: 'clickable_broadcaster',
        label: 'Icicle',
        subtitle: '',
        sprite,
        clickOnly: true,
        reachAnywhere: true,
        winterIcicle: i,
      }) || null;
      icicles.taps[i] = t;
    }
    t.sprite.x = at.x;
    t.sprite.y = at.y;
    t.sprite.scale.set(at.w, at.h);
    t.sprite._worldHitW = at.w;
    t.sprite._worldHitH = at.h;
  });
  engine.setData('winterIcicleTapAt', icicles.taps.map((t, i) => {
    const s = t?.sprite;
    if (!s || s.destroyed) return `${i + 1}:`;
    return `${i + 1}:${Math.round(s.x)},${Math.round(s.y - s._worldHitH / 2)},${Math.round(s._worldHitW)},${Math.round(s._worldHitH)}`;
  }).join('|'));
}

/** A tap on hanging icicle i: its chime. False when it is not one (gone, falling, fallen). */
export function tapIcicle(engine, i) {
  if (!icicles || !icicleTappable(icicles.state, i)) return false;
  engine.playSound?.(ICICLE_CHIME, { volume: 0.8 });
  icicles.chimes += 1;
  engine.setData('winterIcicleChimes', icicles.chimes);
  return true;
}

/**
 * The fallen icicle's standable cap (re-made if the street view was rebuilt), and its art moved
 * down to where Cleops' pictures show it landed (WINTER_WALK_ICICLES drop): the same piece, point
 * first in the snow, cap up; the measured ground in front of it hides the point.
 */
function standIcicle(engine, i) {
  const ic = WINTER_WALK_ICICLES[i];
  const plats = engine.platforms;
  const id = `plat_ww_fallen_icicle_${i + 1}`;
  if (Array.isArray(plats) && !plats.some((p) => p.id === id)) {
    const a = toScreen(ic.stand.x1, ic.stand.y);
    const b = toScreen(ic.stand.x2, ic.stand.y);
    plats.push({ id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pcPerm: -1, itemPerm: -1 });
  }
  const view = icicleView(engine, i);
  if (!view) return;
  if (icicles.hangY[i] == null) icicles.hangY[i] = view.y;
  view.y = icicles.hangY[i] + ic.drop;
}

/* Austin 2026-12-29: the far three pillars hang until you come back from Winter Haven. */
const pillarHangY = new WeakMap();
const PILLAR_PLATFORMS = new Set(WINTER_WALK_PILLARS.map((p, i) => WINTER_WALK_PILLAR_PLATFORM(i)));

/** Coming back: the stage the walk's HUD shows (game.js renderWinterWalkHud); the haven's until the way home is set up. */
const pillarsDown = (engine) => ['return', 'haven'].includes(engine.canvas?.dataset?.winterWalkStage);

function tickPillars(engine) {
  const down = pillarsDown(engine);
  const plats = engine.platforms;
  if (Array.isArray(plats)) {
    if (!down) {
      for (let i = plats.length - 1; i >= 0; i -= 1) if (PILLAR_PLATFORMS.has(plats[i]?.id)) plats.splice(i, 1);
    } else {
      WINTER_WALK_PILLARS.forEach((p, i) => {
        const id = WINTER_WALK_PILLAR_PLATFORM(i);
        if (plats.some((q) => q.id === id)) return;
        const a = toScreen(p.x - p.half, p.top);
        const b = toScreen(p.x + p.half, p.top);
        plats.push({ id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pcPerm: -1, itemPerm: -1 });
      });
    }
  }
  WINTER_WALK_PILLARS.forEach((p, i) => {
    const view = engine.decoViews?.get(p.id);
    if (!view) return;
    if (!pillarHangY.has(view)) pillarHangY.set(view, view.y);
    view.y = pillarHangY.get(view) + (down ? p.drop : 0);
  });
  const word = down ? 'stand' : 'hang';
  if (engine.canvas?.dataset?.winterPillars !== word) engine.setData('winterPillars', word);
}

/** The feet as stepIcicles reads them: lifted or dropped onto WINTER_WALK_FLOOR_Y by the floor's slope where they stand. */
function feetOnFloor(feet) {
  if (!feet) return null;
  return { x: feet.x, y: feet.y - winterWalkFloorAt(feet.x) + WINTER_WALK_FLOOR_Y };
}

function tickIcicles(engine, now) {
  if (!icicles) startIcicles(engine);
  const { state } = icicles;
  const qa = engine.param?.('wintericicles');
  if (qa === 'near' && !icicles.placed && engine.player) {
    icicles.placed = true;
    const x = WINTER_WALK_ICICLES[0].x - 220;
    const at = toScreen(x, winterWalkFloorAt(x) - 4);
    Object.assign(engine.player, { x: at.x, y: at.y, vx: 0, vy: 0 });
    engine.snapCamera?.();
  }
  if (qa === 'drop') for (let i = 0; i < state.stage.length; i += 1) if (state.stage[i] === 'hang') state.stage[i] = 'down';
  const p = engine.player;
  const feet = p ? { x: p.x + WINTER_WALK_BOUNDS.l, y: p.y + WINTER_WALK_BOUNDS.t } : null;
  const { started, landed } = stepIcicles(state, WINTER_WALK_ICICLES, p?.onGround ? feetOnFloor(feet) : null, WINTER_WALK_FLOOR_Y, now);
  for (const i of started) {
    const view = icicleView(engine, i);
    if (view && icicles.hangY[i] == null) icicles.hangY[i] = view.y;
  }
  state.stage.forEach((stage, i) => {
    if (stage !== 'fall') return;
    const view = icicleView(engine, i);
    if (!view || icicles.hangY[i] == null) return;
    // It drops to where it lands, gathering speed.
    view.y = icicles.hangY[i] + WINTER_WALK_ICICLES[i].drop * fallProgress(state, i, now);
  });
  if (landed.length) engine.playSound?.(ICICLE_SOUND, { volume: 0.7 });
  state.stage.forEach((stage, i) => { if (stage === 'down') standIcicle(engine, i); });
  if (started.length || landed.length || engine.param?.('wintericicles')) engine.setData('winterIcicles', icicleSummary(state));
  syncTaps(engine);
}
let exitWord = null;

function clearExitWord(engine) {
  if (exitWord && !exitWord.destroyed) {
    exitWord.parent?.removeChild(exitWord);
    exitWord.destroy();
  }
  exitWord = null;
  engine?.setData?.('practiceExit', '');
}

/** The practice street's EXIT arrow word (street-screen space; the streets' top-left is 0, -1000). */
function drawExitWord(engine, street) {
  const PIXI = engine.PIXI;
  const sign = practiceExitSign(street?.tsid);
  const layer = engine.entityLayer;
  if (!PIXI || !layer || !sign) return;
  const t = new PIXI.Text({ text: sign.text, style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: sign.size,
    fontWeight: '900',
    fill: 0xf6e7b8,
    letterSpacing: 1,
    stroke: { color: 0x5a3a1c, width: 3, join: 'round' },
  } });
  t.resolution = 3;
  t.anchor.set(0.5, 0.5);
  t.x = sign.x - (street.bounds?.l || 0);
  t.y = sign.y - (street.bounds?.t || 0);
  t.zIndex = 3;
  t.eventMode = 'none';
  layer.addChild(t);
  exitWord = t;
  engine.setData('practiceExit', sign.text);
}

function clearCaption(engine) {
  if (caption && !caption.destroyed) {
    caption.parent?.removeChild(caption);
    caption.destroy();
  }
  caption = null;
  engine?.setData?.('winterCaption', '');
}

/** Winter Walk's placed caption (street-screen space: world minus the street's top-left). */
function drawCaption(engine) {
  const PIXI = engine.PIXI;
  // Over the world. The background trunks scroll behind the text as you walk (parallax), so a soft
  // snow-coloured edge keeps the dark letters readable where a trunk passes (ours: the snaps show
  // the text over thin branches only).
  const layer = engine.fxLayer || engine.entityLayer;
  if (!PIXI || !layer) return;
  const c = WINTER_WALK_CAPTION;
  const t = new PIXI.Text({ text: c.lines.join('\n'), style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 17,
    fontWeight: '800',
    fill: c.fill,
    align: 'center',
    lineHeight: 21,
    stroke: { color: 0xf3f5f7, width: 4, join: 'round' },
  } });
  t.resolution = 3;
  t.anchor.set(0.5, 0.5);
  t.x = c.x - WINTER_WALK_BOUNDS.l;
  t.y = c.y - WINTER_WALK_BOUNDS.t;
  t.zIndex = 1;
  t.eventMode = 'none';
  layer.addChild(t);
  caption = t;
  engine.setData('winterCaption', '1');
}

/* ------------------------------------------------------------------ */
/* Winter Haven                                                        */
/* ------------------------------------------------------------------ */

let havenSign = null;

function clearHavenSign() {
  if (havenSign && !havenSign.destroyed) {
    havenSign.parent?.removeChild(havenSign);
    havenSign.destroy();
  }
  havenSign = null;
}

/**
 * The EXIT sign's word on the measured plank (js/winter-walk-streets.js WINTER_HAVEN_EXIT_SIGN), as the
 * client drew a deco's sign text: grey-lilac capitals across the plank, in the street under players.
 */
function drawHavenSign(engine) {
  const PIXI = engine.PIXI;
  const layer = engine.entityLayer;
  if (!PIXI || !layer) return;
  const c = WINTER_HAVEN_EXIT_SIGN;
  const t = new PIXI.Text({ text: c.text, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: c.size, fontWeight: '900', fill: c.fill, letterSpacing: 1 } });
  t.resolution = 3;
  t.anchor.set(0.5, 0.5);
  t.x = c.x - WINTER_HAVEN_BOUNDS.l;
  t.y = c.y - WINTER_HAVEN_BOUNDS.t;
  t.rotation = (c.r * Math.PI) / 180;
  t.zIndex = 1;
  t.eventMode = 'none';
  layer.addChild(t);
  havenSign = t;
  engine.setData('winterHavenSign', c.text);
}

/**
 * The way out is the measured ladder's own top (game.js spawnWinterPortal puts it on the highest
 * platform): the small ladder and starter EXIT sign the portal brings along would stand a second
 * ladder and sign beside the room's own, so they are hidden; the spot still works.
 */
function hideHavenPortalArt(engine) {
  const root = engine.entityLayer?.children?.find?.((c) => c?.name === 'winter-portal-haven' || c?.label === 'winter-portal-haven');
  if (!root || root._havenArtHidden) return;
  for (const c of root.children || []) c.visible = false;
  root._havenArtHidden = true;
}

/* I1055: the pillars burn away and come back at another height when you jump into the icicles on the branches. */
let haven = null;
const HAVEN_CEILING = 150;
const havenPillarPlat = (i) => `plat_wh_pillar_${i + 1}`;

function clearHaven(engine) {
  for (const f of haven?.fires || []) if (f && !f.destroyed) f.destroy({ children: true });
  for (const d of haven?.drops || []) if (d && !d.destroyed) d.destroy();
  haven = null;
  engine?.setData?.('winterHavenPillars', '');
}

/** The flames over a pillar's drums: six of the campfire's own, each somewhere else in its loop. */
function havenFire(engine, i) {
  const PIXI = engine.PIXI;
  const sheet = textureFromUrl(HAVEN_FLAME_ART);
  if (!PIXI || !engine.entityLayer || !isLoaded(sheet)) return null;
  haven.frames ||= Array.from({ length: HAVEN_FLAME_FRAMES }, (_, k) => {
    const w = sheet.source.width / HAVEN_FLAME_FRAMES;
    return new PIXI.Texture({ source: sheet.source, frame: new PIXI.Rectangle(k * w, 0, w, sheet.source.height) });
  });
  const root = new PIXI.Container();
  root.position.set(HAVEN_PILLARS[i].x, HAVEN_FLAME_FOOT);
  root.zIndex = 3;
  root.eventMode = 'none';
  HAVEN_FLAMES.forEach(([x, y, size], k) => {
    const f = new PIXI.AnimatedSprite(haven.frames);
    anchorBottomCentre(f, 'snap');
    f.position.set(x, y);
    f.scale.set(k % 2 ? -size : size, size);
    f.animationSpeed = 0.5;
    f.gotoAndPlay((k * 7) % HAVEN_FLAME_FRAMES);
    root.addChild(f);
  });
  engine.entityLayer.addChild(root);
  return root;
}

/** The icicle that comes down as the next pillar, in the pillar's own layer behind its drums. */
function havenDrop(engine, i, view) {
  if (!engine.PIXI || !view?.parent) return null;
  const s = new engine.PIXI.Sprite(textureFromUrl('assets/decos/groddle/icicle_1a_al1.webp'));
  anchorBottomCentre(s, 'deco');
  s.x = HAVEN_PILLARS[i].x;
  s.zIndex = view.zIndex;
  view.parent.addChildAt(s, Math.max(0, view.parent.getChildIndex(view)));
  return s;
}

/** A walk line on a cap, or none while the pillar is gone. */
function havenPlatform(engine, id, p) {
  const plats = engine.platforms;
  if (!Array.isArray(plats)) return;
  const at = plats.findIndex((q) => q.id === id);
  if (!p) {
    if (at >= 0) plats.splice(at, 1);
    return;
  }
  const line = { x1: p.x - p.half, y1: p.walk, x2: p.x + p.half, y2: p.walk };
  if (at < 0) plats.push({ id, ...line, pcPerm: -1, itemPerm: -1 });
  else if (plats[at].y1 !== line.y1 || plats[at].x1 !== line.x1) Object.assign(plats[at], line);
}

function sizeTo(view, w, h, y, alpha) {
  if (!view || view.destroyed) return;
  view.width = w;
  view.height = h;
  view.y = y;
  view.alpha = alpha;
}

function tickHaven(engine, now) {
  haven ||= { state: createHavenState(), fires: [], drops: [], caps: new Map(), hang: new Map(), frames: null, placed: false };
  const { state } = haven;
  textureFromUrl(HAVEN_FLAME_ART); // on its way before the first jump
  const p = engine.player;
  const qa = Number(engine.param?.('havenicicle'));
  if (qa >= 1 && qa <= 4 && !haven.placed && p) {
    haven.placed = true;
    const ic = [...HAVEN_PILLARS, HAVEN_FOURTH][qa - 1].icicle;
    Object.assign(p, { x: ic.x, y: ic.foot + 40, vx: 0, vy: 0, onGround: false });
    engine.snapCamera?.();
  }
  const { touched, stood } = stepHaven(state, p && !p.onGround ? { x: p.x, y: p.y } : null, now);
  if (touched.length) engine.playSound?.(ICICLE_CHIME, { volume: 0.8 });
  if (stood.length) engine.playSound?.(ICICLE_SOUND, { volume: 0.7 });
  HAVEN_PILLARS.forEach((q, i) => {
    const s = pillarNow(state, i, now);
    if (state.at[i] == null && haven[`still${i}`] === s.height && !stood.includes(i)) return;
    haven[`still${i}`] = state.at[i] == null ? s.height : null;
    const view = engine.decoViews?.get(q.id);
    const cap = engine.decoViews?.get(`${q.id}_cap`);
    sizeTo(view, s.w, s.h, s.foot, s.alpha);
    if (cap) {
      const start = q.at[q.start];
      if (!haven.caps.has(q.id)) haven.caps.set(q.id, { w: Math.abs(cap.width) / start.k, h: cap.height / start.k, foot: (cap.y - start.walk) / start.k });
      const c = haven.caps.get(q.id);
      sizeTo(cap, c.w * s.k, c.h * s.k, s.walk + c.foot * s.k, s.alpha);
    }
    havenPlatform(engine, havenPillarPlat(i), s.solid ? { x: q.x, walk: s.walk, half: s.half } : null);
    if (s.fire > 0 && (!haven.fires[i] || haven.fires[i].destroyed)) haven.fires[i] = havenFire(engine, i);
    if (haven.fires[i] && !haven.fires[i].destroyed) {
      haven.fires[i].alpha = s.fire * 0.9;
      if (!s.fire) { haven.fires[i].destroy({ children: true }); haven.fires[i] = null; }
    }
    if (s.drop != null && (!haven.drops[i] || haven.drops[i].destroyed)) haven.drops[i] = havenDrop(engine, i, view);
    if (haven.drops[i] && !haven.drops[i].destroyed) {
      if (s.drop == null) { haven.drops[i].destroy(); haven.drops[i] = null; } else sizeTo(haven.drops[i], 80, 165, HAVEN_CEILING + (HAVEN_FLAME_FOOT - HAVEN_CEILING) * s.drop, 1 - s.alpha);
    }
  });
  if (state.last != null) {
    const f = fourthNow(state, now);
    const fall = (id, by, alpha) => {
      const view = engine.decoViews?.get(id);
      if (!view) return;
      if (!haven.hang.has(id)) haven.hang.set(id, view.y);
      view.y = haven.hang.get(id) + by;
      view.alpha = alpha;
    };
    for (const id of ['haven_twig_4', 'haven_twig_4b']) fall(id, 290 * f.loose, 1 - f.loose);
    fall('haven_big_icicle', 530 * f.drop, 1 - f.alpha);
    const view = engine.decoViews?.get(HAVEN_FOURTH.id);
    if (view) {
      view.visible = f.alpha > 0;
      view.alpha = f.alpha;
    }
    if (f.solid && !haven.fourth) {
      haven.fourth = true;
      engine.playSound?.(ICICLE_SOUND, { volume: 0.7 });
    }
    if (f.solid) havenPlatform(engine, havenPillarPlat(3), HAVEN_FOURTH);
  }
  engine.setData('winterHavenPillars', havenSummary(state, now));
}

export const rebuiltRoomsFeature = {
  id: REBUILT_ROOMS_FEATURE_ID,

  ecologyOverride(street) {
    // Winter Walk and Winter Haven (js/winter-walk-streets.js) are empty too: the route clears them.
    return rebuiltRoomEcology(street?.tsid) || louiseVillaEcology(street?.tsid) || aptTreeEcology(street?.tsid) || winterStreetEcology(street?.tsid) || practiceStreetEcology(street?.tsid);
  },

  onStreetEnter(street, engine) {
    engine.setData('rebuiltRoom', isRoom(street?.tsid) ? String(street.tsid) : '');
    clearCaption(engine);
    if (street?.tsid === WINTER_WALK_TSID) drawCaption(engine);
    clearTaps(engine);
    icicles = null;
    engine.setData('winterIcicles', '');
    engine.setData('winterPillars', '');
    if (street?.tsid === WINTER_WALK_TSID) startIcicles(engine);
    clearExitWord(engine);
    clearHavenSign();
    clearHaven(engine);
    engine.setData('winterHavenSign', '');
    if (isPracticeStreetTsid(street?.tsid)) drawExitWord(engine, street);
  },

  onStreetClear(engine) {
    engine.setData('rebuiltRoom', '');
    clearCaption(engine);
    clearExitWord(engine);
    clearTaps(engine);
    clearHavenSign();
    clearHaven(engine);
    icicles = null;
    engine.setData('winterIcicles', '');
    engine.setData('winterPillars', '');
  },

  /** G1203: a hanging icicle's one verb, its tap (a one-click clickable_broadcaster). */
  verbsFor(target) {
    if (target?.featureId !== REBUILT_ROOMS_FEATURE_ID || !Number.isInteger(target.winterIcicle)) return null;
    return [ICICLE_CHIME_VERB];
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== REBUILT_ROOMS_FEATURE_ID || verbId !== ICICLE_CHIME_VERB.id || !Number.isInteger(target.winterIcicle)) return false;
    tapIcicle(engine, target.winterIcicle);
    return true;
  },

  /** The walk's stages clear the world after the street is entered (game.js setupWinterWalkStage): put it back. */
  onTick(dtMs, now, engine) {
    if (isPracticeStreetTsid(engine.streetTsid) && (!exitWord || exitWord.destroyed || !exitWord.parent)) {
      clearExitWord(engine);
      drawExitWord(engine, engine.street);
    }
    if (engine.streetTsid === WINTER_HAVEN_TSID) {
      // The walk's stages clear the world after the street is entered: put the word back.
      if (!havenSign || havenSign.destroyed || !havenSign.parent) {
        clearHavenSign();
        drawHavenSign(engine);
      }
      hideHavenPortalArt(engine);
      tickHaven(engine, now);
      return;
    }
    if (engine.streetTsid !== WINTER_WALK_TSID) return;
    tickIcicles(engine, now);
    tickPillars(engine);
    if (!caption || caption.destroyed || !caption.parent) {
      clearCaption(engine);
      drawCaption(engine);
    }
  },
};
