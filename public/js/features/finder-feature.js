/**
 * Resource Finder (Groddle__Resource_Finder_design 2026-12-13), for everyone, solo and online, since 2026-12-19
 * (it began in The Testers' Lab behind a feature flag):
 * - Find button in the Map head + Map Find bar + live autocomplete dropdown
 * - Results column (Open from here, Being built with Go to the board, No way from here)
 * - Live count pins & NEAREST badge drawn onto the rendered Hub Map SVG
 * - Route card note ("Metal Rock · 3 here") via mapRoute set { findNote }
 * - Item Info card "Where to find it" hook
 * - Modern, Classic (:root[data-ui="classic"]), and phone bottom-sheet layouts
 */

import { markOff } from '../ui/why-off.js?v=98613a13';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { createFinderDay } from '../finder-day.js?v=530964fe';
import { offMapStreet } from '../map-graph.js?v=7f854de5';
import { MAP_PLACES_URL } from '../map-places.js?v=0c0a15a6';
import { roadsFor } from '../street-graph.js?v=f8e1e050';
import {
  FINDER_DATA_URL,
  FINDER_FEATURE_ID,
  FINDER_TEXT,
  finderCatalogForMap,
  finderCatalogWithDay,
  finderCatalogWithOverrides,
  finderDrawnStreets,
  finderForItem as pureFinderForItem,
  finderMapShows,
  finderThingFromEvent,
  loadFinderHarvests,
  rankFinderStreets,
  recordFinderHarvest,
  searchFinder,
} from '../finder.js?v=6bd8fa75';

let catalog = null;
let catalogPromise = null;
/** The streets the Map draws (finderDrawnStreets); null until map-places.json is in. */
let drawnStreets = null;
/** #1834: the trees' count of the day, the same for everybody online (js/finder-day.js). */
let treeDay = createFinderDay();
treeDay.onChange(() => refreshOpenFind());
let activeThingId = null;
let openOnly = true;
let pickedTsid = null;
let showCount = 5;
let buildingExpanded = false;
let unreachExpanded = false;
let searchText = '';
let dropdownOpen = false;
let listCollapsed = false;
let engineRef = null;
let mapObserver = null;
let svgObserver = null;
let lastRenderedStreet = '';

