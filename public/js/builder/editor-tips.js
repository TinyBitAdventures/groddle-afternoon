/**
 * LEVEL BUILDER first-run tips (the LocoDeco video review, research/coverage/
 * locodeco-video-review-2026-11-29.md item 5). LocoDeco kept an "Editor tips!" box on screen;
 * ours is a small docked box with three steps for someone who has never built a street: place a
 * ground piece, draw a platform on it, walk on it. Each step ticks itself when it is done; the box
 * can be closed, and both are remembered in localStorage (TIPS_KEY) for every draft.
 *
 *   mountTips({ el, btn, store, onWalk }) -> { box, done(step), state() }
 */

export const TIPS_KEY = 'groddle.builder.tips';

export const TIPS = Object.freeze([
  Object.freeze({ id: 'ground', title: 'Place a ground piece', text: 'Open the deco picker (D), choose Ground and click a piece. It lands in the middle of the view.' }),
  Object.freeze({ id: 'platform', title: 'Draw a platform on it', text: 'Choose Platform (Q) and drag along the top of the ground. That line is what feet stand on.' }),
  Object.freeze({ id: 'walk', title: 'Walk on it', text: 'Press Walk (P) and use the arrow keys and Space. Press P again to go back to building.' }),
]);
const IDS = TIPS.map((t) => t.id);

/** PURE: the stored state, cleaned: { done: [step ids, in TIPS order], closed }. */
export function readTips(stored) {
  const done = Array.isArray(stored?.done) ? IDS.filter((id) => stored.done.includes(id)) : [];
  return { done, closed: stored?.closed === true };
}

/** PURE: the state with a step done (unknown steps change nothing). */
export function markTip(state, id) {
  const s = readTips(state);
  if (!IDS.includes(id) || s.done.includes(id)) return s;
  return readTips({ ...s, done: [...s.done, id] });
}

/** PURE: the step to do next (the first not done), or null when all three are. */
export function nextTip(state) {
  const s = readTips(state);
  return TIPS.find((t) => !s.done.includes(t.id)) || null;
}

/** PURE: whether the box shows: not closed, and a step is still to do. */
export function tipsShown(state) {
  const s = readTips(state);
  return !s.closed && Boolean(nextTip(s));
}

export function mountTips({ el, btn, store, onWalk = null }) {
  let state = readTips(store.get(TIPS_KEY, null));
  const list = el('ol', { class: 'builder-tips-list' });
  const close = btn('Close', { class: 'builder-mini', 'data-builder-tips-close': '', 'aria-label': 'Close the first steps' });
  const box = el('section', { class: 'builder-tips', 'aria-labelledby': 'builder-tips-title', 'data-builder-tips': '' },
    el('div', { class: 'builder-row' }, el('h2', { class: 'builder-h', id: 'builder-tips-title', text: 'First steps' }), close),
    list);
  function render() {
    box.hidden = !tipsShown(state);
    const next = nextTip(state);
    list.replaceChildren(...TIPS.map((t) => {
      const isDone = state.done.includes(t.id);
      const li = el('li', { 'data-tip': t.id, 'data-done': isDone ? '1' : '0', 'aria-current': next?.id === t.id ? 'step' : null },
        el('b', { text: t.title }), isDone ? el('span', { class: 'builder-sub', text: ' Done.' }) : null);
      if (next?.id === t.id) {
        li.append(el('p', { class: 'builder-sub', text: t.text }));
        if (t.id === 'walk' && onWalk) li.append(btn('Walk now', { class: 'builder-mini', onclick: () => onWalk() }));
      }
      return li;
    }));
  }
  close.addEventListener('click', () => {
    state = { ...state, closed: true };
    store.set(TIPS_KEY, state);
    render();
  });
  render();
  return {
    box,
    /** A step was done (the editor calls this when it sees one). */
    done(id) {
      const next = markTip(state, id);
      if (next.done.length === state.done.length) return;
      state = next;
      store.set(TIPS_KEY, state);
      render();
    },
    state: () => ({ ...state, done: [...state.done] }),
  };
}
