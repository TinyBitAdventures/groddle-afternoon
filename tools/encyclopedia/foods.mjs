/**
 * Idea I607 (montuos, Global Chat 2026-12-20): "List foods in the Encyclopedia
 * sorted by how much energy they restore so players can pick meals matching
 * their energy tank."
 *
 * One page, /encyclopedia/foods/, drawn from the game's own data at build time:
 *  - public/assets/content/making-items.json (use.kind food or drink with
 *    energy > 0, mood, xp, baseCost, stackMax, foodbonus tag)
 *  - public/assets/content/recipes.json (via loadEncyclopedia d.recipes and
 *    tools/catalog/costs.mjs for skills)
 *  - the Stores section's stock (d.entries where section === 'stores')
 *  - the Encyclopedia's item index (d.items / info('item:<id>'))
 *
 * Ordered by energy descending by default, with energy-tier jump links that
 * work without JavaScript, plus live search, energy-tank max filter, kind/tool
 * filters and sorting in public/encyclopedia/foods.js.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCosts } from '../catalog/costs.mjs';
import { PLANNER_PATH } from './recipes-all.mjs';
import { esc, fmt, sep } from './parts.mjs';

const ROOT = join(import.meta.dirname, '..', '..');

export const FOODS_PATH = 'encyclopedia/foods/';
export const FOODS_TEXT = {
  title: 'Foods by energy',
  label: 'Foods by energy',
  blurb: 'Every food and energy drink ordered by how much energy it restores, with mood, stack size, and how to make or buy each.',
  search: 'food foods energy meal meals eat eating drink drinks tank restore cooking hungry snacks',
};

/** Energy tiers for jump links, high to low. */
export const ENERGY_TIERS = Object.freeze([
  { id: 'tier-500', label: '500+', min: 500, max: Infinity },
  { id: 'tier-200', label: '200 to 499', min: 200, max: 499 },
  { id: 'tier-100', label: '100 to 199', min: 100, max: 199 },
  { id: 'tier-50', label: '50 to 99', min: 50, max: 99 },
  { id: 'tier-20', label: '20 to 49', min: 20, max: 49 },
  { id: 'tier-1', label: '1 to 19', min: 1, max: 19 },
]);

export const tierForEnergy = (energy) => ENERGY_TIERS.find((t) => energy >= t.min && energy <= t.max) || ENERGY_TIERS.at(-1);

const makingItems = () => JSON.parse(readFileSync(join(ROOT, 'public/assets/content/making-items.json'), 'utf8')).items;

/**
 * Every food and energy-restoring drink from making-items.json, ordered by
 * energy descending, then mood descending, then name A to Z.
 */
export async function foodRows(d, info) {
  const raw = makingItems();
  const costs = await loadCosts(ROOT);
  const recipesByOut = new Map();
  for (const [key, r] of Object.entries(d.recipes || {})) {
    for (const o of r.outputs || []) {
      if (!o?.classTsid) continue;
      (recipesByOut.get(o.classTsid) || recipesByOut.set(o.classTsid, []).get(o.classTsid)).push({
        key,
        r,
        skills: costs.recipeCosts(r).skills,
      });
    }
  }
  const stores = [...(d.entries?.values() || [])].filter((e) => e.section === 'stores');
  const soldBy = new Map();
  for (const store of stores) {
    for (const o of store.shop?.offers || []) {
      if (!o?.classTsid || !(o.buyPrice > 0)) continue;
      (soldBy.get(o.classTsid) || soldBy.set(o.classTsid, []).get(o.classTsid)).push({
        key: store.key,
        id: store.id,
        name: store.name,
        price: o.buyPrice,
      });
    }
  }

  const rows = [];
  for (const [id, m] of Object.entries(raw)) {
    const u = m?.use;
    if (!u || (u.kind !== 'food' && u.kind !== 'drink')) continue;
    const energy = Number(u.energy) || 0;
    if (energy <= 0) continue;
    const it = info(`item:${id}`);
    if (!it) continue;
    const mood = Number(u.mood) || 0;
    const xp = Number(u.xp) || 0;
    const stackMax = Math.max(1, Number(m.stackMax) || 1);
    const baseCost = Math.max(0, Number(m.baseCost) || 0);
    const tags = Array.isArray(m.tags) ? m.tags : [];
    const foodBonus = tags.includes('foodbonus');
    const recipes = recipesByOut.get(id) || [];
    const sold = (soldBy.get(id) || []).slice().sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
    const kind = u.kind === 'drink' ? 'drink' : (recipes.length ? 'cooked' : 'raw');
    const tools = [...new Set(recipes.map((x) => x.r.tool).filter(Boolean))];
    const skills = [...new Set(recipes.flatMap((x) => x.skills))];
    rows.push({
      id,
      name: it.name || m.label || id,
      icon: it.icon || null,
      status: it.status || 'source',
      useKind: u.kind,
      kind,
      energy,
      mood,
      xp,
      stackMax,
      stackEnergy: energy * stackMax,
      baseCost,
      foodBonus,
      recipes,
      sold,
      tools,
      skills,
      tier: tierForEnergy(energy),
    });
  }
  return rows.sort((a, b) => (b.energy - a.energy)
    || (b.mood - a.mood)
    || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
    || a.id.localeCompare(b.id));
}

