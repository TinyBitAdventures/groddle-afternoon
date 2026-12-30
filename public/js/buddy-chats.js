/**
 * Private chats of up to ten buddies (I1344, Austin 2026-12-30: "Pick them, name it if you like, leave when you
 * want. Private like IMs"). The site keeps who is in one and its name (groddle-afternoon-site src/BuddyChats.php);
 * the game and /chat/ show each as a chat under Private, with a group's room behind it ('group:1000000012': ids
 * above BUDDY_CHAT_BASE are these, never a group's).
 *
 * This draws the window both use: a new chat (pick buddies, a name if you like), and an open one's people (who is
 * in it, add more, its name, leave). A native dialog: Tab stays in it, Escape closes it.
 */

export const BUDDY_CHAT_BASE = 1_000_000_000;
export const BUDDY_CHAT_MOST = 10;
export const BUDDY_CHAT_NAME_MAX = 32;

export const BUDDY_CHAT_TEXT = Object.freeze({
  note: (n) => (n === 1 ? 'Just you' : `${n} buddies`),
  start: 'Chat with buddies',
  startTip: 'Start a private chat with up to nine of your buddies',
  people: 'People',
  peopleTip: 'Who is in this chat, add buddies, name it, or leave',
  newTitle: 'Chat with buddies',
  about: 'Up to ten of you. Only the people in it can read it. If somebody is reported, what that player said goes to the team.',
  yours: 'Your chats',
  pick: 'Pick buddies',
  find: 'Find a buddy',
  none: 'Nobody to add yet. A buddy shows here once they have added you too.',
  noneLeft: 'All your buddies who added you back are here.',
  noMatch: 'No buddy by that name.',
  before: 'Who you add can read what was said before.',
  name: 'Name (you can leave this empty)',
  rename: 'Name',
  go: 'Start the chat',
  add: 'Add',
  save: 'Save the name',
  leave: 'Leave the chat',
  leaveSure: 'Leave for good?',
  leaveTip: 'You stop reading it. Somebody in it can add you again.',
  close: 'Close',
  here: 'In this chat',
  full: 'This chat is full: ten is the most.',
  left: (n) => (n === 1 ? 'Room for 1 more' : `Room for ${n} more`),
  failed: 'That did not work. Try again in a moment.',
  you: 'You',
  added: (by, label) => `${by} added you to a chat: ${label}`,
});

export const isBuddyChat = (id) => Number(id) > BUDDY_CHAT_BASE;

/** PURE: the site's buddyChats, only what is well formed: [{ id, name, people: [{ id, name }] }]. */
export function normalizeBuddyChats(raw) {
  const words = (v, n) => String(v ?? '').slice(0, n).trim();
  return (Array.isArray(raw) ? raw : []).map((c) => ({
    id: Math.floor(Number(c?.id)),
    name: words(c?.name, BUDDY_CHAT_NAME_MAX),
    people: (Array.isArray(c?.people) ? c.people : []).map((p) => ({ id: Math.floor(Number(p?.id)), name: words(p?.name, 32) })).filter((p) => p.id > 0 && p.name),
  })).filter((c) => isBuddyChat(c.id));
}

/** PURE: what a chat is called for you: its name, or who else is in it. */
export function buddyChatLabel(chat, me) {
  if (chat?.name) return chat.name;
  const others = (chat?.people || []).filter((p) => p.id !== Number(me)).map((p) => p.name);
  return others.length ? others.join(', ') : BUDDY_CHAT_TEXT.note(1);
}

