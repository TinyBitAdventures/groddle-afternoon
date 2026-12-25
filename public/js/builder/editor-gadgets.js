/**
 * LEVEL BUILDER editor: gadgets (js/map-gadgets.js), lava, steam lifts, rafts and floors that come and go.
 *
 *   gadgetInspector(ctx)  the inspector for a selected one: what it is, its size, how it goes and its picture
 *
 * They are placed and dragged like geometry (js/builder/geometry-handles.js) and play live in the editor.
 * Every change is an op (gadget.set), so undo, autosave and an agent's edits work as for all else.
 */
import { whenChips } from './editor-quests.js?v=2e3e49c6';
import { GADGET_DEFAULTS, GADGET_KINDS, GADGET_RANGES, GADGET_WORDS, normaliseGadget } from '../map-gadgets.js?v=61e618c3';

const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
const LOOK_WORDS = Object.freeze({ lava: 'Lava', mud: 'Mud', water: 'Deep water' });
const ABOUT = Object.freeze({
  pool: 'Whoever falls in is tossed back to where they last stood. Leave gaps to jump, stones to hop, or a raft to ride.',
  vent: 'Whoever steps in goes up. A ledge beside its top is how they get off; a floor across it stops the steam.',
  mover: 'It carries whoever stands on it from one end to the other and back. Drag the second handle to set where it goes.',
  floor: 'A plain floor that keeps still. Give it something under "Only while" and it is a bridge that somebody has to build.',
  stream: 'The picture is laid side by side and rolls past, like the view from a train. Several, the near ones faster, make a landscape. Draw the picture so its two ends meet.',
});

/** PURE: the fields one kind has and another has not, to take off when the kind changes. */
export function fieldsToDrop(item, kind) {
  const own = { pool: ['look'], vent: ['rise', 'on', 'off'], mover: ['x2', 'y2', 'secs', 'wait'], floor: ['x2', 'y2'], stream: ['speed', 'runs'] };
  return Object.entries(own).filter(([k]) => k !== kind).flatMap(([, f]) => f).filter((f, i, all) => all.indexOf(f) === i && !(own[kind] || []).includes(f)).concat(['sprite', 'pic', 'sheet', 'fps']).filter((f) => f in item);
}

