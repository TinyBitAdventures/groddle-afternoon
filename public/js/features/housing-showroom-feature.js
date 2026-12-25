/**
 * Housing Style Showroom feature (#1536): disposable solo practice-mode sandbox
 * allowing testers to preview every House, Street, Yard, Cross-Section Frame,
 * Tower Apartment, Firebog Bog Apartment, and Treehouse style with stocked
 * furniture without touching their real save, bags, or currants.
 *
 * Registered before treehouse-feature.js in features/index.js so treehouseHeld
 * cleanly switches between Hanging (gf02) and Ground (gf07) only while Showroom
 * is active (returns null outside Showroom).
 */

import {
  LOOK_INSIDE_TEXT,
  SHOWROOM_BOG_STYLES,
  SHOWROOM_FEATURE_ID,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAME_STYLES,
  SHOWROOM_PLACE_TABS,
  SHOWROOM_STOCK_QTY,
  SHOWROOM_TEXT,
  SHOWROOM_TREE_LAYOUTS,
  lookInsideHome,
  lookInsideHref,
  normalizeShowroomBogStyle,
  normalizeShowroomFloor,
  normalizeShowroomFrameStyle,
  normalizeShowroomPlace,
  normalizeShowroomTreeLayout,
  seedShowroomSandbox,
  showroomDetail,
  showroomFurnitureClasses,
  showroomParams,
  showroomTreeStyleFor,
} from '../housing-showroom.js?v=6881d165';

const STYLE = `
.showroom-hud {
  position: absolute;
  z-index: calc(var(--z-hud) + 16);
  top: calc(var(--safe-t, 0px) + 48px);
  left: 50%;
  transform: translateX(-50%);
  max-width: min(960px, calc(100vw - 24px));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 13px;
  color: var(--c-slate-96);
  background: color-mix(in srgb, var(--c-navy-20b) 94%, transparent);
  box-shadow: var(--shadow-3), inset 0 0 0 1.5px color-mix(in srgb, var(--c-blue-76) 34%, transparent);
  font-family: var(--font-ui, "Trebuchet MS", system-ui, sans-serif);
  font-size: var(--fs-sm, 12px);
  pointer-events: auto;
}
.showroom-hud.is-decorating {
  top: calc(var(--safe-t, 0px) + 108px);
}
.showroom-hud[hidden] { display: none; }
:root.camera-mode-on .showroom-hud { display: none; }
:root[data-showroom="open"] #game-root .homes-modes {
  top: calc(var(--safe-t, 0px) + 150px);
}
:root[data-showroom="look"] #game-root .homes-modes {
  top: calc(var(--safe-t, 0px) + 116px);
}
/* A phone has the two place buttons right under the top bar: a model's name goes under them, as wide as the screen. */
:root.touch-phone[data-showroom="look"] .showroom-hud:not(.is-decorating) {
  top: calc(var(--safe-t, 0px) + 2 * var(--hud-h, 42px) + 54px);
  width: max-content;
}
:root[data-showroom="collapsed"] #game-root .homes-modes {
  top: calc(var(--safe-t, 0px) + 92px);
}
.showroom-hud.is-collapsed {
  flex-direction: row;
  padding: 4px 8px 4px 12px;
  border-radius: 999px;
  gap: 8px;
}
.showroom-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 5px;
}
.showroom-banner {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 800;
  font-size: var(--fs-xs, 11.5px);
  color: var(--c-gold-90);
  letter-spacing: 0.01em;
}
.showroom-notice {
  max-width: 640px;
  margin: 0;
  padding: 2px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--c-gold-90) 12%, transparent);
  color: var(--c-slate-93b);
  font-size: var(--fs-xs, 11.5px);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
}
.showroom-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--c-green-82);
  box-shadow: 0 0 8px var(--c-green-82);
  flex: none;
}
.showroom-sep {
  width: 1px;
  height: 18px;
  background: color-mix(in srgb, var(--c-blue-76) 28%, transparent);
  margin: 0 2px;
}
.showroom-label {
  font-size: var(--fs-xs, 11px);
  font-weight: 700;
  color: var(--c-slate-82);
  padding: 0 2px;
}
.showroom-btn {
  border: 1px solid color-mix(in srgb, var(--c-blue-81) 30%, transparent);
  background: color-mix(in srgb, var(--c-navy-32) 92%, transparent);
  color: var(--c-slate-96);
  border-radius: 999px;
  padding: 3px 9px;
  font: inherit;
  font-size: var(--fs-xs, 11.5px);
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
}
.showroom-btn:hover {
  background: color-mix(in srgb, var(--c-navy-37) 96%, transparent);
  border-color: color-mix(in srgb, var(--c-blue-81) 60%, transparent);
}
.showroom-btn.is-active {
  background: var(--c-blue-76);
  border-color: var(--c-blue-87);
  color: var(--c-navy-20b);
  font-weight: 800;
}
.showroom-btn.is-accent {
  background: var(--c-gold-83b);
  border-color: var(--c-gold-90);
  color: var(--c-sand-19);
  font-weight: 800;
}
.showroom-btn.is-accent:hover {
  background: var(--c-gold-90);
}
.showroom-btn.is-ghost {
  background: color-mix(in srgb, var(--c-blue-81) 14%, transparent);
  color: var(--c-slate-93b);
}
.showroom-btn.is-danger {
  background: color-mix(in srgb, var(--c-red-59) 24%, transparent);
  border-color: color-mix(in srgb, var(--c-red-59) 52%, transparent);
  color: var(--c-red-90);
}
.showroom-btn.is-danger:hover {
  background: color-mix(in srgb, var(--c-red-59) 38%, transparent);
}
`;

