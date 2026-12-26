/**
 * LEVEL BUILDER editor: the one way to say "which item" everywhere on a map (js/map-real.js): a window with a
 * search in it, the map's own items first, then every item of the game's by name, each with its picture.
 *
 *   itemFinder(ctx)       that window. ctx: { el, root, zone(), artUrl(name) }; .ask({ any, held }) resolves
 *                         an id, '' for "anything", or null when it was shut
 *   itemRows(ctx, opts)   a list of items with how many of each (and a chance, or a price), and "Add an item"
 *   itemWords(zone, id)   PURE: what an item is called
 */
import { ANY, REAL_RANGES, isGameItem, worthOf } from '../map-real.js?v=16fa06b6';
import { ITEM_NAMES } from '../item-names-data.js?v=0553cee9';

const SHOWN = 60;
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));

/** PURE: an item's name: the map's own, a thing for the hands (`held`), the game's, or its id. */
export function itemWords(zone, id, held = []) {
  if (id === ANY) return 'Anything';
  return (zone?.items || []).find((i) => i?.id === id)?.name || held.find((t) => t.id === id)?.name || (ITEM_NAMES[id] || String(id).replace(/_/g, ' ')).split('|')[0];
}

let everything = null;
/** PURE: what a search finds: [{ id, name, own }], the map's own first. */
export function findItems(zone, words = '', held = []) {
  everything ||= Object.keys(ITEM_NAMES).filter(isGameItem).map((id) => ({ id, name: ITEM_NAMES[id].split('|')[0], own: false })).sort((a, b) => a.name.localeCompare(b.name));
  const want = words.trim().toLowerCase();
  const own = [...(zone?.items || []).filter((i) => i?.id && i.name), ...held].map((i) => ({ id: i.id, name: i.name, own: true }));
  const mine = new Set(own.map((i) => i.id));
  const all = [...own, ...everything.filter((i) => !mine.has(i.id))].filter((i) => !want || i.name.toLowerCase().includes(want) || i.id.includes(want.replace(/\s+/g, '_')));
  // One whose name starts with the words comes before one that only has them in it.
  return want ? all.sort((a, b) => Number(b.own) - Number(a.own) || Number(b.name.toLowerCase().startsWith(want)) - Number(a.name.toLowerCase().startsWith(want))) : all;
}

export function itemFinder({ el, root, zone, artUrl }) {
  /** An item's picture; one of a sheet's frames is cut out as the game cuts it. */
  const picture = (id) => {
    const pic = (zone().items || []).find((i) => i?.id === id)?.pic;
    if (id === ANY) return el('span', { class: 'builder-item-pic' });
    const img = el('img', { class: 'builder-item-pic', alt: '', loading: 'lazy', decoding: 'async', src: pic ? artUrl(pic.sprite) : `assets/sprites/icons/${id}.webp` });
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
    if (Array.isArray(pic?.frame) && img.src) {
      const [x, y, w, h] = pic.frame;
      img.addEventListener('load', () => {
        // The frame is in the picture's own px, which a 2x file has two of.
        const box = el('canvas', { class: 'builder-item-pic', width: '64', height: '64' });
        const k = Math.min(64 / w, 64 / h);
        box.getContext('2d').drawImage(img, x, y, w, h, (64 - w * k) / 2, (64 - h * k) / 2, w * k, h * k);
        img.replaceWith(box);
      }, { once: true });
    }
    return img;
  };
  const search = el('input', { type: 'search', name: 'item-search', placeholder: 'Search by name', autocomplete: 'off', 'aria-label': 'Search items by name' });
  const results = el('div', { class: 'builder-items', role: 'group', 'aria-label': 'Items' });
  const count = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite' });
  const dialog = el('dialog', { class: 'builder-dialog', 'aria-labelledby': 'builder-items-title', 'data-builder-items-dialog': '' },
    el('h2', { id: 'builder-items-title', text: 'Which item?' }), search, count, results,
    el('form', { method: 'dialog', class: 'builder-row' }, el('button', { class: 'builder-btn', text: 'Cancel' })));
  root.append(dialog);
  let answer = null;
  let asked = {};
  const done = (id) => { const say = answer; answer = null; if (dialog.open) dialog.close(); say?.(id); };
  const tile = (i) => el('button', { type: 'button', class: 'builder-item', 'data-item': i.id, onclick: () => done(i.id) }, picture(i.id), el('span', { text: i.name }), i.own ? el('small', { text: 'Your own' }) : null);
  function draw() {
    const found = findItems(zone(), search.value, asked.held);
    count.textContent = found.length > SHOWN ? `${found.length} items. Keep typing to find yours.` : found.length ? '' : 'Nothing is called that.';
    results.replaceChildren(...(asked.any && !search.value ? [tile({ id: ANY, name: 'Anything' })] : []), ...found.slice(0, SHOWN).map(tile));
  }
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); results.querySelector('button')?.click(); } });
  // Told a moment late: by then it may be open again, asking for the next.
  dialog.addEventListener('close', () => { if (!dialog.open) done(null); });
  return {
    dialog,
    picture,
    ask(opts = {}) {
      asked = opts;
      search.value = '';
      draw();
      dialog.showModal();
      search.focus();
      return new Promise((resolve) => { answer = resolve; });
    },
  };
}

