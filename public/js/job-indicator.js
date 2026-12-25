/**
 * The on-street project bubble (gap 4, research/street-projects-audit-2026-11-11.md): the
 * clickable bubble Glitch drew over a project's giver (the Street Spirit; the fallback Job
 * Board where no spirit stood).
 *
 * Source (tinyspeck glitch-client, CC0):
 * - port/JobManager.as status 100-125: between phases (!is_available, with phases) the bubble
 *   counts down (current_available_time = time_until_available, percent 0); with work done
 *   (perc > 0) it reads "<perc*100 toFixed(1)>%" over "of phase N complete" ("of phase N " only
 *   when the job has more than one phase), flipping with alt_msg "Project available", the fill at
 *   perc; otherwise "Project available". 127-138: it goes when the last phase is complete.
 * - port/JobActionIndicatorView.as onTimerTick 69-90: StringUtil.formatTime(sec, false) over
 *   "until next phase", "Less than 1 min" under a minute, and "Project available" at 0.
 *   jaivClickHandler (JobManager.as 175-181): a click asks for the job only when no countdown runs.
 * - port/ActionIndicatorView.as: draw 126-169 (a white pill, corner radius = its height, padding 7,
 *   the icon at 2 * padding, a 10 px pointer under the middle), drawPerc 171-183 (the fill 0x055c73
 *   at 0.37, inset 2 px), flipNext 113-123 (hold 3 s, fade 0.5 s, main and alt in turn), the
 *   black 2 px drop shadow (StaticFilters.black2px90Degrees_DropShadowA).
 * - TSEngineAssets graphics/quest_bubble_active.png (the teal "!", assets/ui/quest_bubble_active.png).
 * - util/StringUtil.as formatTime 177-225.
 * - glitch-GameServerJS quests/quest.js 1012: perc = floor(got base cost / total base cost * 1000) / 1000.
 *
 * The client's style sheet (quest_bubble_msg, quest_bubble_phase_time, quest_bubble_complete) is
 * lost (research/client-sources/README.md 26-35), so the type sizes and teal shades are read from
 * the GlitchAddict video (research/video/frames/PUzIKuL2tPo t0012, t0030): a bold teal line, the
 * second line smaller and lighter.
 */
import { WORLD_FONT_FAMILY } from './world-text.js?v=965e337a';
import { FEATURED_TEXT, featuredWaitMins } from './featured-project.js?v=7f43acf1';
import { repaintOnRestore } from './canvas-restore.js?v=8da7a52e';

export const JOB_INDICATOR_TEXT = Object.freeze({
  available: 'Project available',
  complete: 'complete',
  ofPhase: (n) => `of phase ${n} complete`,
  untilNext: 'until next phase',
  underMinute: 'Less than 1 min',
});

export const JOB_INDICATOR_ICON = 'assets/ui/quest_bubble_active.png';

/** ActionIndicatorView.as 26-30 and the drop shadow. */
export const JOB_INDICATOR_LOOK = Object.freeze({
  padding: 7,
  pointerWidth: 10,
  percentPadding: 2,
  progressColor: 0x055c73,
  progressAlpha: 0.37,
  iconW: 5,
  iconH: 19,
  // Read from the video (the sheet is lost): a bold teal, and a lighter one for the small line.
  textColor: 0x1d7d93,
  subColor: 0x4fa3b6,
  // G656 (ours): the featured project's star, gold with a dark edge so it reads on any sky.
  starColor: 0xffc933,
  starEdge: 0x7a5200,
});

/**
 * The teal "!" of quest_bubble_active.png as a vector, in its 5 x 19 box (iconW x iconH): a bar
 * round at the top, full width for four rows and narrowing to about 2 px at row 11, then the dot
 * in rows 13 to 18. The picture's 1 px white rim under each part falls on the white pill, so it is
 * left out. Returns `g` for chaining.
 */
export const JOB_BANG = Object.freeze({
  color: 0x055c73,
  bar: Object.freeze({ top: 0, shoulder: 4, bottom: 10.8, topW: 5, bottomW: 2.2 }),
  dot: Object.freeze({ x: 2.5, y: 15.6, rx: 2.5, ry: 2.4 }),
});

