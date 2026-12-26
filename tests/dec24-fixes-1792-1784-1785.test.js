import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { createMinnAccount, minnUrls } from '../public/js/minn-account.js?v=4a6f134d';
import { bootDataFrom } from '../public/js/online-boot.js?v=aebae3af';
import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=73050a51';
import { joinableStreet, publicStreet, sharedStreet } from '../public/js/shared-street.js?v=576f48a9';
import { hellFeature } from '../public/js/features/hell-feature.js?v=f4a33da6';
import { imaginationFeature } from '../public/js/features/imagination-feature.js?v=e1e045c0';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const BASE = 'https://groddle.localhost/';
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

describe('#1792: Client save-load validation prevents booting Level 1 NEWXP_CLOUDS on truncated/broken 200', () => {
  it('multiplayerSave() throws when HTTP 200 body fails JSON parsing (Safari Load failed mid-stream)', async () => {
    const fetch = async () => ({
      status: 200,
      ok: true,
      headers: { get: () => null },
      json: async () => { throw new TypeError('Load failed'); },
    });
    const account = createMinnAccount({ baseUri: BASE, fetch, nonce: 'abcdef0123' });
    await assert.rejects(() => account.multiplayerSave({ writer: 'aaaa1111bbbb2222' }), /Loading the multiplayer save/);
  });

  it('multiplayerSave() throws when HTTP 200 JSON lacks an integer version', async () => {
    const fetch = async () => ({
      status: 200,
      ok: true,
      headers: { get: () => null },
      json: async () => ({ data: null }),
    });
    const account = createMinnAccount({ baseUri: BASE, fetch, nonce: 'abcdef0123' });
    await assert.rejects(() => account.multiplayerSave({ writer: 'aaaa1111bbbb2222' }), /Loading the multiplayer save/);
  });

  it('bootDataFrom() rejects null save, version>0 missing playerState, and version=0 carrying data', () => {
    const account = { urls: minnUrls(BASE), nonce: 'abcdef0123' };
    const session = { player: { id: 681, name: 'Yen' } };
    assert.throws(() => bootDataFrom({ account, session, save: null, writer: 'aaaa1111bbbb2222' }), /valid multiplayer save/);
    assert.throws(() => bootDataFrom({ account, session, save: { version: 78763, data: null }, writer: 'aaaa1111bbbb2222' }), /incomplete multiplayer save/);
    assert.throws(
      () => bootDataFrom({ account, session, save: { version: 78763, data: { kind: 'groddle-multiplayer', format: 1, entries: {} } }, writer: 'aaaa1111bbbb2222' }),
      /incomplete multiplayer save/
    );
    assert.throws(
      () => bootDataFrom({ account, session, save: { version: 0, data: { kind: 'groddle-multiplayer', format: 1, entries: {} } }, writer: 'aaaa1111bbbb2222' }),
      /must not carry data/
    );
    // Legitimate fresh character still works.
    const fresh = bootDataFrom({ account, session, save: { version: 0, updatedAt: null, data: null }, writer: 'aaaa1111bbbb2222' });
    assert.equal(fresh.version, 0);
    assert.deepEqual(fresh.entries, {});
  });
});

