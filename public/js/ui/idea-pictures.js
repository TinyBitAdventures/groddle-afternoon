/**
 * An idea's pictures over the page (Austin 2026-12-30: "pictures clickable with model popup. If many show
 * thumbnails with slideshow left/right"). Ours: Glitch had no idea list. One viewer for the website's Idea List
 * (groddle-afternoon-site src/IdeaListPages.php, wired by community.js) and the game's own window of it
 * (js/ui/idea-list-window.js), so it carries its own look and reads both sets of colour names.
 *
 * openIdeaPictures({ pics: [{ src, thumb, label, alt }], at, title, note, opener }) draws a native dialog: the
 * picture with what it shows ("Today", "The idea"), Previous and Next, a thumbnail for each, and the note that a
 * sketch is only a sketch. The left and right arrows and a swipe go between them, round the ends. Escape, the X
 * and a click beside the box close it, and the focus goes back to what opened it.
 */

export const IDEA_PICTURES_TEXT = Object.freeze({
  close: 'Close',
  before: 'Previous picture',
  after: 'Next picture',
  thumbs: 'Pictures',
  count: (i, n) => `${i + 1} of ${n}`,
  failed: 'This picture did not load.',
});

/** How far a finger moves across the picture to turn it (px). */
export const IDEA_SWIPE = 40;

/** The place `step` on from `at` among `n`, round the ends. */
export function ideaPictureAt(at, step, n) {
  return n > 0 ? (((at + step) % n) + n) % n : 0;
}

/** Only the site's own pictures are shown: { src, thumb, label, alt }, anything else dropped. */
export function ideaPicturesOf(list) {
  const own = (v) => typeof v === 'string' && /^\/wp-content\/uploads\/idea-list\/[\w-]+\.webp$/.test(v);
  return (Array.isArray(list) ? list : []).filter((p) => p && own(p.src) && own(p.thumb))
    .map((p) => ({ src: p.src, thumb: p.thumb, label: String(p.label || ''), alt: String(p.alt || '') }));
}

const STYLE = `
.idp { box-sizing: border-box; width: min(1080px, calc(100vw - 24px)); max-width: none; max-height: calc(100dvh - 16px); margin: auto; padding: 0; border: 1px solid var(--border); border-radius: 18px; overflow: auto; overscroll-behavior: contain;
  background: var(--surface); color: var(--fg, var(--text)); box-shadow: 0 24px 70px -18px rgb(0 0 0 / 0.6); font: 400 var(--fs-lg, 1rem)/1.4 Nunito, ui-rounded, system-ui, sans-serif; text-align: left; }
.idp::backdrop { background: rgb(18 16 28 / 0.72); }
.idp-in { display: grid; gap: 10px; padding: 14px 16px 16px; }
.idp-head { display: flex; align-items: center; gap: 12px; }
.idp-head h2 { flex: 0 1 auto; min-width: 0; margin: 0; font: inherit; font-size: 1.125em; font-weight: 800; line-height: 1.25; letter-spacing: normal; color: inherit; }
.idp-head h2:focus { outline: none; }
.idp button { box-sizing: border-box; margin: 0; font: inherit; color: inherit; cursor: pointer; }
.idp button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.idp-x { flex: none; margin-left: auto !important; display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 999px; background: transparent; }
.idp-x:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.idp-mid { position: relative; display: grid; touch-action: pan-y; }
.idp-stage { position: relative; justify-self: center; width: min(100%, calc((100dvh - 250px) * 4 / 3)); min-width: min(100%, 280px); aspect-ratio: 4 / 3; border-radius: 12px; overflow: hidden; background: color-mix(in srgb, currentColor 8%, transparent); }
.idp-stage img { display: block; width: 100%; height: 100%; margin: 0; object-fit: contain; border-radius: 0; user-select: none; -webkit-user-drag: none; }
.idp-label { flex: none; padding: 2px 11px; border: 1px solid var(--border); border-radius: 999px; font-size: var(--fs-md, 0.8125rem); font-weight: 700; white-space: nowrap; }
.idp-failed { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; }
.idp-go { position: absolute; top: 50%; width: 46px; height: 46px; margin-top: -23px !important; padding: 0; display: grid; place-items: center; border: 0; border-radius: 999px; background: rgb(24 20 34 / 0.72); color: #fff !important; }
.idp-go:hover { background: rgb(24 20 34 / 0.92); }
.idp-go[data-go="-1"] { left: 6px; }
.idp-go[data-go="1"] { right: 6px; }
.idp-thumbs { display: flex; gap: 10px; justify-content: safe center; margin: 0; padding: 3px; overflow-x: auto; }
.idp-thumbs button { flex: none; width: 104px; padding: 3px; border: 2px solid transparent; border-radius: 10px; background: transparent; font-size: var(--fs-md, 0.8125rem); font-weight: 700; text-align: center; }
.idp-thumbs button[aria-current="true"] { border-color: var(--accent); }
.idp-thumbs button:not([aria-current="true"]):hover { border-color: var(--border); }
.idp-thumbs img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; margin: 0 0 2px; border-radius: 6px; object-fit: cover; }
.idp-note { margin: 0; text-align: center; color: var(--muted, var(--text-muted)); font-size: var(--fs-base, 0.875rem); }
.idp [hidden] { display: none !important; }
@media (max-width: 640px) {
  .idp { width: 100vw; max-height: 100dvh; border-radius: 14px; }
  .idp-in { padding: 10px 10px calc(12px + env(safe-area-inset-bottom, 0px)); }
  .idp-x, .idp-go { width: 44px; height: 44px; }
  .idp-thumbs button { width: 92px; }
}
@media (max-height: 480px) {
  .idp-stage { width: min(100%, calc((100dvh - 80px) * 4 / 3)); }
}
`;

