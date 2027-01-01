/**
 * The plain dialog card in the Modern look (Austin 2026-12-31, his pick of three drafts: the picture on top). Ours: Glitch asked
 * in its dark panels and bubbles, which js/familiar.js still draws, and Classic keeps (css/classic.css).
 *
 * One card serves the yes and no questions, the talks and the choice lists (#quest-dialogue in game.js, #qi-dialogue in
 * features/quest-instances-feature.js). dressDialogCard runs after a page's words are in. It adds what the words alone don't say:
 * - the picture standing on the card's top edge: the caller's `card.art`, else the speaker's or the item's own, found by name;
 * - the short line as the headline where the title only repeats the speaker, and no line above it that says the same twice;
 * - what a caller hands over in `card`, in place of the long words the other looks show: { title, lead, facts: [{ icon, text }],
 *   lost: [..], keep: [..] (two columns), meter: { have, price }, yes, coin: true (the coin on the yes), foot }.
 * style.css "DIALOG CARD" draws it. A card that sits beside its speaker (js/speaker-card.js) shows no picture: the speaker is there.
 */
import { ITEM_NAMES } from '../item-names-data.js?v=0553cee9';
import { THINGS } from '../thing-info.js?v=5b546eee';
import { pageArtUrl } from '../sharp-art.js?v=c21a3d1c';

const SVG = 'http://www.w3.org/2000/svg';
const enc = (id) => `assets/sprites/encyclopedia/${id}@3x.webp`;
const icon = (id) => `assets/sprites/icons/${id}@3x.webp`;

/** The ones who talk, by the name their card carries. Items and wild things are found by their own names (artFor). */
const SPEAKERS = Object.freeze({
  'mr. block': enc('npc_letterblock'),
  'fox ranger': enc('npc_fox_ranger'),
  'sno cone vending machine': enc('npc_sno_cone_vending_machine'),
  'gardening goods vendor': enc('npc_gardening_vendor'),
  'hardware vendor': enc('npc_tool_vendor'),
  'tool vendor': enc('npc_tool_vendor'),
  'meal vendor': enc('npc_cooking_vendor'),
  helga: enc('npc_jabba2'),
  uncle: enc('npc_jabba1'),
  smuggler: icon('npc_smuggler'),
  'myopic delivery frog': enc('npc_myopic_frog'),
  'myopic frog': enc('npc_myopic_frog'),
  'welcoming flamingo': enc('npc_flamingo'),
  'juju grandma': enc('npc_juju_grandma'),
  'shady bureaucrat': enc('npc_bureaucrat'),
  bureaucrat: enc('npc_bureaucrat'),
  'street spirit': icon('street_spirit'),
  'the greedy street spirit': icon('street_spirit'),
  'mr. hairball': enc('npc_dustbunny'),
  'crown game teleporter': icon('game_teleporter'),
  'groddle gazette': 'assets/sprites/icons/note_hint@3x.webp',
  'play cube': icon('play_cube'),
});

/** What a name starts with, for the ones with a number or a place after it. */
const STARTS = Object.freeze([
  ['maintenancebot', enc('npc_maintenance_bot')],
  ['greeterbot', icon('npc_cubimal_greeterbot')],
]);

const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const same = (s) => plain(s).toLowerCase();

let byName = null;
/** An item's class by its exact name ("Plate of Beans"). */
function itemClassNamed(name) {
  if (!byName) {
    byName = new Map();
    for (const [cls, names] of Object.entries(ITEM_NAMES)) {
      const one = same(String(names).split('|')[0]);
      if (one && !byName.has(one)) byName.set(one, cls);
    }
  }
  return byName.get(name) || '';
}

/** Pure: the picture for a name on a card (its speaker, a wild thing or an item), or ''. */
export function artFor(name) {
  const n = same(name);
  if (!n) return '';
  if (Object.hasOwn(SPEAKERS, n)) return SPEAKERS[n];
  const start = STARTS.find(([s]) => n.startsWith(s));
  if (start) return start[1];
  const wild = Object.values(THINGS).find((t) => t.name.toLowerCase() === n);
  if (wild) return wild.pic.replace(/(?<!@3x)\.webp$/, '@3x.webp');
  const cls = itemClassNamed(n);
  return cls ? icon(cls) : '';
}

/** Pure: the picture for an item or animal by its class, or ''. */
export const artOfClass = (cls) => artFor(String(ITEM_NAMES[cls] || '').split('|')[0]);

/** The longest line that reads as a headline: three lines of it on a phone. */
export const HEADLINE_MAX = 84;
/** Two answers longer than this stand under each other, and a list of them keeps one column. */
export const ROW_LABEL_MAX = 22;

