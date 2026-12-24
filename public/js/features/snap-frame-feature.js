/**
 * The Snap Frame in play (#897, Austin's call; register G332): Choose a Snap on a frame in your
 * own home, and where every frame's picture comes from. The rules and the sources are
 * js/snap-frame.js; homes-feature draws the picture in the frame (furnitureView addFramedSnap).
 *
 * - Your own house (any floor, a Tower floor, your apartment), outside Decorate: each placed frame
 *   has a target with Choose a Snap. Online it opens your Snaps (the site's album, src/Snaps.php):
 *   a public one is picked, a private one shown greyed with "Make it public to frame it"; Leave the
 *   frame empty takes the Snap out. The frame keeps the Snap's id on its row (home-decor
 *   normalizePlaced `snap`), saved with the house.
 * - Everyone's frames, yours and a visited house's (homes-feature visitorHomeScene names the owner
 *   on each row): the picture comes from the site's snaps/framed route, only while the Snap is
 *   public (framedSnapPicture). Solo has no site, so no picture: an empty frame.
 * - Solo: Choose a Snap is off and says Snaps need an online character.
 * - Report (Austin 2026-12-02, before the frame ships; ours, inventions snap-report-hide): in a house you visit, each frame
 *   showing a Snap has a target with Report, a ticket for the administrators with the Snap's id,
 *   caption, owner and picture (the site's SnapModeration), never an IM. neighbours-mp-feature
 *   hands the visit's pieces over (query snapFrameVisit) for every room it draws.
 * - Hidden by moderators (the console's Hide): every frame showing it goes empty; on your own frame
 *   the matte says so (homes-feature addFramedSnap), its subtitle too, and the chooser greys it.
 * - Keeping up (ours, the #897 review): entering any place forgets what the site said (onStreetClear:
 *   a visited house is a scene, with no onStreetEnter); online, the frames on show ask again every
 *   FRAMED_RECHECK_MS while the page is in view and are drawn again where the answer changed; and when
 *   you make a framed Snap public or private or delete it (snaps-feature, query snapChanged), your
 *   frames ask at once and everyone at your home is sent home_refresh "home", on which theirs ask at
 *   once too. A moderator's Hide reaches the frames by the re-check only (the site tells no server).
 *
 * QA: window.groddleSnapFrame: state(), verbs(uid), open(uid), pick(uid, snapId) (from the open
 * chooser's album), frame(uid, snapId) (no album), clear(uid), visitVerbs(uid), report(uid) (a
 * visited frame's Report window); canvas data snapFrames (uid:snap, ';'), snapFrameVisit
 * (owner:uid:snap:shown, ';'), snapFrameWin (open uid or ''), snapFrameLast, snapFrameRecheck
 * (re-checks:repaints); recheck() asks again now.
 */

import { createMinnAccount } from '../minn-account.js?v=48eeea44';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { isSnapUrl } from '../snaps.js?v=6b6ed85c';
import { furnitureDef, furnitureSize } from '../home-decor.js?v=31af6a7f';
import { openReportView } from '../note-view.js?v=309ed2ae';
import { homesFeature } from './homes-feature.js?v=d588f952';
import {
  SNAP_FRAME_CLASS,
  SNAP_FRAME_TEXT as T,
  FIT_ZOOM_MAX,
  canFrame,
  cleanFit,
  fitLayout,
  forgetFramedSnaps,
  frameFit,
  frameOrientation,
  frameReportState,
  framedAnswer,
  framedRecheckDue,
  framedSnapId,
  ownFrameSubtitle,
  panFit,
  refreshFramedHolder,
  reportAnswerText,
  setFramedSnapSource,
  snapFrameChoices,
  snapFrameGeometry,
  snapFramedIn,
  zoomFit,
} from '../snap-frame.js?v=c0ad0a82';

export const SNAP_FRAME_ID = 'snap-frame';
export const CLASS_SNAP_FRAME_TARGET = 'snap_frame';
const VERB = 'snap_frame_choose';
const VERB_REPORT = 'snap_frame_report';
const VERB_FIT = 'snap_frame_fit';
/** Fit in the frame's keys: an arrow moves the picture this many stage px (Shift: FIT_KEY_BIG); + and - zoom by FIT_KEY_ZOOM. */
const FIT_KEY_PX = 8;
const FIT_KEY_BIG = 32;
const FIT_KEY_ZOOM = 0.25;

