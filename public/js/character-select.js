/**
 * Choosing a character on the loading screen (I840, Austin 2026-12-25: "Keep the loading screen [...] just land UI
 * over it for the avatar/character selection. Show their actual glitch visually so they're actually clicking on the
 * character they want to play with"; "we just start them at the [beginning] of the loading and fade them out after
 * selecting"). Ours. Everyone stands on the hill beside the day's seedling, in what they last wore; a click plays
 * them, they all fade, and the tree starts to grow (js/boot-scene.js). The arrow keys and Enter choose too, and a right
 * click (a long press, the three dots) has Delete (js/character-manage.js, Austin 2026-12-26), so there is no card to
 * manage them on.
 *
 * js/online-boot.js loads this only when there is somebody to choose, and falls back to its card if anything here
 * fails, so the way into the game never depends on a picture: names and buttons are up at once, and each Glitch
 * appears as its look is painted (js/avatar-compositor.js, the game's own; the files it reads are the ones the game
 * reads next). This must never import js/save-store.js, nor anything that does (online-boot.js says why).
 */
import { ANIMS } from './avatar-anims.js?v=88190182';
import { loadCatalog, paintPreview, prepareIdle, prepareLook } from './avatar-compositor.js?v=bf0d5537';
import { normalizeVectorFields, resolveLook } from './avatar-looks.js?v=d38f03e5';
import { MANAGE_COPY, askDelete, askRestore, openCharacterMenu } from './character-manage.js?v=0aac12ec';
import { patchHoodieLook } from './patch-hoodie.js?v=1e60a1e9';

