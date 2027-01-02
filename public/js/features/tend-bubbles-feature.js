/**
 * Tend-verb bubbles: the pill over an animal, tree or machine you point at that names what it wants from
 * you now (Feed, Pet, Water, Massage, Milk, Squeeze, Nibble, Collect, Refuel), with a red rim when it is urgent. The rules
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
 * - Touch (Austin 2026-11-29): a phone has no mouse-over, so it gets the 2011 client's rule, kept
 *   commented out in LocationRenderer.as 1201-1227: for each class, the nearest stack on screen with
 *   a bubble shows it (js/tend-status.js nearestTendPerClass), and a tap on the pill does the verb.
 *   Same art, same hiding. The mouse keeps the 2012 rule.
 * - Need bubbles nearby (#963, Austin's pick 2026-12-04, Settings, off by default, js/need-bubbles.js):
 *   a computer can take the 2011 rule too. The nearest of each kind shows its bubble, and the thing
 *   under the mouse takes its kind's place (has_mouse_focus won there), so pointing works as before.
 *
 * QA: &tendtouch=1|0 forces the touch or the mouse rule; &tendnear=1|0 forces Need bubbles nearby;
 * &tenddemo=tree|piggy|butterfly|chicken holds the bubble over the nearest one as if pointed at,
 * &tendstate=thirsty|hungry|urgent|tended sets its state first, &tendopen=1 holds the pill open.
 * Canvas data: tendBubble (<class>:<verb>:red|plain of the first, or empty), tendBubbles (all shown,
 * comma separated), tendMode (mouse|touch|nearby), tendBubbleAt (x,y of the point),
 * tendBubbleOpen, tendBubbleHidden (why none: off, speaking, focus, rooked, drawn, hover, none).
 */

import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { itemIcon } from '../inventory.js?v=f2b875a0';
import { displayTopOf } from '../overlay-art.js?v=41a46319';
import { TEND_BUBBLE_Z } from '../fx-z.js?v=913488da';
import { CROWD_SAD_REASONS } from '../animal-crowding.js?v=e19b67ed';
import { PIGGY_LINES } from '../animal-mood.js?v=c8cc8797';
import { highestAnimalKinshipRank } from '../animal-kinship.js?v=29956fb9';
import { brokenToolIcon } from '../tools.js?v=b7d8e78e';
import { needBubblesOn } from '../need-bubbles.js?v=e593a487';
import { isPhoneDevice } from '../touch-controls.js?v=d0066540';
import {
  LIVING_TRANTS,
  TEND_STATUS_CLASSES,
  nearestTendPerClass,
  touchTendMode,
  TEND_ACTION_ICONS,
  TEND_BUBBLE,
  TEND_WHOLE_VERBS,
  streetShowsTendBubbles,
  tendBubbleFor,
  tendBubbleShown,
  tendBubbleTextX,
  tendBubbleWidth,
  tendTouchBox,
} from '../tend-status.js?v=5adb0533';
import { homesFeature } from './homes-feature.js?v=cc17fc24';

export const TEND_BUBBLES_FEATURE_ID = 'tend-bubbles';

/** How long the bubble stays after the mouse leaves the thing, the bubble and the strip above it. */
const LINGER_MS = 300;
/** How often the status is read again while a bubble is up (the server's broadcastStatus came on change). */
const STATUS_EVERY_MS = 200;
/** How often touch looks again for the nearest of each class (limitRenderingOfPcsAndStacks ran each frame). */
const TOUCH_SCAN_MS = 400;
/** An item drawn whole (a broken tool, what waits in a machine), px: inside the bubble's 26 px circle. */
const WHOLE_ICON = 21;
const HEIGHT = TEND_BUBBLE.pointyY + TEND_BUBBLE.pointyWidth / 2;

/** The refusal lines that mean the animal is sad (isSad: onStatus sends nothing). */
const SAD_LINES = new Set([PIGGY_LINES.sad, ...Object.values(CROWD_SAD_REASONS).flatMap((r) => Object.values(r))]);

/** target -> { target, bubble, statusAt, view, open, overBody, overCatcher, overSince, closeAt } */
const shown = new Map();
let hoverFor = null;
let hoverAt = 0;
let touchPick = [];
let touchScanAt = 0;
let demo = null;
let lastData = '';

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function setData(engine, key, value) {
  engine.setData?.(key, value);
}

