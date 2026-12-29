/**
 * The treehouse store (idea I883; Austin 2026-12-29: "a place to keep things under the Treehouse deck"; ours,
 * inventions treehouse-store). The low shelf under the deck is in Glitch's own treehouse_interior_01, but the
 * layout file of its template (LLI1811ADFH1232, "GF_POL") is lost and nothing says anyone could stand on it. Here
 * it is a floor: a hatch in the deck, a short ladder down, a plank to stand on. No furniture on it, so it stays a
 * store and not a second room.
 *
 * What lies on it is the owner's to pick up, nobody else's: a house attic's rule (#1136, js/drops-mp.js
 * atticPickupRule, groddle-afternoon-server drops.go treehouseStoreStack). A visitor can climb down and look, but
 * can't leave anything there, or it would be out of their own reach.
 *
 * PURE: world px, as js/treehouse.js TREEHOUSE lays the room out (the deck's walk line at 620). The pictures are
 * js/treehouse-store-view.js; js/treehouse.js adds the lines, walls and ladder to the room's.
 */

export const TREEHOUSE_STORE = Object.freeze({
  /** The shelf's walk line (the art's plank, y 158 + 665), from its open left end to the log wall at its right. */
  y: 823,
  /** It starts just short of the yard's trunk wall (x 390), so nobody steps off it into a gap between the two. */
  x1: 386,
  x2: 1180,
  /** Where the plank's own art starts, and the first and last x a dropped thing may be set on it. */
  plankX: 424,
  dropX1: 450,
  dropX2: 1160,
  /** The deck's underside over it. */
  top: 690,
  /** The plank's front goes down to here. */
  foot: 857,
  /**
   * The hatch and the ladder under it: past the furniture's middle, and out of Enter's reach (100 px past its 96 px
   * hit box, game.js enterChoicesHere) from where you arrive (1180), so Enter there still means the door alone.
   */
  hatchX: 1026,
});

/**
 * Whose floor a stack lies on is read from where it was put down (x, y in the room): anything saved between the
 * deck and just under the shelf, right of the yard, is in the store. The deck's own stacks lie at 640 at most
 * (home-decor.js PLAT_DEPTH front), and what an old save has far down under the room (#1163, y 1260) is not in it:
 * that still comes up onto the deck, anyone's as before. Matches drops.go treehouseStore*.
 */
export const TREEHOUSE_STORE_BAND = Object.freeze({ left: 390, top: 660, bottom: 840 });

/** Whether room (x, y) is in the store. PURE. */
export function inTreehouseStore(x, y) {
  const B = TREEHOUSE_STORE_BAND;
  const px = Number(x);
  const py = Number(y);
  return Number.isFinite(px) && Number.isFinite(py) && px >= B.left && py >= B.top && py < B.bottom;
}

/**
 * The shelf's walk line. `keepBelow`: a stack saved under every floor of the room does not come up onto it
 * (js/walk-surface.js underFloorRestY): what lay on the deck that way before there was a store stays on the deck.
 * PURE.
 */
export function treehouseStoreLine() {
  const S = TREEHOUSE_STORE;
  return { id: 'treehouse-store', x1: S.x1, y1: S.y, x2: S.x2, y2: S.y, pc_perm: -1, item_perm: -1, keepBelow: true };
}

/** The ladder (game.js climb walls) from the deck (`floorY`) down to the shelf. PURE. */
export function treehouseStoreLadder(floorY = 620) {
  return { id: 'treehouse-store-ladder', x: TREEHOUSE_STORE.hatchX, yTop: floorY, yBot: TREEHOUSE_STORE.y };
}

/**
 * The store's walls (barriers: solid both ways): the log wall at its right end, from the deck to the scene's foot
 * (`bottom`), and in a Ground treehouse the earth at its left end too. A hanging one is open there: you step off
 * the plank down into the yard. PURE.
 */
export function treehouseStoreWalls(floorY = 620, bottom = 1260, ground = false) {
  const S = TREEHOUSE_STORE;
  const wall = (id, x) => ({ id, x, y: floorY, h: bottom - floorY, pc_perm: null, item_perm: null });
  return [
    ...(ground ? [wall('treehouse-store-earth', S.plankX - 6)] : []),
    wall('treehouse-store-end', S.x2 - 2),
  ];
}

