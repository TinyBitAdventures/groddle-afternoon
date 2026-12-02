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
 *
 * QA: window.groddleSnapFrame: state(), verbs(uid), open(uid), pick(uid, snapId) (from the open
 * chooser's album), frame(uid, snapId) (no album), clear(uid); canvas data
 * snapFrames (uid:snap, ';'), snapFrameWin (open uid or ''), snapFrameLast.
 */

import { createMinnAccount } from '../minn-account.js?v=50b2ea63';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { isSnapUrl } from '../snaps.js?v=b5be8bff';
import { furnitureDef } from '../home-decor.js?v=e92f91e1';
import { homesFeature } from './homes-feature.js?v=ab07d00c';
import {
  SNAP_FRAME_CLASS,
  SNAP_FRAME_TEXT as T,
  canFrame,
  forgetFramedSnaps,
  framedAnswer,
  framedSnapId,
  setFramedSnapSource,
  snapFrameChoices,
} from '../snap-frame.js?v=c8beaef2';

export const SNAP_FRAME_ID = 'snap-frame';
export const CLASS_SNAP_FRAME_TARGET = 'snap_frame';
const VERB = 'snap_frame_choose';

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
`;

let engineRef = null;
let account = null;
/** Drawn here now: uid -> { target, box }. */
let drawn = new Map();
let drawnKey = '';
/** The chooser open now: { uid, root, close() } or null. */
let win = null;
let last = '';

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
      return { row, x: (view.parent?.x || 0) + view.x, y: view.y };
    })
    .filter(Boolean);
}

// ~~ Targets ~~

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine?.unregister?.(e.target);
    else if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
  }
  drawn = new Map();
}

function subtitle(row) {
  return framedSnapId(row) ? T.subtitleFramed : T.subtitleEmpty;
}

function sceneKey(engine) {
  const here = framesHere(engine);
  if (!here.length) return '';
  const st = homesFeature._state?.();
  if (st?.scene && !st.scene.__snapFrameId) st.scene.__snapFrameId = Math.random().toString(36).slice(2);
  return `${engine.streetTsid}:${st?.scene?.__snapFrameId || ''}|${here.map(({ row, x, y }) => `${row.id}:${Math.round(x)}:${Math.round(y)}:${framedSnapId(row)}`).join(',')}`;
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const def = furnitureDef(SNAP_FRAME_CLASS);
  for (const { row, x, y } of framesHere(engine)) {
    const w = def?.art?.w || 174;
    const h = def?.art?.h || 100;
    // An invisible hit box over the frame (as home-storage-feature's over a cabinet); its rim is the frame's own art.
    const box = new PIXI.Container();
    box.x = Math.round(x);
    box.y = Math.round(y);
    box.zIndex = 13;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, -h, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    box.rimArt = () => homesFeature._state?.()?.scene?.furnitureViews?.get(row.id)?.art || null;
    engine.entityLayer.addChild(box);
    const target = engine.register({
      featureId: SNAP_FRAME_ID,
      classId: CLASS_SNAP_FRAME_TARGET,
      label: def?.label || 'Snap Frame',
      subtitle: subtitle(row),
      sprite: box,
      chooserIcon: def?.art?.path || '',
      // uid: the piece's id, so pressing on it still lifts it to move (homes-feature targetIsPiece).
      state: { uid: row.id, itemClass: SNAP_FRAME_CLASS },
    });
    drawn.set(row.id, { target, box });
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

function verbsFor(target, engine) {
  const row = ownRow(engine, target?.state?.uid);
  if (!row) return [];
  const online = multiplayer(engine);
  return [{ id: VERB, label: T.verb, tooltip: online ? T.verbTip : T.solo, enabled: online, reason: online ? '' : T.solo, primary: true, durationMs: 0 }];
}

function runVerb(target, verbId, engine) {
  if (verbId !== VERB) return false;
  const uid = Number(target?.state?.uid);
  if (!multiplayer(engine)) {
    note(engine, T.solo);
    return true;
  }
  if (ownRow(engine, uid)) openChooser(engine, uid);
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

// ~~ QA ~~

function publish(engine) {
  const e = engine || engineRef;
  if (!e?.setData) return;
  e.setData('snapFrames', framesHere(e).map(({ row }) => `${row.id}:${framedSnapId(row)}`).join(';'));
  e.setData('snapFrameWin', win ? String(win.uid) : '');
  e.setData('snapFrameLast', last);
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
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
    closeChooser();
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
    forgetFramedSnaps();
    publish(engine);
  },

  verbsFor(target, engine) {
    return target?.classId === CLASS_SNAP_FRAME_TARGET ? verbsFor(target, engine) : null;
  },

  runVerb(target, verbId, engine) {
    return target?.classId === CLASS_SNAP_FRAME_TARGET ? runVerb(target, verbId, engine) : false;
  },
};
