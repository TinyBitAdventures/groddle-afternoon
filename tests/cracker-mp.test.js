/**
 * #1257 (G947): Glitchmas Crackers pulled between players online, the way Glitch did it
 * (items/glitchmas_cracker.js 146-222, 248-281, 330-351), settled by the realtime server's cracker.go.
 * The toy table it rolls is the game's own (tools/build-realtime-cracker.mjs); the pull, the grab, the
 * prizes and the ends run through features/cracker-mp-feature.js and features/seasons-feature.js here
 * on a fake engine and realtime client. Solo keeps the critters.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SERVER_DIR, skipWithoutServer, serverPath } from '../tools/repos.mjs';
import { crackerData } from '../tools/build-realtime-cracker.mjs';
import { CRACKER_MINE_TEXT, crackerMineLine } from '../public/js/cracker-mp.js?v=84a149d1';
import { CRACKER_HELP_TEXT, CRACKER_LIFT, CRACKER_PULL_MS, crackerOwnerId, crackerRole, crackerWho } from '../public/js/cracker-mp.js?v=84a149d1';
import { seasonsFeature } from '../public/js/features/seasons-feature.js?v=93eb3385';
import { crackerMpFeature } from '../public/js/features/cracker-mp-feature.js?v=b19ae7c7';
import { createInventory, addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';

const GSJS = join(GAME_DIR, '..', 'glitch-GameServerJS', 'items', 'glitchmas_cracker.js');

describe('the toy table the server rolls', { skip: skipWithoutServer }, () => {
  it('is the game\'s glitchmas_cracker drop table, current in the server repo', () => {
    const data = crackerData();
    assert.equal(data.rows.length, 20);
    assert.deepEqual(data.rows[0], { at: 13, items: [{ c: 'race_ticket', n: 1 }] });
    assert.deepEqual(data.rows.at(-1), { at: 100, items: [{ c: 'cubimal_package_2', n: 1 }] });
    assert.equal(readFileSync(serverPath('data', 'cracker.json'), 'utf8'), `${JSON.stringify(data)}\n`, 'run node tools/build-realtime-cracker.mjs');
  });

  it('the server keeps the source\'s words and timing', () => {
    const go = readFileSync(join(SERVER_DIR, 'cracker.go'), 'utf8');
    assert.match(go, /crackerPullMs\s+= 3167 \* time\.Millisecond/);
    assert.equal(CRACKER_PULL_MS, 3167);
    for (const line of ['You are already pulling a Glitchmas Cracker!', 'You got a joke from the Glitchmas Cracker. Happy Glitchmas!', ' got a prize from the Glitchmas Cracker!', ' got a joke from the Glitchmas Cracker!']) {
      assert.ok(go.includes(line), line);
      if (existsSync(GSJS)) assert.ok(readFileSync(GSJS, 'utf8').includes(line), `source: ${line}`);
    }
    if (existsSync(GSJS)) {
      const src = readFileSync(GSJS, 'utf8');
      assert.ok(src.includes(`txt: "${CRACKER_HELP_TEXT}"`));
      assert.ok(src.includes(`delta_y: -${CRACKER_LIFT}`));
      assert.ok(src.includes(`apiSetTimerX('crackerPull', ${CRACKER_PULL_MS}`));
    }
  });
});

describe('the wire helpers', () => {
  it('names players and roles', () => {
    assert.deepEqual(crackerWho({ id: 7, name: 'Ada' }), { id: 7, name: 'Ada' });
    assert.equal(crackerWho({ id: 0 }), null);
    assert.equal(crackerOwnerId({ owner: 7 }), 7);
    assert.equal(crackerOwnerId({ owner: { id: 9, name: 'Bo' } }), 9);
    assert.equal(crackerRole({ owner: { id: 1 }, helper: { id: 2 } }, 1), 'mine');
    assert.equal(crackerRole({ owner: { id: 1 }, helper: { id: 2 } }, 2), 'helping');
    assert.equal(crackerRole({ owner: { id: 1 }, helper: { id: 2 } }, 3), 'other');
    assert.equal(crackerRole({}, 3), null);
  });
});

/** A multiplayer page: the two features, a fake realtime client and the ledger's receipt book. */
function page({ mode = 'multiplayer', online = true } = {}) {
  const sent = [];
  const handlers = new Map();
  const owedFns = new Map();
  const client = {
    state: online ? 'online' : 'offline',
    street: 'GXMAS',
    me: { id: 1, name: 'Ada' },
    send(kind, payload) { sent.push({ kind, ...payload }); return true; },
    on(type, fn) { handlers.set(type, fn); return () => handlers.delete(type); },
    owed(kind, fn) { owedFns.set(kind, fn); return () => owedFns.delete(kind); },
  };
  const receipts = new Set();
  const data = {};
  const sounds = [];
  const activity = [];
  const counted = {};
  const features = [seasonsFeature, crackerMpFeature];
  const engine = {
    mode,
    inv: createInventory(),
    started: true,
    param: () => null,
    setData(k, v) { data[k] = v; },
    playSound(k) { sounds.push(k); },
    pushActivity(line) { activity.push(line); },
    achievement(counter, n) { counted[counter] = (counted[counter] || 0) + n; },
    save() {},
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') {
        if (receipts.has(args[0])) return false;
        receipts.add(args[0]);
        return true;
      }
      for (const f of features) {
        if (typeof f[hook] !== 'function') continue;
        const out = f[hook](...args);
        if (out != null) return out;
      }
      return null;
    },
  };
  seasonsFeature._reset();
  seasonsFeature.restore({}, null);
  crackerMpFeature.onTick(16, 0, engine);
  const pull = () => seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', engine);
  const emit = (kind, msg) => handlers.get(`msg:${kind}`)?.({ t: kind, ...msg });
  const owe = (kind, msg) => owedFns.get(kind)?.({ t: kind, oid: `${kind}:x`, ...msg });
  return { engine, client, sent, data, sounds, activity, counted, receipts, pull, emit, owe, handlers };
}