let hoverMm = null;
let hoverMql = null;
function touchMode(engine) {
  let hoverNone = false;
  try {
    const mm = globalThis.matchMedia;
    if (typeof mm === 'function') {
      if (mm !== hoverMm || !hoverMql) {
        hoverMm = mm;
        hoverMql = mm.call(globalThis, '(hover: none)');
      }
      hoverNone = Boolean(hoverMql?.matches);
    }
  } catch { /* no media queries */ }
  return touchTendMode({ phone: isPhoneDevice(), hoverNone, forced: engine.param?.('tendtouch') || '' });
}

/** #963: Need bubbles nearby on a computer (the setting, or &tendnear=1|0 for QA). */
function nearbyMode(engine) {
  const forced = engine.param?.('tendnear') || '';
  if (forced === '1') return true;
  if (forced === '0') return false;
  return needBubblesOn();
}

/**
 * #963 (PURE): the bubbles a computer shows with Need bubbles nearby: the nearest of each kind
 * (`near`, nearestTendPerClass), the thing under the mouse (`hover`) taking its kind's place
 * (LocationRenderer.as 1201-1227: the stack with mouse focus won its class's slot).
 */
export function nearbyWithHover(near = [], hover = null) {
  if (!hover) return [...near];
  return [hover, ...near.filter((t) => t !== hover && t?.classId !== hover.classId)];
}

/**
 * A box that holds the focus the way a Flash window did (focused_component not the main view): the
 * quest and conversation boxes, a feature's own talk box (a crab's), any open modal or dialog.
 */
const FOCUS_BOXES = '#quest-dialogue:not([hidden]), #crab-talk:not([hidden]), .glitch-modal:not([hidden]), [role="dialog"]:not([hidden]), [role="alertdialog"]:not([hidden])';
let boxSeenAt = -1e9;
let boxUp = false;
function focusBoxUp(t) {
  if (t - boxSeenAt < 150) return boxUp;
  boxSeenAt = t;
  boxUp = false;
  try {
    for (const el of document.querySelectorAll(FOCUS_BOXES)) {
      if (el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') {
        boxUp = true;
        break;
      }
    }
  } catch { /* no document */ }
  return boxUp;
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
    focusBoxUp(nowMs()) ||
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

function destroyEntry(e) {
  if (e?.view?.root && !e.view.root.destroyed) {
    e.view.root.parent?.removeChild(e.view.root);
    e.view.root.destroy({ children: true });
  }
  if (e) e.view = null;
}

function clearAll() {
  for (const e of shown.values()) destroyEntry(e);
  shown.clear();
}

function publish(engine, list, why = '', mode = 'mouse') {
  const keys = list.map((e) => `${e.target.classId}:${e.bubble.verb}:${e.bubble.warning ? 'red' : 'plain'}`);
  const open = list.some((e) => e.open);
  const line = `${keys.join(',')}|${why}|${open ? 1 : 0}|${mode}`;
  if (line === lastData) return;
  lastData = line;
  setData(engine, 'tendBubble', keys[0] || '');
  setData(engine, 'tendBubbles', keys.join(','));
  setData(engine, 'tendBubbleHidden', keys.length ? '' : why || 'none');
  setData(engine, 'tendBubbleOpen', keys.length && open ? '1' : '');
  setData(engine, 'tendMode', mode);
}

/** The verb, run as the menu runs it (game.js openVerbMenu's row click). */
function runBubble(engine, e) {
  const target = e?.target;
  if (!target || !e.bubble) return;
  const verbs = engine.targetVerbs?.(target) || [];
  const verb = verbs.find((v) => v?.id === e.bubble.verb);
  engine.setData?.('tendBubbleClicked', `${target.classId}:${e.bubble.verb}`);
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
  // A machine's Refuel with room for more than one cell asks how many, as its menu row does.
  if (verb.count?.max > 1 && engine.openVerbCount) {
    engine.requestVerb?.(target, verb, { run: () => engine.openVerbCount(target, verb.id) });
    return;
  }
  engine.requestVerb?.(target, verb, { label: verb.label });
}

function buildView(engine, e) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.label = 'tend-bubble';
  root.zIndex = TEND_BUBBLE_Z;
  root.eventMode = 'passive';
  // The strip above the thing that keeps the bubble up on the way to it (aivs_mouse_catcher).
  const catcher = new PIXI.Graphics();
  catcher.eventMode = 'static';
  catcher.on('pointerover', () => { e.overCatcher = true; });
  catcher.on('pointerout', () => { e.overCatcher = false; });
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
  body.on('pointerover', (ev) => {
    if (ev?.pointerType && ev.pointerType !== 'mouse') return;
    e.overBody = true;
    e.overSince = nowMs();
  });
  body.on('pointerout', () => {
    e.overBody = false;
    e.closeAt = nowMs() + TEND_BUBBLE.unglowAfterMs;
  });
  // On the press, before game.js's canvas pointerdown: the click (or tap) is the bubble's, not the street's.
  body.on('pointerdown', (ev) => {
    ev?.stopPropagation?.();
    ev?.nativeEvent?.stopImmediatePropagation?.();
    ev?.nativeEvent?.preventDefault?.();
    runBubble(engine, e);
  });
  root.addChild(catcher, body);
  engine.fxLayer.addChild(root);
  e.view = { root, catcher, body, shadow, rim, fill, mask, icon, text, key: '', iconUrl: '', w: TEND_BUBBLE.radius * 2 };
}

