/**
 * ENTERKEY (Austin 2026-12-01, on live: "These popups, the enter key does progress the dialogs", read as:
 * it does not). Storyland's act cards ("Act I · scene 1 of 3", one Continue button) took no key at all:
 * the game's key handler stopped at an open quest card (game.js `isQuestDialogueOpen()` return) and the
 * Continue button never had the focus (the act's wall button is pressed on the street), so Enter and
 * Space did nothing. Every conversation, offer and prompt in that card was the same.
 *
 * Glitch: Enter made a card's focused choice, the first one by default, wherever the focus was, unless a
 * text field had it (tinyspeck/glitch-client, CC0: ChoicesDialog.as _enterHandler 1050-1054 with the
 * default choice 804-815; QuestConversationUI.as enterKeyHandler 417-428; ConfirmationDialog.as
 * enterKeyHandler 333-336).
 *
 * Here one helper does it for every card: a card marks its primary button with `data-enter-primary`,
 * and a plain Enter (not typed in a field) presses it while that card is the topmost window. Space does
 * too when the button is the card's only choice (a Continue card: nothing else to pick, and no jump or
 * chat line is lost while a card is up); a card with a second choice (an offer's Not right now) answers
 * Space only on a focused button, as a page does. A held key's repeats never press it (one press, one
 * page), and a card just opened waits ENTER_ARM_MS before it answers, so a key meant for the street as a
 * card pops up is not taken as its answer (the screens' fade-in gate does the same, screen-fx.js).
 * A focused control in the card (Not right now, after Tab) answers for itself.
 *
 * What never gets the mark: a button that loses something (Set free, Unlearn, Spend, Abandon, Sell): those
 * prompts wait for a press, and Escape stays their cancel.
 */
import { WINDOW_SELECTOR, SCREEN_SELECTOR, START_CARD_SELECTOR, WHATS_NEW_SELECTOR, REPORT_WINDOW_SELECTOR, NOT_WINDOW_SELECTOR } from '../window-stack.js?v=0c4a6356';

export const ENTER_PRIMARY = 'data-enter-primary';
export const ENTER_ARMED_AT = 'data-enter-armed-at';
/** A card just opened takes no key for this long (a press meant for the street as it popped up). */
export const ENTER_ARM_MS = 300;

/** Everything that can be the topmost window: a card under another window never answers. */
export const ENTER_CARD_SELECTOR = [WINDOW_SELECTOR, SCREEN_SELECTOR, START_CARD_SELECTOR, WHATS_NEW_SELECTOR, REPORT_WINDOW_SELECTOR, '.vog-overlay', '[data-enter-card]'].join(', ');

const CONTROL = 'button, [role="button"], a[href], summary, [role="tab"], input, select, textarea';

/** A key typed in a field is the field's (send a chat line, a count, a name). */
export function typingIn(target) {
  return Boolean(target?.isContentEditable || target?.matches?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}

/** 'enter', 'space' or null: a plain first press, not typed in a field, not part of an input method. */
export function enterPrimaryKey(event) {
  if (!event || (event.type && event.type !== 'keydown')) return null;
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (typingIn(event.target)) return null;
  if (event.key === 'Enter') return 'enter';
  if (event.key === ' ' || event.key === 'Spacebar') return 'space';
  return null;
}

function view(el) {
  return el?.ownerDocument?.defaultView || globalThis;
}

/** On the page and pressable: not hidden, not disabled, drawn, not made invisible (a street card's gate). */
export function shownControl(el) {
  if (!el || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return false;
  if (el.closest?.('[hidden]')) return false;
  if (el.getClientRects && el.getClientRects().length === 0) return false;
  const cs = view(el).getComputedStyle?.(el);
  return !cs || cs.visibility !== 'hidden';
}

function openWindow(el) {
  return Boolean(el && el.isConnected !== false && !el.hidden && (!el.getClientRects || el.getClientRects().length > 0));
}

function zOf(el) {
  const z = parseInt(view(el).getComputedStyle?.(el)?.zIndex, 10);
  return Number.isFinite(z) ? z : 0;
}

/** The topmost open window (outermost of nested ones), by z-index, the later one on a tie. */
export function topEnterCard(doc = globalThis.document) {
  let top = null;
  let topZ = -Infinity;
  for (const el of doc?.querySelectorAll?.(ENTER_CARD_SELECTOR) || []) {
    if (el.closest(NOT_WINDOW_SELECTOR) || !openWindow(el)) continue;
    if (el.parentElement?.closest?.(ENTER_CARD_SELECTOR) && openWindow(el.parentElement.closest(ENTER_CARD_SELECTOR))) continue;
    const z = zOf(el);
    if (z >= topZ) {
      top = el;
      topZ = z;
    }
  }
  return top;
}

/** The card's marked primary button, if one is shown and pressable. */
export function enterPrimaryButton(card) {
  for (const el of card?.querySelectorAll?.(`[${ENTER_PRIMARY}]`) || []) if (shownControl(el)) return el;
  return null;
}

/** Another choice in the card (a second button, a close X): Space then is not a safe answer. */
export function otherChoice(card, button) {
  for (const el of card?.querySelectorAll?.('button, [role="button"]') || []) {
    if (el !== button && shownControl(el)) return true;
  }
  return false;
}

/** Marks a card as just opened (its first page): it answers keys ENTER_ARM_MS later. */
export function armEnterCard(el, now = Date.now()) {
  el?.setAttribute?.(ENTER_ARMED_AT, String(now));
}

/**
 * Presses the topmost card's primary button for this key event. Returns 'pressed', 'held' (the card
 * is the key's, but it was too soon after it opened: nothing pressed, and the key goes no further) or
 * '' (not the card's key: the game and the page go on as before).
 */
export function enterPrimaryAction(event, { doc = globalThis.document, now = Date.now() } = {}) {
  const kind = enterPrimaryKey(event);
  if (!kind) return '';
  const card = topEnterCard(doc);
  const button = enterPrimaryButton(card);
  if (!button) return '';
  const active = doc.activeElement?.closest?.(CONTROL);
  if (active && active !== button && card.contains(active)) return '';
  if (kind === 'space' && otherChoice(card, button)) return '';
  const armed = Number(card.getAttribute?.(ENTER_ARMED_AT) || 0);
  if (armed && now - armed >= 0 && now - armed < ENTER_ARM_MS) return 'held';
  return 'pressed';
}

const INSTALLED = Symbol.for('groddle.enterPrimary');

/**
 * Installs the helper on `win` once, in the capture phase (ahead of the game's keys: a pressed
 * card's Enter never also opens a menu, a jump or the chat). game.js calls it in main, after
 * screen-fx's street-card guard, which keeps keys from cards a loading card hides.
 */
export function installEnterPrimary(win = globalThis.window) {
  if (!win?.addEventListener || win[INSTALLED]) return false;
  const onKey = (event) => {
    const doc = win.document;
    const act = enterPrimaryAction(event, { doc });
    if (!act) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (act === 'pressed') enterPrimaryButton(topEnterCard(doc))?.click();
  };
  win.addEventListener('keydown', onKey, true);
  win[INSTALLED] = onKey;
  return true;
}
