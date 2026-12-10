/**
 * #1060: an item page's animation preview (tools/catalog/anim-preview.mjs writes the figure) and its
 * style cards (tools/catalog/styles.mjs). Nothing loads until it is in view:
 *
 *  - figure.cat-anim[data-anim]: the sprite strip on a canvas at Glitch's fps. A band preview draws its
 *    still, cuts the band that moves and draws the band's frame there (js/furniture-anim-img.js's way);
 *    a packed preview draws each frame of the strip in its cell. Under reduced motion it draws the still
 *    (a packed strip: its first drawn frame) and loads no frames; it plays only while on screen and the
 *    tab is shown. Its frames come at no more than the screen's density, and at 2x at most on a phone
 *    (a coarse pointer or a narrow screen), so a 3x phone loads the 2x sheets. On a phone at most
 *    PHONE_PLAYING previews play at once, the ones nearest the middle of the screen; the rest show
 *    their still, and a band preview loads its frames only when it is one of them.
 *  - img[data-furn-anim]: an animated style card plays its loop (js/furniture-anim-img.js, which keeps
 *    the still under reduced motion).
 *  - img[data-lit]: a lamp style's card shows it lit, as it stands in a room (js/lamp-lit.js), once
 *    it is in view.
 */
import { animateStyleImgs } from '../../js/furniture-anim-img.js?v=cf9b75cf';

const ROOT = '../../../';
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const reduced = () => Boolean(reduce?.matches);
const live = new Set();
let timer = 0;
/** A phone: a coarse pointer or a narrow screen. */
const phoneQuery = globalThis.matchMedia?.('(pointer: coarse), (max-width: 600px)');
const phone = () => Boolean(phoneQuery?.matches);
/** How many previews play at once on a phone. */
const PHONE_PLAYING = 4;
/** A preview showing its still (a.frame), not a frame of its loop. */
const STILL = -2;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`could not load ${url}`));
    im.src = url;
  });
}

/** When `el` first comes near the screen, run `fn` (at once without IntersectionObserver). */
function whenSeen(el, fn) {
  if (!globalThis.IntersectionObserver) { fn(); return; }
  const ob = new IntersectionObserver((rows) => {
    if (!rows.some((r) => r.isIntersecting)) return;
    ob.disconnect();
    fn();
  }, { rootMargin: '200px' });
  ob.observe(el);
}

/** The band atlas for this many device px per 1x px: the nearest density that exists (furniture-anim-core.js animSheetUrl). */
function sheetFor(sheets, k, { dpr = globalThis.devicePixelRatio || 1, onPhone = phone() } = {}) {
  const screen = Math.max(1, Math.ceil(dpr - 0.01));
  const want = Math.min(onPhone ? Math.min(2, screen) : screen, k > 2.5 ? 3 : k > 1.5 ? 2 : 1);
  for (let n = want; n >= 1; n -= 1) if (sheets[n - 1]) return sheets[n - 1];
  return null;
}

function draw(a, i) {
  const { cfg, ctx, canvas } = a;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (cfg.k === 'band') {
    const kx = canvas.width / cfg.still[0];
    const ky = canvas.height / cfg.still[1];
    ctx.drawImage(a.still, 0, 0, canvas.width, canvas.height);
    if (!a.sheet || i < 0) return;
    const [bx, by, bw, bh] = cfg.band;
    const c = cfg.seq[i] ?? 0;
    const sk = a.sheet.naturalWidth / (cfg.cols * bw);
    ctx.clearRect(bx * kx, by * ky, bw * kx, bh * ky);
    ctx.drawImage(a.sheet, (c % cfg.cols) * bw * sk, Math.floor(c / cfg.cols) * bh * sk, bw * sk, bh * sk, bx * kx, by * ky, bw * kx, bh * ky);
    return;
  }
  const c = cfg.seq[i];
  if (!(c >= 0)) return;
  const k = canvas.width / cfg.cell[0];
  ctx.drawImage(a.sheet, (c % cfg.cols) * cfg.fw, Math.floor(c / cfg.cols) * cfg.fh, cfg.fw, cfg.fh, cfg.at[0] * k, cfg.at[1] * k, cfg.fw * k, cfg.fh * k);
}

/** The still a packed strip shows under reduced motion: its first frame that draws anything. */
const firstDrawn = (cfg) => Math.max(0, cfg.seq.findIndex((c) => c >= 0));
const stillOf = (a) => (a.cfg.k === 'band' ? -1 : firstDrawn(a.cfg));

