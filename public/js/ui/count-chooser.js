/**
 * MPANELS (phase 2, Warm paper): the How many chooser's shared parts. Feed (and Incubate, Deposit:
 * #feed-picker-qty), Eat more and Drop (the pack's second levels, #pack-popover) and Buy and Sell at a
 * vendor (#vendor-detail) each ask for a count where they were asked from; game.js keeps what each
 * does with it. They share:
 *
 * - the step row: − [a number field] + Max, and the OK button that says the count ("Feed 3");
 * - the keys: the arrows and - / + step by one, Page Up / Page Down by ten, Home and End go to one and
 *   to the most; digits type into the field; Enter is OK, Esc goes back (countKeyValue);
 * - the modern look: a compact popover in the verb menu's paper (style.css .count-pop).
 *
 * A stack's Pick up (the street's verb menu, Decoration Mode) asks with createCountChooser, the same
 * parts with the count kept here.
 *
 * #832: every How many starts where its kind says (countStart, COUNT_STARTS) and offers Just One
 * (justOneMarkup), a one-press do-it-with-one beside OK, as Glitch's count menu did.
 */

/**
 * #832: where every How many starts, in one place (root R5: the start was worked out at each chooser,
 * so eight verbs opened on the whole stack, others on one and the Rook offer on half, with no rule).
 * Each chooser names its kind here and asks countStart; none picks its own start. The starts are the
 * ones each verb had (Austin 2026-11-30: keep them), Glitch's All first where they were All (#806,
 * InteractionMenuController.as getCountChoices 1757-1761: All first unless default_to_one).
 * - all: Feed a Piggy or a Batterfly, Deposit into the Piggy Feeder, Distill (the feed picker), a
 *   stack's Pick up (street and home), Take out of a storage window, Storage Remove and Deposit, an
 *   Auction House sale, Disperse on elements (report #1886; its row names the kind: verb.count.kind);
 * - one: a food too plain to fill a Piggy (feedSnack, js/animals.js piggySnackFood), Drop, Eat more,
 *   the pack's other count verbs, a machine's Refuel, Give, the Butler's Give,
 *   the Tower's Add, a vendor's Buy and Sell, a storage shop's Buy;
 * - half: a Rook offering at a primed shrine (InteractionMenuController.as 1338-1343);
 * - stack: a pack stack dropped on a display box (I1415): the dragged stack's own size, of all you carry.
 *   Glitch opened it on half of what you carried, with All beside it.
 */
export const COUNT_STARTS = Object.freeze({
  feed: 'all',
  feedSnack: 'one',
  pickup: 'all',
  takeOut: 'all',
  storageRemove: 'all',
  storageDeposit: 'all',
  auctionSell: 'all',
  drop: 'one',
  eat: 'one',
  packVerb: 'one',
  disperse: 'all',
  refuel: 'one',
  give: 'one',
  butlerGive: 'one',
  towerAdd: 'one',
  vendor: 'one',
  storeBuy: 'one',
  rookOffer: 'half',
  storageDrop: 'stack',
});

/** PURE (#832): the count a How many of `kind` opens on, one to `max`; `stack` is the stack asked about. An unknown kind throws. */
export function countStart(kind, max = 1, stack = 1) {
  const rule = COUNT_STARTS[kind];
  if (!rule) throw new Error(`countStart: no How many rule for "${kind}"`);
  const hi = Math.max(1, Math.floor(Number(max)) || 1);
  if (rule === 'all') return hi;
  if (rule === 'stack') return Math.max(1, Math.min(hi, Math.floor(Number(stack)) || 1));
  if (rule === 'half') return Math.max(1, Math.min(hi, Math.round(hi / 2)));
  return 1;
}

/**
 * #832: Glitch's "Just One" (InteractionMenu.as 686, beside All: getCountChoices 1757-1761): one press
 * does the verb with one. Every How many offers it when the count can be more than one. `key` shows
 * its key (J) where the chooser shows key hints; the key works in every count field (bindCountField's
 * `one`). Classic draws it as the client's two-line count button ("Just" over "One").
 */