const st = {
  active: false,
  booted: false,
  switching: false,
  collapsed: false,
  place: 'house',
  floor: 0,
  frameStyle: 'groddle',
  bogStyle: 'twin',
  treeLayout: 'hanging',
  decorating: false,
  /** Look inside: the one home this copy shows (js/housing-showroom.js lookInsideHome), or null. */
  look: null,
  engine: null,
  hud: null,
  lastRenderKey: '',
};

function detectParams(engine) {
  if (engine?.mode === 'multiplayer') return null;
  const practice = globalThis.groddlePractice === true;
  const search = globalThis.location?.search || '';
  return showroomParams(search, { practice, multiplayer: engine?.mode === 'multiplayer' });
}

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById('housing-showroom-style')) return;
  const style = document.createElement('style');
  style.id = 'housing-showroom-style';
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function btn(label, { cls = '', active = false, attrs = {}, onclick = null } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = ['showroom-btn', cls, active ? 'is-active' : ''].filter(Boolean).join(' ');
  b.textContent = label;
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== false && v != null) b.setAttribute(k, String(v));
  }
  if (typeof onclick === 'function') b.addEventListener('click', onclick);
  return b;
}

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('showroom', st.active ? st.place : '');
  engine.setData('showroomDetail', st.active ? showroomDetail(st) : '');
}

function syncFromRoom(engine) {
  if (!st.active || !engine) return;
  const info = engine.query?.('showroomRoomInfo');
  if (!info || typeof info !== 'object') return;
  st.decorating = info.decorating === true;
  if (info.inBog) {
    st.place = 'bog';
    if (info.bogStyle) st.bogStyle = normalizeShowroomBogStyle(info.bogStyle);
  } else if (info.inApartment) {
    st.place = 'apartment';
  } else if (info.inTreehouse) {
    st.place = 'treehouse';
  } else if (info.inHouse) {
    st.place = 'house';
    st.floor = normalizeShowroomFloor(info.floor);
    if (info.frameStyle) st.frameStyle = normalizeShowroomFrameStyle(info.frameStyle);
  } else if (info.room === 'street') {
    st.place = 'street';
  }
}

async function switchPlace(engine, spec = {}) {
  if (!st.active || !engine || st.switching) return false;
  st.switching = true;
  try {
    const nextPlace = spec.place != null ? normalizeShowroomPlace(spec.place) : st.place;
    const nextFloor = spec.floor != null ? normalizeShowroomFloor(spec.floor) : st.floor;
    const nextFrame = spec.frameStyle != null ? normalizeShowroomFrameStyle(spec.frameStyle) : st.frameStyle;
    const nextBog = spec.bogStyle != null ? normalizeShowroomBogStyle(spec.bogStyle) : st.bogStyle;
    const nextTree = spec.treeLayout != null ? normalizeShowroomTreeLayout(spec.treeLayout) : st.treeLayout;
    st.place = nextPlace;
    st.floor = nextFloor;
    st.frameStyle = nextFrame;
    st.bogStyle = nextBog;
    st.treeLayout = nextTree;
    const ok = await engine.query?.('showroomEnterPlace', {
      place: nextPlace,
      floor: nextFloor,
      frameStyle: nextFrame,
      bogStyle: nextBog,
      treeLayout: nextTree,
      ...(st.look ? { look: st.look } : {}),
    }, engine);
    syncFromRoom(engine);
    publish(engine);
    renderHud(engine, true);
    return Boolean(ok);
  } finally {
    st.switching = false;
  }
}

