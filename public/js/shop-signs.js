/**
 * I1217: the white signs a shop's prices are written on, as Glitch drew them (glitch-client
 * InLocationAnnouncementOverlay.as 269-314): the small standing sign on a Storage Display Box
 * (bubble_placard, 2 px narrower at each side of its top) and the hang tag on furniture for sale
 * (bubble_price_tag: its left end cut to a point_w of 6, a #666666 hole at 4, half way down).
 *
 * Both are a container of their own beside the piece, never inside it, so a piece turned to face the
 * other way never mirrors its price. The soft shadow (StaticFilters.as anncText_DropShadow: 2 px at 45
 * degrees, blur 3, alpha .7) goes all the way round, or a white sign is lost on a white wall. It is
 * drawn as shapes, not a filter: a shop can have thirty boxes on one wall.
 *
 * The client's style sheet (sale_price) is lost: the grey of the words is read from player snaps.
 */
import { priceText } from './price.js?v=35cd2331';
import { WORLD_FONT_FAMILY } from './world-text.js?v=965e337a';

export const SHOP_SIGN = Object.freeze({
  white: 0xffffff,
  ink: 0x4a4a4a,
  hole: 0x666666,
  height: 21,
  pad: 7,
  slant: 3,
  point: 6,
  holeR: 1.6,
  // Each pass of the shadow: how far past the sign it reaches, how far it falls, how dark.
  shadow: Object.freeze([[2.5, 1.5, 0.07], [1.5, 1.5, 0.1], [0.5, 1.5, 0.2]]),
});

/** A sign's outline, its foot's middle at 0, 0 and `grow` px larger all round: [x, y, ...]. */
export function signOutline(kind, w, grow = 0) {
  const { height: h, slant, point } = SHOP_SIGN;
  const l = -w / 2 - grow;
  const r = w / 2 + grow;
  const t = -h - grow;
  const b = grow;
  if (kind === 'tag') {
    const q = (b - t) / 4;
    return [l + point, t, r, t, r, b, l + point, b, l, b - q, l, t + q];
  }
  return [l + slant, t, r - slant, t, r, b, l, b];
}

/**
 * A price on its white sign, standing on 0, 0. `kind`: 'sign' on a box, 'tag' on furniture for sale.
 * The caller places it, and destroys it with its children.
 */
export function createShopSign(PIXI, price, kind = 'sign') {
  const S = SHOP_SIGN;
  const root = new PIXI.Container();
  const text = new PIXI.Text({ text: priceText(price), style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: S.ink, padding: 2 } });
  text.resolution = 3;
  text.anchor.set(0.5);
  // The hole's end of a tag is no room for words.
  const lead = kind === 'tag' ? S.point : 0;
  const w = Math.ceil(text.width) + S.pad * 2 + lead;
  text.x = lead / 2;
  text.y = -S.height / 2;
  const g = new PIXI.Graphics();
  for (const [grow, drop, alpha] of S.shadow) {
    g.poly(signOutline(kind, w, grow).map((v, i) => (i % 2 ? v + drop : v + drop / 2))).fill({ color: 0x000000, alpha });
  }
  g.poly(signOutline(kind, w)).fill({ color: S.white });
  if (kind === 'tag') g.circle(-w / 2 + 5, -S.height / 2, S.holeR).fill({ color: S.hole });
  root.addChild(g, text);
  root.signW = w;
  return root;
}
