/**
 * The Snap Frame (#897, Austin's call; idea I331, register G332): a wall piece that shows one of
 * your public Snaps in your home. The pure rules behind features/snap-frame-feature.js and the
 * picture homes-feature draws in the frame (furnitureView).
 *
 * Glitch made the piece and never finished it: items/furniture_snap_frame.js getExtraConfig 382-407
 * always showed one fixed test photo (`if (true)` with a c6.glitch.bz address), it had no verb to
 * choose a snap, its catalog_furniture.js row (7430-7431) is empty, its base cost is 0 and no store
 * sold it. The client could draw it: HandleSpecialConfigsCmd.as do_TYPE_SNAP_FRAME 213-260 loads the
 * picture, sizes it to the config's 144 x 70, centres it delta_y (-50) over the item's point with a
 * 1 px inner shadow (StaticFilters black1px90DegreesInner_DropShadowA: alpha .6, distance 1, 90 deg).
 * The frame's art is the SWF's own (tools/snap-frame/build.mjs).
 *
 * Ours (inventions: snap-frame, snap-frame-store):
 * - Choose a Snap on the placed frame, for its owner: your Snaps, the public ones to pick, a private
 *   one greyed with "Make it public to frame it". The frame keeps the Snap's id on its row in the
 *   house save (js/home-decor.js normalizePlaced `snap`).
 * - Public Snaps only (Austin): the site gives a frame's picture only while that Snap is public, to
 *   its owner too (groddle-afternoon-site src/Snaps.php framed); a Snap made private or deleted later
 *   leaves the frame empty (its cream matte), for visitors and owner alike.
 * - Solo has no Snaps (they live on the site): the frame stays empty and Choose a Snap says so.
 * - The Furniture Store sells it (SNAP_FRAME_OFFER): the source sold it nowhere.
 * - The picture fills the frame keeping its shape (cropped at the sides); the client stretched it.
 * - Report and Hide (Austin 2026-12-02, before the frame ships; inventions snap-report-hide): a
 *   visitor can Report the Snap in a frame (the site's SnapModeration: a ticket with the Snap's id,
 *   caption, owner and picture), and an administrator can hide a Snap from the console. A hidden Snap
 *   leaves every frame empty; its owner's frame says it was hidden by moderators.
 */

export const SNAP_FRAME_CLASS = 'furniture_snap_frame';

/**
 * The piece's geometry (art px, from its point: the frame's bottom centre). getExtraConfig: snap_w
 * 144, snap_h 70, delta_y -((70 / 2) + 15); furniture_snap_frame.as: frame_w 5, matte_w 10.
 */
export const SNAP_FRAME = Object.freeze({
  snapW: 144,
  snapH: 70,
  border: 15,
  artW: 174,
  artH: 100,
  pictureDy: -50,
  /** StaticFilters black1px90DegreesInner_DropShadow: the photo's top edge, alpha .6, 1 px. */
  shadowAlpha: 0.6,
  shadowPx: 1,
});

/**
 * Ours: the Furniture Store's price for it (a call for Austin). The nearest piece the source priced
 * is the Wall Decoration (items/furniture_walldeco.js base_cost 350), a wall frame of about its size.
 */
export const SNAP_FRAME_OFFER = Object.freeze({ classTsid: SNAP_FRAME_CLASS, cost: 350 });

/** A site answer for a framed picture is kept this long before it is asked again (a Snap made private shows empty next time). */
export const FRAMED_KEEP_MS = 30_000;

/**
 * Ours (the #897 review): while a house with framed Snaps is on screen online, and the page is in
 * view, each frame asks the site again this often, so a Snap made private or hidden by moderators
 * leaves the frame within it for everyone there (Glitch's frame never changed: one fixed photo).
 * Entering a house or scene forgets every kept answer (snap-frame-feature onStreetClear).
 */
export const FRAMED_RECHECK_MS = 15_000;

/** The most Snaps one house's frames ask the site for at once. */
export const FRAMED_ASK_MAX = 24;

