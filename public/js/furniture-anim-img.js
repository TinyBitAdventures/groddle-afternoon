/**
 * Animated furniture styles (idea I394, #1060) on a page: the style picker's preview, a cabinet's
 * window and the encyclopedia's style cards. A canvas the picture's size takes the <img>'s place
 * while the loop plays: the still drawn, the band cut out and the frame drawn there, on the one clock
 * (js/furniture-anim-core.js animFrameAt), only while it is on screen and the tab is shown. Reduced
 * motion and lite graphics leave the <img> alone. Nothing but the atlas loads, when the img has.
 */

import { BASE_ANIM_ID, animCell, animFrameAt, animSheetUrl, furnitureAnim, furnitureAnimAllowed } from './furniture-anim-core.js?v=45e692ad';


const imgs = new Set();
let imgTimer = 0;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`could not load ${url}`));
    im.src = url;
  });
}

/**
 * Play a style's loop on an <img> showing its still: a canvas the img's size takes its place while
 * it plays (and gives it back under reduced motion, or when the img leaves the page). `base` is the
 * path the atlas URLs are relative to ('' in the game, '../../' on a built page).
 */
export function animateStyleImg(img, classTsid, upgradeId, { base = '' } = {}) {
  const row = furnitureAnim(classTsid, upgradeId);
  if (!row || !img || !globalThis.document || !furnitureAnimAllowed()) return null;
  const doc = img.ownerDocument || globalThis.document;
  const dpr = globalThis.devicePixelRatio || 1;
  const a = { img, row, canvas: null, sheet: null, frame: -1, visible: true, ob: null };
  const start = async () => {
    try {
      if (!img.complete || !img.naturalWidth) await new Promise((r) => img.addEventListener('load', r, { once: true }));
      a.sheet = await loadImage(base + animSheetUrl(row, dpr));
    } catch {
      return;
    }
    if (!img.isConnected || !furnitureAnimAllowed()) return;
    const w = img.clientWidth || img.width;
    const h = img.clientHeight || img.height;
    if (!w || !h) return;
    const c = doc.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    c.className = img.className;
    c.dataset.furnitureAnim = `${classTsid}/${upgradeId || BASE_ANIM_ID}`;
    c.setAttribute('aria-hidden', 'true');
    img.style.display = 'none';
    img.after(c);
    a.canvas = c;
    a.k = c.width / row.still[0];
    a.ky = c.height / row.still[1];
    if (globalThis.IntersectionObserver) {
      a.ob = new IntersectionObserver((rows) => { a.visible = rows.some((r) => r.isIntersecting); });
      a.ob.observe(c);
    }
    imgs.add(a);
    if (!imgTimer) imgTimer = globalThis.requestAnimationFrame?.(tickImgs) || 0;
  };
  start();
  return a;
}

function stopImg(a) {
  imgs.delete(a);
  a.ob?.disconnect?.();
  if (a.canvas?.isConnected) a.canvas.remove();
  if (a.img) a.img.style.display = '';
  a.sheet = null;
}

function tickImgs(now) {
  imgTimer = 0;
  const allowed = furnitureAnimAllowed();
  for (const a of [...imgs]) {
    if (!a.img.isConnected && !a.canvas.isConnected) {
      stopImg(a);
      continue;
    }
    if (!allowed) {
      stopImg(a);
      continue;
    }
    if (globalThis.document?.hidden || !a.visible) continue;
    const i = animFrameAt(a.row, now);
    if (i === a.frame) continue;
    a.frame = i;
    const ctx = a.canvas.getContext('2d');
    const { row } = a;
    const sk = a.sheet.naturalWidth / (row.cols * row.band[2]);
    const cell = animCell(row, i);
    ctx.clearRect(0, 0, a.canvas.width, a.canvas.height);
    ctx.drawImage(a.img, 0, 0, a.canvas.width, a.canvas.height);
    const [bx, by, bw, bh] = row.band;
    ctx.clearRect(bx * a.k, by * a.ky, bw * a.k, bh * a.ky);
    ctx.drawImage(a.sheet, cell.x * sk, cell.y * sk, cell.w * sk, cell.h * sk, bx * a.k, by * a.ky, bw * a.k, bh * a.ky);
  }
  if (imgs.size) imgTimer = globalThis.requestAnimationFrame?.(tickImgs) || 0;
}

/**
 * Every <img data-furn-anim="<class>/<id>"> under `root` (the encyclopedia's style cards); `base` is
 * the path from the page to the site root.
 */
export function animateStyleImgs(root = globalThis.document, base = '') {
  for (const img of root?.querySelectorAll?.('img[data-furn-anim]') || []) {
    const [cls, id] = String(img.dataset.furnAnim).split('/');
    animateStyleImg(img, cls, id, { base });
  }
}
