/**
 * R60 (#904): a control that can't be used now says why on a tap or a click, not only on hover.
 *
 * A `disabled` button takes no click at all (the browser drops it before any handler) and its `title`
 * shows only under a mouse that rests on it, so on a phone a greyed Contribute, Make or Receive was a
 * dead spot: the tap did nothing and said nothing. Glitch's client greyed such buttons too and told the
 * reason in a tip under the cursor (tinyspeck/glitch-client, CC0: TipDisplayManager.as); a finger has no
 * cursor, so here the tap itself tells it.
 *
 * - `markOff(button, reason)`: the control stays focusable and clickable but reads as off
 *   (aria-disabled="true", the reason in `title` for a mouse and as its accessible description). A tap,
 *   click, Enter or Space on it does nothing but say the reason. `markOff(button, '')` turns it back on.
 * - `markWhyRow(node, reason)`: a whole row (a locked step) says its reason on a tap anywhere that is not
 *   a working control inside it.
 * - Where the reason shows: a `[data-why-note]` inside the closest `[data-why-host]` (said in place, a
 *   live region), else a short notice beside the control that fades after NOTE_MS.
 *
 * One capture listener on the window does it (installed by the first markOff), so it runs before any
 * handler the control has and needs nothing from the panel that drew it.
 */

export const WHY_OFF = 'data-why-off';
export const WHY_ROW = 'data-why-row';
export const WHY_HOST = 'data-why-host';
export const WHY_NOTE = 'data-why-note';
/** How long the notice beside a control stays up. */
export const NOTE_MS = 4500;

const WORKING = 'a[href], button, input, select, textarea, summary, [role="button"]';

/** Is this control on (not disabled, not aria-disabled)? */
export function isOn(node) {
  return Boolean(node) && !node.disabled && node.getAttribute?.('aria-disabled') !== 'true';
}

/**
 * Turn a control off with a reason a tap will say, or back on with an empty reason. Returns the node.
 * An input stays `readOnly` while off (no keyboard on a phone), a button stays clickable.
 */
export function markOff(node, reason) {
  if (!node) return node;
  const why = String(reason || '').trim();
  // A bare element with no attributes (unit tests' fake DOM): the plain disabled control it always was.
  if (typeof node.setAttribute !== 'function' || typeof node.getAttribute !== 'function') {
    node.disabled = Boolean(why);
    if (why) node.title = why;
    return node;
  }
  const was = node.getAttribute(WHY_OFF);
  if (!why) {
    if (was != null) {
      node.removeAttribute(WHY_OFF);
      node.removeAttribute('aria-disabled');
      if (node.title === was) {
        node.title = '';
        node.removeAttribute('title');
      }
      if (node.tagName === 'INPUT') node.readOnly = false;
    }
    return node;
  }
  node.disabled = false;
  node.setAttribute('aria-disabled', 'true');
  node.setAttribute(WHY_OFF, why);
  node.title = why;
  if (node.tagName === 'INPUT') node.readOnly = true;
  installWhyOff(node.ownerDocument?.defaultView);
  return node;
}

/** A row (or any block) that says `reason` when tapped anywhere but a working control in it. */
export function markWhyRow(node, reason) {
  if (!node || typeof node.setAttribute !== 'function') return node;
  const why = String(reason || '').trim();
  if (why) {
    node.setAttribute(WHY_ROW, why);
    installWhyOff(node.ownerDocument?.defaultView);
  } else node.removeAttribute(WHY_ROW);
  return node;
}

/**
 * The reason a click on `target` should say, or null when the click is the control's own: an off control
 * (markOff) says its reason and nothing else happens (`stop`); in a marked row, a tap that lands on no
 * working control says the row's reason and lets the click go on (`stop` false).
 */
export function whyForClick(target) {
  const start = target?.closest ? target : target?.parentElement;
  if (!start?.closest) return null;
  const off = start.closest(`[aria-disabled="true"][${WHY_OFF}]`);
  if (off) return { node: off, why: off.getAttribute(WHY_OFF), stop: true };
  const row = start.closest(`[${WHY_ROW}]`);
  if (!row) return null;
  const ctl = start.closest(WORKING);
  if (ctl && row.contains(ctl) && ctl !== row && isOn(ctl)) return null;
  return { node: row, why: row.getAttribute(WHY_ROW), stop: false };
}

/** Say `why` for `node`: in its host's note when it has one, else in a notice beside it. */
export function sayWhy(node, why) {
  const doc = node?.ownerDocument;
  if (!doc || !why) return null;
  const host = node.closest?.(`[${WHY_HOST}]`);
  const note = host?.querySelector?.(`[${WHY_NOTE}]`);
  if (note) {
    note.textContent = why;
    note.hidden = false;
    note.classList.remove('is-said');
    void note.offsetWidth;
    note.classList.add('is-said');
    return note;
  }
  return floatTip(doc, node, why);
}

let tipTimer = 0;
function floatTip(doc, node, why) {
  const win = doc.defaultView;
  let tip = doc.querySelector('.why-off-tip');
  if (!tip) {
    tip = doc.createElement('div');
    tip.className = 'why-off-tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    doc.body.append(tip);
  }
  tip.textContent = why;
  tip.hidden = false;
  const r = node.getBoundingClientRect?.();
  const vw = win?.innerWidth || 0;
  const vh = win?.innerHeight || 0;
  const w = Math.min(tip.offsetWidth || 240, Math.max(0, vw - 32));
  const h = tip.offsetHeight || 40;
  if (r && vw) {
    const left = Math.max(16, Math.min(vw - 16 - w, r.left + r.width / 2 - w / 2));
    const above = r.top - h - 8;
    const top = above >= 8 ? above : Math.min(vh - h - 8, r.bottom + 8);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }
  win?.clearTimeout?.(tipTimer);
  tipTimer = win?.setTimeout?.(() => { tip.hidden = true; }, NOTE_MS) || 0;
  return tip;
}

/** The one window listener (capture: before the control's own handlers). Safe to call again. */
export function installWhyOff(win) {
  if (!win?.addEventListener || win.__groddleWhyOff) return;
  win.__groddleWhyOff = true;
  win.addEventListener('click', (e) => {
    const hit = whyForClick(e.target);
    if (!hit?.why) return;
    if (hit.stop) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    sayWhy(hit.node, hit.why);
    hit.node.dispatchEvent?.(new win.CustomEvent('why-off', { bubbles: true, detail: { why: hit.why } }));
  }, true);
  win.addEventListener('pointerdown', (e) => {
    const tip = win.document.querySelector('.why-off-tip');
    if (tip && !tip.hidden && !tip.contains(e.target)) tip.hidden = true;
  }, true);
}