const STYLE = `
.rf-head-btn {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  padding: 5px 11px; border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface); color: var(--text);
  font: 700 var(--fs-md)/1.2 var(--font-ui, 'Nunito', sans-serif); cursor: pointer;
  white-space: nowrap;
}
.rf-head-btn:hover { background: var(--surface-lilac); }
.rf-head-btn.is-on { background: var(--c-violet-50c); border-color: var(--c-chat-name-3); color: var(--text-inverse); }
.rf-head-btn[hidden] { display: none !important; }

#map-panel .map-card.map-hub > .rf-bar,
.rf-bar {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  flex: 0 0 auto !important; min-height: auto !important; overflow: visible !important;
  margin: 0 0 6px; padding: 8px 12px; border-radius: 12px;
  background: var(--surface-card); color: var(--c-mauve-27);
  border: 1px solid color-mix(in srgb, var(--c-violet-44) 18%, transparent);
  font-family: var(--font-ui, 'Nunito', sans-serif); position: relative; z-index: calc(var(--z-hud) + 18);
}
#map-panel .map-card.map-hub > .rf-bar[hidden],
.rf-bar[hidden] { display: none !important; }
.rf-search-wrap { position: relative; flex: 1 1 220px; min-width: 180px; max-width: 340px; }
.rf-search-input {
  width: 100%; box-sizing: border-box; padding: 7px 12px; border-radius: 999px;
  border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 28%, transparent); background: var(--surface-bright); color: var(--c-mauve-27);
  font: 700 var(--fs-md)/1.2 var(--font-ui, 'Nunito', sans-serif);
}
.rf-search-input:focus { outline: 2px solid var(--c-violet-55d); border-color: var(--c-violet-50c); }
.rf-dropdown {
  position: fixed; z-index: var(--z-dev); box-sizing: border-box; pointer-events: auto;
  background: var(--surface-bright); border-radius: 14px; border: 1px solid color-mix(in srgb, var(--c-violet-44) 28%, transparent);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--c-navy-16) 30%, transparent); overflow-y: auto; overflow-x: hidden;
  font-family: var(--font-ui, 'Nunito', sans-serif);
}
.rf-drop-head {
  padding: 6px 12px; font-size: var(--fs-xs); font-weight: 800; letter-spacing: 0.05em;
  text-transform: uppercase; color: var(--c-mauve-56); background: var(--surface-card);
}
.rf-drop-row {
  width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 12px;
  border: 0; border-bottom: 1px solid color-mix(in srgb, var(--c-violet-44) 8%, transparent); background: transparent;
  text-align: left; cursor: pointer; font: inherit; color: var(--c-mauve-27);
}
.rf-drop-row:hover { background: var(--surface-lilac); }
.rf-drop-row img { width: 26px; height: 26px; object-fit: contain; flex: 0 0 26px; }
.rf-drop-row strong { display: block; font-size: var(--fs-md); font-weight: 800; }
.rf-drop-row small { display: block; font-size: var(--fs-xs); color: var(--c-mauve-49); }
.rf-drop-empty { padding: 10px 12px; font-size: var(--fs-sm); color: var(--c-mauve-44); }

.rf-active-info { display: flex; align-items: center; gap: 9px; flex: 1 1 200px; min-width: 0; }
.rf-active-info img { width: 28px; height: 28px; object-fit: contain; flex: 0 0 28px; }
.rf-active-info strong { display: block; font-size: var(--fs-base); font-weight: 900; line-height: 1.15; }
.rf-active-info small { display: block; font-size: var(--fs-xs); color: var(--c-mauve-49); }
.rf-nearest-btn {
  padding: 6px 13px; border-radius: 999px; border: 0; background: var(--c-violet-50c); color: var(--text-inverse);
  font: 800 var(--fs-sm)/1.2 var(--font-ui, 'Nunito', sans-serif); cursor: pointer; white-space: nowrap;
}
.rf-nearest-btn:hover { background: var(--c-violet-55d); }
.rf-toggle {
  display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-sm); font-weight: 800;
  color: var(--c-mauve-36); cursor: pointer; user-select: none; white-space: nowrap;
}
.rf-x {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  margin-left: auto; padding: 6px 12px; border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--c-violet-44) 28%, transparent);
  background: var(--surface-lilac); color: var(--c-violet-40b);
  font: 800 var(--fs-sm)/1.2 var(--font-ui, 'Nunito', sans-serif);
  cursor: pointer; white-space: nowrap;
}
.rf-x:hover {
  background: color-mix(in srgb, var(--c-violet-44) 16%, var(--surface-lilac));
  border-color: color-mix(in srgb, var(--c-violet-44) 42%, transparent);
}
.rf-x:focus-visible { outline: 2px solid var(--c-violet-55d); outline-offset: 1px; }

#map-panel .map-card.map-hub > .rf-list,
.rf-list {
  position: absolute; left: 12px; top: 12px; width: 258px; z-index: calc(var(--z-hud) + 14);
  flex: none !important; min-height: 0 !important;
  display: flex; flex-direction: column; overflow: hidden !important;
  background: color-mix(in srgb, var(--surface-card) 96%, transparent); color: var(--c-mauve-27);
  border-radius: 14px; border: 1px solid color-mix(in srgb, var(--c-violet-44) 24%, transparent);
  box-shadow: 0 12px 34px color-mix(in srgb, var(--c-navy-16) 28%, transparent);
  font-family: var(--font-ui, 'Nunito', sans-serif);
}
#map-panel .map-card.map-hub > .rf-list.is-collapsed,
.rf-list.is-collapsed {
  width: auto !important; height: auto !important; border-radius: 999px;
}
.rf-list-pill-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px;
  border: 0; background: transparent; color: var(--c-mauve-27); cursor: pointer;
  font: 800 var(--fs-sm)/1.2 var(--font-ui, 'Nunito', sans-serif);
}
.rf-list-collapse {
  border: 0; background: transparent; color: var(--c-mauve-49); cursor: pointer;
  font: 800 var(--fs-sm)/1 var(--font-ui, 'Nunito', sans-serif); padding: 2px 5px; border-radius: 6px;
}
.rf-list-collapse:hover { background: color-mix(in srgb, var(--c-violet-44) 12%, transparent); color: var(--c-mauve-27); }
#map-panel .map-card.map-hub > .rf-list[hidden],
.rf-list[hidden] { display: none !important; }
/* #1648 (The Catface): the list (and its Results pill) stood over an open Shortcuts or Places dropdown and hid
   the home buttons; it steps aside while one is open and comes back when it closes. */
#map-panel .map-card.map-hub:has(.map-extras[open], .map-places[open]) > .rf-list { display: none !important; }
.rf-list-scroll { flex: 1; overflow-y: auto; padding: 10px 12px; }
.rf-sec-head {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  margin: 8px 0 6px; font-size: var(--fs-xs); font-weight: 900; letter-spacing: 0.05em;
  text-transform: uppercase; color: var(--c-mauve-49);
}
.rf-sec-head:first-child { margin-top: 0; }
.rf-sec-head button {
  border: 0; background: none; color: var(--c-violet-50c); font: 800 var(--fs-xs) var(--font-ui, sans-serif);
  cursor: pointer; padding: 0;
}
.rf-count-pill {
  padding: 1px 7px; border-radius: 999px; background: var(--surface-lilac); color: var(--c-violet-40b);
  font-size: var(--fs-xs); font-weight: 800;
}
.rf-row {
  padding: 8px 9px; border-radius: 10px; border: 1px solid transparent;
  cursor: pointer; transition: background 0.12s ease;
}
.rf-row:hover { background: var(--surface-card); }
.rf-row.is-picked { background: var(--surface-lilac); border-color: color-mix(in srgb, var(--c-violet-50c) 35%, transparent); }
.rf-row-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.rf-row-name { font-size: var(--fs-md); font-weight: 800; color: var(--c-mauve-23); }
.rf-row-sub { font-size: var(--fs-xs); color: var(--c-mauve-49); margin-top: 1px; }
.rf-hop-chip {
  flex: 0 0 auto; padding: 2px 8px; border-radius: 999px; font-size: var(--fs-xs); font-weight: 800;
  background: var(--surface-moss); color: var(--text-moss); white-space: nowrap;
}
.rf-hop-chip.is-build { background: var(--c-slate-96); color: var(--c-blue-46); }
.rf-hop-chip.is-here { background: var(--c-yellow-96); color: var(--c-umber-40); }
.rf-nearest-tag {
  display: inline-block; margin-left: 5px; padding: 1px 6px; border-radius: 4px;
  background: var(--c-yellow-91); color: var(--c-umber-36); font-size: var(--fs-2xs); font-weight: 900; vertical-align: middle;
}
.rf-harvest-badge {
  display: inline-flex; align-items: center; gap: 3px; margin-left: 5px;
  padding: 1px 6px; border-radius: 999px; font-size: var(--fs-2xs); font-weight: 800; vertical-align: middle;
}
.rf-harvest-badge.is-done { background: var(--surface-lilac); color: var(--c-mauve-49); }
.rf-stop-badge {
  display: inline-flex; align-items: center; margin-left: 5px;
  padding: 1px 6px; border-radius: 999px; background: var(--c-yellow-91); color: var(--c-umber-36);
  font-size: var(--fs-2xs); font-weight: 900; vertical-align: middle;
}
.rf-row.is-harvested { opacity: 0.72; }
.rf-row.is-harvested .rf-row-name { color: var(--c-violet-45); }
.rf-drop-head.is-sticky { position: sticky; top: 0; z-index: var(--z-raised); }
.rf-row-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.rf-btn {
  padding: 5px 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--c-violet-44) 24%, transparent);
  background: var(--surface-bright); color: var(--c-mauve-27); font: 800 var(--fs-xs)/1.2 var(--font-ui, sans-serif); cursor: pointer;
}
.rf-btn.primary { background: var(--c-violet-50c); border-color: var(--c-chat-name-3); color: var(--text-inverse); }
.rf-btn:disabled { opacity: 0.5; cursor: default; }
.rf-reason { margin-top: 4px; font-size: var(--fs-xs); color: var(--c-mauve-56); }
.rf-more-btn {
  border: 0; background: none; color: var(--c-violet-50c); font: 800 var(--fs-sm) var(--font-ui, sans-serif);
  text-decoration: underline; cursor: pointer; padding: 6px 2px;
}
.rf-foot {
  padding: 7px 12px; font-size: var(--fs-xs); color: var(--c-mauve-56); border-top: 1px solid color-mix(in srgb, var(--c-violet-44) 12%, transparent);
  background: var(--surface-card);
}
.rf-empty-open {
  padding: 9px 10px; border-radius: 10px; background: var(--surface-card); color: var(--c-brown-42b);
  font-size: var(--fs-sm); line-height: 1.4; margin-bottom: 8px;
}

/* Item Info card "Where to find it" block (Mockup 6) */
.item-info-finder {
  margin: 10px 0 12px; padding: 11px 13px; border-radius: 12px;
  background: var(--surface-moss); border: 1px solid var(--c-lime-87); color: var(--c-lime-31);
  font-family: var(--font-ui, 'Nunito', sans-serif);
}
.item-info-finder strong.rf-card-h { display: block; font-size: var(--fs-md); font-weight: 900; margin-bottom: 3px; }
.item-info-finder p { margin: 0 0 8px; font-size: var(--fs-sm); line-height: 1.4; }
.item-info-finder .rf-card-actions { display: flex; flex-wrap: wrap; gap: 7px; }

/* Classic skin overrides */
:root[data-ui="classic"] .rf-bar, :root.ui-classic .rf-bar {
  background: var(--c-grey-94); border-bottom: 1px solid var(--c-grey-69); font-family: Arial, sans-serif;
}
:root[data-ui="classic"] .rf-list, :root.ui-classic .rf-list {
  background: var(--c-grey-94); border: 2px solid var(--c-sand-63); border-radius: 4px; font-family: Arial, sans-serif;
}
:root[data-ui="classic"] .rf-row-name, :root.ui-classic .rf-row-name { color: var(--c-blue-46); text-decoration: underline; }
:root[data-ui="classic"] .rf-nearest-btn, :root.ui-classic .rf-nearest-btn,
:root[data-ui="classic"] .rf-btn.primary, :root.ui-classic .rf-btn.primary {
  background: var(--c-blue-56b); border-color: var(--c-slate-48); border-radius: 4px;
}
:root[data-ui="classic"] .rf-x, :root.ui-classic .rf-x {
  background: var(--surface-bright); border-color: var(--c-grey-69); color: var(--c-mauve-27); border-radius: 4px;
}

/* Phone bottom sheet */
@media (max-width: 680px) {
  .rf-bar { gap: 8px; padding: 8px 10px; }
  .rf-search-wrap { flex: 1 1 160px; min-width: 140px; max-width: none; }
  .rf-x { padding: 6px 11px; }
  /* The ID rule above outranks a bare .rf-list: without it the sheet sat at the top, over the Find bar. */
  #map-panel .map-card.map-hub > .rf-list,
  .rf-list {
    left: 6px; right: 6px; width: auto; top: auto; bottom: 6px; max-height: 46vh;
  }
  .rf-row-actions { flex-direction: column; }
  .rf-row-actions .rf-btn { width: 100%; }
}
`;

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('resource-finder-style')) return;
  const s = document.createElement('style');
  s.id = 'resource-finder-style';
  s.textContent = STYLE;
  document.head.appendChild(s);
}

