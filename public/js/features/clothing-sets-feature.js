/**
 * Saved clothing sets ("Saved outfits"): a feature module (js/feature-host.js)
 * that lets players save, name, reorder, update, and switch clothing-only sets
 * without changing their face, hair, skin, or facial dimensions.
 *
 * - Rules live in js/clothing-sets.js (pure, no DOM).
 * - Persisted in systems.features['clothing-sets'], so outfits travel with the
 *   character save in both solo and multiplayer.
 * - UI mounts inside #avatar-panel (above Your looks) with live 100x144
 *   portraits rendered on the player's CURRENT face/hair/skin.
 * - Slash commands: /clothing (or /outfit) to list, /clothing <N|name> to wear,
 *   /clothing save [name] to save current clothes (wired in slash-commands.js
 *   and features/slash-commands-feature.js).
 *
 * QA: canvas data clothingSets (count), clothingSetsLast;
 * window.groddleClothingSets: { state(), save(name), wear(i), update(i), rename(i, name), move(a, b), remove(i), command(text) };
 * &clothingsetsdemo=N seeds N sample clothing sets from APPEARANCE_PRESETS.
 */
import {
  CLOTHING_SETS_MAX,
  CLOTHING_SETS_TEXT,
  CLOTHING_SET_NAME_MAX,
  FACE_LOOKS_MAX,
  FACE_LOOKS_TEXT,
  NO_CLOTHES,
  applyFaceLook,
  applyOutfit,
  lookPreview,
  outfitPreview,
  setLookDress,
  setOutfitHair,
  setShownLook,
  shownLook,
  takeOffClothes,
  clothingKey,
  clothingListLines,
  createClothingSets,
  faceLookDisplayName,
  faceLookKey,
  findClothingSet,
  isLookSaved,
  moveClothingSet,
  moveFaceLook,
  normalizeClothingSets,
  outfitDisplayName,
  outfitWorn,
  overwriteClothingSet,
  overwriteFaceLook,
  parseClothingCommand,
  removeClothingSet,
  removeFaceLook,
  renameClothingSet,
  renameFaceLook,
  saveClothingSet,
  saveFaceLook,
} from '../clothing-sets.js?v=1df5bdea';
import { APPEARANCE_PRESETS } from '../character-builder.js?v=1b7b37d0';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { wornOutfit, wearOutfit } from '../map-wardrobe.js?v=0d0c1385';

export const CLOTHING_SETS_FEATURE_ID = 'clothing-sets';

/** Same 100x144 portrait size as Your looks (AvatarLookUI.as WIDTH/HEIGHT). */
export const OUTFIT_TILE = Object.freeze({ w: 100, h: 144 });

let state = createClothingSets();
let ui = null;
let engineRef = null;
let last = '';
let activeTab = 'outfits';

