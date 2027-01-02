/**
 * I428: a Book's front as it stands closed, its cover colour with an item's picture in the middle (the cover
 * page of the reader, and a row where a Book is chosen from a shelf), and the picker for that picture.
 *
 * The Book itself (the pack, the ground, a shelf) keeps Tiny Speck's lying book. This front is drawn in CSS:
 * cloth, spine and gilt line; the picture is the item's own icon. A Book keeps only the item's class id
 * (js/copy-tags.js cleanBookPic), and the address is made here from the game's own list, so no Book can name a file.
 */
import { BOOK_PICTURES, BOOK_PICTURE_ART, BOOK_PICTURE_NAMES } from '../book-pictures-data.js?v=0422827c';
import { BOOK_TEXT, bookCover, bookPic } from '../books.js?v=d5810a9e';
import { itemName } from '../item-names.js?v=02574403';
import { filterPickerItems, pickerGridMove } from './item-picker.js?v=a142da40';

/** Each cover's cloth and spine (tools/book-art/build.mjs COVER_COLOURS; blue from the book's own picture), and its gilt line. */
export const BOOK_CLOTH = Object.freeze({
  blue: Object.freeze(['#3b96a1', '#22646d']),
  burgundy: Object.freeze(['#7c2433', '#50141f']),
  forest: Object.freeze(['#2f5f3b', '#1c3d25']),
  navy: Object.freeze(['#283f75', '#18274c']),
  ochre: Object.freeze(['#c38d2a', '#8c6118', '#fff1c9']),
  plum: Object.freeze(['#6c3b70', '#45234a']),
  teal: Object.freeze(['#2f7268', '#1b4a43']),
  cream: Object.freeze(['#ede1bf', '#cdbb8b', '#a5812f']),
  chestnut: Object.freeze(['#7d4628', '#512b17']),
});
const GILT = '#e3b866';

/** How many pictures the picker shows at once; the search narrows the rest. */
export const PICTURES_SHOWN = 60;