/** The search entry for /encyclopedia/foods/ in search.json. */
export function foodsSearch(icon) {
  return {
    s: 'foods',
    id: 'all',
    n: FOODS_TEXT.title,
    g: FOODS_TEXT.search,
    st: 'source',
    ic: icon?.src || '',
    h: FOODS_PATH,
  };
}

function moodText(mood) {
  if (!mood) return '';
  return mood > 0 ? `+${fmt(mood)}` : fmt(mood);
}

function sourceCell(row, P, p, info) {
  const parts = [];
  const primary = row.recipes[0];
  if (primary) {
    const toolId = primary.r.tool;
    const toolName = info(`item:${toolId}`)?.name || toolId;
    const toolLink = toolId
      ? (info(`recipes:${toolId}`)
        ? `<a href="${P.href(`recipes:${toolId}`)}">${esc(toolName)}</a>`
        : (info(`item:${toolId}`) ? `<a href="${P.href(`item:${toolId}`)}">${esc(toolName)}</a>` : esc(toolName)))
      : 'by hand';
    const recipeHref = `${P.href(`item:${row.id}`)}#recipe-${esc(primary.key)}`;
    const skillLabels = primary.skills
      .map((s) => (info(`skills:${s}`) ? `<a href="${P.href(`skills:${s}`)}">${esc(info(`skills:${s}`).name)}</a>` : esc(s)));
    const skillPart = skillLabels.length ? ` (${skillLabels.join(', ')})` : '';
    const extraCount = row.recipes.length > 1 ? ` + ${fmt(row.recipes.length - 1)} more` : '';
    parts.push(`<span class="foods-how-line"><a href="${recipeHref}">Made</a> with ${toolLink}${skillPart}${extraCount}. <a class="foods-plan" href="${p}${PLANNER_PATH}?make=${esc(row.id)}&amp;n=1">Plan</a></span>`);
  }
  if (row.sold.length) {
    const best = row.sold[0];
    const more = row.sold.length > 1 ? ` (+${fmt(row.sold.length - 1)})` : '';
    parts.push(`<span class="foods-how-line">${parts.length ? `${sep(',')} ` : ''}Sold at <a href="${P.href(best.key)}">${esc(best.name)}</a> for ${fmt(best.price)} currants${more}</span>`);
  }
  if (!parts.length) {
    parts.push('<span class="foods-how-line foods-muted">Harvested or gathered</span>');
  }
  return parts.join(' ');
}