function setBogStyle(engine, styleId) {
  if (!st.active || !engine) return false;
  const next = normalizeShowroomBogStyle(styleId);
  st.bogStyle = next;
  if (st.place !== 'bog') {
    return switchPlace(engine, { place: 'bog', bogStyle: next });
  }
  const ok = engine.query?.('showroomSetBogStyle', next, engine);
  syncFromRoom(engine);
  publish(engine);
  renderHud(engine, true);
  return Boolean(ok);
}

function setFrameStyle(engine, frameId) {
  if (!st.active || !engine) return false;
  const next = normalizeShowroomFrameStyle(frameId);
  st.frameStyle = next;
  if (st.place !== 'house') {
    return switchPlace(engine, { place: 'house', floor: st.floor, frameStyle: next });
  }
  const ok = engine.query?.('showroomSetFrame', next, engine);
  syncFromRoom(engine);
  publish(engine);
  renderHud(engine, true);
  return Boolean(ok);
}

function setTreeLayout(engine, layoutId) {
  if (!st.active || !engine) return false;
  const next = normalizeShowroomTreeLayout(layoutId);
  st.treeLayout = next;
  return switchPlace(engine, { place: 'treehouse', treeLayout: next });
}

async function toggleDecorate(engine) {
  if (!st.active || !engine) return false;
  const res = await engine.query?.('showroomToggleDecorate', engine);
  syncFromRoom(engine);
  publish(engine);
  renderHud(engine, true);
  return Boolean(res);
}

function resetRoom(engine) {
  if (!st.active || !engine) return false;
  const ok = engine.query?.('showroomResetRoom', { classes: showroomFurnitureClasses(), count: SHOWROOM_STOCK_QTY }, engine);
  if (ok) engine.toast?.(SHOWROOM_TEXT.resetDone, 2800);
  syncFromRoom(engine);
  publish(engine);
  renderHud(engine, true);
  return Boolean(ok);
}

function closeShowroom(engine) {
  try {
    globalThis.close?.();
  } catch {
    /* ignore */
  }
  engine?.toast?.(SHOWROOM_TEXT.closeFallback, 3400);
}

function ensureHud() {
  if (st.hud?.isConnected || typeof document === 'undefined') return st.hud;
  ensureStyle();
  const host = document.getElementById('game-root') || document.body;
  const bar = document.createElement('section');
  bar.id = 'housing-showroom-hud';
  bar.className = 'showroom-hud';
  bar.setAttribute('aria-label', 'Housing Style Showroom');
  bar.hidden = true;
  host.appendChild(bar);
  st.hud = bar;
  return bar;
}

function renderKey() {
  return [
    st.active ? '1' : '0',
    st.collapsed ? 'c' : 'o',
    st.place,
    st.floor,
    st.frameStyle,
    st.bogStyle,
    st.treeLayout,
    st.decorating ? 'd' : 'n',
  ].join('|');
}