const X = 'M5 5l10 10M15 5L5 15';
const PREV = 'M12.5 4 6.5 10l6 6';
const NEXT = 'M7.5 4l6 6-6 6';

/** Opens the pictures; null when there is nothing to show or the browser has no dialogs. Returns { root, go, close, index }. */
export function openIdeaPictures({ pics: given, at: first = 0, title = '', note = '', opener = null, doc = globalThis.document } = {}) {
  const T = IDEA_PICTURES_TEXT;
  const pics = ideaPicturesOf(given);
  const root = doc?.createElement('dialog');
  if (!pics.length || typeof root?.showModal !== 'function') return null;
  const el = (tag, attrs = {}, text = '') => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };
  const icon = (d) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({ width: '20', height: '20', viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    const p = doc.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
    return svg;
  };
  if (!doc.getElementById('idea-pictures-css')) {
    const style = el('style', { id: 'idea-pictures-css' });
    style.textContent = STYLE;
    doc.head.append(style);
  }
  root.className = 'idp';
  root.setAttribute('aria-labelledby', 'idea-pictures-title');
  root.setAttribute('data-idea-pictures', '');
  const inner = el('div', { class: 'idp-in' });
  const head = el('div', { class: 'idp-head' });
  const h2 = el('h2', { id: 'idea-pictures-title', tabindex: '-1' }, title || pics[0].alt);
  const x = el('button', { type: 'button', class: 'idp-x', 'aria-label': T.close, title: T.close });
  x.append(icon(X));
  const label = el('span', { class: 'idp-label', 'aria-live': 'polite' });
  head.append(h2, label, x);
  const mid = el('div', { class: 'idp-mid' });
  const stage = el('div', { class: 'idp-stage' });
  const img = el('img', { alt: '', width: '1280', height: '960', draggable: 'false', decoding: 'async' });
  const failed = el('p', { class: 'idp-failed', role: 'status' }, T.failed);
  failed.hidden = true;
  stage.append(img, failed);
  mid.append(stage);
  const many = pics.length > 1;
  const thumbs = el('div', { class: 'idp-thumbs', role: 'group', 'aria-label': T.thumbs });
  let at = 0;

  const show = (i) => {
    at = ideaPictureAt(i, 0, pics.length);
    const p = pics[at];
    failed.hidden = true;
    img.hidden = false;
    img.src = p.src;
    img.alt = p.alt;
    label.textContent = many ? `${p.label ? `${p.label} · ` : ''}${T.count(at, pics.length)}` : p.label;
    label.hidden = !label.textContent;
    [...thumbs.children].forEach((b, n) => b.setAttribute('aria-current', String(n === at)));
    thumbs.children[at]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const go = (step) => { if (many) show(at + step); };
  const close = () => { if (root.open) root.close(); };

  img.addEventListener('error', () => { img.hidden = true; failed.hidden = false; });
  if (many) {
    for (const [step, d, name] of [[-1, PREV, T.before], [1, NEXT, T.after]]) {
      const b = el('button', { type: 'button', class: 'idp-go', 'data-go': String(step), 'aria-label': name, title: name });
      b.append(icon(d));
      b.addEventListener('click', () => go(step));
      mid.append(b);
    }
    pics.forEach((p, i) => {
      const b = el('button', { type: 'button', 'aria-label': `${p.label || T.count(i, pics.length)}` });
      b.append(el('img', { src: p.thumb, alt: '', width: '320', height: '240' }), doc.createTextNode(p.label || String(i + 1)));
      b.addEventListener('click', () => show(i));
      thumbs.append(b);
    });
  }
  inner.append(head, mid);
  if (many) inner.append(thumbs);
  if (note) inner.append(el('p', { class: 'idp-note' }, note));
  root.append(inner);

  // Every key stays here: nothing walks in the game, and the window behind never hears Escape.
  for (const kind of ['keydown', 'keyup', 'keypress']) {
    root.addEventListener(kind, (e) => {
      e.stopPropagation();
      if (kind !== 'keydown') return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step && many) { e.preventDefault(); go(step); }
    });
  }
  let swipe = null;
  mid.addEventListener('pointerdown', (e) => { swipe = e.isPrimary === false ? null : { x: e.clientX, y: e.clientY }; });
  mid.addEventListener('pointercancel', () => { swipe = null; });
  mid.addEventListener('pointerup', (e) => {
    const s = swipe;
    swipe = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) >= IDEA_SWIPE && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 1 : -1);
  });
  // Only a press that starts and ends beside the box closes it.
  let beside = false;
  const outside = (e) => {
    if (e.target !== root) return false;
    const r = root.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  root.addEventListener('pointerdown', (e) => { beside = outside(e); });
  root.addEventListener('click', (e) => {
    if (beside && outside(e)) close();
    beside = false;
  });
  x.addEventListener('click', close);
  root.addEventListener('close', () => {
    root.remove();
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
  });
  doc.body.append(root);
  show(first);
  root.showModal();
  h2.focus({ preventScroll: true });
  return { root, go, close, get index() { return at; } };
}

/** A click the viewer takes: the main button with no modifier (those keep their new tab), not already handled. */
const plain = (e) => !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/**
 * The website's rows: a link marked data-idea-pics (the pictures as JSON, data-idea-at, data-idea-title,
 * data-idea-note) opens them here. Without this script it opens the picture. Returns what undoes it (and closes the viewer).
 */
export function wireIdeaPictures(root) {
  let box = null;
  const onClick = (e) => {
    const link = e.target?.closest?.('a[data-idea-pics]');
    if (!link || !plain(e)) return;
    let pics = [];
    try { pics = JSON.parse(link.dataset.ideaPics); } catch { return; }
    box = openIdeaPictures({ pics, at: Number(link.dataset.ideaAt) || 0, title: link.dataset.ideaTitle || '', note: link.dataset.ideaNote || '', opener: link });
    if (box) e.preventDefault();
  };
  root.addEventListener('click', onClick);
  return () => {
    root.removeEventListener('click', onClick);
    box?.close();
  };
}
