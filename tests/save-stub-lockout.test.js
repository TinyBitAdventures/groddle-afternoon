import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=26cb01ad';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

function eventScope() {
  const listeners = {};
  const scope = {
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener(t, fn) { (listeners[`doc:${t}`] ||= []).push(fn); } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
  };
  return scope;
}

describe('new-player empty-stub save lockout guard (katlazam)', () => {
  it('client never flushes a version=0 save before playerState exists, then flushes once playerState is set', async () => {
    const calls = [];
    const fetchFn = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ version: 1, updatedAt: '2026-12-28T20:00:00Z' }),
      };
    };
    const timers = {
      setTimeout: () => 1,
      clearTimeout: () => {},
    };
    const store = createMultiplayerSaveStore({
      boot: {
        saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
        nonce: 'aaaaaaaaaa',
        version: 0,
        entries: {},
        player: { id: 842, name: 'katlazam' },
      },
      scope: eventScope(),
      fetch: fetchFn,
      timers,
      compress: false,
      reportErrors: false,
    });

    // Early location write on Gentle Island before playerState exists
    store.set('location', JSON.stringify({ tsid: 'GLI2V0UN7RD1T2J', x: 2140, y: 905 }));
    await store.flush();
    await store.flush({ keepalive: true });
    assert.equal(calls.length, 0, 'location-only flush at version 0 must not hit PUT /save');

    // Once playerState exists, flush sends both location and playerState cleanly
    store.set('playerState', JSON.stringify({ version: 7, player: { level: 1 }, inventory: {} }));
    await store.flush();
    assert.equal(calls.length, 1, 'flush proceeds once playerState is present');
    assert.equal(calls[0].body.version, 0);
    assert.ok(calls[0].body.data.entries.playerState);
    assert.ok(calls[0].body.data.entries.location);
  });

  it('server MultiplayerSave helpers classify empty level-0 stubs and real saves accurately', { skip: skipWithoutSite }, (t) => {
    if (!existsSync(join(engineDir, 'src/Minn/Http/Response.php'))) {
      t.skip('minn-engine not present locally');
      return;
    }
    const php = `
      spl_autoload_register(function (string $class): void {
        $map = [
          'Groddle\\\\Minn\\\\' => ${JSON.stringify(join(SITE_DIR, 'src/'))},
          'Minn\\\\' => ${JSON.stringify(join(engineDir, 'src/Minn/'))},
        ];
        foreach ($map as $prefix => $dir) {
          if (str_starts_with($class, $prefix)) {
            $file = $dir . str_replace('\\\\', '/', substr($class, strlen($prefix))) . '.php';
            if (is_file($file)) require_once $file;
          }
        }
      });
      use Groddle\\Minn\\MultiplayerSave;
      echo json_encode([
        'emptyNoPs' => MultiplayerSave::hasPlayerState(['location' => '{}']),
        'blankPs' => MultiplayerSave::hasPlayerState(['playerState' => '   ']),
        'realPs' => MultiplayerSave::hasPlayerState(['playerState' => '{"version":7}']),
        'stubRow' => MultiplayerSave::isEmptyStubRow(['level' => 0, 'version' => 1], ['location' => '{}']),
        'realLvl0Row' => MultiplayerSave::isEmptyStubRow(['level' => 0, 'version' => 1], ['playerState' => '{"version":7}']),
        'lvl5MissingPs' => MultiplayerSave::isEmptyStubRow(['level' => 5, 'version' => 99], ['location' => '{}']),
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', php], { encoding: 'utf8' }));
    assert.equal(out.emptyNoPs, false);
    assert.equal(out.blankPs, false);
    assert.equal(out.realPs, true);
    assert.equal(out.stubRow, true, 'level=0 missing playerState is an empty stub');
    assert.equal(out.realLvl0Row, false, 'level=0 with playerState is a real save');
    assert.equal(out.lvl5MissingPs, false, 'level>0 missing playerState must NOT be silently wiped');
  });
});
