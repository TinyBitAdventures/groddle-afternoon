#!/usr/bin/env node
/**
 * The Modern Menu's icons (report #822, Austin 2026-11-29: "I like the redesign"; the layout and the icon
 * map are the approved mock's), written into public/assets/ui/menu/:
 *
 *   copy   Tiny Speck's CC0 client UI bitmaps (glitch-client, TSEngineAssets/src/assets/graphics), as
 *          the lossless WebP the game ships (tools/webp-lossless.mjs: the same pixels, alpha included).
 *          Only the ones the game does not ship yet: the rest are already in public/ from the same
 *          sources (REUSED below) and the Menu points at those files.
 *   crop   three imagination card pictures the game already ships (public/assets/imagination/cards,
 *          FFDec exports of the client's cards): the same SVG with its viewBox cut to the picture, so
 *          it fills a 20 px icon instead of sitting small in a 230 x 310 card.
 *   ours   line icons drawn for the Menu where no Tiny Speck picture reads at 20 to 24 px (the mock's
 *          OURS set): a 24 px grid, the 2012 client's UI teal, the top bar's 1.8 stroke. Projects is
 *          the sign with a cog (Austin's one fix to the mock: not the sign_stake art).
 *
 * Usage: node tools/menu-icons/build.mjs           write the files
 *        node tools/menu-icons/build.mjs --check   exit 1 when a file is missing or differs (the copies
 *                                                  are compared only when glitch-client is beside the game)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pngBufferToWebp } from '../webp-lossless.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const SPIKE = join(here, '../..');
export const GRAPHICS = join(SPIKE, '..', 'glitch-client/TSEngineAssets/src/assets/graphics');
export const OUT_DIR = join(SPIKE, 'public/assets/ui/menu');
export const URL_DIR = 'assets/ui/menu';
const CARDS = join(SPIKE, 'public/assets/imagination/cards');

/** Client bitmaps copied as lossless WebP: output name -> source file in graphics/. */
export const COPY = Object.freeze({
  imagination: 'img_icon.png',
  home: 'visit_home.png',
  auctions: 'info_auction.png',
  trade: 'trade_icon_small.png',
  keys: 'street_house_keys.png',
  whatsnew: 'furniture_new_badge_small.png',
  support: 'tend_pet.png',
});

/** Pictures the game already ships from the mock's named sources (pointed at, never copied twice). */
export const REUSED = Object.freeze({
  feat: 'assets/sprites/feat_badge_small.webp', // client feat_badge_small (G-Feat)
  encyclopedia: 'assets/classic/skill_book_small.webp', // client skill_book_small (tools/classic-art)
  stuck: 'assets/classic/help_icon.webp', // client help_icon (tools/classic-art)
  map: 'assets/classic/map_icon.webp', // client map_icon (tools/classic-art)
  sound: 'assets/classic/audio_sfx.webp', // client audio_sfx (tools/classic-art)
  quests: 'assets/ui/quest-book.webp', // client quest_book
  buffs: 'assets/sprites/icons/spinach@3x.webp', // the Spinach item icon
  snaps: 'assets/sprites/icons/camera@3x.webp', // the Camera item icon
});

/** Imagination card pictures cut to their drawing: output name -> [card file, square viewBox]. */
export const CROP = Object.freeze({
  study: ['art_brain.svg', '41 60.5 149 149'],
  badges: ['art_achievement.svg', '49.75 70.25 136 136'],
  look: ['art_avatar_walking.svg', '47 67.5 142 142'],
});

/** The 2012 client's UI teal (its icons are teal on cream). */
export const TEAL = '#0b5f78';

