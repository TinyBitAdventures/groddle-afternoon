/**
 * The clothes on Community Creations (/creations/ and /clothes/, groddle-afternoon-site src/MapsPages.php): each card's
 * flat drawing becomes the reader's own Glitchen wearing it, from the side and from behind. Without
 * this script the card shows the drawing itself. Read only: the look comes from me/look (the same the map
 * maker's Walk uses), else this browser's solo look, else the default.
 */
import { loadCatalog, paintPreview, prepareLook } from '../js/avatar-compositor.js?v=ce07d837';
import { defaultVectorFields, resolveLook } from '../js/avatar-looks.js?v=6dbb14ca';
import { applyCustomArticlesToLook } from '../js/clothing-sandbox.js?v=a0254305';
import { drawnArticle, normalizeDrawnRecord, readOutfit } from '../js/outfit-svg.js?v=e56e86aa';

const DIR = new URL('../assets/avatar/', import.meta.url).pathname;
const STAND = 801;
const BACK = 1145;

/** PURE: the drawing in a card's picture address (a data: URL), or ''. */
export function drawingOf(src) {
  const m = /^data:image\/svg\+xml;charset=utf-8,(.*)$/s.exec(String(src || ''));
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}

async function readerFields(catalog) {
  const fieldsOf = (text) => { try { const o = JSON.parse(text || 'null'); return o?.vector || null; } catch { return null; } };
  try {
    const r = await fetch('/wp-admin/admin-ajax.php?action=rest-nonce', { credentials: 'same-origin', cache: 'no-store' });
    const nonce = (await r.text()).trim();
    if (r.ok && /^[0-9a-f]{10}$/.test(nonce)) {
      const look = await (await fetch('/wp-json/groddle/v1/me/look', { credentials: 'same-origin', headers: { 'X-WP-Nonce': nonce } })).json();
      const f = fieldsOf(look?.appearance);
      if (f) return f;
    }
  } catch { /* signed out */ }
  try { const f = fieldsOf(localStorage.getItem('groddle.avatar.appearance.v1')); if (f) return f; } catch { /* no storage */ }
  return defaultVectorFields(catalog);
}

async function dress(img, base, n) {
  const got = readOutfit(drawingOf(img.src));
  if (!got.ok) return;
  const articles = got.pieces.map((p, i) => normalizeDrawnRecord({ ...p, id: `card_${n}_${i}` })).filter(Boolean).map(drawnArticle);
  const { look, customArticles } = applyCustomArticlesToLook(base, articles);
  const prep = await prepareLook(look, DIR, { customArticles });
  const canvas = document.createElement('canvas');
  const k = Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(img.clientWidth * k) || 640;
  canvas.height = Math.round(img.clientHeight * k) || 480;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', img.alt);
  const ctx = canvas.getContext('2d');
  const half = Object.assign(document.createElement('canvas'), { width: Math.floor(canvas.width * 0.42), height: canvas.height });
  for (const [i, frame] of [STAND, BACK].entries()) {
    paintPreview(prep, half, frame, { pad: 8 * k });
    ctx.drawImage(half, Math.round(canvas.width / 2 - (1 - i) * half.width), 0);
  }
  img.replaceWith(canvas);
}

async function run() {
  const pictures = [...document.querySelectorAll('img[data-outfit]')];
  if (!pictures.length) return;
  const catalog = await loadCatalog(DIR);
  const base = resolveLook(await readerFields(catalog), catalog);
  let n = 0;
  // Each is painted as it comes into view, one at a time.
  let queue = Promise.resolve();
  const see = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { see.unobserve(e.target); n += 1; const id = n; queue = queue.then(() => dress(e.target, base, id)).catch(() => {}); }
  }, { rootMargin: '300px' });
  for (const p of pictures) see.observe(p);
}

if (typeof document !== 'undefined') run();
