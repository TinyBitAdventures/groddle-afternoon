/**
 * #1547 (Austin 2026-12-18, "One Tower costs table with How many? planner links", and "Anything else
 * related that is missing? If so feel free to add."): two "How do I…" guides that are tables of costs,
 * drawn from the game's own data at build time, so no number in a table is typed here.
 *
 *   /encyclopedia/how/tower-costs/  every Tower project (the Tower, floors 3 to 9): each material, the
 *                                   running total and the energy, from js/home-tower.js TOWER_JOBS
 *   /encyclopedia/how/home-costs/   the homes you can buy (js/quarter.js, js/treehouse.js, the Tower's
 *                                   plan), widening a house and its upper floors (js/home-costs.js through
 *                                   js/home-floors.js), the street and back yard (js/home-cultivation.js
 *                                   quoteYardExpansion), and Group Halls with their upgrades
 *                                   (street-jobs.json halls, js/group-hall-upgrades.js, at the remake's
 *                                   amounts, js/street-jobs.js soloNeed)
 *
 * Each guide is a GUIDES row (guides.mjs) with a `table` part: html(ctx) draws it (ctx: p, P, info, d),
 * `uses` names the pages it links for "Pages this guide uses". A number in a table that a recipe makes
 * links the planner (recipes-all.mjs planHref, public/encyclopedia/planner.js) for that many, the same
 * plan an item page's "How many?" box draws. The tables' numbers stay out of guideTexts, so the guides'
 * text facts (checkGuides) cover only the sentences; the tables are the game's data as it is, and
 * `node tools/encyclopedia/build.mjs --check` (tests/encyclopedia-cost-guides-1547.test.js) fails when
 * the data changes and the pages were not rebuilt.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOWER_CONFIG, TOWER_EXPANDER, TOWER_IMG_COST, TOWER_JOB, TOWER_JOBS, TOWER_MIN_LEVEL, floorJobFor, projectRequirements } from '../../public/js/home-tower.js?v=435573f9';
import { HOME_LIMITS, FURNITURE_STORE } from '../../public/js/homes-catalog.js?v=b0793a8f';
import { floorBuildCost, wallExpandItems } from '../../public/js/home-floors.js?v=3edd37af';
import { BACK_YARD, quoteYardExpansion } from '../../public/js/home-cultivation.js?v=4209c752';
import { QUARTERS, SNOW_HOME_POL, SELL_BACK, sellBack } from '../../public/js/quarter.js?v=4de23e97';
import { HOME_SALE_KINDS } from '../../public/js/home-sale.js?v=6590b348';
import { TREEHOUSE_PRICE } from '../../public/js/treehouse.js?v=da61bcbe';
import { HALL_STREETS } from '../../public/js/group-hall-lot.js?v=12bd1d08';
import { HALL_LIBRARY, HALL_UPGRADES } from '../../public/js/group-hall-upgrades.js?v=cbf0c053';
import { soloNeed } from '../../public/js/street-jobs.js?v=a45bfb57';
import { styleSwitchCost } from '../../public/js/home-styles.js?v=b142872e';
import { planHref, PLANNER_PATH } from './recipes-all.mjs';
import { esc, fmt, sep } from './parts.mjs';

const PUB = join(import.meta.dirname, '..', '..', 'public');
const HALLS = JSON.parse(readFileSync(join(PUB, 'assets/content/street-jobs.json'), 'utf8')).halls;
const CSS = 'encyclopedia/costs.css';
const n0 = (n) => Number(n).toLocaleString('en-US');
const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const one = (values) => (new Set(values).size === 1 ? values[0] : null);
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };

/* -- The data, as rows ------------------------------------------------ */

/** Add `n` of `id` to a { id: n } total. */
const add = (to, id, n) => { if (n) to[id] = (to[id] || 0) + n; return to; };

/**
 * The Tower's projects in order (the Tower, then floors 3 to 9): [{ id, floor, items, work, energy }],
 * what the game asks for (projectRequirements: TOWER_JOBS at the original amounts). `work` is goes by tool.
 */
export function towerSteps() {
  return Object.keys(TOWER_JOBS).map((id) => {
    const items = {};
    const work = {};
    let energy = 0;
    for (const r of projectRequirements(id)) {
      if (r.type === 'item') add(items, r.classId, r.need);
      else if (r.type === 'work') { add(work, r.classId, r.need); energy += r.need * (r.energy || 0); }
    }
    return { id, floor: Number(/^job_tower_floor_(\d+)$/.exec(id)?.[1]) || 0, items, work, energy };
  });
}

/** A new house's width and the widest a house gets, in segments between the end caps (as floorBuildCost counts). */
export const HOUSE_START = HOME_LIMITS.START_WALL_SEGMENTS - 2;
export const HOUSE_MIN = HOME_LIMITS.MIN_WALL_SEGMENTS - 2;
export const HOUSE_MAX = HOME_LIMITS.MAX_WALL_SEGMENTS - 2;
/** A width as the game says it ("Your house is 7 wall segments wide (the most is 20)"): the end walls counted. */
const shown = (inner) => inner + 2;
const FLOORS = Array.from({ length: HOME_LIMITS.MAX_FLOORS }, (_, i) => i + 1);

