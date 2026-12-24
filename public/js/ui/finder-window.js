/**
 * I345: the Finder's window (the rules and words are js/item-finder.js, the game side
 * js/features/item-finder-feature.js): a palette over the street. Modern only: Classic keeps Glitch's
 * Inventory Search in the pack row (js/ui/pack-row.js).
 *
 * The field keeps the keys (a combobox): Up and Down move between items, Right and Left between the lit
 * item's places, Tab and Shift+Tab change where to look, Enter shows the lit place, Esc closes. A click
 * on an item with several places opens them; a click on a place shows it.
 *
 * #1529: under the storage results, the furniture and the things set down in your rooms that answer the search
 * fold into one row, "In your home (3)", closed until opened (a click, or Enter on it; Right opens, Left
 * closes) and kept open or closed on this device (localStorage FINDER_HOME_KEY, 'on' or 'off'). Open, each is
 * a row with its room. Picking one (a click, Enter) is a storage result's pick (Austin 2026-12-18, call 17): the
 * trip card to its room, or in the room you stand in, the thing pointed at. Nothing moves or opens.
 *
 * showWay() is the second card: a thing that is somewhere else, with the trip there and Look inside.
 *
 * QA hooks: [data-finder], [data-finder-row], [data-finder-hit], [data-finder-zone], [data-finder-way],
 * [data-finder-go], [data-finder-look], [data-finder-fold], [data-finder-thing]; canvas data finderOpen,
 * finderQuery, finderRows (the storage rows), finderActive, finderHome ("open:3", "closed:3", or '').
 */

import { packSearchMarks } from './pack-row.js?v=9b6b2ef9';
import { focusBack } from './focus-return.js?v=da190597';
import { FINDER_MIN_CHARS, FINDER_TEXT as T, finderHitName, finderHomeItems, finderItems, finderPlaces, finderSub, finderWhere, finderZones } from '../item-finder.js?v=1f1e64d4';

