/**
 * The currants ledger's window (I774, report #1807, Austin 2026-12-24, ours; a Testers' Lab opt-in) and its place
 * in the save. The ledger itself (js/currants-ledger.js) is kept for everyone, Lab or not, so the window has a
 * past to show whoever turns it on.
 *
 *  - query('currantsLedgerRow' / 'currantsLedgerToggle', engine): the row under the vendors that the
 *    currants on the top bar list (js/ui/topbar.js installCurrants), and what it opens; '' and null while it is off.
 *  - query('currantsLedgerFlag', on, engine): the Lab's switch.
 *
 * Online, the days before the ledger began come from the site's own records (GET groddle/v1/currants/history).
 * QA: ?ledger=1 turns it on in solo; canvas data currantsLedger (open / closed).
 */
import {
  CURRANTS_KINDS, CURRANTS_LEDGER_DAYS, LEDGER_TEXT as T, bindCurrants, currantsBalance, currantsByKind, currantsLedgerChoice, currantsLedgerSince,
  currantsLedgerVersion, currantsRows, currantsTotals, historyRows, localDay, restoreCurrantsLedger, saveCurrantsLedger,
  setCurrantsLedgerChoice, syncCurrants,
} from '../currants-ledger.js?v=e2f78e52';
import { itemIcon } from '../inventory.js?v=f2b875a0';
import { itemName } from '../item-names.js?v=02574403';
import { createMinnAccount } from '../minn-account.js?v=a063a25b';
import { testerLabAllowed } from '../tester-lab.js?v=2f584de8';

export const CURRANTS_LEDGER_FEATURE_ID = 'currants-ledger';

const LOOK_MS = 400;
const DAY = 86400000;
const CHEVRON = '<svg class="cled-ch" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2l4 4-4 4"/></svg>';

