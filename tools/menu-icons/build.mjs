#!/usr/bin/env node
/**
 * The Modern Menu's and top bar's icons, written into public/assets/ui/menu/.
 *
 * Report #822 (Austin 2026-11-29: "I like the redesign") gave every Menu row an icon. They mixed three
 * styles (Tiny Speck's tiny client bitmaps scaled up, imagination card art, thin line icons), and the
 * bitmaps blurred at 2x. Austin 2026-11-30: "redo the icons with our own modern illustration set".
 *
 *   SET    our drawn icons, one family built on the item menu's Info icon (public/assets/ui/item-info/
 *          info-icon.svg, approved 2026-11-29): a 24 px grid, each part a filled shape with a two-stop
 *          gradient (light from the top left), an outline in the same hue a step darker (1.3), a soft
 *          white shine clipped to the shape, and simple white details. One small palette (HUES) that
 *          sits on Modern's warm paper. Hand-written SVG, sharp at any size, readable at 18 to 32 px.
 *   CROP   Tiny Speck art kept where the icon is a game thing: three imagination card pictures the game
 *          already ships (the Skills brain, the badge, the walking Glitch for Look), the same SVG with its
 *          viewBox cut to the picture.
 *   REUSED Tiny Speck pictures the game already ships for game things (the Feat badge, Spinach for
 *          Buffs), pointed at, never copied.
 *
 * MENU names the icon of each Modern Menu row (style.css MENU822 block) and TOPBAR each Modern top bar
 * button (style.css ICONSK block); tests/menu-icons-set.test.js holds the CSS to both.
 *
 * Usage: node tools/menu-icons/build.mjs           write the files
 *        node tools/menu-icons/build.mjs --check   exit 1 when a file is missing or differs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const SPIKE = join(here, '../..');
export const OUT_DIR = join(SPIKE, 'public/assets/ui/menu');
export const URL_DIR = 'assets/ui/menu';
const CARDS = join(SPIKE, 'public/assets/imagination/cards');

/** Pictures the game already ships for game things (pointed at, never copied twice). */
export const REUSED = Object.freeze({
  feat: 'assets/sprites/feat_badge_small.svg', // a hand trace of the client's feat_badge_small (Classic keeps the bitmap)
  buffs: 'assets/sprites/icons/spinach@3x.webp', // the Spinach item icon
});

/** Imagination card pictures cut to their drawing: output name -> [card file, square viewBox]. */
export const CROP = Object.freeze({
  study: ['art_brain.svg', '41 60.5 149 149'],
  badges: ['art_achievement.svg', '49.75 70.25 136 136'],
  look: ['art_avatar_walking.svg', '47 67.5 142 142'],
});

/** The palette: hue -> [gradient top, gradient bottom, outline]. Blue is the Info icon's own. */
export const HUES = Object.freeze({
  blue: ['#5cc2f2', '#1e88cc', '#16679c'],
  violet: ['#b896f4', '#7a50d4', '#5634a3'],
  green: ['#8ed872', '#42a03c', '#2c7a2c'],
  teal: ['#62d8c6', '#1d9d8c', '#147264'],
  amber: ['#ffd463', '#f29a1f', '#b0650c'],
  coral: ['#ff9a84', '#e2503f', '#a3302a'],
  slate: ['#b7c1ce', '#6f7e93', '#4b576a'],
  wood: ['#e6b077', '#a96c35', '#77481e'],
});
export const OUTLINE_WIDTH = 1.3;
export const WHITE = '#fff';