const STYLE = `
.finder-shade { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); display: flex; justify-content: center; align-items: flex-start; padding: calc(max(10px, 9vh) + var(--safe-t, 0px)) 10px 10px; background: var(--scrim); pointer-events: auto; }
.finder-shade[hidden] { display: none; }
.finder { display: flex; flex-direction: column; width: min(620px, 100%); max-height: min(620px, calc(100% - var(--pack-live-height, 64px))); overflow: hidden; background: var(--surface-bright); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-3xl); box-shadow: var(--shadow-3); font-family: var(--font-ui); font-weight: 600; }
.finder-field { flex: none; display: flex; align-items: center; gap: var(--sp-5); padding: var(--sp-2) var(--sp-4) var(--sp-2) var(--sp-8); color: var(--text-muted); }
.finder-field input { flex: 1; min-width: 0; height: 48px; padding: 0; border: 0; outline: 0; background: transparent; color: var(--text); font: 700 var(--fs-xl) var(--font-ui); }
.finder-field input::placeholder { color: var(--text-muted); opacity: 1; font-weight: 600; }
.finder-x { flex: none; width: 40px; height: 40px; display: grid; place-items: center; padding: 0; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); cursor: pointer; }
.finder-x:hover { background: var(--surface-parchment); color: var(--text); }
.finder-zones { flex: none; display: flex; gap: var(--sp-3); padding: var(--sp-1) var(--sp-6) var(--sp-4); overflow-x: auto; scrollbar-width: none; }
.finder-zones[hidden] { display: none; }
.finder-zones button { flex: none; min-height: 34px; padding: 0 var(--sp-7); border: 1px solid var(--border); border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); font: 800 var(--fs-md) var(--font-ui); cursor: pointer; }
.finder-zones button:hover { background: var(--surface-parchment); }
.finder-zones button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.finder-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--sp-1) var(--sp-4) var(--sp-4); }
.finder-sec { margin: 0; padding: var(--sp-4) var(--sp-6) var(--sp-2); color: var(--text-muted); font-size: var(--fs-md); font-weight: 800; }
.finder-row { display: flex; align-items: center; gap: var(--sp-6); min-height: 50px; box-sizing: border-box; padding: var(--sp-2) var(--sp-6); border-radius: var(--radius-lg); cursor: pointer; }
.finder-row.is-active { background: var(--accent-soft); }
.finder-row img { flex: none; width: 36px; height: 36px; object-fit: contain; }
.finder-text { flex: 1; min-width: 0; display: grid; }
.finder-name, .finder-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.finder-name { font-size: var(--fs-l); font-weight: 800; }
.finder-name mark { background: none; color: var(--accent); }
.finder-sub { color: var(--text-muted); font-size: var(--fs-md); }
.finder-total { flex: none; font-size: var(--fs-lg); font-weight: 900; font-variant-numeric: tabular-nums; }
.finder-hits { display: grid; gap: var(--sp-1); margin: var(--sp-1) 0 var(--sp-3) 48px; }
.finder-hit { display: flex; align-items: center; gap: var(--sp-5); min-height: 44px; box-sizing: border-box; padding: var(--sp-2) var(--sp-6) var(--sp-2) var(--sp-4); border-radius: var(--radius-lg); cursor: pointer; font-size: var(--fs-base); }
.finder-hit:hover { background: var(--surface-parchment); }
.finder-hit.is-active { background: var(--accent); color: var(--accent-text); }
.finder-hit img { flex: none; width: 28px; height: 32px; object-fit: contain; }
.finder-hit span { flex: 1; min-width: 0; }
.finder-hit small { font-size: var(--fs-md); font-weight: 600; }
.finder-hit:not(.is-active) small { color: var(--text-muted); }
.finder-hit b { flex: none; font-weight: 900; font-variant-numeric: tabular-nums; }
.finder-fold { display: flex; align-items: center; gap: var(--sp-3); min-height: 40px; box-sizing: border-box; margin-top: var(--sp-2); padding: var(--sp-2) var(--sp-6); border-radius: var(--radius-lg); color: var(--text-muted); font-size: var(--fs-md); font-weight: 800; cursor: pointer; }
.finder-fold:hover { background: var(--surface-parchment); color: var(--text); }
.finder-fold.is-active { background: var(--accent-soft); color: var(--text); }
.finder-fold svg { flex: none; transition: transform 0.15s ease; }
.finder-fold[aria-expanded="true"] svg { transform: rotate(90deg); }
.finder-row.is-home { min-height: 46px; }
.finder-none + .finder-fold { margin-top: 0; }
@media (prefers-reduced-motion: reduce) { .finder-fold svg { transition: none; } }
.finder-none { margin: 0; padding: var(--sp-10) var(--sp-7); color: var(--text-muted); font-size: var(--fs-base); }
.finder-keys { flex: none; display: flex; flex-wrap: wrap; gap: var(--sp-2) var(--sp-8); padding: var(--sp-4) var(--sp-7); border-top: 1px solid var(--border); background: var(--surface-card); color: var(--text-muted); font-size: var(--fs-md); }
.finder-keys span { display: inline-flex; align-items: center; gap: var(--sp-2); }
.finder-way { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 0 var(--sp-8); align-items: center; width: min(540px, 100%); margin: auto; box-sizing: border-box; padding: var(--sp-8); background: var(--surface-bright); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-3xl); box-shadow: var(--shadow-3); font: 600 var(--fs-base)/var(--lh-normal) var(--font-ui); }
.finder-way > img { width: 92px; height: 110px; object-fit: contain; }
.finder-way h2 { margin: 0; font: 800 var(--fs-xl)/var(--lh-tight) var(--font-ui); }
.finder-way p { margin: var(--sp-2) 0 0; color: var(--text-muted); }
.finder-way-actions { display: flex; flex-wrap: wrap; gap: var(--sp-4); margin-top: var(--sp-6); }
.finder-way-actions button { min-height: 40px; padding: 0 var(--sp-8); border: 1px solid var(--border-strong); border-radius: var(--radius-xl); background: var(--surface-bright); color: var(--text); font: 800 var(--fs-base) var(--font-ui); cursor: pointer; }
.finder-way-actions button:hover { background: var(--surface-parchment); }
.finder-way-actions button.is-go { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.finder-way-actions button.is-go:hover { background: var(--accent-hover); }
.finder-shade :focus-visible:not(input) { outline: 2px solid var(--c-sky-57); outline-offset: 2px; }
@media (hover: none), (max-width: 480px) { .finder-keys { display: none; } }
@media (max-width: 480px) {
  .finder-shade { padding-top: calc(8px + var(--safe-t, 0px)); }
  .finder-hits { margin-left: var(--sp-6); }
  .finder-way { grid-template-columns: 64px minmax(0, 1fr); }
  .finder-way > img { width: 64px; height: 84px; }
}
@media (max-height: 480px) { .finder-shade { padding-top: calc(6px + var(--safe-t, 0px)); } .finder { max-height: 100%; } .finder-keys { display: none; } }
`;