/** Each widening of a new house: [{ wide (after), byFloors: [items on 1 floor, 2 floors, ...] }]. */
export function houseWidenings() {
  const out = [];
  for (let w = HOUSE_START; w < HOUSE_MAX; w += 1) out.push({ wide: w + 1, byFloors: FLOORS.map((f) => wallExpandItems(f, w)) });
  return out;
}

/** A new floor on a house of each width: [{ wide, floors: [{ items, work }] }] (floor 2, then 3). */
export function floorCosts() {
  const out = [];
  for (let w = HOUSE_MIN; w <= HOUSE_MAX; w += 1) out.push({ wide: w, floors: FLOORS.slice(0, -1).map((f) => floorBuildCost(f, w)) });
  return out;
}

/** Every street or back yard expansion, priced by the game's own quote: { front: [iMG...], back: [iMG...] }. */
export function yardExpansions() {
  const pc = { imagination: Number.MAX_SAFE_INTEGER };
  const front = [];
  const state = { yardLeft: 0, yardRight: 0 };
  for (;;) {
    const side = quoteYardExpansion(state, pc, 'left').ok ? 'left' : 'right';
    const q = quoteYardExpansion(state, pc, side);
    if (!q.ok) break;
    front.push(q.cost);
    if (side === 'left') state.yardLeft += 1; else state.yardRight += 1;
  }
  const back = [];
  const yard = { yard: BACK_YARD, yardLeft: 0 };
  for (let q = quoteYardExpansion(yard, pc); q.ok; q = quoteYardExpansion(yard, pc)) { back.push(q.cost); yard.yardLeft += 1; }
  return { front, back };
}

/** One project class at the remake's amounts (soloNeed per requirement, as its page shows): { items, work }. */
function hallPhase(classTsid) {
  const items = {};
  const work = {};
  for (const r of HALLS.classes[classTsid]?.requirements || []) {
    if (r.type === 'item') add(items, r.classId, soloNeed(r.num));
    else if (r.type === 'work') add(work, r.classId, soloNeed(r.num));
  }
  return { items, work };
}

/** The halls in lot order: [{ id, street, hub, claim, phases: [{ classTsid, items, work }] }]. */
export function hallCosts() {
  return Object.entries(HALLS.jobs).sort(([a], [b]) => Number(a) - Number(b)).map(([id, j]) => ({
    id, street: HALL_STREETS[id]?.name || '', hub: j.hub,
    claim: soloNeed(j.claim?.find((c) => c.type === 'currants')?.num || 0),
    phases: j.phases.map((ph) => ({ classTsid: ph.classTsid, ...hallPhase(ph.classTsid) })),
  }));
}

/** The hall upgrades in the order they are built, then the Library: [{ key, title, classTsid, items, work }]. */
export function hallUpgradeCosts() {
  return [...HALL_UPGRADES, HALL_LIBRARY].map((u) => ({ key: u.key, title: u.title, classTsid: u.classTsid, side: Boolean(u.side), ...hallPhase(u.classTsid) }));
}

/** Once a street of model homes is open for sale (not `soon`), the guides' facts below fail until they tell of its price and its half back. */
const modelHomesOpen = QUARTERS.some((q) => q.kind === 'model' && q.blocks.some((b) => !b.soon));
// A quarter of model homes (kind 'model') has its own price and rules: no lots to put a house on.
const lotQuarters = QUARTERS.filter((q) => q.style !== 'apartment' && q.kind !== 'model');
const aptQuarters = QUARTERS.filter((q) => q.style === 'apartment');
export const LOT_PRICE = one(lotQuarters.map((q) => q.pol.price));
export const APT_PRICE = one(aptQuarters.map((q) => q.pol.price));
const doorPrice = () => FURNITURE_STORE.offers.find((o) => o.classTsid === 'furniture_door')?.cost || 0;

/* -- Drawing ---------------------------------------------------------- */

/** The classes a recipe makes (encyclopedia data), so their numbers link the planner. */
const madeCache = new WeakMap();
function madeSet(d) {
  if (!madeCache.has(d)) madeCache.set(d, new Set(Object.values(d.recipes || {}).flatMap((r) => (r.outputs || []).map((o) => o.classTsid))));
  return madeCache.get(d);
}

