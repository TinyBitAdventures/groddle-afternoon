/**
 * What the Rook's waves (I720) and the hug and kiss windows (I317) show in the page: the "Wave 2 of 3"
 * pill, the one card under it (js/rook-waves.js rookCard: knocked down, helping, the window, dizzy) and
 * the short "Stunned 5 s longer" note. The styles are in style.css (.rook-waves). Every word from a
 * player (a name) goes in as text.
 */
const ICONS = Object.freeze({
  rook: 'assets/sprites/icons/rook_head@3x.webp',
  bear: 'assets/sprites/icons/emotional_bear@3x.webp',
});
const NOTE_MS = 2200;

const el = (tag, cls) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
};
const put = (n, text) => { if (n.textContent !== text) n.textContent = text; };

/** Mounted in `host` (#game-root) on first use. onAct({ act, id, key }): the card's button. */
export function createRookWavesView(host, { onAct } = {}) {
  const root = el('div', 'rook-waves');
  root.id = 'rook-waves';
  const pill = el('div', 'rook-waves-pill');
  const card = el('div', 'rook-waves-card');
  const icon = el('img');
  icon.alt = '';
  icon.draggable = false;
  const body = el('div', 'rook-waves-body');
  // Read out when it changes kind, not at each second of a countdown.
  const said = el('span', 'rook-waves-said');
  said.setAttribute('role', 'status');
  const text = el('span', 'rook-waves-text');
  const hint = el('span', 'rook-waves-hint');
  const bar = el('span', 'rook-waves-bar');
  const barText = el('span');
  const track = el('span', 'rook-waves-track');
  const fill = el('i');
  track.append(fill);
  bar.append(barText, track);
  const button = el('button', 'rook-waves-do');
  button.type = 'button';
  body.append(text, hint, bar, button);
  const time = el('b', 'rook-waves-time');
  card.append(icon, body, time);
  const note = el('div', 'rook-waves-note');
  note.setAttribute('role', 'status');
  root.append(pill, card, said, note);
  host.append(root);
  let act = null;
  let kind = '';
  let noteTimer = 0;
  button.addEventListener('click', () => { if (act) onAct?.(act); });
  // The game's own keys never hear the button's Enter and Space.
  button.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
  pill.hidden = card.hidden = note.hidden = true;

  return {
    root,
    /** { wave: { text, hint } | null, card: rookCard() } */
    show({ wave = null, card: c = null } = {}) {
      root.hidden = !wave && !c && note.hidden;
      pill.hidden = !wave;
      if (wave) {
        put(pill, wave.text);
        if (pill.title !== wave.hint) pill.title = wave.hint;
      }
      card.hidden = !c;
      if (!c) {
        kind = '';
        act = null;
        put(said, '');
        return;
      }
      card.dataset.kind = c.kind;
      const src = ICONS[c.icon];
      if (icon.getAttribute('src') !== src) icon.src = src;
      put(text, c.text);
      put(hint, c.hint || '');
      hint.hidden = !c.hint;
      put(time, c.time || '');
      time.hidden = !c.time;
      bar.hidden = !c.bar;
      if (c.bar) {
        put(barText, c.bar.text);
        fill.style.width = `${Math.round(c.bar.share * 100)}%`;
      }
      act = c.button;
      button.hidden = !c.button;
      if (c.button) put(button, c.button.text);
      const now = `${c.kind}:${c.bar ? 'bar' : ''}`;
      if (now !== kind) {
        kind = now;
        put(said, c.bar ? c.bar.text : c.text);
      }
    },
    note(line) {
      put(note, line);
      note.hidden = false;
      root.hidden = false;
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => { note.hidden = true; }, NOTE_MS);
    },
    /** Where it hangs: css px in the host. */
    place(top) {
      const v = `${Math.round(top)}px`;
      if (root.style.top !== v) root.style.top = v;
    },
    drop() {
      clearTimeout(noteTimer);
      root.remove();
    },
  };
}