const STYLE = `
.snap-frame-shade { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); background: color-mix(in srgb, var(--c-mauve-23) 28%, transparent); display: flex; align-items: flex-start; justify-content: center; padding: calc(7vh + var(--safe-t, 0px)) var(--sp-8) var(--sp-8); pointer-events: auto; }
.snap-frame-win { width: min(640px, 100%); max-height: calc(84vh - var(--safe-t, 0px)); display: flex; flex-direction: column; border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3); font: var(--fs-md)/var(--lh-normal) var(--font-system); }
.snap-frame-head { display: flex; gap: var(--sp-5); align-items: center; padding: var(--sp-6) var(--sp-7) var(--sp-2); }
.snap-frame-head h2 { margin: 0; font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); color: var(--c-violet-36); }
.snap-frame-x { margin-left: auto; border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); }
.snap-frame-sub { margin: 0; padding: 0 var(--sp-7) var(--sp-3); color: var(--text-subtle); font-size: var(--fs-sm); }
.snap-frame-body { overflow-y: auto; padding: var(--sp-3) var(--sp-7) var(--sp-5); }
.snap-frame-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: var(--sp-5); }
.snap-frame-pick { display: flex; flex-direction: column; gap: var(--sp-2); padding: var(--sp-3); border: 0; border-radius: var(--radius-sm); background: var(--surface-bright); box-shadow: var(--shadow-1); color: var(--text); font: var(--fs-sm)/var(--lh-snug) var(--font-system); text-align: left; cursor: pointer; }
.snap-frame-pick:hover:not(:disabled), .snap-frame-pick:focus-visible { outline: 2px solid var(--c-violet-50); outline-offset: 2px; }
.snap-frame-pick img { display: block; width: 100%; aspect-ratio: 144 / 70; object-fit: cover; background: var(--c-grey-90); border-radius: var(--radius-xs); }
.snap-frame-pick:disabled { cursor: default; opacity: 0.55; }
.snap-frame-pick:disabled img { filter: grayscale(1); }
.snap-frame-pick i { color: var(--c-mauve-46); overflow-wrap: anywhere; }
.snap-frame-pick b { color: var(--c-violet-36); }
.snap-frame-pick.is-current { outline: 2px solid var(--c-gold-55); outline-offset: 2px; }
.snap-frame-note { margin: var(--sp-4) 0; color: var(--text-subtle); }
.snap-frame-foot { display: flex; justify-content: space-between; gap: var(--sp-5); align-items: center; padding: var(--sp-3) var(--sp-7) var(--sp-6); }
.snap-frame-empty { border: 0; background: transparent; color: var(--c-violet-50); font: 600 var(--fs-md)/var(--lh-tight) var(--font-system); cursor: pointer; text-decoration: underline; padding: var(--sp-1); }
.snap-frame-empty[hidden] { display: none; }
.snap-fit-stage { position: relative; width: 100%; aspect-ratio: 144 / 70; overflow: hidden; border: var(--sp-5) solid var(--c-navy-15); outline: var(--sp-3) solid var(--surface-bright); outline-offset: calc(-1 * var(--sp-5) - var(--sp-3)); box-sizing: border-box; border-radius: var(--radius-xs); background: var(--surface-bright); cursor: grab; touch-action: none; user-select: none; }
.snap-fit-stage:active { cursor: grabbing; }
.snap-fit-stage:focus-visible { box-shadow: 0 0 0 3px var(--c-violet-50); }
.snap-fit-stage img { position: absolute; left: 50%; top: 50%; max-width: none; pointer-events: none; -webkit-user-drag: none; }
.snap-fit-row { display: flex; align-items: center; gap: var(--sp-4); margin-top: var(--sp-5); font-size: var(--fs-sm); color: var(--text-subtle); }
.snap-fit-row input[type="range"] { flex: 1 1 auto; accent-color: var(--accent); }
.snap-fit-actions { display: flex; gap: var(--sp-4); align-items: center; margin-left: auto; }
.snap-fit-save { border: 0; border-radius: var(--radius-md); padding: var(--sp-3) var(--sp-7); font: 700 var(--fs-base)/var(--lh-tight) var(--font-ui); color: var(--text-inverse); background: linear-gradient(var(--c-lime-76), var(--c-green-61)); box-shadow: 0 2px 0 var(--c-green-48b); cursor: pointer; }
`;

let engineRef = null;
let account = null;
/** Drawn here now: uid -> { target, box }. */
let drawn = new Map();
let drawnKey = '';
/** The chooser open now: { uid, root, close() } or null. */
let win = null;
let last = '';
/** The house you visit now (snapFrameVisit): { tsid, owner, name, pieces } or null. */
let visit = null;
/** When the frames on show last asked the site again (0: not since entering; the next tick starts the clock). */
let recheckAt = 0;
/** How many re-checks ran, and how many changed a picture (QA: snapFrameRecheck). */
let rechecks = 0;
let repaints = 0;
/** The realtime client whose home_refresh this feature listens to. */
let homeClient = null;

const multiplayer = (engine) => engine?.mode === 'multiplayer';

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function note(engine, text, ms = 3200) {
  if (!text) return;
  last = text;
  engine?.toast?.(text, ms);
  publish(engine);
}

// ~~ Where am I ~~

/** The room of your own house on show (outside Decorate and Cultivate), else null. */
function ownRoom(engine) {
  if (!engine?.homeContext?.()?.inHome) return null;
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction || st.mode) return null;
  return st;
}

function ownRow(engine, uid) {
  return ownRoom(engine)?.decor?.placed?.find((p) => p.id === Number(uid) && p.classTsid === SNAP_FRAME_CLASS) || null;
}

