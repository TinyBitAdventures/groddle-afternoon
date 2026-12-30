#!/usr/bin/env node
/**
 * The Modern Menu's and top bar's icons, written into public/assets/ui/menu/.
 *
 * Report #822 (Austin 2026-11-29: "I like the redesign") gave every Menu row an icon. They first mixed
 * three styles (Tiny Speck's tiny client bitmaps scaled up, imagination card art, thin line icons), then
 * became a filled illustrated set (2026-11-30 morning). Austin, after the preview, 2026-11-30: "For the
 * modern interface, can we just redo all of the icons using the outline 2 color style?"
 *
 *   SET    one outline family for everything in Modern's Menu, top bar and Settings window: a 24 px grid,
 *          one stroke (STROKE, round caps and joins), open shapes, no gradients or shine, and exactly two
 *          colours across the set: INK (Modern's --text) for the main outline and ACCENT (Modern's
 *          --accent, the Menu's purple) for one or two details per icon. Small accent fills only (a dot,
 *          a star). Hand-written SVG, sharp at any size, readable at 18 to 32 px. Game things (the Skills
 *          brain, Feat, Badges, Buffs, Look, the iMG cloud, the report beetle) are drawn in it too; only
 *          the Player card's face (your own avatar) stays a picture.
 *
 * MENU names the icon of each Modern Menu row (style.css MENU822 block) and TOPBAR each Modern top bar
 * button (style.css ICONSK block); tests/menu-icons-set.test.js holds the CSS to both. Classic keeps its
 * own art (no rule here reaches :root[data-ui="classic"]).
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

/** The two colours: Modern's --text (--c-sand-28c) and --accent (--c-violet-49). */
export const INK = '#33241a';
export const ACCENT = '#6b4c9e';
export const STROKE = 1.75;

const I = (d) => `<path d="${d}"/>`;
const A = (d) => `<path stroke="${ACCENT}" d="${d}"/>`;
const AF = (d) => `<path fill="${ACCENT}" stroke="none" d="${d}"/>`;
const IC = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const AC = (cx, cy, r) => `<circle stroke="${ACCENT}" cx="${cx}" cy="${cy}" r="${r}"/>`;
const ADOT = (cx, cy, r) => `<circle fill="${ACCENT}" stroke="none" cx="${cx}" cy="${cy}" r="${r}"/>`;

/** PURE: an n-tooth cog outline as a path (centre cx,cy, outer/inner radius, half widths in degrees). */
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
/** A four-point sparkle centred on x,y, half size s. */
const sparkle = (x, y, s) => `M${x} ${y - s}c${0.18 * s} ${0.6 * s} ${0.4 * s} ${0.82 * s} ${s} ${s}c-${0.6 * s} ${0.18 * s}-${0.82 * s} ${0.4 * s}-${s} ${s}c-${0.18 * s}-${0.6 * s}-${0.4 * s}-${0.82 * s}-${s}-${s}c${0.6 * s}-${0.18 * s} ${0.82 * s}-${0.4 * s} ${s}-${s}z`;
/** A five-point star centred on x,y, outer radius r. */
function star(x, y, r) {
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = ((k * 36 - 90) * Math.PI) / 180;
    const rr = k % 2 ? r * 0.45 : r;
    pts.push(`${(x + rr * Math.cos(a)).toFixed(2)} ${(y + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}z`;
}
const CLOUD = 'M7 19h10.2a4.2 4.2 0 0 0 .7-8.35 5.6 5.6 0 0 0-10.6-1.3A4.85 4.85 0 0 0 7 19z';
const SPEAKER = 'M4 9.2h2.9l4.6-3.7v13l-4.6-3.7H4a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z';
const person = (x, y, s) => `M${x} ${y - 6.2 * s}a${2.8 * s} ${2.8 * s} 0 1 1 0 ${5.6 * s} ${2.8 * s} ${2.8 * s} 0 0 1 0-${5.6 * s}z`;
const shoulders = (x, y, s) => `M${x - 5.4 * s} ${y + 6.4 * s}c${0.6 * s}-${3.4 * s} ${2.7 * s}-${5.2 * s} ${5.4 * s}-${5.2 * s}s${4.8 * s} ${1.8 * s} ${5.4 * s} ${5.2 * s}`;
const cog = (x, y, r) => [0, 60, 120, 180, 240, 300].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const c = (k) => [(x + k * Math.sin(a)).toFixed(2), (y - k * Math.cos(a)).toFixed(2)];
  const [x1, y1] = c(r + 0.4);
  const [x2, y2] = c(r + 1.6);
  return `M${x1} ${y1}L${x2} ${y2}`;
}).join('');

