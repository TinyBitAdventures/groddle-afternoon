/**
 * The house picker (G796): the Customize window for your house on your home street, as the
 * client's ChassisManager ran it for a furniture_chassis (glitch-client port/ChassisManager.as,
 * view/ChassisPickerUI.as, data/house/ConfigOption.as). The window docks at the side with no
 * dimming and the street shows every change on the house at once (ChassisManager start(),
 * scaleVP); a card per house style (ChassisPickerUI: the styles of the furniture_upgrade_start
 * list, each drawn facing the way the house does, ChassisPickerUI.as 294), then one row per
 * part with its label, a dot per choice and back / next buttons that wrap round
 * (ConfiggerChoiceElementUI), then Flip and Randomize (ConfiggerUI "toss in the flip").
 *
 * The window draws nothing on the street and keeps no state: `getHouse()` gives the house as
 * it stands ({ chassis, config, facingRight }) and `apply(next, change)` makes a change (the
 * homes feature draws it as a try, shown only to you). Save changes, the close button and Esc keep
 * the last try; Cancel drops them all (Austin 2026-12-11, ChassisPickerUI's save_bt "Save changes" and
 * ChassisManager closeAndDiscard): `onClose({ discard })`. Classic's look for it is in
 * css/classic.css (.house-picker).
 */

import {
  HOUSE_ART_DIR,
  HOUSE_STYLES,
  HOUSE_STYLE_IDS,
  defaultHouseConfig,
  flipHouse,
  houseConfigRows,
  houseLabel,
  housePicture,
  lotHouse,
  normalizeHouse,
  randomHouseConfig,
  setHouseStyle,
  stepHouseConfig,
} from '../home-house.js?v=f74f5080';
import { CHASSIS_ICONS } from '../chassis-icons.js?v=1a19ac08';

export const HOUSE_PICKER_TEXT = Object.freeze({
  title: 'Customize your house',
  // ChassisManager.start(): "You are in House Changing Mode".
  mode: 'You are in House Changing Mode',
  modeHint: 'Press Esc to exit',
  modeExit: 'Leave House Changing Mode',
  flip: 'Flip',
  flipTip: 'Turn it around',
  random: 'Randomize',
  note: 'Every house and every part is free here. In the original most houses cost credits.',
  // Austin 2026-12-04: your Quarter lot's own house as a style (ours), only while you hold the lot.
  // Austin 2026-12-05: one house style, shown on your home street and on your lot alike.
  lotTip: (label) => `The house of ${label}, yours while you own the lot. Your house looks the same here and on your lot.`,
  lotParts: (name) => `The ${name} is your lot's own house, so its parts can't be changed. You can still turn it around.`,
  lotRandom: (name) => `Randomize changes a house's parts, and the ${name}'s can't be changed.`,
  // ChassisPickerUI.as 306: save_bt "Save changes". Cancel is ours (Glitch's close asked "save?" first).
  save: 'Save changes',
  cancel: 'Cancel',
  cancelTip: 'Put your house back as it was',
});

/**
 * PURE (Austin 2026-12-04): what the window shows for your house and your Quarter lot's card (`lot`:
 * quarter-feature quarterHouseCard, { sprite, name, label, on }, or null): `lotOn` the lot's house is the
 * one shown (the card pressed, no style pressed), `rows` the part rows (none for the lot's house),
 * `tools` whether Flip and Randomize work, `kicker` the name over the title and `note` the line why not.
 */
export function housePickerModel(house, lot = null) {
  const lotOn = Boolean(lot?.sprite && lot.on);
  return {
    lotCard: lot?.sprite ? { sprite: lot.sprite, name: lot.name, tip: HOUSE_PICKER_TEXT.lotTip(lot.label), pressed: lotOn } : null,
    lotOn,
    pressed: lotOn ? '' : house.chassis,
    rows: lotOn ? [] : houseConfigRows(house.chassis),
    // Flip turns the lot's house too (its facing is the home's house's); Randomize changes parts, which it has none of.
    tools: !lotOn,
    flip: true,
    random: !lotOn,
    randomTip: lotOn ? HOUSE_PICKER_TEXT.lotRandom(lot.name) : '',
    kicker: lotOn ? lot.name : houseLabel(house),
    note: lotOn ? HOUSE_PICKER_TEXT.lotParts(lot.name) : '',
  };
}

