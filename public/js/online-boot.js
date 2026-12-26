/**
 * /play/online/ (multiplayer phase 2), where the site's Play links lead
 * (Austin 2026-10-26: Play shows the sign-in or a button to play solo). A
 * signed-out player signs in, makes a character or picks Play solo; a
 * signed-in one picks Play as <name> or Play solo, once a tab (a reload goes
 * straight back in). Then: sign the player in, load the whole
 * multiplayer save from Minn into window.GRODDLE_MP_BOOT, and only then load
 * game.js, whose save store (js/save-store.js) serves the game from that copy
 * and writes it back. A signed-out player signs in or makes a new character
 * right here, by email (js/account-forms.js), and the game starts without
 * leaving the page; a page with no Groddle site behind it (a static server)
 * says multiplayer needs one. The save state shows in a pill.
 *
 * Load order matters: this module must not import js/save-store.js (the store
 * reads GRODDLE_MP_BOOT once, when it first loads), so game.js is added as a
 * module script after the save is in place. The page is generated from
 * play/index.html by tools/play-online/build.mjs.
 *
 * Alternate characters (Austin's rulings of 2026-11-12): a login has up to three characters.
 * Signed in, the card lists them from groddle/v1/characters (Play as <name>, Level N, the
 * one signed in first), then Start a fresh character, Play solo and Not <name>? Sign out.
 * Playing another one signs this browser in as it (characters/{id}/play) and boots again.
 * An extra character that is not the one signed in has a small Retire on its row: a plain
 * confirmation in the card, then characters/{id}/retire, and it waits under Retired
 * characters to come back (characters/{id}/restore). The tab remembers which character it played, so a reload after another tab switched
 * shows the card instead of walking in as someone else. Menu > Switch character in the
 * game (js/features/account-backup-feature.js) saves and comes back here.
 *
 * The loading screen stands behind the gate from the start (Austin 2026-12-25), and the characters are chosen on it
 * by sight (js/character-select.js): they stand by the seedling, one is clicked, they fade and the tree grows. The
 * card with the rows is Manage characters and Start a fresh character, and what shows if that screen can't.
 */

import { createMinnAccountCore } from './minn-account-core.js?v=8080cbc2';
import { reportSaveErrorViaAccount } from './save-error-report.js?v=0e45040e';
import { EMAIL_LINK_COPY, FORM_COPY, characterNameProblem, emailLinkFrom, emailLinkOutcome, mountAccountForms, resetLinkFrom, verifyLinkFrom } from './account-forms.js?v=9c510949';
import { claimCharacter, newWriterId, takeHandoff } from './save-claim.js?v=079df520';
import { gateFor, quietSession, suspendedNow } from './online-session.js?v=6f1348c8';
import { isLocalHost } from './qa-gate.js?v=49b01be4';
import { applyBootPrefs } from './synced-prefs.js?v=8a80caab';

// The gate's session check lives in js/online-session.js, so the phone companion loads it without this card.
export { gateFor, quietSession, suspendedNow };

const PILL_TEXT = {
  saved: 'Saved',
  pending: 'Saving soon',
  saving: 'Saving…',
  // Only while the browser really is offline (reallyOffline); otherwise a write that keeps failing reads 'stuck'.
  offline: 'Offline, retrying',
  // Review 906b: saves failing with the network up (a slow or failing site) say what the gold state says.
  stuck: 'Not saved yet, still trying',
  conflict: 'Saved somewhere else. Reload',
  elsewhere: 'Playing in another window',
  'signed-out': 'Signed out. Sign in again',
  error: 'Not saved',
  // G737: the game's own save card says why (js/save-trouble.js).
  held: 'Not saving',
  outdated: 'Reload to save',
  // #906: a change has waited a while for a write to land (js/save-store.js SAVE_SLOW_AFTER_MS).
  slow: 'Not saved yet, still trying',
};

/**
 * #906: the card over the game when it has not managed to save for about 30 s
 * (js/save-store.js SAVE_STUCK_AFTER_MS). It clears itself when a save lands. The recommendation
 * awaits Austin's OK: false turns the card off (the pack's cloud still says "Not saved yet").
 */
export const SAVE_LAG_CARD = true;

/** js/save-store.js SAVE_LAG_EVENT (not imported: the store must not load before the boot data). */
export const SAVE_LAG_EVENT = 'groddle:save-lag';

export const SAVE_LAG_COPY = Object.freeze({
  card: "Your game isn't saving right now. Keep this tab open; it'll keep trying.",
});

/**
 * #906: what the pack's cloud shows for a save state and how far behind the save is. A save that
 * keeps trying (pending, saving, offline) reads 'slow' once it is behind (calmer than offline's
 * red), 'offline' once it is stuck; a stopped save shows its own state.
 */
export function pillStateForLag(state, lag, { slow = false, offline = false } = {}) {
  if (['pending', 'saving', 'offline'].includes(state)) {
    if (lag === 'stuck') return offline ? 'offline' : 'stuck';
    if (lag === 'slow') return 'slow';
  }
  const shown = pillStateFor(state, { slow });
  return shown === 'offline' && !offline ? 'stuck' : shown;
}

/** The cloud's words for a state it shows. */
export function pillWords(s) {
  return PILL_TEXT[s] || s;
}

/**
 * Review 906b: whether the browser really is offline: it says so (navigator.onLine false), or the
 * last write failed at the network (save-store's `network`, fetch itself threw). A timeout or a
 * failing site is not offline.
 */
export function reallyOffline(detail = {}, nav = globalThis.navigator) {
  return nav?.onLine === false || detail?.network === true;
}

/** #906: the card shows while the save is stuck and still trying (a stopped save has its own card). */
export function lagCardShown(state, lag, enabled = SAVE_LAG_CARD) {
  return Boolean(enabled) && lag === 'stuck' && ['pending', 'saving', 'offline'].includes(state);
}

/**
 * What a stopped save says over the game (js/save-store.js SAVE_STOPPED), so the
 * player always knows this window is not saving and what each way out keeps
 * (ticket 21, 2026-11-01: a stopped save used to show only in the pack's corner).
 * Plain remake copy, no em dashes.
 */