describe('#1792: Server MultiplayerSave.php guards against version=0 overwrite and save regression', { skip: skipWithoutSite || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') }, () => {
  it('decide() refuses version=0 over held>0 even for the claiming writer or takeover, and regressionReason() catches level/XP/tutorial wipes', () => {
    const phpCode = `
      define('ABSPATH', sys_get_temp_dir() . '/');
      define('MINN_ENGINE_DIR', ${JSON.stringify(engineDir)});
      require ${JSON.stringify(join(engineDir, 'src/Minn/Autoloader.php'))};
      Minn\\Autoloader::register();
      require ${JSON.stringify(join(SITE_DIR, 'src/SaveShape.php'))};
      require ${JSON.stringify(join(SITE_DIR, 'src/Profiles.php'))};
      require ${JSON.stringify(join(SITE_DIR, 'src/MultiplayerSave.php'))};
      use Groddle\\Minn\\MultiplayerSave;

      $stored = json_encode([
        'kind' => 'groddle-multiplayer',
        'format' => 1,
        'entries' => [
          'playerState' => json_encode([
            'player' => ['level' => 35, 'xp' => 2283598],
            'systems' => ['features' => ['newxp' => ['status' => 'done']]],
          ]),
        ],
      ]);
      $wipedPs = json_encode([
        'player' => ['level' => 1, 'xp' => 0],
        'systems' => ['features' => ['newxp' => ['status' => 'active']]],
      ]);
      $okPs = json_encode([
        'player' => ['level' => 35, 'xp' => 2284000],
        'systems' => ['features' => ['newxp' => ['status' => 'done']]],
      ]);
      $lvl1DoneStored = json_encode([
        'kind' => 'groddle-multiplayer',
        'format' => 1,
        'entries' => [
          'playerState' => json_encode([
            'player' => ['level' => 1, 'xp' => 50],
            'systems' => ['features' => ['newxp' => ['status' => 'done']]],
          ]),
        ],
      ]);

      echo json_encode([
        'sameWriterV0' => MultiplayerSave::decide(78763, 'aaaa1111bbbb2222', 0, 0, 'aaaa1111bbbb2222', 1, false),
        'takeoverV0' => MultiplayerSave::decide(78763, 'other1111bbbb2222', 0, 0, 'aaaa1111bbbb2222', 1, true),
        'sameWriterV78763' => MultiplayerSave::decide(78763, 'aaaa1111bbbb2222', 0, 78763, 'aaaa1111bbbb2222', 1, false),
        'freshFirstWrite' => MultiplayerSave::decide(null, '', 0, 0, 'aaaa1111bbbb2222', 1, false),
        'regLevelDrop' => MultiplayerSave::regressionReason($stored, ['playerState' => $wipedPs]),
        'regMissingPs' => MultiplayerSave::regressionReason($stored, []),
        'regXpWipe' => MultiplayerSave::regressionReason(
          json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode(['player' => ['level' => 1, 'xp' => 250]])]]),
          ['playerState' => json_encode(['player' => ['level' => 1, 'xp' => 0]])]
        ),
        'regTutorialReset' => MultiplayerSave::regressionReason($lvl1DoneStored, [
          'playerState' => json_encode(['player' => ['level' => 1, 'xp' => 10]]),
          'location' => json_encode(['tsid' => 'NEWXP_CLOUDS']),
        ]),
        'regNormalProgress' => MultiplayerSave::regressionReason($stored, ['playerState' => $okPs]),
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', phpCode], { encoding: 'utf8' }));
    assert.deepEqual(out, {
      sameWriterV0: 'conflict',
      takeoverV0: 'conflict',
      sameWriterV78763: 'write',
      freshFirstWrite: 'write',
      regLevelDrop: 'level_drop',
      regMissingPs: 'missing_player_state',
      regXpWipe: 'xp_wiped',
      regTutorialReset: 'tutorial_reset',
      regNormalProgress: null,
    });
  });

  it('minn.json declares groddle_mp_save_backups table', () => {
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.ok(Array.isArray(manifest.tables.groddle_mp_save_backups));
    assert.ok(manifest.tables.groddle_mp_save_backups.includes('KEY user_saved (user_id,saved_at)'));
  });
});

describe('#1784: Leaving own home street never advertises transient RH_HOME_* to realtime server', () => {
  it('publicStreet() and sharedStreet() return empty while streetTsid is still RH_HOME_* after inHome clears', () => {
    const engine = {
      player: { x: 0, y: 0 },
      streetTsid: 'RH_HOME_EXT',
      homeContext: () => ({ inHome: false }),
      query: () => null,
      streetExists: (s) => s === 'GA5T',
    };
    assert.equal(publicStreet(engine), '');
    assert.equal(sharedStreet(engine), '');
    // When realtimeStreet explicitly returns the owner's HOME_<id>, sharedStreet still reports HOME_<id>.
    const inHomeEngine = {
      ...engine,
      homeContext: () => ({ inHome: true }),
      query: (k) => (k === 'realtimeStreet' ? 'HOME_645' : null),
    };
    assert.equal(sharedStreet(inHomeEngine), 'HOME_645');
    // joinableStreet continues to allow RH_HOME_* for compatibility (#1160).
    assert.equal(joinableStreet('RH_HOME_EXT', engine), true);
    // Once the destination public street loads, sharedStreet reports it normally.
    assert.equal(sharedStreet({ ...engine, streetTsid: 'GA5T' }), 'GA5T');
  });
});

describe('#1785: Get Out of Hell Free Card uses card resurrection banner instead of grape-squish text', () => {
  it('using upgrade_card_instant_resurrection logs card message, refills energy/mood before save, and never mentions squishing', () => {
    const activities = [];
    const savedSnapshots = [];
    const inv = { upgrade_card_instant_resurrection: 1 };
    const base = {
      pc: { energy: 0, energyMax: 200, mood: 0, currants: 0 },
      inv,
      streetTsid: 'LA5PPFP86NF2FOS',
      streetExists: () => true,
      pushActivity: (msg) => activities.push(msg),
      save: () => savedSnapshots.push({ energy: base.pc.energy, mood: base.pc.mood }),
    };
    const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => undefined) });
    hellFeature.restore({ isDead: true, croakedAt: Date.now() - 5000, visitId: 1 });
    try {
      assert.equal(hellFeature.isDead(), true);
      const handled = imaginationFeature.runPackVerb('upgrade_card_instant_resurrection', 'img_resurrect', engine);
      assert.equal(handled, true);
      assert.equal(hellFeature.isDead(), false);
      assert.equal(inv.upgrade_card_instant_resurrection || 0, 0);
      assert.ok(activities.some((m) => /Get Out of Hell Free Card/.test(m)), `expected card message in ${JSON.stringify(activities)}`);
      assert.equal(activities.some((m) => /squish/i.test(m)), false, `unexpected squish banner in ${JSON.stringify(activities)}`);
      assert.deepEqual(savedSnapshots[0], { energy: 200, mood: 200 });
    } finally {
      hellFeature.restore({});
    }
  });

  it('default resurrectNow() without custom activity still keeps the grape-squish message', () => {
    const activities = [];
    const base = {
      pc: { energy: 0, energyMax: 100, mood: 0, currants: 0 },
      streetTsid: 'LA5PPFP86NF2FOS',
      streetExists: () => true,
      pushActivity: (msg) => activities.push(msg),
    };
    const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => undefined) });
    hellFeature.restore({ isDead: true, croakedAt: Date.now() - 5000, visitId: 2 });
    try {
      assert.equal(hellFeature.resurrectNow(engine), true);
      assert.ok(activities.includes('You squished your way out of Naraka. Welcome back!'));
    } finally {
      hellFeature.restore({});
    }
  });
});