/**
 * PURE: what a style card's click does: { lotHouse: true | false | null, style: id | null }. The lot's card
 * makes the lot's own house your house style (lotHouse true); one of Glitch's styles makes your house that
 * style (lotHouse false when the lot's was picked; style null when it is the one your home keeps). Either
 * way the home street and the lot show the same house (Austin 2026-12-05).
 */
export function housePickerChoose(choice, house, lot = null) {
  const lotOn = Boolean(lot?.sprite && lot.on);
  if (choice === 'lot') return { lotHouse: lot?.sprite && !lotOn ? true : null, style: null };
  return { lotHouse: lotOn ? false : null, style: choice !== house.chassis ? choice : null };
}

const CSS = `
.house-picker{position:fixed;inset:0;z-index:var(--z-panel);display:flex;justify-content:flex-start;align-items:flex-start;padding:var(--sp-4);pointer-events:none}
.house-picker[hidden]{display:none}
.house-picker .hp-card{pointer-events:auto;width:min(390px,94vw);max-height:100%;overflow:auto;isolation:isolate;display:flex;flex-direction:column;gap:var(--sp-3);padding:var(--sp-5);border-radius:var(--radius-md);background:var(--surface-card);border:1px solid var(--border);box-shadow:var(--shadow-2);color:var(--text)}
/* W151: on a computer it ends above the pack (game.js --pack-live-height), and its parts scroll while the head and Save changes stay. */
:root:not(.touch-phone) .house-picker{padding-bottom:calc(var(--pack-live-height,112px) + var(--sp-3))}
:root:not(.touch-phone) .house-picker .hp-card{overflow:hidden}
:root:not(.touch-phone) .house-picker .hp-body{display:flex;flex-direction:column;gap:var(--sp-2);flex:0 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
:root:not(.touch-phone) .house-picker .hp-body>*{flex:none}
.house-picker .hp-head{display:flex;align-items:flex-start;gap:var(--sp-3)}
.house-picker .hp-head>div{flex:1 1 auto}
.house-picker .hp-kicker{margin:0;font-size:var(--fs-sm);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-gold-55)}
.house-picker h2{margin:0;font-size:var(--fs-lg)}
.house-picker button{font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--c-gold-78);background:var(--surface-bright);color:var(--c-umber-45);padding:.3rem var(--sp-4);cursor:pointer}
.house-picker .hp-x{border:0;background:transparent;font-size:var(--fs-xl);line-height:var(--lh-none);padding:0 var(--sp-2);color:var(--text-muted)}
.house-picker .hp-body{isolation:isolate}
.house-picker .hp-styles{isolation:isolate;display:grid;grid-template-columns:repeat(5,1fr);gap:var(--sp-2)}
.house-picker .hp-style{display:flex;flex-direction:column;align-items:center;gap:var(--sp-1);padding:var(--sp-2) var(--sp-1);white-space:normal;font-size:var(--fs-xs);line-height:var(--lh-tight)}
.house-picker .hp-style[aria-pressed="true"]{background:var(--c-cream-96c);border-color:var(--c-gold-79);box-shadow:0 0 0 2px color-mix(in srgb, var(--c-gold-79) 35%, transparent)}
.house-picker .hp-thumb{position:relative;display:block;width:100%;height:52px;overflow:hidden}
.house-picker .hp-thumb>i{position:absolute;left:50%;bottom:0;display:block}
.house-picker .hp-thumb img{position:absolute;max-width:none}
.house-picker .hp-rows{display:grid;gap:var(--sp-2)}
.house-picker .hp-row{display:grid;grid-template-columns:1fr auto 30px 30px;gap:var(--sp-3);align-items:center;padding:var(--sp-2) .45rem;border:1px solid var(--border);border-radius:var(--radius-md);background:color-mix(in srgb, var(--surface-bright) 86%, transparent)}
.house-picker .hp-row b{display:block;font-size:var(--fs-md)}
.house-picker .hp-row small{font-size:var(--fs-xs);color:var(--text-muted)}
.house-picker .hp-row button{padding:var(--sp-1) 0;font-size:var(--fs-lg);line-height:var(--lh-none)}
.house-picker .hp-dots{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px}
.house-picker .hp-dots i{width:6px;height:6px;border-radius:var(--radius-round);background:var(--c-slate-74);opacity:.4}
.house-picker .hp-dots i.is-on{opacity:1}
.house-picker .hp-special{display:flex;justify-content:center;gap:var(--sp-5)}
.house-picker .hp-special button{display:inline-flex;align-items:center;gap:var(--sp-2)}
.house-picker .hp-special button>i{display:block;background:var(--hp-icon) center/contain no-repeat;opacity:.4}
.house-picker .hp-special button:hover>i,.house-picker .hp-special button:focus-visible>i{background-image:var(--hp-icon-hover);opacity:1}
.house-picker .hp-special button:disabled{opacity:.45;cursor:not-allowed}
.house-picker .hp-special button:disabled>i{background-image:var(--hp-icon);opacity:.4}
.house-picker [data-hp-flip]>i{width:20px;height:16px}
.house-picker [data-hp-random]>i{width:18px;height:14px}
.house-picker .hp-note{margin:0;font-size:var(--fs-sm);color:var(--text-muted)}
.house-picker .hp-lab-section{display:flex;flex-direction:column;gap:var(--sp-2);padding-top:var(--sp-2);border-top:1px solid var(--border)}
.house-picker .hp-lab-head{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)}
.house-picker .hp-lab-head b{font-size:var(--fs-xs);text-transform:uppercase;letter-spacing:.05em;color:var(--c-umber-51)}
.house-picker .hp-lab-badge{font-size:var(--fs-2xs);font-weight:700;padding:1px 6px;border-radius:999px;background:var(--c-cream-97);color:var(--c-umber-46);border:1px solid var(--c-gold-82)}
.house-picker .hp-actions{display:flex;flex:none;justify-content:flex-end;gap:var(--sp-3)}
.house-picker .hp-actions .hp-save{background:var(--accent);border-color:var(--accent);color:var(--text-inverse)}
.house-picker .hp-actions button:disabled{opacity:.45;cursor:not-allowed}
/* I1412: the mode's banner wears the home builder's (style.css and css/classic.css .hb-banner), clear of the card on a computer. */
#game-root .hp-mode{z-index:calc(var(--z-panel) - 1);font-family:var(--font-ui);color:var(--text)}
#game-root .hp-mode[hidden]{display:none}
:root:not(.touch-phone):not([data-ui="classic"]) #game-root #house-mode-banner{left:calc(50% + (406px - var(--inset-r,0px))/2);right:auto;max-width:calc(100% - 422px - var(--inset-r,0px));transform:translateX(-50%)}
@media (max-width:1180px){:root:not(.touch-phone):not([data-ui="classic"]) #game-root #house-mode-banner{left:406px;transform:none}}
:root.touch-phone[data-ui="modern"] #game-root #house-mode-banner{right:auto;max-width:calc(100% - 16px);padding-left:var(--space-4);border-radius:var(--radius-pill);transform:translateX(-50%)}
@media (orientation:portrait){:root.touch-phone[data-ui="modern"] #game-root #house-mode-banner{left:50%;top:var(--pr-notice-t,calc(2*var(--hud-h) + var(--space-4) + var(--safe-t,0px)))}}
@media (orientation:landscape){:root.touch-phone[data-ui="modern"] #game-root #house-mode-banner{left:calc(50% + min(300px,40vw)/2)}}
@media (max-width:480px){.house-picker .hp-styles{grid-template-columns:repeat(4,1fr)}}
:root.touch-phone .house-picker{z-index:calc(var(--z-panel) + 2)}
:root.touch-phone .house-picker .hp-card{gap:var(--sp-2);padding:var(--sp-3);box-shadow:var(--shadow-3)}
:root.touch-phone .house-picker .hp-kicker{font-size:var(--fs-xs)}
:root.touch-phone .house-picker h2{font-size:var(--fs-md)}
:root.touch-phone .house-picker .hp-styles{display:flex;gap:var(--sp-2);overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;padding-bottom:2px;flex:none}
:root.touch-phone .house-picker .hp-style{flex:0 0 74px;scroll-snap-align:start;padding:var(--sp-1)}
:root.touch-phone .house-picker .hp-thumb{height:40px}
:root.touch-phone .house-picker .hp-body{display:flex;flex-direction:column;gap:var(--sp-2);min-height:0;overflow:auto;overscroll-behavior:contain}
:root.touch-phone .house-picker .hp-row{padding:var(--sp-1) var(--sp-2)}
:root.touch-phone .house-picker .hp-row b{font-size:var(--fs-sm)}
:root.touch-phone .house-picker .hp-row button{min-height:32px}
:root.touch-phone[data-ui="modern"]:has(#house-picker:not([hidden])) :is(.pack-bar,.touch-controls){visibility:hidden}
:root.touch-tablet:has(#house-picker:not([hidden])) .touch-controls{visibility:hidden}
@media (orientation:portrait){
:root.touch-phone .house-picker{align-items:flex-end;padding:0}
:root.touch-phone .house-picker .hp-card{width:100%;height:min(44dvh,380px);max-height:none;overflow:hidden;border-radius:var(--radius-md) var(--radius-md) 0 0;border-bottom:0;padding-bottom:calc(var(--sp-3) + var(--safe-b,0px));padding-left:calc(var(--sp-3) + var(--safe-l,0px));padding-right:calc(var(--sp-3) + var(--safe-r,0px))}
}
@media (orientation:landscape){
:root.touch-phone .house-picker{align-items:stretch;padding:calc(var(--hud-h,44px) + var(--sp-2) + var(--safe-t,0px)) 0 calc(var(--sp-2) + var(--safe-b,0px)) calc(var(--sp-2) + var(--safe-l,0px))}
:root.touch-phone .house-picker .hp-card{width:min(300px,40vw);max-height:none;overflow:hidden}
}
`;

