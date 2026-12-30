/**
 * Pins and polls in chat (I1345, Austin 2026-12-30: "Pins by the team in channels and by officers in groups.
 * Polls by anybody in a group, and by the team in channels"), in the game's Social drawer and on the website's
 * /chat/. The site keeps them and decides who may (groddle-afternoon-site src/ChatExtras.php); the realtime
 * server tells a change at once (chat_tell.go: chat_pins, chat_poll). Ours: Glitch's chat had neither.
 *
 * A poll is a line of the chat (an older game shows its words); here its card is drawn in the line's place.
 *
 * createExtras({ ask, me, changed, hidden, say, drawText, doc }):
 *   ask(what, chat, ...)   the site's calls (EXTRA_CALLS below) -> { ok, data, message }
 *   changed(chat)          its pins, or whether it has some poll, are different: draw the chat again
 *   hidden(id)             a player you block
 *   say(text)              tells you something went wrong
 *   drawText(node, text)   the words of a line, with their links
 * A chat is named as the drawer names it: 'global', 'help', 'trade', 'group:5'.
 */

export const EXTRAS_TEXT = Object.freeze({
  pins: (n) => (n === 1 ? '1 pinned' : `${n} pinned`),
  pin: 'Pin',
  pinTip: 'Keep this line at the top of the chat.',
  unpin: 'Unpin',
  poll: 'Poll',
  pollTip: 'Ask everybody here a question',
  question: 'Your question',
  answer: (i) => `Answer ${i}`,
  more: 'Add an answer',
  multi: 'More than one answer',
  long: 'How long it stays open',
  hours: Object.freeze([[1, 'For an hour'], [24, 'For a day'], [72, 'For 3 days'], [168, 'For a week']]),
  start: 'Start the poll',
  cancel: 'Cancel',
  close: 'Close the poll',
  votes: (n) => (n === 1 ? '1 player voted' : `${n} players voted`),
  many: 'Pick as many as you like',
  closed: 'Closed',
  closes: (ms) => {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return `Closes in ${m === 1 ? 'a minute' : `${m} minutes`}`;
    const h = Math.round(m / 60);
    if (h < 48) return `Closes in ${h === 1 ? 'an hour' : `${h} hours`}`;
    return `Closes in ${Math.round(h / 24)} days`;
  },
  failed: 'That didn\'t work. Try again in a moment.',
});

export const POLL_OPTIONS_MAX = 6;
export const POLL_QUESTION_MAX = 160;
export const POLL_OPTION_MAX = 60;

/** PURE: the site's name for a chat of the drawer, '' for one with no pins and polls (Local, an IM, a party). */
export function extrasKey(chat) {
  const m = /^group:(\d+)$/.exec(String(chat || ''));
  return m ? `group-${m[1]}` : ['global', 'help', 'trade'].includes(chat) ? chat : '';
}

/** PURE: what a press on answer `i` makes of your choices. */
export function pressed(mine, i, multi) {
  if (mine.includes(i)) return mine.filter((x) => x !== i);
  return multi ? [...mine, i].sort((a, b) => a - b) : [i];
}

const PIN_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M5 1h6v1.6L10 4v3.4l2.6 2.4V11H8.8v3.4L8 16l-.8-1.6V11H3.4V9.8L6 7.4V4L5 2.6z"/></svg>';

