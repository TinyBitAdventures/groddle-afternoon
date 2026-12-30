/**
 * Inline chat emoji shortcodes (#1470): turns known `:shortcode:` tokens inside plain chat text
 * into small pictures: vector artwork drawn here (`shapes`), the system's emoji (`glyph`), or Tiny Speck's own
 * CC0 art (`art`). Built with DOM element APIs only (never innerHTML), leaving unknown `:word:` tokens and
 * URLs untouched. The words sent and kept are the typed ones.
 *
 * I1339 (Austin 2026-12-30): the set grew from two to what players type and ask for, and js/ui/chat-picker.js
 * lists it as a colon is typed (nobody had found the first two). `also`: other words that mean the same one.
 *
 * Wired into js/chat-links.js (`appendLinkedText` and `linkifyTextNodes`), so every chat surface
 * (Local, Global, Live Help, Trade, Groups, Party, IMs, Threads, Companion, and web /chat/) gets
 * the same shortcodes automatically.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const glyph = (key, g, label, ...also) => Object.freeze({ key, code: `:${key}:`, label, glyph: g, also: Object.freeze(also) });
const art = (key, src, label, ...also) => Object.freeze({ key, code: `:${key}:`, label, art: `assets/sprites/${src}`, also: Object.freeze(also) });

/** Known chat emoji shortcodes, in display order. */
export const CHAT_EMOJIS = Object.freeze([
  glyph('shrug', '🤷', 'Shrug'),
  glyph('facepalm', '🤦', 'Facepalm'),
  glyph('sigh', '😮\u200d💨', 'Sigh'),
  glyph('grin', '😁', 'Grin'),
  glyph('smile', '😊', 'Smile'),
  glyph('joy', '😂', 'Tears of joy', 'lol'),
  glyph('rofl', '🤣', 'Rolling on the floor laughing'),
  glyph('sob', '😭', 'Sobbing', 'lolsob', 'cry', 'cries'),
  glyph('sad', '😢', 'Sad'),
  glyph('wow', '😮', 'Surprised', 'gasp'),
  glyph('think', '🤔', 'Thinking', 'research'),
  glyph('wink', '😉', 'Wink'),
  glyph('love', '😍', 'Heart eyes'),
  glyph('heart', '❤️', 'Heart'),
  glyph('hug', '🤗', 'Hug'),
  glyph('blush', '☺️', 'Blushing'),
  glyph('yawn', '🥱', 'Yawn'),
  glyph('sleep', '😴', 'Asleep', 'nap'),
  glyph('cool', '😎', 'Cool'),
  glyph('phew', '😅', 'Phew'),
  glyph('wave', '👋', 'Wave', 'waves', 'hello', 'bye'),
  glyph('clap', '👏', 'Clapping'),
  glyph('yes', '👍', 'Thumbs up', 'thumbsup'),
  glyph('thanks', '🙏', 'Thank you'),
  glyph('fingers', '🤞', 'Fingers crossed', 'crossed'),
  glyph('eyes', '👀', 'Looking'),
  glyph('tada', '🎉', 'Hooray', 'hooray'),
  glyph('sparkles', '✨', 'Sparkles'),
  glyph('star', '⭐', 'Star'),
  glyph('fire', '🔥', 'Fire'),
  glyph('hundred', '💯', 'One hundred'),
  glyph('music', '🎶', 'Music', 'song'),
  glyph('drums', '🥁', 'Drums', 'drum'),
  glyph('coffee', '☕', 'Coffee', 'tea'),
  glyph('cake', '🎂', 'Cake'),
  glyph('snow', '❄️', 'Snowflake'),
  glyph('rainbow', '🌈', 'Rainbow'),
  glyph('flower', '🌸', 'Flower'),
  art('piggy', 'encyclopedia/npc_piggy.webp', 'Piggy', 'pig'),
  art('chicken', 'encyclopedia/npc_chicken.webp', 'Chicken'),
  art('crab', 'encyclopedia/npc_crab.webp', 'Crab'),
  art('butterfly', 'icons/npc_cubimal_butterfly.webp', 'Butterfly cubimal'),
  art('rook', 'icons/npc_cubimal_rook.webp', 'Rook cubimal'),
  art('bear', 'icons/emotional_bear.webp', 'Emotional Bear'),
  art('note', 'icons/esquibeth_note_1.webp', 'A musical note'),
  Object.freeze({
    key: 'kazoo',
    code: ':kazoo:',
    label: 'Kazoo',
    viewBox: '0 0 24 24',
    shapes: Object.freeze([
      // Tapered golden kazoo body angled slightly upward toward the bell.
      Object.freeze({ tag: 'path', d: 'M3.2 15.6 L15.4 9.8 L17.6 14.4 L5.2 18.6 C4.1 19 3 18.2 2.8 17.1 C2.6 16.4 2.8 15.8 3.2 15.6 Z', fill: '#f6c33b', stroke: '#5a3512', 'stroke-width': '1.35', 'stroke-linejoin': 'round' }),
      // Underside shading along the body.
      Object.freeze({ tag: 'path', d: 'M4.4 17.5 L16.7 13.1 L17.4 14.3 L5.1 18.4 Z', fill: '#d9931e' }),
      // Resonator turret sitting on top of the kazoo.
      Object.freeze({ tag: 'path', d: 'M8.7 12.6 L7.6 9.8 L12.3 7.7 L13.4 10.6 Z', fill: '#f9d766', stroke: '#5a3512', 'stroke-width': '1.3', 'stroke-linejoin': 'round' }),
      Object.freeze({ tag: 'ellipse', cx: '9.9', cy: '8.7', rx: '2.7', ry: '1.1', transform: 'rotate(-24 9.9 8.7)', fill: '#ffe999', stroke: '#5a3512', 'stroke-width': '1.2' }),
      // Open flared bell end.
      Object.freeze({ tag: 'ellipse', cx: '16.5', cy: '12.1', rx: '1.5', ry: '2.6', transform: 'rotate(-24 16.5 12.1)', fill: '#8a4c14', stroke: '#5a3512', 'stroke-width': '1.25' }),
      // Playful kazoo buzz waves coming from the bell.
      Object.freeze({ tag: 'path', d: 'M19.1 9.5 C20.1 10.4 20.5 11.7 20.2 13', fill: 'none', stroke: '#e85d2a', 'stroke-width': '1.4', 'stroke-linecap': 'round' }),
      Object.freeze({ tag: 'path', d: 'M21.1 7.9 C22.5 9.3 23 11.4 22.5 13.5', fill: 'none', stroke: '#f08c24', 'stroke-width': '1.3', 'stroke-linecap': 'round' }),
    ]),
  }),
  Object.freeze({
    key: 'partyhat',
    code: ':partyhat:',
    label: 'Party hat',
    viewBox: '0 0 24 24',
    shapes: Object.freeze([
      // Cone hat body in festive Glitch violet-teal.
      Object.freeze({ tag: 'path', d: 'M12 4.6 L19.4 19.8 C15.8 21.3 8.2 21.3 4.6 19.8 Z', fill: '#5b5ce6', stroke: '#2c2566', 'stroke-width': '1.35', 'stroke-linejoin': 'round' }),
      // Festive diagonal stripes across the cone.
      Object.freeze({ tag: 'path', d: 'M9.3 10.2 L15.8 12.4 L17 14.9 L8.1 12.7 Z', fill: '#ffcb3d' }),
      Object.freeze({ tag: 'path', d: 'M6.8 15.3 L18.1 17.1 L19 19.1 C15.4 20.4 8.6 20.4 5.2 19.1 Z', fill: '#35c2a8' }),
      // Re-stroke cone outline cleanly over the stripes.
      Object.freeze({ tag: 'path', d: 'M12 4.6 L19.4 19.8 C15.8 21.3 8.2 21.3 4.6 19.8 Z', fill: 'none', stroke: '#2c2566', 'stroke-width': '1.35', 'stroke-linejoin': 'round' }),
      // Scalloped celebratory brim puffs.
      Object.freeze({ tag: 'circle', cx: '6.3', cy: '19.8', r: '1.6', fill: '#ff6b8b', stroke: '#2c2566', 'stroke-width': '1.1' }),
      Object.freeze({ tag: 'circle', cx: '10.1', cy: '20.5', r: '1.6', fill: '#ffcb3d', stroke: '#2c2566', 'stroke-width': '1.1' }),
      Object.freeze({ tag: 'circle', cx: '13.9', cy: '20.5', r: '1.6', fill: '#ff6b8b', stroke: '#2c2566', 'stroke-width': '1.1' }),
      Object.freeze({ tag: 'circle', cx: '17.7', cy: '19.8', r: '1.6', fill: '#ffcb3d', stroke: '#2c2566', 'stroke-width': '1.1' }),
      // Pom-pom at the peak.
      Object.freeze({ tag: 'circle', cx: '12', cy: '4', r: '2.3', fill: '#ff6b8b', stroke: '#2c2566', 'stroke-width': '1.2' }),
      // Confetti sparkles.
      Object.freeze({ tag: 'circle', cx: '4.6', cy: '7.6', r: '1.1', fill: '#ffcb3d' }),
      Object.freeze({ tag: 'circle', cx: '19.6', cy: '6.8', r: '1.1', fill: '#35c2a8' }),
      Object.freeze({ tag: 'circle', cx: '20.6', cy: '11.4', r: '0.9', fill: '#ff6b8b' }),
    ]),
  }),
]);