function renderHud(engine, force = false) {
  if (typeof document === 'undefined') return;
  const bar = ensureHud();
  if (!bar) return;
  if (!st.active) {
    bar.hidden = true;
    delete document.documentElement?.dataset?.showroom;
    return;
  }
  if (document.documentElement?.dataset) {
    document.documentElement.dataset.showroom = st.collapsed ? 'collapsed' : st.look ? 'look' : 'open';
  }
  const key = renderKey();
  if (!force && key === st.lastRenderKey && !bar.hidden) return;
  st.lastRenderKey = key;
  bar.hidden = false;
  bar.classList.toggle('is-collapsed', st.collapsed);
  bar.classList.toggle('is-decorating', st.decorating);

  if (st.collapsed) {
    const dot = document.createElement('span');
    dot.className = 'showroom-dot';
    dot.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.className = 'showroom-banner';
    title.append(dot, document.createTextNode(st.look ? LOOK_INSIDE_TEXT.title(st.look.label) : 'Housing Showroom'));
    bar.replaceChildren(
      title,
      btn(SHOWROOM_TEXT.expand, {
        cls: 'is-accent',
        attrs: { 'data-showroom-toggle': 'expand' },
        onclick: () => { st.collapsed = false; renderHud(engine, true); },
      }),
    );
    return;
  }

  // Row 1: Sandbox banner + collapse + close
  const headerRow = document.createElement('div');
  headerRow.className = 'showroom-row';
  const dot = document.createElement('span');
  dot.className = 'showroom-dot';
  dot.setAttribute('aria-hidden', 'true');
  const banner = document.createElement('span');
  banner.className = 'showroom-banner';
  banner.setAttribute('data-showroom-banner', '1');
  banner.append(dot, document.createTextNode(st.look ? LOOK_INSIDE_TEXT.title(st.look.label) : SHOWROOM_TEXT.banner));
  headerRow.append(
    banner,
    btn(SHOWROOM_TEXT.collapse, {
      cls: 'is-ghost',
      attrs: { 'data-showroom-toggle': 'collapse' },
      onclick: () => { st.collapsed = true; renderHud(engine, true); },
    }),
    btn(SHOWROOM_TEXT.close, {
      cls: 'is-ghost',
      attrs: { 'data-showroom-close': '1' },
      onclick: () => closeShowroom(engine),
    }),
  );

  // The notice (#1536, Austin's pick A): nothing done in the showroom is saved.
  const notice = document.createElement('p');
  notice.className = 'showroom-notice';
  notice.setAttribute('role', 'note');
  notice.setAttribute('data-showroom-notice', '1');
  notice.textContent = st.look ? [LOOK_INSIDE_TEXT.notice, LOOK_INSIDE_TEXT.more[st.look.shape]].filter(Boolean).join(' ') : SHOWROOM_TEXT.notice;
  // Look inside: the one home, no other places or styles.
  if (st.look) {
    bar.replaceChildren(headerRow, notice);
    return;
  }

  // Row 2: Place tabs + always-visible Decorate & Reset Room actions
  const placeRow = document.createElement('div');
  placeRow.className = 'showroom-row';
  for (const tab of SHOWROOM_PLACE_TABS) {
    placeRow.append(btn(tab.label, {
      active: st.place === tab.id,
      attrs: { 'data-showroom-place': tab.id },
      onclick: () => switchPlace(engine, { place: tab.id }),
    }));
  }
  const sep = document.createElement('span');
  sep.className = 'showroom-sep';
  sep.setAttribute('aria-hidden', 'true');
  placeRow.append(
    sep,
    btn(st.decorating ? SHOWROOM_TEXT.doneDecorating : SHOWROOM_TEXT.decorate, {
      cls: st.decorating ? 'is-active' : 'is-accent',
      attrs: { 'data-showroom-decorate': '1' },
      onclick: () => toggleDecorate(engine),
    }),
    btn(SHOWROOM_TEXT.resetRoom, {
      cls: 'is-danger',
      attrs: { 'data-showroom-reset': '1' },
      onclick: () => resetRoom(engine),
    }),
  );

  // Row 3: Context sub-controls for the active place
  const subRow = document.createElement('div');
  subRow.className = 'showroom-row';
  subRow.setAttribute('data-showroom-sub', st.place);
  if (st.place === 'street') {
    subRow.append(
      btn(SHOWROOM_TEXT.customizeHouse, {
        cls: 'is-ghost',
        attrs: { 'data-showroom-action': 'customize-house' },
        onclick: () => engine.query?.('showroomOpenCustomize', engine),
      }),
      btn(SHOWROOM_TEXT.streetStyle, {
        cls: 'is-ghost',
        attrs: { 'data-showroom-action': 'street-style' },
        onclick: () => engine.query?.('showroomOpenStyle', engine),
      }),
    );
  } else if (st.place === 'house') {
    const floorLbl = document.createElement('span');
    floorLbl.className = 'showroom-label';
    floorLbl.textContent = 'Floor:';
    subRow.append(floorLbl);
    for (const fl of SHOWROOM_FLOORS) {
      subRow.append(btn(fl.label, {
        active: st.floor === fl.index,
        attrs: { 'data-showroom-floor': fl.index },
        onclick: () => switchPlace(engine, { place: 'house', floor: fl.index }),
      }));
    }
    const fSep = document.createElement('span');
    fSep.className = 'showroom-sep';
    fSep.setAttribute('aria-hidden', 'true');
    const frameLbl = document.createElement('span');
    frameLbl.className = 'showroom-label';
    frameLbl.textContent = 'Frame:';
    subRow.append(fSep, frameLbl);
    for (const fr of SHOWROOM_FRAME_STYLES) {
      subRow.append(btn(fr.label, {
        active: st.frameStyle === fr.id,
        attrs: { 'data-showroom-frame': fr.id },
        onclick: () => setFrameStyle(engine, fr.id),
      }));
    }
    const ySep = document.createElement('span');
    ySep.className = 'showroom-sep';
    ySep.setAttribute('aria-hidden', 'true');
    subRow.append(
      ySep,
      btn(SHOWROOM_TEXT.yardStyle, {
        cls: 'is-ghost',
        attrs: { 'data-showroom-action': 'yard-style' },
        onclick: () => engine.query?.('showroomOpenStyle', engine),
      }),
    );
  } else if (st.place === 'bog') {
    const bogLbl = document.createElement('span');
    bogLbl.className = 'showroom-label';
    bogLbl.textContent = 'Bog Layout:';
    subRow.append(bogLbl);
    for (const b of SHOWROOM_BOG_STYLES) {
      subRow.append(btn(b.label, {
        active: st.bogStyle === b.id,
        attrs: { 'data-showroom-bog': b.id },
        onclick: () => setBogStyle(engine, b.id),
      }));
    }
  } else if (st.place === 'treehouse') {
    const tLbl = document.createElement('span');
    tLbl.className = 'showroom-label';
    tLbl.textContent = 'Treehouse Layout:';
    subRow.append(tLbl);
    for (const t of SHOWROOM_TREE_LAYOUTS) {
      subRow.append(btn(t.label, {
        active: st.treeLayout === t.id,
        attrs: { 'data-showroom-tree': t.id },
        onclick: () => setTreeLayout(engine, t.id),
      }));
    }
  } else if (st.place === 'apartment') {
    const hint = document.createElement('span');
    hint.className = 'showroom-label';
    hint.textContent = SHOWROOM_TEXT.towerHint;
    subRow.append(hint);
  }

  bar.replaceChildren(headerRow, notice, placeRow, subRow);
}

