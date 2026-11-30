#!/usr/bin/env node
/**
 * The loading card's Qurazy Quoin ("Find the Qurazy Quoin:", js/screen-fx.js) as a vector.
 *
 * It was a 31 x 33 bitmap, blurry when the card scales it up (Austin 2026-11-30: "This icon on the loading
 * screen looks blurry. In-game it looks fine."). The game's quoins are already a hand trace of Tiny Speck's
 * 1x sheet (CC0, svg/qurazy.svg, see build.mjs); this writes that same Qurazy body, at rest (frame 0 of its
 * sheet row: identity matrix, the SVG's own spot colours), with its viewBox cut to the cloud and its glow,
 * to public/assets/sprites/loading/qurazy_quoin.svg.
 *
 * Usage: node tools/quoin-art/loading.mjs [--check]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, readSvg } from './compose.mjs';

export const LOADING_URL = 'assets/sprites/loading/qurazy_quoin.svg';
const OUT = join(HERE, '../../public', LOADING_URL);
/** The cloud spans x 2.3-37.6, y 3.9-38 in the 40 x 45 cell; a little more for its glow. */
export const LOADING_BOX = '1.3 2.9 37.4 36.2';

/** PURE: the loading card's Qurazy SVG text. */
export function loadingSvg(text = readSvg('qurazy')) {
  const [, , w, h] = LOADING_BOX.split(' ');
  const body = text.replace(/<!--[\s\S]*?-->\s*/g, '').replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${LOADING_BOX}">\n`
    + '  <!-- The Qurazy Quoin at rest, from tools/quoin-art/svg/qurazy.svg (a hand trace of Tiny Speck\'s CC0 1x quoin sheet); written by tools/quoin-art/loading.mjs. -->\n'
    + `  ${body}\n</svg>\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const want = loadingSvg();
  if (process.argv.includes('--check')) {
    const ok = existsSync(OUT) && readFileSync(OUT, 'utf8') === want;
    console.log(ok ? `${LOADING_URL} is current` : `${LOADING_URL} is stale (run node tools/quoin-art/loading.mjs)`);
    process.exit(ok ? 0 : 1);
  }
  writeFileSync(OUT, want);
  console.log(`wrote ${LOADING_URL}`);
}