/** Your frames on show here, with the world point each stands on (its furniture view's). */
function framesHere(engine) {
  const st = ownRoom(engine);
  if (!st) return [];
  const views = st.scene?.furnitureViews;
  return (st.decor?.placed || [])
    .filter((p) => p.classTsid === SNAP_FRAME_CLASS)
    .map((row) => {
      const view = views?.get(row.id);
      if (!view || view.destroyed) return null;
      return { row, x: (view.parent?.x || 0) + view.x, y: (view.parent?.y || 0) + view.y };
    })
    .filter(Boolean);
}

/** The frames of the house you visit, on show here, that keep a Snap (a visit's pieces: { item, box }). */
function visitFramesHere(engine) {
  if (!visit || visit.tsid !== engine?.streetTsid) return [];
  return (visit.pieces || [])
    .filter((p) => p?.item?.classTsid === SNAP_FRAME_CLASS && framedSnapId(p.item) > 0 && p.box && !p.box.destroyed)
    .map(({ item, box }) => ({ row: item, x: (box.parent?.x || 0) + box.x, y: (box.parent?.y || 0) + box.y, box, owner: visit.owner, name: visit.name }));
}

/** What a frame's furniture view shows now: { id, picture, caption } once its Snap's picture is in, else null. */
function shownIn(box) {
  const pic = box?.snapPicture?.snapShown;
  return pic?.picture ? pic : null;
}

/** Whether your own frame's Snap was hidden by moderators (the site told you, homes-feature drew it). */
function hiddenIn(box) {
  return box?.snapPicture?.snapHidden === true;
}

// ~~ Targets ~~

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    else if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
  }
  drawn = new Map();
}

/** Your frame's subtitle as it really is (ownFrameSubtitle): a Snap made private leaves it empty. */
function subtitle(row, box = null) {
  return ownFrameSubtitle(row, box?.snapPicture);
}

function visitSubtitle(f) {
  const shown = shownIn(f.box);
  return shown ? shown.caption || T.visitorSubtitle(f.name) : T.subtitleEmpty;
}

function sceneKey(engine) {
  const here = framesHere(engine);
  const away = visitFramesHere(engine);
  if (!here.length && !away.length) return '';
  const st = homesFeature._state?.();
  if (st?.scene && !st.scene.__snapFrameId) st.scene.__snapFrameId = Math.random().toString(36).slice(2);
  const own = here.map(({ row, x, y }) => `${row.id}:${Math.round(x)}:${Math.round(y)}:${framedSnapId(row)}:${row.upgradeId || ''}:${frameOrientation(row)}`).join(',');
  const theirs = away.map(({ row, x, y, owner }) => `v${owner}:${row.id}:${Math.round(x)}:${Math.round(y)}:${framedSnapId(row)}:${row.upgradeId || ''}:${frameOrientation(row)}`).join(',');
  return `${engine.streetTsid}:${st?.scene?.__snapFrameId || ''}:${visit?.seq || 0}|${own}|${theirs}`;
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const def = furnitureDef(SNAP_FRAME_CLASS);
  // An invisible hit box over the frame (as home-storage-feature's over a cabinet); its rim is the frame's own art.
  // I342: the frame's own size (Small, Medium, Large: its upgrade's art).
  const hitBox = (x, y, rim, row) => {
    const geo = snapFrameGeometry(row?.upgradeId || '', frameOrientation(row));
    const size = furnitureSize(SNAP_FRAME_CLASS, row?.upgradeId || '', row);
    const w = geo.artW || size.w || def?.art?.w || 174;
    const h = geo.artH || size.h || def?.art?.h || 100;
    const box = new PIXI.Container();
    box.x = Math.round(x);
    box.y = Math.round(y);
    box.zIndex = 13;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    box.rimArt = rim;
    engine.entityLayer.addChild(box);
    return box;
  };
  const views = () => homesFeature._state?.()?.scene?.furnitureViews;
  for (const { row, x, y } of framesHere(engine)) {
    const box = hitBox(x, y, () => views()?.get(row.id)?.art || null, row);
    const target = engine.register({
      featureId: SNAP_FRAME_ID,
      classId: CLASS_SNAP_FRAME_TARGET,
      label: def?.label || 'Snap Frame',
      subtitle: subtitle(row, views()?.get(row.id)),
      sprite: box,
      chooserIcon: def?.art?.path || '',
      // uid: the piece's id, so pressing on it still lifts it to move (homes-feature targetIsPiece).
      state: { uid: row.id, itemClass: SNAP_FRAME_CLASS },
    });
    drawn.set(row.id, { target, box, view: () => views()?.get(row.id), row });
  }
  // A house you visit: Report on each frame that shows a Snap (never `uid`: that is your own pieces').
  for (const f of visitFramesHere(engine)) {
    const box = hitBox(f.x, f.y, () => f.box?.art || null, f.row);
    const target = engine.register({
      featureId: SNAP_FRAME_ID,
      classId: CLASS_SNAP_FRAME_TARGET,
      label: def?.label || 'Snap Frame',
      subtitle: visitSubtitle(f),
      sprite: box,
      chooserIcon: def?.art?.path || '',
      state: { visitUid: f.row.id, owner: f.owner, itemClass: SNAP_FRAME_CLASS },
    });
    drawn.set(`v${f.row.id}`, { target, box, visitor: f });
  }
}

