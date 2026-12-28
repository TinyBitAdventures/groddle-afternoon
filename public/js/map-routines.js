/**
 * COMMUNITY MAPS: creatures with a mind of their own (Austin 2026-12-22, The Groddle Zoo's second version).
 * What a Piggy, a Butterfly, a Crab, a Fox and a Sloth had in the original: it wants something first, says
 * no with a reason, remembers what you did, makes something you can take to someone else, and changes how
 * it stands and talks. Every field here is optional; a creature without them plays as it always did
 * (js/map-creatures.js, which reads these fields through normaliseRoutine).
 *
 *   FLAGS       a creature's memory of this visit: short words ("petted"). "map:<word>" is the whole map's.
 *               `met` comes by itself with a hello or a verb that worked; `hiding` is on while it hides
 *   a condition "petted", "!asleep" (not), "map:bell_rung", "has:bun" (the bun is in your hands)
 *   verb adds   needs [conditions], takes "<thing>" (must be in your hands; used up), sets ["fed", "-hungry"],
 *               gives {thing}, tip (the menu's small line), sound (CREATURE_SOUNDS), once (gone once it worked),
 *               and when needs or takes are not met: why "..." (greyed, with the reason), refuse { says, clip }
 *               (you may choose it, and are told off) or hide: true. With none of them: greyed, in our words.
 *               A verb with both answers for its needs; those met and the thing missing, it is greyed, naming it
 *   after       { secs, sets, clip, says, gives, sound } on a verb: later. What it gives waits at its feet
 *   moods       [{ when, idle, walk, hello, refuse, says, about, still, way, skin }]: the first whose `when` holds. idle,
 *               walk, hello and refuse (the one a verb it turns down plays) name clips
 *   near        { dist, clip, says [lines], when, sets, once, rest, goes }: it notices you walk up; `goes` takes you
 *               along that post's road, as walking off an open tailgate does
 *   shy         { run, back, hide }: run about within `run` px and it hides; stand still, or go away, for `back`
 *               seconds and it comes out. hide: the clip it hides in (held on its last frame); without one it is
 *               not seen at all
 *   swoop       it dives at whoever is about, and goes back to its rounds (js/map-swoop.js)
 *   friend      the flag that means you are friends (the field guide counts them)
 *   a thing     { id, name, about?, keep? (it can't be dropped), pic: { sprite, frame: [x, y, w, h], w, h } }
 *
 * You hold one thing at a time. A thing put down, or swapped for another, lies where you stood and can be
 * picked up again, so nothing a routine needs is ever lost. None of it is the player's: it is this visit's,
 * never in the pack.
 *
 * Things are of two kinds. One written out ({ id, name, pic }) is held in the hands, as above. One named by its id
 * alone ("stick", { id, n }) is a REAL item: one the map declares (js/map-real.js `items`) or one of the game's own
 * ("plank"), and it goes in and out of the real pack. What a real animal's verb has, a creature's may have too:
 *
 *   secs, energy, mood, img      the progress bar, what it costs or gives; too tired, it says so
 *   currants                     what it pays, into the visit's own purse: a tip, a wage
 *   every "day" | seconds, times used up, it waits; gone: true, and the creature itself is away until then
 *   maybe [{ id, n, chance }]    rolled as the verb finishes
 *   hearts: 1                    a heart with this creature, at most one a game day; hearts { max, at } on the
 *                                creature says what each heart brings
 *   buffs ["<buff>", "-<buff>"]  comes over you, or is washed off: one of the map's own (js/map-real.js `buffs`), on the
 *                                game's own buff tray with its time left. buff:<id> holds while it is on you
 *   pose "sit" | "nap"           you sit down for it, or lie down and sleep (then sit up); walk off to get up
 *   pose "ride"                  you get up on its back (a creature with a long body and a seat, js/map-long.js); jump off to get down
 *   offers "<quest>", make "<station>", teaches ["<recipe>"], open "journal" | "map" | "quests"
 *   after                        may be a list of up to 4, each later than the last; `cancel: true` on a verb drops
 *                                whatever is still to come from that creature before it does its own
 *   conditions                   has:<item>:<n>, quest:<id>, quest:<id>:done, quest:<id>:now, hearts:<n>, badge:<id>, skill:<id>,
 *                                level:<n>, knows:<recipe>, wearing:<outfit>, time:day | time:night, holiday:<season>, and a timetable
 *                                everybody shares: round:68:0-16 holds for the first 16 seconds of every 68,
 *                                round:68:0-16+36-52 for both stretches (a truck that stops, drives, stops and drives home)
 *   goes "signpost_<n>"          takes the road of that post of the street's, the first arm that is open: a tailgate, a
 *                                hatch, a boat. The post itself may be `bare` (never drawn)
 *
 * The visit asks a `world` (features/map-real-feature.js: the pack, the quest log, the skills, the clock) for all of
 * that and never touches it itself. What it remembers can be kept in this browser (js/map-memory.js).
 *
 * All of this file is pure (no Pixi, no DOM); features/map-creatures-feature.js draws it.
 */
import { longPictures } from './map-long.js?v=dbdf1f02';
import { foilWorn, normaliseSwoop } from './map-swoop.js?v=6d79f4f5';