export function createExtras({ ask, me = () => 0, changed: redraw = () => {}, hidden = () => false, say = () => {}, drawText = (n, t) => { n.append(t); }, doc = document } = {}) {
  /** chat -> { pins, polls: Map(lid -> poll), can, state: ''|'wait'|'done', open } */
  const chats = new Map();
  /** The cards on the page: { chat, lid, node }. */
  const cards = new Set();
  const changed = (chat) => {
    of(chat).rev += 1;
    redraw(chat);
  };

  /** The chat a line with a poll is in, '' for none (line ids are the server's, one count for every chat). */
  const pollIn = (rk) => {
    const lid = Number(/^l:(\d+)$/.exec(String(rk || ''))?.[1]);
    if (lid) for (const [chat, c] of chats) if (c.polls.has(lid)) return [chat, lid];
    return null;
  };
  const of = (chat) => {
    if (!chats.has(chat)) chats.set(chat, { pins: [], polls: new Map(), can: {}, state: '', open: false, rev: 0 });
    return chats.get(chat);
  };
  const el = (tag, attrs = {}, text = '') => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== false && v !== null) n.setAttribute(k, v === true ? '' : String(v));
    if (text !== '') n.textContent = String(text);
    return n;
  };
  const button = (label, attrs, run) => {
    const b = el('button', { type: 'button', ...attrs }, label);
    // The keyboard stays in the world after a click, as with the drawer's other small buttons.
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) e.preventDefault?.(); });
    b.addEventListener('click', run);
    return b;
  };
  async function call(what, chat, ...rest) {
    let r;
    try {
      r = await ask(what, extrasKey(chat), ...rest);
    } catch (e) {
      r = { ok: false, message: e?.message };
    }
    if (!r?.ok && what !== 'load') say(r?.message || EXTRAS_TEXT.failed);
    return r?.ok ? r.data || {} : null;
  }

  function takePoll(chat, poll) {
    if (!poll?.lid || !Array.isArray(poll.options)) return;
    const c = of(chat);
    const was = c.polls.get(poll.lid);
    c.polls.set(poll.lid, { ...poll, mine: poll.mine || was?.mine || [] });
    if (!was) changed(chat);
    for (const card of [...cards]) {
      if (card.node.isConnected === false && card.seen) cards.delete(card);
      else if (card.chat === chat && card.lid === poll.lid) drawCard(card);
    }
  }

  /** What the chat has: asked for once, and again after `stale()`. */
  async function show(chat) {
    if (!extrasKey(chat)) return;
    const c = of(chat);
    if (c.state) return;
    c.state = 'wait';
    const r = await call('load', chat);
    if (!r) {
      c.state = 'none'; // an older site, or one away: not asked again until the connection is new
      return;
    }
    c.state = 'done';
    c.can = r.can || {};
    c.pins = Array.isArray(r.pins) ? r.pins : [];
    for (const p of r.polls || []) takePoll(chat, p);
    changed(chat);
  }

  function drawCard(card) {
    const p = chats.get(card.chat)?.polls.get(card.lid);
    if (!p) return;
    const at = doc.activeElement && card.node.contains?.(doc.activeElement) ? doc.activeElement.getAttribute('data-poll-at') : null;
    const left = p.closes - Date.now();
    const closed = p.closed || left <= 0;
    const most = Math.max(1, p.voters);
    const parts = [el('span', { class: 'chat-poll-q' }, p.q)];
    p.options.forEach((text, i) => {
      const n = p.n[i] || 0;
      const mine = p.mine.includes(i);
      const row = button('', { class: 'chat-poll-option', 'data-poll-at': i, 'aria-pressed': String(mine), 'aria-label': `${text}, ${n === 1 ? '1 vote' : `${n} votes`}`, disabled: closed }, () => vote(card.chat, card.lid, pressed(p.mine, i, p.multi)));
      row.style?.setProperty?.('--part', `${Math.round((n / most) * 100)}%`);
      row.append(el('span', { class: 'chat-poll-text' }, text), el('span', { class: 'chat-poll-n' }, n));
      parts.push(row);
    });
    const foot = el('span', { class: 'chat-poll-foot' }, [EXTRAS_TEXT.votes(p.voters), closed ? EXTRAS_TEXT.closed : EXTRAS_TEXT.closes(left), ...(p.multi && !closed ? [EXTRAS_TEXT.many] : [])].join(' · '));
    parts.push(foot);
    if (!closed && (p.id === me() || of(card.chat).can.pin)) parts.push(button(EXTRAS_TEXT.close, { class: 'chat-poll-close', 'data-poll-at': 'close' }, async () => { const r = await call('close', card.chat, card.lid); if (r) takePoll(card.chat, r.poll); }));
    card.node.setAttribute('aria-label', `${EXTRAS_TEXT.poll}: ${p.q}`);
    card.node.replaceChildren(...parts);
    if (at !== null) card.node.querySelector?.(`[data-poll-at="${at}"]`)?.focus?.({ preventScroll: true });
  }

  async function vote(chat, lid, choices) {
    const r = await call('vote', chat, lid, choices);
    if (r) takePoll(chat, r.poll);
  }

  /** The card of a poll line, null for a line that is none. */
  function pollNode(chat, lid) {
    if (!chats.get(chat)?.polls.has(lid)) return null;
    const node = el('span', { class: 'chat-poll', role: 'group', 'data-poll': lid });
    const card = { chat, lid, node };
    cards.add(card);
    drawCard(card);
    Promise.resolve().then(() => { card.seen = true; });
    return node;
  }

  async function setPin(chat, lid, on) {
    const r = await call('pin', chat, lid, on);
    if (!r) return;
    of(chat).pins = r.pins || [];
    changed(chat);
  }

  /** The pins over a chat: a row that opens the list; null for none. */
  function pinsNode(chat) {
    const c = chats.get(chat);
    const pins = (c?.pins || []).filter((p) => !hidden(p.id));
    if (!pins.length) return null;
    const box = el('div', { class: 'chat-pins', 'data-chat-pins': '' });
    const head = button('', { class: 'chat-pins-head', 'aria-expanded': String(c.open) }, () => {
      c.open = !c.open;
      const next = pinsNode(chat);
      box.replaceWith?.(next);
      next.querySelector?.('.chat-pins-head')?.focus?.({ preventScroll: true });
    });
    head.innerHTML = PIN_ICON;
    const first = c.polls.get(pins[0].lid)?.q || pins[0].text;
    head.append(el('span', { class: 'chat-pins-n' }, EXTRAS_TEXT.pins(pins.length)));
    if (!c.open) head.append(el('span', { class: 'chat-pins-first' }, short(first)));
    box.append(head);
    if (!c.open) return box;
    const list = el('ul', { class: 'chat-pins-list' });
    for (const p of pins) {
      const li = el('li', { 'data-pin': p.lid });
      const card = pollNode(chat, p.lid);
      li.append(el('b', {}, p.name), ' ');
      if (card) li.append(card);
      else {
        const words = el('span', { class: 'chat-pin-text' });
        drawText(words, p.text);
        li.append(words);
      }
      if (c.can.pin) li.append(button(EXTRAS_TEXT.unpin, { class: 'chat-pin-off', 'aria-label': `${EXTRAS_TEXT.unpin} ${p.name}: ${short(p.text)}` }, () => setPin(chat, p.lid, false)));
      list.append(li);
    }
    box.append(list);
    return box;
  }
  /** A pin's first words on one line; a spoiler stays one (drawText covers it in the list). */
  const short = (text) => { const n = doc.createElement('span'); drawText(n, String(text).split('\n')[0]); return (n.textContent || '').slice(0, 90); };

  /** The form that asks a question; done() takes it away. */
  function pollForm(chat, done) {
    const form = el('form', { class: 'chat-poll-form', 'data-poll-form': '', 'aria-label': EXTRAS_TEXT.poll });
    const field = (label, max) => el('input', { type: 'text', class: 'chat-poll-field', maxlength: max, placeholder: label, 'aria-label': label, autocomplete: 'off' });
    const q = field(EXTRAS_TEXT.question, POLL_QUESTION_MAX);
    const list = el('div', { class: 'chat-poll-answers' });
    const answers = [];
    const more = button(EXTRAS_TEXT.more, { class: 'chat-poll-btn' }, () => add(true));
    function add(focus = false) {
      const a = field(EXTRAS_TEXT.answer(answers.length + 1), POLL_OPTION_MAX);
      answers.push(a);
      list.append(a);
      more.hidden = answers.length >= POLL_OPTIONS_MAX;
      if (focus) a.focus?.();
    }
    add();
    add();
    const multi = el('input', { type: 'checkbox' });
    const label = el('label', { class: 'chat-poll-multi' });
    label.append(multi, el('span', {}, EXTRAS_TEXT.multi));
    const hours = el('select', { class: 'chat-poll-hours', 'aria-label': EXTRAS_TEXT.long });
    for (const [h, words] of EXTRAS_TEXT.hours) hours.append(el('option', { value: h }, words));
    hours.value = '24';
    const ok = el('button', { type: 'submit', class: 'chat-poll-btn is-main' }, EXTRAS_TEXT.start);
    const row = el('div', { class: 'chat-poll-row' });
    row.append(ok, button(EXTRAS_TEXT.cancel, { class: 'chat-poll-btn' }, done));
    form.append(q, list, more, label, hours, row);
    form.addEventListener('submit', async (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
      ok.disabled = true;
      const r = await call('poll', chat, { q: q.value, options: answers.map((a) => a.value.trim()).filter(Boolean), multi: multi.checked === true, hours: Number(hours.value) || 24 });
      ok.disabled = false;
      if (!r) return;
      takePoll(chat, r.poll);
      done(r);
    });
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault?.();
      e.stopPropagation?.();
      done();
    });
    return { node: form, focus: () => q.focus?.() };
  }

  return {
    show,
    can: (chat) => chats.get(chat)?.can || {},
    /** Goes up each time the chat's pins, polls or rights change. */
    rev: (chat) => chats.get(chat)?.rev || 0,
    /** A line's poll by its reaction key ('l:<id>'): whether it is one, and its card. */
    isPoll: (rk) => pollIn(rk) !== null,
    lineCard: (rk) => { const p = pollIn(rk); return p ? pollNode(...p) : null; },
    isPinned: (chat, lid) => Boolean(chats.get(chat)?.pins.some((p) => p.lid === lid)),
    pollNode,
    pinsNode,
    pollForm,
    setPin,
    /** The server told of a change. */
    heardPins(chat, pins) {
      const c = of(chat);
      if (!Array.isArray(pins)) return;
      c.pins = pins;
      changed(chat);
    },
    heardPoll: takePoll,
    /** A line was deleted: its pin and its poll go. */
    gone(chat, lid) {
      const c = chats.get(chat);
      if (!c || !(c.polls.delete(lid) || c.pins.some((p) => p.lid === lid))) return;
      c.pins = c.pins.filter((p) => p.lid !== lid);
      changed(chat);
    },
    /** The connection is new: ask again as each chat is looked at. */
    stale() {
      for (const c of chats.values()) c.state = '';
    },
  };
}