export const JUST_ONE_KEY = 'J';

export function justOneMarkup({ max, attr = '', key = false, cls = '' }) {
  if (!(Math.floor(Number(max)) > 1)) return '';
  return `<button type="button" class="count-pop-one${cls ? ` ${cls}` : ''}" ${attr} data-count-one aria-keyshortcuts="${JUST_ONE_KEY}"><span class="count-pop-one-small">Just</span> <span class="count-pop-one-large">One</span>${key ? ` <span class="kcap mp-modern-only" aria-hidden="true">${JUST_ONE_KEY}</span>` : ''}</button>`;
}

/**
 * justOneMarkup as an element (null for a count of one), for a window drawn with createElement. `attr`
 * is the site's data attribute's name.
 */
export function justOneButton(doc, { max, attr = '', key = false, cls = '' }) {
  if (!(Math.floor(Number(max)) > 1)) return null;
  const b = doc.createElement('button');
  b.setAttribute('type', 'button');
  b.setAttribute('class', `count-pop-one${cls ? ` ${cls}` : ''}`);
  if (attr) b.setAttribute(attr, '');
  b.setAttribute('data-count-one', '');
  b.setAttribute('aria-keyshortcuts', JUST_ONE_KEY);
  const part = (c, text) => {
    const s = doc.createElement('span');
    s.setAttribute('class', c);
    s.textContent = text;
    return s;
  };
  b.append(part('count-pop-one-small', 'Just'), ' ', part('count-pop-one-large', 'One'));
  if (key) {
    const k = part('kcap mp-modern-only', JUST_ONE_KEY);
    k.setAttribute('aria-hidden', 'true');
    b.append(' ', k);
  }
  return b;
}

/** PURE: is this key press Just One's key (J, no Ctrl, Alt or Meta, not held)? */
export function isJustOneKey(e) {
  return Boolean(e && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && String(e.key || '').toUpperCase() === JUST_ONE_KEY);
}

/** The keys that step a count, and by how much. */
export const COUNT_KEYS = Object.freeze({
  ArrowLeft: -1,
  ArrowDown: -1,
  '-': -1,
  ArrowRight: 1,
  ArrowUp: 1,
  '+': 1,
  '=': 1,
  PageDown: -10,
  PageUp: 10,
});

/**
 * PURE: the count a key gives (one to `max`), or null when the key is not a count key.
 * @param {string} key KeyboardEvent.key
 */
export function countKeyValue(key, value, max, min = 1) {
  const hi = Math.max(min, Math.floor(Number(max)) || min);
  const clamp = (n) => Math.max(min, Math.min(hi, Math.floor(Number(n)) || min));
  if (key === 'Home') return min;
  if (key === 'End') return hi;
  const step = COUNT_KEYS[key];
  return step ? clamp((Math.floor(Number(value)) || min) + step) : null;
}

/** PURE: a typed count, cut to one to `max` (an empty or broken field is one). */
export function countFromField(text, max, min = 1) {
  const n = Math.floor(Number(String(text ?? '').trim()));
  const hi = Math.max(min, Math.floor(Number(max)) || min);
  return Number.isFinite(n) ? Math.max(min, Math.min(hi, n)) : min;
}

/** A finger's first press: the OK button takes the focus, so the phone's keyboard stays down until the field is pressed. */
function coarsePointer() {
  return Boolean(globalThis.matchMedia?.('(pointer: coarse)')?.matches);
}

/**
 * #666: a How many opens as Glitch's did, the field focused with its number selected, so the first digit
 * typed replaces it (InteractionMenu.as 1752-1753, QuantityPickerSpecial.as 234). Every count field opens
 * this way. On a phone the OK button (`ok`) takes the focus instead, so the keyboard stays down until the
 * field is pressed. Returns what took the focus.
 */
