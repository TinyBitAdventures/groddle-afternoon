/**
 * The see-through preview of a thing you carry is a copy of the thing as it is drawn now: its size, which way
 * it faces, its tint, and every picture that makes it up (a dyed banner's cloth and crest). A preview built again from
 * the art alone faced the other way for a mirrored Mailbox and was 1.67 times too big for a Vine Radio.
 *
 * drawnCopy(PIXI, node) copies what shows of `node` (a sprite, or a holder of several) with its own place, scale, turn,
 * tint and see-throughness. A playing sprite is copied as the frame it shows. The copy is never clickable and owns no
 * picture: destroying it leaves the thing's art alone. null for nothing to show.
 */
const xy = (to, from) => {
  if (to && from) to.set(from.x, from.y);
};

export function drawnCopy(PIXI, node) {
  if (!PIXI || !node || node.destroyed) return null;
  const pictured = node.texture && node.anchor && node.renderable !== false;
  const drawn = !pictured && node.context && typeof node.context.clone === 'function' && node.renderable !== false;
  const kids = (node.children || [])
    .filter((c) => c && !c.destroyed && c.visible !== false)
    .map((c) => drawnCopy(PIXI, c))
    .filter(Boolean);
  if (!pictured && !drawn && !kids.length) return null;
  let own = null;
  if (pictured) {
    own = new PIXI.Sprite(node.texture);
    xy(own.anchor, node.anchor);
  } else if (drawn) own = new PIXI.Graphics(node.context.clone());
  // A sprite takes no children, so a picture with more on it goes in a holder with them.
  const copy = own && !kids.length ? own : new PIXI.Container();
  if (copy !== own) for (const k of [own, ...kids]) if (k) copy.addChild(k);
  if (own && node.tint != null) own.tint = node.tint;
  xy(copy.position, node.position);
  xy(copy.scale, node.scale);
  xy(copy.pivot, node.pivot);
  xy(copy.skew, node.skew);
  copy.rotation = node.rotation || 0;
  copy.alpha = node.alpha ?? 1;
  if (node.blendMode && node.blendMode !== 'inherit') copy.blendMode = node.blendMode;
  copy.eventMode = 'none';
  return copy;
}
