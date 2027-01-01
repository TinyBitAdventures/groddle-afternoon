/**
 * The empty home behind a model street's doors (js/quarter.js `layout`; own-a-model-home): the model home itself, less its
 * furniture. Written to public/assets/home-interiors/<name>.json by build.mjs, from the same layout file as the model
 * home's street, so the two never differ but for what is taken out: `furniture`, and the pieces of the measured house that
 * are furniture too, named in the layout's `loose`. PURE.
 *
 * The file is a street as the game's own renderer draws one (js/street-render.js buildStreetView: layers, platforms,
 * barriers, bounds, gradient) with no signpost, no seats and no doors that lead to a street, and `home`, what the game must
 * know of it, all in the picture's px (0, 0 the top left, which are a scene's own px):
 *
 *   layout     its name, as a row of the save's `modelRooms` keeps it
 *   size       [w, h], and `width`
 *   rooms, stairs, entry, gardens, pen   where furniture, gardens and animals go, in the shape js/model-home-rooms.js
 *              reads. A floor that slopes is several rooms that touch, each 6 px off its walk line at most. A stair
 *              also has its door's `id` and size, `label`, and where it sets you down (`toX`, `toY`); `entry` is just inside
 *              the front door, the way in and out. A garden's `y` is the walk line under it unless the layout gives one (a bed
 *              drawn on the roof), and `tall` says whether a tree has open sky over it there
 *   doors      the art of the stairs and the front door, as a street's `doors` have it but with nowhere to lead
 *   gate       { x, y }: where the show home's own signpost stands, an owner's Back Gate (a layout's `sign`)
 *   closet     { x, y }: the foot of the double doors of the show home's storage, Glitch's own there (js/estate-closet.js)
 *   night      { rooms }: the outlines the lamps' light keeps inside (js/model-home.js `night`)
 *   openAir    where snow falls, [[x1, y1, x2, y2], ..] (js/model-home.js `openAir`)
 */
import { HOME_KINDS } from '../../public/js/home-kinds.js?v=c82a73fb';
import { doorId, doorSpot, floorAt, frontDoor, modelHomeStreet } from './street.mjs';

/** Each layout for sale and the model home it is (js/model-home.js, by its layout file). */
export const INTERIORS = Object.freeze({ 'alakol-large': 'large-alakol', 'alakol-medium': 'medium-alakol' });

/** One that waits with its street (js/winter-block.js): written by tools/waiting-streets.mjs, never under public/. */
export const WAITING_INTERIORS = Object.freeze({ 'snow-home': 'snow-home' });

/** The layout with nothing in it that a player would bring: no `furniture`, and none of the house pieces `loose` names. */
export function emptied(layout) {
  const loose = new Set(layout.loose);
  for (const n of loose) if (!layout.decos.some((d) => d.n === n)) throw new Error(`no ${n} in the home to take out`);
  return { ...layout, furniture: [], seats: [], decos: layout.decos.filter((d) => !loose.has(d.n)) };
}

/** Where the show home's storage doors stand: the cabinet among its `furniture`, or the drawn house's own piece of them. */
function closetOf(layout) {
  const at = layout.furniture.find((d) => d.n === 'bag_cabinet_alakol_4_4') || layout.decos.find((d) => d.n === 'placeholder_storage');
  if (!at) throw new Error('no storage doors in the home');
  return { x: Math.round(at.x), y: Math.round(at.b) };
}

/** @param {string} name the interior's (INTERIORS); @param {object} home the model home's row; @param {object} layout its layout */
export function homeInterior(name, home, layout) {
  const H = layout.home;
  const { bounds, gradient, platforms, barriers, ladders, layers, doors, stats, hubName, source, swf_file } = modelHomeStreet(home, emptied(layout));
  const front = frontDoor(layout);
  const door = (key) => ({ id: doorId(key), ...doorSpot(layout, key), w: Math.round(layout.doors[key].w), h: Math.round(layout.doors[key].h) });
  const stairs = Object.entries(layout.doors).filter(([, d]) => d.to).map(([key, d]) => {
    const to = doorSpot(layout, d.to);
    return { ...door(key), to: doorId(d.to), label: d.label || 'The stairs', toX: to.x, toY: to.y };
  });
  return {
    source,
    reconstructed: true,
    tsid: HOME_KINDS.model.scene,
    label: 'Model Home',
    hubId: home.hubId,
    hubName,
    swf_file,
    bounds,
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers,
    stats: { ...stats, doorCount: 0 },
    gradient,
    ladders,
    home: {
      layout: name,
      size: [...layout.size],
      width: layout.size[0],
      rooms: H.rooms,
      stairs,
      entry: door(front),
      doors: doors.map(({ connect, ...art }) => art),
      gardens: H.gardens.map(({ y, ...g }) => ({ ...g, y: y ?? Math.round(floorAt(layout.floors.yard, g.x)) })),
      pen: { ...H.pen },
      ...(layout.sign ? { gate: { x: layout.sign.x, y: layout.sign.b } } : {}),
      closet: closetOf(layout),
      night: { rooms: (H.night || home.night?.rooms).map((p) => [...p]) },
      openAir: home.openAir.map((r) => [...r]),
    },
    why: {
      home: 'Ours: the model home itself, empty, for whoever buys one like it (tools/model-home/interior.mjs). The rooms, garden spots and pen are measured on its own picture.',
      floors: layout.why.floors,
    },
  };
}