const WORD = '[a-z][a-z0-9_]{0,23}';
export const FLAG = new RegExp(`^${WORD}$`);
/** An item by its id: the map's own, or one of the game's classes. */
const LONG = '[a-z][a-z0-9_]{0,39}';
export const ITEM_REF = new RegExp(`^${LONG}$`);
/** Part of a timetable: round:<seconds in a round>:<from>-<to>, up to four stretches joined by +. */
const ROUND = 'round:[1-9][0-9]{0,3}:[0-9]{1,4}-[0-9]{1,4}(?:\\+[0-9]{1,4}-[0-9]{1,4}){0,3}';
const WHOLE = `map:${WORD}|has:${LONG}(?::[1-9][0-9]?)?|quest:${WORD}(?::(?:done|now))?|badge:${LONG}|skill:${LONG}|level:[1-9][0-9]?|knows:${WORD}|buff:${WORD}|wearing:[a-z][a-z0-9-]{0,31}|time:(?:day|night)|holiday:${LONG}|${ROUND}`;
export const CONDITION = new RegExp(`^!?(?:${WORD}|hearts:[1-5]|${WHOLE})$`);
/** A condition that is the whole map's, for what is no creature's: a gadget, an effect, a road, a quest. */
export const MAP_CONDITION = new RegExp(`^!?(?:${WHOLE})$`);
/** A post of the street's own, for `goes`. */
export const WAY = /^signpost_[0-9]{1,6}$/;
export const SETTING = /^-?(?:map:)?[a-z][a-z0-9_]{0,23}$/;
/** A buff given, or taken off with a leading minus. */
export const BUFF_SETTING = /^-?[a-z][a-z0-9_]{0,23}$/;
/** What a routine may carry (the schema's, and BuilderOps' on the site). */
export const ROUTINE_LIMITS = Object.freeze({ flags: 10, moods: 6, nearSays: 4, tip: 80, why: 120, thing: 40, thingAbout: 120, gives: 4, takes: 4, afters: 4, maybe: 4, teaches: 4, buffs: 4, hearts: 5 });
export const ROUTINE_RANGES = Object.freeze({ secs: [1, 600], dist: [20, 800], nearRest: [1, 600], run: [40, 1000], back: [1, 60], pic: [4, 400], count: [1, 99], bar: [0.3, 12], energy: [-50, 50], mood: [-50, 50], img: [0, 30], currants: [0, 200], every: [10, 86400], times: [1, 20], chance: [0.01, 1] });
/** The game's own sounds a verb may make: key to plain words (the maker's list). */
export const CREATURE_SOUNDS = Object.freeze({
  PET_PIGGY: 'Pet', FEED_PIGGY: 'Feed', NIBBLE_PIGGY: 'Nibble', PIGGY_SCOFFS: 'Scoff', PIGGY_PLOP: 'Plop',
  HAPPY_CHICKEN: 'Happy cluck', CHICKEN_SQUEEZED: 'Squeezed squawk', BUTTERFLY_SING: 'Tiny singing', BUTTERFLY_MILK: 'Milking', BUTTERFLY_LOTION: 'Lotion',
  KITTY_MEW: 'Mew', FLYING_KITTY_PURR: 'Purr', FOX_EAT: 'Quick munch', FOX_BRUSH: 'Brush', SLOTH_EAT: 'Slow munch', SLOTH_SPIT: 'Spit', CROAK: 'Croak',
  EMO_BEAR_HUG: 'Hug', EMOTIONAL_BEAR_HIGH_5: 'High five', KISS_SEND: 'Kiss', ITEM_PICKUP: 'Pick up', ITEM_GIVE: 'Hand over', ITEM_DROP: 'Drop', ITEM_EAT: 'Eat', ITEM_DRINK: 'Drink',
  WATER_SPLASH: 'Splash', WATERING_CAN: 'Watering', HARVEST: 'Harvest', SHOVEL: 'Dig', DOOR_OPEN: 'Door opens', DOOR_CLOSE: 'Door shuts', DOOR_CREAK: 'Creak',
  BURP: 'Burp', SNEEZING_AHCHOO: 'Sneeze', HEARTBEAT: 'Heartbeat', GONG_GIANTS: 'Gong', SPLANK: 'Splank', CAMERA_SHUTTER: 'Camera', LITTLE_STAR_1: 'Chime', CLICK_SUCCESS: 'Yes', CLICK_FAILURE: 'No',
});
export const ROUTINE_COPY = Object.freeze({
  needs: 'Not just now.',
  takes: (name) => `Bring ${name ? `this first: ${name}.` : 'something for it first.'}`,
  busy: 'Give it a moment.',
  hiding: 'It is hiding. Stand still for a bit.',
  holding: (name) => `In your hands: ${name}`,
  swapped: (now, was) => `In your hands: ${now}. At your feet: ${was}.`,
  putDown: 'Put it down',
  down: (name) => `${name} is by your feet if you want it back.`,
  pickUp: 'Pick up',
  lying: 'Somebody could use this',
  friends: (name) => `You and ${name} are friends now.`,
  tired: "You're too tired to do that.",
  tomorrow: 'Come back tomorrow.',
  again: (ms) => {
    const s = Math.ceil(ms / 1000);
    const [n, one] = s < 60 ? [s, 'second'] : s < 5400 ? [Math.ceil(s / 60), 'minute'] : [Math.ceil(s / 3600), 'hour'];
    return `Again in ${n} ${one}${n === 1 ? '' : 's'}.`;
  },
});
/** What a verb may open (engine.openMap, js/map-journal.js). */
/** How you are while you do a verb (features/map-creatures-feature.js): the game's own sit and nap. */
export const POSES = Object.freeze(['sit', 'nap', 'ride']);
export const OPENS = Object.freeze(['journal', 'map', 'quests']);
/** What a save may carry, whatever it says. */
const SAVE = Object.freeze({ v: 2, creatures: 400, flags: 64, ground: 24, streets: 40, waiting: 60 });
/** px a second: slower than this is standing still, faster is running about. */
export const STILL_SPEED = 12;
export const RUN_SPEED = 70;

const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const within = (v, d, [lo, hi]) => Math.max(lo, Math.min(hi, num(v, d)));
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v, re, max) => (Array.isArray(v) ? v : []).map(String).filter((x) => re.test(x)).slice(0, max);
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** PURE: a thing you can hold, or null. */
export function normaliseThing(t) {
  const name = text(t?.name, ROUTINE_LIMITS.thing);
  if (!isObj(t) || !FLAG.test(String(t.id || '')) || !name) return null;
  const p = isObj(t.pic) && typeof t.pic.sprite === 'string' && t.pic.sprite ? t.pic : null;
  const frame = Array.isArray(p?.frame) && p.frame.length === 4 && p.frame.every((x) => Number.isFinite(Number(x))) ? p.frame.map(Number) : null;
  const about = text(t.about, ROUTINE_LIMITS.thingAbout);
  return { id: t.id, name, ...(about ? { about } : {}), ...(t.keep === true ? { keep: true } : {}), pic: p ? { sprite: p.sprite, w: within(p.w, 40, ROUTINE_RANGES.pic), h: within(p.h, 40, ROUTINE_RANGES.pic), ...(frame ? { frame } : {}) } : null };
}

