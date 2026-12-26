/**
 * A community map's own items, badges, stations, recipes and quests (js/map-real.js) in the game's own systems,
 * while the map plays:
 *
 * - Its items are real items (js/inventory.js): in the pack and its bags, on the ground, eaten, made into things.
 *   What a creature hands over goes in as a harvest does, and flies there.
 * - Its quests are in the quest catalog: offered on the real card, listed in the log (Q), pinned, turned in and paid
 *   by features/quest-offers-feature.js. Their steps are counters this feature moves (stepCounter) through
 *   engine.achievement, from what the pack holds, what is made, the game's own events and the map's flags.
 * - Its badges are in the badge catalog, granted by engine.grantAchievement; its recipes in the recipe catalog, made
 *   in the real Make window at a station of the map's.
 * - Its buffs are in the buff catalog, put on and taken off by engine.applyBuff and removeBuff, on the game's own tray.
 * - Its shops are store profiles (js/vendor.js) in the game's own store window; a shrine it stands is the game's own
 *   (js/street-ecology.js). What is sold and donated there is counted for its quests.
 * - The creatures' routines (js/map-routines.js) reach all of it, and the skills, the level and the game day,
 *   through `world`, below.
 *
 * A map play is a practice copy (js/practice-mode.js) and solo: nothing here is the player's own, nothing is sent
 * anywhere, and what js/map-memory.js keeps is put back into the next copy of the same map only.
 *
 * Canvas data: mapPack (id:n of the map's items carried), mapQuests (id:done/steps, id:done or id:later), mapBadges,
 * mapBuffs (ids).
 */
import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { ownGroundRows, ownGroundState } from '../ground-stacks.js?v=22792362';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemName, registerItemUse, removeItem, setItemIcon } from '../inventory.js?v=f2b875a0';
import { getAchievementCatalog, getBuffCatalog, getQuestCatalog, isContentReady } from '../content-catalogs.js?v=5d9c47c8';
import { RECIPE_CATALOG, TOOL_CATALOG } from '../making.js?v=e007760f';
import { assignQuest } from '../quests.js?v=146eb86c';
import { acceptOffer, declineOffer, ensureQuestOfferState, questOfferCard } from '../quest-offers.js?v=f0cbc36a';
import { acceptCard } from './quest-offers-feature.js?v=9e736f9f';
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1';
import { withQuestMarkup } from '../quest-text.js?v=3e50b508';
import { daylightState, getGameDayKey, msUntilNewDay } from '../game-day.js?v=7985047b';
import { loseEnergy, shiftMetabolic } from '../metabolics.js?v=48f784bf';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { dropInventoryStack } from '../world-items.js?v=e3349f87';
import { holdTexture, isLoaded, onLoaded, releaseTexture } from '../textures.js?v=fd83a729';
import { badgeClass, badgeDef, buffClass, buffDefOf, classOf, isGameItem, itemClass, ownId, questClass, questDef, recipeDef, loopOf, recipeKey, recipeName, safeWords, shopProfile, stationClass, stepCounter, ANY, GIANTS, REAL_WORDS } from '../map-real.js?v=0d10ba6f';
import { setVisitWorld, visitNow } from '../map-memory.js?v=7f66c4d5';
import { levelInfoForXp } from '../progression.js?v=03407362';
import { mapVisit } from '../map-visit.js?v=011767af';
import { mapStory } from '../community-map.js?v=d452f4a4';
import { wornOutfit } from '../map-wardrobe.js?v=4aa67ecf';
import { peckCost } from '../map-swoop.js?v=ef22f8d8';

export const MAP_REAL_FEATURE_ID = 'map-real';
const DECOS = 'assets/decos/groddle/';
/** An own item with no picture yet: a small parcel. */
export const PLAIN_ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M8 16h32v24H8z" fill="#c79a63"/><path d="M8 16h32v7H8z" fill="#a97c48"/><path d="M21 16h6v24h-6z" fill="#e3c08d"/></svg>')}`;
/** The longest side of an icon cut from a maker's picture, px. */
const ICON_MAX = 160;
const LOOK_MS = 250;
/** What a visit gains or spends that is remembered: these of the character's, and favor by Giant. */
const PURSE = Object.freeze(['currants', 'imagination', 'xp']);
/** The most of any of it a kept visit may bring back. */
const MOST = 1_000_000;
/** The purse as the copy began, so only what this map changed is kept (someone may visit as their own character). */
let began = null;

let engineRef = null;
let installed = null;
/** What this visit holds of the game's own systems beside the visit itself. */
let real = null;
let nextLook = 0;
/**
 * What a kept visit carried ({ pack, given }), until the game has started and its pack is laid out: put in before
 * that, it would all be tucked away inside the starting bags (features/bags-feature.js).
 */
let unpacked = null;
let lastData = '';
/** Told of a quest finished: { wear } for the wardrobe (features/map-creatures-feature.js). */
let onDone = null;