export function drawJobBang(g) {
  const { color, bar, dot } = JOB_BANG;
  const r = bar.topW / 2;
  const cx = r;
  const half = bar.bottomW / 2;
  g.moveTo(0, r);
  g.arc(cx, r, r, Math.PI, 0);
  g.lineTo(bar.topW, bar.shoulder);
  g.lineTo(cx + half, bar.bottom);
  g.quadraticCurveTo(cx, bar.bottom + 0.6, cx - half, bar.bottom);
  g.lineTo(0, bar.shoulder);
  g.closePath();
  g.fill({ color });
  g.ellipse(dot.x, dot.y, dot.rx, dot.ry);
  g.fill({ color });
  return g;
}

/** flipNext: hold 3 s, fade 0.5 s, and its second tween's half second; one round of both faces is 8 s. */
export const JOB_INDICATOR_FLIP = Object.freeze({ holdMs: 3000, fadeMs: 500, cycleMs: 8000 });

/**
 * StringUtil.formatTime (StringUtil.as 177-225), its defaults: "5 mins 30 secs", "1 hour 2 mins".
 * With displaySec false the seconds go, as the bubble calls it. Past 8 hours (no seconds) only the
 * hours stay and past a day only the days; the source trims those with substr(0, -1), which our
 * delays (at most 3,600 s) never reach.
 */
export function formatTime(sec, displaySec = true, short = false) {
  sec = Math.trunc(Number(sec) || 0);
  let secTxt = `${sec % 60}${!short ? (sec % 60 === 1 ? ' sec' : ' secs') : ' sec'}`;
  const mins = Math.floor(sec / 60) % 60;
  let minTxt = mins > 0 ? `${mins}${!short ? (mins === 1 ? ' min' : ' mins') : ' min'}` : '';
  const hours = Math.floor(sec / 3600) % 24;
  let hourTxt = hours > 0 ? `${hours}${!short ? (hours === 1 ? ' hour' : ' hours') : ' hr'}` : '';
  const days = Math.floor(sec / 86400);
  let dayTxt = days > 0 ? `${days.toLocaleString('en-US')}${days === 1 ? ' day' : ' days'}` : '';
  if (sec % 60 === 0 || !displaySec) secTxt = '';
  if (minTxt && secTxt) minTxt += ' ';
  if (hourTxt && (minTxt || secTxt)) hourTxt += ' ';
  if (dayTxt && (hourTxt || minTxt || secTxt)) dayTxt += ' ';
  if (hours > 8 && !displaySec) {
    minTxt = secTxt = '';
    hourTxt = hourTxt.trimEnd();
  }
  if (days > 1 && !displaySec) {
    hourTxt = minTxt = secTxt = '';
    dayTxt = dayTxt.trimEnd();
  }
  return dayTxt + hourTxt + minTxt + secTxt;
}

/** quest.js 1012: the phase's done share by base cost, to 3 places, rounded down. */
export function jobPerc(reqs) {
  let total = 0;
  let got = 0;
  for (const r of reqs || []) {
    const bc = Number(r.baseCost) || 0;
    total += (Number(r.need) || 0) * bc;
    got += Math.min(Number(r.got) || 0, Number(r.need) || 0) * bc;
  }
  return total ? Math.floor((got / total) * 1000) / 1000 : 0;
}

/** The countdown's seconds: time_until_available, whole seconds (quest.js 1040). */
export function secondsUntil(until, now = Date.now()) {
  return Math.max(0, Math.ceil(((Number(until) || 0) - now) / 1000));
}

/**
 * What the bubble shows for a giver's headline row ({ status, phase, until } from street-jobs.js
 * jobStatus), the job's phase count and the phase's perc, or null for no bubble:
 * - done / built: gone (JobManager.as 127-138);
 * - cooldown (a street just built, the next build not yet offered): no status at all, as
 *   jobs_get_available skips it (locations/inc_jobs.js 463-467), so no bubble; with `resting`
 *   (ours, Austin 2026-11-19: the Street Spirit's) "Opens in 12 min", the Featured line's words
 *   and minutes (js/featured-project.js), not clickable, then "Project available" when it ends;
 * - delayed: the countdown, not clickable;
 * - otherwise "Project available", or the phase's percent flipping with it.
 * Returns { kind, main: [line] | [big, small], alt, percent, clickable, featured, key }.
 * `featured` (G656, ours: Glitch had no featured project) puts a small star on the bubble of the
 * world's featured street project (js/featured-project.js).
 */
