#!/usr/bin/env node
/**
 * #1045 (R59e) six-street walk memory: Oktyabrya at night, then six street trips through its
 * neighbours, one every few seconds (a player running through), at 1579x912 and device scale 1.6.
 * After each street it records what the game holds (decoded pictures and GPU textures, from
 * groddleQA.renderStats) and what the browser's page weighs (Chrome: renderer + GPU process resident
 * memory; Firefox: its biggest content process). The summary gives each one's growth from the first
 * street to the last. Before #1045 a computer kept every street's decoded art until it had been off
 * the GPU for 30 s and Pixi kept each street's sheets on the GPU for 20 s, so the walk held all six
 * streets at once.
 *
 *   node tools/qa/walk-memory.mjs [--engine=chromium|firefox] [--dwell=5] [--query=imgpipe=0]
 *     [--budget-held=<MB>] [--budget-process=<MB>] [--out=file.json]
 *
 * --budget-held fails (exit 1) when the decoded pictures plus GPU textures, averaged from the third
 * street on (heldWalkMB), are more than <MB> above the first street's; --budget-process fails when the
 * browser's page memory after the walk is more than <MB> above the first street's.
 * Takes the one-browser lock (about 45 s with Chrome).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openBrowser } from './browser.mjs';

/** Oktyabrya, then the six streets the #1045 measurement walked (its signposts, first unvisited). */
export const WALK_ROUTE = Object.freeze(['GIF101NCNU112O2', 'GLI3272LOTD1B1F', 'GLIF37ASJFE1AVQ', 'GCR13CE52PK1L81', 'GLIF6R3R9GE1GQB', 'GLI23UJNDHD1A4V', 'GCR14HPKPBK1U25']);

/** Resident MB of this process's browser children: Chrome renderer + GPU, or Firefox's largest content process. */
function pageMemoryMB(engine) {
  try {
    const rows = execFileSync('ps', ['-ax', '-o', 'pid=,ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n');
    const procs = rows.map((r) => r.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map((m) => ({ pid: +m[1], ppid: +m[2], rss: +m[3], cmd: m[4] }));
    const mine = new Set([process.pid]);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of procs) if (!mine.has(p.pid) && mine.has(p.ppid)) { mine.add(p.pid); grew = true; }
    }
    const own = procs.filter((p) => mine.has(p.pid));
    if (engine === 'firefox') {
      const tab = own.filter((p) => /-contentproc/.test(p.cmd) && /\btab\b/.test(p.cmd)).sort((a, b) => b.rss - a.rss)[0];
      if (!tab) return null;
      const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${tab.pid}/status`, 'utf8'));
      return m ? Math.round(Number(m[1]) / 1024) : null;
    }
    return Math.round(own.filter((p) => /--type=(renderer|gpu-process)/.test(p.cmd)).reduce((a, p) => a + p.rss, 0) / 1024);
  } catch {
    return null;
  }
}

/**
 * PURE: the walk's summary from its rows: first, last and peak of each figure, and the growth. heldWalkMB
 * is the mean of what the game holds from the third street on (where the keep, the street in front and
 * the one before, applies) and heldWalkGrowthMB its rise over the first street's. One street's figure
 * swings by about 250 MB from run to run of the same build (pictures and bakes freed a frame or a
 * collection earlier or later); the mean of five swings about a third as much.
 */
export function walkSummary(rows) {
  const first = rows[0] || {};
  const last = rows.at(-1) || {};
  const held = (r) => +((r.decodedMB || 0) + (r.gpuTextureMB || 0)).toFixed(1);
  const peak = (k) => Math.max(0, ...rows.map((r) => (typeof k === 'function' ? k(r) : r[k]) || 0));
  const walk = rows.length > 2 ? rows.slice(2) : rows;
  const walkMean = walk.length ? walk.reduce((a, r) => a + held(r), 0) / walk.length : 0;
  return {
    streets: rows.length,
    heldFirstMB: held(first),
    heldLastMB: held(last),
    heldGrowthMB: +(held(last) - held(first)).toFixed(1),
    heldWalkMB: +walkMean.toFixed(1),
    heldWalkGrowthMB: +(walkMean - held(first)).toFixed(1),
    heldPeakMB: +peak(held).toFixed(1),
    gpuPeakMB: +peak('gpuTextureMB').toFixed(1),
    processFirstMB: first.processMB ?? null,
    processLastMB: last.processMB ?? null,
    processGrowthMB: first.processMB != null && last.processMB != null ? last.processMB - first.processMB : null,
    processPeakMB: peak('processMB') || null,
  };
}

/** Walk WALK_ROUTE (or `route`) and sample after each street. Resolves { rows, summary }. */
export async function measureWalkMemory({ port, base = null, engine = 'chromium', route = WALK_ROUTE, dwellMs = 5000, query = '', label = 'walk-memory' } = {}) {
  const url = `${base || `http://127.0.0.1:${port}/`}?autostart=1&questoffer=off&fresh=1&resetgame=1&memqa=1&timedemo=night&streetdemo=${route[0]}${query ? `&${query}` : ''}`;
  const { browser, close } = await openBrowser({ engine, label, waitMs: 60 * 60_000, ...(engine === 'chromium' ? { extra: ['--enable-precise-memory-info'] } : {}) });
  const rows = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1579, height: 912 }, deviceScaleFactor: 1.6 });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.groddleQA?.travel && !document.body.classList.contains('is-booting'), null, { timeout: 45_000 });
    for (let i = 0; i < route.length; i += 1) {
      if (i > 0) await page.evaluate((t) => window.groddleQA.travel(t), route[i]);
      await page.waitForTimeout(dwellMs);
      const m = await page.evaluate(() => {
        const r = window.groddleQA.renderStats();
        const s = window.groddleQA.snapshot();
        return { street: s?.street?.label || '', gpuTextureMB: r.gpuTextureMB, decodedMB: +((r.images?.mpx || 0) * 4).toFixed(1), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
      });
      rows.push({ step: i, tsid: route[i], ...m, processMB: pageMemoryMB(engine) });
    }
    await ctx.close();
  } finally {
    await close();
  }
  return { engine, rows, summary: walkSummary(rows) };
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
    const res = await measureWalkMemory({ port, base, engine: arg('engine', 'chromium'), dwellMs: Number(arg('dwell', 5)) * 1000, query: arg('query', '') });
    for (const r of res.rows) console.log(JSON.stringify(r));
    const over = [];
    const budgetHeld = Number(arg('budget-held', NaN));
    const budgetProcess = Number(arg('budget-process', NaN));
    if (Number.isFinite(budgetHeld) && res.summary.heldWalkGrowthMB > budgetHeld) over.push(`held over the walk +${res.summary.heldWalkGrowthMB} MB > ${budgetHeld}`);
    if (Number.isFinite(budgetProcess) && res.summary.processGrowthMB > budgetProcess) over.push(`page +${res.summary.processGrowthMB} MB > ${budgetProcess}`);
    if (Number.isFinite(budgetHeld) || Number.isFinite(budgetProcess)) res.summary.budget = over.length ? `over: ${over.join('; ')}` : 'within';
    console.log(JSON.stringify({ summary: true, engine: res.engine, ...res.summary }));
    const out = arg('out', null);
    if (out) writeFileSync(out, JSON.stringify(res, null, 1));
    if (over.length) process.exitCode = 1;
  } finally {
    await server?.stop();
  }
}