const isOnline = (engine) => engine?.mode === 'multiplayer';

/** A new day's count came in: an open Find shows it. */
function refreshOpenFind() {
  if (activeThingId && engineRef && mapPanel()?.hidden === false) renderFindUi(engineRef);
}

/** The catalog, kept to the streets the Map shows (finderCatalogForMap; the Map's drawn streets from map-places.json). */
export async function ensureFinderCatalog() {
  if (isOnline(engineRef)) await treeDay.ready();
  if (catalog) return catalog;
  if (!catalogPromise) {
    const json = (url) => fetchRetry(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    catalogPromise = Promise.all([json(FINDER_DATA_URL), json(MAP_PLACES_URL)])
      .then(([d, places]) => {
        drawnStreets = places ? finderDrawnStreets(places) : null;
        catalog = d ? finderCatalogForMap(d, drawnStreets, getStreetIndex(engineRef)) : null;
        return catalog;
      })
      .catch(() => null);
  }
  return catalogPromise;
}

function getStreetIndex(engine) {
  return engine?.streetIndex || globalThis.__streetIndex || null;
}

/** #1837: base catalog with completed street-upgrade ecology overrides applied; #1834: online, its trees as the day's count has them. */
function effectiveCatalog(engine) {
  if (!catalog) return null;
  const overrides = engine?.query?.('finderEcologyOverrides', engine) || null;
  const cat = overrides ? finderCatalogWithOverrides(catalog, overrides) : catalog;
  const day = isOnline(engine) ? treeDay.current() : null;
  if (!day) return cat;
  const meta = getStreetIndex(engine)?.streets || {};
  return finderCatalogWithDay(cat, day.streets, (t) => Boolean(drawnStreets && finderMapShows(t, drawnStreets, String(meta[t]?.hubId || ''))));
}

/**
 * #1489: Resolve the playable road street to rank distances from:
 * 1. Feature-provided `mapStreet` (subway stations/cars, Testers' Lab / Weird Door rooms)
 * 2. Home way out (`homeWayOut()` for own homes, visited `MPH_*` homes, Group Halls;
 *    or `homeContext().wayOut` when `homeContext().inHome` is true)
 * 3. Current `engine.streetTsid`
 * 4. Off-map parent road street (`offMapStreet` for apartment lobbies, tower floors, quarters, treehouse blocks)
 */
export function currentStartTsid(engine) {
  const spot = engine?.query?.('mapStreet', engine) || null;
  const wayOut = engine?.homeWayOut?.() || null;
  const homeCtx = engine?.homeContext?.() || null;
  const raw = spot?.tsid
    || wayOut?.tsid
    || (homeCtx?.inHome ? homeCtx.wayOut?.tsid : '')
    || engine?.streetTsid
    || '';
  if (!raw) return '';
  return offMapStreet(raw)?.tsid || raw;
}

function boardInfoFor(engine, tsid) {
  const info = engine?.query?.('streetProjectBoard', tsid, engine);
  if (info) return info;
  return null;
}

function rankNow(engine, thingId) {
  const cat = effectiveCatalog(engine);
  if (!cat || !thingId) return null;
  const graph = roadsFor(engine);
  const fromTsid = currentStartTsid(engine);
  const streetIndex = getStreetIndex(engine);
  const harvests = loadFinderHarvests();
  return rankFinderStreets(cat, thingId, {
    graph,
    fromTsid,
    streetIndex,
    boardForStreet: (t) => boardInfoFor(engine, t),
    visitedFn: (t) => (engine?.streetVisitsBefore?.(t) || 0) > 0,
    harvests,
  });
}

/* ------------------------------------------------------------------ */
/* Map UI Injection & Find Mode Rendering                             */
/* ------------------------------------------------------------------ */

/** A Finder row as the Map's street menu hands it to Teleport Here (game.js openMapStreetMenu). */
function mapStreetOf(row) {
  return { tsid: row.tsid, label: row.label, hubId: row.hubId || '', hubName: row.hubName || '' };
}

/**
 * Teleport Here on a picked row asks what the Map's street menu asks (teleportation-feature mapTeleport
 * 'check': skill, visited, cooldown, energy, travel gates), so the button and the Map agree.
 */
export function finderTeleportCheck(engine, row) {
  const out = engine?.query?.('mapTeleport', 'check', mapStreetOf(row), engine);
  return out && typeof out === 'object' ? out : { ok: false, error: 'You cannot teleport from here.' };
}

function mapPanel() {
  return typeof document !== 'undefined' ? document.getElementById('map-panel') : null;
}

function ensureFindButton(engine) {
  const panel = mapPanel();
  if (!panel) return null;
  ensureStyles();
  let btn = panel.querySelector('[data-rf-head-btn]');
  if (!btn) {
    const head = panel.querySelector('.map-head');
    if (!head) return null;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rf-head-btn';
    btn.dataset.rfHeadBtn = '1';
    btn.title = 'Resource Finder: the nearest rock, tree, animal, shrine or vendor';
    btn.innerHTML = '<span aria-hidden="true">🔍</span><span>Find</span>';
    btn.addEventListener('click', () => {
      if (activeThingId || dropdownOpen) {
        if (!activeThingId && dropdownOpen) closeFindMode(engine);
        else { dropdownOpen = true; renderFindUi(engine); panel.querySelector('.rf-search-input')?.focus(); }
      } else {
        openFindMode(engine);
      }
    });
    const hubPicker = head.querySelector('.map-hub-picker')
      || head.querySelector('#map-hub-select')?.closest('.combobox')
      || head.querySelector('#map-close');
    if (hubPicker && hubPicker.parentElement === head) head.insertBefore(btn, hubPicker);
    else head.appendChild(btn);
  }
  btn.classList.toggle('is-on', Boolean(activeThingId || dropdownOpen));
  return btn;
}

function ensureFindContainers(engine) {
  const panel = mapPanel();
  if (!panel) return {};
  const card = panel.querySelector('.map-card') || panel;
  const canvas = document.getElementById('map-canvas');
  let bar = panel.querySelector('[data-rf-bar]');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'rf-bar';
    bar.dataset.rfBar = '1';
    bar.hidden = true;
    const head = panel.querySelector('.map-head');
    if (head?.nextSibling) head.parentElement.insertBefore(bar, head.nextSibling);
    else card.prepend(bar);
  }
  let list = panel.querySelector('[data-rf-list]');
  if (!list && canvas) {
    const wrap = canvas.parentElement || card;
    if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    list = document.createElement('aside');
    list.className = 'rf-list';
    list.dataset.rfList = '1';
    list.hidden = true;
    wrap.appendChild(list);
  }
  return { panel, bar, list, canvas };
}