/** Subtitles follow the pictures as the site answers (a Snap shown, or hidden by moderators). */
function freshenSubtitles() {
  for (const e of drawn.values()) {
    if (!e.target) continue;
    const next = e.visitor ? visitSubtitle(e.visitor) : subtitle(e.row, e.view?.());
    if (e.target.subtitle !== next) e.target.subtitle = next;
  }
}

function redraw(engine) {
  const key = sceneKey(engine);
  if (key === drawnKey) return;
  drawnKey = key;
  draw(engine);
  publish(engine);
}

// ~~ Choose a Snap ~~

/** A frame of the house you visit, by its piece's id: { row, box, owner, name, ... } or null. */
function visitFrame(engine, uid) {
  return visitFramesHere(engine).find((f) => f.row.id === Number(uid)) || null;
}

function visitVerbs(target, engine) {
  const f = visitFrame(engine, target?.state?.visitUid);
  if (!f) return [];
  const gate = frameReportState({ online: multiplayer(engine), shown: shownIn(f.box) });
  return [{ id: VERB_REPORT, label: T.report, tooltip: gate.enabled ? T.reportTip : gate.reason, enabled: gate.enabled, reason: gate.reason, primary: true, durationMs: 0 }];
}

/**
 * The Report window's options for the Snap a visited frame shows (note-view openReportView: why,
 * optional, then Send to the site's report route), or { gate } when Report is off.
 */
export function snapReportOptions(engine, f) {
  const shown = shownIn(f?.box);
  const gate = frameReportState({ online: multiplayer(engine), shown });
  if (!gate.enabled) return { gate };
  const owner = Number(f.owner);
  const snapId = Number(shown.id);
  return {
    owner,
    snapId,
    kicker: T.reportKicker(f.name),
    title: T.reportTitle,
    label: T.reportLabel,
    hint: T.reportHint,
    send: T.reportSend,
    onSend: async (why) => {
      if (!account?.reportSnap) return { ok: false, text: T.reportFailed };
      try {
        const out = reportAnswerText(await account.reportSnap(owner, snapId, String(why || '').slice(0, 500)));
        note(engine, out.text, 2600);
        last = `report:${owner}:${snapId}`;
        publish(engine);
        return out;
      } catch (err) {
        return { ok: false, text: String(err?.message || T.reportFailed) };
      }
    },
  };
}

function openReport(engine, f) {
  const opts = snapReportOptions(engine, f);
  if (opts.gate) {
    note(engine, opts.gate.reason);
    return null;
  }
  last = 'report';
  publish(engine);
  return openReportView(opts);
}

/** I342: whether Fit in the frame can open on your frame `uid`: online, with its Snap's picture shown. */
function fitState(engine, uid) {
  if (!multiplayer(engine)) return { enabled: false, reason: T.solo };
  const row = ownRow(engine, uid);
  const shown = shownIn(drawn.get(Number(uid))?.view?.()) || shownIn(homesFeature._state?.()?.scene?.furnitureViews?.get(Number(uid)));
  if (!row || !framedSnapId(row) || !shown) return { enabled: false, reason: T.fitNone };
  return { enabled: true, reason: '', shown };
}

function verbsFor(target, engine) {
  if (target?.state?.owner) return visitVerbs(target, engine);
  const row = ownRow(engine, target?.state?.uid);
  if (!row) return [];
  const online = multiplayer(engine);
  const fit = fitState(engine, row.id);
  // I342: Fit in the frame beside Choose a Snap, and the frame's size through Change style (homes-feature's picker).
  const style = homesFeature.pieceStyleVerb?.(row.id, engine);
  return [
    { id: VERB, label: T.verb, tooltip: online ? T.verbTip : T.solo, enabled: online, reason: online ? '' : T.solo, primary: true, durationMs: 0 },
    // Solo frames stay empty (no Snaps there): nothing to fit.
    ...(online ? [{ id: VERB_FIT, label: T.fit, tooltip: fit.enabled ? T.fitTip : fit.reason, enabled: fit.enabled, reason: fit.reason, durationMs: 0 }] : []),
    ...(style ? [{ ...style, tooltip: T.sizeTip }] : []),
  ];
}

