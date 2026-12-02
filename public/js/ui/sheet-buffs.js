/**
 * #893 (an iPhone upright, 430 x 873, Modern; Austin's call 2026-12-02): with a buff running, the buff
 * chips stood on the × of a full-width upright sheet (Make, Buffs, Quests, a vendor, Skills), so a player
 * could not close Make to get back to their bags. The chips' column beside a sheet (style.css, the 560 px
 * rule, G558) was written for a 320 px side sheet; the phone layout's full sheets (G1194, FULL SHEETS)
 * leave no room beside them, and --inset-l was measured from the sheet before or after it docked.
 *
 * Where an open sheet leaves no room for the column beside it (an upright phone's full sheet; a computer
 * window too narrow for one), the chips stand IN the sheet's header, left of its ×, as many as fit with
 * the title shrinking to an ellipsis, then a "+N" chip; any chip opens Buffs, as the strip's do. The strip
 * itself steps aside meanwhile (html[data-sheet-buffs], style.css). Sideways phones and wider windows keep
 * the column beside the sheet. Ours: Glitch had no phone layout and kept its buffs over the world.
 *
 * The chips are copies of the strip's (game.js renderBuffStrip stays the one place that draws them),
 * redrawn when the strip changes. Root R1: the phone layout pass calls sync() once a frame.
 *
 * QA: canvas data sheetBuffs ("<sheet id>:<chips shown>+<more>", "" when the strip is in its own place).
 */

/** The room a chip column takes beside a sheet (style.css, the 560 px rule: 46 px chips and a gap). */
export const COLUMN_ROOM = 50;
/** The title keeps at least this much of its width (or all of it when shorter) before chips give way to "+N". */
export const TITLE_KEEP = 72;

/**
 * PURE: how many chips fit in `room` px, `chipW` wide and `gap` apart, for `count` buffs of which the
 * strip drew `avail` (it draws six at most). At least one slot always shows: the "+N" chip when even one
 * chip would not fit. Returns { shown, more }: `shown` buff chips, then a "+more" chip when more > 0.
 * @param {{ room: number, chipW: number, gap?: number, count: number, avail?: number }} o
 */
export function fitHeaderChips({ room, chipW, gap = 0, count, avail = count }) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!n) return { shown: 0, more: 0 };
  const have = Math.max(0, Math.min(n, Math.floor(Number(avail) || 0)));
  const w = Math.max(1, Number(chipW) || 1);
  const slots = Math.max(1, Math.floor((Math.max(0, Number(room) || 0) + gap) / (w + gap)));
  if (n <= slots && have === n) return { shown: n, more: 0 };
  const shown = Math.min(have, slots - 1);
  return { shown, more: n - shown };
}

/**
 * PURE: whether a sheet whose right edge is `sheetRight` leaves no chip column inside a root `rootWidth`
 * wide (both in the root's px). An upright phone's full sheet ends at the screen's edge.
 */
export function sheetLeavesNoColumn(sheetRight, rootWidth) {
  return Number.isFinite(sheetRight) && Number.isFinite(rootWidth) && sheetRight > 0 && sheetRight + COLUMN_ROOM > rootWidth;
}

/** The header a sheet's chips stand in and its close (the head's last button), or null. */
export function headOf(sheet) {
  const head = sheet?.querySelector?.('.ui-sheet-head, .social-head');
  if (!head) return null;
  const buttons = [...head.children].filter((c) => c.tagName === 'BUTTON' && c.id !== 'sheet-buffs');
  const close = buttons[buttons.length - 1];
  return close ? { head, close } : null;
}

/**
 * @param {{ doc?: Document, root: HTMLElement, strip?: HTMLElement|null, openBuffs?: () => void,
 *   setData?: (key: string, value: string) => void }} opts
 */
