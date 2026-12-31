/**
 * What stands beside a player's name in chat and in the lists of people (Austin 2026-12-30), in the game
 * and on the website's /chat/:
 *
 * - THE TEAM MARK (I1008): "Team", for the characters the site says run the game (the site's NameColour.php
 *   team(), by the account and never by a name). Nobody can wear it by writing it: it is only ever drawn here.
 * - A FEW WORDS OF STATUS (I1346): "cooking", "looking for help with the tower". The player writes them on the
 *   Buddies list and picks how long they stay; they show in Buddies and in who is around, and end by themselves.
 *   The site keeps and filters them (StatusWords.php) and the server tells a change at once (status_words.go).
 *
 * - THE GLOBE: said from the website, not from inside the game.
 *
 * Ours: Glitch had none of them. Words are drawn as text, never as markup.
 */

const listeners = new Set();
const tell = () => { for (const fn of [...listeners]) fn(); };

/** fn() after a mark or a status changed. Returns how to stop. */
export function onNameMarks(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// —— The Team mark ——

let team = new Set();
let teamLabels = new Map();

export const TEAM_TEXT = Object.freeze({ mark: 'Team', tip: 'On the team that runs the game', devTip: 'Game developer' });

export function setTeam(ids, labels = null) {
  team = new Set((Array.isArray(ids) ? ids : []).map(Number).filter((id) => id > 0));
  teamLabels = new Map();
  if (labels && typeof labels === 'object') {
    for (const [k, v] of Object.entries(labels)) {
      const id = Number(k);
      const label = typeof v === 'string' ? v.trim() : '';
      if (id > 0 && label) teamLabels.set(id, label);
    }
  }
  tell();
}

export const isTeam = (id) => team.has(Number(id));

export const teamLabel = (id) => teamLabels.get(Number(id)) || TEAM_TEXT.mark;

/** The mark's node, or null for a player who is not on the team. */
export function teamMark(id, doc = document) {
  if (!isTeam(id)) return null;
  const label = teamLabel(id);
  const s = doc.createElement('span');
  s.setAttribute('class', 'team-mark');
  s.setAttribute('title', label === 'Dev' ? TEAM_TEXT.devTip : TEAM_TEXT.tip);
  s.textContent = label;
  return s;
}

// —— Said on the website ——

export const WEB_MARK = Object.freeze({
  tip: 'Said on the website',
  // A plain little globe (Austin 2026-12-30, in place of "(web)"). The site's CommunityPages.php has the same one, for
  // a page without scripts.
  svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.2"/><path d="M8 1.8c-3.4 3.4-3.4 9 0 12.4M8 1.8c3.4 3.4 3.4 9 0 12.4M2 8h12"/></svg>',
});

/** The mark beside the name of a line said on the website's /chat/ (the server's webchat.go). */
export function webMark(doc = document) {
  const s = doc.createElement('span');
  s.setAttribute('class', 'web-mark');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', WEB_MARK.tip);
  s.setAttribute('title', WEB_MARK.tip);
  s.innerHTML = WEB_MARK.svg;
  return s;
}

// —— Status words ——

/** The longest status (StatusWords::MAX), and the hours it may stay (StatusWords::HOURS). */
export const STATUS_MAX = 60;
export const STATUS_HOURS = Object.freeze([[1, 'For an hour'], [4, 'For 4 hours'], [24, 'For a day']]);

export const STATUS_TEXT = Object.freeze({
  set: 'Set a status',
  change: 'Change',
  label: 'Your status',
  hint: 'A few words beside your name',
  long: 'How long it stays',
  save: 'Save',
  clear: 'Clear',
  cancel: 'Cancel',
  yours: (words) => `Your status: ${words}`,
  saved: 'Your status is set.',
  cleared: 'Your status is gone.',
  failed: 'That didn\'t save. Try again in a moment.',
});

const words = new Map(); // player id -> { text, until }
let timer = null;

/** The next one to end, taken away when it does. */
function wait() {
  clearTimeout(timer);
  timer = null;
  const now = Date.now();
  const next = Math.min(...[...words.values()].map((w) => w.until));
  if (!Number.isFinite(next)) return;
  timer = setTimeout(() => {
    for (const [id, w] of words) if (w.until <= Date.now()) words.delete(id);
    wait();
    tell();
  }, Math.min(Math.max(next - now, 0) + 250, 2 ** 31 - 1));
  timer?.unref?.();
}

function put(id, w) {
  const text = typeof w?.text === 'string' ? w.text.slice(0, STATUS_MAX) : '';
  if (!(Number(id) > 0)) return;
  if (text && Number(w.until) > Date.now()) words.set(Number(id), { text, until: Number(w.until) });
  else words.delete(Number(id));
}

/** Every status there is: { "<player id>": { text, until } }. */
export function setStatusWords(all) {
  words.clear();
  for (const [id, w] of Object.entries(all || {})) put(id, w);
  wait();
  tell();
}

/** One player's changed; '' takes it away. */
export function setStatusWord(id, text, until) {
  put(id, { text, until });
  wait();
  tell();
}

/** A player's status now, '' for none. */
export function statusWord(id) {
  const w = words.get(Number(id));
  return w && w.until > Date.now() ? w.text : '';
}

/** The status under a name in a list, or null. */
export function statusNode(id, doc = document) {
  const text = statusWord(id);
  if (!text) return null;
  const s = doc.createElement('span');
  s.setAttribute('class', 'status-words');
  s.textContent = text;
  return s;
}

/**
 * Your own, over the Buddies list: what it is and a button; the button opens a small form in its place.
 * `mine()` is your id, `save(text, hours)` keeps it and answers what to say when it did not. One node, kept by
 * the list over its redraws, so what is being typed stays.
 */
export function statusControl({ mine, save, doc = document, className = '' }) {
  const make = (tag, attrs = {}, text = '') => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };
  const box = make('div', { class: `status-own ${className}`.trim(), 'data-status-own': '' });
  const said = make('small', { class: 'status-said', role: 'status' });
  const view = make('div', { class: 'status-view' });
  const now = make('span', { class: 'status-words' });
  const open = make('button', { type: 'button', class: 'status-btn', 'data-status-open': '', 'aria-expanded': 'false' });
  view.append(now, open);
  const form = make('form', { class: 'status-form', 'data-status-form': '', 'aria-label': STATUS_TEXT.label });
  const field = make('input', { type: 'text', class: 'status-field', maxlength: String(STATUS_MAX), autocomplete: 'off', placeholder: STATUS_TEXT.hint, 'aria-label': STATUS_TEXT.label });
  const hours = make('select', { class: 'status-hours', 'aria-label': STATUS_TEXT.long });
  for (const [h, label] of STATUS_HOURS) hours.append(make('option', { value: String(h) }, label));
  hours.value = '4';
  const ok = make('button', { type: 'submit', class: 'status-btn' }, STATUS_TEXT.save);
  const clear = make('button', { type: 'button', class: 'status-btn', 'data-status-clear': '' }, STATUS_TEXT.clear);
  const back = make('button', { type: 'button', class: 'status-btn' }, STATUS_TEXT.cancel);
  form.append(field, hours, ok, clear, back);
  form.hidden = true;
  box.append(view, form, said);

  function draw() {
    const text = statusWord(mine());
    now.textContent = text;
    now.hidden = !text;
    open.textContent = text ? STATUS_TEXT.change : STATUS_TEXT.set;
    if (text) open.setAttribute('aria-label', `${STATUS_TEXT.change}. ${STATUS_TEXT.yours(text)}`);
    else open.removeAttribute('aria-label');
    clear.hidden = !text;
  }
  function show(on) {
    form.hidden = !on;
    view.hidden = on;
    open.setAttribute('aria-expanded', String(on));
    if (on) {
      field.value = statusWord(mine());
      field.focus?.();
      field.select?.();
    } else open.focus?.();
  }
  async function keep(text) {
    ok.disabled = true;
    clear.disabled = true;
    const wrong = await save(text, Number(hours.value) || 4);
    ok.disabled = false;
    clear.disabled = false;
    said.textContent = wrong || (text ? STATUS_TEXT.saved : STATUS_TEXT.cleared);
    if (wrong) return;
    draw();
    show(false);
  }
  open.addEventListener('click', () => { said.textContent = ''; show(true); });
  back.addEventListener('click', () => show(false));
  clear.addEventListener('click', () => keep(''));
  form.addEventListener('submit', (e) => {
    e.preventDefault?.();
    e.stopPropagation?.();
    keep(String(field.value || '').trim());
  });
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault?.();
    e.stopPropagation?.();
    show(false);
  });
  draw();
  return { node: box, draw };
}
