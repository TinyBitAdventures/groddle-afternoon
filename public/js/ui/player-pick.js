/**
 * Whom? as a grid of faces (I968): each player's head over their name, three to a row, for the pack's verbs on a player
 * (js/features/player-verbs-mp-feature.js). Glitch's menu drew each player on the street as a small figure and named the
 * one you pointed at (view/ui/InteractionMenu.as 522-560, 1946).
 *
 * The face is the lettered circle's rules (js/ui/buddy-face.js): the first letter, then the site's picture. Over it goes
 * the look they wear on this street (`portrait`), as the site's picture can be older. One look is painted at a time, and
 * none once the picker is closed.
 *
 * Keys: Left and Right go through everybody, Up and Down a row, Home and End to the ends, Enter picks, Tab still works.
 */
import { buddyFaceUrl } from '../buddy-list.js?v=cf1b1f9d';
import { createBuddyFaces } from './buddy-face.js?v=21ab86ac';

export const PICK_COLUMNS = 3;
/** The site's tile picture, in CSS px (100 x 144): a look painted here is framed the same. */
export const PICK_PORTRAIT = Object.freeze({ w: 100, h: 144 });
const PORTRAIT_PAD = 6;

export const PICK_STYLE = `
/* Over the pack and the top bar, which the other verb windows lie under: a crowd's faces reach the bottom of the screen (#2258, #2259). */
.pverb-modal.verb-menu:has(.pverb-grid) { z-index: calc(var(--z-dialog) + 2); grid-template-rows: minmax(0, 1fr); padding-block: calc(var(--safe-t, 0px) + 12px) calc(var(--safe-b, 0px) + 12px); box-sizing: border-box; }
.pverb-modal .verb-menu-head { flex: none; }
.pverb-modal .verb-menu-card:has(.pverb-grid) { width: min(400px, 94%); max-height: 100%; display: flex; flex-direction: column; }
.pverb-modal .pverb-body:has(.pverb-grid) { min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; }
.pverb-grid { display: grid; grid-template-columns: repeat(${PICK_COLUMNS}, minmax(0, 1fr)); gap: var(--sp-4); padding: var(--sp-2) var(--sp-7) var(--sp-7); }
.pverb-who { display: grid; justify-items: center; align-content: start; gap: var(--sp-2); min-width: 0; padding: var(--sp-4) var(--sp-2) var(--sp-3); border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface-bright); color: var(--text); font: inherit; font-size: var(--fs-md); font-weight: 600; line-height: var(--lh-snug); text-align: center; cursor: pointer; }
.pverb-who:hover, .pverb-who:focus-visible { background: var(--surface-parchment); }
.pverb-who .social-av { width: 76px; height: 76px; border-radius: var(--radius-xl); font-size: var(--fs-3xl); box-shadow: none; }
.pverb-who .social-face { border-radius: inherit; }
.pverb-who .social-face[data-now] { opacity: 1; }
.pverb-name { display: -webkit-box; max-width: 100%; overflow: hidden; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
/* In a narrow window the closed Social strip stands over the right edge: the window keeps clear of it, its cross in reach. */
@media (max-width: 620px) { .pverb-modal:has(.pverb-grid) { padding-right: min(var(--inset-r, 0px), 68px); } }
@media (max-width: 420px) { .pverb-grid { gap: var(--sp-3); padding-inline: var(--sp-5); } }
`;

/** PURE: the place `key` goes to from `i` of `n` in rows of `cols`, or -1 when the key is not the grid's. Never past an end. */
export function gridStep(i, key, n, cols = PICK_COLUMNS) {
  if (!(n > 0)) return -1;
  const last = n - 1;
  if (key === 'ArrowRight') return Math.min(last, i + 1);
  if (key === 'ArrowLeft') return Math.max(0, i - 1);
  if (key === 'ArrowUp') return i - cols >= 0 ? i - cols : i;
  // Down from the row above a short last row: its last player.
  if (key === 'ArrowDown') return i + cols <= last ? i + cols : Math.floor(i / cols) < Math.floor(last / cols) ? last : i;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return -1;
}

const faces = createBuddyFaces();

/**
 * The grid for `players` ([{ id, name, look }]): { node, stop }. `pick(player)` is told of a press; `portrait(player,
 * size, pad)` resolves a picture's address of the look they wear now, or null.
 */
export function createPlayerGrid({ doc = globalThis.document, players = [], pick, portrait = null } = {}) {
  const node = doc.createElement('div');
  node.className = 'pverb-grid';
  let live = true;
  const cells = players.map((p) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'pverb-who';
    b.setAttribute('data-pverb-to', String(p.id));
    b.title = p.name;
    const name = doc.createElement('span');
    name.className = 'pverb-name';
    name.textContent = p.name;
    const face = faces.avatar({ id: p.id, name: p.name, face: buddyFaceUrl(p.id) }, { nodes: new Map() });
    b.append(face, name);
    b.addEventListener('click', () => pick?.(p));
    node.append(b);
    return { p, b, face };
  });
  node.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const i = cells.findIndex((c) => c.b === doc.activeElement);
    const to = i < 0 ? -1 : gridStep(i, e.key, cells.length);
    if (to < 0) return;
    e.preventDefault();
    cells[to].b.focus();
  });
  (async () => {
    if (!portrait) return;
    for (const { p, face } of cells) {
      const url = await Promise.resolve(portrait(p, PICK_PORTRAIT, PORTRAIT_PAD)).catch(() => null);
      if (!live) return;
      if (!url) continue;
      const now = doc.createElement('span');
      now.className = 'social-face';
      const img = doc.createElement('img');
      img.alt = '';
      img.draggable = false;
      // Its own mark: the site's picture failing late takes the circle's data-face away (js/ui/buddy-face.js).
      img.addEventListener('load', () => now.setAttribute('data-now', ''));
      img.addEventListener('error', () => now.remove());
      img.src = url;
      now.append(img);
      face.append(now);
    }
  })();
  return { node, stop() { live = false; } };
}