export function jobIndicatorView(head, { phases = 1, perc = 0, now = Date.now(), featured = false, resting = false } = {}) {
  if (!head) return null;
  const st = head.status;
  if (st === 'done' || st === 'built' || (st === 'cooldown' && !resting)) return null;
  const T = JOB_INDICATOR_TEXT;
  let view;
  if (st === 'cooldown') {
    const mins = featuredWaitMins({ readyAt: Number(head.until) || 0 }, now);
    view = mins
      ? { kind: 'resting', main: [FEATURED_TEXT.waiting(mins)], alt: '', percent: 0, clickable: false }
      : { kind: 'available', main: [T.available], alt: '', percent: 0, clickable: true };
  } else if (st === 'delayed') {
    const sec = secondsUntil(head.until, now);
    if (sec <= 0) view = { kind: 'available', main: [T.available], alt: '', percent: 0, clickable: true };
    else {
      const left = sec < 60 ? T.underMinute : formatTime(sec, false);
      view = { kind: 'countdown', main: [left, T.untilNext], alt: '', percent: 0, clickable: false };
    }
  } else if (perc > 0) {
    const n = Math.max(1, (Number(head.phase) || 0) + 1);
    view = {
      kind: 'progress',
      main: [`${(perc * 100).toFixed(1)}%`, phases > 1 ? T.ofPhase(n) : T.complete],
      alt: T.available,
      percent: Math.min(1, Math.max(0, perc)),
      clickable: true,
    };
  } else {
    view = { kind: 'available', main: [T.available], alt: '', percent: 0, clickable: true };
  }
  view.featured = Boolean(featured);
  view.key = `${view.kind}|${view.main.join('|')}|${view.alt}|${view.percent}|${view.featured ? 'f' : ''}`;
  return view;
}

/** flipNext's faces: the alt face's alpha at a time since the flipping began (0 main, 1 alt). */
export function flipAlpha(ms) {
  const { holdMs, fadeMs, cycleMs } = JOB_INDICATOR_FLIP;
  const t = ((ms % cycleMs) + cycleMs) % cycleMs;
  const half = cycleMs / 2;
  if (t < holdMs) return 0;
  if (t < holdMs + fadeMs) return (t - holdMs) / fadeMs;
  if (t < half + holdMs) return 1;
  if (t < half + holdMs + fadeMs) return 1 - (t - half - holdMs) / fadeMs;
  return 0;
}

/**
 * Report #231: where the bubble's pointer tip goes so the bubble shows. Glitch hung it
 * over the giver's head (ActionIndicatorView.as worldDisposableSpriteChangeHandler 199-202), and its
 * view showed the room over a spirit; here a short window with the top bar over the world can leave
 * it above the view, reachable only by jumping. Like the client's chat bubbles (ChatBubble.as
 * keepInBounds 106-117, pushed down over their speaker), it comes down until its top clears the top
 * bar, over the giver's head, never lower than the giver's feet. A giver wholly above the view keeps
 * its bubble with it, out of sight (as keepInBounds left a speaker far out of view).
 * All world px: `tip` the wanted tip, `height` from the bubble's top to its tip, `viewTop` the first
 * row clear of the top bar, `feet` the giver's feet.
 */
export function jobIndicatorTip({ tip, height, viewTop, feet }) {
  const lowest = viewTop + height;
  if (tip >= lowest) return tip;
  if (feet <= viewTop) return tip;
  return Math.min(lowest, feet);
}

/** How much finer than a world px the "!" is painted (the street signs' text bakes at 8x too). */
export const JOB_BANG_RESOLUTION = 8;
const bangTextures = new WeakMap();

/**
 * #1013: the "!" as one canvas texture, painted once for every bubble (pure but for
 * the canvas). It was a Graphics baked with cacheAsTexture({ resolution: 8 }) and rebuilt on every
 * percent change, and the frame Pixi baked it in drew the avatar and the texts near it ~183 px too
 * high: once per work unit. A canvas is painted smooth by the browser and kept in memory, so it is
 * uploaded again after a lost WebGL context. Null where there is no canvas (the bubble then takes
 * the quest_bubble_active.png picture).
 */