const fresh = () => ({
  /** Real items (the game's classes) this map has handed over: class -> how many. */
  given: new Map(),
  /** Secret recipes learnt, by id. */
  known: new Set(),
  /** Items (ids) you have ever had on you here, for the Makings. */
  seen: new Set(),
  /** Badge id -> when. */
  badges: new Map(),
  /** Quest id -> { from (the run's startedAt), n: [tally a step] }. */
  tally: new Map(),
  /** Quest id -> the doneAt already paid out, and the one it last asked by itself after. */
  paid: new Map(),
  popped: new Map(),
});
const planNow = () => mapStory()?.plan || null;
const state = () => (real ||= fresh());
const cls = (id) => classOf(planNow(), id);
const quests = () => engineRef?.questState || null;
const doneAt = (id) => Number(quests()?.doneAt?.[questClass(id)]) || 0;

/** The game, as a visit's routines see it (js/map-routines.js plainWorld). */
export const world = {
  real: (id) => Boolean(planNow()?.items.has(id)) || isGameItem(id),
  name: (id) => itemName(cls(id)),
  count: (id) => (engineRef ? countItem(engineRef.inv, cls(id)) : 0),
  give(id, n) {
    if (!engineRef) return;
    addItem(engineRef.inv, cls(id), n);
    noteGiven(cls(id), n);
  },
  take: (id, n) => { if (engineRef) removeItem(engineRef.inv, cls(id), n); },
  energy: () => Number(engineRef?.pc?.energy) || 0,
  quest(id) {
    if (doneAt(id) || quests()?.completed?.includes(questClass(id))) return 'done';
    return quests()?.active?.[questClass(id)] ? 'active' : 'none';
  },
  doing: (id) => Boolean(quests()?.active?.[questClass(id)]),
  canTake(id, now = Date.now()) {
    const q = planNow()?.quests.get(id);
    if (!q || !quests() || quests().active?.[questClass(id)]) return false;
    const last = doneAt(id);
    if (last && !(q.repeat && getGameDayKey(last) !== getGameDayKey(now))) return false;
    return Boolean(visitNow()?.all('', q.start));
  },
  badge: (id) => Boolean(engineRef?.unlockedAchievements.includes(planNow()?.badges.has(id) ? badgeClass(id) : id)),
  skill: (id) => Boolean(engineRef?.learnedSkills.includes(id)),
  level: () => Number(engineRef?.pc?.level) || 1,
  knows: (id) => { const r = planNow()?.recipes.get(id); return Boolean(r) && (!r.secret || state().known.has(id)); },
  wearing: (id) => wornOutfit()?.id === id,
  buff: (id) => Boolean(planNow()?.buffs.has(id) && engineRef?.hasBuff?.(buffClass(id))),
  /** On afresh each time, its whole time again; off without a word. */
  putBuff(id, on) {
    if (!engineRef || !planNow()?.buffs.has(id)) return;
    const had = engineRef.hasBuff(buffClass(id));
    if (had) engineRef.removeBuff(buffClass(id));
    if (on) engineRef.applyBuff(buffClass(id), { quiet: had });
  },
  night: () => daylightState().phase === 'night',
  holiday: (id) => engineRef?.query?.('seasonOn', id, engineRef) === true,
  day: (now) => getGameDayKey(now),
  untilDay: (now) => msUntilNewDay(now),
  random: Math.random,
};

function noteGiven(c, n) {
  if (!ownId(c, 'i')) state().given.set(c, (state().given.get(c) || 0) + n);
}

// —— Into the game's catalogs ——

/** A crop of a picture as an address an <img> and the renderer both take, or ''. */
function cropUrl(tex, pic) {
  try {
    const res = tex?.source?.resource;
    if (!res) return '';
    const k = (Number(res.naturalWidth || res.width) || tex.source.width) / tex.source.width;
    const [x, y, w, h] = pic.frame || [0, 0, tex.width, tex.height];
    const s = Math.min(k, ICON_MAX / Math.max(w, h));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * s));
    out.height = Math.max(1, Math.round(h * s));
    out.getContext('2d', { willReadFrequently: true }).drawImage(res, x * k, y * k, w * k, h * k, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  } catch {
    return '';
  }
}

/** Cut the picture out once its file is here, and hand its address to `use`. */
function icon(pic, use) {
  if (!pic || typeof document === 'undefined') return;
  const whole = holdTexture(`${DECOS}${pic.sprite}.png`);
  const cut = () => {
    const url = cropUrl(whole, pic);
    releaseTexture(whole);
    if (!url) return;
    use(url);
    engineRef?.refreshPack?.();
    engineRef?.redrawDroppedStacks?.();
  };
  if (isLoaded(whole)) cut(); else onLoaded(whole.source, cut);
}

