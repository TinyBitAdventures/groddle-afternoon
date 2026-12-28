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

/** The plain frame's art (homes-catalog.js), the Medium size. */
export const SNAP_FRAME_ART = 'assets/sprites/furniture/furniture_snap_frame.webp';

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
 * Snap Frame sizes (idea I342, Austin 2026-12-11; ours, inventions snap-frame-sizes): players asked for
 * frames that don't take up most of a room. Small, Medium (the frame as it was, the server's 144 x 70)
 * and Large, chosen with Change style on the placed frame. No new art: the SWF's own two shapes drawn
 * round each picture size with the border at its own width (frame_w 5 + matte_w 10), as the client
 * sized the frame round whatever snap_w and snap_h the server sent (furniture_snap_frame.as
 * initializehead; tools/snap-frame/build.mjs renders each). Every size keeps the 144 : 70 shape, so a
 * Snap cropped to "Snap Frame" fills any of them. `id` is the upgrade id the piece saves ('' the plain
 * piece; ours past the trophy cases' 9001-9008 and the Bookcase's 9101-9105).
 */
export const SNAP_FRAME_SIZES = Object.freeze([
  Object.freeze({ id: '9201', key: 'small', name: 'Small Snap Frame', snapW: 72, snapH: 35 }),
  Object.freeze({ id: '', key: 'medium', name: 'Snap Frame', snapW: 144, snapH: 70 }),
  Object.freeze({ id: '9202', key: 'large', name: 'Large Snap Frame', snapW: 216, snapH: 105 }),
]);

/** Valid Snap Frame orientations, in the button's order (I510: landscape default, portrait 3:4; #1969: square). */
export const SNAP_FRAME_ORIENTATIONS = Object.freeze(['landscape', 'portrait', 'square']);

/** Portrait photo box dimensions (3:4 vertical aspect) paired with Small / Medium / Large Snap Frames. */
export const SNAP_FRAME_PORTRAIT_SIZES = Object.freeze({
  small: Object.freeze({ snapW: 48, snapH: 64 }),
  medium: Object.freeze({ snapW: 84, snapH: 112 }),
  large: Object.freeze({ snapW: 120, snapH: 160 }),
});

/** #1969: the square photo box of each size, about as big on the wall as the size's other two. */
export const SNAP_FRAME_SQUARE_SIZES = Object.freeze({
  small: Object.freeze({ snapW: 54, snapH: 54 }),
  medium: Object.freeze({ snapW: 96, snapH: 96 }),
  large: Object.freeze({ snapW: 140, snapH: 140 }),
});

/** The photo boxes of the shapes the client draws itself (landscape is the SWF's own art, one file a size). */
const DRAWN_SHAPES = Object.freeze({ portrait: SNAP_FRAME_PORTRAIT_SIZES, square: SNAP_FRAME_SQUARE_SIZES });

/** Normalize a Snap Frame orientation to one of SNAP_FRAME_ORIENTATIONS ('landscape' for anything else). PURE. */
export function cleanFrameOrientation(value) {
  const v = String(value || '').trim().toLowerCase();
  return SNAP_FRAME_ORIENTATIONS.includes(v) ? v : 'landscape';
}

/** The orientation the button turns a frame to next. PURE. */
export function nextFrameOrientation(value) {
  const at = SNAP_FRAME_ORIENTATIONS.indexOf(cleanFrameOrientation(value));
  return SNAP_FRAME_ORIENTATIONS[(at + 1) % SNAP_FRAME_ORIENTATIONS.length];
}

/** Orientation of a placed Snap Frame row. PURE. */
export function frameOrientation(row) {
  return cleanFrameOrientation(row?.orientation);
}

/**
 * A call for Austin (default: free, like the frame itself costs nothing to change): what a size costs
 * in the style picker's credits (js/furniture-upgrades.js prices them at CURRANTS_PER_CREDIT). 0 = free.
 */
export const SNAP_FRAME_SIZE_CREDITS = 0;

/** A size's art file (tools/snap-frame/build.mjs): the plain frame's for Medium. */
export function snapFrameSizeArt(key) {
  return key === 'medium' ? SNAP_FRAME_ART : `assets/sprites/furniture/furniture_snap_frame_${key}.webp`;
}

/** The size a piece's upgrade id names (Medium for none or anything else). */
export function snapFrameSize(upgradeId = '') {
  const id = String(upgradeId ?? '');
  return SNAP_FRAME_SIZES.find((s) => s.id && s.id === id) || SNAP_FRAME_SIZES[1];
}

/**
 * A frame's geometry for its size, in SNAP_FRAME's terms: the picture box, the border, the art and
 * where the picture's centre sits over the piece's point (getExtraConfig delta_y: -(snap_h / 2 + 15)).
 */
export function snapFrameGeometry(upgradeId = '', orientation = 'landscape') {
  const s = snapFrameSize(upgradeId);
  const border = SNAP_FRAME.border;
  const shape = cleanFrameOrientation(orientation);
  const drawn = DRAWN_SHAPES[shape];
  const dim = drawn ? (drawn[s.key] || drawn.medium) : s;
  const out = {
    key: s.key,
    snapW: dim.snapW,
    snapH: dim.snapH,
    border,
    artW: dim.snapW + border * 2,
    artH: dim.snapH + border * 2,
    pictureDy: -(dim.snapH / 2 + border),
    shadowAlpha: SNAP_FRAME.shadowAlpha,
    shadowPx: SNAP_FRAME.shadowPx,
  };
  if (drawn) out.orientation = shape;
  return Object.freeze(out);
}

