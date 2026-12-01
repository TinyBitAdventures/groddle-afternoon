/**
 * MAP MAKER DEMO (/map-maker/demo/, linked from the Map maker page /map-maker/): the players' map
 * maker (js/builder/editor.js in player mode) in a sandbox. No site calls and no account: the
 * editor's maps client is js/builder/maker-demo-api.js, in memory, holding one map made the way a
 * player's "Start from a street" makes it, from Tiny Speck's Hechey Track (DEMO_STREET). A visitor
 * pans, selects and moves decos, opens the picker and places library art, walks the street, sees
 * the inspector and the validator, and undoes, all for real.
 *
 * What would reach an account (Save, uploading art, sharing, the agent key, Play as your
 * character, archiving) shows a friendly note instead (DEMO_WORDS). The editor's own storage
 * (panels, camera, tips) is kept in memory too, so nothing outlasts the tab; the colour theme is
 * the site's (localStorage groddle-theme, read and written through).
 *
 * On a phone (narrowScreen) the editor does not load: a picture of it and a note instead, because
 * the map maker does not fit a phone yet. Pixi loads only on a screen that runs the editor.
 *
 * QA: window.groddleMakerDemo { notes: [words shown], api } beside the editor's groddleBuilderQA;
 * window.groddleMakerDemoSeed (set before the page loads) opens a whole map instead of the copy.
 */
import { createDemoMapsApi, DEMO_WORDS } from './maker-demo-api.js?v=7f0f77bf';

/** The street the demo's map starts from: Hechey Track, where every new player first walks. */
export const DEMO_STREET = Object.freeze({ tsid: 'GLI2V0UN7RD1T2J', title: 'Hechey Track Remix' });
/** Where the view opens (the editor's camera: street px of the canvas's top-left, and zoom). */
export const DEMO_CAMERA = Object.freeze({ x: 1450, y: 30, zoom: 0.78 });
/** The vendored Pixi the game and the builder shell load (site AdminBuilderPage::PIXI). */
export const PIXI_SRC = 'vendor/pixi/pixi-8.23.0.min.js';
/** Keys of the site's own that read and write through the demo's storage (the colour theme). */
const THROUGH = new Set(['groddle-theme']);

/** Clicks that would reach an account: the editor's controls and what the demo says instead. */
export const DEMO_CONTROLS = Object.freeze([
  ['[data-builder-save]', 'save'],
  ['[data-builder-share]', 'share'],
  ['[data-builder-play]', 'play'],
  ['[data-builder-shared-play]', 'play'],
  ['[data-builder-art-send]', 'upload'],
  ['[data-builder-agent-make]', 'keys'],
  ['[data-builder-agent-revoke]', 'keys'],
  ['[data-builder-archive]', 'archive'],
]);

/** PURE: whether a screen is too small for the editor (a phone, or a small touch tablet). */
export function narrowScreen(match) {
  return Boolean(match('(max-width: 899px)') || match('(hover: none) and (pointer: coarse) and (max-width: 1199px)'));
}

/** PURE: the demo control a click landed on, as its DEMO_WORDS key, or ''. */
export function demoControl(target) {
  for (const [sel, what] of DEMO_CONTROLS) if (target?.closest?.(sel)) return what;
  return '';
}

/** A Storage in memory (nothing outlasts the tab), reading and writing THROUGH keys to the real one. */
export function memoryStorage(real, seed = {}) {
  const map = new Map(Object.entries(seed));
  const through = (k) => THROUGH.has(k) && real;
  return {
    getItem(k) {
      k = String(k);
      if (through(k)) { try { return real.getItem(k); } catch { return null; } }
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      k = String(k);
      if (through(k)) { try { real.setItem(k, String(v)); } catch { /* private window */ } return; }
      map.set(k, String(v));
    },
    removeItem(k) {
      k = String(k);
      if (through(k)) { try { real.removeItem(k); } catch { /* private window */ } return; }
      map.delete(k);
    },
    clear() { map.clear(); },
    key(i) { return [...map.keys()][i] ?? null; },
    get length() { return map.size; },
  };
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`${src} did not load`));
    document.head.append(s);
  });
}

async function boot() {
  const root = document.querySelector('[data-builder][data-builder-demo]');
  if (!root) return;
  const notes = [];
  const toast = document.querySelector('[data-demo-toast]');
  function note(what) {
    const words = DEMO_WORDS[what] || DEMO_WORDS.save;
    notes.push(what);
    if (!toast) return;
    toast.textContent = words;
    toast.hidden = false;
    clearTimeout(note.t);
    note.t = setTimeout(() => { toast.hidden = true; }, 6500);
  }
  globalThis.groddleMakerDemo = { notes, api: null };

  if (narrowScreen((q) => globalThis.matchMedia?.(q).matches)) {
    document.body.classList.remove('builder-page', 'builder-page-player');
    document.body.classList.add('demo-narrow');
    root.hidden = true;
    const phone = document.querySelector('[data-demo-phone]');
    if (phone) phone.hidden = false;
    root.dataset.ready = 'phone';
    return;
  }

  // Nothing the editor keeps outlasts the tab; the demo map opens at a good spot on the street.
  let real = null;
  try { real = window.localStorage; } catch { real = null; }
  const storage = memoryStorage(real);
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => storage }); } catch { /* left as it is */ }

  await loadScript(PIXI_SRC);
  const [{ DECO_TWINS }, { ensureStreetIndex }] = await Promise.all([import('../street-render.js?v=0e382fb7'), import('../street-loader.js?v=b8ea30df')]);
  const fetchJson = async (path) => {
    const r = await fetch(path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  const api = createDemoMapsApi({ fetchJson, twins: DECO_TWINS, streetIndex: () => ensureStreetIndex() });
  // QA (tools/map-maker/capture.mjs): a whole map set on the page before it loads opens instead,
  // { zone, street, camera } (Mount Ashomel for the Map maker page's pictures).
  const seed = globalThis.groddleMakerDemoSeed;
  if (seed?.zone) {
    api.adopt(seed.zone);
    if (seed.camera) storage.setItem(`groddle.builder.camera:${seed.zone.id}/${seed.street || seed.zone.streets[0].key}`, JSON.stringify(seed.camera));
    if (seed.street) history.replaceState(null, '', `${location.pathname}#draft=${seed.zone.id}&street=${seed.street}`);
  } else {
    const first = await api.create({ title: DEMO_STREET.title, fork: DEMO_STREET.tsid });
    storage.setItem(`groddle.builder.camera:${first.id}/${first.streets[0].key}`, JSON.stringify(DEMO_CAMERA));
  }
  globalThis.groddleMakerDemo.api = api;
  globalThis.groddleMapsDemo = { api };

  // Clicks and keys that would reach an account: a note instead (capture, before the editor's own).
  root.addEventListener('click', (e) => {
    const what = demoControl(e.target);
    if (!what) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    note(what);
  }, true);
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      note('save');
    }
  }, true);
  // The status line says where the map is kept: this tab, not the site.
  const watch = new MutationObserver(() => {
    const status = root.querySelector('[data-builder-status]');
    if (status && / · saved$/.test(status.textContent)) status.textContent = status.textContent.replace(/ · saved$/, ' · kept in this tab');
  });
  watch.observe(root, { subtree: true, childList: true, characterData: true });

  await import('./editor.js?v=d23e0266');
}

if (typeof document !== 'undefined' && document.querySelector) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => boot());
  else boot();
}
