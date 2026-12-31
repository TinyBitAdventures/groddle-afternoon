/**
 * LEVEL BUILDER editor: a creature's routine (js/map-routines.js) in plain words, inside its inspector
 * (js/builder/editor-creatures.js).
 *
 *   verbRoutines(ctx, ui)   one folded part a verb: what it wants first and what it says until then, what it
 *                           remembers, what changes hands, and (More) once, a sound, something later
 *   manners(ctx, ui)        one folded part for the creature: friends, noticing you, shyness, moods
 *   zoneThings(zone)        everything handed over anywhere on the map, for the lists of things
 *
 * What it remembers is typed as words with commas between, never as code:
 *   needs   petted, not asleep, holding bun, map bell rung    →  ["petted", "!asleep", "has:bun", "map:bell_rung"]
 *           holding 3 stick, started quest warm, finished quest warm  →  ["has:stick:3", "quest:warm", "quest:warm:done"]
 *           3 hearts, doing quest warm, badge fire starter, knows stew, level 5, at night  →  ["hearts:3", "quest:warm:now", ...]
 *   sets    fed, no longer hungry, map bell rung               →  ["fed", "-hungry", "map:bell_rung"]
 */
import { SWOOP_RANGES, SWOOP_SAYS } from '../map-swoop.js?v=6d79f4f5';
import { CREATURE_LIMITS } from '../map-creatures.js?v=b2214edb';
import { CONDITION, CREATURE_SOUNDS, OPENS, ROUTINE_LIMITS, ROUTINE_RANGES, SETTING, aftersOf, givesOf, isRef, takesOf, thingsOf } from '../map-routines.js?v=10922ab7';
import { asWritten, itemRows } from './editor-items.js?v=7e30cb32';

const plain = (flag) => flag.replace(/_/g, ' ');
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));

/** PURE: a word or two as a flag or an id ("Warm bun" is warm_bun), or ''. */
export const flagOf = (words) => idOf(words, 24);
function idOf(words, max) {
  return String(words || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, max).replace(/_+$/, '');
}

/** PURE: conditions, and what is remembered, as words. */
export const conditionWords = (list) => (list || []).map((c) => (c[0] === '!' ? 'not ' : '') + plain(c.replace(/^!/, '').replace(/^has:([a-z0-9_]+):(\d+)$/, 'holding $2 $1').replace(/^has:/, 'holding ').replace(/^map:/, 'map ').replace(/^quest:(.+):done$/, 'finished quest $1').replace(/^quest:(.+):now$/, 'doing quest $1').replace(/^quest:/, 'started quest ').replace(/^hearts:(\d)$/, '$1 hearts').replace(/^level:(\d+)$/, 'level $1').replace(/^time:night$/, 'at night').replace(/^time:day$/, 'by day').replace(/^(badge|skill|knows|holiday|buff):/, '$1 '))).join(', ');
export const settingWords = (list) => (list || []).map((c) => (c[0] === '-' ? 'no longer ' : '') + plain(c.replace(/^-/, '').replace(/^map:/, 'map '))).join(', ');

