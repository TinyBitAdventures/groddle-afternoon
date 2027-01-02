/**
 * The tag beside a dragged stack: what letting go here does ("Put in Gathering"), or in red why it does nothing
 * ("Sell Me is full"). I1409: Glitch's Cursor.showTip (Cursor.as 54-85: right of the picture it drags, its middle on
 * the pointer's), which PackDisplayManager.as 725-741 fills in; gifts-feature.js had the only one here ("Give"). One
 * tag for the page, since there is one drag. On touch it stands above the finger and the lifted picture (ours).
 * style.css .drag-tip draws it.
 */
import { PACK_COPY } from '../pack-slots.js?v=0b3145e8';

/** From the pointer to the tag: past half a pack slot's picture (Cursor.as: half its width and 10). */
export const TIP_BESIDE = 36;
/** From the finger up to the tag: over the lifted picture, which is as tall as its slot and centred on the finger. */
export const TIP_ABOVE = 44;
const EDGE = 8;

/** PURE: the tag's corner for a pointer at x, y, kept inside a w by h view; past the right edge it goes to the other side. */
export function dragTipSpot({ x, y, tw, th, w, h, touch = false }) {
  const inside = (v, max) => Math.round(Math.max(EDGE, Math.min(v, max - EDGE)));
  if (touch) return { left: inside(x - tw / 2, w - tw), top: inside(y - TIP_ABOVE - th, h - th) };
  const right = x + TIP_BESIDE;
  return { left: inside(right + tw > w - EDGE ? x - TIP_BESIDE - tw : right, w - tw), top: inside(y - th / 2, h - th) };
}

/**
 * PURE (I1409): the words for a pack stack held over a slot or a bag, { parts, no }, or null for none. `result` is what
 * the move would answer (pack-slots.js moveStack), `bag` the bag it would go into by name ('' for the pack), `same` when
 * that is where it is already. The words are the server's (GSJS main.js 5398-5441) and PackDisplayManager.as 761's.
 */
export function packTipWords(result, { bag = '', same = false } = {}) {
  if (!result || result.reason === 'missing') return null;
  if (result.ok) return { parts: bag && !same ? ['Put in ', { b: bag }] : [PACK_COPY.moveHere], no: false };
  // Its own slot, or a full stack of the same thing: nothing to say, as nothing moves.
  if (!result.reason) return null;
  if (bag && result.reason === PACK_COPY.noRoom(bag)) return { parts: [{ b: bag }, ' is full'], no: true };
  if (bag && result.reason === PACK_COPY.wontHold(bag)) return { parts: [{ b: bag }, " can't hold that"], no: true };
  return { parts: [result.reason], no: true };
}

let tip = null;
let shown = '';
let size = { tw: 0, th: 0 };

/** Show the tag by the pointer ({ x, y } in client px). `parts`: strings and { b } for a name in bold; none hides it. */
export function showDragTip(parts, { x = 0, y = 0, no = false, touch = false } = {}) {
  const words = (Array.isArray(parts) ? parts : [parts]).filter(Boolean);
  if (!words.length) {
    hideDragTip();
    return;
  }
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'drag-tip';
    tip.dataset.dragTip = '';
    // The pointer has the words; a screen reader hears the drop's own line.
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);
  }
  const key = `${no ? '!' : ''}${JSON.stringify(words)}`;
  if (key !== shown || tip.hidden) {
    shown = key;
    tip.replaceChildren(...words.map((p) => {
      if (typeof p === 'string') return document.createTextNode(p);
      const b = document.createElement('b');
      b.textContent = p.b;
      return b;
    }));
    tip.classList.toggle('is-no', no === true);
    tip.hidden = false;
    size = { tw: tip.offsetWidth, th: tip.offsetHeight };
  }
  const at = dragTipSpot({ x, y, ...size, w: window.innerWidth, h: window.innerHeight, touch });
  tip.style.left = `${at.left}px`;
  tip.style.top = `${at.top}px`;
}

export function hideDragTip() {
  if (tip) tip.hidden = true;
}