export const SAVE_ALERT_COPY = {
  conflict: {
    title: 'Saved somewhere else',
    body: 'Your character was saved somewhere else after this window loaded it, so this window stopped saving. Choose which game to keep.',
  },
  elsewhere: {
    title: 'Playing in another window',
    body: 'Your character was opened in another window or on another device, so this window stopped saving. Choose which game to keep.',
  },
  yielded: {
    title: 'Playing in another tab',
    body: 'You opened your character in another tab, so this tab saved your game and stopped. Play there, or come back here.',
    // The final save failed (offline): nothing here says it saved.
    unsavedBody: 'You opened your character in another tab, so this tab stopped. Its last change could not be saved. Play there, or come back here.',
  },
  // Another window of this browser switched character (the site's 409 character_changed): nothing more saves here.
  character: {
    title: 'Playing in another window',
    body: 'This browser switched to another character in another window, so this window stopped saving.',
  },
  // G737: a newer version of the game saved this character (the site's 409 groddle_save_outdated).
  outdated: {
    title: 'A newer version saved your game',
    body: 'Your character was saved by a newer version of Groddle Afternoon, so this window stopped saving. Reload to carry on with the newer version.',
  },
  error: {
    title: 'Your game is not being saved',
    body: 'The Groddle site did not take the last save.',
  },
  'signed-out': {
    title: 'You are signed out',
    body: 'Your game is not being saved while you are signed out. Sign in again to carry on.',
  },
  // #670 (Austin's ruling 2026-11-26): a window that slept offers only the stored save.
  asleepBody: 'This window was asleep, so it loads your saved game.',
  load: 'Load the other save',
  keep: "Keep this window's game",
  keepNote: "Keep this window's game replaces the other save with this one.",
  here: 'Play here',
  choose: 'Choose a character',
  retry: 'Try again',
  reload: 'Reload',
  signIn: 'Sign in again',
  lastSaved: (at) => `This window last saved at ${at}.`,
  otherSaved: (at) => `The other save is from ${at}.`,
};

