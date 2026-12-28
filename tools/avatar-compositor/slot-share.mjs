#!/usr/bin/env node
/**
 * How much of a wardrobe article each of its colour slots is, as you see it standing (#1954, 2026-12-28: the Bellbottoms'
 * chips showed the belt, the Lace-up shoes' a layer the shoe hides). GSJS names an article's colours (color_1, color_2 ...)
 * but not what they paint, so the art is asked: the game's own compositor (js/avatar-compositor.js) draws each article on a
 * bare body, side view (frame 801, as the wardrobe's tiles), and one slot at a time goes from white to black with the rest
 * grey. What changes is that slot, whatever lies over it or shades it. A colourway that hides a slot (alpha 0) is measured
 * without it, and a slot's share is the mean over the colourways that show it, in percent of what they show.
 *
 *   node tools/avatar-compositor/slot-share.mjs           # measures, writes slot-share.json and the catalog's `seen`
 *   node tools/avatar-compositor/slot-share.mjs --check   # the catalog carries slot-share.json, and it covers every article
 *
 * build.mjs data writes the same `seen` from slot-share.json; run this after an article's art or colours change.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('./', import.meta.url));
const ROOT = resolve(HERE, '../..');
const FILE = join(HERE, 'slot-share.json');
const CATALOG = join(ROOT, 'public/assets/avatar/catalog.json');

/** The colour slots an article's colourways name, in order. */
export const slotsOf = (item) => [...new Set((item.variants || []).flatMap((v) => Object.keys(v.colors || {})))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
/** Articles with a choice of colourway and more than one slot to choose from. */
export const measured = (catalog) => Object.entries(catalog.types).flatMap(([type, items]) => items.filter((i) => (i.variants?.length || 0) > 1 && slotsOf(i).length > 1).map((item) => ({ type, item })));

/** Writes `seen` (percent a slot, in slotsOf's order) on the catalog's articles. */
export function addSeen(catalog, shares = JSON.parse(readFileSync(FILE, 'utf8')).seen) {
  for (const { type, item } of measured(catalog)) {
    const s = shares[`${type}/${item.name}`];
    if (s) item.seen = s;
  }
  return catalog;
}

async function measure() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const server = spawn('node', [join(ROOT, 'tools/qa/serve.mjs'), join(ROOT, 'public'), String(port)], { stdio: 'ignore' });
  const { openBrowser } = await import('../qa/browser.mjs');
  const { browser, close } = await openBrowser({ label: 'wardrobe slot shares' });
  try {
    const page = await browser.newPage();
    for (let i = 0; ; i++) { try { await page.goto(`http://127.0.0.1:${port}/assets/avatar/README.md`); break; } catch (e) { if (i > 40) throw e; await new Promise((r) => { setTimeout(r, 250); }); } }
    return await page.evaluate(async () => {
      const { loadCatalog, prepareLook, paintPreview } = await import('/js/avatar-compositor.js');
      const { colorMatrixFor } = await import('/js/avatar-rig.js');
      const catalog = await loadCatalog('/assets/avatar/');
      const order = (item) => [...new Set((item.variants || []).flatMap((v) => Object.keys(v.colors || {})))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      const flat = (hex, alpha) => ({ tintColor: hex, brightness: 0, saturation: 0, contrast: 0, tintAmount: 100, alpha });
      const canvas = document.createElement('canvas');
      canvas.width = 240; canvas.height = 320;
      const skin = { color_1: { tintColor: 'c8a080', brightness: 0, saturation: 0, contrast: 0, tintAmount: 100, alpha: 100 } };
      const out = {};
      for (const [type, items] of Object.entries(catalog.types)) {
        for (const item of items) {
          const slots = order(item);
          if ((item.variants?.length || 0) < 2 || slots.length < 2) continue;
          const seen = Object.fromEntries(slots.map((k) => [k, 0]));
          const shown = Object.fromEntries(slots.map((k) => [k, 0]));
          const known = new Map();
          const entry = { name: item.name, parts: item.parts, colors: {} };
          const prep = await prepareLook({ outfit: { [type]: entry }, colors: { skin, hair: {} }, face: {} }, '/assets/avatar/');
          const paint = (colors) => {
            prep.look.matrices.articles.set(item.name, Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, colorMatrixFor(v)])));
            paintPreview(prep, canvas, 801);
            return canvas.getContext('2d').getImageData(0, 0, 240, 320).data;
          };
          for (const v of item.variants) {
            const alpha = Object.fromEntries(slots.map((k) => [k, v.colors?.[k] ? Number(v.colors[k].alpha ?? 100) : 100]));
            const sign = JSON.stringify(alpha);
            if (!known.has(sign)) {
              const amount = {};
              for (const k of slots) {
                if (alpha[k] <= 5) { amount[k] = 0; continue; }
                const others = Object.fromEntries(slots.map((s) => [s, flat('808080', alpha[s])]));
                const light = paint({ ...others, [k]: flat('ffffff', alpha[k]) });
                const dark = paint({ ...others, [k]: flat('000000', alpha[k]) });
                let sum = 0;
                for (let i = 0; i < light.length; i += 4) sum += Math.abs(light[i + 1] - dark[i + 1]) * (Math.max(light[i + 3], dark[i + 3]) / 255);
                amount[k] = sum / 255;
              }
              known.set(sign, amount);
            }
            const amount = known.get(sign);
            const all = Object.values(amount).reduce((a, b) => a + b, 0);
            if (all > 0) for (const k of slots) if (alpha[k] > 5) { seen[k] += (amount[k] / all) * 100; shown[k] += 1; }
          }
          out[`${type}/${item.name}`] = slots.map((k) => Math.round(seen[k] / Math.max(1, shown[k])));
        }
      }
      return out;
    });
  } finally { await close(); server.kill(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'));
  if (process.argv.includes('--check')) {
    const { seen } = JSON.parse(readFileSync(FILE, 'utf8'));
    const bad = measured(catalog).filter(({ type, item }) => JSON.stringify(item.seen) !== JSON.stringify(seen[`${type}/${item.name}`]) || item.seen?.length !== slotsOf(item).length).map(({ type, item }) => `${type}/${item.name}`);
    if (bad.length) { console.error(`stale (run node tools/avatar-compositor/slot-share.mjs): ${bad.slice(0, 8).join(', ')}${bad.length > 8 ? ` and ${bad.length - 8} more` : ''}`); process.exit(1); }
    console.log(`${measured(catalog).length} articles carry what each colour slot covers`);
  } else {
    const seen = await measure();
    writeFileSync(FILE, `{\n "about": "Percent of each article its colour slots cover, standing, side view (slot-share.mjs): color_1, color_2 ... in order.",\n "seen": {\n${Object.entries(seen).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n }\n}\n`);
    writeFileSync(CATALOG, `${JSON.stringify(addSeen(catalog, seen))}\n`);
    console.log(`${Object.keys(seen).length} articles measured`);
  }
}