const STYLE = `
.clothing-sets { margin: var(--sp-6) 0 0; padding: var(--sp-5) 0 0; border-top: 1px solid var(--border-strong); }
.clothing-sets[hidden], .clothing-sets [hidden] { display: none !important; }
.clothing-sets-section + .clothing-sets-section { margin-top: var(--sp-5); padding-top: var(--sp-4); border-top: 1px dashed var(--border-strong); }
.clothing-sets-dress { display: inline-flex; align-items: center; gap: var(--sp-2); color: var(--text-muted); font-size: var(--fs-xs); font-weight: 700; }
.clothing-sets-dress > :not(span) { flex: none; width: 190px; max-width: 100%; }
.clothing-sets-dress .combo-input { font-size: var(--fs-xs); }
.clothing-sets-dress-select { padding: var(--sp-1) var(--sp-3); border: 1px solid var(--border-strong); border-radius: var(--radius-md); background: var(--surface-card); color: var(--text); font: inherit; font-size: var(--fs-xs); }
.clothing-sets-dress-select:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
/* #2056: the builder's buttons keep their words whole and wrap to a second line instead ('Save outfi' beside Wear). */
#avatar-panel .avatar-actions > button { flex: none; white-space: nowrap; }
#avatar-panel .btn-glitch-secondary { border: 1px solid var(--c-blue-63); background: var(--surface-card); color: var(--c-blue-51); font: inherit; font-weight: 700; border-radius: var(--radius-sm); padding: 0.4rem var(--sp-5); cursor: pointer; }
#avatar-panel .btn-glitch-secondary:hover:not(:disabled) { background: var(--surface-parchment); }
:root.touch-phone #avatar-panel .btn-glitch-secondary { font-size: var(--fs-sm); padding-inline: var(--sp-3); }
#avatar-panel .btn-glitch-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
#avatar-panel .btn-glitch-secondary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.clothing-set.is-showing .clothing-set-wear { border-color: var(--c-blue-63); box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-blue-63) 30%, transparent); }
.clothing-set-badge.is-showing { background: var(--c-blue-63); }
.clothing-set-hair-badge { position: absolute; top: 5px; right: 5px; padding: 1px 6px; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--c-grey-20) 78%, transparent); color: var(--text-inverse); font-size: var(--fs-2xs); font-weight: 800; line-height: 1.4; pointer-events: none; }
.clothing-set-btn[aria-pressed="true"] { background: var(--surface-moss); border-color: var(--status-good); }
.clothing-set-btn.is-wear { border-color: var(--c-blue-63); color: var(--c-blue-51); }
.clothing-sets-head { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); flex-wrap: wrap; }
.clothing-sets-title-wrap { display: flex; align-items: baseline; gap: var(--sp-3); }
.clothing-sets-title { margin: 0; font-size: var(--fs-md); font-weight: 800; }
.clothing-sets-count { margin: 0; color: var(--text-muted); font-size: var(--fs-xs); font-weight: 700; }
.clothing-sets-sub { margin: var(--sp-2) 0 0; color: var(--text-muted); font-size: var(--fs-xs); }
.clothing-sets-empty { margin: var(--sp-3) 0 0; color: var(--text-muted); font-size: var(--fs-sm); }
.clothing-sets-row { display: flex; gap: var(--sp-4); margin: var(--sp-4) 0 0; padding: var(--sp-2) var(--sp-1) var(--sp-4); overflow-x: auto; scroll-snap-type: x proximity; list-style: none; }
.clothing-set { flex: none; width: 118px; display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); scroll-snap-align: start; }
.clothing-set-wear { position: relative; display: block; width: 100px; height: 144px; margin: 0; padding: 0; border: 2px solid var(--border-strong); border-radius: var(--radius-lg); background: radial-gradient(ellipse at 50% 72%, var(--surface-moss) 0%, var(--c-lime-85c) 72%, var(--c-lime-76b) 100%); cursor: pointer; overflow: hidden; }
.clothing-set-wear:hover { border-color: var(--status-good); }
.clothing-set.is-wearing .clothing-set-wear { border-color: var(--status-good); box-shadow: 0 0 0 2px color-mix(in srgb, var(--status-good) 28%, transparent); }
.clothing-set-wear:focus-visible, .clothing-set-btn:focus-visible, .clothing-sets-confirm button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.clothing-set-wear img { display: block; width: 100%; height: 100%; object-fit: contain; }
.clothing-set-wear.is-loading img { visibility: hidden; }
.clothing-set-num { position: absolute; top: 5px; left: 5px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--c-grey-20) 78%, transparent); color: var(--text-inverse); font-size: var(--fs-xs); font-weight: 800; line-height: 20px; text-align: center; pointer-events: none; }
.clothing-set-badge { position: absolute; right: 5px; bottom: 5px; padding: 1px 6px; border-radius: var(--radius-pill); background: var(--status-good); color: var(--text-inverse); font-size: var(--fs-2xs); font-weight: 800; line-height: 1.4; pointer-events: none; }
.clothing-set-name { width: 100%; margin: 0; font-size: var(--fs-xs); font-weight: 800; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.clothing-set-rename-form { display: flex; flex-direction: column; gap: 4px; width: 100%; }
.clothing-set-rename-input { width: 100%; box-sizing: border-box; padding: 3px 6px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface-card); color: var(--text); font: inherit; font-size: var(--fs-xs); text-align: center; }
.clothing-set-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; width: 100%; }
.clothing-set-btn { margin: 0; padding: 2px 7px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-card); color: var(--text); font: inherit; font-size: var(--fs-xs); font-weight: 700; cursor: pointer; line-height: 1.35; }
.clothing-set-btn:hover:not(:disabled) { border-color: var(--status-good); }
.clothing-set-btn:disabled { opacity: 0.4; cursor: default; }
.clothing-set-btn.is-danger:hover:not(:disabled) { border-color: var(--c-red-55); color: var(--c-red-55); }
.clothing-sets-confirm { display: grid; grid-template-columns: auto 1fr; gap: var(--sp-2) var(--sp-5); align-items: center; margin: var(--sp-3) 0 0; padding: var(--sp-4); border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface-parchment); }
.clothing-sets-confirm img { grid-row: span 3; width: 64px; height: 92px; object-fit: contain; }
.clothing-sets-confirm h4 { margin: 0; font-size: var(--fs-sm); }
.clothing-sets-confirm p { margin: 0; font-size: var(--fs-xs); color: var(--text-muted); }
.clothing-sets-confirm-actions { display: flex; gap: var(--sp-3); flex-wrap: wrap; }
`;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function setData(engine, key, value) {
  engine?.setData?.(key, String(value));
}

function publish(engine) {
  setData(engine, 'clothingSets', state.sets.length);
  setData(engine, 'savedLooks', (state.looks || []).length);
  setData(engine, 'clothingSetsLast', last);
}

function panel() {
  return typeof document === 'undefined' ? null : document.getElementById('avatar-panel');
}

function panelOpen() {
  const p = panel();
  return Boolean(p && !p.hidden);
}

/**
 * Current base vector for saving/previewing: when the Character Builder is open,
 * read the live draft (`playerAppearance.vector`) so players can assemble an
 * outfit and save or preview it right away; on the street, read `wornLook`.
 */
function activeVector(engine) {
  if (panelOpen() && engine?.playerAppearance?.vector) return engine.playerAppearance.vector;
  return engine?.wornLook || engine?.playerAppearance?.vector || {};
}

/**
 * #2056 / #2074: the Made for you piece (or Lab coat) on now, 0 for none (js/features/made-for-you-feature.js).
 * What an outfit is saved with, and what the Wearing badge compares.
 */
function currentMade(engine) {
  return Number(engine?.query?.('madeForYouWearing', engine)) || 0;
}

/** #2056: the piece to draw on an outfit's picture: one the player still owns, else none (a saved number alone draws nothing). */
function pictureMade(engine, made) {
  return made ? Number(engine?.query?.('madeForYouOwned', made, engine)) || 0 : 0;
}

