#!/usr/bin/env node
/**
 * Street memory walk (ticket 21: Safari reloaded the page "because it was using significant memory"
 * in Naraka or just after). Walks a list of streets through the real street trip (?memqa=1,
 * game.js groddleQA.travel), stays on each a while, and records after each one:
 *   - the GPU textures Pixi holds (renderStats: count and MB),
 *   - the decoded images js/textures.js holds (count and megapixels, 4 bytes each),
 *   - the JS heap (performance.memory, precise with --enable-precise-memory-info),
 *   - the renderer and GPU processes' resident memory (ps).
 *
 *   node tools/qa/street-memory.mjs [--base=http://127.0.0.1:8799/play/] [--dwell=25] [--out=file.json]
 *     [--route=hell|normal|<tsid,tsid,...>] [--width=1440 --height=810] [--dpr=2] [--engine=webkit]
 *     [--phone] [--tablet] [--closeup=1] [--query=density=4] [--route=station767]
 *
 * #767 / G663 (lite mode): --engine=webkit --phone --width=375 --height=629 --dpr=3 --route=station767
 * --dwell=12 is an iPhone 13 mini leaving Eastern Approach Subway Station and making four more trips; the
 * last line is the run's summary (runPeakMB over the whole run, the first street's load included).
 *
 * --engine=webkit runs Playwright's WebKit (Safari's engine) and reads the physical footprint
 * (footprint(1), what Safari's memory reload weighs) of its WebContent and GPU processes; it has
 * no performance.memory. Only this run's processes count (the ones that appeared when it opened
 * its page: lanes on the other browser slot run WebKit at the same time, and summing every WebKit
 * on the machine doubled a run's figures, G663), and each row also carries peakMB, the highest
 * footprint sampled about every half second while it dwelt (a trip's peak lasts a second or two;
 * the row's own reading comes after it). A row's procWarn notes a run that could not tell its
 * processes apart.
 *
 * What the footprint weighs (G663, WebKit at iPhone size, footprint -p on Froughtful Fen): an
 * <img>'s decoded pixels are memory WebKit may purge and barely count (52 Mpx of sheets held
 * decoded: +5 MB), while ImageBitmaps (+204 MB for the same) and GL textures (+197 MB) count in
 * full; the WebContent process's largest share is WebKit Malloc (JS heap and DOM, 378 of 525 MB).
 * Decoded-image megapixels (decodedMB) are therefore not what Safari weighs.
 *
 * --phone dresses the context as an iPhone (its user agent, touch) with the gate's QA switch
 * (localStorage groddle-play-device "qa-game": the game on every load), so the phone gate classes it a phone (js/render-density.js caps
 * the render resolution). --closeup=<0..1> starts that phone at a phone zoom level (groddle.zoom.phone;
 * 1 is the closest, where js/render-density.js phoneZoomResolution raises the resolution). --query
 * appends to the page's query (density=4 lifts that cap).
 *
 * --tablet dresses it as an iPad at 1080x810, pixel ratio 2 (js/device-rules.js: a tablet keeps a phone's
 * memory), on the route "tablet": out of your house, two streets, home and out again, a third street, home and
 * out again. It carries its own budgets (TABLET_BUDGET), and the summary line comes in Chrome too, where the
 * GPU textures are Pixi's own count, the same from run to run. A step "/home" or "/leave" is that chat command.
 *
 * The default route starts on Hechey Track, walks three Groddle streets, the six Naraka streets
 * from Hell One, then three Groddle streets again. Takes the one-browser lock.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { acquireLock } from './browser-lock.mjs';
import { webkit } from 'playwright';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const at = a.indexOf('=');
  return at < 0 ? [a.slice(2), true] : [a.slice(2, at), a.slice(at + 1)];
}));
const BASE = String(flags.base || 'http://127.0.0.1:8799/play/').replace(/\/?$/, '/');
const DWELL = Number(flags.dwell || 25) * 1000;
const NORMAL_A = ['GLI2V0UN7RD1T2J', 'GLI32J0SVTD114U', 'GLI2VDR4JRD1AEG', 'GIF12PMQ5121D68'];
const HELL = ['GA5PPFP86NF2FOS', 'GA524M0OMOE2OGT', 'GA5S44RM9OE2416', 'GA5RPAFK9OE28GN', 'GA5REO5I9OE2KLS', 'GA5Q57C99OE2GNU', 'GA5PV4T79OE2AOA'];
const NORMAL_B = ['GUV2LJJO5UC30B2', 'GM4115NJ46G8M', 'GLI2V0UN7RD1T2J', 'GLI32J0SVTD114U'];
// #767: out of Eastern Approach Subway Station (the iPhone that got stuck), then four more trips.
const STATION_767 = ['GHV1U3M48M22D54', 'GIF2IUQJQ571TFL', 'GLI1D5DO1671QPA', 'GIF2IUQJQ571TFL', 'GIF102FDNU11314', 'GIF12PMQ5121D68'];
/** From your house (a first step "/home" starts there) over streets and back home twice. */
const TABLET = ['/home', 'GLI32J0SVTD114U', '/home', '/leave', 'GLI2VDR4JRD1AEG', 'GIF12PMQ5121D68', '/home', '/leave'];
const routes = {
  tablet: TABLET,
  station767: STATION_767,
  hell: [...NORMAL_A, ...HELL, ...NORMAL_B],
  normal: [...NORMAL_A, ...NORMAL_B, ...NORMAL_A],
};
const route = routes[flags.route || (flags.tablet ? 'tablet' : 'hell')] || String(flags.route).split(',');
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1';
/** An iPad names itself a Mac; only its touch points tell (play/index.html). */
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15';
/**
 * MB over the tablet route: the most GPU textures at any moment, and the most decoded images at a stop. On
 * 2026-12-24 a tablet took 565 and 1142 drawn as a computer, 203 and 290 with a phone's memory.
 */
