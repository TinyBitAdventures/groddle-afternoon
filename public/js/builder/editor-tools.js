/**
 * LEVEL BUILDER tools from the LocoDeco video review (research/coverage/
 * locodeco-video-review-2026-11-29.md items 2 and 3, and the pointer readout):
 *
 * - the inspector's buttons for what were keys only: Forward, Back, To front, To back,
 *   Duplicate (Ctrl/Cmd+D too), Delete and Move to layer (LocoDeco's "z up", "to front", "clone",
 *   "change layer"), so a player who never opens the key sheet, or has no keys (touch), finds them;
 * - "What's here?": a right-click (or a long press) over stacked art lists everything under the
 *   pointer with a thumbnail, its name and layer (js/builder/here-list.js); pick one to select it;
 * - the readout: the street x, y under the pointer and the id of what is topmost there, in the
 *   corner of the view; a click copies "x, y id" for telling an agent where.
 *
 * The editor owns the state and the edits; this module gets them through `ctx`:
 *   { el, btn, say, canvas, host, street, streetKey, editable, readOnlyNote, decoOf, layerOf,
 *     offsets, locked, hidden, selected, select, selectGeo, zOrder, remove, commit, setActiveLayer,
 *     toWorld, deco hit test `hit(layer, deco, p)`, geometry under a point `geoAt(p)`,
 *     `cancelDrag()`, `assets()` }
 *
 *   mountTools(ctx) -> { readout, inspectorSection(), duplicate(), here(p), openHere(p, at), state() }
 */
import { nextDecoId } from './ops.js?v=27c7796f';
import { relayerPosition } from './zone.js?v=cddeed9c';
import { thumbUrl, NEW_ART_BUNDLE } from './deco-search.js?v=b4e73dd8';
import { hereList, hereWords, readoutWords, worldPoint } from './here-list.js?v=08f7a839';

/** How far a duplicate lands from its original (street px, right and down), as LocoDeco's clone did beside it. */
export const DUPLICATE_OFFSET = 16;
/** A press held this long without moving opens "What's here?" (touch and pens). */
export const LONG_PRESS_MS = 550;
const LONG_PRESS_SLOP = 10;

/** PURE: layers front first (highest z), then later in the file first. */
function frontFirst(layers) {
  return (layers || []).map((l, i) => ({ l, i })).sort((a, b) => (Number(b.l.z) || 0) - (Number(a.l.z) || 0) || b.i - a.i).map(({ l }) => l);
}

/**
 * PURE: the ops that duplicate decos ([{ layer, deco }]) on their own layers, DUPLICATE_OFFSET
 * right and down, each on top of its layer (copies keep their order among themselves). Returns
 * { ops, ids } with the copies' new ids in the same order.
 */
export function duplicateOps(street, streetKey, picks, offset = DUPLICATE_OFFSET) {
  const taken = new Set();
  const top = new Map();
  const ops = [];
  const ids = [];
  const sorted = [...picks].sort((a, b) => (Number(a.deco.z) || 0) - (Number(b.deco.z) || 0));
  for (const { layer, deco } of sorted) {
    if (!top.has(layer.id)) top.set(layer.id, (layer.decos || []).reduce((m, d) => Math.max(m, Number(d.z) || 0), 0));
    const z = top.get(layer.id) + 1;
    top.set(layer.id, z);
    const id = nextDecoId(street, taken);
    taken.add(id);
    const copy = { ...JSON.parse(JSON.stringify(deco)), id, x: Math.round(deco.x + offset), y: Math.round(deco.y + offset), z };
    ops.push({ op: 'deco.add', street: streetKey, layer: layer.id, deco: copy });
    ids.push(id);
  }
  // Back in the order they were picked, so the selection reads as before.
  const order = picks.map((p) => sorted.indexOf(p));
  return { ops, ids: order.map((i) => ids[i]) };
}

/** PURE: the deco.move ops that put decos on another layer where they appear now (none for decos already there). */
export function moveToLayerOps(street, streetKey, picks, to, offsets = {}) {
  return picks.filter(({ layer }) => layer.id !== to.id).map(({ layer, deco }) => ({ op: 'deco.move', street: streetKey, id: deco.id, layer: to.id, set: relayerPosition(street, layer, to, deco, offsets) }));
}