function mount(engine) {
  if (ui || typeof document === 'undefined') return ui;
  const host = panel();
  const card = host?.querySelector('.avatar-card');
  if (!card) return null;
  if (!document.getElementById('clothing-sets-css')) {
    const style = el('style');
    style.id = 'clothing-sets-css';
    style.textContent = STYLE;
    document.head.append(style);
  }
  const box = el('section', 'clothing-sets');
  box.id = 'avatar-clothing-sets';
  box.setAttribute('aria-label', `${CLOTHING_SETS_TEXT.title} and ${FACE_LOOKS_TEXT.title.toLowerCase()}`);
  box.dataset.clothingSets = '';

  // I706 (#1677, Austin's pick B 2026-12-21): two rows, both in view: the saved outfits, each shown with
  // one look (the saved look picked below, else your current one), and the saved looks, each shown in one
  // outfit (the "Shown in" choice). Neither row changes as you try things on; saving, picking a look and
  // that choice do. Save look and Save outfit sit with the builder's own buttons.
  const section = (kind) => {
    const T = kind === 'looks' ? FACE_LOOKS_TEXT : CLOTHING_SETS_TEXT;
    const wrap = el('div', 'clothing-sets-section');
    wrap.dataset.savedSection = kind;
    const head = el('div', 'clothing-sets-head');
    const titleWrap = el('div', 'clothing-sets-title-wrap');
    const title = el('h3', 'clothing-sets-title', T.title);
    title.id = `clothing-sets-title-${kind}`;
    title.tabIndex = -1;
    const count = el('p', 'clothing-sets-count');
    count.dataset.clothingSetsCount = kind;
    titleWrap.append(title, count);
    head.append(titleWrap);
    const sub = el('p', 'clothing-sets-sub', T.subtitle);
    const empty = el('p', 'clothing-sets-empty', T.empty);
    const row = el('ul', 'clothing-sets-row');
    row.dataset.clothingSetsRow = kind;
    row.setAttribute('aria-labelledby', title.id);
    wrap.append(head, sub, empty, row);
    return { wrap, head, title, count, sub, empty, row };
  };
  const outfits = section('outfits');
  const looks = section('looks');

  // The looks' outfit: what you have on, no outfit, or one saved outfit.
  const dressWrap = el('label', 'clothing-sets-dress');
  const dressText = el('span', '', FACE_LOOKS_TEXT.dressLabel);
  const dress = el('select', 'clothing-sets-dress-select');
  dress.dataset.savedLookDress = '';
  dress.addEventListener('change', () => setDress(engine, dress.value));
  dressWrap.append(dressText, dress);
  looks.head.append(dressWrap);

  const confirm = el('div', 'clothing-sets-confirm');
  confirm.hidden = true;
  confirm.setAttribute('role', 'alertdialog');
  confirm.setAttribute('aria-labelledby', 'clothing-sets-confirm-title');
  confirm.setAttribute('aria-describedby', 'clothing-sets-confirm-text');
  confirm.dataset.clothingSetsConfirm = '';

  box.append(outfits.wrap, looks.wrap, confirm);

  // Place cleanly right above Your looks (or right after the builder layout).
  const yourLooks = card.querySelector('#avatar-your-looks');
  const layout = card.querySelector('.avatar-builder-layout');
  if (yourLooks) yourLooks.before(box);
  else if (layout) layout.after(box);
  else card.append(box);

  // Save look and Save outfit, before the builder's Wear (Osprey's "Save Look and Save Outfit buttons" up top).
  const actions = card.querySelector('.avatar-actions') || host.querySelector('.avatar-actions');
  const apply = actions?.querySelector('#avatar-apply');
  const saveLookBtn = el('button', 'btn-glitch-secondary clothing-sets-save', FACE_LOOKS_TEXT.saveButton);
  saveLookBtn.type = 'button';
  saveLookBtn.dataset.savedLookSave = '';
  saveLookBtn.title = 'Keep this face, hair and skin in your saved looks';
  saveLookBtn.addEventListener('click', () => saveCurrentLook(engine));
  const saveOutfitBtn = el('button', 'btn-glitch-secondary clothing-sets-save', CLOTHING_SETS_TEXT.saveButton);
  saveOutfitBtn.type = 'button';
  saveOutfitBtn.dataset.clothingSetsSave = '';
  saveOutfitBtn.title = 'Keep these clothes in your saved outfits';
  saveOutfitBtn.addEventListener('click', () => saveCurrent(engine));
  const takeOffBtn = el('button', 'btn-glitch-secondary clothing-sets-takeoff', CLOTHING_SETS_TEXT.takeOffButton);
  takeOffBtn.type = 'button';
  takeOffBtn.dataset.takeOffAll = '';
  takeOffBtn.title = CLOTHING_SETS_TEXT.takeOffTip;
  takeOffBtn.addEventListener('click', () => takeOffAll(engine));
  if (actions) {
    if (apply) apply.before(takeOffBtn, saveLookBtn, saveOutfitBtn);
    else actions.append(takeOffBtn, saveLookBtn, saveOutfitBtn);
  }

  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !confirm.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeConfirm(true);
      return;
    }
    if (e.key === 'Escape' && ui?.renamingId) {
      e.preventDefault();
      e.stopPropagation();
      ui.renamingId = null;
      render(engine);
      return;
    }
    if (e.target?.closest?.('input, select')) e.stopPropagation();
    if ((e.key === 'Enter' || e.key === ' ') && e.target?.closest?.('button')) e.stopPropagation();
  });

  ui = { box, outfits, looks, dress, confirm, takeOffBtn, saveLookBtn, saveOutfitBtn, pendingId: null, pendingKind: null, renamingId: null };
  new MutationObserver(() => {
    if (panelOpen()) render(engine);
  }).observe(host, { attributes: true, attributeFilter: ['hidden'] });
  if (layout) {
    // The whole panel: on a phone the builder's buttons (Reset) stand outside the layout (js/touch-builder.js).
    (layout.closest('#avatar-panel') || layout).addEventListener('click', () => queueMicrotask(() => syncWearingBadges(engine)));
    layout.addEventListener('change', () => queueMicrotask(() => syncWearingBadges(engine)));
  }
  return ui;
}

/** QA (and Shift+L-like jumps): bring one row into view. */
function setTab(engine, nextTab) {
  activeTab = nextTab === 'looks' ? 'looks' : 'outfits';
  if (!ui) return;
  ui.pendingId = null;
  ui.pendingKind = null;
  ui.renamingId = null;
  ui.confirm.hidden = true;
  if (panelOpen()) render(engine);
  ui[activeTab].wrap.scrollIntoView?.({ block: 'nearest' });
}

