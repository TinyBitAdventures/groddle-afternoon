/**
 * EDGE REVIEW (lane edgeview, Austin 2026-12-07: "a solo preview link with dev overlay to quickly go
 * to the next map with player located on the right most side with the social window opened").
 * QA only: loaded by game.js when the page has ?edgereview, never on a player's page.
 *
 *   /play/?edgereview=1[&street=<tsid or 1-based index>][&edgefilter=all|extended|not|vetoed|capped]
 *     [&edgeside=right|left][&timedemo=day|night]
 *
 * js/practice-mode.js makes the page a fresh practice copy (the saved game is untouched) and fills in
 * autostart, fresh, resetgame, questoffer=off, hstip=0, prompt=off and timedemo=day. Each street is
 * entered at its right end (or left), standing on the floor, with the Social drawer open, the camera
 * at rest: the view #1042 saw. The panel (#edge-review) names the street, its index in the review
 * order (by region, then name), and its street-ext status: extended (assets/street-ext/index.json),
 * vetoed or kept at its old edge and why (assets/edge-review.json, tools/street-ext/build.mjs), and
 * how many far layers js/edge-reach-caps.js caps.
 *
 * Keys: ] next street, [ previous (not while typing). Marks (a street that looks wrong, with a note)
 * are kept in the real localStorage under MARKS_KEY (practice-mode passes groddle.edgereview.* through)
 * and copied or downloaded as JSON.
 *
 * QA data on #edge-review: data-state (loading|moving|ready|error), data-tsid, data-index,
 * data-side, data-drawer (open|closed|none), data-time, data-filter, data-count.
 */
import { EDGE_REACH_CAPS } from './edge-reach-caps.js?v=8088107e';
import { platformsScreen } from './street-model.js?v=b305b14d';
import { edgeMirrorGroundY } from './street-render.js?v=89acca3a';

export const MARKS_KEY = 'groddle.edgereview.marks';
export const FILTERS = Object.freeze(['all', 'extended', 'not', 'vetoed', 'capped']);
const FILTER_LABEL = { all: 'All', extended: 'Extended', not: 'Not ext.', vetoed: 'Vetoed', capped: 'Capped' };
/** World px in from the end the avatar stands (game.js clamps a spawn 40 px inside the street). */
export const END_INSET = 40;

/** PURE: a street's edge status from the street-ext data. */
export function edgeStatus(tsid, { extended = {}, review = {}, caps = EDGE_REACH_CAPS } = {}) {
  const capped = Object.keys(caps?.[tsid] || {}).length;
  if (extended[tsid]) return { kind: 'extended', reason: '', capped };
  if (review.vetoed?.[tsid]) return { kind: 'vetoed', reason: String(review.vetoed[tsid]), capped };
  return { kind: 'not', reason: String(review.held?.[tsid] || ''), capped };
}

/** PURE: the status as the panel says it. */
export function statusText(st) {
  const head = st.kind === 'extended' ? 'Extended' : st.kind === 'vetoed' ? 'Vetoed' : 'Not extended';
  const caps = st.capped ? ` · ${st.capped} layer${st.capped === 1 ? '' : 's'} capped` : '';
  const why = st.kind === 'not' && st.reason ? ` (${st.reason})` : '';
  return `${head}${why}${caps}`;
}

/** PURE: whether a street's status is in a filter. */
export function inFilter(st, filter) {
  if (filter === 'extended') return st.kind === 'extended';
  if (filter === 'not') return st.kind !== 'extended';
  if (filter === 'vetoed') return st.kind === 'vetoed';
  if (filter === 'capped') return st.capped > 0;
  return true;
}

/** PURE: every street in review order: by region, then name, then TSID. */
export function reviewOrder(streets = {}) {
  return Object.keys(streets).sort((a, b) => {
    const A = streets[a] || {};
    const B = streets[b] || {};
    return String(A.hubName || '').localeCompare(String(B.hubName || ''))
      || String(A.label || '').localeCompare(String(B.label || ''))
      || (a < b ? -1 : a > b ? 1 : 0);
  });
}

