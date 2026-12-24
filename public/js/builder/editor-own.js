/**
 * LEVEL BUILDER editor: the map's own quests, items, recipes, shops, badges and buffs (js/map-real.js), one window with a
 * page of each. Every change is an op (quest.set, item.set, ... and their removes, journal.set), so undo, autosave
 * and an agent's edits work as for all else.
 *
 * ctx: { el, btn, field, root, say, session(), arts(), words(name), artUrl(name), finder, commit(ops, label) }.
 */
import { ANY, GIANTS, JOURNAL_NAME, MAP_EVENTS, REAL_KINDS, REAL_LIMITS, REAL_RANGES, REAL_WORDS, worthOf, BUY_BACK } from '../map-real.js?v=51b39fe5';
import { takesOf } from '../map-routines.js?v=6804c889';
import { itemButton, itemRows } from './editor-items.js?v=3f861b59';
import { newId, whenChips } from './editor-quests.js?v=df5396f1';
import { parseSettings, settingWords } from './editor-routine.js?v=4aa264f0';

/** The pages, in the order somebody would fill them in, and what each is for. */
const PAGES = Object.freeze([
  ['quest', 'Quests', 'Things to do. Visitors get them on a card, find them in their quest log (Q) and in your map\'s journal, and are paid when they finish.'],
  ['item', 'Items', 'Things of your own that go in a visitor\'s pack. Give them a worth, so they can be sold and donated, and something to be used for.'],
  ['recipe', 'Recipes', 'What can be made from what, and where. A creature opens the place with one of its verbs.'],
  ['shop', 'Shops', 'What a creature sells, in the game\'s own store window. It buys from visitors too.'],
  ['badge', 'Badges', 'A picture to earn. A quest gives it.'],
  ['buff', 'Buffs', 'What can come over a visitor for a while: sticky, brave, smelling of lion. A creature\'s verb gives it or washes it off, it shows with the game\'s own buffs, and others can wait for it.'],
]);
const FIRST = Object.freeze({ quest: 'Something to Burn', item: 'Pine cone', recipe: '', shop: 'Marten\'s Stump', badge: 'Fire Starter', station: 'Camp kitchen', buff: 'Sticky' });
const COUNTING = Object.freeze({ '': 'Nothing special', item: 'They have so many at once', make: 'They make', sell: 'They sell', donate: 'They donate at a shrine', event: 'They do, anywhere on the map', flag: 'The map is told, so many times' });
const plain = (id) => String(id).replace(/_/g, ' ');

/** PURE: one of the map's own without its empty parts. */
export function tidy(v) {
  if (Array.isArray(v)) return v.map(tidy);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]).filter(([, x]) => x !== '' && x !== null && x !== undefined && x !== false && !(Array.isArray(x) && !x.length) && !(typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length)));
}

