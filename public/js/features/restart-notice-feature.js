/**
 * The restart notice online (I823). Glitch counted sixty seconds down with a Shutdown timer before a restart;
 * here a release used to drop everyone with no word of why. The realtime server (groddle-afternoon-server
 * restart_notice.go), told by the deploy, sends {"t":"restart_notice","in":<seconds>}, and {"in":0} when the
 * restart was called off.
 *
 * A notice at the top counts down and says what will happen, with one line in Local chat. When the connection
 * is back after the restart it goes away and one line says all is well. It takes no presses, so nothing under
 * it is out of reach. A crash sends no notice: the connection's own words ("Offline, retrying") are as before.
 *
 * Screen readers hear the words once, not every second. Multiplayer only.
 * QA: canvas data restartNotice ('' | 'counting' | 'restarting').
 */
export const RESTART_NOTICE_FEATURE_ID = 'restart-notice';

export const RESTART_TEXT = {
  soon: 'Restarting soon for an update.',
  now: 'Restarting now for an update.',
  back: 'You will be back in a few seconds.',
  isBack: 'All is well. The game has restarted and you are back.',
  off: 'The restart is off for now. Carry on.',
};

/** A connection that comes back this close to the end of the count counts as the restart. */
const EARLY_MS = 3000;
/** With no restart and no word this long after the count (or no connection), the notice goes; the connection's own words go on. */
export const GIVE_UP_MS = 75_000;

/** PURE: "0:30". */
export function countText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** PURE: the Local chat line when a notice arrives. */
export function noticeLine(seconds) {
  return `The game restarts for an update in ${seconds} second${seconds === 1 ? '' : 's'}. ${RESTART_TEXT.back}`;
}

/**
 * The notice with nothing drawn: heard(in, now), state(connection state, now) and view(now), what to show.
 * say(line) writes one line in Local chat.
 */
export function createRestartNotice(say = () => {}) {
  /** When the count ends (ms), 0 with no notice; whether the connection went since it was told. */
  let dueAt = 0;
  let dropped = false;
  const clear = () => {
    dueAt = 0;
    dropped = false;
  };
  return {
    heard(seconds, now) {
      const s = Math.min(600, Math.max(0, Math.ceil(Number(seconds) || 0)));
      if (!s) {
        if (dueAt) say(RESTART_TEXT.off);
        clear();
        return;
      }
      // Told again after a short drop of your own connection: the count is put right, the line not said twice.
      if (!dueAt) say(noticeLine(s));
      dueAt = now + s * 1000;
      dropped = false;
    },
    state(state, now) {
      if (!dueAt) return;
      if (state === 'online') {
        if (!dropped || now < dueAt - EARLY_MS) return;
        say(RESTART_TEXT.isBack);
        clear();
      } else if (state === 'offline' || state === 'connecting') dropped = true;
      else clear(); // playing in another window, signed out, asleep: those say their own words
    },
    view(now) {
      if (!dueAt || now > dueAt + GIVE_UP_MS) return null;
      const left = dueAt - now;
      return left > 0 && !(dropped && left <= EARLY_MS)
        ? { phase: 'counting', count: countText(left), title: RESTART_TEXT.soon }
        : { phase: 'restarting', count: '0:00', title: RESTART_TEXT.now };
    },
  };
}

const STYLE = `
.restart-notice { position: fixed; z-index: calc(var(--z-screen) + 1); left: 50%; transform: translateX(-50%); top: calc(var(--safe-t) + var(--hud-h) + var(--sp-8));
  box-sizing: border-box; width: max-content; max-width: min(460px, calc(100% - 24px)); display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-5) var(--sp-10);
  pointer-events: none; border: 2px solid var(--accent); border-radius: var(--radius-lg); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-2);
  font: var(--fs-md)/var(--lh-normal) var(--font-round); }
.restart-notice[hidden] { display: none; }
.restart-notice b { flex: none; color: var(--accent); font-size: 1.6em; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.restart-notice strong { display: block; }
.restart-notice p { margin: 0; }
/* The notices (js/notify-view.js) wait below it, and a quest offer, at the top itself, sends it down over the pack. */
html[data-restart-notice] .notify-notices { margin-top: 76px; }
:root:has(#quest-dialogue:not([hidden])) .restart-notice { top: auto; bottom: calc(var(--pack-live-height, 108px) + var(--sp-10)); z-index: calc(var(--z-modal) + 1); }
`;

let client = null;
let notice = null;
let card = null;
let shown = '';

function build(doc) {
  const style = doc.createElement('style');
  style.textContent = STYLE;
  doc.head.append(style);
  const root = doc.createElement('div');
  root.className = 'restart-notice';
  root.hidden = true;
  const count = doc.createElement('b');
  count.setAttribute('aria-hidden', 'true');
  const words = doc.createElement('p');
  words.setAttribute('role', 'status');
  const title = doc.createElement('strong');
  const rest = doc.createElement('span');
  words.append(title, rest);
  root.append(count, words);
  doc.body.append(root);
  return { root, count, title, rest };
}

function draw(engine, now) {
  const v = notice.view(now);
  const key = v ? `${v.phase} ${v.count}` : '';
  if (key === shown) return;
  shown = key;
  engine.setData?.('restartNotice', v?.phase || '');
  card ||= build(document);
  card.root.hidden = !v;
  document.documentElement.toggleAttribute('data-restart-notice', Boolean(v));
  card.count.textContent = v?.count || '';
  // Written only when they change, so a screen reader says them once.
  if (card.title.textContent !== (v?.title || '')) card.title.textContent = v?.title || '';
  if (card.rest.textContent !== (v ? RESTART_TEXT.back : '')) card.rest.textContent = v ? RESTART_TEXT.back : '';
}

export const restartNoticeFeature = {
  id: RESTART_NOTICE_FEATURE_ID,

  onTick(_dtMs, _now, engine) {
    if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return;
    if (!client) {
      const c = engine.query?.('realtimeClient');
      if (!c) return;
      client = c;
      notice = createRestartNotice((line) => engine.query?.('realtimeNote', line));
      client.on('msg:restart_notice', (msg) => notice.heard(msg?.in, performance.now()));
      client.on('state', ({ state } = {}) => notice.state(state, performance.now()));
    }
    draw(engine, performance.now());
  },
};
