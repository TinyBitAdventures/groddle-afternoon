/**
 * VERBS (phase 2, Warm paper; the HUD mock's compact verb menu): the view for the menus that
 * list what you can do with a thing. The world's verb menu (#verb-menu: a piggy, a tree, an
 * apple on the ground, furniture, a door) and a pack stack's menu (#pack-popover) both draw
 * their rows with it:
 *
 * - one line per verb: a 1-9 key cap, the verb, and its energy cost (or what it gives, or a
 *   chevron when it opens a second level, a check on a second level's current choice, or a lock
 *   when it can't be done now);
 * - the explanation of the row under the pointer or focus, or why it can't be done, in one
 *   footer line, so the rows stay one line high;
 * - a tail that points at the thing; the menu sits above it and flips below when there is no
 *   room, and steps sideways to keep clear of the avatar (placeVerbMenu);
 * - keys: Up/Down or W/S move, Enter picks, 1-9 pick a row (or a row's own letter: the
 *   Knocker's K), 0 or Backspace go back from a
 *   second level (Feed, Eat more, Drop some, a bag's Sort), Esc closes (game.js);
 * - a verb that takes a thing from the pack (Feed what?) shows the things as pictures in a grid
 *   (makePickTile, the original's target-item menu), walked with the arrows.
 *
 * game.js keeps the verbs, their order and what each does (menuVerbsFor, renderPackPopover):
 * this module only draws rows and moves between them. Rows are buttons with class vm-row;
 * a row that can't be done now has aria-disabled (it still takes focus, so its reason can be
 * read) and its click is stopped here. A row's explanation is data-vm-tip, its reason
 * data-vm-reason; the back row has data-vm-back.
 */
import { htmlToText } from '../html-text.js?v=4835aba1';