const STYLE = `
.cled { position: fixed; z-index: var(--z-dialog); left: calc(8px + var(--safe-l, 0px)); top: var(--cled-top, calc(60px + var(--safe-t, 0px))); bottom: calc(12px + var(--safe-b, 0px)); box-sizing: border-box; width: min(420px, calc(100vw - 16px)); max-height: 760px; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius-2xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3); font: 500 var(--fs-md)/1.35 var(--font-ui); }
.cled[hidden], .cled [hidden] { display: none; }
.cled *, .cled *::before { box-sizing: border-box; }
.cled button, .cled input { font: inherit; color: inherit; }
.cled button { cursor: pointer; }
.cled :is(button, input):focus-visible { outline: 3px solid var(--focus); outline-offset: -2px; }
.cled-head { display: flex; align-items: center; gap: 8px; padding: 10px 8px 6px 16px; }
.cled-head img { width: 28px; height: 28px; object-fit: contain; }
.cled-head h2 { margin: 0; font: var(--fw-heavy) var(--fs-xl)/1.2 var(--font-ui); }
.cled-lab { padding: 2px 9px; border-radius: var(--radius-pill); background: var(--accent-soft); font-size: var(--fs-sm); font-weight: 700; }
.cled .cled-x { margin-left: auto; width: 44px; height: 44px; border: 0; border-radius: var(--radius-lg); background: transparent; font-size: var(--fs-4xl); line-height: 1; }
.cled .cled-x:hover, .cled-kind > button:hover, .cled-day:hover { background: var(--surface-hover); }
.cled-seg { display: flex; gap: 2px; margin: 0 16px 10px; padding: 3px; border-radius: var(--radius-pill); background: var(--surface-sunken); }
.cled-seg button { flex: 1; min-height: 36px; padding: 0 4px; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); font-weight: 800; }
.cled-seg button:is([aria-pressed="true"], [aria-selected="true"]) { background: var(--surface-raised); color: var(--text); box-shadow: var(--shadow-1); }
.cled-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 16px 12px; scrollbar-width: thin; }
.cled-net { margin: 2px 0 8px; font-size: var(--fs-lg); font-weight: 700; }
.cled-net b { font-weight: 900; }
.cled-bal { margin: -4px 0 8px; color: var(--text-muted); font-weight: 700; font-variant-numeric: tabular-nums; }
.cled .is-out { color: var(--text-danger); }
.cled .is-in { color: var(--text-moss); }
.cled-days { display: flex; gap: 3px; height: 98px; margin-bottom: 4px; }
.cled-day { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 0; border: 0; border-radius: var(--radius-sm); background: transparent; }
.cled-day[aria-pressed="true"] { background: var(--accent-soft); box-shadow: inset 0 0 0 2px var(--accent); }
.cled-bars { flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: 2px; border-bottom: 1px solid var(--border-strong); }
.cled-bars i { width: min(38%, 14px); border-radius: 3px 3px 0 0; }
.cled-bars i:first-child { background: var(--c-orange-62); }
.cled-bars i:last-child { background: var(--c-green-60); }
.cled-day > span { font-size: var(--fs-xs); line-height: 18px; color: var(--text-muted); font-weight: 700; white-space: nowrap; overflow: hidden; }
.cled-gap { margin: 8px 0; padding: 9px 12px; border-radius: var(--radius-lg); background: var(--surface-parchment); }
.cled-bar { display: flex; gap: 8px; align-items: center; margin: 8px 0; }
.cled-bar .cled-seg { flex: 1; margin: 0; }
.cled .cled-find { width: 116px; min-width: 0; height: 42px; padding: 0 12px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); font-size: var(--fs-lg); }
.cled-kind { border-top: 1px solid var(--border); }
.cled-kind > button { width: 100%; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto 14px; gap: 0 10px; align-items: center; min-height: 52px; padding: 6px 2px; border: 0; background: transparent; text-align: left; }
.cled-kind > button > img { width: 32px; height: 32px; object-fit: contain; grid-row: 1 / 3; }
.cled-kind b, .cled em { font-style: normal; font-weight: 800; font-variant-numeric: tabular-nums; }
.cled-track { grid-column: 2 / 4; height: 5px; border-radius: 3px; background: var(--surface-sunken); overflow: hidden; }
.cled-track i { display: block; height: 100%; background: var(--c-orange-62); }
[data-way="in"] .cled-track i { background: var(--c-green-60); }
.cled-ch { grid-column: 4; grid-row: 1 / 3; color: var(--text-muted); transition: transform .15s; }
.cled-kind > button[aria-expanded="true"] .cled-ch { transform: rotate(90deg); }
.cled ul { margin: 0; padding: 0; list-style: none; }
.cled-kind ul { margin-bottom: 8px; padding-left: 44px; }
.cled li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 10px; padding: 5px 24px 5px 0; }
.cled li + li { border-top: 1px dashed var(--border); }
.cled li span { font-weight: 700; overflow-wrap: anywhere; }
.cled li small { grid-column: 1; font-size: var(--fs-sm); color: var(--text-muted); }
.cled-flat li { grid-template-columns: 32px minmax(0, 1fr) auto; align-items: center; padding-right: 0; }
.cled-flat img { width: 28px; height: 28px; object-fit: contain; grid-row: 1 / 3; }
.cled-flat li small { grid-column: 2; }
.cled-flat li.cled-date { grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; padding: 14px 0 5px; }
.cled-flat li.cled-date:first-child { padding-top: 6px; }
.cled-date + li { border-top: 1px solid var(--border-strong); }
.cled li.cled-date span { font-weight: 900; }
.cled li.cled-date em { color: var(--text-muted); font-weight: 700; }
.cled-none { padding: 14px 0; color: var(--text-muted); }
.cled-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; padding: 6px 10px 6px 16px; border-top: 1px solid var(--border); color: var(--text-muted); font-size: var(--fs-sm); }
.cled-foot button { min-height: 36px; padding: 0 12px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); color: var(--text); font-weight: 800; }
.menu-currants.is-ledger { cursor: pointer; }
.menu-currants.is-ledger:hover { background: var(--surface-hover); }
@media (prefers-reduced-motion: reduce) { .cled-ch { transition: none; } }
`;

let box = null;
let engineRef = null;
let nextLook = 0;
let drawn = -1;
let range = 7;
let day = null;
let tab = 'out';
let q = '';
let opened = new Set();
let extra = [];
let asked = false;
let before = null;
let account = null;

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const isOpen = () => Boolean(box && !box.hidden);

/** Whether this player may turn it on, and has (or solo QA: ?ledger=1). */
export function currantsLedgerOn(engine) {
  if (!engine) return false;
  if (engine.mode !== 'multiplayer' && String(engine.param?.('ledger') || '') === '1') return true;
  return currantsLedgerChoice().on && testerLabAllowed(engine);
}

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'html') node.innerHTML = v;
    else if (typeof v === 'function') node.addEventListener(k, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return node;
}

