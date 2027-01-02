/**
 * Where a world speech bubble goes over its speaker (register G214).
 *
 * The client (glitch-client, reference only):
 * - LisChatBubbleManager.as bubble 100-130: an itemstack's bubble points at
 *   LocationItemstackView.getYAboveDisplay() (633-655: the top of the view's
 *   drawn bounds, getRect, so the art and not its padded frame) moved by the
 *   message's offset_x / offset_y (130), and a negative offset_x reverses the
 *   pointer (129).
 * - GameServerJS item.js sendBubble 562-584 (CC0) sends those offsets from the
 *   class's conversation_offset_x / conversation_offset_y; conversations use
 *   the same props (include/npc_conversation.js 87-90, 168-171). Every Street
 *   Spirit has 0 / 60 (street_spirit*.js classProps 26-27): its bubble points
 *   60 px down into its art, so the 244 px Firebog spirit keeps its bubble in
 *   the 408 px view without a camera move or a bubble beside it.
 * - ChatBubble.as keepInBounds 98-117: a bubble above the top of the view is
 *   pushed down over its speaker, for itemstack bubbles "within reason"
 *   (LisChatBubbleManager.as 124: keep_in_viewport_within_reason) at most
 *   120 px (114).
 *
 * - keepInBounds 158-169: sideways it is slid in from the edge by at most
 *   100 px (limitSpeechShift), and a bubble "within reason" is never pulled up
 *   for a speaker under the view (148). So a speaker well out of view keeps
 *   its bubble with it, unseen (G242; reports of bubbles from all over the
 *   street lining the screen's edge).
 *
 * The remake keeps its own rule beyond that (G185): when even the client's
 * push would leave the bubble pointing past the middle of the speaker, it
 * hangs under the speaker's feet, tail up, when that fits.
 */

/** ChatBubble.as keepInBounds 114: y -= Math.max(-120, rect.y). */
export const SPEECH_PUSH_LIMIT = 120;

/**
 * ChatBubble.as keepInBounds 158-169 (register G242): a bubble kept in the viewport "within
 * reason" (every itemstack's, LisChatBubbleManager.as 124, and every avatar's,
 * AvaChatBubbleManager.as 137) is slid in from the side of the view by at most 100 px. A speaker
 * further off than that keeps its bubble over it, out of view. (The client allowed 300 px on the
 * right while the bubble met the mini map, 161-165; the remake clears its own HUD another way.)
 */
export const SPEECH_EDGE_LIMIT = 100;

/**
 * The bubble's centre x: `natural` (over the speaker) moved toward `clamped` (wholly in view) by at
 * most `limit`. `far` when that was not enough, so the bubble is partly or wholly out of view.
 */
export function limitSpeechShift(natural, clamped, limit = SPEECH_EDGE_LIMIT) {
  const n = Number(natural);
  const c = Number(clamped);
  if (!Number.isFinite(n) || !Number.isFinite(c)) return { x: Number.isFinite(c) ? c : n, far: false };
  const d = c - n;
  if (Math.abs(d) <= limit) return { x: c, far: false };
  return { x: n + Math.sign(d) * limit, far: true };
}

/**
 * G877 (#425): how far a bubble may be pushed down. The client's 120 px (keepInBounds 114) is
 * there "so that they do not appear UNDER pcs that are way above you, out of view": a speaker
 * whose feet are in the view (or under it) gets no limit, its bubble kept wholly in view, as the
 * client kept a bubble not "within reason" (keepInBounds 111-112). On a sideways phone the view is
 * short, and a tall bubble over a tall speaker standing in view ran off the top.
 */
export function speechPushLimit({ feet, viewTop }) {
  return Number.isFinite(feet) && Number.isFinite(viewTop) && feet > viewTop ? Infinity : SPEECH_PUSH_LIMIT;
}

/**
 * The same for the tip's y (ChatBubble.as keepInBounds 106-117, 148): a tip-down bubble is pushed
 * down over its speaker by at most 120 px, and never pulled up for a speaker under the view (a
 * bubble "within reason" skips the client's bottom check). A bubble hung under the feet is left.
 * `far` when the placement had asked for more.
 */
export function limitSpeechTip(place, want, limit = SPEECH_PUSH_LIMIT) {
  if (!place || place.flip || !Number.isFinite(want)) return { ...place, far: false };
  if (place.tip > want + limit) return { tip: want + limit, flip: false, far: true };
  if (place.tip < want) return { tip: want, flip: false, far: true };
  return { ...place, far: false };
}