/** Lightweight update of the Wearing highlight when browsing swatches or sliders in the builder. */
function syncWearingBadges(engine) {
  if (!ui || !panelOpen()) return;
  const base = activeVector(engine);
  const made = currentMade(engine);
  syncTakeOff(engine, base);
  for (const kind of ['outfits', 'looks']) {
    const isLooks = kind === 'looks';
    const currentKey = isLooks ? faceLookKey(base) : '';
    const badgeText = isLooks ? FACE_LOOKS_TEXT.wearingBadge : CLOTHING_SETS_TEXT.wearingBadge;
    ui[kind].row.querySelectorAll('.clothing-set').forEach((li) => {
      const idx = Number(isLooks ? li.dataset.savedLook : li.dataset.clothingSet);
      const item = isLooks ? state.looks?.[idx] : state.sets[idx];
      if (!item) return;
      const wearing = isLooks ? faceLookKey(item.look) === currentKey : outfitWorn(item, base, made);
      li.classList.toggle('is-wearing', wearing);
      const btn = li.querySelector('.clothing-set-wear');
      const badge = btn?.querySelector('.clothing-set-badge[data-badge="wearing"]');
      if (wearing && btn && !badge) {
        const b = el('span', 'clothing-set-badge', badgeText);
        b.dataset.badge = 'wearing';
        btn.append(b);
      } else if (!wearing && badge) badge.remove();
    });
  }
}

let drawQueue = Promise.resolve();
/** `made`: a Made for you piece the player owns, drawn over the look once it has come (#2056). */
function drawInto(engine, img, button, look, made = 0) {
  button.classList.add('is-loading');
  drawQueue = drawQueue.then(async () => {
    if (!img.isConnected) return;
    const piece = made ? Number(await Promise.resolve(engine.query?.('madeForYouReady', made, engine)).catch(() => 0)) || 0 : 0;
    if (!img.isConnected) return;
    const url = await Promise.resolve(engine.lookPortrait?.(look, OUTFIT_TILE, 6, piece)).catch(() => null);
    if (url && img.isConnected) img.src = url;
    button.classList.remove('is-loading');
  }).catch(() => {});
}

function render(engine) {
  if (!mount(engine)) return;
  const base = activeVector(engine);
  // #1946: Saved Outfits / Saved Looks thumbnails render on the player's worn look so browsing
  // presets (e.g. Sunday best) or unsaved drafts never mutates saved portraits (I706 invariant).
  const previewBase = engine?.wornLook || base;
  syncTakeOff(engine, base);
  ui.saveOutfitBtn.disabled = state.sets.length >= CLOTHING_SETS_MAX;
  ui.saveLookBtn.disabled = (state.looks || []).length >= FACE_LOOKS_MAX;
  // The looks' outfit choice.
  const dressNow = state.show?.dress || '';
  ui.dress.replaceChildren();
  const opt = (value, text) => {
    const o = el('option', '', text);
    o.value = value;
    if (value === dressNow) o.selected = true;
    ui.dress.append(o);
  };
  opt('', FACE_LOOKS_TEXT.dressWorn);
  opt('none', FACE_LOOKS_TEXT.dressNone);
  state.sets.forEach((set, i) => opt(set.id, outfitDisplayName(set, i)));
  renderRow(engine, 'outfits', base, previewBase);
  renderRow(engine, 'looks', base, previewBase);
  if (ui.pendingId) {
    const list = ui.pendingKind === 'looks' ? (state.looks || []) : state.sets;
    if (!list.some((s) => s.id === ui.pendingId)) closeConfirm(false);
  }
  publish(engine);
}