function runVerb(target, verbId, engine) {
  if (verbId === VERB_REPORT) {
    const f = visitFrame(engine, target?.state?.visitUid);
    if (f) openReport(engine, f);
    return true;
  }
  if (verbId === VERB_FIT) {
    const uid = Number(target?.state?.uid);
    const st = fitState(engine, uid);
    if (!st.enabled) note(engine, st.reason);
    else openFit(engine, uid, st.shown);
    return true;
  }
  if ((verbId === 'upgrade' || verbId === 'change_style') && ownRow(engine, target?.state?.uid)) {
    homesFeature.openPieceStyle?.(Number(target.state.uid), engine);
    return true;
  }
  if (verbId !== VERB) return false;
  const uid = Number(target?.state?.uid);
  if (!multiplayer(engine)) {
    note(engine, T.solo);
    return true;
  }
  if (ownRow(engine, uid)) {
    // Moderators hid the Snap in it: say so, then let the owner choose another.
    if (hiddenIn(drawn.get(uid)?.view?.())) note(engine, T.hiddenToast);
    openChooser(engine, uid);
  }
  return true;
}

function closeChooser() {
  win?.close?.();
}

/** Put Snap `snapId` (0: none) in your frame `uid`, save the house and draw it again. */
function setFrame(engine, uid, snapId) {
  const row = ownRow(engine, uid);
  if (!row) return { ok: false, reason: 'missing' };
  if (snapId) row.snap = Number(snapId);
  else delete row.snap;
  forgetFramedSnaps();
  engine.save?.();
  homesFeature.refreshFurniture?.(engine);
  drawnKey = '';
  redraw(engine);
  note(engine, snapId ? T.framed : T.emptied, 2400);
  return { ok: true, snap: framedSnapId(row) };
}

function openChooser(engine, uid) {
  closeChooser();
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('snap-frame-style')) {
    const style = el('style', { id: 'snap-frame-style' });
    style.textContent = STYLE;
    document.head.append(style);
  }
  const shade = el('div', { class: 'snap-frame-shade', 'data-snap-frame-window': String(uid) });
  const card = el('div', { class: 'snap-frame-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'snap-frame-title' });
  const head = el('div', { class: 'snap-frame-head' });
  const title = el('h2', { id: 'snap-frame-title', tabindex: '-1' }, T.title);
  const x = el('button', { type: 'button', class: 'snap-frame-x', 'aria-label': `${T.close} (Esc)` }, '×');
  head.append(title, x);
  const sub = el('p', { class: 'snap-frame-sub' }, T.sub);
  const body = el('div', { class: 'snap-frame-body' });
  const foot = el('div', { class: 'snap-frame-foot' });
  const empty = el('button', { type: 'button', class: 'snap-frame-empty', 'data-snap-frame-empty': '' }, T.empty);
  empty.hidden = !framedSnapId(ownRow(engine, uid));
  foot.append(empty);
  card.append(head, sub, body, foot);
  shade.append(card);
  document.body.append(shade);
  const handle = {
    uid,
    root: shade,
    album: null,
    closed: false,
    close() {
      if (handle.closed) return;
      handle.closed = true;
      shade.remove();
      if (win === handle) win = null;
      publish(engine);
    },
  };
  win = handle;
  x.addEventListener('click', () => handle.close());
  shade.addEventListener('pointerdown', (e) => {
    if (e.target === shade) handle.close();
  });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') handle.close();
  });
  empty.addEventListener('click', () => {
    setFrame(engine, uid, 0);
    handle.close();
  });
  body.append(el('p', { class: 'snap-frame-note' }, T.loading));
  const draw = (snaps) => {
    body.replaceChildren();
    const rows = snapFrameChoices(snaps, framedSnapId(ownRow(engine, uid)));
    if (!rows.length) {
      body.append(el('p', { class: 'snap-frame-note', 'data-snap-frame-none': '' }, T.none));
      return;
    }
    const grid = el('div', { class: 'snap-frame-grid' });
    for (const r of rows) {
      const b = el('button', { type: 'button', class: `snap-frame-pick${r.current ? ' is-current' : ''}`, 'data-snap-frame-pick': String(r.id), 'aria-label': r.caption || T.verb });
      b.disabled = !r.enabled;
      if (isSnapUrl(r.picture)) b.append(el('img', { src: r.picture, alt: '', loading: 'lazy', decoding: 'async' }));
      if (r.caption) b.append(el('i', {}, r.caption));
      if (r.current) b.append(el('b', {}, T.current));
      if (!r.enabled) b.append(el('span', { 'data-snap-frame-why': '' }, r.reason));
      b.addEventListener('click', () => {
        const ok = canFrame(snaps, r.id);
        if (!ok.ok) return note(engine, ok.msg || '');
        setFrame(engine, uid, r.id);
        handle.close();
      });
      grid.append(b);
    }
    body.append(grid);
  };
  (account ? account.snaps() : Promise.reject(new Error(T.failed)))
    .then((a) => {
      if (handle.closed) return;
      handle.album = Array.isArray(a?.snaps) ? a.snaps.filter((s) => isSnapUrl(s?.url)) : [];
      draw(handle.album);
      publish(engine);
    })
    .catch(() => {
      if (!handle.closed) body.replaceChildren(el('p', { class: 'snap-frame-note' }, T.failed));
    });
  title.focus({ preventScroll: true });
  publish(engine);
  return handle;
}

// ~~ Fit in the frame (I342) ~~

