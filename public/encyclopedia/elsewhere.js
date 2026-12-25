/**
 * #1841: a section's list filtered to nothing (a player searched "bureaucrat" in Streets) shows what
 * the other sections have, grouped by section, instead of an empty page.
 *
 * Loaded the first time that happens (encyclopedia.js filterList, items/catalog.js), and only then is
 * the home page's own index fetched: search.json (every page's name), then the sections whose names it
 * leaves out (search.json `rows`). The facts files (what each page says) stay the home page's: the link
 * under the results opens the same search there.
 */
import { addRows, createIndex, search } from './search-core.js?v=ec214beb';
import { esc, nothingHere, resultGroups } from './search-results.js?v=a3fc6354';

/** The most tiles one section shows here. */
const LIMIT = 12;
/** Typing goes on for a moment: search once it rests. */
const REST_MS = 250;
/** The section a list page is (/encyclopedia/<section>/), as search.json keys it. */
const sectionOf = (path) => /\/encyclopedia\/([a-z]+)\/(?:index\.html)?$/.exec(path)?.[1] || '';

let loading = null;
/** search.json and its index, once; the rows of the sections it leaves out join after. */
function load() {
  loading ||= (async () => {
    const get = async (path) => (await fetch(new URL(path, import.meta.url))).json();
    const data = await get('./search.json');
    const index = createIndex(data.entries, data.sections);
    const rows = Promise.all(Object.values(data.rows || {}).map(async (path) => {
      try { addRows(index, await get(`./${path}`)); } catch { /* the others still search */ }
    }));
    return { data, index, rows };
  })();
  loading.catch(() => { loading = null; }); // the next search tries again
  return loading;
}

/** The box after `after`. show(query) fills it ('' hides it); `instead` is a page's own "nothing" line it stands in for. */
export function createElsewhere(after, { instead = null } = {}) {
  const section = sectionOf(location.pathname);
  const root = new URL('../', import.meta.url).href;
  const home = (q, s = '') => `${root}encyclopedia/?${new URLSearchParams(s ? { q, s } : { q })}`;
  const box = document.createElement('div');
  box.id = 'elsewhere';
  box.hidden = true;
  const line = document.createElement('p');
  line.className = 'ency-lead-small';
  line.setAttribute('role', 'status');
  line.style.cssText = 'color: var(--fg); overflow-wrap: anywhere';
  const results = document.createElement('div');
  const all = document.createElement('p');
  all.className = 'ency-lead-small';
  const link = document.createElement('a');
  link.textContent = 'Search every word of the encyclopedia for it';
  all.append(link);
  box.append(line, results, all);
  after.after(box);

  let asked = '';
  let timer = 0;
  const draw = ({ data, index }, query) => {
    const { hits, fuzzy } = search(index, query);
    const label = data.sections.find((s) => s.key === section)?.label || 'this section';
    const own = hits.filter((h) => h.e.s === section);
    const text = nothingHere(label, query, { fuzzy, own: own.length > 0, none: !hits.length });
    if (line.textContent !== text) line.textContent = text;
    results.innerHTML = resultGroups([...own, ...hits.filter((h) => h.e.s !== section)], {
      data, base: root, query, fuzzy, limit: LIMIT,
      more: (s, name, n) => `<a href="${esc(home(query, s))}">${n.toLocaleString('en-US')} more in ${esc(name)}</a>`,
    });
    link.href = home(query);
    box.hidden = false;
    if (instead) instead.hidden = true;
  };
  return {
    show(query) {
      asked = query.trim();
      clearTimeout(timer);
      if (!asked) { box.hidden = true; return; }
      timer = setTimeout(async () => {
        const q = asked;
        try {
          const found = await load();
          if (asked !== q) return;
          draw(found, q);
          await found.rows;
          if (asked === q) draw(found, q);
        } catch { /* the count above still says nothing matched */ }
      }, REST_MS);
    },
  };
}
