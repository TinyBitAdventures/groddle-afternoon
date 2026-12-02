/**
 * #906: after the reset the reload resumed in the house. The player state that loaded was written
 * while the player was at home (inHome true); the tab's newer spot (G1202, js/save-claim.js
 * newerSpot) put the location back on the street, but the boot resumes in the house whenever the
 * player state says inHome (game.js resumeHomeAtBoot). Now each location entry carries the home
 * state it was saved with, and a newer one that says out of home wins (leftHomeSince).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const { leftHomeSince, leaveSpot, newerSpot } = await import('../public/js/save-claim.js?v=6f416e71');
const { createMultiplayerSaveStore, savedAtOf } = await import('../public/js/save-store.js?v=ca8ff928');

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

const spot = (extra) => JSON.stringify({ tsid: 'GA55645B8O528MI', x: 5733, y: 894, ...extra });

describe('#906 leftHomeSince (js/save-claim.js)', () => {
  it('a spot saved out of home after the player state wins', () => {
    assert.equal(leftHomeSince(spot({ inHome: false, savedAt: 2000 }), 1000), true);
    assert.equal(leftHomeSince(JSON.parse(spot({ inHome: false, savedAt: 2000 })), 1000), true);
  });

  it('keeps the house otherwise: an older spot, a spot in the house, a spot from before the flag, nothing readable', () => {
    assert.equal(leftHomeSince(spot({ inHome: false, savedAt: 900 }), 1000), false);
    assert.equal(leftHomeSince(spot({ inHome: false, savedAt: 1000 }), 1000), false);
    assert.equal(leftHomeSince(spot({ inHome: true, savedAt: 2000 }), 1000), false);
    assert.equal(leftHomeSince(spot({ savedAt: 2000 }), 1000), false);
    assert.equal(leftHomeSince('not json', 1000), false);
    assert.equal(leftHomeSince(null, 1000), false);
    assert.equal(leftHomeSince(spot({ inHome: false }), 0), false);
  });
});

describe('#906 the tab spot carries the home state into the next page', () => {
  function sessionScope() {
    const session = new Map();
    return {
      session,
      scope: {
        sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)), removeItem: (k) => session.delete(k) },
      },
    };
  }

  it('the location the store hands the boot says out of home, and is newer than the stored player state', () => {
    const { scope } = sessionScope();
    const playerState = JSON.stringify({ savedAt: 1_000, systems: { home: { owned: true, inHome: true } } });
    const stored = spot({ tsid: 'RH_HOME_INT', inHome: true, savedAt: 1_000 });
    // The page before walked out of the house; its saves stopped, but each spot it saved was left in the tab.
    assert.equal(leaveSpot({ scope, player: 3, location: spot({ inHome: false, savedAt: 5_000 }) }), true);
    assert.ok(newerSpot({ scope, player: 3, location: stored }));
    const store = createMultiplayerSaveStore({
      boot: { saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save', version: 4, entries: { playerState, location: stored }, player: { id: 3 } },
      scope: { ...scope, addEventListener() {}, document: { addEventListener() {} } },
      fetch: () => new Promise(() => {}),
      timers: { setTimeout: () => 0, clearTimeout() {} },
    });
    const location = store.get('location');
    assert.equal(JSON.parse(location).tsid, 'GA55645B8O528MI');
    assert.equal(leftHomeSince(location, savedAtOf({ playerState: store.get('playerState') })), true, 'the boot resumes on the street, not in the house');
    store.close();
  });
});

describe('#906 game.js', () => {
  it('every location entry a home owner saves carries inHome', () => {
    const fn = game.slice(game.indexOf('function savePlayerLocation('), game.indexOf('function loadPlayerLocation('));
    assert.match(fn, /\.\.\.\(homeState\.owned \? \{ inHome: homeState\.inHome === true \} : \{\}\),/);
  });

  it('the boot lets a newer spot out of home win before it decides to resume in the house', () => {
    const clear = game.indexOf("leftHomeSince(loadPlayerLocation(), savedAtOf({ playerState: storedPlayerSave }))) homeState.inHome = false;");
    const decide = game.indexOf('const resumeHomeAtBoot = homeState.owned && homeState.inHome;');
    assert.ok(clear > 0 && decide > clear, 'cleared just before resumeHomeAtBoot');
    assert.ok(game.indexOf('const storedPlayerSave = saveStore.get(PLAYER_STATE_STORAGE_KEY);') < clear);
  });
});
