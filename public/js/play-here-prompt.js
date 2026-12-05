/**
 * #1021: the window waits on Play here (js/online-request.js PLAY_HERE_STATES: 'asleep', the window
 * slept or heard nothing for 3.5 minutes; 'replaced', another window or device took the character).
 * On a phone the only Play here sat in the closed chat drawer and the only other sign was a 5.2 s
 * toast, so a player walked on for 20 minutes in a world that no longer filled in (her house drew
 * empty). Glitch never let that happen: a connection that went 3.5 minutes without a word asked
 * "Reload the game?" (NetController.as disconnectHandler 596-603, TSFrontController.as maybeReload
 * 4557-4578: a ConfirmationDialog), and a login elsewhere covered the game with the disconnected
 * screen, black at .6 over the game in grey (NetController.as 660 'You logged in elsewhere!',
 * DisconnectedScreenView.as show 61-80).
 *
 * This is that: a screen over the whole game that takes every click and key, with one card and one
 * button, Play here (it reloads, so the stored save loads and the character comes back here). It never
 * reconnects by itself, so the other window's takeover stands until this one's button is pressed. While
 * the save's own card is up (js/online-boot.js mountSaveAlert: "Playing in another tab", whose button is
 * Play here too) this card stands aside and that one is drawn over the screen, so only one card asks.
 *
 * QA: [data-play-here-prompt] (data-state), its button [data-play-here-prompt-button]; the root's
 * data-play-here while it is up.
 */
import { PLAY_HERE_STATES } from './online-request.js?v=5fa7a635';

/** The words: Glitch's own where it had them (no em-dashes). */
export const PLAY_HERE_PROMPT_COPY = Object.freeze({
  asleep: Object.freeze({
    title: 'Reload the game?',
    text: "It's been a while since I spoke to the game server, and I am having trouble staying connected.",
    note: 'Play here reloads the game and connects again.',
  }),
  replaced: Object.freeze({
    title: 'You logged in elsewhere!',
    text: 'You are playing in another window, so the street sees you there.',
    note: 'Play here brings you back.',
  }),
  button: 'Play here',
});

/** The card for a realtime client state, or null when the window is not waiting on Play here. */
export function playHerePromptFor(state) {
  if (!PLAY_HERE_STATES.has(state)) return null;
  const c = PLAY_HERE_PROMPT_COPY[state] || PLAY_HERE_PROMPT_COPY.asleep;
  return { state, title: c.title, text: c.text, note: c.note, button: PLAY_HERE_PROMPT_COPY.button };
}

/** Keys the screen leaves to the browser: its own shortcuts (reload, zoom, devtools). */
function browserKey(e) {
  return Boolean(e.ctrlKey || e.metaKey || e.altKey) || /^F\d{1,2}$/.test(String(e.key || ''));
}

/**
 * Mounts the screen (hidden) in `doc`. `onPlayHere()` runs on the button. `saveAlertUp()` says whether
 * the save's own card is showing (this card then stands aside). Returns { sync(state), open, state,
 * cardShown, destroy }.
 */
export function createPlayHerePrompt({ doc = globalThis.document, win = globalThis.window, onPlayHere = () => {}, saveAlertUp = null } = {}) {
  const make = (tag, attrs = {}, text = '') => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };
  const screen = make('div', { class: 'play-here-prompt', 'data-play-here-prompt': '' });
  screen.hidden = true;
  const card = make('section', { class: 'play-here-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'play-here-title', 'aria-describedby': 'play-here-text' });
  const title = make('h2', { id: 'play-here-title' });
  const text = make('p', { id: 'play-here-text' });
  const note = make('p', { class: 'play-here-note' });
  const button = make('button', { type: 'button', 'data-play-here-prompt-button': '' }, PLAY_HERE_PROMPT_COPY.button);
  card.append(title, text, note, button);
  screen.append(card);
  doc.body?.append(screen);
  const root = doc.documentElement;
  let state = '';
  let pressed = false;
  const alertUp = typeof saveAlertUp === 'function' ? saveAlertUp : () => Boolean(doc.querySelector?.('[data-save-alert]:not([hidden])'));

  button.addEventListener('click', () => {
    if (pressed) return;
    pressed = true;
    button.disabled = true;
    onPlayHere();
  });
  // Every key stops here while the screen is up: nothing walks, opens or types under it. The button
  // keeps its own Enter and Space (their default actions), Tab stays on it, and the browser's own
  // shortcuts still work. Added as the feature starts, ahead of the game's own key handlers.
  const onKey = (e) => {
    if (screen.hidden || browserKey(e)) return;
    e.stopImmediatePropagation?.();
    if (e.key === 'Tab' || (e.target !== button && (e.key === 'Enter' || e.key === ' '))) {
      e.preventDefault?.();
      if (!card.hidden) button.focus?.();
    }
  };
  win?.addEventListener?.('keydown', onKey, true);
  // A press on the screen around the card keeps the keys on the button.
  screen.addEventListener('pointerdown', (e) => {
    if (e.target !== screen || card.hidden) return;
    e.preventDefault?.();
    button.focus?.({ preventScroll: true });
  });

  function sync(next) {
    const said = playHerePromptFor(next);
    if (!said) {
      if (!screen.hidden) {
        screen.hidden = true;
        delete root.dataset.playHere;
      }
      state = '';
      return false;
    }
    const opening = screen.hidden || state !== said.state;
    if (state !== said.state) {
      title.textContent = said.title;
      text.textContent = said.text;
      note.textContent = said.note;
      screen.dataset.state = said.state;
    }
    state = said.state;
    root.dataset.playHere = said.state;
    screen.hidden = false;
    const aside = alertUp();
    const back = card.hidden && !aside;
    if (card.hidden !== aside) card.hidden = aside;
    if ((opening || back) && !aside) {
      // Off whatever had the keys (a chat line half typed): the button has them now.
      if (doc.activeElement && doc.activeElement !== doc.body && !card.contains?.(doc.activeElement)) doc.activeElement.blur?.();
      button.focus?.({ preventScroll: true });
    }
    return true;
  }

  return {
    sync,
    get open() { return !screen.hidden; },
    get state() { return state; },
    get cardShown() { return !screen.hidden && !card.hidden; },
    destroy() {
      win?.removeEventListener?.('keydown', onKey, true);
      screen.remove?.();
      delete root.dataset.playHere;
    },
  };
}