function iconUrlFor(b) {
  if (b.brokenTool) return brokenToolIcon(b.brokenTool) || itemIcon(b.brokenTool);
  if (TEND_ACTION_ICONS[b.verb]) return TEND_ACTION_ICONS[b.verb].url;
  // The item's icon from the one icon path (inventory.js itemIcon: .webp); a .png here 404ed and drew an empty bubble.
  return b.itemClass ? itemIcon(b.itemClass) : '';
}

/** Redraw when the verb, the warning or the open state changes. */
function draw(engine, e) {
  const { view, bubble } = e;
  const key = `${bubble.verb}|${bubble.warning}|${bubble.itemClass}|${bubble.brokenTool || ''}|${e.open}`;
  if (view.key === key) return;
  view.key = key;
  const label = e.open ? bubble.text : '';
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
    const action = bubble.brokenTool ? null : TEND_ACTION_ICONS[bubble.verb];
    // The verb's own picture at its size; an item's icon fitted to 36 px and masked to the 22 px
    // circle (ItemIconView(type, ICON_WH * 2), icon.mask = icon_mask).
    // A broken tool is drawn whole, or its crack is cut off (I730); so is what a machine holds (I1658).
    const wholeItem = Boolean(bubble.brokenTool) || TEND_WHOLE_VERBS.includes(bubble.verb);
    const whole = Boolean(action) || wholeItem;
    view.icon.mask = whole ? null : view.mask;
    view.mask.visible = !whole;
    const size = () => {
      if (!e.view || e.view.icon.texture !== tex) return;
      if (action) {
        e.view.icon.width = action.w;
        e.view.icon.height = action.h;
      } else {
        const tw = tex.width || 1;
        const th = tex.height || 1;
        const k = (wholeItem ? WHOLE_ICON : TEND_BUBBLE.itemIcon) / Math.max(tw, th);
        e.view.icon.width = tw * k;
        e.view.icon.height = th * k;
      }
    };
    size();
    onLoaded(tex, size);
  }
}

function place(e) {
  const at = anchorOf(e.target);
  e.view.root.x = Math.round(at.x - (e.view.w || TEND_BUBBLE.radius * 2) / 2);
  e.view.root.y = Math.round(at.y - HEIGHT);
  return at;
}

/** #2152: a finger gets a bigger bubble to press than the one it sees; the mouse keeps the drawn one. */
function touchArea(engine, e, touch) {
  const { view } = e;
  const cam = engine.camera;
  const px = touch && cam?.w > 0 ? (engine.canvas?.getBoundingClientRect?.().width || cam.w) / cam.w : 0;
  const key = px ? `${view.w}|${px.toFixed(3)}` : '';
  if (view.touchKey === key) return;
  view.touchKey = key;
  if (!px) {
    view.body.hitArea = null;
    return;
  }
  const b = tendTouchBox(view.w, HEIGHT, px);
  view.body.hitArea = new engine.PIXI.Rectangle(b.x, b.y, b.w, b.h);
}

function onScreen(engine, spr) {
  const c = engine.camera;
  if (!c) return true;
  return spr.x >= c.x - 20 && spr.x <= c.x + c.w + 20 && spr.y >= c.y - 40 && spr.y <= c.y + c.h + 260;
}

