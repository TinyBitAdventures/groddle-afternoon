#!/usr/bin/env node
/**
 * EDGE REACH HOLES (#1042, lane ext9, 2026-12-06): sky the edge reach uncovers inside a street near its
 * right end. A player's Switchback at 3440 x 1323 showed a flat orange block over the floor: with the
 * Social drawer open the far cave layer slid ~130 px further than Glitch's slide (street-render
 * parallaxSlideWidth) and the street's own sky gradient showed through where the front ground row
 * ends. Per street, at the end zone's camera stops (the furthest, and one and two reserves back), the
 * view as drawn against the same view with every far layer on Glitch's slide (reachCap 0) and the sky
 * alone (score.mjs holeScore). Avatar hidden.
 *
 *   node tools/edge-sweep/holes.mjs --out=<dir> --screen=<fhd-wide|qhd-wide|ultra> [--drawer=open|rail]
 *       [--streets-file=<file>|--streets=a,b] [--batch-ms=40000] [--port=<n>] [--fresh]
 *       <dir>/holes.json per street: { reach, cams: [{ camX, area, holes }] }, and a picture of each
 *       street with a hole (<dir>/holes/<tsid>-<stop>.jpg, the view as drawn).
 *   --search: for a street with a hole, the share of the reach (1, 0.75, 0.5, 0.25, 0) each far layer may
 *       take with no hole at these stops (one layer at a time, the others on Glitch's slide): written as `caps`.
 *   node tools/edge-sweep/holes.mjs --write-caps=<dir>[,<dir>...] [--still=<dir>[,<dir>...]]
 *       public/js/edge-reach-caps.js from the runs' caps (each layer the smallest share any run
 *       needed); a street still holed in a --still run (checked with the caps in place) gets every
 *       far layer the reach moves at 0.
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); the browser lock as the edge sweep (batches
 * under a minute). Never the live site.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { holeScore } from './score.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const CAPS_PATH = join(ROOT, 'public/js/edge-reach-caps.js');
/** The shares of the reach --search tries, largest first. */
export const CAP_STEPS = Object.freeze([1, 0.75, 0.5, 0.25, 0]);

if (args['write-caps']) {
  const caps = {};
  for (const dir of String(args['write-caps']).split(',')) {
    const runs = JSON.parse(readFileSync(join(dir, 'holes.json'), 'utf8'));
    for (const [tsid, r] of Object.entries(runs)) {
      const street = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));
      const W = street.bounds.r - street.bounds.l;
      for (const [layer, k] of Object.entries(r.caps || {})) {
        // A layer the street's width the reach never moves (parallaxLayerReaches): no cap.
        if (k >= 1 || !(street.layers.find((l) => l.id === layer)?.w < W)) continue;
        caps[tsid] ??= {};
        caps[tsid][layer] = Math.min(caps[tsid][layer] ?? 1, k);
      }
    }
  }
  // --still=<dir>[,<dir>...]: runs with these caps in place; a street still holed there gets every far
  // layer the reach moves at 0 (Glitch's slide), as the one-layer search can miss two layers together.
  for (const dir of args.still ? String(args.still).split(',') : []) {
    const runs = JSON.parse(readFileSync(join(dir, 'holes.json'), 'utf8'));
    for (const [tsid, r] of Object.entries(runs)) {
      if (!(r.area > 0)) continue;
      caps[tsid] ??= {};
      for (const layer of r.layers || []) caps[tsid][layer] = 0;
    }
  }
  const text = readFileSync(CAPS_PATH, 'utf8');
  const sorted = Object.fromEntries(Object.keys(caps).sort().map((t) => [t, Object.fromEntries(Object.keys(caps[t]).sort().map((l) => [l, caps[t][l]]))]));
  const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);
  const body = Object.keys(sorted).length ? `{\n${Object.entries(sorted).map(([t, m]) => `  ${t}: { ${Object.entries(m).map(([l, k]) => `${key(l)}: ${k}`).join(', ')} },`).join('\n')}\n}` : '{}';
  writeFileSync(CAPS_PATH, text.replace(/export const EDGE_REACH_CAPS = Object\.freeze\([\s\S]*?\}\);/, `export const EDGE_REACH_CAPS = Object.freeze(${body});`));
  console.log(`edge reach caps: ${Object.keys(sorted).length} streets`);
  process.exit(0);
}