function clearDropdown() {
  document.querySelectorAll('.rf-dropdown[data-rf-dropdown]').forEach((n) => n.remove());
}

function positionListOverCanvas(list, canvas) {
  if (!list || list.hidden || !canvas) return;
  if (window.innerWidth <= 680) {
    list.style.top = '';
    list.style.left = '';
    list.style.height = '';
    return;
  }
  const top = Math.max(12, canvas.offsetTop + 10);
  const left = Math.max(12, canvas.offsetLeft + 10);
  list.style.top = `${Math.round(top)}px`;
  list.style.left = `${Math.round(left)}px`;
  if (listCollapsed) {
    list.style.height = '';
    return;
  }
  const h = canvas.offsetHeight > 40 ? Math.max(180, canvas.offsetHeight - 20) : 340;
  list.style.height = `${Math.round(h)}px`;
}

function refitMapSoon() {
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      try { window.dispatchEvent(new Event('resize')); } catch {}
      const panel = mapPanel();
      const list = panel?.querySelector('[data-rf-list]');
      const canvas = document.getElementById('map-canvas');
      if (list && !list.hidden && canvas) positionListOverCanvas(list, canvas);
      const input = panel?.querySelector('.rf-search-input');
      const drop = document.querySelector('.rf-dropdown[data-rf-dropdown]');
      if (input && drop) positionDropdownToInput(drop, input);
    });
  }
}

function positionDropdownToInput(drop, input) {
  if (!drop || !input) return;
  const r = input.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const w = Math.min(Math.max(r.width, 320), vw - 24);
  const left = Math.max(12, Math.min(r.left, vw - w - 12));
  const top = r.bottom + 5;
  const maxH = Math.max(140, Math.min(360, vh - top - 16));
  drop.style.left = `${Math.round(left)}px`;
  drop.style.top = `${Math.round(top)}px`;
  drop.style.width = `${Math.round(w)}px`;
  drop.style.maxHeight = `${Math.round(maxH)}px`;
}

function closeFindMode(engine) {
  activeThingId = null;
  pickedTsid = null;
  dropdownOpen = false;
  searchText = '';
  lastRenderedStreet = '';
  clearDropdown();
  const { bar, list } = ensureFindContainers(engine);
  const wasVisible = Boolean(bar && !bar.hidden);
  if (bar) bar.hidden = true;
  if (list) list.hidden = true;
  clearMapPins();
  ensureFindButton(engine);
  if (wasVisible) refitMapSoon();
}

export async function openFindMode(engine, { thingId = null, query = '' } = {}) {
  if (!engine) return false;
  engineRef = engine;
  await ensureFinderCatalog();
  if (!mapPanel() || mapPanel().hidden) {
    await engine.openMap?.();
  }
  let chosenThing = null;
  if (thingId) {
    chosenThing = thingId;
  } else if (query) {
    searchText = String(query);
    const { hits } = searchFinder(effectiveCatalog(engine), searchText);
    const top = hits[0];
    if (top?.thing?.id) {
      chosenThing = top.thing.id;
    } else {
      activeThingId = null;
      dropdownOpen = true;
    }
  } else {
    dropdownOpen = true;
  }
  ensureFindButton(engine);
  if (chosenThing) {
    selectFinderThing(engine, chosenThing);
  } else {
    renderFindUi(engine);
  }
  if (dropdownOpen) {
    setTimeout(() => mapPanel()?.querySelector('.rf-search-input')?.focus(), 30);
  }
  return true;
}

function setDestinationForRow(engine, row, thing, isBoard = false) {
  const destTsid = isBoard ? row.boardTsid : row.tsid;
  if (!destTsid) return;
  const findNote = isBoard ? `Project board for ${row.label}` : FINDER_TEXT.routeNote(thing, row.count);
  const res = engine.query?.('mapRoute', 'set', { to: destTsid, source: 'player', findNote }, engine);
  // Finding Your Way (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 1): a route the Map took.
  if (res?.ok === true && !isBoard) engine.query?.('findingYourWayDid', 'route', { thingId: thing.id, tsid: destTsid }, engine);
  if (res?.ok !== false) {
    const destName = isBoard ? (row.boardLabel || row.label) : row.label;
    const line = isBoard
      ? `Destination set: ${destName} (board for ${row.label}).`
      : FINDER_TEXT.activitySet(destName, thing.name);
    engine.toast?.(line, 3400);
    engine.pushActivity?.(line);
  }
}

function addStopForRow(engine, row, thing, isBoard = false) {
  const destTsid = isBoard ? row.boardTsid : row.tsid;
  if (!destTsid) return { ok: false };
  const findNote = isBoard ? `Project board for ${row.label}` : FINDER_TEXT.routeNote(thing, row.count);
  const res = engine.query?.('mapRoute', 'addStop', { to: destTsid, source: 'player', findNote }, engine);
  if (res?.ok === false) {
    engine.toast?.(res.error || 'Could not add stop.', res.gated ? 6000 : 3000);
    return res;
  }
  // Finding Your Way (ours): a stop the Map took.
  if (res?.ok === true && !isBoard) engine.query?.('findingYourWayDid', 'route', { thingId: thing.id, tsid: destTsid }, engine);
  const destName = isBoard ? (row.boardLabel || row.label) : row.label;
  const n = res?.stopCount || 1;
  const line = isBoard
    ? (n > 1 ? `Added stop ${n}: ${destName} (board for ${row.label}).` : `Destination set: ${destName} (board for ${row.label}).`)
    : FINDER_TEXT.activityAddStop(n, destName, thing.name);
  engine.toast?.(line, 3400);
  engine.pushActivity?.(line);
  renderFindUi(engine);
  return res || { ok: true };
}

function queuedStopNumber(engine, tsid) {
  const info = engine.query?.('mapRoute', 'stops', null, engine);
  const stops = Array.isArray(info?.stops) ? info.stops : [];
  if (!stops.length) return 0;
  const normTsid = String(tsid || '').replace(/^L/, 'G');
  const idx = stops.findIndex((s) => String(s || '').replace(/^L/, 'G') === normTsid);
  return idx >= 0 ? idx + 1 : 0;
}

