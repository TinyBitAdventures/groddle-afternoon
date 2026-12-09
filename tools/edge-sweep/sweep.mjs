#!/usr/bin/env node
/**
 * EDGE SWEEP (root R34, Austin 2026-12-02: "We can review all edges and make improvements if
 * needed?"): every street's right end as a player sees it at 1000 x 650 CSS at DPR 2 in Modern with
 * the Social drawer open, scored for the defects seen past a street's end (score.mjs: streaks,
 * flat, seam, doubles). A street's left end shows past the street only when the street is narrower
 * than the view; at this screen none is, so only right ends are swept.
 *
 *   node tools/edge-sweep/sweep.mjs --out=<dir> [--streets=a,b] [--limit=N] [--batch-ms=45000] [--fresh]
 *       Runs in batches, each holding the browser lock (tools/qa/browser-lock.mjs) under a minute
 *       and releasing it between batches. Scores go to <dir>/scores.json (merged, so a stopped run
 *       resumes), a small picture of each end to <dir>/ends/<tsid>.jpg. Research output: keep <dir>
 *       outside the repo (research/edge-sweep/<run>).
 *   node tools/edge-sweep/sweep.mjs --check=<dir>/scores.json [--known=tools/edge-sweep/known.json]
 *       Exits 1 when a street shows a defect class not listed for it in known.json.
 *   node tools/edge-sweep/sweep.mjs --sheet=<dir> [--worst=30] [--png=<file>]
 *       A contact sheet of the worst ends (ImageMagick montage).
 *   --screen=<preset> (STREET EXTENSIONS, the plan's gate at four screens): austin (1000 x 650 at
 *       DPR 2, Wide, the default), fhd-wide (1920 x 950, Wide), qhd-original (2560 x 1310,
 *       Original), phone (874 x 402 sideways at DPR 3, the phone layout); each with the Social drawer
 *       open. rail (v0.94, #993 and #940: both showed only with the drawer folded to its rail, which
 *       leaves ~41 world px past the end): 1912 x 914 at DPR 1.7, Wide, the drawer as the rail.
 *       rail-1440 (#1114): 1440 x 900 at DPR 2, Wide, the drawer as the rail (a common laptop).
 *       --streets-file=<file> reads the street list (commas or lines). --port=<n> serves on it.
 *       --wait-ms=<n>: how long a street may take to come to rest at its end (default 8000; a slow street's own run).
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs), or --game=<checkout> (a before run on another
 * commit). Never the live site.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { edgeDefects, endClipX, knownFor, scoreEdge, slabDefect, slabScore } from './score.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GAME = resolve(String(process.argv.find((a) => a.startsWith('--game='))?.slice(7) || ROOT));
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));

/** Every imported street with a street file, in index order. */
function allStreets() {
  const index = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/index.json'), 'utf8')).streets;
  return Object.entries(index)
    .filter(([tsid]) => existsSync(join(ROOT, 'public/assets/streets', `${tsid}.json`)))
    .map(([tsid, v]) => ({ tsid, label: v.label, hub: v.hubName || '' }));
}

/** The defect classes per street, and their counts. */
export function summarise(scores, known = {}) {
  const counts = { streaks: 0, flat: 0, seam: 0, doubles: 0, bare: 0, error: 0 };
  const unknown = [];
  for (const [tsid, s] of Object.entries(scores)) {
    if (s.error) {
      counts.error++;
      continue;
    }
    const found = edgeDefects(s.score);
    for (const c of found) counts[c]++;
    const k = known[tsid];
    const allowed = new Set(Array.isArray(k) ? k : k?.classes || []);
    const fresh = found.filter((c) => !allowed.has(c));
    if (fresh.length) unknown.push({ tsid, label: s.label, classes: fresh });
  }
  return { streets: Object.keys(scores).length, counts, unknown };
}

/** How bad an end looks, to sort the worst first. */
export function badness(s) {
  if (!s?.score) return -1;
  const sc = s.score;
  return (sc.streaks / Math.max(1, sc.rows)) * 3 + (sc.flat / Math.max(1, sc.rows)) * 2 + Math.min(1, sc.seam / 200) * 2 + Math.min(1, sc.doubles / 8) * 3 + ((sc.bare || 0) / Math.max(1, sc.rows)) * 3;
}