function renderRow(engine, kind, base, previewBase = base) {
  const isLooks = kind === 'looks';
  const T = isLooks ? FACE_LOOKS_TEXT : CLOTHING_SETS_TEXT;
  const max = isLooks ? FACE_LOOKS_MAX : CLOTHING_SETS_MAX;
  const items = isLooks ? (state.looks || []) : state.sets;
  const part = ui[kind];
  const currentKey = isLooks ? faceLookKey(base) : '';
  const made = currentMade(engine);
  const shownId = state.show?.look || '';
  const n = items.length;
  // #2056: what the looks are shown in: a saved outfit's piece, none for 'none', else the one on now.
  const dress = state.show?.dress || '';
  const dressSet = dress && dress !== 'none' ? state.sets.find((x) => x.id === dress) : null;
  const lookMade = dress === 'none' ? 0 : dressSet && dressSet.made !== undefined ? dressSet.made : made;

  part.count.textContent = T.count(n, max);
  part.empty.hidden = n > 0;
  part.row.hidden = n === 0;
  part.row.replaceChildren();

  items.forEach((entry, i) => {
    const label = isLooks ? faceLookDisplayName(entry, i) : outfitDisplayName(entry, i);
    const num = i + 1;
    const wearing = isLooks ? faceLookKey(entry.look) === currentKey : outfitWorn(entry, base, made);
    const showing = isLooks && entry.id === shownId;
    const previewLook = isLooks ? lookPreview(state, entry, previewBase) : outfitPreview(state, entry, previewBase);

    const li = el('li', 'clothing-set');
    li.classList.toggle('is-wearing', wearing);
    li.classList.toggle('is-showing', showing);
    if (isLooks) {
      li.dataset.savedLook = String(i);
      li.dataset.savedLookId = entry.id;
    } else {
      li.dataset.clothingSet = String(i);
      li.dataset.clothingSetId = entry.id;
    }

    // An outfit's picture wears it (with the look shown); a look's picture shows it on every outfit.
    const wearBtn = el('button', 'clothing-set-wear');
    wearBtn.type = 'button';
    const tip = isLooks ? (showing ? T.hideTip(label) : T.showTip(label)) : T.wearTip(label, num);
    wearBtn.title = tip;
    wearBtn.setAttribute('aria-label', tip);
    if (isLooks) {
      wearBtn.dataset.savedLookShow = String(i);
      wearBtn.setAttribute('aria-pressed', showing ? 'true' : 'false');
    } else wearBtn.dataset.clothingSetWear = String(i);

    const img = el('img');
    img.alt = '';
    img.width = OUTFIT_TILE.w;
    img.height = OUTFIT_TILE.h;
    img.draggable = false;

    const numBadge = el('span', 'clothing-set-num', String(num));
    wearBtn.append(img, numBadge);
    if (showing) {
      const b = el('span', 'clothing-set-badge is-showing', T.showingBadge);
      b.dataset.badge = 'showing';
      wearBtn.append(b);
    } else if (wearing) {
      const b = el('span', 'clothing-set-badge', T.wearingBadge);
      b.dataset.badge = 'wearing';
      wearBtn.append(b);
    }
    if (!isLooks && entry.withHair) wearBtn.append(el('span', 'clothing-set-hair-badge', CLOTHING_SETS_TEXT.hairBadge));
    wearBtn.addEventListener('click', () => (isLooks ? showLookAt(engine, i) : wearAt(engine, i)));

    li.append(wearBtn);

    if (ui.renamingId === entry.id) {
      const rForm = el('form', 'clothing-set-rename-form');
      const rInput = el('input', 'clothing-set-rename-input');
      rInput.type = 'text';
      rInput.maxLength = CLOTHING_SET_NAME_MAX;
      rInput.value = entry.name || '';
      rInput.placeholder = isLooks ? `Look ${num}` : `Outfit ${num}`;
      rInput.setAttribute('aria-label', T.renameTip(label));
      if (isLooks) rInput.dataset.savedLookRenameInput = String(i);
      else rInput.dataset.clothingSetRenameInput = String(i);
      const rActions = el('div', 'clothing-set-actions');
      const okBtn = el('button', 'clothing-set-btn', 'Save');
      okBtn.type = 'submit';
      const cancelBtn = el('button', 'clothing-set-btn', 'Cancel');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', () => {
        ui.renamingId = null;
        render(engine);
      });
      rActions.append(okBtn, cancelBtn);
      rForm.append(rInput, rActions);
      rForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (isLooks) renameLookAt(engine, i, rInput.value);
        else renameAt(engine, i, rInput.value);
      });
      li.append(rForm);
      queueMicrotask(() => { rInput.focus?.(); rInput.select?.(); });
    } else {
      const nameEl = el('p', 'clothing-set-name', label);
      nameEl.title = label;
      li.append(nameEl);

      const actions = el('div', 'clothing-set-actions');
      if (isLooks) {
        const wearLook = el('button', 'clothing-set-btn is-wear', T.wearButton);
        wearLook.type = 'button';
        wearLook.title = T.wearButtonTip(label);
        wearLook.setAttribute('aria-label', T.wearButtonTip(label));
        wearLook.dataset.savedLookWear = String(i);
        wearLook.addEventListener('click', () => applyLookAt(engine, i));
        actions.append(wearLook);
      } else {
        const hair = el('button', 'clothing-set-btn', CLOTHING_SETS_TEXT.hairButton);
        hair.type = 'button';
        const on = Boolean(entry.withHair);
        hair.setAttribute('aria-pressed', on ? 'true' : 'false');
        hair.title = on ? CLOTHING_SETS_TEXT.hairTipOn(label) : CLOTHING_SETS_TEXT.hairTipOff(label);
        hair.setAttribute('aria-label', hair.title);
        hair.dataset.clothingSetHair = String(i);
        markOff(hair, entry.hair ? '' : 'Update this outfit to keep its hair');
        hair.addEventListener('click', () => toggleHairAt(engine, i));
        actions.append(hair);
      }
      if (n > 1) {
        const left = el('button', 'clothing-set-btn', '←');
        left.type = 'button';
        left.title = T.moveLeftTip;
        markOff(left, i === 0 ? 'Already first' : '');
        left.setAttribute('aria-label', `${T.moveLeftTip}: ${label}`);
        if (isLooks) left.dataset.savedLookLeft = String(i);
        else left.dataset.clothingSetLeft = String(i);
        left.addEventListener('click', () => {
          if (i === 0) return;
          if (isLooks) moveLookAt(engine, i, i - 1);
          else moveAt(engine, i, i - 1);
        });

        const right = el('button', 'clothing-set-btn', '→');
        right.type = 'button';
        right.title = T.moveRightTip;
        markOff(right, i === n - 1 ? 'Already last' : '');
        right.setAttribute('aria-label', `${T.moveRightTip}: ${label}`);
        if (isLooks) right.dataset.savedLookRight = String(i);
        else right.dataset.clothingSetRight = String(i);
        right.addEventListener('click', () => {
          if (i === n - 1) return;
          if (isLooks) moveLookAt(engine, i, i + 1);
          else moveAt(engine, i, i + 1);
        });
        actions.append(left, right);
      }

      const updateBtn = el('button', 'clothing-set-btn', T.updateButton);
      updateBtn.type = 'button';
      updateBtn.title = T.updateTip(label);
      if (isLooks) updateBtn.dataset.savedLookUpdate = String(i);
      else updateBtn.dataset.clothingSetUpdate = String(i);
      updateBtn.addEventListener('click', () => (isLooks ? updateLookAt(engine, i) : updateAt(engine, i)));

      const renameBtn = el('button', 'clothing-set-btn', T.renameButton);
      renameBtn.type = 'button';
      renameBtn.title = T.renameTip(label);
      if (isLooks) renameBtn.dataset.savedLookRename = String(i);
      else renameBtn.dataset.clothingSetRename = String(i);
      renameBtn.addEventListener('click', () => {
        ui.renamingId = entry.id;
        render(engine);
      });

      const removeBtn = el('button', 'clothing-set-btn is-danger', T.removeButton);
      removeBtn.type = 'button';
      removeBtn.title = T.removeTip(label);
      if (isLooks) removeBtn.dataset.savedLookRemove = String(i);
      else removeBtn.dataset.clothingSetRemove = String(i);
      removeBtn.addEventListener('click', () => (isLooks ? askRemoveLook(engine, i, img.src) : askRemove(engine, i, img.src)));

      actions.append(updateBtn, renameBtn, removeBtn);
      li.append(actions);
    }

    part.row.append(li);
    drawInto(engine, img, wearBtn, previewLook, pictureMade(engine, isLooks ? lookMade : entry.made));
  });
}

