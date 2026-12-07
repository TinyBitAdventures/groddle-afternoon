#!/usr/bin/env node
/**
 * Idle allocation (#1045, R59): how much throwaway memory the game makes while you stand still, and
 * where. Opens a solo game on a street, waits for it to settle, then samples for `--sec` seconds with
 * CDP's sampling heap profiler (objects already collected included, so it counts everything made, not
 * what is left) and reads the JS heap every 250 ms to count the garbage collections (a drop of more
 * than 1 MB between reads). Prints MB/s, the heap's low and high, GCs and how far apart, and the
 * allocating sites (builtins such as Object.keys charged to the game function that called them).
 *
 *   node tools/qa/idle-alloc.mjs [--port=8940 | --base=http://127.0.0.1:8940/] [--sec=20] [--top=25]
 *     [--query=streetdemo=GIF101NCNU112O2&timedemo=night] [--out=file.json]
 *
 * Good runs (2026-12-06, Chrome on the Framework): Oktyabrya at night (the default query); the
 * starter street with a shower (--query='timedemo=night&meteordemo=shower'); a home street
 * (--query=homedemo=home). Without --port/--base it serves public/ itself. Holds the browser lock
 * (openBrowser) for about 15 s plus --sec; keep --sec at 35 or under. tests/idle-alloc-budget.test.js
 * runs it with a budget.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openBrowser } from './browser.mjs';

/**
 * Stands still on the street the query names and measures. Returns { MBps, totalMB, seconds, heapMin,
 * heapMax, gcs, gcEverySec, top: [{ site, MB }] }.
 */
export async function measureIdleAlloc({ port, base = null, query = 'streetdemo=GIF101NCNU112O2&timedemo=night', seconds = 20, settleMs = 4000, label = 'idle-alloc' } = {}) {
  const url = `${base || `http://127.0.0.1:${port}/`}?autostart=1&questoffer=off&fresh=1&resetgame=1&memqa=1&${query}`;
  const { browser, close } = await openBrowser({ extra: ['--enable-precise-memory-info'], label, waitMs: 30 * 60_000 });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1579, height: 912 }, deviceScaleFactor: 1.6 });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.groddleQA?.renderStats && !document.body.classList.contains('is-booting'), null, { timeout: 45_000 });
    await page.waitForTimeout(settleMs);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const heap = [];
    const t0 = Date.now();
    while (Date.now() - t0 < seconds * 1000) {
      const used = (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value / 1048576;
      heap.push([(Date.now() - t0) / 1000, used]);
      await page.waitForTimeout(250);
    }
    const dur = (Date.now() - t0) / 1000;
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    await ctx.close();
    return summarize(profile, heap, dur);
  } finally {
    await close();
  }
}

/** The profile and heap reads as figures: builtins (no url) charged to their caller. */
export function summarize(profile, heap, dur) {
  let total = 0;
  const by = new Map();
  const walk = (node, caller) => {
    const f = node.callFrame;
    const name = `${f.functionName || '(anon)'} ${String(f.url).split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
    total += node.selfSize;
    const site = f.url ? name : caller || name;
    if (node.selfSize) by.set(site, (by.get(site) || 0) + node.selfSize);
    for (const c of node.children) walk(c, f.url ? name : caller);
  };
  walk(profile.head, null);
  const drops = [];
  for (let i = 1; i < heap.length; i++) if (heap[i][1] < heap[i - 1][1] - 1) drops.push(heap[i][0]);
  const gaps = drops.slice(1).map((t, i) => t - drops[i]);
  const mb = (b) => +(b / 1048576).toFixed(2);
  return {
    seconds: +dur.toFixed(1),
    totalMB: mb(total),
    MBps: +(total / 1048576 / dur).toFixed(2),
    heapMin: +Math.min(...heap.map((x) => x[1])).toFixed(1),
    heapMax: +Math.max(...heap.map((x) => x[1])).toFixed(1),
    gcs: drops.length,
    gcEverySec: gaps.length ? +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : null,
    top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([site, b]) => ({ site, MB: mb(b) })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  let server = null;
  let port = Number(arg('port', 0)) || 0;
  const base = arg('base', null);
  if (!port && !base) {
    const { startServer } = await import('./serve.mjs');
    server = await startServer({ root: join(import.meta.dirname, '..', '..', 'public') });
    port = server.address().port;
  }
  try {
    const res = await measureIdleAlloc({ port, base, query: arg('query', undefined), seconds: Number(arg('sec', 20)) });
    const out = arg('out', null);
    if (out) writeFileSync(out, JSON.stringify(res, null, 1));
    const { top, ...head } = res;
    console.log(JSON.stringify(head));
    for (const t of top.slice(0, Number(arg('top', 25)))) console.log(String(t.MB).padStart(7), t.site);
  } finally {
    await server?.stop();
  }
}
