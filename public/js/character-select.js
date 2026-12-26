/**
 * Choosing a character on the loading screen (I840, Austin 2026-12-25: "Keep the loading screen [...] just land UI
 * over it for the avatar/character selection. Show their actual glitch visually so they're actually clicking on the
 * character they want to play with"; "we just start them at the [beginning] of the loading and fade them out after
 * selecting"). Ours. Everyone stands on the hill beside the day's seedling, in what they last wore; a click plays
 * them, they all fade, and the tree starts to grow (js/boot-scene.js).
 *
 * js/online-boot.js loads this only when there is somebody to choose, and falls back to its card if anything here
 * fails, so the way into the game never depends on a picture: names and buttons are up at once, and each Glitch
 * appears as its look is painted (js/avatar-compositor.js, the game's own; the files it reads are the ones the game
 * reads next). This must never import js/save-store.js, nor anything that does (online-boot.js says why).
 */
import { ANIMS } from './avatar-anims.js?v=88190182';
import { loadCatalog, paintPreview, prepareIdle, prepareLook } from './avatar-compositor.js?v=bf0d5537';
import { normalizeVectorFields, resolveLook } from './avatar-looks.js?v=d38f03e5';
import { patchHoodieLook } from './patch-hoodie.js?v=1e60a1e9';

export const SELECT_COPY = Object.freeze({
  who: 'Who\'s playing? Click your character.',
  whoTouch: 'Who\'s playing? Tap your character.',
  level: (n) => `Level ${n}`,
  last: 'Last played',
  play: (name, level) => (level ? `Play as ${name}, level ${level}` : `Play as ${name}`),
  fresh: 'New character',
  manage: 'Manage characters',
  solo: 'Play solo',
  signOut: 'Sign out',
  going: (name) => `Getting ${name}…`,
});

/** The hill in front, as the page draws it (play/index.html .boot-hill-near, 1280 x 200): [x, y] along its two curves. */
const HILL = Object.freeze([[0, 186, 218, 154, 461, 146, 717, 148], [717, 148, 973, 150, 1088, 168, 1280, 194]]);

/** PURE: how far the front hill's edge is above the bottom of its picture, in px, at a share of its width (0 to 1). */
export function hillAt(share) {
  const x = Math.min(1, Math.max(0, share)) * 1280;
  const c = x <= HILL[1][0] ? HILL[0] : HILL[1];
  const at = (t, k) => (1 - t) ** 3 * c[k] + 3 * (1 - t) ** 2 * t * c[k + 2] + 3 * (1 - t) * t ** 2 * c[k + 4] + t ** 3 * c[k + 6];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) { const mid = (lo + hi) / 2; if (at(mid, 0) < x) lo = mid; else hi = mid; }
  return 200 - at(lo, 1);
}

/** PURE: where `n` stand across the screen, as shares of its width: beside the tree, or right across a phone. Two keep left of the sun, where a new character's pale outline would be lost. */
export function spotsFor(n, phone = false) {
  if (n <= 0) return [];
  const [from, to] = phone ? [[0.5, 0.5], [0.3, 0.7], [0.19, 0.81]][Math.min(n, 3) - 1] : [[0.55, 0.55], [0.45, 0.6], [0.5, 0.82]][Math.min(n, 3) - 1] || [0.5, 0.86];
  return Array.from({ length: n }, (_, i) => (n === 1 ? from : from + ((to - from) * i) / (n - 1)));
}