/** PURE: the position in `order` a ?street= names (a TSID, or a 1-based index), or -1. */
export function startIndex(value, order) {
  const v = String(value ?? '').trim();
  if (!v) return -1;
  const at = order.indexOf(v.toUpperCase());
  if (at >= 0) return at;
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    return n >= 1 && n <= order.length ? n - 1 : -1;
  }
  return -1;
}

/** PURE: the next (dir 1) or previous (-1) position from `at` in `order` whose street passes `keep`, wrapping; -1 when none. */
export function stepIndex(order, at, dir, keep = () => true) {
  const n = order.length;
  if (!n) return -1;
  for (let k = 1; k <= n; k++) {
    const i = (((at + dir * k) % n) + n) % n;
    if (keep(order[i])) return i;
  }
  return -1;
}

/** PURE: the marks list as handed back (sorted by review position). */
export function marksJson(marks, order) {
  const list = Object.entries(marks || {}).map(([tsid, m]) => ({ tsid, ...m, index: order.indexOf(tsid) + 1 }));
  list.sort((a, b) => a.index - b.index);
  return `${JSON.stringify({ kind: 'groddle-edge-review-marks', at: new Date().toISOString(), count: list.length, marks: list }, null, 1)}\n`;
}

const CSS = `
#edge-review{position:fixed;left:10px;bottom:10px;z-index:var(--z-dev);width:300px;max-width:calc(100vw - 20px);box-sizing:border-box;
 padding:8px 10px;border-radius:10px;background:var(--surface-tip);color:var(--text-tip);font:var(--fs-sm)/1.35 system-ui,sans-serif;
 box-shadow:var(--shadow-3)}
#edge-review.is-min .er-body{display:none}
#edge-review .er-top{display:flex;gap:6px;align-items:baseline}
#edge-review .er-name{font-weight:700;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#edge-review .er-idx{opacity:.75;white-space:nowrap}
#edge-review .er-meta{opacity:.8;font-size:var(--fs-xs);margin-top:1px;word-break:break-all}
#edge-review .er-status{margin:4px 0 2px;font-weight:600}
#edge-review .er-status[data-kind=extended]{color:var(--c-green-83)}
#edge-review .er-status[data-kind=vetoed]{color:var(--c-red-90)}
#edge-review .er-status[data-kind=not]{color:var(--c-yellow-96)}
#edge-review .er-row{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;align-items:center}
#edge-review button,#edge-review input{font:inherit;color:var(--text);background:var(--surface-raised);border:0;border-radius:6px;padding:2px 7px;cursor:pointer}
#edge-review button[aria-pressed=true]{background:var(--c-green-83)}
#edge-review button.er-marked{background:var(--c-red-90)}
#edge-review input{flex:1;min-width:80px;cursor:text}
#edge-review .er-min{background:transparent;color:var(--text-tip);padding:0 4px}
#edge-review .er-note{opacity:.75;font-size:var(--fs-xs)}
`;

/**
 * Mounts the panel and drives the review. deps: engine (started/player/street/busy), travel(tsid, opts),
 * streetData(tsid), streetIndex() (the street index), drawer() (the Social drawer, or null in Classic),
 * qa (window.groddleQA's full handles: snapshot, cameraFrame, placeAvatar), refreshTime(), params.
 */
