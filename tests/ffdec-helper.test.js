/**
 * One FFDec setting for every art tool (issue #3, Children of Ur: "Some 3x art has jagged edges; FFDec 26
 * can smooth it with one setting"). FFDec's plain export renderer anti-aliases each shape on its own, so a
 * seam of partial alpha runs wherever two shapes meet (the cheese's dark rims); its MSAA renderer
 * (useMsaaForExport, FFDec 26.2.0 here) samples the whole frame at once. tools/ffdec.mjs and tools/ffdec.py
 * (both reading tools/ffdec.json) turn it on by default, and every tool that runs FFDec goes through them.
 * Reproduction: on 673e055a6c3 no tool passed -config useMsaaForExport, and 34 tool files ran java -jar FFDec themselves.
 * Measuring: tools/art-aa/audit.py (every shipped raster), tools/art-aa/trial.py (a sample, both renderers).
 * Run: node --test tests/ffdec-helper.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configArgs, ffdecArgs, ffdecArgv, FFDEC_CONFIG, renderSetting, settingTag, svgSupersample } from '../tools/ffdec.mjs';
import { supersampleFor } from '../tools/vector-sprites/svg-raster.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = join(ROOT, 'tools');
const HELPERS = new Set(['tools/ffdec.mjs', 'tools/ffdec.py', 'tools/ffdec.json']);

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(mjs|js|py|sh)$/.test(name)) out.push(p);
  }
  return out;
}

/** [env, expected setting, expected -config args, tag] that both helpers must agree on. */
const CASES = [
  [{}, { msaa: 4, supersample: 1 }, ['-config', 'useMsaaForExport=true,msaaGridForExport=4'], 'msaa4'],
  [{ GRODDLE_FFDEC_MSAA: '8' }, { msaa: 8, supersample: 1 }, ['-config', 'useMsaaForExport=true,msaaGridForExport=8'], 'msaa8'],
  [{ GRODDLE_FFDEC_MSAA: '0' }, { msaa: 0, supersample: 1 }, [], 'aa'],
  [{ GRODDLE_FFDEC_MSAA: 'off', GRODDLE_FFDEC_SUPERSAMPLE: '4' }, { msaa: 0, supersample: 4 }, [], 'aa-ss4'],
];

describe('issue #3: one FFDec render setting, MSAA on', () => {
  it('ffdec.json turns MSAA on with grid 4 (grid 8 measured no better)', () => {
    assert.equal(FFDEC_CONFIG.msaaGrid, 4);
  });

  it('the setting, its -config arguments and its tag from the environment', () => {
    for (const [env, setting, args, tag] of CASES) {
      assert.deepEqual(renderSetting(env), setting, JSON.stringify(env));
      assert.deepEqual(configArgs(setting), args);
      assert.equal(settingTag(setting), tag);
    }
    assert.throws(() => renderSetting({ GRODDLE_FFDEC_MSAA: 'yes please' }));
  });

  it('-config goes first, and a supersampled reference scales -zoom', () => {
    const run = ['-zoom', 3, '-ignorebackground', '-format', 'frame:png', '-export', 'frame', 'out', 'a.swf'];
    assert.deepEqual(ffdecArgs(run, { msaa: 4, supersample: 1 }),
      ['-config', 'useMsaaForExport=true,msaaGridForExport=4', '-zoom', '3', '-ignorebackground', '-format', 'frame:png', '-export', 'frame', 'out', 'a.swf']);
    assert.deepEqual(ffdecArgs(run, { msaa: 0, supersample: 4 }).slice(0, 2), ['-zoom', '12']);
    const argv = ffdecArgv(['-dumpSWF', 'a.swf'], { heap: '2g', setting: { msaa: 4, supersample: 1 }, jar: '/x/ffdec.jar' });
    assert.deepEqual(argv, ['-Djava.awt.headless=true', '-Xmx2g', '-jar', '/x/ffdec.jar', '-config', 'useMsaaForExport=true,msaaGridForExport=4', '-dumpSWF', 'a.swf']);
  });

  it('the Python helper agrees', () => {
    const script = [
      'import json, sys',
      `sys.path.insert(0, ${JSON.stringify(TOOLS)})`,
      'import ffdec',
      'cases = json.loads(sys.argv[1])',
      'out = []',
      'for env, *_ in cases:',
      '    s = ffdec.render_setting(env)',
      '    out.append([s, ffdec.config_args(s), ffdec.setting_tag(s)])',
      "out.append(ffdec.ffdec_args(['-zoom', 3, '-export', 'frame', 'o', 'a.swf'], {'msaa': 0, 'supersample': 4}))",
      'print(json.dumps(out))',
    ].join('\n');
    let out;
    try {
      out = JSON.parse(execFileSync('python3', ['-I', '-c', script, JSON.stringify(CASES)], { encoding: 'utf8' }));
    } catch (e) {
      if (e.code === 'ENOENT') return; // no python3 here
      throw e;
    }
    assert.deepEqual(out.slice(0, -1), CASES.map(([, s, a, t]) => [s, a, t]));
    assert.deepEqual(out.at(-1), ['-zoom', '12', '-export', 'frame', 'o', 'a.swf']);
  });

  it('no tool runs FFDec or names its jar on its own: each goes through tools/ffdec.mjs or tools/ffdec.py', () => {
    const own = [];
    let users = 0;
    for (const f of files(TOOLS)) {
      const rel = relative(ROOT, f);
      if (HELPERS.has(rel)) continue;
      const src = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(?:\*|\/\/|#)/.test(l)).join('\n');
      if (/ffdec\.jar['"`]|ffdec\/ffdec\.jar|ffdec\.sh\b/.test(src)) own.push(`${rel} (names the jar)`);
      if (/['"]-jar['"]/.test(src)) own.push(`${rel} (runs java -jar)`);
      if (/from '\.\.?\/(?:\.\.\/)?ffdec\.mjs'|^\s*import ffdec\b|import ffdec as /m.test(src)) users++;
    }
    assert.deepEqual(own, []);
    assert.ok(users >= 30, `${users} tools use the FFDec helper`);
  });
});

describe('issue #3: art drawn from the SVG export is supersampled', () => {
  // Skia anti-aliases each path on its own, so a house part rasterised once from FFDec's SVG export
  // has the same seams (a chimney measured share 0.46 at 1x, 0.07 drawn 4x and box-averaged back).
  it('ffdec.json draws SVG art at 4x and box-averages it back; GRODDLE_SVG_SUPERSAMPLE overrides it', () => {
    assert.equal(FFDEC_CONFIG.svgSupersample, 4);
    assert.equal(svgSupersample({}), 4);
    assert.equal(svgSupersample({ GRODDLE_SVG_SUPERSAMPLE: '1' }), 1);
    assert.equal(svgSupersample({ GRODDLE_SVG_SUPERSAMPLE: '2' }), 2);
    assert.throws(() => svgSupersample({ GRODDLE_SVG_SUPERSAMPLE: '0' }));
    assert.equal(svgSupersample({}, { svgSupersample: undefined }), 1);
  });

  it('a big SVG is drawn no bigger than Chromium\'s 16384 px canvas', () => {
    assert.equal(supersampleFor(283, 493, 4), 4);
    assert.equal(supersampleFor(5000, 1000, 4), 3);
    assert.equal(supersampleFor(9000, 100, 4), 1);
  });
});