describe('online, the street\'s players help pull', () => {
  it('a pull goes to the server, waits for a player, and the toy comes with the cracker used up', () => {
    const p = page();
    addItem(p.engine.inv, 'glitchmas_cracker', 2);
    p.pull();
    assert.deepEqual(p.sent, [{ kind: 'cracker_pull' }]);
    assert.equal(p.data.crackerArt, 'waiting');
    assert.equal(p.activity.at(-1), 'You are waiting for somebody to help pull your Glitchmas Cracker.');
    // No critter pops it: only the server's grab does.
    seasonsFeature.onTick(16, Date.now() + 10_000, p.engine);
    assert.equal(p.data.crackerArt, 'waiting');
    assert.equal(seasonsFeature.packVerbs('glitchmas_cracker', p.engine).some((r) => r.id === 'stop_waiting'), true);
    p.emit('cracker_grab', { owner: { id: 1, name: 'Ada' }, helper: { id: 2, name: 'Bo' }, ms: 3167 });
    assert.equal(p.data.crackerArt, 'grab');
    assert.deepEqual(p.sounds, ['GLITCHMAS_CRACKER']);
    p.owe('cracker_toy', { id: 'x', items: [{ c: 'race_ticket', n: 1 }], helper: { id: 2, name: 'Bo' }, use: { op: 'use-00000000000000aa', c: 'glitchmas_cracker', n: 1, left: 0, spent: true }, text: 'Bo got a joke from the Glitchmas Cracker!' });
    assert.equal(countItem(p.engine.inv, 'glitchmas_cracker'), 1, 'one cracker used');
    assert.equal(countItem(p.engine.inv, 'race_ticket'), 1);
    assert.ok(p.receipts.has('use-00000000000000aa'));
    assert.equal(p.counted['glitchmas_cracker:opened'], 1);
    assert.equal(p.activity.at(-1), 'Bo got a joke from the Glitchmas Cracker!');
    assert.equal(p.data.crackerArt, 'none');
    p.emit('cracker_end', { owner: 1, why: 'popped' });
    // A second pull is free again.
    p.pull();
    assert.equal(p.sent.filter((s) => s.kind === 'cracker_pull').length, 2);
  });

  it('#1839: your own waiting cracker says another player pulls it, and a click on it says whether anyone is here to', () => {
    const p = page();
    const asked = [];
    const real = p.engine.query;
    p.engine.query = (hook, ...args) => { if (hook === 'crackerMpMine') asked.push(args[0]); return real(hook, ...args); };
    addItem(p.engine.inv, 'glitchmas_cracker', 1);
    p.pull();
    assert.equal(asked.length, 1, 'the words go up with your cracker');
    assert.match(CRACKER_MINE_TEXT, /Another player/);
    assert.match(crackerMineLine(0), /Nobody else is on this street/);
    assert.match(crackerMineLine(2), /Somebody else here has to click it/);
    for (const t of [CRACKER_MINE_TEXT, crackerMineLine(0), crackerMineLine(2)]) assert.doesNotMatch(t, /[—–]/);
    seasonsFeature.runPackVerb('glitchmas_cracker', 'stop_waiting', p.engine);
  });

  it('the helper sees the cracker, clicks once and gets the joke or fun fact', () => {
    const p = page();
    p.emit('cracker_offer', { owner: { id: 7, name: 'Cy' } });
    assert.deepEqual(crackerMpFeature.crackerMpShown().map((s) => [s.id, s.grabbed]), [[7, false]]);
    crackerMpFeature.crackerMpHelp(7, p.engine);
    crackerMpFeature.crackerMpHelp(7, p.engine);
    assert.deepEqual(p.sent, [{ kind: 'cracker_help', owner: 7 }], 'allow_multiple_clicks false');
    p.emit('cracker_grab', { owner: { id: 7, name: 'Cy' }, helper: { id: 1, name: 'Ada' } });
    assert.deepEqual(p.sounds, ['GLITCHMAS_CRACKER']);
    assert.equal(crackerMpFeature.crackerMpShown()[0].grabbed, true);
    p.owe('cracker_note', { id: 'x', c: 'glitchmas_cracker_factoid', owner: { id: 7, name: 'Cy' }, text: 'You got a joke from the Glitchmas Cracker. Happy Glitchmas!', prize: 'Cy got a prize from the Glitchmas Cracker!' });
    assert.equal(countItem(p.engine.inv, 'glitchmas_cracker_factoid'), 1);
    assert.equal(seasonsFeature.save().notes.at(-1).cls, 'glitchmas_cracker_factoid');
    assert.deepEqual(p.activity.slice(-2), ['You got a joke from the Glitchmas Cracker. Happy Glitchmas!', 'Cy got a prize from the Glitchmas Cracker!']);
    assert.equal(p.counted['glitchmas_cracker:opened'], 1);
    p.emit('cracker_end', { owner: 7, why: 'popped' });
    assert.equal(crackerMpFeature.crackerMpShown().length, 0);
  });

  it('a third player hears the grab but no sound, and the cracker goes when its puller walks away', () => {
    const p = page();
    p.emit('cracker_offer', { owner: { id: 7, name: 'Cy' } });
    p.emit('cracker_grab', { owner: { id: 7, name: 'Cy' }, helper: { id: 8, name: 'Dee' } });
    assert.deepEqual(p.sounds, []);
    p.emit('cracker_end', { owner: 7, why: 'popped' });
    p.emit('cracker_offer', { owner: { id: 9, name: 'Eve' } });
    p.emit('cracker_end', { owner: 9, why: 'left' });
    assert.equal(crackerMpFeature.crackerMpShown().length, 0);
  });

  it('stop waiting, a refused pull and an offline page end your own cracker', () => {
    const p = page();
    addItem(p.engine.inv, 'glitchmas_cracker', 1);
    p.pull();
    seasonsFeature.runPackVerb('glitchmas_cracker', 'stop_waiting', p.engine);
    assert.deepEqual(p.sent.map((s) => s.kind), ['cracker_pull', 'cracker_stop']);
    assert.equal(p.activity.at(-1), 'You put your Glitchmas Cracker away.');
    p.pull();
    p.emit('cracker_no', { code: 'no_item', text: "You don't have enough of that item." });
    assert.equal(p.data.crackerArt, 'none');
    assert.equal(p.activity.at(-1), "You don't have enough of that item.");
    // onPlayerExit: leaving the street ends it here (the server tells the street).
    p.pull();
    seasonsFeature.onStreetClear(p.engine);
    assert.equal(p.data.crackerArt, 'none');
    assert.equal(seasonsFeature.crackerOnlineWaiting(), null);
    p.pull();
    p.handlers.get('state')({ state: 'offline' });
    assert.equal(p.data.crackerArt, 'none');
    assert.equal(countItem(p.engine.inv, 'glitchmas_cracker'), 1, 'nothing used');
    p.client.state = 'offline';
    p.pull();
    assert.equal(p.activity.at(-1), 'Nobody can help pull it while you are offline.');
    assert.equal(p.sent.filter((s) => s.kind === 'cracker_pull').length, 4);
  });

  it('solo never asks the server (the critters help there)', () => {
    const p = page({ mode: 'solo' });
    addItem(p.engine.inv, 'glitchmas_cracker', 1);
    p.pull();
    assert.deepEqual(p.sent, []);
    assert.equal(p.activity.at(-1), 'You are waiting for somebody to help pull your Glitchmas Cracker.');
    seasonsFeature._reset();
  });
});