/** Keep `fit` on your frame `uid` (undefined: the plain fill), save the house and draw it again. */
function setFit(engine, uid, fit) {
  const row = ownRow(engine, uid);
  if (!row) return { ok: false, reason: 'missing' };
  const kept = cleanFit(fit);
  if (kept) row.fit = kept;
  else delete row.fit;
  engine.save?.();
  homesFeature.refreshFurniture?.(engine);
  drawnKey = '';
  redraw(engine);
  last = `fit:${uid}:${kept ? `${kept.x},${kept.y},${kept.z}` : 'plain'}`;
  publish(engine);
  return { ok: true, fit: kept || null };
}

/**
 * The Fit in the frame window: the framed Snap in a box of the frame's shape (every size has the
 * 144 : 70 shape), dragged to pan, the slider or + and - to zoom, the arrow keys to pan; Save keeps it
 * on the frame's row (setFit), Reset goes back to the plain fill, Cancel or Esc keeps what was there.
 */
function openFit(engine, uid, shown) {
  closeChooser();
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('snap-frame-style')) {
    const style = el('style', { id: 'snap-frame-style' });
    style.textContent = STYLE;
    document.head.append(style);
  }
  const row = ownRow(engine, uid);
  const geo = snapFrameGeometry(row?.upgradeId || '', frameOrientation(row));
  let fit = frameFit(row);
  const shade = el('div', { class: 'snap-frame-shade', 'data-snap-fit-window': String(uid) });
  const card = el('div', { class: 'snap-frame-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'snap-fit-title' });
  const head = el('div', { class: 'snap-frame-head' });
  const title = el('h2', { id: 'snap-fit-title', tabindex: '-1' }, T.fitTitle);
  const x = el('button', { type: 'button', class: 'snap-frame-x', 'aria-label': `${T.close} (Esc)` }, '×');
  head.append(title, x);
  const sub = el('p', { class: 'snap-frame-sub' }, T.fitSub);
  const body = el('div', { class: 'snap-frame-body' });
  const stage = el('div', { class: 'snap-fit-stage', tabindex: '0', role: 'img', 'aria-label': T.fitPicture, 'data-snap-fit-stage': '' });
  stage.style.aspectRatio = `${geo.snapW} / ${geo.snapH}`;
  if (geo.orientation === 'portrait') {
    stage.style.maxWidth = '280px';
    stage.style.margin = '0 auto';
  }
  const img = el('img', { alt: '', src: shown.picture, draggable: 'false' });
  stage.append(img);
  const zoomRow = el('label', { class: 'snap-fit-row' });
  const zoom = el('input', { type: 'range', min: '1', max: String(FIT_ZOOM_MAX), step: '0.05', value: String(fit.z), 'data-snap-fit-zoom': '' });
  zoomRow.append(el('span', {}, T.fitZoom), zoom);
  body.append(stage, zoomRow);
  const foot = el('div', { class: 'snap-frame-foot' });
  const reset = el('button', { type: 'button', class: 'snap-frame-empty', 'data-snap-fit-reset': '' }, T.fitReset);
  const actions = el('div', { class: 'snap-fit-actions' });
  const cancel = el('button', { type: 'button', class: 'snap-frame-empty', 'data-snap-fit-cancel': '' }, T.fitCancel);
  const save = el('button', { type: 'button', class: 'snap-fit-save', 'data-snap-fit-save': '' }, T.fitSave);
  actions.append(cancel, save);
  foot.append(reset, actions);
  card.append(head, sub, body, foot);
  shade.append(card);
  document.body.append(shade);
  const size = () => ({ w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
  const box = () => {
    const r = stage.getBoundingClientRect?.() || { width: 0, height: 0 };
    return { snapW: r.width || stage.clientWidth || geo.snapW * 2, snapH: r.height || stage.clientHeight || geo.snapH * 2 };
  };
  const layout = () => {
    const { w, h } = size();
    if (!w || !h) return;
    const at = fitLayout(w, h, box(), fit);
    img.style.width = `${at.w}px`;
    img.style.height = `${at.h}px`;
    img.style.transform = `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))`;
    zoom.value = String(fit.z);
    engine.setData?.('snapFitDraft', `${fit.x},${fit.y},${fit.z}`);
  };
  img.addEventListener('load', layout);
  if (img.complete) layout();
  const pan = (dx, dy) => {
    const { w, h } = size();
    fit = panFit(fit, dx, dy, w, h, box());
    layout();
  };
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture?.(e.pointerId);
    stage.focus?.({ preventScroll: true });
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    pan(e.clientX - drag.x, e.clientY - drag.y);
    drag = { x: e.clientX, y: e.clientY };
  });
  const stop = () => { drag = null; };
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);
  stage.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? FIT_KEY_BIG : FIT_KEY_PX;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault?.();
      pan(...moves[e.key]);
    } else if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') {
      e.preventDefault?.();
      fit = zoomFit(fit, fit.z + (e.key === '-' || e.key === '_' ? -FIT_KEY_ZOOM : FIT_KEY_ZOOM));
      layout();
    }
  });
  zoom.addEventListener('input', () => {
    fit = zoomFit(fit, Number(zoom.value));
    layout();
  });
  const handle = {
    uid,
    root: shade,
    fit: true,
    closed: false,
    get draft() { return fit; },
    close() {
      if (handle.closed) return;
      handle.closed = true;
      shade.remove();
      if (win === handle) win = null;
      publish(engine);
    },
  };
  win = handle;
  reset.addEventListener('click', () => {
    fit = frameFit(null);
    layout();
  });
  cancel.addEventListener('click', () => handle.close());
  x.addEventListener('click', () => handle.close());
  save.addEventListener('click', () => {
    setFit(engine, uid, fit);
    handle.close();
    note(engine, T.fitSaved, 2400);
  });
  shade.addEventListener('pointerdown', (e) => {
    if (e.target === shade) handle.close();
  });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') handle.close();
    else if (e.key === 'Tab') {
      // The focus stays inside the window.
      const all = [...card.querySelectorAll('button, input, [tabindex="0"]')].filter((n) => !n.disabled);
      if (!all.length) return;
      const at = all.indexOf(document.activeElement);
      const to = e.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at < 0 || at === all.length - 1 ? 0 : at + 1);
      e.preventDefault?.();
      all[to].focus?.();
    }
  });
  stage.focus?.({ preventScroll: true });
  last = `fit-open:${uid}`;
  publish(engine);
  return handle;
}