const BY_KEY = new Map([...CHAT_EMOJIS.flatMap((e) => (e.also || []).map((w) => [w, e])), ...CHAT_EMOJIS.map((e) => [e.key, e])]);
/** The art's address: this file is served from the game's js folder, to the game and to the website alike. */
const artUrl = (src) => new URL(`../${src}`, import.meta.url).href;
const SHORTCODE_RE = /:([a-z0-9_]+):/gi;

/** PURE: look up a chat emoji by key or `:shortcode:` (case-insensitive), or null. */
export function chatEmojiOf(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/^:|:$/g, '');
  return BY_KEY.get(s) || null;
}

/** PURE: cheap check whether `text` holds at least one known `:shortcode:`. */
export function hasChatEmoji(text) {
  const s = String(text ?? '');
  if (!s.includes(':')) return false;
  SHORTCODE_RE.lastIndex = 0;
  for (let m = SHORTCODE_RE.exec(s); m; m = SHORTCODE_RE.exec(s)) {
    if (BY_KEY.has(m[1].toLowerCase())) return true;
  }
  return false;
}

/**
 * PURE: cut plain text into words and known chat emoji shortcodes, in order:
 * `[{ text }]` and `[{ text: raw, emoji }]`. Adjacent words are merged; unknown `:foo:` stays text.
 */
