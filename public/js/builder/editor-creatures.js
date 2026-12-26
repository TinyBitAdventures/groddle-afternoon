/**
 * LEVEL BUILDER editor: a map maker's creatures (js/map-creatures.js), their own animals and moving things.
 *
 *   creatureInspector(ctx)  the inspector for a selected creature: its picture and how the picture is cut
 *                           into frames, its clips, where and how it moves, and who it is (its name, the
 *                           lines it says and the verbs a player finds on it)
 *
 * The editor places creatures like geometry (js/builder/geometry-handles.js: the "Creature" button stands
 * one on the floor at the view centre) and plays them live with the game's own code. Clips and verbs are
 * edited as short lines of text, one a row, so a whole animal can be typed or pasted in one go:
 *
 *   clips   idle 0-11 @8        frames 0 to 11 of the sheet, 8 a second
 *   verbs   Feed | eat | Crunch.   a label, the clip it plays, the line it says (clip and line may be left out)
 *
 * What a verb wants first, hands over and remembers, and the creature's moods and manners, are folded away
 * under them in plain words (js/builder/editor-routine.js); the short lines keep them.
 *
 * Every change is an op (creature.set), so undo, autosave and an agent's edits work as for all else.
 */
import { whenChips } from './editor-quests.js?v=c904c31e';
import { manners, verbRoutines } from './editor-routine.js?v=ac741da7';
import { CLIP_NAME, CREATURE_LIMITS, CREATURE_RANGES, PATH_POINTS, MOVE_DEFAULTS, MOVE_KINDS, MOVE_WORDS, normaliseCreature, sheetFrames } from '../map-creatures.js?v=9683fed2';

const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));

/** PURE: clips as lines ("idle 0-11 @8"). */
export function clipLines(clips) {
  return Object.entries(clips || {}).map(([name, c]) => `${name} ${c.from}-${c.from + c.count - 1} @${c.fps ?? 10}`).join('\n');
}

/** PURE: lines back to clips for a sheet of `frames`: { clips } or { error } naming the line. */
export function parseClips(text, frames) {
  const clips = {};
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\S+)\s+(\d+)(?:\s*-\s*(\d+))?(?:\s*@\s*(\d+(?:\.\d+)?))?$/.exec(line);
    if (!m) return { error: `"${line}" is not a clip. Write it like: idle 0-11 @8` };
    const [, name, a, b, fps] = m;
    const from = Number(a);
    const to = b === undefined ? from : Number(b);
    if (!CLIP_NAME.test(name)) return { error: `"${name}" is not a clip name: lowercase letters, digits and _.` };
    if (to < from || to >= frames) return { error: `${name}: the picture has frames 0 to ${frames - 1}.` };
    clips[name] = { from, count: to - from + 1, fps: clamp(Number(fps) || 10, CREATURE_RANGES.fps) };
  }
  if (Object.keys(clips).length > CREATURE_LIMITS.clips) return { error: `At most ${CREATURE_LIMITS.clips} clips.` };
  return { clips };
}

/** PURE: verbs as lines ("Feed | eat | Crunch."). */
export function verbLines(verbs) {
  return (verbs || []).map((v) => [v.label, v.clip || '', v.says || ''].join(' | ').replace(/(?: \| )+$/, '')).join('\n');
}

/** PURE: lines back to verbs. */
export function parseVerbs(text) {
  return String(text || '').split('\n').map((l) => l.split('|').map((p) => p.trim())).filter((p) => p[0]).slice(0, CREATURE_LIMITS.verbs)
    .map(([label, clip, ...says]) => ({ label: label.slice(0, CREATURE_LIMITS.label), ...(clip ? { clip } : {}), ...(says.join('|') ? { says: says.join('|').slice(0, CREATURE_LIMITS.line) } : {}) }));
}

/** PURE: the size a frame of a picture (w x h px, art is 2x) stands at when it is cut cols x rows. */
export function frameSize(row, cols = 1, rows = 1) {
  const w = Number(row?.w) || 200;
  const h = Number(row?.h) || 200;
  return { w: Math.max(4, Math.round(w / cols / 2)), h: Math.max(4, Math.round(h / rows / 2)) };
}

/**
 * ctx: { el, field, numberInput, item, id, layers (front first), dis, arts ([{ name, words, w, h }] the
 * map's own pictures), things (what is held in the hands on the map: zoneThings), finder (editor-items.js), zone, btn, words(name), set(patch, label), unset(keys, label), say(text, tone) }.
 */