/** On a phone, the PHONE_PLAYING previews on screen nearest its middle (worked out at most every 250 ms); null elsewhere. */
let playing = null;
let pickedAt = -Infinity;
function pickPlaying(now) {
  if (!phone()) return null;
  if (playing && now - pickedAt < 250) return playing;
  const mid = (globalThis.innerHeight || 0) / 2;
  playing = new Set([...live].filter((a) => a.visible)
    .map((a) => { const r = a.canvas.getBoundingClientRect(); return [Math.abs(r.top + r.height / 2 - mid), a]; })
    .sort((x, y) => x[0] - y[0]).slice(0, PHONE_PLAYING).map(([, a]) => a));
  pickedAt = now;
  return playing;
}

function tick(now) {
  timer = 0;
  const chosen = pickPlaying(now);
  for (const a of live) {
    if (reduced()) { live.delete(a); draw(a, stillOf(a)); continue; }
    if (globalThis.document?.hidden || !a.visible) continue;
    if (chosen && !chosen.has(a)) {
      if (a.frame !== STILL) { a.frame = STILL; draw(a, stillOf(a)); }
      continue;
    }
    if (a.cfg.k === 'band' && !a.sheet) {
      // A phone's band preview loads its frames once it is chosen to play.
      if (!a.loading && !a.failed) {
        a.loading = true;
        frames(a).catch(() => { a.failed = true; }).finally(() => { a.loading = false; });
      }
      continue;
    }
    const i = Math.floor((now * a.cfg.fps) / 1000) % a.cfg.seq.length;
    if (i === a.frame) continue;
    a.frame = i;
    draw(a, i);
  }
  if (live.size) timer = requestAnimationFrame(tick);
}

function play(a) {
  live.add(a);
  if (!a.observed && globalThis.IntersectionObserver) {
    a.observed = true;
    new IntersectionObserver((rows) => { a.visible = rows.some((r) => r.isIntersecting); }).observe(a.canvas);
  }
  if (!timer) timer = requestAnimationFrame(tick);
}

/** Every preview started so far (reduced motion turned off plays the stilled ones). */
const started = [];

async function frames(a) {
  if (!a.sheet) a.sheet = await loadImage(a.root + sheetFor(a.cfg.sheets, a.canvas.width / a.cfg.still[0]));
}

async function start(fig) {
  const canvas = fig.querySelector('canvas');
  if (!canvas) return;
  let cfg;
  try { cfg = JSON.parse(fig.dataset.anim); } catch { return; }
  const dpr = globalThis.devicePixelRatio || 1;
  const w = canvas.width;
  const h = canvas.height;
  // The CSS width stays the figure's; the height follows the canvas's own ratio (anim.css height: auto).
  canvas.style.width = `${w}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const a = { cfg, canvas, root: fig.dataset.root || ROOT, ctx: canvas.getContext('2d'), still: null, sheet: null, frame: -1, visible: true, observed: false };
  try {
    if (cfg.k === 'band') {
      a.still = await loadImage(a.root + cfg.src);
      draw(a, -1);
    } else {
      a.sheet = await loadImage(a.root + cfg.src);
      draw(a, firstDrawn(cfg));
    }
    fig.classList.add('cat-anim-ready');
    started.push(a);
    if (reduced()) return;
    if (cfg.k === 'band' && !phone()) await frames(a);
  } catch {
    return;
  }
  play(a);
}

for (const fig of document.querySelectorAll('figure.cat-anim[data-anim]')) whenSeen(fig, () => start(fig));
// Reduced motion turned on stills every preview (tick); turned off, the stilled ones play again.
reduce?.addEventListener?.('change', async () => {
  if (reduced()) return;
  for (const a of started) {
    if (live.has(a)) continue;
    try {
      if (a.cfg.k === 'band' && !phone()) await frames(a);
    } catch {
      continue;
    }
    if (!reduced()) play(a);
  }
});

for (const img of document.querySelectorAll('img[data-lit]')) {
  whenSeen(img, () => {
    const [w, h] = String(img.dataset.litSize || '').split('x').map(Number);
    img.addEventListener('load', () => img.classList.add('cat-lit'), { once: true });
    if (w > 0 && h > 0) { img.width = w; img.height = h; }
    img.src = ROOT + img.dataset.lit;
  });
}

animateStyleImgs(document, ROOT);