/* —— Words —— */

const dayDate = (d) => new Date(Date.now() - d * DAY);
function dayName(d) {
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return dayDate(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** What a row was for: "12 Girders", "Quest: ...", or its words. */
export function rowWords(r) {
  if (r.c) return r.n ? `${fmt(r.n)} ${itemName(r.c, r.n)}` : itemName(r.c, 2);
  if (r.l) return r.k === 'travel' && r.n ? `${fmt(r.n)} ${r.n === 1 ? r.l.replace(/s$/, '').toLowerCase() : r.l.toLowerCase()}` : r.l;
  if (r.k === 'quoin') return T.quoins;
  if (r.k === 'away') return T.away;
  return r.k === 'other' ? T.other : T.small;
}

function rowWhen(r, { date = true } = {}) {
  const at = r.k === 'quoin' ? '' : new Date(r.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return [r.p, [date && dayName(r.day), at].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
}

const iconFor = (r) => itemIcon(r.c || CURRANTS_KINDS[r.k][2]);
const title = (r) => CURRANTS_KINDS[r.k][r.a < 0 ? 0 : 1];
const matches = (r) => !q || `${rowWords(r)} ${r.p} ${title(r)}`.toLowerCase().includes(q);

/** The purse at both ends of the days shown, as the words want it; null when the ledger did not see them. */
function balance(from, to, now) {
  const { start, end } = currantsBalance(from, to, now);
  return end === null ? null : { start: start === null ? '' : fmt(start), end: fmt(end), now: to === 0, date: from > to ? dayName(from) : '' };
}

/** In order: each day under its own heading, with what the purse went from and to. */
function dayRows(rows, now) {
  return rows.flatMap((r, i) => {
    const row = el('li', {}, el('img', { src: iconFor(r), alt: '' }), el('span', {}, rowWords(r)),
      el('em', { class: r.a < 0 ? 'is-out' : 'is-in' }, `${r.a < 0 ? '−' : '+'}${fmt(Math.abs(r.a))}`), el('small', {}, rowWhen(r, { date: false })));
    if (i && rows[i - 1].day === r.day) return [row];
    const bal = balance(r.day, r.day, now);
    return [el('li', { class: 'cled-date', 'data-day': r.day }, el('span', {}, dayName(r.day)), bal && el('em', {}, T.dayBalance(bal))), row];
  });
}

/* —— The window —— */

function render(engine) {
  if (!isOpen()) return;
  drawn = currantsLedgerVersion();
  const focus = document.activeElement?.closest?.('.cled') ? document.activeElement.dataset?.cl : null;
  const now = Date.now();
  const all = currantsRows(now, extra);
  const inRange = all.filter((r) => (day === null ? r.day < range : r.day === day));
  const sums = currantsTotals(inRange);
  const sinceDay = localDay(now) - localDay(currantsLedgerSince() || now);
  const partial = (day === null ? range - 1 : day) > sinceDay;
  const span = day !== null ? dayName(day) : range === 1 ? 'Today' : `In ${range} days`;

  box.querySelector('[data-part="range"]').replaceChildren(...T.ranges.map(([n, words]) => el('button', {
    type: 'button', 'data-cl': `r${n}`, 'aria-pressed': String(range === n && day === null), click: () => { range = n; day = null; render(engine); },
  }, words)));
  const net = sums.net;
  box.querySelector('.cled-net').replaceChildren(`${span} you spent `, el('b', { class: 'is-out' }, fmt(sums.out)), ' and earned ', el('b', { class: 'is-in' }, fmt(sums.in)),
    ...(partial ? [', that the game wrote down.'] : net === 0 ? ['.'] : [', so you are ', el('b', {}, `${net < 0 ? 'down' : 'up'} ${fmt(Math.abs(net))}`), '.']));

  const bal = day === null ? balance(range - 1, 0, now) : balance(day, day, now);
  const line = box.querySelector('.cled-bal');
  line.hidden = !bal;
  line.textContent = bal ? T.balance(bal) : '';

  const n = Math.max(range, 7);
  const per = Array.from({ length: n }, (_, i) => n - 1 - i).map((d) => ({ d, ...currantsTotals(all.filter((r) => r.day === d)) }));
  const most = Math.max(1, ...per.flatMap((p) => [p.out, p.in]));
  const tall = (v) => `height:${v ? Math.max(3, Math.round((v / most) * 74)) : 0}px`;
  box.querySelector('.cled-days').replaceChildren(...per.map((p) => el('button', {
    type: 'button', class: 'cled-day', 'data-cl': `d${p.d}`, 'aria-pressed': String(day === p.d), title: T.day(dayName(p.d), fmt(p.out), fmt(p.in)), 'aria-label': T.day(dayName(p.d), fmt(p.out), fmt(p.in)),
    click: () => { day = day === p.d ? null : p.d; render(engine); },
  }, el('div', { class: 'cled-bars' }, el('i', { style: tall(p.out) }), el('i', { style: tall(p.in) })),
  el('span', {}, n > 7 ? String(dayDate(p.d).getDate()) : p.d === 0 ? 'Today' : dayDate(p.d).toLocaleDateString('en-US', { weekday: 'short' })))));

  const gap = box.querySelector('.cled-gap');
  gap.hidden = !partial;
  gap.textContent = partial ? T.gap(dayDate(sinceDay).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })) : '';
  box.querySelector('[data-part="tabs"]').replaceChildren(...Object.entries(T.tabs).map(([k, words]) => el('button', {
    type: 'button', role: 'tab', 'data-cl': `t${k}`, 'aria-selected': String(tab === k), click: () => { tab = k; render(engine); },
  }, words)));

  const list = box.querySelector('[data-part="list"]');
  const rows = inRange.filter(matches);
  list.dataset.way = tab;
  if (tab === 'all') {
    list.replaceChildren(rows.length ? el('ul', { class: 'cled-flat' }, dayRows(rows, now)) : nothing());
  } else {
    const kinds = currantsByKind(rows, tab);
    const top = Math.max(1, ...kinds.map((k) => k.sum));
    list.replaceChildren(...(kinds.length ? kinds.map((k) => {
      const on = Boolean(q) || opened.has(k.k);
      return el('div', { class: 'cled-kind' }, el('button', {
        type: 'button', 'data-cl': `k${k.k}`, 'aria-expanded': String(on), click: () => { if (!opened.delete(k.k)) opened.add(k.k); render(engine); },
      }, el('img', { src: itemIcon(k.icon), alt: '' }), el('b', {}, k.title), el('em', {}, fmt(k.sum)), el('span', { class: 'cled-track' }, el('i', { style: `width:${(k.sum / top) * 100}%` })), el('i', { html: CHEVRON, style: 'display:contents' })),
      on ? el('ul', {}, k.rows.map((r) => el('li', {}, el('span', {}, rowWords(r)), el('em', {}, fmt(Math.abs(r.a))), el('small', {}, rowWhen(r))))) : null);
    }) : [nothing()]));
  }
  if (focus) [...box.querySelectorAll('[data-cl]')].find((b) => b.dataset.cl === focus)?.focus({ preventScroll: true });
}

const nothing = () => el('p', { class: 'cled-none' }, q ? T.noMatch(q) : T.none);

function build(engine) {
  box = el('section', { class: 'cled', id: 'currants-ledger', role: 'dialog', 'aria-labelledby': 'cled-title', hidden: true },
    el('header', { class: 'cled-head' }, el('img', { src: itemIcon('pile_of_currants'), alt: '' }), el('h2', { id: 'cled-title' }, T.title), el('span', { class: 'cled-lab' }, T.lab),
      el('button', { type: 'button', class: 'cled-x', 'data-cl': 'x', 'aria-label': T.close, click: () => close(engine) }, '×')),
    el('div', { class: 'cled-seg', role: 'group', 'aria-label': T.range, 'data-part': 'range' }),
    el('div', { class: 'cled-body' },
      el('p', { class: 'cled-net', 'aria-live': 'polite' }),
      el('p', { class: 'cled-bal', 'aria-live': 'polite', hidden: true }),
      el('div', { class: 'cled-days' }),
      el('p', { class: 'cled-gap', hidden: true }),
      el('div', { class: 'cled-bar' }, el('div', { class: 'cled-seg', role: 'tablist', 'data-part': 'tabs' }),
        el('input', { class: 'cled-find', type: 'search', placeholder: T.find, 'aria-label': T.findLabel, input: (e) => { q = e.target.value.trim().toLowerCase(); render(engine); } })),
      el('div', { 'data-part': 'list' })),
    el('footer', { class: 'cled-foot' }, el('span', {}, T.foot), el('button', { type: 'button', click: () => {
      close(engine);
      document.querySelector('header.top-bar .meta-stat.currants')?.dispatchEvent(new CustomEvent('find-vendor'));
    } }, T.vendor)));
  box.addEventListener('keydown', (e) => {
    // Typing in Find, and Enter or Space on a button, are the window's; the walking keys still walk.
    if (e.target.closest('input') || e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') e.stopPropagation();
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.preventDefault();
    close(engine);
  });
  document.body.append(box);
}

/** The site's record of the days before this ledger began, once a page (online only; a failure asks again next time). */
async function loadHistory(engine) {
  const since = currantsLedgerSince();
  if (asked || engine.mode !== 'multiplayer' || !since || localDay(Date.now()) - localDay(since) >= CURRANTS_LEDGER_DAYS) return;
  asked = true;
  try {
    account ||= engine.account || createMinnAccount({ baseUri: document.baseURI, nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' });
    const answer = await account.currantsHistory();
    extra = historyRows(answer?.rows, since);
    render(engine);
  } catch {
    asked = false;
  }
}

function open(engine) {
  if (!box) build(engine);
  syncCurrants();
  before = document.activeElement;
  const bar = document.querySelector('header.top-bar')?.getBoundingClientRect();
  box.style.setProperty('--cled-top', `${Math.round((bar?.bottom || 52) + 8)}px`);
  box.hidden = false;
  engine.setData?.('currantsLedger', 'open');
  render(engine);
  box.querySelector('.cled-x').focus({ preventScroll: true });
  loadHistory(engine);
}

function close(engine) {
  if (!isOpen()) return;
  box.hidden = true;
  engine.setData?.('currantsLedger', 'closed');
  if (before?.isConnected && before !== document.body) before.focus?.({ preventScroll: true });
  before = null;
}

function toggle(engine) {
  if (isOpen()) close(engine);
  else open(engine);
}

/** The Menu's Currants line on a phone opens it while it is on. */
function dress(engine, on) {
  const line = document.getElementById('menu-currants');
  if (!line || line.classList.contains('is-ledger') === on) return;
  line.classList.toggle('is-ledger', on);
  line.setAttribute('role', on ? 'button' : 'status');
  if (on) line.tabIndex = 0; else line.removeAttribute('tabindex');
  if (line.dataset.ledger) return;
  line.dataset.ledger = '1';
  const go = (e) => {
    if (!currantsLedgerOn(engineRef)) return;
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('more-btn')?.click();
    open(engineRef);
  };
  line.addEventListener('click', go);
  line.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') go(e); });
}

export const currantsLedgerFeature = {
  id: CURRANTS_LEDGER_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    bindCurrants(engine.pc);
    if (typeof document === 'undefined' || document.getElementById('currants-ledger-css')) return;
    document.head?.append(el('style', { id: 'currants-ledger-css', html: STYLE }));
  },

  onTick(_dt, _now, engine) {
    const now = Date.now();
    if (now < nextLook || !engine.started) return;
    nextLook = now + LOOK_MS;
    syncCurrants(now);
    if (typeof document === 'undefined') return;
    const on = currantsLedgerOn(engine);
    dress(engine, on);
    if (!on) close(engine);
    else if (isOpen() && drawn !== currantsLedgerVersion()) render(engine);
  },

  /** The words of the row under the vendors (js/ui/topbar.js installCurrants), '' while it is off. */
  currantsLedgerRow(engine) {
    return currantsLedgerOn(engine) ? T.row : '';
  },

  currantsLedgerClose(engine) {
    if (isOpen()) close(engine);
    return null;
  },

  currantsLedgerToggle(engine) {
    if (!currantsLedgerOn(engine)) return null;
    toggle(engine);
    return true;
  },

  currantsLedgerFlag(on, engine) {
    setCurrantsLedgerChoice(on);
    engine.save?.();
    return currantsLedgerChoice().on;
  },

  save() {
    return saveCurrantsLedger();
  },

  restore(saved) {
    restoreCurrantsLedger(saved);
    extra = [];
    asked = false;
  },
};