/** The drawing helpers for one page (ctx: p, P, info, d). */
function kit(ctx) {
  const { p, info, d } = ctx;
  const made = madeSet(d);
  const it = (id) => info(`item:${id}`);
  const name = (id, n) => (n === 1 ? it(id)?.name || id : it(id)?.plural || it(id)?.name || id);
  const plan = (list) => `${p}${PLANNER_PATH}${planHref(list)}`;
  /** A count of `id`: a planner link for that many when a recipe makes it. */
  const num = (id, n, cls = 'cost-plan') => (made.has(id) && n > 0
    ? `<a class="${cls}" href="${plan([{ id, n }])}" title="${esc(`What do I need? Plan ${fmt(n)} ${name(id, n)}`)}">${fmt(n)}</a>`
    : fmt(n));
  const itemLink = (id, n = 2) => (it(id) ? `<a href="${p}encyclopedia/items/${esc(id)}/">${esc(name(id, n))}</a>` : esc(name(id, n)));
  const pageLink = (key, words) => `<a href="${p}encyclopedia/${key.replace(':', '/')}/">${esc(words || info(key)?.name || key)}</a>`;
  /** "12 Wall Segments, 12 Urth Blocks and 3 Girders", each count a planner link. */
  const itemsText = (items) => {
    const parts = Object.entries(items).filter(([, n]) => n > 0).map(([id, n]) => `${num(id, n)} ${itemLink(id, n)}`);
    return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  };
  const workText = (work) => Object.entries(work).filter(([, n]) => n > 0).map(([id, n]) => `${fmt(n)} ${n === 1 ? 'go' : 'goes'} with ${/^[aeiou]/i.test(name(id, 1)) ? 'an' : 'a'} ${itemLink(id, 1)}`).join(', ');
  /** The same work, a line per tool ("25 Construction Tool"), for the Tower's narrow column. */
  const workLines = (work) => Object.entries(work).filter(([, n]) => n > 0).map(([id, n]) => `<span class="cost-line">${sep(',')} ${fmt(n)} ${itemLink(id, 1)}</span>`).join('');
  /** "Plan it" for the crafted items of a set: the planner with all of them at once, or '' when none is made. */
  const planAll = (items, words) => {
    const list = Object.entries(items).filter(([id, n]) => n > 0 && made.has(id)).map(([id, n]) => ({ id, n }));
    return list.length ? `<a class="cost-plan-all" href="${plan(list)}">${esc(words)}</a>` : '';
  };
  const pic = (id, size = 28) => (it(id)?.icon ? ctx.P.img(it(id).icon, 'cost-ic', size) : '');
  return { it, name, num, itemLink, pageLink, itemsText, workText, workLines, planAll, pic, made };
}

const table = (cls, head, rows, foot = '') => `<div class="note-table-wrap cost-wrap"><table class="note-table cost-table ${cls}">
          <thead><tr>${head}</tr></thead>
          <tbody>
          ${rows.join('\n          ')}
          </tbody>${foot ? `\n          <tfoot>${foot}</tfoot>` : ''}
        </table></div>`;

/**
 * I559: Interactive Tower floor-range cost calculator above the floor-by-floor table.
 * Renders the default whole-Tower totals statically (so it works before/without JS) and
 * embeds the authoritative TOWER_JOBS step table for public/encyclopedia/tower-calc.js.
 */
function towerCalculator(ctx) {
  const K = kit(ctx);
  const steps = towerSteps();
  const mats = [...new Set(steps.flatMap((s) => Object.keys(s.items)))];
  mats.sort((a, b) => Number(K.made.has(b)) - Number(K.made.has(a)));
  const allIds = [...new Set([...mats, ...steps.flatMap((s) => Object.keys(s.work))])];
  const meta = Object.fromEntries(allIds.map((id) => [id, {
    name: K.name(id, 1),
    plural: K.name(id, 2),
    made: K.made.has(id),
    icon: K.it(id)?.icon?.src || '',
  }]));
  const totalItems = {};
  const totalWork = {};
  let totalEnergy = 0;
  for (const s of steps) {
    for (const [id, n] of Object.entries(s.items)) add(totalItems, id, n);
    for (const [id, n] of Object.entries(s.work)) add(totalWork, id, n);
    totalEnergy += s.energy;
  }
  const top = TOWER_CONFIG.MAX_FLOORS;
  const start = TOWER_CONFIG.START_FLOORS;
  const fromOpts = [
    `<option value="0" selected>No Tower yet (start from scratch)</option>`,
    ...Array.from({ length: top - start }, (_, i) => {
      const f = start + i;
      return `<option value="${f}">${f === start ? `${f} floors (Tower built)` : `${f} floors`}</option>`;
    }),
  ].join('');
  const toOpts = Array.from({ length: top - start + 1 }, (_, i) => {
    const f = start + i;
    const label = f === start ? `Floor ${f} (just the Tower)` : f === top ? `Floor ${f} (tallest)` : `Floor ${f}`;
    return `<option value="${f}"${f === top ? ' selected' : ''}>${label}</option>`;
  }).join('');
  const matCards = mats.map((id) => {
    const n = totalItems[id] || 0;
    const tag = K.made.has(id) ? 'crafted' : 'bought or gathered';
    const pic = K.it(id)?.icon ? ctx.P.img(K.it(id).icon, 'tower-calc-ic', 28) : '';
    const countHtml = K.made.has(id)
      ? K.num(id, n, 'cost-plan tower-calc-n')
      : `<span class="tower-calc-n">${fmt(n)}</span>`;
    return `<li class="tower-calc-card">${pic}<span class="tower-calc-info">${countHtml} <a class="tower-calc-name" href="${ctx.p}encyclopedia/items/${esc(id)}/">${esc(K.name(id, n))}</a><span class="cost-sub">${sep(',')} ${tag}</span></span></li>`;
  }).join('');
  const workChips = Object.entries(totalWork)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `<span class="tower-calc-chip">${fmt(n)} ${K.itemLink(id, 1)}</span>`)
    .join(' ');
  const planList = mats.filter((id) => totalItems[id] > 0 && K.made.has(id)).map((id) => ({ id, n: totalItems[id] }));
  const planAllHref = `${ctx.p}${PLANNER_PATH}${planHref(planList)}`;
  const payload = JSON.stringify({
    base: ctx.p,
    plannerPath: PLANNER_PATH,
    startFloors: start,
    maxFloors: top,
    minLevel: TOWER_MIN_LEVEL,
    planImg: TOWER_IMG_COST,
    matOrder: mats,
    meta,
    steps,
  }).replace(/<\//g, '<\\/');
  return `<div class="tower-calc" id="calculator" data-tower-calc>
        <form class="tower-calc-form" data-tower-calc-form>
          <label>I currently have<select name="from">${fromOpts}</select></label>
          <label>Build up to<select name="to">${toOpts}</select></label>
        </form>
        <div class="tower-calc-presets" role="group" aria-label="Quick floor ranges">
          <button type="button" class="tower-calc-preset is-active" data-preset-from="0" data-preset-to="${top}" aria-pressed="true">Whole Tower (1 to ${top})</button>
          <button type="button" class="tower-calc-preset" data-preset-from="0" data-preset-to="${start}" aria-pressed="false">Just the Tower (1 to ${start})</button>
          <button type="button" class="tower-calc-preset" data-preset-from="${start}" data-preset-to="${top}" aria-pressed="false">All extra floors (${start + 1} to ${top})</button>
        </div>
        <div class="tower-calc-out" data-tower-calc-out aria-live="polite">
          <div class="tower-calc-head">
            <div>
              <h3 class="tower-calc-title">The Tower through Floor ${top} (floors 1 to ${top})</h3>
              <p class="tower-calc-meta">${fmt(steps.length)} projects · <strong>${fmt(totalEnergy)} energy</strong> for tool work</p>
            </div>
            <a class="tower-calc-plan" href="${planAllHref}">Plan crafted materials in What do I need?</a>
          </div>
          <p class="tower-calc-note">Plus the Tower plan itself: <strong>${fmt(TOWER_IMG_COST)} iMG</strong> (requires level ${fmt(TOWER_MIN_LEVEL)}).</p>
          <ul class="tower-calc-grid">${matCards}</ul>
          <div class="tower-calc-work"><span class="tower-calc-work-label">Tool work${sep(':')}</span> ${workChips}</div>
        </div>
        <noscript><p class="tower-calc-noscript">Interactive floor-range calculation needs JavaScript. Every floor and its running total from the start are in the table below.</p></noscript>
        <script type="application/json" id="tower-calc-data">${payload}</script>
      </div>`;
}