function focusStreetOnMap(engine, row) {
  if (!row?.tsid) return;
  if (engine.openMap && row.hubId) {
    engine.openMap(row.hubId, { find: row.tsid });
    setTimeout(() => paintMapPins(engine), 120);
    setTimeout(() => paintMapPins(engine), 380);
  }
}

function selectFinderThing(engine, thingId) {
  activeThingId = thingId;
  dropdownOpen = false;
  pickedTsid = null;
  listCollapsed = false;
  showCount = 5;
  buildingExpanded = false;
  unreachExpanded = false;
  const ranked = renderFindUi(engine);
  // Finding Your Way (ours): a thing chosen in the Find.
  engine.query?.('findingYourWayDid', 'search', { thingId }, engine);
  // If the currently viewed hub has no pins for this thing, jump the Map to the nearest matching hub.
  const painted = document.querySelectorAll('#map-canvas svg .rf-pin').length;
  if (!painted && ranked) {
    const first = ranked.nearest || ranked.open[0] || ranked.building[0];
    if (first?.hubId) focusStreetOnMap(engine, first);
  }
}

function renderDropdown(engine, wrap) {
  clearDropdown();
  if (!dropdownOpen || !catalog) return;
  const input = wrap?.querySelector('.rf-search-input');
  const panel = mapPanel();
  if (!input || !panel || panel.hidden) return;
  const isBlank = !searchText.trim();
  const { hits, didYouMean } = searchFinder(effectiveCatalog(engine), searchText);
  const drop = document.createElement('div');
  drop.className = 'rf-dropdown';
  drop.dataset.rfDropdown = '1';

  if (!hits.length) {
    const head = document.createElement('div');
    head.className = 'rf-drop-head';
    head.textContent = FINDER_TEXT.thingsGroup;
    drop.appendChild(head);
    const empty = document.createElement('div');
    empty.className = 'rf-drop-empty';
    empty.textContent = FINDER_TEXT.noMatch(searchText.trim(), didYouMean?.name);
    if (didYouMean) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rf-more-btn';
      btn.style.display = 'block';
      btn.textContent = `Find ${didYouMean.name}`;
      btn.onclick = () => selectFinderThing(engine, didYouMean.id);
      empty.appendChild(btn);
    }
    drop.appendChild(empty);
  } else {
    let lastKind = null;
    if (!isBlank) {
      const head = document.createElement('div');
      head.className = 'rf-drop-head';
      head.textContent = FINDER_TEXT.thingsGroup;
      drop.appendChild(head);
    }
    for (const h of hits) {
      if (isBlank && h.thing?.kind && h.thing.kind !== lastKind) {
        lastKind = h.thing.kind;
        const head = document.createElement('div');
        head.className = 'rf-drop-head is-sticky';
        head.textContent = lastKind;
        drop.appendChild(head);
      }
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'rf-drop-row';
      if (h.type === 'made') {
        row.innerHTML = `<img src="${h.icon}" alt="" /><div><strong>${h.name} · Made</strong><small>Made, not found: ${h.how}${h.thing ? ` · Find ${h.thing.name} instead` : ''}</small></div>`;
        row.onclick = () => {
          if (h.thing) selectFinderThing(engine, h.thing.id);
        };
      } else if (h.type === 'item') {
        row.innerHTML = `<img src="${h.icon}" alt="" /><div><strong>${h.itemName}</strong><small>${h.thing.verb} from ${h.thing.name} · on ${h.thing.streets.length} streets</small></div>`;
        row.onclick = () => selectFinderThing(engine, h.thing.id);
      } else {
        const th = h.thing;
        const givesTxt = th.gives?.length ? `${th.verb} for ${th.gives.map((g) => g.name).join(', ')} · ` : `${th.verb} · `;
        row.innerHTML = `<img src="${th.icon}" alt="" /><div><strong>${th.name}</strong><small>${givesTxt}on ${th.streets.length} streets</small></div>`;
        row.onclick = () => selectFinderThing(engine, th.id);
      }
      drop.appendChild(row);
    }
  }
  panel.appendChild(drop);
  positionDropdownToInput(drop, input);
}