/** PURE: the buddies who can be added: those who have you too, not in it yet, A to Z. */
export function buddiesToAdd(buddies, chat = null) {
  const here = new Set((chat?.people || []).map((p) => p.id));
  return (buddies || []).filter((b) => b.mutual === true && !here.has(Number(b.id))).map((b) => ({ id: Number(b.id), name: String(b.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Opens the window in `host`. `chat` null: a new one. `ask(what, id, body)` does it at the site ('new' { people,
 * name } | 'add' { people } | 'name' { name } | 'leave') and resolves { ok, message, id }. `chats` are yours, to
 * open again from a new one's window; `opened(id)` opens one. Returns the dialog.
 */
export function openBuddyChat({ doc = document, host = doc.body, me, buddies, chat = null, chats = [], ask, opened = () => {}, back = null }) {
  const T = BUDDY_CHAT_TEXT;
  const el = (tag, cls = '', text = '', attrs = {}) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const box = el('dialog', 'bchat', '', { 'aria-labelledby': 'bchat-title' });
  const head = el('header', 'bchat-head');
  const shut = el('button', 'bchat-shut', '×', { type: 'button', 'aria-label': T.close, title: T.close });
  head.append(el('h2', 'bchat-title', chat ? buddyChatLabel(chat, me) : T.newTitle, { id: 'bchat-title' }), shut);
  const said = el('p', 'bchat-said', '', { role: 'status', 'aria-live': 'polite' });
  const form = el('form', 'bchat-form');
  box.append(head, form);
  shut.addEventListener('click', () => box.close());
  box.addEventListener('close', () => { box.remove(); back?.focus?.(); });
  // The page or the game behind has keys of its own.
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => e.stopPropagation());

  const picked = new Set();
  const free = BUDDY_CHAT_MOST - (chat ? chat.people.length : 1);
  const can = buddiesToAdd(buddies, chat);
  const name = el('input', 'bchat-field', '', { type: 'text', id: 'bchat-name', maxlength: String(BUDDY_CHAT_NAME_MAX), autocomplete: 'off' });
  name.value = chat?.name || '';
  const go = el('button', 'bchat-btn is-main', chat ? T.add : T.go, { type: 'submit' });
  const room = el('small', 'bchat-note', '', { 'aria-live': 'polite' });

  async function run(what, body) {
    for (const b of box.querySelectorAll('button')) b.disabled = true;
    said.textContent = '';
    const r = await ask(what, chat?.id || 0, body);
    if (r?.ok) {
      box.close();
      if (r.id) opened(r.id);
      return;
    }
    for (const b of box.querySelectorAll('button')) b.disabled = false;
    draw();
    said.textContent = r?.message || T.failed;
  }

  const boxes = new Map();
  function draw() {
    const left = free - picked.size;
    room.textContent = free > 0 ? T.left(left) : T.full;
    for (const [id, c] of boxes) c.disabled = left <= 0 && !picked.has(id);
    go.disabled = picked.size === 0;
  }
  const list = el('ul', 'bchat-pick', '', { 'aria-label': T.pick });
  for (const b of can) {
    const li = el('li');
    const label = el('label', 'bchat-row');
    const c = el('input', '', '', { type: 'checkbox', value: String(b.id) });
    c.addEventListener('change', () => {
      if (c.checked) picked.add(b.id);
      else picked.delete(b.id);
      draw();
    });
    boxes.set(b.id, c);
    label.append(c, el('span', '', b.name));
    li.append(label);
    list.append(li);
  }

  if (chat) {
    form.append(el('h3', 'bchat-sub', T.here));
    const here = el('ul', 'bchat-here');
    for (const p of chat.people) here.append(el('li', '', p.id === Number(me) ? T.you : p.name));
    form.append(here);
  } else {
    form.append(el('p', 'bchat-note', T.about));
    if (chats.length) {
      const yours = el('ul', 'bchat-yours', '', { 'aria-label': T.yours });
      for (const c of chats) {
        const li = el('li');
        const b = el('button', 'bchat-btn', buddyChatLabel(c, me), { type: 'button' });
        b.addEventListener('click', () => { box.close(); opened(c.id); });
        li.append(b);
        yours.append(li);
      }
      form.append(el('h3', 'bchat-sub', T.yours), yours);
    }
  }
  if (free > 0 && can.length) {
    form.append(el('h3', 'bchat-sub', T.pick));
    if (can.length > 8) {
      const find = el('input', 'bchat-field', '', { type: 'search', placeholder: T.find, 'aria-label': T.find, autocomplete: 'off' });
      const no = el('p', 'bchat-note', T.noMatch);
      no.hidden = true;
      find.addEventListener('input', () => {
        const q = find.value.trim().toLowerCase();
        let n = 0;
        [...list.children].forEach((li, i) => {
          li.hidden = Boolean(q) && !can[i].name.toLowerCase().includes(q);
          n += li.hidden ? 0 : 1;
        });
        no.hidden = n > 0;
      });
      find.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
      form.append(find, no);
    }
    form.append(list, room);
    if (chat) form.append(el('p', 'bchat-note', T.before));
  } else form.append(el('p', 'bchat-note', free <= 0 ? T.full : chat && buddies?.length ? T.noneLeft : T.none));
  const field = el('label', 'bchat-name', chat ? T.rename : T.name, { for: 'bchat-name' });
  const acts = el('div', 'bchat-acts');
  if (chat) {
    if (free > 0 && can.length) {
      const add = el('div', 'bchat-acts');
      add.append(go);
      form.append(add);
    }
    const save = el('button', 'bchat-btn', T.save, { type: 'button' });
    save.addEventListener('click', () => run('name', { name: name.value }));
    name.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      run('name', { name: name.value });
    });
    const leave = el('button', 'bchat-btn is-leave', T.leave, { type: 'button', title: T.leaveTip });
    leave.addEventListener('click', () => {
      if (leave.dataset.sure) return void run('leave', {});
      leave.dataset.sure = '1';
      leave.textContent = T.leaveSure;
      said.textContent = T.leaveTip;
    });
    acts.append(save, leave);
  } else if (can.length) acts.append(go);
  if (chat || can.length) form.append(field, name);
  form.append(acts, said);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (picked.size) run(chat ? 'add' : 'new', { people: [...picked], ...(chat ? {} : { name: name.value }) });
  });
  draw();
  host.append(box);
  if (box.showModal) box.showModal();
  else box.setAttribute('open', '');
  return box;
}
