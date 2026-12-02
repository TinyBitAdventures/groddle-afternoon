/**
 * Sharp pictures in the game's own UI (Austin 2026-12-01, the start card at 2x: "The Feat icon is blurry.").
 * The website pages have tests/page-art-sharp.test.js; this is the same check for the game: every picture
 * the page shows (an <img>, or a CSS background on an element or its ::before / ::after) is measured in the
 * browser, drawn size against the pixels of the file the browser picked, and judged against the sharpest
 * file the game ships for it: an @3x sibling of a 1x .webp/.png, its page-art render, or a vector .svg twin.
 *
 *   picturesOnPage(page, rootSelector) -> [{ where, url, natural, drawn, dpr }]: `drawn` css px painted
 *                                         from a file `natural` px wide, on a `dpr` screen
 *   judgePictures(list, publicDir)     -> the pictures drawn more than SHARP_SLACK (1.25) device px a file
 *                                         px, each with `best` (the sharpest file the game has) and
 *                                         `sharper` (true when that is a different, sharper file)
 *
 * A picture that only has its 1x file is still counted when the screen enlarges it (a 16 px arrow at 16
 * css px on a 2x screen is 2x): the test names those that have no sharper source, so a new one is seen.
 * Used by tests/ui-art-sharp.test.js.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from '../image-size.mjs';

export const SHARP_SLACK = 1.25;

/**
 * Runs in the page: every shown picture under `rootSelector` with its drawn css width, the natural width
 * of the file the browser picked (currentSrc for an <img>; the image-set entry for the screen's density),
 * and the screen's pixel ratio. Pictures under 6 css px are left out (rules and dots).
 */
export async function picturesOnPage(page, rootSelector = 'body') {
  return page.evaluate(async (rootSelector) => {
    const dpr = window.devicePixelRatio || 1;
    const out = [];
    const natural = new Map();
    const loadSize = (url) => {
      if (!natural.has(url)) {
        natural.set(url, new Promise((done) => {
          const im = new Image();
          im.onload = () => done({ w: im.naturalWidth, h: im.naturalHeight });
          im.onerror = () => done(null);
          im.src = url;
        }));
      }
      return natural.get(url);
    };
    const shown = (el) => {
      if (!el.getClientRects().length) return false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
      }
      const r = el.getBoundingClientRect();
      return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    };
    const name = (el) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
      const up = el.parentElement?.closest('[id]');
      return `${up ? `#${up.id} ` : ''}${el.tagName.toLowerCase()}${id}${cls}`;
    };
    const roots = [...document.querySelectorAll(rootSelector)];
    const els = new Set();
    for (const r of roots) {
      els.add(r);
      for (const el of r.querySelectorAll('*')) els.add(el);
    }
    // The urls of one background-image value, with the density each is for (image-set) or 1.
    const urlsOf = (value) => {
      const list = [];
      for (const m of value.matchAll(/url\("([^"]+)"\)\s*(?:(\d+(?:\.\d+)?)x)?/g)) list.push({ url: m[1], x: Number(m[2] || 1) });
      return list;
    };
    for (const el of els) {
      if (!shown(el)) continue;
      if (el.tagName === 'IMG') {
        const url = el.currentSrc || el.src;
        if (!url || url.startsWith('data:')) continue;
        if (!el.complete || !el.naturalWidth) continue;
        const cs = getComputedStyle(el);
        const bw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const bh = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        if (bw < 6 || bh < 6) continue;
        // naturalWidth is the file's width over its srcset density: measure the file itself.
        const file = await loadSize(url);
        if (!file || !file.w) continue;
        const k = file.w / el.naturalWidth;
        const nw = el.naturalWidth;
        const nh = el.naturalHeight;
        const fit = cs.objectFit;
        let s = bw / nw;
        if (fit === 'contain') s = Math.min(bw / nw, bh / nh);
        else if (fit === 'cover') s = Math.max(bw / nw, bh / nh);
        else if (fit === 'none') s = 1;
        else if (fit === 'scale-down') s = Math.min(1, bw / nw, bh / nh);
        // object-view-box shows part of the picture enlarged to the box (the skill card art).
        const box = cs.objectViewBox && cs.objectViewBox !== 'none' ? /inset\(([^)]+)\)/.exec(cs.objectViewBox) : null;
        if (box) {
          // inset(top right bottom left), with CSS's shorthand for fewer values.
          const v = box[1].split(/\s+/).map(parseFloat);
          const [t, r = t, b = t, l = r] = v;
          const vw = nw - l - r;
          const vh = nh - t - b;
          s = fit === 'cover' ? Math.max(bw / vw, bh / vh) : Math.min(bw / vw, bh / vh);
        }
        out.push({ where: name(el), url, natural: file.w, drawn: nw * s, dpr, kind: 'img', density: +k.toFixed(2) });
        continue;
      }
      for (const pseudo of ['', '::before', '::after']) {
        const cs = getComputedStyle(el, pseudo || null);
        if (pseudo && (cs.content === 'none' || cs.content === 'normal')) continue;
        const bg = cs.backgroundImage;
        if (!bg || bg === 'none' || !bg.includes('url(')) continue;
        const cands = urlsOf(bg).filter((c) => !c.url.startsWith('data:'));
        if (!cands.length) continue;
        // The browser takes the image-set entry for the screen's density, else the densest.
        const sorted = [...cands].sort((a, b) => a.x - b.x);
        const pick = sorted.find((c) => c.x >= dpr) || sorted[sorted.length - 1];
        const size = await loadSize(pick.url);
        if (!size || !size.w) continue;
        // The box the background paints: the element's, or the pseudo element's own width and height.
        let bw;
        let bh;
        if (pseudo) {
          bw = parseFloat(cs.width);
          bh = parseFloat(cs.height);
        } else {
          bw = el.clientWidth;
          bh = el.clientHeight;
        }
        if (!(bw >= 6 && bh >= 6)) continue;
        const iw = size.w / pick.x; // css size of the picture at its density
        const ih = size.h / pick.x;
        const bs = cs.backgroundSize.split(',')[0].trim();
        let dw = iw;
        if (bs === 'contain') dw = iw * Math.min(bw / iw, bh / ih);
        else if (bs === 'cover') dw = iw * Math.max(bw / iw, bh / ih);
        else if (bs !== 'auto' && bs !== 'auto auto') {
          const [a, b = 'auto'] = bs.split(/\s+/);
          const len = (v, full) => (v.endsWith('%') ? (parseFloat(v) / 100) * full : parseFloat(v));
          if (a !== 'auto') dw = len(a, bw);
          else if (b !== 'auto') dw = iw * (len(b, bh) / ih);
        }
        // A sprite sheet's frame is drawn at the sheet's scale: the scale is what counts.
        out.push({ where: name(el) + pseudo, url: pick.url, natural: size.w, drawn: dw, dpr, kind: 'bg' });
      }
    }
    return out;
  }, rootSelector);
}

