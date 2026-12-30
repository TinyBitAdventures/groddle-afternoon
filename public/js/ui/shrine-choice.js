/**
 * I594 (Austin 2026-12-30, the smaller version): at a shrine whose Giant's favor is full, a small card asks
 * what it should be: an Emblem, or faster learning of the skill being studied. Ours: Glitch gave the Emblem on
 * its own, on a donation and on a walk past (npc_shrine_*.js onPlayerCollision), and favor could be spent on
 * learning only from check favor, before it was full. It is asked only while a skill is being studied that the
 * favor would shorten; everyone else gets the Emblem as before. Walking away keeps the favor full.
 *
 * The rules (shrineChoiceRows) are pure; the card is DOM over the street, kept above the shrine by game.js.
 */
import { bindNumberKeys } from './number-keys.js?v=f3480c2c';

/** Less time saved than this is not worth a question (a skill about to finish). */
export const SHRINE_CHOICE_MIN_SEC = 60;

const ORDINAL = (n) => {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
};

/**
 * PURE: whether the shrine asks. `ready`: the favor is full; `hall`: a Group Hall's shrine, which leaves the
 * claiming to you in its own window; `quote`: shrines.js quoteFavorSpend.
 */
export function shrineAsks({ ready = false, hall = false, quote = null } = {}) {
  return Boolean(ready && !hall && quote?.ok && quote.speedUp >= SHRINE_CHOICE_MIN_SEC);
}

/**
 * PURE: the card's words. `held` Emblems of this Giant already earned, `next` what the one after this costs,
 * `room` whether the pack has room for it, `skill` its name, `time` the time saved in words, `spend` of `favor`.
 */
export function shrineChoiceRows({ giant, held = 0, next = 0, room = true, skill = '', time = '', spend = 0, favor = 0 }) {
  return {
    head: `Your favor with ${giant} is full.`,
    ask: 'What would you like for it?',
    rows: [
      {
        id: 'emblem',
        title: `An Emblem of ${giant}`,
        note: !room ? 'Your pack has no room for it' : `Your ${held ? ORDINAL(held + 1) : 'first'}. The next costs ${next.toLocaleString('en-US')} favor`,
        off: !room,
      },
      {
        id: 'learn',
        title: 'Learn faster',
        note: `${skill}, ${time} sooner${spend < favor ? `, for ${spend.toLocaleString('en-US')} favor` : ''}`,
        off: false,
      },
    ],
  };
}

/** The card. deps: { mount(), onPick(id), onClose() }. show(data) draws only what changed; place() sets it above a box. */
export function createShrineChoice(deps) {
  let root = null;
  let shown = '';

  function build() {
    root = document.createElement('section');
    root.id = 'shrine-choice';
    root.className = 'shrine-choice';
    root.setAttribute('role', 'group');
    root.setAttribute('aria-labelledby', 'shrine-choice-head');
    root.hidden = true;
    root.innerHTML = '<p id="shrine-choice-head" aria-live="polite"><b></b> <span></span></p><button type="button" class="shrine-choice-x" aria-label="Not now">×</button><div class="shrine-choice-rows"></div>';
    root.querySelector('.shrine-choice-x').addEventListener('click', () => deps.onClose());
    root.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-shrine-choice]');
      if (b && b.getAttribute('aria-disabled') !== 'true') deps.onPick(b.dataset.shrineChoice);
    });
    // A press on the card is not a walk to the street under it.
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    (deps.mount?.() || document.body).append(root);
    bindNumberKeys(root, { rows: () => root.querySelectorAll('[data-shrine-choice]') });
  }

  return {
    isOpen: () => Boolean(root && !root.hidden),
    show(data, art) {
      if (!root) build();
      const key = JSON.stringify([data, art]);
      if (key !== shown) {
        shown = key;
        root.querySelector('p b').textContent = data.head;
        root.querySelector('p span').textContent = data.ask;
        root.querySelector('.shrine-choice-rows').replaceChildren(...data.rows.map((row, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `shrine-choice-row is-${row.id}`;
          b.dataset.shrineChoice = row.id;
          if (row.off) b.setAttribute('aria-disabled', 'true');
          const img = document.createElement('img');
          img.alt = '';
          img.src = art[row.id];
          const words = document.createElement('span');
          const title = document.createElement('b');
          title.textContent = row.title;
          const note = document.createElement('small');
          note.textContent = row.note;
          words.append(title, note);
          const cap = document.createElement('kbd');
          cap.setAttribute('aria-hidden', 'true');
          cap.textContent = String(i + 1);
          b.append(img, words, cap);
          return b;
        }));
      }
      root.hidden = false;
    },
    /** Above `box` (the shrine, in the mount's own pixels), kept inside `view` ({ left, top, right, bottom }). */
    place(box, view) {
      if (!root || root.hidden || !box) return;
      const w = root.offsetWidth;
      const h = root.offsetHeight;
      const mid = (box.left + box.right) / 2;
      const left = Math.max(view.left + 8, Math.min(view.right - w - 8, mid - w / 2));
      const top = Math.max(view.top + 8, Math.min(view.bottom - h - 8, box.top - h - 14));
      const at = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      if (root.style.transform !== at) root.style.transform = at;
      root.style.setProperty('--tail', `${Math.round(Math.max(20, Math.min(w - 20, mid - left)))}px`);
    },
    hide() {
      if (root) root.hidden = true;
    },
  };
}