/**
 * Where a stack let go over the store in Decoration Mode lands (world x), or null when the pointer (world x, y) is
 * not under the deck there. `attic: true` as a house attic's: the owner's own, locked to them. PURE.
 */
export function treehouseStoreDrop(x, y) {
  const S = TREEHOUSE_STORE;
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py) || px < TREEHOUSE_STORE_BAND.left || py < S.top) return null;
  return { x: Math.round(Math.max(S.dropX1, Math.min(S.dropX2, px))), y: S.y, on: null, attic: true };
}

/**
 * A Ground treehouse stands on the forest floor, whose earth is drawn in front of the room's underside: this is the
 * hollow left open in it, the shelf and the round wall's log ends showing (world px, `top` the earth's top edge).
 * PURE: [x, y] points, left to right along the earth's edge, each a curve's end with its control point.
 */
export function treehouseStoreHollow(top = 644) {
  return {
    from: [150, top],
    curves: [
      [222, top, 236, 690],
      [256, 772, 318, 822],
      [352, 862, 430, 866],
      [800, 878, 1170, 866],
      [1262, 860, 1300, 784],
      [1330, 716, 1348, 690],
      [1362, top, 1440, top],
    ],
  };
}

/**
 * The store's part of the room's inside at night (js/treehouse.js treehouseNightInside): a flat [x, y, ...] outline,
 * the shelf's box under a hanging treehouse, and in a Ground one the whole hollow in the earth. PURE.
 */
export function treehouseStoreNight(ground = false, top = 644, steps = 8) {
  const S = TREEHOUSE_STORE;
  if (!ground) return [S.plankX, S.top, S.x2, S.top, S.x2, S.foot, S.plankX, S.foot];
  const H = treehouseStoreHollow(top);
  const out = [...H.from];
  let [x0, y0] = H.from;
  for (const [cx, cy, x, y] of H.curves) {
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const at = (a, b, c) => Math.round(((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c) * 10) / 10;
      out.push(at(x0, cx, x), at(y0, cy, y));
    }
    [x0, y0] = [x, y];
  }
  return out;
}

/** How far down a Ground treehouse's front bush is drawn, so none stands across the hollow. PURE. */
export function treehouseStoreBushDrop(x, halfW = 200) {
  return x + halfW > 236 && x - halfW < 1330 ? 205 : 0;
}

/** The words (ours). */
export const TREEHOUSE_STORE_TEXT = Object.freeze({
  hatch: 'Hatch',
  hatchTip: 'Down to the store under the deck',
  down: 'Climb down',
  ladder: 'Ladder',
  ladderTip: 'Up to the deck',
  up: 'Climb up',
  /** A visitor's drop there (the server's refusal says the same: drops.go dropTextStore). */
  ownerOnly: 'Only the owner can keep things there, so it stays in your pack.',
});

/** The store's two targets: the hatch on the deck and the ladder's foot. `mp_`: a visitor's (neighbours-mp-feature). */
export const TREEHOUSE_STORE_CLASS = Object.freeze({ hatch: 'treehouse_store_hatch', ladder: 'treehouse_store_ladder' });

/** The one verb of a store target, or null for any other. PURE. */
export function treehouseStoreVerbs(target) {
  const T = TREEHOUSE_STORE_TEXT;
  const row = { [TREEHOUSE_STORE_CLASS.hatch]: ['store_down', T.down], [TREEHOUSE_STORE_CLASS.ladder]: ['store_up', T.up] }[target?.classId];
  return row ? [{ id: row[0], label: row[1], tooltip: target.subtitle || '', enabled: true, reason: '', primary: true, durationMs: 0 }] : null;
}

/** Where a store target's verb stands you: on the shelf by the ladder's foot, or on the deck by the hatch. Null for any other. PURE. */
export function treehouseStoreStep(target, verbId, floorY = 620) {
  const x = TREEHOUSE_STORE.hatchX;
  if (target?.classId === TREEHOUSE_STORE_CLASS.hatch && verbId === 'store_down') return { x, y: TREEHOUSE_STORE.y };
  if (target?.classId === TREEHOUSE_STORE_CLASS.ladder && verbId === 'store_up') return { x, y: floorY };
  return null;
}