/** An alpha at or under this counts as empty when measuring art. */
export const OPAQUE_ALPHA = 16;

/**
 * GameServerJS conversation_offset_x / conversation_offset_y (classProps,
 * items/<class>.js lines 22-27) for the classes the remake lets speak; every
 * other class is 0 / 0. Street spirits get theirs from the spirits feature
 * (the vendor target's class is its store), see STREET_SPIRIT_SPEECH_OFFSET.
 */
export const SPEECH_OFFSETS = Object.freeze({
  npc_piggy: Object.freeze({ x: 0, y: -22 }), // npc_piggy.js 24-25
  mortar_barnacle: Object.freeze({ x: -10, y: -20 }), // mortar_barnacle.js 22-23
  patch: Object.freeze({ x: 0, y: -35 }), // patch.js 22-23
  patch_dark: Object.freeze({ x: 0, y: -35 }), // patch_dark.js 22-23
  patch_seedling: Object.freeze({ x: 0, y: -35 }), // patch_seedling.js 22-23
  peat_1: Object.freeze({ x: -8, y: 0 }), // peat_1.js 22-23
  peat_2: Object.freeze({ x: -8, y: 0 }), // peat_2.js 22-23
  peat_3: Object.freeze({ x: -8, y: 0 }), // peat_3.js 22-23
  rock_beryl_1: Object.freeze({ x: -16, y: 0 }), // rock_beryl_1.js 24-25
  rock_beryl_2: Object.freeze({ x: -16, y: 0 }),
  rock_beryl_3: Object.freeze({ x: -16, y: 0 }),
  rock_dullite_1: Object.freeze({ x: -10, y: 0 }), // rock_dullite_1.js 24-25
  rock_dullite_2: Object.freeze({ x: -10, y: 0 }),
  rock_dullite_3: Object.freeze({ x: -10, y: 0 }),
  rock_sparkly_1: Object.freeze({ x: -6, y: 0 }), // rock_sparkly_1.js 24-25
  rock_sparkly_2: Object.freeze({ x: -6, y: 0 }),
  rock_sparkly_3: Object.freeze({ x: -6, y: 0 }),
  hell_bartender: Object.freeze({ x: 0, y: 20 }), // hell_bartender.js 24-25
  phantom_glitch: Object.freeze({ x: 0, y: 60 }), // phantom_glitch.js 24-25
  ice_knob: Object.freeze({ x: 0, y: -40 }), // ice_knob.js 22
});

/** street_spirit.js / _groddle / _firebog / _zutto / _ix classProps 26-27. */
export const STREET_SPIRIT_SPEECH_OFFSET = Object.freeze({ x: 0, y: 60 });

const NONE = Object.freeze({ x: 0, y: 0 });

/** The speaker's offset: its own (set by a feature) or its class's. */
export function speechOffsetFor(target) {
  const own = target?.speechOffset;
  if (own && (Number.isFinite(own.x) || Number.isFinite(own.y))) return { x: Number(own.x) || 0, y: Number(own.y) || 0 };
  return SPEECH_OFFSETS[String(target?.classId || '')] || NONE;
}

/**
 * Bubbles hold their place (Austin 2026-11-01: harvesting a Bean Tree, its joke bubble bounced
 * between above and below; a pet Piggy's bubble sat on the Piggy). The client held an itemstack's
 * anchor until the art's top moved more than 20 px (LocationItemstackView.as getYAboveDisplay
 * 636-652) and never moved a bubble under its speaker at all, so the remake's own moves (hung under
 * the feet, G185; off the HUD and notices, G269; off heads, G357) keep the side a bubble opened on
 * unless it stops fitting there by SPEECH_HOLD_MARGIN, for SPEECH_HOLD_MS, and flip at most
 * SPEECH_MAX_FLIPS times a bubble unless the side it holds cannot be drawn at all.
 */
export const SPEECH_HOLD_MARGIN = 24;
export const SPEECH_HOLD_MS = 400;
export const SPEECH_MAX_FLIPS = 1;

/**
 * A speaker shorter than this (a Piggy, a Chicken, a butterfly) never has a bubble pushed into its
 * art: pushed over a 60 px Piggy as far as its middle, the bubble covered it (Austin 2026-11-01).
 * Taller ones (trees, Street Spirits) keep the push into their upper half (G185).
 */