/** The map's own things in the game's catalogs. Asked again each look: the recipes' file may land late, and a secret one waits. */
function install(plan) {
  for (const r of plan.recipes.values()) {
    if (world.knows(r.id) && plan.stations.has(r.at) && !RECIPE_CATALOG[recipeKey(r.id)]) RECIPE_CATALOG[recipeKey(r.id)] = recipeDef(plan, r);
  }
  if (installed === plan || !isContentReady()) return;
  installed = plan;
  for (const i of plan.items.values()) {
    const c = itemClass(i.id);
    ensureItem(c, { label: i.name, namePlural: i.plural || undefined, desc: i.about || `Something from ${plan.title}.`, icon: PLAIN_ICON, baseCost: i.cost, stackMax: i.stack, sellable: !i.keep, donatable: !i.keep, tags: i.keep ? ['no_drop'] : [] });
    setItemIcon(c, ITEM_CATALOG[c].icon);
    if (i.eat) registerItemUse(c, { kind: i.eat.verb === 'Drink' ? 'drink' : 'food', verb: i.eat.verb, energy: i.eat.energy, mood: i.eat.mood, xp: i.eat.img, ...(i.eat.says ? { message: i.eat.says } : {}) }, { label: i.name });
    icon(i.pic, (url) => setItemIcon(c, url));
  }
  const badges = getAchievementCatalog();
  for (const b of plan.badges.values()) {
    badges[badgeClass(b.id)] = badgeDef(plan, b, PLAIN_ICON);
    icon(b.pic, (url) => { badges[badgeClass(b.id)].icon = url; });
  }
  for (const s of plan.stations.values()) {
    const c = stationClass(s.id);
    TOOL_CATALOG[c] = { classTsid: c, label: s.name, desc: `Something to make things at, on ${plan.title}.`, icon: PLAIN_ICON, isTool: true };
    setItemIcon(c, PLAIN_ICON);
    icon(s.pic, (url) => { TOOL_CATALOG[c].icon = url; setItemIcon(c, url); });
  }
  const buffs = getBuffCatalog();
  for (const b of plan.buffs.values()) {
    const def = buffDefOf(b);
    buffs[buffClass(b.id)] = def;
    icon(b.pic, (url) => { def.iconUrl = url; engineRef?.updateHud?.(); });
  }
  const catalog = getQuestCatalog();
  for (const q of plan.quests.values()) catalog[questClass(q.id)] = questDef(plan, q);
}

// —— Quests ——

/** Those a creature offers; the rest ask by themselves once their start holds. */
const offered = (plan) => new Set(plan.people.flatMap((p) => p.n.verbs.map((v) => v.offers)).filter(Boolean));

/** The giver's own picture where the Magic Rock's stands on the card. */
function showGiver(canvas) {
  const modal = document.getElementById('quest-dialogue');
  modal?.querySelector('.map-giver')?.remove();
  const rock = canvas ? modal?.querySelector('.fam-rock') : null;
  const art = modal?.querySelector('.fam-rock-art');
  if (art) art.style.visibility = rock ? 'hidden' : '';
  if (!rock) return;
  canvas.className = 'map-giver';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:2';
  rock.append(canvas);
}
let giverUp = false;

/** Open a quest's real offer card. `by`: who asks; `picture`: a canvas of them. False when it cannot be shown now. */
export function offerMapQuest(id, { by = '', picture = null, urgent = false } = {}) {
  const engine = engineRef;
  const plan = planNow();
  const q = plan?.quests.get(id);
  if (!engine || !q || engine.questDialogueOpen?.() || !world.canTake(id)) return false;
  const card = questOfferCard(questClass(id));
  if (!card) return false;
  engine.playSound?.('QUEST_OFFER', { volume: 0.55 });
  engine.offerQuestDialogue({
    title: card.title,
    kicker: q.from || safeWords(by, REAL_WORDS.questFrom) || 'Magic Rock',
    beats: withQuestMarkup(card.beats, card.def.offer),
    acceptLabel: card.acceptLabel,
    declineLabel: card.declineLabel,
    urgent,
    onAccept: () => {
      acceptCard(engine, questClass(id), card.def);
      nextLook = 0;
    },
    onDecline: () => putOff(id),
  });
  if (picture) { showGiver(picture); giverUp = true; }
  return true;
}

/** "Not right now": in the log's Offered tab, to take from there or from whoever asked. */
function putOff(id) {
  declineOffer(quests(), questClass(id), Date.now());
  engineRef.save?.();
  engineRef.updateHud?.();
}

/** A step moved by something that happened (made, an event, a flag put up): `match(count)` answers how much. */
function count(match) {
  const plan = planNow();
  const qs = quests();
  if (!plan?.quests.size || !qs) return;
  for (const q of plan.quests.values()) {
    const run = qs.active?.[questClass(q.id)];
    if (!run) continue;
    const t = tallyOf(q, run);
    q.steps.forEach((s, i) => { const n = s.count ? match(s.count) : 0; if (n > 0) { t.n[i] += n; nextLook = 0; } });
  }
}

/** A run's own tally: begun again with each run. */
function tallyOf(q, run) {
  let t = state().tally.get(q.id);
  if (!t || t.from !== run.startedAt) {
    t = { from: run.startedAt, n: q.steps.map((_, i) => Number(run.progress?.[stepCounter(q.id, i)]) || 0) };
    state().tally.set(q.id, t);
  }
  return t;
}