const count = (v) => Math.round(within(v, 1, ROUTINE_RANGES.count));
/** PURE: whether what is handed over is a real item, named by its id alone. */
export const isRef = (g) => (typeof g === 'string' ? ITEM_REF.test(g) : isObj(g) && g.name === undefined && ITEM_REF.test(String(g.id || '')));
/** Something handed over with how many: { id, n } for a real item; the thing itself for one of the other kind. */
const portion = (g) => {
  if (isRef(g)) return { id: typeof g === 'string' ? g : g.id, n: count(g.n) };
  const thing = normaliseThing(g);
  const n = count(g?.n);
  return thing && n > 1 ? { ...thing, n } : thing;
};
/** One, or a list of them (a list of one is the one). */
const portions = (g) => {
  if (!Array.isArray(g)) return portion(g);
  const all = g.slice(0, ROUTINE_LIMITS.gives).map(portion).filter(Boolean);
  return all.length > 1 ? all : all[0] || null;
};
const listOf = (v) => (Array.isArray(v) ? v : v ? [v] : []);
/** PURE: what a verb or a later moment hands over, as written or normalised: [{ item, n }] and [{ thing, n }]. */
export const givesOf = (v) => listOf(v?.gives).filter((g) => isObj(g) || typeof g === 'string').map((g) => {
  if (isRef(g)) return { item: typeof g === 'string' ? g : g.id, n: count(g.n) };
  const { n, ...rest } = g;
  return n === undefined ? { thing: g, n: 1 } : { thing: rest, n: count(n) };
});
/** PURE: what a verb does later, first to last. */
export const aftersOf = (v) => listOf(v?.after).filter(isObj);
/** PURE: what a verb takes, as written or normalised: [{ id, n }], all of it at once. */
export const takesOf = (v) => {
  if (typeof v?.takes === 'string') return v.takes ? [{ id: v.takes, n: v.takesN || 1 }] : [];
  return listOf(v?.takes).slice(0, ROUTINE_LIMITS.takes).map((t) => (typeof t === 'string' ? { id: t, n: 1 } : { id: String(t?.id || ''), n: count(t?.n) })).filter((t) => t.id);
};

const sound = (v) => (Object.hasOwn(CREATURE_SOUNDS, String(v || '')) ? String(v) : '');

/** PURE: a verb's routine fields, only those it has (so a plain verb stays { label, clip, says }). */
export function normaliseVerbRoutine(v, clips, line) {
  const out = {};
  const L = ROUTINE_LIMITS;
  const put = (k, val) => { if (Array.isArray(val) ? val.length : val) out[k] = val; };
  put('needs', list(v?.needs, CONDITION, L.flags));
  put('sets', list(v?.sets, SETTING, L.flags));
  const takes = takesOf(v).filter((t, i, all) => ITEM_REF.test(t.id) && all.findIndex((x) => x.id === t.id) === i);
  if (takes.length > 1) out.takes = takes;
  else if (takes.length) {
    out.takes = takes[0].id;
    if (takes[0].n > 1) out.takesN = takes[0].n;
  }
  put('gives', portions(v?.gives));
  put('tip', text(v?.tip, L.tip));
  put('why', text(v?.why, L.why));
  put('sound', sound(v?.sound));
  if (isObj(v?.refuse)) {
    const r = { says: text(v.refuse.says, line), clip: clips[v.refuse.clip] ? v.refuse.clip : null };
    if (r.says || r.clip) out.refuse = r;
  }
  if (v?.hide === true || v?.hide === 'needs') out.hide = v.hide;
  if (v?.once === true) out.once = true;
  const later = (a) => ({ secs: within(a.secs, 10, ROUTINE_RANGES.secs), sets: list(a.sets, SETTING, L.flags), clip: clips[a.clip] ? a.clip : null, says: text(a.says, line), gives: portions(a.gives), sound: sound(a.sound) });
  const afters = aftersOf(v).slice(0, L.afters).map(later).sort((a, b) => a.secs - b.secs);
  if (afters.length) out.after = afters.length > 1 ? afters : afters[0];
  if (v?.cancel === true) out.cancel = true;
  if (OPENS.includes(v?.open)) out.open = v.open;
  const R = ROUTINE_RANGES;
  const real = (k, range) => { if (Number.isFinite(v?.[k])) put(k, within(v[k], 0, range)); };
  real('secs', R.bar);
  for (const k of ['energy', 'mood', 'img', 'currants']) if (Number.isFinite(v?.[k])) put(k, Math.round(within(v[k], 0, R[k])));
  if (v?.every === 'day' || Number.isFinite(v?.every)) {
    out.every = v.every === 'day' ? 'day' : Math.round(within(v.every, 60, R.every));
    out.times = Math.round(within(v.times, 1, R.times));
  }
  if (v?.gone === true) out.gone = true;
  put('maybe', (Array.isArray(v?.maybe) ? v.maybe : []).filter((m) => isObj(m) && isRef(m)).slice(0, L.maybe).map((m) => ({ id: m.id, n: count(m.n), chance: within(m.chance, 0.5, R.chance) })));
  if (v?.hearts === 1) out.hearts = 1;
  if (WAY.test(String(v?.goes || ''))) out.goes = v.goes;
  for (const k of ['offers', 'make', 'shop']) if (FLAG.test(String(v?.[k] || ''))) out[k] = v[k];
  put('teaches', list(v?.teaches, FLAG, L.teaches));
  put('buffs', list(v?.buffs, BUFF_SETTING, L.buffs));
  if (POSES.includes(v?.pose)) out.pose = v.pose;
  return out;
}

/** PURE: flags to put up, as written, for others who set some (js/map-long.js's ways). */
export const readSets = (v) => list(v, SETTING, ROUTINE_LIMITS.flags);
/** The name of a way or a skin. */
const FLAG_WORD = /^[a-z][a-z0-9_]{0,23}$/;