const W = (d, w = 1.9) => `<path d="${d}" fill="none" stroke="${WHITE}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const WF = (el) => el.replace(/^<(\w+)/, `<$1 fill="${WHITE}"`);
const part = (hue, shape, extra = {}) => ({ hue, shape, ...extra });

/** PURE: an n-point burst or cog outline as a path (centre cx,cy, outer/inner radius, half widths in degrees). */
export function radialPath(cx, cy, n, rOut, rIn, outHalf, inHalf, turn = 0) {
  const pt = (r, deg) => {
    const a = ((deg + turn - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  };
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (360 / n) * k;
    pts.push(pt(rIn, a - inHalf), pt(rOut, a - outHalf), pt(rOut, a + outHalf), pt(rIn, a + inHalf));
  }
  return `M${pts.join('L')}z`;
}

const SPARKLE = (x, y, s) => `<path fill="${WHITE}" d="M${x} ${y - 4.6 * s}c${0.5 * s} ${2.6 * s} ${1.5 * s} ${3.6 * s} ${4.6 * s} ${4.6 * s}c-${3.1 * s} ${1 * s}-${4.1 * s} ${2 * s}-${4.6 * s} ${4.6 * s}c-${0.5 * s}-${2.6 * s}-${1.5 * s}-${3.6 * s}-${4.6 * s}-${4.6 * s}c${3.1 * s}-${1 * s} ${4.1 * s}-${2 * s} ${4.6 * s}-${4.6 * s}z"/>`;
const PERSON = (x, y, s) =>
  `<path d="M${x} ${y - 6.4 * s}a${2.9 * s} ${2.9 * s} 0 1 1 0 ${5.8 * s} ${2.9 * s} ${2.9 * s} 0 0 1 0-${5.8 * s}zM${x - 5.2 * s} ${y + 6 * s}c${0.6 * s}-${3.4 * s} ${2.6 * s}-${5.2 * s} ${5.2 * s}-${5.2 * s}s${4.6 * s} ${1.8 * s} ${5.2 * s} ${5.2 * s}c${0.1 * s} ${0.5 * s}-${0.3 * s} ${0.9 * s}-${0.8 * s} ${0.9 * s}h-${8.8 * s}c-${0.5 * s} 0-${0.9 * s}-${0.4 * s}-${0.8 * s}-${0.9 * s}z"/>`;

/**
 * Our icons: name -> { title, layers } (a layer is a part { hue, shape } drawn as fill, shine and
 * outline, or a string of white detail drawn as written). Shapes are one SVG element each.
 */
export const SET = Object.freeze({
  home: {
    title: 'Home',
    layers: [
      part('amber', '<rect x="5" y="10" width="14" height="11.5" rx="1.2"/>'),
      part('coral', '<path d="M12 2.8 22 11.3c.5.4.2 1.2-.5 1.2h-19c-.7 0-1-.8-.5-1.2z"/>'),
      WF('<rect x="10" y="14.6" width="4" height="6.9" rx="1.6"/>'),
    ],
  },
  whatsnew: {
    title: "What's new",
    layers: [
      part('amber', '<path d="M10.4 2.8c.9 4.6 2.6 6.4 7.2 7.4-4.6 1-6.3 2.8-7.2 7.4-.9-4.6-2.6-6.4-7.2-7.4 4.6-1 6.3-2.8 7.2-7.4z"/>'),
      part('blue', '<path d="M17.4 12.6c.5 2.6 1.4 3.6 4 4.2-2.6.6-3.5 1.6-4 4.2-.5-2.6-1.4-3.6-4-4.2 2.6-.6 3.5-1.6 4-4.2z"/>'),
    ],
  },
  support: {
    title: 'Support the game',
    layers: [
      part('coral', '<path d="M12 20.8s-8.8-5.2-8.8-11.3A4.8 4.8 0 0 1 12 6.8a4.8 4.8 0 0 1 8.8 2.7c0 6.1-8.8 11.3-8.8 11.3z"/>'),
      W('M7.1 9.6a2.2 2.2 0 0 1 1.9-1.8', 1.6),
    ],
  },
  settings: {
    title: 'Settings',
    layers: [part('slate', `<path d="${radialPath(12, 12, 8, 10.6, 7.9, 9, 13)}"/>`), WF('<circle cx="12" cy="12" r="3.3"/>')],
  },
  projects: {
    title: 'Projects',
    layers: [
      part('wood', '<rect x="9.2" y="10" width="2.6" height="12" rx="1"/>'),
      part('amber', '<rect x="2.6" y="3" width="15.8" height="9.6" rx="2"/>'),
      W('M5.8 6.5h9.4M5.8 9.2h5.6', 1.7),
      part('slate', `<path d="${radialPath(17.6, 17.4, 7, 5, 3.6, 10, 16)}"/>`),
      WF('<circle cx="17.6" cy="17.4" r="1.6"/>'),
    ],
  },
  make: {
    title: 'Make',
    layers: [
      part('wood', '<rect x="10.6" y="8.2" width="2.8" height="13.6" rx="1.3" transform="rotate(40 12 12)"/>'),
      part('slate', '<rect x="5.6" y="2.6" width="12.8" height="6" rx="1.7" transform="rotate(40 12 12)"/>'),
    ],
  },
  map: {
    title: 'Map',
    layers: [
      part('green', '<path d="M2.6 6.3 8.6 4l6.8 2.4 6-2.3v13.6l-6 2.3-6.8-2.4-6 2.3z"/>'),
      `<path d="M8.6 4.4v13.4M15.4 6.8v13" fill="none" stroke="${HUES.green[2]}" stroke-width="1"/>`,
      `<path d="M5.4 15.6c1.8-2.6 3.6-1.4 5.6-3.8s3.4-2.6 5.4-4.2" fill="none" stroke="${WHITE}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.9 1.7"/>`,
      WF('<circle cx="17.4" cy="7.4" r="1.6"/>'),
    ],
  },
  mail: {
    title: 'Mail',
    layers: [part('blue', '<rect x="2.4" y="5" width="19.2" height="14" rx="2.4"/>'), W('M4.4 7.2 12 12.9l7.6-5.7')],
  },
  quests: {
    title: 'Quests',
    layers: [
      part('amber', '<rect x="4.4" y="2.8" width="15.2" height="18.4" rx="2"/>'),
      `<path d="M7.4 3.4v17.2" fill="none" stroke="${HUES.amber[2]}" stroke-width="1"/>`,
      W('M10 12.2l2.3 2.3 4.4-5', 2.1),
      part('coral', '<path d="M14.2 2.8h3.2v5.6l-1.6-1.2-1.6 1.2z"/>'),
    ],
  },
  encyclopedia: {
    title: 'Encyclopedia',
    layers: [
      part('teal', '<path d="M2.4 5.6c3.4-.9 6.7-.4 9.6 1.6 2.9-2 6.2-2.5 9.6-1.6v13.3c-3.4-.9-6.7-.4-9.6 1.6-2.9-2-6.2-2.5-9.6-1.6z"/>'),
      `<path d="M12 7.4v12.6" fill="none" stroke="${HUES.teal[2]}" stroke-width="1.1"/>`,
      W('M5 9.4c1.6-.3 3-.1 4.4.5M5 12.5c1.6-.3 3-.1 4.4.5M14.6 9.9c1.4-.6 2.8-.8 4.4-.5M14.6 13c1.4-.6 2.8-.8 4.4-.5', 1.5),
    ],
  },
  stuck: {
    title: "I'm stuck",
    layers: [
      part('coral', '<path fill-rule="evenodd" clip-rule="evenodd" d="M12 1.6a10.4 10.4 0 1 1 0 20.8 10.4 10.4 0 0 1 0-20.8zm0 6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8z"/>'),
      `<circle cx="12" cy="12" r="7.4" fill="none" stroke="${WHITE}" stroke-width="5.4" stroke-dasharray="4.4 7.22" stroke-dashoffset="2.2" transform="rotate(-45 12 12)"/>`,
      `<circle cx="12" cy="12" r="10.4" fill="none" stroke="${HUES.coral[2]}" stroke-width="${OUTLINE_WIDTH}"/><circle cx="12" cy="12" r="4.4" fill="none" stroke="${HUES.coral[2]}" stroke-width="${OUTLINE_WIDTH}"/>`,
    ],
  },
  imagination: {
    title: 'Imagination',
    layers: [
      part('violet', '<path d="M6.8 19.6h10.6a4.4 4.4 0 0 0 .8-8.7 5.8 5.8 0 0 0-11-1.5 5.1 5.1 0 0 0-.4 10.2z"/>'),
      SPARKLE(12, 14, 0.85),
    ],
  },
  upgrades: {
    title: 'Upgrades',
    layers: [
      part('amber', '<rect x="3.6" y="4.6" width="10.6" height="15" rx="2" transform="rotate(-12 8.9 12.1)"/>'),
      part('violet', '<rect x="9.2" y="4" width="11" height="15.6" rx="2" transform="rotate(8 14.7 11.8)"/>'),
      `<path fill="${WHITE}" transform="rotate(8 14.7 11.8)" d="m14.7 7.9 1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z"/>`,
    ],
  },
  sound: {
    title: 'Sound',
    layers: [
      part('teal', '<path d="M3.4 8.8h3.4L11.6 4.6v14.8l-4.8-4.2H3.4c-.6 0-1-.4-1-1V9.8c0-.6.4-1 1-1z"/>'),
      `<path d="M14.8 9.1a4.1 4.1 0 0 1 0 5.8M17.5 6.4a7.9 7.9 0 0 1 0 11.2" fill="none" stroke="${HUES.teal[2]}" stroke-width="2" stroke-linecap="round"/>`,
    ],
  },
  soundoff: {
    title: 'Sound off',
    layers: [
      part('slate', '<path d="M3.4 8.8h3.4L11.6 4.6v14.8l-4.8-4.2H3.4c-.6 0-1-.4-1-1V9.8c0-.6.4-1 1-1z"/>'),
      `<path d="M15 9.3l5 5.4M20 9.3l-5 5.4" fill="none" stroke="${HUES.coral[1]}" stroke-width="2.2" stroke-linecap="round"/>`,
    ],
  },
  camera: {
    title: 'Camera',
    layers: [
      part('slate', '<path d="M8 7l1.3-2.3c.2-.4.6-.7 1.1-.7h3.2c.5 0 .9.3 1.1.7L16 7h3.6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4.4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/>'),
      W('M12 9.6a3.9 3.9 0 1 1 0 7.8 3.9 3.9 0 0 1 0-7.8z', 1.9),
      WF('<circle cx="18.4" cy="9.8" r="1"/>'),
    ],
  },
  snaps: {
    title: 'Snaps',
    layers: [
      part('blue', '<rect x="2.6" y="4.4" width="18.8" height="15.2" rx="2.2"/>'),
      WF('<path d="M5 17.4l4.4-5.2 3 3.4 2.2-2.4 4.4 4.2z"/>'),
      WF('<circle cx="15.8" cy="8.9" r="1.7"/>'),
    ],
  },
  buddies: {
    title: 'Buddies',
    layers: [part('teal', PERSON(16.2, 11.4, 0.9)), part('green', PERSON(9.4, 12, 1.08))],
  },
  groups: {
    title: 'Groups',
    layers: [part('violet', PERSON(5.6, 12.2, 0.78)), part('violet', PERSON(18.4, 12.2, 0.78)), part('teal', PERSON(12, 12.4, 1))],
  },
  auctions: {
    title: 'Auctions',
    layers: [
      part('slate', '<rect x="2.6" y="18.2" width="11.6" height="3.4" rx="1.3"/>'),
      part('wood', '<rect x="13" y="6.4" width="2.6" height="13.4" rx="1.2" transform="rotate(-45 14.3 13.1)"/>'),
      part('wood', '<rect x="5" y="4.2" width="10.6" height="5.6" rx="1.5" transform="rotate(-45 10.3 7)"/>'),
      `<path d="M7.9 4.9v4.2M12.7 4.9v4.2" fill="none" stroke="${WHITE}" stroke-width="1.3" stroke-linecap="round" transform="rotate(-45 10.3 7)"/>`,
    ],
  },
  trade: {
    title: 'Make a trade offer',
    layers: [part('blue', '<circle cx="12" cy="12" r="10.4"/>'), W('M7 9.4h9.6M13.6 6.6l3 2.8-3 2.8M17 14.6H7.4M10.4 11.8l-3 2.8 3 2.8')],
  },
  keys: {
    title: 'House Keys',
    layers: [
      part('amber', '<path transform="rotate(35 12 12)" d="M6.5 7.5a4.5 4.5 0 0 1 4.3 3.2h9.9c.4 0 .7.3.7.7v1.2c0 .4-.3.7-.7.7h-.6v2.1c0 .3-.3.6-.6.6h-1c-.3 0-.6-.3-.6-.6v-2.1h-1v2.7c0 .3-.3.6-.6.6h-1c-.3 0-.6-.3-.6-.6v-2.7h-3a4.5 4.5 0 1 1-4.3-5.8z"/>'),
      WF('<circle cx="6" cy="12" r="1.7" transform="rotate(35 12 12)"/>'),
    ],
  },
  signout: {
    title: 'Sign out',
    layers: [
      part('slate', '<rect x="3.6" y="2.8" width="11" height="18.4" rx="1.4"/>'),
      WF('<circle cx="6.6" cy="12.4" r="1"/>'),
      part('coral', '<path d="M9.6 10.4h6.2V7.4l5.8 4.6-5.8 4.6v-3H9.6c-.4 0-.7-.3-.7-.7v-1.8c0-.4.3-.7.7-.7z"/>'),
    ],
  },
  switch: {
    title: 'Switch character',
    layers: [
      part('violet', '<circle cx="11" cy="11" r="9.4"/>'),
      WF(PERSON(11, 11.6, 0.82)),
      part('teal', '<circle cx="17.8" cy="17.8" r="4.6"/>'),
      W('M15.6 16.6h4.2l-1.4-1.3M20 19h-4.2l1.4 1.3', 1.4),
    ],
  },
  account: {
    title: 'Account',
    layers: [part('violet', '<circle cx="12" cy="12" r="10.4"/>'), WF(PERSON(12, 12.6, 0.98))],
  },
  backup: {
    title: 'Back up',
    layers: [
      part('blue', '<path d="M6.8 19.6h10.6a4.4 4.4 0 0 0 .8-8.7 5.8 5.8 0 0 0-11-1.5 5.1 5.1 0 0 0-.4 10.2z"/>'),
      W('M12 17v-5.6M9.6 13.6 12 11.2l2.4 2.4', 2),
    ],
  },
  multiplayer: {
    title: 'Multiplayer',
    layers: [
      part('green', '<circle cx="12" cy="12" r="10.4"/>'),
      W('M2.6 12h18.8M12 2.2c2.6 2.6 3.8 5.9 3.8 9.8s-1.2 7.2-3.8 9.8c-2.6-2.6-3.8-5.9-3.8-9.8S9.4 4.8 12 2.2z', 1.5),
    ],
  },
  phone: {
    title: 'Phone page',
    layers: [
      part('slate', '<rect x="6.2" y="1.8" width="11.6" height="20.4" rx="2.6"/>'),
      WF('<rect x="8.2" y="4.4" width="7.6" height="12.8" rx="1"/>'),
      WF('<circle cx="12" cy="19.5" r="1"/>'),
    ],
  },
  fullscreen: {
    title: 'Full screen',
    layers: [part('slate', '<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="4"/>'), W('M6.4 10V6.4H10M17.6 10V6.4H14M6.4 14v3.6H10M17.6 14v3.6H14', 2)],
  },
  fullscreenexit: {
    title: 'Leave full screen',
    layers: [part('slate', '<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="4"/>'), W('M10 6.4V10H6.4M14 6.4V10h3.6M10 17.6V14H6.4M14 17.6V14h3.6', 2)],
  },
  social: {
    title: 'Social',
    layers: [
      part('green', '<path d="M4.6 3.8h14.8a2.2 2.2 0 0 1 2.2 2.2v8.8a2.2 2.2 0 0 1-2.2 2.2H10.2l-4.5 3.6c-.4.3-1 0-1-.5V17h-.1a2.2 2.2 0 0 1-2.2-2.2V6a2.2 2.2 0 0 1 2.2-2.2z"/>'),
      WF('<circle cx="7.8" cy="10.4" r="1.4"/>'), WF('<circle cx="12" cy="10.4" r="1.4"/>'), WF('<circle cx="16.2" cy="10.4" r="1.4"/>'),
    ],
  },
  pins: {
    title: 'Pinned quests',
    layers: [
      `<path d="M12 14.6v7" fill="none" stroke="${HUES.slate[2]}" stroke-width="1.9" stroke-linecap="round" transform="rotate(30 12 12)"/>`,
      part('coral', '<path transform="rotate(30 12 12)" d="M8.8 2.4h6.4c.6 0 1 .7.6 1.2L14.2 6.4v4.2l3.2 2.7c.5.4.2 1.3-.5 1.3H7.1c-.7 0-1-.9-.5-1.3l3.2-2.7V6.4L8.2 3.6c-.4-.5 0-1.2.6-1.2z"/>'),
    ],
  },
  menu: {
    title: 'Menu',
    layers: [part('violet', '<rect x="2.8" y="3.2" width="18.4" height="17.6" rx="4.6"/>'), W('M7.4 8.2h9.2M7.4 12h9.2M7.4 15.8h9.2', 2)],
  },
});

/** The Modern Menu rows (style.css MENU822): CSS selector inside `.more-list` -> icon URL under public/. */
export const MENU = Object.freeze({
  ':is(#skills-btn, #menu-study-btn)': `${URL_DIR}/study.svg`,
  '#img-btn': `${URL_DIR}/upgrades.svg`,
  ':is(#projects-btn, #menu-featured-btn)': `${URL_DIR}/projects.svg`,
  '#feat-btn': REUSED.feat,
  '#encyclopedia-btn': `${URL_DIR}/encyclopedia.svg`,
  '#stuck-btn': `${URL_DIR}/stuck.svg`,
  '#menu-quest-btn': `${URL_DIR}/quests.svg`,
  '#menu-make-btn': `${URL_DIR}/make.svg`,
  '#menu-map-btn': `${URL_DIR}/map.svg`,
  '#menu-mail-btn': `${URL_DIR}/mail.svg`,
  '#menu-imagination-btn': `${URL_DIR}/imagination.svg`,
  '#menu-sound-btn': `${URL_DIR}/sound.svg`,
  '#menu-camera-btn': `${URL_DIR}/camera.svg`,
  '#player-card-btn': `${URL_DIR}/account.svg`,
  '#achieve-btn': `${URL_DIR}/badges.svg`,
  '#buffs-btn': REUSED.buffs,
  '#avatar-btn': `${URL_DIR}/look.svg`,
  '#home-btn': `${URL_DIR}/home.svg`,
  '#snaps-btn': `${URL_DIR}/snaps.svg`,
  '#buddies-btn': `${URL_DIR}/buddies.svg`,
  '#groups-btn': `${URL_DIR}/groups.svg`,
  '#auctions-btn': `${URL_DIR}/auctions.svg`,
  '#trade-request-btn': `${URL_DIR}/trade.svg`,
  '#keys-btn': `${URL_DIR}/keys.svg`,
  '#settings-btn': `${URL_DIR}/settings.svg`,
  '#whats-new-btn': `${URL_DIR}/whatsnew.svg`,
  '#support-btn': `${URL_DIR}/support.svg`,
  '#switch-character-btn': `${URL_DIR}/switch.svg`,
  '#signout-btn': `${URL_DIR}/signout.svg`,
  '#multiplayer-btn': `${URL_DIR}/multiplayer.svg`,
  '#account-btn': `${URL_DIR}/backup.svg`,
  '#phone-page-btn': `${URL_DIR}/phone.svg`,
});

/** Rows whose icon is a game thing and keeps Tiny Speck's art (the Player card shows your own face first). */
export const GAME_THINGS = Object.freeze(['#feat-btn', '#buffs-btn', '#achieve-btn', '#avatar-btn', ':is(#skills-btn, #menu-study-btn)']);

/** The Modern top bar's buttons (style.css ICONSK) -> icon; the iMG cloud and the report beetle keep their art. */
export const TOPBAR = Object.freeze({
  'quest-btn': `${URL_DIR}/quests.svg`,
  'make-btn': `${URL_DIR}/make.svg`,
  'map-btn': `${URL_DIR}/map.svg`,
  'mail-btn': `${URL_DIR}/mail.svg`,
  'sound-btn': `${URL_DIR}/sound.svg`,
  'more-btn': `${URL_DIR}/menu.svg`,
  'quest-pins-btn': `${URL_DIR}/pins.svg`, // a touch phone's pinned quests (js/ui/quest-pin-button.js)
  'fullscreen-btn': `${URL_DIR}/fullscreen.svg`, // the phone pill (js/ui/phone-layout.js installPhonePill)
  'social-btn': `${URL_DIR}/social.svg`,
});
/** A button's second state: [CSS state selector, icon]. */
export const TOPBAR_STATES = Object.freeze({
  'sound-btn': ['[data-muted="true"]', `${URL_DIR}/soundoff.svg`],
  'fullscreen-btn': ['[aria-pressed="true"]', `${URL_DIR}/fullscreenexit.svg`],
});

/** PURE: one icon of the set as its file's text. */
export function setSvg(name) {
  const icon = SET[name];
  if (!icon) throw new Error(`no icon ${name}`);
  const defs = [
    `<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${WHITE}" stop-opacity=".6"/><stop offset="1" stop-color="${WHITE}" stop-opacity="0"/></linearGradient>`,
  ];
  const body = [];
  const hues = new Set();
  icon.layers.forEach((layer, i) => {
    if (typeof layer === 'string') { body.push(layer); return; }
    const [top, bottom, line] = HUES[layer.hue];
    if (!hues.has(layer.hue)) {
      hues.add(layer.hue);
      defs.push(`<linearGradient id="${layer.hue}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`);
    }
    defs.push(layer.shape.replace(/^<(\w+)/, `<$1 id="s${i}"`), `<clipPath id="c${i}"><use href="#s${i}"/></clipPath>`);
    body.push(
      `<use href="#s${i}" fill="url(#${layer.hue})"/>`,
      // The shine: light from the top left, fading down, kept inside the shape.
      `<ellipse cx="7.5" cy="3" rx="15" ry="9.6" fill="url(#w)" clip-path="url(#c${i})"/>`,
      `<use href="#s${i}" fill="none" stroke="${line}" stroke-width="${OUTLINE_WIDTH}" stroke-linejoin="round"/>`,
    );
  });
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><title>${icon.title}</title><defs>${defs.join('')}</defs>${body.join('')}</svg>\n`;
  return text.replace(/\d+\.\d{3,}/g, (m) => String(Number(Number(m).toFixed(2))));
}

/** PURE: a card picture's SVG text with its viewBox (and size) cut to `box`. */
export function cropSvg(text, box) {
  const [, , w, h] = box.split(' ');
  return text.replace(/<svg\b([^>]*)>/, (open, attrs) => {
    let a = attrs.replace(/\swidth="[^"]*"/, ` width="${w}"`).replace(/\sheight="[^"]*"/, ` height="${h}"`);
    a = /\sviewBox="/.test(a) ? a.replace(/\sviewBox="[^"]*"/, ` viewBox="${box}"`) : `${a} viewBox="${box}"`;
    return `<svg${a}>`;
  });
}

/** Every file this writes: name -> { src, bytes() }. */
export function plan() {
  const out = {};
  for (const [name, [card, box]] of Object.entries(CROP)) {
    out[`${name}.svg`] = { src: `assets/imagination/cards/${card}`, bytes: () => Buffer.from(cropSvg(readFileSync(join(CARDS, card), 'utf8'), box)) };
  }
  for (const name of Object.keys(SET)) out[`${name}.svg`] = { src: 'SET', bytes: () => Buffer.from(setSvg(name)) };
  return out;
}

export function check() {
  const problems = [];
  for (const [file, e] of Object.entries(plan())) {
    const p = join(OUT_DIR, file);
    if (!existsSync(p)) { problems.push(`${URL_DIR}/${file} is missing`); continue; }
    if (!readFileSync(p).equals(e.bytes())) problems.push(`${URL_DIR}/${file} differs from ${e.src} (run node tools/menu-icons/build.mjs)`);
  }
  for (const [name, rel] of Object.entries(REUSED)) if (!existsSync(join(SPIKE, 'public', rel))) problems.push(`${name}: ${rel} is missing`);
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv.includes('--check')) {
    const problems = check();
    for (const p of problems) console.error(p);
    console.log(problems.length ? `${problems.length} problem(s)` : 'menu icons: ok');
    process.exit(problems.length ? 1 : 0);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  let n = 0;
  for (const [file, e] of Object.entries(plan())) {
    writeFileSync(join(OUT_DIR, file), e.bytes());
    n++;
  }
  console.log(`menu icons: ${n} files in ${URL_DIR}`);
}