export function openCountField(input, ok = null) {
  // COUNTUI: a count of one shows no step row (countStepMarkup), so OK takes the focus (Enter does it).
  const target = coarsePointer() || !input || input.closest?.('[hidden], [data-count-single]') ? ok : input;
  if (!target?.focus) return null;
  target.focus({ preventScroll: true });
  if (target === input) input.select?.();
  return target;
}

/** #666: the How many field (one bindCountField wired) that has the focus inside `root`, or null. */
export function focusedCountField(root) {
  const doc = root?.ownerDocument || globalThis.document;
  const a = doc?.activeElement;
  return a && a.dataset?.countBound && (!root || root === a || root.contains?.(a)) ? a : null;
}

/** The selector that finds a field again after a redraw: its id, else its first own data attribute. */
function fieldHook(input) {
  if (input.id) return `#${input.id}`;
  const attr = [...(input.attributes || [])].find((a) => a.name.startsWith('data-') && !a.name.startsWith('data-count-'));
  if (!attr) return '';
  return attr.value ? `[${attr.name}="${attr.value.replace(/["\\]/g, '\\$&')}"]` : `[${attr.name}]`;
}

/**
 * #666: what a redraw of `root` has to give back to its focused count field: which field, what it said,
 * its caret and selection. Null when no count field there has the focus.
 */
export function saveCountCaret(root) {
  const input = focusedCountField(root);
  if (!input) return null;
  let sel = null;
  try {
    if (input.selectionStart != null) sel = [input.selectionStart, input.selectionEnd, input.selectionDirection || 'none'];
  } catch { /* a field with no caret to read */ }
  return { hook: fieldHook(input), value: String(input.value), sel };
}

/**
 * #666: after a redraw, the field saved by saveCountCaret has the focus again with its caret and selection
 * where they were. A count the redraw rewrote puts the caret at the end, as Glitch's did (QuantityPicker.as
 * 185). Returns the field, or null when the redraw left none.
 */
export function restoreCountCaret(root, saved) {
  if (!saved?.hook || !root) return null;
  const input = root.querySelector?.(saved.hook);
  if (!input || input.disabled) return null;
  if (input.ownerDocument?.activeElement !== input) input.focus({ preventScroll: true });
  const end = String(input.value).length;
  const [start, stop, dir] = String(input.value) === saved.value && saved.sel ? saved.sel : [end, end, 'none'];
  try { input.setSelectionRange(start, stop, dir); } catch { /* a field with no caret to set */ }
  return input;
}

