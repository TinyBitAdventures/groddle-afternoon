/**
 * The houses the site's Homes page draws (lane homethumbs1203, Austin 2026-12-03: "fix the house
 * thumbnails on the website to match their real thumbnails, like shown in my places popup"):
 * groddle-afternoon-site data/home-house.json, read by src/HouseArt.php, written from this repo's
 * js/home-house.js so the page and the game can't disagree. Per house style: its name, `foot` and
 * `layers` (js/home-house-art.js HOUSE_ART, each piece [file, originX, originY, w, h, 3x]: 3x is 1
 * when its sharp <name>@3x.webp twin ships beside it) and `parts` (each part's key, how many
 * choices and its start choice, defaultHouseConfig); `from` the old home styles' houses
 * (HOUSE_FROM_HOME_STYLE), `dir` where the pieces are (HOUSE_ART_DIR) and `facingRight` a house's
 * default facing. HouseArt::picture lays a house out as housePicture does (tests/homes-map-page.test.js
 * compares the two for every style and choice).
 *
 *   node tools/house-art/site-data.mjs           writes the site repo's data/home-house.json
 *   node tools/house-art/site-data.mjs --check   exits 1 when it is stale
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireSite, sitePath, GAME_DIR } from '../repos.mjs';

export const OUT = sitePath('data', 'home-house.json');

export async function homeHouseJson() {
  const { HOUSE_ART, HOUSE_ART_DIR, HOUSE_FACING_RIGHT, HOUSE_FROM_HOME_STYLE, HOUSE_STYLE_IDS, HOUSE_STYLES, defaultHouseConfig } = await import('../../public/js/home-house.js?v=0f84c694');
  const has3x = (file) => (existsSync(join(GAME_DIR, 'public', HOUSE_ART_DIR, file.replace(/\.webp$/, '@3x.webp'))) ? 1 : 0);
  const piece = (p) => (p ? [p[0], p[1], p[2], p[3], p[4], has3x(p[0])] : null);
  const styles = HOUSE_STYLE_IDS.map((id) => {
    const a = HOUSE_ART[id];
    const start = defaultHouseConfig(id);
    const style = {
      name: HOUSE_STYLES[id].name,
      foot: a.foot,
      parts: a.parts.map((p) => [p.key, p.choices.length, start[p.key]]),
      layers: a.layers.map((l) => (l.band ? { band: l.band, art: piece(l.art) } : { part: l.part, m: l.m, art: l.art.map(piece) })),
    };
    return `${JSON.stringify(id)}:${JSON.stringify(style)}`;
  });
  const doc = 'Written by groddle-afternoon game tools/house-art/site-data.mjs from js/home-house.js: per house style its name, foot, parts [key, choices, start choice] and layers (a part\'s container with m [scaleX, scaleY, x, y] and a piece per choice, or a band of the house\'s own art), each piece [file, originX, originY, w, h, 3x]; from: the old home styles\' houses; dir: where the pieces are in the built game. src/HouseArt.php lays a house out as housePicture does.';
  return `{"_doc":${JSON.stringify(doc)},"dir":${JSON.stringify(HOUSE_ART_DIR)},"facingRight":${HOUSE_FACING_RIGHT === true},"from":${JSON.stringify(HOUSE_FROM_HOME_STYLE)},"styles":{\n${styles.join(',\n')}}}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  requireSite();
  const text = await homeHouseJson();
  if (process.argv.includes('--check')) {
    let have = '';
    try { have = readFileSync(OUT, 'utf8'); } catch { /* missing */ }
    if (have !== text) {
      console.error(`${OUT} is stale: run node tools/house-art/site-data.mjs`);
      process.exit(1);
    }
    process.exit(0);
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`home houses: ${text.split('\n').length - 2} styles -> ${OUT}`);
}
