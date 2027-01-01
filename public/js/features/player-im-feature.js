/**
 * IMs between players (rules and copy in js/player-im.js; the server's half is
 * groddle-afternoon-server im.go). Multiplayer only: in solo this feature does nothing,
 * draws nothing and saves nothing.
 *
 * - Each conversation is a chat in the Social drawer's Chats list (both skins), id im:<player>,
 *   under Private with the note Buddy or Player, its unread count and badge, "Message <name>" in
 *   the input, and Close in its head (it leaves your list until the next line).
 * - Open one from another player's menu (IM, as the source's player menu:
 *   InteractionMenuController.as 566-571), from the Buddies tab or Menu, Buddies (IM by each
 *   buddy; the source opened the player menu from the buddy list, ContactElement.as:270), from
 *   a player's page on the site ("Send them an IM", PlayerInfoDialog.as 172-175: a link to
 *   /play/online/#im=<id>&name=<name>), or when an IM comes (the source opened the pane,
 *   RightSideView.as 524-527).
 * - Your line shows when the server sends it back, through its word filter (NCMsgHandler.as
 *   do_IM_SEND 1395-1408). To someone offline it waits on the server and the conversation says
 *   "<Name> is offline: they'll get it when they're back". A refusal says the source's
 *   "<Name> is <reason>" (RightSideManager.as:600) with CLICK_FAILURE.
 * - The server keeps the last lines of each conversation (im.go): they come back after a
 *   reload (im_state), unread counts with them; reading one tells the server (im_read).
 * - An IM from someone you block is never shown (RightSideManager.as:219; the server refuses it
 *   too). INCOMING_CHAT_NEW when an IM opens a new conversation, INCOMING_CHAT for the next lines.
 * - Each IM counts talked_to for both players (main.js 4376-4377: Chatterbox and its kin).
 *
 * QA: canvas data imConvs (id:unread,...), imLast (the last thing that happened);
 * window.groddleIm in multiplayer (open(id, name), send(id, text), convs()).
 */

import {
  IM_HANDOFF_CHANNEL,
  IM_SOUND,
  IM_SOUND_FAIL,
  IM_SOUND_NEW,
  IM_TEXT,
  IM_VERB_ID,
  channelOpts,
  cleanName,
  drawerLine,
  imCommand,
  imId,
  imLinkFrom,
  imPeer,
  imVerb,
  mergeEarlierIms,
  normalLine,
  oldestAt,
  normalState,
  refusalText,
} from '../player-im.js?v=4735734c';
import { purgeOf, withoutPurged } from '../chat-purge.js?v=6c41f62d';
import { EARLIER_MAX, EARLIER_PAGE, EARLIER_TEXT } from '../groups.js?v=e27abd07';
import { imKey, normalReactions } from '../chat-reactions.js?v=e2534d9c';
import { chatLines } from '../chat-lines.js?v=1b7abda1';
import { withoutBoldMarks } from '../chat-style.js?v=ca497465';
import { chatSwears } from '../chat-swears.js?v=fd38a349';
import { EDIT_TEXT, applyLineEdit, editableIm, imLineIdOf, mayEdit } from '../chat-edit.js?v=39f55233';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { openReportView } from '../note-view.js?v=8406cba4';
import { PLAYER_REPORT_TEXT, playerReportView } from '../player-report.js?v=d52afad8';

export const PLAYER_IM_FEATURE_ID = 'player-im';

let session = null;
let guard = false;
let accountFactory = null;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

