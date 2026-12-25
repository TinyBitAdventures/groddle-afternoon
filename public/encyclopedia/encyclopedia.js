/**
 * The encyclopedia's search (tools/encyclopedia/build.mjs writes the pages):
 *  - the home page (input[data-search]) loads search.json and shows matches
 *    from every section, items included, as tiles grouped by section, with a
 *    section filter; the query lives in the address (?q=&s=). #668: each
 *    section's facts (what its pages say) load after it (and the rows of the sections kept
 *    out of it to keep it small, search.json `rows`), and a match found in
 *    a fact shows that fact under its tile (./search-core.js ranks and cuts); a "How do I…"
 *    guide whose question holds the query comes first, and the home's guides strip (#how)
 *    hides while a query is shown, as the section cards do;
 *  - a section's list (input[data-filter], and select[data-group] drawn as the
 *    themed combobox of ./items/combobox.js) hides the tiles that do not match
 *    (?q=&g=), so the list it draws without JavaScript stays the source; on
 *    Music and sounds the status chips (a[data-st], anchors to the By status
 *    lists without JavaScript, hidden once this runs) filter it by status too (?st=);
 *    #1172: a Status select (select[data-here]: Imagination upgrades) keeps the cards
 *    In Groddle or Not in Groddle (li[data-here], ?here=yes|no);
 *    #1841: a search no name in the list matches shows the other sections' pages (./elsewhere.js,
 *    loaded only then), as the home page does when a picked section has none;
 *  - a sound's page plays its synth stand-in (button[data-synth], shown only
 *    here) through the game's own recipes, loaded on the first press, and one
 *    player at a time.
 */
import { combobox } from './items/combobox.js?v=5ca0df5b';
import { addFacts, addRows, createIndex, search as find } from './search-core.js?v=ec214beb';
import { esc, fmt, nothingHere, resultGroups } from './search-results.js?v=a3fc6354';
import { spell } from './search-spell.js?v=1b589595';

const $ = (id) => document.getElementById(id);
/** Lower case, accents and punctuation folded, for search. */
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ');
const LIMIT = 60;

function filterList(input) {
  const tiles = [...document.querySelectorAll('li[data-name]')];
  // #1740: the name as written, and in the one spelling the search reads (vapour, vapor).
  const spelled = (s) => fold(s).split(' ').map(spell).join(' ');
  const hay = tiles.map((li) => `${fold(li.dataset.name)} ${spelled(li.dataset.name)}`);
  const groups = [...document.querySelectorAll('.ency-group, .snd-sub')];
  const count = $('count');
  const chips = [...document.querySelectorAll('a[data-st]')];
  const inStatus = tiles.map((li) => li.dataset.status || '');
  let status = '';
  const total = tiles.length;
  const label = count.textContent.replace(/^[\d,]+ /, '');
  const pick = document.querySelector('select[data-group]');
  const inGroup = tiles.map((li) => li.closest('.ency-group')?.dataset.group || '');
  const herePick = document.querySelector('select[data-here]');
  const isHere = tiles.map((li) => li.dataset.here || '');
  // #1841: what the other sections have, when no name here holds the words (whatever the selects say).
  let away = null;
  const elsewhere = (q) => {
    if (!q && !away) return;
    away ||= import('./elsewhere.js?v=f82b8126').then((m) => m.createElsewhere(count));
    away.then((a) => a.show(q)).catch(() => { away = null; });
  };
  const run = () => {
    const words = fold(input.value).split(' ').filter(Boolean);
    const group = pick?.value || '';
    const here = herePick?.value || '';
    let shown = 0;
    let named = false;
    tiles.forEach((li, i) => {
      const match = words.every((w) => hay[i].includes(w) || hay[i].includes(spell(w)));
      const ok = match && (!group || inGroup[i] === group) && (!here || isHere[i] === here) && (!status || inStatus[i] === status);
      named ||= match;
      li.hidden = !ok;
      if (ok) shown += 1;
    });
    for (const g of groups) g.hidden = !g.querySelector('li[data-name]:not([hidden])');
    const p = new URLSearchParams();
    if (input.value) p.set('q', input.value);
    if (group) p.set('g', group);
    if (here) p.set('here', here);
    if (status) p.set('st', status);
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.st === status));
    history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
    count.textContent = shown === total ? `${fmt(total)} ${label}` : `${fmt(shown)} of ${fmt(total)} ${label}`;
    elsewhere(named ? '' : input.value);
  };
  const params = new URLSearchParams(location.search);
  if (params.get('q')) input.value = params.get('q');
  if (pick && [...pick.options].some((o) => o.value === params.get('g'))) pick.value = params.get('g');
  if (herePick && [...herePick.options].some((o) => o.value && o.value === params.get('here'))) herePick.value = params.get('here');
  if (chips.some((c) => c.dataset.st === params.get('st'))) status = params.get('st');
  // Review X8: the By status lists are the chips' targets without JavaScript. With it the chips filter the
  // one list above, so the second copy goes (it ignored the filter, and the count said "0 of 667" over it).
  if (chips.length) {
    for (const s of document.querySelectorAll('.snd-by-status')) s.hidden = true;
    const fromHash = /^#st-([a-z_]+)$/.exec(location.hash)?.[1];
    if (!status && chips.some((c) => c.dataset.st === fromHash)) status = fromHash;
  }
  for (const c of chips) {
    c.setAttribute('role', 'button');
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', (ev) => {
      ev.preventDefault();
      status = status === c.dataset.st ? '' : c.dataset.st;
      run();
    });
  }
  input.addEventListener('input', run);
  for (const s of [pick, herePick]) {
    if (!s) continue;
    s.addEventListener('change', run);
    combobox(s);
  }
  if (input.value || pick?.value || herePick?.value || status) run();
}