/** The Tower: one row per project, a column per material (made ones first), the work and the energy. */
function towerTable(ctx) {
  const K = kit(ctx);
  const steps = towerSteps();
  const mats = [...new Set(steps.flatMap((s) => Object.keys(s.items)))];
  mats.sort((a, b) => Number(K.made.has(b)) - Number(K.made.has(a)));
  const sum = { items: {}, work: {}, energy: 0 };
  const head = [
    '<th scope="col">Project</th>',
    ...mats.map((id) => `<th scope="col" class="num-col">${K.pic(id)} <span>${K.itemLink(id)}</span></th>`),
    `<th scope="col">Work<span class="cost-sub">${sep(',')} goes with each tool</span></th>`,
    '<th scope="col" class="num-col">Energy</th>',
  ].join('');
  const rows = steps.map((s) => {
    for (const [id, n] of Object.entries(s.items)) add(sum.items, id, n);
    for (const [id, n] of Object.entries(s.work)) add(sum.work, id, n);
    sum.energy += s.energy;
    const label = s.floor ? `Floor ${s.floor}` : 'The Tower';
    const plans = [K.planAll(s.items, s.floor ? 'Plan this floor' : 'Plan it'), s.floor ? K.planAll(sum.items, `Plan floors 1 to ${s.floor}`) : ''].filter(Boolean).join(' ');
    const cells = mats.map((id) => (s.items[id]
      ? `<td class="num-col">${K.num(id, s.items[id])}<span class="cost-sum">${sep(',')} ${K.num(id, sum.items[id], 'cost-plan cost-plan-sum')}</span></td>`
      : `<td class="num-col cost-none"><span class="cost-sum">${sep(',')} ${sum.items[id] ? K.num(id, sum.items[id], 'cost-plan cost-plan-sum') : ''}</span></td>`));
    return `<tr id="${esc(s.id)}"><th scope="row">${K.pageLink(`feats:${s.id}`, label)}${s.floor ? '' : `<span class="cost-sub">${sep(',')} floors 1 and 2</span>`}${plans ? `<span class="cost-plans">${sep('.')} ${plans}</span>` : ''}</th>${cells.join('')}<td class="cost-work">${K.workLines(s.work)}</td><td class="num-col">${fmt(s.energy)}<span class="cost-sum">${sep(',')} ${fmt(sum.energy)}</span></td></tr>`;
  });
  const top = steps.at(-1).floor;
  const foot = `<tr><th scope="row">The whole Tower<span class="cost-sub">${sep(',')} floors 1 to ${top}</span><span class="cost-plans">${sep('.')} ${K.planAll(sum.items, 'Plan the whole Tower')}</span></th>${mats.map((id) => `<td class="num-col">${K.num(id, sum.items[id])}</td>`).join('')}<td class="cost-work">${K.workLines(sum.work)}</td><td class="num-col">${fmt(sum.energy)}</td></tr>`;
  return table('cost-tower', head, rows, foot);
}

