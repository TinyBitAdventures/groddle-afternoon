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

import { GUEST_STAND, GUEST_TEXT as T } from '../hall-guestbook.js?v=040a8ade';
import { TOWER_BOOK_TEXT, towerBookSpot } from '../tower-guestbook.js?v=636f7351';
import { closeGuestbook, drawGuestbookStand, guestbookVerb, openGuestbook } from '../ui/guestbook-window.js?v=aa4797be';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';

export const TOWER_GUESTBOOK_FEATURE_ID = 'tower-guestbook';
const CLASS_STAND = 'home_tower_guestbook';

/** The book on the floor you stand on: { owner, tower, fresh, target, at (what towerFloorShown was given) }, or null. */
let shown = null;
/** #1979: the new lines you have been told of, so a toast comes once for each batch and not on every floor. */
let told = 0;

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
    seen: () => {
      at.fresh = 0;
      told = 0;
      drawFresh(engine);
    },
    mark: (text) => engine.setData?.('towerGuestbook', text),
  });
}

/** #1979 (Austin 2026-12-28): how many lines are new, on a small sign over your own book until you have looked. */
function drawFresh(engine) {
  if (!shown) return;
  if (shown.pill && !shown.pill.destroyed) shown.pill.destroy({ children: true });
  shown.pill = null;
  const sprite = shown.target?.sprite;
  if (!shown.at.own || !shown.fresh || !sprite || sprite.destroyed || !engine?.PIXI?.Text) return;
  const { PIXI } = engine;
  const pill = new PIXI.Container();
  const text = new PIXI.Text({ text: TOWER_BOOK_TEXT.fresh(shown.fresh), style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '800', fill: 0xffffff }, resolution: 3 });
  text.anchor.set(0.5);
  const w = Math.max(44, (text.width || 0) + 18);
  pill.addChild(new PIXI.Graphics().roundRect(-w / 2, -11, w, 22, 11).fill(0xb3423a).stroke({ width: 2, color: 0xfff6e6 }), text);
  pill.position.set(sprite.x, sprite.y - GUEST_STAND.h - 14);
  pill.zIndex = sprite.zIndex + 0.5;
  pill.eventMode = 'none';
  engine.entityLayer.addChild(pill);
  shown.pill = pill;
}

/** Draws the stand where `at` puts it and makes it the one to click. */
function stand(engine, at) {
  // Put away (#2001): the floor knows of it, so Decorate can bring it back.
  if (at.hidden) {
    shown = { owner: at.owner, tower: at.tower, fresh: Math.max(0, Math.floor(Number(at.book.new) || 0)), at, target: null };
    engine.setData?.('towerGuestbook', 'away');
    return null;
  }
  const spot = towerBookSpot({ placed: at.placed, poles: at.poles, at: at.x });
  if (!spot) return null;
  const sprite = drawGuestbookStand(engine, { spot, groundY: at.groundY, label: 'home-tower-guestbook', flip: at.flip === true });
  shown = { owner: at.owner, tower: at.tower, fresh: Math.max(0, Math.floor(Number(at.book.new) || 0)), at };
  shown.target = engine.register?.({ classId: CLASS_STAND, featureId: TOWER_GUESTBOOK_FEATURE_ID, label: T.title, subtitle: at.tower, sprite, state: {} });
  sprite.on?.('destroyed', () => { if (shown?.pill && !shown.pill.destroyed && shown.target?.sprite === sprite) shown.pill.destroy({ children: true }); });
  drawFresh(engine);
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
   * drawn once a visit to the floor, so it does not jump while its owner moves things round. `x`, `flip`, `hidden`: how its
   * owner has it. `own`: this is your Tower, on any floor of which you hear once that somebody wrote (#1979).
   */
  towerFloorShown({ owner, tower, floor, book, placed, poles, groundY, x = null, flip = false, hidden = false, own = false } = {}, engine) {
    const fresh = Math.max(0, Math.floor(Number(book?.new) || 0));
    if (own && book && !hidden) {
      if (fresh > told) engine?.toast?.(TOWER_BOOK_TEXT.freshToast(fresh), 4200);
      told = fresh;
    }
    if (floor !== 0 || !book || !engine?.entityLayer) return null;
    const sprite = shown?.owner === owner ? shown.target?.sprite : null;
    if (sprite && !sprite.destroyed && sprite.parent) {
      if (shown.fresh !== fresh) {
        shown.fresh = fresh;
        drawFresh(engine);
      }
      return null;
    }
    stand(engine, { owner, tower, book, placed, poles, groundY, x, flip, hidden, own });
    return null;
  },

  /** #1989, for Decorate: the stand on this floor, { x, y (its foot), w, h, sprite }; { hidden: true } when put away; or null. */
  towerBook() {
    if (shown?.at.hidden) return { hidden: true };
    const sprite = shown?.target?.sprite;
    return sprite && !sprite.destroyed && sprite.parent ? { x: sprite.x, y: sprite.y, w: GUEST_STAND.w, h: GUEST_STAND.h, sprite } : null;
  },

  /** #1989: its owner has it as `set` ({ x, flip, hidden }; none: as it came). It is drawn so now. */
  towerBookMoved(set, engine) {
    if (!shown) return null;
    const { at, target } = shown;
    if (target) {
      engine.unregister?.(target);
      if (!target.sprite.destroyed) target.sprite.destroy();
    }
    return stand(engine, { ...at, book: { new: shown.fresh }, x: set?.x ?? null, flip: set?.flip === true, hidden: set?.hidden === true });
  },

  verbsFor(target) {
    if (target.classId !== CLASS_STAND) return null;
    return shown ? [{ ...guestbookVerb(shown.fresh), primary: true }] : [];
  },

  runVerb(target, verbId, engine) {
    return target.classId === CLASS_STAND && verbId === guestbookVerb(0).id ? openBook(engine) : false;
  },
};
