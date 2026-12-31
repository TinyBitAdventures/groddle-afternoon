/**
 * COMMUNITY MAPS on the game's own systems (Austin 2026-12-22: "All tied into all of the existing Groddle systems:
 * quests, badges, rewards, unlocks, items and etc."). What a map maker writes beside the streets, and what it is
 * in the game while the map plays. A map play is a practice copy (js/practice-mode.js), so all of it is real
 * there and none of it leaves.
 *
 *   items     [{ id, name, plural?, about, pic, stack?, cost?, keep?, eat? { verb, energy, mood, img, says? } }]
 *             the map's own items, real ones in the pack: class gzi_<id>
 *   badges    [{ id, name, about, says?, pic, rewards? }]                              class gza_<id>
 *   stations  [{ id, name, pic? }]  recipes [{ id, at, name?, takes, gives, secs, energy, img, secret? }]
 *             something to make things at, in the real Make window: tool gzt_<id>, recipe gzr_<id>
 *   quests    [{ id, title, about, from?, offer [{ says, answer }], start?, repeat? 'day', steps, rewards?, done? }]
 *             real quests, offered on the real card, in the real log (Q), pinned and turned in there: gzq_<id>
 *   shops     [{ id, name, sells? [{ id, price? }], buys? }]  the game's own store window, kept by a creature: gzs_<id>
 *   buffs     [{ id, name, about, pic?, secs, bad?, every?, energy?, mood?, speed?, jump? }]        what can come over a
 *             visitor (a verb's `buffs`), on the game's own buff tray: gzf_<id>. Every `every` seconds it gives or takes
 *             energy and mood; speed and jump are how much of the usual (0.5 to 1.5)
 *   journal   { name }  what the map's own book is called (js/map-journal.js)
 *
 * An item id anywhere is the map's own if `items` has it, else one of the game's classes ("plank"). This file is
 * pure (no Pixi, no DOM): the shapes, the game's own definitions made from them, and the maker's checks.
 * features/map-real-feature.js puts them into the game; js/map-memory.js remembers them in the browser.
 */
import { FLAG, ITEM_REF, MAP_CONDITION, ROUTINE_LIMITS, SETTING, aftersOf, givesOf, isRef, itemRefsOf, normaliseThing, takesOf, thingsOf } from './map-routines.js?v=10922ab7';
import { normaliseCreature } from './map-creatures.js?v=b2214edb';
import { ITEM_NAMES } from './item-names-data.js?v=0553cee9';
import { ITEM_BASE_COSTS } from './store-catalog.js?v=0f856000';
import { OUTFIT_ID } from './outfit-rules.js?v=4cd223b2';
import { worldToScreen } from './street-model.js?v=4ded635c';

/** Every count, length and range, one table for the game, the ops and the site (BuilderOps REAL_LIMITS; a test holds them equal). */
export const REAL_LIMITS = Object.freeze({
  items: 48, badges: 16, stations: 6, recipes: 32, quests: 16, shops: 6, buffs: 8, sells: 16, offer: 6, closing: 4, steps: 8, takes: 7, rewardItems: 4, rewardRecipes: 4, conditions: 10,
});
export const REAL_WORDS = Object.freeze({
  itemName: 40, itemAbout: 160, eatSays: 160, badgeName: 48, badgeAbout: 120, badgeSays: 240, stationName: 40, shopName: 40, recipeName: 40, buffName: 32, buffAbout: 120,
  questTitle: 48, questAbout: 240, questFrom: 40, offerSays: 300, offerAnswer: 60, stepText: 100, bookName: 24, why: 80,
});
export const REAL_RANGES = Object.freeze({
  stack: [1, 250], cost: [0, 2000], price: [1, 5000], eatEnergy: [-100, 200], eatMood: [-100, 200], eatImg: [0, 50], n: [1, 99],
  // The real Make window never shows one make for longer than six seconds.
  recipeSecs: [1, 6], recipeEnergy: [0, 30], recipeImg: [0, 30], img: [0, 500], currants: [0, 500], mood: [0, 200], energy: [0, 200], favor: [0, 50],
  buffSecs: [10, 3600], buffEvery: [5, 600], buffTick: [-10, 10], buffMove: [0.5, 1.5],
});
export const EAT_VERBS = Object.freeze(['Eat', 'Drink']);
export const GIANTS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);
export const JOURNAL_NAME = 'Journal';
/** One of each kind, as its ops name it (js/builder/ops.js: item.set, item.remove...), and the zone's list of them. */
export const REAL_KINDS = Object.freeze({ item: 'items', badge: 'badges', station: 'stations', recipe: 'recipes', quest: 'quests', shop: 'shops', buff: 'buffs' });
/** The zone keys that make a map one with a journal, remembered in the browser. */
export const REAL_KEYS = Object.freeze(['items', 'badges', 'stations', 'recipes', 'quests', 'shops', 'buffs', 'journal']);
/** A counter of the game's own that a step may count (quest-offers.js EMITTED_EVENTS): its shape. */
export const EVENT_NAME = /^[a-z][a-z0-9_]{0,39}(?::[A-Za-z0-9_]{1,60}){0,2}$/;
/** The ones a maker picks from, in plain words. Each is really counted while a map plays. */
export const MAP_EVENTS = Object.freeze({
  'npc_piggy:pet': 'Pet a Piggy', 'npc_piggy:nibble': 'Nibble a Piggy', 'npc_chicken:squeeze': 'Squeeze a Chicken', 'npc_butterfly:massage': 'Massage a Butterfly', 'npc_butterfly:milk': 'Milk a Butterfly',
  'trants_harvested:trant_fruit': 'Fruit picked from a Fruit Tree', 'trants_harvested:trant_egg': 'Eggs picked from an Egg Plant', 'trants_harvested:trant_bean': 'Beans picked from a Bean Tree', 'trants_harvested:trant_bubble': 'Bubbles picked from a Bubble Tree', 'trants_harvested:trant_spice': 'Spice picked from a Spice Plant', 'trants_harvested:trant_gas': 'Vapour picked from a Gas Plant', 'trants_harvested:wood_tree': 'Planks cut from a Wood Tree',
  'trants_petted:trant_fruit': 'Pet a Fruit Tree', 'trants_watered:trant_fruit': 'Water a Fruit Tree', quoins_collected: 'Collect a quoin',
});