export const SPEECH_SHORT_SPEAKER = 120;

/**
 * The lowest tip a tip-down bubble may have over its speaker: just over a short speaker's art,
 * the middle of a tall one's, never above the tip the speaker asked for (a Street Spirit's 60 px
 * offset points into its art on purpose).
 */
export function deepestSpeechTip({ artTop, feet, want }) {
  if (!Number.isFinite(artTop) || !Number.isFinite(feet)) return Infinity;
  const deep = feet - artTop < SPEECH_SHORT_SPEAKER ? artTop + 4 : (artTop + feet) / 2;
  return Number.isFinite(want) ? Math.max(deep, want) : deep;
}

/**
 * The tail tip's y for a bubble (view or world units, y down).
 *  want    the tip over the speaker's art, offsets applied
 *  minTip  the highest tip that keeps the bubble's top in view
 *  maxTip  the lowest tip still in view
 *  artTop  the top of the speaker's art; feet its feet
 *  below   the tip when hung under the feet; belowFits whether that fits
 *          (or the px to spare below, negative when it does not fit)
 *  deepest the lowest tip pushed over the speaker (deepestSpeechTip; default its middle)
 *  keep    the side the bubble holds (false over, true under), null for a new one:
 *          it leaves that side only when it misses there by `margin`
 * Returns { tip, flip }.
 */
export function placeSpeechTip({ want, minTip, maxTip, artTop, feet, below, belowFits, deepest, keep = null, margin = SPEECH_HOLD_MARGIN }) {
  const top = Math.min(minTip, maxTip);
  const spare = typeof belowFits === 'number' ? belowFits : belowFits ? 0 : -Infinity;
  const fitsBelow = spare >= (keep === true ? -margin : keep === false ? margin : 0);
  if (keep === true && fitsBelow) return { tip: below, flip: true };
  if (want >= top) return { tip: Math.min(want, maxTip), flip: false };
  // Pushed down over the speaker, as far as the client would and while the
  // tail still points at the speaker's top (deepest).
  const middle = Number.isFinite(artTop) && Number.isFinite(feet) ? (artTop + feet) / 2 : Infinity;
  const deep = Number.isFinite(deepest) ? deepest : middle;
  const slack = keep === false ? margin : 0;
  if (top - want <= SPEECH_PUSH_LIMIT + slack && top <= deep + slack) return { tip: top, flip: false };
  if (fitsBelow) return { tip: below, flip: true };
  return { tip: top, flip: false };
}

/** The tip on a side the bubble holds (holdSpeechSide): under the feet, or over the speaker kept in view. */
export function speechTipOnSide(flip, { want, minTip, maxTip, below }) {
  if (flip) return { tip: below, flip: true };
  return { tip: Math.max(Math.min(minTip, maxTip), Math.min(want, maxTip)), flip: false };
}

/**
 * Which side a bubble shows this frame. `hold` is the bubble's own record ({ side, since, flips });
 * `want` the side its placement asks for now. A new bubble takes `want`; a change waits SPEECH_HOLD_MS
 * of asking, and after SPEECH_MAX_FLIPS only a `forced` one (the held side cannot be drawn) goes.
 */
export function holdSpeechSide(hold, want, now, { forced = false, delayMs = SPEECH_HOLD_MS, maxFlips = SPEECH_MAX_FLIPS } = {}) {
  if (hold.side === undefined || hold.side === null) {
    hold.side = want;
    hold.since = null;
    hold.flips = 0;
    return want;
  }
  if (want === hold.side) {
    hold.since = null;
    return hold.side;
  }
  if (hold.since === null || hold.since === undefined) hold.since = now;
  if (now - hold.since >= delayMs && ((hold.flips || 0) < maxFlips || forced)) {
    hold.side = want;
    hold.since = null;
    hold.flips = (hold.flips || 0) + 1;
  }
  return hold.side;
}

/** The first row (0 = top) of a w x h alpha array with any pixel over OPAQUE_ALPHA, or -1. */
export function firstOpaqueRow(alpha, w, h, stride = 1) {
  for (let y = 0; y < h; y += 1) {
    const row = y * w * stride;
    for (let x = 0; x < w; x += 1) {
      if (alpha[row + x * stride] > OPAQUE_ALPHA) return y;
    }
  }
  return -1;
}