/** Every step of every quest under way, brought up to how things stand; what finished is paid what the log does not pay. */
function followQuests(engine, plan) {
  const visit = visitNow();
  const qs = quests();
  for (const q of plan.quests.values()) {
    const c = questClass(q.id);
    for (let i = 0; i < q.steps.length; i += 1) {
      const run = qs.active?.[c];
      if (!run) break;
      const s = q.steps[i];
      const name = stepCounter(q.id, i);
      const max = s.count?.n || 1;
      const now = Number(run.progress?.[name]) || 0;
      if (now >= max) continue;
      const t = tallyOf(q, run);
      const holds = visit.all('', s.when);
      if (s.count?.kind === 'item') t.n[i] = Math.max(t.n[i], visit.count(s.count.what));
      // The last of it waits for the step's `when`.
      const goal = Math.min(holds ? max : max - 1, s.count ? t.n[i] : 1);
      if (goal <= now) continue;
      const left = q.steps.length > 1 && q.steps.some((x, j) => j !== i && (Number(run.progress?.[stepCounter(q.id, j)]) || 0) < (x.count?.n || 1));
      engine.achievement(name, goal - now);
      if (goal >= max && left) {
        engine.playSound?.('COMPLETE_QUEST_REQUIREMENT', { volume: 0.5 });
        engine.toast?.(`Done: ${s.text}`, 3600);
      }
    }
    settle(engine, plan, q);
  }
}

/** What finishing brings that is the map's to do: flags, an outfit, a badge, recipes. Once for each time it is finished. */
function settle(engine, plan, q) {
  const at = doneAt(q.id);
  if (!at || state().paid.get(q.id) === at) return;
  state().paid.set(q.id, at);
  visitNow().set(q.done.sets);
  for (const g of q.rewards.items) noteGiven(classOf(plan, g.id), g.n);
  teach(q.rewards.recipes);
  if (q.rewards.badge) grantBadge(q.rewards.badge);
  onDone?.(q);
}

function grantBadge(id) {
  if (!planNow()?.badges.has(id) || !engineRef.grantAchievement(badgeClass(id))) return;
  state().badges.set(id, Date.now());
}

/** Learn recipes; those not known before are said. */
export function teach(ids) {
  const plan = planNow();
  for (const id of ids || []) {
    const r = plan?.recipes.get(id);
    if (!r || world.knows(id)) continue;
    state().known.add(id);
    install(plan);
    engineRef.toast?.(`You know how to make ${recipeName(plan, r)} now.`, 5000);
    engineRef.pushActivity?.(`New recipe: ${recipeName(plan, r)} (${plan.stations.get(r.at)?.name || 'somewhere on this map'})`);
    engineRef.playSound?.('SKILL_ACHIEVED', { volume: 0.5 });
  }
}

/** A quest with a `start` and nobody to offer it asks by itself, once, as an emergency does. */
function askThemselves(engine, plan) {
  if (engine.busy() || engine.streetCardUp?.() || engine.questDialogueOpen?.() || engine.screenFxScreenUp?.()) return;
  const others = offered(plan);
  for (const q of plan.quests.values()) {
    if (!q.start.length || others.has(q.id) || state().popped.get(q.id) === doneAt(q.id) || !world.canTake(q.id)) continue;
    state().popped.set(q.id, doneAt(q.id));
    // In the log from now on, so shutting the card loses nothing.
    declineOffer(quests(), questClass(q.id), Date.now());
    offerMapQuest(q.id, { urgent: true });
    return;
  }
}

/** The log's own pin, from the journal. */
export function pinMapQuest(id) {
  const did = questPinsFeature.toggle(questClass(id));
  if (did.reason === 'full') engineRef.toast?.('You can pin two quests. Unpin one first.', 2600);
  engineRef.save?.();
  engineRef.updateHud?.();
}

/** Open a station's Make window. */
export function openStation(id) {
  const plan = planNow();
  if (!plan?.stations.has(id)) return false;
  install(plan);
  engineRef.openMakeStation({ tool: stationClass(id) });
  return true;
}

/** Open a shop of the map's in the game's own store window. */
export function openMapShop(id) {
  const s = planNow()?.shops.get(id);
  if (!s) return false;
  engineRef.openShop(shopProfile(planNow(), s));
  shopUp = true;
  return true;
}
let shopUp = false;

