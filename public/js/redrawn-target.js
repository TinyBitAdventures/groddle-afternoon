/**
 * A thing in the world drawn again while something holds its target (report #1581). An open verb menu,
 * a walk over to it and a running action (public/game.js requestVerb, updateCurrentAction) all keep the
 * target they began with, and do nothing once its sprite is gone ("the thing was just removed"). A
 * feature that takes its hit boxes down and draws them again when the site answers swept that target
 * away under the menu: the row picked next closed the menu and did nothing, and the menu had to be
 * opened a second time. In Glitch the itemstack stayed the same one through every update
 * (Itemstack.as: the state changes, the view redraws).
 *
 * redrawnTarget(was, spec): the target to register for `spec`. `was`, the one just unregistered, when
 * it is the same thing (same feature, class, owner side and piece): the same object with the new
 * sprite, name and state; else `spec` itself.
 */
export function redrawnTarget(was, spec) {
  if (!was || was === spec || was.featureId !== spec.featureId || was.classId !== spec.classId) return spec;
  const a = was.state || {};
  const b = spec.state || {};
  if (Boolean(a.owner) !== Boolean(b.owner) || a.itemClass !== b.itemClass || a.uid !== b.uid) return spec;
  return Object.assign(was, spec);
}
