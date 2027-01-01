/**
 * I414 (ours): a Group Hall's guestbook. Its words and place are js/hall-guestbook.js, its window and stand
 * js/ui/guestbook-window.js (a Tower's too); the site keeps it (groddle-afternoon-site src/HallGuestbook.php).
 *
 * - In the Hall Room the open book lies on a stand: by the back wall, off the doors, the vault and the cabinet, or where
 *   Decorate stood it (#1989, js/group-hall-social.js hallBookSpot). Everyone in the room reads and signs there.
 * - At the hall's front, on its public street, the lot's verbs have the guestbook too (a private group's only
 *   while it is open, or for its members, as the site says).
 * - A member sees how many lines are new since they last looked, on both.
 * - Remove for the group's administrator and officers (and your own line), Report for everyone else's lines.
 *   No chat line and no letter tells of a signing.
 *
 * The hall's answer comes by features/group-hall-social-feature.js (hallGuestbookHere, hallGuestbookCall). An
 * older site says nothing of a guestbook, and nothing is drawn.
 *
 * QA: canvas data hallGuestbook ('x:<px>' in the room, 'open:<lines>', 'closed').
 */

import { LOT_CLASS } from '../group-hall-lot.js?v=69600f67';
import { GUEST_TEXT as T, hallBookSpot } from '../hall-guestbook.js?v=98b15c5c';
import { closeGuestbook, drawGuestbookStand, guestbookVerb, openGuestbook } from '../ui/guestbook-window.js?v=4c3b5c68';

export const HALL_GUESTBOOK_FEATURE_ID = 'hall-guestbook';
const CLASS_STAND = 'group_hall_guestbook';
const VERB = 'hall_guestbook';

const here = (engine) => engine?.query?.('hallGuestbookHere', engine) || null;
const call = (engine, gid, path, opts) => Promise.resolve(engine.query?.('hallGuestbookCall', { gid, path, opts }, engine)).then((a) => {
  if (!a) throw new Error(T.offline);
  return a;
});

const verbRow = (row) => guestbookVerb(row.new, VERB);

/** The stand in the Hall Room, while you are there. */
let stand = null;

function spawnStand(engine, { groundY, width, decor, job }) {
  const row = here(engine);
  if (!row || row.job !== String(job)) return;
  const spot = hallBookSpot(decor, width);
  const spr = drawGuestbookStand(engine, { spot, groundY, label: 'group-hall-guestbook', flip: spot.flip });
  stand = spr;
  engine.register?.({ classId: CLASS_STAND, featureId: HALL_GUESTBOOK_FEATURE_ID, label: T.title, subtitle: T.sub(row.name), sprite: spr, state: { job: String(job) } });
  engine.setData?.('hallGuestbook', `x:${spot.x}`);
}

function openBook(engine) {
  const row = here(engine);
  if (!row) return false;
  return openGuestbook(engine, {
    key: `hall:${row.gid}`,
    sub: T.sub(row.name),
    call: (path, opts) => call(engine, row.gid, path, opts),
    seen: () => engine.query?.('hallGuestbookSeen', row.gid, engine),
    mark: (text) => engine.setData?.('hallGuestbook', text),
  });
}

export const hallGuestbookFeature = {
  id: HALL_GUESTBOOK_FEATURE_ID,

  onStreetClear() {
    closeGuestbook();
    stand = null;
  },

  /** #1989: the stand's sprite in the Hall Room, for Decorate's drag (group-hall-social-feature), or null. */
  hallGuestbookView() {
    return stand && !stand.destroyed ? stand : null;
  },

  hallRoomShown(args = {}, engine) {
    if (!args.library && engine?.entityLayer) spawnStand(engine, args);
    return null;
  },

  verbsFor(target, engine) {
    if (target.classId !== CLASS_STAND) return null;
    const row = here(engine);
    return row ? [{ ...verbRow(row), primary: true }] : [];
  },

  runVerb(target, verbId, engine) {
    return target.classId === CLASS_STAND && verbId === VERB ? openBook(engine) : false;
  },

  /** The hall's front: the lot's own verbs, and the guestbook. */
  extraVerbs(target, engine) {
    if (target.classId !== LOT_CLASS) return null;
    const row = here(engine);
    return row ? [verbRow(row)] : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (target?.classId !== LOT_CLASS || verbId !== VERB) return null;
    openBook(engine);
    return true;
  },
};
