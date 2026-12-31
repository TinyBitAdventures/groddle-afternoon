/**
 * Every recipe A to Z by what it makes, and the recipe planner's page (players in Global, 12-08 and
 * 12-09: a new player could not find how to make a Lemburger without first knowing which tool makes
 * it, and wanted to know how much of everything a learning quest's recipes take).
 *
 *   /encyclopedia/recipes/all/       every recipe by its result, with filters (text, tool, skill, kind)
 *   /encyclopedia/recipes/planner/   "What do I need?" for any item and number (encyclopedia/planner.js)
 *
 * Each recipe also gets a search entry (`s: 'recipe'`), so "lemburger recipe" finds it, and the
 * learning quests that ask you to make things link the planner with their list.
 *
 * Sources: assets/content/recipes.json (Tiny Speck's catalog_recipes.js), making-items.json (food or
 * drink), js/making.js MAKING_TOOL_SKILLS (cooking tools), tools/catalog/costs.mjs (each recipe's
 * skills, energy and time, as the item pages give them), quests.json (the make steps).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAKING_TOOL_SKILLS } from '../../public/js/making.js?v=ae0187e4';
import { withRemakeQuests } from './unshipped-quests.mjs';
import { loadCosts } from '../catalog/costs.mjs';
import { esc, fmt, pathOf } from './parts.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const content = (name) => JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'content', name), 'utf8'));

export const ALL_PATH = 'encyclopedia/recipes/all/';
export const PLANNER_PATH = 'encyclopedia/recipes/planner/';

/** The kinds the A to Z list filters by (our grouping). */
export const KINDS = [
  { key: 'food', label: 'Food' },
  { key: 'drink', label: 'Drinks' },
  { key: 'potion', label: 'Potions and alchemy' },
  { key: 'crafting', label: 'Crafting and other' },
];
const ALCHEMY = new Set(['test_tube', 'beaker', 'alchemical_tongs', 'tincturing_kit', 'cauldron']);

/** A recipe's kind: what its result is used as, else its tool's. */
export function kindOf(r, uses) {
  const use = uses[r.outputs?.[0]?.classTsid]?.use?.kind;
  if (use === 'drink') return 'drink';
  if (ALCHEMY.has(r.tool)) return 'potion';
  if (use === 'food' || MAKING_TOOL_SKILLS[r.tool]?.makingType === 'cooking') return 'food';
  return 'crafting';
}

/** Every recipe as a row: { key, r, out, name, kind, costs }, A to Z by what it makes. */
export async function recipeRows(d, info = null) {
  const costs = await loadCosts(ROOT);
  const uses = content('making-items.json').items;
  const itemOf = (id) => d.items.get(id) || info?.(`item:${id}`) || null;
  const nameOf = (id) => itemOf(id)?.name || uses[id]?.label || id;
  return Object.entries(d.recipes).map(([key, r]) => {
    const out = r.outputs?.[0]?.classTsid || '';
    return { key, r, out, name: nameOf(out) || r.name, kind: kindOf(r, uses), costs: costs.recipeCosts(r), nameOf };
  }).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.r.name.localeCompare(b.r.name) || a.key.localeCompare(b.key));
}

/** Where a recipe's search entry and the A to Z list's name open: the result's page at the recipe, else the list. */
export const recipeHref = (row, d, info = null) => ((d.items.has(row.out) || info?.(`item:${row.out}`)) ? `${pathOf(`item:${row.out}`)}#recipe-${row.key}` : `${ALL_PATH}#${row.key}`);

const article = (name) => (/^[aeiou]/i.test(name) ? 'an' : 'a');
const skillName = (d, s) => d.entries.get(`skills:${s}`)?.name || s;