const SVG = (body, cls) => `<svg class="${cls}" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
/** The energy bolt beside a cost. */
export const BOLT_ICON = '<svg class="vm-bolt" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path fill="currentColor" d="M7.2.6 1.9 7h3.2l-.9 4.4L9.8 5H6.5z"/></svg>';
export const CHEVRON_ICON = SVG('<path d="m6 4 4 4-4 4"/>', 'vm-chev');
export const LOCK_ICON = SVG('<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>', 'vm-lock');
export const BACK_ICON = SVG('<path d="M10 4 6 8l4 4"/>', 'vm-backicon');
/** A second level's current choice (a bag's sort): it stands in for the lock on that row. */
export const CHECK_ICON = SVG('<path d="m3.5 8.5 3 3 6-7"/>', 'vm-check');

/**
 * #601: the head's picture of the thing the menu is about (`url`, or none). An <img> given a new src
 * keeps showing its old picture until the new one has loaded, so on a slow link the menu opened on a
 * Dullite rock showed the Rube's face (the last thing it was opened on) for a moment. A changed
 * picture waits unseen (data-vm-icon-wait: hidden, its room kept) until it has loaded; one already
 * loaded (the browser's memory) shows at once. A picture that fails to load is hidden, its room
 * given back.
 */
export function setVerbMenuIcon(icon, url) {
  if (!icon) return;
  const next = String(url || '');
  const ds = icon.dataset;
  if (!next) {
    icon.hidden = true;
    icon.onload = null;
    icon.onerror = null;
    delete ds.vmIconFor;
    delete ds.vmIconWait;
    delete ds.vmIconFailed;
    return;
  }
  // CHOOSER1201 (Austin's review 2026-12-01: the Fuelmaker's head kept an empty icon's room): the page
  // keys every picture it is given (js/data-urls.js: src "fuelmaker.webp" reads back
  // "fuelmaker.webp?v=<key>"), so a check against the src read back never matched: the picture loaded
  // but stayed unseen, its room kept, in every head with a picture. The asked URL is kept beside it.
  if (ds.vmIconFor === next) {
    // The same picture again: as it was (shown, still loading, or none: it never loads).
    icon.hidden = Boolean(ds.vmIconFailed);
    return;
  }
  ds.vmIconFor = next;
  delete ds.vmIconFailed;
  ds.vmIconWait = '1';
  icon.hidden = false;
  const mine = () => ds.vmIconFor === next;
  const shown = () => {
    if (mine()) delete ds.vmIconWait;
  };
  icon.onload = shown;
  // A picture that can't load leaves no room (the title and subtitle start at the card's edge).
  icon.onerror = () => {
    if (!mine()) return;
    delete ds.vmIconWait;
    ds.vmIconFailed = '1';
    icon.hidden = true;
  };
  icon.src = next;
  if (icon.complete && icon.naturalWidth > 0) shown();
}

/** The highest number key a row can have. */
export const MAX_KEYED_ROWS = 9;

export function escapeText(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * CHOOSER1201 (Austin's review 2026-12-01: "Community machine · Fuel 100/200" broke before 100/200,
 * which sat alone on a line): a header line as markup that breaks only between phrases. A number
 * keeps the word before it ("Fuel 100/200", "Level 3") and the word after it ("5 Fuel", "1 of 2"),
 * and a " · " stays with the phrase before it, so a narrow card breaks after the dot. Each kept group
 * is a nowrap span (.vm-keep); the words and spaces are the text's own, so textContent is unchanged.
 * A token is a run of non-spaces; a number is a token with a digit in it.
 */
export function phraseMarkup(text) {
  const tokens = String(text ?? '').split(/ +/).filter((t) => t !== '');
  if (!tokens.length) return '';
  const num = (t) => /\d/.test(t);
  const dot = (t) => t === '·' || t === '|';
  // join[i]: token i and token i + 1 stay on one line.
  const join = tokens.slice(0, -1).map((t, i) => {
    const next = tokens[i + 1];
    if (dot(next)) return true;
    if (dot(t)) return false;
    return num(next) || num(t);
  });
  const out = [];
  let group = [tokens[0]];
  const flush = () => {
    const words = group.map(escapeText).join(' ');
    out.push(group.length > 1 ? `<span class="vm-keep">${words}</span>` : words);
  };
  for (let i = 1; i < tokens.length; i += 1) {
    if (join[i - 1]) group.push(tokens[i]);
    else {
      flush();
      group = [tokens[i]];
    }
  }
  flush();
  return out.join(' ');
}

/** A header line (`el`) set to `text` with phraseMarkup's kept phrases (its textContent is `text`, spaces collapsed). */
export function setPhraseText(el, text) {
  if (!el) return;
  const t = String(text ?? '');
  el.innerHTML = /\S \S/.test(t) ? phraseMarkup(t) : escapeText(t.trim());
}

/** Markup in a tooltip or reason (a verb's <b>, a quest link) as the plain words the footer shows. */
export function plainWords(s) {
  return htmlToText(s, { split: ' ', br: ' ', collapse: true });
}

/**
 * A row's explanation as the text its footer keeps: words on one line, or (I1671, a list) a line for each,
 * with a line's <b> kept as **bold** for paintDetail. Everything else is plain words.
 */
export function tipText(tip) {
  if (!Array.isArray(tip)) return plainWords(tip);
  return tip.map((line) => plainWords(String(line ?? '').replace(/<\/?b>/g, '**'))).filter(Boolean).join('\n');
}

/** The footer's words: plain, or lines with their bold (tipText). Drawn the same when shown and when measured. */
function paintDetail(detail, text) {
  const t = String(text ?? '');
  if (!/\n|\*\*/.test(t)) {
    detail.textContent = t;
    return;
  }
  detail.innerHTML = escapeText(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
}

/**
 * #2057 (Femke, a phone 402 px wide): a verb that ends with its count, "Pour: Yellow Crumb Flower Seed (15)",
 * lost the count to the row's ellipsis. A short bracket with a number in it at the end of the words (the
 * count, "(3/16)", "(1,000 currants)") is split off so it always shows and the words before it take the
 * ellipsis. A longer bracket ("Revive (3 of 5 have helped)") stays part of the words. Returns null when
 * there is nothing to split.
 */
export const COUNT_TAIL_MAX = 16;
export function splitCountTail(label) {
  const m = /^(.*\S)\s+(\([^()]*\d[^()]*\))$/.exec(String(label ?? ''));
  if (!m || m[2].length > COUNT_TAIL_MAX) return null;
  return { name: m[1], tail: m[2] };
}

/** A row's words as markup (.vm-label); with a count at the end, the name and the count apart (its textContent is the label). */
export function verbLabelMarkup(label) {
  const split = splitCountTail(label);
  if (!split) return `<span class="vm-label">${escapeText(label)}</span>`;
  return `<span class="vm-label vm-label-split"><span class="vm-label-name">${escapeText(split.name)}</span> <span class="vm-label-tail">${escapeText(split.tail)}</span></span>`;
}

/**
 * A row's inner markup: the key cap, the words and what sits on the right.
 * @param {{ key?: string, label: string, cost?: number, gain?: string, count?: string,
 *   next?: boolean, back?: boolean, disabled?: boolean, current?: boolean, on?: boolean, icon?: string, brokenIcon?: string }} row
 *   (on: a switch, true or false; brokenIcon: the picture of the worn-out tool the row waits on, in the lock's place, I730)
 */
export function verbRowInner(row) {
  const key = row.key ? `<span class="vm-key kcap" aria-hidden="true">${escapeText(row.key)}</span>` : '<span class="vm-key vm-key-none" aria-hidden="true"></span>';
  const back = row.back ? BACK_ICON : '';
  // G1246: a row's picture before its words (a bag's sorts); '' keeps the room so the words line up.
  const pic = typeof row.icon !== 'string' ? '' : row.icon ? `<img class="vm-icon" src="${escapeText(row.icon)}" alt="" />` : '<span class="vm-icon" aria-hidden="true"></span>';
  const label = `${pic}${verbLabelMarkup(row.label)}`;
  let end = '';
  if (typeof row.on === 'boolean') end = `<span class="vm-switch${row.on ? ' is-on' : ''}" aria-hidden="true"></span>`;
  else if (row.current) end = CHECK_ICON;
  else if (row.disabled && row.brokenIcon) end = `<img class="vm-icon vm-broken" src="${escapeText(row.brokenIcon)}" alt="Broken" />`;
  else if (row.disabled) end = LOCK_ICON;
  else if (Number(row.cost) > 0) end = `<span class="vm-cost" aria-label="${Number(row.cost)} energy">${BOLT_ICON}${Number(row.cost)}</span>`;
  else if (row.gain) end = `<span class="vm-cost vm-gain">${escapeText(row.gain)}</span>`;
  else if (row.count) end = `<span class="vm-cost vm-count">${escapeText(row.count)}</span>`;
  else if (row.next) end = CHEVRON_ICON;
  return `${key}${back}${label}${end}`;
}

/** The row's attributes as markup (for menus drawn as one string, like the pack's). */
export function verbRowAttrs({ tip = '', reason = '', disabled = false, back = false, current, on, wait = false } = {}) {
  return [
    // A level of choices (a bag's sorts: `current` true or false on each) is a radio group.
    typeof current === 'boolean' ? `role="menuitemradio" aria-checked="${current}"` : typeof on === 'boolean' ? `role="menuitemcheckbox" aria-checked="${on}"` : 'role="menuitem"',
    disabled ? 'aria-disabled="true"' : '',
    tip ? `data-vm-tip="${escapeText(tipText(tip))}"` : '',
    disabled && reason ? `data-vm-reason="${escapeText(plainWords(reason))}"` : '',
    back ? 'data-vm-back' : '',
    disabled && wait ? 'data-vm-wait' : '',
  ].filter(Boolean).join(' ');
}

/** The key caps for a list of rows: a back row is 0, a row's own key is kept (#1105, G891), the others 1-9 in order (none past 9). */
export function verbRowKeys(rows) {
  let n = 0;
  return rows.map((row) => {
    if (row.back) return '0';
    if (row.key != null) return String(row.key).toUpperCase();
    n += 1;
    return n <= MAX_KEYED_ROWS ? String(n) : '';
  });
}

/** A row button for a DOM-built menu (the world's), with its explanation and reason. */
export function makeVerbRow(doc, row) {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = `vm-row${row.back ? ' vm-back' : ''}${row.className ? ` ${row.className}` : ''}`;
  // A level of choices (`current` true or false on each) is a radio group, as verbRowAttrs says.
  if (typeof row.current === 'boolean') {
    btn.setAttribute('role', 'menuitemradio');
    btn.setAttribute('aria-checked', String(row.current));
  } else if (typeof row.on === 'boolean') {
    btn.setAttribute('role', 'menuitemcheckbox');
    btn.setAttribute('aria-checked', String(row.on));
  } else {
    btn.setAttribute('role', 'menuitem');
  }
  if (row.disabled) btn.setAttribute('aria-disabled', 'true');
  if (row.tip) btn.dataset.vmTip = tipText(row.tip);
  if (row.disabled && row.reason) btn.dataset.vmReason = plainWords(row.reason);
  if (row.back) btn.dataset.vmBack = '';
  // #586: greyed only while the street answers a verb on this thing (verbMenuWaiting).
  if (row.disabled && row.wait) btn.dataset.vmWait = '';
  if (row.letter) btn.dataset.vmLetter = String(row.letter).toLowerCase();
  if (row.key && /^[1-9]$/.test(String(row.key))) {
    btn.dataset.vmKey = String(row.key);
    btn.setAttribute('aria-keyshortcuts', String(row.key));
  }
  btn.innerHTML = verbRowInner(row);
  // The words a screen reader says: the verb, its cost and why it can't be done.
  const said = [row.label];
  if (Number(row.cost) > 0) said.push(`${Number(row.cost)} energy`);
  else if (row.gain) said.push(row.gain);
  else if (row.count) said.push(row.count);
  if (row.disabled && row.reason) said.push(plainWords(row.reason));
  btn.setAttribute('aria-label', said.join(', '));
  return btn;
}

/**
 * The picture level's columns (InteractionMenu.as buildTargetItemCUIs 487-493): up to 7 choices
 * sit in one row; more fill a grid of max(4, floor(sqrt(n)) + 4) columns.
 */
export function pickGridCols(n) {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  if (count > 7) return Math.max(4, Math.floor(Math.sqrt(count)) + 4);
  return Math.max(1, Math.min(7, count));
}

/**
 * #630: the picture grid's columns capped to the room. Glitch's formula (pickGridCols) made a menu
 * as wide as its grid, which a 960 px stage always held; 33 choices in 9 columns is a 492 px card,
 * wider than an upright phone. A card `cardW` px wide in a room `roomW` px wide loses as many
 * columns of `pitch` px (a tile and its gap) as it overflows by; one that fits keeps Glitch's.
 * @param {number} cols the grid's columns (pickGridCols) @param {number} roomW @param {number} cardW @param {number} pitch
 */
export function fitPickGridCols(cols, roomW, cardW, pitch) {
  const c = Math.max(1, Math.floor(Number(cols) || 1));
  if (!(roomW > 0) || !(pitch > 0) || !(cardW > roomW)) return c;
  return Math.max(1, c - Math.ceil((cardW - roomW) / pitch));
}

/**
 * Fit an open picture level (`menu` holding a .vm-picks grid) into `roomW` px: back to Glitch's
 * columns first (so turning a phone sideways gives them back), then fewer when the card overflows.
 * Both skins size the card from --vm-pick-cols; arrow keys read the grid's data-cols. Returns the
 * columns, or 0 when the menu has no picture grid.
 * @param {HTMLElement} menu @param {number} roomW
 */
export function fitPickGrid(menu, roomW) {
  const grid = menu?.querySelector?.('.vm-picks');
  if (!grid) return 0;
  const base = Number(grid.dataset.baseCols) || Number(grid.dataset.cols) || 1;
  grid.dataset.baseCols = String(base);
  const set = (c) => {
    grid.dataset.cols = String(c);
    menu.style.setProperty('--vm-pick-cols', String(c));
    menu.dataset.vmPicks = String(c);
  };
  set(base);
  const card = menu.querySelector('.verb-menu-card') || menu;
  const tile = grid.querySelector('.vm-pick');
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
  const pitch = (tile?.offsetWidth || 50) + gap;
  const cols = fitPickGridCols(base, roomW, Math.max(card.offsetWidth, card.scrollWidth), pitch);
  if (cols !== base) set(cols);
  return cols;
}

/**
 * Where an arrow goes in the picture grid, the client's way (InteractionMenu.as focusLeftChoice,
 * focusRightChoice, focusUpChoice, focusDownChoice 2031-2098): Left and Right wrap inside the row,
 * Up and Down wrap inside the column. `i` is the tile's index among `n` tiles. Returns the new
 * index, or -1 for Up off the top row and Down off the bottom row, where this menu's Back row sits.
 * @param {number} i @param {number} n @param {number} cols @param {'left'|'right'|'up'|'down'} dir
 */
export function pickGridStep(i, n, cols, dir) {
  if (n < 1) return -1;
  const c = Math.max(1, cols);
  const rows = Math.ceil(n / c);
  const col = i % c;
  const row = Math.floor(i / c);
  if (dir === 'left') return col === 0 ? Math.min(n - 1, i + c - 1) : i - 1;
  if (dir === 'right') {
    if (col === c - 1) return Math.max(0, i - (c - 1));
    return i + 1 > n - 1 ? c * (rows - 1) : i + 1;
  }
  if (dir === 'up') return row === 0 ? -1 : i - c;
  if (dir === 'down') {
    if (row === rows - 1) return -1;
    return i + c > n - 1 ? -1 : i + c;
  }
  return i;
}

/**
 * A choice in a verb's picture level (Feed what?, Incubate what?, Deposit what?): the original
 * drew the target items as pictures with no names (InteractionMenu.as 560-578, `label = ''`, an
 * ItemIconView 40 px in a 50 px button), the name and how many you have in the one desc line
 * under them (1891-1916: "Grain (you have 5)"). Here the count also sits on the picture the way
 * the pack draws it (none for one), and the name is the tooltip and what a screen reader says.
 * @param {Document} doc
 * A choice that can't be taken now (`disabled`, a seed out of season) stays in the grid, greyed, its
 * `reason` the footer line (rowDetail) and the click refused by bindVerbMenu.
 * @param {{ key?: string, label: string, have: number, icon: string, verb?: string, food?: string, verbLabel?: string, tip?: string, disabled?: boolean, reason?: string }} pick (tip: the footer line, when not the name and count)
 */
export function makePickTile(doc, pick) {
  const have = Math.max(0, Math.floor(Number(pick.have) || 0));
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = `vm-row vm-pick${have < 2 ? ' is-single' : ''}`;
  btn.setAttribute('role', 'menuitem');
  btn.dataset.vmTip = pick.tip || `${pick.label} (you have ${have})`;
  if (pick.food) btn.dataset.food = pick.food;
  if (pick.verb) btn.dataset.verb = pick.verb;
  btn.title = pick.label;
  btn.setAttribute('aria-label', `${pick.verbLabel ? `${pick.verbLabel} ` : ''}${pick.label}, ${have} in your pack`);
  if (pick.key) btn.setAttribute('aria-keyshortcuts', pick.key);
  if (pick.disabled) {
    btn.classList.add('is-disabled');
    btn.setAttribute('aria-disabled', 'true');
    if (pick.reason) btn.dataset.vmReason = plainWords(pick.reason);
  }
  const key = pick.key ? `<span class="vm-key kcap" aria-hidden="true">${escapeText(pick.key)}</span>` : '';
  const count = have > 1 ? `<span class="count" aria-hidden="true">${have}</span>` : '';
  btn.innerHTML = `${key}<img class="vm-pick-icon" src="${escapeText(pick.icon)}" alt="" draggable="false" />${count}`;
  return btn;
}

/**
 * R71: the reason of the first locked row that asks to be explained at once (`showReason`, a refused
 * Stun attack online), or ''. The pack card shows it as its footer line until a row is pointed at.
 */
export function lockedReasonLine(rows) {
  const row = (rows || []).find((r) => r?.disabled && r.showReason && r.reason);
  return row ? String(row.reason) : '';
}

/** Every row in a menu, in order. */
export function menuRows(el) {
  return el ? [...el.querySelectorAll('.vm-row')].filter((r) => !r.hidden && r.getClientRects?.().length !== 0) : [];
}

/** The words the footer shows for a row: its reason when it can't be done, else its explanation. */
export function rowDetail(row) {
  if (!row) return { text: '', bad: false };
  if (row.getAttribute('aria-disabled') === 'true' && row.dataset.vmReason) return { text: row.dataset.vmReason, bad: true };
  if (row.hasAttribute('data-vm-back')) return { text: row.dataset.vmTip || 'Back', bad: false };
  return { text: row.dataset.vmTip || '', bad: false };
}

function setDetail(el, row) {
  const detail = el.querySelector('.vm-detail');
  if (!detail) return;
  const { text, bad } = row ? rowDetail(row) : { text: el.dataset.vmDefault || '', bad: Boolean(el.dataset.vmDefaultBad) };
  const shown = text || el.dataset.vmDefault || '';
  const lines = /\n|\*\*/.test(shown);
  if (lines ? detail.dataset.vmLines !== shown : detail.textContent !== shown) {
    if (lines) detail.dataset.vmLines = shown;
    else if (detail.dataset) delete detail.dataset.vmLines;
    paintDetail(detail, shown);
    // A capped footer (fitVerbMenuRows) starts each line at its top.
    detail.scrollTop = 0;
  }
  detail.classList.toggle('bad', bad);
  // A locked menu keeps its footer's room even when a row has nothing to say (lockVerbMenuSize).
  // CHOOSER1201: a level with no footer (a How many: its "1 of 2" says it) draws none, never an empty box.
  detail.hidden = Boolean(el.dataset.vmNoDetail) || (!shown && !el.dataset.vmLock);
  for (const r of menuRows(el)) r.classList.toggle('cur', r === row);
}

function shake(el) {
  const detail = el.querySelector('.vm-detail');
  if (!detail || typeof detail.animate !== 'function') return;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  detail.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], { duration: 180 });
}

/**
 * Wire a menu once: the footer follows the row under the pointer or focus, and a row that
 * can't be done now says why instead of acting.
 */
export function bindVerbMenu(el) {
  if (!el || el.dataset.vmBound) return;
  el.dataset.vmBound = '1';
  const rowOf = (t) => t?.closest?.('.vm-row');
  // The pointer's row, when the pointer really moved (a redraw under a still pointer is not a hover,
  // so the keys keep the footer).
  let lastXY = '';
  el.addEventListener('pointermove', (e) => {
    const xy = `${e.clientX},${e.clientY}`;
    if (xy === lastXY) return;
    lastXY = xy;
    const row = rowOf(e.target);
    if (row && el.contains(row) && !row.classList.contains('cur')) setDetail(el, row);
  });
  el.addEventListener('focusin', (e) => {
    const row = rowOf(e.target);
    if (row && el.contains(row)) setDetail(el, row);
  });
  el.addEventListener('pointerleave', () => {
    const focused = rowOf(el.ownerDocument?.activeElement);
    setDetail(el, focused && el.contains(focused) ? focused : null);
  });
  // The tap that opened the menu is not a choice in it (the mobile QA, 2026-11-12): a phone opens the
  // menu on the finger's press, and the click of that same tap then landed on a row under the finger
  // (a Feed picker opened from a pig) or beside the card (the menu closed: "the tap opened nothing").
  // A pointer's click counts only when its press began inside the menu; keys (detail 0) always count.
  // #2051: a finger pressed on the menu keeps it, whatever another finger (the hand holding a tablet) presses meanwhile.
  let pressedInside = false;
  const inside = new Set();
  const doc = el.ownerDocument;
  doc?.addEventListener?.('pointerdown', (e) => {
    if (e.isPrimary) inside.clear();
    if (el.contains(e.target)) {
      inside.add(e.pointerId);
      pressedInside = true;
    } else if (!inside.size) pressedInside = false;
  }, true);
  const lifted = (e) => { inside.delete(e.pointerId); };
  doc?.addEventListener?.('pointerup', lifted, true);
  doc?.addEventListener?.('pointercancel', lifted, true);
  el.addEventListener('click', (e) => {
    if (pressedInside || !e.detail) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  el.addEventListener('click', (e) => {
    const row = rowOf(e.target);
    if (!row || row.getAttribute('aria-disabled') !== 'true') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setDetail(el, row);
    shake(el);
    const CE = el.ownerDocument?.defaultView?.CustomEvent || globalThis.CustomEvent;
    if (CE && typeof row.dispatchEvent === 'function') {
      row.dispatchEvent(new CE('vm-refused', { bubbles: true, detail: { verb: row.dataset?.verb || '', reason: row.dataset?.vmReason || '' } }));
    }
  }, true);
}

/** Point the footer and focus at a row (by index, or the first one that can be done). */
export function focusVerbRow(el, index = null, { focus = true } = {}) {
  const rows = menuRows(el);
  if (!rows.length) {
    setDetail(el, null);
    return null;
  }
  let row = null;
  if (index == null) row = rows.find((r) => r.getAttribute('aria-disabled') !== 'true' && !r.hasAttribute('data-vm-back')) || rows.find((r) => !r.hasAttribute('data-vm-back')) || rows[0];
  else row = rows[(index + rows.length) % rows.length];
  if (focus) row.focus({ preventScroll: true });
  // A capped rows box (fitVerbMenuRows) brings the row into sight; the page itself never scrolls.
  if (row.closest?.('.vm-scroll')) row.scrollIntoView?.({ block: 'nearest' });
  setDetail(el, row);
  return row;
}

/**
 * CHOOSER1201 (Austin's review 2026-12-01: an empty beige box under the Fuelmaker's How many): a
 * level whose own panel says everything (a How many: "1 of 2", OK says the count) has no footer.
 * Before, lockVerbMenuSize kept the footer at the Back row's line while the focus sat in the count
 * field, which has no line: an empty box. `on` false gives the footer back (the verbs, a picture level).
 */
export function setVerbMenuNoDetail(el, on) {
  if (!el?.dataset) return;
  if (on) el.dataset.vmNoDetail = '1';
  else delete el.dataset.vmNoDetail;
}

/** Refresh the footer for whatever row has focus (after a redraw). */
export function syncVerbDetail(el) {
  const doc = el?.ownerDocument;
  const row = doc?.activeElement?.closest?.('.vm-row');
  setDetail(el, row && el.contains(row) ? row : null);
}

/**
 * Give a menu's footer the height of its tallest line, once. The footer
 * follows the row under the pointer, so a card sized to the current line changed size as the
 * pointer moved; it hangs from its bottom edge, so the rows slid under the still pointer and
 * picked another row, another line, back and forth (Austin 2026-10-30). Locked, it never
 * changes height while it is open. Cheap to call again: it re-measures only when the rows change.
 * The card's width is fixed by the skin; the footer wraps inside it.
 * @param {HTMLElement} el the bound menu (bindVerbMenu): its rows, footer and default line
 */
export function lockVerbMenuSize(el) {
  const detail = el?.querySelector?.('.vm-detail');
  if (!detail) return;
  // CHOOSER1201: a level with no footer (setVerbMenuNoDetail) has no height to lock and shows none.
  if (el.dataset.vmNoDetail) {
    detail.style.minHeight = '';
    delete detail.dataset.vmLockH;
    delete el.dataset.vmLock;
    detail.hidden = true;
    return;
  }
  const rows = menuRows(el);
  const lines = [...new Set([el.dataset.vmDefault || '', ...rows.map((r) => rowDetail(r).text)])];
  // No row has a line at all (a lone Say hello): no room is kept, or it is an empty box (Austin 2026-12-23).
  if (!lines.some(Boolean)) {
    detail.style.minHeight = '';
    delete detail.dataset?.vmLockH;
    delete el.dataset.vmLock;
    detail.hidden = true;
    return;
  }
  const key = `${rows.length}|${lines.join('\u0001')}`;
  if (el.dataset.vmLock === key) return;
  const was = { text: detail.textContent, html: detail.innerHTML, hidden: detail.hidden };
  detail.style.minHeight = '';
  // Measured at full height (fitVerbMenuRows may have capped it for the last thing).
  detail.style.maxHeight = '';
  let h = 0;
  for (const text of lines) {
    paintDetail(detail, text);
    detail.hidden = false;
    h = Math.max(h, detail.offsetHeight);
  }
  // Not laid out yet (hidden, or a skin without the footer): measure again next time.
  if (h > 0) {
    detail.style.minHeight = `${Math.ceil(h)}px`;
    if (detail.dataset) detail.dataset.vmLockH = String(Math.ceil(h));
    el.dataset.vmLock = key;
  }
  if (/<br>|<b>/.test(was.html || '')) detail.innerHTML = was.html;
  else detail.textContent = was.text;
  detail.hidden = was.hidden && !lines.some(Boolean);
}

/**
 * A key in an open menu. Returns true when the menu used it (the caller then stops it):
 * ArrowUp/ArrowDown and W/S move, 1-9 pick that row, 0 and Backspace pick the back row.
 * Enter and Space are left to the focused button, except a held key's repeat, which is stopped (#557).
 */
export function verbMenuKey(el, e) {
  if (!el || e.altKey || e.ctrlKey || e.metaKey) return false;
  const rows = menuRows(el);
  if (!rows.length) return false;
  const k = e.key;
  // #557: a held key's repeat never picks a row. Enter held a moment past the keyboard's repeat
  // delay opened a menu and then pressed its lit row (a Refuel at an empty machine); a held digit
  // pressed its row again and again. The caller stops the key, so the focused button's own Enter
  // or Space does nothing either. Moving through the rows on a held arrow still repeats.
  if (e.repeat && (k === 'Enter' || k === ' ' || k === '0' || k === 'Backspace' || /^[1-9]$/.test(k))) return true;
  const doc = el.ownerDocument;
  const at = rows.indexOf(doc?.activeElement?.closest?.('.vm-row'));
  // The picture level: the arrows (and W A S D) walk its grid; Up off the top row and Down off the
  // bottom row land on Back, and from Back they step into the grid again.
  const grid = el.querySelector('.vm-picks');
  const tiles = grid ? rows.filter((r) => r.classList.contains('vm-pick')) : [];
  if (tiles.length && !e.shiftKey) {
    const dir = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' }[k];
    if (dir) {
      const cur = rows[at];
      const ti = tiles.indexOf(cur);
      const cols = Math.max(1, Number(grid.dataset.cols) || pickGridCols(tiles.length));
      let next = null;
      if (ti >= 0) {
        const to = pickGridStep(ti, tiles.length, cols, dir);
        next = to < 0 ? rows.find((r) => r.hasAttribute('data-vm-back')) || null : tiles[to];
      } else if (dir === 'down' || dir === 'right') next = tiles[0];
      else if (dir === 'up' || dir === 'left') next = tiles[tiles.length - 1];
      if (next) focusVerbRow(el, rows.indexOf(next));
      return true;
    }
  }
  if (k === 'ArrowDown' || k === 'ArrowUp' || (!e.shiftKey && (k === 's' || k === 'S' || k === 'w' || k === 'W'))) {
    const down = k === 'ArrowDown' || k === 's' || k === 'S';
    focusVerbRow(el, at < 0 ? (down ? 0 : rows.length - 1) : at + (down ? 1 : -1));
    return true;
  }
  if (k === 'Home' || k === 'End') {
    focusVerbRow(el, k === 'Home' ? 0 : rows.length - 1);
    return true;
  }
  if (k === '0' || k === 'Backspace') {
    const back = rows.find((r) => r.hasAttribute('data-vm-back'));
    if (!back) return k === 'Backspace';
    back.click();
    return true;
  }
  // A row with a letter of its own (keys_in_location: the Knocker's k, sloth_knocker.js 116-118) takes it.
  if (/^[a-z]$/i.test(k) && !e.shiftKey) {
    const row = rows.find((r) => r.dataset.vmLetter === k.toLowerCase());
    if (row && e.repeat) return true;
    if (row) {
      row.focus({ preventScroll: true });
      setDetail(el, row);
      row.click();
      return true;
    }
  }
  if (/^[1-9]$/.test(k) && !e.shiftKey) {
    const keyed = rows.filter((r) => !r.hasAttribute('data-vm-back'));
    // #1105: rows built with makeVerbRow carry their assigned digit key (e.g. Tower Elevator: 1 = ground floor at the bottom).
    const row = keyed.some((r) => r.dataset?.vmKey)
      ? keyed.find((r) => r.dataset?.vmKey === k)
      : keyed[Number(k) - 1];
    if (!row) return true;
    row.focus({ preventScroll: true });
    setDetail(el, row);
    row.click();
    return true;
  }
  return false;
}

/**
 * Where the menu goes (all in the root's px). Above the thing, its tail at the thing's centre;
 * when the thing's top is too high the tail points at the highest part of it that leaves room,
 * and when none does the menu flips below it. It moves sideways to keep clear of `avoid` (the
 * avatar) when the tail can still reach, and stays inside the free width (the insets) and
 * above the floor (the pack).
 * @param {{ anchor: {left:number, top:number, right:number, bottom:number},
 *   size: {w:number, h:number}, room: {w:number, h:number, top?:number, floor?:number, left?:number, right?:number},
 *   avoid?: {left:number, top:number, right:number, bottom:number}|null, gap?: number }} o
 * @returns {{ x: number, y: number, below: boolean, tail: number|null }}
 */
export function placeVerbMenu({ anchor, size, room, avoid = null, gap = 12 }) {
  const w = Math.max(0, size.w);
  const h = Math.max(0, size.h);
  const minX = Math.max(0, room.left ?? 8);
  const maxX = Math.max(minX, room.w - (room.right ?? 8) - w);
  const top = room.top ?? 52;
  const floor = Math.min(room.h, room.floor ?? room.h);
  const cx = (anchor.left + anchor.right) / 2;
  let x = Math.min(maxX, Math.max(minX, cx - w / 2));
  // Above: at the thing's top, or (a tall tree) at the highest part of it that leaves room.
  const needTop = top + h + gap;
  let below = false;
  let y;
  if (anchor.top >= needTop) y = anchor.top - gap - h;
  else if (anchor.bottom >= needTop) y = needTop - gap - h;
  else {
    below = true;
    y = anchor.bottom + gap;
  }
  if (avoid) {
    const hit = (L) => L < avoid.right && L + w > avoid.left && y < avoid.bottom && y + h > avoid.top;
    if (hit(x)) {
      const r = avoid.right + 6;
      const l = avoid.left - 6 - w;
      if (cx - r >= 12 && r <= maxX) x = r;
      else if (cx - l <= w - 12 && l >= minX) x = l;
    }
  }
  // Never under the floor (the pack) or over the top band: then it sits where it fits, tail-less.
  let tail = Math.max(12, Math.min(w - 28, cx - x - 8));
  if (y + h > floor - 4) {
    y = Math.max(top, floor - 4 - h);
    tail = null;
  }
  if (y < top) y = top;
  if (cx < x + 6 || cx > x + w - 6) tail = null;
  return { x: Math.round(x), y: Math.round(y), below, tail: tail == null ? null : Math.round(tail) };
}

/**
 * PURE (ticket 134): where a menu goes when its thing has nothing on screen to hang from (a Piglet in
 * the pack): the middle of the free room, under the top band, tail-less.
 * @param {{ size: {w:number, h:number}, room: {w:number, h:number, top?:number, floor?:number, left?:number, right?:number} }} o
 * @returns {{ x: number, y: number, below: boolean, tail: null }}
 */
export function centerVerbMenu({ size, room }) {
  const w = Math.max(0, size.w);
  const h = Math.max(0, size.h);
  const minX = Math.max(0, room.left ?? 8);
  const maxX = Math.max(minX, room.w - (room.right ?? 8) - w);
  const top = room.top ?? 52;
  const floor = Math.min(room.h, room.floor ?? room.h);
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, (room.w - w) / 2))),
    y: Math.round(Math.max(top, top + (floor - 4 - top - h) / 2)),
    below: true,
    tail: null,
  };
}

/** The least a capped rows box keeps (about three rows), so a menu never shrinks to nothing. */
export const MIN_ROWS_BOX = 96;

/**
 * PURE (ticket 87): the most a menu's rows may take so its card, `card` px tall with rows `rows`
 * px tall, fits in `room` px; null when it fits as it is. The head and the footer keep their size:
 * the rows scroll inside the card instead of the card running off the top of the screen.
 */
export function menuRowsCap({ card, rows, room, min = MIN_ROWS_BOX }) {
  const c = Number(card) || 0;
  const r = Number(rows) || 0;
  const space = Number(room);
  if (!(space > 0) || c <= space || r <= 0) return null;
  return Math.max(Math.min(r, min), Math.floor(r - (c - space)));
}

/** The least a capped footer keeps (about three lines of a description), so its words still read. */
export const MIN_DETAIL_BOX = 64;

/**
 * PURE (#728): the verbs first. A card `card` px tall, with rows `rows` px and a footer (the
 * description or a row's explanation) `detail` px, over `room` px: the footer gives up what the card
 * is over, down to MIN_DETAIL_BOX (it then scrolls), and only then the rows (menuRowsCap's rule).
 * Before, only the rows gave way: a long description kept its whole height and left about three rows
 * (report #728, 1536x702: "I can only see 2 lines of the menu"). Returns { rows, detail }: each a
 * max-height in px, or null when that part keeps its size.
 */
export function menuFitCaps({ card, rows, detail = 0, room, min = MIN_ROWS_BOX, minDetail = MIN_DETAIL_BOX }) {
  const c = Number(card) || 0;
  const d = Math.max(0, Number(detail) || 0);
  const space = Number(room);
  if (!(space > 0) || c <= space) return { rows: null, detail: null };
  const give = Math.max(0, Math.min(Math.ceil(c - space), Math.floor(d - Math.min(d, minDetail))));
  const detailCap = give > 0 ? Math.floor(d - give) : null;
  return { rows: menuRowsCap({ card: c - give, rows, room: space, min }), detail: detailCap };
}

/**
 * PURE: the least a card can take once its footer and rows have given way (menuFitCaps). Over the room
 * even then, the whole card scrolls (capMenuCard).
 */
export function menuLeast({ card, rows, detail = 0, min = MIN_ROWS_BOX, minDetail = MIN_DETAIL_BOX }) {
  const c = Number(card) || 0;
  const r = Math.max(0, Number(rows) || 0);
  const d = Math.max(0, Number(detail) || 0);
  return c - (r - Math.min(r, min)) - (d - Math.min(d, minDetail));
}

/**
 * PURE (a phone held sideways, Austin 2026-12-26): where the foot of a menu goes that stands over what it
 * was opened from, a pack slot's row or the open bag's tray (its top, `hang`). There as long as the card
 * fits under the `ceiling`, shrunk if need be; else as far down as it takes, over the row and the tray,
 * and never under `low`. Over a bag's tray on an 844 x 390 screen 115 px were left, less than any item's
 * menu, and it ran off the top. All in one frame's px, down the screen.
 */
export function hungMenuFloor({ card, least = card, hang, ceiling, low }) {
  if (least <= hang - ceiling) return hang;
  return Math.max(hang, Math.min(low, ceiling + card));
}

/**
 * PURE: the left edge of a menu that had to come down over the tray (hungMenuFloor), so its stack stays in
 * sight: past the tray's right edge, else beside the slot (`anchor`), on its right, then its left; `x`
 * where none has room between `min` and `max`.
 */
export function besideMenuX({ x, w, anchor, tray = null, min, max, gap = 8 }) {
  const ways = [tray && tray.right + gap, anchor.right + gap, anchor.left - gap - w];
  const at = ways.find((v) => Number.isFinite(v) && v >= min && v <= max);
  return at ?? x;
}

/**
 * The last word on a menu's height: a card still taller than its `room` px scrolls as a whole (a count
 * step or a short menu has no rows to give up). Clears an earlier cap when it fits. Returns whether it is capped.
 */
export function capMenuCard(card, room) {
  if (!card?.style) return false;
  card.style.maxHeight = '';
  card.style.overflowY = '';
  const over = Number(room) > 0 && card.offsetHeight > room;
  if (over) {
    card.style.overflowY = 'auto';
    card.style.maxHeight = `${Math.floor(room)}px`;
    // A skin whose max-height leaves the padding out (Classic's): that much less.
    const more = card.offsetHeight - Math.floor(room);
    if (more > 0) card.style.maxHeight = `${Math.max(0, Math.floor(room) - more)}px`;
  }
  card.classList?.toggle('vm-scroll', over);
  return over;
}

/**
 * Fit a menu in `room` px of height (ticket 87: Very Stinky Cheese's menu, many verbs and a long
 * description, ran off the top): its footer (.vm-detail) and then its rows box (`rowsEl`) get a
 * max-height and scroll when the card is too tall (menuFitCaps: the verbs keep their room first,
 * #728), and lose both when it fits again; a card too tall even so scrolls as a whole (capMenuCard).
 * What was scrolled stays where it was across a redraw. Returns the rows' cap, or null.
 * @param {HTMLElement} card the card that is placed
 * @param {HTMLElement|null} rowsEl the rows box inside it
 * @param {number|((size: { card: number, least: number }) => number)} room the height it may take, or
 *   what says so once the card's own height is known (hungMenuFloor)
 */
export function fitVerbMenuRows(card, rowsEl, room) {
  if (!card) return null;
  const detail = card.querySelector?.('.vm-detail') || null;
  const kept = [card, rowsEl, detail].map((el) => [el, Number(el?.scrollTop) || 0]);
  capMenuCard(card, 0);
  if (rowsEl) {
    rowsEl.style.maxHeight = '';
    rowsEl.style.overflowY = '';
  }
  if (detail) {
    // Back to the height lockVerbMenuSize gave it (the tallest line), uncapped.
    detail.style.minHeight = detail.dataset?.vmLockH ? `${detail.dataset.vmLockH}px` : '';
    detail.style.maxHeight = '';
    detail.style.overflowY = '';
  }
  const size = { card: card.offsetHeight, rows: rowsEl?.offsetHeight || 0, detail: detail && !detail.hidden ? detail.offsetHeight : 0 };
  const space = typeof room === 'function' ? room({ card: size.card, least: menuLeast(size) }) : room;
  const caps = menuFitCaps({ ...size, room: space });
  if (detail) {
    if (caps.detail != null) {
      detail.style.minHeight = `${caps.detail}px`;
      detail.style.maxHeight = `${caps.detail}px`;
      detail.style.overflowY = 'auto';
    }
    detail.classList.toggle('vm-scroll', caps.detail != null);
  }
  if (rowsEl) {
    if (caps.rows != null) {
      rowsEl.style.maxHeight = `${caps.rows}px`;
      rowsEl.style.overflowY = 'auto';
    }
    rowsEl.classList.toggle('vm-scroll', caps.rows != null);
  }
  capMenuCard(card, space);
  for (const [el, top] of kept) if (el && top) el.scrollTop = top;
  return caps.rows;
}

/** A row that can't be done (now): its reason in the footer, with a shake. */
export function refuseVerbRow(el, row) {
  if (!el || !row) return;
  row.focus?.({ preventScroll: true });
  setDetail(el, row);
  shake(el);
}

/**
 * ACTPRESS (Austin 2026-11-15, the phone's Act button: "can another press on the action also select
 * the menu item? ... press and drag on action could move the menu selection up/down"): the menu's
 * highlighted row as Act sees it. The row with focus (the keys' own), else the footer's row (.cur),
 * else none.
 */
export function highlightedVerbRow(el) {
  if (!el) return null;
  const rows = menuRows(el);
  const focused = el.ownerDocument?.activeElement?.closest?.('.vm-row');
  if (focused && rows.includes(focused)) return focused;
  return rows.find((r) => r.classList.contains('cur')) || null;
}

/** A row Act can step onto: shown and not locked (a locked row says why only when it is chosen). */
export function usableVerbRow(row) {
  return Boolean(row) && row.getAttribute('aria-disabled') !== 'true' && !row.disabled;
}

/**
 * ACTPRESS: move the highlight `n` usable rows (down for a positive n), skipping locked rows; the
 * footer line is not a row. It stops at either end (a long drag rests on the last row, never wraps).
 * Returns the row it rests on, or null when the menu has no usable row.
 */
export function stepVerbRow(el, n) {
  const rows = menuRows(el);
  const usable = rows.filter(usableVerbRow);
  if (!usable.length) return null;
  const cur = highlightedVerbRow(el);
  const steps = Math.trunc(Number(n) || 0);
  let at = usable.indexOf(cur);
  if (at < 0) {
    // On a locked row (or none): the nearest usable row the drag's way is its first step.
    const from = rows.indexOf(cur);
    const ahead = steps < 0
      ? usable.filter((r) => rows.indexOf(r) < from).pop() || usable[0]
      : usable.find((r) => rows.indexOf(r) > from) || usable[usable.length - 1];
    at = usable.indexOf(ahead) - Math.sign(steps);
  }
  const to = Math.max(0, Math.min(usable.length - 1, at + steps));
  return focusVerbRow(el, rows.indexOf(usable[to]));
}

/**
 * ACTPRESS: choose what the highlight is on, exactly as a click on it: the same click handlers, so a
 * locked row only says why (bindVerbMenu's refusal) and a picture, Back or a count's OK does its own
 * thing. A focused control inside the menu that is not a row (How many's OK) is clicked; with nothing
 * highlighted the first usable row is. Returns what was clicked, or null.
 */
export function chooseVerbRow(el) {
  if (!el) return null;
  const active = el.ownerDocument?.activeElement;
  let pick = active && active !== el && el.contains?.(active) && active.matches?.('button') ? active : null;
  if (!pick) pick = highlightedVerbRow(el) || focusVerbRow(el);
  pick?.click?.();
  return pick || null;
}

/**
 * #586 (a phone, Act pressed quickly on a street tree online): a menu whose rows wait on the street's
 * answer to a verb just done on its thing (greyed with the busy line: js/street-objects.js
 * greyWaitingVerbs, row data-vm-wait). Its rows are not the tree's yet, so its first lit row was the
 * one row the street does not decide (Talk to), and Act's quick second press chose it.
 */
export function verbMenuWaiting(el) {
  return Boolean(el?.querySelector?.('[data-vm-wait]'));
}

/**
 * #586: Act's hands on a verb menu ({ step(n), choose() }, js/touch-controls.js actMenu). A step or a
 * choice made while the menu waits on the street (verbMenuWaiting) is kept, in the order pressed, and
 * done when the menu is drawn again with the answer (settleVerbMenu), as Glitch's menu took no choice
 * until the server had sent its verbs (InteractionMenuController.as startItemstackMenu 709-723:
 * InteractionMenu placehold, then present on itemstackVerbMenuHandler).
 */
export function actVerbMenu(el) {
  const run = (fn) => {
    if (!verbMenuWaiting(el)) return fn();
    (el._vmActs ||= []).push(fn);
    return null;
  };
  return { step: (n) => run(() => stepVerbRow(el, n)), choose: () => run(() => chooseVerbRow(el)), locked: () => verbMenuLocked(el) };
}

/**
 * Snap Frame on a phone (polish1202): what Act would choose (chooseVerbRow) is a locked row, so a
 * press only says why. Returns its reason (or true when it gives none), or '' when Act would do the
 * row (or a menu control such as How many's OK, or a menu still waiting on the street, #586).
 * js/touch-controls.js shows Act locked then, as the row itself shows (muted, with the lock).
 */
export function verbMenuLocked(el) {
  if (!el || verbMenuWaiting(el)) return '';
  const active = el.ownerDocument?.activeElement;
  if (active && active !== el && el.contains?.(active) && active.matches?.('button') && !active.classList?.contains('vm-row')) return '';
  const rows = menuRows(el);
  const lit = highlightedVerbRow(el);
  const row = lit || (rows.some(usableVerbRow) ? null : rows[0]);
  if (!row || usableVerbRow(row)) return '';
  return row.dataset?.vmReason || true;
}

/**
 * #586: the menu drawn again (game.js refreshVerbMenu, which lights its first row that can be done
 * when it stops waiting). Once nothing waits, Act's kept presses run in order, until one closes the
 * menu. Returns how many ran.
 */
export function settleVerbMenu(el) {
  if (!el || el.hidden || verbMenuWaiting(el)) return 0;
  const acts = el._vmActs || [];
  el._vmActs = [];
  let ran = 0;
  for (const fn of acts) {
    if (el.hidden || verbMenuWaiting(el)) break;
    fn();
    ran += 1;
  }
  return ran;
}

/** #586: the menu closed or opened on something else: Act's kept presses go. */
export function dropVerbMenuActs(el) {
  if (el) el._vmActs = [];
}
