/**
 * SWEAR WORDS IN CHAT (I922, Austin 2026-12-30: "for your own screen only, starting off"). Every chat line comes with
 * its bad words covered (js/word-filter.js, the server's wordfilter.go). A player who picks Shown is sent ordinary
 * swearing as it was typed, on their own screen. The server alone says which words those are, and sends them to
 * nobody else (groddle-afternoon-server swears.go): slurs, hate and anything about minors stay covered for everybody,
 * so nothing here ever uncovers a word. All this can do is cover one.
 *
 * The choice is the account's (site ChatSwears.php, for every character of the login): the socket's hello says it, and
 * chat_swears when it changes, here or on another device. The server then sends the chats you have open and your IMs
 * again. Local, party and threads are not sent again: going back to Hidden covers those lines here (social.reword).
 * Your own Local line is drawn as you say it, covered; the words you may see come back with its id
 * (features/chat-reactions-feature.js).
 *
 * The row shows only on a server that has the switch (offered()). Multiplayer only.
 * features/presence-mp-feature.js connects it. QA: canvas data chatSwears.
 */
import { filterText } from './word-filter.js?v=bbb92ee0';

export const CHAT_SWEARS_LABEL = 'Swear words in chat';
export const CHAT_SWEARS_HINT = 'Shown changes only your own screen.';
export const CHAT_SWEARS_NOTE = 'Slurs and hate always stay hidden.';
export const CHAT_SWEARS_FAILED = "That didn't change. Try again in a moment.";
export const CHAT_SWEARS_CHOICES = Object.freeze([
  Object.freeze({ value: 'hidden', label: 'Hidden' }),
  Object.freeze({ value: 'shown', label: 'Shown' }),
]);

/** The setting for one window (tests make their own). */
export function createChatSwears() {
  let on = false;
  let offered = false;
  let send = null;
  let turn = 0;
  const listeners = new Set();
  const tell = () => { for (const fn of listeners) { try { fn(api); } catch (e) { console.warn('chat swears', e); } } };
  const take = (v) => {
    const next = v === true;
    if (next === on) return;
    on = next;
    tell();
  };
  const api = {
    /** 'hidden' or 'shown'. */
    get: () => (on ? 'shown' : 'hidden'),
    get on() { return on; },
    /** This server has the switch. */
    offered: () => offered,
    /** Switches it for the account. Resolves true once the site took it; the choice goes back when it did not. */
    async set(value) {
      const want = value === 'shown';
      if (want === on) return true;
      const mine = ++turn;
      take(want);
      try {
        if (!send) throw new Error('offline');
        const r = await send(want);
        if (mine === turn) take(r?.on);
        return true;
      } catch {
        if (mine === turn) take(!want);
        return false;
      }
    },
    /**
     * Earlier lines a chat keeps when the server sends its newest ones again (groups-feature, player-im-feature): as
     * they are on Shown, covered on Hidden.
     */
    held: (lines) => (on ? lines : lines.map((l) => (l.note || !l.text ? l : { ...l, text: filterText(l.text) }))),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /**
     * A socket and the account's door. `social` is the drawer (null in Classic, whose Local lines fade by themselves).
     * hello: true or false from a server with the switch, nothing from an older one.
     */
    connect({ client, change, social = null, setData = () => {} }) {
      send = change;
      const hello = (me) => {
        offered = typeof me?.swears === 'boolean';
        take(me?.swears);
        tell();
      };
      client.on('hello', hello);
      client.on('msg:chat_swears', (m) => take(m?.on));
      let was = on;
      listeners.add(() => {
        setData('chatSwears', offered ? api.get() : '');
        if (was && !on) social?.reword?.(filterText);
        was = on;
      });
      if (client.me) hello(client.me);
    },
  };
  return api;
}

/** This window's choice. */
export const chatSwears = createChatSwears();
