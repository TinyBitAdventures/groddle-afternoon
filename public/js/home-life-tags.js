/**
 * I1404: the small tag over each thing in your yard while you Cultivate (glitch-client
 * view/CultLifespanIndicator.as): its name, a bar and "17% lifespan remaining", the bar red once a fifth
 * or less is left. A Patch with a tree on it says "Lifespan: 1 tree" (190-194); a thing with no lifespan
 * (the Tower, CultManager.as shouldShowCLIForStack) shows its name alone.
 *
 * Ours: the worn out ones keep the Restore project's progress they already showed here; where tags would
 * lie over each other, and on a phone, a tag shrinks to its number (layoutLifeTags), so a full yard never
 * becomes a wall of tags. What is picked, then what is nearly worn out, gets its whole tag first.
 *
 * PURE but for drawLifeTags, which draws what the first two say.
 */
import { makeWorldLabel, markWorldLabel, worldTextStyle } from './world-text.js?v=965e337a';

/** CultLifespanIndicator.as 22-27 and 31-32. */
export const LIFE_TAG = Object.freeze({ width: 138, height: 55, nameOnly: 24, pad: 9, barH: 15, lowAt: 0.2, top: 240 });

/** The tag's short form: the number alone. */
const PILL = Object.freeze({ h: 20, pad: 7, charW: 7.2 });

/** The bar's two colours and the two it turns to (cult_lifespan_bar, CultLifespanIndicator.as 79-82). */
const COLORS = Object.freeze({
  modern: Object.freeze({ bg: 0xfff8ec, bgAlpha: 0.96, edge: 0xd9c9a8, text: 0x3b2f24, low: 0xa33222, track: 0xe2d8c2 }),
  classic: Object.freeze({ bg: 0x16191a, bgAlpha: 0.72, edge: null, text: 0xffffff, low: 0xffb3a6, track: 0x4a4d4e }),
});
const BAR = Object.freeze({ life: 0x2c92ad, low: 0xbf3f2c, restore: 0xe8b23d });

/** The percent as the original wrote it: rounded up, so the last use still reads 1%. */
export function lifePercent(left) {
  return Math.ceil(Math.max(0, Math.min(1, Number(left) || 0)) * 100 - 1e-9);
}

/**
 * What one tag says. `left`: 0 to 1, or null for a thing with no lifespan; `tree`: a Patch with a tree on it;
 * `depleted`: worn out, with `restored` 0 to 1 of its project done.
 * @returns {{ name: string, line: string, short: string, bar: number|null, tone: 'life'|'low'|'restore' }}
 */
export function lifeTagText({ name, left = null, tree = false, depleted = false, restored = 0 } = {}) {
  if (depleted) {
    const done = Math.floor(Math.max(0, Math.min(1, Number(restored) || 0)) * 100 + 1e-9);
    const line = done > 0 ? `${done}% restored` : 'Worn out';
    return { name, line, short: line, bar: done / 100, tone: 'restore' };
  }
  if (left == null) return { name, line: '', short: '', bar: null, tone: 'life' };
  const tone = left <= LIFE_TAG.lowAt ? 'low' : 'life';
  const n = lifePercent(left);
  return { name, line: tree ? 'Lifespan: 1 tree' : `${n}% lifespan remaining`, short: `${n}%`, bar: Math.max(0, Math.min(1, left)), tone };
}

const fullH = (t) => (t.line ? LIFE_TAG.height : LIFE_TAG.nameOnly);
const box = (x, bottom, w, h) => ({ x: x - w / 2, y: bottom - h, w, h });
const over = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/**
 * Where each tag goes and whether it is whole or its number alone, none over another.
 * `tags`: [{ x, bottom, short, line, tone, selected }], world px; `scale`: how much larger than the original
 * they are drawn; `small`: numbers only. Returns the same order, each { mode: 'full'|'short'|'none', x, y, w, h }.
 */
