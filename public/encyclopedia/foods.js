/**
 * I607: Client-side filtering, energy-tank matching and sorting for
 * /encyclopedia/foods/ (built by tools/encyclopedia/foods.mjs).
 * The full energy-sorted table and tier jump links work without this script.
 */
const fmt = (n) => Number(n).toLocaleString('en-US');

const COMPARATORS = {
  'energy-desc': (a, b) => (Number(b.dataset.energy) - Number(a.dataset.energy))
    || (Number(b.dataset.mood) - Number(a.dataset.mood))
    || a.dataset.name.localeCompare(b.dataset.name, 'en', { sensitivity: 'base' }),
  'energy-asc': (a, b) => (Number(a.dataset.energy) - Number(b.dataset.energy))
    || a.dataset.name.localeCompare(b.dataset.name, 'en', { sensitivity: 'base' }),
  'mood-desc': (a, b) => (Number(b.dataset.mood) - Number(a.dataset.mood))
    || (Number(b.dataset.energy) - Number(a.dataset.energy))
    || a.dataset.name.localeCompare(b.dataset.name, 'en', { sensitivity: 'base' }),
  'stack-desc': (a, b) => (Number(b.dataset.stackEnergy) - Number(a.dataset.stackEnergy))
    || (Number(b.dataset.energy) - Number(a.dataset.energy))
    || a.dataset.name.localeCompare(b.dataset.name, 'en', { sensitivity: 'base' }),
  'name-asc': (a, b) => a.dataset.name.localeCompare(b.dataset.name, 'en', { sensitivity: 'base' }),
};

function initFoodsPage(form) {
  const table = document.querySelector('[data-foods-table]');
  const tbody = table?.querySelector('tbody');
  const countEl = document.querySelector('[data-foods-count]');
  const emptyEl = document.querySelector('[data-foods-empty]');
  if (!table || !tbody || !countEl) return;

  const rows = [...tbody.querySelectorAll('tr.foods-row')];
  const sortBtns = [...table.querySelectorAll('[data-sort-col]')];

  // Restore query params if present.
  const q = new URLSearchParams(location.search);
  for (const el of form.elements) {
    if (el.name && q.has(el.name)) el.value = q.get(el.name);
  }

  // #1841: what the other sections have, when no food holds the words (whatever the filters say).
  let away = null;
  const elsewhere = (words) => {
    if (!words && !away) return;
    away ||= import('./elsewhere.js?v=f82b8126').then((m) => m.createElsewhere(emptyEl || countEl, { instead: emptyEl }));
    away.then((a) => a.show(words)).catch(() => { away = null; });
  };

  let lastSort = '';

  const syncHeaderButtons = (sortKey) => {
    const activeCol = sortKey.startsWith('energy') ? 'energy'
      : sortKey.startsWith('mood') ? 'mood'
        : sortKey.startsWith('stack') ? 'stack'
          : sortKey.startsWith('name') ? 'name' : '';
    for (const btn of sortBtns) {
      const on = btn.dataset.sortCol === activeCol;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  const apply = (syncUrl = true) => {
    const words = form.elements.q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const maxRaw = form.elements.max.value.trim();
    const maxEnergy = maxRaw ? Math.max(1, Math.floor(Number(maxRaw) || 0)) : 0;
    const kind = form.elements.kind.value;
    const tool = form.elements.tool.value;
    const sortKey = form.elements.sort.value || 'energy-desc';

    if (sortKey !== lastSort) {
      const cmp = COMPARATORS[sortKey] || COMPARATORS['energy-desc'];
      const sorted = rows.slice().sort(cmp);
      const frag = document.createDocumentFragment();
      for (const tr of sorted) frag.appendChild(tr);
      tbody.appendChild(frag);
      lastSort = sortKey;
    }
    syncHeaderButtons(sortKey);

    let shown = 0;
    let named = false;
    for (const row of rows) {
      const energy = Number(row.dataset.energy) || 0;
      const rowTools = row.dataset.tools ? row.dataset.tools.split(' ') : [];
      const okWords = words.every((w) => row.dataset.text.includes(w));
      named ||= okWords;
      const okMax = !maxEnergy || energy <= maxEnergy;
      const okKind = !kind
        || (kind === 'bonus' ? row.dataset.bonus === 'yes' : row.dataset.kind === kind);
      const okTool = !tool
        || (tool === '__none' ? rowTools.length === 0 : rowTools.includes(tool));
      const ok = okWords && okMax && okKind && okTool;
      row.hidden = !ok;
      if (ok) shown += 1;
    }

    const filtered = shown !== rows.length;
    countEl.textContent = filtered
      ? `${fmt(shown)} of ${fmt(rows.length)} foods and energy drinks`
      : `${fmt(rows.length)} foods and energy drinks`;
    if (emptyEl) emptyEl.hidden = shown > 0;
    elsewhere(named ? '' : form.elements.q.value);

    if (syncUrl) {
      const next = new URLSearchParams();
      for (const name of ['q', 'max', 'kind', 'tool', 'sort']) {
        const val = form.elements[name]?.value?.trim() || '';
        if (val && !(name === 'sort' && val === 'energy-desc')) next.set(name, val);
      }
      const qs = next.toString();
      history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
    }
  };

  form.addEventListener('input', () => apply(true));
  form.addEventListener('change', () => apply(true));
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(true); });

  for (const btn of sortBtns) {
    btn.addEventListener('click', () => {
      const col = btn.dataset.sortCol;
      const cur = form.elements.sort.value;
      if (col === 'energy') form.elements.sort.value = cur === 'energy-desc' ? 'energy-asc' : 'energy-desc';
      else if (col === 'mood') form.elements.sort.value = 'mood-desc';
      else if (col === 'stack') form.elements.sort.value = 'stack-desc';
      else if (col === 'name') form.elements.sort.value = 'name-asc';
      apply(true);
    });
  }

  apply(false);
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('form[data-foods]');
  if (form) initFoodsPage(form);
}
