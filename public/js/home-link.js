/**
 * I1426: a link that opens the game at a player's home street, /play/online/#home=<player id>: a profile's Visit Home
 * Street (the site's src/HomeLink.php, which web chat can use too, I1260). features/neighbours-mp-feature.js runs it.
 *
 * Source: a Glitch profile's Visit Home Street button, and the player menu's (js/neighbours-mp.js VISIT_VERB).
 *
 * Anybody can write such a link, so it says who and no more: no name, no room, no place to stand. The visit is the
 * game's own (visitHome), asked of the site as one from a profile (`via`), where the site holds it to the profile's
 * rule again (HomeLink::may): listed, neither of you blocking the other, and visits allowed.
 */

/** How the visit is asked for: the site's HomeLink::VIA. */
export const HOME_LINK_VIA = 'profile';
/** How long a link waits for the game to be online, then it is let go. */
export const HOME_LINK_KEPT_MS = 90_000;

/** PURE: the player a hash names, or 0. */
export function homeLinkFrom(hash) {
  const m = /^#home=([1-9]\d{0,11})$/.exec(String(hash || ''));
  return m ? Number(m[1]) : 0;
}

/**
 * Takes a link out of the address once, so a reload does not go there again, and holds it until the visit can start.
 * `tick({ ready, go })` every frame: `go(id)` once `ready`; true while it holds a link and when it lets one go.
 */
export function createHomeLink(win = globalThis, clock = () => Date.now()) {
  let id = 0;
  let until = 0;
  return {
    tick({ ready = false, go } = {}) {
      const found = homeLinkFrom(win.location?.hash);
      if (found) {
        try { win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search); } catch { /* the hash stays */ }
        id = found;
        until = clock() + HOME_LINK_KEPT_MS;
      }
      if (!id) return false;
      if (!ready && clock() <= until) return true;
      const to = id;
      id = 0;
      if (ready) go?.(to);
      return true;
    },
  };
}