const TABLET_BUDGET = { gpu: 260, held: 360 };
const EXTRA_QUERY = flags.query ? `&${flags.query}` : '';

/** Resident memory (MB) of this Chrome's renderer and GPU processes. */
function processMemory() {
  try {
    const rows = execFileSync('ps', ['-ax', '-o', 'pid=,ppid=,rss=,command='], { encoding: 'utf8' }).split('\n');
    const procs = rows.map((r) => r.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
      .map((m) => ({ pid: +m[1], ppid: +m[2], rss: +m[3], cmd: m[4] }));
    // Every process under this node process.
    const mine = new Set([process.pid]);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of procs) if (!mine.has(p.pid) && mine.has(p.ppid)) { mine.add(p.pid); grew = true; }
    }
    const sum = (re) => Math.round(procs.filter((p) => mine.has(p.pid) && re.test(p.cmd)).reduce((a, p) => a + p.rss, 0) / 1024);
    return { rendererMB: sum(/--type=renderer/), gpuMB: sum(/--type=gpu-process/) };
  } catch {
    return { rendererMB: null, gpuMB: null };
  }
}

/**
 * Linux (2026-11-28, the Framework): Playwright's WebKit is the WPE port (WPEWebProcess, no separate
 * GPU process in headless runs; GL textures sit in the web process) and there is no footprint(1):
 * a process's memory is its resident set (VmRSS), what the #767 trace summed. Patterns per platform.
 */
const LINUX = process.platform === 'linux';
const WEB_RE = LINUX ? /WebProcess/ : /WebContent/;
const GPU_RE = LINUX ? /GPUProcess/ : /GPU/;
const ANY_RE = LINUX ? /WebProcess|GPUProcess/ : /WebContent|GPU/;

/** Pids of Playwright WebKit's processes whose command passes `re`. */
function webkitPids(re) {
  const rows = execFileSync('ps', ['-ax', '-o', 'pid=,command='], { encoding: 'utf8' }).split('\n');
  return rows.map((r) => r.trim().match(/^(\d+)\s+(.*)$/)).filter((m) => m && /ms-playwright\/webkit/.test(m[2]) && re.test(m[2])).map((m) => m[1]);
}

/** This run's WebKit processes (set once its page has opened), or null for every one. */
let ownPids = null;

/** Physical footprint (MB) of this run's WebKit WebContent and GPU processes (footprint(1)). */
function webkitFootprint() {
  try {
    const pick = (re) => webkitPids(re).filter((pid) => !ownPids || ownPids.has(pid));
    const foot = (pids) => {
      let mb = 0;
      if (LINUX) {
        for (const pid of pids) {
          const m = readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s*(\d+)\s*kB/);
          if (m) mb += Number(m[1]) / 1024;
        }
        return Math.round(mb);
      }
      for (const pid of pids) {
        const out = execFileSync('footprint', ['-f', 'bytes', '-p', pid], { encoding: 'utf8' });
        const m = out.match(/Footprint:\s*([\d,]+)\s*B/i) || out.match(/phys_footprint:\s*([\d,]+)/i);
        if (m) mb += Number(m[1].replace(/,/g, '')) / 1048576;
      }
      return Math.round(mb);
    };
    return { rendererMB: foot(pick(WEB_RE)), gpuMB: foot(pick(GPU_RE)) };
  } catch {
    return { rendererMB: null, gpuMB: null };
  }
}