const tops = new WeakMap();
let scratch = null;

/**
 * The first opaque row of a Pixi texture's frame, read once from its image
 * (null while it has not loaded, or outside a browser). `read` replaces the
 * canvas read in tests: (texture) => { alpha, w, h, stride } | null.
 */
export function opaqueTopOf(texture, read = readFrameAlpha) {
  if (!texture) return null;
  if (tops.has(texture)) return tops.get(texture);
  const px = read(texture);
  if (!px) return null;
  const row = firstOpaqueRow(px.alpha, px.w, px.h, px.stride || 1);
  const top = row < 0 ? px.h : row;
  tops.set(texture, top);
  return top;
}

/**
 * Texels per frame unit of a texture's image: 3 for a sheet drawn from its @3x file
 * (js/sprite-hires.js keeps frames in 1x units on a resolution-3 source), else 1.
 * Reading a 3x image with 1x frame coordinates measured the wrong corner: a Chicken's
 * art came out 3 px tall and its bubble sat on it (Austin 2026-11-01).
 */
export function texelsPerUnit(source, image) {
  const logical = Number(source?.width) || 0;
  const px = Number(image?.width) || 0;
  if (logical > 0 && px > 0) return px / logical;
  return Number(source?.resolution) > 0 ? Number(source.resolution) : 1;
}