let panel = null;
let opts = null;
/** I1412: ChassisToolbarUI, "You are in House Changing Mode" over the street while the window is open. */
let banner = null;
/**
 * houseflash (Austin 2026-12-11): each style's parts as last set while the window is open, by chassis. A style
 * tried and left gives the house its own parts back, never its start parts drawn over them (visitors are sent
 * every change). ChassisManager kept them the same way: changeConfigOptions set dm.chosen_upgrade.furniture.config,
 * and the server's upgrade list carried the house's user_config for its own chassis (items/include/furniture.js 291-330).
 */
const styleParts = new Map();

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * A small picture of a house: its pieces as images (housePicture), scaled to fit `h` px tall
 * and `w` wide, standing on the box's bottom middle. PURE apart from the DOM it returns.
 */
export function houseThumb(house, { w = 64, h = 52 } = {}) {
  // The pieces as housePicture lays them out (the site's Homes page draws the same; lane homethumbs1203).
  const pic = housePicture(house);
  const k = Math.min(h / Math.max(1, pic.h), w / Math.max(1, pic.w));
  const box = el('span', { class: 'hp-thumb', 'aria-hidden': 'true' });
  const stage = el('i');
  stage.style.width = `${Math.round(pic.w * k)}px`;
  stage.style.height = `${Math.round(pic.h * k)}px`;
  stage.style.marginLeft = `${-Math.round((pic.w * k) / 2)}px`;
  for (const p of pic.pieces) {
    // A Quarter lot's house is one deco picture (p.img); a chassis's pieces are house-art files.
    const img = el('img', { src: p.img || `${HOUSE_ART_DIR}${p.file}`, alt: '', loading: 'lazy' });
    img.style.left = `${(p.left * k).toFixed(1)}px`;
    img.style.top = `${(p.top * k).toFixed(1)}px`;
    img.style.width = `${(p.width * k).toFixed(1)}px`;
    img.style.height = `${(p.height * k).toFixed(1)}px`;
    if (p.flip) img.style.transform = 'scaleX(-1)';
    stage.append(img);
  }
  box.append(stage);
  return box;
}

