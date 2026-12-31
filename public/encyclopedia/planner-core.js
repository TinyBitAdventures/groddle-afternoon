/**
 * "What do I need?": the recipe planner (players in Global, 12-08 and 12-09: which recipe makes a
 * thing, how much of each ingredient a learning quest's recipes take, and where to buy it so you
 * don't keep running back out). Pure functions, no DOM, so the item pages' build
 * (tools/catalog/build.mjs), the planner page (encyclopedia/planner.js) and the tests share them.
 *
 * The data is encyclopedia/items/planner.json, written by tools/catalog/planner.mjs from the game's
 * own tables (recipes.json, STORE_CATALOG, the harvests the item pages list, the streets):
 *   items[id]    { n, pl, ic: [src, w, h, [[sharper src, w], ...]?], h, s: [[vendor, price]], f: [ways to get it], r: [recipe keys], mk, st }
 *   recipes[key] { n, t: tool, i: [[id, qty]], o: [[id, qty]], s: [skills], e: energy a make, ms, b: ms a batch, lim }
 *   vendors[key] { n, h, c: streets, near: [[street, region, href]] }
 *   skills[id]   { n, h }
 *
 * plan() decides each item once: made with its first recipe when `mk` says so (or the player chose
 * "I'll make it"), else bought or gathered. Totals are added up over the whole plan first and then
 * rounded to whole makes (a recipe that makes 20 at a time is made ceil(need / 20) times), so an
 * ingredient two steps share is made once for both. A recipe loop (a fruit changed back into itself)
 * stops where it would come round again: that item is gathered.
 */

/** Words for a whole number: 1,234. */
export const fmt = (n) => Number(n).toLocaleString('en-US');

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The most a planner page plans for one item. */
export const MAX_COUNT = 9999;

const clampCount = (n) => Math.min(MAX_COUNT, Math.max(1, Math.floor(Number(n)) || 1));

/**
 * The targets and choices in a planner address: ?make=lemburger&n=5, or several at once
 * (?make=mexicali_eggs:7,green_eggs:11, the learning quests' links), with &buy=bun,cheese and
 * &make2=flour for the player's own choices. Unknown items are dropped.
 */
