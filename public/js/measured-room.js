/**
 * Rooms and race courses drawn from a measured layout: Tiny Speck's own pieces where players' whole-street pictures have
 * them (tools/room-pieces/readme.md). The street renderer draws them, so a layer's colours, sharp copies and phone budgets
 * are a street's. A layout is in the picture's px, 0, 0 its top left:
 *
 *   { size: [w, h], sky: [top, bottom], layers: [{ front?, filters, decos: [[piece, x centre, foot, w, h, degrees, mirrored, id?], ..] }] }
 *
 * layers back to front; `front` ones stand before players. `filters` as a street file's (brightness, contrast, saturation,
 * tintColor, tintAmount).
 */

/** PURE: the street JSON the renderer takes. */
export function measuredStreet(layout, { tsid = 'measured', label = '' } = {}) {
  const [w, h] = layout.size;
  let back = -layout.layers.length - 1;
  let front = 0;
  const layers = layout.layers.map((l, i) => ({
    id: `T_measured_${i}`,
    name: `measured ${i}`,
    z: l.front ? (front += 1) : (back += 1),
    w,
    h,
    decos: l.decos.map(([sprite, x, y, dw, dh, r = 0, flip = 0, id], k) => ({ sprite, x, y, w: dw, h: dh, z: k + 1, r, ...(flip ? { flip: true } : {}), ...(id ? { id } : {}) })),
    filters: { ...l.filters },
  }));
  layers.push({ id: 'middleground', name: 'middleground', z: 0, w, h, decos: [], filters: {} });
  return { tsid, label, reconstructed: true, bounds: { l: 0, r: w, t: 0, b: h }, platforms: [], layers, signposts: [], doors: [], barriers: [], ladders: [], gradient: { top: layout.sky[0], bottom: layout.sky[1] } };
}

/**
 * The layout as a scene background (engine.enterScene, a quest room's build). The game keeps its front layers
 * (`frontView`) before players by itself. A quest room adds what moves or changes to it with `view.addChild`.
 */
export function measuredView(engine, layout, opts) {
  return engine.buildStreetScene(measuredStreet(layout, opts), {});
}