export function mountSheetBuffs({ doc = globalThis.document, root, strip = null, openBuffs = () => {}, setData = () => {} } = {}) {
  const html = doc.documentElement;
  const stripEl = () => strip || doc.getElementById('buff-strip');
  const box = doc.createElement('div');
  box.id = 'sheet-buffs';
  box.className = 'sheet-buffs';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Current effects');
  box.addEventListener('click', (e) => {
    if (e.target?.closest?.('button')) openBuffs();
  });
  let drawn = '';
  let last = '';

  const shown = (el) => Boolean(el && !el.hidden && el.offsetWidth > 0);

  /** The open sheet: the panel shell's side sheet (data-sheet), else an upright full sheet of the phone layout's (Social). */
  function openSheet() {
    const id = root?.dataset?.sheet || '';
    const side = id ? doc.getElementById(id) : null;
    if (shown(side)) return side;
    if ('phoneSheetFull' in (html.dataset || {})) {
      const social = doc.querySelector('#game-root #local-chat-dock.is-open');
      if (shown(social)) return social;
    }
    return null;
  }

  /** Its right edge in the root's px, from offsets (they leave out an opening slide's transform, as panel-shell's do). */
  function rightOf(el) {
    let left = 0;
    for (let n = el; n && n !== root; n = n.offsetParent) left += n.offsetLeft || 0;
    return left + (el.offsetWidth || 0);
  }

  function release() {
    if (box.parentNode) box.remove();
    if ('sheetBuffs' in html.dataset) delete html.dataset.sheetBuffs;
    if (last) setData('sheetBuffs', '');
    last = '';
  }

  /** The strip's chips, copied (only when they changed: the times tick once a second). */
  function draw(chips, count) {
    const sig = `${count}|${chips.map((c) => `${c.className}|${c.title}|${c.getAttribute('aria-label')}|${c.innerHTML}`).join('\n')}`;
    if (sig === drawn) return;
    drawn = sig;
    box.textContent = '';
    for (const c of chips) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = c.className;
      b.title = c.title;
      b.setAttribute('aria-label', c.getAttribute('aria-label') || '');
      b.innerHTML = c.innerHTML;
      // A buff with no clock ("until used or ended") shows its icon only here; its words stay in its label.
      if (!/\d/.test(b.querySelector('span')?.textContent || '')) b.classList.add('sheet-buffs-untimed');
      box.append(b);
    }
    const more = doc.createElement('button');
    more.type = 'button';
    more.className = 'buff-chip sheet-buffs-more';
    more.hidden = true;
    box.append(more);
  }

  function sync() {
    const s = stripEl();
    const count = Math.max(0, Number.parseInt(s?.dataset?.count || '0', 10) || 0);
    const sheet = html.dataset.ui === 'modern' && count && s && !s.hidden ? openSheet() : null;
    const host = sheet ? headOf(sheet) : null;
    if (!host || !sheetLeavesNoColumn(rightOf(sheet), root.clientWidth || root.offsetWidth)) {
      release();
      return;
    }
    const chips = [...s.querySelectorAll(':scope > .buff-chip')];
    draw(chips, count);
    if (box.parentNode !== host.head || box.nextElementSibling !== host.close) host.head.insertBefore(box, host.close);
    if (!('sheetBuffs' in html.dataset)) html.dataset.sheetBuffs = '';
    // Fit: every chip shown first, measured, then the ones past the room hidden behind "+N".
    const kids = [...box.children];
    const moreBtn = kids.pop();
    for (const k of kids) k.hidden = false;
    moreBtn.hidden = true;
    const cs = doc.defaultView?.getComputedStyle?.(host.head);
    const gapOf = (st) => Number.parseFloat(st?.columnGap) || 0;
    const headGap = gapOf(cs);
    const inner = host.head.clientWidth - (Number.parseFloat(cs?.paddingLeft) || 0) - (Number.parseFloat(cs?.paddingRight) || 0);
    const title = host.head.querySelector(':scope > h2, :scope > .feat-title-lockup');
    // Only what shares the ×'s row counts: a vendor's Buy and Sell tabs take a row of their own on a phone.
    const xr = host.close.getBoundingClientRect();
    const onRow = (c) => {
      const r = c.getBoundingClientRect();
      const mid = (r.top + r.bottom) / 2;
      return mid >= xr.top && mid <= xr.bottom;
    };
    let others = 0;
    let items = 0;
    for (const c of host.head.children) {
      if (c === box || c === title || !c.getClientRects().length || !onRow(c)) continue;
      const st = doc.defaultView?.getComputedStyle?.(c);
      others += c.offsetWidth + (Number.parseFloat(st?.marginLeft) || 0) + (Number.parseFloat(st?.marginRight) || 0);
      items += 1;
    }
    const titleW = title ? Math.min(title.scrollWidth, TITLE_KEEP) : 0;
    const bst = doc.defaultView?.getComputedStyle?.(box);
    const boxMargins = (Number.parseFloat(bst?.marginLeft) || 0) + (Number.parseFloat(bst?.marginRight) || 0);
    const room = inner - others - titleW - boxMargins - headGap * (items + (title ? 1 : 0));
    const chipW = kids[0]?.offsetWidth || COLUMN_ROOM - 10;
    const fit = fitHeaderChips({ room, chipW, gap: gapOf(bst), count, avail: kids.length });
    kids.forEach((k, i) => { k.hidden = i >= fit.shown; });
    if (fit.more) {
      moreBtn.hidden = false;
      moreBtn.textContent = `+${fit.more}`;
      moreBtn.setAttribute('aria-label', `${fit.more} more effect${fit.more === 1 ? '' : 's'}, open Buffs`);
      moreBtn.title = 'Buffs';
    }
    const qa = `${sheet.id}:${fit.shown}+${fit.more}`;
    if (qa !== last) setData('sheetBuffs', qa);
    last = qa;
  }

  return { sync, release, element: box };
}