/** Touch: the nearest of each class on screen that has a bubble (nearestTendPerClass). */
function touchTargets(engine, t) {
  if (t - touchScanAt < TOUCH_SCAN_MS) return touchPick.filter((x) => x?.sprite && !x.sprite.destroyed);
  touchScanAt = t;
  const p = engine.player || { x: 0, y: 0 };
  const rows = [];
  for (const target of engine.interactables || []) {
    if (!target?.sprite || target.sprite.destroyed || TEND_STATUS_CLASSES[target.classId]?.use !== 'live') continue;
    if (!onScreen(engine, target.sprite)) continue;
    const bubble = statusFor(engine, target);
    rows.push({ target, classId: target.classId, x: target.sprite.x, y: target.sprite.y, bubble, onScreen: true });
  }
  touchPick = nearestTendPerClass(rows, { x: p.x, y: p.y }).map((r) => r.target);
  return touchPick;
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
    clearAll();
    hoverFor = null;
    touchPick = [];
    touchScanAt = 0;
    demo = null;
  },

  onTick(dtMs, now, engine) {
    if (!engine.fxLayer || !engine.PIXI) return;
    const t = nowMs();
    const touch = touchMode(engine);
    const nearby = !touch && nearbyMode(engine);
    const mode = touch ? 'touch' : nearby ? 'nearby' : 'mouse';
    let wanted = [];
    const qa = demoTarget(engine);
    if (qa) wanted = [qa];
    else if (touch) {
      wanted = touchTargets(engine, t);
    } else {
      const hov = engine.hoverInfo?.() || {};
      let target = hov.pointer && hov.target?.sprite ? hov.target : null;
      const cur = hoverFor ? shown.get(hoverFor) : null;
      if (target) hoverAt = t;
      else if (cur && (cur.overBody || cur.overCatcher)) {
        target = hoverFor;
        hoverAt = t;
      } else if (hoverFor && t - hoverAt < LINGER_MS) target = hoverFor;
      hoverFor = target && !target.sprite?.destroyed ? target : null;
      if (nearby) wanted = nearbyWithHover(touchTargets(engine, t), hoverFor);
      else if (hoverFor) wanted = [hoverFor];
    }
    const want = new Set(wanted);
    for (const [target, e] of shown) {
      if (!want.has(target) || target.sprite?.destroyed) {
        destroyEntry(e);
        shown.delete(target);
      }
    }
    if (!wanted.length) {
      publish(engine, [], touch || nearby ? 'none' : 'hover', mode);
      return;
    }
    const visible = [];
    let why = '';
    for (const target of wanted) {
      let e = shown.get(target);
      if (!e) {
        e = { target, bubble: null, statusAt: 0, view: null, open: false, overBody: false, overCatcher: false, overSince: 0, closeAt: 0 };
        shown.set(target, e);
      }
      const no = hiddenWhy(engine, target, true);
      if (!no && t - e.statusAt >= STATUS_EVERY_MS) {
        e.statusAt = t;
        e.bubble = statusFor(engine, target);
      }
      const reason = no || (e.bubble ? '' : 'none');
      if (reason) {
        if (e.view?.root && !e.view.root.destroyed) e.view.root.visible = false;
        e.open = false;
        e.overBody = false;
        why ||= reason;
        continue;
      }
      if (!e.view || e.view.root.destroyed || e.view.root.parent !== engine.fxLayer) {
        destroyEntry(e);
        buildView(engine, e);
      }
      const hold = engine.param?.('tendopen') === '1';
      if (e.overBody && !e.open && t - e.overSince >= TEND_BUBBLE.glowAfterMs) e.open = true;
      if (!e.overBody && e.open && t >= e.closeAt && !hold) e.open = false;
      if (hold) e.open = true;
      draw(engine, e);
      if (t - (e.view.areaAt ?? -1e9) > TOUCH_SCAN_MS) {
        e.view.areaAt = t;
        touchArea(engine, e, touch);
      }
      const at = place(e);
      e.view.root.visible = true;
      visible.push(e);
      if (visible.length === 1) setData(engine, 'tendBubbleAt', `${Math.round(at.x)},${Math.round(at.y)}`);
    }
    publish(engine, visible, why, mode);
  },

  /** QA / tests. */
  _state() {
    return { shown: [...shown.values()].filter((e) => e.view?.root?.visible).map((e) => ({ target: e.target.classId, verb: e.bubble?.verb, open: e.open })), touchPick: touchPick.length };
  },
};