/** What a verb cost and gave, as a harvest shows it: floats, the flight into the pack, one line in the log. */
export function pay(engine, did, { base = '', from = null } = {}) {
  const effects = {};
  const items = {};
  if (did.energy < 0) { const lost = loseEnergy(engine.pc, -did.energy); if (lost) effects.energy = -lost; } else if (did.energy) effects.energy = shiftMetabolic(engine.pc, 'energy', did.energy);
  if (did.mood) effects.mood = shiftMetabolic(engine.pc, 'mood', did.mood);
  if (did.img) effects.xp = grantMoodXp(engine.pc, did.img);
  if (did.currants > 0) {
    engine.pc.currants = (Number(engine.pc.currants) || 0) + did.currants;
    noteCurrants(engine.pc, did.currants, 'find', { l: 'On a community map' });
    effects.currants = did.currants;
  }
  for (const g of did.spent || []) items[cls(g.id)] = -g.n;
  for (const g of did.gains || []) items[cls(g.id)] = (items[cls(g.id)] || 0) + g.n;
  if (Object.keys(items).length) effects.items = items;
  for (const k of ['energy', 'mood', 'xp']) if (!effects[k]) delete effects[k];
  if (!Object.keys(effects).length) return;
  engine.refreshPack();
  for (const g of did.gains || []) engine.flyToPack?.(cls(g.id), g.n, from);
  engine.pushActivity({ base: safeWords(base, 120), effects });
  engine.save?.();
}

/** What a creature's swoop cost you (js/map-swoop.js), never the last of it. */
export const peck = (engine, s, opts) => pay(engine, peckCost(s, engine.pc), opts);

/** Lay real items on a street's ground, there or not (what a creature leaves later). */
export function layItems(engine, tsid, drops) {
  for (const d of drops || []) {
    const c = cls(d.id);
    noteGiven(c, d.n);
    dropInventoryStack(ownGroundState(engine), { [c]: d.n }, tsid, c, d.n, { x: d.x, y: d.y }, { now: Date.now() });
  }
  if (drops?.length) engine.droppedItemsChanged();
}

export const setQuestDone = (fn) => { onDone = fn; };

// —— The journal's rows (js/map-journal.js) ——

let loop = null;
let loopFor = null;
/** Every item of the map's that you have had, or know how to make: where it is from, what becomes of it, how it is made. */
function makings(plan, bit, here) {
  if (loopFor !== plan) { loop = loopOf(plan); loopFor = plan; }
  const known = [...plan.recipes.values()].filter((r) => world.knows(r.id));
  const shown = new Set([...state().seen, ...known.map((r) => r.gives.id)]);
  const station = (r) => plan.stations.get(r.at)?.name || '';
  const link = (id) => (shown.has(id) ? { item: id } : {});
  return [...loop.values()].filter((row) => shown.has(row.id)).map((row) => {
    const once = (l) => l.filter((x, i) => l.findIndex((y) => y.text === x.text) === i);
    const from = row.from.map((f) => {
      if (f.kind === 'creature') return { text: `From ${f.who}: ${f.verb}${f.maybe ? ', now and then' : ''}` };
      if (f.kind === 'hearts') return { text: `From ${f.who}, at ${f.n} heart${f.n === 1 ? '' : 's'}` };
      if (f.kind === 'shop') return { text: `Sold by ${f.name} for ${f.price}` };
      if (f.kind === 'quest') return { text: `From the quest ${f.title}` };
      const r = plan.recipes.get(f.id);
      return { text: world.knows(f.id) ? `Made at: ${station(r)}` : `Made at: ${station(r)}, somehow` };
    });
    const uses = row.uses.map((u) => {
      if (u.kind === 'creature') return { text: `Wanted by ${u.who}: ${u.verb}` };
      const r = plan.recipes.get(u.id);
      return world.knows(u.id) ? { text: `Makes ${recipeName(plan, r)} (${station(r)})`, ...link(r.gives.id) } : { text: `Makes ? (${station(r)})` };
    });
    const ways = known.filter((r) => r.gives.id === row.id);
    return {
      ...bit({ id: row.id, n: 1 }), lines: once([...from, ...uses, ...(row.eat ? [{ text: 'Good to eat or drink' }] : []), ...(row.sells ? [{ text: `Sells for ${row.sells}` }] : []), ...(row.favor ? [{ text: row.favor >= 10 ? `Worth ${Math.round(row.favor / 10)} favor at a shrine` : `Ten are worth ${row.favor} favor at a shrine` }] : [])]),
      ways: ways.map((r) => ({ id: r.id, makes: r.gives.n, takes: r.takes.map((g) => ({ ...bit(g), ...link(g.id) })), at: r.at, here: here.has(r.at) })),
    };
  });
}

