/**
 * The dots while somebody writes in a small chat (Austin 2026-12-30): a group's chat, an IM, and a chat
 * with a few buddies. The open channels have none, where somebody is always writing; Local has Glitch's own
 * mark over the writer (features/realtime-feature.js). Used by the game and the website's /chat/.
 *
 * Only that you are writing is sent, never the words, and only while the server says it takes it
 * (an older one answers the website a frame it does not know with an error).
 */

/** Told again this often while you write, and shown this long after the last word of it. */
export const TYPING_EVERY_MS = 3000;
export const TYPING_SHOWN_MS = 6000;

/** PURE: who is writing, in words; '' for nobody. */
export function typingText(names) {
  const n = names.filter(Boolean);
  if (!n.length) return '';
  if (n.length === 1) return `${n[0]} is writing`;
  if (n.length === 2) return `${n[0]} and ${n[1]} are writing`;
  return `${n.length} people are writing`;
}

/** `send(chat)` tells the server you write there; `onChange(chat)`: who writes there is different now. */
export function createTyping({ send, onChange = () => {}, now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  let live = false;
  const told = new Map(); // chat -> when you last said so
  const writing = new Map(); // chat -> Map(id -> { name, timer })

  function drop(chat, id) {
    const who = writing.get(chat);
    const w = who?.get(id);
    if (!w) return;
    cancel(w.timer);
    who.delete(id);
    if (!who.size) writing.delete(chat);
    onChange(chat);
  }

  return {
    /** Whether the server takes it. */
    set live(on) {
      live = Boolean(on);
      if (live) return;
      for (const [chat, who] of [...writing]) for (const id of [...who.keys()]) drop(chat, id);
    },
    get live() {
      return live;
    },
    /** The box of `chat` holds `text` now. */
    typed(chat, text) {
      const words = String(text || '').trim();
      if (!live || !words || words.startsWith('/')) return false;
      if (now() - (told.get(chat) ?? -Infinity) < TYPING_EVERY_MS) return false;
      told.set(chat, now());
      return send(chat) !== false;
    },
    /** You sent it: the next words are told at once. */
    sent: (chat) => { told.delete(chat); },
    heard(chat, id, name) {
      const who = writing.get(chat) || new Map();
      const w = who.get(id);
      if (w) cancel(w.timer);
      writing.set(chat, who);
      who.set(id, { name: String(name || ''), timer: later(() => drop(chat, id), TYPING_SHOWN_MS) });
      if (!w) onChange(chat);
    },
    /** Their line came. */
    said: (chat, id) => drop(chat, id),
    text: (chat) => typingText([...(writing.get(chat)?.values() || [])].map((w) => w.name)),
  };
}
