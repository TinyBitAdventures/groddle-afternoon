/**
 * A lit Fireplace's fire in a room (#1173, ours; the rules are js/home-fireplace.js). homes-feature
 * furnitureView calls attachFireplaceFire on a Fireplace whose fire is lit, for the owner and for a
 * visitor alike.
 *
 * - The plain Fireplace and the Solid Stone Fireplace (413): Tiny Speck's own lit fire (never shipped,
 *   js/fireplace-fire-data.js), an overlay on the firebox playing its loop.
 * - Every other style: the Tabletop Fire (708) standing in the firebox (FIRE_SPOTS), through the glass
 *   where the style has some, and the art in front of the firebox (its `front`) drawn again over it.
 *
 * Both play through js/furniture-anim.js as any animated style does (one clock, frames loaded while on
 * screen, the first frame only under reduced motion and in lite graphics). They lie in a holder over
 * the piece's art in the art's own 1x px (box.fire), mirrored with it; nothing in it takes the pointer.
 */

import { FIREPLACE_FIRE } from './fireplace-fire-data.js?v=5a1c203d';
import { TABLE_FIRE, fireSpot } from './home-fireplace.js?v=d9ea6272';
import { attachFurnitureAnim, furnitureAnim } from './furniture-anim.js?v=e3c0bd1f';
import { anchorBottomCentre } from './sprite-feet.js?v=d9848500';
import { frameTexture, isLoaded, onLoaded, textureFromUrl } from './textures.js?v=0b52501e';

/** Over the art and its own loop (furniture-anim adds that layer later). */
const FIRE_Z = 5;

/** A holder over `spr` in the art's 1x px from its top-left (w x h), mirrored and scaled with it. */
function artHolder(PIXI, spr, w, h, label) {
  const c = new PIXI.Container();
  c.label = label;
  c.eventMode = 'none';
  c.scale.copyFrom(spr.scale);
  c.x = spr.x - spr.anchor.x * w * spr.scale.x;
  c.y = spr.y - spr.anchor.y * h * spr.scale.y;
  return c;
}

/**
 * Draw the lit fire on a Fireplace's view. `art` is the piece's art ({ path, w, h } in 1x px), `spr` its
 * Sprite. Returns the holder (box.fire), or null when the style has no place for a fire.
 */
export function attachFireplaceFire(PIXI, box, spr, upgradeId, art) {
  if (!PIXI || !box || !spr || !art) return null;
  const own = FIREPLACE_FIRE[upgradeId || ''];
  const spot = own ? null : fireSpot(upgradeId);
  if (!own && !spot) return null;
  box.sortableChildren = true;
  const fire = artHolder(PIXI, spr, art.w, art.h, 'fireplace-fire');
  fire.zIndex = FIRE_Z;
  box.addChild(fire);
  box.fire = fire;
  if (own) {
    // Tiny Speck's lit firebox, its own piece: the overlay's first frame, its loop played over it.
    const holder = new PIXI.Container();
    holder.eventMode = 'none';
    holder.x = own.at[0];
    holder.y = own.at[1];
    const o = new PIXI.Sprite(textureFromUrl(own.path));
    o.label = 'fireplace-fire-ts';
    holder.addChild(o);
    fire.addChild(holder);
    attachFurnitureAnim(PIXI, holder, o, 'furniture_fireplace', `lit${upgradeId || ''}`, { row: own });
    fire.fireKind = 'ts';
    return fire;
  }
  // The Tabletop Fire standing on the firebox's floor.
  const holder = new PIXI.Container();
  holder.eventMode = 'none';
  holder.alpha = spot.alpha;
  const f = new PIXI.Sprite(textureFromUrl(TABLE_FIRE.path));
  f.label = 'fireplace-fire-708';
  anchorBottomCentre(f, 'held'); // set in the fireplace's firebox (FIRE_SPOTS), not standing on a line
  f.scale.set(spot.scale);
  f.x = spot.x;
  f.y = spot.y;
  holder.addChild(f);
  fire.addChild(holder);
  if (furnitureAnim(TABLE_FIRE.classTsid, TABLE_FIRE.upgradeId)) attachFurnitureAnim(PIXI, holder, f, TABLE_FIRE.classTsid, TABLE_FIRE.upgradeId);
  fire.fireKind = '708';
  if (spot.front) {
    // The part of the art in front of the firebox, drawn again over the fire once the art is loaded.
    const [x, y, w, h] = spot.front;
    const put = () => {
      if (fire.destroyed || spr.destroyed || !spr.texture?.source) return;
      const front = new PIXI.Sprite(frameTexture(spr.texture.source, new PIXI.Rectangle(x, y, Math.min(w, art.w - x), Math.min(h, art.h - y))));
      front.label = 'fireplace-front';
      front.eventMode = 'none';
      front.x = x;
      front.y = y;
      fire.addChild(front);
      fire.front = front;
    };
    if (isLoaded(spr.texture)) put();
    else onLoaded(spr.texture, put);
  }
  return fire;
}