/** The window's style sheet, once (lane treestyle: the treehouse's Change your treehouse window wears it too). */
export function ensureHousePickerCss() {
  if (typeof document === 'undefined' || document.getElementById('hp-css')) return;
  const style = document.createElement('style');
  style.id = 'hp-css';
  style.textContent = CSS;
  document.head.appendChild(style);
}

function ensurePanel() {
  if (panel || typeof document === 'undefined') return panel;
  ensureHousePickerCss();
  panel = el('div', { class: 'house-picker', id: 'house-picker', hidden: true });
  panel.innerHTML = `<div class="hp-card" role="dialog" aria-labelledby="hp-title">
    <div class="hp-head"><div><p class="hp-kicker" data-hp-kicker></p><h2 id="hp-title"></h2></div>
    <button type="button" class="hp-x" data-hp-close aria-label="Close">×</button></div>
    <div class="hp-body" data-hp-body></div>
    <div class="hp-actions" data-hp-actions></div>
  </div>`;
  panel.querySelector('#hp-title').textContent = HOUSE_PICKER_TEXT.title;
  (document.getElementById('make-panel')?.parentElement || document.body).appendChild(panel);
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-hp-close]') || e.target.closest('[data-hp-save]')) closeHousePicker();
    else if (e.target.closest('[data-hp-cancel]')) closeHousePicker({ discard: true });
  });
  // G1178: turning the phone moves the sheet (bottom upright, left sideways): the street follows.
  window.addEventListener('resize', () => {
    if (panel && !panel.hidden) syncDock();
  });
  banner = el('header', { class: 'hb-banner hp-mode', id: 'house-mode-banner', hidden: true });
  const words = el('div', { class: 'hb-banner-text', role: 'status' });
  words.append(el('h2', { class: 'hb-title' }, HOUSE_PICKER_TEXT.mode), el('p', { class: 'hb-hint' }, HOUSE_PICKER_TEXT.modeHint));
  const exit = el('button', { type: 'button', class: 'hb-close', 'aria-label': HOUSE_PICKER_TEXT.modeExit, title: HOUSE_PICKER_TEXT.modeExit }, '×');
  exit.addEventListener('click', () => closeHousePicker());
  banner.append(words, exit);
  (document.getElementById('game-root') || document.body).appendChild(banner);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      e.stopPropagation();
      closeHousePicker();
    }
  }, true);
  return panel;
}