export function creatureInspector(ctx) {
  const { el, field, numberInput, item, dis } = ctx;
  const n = normaliseCreature(item);
  const packed = Array.isArray(item.sheet?.rects);
  const num = (name, label, value, fn, attrs = {}) => field(label, numberInput(`cr-${name}`, value, fn, { ...dis, ...attrs }));
  const check = (name, on, words, fn) => {
    const box = el('input', { type: 'checkbox', name: `cr-${name}`, checked: on ? true : null, ...dis });
    box.addEventListener('change', () => fn(box.checked));
    return el('label', { class: 'builder-check' }, box, ` ${words}`);
  };
  const text = (name, label, value, max, fn, placeholder = '') => {
    const input = el('input', { type: 'text', name: `cr-${name}`, value: value || '', maxlength: String(max), placeholder, autocomplete: 'off', ...dis });
    input.addEventListener('change', () => fn(input.value.trim()));
    return field(label, input);
  };
  const area = (name, label, value, rows, fn, placeholder = '') => {
    const input = el('textarea', { name: `cr-${name}`, rows: String(rows), placeholder, spellcheck: 'false', ...dis });
    input.value = value;
    input.addEventListener('change', () => fn(input.value));
    return field(label, input);
  };
  const pick = (name, label, options, value, fn) => {
    const sel = el('select', { name: `cr-${name}`, ...dis }, ...options.map(([v, w]) => el('option', { value: v, selected: v === value ? true : null }, w)));
    sel.addEventListener('change', () => fn(sel.value));
    return field(label, sel);
  };
  const orUnset = (key, label) => (v) => (v ? ctx.set({ [key]: v }, label) : ctx.unset([key], label));
  const arts = ctx.arts.some((a) => a.name === item.sprite) ? ctx.arts : [{ name: item.sprite, words: ctx.words(item.sprite) }, ...ctx.arts];
  const art = arts.find((a) => a.name === item.sprite);
  const cut = (cols, rows) => {
    const size = frameSize(art, cols, rows);
    ctx.set({ sheet: { cols, rows }, ...size }, 'frames');
  };
  const cols = item.sheet?.cols || 1;
  const rows = item.sheet?.rows || 1;
  const frames = sheetFrames(item.sheet);
  const report = el('p', { class: 'builder-warn', role: 'status', hidden: true });
  // Its own flags, for "Only while".
  const flags = [...new Set([...n.verbs.flatMap((v) => [v, v.after].flat().flatMap((x) => x?.sets || [])), ...(n.near?.sets || [])].filter((f) => !/^-|^map:/.test(f)))];
  const path = item.move?.kind === 'path' ? item.move : null;
  const setPoints = (points) => ctx.set({ move: { ...path, points }, x: points[0][0], y: points[0][1] }, 'path');
  const setMove = (patch) => ctx.set({ move: { ...item.move, ...patch } }, 'move');
  const wide = Math.round(Math.max(120, n.w));
  return el('section', { class: 'builder-creature', 'aria-label': 'Creature', 'data-builder-creature': ctx.id },
    pick('sprite', 'Picture', arts.map((a) => [a.name, a.words]), item.sprite, (v) => {
      const a = ctx.arts.find((x) => x.name === v);
      ctx.set({ sprite: v, ...(packed ? {} : frameSize(a, cols, rows)) }, 'creature picture');
    }),
    packed
      ? el('p', { class: 'builder-sub', text: `A packed sheet of ${frames} frames.` })
      : el('div', { class: 'builder-grid' },
        num('cols', 'Frames across', cols, (v) => cut(Math.max(1, Math.round(v)), rows), { min: '1', max: '60' }),
        num('rows', 'Rows', rows, (v) => cut(cols, Math.max(1, Math.round(v))), { min: '1', max: '60' })),
    area('clips', `Clips (frames 0 to ${frames - 1})`, clipLines(item.clips), 4, (v) => {
      const r = parseClips(v, frames);
      report.hidden = !r.error;
      report.textContent = r.error || '';
      if (r.error) return;
      if (Object.keys(r.clips).length) ctx.set({ clips: r.clips }, 'clips'); else ctx.unset(['clips'], 'clips');
    }, 'idle 0-11 @8\nwalk 12-23 @12\nhello 24-35 @12'),
    report,
    el('p', { class: 'builder-sub', text: 'idle plays while it stands, walk while it moves, hello when a player says hello. Any other clip is a trick for the lists below.' }),
    pick('layer', 'Layer', ctx.layers.map((l) => [l.id, l.name || l.id]), n.layer, (v) => ctx.set({ layer: v }, 'creature layer')),
    el('div', { class: 'builder-grid' },
      num('x', n.layer === 'middleground' ? 'x' : 'x (layer)', item.x, (v) => ctx.set({ x: Math.round(v) })),
      num('y', 'y (feet)', item.y, (v) => ctx.set({ y: Math.round(v) })),
      num('w', 'Width', item.w, (v) => ctx.set({ w: clamp(Math.round(v), CREATURE_RANGES.size) }), { min: '4' }),
      num('h', 'Height', item.h, (v) => ctx.set({ h: clamp(Math.round(v), CREATURE_RANGES.size) }), { min: '4' }),
      num('z', 'z (among the decos)', n.z, (v) => ctx.set({ z: Math.round(v) }))),
    check('flip', item.flip, 'Faces left', (on) => (on ? ctx.set({ flip: true }, 'flip') : ctx.unset(['flip'], 'flip'))),
    pick('move', 'Moves', [['', 'Stays where it is'], ...MOVE_KINDS.map((k) => [k, MOVE_WORDS[k]])], n.move?.kind || '', (v) => {
      if (!v) ctx.unset(['move'], 'move');
      else if (v === 'path') ctx.set({ move: { kind: v, points: [[item.x, item.y, 2], [item.x + wide, item.y, 2]], loop: 'back', ...MOVE_DEFAULTS[v] } }, 'move');
      else ctx.set({ move: { kind: v, from: path ? item.x - wide : item.move?.from ?? item.x - wide, to: path ? item.x + wide : item.move?.to ?? item.x + wide, ...MOVE_DEFAULTS[v] } }, 'move');
    }),
    path && n.move ? el('div', { 'data-builder-path': '' },
      el('div', { class: 'builder-grid' }, num('speed', 'Speed (px a second)', n.move.speed, (v) => setMove({ speed: clamp(v, CREATURE_RANGES.speed) }), { min: '2' }), pick('loop', 'At the last point', [['back', 'Goes back the way it came'], ['round', 'Goes on to the first'], ['once', 'Stays there']], n.move.loop, (loop) => setMove({ loop }))),
      ...path.points.map((p, i) => el('div', { class: 'builder-grid' },
        num(`p${i}-x`, `Point ${i + 1}: x`, p[0], (v) => setPoints(path.points.map((q, j) => (j === i ? [Math.round(v), ...q.slice(1)] : q)))),
        num(`p${i}-y`, 'y', p[1], (v) => setPoints(path.points.map((q, j) => (j === i ? [q[0], Math.round(v), ...q.slice(2)] : q)))),
        num(`p${i}-wait`, 'Waits (s)', p[2] || 0, (v) => setPoints(path.points.map((q, j) => (j === i ? [q[0], q[1], clamp(v, CREATURE_RANGES.wait)] : q))), { min: '0', step: '0.5' }))),
      dis.disabled ? null : el('div', { class: 'builder-row' },
        path.points.length < PATH_POINTS[1] ? ctx.btn('Add a point', { class: 'builder-mini', name: 'cr-point-add', onclick: () => { const [x, y] = path.points.at(-1); setPoints([...path.points, [x + 80, y, 1]]); } }) : null,
        path.points.length > PATH_POINTS[0] ? ctx.btn('Take the last one out', { class: 'builder-mini', name: 'cr-point-remove', onclick: () => setPoints(path.points.slice(0, -1)) }) : null),
      el('p', { class: 'builder-sub', text: 'Drag the points on the street. On a steep stretch, a trunk say, it plays its climb clip, upside down on the way down, and its cling clip while it waits there.' })) : null,
    n.move && !path ? el('div', { class: 'builder-grid' },
      num('from', 'From x', n.move.from, (v) => setMove({ from: Math.round(v) })),
      num('to', 'To x', n.move.to, (v) => setMove({ to: Math.round(v) })),
      num('speed', 'Speed (px a second)', n.move.speed, (v) => setMove({ speed: clamp(v, CREATURE_RANGES.speed) }), { min: '2' }),
      n.move.kind === 'float' ? num('rise', 'Bobs (px)', n.move.rise, (v) => setMove({ rise: clamp(v, CREATURE_RANGES.rise) }), { min: '0' }) : null) : null,
    n.move?.kind === 'walk' ? check('ground', n.move.ground, 'Goes up and down with the ground, and turns back at a drop', (on) => { const { ground: _, ...rest } = item.move; ctx.set({ move: on ? { ...rest, ground: true } : rest }, 'move'); }) : null,
    el('div', { class: 'builder-grid' },
      num('rest-min', 'Rests (from, s)', n.rest[0], (v) => ctx.set({ rest: [clamp(v, CREATURE_RANGES.rest), Math.max(v, n.rest[1])] }, 'rest'), { step: '0.5' }),
      num('rest-max', 'Rests (to, s)', n.rest[1], (v) => ctx.set({ rest: [Math.min(v, n.rest[0]), clamp(v, CREATURE_RANGES.rest)] }, 'rest'), { step: '0.5' })),
    text('habits', 'Does by itself now and then (clips)', (item.habits || []).join(', '), 200, (v) => orUnset('habits', 'habits')(v ? v.split(/[\s,]+/).filter(Boolean).slice(0, CREATURE_LIMITS.habits) : null), 'eat, sleep'),
    el('h3', { class: 'builder-h3', text: 'Who it is' }),
    text('name', 'Name', item.name, CREATURE_LIMITS.name, orUnset('name', 'name'), 'Without one it cannot be clicked'),
    text('about', 'Under the name', item.about, CREATURE_LIMITS.about, orUnset('about', 'about'), 'Giraffe'),
    area('says', 'Says, when greeted (a line each)', (item.says || []).join('\n'), 3, (v) => {
      const says = v.split('\n').map((l) => l.trim().slice(0, CREATURE_LIMITS.line)).filter(Boolean).slice(0, CREATURE_LIMITS.says);
      orUnset('says', 'says')(says.length ? says : null);
    }),
    area('verbs', 'Things to do (name | clip | what it says)', verbLines(item.verbs), 3, (v) => {
      // Each keeps the rest of what it has (an outfit it lends, its routine), by its place or its name.
      const was = item.verbs || [];
      const verbs = parseVerbs(v);
      for (const [i, x] of verbs.entries()) { const o = verbs.length === was.length ? was[i] : was.find((w) => w.label === x.label); for (const [k, val] of Object.entries(o || {})) if (!['label', 'clip', 'says'].includes(k)) x[k] = val; }
      orUnset('verbs', 'verbs')(verbs.length ? verbs : null);
    }, 'Feed | eat | Crunch.'),
    ...verbRoutines(ctx, { text, pick, check, num, area }),
    manners(ctx, { text, pick, check, num, area }),
    ctx.outfits ? pick('lends', 'Lends (from the map\'s wardrobe)', [['', ctx.outfits.length ? 'Nothing' : 'Nothing: the wardrobe is empty'], ...ctx.outfits.map((o) => [o.id, o.name])], (item.verbs || []).find((v) => v.wear)?.wear || '', (id) => {
      const verbs = (item.verbs || []).filter((v) => !v.wear);
      const o = ctx.outfits.find((x) => x.id === id);
      if (o) { if (verbs.length >= CREATURE_LIMITS.verbs) return ctx.say(`It has ${CREATURE_LIMITS.verbs} things to do already. Take one away first.`, 'bad'); verbs.push({ label: `Try on ${o.name}`.slice(0, CREATURE_LIMITS.label).trim(), says: 'It suits you.', wear: id }); }
      return orUnset('verbs', 'lends')(verbs.length ? verbs : null);
    }) : null,
    check('guide', n.guide || (!n.name && item.guide !== false), 'In the map\'s field guide', (on) => (on ? ctx.unset(['guide'], 'guide') : ctx.set({ guide: false }, 'guide'))),
    n.name ? check('click', item.click, 'A click does what it can, without the menu', (on) => (on ? ctx.set({ click: true }, 'click') : ctx.unset(['click'], 'click'))) : null,
    check('glow', item.glow, 'A light: it glows once the sky darkens', (on) => (on ? ctx.set({ glow: true }, 'glow') : ctx.unset(['glow'], 'glow'))),
    item.glow ? check('flicker', item.flicker, 'It wavers, as a fire\'s light does', (on) => (on ? ctx.set({ flicker: true }, 'flicker') : ctx.unset(['flicker'], 'flicker'))) : null,
    whenChips(ctx, { name: 'cr-when', label: 'It is there only while', when: item.when, own: flags, set: (when) => orUnset('when', 'only while')(when) }),
    check('hidden', item.hidden, 'Hidden in the game', (on) => (on ? ctx.set({ hidden: true }, 'hidden') : ctx.unset(['hidden'], 'hidden'))),
    el('p', { class: 'builder-sub', text: 'Drag its feet to move it; the two arrows are how far it walks. What it gives is real while your map is played, and stays on it.' }));
}
