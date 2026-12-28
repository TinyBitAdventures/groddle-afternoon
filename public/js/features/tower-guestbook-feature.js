/**
 * The guestbook in a player's Tower (ours, Austin 2026-12-28): the Group Hall's (I414), with the Tower's owner in the
 * part of the hall's administrator and officers.
 *
 * - Every Tower has one, a fixed piece: the open book on its stand on the ground floor, near the door out and clear of
 *   that door, the elevator, the furniture and the Note Poles (js/tower-guestbook.js). It takes no furniture spot.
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

import { GUEST_TEXT as T } from '../hall-guestbook.js?v=3d80d3a2';
import { towerBookSpot } from '../tower-guestbook.js?v=e3ccc0ac';
import { closeGuestbook, drawGuestbookStand, guestbookVerb, openGuestbook } from '../ui/guestbook-window.js?v=a06bbad0';

export const TOWER_GUESTBOOK_FEATURE_ID = 'tower-guestbook';
const CLASS_STAND = 'home_tower_guestbook';

/** The book on the floor you stand on: { owner, tower, fresh, target }, or null. */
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

export const towerGuestbookFeature = {
  id: TOWER_GUESTBOOK_FEATURE_ID,

  onStreetClear() {
    shown = null;
    closeGuestbook();
  },

  /**
   * home-street-mp-feature: a Tower floor and what the site says of it are here (again after each answer). The stand is
   * drawn once a visit to the floor, so it does not jump while its owner moves things round.
   */
  towerFloorShown({ owner, tower, floor, book, placed, poles, groundY } = {}, engine) {
    if (floor !== 0 || !book || !engine?.entityLayer) return null;
    const stand = shown?.owner === owner ? shown.target?.sprite : null;
    if (stand && !stand.destroyed && stand.parent) {
      shown.fresh = Math.max(0, Math.floor(Number(book.new) || 0));
      return null;
    }
    const spot = towerBookSpot({ placed, poles });
    if (!spot) return null;
    const sprite = drawGuestbookStand(engine, { spot, groundY, label: 'home-tower-guestbook' });
    shown = { owner, tower, fresh: Math.max(0, Math.floor(Number(book.new) || 0)) };
    shown.target = engine.register?.({ classId: CLASS_STAND, featureId: TOWER_GUESTBOOK_FEATURE_ID, label: T.title, subtitle: tower, sprite, state: {} });
    engine.setData?.('towerGuestbook', `x:${spot.x}`);
    return null;
  },

  verbsFor(target) {
    if (target.classId !== CLASS_STAND) return null;
    return shown ? [{ ...guestbookVerb(shown.fresh), primary: true }] : [];
  },

  runVerb(target, verbId, engine) {
    return target.classId === CLASS_STAND && verbId === guestbookVerb(0).id ? openBook(engine) : false;
  },
};