export function runEdgeReview({ engine, travel, streetData, streetIndex, drawer = () => null, qa, refreshTime = () => {}, params, doc = document, storage = globalThis.localStorage, fetchImpl = globalThis.fetch }) {
  const ui = mountPanel(doc);
  ui.root.dataset.state = 'loading';
  const state = {
    order: [],
    status: new Map(),
    at: -1,
    filter: FILTERS.includes(params.get('edgefilter')) ? params.get('edgefilter') : 'all',
    side: params.get('edgeside') === 'left' ? 'left' : 'right',
    drawerOpen: params.get('edgedrawer') !== 'closed',
    time: params.get('timedemo') === 'night' ? 'night' : 'day',
    busy: false,
    queued: null,
  };

  const readMarks = () => {
    try { return JSON.parse(storage?.getItem(MARKS_KEY) || '{}') || {}; } catch { return {}; }
  };
  const writeMarks = (m) => {
    try { storage?.setItem(MARKS_KEY, JSON.stringify(m)); } catch { /* blocked */ }
  };

  const keep = (tsid) => inFilter(state.status.get(tsid), state.filter);
  const tsidNow = () => state.order[state.at] || '';

  function syncUrl() {
    const p = new URLSearchParams(location.search);
    if (tsidNow()) p.set('street', tsidNow());
    // practice-mode.js boots a reload at ?street= itself.
    for (const k of ['streetdemo', 'streetx', 'streety']) p.delete(k);
    p.set('edgefilter', state.filter);
    p.set('edgeside', state.side);
    p.set('edgedrawer', state.drawerOpen ? 'open' : 'closed');
    p.set('timedemo', state.time);
    try { history.replaceState(history.state, '', `${location.pathname}?${p}${location.hash}`); } catch { /* keep the old link */ }
  }

  function render() {
    const tsid = tsidNow();
    const meta = streetIndex()?.streets?.[tsid] || {};
    const st = state.status.get(tsid) || { kind: 'not', reason: '', capped: 0 };
    const inSet = state.order.filter(keep);
    const d = drawer();
    ui.name.textContent = meta.label || tsid || '…';
    ui.name.title = ui.name.textContent;
    ui.idx.textContent = state.at >= 0 ? `${state.at + 1} / ${state.order.length}` : '';
    ui.meta.textContent = `${tsid}${meta.hubName ? ` · ${meta.hubName}` : ''}`;
    ui.status.textContent = statusText(st);
    ui.status.dataset.kind = st.kind;
    ui.why.textContent = st.kind === 'vetoed' ? st.reason : '';
    ui.why.hidden = st.kind !== 'vetoed';
    for (const b of ui.filter.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter));
    ui.count.textContent = state.filter === 'all' ? '' : `${inSet.indexOf(tsid) + 1 || '–'} of ${inSet.length}`;
    ui.right.setAttribute('aria-pressed', String(state.side === 'right'));
    ui.left.setAttribute('aria-pressed', String(state.side === 'left'));
    ui.drawer.setAttribute('aria-pressed', String(state.drawerOpen));
    ui.drawer.disabled = !d;
    ui.time.textContent = state.time === 'night' ? 'Night' : 'Day';
    const marks = readMarks();
    const mine = marks[tsid];
    ui.mark.textContent = mine ? 'Unmark' : 'Mark';
    ui.mark.classList.toggle('er-marked', Boolean(mine));
    if (doc.activeElement !== ui.note) ui.note.value = mine?.note || '';
    ui.marks.textContent = `${Object.keys(marks).length} marked`;
    Object.assign(ui.root.dataset, {
      tsid,
      index: String(state.at + 1),
      side: state.side,
      drawer: d ? (d.isOpen() ? 'open' : 'closed') : 'none',
      time: state.time,
      filter: state.filter,
      count: String(state.order.length),
      kind: st.kind,
    });
  }

  function applyDrawer() {
    const d = drawer();
    if (!d) return;
    if (state.drawerOpen && !d.isOpen()) d.open();
    else if (!state.drawerOpen && d.isOpen()) d.close();
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Standing on the floor, the camera at rest, the drawer as asked. */
  async function settle(tsid) {
    const t0 = performance.now();
    let still = 0;
    while (performance.now() - t0 < 8000) {
      await sleep(80);
      const snap = qa?.snapshot?.();
      const f = qa?.cameraFrame?.();
      if (snap?.street?.tsid !== tsid) { still = 0; continue; }
      const ok = snap.player?.onGround && Math.abs(snap.player.vx || 0) < 1 && f?.rest?.x && f?.rest?.y;
      still = ok ? still + 1 : 0;
      if (still >= 3) return true;
    }
    return false;
  }

  async function go(i) {
    if (i < 0 || i >= state.order.length) return;
    if (state.busy) { state.queued = i; return; }
    state.busy = true;
    state.at = i;
    ui.root.dataset.state = 'moving';
    render();
    syncUrl();
    const tsid = tsidNow();
    try {
      const data = await streetData(tsid);
      const W = data.bounds.r - data.bounds.l;
      const H = data.bounds.b - data.bounds.t;
      const x = state.side === 'right' ? W - END_INSET : END_INSET;
      applyDrawer();
      if (engine.street?.tsid === tsid && qa?.snapshot?.()?.street?.tsid === tsid) {
        const gy = edgeMirrorGroundY(platformsScreen(data), state.side, H);
        qa.placeAvatar(x, gy - 20);
      } else {
        await travel(tsid, { spawnX: x, useTransition: false, quiet: true });
      }
      applyDrawer();
      const ok = await settle(tsid);
      ui.root.dataset.state = ok ? 'ready' : 'error';
      if (!ok) ui.err.textContent = 'Did not settle in 8 s';
      else ui.err.textContent = '';
    } catch (e) {
      ui.root.dataset.state = 'error';
      ui.err.textContent = `Could not load: ${e?.message || e}`;
    }
    state.busy = false;
    render();
    if (state.queued !== null) {
      const q = state.queued;
      state.queued = null;
      go(q);
    }
  }

  const move = (dir) => {
    const from = state.queued ?? state.at;
    const i = stepIndex(state.order, from, dir, keep);
    if (i >= 0) go(i);
  };

  // The panel's clicks stay off the game (no click-to-walk), and a clicked button gives the keys back.
  for (const ev of ['pointerdown', 'mousedown', 'click', 'wheel']) ui.root.addEventListener(ev, (e) => e.stopPropagation());
  ui.root.addEventListener('click', (e) => { if (e.target?.closest?.('button')) e.target.closest('button').blur(); }, true);
  ui.next.addEventListener('click', () => move(1));
  ui.prev.addEventListener('click', () => move(-1));
  ui.right.addEventListener('click', () => { state.side = 'right'; go(state.at); });
  ui.left.addEventListener('click', () => { state.side = 'left'; go(state.at); });
  ui.drawer.addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    applyDrawer();
    syncUrl();
    render();
  });
  ui.time.addEventListener('click', () => {
    state.time = state.time === 'night' ? 'day' : 'night';
    syncUrl();
    refreshTime();
    render();
  });
  ui.filter.addEventListener('click', (e) => {
    const f = e.target?.closest?.('button')?.dataset.filter;
    if (!FILTERS.includes(f)) return;
    state.filter = f;
    syncUrl();
    if (!keep(tsidNow())) move(1);
    else render();
  });
  ui.mark.addEventListener('click', () => {
    const tsid = tsidNow();
    if (!tsid) return;
    const marks = readMarks();
    if (marks[tsid]) delete marks[tsid];
    else {
      const st = state.status.get(tsid);
      marks[tsid] = { name: streetIndex()?.streets?.[tsid]?.label || '', note: ui.note.value.trim(), side: state.side, drawer: state.drawerOpen ? 'open' : 'closed', time: state.time, status: statusText(st), at: new Date().toISOString() };
    }
    writeMarks(marks);
    render();
  });
  // A note typed on a marked street updates its mark.
  ui.note.addEventListener('change', () => {
    const marks = readMarks();
    const tsid = tsidNow();
    if (!marks[tsid]) return;
    marks[tsid].note = ui.note.value.trim();
    writeMarks(marks);
    render();
  });
  ui.copy.addEventListener('click', async () => {
    const text = marksJson(readMarks(), state.order);
    try {
      await navigator.clipboard.writeText(text);
      ui.err.textContent = 'Copied the marks';
    } catch {
      ui.err.textContent = 'Copy refused: use Download';
    }
  });
  ui.save.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([marksJson(readMarks(), state.order)], { type: 'application/json' }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = `edge-review-marks-${new Date().toISOString().slice(0, 10)}.json`;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  ui.min.addEventListener('click', () => {
    ui.root.classList.toggle('is-min');
    ui.min.textContent = ui.root.classList.contains('is-min') ? '+' : '–';
  });
  globalThis.addEventListener('keydown', (e) => {
    if (e.key !== ']' && e.key !== '[') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    move(e.key === ']' ? 1 : -1);
  }, true);

  (async () => {
    const getJson = async (url) => {
      try {
        const r = await fetchImpl(url);
        return r.ok ? await r.json() : {};
      } catch {
        return {};
      }
    };
    const [ext, review] = await Promise.all([getJson('assets/street-ext/index.json'), getJson('assets/edge-review.json')]);
    while (!(engine.started && engine.player && engine.street) || engine.busy?.()) await sleep(200);
    const streets = streetIndex()?.streets || {};
    state.order = reviewOrder(streets);
    for (const t of state.order) state.status.set(t, edgeStatus(t, { extended: ext.streets || {}, review }));
    // ?street= (a TSID or 1-based index), else the first street in the filter.
    let i = startIndex(params.get('street'), state.order);
    if (i < 0 || !keep(state.order[i])) i = stepIndex(state.order, i < 0 ? -1 : i, 1, keep);
    go(Math.max(0, i));
  })();

  return { go, move, state };
}

