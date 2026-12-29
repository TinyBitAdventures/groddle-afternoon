#!/usr/bin/env node
/**
 * The drawings beside the header menu's rows (I967, Austin 2026-12-29: "I like the game menu with the sprout
 * illustration"). Our own, in the recipe of the mark (public/favicon.svg): flat soft shapes, no outlines, the
 * same few colours, 32 x 32. They belong to addresses, not to the menu's markup, so public/site/site-nav.css
 * holds them (between the two marker lines) and an edit in Minn Admin keeps a row's picture. Only rows inside
 * a dropdown or the phone's menu show one, never the bar.
 *
 *   node tools/site-nav/icons.mjs           write them into public/site/site-nav.css
 *   node tools/site-nav/icons.mjs --check   exit 1 when the stylesheet is behind
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const O = '#e58b3f', Y = '#e3b04a', C = '#fbfaf2', L = '#79bd64', G = '#4f8a3f', B = '#9a6238', D = '#6f4526', R = '#cf6a45', U = '#4f97c9', V = '#9ccfe8', N = '#33422f', S = '#7f97a3';

export const ICONS = {
  sprout: `<path d="M3 29a13 7.5 0 0 1 26 0Z" fill="${B}"/><path d="M16 24C16 19 15.6 16 15 13" stroke="${G}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M15.4 15.5C7 16.5 3 11.5 3 5c7.5-.3 12.4 3.5 12.4 10.5Z" fill="${L}"/><path d="M15.3 12.5C15 6 19.5 2 28.5 2.5 28.8 9.5 24 14.2 15.3 12.5Z" fill="${G}"/>`,
  players: `<path d="M5 30a11 11 0 0 1 22 0Z" fill="${O}"/><circle cx="16" cy="13" r="8" fill="#ecc08c"/><path d="M7.5 13.5C6 5.5 11 2 16.5 2S26 6 24.5 13.5C22 11.5 20.5 9.5 20 7.5 16.5 10.5 11 11 7.5 13.5Z" fill="${B}"/><circle cx="13" cy="14.5" r="1.3" fill="${N}"/><circle cx="19" cy="14.5" r="1.3" fill="${N}"/>`,
  homes: `<rect x="21.5" y="4" width="4" height="9" rx="1" fill="${B}"/><path d="M6 14h20v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z" fill="#ecc88c"/><path d="M14.2 3.6a2.8 2.8 0 0 1 3.6 0L30 14.2c1.4 1.3.6 3.3-1.2 3.3H3.2C1.4 17.5.6 15.5 2 14.2Z" fill="${R}"/><path d="M12.5 30v-6a3.5 3.5 0 0 1 7 0v6Z" fill="${G}"/>`,
  boards: `<rect x="6" y="20" width="3.5" height="11" rx="1.5" fill="${D}"/><rect x="22.5" y="20" width="3.5" height="11" rx="1.5" fill="${D}"/><rect x="2" y="3" width="28" height="21" rx="3" fill="${B}"/><rect x="5.5" y="6.5" width="9" height="11" rx="1" fill="${C}"/><rect x="17.5" y="6.5" width="9" height="6.5" rx="1" fill="${Y}"/><rect x="17.5" y="15" width="9" height="5.5" rx="1" fill="${V}"/>`,
  creations: `<path d="M16 3C7.5 3 1.5 9 1.5 16.5S7.5 29.5 14 29.5c3 0 3.7-1.8 3-3.8-.9-2.5.6-4.2 3.2-4.2h4.3c3.7 0 6-2.5 6-6C30.5 8.5 24.5 3 16 3Z" fill="#d6a263"/><circle cx="8.5" cy="16" r="2.7" fill="${G}"/><circle cx="12" cy="9.3" r="2.7" fill="${U}"/><circle cx="19.5" cy="8.5" r="2.7" fill="${R}"/><circle cx="25" cy="13.5" r="2.5" fill="${C}"/>`,
  mapmaker: `<path d="M2 8.5 11 5v21l-9 3.5Z" fill="${L}"/><path d="M11 5l10 3.5v21L11 26Z" fill="${G}"/><path d="M21 8.5 30 5v21l-9 3.5Z" fill="${L}"/><path d="M20.5 20C15 14 14.5 11.5 14.5 9a6 6 0 0 1 12 0c0 2.5-.5 5-6 11Z" fill="${O}"/><circle cx="20.5" cy="9" r="2.3" fill="${C}"/>`,
  clothing: `<path d="M11 3.5 2.3 8.5a1.5 1.5 0 0 0-.5 2L5 16l4-1.8V27a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V14.2L27 16l3.2-5.5a1.5 1.5 0 0 0-.5-2L21 3.5a5 5 0 0 1-10 0Z" fill="${U}"/><path d="M9 17.5h14V22H9Z" fill="${V}"/>`,
  game: `<path d="M4 6.5C6 4 10.5 4.5 12.5 7L7 14C4.5 12 3 9 4 6.5Z" fill="#d9788c"/><path d="M28 6.5C26 4 21.5 4.5 19.5 7L25 14C27.5 12 29 9 28 6.5Z" fill="#d9788c"/><ellipse cx="16" cy="17.5" rx="13" ry="11.5" fill="#efa3b0"/><ellipse cx="16" cy="20.5" rx="6" ry="4.3" fill="#d9788c"/><circle cx="13.8" cy="20.5" r="1.2" fill="${D}"/><circle cx="18.2" cy="20.5" r="1.2" fill="${D}"/><circle cx="9.5" cy="14" r="1.5" fill="${N}"/><circle cx="22.5" cy="14" r="1.5" fill="${N}"/>`,
  guide: `<rect x="14.2" y="2" width="3.6" height="28" rx="1.8" fill="${D}"/><path d="M6 5h17.5l5 4.5-5 4.5H6a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 6 5Z" fill="${O}"/><path d="M26 16H9.5l-5 4 5 4H26a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 26 16Z" fill="${Y}"/>`,
  encyclopedia: `<path d="M1.5 8.5a2 2 0 0 1 2-2h25a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2h-25a2 2 0 0 1-2-2Z" fill="${G}"/><path d="M16 7.5C12.5 4.5 8 4 4 4.5v20c4-.5 8.5 0 12 2.5Z" fill="${C}"/><path d="M16 7.5c3.5-3 8-3.5 12-3v20c-4-.5-8.5 0-12 2.5Z" fill="#f3dcae"/><path d="M7 10c2 0 4 .4 6 1.5M7 14.5c2 0 4 .4 6 1.5" stroke="${L}" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M22.5 9v9l2.5-2 2 2V8.7Z" fill="${R}"/>`,
  multiplayer: `<path d="M13 28a8.5 9 0 0 1 17 0Z" fill="${G}"/><circle cx="21.5" cy="13.5" r="5.5" fill="${L}"/><path d="M1.5 29.5a9.5 10.5 0 0 1 19 0Z" fill="${O}"/><circle cx="11" cy="11.5" r="6.8" fill="${Y}"/>`,
  project: `<g transform="rotate(42 16 16)"><rect x="13.8" y="9" width="4.4" height="22" rx="2.2" fill="${B}"/><path d="M6 3.5h16.5c3 0 4.5 2.5 5 5.5-2-1-3.5-1-5 0V11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 11V5A1.5 1.5 0 0 1 6 3.5Z" fill="${S}"/></g>`,
  restoration: `<g transform="rotate(42 16 16)"><path d="M12.5 2.5h7l-1 17h-5Z" fill="${B}"/><rect x="11.5" y="17.5" width="9" height="5" rx="1" fill="${S}"/><path d="M11.5 22.5h9c.5 4-1.5 7.5-4.5 9.5-3-2-5-5.5-4.5-9.5Z" fill="${O}"/></g>`,
  history: `<circle cx="16" cy="16" r="14" fill="${B}"/><circle cx="16" cy="16" r="10.5" fill="${C}"/><path d="M16 9.5V16l4.5 3" stroke="${R}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  gaps: `<path d="M3 10h6.3a4.3 4.3 0 1 1 7.9 0H21.5a1.5 1.5 0 0 1 1.5 1.5v5a4.3 4.3 0 1 1 0 7.4V28.5a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 28.5Z" fill="${Y}"/>`,
  maps: `<path d="M2 7.5 11 4v21l-9 3.5Z" fill="${L}"/><path d="m11 4 10 3.5v21L11 25Z" fill="${G}"/><path d="M21 7.5 30 4v21l-9 3.5Z" fill="${L}"/><path d="m13.5 13 5 5m0-5-5 5" stroke="${C}" stroke-width="2.6" stroke-linecap="round"/>`,
  animations: `<rect x="2.5" y="12" width="27" height="17.5" rx="3" fill="${U}"/><path d="m2.3 7.3 25.2-5.1a1.5 1.5 0 0 1 1.8 1.2l.7 3.4L3.2 12.2Z" fill="${D}"/><path d="m8 6.2 4.3 4.2 4.5-.9-4.3-4.2ZM17.8 4.2l4.3 4.2 4.5-.9-4.3-4.2Z" fill="${C}"/><path d="M13 16.5v8.5l7.5-4.2Z" fill="${C}"/>`,
  added: `<path d="M16 9C14 3 8.5 1.5 7 4.5 5.8 7.5 10 9.5 16 9ZM16 9c2-6 7.5-7.5 9-4.5C26.2 7.5 22 9.5 16 9Z" fill="${G}"/><rect x="4.5" y="14" width="23" height="16" rx="2" fill="${R}"/><rect x="2.5" y="8.5" width="27" height="7" rx="1.8" fill="${O}"/><rect x="13.5" y="8.5" width="5" height="21.5" fill="${Y}"/>`,
  compare: `<path d="M5 5h11v22H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" fill="${Y}"/><path d="M16 5h11a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H16Z" fill="${G}"/><rect x="14.7" y="2" width="2.6" height="28" rx="1.3" fill="${D}"/><circle cx="16" cy="16" r="4.5" fill="${D}"/><circle cx="16" cy="16" r="2" fill="${C}"/>`,
  notes: `<rect x="4" y="3.5" width="24" height="27" rx="3" fill="${Y}"/><path d="M4 10V6.5a3 3 0 0 1 3-3h18a3 3 0 0 1 3 3V10Z" fill="${R}"/><path d="M9.5 16h13M9.5 20.5h13M9.5 25h8" stroke="${D}" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 1.5v5M21.5 1.5v5" stroke="${D}" stroke-width="2.6" stroke-linecap="round"/>`,
  numbers: `<rect x="3" y="18" width="7" height="12" rx="1.8" fill="${Y}"/><rect x="12.5" y="10.5" width="7" height="19.5" rx="1.8" fill="${L}"/><rect x="22" y="3" width="7" height="27" rx="1.8" fill="${G}"/>`,
  code: `<rect x="2" y="4" width="28" height="24" rx="4" fill="${U}"/><path d="M2 10V8a4 4 0 0 1 4-4h20a4 4 0 0 1 4 4v2Z" fill="${V}"/><path d="m12 15-4 4 4 4M20 15l4 4-4 4" stroke="${C}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  contribute: `<path d="M16 29.5C5.5 22.5 1.5 17 1.5 11.2 1.5 6.5 5 3 9.2 3c2.9 0 5.3 1.5 6.8 4 1.5-2.5 3.9-4 6.8-4 4.2 0 7.7 3.5 7.7 8.2 0 5.8-4 11.3-14.5 18.3Z" fill="${R}"/><path d="M6 11.2c0-2.3 1.5-3.9 3.4-3.9" stroke="#eba58c" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
};

/** A row's address, and its drawing. */
export const ROWS = {
  '/whats-new/': 'sprout', '/guide/': 'guide', '/encyclopedia/': 'encyclopedia',
  '/players/': 'players', '/homes/': 'homes', '/chat/': 'boards', '/creations/': 'creations', '/map-maker/': 'mapmaker', '/clothing-maker/': 'clothing',
  '/restoration/': 'restoration', '/restoration/history/': 'history', '/restoration/gaps/': 'gaps', '/restoration/maps/': 'maps', '/restoration/animations/': 'animations',
  '/new-content/': 'added', '/compare/': 'compare', '/changelog/': 'notes', '/numbers/': 'numbers', '/code/': 'code', '/contribute/': 'contribute',
};