export const SELECT_COPY = Object.freeze({
  who: 'Who\'s playing? Click your character.',
  whoTouch: 'Who\'s playing? Tap your character.',
  level: (n) => `Level ${n}`,
  last: 'Last played',
  play: (name, level) => (level ? `Play as ${name}, level ${level}` : `Play as ${name}`),
  fresh: 'New character',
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

/** PURE: who an arrow key goes to from `at` (-1, nobody yet: the one who starts picked), among n across the screen; it stops at the ends. */
export function stepTo(at, key, n, start = 0) {
  if (n <= 0) return -1;
  if (at < 0) return start;
  return Math.min(n - 1, Math.max(0, at + (key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0)));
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
 * `remove(row)` deletes one the same way; `restore(row, name)` brings one of `deleted` back; `onChanged()` once either
 * did. `freshNote` is why there can't be a new character now. Answers { close } ; throws when there is no loading screen to stand on.
 */
export function showCharacterSelect({ rows, canCreate = false, freshNote = '', limit = 3, deleted = [], play, remove, restore, onChanged, onFresh, onSignOut, soloHref = 'play/', loadMade = null }, doc = document) {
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
  /** The one the keys are on, lit whether the mouse or a key got there. */
  let picked = null;
  let shutMenu = null;
  let held = 0;
  let pressed = false;
  const light = (node) => {
    if (picked === node) return;
    picked?.classList.remove('is-picked');
    picked = node;
    picked?.classList.add('is-picked');
    figures.get(picked)?.do('cheer');
  };
  const lightable = (node) => {
    node.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch' && !shutMenu) { light(node); node.focus({ preventScroll: true }); figures.get(node)?.do('cheer'); } });
    node.addEventListener('focus', () => light(node));
  };
  const menuFor = (node, row, x, y) => {
    shutMenu?.();
    shutMenu = openCharacterMenu({
      host: loader, row, x, y,
      onPlay: () => go(row),
      onDelete: () => askDelete({
        host: loader,
        row,
        limit,
        remove: async (c) => { const refused = await remove(c); changed = !refused; return refused; },
        onClose: () => { if (changed) onChanged?.(); else if (live) node.focus({ preventScroll: true }); },
      }),
      onClose: (chosen) => { shutMenu = null; if (!chosen && live) node.focus({ preventScroll: true }); },
    });
  };
  let changed = false;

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
    lightable(b);
    b.addEventListener('click', (e) => { if (!(pressed && e.detail)) go(c); });
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch') pressed = true;
      if (loader.classList.contains('is-chosen') || shutMenu) return;
      // The menu key has no place of its own.
      const box = b.getBoundingClientRect();
      const keyed = e.button !== 2 && !e.clientX && !e.clientY;
      menuFor(b, c, keyed ? box.right : e.clientX, keyed ? box.top + box.height / 3 : e.clientY);
    });
    // iPhones send no contextmenu for a long press.
    const letGo = () => clearTimeout(held);
    b.addEventListener('pointerdown', (e) => {
      pressed = false;
      letGo();
      if (e.pointerType !== 'touch') return;
      const { clientX, clientY } = e;
      held = setTimeout(() => { pressed = true; if (!shutMenu && !loader.classList.contains('is-chosen')) menuFor(b, c, clientX, clientY); }, 550);
    });
    for (const off of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(off, letGo);
    if (c.retirable) {
      s.more = el('button', { type: 'button', class: 'boot-who-more', 'aria-label': MANAGE_COPY.more(c.name), 'aria-haspopup': 'menu', 'data-character-more': c.id, click: () => {
        const box = s.more.getBoundingClientRect();
        if (!shutMenu) menuFor(b, c, box.left, box.bottom + 4);
      } }, '…');
      b.after(s.more);
    }
    return s;
  });
  if (canCreate || (freshNote && rows.length < limit)) {
    // Not today, or a deleted one still has the place: they stand there, and say why.
    const b = el('button', { type: 'button', class: `boot-who is-new${canCreate ? '' : ' is-not-yet'}`, 'aria-label': SELECT_COPY.fresh, 'data-online-new-character': '', click: () => { if (canCreate) { close(); onFresh?.(); } else copy.textContent = freshNote; } });
    lightable(b);
    const s = stand(b, null);
    b.append(el('i', { class: 'boot-who-plus', 'aria-hidden': 'true' }, '+'), el('span', { class: 'boot-who-tag' }, el('b', {}, SELECT_COPY.fresh)));
    all.push(s);
  }
  const links = el('nav', { class: 'boot-people-links', 'aria-label': 'More' },
    deleted.length ? el('button', { type: 'button', 'data-online-deleted': '', click: () => askRestore({ host: loader, rows: deleted, restore: async (c, name) => { const r = await restore(c, name); changed = r?.ok === true; return r; }, onClose: () => { if (changed) onChanged?.(); } }) }, MANAGE_COPY.deleted) : null,
    el('a', { href: soloHref, 'data-online-solo': '' }, SELECT_COPY.solo),
    el('button', { type: 'button', 'data-online-signout': '', click: async (e) => { e.currentTarget.disabled = true; await onSignOut?.(); } }, SELECT_COPY.signOut));
  people.append(links);

  /** Who starts lit: the one played last. */
  const start = Math.max(0, all.findIndex((s) => s.row?.current));

  /** Feet on the hill, wherever the window's size puts it. */
  const place = () => {
    const phone = innerWidth <= 700;
    const at = spotsFor(all.length, phone);
    people.style.setProperty('--who-gap', `${Math.round((all.length > 1 ? at[1] - at[0] : 0.5) * innerWidth) - 6}px`);
    all.forEach(({ node, more }, i) => {
      for (const n of more ? [node, more] : [node]) {
        n.style.setProperty('--x', `${(at[i] * 100).toFixed(2)}%`);
        n.style.setProperty('--y', `${Math.round(hillAt(at[i]) - 40 - (phone ? 34 : 24))}px`);
      }
    });
  };

  /** Left and right along the hill (or the links), down to the links and back up; Enter plays whoever is lit. */
  const keys = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || shutMenu || loader.classList.contains('is-chosen') || loader.querySelector('dialog[open]')) return;
    const on = document.activeElement;
    const folk = all.map((s) => s.node);
    const row = [...links.children];
    const inLinks = row.indexOf(on);
    let to = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') to = inLinks >= 0 ? row[stepTo(inLinks, e.key, row.length)] : folk[stepTo(folk.indexOf(picked), e.key, folk.length, start)];
    else if (e.key === 'ArrowDown') to = inLinks >= 0 ? on : row[0];
    else if (e.key === 'ArrowUp') to = picked || folk[start];
    else if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; } // still held from signing in
    else if (e.key === 'Enter' && (on === document.body || !on)) { e.preventDefault(); (picked || folk[start]).click(); return; }
    if (!to) return;
    e.preventDefault();
    to.focus({ preventScroll: true, focusVisible: true });
  };

  function close() {
    live = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', place);
    document.removeEventListener('keydown', keys);
    clearTimeout(held);
    shutMenu?.(true);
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
    all.find((s) => s.row === row)?.node.focus({ preventScroll: true });
  }

  async function dress() {
    const catalog = await loadCatalog();
    await Promise.all(all.map(async ({ node, row, canvas }) => {
      try {
        let look = patchHoodieLook(resolveLook(normalizeVectorFields(row ? vectorOf(row.look) : {}, catalog), catalog), row?.hood === true);
        // A piece made for this character and nobody else (js/made-for-you.js); its code comes only when somebody wears one.
        if (row?.made && loadMade) {
          const m = await import('./made-for-you.js?v=bd7868b8');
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
  document.addEventListener('keydown', keys);
  // Enter plays the one played last at once; nobody is lit under a thumb.
  if (!touch) all[start].node.focus({ preventScroll: true });
  const tick = (now) => { for (const f of figures.values()) f.tick(now); raf = requestAnimationFrame(tick); };
  if (!still) raf = requestAnimationFrame(tick);
  const dressed = dress().catch((err) => console.warn('[character select]', err));
  return { close, dressed };
}