/** #666: redraw `root` with `redraw()`, its focused count field keeping its focus, caret and selection. */
export function keepCountCaret(root, redraw) {
  const saved = saveCountCaret(root);
  const out = redraw();
  if (saved) restoreCountCaret(root, saved);
  return out;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * The step row's markup: − [number] + Max. `attrs` names each control's data attribute (the site's own
 * hooks, which its click handlers find): { dec, inc, num, max }.
 *
 * COUNTUI (Austin 2026-12-13): with nothing to choose (a most of one) the row is drawn hidden
 * (data-count-single), so its hooks stay for the site's handlers and the chooser shows only its OK.
 */
export function countStepMarkup({ value, max, min = 1, verb = 'Choose', attrs }) {
  const n = Math.max(min, Math.min(max, Math.floor(Number(value)) || min));
  const single = !(Math.floor(Number(max)) > min);
  return `<div class="count-pop-step"${single ? ' data-count-single hidden' : ''}>
          <button type="button" class="count-pop-dec" ${attrs.dec} aria-label="${esc(verb)} one fewer" ${n <= min ? 'disabled' : ''}>−</button>
          <input type="text" class="count-pop-num" ${attrs.num} value="${n}" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="How many" />
          <button type="button" class="count-pop-inc" ${attrs.inc} aria-label="${esc(verb)} one more" ${n >= max ? 'disabled' : ''}>+</button>
          <button type="button" class="count-pop-max" ${attrs.max} ${n >= max ? 'aria-pressed="true"' : ''}>Max</button>
        </div>`;
}

/**
 * PURE: the count a field shows while it is being typed in, or null when there is none yet (an empty
 * field, or a number not finished: "" as a number field reports it). Cut to one to `max`.
 */
export function typedCount(text, max, min = 1) {
  const t = String(text ?? '').trim();
  if (!t || !Number.isFinite(Number(t))) return null;
  return countFromField(t, max, min);
}

/**
 * The step row's ends as a count says (countStepMarkup's −, + and Max), without a redraw: − off at the
 * least, + off and Max pressed at the most.
 */
export function syncCountStep(input, n, max, min = 1) {
  const row = input?.closest?.('.count-pop-step');
  if (!row) return;
  const dec = row.querySelector('.count-pop-dec');
  const inc = row.querySelector('.count-pop-inc');
  const most = row.querySelector('.count-pop-max');
  if (dec) dec.disabled = n <= min;
  if (inc) inc.disabled = n >= max;
  if (most) {
    if (n >= max) most.setAttribute('aria-pressed', 'true');
    else most.removeAttribute('aria-pressed');
  }
}

/**
 * Wire a count field: Enter takes what was typed and presses OK, the arrows step it (not the field's own
 * spin), Esc goes back. `set(n)` redraws with the new count; `confirm(n)` is OK; `cancel()` is back.
 *
 * `preview(n)` (ticket 92): what follows the count as it is typed ("Buy: 1 for 11" while the field
 * says 1), called on every `input` with the typed count, cut to one to the most; it updates the words
 * in place and never redraws the field, so the typing goes on. Leaving the field (`change`) then
 * redraws only when the field shows something else (a count past the most, an empty field): a
 * redraw under a pressed OK button would drop the press.
 */
/**
 * #557: a held Enter's or Space's repeat is not a press. The key that opened a count would go on
 * to press its focused OK (or a vendor's Buy) button, again each time the count came back.
 */
export function heldPress(e) {
  return Boolean(e?.repeat && (e.key === 'Enter' || e.key === ' '));
}

export function bindCountField(input, { max, set, confirm, cancel, preview = null, one = null }) {
  if (!input || input.dataset.countBound) return;
  input.dataset.countBound = '1';
  input.addEventListener('keydown', (e) => {
    // #832: J is Just One (the field takes digits only, so the letter is free).
    if (typeof one === 'function' && isJustOneKey(e) && max() > 1) {
      e.preventDefault();
      e.stopPropagation();
      one();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      // #557: a held Enter's repeat is not an OK (the Enter that opened the count would press it).
      if (e.repeat) return;
      confirm(countFromField(input.value, max()));
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
      return;
    }
    const next = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.key) ? countKeyValue(e.key, input.value, max()) : null;
    if (next != null) {
      e.preventDefault();
      e.stopPropagation();
      set(next);
      return;
    }
    // Typing: the keys stay in the field (never the avatar or the street's own keys).
    e.stopPropagation();
  });
  let previewed = null;
  input.addEventListener('input', () => {
    // #666: digits only, as Glitch's count field (a text field that took 0-9); the caret stays put.
    const raw = String(input.value ?? '');
    if (/\D/.test(raw)) {
      const at = Math.max(0, (input.selectionStart ?? raw.length) - (raw.slice(0, input.selectionStart ?? raw.length).match(/\D/g) || []).length);
      input.value = raw.replace(/\D+/g, '');
      try { input.setSelectionRange?.(at, at); } catch { /* no caret */ }
    }
    if (typeof preview !== 'function') return;
    const most = max();
    const n = typedCount(input.value, most);
    if (n == null) return;
    previewed = n;
    syncCountStep(input, n, most);
    preview(n);
  });
  input.addEventListener('change', () => {
    const n = countFromField(input.value, max());
    // Already shown as typed: nothing to redraw (and the OK button being pressed stays put).
    if (typeof preview === 'function' && n === previewed && String(input.value).trim() === String(n)) return;
    set(n);
  });
}