/**
 * Pure: what a card shows of its title, the line above it and its words: { kicker, title, headline, rest }, each text or ''.
 * `headline` true: the words themselves stand large, as the title says only who is talking (or nothing at all). `rest`: the
 * words opened with their question, which is the title now, and this is what follows it ("Cancel your auction? It comes back ...").
 */
export function cardHeading({ title = '', kicker = '', text = '', card = null } = {}) {
  const over = plain(kicker);
  const head = plain(card?.title || title);
  if (card?.title) return { kicker: over, title: head, headline: false };
  const words = plain(text);
  const repeats = !head || same(head) === same(over);
  const ask = repeats && !/</.test(String(text ?? '')) ? /^([^.!?…]{4,}\?)\s+(\S.*)$/.exec(words) : null;
  if (ask && ask[1].length <= HEADLINE_MAX) return { kicker: over || head, title: ask[1], headline: false, rest: ask[2] };
  const short = words.length > 0 && words.length <= HEADLINE_MAX;
  if (repeats && short) return { kicker: over || head, title: '', headline: true };
  if (repeats) return { kicker: '', title: head || over, headline: false };
  return { kicker: over, title: head, headline: false };
}

/** Pure: how a page's answers stand: 'one', 'row' (two side by side), 'stack' (two long ones) or 'list' (more), and the list's columns. */
export function choiceLayout(labels = [], { hints = false, pinned = false } = {}) {
  const shown = pinned ? labels.slice(0, -1) : labels;
  const longest = Math.max(0, ...shown.map((l) => plain(l).length));
  if (pinned || labels.length > 2) return { kind: 'list', cols: !hints && shown.length > 3 && longest <= ROW_LABEL_MAX ? 2 : 1 };
  if (labels.length < 2) return { kind: 'one', cols: 1 };
  return { kind: longest > ROW_LABEL_MAX ? 'stack' : 'row', cols: 1 };
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

/** Line icons on a 20 px grid, ours. */
const ICONS = Object.freeze({
  home: 'M3 9.5 10 4l7 5.5V16H3zM8 16v-4.5h4V16',
  slot: 'M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM13.5 11v5M11 13.5h5',
  brush: 'M12.5 3.5l4 4-6.5 6.5-4-4zM6 10c-2.5 1-1.5 4-3.5 5.5 3 1 6.5 0 7.5-1.5',
  size: 'M4 8V4h4M16 12v4h-4M4 4l5 5M16 16l-5-5',
  back: 'M7.5 5 3.5 9l4 4M3.5 9H12a4 4 0 0 1 0 8H9',
  key: 'M7.5 12.5a3.2 3.2 0 1 1 1.8-1.8L16 4M13 7l2 2',
  leaf: 'M4 16C4 8 9 4 16 4c0 7-4 12-11 11M4 16l6-6',
  box: 'M3.5 6.5 10 3.5l6.5 3v7L10 16.5l-6.5-3zM3.5 6.5 10 9.5l6.5-3M10 9.5v7',
  sofa: 'M4 9V6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5V9M2.5 9.5H5V12h10V9.5h2.5V15h-15z',
  clock: 'M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M10 6.5V10l2.5 1.5',
  tool: 'M4 16l6-6M12.5 3.5a4 4 0 1 0 4 4l-2.5 1-2-2z',
  sign: 'M4 4h12v6H4zM10 10v6.5',
  dot: 'M8.5 10a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0',
});

function svg(doc, kind, cls) {
  const s = doc.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 20 20');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', cls);
  const p = doc.createElementNS(SVG, 'path');
  p.setAttribute('d', ICONS[kind] || ICONS.dot);
  s.appendChild(p);
  return s;
}

function coin(doc) {
  const img = doc.createElement('img');
  img.className = 'qd-coin';
  img.src = 'assets/sprites/icons/pile_of_currants@3x.webp';
  img.alt = '';
  return img;
}

function make(doc, tag, cls, text = '') {
  const n = doc.createElement(tag);
  n.className = cls;
  if (text) n.textContent = text;
  return n;
}

function column(doc, cls, heading, rows) {
  const box = make(doc, 'section', `qd-col ${cls}`);
  box.appendChild(make(doc, 'h3', 'qd-col-head', heading));
  const ul = make(doc, 'ul', 'qd-rows');
  for (const row of rows) {
    const li = make(doc, 'li', '');
    li.append(svg(doc, row.icon, 'qd-ic'), make(doc, 'span', '', row.text));
    ul.appendChild(li);
  }
  box.appendChild(ul);
  return box;
}

const number = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');

