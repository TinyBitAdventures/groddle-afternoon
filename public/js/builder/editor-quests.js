/**
 * LEVEL BUILDER editor: "Only while..." in plain words, on whatever comes and goes on a map (js/map-real.js): a
 * creature, a gadget, an effect, a signpost's arm, a quest's start and its steps.
 *
 *   whenChips(ctx, opts)          conditions as chips, with a list to add one from
 *   conditionChoices(zone, own)   PURE: everything that list offers, from what the map sets, gives and asks
 */
import { CONDITION, MAP_CONDITION, ROUTINE_LIMITS } from '../map-routines.js?v=6804c889';
import { mapCan } from '../map-real.js?v=0f2bf7cf';
import { conditionWords, flagOf, zoneThings } from './editor-routine.js?v=c89b6a58';
import { itemWords } from './editor-items.js?v=33a1b44c';

const plain = (id) => String(id).replace(/_/g, ' ');

/** PURE: [[condition, words]] a maker may pick from. `own`: the creature's own flags. */
export function conditionChoices(zone, own = []) {
  const can = mapCan(zone);
  const held = zoneThings(zone);
  const titles = new Map((zone?.quests || []).map((q) => [q.id, q.title]));
  const out = [];
  const both = (c, yes, no) => out.push([c, yes], [`!${c}`, no]);
  for (const f of own) both(f, `it is: ${plain(f)}`, `it is not: ${plain(f)}`);
  for (const f of can.flags) both(`map:${f}`, `on the map: ${plain(f)}`, `not yet: ${plain(f)}`);
  // Things for the hands, the map's own items, and those of the game's it gives.
  for (const id of new Set([...can.things, ...can.items, ...can.got])) both(`has:${id}`, `you have ${itemWords(zone, id, held)}`, `you have no ${itemWords(zone, id, held)}`);
  for (const id of can.quests) {
    both(`quest:${id}`, `"${titles.get(id)}" has started`, `"${titles.get(id)}" has not started`);
    both(`quest:${id}:done`, `"${titles.get(id)}" is finished`, `"${titles.get(id)}" is not finished`);
    out.push([`quest:${id}:now`, `"${titles.get(id)}" is being done`]);
  }
  for (const b of can.lists.badges.values()) both(`badge:${b.id}`, `you have the badge "${b.name}"`, `you do not have the badge "${b.name}"`);
  for (const b of can.lists.buffs.values()) both(`buff:${b.id}`, `"${b.name}" is on you`, `"${b.name}" is not on you`);
  for (const r of can.lists.recipes.values()) if (r.secret) both(`knows:${r.id}`, `you know how to make ${r.name || itemWords(zone, r.gives.id)}`, `you do not know how to make ${r.name || itemWords(zone, r.gives.id)}`);
  out.push(['time:night', 'it is night'], ['time:day', 'it is day']);
  return out;
}

/** PURE: one condition as the list above says it, or in the routine's words. */
export function choiceWords(cond, choices) {
  return choices.find(([c]) => c === cond)?.[1] || conditionWords([cond]);
}

/**
 * Conditions as chips. ctx: { el, field, dis, zone, say? }; opts: { name, label, when, own (a creature's own
 * flags), set(list | null) }.
 */
export function whenChips(ctx, { name, label = 'Only while', when = [], own = [], set, none = 'Always' }) {
  const { el, field, dis } = ctx;
  const list = Array.isArray(when) ? when : [];
  const choices = conditionChoices(ctx.zone, own);
  const re = own.length ? CONDITION : MAP_CONDITION;
  const chips = list.map((c) => {
    const words = choiceWords(c, choices);
    const chip = el('button', { type: 'button', class: 'builder-chip', 'data-when': c, 'aria-label': `Take away: ${words}`, ...dis }, `${words} `, el('span', { 'aria-hidden': 'true', text: '×' }));
    chip.addEventListener('click', () => { const next = list.filter((x) => x !== c); set(next.length ? next : null); });
    return chip;
  });
  const left = choices.filter(([c]) => !list.includes(c) && re.test(c));
  const pick = el('select', { name, 'aria-label': `${label}: add`, ...dis }, el('option', { value: '', text: list.length ? 'and...' : `${none}. Pick something...` }), ...left.map(([v, w]) => el('option', { value: v, text: w })));
  pick.addEventListener('change', () => { if (pick.value && list.length < ROUTINE_LIMITS.flags) set([...list, pick.value]); });
  return el('div', { class: 'builder-when', 'data-builder-when': name }, field(label, pick), chips.length ? el('div', { class: 'builder-row builder-wrap' }, ...chips) : null);
}

/** PURE: an id for something new from its words, none of `taken`. */
export function newId(words, taken = []) {
  const base = flagOf(words) || 'thing';
  if (!taken.includes(base)) return base;
  for (let i = 2; ; i += 1) { const id = `${base.slice(0, 20)}_${i}`; if (!taken.includes(id)) return id; }
}