/** The map's quests, badges and makings as they stand in the game, plain rows. */
export function realRows() {
  const plan = planNow();
  const engine = engineRef;
  const qs = quests();
  if (!plan || !engine || !qs) return null;
  const offers = ensureQuestOfferState(qs);
  const bit = (g) => ({ id: g.id, name: itemName(cls(g.id)), icon: ITEM_CATALOG[cls(g.id)]?.icon || '', n: g.n, have: countItem(engine.inv, cls(g.id)) });
  const here = new Set((engine.street?.creatures || []).flatMap((c) => (Array.isArray(c?.verbs) ? c.verbs : []).map((v) => v?.make)).filter(Boolean));
  return {
    quests: [...plan.quests.values()].map((q) => {
      const c = questClass(q.id);
      const run = qs.active?.[c];
      const status = run ? 'active' : doneAt(q.id) || qs.completed?.includes(c) ? 'done' : offers.declined?.[c] ? 'later' : 'none';
      return {
        id: q.id, status, title: q.title, about: q.about, from: q.from, closing: q.done.says.map((b) => b.says).join(' ') || q.about, again: status === 'done' && Boolean(q.repeat),
        pinned: questPinsFeature.isPinned(c), takeable: status === 'later' && world.canTake(q.id),
        steps: q.steps.map((s, i) => ({ text: s.text, n: Math.min(s.count?.n || 1, Number(run?.progress?.[stepCounter(q.id, i)]) || 0), of: s.count?.n || 1 })),
      };
    }).filter((r) => r.status !== 'none'),
    badges: [...plan.badges.values()].map((b) => ({ id: b.id, name: b.name, about: b.about, icon: getAchievementCatalog()[badgeClass(b.id)]?.icon || '', earned: engine.unlockedAchievements.includes(badgeClass(b.id)), at: state().badges.get(b.id) || 0 })),
    makings: makings(plan, bit, here),
  };
}

// —— Kept in the browser (js/map-memory.js) ——

function save() {
  const plan = planNow();
  const engine = engineRef;
  const qs = quests();
  if (!plan || !engine || !qs) return {};
  const s = state();
  const pack = Object.fromEntries([...plan.items.keys()].map((id) => [id, countItem(engine.inv, itemClass(id))]).filter(([, n]) => n > 0));
  const ground = {};
  const lying = {};
  for (const tsid of plan.streets) {
    const rows = (ownGroundRows(engine, tsid) || []).filter((r) => r?.count > 0 && (ownId(r.classTsid, 'i') || s.given.has(r.classTsid)));
    if (rows.length) ground[tsid] = rows.slice(0, 40).map((r) => [r.classTsid, r.count, Math.round(r.x), Math.round(r.y)]);
    for (const r of rows) lying[r.classTsid] = (lying[r.classTsid] || 0) + r.count;
  }
  // The game's own items: as many as the map gave, less what is gone, so nothing else of the copy's comes along.
  const given = Object.fromEntries([...s.given].map(([c, n]) => [c, Math.min(n - (lying[c] || 0), countItem(engine.inv, c))]).filter(([, n]) => n > 0));
  const offers = ensureQuestOfferState(qs);
  return {
    pack: unpacked?.pack || pack, given: unpacked?.given || given, ground, purse: unpacked?.purse || purseSince(engine),
    seen: [...s.seen], known: [...s.known], badges: [...s.badges],
    buffs: unpacked?.buffs || [...plan.buffs.keys()].map((id) => [id, Number(engine.buffRow?.(buffClass(id))?.expiresAt) || 0]).filter(([, at]) => at),
    quests: Object.fromEntries([...plan.quests.values()].map((q) => {
      const c = questClass(q.id);
      const run = qs.active?.[c];
      return [q.id, { ...(run ? { p: q.steps.map((_, i) => Number(run.progress?.[stepCounter(q.id, i)]) || 0), at: run.startedAt } : {}), ...(doneAt(q.id) ? { d: doneAt(q.id) } : {}), ...(s.paid.has(q.id) ? { paid: s.paid.get(q.id) } : {}), ...(offers.declined?.[c] ? { later: 1 } : {}), ...(s.popped.has(q.id) ? { pop: s.popped.get(q.id) } : {}) }];
    }).filter(([, r]) => Object.keys(r).length)),
  };
}