export function jobBangTexture(PIXI, doc = globalThis.document) {
  if (!PIXI?.Texture || !PIXI.CanvasSource || typeof doc?.createElement !== 'function') return null;
  if (bangTextures.has(PIXI)) return bangTextures.get(PIXI);
  const L = JOB_INDICATOR_LOOK;
  const k = JOB_BANG_RESOLUTION;
  const canvas = doc.createElement('canvas');
  canvas.width = L.iconW * k;
  canvas.height = L.iconH * k;
  if (!canvas.getContext?.('2d')) return null;
  const draw = (c) => {
    // A restored canvas is blank and its context fresh (no scale yet), as a new one.
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    ctx.beginPath();
    // drawJobBang's calls in canvas words: a Pixi ellipse is centre and radii, a fill ends the shape.
    drawJobBang({
      moveTo: (x, y) => ctx.moveTo(x, y),
      lineTo: (x, y) => ctx.lineTo(x, y),
      arc: (x, y, r, a0, a1) => ctx.arc(x, y, r, a0, a1),
      quadraticCurveTo: (cx, cy, x, y) => ctx.quadraticCurveTo(cx, cy, x, y),
      closePath: () => ctx.closePath(),
      ellipse: (x, y, rx, ry) => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2),
      fill: ({ color }) => {
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.fill();
        ctx.beginPath();
      },
    });
  };
  draw(canvas);
  const tex = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas, resolution: k, scaleMode: 'linear', autoGarbageCollect: true }) });
  // #1216: a GPU reset blanks the canvas; painted again and uploaded when it comes back.
  repaintOnRestore(canvas, draw, tex.source);
  tex.label = 'job-bang';
  bangTextures.set(PIXI, tex);
  return tex;
}

/**
 * The bubble as a PIXI container, its pointer's tip at (0, 0): place it over the giver's head.
 * `onClick` runs on a click while the view is clickable; the press is kept from the street below
 * (the canvas's own pointerdown would open whatever stands behind it).
 * Returns { root, update(view, now), destroy() }.
 */