function readFrameAlpha(texture) {
  const res = texture?.source?.resource;
  const f = texture?.frame;
  if (!res || !f || !(f.width > 0) || !(f.height > 0) || typeof document === 'undefined') return null;
  if (res.complete === false || !(res.width > 0)) return null;
  const k = texelsPerUnit(texture.source, res);
  try {
    scratch ||= document.createElement('canvas');
    const w = Math.ceil(f.width);
    const h = Math.ceil(f.height);
    if (scratch.width < w) scratch.width = w;
    if (scratch.height < h) scratch.height = h;
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(res, f.x * k, f.y * k, f.width * k, f.height * k, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return { alpha: data.subarray(3), w, h, stride: 4 };
  } catch {
    return null;
  }
}

/**
 * How far a sprite's art reaches above its anchor point, in world px: the
 * opaque top of its frame (the tallest frame of an animated clip), scaled.
 * 0 when not known yet.
 */
export function artHeightOf(sprite, read = readFrameAlpha) {
  if (!sprite || sprite.destroyed) return 0;
  const list = Array.isArray(sprite.textures) && sprite.textures.length ? sprite.textures : [sprite.texture];
  const ay = Number(sprite.anchor?.y) || 0;
  let best = 0;
  for (const tex of list) {
    const top = opaqueTopOf(tex, read);
    if (top == null) return 0;
    const h = Number(tex.orig?.height ?? tex.frame?.height) || 0;
    const trimY = Number(tex.trim?.y) || 0;
    best = Math.max(best, ay * h - (top + trimY));
  }
  return Math.max(0, best * Math.abs(Number(sprite.scale?.y) || 1));
}

/** Animals, trees, Icons and machines measure their art (G214); Street Spirits use their sheet's crop. */
export const ART_HEIGHT_CLASS = /^(npc_(piggy|chicken|butterfly|batterfly)|trant_\w+|wood_tree|icon_\w+|blockmaker|fuelmaker|metalmaker|woodworker)$/;

/**
 * Give a target an artHeight read from its sprite each time it is asked
 * (cached per texture), unless something already set one.
 */
export function giveArtHeight(target, read = readFrameAlpha) {
  if (!target || !ART_HEIGHT_CLASS.test(String(target.classId || '')) || 'artHeight' in target) return target;
  Object.defineProperty(target, 'artHeight', {
    configurable: true,
    enumerable: false,
    get: () => artHeightOf(target.sprite, read),
    // A feature that knows better can still set one.
    set: (value) => Object.defineProperty(target, 'artHeight', { value, writable: true, configurable: true, enumerable: true }),
  });
  return target;
}

/**
 * The tail of a bubble clamped at the edge of the view (register G233).
 *
 * The client (glitch-client ChatBubble.as keepInBounds 170-200, reference
 * only): when it slid a bubble in from the edge by adj_x it slid the pointer
 * back by the same amount, so the tip stayed over the speaker (179-183), kept
 * it at least 10 px in from the bubble's left end (175, 186) and, past the
 * right end (176, 189-193), flipped the 25 px pointer so its tip sat 10 px in
 * from the right end and leant out toward the speaker. The remake's tail is a
 * symmetric 18 px wedge, so the same idea is: the tip follows the speaker
 * inside the bubble's ends, and the wedge's base stops short of the rounded
 * corners, which tilts the tail toward a speaker past the bubble's end.
 */

/** ChatBubble.as 175-176: the pointer stays 10 px in from either end. */
export const SPEECH_TAIL_TIP_INSET = 10;
/** The remake's wedge: 9 px each side of its base centre, 11 px tall (game.js showSpeechBubble). */
export const SPEECH_TAIL_HALF = 9;
export const SPEECH_TAIL_HEIGHT = 11;
/** The bubble's corner radius (game.js showSpeechBubble roundRect). */
export const SPEECH_BUBBLE_RADIUS = 12;

/**
 * Where the tail goes along a bubble `width` wide whose centre is at
 * `bubbleX` (world or view x) for a speaker at `speakerX` (its x plus the
 * class's offset_x, the point the bubble was meant to be centred on).
 * Returns { tip, base } in the bubble's own x (0 = its left end).
 */
export function placeSpeechTail({ bubbleX, width, speakerX }) {
  const w = Number(width) || 0;
  const mid = w / 2;
  const off = Number(speakerX) - Number(bubbleX);
  const want = mid + (Number.isFinite(off) ? off : 0);
  const clampTo = (v, lo, hi) => (lo > hi ? mid : Math.min(hi, Math.max(lo, v)));
  const tip = clampTo(want, SPEECH_TAIL_TIP_INSET, w - SPEECH_TAIL_TIP_INSET);
  const edge = SPEECH_BUBBLE_RADIUS + SPEECH_TAIL_HALF;
  const base = clampTo(tip, edge, w - edge);
  return { tip: Math.round(tip * 2) / 2, base: Math.round(base * 2) / 2 };
}

/**
 * The wedge's points for a bubble `height` tall: `fill` is the closed shape
 * (overlapping the bubble's border by 2 px so the two read as one), `edge`
 * the two slanted sides to outline. `up` is the tail of a bubble hung under
 * its speaker (G185), drawn from the bubble's top.
 */
export function speechTailPoints({ height, tip, base, up = false, length = SPEECH_TAIL_HEIGHT }) {
  const h = SPEECH_TAIL_HALF;
  const y0 = up ? 0 : height;
  const yIn = up ? 2 : height - 2;
  const yTip = up ? -length : height + length;
  return {
    fill: [base - h, yIn, tip, yTip, base + h, yIn],
    edge: [base - h, y0, tip, yTip, base + h, y0],
  };
}

/**
 * The bubble and its tail as one outline: path steps for a Pixi Graphics
 * (["moveTo", x, y], ["lineTo", x, y], ["arcTo", x1, y1, x2, y2, r], ["closePath"]),
 * clockwise from the top-left corner, the tail on the bottom edge (or the top
 * when `up`). One shape fills and strokes once, so the whole bubble fades as
 * one: a separate tail drawn over the border showed a brighter seam and
 * seemed to fade on its own (Austin 2026-10-29).
 */
export function speechBubbleOutline({ width, height, tip, base, up = false, radius = SPEECH_BUBBLE_RADIUS, half = SPEECH_TAIL_HALF, length = SPEECH_TAIL_HEIGHT }) {
  const w = width;
  const h = height;
  const r = radius;
  const steps = [['moveTo', r, 0]];
  if (up) steps.push(['lineTo', base - half, 0], ['lineTo', tip, -length], ['lineTo', base + half, 0]);
  steps.push(['lineTo', w - r, 0], ['arcTo', w, 0, w, r, r], ['lineTo', w, h - r], ['arcTo', w, h, w - r, h, r]);
  if (!up) steps.push(['lineTo', base + half, h], ['lineTo', tip, h + length], ['lineTo', base - half, h]);
  steps.push(['lineTo', r, h], ['arcTo', 0, h, 0, h - r, r], ['lineTo', 0, r], ['arcTo', 0, 0, r, 0, r], ['closePath']);
  return steps;
}

/*
 * G269: a bubble never sits under the top-left HUD column (the activity
 * feed's popups and the buff strip over it). The client had no such column:
 * its activity went to the Local chat pane and growls (GrowlQueue.as), so
 * this is the remake's own rule, the same kind as keeping clear of the
 * street-name pill. Everything here is in view px, y down from the top of
 * the location view.
 */

/** Gap kept between a bubble (body and tail) and the column, in view px. */
export const SPEECH_HUD_MARGIN = 6;

/**
 * The bubble's box on screen, tail included: a bubble tip-down has its
 * body height + 11 above `tip`; one hung under the feet (`flip`) has its
 * tail from `tip` down, then the body.
 */
export function speechBubbleRect({ left, width, height, tip, flip = false }) {
  const top = flip ? tip : tip - height - SPEECH_TAIL_HEIGHT;
  return { left, right: left + width, top, bottom: top + height + SPEECH_TAIL_HEIGHT };
}

function overlaps(a, b, margin) {
  return a.left < b.right + margin && a.right > b.left - margin && a.top < b.bottom + margin && a.bottom > b.top - margin;
}

/**
 * Where a placed bubble goes so it clears `box` (the HUD column), or null
 * when it already does. Tries, keeping the smallest move:
 * - beside the column, while the tail can still point at the speaker
 *   (`speakerX`, inside the tip inset of either end);
 * - below the column, tip down, while the tip stays at or above the feet;
 * - hung under the feet (G185), when the feet are already below the column.
 * With none fitting (a phone-width view the column fills) it stays put,
 * `how: 'over'`, and game.js fades the column under it instead.
 * Returns { dx, tip, flip, how } (dx moves the bubble's x).
 */
export function clearSpeechOfBox({ left, width, height, tip, flip = false, speakerX, feet, deepest, box, viewWidth, viewBottom, margin = SPEECH_HUD_MARGIN, edge = 12, prefer = null, hold = SPEECH_HOLD_MARGIN }) {
  if (!box || !(box.right > box.left) || !(box.bottom > box.top)) return null;
  const now = speechBubbleRect({ left, width, height, tip, flip });
  // Moved last frame (`prefer`, its `how`): it stays moved until it clears by the hold margin too.
  if (!overlaps(now, box, margin + (prefer ? hold : 0))) return null;
  const reaches = (l) => !Number.isFinite(speakerX) || (speakerX >= l + SPEECH_TAIL_TIP_INSET && speakerX <= l + width - SPEECH_TAIL_TIP_INSET);
  const options = [];
  for (const l of [box.right + margin, box.left - margin - width]) {
    if (l >= edge && l + width <= viewWidth - edge && reaches(l)) {
      options.push({ dx: l - left, tip, flip, how: 'beside', cost: Math.abs(l - left) });
    }
  }
  const downTip = box.bottom + margin + height + SPEECH_TAIL_HEIGHT;
  // Never down over the speaker past its deepest tip (a short one's top), else its feet.
  const lowest = Number.isFinite(deepest) ? deepest : feet;
  if (downTip <= viewBottom && (!Number.isFinite(lowest) || downTip <= lowest)) {
    options.push({ dx: 0, tip: downTip, flip: false, how: 'below', cost: Math.abs(downTip - height - SPEECH_TAIL_HEIGHT - now.top) });
  }
  const underTip = Number.isFinite(feet) ? feet + 6 : NaN;
  if (underTip >= box.bottom + margin && underTip + SPEECH_TAIL_HEIGHT + height <= viewBottom) {
    options.push({ dx: 0, tip: underTip, flip: true, how: 'under', cost: Math.abs(underTip - now.top) });
  }
  if (!options.length) return { dx: 0, tip, flip, how: 'over' };
  // The way it went last frame wins unless another is shorter by the hold margin (no left/right flicker).
  for (const o of options) {
    if (prefer && o.how === prefer.how && (o.how !== 'beside' || Math.sign(o.dx) === Math.sign(prefer.dx || 0))) o.cost -= hold;
  }
  options.sort((a, b) => a.cost - b.cost);
  const { cost, ...best } = options[0];
  return best;
}

/**
 * One box round the visible elements (the feed's popup lines, the buff
 * strip), in view px of a canvas drawn at viewW x viewH; null when none is
 * showing. Browser only.
 */
export function hudColumnBox(elements, canvas, viewW, viewH) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
  const c = canvas.getBoundingClientRect();
  if (!c.width || !c.height) return null;
  const sx = viewW / c.width;
  const sy = viewH / c.height;
  let box = null;
  for (const el of elements) {
    if (!el || el.hidden) continue;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const b = { left: (r.left - c.left) * sx, right: (r.right - c.left) * sx, top: (r.top - c.top) * sy, bottom: (r.bottom - c.top) * sy };
    box = box
      ? { left: Math.min(box.left, b.left), right: Math.max(box.right, b.right), top: Math.min(box.top, b.top), bottom: Math.max(box.bottom, b.bottom) }
      : b;
  }
  return box;
}

