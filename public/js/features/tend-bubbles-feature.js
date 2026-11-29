/**
 * Tend-verb bubbles: the pill over an animal or tree you point at that names what it wants from you
 * now (Feed, Pet, Water, Massage, Milk, Squeeze, Nibble), with a red rim when it is urgent. The rules
 * and the sources are in js/tend-status.js; this draws them as glitch-client's AIVManager.as and
 * ItemstackActionIndicatorView.as did:
 *
 * - One bubble, over the thing the mouse is on (the late client's rule: proximity bubbles were turned
 *   off, LocationRenderer.as 1201-1227), its point on the thing's display top (positionActionIndicators:
 *   y = lis.y + getYAboveDisplay() - height, x centred on the interaction target). A 100 x 30 strip above
 *   the thing keeps it up while the mouse travels up to it (aivs_mouse_catcher).
 * - Hovered 600 ms it opens into a pill with "Feed?" and closes 500 ms after the mouse leaves
 *   (AIVManager 141-156, toggleActionIndicatorsGlow). A click does the verb as the menu does: walks over
 *   if needed (TSFrontController.doVerb), Feed opens Feed what?, a verb you cannot do now says why.
 * - Hidden on the tutorial streets that set no_status_bubbles, in Decorate and Cultivate, under the
 *   thing's own speech bubble, while a window, menu, card, award or verb has the focus, while you type,
 *   and while the street is rooked (showHideAIVs).
 * - Solo and online alike: the state it reads is the target's own, which online is the server's for a
 *   street tree and a street Piggy (js/street-objects.js applyTreeState, applyPigState), so another
 *   player's watering takes the bubble away here as broadcastStatus did.
 *
 * QA: &tenddemo=tree|piggy|butterfly|chicken holds the bubble over the nearest one as if pointed at,
 * &tendstate=thirsty|hungry|urgent|tended sets its state first, &tendopen=1 holds the pill open.
 * Canvas data: tendBubble (<class>:<verb>:red|plain, or empty), tendBubbleAt (x,y of the point),
 * tendBubbleOpen, tendBubbleHidden (why none: off, speaking, focus, rooked, drawn, hover, none).
 */

import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';
import { onLoaded, textureFromUrl } from '../textures.js?v=645f0344';
import { displayTopOf } from '../overlay-art.js?v=c4b7a098';
import { TEND_BUBBLE_Z } from '../fx-z.js?v=913488da';
import { CROWD_SAD_REASONS } from '../animal-crowding.js?v=50ebbe5d';
import { PIGGY_LINES } from '../animal-mood.js?v=c8cc8797';
import { highestAnimalKinshipRank } from '../animal-kinship.js?v=eaa3a6f2';
import {
  LIVING_TRANTS,
  TEND_ACTION_ICONS,
  TEND_BUBBLE,
  streetShowsTendBubbles,
  tendBubbleFor,
  tendBubbleShown,
  tendBubbleTextX,
  tendBubbleWidth,
} from '../tend-status.js?v=6453eeb2';
import { homesFeature } from './homes-feature.js?v=847f3e10';

export const TEND_BUBBLES_FEATURE_ID = 'tend-bubbles';

/** How long the bubble stays after the mouse leaves the thing, the bubble and the strip above it. */
const LINGER_MS = 300;
/** How often the status is read again while the bubble is up (the server's broadcastStatus came on change). */
const STATUS_EVERY_MS = 200;
const HEIGHT = TEND_BUBBLE.pointyY + TEND_BUBBLE.pointyWidth / 2;

/** The refusal lines that mean the animal is sad (isSad: onStatus sends nothing). */
const SAD_LINES = new Set([PIGGY_LINES.sad, ...Object.values(CROWD_SAD_REASONS).flatMap((r) => Object.values(r))]);

let view = null;
let shownFor = null;
let bubble = null;
let statusAt = 0;
let hoverAt = 0;
let overBody = false;
let overCatcher = false;
let overSince = 0;
let closeAt = 0;
let open = false;
let demo = null;
let lastData = '';

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function setData(engine, key, value) {
  engine.setData?.(key, value);
}

function typing() {
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable));
}