function mountPanel(doc) {
  const style = doc.createElement('style');
  style.textContent = CSS;
  doc.head.append(style);
  const root = doc.createElement('section');
  root.id = 'edge-review';
  root.setAttribute('aria-label', 'Edge review');
  root.innerHTML = `
    <div class="er-top"><span class="er-name"></span><span class="er-idx"></span><button type="button" class="er-min" title="Fold">–</button></div>
    <div class="er-body">
      <div class="er-meta"></div>
      <div class="er-status"></div>
      <div class="er-why er-note" hidden></div>
      <div class="er-row">
        <button type="button" class="er-prev" title="Previous street ([)">◀ Prev</button>
        <button type="button" class="er-next" title="Next street (])">Next ▶</button>
        <span class="er-count er-note"></span>
      </div>
      <div class="er-row er-filter" role="group" aria-label="Which streets to cycle">${FILTERS.map((f) => `<button type="button" data-filter="${f}">${FILTER_LABEL[f]}</button>`).join('')}</div>
      <div class="er-row">
        <button type="button" class="er-left">Left end</button>
        <button type="button" class="er-right">Right end</button>
        <button type="button" class="er-drawer" title="Social drawer">Drawer</button>
        <button type="button" class="er-time" title="Day or night">Day</button>
      </div>
      <div class="er-row">
        <input class="er-input" type="text" placeholder="Note (optional)" aria-label="Note">
        <button type="button" class="er-mark">Mark</button>
      </div>
      <div class="er-row">
        <span class="er-marks er-note"></span>
        <button type="button" class="er-copy">Copy JSON</button>
        <button type="button" class="er-save">Download</button>
      </div>
      <div class="er-err er-note"></div>
    </div>`;
  doc.body.append(root);
  const q = (s) => root.querySelector(s);
  return {
    root,
    name: q('.er-name'),
    idx: q('.er-idx'),
    meta: q('.er-meta'),
    status: q('.er-status'),
    why: q('.er-why'),
    prev: q('.er-prev'),
    next: q('.er-next'),
    filter: q('.er-filter'),
    count: q('.er-count'),
    left: q('.er-left'),
    right: q('.er-right'),
    drawer: q('.er-drawer'),
    time: q('.er-time'),
    note: q('.er-input'),
    mark: q('.er-mark'),
    marks: q('.er-marks'),
    copy: q('.er-copy'),
    save: q('.er-save'),
    err: q('.er-err'),
    min: q('.er-min'),
  };
}