/*
 * G357: a bubble keeps off another Glitch's head (Austin 2026-10-27: a short
 * speaker's bubble covered the player beside it). The client never moved a
 * bubble for an avatar; its own moves were the top-of-view push (above) and a
 * sideways slide, so that is how a bubble gets off a head here (G427 below).
 */

/** Gap kept between a bubble and the head beside it. */
export const SPEECH_AVATAR_MARGIN = 6;

/** ChatBubble.as keepInBounds 160-169: the client moved a bubble sideways at most 100 px (adj_x_limit). */
export const SPEECH_SLIDE_LIMIT = 100;

/*
 * G427 (Austin 2026-10-29, The Great Hole to Ix: a Jack-O-Lantern's bubble
 * lifted over the player with a 250 px white tail). The client's pointer is
 * one talk_bubble_point clip that never stretches (ChatBubble.as 374-379); a
 * bubble moved sideways and its pointer slid along the bottom to stay on the
 * speaker (keepInBounds 172-201). So a bubble that would cover a player now
 * slides off their head the same way, at most SPEECH_SLIDE_LIMIT px, its
 * tail the client's 11 px and its tip still over the speaker.
 */

/**
 * The smallest sideways move (world or view x) that takes a tip-down
 * bubble's body off every avatar box it overlaps: `left`/`width`/`height` the
 * body, `tip` the tail's point, `speakerX` where the tail must still point,
 * `minLeft`/`maxRight` the view's edges, `avatars` boxes { left, right, top,
 * bottom } (the speaker's own left out). Returns { dx, covered } (covered: no
 * move within the limit clears them; dx is then 0).
 */