function createSession(engine, client) {
  const social = engine.social || null;
  /** player id -> { id, name, online, lines: [server lines], notes: [local notes], pending: [sent drafts], unread (the server's), offlineSaid } */
  const convs = new Map();
  const heads = new Map();
  /** talked_to counted this session (a group_count counts players, not lines). */
  const talked = new Set();
  let last = '';

  const me = () => Number(client.me?.id) || 0;
  const myName = () => client.me?.name || 'You';
  const hidden = (id) => Boolean(engine.query?.('realtimeHidden', id));
  const buddies = () => engine.query?.('buddyNames') || [];
  const isBuddy = (id) => buddies().some((b) => Number(b.id) === Number(id));

  function nameOf(id, fallback = '') {
    const c = convs.get(id);
    return cleanName(fallback) || c?.name || cleanName(buddies().find((b) => Number(b.id) === id)?.name)
      || cleanName((client.players || []).find?.((p) => Number(p.id) === id)?.name) || IM_TEXT.someone;
  }

  function publish() {
    engine.setData?.('imConvs', [...convs.values()].map((c) => `${c.id}:${social?.unread?.(imId(c.id)) ?? c.unread}`).join(','));
    engine.setData?.('imLast', last);
  }

  function note(what) {
    last = what;
    publish();
  }

  function headFor(id) {
    let h = heads.get(id);
    if (!h) {
      h = el('div', { class: 'social-chan-head', 'data-im-head': String(id) });
      const close = el('button', { type: 'button', 'data-im-close': String(id) }, IM_TEXT.close);
      close.addEventListener('click', () => closeConv(id));
      // Flag / report this IM conversation (participant-consented snapshot sent to administrators).
      const reportBtn = el('button', { type: 'button', 'data-im-report': String(id) }, PLAYER_REPORT_TEXT.verb);
      reportBtn.addEventListener('click', () => {
        const view = playerReportView({
          player: { id, name: nameOf(id) },
          source: 'im',
          send: (pid, text, opts) => getAccount().reportPlayer(pid, text, opts),
          onBlocked: () => {
            closeConv(id);
            engine.query?.('buddiesRefresh');
          },
          engine,
        });
        if (view) openReportView(view);
      });
      h.append(reportBtn, close);
      heads.set(id, h);
    }
    h.querySelector('[data-im-report]')?.setAttribute('aria-label', PLAYER_REPORT_TEXT.tip(nameOf(id)));
    h.querySelector('[data-im-close]')?.setAttribute('aria-label', IM_TEXT.closeLabel(nameOf(id)));
    return h;
  }

  /** The button over a conversation's oldest line, as groups-feature.js topFor: the site keeps it all for the two of you. */
  const tops = new Map(); // player id -> its button
  function topFor(id) {
    let b = tops.get(id);
    if (!b) {
      b = el('button', { type: 'button', 'data-im-earlier': String(id) }, EARLIER_TEXT.more);
      b.addEventListener('click', () => earlier(id, b));
      tops.set(id, b);
    }
    return b;
  }
  /** Only the newest lines are held again: the earlier ones can be asked for once more. */
  function forgetEarlier(c) {
    c.earlier = false;
    const b = tops.get(c.id);
    if (!b) return;
    b.disabled = false;
    b.textContent = EARLIER_TEXT.more;
    delete b.dataset.failed;
  }

  function pushNote(c, text) {
    const entry = { note: true, text, at: Date.now() };
    c.notes.push(entry);
    while (c.notes.length > 20) c.notes.shift();
    social?.push(imId(c.id), entry);
  }

  let account = null;
  function getAccount() {
    account ??= accountFactory
      ? accountFactory()
      : createMinnAccount({ baseUri: document.baseURI, nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' });
    return account;
  }
  /** Brings in the conversation's lines before the oldest one shown (ChatHistory, the two players only). */
  async function earlier(id, button) {
    const c = convs.get(id);
    if (!c || button.disabled || typeof document === 'undefined') return;
    button.disabled = true;
    button.textContent = EARLIER_TEXT.loading;
    let r = null;
    try {
      r = await getAccount().imEarlier(id, oldestAt(c.lines) || Date.now() + 1, EARLIER_PAGE);
    } catch {
      // Said on the button itself, which then waits for a click: scrolling does not ask again by itself.
      button.disabled = false;
      button.dataset.failed = '1';
      button.textContent = EARLIER_TEXT.failed;
      return;
    }
    if (convs.get(id) !== c) return;
    delete button.dataset.failed;
    c.earlier = true;
    c.lines = mergeEarlierIms(c.lines, r?.lines);
    // THREADS: the site's lines say how many replies each has.
    for (const l of c.lines) if (l.th) social?.threads?.summary(imKey(id, l.id), l.th);
    for (const l of Array.isArray(r?.lines) ? r.lines : []) if (l?.r?.length) social?.reactions?.set(imKey(id, l.id), normalReactions(l.r));
    button.disabled = !r?.more;
    button.textContent = r?.more ? EARLIER_TEXT.more : EARLIER_TEXT.none;
    engine.setData?.('imEarlier', `${id}:${c.lines.length}`);
    // #1298: keep local system/refusal notes visible when older history loads (or is empty).
    const existingNotes = (social?.lines?.(imId(id)) || []).filter((l) => l.note);
    const notes = existingNotes.length ? existingNotes : c.notes;
    social?.setLines(imId(id), [...linesFor(c), ...notes], { all: true });
  }

  function conv(id, name = '') {
    let c = convs.get(id);
    if (!c) {
      c = { id, name: '', online: false, lines: [], notes: [], pending: [], unread: 0, offlineSaid: false };
      convs.set(id, c);
    }
    const n = cleanName(name);
    if (n) c.name = n;
    if (!c.name) c.name = nameOf(id);
    return c;
  }

  /** Hands a conversation to the drawer (made or renamed); true when it was new there. */
  function handOver(c) {
    if (!social) return false;
    const cid = imId(c.id);
    const fresh = !social.has(cid);
    social.channel(cid, channelOpts(c.name, { buddy: isBuddy(c.id), header: headFor(c.id), top: topFor(c.id) }));
    return fresh;
  }

  // THREADS: a reply (a line with a parent) shows in its thread, never in the conversation's log.
  const asDrawer = (c, l) => drawerLine(l, { me: me(), myName: myName(), name: c.name, withId: c.id });
  function linesFor(c) {
    return c.lines.filter((l) => !l.parent).map((l) => asDrawer(c, l));
  }
  /** The replies the conversation's kept lines have, handed to each thread (the site has the rest). */
  function threadsFor(c) {
    const th = social?.threads;
    if (!th) return;
    const by = new Map();
    for (const l of c.lines) {
      if (!l.parent) continue;
      if (!by.has(l.parent)) by.set(l.parent, []);
      by.get(l.parent).push(asDrawer(c, l));
    }
    for (const [parent, lines] of by) th.addReplies(imKey(c.id, parent), lines);
  }

  function countTalk(id) {
    if (talked.has(id)) return;
    talked.add(id);
    engine.achievement?.(`talked_to:${id}`, 1);
  }

  /** im_state: your conversations as the server keeps them (after each new socket). */
  function onState(msg) {
    const list = normalState(msg).filter((c) => !hidden(c.id));
    const keep = new Set(list.map((c) => c.id));
    for (const s of list) {
      const c = conv(s.id, s.name);
      // A new connection keeps the earlier lines you were reading, when they still meet the newest ones.
      const from = oldestAt(s.lines);
      const meet = c.earlier && from && c.lines.some((l) => l.at >= from);
      if (!meet) forgetEarlier(c);
      c.lines = meet ? mergeEarlierIms(s.lines, chatSwears.held(c.lines.filter((l) => l.at < from))) : s.lines;
      c.online = s.online;
      c.unread = s.unread;
      handOver(c);
      social?.setLines(imId(c.id), c.notes.length ? [...linesFor(c), ...c.notes] : linesFor(c), { all: c.earlier === true });
      threadsFor(c);
      social?.setUnread?.(imId(c.id), s.unread);
      if (s.unread && s.lines.some((l) => l.from === c.id)) countTalk(c.id);
    }
    // A conversation the server no longer has goes, unless it is the one you are writing in.
    for (const id of [...convs.keys()]) {
      if (keep.has(id) || (social?.showing === imId(id) && !convs.get(id).lines.length)) continue;
      convs.delete(id);
      heads.delete(id);
      tops.delete(id);
      social?.drop(imId(id));
    }
    note(`state:${list.length}`);
  }

  /** im: a line, yours (sent back) or theirs. */
  function onLine(msg) {
    const id = Math.floor(Number(msg?.with?.id));
    const line = normalLine(msg?.line);
    if (!(id > 0) || !line || hidden(id)) return;
    const c = conv(id, msg.with.name);
    if (c.lines.some((l) => l.id === line.id)) return;
    c.lines.push(line);
    if (c.earlier && !social?.readingBack?.(imId(id)) && c.lines.length > EARLIER_MAX) forgetEarlier(c);
    while (!c.earlier && c.lines.length > EARLIER_MAX) c.lines.shift();
    c.online = msg.with.online === true;
    const mine = line.from === me();
    const fresh = handOver(c);
    if (line.parent) {
      // THREADS: a reply goes to its thread; its conversation counts it as news.
      social?.threads?.push(imKey(id, line.parent), asDrawer(c, line));
      countTalk(id);
      if (!mine) {
        c.unread = Math.max(0, Math.floor(Number(msg.unread)) || 0);
        social?.setUnread?.(imId(id), c.unread);
        engine.playSound?.(IM_SOUND, { volume: 0.5 });
      }
      note(`${mine ? 'sent' : 'got'}-reply:${id}`);
      return;
    }
    social?.push(imId(id), drawerLine(line, { me: me(), myName: myName(), name: c.name, withId: id }));
    countTalk(id);
    if (mine) {
      if (c.pending.length) c.pending.shift();
      if (!c.online && !c.offlineSaid) {
        c.offlineSaid = true;
        pushNote(c, IM_TEXT.offline(c.name));
      }
      if (c.online) c.offlineSaid = false;
      note(`sent:${id}`);
    } else {
      c.offlineSaid = false;
      c.unread = Math.max(0, Math.floor(Number(msg.unread)) || 0);
      engine.playSound?.(fresh ? IM_SOUND_NEW : IM_SOUND, { volume: 0.5 });
      if (fresh && social && !social.isOpen?.()) engine.toast?.(`${c.name}: ${withoutBoldMarks(line.text)}`, 3600);
      note(`got:${id}`);
    }
    publish();
  }

  function onRefused(msg) {
    const id = Math.floor(Number(msg?.with)) || 0;
    const reason = String(msg?.reason || '');
    const c = id > 0 ? conv(id) : null;
    const buddy = id > 0 ? isBuddy(id) : true;
    const text = refusalText(reason, c?.name || '', String(msg?.message || ''), { buddy });
    // #1298: restore the refused message into the input box if it is currently empty so the player does not lose it.
    const draft = c?.pending?.length ? c.pending.shift() : '';
    if (draft && input && !input.value && imPeer(social?.showing) === id) input.value = draft;
    engine.playSound?.(IM_SOUND_FAIL, { volume: 0.4 });
    if (c && social) {
      handOver(c);
      pushNote(c, text);
    } else engine.toast?.(text, 2800);
    note(`no:${reason}`);
  }

  /** Applies an IM line edit (from im_edited or our own POST .../edit) to conversation memory, drawer, and open thread. */
  function applyImPatch(withId, patch, parent = 0) {
    const id = Math.floor(Number(withId)) || 0;
    const lineId = Math.floor(Number(patch?.id || patch?.lid)) || 0;
    if (!(id > 0) || !(lineId > 0) || !patch?.text) return;
    const c = convs.get(id);
    if (c) {
      const next = applyLineEdit(c.lines, { id: lineId, text: patch.text, edited: patch.edited, revisions: patch.revisions });
      if (next !== c.lines) {
        c.lines = next;
        if (!(parent > 0)) {
          const existingNotes = (social?.lines?.(imId(id)) || []).filter((l) => l.note);
          const notes = existingNotes.length ? existingNotes : c.notes;
          social?.setLines(imId(id), notes.length ? [...linesFor(c), ...notes] : linesFor(c));
        }
      }
    }
    const th = social?.threads;
    if (!th) return;
    if (parent > 0) {
      const tk = imKey(id, parent);
      const st = th.get?.(tk);
      if (st) {
        const next = applyLineEdit(st.replies, { id: lineId, text: patch.text, edited: patch.edited, revisions: patch.revisions });
        if (next !== st.replies) th.setReplies(tk, next, { loaded: st.loaded });
      }
    } else {
      const tk = imKey(id, lineId);
      const st = th.get?.(tk);
      if (st?.parent) {
        st.parent = { ...st.parent, text: patch.text, edited: patch.edited, ...(Array.isArray(patch.revisions) ? { revisions: patch.revisions } : {}) };
        if (th.current?.tk === tk) th.setReplies(tk, st.replies, { loaded: st.loaded });
      }
    }
  }

  /** im_edited: live author edit on a line or thread reply in an IM conversation. */
  function onEdited(msg) {
    const id = Math.floor(Number(msg?.with?.id || msg?.with));
    const lineId = Math.floor(Number(msg?.line)) || 0;
    const text = String(msg?.text || '');
    if (!(id > 0) || !(lineId > 0) || !text || hidden(id)) return;
    const parent = Math.floor(Number(msg?.parent)) || 0;
    applyImPatch(id, {
      id: lineId,
      text,
      edited: Number(msg?.edited) || Date.now(),
      revisions: Array.isArray(msg?.revisions) ? msg.revisions : null,
    }, parent);
    note(`edited:${id}:${lineId}`);
  }

  // Live IM editability with revision history strictly for the conversation's two participants.
  if (social?.editing) {
    social.editing.connect({
      key: 'im',
      owns: (chatId) => editableIm(chatId) > 0,
      can: (chatId, line) => mayEdit({ chatId, line }),
      async save(chatId, line, text) {
        const peer = editableIm(chatId);
        const lineId = imLineIdOf(line?.rk);
        if (!peer || !lineId) return { ok: false, message: EDIT_TEXT.failed };
        let r;
        try {
          r = await getAccount().editImLine(peer, lineId, text, Number(line?.at) || 0);
        } catch (err) {
          engine.setData?.('imEditAsked', `${peer}:${lineId}:refused`);
          return { ok: false, message: err?.message || EDIT_TEXT.failed };
        }
        engine.setData?.('imEditAsked', `${peer}:${lineId}:ok`);
        const patch = {
          id: lineId,
          text: String(r?.text || text),
          edited: Number(r?.edited) || Date.now(),
          revisions: Array.isArray(r?.revisions) ? r.revisions : null,
        };
        const parent = Math.floor(Number(r?.parent)) || 0;
        applyImPatch(peer, patch, parent);
        return { ok: true, ...patch };
      },
      async revisions(chatId, line) {
        const peer = editableIm(chatId);
        const lineId = imLineIdOf(line?.rk);
        if (!peer || !lineId) return null;
        return getAccount().imLineRevisions(peer, lineId, Number(line?.at) || 0);
      },
    });
  }

  /** Opens the conversation with a player in the drawer, with the keyboard in its input. */
  function open(id, name = '', { focus = true } = {}) {
    id = Math.floor(Number(id));
    if (!(id > 0) || id === me() || !social) return false;
    if (hidden(id)) {
      // Someone you block (a player's page's IM link, a name in an old line): the server's
      // refusal in the source's words (main.js:4350, RightSideManager.as:600), and no conversation.
      engine.playSound?.(IM_SOUND_FAIL, { volume: 0.4 });
      engine.toast?.(refusalText('on your ignore list', nameOf(id, name)), 2800);
      note('no:on your ignore list');
      return true;
    }
    const c = conv(id, name);
    handOver(c);
    social.select(imId(id));
    if (!social.isOpen()) social.open();
    if (focus) social.focusInput?.();
    note(`open:${id}`);
    return true;
  }

  function send(id, text) {
    const t = chatLines(text);
    if (!t || !(id > 0)) return false;
    const c = conv(id);
    if (client.state !== 'online' || !client.send('im_send', { to: id, text: t })) {
      if (input && !input.value && imPeer(social?.showing) === id) input.value = t;
      if (social) pushNote(c, IM_TEXT.notSent);
      return true;
    }
    c.pending.push(t);
    while (c.pending.length > 5) c.pending.shift();
    return true;
  }

  function closeConv(id) {
    client.send('im_close', { with: id });
    convs.delete(id);
    heads.delete(id);
    social?.drop(imId(id));
    note(`closed:${id}`);
  }

  /** Match a character name against players on this street, buddies, or open IMs. */
  function findLocalPlayer(name) {
    const want = cleanName(name).toLowerCase();
    if (!want) return null;
    for (const p of client.players || []) {
      const n = cleanName(p?.name);
      if (n && n.toLowerCase() === want && Number(p?.id) > 0) return { id: Number(p.id), name: n };
    }
    for (const b of buddies()) {
      const n = cleanName(b?.name);
      if (n && n.toLowerCase() === want && Number(b?.id) > 0) return { id: Number(b.id), name: n };
    }
    for (const c of convs.values()) {
      const n = cleanName(c.name);
      if (n && n.toLowerCase() === want && c.id > 0) return { id: c.id, name: n };
    }
    return null;
  }

  /** #1298: /im <name> opens an IM conversation with any active player by name. */
  async function openByName(rawName) {
    const name = cleanName(rawName);
    if (!name) return false;
    if (name.toLowerCase() === cleanName(myName()).toLowerCase()) {
      engine.playSound?.(IM_SOUND_FAIL, { volume: 0.4 });
      engine.toast?.(refusalText('self', myName()), 2800);
      note('no:self');
      return true;
    }
    const local = findLocalPlayer(name);
    if (local) return open(local.id, local.name);
    let found = null;
    try {
      const r = await getAccount().findPlayer(name);
      if (r?.player && Number(r.player.id) > 0) found = { id: Number(r.player.id), name: cleanName(r.player.name) || name };
    } catch {
      engine.playSound?.(IM_SOUND_FAIL, { volume: 0.4 });
      engine.toast?.(IM_TEXT.lookupFailed, 2800);
      note('lookup:failed');
      return false;
    }
    if (!found) {
      engine.playSound?.(IM_SOUND_FAIL, { volume: 0.4 });
      engine.toast?.(IM_TEXT.notFound(name), 2800);
      note('lookup:missing');
      return false;
    }
    return open(found.id, found.name);
  }

  function command(text) {
    const cmd = imCommand(text);
    if (!cmd) return null;
    if (cmd.kind === 'usage') {
      engine.toast?.(IM_TEXT.usage, 3000);
      note('cmd:usage');
      return true;
    }
    openByName(cmd.name);
    return true;
  }

  // #1298: Listen for "Send them an IM" handoffs from a player profile page so clicking it
  // opens the IM thread right in this running game tab instead of opening a second game tab.
  let handoff = null;
  if (typeof globalThis.BroadcastChannel === 'function') {
    try {
      handoff = new globalThis.BroadcastChannel(IM_HANDOFF_CHANNEL);
      handoff.unref?.();
      handoff.onmessage = (ev) => {
        const m = ev?.data;
        if (!m || m.t !== 'im_open' || client.state !== 'online') return;
        const id = Math.floor(Number(m.id));
        if (!(id > 0) || id === me()) return;
        const viewer = Math.floor(Number(m.viewer)) || 0;
        if (viewer > 0 && me() > 0 && viewer !== me()) return;
        if (open(id, String(m.name || ''), { focus: true })) {
          try { handoff.postMessage({ t: 'im_ack', req: m.req, id, by: me() }); } catch { /* closed */ }
          try { globalThis.focus?.(); } catch { /* ignored */ }
        }
      };
    } catch {
      handoff = null;
    }
  }

  // A line typed in a conversation goes to that player (before the game's own submit handler;
  // slash commands stay the game's). Ignore nested forms inside the dock (e.g. inline message edit forms).
  const dock = document.getElementById?.('local-chat-dock');
  const form = document.getElementById?.('local-chat-form');
  const input = document.getElementById?.('local-chat-input');
  dock?.addEventListener('submit', (e) => {
    if (e?.target && e.target !== dock && (form ? e.target !== form : e.target.id !== 'local-chat-form')) return;
    const id = imPeer(social?.showing);
    if (!id || !input) return;
    const text = String(input.value || '');
    if (text.trim().startsWith('/')) return;
    e.preventDefault?.();
    e.stopPropagation?.();
    input.value = '';
    send(id, text);
  }, true);

  client.on('hello', () => {
    for (const c of convs.values()) c.offlineSaid = false;
    client.send('im_sync', {});
  });
  client.on('msg:im_state', onState);
  client.on('msg:im', onLine);
  client.on('msg:im_edited', onEdited);
  client.on('msg:im_no', onRefused);
  // MODERATION (js/chat-purge.js): a moderator's purge (moderation.go chat_purged). No IM is ever reported.
  client.on('msg:chat_purged', (msg) => {
    const p = purgeOf(msg);
    if (!p) return;
    for (const c of convs.values()) c.lines = withoutPurged(c.lines, { ...p, me: me() });
    note(`purged:${p.player}`);
  });
  if (client.state === 'online') client.send('im_sync', {});

  publish();
  return {
    client,
    open,
    openByName,
    command,
    send,
    close: closeConv,
    dispose() {
      try { handoff?.close(); } catch { /* closed */ }
      handoff = null;
    },
    convs: () => [...convs.values()].map((c) => ({ id: c.id, name: c.name, online: c.online, unread: c.unread, lines: c.lines.length })),
    /** Tells the server a conversation was read once the drawer has shown it (its count went to 0). */
    tick() {
      if (!social || client.state !== 'online') return;
      // A player's page's "Send them an IM" (/play/online/#im=<id>&name=<name>): once, when online.
      const link = imLinkFrom(globalThis.location?.hash);
      if (link) {
        try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* the link stays */ }
        open(link.id, link.name);
      }
      for (const c of convs.values()) {
        if (c.unread > 0 && social.unread(imId(c.id)) === 0) {
          c.unread = 0;
          client.send('im_read', { with: c.id });
          publish();
        }
      }
      // A player blocked since: their conversation goes.
      for (const id of [...convs.keys()]) if (hidden(id)) {
        convs.delete(id);
        heads.delete(id);
        social.drop(imId(id));
      }
    },
    verb(target) {
      return imVerb({ id: target.playerId, blocked: hidden(Number(target.playerId)) });
    },
  };
}

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client || !engine.social) return null;
  session = createSession(engine, client);
  globalThis.groddleIm = session;
  return session;
}