/** A sound's synth stand-in, played with the game's own recipe (public/js/synth-sfx.js). */
function synthButtons() {
  let ctx = null;
  for (const b of document.querySelectorAll('button[data-synth]')) {
    b.hidden = false;
    b.addEventListener('click', async () => {
      const { playSynthRecipe } = await import(b.dataset.synthModule);
      ctx ||= new AudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      for (const a of document.querySelectorAll('audio')) a.pause();
      playSynthRecipe(ctx, ctx.destination, b.dataset.synth, { volume: 1.6 });
    });
  }
  // One recording at a time.
  document.addEventListener('play', (ev) => {
    for (const a of document.querySelectorAll('audio')) if (a !== ev.target) a.pause();
  }, true);
}

async function search(input) {
  const base = '../';
  const data = await (await fetch(input.dataset.search)).json();
  const label = Object.fromEntries(data.sections.map((s) => [s.key, s.label]));
  // #668: names first; each section's facts (what its pages say) join the index as they arrive.
  const index = createIndex(data.entries, data.sections);
  const params = new URLSearchParams(location.search);
  input.value = params.get('q') || '';
  let section = data.sections.some((s) => s.key === params.get('s')) ? params.get('s') : '';
  // #1841: the sections whose rows and facts are all in: only then can one be said to have no match.
  const settled = new Set(data.sections.map((s) => s.key).filter((s) => !data.rows?.[s] && !data.facts?.[s]));
  const chips = $('sections');
  chips.innerHTML = [['', 'All'], ...data.sections.map((s) => [s.key, s.label])]
    .map(([k, l]) => `<button type="button" class="chip" data-s="${esc(k)}" aria-pressed="${k === section}">${esc(l)}</button>`).join(' ');
  const run = () => {
    const q = input.value.trim();
    const p = new URLSearchParams();
    if (input.value) p.set('q', input.value);
    if (section) p.set('s', section);
    history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
    for (const c of chips.children) c.setAttribute('aria-pressed', String(c.dataset.s === section));
    chips.hidden = !q;
    // Review B2: on a phone the lead folds away while there is a query (catalog.css .ency-querying), so the
    // results start on the first screen, under the search field and one scrolling row of section chips.
    input.closest('header')?.classList.toggle('ency-querying', Boolean(q));
    $('cards').hidden = Boolean(q);
    if ($('how')) $('how').hidden = Boolean(q);
    if ($('categories')) $('categories').hidden = Boolean(q);
    if (!q) { $('results').innerHTML = ''; $('count').textContent = ''; return; }
    let { hits, fuzzy } = find(index, q, { section });
    // #1841: nothing in the picked section: what the others have, said plainly.
    const away = !hits.length && settled.has(section);
    if (away) ({ hits, fuzzy } = find(index, q));
    const n = `${fmt(hits.length)} match${hits.length === 1 ? '' : 'es'}`;
    $('count').textContent = !hits.length ? 'Nothing matches. Try fewer words.' : away ? nothingHere(label[section], q, { fuzzy }) : fuzzy ? `${n} for a spelling close to yours.` : n;
    $('results').innerHTML = resultGroups(hits, { data, base, query: q, fuzzy, limit: LIMIT, more: (s, name, left) => `${fmt(left)} more: add a word, or pick ${esc(name)} above.` });
  };
  let frame = 0;
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; run(); }); };
  input.addEventListener('input', later);
  chips.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-s]');
    if (!b) return;
    section = b.dataset.s;
    run();
  });
  run();
  const folder = new URL('.', new URL(input.dataset.search, location.href));
  const get = async (path) => (await fetch(new URL(path, folder))).json();
  // A section whose rows come in a file of their own (search.json `rows`) joins first, then its facts.
  const rows = data.rows || {};
  await Promise.all([...new Set([...Object.keys(rows), ...Object.keys(data.facts || {})])].map(async (s) => {
    try {
      if (rows[s]) {
        addRows(index, await get(rows[s]));
        if (input.value.trim()) later();
      }
      if (data.facts?.[s]) {
        addFacts(index, s, await get(data.facts[s]));
        if (input.value.trim()) later();
      }
    } catch { /* that section's names still search */ }
    settled.add(s);
    if (s === section && input.value.trim()) later();
  }));
}

const filter = document.querySelector('input[data-filter]');
if (filter) filterList(filter);
if (document.querySelector('button[data-synth], audio')) synthButtons();
const box = document.querySelector('input[data-search]');
if (box) search(box).catch(() => { $('count').textContent = 'The search could not be loaded.'; });