function parse(text, cut, mark, kinds, re) {
  const out = [];
  for (const raw of String(text || '').split(/[,\n]/)) {
    let w = raw.trim().toLowerCase();
    if (!w) continue;
    const off = cut.test(w);
    if (off) w = w.replace(cut, '');
    // Said whole: "3 hearts", "level 5", "at night".
    const whole = kinds.includes(HAS) ? WHOLE.reduce((v, [re_, to]) => v || (re_.test(w) ? w.replace(re_, to) : ''), '') : '';
    if (whole) { const v = `${off ? mark : ''}${whole}`; if (!re.test(v)) return { error: `"${raw.trim()}" is not something it can wait for.` }; if (!out.includes(v)) out.push(v); continue; }
    const kind = kinds.find((k) => k.re.test(w));
    let rest = kind ? w.replace(kind.re, '') : w;
    if (kind?.end) rest = rest.replace(/:(?:done|now)$/, '');
    // How many of a thing: "3 stick", or as it is kept, "stick:3".
    const many = kind?.counts ? /^(\d{1,2})\s+(.+)$/.exec(rest)?.slice(1) || /^(.+):(\d{1,2})$/.exec(rest)?.slice(1).reverse() : null;
    if (many) [, rest] = many;
    const flag = idOf(rest, kind?.long ? 40 : 24);
    const v = `${off ? mark : ''}${kind?.as || ''}${flag}${many && Number(many[0]) > 1 ? `:${Number(many[0])}` : ''}${kind?.end || ''}`;
    if (!flag || !re.test(v)) return { error: `"${raw.trim()}" is not something it can remember. Use a word or two, like: petted` };
    if (!out.includes(v)) out.push(v);
  }
  if (out.length > ROUTINE_LIMITS.flags) return { error: `At most ${ROUTINE_LIMITS.flags} at a time.` };
  return { list: out };
}
const MAP = { re: /^map[ :]\s*/, as: 'map:' };
const HAS = { re: /^(?:holding\s+|has:)/, as: 'has:', counts: true, long: true };
const DONE = { re: /^(?:finished quest\s+|quest:(?=[a-z0-9_]+:done$))/, as: 'quest:', end: ':done' };
const DOING = { re: /^(?:doing quest\s+|quest:(?=[a-z0-9_]+:now$))/, as: 'quest:', end: ':now' };
const OTHERS = ['badge', 'skill', 'knows', 'holiday', 'buff'].map((k) => ({ re: new RegExp(`^${k}[ :]\\s*`), as: `${k}:`, long: k !== 'knows' && k !== 'buff' }));
const WHOLE = [[/^(\d) hearts?$/, 'hearts:$1'], [/^hearts:(\d)$/, 'hearts:$1'], [/^level[ :]\s*(\d+)$/, 'level:$1'], [/^(?:at night|time:night)$/, 'time:night'], [/^(?:by day|time:day)$/, 'time:day'], [/^(round:\S+)$/, '$1']];
const BEGUN = { re: /^(?:started quest\s+|quest:)/, as: 'quest:' };
/** PURE: the words back: { list } or { error }. */
export const parseConditions = (text) => parse(text, /^(?:not\s+|!)/, '!', [HAS, DONE, DOING, BEGUN, ...OTHERS, MAP], CONDITION);
export const parseSettings = (text) => parse(text, /^(?:no longer\s+|-)/, '-', [MAP], SETTING);

/** PURE: every thing for the hands on the map, one of each: [{ id, name, pic }]. */
export function zoneThings(zone) {
  const out = new Map();
  for (const s of zone?.streets || []) for (const c of s?.street?.creatures || []) for (const { thing } of thingsOf(c)) if (thing.id && !out.has(thing.id)) out.set(thing.id, thing);
  return [...out.values()];
}

/** Which folded parts are open: the inspector is built again after every change. */
const open = new Set();
function fold(el, key, words, ...kids) {
  const d = el('details', { class: 'builder-routine', 'data-builder-routine': key, open: open.has(key) ? true : null }, el('summary', { text: words }), ...kids.flat().filter(Boolean));
  d.addEventListener('toggle', () => { if (d.open) open.add(key); else open.delete(key); });
  return d;
}