/** Put a kept visit back into this copy of the game. Everything is checked against the map: what it does not have is dropped. */
function load(data, now) {
  const plan = planNow();
  const engine = engineRef;
  const qs = quests();
  if (!plan || !engine || !qs) return;
  install(plan);
  const s = state();
  const rows = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).slice(0, 400) : []);
  const amount = (n, max) => (Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0);
  const when = (t) => (Number.isFinite(t) && t > 0 ? Math.min(now, t) : 0);
  // The game's items this map can ever hand over or sell: a save cannot ask for others.
  const can = new Set([...plan.people.flatMap((p) => p.n.verbs.flatMap((v) => [v, v.after, v.maybe].flat(2)).flatMap((x) => [x?.gives, x?.id ? x : null].flat())), ...plan.people.flatMap((p) => (p.n.hearts?.at || []).flatMap((h) => [h.gives].flat())), ...[...plan.recipes.values()].map((r) => r.gives), ...[...plan.quests.values()].flatMap((q) => q.rewards.items), ...[...plan.shops.values()].flatMap((k) => k.sells || [])].map((g) => g?.id).filter((id) => id && !plan.items.has(id) && isGameItem(id)));
  const mine = (c) => (ownId(c, 'i') ? plan.items.has(ownId(c, 'i')) : can.has(c));
  unpacked = {
    pack: Object.fromEntries(rows(data.pack).filter(([id, n]) => plan.items.has(id) && amount(n, 999)).map(([id, n]) => [id, amount(n, 999)])),
    given: Object.fromEntries(rows(data.given).filter(([c, n]) => can.has(c) && amount(n, 250)).map(([c, n]) => [c, amount(n, 250)])),
    purse: Object.fromEntries(rows(data.purse).filter(([k, n]) => (PURSE.includes(k) || GIANTS.includes(k)) && Number.isFinite(n)).map(([k, n]) => [k, Math.round(Math.max(-MOST, Math.min(MOST, n)))])),
  };
  // What was on you when you left, for what is left of it.
  unpacked.buffs = (Array.isArray(data.buffs) ? data.buffs : []).filter((r) => Array.isArray(r) && plan.buffs.has(r[0]) && Number.isFinite(r[1]) && r[1] > now).slice(0, plan.buffs.size).map(([id, at]) => [id, Math.min(at, now + plan.buffs.get(id).secs * 1000)]);
  let laid = false;
  for (const [tsid, l] of rows(data.ground)) {
    if (!plan.streets.has(tsid) || !Array.isArray(l)) continue;
    for (const r of l.slice(0, 40)) {
      const [c, n, x, y] = Array.isArray(r) ? r : [];
      if (!mine(String(c)) || !amount(n, 250) || !(Math.abs(x) < 20000) || !(Math.abs(y) < 20000)) continue;
      noteGiven(c, amount(n, 250));
      dropInventoryStack(ownGroundState(engine), { [c]: amount(n, 250) }, tsid, c, amount(n, 250), { x, y }, { now, merge: false });
      laid = true;
    }
  }
  if (laid) engine.droppedItemsChanged();
  const kinds = loopOf(plan);
  for (const id of Array.isArray(data.seen) ? data.seen : []) if (kinds.has(id)) s.seen.add(id);
  for (const id of Array.isArray(data.known) ? data.known : []) if (plan.recipes.get(id)?.secret) s.known.add(id);
  const unlocked = engine.unlockedAchievements;
  for (const [id, at] of Array.isArray(data.badges) ? data.badges.filter(Array.isArray) : []) {
    if (!plan.badges.has(id)) continue;
    s.badges.set(id, when(at) || now);
    if (!unlocked.includes(badgeClass(id))) unlocked.push(badgeClass(id));
  }
  const offers = ensureQuestOfferState(qs);
  for (const q of plan.quests.values()) {
    const r = data.quests && Object.hasOwn(data.quests, q.id) ? data.quests[q.id] : null;
    if (!r || typeof r !== 'object') continue;
    const c = questClass(q.id);
    if (when(r.d)) {
      (qs.doneAt ||= {})[c] = when(r.d);
      if (!Array.isArray(r.p) && !qs.completed.includes(c)) qs.completed.push(c);
      // Paid when it was finished: never a second time.
      s.paid.set(q.id, when(r.d));
    }
    if (Number.isFinite(r.pop)) s.popped.set(q.id, r.pop);
    if (Array.isArray(r.p) && assignQuest(qs, c, { ignorePrereq: true }).ok) {
      const run = qs.active[c];
      run.startedAt = when(r.at) || now;
      offers.managed[c] = now;
      q.steps.forEach((step, i) => { run.progress[stepCounter(q.id, i)] = amount(r.p[i], step.count?.n || 1); });
    } else if (r.later) offers.declined[c] = now;
  }
  install(plan);
}

const purseNow = (engine) => ({ ...Object.fromEntries(PURSE.map((k) => [k, Math.floor(Number(engine.pc[k]) || 0)])), ...Object.fromEntries(GIANTS.map((g) => [g, Math.floor(Number(engine.shrineState?.favor?.[g]) || 0)])) });
/** What this map has changed of it so far, only what it did. */
const purseSince = (engine) => (began ? Object.fromEntries(Object.entries(purseNow(engine)).map(([k, n]) => [k, n - began[k]]).filter(([, n]) => n)) : {});

/** What the visit carried, into the pack. */
function unpack(engine) {
  const { pack, given, purse, buffs = [] } = unpacked;
  unpacked = null;
  engine.query?.('packLayout', engine);
  engine.query?.('itemsPutBack', [...Object.keys(pack).map(itemClass), ...Object.keys(given)]);
  for (const [id, n] of Object.entries(pack)) addItem(engine.inv, itemClass(id), n);
  for (const [c, n] of Object.entries(given)) { addItem(engine.inv, c, n); noteGiven(c, n); }
  const pc = engine.pc;
  for (const [k, n] of Object.entries(purse)) {
    const at = PURSE.includes(k) ? pc : engine.shrineState?.favor;
    if (at) at[k] = Math.max(0, (Number(at[k]) || 0) + n);
  }
  // A level reached last time was cheered last time.
  pc.level = levelInfoForXp(Number(pc.xp) || 0).level;
  for (const [id, at] of buffs) {
    const secs = Math.ceil((at - Date.now()) / 1000);
    if (secs > 0) engine.applyBuff?.(buffClass(id), { durationSec: secs, quiet: true });
  }
  engine.refreshPack();
}