export function readQuery(search, data) {
  const q = new URLSearchParams(search);
  const parts = String(q.get('make') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const targets = [];
  for (const part of parts) {
    const [id, n] = part.split(':');
    if (!data.items[id]) continue;
    targets.push({ id, n: clampCount(n ?? (parts.length === 1 ? q.get('n') : 1) ?? 1) });
  }
  const choices = {};
  for (const id of String(q.get('buy') || '').split(',')) if (data.items[id]) choices[id] = 'buy';
  for (const id of String(q.get('make2') || '').split(',')) if (data.items[id]) choices[id] = 'make';
  return { targets, choices };
}

/** The planner address for targets and choices (the reverse of readQuery). */
export function queryFor(targets, choices = {}) {
  const make = targets.length === 1 ? `make=${targets[0].id}&n=${targets[0].n}` : `make=${targets.map((t) => `${t.id}:${t.n}`).join(',')}`;
  const buy = Object.keys(choices).filter((id) => choices[id] === 'buy').sort();
  const made = Object.keys(choices).filter((id) => choices[id] === 'make').sort();
  return `?${make}${buy.length ? `&buy=${buy.join(',')}` : ''}${made.length ? `&make2=${made.join(',')}` : ''}`;
}

/** The recipe an item is made with in this plan, or null when it is bought or gathered. */
export function recipeOf(data, id, choices = {}) {
  const it = data.items[id];
  if (!it?.r?.length) return null;
  const choice = choices[id];
  if (choice === 'buy') return null;
  // 'make:<recipe key>': one certain way, for a thing with several (the game's own goals, js/make-goals.js).
  if (typeof choice === 'string' && choice.startsWith('make:') && it.r.includes(choice.slice(5))) return choice.slice(5);
  if (!String(choice || '').startsWith('make') && !it.mk) return null;
  return it.r[0];
}

/** How many of `id` one make of recipe `key` puts in your pack. */
const yieldOf = (r, id) => r.o.find(([o]) => o === id)?.[1] || 1;

/**
 * The plan for `targets` ([{ id, n }]) with the player's `choices` ({ id: 'buy' | 'make' }):
 *   made  { id: { key, runs, out, left } }   each item made, how many makes, how many it makes, how many over
 *   raw   [{ id, n }]                        what to buy or gather, by name
 *   also  [{ id, n }]                        what the makes put out besides (a grinder's other elements)
 *   tools, skills                            what to own and learn
 *   energy, ms                               the whole plan's energy and time
 *   cost  { known, unsold }                  the cheapest currants for what a vendor sells, and how many raw items none does
 *   tree                                     the steps for showing: { id, n, key, runs, left, kids }
 *
 * `have` (I1357, the game's goals): (id) => how many of an item you hold. What you hold comes off each
 * step before what it is made from is counted, so boards you have need no planks. The plan then also has
 *   stock { id: { need, used } }   how many of each the plan wants, and how many of those you hold
 * (an item whose makers are all held is not in it). The tree stays the whole recipe.
 */
export function plan(data, targets, choices = {}, { have = null } = {}) {
  const rec = (id) => recipeOf(data, id, choices);
  // A depth-first order of what is made; an edge back into the path is a recipe loop.
  const state = new Map();
  const post = [];
  const back = new Set();
  const visit = (id) => {
    state.set(id, 1);
    const key = rec(id);
    if (key) {
      for (const [inp] of data.recipes[key].i) {
        if (state.get(inp) === 1) back.add(`${id}>${inp}`);
        else if (!state.has(inp)) visit(inp);
      }
    }
    state.set(id, 2);
    post.push(id);
  };
  for (const t of targets) if (!state.has(t.id)) visit(t.id);

  const demand = new Map();
  const add = (map, id, n) => map.set(id, (map.get(id) || 0) + n);
  for (const t of targets) add(demand, t.id, t.n);
  const made = {};
  const raw = new Map();
  const also = new Map();
  let energy = 0;
  let ms = 0;
  const tools = new Set();
  const skills = new Set();
  const stock = {};
  for (const id of post.slice().reverse()) {
    let need = demand.get(id) || 0;
    if (!need) continue;
    if (have) {
      const used = Math.min(need, Math.max(0, Math.floor(Number(have(id))) || 0));
      stock[id] = { need, used };
      need -= used;
      if (!need) continue;
    }
    const key = rec(id);
    if (!key || back.has(`${id}>${id}`)) { add(raw, id, need); continue; }
    const r = data.recipes[key];
    const runs = Math.ceil(need / yieldOf(r, id));
    const out = runs * yieldOf(r, id);
    made[id] = { key, runs, out, left: out - need };
    for (const [inp, q] of r.i) add(back.has(`${id}>${inp}`) ? raw : demand, inp, q * runs);
    for (const [o, q] of r.o) if (o !== id) add(also, o, q * runs);
    energy += runs * (r.e || 0);
    ms += runs * (r.ms || 0) + (r.b ? Math.ceil(runs / (r.lim || runs)) * r.b : 0);
    if (r.t) tools.add(r.t);
    for (const s of r.s || []) skills.add(s);
  }
  const byName = (a, b) => (data.items[a.id]?.n || a.id).localeCompare(data.items[b.id]?.n || b.id, 'en', { sensitivity: 'base' });
  const rawList = [...raw].map(([id, n]) => ({ id, n })).sort(byName);
  let known = 0;
  let unsold = 0;
  for (const { id, n } of rawList) {
    const best = cheapest(data, id);
    if (best) known += best[1] * n; else unsold += 1;
  }

  // The steps for showing, each branch with its own amounts.
  const node = (id, n, path) => {
    const key = path.includes(id) ? null : rec(id);
    if (!key) return { id, n, key: null };
    const r = data.recipes[key];
    const runs = Math.ceil(n / yieldOf(r, id));
    return { id, n, key, runs, left: runs * yieldOf(r, id) - n, kids: r.i.map(([inp, q]) => node(inp, q * runs, [...path, id])) };
  };
  return {
    targets, choices, made, raw: rawList, also: [...also].map(([id, n]) => ({ id, n })).sort(byName),
    tools: [...tools].sort((a, b) => (data.items[a]?.n || a).localeCompare(data.items[b]?.n || b)),
    skills: [...skills].sort((a, b) => (data.skills[a]?.n || a).localeCompare(data.skills[b]?.n || b)),
    energy, ms, cost: { known, unsold }, tree: targets.map((t) => node(t.id, t.n, [])),
    ...(have ? { stock } : {}),
  };
}

/** The cheapest [vendor, price] that sells an item, or null. */
export function cheapest(data, id) {
  const s = data.items[id]?.s || [];
  return s.length ? s.reduce((a, b) => (b[1] < a[1] ? b : a)) : null;
}

/** Time in words: "45 seconds", "3 minutes 20 seconds", "1 hour 5 minutes". */
export function timeWords(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} ${s === 1 ? 'second' : 'seconds'}`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  if (h) return `${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} ${m === 1 ? 'minute' : 'minutes'}` : ''}`;
  return `${m} ${m === 1 ? 'minute' : 'minutes'}${rest ? ` ${rest} ${rest === 1 ? 'second' : 'seconds'}` : ''}`;
}