function clockTime(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return '';
  try {
    return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * The alert's words and buttons for a save state and its event detail, or null when
 * the save is fine. Buttons: load (reload: the saved game), keep (this window's game
 * over the other), retry, signIn (reload: the gate signs in).
 *
 * #670 (Austin's ruling 2026-11-26): a window that slept (detail.slept, the realtime 'asleep'
 * state: nothing heard for 3.5 minutes) offers only Load the other save. Its copy is from before
 * the sleep, and keeping it would replace what was played on the other device since. Glitch asked
 * for a reload after that long a silence and never offered to keep the old copy (NetController.as
 * 596-603).
 */
export function saveAlertFor(state, detail = {}) {
  const C = SAVE_ALERT_COPY;
  if (state === 'elsewhere' && detail.by === 'window') return { ...C.yielded, ...(detail.unsaved ? { body: C.yielded.unsavedBody } : {}), lines: [], buttons: [['load', C.here]] };
  if (state === 'elsewhere' && detail.by === 'character') {
    const mine = clockTime(detail.confirmedAt);
    return { ...C.character, lines: mine ? [C.lastSaved(mine)] : [], buttons: [['choose', C.choose]] };
  }
  if (state === 'conflict' || state === 'elsewhere') {
    const lines = [];
    const mine = clockTime(detail.confirmedAt);
    const other = clockTime(detail.otherUpdatedAt);
    if (mine) lines.push(C.lastSaved(mine));
    if (other && detail.otherUpdatedAt !== detail.confirmedAt) lines.push(C.otherSaved(other));
    if (detail.slept) return { ...C[state], body: C.asleepBody, lines, buttons: [['load', C.load]] };
    lines.push(C.keepNote);
    return { ...C[state], lines, buttons: [['load', C.load], ['keep', C.keep]] };
  }
  if (state === 'outdated') return { ...C.outdated, lines: [], buttons: [['load', C.reload]] };
  if (state === 'error') return { ...C.error, lines: detail.message ? [String(detail.message)] : [], buttons: [['retry', C.retry]] };
  if (state === 'signed-out') return { ...C['signed-out'], lines: [], buttons: [['signIn', C.signIn]] };
  return null;
}

/** The solo choice under the sign-in (plain remake copy, no em-dashes). */
export const SOLO_COPY = {
  title: 'Or play solo',
  body: 'Your own scrap of Ur, saved in this browser. No account needed.',
  button: 'Play solo',
};

/**
 * Set when the player picks a character in this tab, so a reload goes straight in: the
 * character's id, or '*' (just signed in: whoever the site signed in). A reload signed in as
 * another character (another tab switched) shows the card again.
 */
export const CONTINUE_KEY = 'groddle-online-continue';

/** Whether this tab goes straight in as a character (the stored value, pure). */
export function continuesAs(stored, id) {
  const v = String(stored ?? '');
  return v === '*' || (v !== '' && v === String(Number(id) || ''));
}

function continuedHere(id) {
  try {
    return continuesAs(sessionStorage.getItem(CONTINUE_KEY), id);
  } catch {
    return false;
  }
}

/** Remembers the character this tab plays (true: whoever is signed in next), or forgets it (false). */
export function markContinued(on = true) {
  try {
    if (on === false) sessionStorage.removeItem(CONTINUE_KEY);
    else sessionStorage.setItem(CONTINUE_KEY, on === true ? '*' : String(Number(on) || '*'));
  } catch {
    // Private windows: the card shows again on a reload, nothing worse.
  }
}

/** The gate's words for each state (plain remake copy, no em-dashes). */
export const GATE_COPY = {
  checking: { title: 'Finding your account', body: ['Checking whether you are signed in…'] },
  'signed-out': {
    title: 'Play Groddle Afternoon',
    body: ['Sign in, or make a character, to share Ur with other players. Your character lives on the Groddle site, the same on every device.'],
  },
  choose: {
    title: 'Welcome back',
    body: ['Carry on with other players, or play your solo game.'],
  },
  'no-server': {
    title: 'Multiplayer needs the Groddle site',
    body: ['This copy of the game has no accounts behind it, so it can only play solo.'],
  },
  // Tiny Speck's own server-trouble page (the Juju Boss's one public job): Wayback glitch.com capture of
  // 2012-08-13, research/wayback/raw/glitchcom-locations-live/pages-census/GIFNU7T73U722U5-20120813184746.html 144-148.
  offline: {
    title: 'Oh no!',
    body: [
      'Oh dear, we seem to be having trouble talking to the game servers. Perhaps the bad joojoos have run amok.',
      "There's a good chance that the problem you're experiencing is intermittent. Wait a few seconds and then try again.",
    ],
  },
  // The administrators' console banned this account (groddle-afternoon-site src/AdminConsole.php).
  suspended: {
    title: 'Account suspended',
    body: ['This account is suspended.', 'It cannot play with others. Solo play in this browser still works.'],
  },
  // A new email's link (#email=<token>, js/account-forms.js emailLinkFrom): the answer's words follow the title.
  'email-changed': { title: EMAIL_LINK_COPY.changed.title, body: [] },
  'email-failed': { title: EMAIL_LINK_COPY.failed.title, body: [] },
  'load-failed': {
    title: 'Oh no!',
    body: [
      'Your character did not load: the site answered, but your multiplayer save could not be read. Perhaps the bad joojoos have run amok.',
      'Try again in a moment.',
    ],
  },
};

/** The gates that mean the servers are in trouble: the Juju Boss stands on them (assets/sprites/juju_boss, CC0). */
export const JUJU_BOSS_GATES = Object.freeze(['offline', 'load-failed']);

/** The start card's words for a login's characters (plain remake copy, no em-dashes). */
export const CHARACTER_COPY = Object.freeze({
  play: (name) => `Play as ${name}`,
  level: (n) => `Level ${n}`,
  fresh: 'Start a fresh character',
  back: 'Back to your characters',
  freshTitle: 'A fresh character',
  freshBody: 'A new Glitch on this account, starting from the beginning. Your other characters stay as they are.',
  nameLabel: 'Character name',
  nameHelp: FORM_COPY.signup.nameHelp,
  make: 'Make and play',
  cancel: 'Cancel',
  making: 'Making your character…',
  switching: (name) => `Switching to ${name}…`,
  tomorrow: 'You can make one new character a day. Try again tomorrow.',
  atLimit: (n) => `You have ${n} characters.`,
  // site src/Logins.php counted: a retired character keeps its place for its 30 day name hold.
  heldPlace: (n) => `You can have ${n} characters, and a retired one keeps its place for 30 days after you retire it.`,
  retired: 'Retired characters',
  restore: (name) => `Restore ${name}`,
  retire: 'Retire',
  retireLabel: (name) => `Retire ${name}`,
  retireAsk: (name) => `Retire ${name}? They'll be hidden from this list. You can bring them back from Retired characters. For 30 days their name stays theirs and they still count toward your ${CHARACTER_LIMIT} characters.`,
  retiring: (name) => `Retiring ${name}…`,
  failed: "That didn't work. Try again in a moment.",
});

/** The start card opened on its fresh character form (js/character-switcher.js Start a fresh character). */
export const FRESH_HASH = '#fresh';

/** The most characters a login has when the site does not say (Austin 2026-11-12). */
export const CHARACTER_LIMIT = 3;

function positiveId(id) {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * What the card offers for a groddle/v1/characters answer (pure): rows to play (the signed-in
 * character first, then the rest as the site lists them; retired ones apart), and whether a fresh
 * character can be made now, or the plain reason it cannot. With no answer (an older site, or it
 * failed) the card offers the signed-in character alone and no fresh one. A row is retirable when
 * the site says it is an extra character (first: false) and it is not the one signed in (Austin
 * 2026-11-12: never the first, never the one playing; the site checks again).
 * @returns {{ rows: Array<{ id, name, level, current, retirable }>, retired: Array<{ id, name, level, current, retirable }>, create: null | { can: boolean, note: string, limit: number } }}
 */
export function characterChoices(list, session) {
  const me = session?.player || null;
  const current = positiveId(list?.current) || positiveId(me?.id);
  const all = Array.isArray(list?.characters) ? list.characters.filter((c) => positiveId(c?.id) && typeof c.name === 'string' && c.name) : [];
  if (!all.length) {
    return { rows: me ? [{ id: positiveId(me.id), name: String(me.name || ''), level: null, current: true, retirable: false }] : [], retired: [], create: null };
  }
  const row = (c) => {
    const level = Math.floor(Number(c.level));
    const mine = positiveId(c.id) === current;
    return { id: positiveId(c.id), name: c.name, level: level > 0 ? level : null, current: mine, retirable: !mine && c.first === false && c.retired !== true, ...(typeof c.look === 'string' ? { look: c.look } : {}), ...(c.hood === true ? { hood: true } : {}), ...(positiveId(c.made) ? { made: positiveId(c.made) } : {}) };
  };
  const live = all.filter((c) => c.retired !== true).map(row);
  const limit = Number.isInteger(list.limit) && list.limit > 0 ? list.limit : CHARACTER_LIMIT;
  const can = list.canCreate === true;
  // The site's own reason (refusal) when it gives one; an older site: live characters at the
  // limit, then the one-a-day wait (nextCreateAt), then a retired character still holding its place.
  const reason = typeof list.refusal === 'string' ? list.refusal
    : live.length >= limit ? 'character_limit'
      : list.nextCreateAt ? 'character_daily' : 'character_limit';
  const note = can ? ''
    : reason === 'character_daily' ? CHARACTER_COPY.tomorrow
      : reason === 'character_limit' ? (live.length >= limit ? CHARACTER_COPY.atLimit(limit) : CHARACTER_COPY.heldPlace(limit))
        : reason === 'groddle_suspended' ? 'This account is suspended.' : CHARACTER_COPY.failed;
  return {
    rows: [...live.filter((r) => r.current), ...live.filter((r) => !r.current)],
    retired: all.filter((c) => c.retired === true).map(row),
    create: { can, note, limit },
  };
}

/** The words for a refused new character (account.createCharacter): the name's own words, the limit, or one a day. */
export function createRefusalText(r, limit = CHARACTER_LIMIT) {
  if (r?.status === 422 || r?.fields?.name) return String(r?.fields?.name || r?.message || CHARACTER_COPY.failed);
  if (r?.status === 409) return CHARACTER_COPY.heldPlace(limit);
  if (r?.status === 429) return CHARACTER_COPY.tomorrow;
  return String(r?.message || CHARACTER_COPY.failed);
}

/** The boot data the multiplayer store reads (js/save-store.js createMultiplayerSaveStore). */
export function bootDataFrom({ account, session, save, writer = '' }) {
  // #1792: reject null/malformed saves or non-zero versions missing playerState so enter()
  // stops at the load-failed gate instead of booting an existing player as Level 1 NEWXP_CLOUDS.
  if (!save || typeof save !== 'object' || !Number.isInteger(save.version) || save.version < 0) {
    throw new Error('The server did not send a valid multiplayer save');
  }
  const data = save.data;
  if (data && (data.kind !== 'groddle-multiplayer' || data.format !== 1)) {
    throw new Error('The server sent a save that is not a multiplayer save');
  }
  if (save.version > 0) {
    if (!data || !data.entries || typeof data.entries !== 'object' || typeof data.entries.playerState !== 'string' || !data.entries.playerState.trim()) {
      throw new Error('The server sent an incomplete multiplayer save');
    }
  } else if (data != null) {
    throw new Error('A new multiplayer save must not carry data');
  }
  const serverNow = Number.isFinite(Number(save.serverNow)) ? Number(save.serverNow) : null;
  const serverNowAt = serverNow != null
    ? (Number.isFinite(Number(save.serverNowAt)) ? Number(save.serverNowAt) : (typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : null))
    : null;
  return {
    saveUrl: `${account.urls.api}save`,
    nonceUrl: account.urls.nonce,
    nonce: account.nonce,
    version: save.version,
    updatedAt: save.updatedAt || null,
    serverNow,
    ...(serverNowAt != null ? { serverNowAt } : {}),
    entries: data?.entries && typeof data.entries === 'object' ? { ...data.entries } : {},
    // G737: the build that stored this save (js/save-store.js stops at once if it is newer than this page).
    ...(data?.build && typeof data.build === 'object' ? { build: { ...data.build } } : {}),
    player: session.player,
    writer,
    // G567: an administrator's game draws Delete line on channel lines (groups-feature); the site's route checks again.
    ...(session.admin === true ? { admin: true } : {}),
    ...(session.staffPlaque === true ? { staffPlaque: true } : {}),
    // Lane devlook: the site's word on the team's Patch Hoodie (js/patch-hoodie.js) and the team's /code (js/code-mode.js).
    ...(session.patchHoodie === true ? { patchHoodie: true } : {}),
    ...(session.team === true ? { team: true } : {}),
    // I838: clothes were given to this character (js/features/made-for-you-feature.js), so the tab shows without the Lab.
    ...(session.madeForYou === true ? { madeForYou: true } : {}),
    ...(session.testerLab === true ? { testerLab: true } : {}),
    ...(Number.isFinite(Number(session.testerPoints)) ? { testerPoints: Number(session.testerPoints) } : {}),
    ...(Number.isFinite(Number(session.testerTier)) ? { testerTier: Math.max(0, Math.min(5, Math.floor(Number(session.testerTier)))) } : {}),
    ...(session.architectPlaque === true ? { architectPlaque: true } : {}),
  };
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

/**
 * An extra character's Retire (Austin 2026-11-12): a small link beside its row opens a plain
 * confirmation in the card (never window.confirm); Retire <name> asks the site
 * (characters/{id}/retire), then onRetired() shows the card again with it under Retired
 * characters. A refusal is said in the site's own words, in the confirmation.
 */
function appendRetire(li, c, { account, busy, onRetired }) {
  li.classList.add('online-character-row');
  const open = el('button', { type: 'button', class: 'online-retire-open', 'aria-label': CHARACTER_COPY.retireLabel(c.name), 'aria-expanded': 'false', 'data-online-retire-open': String(c.id) }, CHARACTER_COPY.retire);
  const askId = `online-retire-ask-${c.id}`;
  const box = el('div', { class: 'online-retire-confirm', role: 'group', 'aria-labelledby': askId, 'data-online-retire-confirm': String(c.id) });
  box.hidden = true;
  const yes = el('button', { type: 'button', class: 'online-retire-yes', 'data-online-retire': String(c.id) }, CHARACTER_COPY.retireLabel(c.name));
  const no = el('button', { type: 'button', class: 'online-home online-retire-no' }, CHARACTER_COPY.cancel);
  const note = el('p', { class: 'online-retire-note', role: 'status', 'aria-live': 'polite', 'data-online-retire-note': '' });
  const actions = el('div', { class: 'online-retire-actions' });
  actions.append(yes, no);
  box.append(el('p', { id: askId, class: 'online-retire-ask' }, CHARACTER_COPY.retireAsk(c.name)), actions, note);
  const shut = () => {
    box.hidden = true;
    open.hidden = false;
    open.setAttribute('aria-expanded', 'false');
    note.textContent = '';
    delete note.dataset.tone;
    open.focus();
  };
  open.addEventListener('click', () => {
    open.hidden = true;
    open.setAttribute('aria-expanded', 'true');
    box.hidden = false;
    no.focus();
  });
  no.addEventListener('click', shut);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !yes.disabled) shut();
  });
  yes.addEventListener('click', async () => {
    busy(true);
    note.textContent = CHARACTER_COPY.retiring(c.name);
    delete note.dataset.tone;
    const r = await account.retireCharacter(c.id);
    if (r.ok) {
      onRetired?.(c.id);
      return;
    }
    busy(false);
    note.textContent = r.message || CHARACTER_COPY.failed;
    note.dataset.tone = 'bad';
    yes.focus();
  });
  li.append(open, box);
}

