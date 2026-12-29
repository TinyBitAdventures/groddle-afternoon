/**
 * I893 (ours): your own private names for your homes, each with a pencil in the Key Ring and in Your places. Shown there, in
 * Find and on the Map, always with the address under it. Rules and words: js/home-names.js.
 *
 * Kept in this save slice only ('home-names'), solo and online alike. Nothing here is sent to the realtime server, and the
 * site shows other players no part of this slice, so a friend with a key, a visitor or the street never gets a name.
 *
 * Who asks: homeNameOf and homeNames (key-ring-feature, neighbours-mp-feature, quarter-feature, item-finder-feature,
 * game.js), homeNameEdit for a pencil, homeNameMoved when a home moves (quarter-feature, treehouse-feature settleMove).
 */
import { EDIT_PENCIL } from '../edit-pencil.js?v=a981c202';
import { OBJECT_NAME_NEEDS_MSG, strippedNameNotice } from '../object-names.js?v=7bf96d88';
import { cleanHomeNames, HOME_NAME_MAX, HOME_NAMES_TEXT as T, homeNameKey, homeNameOf, moveHomeName, readHomeName, withHomeName } from '../home-names.js?v=00000000';

export const HOME_NAMES_FEATURE_ID = 'home-names';

/** The pencil (Tiny Speck's, js/edit-pencil.js), as a picture for a page button. */
export const PENCIL_SVG = `<svg viewBox="0 0 ${EDIT_PENCIL.w} ${EDIT_PENCIL.h}" width="${EDIT_PENCIL.w}" height="${EDIT_PENCIL.h}" aria-hidden="true" focusable="false"><g fill="currentColor">${
  Object.values(EDIT_PENCIL.parts).map((p) => `<polygon points="${p.join(' ')}"/>`).join('')}</g></svg>`;

const CSS = `
.home-pencil{position:relative;flex:none;display:inline-grid;place-items:center;box-sizing:border-box;width:32px;height:32px;padding:0;border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface-raised);cursor:pointer}
:is(.kring,.home-place-row) .home-pencil{color:var(--accent)}
.home-pencil::after{content:'';position:absolute;inset:-6px}
.home-pencil:hover{background:var(--surface-hover);border-color:var(--accent)}
.home-name-ask{box-sizing:border-box;width:min(360px,calc(100vw - 24px));padding:var(--sp-7);border:1px solid var(--border-strong);border-radius:var(--radius-2xl);background:var(--surface-card);color:var(--text);font-family:var(--font-ui);font-size:var(--fs-base);text-align:left}
.home-name-ask::backdrop{background:color-mix(in srgb,var(--c-black) 45%,transparent)}
.home-name-ask form{display:grid;gap:var(--sp-4)}
.home-name-ask h2,.home-name-ask p{margin:0}
.home-name-ask h2{font-size:var(--fs-lg)}
.home-name-ask p{color:var(--text-muted);line-height:1.35;overflow-wrap:anywhere}
.home-name-ask label{font-weight:800}
.home-name-ask input{box-sizing:border-box;width:100%;min-height:44px;padding:0 var(--sp-5);border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface-raised);color:var(--text);font:inherit;font-size:var(--fs-lg)}
.home-name-ask [role="alert"]{color:var(--text-danger);font-weight:700}
.home-name-ask [role="alert"]:empty{display:none}
.home-name-ask .hn-acts{display:flex;justify-content:flex-end;gap:var(--sp-4)}
.home-name-ask button{min-height:40px;padding:0 var(--sp-7);border:1px solid var(--border-strong);border-radius:var(--radius-pill);background:var(--surface-raised);color:var(--text);font:inherit;font-weight:800;cursor:pointer}
.home-name-ask button[type="submit"]{border-color:var(--accent);background:var(--accent);color:var(--text-inverse)}
.map-home-actions .map-home-named small{display:block;font-size:var(--fs-xs);font-weight:400}
`;

let names = {};
/** The last move heard: the site says a settled move again until it is saved, and a second time must not clear the name. */
let moved = '';

/** Ask for a home's name in a small window; `address` is said under its title, `done(changed)` runs after. */
function ask(engine, home, address, done) {
  if (typeof document === 'undefined' || !homeNameKey(home)) return false;
  document.getElementById('home-name-ask')?.remove();
  const box = document.createElement('dialog');
  box.id = 'home-name-ask';
  box.className = 'home-name-ask';
  box.setAttribute('aria-labelledby', 'home-name-title');
  box.innerHTML = `<form method="dialog"><h2 id="home-name-title"></h2><p data-hn="at"></p><label for="home-name-input"></label>
    <input id="home-name-input" type="text" maxlength="${HOME_NAME_MAX}" autocomplete="off" spellcheck="false" aria-describedby="home-name-hint">
    <p id="home-name-hint"></p><p role="alert"></p>
    <div class="hn-acts"><button type="button"></button><button type="submit"></button></div></form>`;
  const q = (s) => box.querySelector(s);
  const input = q('input');
  q('h2').textContent = T.title;
  q('[data-hn]').textContent = address;
  q('label').textContent = T.label;
  q('#home-name-hint').textContent = T.hint;
  q('button[type="button"]').textContent = T.cancel;
  q('button[type="submit"]').textContent = T.save;
  input.value = homeNameOf(names, home);
  // The keys are the box's while it is up: the game under it hears none of them.
  for (const type of ['keydown', 'keyup', 'keypress']) box.addEventListener(type, (e) => e.stopPropagation());
  box.addEventListener('close', () => box.remove());
  q('button[type="button"]').addEventListener('click', () => box.close());
  q('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = readHomeName(input.value);
    if (!typed.ok) {
      q('[role="alert"]').textContent = OBJECT_NAME_NEEDS_MSG;
      input.focus();
      return;
    }
    const changed = typed.name !== homeNameOf(names, home);
    box.close(); // first, so the focus is back on the pencil before what it stands in draws again
    if (changed) {
      names = withHomeName(names, home, typed.name);
      engine.save?.();
      engine.homeShortcutsChanged?.();
    }
    if (typed.stripped && typed.name) engine.toast?.(strippedNameNotice(typed.name), 3200);
    done?.(changed);
  });
  document.body.append(box);
  box.showModal();
  input.select();
  return true;
}

export const homeNamesFeature = {
  id: HOME_NAMES_FEATURE_ID,

  init() {
    if (typeof document === 'undefined' || document.getElementById('home-names-css')) return;
    const style = document.createElement('style');
    style.id = 'home-names-css';
    style.textContent = CSS;
    document.head?.append(style);
  },

  /** Your name for a home of yours ({ kind: 'house' } or { kind, street, lot }), null with none. */
  homeNameOf(home) {
    return homeNameOf(names, home) || null;
  },

  /** Every name you gave, as js/home-keys.js reads them. */
  homeNames() {
    return names;
  },

  homeNameEdit(home, { address = '', done = null } = {}, engine) {
    return ask(engine, home, address, done);
  },

  homeNameMoved(kind, from, to) {
    const move = `${homeNameKey({ kind, ...from })}>${homeNameKey({ kind, ...to })}`;
    if (move !== moved || homeNameOf(names, { kind, ...from })) names = moveHomeName(names, kind, from, to);
    moved = move;
    return true;
  },

  save() {
    return { v: 1, names: { ...names }, ...(moved ? { moved } : {}) };
  },

  restore(saved) {
    names = cleanHomeNames(saved?.names);
    moved = typeof saved?.moved === 'string' ? saved.moved.slice(0, 120) : '';
  },
};
