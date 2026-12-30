/**
 * I847 (ours): an Animals button beside Cultivate and Change Style on your own home street, with how many live there, and
 * (#2069, Nen 2026-12-29) beside Decorate inside every place of yours: the house with its back yard, its upper floors, the
 * Tower, the treehouse, an apartment, a model home. It opens
 * a short list: each kind, how many are here now, and how many fit (rules and words: js/home-animals.js). The counts are the
 * ones the crowding itself uses (animal-mood-feature homeAnimalCounts). The button stands in homes-feature's row
 * (renderModes asks homeModesExtra), so it hides with it: in Decorate and Cultivate, in the air, on another player's street.
 * A line under the list names where the count is taken (js/home-animals.js homeAnimalsWhere): the location you stand in,
 * as the crowding counts it.
 *
 * Canvas: homeAnimals ("24:open" | "24" | '').
 */
import { HOME_ANIMALS_TEXT, homeAnimalsPlace, homeAnimalsView } from '../home-animals.js?v=1d9c8b31';

export const HOME_ANIMALS_FEATURE_ID = 'home-animals';

const CSS = `
.home-animals{position:relative;display:flex}
.home-animals-list{position:absolute;top:calc(100% + var(--sp-4));left:50%;transform:translateX(-50%);box-sizing:border-box;width:330px;max-width:calc(100vw - 16px);padding:var(--sp-6) var(--sp-7);border:1px solid var(--border);border-radius:var(--radius-xl);background:var(--surface-card);color:var(--text);box-shadow:var(--shadow-2);font-family:var(--font-ui);font-size:var(--fs-sm)}
.home-animals-list[hidden]{display:none}
.home-animals-list h3{margin:0 0 var(--sp-4);font-size:var(--fs-md)}
.home-animals-list ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--sp-4)}
.home-animals-list li{display:grid;grid-template-columns:36px minmax(0,1fr) 84px 58px;align-items:center;gap:var(--sp-4);font-weight:700}
.home-animals-list img{width:36px;height:30px;object-fit:contain}
.home-animals-list .ha-bar{height:8px;border-radius:var(--radius-pill);background:color-mix(in srgb, var(--text) 16%, transparent);overflow:hidden}
.home-animals-list .ha-bar i{display:block;height:100%;border-radius:inherit;background:var(--good)}
.home-animals-list li[data-state="crowded"] .ha-bar i,.home-animals-list li[data-state="leaving"] .ha-bar i{background:var(--warn-fill)}
.home-animals-list .ha-count{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.home-animals-list li:not([data-state=""]) .ha-count{color:var(--warn)}
.home-animals-list p{margin:var(--sp-4) 0 0;color:var(--text-muted);line-height:var(--lh-snug,1.35)}
.home-animals-list p.ha-where{font-size:var(--fs-xs)}
:root.phone-layout .home-animals{position:static}
:root.phone-layout .home-animals-list{left:0;transform:none}
@media (forced-colors: active){.home-animals-list .ha-bar{border:1px solid CanvasText}.home-animals-list .ha-bar i{background:Highlight}}
`;

let ui = null;
let open = false;
let drawn = '';
let nextAt = 0;

function el(tag, attrs = {}, kids = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

/** One of your own places (#2069: the home street and every room of yours, not a visit); null elsewhere, else which. */
function here(engine) {
  return homeAnimalsPlace(engine?.homeContext?.(), engine?.dropTsid || engine?.streetTsid);
}

function ensureUi() {
  if (ui || typeof document === 'undefined') return ui;
  if (!document.getElementById('home-animals-css')) {
    const style = el('style', { id: 'home-animals-css' });
    style.textContent = CSS;
    document.head.append(style);
  }
  const btn = el('button', { type: 'button', id: 'home-animals-btn', 'aria-expanded': 'false', 'aria-controls': 'home-animals-list' });
  const list = el('div', { id: 'home-animals-list', class: 'home-animals-list', role: 'group', 'aria-labelledby': 'home-animals-title', hidden: '' });
  const box = el('span', { class: 'home-animals' }, [btn, list]);
  btn.addEventListener('click', () => setOpen(!open));
  // A tap anywhere else, or Escape, puts the list away.
  document.addEventListener('pointerdown', (e) => { if (open && !box.contains(e.target)) setOpen(false); }, true);
  document.addEventListener('keydown', (e) => {
    if (!open || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setOpen(false);
    btn.focus();
  }, true);
  ui = { box, btn, list };
  return ui;
}

function setOpen(on) {
  open = on;
  if (!ui) return;
  ui.btn.setAttribute('aria-expanded', String(on));
  ui.list.hidden = !on;
  drawn = '';
  nextAt = 0;
}

function row(r) {
  const img = el('img', { src: r.icon, alt: '' });
  const name = el('span');
  name.textContent = r.name;
  const count = el('span', { class: 'ha-count' });
  count.textContent = r.max ? HOME_ANIMALS_TEXT.of(r.count, r.max) : String(r.count);
  const fill = el('i', { style: `width:${Math.round(r.share * 100)}%` });
  return el('li', { 'data-animal': r.id, 'data-state': r.state }, [img, name, r.max ? el('span', { class: 'ha-bar', 'aria-hidden': 'true' }, [fill]) : el('span'), count]);
}

function paint(engine) {
  if (!ensureUi()) return;
  const where = here(engine) || 'street';
  const view = homeAnimalsView(engine.query?.('homeAnimalCounts', engine) || []);
  const key = `${open}|${where}|${view.rows.map((r) => `${r.id}${r.count}/${r.max}`).join()}`;
  if (key === drawn) return;
  drawn = key;
  ui.btn.textContent = HOME_ANIMALS_TEXT.button(view.total);
  ui.btn.setAttribute('aria-label', HOME_ANIMALS_TEXT.buttonLabel(view.total, HOME_ANIMALS_TEXT.whereShort[where]));
  ui.box.dataset.where = where;
  engine.setData?.('homeAnimals', `${view.total}${open ? ':open' : ''}`);
  if (!open) return;
  const title = el('h3', { id: 'home-animals-title' });
  title.textContent = HOME_ANIMALS_TEXT.title;
  const said = el('p', { class: 'ha-where' });
  said.textContent = HOME_ANIMALS_TEXT.where[where];
  ui.list.replaceChildren(title, el('ul', {}, view.rows.map(row)), ...view.notes.map((text) => {
    const p = el('p');
    p.textContent = text;
    return p;
  }), said);
}

export const homeAnimalsFeature = {
  id: HOME_ANIMALS_FEATURE_ID,

  /** homes-feature renderModes: what else stands in the home's row of buttons here, or null. */
  homeModesExtra(engine) {
    if (!here(engine)) return null;
    paint(engine);
    return ui ? [ui.box] : null;
  },

  onStreetClear(engine) {
    if (open) setOpen(false);
    engine.setData?.('homeAnimals', '');
  },

  onTick(dtMs, now, engine) {
    if (!ui || now < nextAt) return;
    nextAt = now + 500;
    if (!ui.box.isConnected || !here(engine) || ui.box.closest('[hidden]')) {
      if (open) setOpen(false);
      return;
    }
    paint(engine);
  },
};
