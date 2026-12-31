/**
 * The rooms within a home, for Decorate (js/home-decor.js): a Bog apartment's round rooms (js/bog-apartment.js), a
 * model home's (js/model-home-rooms.js), or none, for the homes that are one room. Which it is comes from the
 * room's own decor (its place and layout) and what the scene says of it, never from a "home shown now" (#1759:
 * two apartments sharing one).
 *
 * roomPodsFor answers null or { kind, style, main(), at(x, y), nearest(x, y, fit), all() }, each room in the shape
 * bogAllPodBounds gives. Every x and y is room px.
 */
import { BOG_APARTMENT_STYLES, bogAllPodBounds, bogFurnitureBounds, bogNearestPod, bogPodAt } from './bog-apartment.js?v=b84a8307';
import { modelHomeOf, modelNearestRoom, modelRoomAt, modelRoomX } from './model-home-rooms.js?v=417b734e';

/** A model home's decor (home-decor.js normalizeHomeDecorState): `place: 'model'`, its `layout` the home's. */
export const MODEL_PLACE = 'model';
export const isModelDecor = (state) => state?.place === MODEL_PLACE;

/** The Bog layout a room is drawn in: `told` by the scene (false: not a Bog apartment), else the apartment's own, or null. PURE. */
export function bogStyleOf(state, told = null) {
  if (told === false || isModelDecor(state)) return null;
  if (told && BOG_APARTMENT_STYLES.includes(told)) return told;
  if (state?.place === 'apartment' && BOG_APARTMENT_STYLES.includes(state?.bogLayout)) return state.bogLayout;
  return null;
}

/** The rooms of `state`'s home, or null: one room, or a model home whose file is not here yet. */
export function roomPodsFor(state, told = null) {
  if (isModelDecor(state)) {
    const home = modelHomeOf(state.layout);
    return home && {
      kind: MODEL_PLACE,
      style: home.layout,
      width: home.width,
      main: () => home.main,
      all: () => home.pods,
      at: (x, y) => modelRoomAt(home, x, y),
      nearest: (x, y, fit = null) => modelNearestRoom(home, x, y, fit),
    };
  }
  const style = bogStyleOf(state, told);
  if (!style) return null;
  const fixtures = state?.bogFixtures;
  return {
    kind: 'bog',
    style,
    main: () => bogFurnitureBounds(style, fixtures),
    all: () => bogAllPodBounds(style, fixtures),
    at: (x, y) => bogPodAt(style, x, y, fixtures),
    nearest: (x, y) => bogNearestPod(style, x, y, fixtures),
  };
}

/** A model home's room keeps a piece on its own walls and off all its doors (modelRoomX); undefined for any other room. */
export function modelPodX(pod, x, fit) {
  if (pod?.model !== true) return undefined;
  return modelRoomX(pod, x, fit) ?? Math.round((pod.standLeft + pod.standRight) / 2);
}