/**
 * PURE (G1178, report #625): the room the window takes off the street on a phone, docked as Glitch
 * docked its configger beside the house (ChassisManager.as scaleVP): upright a sheet along the
 * bottom (its height from its top to the screen's bottom), sideways a column at the left (its width
 * from the screen's left to its right edge). `card` and `root` are rects (the card's and #game-root's);
 * null when the card is not laid out.
 * @returns {{ side: 'bottom' | 'left', css: number } | null}
 */
export function housePickerDockOf(card, root, upright) {
  if (!card || !root || !(card.width > 0) || !(card.height > 0)) return null;
  const css = upright ? Math.round(root.bottom - card.top) : Math.round(card.right - root.left);
  return css > 0 ? { side: upright ? 'bottom' : 'left', css } : null;
}

/** The window's dock on a phone now (housePickerDockOf), null on a computer or when it is shut. */
export function housePickerDock() {
  if (!panel || panel.hidden || typeof document === 'undefined') return null;
  if (!document.documentElement.classList.contains('touch-phone')) return null;
  const card = panel.querySelector('.hp-card')?.getBoundingClientRect();
  const root = (document.getElementById('game-root') || document.documentElement).getBoundingClientRect();
  const upright = Boolean(window.matchMedia?.('(orientation: portrait)')?.matches);
  return housePickerDockOf(card, root, upright);
}

let lastDock = '';
/** Tell the homes feature where the window sits (opts.onDock), once per change. */
function syncDock() {
  if (!opts?.onDock) return;
  const dock = housePickerDock();
  const key = dock ? `${dock.side}:${dock.css}` : '';
  if (key === lastDock) return;
  lastDock = key;
  opts.onDock(dock);
}

function change(next, what) {
  opts?.apply?.(normalizeHouse(next), what);
  render();
}