function renderFindUi(engine) {
  const { bar, list, canvas } = ensureFindContainers(engine);
  if (!bar) return;
  ensureFindButton(engine);

  const wasBarHidden = bar.hidden;
  const showBar = Boolean(activeThingId || dropdownOpen);
  bar.hidden = !showBar;
  if (!showBar) {
    clearDropdown();
    if (list) list.hidden = true;
    clearMapPins();
    if (!wasBarHidden) refitMapSoon();
    return;
  }

  const ranked = activeThingId ? rankNow(engine, activeThingId) : null;
  if (ranked?.thing) lastRenderedStreet = currentStartTsid(engine);
  bar.replaceChildren();

  // Search box (always accessible in Find bar)
  const searchWrap = document.createElement('div');
  searchWrap.className = 'rf-search-wrap';
  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'rf-search-input';
  input.placeholder = FINDER_TEXT.placeholder;
  input.value = searchText;
  input.setAttribute('aria-label', FINDER_TEXT.placeholder);
  input.addEventListener('focus', () => { dropdownOpen = true; renderDropdown(engine, searchWrap); });
  input.addEventListener('input', (e) => {
    searchText = e.target.value;
    dropdownOpen = true;
    renderDropdown(engine, searchWrap);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeFindMode(engine); }
  });
  searchWrap.appendChild(input);
  bar.appendChild(searchWrap);
  // Position dropdown after bar lays out (and immediately so sync queries/tests see it).
  renderDropdown(engine, searchWrap);
  if (wasBarHidden) refitMapSoon();

  if (ranked?.thing) {
    const th = ranked.thing;
    const info = document.createElement('div');
    info.className = 'rf-active-info';
    info.innerHTML = `<img src="${th.icon}" alt="" /><div><strong>${th.name}</strong><small>${FINDER_TEXT.summary(ranked.totalStreets, ranked.totalRegions, ranked.open.length)}</small></div>`;
    bar.appendChild(info);

    if (ranked.nearest) {
      const nBtn = document.createElement('button');
      nBtn.type = 'button';
      nBtn.className = 'rf-nearest-btn';
      nBtn.dataset.rfNearest = ranked.nearest.tsid;
      nBtn.textContent = `Nearest: ${ranked.nearest.label} · ${FINDER_TEXT.hops(ranked.nearest.hops)}`;
      nBtn.onclick = () => {
        pickedTsid = ranked.nearest.tsid;
        // Finding Your Way (ours): Nearest picks the street as it sets the route.
        engine.query?.('findingYourWayDid', 'pick', { thingId: th.id, tsid: pickedTsid }, engine);
        setDestinationForRow(engine, ranked.nearest, th, false);
        focusStreetOnMap(engine, ranked.nearest);
        renderFindUi(engine);
      };
      bar.appendChild(nBtn);
    }

    const tog = document.createElement('label');
    tog.className = 'rf-toggle';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = openOnly;
    cb.onchange = () => { openOnly = cb.checked; renderFindUi(engine); };
    tog.append(cb, document.createTextNode(FINDER_TEXT.openOnly));
    bar.appendChild(tog);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'rf-x';
  closeBtn.setAttribute('aria-label', 'Close Find mode');
  closeBtn.textContent = FINDER_TEXT.exitFind;
  closeBtn.onclick = () => closeFindMode(engine);
  bar.appendChild(closeBtn);

  // Results column
  if (!list) return;
  if (!ranked?.thing) {
    list.hidden = true;
    clearMapPins();
    return;
  }
  list.hidden = false;
  list.classList.toggle('is-collapsed', listCollapsed);
  if (listCollapsed) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rf-list-pill-btn';
    btn.textContent = `Results (${ranked.open.length}) ▸`;
    btn.onclick = () => { listCollapsed = false; renderFindUi(engine); };
    list.replaceChildren(btn);
    positionListOverCanvas(list, canvas);
    paintMapPins(engine, ranked);
    return ranked;
  }
  const scroll = document.createElement('div');
  scroll.className = 'rf-list-scroll';
  const th = ranked.thing;

  // Section 1: Open from here
  const openHead = document.createElement('div');
  openHead.className = 'rf-sec-head';
  openHead.innerHTML = `<span>${FINDER_TEXT.openSection} <span class="rf-count-pill">${ranked.open.length}</span></span>`;
  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.className = 'rf-list-collapse';
  hideBtn.title = 'Hide list to view the map';
  hideBtn.textContent = 'Hide ◂';
  hideBtn.onclick = () => { listCollapsed = true; renderFindUi(engine); };
  openHead.appendChild(hideBtn);
  scroll.appendChild(openHead);

  if (!ranked.open.length) {
    const firstBuild = ranked.building[0];
    const empty = document.createElement('div');
    empty.className = 'rf-empty-open';
    empty.textContent = FINDER_TEXT.noneOpen(th, firstBuild?.blockerLabel || '');
    if (firstBuild?.boardTsid) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rf-btn primary';
      b.style.marginTop = '6px';
      b.textContent = `Go to board on ${firstBuild.boardLabel || firstBuild.label}`;
      b.onclick = () => setDestinationForRow(engine, firstBuild, th, true);
      empty.appendChild(document.createElement('br'));
      empty.appendChild(b);
    }
    scroll.appendChild(empty);
    buildingExpanded = true;
  } else {
    const visible = ranked.open.slice(0, showCount);
    visible.forEach((row, idx) => {
      const isPicked = pickedTsid === row.tsid;
      const isDone = row.harvestStatus === 'harvested';
      const el = document.createElement('div');
      el.className = `rf-row${isPicked ? ' is-picked' : ''}${isDone ? ' is-harvested' : ''}`;
      el.dataset.rfRow = row.tsid;
      if (row.harvestStatus) el.dataset.rfHarvest = row.harvestStatus;
      const badge = idx === 0 && !row.here ? `<span class="rf-nearest-tag">${FINDER_TEXT.nearestTag}</span>` : '';
      const stopNum = queuedStopNumber(engine, row.tsid);
      const sBadge = stopNum > 0 ? `<span class="rf-stop-badge" data-rf-stop="${stopNum}">${FINDER_TEXT.stopQueued(stopNum)}</span>` : '';
      const hBadge = row.harvestStatus === 'harvested'
        ? `<span class="rf-harvest-badge is-done">✓ ${FINDER_TEXT.harvestedToday}</span>`
        : '';
      const chipCls = row.here ? 'rf-hop-chip is-here' : 'rf-hop-chip';
      el.innerHTML = `
        <div class="rf-row-top">
          <div>
            <div class="rf-row-name">${row.label}${badge}${sBadge}${hBadge}</div>
            <div class="rf-row-sub">${row.hubName} · ${FINDER_TEXT.countWord(th, row.count)}${row.visited ? ' · Visited' : ''}</div>
          </div>
          <span class="${chipCls}">${FINDER_TEXT.hops(row.hops)}</span>
        </div>`;
      el.onclick = (e) => {
        if (e.target.closest('button')) return;
        pickedTsid = isPicked ? null : row.tsid;
        // Finding Your Way (ours): a row picked.
        if (pickedTsid) engine.query?.('findingYourWayDid', 'pick', { thingId: th.id, tsid: pickedTsid }, engine);
        if (pickedTsid) focusStreetOnMap(engine, row);
        renderFindUi(engine);
      };

      if (isPicked && !row.here) {
        const acts = document.createElement('div');
        acts.className = 'rf-row-actions';
        const setBtn = document.createElement('button');
        setBtn.type = 'button';
        setBtn.className = 'rf-btn primary';
        setBtn.textContent = FINDER_TEXT.setDest;
        setBtn.onclick = () => setDestinationForRow(engine, row, th, false);
        acts.appendChild(setBtn);

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'rf-btn';
        addBtn.dataset.rfAddStop = row.tsid;
        addBtn.textContent = FINDER_TEXT.addStop;
        addBtn.onclick = () => addStopForRow(engine, row, th, false);
        acts.appendChild(addBtn);

        const tele = finderTeleportCheck(engine, row);
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'rf-btn';
        tBtn.textContent = tele.ok && tele.energyCost ? `${FINDER_TEXT.teleportHere} · ${tele.energyCost} energy` : FINDER_TEXT.teleportHere;
        // R60 (why-off): a teleport that can't go says why on the button itself, not only in a hover tooltip.
        if (!tele.ok) markOff(tBtn, tele.error || tele.tooltip || 'You cannot teleport from here.');
        else if (tele.tooltip) tBtn.title = tele.tooltip;
        tBtn.onclick = () => {
          // Finding Your Way (ours): only a teleport that launched.
          if (engine.query?.('mapTeleport', 'go', mapStreetOf(row), engine) === true) engine.query?.('findingYourWayDid', 'teleport', { thingId: th.id, tsid: row.tsid }, engine);
        };
        acts.appendChild(tBtn);

        const infoBtn = document.createElement('button');
        infoBtn.type = 'button';
        infoBtn.className = 'rf-btn';
        infoBtn.textContent = FINDER_TEXT.getInfo;
        infoBtn.onclick = () => engine.openEncyclopedia?.({ section: 'streets', tsid: row.tsid, name: row.label });
        acts.appendChild(infoBtn);

        el.appendChild(acts);
        if (!tele.ok && tele.error) {
          const r = document.createElement('div');
          r.className = 'rf-reason';
          r.textContent = `Teleport Here: ${tele.error}`;
          el.appendChild(r);
        }
      }
      scroll.appendChild(el);
    });

    if (ranked.open.length > showCount) {
      const rem = ranked.open.length - showCount;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'rf-more-btn';
      more.textContent = FINDER_TEXT.showMore(Math.min(5, rem));
      more.onclick = () => { showCount += 5; renderFindUi(engine); };
      scroll.appendChild(more);
    }
  }

  // Section 2: Being built
  if ((!openOnly || !ranked.open.length) && ranked.building.length) {
    const bHead = document.createElement('div');
    bHead.className = 'rf-sec-head';
    bHead.innerHTML = `<span>${FINDER_TEXT.buildingSection} <span class="rf-count-pill">${ranked.building.length}</span></span>`;
    const toggleB = document.createElement('button');
    toggleB.type = 'button';
    toggleB.textContent = buildingExpanded ? 'Fold' : 'Show';
    toggleB.onclick = () => { buildingExpanded = !buildingExpanded; renderFindUi(engine); };
    bHead.appendChild(toggleB);
    scroll.appendChild(bHead);

    if (buildingExpanded) {
      for (const row of ranked.building.slice(0, 12)) {
        const el = document.createElement('div');
        el.className = 'rf-row';
        const sub = row.boardLabel
          ? `Being built: help at its board on ${row.boardLabel}`
          : 'Being built';
        el.innerHTML = `
          <div class="rf-row-top">
            <div>
              <div class="rf-row-name">${row.label}</div>
              <div class="rf-row-sub">${row.hubName} · ${FINDER_TEXT.countWord(th, row.count)}</div>
              <div class="rf-row-sub">${sub}</div>
            </div>
            ${row.hops != null ? `<span class="rf-hop-chip is-build">${FINDER_TEXT.onceBuilt(row.hops)}</span>` : ''}
          </div>`;
        if (row.boardTsid) {
          const acts = document.createElement('div');
          acts.className = 'rf-row-actions';
          const gb = document.createElement('button');
          gb.type = 'button';
          gb.className = 'rf-btn';
          gb.textContent = FINDER_TEXT.goToBoard;
          gb.onclick = () => setDestinationForRow(engine, row, th, true);
          acts.appendChild(gb);
          el.appendChild(acts);
        }
        scroll.appendChild(el);
      }
    }
  }

  // Section 3: No way from here
  if (!openOnly && ranked.unreachable.length) {
    const uHead = document.createElement('div');
    uHead.className = 'rf-sec-head';
    uHead.innerHTML = `<span>${FINDER_TEXT.unreachableSection} <span class="rf-count-pill">${ranked.unreachable.length}</span></span>`;
    const toggleU = document.createElement('button');
    toggleU.type = 'button';
    toggleU.textContent = unreachExpanded ? 'Fold' : 'Show';
    toggleU.onclick = () => { unreachExpanded = !unreachExpanded; renderFindUi(engine); };
    uHead.appendChild(toggleU);
    scroll.appendChild(uHead);

    if (unreachExpanded) {
      for (const row of ranked.unreachable.slice(0, 10)) {
        const el = document.createElement('div');
        el.className = 'rf-row';
        el.innerHTML = `<div class="rf-row-name">${row.label}</div><div class="rf-row-sub">${row.hubName} · ${FINDER_TEXT.countWord(th, row.count)}</div>`;
        scroll.appendChild(el);
      }
    }
  }

  const foot = document.createElement('div');
  foot.className = 'rf-foot';
  const startTsid = currentStartTsid(engine);
  const idxStreets = getStreetIndex(engine)?.streets || {};
  const startLabel = idxStreets[startTsid]?.label || idxStreets[String(startTsid).replace(/^L/, 'G')]?.label || 'here';
  foot.textContent = th.dayCount ? FINDER_TEXT.footerDay(startLabel, treeDay.isToday()) : FINDER_TEXT.footer(startLabel);

  list.replaceChildren(scroll, foot);
  positionListOverCanvas(list, canvas);
  paintMapPins(engine, ranked);
  refitMapSoon();
  return ranked;
}

