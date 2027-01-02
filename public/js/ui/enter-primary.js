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
 *
 * DIALOGENTER (Austin 2026-12-11, on live: "Some conversations like this one don't advance with the 'enter'
 * key", a Bubble Tree's talk card with one blue answer and a Close under it). The quest card gave Enter
 * only to a card with one button, so every talk that can be left (a tree's, a rock's, a spirit's: the
 * conversations feature's Close) took no key. The one rule now, for every conversation-like card:
 * - The card's choices are its primary (`data-enter-primary`) and the buttons marked `data-enter-choice`
 *   (the way out: Close, Not right now, Never mind; the other answers of a choice list).
 * - One of them is highlighted (`data-enter-highlight`, a focus ring in each skin): the primary by
 *   default, as ChoicesDialog focused its default choice (804-815), or the choice that has the focus.
 * - Enter presses the highlighted choice (ChoicesDialog _enterHandler 1050-1054: _makeChoice on the focused
 *   one; QuestConversationUI enterKeyHandler 417-428 "figure out which button is focused and mash it").
 * - The arrows move the highlight between the choices and wrap (ChoicesDialog _startListeningToInput
 *   1415-1418, _focusNextChoice / _focusPrevChoice 1078-1092; QuestConversationUI 360-367); Tab and
 *   Shift+Tab do too, moving the focus with it. A card with one choice leaves the arrows to the game.
 * - No number keys: no Glitch conversation took them (the client's NUMBER keys are the action bar's,
 *   LocationInputHandler.as).
 * - Escape is the card's way out (callfixes, Austin 2026-12-11: Escape closed a card without running its
 *   cancel step, so a yes/no prompt's No never answered). Each card marks the control Escape stands for
 *   with `data-enter-cancel` (its Cancel, No, Not right now, or the close X where that is the way out),
 *   and Escape clicks it: exactly what a click does, the cancel step included (ChoicesDialog's
 *   _escKeyHandler 1472-1497 made the cancel choice, else closed; QuestConversationUI escKeyHandler
 *   410-414 pressed its close button). A card with none marked keeps its own Escape (the game's Escape
 *   branch, escapeOpenFeatureDialog).
 * - A key typed in a field (the chat box, a name) is the field's; a held key's repeats never press
 *   (js/key-repeat.js drops them, so a held Enter cannot race through the pages), and a card that just
 *   opened waits ENTER_ARM_MS, so the key that opened it is never its answer.
 */
import { WINDOW_SELECTOR, SCREEN_SELECTOR, START_CARD_SELECTOR, WHATS_NEW_SELECTOR, REPORT_WINDOW_SELECTOR, NOT_WINDOW_SELECTOR } from '../window-stack.js?v=d4d0aa12';

export const ENTER_PRIMARY = 'data-enter-primary';
/** Another choice of the card the highlight can move to (the way out, the other answers). */
export const ENTER_CHOICE = 'data-enter-choice';
/** The choice Enter presses now: drawn with a focus ring in each skin (style.css, css/classic.css). */
export const ENTER_HIGHLIGHT = 'data-enter-highlight';
export const ENTER_ARMED_AT = 'data-enter-armed-at';
/** The card's way out: Escape clicks it (callfixes), so Escape does what its click does. One per card. */
export const ENTER_CANCEL = 'data-enter-cancel';
/** A card just opened takes no key for this long (a press meant for the street as it popped up). */
export const ENTER_ARM_MS = 300;

/** Everything that can be the topmost window: a card under another window never answers. */
export const ENTER_CARD_SELECTOR = [WINDOW_SELECTOR, SCREEN_SELECTOR, START_CARD_SELECTOR, WHATS_NEW_SELECTOR, REPORT_WINDOW_SELECTOR, '.vog-overlay', '[data-enter-card]'].join(', ');

const CONTROL = 'button, [role="button"], a[href], summary, [role="tab"], input, select, textarea';

/** A key typed in a field is the field's (send a chat line, a count, a name). */
export function typingIn(target) {
  return Boolean(target?.isContentEditable || target?.matches?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}

/** -1, 1 or 0: an arrow or Tab that moves a card's highlight (ChoicesDialog's arrows wrap both ways). */
export function enterMoveKey(event) {
  if (!event || (event.type && event.type !== 'keydown')) return 0;
  // A held arrow (a walk that ran into the card) never spins the ring: one press, one step.
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return 0;
  if (typingIn(event.target)) return 0;
  if (event.key === 'Tab') return event.shiftKey ? -1 : 1;
  if (event.shiftKey) return 0;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') return 1;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') return -1;
  return 0;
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

/** The card's choices in page order: its primary and the other marked choices, shown and pressable. */
export function enterChoices(card) {
  return [...(card?.querySelectorAll?.(`[${ENTER_PRIMARY}], [${ENTER_CHOICE}]`) || [])].filter(shownControl);
}

/** The highlighted choice: the one with the focus, else the marked one, else the primary. */
export function highlightedChoice(card, doc = card?.ownerDocument) {
  const list = enterChoices(card);
  if (!list.length) return null;
  const active = doc?.activeElement;
  if (active && list.includes(active)) return active;
  return list.find((el) => el.hasAttribute(ENTER_HIGHLIGHT)) || list.find((el) => el.hasAttribute(ENTER_PRIMARY)) || null;
}

/** Moves the card's highlight to `el` (one per card). */
export function setEnterHighlight(card, el) {
  for (const old of card?.querySelectorAll?.(`[${ENTER_HIGHLIGHT}]`) || []) if (old !== el) old.removeAttribute(ENTER_HIGHLIGHT);
  el?.setAttribute?.(ENTER_HIGHLIGHT, '');
}

/** A new page: the highlight goes back to the primary (ChoicesDialog focuses the default choice on each one). */
export function resetEnterHighlight(card) {
  // A card asked for while a street's name is up waits unseen (style.css data-street-cards): its default has the ring all
  // the same, for when it shows.
  const waiting = () => [...(card?.querySelectorAll?.(`[${ENTER_PRIMARY}]`) || [])].find((el) => !el.disabled && !el.closest?.('[hidden]')) || null;
  setEnterHighlight(card, enterPrimaryButton(card) || waiting());
}

/** Another choice in the card (a second button, a close X): Space then is not a safe answer. */
export function otherChoice(card, button) {
  for (const el of card?.querySelectorAll?.('button, [role="button"]') || []) {
    if (el !== button && shownControl(el)) return true;
  }
  return false;
}

/**
 * DIALOGENTER: the quest card's choice under Enter at the start of a page (game.js renderQuestDialogueBeat).
 * 'next' is its button (an answer, Continue, an offer's accept); 'cancel' the way out under it (Close, No,
 * Not right now). The button on a talk (its Close only leaves), an offer (ChoicesDialog's default choice is
 * the first) and any card with no way out; the way out on a yes/no prompt, whose yes may give something up
 * (Set free, Spend, Leave the instance), and on a danger card (#1123, selling a home: Keep it has the focus).
 */
export function questCardEnter({ mode = 'script', offer = false, talk = false, danger = false, cancelShown = false } = {}) {
  if (danger && cancelShown) return { primary: 'cancel' };
  if (!cancelShown || mode === 'offer' || offer || talk) return { primary: 'next' };
  return { primary: 'cancel' };
}

/** Marks `el` as the card's way out (Escape clicks it), and no other control of the card; null marks none. */
export function setEnterCancel(card, el) {
  for (const old of card?.querySelectorAll?.(`[${ENTER_CANCEL}]`) || []) if (old !== el) old.removeAttribute(ENTER_CANCEL);
  el?.setAttribute?.(ENTER_CANCEL, '');
}

/** The card's way out, if one is marked, shown and pressable. */
export function enterCancelButton(card) {
  for (const el of card?.querySelectorAll?.(`[${ENTER_CANCEL}]`) || []) if (shownControl(el)) return el;
  return null;
}

/**
 * The control Escape clicks for this key event: the topmost card's marked way out, or null (not the
 * card's key: its own Escape and the game's go on as before). A plain Escape, not typed in a field (a
 * field's Escape is its own: the chat box lets go of the focus).
 */
export function enterEscapeTarget(event, { doc = globalThis.document } = {}) {
  if (!event || (event.type && event.type !== 'keydown') || event.key !== 'Escape') return null;
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (typingIn(event.target)) return null;
  return enterCancelButton(topEnterCard(doc));
}

/** Marks a card as just opened (its first page): it answers keys ENTER_ARM_MS later. */
export function armEnterCard(el, now = Date.now()) {
  el?.setAttribute?.(ENTER_ARMED_AT, String(now));
}

/** True while a card armed by armEnterCard is still inside its ENTER_ARM_MS opening window. */
export function isEnterCardArming(el, now = Date.now()) {
  const armed = Number(el?.getAttribute?.(ENTER_ARMED_AT) || 0);
  return Boolean(armed && now - armed >= 0 && now - armed < ENTER_ARM_MS);
}

/**
 * Presses the topmost card's primary button for this key event. Returns 'pressed', 'held' (the card
 * is the key's, but it was too soon after it opened: nothing pressed, and the key goes no further) or
 * '' (not the card's key: the game and the page go on as before).
 */
export function enterPrimaryAction(event, { doc = globalThis.document, now = Date.now() } = {}) {
  const card = topEnterCard(doc);
  const arming = isEnterCardArming(card, now);
  // #1374: a held Spacebar auto-repeats (key-repeat.js lets Space through); while a newly opened
  // card is still arming, hold repeat Space on a focused control inside the card too so browser
  // Spacebar button activation cannot bypass ENTER_ARM_MS.
  if (arming && event?.repeat && (event.type == null || event.type === 'keydown') &&
      !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
      !typingIn(event.target) && (event.key === ' ' || event.key === 'Spacebar')) {
    const active = doc.activeElement?.closest?.(CONTROL);
    if (active && card.contains(active)) return 'held';
  }
  const kind = enterPrimaryKey(event);
  if (!kind) return '';
  const button = highlightedChoice(card, doc);
  if (!button) return '';
  const active = doc.activeElement?.closest?.(CONTROL);
  // A focused control in the card answers for itself, unless it is one of the choices (then it is the
  // highlighted one, and this presses it: one press per key, held or not). While arming, hold
  // Enter/Space on focused controls inside the card so native button activation respects ENTER_ARM_MS.
  if (active && active !== button && card.contains(active)) return arming ? 'held' : '';
  if (kind === 'space' && otherChoice(card, button)) return arming && active === button ? 'held' : '';
  if (arming) return 'held';
  return 'pressed';
}

/**
 * The arrows and Tab on a card with two or more choices: the next (or previous) choice, wrapping.
 * Returns the choice to highlight, or null (not the card's key: the game goes on as before).
 */
export function enterMoveTarget(event, { doc = globalThis.document } = {}) {
  const step = enterMoveKey(event);
  if (!step) return null;
  const card = topEnterCard(doc);
  const list = enterChoices(card);
  if (list.length < 2) return null;
  const active = doc.activeElement?.closest?.(CONTROL);
  // A focused control of the card that is not a choice (a link in the words, the close X) keeps its keys.
  if (active && card.contains(active) && !list.includes(active)) return null;
  const at = list.indexOf(highlightedChoice(card, doc));
  return list[(Math.max(0, at) + step + list.length) % list.length];
}

/**
 * #1278 (diagnostics, js/key-trail.js): the topmost open card as { name: tag#id (or tag.class), choices: how
 * many it offers }, or null. Two or more choices take the arrows (enterMoveTarget); one lets them through.
 */
export function enterCardSummary(doc = globalThis.document) {
  const card = topEnterCard(doc);
  if (!card) return null;
  const tag = String(card.tagName || '?').toUpperCase();
  const cls = typeof card.className === 'string' ? card.className.trim().split(/\s+/)[0] || '' : '';
  const name = card.id ? `${tag}#${card.id}` : cls ? `${tag}.${cls}` : tag;
  return { name: name.slice(0, 40), choices: enterChoices(card).length };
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
    // Escape: the card's way out, clicked (its cancel step runs as on a click). A held Escape presses once.
    const out = enterEscapeTarget(event, { doc });
    if (out) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) out.click();
      return;
    }
    const to = enterMoveTarget(event, { doc });
    if (to) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const card = topEnterCard(doc);
      const focused = doc.activeElement && enterChoices(card).includes(doc.activeElement);
      setEnterHighlight(card, to);
      // Tab is a focus key: it takes the focus along; an arrow does when a choice already had it.
      if (event.key === 'Tab' || focused) to.focus?.({ preventScroll: true });
      return;
    }
    const act = enterPrimaryAction(event, { doc });
    if (!act) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (act === 'pressed') highlightedChoice(topEnterCard(doc), doc)?.click();
  };
  win.addEventListener('keydown', onKey, true);
  win[INSTALLED] = onKey;
  return true;
}