/** PURE: a creature's own routine fields, only those it has: { friend, near, shy, moods }. */
export function normaliseRoutine(c, clips, words) {
  const out = {};
  const L = ROUTINE_LIMITS;
  const says = (v, max) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map((s) => text(s, words.line)).filter(Boolean).slice(0, max);
  const clip = (v) => (clips[v] ? v : null);
  if (FLAG.test(String(c?.friend || ''))) out.friend = c.friend;
  if (isObj(c?.hearts)) {
    const max = Math.round(within(c.hearts.max, 3, [1, L.hearts]));
    out.hearts = {
      max,
      at: (Array.isArray(c.hearts.at) ? c.hearts.at : []).filter(isObj).slice(0, L.hearts).map((h) => ({ n: Math.round(within(h.n, 1, [1, max])), says: text(h.says, words.line), sets: list(h.sets, SETTING, L.flags), gives: portions(h.gives), teaches: list(h.teaches, FLAG, L.teaches) })),
    };
  }
  if (isObj(c?.near)) {
    const n = c.near;
    out.near = { dist: within(n.dist, 180, ROUTINE_RANGES.dist), clip: clip(n.clip), says: says(n.says, L.nearSays), when: list(n.when, CONDITION, L.flags), sets: list(n.sets, SETTING, L.flags), once: n.once === true, rest: within(n.rest, 25, ROUTINE_RANGES.nearRest), ...(WAY.test(String(n.goes || '')) ? { goes: n.goes } : {}) };
  }
  if (isObj(c?.shy)) out.shy = { run: within(c.shy.run, 260, ROUTINE_RANGES.run), back: within(c.shy.back, 3, ROUTINE_RANGES.back), hide: clip(c.shy.hide) };
  const swoop = normaliseSwoop(c?.swoop, { clip, says, sound, conds: (v) => list(v, CONDITION, L.flags), sets: (v) => list(v, SETTING, L.flags) });
  if (swoop) out.swoop = swoop;
  const moods = (Array.isArray(c?.moods) ? c.moods : []).filter(isObj).slice(0, L.moods).map((m) => ({
    when: list(m.when, CONDITION, L.flags), idle: clip(m.idle), walk: clip(m.walk), hello: clip(m.hello), refuse: clip(m.refuse), says: says(m.says, words.says), about: text(m.about, words.about), still: m.still === true,
    ...(FLAG_WORD.test(String(m.way || '')) ? { way: m.way } : {}), ...(FLAG_WORD.test(String(m.skin || '')) ? { skin: m.skin } : {}),
  }));
  if (moods.length) out.moods = moods;
  return out;
}

/** PURE: every thing a creature hands over or leaves, as written: [{ thing, verb }] (things written out, never real items). */
export function thingsOf(c) {
  return (Array.isArray(c?.verbs) ? c.verbs : []).flatMap((v, verb) => [v, ...aftersOf(v)].flatMap((x) => listOf(x?.gives).filter((g) => isObj(g) && !isRef(g))).map((thing) => ({ thing, verb })));
}

/** PURE: the pictures a creature draws, its own first (the maker's art checks and the pack tools read this). */
export function creatureSprites(c) {
  return [c?.sprite, ...longPictures(c).map((p) => p.sprite), ...thingsOf(c).map((t) => t.thing.pic?.sprite)].filter((s) => typeof s === 'string' && s);
}

/** PURE: every item a creature may hand over, take or wait for, by id: [{ id, how: 'gives' | 'takes' }] (real ones, and things too). */
export function itemRefsOf(n) {
  const out = [];
  for (const v of n.verbs) {
    for (const x of [v, ...aftersOf(v)]) for (const g of givesOf(x)) if (g.item) out.push({ id: g.item, how: 'gives' });
    for (const m of v.maybe || []) out.push({ id: m.id, how: 'gives' });
    for (const t of takesOf(v)) out.push({ id: t.id, how: 'takes' });
  }
  for (const h of n.hearts?.at || []) for (const g of givesOf(h)) if (g.item) out.push({ id: g.item, how: 'gives' });
  return out;
}

/**
 * PURE: a world with nothing in it but a pack of its own, for tests and for a map that asks nothing of the game.
 * The game's is features/map-real-feature.js's, over the real pack, quest log, badges and clock.
 */
export function plainWorld(over = {}) {
  const pack = new Map();
  const buffs = new Set();
  return {
    pack,
    /** Whether an id is an item (the map's own or the game's), not a thing held in the hands. */
    real: () => false,
    name: (id) => id,
    count: (id) => pack.get(id) || 0,
    give: (id, n) => { pack.set(id, (pack.get(id) || 0) + n); },
    take: (id, n) => { pack.set(id, Math.max(0, (pack.get(id) || 0) - n)); },
    energy: () => Infinity,
    /** 'none' | 'active' | 'done', and whether a quest can be taken now. */
    quest: () => 'none',
    /** Whether it is being done right now (a daily one is, and has been done before). */
    doing: () => false,
    canTake: () => false,
    badge: () => false,
    skill: () => false,
    level: () => 1,
    knows: () => false,
    /** A buff of the map's own: whether it is on you, and putting it on or off. */
    buff: (id) => buffs.has(id),
    putBuff: (id, on) => { if (on) buffs.add(id); else buffs.delete(id); },
    night: () => false,
    holiday: () => false,
    /** The game day a moment falls in, and ms from it to the next. */
    day: (now) => String(Math.floor(now / 14_400_000)),
    untilDay: (now) => 14_400_000 - (now % 14_400_000),
    random: Math.random,
    ...over,
  };
}

/** PURE: whether a moment (seconds, by the wall clock) falls in one of a round's stretches ("0-16+36-52"); one may run over its end ("60-4"). */
export function inRound(every, spans, secs) {
  const at = ((secs % every) + every) % every;
  return String(spans || '').split('+').some((s) => {
    const [a, b] = s.split('-').map(Number);
    return a <= b ? at >= a && at < b : at >= a || at < b;
  });
}

/**
 * PURE: one visit's memory. Creatures go by a key, "<tsid>/<id>"; `n` is the creature, normalised.
 * `now` is any clock in ms (the browser's own, Date.now(), where it is remembered). `world` answers for the real
 * things (plainWorld); `inline` are the ids of the things this map writes out (js/map-real.js inlineThings), which
 * are held in the hands whatever the game may call by the same name. save() and load() are what a browser keeps.
 */