/**
 * The signed-in card's characters: a row each (Play as <name>, Level N; an extra one not signed
 * in has a small Retire), Start a fresh character (a name, then made and played) and, small, the
 * retired ones to restore. onPlay plays the signed-in one; onSwitched(id) boots again once the
 * site signed this browser in as another; onRetired() shows the card again after a retire.
 */
function appendCharacters(card, { account, session, characters, onPlay, onSwitched, onRetired, fresh: startFresh = false }) {
  const choices = characterChoices(characters, session);
  const status = el('p', { class: 'online-characters-status', role: 'status', 'aria-live': 'polite', 'data-online-characters-status': '' });
  const busy = (on) => {
    for (const b of card.querySelectorAll('button, input')) b.disabled = on;
  };
  const say = (text, bad = false) => {
    status.textContent = text;
    if (bad) status.dataset.tone = 'bad';
    else delete status.dataset.tone;
  };
  async function switchTo(id, name) {
    busy(true);
    say(CHARACTER_COPY.switching(name));
    const r = await account.playCharacter(id);
    if (r.ok) {
      onSwitched?.(id);
      return;
    }
    busy(false);
    say(r.message || CHARACTER_COPY.failed, true);
  }
  const list = el('ul', { class: 'online-characters', 'data-online-characters': '' });
  choices.rows.forEach((c, i) => {
    const b = el('button', { type: 'button', class: `${i === 0 ? 'online-play' : 'online-alt'} online-character`, 'data-online-character': String(c.id) });
    if (c.current) b.setAttribute('data-online-continue', '');
    b.append(el('span', { class: 'online-character-name' }, c.name ? CHARACTER_COPY.play(c.name) : 'Play'));
    // A space between: the button's name reads "Play as Ada Level 12" (the flex row drops it on screen).
    if (c.level) b.append(' ', el('span', { class: 'online-character-level' }, CHARACTER_COPY.level(c.level)));
    b.addEventListener('click', () => {
      if (c.current) {
        busy(true);
        onPlay?.();
      } else {
        switchTo(c.id, c.name);
      }
    });
    const li = el('li');
    li.append(b);
    if (c.retirable) appendRetire(li, c, { account, busy, onRetired });
    list.append(li);
  });
  card.append(list);
  if (choices.create) {
    const fresh = el('section', { class: 'online-fresh', 'data-online-fresh': '' });
    if (!choices.create.can) {
      fresh.append(el('p', { class: 'online-fresh-note', 'data-online-fresh-note': '' }, choices.create.note));
    } else {
      const open = el('button', { type: 'button', class: 'online-alt', 'data-online-new-character': '' }, CHARACTER_COPY.fresh);
      const form = el('form', { class: 'online-fresh-form', novalidate: '', 'data-online-fresh-form': '' });
      form.hidden = true;
      const input = el('input', { id: 'online-fresh-name', name: 'name', type: 'text', autocomplete: 'off', maxlength: '19', autocapitalize: 'words', spellcheck: 'false', required: '', 'aria-describedby': 'online-fresh-help online-fresh-error' });
      const error = el('span', { class: 'online-fresh-error', id: 'online-fresh-error', 'aria-live': 'polite', 'data-online-fresh-error': '' });
      const make = el('button', { type: 'submit', class: 'online-play' }, CHARACTER_COPY.make);
      const cancel = el('button', { type: 'button', class: 'online-home' }, CHARACTER_COPY.cancel);
      form.append(
        el('h3', {}, CHARACTER_COPY.freshTitle),
        el('p', {}, CHARACTER_COPY.freshBody),
        el('label', { for: 'online-fresh-name' }, CHARACTER_COPY.nameLabel),
        input,
        el('small', { id: 'online-fresh-help' }, CHARACTER_COPY.nameHelp),
        error,
        make,
        cancel,
      );
      const refuse = (text) => {
        error.textContent = text;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      };
      open.addEventListener('click', () => {
        open.hidden = true;
        form.hidden = false;
        input.focus();
      });
      cancel.addEventListener('click', () => {
        form.hidden = true;
        open.hidden = false;
        error.textContent = '';
        input.removeAttribute('aria-invalid');
        open.focus();
      });
      input.addEventListener('input', () => {
        error.textContent = '';
        input.removeAttribute('aria-invalid');
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = input.value.trim().replace(/\s+/g, ' ');
        const problem = characterNameProblem(name);
        if (problem) return refuse(problem);
        busy(true);
        say(CHARACTER_COPY.making);
        const made = await account.createCharacter(name);
        if (!made.ok) {
          busy(false);
          say('');
          return refuse(createRefusalText(made, choices.create.limit));
        }
        const id = positiveId(made.character?.id);
        if (!id) {
          busy(false);
          return say(CHARACTER_COPY.failed, true);
        }
        busy(false);
        await switchTo(id, String(made.character.name || name));
      });
      fresh.append(open, form);
      // The character chip's Start a fresh character (#fresh): the form open, ready for a name.
      if (startFresh) {
        open.hidden = true;
        form.hidden = false;
        queueMicrotask(() => input.focus());
      }
    }
    card.append(fresh);
  }
  card.append(status);
  return choices;
}

