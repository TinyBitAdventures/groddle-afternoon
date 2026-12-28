/**
 * The guestbook in a player's Tower (ours, Austin 2026-12-28): the Group Hall's (I414), with the Tower's owner in the
 * part of the hall's administrator and officers.
 *
 * - Every Tower has one: the open book on its stand on the ground floor, near the door out and clear of that door, the
 *   elevator, the furniture and the Note Poles (js/tower-guestbook.js), until its owner drags it along the floor in
 *   Decorate (#1989: homes-feature.js, as an apartment's built-in things). It takes no furniture spot.
 * - Whoever is inside reads and signs it: a line a day, from level 3. The owner sees how many lines are new, removes
 *   any line, and a writer their own; everyone else's line has Report. The window is js/ui/guestbook-window.js.
 * - Multiplayer only: the site keeps the book (groddle-afternoon-site src/TowerGuestbook.php). A Tower played alone has
 *   no visitors and no book, and an older site says nothing of one, so nothing is drawn.
 *
 * features/home-street-mp-feature.js knows whose Tower this is and what the site says of it (towerFloorShown,
 * towerGuestbookCall).
 *
 * QA: canvas data towerGuestbook ('x:<px>' on the floor, 'open:<lines>', 'closed').
 */

import { GUEST_STAND, GUEST_TEXT as T } from '../hall-guestbook.js?v=50cfb8e3';
import { towerBookSpot } from '../tower-guestbook.js?v=5c71e6a4';
import { closeGuestbook, drawGuestbookStand, guestbookVerb, openGuestbook } from '../ui/guestbook-window.js?v=44bae6df';

export const TOWER_GUESTBOOK_FEATURE_ID = 'tower-guestbook';
const CLASS_STAND = 'home_tower_guestbook';

/** The book on the floor you stand on: { owner, tower, fresh, target, at (what towerFloorShown was given) }, or null. */
let shown = null;

function openBook(engine) {
  const at = shown;
  if (!at) return false;
  return openGuestbook(engine, {
    key: `tower:${at.owner}`,
    sub: at.tower,
    call: (path, opts) => Promise.resolve(engine.query?.('towerGuestbookCall', { owner: at.owner, path, opts }, engine)).then((a) => {
      if (!a) throw new Error(T.offline);
      return a;
    }),
    seen: () => { at.fresh = 0; },
    mark: (text) => engine.setData?.('towerGuestbook', text),
  });
}

/** Draws the stand where `at` puts it and makes it the one to click. */
function stand(engine, at) {
  const spot = towerBookSpot({ placed: at.placed, poles: at.poles, at: at.x });
  if (!spot) return null;
  const sprite = drawGuestbookStand(engine, { spot, groundY: at.groundY, label: 'home-tower-guestbook' });
  shown = { owner: at.owner, tower: at.tower, fresh: Math.max(0, Math.floor(Number(at.book.new) || 0)), at };
  shown.target = engine.register?.({ classId: CLASS_STAND, featureId: TOWER_GUESTBOOK_FEATURE_ID, label: T.title, subtitle: at.tower, sprite, state: {} });
  engine.setData?.('towerGuestbook', `x:${spot.x}`);
  return sprite;
}

export const towerGuestbookFeature = {
  id: TOWER_GUESTBOOK_FEATURE_ID,

  onStreetClear() {
    shown = null;
    closeGuestbook();
  },

  /**
   * home-street-mp-feature: a Tower floor and what the site says of it are here (again after each answer). The stand is
   * drawn once a visit to the floor, so it does not jump while its owner moves things round. `x`: where its owner stood it.
   */
  towerFloorShown({ owner, tower, floor, book, placed, poles, groundY, x = null } = {}, engine) {
    if (floor !== 0 || !book || !engine?.entityLayer) return null;
    const sprite = shown?.owner === owner ? shown.target?.sprite : null;
    if (sprite && !sprite.destroyed && sprite.parent) {
      shown.fresh = Math.max(0, Math.floor(Number(book.new) || 0));
      return null;
    }
    stand(engine, { owner, tower, book, placed, poles, groundY, x });
    return null;
  },

  /** #1989, for Decorate: the stand on this floor, { x, y (its foot), w, h, sprite }, or null. */
  towerBook() {
    const sprite = shown?.target?.sprite;
    return sprite && !sprite.destroyed && sprite.parent ? { x: sprite.x, y: sprite.y, w: GUEST_STAND.w, h: GUEST_STAND.h, sprite } : null;
  },

  /** #1989: its owner stood it at `x` (null: its own spot). It is drawn there now. */
  towerBookMoved(x, engine) {
    if (!shown?.target) return null;
    const { at, target } = shown;
    engine.unregister?.(target);
    if (!target.sprite.destroyed) target.sprite.destroy();
    return stand(engine, { ...at, book: { new: shown.fresh }, x });
  },

  verbsFor(target) {
    if (target.classId !== CLASS_STAND) return null;
    return shown ? [{ ...guestbookVerb(shown.fresh), primary: true }] : [];
  },

  runVerb(target, verbId, engine) {
    return target.classId === CLASS_STAND && verbId === guestbookVerb(0).id ? openBook(engine) : false;
  },
};