export function createVisit({ world = plainWorld(), inline = new Set(), things = new Map(), streets = null } = {}) {
  const own = new Map();
  const map = new Set();
  const used = new Set();
  /** `every`: "<key>#<verb>" -> { at (when this round began), n (how many times in it) }. */
  const spent = new Map();
  /** key -> { n, day (the last one a heart was won), told: [milestones past] }. */
  const hearts = new Map();
  const ground = new Map();
  const known = new Map();
  const spots = new Map();
  const names = new Map();
  const senses = new Map();
  /** outfit -> how many knocks it has taken since it was last whole. */
  const knocks = new Map();
  const friends = new Set();
  const met = new Set();
  let waiting = [];
  let hands = null;
  /** The map's flags put up since the last look, one for each time (raised()). */
  let raised = [];

  const mine = (key) => own.get(key) || own.set(key, new Set()).get(key);
  const sense = (key) => senses.get(key) || senses.set(key, { on: false, last: -Infinity, done: false, turn: 0, hidden: false, calm: 0 }).get(key);
  const isItem = (id) => !inline.has(id) && !names.has(id) && world.real(id);
  /** How many of a thing you have on you. */
  const carried = (id) => (isItem(id) ? world.count(id) : hands?.id === id ? 1 : 0);
  const asks = {
    map: (id) => map.has(id),
    has: (id, n = 1) => carried(id) >= Number(n),
    quest: (id, end) => (end === 'now' ? world.doing(id) : end ? world.quest(id) === 'done' : world.quest(id) !== 'none'),
    hearts: (n, _, key) => (hearts.get(key)?.n || 0) >= Number(n),
    badge: (id) => world.badge(id),
    skill: (id) => world.skill(id),
    level: (n) => world.level() >= Number(n),
    knows: (id) => world.knows(id),
    buff: (id) => world.buff?.(id) === true,
    wearing: (id) => world.wearing?.(id) === true,
    time: (which) => world.night() === (which === 'night'),
    holiday: (id) => world.holiday(id),
    round: (every, spans) => inRound(Number(every), spans, (world.clock?.() ?? Date.now()) / 1000),
  };
  const holds = (key, cond) => {
    const not = cond[0] === '!';
    const word = not ? cond.slice(1) : cond;
    const [kind, id, more] = word.split(':');
    const on = id === undefined ? mine(key).has(word) : Boolean(asks[kind]?.(id, more, key));
    return on !== not;
  };
  const all = (key, conds) => (conds || []).every((c) => holds(key, c));
  const set = (key, sets) => {
    for (const s of sets || []) {
      const off = s[0] === '-';
      const word = off ? s.slice(1) : s;
      const whole = word.startsWith('map:');
      const into = whole ? map : mine(key);
      const flag = word.replace(/^map:/, '');
      if (off) into.delete(flag); else into.add(flag);
      if (whole && !off) raised.push(flag);
    }
  };
  /** Leaves a thing on a street's floor; one of a kind a street is enough. */
  const lay = (tsid, thing, x, y) => {
    const here = ground.get(tsid) || ground.set(tsid, []).get(tsid);
    if (!here.some((g) => g.thing.id === thing.id)) here.push({ thing, x, y });
  };
  /** Hand things over, standing at `at`: real items into the pack; the first other thing into your hands, the rest by your feet. */
  const hand = (gives, at, out) => {
    const items = gives.filter((g) => g.item);
    for (const { item, n } of items) world.give(item, n);
    if (items.length) (out.gains ||= []).push(...items.map(({ item, n }) => ({ id: item, n })));
    const [first, ...rest] = gives.filter((g) => g.thing);
    if (!first) return;
    if (hands && hands.id !== first.thing.id) { out.left = hands; lay(at.tsid, hands, at.x, at.y); }
    hands = first.thing;
    out.gave = first.thing;
    rest.forEach((g, i) => lay(at.tsid, g.thing, at.x + 30 * (i + 1), at.y));
  };
  const befriended = (n, key) => {
    if (!n.friend || friends.has(key) || !mine(key).has(n.friend)) return false;
    friends.add(key);
    return true;
  };
  const busy = (key, i) => waiting.some((w) => w.key === key && w.verb === i);
  /** How long till verb i can be done again, ms; 0 when it can. */
  const rest = (v, id, now) => {
    const s = v.every ? spent.get(id) : null;
    if (!s) return 0;
    const over = v.every === 'day' ? world.day(s.at) !== world.day(now) : now - s.at >= v.every * 1000 || now < s.at;
    if (over || s.n < v.times) return 0;
    return v.every === 'day' ? Math.max(1, world.untilDay(now)) : s.at + v.every * 1000 - now;
  };
  const tired = (v) => v.energy < 0 && world.energy() <= -v.energy;
  /** Why verb i can't be done now: null (it can), or { how: 'hide' | 'refuse' | 'why', why, refuse }. */
  const blocked = (n, key, i, now) => {
    const v = n.verbs[i];
    const id = `${key}#${i}`;
    if (v.once && used.has(id)) return { how: 'hide' };
    if (v.offers && !world.canTake(v.offers)) return { how: 'hide' };
    const lacks = !all(key, v.needs);
    const short = takesOf(v).map((t) => ({ id: t.id, need: isItem(t.id) ? t.n : 1 })).filter((t) => carried(t.id) < t.need);
    const wants = short.length > 0;
    const wait = lacks ? 0 : rest(v, id, now);
    if (wait) return v.hide === true ? { how: 'hide' } : { how: 'why', why: v.why || (v.every === 'day' ? ROUTINE_COPY.tomorrow : ROUTINE_COPY.again(wait)) };
    const bring = () => ROUTINE_COPY.takes(short.map(({ id: what, need }) => {
      const name = names.get(what) || (isItem(what) ? world.name(what) : '');
      return need > 1 && name ? `${name} (${carried(what)} of ${need})` : name;
    }).filter(Boolean).join(', '));
    if (lacks || wants) {
      // `hide: "needs"` keeps one in sight that only wants something brought.
      if (v.hide === true || (v.hide && lacks)) return { how: 'hide' };
      // Its refuse and its reason speak of what it needs; once that is met, only the thing is missing.
      if (!lacks && v.needs) return { how: 'why', why: bring() };
      if (v.refuse) return { how: 'refuse', refuse: v.refuse };
      return { how: 'why', why: v.why || (lacks ? ROUTINE_COPY.needs : bring()) };
    }
    if (mine(key).has('hiding') && !(v.needs || []).includes('hiding')) return { how: 'why', why: ROUTINE_COPY.hiding };
    if (v.after && !v.cancel && busy(key, i)) return { how: 'why', why: v.why && !v.every ? v.why : ROUTINE_COPY.busy };
    return null;
  };
  /** A heart won, and what the hearts it now has bring. */
  const warm = (n, key, at, now, out) => {
    const h = hearts.get(key) || { n: 0, day: '', told: [] };
    const today = world.day(now);
    if (h.n >= n.hearts.max || h.day === today) return;
    h.n += 1;
    h.day = today;
    hearts.set(key, h);
    out.heart = { n: h.n, max: n.hearts.max, says: '', teaches: [] };
    for (const m of n.hearts.at) {
      if (m.n > h.n || h.told.includes(m.n)) continue;
      h.told.push(m.n);
      set(key, m.sets);
      hand(givesOf(m), at, out);
      if (m.says) out.heart.says = m.says;
      out.heart.teaches.push(...m.teaches);
    }
  };

  return {
    /** Everyone on a street, so what they do later still happens once you have left it. */
    know(key, n) {
      known.set(key, n);
      for (const v of n.verbs) for (const x of [v, ...aftersOf(v)]) for (const { thing } of givesOf(x)) if (thing) names.set(thing.id, thing.name);
    },
    get hands() { return hands; },
    get friends() { return friends.size; },
    count: carried,
    /** Whether all of a thing's `when` hold (a creature by its key; everything else is the whole map's: ''). */
    all,
    has: (key, cond) => holds(key, cond),
    set: (sets) => set('', sets),
    on: (tsid) => ground.get(tsid) || [],
    hiding: (key) => mine(key).has('hiding'),
    hearts: (key) => hearts.get(key)?.n || 0,
    /** The map's flags put up since this was last asked, one for each time. */
    raised() {
      const was = raised;
      raised = [];
      return was;
    },

    /** Flags that go up by themselves: a long body has come to the end of a way. */
    came(key, sets) {
      set(key, sets);
    },

    /** Its swoop has landed on you: what it sets. */
    pecked(n, key) {
      set(key, n.swoop?.sets);
    },

    /** Its swoop has bounced off what you wear. Answers { left (knocks it can still take), broke } or null for what never wears out. */
    knocked(n, key) {
      const f = n.swoop?.foiled;
      if (!f?.lasts) return null;
      const id = foilWorn(f.when);
      const left = Math.max(0, f.lasts - (knocks.get(id) || 0) - 1);
      if (left) { knocks.set(id, f.lasts - left); return { left, broke: '' }; }
      knocks.delete(id); // mended, it is as good as new
      set(key, f.breaks.sets);
      return { left: 0, broke: id };
    },
    /** How many knocks an outfit has taken. */
    worn: (id) => knocks.get(id) || 0,

    /** Whether it is away: something with `gone` was done to it, and cannot be done again yet. */
    away(n, key, now) {
      return n.verbs.some((v, i) => v.gone && (rest(v, `${key}#${i}`, now) > 0 || (v.once && used.has(`${key}#${i}`))));
    },

    /** The menu's rows for its verbs: [{ i, enabled, reason, tip }], without those that are out of sight. */
    rows(n, key, now = Date.now()) {
      const out = [];
      n.verbs.forEach((v, i) => {
        const b = blocked(n, key, i, now);
        if (b?.how === 'hide') return;
        out.push({ i, enabled: b?.how !== 'why', reason: b?.why || '', tip: v.tip || '' });
      });
      return out;
    },

    /** Said before the bar starts: too tired for verb i now, or ''. */
    tooTired: (n, i) => (n.verbs[i] && tired(n.verbs[i]) ? ROUTINE_COPY.tired : ''),

    /** Its mood now: what the first that holds changes, or null. */
    mood(n, key) {
      return (n.moods || []).find((m) => all(key, m.when)) || null;
    },

    /** You said hello. */
    greet(n, key) {
      mine(key).add('met');
      return { friend: befriended(n, key) };
    },

    /**
     * Verb i chosen, standing at `at` { tsid, x, y } (your feet). Answers { ok, clip, says, sound, took, gave,
     * left (what you had to put down for it), friend, and for real things: spent [{ id, n }], gains [{ id, n }],
     * energy, mood, img, currants, heart { n, max, says }, teaches, offers, make, shop, open }, or null when it cannot be done.
     */
    choose(n, key, i, at, now) {
      const v = n.verbs[i];
      const b = v ? blocked(n, key, i, now) : { how: 'hide' };
      if (b?.how === 'refuse') return { ok: false, clip: b.refuse.clip || this.mood(n, key)?.refuse || null, says: b.refuse.says, sound: '' };
      if (b) return null;
      if (tired(v)) return { ok: false, tired: true, clip: null, says: '', sound: '' };
      const out = { ok: true, clip: v.clip, says: v.says, sound: v.sound || '', took: null, gave: null, left: null, friend: false };
      for (const k of ['wear', 'open', 'offers', 'make', 'shop', 'goes', 'pose', 'energy', 'mood', 'img', 'currants']) if (v[k]) out[k] = v[k];
      if (v.cancel) waiting = waiting.filter((w) => w.key !== key);
      for (const t of takesOf(v)) {
        if (isItem(t.id)) {
          (out.spent ||= []).push(t);
          world.take(t.id, t.n);
        } else { out.took = hands; hands = null; }
      }
      const lucky = (v.maybe || []).filter((m) => world.random() < m.chance).map((m) => ({ item: m.id, n: m.n }));
      hand([...givesOf(v), ...lucky], at, out);
      mine(key).add('met');
      set(key, v.sets);
      // Off first, so one that turns into another never shows both.
      for (const b of [...(v.buffs || [])].sort((a, c) => (c[0] === '-') - (a[0] === '-'))) world.putBuff?.(b.replace(/^-/, ''), b[0] !== '-');
      if (v.once) used.add(`${key}#${i}`);
      if (v.every) {
        const id = `${key}#${i}`;
        const s = spent.get(id);
        const same = s && now >= s.at && (v.every === 'day' ? world.day(s.at) === world.day(now) : now - s.at < v.every * 1000);
        spent.set(id, same ? { at: s.at, n: s.n + 1 } : { at: now, n: 1 });
      }
      if (v.hearts && n.hearts) warm(n, key, at, now, out);
      const teaches = [...(v.teaches || []), ...(out.heart?.teaches || [])];
      if (teaches.length) out.teaches = teaches;
      aftersOf(v).forEach((after, stage) => waiting.push({ key, verb: i, stage, due: now + after.secs * 1000, after }));
      out.friend = befriended(n, key);
      return out;
    },

    /** Where a creature stands now (its feet), for what it leaves. */
    stood(key, x, y) {
      const s = spots.get(key);
      if (s) { s.x = x; s.y = y; } else spots.set(key, { x, y });
    },

    /** What has come due: [{ key, tsid, name, clip, says, sound, left, friend, drops: [{ id, n, x, y }] }] (drops: real items to lay there). */
    due(now) {
      if (!waiting.some((w) => w.due <= now)) return [];
      const ready = waiting.filter((w) => w.due <= now).sort((a, b) => a.due - b.due);
      waiting = waiting.filter((w) => w.due > now);
      return ready.map(({ key, after }) => {
        const n = known.get(key);
        const tsid = key.split('/')[0];
        set(key, after.sets);
        const spot = spots.get(key);
        const gives = spot ? givesOf(after) : [];
        gives.forEach((g, i) => { if (g.thing) lay(tsid, g.thing, spot.x + i * 30, spot.y); });
        const drops = gives.map((g, i) => ({ id: g.item, n: g.n, x: spot.x + i * 30, y: spot.y })).filter((g) => g.id);
        return { key, tsid, name: n?.name || '', clip: after.clip, says: after.says, sound: after.sound, left: gives.find((g) => g.thing)?.thing || null, friend: Boolean(n && befriended(n, key)), ...(drops.length ? { drops } : {}) };
      });
    },

    /**
     * You, `dx` px from it (and `dy` up or down), going `speed` px a second, `dt` seconds on. Answers { clip,
     * says } when it notices you now, else null. `calm`: it is in the middle of something with you.
     */
    sense(n, key, { dx, dy = 0, speed, dt, now, calm = false }) {
      const s = sense(key);
      const level = Math.abs(dy) < Math.max(160, n.h);
      if (n.shy) {
        const close = level && Math.abs(dx) < n.shy.run;
        if (close && speed > RUN_SPEED && !calm) { mine(key).add('hiding'); s.calm = 0; } else if (mine(key).has('hiding')) {
          s.calm = !close || speed < STILL_SPEED ? s.calm + dt : 0;
          if (s.calm >= n.shy.back) mine(key).delete('hiding');
        }
      }
      if (!n.near || (n.near.once && s.done)) return null;
      const at = level && Math.abs(dx) < n.near.dist * (s.on ? 1.2 : 1) && !mine(key).has('hiding') && all(key, n.near.when);
      const fresh = at && !s.on && now - s.last >= n.near.rest * 1000;
      if (!at) s.on = false;
      if (!fresh || calm) return null;
      s.on = true;
      s.last = now;
      s.done = true;
      set(key, n.near.sets);
      const says = n.near.says.length ? n.near.says[s.turn % n.near.says.length] : '';
      s.turn += 1;
      return { clip: n.near.clip, says, friend: befriended(n, key), ...(n.near.goes ? { goes: n.near.goes } : {}) };
    },

    /** Put down what you hold, at your feet. Answers it, or null. */
    putDown({ tsid, x, y }) {
      const was = hands;
      if (was) lay(tsid, was, x, y);
      hands = null;
      return was;
    },

    /** Take a thing off the floor. Answers { took, left }, or null when it is gone. */
    pickUp(g, { tsid, x, y }) {
      const here = ground.get(tsid) || [];
      const at = here.indexOf(g);
      if (at < 0) return null;
      here.splice(at, 1);
      const left = hands && hands.id !== g.thing.id ? hands : null;
      if (left) lay(tsid, left, x, y);
      hands = g.thing;
      return { took: g.thing, left };
    },

    /** Someone is in the field guide now. */
    meet: (key) => met.add(key),
    get met() { return [...met]; },
    get pals() { return [...friends]; },
    get warm() { return [...hearts].map(([key, h]) => [key, h.n]); },

    /** What a browser keeps of it (js/map-memory.js): plain values, everything by id. */
    save() {
      const lists = (m) => Object.fromEntries([...m].map(([k, s]) => [k, [...s].filter((f) => f !== 'hiding').slice(0, SAVE.flags)]).filter(([, l]) => l.length));
      return {
        map: [...map].slice(0, SAVE.flags * 4),
        own: lists(own),
        used: [...used],
        spent: [...spent].map(([id, s]) => [id, Math.round(s.at), s.n]),
        hearts: [...hearts].map(([k, h]) => [k, h.n, h.day, ...h.told]),
        near: [...senses].filter(([, s]) => s.done).map(([k]) => k),
        hands: hands?.id || '',
        ground: Object.fromEntries([...ground].filter(([, l]) => l.length).map(([t, l]) => [t, l.slice(0, SAVE.ground).map((g) => [g.thing.id, Math.round(g.x), Math.round(g.y)])])),
        waiting: waiting.map((w) => [w.key, w.verb, w.stage, Math.round(w.due)]),
        met: [...met],
        friends: [...friends],
        ...(knocks.size ? { knocks: [...knocks] } : {}),
      };
    },

    /**
     * Take up a kept visit. Nothing in it is trusted: anyone or anything this map does not have is dropped, a
     * thing is always the map's own, and what was still to come comes when it is due (at once, if that has passed).
     */
    load(data, now) {
      if (!isObj(data)) return false;
      const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
      const rows = (v, max) => (isObj(v) ? Object.entries(v).slice(0, max) : []);
      const here = (key) => typeof key === 'string' && known.has(key);
      const verb = (id) => { const [key, i] = String(id).split('#'); return here(key) && /^\d{1,2}$/.test(i || '') ? known.get(key).verbs[Number(i)] : null; };
      const flags = (v, max) => arr(v, max).filter((f) => typeof f === 'string' && FLAG.test(f));
      for (const f of flags(data.map, SAVE.flags * 4)) map.add(f);
      for (const [key, v] of rows(data.own, SAVE.creatures)) if (here(key)) for (const f of flags(v, SAVE.flags)) if (f !== 'hiding') mine(key).add(f);
      for (const id of arr(data.used, 2000)) if (verb(id)?.once) used.add(String(id));
      for (const row of arr(data.spent, 2000)) {
        const [id, at, n] = Array.isArray(row) ? row : [];
        const v = verb(id);
        if (v?.every && Number.isFinite(at) && n > 0) spent.set(id, { at: Math.min(at, now), n: Math.min(v.times, Math.floor(n)) });
      }
      for (const row of arr(data.hearts, SAVE.creatures)) {
        const [key, n, day, ...told] = Array.isArray(row) ? row : [];
        const max = here(key) ? known.get(key).hearts?.max : 0;
        if (max && n > 0) hearts.set(key, { n: Math.min(max, Math.floor(n)), day: String(day || '').slice(0, 40), told: told.filter((x) => x >= 1 && x <= max).slice(0, 5) });
      }
      for (const key of arr(data.near, SAVE.creatures)) if (here(key)) sense(key).done = true;
      for (const row of arr(data.knocks, 12)) if (Array.isArray(row) && /^[a-z][a-z0-9-]{0,31}$/.test(String(row[0])) && row[1] > 0) knocks.set(row[0], Math.min(99, Math.floor(row[1])));
      hands = things.get(String(data.hands || '')) || null;
      for (const [tsid, l] of rows(data.ground, SAVE.streets)) {
        if (!streets?.has(tsid)) continue;
        for (const row of arr(l, SAVE.ground)) {
          const t = things.get(String(row?.[0]));
          const [x, y] = [Math.round(Number(row?.[1])), Math.round(Number(row?.[2]))];
          if (t && Math.abs(x) < 20000 && Math.abs(y) < 20000) lay(tsid, t, x, y);
        }
      }
      for (const row of arr(data.waiting, SAVE.waiting)) {
        const [key, i, stage, due] = Array.isArray(row) ? row : [];
        const after = here(key) ? aftersOf(known.get(key).verbs[i])[stage] : null;
        // Never longer away than it takes from the press, whatever the clock or the save says.
        if (after && Number.isFinite(due)) waiting.push({ key, verb: i, stage, due: Math.min(due, now + after.secs * 1000), after });
      }
      for (const key of arr(data.met, SAVE.creatures)) if (here(key)) met.add(key);
      for (const key of arr(data.friends, SAVE.creatures)) if (here(key) && known.get(key).friend) friends.add(key);
      raised = [];
      return true;
    },
  };
}