const GLASS = '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13 13 4 4"/></svg>';
/** " · in this room" after a place at home that is where you stand. */
const inRoom = (place) => (place.here && place.zone !== 'you' ? ` · ${T.inRoom}` : '');
const CHEVRON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
/** #1529: where the "In your home" group's open or closed is kept on this device. */
export const FINDER_HOME_KEY = 'groddle.finderHomeOpen';
const pageStorage = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** The group's kept choice: closed unless opened before (nothing stored, no storage, storage that throws). */
export function loadFinderHomeOpen(storage = pageStorage()) {
  try { return storage?.getItem(FINDER_HOME_KEY) === 'on'; } catch { return false; }
}
export function saveFinderHomeOpen(on, storage = pageStorage()) {
  try { storage?.setItem(FINDER_HOME_KEY, on ? 'on' : 'off'); } catch { /* the choice just won't be remembered */ }
}
const CROSS = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';

/**
 * @param {{
 *   doc?: Document,
 *   read: () => { places: object[], stacks: object[] },   what you keep now (read as the window opens)
 *   onPick: (pick: { item?: object, hit?: object, thing?: object, place: object }, how: { keys: boolean }) => void,
 *   setData?: (key: string, value: string) => void,
 *   storage?: Storage|null,   where the "In your home" group's open or closed is kept (this device's localStorage)
 * }} opts
 */