/** A thing's name and picture; `set` gets the whole thing, or null for none. */
function thingFields(ctx, ui, name, label, gives, setAll) {
  const { text, pick } = ui;
  // Only the first thing is shown here; the rest are kept.
  // Items are the list beside it (itemRows), and stay as they are.
  const all1 = [gives].flat().filter(Boolean);
  const [thing, ...rest1] = all1.filter((g) => !isRef(g));
  const others = [...rest1, ...all1.filter(isRef)];
  const set = (t) => { const all = [t, ...others].filter(Boolean); setAll(all.length > 1 ? all : all[0] || null); };
  const known = ctx.things || [];
  const make = (words) => {
    const id = flagOf(words);
    if (!words) return set(null);
    if (!id) return ctx.say('A thing\'s name starts with a letter.', 'bad');
    const same = known.find((t) => t.id === id);
    return set({ id, name: words, ...(thing?.pic || same?.pic ? { pic: thing?.pic || same.pic } : {}) });
  };
  return [
    text(`${name}-name`, label, thing?.name, ROUTINE_LIMITS.thing, make, known.length ? `Such as ${known[0].name}` : 'Such as Warm bun'),
    thing ? pick(`${name}-pic`, 'Its picture', [['', 'None: only its name'], ...(thing.pic && !ctx.arts.some((a) => a.name === thing.pic.sprite) ? [[thing.pic.sprite, ctx.words(thing.pic.sprite)]] : []), ...ctx.arts.map((a) => [a.name, a.words])], thing.pic?.sprite || '', (v) => {
      const a = ctx.arts.find((x) => x.name === v);
      const { pic: _, ...rest } = thing;
      const k = Math.min(1, 60 / Math.max(1, (Number(a?.w) || 80) / 2, (Number(a?.h) || 80) / 2));
      const side = (n) => clamp(Math.round(((Number(n) || 80) / 2) * k), ROUTINE_RANGES.pic);
      set(v ? { ...rest, pic: { sprite: v, w: side(a?.w), h: side(a?.h) } } : rest);
    }) : null,
  ];
}

/** Words it remembers: a text field that says what it could not read. */
function flagField(ctx, ui, name, label, list, words, read, set, placeholder) {
  return ui.text(name, label, words(list), 300, (v) => {
    const r = read(v);
    if (r.error) return ctx.say(r.error, 'bad');
    return set(r.list.length ? r.list : null);
  }, placeholder);
}

const with_ = (o, patch) => {
  const out = { ...o };
  for (const [k, v] of Object.entries(patch)) if (v === null || v === undefined || v === '' || v === false) delete out[k]; else out[k] = v;
  return out;
};

/** The items something gives; a thing for the hands among them stays as it is. */
const giveRows = (ctx, name, label, gives, set) => {
  const things = [gives].flat().filter((g) => g && !isRef(g));
  return itemRows(ctx, { name, label, list: givesOf({ gives }).filter((g) => g.item).map((g) => ({ id: g.item, n: g.n })), max: ROUTINE_LIMITS.gives - things.length, set: (l) => {
    const all = [...things, ...[asWritten(l)].flat().filter(Boolean)];
    set(all.length > 1 ? all : all[0] || null);
  } });
};

/** What a verb opens of the map's own: a quest, a place to make things, a shop, a secret recipe. */
function leadsTo(ctx, ui, p, v, set) {
  const zone = ctx.zone || {};
  const lists = [['offers', 'Offers the quest', zone.quests, (q) => q.title], ['make', 'Makes things at', zone.stations, (s) => s.name], ['shop', 'Opens the shop', zone.shops, (s) => s.name]];
  const secret = (zone.recipes || []).filter((r) => r?.secret);
  const buffs = zone.buffs || [];
  const has = v.buffs || [];
  /** The first it gives, and the first it takes off; more than one of each is an agent's to write. */
  const [on, off] = [has.filter((b) => b[0] !== '-'), has.filter((b) => b[0] === '-')];
  const setBuffs = (a, b) => set({ buffs: a.length || b.length ? [...a, ...b] : null });
  const named = buffs.map((b) => [b.id, b.name]);
  return [
    buffs.length || on.length ? ui.pick(`${p}-buff`, 'Gives the buff', [['', 'None'], ...named], on[0] || '', (id) => setBuffs(id ? [id, ...on.slice(1).filter((x) => x !== id)] : on.slice(1), off)) : null,
    buffs.length || off.length ? ui.pick(`${p}-unbuff`, 'Takes off the buff', [['', 'None'], ...named], (off[0] || '').slice(1), (id) => setBuffs(on, id ? [`-${id}`, ...off.slice(1).filter((x) => x !== `-${id}`)] : off.slice(1))) : null,
    ...lists.map(([k, label, list, name]) => (list?.length || v[k] ? ui.pick(`${p}-${k}`, label, [['', 'None'], ...(v[k] && !(list || []).some((x) => x.id === v[k]) ? [[v[k], `${plain(v[k])} (not on this map)`]] : []), ...(list || []).map((x) => [x.id, name(x)])], v[k] || '', (id) => set({ [k]: id })) : null)),
    secret.length || v.teaches ? ui.pick(`${p}-teaches`, 'Teaches the recipe', [['', 'None'], ...secret.map((r) => [r.id, r.name || plain(r.id)])], v.teaches?.[0] || '', (id) => set({ teaches: id ? [id, ...(v.teaches || []).slice(1)] : null })) : null,
  ];
}