if (args.check) {
  const scores = JSON.parse(readFileSync(args.check, 'utf8'));
  const known = existsSync(args.known || join(ROOT, 'tools/edge-sweep/known.json')) ? JSON.parse(readFileSync(args.known || join(ROOT, 'tools/edge-sweep/known.json'), 'utf8')) : {};
  // Per screen (--screen=<preset>): known.screens[preset], else the screen-blind list.
  const sum = summarise(scores, knownFor(known, args.screen));
  console.log(JSON.stringify({ streets: sum.streets, counts: sum.counts, unknown: sum.unknown.length }, null, 0));
  for (const u of sum.unknown.slice(0, 40)) console.log(`${u.tsid} ${u.label}: ${u.classes.join(', ')}`);
  process.exit(sum.unknown.length ? 1 : 0);
}

if (args.sheet) {
  const dir = args.sheet;
  const scores = JSON.parse(readFileSync(join(dir, 'scores.json'), 'utf8'));
  const worst = Object.entries(scores).filter(([, s]) => s.score).sort((a, b) => badness(b[1]) - badness(a[1])).slice(0, Number(args.worst) || 30);
  const tiles = [];
  for (const [tsid, s] of worst) {
    const pic = join(dir, 'ends', `${tsid}.jpg`);
    if (!existsSync(pic)) continue;
    const found = edgeDefects(s.score);
    tiles.push('-label', `${s.label} ${tsid}\n${found.join(' ') || 'ok'} st${s.score.streaks} fl${s.score.flat} se${s.score.seam}/${s.score.step ?? '-'} db${s.score.doubles} ba${s.score.bare ?? '-'}`, pic);
  }
  const png = args.png || join(dir, 'worst.jpg');
  execFileSync('montage', [...tiles, '-tile', '6x', '-geometry', '300x+4+4', '-pointsize', '11', '-background', 'white', '-quality', '82', png]);
  console.log(png);
  process.exit(0);
}

const out = resolve(args.out || join(ROOT, '..', 'research', 'edge-sweep', 'run'));
mkdirSync(join(out, 'ends'), { recursive: true });
const scoresPath = join(out, 'scores.json');
const scores = !args.fresh && existsSync(scoresPath) ? JSON.parse(readFileSync(scoresPath, 'utf8')) : {};
let todo = allStreets();
if (args['streets-file']) args.streets = readFileSync(args['streets-file'], 'utf8').split(/[\s,]+/).filter(Boolean).join(',');
if (args.streets) {
  const want = new Set(String(args.streets).split(','));
  todo = todo.filter((s) => want.has(s.tsid));
}
todo = todo.filter((s) => !scores[s.tsid]);
if (args.limit) todo = todo.slice(0, Number(args.limit));
const batchMs = Number(args["batch-ms"]) || 44_000;

/** STREET EXTENSIONS: the four screens the plan gates on (drawer open on each). */
export const SCREENS = {
  austin: { viewport: { width: 1000, height: 650 }, deviceScaleFactor: 2, zoom: 0 },
  'fhd-wide': { viewport: { width: 1920, height: 950 }, deviceScaleFactor: 1, zoom: 0 },
  'qhd-original': { viewport: { width: 2560, height: 1310 }, deviceScaleFactor: 1, zoom: 1 },
  phone: {
    viewport: { width: 874, height: 402 }, deviceScaleFactor: 3, zoom: 0, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  },
  // The Social drawer folded to its rail (#993's 1912 x 914 screen; #940 at 1687 x 967 has the same reserve).
  rail: { viewport: { width: 1912, height: 914 }, deviceScaleFactor: 1.7, zoom: 0, drawer: 'rail' },
  // RAIL 1440 (#1114, Seeyam Far's seam beside the rail): a common laptop screen, the drawer as its rail.
  'rail-1440': { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, zoom: 0, drawer: 'rail' },
  // SLAB (lane ext9): full-width screens, Wide (it shows the most world past an end), the drawer open.
  // ultra is #1042's 3440 x 1323 (Switchback, an M2 Max); qhd-wide is 2560 x 1310 in Wide.
  'qhd-wide': { viewport: { width: 2560, height: 1310 }, deviceScaleFactor: 1, zoom: 0 },
  ultra: { viewport: { width: 3440, height: 1323 }, deviceScaleFactor: 1, zoom: 0 },
};
const screen = SCREENS[args.screen || 'austin'];
if (!screen) throw new Error(`unknown --screen ${args.screen}: ${Object.keys(SCREENS).join(', ')}`);