/**
 * The sizes as js/furniture-upgrades-data.js rows (the picker, prices, history and art of every style):
 * Medium is the plain piece (upgrade 0, canRevert). `changeOnly`: its verb says Change style from the
 * start (the plain frame is a size, not a piece waiting for an upgrade).
 */
export const SNAP_FRAME_UPGRADES = Object.freeze({
  [SNAP_FRAME_CLASS]: Object.freeze({
    canRevert: true,
    changeOnly: true,
    upgrades: Object.freeze(Object.fromEntries(SNAP_FRAME_SIZES.filter((s) => s.id).map((s) => {
      const g = snapFrameGeometry(s.id);
      return [s.id, Object.freeze({ name: s.name, credits: SNAP_FRAME_SIZE_CREDITS, visible: true, art: Object.freeze({ path: snapFrameSizeArt(s.key), w: g.artW, h: g.artH }) })];
    }))),
  }),
});

/**
 * Fit in the frame (idea I342; ours, inventions snap-frame-fit): which part of the Snap a frame shows.
 * Kept on the frame's row in the house save (js/home-decor.js normalizePlaced `fit`, beside `snap`),
 * so visitors see the same view. `x` and `y` run -1 (the left or top edge) to 1 (the right or bottom
 * edge) of what the zoomed picture has past the frame, 0 the middle; `z` is the zoom over the picture
 * filling the frame (coverScale), 1 to FIT_ZOOM_MAX. Shares, not pixels: the same view at any frame size
 * and from the small copy or the full picture.
 */
export const FIT_ZOOM_MAX = 4;
export const FIT_DEFAULT = Object.freeze({ x: 0, y: 0, z: 1 });

const round3 = (n) => Math.round(n * 1000) / 1000;

/** A fit as kept: {x, y, z} rounded, or undefined for the plain fill (nothing kept). */
export function cleanFit(value) {
  if (!value || typeof value !== 'object') return undefined;
  const num = (v, lo, hi, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
  };
  const fit = { x: round3(num(value.x, -1, 1, 0)), y: round3(num(value.y, -1, 1, 0)), z: round3(num(value.z, 1, FIT_ZOOM_MAX, 1)) };
  // -0 and the plain fill keep nothing.
  if (fit.x === 0) fit.x = 0;
  if (fit.y === 0) fit.y = 0;
  return fit.x === 0 && fit.y === 0 && fit.z === 1 ? undefined : fit;
}

/** The fit a frame row keeps, or the plain fill. */
export function frameFit(row) {
  return cleanFit(row?.fit) || FIT_DEFAULT;
}

/**
 * Where a pw x ph picture is drawn in a frame's box for a fit: its scale and its centre's offset from
 * the box's centre (box px). The picture always covers the box.
 */
export function fitLayout(pw, ph, box = SNAP_FRAME, fit = FIT_DEFAULT) {
  const f = cleanFit(fit) || FIT_DEFAULT;
  const scale = coverScale(pw, ph, box) * f.z;
  const w = Number(pw) > 0 ? Number(pw) * scale : box.snapW;
  const h = Number(ph) > 0 ? Number(ph) * scale : box.snapH;
  const ox = Math.max(0, w - box.snapW) / 2;
  const oy = Math.max(0, h - box.snapH) / 2;
  return { scale, x: -f.x * ox || 0, y: -f.y * oy || 0, w, h };
}

/** A fit after dragging the picture dx, dy box px (right and down move it right and down). */
export function panFit(fit, dx, dy, pw, ph, box = SNAP_FRAME) {
  const f = cleanFit(fit) || FIT_DEFAULT;
  const { w, h } = fitLayout(pw, ph, box, f);
  const ox = Math.max(0, w - box.snapW) / 2;
  const oy = Math.max(0, h - box.snapH) / 2;
  return cleanFit({ x: ox ? f.x - (Number(dx) || 0) / ox : 0, y: oy ? f.y - (Number(dy) || 0) / oy : 0, z: f.z }) || FIT_DEFAULT;
}

/** A fit zoomed to z (kept in 1..FIT_ZOOM_MAX), aiming at the same part. */
export function zoomFit(fit, z) {
  const f = cleanFit(fit) || FIT_DEFAULT;
  return cleanFit({ ...f, z }) || FIT_DEFAULT;
}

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
  // Fit in the frame (idea I342): which part of the Snap shows; visitors see the same.
  fit: 'Fit in the frame',
  fitTip: 'Pan and zoom which part of the Snap this frame shows.',
  fitTitle: 'Fit in the frame',
  fitSub: 'Drag the picture, or use the arrow keys, to choose the part that shows. Visitors see the same.',
  fitZoom: 'Zoom',
  fitReset: 'Reset',
  fitSave: 'Save',
  fitCancel: 'Cancel',
  fitSaved: 'The frame shows that part now.',
  fitNone: 'Choose a Snap for this frame first.',
  fitPicture: 'The framed Snap. Arrow keys move it; plus and minus zoom.',
  size: 'Change style',
  sizeTip: 'Small, Medium or Large.',
  orientationLandscape: 'Landscape',
  orientationPortrait: 'Portrait',
  orientationSquare: 'Square',
  orientationToPortraitTip: 'Switch this Snap Frame to Portrait orientation',
  orientationToSquareTip: 'Make this Snap Frame square',
  orientationToLandscapeTip: 'Switch this Snap Frame to Landscape orientation',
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
      const hideLocation = s.hideLocation === true || s.hide_location === true || s.hide_location === 1;
      return {
        id: Number(s.id),
        picture: String(s.small || s.url || ''),
        caption: String(s.caption || ''),
        street: hideLocation ? '' : String(s.street || ''),
        hideLocation,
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