const SCREENS = {
  'fhd-wide': { viewport: { width: 1920, height: 950 }, deviceScaleFactor: 1, zoom: 0 },
  'qhd-wide': { viewport: { width: 2560, height: 1310 }, deviceScaleFactor: 1, zoom: 0 },
  ultra: { viewport: { width: 3440, height: 1323 }, deviceScaleFactor: 1, zoom: 0 },
};
const screen = SCREENS[args.screen || 'fhd-wide'];
if (!screen) throw new Error(`unknown --screen ${args.screen}: ${Object.keys(SCREENS).join(', ')}`);
const drawer = args.drawer === 'rail' ? 'rail' : 'open';
const out = resolve(String(args.out || join(ROOT, '..', 'research', 'edge-sweep', 'holes')));
mkdirSync(join(out, 'holes'), { recursive: true });
const resPath = join(out, 'holes.json');
const results = !args.fresh && existsSync(resPath) ? JSON.parse(readFileSync(resPath, 'utf8')) : {};
const index = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/index.json'), 'utf8')).streets;
let todo = Object.keys(index).filter((t) => existsSync(join(ROOT, 'public/assets/streets', `${t}.json`)));
if (args['streets-file']) args.streets = readFileSync(String(args['streets-file']), 'utf8').split(/[\s,]+/).filter(Boolean).join(',');
if (args.streets) {
  const want = new Set(String(args.streets).split(','));
  todo = todo.filter((t) => want.has(t));
}
todo = todo.filter((t) => !results[t]);
const batchMs = Number(args['batch-ms']) || 40_000;

const { openBrowser } = await import(join(ROOT, 'tools/qa/browser.mjs'));
const { startServer } = await import(join(ROOT, 'tools/qa/serve.mjs'));
const R = await import(join(ROOT, 'public/js/street-render.js'));
const { platformsScreen } = await import(join(ROOT, 'public/js/street-model.js'));
const server = await startServer({ root: join(ROOT, 'public'), port: Number(args.port) || 0 });
const base = `http://127.0.0.1:${server.address().port}`;
const holeSrc = `(${holeScore.toString()})`;

function streetGeo(tsid) {
  const street = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  return { W, gy: R.edgeMirrorGroundY(platformsScreen(street), 'right', H) };
}

/** Init script: the Pixi app, the sky alone, the avatar hidden, and the far layers' reach caps. */
function init([z, d]) {
  try {
    localStorage.setItem('groddle-social-drawer', d);
    localStorage.setItem('groddle.zoom', String(z));
    localStorage.setItem('groddle-play-device', 'qa-game');
  } catch { /* private */ }
  const grab = () => {
    const P = window.PIXI;
    if (!P?.Application || P.holesGrab) return Boolean(P?.holesGrab);
    P.holesGrab = true;
    const i0 = P.Application.prototype.init;
    P.Application.prototype.init = async function holesInit(...a) {
      window.holesApp = this;
      return i0.apply(this, a);
    };
    return true;
  };
  if (!grab()) {
    const t = setInterval(() => {
      if (grab()) clearInterval(t);
    }, 5);
  }
  const walk = (c, fn) => {
    for (const k of c.children || []) if (fn(k) !== false) walk(k, fn);
  };
  window.holesSkyOnly = (on) => {
    const app = window.holesApp;
    if (!app) return false;
    const keep = new Set();
    walk(app.stage, (c) => {
      if (c.label === 'street-sky') for (let p = c; p; p = p.parent) keep.add(p);
    });
    if (!keep.size) return false;
    walk(app.stage, (k) => {
      if (on) {
        if (k.label === 'street-sky') return false;
        if (keep.has(k)) return true;
        if (k.holesWas === undefined) k.holesWas = k.visible;
        k.visible = false;
        return false;
      }
      if (k.holesWas !== undefined) {
        k.visible = k.holesWas;
        k.holesWas = undefined;
      }
      return true;
    });
    return true;
  };
  window.holesNoAvatar = () => {
    const app = window.holesApp;
    const me = window.groddleQA?.snapshot?.()?.player;
    if (!app || !me) return false;
    let n = 0;
    walk(app.stage, (k) => {
      if ('onGround' in k && 'vx' in k && k.x === me.x && k.y === me.y) {
        k.visible = false;
        n++;
        return false;
      }
      return true;
    });
    return n === 1;
  };
  /** The far layers that take the edge reach, by label, and their caps set (null: every one to `all`). */
  // The far layers the reach moves: behind the middleground and narrower than the street (W).
  window.holesLayers = (W) => {
    const out = {};
    walk(window.holesApp.stage, (k) => {
      if (k.parallaxLayer?.far && k.parallaxLayer.w < W && !String(k.label).endsWith(':ext')) out[k.label] = k.parallaxLayer.reachCap ?? 1;
      return true;
    });
    return out;
  };
  window.holesSetCaps = (caps) => {
    walk(window.holesApp.stage, (k) => {
      if (k.parallaxLayer?.far && !String(k.label).endsWith(':ext') && k.label in caps) k.parallaxLayer.reachCap = caps[k.label];
      return true;
    });
  };
}