function exposeHandle() {
  if (!st.active) return;
  globalThis.groddleShowroom = {
    state: () => ({
      active: st.active,
      place: st.place,
      floor: st.floor,
      frameStyle: st.frameStyle,
      bogStyle: st.bogStyle,
      treeLayout: st.treeLayout,
      decorating: st.decorating,
      detail: showroomDetail(st),
    }),
    enter: (spec) => switchPlace(st.engine, spec),
    setBogStyle: (style) => setBogStyle(st.engine, style),
    setFrameStyle: (style) => setFrameStyle(st.engine, style),
    setTreeLayout: (layout) => setTreeLayout(st.engine, layout),
    toggleDecorate: () => toggleDecorate(st.engine),
    resetRoom: () => resetRoom(st.engine),
  };
}

function dismissSandboxAwardScreen() {
  if (typeof document === 'undefined') return;
  const scr = document.getElementById('award-screen');
  if (!scr || !scr.classList?.contains('is-visible')) return;
  const ok = scr.querySelector('.award-next');
  if (ok && scr.dataset?.awardInput === 'ready') ok.click();
}

function bootIfReady(engine) {
  if (!st.active || st.booted || !engine || !engine.started) return;
  st.booted = true;
  st.engine = engine;
  seedShowroomSandbox(engine, { look: st.look });
  exposeHandle();
  renderHud(engine, true);
  switchPlace(engine, {
    place: st.place,
    floor: st.floor,
    frameStyle: st.frameStyle,
    bogStyle: st.bogStyle,
    treeLayout: st.treeLayout,
  });
}

/** Test helper: activate or deactivate Showroom cleanly in unit tests. */
export function _setShowroomTestState(opts = null) {
  if (!opts) {
    st.active = false;
    st.booted = false;
    st.switching = false;
    st.collapsed = false;
    st.place = 'house';
    st.floor = 0;
    st.frameStyle = 'groddle';
    st.bogStyle = 'twin';
    st.treeLayout = 'hanging';
    st.decorating = false;
    st.look = null;
    st.engine = null;
    st.lastRenderKey = '';
    if (st.hud) {
      st.hud.remove();
      st.hud = null;
    }
    if (typeof document !== 'undefined' && document.documentElement?.dataset) {
      delete document.documentElement.dataset.showroom;
    }
    delete globalThis.groddleShowroom;
    return;
  }
  st.active = opts.active !== false;
  st.booted = opts.booted === true;
  st.place = normalizeShowroomPlace(opts.place);
  st.floor = normalizeShowroomFloor(opts.floor);
  st.frameStyle = normalizeShowroomFrameStyle(opts.frameStyle);
  st.bogStyle = normalizeShowroomBogStyle(opts.bogStyle);
  st.treeLayout = normalizeShowroomTreeLayout(opts.treeLayout);
  st.look = opts.look || null;
  if (opts.engine) st.engine = opts.engine;
  if (st.active) exposeHandle();
}

