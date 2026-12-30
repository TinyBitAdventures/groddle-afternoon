/**
 * How far you have read in each channel and group chat (I1341, Austin 2026-12-30), kept on the account so
 * the game and the website's /chat/ count the same new lines. Used by both: the game's
 * features/groups-feature.js and the site's community/chat-app.js.
 *
 * The realtime server passes a place to your other windows and to the site (groddle-afternoon-server
 * chat_places.go); the site counts what came after it (groddle-afternoon-site src/ChatPlaces.php). An older
 * server never says `channel_places`: then nothing is sent and each chat counts as it did before.
 */
export const PLACE_TEXT = Object.freeze({ line: 'New since you were here' });

/** A place goes to the server at most this often a chat, ms: a busy chat on screen moves it all the time. */
export const PLACE_EVERY = 3000;

const whole = (v) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/**
 * `send(channel, lid)` -> whether it went. The chats are named as the game names them ('global', 'group:5').
 * A place only moves forward.
 */
export function createPlaces({ send, every = PLACE_EVERY, now = Date.now, later = (fn, ms) => setTimeout(fn, ms) }) {
  const at = new Map();
  const sent = new Map(); // chat -> { lid, t }
  const waiting = new Set();
  let live = false; // this server keeps places
  let timer = null;

  function move(ch, lid) {
    const n = whole(lid);
    if (!n || n <= (at.get(ch) || 0)) return false;
    at.set(ch, n);
    return true;
  }

  function push(ch) {
    waiting.delete(ch);
    const lid = at.get(ch) || 0;
    if (!live || lid <= (sent.get(ch)?.lid || 0)) return;
    if (send(ch, lid) !== false) sent.set(ch, { lid, t: now() });
  }

  function flush() {
    timer = null;
    for (const ch of [...waiting]) push(ch);
  }

  return {
    /** Whether the server you are on keeps places. */
    get live() {
      return live;
    },
    /** The line you have read to, 0 for none known. */
    of: (ch) => at.get(ch) || 0,
    /** Places from the site ({ lid, n }) or the server (lid): what they know, nothing to send back. */
    take(places) {
      for (const [ch, p] of Object.entries(places && typeof places === 'object' ? places : {})) {
        const lid = whole(p && typeof p === 'object' ? p.lid : p);
        move(ch, lid);
        if (lid > (sent.get(ch)?.lid || 0)) sent.set(ch, { lid, t: 0 });
      }
    },
    /** The server said channel_places: it keeps them. */
    start(places) {
      live = true;
      this.take(places);
      for (const ch of at.keys()) push(ch);
    },
    /** The socket is gone; the next one says again whether it keeps places. */
    stop() {
      live = false;
    },
    /** Read elsewhere, in another window of yours. True when it moved. */
    heard(ch, lid) {
      const moved = move(ch, lid);
      if (moved) sent.set(ch, { lid: at.get(ch), t: sent.get(ch)?.t || 0 });
      return moved;
    },
    /** The newest line on screen in a chat now. */
    read(ch, lid) {
      if (!move(ch, lid)) return;
      const last = sent.get(ch)?.t || 0;
      if (now() - last >= every) {
        push(ch);
        return;
      }
      waiting.add(ch);
      timer ??= later(flush, every);
      timer?.unref?.();
    },
    /** Everything that waits, now (the page is going away). */
    flush,
  };
}