// ~~ Re-check (the #897 review: a Snap made private or hidden left a frame only on the next visit) ~~

/** The picture holders of the frames on show that keep a Snap: your own room's and the house you visit. */
function framedHolders(engine) {
  const views = homesFeature._state?.()?.scene?.furnitureViews;
  const own = framesHere(engine).map(({ row }) => views?.get(row.id)?.snapPicture);
  const away = visitFramesHere(engine).map((f) => f.box?.snapPicture);
  return [...own, ...away].filter((h) => h && !h.destroyed && Number(h.snapAskId) > 0);
}

/**
 * Every frame on show asks the site again (never the kept answer) and is drawn again where the answer
 * changed: a Snap made private, deleted, hidden or shown again. Returns how many it asked.
 */
function recheck(engine, now = Date.now()) {
  recheckAt = now;
  const holders = framedHolders(engine);
  if (!holders.length) return 0;
  rechecks += 1;
  for (const holder of holders) {
    refreshFramedHolder(holder, (h, pic) => homesFeature.paintFramedSnap?.(engine, h, pic), { fresh: true, now })
      .then((painted) => {
        if (!painted) return;
        repaints += 1;
        freshenSubtitles();
        publish(engine);
      })
      .catch(() => {});
  }
  publish(engine);
  return holders.length;
}

