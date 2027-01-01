/**
 * I956 (Austin 2026-12-30, the smaller version): a small card above the pack while you work on a project, with how
 * much of the step is done, the energy this run has used and Stop. Glitch put a window up for the run (JobWorkUI.as:
 * an energy dial, "3/15 units complete", Stop); here the street stays in view. One card for street projects, home
 * projects and Towers: the features give it what they are doing (`syncWorkCard`) and it goes when they stop.
 *
 * It sits where the prompts dock (js/prompt-stack.js, so it clears the pack and a phone's buttons as they do), below
 * them, and under every window.
 */
import { installPromptStackStyle } from '../prompt-stack.js?v=41a62a77';

/**
 * PURE: the card's words and the bar's share (0 to 1). `got` of `need` is the step's own count, everyone's work in
 * it; `energy` is what this run has cost you.
 */
export function workCardWords({ title = '', got = 0, need = 0, energy = 0 } = {}) {
  const all = Math.max(0, Math.floor(Number(need) || 0));
  const done = Math.max(0, Math.min(all, Math.floor(Number(got) || 0)));
  const n = (v) => Math.floor(Number(v) || 0).toLocaleString('en-US');
  return { title: String(title || 'Working'), line: `${n(done)} of ${n(all)} done · ${n(energy)} energy used`, share: all ? done / all : 0 };
}

let dock = null;
let owner = '';
let shown = '';
let stop = null;
/** The card's own elements, kept from when it was built. */
let parts = null;

function ensureDock(doc) {
  if (dock?.isConnected) return dock;
  installPromptStackStyle(doc);
  dock = doc.createElement('div');
  dock.id = 'work-dock';
  dock.className = 'prompt-stack work-dock';
  (doc.getElementById('game-root') || doc.body).append(dock);
  shown = '';
  return dock;
}

function buildCard(doc) {
  const make = (tag, attrs = {}, ...kids) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  const img = make('img', { alt: '' });
  const title = make('b');
  const fill = make('i');
  const bar = make('div', { class: 'work-card-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  const line = make('small');
  const button = make('button', { type: 'button' });
  button.textContent = 'Stop';
  button.addEventListener('click', () => stop?.());
  dock.append(make('section', { class: 'work-card', 'aria-label': 'Your work' }, img, make('div', { class: 'work-card-words' }, title, bar, line), button));
  return { dock, img, title, fill, bar, line, icon: '' };
}

/**
 * Draw `who`'s card, or take it down when `data` is null. data: { title, got, need, energy, icon, onStop }. Called
 * every frame: only a change touches the page, and one feature never takes down another's card.
 */
export function syncWorkCard(who, data, doc = globalThis.document) {
  if (!data) {
    if (owner !== who) return;
    owner = '';
    shown = '';
    stop = null;
    dock?.remove();
    dock = null;
    parts = null;
    return;
  }
  if (!doc?.createElement || !doc.body) return;
  owner = who;
  stop = data.onStop;
  const words = workCardWords(data);
  const key = `${who}|${words.title}|${words.line}|${data.icon}`;
  if (key === shown && dock?.isConnected) return;
  ensureDock(doc);
  if (!parts || parts.dock !== dock || !dock.firstChild) parts = buildCard(doc);
  if (parts.icon !== data.icon) parts.img.src = parts.icon = data.icon;
  parts.title.textContent = words.title;
  parts.line.textContent = words.line;
  const pct = Math.round(words.share * 100);
  parts.bar.setAttribute('aria-valuenow', String(pct));
  parts.bar.setAttribute('aria-label', words.title);
  parts.fill.setAttribute('style', `width: ${pct}%`);
  shown = key;
}
