/**
 * A model home's street JSON from its layout (layouts/<layout>.json; readme.md says what each part is and how it is
 * measured). Everything in a layout is in picture px: 0, 0 is the picture's top left corner, and one px of a saved
 * whole-street picture is one world px. PURE: no files, no clock.
 */
import { pieceDeco } from './furniture.mjs';

/** The y of a walk line [[x, y], ..] at picture x. */
export function floorAt(pts, x) {
  const i = Math.max(0, Math.min(pts.length - 2, pts.findIndex((q, k) => k < pts.length - 1 && x <= pts[k + 1][0])));
  const [[x1, y1], [x2, y2]] = [pts[i], pts[i + 1]];
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

/** 0, 0 of the world is the middle of the street's foot (where Glitch had it is not known for any of them). */
export function boundsOf(layout) {
  const [w, h] = layout.size;
  return { l: -Math.round(w / 2), r: w - Math.round(w / 2), t: -h, b: 0 };
}

const snake = (key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const doorId = (key) => `door_model_home_${snake(key)}`;
/** Where you stand at a door: under its middle, on its floor. */
export function doorSpot(layout, key) {
  const d = layout.doors[key];
  const x = Math.round(d.x);
  return { x, y: Math.round(floorAt(layout.floors[d.floor], x)) };
}
/** The door that leads out to the street the sign is on (the one with no `to`). */
export const frontDoor = (layout) => Object.keys(layout.doors).find((key) => !layout.doors[key].to);
/** What Enter reaches from where you stand, px (game.js interactReach). */
export const ENTER_REACH = 100;
/** A painted seat Enter would reach from a door is sat on by a click, so Enter there takes the door at once. */
export const byDoor = (layout, seat) => Object.values(layout.doors).some((d) => Math.abs(d.x - seat.x) - seat.w / 2 <= ENTER_REACH);
/** Where you come in: inside the front door, or where the layout says (`arrive`: a row's cottage, by its yard's sign). */
export const arriveSpot = (layout) => layout.arrive || doorSpot(layout, frontDoor(layout));

function layerOf(def, layout, world) {
  const W = layout.size[0];
  const width = def.w || W;
  const k = width / W;
  const middle = def.g === 'mg';
  const at = (x, y) => (middle ? { x: world.x(x), y: world.y(y) } : { x: Math.round(x * k), y: Math.round(y) });
  const bare = layout.decos.filter((d) => d.g === def.g);
  const staged = middle ? layout.furniture || [] : [];
  // Furniture stands over the house in the order it is listed, or right under the piece `under` names (a rug under a sofa).
  const list = bare.flatMap((d) => [...staged.filter((f) => f.under === d.n), d]);
  list.push(...staged.filter((f) => !f.under || !bare.some((d) => d.n === f.under)));
  return {
    id: def.id,
    name: def.name,
    z: def.z,
    w: width,
    h: layout.size[1],
    decos: list.map((d, i) => {
      const p = pieceDeco(d);
      return {
        sprite: p.sprite,
        ...(p.src ? { src: p.src } : {}),
        ...(p.frame ? { frame: p.frame } : {}),
        ...at(d.x + (d.flip ? -1 : 1) * (p.dx || 0), d.b + (p.dy || 0)),
        w: Math.round(p.w * k),
        h: Math.round(p.h),
        z: i + 1,
        r: Math.round((d.r || 0) * 10) / 10,
        ...(d.flip ? { flip: true } : {}),
        ...(p.seat ? { seat: p.seat } : {}),
      };
    }),
    filters: { ...def.filters },
  };
}

/**
 * @param {object} home its row in js/model-home.js MODEL_HOMES
 * @param {object} layout its layouts/<layout>.json
 * @param {{ wayOut?: object | null, sign?: object[] }} ctx where the front door lets you out ({ x, y, arrive }, and in a
 *   row the next home's tsid, label and street), and the arms of its own signpost (a layout's `sign`)
 */
export function modelHomeStreet(home, layout, { wayOut = null, sign = [] } = {}) {
  const bounds = boundsOf(layout);
  const world = { x: (px) => Math.round(px + bounds.l) + 0, y: (py) => Math.round(py + bounds.t) + 0 }; // + 0: never -0
  const platforms = Object.entries(layout.floors).flatMap(([name, pts]) => pts.slice(1).map(([x2, y2], i) => ({
    id: `plat_model_home_${name}_${i + 1}`, x1: world.x(pts[i][0]), y1: world.y(pts[i][1]), x2: world.x(x2), y2: world.y(y2), pc_perm: -1, item_perm: -1,
  })));
  // The rim of a balcony or a roof, as the apartment's (js/apartment.js APARTMENT.ledge): jump up on it, walk along it, off its end.
  platforms.push(...Object.entries(layout.ledges || {}).flatMap(([name, pts]) => pts.slice(1).map(([x2, y2], i) => ({
    id: `plat_model_home_ledge_${name}_${i + 1}`, x1: world.x(pts[i][0]), y1: world.y(pts[i][1]), x2: world.x(x2), y2: world.y(y2), pc_perm: -1, item_perm: -1,
  }))));
  // The underside of a roof or ceiling with no level over it stops a rising head. Floors don't: a triple jump takes you up through them.
  platforms.push(...(layout.slabs || []).map((q) => ({ id: `plat_model_home_under_${q.id}`, x1: world.x(q.x1), y1: world.y(q.y), x2: world.x(q.x2), y2: world.y(q.y), pc_perm: 1, item_perm: 1 })));
  const doors = Object.entries(layout.doors).map(([key, d]) => {
    const at = d.to ? doorSpot(layout, d.to) : null;
    return {
      id: doorId(key),
      x: Math.round(d.x),
      y: Math.round(d.b),
      w: Math.round(d.w),
      h: Math.round(d.h),
      sprite: d.sprite,
      ...(d.src ? { src: d.src } : {}),
      key_id: 0,
      requires_level: 0,
      is_locked: false,
      hidden: false,
      connect: d.to
        ? { tsid: home.source, label: d.label || 'The stairs', street: home.tsid, x: world.x(at.x), y: world.y(at.y), hub_id: home.hubId, arrive: at }
        : { tsid: `L${home.way.tsid.slice(1)}`, label: home.way.label, street: home.way.tsid, ...(wayOut || {}), hub_id: home.hubId },
    };
  });
  const barriers = (layout.walls || []).map((w) => ({ id: `wall_model_home_${w.id}`, x: world.x(w.x), y: world.y(w.y), h: w.h, pc_perm: null }));
  const ladders = (layout.ladders || []).map((l) => ({ id: `ladder_model_home_${l.id}`, x: world.x(l.x), y: world.y(l.b), w: l.w, h: l.h }));
  const layers = layout.layers.map((def) => layerOf(def, layout, world));
  const s = layout.sign;
  const signposts = s && sign.length ? [{ id: s.id || 'signpost_model_home', x: world.x(s.x), y: world.y(s.b), w: s.w, h: s.h, connects: sign }] : [];
  return {
    source: layout.source,
    reconstructed: true,
    tsid: home.tsid,
    label: home.label,
    hubId: home.lab ? LAB_HUB : home.hubId,
    hubName: home.hubName,
    swf_file: layout.swfs,
    bounds,
    platforms,
    layers,
    signposts,
    doors,
    ...(layout.seats?.length ? { seats: layout.seats.map((q) => (byDoor(layout, q) ? { ...q, byDoor: true } : q)) } : {}),
    barriers,
    stats: { platformCount: platforms.length, layerCount: layers.length, decoCount: layers.reduce((n, l) => n + l.decos.length, 0), signpostCount: signposts.length, doorCount: doors.length, ladderCount: ladders.length, barrierCount: barriers.length },
    gradient: { ...layout.sky },
    ...(layout.endShade ? { endShade: layout.endShade } : {}),
    ladders,
    why: { ...layout.why },
  };
}

/** Its row in the street index. One for the Testers' Lab only goes by the Lab's name there, and is `unlisted`. */
/** The region the Lab's own places are listed under, whatever region's music and sky they borrow. */
export const LAB_HUB = '67';
export function modelHomeIndexEntry(home, street) {
  return { ...(home.lab ? { unlisted: true } : {}), label: home.lab ? home.way.label : street.label, file: `assets/streets/${street.tsid}.json`, hubId: home.lab ? LAB_HUB : street.hubId, hubName: street.hubName, platforms: street.platforms.length, decos: street.stats.decoCount, reconstructed: true };
}

/** A signpost's arm to it: a row's first home has the row's name on its way-in sign (`label`). */
export function wayArm(home, layout, label = home.label) {
  return { tsid: home.source, label, hub_id: home.hubId, arrive: arriveSpot(layout) };
}