const STYLE_ID = 'book-front-style';
const CSS = `
.book-front { position: relative; display: block; box-sizing: border-box; flex: none; width: 112px; height: 128px; padding: 8px 8px 8px 19px; border-radius: 3px 7px 7px 3px; background: linear-gradient(90deg, var(--book-spine) 0 11px, var(--book-cloth) 11px); box-shadow: 0 3px 7px color-mix(in srgb, var(--c-black) 35%, transparent); }
.book-front .book-gilt { display: grid; place-items: center; box-sizing: border-box; width: 100%; height: 100%; border: 2px solid var(--book-gilt); border-radius: 4px; }
.book-front img { display: block; width: 60px; height: 72px; object-fit: contain; filter: drop-shadow(0 2px 2px color-mix(in srgb, var(--c-black) 40%, transparent)); }
.book-front.is-small { width: 42px; height: 48px; padding: 3px 3px 3px 8px; border-radius: 2px 4px 4px 2px; background: linear-gradient(90deg, var(--book-spine) 0 5px, var(--book-cloth) 5px); }
.book-front.is-small .book-gilt { border-width: 1px; border-radius: 2px; }
.book-front.is-small img { width: 25px; height: 32px; margin: 0; }
.note-view .note-card > .book-front { float: right; margin: 0 0 var(--sp-4) var(--sp-5); }
.note-view .note-card > .book-front ~ .note-actions { clear: both; }
.note-view .note-card > .book-front ~ .note-body { min-height: 5rem; }
@media (max-width: 480px) { .note-view .note-card > .book-front { width: 88px; height: 100px; } .note-view .note-card > .book-front img { width: 44px; height: 54px; } }
.book-pics { display: flex; flex-wrap: wrap; gap: var(--sp-4); align-items: center; margin: var(--sp-2) 0 var(--sp-4); }
.book-pics .book-pic-now { flex: 1 1 10rem; min-width: 0; font-size: var(--fs-base); color: var(--c-sand-33); overflow-wrap: anywhere; }
.book-pics .book-pic-acts { display: flex; flex-wrap: wrap; gap: var(--sp-3); margin-top: var(--sp-2); }
.book-pics .book-pic-acts button { font: inherit; font-size: var(--fs-sm); min-height: 32px; border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-2) var(--sp-5); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.book-pics .book-pic-find { flex: 1 1 100%; }
.book-pics [hidden] { display: none; }
.book-pics .book-pic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: var(--sp-2); max-height: 172px; overflow: auto; margin-top: var(--sp-3); padding: 3px; }
.book-pics .book-pic-grid button { display: grid; place-items: center; height: 52px; padding: 4px; border: 2px solid transparent; border-radius: var(--radius-sm); background: var(--surface-bright); cursor: pointer; }
.book-pics .book-pic-grid button[aria-pressed="true"] { border-color: var(--c-lime-77b); background: var(--surface-moss); }
.book-pics .book-pic-grid img { width: 40px; height: 40px; object-fit: contain; }
.book-pics button:focus-visible { outline: 2px solid var(--c-gold-63); outline-offset: 1px; }
.book-pics .book-pic-more { margin-top: var(--sp-2); font-size: var(--fs-sm); color: var(--c-gold-59); }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') node.className = value;
    else if (value != null) node.setAttribute(key, value);
  }
  if (text) node.textContent = text;
  return node;
}

/** The name of the item pictured, as the Encyclopedia has it. */
export const pictureName = (pic) => (bookPic(pic) ? BOOK_PICTURE_NAMES[pic] || itemName(pic) || '' : '');

/** Where its picture is, '' for anything not on the list. */
export const pictureUrl = (pic) => (bookPic(pic) ? BOOK_PICTURE_ART[pic] || `assets/sprites/icons/${pic}.webp` : '');

/**
 * A closed Book's front. `book`: { cover, pic } (a Book's words, a shelf's row). small: the size of a row's
 * picture; say: names the picture for a screen reader and a pointer (off where the words beside it do).
 */
export function bookFront(book, { small = false, say = false } = {}) {
  ensureStyle();
  const cover = bookCover(book);
  const pic = bookPic(book);
  const [cloth, spine, gilt = GILT] = BOOK_CLOTH[cover];
  const words = say && pic ? BOOK_TEXT.picOn(pictureName(pic)) : '';
  const front = el('span', {
    className: `book-front${small ? ' is-small' : ''}`,
    style: `--book-cloth:${cloth};--book-spine:${spine};--book-gilt:${gilt}`,
    'data-book-front': pic,
    'data-front-cover': cover,
    ...(words ? { role: 'img', 'aria-label': words, title: words } : { 'aria-hidden': 'true' }),
  });
  const gold = el('span', { className: 'book-gilt' });
  if (pic) {
    const img = el('img', { src: pictureUrl(pic), alt: '' });
    img.addEventListener('error', () => img.remove?.());
    gold.appendChild(img);
  }
  front.appendChild(gold);
  return front;
}

let list = null;
/** Every picture there is, by name, the broken-off pieces of artifacts and trophies last: [{ id, label }]. */
export function coverPictures() {
  const piece = (p) => /_piece\d*$/.test(p.id);
  list ||= BOOK_PICTURES.map((id) => ({ id, label: pictureName(id) })).sort((a, b) => piece(a) - piece(b) || a.label.localeCompare(b.label, 'en'));
  return list;
}

/**
 * The picture under Cover colour: the front as it will look, Choose a picture (or Change it, Take it off), and
 * the search with its tiles once asked for. `value()` is the class id or ''; `setCover(id)` repaints the front.
 * Keys: Down from the search goes to the tiles, arrows move in them, Enter in the search picks the first match.
 */
export function coverPicturePicker({ cover = '', pic = '' } = {}) {
  ensureStyle();
  let now = bookPic(pic);
  let colour = cover;
  const node = el('div', {});
  node.appendChild(el('label', {}, BOOK_TEXT.picLabel));
  const row = el('div', { className: 'book-pics', role: 'group', 'aria-label': BOOK_TEXT.picLabel });
  const front = el('div', {});
  const words = el('div', { className: 'book-pic-now' });
  const name = el('div', { role: 'status' });
  const acts = el('div', { className: 'book-pic-acts' });
  const choose = el('button', { type: 'button', 'data-book-pic-choose': '', 'aria-expanded': 'false' });
  const off = el('button', { type: 'button', 'data-book-pic-off': '' }, BOOK_TEXT.picRemove);
  const find = el('div', { className: 'book-pic-find' });
  const search = el('input', { type: 'search', autocomplete: 'off', placeholder: BOOK_TEXT.picSearch, 'aria-label': BOOK_TEXT.picSearch, 'data-book-pic-search': '' });
  const grid = el('div', { className: 'book-pic-grid', role: 'group', 'aria-label': BOOK_TEXT.picLabel });
  const more = el('div', { className: 'book-pic-more', role: 'status' });
  let tiles = [];

  function paint() {
    front.replaceChildren();
    front.appendChild(bookFront({ cover: colour, pic: now }, { small: true }));
    name.textContent = now ? pictureName(now) : BOOK_TEXT.picNone;
    choose.textContent = now ? BOOK_TEXT.picChange : BOOK_TEXT.picChoose;
    off.hidden = !now;
    tiles.forEach((t) => t.b.setAttribute('aria-pressed', t.id === now ? 'true' : 'false'));
  }
  function show(open) {
    find.hidden = !open;
    choose.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) return;
    fill();
    search.focus?.();
    row.scrollIntoView?.({ block: 'start' }); // the tiles, above the window's own buttons
  }
  function pick(id) {
    now = bookPic(id);
    paint();
    show(false);
    choose.focus?.();
  }
  function fill() {
    const found = filterPickerItems(coverPictures(), search.value);
    grid.replaceChildren();
    tiles = found.slice(0, PICTURES_SHOWN).map(({ id, label }, i) => {
      const b = el('button', { type: 'button', title: label, 'aria-label': label, 'data-book-pic': id, tabindex: i ? '-1' : '0' });
      b.appendChild(el('img', { src: pictureUrl(id), alt: '', loading: 'lazy' }));
      b.addEventListener('click', () => pick(id));
      b.addEventListener('keydown', (event) => {
        const across = tiles.filter((t) => t.b.offsetTop === tiles[0].b.offsetTop).length;
        if (event.key === 'ArrowUp' && i < across) {
          event.preventDefault();
          search.focus();
          return;
        }
        const next = pickerGridMove(i, event.key, tiles.length, across);
        if (next == null) return;
        event.preventDefault();
        tiles[next].b.focus();
      });
      grid.appendChild(b);
      return { id, b };
    });
    const rest = found.length - tiles.length;
    more.textContent = !found.length ? BOOK_TEXT.picNoMatch : rest ? BOOK_TEXT.picMore(rest) : '';
    paint();
  }

  choose.addEventListener('click', () => show(find.hidden));
  off.addEventListener('click', () => pick(''));
  search.addEventListener('input', fill);
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault(); // never the form's Bind
      if (search.value.trim() && tiles[0]) pick(tiles[0].id);
    } else if (event.key === 'ArrowDown' && tiles[0]) {
      event.preventDefault();
      tiles[0].b.focus();
    }
  });
  acts.appendChild(choose);
  acts.appendChild(off);
  words.appendChild(name);
  words.appendChild(acts);
  find.appendChild(search);
  find.appendChild(grid);
  find.appendChild(more);
  for (const part of [front, words, find]) row.appendChild(part);
  node.appendChild(row);
  find.hidden = true;
  paint();
  return {
    node,
    value: () => now,
    setCover(next) {
      colour = next;
      paint();
    },
  };
}