export function slideOffAvatars({
  left, width, height, tip, speakerX, avatars,
  minLeft = -Infinity, maxRight = Infinity,
  limit = SPEECH_SLIDE_LIMIT, margin: gap = SPEECH_AVATAR_MARGIN,
  prefer = 0, hold = SPEECH_HOLD_MARGIN,
}) {
  // `prefer`: the slide it had last frame. A slid bubble keeps a wider berth (the hold margin) and its
  // side while that side is within the margin of the shortest, so a head moving by a few px never
  // swaps it left and right or drops it back on the head.
  const margin = gap;
  const stay = prefer ? gap + hold : gap;
  const bottom = tip - SPEECH_TAIL_HEIGHT;
  const top = bottom - height;
  const heads = (avatars || []).filter((a) => a && a.right > a.left && a.bottom > a.top
    && bottom > a.top - stay && top < a.bottom);
  const near = (dx, m) => heads.filter((a) => left + dx + width > a.left - m && left + dx < a.right + m);
  const covers = (dx) => near(dx, margin).length > 0;
  if (!near(0, stay).length) return { dx: 0, covered: false };
  // The tail's tip stays on the speaker, inside the body (placeSpeechTail's inset).
  const lo = Math.max(-limit, minLeft - left, speakerX - (left + width - SPEECH_TAIL_TIP_INSET));
  const hi = Math.min(limit, maxRight - width - left, speakerX - (left + SPEECH_TAIL_TIP_INSET));
  const tries = [];
  for (const a of heads) tries.push(a.right + margin - left, a.left - margin - width - left);
  // Where it was slid to, while that still clears every head.
  if (prefer) tries.push(prefer);
  let best = null;
  const cost = (dx) => Math.abs(dx) - (prefer && Math.sign(dx) === Math.sign(prefer) ? hold : 0);
  for (const dx of tries) {
    if (dx < lo || dx > hi || covers(dx)) continue;
    if (best === null || cost(dx) < cost(best)) best = dx;
  }
  return best === null ? { dx: 0, covered: true } : { dx: best, covered: false };
}