export function createFinderWindow({ doc = globalThis.document, read, onPick, setData = () => {}, storage = pageStorage() } = {}) {
  const el = (tag, attrs = {}, ...kids) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) node.setAttribute(k, v === true ? '' : String(v));
    node.append(...kids.filter((k) => k != null && k !== ''));
    return node;
  };
  let shade = null;
  let input = null;
  let list = null;
  let chips = null;
  let opener = null;
  let data = { places: [], stacks: [], home: [] };
  let homeOpen = loadFinderHomeOpen(storage);
  let query = '';
  let zone = '';
  let rows = [];
  let active = 0;
  let hit = 0;
  let view = '';
  let pointer = '';

  function shell() {
    if (doc.head && !doc.getElementById('finder-css')) {
      const style = el('style', { id: 'finder-css' });
      style.textContent = STYLE;
      doc.head.append(style);
    }
    if (shade) return;
    shade = el('div', { class: 'finder-shade', hidden: true, 'data-finder-shade': '' });
    shade.addEventListener('pointerdown', (e) => { if (e.target === shade) close(); });
    // The window keeps every key: none of them walks, jumps or opens a panel behind it.
    shade.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (view === 'find' && e.target === input) fieldKey(e);
      else if (e.key === 'Tab') keepTab(e);
    });
    (doc.getElementById('game-root') || doc.body).append(shade);
  }

  /** Tab stays among the window's own buttons. */
  function keepTab(e) {
    const all = [...shade.querySelectorAll('input, button')].filter((b) => b.getClientRects().length);
    const at = all.indexOf(doc.activeElement);
    const next = all[(at + (e.shiftKey ? all.length - 1 : 1)) % all.length];
    if (!next) return;
    e.preventDefault();
    next.focus();
  }

  function open() {
    shell();
    if (shade.hidden) opener = doc.activeElement;
    data = read();
    zone = '';
    view = 'find';
    const close1 = el('button', { type: 'button', class: 'finder-x', 'aria-label': T.close, 'data-finder-close': '' });
    close1.innerHTML = CROSS;
    close1.addEventListener('click', () => close());
    input = el('input', { id: 'finder-input', type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list', 'aria-controls': 'finder-list', 'aria-label': T.title, placeholder: T.placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go', 'data-finder-input': '', 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '', 'data-form-type': 'other' });
    input.value = query;
    input.addEventListener('input', () => { query = input.value; active = 0; hit = 0; draw(); });
    const field = el('div', { class: 'finder-field' });
    field.innerHTML = GLASS;
    field.append(input, close1);
    chips = el('div', { class: 'finder-zones', role: 'group', 'aria-label': 'Where to look' });
    list = el('div', { class: 'finder-list', id: 'finder-list', role: 'listbox', 'aria-label': 'Results' });
    const keys = el('div', { class: 'finder-keys', 'aria-hidden': 'true' });
    for (const [caps, text] of [[['↑', '↓'], 'item'], [['←', '→'], 'place'], [['Enter'], 'show me'], [['Tab'], 'where to look']]) {
      keys.append(el('span', {}, ...caps.map((k) => el('kbd', { class: 'kcap' }, k)), text));
    }
    const win = el('section', { class: 'finder', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.title, 'data-finder': '' }, field, chips, list, keys);
    // A press on a row or a chip leaves the keys in the field.
    win.addEventListener('mousedown', (e) => { if (e.target !== input) e.preventDefault(); });
    list.addEventListener('click', (e) => {
      const h = e.target?.closest?.('[data-finder-hit]');
      const row = e.target?.closest?.('[data-finder-row]');
      if (h) return pick(active, Number(h.getAttribute('data-finder-hit')), false);
      if (!row) return undefined;
      const i = Number(row.getAttribute('data-finder-row'));
      if (rows[i]?.item?.hits.length > 1) {
        if (i !== active) { active = i; hit = 0; draw(); }
        return undefined;
      }
      return pick(i, 0, false);
    });
    // The mouse lights the place under it, once it has moved (a list drawn under a still mouse does not).
    list.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const at = `${e.clientX},${e.clientY}`;
      const moved = pointer && pointer !== at;
      pointer = at;
      const h = moved ? e.target?.closest?.('[data-finder-hit]') : null;
      if (h && Number(h.getAttribute('data-finder-hit')) !== hit) { hit = Number(h.getAttribute('data-finder-hit')); light(); }
    });
    pointer = '';
    shade.replaceChildren(win);
    shade.hidden = false;
    active = 0;
    hit = 0;
    setData('finderOpen', 'find');
    draw();
    input.focus({ preventScroll: true });
    input.select?.();
    return true;
  }

  function name(label) {
    const out = el('span', { class: 'finder-name' });
    for (const [part, on] of packSearchMarks(label, query)) out.append(on ? el('mark', {}, part) : part);
    return out;
  }

  function draw() {
    const q = query.trim();
    const items = finderItems(data.stacks, data.places, q, { zone });
    const places = finderPlaces(data.places, q, { zone });
    const home = finderHomeItems(data.home, q, { zone });
    const stored = items.length + places.length;
    rows = [...items.map((item) => ({ item })), ...places.map((place) => ({ place }))];
    if (home.length) rows.push({ fold: home.length }, ...(homeOpen ? home.map((thing) => ({ home: thing })) : []));
    active = Math.max(0, Math.min(rows.length - 1, active));
    const zones = finderZones(data.places);
    chips.hidden = zones.length < 2;
    chips.replaceChildren(...[{ id: '', label: T.all }, ...zones].map((z) => {
      const b = el('button', { type: 'button', tabindex: '-1', 'aria-pressed': String(z.id === zone), 'data-finder-zone': z.id }, z.label);
      b.addEventListener('click', () => setZone(z.id));
      return b;
    }));
    const out = [];
    if (!stored && home.length) out.push(el('p', { class: 'finder-none', role: 'status' }, T.nothingStored(q)));
    rows.forEach((r, i) => {
      if (r.fold || r.home) return out.push(homeRow(r, i));
      if (r.place && (i === 0 || rows[i - 1].item)) out.push(el('p', { class: 'finder-sec', role: 'presentation' }, q ? T.storage : T.everywhere));
      const on = i === active;
      const label = r.item ? r.item.label : r.place.label;
      const sub = r.item ? finderSub(r.item) : `${finderWhere(r.place)}${inRoom(r.place)} · ${r.place.holds || T.slots(r.place.used, r.place.capacity)}`;
      const total = r.item ? r.item.total.toLocaleString('en-US') : '';
      const row = el('div', { class: 'finder-row', id: `finder-row-${i}`, role: 'option', 'aria-selected': String(on), 'aria-label': `${label}${total ? `, ${total}` : ''}, ${sub}`, 'data-finder-row': i },
        el('img', { src: (r.item || r.place).icon, alt: '' }),
        el('span', { class: 'finder-text' }, name(label), el('span', { class: 'finder-sub' }, sub)),
        total ? el('span', { class: 'finder-total' }, total) : null);
      out.push(row);
      if (on && r.item?.hits.length > 1) {
        out.push(el('div', { class: 'finder-hits', role: 'presentation' }, ...r.item.hits.map((h, j) => el('div', { class: 'finder-hit', id: `finder-hit-${j}`, role: 'option', 'aria-selected': 'false', 'data-finder-hit': j, 'data-finder-place': h.place.key },
          el('img', { src: h.place.icon || r.item.icon, alt: '' }),
          el('span', {}, `${finderHitName(h)} `, el('small', {}, `${finderWhere(h.place)}${inRoom(h.place)}`)),
          el('b', {}, h.count.toLocaleString('en-US'))))));
      }
    });
    if (!rows.length) {
      const zoneLabel = zones.find((z) => z.id === zone)?.label;
      const said = !q ? T.start : q.length < FINDER_MIN_CHARS ? T.oneMore : zoneLabel ? T.nothingHere(q, zoneLabel) : T.nothing(q);
      out.push(el('p', { class: 'finder-none', role: 'status' }, said));
    }
    list.replaceChildren(...out);
    setData('finderQuery', q);
    setData('finderRows', String(stored));
    setData('finderHome', home.length ? `${homeOpen ? 'open' : 'closed'}:${home.length}` : '');
    light();
  }

  /** #1529: the "In your home (3)" row that opens and closes the group, or one thing in it with its room. */
  function homeRow(r, i) {
    const on = i === active;
    if (r.fold) {
      const label = T.home(r.fold);
      const row = el('div', { class: 'finder-fold', id: `finder-row-${i}`, role: 'option', 'aria-selected': String(on), 'aria-expanded': String(homeOpen), 'aria-label': `${label}, ${homeOpen ? 'open' : 'closed'}`, 'data-finder-row': i, 'data-finder-fold': '' });
      row.innerHTML = CHEVRON;
      row.append(el('span', {}, label));
      return row;
    }
    const t = r.home;
    const sub = `${finderWhere(t.place)}${inRoom(t.place)}`;
    const total = t.count.toLocaleString('en-US');
    return el('div', { class: 'finder-row is-home', id: `finder-row-${i}`, role: 'option', 'aria-selected': String(on), 'aria-label': `${t.label}, ${total}, ${sub}`, 'data-finder-row': i, 'data-finder-thing': t.key },
      el('img', { src: t.icon, alt: '' }),
      el('span', { class: 'finder-text' }, name(t.label), el('span', { class: 'finder-sub' }, sub)),
      el('span', { class: 'finder-total' }, total));
  }

  function setHomeOpen(on) {
    if (homeOpen === on) return;
    homeOpen = on;
    saveFinderHomeOpen(on, storage);
    active = Math.max(0, rows.findIndex((r) => r.fold));
    hit = 0;
    draw();
  }

  /** The lit row and, in it, the lit place: the one Enter shows. */
  function light() {
    let lit = null;
    for (const row of list.querySelectorAll('[data-finder-row]')) {
      const on = Number(row.getAttribute('data-finder-row')) === active;
      row.classList.toggle('is-active', on);
      if (on) lit = row;
    }
    for (const h of list.querySelectorAll('[data-finder-hit]')) {
      const on = Number(h.getAttribute('data-finder-hit')) === hit;
      h.classList.toggle('is-active', on);
      h.setAttribute('aria-selected', String(on));
      if (on) lit = h;
    }
    if (lit) {
      input.setAttribute('aria-activedescendant', lit.id);
      (hit ? lit : list.querySelector('.finder-row.is-active') || lit).scrollIntoView?.({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
    setData('finderActive', rows.length ? `${active}:${hit}` : '');
  }

  function setZone(id) {
    zone = id;
    active = 0;
    hit = 0;
    draw();
  }

  function fieldKey(e) {
    if (e.isComposing) return;
    const hits = rows[active]?.item?.hits.length || 0;
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    const take = (fn) => { e.preventDefault(); fn(); };
    const fold = rows[active]?.fold;
    if (fold && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.shiftKey && (atEnd || allPicked()) && homeOpen === (e.key === 'ArrowLeft')) {
      take(() => { caretToEnd(); setHomeOpen(e.key === 'ArrowRight'); });
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      take(() => {
        const next = Math.max(0, Math.min(rows.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
        if (next !== active) { active = next; hit = 0; draw(); }
      });
    } else if (e.key === 'ArrowRight' && hits > 1 && !e.shiftKey && (atEnd || allPicked())) take(() => { caretToEnd(); hit = Math.min(hits - 1, hit + 1); light(); });
    else if (e.key === 'ArrowLeft' && hit > 0 && !e.shiftKey) take(() => { hit -= 1; light(); });
    else if (e.key === 'Enter') take(() => { if (!e.repeat) pick(active, hit, true); });
    else if (e.key === 'Tab') {
      take(() => {
        const ids = ['', ...finderZones(data.places).map((z) => z.id)];
        setZone(ids[(ids.indexOf(zone) + (e.shiftKey ? ids.length - 1 : 1)) % ids.length]);
      });
    }
  }
  /** The words are all selected as the window opens with the last search in it: the arrows still move the places. */
  const allPicked = () => input.selectionStart === 0 && input.selectionEnd === input.value.length;
  const caretToEnd = () => input.setSelectionRange?.(input.value.length, input.value.length);

  function pick(i, j, keys) {
    const r = rows[i];
    if (!r) return false;
    if (r.fold) {
      setHomeOpen(!homeOpen);
      return true;
    }
    if (r.home) {
      close({ focus: false });
      onPick({ thing: r.home, place: r.home.place }, { keys });
      return true;
    }
    const h = r.item ? r.item.hits[j] || r.item.hits[0] : null;
    close({ focus: false });
    onPick(r.item ? { item: r.item, hit: h, place: h.place } : { place: r.place }, { keys });
    return true;
  }

  /**
   * A thing that is somewhere else: what and how many, where it is, the trip there (`go`: { label, run }), and
   * Look inside (`look`: run) or the line that says what would let you (`note`).
   */
  function showWay({ icon, title, where, note = '', go = null, look = null }) {
    shell();
    if (shade.hidden) opener = doc.activeElement;
    view = 'way';
    const act = (attrs, label, run) => {
      const b = el('button', { type: 'button', ...attrs }, label);
      b.addEventListener('click', () => {
        close({ focus: !run });
        run?.();
      });
      return b;
    };
    const actions = el('div', { class: 'finder-way-actions' },
      go ? act({ class: 'is-go', 'data-finder-go': '' }, go.label, go.run) : null,
      look ? act({ 'data-finder-look': '' }, T.look, look) : null,
      act({ 'data-finder-shut': '' }, T.shut));
    shade.replaceChildren(el('section', { class: 'finder-way', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, 'data-finder-way': '' },
      el('img', { src: icon, alt: '' }),
      el('div', {}, el('h2', {}, title), el('p', {}, where), note ? el('p', { 'data-finder-note': '' }, note) : null, actions)));
    shade.hidden = false;
    setData('finderOpen', 'way');
    actions.querySelector('button')?.focus({ preventScroll: true });
  }

  function close({ focus = true } = {}) {
    if (!shade || shade.hidden) return false;
    shade.hidden = true;
    shade.replaceChildren();
    view = '';
    input = null;
    setData('finderOpen', '');
    if (focus) focusBack(opener, { doc });
    opener = null;
    return true;
  }

  return { open, close, showWay, isOpen: () => Boolean(view), view: () => view, _type: (text) => { input.value = text; query = text; active = 0; hit = 0; draw(); } };
}
