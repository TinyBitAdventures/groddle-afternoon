/**
 * The faces of the Guide's pretend players (js/guide-pretend-world.js `cast`, and you): public/guide/pics/pretend/<id>.webp,
 * the picture the site would serve at /players/<id>/tile, drawn by the game itself. Run it after changing a look.
 *
 *   node tools/guide/pretend-faces.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '../qa/browser.mjs';
import { startServer } from '../qa/serve.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const out = join(pub, 'guide', 'pics', 'pretend');
const tmp = mkdtempSync(join(tmpdir(), 'pretend-faces-'));
mkdirSync(out, { recursive: true });
const server = await startServer({ root: pub });
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = await openBrowser({ label: 'pretend faces', waitMs: 60 * 60_000 });
try {
  const page = await chrome.browser.newPage();
  await page.goto(`${base}play/?guide=1&pretend=1`);
  await page.waitForFunction(() => document.querySelector('#overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting'), null, { timeout: 90_000 });
  const tiles = await page.evaluate(async (b) => {
    const { drawAvatar } = await import(`${b}js/features/profiles-feature.js?fresh=pretend-faces`);
    const { me, cast } = window.groddlePretendWorld;
    const all = [];
    for (const p of [{ ...me, look: { vector: {} } }, ...cast]) all.push([p.id, (await drawAvatar(p.look)).tile]);
    return all;
  }, base);
  for (const [id, png] of tiles) {
    const file = join(tmp, `${id}.png`);
    writeFileSync(file, Buffer.from(png, 'base64'));
    execFileSync('cwebp', ['-quiet', '-q', '86', file, '-o', join(out, `${id}.webp`)]);
  }
  console.log(`${tiles.length} faces in public/guide/pics/pretend/`);
} finally {
  await chrome.close();
  await server.stop();
  rmSync(tmp, { recursive: true, force: true });
}
