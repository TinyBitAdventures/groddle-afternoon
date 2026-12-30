/**
 * Regression test for W288: save-store.js background (visibilitychange) flushes above
 * KEEPALIVE_LIMIT (60 KB) must gzip instead of uploading 100 KB-1.24 MB uncompressed JSON,
 * re-enable keepalive when the compressed body fits under 60 KB, keep pagehide (unloading)
 * and <= 60 KB keepalive flushes synchronous, and report accurate wire gzip status in onError.
 *
 * Run: node --test tests/save-store-keepalive-gzip.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gunzipSync } from 'node:zlib';

import { createSaveSync } from '../public/js/save-store.js?v=26cb01ad';

const KEEPALIVE_LIMIT = 60_000;

function makeSync({ fetch, onError = () => {}, compress = true }) {
  const data = { entries: {} };
  const sync = createSaveSync({
    url: '/wp-json/groddle/v1/save',
    nonce: 'a1b2c3d4e5',
    version: 5,
    compress,
    fetch,
    onError,
    payload: () => data,
    onState: () => {},
  });
  return { sync, data };
}

describe('save-store keepalive gzip and accurate error reporting', () => {
  it('gzips >60 KB visibilitychange keepalive flushes and enables keepalive when compressed bytes fit', async () => {
    const calls = [];
    const { sync, data } = makeSync({
      fetch: async (_url, opts) => {
        calls.push(opts);
        return { ok: true, status: 200, headers: new Headers(), json: async () => ({ version: 6, updated_at: '2026-12-29T20:00:00Z' }) };
      },
    });
    // Compressible 180 KB save (> KEEPALIVE_LIMIT=60000, gzips to < 2 KB)
    data.entries.playerState = JSON.stringify({ big: 'groddle-room-tile-'.repeat(10000) });
    assert.ok(data.entries.playerState.length > KEEPALIVE_LIMIT);

    sync.changed();
    await sync.flush({ keepalive: true });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].headers['X-Groddle-Encoding'], 'gzip');
    assert.equal(calls[0].headers['Content-Type'], 'application/octet-stream');
    assert.ok(calls[0].body.byteLength < 5000, `expected small gzip body, got ${calls[0].body.byteLength}`);
    assert.equal(calls[0].keepalive, true, 'compressed body <= 60 KB should re-enable fetch keepalive');
    const decoded = JSON.parse(gunzipSync(Buffer.from(calls[0].body)).toString('utf8'));
    assert.equal(decoded.version, 5);
    assert.equal(decoded.data.entries.playerState, data.entries.playerState);
  });

  it('keeps pagehide (unloading) >60 KB flush synchronous and reports gzip:false on error', async () => {
    const calls = [];
    const errors = [];
    let syncFired = false;
    const { sync, data } = makeSync({
      fetch: (_url, opts) => {
        syncFired = true;
        calls.push(opts);
        return Promise.reject(new TypeError('Load failed'));
      },
      onError: (e) => errors.push(e),
    });
    data.entries.playerState = JSON.stringify({ big: 'x'.repeat(70_000) });
    sync.changed();
    const p = sync.flush({ keepalive: true, unloading: true });
    assert.equal(syncFired, true, 'pagehide (unloading) flush must call fetch synchronously');
    await p;
    sync.hold('done');

    assert.equal(calls.length, 1);
    assert.equal(calls[0].keepalive, false);
    assert.equal(calls[0].headers['X-Groddle-Encoding'], undefined);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].detail.gzip, false, 'onError must report gzip:false when uncompressed JSON was actually sent');
  });

  it('keeps <=60 KB keepalive flushes synchronous and uncompressed, and reports gzip:false on error', async () => {
    const calls = [];
    const errors = [];
    let syncFired = false;
    const { sync, data } = makeSync({
      fetch: (_url, opts) => {
        syncFired = true;
        calls.push(opts);
        return Promise.reject(new TypeError('Load failed'));
      },
      onError: (e) => errors.push(e),
    });
    data.entries.playerState = JSON.stringify({ pad: 'a'.repeat(20_000) });
    sync.changed();
    const p = sync.flush({ keepalive: true });
    assert.equal(syncFired, true, '<=60 KB keepalive flush must call fetch synchronously');
    await p;
    sync.hold('done');

    assert.equal(calls.length, 1);
    assert.equal(calls[0].keepalive, true);
    assert.equal(calls[0].headers['X-Groddle-Encoding'], undefined);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].detail.gzip, false);
  });

  it('reports gzip:true on error when a >60 KB visibilitychange flush actually sent gzip', async () => {
    const errors = [];
    const { sync, data } = makeSync({
      fetch: async () => { throw new TypeError('Load failed'); },
      onError: (e) => errors.push(e),
    });
    data.entries.playerState = JSON.stringify({ big: 'groddle-save-'.repeat(8000) });
    sync.changed();
    await sync.flush({ keepalive: true });
    sync.hold('done');

    assert.equal(errors.length, 1);
    assert.equal(errors[0].detail.gzip, true);
    assert.ok(errors[0].detail.wireBytes < 5000);
  });
});