export function layoutLifeTags(tags, { scale = 1, small = false, gap = 4 } = {}) {
  const rows = tags.map((t, i) => {
    const shortW = (t.short.length * PILL.charW + PILL.pad * 2) * scale;
    const short = t.short ? { mode: 'short', ...box(t.x, t.bottom, shortW, PILL.h * scale) } : { mode: 'none', ...box(t.x, t.bottom, 0, 0) };
    return { i, t, at: short };
  });
  const clear = (r, rect) => rows.every((o) => o === r || o.at.mode === 'none' || !over(rect, o.at, gap));
  // Two numbers in one place (a bed in front of another): the later one steps up over the first.
  for (const r of rows) {
    for (let n = 0; n < 6 && r.at.mode === 'short' && !rows.slice(0, r.i).every((o) => o.at.mode === 'none' || !over(r.at, o.at, gap)); n += 1) {
      r.at = { ...r.at, y: r.at.y - (PILL.h * scale + gap) };
    }
  }
  if (!small) {
    const rank = (r) => (r.t.selected ? 0 : r.t.tone === 'low' ? 1 : 2);
    for (const r of [...rows].sort((a, b) => rank(a) - rank(b) || a.t.x - b.t.x)) {
      // What is picked or nearly worn out may stand one row up, over its neighbours' numbers.
      for (const up of rank(r) < 2 ? [0, PILL.h * scale + gap] : [0]) {
        const full = { mode: 'full', ...box(r.t.x, r.t.bottom - up, LIFE_TAG.width * scale, fullH(r.t) * scale) };
        if (!clear(r, full)) continue;
        r.at = full;
        break;
      }
    }
  }
  return rows.map((r) => r.at);
}

/** The tags, drawn in one container (a world label: a Snap leaves it out). `tags` as lifeTagText + { x, bottom, selected }; `resolution`: the words' own, for a zoomed view. */
export function drawLifeTags(PIXI, tags, { scale = 1, small = false, classic = false, resolution = 2 } = {}) {
  const root = markWorldLabel(new PIXI.Container());
  root.eventMode = 'none';
  const c = classic ? COLORS.classic : COLORS.modern;
  const words = (text, size, weight, fill, y, w) => {
    const t = makeWorldLabel(PIXI, { text, style: worldTextStyle({ fontSize: size * scale, fontWeight: weight, fill }), resolution });
    t.anchor.set(0.5, 0.5);
    const most = (w - 8 * scale) / Math.max(1, t.width);
    if (most < 1) t.scale.set(most);
    t.position.set(w / 2, y);
    return t;
  };
  layoutLifeTags(tags, { scale, small }).forEach((at, i) => {
    if (at.mode === 'none') return;
    const t = tags[i];
    const tag = new PIXI.Container();
    tag.position.set(at.x, at.y);
    const g = new PIXI.Graphics();
    const r = (classic ? 4 : at.mode === 'short' ? 10 : 8) * scale;
    g.roundRect(0, 0, at.w, at.h, r).fill({ color: c.bg, alpha: c.bgAlpha });
    if (c.edge != null) g.roundRect(0, 0, at.w, at.h, r).stroke({ width: 1.5 * scale, color: t.tone === 'low' ? BAR.low : c.edge, alpha: 1 });
    tag.addChild(g);
    const fill = t.tone === 'low' ? c.low : c.text;
    if (at.mode === 'short') {
      tag.addChild(words(t.short, 12, '800', fill, at.h / 2, at.w));
    } else {
      tag.addChild(words(t.name, 13, '800', c.text, (t.line ? 12 : LIFE_TAG.nameOnly / 2) * scale, at.w));
      if (t.line) {
        const bw = at.w - LIFE_TAG.pad * 2 * scale;
        const bh = 8 * scale;
        g.roundRect(LIFE_TAG.pad * scale, 23 * scale, bw, bh, bh / 2).fill(c.track);
        if (t.bar > 0) g.roundRect(LIFE_TAG.pad * scale, 23 * scale, Math.max(bh, bw * t.bar), bh, bh / 2).fill(BAR[t.tone]);
        tag.addChild(words(t.line, 11.5, t.tone === 'low' ? '800' : '600', fill, 43 * scale, at.w));
      }
    }
    root.addChild(tag);
  });
  return root;
}