export const SNAP_FRAME_TEXT = Object.freeze({
  verb: 'Choose a Snap',
  verbTip: 'Pick one of your public Snaps to show in this frame.',
  solo: 'Snaps need an online character.',
  makePublic: 'Make it public to frame it',
  title: 'Choose a Snap',
  sub: 'Only public Snaps can be framed. Visitors see the Snap while it stays public.',
  none: 'You have no Snaps yet. Take one in Camera Mode with the Snapshottery card.',
  loading: 'Loading your Snaps…',
  failed: 'Your Snaps could not be loaded. Try again in a moment.',
  empty: 'Leave the frame empty',
  emptied: 'The frame is empty now.',
  framed: 'Your Snap is in the frame.',
  current: 'In the frame',
  subtitleEmpty: 'Empty',
  subtitleFramed: 'Showing one of your Snaps',
  // The site gave no picture for the frame's Snap (made private or deleted since): the frame is empty.
  subtitleGone: 'Empty: its Snap is private or deleted',
  close: 'Close',
  // Hidden by moderators (the site's SnapModeration): the owner is told why the frame is empty.
  hidden: 'Hidden by moderators',
  hiddenChoice: 'Hidden by moderators',
  subtitleHidden: 'Empty: moderators hid its Snap',
  hiddenToast: 'Moderators hid the Snap in this frame, so it shows empty to everyone.',
  // A visitor's Report on a frame's Snap.
  report: 'Report',
  reportTip: 'Report this Snap to the administrators.',
  reportEmpty: 'This frame is empty.',
  reportSolo: 'Snaps need an online character.',
  reportKicker: (name) => (name ? `Snap Frame · ${name}'s home` : 'Snap Frame'),
  reportTitle: 'Report this Snap?',
  reportLabel: 'Why are you reporting it? (You can leave this empty.)',
  reportHint: "It goes to the administrators with the Snap's picture and caption, and shows in your Reports.",
  reportSend: 'Send report',
  reported: 'Thanks. The administrators will look at that Snap.',
  reportedAlready: 'You have already reported that Snap.',
  reportFailed: "That didn't send. Try again in a moment.",
  visitorSubtitle: (name) => (name ? `${name}'s Snap` : 'A Snap'),
});

/**
 * Your own frame's subtitle from what it really shows (the online3 review: a frame whose Snap was made
 * private still said it showed one). `holder` is its picture holder (homes-feature addFramedSnap):
 * hidden by moderators, a picture shown, the site's answer with none (private or deleted), or no
 * answer yet (empty for now).
 */
export function ownFrameSubtitle(row, holder = null) {
  if (holder?.snapHidden === true) return SNAP_FRAME_TEXT.subtitleHidden;
  if (!framedSnapId(row)) return SNAP_FRAME_TEXT.subtitleEmpty;
  if (holder?.snapShown?.picture) return SNAP_FRAME_TEXT.subtitleFramed;
  return holder?.snapPainted ? SNAP_FRAME_TEXT.subtitleGone : SNAP_FRAME_TEXT.subtitleEmpty;
}

/** The Snap id a placed frame row keeps (a positive whole number), or 0. */
export function framedSnapId(row) {
  if (row?.classTsid !== SNAP_FRAME_CLASS) return 0;
  const id = Number(row.snap);
  return Number.isInteger(id) && id > 0 && id < 1e12 ? id : 0;
}

/** The value a frame row keeps for `id` (normalizePlaced), or undefined for none. */
export function cleanSnapId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id < 1e12 ? id : undefined;
}

/**
 * The chooser's rows from an album (the site's snaps list: { id, small, url, caption, street, public }):
 * every Snap, newest first as the site gives them; a public one can be picked, a private one is
 * shown greyed with why. `current` is the id in the frame now.
 */
export function snapFrameChoices(snaps, current = 0) {
  return (Array.isArray(snaps) ? snaps : [])
    .filter((s) => Number.isInteger(Number(s?.id)) && Number(s.id) > 0)
    .map((s) => {
      const pub = s.public === true;
      const hidden = s.hidden === true;
      return {
        id: Number(s.id),
        picture: String(s.small || s.url || ''),
        caption: String(s.caption || ''),
        street: String(s.street || ''),
        enabled: pub && !hidden,
        reason: hidden ? SNAP_FRAME_TEXT.hiddenChoice : pub ? '' : SNAP_FRAME_TEXT.makePublic,
        current: Number(s.id) === Number(current),
        hidden,
      };
    });
}

/** Whether a Snap may go in a frame: one of the album's, and public. Returns { ok, reason }. */
export function canFrame(snaps, id) {
  const snap = (Array.isArray(snaps) ? snaps : []).find((s) => Number(s?.id) === Number(id));
  if (!snap) return { ok: false, reason: 'missing' };
  if (snap.hidden === true) return { ok: false, reason: 'hidden', msg: SNAP_FRAME_TEXT.hiddenChoice };
  if (snap.public !== true) return { ok: false, reason: 'private', msg: SNAP_FRAME_TEXT.makePublic };
  return { ok: true };
}

/**
 * A visitor's Report on a frame's Snap: { enabled, reason }. Online only, and only while the frame
 * shows a Snap (`shown`: the site's answer with its picture); never on your own frame (no verb there).
 */
export function frameReportState({ online = false, shown = null } = {}) {
  if (!online) return { enabled: false, reason: SNAP_FRAME_TEXT.reportSolo };
  if (!shown?.picture || !(Number(shown.id) > 0)) return { enabled: false, reason: SNAP_FRAME_TEXT.reportEmpty };
  return { enabled: true, reason: '' };
}

/** What a report's answer from the site says to the player: { ok, text }. */
export function reportAnswerText(answer) {
  return { ok: true, text: answer?.status === 'already' ? SNAP_FRAME_TEXT.reportedAlready : SNAP_FRAME_TEXT.reported };
}

/**
 * The scale that makes a w x h picture cover the frame's 144 x 70 (its shape kept; the rest is
 * cropped by the frame's mask). 1 while the size is unknown.
 */