/** Why no bubble may show now (null: it may), the gates of showHideAIVs the engine can answer. */
function hiddenWhy(engine, target, hovered) {
  const mode = homesFeature._state?.()?.mode || null;
  const off = !streetShowsTendBubbles(engine.streetTsid) || mode === 'decorate' || mode === 'cultivate';
  const speaking = Boolean(engine.speakingOver?.(target));
  const spr = target?.sprite;
  const drawn = Boolean(spr && !spr.destroyed && spr.visible !== false && (spr.getGlobalAlpha?.(false) ?? spr.alpha ?? 1) > 0.01);
  const focused = !(
    engine.busy?.({ ignoreHome: true, ignoreInstance: true }) ||
    engine.streetCardUp?.() ||
    engine.screenViewOpen?.() ||
    typing()
  );
  const rooked = engine.query?.('tendBubblesHidden', engine) === true;
  if (tendBubbleShown({ off, hovered, speaking, drawn, focused, rooked })) return null;
  if (off) return 'off';
  if (!hovered) return 'hover';
  if (speaking) return 'speaking';
  if (!drawn) return 'drawn';
  if (rooked) return 'rooked';
  return 'focus';
}

function statusFor(engine, target) {
  const verbs = engine.targetVerbs?.(target) || [];
  return tendBubbleFor(target, verbs, {
    sadLines: SAD_LINES,
    akRank: highestAnimalKinshipRank(engine.learnedSkills || []),
    tendState: engine.query?.('tendState', target, engine) || null,
  });
}

/** The thing's display top and interaction centre in world px. */
function anchorOf(target) {
  const spr = target.sprite;
  const art = Number(target.artHeight);
  const top = art > 0 ? spr.y - art : displayTopOf(spr);
  return { x: spr.x, y: top };
}

/** The white shape (or its shadow or rim): the circle, or the opened pill, and the point under it. */
function shape(g, w, fill) {
  const r = TEND_BUBBLE.radius;
  if (w <= r * 2) g.circle(r, r, r);
  else g.roundRect(0, 0, w, r * 2, r);
  g.fill(fill);
  const half = TEND_BUBBLE.pointyWidth / 2;
  g.poly([w / 2 - half, TEND_BUBBLE.pointyY, w / 2, TEND_BUBBLE.pointyY + half, w / 2 + half, TEND_BUBBLE.pointyY]).fill(fill);
  return g;
}

function rimShape(g, w, color) {
  const r = TEND_BUBBLE.radius;
  const stroke = { width: 4, color, join: 'round' };
  if (w <= r * 2) g.circle(r, r, r).stroke(stroke);
  else g.roundRect(0, 0, w, r * 2, r).stroke(stroke);
  const half = TEND_BUBBLE.pointyWidth / 2;
  g.poly([w / 2 - half, TEND_BUBBLE.pointyY, w / 2, TEND_BUBBLE.pointyY + half, w / 2 + half, TEND_BUBBLE.pointyY]).stroke(stroke);
  return g;
}

function destroyView() {
  if (view?.root && !view.root.destroyed) {
    view.root.parent?.removeChild(view.root);
    view.root.destroy({ children: true });
  }
  view = null;
  overBody = false;
  overCatcher = false;
  open = false;
}

function hide(engine, why) {
  if (view?.root && !view.root.destroyed) view.root.visible = false;
  overBody = false;
  overCatcher = false;
  open = false;
  publish(engine, null, why);
}

function publish(engine, target, why = '') {
  const key = target && bubble ? `${target.classId}:${bubble.verb}:${bubble.warning ? 'red' : 'plain'}` : '';
  const line = `${key}|${why}|${open ? 1 : 0}`;
  if (line === lastData) return;
  lastData = line;
  setData(engine, 'tendBubble', key);
  setData(engine, 'tendBubbleHidden', key ? '' : why || 'none');
  setData(engine, 'tendBubbleOpen', key && open ? '1' : '');
}

/** The verb, run as the menu runs it (game.js openVerbMenu's row click). */
function runBubble(engine) {
  const target = shownFor;
  if (!target || !bubble) return;
  const verbs = engine.targetVerbs?.(target) || [];
  const verb = verbs.find((v) => v?.id === bubble.verb);
  engine.setData?.('tendBubbleClicked', `${target.classId}:${bubble.verb}`);
  if (!verb) return;
  if (!verb.enabled) {
    // The menu's own refusal (a tired player, no food, no lotion), as its greyed row says it.
    engine.toast?.(verb.reason || 'Not right now.', 2600);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
    return;
  }
  if (verb.id === 'feed' || verb.picker) {
    engine.openPicker?.(target, verb);
    return;
  }
  engine.requestVerb?.(target, verb, { label: verb.label });
}