const { openBrowser } = await import(join(ROOT, 'tools/qa/browser.mjs'));
const { startServer } = await import(join(ROOT, 'tools/qa/serve.mjs'));
const R = await import(join(GAME, 'public/js/street-render.js'));
const { platformsScreen } = await import(join(GAME, 'public/js/street-model.js'));
// PARTY SPACES (lane ext7): a party space is private (party-spaces-feature onStreetEnter sends anyone
// without a live party back); the game's own QA route, &partydemo=<template>, throws one and enters it.
const partySpaceOf = await import(join(GAME, 'public/js/party-spaces.js')).then((m) => m.partySpaceForStreet).catch(() => () => null);
// THE SUBWAY CAR: with no ride it sends you to the platform (subway-feature onStreetEnter); &subwaydemo
// with autoplay=ride and hold buys a ticket (papers and fare granted) and stops in the moving train, about 10 s on.
const isCar = await import(join(GAME, 'public/js/subway.js')).then((m) => m.isCarTsid).catch(() => () => false);
// HALL ROOMS: refused while the group hall work is held back (group-hall-lot.js hallHeldStreet); &halls=1 opens them.
const hallHeld = await import(join(GAME, 'public/js/group-hall-lot.js')).then((m) => m.hallHeldStreet).catch(() => () => false);
/** The game's own QA route onto a street that a plain streetdemo can't reach, or null. */
function routeOf(tsid) {
  const party = partySpaceOf(tsid);
  if (party) return `partydemo=${party.id}`;
  if (isCar(tsid)) return 'subwaydemo=1&subwayautoplay=ride&subwayhold=1&subwayfast=1&subwaypapers=1&subwaycurrants=500';
  return null;
}
/**
 * STAND CLEAR (lane ext7): where to stand, nearest the end first. A walk-in teleporter at a street's
 * right end (the lost floor's way back to Goorsh Gam, Yellow Yawning's tube to Shim Shiri) took the
 * avatar standing 30 px in to another street, and the sweep waited for a camera that never came.
 */
export const STAND_BACK = Object.freeze([30, 180, 330]);
const LATER = Symbol('later');

/** Where to stand at a street's right end: its width less 30, a little over the floor reaching furthest right. */
function standAt(tsid, back = STAND_BACK[0]) {
  const street = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  return { W, x: W - back, y: R.edgeMirrorGroundY(platformsScreen(street), 'right', H) - 20 };
}