/** When the last read check ran (onTick's clock): twice a second is plenty. */
let tickAt = -Infinity;

export const playerImFeature = {
  id: PLAYER_IM_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    const s = ensure(engine);
    if (!s || (Number(now) >= tickAt && Number(now) - tickAt < 500)) return;
    tickAt = Number(now) || 0;
    s.tick();
  },

  /** Another player's Glitch: IM (InteractionMenuController.as 566-571). */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    const mine = session.verb(target);
    if (!mine) return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== IM_VERB_ID), mine];
  },

  runVerbOverride(target, verbId) {
    if (verbId !== IM_VERB_ID || !session || !target?.playerId) return null;
    return session.open(Number(target.playerId), target.label || target.name || '');
  },

  /** buddies-feature (the Buddies tab and Menu, Buddies): IM a buddy, online or not. */
  imOpen(id, name, engine) {
    const s = ensure(engine);
    return s ? s.open(id, name) : null;
  },

  /** Whether IMs are on (multiplayer with the realtime server): the Buddies rows show IM. */
  imReady(engine) {
    return ensure(engine) ? true : null;
  },

  /** #1298: /im <name> (and /msg, /whisper) opens an IM thread with any player by name. */
  chatCommand(text, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    return s ? s.command(text) : null;
  },

  /** Tests: inject a fake Minn account for findPlayer / imEarlier. */
  _setAccountFactory(fn) {
    accountFactory = typeof fn === 'function' ? fn : null;
  },

  /** Tests: close BroadcastChannel and reset module session. */
  _reset() {
    session?.dispose?.();
    session = null;
    guard = false;
    tickAt = -Infinity;
    accountFactory = null;
    if (globalThis.groddleIm) delete globalThis.groddleIm;
  },
};