function pageVisible() {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

/** Your own frames, in every room of your home (the house's floors, the Tower, your apartment). */
function ownFramedRooms() {
  const st = homesFeature._state?.() || {};
  return [st.houseDecor, ...(st.floors?.upper || []), ...(Array.isArray(st.towerDecor) ? st.towerDecor : []), st.aptDecor].filter(Boolean);
}

/**
 * The realtime server's home_refresh "home" (homes_street.go refresh: to everyone at the sender's home,
 * every floor): a visitor's frames ask again at once. The owner sends it when a framed Snap changes.
 */
function listen(engine) {
  const client = engine?.query?.('realtimeClient');
  if (!client?.on || client === homeClient) return;
  homeClient = client;
  client.on('msg:home_refresh', (msg) => {
    if (msg?.what !== 'home' || !visit || Number(msg.owner) !== visit.owner) return;
    last = `pushed:${visit.owner}`;
    recheck(engineRef);
  });
}

/**
 * snaps-feature: you made Snap `id` public or private, or deleted it. Your own frames forget what the
 * site said and ask again now, and when the Snap is in one of your frames everyone at your home is told
 * to look again (home_refresh "home": no server change; they read the home and their frames ask).
 */
function onSnapChanged(info, engine) {
  if (!multiplayer(engine)) return;
  forgetFramedSnaps();
  recheck(engine);
  if (!snapFramedIn(ownFramedRooms(), info?.id)) return;
  const client = engine.query?.('realtimeClient');
  if (client?.state === 'online' && client.send?.('home_refresh', { what: 'home' }) !== false) {
    last = `told:${Number(info.id)}`;
    publish(engine);
  }
}

// ~~ QA ~~

function publish(engine) {
  const e = engine || engineRef;
  if (!e?.setData) return;
  e.setData('snapFrames', framesHere(e).map(({ row }) => `${row.id}:${framedSnapId(row)}`).join(';'));
  e.setData('snapFrameVisit', visitFramesHere(e).map((f) => `${f.owner}:${f.row.id}:${framedSnapId(f.row)}:${shownIn(f.box) ? 1 : 0}`).join(';'));
  e.setData('snapFrameWin', win ? String(win.uid) : '');
  e.setData('snapFrameLast', last);
  e.setData('snapFrameRecheck', `${rechecks}:${repaints}`);
}

function qa(engine) {
  exposeQA('groddleSnapFrame', {
    state: () => ({
      online: multiplayer(engineRef),
      frames: framesHere(engineRef).map(({ row, x, y }) => ({ uid: row.id, snap: framedSnapId(row), x: Math.round(x), y: Math.round(y) })),
      win: win ? { uid: win.uid, album: win.album ? win.album.map((s) => ({ id: s.id, public: s.public === true })) : null } : null,
      last,
    }),
    verbs: (uid) => verbsFor({ state: { uid } }, engineRef),
    open: (uid) => runVerb({ state: { uid } }, VERB, engineRef),
    pick: (uid, snapId) => {
      const ok = canFrame(win?.album || [], snapId);
      return ok.ok ? setFrame(engineRef, uid, snapId) : ok;
    },
    clear: (uid) => setFrame(engineRef, uid, 0),
    // QA only: put a Snap id in a frame without the album (the picture still comes from the source).
    frame: (uid, snapId) => setFrame(engineRef, uid, snapId),
    // Ask the site again for every frame on show now (the re-check runs on its own every FRAMED_RECHECK_MS).
    recheck: () => recheck(engineRef),
    // I342: Fit in the frame: open its window, or keep a fit on a frame without it ({x, y, z}; null: the plain fill).
    openFit: (uid) => runVerb({ state: { uid } }, VERB_FIT, engineRef),
    fit: (uid, fit) => setFit(engineRef, uid, fit),
    rows: () => framesHere(engineRef).map(({ row }) => ({ uid: row.id, snap: framedSnapId(row), upgradeId: row.upgradeId || '', fit: row.fit || null })),
    visit: () => visitFramesHere(engineRef).map((f) => ({ owner: f.owner, uid: f.row.id, snap: framedSnapId(f.row), shown: shownIn(f.box)?.id || 0, x: Math.round(f.x), y: Math.round(f.y) })),
    visitVerbs: (uid) => visitVerbs({ state: { visitUid: uid, owner: visit?.owner } }, engineRef),
    report: (uid) => runVerb({ state: { visitUid: uid, owner: visit?.owner } }, VERB_REPORT, engineRef),
  });
  void engine;
}

export const snapFrameFeature = {
  id: SNAP_FRAME_ID,

  init(engine) {
    engineRef = engine;
    if (multiplayer(engine) && typeof document !== 'undefined') {
      const boot = globalThis.GRODDLE_MP_BOOT || {};
      account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
      setFramedSnapSource((owner, id) => account.framedSnap(owner, id).then((a) => framedAnswer(a, isSnapUrl)));
    } else {
      account = null;
      setFramedSnapSource(null);
    }
    qa(engine);
  },

  onTick(dtMs, now, engine) {
    engineRef = engine;
    if (win && !ownRow(engine, win.uid)) closeChooser();
    redraw(engine);
    freshenSubtitles();
    if (!multiplayer(engine)) return;
    listen(engine);
    // The clock starts on the first tick in a place (its frames have just asked); then every FRAMED_RECHECK_MS while in view.
    if (!recheckAt) recheckAt = now;
    else if (framedRecheckDue(recheckAt, now, pageVisible())) recheck(engine, now);
  },

  /** snaps-feature, after Make public / Make private / Delete on one of your Snaps ({ id, what }). Answers null. */
  snapChanged(info, engine) {
    onSnapChanged(info, engine);
    return null;
  },

  /**
   * neighbours-mp-feature, after it draws a room of a house you visit ({ owner, name, room, floor,
   * spots }): the frames there get Report. Answers null so other features hear it too.
   */
  snapFrameVisit(info, engine) {
    const owner = Math.floor(Number(info?.owner) || 0);
    visit = owner > 0 && engine?.mode === 'multiplayer'
      ? { tsid: engine.streetTsid, owner, name: String(info?.name || ''), pieces: Array.isArray(info?.spots?.pieces) ? info.spots.pieces : [], seq: (visit?.seq || 0) + 1 }
      : null;
    drawnKey = '';
    redraw(engine);
    return null;
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
    closeChooser();
    // The next place's frames ask the site afresh: a scene (a house you visit, a room of your own
    // home) gets no onStreetEnter, and its frames ask while it is built, so the kept answers go here.
    forgetFramedSnaps();
    recheckAt = 0;
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
    publish(engine);
  },

  verbsFor(target, engine) {
    return target?.classId === CLASS_SNAP_FRAME_TARGET ? verbsFor(target, engine) : null;
  },

  _visit() {
    return visit;
  },

  /** Tests: the Report window's options for a visited frame by its piece's id. */
  _reportOptions(uid, engine = engineRef) {
    const f = visitFrame(engine, uid);
    return f ? snapReportOptions(engine, f) : null;
  },

  runVerb(target, verbId, engine) {
    return target?.classId === CLASS_SNAP_FRAME_TARGET ? runVerb(target, verbId, engine) : false;
  },
};
