import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  reportSaveError,
  reportSaveErrorViaAccount,
  resetSaveErrorDedupe,
  saveErrorsUrlFrom,
} from '../public/js/save-error-report.js?v=0e45040e';
import { createSaveSync, gzipJsonBody } from '../public/js/save-store.js?v=73050a51';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

describe('SaveErrors client diagnostics (save-error-report.js + save-store.js)', () => {
  it('derives /save-errors URL and deduplicates identical errors for 60s', () => {
    resetSaveErrorDedupe();
    assert.equal(saveErrorsUrlFrom('https://groddleafternoon.com/wp-json/groddle/v1/save'), 'https://groddleafternoon.com/wp-json/groddle/v1/save-errors');
    assert.equal(saveErrorsUrlFrom('https://groddleafternoon.com/wp-json/groddle/v1/save?writer=abc'), 'https://groddleafternoon.com/wp-json/groddle/v1/save-errors');

    const sent = [];
    const fetch = async (url, init) => { sent.push({ url, init }); return { ok: true, status: 201 }; };
    let t = 1_000_000;
    const ok1 = reportSaveError({
      url: 'https://groddleafternoon.com/wp-json/groddle/v1/save-errors',
      nonce: 'abc12345',
      character: 681,
      fetch,
      now: () => t,
      event: { kind: 'write_failed', status: 500, code: 'http_500', message: 'Boom' },
    });
    const ok2 = reportSaveError({
      url: 'https://groddleafternoon.com/wp-json/groddle/v1/save-errors',
      nonce: 'abc12345',
      character: 681,
      fetch,
      now: () => t + 10_000,
      event: { kind: 'write_failed', status: 500, code: 'http_500', message: 'Boom' },
    });
    const ok3 = reportSaveError({
      url: 'https://groddleafternoon.com/wp-json/groddle/v1/save-errors',
      nonce: 'abc12345',
      character: 681,
      fetch,
      now: () => t + 61_000,
      event: { kind: 'write_failed', status: 500, code: 'http_500', message: 'Boom' },
    });
    assert.equal(ok1, true);
    assert.equal(ok2, false, 'duplicate within 60s should be suppressed');
    assert.equal(ok3, true, 'after 60s should report again');
    assert.equal(sent.length, 2);
    assert.equal(sent[0].init.headers['X-Groddle-Character'], '681');
    assert.equal(sent[0].init.headers['X-WP-Nonce'], 'abc12345');
  });

  it('reportSaveErrorViaAccount calls account.reportSaveError quietly and never throws', () => {
    resetSaveErrorDedupe();
    const got = [];
    const account = { reportSaveError: async (ev) => { got.push(ev); throw new Error('offline'); } };
    assert.equal(reportSaveErrorViaAccount(account, { kind: 'boot_load_failed', status: 0, code: 'TypeError', message: 'Load failed' }), true);
    assert.equal(got.length, 1);
    assert.equal(got[0].kind, 'boot_load_failed');
  });

  it('createSaveSync fires onError on network failure and 4xx refusal with byte size and version', async () => {
    const errors = [];
    const sync = createSaveSync({
      url: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'abc12345',
      version: 42,
      writer: 'aaaa1111bbbb2222',
      payload: () => ({ kind: 'groddle-multiplayer', format: 1, entries: { playerState: '{"ok":1}' } }),
      fetch: async () => { throw new TypeError('Load failed'); },
      timers: { setTimeout: () => 1, clearTimeout: () => {} },
      onError: (ev) => errors.push(ev),
    });
    sync.changed();
    await sync.flush();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].kind, 'write_failed');
    assert.equal(errors[0].version, 42);
    assert.ok(errors[0].saveBytes > 20);
    assert.equal(errors[0].detail.network, true);
  });

  it('gzipJsonBody compresses large saves >5x, falls back cleanly on groddle_save_gzip, and classifies 520 after earlier timeout as write_failed', async () => {
    const bigWorld = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`GA5STREET${String(i).padStart(4, '0')}`, { visited: true, items: { apple: i + 1, cherry: 3 }, notes: 'groddle save data sample' }]));
    const bigState = JSON.stringify({ player: { level: 35, xp: 90000 }, world: bigWorld });
    const gz = await gzipJsonBody(bigState);
    assert.ok(gz instanceof Uint8Array && gz.byteLength < bigState.length / 5, `expected >5x compression, got ${gz?.byteLength} vs ${bigState.length}`);

    // Fallback when server rejects gzip with 400 groddle_save_gzip, then normal 520 after a timeout is NOT labeled write_timeout.
    const seen = [];
    const errors = [];
    let step = 0;
    let fakeTimerCb = null;
    const sync = createSaveSync({
      url: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'abc12345',
      version: 100,
      writer: 'aaaa1111bbbb2222',
      payload: () => ({ kind: 'groddle-multiplayer', format: 1, entries: { playerState: bigState } }),
      fetch: async (_url, init) => {
        seen.push({ enc: init.headers['X-Groddle-Encoding'] || null, ct: init.headers['Content-Type'], len: typeof init.body === 'string' ? init.body.length : init.body.byteLength });
        step += 1;
        if (step === 1) {
          return { ok: false, status: 400, headers: new Headers(), json: async () => ({ code: 'groddle_save_gzip', message: 'unsupported' }) };
        }
        if (step === 2) {
          return { ok: true, status: 200, headers: new Headers(), json: async () => ({ version: 101, updatedAt: '2026-12-24T17:00:00Z' }) };
        }
        if (step === 3) {
          // Simulate a timeout firing on step 3.
          return new Promise(() => {
            if (fakeTimerCb) {
              const cb = fakeTimerCb;
              fakeTimerCb = null;
              queueMicrotask(cb);
            }
          });
        }
        // Step 4: a Cloudflare 520 on a later write after step 3 timed out.
        return { ok: false, status: 520, headers: new Headers(), json: async () => ({}) };
      },
      timers: {
        setTimeout: (cb, ms) => { if (ms === 20_000) fakeTimerCb = cb; return 1; },
        clearTimeout: () => {},
      },
      onError: (ev) => errors.push(ev),
    });

    sync.changed();
    await sync.flush();
    assert.equal(seen.length, 2, 'retries immediately uncompressed on groddle_save_gzip');
    assert.equal(seen[0].enc, 'gzip');
    assert.equal(seen[0].ct, 'application/octet-stream');
    assert.ok(seen[0].len < seen[1].len / 5, 'gzipped wire body much smaller than fallback JSON');
    assert.equal(seen[1].enc, null);
    assert.equal(seen[1].ct, 'application/json');

    // Trigger timeout on step 3
    sync.changed();
    await sync.flush();
    assert.equal(errors[0].kind, 'write_timeout');

    // Trigger 520 on step 4 (different write after prior timeout in session)
    sync.changed();
    await sync.flush();
    // failures is now 2, wait for step 5 (failures=3) to emit error with kind=write_failed (NOT write_timeout!)
    sync.changed();
    await sync.flush();
    const err520 = errors.find((e) => e.status === 520);
    assert.ok(err520, '520 error reported');
    assert.equal(err520.kind, 'write_failed', '520 after earlier session timeout must not be mislabeled as write_timeout');
  });
});