/** The retired characters, small, under the rest: each can come back (extras only, the site decides). */
function appendRetired(card, { account, choices, onChanged }) {
  if (!choices.retired.length) return;
  const box = el('details', { class: 'online-retired', 'data-online-retired': '' });
  box.append(el('summary', {}, CHARACTER_COPY.retired));
  const note = el('p', { class: 'online-characters-status', role: 'status', 'aria-live': 'polite' });
  for (const c of choices.retired) {
    const b = el('button', { type: 'button', class: 'online-home', 'data-online-restore': String(c.id) }, CHARACTER_COPY.restore(c.name));
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await account.restoreCharacter(c.id);
      if (r.ok) {
        onChanged?.();
        return;
      }
      b.disabled = false;
      note.textContent = r.message || CHARACTER_COPY.failed;
      note.dataset.tone = 'bad';
    });
    box.append(b);
  }
  box.append(note);
  card.append(box);
}

/** The characters standing on the loading screen, while they do (js/character-select.js). */
let select = null;
function clearSelect() {
  select?.close();
  select = null;
}

/** They have faded this long after a pick (style.css .is-chosen), so the tree never grows behind them. */
export const FADE_MS = 400;

/**
 * Everyone on the loading screen, to be picked by sight. False when that can't be shown (an older site with no
 * looks, a file that would not load, the fresh character's own address): the card does it then.
 */