/** Widening a house: one row per widening, a column per number of floors. */
function widenTable(ctx) {
  const K = kit(ctx);
  const rows = houseWidenings();
  const total = FLOORS.map(() => ({}));
  const head = ['<th scope="col">Wide after</th>', ...FLOORS.map((f) => `<th scope="col">On ${f === 1 ? 'one floor' : `${['', 'one', 'two', 'three'][f]} floors`}</th>`)].join('');
  const body = rows.map((r) => {
    r.byFloors.forEach((items, i) => { for (const [id, n] of Object.entries(items)) add(total[i], id, n); });
    return `<tr><th scope="row">${fmt(shown(r.wide))} segments</th>${r.byFloors.map((items) => `<td>${K.itemsText(items)}</td>`).join('')}</tr>`;
  });
  const foot = `<tr><th scope="row">All ${fmt(rows.length)}<span class="cost-sub">${sep(',')} ${fmt(shown(HOUSE_START))} to ${fmt(shown(HOUSE_MAX))} segments</span></th>${total.map((items, i) => `<td>${K.itemsText(items)}<span class="cost-plans">${sep('.')} ${K.planAll(items, `Plan all ${fmt(rows.length)} on ${['', 'one floor', 'two floors', 'three floors'][i + 1]}`)}</span></td>`).join('')}</tr>`;
  return table('cost-widen', head, body, foot);
}

/** A new floor: one row per width, the second and the third floor. */
function floorTable(ctx) {
  const K = kit(ctx);
  const head = ['<th scope="col">House width</th>', ...FLOORS.slice(1).map((f) => `<th scope="col">The ${f === 2 ? 'second' : 'third'} floor</th>`)].join('');
  const body = floorCosts().map((r) => `<tr${r.wide === HOUSE_START ? ' class="cost-here"' : ''}><th scope="row">${fmt(shown(r.wide))} segments${r.wide === HOUSE_START ? `<span class="cost-sub">${sep(',')} a new house</span>` : ''}</th>${r.floors.map((c) => `<td>${K.itemsText(c.items)}<span class="cost-sub">${sep(',')} and ${K.workText(c.work)}</span></td>`).join('')}</tr>`);
  return table('cost-floors', head, body);
}

/** The street and back yard: one row per expansion, iMG and the running total. */
function yardTable() {
  const { front, back } = yardExpansions();
  const rows = [];
  let f = 0;
  let b = 0;
  for (let i = 0; i < Math.max(front.length, back.length); i += 1) {
    if (i < front.length) f += front[i];
    if (i < back.length) b += back[i];
    const cell = (list, run) => (i < list.length ? `<td class="num-col">${fmt(list[i])} iMG<span class="cost-sum">${sep(',')} ${fmt(run)} in all</span></td>` : '<td class="num-col cost-none"></td>');
    rows.push(`<tr><th scope="row">${fmt(i + 1)}</th>${cell(front, f)}${cell(back, b)}</tr>`);
  }
  const foot = `<tr><th scope="row">All of them</th><td class="num-col">${fmt(f)} iMG<span class="cost-sub">${sep(',')} ${fmt(front.length)} expansions</span></td><td class="num-col">${fmt(b)} iMG<span class="cost-sub">${sep(',')} ${fmt(back.length)} expansions</span></td></tr>`;
  return table('cost-yard', '<th scope="col">Expansion</th><th scope="col" class="num-col">Your home street</th><th scope="col" class="num-col">Your back yard</th>', rows, foot);
}

/** The homes you can buy: what each costs and what selling it back brings. */
function homesTable(ctx) {
  const K = kit(ctx);
  const how = (slug, words) => `<a href="${ctx.p}encyclopedia/how/${slug}/">${esc(words)}</a>`;
  const sell = (price, kind = 'lot') => `${fmt(sellBack(price, kind))} currants`;
  const am = QUARTERS.find((q) => q.id === 'AM');
  const medPrice = am?.blocks.find((b) => b.layout === 'alakol-medium')?.pol?.price ?? 120000;
  const largePrice = am?.blocks.find((b) => b.layout === 'alakol-large')?.pol?.price ?? 200000;
  const rows = [
    `<tr><th scope="row">Your home street</th><td>Free: a ${K.itemLink('homestreet_ticket', 1)} from the ${K.pageLink('people:magic_rock')}</td><td>Cannot be sold</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">A Quarter lot</th><td>${fmt(LOT_PRICE)} currants</td><td>${sell(LOT_PRICE)}</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">A medium estate</th><td>${fmt(medPrice)} currants</td><td>${sell(medPrice, 'model')}</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">A large estate</th><td>${fmt(largePrice)} currants</td><td>${sell(largePrice, 'model')}</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">A winter house</th><td>${fmt(SNOW_HOME_POL.price)} currants</td><td>${sell(SNOW_HOME_POL.price, 'model')}</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">An apartment</th><td>${fmt(APT_PRICE)} currants</td><td>${sell(APT_PRICE)}</td><td>${how('get-a-home', 'Getting a home')}</td></tr>`,
    `<tr><th scope="row">A treehouse</th><td>${fmt(TREEHOUSE_PRICE)} currants and a ${K.itemLink('groddle_gazette', 1)}</td><td>${sell(TREEHOUSE_PRICE)}</td><td>${how('get-a-treehouse', 'Getting a treehouse')}</td></tr>`,
    `<tr><th scope="row">A Tower</th><td>Level ${fmt(TOWER_MIN_LEVEL)} and ${fmt(TOWER_IMG_COST)} iMG for its plan, then the things its projects ask for</td><td>Cannot be sold</td><td>${how('tower-costs', 'Tower costs')}</td></tr>`,
  ];
  return table('cost-homes', '<th scope="col">Home</th><th scope="col">Costs</th><th scope="col">Sells back for</th><th scope="col">Guide</th>', rows);
}