/**
 * A chooser that keeps its own count and redraws in place, for a menu that isn't redrawn around it (a
 * stack's Pick up: the world's verb menu, Decoration Mode's actions): the title, the step row, "3 of 5"
 * and OK, all with the shared keys. `kind` is its COUNT_STARTS kind (where it starts). `hook` names the
 * data attributes (`data-<hook>-panel`, -dec, -inc, -num, -max, -of, -one, -confirm, -back); `back` is a Back button's words, for a menu with no back row of
 * its own. `change(n)` follows the count, `confirm(n)` is OK, `cancel()` is Esc or Back.
 * Returns { panel, focus, count }: the caller puts the panel where it goes.
 */
export function createCountChooser(doc, { title, max, kind, verb, hook, back = '', change = null, confirm, cancel }) {
  const most = Math.max(1, Math.floor(Number(max)) || 1);
  // #832: where it starts is the kind's (COUNT_STARTS), never the caller's.
  let n = countStart(kind, most);
  const attr = (part) => `data-${hook}-${part}`;
  const panel = doc.createElement('div');
  panel.className = 'count-pop';
  panel.setAttribute(attr('panel'), '');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', String(title ?? ''));
  panel.innerHTML = `<p class="count-pop-title">${esc(title)}</p>
        ${countStepMarkup({ value: n, max: most, verb, attrs: { dec: attr('dec'), inc: attr('inc'), num: attr('num'), max: attr('max') } })}
        <output class="count-pop-of" ${attr('of')} aria-live="polite">${n} of ${most}</output>
        <div class="count-pop-actions">
          <span class="count-pop-esc mp-modern-only"><span class="kcap">Esc</span> back</span>
          ${back ? `<button type="button" class="count-pop-back" ${attr('back')}>${esc(back)}</button>` : ''}
          ${justOneMarkup({ max: most, attr: attr('one'), key: true })}
          <button type="button" class="count-pop-go" ${attr('confirm')}>${esc(verb)} ${n}</button>
        </div>`;
  const q = (part) => panel.querySelector(`[${attr(part)}]`);
  const input = q('num');
  /** `typing`: the field already says it, and rewriting it would break the typing. */
  const show = (next, typing = false) => {
    n = countFromField(next, most);
    if (!typing) input.value = String(n);
    syncCountStep(input, n, most);
    q('of').textContent = `${n} of ${most}`;
    q('confirm').textContent = `${verb} ${n}`;
    change?.(n);
  };
  q('dec').addEventListener('click', () => show(n - 1));
  q('inc').addEventListener('click', () => show(n + 1));
  q('max').addEventListener('click', () => show(most));
  q('confirm').addEventListener('click', () => confirm(n));
  q('back')?.addEventListener('click', () => cancel());
  const justOne = () => {
    show(1);
    confirm(1);
  };
  q('one')?.addEventListener('click', justOne);
  bindCountField(input, {
    max: () => most,
    set: (v) => show(v),
    preview: (v) => show(v, true),
    confirm: (v) => confirm(v),
    cancel: () => cancel(),
    one: justOne,
  });
  panel.addEventListener('keydown', (e) => {
    if (e.target === input) return;
    const next = countKeyValue(e.key, n, most);
    if (most > 1 && isJustOneKey(e)) {
      e.preventDefault();
      e.stopPropagation();
      justOne();
    } else if (next != null) {
      e.preventDefault();
      e.stopPropagation();
      show(next);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      // #557: nor on the focused OK button.
      if (heldPress(e)) e.preventDefault();
    }
  });
  return {
    panel,
    get count() { return n; },
    focus() {
      openCountField(input, q('confirm'));
    },
  };
}