/** The caller's parts under the words, in the words' own box, so a long card scrolls them together and the buttons stay. */
function extras(doc, card) {
  const out = [];
  if (card.facts?.length) {
    const list = make(doc, 'ul', 'qd-facts');
    for (const f of card.facts) {
      const li = make(doc, 'li', '');
      li.append(svg(doc, f.icon, 'qd-ic'), make(doc, 'span', '', f.text));
      list.appendChild(li);
    }
    out.push(list);
  }
  if (card.lost?.length || card.keep?.length) {
    const cols = make(doc, 'div', 'qd-cols');
    if (card.lost?.length) cols.appendChild(column(doc, 'is-lost', 'Gone for good', card.lost));
    if (card.keep?.length) cols.appendChild(column(doc, 'is-kept', 'You keep', card.keep));
    out.push(cols);
  }
  if (card.meter?.price > 0) {
    const { have = 0, price } = card.meter;
    const box = make(doc, 'div', 'qd-meter');
    const bar = make(doc, 'div', 'qd-bar');
    const fill = make(doc, 'i', '');
    fill.style.width = `${Math.min(100, Math.max(0, (have / price) * 100))}%`;
    bar.appendChild(fill);
    const ends = make(doc, 'div', 'qd-ends');
    ends.append(make(doc, 'span', '', `You have ${number(have)}`), make(doc, 'span', '', `It costs ${number(price)}`));
    box.append(bar, ends);
    out.push(box);
  }
  return out;
}

const modern = (doc) => doc?.documentElement?.dataset?.ui === 'modern';

/**
 * Dress an open `.quest-dialogue` for the page just drawn. `title`, `kicker` and `text` are the page's own (null for none),
 * `card` the caller's parts (shown on the last page), `pages` how many pages the talk has. Any other look, and Classic, loses
 * what an earlier page left behind and keeps its words.
 */
export function dressDialogCard(modal, { look = 'plain', title = '', kicker = '', text = '', card = null, last = true, pages = 1, bubble = false } = {}) {
  const box = modal?.querySelector?.('.quest-dialogue-card');
  const doc = modal?.ownerDocument;
  if (!box || !doc?.createElementNS) return;
  let art = box.querySelector('.qd-art');
  const foot = box.querySelector('.qd-foot');
  foot?.remove();
  for (const k of ['qdHead', 'qdArt', 'qdPages', 'qdNoKicker', 'qdNoTitle', 'qdWide']) delete modal.dataset[k];
  if (look !== 'plain' || bubble || !modern(doc)) {
    art?.remove();
    return;
  }
  const shown = last ? card : null;
  const head = cardHeading({ title, kicker, text, card: shown });
  const kickerEl = box.querySelector('.mr-kicker');
  const titleEl = box.querySelector('h2');
  const copy = box.querySelector('.quest-dialogue-copy');
  if (kickerEl && head.kicker) kickerEl.textContent = head.kicker;
  if (titleEl && head.title) {
    titleEl.textContent = head.title;
    titleEl.hidden = false; // a question with no title of its own leaves it hidden
  }
  if (kickerEl && head.kicker) kickerEl.hidden = false;
  if (!head.kicker) modal.dataset.qdNoKicker = '';
  if (!head.title) modal.dataset.qdNoTitle = '';
  if (head.headline) modal.dataset.qdHead = '';
  if (pages > 1) modal.dataset.qdPages = '';
  if (head.rest && copy) copy.textContent = head.rest;
  if (shown && copy) {
    if (shown.lead) copy.textContent = shown.lead;
    const parts = extras(doc, shown);
    if (parts.length) copy.append(...parts);
    if (shown.lost?.length || shown.keep?.length) modal.dataset.qdWide = '';
    const yes = box.querySelector('#quest-dialogue-next');
    if (yes && shown.yes) yes.textContent = shown.yes;
    if (yes && shown.coin) yes.prepend(coin(doc));
    if (shown.foot) box.appendChild(make(doc, 'p', 'qd-foot', shown.foot));
  }
  const found = card?.art || artFor(title) || artFor(kicker);
  // One <img> at a time: an item's sharp render, where there is one (js/sharp-art.js).
  const src = pageArtUrl(found) || found;
  if (!src) {
    art?.remove();
    return;
  }
  if (!art) {
    art = make(doc, 'img', 'qd-art');
    art.alt = '';
    art.addEventListener('error', () => { delete modal.dataset.qdArt; art.remove(); });
    box.prepend(art);
  }
  if (art.getAttribute('src') !== src) art.src = src;
  modal.dataset.qdArt = '';
}

/** Lay a page's answers out (#qi-dialogue; #quest-dialogue has one or two): style.css reads data-qd and data-cols. */
export function dressChoices(host, opts = [], { pinned = false, cancel } = {}) {
  if (!host) return;
  const { kind, cols } = choiceLayout(opts.map((o) => o.label), { hints: opts.some((o) => o.hint), pinned });
  host.dataset.qd = kind;
  host.dataset.cols = String(cols);
  // The way out stands on the left of two, whichever came first in the words.
  if (kind === 'row' && cancel !== undefined && opts[1]?.value === cancel) host.dataset.outLast = '';
  else delete host.dataset.outLast;
}
