/**
 * #1193 (Austin 2026-12-11): the Rube keeps Glitch's two limits on a street entry (GSJS locations/inc_npcs.js
 * location_spawns 3-43, run from onPlayerEnter at location.js 466):
 * - while the player smuggles (the dont_get_caught buff) the smuggling branch runs instead, so no Rube;
 * - `this.getNumActivePlayers() <= 8`: no Rube on a street with more than 8 players (counting you).
 * Online counts the street's players from the server's roster for the new street; solo is 1. The lure
 * (Essence of Rubeweed, tryRubeLure 104-127) is not location_spawns and keeps neither limit.
 *
 * Run: node --test tests/rube-limits-1193.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUBE_MAX_STREET_PLAYERS, RUBE_SMUGGLING_BUFF, createRubeState, rubeEntryCheck } from '../public/js/rube.js?v=a09bd964';
import { streetPlayersOnEntry } from '../public/js/features/rube-feature.js?v=67b053cc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const CATALOG = JSON.parse(readFileSync(join(root, 'assets/content/rube-catalog.json'), 'utf8')).items;
const HOUR = 3600_000;
const ctx = { street: { hubId: '58' }, inv: { cherry: 3 }, catalog: CATALOG, now: 10 * HOUR };
const always = () => 0;

describe('#1193 the Rube: no more than 8 on the street', () => {
  it('8 players: he may come; 9: he does not', () => {
    assert.equal(RUBE_MAX_STREET_PLAYERS, 8);
    assert.equal(rubeEntryCheck(createRubeState(), { ...ctx, players: 8 }, always).spawn, true);
    assert.deepEqual(rubeEntryCheck(createRubeState(), { ...ctx, players: 9 }, always), { spawn: false, reason: 'crowd' });
    assert.equal(rubeEntryCheck(createRubeState(), { ...ctx, players: 40 }, always).reason, 'crowd');
  });

  it('solo (no count given) is one player', () => {
    assert.equal(rubeEntryCheck(createRubeState(), ctx, always).spawn, true);
  });

  it('the lure still brings him to a crowded street', () => {
    assert.equal(rubeEntryCheck(createRubeState(), { ...ctx, players: 12, lure: true }, () => 0.9).spawn, true);
  });
});

describe('#1193 the Rube: not while smuggling', () => {
  it('the dont_get_caught buff keeps him away', () => {
    assert.equal(RUBE_SMUGGLING_BUFF, 'dont_get_caught');
    assert.deepEqual(rubeEntryCheck(createRubeState(), { ...ctx, smuggling: true }, always), { spawn: false, reason: 'smuggling' });
    assert.equal(rubeEntryCheck(createRubeState(), { ...ctx, smuggling: false }, always).spawn, true);
  });

  it('the feature passes the buff and the count to the entry check', () => {
    const src = readFileSync(join(root, 'js/features/rube-feature.js'), 'utf8');
    assert.match(src, /smuggling: Boolean\(engine\.hasBuff\?\.\(RUBE_SMUGGLING_BUFF\)\),\n\s+players,/);
    assert.match(src, /Promise\.all\(\[loadCatalog\(\), streetPlayersOnEntry\(engine\)\]\)/);
  });
});

describe('#1193 counting the street\'s players', () => {
  it('solo is 1', async () => {
    assert.equal(await streetPlayersOnEntry({ mode: 'solo', query: () => null }), 1);
  });

  it('online before the socket is up: waits for the client and the street\'s roster', async () => {
    const client = fakeClient('', 0);
    client.state = 'connecting';
    let ready = null;
    const got = streetPlayersOnEntry({ mode: 'multiplayer', query: () => ready }, { waitMs: 2000, pollMs: 5 });
    await new Promise((r) => setTimeout(r, 20));
    ready = client;
    await new Promise((r) => setTimeout(r, 20));
    client.state = 'online';
    client.roster('GA_FIRST', 3);
    assert.equal(await got, 3);
  });

  it('online with no roster at all: 1 after the wait', async () => {
    assert.equal(await streetPlayersOnEntry({ mode: 'multiplayer', query: () => null }, { waitMs: 20, pollMs: 5 }), 1);
  });

  function fakeClient(street, here) {
    const fns = new Set();
    return {
      state: 'online',
      street,
      here,
      on(type, fn) { if (type === 'roster') fns.add(fn); return () => fns.delete(fn); },
      roster(s, n) { this.street = s; this.here = n; for (const fn of [...fns]) fn({ street: s }); },
      get listening() { return fns.size; },
    };
  }

  it('online: waits for the new street\'s roster and counts everyone on it, you included', async () => {
    const client = fakeClient('GA_OLD', 2);
    const got = streetPlayersOnEntry({ query: (k) => (k === 'realtimeClient' ? client : null) }, { waitMs: 2000 });
    client.roster('GA_OLD', 3); // a late arrival on the street just left does not count
    client.roster('GA_NEW', 10);
    assert.equal(await got, 10);
    assert.equal(client.listening, 0, 'stops listening');
  });

  it('online, the same street again: counts what the client has after the wait', async () => {
    const client = fakeClient('GA_SAME', 4);
    assert.equal(await streetPlayersOnEntry({ query: () => client }, { waitMs: 20 }), 4);
  });
});