// --port: the lane's own port (lane rules); 0 picks a free one.
const server = await startServer({ root: join(GAME, 'public'), port: Number(args.port) || 0 });
const base = `http://127.0.0.1:${server.address().port}`;
const scoreSrc = `(${scoreEdge.toString()})`;
const slabSrc = `(${slabScore.toString()})`;
let done = 0;
try {
  while (todo.length) {
    const chrome = await openBrowser({ label: 'edge sweep', waitMs: 3_600_000 });
    const t0 = Date.now();
    try {
      const { zoom, drawer = 'open', ...ctxOpts } = screen;
      const ctx = await chrome.browser.newContext(ctxOpts);
      await ctx.addInitScript(([z, drawer]) => {
        try {
          localStorage.setItem('groddle-social-drawer', drawer);
          localStorage.setItem('groddle.zoom', String(z));
          localStorage.setItem('groddle-play-device', 'qa-game');
        } catch { /* private */ }
        // BARE: the sweep's own handle on the Pixi app (any build, a before run too), so it can show
        // the street's sky gradient alone: every stage node off but the path to 'street-sky'.
        const grab = () => {
          const P = window.PIXI;
          if (!P?.Application || P.edgeSweepGrab) return Boolean(P?.edgeSweepGrab);
          P.edgeSweepGrab = true;
          const init = P.Application.prototype.init;
          P.Application.prototype.init = async function edgeSweepInit(...a) {
            window.edgeSweepApp = this;
            return init.apply(this, a);
          };
          return true;
        };
        if (!grab()) {
          const t = setInterval(() => {
            if (grab()) clearInterval(t);
          }, 5);
        }
        window.edgeSweepSkyOnly = (on) => {
          const app = window.edgeSweepApp;
          if (!app) return false;
          const keep = new Set();
          const find = (c) => {
            if (c.label === 'street-sky') {
              for (let p = c; p; p = p.parent) keep.add(p);
              return;
            }
            for (const k of c.children || []) find(k);
          };
          find(app.stage);
          if (!keep.size) return false;
          const walk = (c) => {
            for (const k of c.children || []) {
              if (on) {
                if (k.label === 'street-sky') continue;
                if (keep.has(k)) walk(k);
                else {
                  if (k.edgeSweepWas === undefined) k.edgeSweepWas = k.visible;
                  k.visible = false;
                }
              } else {
                if (k.edgeSweepWas !== undefined) {
                  k.visible = k.edgeSweepWas;
                  k.edgeSweepWas = undefined;
                }
                walk(k);
              }
            }
          };
          walk(app.stage);
          return true;
        };
        // NO AVATAR (lane ext8, 2026-12-06): the avatar stands 30 px in from the end, its hair and
        // shoulder on the seam's column; its edge there read as a hard edge at the end (Clavatus
        // Stippe, Jeban Journey: the seam rows ran beside the avatar alone). The scored picture is
        // the street without it: the one stage node at the player's place with its fields (placeAvatar).
        window.edgeSweepNoAvatar = (on) => {
          const app = window.edgeSweepApp;
          const me = window.groddleQA?.snapshot?.()?.player;
          if (!app || !me) return false;
          const found = [];
          const walk = (c) => {
            for (const k of c.children || []) {
              if ('onGround' in k && 'vx' in k && k.x === me.x && k.y === me.y) found.push(k);
              else walk(k);
            }
          };
          walk(app.stage);
          if (found.length !== 1) return false;
          const k = found[0];
          if (on) {
            if (k.edgeSweepAvatarWas === undefined) k.edgeSweepAvatarWas = k.visible;
            k.visible = false;
          } else if (k.edgeSweepAvatarWas !== undefined) {
            k.visible = k.edgeSweepAvatarWas;
            k.edgeSweepAvatarWas = undefined;
          }
          return true;
        };
        // SLAB (lane ext9): one stage node by its label on or off (the extension's backstop).
        window.edgeSweepHideLabel = (label, on) => {
          const app = window.edgeSweepApp;
          if (!app) return false;
          let n = 0;
          const walk = (c) => {
            for (const k of c.children || []) {
              if (k.label === label) {
                if (on) {
                  if (k.edgeSweepLabelWas === undefined) k.edgeSweepLabelWas = k.visible;
                  k.visible = false;
                } else if (k.edgeSweepLabelWas !== undefined) {
                  k.visible = k.edgeSweepLabelWas;
                  k.edgeSweepLabelWas = undefined;
                }
                n++;
              } else walk(k);
            }
          };
          walk(app.stage);
          return n > 0;
        };
      }, [zoom, drawer]);
      const tab = await ctx.newPage();
      let first = true;
      while (todo.length && Date.now() - t0 < batchMs) {
        const st = todo.shift();
        let at = standAt(st.tsid);
        try {
          const route = routeOf(st.tsid);
          const halls = hallHeld(st.tsid) ? '&halls=1' : '';
          for (let k = 0; ; k++) {
            at = standAt(st.tsid, STAND_BACK[k]);
            if (route) {
              // A fresh page each time: the demo (a party thrown, a ticket bought) runs once the game has started.
              await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&${route}`, { timeout: 40_000 });
              await tab.waitForFunction((t) => window.groddleQA?.snapshot?.()?.street?.tsid === t, st.tsid, { timeout: 20_000 });
              await tab.waitForTimeout(400);
              await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [at.x, at.y]);
              first = true;
            } else if (first || halls) {
              await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day${halls}&streetdemo=${st.tsid}&streetx=${Math.round(at.x)}&streety=${Math.round(at.y)}`, { timeout: 40_000 });
              // A page opened with the halls held back open is used for that street alone.
              first = Boolean(halls);
            } else {
              await tab.evaluate((t) => window.groddleQA.audio.travel(t), st.tsid);
              await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [at.x, at.y]);
            }
            await tab.waitForTimeout(300);
            // At rest at the right end (past where the camera stops without a reserve), the strips built;
            // STAND CLEAR: 'gone' once the street is another (a walk-in teleporter took the avatar).
            const settled = await tab.waitForFunction(([W, t]) => {
              const now = window.groddleQA?.snapshot?.()?.street?.tsid;
              if (now && now !== t) return 'gone';
              const s = window.groddleQA?.edgeMirrors?.();
              const f = window.groddleQA?.cameraFrame?.();
              // A phone held sideways reserves nothing for its Social sheet (it docks beside the street): at rest at the end is enough.
              // END SHADE (#914): a street that asks for one gets no edge mirror, only the shade past its ends.
              const drawn = (s?.ready && s.builds >= 1) || Boolean(window.groddleQA?.endShade?.());
              return drawn && f?.rest?.x && f?.rest?.y && f.camX >= W - f.viewW - 1 && 'ok';
            }, [at.W, st.tsid], { timeout: Number(args['wait-ms']) || 8_000 }).then((h) => h.jsonValue());
            if (settled === 'ok') {
              await tab.waitForTimeout(400);
              if ((await tab.evaluate(() => window.groddleQA?.snapshot?.()?.street?.tsid)) === st.tsid) break;
            }
            if (k + 1 >= STAND_BACK.length) throw new Error(`never stays on ${st.tsid}`);
            first = true;
            // The browser lock is held under 55 s: a retry this late waits for the next batch.
            if (Date.now() - t0 > batchMs - 4_000) throw LATER;
          }
          await tab.evaluate(() => {
            const c = document.querySelector('canvas');
            for (const el of document.body.querySelectorAll('*')) {
              if (el === c || el.contains(c)) continue;
              if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
            }
          });
          // NO AVATAR: the street alone is scored (a page without the hook keeps the avatar, as before).
          const noAvatar = await tab.evaluate(() => window.edgeSweepNoAvatar?.(true) || false);
          await tab.waitForTimeout(150);
          const png = (await tab.screenshot()).toString('base64');
          // BARE: the same view with the sky gradient alone (edgeSweepSkyOnly), for scoreEdge.
          let skyPng = null;
          if (await tab.evaluate(() => window.edgeSweepSkyOnly?.(true))) {
            await tab.waitForTimeout(120);
            skyPng = (await tab.screenshot()).toString('base64');
            await tab.evaluate(() => window.edgeSweepSkyOnly(false));
            await tab.waitForTimeout(80);
          }
          // SLAB: the same view without the extension's backstop (slabScore's `back`).
          let backPng = null;
          if (await tab.evaluate(() => window.edgeSweepHideLabel?.('street-ext-backstop', true))) {
            await tab.waitForTimeout(120);
            backPng = (await tab.screenshot()).toString('base64');
            await tab.evaluate(() => window.edgeSweepHideLabel('street-ext-backstop', false));
            await tab.waitForTimeout(80);
          }
          const res = await tab.evaluate(async ({ png, skyPng, backPng, W, groundY, src, slabSrc }) => {
            const scoreEdge = (0, eval)(src);
            const f = window.groddleQA.cameraFrame();
            const mirrors = window.groddleQA.edgeMirrors();
            const rect = document.querySelector('canvas').getBoundingClientRect();
            const scale = rect.width / f.viewW;
            const dpr = window.devicePixelRatio;
            const toX = (x) => (rect.left + (x - f.camX) * scale) * dpr;
            const toY = (y) => (rect.top + (y - f.camY) * scale) * dpr;
            const img = new Image();
            img.src = `data:image/png;base64,${png}`;
            await img.decode();
            const cv = new OffscreenCanvas(img.width, img.height);
            const g = cv.getContext('2d');
            g.drawImage(img, 0, 0);
            const data = g.getImageData(0, 0, img.width, img.height);
            let sky = null;
            if (skyPng) {
              const im2 = new Image();
              im2.src = `data:image/png;base64,${skyPng}`;
              await im2.decode();
              g.drawImage(im2, 0, 0);
              sky = g.getImageData(0, 0, img.width, img.height).data;
            }
            const right = (mirrors?.strips || []).filter((s) => s.side === 'right');
            const tops = right.filter((s) => s.mode === 'band').map((s) => s.top);
            const slice = right.find((s) => s.slice);
            const geo = {
              endX: toX(W),
              stripX1: (rect.right) * dpr - 1,
              y0: rect.top * dpr,
              y1: rect.bottom * dpr,
              doublesY1: tops.length ? toY(Math.min(...tops)) : rect.bottom * dpr,
              shift: slice ? slice.w * scale * dpr : 0,
              sky,
              // STEP: the ground's band, 150 world px over the end's walk line to 250 under it.
              stepY0: toY(groundY - 150),
              stepY1: toY(groundY + 250),
              // The avatar, standing 30 px in from the end, is no step.
              avoidX0: toX(W - 90),
              avoidX1: toX(W + 30),
            };
            const ext = window.groddleQA.streetExt?.() || null;
            // DOUBLES OVER GROUND (score.mjs): with an extension drawn, doubles count above the walk line only.
            geo.ext = Boolean(ext?.drawn);
            geo.groundY = toY(groundY);
            const score = scoreEdge(data, geo);
            let back = null;
            if (backPng) {
              const im3 = new Image();
              im3.src = `data:image/png;base64,${backPng}`;
              await im3.decode();
              g.drawImage(im3, 0, 0);
              back = g.getImageData(0, 0, img.width, img.height).data;
            }
            const slab = (0, eval)(slabSrc)(data, back, { ...geo, ppw: scale * dpr });
            const frame = null;
            return { score, slab, camX: f.camX, viewW: f.viewW, endCss: geo.endX / dpr, strips: right.map((s) => `${s.layer}:${s.mode}${s.slice ? ':slice' : ''}`), past: geo.endX < geo.stripX1 - 40, ext: ext ? { drawn: ext.drawn, made: ext.made, flags: ext.flags } : null, framed: Boolean(frame?.shown) };
          }, { png, skyPng, backPng, W: at.W, groundY: at.y + 20, src: scoreSrc, slabSrc });
          // The right half of the view (all of it where a narrow street sits framed or centred).
          const vw = screen.viewport.width;
          const vh = screen.viewport.height;
          const clipX = endClipX(res, vw);
          await tab.screenshot({ path: join(out, 'ends', `${st.tsid}.jpg`), type: 'jpeg', quality: 70, scale: 'css', clip: { x: clipX, y: 0, width: vw - clipX, height: vh } });
          // SLAB REVIEW (lane ext10): a slab's end also as it shows without the backstop, the same crop, so
          // the eye can tell a block that reads as the ground's own shade from one that stands out.
          if (backPng && slabDefect(res.slab)) {
            const dpr = screen.deviceScaleFactor || 1;
            try {
              execFileSync('magick', ['png:-', '-crop', `${Math.round((vw - clipX) * dpr)}x${Math.round(vh * dpr)}+${Math.round(clipX * dpr)}+0`, '+repage', '-resize', `${vw - clipX}x${vh}!`, '-quality', '70', join(out, 'ends', `${st.tsid}.noback.jpg`)], { input: Buffer.from(backPng, 'base64') });
            } catch { /* the picture is a review aid only */ }
          }
          // The end's picture as scored (no avatar), then the avatar back.
          if (noAvatar) await tab.evaluate(() => window.edgeSweepNoAvatar(false));
          scores[st.tsid] = { label: st.label, hub: st.hub, ...res, ...(noAvatar ? { noAvatar: true } : {}) };
        } catch (e) {
          if (e === LATER) {
            todo.unshift(st);
            first = true;
            break;
          }
          scores[st.tsid] = { label: st.label, hub: st.hub, error: String(e.message || e).slice(0, 200) };
          // A page that failed may be stuck: start the next street on a fresh load.
          first = true;
        }
        done++;
        // Saved after every street: a run stopped mid-batch (a heat pause, a killed worker) keeps its work.
        writeFileSync(scoresPath, JSON.stringify(scores));
      }
      await ctx.close();
    } finally {
      await chrome.close();
    }
    writeFileSync(scoresPath, JSON.stringify(scores));
    const sum = summarise(scores);
    console.log(`${done} swept, ${todo.length} left; ${JSON.stringify(sum.counts)}`);
    // Let the reviewers' runs take the lock between batches.
    await new Promise((r) => setTimeout(r, 1500));
  }
} finally {
  await server.stop();
  writeFileSync(scoresPath, JSON.stringify(scores));
}