export const housingShowroomFeature = {
  id: SHOWROOM_FEATURE_ID,

  /** #1736: the practice copy's 999,999,999 currants earn no Pennypincher, Moneybags or Lovable Skinflint. */
  currantsBadgesHeld() {
    return st.active || null;
  },

  /**
   * #1737: out of a model by its own door is to the building or block the home stands on, as its door says, where other
   * signs can be looked into. It led to the practice copy's first street.
   */
  homeReturnTo() {
    if (!st.active || !st.look) return null;
    return { tsid: st.look.street, label: st.look.label.replace(/^\d+ /, ''), hubName: '', x: null, y: null };
  },

  /** I733: the For Sale signs' Look inside (quarter-feature, treehouse-feature), or null where there is no model. */
  lookInsideVerb(street, lot) {
    // From a model's own building too (#1737), never from the testers' Showroom or a practice copy of another kind.
    if ((globalThis.groddlePractice === true && !st.look) || !lookInsideHome(street, lot)) return null;
    return { id: 'look_inside', label: LOOK_INSIDE_TEXT.verb, tooltip: LOOK_INSIDE_TEXT.tip, enabled: true, reason: '', durationMs: 0, energy: 0 };
  },

  /** Its question first: the answer's own click is what lets a browser open the tab. */
  lookInside(street, lot, engine) {
    const home = lookInsideHome(street, lot);
    if (!home) return false;
    const go = () => {
      // #1737: already in a model's tab: the next model opens in it.
      if (st.look) {
        globalThis.location?.assign?.(lookInsideHref(home, { online: new URLSearchParams(globalThis.location?.search || '').get('as') === 'online' }));
        return true;
      }
      let tab = null;
      try { tab = globalThis.open?.(lookInsideHref(home, { online: engine?.mode === 'multiplayer' }), '_blank') || null; } catch { tab = null; }
      if (!tab) engine?.toast?.(LOOK_INSIDE_TEXT.blocked, 5200);
      return Boolean(tab);
    };
    if (typeof engine?.scriptedDialogue !== 'function') return go();
    engine.scriptedDialogue({ title: LOOK_INSIDE_TEXT.verb, kicker: home.label, beats: [{ text: (st.look ? LOOK_INSIDE_TEXT.askHere : LOOK_INSIDE_TEXT.ask)(home.label), response: LOOK_INSIDE_TEXT.yes }], cancelable: true, primaryLabel: LOOK_INSIDE_TEXT.yes, cancelLabel: LOOK_INSIDE_TEXT.no, onComplete: go });
    return true;
  },

  init(engine) {
    const parsed = detectParams(engine);
    if (!parsed) {
      st.active = false;
      return;
    }
    st.active = true;
    st.booted = false;
    st.engine = engine;
    st.place = parsed.place;
    st.bogStyle = parsed.bogStyle;
    st.frameStyle = parsed.frameStyle;
    st.floor = parsed.floor;
    st.treeLayout = parsed.treeLayout;
    st.look = parsed.look || null;
    exposeHandle();
    publish(engine);
  },

  /**
   * Registered before treehouse-feature.js in features/index.js:
   * overrides treehouse style (gf02 Hanging vs gf07 Ground) ONLY while Showroom is active.
   */
  treehouseHeld() {
    if (!st.active) return null;
    if (st.look?.treeStyle) return { street: st.look.street, lot: st.look.lot, style: st.look.treeStyle };
    return {
      street: 'GDOONWAYTREE001',
      lot: 1125,
      style: showroomTreeStyleFor(st.treeLayout),
    };
  },

  onStreetEnter(_street, engine) {
    if (!st.active) return;
    st.engine = engine;
    if (!st.booted) {
      bootIfReady(engine);
      return;
    }
    syncFromRoom(engine);
    publish(engine);
    renderHud(engine);
  },

  onSceneEnter(engine) {
    if (!st.active) return;
    st.engine = engine;
    syncFromRoom(engine);
    publish(engine);
    renderHud(engine);
  },

  onTick(_dtMs, _now, engine) {
    if (!st.active) return;
    st.engine = engine;
    if (!st.booted) {
      bootIfReady(engine);
      return;
    }
    dismissSandboxAwardScreen();
    syncFromRoom(engine);
    renderHud(engine);
  },
};
