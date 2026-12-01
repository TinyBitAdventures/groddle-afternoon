/**
 * R14 (#879): the HUD refresh (game.js updateHud, about every 0.67 s) asks every open window to draw itself
 * again. A window that empties its list and builds it anew each time makes new <img>s each time, and on an
 * iPhone a new lazy, async picture shows blank until it decodes: the Achievements window's badges blinked
 * about once a second. Two small helpers make "redraw only what changed, keep the pictures" the rule:
 *
 * - panelRedraw(): `changed(box, key)` is true when `key` (a string naming everything the list shows: its
 *   rows, their states, the filters) differs from the last one drawn into `box`; `forget(box)` forces the
 *   next draw. A window draws its rows only when changed() says so, and updates live text (a countdown)
 *   in place otherwise.
 * - pictureKeeper(): `img(src, make)` hands back the same <img> element for a picture address from one
 *   draw to the next (made by make() the first time), so a list that is rebuilt keeps its decoded pictures;
 *   `sweep()` after a draw lets go of pictures that draw no longer used. A picture that failed to load is
 *   made again next time (mark it with `failed(img)` in its onerror).
 */

export function panelRedraw() {
  const last = new WeakMap();
  return {
    changed(box, key) {
      if (!box) return false;
      if (last.get(box) === key && box.childNodes.length) return false;
      last.set(box, key);
      return true;
    },
    forget(box) {
      if (box) last.delete(box);
    },
  };
}

export function pictureKeeper() {
  let kept = new Map();
  let used = new Map();
  let handed = new Set();
  const bad = new WeakSet();
  return {
    img(src, make) {
      const key = String(src);
      let el = kept.get(key);
      // A failed picture is made again; a second use of one address in one draw gets its own element.
      if (!el || bad.has(el) || handed.has(el)) el = make();
      handed.add(el);
      if (!used.has(key)) used.set(key, el);
      return el;
    },
    failed(el) {
      if (el) bad.add(el);
    },
    sweep() {
      kept = used;
      used = new Map();
      handed = new Set();
    },
    get size() {
      return kept.size;
    },
  };
}