function render() {
  if (!panel || panel.hidden || !opts) return;
  const house = normalizeHouse(opts.getHouse());
  styleParts.set(house.chassis, { ...house.config });
  const lot = opts.lotCard?.() || null;
  const labLots = Array.isArray(opts.labLotCards?.()) ? opts.labLotCards() : [];
  const activeLabLot = labLots.find((c) => c.on) || null;
  const effectiveLot = lot?.on ? lot : activeLabLot ? { sprite: activeLabLot.sprite, name: activeLabLot.name, label: 'Architect of Ur', on: true } : lot;
  const model = housePickerModel(house, effectiveLot);
  panel.querySelector('[data-hp-kicker]').textContent = model.kicker;
  const body = panel.querySelector('[data-hp-body]');
  body.replaceChildren();
  // ChassisPickerUI: every style, each pictured facing the way your house does.
  let pickSeq = 0;
  const grid = el('div', { class: 'hp-styles', role: 'group', 'aria-label': 'House styles' });
  const pick = (choice) => {
    pickSeq += 1;
    const act = housePickerChoose(choice, house, effectiveLot);
    if (choice !== 'lot' && activeLabLot) opts?.setLabLotHouse?.(null);
    if (act.lotHouse != null && !activeLabLot) opts?.setLotHouse?.(act.lotHouse);
    if (act.style) {
      const next = { ...house };
      setHouseStyle(next, act.style);
      const kept = styleParts.get(act.style);
      if (kept) next.config = { ...kept };
      change(next, 'style');
    } else if (act.lotHouse != null || activeLabLot) render();
  };
  // Austin 2026-12-04: your Quarter lot's own house, first (only with a lot).
  if (lot?.sprite) {
    const b = el('button', { type: 'button', class: 'hp-style hp-style-lot', 'aria-pressed': lot.on ? 'true' : 'false', title: HOUSE_PICKER_TEXT.lotTip(lot.label), dataset: { hpStyle: 'lot' } });
    b.append(houseThumb(lotHouse(lot.sprite)), el('span', {}, lot.name));
    b.addEventListener('click', () => {
      if (activeLabLot) opts?.setLabLotHouse?.(null);
      pick('lot');
    });
    grid.append(b);
  }
  for (const id of HOUSE_STYLE_IDS) {
    const style = HOUSE_STYLES[id];
    const b = el('button', { type: 'button', class: 'hp-style', 'aria-pressed': model.pressed === id ? 'true' : 'false', title: style.name, dataset: { hpStyle: id } });
    b.append(houseThumb({ chassis: id, config: defaultHouseConfig(id), facingRight: house.facingRight }), el('span', {}, style.name));
    b.addEventListener('click', () => pick(id));
    grid.append(b);
  }
  body.append(grid);
  if (labLots.length) {
    const sec = el('div', { class: 'hp-lab-section', dataset: { hpLabLots: '1' } });
    const head = el('div', { class: 'hp-lab-head' });
    head.append(el('b', {}, 'Quarter Exteriors'), el('span', { class: 'hp-lab-badge' }, 'Lab T5'));
    const labGrid = el('div', { class: 'hp-styles', role: 'group', 'aria-label': 'Architect of Ur Quarter exteriors' });
    for (const c of labLots) {
      const b = el('button', { type: 'button', class: 'hp-style hp-style-lab-lot', 'aria-pressed': c.on ? 'true' : 'false', title: `${c.name} (Tier 5 Architect of Ur exterior)`, dataset: { hpLabLot: c.sprite } });
      b.append(houseThumb(lotHouse(c.sprite, house.facingRight)), el('span', {}, c.name));
      b.addEventListener('click', () => {
        const seq = ++pickSeq;
        // #2122: apply the Lab exterior immediately so an async setLotHouse(false) cannot race and clobber it;
        // when setLotHouse is synchronous, clear it first so setLabLotHouse wins cleanly.
        if (lot?.on) {
          const res = opts?.setLotHouse?.(false);
          opts?.setLabLotHouse?.(c.sprite);
          if (res && typeof res.then === 'function') {
            res.then(() => {
              if (seq === pickSeq && !opts?.labLotCards?.().some((x) => x.sprite === c.sprite && x.on)) {
                opts?.setLabLotHouse?.(c.sprite);
              }
            });
          }
          return;
        }
        opts?.setLabLotHouse?.(c.sprite);
      });
      labGrid.append(b);
    }
    sec.append(head, labGrid);
    body.append(sec);
  }
  const rows = el('div', { class: 'hp-rows', dataset: { hpRows: model.lotOn ? 'lot' : house.chassis } });
  for (const row of model.rows) {
    const cur = house.config[row.key];
    const line = el('div', { class: 'hp-row', dataset: { hpPart: row.key } });
    const label = el('div');
    const dots = el('span', { class: 'hp-dots', 'aria-hidden': 'true' });
    for (let i = 1; i <= row.choices; i += 1) dots.append(el('i', { class: i === cur ? 'is-on' : '' }));
    label.append(el('b', {}, row.label), dots);
    const step = (dir) => change({ ...house, config: stepHouseConfig(house.chassis, house.config, row.key, dir) }, 'part');
    const prev = el('button', { type: 'button', 'aria-label': `Previous ${row.label}`, dataset: { hpStep: `${row.key}:-1` } }, '‹');
    const next = el('button', { type: 'button', 'aria-label': `Next ${row.label}`, dataset: { hpStep: `${row.key}:1` } }, '›');
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    line.append(label, el('small', {}, `${cur} of ${row.choices}`), prev, next);
    rows.append(line);
  }
  body.append(rows);
  const tools = el('div', { class: 'hp-special' });
  const iconButton = (text, data, icon, hover, title) => {
    const b = el('button', { type: 'button', dataset: data, title });
    const i = el('i', { 'aria-hidden': 'true' });
    i.style.setProperty('--hp-icon', `url("${icon}")`);
    i.style.setProperty('--hp-icon-hover', `url("${hover}")`);
    b.append(i, el('span', {}, text));
    return b;
  };
  const flip = iconButton(HOUSE_PICKER_TEXT.flip, { hpFlip: house.facingRight ? 'right' : 'left' }, CHASSIS_ICONS.chassis_flip, CHASSIS_ICONS.chassis_flip_hover, HOUSE_PICKER_TEXT.flipTip);
  flip.addEventListener('click', () => {
    const next = { ...house };
    flipHouse(next);
    change(next, 'flip');
  });
  const random = iconButton(HOUSE_PICKER_TEXT.random, { hpRandom: '1' }, CHASSIS_ICONS.chassis_randomize, CHASSIS_ICONS.chassis_randomize_hover, '');
  random.addEventListener('click', () => change({ ...house, config: randomHouseConfig(house.chassis) }, 'random'));
  tools.append(flip, random);
  if (!model.random) {
    // Greyed and not clickable, with the reason (Austin: never a control that looks live but does nothing).
    random.disabled = true;
    random.setAttribute('aria-disabled', 'true');
    random.title = model.randomTip;
  }
  if (!model.tools) body.append(el('p', { class: 'hp-note hp-lot-note', dataset: { hpLotNote: '1' } }, model.note));
  // Austin 2026-12-11: the tries are yours until you save; Cancel puts the house back. Under the body, so a
  // phone's docked sheet keeps them in view while its parts scroll.
  const actions = panel.querySelector('[data-hp-actions]');
  const cancel = el('button', { type: 'button', class: 'hp-cancel', dataset: { hpCancel: '1' }, title: HOUSE_PICKER_TEXT.cancelTip }, HOUSE_PICKER_TEXT.cancel);
  const save = el('button', { type: 'button', class: 'hp-save', dataset: { hpSave: '1' } }, HOUSE_PICKER_TEXT.save);
  // ChassisPickerUI setButtonToCorrectState: Save is greyed until something changed.
  if (opts.changed && !opts.changed()) save.disabled = true;
  actions.replaceChildren(cancel, save);
  body.append(tools, el('p', { class: 'hp-note' }, HOUSE_PICKER_TEXT.note));
  syncDock();
}

/**
 * Open the window: { getHouse, apply(next, change), changed(), onClose({ discard }), onDock(dock) }.
 * `changed` says whether the house differs from the one it opened on (Save changes greyed when not).
 * `onDock` hears where the window docks on a phone (housePickerDock) on opening and whenever that
 * changes, and null on closing.
 */
export function openHousePicker(options) {
  if (!ensurePanel()) return false;
  opts = options;
  lastDock = '';
  styleParts.clear();
  panel.hidden = false;
  banner.hidden = false;
  render();
  return true;
}

/** Shut the window: its tries are kept, or with `discard` (Cancel) dropped. */
export function closeHousePicker({ discard = false } = {}) {
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  banner.hidden = true;
  const done = opts?.onClose;
  if (lastDock) opts?.onDock?.(null);
  lastDock = '';
  opts = null;
  done?.({ discard });
}

/** The mode's banner while the window is open (the homes feature keeps notices clear of it), else null. */
export function houseModeBanner() {
  return housePickerOpen() ? banner : null;
}

export function housePickerOpen() {
  return Boolean(panel && !panel.hidden);
}

/** Redraw the window after the house changed from outside it. */
export function refreshHousePicker() {
  render();
}