/** The search entries: "Lemburger recipe", with its tool and skills as its group words. */
export function recipeSearch(rows, d, info = null) {
  const itemOf = (id) => d.items.get(id) || info?.(`item:${id}`) || null;
  // #505: two recipes for one thing (Red Element from Beryl or from Dullite) are named by their own names.
  const twice = new Set(rows.map((x) => x.name).filter((n, i, a) => a.indexOf(n) !== i));
  // ...or, when the recipes share that name too (Thread on a Spindle or a Splendid Spindle), by their tools.
  const qualifier = (row) => (rows.some((x) => x !== row && x.name === row.name && x.r.name === row.r.name) ? itemOf(row.r.tool)?.name || row.r.tool : row.r.name);
  return rows.map((row) => {
    const tool = row.r.tool ? itemOf(row.r.tool)?.name || row.r.tool : '';
    return {
      s: 'recipe', id: row.key, n: twice.has(row.name) ? `${row.name} recipe (${qualifier(row)})` : `${row.name} recipe`, g: [tool, ...row.costs.skills.map((s) => skillName(d, s)), row.r.name !== row.name ? row.r.name : ''].filter(Boolean).join(' '),
      st: 'source', ic: itemOf(row.out)?.icon?.src || '', h: recipeHref(row, d, info),
    };
  });
}

/** The A to Z page's body (p: the path to the site root; P: the page's parts; kit: entryHead, band). */
export function allPage(rows, d, P, p, info = null) {
  const itemOf = (id) => d.items.get(id) || info?.(`item:${id}`) || null;
  const tools = [...new Set(rows.map((x) => x.r.tool).filter(Boolean))].map((t) => [t, itemOf(t)?.name || t]).sort((a, b) => a[1].localeCompare(b[1]));
  const skills = [...new Set(rows.flatMap((x) => x.costs.skills))].map((s) => [s, skillName(d, s)]).sort((a, b) => a[1].localeCompare(b[1]));
  const link = (id, label) => (itemOf(id) ? `<a href="${P.href(`item:${id}`)}">${esc(label)}</a>` : esc(label));
  const li = rows.map((row) => {
    const { r, costs: c } = row;
    const ins = (r.inputs || []).map((i) => `${fmt(i.qty)} ${link(i.classTsid, row.nameOf(i.classTsid))}`).join(' + ');
    const makes = (r.outputs || []).filter((o) => o.qty > 1 || o.classTsid !== row.out).map((o) => `${fmt(o.qty)} ${row.nameOf(o.classTsid)}`);
    const tool = r.tool ? itemOf(r.tool)?.name || r.tool : '';
    const meta = [
      tool ? P.chip(`with ${esc(article(tool))} ${esc(tool)}`, { pic: itemOf(r.tool)?.icon, link: d.entries.has(`recipes:${r.tool}`) ? P.href(`recipes:${r.tool}`) : null }) : P.chip('by hand'),
      ...c.skills.map((s) => P.chip(`needs ${esc(skillName(d, s))}`, { link: d.entries.has(`skills:${s}`) ? P.href(`skills:${s}`) : null })),
      P.chip(c.energy ? `${fmt(c.energy)} energy` : 'no energy'),
      P.chip(esc(c.time)),
    ];
    const text = [row.name, r.name, tool, ...(r.inputs || []).map((i) => row.nameOf(i.classTsid)), ...c.skills.map((s) => skillName(d, s))].join(' ').toLowerCase();
    const icon = itemOf(row.out)?.icon;
    const name = itemOf(row.out) ? `<a href="${P.href(`item:${row.out}`)}#recipe-${esc(row.key)}">${esc(row.name)}</a>` : esc(row.name);
    return `<li class="rz-row" id="${esc(row.key)}" data-text="${esc(text)}" data-tool="${esc(r.tool || '')}" data-skills="${esc(c.skills.join(' '))}" data-kind="${row.kind}">
          <span class="rz-pic">${icon ? P.img(icon, 'rz-ic', 44) : '<span class="ency-ic cat-ph" aria-hidden="true"></span>'}</span>
          <p class="rz-name">${name}${r.name !== row.name ? ` <span class="ency-sep">(</span><span class="pl-from">${esc(r.name)}</span><span class="ency-sep">)</span>` : ''}</p>
          <p class="rz-ins">From ${ins || 'nothing'}${makes.length ? `; makes ${esc(makes.join(', '))}` : ''}. <a class="rz-plan" href="${p}${PLANNER_PATH}?make=${esc(row.out)}&amp;n=1">What do I need?</a></p>
          <p class="rz-meta">${meta.join(' ')}</p>
        </li>`;
  });
  const opt = (list) => list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  return `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Tools and recipes</a> · A to Z</p>
      <h1>Every recipe, A to Z</h1>
      <p class="lead">All ${fmt(rows.length)} recipes by what they make: what goes in, the tool, the skill it needs, the energy and the time. Not sure which tool makes something? Look it up here.</p>
      <p class="cat-score ency-more"><a href="../planner/">What do I need?</a> plans any of them, down to what to buy and where. Picking a meal for your energy tank? See <a href="../../foods/">Foods by energy</a>.</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <form class="rz-filters" data-rz hidden>
        <label class="rz-text">Find<input type="search" name="q" placeholder="e.g. lemburger, cheese, grill" autocomplete="off" spellcheck="false" /></label>
        <label>Kind<select name="kind"><option value="">All kinds</option>${opt(KINDS.map((k) => [k.key, k.label]))}</select></label>
        <label>Tool<select name="tool"><option value="">All tools</option>${opt(tools)}</select></label>
        <label>Skill<select name="skill"><option value="">All skills</option>${opt(skills)}</select></label>
      </form>
      <p class="rz-count" aria-live="polite" data-rz-count>${fmt(rows.length)} recipes</p>
      <ol class="rz-list">
        ${li.join('\n        ')}
      </ol>
    </div>
  </main>
`;
}