/** Our line icons, 24 px grid (the mock's SVG table). */
export const OURS = Object.freeze({
  projects: '<path d="M8 21V9.5"/><rect x="3.5" y="4" width="12" height="6.5" rx="1.2"/><path d="M6 6.4h7M6 8.3h4.5"/><circle cx="17.5" cy="16.5" r="2.1"/><path d="M17.5 12.6v1.4M17.5 19v1.4M13.6 16.5H15M20 16.5h1.4M14.7 13.7l1 1M19.3 18.3l1 1M14.7 19.3l1-1M19.3 14.7l1-1"/>',
  upgrades: `<rect x="5" y="3" width="14" height="18" rx="2.5"/><circle cx="12" cy="12" r="4.2" fill="${TEAL}" stroke="none"/><path d="M12 9.8v4.4M9.8 12h4.4" stroke="#fff" stroke-width="1.7"/>`,
  buddies: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="8.5" r="2.5"/><path d="M16 13.8c2.4 0 4.2 1.3 4.8 4"/>',
  groups: '<circle cx="12" cy="7.5" r="2.6"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="18.5" cy="10" r="2.2"/><path d="M7.5 19.5c.4-3 2.2-4.8 4.5-4.8s4.1 1.8 4.5 4.8M2.5 18c.3-2 1.4-3.3 3-3.5M21.5 18c-.3-2-1.4-3.3-3-3.5"/>',
  make: '<path d="M14 4.5 20 10.5 17 13.5 11 7.5z"/><path d="M12.4 9 4.6 16.8a1.8 1.8 0 0 0 2.6 2.6L15 11.6"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.4"/><path d="m3.8 6.8 8.2 6.4 8.2-6.4"/>',
  camera: '<path d="M4 8.5V5h3.5M16.5 5H20v3.5M20 15.5V19h-3.5M7.5 19H4v-3.5"/><circle cx="12" cy="12" r="3.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/><circle cx="12" cy="12" r="6.2"/>',
  account: '<circle cx="12" cy="8.8" r="3.6"/><path d="M5 20c1-3.6 3.8-5.6 7-5.6s6 2 7 5.6"/>',
  switch: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.3c.6-1.6 1.8-2.5 3.2-2.5s2.6.9 3.2 2.5M14.5 10h4M14.5 13.5h3"/>',
  signout: '<path d="M13 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H13"/><path d="M10 12h10M17 9l3 3-3 3"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.3h2"/>',
  multiplayer: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5z"/>',
  backup: '<path d="M7.2 18.5h9.6a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.8 9.6a4.4 4.4 0 0 0 .4 8.9z"/><path d="M12 16v-5M9.8 13.2 12 11l2.2 2.2"/>',
});

/** PURE: one of our icons as its file's text. */
export function oursSvg(name) {
  const body = OURS[name];
  if (!body) throw new Error(`no icon ${name}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${TEAL}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;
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

/** Every file this writes: name -> { file, bytes() } (bytes() is null when its source is not here). */
export function plan() {
  const out = {};
  for (const [name, src] of Object.entries(COPY)) {
    const from = join(GRAPHICS, src);
    out[`${name}.webp`] = { src: `graphics/${src}`, bytes: () => (existsSync(from) ? pngBufferToWebp(readFileSync(from)) : null) };
  }
  for (const [name, [card, box]] of Object.entries(CROP)) {
    out[`${name}.svg`] = { src: `assets/imagination/cards/${card}`, bytes: () => Buffer.from(cropSvg(readFileSync(join(CARDS, card), 'utf8'), box)) };
  }
  for (const name of Object.keys(OURS)) out[`${name}.svg`] = { src: 'ours', bytes: () => Buffer.from(oursSvg(name)) };
  return out;
}

export function check() {
  const problems = [];
  for (const [file, e] of Object.entries(plan())) {
    const p = join(OUT_DIR, file);
    if (!existsSync(p)) { problems.push(`${URL_DIR}/${file} is missing`); continue; }
    const want = e.bytes();
    if (want && !readFileSync(p).equals(want)) problems.push(`${URL_DIR}/${file} differs from ${e.src} (run node tools/menu-icons/build.mjs)`);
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
    const bytes = e.bytes();
    if (!bytes) throw new Error(`${e.src} is not here (glitch-client beside the game)`);
    writeFileSync(join(OUT_DIR, file), bytes);
    n++;
  }
  console.log(`menu icons: ${n} files in ${URL_DIR}`);
}