/*
 * #349 (a phone, a butterfly's answer up): a jump, a big triple one most of all, carried the jumper's
 * head box up into the bubble, which slid aside, dropped under its speaker and came back as the jump
 * fell, faster than the 180 ms reverse hold. Glitch never moved a bubble off avatars at all
 * (ChatBubble.as keepInBounds 98-205), so a jump must not move one either: while an avatar is in the
 * air its head box stays where it stood. A long time up (a jetpack, a float) uses where it is.
 */
export const SPEECH_AIR_HOLD_MS = 2500;

/**
 * PURE but for `state` (the avatar's own record, {} at first): the feet y its head box is measured
 * from. On the ground (or first seen) that is where it is; in the air it is where it last stood,
 * unless it has dropped below that (walked off a ledge) or has been up SPEECH_AIR_HOLD_MS.
 */
export function standingFeet(state, { y, airborne = false, now = 0, holdMs = SPEECH_AIR_HOLD_MS }) {
  if (!airborne || !Number.isFinite(state.y)) {
    state.y = y;
    state.at = now;
    return y;
  }
  if (now - state.at > holdMs) return y;
  return Math.max(y, state.y);
}


/*
 * #344 (a phone held sideways, Your Home Street): bubbles bounced. Each frame stacked several nudges
 * (the view's edge, the buff strip, the notices and their zone, the slide off heads, the held side)
 * and drew the result at once; only the slide was eased, so two nudges that disagreed frame to frame
 * threw a bubble 40 to 80 px back and forth. Glitch moved a bubble once, at most 100 px (ChatBubble.as
 * keepInBounds 158-169). Now every frame's nudges add up to one place, and the bubble's drawn place
 * eases there (SPEECH_SETTLE_EASE of the way a frame), measured from its speaker so a walking speaker
 * still carries it. A move back the way it just came waits until the new place has held for
 * SPEECH_REVERSE_MS, so a place that flickers between two answers never shakes the bubble.
 */
export const SPEECH_SETTLE_EASE = 0.3;
export const SPEECH_REVERSE_MS = 180;
/** Changes of the wanted place smaller than this (px) count as the same place. */
export const SPEECH_SETTLE_JITTER = 3;

function settleAxis(axis, want, now, { ease, reverseMs, jitter }) {
  const d = want - axis.goal;
  if (Math.abs(d) >= 0.5) {
    const dir = Math.sign(d);
    if (!axis.dir || dir === axis.dir || Math.abs(d) <= jitter) {
      axis.goal = want;
      if (Math.abs(d) > jitter) axis.dir = dir;
      axis.pend = null;
    } else {
      // Back the way it came: only once the new place holds.
      if (axis.pend === null || Math.abs(want - axis.pend) > jitter) {
        axis.pend = want;
        axis.pendSince = now;
      }
      if (now - axis.pendSince >= reverseMs) {
        axis.goal = want;
        axis.dir = dir;
        axis.pend = null;
      }
    }
  } else {
    axis.pend = null;
  }
  const gap = axis.goal - axis.shown;
  axis.shown = Math.abs(gap) < 0.5 ? axis.goal : axis.shown + gap * ease;
  return axis.shown;
}

/**
 * PURE but for `state` (the bubble's own record, {} at first): where to draw a bubble this frame.
 * `x`/`y` are where this frame's placement wants it, `anchorX`/`anchorY` its speaker (the move is
 * measured from it), `flip` its side. The first frame draws it where it is wanted; a change of side
 * (already held by holdSpeechSide) moves y at once; everything else eases. Returns { x, y }.
 */
export function settleSpeechMove(state, { x, y, anchorX = 0, anchorY = 0, flip = false }, now, { ease = SPEECH_SETTLE_EASE, reverseMs = SPEECH_REVERSE_MS, jitter = SPEECH_SETTLE_JITTER } = {}) {
  const ox = x - anchorX;
  const oy = y - anchorY;
  const axis = (v) => ({ goal: v, shown: v, dir: 0, pend: null, pendSince: 0 });
  if (!state.x || !state.y) {
    state.x = axis(ox);
    state.y = axis(oy);
    state.flip = flip;
    return { x, y };
  }
  if (state.flip !== flip) {
    state.y = axis(oy);
    state.flip = flip;
  }
  const opts = { ease, reverseMs, jitter };
  return { x: anchorX + settleAxis(state.x, ox, now, opts), y: anchorY + settleAxis(state.y, oy, now, opts) };
}