/** The menus themselves, on a phone: their link's address. */
export const MENUS = { '/whats-new/': 'game', '/players/': 'multiplayer', '/project/': 'project' };

export const START = '/* The menu drawings, written by tools/site-nav/icons.mjs: edit them there. */';
export const END = '/* End of the menu drawings. */';
export const STYLESHEET = join(import.meta.dirname, '../../public/site/site-nav.css');

const uri = (key) => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>${ICONS[key]}</svg>`
  .replace(/"/g, "'").replace(/(\.\d*?[1-9])0+(?=\D)/g, '$1').replace(/[<>#]/g, (c) => ({ '<': '%3C', '>': '%3E', '#': '%23' }[c]))}")`;

export function styles() {
  return [
    ...Object.entries(ROWS).map(([href, key]) => `.site-nav-panel a[href="${href}"] { --nav-pic: ${uri(key)}; }`),
    ...Object.entries(MENUS).map(([href, key]) => `.site-nav-sub > a[href="${href}"] { --nav-pic: ${uri(key)}; }`),
  ].join('\n');
}

export function withIcons(css) {
  const at = css.indexOf(START);
  const end = css.indexOf(END);
  if (at < 0 || end < at) throw new Error('site-nav.css has no place for the menu drawings');
  return `${css.slice(0, at + START.length)}\n${styles()}\n${css.slice(end)}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const css = readFileSync(STYLESHEET, 'utf8');
  const next = withIcons(css);
  if (process.argv.includes('--check')) {
    if (next !== css) { console.error('the menu drawings in site-nav.css are behind: run node tools/site-nav/icons.mjs'); process.exit(1); }
  } else if (next !== css) writeFileSync(STYLESHEET, next);
  console.log(`menu drawings: ${Object.keys(ICONS).length}, ${Math.round(styles().length / 1024)} KB`);
}
