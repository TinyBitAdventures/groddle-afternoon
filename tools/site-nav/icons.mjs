#!/usr/bin/env node
/**
 * The drawings beside the larger rows of the header menu: The Game's three (I967, Austin 2026-12-29: "I like the game menu
 * with the sprout illustration") and Multiplayer's five and Project's six (Austin 2026-12-30), and the team's (12-31). Our own, in the recipe of the mark (public/favicon.svg): flat soft shapes, no outlines, the
 * same few colours, 32 x 32. They belong to addresses, not to the menu's markup, so public/site/site-nav.css
 * holds them (between the two marker lines) and an edit in Minn Admin keeps a row's picture. Only a row with
 * a description has one: on every row of every menu they were distracting (Austin 2026-12-29).
 *
 *   node tools/site-nav/icons.mjs           write them into public/site/site-nav.css
 *   node tools/site-nav/icons.mjs --check   exit 1 when the stylesheet is behind
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const O = '#e58b3f', Y = '#e3b04a', C = '#fbfaf2', L = '#79bd64', G = '#4f8a3f', B = '#9a6238', D = '#6f4526', R = '#cf6a45', U = '#4f97c9', V = '#9ccfe8', N = '#33422f', H = '#ecc08c', W = '#d6a263';

export const ICONS = {
  sprout: `<path d="M3 29a13 7.5 0 0 1 26 0Z" fill="${B}"/><path d="M16 24C16 19 15.6 16 15 13" stroke="${G}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M15.4 15.5C7 16.5 3 11.5 3 5c7.5-.3 12.4 3.5 12.4 10.5Z" fill="${L}"/><path d="M15.3 12.5C15 6 19.5 2 28.5 2.5 28.8 9.5 24 14.2 15.3 12.5Z" fill="${G}"/>`,
  guide: `<rect x="14.2" y="2" width="3.6" height="28" rx="1.8" fill="${D}"/><path d="M6 5h17.5l5 4.5-5 4.5H6a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 6 5Z" fill="${O}"/><path d="M26 16H9.5l-5 4 5 4H26a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 26 16Z" fill="${Y}"/>`,
  encyclopedia: `<path d="M1.5 8.5a2 2 0 0 1 2-2h25a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2h-25a2 2 0 0 1-2-2Z" fill="${G}"/><path d="M16 7.5C12.5 4.5 8 4 4 4.5v20c4-.5 8.5 0 12 2.5Z" fill="${C}"/><path d="M16 7.5c3.5-3 8-3.5 12-3v20c-4-.5-8.5 0-12 2.5Z" fill="#f3dcae"/><path d="M7 10c2 0 4 .4 6 1.5M7 14.5c2 0 4 .4 6 1.5" stroke="${L}" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M22.5 9v9l2.5-2 2 2V8.7Z" fill="${R}"/>`,
  players: `<path d="M5 30a11 11 0 0 1 22 0Z" fill="${O}"/><circle cx="16" cy="13" r="8" fill="${H}"/><path d="M7.5 13.5C6 5.5 11 2 16.5 2S26 6 24.5 13.5C22 11.5 20.5 9.5 20 7.5 16.5 10.5 11 11 7.5 13.5Z" fill="${B}"/><circle cx="13" cy="14.5" r="1.3" fill="${N}"/><circle cx="19" cy="14.5" r="1.3" fill="${N}"/>`,
  homes: `<rect x="21.5" y="4" width="4" height="9" rx="1" fill="${B}"/><path d="M6 14h20v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z" fill="${H}"/><path d="M14.2 3.6a2.8 2.8 0 0 1 3.6 0L30 14.2c1.4 1.3.6 3.3-1.2 3.3H3.2C1.4 17.5.6 15.5 2 14.2Z" fill="${R}"/><path d="M12.5 30v-6a3.5 3.5 0 0 1 7 0v6Z" fill="${G}"/>`,
  boards: `<rect x="6" y="20" width="3.5" height="11" rx="1.5" fill="${D}"/><rect x="22.5" y="20" width="3.5" height="11" rx="1.5" fill="${D}"/><rect x="2" y="3" width="28" height="21" rx="3" fill="${B}"/><rect x="5.5" y="6.5" width="9" height="11" rx="1" fill="${C}"/><rect x="17.5" y="6.5" width="9" height="6.5" rx="1" fill="${Y}"/><rect x="17.5" y="15" width="9" height="5.5" rx="1" fill="${V}"/>`,
  creations: `<path d="M16 3C7.5 3 1.5 9 1.5 16.5S7.5 29.5 14 29.5c3 0 3.7-1.8 3-3.8-.9-2.5.6-4.2 3.2-4.2h4.3c3.7 0 6-2.5 6-6C30.5 8.5 24.5 3 16 3Z" fill="${W}"/><circle cx="8.5" cy="16" r="2.7" fill="${G}"/><circle cx="12" cy="9.3" r="2.7" fill="${U}"/><circle cx="19.5" cy="8.5" r="2.7" fill="${R}"/><circle cx="25" cy="13.5" r="2.5" fill="${C}"/>`,
  snaps: `<path d="M11 5.5h10l2 4h5a2.5 2.5 0 0 1 2.5 2.5v13.5A2.5 2.5 0 0 1 28 28H4a2.5 2.5 0 0 1-2.5-2.5V12A2.5 2.5 0 0 1 4 9.5h5Z" fill="${G}"/><path d="M1.5 13.5h29V17h-29Z" fill="${L}"/><circle cx="16" cy="18" r="7.5" fill="${C}"/><circle cx="16" cy="18" r="5.2" fill="${U}"/><circle cx="14.2" cy="16.2" r="1.7" fill="${V}"/><circle cx="26" cy="12" r="1.3" fill="${Y}"/>`,
  restoration: `<rect x="1.5" y="3.5" width="25" height="22" rx="2.5" fill="${B}"/><path d="M5 7h18v15H5Z" fill="${V}"/><circle cx="18.5" cy="11" r="2.2" fill="${Y}"/><path d="M5 22v-4.5c3-3.5 6-3.5 8.5-.8 2.5-2.2 6-2 9.5 1.3v4Z" fill="${L}"/><path d="M29.6 9.2c1.3 1 1.4 2.4.5 3.7l-8 10.6-3.4-2.6 8-10.6c.9-1.2 1.9-1.8 2.9-1.1Z" fill="${O}"/><path d="M18.3 21.4l3.4 2.6c-.4 3.6-3.4 5.6-7.7 5.3 1.7-1.5 1.3-3.2 1.9-5 .4-1.4 1.2-2.4 2.4-2.9Z" fill="${D}"/>`,
  beginnings: `<path d="M16 1.5l1.9 4.6 4.9.4-3.7 3.2 1.1 4.8-4.2-2.6-4.2 2.6 1.1-4.8-3.7-3.2 4.9-.4Z" fill="${Y}"/><path d="M4 15h24v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" fill="${W}"/><path d="M4 15h24v3.5H4Z" fill="${D}"/><path d="M4 15l-3 5.5c-.3.7 0 1.3.8 1.3h9.4c.6 0 1.1-.3 1.4-.8L16 15ZM28 15l3 5.5c.3.7 0 1.3-.8 1.3h-9.4c-.6 0-1.1-.3-1.4-.8L16 15Z" fill="${H}"/>`,
  team: `<circle cx="7" cy="14.5" r="4" fill="${H}"/><path d="M0.500 29a6.500 8.500 0 0 1 13 0Z" fill="${U}"/><circle cx="25" cy="14.5" r="4" fill="${W}"/><path d="M18.500 29a6.500 8.500 0 0 1 13 0Z" fill="${L}"/><path d="M7.500 30a8.500 11 0 0 1 17 0Z" fill="${O}"/><circle cx="16" cy="12.500" r="5.500" fill="${H}"/><path d="M8 9.500C8 5 11.300 2 16 2s8 3 8 7.500c1.600 0 1.600 2.300 0 2.300H8c-1.600 0-1.600-2.300 0-2.300Z" fill="${Y}"/>`,
  films: `<rect x="2" y="12" width="28" height="18" rx="2.5" fill="${N}"/><path d="M2 12h28v5H2Z" fill="${C}"/><path d="M4.5 12h5l-3 5H2v-1ZM14 12h5l-3 5h-5ZM23.500 12h5l-3 5h-5Z" fill="${R}"/><path d="M2.300 8.800L28 2.200a1.200 1.200 0 0 1 1.500.9l.6 2.400a1.200 1.200 0 0 1-.9 1.500L3.500 13.600Z" fill="${C}"/><path d="M7 7.600l4.700-1.200-1.600 5.500-4.700 1.200ZM16.200 5.200l4.700-1.200-1.600 5.500-4.700 1.200ZM25.300 2.900L28 2.200c.8-.2 1.300.2 1.500.9l.2.8-1.200 3.200-4.700 1.200Z" fill="${R}"/><path d="M13 20v7l6.500-3.500Z" fill="${Y}"/>`,
  numbers: `<rect x="3" y="18" width="7" height="11" rx="1.500" fill="${U}"/><rect x="12.500" y="11.500" width="7" height="17.500" rx="1.500" fill="${Y}"/><rect x="22" y="4" width="7" height="25" rx="1.500" fill="${L}"/><rect x="1" y="27.500" width="30" height="3" rx="1.500" fill="${D}"/>`,
  code: `<rect x="1.500" y="4" width="29" height="24" rx="3" fill="${U}"/><path d="M1.500 10h29v15a3 3 0 0 1-3 3h-23a3 3 0 0 1-3-3Z" fill="${N}"/><circle cx="5.500" cy="7" r="1.300" fill="${C}"/><circle cx="9.500" cy="7" r="1.300" fill="${C}"/><path d="M11 14.500L6.500 19l4.500 4.500M21 14.500l4.500 4.500-4.500 4.500" stroke="${L}" stroke-width="2.400" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.700 13.500l-3.400 11" stroke="${Y}" stroke-width="2.400" stroke-linecap="round"/>`,
  contribute: `<path d="M16 17.500C9.500 13.500 7 10.500 7 7.200A4.700 4.700 0 0 1 16 5a4.700 4.700 0 0 1 9 2.200c0 3.300-2.500 6.300-9 10.300Z" fill="${R}"/><path d="M8 21c2.500-2 5-2 7.500-.3l4 .3c2 .2 2.300 2.300.6 2.900l6-2.400c2.300-.9 3.800 1.300 2 2.800-3 2.500-6.500 4.700-9.600 4.700H8Z" fill="${H}"/><rect x="2" y="19" width="6.500" height="11.500" rx="1.500" fill="${G}"/>`,
};

/** A row's address, and its drawing. */
export const ROWS = { '/whats-new/': 'sprout', '/guide/': 'guide', '/encyclopedia/': 'encyclopedia', '/players/': 'players', '/snaps/': 'snaps', '/homes/': 'homes', '/chat/': 'boards', '/creations/': 'creations',
  '/restoration/': 'restoration', '/early-beginnings/': 'beginnings', '/team/': 'team', '/films/': 'films', '/numbers/': 'numbers', '/code/': 'code', '/contribute/': 'contribute' };

export const START = '/* The menu drawings, written by tools/site-nav/icons.mjs: edit them there. */';
export const END = '/* End of the menu drawings. */';
export const STYLESHEET = join(import.meta.dirname, '../../public/site/site-nav.css');

const uri = (key) => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>${ICONS[key]}</svg>`
  .replace(/"/g, "'").replace(/(\.\d*?[1-9])0+(?=\D)/g, '$1').replace(/[<>#]/g, (c) => ({ '<': '%3C', '>': '%3E', '#': '%23' }[c]))}")`;

export function styles() {
  return Object.entries(ROWS).map(([href, key]) => `.site-nav-lead a[href="${href}"] { --nav-pic: ${uri(key)}; }`).join('\n');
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