export function verbRoutines(ctx, ui) {
  const { el, item, dis } = ctx;
  const { text, pick, check, num } = ui;
  const verbs = item.verbs || [];
  /** A number that may be left empty. */
  const part = (name, label, value, [lo, hi], fn, step = 1) => {
    const i = el('input', { type: 'number', name: `cr-${name}`, value: value ?? '', min: String(lo), max: String(hi), step: String(step), ...dis });
    i.addEventListener('change', () => fn(i.value === '' ? null : clamp(step === 1 ? Math.round(Number(i.value) || 0) : Number(i.value) || lo, [lo, hi]) || null));
    return ctx.field(label, i);
  };
  const clips = [['', 'Nothing special'], ...Object.keys(item.clips || {}).map((k) => [k, k])];
  const sounds = [['', 'The usual'], ...Object.entries(CREATURE_SOUNDS)];
  return verbs.map((v, i) => {
    const p = `verb${i}`;
    const set = (patch, label = 'routine') => ctx.set({ verbs: verbs.map((x, j) => (j === i ? with_(x, patch) : x)) }, label);
    const waits = Boolean(v.needs?.length || v.takes);
    const how = v.hide === 'needs' ? 'needs' : v.hide ? 'hide' : v.refuse ? 'refuse' : 'why';
    const takes = takesOf(v);
    const afters = aftersOf(v);
    const setAfters = (list) => set({ after: list.length > 1 ? [...list].sort((a, b) => a.secs - b.secs) : list[0] || null });
    const bits = [waits ? 'wants something first' : '', v.takes ? 'takes' : '', v.gives || v.maybe ? 'gives' : '', v.offers ? 'offers a quest' : '', v.make ? 'makes things' : '', v.shop ? 'a shop' : '', afters.length ? 'later' : '', v.once ? 'once' : ''].filter(Boolean);
    return fold(el, `${ctx.id}/${p}`, `Routine of "${v.label}"${bits.length ? `: ${bits.join(', ')}` : ''}`,
      flagField(ctx, ui, `${p}-needs`, 'Only when', v.needs, conditionWords, parseConditions, (needs) => set({ needs }), 'petted, not asleep, holding bun'),
      itemRows(ctx, { name: `${p}-takes`, label: 'Takes', list: takes, max: ROUTINE_LIMITS.takes, held: ctx.things, set: (l) => set({ takes: asWritten(l) }) }),
      waits ? pick(`${p}-how`, 'Until then', [['why', 'It is greyed, with a reason'], ['refuse', 'You can try, and are told off'], ['hide', 'It is not on the menu'], ['needs', 'It is not on the menu, but greyed once only an item is missing']], how, (h) => set({ hide: h === 'hide' ? true : h === 'needs' ? 'needs' : null, why: ['why', 'needs'].includes(h) ? v.why || v.refuse?.says : null, refuse: h === 'refuse' ? v.refuse || { says: v.why || 'Not yet.' } : null })) : null,
      waits && ['why', 'needs'].includes(how) ? text(`${p}-why`, 'The reason', v.why, ROUTINE_LIMITS.why, (why) => set({ why }), 'Give it some love first.') : null,
      waits && how === 'refuse' ? text(`${p}-refuse`, 'It says', v.refuse?.says, CREATURE_LIMITS.line, (says) => set({ refuse: says || v.refuse?.clip ? with_(v.refuse, { says }) : null }), 'Hands off until we are introduced.') : null,
      waits && how === 'refuse' ? pick(`${p}-refuse-clip`, 'And plays', clips, v.refuse?.clip || '', (clip) => set({ refuse: with_(v.refuse, { clip }) })) : null,
      flagField(ctx, ui, `${p}-sets`, 'Then it remembers', v.sets, settingWords, parseSettings, (sets) => set({ sets }), 'petted, no longer hungry'),
      giveRows(ctx, `${p}-gives`, 'Gives', v.gives, (gives) => set({ gives })),
      itemRows(ctx, { name: `${p}-maybe`, label: 'And now and then', list: (v.maybe || []).map((m) => ({ ...m, n: m.n || 1 })), max: ROUTINE_LIMITS.maybe, chance: true, set: (maybe) => set({ maybe: maybe.length ? maybe : null }) }),
      fold(el, `${ctx.id}/${p}/work`, `Work and pay${v.every ? ': now and again' : ''}`,
        el('div', { class: 'builder-grid' },
          part(`${p}-secs`, 'How long (seconds)', v.secs, ROUTINE_RANGES.bar, (secs) => set({ secs }), 0.1), part(`${p}-energy`, 'Energy (minus costs)', v.energy, ROUTINE_RANGES.energy, (energy) => set({ energy })),
          part(`${p}-mood`, 'Mood', v.mood, ROUTINE_RANGES.mood, (mood) => set({ mood })), part(`${p}-img`, 'iMG', v.img, ROUTINE_RANGES.img, (img) => set({ img })), part(`${p}-currants`, 'Pays (currants)', v.currants, ROUTINE_RANGES.currants, (currants) => set({ currants: currants || null }))),
        pick(`${p}-every`, 'Can be done', [['', 'As often as you like'], ['day', 'So many times each game day'], ['secs', 'So many times, then a rest']], v.every === 'day' ? 'day' : v.every ? 'secs' : '', (k) => set({ every: k === 'secs' ? 300 : k || null, ...(k ? {} : { times: null, gone: null }) })),
        v.every ? el('div', { class: 'builder-grid' }, part(`${p}-times`, 'Times', v.times || 1, ROUTINE_RANGES.times, (times) => set({ times })), v.every === 'day' ? null : part(`${p}-rest`, 'Rest (seconds)', v.every, ROUTINE_RANGES.every, (every) => set({ every: every || 60 }))) : null,
        v.every || v.once ? check(`${p}-gone`, v.gone, v.every ? 'Used up, it goes away until it can be done again' : 'Once done, it goes away for good', (gone) => set({ gone })) : null,
        item.hearts ? check(`${p}-hearts`, v.hearts, 'Wins a heart (one a game day at most)', (on) => set({ hearts: on ? 1 : null })) : null),
      ...leadsTo(ctx, ui, p, v, set),
      fold(el, `${ctx.id}/${p}/more`, 'More',
        ...thingFields(ctx, ui, `${p}-gives`, 'Puts a thing in your hands (not the pack)', v.gives, (gives) => set({ gives })),
        text(`${p}-tip`, 'Small line under the menu', v.tip, ROUTINE_LIMITS.tip, (tip) => set({ tip })),
        pick(`${p}-sound`, 'Sound', sounds, v.sound || '', (sound) => set({ sound })),
        pick(`${p}-pose`, 'Meanwhile you', [['', 'Stand there'], ['sit', 'Sit down with it'], ['nap', 'Lie down and nap']], v.pose || '', (pose) => set({ pose })),
        check(`${p}-once`, v.once, 'Works only once a visit', (once) => set({ once })),
        pick(`${p}-open`, 'Opens', [['', 'Nothing'], ...OPENS.map((k) => [k, { journal: 'The journal', map: 'The Map', quests: 'The quest log' }[k]])], v.open || '', (open_) => set({ open: open_ })),
        check(`${p}-cancel`, v.cancel, 'Calls off whatever was still to come from this creature', (cancel) => set({ cancel })),
        check(`${p}-after`, afters.length, 'Something happens later', (on) => setAfters(on ? [{ secs: 20 }] : [])),
        ...afters.flatMap((after, k) => {
          const q = k ? `${p}-after${k}` : `${p}-after`;
          const later = (patch) => setAfters(afters.map((x, j) => (j === k ? with_(x, patch) : x)));
          return [
            el('div', { class: 'builder-grid' }, num(`${q}-secs`, 'After (seconds)', after.secs, (n) => later({ secs: clamp(n, ROUTINE_RANGES.secs) }), { min: '1', max: '600' })),
            text(`${q}-says`, 'It says then', after.says, CREATURE_LIMITS.line, (says) => later({ says }), 'I made you this.'),
            pick(`${q}-clip`, 'And plays', clips, after.clip || '', (clip) => later({ clip })),
            flagField(ctx, ui, `${q}-sets`, 'And remembers', after.sets, settingWords, parseSettings, (sets) => later({ sets }), 'laid an egg'),
            giveRows(ctx, `${q}-gives`, 'Leaves at its feet', after.gives, (gives) => later({ gives })),
            ...thingFields(ctx, ui, `${q}-gives`, 'Or a thing for the hands', after.gives, (gives) => later({ gives })),
          ];
        }),
        afters.length && afters.length < ROUTINE_LIMITS.afters ? check(`${p}-after-more`, false, 'And something after that', () => setAfters([...afters, { secs: clamp(afters.at(-1).secs + 10, ROUTINE_RANGES.secs) }])) : null),
      dis.disabled ? null : el('p', { class: 'builder-sub', text: 'Words are up to you, with commas between. "holding bun" is what they carry, "map bell rung" is remembered by the whole map.' }));
  });
}