export function ownDialog(ctx) {
  const { el, btn, field } = ctx;
  const [L, W, R] = [REAL_LIMITS, REAL_WORDS, REAL_RANGES];
  const open = new Set();
  let page = 'quest';
  const zone = () => ctx.session()?.zone || {};
  const all = (kind) => zone()[REAL_KINDS[kind]] || [];

  const tabs = el('div', { role: 'tablist', class: 'builder-row builder-wrap', 'aria-label': 'Quests and items' }, ...PAGES.map(([k, words]) => btn(words, { role: 'tab', class: 'builder-mini', id: `own-tab-${k}`, 'data-builder-own-tab': k, 'aria-controls': 'own-page', onclick: () => { page = k; render(); } })));
  tabs.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    page = PAGES[(PAGES.findIndex(([k]) => k === page) + step + PAGES.length) % PAGES.length][0];
    render();
    tabs.querySelector(`#own-tab-${page}`).focus();
  });
  const list = el('div', { class: 'builder-quests', id: 'own-page', role: 'tabpanel' });
  const said = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite' });
  const dialog = el('dialog', { class: 'builder-dialog builder-dialog-wide', 'aria-labelledby': 'builder-own-title', 'data-builder-own-dialog': '' },
    el('h2', { id: 'builder-own-title', text: 'Quests and items' }), tabs, list, said,
    el('form', { method: 'dialog', class: 'builder-row' }, el('span', { class: 'builder-sub', text: 'All of it is real while your map is played, and none of it leaves the map.' }), el('button', { class: 'builder-btn', text: 'Close' })));
  ctx.root.append(dialog);
  const run = (op, label) => { ctx.commit([op], label); render(); };
  const put = (kind, v) => run({ op: `${kind}.set`, [kind]: tidy(v) }, kind);

  // —— Fields ——
  const text = (name, label, value, max, fn, placeholder = '') => {
    const long = max > 100;
    const i = el(long ? 'textarea' : 'input', { ...(long ? { rows: '2' } : { type: 'text', value: value || '' }), name, maxlength: String(max), placeholder, autocomplete: 'off' });
    if (long) i.value = value || '';
    i.addEventListener('change', () => fn(i.value.trim().replace(/\s*\n\s*/g, ' ')));
    return field(label, i);
  };
  const number = (name, label, value, [lo, hi], fn, placeholder = '0') => {
    const i = el('input', { type: 'number', name, value: value ?? '', min: String(lo), max: String(hi), step: '1', placeholder });
    i.addEventListener('change', () => fn(i.value === '' ? null : Math.max(lo, Math.min(hi, Math.round(Number(i.value) || 0)))));
    return field(label, i);
  };
  const pick = (name, label, options, value, fn) => {
    const s = el('select', { name }, ...options.map(([v, w]) => el('option', { value: v, selected: v === value ? true : null, text: w })));
    s.addEventListener('change', () => fn(s.value));
    return field(label, s);
  };
  const check = (name, words, on, fn) => {
    const i = el('input', { type: 'checkbox', name, checked: on ? true : null });
    i.addEventListener('change', () => fn(i.checked));
    return el('label', { class: 'builder-check' }, i, ` ${words}`);
  };
  const grid = (...kids) => el('div', { class: 'builder-grid' }, ...kids.filter(Boolean));
  const heading = (words) => el('h3', { class: 'builder-h3', text: words });
  const items = () => ({ el, field, dis: {}, zone: zone(), finder: ctx.finder });
  /** One of the maker's pictures, at a size that fits `side` px. */
  const picOf = (name, side) => {
    const a = ctx.arts().find((x) => x.name === name);
    const [w, h] = [Number(a?.w) || 96, Number(a?.h) || 96];
    const k = Math.min(0.5, side / Math.max(w, h));
    return { sprite: name, w: Math.max(4, Math.round(w * k)), h: Math.max(4, Math.round(h * k)) };
  };
  const picture = (name, pic, side, fn, none = false) => pick(name, 'Picture', [...(none ? [['', 'None']] : []), ...(pic && !ctx.arts().some((a) => a.name === pic.sprite) ? [[pic.sprite, ctx.words(pic.sprite)]] : []), ...ctx.arts().map((a) => [a.name, a.words])], pic?.sprite || '', (v) => fn(v ? picOf(v, side) : null));
  const portion = (g) => (g ? takesOf({ takes: g }) : []);

  function part(kind, v, words, ...kids) {
    const key = `${kind}/${v.id}`;
    const box = el('details', { class: 'builder-routine', 'data-builder-own': key, open: open.has(key) ? true : null }, el('summary', { text: words }), ...kids.flat().filter(Boolean),
      el('div', { class: 'builder-row' }, btn('Take it out', { class: 'builder-mini', 'data-builder-own-remove': key, onclick: () => run({ op: `${kind}.remove`, id: v.id }, kind) })));
    box.addEventListener('toggle', () => { if (box.open) open.add(key); else open.delete(key); });
    return box;
  }

  // —— One of each ——
  const beats = (name, label, list1, max, set, placeholder, hint) => el('fieldset', { class: 'builder-fieldset' }, el('legend', { text: label }),
    ...list1.map((b, i) => grid(text(`${name}-says${i}`, `Says (${i + 1})`, b.says, W.offerSays, (says) => set(says ? list1.map((x, j) => (j === i ? { ...x, says } : x)) : list1.filter((_, j) => j !== i))),
      text(`${name}-answer${i}`, i === list1.length - 1 ? hint : 'Button', b.answer, W.offerAnswer, (answer) => set(list1.map((x, j) => (j === i ? { ...x, answer } : x)))))),
    list1.length < max ? text(`${name}-new`, list1.length ? 'And then says' : 'Says', '', W.offerSays, (says) => says && set([...list1, { says }]), placeholder) : null);

  function quest(q) {
    const set = (patch) => put('quest', { ...q, ...patch });
    const [done, pays] = [q.done || {}, q.rewards || {}];
    const setDone = (patch) => set({ done: { ...done, ...patch } });
    const setPays = (patch) => set({ rewards: { ...pays, ...patch } });
    const setStep = (i, patch) => set({ steps: q.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
    const chips = items();
    const givers = (zone().streets || []).flatMap((r) => (r.street?.creatures || []).filter((c) => (c.verbs || []).some((v) => v.offers === q.id)).map((c) => c.name || c.id));
    const counter = (s, i) => {
      const kind = ['item', 'make', 'sell', 'donate', 'event', 'flag'].find((k) => s.count?.[k] !== undefined) || '';
      const what = kind ? s.count[kind] : '';
      const n = s.count?.n || 1;
      const setCount = (v) => setStep(i, { count: v ? { [kind]: v, n } : null });
      const first = { item: all('item')[0]?.id || 'plank', make: all('recipe')[0]?.id || all('item')[0]?.id || 'plank', sell: ANY, donate: ANY, event: 'npc_piggy:pet', flag: 'something' };
      const name = `${q.id}-what${i}`;
      const recipe = kind === 'make' && all('recipe').some((r) => r.id === what);
      return grid(
        pick(`${q.id}-count${i}`, 'Counting', Object.entries(COUNTING), kind, (k) => setStep(i, { count: k ? { [k]: first[k], n } : null })),
        kind ? number(`${q.id}-n${i}`, 'How many', n, R.n, (v) => setStep(i, { count: { [kind]: what, n: v || 1 } })) : null,
        kind === 'event' ? pick(name, 'What they do', [...(MAP_EVENTS[what] ? [] : [[what, what]]), ...Object.entries(MAP_EVENTS)], what, setCount) : null,
        kind === 'flag' ? text(name, 'What the map is told', plain(what), 24, (v) => { const r = parseSettings(`map ${v}`); if (r.list?.length) setCount(r.list[0].slice(4)); }, 'bell rung') : null,
        kind === 'make' ? field('What', el('div', { class: 'builder-row' }, itemButton(items(), { name, label: 'What they make', id: recipe ? all('recipe').find((r) => r.id === what).gives?.id || portion(all('recipe').find((r) => r.id === what).gives)[0]?.id : what, set: setCount }))) : null,
        ['item', 'sell', 'donate'].includes(kind) ? field('What', el('div', { class: 'builder-row' }, itemButton(items(), { name, label: 'What', id: what, any: kind !== 'item', set: setCount }))) : null);
    };
    return part('quest', q, `${q.title} (${q.steps.length} step${q.steps.length === 1 ? '' : 's'})`,
      el('p', { class: 'builder-sub', text: givers.length ? `Offered by ${givers.join(', ')}.` : q.start?.length ? 'It asks by itself once it can start.' : 'Nobody offers it yet: pick a creature on the street, open one of its verbs, and choose this quest under Offers.' }),
      text(`${q.id}-title`, 'Title', q.title, W.questTitle, (title) => title && set({ title })),
      text(`${q.id}-about`, 'What it is about (in the quest log)', q.about, W.questAbout, (about) => set({ about }), 'The fire pit is cold. Everybody is pretending it is not.'),
      text(`${q.id}-from`, 'Who asks', q.from, W.questFrom, (from) => set({ from }), 'Fern'),
      beats(`${q.id}-offer`, 'What they say first', q.offer || [], L.offer, (offer) => set({ offer }), 'Do not mind me. I am only frozen.', 'Button that accepts'),
      whenChips(chips, { name: `${q.id}-start`, label: 'It can start once', when: q.start, none: 'At any time', set: (start) => set({ start }) }),
      check(`${q.id}-repeat`, 'It can be done again every game day', q.repeat === 'day', (on) => set({ repeat: on ? 'day' : null })),
      heading('Steps'),
      ...q.steps.map((s, i) => el('fieldset', { class: 'builder-fieldset', 'data-builder-step': String(i) }, el('legend', { text: `Step ${i + 1}` }),
        text(`${q.id}-step${i}`, 'What to do', s.text, W.stepText, (v) => v && setStep(i, { text: v })),
        counter(s, i),
        whenChips(chips, { name: `${q.id}-when${i}`, label: s.count ? 'And only once' : 'It is done once', when: s.when, none: s.count ? 'Counting is enough' : 'Nothing yet', set: (when) => setStep(i, { when }) }),
        q.steps.length > 1 ? btn('Take this step out', { class: 'builder-mini', onclick: () => set({ steps: q.steps.filter((_, j) => j !== i) }) }) : null)),
      q.steps.length < L.steps ? text(`${q.id}-step-new`, 'Add a step', '', W.stepText, (v) => v && set({ steps: [...q.steps, { text: v }] }), 'Light the fire') : null,
      heading('When it is finished'),
      beats(`${q.id}-done`, 'What they say then', done.says || [], L.closing, (says) => setDone({ says }), 'Oh. Oh, that is nice.', 'Button'),
      grid(...[['img', 'iMG'], ['currants', 'Currants'], ['mood', 'Mood'], ['energy', 'Energy']].map(([k, w]) => number(`${q.id}-${k}`, w, pays[k], R[k], (v) => setPays({ [k]: v })))),
      grid(pick(`${q.id}-giant`, 'Favor with', [['', 'No Giant'], ...GIANTS.map((g) => [g, g === 'ti' ? 'Tii' : g[0].toUpperCase() + g.slice(1)])], pays.favor?.giant || '', (giant) => setPays({ favor: giant ? { giant, points: pays.favor?.points || 5 } : null })),
        pays.favor ? number(`${q.id}-favor`, 'How much', pays.favor.points, R.favor, (points) => setPays({ favor: { ...pays.favor, points: points || 5 } })) : null,
        pick(`${q.id}-badge`, 'A badge', [['', all('badge').length ? 'None' : 'None: the map has no badges yet'], ...all('badge').map((b) => [b.id, b.name])], pays.badge || '', (badge) => setPays({ badge })),
        zone().wardrobe?.length ? pick(`${q.id}-wear`, 'It lends an outfit', [['', 'None'], ...zone().wardrobe.map((o) => [o.id, o.name])], done.wear || '', (wear) => setDone({ wear })) : null),
      itemRows(items(), { name: `${q.id}-gives`, label: 'Hands over', list: (pays.items || []).flatMap(portion), max: L.rewardItems, set: (v) => setPays({ items: v }) }),
      teaches(`${q.id}-teaches`, pays.recipes, (recipes) => setPays({ recipes })),
      text(`${q.id}-sets`, 'The map remembers', settingWords(done.sets), 200, (v) => {
        const r = parseSettings(v.split(',').map((w) => w.trim()).filter(Boolean).map((w) => (/^(?:no longer\s+)?map[ :]/i.test(w) ? w : w.replace(/^(no longer\s+)?/i, '$1map '))).join(','));
        if (r.error) { said.textContent = r.error; return; }
        setDone({ sets: r.list });
      }, 'bridge open'));
  }

  function teaches(name, has, set) {
    const list1 = has || [];
    const secret = all('recipe').filter((r) => r.secret && !list1.includes(r.id));
    if (!secret.length && !list1.length) return null;
    const called = (id) => { const r = all('recipe').find((x) => x.id === id); return r?.name || (r ? itemName(portion(r.gives)[0]?.id) : plain(id)); };
    return el('div', {}, secret.length && list1.length < L.rewardRecipes ? pick(name, 'Teaches a secret recipe', [['', 'None'], ...secret.map((r) => [r.id, called(r.id)])], '', (id) => id && set([...list1, id])) : null,
      el('div', { class: 'builder-row builder-wrap' }, ...list1.map((id) => btn(`${called(id)} ×`, { class: 'builder-chip', 'aria-label': `No longer teaches ${called(id)}`, onclick: () => set(list1.filter((x) => x !== id)) }))));
  }

  const itemName = (id) => all('item').find((i) => i.id === id)?.name || plain(id || '');

  function item(i) {
    const set = (patch) => put('item', { ...i, ...patch });
    const eat = i.eat;
    const sells = Math.round((i.cost || 0) * BUY_BACK);
    return part('item', i, `${i.name}${i.cost ? ` (worth ${i.cost})` : ''}`,
      grid(text(`${i.id}-name`, 'Name', i.name, W.itemName, (name) => name && set({ name })), text(`${i.id}-plural`, 'More than one', i.plural, W.itemName, (plural) => set({ plural }), `${i.name}s`)),
      text(`${i.id}-about`, 'About it', i.about, W.itemAbout, (about) => set({ about }), 'Snaps nicely.'),
      grid(picture(`${i.id}-pic`, i.pic, 48, (pic) => set({ pic })), number(`${i.id}-stack`, 'How many to a slot', i.stack, R.stack, (stack) => set({ stack }), '50'), number(`${i.id}-cost`, 'Worth (currants)', i.cost, R.cost, (cost) => set({ cost }))),
      el('p', { class: 'builder-sub', text: i.cost ? `A shop gives ${sells} for one; a shrine gives ${Math.round(i.cost)} favor for ten.` : 'With no worth it can\'t be sold, and a shrine gives nothing for it.' }),
      check(`${i.id}-keep`, 'A keepsake: it can\'t be dropped, sold or given away', i.keep, (keep) => set({ keep })),
      pick(`${i.id}-eat`, 'It can be', [['', 'Neither eaten nor drunk'], ['Eat', 'Eaten'], ['Drink', 'Drunk']], eat?.verb || '', (verb) => set({ eat: verb ? { energy: 10, ...eat, verb } : null })),
      eat ? grid(number(`${i.id}-energy`, 'Energy', eat.energy, R.eatEnergy, (energy) => set({ eat: { ...eat, energy } })), number(`${i.id}-mood`, 'Mood', eat.mood, R.eatMood, (mood) => set({ eat: { ...eat, mood } })), number(`${i.id}-img`, 'iMG', eat.img, R.eatImg, (img) => set({ eat: { ...eat, img } }))) : null,
      eat ? text(`${i.id}-says`, 'What they think of it', eat.says, W.eatSays, (says) => set({ eat: { ...eat, says } }), 'Gooey, golden and gone.') : null);
  }

  function recipe(r) {
    const set = (patch) => put('recipe', { ...r, ...patch });
    const own = new Map(all('item').map((i) => [i.id, { cost: Number(i.cost) || 0 }]));
    const [takes, gives] = [r.takes.flatMap(portion), portion(r.gives)];
    const sum = (l) => l.reduce((n, g) => n + worthOf(own, g.id) * (g.n || 1), 0);
    const [into, made] = [sum(takes), sum(gives)];
    return part('recipe', r, `${r.name || itemName(gives[0]?.id)} (at ${all('station').find((s) => s.id === r.at)?.name || plain(r.at)})`,
      pick(`${r.id}-at`, 'Made at', all('station').map((s) => [s.id, s.name]), r.at, (at) => set({ at })),
      itemRows(items(), { name: `${r.id}-takes`, label: 'Takes', list: takes, max: L.takes, set: (v) => v.length && set({ takes: v }) }),
      itemRows(items(), { name: `${r.id}-gives`, label: 'Makes', list: gives, max: 1, set: (v) => v.length && set({ gives: v[0] }) }),
      el('p', { class: 'builder-sub', text: `What goes in is worth ${into}, what comes out ${made}. Tiny Speck's own recipes make things worth about a third to a half more than what goes in${into ? `: here, about ${Math.round(into * 1.3)} to ${Math.round(into * 1.6)}` : ''}.` }),
      grid(number(`${r.id}-secs`, 'Seconds', r.secs, R.recipeSecs, (secs) => set({ secs }), '2'), number(`${r.id}-energy`, 'Costs energy', r.energy, R.recipeEnergy, (energy) => set({ energy })), number(`${r.id}-img`, 'Gives iMG', r.img, R.recipeImg, (img) => set({ img })), text(`${r.id}-name`, 'Called', r.name, W.recipeName, (name) => set({ name }), itemName(gives[0]?.id))),
      check(`${r.id}-secret`, 'Secret: known only once a creature or a quest teaches it', r.secret, (secret) => set({ secret })));
  }

  function shop(s) {
    // `buys: false` is a value, which tidy() would drop.
    const set = (patch) => { const { buys, ...rest } = { ...s, ...patch }; run({ op: 'shop.set', shop: { ...tidy(rest), ...(buys === false ? { buys } : {}) } }, 'shop'); };
    return part('shop', s, s.name,
      text(`${s.id}-name`, 'Called', s.name, W.shopName, (name) => name && set({ name })),
      itemRows(items(), { name: `${s.id}-sells`, label: 'Sells (with no price, for what it is worth)', list: s.sells || [], max: L.sells, counted: false, price: true, set: (sells) => set({ sells }) }),
      check(`${s.id}-buys`, 'It buys from visitors too, for about two thirds of the worth', s.buys !== false, (on) => set({ buys: on })));
  }

  function badge(b) {
    const set = (patch) => put('badge', { ...b, ...patch });
    const pays = b.rewards || {};
    return part('badge', b, b.name,
      text(`${b.id}-name`, 'Name', b.name, W.badgeName, (name) => name && set({ name })),
      text(`${b.id}-about`, 'What it is for', b.about, W.badgeAbout, (about) => set({ about }), 'Light a fire for somebody.'),
      text(`${b.id}-says`, 'Said when it is earned', b.says, W.badgeSays, (says) => set({ says })),
      picture(`${b.id}-pic`, b.pic, 60, (pic) => set({ pic })),
      grid(...[['img', 'iMG'], ['currants', 'Currants'], ['mood', 'Mood'], ['energy', 'Energy']].map(([k, w]) => number(`${b.id}-${k}`, w, pays[k], R[k], (v) => set({ rewards: { ...pays, [k]: v } })))));
  }

  function buff(b) {
    const set = (patch) => put('buff', { ...b, ...patch });
    // Shown as a share of the usual: 85 is a little slower.
    const share = (k, words) => number(`${b.id}-${k}`, words, Math.round((b[k] ?? 1) * 100), R.buffMove.map((n) => n * 100), (v) => set({ [k]: !v || v === 100 ? null : v / 100 }), '100');
    return part('buff', b, b.name,
      text(`${b.id}-name`, 'Name', b.name, W.buffName, (name) => name && set({ name })),
      text(`${b.id}-about`, 'What it is like', b.about, W.buffAbout, (about) => set({ about }), 'Things stick to you.'),
      picture(`${b.id}-pic`, b.pic, 40, (pic) => set({ pic }), true),
      grid(number(`${b.id}-secs`, 'Lasts (seconds)', b.secs, R.buffSecs, (secs) => set({ secs: secs || 120 })), share('speed', 'Walking speed (% of usual)'), share('jump', 'Jump height (% of usual)')),
      grid(number(`${b.id}-every`, 'Every so many seconds', b.every, R.buffEvery, (every) => set({ every }), '10'), number(`${b.id}-energy`, 'Energy (minus takes)', b.energy, R.buffTick, (energy) => set({ energy })), number(`${b.id}-mood`, 'Mood (minus takes)', b.mood, R.buffTick, (mood) => set({ mood }))),
      check(`${b.id}-bad`, 'It is not a good thing', b.bad === true, (on) => set({ bad: on || null })));
  }

  function station(s) {
    return part('station', s, s.name, text(`${s.id}-name`, 'Called', s.name, W.stationName, (name) => name && put('station', { ...s, name })), picture(`${s.id}-pic`, s.pic, 60, (pic) => put('station', { ...s, pic }), true));
  }

  // —— A new one ——
  function adder(kind, words, make) {
    const title = el('input', { type: 'text', name: `${kind}-new`, maxlength: '40', autocomplete: 'off', placeholder: FIRST[kind] });
    const form = el('form', { class: 'builder-form' }, field(words, title), el('div', { class: 'builder-row' }, el('button', { type: 'submit', class: 'builder-btn builder-primary', 'data-builder-own-add': kind, text: 'Add it' })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = title.value.trim();
      const v = name ? make(name, newId(name, all(kind).map((x) => x.id))) : null;
      if (v) added(kind, v);
    });
    form.hidden = all(kind).length >= L[REAL_KINDS[kind]];
    return form;
  }
  function added(kind, v) {
    open.add(`${kind}/${v.id}`);
    put(kind, v);
    if (!all(kind).some((x) => x.id === v.id)) said.textContent = 'Those words cannot be used. Try others.';
    else list.querySelector(`[data-builder-own="${kind}/${v.id}"] > summary`)?.focus();
  }
  const needsPicture = () => { if (ctx.arts().length) return false; said.textContent = 'It needs a picture: upload one first, in the deco picker.'; return true; };
  const latest = (side) => picOf(ctx.arts().at(-1).name, side);
  const none = (kind, words) => (all(kind).length ? [] : [el('p', { class: 'builder-sub', text: words })]);

  const PAGE = {
    quest: () => [text('journal-name', 'Your map\'s journal is called', zone().journal?.name, W.bookName, (name) => run({ op: 'journal.set', journal: name ? { name } : null }, 'journal'), JOURNAL_NAME),
      ...none('quest', 'No quests yet.'), ...all('quest').map(quest), adder('quest', 'A new quest, called', (title, id) => ({ id, title, steps: [{ text: 'Have a look around' }] }))],
    item: () => [...none('item', 'No items of your own yet. Your map can use any of the game\'s too.'), ...all('item').map(item), adder('item', 'A new item, called', (name, id) => (needsPicture() ? null : { id, name, pic: latest(48), cost: 5 }))],
    recipe: () => [heading('Places to make things'), ...none('station', 'None yet. A campfire, a kitchen, a workbench...'), ...all('station').map(station), adder('station', 'A new place, called', (name, id) => ({ id, name })),
      heading('Recipes'), ...none('recipe', 'No recipes yet.'), ...all('recipe').map(recipe),
      all('station').length && all('recipe').length < L.recipes ? btn('Add a recipe', { class: 'builder-btn builder-primary', 'data-builder-own-add': 'recipe', onclick: async () => {
        said.textContent = 'First, what does it make?';
        const makes = await ctx.finder.ask();
        if (!makes) return;
        const from = await ctx.finder.ask();
        if (from) added('recipe', { id: newId(itemName(makes), all('recipe').map((r) => r.id)), at: all('station')[0].id, takes: [from], gives: makes });
      } }) : null].filter(Boolean),
    shop: () => [...none('shop', 'No shops yet.'), ...all('shop').map(shop), adder('shop', 'A new shop, called', (name, id) => ({ id, name }))],
    badge: () => [...none('badge', 'No badges yet.'), ...all('badge').map(badge), adder('badge', 'A new badge, called', (name, id) => (needsPicture() ? null : { id, name, pic: latest(60) }))],
    buff: () => [...none('buff', 'No buffs yet.'), ...all('buff').map(buff), adder('buff', 'A new buff, called', (name, id) => ({ id, name, secs: 120 }))],
  };

  function render() {
    const doc = dialog.ownerDocument;
    const at = list.contains(doc.activeElement) ? doc.activeElement.getAttribute('name') : null;
    const was = dialog.scrollTop;
    said.textContent = '';
    for (const t of tabs.children) { const on = t.dataset.builderOwnTab === page; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; }
    list.setAttribute('aria-labelledby', `own-tab-${page}`);
    list.replaceChildren(el('p', { class: 'builder-sub', text: PAGES.find(([k]) => k === page)[2] }), ...PAGE[page]());
    dialog.scrollTop = was;
    if (at) list.querySelector(`[name="${at}"]`)?.focus();
  }
  return { dialog, open(to = '') { if (!ctx.session()) return; if (PAGE[to]) page = to; render(); dialog.showModal(); } };
}