/** The learning quests that ask you to make things: [{ id, title, make: [{ id, n }] }]. */
export function makeQuests(d) {
  const quests = withRemakeQuests(content('quests.json'));
  return Object.entries(quests).map(([id, q]) => ({
    id, title: String(q.title || id).trim(),
    make: (q.requirements || []).filter((r) => r.type === 'make' && r.outputClass && d.items.has(r.outputClass)).map((r) => ({ id: r.outputClass, n: Number(r.num) || 1 })),
  })).filter((q) => q.make.length && d.entries.has(`quests:${q.id}`));
}

/** A planner address for a list of things to make (one: ?make=x&n=5; more: ?make=a:7,b:11). */
export const planHref = (make) => (make.length === 1 ? `?make=${make[0].id}&amp;n=${make[0].n}` : `?make=${make.map((m) => `${m.id}:${m.n}`).join(',')}`);

/** The planner page's body: the form, the plan the script draws, and the learning quests' lists. */
export function plannerPage(rows, d, P, p, info = null) {
  const itemOf = (id) => d.items.get(id) || info?.(`item:${id}`) || null;
  const craftable = [...new Map(rows.filter((x) => itemOf(x.out)).map((x) => [x.out, x.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }));
  const quests = makeQuests(d).filter((q) => d.entries.get(`quests:${q.id}`)).sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  const questRows = quests.map((q) => `<li><a href="${planHref(q.make)}">${esc(q.title)}</a> <span class="pl-from">${esc(q.make.map((m) => `${fmt(m.n)} ${m.n === 1 ? itemOf(m.id).name : itemOf(m.id).plural || itemOf(m.id).name}`).join(', '))}</span></li>`);
  return `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Tools and recipes</a> · Planner</p>
      <h1>What do I need?</h1>
      <p class="lead">Pick something to make and how many. The planner works out every step down to what you buy or gather, the tools and skills, the energy and time, and a shopping list with which vendors sell what.</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="pl-box pl-page" data-planner-page data-base="${esc(p)}" data-data="${esc(p)}encyclopedia/items/planner.json">
        <form class="pl-form" action="./" method="get">
          <label class="pl-grow">Make<select name="make">${craftable.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label>
          <label>How many?<input type="number" name="n" min="1" max="9999" value="1" inputmode="numeric" /></label>
          <button type="submit">Plan it</button>
        </form>
        <noscript><p class="pl-none">The planner needs JavaScript. Each item’s page shows what one takes: find it in <a href="../all/">every recipe, A to Z</a>.</p></noscript>
        <h2 class="pl-title" hidden></h2>
        <div class="pl-out" aria-live="polite"></div>
      </div>
      <h2>Learning quests</h2>
      <p class="ency-lead-small">The quests that ask you to make things, each planned with the numbers it asks for.</p>
      <ul class="cat-list pl-quests">
        ${questRows.join('\n        ')}
      </ul>
    </div>
  </main>
`;
}