function buildView(engine) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.label = 'tend-bubble';
  root.zIndex = TEND_BUBBLE_Z;
  root.eventMode = 'passive';
  // The strip above the thing that keeps the bubble up on the way to it (aivs_mouse_catcher).
  const catcher = new PIXI.Graphics();
  catcher.eventMode = 'static';
  catcher.on('pointerover', () => { overCatcher = true; });
  catcher.on('pointerout', () => { overCatcher = false; });
  const body = new PIXI.Container();
  body.eventMode = 'static';
  body.cursor = 'pointer';
  const shadow = new PIXI.Graphics();
  const rim = new PIXI.Graphics();
  const fill = new PIXI.Graphics();
  const mask = new PIXI.Graphics()
    .circle(TEND_BUBBLE.radius, TEND_BUBBLE.radius, TEND_BUBBLE.iconMask / 2)
    .fill({ color: 0xffffff });
  const icon = new PIXI.Sprite(PIXI.Texture.EMPTY);
  icon.anchor.set(0.5);
  icon.position.set(TEND_BUBBLE.radius, TEND_BUBBLE.radius);
  const text = new PIXI.Text({ text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0x453b34 } });
  text.x = tendBubbleTextX();
  body.addChild(shadow, rim, fill, mask, icon, text);
  body.on('pointerover', () => {
    overBody = true;
    overSince = nowMs();
  });
  body.on('pointerout', () => {
    overBody = false;
    closeAt = nowMs() + TEND_BUBBLE.unglowAfterMs;
  });
  // On the press, before game.js's canvas pointerdown: the click is the bubble's, not the street's.
  body.on('pointerdown', (ev) => {
    ev?.stopPropagation?.();
    ev?.nativeEvent?.stopImmediatePropagation?.();
    runBubble(engine);
  });
  root.addChild(catcher, body);
  engine.fxLayer.addChild(root);
  view = { root, catcher, body, shadow, rim, fill, mask, icon, text, key: '', iconUrl: '' };
}

function iconUrlFor(b) {
  if (TEND_ACTION_ICONS[b.verb]) return TEND_ACTION_ICONS[b.verb].url;
  return b.itemClass ? `assets/sprites/icons/${b.itemClass}.png` : '';
}

/** Redraw when the verb, the warning or the open state changes. */
function draw(engine) {
  const key = `${bubble.verb}|${bubble.warning}|${bubble.itemClass}|${open}`;
  if (view.key === key) return;
  view.key = key;
  const label = open ? bubble.text : '';
  view.text.text = label;
  view.text.visible = Boolean(label);
  view.text.y = Math.round(TEND_BUBBLE.radius - view.text.height / 2);
  const w = tendBubbleWidth(label ? view.text.width : 0, Boolean(label));
  view.w = w;
  for (const g of [view.shadow, view.rim, view.fill]) g.clear();
  if (bubble.warning) {
    // red2px_Glow (0xc24c31) in place of the drop shadow (ItemstackActionIndicatorView set warning).
    rimShape(view.rim, w, TEND_BUBBLE.warning);
  } else {
    // black2px90Degrees_DropShadow: 2 px down at 60% black.
    shape(view.shadow, w, { color: TEND_BUBBLE.shadow.color, alpha: TEND_BUBBLE.shadow.alpha });
    view.shadow.y = TEND_BUBBLE.shadow.distance;
  }
  shape(view.fill, w, { color: 0xffffff });
  view.catcher.clear().rect(w / 2 - TEND_BUBBLE.catcher.w / 2, HEIGHT - TEND_BUBBLE.catcher.h, TEND_BUBBLE.catcher.w, TEND_BUBBLE.catcher.h)
    .fill({ color: 0xffffff, alpha: 0.001 });
  const url = iconUrlFor(bubble);
  if (url !== view.iconUrl) {
    view.iconUrl = url;
    const tex = url ? textureFromUrl(url) : engine.PIXI.Texture.EMPTY;
    view.icon.texture = tex;
    const action = TEND_ACTION_ICONS[bubble.verb];
    // The verb's own picture at its size; an item's icon fitted to 36 px and masked to the 22 px
    // circle (ItemIconView(type, ICON_WH * 2), icon.mask = icon_mask).
    view.icon.mask = action ? null : view.mask;
    view.mask.visible = !action;
    const size = () => {
      if (!view || view.icon.texture !== tex) return;
      if (action) {
        view.icon.width = action.w;
        view.icon.height = action.h;
      } else {
        const tw = tex.width || 1;
        const th = tex.height || 1;
        const k = TEND_BUBBLE.itemIcon / Math.max(tw, th);
        view.icon.width = tw * k;
        view.icon.height = th * k;
      }
    };
    size();
    onLoaded(tex, size);
  }
}