/** Group Halls: each lot's two phases at the remake's amounts. */
function hallTable(ctx) {
  const K = kit(ctx);
  const halls = hallCosts();
  const phase = (ph) => `<td>${K.pageLink(`feats:${ph.classTsid}`, ctx.info(`feats:${ph.classTsid}`)?.name)}<span class="cost-sub">${sep(',')} ${K.itemsText(ph.items)}, then ${K.workText(ph.work)}</span></td>`;
  const rows = halls.map((h) => `<tr><th scope="row">${K.pageLink(`streets:${slugOf(h.street)}`, h.street)}<span class="cost-sub">${sep(',')} ${esc(h.hub)}</span></th>${h.phases.map(phase).join('')}</tr>`);
  return table('cost-halls', '<th scope="col">Hall lot</th><th scope="col">First phase</th><th scope="col">Second phase</th>', rows);
}

function hallUpgradeTable(ctx) {
  const K = kit(ctx);
  const rows = hallUpgradeCosts().map((u) => `<tr><th scope="row">${esc(u.title)}<span class="cost-sub">${sep(',')} ${K.pageLink(`feats:${u.classTsid}`, ctx.info(`feats:${u.classTsid}`)?.name)}</span></th><td>${K.itemsText(u.items)}, then ${K.workText(u.work)}</td></tr>`);
  return table('cost-hallup', '<th scope="col">Upgrade</th><th scope="col">It asks for</th>', rows);
}

/* -- The guides ------------------------------------------------------- */

const steps = towerSteps();
const floorSteps = steps.filter((s) => s.floor);
/** Does `f(step)` grow by the same amount every floor (a constant when the step is 0)? */
const even = (f) => { const v = floorSteps.map(f); return v.every((x, i) => i < 1 || x - v[i - 1] === v[1] - v[0]); };
const flat = (id) => one(floorSteps.map((s) => s.items[id] || 0));
const sameEveryFloor = Object.keys(floorSteps[0].items).filter((id) => flat(id));
const growing = Object.keys(floorSteps[0].items).filter((id) => !flat(id));
const wordsOf = (ids, names) => { const xs = ids.map((id) => names[id] || id); return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`; };
const NAMES = { wall_segment: 'Wall Segments', snail: 'Snails', general_building_permit: 'the permit', grade_aa_earth_block: 'Urth Blocks', girder: 'Girders', beam: 'Beams', metal_post: 'Metal Bars', string: 'String' };
const flatWords = wordsOf(sameEveryFloor, NAMES);
const growWords = wordsOf(growing, NAMES);

export function towerCostsGuide() {
  return {
    slug: 'tower-costs',
    question: 'What does each Tower floor cost?',
    short: 'Tower costs',
    answer: 'Every Tower project in one table: what the Tower and each floor after it ask for, how much it comes to so far, and the energy the work takes. A number you can make opens the planner for that many.',
    icon: 'item:furniture_tower_chassis',
    words: 'tower towers tower cost costs tower floor floors price how much materials urth blocks girders beams metal bars string snails permit total calculator build',
    queries: ['tower costs', 'tower floor cost', 'tower materials', 'tower cost calculator', 'tower calculator'],
    css: CSS,
    module: 'encyclopedia/tower-calc.js',
    need: [
      `For the plan: level ${TOWER_MIN_LEVEL} and ${n0(TOWER_IMG_COST)} iMG, in Cultivate mode on your home street: see [[how:get-a-home]]`,
      'For every floor after the second: the Tower\'s [[item:tower_expander|Workbench]]',
    ],
    parts: [
      { h: 'Tower cost calculator', p: ['Pick the floors you already have and the floor you want to reach. The calculator adds up every material, tool go and energy for that stretch, highlights those rows in the table below, and opens What do I need? with your exact list.'], table: { html: towerCalculator, uses: [] } },
      { h: 'Every project', p: ['Each row is one project, in the order you build them. The small number under each is the total from the start of the Tower to the end of that row. A linked number opens What do I need? for that many, with every step down to what you buy and where.'], table: { html: towerTable, uses: [`[[feats:${TOWER_JOB}]]`, ...[...new Set(steps.flatMap((s) => [...Object.keys(s.items), ...Object.keys(s.work)]))].map((id) => `[[item:${id}]]`)] } },
      { h: 'Good to know', list: [
        `The Tower's own project builds its first ${TOWER_CONFIG.START_FLOORS === 2 ? 'two' : TOWER_CONFIG.START_FLOORS} floors. Each floor after that is a project of its own, offered by the [[item:${TOWER_EXPANDER}|Workbench]] once the floor below it is done, up to floor ${TOWER_CONFIG.MAX_FLOORS}.`,
        `From floor 3 on, every floor takes the same ${flatWords}. The ${growWords} and the work grow by the same amount each floor.`,
        'The work is done one go at a time with the tool it names, and each go costs energy and wears the tool. The Tower\'s first work can be done with an [[item:ace_of_spades]] as well as a Shovel.',
        'The amounts are Glitch\'s own, solo and online: home projects are sized for one owner.',
        'For the rest of what a home costs, see [[how:home-costs]].',
      ] },
    ],
    covers: () => ['item:furniture_tower_chassis', `item:${TOWER_EXPANDER}`, 'quests:build_a_tower', 'item:wall_segment', ...Object.keys(TOWER_JOBS).map((id) => `feats:${id}`)],
    facts: [
      { say: `level ${TOWER_MIN_LEVEL} and ${n0(TOWER_IMG_COST)} iMG`, ok: () => TOWER_MIN_LEVEL === 18 && TOWER_IMG_COST === 20_000 },
      { say: 'its first two floors', ok: () => TOWER_CONFIG.START_FLOORS === 2 && floorJobFor(2) === 'job_tower_floor_3' && TOWER_JOBS[TOWER_JOB] },
      { say: `up to floor ${TOWER_CONFIG.MAX_FLOORS}`, ok: () => TOWER_CONFIG.MAX_FLOORS === 9 && floorJobFor(8) === 'job_tower_floor_9' && floorJobFor(9) === null },
      { say: `From floor 3 on, every floor takes the same ${flatWords}`, ok: () => sameEveryFloor.length === 3 && ['wall_segment', 'snail', 'general_building_permit'].every((id) => sameEveryFloor.includes(id)) },
      { say: 'grow by the same amount each floor', ok: () => growing.every((id) => even((s) => s.items[id]) && flat(id) === null) && Object.keys(floorSteps[0].work).every((t) => even((s) => s.work[t])) },
      { say: 'The Tower\'s first work can be done with an [[item:ace_of_spades]] as well as a Shovel', ok: () => TOWER_JOBS[TOWER_JOB].requirements.some((r) => r.type === 'work' && r.classIds.join() === 'shovel,ace_of_spades') },
      { say: 'The amounts are Glitch\'s own, solo and online', ok: () => Object.keys(TOWER_JOBS).every((id) => projectRequirements(id).every((r) => r.need === r.num)) },
    ],
  };
}

