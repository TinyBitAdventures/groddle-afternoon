/**
 * "Nettie Thimble just left for Estevan Hummock." in Local when a buddy goes (I1360, Austin 2026-12-31: buddies only).
 * Glitch said it of everybody (GSJS locations/location.js 989-996, a hidden place got a joke).
 *
 * It says only what the buddies list says already: the realtime server tells your game a buddy's new street right after
 * they leave (groddle-afternoon-server buddies.go joined, buddy_moved), and tells it nothing of one who appears offline or
 * while either of you blocks the other. So the line waits for that word, TRAIL_WAIT_MS at most:
 *   a street everybody finds on the Map (js/named-place.js)     "just left for <street>", the street a link
 *   any other place (a home, a quest room, a race, the Lab)     "just left for a secret place"
 *   no word (they logged off, went offline, or their game is slow)    "left", as for everybody else
 *
 * PURE but for its clock: features/buddies-feature.js says who is a buddy and passes the server's words on.
 */
export const TRAIL_WAIT_MS = 1000;
export const TRAIL_TEXT = Object.freeze({
  left: (name) => `${name} left.`,
  street: (name, link) => `${name} just left for ${link}.`,
  secret: (name) => `${name} just left for a secret place.`,
});

/** `place(tsid)`: the street's link for chat, or '' for one that is not named. `later(fn, ms)` answers its cancel. */
export function createBuddyTrail({ place, waitMs = TRAIL_WAIT_MS, later = (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); } } = {}) {
  /** id -> { name, say, stop, secret }: those who left and whose line has not been said. */
  const gone = new Map();

  function end(id, line) {
    const g = gone.get(id);
    if (!g) return;
    gone.delete(id);
    g.stop();
    g.say(line);
  }
  const plain = (id) => end(id, TRAIL_TEXT.left(gone.get(id)?.name));

  return {
    /** A buddy your list shows online left your street; `say(line)` is told once. */
    left(id, name, say) {
      plain(id);
      const g = { name, say, secret: false, stop: () => {} };
      gone.set(id, g);
      g.stop = later(() => end(id, g.secret ? TRAIL_TEXT.secret(name) : TRAIL_TEXT.left(name)), waitMs);
    },
    /** The server's word on where they are now ('' : a private place, or between two streets, so the real one may still come). */
    moved(id, street) {
      const g = gone.get(id);
      if (!g) return;
      const link = street ? place(street) : '';
      if (link) end(id, TRAIL_TEXT.street(g.name, link));
      else if (street) end(id, TRAIL_TEXT.secret(g.name));
      else g.secret = true;
    },
    /** They went offline, or are back on your street: nothing more to wait for. */
    plain,
    /** You left the street yourself: what is waiting is said now. */
    flush() {
      for (const id of [...gone.keys()]) plain(id);
    },
    get waiting() { return gone.size; },
  };
}
