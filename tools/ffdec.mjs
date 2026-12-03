#!/usr/bin/env node
/**
 * One way to run FFDec (JPEXS) for every art tool, with one render setting (tools/ffdec.py is the
 * Python side; both read tools/ffdec.json).
 *
 * The setting: FFDec's MSAA export renderer, on (grid 4) by default. FFDec's plain Java2D export
 * anti-aliases each shape on its own, so where two shapes meet the background shows through the
 * seam ("antialias conflation"): a thin line of partial alpha along every colour edge, which reads
 * as a dark or light rim and stair-steps when the art is drawn large (issue #3, Children of Ur;
 * tools/art-aa/audit.py measures it). useMsaaForExport (FFDec 26.0.0, fixed in 26.2.0) samples
 * the whole frame at once, as Flash did. msaaGridForExport 8 was measured no better than 4
 * (tools/art-aa/trial.py).
 *
 *   GRODDLE_FFDEC_MSAA        4 (default), 8, ... or 0 / off for the old renderer
 *   GRODDLE_FFDEC_SUPERSAMPLE k: render at k x the zoom and shrink every PNG the run wrote by k
 *                             (Lanczos). For reference renders in trials, never for shipped art.
 *   GRODDLE_SVG_SUPERSAMPLE   k for art drawn from FFDec's SVG export in Chromium
 *                             (vector-sprites/svg-raster.mjs; default svgSupersample in ffdec.json).
 *   GRODDLE_FFDEC             the jar, else tools/ffdec/ffdec.jar beside the repo, else
 *                             ~/Documents/glitch-audit/tools/ffdec/ffdec.jar
 *   GRODDLE_JAVA              the Java (tools/java.mjs)
 *
 *   import { ffdec, FFDEC, FFDEC_TAG } from '../ffdec.mjs';
 *   ffdec(['-zoom', '3', '-format', 'sprite:png', '-export', 'sprite', out, swf], { stdio: 'ignore' });
 *
 * FFDEC_TAG names the setting ('msaa4', 'aa'); put it in cache keys and build fingerprints so a
 * render made under another setting is not reused. `node tools/ffdec.mjs` prints the setting.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JAVA } from './java.mjs';

export { JAVA };
export const FFDEC_CONFIG = JSON.parse(readFileSync(new URL('./ffdec.json', import.meta.url), 'utf8'));
const GAME = fileURLToPath(new URL('..', import.meta.url));

/** PURE (given `env` and `exists`): the FFDec jar. */
export function findFfdec({ env = process.env, exists = existsSync } = {}) {
  const chosen = String(env?.GRODDLE_FFDEC || '').trim();
  if (chosen) return chosen;
  const beside = join(GAME, '..', 'tools/ffdec/ffdec.jar');
  return exists(beside) ? beside : join(env?.HOME || homedir(), 'Documents/glitch-audit/tools/ffdec/ffdec.jar');
}

/** PURE: the render setting from the environment: { msaa: grid or 0, supersample: k >= 1 }. */
export function renderSetting(env = process.env, config = FFDEC_CONFIG) {
  const raw = String(env?.GRODDLE_FFDEC_MSAA ?? '').trim().toLowerCase();
  let msaa = config.msaaGrid;
  if (raw === '0' || raw === 'off' || raw === 'false' || raw === 'no') msaa = 0;
  else if (/^\d+$/.test(raw)) msaa = Number(raw);
  else if (raw) throw new Error(`GRODDLE_FFDEC_MSAA=${raw}: a grid size (4, 8) or 0/off`);
  const ss = Number(String(env?.GRODDLE_FFDEC_SUPERSAMPLE ?? '').trim() || 1);
  if (!Number.isInteger(ss) || ss < 1) throw new Error(`GRODDLE_FFDEC_SUPERSAMPLE=${ss}: a whole number, 1 or more`);
  return { msaa, supersample: ss };
}