export function coverScale(w, h, box = SNAP_FRAME) {
  const pw = Number(w) || 0;
  const ph = Number(h) || 0;
  if (pw <= 0 || ph <= 0) return 1;
  return Math.max(box.snapW / pw, box.snapH / ph);
}

/**
 * A site answer for a framed Snap as the game uses it: { id, picture } with the picture one of the
 * site's own routes (`isSnapUrl` from js/snaps.js passed in), or null.
 */
export function framedAnswer(answer, isSnapUrl) {
  // Hidden by moderators: the site tells only the owner ({snap: null, hidden: true}); the frame stays empty.
  if (answer?.hidden === true && !answer?.snap) return { id: 0, picture: '', caption: '', hidden: true };
  const snap = answer?.snap;
  if (!snap || !Number.isInteger(Number(snap.id))) return null;
  const picture = isSnapUrl(snap.small) ? snap.small : isSnapUrl(snap.url) ? snap.url : '';
  return picture ? { id: Number(snap.id), picture, caption: String(snap.caption || '') } : null;
}

// ---------------------------------------------------------------------------
// Where a frame's picture comes from: the snap-frame feature sets the source online (the site's
// answer); with none (solo, or before it is set) every frame is empty.
// ---------------------------------------------------------------------------

let source = null;
const kept = new Map();

/** Set the function that asks the site for a framed Snap: (owner, id) -> Promise<answer | null>. */
export function setFramedSnapSource(fn) {
  source = typeof fn === 'function' ? fn : null;
  kept.clear();
}

/** Forget what the site said (after the owner changes a frame, or a Snap changes). */
export function forgetFramedSnaps() {
  kept.clear();
}

/**
 * A frame's picture: Promise of { id, picture } or null (no source, a private or deleted Snap, an
 * error). `owner` is the house's owner's id, 0 for your own home. Answers are kept FRAMED_KEEP_MS;
 * `fresh` asks the site again whatever is kept (the re-check), and keeps that answer.
 */
export function framedSnapPicture(owner, id, now = Date.now(), { fresh = false } = {}) {
  const sid = Number(id);
  if (!source || !Number.isInteger(sid) || sid <= 0) return Promise.resolve(null);
  const key = `${Math.max(0, Math.floor(Number(owner) || 0))}:${sid}`;
  const hit = kept.get(key);
  if (!fresh && hit && now - hit.at < FRAMED_KEEP_MS) return hit.promise;
  if (kept.size >= FRAMED_ASK_MAX * 4) kept.clear();
  const promise = Promise.resolve()
    .then(() => source(Math.max(0, Math.floor(Number(owner) || 0)), sid))
    .catch(() => null)
    .then((v) => v || null);
  kept.set(key, { at: now, promise });
  return promise;
}

/** What a site answer shows in a frame, as one string: '' empty, 'hidden', or `<id>:<picture>`. */
export function framedShownKey(pic) {
  if (!pic) return '';
  if (pic.hidden === true) return 'hidden';
  return pic.picture ? `${Number(pic.id) || 0}:${pic.picture}` : '';
}

/** What a frame's picture holder (homes-feature addFramedSnap) shows now, as framedShownKey. */
export function framedHolderKey(holder) {
  if (!holder) return '';
  if (holder.snapHidden === true) return 'hidden';
  const shown = holder.snapShown;
  return shown?.picture ? `${Number(shown.id) || 0}:${shown.picture}` : '';
}

/**
 * Ask the site for the Snap a frame's picture holder is for (holder.snapOwner, holder.snapAskId) and
 * call paint(holder, answer) when the answer differs from what it shows (always the first time). The
 * latest ask wins: an older answer arriving after it is dropped. Promise<boolean>: whether it painted.
 */
export function refreshFramedHolder(holder, paint, { fresh = false, now = Date.now() } = {}) {
  const id = Number(holder?.snapAskId);
  if (!holder || holder.destroyed || !Number.isInteger(id) || id <= 0) return Promise.resolve(false);
  const seq = (holder.snapAsk = (Number(holder.snapAsk) || 0) + 1);
  return framedSnapPicture(holder.snapOwner || 0, id, now, { fresh }).then((pic) => {
    if (holder.destroyed || seq !== holder.snapAsk) return false;
    if (holder.snapPainted && framedShownKey(pic) === framedHolderKey(holder)) return false;
    paint(holder, pic);
    holder.snapPainted = true;
    return true;
  });
}

/** Whether the frames on show are due a re-check: the page in view and FRAMED_RECHECK_MS since the last. */
export function framedRecheckDue(lastAt, now, visible = true) {
  return visible !== false && Number(now) - (Number(lastAt) || 0) >= FRAMED_RECHECK_MS;
}

/** Whether `id` is the Snap in any frame of these rooms (each { placed }): its owner's change reaches the visitors there. */
export function snapFramedIn(rooms, id) {
  const sid = Number(id);
  if (!Number.isInteger(sid) || sid <= 0) return false;
  return (Array.isArray(rooms) ? rooms : []).some((room) => (Array.isArray(room?.placed) ? room.placed : []).some((row) => framedSnapId(row) === sid));
}
