/**
 * The A to Z recipe list's filters (players in Global, 12-08): by words, kind, tool and skill, kept
 * in the address. The list stands complete without this script.
 */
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