/** One item to press and change. ctx: { el, field, dis, zone, finder }. */
export function itemButton(ctx, { name, label, id, set, any = false, held = [] }) {
  const { el } = ctx;
  const words = id ? itemWords(ctx.zone, id, held) : 'Pick an item';
  return el('button', { type: 'button', class: 'builder-item-pick', name, 'aria-label': `${label}: ${words}`, ...ctx.dis, onclick: async () => { const to = await ctx.finder.ask({ any, held }); if (to && to !== id) set(to); } }, id ? ctx.finder.picture(id) : null, el('span', { text: words }));
}

/**
 * A list of items. opts: { name, label, list ([{ id, n, chance?, price? }]), max, chance, price, counted (false: no how many), held, set(list) }.
 */
export function itemRows(ctx, { name, label, list = [], max, chance = false, price = false, counted = true, held = [], set }) {
  const { el, dis } = ctx;
  const put = (i, patch) => set(list.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const number = (key, words, value, range, fn, hint = '') => {
    const input = el('input', { type: 'number', name: key, value: value ?? '', min: String(range[0]), max: String(range[1]), step: '1', placeholder: hint, 'aria-label': words, title: words, ...dis });
    input.addEventListener('change', () => fn(input.value === '' ? null : clamp(Math.round(Number(input.value) || range[0]), range)));
    return input;
  };
  const own = new Map((ctx.zone?.items || []).filter((i) => i?.id).map((i) => [i.id, { cost: Number(i.cost) || 0 }]));
  return el('fieldset', { class: 'builder-item-rows', 'data-builder-items': name }, el('legend', { text: label }),
    ...list.map((g, i) => el('div', { class: 'builder-item-row' },
      itemButton(ctx, { name: `${name}-${i}`, label, id: g.id, held, set: (id) => put(i, { id }) }),
      counted ? number(`${name}-n${i}`, 'How many', g.n || 1, REAL_RANGES.n, (n) => put(i, { n: n || 1 })) : null,
      chance ? el('span', { class: 'builder-item-chance' }, number(`${name}-chance${i}`, 'How often, out of 100', Math.round((g.chance ?? 0.5) * 100), [1, 100], (n) => put(i, { chance: (n || 50) / 100 })), '%') : null,
      price ? number(`${name}-price${i}`, 'Price in currants', g.price, REAL_RANGES.price, (n) => { const { price: _, ...rest } = g; set(list.map((x, j) => (j === i ? { ...rest, ...(n ? { price: n } : {}) } : x))); }, String(Math.max(1, worthOf(own, g.id)))) : null,
      el('button', { type: 'button', class: 'builder-mini', 'aria-label': `Take out ${itemWords(ctx.zone, g.id, held)}`, ...dis, onclick: () => set(list.filter((_, j) => j !== i)) }, '×'))),
    list.length < max ? el('button', { type: 'button', class: 'builder-mini', name: `${name}-add`, ...dis, onclick: async () => {
      const id = await ctx.finder.ask({ held });
      if (id && !list.some((g) => g.id === id)) set([...list, { id, ...(counted ? { n: 1 } : {}), ...(chance ? { chance: 0.5 } : {}) }]);
    } }, 'Add an item') : null);
}

/** PURE: a list of items as it is written: one alone, "stick" for one of it. */
export const asWritten = (list) => {
  const one = (g) => (g.n > 1 ? { id: g.id, n: g.n } : g.id);
  return !list.length ? null : list.length === 1 ? one(list[0]) : list.map((g) => ({ id: g.id, n: g.n || 1 }));
};