/** The bags the practice copy comes with. */
const BAGS = Object.freeze({ bag_toolbox_red: 1, bag_bigger: 3 });
let emptied = false;
/**
 * A map with items of its own starts with empty bags, so what is in them came from the map (Austin 2026-12-22: the
 * loop must be plain to see). Someone visiting as their own character, online (js/map-visit.js) or from a solo
 * game (js/practice-mode.js as=solo), keeps what they carry.
 */
function emptyBags(engine) {
  emptied = true;
  if (mapVisit() || engine.param?.('as') === 'solo') return;
  for (const [c, n] of Object.entries(engine.inv)) if (n > 0) removeItem(engine.inv, c, n);
  for (const [c, n] of Object.entries(BAGS)) addItem(engine.inv, c, n);
}

setVisitWorld(world, { save, load });

function publish(engine, plan) {
  const rows = realRows();
  const line = JSON.stringify([
    [...plan.items.keys()].map((id) => [id, countItem(engine.inv, itemClass(id))]).filter(([, n]) => n).map((r) => r.join(':')).join(','),
    rows.quests.map((q) => `${q.id}:${q.status === 'active' ? `${q.steps.filter((s) => s.n >= s.of).length}/${q.steps.length}` : q.status}`).join(','),
    rows.badges.filter((b) => b.earned).map((b) => b.id).join(','),
    [...plan.buffs.keys()].filter(world.buff).join(','),
  ]);
  if (line === lastData) return;
  lastData = line;
  const [pack, q, b, f] = JSON.parse(line);
  engine.setData?.('mapPack', pack);
  engine.setData?.('mapQuests', q);
  engine.setData?.('mapBadges', b);
  engine.setData?.('mapBuffs', f);
}

/** What you have on you, for the Makings: once had, always listed. */
function look(engine, plan) {
  if (loopFor !== plan) { loop = loopOf(plan); loopFor = plan; }
  for (const id of loop.keys()) if (!state().seen.has(id) && countItem(engine.inv, cls(id)) > 0) state().seen.add(id);
}

export const mapRealFeature = {
  id: MAP_REAL_FEATURE_ID,

  init(engine) {
    engineRef = engine;
  },

  onStreetEnter(street, engine) {
    engineRef = engine;
    const plan = planNow();
    if (plan) install(plan);
    if (plan?.items.size && !emptied) emptyBags(engine);
  },

  onStreetClear(engine) {
    if (shopUp) { shopUp = false; engine?.openShop?.(null); }
  },

  onEvent(counter, amount) {
    const name = String(counter);
    const n = Math.max(0, Math.floor(Number(amount) || 0));
    const plan = planNow();
    if (!plan || !n || name.startsWith('gzn_')) return;
    const made = /^making_recipe:(.+)$/.exec(name)?.[1];
    if (made) {
      const outputs = RECIPE_CATALOG[made]?.outputs || [];
      if (ownId(made, 'r')) for (const o of outputs) noteGiven(o.classTsid, o.qty * n);
      count((c) => (c.kind !== 'make' ? 0 : made === recipeKey(c.what) ? n : plan.recipes.has(c.what) ? 0 : outputs.filter((o) => o.classTsid === cls(c.what)).reduce((sum, o) => sum + o.qty * n, 0)));
    }
    count((c) => (c.kind === 'event' && c.what === name ? n : 0));
    // A real thing bought at the map's store is the visit's own, paid for with its currants: kept with the rest of it.
    const bought = /^vendor_bought:(.+)$/.exec(name)?.[1];
    if (bought) noteGiven(bought, n);
    const sold = /^vendor_sold:(.+)$/.exec(name)?.[1];
    if (sold) count((c) => (c.kind === 'sell' && (c.what === ANY || cls(c.what) === sold) ? n : 0));
  },

  /** Something was given at a shrine (game.js doShrineDonation). */
  shrineDonated(result) {
    count((c) => (c.kind === 'donate' && (c.what === ANY || cls(c.what) === result.classTsid) ? result.qty : 0));
  },

  onTick(dtMs, now, engine) {
    const plan = planNow();
    // The street's own vendor has the store window back once the map's is shut.
    if (shopUp && !engine.shopOpen()) { shopUp = false; engine.openShop(null); }
    if (!plan?.keeps || !engine.started || now < nextLook || !visitNow()) return;
    nextLook = now + LOOK_MS;
    install(plan);
    began ||= purseNow(engine);
    if (unpacked) unpack(engine);
    look(engine, plan);
    const up = visitNow().raised();
    if (up.length) count((c) => (c.kind === 'flag' ? up.filter((f) => f === c.what).length : 0));
    followQuests(engine, plan);
    askThemselves(engine, plan);
    if (giverUp && !engine.questDialogueOpen?.()) { giverUp = false; showGiver(null); }
    publish(engine, plan);
  },

  /** QA / tests. */
  _state() {
    return { real, installed, acceptOffer };
  },
};
