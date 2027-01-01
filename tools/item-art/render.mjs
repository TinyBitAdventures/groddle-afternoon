// Render reimagined item icons (tools/item-art/*.svg) to the pack icon
// folder. Only for items with no surviving CC0 art. (3x pack icons are the
// generated js/icon-hires.js list, so these ship at 1x.)
//   node tools/item-art/render.mjs batterfly_bar
// --page writes only its page art (9 times the 1x, as tools/page-art/render.py makes the others'), for the places
// that draw an item large; then node tools/page-art/game-list.mjs.
import { openBrowser } from '../qa/browser.mjs';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replacePngWithWebp } from '../webp-lossless.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = process.argv.includes('--page');
const icons = join(here, PAGE ? '../../public/assets/page-art/sprites/icons' : '../../public/assets/sprites/icons');
const { browser, close } = await openBrowser({ label: 'item art' });
const page = await browser.newPage();
for (const id of process.argv.slice(2).filter((a) => a !== '--page')) {
  const svg = await readFile(join(here, `${id}.svg`), 'utf8');
  const [, , , w, h] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(svg).map(Number);
  for (const [scale, suffix] of PAGE ? [[9, '@9x']] : [[1, '']]) {
    await page.setViewportSize({ width: w * scale, height: h * scale });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${w * scale}px;height:${h * scale}px}</style>${svg}`);
    const png = join(icons, `${id}${suffix}.png`);
    await page.locator('svg').screenshot({ path: png, omitBackground: true });
    replacePngWithWebp(png); // pack icons ship as lossless WebP
  }
  console.log(id);
}
await close();