/** The set: name -> { title, body } (ink is the default stroke; ACCENT marks the details). */
export const SET = Object.freeze({
  home: { title: 'Home', body: I('M3.5 11.2 12 4l8.5 7.2M5.8 9.4V20h12.4V9.4') + A('M10 20v-4.6a2 2 0 0 1 4 0V20') },
  whatsnew: { title: "What's new", body: I(sparkle(10, 10.4, 6.4)) + AF(sparkle(18.2, 17.4, 2.6)) },
  // The Idea List (Austin 2026-12-20): a light bulb, its glow in the accent.
  ideas: { title: 'Idea List', body: I('M9.3 17.2c0-2.2-3.1-3.6-3.1-7.1a5.8 5.8 0 0 1 11.6 0c0 3.5-3.1 4.9-3.1 7.1zM9.6 20.2h4.8') + A('M12 1.6v1.4M4.4 4.6l1 1M19.6 4.6l-1 1M10.6 9.4a1.8 1.8 0 0 1 1.4-1.3') },
  // The Guide on the website (Austin 2026-12-25): a compass, its needle in the accent.
  guide: { title: 'Guide', body: IC(12, 12, 8.8) + A('m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z') },
  support: { title: 'Support the game', body: I('M12 20s-7.8-4.6-7.8-10.3A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.8 2.3C19.8 15.4 12 20 12 20z') + A('M7.7 9.8a1.9 1.9 0 0 1 1.7-1.6') },
  settings: { title: 'Settings', body: I(radialPath(12, 12, 8, 9.4, 7.2, 9, 14)) + AC(12, 12, 2.6) },
  projects: { title: 'Projects', body: I('M3.5 4.8a1.3 1.3 0 0 1 1.3-1.3h11a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3h-11a1.3 1.3 0 0 1-1.3-1.3zM8.5 11.5V21M6.4 6.4h7.4M6.4 8.6h4.4') + AC(17.6, 17, 2.4) + A(cog(17.6, 17, 2.4)) },
  make: { title: 'Make', body: I('M13.6 4.3 19.7 10.4 17.2 12.9 11.1 6.8z') + A('M12.4 9.1 4.9 16.6a1.75 1.75 0 0 0 2.5 2.5l7.5-7.5') },
  map: { title: 'Map', body: I('M3 6.5 8.7 4.3l6.6 2.4 5.7-2.2v13l-5.7 2.2-6.6-2.4L3 19.5zM8.7 4.3v13M15.3 6.7v13') + ADOT(12, 11.6, 1.6) },
  mail: { title: 'Mail', body: I('M5 5.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z') + A('m4 7.2 8 6 8-6') },
  quests: { title: 'Quests', body: I('M5 19.5V4.6A1.6 1.6 0 0 1 6.6 3H19v15H6.6A1.6 1.6 0 0 0 5 19.6 1.6 1.6 0 0 0 6.6 21.2H19V18') + A('m9.2 10.4 2.1 2.1 3.9-4.3') },
  encyclopedia: { title: 'Encyclopedia', body: I('M3 5.8c3.2-.8 6.2-.3 9 1.6 2.8-1.9 5.8-2.4 9-1.6v12.8c-3.2-.8-6.2-.3-9 1.6-2.8-1.9-5.8-2.4-9-1.6zM12 7.4v12.8') + A('M5.8 9.6c1.4-.2 2.6 0 3.6.5M5.8 12.6c1.4-.2 2.6 0 3.6.5M14.6 10.1c1-.5 2.2-.7 3.6-.5') },
  stuck: { title: "I'm stuck", body: IC(12, 12, 8.8) + IC(12, 12, 3.8) + A('m5.8 5.8 3.5 3.5M18.2 5.8l-3.5 3.5M5.8 18.2l3.5-3.5M18.2 18.2l-3.5-3.5') },
  imagination: { title: 'Imagination', body: I(CLOUD) + AF(sparkle(12, 14.4, 2.8)) },
  img: { title: 'iMG', body: I(CLOUD) + ADOT(12, 11.7, 1.15) + A('M12 14.3v2.7') },
  upgrades: { title: 'Upgrades', body: I('M10.6 4.6 5.1 5.8a1.5 1.5 0 0 0-1.1 1.8l2.7 11.4a1.5 1.5 0 0 0 1.8 1.1l1.3-.3M12.2 3.5h6.3a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-6.3a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5z') + AF(star(15.35, 11.6, 3)) },
  sound: { title: 'Sound', body: I(SPEAKER) + A('M15 9.2a4 4 0 0 1 0 5.6M17.7 6.5a7.7 7.7 0 0 1 0 11') },
  soundoff: { title: 'Sound off', body: I(SPEAKER) + A('m15.6 9.5 5 5M20.6 9.5l-5 5') },
  camera: { title: 'Camera', body: I('M8 7.2 9.3 5a1.2 1.2 0 0 1 1-.6h3.4a1.2 1.2 0 0 1 1 .6L16 7.2h3.2a1.8 1.8 0 0 1 1.8 1.8v8.6a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 17.6V9a1.8 1.8 0 0 1 1.8-1.8z') + AC(12, 13.2, 3.3) },
  snaps: { title: 'Snaps', body: I('M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM3.6 17.2l5-5.3 3.4 3.6 2.2-2.3 4.6 4.6') + ADOT(15.8, 8.9, 1.7) },
  buddies: { title: 'Buddies', body: I(person(9, 12.4, 1) + shoulders(9, 12.8, 1)) + A('M16.4 4.9a2.4 2.4 0 1 1 0 4.8M16.6 13c2.2.3 3.7 1.9 4.3 4.9') },
  groups: { title: 'Groups', body: I(person(12, 12.3, 0.95) + shoulders(12, 12.9, 0.95)) + A('M5.2 7.9a2.1 2.1 0 1 0 .1 4.2M18.8 7.9a2.1 2.1 0 1 1-.1 4.2M2.4 18.6c.3-2 1.3-3.4 2.9-3.8M21.6 18.6c-.3-2-1.3-3.4-2.9-3.8') },
  auctions: { title: 'Auctions', body: I('M9.2 2.8 16.2 9.8 12.6 13.4 5.6 6.4zM15.3 11.7l5.5 5.5a1.35 1.35 0 0 1-1.9 1.9l-5.5-5.5') + A('M3.5 20.5h8.5') },
  trade: { title: 'Make a trade offer', body: I('M4.5 8.5h14M15.5 5.3l3.2 3.2-3.2 3.2') + A('M19.5 15.5h-14M8.5 12.3l-3.2 3.2 3.2 3.2') },
  keys: { title: 'House Keys', body: I('M8.4 4.6a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2zM11.6 12.4l8.4 8.4') + A('m17.2 18 2-2M14.8 15.6l1.6-1.6') + ADOT(7.6, 8.4, 1.3) },
  signout: { title: 'Sign out', body: I('M13 4H6.6A1.6 1.6 0 0 0 5 5.6v12.8A1.6 1.6 0 0 0 6.6 20H13') + A('M10 12h10M17 9l3 3-3 3') },
  // I1281: the phone Menu's Back to Ur row.
  back: { title: 'Back to Ur', body: I('M20 18.4v-3.6a4.6 4.6 0 0 0-4.6-4.6H4.6') + A('M9 5.6 4.4 10.2 9 14.8') },
  switch: { title: 'Switch character', body: I(person(9, 12, 1) + shoulders(9, 12.6, 1)) + A('M15.6 8.6h5l-1.7-1.7M20.6 13.6h-5l1.7 1.7') },
  account: { title: 'Account', body: I('M12 3.2a8.8 8.8 0 1 1 0 17.6 8.8 8.8 0 0 1 0-17.6z' + person(12, 13.6, 0.85)) + A('M7 18.1c1.1-2.4 2.9-3.6 5-3.6s3.9 1.2 5 3.6') },
  backup: { title: 'Back up', body: I(CLOUD) + A('M12 17v-5.4M9.6 13.8 12 11.4l2.4 2.4') },
  multiplayer: { title: 'Multiplayer', body: I('M12 3.2a8.8 8.8 0 1 1 0 17.6 8.8 8.8 0 0 1 0-17.6zM12 3.2c2.4 2.4 3.6 5.3 3.6 8.8s-1.2 6.4-3.6 8.8c-2.4-2.4-3.6-5.3-3.6-8.8s1.2-6.4 3.6-8.8z') + A('M3.4 12h17.2') },
  phone: { title: 'Phone page', body: I('M9 2.6h6a2.4 2.4 0 0 1 2.4 2.4v14a2.4 2.4 0 0 1-2.4 2.4H9A2.4 2.4 0 0 1 6.6 19V5A2.4 2.4 0 0 1 9 2.6z') + A('M10.6 18.4h2.8') },
  menu: { title: 'Menu', body: I('M4.5 6.5h15M4.5 17.5h15') + A('M4.5 12h15') },
  fullscreen: { title: 'Full screen', body: I('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5') + A('M10 10h4v4h-4z') },
  fullscreenexit: { title: 'Leave full screen', body: I('M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5') + A('M10.5 10.5h3v3h-3z') },
  social: { title: 'Social', body: I('M5 4.5h14a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2h-8.4L6 20.6v-3.5H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z') + ADOT(8, 10.8, 1.15) + ADOT(12, 10.8, 1.15) + ADOT(16, 10.8, 1.15) },
  pins: { title: 'Pinned quests', body: I('M9.2 3.4h5.6l-1 4.2v3.5l3 2.6H7.2l3-2.6V7.6z') + A('M12 13.7v7') },
  // Game things, drawn in the set (Austin 2026-11-30: all of Modern's icons).
  study: { title: 'Skills', body: I('M12 5.3c-.9-1.2-3.2-1.5-4.4-.2-1.6-.1-2.9 1.3-2.6 2.9-1.5.8-1.8 2.8-.8 4-1 1.2-.7 3.2.7 3.9 0 1.7 1.6 2.9 3.2 2.6.9 1.4 3.1 1.6 3.9.3M12 5.3c.9-1.2 3.2-1.5 4.4-.2 1.6-.1 2.9 1.3 2.6 2.9 1.5.8 1.8 2.8.8 4 1 1.2.7 3.2-.7 3.9 0 1.7-1.6 2.9-3.2 2.6-.9 1.4-3.1 1.6-3.9.3M12 5.3v13.5') + A('M7.6 9.1c1.1 0 1.9.7 2.1 1.6M7.4 13.6c1.1-.2 2.1.3 2.6 1.2M16.4 9.1c-1.1 0-1.9.7-2.1 1.6M16.6 13.6c-1.1-.2-2.1.3-2.6 1.2') },
  badges: { title: 'Badges', body: I('M9.2 10.6 7 3.4h4l1 3.3 1-3.3h4l-2.2 7.2M12 9.2a5.6 5.6 0 1 1 0 11.2 5.6 5.6 0 0 1 0-11.2z') + AF(star(12, 14.9, 2.9)) },
  feat: { title: 'Feat', body: I('M12 4a6.2 6.2 0 1 1 0 12.4A6.2 6.2 0 0 1 12 4z' + star(12, 10.4, 3.3)) + A('M4.4 11.6c.3 4.6 3.4 8.2 7.6 8.9M19.6 11.6c-.3 4.6-3.4 8.2-7.6 8.9') },
  calendar: { title: 'Calendar', body: I('M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3 10.5h18M8.2 3.5v4.2M15.8 3.5v4.2') + ADOT(8, 14.1, 1.15) + ADOT(12, 14.1, 1.15) + ADOT(16, 14.1, 1.15) + ADOT(8, 17.6, 1.15) + ADOT(12, 17.6, 1.15) },
  buffs: { title: 'Buffs', body: I('M5 19c.2-8 5.2-13.4 14-14 0 8.8-5.4 13.8-14 14z') + A('M5 19c3-3.2 6-6.2 9.4-9.4M9.6 14.2v-3M12.4 11.6l2.8.2') },
  look: { title: 'Look', body: I('M8.6 4 4 6.6l1.8 4 2.2-1V20h8V9.6l2.2 1 1.8-4L15.4 4c-.6 1.5-1.9 2.4-3.4 2.4S9.2 5.5 8.6 4z') + AF(sparkle(12, 13.6, 2.6)) },
  // #1710: a quoin in a camera's focus marks.
  quoinfocus: { title: 'Quoin Focus', body: IC(12, 12, 5) + I('M12 10v4') + A('M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16') },
  bug: { title: 'Report a problem', body: I('M12 7.6c2.9 0 4.9 2.6 4.9 6s-2 6.6-4.9 6.6-4.9-3.2-4.9-6.6 2-6 4.9-6zM12 7.6v12.6M9.6 7.9a2.4 2.4 0 0 1 4.8 0') + A('M7.1 11.5 4.2 10M7 14.6H3.6M7.4 17.6l-2.8 2M16.9 11.5l2.9-1.5M17 14.6h3.4M16.6 17.6l2.8 2M10.6 5.8 9.2 3.4M13.4 5.8l1.4-2.4') },
});

