/**
 * "What do I need?" in the browser (players in Global, 12-08 and 12-09): the item pages' plan for
 * one becomes a plan for any number, and the planner page (/encyclopedia/recipes/planner/) plans
 * whatever its address names (?make=lemburger&n=5, or a learning quest's list). Each step that a
 * vendor sells gets "I'll buy it", each bought or gathered thing a recipe makes gets "I'll make it",
 * and the plan is drawn again. The pages work without this script: the item pages keep their plan
 * for one, the planner page its form and lists.
 */
import { MAX_COUNT, plan, planHtml, queryFor, readQuery } from './planner-core.js?v=98efb4f4';

const cache = new Map();
const load = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${url}: ${r.status}`)))));
  return cache.get(url);
};

/** Draw a plan into `out` and wire its buttons; onChoice(id, choice) asks for a redraw. */
function draw(out, data, targets, choices, base, onChoice) {
  out.innerHTML = planHtml(data, plan(data, targets, choices), { base, toggles: true });
  for (const b of out.querySelectorAll('.pl-toggle')) {
    b.addEventListener('click', () => onChoice(b.dataset.item, b.dataset.choice));
  }
}

/** A choice back to the default drops it, so the address stays short. */
function choose(data, choices, id, choice) {
  const it = data.items[id];
  const byDefault = it?.r?.length && it.mk ? 'make' : 'buy';
  if (choice === byDefault) delete choices[id];
  else choices[id] = choice;
}

/** An item page: a "How many?" box above the plan for one. */
async function itemBox(box) {
  const id = box.dataset.planner;
  const base = box.dataset.base || '';
  const data = await load(box.dataset.data);
  if (!data.items[id]) return;
  const out = box.querySelector('.pl-out');
  const open = box.querySelector('.pl-open');
  const choices = {};
  const form = document.createElement('form');
  form.className = 'pl-form';
  form.innerHTML = `<label>How many?<input type="number" name="n" min="1" max="${MAX_COUNT}" value="1" inputmode="numeric" /></label>`;
  const input = form.querySelector('input');
  out.before(form);
  const redraw = () => {
    const n = Math.min(MAX_COUNT, Math.max(1, Math.floor(Number(input.value)) || 1));
    const targets = [{ id, n }];
    draw(out, data, targets, choices, base, (item, choice) => { choose(data, choices, item, choice); redraw(); });
    if (open) open.href = `${base}encyclopedia/recipes/planner/${queryFor(targets, choices)}`;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); redraw(); });
  input.addEventListener('input', redraw);
  redraw();
}

/** The planner page: its form, and the plan its address names. */
async function plannerPage(page) {
  const base = page.dataset.base || '';
  const data = await load(page.dataset.data);
  const form = page.querySelector('.pl-form');
  const pick = form.querySelector('select[name="make"]');
  const count = form.querySelector('input[name="n"]');
  const out = page.querySelector('.pl-out');
  const title = page.querySelector('.pl-title');
  let { targets, choices } = readQuery(location.search, data);
  const show = (push) => {
    if (!targets.length) { out.innerHTML = ''; title.hidden = true; return; }
    const url = `${location.pathname}${queryFor(targets, choices)}`;
    if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
    title.hidden = false;
    title.textContent = `What ${targets.map((t) => `${t.n} ${t.n === 1 ? data.items[t.id].n : data.items[t.id].pl}`).join(', ')} take${targets.length === 1 && targets[0].n === 1 ? 's' : ''}`;
    document.title = `${title.textContent} · Groddle Encyclopedia`;
    draw(out, data, targets, choices, base, (item, choice) => { choose(data, choices, item, choice); show(false); });
  };
  if (targets.length === 1) { pick.value = targets[0].id; count.value = String(targets[0].n); }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!data.items[pick.value]) return;
    targets = [{ id: pick.value, n: Math.min(MAX_COUNT, Math.max(1, Math.floor(Number(count.value)) || 1)) }];
    choices = {};
    show(true);
    out.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  });
  addEventListener('popstate', () => { ({ targets, choices } = readQuery(location.search, data)); show(false); });
  show(false);
}

/** The A to Z list's filters: text, kind, tool and skill (the list stands complete without them). */
function recipeFilters(form) {
  const rows = [...document.querySelectorAll('.rz-row')];
  const count = document.querySelector('[data-rz-count]');
  const q = new URLSearchParams(location.search);
  for (const el of form.elements) if (el.name && q.has(el.name)) el.value = q.get(el.name);
  const apply = () => {
    const words = form.elements.q.value.toLowerCase().split(/\s+/).filter(Boolean);
    const { kind, tool, skill } = Object.fromEntries(['kind', 'tool', 'skill'].map((k) => [k, form.elements[k].value]));
    let shown = 0;
    for (const row of rows) {
      const ok = words.every((w) => row.dataset.text.includes(w)) && (!kind || row.dataset.kind === kind)
        && (!tool || row.dataset.tool === tool) && (!skill || row.dataset.skills.split(' ').includes(skill));
      row.hidden = !ok;
      if (ok) shown += 1;
    }
    count.textContent = `${shown.toLocaleString('en-US')} of ${rows.length.toLocaleString('en-US')} recipes`;
    const next = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
    history.replaceState(null, '', `${location.pathname}${next.size ? `?${next}` : ''}${location.hash}`);
  };
  form.hidden = false;
  form.addEventListener('input', apply);
  form.addEventListener('submit', (e) => e.preventDefault());
  if ([...q.keys()].length) apply();
}

const rz = document.querySelector('form[data-rz]');
if (rz) recipeFilters(rz);
for (const box of document.querySelectorAll('.pl-box[data-planner]')) itemBox(box).catch((e) => console.warn('planner', e));
const page = document.querySelector('[data-planner-page]');
if (page) plannerPage(page).catch((e) => console.warn('planner', e));