const widenings = houseWidenings();
const yards = yardExpansions();
const hallClaim = one(hallCosts().map((h) => h.claim));

export function homeCostsGuide() {
  return {
    slug: 'home-costs',
    question: 'What does it cost to buy, widen and expand a home?',
    short: 'Home costs',
    answer: 'The prices of the homes you can buy, and every widening, new floor, street and yard expansion and Group Hall project in tables, read from the game. A number you can make opens the planner for that many.',
    icon: 'item:wall_segment',
    words: 'cost costs price prices how much expand expansion expansions widen wider widening wall segment segments calculator house home yard back yard street imagination img',
    queries: ['home costs', 'expansion cost', 'widen house', 'yard expansion', 'wall segment calculator'],
    css: CSS,
    parts: [
      { h: 'Homes you can buy', p: [`Selling a lot, an apartment or a treehouse back from its door brings ${Math.round(SELL_BACK * 100)}% of what you paid, and selling an estate brings back half (50%). Your home street and your Tower are yours for good.`], table: { html: homesTable, uses: ['[[item:homestreet_ticket]]', '[[people:magic_rock]]', '[[item:groddle_gazette]]'] } },
      { h: 'Making your house wider', p: [
        `A new house is ${shown(HOUSE_START)} wall segments wide, its end walls counted, and grows to ${shown(HOUSE_MAX)}. In your house, open Decorate mode and choose Expand. Each widening grows every floor at once, so it costs more the more floors you have.`,
      ], table: { html: widenTable, uses: ['[[item:wall_segment]]', '[[item:grade_aa_earth_block]]', '[[item:girder]]'] } },
      { h: 'A new floor', p: [
        `A house can have ${HOME_LIMITS.MAX_FLOORS === 3 ? 'three' : HOME_LIMITS.MAX_FLOORS} floors. A floor starts when you set a [[item:furniture_door]] down on your top floor (${n0(doorPrice())} currants at the Furniture Store, or make one), and costs by how wide the house is then. A house costs the same whichever you build first, the floors or the width: see [[how:house-floors]].`,
      ], table: { html: floorTable, uses: ['[[item:furniture_door]]', '[[item:construction_tool]]'] } },
      { h: 'Your street and back yard', p: [
        'In Cultivate mode, Expand your street makes your home street one segment longer to the left or the right, and Expand your yard makes your back yard one segment longer, for iMG. The price goes by how many you have bought there already, on either side. A treehouse yard and an apartment balcony stay the size they are.',
      ], table: { html: yardTable, uses: [] } },
      { h: 'Group Halls', p: [
        `A group claims a hall lot for ${n0(hallClaim)} currants, then its members bring what each phase asks for: see [[how:build-a-group-hall]]. The amounts are the remake's, a fiftieth of Glitch's, online.`,
      ], table: { html: hallTable, uses: [] } },
      { h: 'Group Hall upgrades', p: [
        'Once the hall is built, the group\'s founder or an officer can start its upgrades: the Community Garden first, then the Mining Area. The Library can be built at any time.',
      ], table: { html: hallUpgradeTable, uses: [] } },
      { h: 'Styles', list: [
        'What each furniture style costs is on [[page:encyclopedia/furniture/|Furniture styles]].',
        'House styles and Tower styles are free.',
        `Changing your street's style costs 10 iMG per level of yours, at least ${styleSwitchCost(1)}.`,
      ] },
    ],
    covers: () => ['item:wall_segment', 'item:furniture_door', 'item:homestreet_ticket', ...hallCosts().map((h) => `streets:${slugOf(h.street)}`)],
    facts: [
      { say: `A new house is ${shown(HOUSE_START)} wall segments wide, its end walls counted, and grows to ${shown(HOUSE_MAX)}`, ok: () => HOME_LIMITS.START_WALL_SEGMENTS === 7 && HOME_LIMITS.MAX_WALL_SEGMENTS === 20 && widenings.length === 13 && says('js/features/homes-feature.js', 'Your house is ${decor.wallSegments} wall segments wide (the most is 20)') },
      { say: 'open Decorate mode and choose Expand', ok: () => says('js/features/homes-feature.js', "label: 'Expand',", 'Expand always opens HouseExpandDialog (DecorateToolbarUI.as') },
      { say: 'Each widening grows every floor at once', ok: () => says('js/home-floors.js', 'homes_extend: one segment on every floor, the items taken once.') },
      { say: 'A house can have three floors', ok: () => HOME_LIMITS.MAX_FLOORS === 3 },
      { say: `(${n0(doorPrice())} currants at the Furniture Store`, ok: () => doorPrice() > 0 },
      { say: 'A house costs the same whichever you build first', ok: () => {
        const floorsFirst = floorBuildCost(1, HOUSE_START).items.wall_segment + floorBuildCost(2, HOUSE_START).items.wall_segment + widenings.reduce((n, r) => n + r.byFloors[2].wall_segment, 0);
        const widthFirst = widenings.reduce((n, r) => n + r.byFloors[0].wall_segment, 0) + floorBuildCost(1, HOUSE_MAX).items.wall_segment + floorBuildCost(2, HOUSE_MAX).items.wall_segment;
        return floorsFirst === widthFirst;
      } },
      { say: "Expand your street makes your home street one segment longer to the left or the right, and Expand your yard makes your back yard one segment longer, for iMG", ok: () => says('js/features/homes-feature.js', "trayActionsLabel: 'Expand your street',", "trayActionsLabel: 'Expand your yard',") && yards.front.length === (HOME_LIMITS.MAX_FRONTYARD_LEFT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_LEFT_SEGMENTS) + (HOME_LIMITS.MAX_FRONTYARD_RIGHT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_RIGHT_SEGMENTS) && yards.back.length === HOME_LIMITS.MAX_BACKYARD_SEGMENTS - HOME_LIMITS.START_BACKYARD_SEGMENTS },
      { say: 'The price goes by how many you have bought there already, on either side', ok: () => quoteYardExpansion({ yardLeft: 2, yardRight: 1 }, { imagination: 1e9 }, 'left').cost === quoteYardExpansion({ yardLeft: 0, yardRight: 3 }, { imagination: 1e9 }, 'left').cost },
      { say: 'A treehouse yard and an apartment balcony stay the size they are', ok: () => says('js/home-cultivation.js', "reason: 'balcony'", "reason: 'treehouse'") && says('js/features/homes-feature.js', 'The balcony, treehouse yard, and bog root cellar have no Expand') },
      { say: `brings ${Math.round(SELL_BACK * 100)}% of what you paid`, ok: () => SELL_BACK === 0.8 && sellBack(LOT_PRICE) === LOT_PRICE * 0.8 },
      { say: 'selling an estate brings back half (50%)', ok: () => sellBack(200000, 'model') === 100000 && sellBack(120000, 'model') === 60000 },
      { say: 'Your home street and your Tower are yours for good', ok: () => HOME_SALE_KINDS.filter((k) => k !== 'model').join() === 'apartment,treehouse,lot' && modelHomesOpen && sellBack(200000, 'model') === 100000 && sellBack(120000, 'model') === 60000 && (says('js/home-cultivation.js', 'Your Tower is built; it stays.') || says('js/features/homes-feature.js', 'Your Tower is built; it stays.')) },
      { say: `for ${n0(hallClaim)} currants`, ok: () => hallClaim === soloNeed(10_000) },
      { say: "The amounts are the remake's, a fiftieth of Glitch's, online", ok: () => soloNeed(500) === 10 && says('js/street-jobs.js', 'export const SOLO_DIVISOR = 50;') },
      { say: "the group's founder or an officer can start its upgrades: the Community Garden first, then the Mining Area. The Library can be built at any time.", ok: () => HALL_UPGRADES.map((u) => u.key).join() === 'garden,mining' && HALL_LIBRARY.side === true },
      { say: 'House styles and Tower styles are free', ok: () => says('js/home-house.js', 'house and part is free, as Tower styles are') },
      { say: `10 iMG per level of yours, at least ${styleSwitchCost(1)}`, ok: () => styleSwitchCost(1) === 40 && styleSwitchCost(7) === 70 },
    ],
  };
}