/* ------------------------------------------------------------------ */
/* Live SVG Map Pins Overlay                                          */
/* ------------------------------------------------------------------ */

function clearMapPins() {
  const svg = document.querySelector('#map-canvas svg');
  if (!svg) return;
  svg.querySelectorAll('.rf-pin-layer').forEach((n) => n.remove());
  svg.classList.remove('rf-find-active');
}

function paintMapPins(engine, rankedIn = null) {
  clearMapPins();
  if (!activeThingId || !catalog) return;
  const svg = document.querySelector('#map-canvas svg');
  if (!svg) return;
  const ranked = rankedIn || rankNow(engine, activeThingId);
  if (!ranked?.thing) return;

  const byTsid = new Map();
  for (const r of ranked.open) byTsid.set(r.tsid, r);
  if (!openOnly || !ranked.open.length) {
    for (const r of ranked.building) byTsid.set(r.tsid, r);
  }
  const nearestTsid = ranked.nearest?.tsid || '';

  const NS = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(NS, 'g');
  layer.setAttribute('class', 'rf-pin-layer');
  svg.classList.add('rf-find-active');

  let painted = 0;
  svg.querySelectorAll('.map-street[data-tsid]').forEach((stEl) => {
    const tsid = String(stEl.dataset.tsid || '').replace(/^L/, 'G');
    const row = byTsid.get(tsid);
    if (!row) return;
    let mx = NaN;
    let my = NaN;
    const line = stEl.querySelector('line');
    if (line) {
      mx = (Number(line.getAttribute('x1')) + Number(line.getAttribute('x2'))) / 2;
      my = (Number(line.getAttribute('y1')) + Number(line.getAttribute('y2'))) / 2;
    } else if (typeof stEl.getBBox === 'function') {
      try {
        const b = stEl.getBBox();
        mx = b.x + b.width / 2;
        my = b.y + b.height / 2;
      } catch {}
    }
    if (!Number.isFinite(mx) || !Number.isFinite(my)) return;

    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'rf-pin');
    g.setAttribute('data-tsid', row.tsid);
    g.setAttribute('transform', `translate(${Math.round(mx)}, ${Math.round(my)})`);
    painted++;
    g.style.cursor = 'pointer';
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      pickedTsid = row.tsid;
      // Finding Your Way (ours): a pin picked.
      engine.query?.('findingYourWayDid', 'pick', { thingId: ranked.thing.id, tsid: row.tsid }, engine);
      renderFindUi(engine);
    });

    const isOpen = row.status === 'open';
    const isDone = isOpen && row.harvestStatus === 'harvested';
    if (row.harvestStatus) g.setAttribute('data-harvest', row.harvestStatus);
    const pill = document.createElementNS(NS, 'rect');
    pill.setAttribute('x', '-22');
    pill.setAttribute('y', '-13');
    pill.setAttribute('width', '44');
    pill.setAttribute('height', '22');
    pill.setAttribute('rx', '11');
    pill.setAttribute('fill', !isOpen ? '#e6f2fc' : isDone ? '#f1edf5' : '#fffdf5');
    pill.setAttribute('stroke', !isOpen ? '#5897d6' : isDone ? '#8da389' : '#f0c419');
    pill.setAttribute('stroke-width', row.tsid === pickedTsid ? '3' : '2');
    if (!isOpen) pill.setAttribute('opacity', '0.88');
    else if (isDone) pill.setAttribute('opacity', '0.72');
    g.appendChild(pill);

    const img = document.createElementNS(NS, 'image');
    img.setAttribute('href', ranked.thing.icon);
    img.setAttribute('x', '-18');
    img.setAttribute('y', '-10');
    img.setAttribute('width', '16');
    img.setAttribute('height', '16');
    if (isDone) img.setAttribute('opacity', '0.75');
    g.appendChild(img);

    const txt = document.createElementNS(NS, 'text');
    txt.setAttribute('x', '2');
    txt.setAttribute('y', '2');
    txt.setAttribute('font-size', '11');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('fill', !isOpen ? '#1b538a' : isDone ? '#5b5169' : '#2b2333');
    txt.textContent = isDone ? '✓' : `×${row.count}`;
    g.appendChild(txt);

    if (row.tsid === nearestTsid) {
      const badge = document.createElementNS(NS, 'rect');
      badge.setAttribute('x', '-24');
      badge.setAttribute('y', '-28');
      badge.setAttribute('width', '48');
      badge.setAttribute('height', '13');
      badge.setAttribute('rx', '4');
      badge.setAttribute('fill', '#ffe866');
      g.appendChild(badge);
      const btxt = document.createElementNS(NS, 'text');
      btxt.setAttribute('x', '0');
      btxt.setAttribute('y', '-18');
      btxt.setAttribute('text-anchor', 'middle');
      btxt.setAttribute('font-size', '8.5');
      btxt.setAttribute('font-weight', '900');
      btxt.setAttribute('fill', '#4a3500');
      btxt.textContent = 'NEAREST';
      g.appendChild(btxt);
    }

    layer.appendChild(g);
  });

  // Insert pin layer before the hub exit buttons (g.map-hub-go) and the red player location star
  // (.map-you, drawn over them) so finder pins never cover where the player stands on the map.
  const before = svg.querySelector('g.map-hub-go') || svg.querySelector('.map-you') || null;
  if (before && before.parentNode === svg) svg.insertBefore(layer, before);
  else svg.appendChild(layer);
}