export function emojiSegments(text) {
  const s = String(text ?? '');
  const out = [];
  const words = (w) => {
    if (!w) return;
    const last = out.at(-1);
    if (last && !last.emoji) last.text += w;
    else out.push({ text: w });
  };
  let at = 0;
  SHORTCODE_RE.lastIndex = 0;
  for (let m = SHORTCODE_RE.exec(s); m; m = SHORTCODE_RE.exec(s)) {
    const def = BY_KEY.get(m[1].toLowerCase());
    if (!def) continue;
    words(s.slice(at, m.index));
    out.push({ text: m[0], emoji: def });
    at = m.index + m[0].length;
  }
  words(s.slice(at));
  return out;
}

/** Build the inline `<span class="chat-emoji">` element for one known emoji (safe DOM APIs only). */
export function chatEmojiElement(doc, def, raw = def.code) {
  const span = doc.createElement('span');
  span.setAttribute('class', `chat-emoji chat-emoji-${def.key}`);
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', def.label);
  span.setAttribute('title', def.code);
  span.setAttribute('data-chat-emoji', def.key);
  if (def.glyph) {
    span.setAttribute('class', `chat-emoji chat-emoji-glyph chat-emoji-${def.key}`);
    span.textContent = def.glyph;
  } else if (def.art) {
    span.setAttribute('class', `chat-emoji chat-emoji-art chat-emoji-${def.key}`);
    const img = doc.createElement('img');
    img.setAttribute('src', artUrl(def.art));
    img.setAttribute('alt', '');
    img.setAttribute('draggable', 'false');
    span.append(img);
  } else if (typeof doc.createElementNS === 'function') {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', def.viewBox || '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const shape of def.shapes || []) {
      const node = doc.createElementNS(SVG_NS, shape.tag);
      for (const [k, v] of Object.entries(shape)) {
        if (k !== 'tag') node.setAttribute(k, String(v));
      }
      svg.append(node);
    }
    span.append(svg);
  } else {
    span.textContent = raw;
  }
  return span;
}

/**
 * Append plain text to `parent`, turning known `:shortcode:` tokens into inline emoji spans.
 * Returns the number of emoji nodes created.
 */
export function appendEmojiText(parent, text, { doc = globalThis.document } = {}) {
  let count = 0;
  for (const seg of emojiSegments(text)) {
    if (!seg.emoji) {
      parent.append(doc.createTextNode(seg.text));
      continue;
    }
    parent.append(chatEmojiElement(doc, seg.emoji, seg.text));
    count += 1;
  }
  return count;
}

/**
 * PURE: the pictures whose word starts with what is typed after a colon, the set's own words before the others
 * that mean the same; every one for ''.
 */
export function matchEmojis(typed, list = CHAT_EMOJIS) {
  const t = String(typed || '').toLowerCase();
  const own = list.filter((e) => e.key.startsWith(t));
  return [...own, ...list.filter((e) => !own.includes(e) && (e.also || []).some((w) => w.startsWith(t)))];
}

/** PURE: a line where no picture can stand (the bubble over a player, a list's preview): the system's emoji for its word, the drawn ones as typed. */
export function plainEmojis(text) {
  const s = String(text ?? '');
  return hasChatEmoji(s) ? emojiSegments(s).map((seg) => seg.emoji?.glyph || seg.text).join('') : s;
}