describe('SaveErrors server PHP validation & /console/server/ wiring', { skip: skipWithoutSite || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') }, () => {
  it('SaveErrors::severityFor and sanitizeClientPayload classify and bound payloads cleanly', () => {
    const phpCode = `
      define('ABSPATH', sys_get_temp_dir() . '/');
      define('MINN_ENGINE_DIR', ${JSON.stringify(engineDir)});
      require ${JSON.stringify(join(engineDir, 'src/Minn/Autoloader.php'))};
      Minn\\Autoloader::register();
      require ${JSON.stringify(join(SITE_DIR, 'src/SaveErrors.php'))};
      require ${JSON.stringify(join(SITE_DIR, 'src/MultiplayerSave.php'))};
      use Groddle\\Minn\\MultiplayerSave;
      use Groddle\\Minn\\SaveErrors;
      use Minn\\Http\\Method;
      use Minn\\Http\\Request;

      $payload = ['version' => 79417, 'writer' => 'abc12345', 'seq' => 9, 'data' => ['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => '{"player":{"level":35}}']]];
      $gzRaw = gzencode(json_encode($payload));
      $gzReq = new Request(Method::Put, '/groddle/v1/save', [], ['x-groddle-encoding' => 'gzip', 'content-type' => 'application/octet-stream'], [], $gzRaw, true, 'groddleafternoon.com');
      $badReq = new Request(Method::Put, '/groddle/v1/save', [], ['x-groddle-encoding' => 'gzip'], [], 'not-gzip', true, 'groddleafternoon.com');
      $badCode = '';
      try { MultiplayerSave::decodeBody($badReq); } catch (\\Minn\\RestError $e) { $badCode = $e->errorCode; }

      echo json_encode([
        'sevCorrupt' => SaveErrors::severityFor('corrupt_read'),
        'sevReg' => SaveErrors::severityFor('regression_blocked'),
        'sevV0' => SaveErrors::severityFor('version0_blocked'),
        'sevLoad' => SaveErrors::severityFor('boot_load_failed'),
        'sevConflict' => SaveErrors::severityFor('write_conflict'),
        'badKind' => SaveErrors::sanitizeClientPayload(['kind' => 'evil_kind']),
        'transient520' => SaveErrors::sanitizeClientPayload([
          'kind' => 'write_failed', 'status' => 520, 'code' => 'http_5xx', 'message' => 'Server error',
          'detail' => ['failures' => 1, 'network' => false],
        ]),
        'persistent520' => SaveErrors::sanitizeClientPayload([
          'kind' => 'write_failed', 'status' => 520, 'code' => 'http_5xx', 'message' => 'Server error',
          'detail' => ['failures' => 3, 'network' => false],
        ]),
        'gzDecoded' => MultiplayerSave::decodeBody($gzReq),
        'gzBadCode' => $badCode,
        'objBuild' => SaveErrors::sanitizeClientPayload([
          'kind' => 'write_failed', 'status' => 520, 'code' => 'http_5xx', 'message' => 'Server error',
          'build' => ['id' => '21033002d804', 'at' => 1798197235],
        ]),
        'cleanBuildArr' => SaveErrors::cleanBuild(['id' => '21033002d804', 'at' => 1798197235]),
        'cleanBuildNull' => SaveErrors::cleanBuild(null),
        'good' => SaveErrors::sanitizeClientPayload([
          'kind' => 'boot_load_failed',
          'status' => 502,
          'code' => 'Load failed',
          'message' => "TypeError:\\nLoad failed",
          'saveBytes' => 3522600,
          'version' => 78906,
          'build' => '6b8af601',
          'detail' => ['device' => 'phone', 'online' => true, 'bad key!' => 'drop'],
        ], 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1)'),
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', phpCode], { encoding: 'utf8' }));
    assert.equal(out.sevCorrupt, 'critical');
    assert.equal(out.sevReg, 'critical');
    assert.equal(out.sevV0, 'critical');
    assert.equal(out.sevLoad, 'error');
    assert.equal(out.sevConflict, 'warn');
    assert.equal(out.badKind, null);
    assert.equal(out.objBuild.build, '21033002d804', 'build object {id,at} should extract id cleanly');
    assert.equal(out.cleanBuildArr, '21033002d804');
    assert.equal(out.cleanBuildNull, '');
    assert.equal(out.good.severity, 'error');
    assert.equal(out.good.http_status, 502);
    assert.equal(out.good.message, 'TypeError: Load failed');
    assert.equal(out.good.save_bytes, 3522600);
    assert.equal(out.good.browser, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1)');
    assert.equal(JSON.parse(out.good.detail).device, 'phone');
    assert.equal(JSON.parse(out.good.detail)['bad key!'], undefined);
    assert.equal(out.transient520.severity, 'warn', 'single transient 520 retry should be warn');
    assert.equal(out.persistent520.severity, 'error', 'persistent 520 (failures >= 2) stays error');
    assert.equal(out.gzDecoded.version, 79417);
    assert.equal(out.gzDecoded.data.entries.playerState, '{"player":{"level":35}}');
    assert.equal(out.gzBadCode, 'groddle_save_gzip');
  });

  it('PHP syntax is clean on SaveErrors, MultiplayerSave, PlayerPages, Extension, AdminConsolePage, and tile/build fixes hold', () => {
    for (const f of ['src/SaveErrors.php', 'src/MultiplayerSave.php', 'src/PlayerPages.php', 'src/Extension.php', 'src/AdminConsolePage.php']) {
      execFileSync(PHP, ['-l', join(SITE_DIR, f)], { encoding: 'utf8' });
    }
    const serverJs = readFileSync(join(SITE_DIR, 'console/server.js'), 'utf8');
    assert.match(serverJs, /admin\/save-errors/);
    assert.match(serverJs, /Save health & errors/);
    assert.match(serverJs, /Largest saves \(top 10\)/);

    const mpSave = readFileSync(join(SITE_DIR, 'src/MultiplayerSave.php'), 'utf8');
    assert.match(mpSave, /\$incomingBuild = SaveErrors::cleanBuild\(\$save\['build'\] \?\? ''\);/);
    assert.match(mpSave, /'storedBuild' => SaveErrors::cleanBuild\(\$storedBuild\)/);

    const pages = readFileSync(join(SITE_DIR, 'src/PlayerPages.php'), 'utf8');
    const imgFn = pages.slice(pages.indexOf('public function image('), pages.indexOf('public function image(') + 2600);
    assert.match(imgFn, /Profiles::storedLevelSql\('s'\)/, 'PlayerPages::image should read stored level column instead of decoding full save JSON');
    assert.doesNotMatch(imgFn, /Profiles::fromSave/, 'PlayerPages::image must not decode full save JSON on every tile request');
    assert.match(imgFn, /public, max-age=900, stale-while-revalidate=3600/);

    const drawer = readFileSync(join(import.meta.dirname, '../public/js/ui/social-drawer.js'), 'utf8');
    assert.match(drawer, /createBuddyFaces\(\{ lazy: true \}\)/);
  });
});