/** The public path of a page url ('/assets/x.webp?v=1' -> 'assets/x.webp'). */
export function publicPath(url) {
  let p = url;
  try {
    p = new URL(url, 'http://x/').pathname;
  } catch { /* a bare path */ }
  return decodeURIComponent(p.replace(/^\/+/, ''));
}

/**
 * The sharpest file the game ships for a picture, in px of width: Infinity for an .svg (or a raster
 * with an .svg twin beside it), else the widest of the file, its @3x sibling and its page-art render
 * (assets/page-art/<path under assets/>@<k>x.webp, js/sharp-art.js; lane disc1202b).
 */
export function sharpestWidth(rel, natural, publicDir) {
  if (/\.svg$/i.test(rel)) return { width: Infinity, file: rel };
  const page = /^assets\/page-art\/(.+)@\d+x\.webp$/.exec(rel);
  const one = page ? `assets/${page[1]}.webp` : rel.replace(/@\d+x(\.\w+)$/, '$1');
  const twin = one.replace(/\.(webp|png|jpe?g|gif)$/i, '.svg');
  if (twin !== one && existsSync(join(publicDir, twin))) return { width: Infinity, file: twin };
  let width = natural;
  let file = rel;
  for (let k = 9; k >= 2; k -= 1) {
    if (!/^assets\/[^@]+\.webp$/.test(one)) break;
    const art = `assets/page-art/${one.slice('assets/'.length, -'.webp'.length)}@${k}x.webp`;
    const abs = join(publicDir, art);
    if (existsSync(abs)) {
      const s = imageSize(abs);
      if (s && s.w > width) {
        width = s.w;
        file = art;
      }
      break;
    }
  }
  for (const k of [3, 2]) {
    const dense = one.replace(/\.(webp|png)$/i, `@${k}x.$1`);
    const abs = join(publicDir, dense);
    if (dense !== one && existsSync(abs)) {
      const s = imageSize(abs);
      // The widest density file beside the 1x.
      if (s && s.w > width) {
        width = s.w;
        file = dense;
      }
    }
  }
  return { width, file };
}

/**
 * Each picture's numbers: `drawn` css px from `natural` file px on a `dpr` screen, so the screen paints
 * drawn * dpr device px from the file. `over` is device px per file px (1 = pixel for pixel); `best` is the
 * sharpest file the game has for it, and `sharper` says the game has a sharper file than the one drawn.
 */
export function rate(row, publicDir) {
  const rel = publicPath(row.url);
  const best = sharpestWidth(rel, row.natural, publicDir);
  const vector = /\.svg$/i.test(rel);
  const over = vector ? 0 : (row.drawn * row.dpr) / row.natural;
  return { ...row, file: rel, best: best.file, over: +over.toFixed(2), sharper: !vector && best.file !== rel && best.width > row.natural };
}

/**
 * The pictures drawn more than SHARP_SLACK times bigger than their file: `sharper` ones can be drawn from
 * a sharper file the game already has; the rest have no sharper source.
 */
export function judgePictures(list, publicDir) {
  const seen = new Set();
  const bad = [];
  for (const row of list.map((r) => rate(r, publicDir))) {
    if (row.over <= SHARP_SLACK) continue;
    const key = `${row.where} ${row.file}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bad.push(row);
  }
  return bad;
}