/** PURE: a character's saved appearance (the site's `look`: JSON text) as the vector look it holds; {} is the default one. */
export function vectorOf(look) {
  try {
    const v = JSON.parse(String(look || ''))?.vector;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const pick = (list, n) => Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
/** What a Glitch does here: [frames, frames a second]. */
const MOVES = Object.freeze({ stand: [pick(ANIMS.idle4, 24), 10], cheer: [pick(ANIMS.happy, 30), 11] });

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') node.addEventListener(k, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return node;
}

/** One Glitch on its canvas. Each frame is painted once and kept while the screen is up. */
function figure(canvas, prep, { still = false, tint = '' } = {}) {
  const kept = new Map();
  let move = null;
  let t0 = 0;
  const paint = (frame) => {
    let c = kept.get(frame);
    if (!c) {
      c = document.createElement('canvas');
      c.width = canvas.width;
      // A sixth of the box over the head is room to cheer in.
      c.height = Math.round((canvas.height * 5) / 6);
      paintPreview(prep, c, frame, { pad: Math.round(canvas.width * 0.05), boundsFrame: 801 });
      if (tint) {
        const x = c.getContext('2d');
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = tint;
        x.fillRect(0, 0, c.width, c.height);
      }
      kept.set(frame, c);
    }
    const x = canvas.getContext('2d');
    x.clearRect(0, 0, canvas.width, canvas.height);
    x.drawImage(c, 0, canvas.height - c.height);
  };
  paint(801);
  return {
    do(name) { if (!still && move !== name) { move = name; t0 = performance.now(); } },
    tick(now) {
      if (!move) return;
      const [frames, fps] = MOVES[move];
      const i = Math.floor(((now - t0) / 1000) * fps);
      if (move === 'cheer' && i >= frames.length) { move = prep.idleReady ? 'stand' : null; t0 = now; if (!move) paint(801); return; }
      paint(frames[i % frames.length]);
    },
    end() { kept.clear(); move = null; },
  };
}

/**
 * Puts everyone on the loading screen. `rows` are characterChoices' (online-boot.js), each with the site's `look`,
 * `hood` and `made`; `play(row)` resolves to '' once that one is on their way in, or to the words of a refusal.
 * Answers { close } ; throws when there is no loading screen to stand on.
 */
export function showCharacterSelect({ rows, canCreate = false, play, onFresh, onManage, onSignOut, soloHref = 'play/', loadMade = null }, doc = document) {
  const loader = doc.getElementById('boot-loader');
  const copy = doc.getElementById('boot-loader-copy');
  if (!loader || !copy || !rows.length) throw new Error('no loading screen to choose on');
  const still = reduced();
  const touch = matchMedia('(hover: none)').matches;
  const was = copy.textContent;
  let live = true;
  let raf = 0;
  const people = el('div', { class: 'boot-people', role: 'group', 'aria-label': 'Your characters', 'data-character-select': '' });
  const figures = new Map();

  const stand = (node, row) => {
    const canvas = el('canvas', { 'aria-hidden': 'true' });
    node.append(el('i', { class: 'boot-who-shadow', 'aria-hidden': 'true' }), canvas);
    people.append(node);
    return { node, row, canvas };
  };
  const all = rows.map((c) => {
    const b = el('button', { type: 'button', class: 'boot-who', 'aria-label': SELECT_COPY.play(c.name, c.level), 'data-online-character': c.id, 'data-online-continue': c.current ? '' : null });
    const s = stand(b, c);
    b.append(el('span', { class: 'boot-who-tag' }, el('b', {}, c.name), c.level ? el('span', {}, SELECT_COPY.level(c.level)) : null, c.current && rows.length > 1 ? el('small', {}, SELECT_COPY.last) : null));
    const cheer = () => figures.get(b)?.do('cheer');
    b.addEventListener('pointerenter', cheer);
    b.addEventListener('focus', cheer);
    b.addEventListener('click', () => go(c));
    return s;
  });
  if (canCreate) {
    const b = el('button', { type: 'button', class: 'boot-who is-new', 'aria-label': SELECT_COPY.fresh, 'data-online-new-character': '', click: () => { close(); onFresh?.(); } });
    const s = stand(b, null);
    b.append(el('i', { class: 'boot-who-plus', 'aria-hidden': 'true' }, '+'), el('span', { class: 'boot-who-tag' }, el('b', {}, SELECT_COPY.fresh)));
    all.push(s);
  }
  const links = el('nav', { class: 'boot-people-links', 'aria-label': 'More' },
    el('button', { type: 'button', 'data-online-manage': '', click: () => { close(); onManage?.(); } }, SELECT_COPY.manage),
    el('a', { href: soloHref, 'data-online-solo': '' }, SELECT_COPY.solo),
    el('button', { type: 'button', 'data-online-signout': '', click: async (e) => { e.currentTarget.disabled = true; await onSignOut?.(); } }, SELECT_COPY.signOut));
  people.append(links);

  /** Feet on the hill, wherever the window's size puts it. */
  const place = () => {
    const phone = innerWidth <= 700;
    const at = spotsFor(all.length, phone);
    people.style.setProperty('--who-gap', `${Math.round((all.length > 1 ? at[1] - at[0] : 0.5) * innerWidth) - 6}px`);
    all.forEach(({ node }, i) => {
      node.style.setProperty('--x', `${(at[i] * 100).toFixed(2)}%`);
      node.style.setProperty('--y', `${Math.round(hillAt(at[i]) - 40 - (phone ? 34 : 24))}px`);
    });
  };

  function close() {
    live = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', place);
    for (const f of figures.values()) f.end();
    figures.clear();
    people.remove();
    loader.classList.remove('is-choosing', 'is-chosen');
    copy.textContent = was;
  }

  async function go(row) {
    if (loader.classList.contains('is-chosen')) return;
    // They fade (style.css .is-chosen) while the site is asked; the loading words take over.
    loader.classList.add('is-chosen');
    copy.textContent = SELECT_COPY.going(row.name);
    for (const b of people.querySelectorAll('button')) b.disabled = true;
    const refused = await play(row);
    if (!live) return;
    if (!refused) return;
    loader.classList.remove('is-chosen');
    for (const b of people.querySelectorAll('button')) b.disabled = false;
    copy.textContent = refused;
  }

  async function dress() {
    const catalog = await loadCatalog();
    await Promise.all(all.map(async ({ node, row, canvas }) => {
      try {
        let look = patchHoodieLook(resolveLook(normalizeVectorFields(row ? vectorOf(row.look) : {}, catalog), catalog), row?.hood === true);
        // A piece made for this character and nobody else (js/made-for-you.js); its code comes only when somebody wears one.
        if (row?.made && loadMade) {
          const m = await import('./made-for-you.js?v=e1501a42');
          m.bindMade({ fetchPiece: loadMade });
          await m.askMade(row.made);
          look = m.madeLook(look, m.madeFor(row.made, row.id));
        }
        const prep = await prepareLook(look);
        if (!live) return;
        const box = canvas.getBoundingClientRect();
        const dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
        canvas.width = Math.max(1, Math.round(box.width * dpr));
        canvas.height = Math.max(1, Math.round(box.height * dpr));
        const f = figure(canvas, prep, { still: still || !row, tint: row ? '' : '#fffdf5' });
        figures.set(node, f);
        node.classList.add('is-here');
        if (row && !still) prepareIdle(prep).then(() => { if (live) f.do('stand'); }).catch(() => {});
      } catch (err) {
        // Their name still plays them.
        console.warn('[character select] a look did not paint', err);
      }
    }));
  }

  copy.textContent = touch ? SELECT_COPY.whoTouch : SELECT_COPY.who;
  loader.classList.add('is-choosing');
  loader.append(people);
  place();
  addEventListener('resize', place);
  const tick = (now) => { for (const f of figures.values()) f.tick(now); raf = requestAnimationFrame(tick); };
  if (!still) raf = requestAnimationFrame(tick);
  const dressed = dress().catch((err) => console.warn('[character select]', err));
  return { close, dressed };
}