export const itemClass = (id) => `gzi_${id}`;
export const badgeClass = (id) => `gza_${id}`;
export const stationClass = (id) => `gzt_${id}`;
export const recipeKey = (id) => `gzr_${id}`;
export const questClass = (id) => `gzq_${id}`;
export const buffClass = (id) => `gzf_${id}`;
export const shopKey = (id) => `gzs_${id}`;
/** PURE: the map's own id in one of those, or ''. */
export const ownId = (cls, kind) => (String(cls).startsWith(`gz${kind}_`) ? String(cls).slice(4) : '');
/** Classes nobody carries: what lives, grows and stands on streets, and the game's own workings. */
const NOT_CARRIED = /^(?:npc_|physics_|trant_|rock_|proto_|wood_tree|street_|patch(?:$|_)|quoin|garden(?:$|_)|marker_|mental_|race_|door_(?!key)|wall_|test_|admin_|icon_|mortar_barnacle|peat_\d|ice_knob|dirt_pile|dust_trap|jellisac_|paradise_|teleporter|egghunt_|quest_|swf_|bag_)/;
/** PURE: whether the game has an item of that class that can be carried. */
export const isGameItem = (id) => Object.hasOwn(ITEM_NAMES, String(id)) && !NOT_CARRIED.test(String(id));

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const listOf = (v, max = Infinity) => (Array.isArray(v) ? v : []).slice(0, max);
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' && typeof v !== 'boolean' ? Number(v) : d);
const whole = (v, d, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(num(v, d))));
/**
 * PURE: a maker's words, safe wherever the game writes the names of its own things (which it trusts as its own):
 * no angle brackets, no straight quotes, nothing that reads as a coded letter, one line.
 */