const frames = () => new Promise((r) => setTimeout(r, 120));
let done = 0;
try {
  while (todo.length) {
    const chrome = await openBrowser({ label: 'edge reach holes', waitMs: 3_600_000 });
    const t0 = Date.now();
    try {
      const { zoom, ...ctxOpts } = screen;
      const ctx = await chrome.browser.newContext(ctxOpts);
      await ctx.addInitScript(init, [zoom, drawer]);
      const tab = await ctx.newPage();
      // The page is loaded once a batch; the streets after the first are reached by the QA travel (as the edge sweep).
      let loaded = false;
      // The camera's lead on the avatar (world px), the same for every street on this screen: read once.
      let lead = null;
      while (todo.length && Date.now() - t0 < batchMs) {
        const tsid = todo.shift();
        const { W, gy } = streetGeo(tsid);
        try {
          if (!loaded) {
            await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${tsid}&streetx=${W - 30}&streety=${Math.round(gy - 20)}`, { timeout: 40_000 });
            loaded = true;
          } else {
            await tab.evaluate((t) => window.groddleQA.audio.travel(t), tsid);
            await tab.waitForFunction((t) => window.groddleQA?.snapshot?.()?.street?.tsid === t, tsid, { timeout: 15_000 });
            await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [W - 30, gy - 20]);
            await tab.waitForTimeout(250);
          }
          const settle = (cx) => tab.waitForFunction(([W, t, cx]) => {
            if (window.groddleQA?.snapshot?.()?.street?.tsid !== t) return false;
            const f = window.groddleQA?.cameraFrame?.();
            return f?.rest?.x && f?.rest?.y && (cx === null ? f.camX >= W - f.viewW - 1 : true);
          }, [W, tsid, cx], { timeout: 10_000 });
          await settle(null);
          await tab.waitForTimeout(500);
          await tab.evaluate(() => {
            const c = document.querySelector('canvas');
            for (const el of document.body.querySelectorAll('*')) {
              if (el === c || el.contains(c)) continue;
              if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
            }
          });
          const layers = await tab.evaluate((W) => window.holesLayers(W), W);
          const f0 = await tab.evaluate(() => window.groddleQA.cameraFrame());
          const reach = Math.max(0, f0.camX - (W - f0.viewW));
          // `loaded`: each far layer's share as the page built it (js/edge-reach-caps.js).
          const rec = { reach: Math.round(reach), layers: Object.keys(layers), loaded: layers, cams: [] };
          if (!(reach > 4) || !Object.keys(layers).length) {
            results[tsid] = rec;
            done++;
            continue;
          }
          const shoot = async () => (await tab.screenshot()).toString('base64');
          const score = (a, b, sky, gyw) => tab.evaluate(async ({ a, b, sky, W, gyw, reach, src }) => {
            const load = async (s) => {
              const im = new Image();
              im.src = `data:image/png;base64,${s}`;
              await im.decode();
              const cv = new OffscreenCanvas(im.width, im.height);
              const g = cv.getContext('2d');
              g.drawImage(im, 0, 0);
              return g.getImageData(0, 0, im.width, im.height);
            };
            const A = await load(a);
            const B = await load(b);
            const S = await load(sky);
            const f = window.groddleQA.cameraFrame();
            const rect = document.querySelector('canvas').getBoundingClientRect();
            const scale = rect.width / f.viewW;
            const dpr = window.devicePixelRatio;
            const geo = { x0: rect.left * dpr, endX: (rect.left + (W - f.camX) * scale) * dpr, y0: rect.top * dpr, y1: rect.bottom * dpr, ppw: scale * dpr, horizonY: (rect.top + (gyw - 60 - f.camY) * scale) * dpr, reach };
            return { camX: Math.round(f.camX), ...(0, eval)(src)(A, B, S.data, geo) };
          }, { a, b, sky, W, gyw, reach, src: holeSrc });
          // The stops: the furthest camera, and one and two reserves back (the slide eases over three).
          // Where the avatar stands for a camera x: the camera's offset from it, read a view back.
          if (lead === null) {
            const probe = Math.max(30, W - 30 - f0.viewW);
            await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [probe, gy - 20]);
            await tab.waitForTimeout(300);
            await settle(probe);
            await tab.waitForTimeout(200);
            lead = probe - (await tab.evaluate(() => window.groddleQA.cameraFrame().camX));
          }
          const stops = [W - 30, Math.min(W - 30, f0.camX - reach + lead), Math.min(W - 30, f0.camX - 2 * reach + lead)];
          const views = [];
          for (const [k, x] of stops.entries()) {
            {
              await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [x, gy - 20]);
              await tab.waitForTimeout(300);
              await settle(x);
              await tab.waitForTimeout(250);
            }
            await tab.evaluate(() => window.holesNoAvatar());
            await frames();
            const a = await shoot();
            await tab.evaluate((L) => window.holesSetCaps(Object.fromEntries(Object.keys(L).map((l) => [l, 0]))), layers);
            await frames();
            const b = await shoot();
            await tab.evaluate((L) => window.holesSetCaps(L), layers);
            await tab.evaluate(() => window.holesSkyOnly(true));
            await frames();
            const sky = await shoot();
            await tab.evaluate(() => window.holesSkyOnly(false));
            await frames();
            const s = await score(a, b, sky, gy);
            rec.cams.push({ camX: s.camX, area: s.area, net: s.net, below: s.below, lost: s.lost, holes: s.holes });
            views.push({ x, b, sky });
            if (s.area > 0 && !existsSync(join(out, 'holes', `${tsid}-${k}.jpg`))) writeFileSync(join(out, 'holes', `${tsid}-${k}.jpg`), await tab.screenshot({ type: 'jpeg', quality: 70 }));
          }
          rec.area = Math.max(...rec.cams.map((c) => c.area));
          // --search: per far layer, the largest share of the reach with no hole at any stop (the others as they are).
          if (args.search && rec.area > 0) {
            rec.caps = {};
            for (const layer of Object.keys(layers)) {
              let keep = 0;
              for (const k of CAP_STEPS) {
                let clean = true;
                for (const v of views) {
                  await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [v.x, gy - 20]);
                  await tab.waitForTimeout(250);
                  await settle(v.x);
                  await tab.evaluate(() => window.holesNoAvatar());
                  // This layer at k, every other far layer on Glitch's slide: the holes this layer opens.
                  await tab.evaluate((caps) => window.holesSetCaps(caps), Object.fromEntries(Object.keys(layers).map((l) => [l, l === layer ? k : 0])));
                  await frames();
                  const a = await shoot();
                  await tab.evaluate((L) => window.holesSetCaps(L), layers);
                  const s = await score(a, v.b, v.sky, gy);
                  if (s.area > 0) {
                    clean = false;
                    break;
                  }
                }
                if (clean) {
                  keep = k;
                  break;
                }
              }
              rec.caps[layer] = keep;
            }
          }
          results[tsid] = rec;
        } catch (e) {
          results[tsid] = { error: String(e.message || e).slice(0, 200) };
          loaded = false;
        }
        done++;
        writeFileSync(resPath, JSON.stringify(results));
      }
      await ctx.close();
    } finally {
      await chrome.close();
    }
    writeFileSync(resPath, JSON.stringify(results));
    const all = Object.values(results);
    console.log(`${done} looked at, ${todo.length} left; ${all.filter((r) => r.area > 0).length} with a hole`);
    await new Promise((r) => setTimeout(r, 1500));
  }
} finally {
  await server.stop();
  writeFileSync(resPath, JSON.stringify(results));
}