/* ------------------------------------------------------------------ */
/* Observe Map Open / Region Switch                                   */
/* ------------------------------------------------------------------ */

function watchMap(engine) {
  if (mapObserver || typeof MutationObserver === 'undefined') return;
  const panel = mapPanel();
  if (!panel) return;
  mapObserver = new MutationObserver(() => {
    ensureFindButton(engine);
    if (panel.hidden) {
      clearDropdown();
      return;
    }
    ensureFinderCatalog().then(() => {
      if (activeThingId) {
        renderFindUi(engine);
      }
    });
  });
  mapObserver.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('pointerdown', (e) => {
    if (!dropdownOpen) return;
    const t = e.target;
    if (t?.closest?.('.rf-search-wrap, .rf-dropdown, [data-rf-head-btn]')) return;
    dropdownOpen = false;
    clearDropdown();
    if (!activeThingId) closeFindMode(engine);
  });
  window.addEventListener('resize', () => {
    const list = panel.querySelector('[data-rf-list]');
    const canvas = document.getElementById('map-canvas');
    if (list && !list.hidden && canvas) positionListOverCanvas(list, canvas);
    const input = panel.querySelector('.rf-search-input');
    const drop = document.querySelector('.rf-dropdown[data-rf-dropdown]');
    if (input && drop) positionDropdownToInput(drop, input);
  });
  const canvas = document.getElementById('map-canvas');
  if (canvas) {
    svgObserver = new MutationObserver(() => {
      if (activeThingId) {
        if (currentStartTsid(engine) !== lastRenderedStreet) {
          renderFindUi(engine);
        } else {
          paintMapPins(engine);
          const list = panel.querySelector('[data-rf-list]');
          if (list && !list.hidden) positionListOverCanvas(list, canvas);
        }
      }
    });
    svgObserver.observe(canvas, { childList: true });
  }
}

/* ------------------------------------------------------------------ */
/* Feature Export                                                     */
/* ------------------------------------------------------------------ */

export const finderFeature = {
  id: FINDER_FEATURE_ID,

  onTick(dtMs, now, engine) {
    engineRef = engine;
    if (engine.started) {
      if (isOnline(engine)) treeDay.tick();
      watchMap(engine);
      ensureFindButton(engine);
    }
  },

  /** #1489: Refresh active Find results & map pins whenever the player enters a new street. */
  onStreetEnter(_street, engine) {
    engineRef = engine;
    if (!activeThingId) return;
    if (currentStartTsid(engine) === lastRenderedStreet) return;
    if (catalog) {
      renderFindUi(engine);
    } else {
      ensureFinderCatalog().then(() => {
        if (activeThingId && currentStartTsid(engine) !== lastRenderedStreet) {
          renderFindUi(engine);
        }
      });
    }
  },

  /** I511: record per-street daily harvests for the Resource Finder "Harvested today / Ready" badges. */
  onEvent(counter, amount, engine) {
    if (!engine || engine.inScene?.()) return;
    const tsid = engine.streetTsid || '';
    if (!/^[GL]/i.test(tsid)) return;
    const thingId = finderThingFromEvent(counter);
    if (!thingId) return;
    recordFinderHarvest(tsid, thingId);
    if (activeThingId === thingId) {
      renderFindUi(engine);
    }
  },

  onNewDay(now, engine) {
    if (activeThingId) {
      renderFindUi(engine);
    }
  },

  /** Query: open Map directly in Resource Finder mode. */
  openFinder(opts, engine) {
    return openFindMode(engine, opts || {});
  },

  /** Query: Item Info card "Where to find it" lookup (null for an item nothing on the streets gives). */
  finderForItem(cls, engine) {
    if (!engine) return null;
    if (!catalog) {
      return ensureFinderCatalog().then((cat) => {
        if (!cat) return null;
        return pureFinderForItem(effectiveCatalog(engine) || cat, cls, {
          graph: roadsFor(engine),
          fromTsid: currentStartTsid(engine),
          streetIndex: getStreetIndex(engine),
          boardForStreet: (t) => boardInfoFor(engine, t),
        });
      });
    }
    return pureFinderForItem(effectiveCatalog(engine), cls, {
      graph: roadsFor(engine),
      fromTsid: currentStartTsid(engine),
      streetIndex: getStreetIndex(engine),
      boardForStreet: (t) => boardInfoFor(engine, t),
    });
  },

  /** Query: set destination directly from an Item Info card's "Where to find it" block. */
  finderSetDest(payload, engine) {
    if (!engine || !payload?.row || !payload?.thing) return false;
    setDestinationForRow(engine, payload.row, payload.thing, Boolean(payload.isBoard));
    return true;
  },

  /** Query: add a Resource Finder street as a stop in the multi-stop route queue (#1459 / #1392). */
  finderAddStop(payload, engine) {
    if (!engine || !payload?.row || !payload?.thing) return { ok: false };
    return addStopForRow(engine, payload.row, payload.thing, Boolean(payload.isBoard));
  },

  /** QA / tests. */
  _useCatalog(cat) {
    catalog = cat || null;
    catalogPromise = cat ? Promise.resolve(cat) : null;
  },
  _useDay(day, drawn = drawnStreets) {
    treeDay = day || createFinderDay();
    treeDay.onChange(() => refreshOpenFind());
    drawnStreets = drawn;
  },
  _state() {
    return { activeThingId, lastRenderedStreet, openOnly, pickedTsid, dropdownOpen };
  },
  _reset() {
    mapObserver?.disconnect?.();
    mapObserver = null;
    svgObserver?.disconnect?.();
    svgObserver = null;
    activeThingId = null;
    pickedTsid = null;
    dropdownOpen = false;
    searchText = '';
    lastRenderedStreet = '';
    openOnly = true;
    showCount = 5;
    buildingExpanded = false;
    unreachExpanded = false;
    listCollapsed = false;
    engineRef = null;
  },
};