export function safeWords(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/&(?=#|\w+;)/g, '& ').replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/'/g, '’').replace(/\{pc_label\}/gi, 'you').replace(/ {2,}/g, ' ').trim().slice(0, max);
}
const flags = (v, re) => listOf(v).map(String).filter((x) => re.test(x)).slice(0, REAL_LIMITS.conditions);
/** PURE: conditions of the whole map's, as a gadget, an effect, a road or a quest has them. */
export const normaliseWhen = (v) => flags(v, MAP_CONDITION);
const picOf = (pic) => normaliseThing({ id: 'x', name: 'x', pic })?.pic || null;
const idOf = (v) => (isObj(v) && FLAG.test(String(v.id || '')) ? v.id : '');
const portions = (v, max) => listOf(v, max).filter(isRef).map((g) => ({ id: typeof g === 'string' ? g : g.id, n: whole(g.n, 1, REAL_RANGES.n) }));

export function normaliseItem(i) {
  const [W, R] = [REAL_WORDS, REAL_RANGES];
  const id = isObj(i) && ITEM_REF.test(String(i.id || '')) ? i.id : '';
  const name = safeWords(i?.name, W.itemName);
  if (!id || !name) return null;
  const eat = isObj(i.eat) ? { verb: i.eat.verb === 'Drink' ? 'Drink' : 'Eat', energy: whole(i.eat.energy, 0, R.eatEnergy), mood: whole(i.eat.mood, 0, R.eatMood), img: whole(i.eat.img, 0, R.eatImg), says: safeWords(i.eat.says, W.eatSays) } : null;
  return { id, name, plural: safeWords(i.plural, W.itemName), about: safeWords(i.about, W.itemAbout), pic: picOf(i.pic), stack: whole(i.stack, 50, R.stack), cost: whole(i.cost, 0, R.cost), keep: i.keep === true, eat: eat && (eat.energy || eat.mood || eat.img) ? eat : null };
}

const pays = (r, keys) => Object.fromEntries(keys.map((k) => [k, whole(r?.[k], 0, REAL_RANGES[k])]).filter(([, n]) => n));

export function normaliseBadge(b) {
  const W = REAL_WORDS;
  const [id, name] = [idOf(b), safeWords(b?.name, W.badgeName)];
  return id && name ? { id, name, about: safeWords(b.about, W.badgeAbout), says: safeWords(b.says, W.badgeSays), pic: picOf(b.pic), rewards: pays(b.rewards, ['img', 'mood', 'energy', 'currants']) } : null;
}

export function normaliseStation(s) {
  const [id, name] = [idOf(s), safeWords(s?.name, REAL_WORDS.stationName)];
  return id && name ? { id, name, pic: picOf(s.pic) } : null;
}

export function normaliseRecipe(r) {
  const R = REAL_RANGES;
  const id = idOf(r);
  const takes = portions(r?.takes, REAL_LIMITS.takes);
  const [gives] = portions([r?.gives], 1);
  if (!id || !takes.length || !gives || !FLAG.test(String(r.at || ''))) return null;
  return { id, at: r.at, name: safeWords(r.name, REAL_WORDS.recipeName), takes, gives, secs: Math.max(R.recipeSecs[0], Math.min(R.recipeSecs[1], num(r.secs, 2))), energy: whole(r.energy, 0, R.recipeEnergy), img: whole(r.img, 0, R.recipeImg), secret: r.secret === true };
}

/** A shop: what it sells (at a price of its own, or what the item is worth), and whether it buys. */
export function normaliseShop(s) {
  const [id, name] = [idOf(s), safeWords(s?.name, REAL_WORDS.shopName)];
  if (!id || !name) return null;
  const sells = listOf(s.sells, REAL_LIMITS.sells).filter(isRef).map((g) => ({ id: typeof g === 'string' ? g : g.id, price: Number.isFinite(g.price) ? whole(g.price, 1, REAL_RANGES.price) : null }));
  return { id, name, sells: sells.filter((g, i) => sells.findIndex((x) => x.id === g.id) === i), buys: s.buys !== false };
}

/** Something that comes over a visitor for a while. */
export function normaliseBuff(b) {
  const [W, R] = [REAL_WORDS, REAL_RANGES];
  const [id, name] = [idOf(b), safeWords(b?.name, W.buffName)];
  if (!id || !name) return null;
  const move = (v) => Math.max(R.buffMove[0], Math.min(R.buffMove[1], num(v, 1)));
  const [energy, mood] = [whole(b.energy, 0, R.buffTick), whole(b.mood, 0, R.buffTick)];
  return {
    id, name, about: safeWords(b.about, W.buffAbout), pic: picOf(b.pic), secs: whole(b.secs, 120, R.buffSecs), bad: b.bad === true,
    every: energy || mood ? whole(b.every, 10, R.buffEvery) : 0, energy, mood, speed: move(b.speed), jump: move(b.jump),
  };
}

/** What a step may count selling or donating of: an item, or anything at all. */
export const ANY = 'any';
const COUNTS = Object.freeze({ item: ITEM_REF, make: ITEM_REF, event: EVENT_NAME, flag: FLAG, sell: ITEM_REF, donate: ITEM_REF });
/** PURE: what a step counts, { kind, what, n }, or null. */
export function countOf(c) {
  const kind = isObj(c) ? Object.keys(COUNTS).find((k) => COUNTS[k].test(String(c[k] ?? ''))) : null;
  return kind ? { kind, what: String(c[kind]), n: whole(c.n, 1, REAL_RANGES.n) } : null;
}

export function normaliseQuest(q) {
  const [L, W] = [REAL_LIMITS, REAL_WORDS];
  const [id, title] = [idOf(q), safeWords(q?.title, W.questTitle)];
  if (!id || !title) return null;
  const beats = (v, max) => listOf(v, max).filter(isObj).map((b) => ({ says: safeWords(b.says, W.offerSays), answer: safeWords(b.answer, W.offerAnswer) })).filter((b) => b.says);
  const steps = listOf(q.steps, L.steps).filter(isObj).map((s) => ({ text: safeWords(s.text, W.stepText), when: normaliseWhen(s.when), count: countOf(s.count) })).filter((s) => s.text);
  if (!steps.length) return null;
  const r = isObj(q.rewards) ? q.rewards : {};
  const favor = isObj(r.favor) && GIANTS.includes(r.favor.giant) ? { giant: r.favor.giant, points: whole(r.favor.points, 0, REAL_RANGES.favor) } : null;
  const about = safeWords(q.about, W.questAbout);
  return {
    id, title, about, from: safeWords(q.from, W.questFrom), offer: beats(q.offer, L.offer), start: normaliseWhen(q.start), repeat: q.repeat === 'day' ? 'day' : '', steps,
    rewards: { ...pays(r, ['img', 'currants', 'mood', 'energy']), ...(favor?.points ? { favor } : {}), items: portions(r.items, L.rewardItems), recipes: flags(r.recipes, FLAG).slice(0, L.rewardRecipes), badge: FLAG.test(String(r.badge || '')) ? r.badge : '' },
    done: { says: beats(q.done?.says, L.closing), sets: flags(q.done?.sets, SETTING).filter((s) => /^-?map:/.test(s)), wear: OUTFIT_ID.test(String(q.done?.wear || '')) ? q.done.wear : '' },
  };
}

/** PURE: a zone's list of one kind, normalised, one of each id, no more than it may have. */
export function listed(zone, key) {
  const make = { items: normaliseItem, badges: normaliseBadge, stations: normaliseStation, recipes: normaliseRecipe, quests: normaliseQuest, shops: normaliseShop, buffs: normaliseBuff }[key];
  const out = new Map();
  for (const raw of listOf(zone?.[key])) {
    const v = make(raw);
    if (v && !out.has(v.id) && out.size < REAL_LIMITS[key]) out.set(v.id, v);
  }
  return out;
}

/** PURE: every list a zone has. */
const listsOf = (zone) => Object.fromEntries(Object.values(REAL_KINDS).map((k) => [k, listed(zone, k)]));

export const normaliseJournal = (j) => ({ name: safeWords(j?.name, REAL_WORDS.bookName) || JOURNAL_NAME });

/** PURE: whether a zone has any of what is above. */
export const usesReal = (zone) => REAL_KEYS.some((k) => (Array.isArray(zone?.[k]) ? zone[k].length > 0 : isObj(zone?.[k])));

/** PURE: the things a map's creatures write out ({ id, name, pic }), which are held in the hands: Map id -> thing. */
export function inlineThings(streets) {
  const out = new Map();
  for (const s of streets || []) for (const c of s?.creatures || []) for (const { thing } of thingsOf(c)) { const t = normaliseThing(thing); if (t && !out.has(t.id)) out.set(t.id, t); }
  return out;
}

/**
 * PURE: what a map's visit needs to know. `zone`: { title, items, ..., streets: [{ tsid, bounds, creatures }] }
 * (the play bundle's). `keeps`: whether it has a journal and is remembered (REAL_KEYS); a map with none of those
 * plays and forgets as maps always did.
 */
export function mapPlan(zone = {}) {
  const lists = listsOf(zone);
  const people = (zone.streets || []).flatMap((s) => listOf(s?.creatures).filter(isObj).map((raw) => {
    const n = normaliseCreature(raw);
    const low = n.move?.kind === 'path' ? n.move.points.reduce((a, b) => (b[1] > a[1] ? b : a)) : [n.x, n.y];
    const at = n.layer === 'middleground' && s.bounds ? worldToScreen(s, low[0], low[1]) : { x: low[0], y: low[1] };
    return { key: `${s.tsid}/${n.id}`, tsid: s.tsid, n, x: at.x, y: at.y };
  })).filter((p) => !p.n.hidden);
  return { title: safeWords(zone.title, 48) || 'This map', keeps: usesReal(zone), ...lists, journal: normaliseJournal(zone.journal), things: inlineThings(zone.streets), streets: new Set((zone.streets || []).map((s) => s.tsid)), shrine: (zone.streets || []).some((s) => shrineOf(s)), people };
}

/** PURE: the lowest floor of a street under world x, or null. */
function groundUnder(street, x) {
  let y = null;
  for (const p of street?.platforms || []) {
    const [a, b] = p.x1 <= p.x2 ? [[p.x1, p.y1], [p.x2, p.y2]] : [[p.x2, p.y2], [p.x1, p.y1]];
    if (!(x >= a[0] && x <= b[0]) || a[0] === b[0]) continue;
    const at = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    if (y === null || at > y) y = at;
  }
  return y;
}

/** PURE: a street's shrine ({ giant, x, y? }), its foot in world px (on the ground, when no y is written), or null. */
export function shrineOf(street) {
  const s = street?.shrine;
  if (!isObj(s) || !GIANTS.includes(s.giant) || !Number.isFinite(s.x)) return null;
  const y = Number.isFinite(s.y) ? s.y : groundUnder(street, s.x);
  return y === null ? null : { giant: s.giant, x: s.x, y: Math.round(y) };
}

/** PURE: a street's row for the game's planner with its shrine in it (js/street-ecology.js), or the row as it was. */
export function withShrine(street, row = null) {
  const at = shrineOf(street);
  return at && street.bounds ? { ...(row || { counts: {}, exact: true, companions: false }), giantId: at.giant, shrineSpot: worldToScreen(street, at.x, at.y) } : row;
}

/** PURE: the class an item id is: the map's own, or the game's. */
export const classOf = (plan, id) => (plan?.items.has(id) ? itemClass(id) : id);

// —— The game's own definitions ——

/** Words inside the game's quest markup: nothing in them can close a tag or an attribute. */
const coded = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const spoken = (beats, last = true) => beats.map((b, i) => `${coded(b.says)}${b.answer && (last || i < beats.length - 1) ? `<split butt_txt="${coded(b.answer)}" />` : i < beats.length - 1 ? '<split butt_txt="Go on" />' : ''}`).join('');

/** PURE: the counter a quest's step n moves (features/map-real-feature.js passes it to engine.achievement). */
export const stepCounter = (id, n) => `gzn_${id}_${n}`;

/** PURE: a quest as the game's own quest catalog has one (js/quests.js, js/quest-offers.js). */
export function questDef(plan, q) {
  const r = q.rewards;
  const offer = q.offer.length ? q.offer : [{ says: q.about || q.title, answer: '' }];
  const [last] = offer.slice(-1);
  return {
    classTsid: questClass(q.id), title: q.title, desc: coded(q.about || offer[0].says),
    offer: spoken(offer, false), acceptLabel: last.answer || "Ok, I'll do it!", declineLabel: 'Not right now', completion: spoken(q.done.says),
    requirements: q.steps.map((s, i) => ({
      id: `${questClass(q.id)}_${i}`, type: 'counter', name: stepCounter(q.id, i), num: s.count?.n || 1, desc: coded(s.text),
      ...(['item', 'make', 'sell', 'donate'].includes(s.count?.kind) && s.count.what !== ANY && !(s.count.kind === 'make' && plan.recipes.has(s.count.what)) ? { classId: classOf(plan, s.count.what) } : {}),
    })),
    rewards: {
      ...(r.img ? { xp: r.img } : {}), ...(r.currants ? { currants: r.currants } : {}), ...(r.mood ? { mood: r.mood } : {}), ...(r.energy ? { energy: r.energy } : {}),
      ...(r.favor ? { favor: { 0: { ...r.favor } } } : {}),
      ...(r.items.length ? { items: Object.fromEntries(r.items.map((g, i) => [i, { class_tsid: classOf(plan, g.id), label: plan.items.get(g.id)?.name || (ITEM_NAMES[g.id] || g.id).split('|')[0], count: g.n }])) } : {}),
      ...(r.recipes.length ? { recipes: Object.fromEntries(r.recipes.filter((id) => plan.recipes.has(id)).map((id, i) => [i, { recipe_id: recipeKey(id), label: recipeName(plan, plan.recipes.get(id)) }])) } : {}),
    },
    prereqQuests: [], isJob: false, autoComplete: false, isRepeatable: q.repeat === 'day', isEmergency: false, isMultiplayer: false, hideQuestlog: false, familiarTurnin: false, silentComplete: false, showAlert: false,
    prerequisites: [], endNpcs: [], locations: [], instanced: false, needsStart: false, hasCanOffer: false, offerTriggers: [], solo: true, custom: true, ours: true, communityMap: true,
  };
}

/** PURE: a badge as the game's own achievement catalog has one. `icon` is its picture's address. */
export function badgeDef(plan, b, icon = '') {
  const { img, ...rest } = b.rewards;
  return { classTsid: badgeClass(b.id), name: b.name, desc: b.about, statusText: b.says, category: plan.title, conditions: [], rewards: { ...(img ? { xp: img } : {}), ...rest }, isSecret: false, communityMap: true, icon };
}

/** PURE: a buff as the game's own buff catalog has one (js/buffs.js): `mapTick` and `moves` are what this map's does. */
export function buffDefOf(b, icon = '') {
  return {
    classTsid: buffClass(b.id), name: b.name, desc: b.about, duration: b.secs, tickDuration: b.every, isOffline: false, isTimer: false, isDebuff: b.bad, itemClass: null, communityMap: true, iconUrl: icon,
    ...(b.every ? { mapTick: { energy: b.energy, mood: b.mood } } : {}), ...(b.speed !== 1 || b.jump !== 1 ? { moves: { speed: b.speed, jump: b.jump } } : {}),
  };
}

export const recipeName = (plan, r) => r?.name || plan.items.get(r?.gives.id)?.name || (ITEM_NAMES[r?.gives.id] || r?.id || '').split('|')[0];

/** PURE: a recipe as the game's own recipe catalog has one (js/making.js): no skill, no wear, no fuel. */
export function recipeDef(plan, r) {
  const io = (g) => ({ classTsid: classOf(plan, g.id), qty: g.n });
  return { id: recipeKey(r.id), name: recipeName(plan, r), tool: stationClass(r.at), energyCost: r.energy, xpReward: r.img, waitMs: Math.round(r.secs * 1000), inputs: r.takes.map(io), outputs: [io(r.gives)], skill: null, communityMap: true, source: 'a community map' };
}

/** What a store gives of what a thing is worth (js/vendor.js, inc_stores.js storeSell), and a shrine's favor (js/shrines.js). */
export const BUY_BACK = 0.66;
const FAVOR = 0.1;
export const nameOf = (plan, id) => plan.items.get(id)?.name || (ITEM_NAMES[id] || id).split('|')[0];
/** PURE: what an item is worth: its maker's cost, or the game's own. */
export const worthOf = (items, id) => (items.has(id) ? items.get(id).cost : Number(ITEM_BASE_COSTS[id]) || 0);

/** PURE: a shop as the game's own store window takes one (engine.openShop). */
export function shopProfile(plan, s) {
  return {
    key: shopKey(s.id), id: shopKey(s.id), label: s.name, color: 0x5f8a4e, desc: `Open for business on ${plan.title}.`, buyMultiplier: s.buys ? BUY_BACK : 0,
    offers: s.sells.map((g) => {
      const buyPrice = g.price || Math.max(1, worthOf(plan.items, g.id));
      return { classTsid: classOf(plan, g.id), label: nameOf(plan, g.id), buyPrice, sellPrice: Math.max(1, Math.floor(buyPrice * BUY_BACK)) };
    }),
  };
}

/**
 * PURE: where each item of a map comes from and what becomes of it, worked out from the map: Map id -> { id, from
 * [{ kind, ... }], uses [{ kind, ... }], sells (what a shop here pays, 0 when none buys it), favor (for ten, at a
 * shrine here), eat }. The journal's Makings page says it in words, and the maker's checks look for dead ends in it.
 * `people`: [{ n }] normalised creatures; `lists`: { items, recipes, shops, quests, stations } Maps; `shrine`: whether one stands here.
 */
export function loopOf({ people, items, recipes, shops, quests, shrine }) {
  const out = new Map();
  const at = (id) => out.get(id) || out.set(id, { id, from: [], uses: [], sells: 0, favor: 0, eat: false }).get(id);
  for (const id of items.keys()) at(id);
  for (const { n } of people) {
    if (!n.name) continue;
    for (const v of n.verbs) {
      for (const x of [v, ...aftersOf(v)]) for (const g of givesOf(x)) if (g.item) at(g.item).from.push({ kind: 'creature', who: n.name, verb: v.label });
      for (const m of v.maybe || []) at(m.id).from.push({ kind: 'creature', who: n.name, verb: v.label, maybe: true });
      for (const t of takesOf(v)) if (items.has(t.id) || isGameItem(t.id)) at(t.id).uses.push({ kind: 'creature', who: n.name, verb: v.label });
    }
    for (const h of n.hearts?.at || []) for (const g of givesOf(h)) if (g.item) at(g.item).from.push({ kind: 'hearts', who: n.name, n: h.n });
  }
  for (const r of recipes.values()) {
    at(r.gives.id).from.push({ kind: 'recipe', id: r.id });
    for (const t of r.takes) at(t.id).uses.push({ kind: 'recipe', id: r.id });
  }
  for (const q of quests.values()) for (const g of q.rewards.items) at(g.id).from.push({ kind: 'quest', title: q.title });
  for (const s of shops.values()) for (const g of s.sells) at(g.id).from.push({ kind: 'shop', name: s.name, price: g.price || Math.max(1, worthOf(items, g.id)) });
  const buys = [...shops.values()].some((s) => s.buys);
  for (const row of out.values()) {
    const kept = items.get(row.id)?.keep;
    const worth = worthOf(items, row.id);
    if (buys && !kept) row.sells = Math.round(worth * BUY_BACK);
    if (shrine && !kept) row.favor = Math.round(worth * 10 * FAVOR);
    row.eat = Boolean(items.get(row.id)?.eat);
  }
  return out;
}

// —— What comes and goes, and roads that open ——

/** PURE: the pictures a zone's own items, badges, stations and buffs draw, as written (the art checks and the pack tools read this). */
export const realSprites = (zone) => ['items', 'badges', 'stations', 'buffs'].flatMap((k) => listOf(zone?.[k])).map((x) => x?.pic?.sprite).filter((s) => typeof s === 'string' && s);

/** PURE: every place on a zone's streets that has a `when`: [{ street, id, what, when }]. */
export function whensOf(streets) {
  const out = [];
  for (const { key, street: s } of streets || []) {
    for (const g of s?.gadgets || []) for (const when of [g?.when, g?.runs]) if (when) out.push({ street: key, id: g.id, what: `Gadget ${g.id}`, when });
    for (const e of s?.emitters || []) if (e?.when) out.push({ street: key, id: e.id, what: `Effect ${e.id}`, when: e.when });
    for (const p of s?.signposts || []) (p.connects || []).forEach((c, i) => { if (c?.when) out.push({ street: key, id: `${p.id}/${i}`, what: `Signpost ${p.id}'s arm to ${c.label || c.tsid}`, when: c.when }); });
  }
  return out;
}

/**
 * PURE: why the arm to `tsid` is shut, or null when it is open. The arm is the nearest post's (to `at`, world px)
 * that leads there: another post may lead there too, over the bridge you have not built. `all` is the visit's.
 */
export function closedArm(street, tsid, all, at = null) {
  const posts = [...(street?.signposts || []), ...(street?.ways || [])].map((p) => ({ p, arms: (p.connects || []).filter((c) => !c.hidden && c.tsid === tsid) })).filter((x) => x.arms.length);
  const far = ({ p }) => (at ? Math.hypot(p.x - at.x, p.y - at.y) : 0);
  const near = posts.length ? posts.reduce((a, b) => (far(b) < far(a) ? b : a)) : null;
  if (!near || near.arms.some((c) => !c.when || all('', normaliseWhen(c.when)))) return null;
  return (typeof near.arms[0].why === 'string' ? near.arms[0].why.trim().slice(0, REAL_WORDS.why) : '') || 'Not that way, not yet.';
}

// —— The maker's checks ——

/** PURE: the road a verb `goes`: the first arm of that post that is open now ({ arm }), or why there is none ({ why }). */
export function wayFrom(street, id, all) {
  const post = [...listOf(street?.signposts), ...listOf(street?.ways)].find((p) => p?.id === id);
  const arms = (post?.connects || []).filter((c) => c?.tsid && !c.hidden);
  const arm = arms.find((c) => !c.when || all('', normaliseWhen(c.when)));
  if (arm) return { arm };
  return { why: (typeof arms[0]?.why === 'string' ? arms[0].why.trim().slice(0, REAL_WORDS.why) : '') || 'Not that way, not yet.' };
}

/** PURE: what a map can ever have, for the checks: { things (inline), flags (map: ones), quests, recipes, badges, items (Sets), real(id), badge(id), gives(id) }. */
export function mapCan(zone, { gameBadge = null } = {}) {
  const lists = listsOf(zone);
  const people = listOf(zone?.streets).flatMap((r) => listOf(r?.street?.creatures).filter(isObj).map(normaliseCreature)).filter((n) => !n.hidden);
  const things = new Set(people.filter((n) => n.name).flatMap((n) => n.verbs.flatMap((v) => [v, ...aftersOf(v)].flatMap(givesOf))).filter((g) => g.thing).map((g) => g.thing.id));
  const mapFlags = new Set();
  const sets = [...people.flatMap((n) => [...n.verbs.flatMap((v) => [v, ...aftersOf(v)].flatMap((x) => x.sets || [])), ...(n.near?.sets || []), ...(n.swoop?.sets || []), ...(n.swoop?.foiled?.breaks?.sets || []), ...Object.values(n.long?.ways || {}).flatMap((w) => w.sets), ...(n.hearts?.at || []).flatMap((h) => h.sets)]), ...[...lists.quests.values()].flatMap((q) => q.done.sets)];
  for (const s of sets) if (s.startsWith('map:')) mapFlags.add(s.slice(4));
  const got = new Set([...people.filter((n) => n.name).flatMap((n) => itemRefsOf(n).filter((x) => x.how === 'gives').map((x) => x.id)), ...[...lists.recipes.values()].map((r) => r.gives.id), ...[...lists.quests.values()].flatMap((q) => q.rewards.items.map((g) => g.id)), ...[...lists.shops.values()].flatMap((s) => s.sells.map((g) => g.id))]);
  return {
    ...Object.fromEntries(Object.entries(lists).map(([k, m]) => [k, new Set(m.keys())])), things, got, flags: mapFlags, people, lists,
    real: (id) => lists.items.has(id) || isGameItem(id),
    /** Whether a visitor can ever have it: the map gives it, or it is out in the game's own world. */
    gives: (id) => things.has(id) || got.has(id) || (!lists.items.has(id) && isGameItem(id)),
    /** The buffs something on the map puts on you. */
    worn: new Set(people.flatMap((n) => n.verbs.flatMap((v) => v.buffs || [])).filter((b) => b[0] !== '-')),
    badge: (id) => lists.badges.has(id) || !gameBadge || gameBadge(id),
  };
}

/** PURE: the first of `conds` a map can never meet, as { cond, words }, or null. */
export function neverHolds(conds, can) {
  for (const c of conds || []) {
    if (c[0] === '!') continue;
    const [kind, id] = c.split(':');
    if (kind === 'map' && !can.flags.has(id)) return { cond: c, words: `needs "${c}", which nothing on this map sets` };
    if (kind === 'has' && !can.gives(id)) return { cond: c, words: `waits for you to have "${id}", which nothing on this map gives` };
    if (kind === 'quest' && !can.quests.has(id)) return { cond: c, words: `waits for the quest "${id}", which this map does not have` };
    if (kind === 'badge' && !can.badge(id)) return { cond: c, words: `waits for the badge "${id}", which there is not` };
    if (kind === 'buff' && !(can.buffs.has(id) && can.worn.has(id))) return { cond: c, words: `waits for the buff "${id}", which ${can.buffs.has(id) ? 'nothing on this map gives' : 'this map does not have'}` };
    if (kind === 'knows' && !can.recipes.has(id)) return { cond: c, words: `waits for the recipe "${id}", which this map does not have` };
  }
  return null;
}

/** The least and the most a recipe's result may be worth beside what goes in before the maker is told. */
export const WORTH = Object.freeze([1, 2.5]);

/** What an item's way through the map comes to: dead ends, and prices that make no sense (realProblems' QST-007 and 008). */
function economy(zone, can, say) {
  const { lists } = can;
  // A wage with no end to it: paid again and again, for nothing brought.
  for (const n of can.people) for (const v of n.verbs) if (v.currants && !v.every && !v.once && !takesOf(v).length) say('QST-008', null, `creature/${n.name}`, `This prints money: ${n.name} pays ${v.currants} currants for "${v.label}" as often as anybody likes.`, 'Say how often it can be done, or let it take something.');
  if (!lists.items.size && !lists.recipes.size && !lists.shops.size) return;
  const loop = loopOf({ people: can.people.map((n) => ({ n })), ...lists, shrine: listOf(zone?.streets).some((r) => shrineOf(r?.street)) });
  const worth = (id) => worthOf(lists.items, id);
  const name = (id, n = 2) => (n > 1 && lists.items.get(id)?.plural) || nameOf(lists, id);
  const conds = [...can.people.flatMap((n) => [...(n.when || []), ...n.verbs.flatMap((v) => v.needs || []), ...(n.moods || []).flatMap((m) => m.when)]), ...whensOf(zone?.streets).flatMap((w) => normaliseWhen(w.when)), ...[...lists.quests.values()].flatMap((q) => [...q.start, ...q.steps.flatMap((s) => s.when)])];
  const asked = new Set([...conds.filter((c) => /^!?has:/.test(c)).map((c) => c.split(':')[1]), ...[...lists.quests.values()].flatMap((q) => q.steps.map((s) => (['item', 'sell', 'donate'].includes(s.count?.kind) ? s.count.what : ''))), ...can.people.flatMap((n) => n.verbs.flatMap((v) => takesOf(v).map((t) => t.id)))]);
  for (const [id, i] of lists.items) {
    const row = loop.get(id);
    if (!row.from.length) say('QST-007', null, `item/${id}`, `Nobody gives ${name(id)}: nothing on this map hands them over, makes them or sells them.`, 'Let a creature, a recipe, a quest or a shop give it.');
    if (!i.keep && !row.uses.length && !row.eat && !row.sells && !row.favor && !asked.has(id)) say('QST-007', null, `item/${id}`, `Nobody wants ${name(id)}: nothing uses them and they can't be sold.`, i.cost ? 'Make something from it, or give the map a shop that buys or a shrine.' : 'Say what it is worth, or make something from it.');
  }
  // Bags start empty on a map with items of its own, so what it asks for has to be here (or come from the game's animals and trees).
  const living = listOf(zone?.streets).some((r) => Object.values(r?.population?.counts || {}).some((n) => Number(n) > 0));
  if (lists.items.size && !living) {
    for (const [id, row] of loop) {
      const use = row.uses[0];
      if (lists.items.has(id) || row.from.length || !use) continue;
      say('QST-007', null, use.kind === 'recipe' ? `recipe/${use.id}` : `item/${id}`, `Nothing on this map gives ${name(id)}, and ${use.kind === 'recipe' ? 'a recipe' : use.who} asks for it. Visitors start with empty bags here.`, 'Let a creature, a quest or a shop give it.');
    }
  }
  const sum = (list, of) => list.reduce((n, g) => n + of(g.id) * g.n, 0);
  const price = (id) => Math.min(Infinity, ...[...lists.shops.values()].flatMap((s) => s.sells.filter((g) => g.id === id).map((g) => g.price || Math.max(1, worth(id)))));
  const buys = [...lists.shops.values()].some((s) => s.buys);
  const pays = (id) => (buys && !lists.items.get(id)?.keep ? Math.round(worth(id) * BUY_BACK) : 0);
  for (const [id, r] of lists.recipes) {
    const [into, made] = [sum(r.takes, worth), worth(r.gives.id) * r.gives.n];
    const row = loop.get(r.gives.id);
    if (into > 0 && made < into * WORTH[0] && (made > 0 || !(row.uses.length || row.eat || lists.items.get(r.gives.id)?.keep))) say('QST-008', null, `recipe/${id}`, `Making ${name(r.gives.id)} loses: it is worth ${made} and what goes in is worth ${into}.`, `Make it worth about ${Math.round(into * 1.4)}.`);
    if (into > 0 && made > into * WORTH[1]) say('QST-008', null, `recipe/${id}`, `${name(r.gives.id)}: worth ${made}, and what goes in is worth only ${into}.`, `Make it worth about ${Math.round(into * 1.4)}, or ask for more.`);
    const cost = sum(r.takes, price);
    if (pays(r.gives.id) * r.gives.n > cost) say('QST-008', null, `recipe/${id}`, `This prints money: everything for ${name(r.gives.id)} can be bought here for ${cost}, and what it makes sells for ${pays(r.gives.id) * r.gives.n}.`, 'Raise the prices, or let one of the things be found only.');
  }
  for (const s of lists.shops.values()) for (const g of s.sells) if (pays(g.id) > (g.price || Math.max(1, worth(g.id)))) say('QST-008', null, `shop/${s.id}`, `This prints money: ${s.name} sells ${name(g.id)} for ${g.price} and a shop here pays ${pays(g.id)}.`, 'Raise the price.');
}

/**
 * PURE: what cannot work in a map's own items, badges, recipes, quests and `when`s: [{ code, street, id, words, fix }].
 * QST-001 a quest nobody can start or finish, QST-002 something nobody will ever see (or a road that never opens),
 * QST-003 a name that leads nowhere, QST-004 two of an id, QST-006 something made and never used, QST-007 an item
 * that comes from nowhere or goes nowhere, QST-008 a price that makes no sense (Tiny Speck's own recipes make
 * things worth about 1.3 to 1.6 times what goes in).
 */
export function realProblems(zone, opts = {}) {
  const whens = whensOf(zone?.streets);
  const can = mapCan(zone, opts);
  const { lists } = can;
  const out = [];
  const say = (code, street, id, words, fix) => { if (!out.some((o) => o.words === words)) out.push({ code, street, id, words, fix }); };
  for (const key of Object.values(REAL_KINDS)) {
    const seen = new Set();
    for (const raw of listOf(zone?.[key])) {
      if (raw?.id && seen.has(raw.id)) say('QST-004', null, `${key}/${raw.id}`, `Two ${key} are both called "${raw.id}", so only the first is used.`, 'Give one of them another id.');
      seen.add(raw?.id);
    }
  }
  const lost = (id, where, at, street = null) => { if (!can.real(id) && !can.things.has(id)) say('QST-003', street, at, `${where} names the item "${id}", which is neither this map's own nor one of the game's.`, 'Pick it from the list, or add it to the map\'s items.'); };
  for (const [id, r] of lists.recipes) {
    const what = `The recipe "${id}"`;
    if (!lists.stations.has(r.at)) say('QST-003', null, `recipe/${id}`, `${what} is made at "${r.at}", which this map does not have.`, 'Add the station, or pick another.');
    for (const g of [...r.takes, r.gives]) lost(g.id, what, `recipe/${id}`);
    for (const g of r.takes) if (can.real(g.id) && !can.gives(g.id)) say('QST-001', null, `recipe/${id}`, `${what} takes "${g.id}", which nothing on this map gives.`, 'Let something give it.');
  }
  const taught = new Set();
  const offered = new Set();
  const madeAt = new Set();
  for (const row of listOf(zone?.streets)) {
    for (const raw of listOf(row?.street?.creatures).filter(isObj)) {
      const n = normaliseCreature(raw);
      const who = n.name || n.id;
      for (const { id } of itemRefsOf(n)) if (!can.things.has(id)) lost(id, who, n.id, row.key);
      for (const v of n.verbs) {
        const names = (id, set, word) => { if (id && !set.has(id)) say('QST-003', row.key, n.id, `${who}: "${v.label}" names the ${word} "${id}", which this map does not have.`, `Check the spelling, or add the ${word}.`); };
        names(v.offers, lists.quests, 'quest');
        names(v.make, lists.stations, 'station');
        names(v.shop, lists.shops, 'shop');
        for (const b of v.buffs || []) names(b.replace(/^-/, ''), lists.buffs, 'buff');
        for (const t of v.teaches || []) { names(t, lists.recipes, 'recipe'); taught.add(t); }
        if (v.offers) offered.add(v.offers);
        if (v.make) madeAt.add(v.make);
      }
      for (const h of n.hearts?.at || []) for (const t of h.teaches) taught.add(t);
    }
  }
  for (const q of lists.quests.values()) {
    const who = `The quest "${q.title}"`;
    const at = `quest/${q.id}`;
    const start = neverHolds(q.start, can);
    if (start) say('QST-001', null, at, `${who} never starts: it ${start.words}.`, 'Set it somewhere, or take the condition away.');
    if (!q.start.length && !offered.has(q.id)) say('QST-001', null, at, `${who} is offered by nobody, and nothing makes it start.`, 'Let a creature offer it, or say when it starts.');
    q.steps.forEach((s, i) => {
      const step = `${who}, step ${i + 1},`;
      const bad = neverHolds(s.when, can);
      if (bad) say('QST-001', null, at, `${step} can't be done: it ${bad.words}.`, 'Set it somewhere, or change the step.');
      else if (s.when.includes(`quest:${q.id}:done`)) say('QST-001', null, at, `${step} waits for its own quest to be finished.`, 'Wait for something else.');
      if (!s.when.length && !s.count) say('QST-001', null, at, `${step} asks for nothing, so it is done at once.`, 'Say when it is done.');
      const c = s.count;
      if (c?.kind === 'sell' || c?.kind === 'donate') { if (c.what !== ANY) lost(c.what, who, at); }
      if (c?.kind === 'item') { lost(c.what, who, at); if (can.real(c.what) && !can.gives(c.what)) say('QST-001', null, at, `${step} can't be done: nothing on this map gives "${c.what}".`, 'Let something give it.'); }
      if (c?.kind === 'make' && !lists.recipes.has(c.what)) lost(c.what, who, at);
      if (c?.kind === 'flag' && !can.flags.has(c.what)) say('QST-001', null, at, `${step} can't be done: nothing on this map sets "map:${c.what}".`, 'Set it on a verb.');
    });
    for (const g of q.rewards.items) lost(g.id, who, at);
    if (q.rewards.badge && !lists.badges.has(q.rewards.badge)) say('QST-003', null, at, `${who} gives the badge "${q.rewards.badge}", which this map does not have.`, 'Add the badge.');
    for (const t of q.rewards.recipes) { taught.add(t); if (!lists.recipes.has(t)) say('QST-003', null, at, `${who} teaches the recipe "${t}", which this map does not have.`, 'Add the recipe.'); }
  }
  for (const [id, r] of lists.recipes) if (r.secret && !taught.has(id)) say('QST-001', null, `recipe/${id}`, `The recipe "${id}" is a secret nobody ever tells.`, 'Let a verb, a heart or a quest teach it.');
  for (const id of lists.stations.keys()) if (!madeAt.has(id)) say('QST-006', null, `station/${id}`, `Nothing on the map opens the station "${id}".`, 'Give something a verb that makes things there.');
  for (const id of lists.badges.keys()) if (![...lists.quests.values()].some((q) => q.rewards.badge === id)) say('QST-006', null, `badge/${id}`, `No quest gives the badge "${id}".`, 'Make it a quest\'s reward.');
  for (const [id, b] of lists.buffs) if (!can.worn.has(id)) say('QST-006', null, `buff/${id}`, `Nothing on the map gives the buff "${b.name}".`, 'Let a verb give it.');
  economy(zone, can, say);
  for (const w of whens) {
    const bad = neverHolds(normaliseWhen(w.when), can);
    if (bad) say('QST-002', w.street, w.id, `${w.what} ${bad.words}, so ${w.id.includes('/') ? 'it never opens' : 'nobody ever sees it'}.`, 'Set it somewhere, or take the condition away.');
  }
  return out;
}