const isWebkit = flags.engine === 'webkit';
let browser;
let close;
let webkitBefore = new Set();
if (isWebkit) {
  const lock = await acquireLock({ label: 'street-memory webkit' });
  webkitBefore = new Set(webkitPids(ANY_RE));
  // --mmap (Linux): glibc hands big blocks back to the system when freed (MALLOC_MMAP_THRESHOLD_), so
  // the resident set follows what is live, not the high-water mark of a fragmented heap (WPE's
  // software GL mallocs every texture and bake: freed streets stayed resident, G663).
  const env = flags.mmap && LINUX ? { ...process.env, MALLOC_MMAP_THRESHOLD_: String(flags.mmap === true ? 65536 : flags.mmap) } : undefined;
  browser = await webkit.launch({ headless: true, ...(env ? { env } : {}) });
  close = async () => { await browser.close().catch(() => {}); lock.release(); };
} else {
  ({ browser, close } = await openBrowser({ label: 'street-memory', extra: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] }));
}
const rows = [];
try {
  const ctx = await browser.newContext({
    viewport: { width: Number(flags.width || (flags.tablet ? 1080 : 1440)), height: Number(flags.height || 810) },
    deviceScaleFactor: Number(flags.dpr || 2),
    ...(flags.phone ? { userAgent: IPHONE_UA, hasTouch: true, isMobile: true } : {}),
    ...(flags.tablet ? { userAgent: IPAD_UA, hasTouch: true, screen: { width: 810, height: 1080 } } : {}),
  });
  if (flags.tablet) await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 }); localStorage.setItem('groddle-play-device', 'full'); } catch {} });
  if (flags.phone) await ctx.addInitScript((closeup) => { try { localStorage.setItem('groddle-play-device', 'qa-game'); if (closeup !== null) localStorage.setItem('groddle.zoom.phone', closeup); } catch {} }, flags.closeup === undefined ? null : String(flags.closeup));
  // --init=<js> (QA): run before the page's own scripts.
  if (typeof flags.init === 'string') await ctx.addInitScript(flags.init);
  const page = await ctx.newPage();
  // WebKit: the whole run's highest reading, the first street's load included (sampled every 400 ms).
  let runPeak = 0;
  let bootPeak = 0;
  let booted = false;
  const sampler = isWebkit ? setInterval(() => {
    if (!ownPids) {
      const fresh = webkitPids(ANY_RE).filter((pid) => !webkitBefore.has(pid));
      if (!fresh.some((pid) => webkitPids(WEB_RE).includes(pid))) return;
      ownPids = new Set(fresh);
    }
    const f = webkitFootprint();
    const mb = (f.rendererMB || 0) + (f.gpuMB || 0);
    runPeak = Math.max(runPeak, mb);
    if (!booted) bootPeak = Math.max(bootPeak, mb);
  }, 400) : null;
  await page.goto(`${BASE}?autostart=1&questoffer=off&fresh=1&resetgame=1&memqa=1&${route[0] === '/home' ? 'homedemo=interior' : `streetdemo=${route[0]}`}${EXTRA_QUERY}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.groddleQA?.travel && !document.body.classList.contains('is-booting'), null, { timeout: 60000 });
  booted = true;
  let procWarn = null;
  if (isWebkit) {
    ownPids = new Set(webkitPids(ANY_RE).filter((pid) => !webkitBefore.has(pid)));
    const count = (re) => webkitPids(re).filter((pid) => ownPids.has(pid)).length;
    if (count(WEB_RE) !== 1 || (!LINUX && count(GPU_RE) !== 1)) procWarn = { webContent: count(WEB_RE), gpu: count(GPU_RE) };
  }
  console.log(JSON.stringify(await page.evaluate(() => ({ device: window.GRODDLE_DEVICE ?? null, touch: navigator.maxTouchPoints, screen: [screen.width, screen.height] }))));
  /** The dwell's highest GPU textures and, in WebKit, footprint, sampled about every half second (null in Chrome). */
  const dwell = async (ms) => {
    let peak = 0;
    for (let n = 0, end = Date.now() + ms; Date.now() < end; n += 1) {
      if (isWebkit) {
        const f = webkitFootprint();
        peak = Math.max(peak, (f.rendererMB || 0) + (f.gpuMB || 0));
      }
      // G663: the GPU textures Pixi holds, sampled too (what iOS weighs in full); a trip's peak is brief.
      if (n % 2 === 0) {
        const gpu = await page.evaluate(() => window.groddleQA?.renderStats?.().gpuTextureMB).catch(() => null);
        if (Number.isFinite(gpu)) { dwellGpuPeak = Math.max(dwellGpuPeak, gpu); runGpuPeak = Math.max(runGpuPeak, gpu); }
      }
      await page.waitForTimeout(400);
    }
    return isWebkit ? peak : null;
  };
  let dwellGpuPeak = 0;
  let runGpuPeak = 0;
  const sample = async (tsid, step, peakMB) => {
    const m = await page.evaluate(() => {
      try { globalThis.gc?.(); } catch {}
      const r = window.groddleQA.renderStats();
      const s = window.groddleQA.snapshot();
      return { street: s?.street?.label || '', resolution: r.resolution, gpuTextures: r.gpuTextures, gpuTextureMB: r.gpuTextureMB, images: r.images, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, extra: window.groddleQA.memoryStats?.() || null };
    });
    const gpuPeakMB = +dwellGpuPeak.toFixed(1);
    dwellGpuPeak = 0;
    const row = { step, tsid, gpuPeakMB, ...m, decodedMB: +((m.images?.mpx || 0) * 4).toFixed(1), ...(isWebkit ? { ...webkitFootprint(), peakMB, ...(procWarn ? { procWarn } : {}) } : processMemory()) };
    rows.push(row);
    console.log(JSON.stringify(row));
  };
  const go = (step) => page.evaluate((t) => {
    if (!t.startsWith('/')) return window.groddleQA.travel(t);
    document.getElementById('local-chat-input').value = t;
    return document.getElementById('local-chat-form').requestSubmit();
  }, step);
  for (let i = 0; i < route.length; i += 1) {
    // The trip runs while the dwell samples, so its peak is caught.
    const trip = i > 0 ? go(route[i]) : null;
    const peakMB = await dwell(DWELL);
    await trip;
    await sample(route[i], i, peakMB);
  }
  if (sampler) clearInterval(sampler);
  const heldPeakMB = Math.max(0, ...rows.map((r) => r.decodedMB || 0));
  const summary = { summary: true, route: route.length, ...(isWebkit ? { runPeakMB: runPeak, bootPeakMB: bootPeak } : {}), runGpuPeakMB: +runGpuPeak.toFixed(1), heldPeakMB, lastMB: rows.at(-1) ? (rows.at(-1).rendererMB || 0) + (rows.at(-1).gpuMB || 0) : null };
  // G663 budgets (lite mode): --budget=<MB> the run's peak footprint, --budget-gpu=<MB> its peak GPU
  // textures (what iOS weighs in full), --budget-held=<MB> the decoded images the game holds at a
  // stop. A run over any of them exits 1. --tablet brings its own GPU and held budgets.
  const budgets = { peak: Number(flags.budget) || 0, gpu: Number(flags['budget-gpu']) || (flags.tablet ? TABLET_BUDGET.gpu : 0), held: Number(flags['budget-held']) || (flags.tablet ? TABLET_BUDGET.held : 0) };
  const over = [];
  if (budgets.peak && runPeak > budgets.peak) over.push(`peak ${runPeak} MB > ${budgets.peak}`);
  if (budgets.gpu && runGpuPeak > budgets.gpu) over.push(`GPU ${runGpuPeak.toFixed(1)} MB > ${budgets.gpu}`);
  if (budgets.held && heldPeakMB > budgets.held) over.push(`held ${heldPeakMB} MB > ${budgets.held}`);
  if (budgets.peak || budgets.gpu || budgets.held) {
    summary.budget = over.length ? `over: ${over.join('; ')}` : 'within';
    if (over.length) process.exitCode = 1;
  }
  rows.push(summary);
  console.log(JSON.stringify(summary));
} finally {
  if (flags.out) writeFileSync(String(flags.out), JSON.stringify(rows, null, 1));
  await close();
}