/** ctx: { el, field, numberInput, item, id, dis, arts, words(name), set(patch, label), change(set, unset, label) }. */
export function gadgetInspector(ctx) {
  const { el, field, numberInput, item, dis } = ctx;
  const n = normaliseGadget(item);
  const R = GADGET_RANGES;
  const num = (key, label, value, range = null, attrs = {}) => field(label, numberInput(`gd-${key}`, value, (v) => ctx.set({ [key]: range ? clamp(v, range) : Math.round(v) }), { ...dis, ...(range ? { min: String(range[0]) } : {}), ...attrs }));
  const pick = (name, label, options, value, fn) => {
    const sel = el('select', { name: `gd-${name}`, ...dis }, ...options.map(([v, w]) => el('option', { value: v, selected: v === value ? true : null }, w)));
    sel.addEventListener('change', () => fn(sel.value));
    return field(label, sel);
  };
  const art = ctx.arts.find((a) => a.name === item.sprite);
  const half = (a) => ({ w: Math.max(4, Math.round((Number(a?.w) || 200) / 2)), h: Math.max(4, Math.round((Number(a?.h) || 200) / 2)) });
  const pic = item.pic || half(art);
  const setPic = (key) => numberInput(`gd-pic-${key}`, key === 'drop' ? pic.drop ?? 0 : pic[key], (v) => ctx.set({ pic: { ...pic, [key]: clamp(Math.round(v), key === 'drop' ? R.drop : R.size) } }, 'picture'), dis);
  const slopes = el('input', { type: 'checkbox', name: 'gd-slope', checked: n.x2 !== undefined ? true : null, ...dis });
  slopes.addEventListener('change', () => (slopes.checked ? ctx.change({ x: Math.round(n.x - n.w / 2), x2: Math.round(n.x + n.w / 2), y2: item.y - 40 }, [], 'slope') : ctx.change({ x: Math.round((n.x + n.x2) / 2), y: Math.round((n.y + n.y2) / 2), w: clamp(Math.round(n.w), R.w) }, ['x2', 'y2'], 'slope')));
  const slope = el('label', { class: 'builder-check' }, slopes, ' It slopes, from one end to the other');
  return el('section', { class: 'builder-gadget', 'aria-label': 'Gadget', 'data-builder-gadget': ctx.id },
    pick('kind', 'What it is', GADGET_KINDS.map((k) => [k, GADGET_WORDS[k]]), n.kind, (v) => {
      const d = GADGET_DEFAULTS[v];
      ctx.change({ kind: v, w: d.w, ...(v === 'pool' ? { look: d.look } : v === 'floor' ? {} : v === 'stream' ? { speed: d.speed } : v === 'vent' ? { rise: d.rise } : { x2: item.x + 300, y2: item.y, secs: d.secs }) }, fieldsToDrop(item, v), 'gadget kind');
    }),
    n.kind === 'pool' ? pick('look', 'Full of', Object.entries(LOOK_WORDS), n.look, (v) => ctx.set({ look: v }, 'pool')) : null,
    el('p', { class: 'builder-sub', text: ABOUT[n.kind] }),
    el('div', { class: 'builder-grid' },
      num('x', n.kind === 'floor' && n.x2 !== undefined ? 'x (one end)' : 'x (middle)', item.x), num('y', n.kind === 'pool' ? 'y (surface)' : n.kind === 'vent' ? 'y (mouth)' : 'y (where feet stand)', item.y),
      n.kind === 'floor' && n.x2 !== undefined ? null : num('w', 'Width', n.w, R.w),
      n.kind === 'floor' && n.x2 !== undefined ? num('x2', 'Other end x', n.x2) : null,
      n.kind === 'floor' && n.x2 !== undefined ? num('y2', 'Other end y', n.y2) : null,
      n.kind === 'vent' ? num('rise', 'Lifts (px)', n.rise, R.rise) : null,
      n.kind === 'mover' ? num('x2', 'Goes to x', n.x2) : null,
      n.kind === 'mover' ? num('y2', 'Goes to y', n.y2) : null,
      n.kind === 'mover' ? num('secs', 'Seconds a way', n.secs, R.secs, { step: '0.5' }) : null,
      n.kind === 'mover' ? num('wait', 'Waits (s)', n.wait, R.wait, { step: '0.5' }) : null,
      n.kind === 'stream' ? num('speed', 'Speed (px a second, below 0 to the left)', n.speed, R.speed) : null,
      n.kind === 'vent' ? num('on', 'Blows (s)', n.on, R.on, { step: '0.5' }) : null,
      n.kind === 'vent' ? num('off', 'Rests (s, 0 never)', n.off, R.off, { step: '0.5' }) : null,
      num('z', 'z (among the decos)', n.z)),
    n.kind === 'floor' ? slope : null,
    n.kind === 'stream' ? whenChips(ctx, { name: 'gd-runs', label: 'It rolls only while', when: item.runs, set: (runs) => (runs ? ctx.set({ runs }, 'rolls while') : ctx.change({}, ['runs'], 'rolls while')) }) : null,
    whenChips(ctx, { name: 'gd-when', label: 'It is there only while', when: item.when, set: (when) => (when ? ctx.set({ when }, 'only while') : ctx.change({}, ['when'], 'only while')) }),
    pick('sprite', n.kind === 'pool' || n.kind === 'stream' ? 'Picture (laid side by side)' : n.kind === 'vent' ? 'Picture (one puff)' : 'Picture', [['', 'The game\'s plain one'], ...ctx.arts.map((a) => [a.name, a.words]), ...(item.sprite && !art ? [[item.sprite, ctx.words(item.sprite)]] : [])], item.sprite || '', (v) => {
      if (!v) ctx.change({}, ['sprite', 'pic', 'sheet', 'fps'].filter((k) => k in item), 'picture');
      else ctx.change({ sprite: v, pic: half(ctx.arts.find((a) => a.name === v)) }, ['sheet', 'fps'].filter((k) => k in item), 'picture');
    }),
    item.sprite ? el('div', { class: 'builder-grid' }, field('Drawn wide', setPic('w')), field('Drawn high', setPic('h')), n.kind === 'vent' ? null : field('Foot under y', setPic('drop'))) : null);
}