const article = (name) => (/^[aeiou]/i.test(name) ? 'an' : 'a');

/**
 * The plan as HTML (the item pages' static copy, and what the planner script draws).
 * base: the path from the page to the site root; toggles: draw the buy/make buttons.
 */
export function planHtml(data, res, { base = '', toggles = false } = {}) {
  const it = (id) => data.items[id] || { n: id, pl: id };
  const name = (id, n) => (n === 1 ? it(id).n : it(id).pl || it(id).n);
  const icon = (id, size = 32) => {
    const ic = it(id).ic;
    if (!ic) return `<span class="pl-ic cat-ph" aria-hidden="true"></span>`;
    const k = Math.min(1, size / Math.max(ic[1], ic[2]));
    const w = Math.round(ic[1] * k);
    // Its sharper files (planner.json ic[3]: the @3x and page art) in a width-described srcset, as the
    // Encyclopedia's other icons (tools/page-art srcsetAttrs), so a 2x screen draws it sharp.
    const set = ic[3]?.length ? ` srcset="${[[ic[0], ic[1]], ...ic[3]].map(([src, sw]) => `${esc(base + src)} ${sw}w`).join(', ')}" sizes="${w}px"` : '';
    return `<img class="pl-ic" src="${esc(base + ic[0])}"${set} alt="" width="${w}" height="${Math.round(ic[2] * k)}" loading="lazy" decoding="async" />`;
  };
  const link = (id, text) => (it(id).h ? `<a href="${esc(base + it(id).h)}">${text}</a>` : text);
  const qty = (id, n) => `<span class="pl-n">${fmt(n)}</span> ${link(id, esc(name(id, n)))}`;
  const skill = (s) => (data.skills[s]?.h ? `<a href="${esc(base + data.skills[s].h)}">${esc(data.skills[s].n)}</a>` : esc(data.skills[s]?.n || s));
  const vendor = (v) => (data.vendors[v]?.h ? `<a href="${esc(base + data.vendors[v].h)}">${esc(data.vendors[v].n)}</a>` : esc(data.vendors[v]?.n || v));
  const sold = (id, n) => (it(id).s || []).slice().sort((a, b) => a[1] - b[1]).map(([v, p]) => `${vendor(v)}, ${fmt(p)} each${n > 1 ? ` (${fmt(p * n)} for ${fmt(n)})` : ''}`);
  const button = (id, to, label) => (toggles ? ` <button type="button" class="pl-toggle" data-item="${esc(id)}" data-choice="${to}">${label}</button>` : '');

  const step = (nd) => {
    const r = nd.key ? data.recipes[nd.key] : null;
    if (!r) {
      // Bought or gathered: where from, and the button to make it instead.
      const where = sold(nd.id, nd.n);
      const from = where.length ? `Sold by ${where[0]}${where.length > 1 ? ` and ${where.length - 1} more` : ''}` : esc((it(nd.id).f || [])[0] || '');
      const canMake = it(nd.id).r?.length;
      return `<li class="pl-step pl-leaf${res.choices[nd.id] === 'buy' ? ' pl-bought' : ''}"><span class="pl-line">${icon(nd.id)}<span class="pl-what">${qty(nd.id, nd.n)}${from ? ` <span class="pl-from">${from}</span>` : ''}</span>${canMake ? button(nd.id, 'make', 'I’ll make it') : ''}</span></li>`;
    }
    const sk = (r.s || []).map((s) => `<span class="pl-chip pl-skill" title="Learn this skill first">needs ${skill(s)}</span>`);
    const toolWords = r.t ? `with ${article(it(r.t).n)} ${link(r.t, esc(it(r.t).n))}` : 'by hand';
    const chips = [
      ...sk,
      `<span class="pl-chip">${fmt(nd.runs * (r.e || 0))} energy</span>`,
      `<span class="pl-chip">${esc(timeWords(nd.runs * (r.ms || 0) + (r.b ? Math.ceil(nd.runs / (r.lim || nd.runs)) * r.b : 0)))}</span>`,
      ...(nd.left ? [`<span class="pl-chip pl-left">${fmt(nd.left)} left over</span>`] : []),
    ];
    const canBuy = (it(nd.id).s || []).length;
    return `<li class="pl-step"><details open><summary><span class="pl-line">${icon(nd.id)}<span class="pl-what">${qty(nd.id, nd.n)} <span class="pl-from">${fmt(nd.runs)} ${nd.runs === 1 ? 'make' : 'makes'} ${toolWords}</span></span></span></summary>
<p class="pl-chips">${chips.join(' ')}${canBuy ? button(nd.id, 'buy', 'I’ll buy it') : ''}</p>
<ol class="pl-kids">${nd.kids.map(step).join('')}</ol></details></li>`;
  };

  const shop = res.raw.map(({ id, n }) => {
    const where = sold(id, n);
    const lines = [...where.map((w) => `Sold by ${w}.`), ...(where.length ? [] : (it(id).f || []).map(esc))];
    return `<li class="pl-shop-row"><span class="pl-line">${icon(id)}<span class="pl-what">${qty(id, n)}${lines.length ? `<span class="ency-sep">:</span> <span class="pl-where">${lines.map((l) => `<span>${l}</span>`).join(' ')}</span>` : ''}</span></span></li>`;
  });
  const tools = res.tools.map((id) => {
    const best = sold(id, 1)[0];
    // Online a new player starts with no tools (js/new-player.js): where the tour hands one out, then the
    // cheapest vendor (or the first other way), then the solo game's kit.
    const lines = [
      ...(it(id).g || []).map(esc),
      best ? `Sold by ${best}.` : esc((it(id).f || []).find((x) => !(it(id).g || []).includes(x)) || ''),
      it(id).st ? 'In solo play you start with one.' : '',
    ].filter(Boolean);
    return `<li class="pl-shop-row"><span class="pl-line">${icon(id)}<span class="pl-what">${link(id, esc(it(id).n))}${lines.length ? `<span class="ency-sep">:</span> <span class="pl-where">${lines.map((l) => `<span>${l}</span>`).join(' ')}</span>` : ''}</span></span></li>`;
  });
  const makes = Object.values(res.made).reduce((n, m) => n + m.runs, 0);
  const sum = [
    `<span class="pl-chip">${fmt(makes)} ${makes === 1 ? 'make' : 'makes'}</span>`,
    `<span class="pl-chip">${fmt(res.energy)} energy</span>`,
    `<span class="pl-chip">about ${esc(timeWords(res.ms))}</span>`,
    ...(res.cost.known ? [`<span class="pl-chip">${fmt(res.cost.known)} currants of shopping</span>`] : []),
  ];
  return `<div class="pl-plan">
<p class="pl-chips pl-sum">${sum.join(' ')}</p>
<h4 class="pl-h">The steps</h4>
<ol class="pl-tree">${res.tree.map(step).join('\n')}</ol>
<h4 class="pl-h">Shopping list</h4>
${shop.length ? `<ul class="pl-shop">${shop.join('\n')}</ul>` : '<p class="pl-none">Nothing to buy or gather.</p>'}
${res.also.length ? `<p class="pl-also">The makes also give you ${res.also.map(({ id, n }) => qty(id, n)).join(', ')}.</p>\n` : ''}<h4 class="pl-h">Tools you need</h4>
${tools.length ? `<ul class="pl-shop">${tools.join('\n')}</ul>` : '<p class="pl-none">No tools: it is all made by hand.</p>'}
${res.skills.length ? `<h4 class="pl-h">Skills to learn first</h4>\n<p class="pl-chips">${res.skills.map((s) => `<span class="pl-chip pl-skill">${skill(s)}</span>`).join(' ')}</p>\n` : ''}</div>`;
}