async function chooseOnScene(gate, opts, loading) {
  const { account, session, characters, onPlay, onSwitched, onSignedOut } = opts;
  const choices = characterChoices(characters, session);
  if (location.hash === FRESH_HASH || !choices.rows.some((c) => typeof c.look === 'string')) return false;
  const place = characters.characters.map((c) => positiveId(c?.id));
  const card = (hash = '') => {
    if (hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
    showGate(gate, 'choose', { ...opts, onBack: async () => { if (!(await chooseOnScene(gate, opts, loading))) showGate(gate, 'choose', opts); } });
  };
  try {
    const { showCharacterSelect } = await loading;
    clearSelect();
    select = showCharacterSelect({
      // Everyone keeps their own place on the hill, whoever played last (the card lists that one first).
      rows: [...choices.rows].sort((x, y) => place.indexOf(x.id) - place.indexOf(y.id)),
      canCreate: choices.create?.can === true,
      soloHref: 'play/',
      loadMade: (id) => account.clothingMade(id),
      onFresh: () => card(FRESH_HASH),
      onManage: () => card(),
      onSignOut: async () => {
        markContinued(false);
        try { await account.signOut(); } finally { onSignedOut(); }
      },
      play: async (c) => {
        const faded = new Promise((resolve) => { setTimeout(resolve, FADE_MS); });
        if (!c.current) {
          const r = await account.playCharacter(c.id).catch(() => null);
          if (!r?.ok) return r?.message || CHARACTER_COPY.failed;
        }
        await faded;
        if (c.current) onPlay(); else onSwitched(c.id);
        return '';
      },
    });
  } catch (err) {
    console.warn('[online] choosing on the loading screen failed', err);
    clearSelect();
    return false;
  }
  gate.dataset.online = 'choose';
  document.body.classList.add('online-scene');
  return true;
}

function showGate(gate, state, { account, onSignedIn, onSignedOut = onSignedIn, session = null, onPlay = null, characters = null, onSwitched = null, onRefresh = null, onBack = null, message = '' }) {
  const copy = GATE_COPY[state] || GATE_COPY.checking;
  gate.dataset.online = state;
  // While it only checks, or once somebody was picked, the loading screen stands alone; any other state is a card over it.
  document.body.classList.toggle('online-scene', state === 'checking');
  if (state !== 'checking') clearSelect();
  const card = gate.querySelector('.card');
  const keep = card.querySelector('img');
  card.replaceChildren(...(keep ? [keep] : []));
  const name = session?.player?.name || '';
  card.append(el('h2', {}, state === 'choose' && name ? `${copy.title}, ${name}` : copy.title));
  if (JUJU_BOSS_GATES.includes(state)) card.prepend(el('div', { class: 'online-boss', role: 'img', 'aria-label': 'The Juju Boss, shaking both fists' }));
  for (const line of copy.body) card.append(el('p', {}, line));
  if (state === 'choose') {
    // One row per character (the signed-in one alone when the site has no list), then a fresh one.
    const fresh = location.hash === FRESH_HASH;
    if (fresh) history.replaceState(history.state, '', location.pathname + location.search);
    const choices = appendCharacters(card, { account, session, characters, onPlay, onSwitched, onRetired: onRefresh, fresh });
    if (onBack) {
      const back = el('button', { type: 'button', class: 'online-home', 'data-online-back': '' }, CHARACTER_COPY.back);
      back.addEventListener('click', onBack);
      card.append(back);
    }
    card.append(el('a', { class: 'online-alt', href: 'play/', 'data-online-solo': '' }, SOLO_COPY.button));
    const out = el('button', { type: 'button', class: 'online-home online-signout', 'data-online-signout': '' }, name ? `Not ${name}? Sign out` : 'Sign out');
    out.addEventListener('click', async () => {
      out.disabled = true;
      markContinued(false);
      try {
        await account.signOut();
      } finally {
        onSignedOut();
      }
    });
    card.append(out);
    appendRetired(card, { account, choices, onChanged: onRefresh });
    return;
  }
  if (state === 'signed-out') {
    const host = el('div', { class: 'online-account' });
    card.append(host);
    // A link from the site can open the gate on New player (/play/online/#new); a reset email opens it on a new
    // password; a sign-up email (#verify=<token>) finishes the character.
    mountAccountForms(host, { account, start: location.hash === '#new' ? 'signup' : 'signin', reset: resetLinkFrom(location.hash), verify: verifyLinkFrom(location.hash), onSignedIn });
  }
  if (state === 'suspended') {
    const out = el('button', { type: 'button', class: 'online-home online-signout', 'data-online-signout': '' }, 'Sign out');
    out.addEventListener('click', async () => {
      out.disabled = true;
      markContinued(false);
      try {
        await account.signOut();
      } finally {
        onSignedOut();
      }
    });
    card.append(out);
  }
  if (state === 'email-changed' || state === 'email-failed') {
    card.append(el('p', { 'data-online-email-said': '' }, message));
    const next = el('button', { type: 'button', class: 'online-play', 'data-online-email-next': '' }, EMAIL_LINK_COPY.next);
    next.addEventListener('click', () => onSignedIn());
    card.append(next);
    return;
  }
  if (state === 'offline' || state === 'load-failed') {
    const retry = el('button', { type: 'button', class: 'online-play', 'data-online-retry': '' }, 'Try again');
    retry.addEventListener('click', () => location.reload());
    card.append(retry);
  }
  if (state === 'signed-out') {
    const solo = el('section', { class: 'online-solo', 'aria-labelledby': 'online-solo-title' });
    solo.append(el('h3', { id: 'online-solo-title' }, SOLO_COPY.title), el('p', {}, SOLO_COPY.body), el('a', { class: 'online-alt', href: 'play/', 'data-online-solo': '' }, SOLO_COPY.button));
    card.append(solo);
  } else if (state !== 'checking') {
    card.append(el('a', { class: 'online-play', href: 'play/', 'data-online-solo': '' }, SOLO_COPY.button));
  }
  if (state !== 'checking') card.append(el('a', { class: 'online-home', href: './' }, 'Back to Groddle Afternoon'));
}

/** A save taking longer than this shows "Saving…"; a routine autosave stays "Saved" (Austin 2026-10-28). */
export const SAVING_SHOWN_AFTER_MS = 1500;

/**
 * The quiet states: the wait before an autosave and a quick save read as Saved. Problems
 * (offline, not saved, a conflict, signed out) show at once.
 */
export function pillStateFor(state, { slow = false } = {}) {
  if (state === 'pending') return 'saved';
  if (state === 'saving') return slow ? 'saving' : 'saved';
  return state || 'saved';
}

function mountSavePill(player) {
  const who = player?.name ? `Playing as ${player.name}` : 'Multiplayer';
  const pill = el('div', { id: 'save-pill', class: 'save-pill', role: 'status', 'aria-live': 'polite', 'data-state': 'saved' });
  // In the pack only the cloud shows (its dot is the state) and the words are its tooltip: words
  // that changed length ("Saved", "Saving…") made the whole pack row change width (Austin 2026-10-30).
  // The cloud is a button: in multiplayer it opens Your characters (js/character-switcher.js, Austin 2026-11-12).
  const cloud = el('button', { type: 'button', class: 'save-pill-btn' });
  const icon = el('span', { class: 'save-pill-icon', 'aria-hidden': 'true' });
  icon.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z"/></svg>';
  cloud.append(icon);
  pill.append(cloud, el('span', { class: 'save-pill-who' }, who), el('span', { class: 'save-pill-state' }, PILL_TEXT.saved));
  const tip = (text) => {
    pill.dataset.tip = `${who} · ${text}`;
    cloud.setAttribute('aria-label', pill.dataset.tip);
  };
  tip(PILL_TEXT.saved);
  // In the pack's own corner under its hint, so it never covers the slots and the award and
  // new-day screens cover it with the rest of the game; the window's corner when there is no pack.
  const hint = document.querySelector('.pack-hint');
  const row = document.getElementById('pack-row');
  if (row && hint?.parentNode === row) {
    // The one-row pack: the cloud is the row's last button, beside search (Austin 2026-10-30).
    row.insertBefore(pill, hint);
    pill.classList.add('in-pack', 'in-row');
  } else if (hint?.parentNode) {
    const side = el('div', { class: 'pack-side' });
    hint.parentNode.insertBefore(side, hint);
    side.append(hint, pill);
    pill.classList.add('in-pack');
  } else {
    document.body.append(pill);
  }
  let shown = 'saved';
  let slowTimer = 0;
  const show = (s) => {
    if (s === shown) return;
    shown = s;
    // Elsewhere looks like a conflict in the pack (its words show, not just the cloud).
    // Held (G737) shows red like a refused save; the game's own card says why.
    // Stuck (906b) keeps offline's red: only its words differ.
    pill.dataset.state = s === 'elsewhere' ? 'conflict' : s === 'held' ? 'error' : s === 'outdated' ? 'signed-out' : s === 'stuck' ? 'offline' : s;
    // A conflict or an ended session needs the player: the words become the way out.
    // Reloading /play/online/ shows the gate's sign-in when the session is gone.
    const href = s === 'conflict' || s === 'signed-out' || s === 'outdated' ? location.pathname : '';
    const text = pillWords(s);
    tip(text);
    pill.lastChild.replaceWith(href ? el('a', { class: 'save-pill-state', href }, text) : el('span', { class: 'save-pill-state' }, text));
  };
  const alert = mountSaveAlert();
  const lagCard = mountSaveLagCard();
  // #906: the save state and how far behind it is decide the cloud together.
  let state = 'saved';
  let lag = 'ok';
  let slowSaving = false;
  let detail = {};
  const showAll = () => {
    show(pillStateForLag(state, lag, { slow: slowSaving, offline: reallyOffline(detail) }));
    lagCard(lagCardShown(state, lag));
  };
  window.addEventListener('groddle:save-state', (e) => {
    state = e.detail?.state || 'saved';
    detail = e.detail || {};
    clearTimeout(slowTimer);
    slowSaving = false;
    if (state === 'saving') {
      slowTimer = setTimeout(() => {
        slowSaving = true;
        showAll();
      }, SAVING_SHOWN_AFTER_MS);
    }
    showAll();
    alert(state, e.detail || {});
  });
  window.addEventListener(SAVE_LAG_EVENT, (e) => {
    lag = e.detail?.lag || 'ok';
    showAll();
  });
  // The browser going off or back on line changes which words a failing save shows (906b).
  window.addEventListener('offline', showAll);
  window.addEventListener('online', showAll);
}

/** #906: the quiet card while the game is not saving but keeps trying; it never takes a click. */
function mountSaveLagCard() {
  const box = el('section', { class: 'save-lag', role: 'status', 'aria-live': 'polite', 'data-save-lag-card': '' });
  box.append(el('p', {}, SAVE_LAG_COPY.card));
  box.hidden = true;
  document.body.append(box);
  return (shown) => {
    box.hidden = !shown;
  };
}

/** The card over the game while the save is stopped; its buttons answer the store (groddle:save-choice) or reload. */
function mountSaveAlert() {
  const box = el('section', { class: 'save-alert', role: 'alertdialog', 'aria-live': 'assertive', 'aria-labelledby': 'save-alert-title', 'data-save-alert': '' });
  box.hidden = true;
  document.body.append(box);
  return (state, detail) => {
    const said = saveAlertFor(state, detail);
    box.hidden = !said;
    box.dataset.state = said ? state : '';
    if (!said) {
      box.replaceChildren();
      return;
    }
    const buttons = el('div', { class: 'save-alert-buttons' });
    for (const [choice, label] of said.buttons) {
      const b = el('button', { type: 'button', [`data-save-${choice === 'signIn' ? 'signin' : choice}`]: '' }, label);
      b.addEventListener('click', () => {
        if (choice === 'load' || choice === 'signIn' || choice === 'choose') {
          // Choose a character: this tab forgets its character, so the reload shows the card.
          if (choice === 'choose') markContinued(false);
          location.reload();
          return;
        }
        for (const x of buttons.querySelectorAll('button')) x.disabled = true;
        window.dispatchEvent(new CustomEvent('groddle:save-choice', { detail: { choice } }));
      });
      buttons.append(b);
    }
    box.replaceChildren(el('h2', { id: 'save-alert-title' }, said.title), el('p', {}, said.body), ...said.lines.map((l) => el('p', { class: 'save-alert-note' }, l)), buttons);
  };
}

/**
 * PURE (#1831): whether signing in this way (js/account-forms.js `how`) asks which character to play, as opening the page
 * signed in does. A new player's sign-up and its link have only the one they just named.
 */
export function signInAsks(how) {
  return how === 'signin' || how === 'google' || how === 'reset';
}

async function boot({ account = createMinnAccountCore({ baseUri: document.baseURI }), justSignedIn = false } = {}) {
  const gate = document.getElementById('online-gate');
  const script = document.getElementById('online-boot');
  // Signed in from the gate's forms: the same steps again, now with a session: straight into the game, unless the
  // login has more than one character to choose from (#1831: it always walked in as the last one played).
  // A sign-up link is spent once used: it leaves the address bar before the gate looks at it again.
  const onSignedIn = (r) => {
    const asks = signInAsks(r?.how);
    markContinued(!asks);
    if (verifyLinkFrom(location.hash)) history.replaceState(history.state, '', location.pathname);
    boot({ justSignedIn: asks });
  };
  const onSignedOut = () => { boot(); };
  showGate(gate, 'checking', { account, onSignedIn });
  const session = await quietSession(account);
  // A new email's link: confirmed once (the session's nonce in hand, so a browser playing one of the login's
  // characters stays signed in), the link leaves the address bar, and Continue carries on as usual.
  const emailLink = emailLinkFrom(location.hash);
  if (emailLink) {
    gate.querySelector('.card p')?.replaceChildren(EMAIL_LINK_COPY.checking);
    const { outcome, message } = emailLinkOutcome(await account.confirmEmail(emailLink).catch(() => null));
    history.replaceState(history.state, '', location.pathname);
    showGate(gate, `email-${outcome}`, { account, onSignedIn: () => boot({ account }), message });
    return;
  }
  const state = gateFor(session);
  // A sign-up link opened in a browser signed in already (as anyone): the link still finishes its character.
  if (state === 'ready' && verifyLinkFrom(location.hash)) {
    showGate(gate, 'signed-out', { account, onSignedIn });
    return;
  }
  if (state !== 'ready') {
    showGate(gate, state, { account, onSignedIn });
    return;
  }
  if (await suspendedNow(account)) {
    markContinued(false);
    showGate(gate, 'suspended', { account, onSignedIn, onSignedOut, session });
    return;
  }
  // Every call from here names this character (js/character-guard.js).
  account.useCharacter(session.player?.id);
  // Signed in already: a character to play, a fresh one or Play solo, once a tab (and again when another tab switched).
  if (!continuedHere(session.player?.id)) {
    // Its code comes while the site is asked who there is to choose from.
    const loading = import('./character-select.js?v=e3ed1d77');
    loading.catch(() => {});
    const characters = await account.characters({ looks: true }).catch(() => null);
    if (justSignedIn && characterChoices(characters, session).rows.length < 2) {
      await enter(gate, script, account, session, onSignedIn);
      return;
    }
    const opts = {
      account,
      onSignedIn,
      onSignedOut,
      session,
      characters,
      onPlay: () => { markContinued(session.player?.id); enter(gate, script, account, session, onSignedIn); },
      // The site signed this browser in as another character: boot again as that one, with the nonce in hand.
      onSwitched: (id) => { markContinued(id); boot({ account }); },
      onRefresh: () => { boot({ account }); },
    };
    if (!(await chooseOnScene(gate, opts, loading))) showGate(gate, 'choose', opts);
    return;
  }
  await enter(gate, script, account, session, onSignedIn);
}

/** How long the page waits on the page before's last write (a hung site must not hold the game). */
export const HANDOFF_WAIT_MS = 6000;

/**
 * A reload: the last write of the page before in this tab goes in before this page reads, so its
 * last seconds are in the copy this page loads, however late its own keepalive lands (ticket 21).
 */
export async function deliverHandoff(account, player, { scope = globalThis, waitMs = HANDOFF_WAIT_MS } = {}) {
  const handoff = takeHandoff({ scope, player });
  if (!handoff) return null;
  let ctrl = null;
  try { ctrl = typeof AbortController === 'function' ? new AbortController() : null; } catch { ctrl = null; }
  let timer;
  try {
    return await Promise.race([
      account.deliverHandoff(handoff.body, ctrl ? { signal: ctrl.signal } : undefined).catch(() => null),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          try { ctrl?.abort(); } catch { /* gone */ }
          resolve(null);
        }, waitMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * WEATHER (#796): the weather preview is solo only, never in the multiplayer game (Austin
 * 2026-11-29). game.js reads GRODDLE_WEATHER before it would load the weather preview; this page
 * sets it to 'off' (not writable) before game.js is added, on top of the stripped query.
 */
export function holdWeatherOff(scope = globalThis) {
  try {
    Object.defineProperty(scope, 'GRODDLE_WEATHER', { value: 'off', writable: false, configurable: false, enumerable: true });
  } catch {
    // Already defined (a second boot): it stays 'off'.
  }
  return scope.GRODDLE_WEATHER;
}

/**
 * H5: re-strip location.search right before loading game.js on live multiplayer
 * (non-local hosts), closing the window where history.replaceState could add QA
 * query params after #mode-entry ran while the sign-in gate was open.
 */
export function stripOnlineSearch(scope = globalThis) {
  const loc = scope?.location;
  if (!loc?.search) return false;
  if (isLocalHost(loc.hostname)) return false;
  const clean = `${loc.pathname || ''}${loc.hash || ''}`;
  try {
    scope.history?.replaceState?.(scope.history.state, '', clean);
    return true;
  } catch {
    return false;
  }
}

/** Loads the signed-in player's save, then the game. */
async function enter(gate, script, account, session, onSignedIn) {
  if (gate?.dataset?.entering === '1') return;
  if (gate?.dataset) gate.dataset.entering = '1';
  let save;
  // This page's name on the save: another tab playing this character saves and stands down first
  // (js/save-claim.js), then the read claims the save for this page (MultiplayerSave.php).
  const writer = newWriterId();
  try {
    await deliverHandoff(account, session.player?.id);
    await claimCharacter({ player: session.player?.id, writer });
    save = await account.multiplayerSave({ writer });
    window.GRODDLE_MP_BOOT = bootDataFrom({ account, session, save, writer });
    // The character's settings onto this device before any game module reads them (js/synced-prefs.js).
    applyBootPrefs(window.GRODDLE_MP_BOOT);
    markContinued(session.player?.id);
  } catch (err) {
    if (gate?.dataset) delete gate.dataset.entering;
    console.warn('[online] save did not load', err);
    const gateKind = err?.status === 401 ? 'signed-out' : err?.code === 'groddle_suspended' ? 'suspended' : 'load-failed';
    if (gateKind === 'load-failed') {
      const msg = String(err?.message || 'Save did not load');
      const invalid = /valid multiplayer save|incomplete multiplayer save|must not carry data/i.test(msg);
      reportSaveErrorViaAccount(account, {
        kind: invalid ? 'boot_invalid_save' : 'boot_load_failed',
        status: Number(err?.status) || 0,
        code: String(err?.code || err?.name || ''),
        message: msg,
        version: Number.isInteger(save?.version) ? save.version : 0,
        build: String(script?.dataset?.build || ''),
        detail: {
          online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
          device: String(globalThis.GRODDLE_DEVICE || ''),
        },
      });
    }
    showGate(gate, gateKind, { account, onSignedIn, onSignedOut: () => { boot(); } });
    return;
  }
  gate.hidden = true;
  gate.dataset.online = 'ready';
  clearSelect();
  document.body.classList.remove('online-gated', 'online-scene');
  mountSavePill(session.player);
  // The reset key is spent once signed in: it leaves the address bar too.
  if (location.hash === '#new' || location.hash.startsWith('#reset=') || location.hash.startsWith('#verify=')) history.replaceState(history.state, '', location.pathname);
  stripOnlineSearch(window);
  holdWeatherOff(window);
  const game = document.createElement('script');
  game.type = 'module';
  game.src = script.dataset.game;
  document.body.append(game);
}

if (typeof document !== 'undefined' && document.getElementById('online-boot')) {
  boot();
  // A reset or sign-up link opened in a tab already on the gate changes only the hash: show its form.
  window.addEventListener('hashchange', () => {
    if (document.getElementById('online-gate')?.dataset.online === 'signed-out' && (resetLinkFrom(location.hash) || verifyLinkFrom(location.hash) || emailLinkFrom(location.hash))) boot();
  });
}
