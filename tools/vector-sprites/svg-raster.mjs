#!/usr/bin/env node
/**
 * Rasterise FFDec SVG exports in Chromium (Playwright), for SWFs whose art
 * uses multiply / overlay / hard-light blend modes. FFDec's PNG renderer
 * blends those against transparent black (dark halos on bubbles and beans);
 * its SVG export keeps them as CSS mix-blend-mode, which Chromium composites
 * the way Flash did (over a transparent backdrop the source shows as is).
 *
 * rasteriseSvgs([{ svg, png }]) writes each SVG at its own width/height.
 * Usage: node tools/vector-sprites/svg-raster.mjs <in.svg> <out.png> [...]
 *
 * Seams (issue #3): Skia anti-aliases each path on its own, so where two shapes meet the backdrop
 * shows through in a hairline of partial alpha, as with FFDec's plain PNG renderer. Each SVG is
 * drawn at SVG_SUPERSAMPLE times its size (tools/ffdec.json svgSupersample, at most 16384 px a
 * side) and box-averaged back (ImageMagick, alpha-weighted), which thins those seams to a trace.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SVG_SUPERSAMPLE } from '../ffdec.mjs';

/** PURE: the factor a w x h SVG is drawn at: k, lowered so no side passes Chromium's 16384 px canvas. */
export function supersampleFor(w, h, k = SVG_SUPERSAMPLE, max = 16384) {
  return Math.max(1, Math.min(k, Math.floor(max / Math.max(1, w, h))));
}

export async function rasteriseSvgs(jobs, { supersample = SVG_SUPERSAMPLE } = {}) {
  if (!jobs.length) return;
  const { chromium } = await import('playwright');
  const args = ['--force-color-profile=srgb'];
  // Playwright's own Chromium, else the installed Chrome (a machine with only Chrome, as tools/qa/browser.mjs uses).
  const browser = await chromium.launch({ args }).catch(() => chromium.launch({ channel: 'chrome', args }));
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><body></body>');
    for (const { svg, png } of jobs) {
      const text = readFileSync(svg, 'utf8');
      const { dataUrl, w, h, k } = await page.evaluate(async ([src, want]) => {
        const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
        try {
          const img = new Image();
          img.src = url;
          await img.decode();
          const w = Math.max(1, img.naturalWidth);
          const h = Math.max(1, img.naturalHeight);
          const k = Math.max(1, Math.min(want, Math.floor(16384 / Math.max(w, h))));
          const canvas = document.createElement('canvas');
          canvas.width = w * k;
          canvas.height = h * k;
          canvas.getContext('2d').drawImage(img, 0, 0, w * k, h * k);
          return { dataUrl: canvas.toDataURL('image/png'), w, h, k };
        } finally {
          URL.revokeObjectURL(url);
        }
      }, [text, supersample]);
      writeFileSync(png, Buffer.from(dataUrl.split(',')[1], 'base64'));
      if (k > 1) execFileSync('magick', [png, '-filter', 'Box', '-resize', `${w}x${h}!`, png]);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const jobs = [];
  for (let i = 0; i + 1 < a.length; i += 2) jobs.push({ svg: a[i], png: a[i + 1] });
  await rasteriseSvgs(jobs);
}