export function createJobIndicator(PIXI, { onClick, textureFor } = {}) {
  const L = JOB_INDICATOR_LOOK;
  const root = new PIXI.Container();
  root.label = 'job-indicator';
  // A project board's bubble sits inside the board's sprite: the board's hover rim leaves it be (rimArtParts).
  root.noRim = true;
  root.zIndex = 38;
  root.eventMode = 'static';
  root.cursor = 'pointer';
  const shadow = new PIXI.Graphics();
  const pill = new PIXI.Graphics();
  const fill = new PIXI.Graphics();
  const fillMask = new PIXI.Graphics();
  fill.mask = fillMask;
  const main = new PIXI.Container();
  const alt = new PIXI.Container();
  // G656: the featured project's star, on the pill's left end.
  const star = new PIXI.Graphics();
  star.label = 'job-indicator-featured';
  root.addChild(shadow, pill, fillMask, fill, main, alt, star);
  // The "!" is drawn as a shape, not the 5x19 picture: the street is scaled by zoom and the
  // screen's pixel ratio, and the picture stretched blurry (Austin 2026-11-22). Same outline and teal.
  // #1013: painted once into one shared canvas texture (jobBangTexture), never baked while playing.
  const bangTex = jobBangTexture(PIXI);
  const iconTex = bangTex || (textureFor ? textureFor(JOB_INDICATOR_ICON) : null);
  const icon = (into) => {
    if (!iconTex) return null;
    const s = new PIXI.Sprite(iconTex);
    s.width = L.iconW;
    s.height = L.iconH;
    into.addChild(s);
    return s;
  };
  const font = WORLD_FONT_FAMILY;
  // Fixed line heights: the pill's height must not wait on the web font's metrics.
  const style = (size, color, weight = '800') => ({ fontFamily: font, fontSize: size, fontWeight: weight, fill: color, lineHeight: size + 2 });
  let view = null;
  let flipStart = 0;

  function face(into, lines) {
    into.removeChildren().forEach((c) => c.destroy());
    const ic = icon(into);
    const texts = lines.length > 1
      ? [new PIXI.Text({ text: lines[0], style: style(13, L.textColor) }), new PIXI.Text({ text: lines[1], style: style(10, L.subColor, '700') })]
      : [new PIXI.Text({ text: lines[0], style: style(13, L.textColor) })];
    let h = 0;
    let w = 0;
    for (const t of texts) {
      t.y = h;
      h += t.style.lineHeight;
      w = Math.max(w, t.width);
      into.addChild(t);
    }
    return { ic, texts, w, h };
  }

  function draw(v, now) {
    view = v;
    flipStart = now;
    const a = face(main, v.main);
    const b = v.alt ? face(alt, [v.alt]) : (alt.removeChildren().forEach((c) => c.destroy()), null);
    const iconH = L.iconH;
    const textH = Math.max(a.h, b?.h || 0);
    const h = Math.max(iconH, Math.round(textH)) + L.padding * 2 - 1;
    const textX = L.padding * 2 + L.iconW + L.padding;
    const w = Math.round(Math.max(textX + a.w + L.padding * 2, b ? textX + b.w + L.padding * 2 : 0));
    const top = -(h + L.pointerWidth / 2);
    const left = -w / 2;
    const pillPath = (g, dy) => {
      g.roundRect(left, top + dy, w, h, h / 2);
      g.poly([-L.pointerWidth / 2, top + h + dy - 0.5, 0, top + h + L.pointerWidth / 2 + dy, L.pointerWidth / 2, top + h + dy - 0.5]);
    };
    shadow.clear();
    pillPath(shadow, 2);
    shadow.fill({ color: 0x000000, alpha: 0.35 });
    pill.clear();
    pillPath(pill, 0);
    pill.fill({ color: 0xffffff, alpha: 1 });
    // drawPerc: the fill, masked to the pill's inside (2 px in).
    const ih = h - L.percentPadding * 2;
    const iw = w - L.percentPadding * 2;
    fillMask.clear();
    fillMask.roundRect(left + L.percentPadding, top + L.percentPadding, iw, ih, ih / 2).fill({ color: 0xffffff });
    fill.clear();
    if (v.percent > 0) {
      fill.rect(left + L.percentPadding, top + L.percentPadding, iw * v.percent, ih).fill({ color: L.progressColor, alpha: L.progressAlpha });
    }
    for (const [f, m] of [[main, a], [alt, b]]) {
      if (!m) continue;
      // Centred on the pill, as draw() centres alt_holder; the icon leads the text.
      const fw = L.padding * 2 + L.iconW + L.padding + m.w;
      const fx = f === main ? left : -Math.round((fw + L.padding * 2) / 2);
      if (m.ic) {
        m.ic.x = fx + L.padding * 2;
        m.ic.y = top + Math.round((h - L.iconH) / 2);
      }
      for (const t of m.texts) {
        t.x = fx + textX;
        t.y += top + Math.round((h - m.h) / 2);
      }
    }
    star.clear();
    star.visible = Boolean(v.featured);
    if (v.featured) {
      const pts = [];
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 ? 3.4 : 8;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(left + 3 + r * Math.cos(a), top + 1 + r * Math.sin(a));
      }
      star.poly(pts).fill({ color: L.starColor }).stroke({ color: L.starEdge, width: 1.2 });
    }
    alt.alpha = 0;
    main.alpha = 1;
    root.hitArea = new PIXI.Rectangle(left, top, w, h + L.pointerWidth / 2);
    root.cursor = v.clickable ? 'pointer' : 'default';
  }

  root.on('pointerdown', (e) => {
    // The canvas's own pointerdown (game.js) would pick the tree or rock behind the bubble.
    e.nativeEvent?.stopImmediatePropagation?.();
  });
  root.on('pointertap', () => {
    if (view?.clickable && typeof onClick === 'function') onClick();
  });

  return {
    root,
    update(v, now = Date.now()) {
      if (!v) {
        root.visible = false;
        view = null;
        return;
      }
      root.visible = true;
      if (!view || view.key !== v.key) {
        const flipping = view?.alt && v.alt;
        const keep = flipStart;
        draw(v, now);
        if (flipping) flipStart = keep;
      }
      if (view.alt) {
        const k = flipAlpha(now - flipStart);
        alt.alpha = k;
        main.alpha = 1 - k;
      }
    },
    get view() {
      return view;
    },
    destroy() {
      if (!root.destroyed) root.destroy({ children: true });
    },
  };
}
