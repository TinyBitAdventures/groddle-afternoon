/**
 * The treehouse store's pictures (js/treehouse-store.js; idea I883): the ladder under the deck, the hatch in it with
 * the ladder's top flush with the hole (Austin 2026-12-29: it stood out over the deck, in front of the furniture), and a Ground treehouse's earth with a hollow left for the store. The hatch
 * (hatch_hole_back, hatch_hole_middleplus_frame) and the ladder (groddle_ladder_tile_*_basicWood) are Tiny Speck's
 * decos (CC0). `deco` draws one: homes-feature.js decoSprite. For your treehouse and one you visit alike.
 */
import { TREEHOUSE_STORE, TREEHOUSE_STORE_CLASS, TREEHOUSE_STORE_TEXT, treehouseStoreHollow } from './treehouse-store.js?v=f6203f08';

const RUNG = Object.freeze({ s: 'groddle_ladder_tile_center_00_basicWood', w: 56, h: 45, scale: 1 });
const FOOT = Object.freeze({ s: 'groddle_ladder_tile_cap_1_basicWood', w: 56, h: 45, scale: 1 });
const HOLE = Object.freeze({ s: 'hatch_hole_back', w: 150, h: 31, scale: 1 });
const FRAME = Object.freeze({ s: 'hatch_hole_middleplus_frame', w: 130, h: 9, scale: 1 });
/** The room art sliced across the deck front below the hatch so a climber passes through the hole, not outside it. */
const DECK_ART = Object.freeze({ s: 'treehouse_interior_01', w: 1353, h: 737, top: 158, scale: 1 });
const FOREGROUND_HALF_W = 96;
/** Above avatars (zIndex 50) and below front furniture (90), matching bog-apartment.js bogApartmentHoleForeground. */
export const TREEHOUSE_HATCH_FRONT_Z = 85;
/** The hatch's front edge on the deck, a little under its walk line. */
const HATCH_DY = 16;

/** The ladder under the deck, from the plank up to the deck's underside (world px), behind whoever climbs it. */
export function treehouseStoreLadderView(PIXI, deco) {
  const S = TREEHOUSE_STORE;
  const box = new PIXI.Container();
  box.label = 'treehouse-store-ladder';
  // Whole tiles only, none over the deck's front plank.
  for (let y = S.y + 3, i = 0; y - RUNG.h >= S.top - 2; y -= RUNG.h, i += 1) box.addChild(deco(PIXI, i ? RUNG : FOOT, S.hatchX, y));
  return box;
}

/**
 * The hatch on the deck and, below it, the ladder's foot: the two sprites their targets are registered on, in the
 * entity layer in front of the furniture, so nothing set out on the deck hides the way down. { hatch, ladder }.
 */
export function treehouseStoreSprites(engine, deco, floorY = 620) {
  const { PIXI } = engine;
  const S = TREEHOUSE_STORE;
  const hatch = new PIXI.Container();
  const dark = new PIXI.Graphics();
  const w = HOLE.w;
  const inside = [-w / 2 + 12, 0, -w / 2 + 40, -HOLE.h + 7, w / 2 - 22, -HOLE.h + 7, w / 2 - 40, 0];
  dark.poly(inside).fill({ color: 0x14110c, alpha: 0.92 });
  hatch.addChild(dark, deco(PIXI, HOLE, 0, 0));
  // The ladder's top, seen down in the hole and cut off at its rim: nothing of it stands over the deck.
  const rung = deco(PIXI, RUNG, 0, -2);
  const rim = new PIXI.Graphics();
  rim.poly(inside).fill(0xffffff);
  rung.mask = rim;
  hatch.addChild(rim, rung);
  Object.assign(hatch, { x: S.hatchX, y: floorY + HATCH_DY, zIndex: 9, label: 'treehouse-store-hatch', _worldHitW: 96, _worldHitH: 44 });

  // Foreground cover above avatars (zIndex 85): the deck's front edge and beam sliced from the room art plus the
  // hatch's front lip (`FRAME`), so climbing down or up passes cleanly through the hole instead of in front of it.
  const frontY = floorY + HATCH_DY;
  const frontH = Math.max(0, S.top - frontY);
  const front = new PIXI.Container();
  front.label = 'treehouse-store-hatch-front';
  front.zIndex = TREEHOUSE_HATCH_FRONT_Z;
  front.eventMode = 'none';
  front.interactiveChildren = false;
  if (frontH > 0) {
    const deck = deco(PIXI, DECK_ART, DECK_ART.w / 2, DECK_ART.top + DECK_ART.h);
    deck.label = 'treehouse-store-deck-lip';
    const mask = new PIXI.Graphics();
    mask.label = 'treehouse-store-deck-lip-mask';
    mask.rect(S.hatchX - FOREGROUND_HALF_W, frontY, FOREGROUND_HALF_W * 2, frontH).fill(0xffffff);
    deck.mask = mask;
    front.addChild(mask, deck);
  }
  const lip = deco(PIXI, FRAME, S.hatchX - 4, frontY + 4);
  lip.label = 'treehouse-store-hatch-frame';
  front.addChild(lip);

  // The ladder is drawn with the room: this is only its hit area (nothing drawn).
  const ladder = new PIXI.Container();
  const hit = new PIXI.Graphics();
  hit.rect(-40, -(S.y - S.top), 80, S.y - S.top).fill({ color: 0xffffff, alpha: 0.001 });
  ladder.addChild(hit);
  Object.assign(ladder, { x: S.hatchX, y: S.y, zIndex: 9, label: 'treehouse-store-foot', _worldHitW: 80, _worldHitH: S.y - S.top });
  engine.entityLayer.addChild(hatch, ladder, front);
  return { hatch, ladder, front };
}

/** The two targets on those sprites, for the feature that owns the scene. Returns { hatch, ladder }. */
export function registerTreehouseStore(engine, featureId, sprites, state = {}) {
  if (!sprites?.hatch) return {};
  const T = TREEHOUSE_STORE_TEXT;
  const add = (kind, label, subtitle) => engine.register({ classId: TREEHOUSE_STORE_CLASS[kind], featureId, label, subtitle, sprite: sprites[kind], state: { ...state } });
  return { hatch: add('hatch', T.hatch, T.hatchTip), ladder: add('ladder', T.ladder, T.ladderTip) };
}

/**
 * A Ground treehouse's earth in front of the room's underside, from `top` down to `bottom` and `right`, with the
 * store's hollow left open (js/treehouse-store.js treehouseStoreHollow). White, for the caller's tint.
 */
export function treehouseStoreEarth(PIXI, { top, bottom, right }) {
  const H = treehouseStoreHollow(top);
  const earth = new PIXI.Graphics();
  const edge = (g) => {
    g.moveTo(...H.from);
    for (const c of H.curves) g.quadraticCurveTo(...c);
    return g;
  };
  earth.moveTo(0, top).lineTo(...H.from);
  for (const c of H.curves) earth.quadraticCurveTo(...c);
  earth.lineTo(right, top).lineTo(right, bottom).lineTo(0, bottom).closePath().fill(0xffffff);
  // The cut earth's edge, a little darker, so the hollow reads as dug out.
  edge(earth).stroke({ color: 0xc4c4c4, width: 9, alpha: 1, cap: 'round', join: 'round' });
  edge(earth).stroke({ color: 0x8c8c8c, width: 3, alpha: 1, cap: 'round', join: 'round' });
  return earth;
}
