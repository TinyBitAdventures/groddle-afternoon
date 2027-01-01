/**
 * NAME COLOURS (#709): a player's name wears one colour in the chat panel and in their speech bubble.
 *
 * Glitch gave each speaker the next chat_element_others_N colour in the order they first spoke that
 * session (RightSideManager.as 803-822 getPCColorIndex) and used the same colour for the name in their
 * bubble (AvaChatBubbleManager.as 117-119); your own name was chat_element_you (0xaa322a).
 * Ours (Austin 2026-11-26, #709): one fixed colour per player, picked from their stable player id
 * (not their display name), so a name keeps its colour across days and devices. A line with no
 * player id (solo companions) is keyed by its name. The palette is Glitch's six chat colours as
 * recovered from a 2011 frame (style.css --c-classic-name-N, FROM FRAME), the green and the olive a
 * shade darker so all six read 4.5:1 on the cream panel: style.css --c-chat-name-N, which the chat
 * uses (data-name-colour="N" on the name); the bubbles, drawn on the canvas, use the numbers here.
 *
 * YOUR PICK (I1309, Austin 2026-12-30): a player may choose one of the six for their own name, from the
 * menu on it in chat. The site keeps it (groddle-afternoon-site src/NameColour.php) and checks it; every
 * pick is loaded once (features/name-colour-feature.js, and the website's community/chat-app.js) into
 * the picks here, so every place that asks for a player's colour gets it. A player without one keeps
 * the colour above. Your own name wears your pick for you too (#2240, Austin 2026-12-31); without one it is yours as before,
 * violet in Modern and red in Classic.
 */

/** Glitch's chat name colours, each 4.5:1 or better on the cream panel (#fbf5ea): style.css --c-chat-name-0..5. */
export const NAME_PALETTE = Object.freeze([0x5c7827, 0x344b9f, 0x806e29, 0x55349f, 0x34739f, 0x6c5745]);

/** Your own name: Modern's violet (style.css --c-violet-49, --accent); Classic's chat_element_you (--c-classic-you). */
export const YOU_MODERN = 0x6b4c9e;
export const YOU_CLASSIC = 0xaa322a;

/** PURE: the key a player's colour hangs on: their id when they have one, else their name. */
export function nameColourKey(playerId, name = '') {
  const n = Number(playerId);
  if (Number.isFinite(n) && n > 0) return `id:${Math.floor(n)}`;
  const s = typeof playerId === 'string' ? playerId.trim() : '';
  if (s && s !== '0') return `id:${s}`;
  return `name:${String(name || '')}`;
}

/** PURE: the palette slot (0..n-1) for a key (FNV-1a with a final mix, so near ids land apart). */
export function nameColourSlot(key, n = NAME_PALETTE.length) {
  const s = String(key ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) % Math.max(1, n);
}

/** Player id -> the slot they picked. */
const picks = new Map();
const pickListeners = new Set();
const slotOk = (c) => Number.isInteger(c) && c >= 0 && c < NAME_PALETTE.length;
const told = () => { for (const fn of [...pickListeners]) fn(); };

/** Every pick there is: { "<player id>": 0 to 5 }. What is not one of the six is left out. */
export function setNamePicks(all) {
  picks.clear();
  for (const [id, c] of Object.entries(all || {})) if (Number(id) > 0 && slotOk(c)) picks.set(Number(id), c);
  told();
}

/** One player's pick changed; null: the game's own choice again. */
export function setNamePick(playerId, c) {
  const id = Number(playerId);
  if (!(id > 0) || (c !== null && !slotOk(c))) return;
  if ((picks.get(id) ?? null) === c) return;
  if (c === null) picks.delete(id);
  else picks.set(id, c);
  told();
}

/** The slot a player picked, or null. */
export function namePick(playerId) {
  return picks.get(Number(playerId)) ?? null;
}

/** fn() after a pick changed. Returns how to stop. */
export function onNamePicks(fn) {
  pickListeners.add(fn);
  return () => pickListeners.delete(fn);
}

export const NAME_COLOUR_NAMES = Object.freeze(['Green', 'Blue', 'Olive', 'Violet', 'Teal', 'Brown']);
export const NAME_COLOUR_TEXT = Object.freeze({
  title: 'Your name in chat',
  tip: 'Your name in this colour, for you and everybody else.',
  auto: 'No choice',
  autoTip: (own) => `You see your own name in ${own}, and others see it in one of the six.`,
  own: 'You. Pick the colour of your name',
  failed: 'That didn\'t change. Try again in a moment.',
});

/** PURE: the rows of the menu on your own name; `pick` is the slot you have, or null; Classic draws yours red. */
export function nameColourRows(pick = null, { classic = false } = {}) {
  return [
    ...NAME_COLOUR_NAMES.map((label, i) => ({ id: `colour-${i}`, label, tip: NAME_COLOUR_TEXT.tip, className: `name-pick name-pick-${i}`, current: pick === i })),
    { id: 'colour-auto', label: NAME_COLOUR_TEXT.auto, tip: NAME_COLOUR_TEXT.autoTip(classic ? 'red' : 'violet'), className: 'name-pick', current: pick === null },
  ];
}

/** PURE: the pick a row stands for: 0 to 5, null for no choice, undefined for another row. */
export function nameColourOfRow(id) {
  if (id === 'colour-auto') return null;
  const m = /^colour-([0-5])$/.exec(String(id || ''));
  return m ? Number(m[1]) : undefined;
}

/** PURE: what is said once it changed. */
export function nameColourSaid(c) {
  return c === null ? 'The game picks the colour of your name again.' : `Your name is ${NAME_COLOUR_NAMES[c].toLowerCase()} in chat now.`;
}

/** A player's slot from their id (or name when they have none): the one they picked, else the game's. */
export function playerNameSlot(playerId, name = '') {
  const own = namePick(playerId);
  if (own !== null) return own;
  return nameColourSlot(nameColourKey(playerId, name));
}

/** The colour (a number, for the canvas) of a speaker's name; `mine` is you, in `classic` or Modern: your pick, else yours. */
export function playerNameColour(playerId, name = '', { mine = false, classic = false } = {}) {
  if (mine && namePick(playerId) === null) return classic ? YOU_CLASSIC : YOU_MODERN;
  return NAME_PALETTE[playerNameSlot(playerId, name)];
}