export function manners(ctx, ui) {
  const { el, item } = ctx;
  const { text, pick, area, check, num } = ui;
  const key = `${ctx.id}/manners`;
  const put = (k, v, label = k) => (v && Object.keys(v).length ? ctx.set({ [k]: v }, label) : ctx.unset([k], label));
  const clips = [['', 'As usual'], ...Object.keys(item.clips || {}).map((k) => [k, k])];
  const lines = (v, max) => { const out = v.split('\n').map((l) => l.trim().slice(0, CREATURE_LIMITS.line)).filter(Boolean).slice(0, max); return out.length ? out : null; };
  const { near, shy, swoop } = item;
  const moods = item.moods || [];
  const setMood = (i, patch) => put('moods', moods.map((m, j) => (j === i ? with_(m, patch) : m)), 'mood');
  const bits = [item.hearts ? 'has hearts' : '', item.friend ? 'can be a friend' : '', near ? 'notices you' : '', shy ? 'shy' : '', swoop ? 'swoops' : '', item.long ? 'has a long body' : '', moods.length ? `${moods.length} mood${moods.length === 1 ? '' : 's'}` : ''].filter(Boolean);
  return fold(el, key, `Manners and moods${bits.length ? `: ${bits.join(', ')}` : ''}`,
    text('friend', 'You are friends once it remembers', item.friend ? plain(item.friend) : '', 24, (v) => (flagOf(v) ? ctx.set({ friend: flagOf(v) }, 'friend') : ctx.unset(['friend'], 'friend')), 'trusts you'),
    check('hearts', item.hearts, 'It has hearts to win', (on) => put('hearts', on ? { max: 3 } : null)),
    item.hearts ? [
      num('hearts-max', 'How many', item.hearts.max || 3, (n) => put('hearts', { ...item.hearts, max: clamp(Math.round(n), [1, ROUTINE_LIMITS.hearts]) }), { min: '1', max: String(ROUTINE_LIMITS.hearts) }),
      ...Array.from({ length: item.hearts.max || 3 }, (_, k) => k + 1).map((n) => {
        const at = item.hearts.at || [];
        const h = at.find((x) => x.n === n) || { n };
        const setAt = (patch) => {
          const next = with_(h, patch);
          const rest = at.filter((x) => x.n !== n);
          const list = (Object.keys(next).length > 1 ? [...rest, next] : rest).sort((a, b) => a.n - b.n);
          put('hearts', with_(item.hearts, { at: list.length ? list : null }));
        };
        return fold(el, `${key}/heart${n}`, `Heart ${n}${Object.keys(h).length > 1 ? ': brings something' : ''}`,
          text(`heart${n}-says`, 'It says', h.says, CREATURE_LIMITS.line, (says) => setAt({ says }), 'You are all right, you are.'),
          giveRows(ctx, `heart${n}-gives`, 'And gives', h.gives, (gives) => setAt({ gives })),
          flagField(ctx, ui, `heart${n}-sets`, 'And remembers', h.sets, settingWords, parseSettings, (sets) => setAt({ sets }), 'map gate open'));
      }),
      item.verbs?.some((v) => v.hearts) ? null : el('p', { class: 'builder-sub', text: 'Now let one of its verbs win a heart: open the verb, then Work and pay.' }),
    ] : null,
    check('near', near, 'Notices you walking up', (on) => put('near', on ? { dist: 180 } : null)),
    near ? [
      el('div', { class: 'builder-grid' }, num('near-dist', 'Within (px)', near.dist, (v) => put('near', { ...near, dist: clamp(v, ROUTINE_RANGES.dist) })), num('near-rest', 'At most every (s)', near.rest ?? 25, (v) => put('near', { ...near, rest: clamp(v, ROUTINE_RANGES.nearRest) }))),
      area('near-says', 'And says (a line each, in turn)', (near.says || []).join('\n'), 2, (v) => put('near', with_(near, { says: lines(v, ROUTINE_LIMITS.nearSays) }))),
      pick('near-clip', 'And plays', clips, near.clip || '', (clip) => put('near', with_(near, { clip }))),
      flagField(ctx, ui, 'near-when', 'Only when', near.when, conditionWords, parseConditions, (when) => put('near', with_(near, { when })), 'holding bun'),
    ].flat() : null,
    check('shy', shy, 'Shy: hides from anyone who runs about', (on) => put('shy', on ? { run: 260, back: 3 } : null)),
    shy ? [
      el('div', { class: 'builder-grid' }, num('shy-run', 'Running within (px)', shy.run, (v) => put('shy', { ...shy, run: clamp(v, ROUTINE_RANGES.run) })), num('shy-back', 'Back after (s standing still)', shy.back ?? 3, (v) => put('shy', { ...shy, back: clamp(v, ROUTINE_RANGES.back) }))),
      pick('shy-hide', 'Hides by', [['', 'Slipping out of sight'], ...clips.slice(1).map(([v, w]) => [v, `Playing ${w}, and staying like that`])], shy.hide || '', (hide) => put('shy', with_(shy, { hide }))),
    ] : null,
    check('swoop', swoop, 'Swoops at people, again and again', (on) => put('swoop', on ? { range: 600, every: [4, 9], mood: -2 } : null)),
    swoop ? [
      el('div', { class: 'builder-grid' },
        num('swoop-range', 'Within (px)', swoop.range ?? 600, (v) => put('swoop', { ...swoop, range: clamp(v, SWOOP_RANGES.range) })), num('swoop-speed', 'Speed (px a second)', swoop.speed ?? 420, (v) => put('swoop', { ...swoop, speed: clamp(v, SWOOP_RANGES.speed) })),
        ...[0, 1].map((i) => num(`swoop-every-${i}`, i ? 'And at most (s)' : 'Every, at least (s)', (swoop.every || [4, 9])[i], (v) => put('swoop', { ...swoop, every: (swoop.every || [4, 9]).map((x, k) => (k === i ? clamp(v, SWOOP_RANGES.every) : x)).sort((x, y) => x - y) }))),
        num('swoop-energy', 'A peck costs energy (0 or less)', swoop.energy ?? 0, (v) => put('swoop', with_(swoop, { energy: Math.round(clamp(v, SWOOP_RANGES.energy)) || null }))), num('swoop-mood', 'And mood (0 or less)', swoop.mood ?? 0, (v) => put('swoop', with_(swoop, { mood: Math.round(clamp(v, SWOOP_RANGES.mood)) || null })))),
      pick('swoop-clip', 'Plays on the way', clips, swoop.clip || '', (clip) => put('swoop', with_(swoop, { clip }))),
      area('swoop-says', 'Says as it lands (a line each, in turn)', (swoop.says || []).join('\n'), 2, (v) => put('swoop', with_(swoop, { says: lines(v, SWOOP_SAYS) }))),
      flagField(ctx, ui, 'swoop-when', 'Only when', swoop.when, conditionWords, parseConditions, (when) => put('swoop', with_(swoop, { when })), 'not map cured'),
      flagField(ctx, ui, 'swoop-foiled', 'Bounces off while', swoop.foiled?.when, conditionWords, parseConditions, (when) => put('swoop', with_(swoop, { foiled: when ? { ...(swoop.foiled || {}), when } : null })), 'buff helmet'),
      swoop.foiled ? area('swoop-foiled-says', 'And then says', (swoop.foiled.says || []).join('\n'), 2, (v) => put('swoop', with_(swoop, { foiled: with_(swoop.foiled, { says: lines(v, SWOOP_SAYS) }) }))) : null,
      swoop.foiled?.when?.some((c) => c.startsWith('wearing:')) ? num('swoop-lasts', 'What they wear breaks after (knocks; 0: never)', swoop.foiled.lasts ?? 0, (v) => { const { lasts, breaks, ...rest } = swoop.foiled; put('swoop', { ...swoop, foiled: v >= 1 ? { ...rest, lasts: Math.round(clamp(v, SWOOP_RANGES.lasts)), breaks: breaks || {} } : rest }); }) : null,
      swoop.foiled?.lasts ? area('swoop-breaks-says', 'Said as it breaks (a line each, any of them)', (swoop.foiled.breaks?.says || []).join('\n'), 2, (v) => put('swoop', { ...swoop, foiled: { ...swoop.foiled, breaks: with_(swoop.foiled.breaks || {}, { says: lines(v, SWOOP_SAYS) }) } })) : null,
      swoop.foiled?.lasts ? flagField(ctx, ui, 'swoop-breaks-sets', 'And then set', swoop.foiled.breaks?.sets, settingWords, parseSettings, (sets) => put('swoop', { ...swoop, foiled: { ...swoop.foiled, breaks: with_(swoop.foiled.breaks || {}, { sets }) } }), 'map broken') : null,
      text('swoop-at', 'Goes for this one too (its id)', swoop.at || '', 20, (v) => put('swoop', with_(swoop, { at: v || null })), 'creature_3'),
      swoop.at ? text('swoop-hit', 'Which then plays its clip', swoop.hit || '', 24, (v) => put('swoop', with_(swoop, { hit: v || null })), 'duck') : null,
      check('swoop-sitting', swoop.sitting, 'Even when they are sitting or lying down', (on) => put('swoop', with_(swoop, { sitting: on || null }))),
    ].flat() : null,
    moods.map((m, i) => fold(el, `${key}/mood${i}`, `Mood ${i + 1}: when ${conditionWords(m.when) || '?'}`,
      flagField(ctx, ui, `mood${i}-when`, 'When', m.when, conditionWords, parseConditions, (when) => (when ? setMood(i, { when }) : put('moods', moods.filter((_, j) => j !== i), 'mood')), 'Empty it to take the mood away'),
      area(`mood${i}-says`, 'Says, when greeted (a line each)', (m.says || []).join('\n'), 2, (v) => setMood(i, { says: lines(v, CREATURE_LIMITS.says) })),
      text(`mood${i}-about`, 'Under its name', m.about, CREATURE_LIMITS.about, (about) => setMood(i, { about }), 'As usual'),
      pick(`mood${i}-idle`, 'Stands in', clips, m.idle || '', (idle) => setMood(i, { idle })),
      pick(`mood${i}-refuse`, 'Turns things down in', clips, m.refuse || '', (refuse) => setMood(i, { refuse })),
      check(`mood${i}-still`, m.still, 'Stays where it is', (still) => setMood(i, { still })))),
    moods.length < ROUTINE_LIMITS.moods ? text('mood-new', 'Add a mood, for when', '', 200, (v) => {
      const r = parseConditions(v);
      if (r.error) return ctx.say(r.error, 'bad');
      if (!r.list.length) return null;
      open.add(`${key}/mood${moods.length}`);
      return put('moods', [...moods, { when: r.list }], 'mood');
    }, moods.length ? 'asleep' : 'not trusts you') : null,
    moods.length > 1 ? el('p', { class: 'builder-sub', text: 'The first mood that fits is the one it is in.' }) : null);
}
