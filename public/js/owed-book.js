/**
 * Owed results (root R3, 2026-12-06): the page's half of groddle-afternoon-server owe.go.
 *
 * The server keeps a player's result (Radiate's end, a Greeter summons that ended, a race's end,
 * a spice or key picked up, a Rook defeat's XP, a charades win, a grave's recognition, a Quarter
 * claim or give-up) for the character, not the socket, with an `oid`, and sends it again on every
 * connect and street join until the page answers `owed_ack {id}`. The page applies each oid once:
 * the oids it has applied are in the save (this book, realtime-feature's slice), and the ack goes
 * only after the save that holds the result has landed (savedThrough), so a reload, a dropped
 * socket or a second browser neither loses it nor applies it twice.
 *
 * Features register with the realtime client: client.owed('radiate_done', (msg) => ...). A handler
 * returns false when it cannot take the message yet (it comes again on the next join); anything
 * else means taken (applied, or nothing to apply).
 */

/** The server forgets an owed result no page acked in 14 days (owe.go oweKeep); the page keeps a day more. */
export const OWED_KEEP_MS = 15 * 24 * 60 * 60 * 1000;
/** Applied oids kept at most (the oldest go first). */
export const OWED_MAX = 2000;
/** owe.go oweIDRe: the kind, a colon, the module's id. */
export const OID_RE = /^[a-z][a-z0-9_]{0,39}:[A-Za-z0-9_.:-]{1,96}$/;

/**
 * The applied oids, with when each was applied.
 * @param {{ now?: () => number }} [opts]
 */
export function createOwedBook({ now = () => Date.now() } = {}) {
  /** @type {Map<string, number>} oid -> applied at (ms) */
  let applied = new Map();

  function prune() {
    const cut = now() - OWED_KEEP_MS;
    for (const [oid, at] of applied) if (!(at >= cut)) applied.delete(oid);
    while (applied.size > OWED_MAX) applied.delete(applied.keys().next().value);
  }

  return {
    has(oid) { return applied.has(String(oid)); },
    add(oid) {
      const id = String(oid);
      if (!OID_RE.test(id)) return;
      applied.delete(id);
      applied.set(id, now());
      prune();
    },
    get size() { return applied.size; },
    /** The saved shape: [[oid, at], ...], oldest first. */
    save() {
      prune();
      return [...applied.entries()];
    },
    restore(rows) {
      applied = new Map();
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!Array.isArray(row)) continue;
        const [oid, at] = row;
        if (typeof oid === 'string' && OID_RE.test(oid) && Number.isFinite(at)) applied.set(oid, at);
      }
      prune();
    },
  };
}