/** PURE: the -config arguments for a setting. */
export function configArgs({ msaa } = renderSetting()) {
  return msaa > 0 ? ['-config', `useMsaaForExport=true,msaaGridForExport=${msaa}`] : [];
}

/** PURE: a short name for a setting, for cache keys and fingerprints. */
export function settingTag({ msaa, supersample } = renderSetting()) {
  return `${msaa > 0 ? `msaa${msaa}` : 'aa'}${supersample > 1 ? `-ss${supersample}` : ''}`;
}

/** PURE: FFDec's own arguments with the setting applied (-config first, -zoom scaled by supersample). */
export function ffdecArgs(args, setting = renderSetting()) {
  const out = args.map(String);
  if (setting.supersample > 1) {
    const z = out.indexOf('-zoom');
    if (z < 0) throw new Error('GRODDLE_FFDEC_SUPERSAMPLE needs a run with -zoom');
    out[z + 1] = String(Number(out[z + 1]) * setting.supersample);
  }
  return [...configArgs(setting), ...out];
}

/** PURE: the java argv: JVM flags, -jar, then ffdecArgs. `heap` is -Xmx (e.g. '2g'). */
export function ffdecArgv(args, { heap = null, setting = renderSetting(), jar = FFDEC } = {}) {
  return ['-Djava.awt.headless=true', ...(heap ? [`-Xmx${heap}`] : []), '-jar', jar, ...ffdecArgs(args, setting)];
}

/** PURE: how many times its size art from FFDec's SVG export is rasterised before it is box-averaged back. */
export function svgSupersample(env = process.env, config = FFDEC_CONFIG) {
  const raw = String(env?.GRODDLE_SVG_SUPERSAMPLE ?? '').trim();
  const k = raw ? Number(raw) : Number(config.svgSupersample ?? 1);
  if (!Number.isInteger(k) || k < 1) throw new Error(`GRODDLE_SVG_SUPERSAMPLE=${raw}: a whole number, 1 or more`);
  return k;
}

export const SETTING = renderSetting();
export const SVG_SUPERSAMPLE = svgSupersample();
export const FFDEC = findFfdec();
export const FFDEC_TAG = settingTag(SETTING);

/** Every PNG under dir written at or after `since` (ms). */
function freshPngs(dir, since, out = []) {
  if (!existsSync(dir)) return out;
  if (statSync(dir).isFile()) return dir.endsWith('.png') && statSync(dir).mtimeMs >= since ? [...out, dir] : out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) freshPngs(p, since, out);
    else if (name.endsWith('.png') && st.mtimeMs >= since) out.push(p);
  }
  return out;
}

/** Shrink the PNGs a supersampled run wrote back to the asked zoom (Lanczos, size rounded). */
export function shrinkSupersampled(dirs, since, k) {
  for (const dir of dirs) {
    for (const png of freshPngs(dir, since - 1000)) {
      const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', png], { encoding: 'utf8' }).trim().split(' ').map(Number);
      const size = `${Math.max(1, Math.round(w / k))}x${Math.max(1, Math.round(h / k))}!`;
      execFileSync('magick', [png, '-filter', 'Lanczos', '-resize', size, png]);
    }
  }
}

/**
 * Run FFDec. `opts` go to execFileSync (stdio, encoding, timeout, maxBuffer) plus `heap`.
 * Returns what execFileSync returns.
 */
export function ffdec(args, { heap = null, ...opts } = {}) {
  const since = Date.now();
  const result = execFileSync(JAVA, ffdecArgv(args, { heap }), opts);
  if (SETTING.supersample > 1) {
    const e = args.indexOf('-export');
    if (e >= 0) shrinkSupersampled([String(args[e + 2])], since, SETTING.supersample);
  }
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(JSON.stringify({ java: JAVA, ffdec: FFDEC, ...SETTING, tag: FFDEC_TAG, config: configArgs(SETTING) }));
}