/** The /encyclopedia/foods/ page body. */
export function foodsPage(rows, { P, p, info }) {
  const foodCount = rows.filter((r) => r.useKind === 'food').length;
  const drinkCount = rows.filter((r) => r.useKind === 'drink').length;
  const bonusCount = rows.filter((r) => r.foodBonus).length;
  const maxEnergy = rows[0]?.energy || 0;

  // All making tools represented among these foods and drinks, A to Z.
  const toolList = [...new Set(rows.flatMap((r) => r.tools))]
    .map((id) => [id, info(`item:${id}`)?.name || id])
    .sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }));

  const tierCounts = new Map(ENERGY_TIERS.map((t) => [t.id, 0]));
  for (const r of rows) tierCounts.set(r.tier.id, (tierCounts.get(r.tier.id) || 0) + 1);

  const tierLinks = ENERGY_TIERS
    .filter((t) => tierCounts.get(t.id) > 0)
    .map((t) => `<li><a class="foods-tier-chip" href="#${esc(t.id)}">${esc(t.label)} energy <span class="count">${fmt(tierCounts.get(t.id))}</span></a></li>`);

  const seenTier = new Set();
  const trs = rows.map((row) => {
    const tierAnchor = !seenTier.has(row.tier.id) ? (seenTier.add(row.tier.id), row.tier.id) : '';
    const badges = [];
    if (row.useKind === 'drink') badges.push(`<span class="foods-tag foods-tag-drink">${sep(',')} Drink</span>`);
    if (row.foodBonus) badges.push(`<span class="foods-tag foods-tag-bonus">${sep(',')} Variety bonus</span>`);
    if (row.xp > 0) badges.push(`<span class="foods-tag foods-tag-xp">${sep(',')} +${fmt(row.xp)} iMG</span>`);
    const pic = row.icon ? P.img(row.icon, 'foods-ic', 32) : '<span class="foods-ic cat-ph" aria-hidden="true"></span>';
    const searchWords = [
      row.name,
      row.useKind,
      row.kind,
      row.foodBonus ? 'variety bonus foodbonus' : '',
      ...row.tools.map((t) => info(`item:${t}`)?.name || t),
      ...row.skills.map((s) => info(`skills:${s}`)?.name || s),
      ...row.sold.map((s) => s.name),
    ].filter(Boolean).join(' ').toLowerCase();

    return `<tr${tierAnchor ? ` id="${esc(tierAnchor)}"` : ''} class="foods-row" data-energy="${row.energy}" data-mood="${row.mood}" data-stack-energy="${row.stackEnergy}" data-name="${esc(row.name.toLowerCase())}" data-text="${esc(searchWords)}" data-kind="${esc(row.kind)}" data-bonus="${row.foodBonus ? 'yes' : 'no'}" data-tools="${esc(row.tools.join(' '))}">
            <th scope="row" class="foods-item-cell"><span class="foods-item-wrap">${pic} <span class="foods-item-text"><a class="foods-item-link" href="${P.href(`item:${row.id}`)}">${esc(row.name)}</a>${badges.length ? ` <span class="foods-tags">${badges.join(' ')}</span>` : ''}</span></span></th>
            <td class="num-col foods-energy-col"><strong>${fmt(row.energy)}</strong></td>
            <td class="num-col foods-mood-col${row.mood > 0 ? ' is-pos' : row.mood < 0 ? ' is-neg' : ' foods-empty'}">${moodText(row.mood)}</td>
            <td class="num-col foods-stack-col">${fmt(row.stackMax)}<span class="cost-sub">${sep(',')} ${fmt(row.stackEnergy)} / stack</span></td>
            <td class="foods-how-col">${sourceCell(row, P, p, info)}</td>
          </tr>`;
  });

  const toolOptions = toolList.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');

  return `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(FOODS_TEXT.label)}</p>
      </div>
      <h1>${esc(FOODS_TEXT.title)}</h1>
      <p class="lead">All ${fmt(foodCount)} foods and ${fmt(drinkCount)} energy drinks ordered from highest energy (${fmt(maxEnergy)}) to lowest, so you can pick meals matching your energy tank. ${fmt(bonusCount)} meals also earn the Food Variety Bonus.</p>
      <p class="cat-score ency-more">Want to cook one? <a href="../recipes/">Tools and recipes</a> · <a href="../recipes/all/">Every recipe, A to Z</a> · <a href="../recipes/planner/">What do I need? The recipe planner</a></p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <form class="foods-filters" data-foods>
        <label class="foods-find">Find<input type="search" name="q" placeholder="e.g. chili, grill, egg, berry" autocomplete="off" spellcheck="false" /></label>
        <label class="foods-max">Fits energy tank (max)<input type="number" name="max" min="1" max="${maxEnergy}" placeholder="e.g. 300" inputmode="numeric" /></label>
        <label>Kind<select name="kind">
          <option value="">All (${fmt(rows.length)})</option>
          <option value="cooked">Cooked foods (${fmt(rows.filter((r) => r.kind === 'cooked').length)})</option>
          <option value="raw">Raw and bought foods (${fmt(rows.filter((r) => r.kind === 'raw').length)})</option>
          <option value="drink">Energy drinks (${fmt(drinkCount)})</option>
          <option value="bonus">Variety bonus meals (${fmt(bonusCount)})</option>
        </select></label>
        <label>Tool<select name="tool">
          <option value="">All tools</option>
          <option value="__none">No tool (raw or bought)</option>
          ${toolOptions}
        </select></label>
        <label>Sort<select name="sort">
          <option value="energy-desc">Energy: high to low</option>
          <option value="energy-asc">Energy: low to high</option>
          <option value="mood-desc">Mood: high to low</option>
          <option value="stack-desc">Energy per stack: high to low</option>
          <option value="name-asc">Name: A to Z</option>
        </select></label>
      </form>
      <nav class="foods-tiers" aria-label="Jump by energy tier">
        <span class="foods-tiers-label">Jump to tier${sep(':')}</span>
        <ul class="foods-tier-list">${tierLinks.join(' ')}</ul>
      </nav>
      <p class="cat-count foods-count" aria-live="polite" data-foods-count>${fmt(rows.length)} foods and energy drinks</p>
      <div class="note-table-wrap foods-wrap">
        <table class="note-table cost-table foods-table" data-foods-table>
          <thead>
            <tr>
              <th scope="col"><button type="button" class="foods-sort-btn" data-sort-col="name">Food</button></th>
              <th scope="col" class="num-col"><button type="button" class="foods-sort-btn is-active" data-sort-col="energy" aria-pressed="true">Energy</button></th>
              <th scope="col" class="num-col"><button type="button" class="foods-sort-btn" data-sort-col="mood">Mood</button></th>
              <th scope="col" class="num-col"><button type="button" class="foods-sort-btn" data-sort-col="stack">Stack</button></th>
              <th scope="col">How to get it</th>
            </tr>
          </thead>
          <tbody>
          ${trs.join('\n          ')}
          </tbody>
        </table>
      </div>
      <p class="foods-none" data-foods-empty hidden>No foods match those filters. Try clearing a filter or raising your max energy.</p>
    </div>
  </main>
`;
}