/**
 * PURE: what cannot work in a map's routines, for the maker's checks. `streets`: [{ key, creatures }]. Answers
 * [{ code, street, id, words, fix }]: CRT-004 a thing asked for that nothing gives, CRT-005 a flag waited for
 * that nothing sets, CRT-006 a verb nobody can ever do. `more`: what the rest of the map brings (js/map-real.js
 * mapCan): { things, flags, quests, recipes (Sets), real(id), badge(id) }.
 */
export function routineProblems(streets, normalise, more = {}) {
  const people = (streets || []).flatMap((s) => (s?.creatures || []).filter(isObj).map((raw) => ({ street: s.key, id: raw.id, n: normalise(raw) }))).filter((p) => !p.n.hidden);
  const given = new Set(more.things || []);
  const mapSet = new Set(more.flags || []);
  const mapOff = new Set();
  const setsOf = (n) => [...n.verbs.flatMap((v) => [...(v.sets || []), ...aftersOf(v).flatMap((a) => a.sets)]), ...(n.near?.sets || []), ...(n.swoop?.sets || []), ...(n.swoop?.foiled?.breaks?.sets || []), ...Object.values(n.long?.ways || {}).flatMap((w) => w.sets)];
  for (const { n } of people) {
    if (n.name) for (const v of n.verbs) for (const x of [v, ...aftersOf(v)]) for (const { thing } of givesOf(x)) if (thing) given.add(thing.id);
    for (const s of setsOf(n)) if (s.startsWith('map:')) mapSet.add(s.slice(4)); else if (s.startsWith('-map:')) mapOff.add(s.slice(5));
  }
  const out = [];
  for (const { street, id, n } of people) {
    const who = n.name ? `${n.name} (${id})` : `Creature ${id}`;
    const can = new Set([...setsOf(n).filter((s) => !/^-|^map:/.test(s)), ...(n.name ? ['met'] : []), ...(n.shy ? ['hiding'] : [])]);
    const say = (code, words, fix) => { if (!out.some((o) => o.id === id && o.street === street && o.words === words)) out.push({ code, street, id, words, fix }); };
    const isReal = (item) => Boolean(more.real?.(item)) && !given.has(item);
    const warms = Boolean(n.hearts) && n.verbs.some((v) => v.hearts);
    const met = (c) => {
      const [kind, what] = c.split(':');
      if (what === undefined) return can.has(c);
      if (kind === 'map') return mapSet.has(what);
      if (kind === 'has') return given.has(what) || isReal(what);
      if (kind === 'quest') return Boolean(more.quests?.has(what));
      if (kind === 'badge') return more.badge ? more.badge(what) : true;
      if (kind === 'knows') return Boolean(more.recipes?.has(what));
      if (kind === 'hearts') return warms && Number(what) <= n.hearts.max;
      return true;
    };
    const missing = (conds) => (conds || []).filter((c) => c[0] !== '!' && !met(c));
    const flagless = (where, conds) => {
      for (const c of missing(conds)) {
        const [kind, what] = c.split(':');
        if (kind === 'has' && what) say('CRT-004', `${who}: ${where} waits for you to hold "${what}", which nothing on this map gives.`, 'Let something give it, or take the condition away.');
        else if (what && ['quest', 'badge', 'knows'].includes(kind)) say('CRT-005', `${who}: ${where} waits for the ${kind === 'knows' ? 'recipe' : kind} "${what}", which this map does not have.`, `Check the spelling, or add the ${kind === 'knows' ? 'recipe' : kind}.`);
        else if (kind === 'hearts' && what) say('CRT-005', `${who}: ${where} waits for ${what} heart${what === '1' ? '' : 's'}, and it can never have that many.`, 'Give it hearts, and a verb that wins one.');
        else say('CRT-005', `${who}: ${where} needs "${c}", which nothing ${c.startsWith('map:') ? 'on this map' : 'it does'} sets.`, 'Set it on another verb, or check the spelling.');
      }
    };
    for (const v of n.verbs) {
      flagless(`"${v.label}"`, v.needs);
      const takes = takesOf(v).map((t) => t.id);
      for (const t of takes) if (!given.has(t) && !isReal(t)) say('CRT-004', `${who}: "${v.label}" takes "${t}", which nothing on this map gives.`, 'Let something give it, or take "takes" away.');
      const needs = new Set(v.needs || []);
      const clash = [...needs].find((c) => needs.has(`!${c}`));
      const held = [...new Set([...takes, ...[...needs].filter((c) => c.startsWith('has:')).map((c) => c.split(':')[1])])].filter((x) => !isReal(x));
      const otherHands = held.length > 1;
      if (clash) say('CRT-006', `${who}: "${v.label}" needs both "${clash}" and "!${clash}", so nobody can ever do it.`, 'Take one of them away.');
      else if (otherHands) say('CRT-006', `${who}: "${v.label}" asks for two things at once, and visitors hold one.`, 'Ask for one thing.');
      if (v.hearts && !n.hearts) say('CRT-005', `${who}: "${v.label}" wins a heart, but it has none to win.`, 'Give the creature hearts.');
      if (v.gone && !v.every && !v.once) say('CRT-006', `${who}: "${v.label}" makes it go away, but nothing says when it comes back.`, 'Say how often it can be done.');
      const both = takes.find((t) => needs.has(`!has:${t}`) || needs.has(`!has:${t}:1`));
      if (!clash && !otherHands && both) say('CRT-006', `${who}: "${v.label}" takes "${both}" but must not be done while holding it.`, 'Take one of them away.');
    }
    for (const m of n.moods || []) flagless('a mood', m.when);
    flagless('being there', n.when);
    if (n.near) flagless('noticing you', n.near.when);
    if (n.swoop) {
      flagless('swooping', n.swoop.when);
      if (n.swoop.foiled) flagless('being foiled', n.swoop.foiled.when);
    }
    if (n.friend && !can.has(n.friend)) say('CRT-005', `${who}: friends means "${n.friend}", which nothing it does sets.`, 'Set it on the verb that makes you friends.');
  }
  return out;
}
