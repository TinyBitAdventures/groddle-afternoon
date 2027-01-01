/**
 * I1316 (Austin 2026-12-31): "Quoins today", the small panel under the top bar's quoin count (js/ui/topbar.js
 * installQuoins): how many are collected and left, a row for each kind with its number and what it came to, the
 * multiplier, the total, and Quoin Focus for a player with its card. The words and the drawing; the counts are
 * js/quoins.js (dailyByType, dailyAmounts). Ours: Glitch's clock window showed only the day's total (DateTimeDialog.as 240).
 */
import { QUOIN_SHEET, QUOIN_TYPES } from '../quoins.js?v=73c94511';
import { kindLabel, QUOIN_FOCUS_TEXT } from '../quoin-focus.js?v=bbaa46fd';

/** An art URL with its content key (js/data-urls.js), as element.style takes it. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

export const QUOIN_PANEL_TEXT = Object.freeze({
  title: 'Quoins today',
  none: 'None yet today.',
  multiplier: 'Quoin multiplier',
  /** #2339 (Austin 2027-01-01): for a player without the card (imagination-remake-cards.js quoin_focus, level 10). */
  focusLocked: 'Get Quoin Focus at level 10 to choose which kinds you collect.',
  limit: 'That is all for today. More after the new day.',
});

/** The kinds a day's quoins are counted as, in the panel's order. A mystery quoin counts as the kind it paid; Qurazy is not in the day's count. */
export const PANEL_KINDS = Object.freeze(['xp', 'currants', 'mood', 'energy', 'favor', 'time']);

const UNIT = Object.freeze({ xp: 'iMG', currants: 'currants', mood: 'mood', energy: 'energy', favor: 'favor' });
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

/** What a kind came to today: "+5,110 iMG", "18 min of study"; '' while it is not known (collected before the game kept it). */
export function amountWords(kind, amount) {
  if (amount == null) return '';
  if (kind !== 'time') return `+${fmt(amount)} ${UNIT[kind]}`;
  return amount >= 60 ? `${fmt(Math.floor(amount / 60))} min of study` : `${fmt(amount)} sec of study`;
}

/** PURE: what the panel shows of a quoin state (js/quoins.js). */
export function quoinPanelView(state) {
  const limit = Math.max(1, Number(state?.dailyLimit) || 0);
  const got = Math.max(0, Number(state?.collectedToday) || 0);
  const left = Math.max(0, limit - got);
  const multiplier = Math.round((Number(state?.multiplier) || 1) * 10) / 10;
  const rows = PANEL_KINDS.filter((kind) => state?.dailyByType?.[kind] > 0).map((kind) => ({
    kind, name: kindLabel(kind), count: fmt(state.dailyByType[kind]), came: amountWords(kind, state.dailyAmounts?.[kind]),
  }));
  return {
    got: `${fmt(got)} of ${fmt(limit)} collected`, left: `${fmt(left)} left`, share: Math.min(1, got / limit), rows,
    note: left === 0 ? QUOIN_PANEL_TEXT.limit : rows.length ? '' : got ? '' : QUOIN_PANEL_TEXT.none,
    multiplier: `×${multiplier}`, total: `${fmt(state?.totalCollected)} collected in all`,
  };
}

/** Draws the view into `pop`. `focus`: whether the player has the Quoin Focus card. Returns whether anything changed. */
export function drawQuoinPanel(doc, pop, view, { focus = false } = {}) {
  const key = JSON.stringify([view, focus]);
  if (pop.dataset.key === key) return false;
  pop.dataset.key = key;
  const el = (tag, cls, text = '', kids = []) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    node.append(...kids);
    return node;
  };
  const fill = el('i');
  fill.style.width = `${(view.share * 100).toFixed(1)}%`;
  const bar = el('span', 'qp-bar', '', [fill]);
  bar.setAttribute('aria-hidden', 'true');
  const list = el('ul', 'qp-list', '', view.rows.map((r) => {
    const coin = el('span', 'qp-coin');
    coin.setAttribute('aria-hidden', 'true');
    coin.style.backgroundImage = `url("${keyedArt(QUOIN_SHEET.url)}")`;
    coin.style.backgroundSize = `${QUOIN_SHEET.frameWidth * QUOIN_SHEET.columns}px ${QUOIN_SHEET.frameHeight * QUOIN_SHEET.rows}px`;
    coin.style.backgroundPosition = `0 -${QUOIN_TYPES[r.kind].row * QUOIN_SHEET.frameHeight}px`;
    coin.style.width = `${QUOIN_SHEET.frameWidth}px`;
    coin.style.height = `${QUOIN_SHEET.frameHeight}px`;
    const li = el('li', 'qp-row', '', [coin, el('span', 'qp-name', r.name), el('b', 'qp-count', r.count), el('span', 'qp-came', r.came)]);
    li.dataset.quoinKind = r.kind;
    return li;
  }));
  const foot = el('div', 'qp-line', '', [el('span', 'qp-total', view.total)]);
  // A redraw keeps the keys on Quoin Focus.
  const had = pop.contains(doc.activeElement) && doc.activeElement !== pop;
  let btn = null;
  if (focus) {
    btn = el('button', 'qp-focus', QUOIN_FOCUS_TEXT.title);
    btn.type = 'button';
    btn.title = QUOIN_FOCUS_TEXT.tip;
    btn.dataset.quoinPanelFocus = '';
    foot.append(btn);
  }
  pop.replaceChildren(
    el('h3', 'hud-pop-title', QUOIN_PANEL_TEXT.title),
    el('div', 'qp-line qp-got', '', [el('span', '', view.got), el('span', 'qp-left', view.left)]),
    bar,
    ...(view.note ? [el('p', 'qp-note', view.note)] : []),
    ...(view.rows.length ? [list] : []),
    el('div', 'qp-line qp-mult', '', [el('span', '', QUOIN_PANEL_TEXT.multiplier), el('b', '', view.multiplier)]),
    foot,
    ...(focus ? [] : [el('p', 'qp-note qp-locked', QUOIN_PANEL_TEXT.focusLocked)]),
  );
  if (had) btn?.focus();
  return true;
}