function place(target) {
  const at = anchorOf(target);
  view.root.x = Math.round(at.x - (view.w || TEND_BUBBLE.radius * 2) / 2);
  view.root.y = Math.round(at.y - HEIGHT);
  return at;
}

/** QA: the nearest thing of a kind to the player, its state set first (&tenddemo, &tendstate). */
function demoTarget(engine) {
  const kind = engine.param?.('tenddemo');
  if (!kind) return null;
  if (demo && demo.target?.sprite && !demo.target.sprite.destroyed) return demo.target;
  const classes = kind === 'tree' ? [...LIVING_TRANTS] : [`npc_${kind}`, kind];
  const px = engine.player?.x ?? 0;
  const list = (engine.interactables || []).filter((t) => classes.includes(t.classId) && t.sprite && !t.sprite.destroyed);
  if (!list.length) return null;
  list.sort((a, b) => Math.abs(a.sprite.x - px) - Math.abs(b.sprite.x - px));
  const target = list[0];
  const s = target.state || (target.state = {});
  const want = engine.param?.('tendstate') || '';
  if (target.classId === 'npc_piggy') {
    if (want === 'hungry') Object.assign(s, { hunger: 9 });
    if (want === 'urgent') Object.assign(s, { hunger: 10 });
    if (want === 'tended') Object.assign(s, { hunger: 5, petUsesToday: 1, petted: true });
  } else if (LIVING_TRANTS.includes(target.classId)) {
    if (want === 'thirsty') Object.assign(s, { petted: true, watered: false });
    if (want === 'urgent') Object.assign(s, { health: 1, petted: false, watered: false });
    if (want === 'tended') Object.assign(s, { petted: true, watered: true });
  }
  demo = { target };
  return target;
}

export const tendBubblesFeature = {
  id: TEND_BUBBLES_FEATURE_ID,

  onStreetClear() {
    destroyView();
    shownFor = null;
    bubble = null;
    demo = null;
  },

  onTick(dtMs, now, engine) {
    if (!engine.fxLayer || !engine.PIXI) return;
    const t = nowMs();
    const hov = engine.hoverInfo?.() || {};
    let target = hov.pointer && hov.target?.sprite ? hov.target : null;
    const qa = demoTarget(engine);
    if (qa) target = qa;
    if (target) hoverAt = t;
    else if (shownFor && (overBody || overCatcher)) {
      target = shownFor;
      hoverAt = t;
    } else if (shownFor && t - hoverAt < LINGER_MS) target = shownFor;
    if (!target || target.sprite?.destroyed) {
      shownFor = null;
      bubble = null;
      hide(engine, 'hover');
      return;
    }
    if (target !== shownFor) {
      shownFor = target;
      statusAt = 0;
      open = false;
      overBody = false;
    }
    const why = hiddenWhy(engine, target, true);
    if (why) {
      hide(engine, why);
      return;
    }
    if (t - statusAt >= STATUS_EVERY_MS) {
      statusAt = t;
      bubble = statusFor(engine, target);
    }
    if (!bubble) {
      hide(engine, 'none');
      return;
    }
    if (!view || view.root.destroyed || view.root.parent !== engine.fxLayer) {
      destroyView();
      buildView(engine);
    }
    if (overBody && !open && t - overSince >= TEND_BUBBLE.glowAfterMs) open = true;
    if (!overBody && open && t >= closeAt && engine.param?.('tendopen') !== '1') open = false;
    if (engine.param?.('tendopen') === '1') open = true;
    draw(engine);
    const at = place(target);
    view.root.visible = true;
    publish(engine, target, '');
    setData(engine, 'tendBubbleAt', `${Math.round(at.x)},${Math.round(at.y)}`);
  },

  /** QA / tests. */
  _state() {
    return { shown: Boolean(view?.root?.visible), target: shownFor?.classId || '', bubble, open, overBody, overCatcher };
  },
};