/** The Modern Menu rows (style.css MENU822): CSS selector inside `.more-list` -> icon URL under public/. */
export const MENU = Object.freeze({
  ':is(#skills-btn, #menu-study-btn)': `${URL_DIR}/study.svg`,
  '#img-btn': `${URL_DIR}/upgrades.svg`,
  ':is(#projects-btn, #menu-featured-btn)': `${URL_DIR}/projects.svg`,
  '#feat-btn': `${URL_DIR}/feat.svg`,
  '#calendar-btn': `${URL_DIR}/calendar.svg`,
  '#encyclopedia-btn': `${URL_DIR}/encyclopedia.svg`,
  '#stuck-btn': `${URL_DIR}/stuck.svg`,
  '#menu-quest-btn': `${URL_DIR}/quests.svg`,
  '#menu-make-btn': `${URL_DIR}/make.svg`,
  '#menu-map-btn': `${URL_DIR}/map.svg`,
  '#menu-mail-btn': `${URL_DIR}/mail.svg`,
  '#menu-imagination-btn': `${URL_DIR}/imagination.svg`,
  '#menu-sound-btn': `${URL_DIR}/sound.svg`,
  '#menu-back-btn': `${URL_DIR}/back.svg`,
  '#menu-camera-btn': `${URL_DIR}/camera.svg`,
  '#player-card-btn': `${URL_DIR}/account.svg`,
  '#achieve-btn': `${URL_DIR}/badges.svg`,
  '#buffs-btn': `${URL_DIR}/buffs.svg`,
  '#avatar-btn': `${URL_DIR}/look.svg`,
  '#home-btn': `${URL_DIR}/home.svg`,
  '#snaps-btn': `${URL_DIR}/snaps.svg`,
  '#quoin-focus-btn': `${URL_DIR}/quoinfocus.svg`,
  '#buddies-btn': `${URL_DIR}/buddies.svg`,
  '#groups-btn': `${URL_DIR}/groups.svg`,
  '#auctions-btn': `${URL_DIR}/auctions.svg`,
  '#trade-request-btn': `${URL_DIR}/trade.svg`,
  '#keys-btn': `${URL_DIR}/keys.svg`,
  '#settings-btn': `${URL_DIR}/settings.svg`,
  '#whats-new-btn': `${URL_DIR}/whatsnew.svg`,
  '#guide-btn': `${URL_DIR}/guide.svg`,
  '#support-btn': `${URL_DIR}/support.svg`,
  '#idea-list-btn': `${URL_DIR}/ideas.svg`,
  '#switch-character-btn': `${URL_DIR}/switch.svg`,
  '#signout-btn': `${URL_DIR}/signout.svg`,
  '#multiplayer-btn': `${URL_DIR}/multiplayer.svg`,
  '#account-btn': `${URL_DIR}/backup.svg`,
  '#phone-page-btn': `${URL_DIR}/phone.svg`,
});

/** The Modern top bar's buttons (style.css ICONSK) -> icon. */
export const TOPBAR = Object.freeze({
  'quest-btn': `${URL_DIR}/quests.svg`,
  'make-btn': `${URL_DIR}/make.svg`,
  'map-btn': `${URL_DIR}/map.svg`,
  'imagination-btn': `${URL_DIR}/img.svg`,
  'mail-btn': `${URL_DIR}/mail.svg`,
  'bug-btn': `${URL_DIR}/bug.svg`,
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
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"><title>${icon.title}</title>${icon.body}</svg>\n`;
  return text.replace(/\d+\.\d{3,}/g, (m) => String(Number(Number(m).toFixed(2))));
}

/** Every file this writes: name -> { src, bytes() }. */
export function plan() {
  const out = {};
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