/** I706: show saved look `i` on every outfit (again: back to your current look). */
function showLookAt(engine, i) {
  const entry = state.looks?.[i];
  if (!entry) return false;
  setShownLook(state, state.show?.look === entry.id ? '' : entry.id);
  last = `look:show:${state.show.look ? i + 1 : 0}`;
  engine.save?.();
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

/** I706: the looks' outfit ('' what you have on, 'none', or a saved outfit's id). */
function setDress(engine, id) {
  setLookDress(state, id);
  last = `look:dress:${state.show.dress || 'worn'}`;
  engine.save?.();
  if (panelOpen()) render(engine);
  else publish(engine);
  return state.show.dress;
}

/** I706: saved outfit `i` wears the hair it was saved with, or the look's. */
function toggleHairAt(engine, i) {
  const set = state.sets[i];
  if (!set) return false;
  const res = setOutfitHair(state, i, !set.withHair);
  if (!res.ok) return false;
  last = `hair:${i + 1}:${set.withHair ? 'own' : 'look'}`;
  engine.save?.();
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

/** #1943: true when any standard clothing slot, Lab coat / Made-for-you piece, or map outfit is worn. */
function hasClothesOn(engine, base = activeVector(engine)) {
  return clothingKey(base) !== clothingKey(NO_CLOTHES)
    || Boolean(engine?.query?.('madeForYouWorn'))
    || Boolean(wornOutfit());
}

/** I736 / #1943: the button waits, and says why, when there is nothing to take off. */
function syncTakeOff(engine, base = activeVector(engine)) {
  if (ui?.takeOffBtn) markOff(ui.takeOffBtn, hasClothesOn(engine, base) ? '' : CLOTHING_SETS_TEXT.takeOffNothing);
}

/** I736 / #1943: every piece of clothing (including Lab coats / Made-for-you & map outfits) off the builder's draft. */
function takeOffAll(engine) {
  if (!panelOpen() || !engine?.draftLook) return false;
  const base = activeVector(engine);
  if (!hasClothesOn(engine, base)) return false;
  if (engine.query?.('madeForYouWorn')) engine.query?.('madeForYouTakeOff', engine);
  if (wornOutfit()) wearOutfit('');
  engine.draftLook(takeOffClothes(base));
  last = 'takeoff';
  render(engine);
  return true;
}

function saveCurrent(engine, name = '', { silent = false } = {}) {
  const res = saveClothingSet(state, activeVector(engine), name, Date.now(), currentMade(engine));
  if (!res.ok) {
    last = 'save:full';
    if (!silent) engine.toast?.(CLOTHING_SETS_TEXT.full, 3000);
    publish(engine);
    return { ok: false, line: CLOTHING_SETS_TEXT.full };
  }
  const num = res.index + 1;
  const label = outfitDisplayName(res.set, res.index);
  const line = CLOTHING_SETS_TEXT.saved(label, num);
  last = `save:${num}`;
  engine.save?.();
  if (!silent) engine.toast?.(line, 2600);
  if (panelOpen()) render(engine);
  else publish(engine);
  return { ok: true, index: res.index, set: res.set, line };
}

function wearAt(engine, i, { silent = false } = {}) {
  const set = state.sets[i];
  if (!set) return { ok: false, line: '' };
  // I706 / #1946: in the builder an outfit goes on with the look shown on it; when no saved look is
  // picked, merge onto engine.wornLook (not an unsaved preset draft like Sunday best) so browsing presets
  // can never accidentally save a preset's face/hair over the player's look.
  const look = panelOpen() ? shownLook(state) : null;
  const baseLook = engine?.wornLook || activeVector(engine);
  const merged = applyOutfit(look ? applyFaceLook(baseLook, look.look) : baseLook, set);
  // #2074 / #2056: its Made for you piece goes on, or comes off (0), when the player still owns it; an outfit
  // saved before pieces were kept leaves a non-conflicting piece on, but #2368 takes off a piece whose slot the outfit explicitly fills.
  if (set.made !== undefined) {
    engine.query?.('madeForYouWear', set.made, engine);
  } else {
    for (const [slot, val] of Object.entries(set.clothes?.outfit || {})) {
      if (val && val !== 'none') engine.query?.('madeForYouPicked', slot, engine);
    }
  }
  engine.wearLook?.(merged);
  const label = outfitDisplayName(set, i);
  const lookIndex = look ? state.looks.indexOf(look) : -1;
  const line = look ? CLOTHING_SETS_TEXT.wornWith(label, faceLookDisplayName(look, lookIndex)) : CLOTHING_SETS_TEXT.worn(label);
  last = `wear:${i + 1}`;
  engine.save?.();
  if (!silent) engine.toast?.(line, 2200);
  if (panelOpen()) render(engine);
  else publish(engine);
  return { ok: true, index: i, set, line };
}

function updateAt(engine, i) {
  const res = overwriteClothingSet(state, i, activeVector(engine), Date.now(), currentMade(engine));
  if (!res.ok) return false;
  const num = i + 1;
  const label = outfitDisplayName(res.set, i);
  last = `update:${num}`;
  engine.save?.();
  engine.toast?.(CLOTHING_SETS_TEXT.updated(label, num), 2400);
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function renameAt(engine, i, name) {
  const res = renameClothingSet(state, i, name);
  if (!res.ok) return false;
  const num = i + 1;
  const label = outfitDisplayName(res.set, i);
  if (ui) ui.renamingId = null;
  last = `rename:${num}`;
  engine.save?.();
  engine.toast?.(CLOTHING_SETS_TEXT.renamed(label, num), 2200);
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function moveAt(engine, from, to) {
  if (!moveClothingSet(state, from, to)) return false;
  last = `move:${from + 1}->${to + 1}`;
  engine.save?.();
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function askRemove(engine, i, picture = '') {
  const set = state.sets[i];
  if (!set || !ui) return false;
  const label = outfitDisplayName(set, i);
  ui.pendingId = set.id;
  ui.pendingKind = 'outfits';
  const c = ui.confirm;
  c.replaceChildren();
  const img = el('img');
  img.alt = '';
  if (picture) img.src = picture;
  const h = el('h4', '', CLOTHING_SETS_TEXT.confirmTitle(label));
  h.id = 'clothing-sets-confirm-title';
  const p = el('p', '', CLOTHING_SETS_TEXT.confirmText);
  p.id = 'clothing-sets-confirm-text';
  const actions = el('div', 'clothing-sets-confirm-actions');
  const no = el('button', 'btn-glitch-back', CLOTHING_SETS_TEXT.confirmNo);
  no.type = 'button';
  no.dataset.clothingSetsNo = '';
  const yes = el('button', 'btn-glitch-primary', CLOTHING_SETS_TEXT.confirmYes);
  yes.type = 'button';
  yes.dataset.clothingSetsYes = '';
  no.addEventListener('click', () => closeConfirm(true));
  yes.addEventListener('click', () => {
    const idx = state.sets.findIndex((s) => s.id === ui.pendingId);
    const gone = idx >= 0 ? removeClothingSet(state, idx) : null;
    ui.pendingId = null;
    ui.pendingKind = null;
    c.hidden = true;
    if (gone) {
      const goneLabel = outfitDisplayName(gone, idx);
      last = `remove:${idx + 1}`;
      engine.save?.();
      engine.toast?.(CLOTHING_SETS_TEXT.removed(goneLabel), 2200);
    }
    render(engine);
  });
  actions.append(no, yes);
  c.append(img, h, p, actions);
  c.hidden = false;
  no.focus({ preventScroll: true });
  c.scrollIntoView?.({ block: 'nearest' });
  return true;
}

// —— Saved Looks (Face, Hair & Makeup, #1383) ————————————————————————————

function saveCurrentLook(engine, name = '', { silent = false } = {}) {
  const res = saveFaceLook(state, activeVector(engine), name, Date.now());
  if (!res.ok) {
    last = 'look:save:full';
    if (!silent) engine.toast?.(FACE_LOOKS_TEXT.full, 3000);
    publish(engine);
    return { ok: false, line: FACE_LOOKS_TEXT.full };
  }
  const num = res.index + 1;
  const label = faceLookDisplayName(res.entry, res.index);
  const line = FACE_LOOKS_TEXT.saved(label, num);
  last = `look:save:${num}`;
  engine.save?.();
  if (!silent) engine.toast?.(line, 2600);
  if (panelOpen()) render(engine);
  else publish(engine);
  return { ok: true, index: res.index, entry: res.entry, line };
}

function applyLookAt(engine, i, { silent = false } = {}) {
  const entry = state.looks?.[i];
  if (!entry) return { ok: false, line: '' };
  const merged = applyFaceLook(activeVector(engine), entry.look);
  engine.wearLook?.(merged);
  const label = faceLookDisplayName(entry, i);
  const line = FACE_LOOKS_TEXT.worn(label);
  last = `look:apply:${i + 1}`;
  engine.save?.();
  if (!silent) engine.toast?.(line, 2200);
  if (panelOpen()) render(engine);
  else publish(engine);
  return { ok: true, index: i, entry, line };
}

function updateLookAt(engine, i) {
  const res = overwriteFaceLook(state, i, activeVector(engine), Date.now());
  if (!res.ok) return false;
  const num = i + 1;
  const label = faceLookDisplayName(res.entry, i);
  last = `look:update:${num}`;
  engine.save?.();
  engine.toast?.(FACE_LOOKS_TEXT.updated(label, num), 2400);
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function renameLookAt(engine, i, name) {
  const res = renameFaceLook(state, i, name);
  if (!res.ok) return false;
  const num = i + 1;
  const label = faceLookDisplayName(res.entry, i);
  if (ui) ui.renamingId = null;
  last = `look:rename:${num}`;
  engine.save?.();
  engine.toast?.(FACE_LOOKS_TEXT.renamed(label, num), 2200);
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function moveLookAt(engine, from, to) {
  if (!moveFaceLook(state, from, to)) return false;
  last = `look:move:${from + 1}->${to + 1}`;
  engine.save?.();
  if (panelOpen()) render(engine);
  else publish(engine);
  return true;
}

function askRemoveLook(engine, i, picture = '') {
  const entry = state.looks?.[i];
  if (!entry || !ui) return false;
  const label = faceLookDisplayName(entry, i);
  ui.pendingId = entry.id;
  ui.pendingKind = 'looks';
  const c = ui.confirm;
  c.replaceChildren();
  const img = el('img');
  img.alt = '';
  if (picture) img.src = picture;
  const h = el('h4', '', FACE_LOOKS_TEXT.confirmTitle(label));
  h.id = 'clothing-sets-confirm-title';
  const p = el('p', '', FACE_LOOKS_TEXT.confirmText);
  p.id = 'clothing-sets-confirm-text';
  const actions = el('div', 'clothing-sets-confirm-actions');
  const no = el('button', 'btn-glitch-back', FACE_LOOKS_TEXT.confirmNo);
  no.type = 'button';
  no.dataset.clothingSetsNo = '';
  const yes = el('button', 'btn-glitch-primary', FACE_LOOKS_TEXT.confirmYes);
  yes.type = 'button';
  yes.dataset.clothingSetsYes = '';
  no.addEventListener('click', () => closeConfirm(true));
  yes.addEventListener('click', () => {
    const idx = (state.looks || []).findIndex((l) => l.id === ui.pendingId);
    const gone = idx >= 0 ? removeFaceLook(state, idx) : null;
    ui.pendingId = null;
    ui.pendingKind = null;
    c.hidden = true;
    if (gone) {
      const goneLabel = faceLookDisplayName(gone, idx);
      last = `look:remove:${idx + 1}`;
      engine.save?.();
      engine.toast?.(FACE_LOOKS_TEXT.removed(goneLabel), 2200);
    }
    render(engine);
  });
  actions.append(no, yes);
  c.append(img, h, p, actions);
  c.hidden = false;
  no.focus({ preventScroll: true });
  c.scrollIntoView?.({ block: 'nearest' });
  return true;
}

function closeConfirm(focusBack) {
  if (!ui) return;
  const was = ui.pendingId;
  const kind = ui.pendingKind;
  ui.pendingId = null;
  ui.pendingKind = null;
  ui.confirm.hidden = true;
  if (focusBack && was) {
    const list = kind === 'looks' ? (state.looks || []) : state.sets;
    const attr = kind === 'looks' ? 'data-saved-look-remove' : 'data-clothing-set-remove';
    const idx = list.findIndex((s) => s.id === was);
    (ui.row.querySelector(`[${attr}="${idx}"]`) || ui.title).focus({ preventScroll: true });
  }
}

/** Run a `/clothing ...` or `/outfit ...` slash command (called by slash-commands-feature). */
function runClothingCommand(text, engine) {
  const parsed = parseClothingCommand(text);
  if (!parsed) return null;
  if (parsed.action === 'list') {
    const lines = clothingListLines(state, activeVector(engine), currentMade(engine));
    last = 'cmd:list';
    publish(engine);
    return { ok: true, how: 'list', lines };
  }
  if (parsed.action === 'save') {
    const res = saveCurrent(engine, parsed.name, { silent: true });
    return { ok: res.ok, how: res.ok ? 'save' : 'full', line: res.line };
  }
  const found = findClothingSet(state, parsed.query);
  if (!found) {
    last = 'cmd:missing';
    publish(engine);
    return { ok: false, how: 'missing', line: CLOTHING_SETS_TEXT.notFound(parsed.query) };
  }
  const res = wearAt(engine, found.index, { silent: true });
  return { ok: res.ok, how: 'wear', line: res.line };
}

/** &clothingsetsdemo=N: seed N sample clothing sets from APPEARANCE_PRESETS (solo/local QA). */
function demo(engine) {
  const n = Math.max(0, Math.min(CLOTHING_SETS_MAX, Math.floor(Number(engine.param?.('clothingsetsdemo')) || 0)));
  if (!n) return;
  const presets = Object.values(APPEARANCE_PRESETS).filter((p) => p.appearance?.vector);
  state = createClothingSets();
  const now = Date.now();
  for (let i = 0; i < n; i += 1) {
    const p = presets[i % presets.length];
    saveClothingSet(state, p.appearance.vector, p.label || '', now - (n - i) * 60_000);
  }
  last = `demo:${n}`;
}

export const clothingSetsFeature = {
  id: CLOTHING_SETS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    demo(engine);
    mount(engine);
    if (typeof window !== 'undefined') {
      exposeQA('groddleClothingSets', {
        state: () => JSON.parse(JSON.stringify(state)),
        save: (name = '') => saveCurrent(engine, name),
        wear: (i) => wearAt(engine, i),
        update: (i) => updateAt(engine, i),
        rename: (i, name) => renameAt(engine, i, name),
        move: (a, b) => moveAt(engine, a, b),
        remove: (i) => {
          const gone = removeClothingSet(state, i);
          if (!gone) return false;
          engine.save?.();
          if (panelOpen()) render(engine);
          else publish(engine);
          return true;
        },
        setTab: (tab) => setTab(engine, tab),
        saveLook: (name = '') => saveCurrentLook(engine, name),
        applyLook: (i) => applyLookAt(engine, i),
        updateLook: (i) => updateLookAt(engine, i),
        renameLook: (i, name) => renameLookAt(engine, i, name),
        moveLook: (a, b) => moveLookAt(engine, a, b),
        removeLook: (i) => {
          const gone = removeFaceLook(state, i);
          if (!gone) return false;
          engine.save?.();
          if (panelOpen()) render(engine);
          else publish(engine);
          return true;
        },
        command: (text) => runClothingCommand(text, engine),
      });
    }
    publish(engine);
  },

  save() {
    return JSON.parse(JSON.stringify(state));
  },

  restore(slice, engine) {
    state = slice && typeof slice === 'object' ? normalizeClothingSets(slice) : createClothingSets();
    if (engine) {
      demo(engine);
      if (panelOpen()) render(engine);
      publish(engine);
    }
  },

  /** #1892, features/your-looks-feature.js: whether a saved look in a saved outfit is this very look (keyOf: what is worn). */
  lookIsSaved(vector, keyOf) {
    return isLookSaved(state, vector, keyOf);
  },

  /** features/slash-commands-feature.js: answer /clothing and /outfit. */
  clothingCommand(text, engine) {
    return runClothingCommand(text, engine || engineRef);
  },

  /** Tests: reset internal state cleanly. */
  _reset() {
    state = createClothingSets();
    last = '';
    activeTab = 'outfits';
    if (ui) {
      ui.pendingId = null;
      ui.pendingKind = null;
      ui.renamingId = null;
    }
  },
};
