/**
 * LEVEL BUILDER "What's here?" and the pointer readout (the LocoDeco video review,
 * research/coverage/locodeco-video-review-2026-11-29.md item 3 and "For Austin and AI agents").
 * LocoDeco answered a click on stacked art with "Which element would you like to edit?", a list of
 * everything under the pointer; our Alt+click only cycles through them one at a time. Pure: no DOM
 * (js/builder/editor-tools.js draws the list and the readout).
 *
 * Order, topmost first, as a click would pick: the geometry under the pointer (lines, walls,
 * ladders and signposts win a click over art), then the art from the front layer back (layer z,
 * then file order, later on top), and in each layer by deco z, then file order (later on top),
 * the order the renderer stacks them. Layers hidden in the editor (the eye) are left out; decos
 * hidden in the game and locked layers are listed and marked, since they are the easy ones to miss.
 */

/** PURE: layers front first (highest z), then by file order (later first): the editor's own order. */
function frontFirst(layers) {
  return (layers || []).map((l, i) => ({ l, i })).sort((a, b) => (Number(b.l.z) || 0) - (Number(a.l.z) || 0) || b.i - a.i).map(({ l }) => l);
}

/**
 * PURE: everything under a point, topmost first.
 * @param {object[]} layers the street's layers
 * @param {{ hit: (layer: object, deco: object) => boolean, geo?: { key: string, kind: string, id: string }[],
 *   hidden?: Set<string>, locked?: Set<string> }} opts `hit` says whether a deco covers the point;
 *   `geo` is the geometry under it, best first (the editor's geoHits); `hidden` the layers off in the editor.
 * @returns {{ kind: 'geo'|'deco', key?: string, geoKind?: string, id: string, sprite?: string,
 *   layer?: string, layerName?: string, z?: number, hiddenInGame?: boolean, locked?: boolean }[]}
 */
export function hereList(layers, { hit, geo = [], hidden = new Set(), locked = new Set() } = {}) {
  const out = geo.map((g) => ({ kind: 'geo', key: g.key, geoKind: g.kind, id: g.id }));
  for (const layer of frontFirst(layers)) {
    if (hidden.has(layer.id)) continue;
    const decos = (layer.decos || []).map((d, i) => ({ d, i })).sort((a, b) => (Number(b.d.z) || 0) - (Number(a.d.z) || 0) || b.i - a.i);
    for (const { d } of decos) {
      if (!hit(layer, d)) continue;
      out.push({
        kind: 'deco',
        id: d.id,
        sprite: d.sprite,
        layer: layer.id,
        layerName: layer.name || layer.id,
        z: Number(d.z) || 0,
        hiddenInGame: Boolean(d.hidden || layer.hidden),
        locked: locked.has(layer.id),
      });
    }
  }
  return out;
}

const GEO_NAMES = Object.freeze({ platform: 'Line', barrier: 'Wall', ladder: 'Ladder', signpost: 'Signpost', emitter: 'Effect' });

/** PURE: an entry's words in the list: its name, then where it is. */
export function hereWords(entry) {
  if (entry.kind === 'geo') return { name: `${GEO_NAMES[entry.geoKind] || entry.geoKind} ${entry.id}`, where: 'geometry' };
  const notes = [entry.hiddenInGame ? 'hidden in the game' : '', entry.locked ? 'locked' : ''].filter(Boolean);
  return { name: entry.sprite || entry.id, where: `${entry.id} on ${entry.layerName}${notes.length ? `, ${notes.join(', ')}` : ''}` };
}

/** PURE: a screen point (the street's top-left origin) in the street's own world px, rounded. */
export function worldPoint(street, p) {
  const l = Number(street?.bounds?.l) || 0;
  const t = Number(street?.bounds?.t) || 0;
  return { x: Math.round(p.x + l), y: Math.round(p.y + t) };
}

/**
 * PURE: the readout's words and what a click copies: "x 2240, y -180", then the topmost thing
 * under the pointer ("d_312 bush_3 on middleground"). The copy is the short form an agent reads:
 * "2240, -180 d_312".
 */
export function readoutWords(at, top = null) {
  const xy = `x ${at.x}, y ${at.y}`;
  if (!top) return { text: xy, copy: `${at.x}, ${at.y}` };
  const what = top.kind === 'geo' ? `${top.id} (${(GEO_NAMES[top.geoKind] || top.geoKind).toLowerCase()})` : `${top.id} ${top.sprite || ''} on ${top.layerName}`.replace(/\s+/g, ' ');
  return { text: `${xy} · ${what}`, copy: `${at.x}, ${at.y} ${top.id}` };
}