export function mountTools(ctx) {
  const { el, btn } = ctx;
  let last = null; // { at, top } under the pointer (the readout)

  // —— The readout ——
  const readout = el('button', { type: 'button', class: 'builder-readout', 'data-builder-readout': '', title: 'Where the pointer is in the street. Click to copy it.', 'aria-label': 'Pointer position. Click to copy it.' }, 'x, y');
  readout.addEventListener('click', async () => {
    if (!last) return ctx.say('Point at the street first.');
    const { copy } = readoutWords(last.at, last.top);
    try {
      await navigator.clipboard.writeText(copy);
      ctx.say(`Copied ${copy}.`);
    } catch {
      ctx.say(`Copy this: ${copy}`);
    }
  });
  let rafPending = false;
  let lastPointer = null;
  ctx.canvas.addEventListener('pointermove', (e) => {
    const r = ctx.canvas.getBoundingClientRect();
    lastPointer = { cx: e.clientX - r.left, cy: e.clientY - r.top };
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      updateReadout();
    });
  });
  function updateReadout() {
    const s = ctx.street();
    if (!s || !lastPointer) return;
    const p = ctx.toWorld(lastPointer.cx, lastPointer.cy);
    const top = here(p)[0] || null;
    last = { at: worldPoint(s, p), top };
    const { text } = readoutWords(last.at, top);
    readout.textContent = text;
    readout.dataset.copy = readoutWords(last.at, top).copy;
  }

  // —— What's here? ——
  /** Everything under a screen point, topmost first (js/builder/here-list.js). */
  function here(p) {
    const s = ctx.street();
    if (!s) return [];
    return hereList(s.layers, { hit: (layer, d) => ctx.hit(layer, d, p), geo: ctx.geoAt(p), hidden: ctx.hidden, locked: ctx.locked });
  }
  const hereTitle = el('h2', { class: 'builder-h', id: 'builder-here-title', text: 'What\'s here?' });
  const hereItems = el('ul', { class: 'builder-here-list', role: 'listbox', 'aria-labelledby': 'builder-here-title' });
  const hereClose = btn('Close', { class: 'builder-mini' });
  const menu = el('div', { class: 'builder-here', role: 'dialog', 'aria-labelledby': 'builder-here-title', hidden: true, 'data-builder-here': '' },
    el('div', { class: 'builder-row' }, hereTitle, hereClose), hereItems);
  ctx.host.append(menu);
  hereClose.addEventListener('click', () => closeHere());
  function thumbOf(entry) {
    if (entry.kind === 'geo') return el('span', { class: 'builder-here-geo', 'aria-hidden': 'true', text: hereWords(entry).name[0] });
    const asset = ctx.assets()?.[entry.sprite];
    const row = asset?.origin === 'new' ? { name: entry.sprite, bundle: NEW_ART_BUNDLE, sha256: asset.sha256 } : { name: entry.sprite };
    return el('img', { src: thumbUrl(row), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
  }
  function closeHere() {
    if (menu.hidden) return;
    menu.hidden = true;
    ctx.canvas.focus();
  }
  /** Open the list for a screen point `p`, the menu at canvas px `at`. */
  function openHere(p, at) {
    const list = here(p);
    if (!list.length) { closeHere(); return ctx.say('Nothing here. Layers you hid with the eye are left out.'); }
    hereItems.replaceChildren(...list.map((entry, i) => {
      const w = hereWords(entry);
      const item = el('button', { type: 'button', class: 'builder-here-item', role: 'option', 'data-here': entry.key || entry.id, 'aria-selected': 'false', title: `${w.name}, ${w.where}` },
        thumbOf(entry), el('span', { class: 'builder-here-name', text: w.name }), el('span', { class: 'builder-here-where', text: w.where }));
      item.addEventListener('click', () => {
        closeHere();
        if (entry.kind === 'geo') ctx.selectGeo([entry.key]);
        else ctx.select([entry.id]);
        ctx.say(`Selected ${w.name} (${w.where}).`);
      });
      item.dataset.index = String(i);
      return el('li', {}, item);
    }));
    hereTitle.textContent = list.length === 1 ? 'What\'s here? 1 thing' : `What's here? ${list.length} things`;
    menu.hidden = false;
    // Inside the view, by the pointer.
    const W = ctx.host.clientWidth;
    const H = ctx.host.clientHeight;
    const mw = Math.min(menu.offsetWidth || 280, W);
    const mh = Math.min(menu.offsetHeight || 200, H);
    menu.style.left = `${Math.max(4, Math.min(W - mw - 4, at.x + 6))}px`;
    menu.style.top = `${Math.max(4, Math.min(H - mh - 4, at.y + 6))}px`;
    hereItems.querySelector('button')?.focus();
  }
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeHere(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...hereItems.querySelectorAll('button')];
    const i = all.indexOf(document.activeElement);
    all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeHere(); });

  const canvasPoint = (e) => {
    const r = ctx.canvas.getBoundingClientRect();
    return { cx: e.clientX - r.left, cy: e.clientY - r.top };
  };
  ctx.canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (ctx.walking?.()) return;
    const { cx, cy } = canvasPoint(e);
    openHere(ctx.toWorld(cx, cy), { x: cx, y: cy });
  });
  // A long press (touch, pen): the same list. Moving the finger first is a drag, as before.
  let press = null;
  ctx.canvas.addEventListener('pointerdown', (e) => {
    clearTimeout(press?.timer);
    press = null;
    if (e.pointerType === 'mouse' || ctx.walking?.()) return;
    const at = canvasPoint(e);
    press = { at, timer: setTimeout(() => {
      press = null;
      ctx.cancelDrag();
      openHere(ctx.toWorld(at.cx, at.cy), { x: at.cx, y: at.cy });
    }, LONG_PRESS_MS) };
  });
  ctx.canvas.addEventListener('pointermove', (e) => {
    if (!press) return;
    const p = canvasPoint(e);
    if (Math.hypot(p.cx - press.at.cx, p.cy - press.at.cy) > LONG_PRESS_SLOP) { clearTimeout(press.timer); press = null; }
  });
  for (const ev of ['pointerup', 'pointercancel']) ctx.canvas.addEventListener(ev, () => { clearTimeout(press?.timer); press = null; });

  // —— Arrange: the inspector's buttons ——
  const picks = () => ctx.selected().map((id) => ctx.decoOf(id)).filter(([l]) => l).map(([layer, deco]) => ({ layer, deco }));
  function duplicate() {
    if (!ctx.editable()) return ctx.readOnlyNote();
    const s = ctx.street();
    const list = picks().filter(({ layer }) => !ctx.locked.has(layer.id));
    if (!s || !list.length) return ctx.say('Select a deco first, then Duplicate.');
    const { ops, ids } = duplicateOps(s, ctx.streetKey(), list);
    ctx.commit(ops, 'duplicate');
    if (ctx.decoOf(ids[0])[0]) {
      ctx.select(ids);
      ctx.say(ids.length === 1 ? `Duplicated as ${ids[0]}.` : `Duplicated ${ids.length} decos.`);
    }
  }
  let layerMenuOpen = false;
  function moveTo(layerId) {
    const s = ctx.street();
    const to = ctx.layerOf(layerId);
    if (!s || !to) return;
    if (ctx.locked.has(to.id)) return ctx.say(`${to.name || to.id} is locked. Unlock it (L) first.`, 'bad');
    const ops = moveToLayerOps(s, ctx.streetKey(), picks().filter(({ layer }) => !ctx.locked.has(layer.id)), to, ctx.offsets());
    layerMenuOpen = false;
    if (!ops.length) return ctx.say(`Already on ${to.name || to.id}.`);
    ctx.commit(ops, 'layer');
    ctx.setActiveLayer(to.id);
    ctx.say(`Moved to the ${to.name || to.id} layer, where it appeared.`);
  }
  /** The inspector's Arrange section for the selected decos (null with none). */
  function inspectorSection() {
    const list = picks();
    if (!list.length) return null;
    const ro = !ctx.editable() || list.every(({ layer }) => ctx.locked.has(layer.id));
    const dis = ro ? { disabled: true } : {};
    const mini = (text, attrs, fn) => {
      const b = btn(text, { class: 'builder-mini', ...dis, ...attrs });
      b.addEventListener('click', fn);
      return b;
    };
    const s = ctx.street();
    const here = new Set(list.map(({ layer }) => layer.id));
    const layerList = el('div', { class: 'builder-layer-menu', role: 'group', 'aria-label': 'Move to layer', hidden: !layerMenuOpen, 'data-builder-move-layers': '' },
      ...frontFirst(s.layers).map((l) => mini(l.name || l.id, { 'data-move-layer': l.id, 'aria-pressed': here.size === 1 && here.has(l.id) ? 'true' : 'false', disabled: ro || ctx.locked.has(l.id) ? true : null }, () => moveTo(l.id))));
    const layerBtn = mini('Move to layer', { 'aria-expanded': String(layerMenuOpen), 'data-builder-move-layer': '', title: 'Put it on another layer, where it appears now (Alt+Up, Alt+Down)' }, () => {
      layerMenuOpen = !layerMenuOpen;
      layerList.hidden = !layerMenuOpen;
      layerBtn.setAttribute('aria-expanded', String(layerMenuOpen));
    });
    return el('div', { class: 'builder-arrange', 'data-builder-arrange': '' },
      el('h3', { class: 'builder-h3', text: 'Arrange' }),
      el('div', { class: 'builder-row builder-wrap' },
        mini('Forward', { 'data-arrange': 'forward', title: 'Bring forward (Ctrl+])' }, () => ctx.zOrder(1, false)),
        mini('Back', { 'data-arrange': 'back', title: 'Send back (Ctrl+[)' }, () => ctx.zOrder(-1, false)),
        mini('To front', { 'data-arrange': 'front', title: 'To the front of its layer (Shift+Ctrl+])' }, () => ctx.zOrder(1, true)),
        mini('To back', { 'data-arrange': 'to-back', title: 'To the back of its layer (Shift+Ctrl+[)' }, () => ctx.zOrder(-1, true))),
      el('div', { class: 'builder-row builder-wrap' },
        mini('Duplicate', { 'data-arrange': 'duplicate', title: 'A copy beside it (Ctrl+D)' }, duplicate),
        mini('Delete', { 'data-arrange': 'delete', title: 'Delete (Delete; Ctrl+Z brings it back)' }, () => ctx.remove()),
        layerBtn),
      layerList);
  }

  return {
    readout,
    inspectorSection,
    duplicate,
    here,
    openHere,
    closeHere,
    state: () => ({ readout: readout.textContent, copy: readout.dataset.copy || '', hereOpen: !menu.hidden, hereItems: [...hereItems.querySelectorAll('[data-here]')].map((b) => b.dataset.here) }),
  };
}
