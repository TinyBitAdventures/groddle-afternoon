/**
 * Report #831, Austin's ruling (2026-11-30): a visitor legally picked up a Spice Rack the owner had
 * left on their Tower floor (G1190: a stack on a Tower floor is everyone's, the first pickup wins, as
 * Glitch's takeable.js 29-44). The rules stay as Glitch; the owner is told once, the first time they
 * drop something for everyone on their own Tower floor, never a visitor, never in the house. What
 * really keeps the owner's things safe there, and what the line names: a cabinet (visitors reach a
 * Tower floor's boxes, never its cabinets, home-storage-feature visitPlace/where), and a shelf or
 * table (Glitch's house_lock, takeable.js 179-198: homes-feature's pack drag and Decoration Mode set
 * a stack on a piece as the owner's own; on the floor it is shared, home-floor-share.js).
 * Remembered per save (the character's, online: the drops-mp feature's save slice).
 * Run: node --test tests/tower-floor-hint-831.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as dropsMp from '../public/js/drops-mp.js?v=f442a7b0';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=towerhint831';

const { DROP_TEXT } = dropsMp;
const TABLE = { items: { cherry: { food: true }, spice_rack: {} }, untradeable: {} };
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function fakeClient() {
  const handlers = {};
  return {
    state: 'online',
    street: 'HOUSE_7',
    sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 30));

describe('#831: the Tower floor hint', () => {
  it('the line is plain, short and names what keeps things safe there (fails before)', () => {
    assert.equal(typeof DROP_TEXT.towerHint, 'string');
    assert.match(DROP_TEXT.towerHint, /^Visitors can pick up things left on your Tower floor\./);
    assert.match(DROP_TEXT.towerHint, /cabinet/);
    assert.match(DROP_TEXT.towerHint, /shelf or table/);
    assert.doesNotMatch(DROP_TEXT.towerHint, /—|–|\bwe\b/i, 'no dashes, no "we"');
    assert.ok(DROP_TEXT.towerHint.length <= 120, DROP_TEXT.towerHint.length);
  });

  it('towerHintDue: only the owner, only a Tower floor, only once (fails before)', () => {
    const { towerHintDue } = dropsMp;
    assert.equal(typeof towerHintDue, 'function');
    assert.equal(towerHintDue({ street: 'TOWER_7_0', ownHome: true }, false), true, 'the ground floor of the Tower');
    assert.equal(towerHintDue({ street: 'TOWER_7_4', ownHome: true }, false), true);
    assert.equal(towerHintDue({ street: 'TOWER_7_4', ownHome: true }, true), false, 'told already');
    assert.equal(towerHintDue({ street: 'TOWER_7_4', ownHome: false }, false), false, 'a visitor');
    for (const street of ['HOUSE_7', 'HOUSE_7_1', 'HOME_7', 'GA5157TDPC42IGK']) assert.equal(towerHintDue({ street, ownHome: true }, false), false, street);
    assert.equal(towerHintDue(null, false), false);
  });

  it('what the line says is how the game keeps things: a Tower floor\'s cabinets are the owner\'s alone, a piece\'s stack is not shared', () => {
    const storage = read('public/js/features/home-storage-feature.js');
    assert.match(storage, /a Tower floor's boxes too \(not its cabinets\)/);
    const game = read('public/game.js');
    assert.match(game, /On a shelf or table, or wherever the floor is\n   \* not shared \(solo, offline, a class the server does not carry\), it stays the owner's own decor\./);
  });
});

describe('#831 on the feature: told once, at your own Tower floor', () => {
  const client = fakeClient();
  const told = [];
  const said = [];
  let origin = { owner: 7, room: 'tower', floor: 1, houseX: 0, own: true };
  let saves = 0;
  const applied = new Set();
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'RH_HOME_INT',
    dropTsid: 'RH_HOME_TOWER_1',
    inv: { spice_rack: 20, cherry: 5 },
    player: { x: 500, y: 620 },
    query(hook, op) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeDropOrigin') return origin;
      if (hook === 'ledgerReceipt') {
        if (applied.has(op)) return false;
        applied.add(op);
        return true;
      }
      return null;
    },
    dropWorldStack: () => ({ ok: true }),
    redrawDroppedStacks: () => {},
    setData: () => {},
    toast: (line) => told.push(line),
    pushActivity: (line) => said.push(line),
    playSound: () => {},
    floatText: () => {},
    refreshPack: () => {},
    save: () => { saves += 1; },
  };
  let n = 0;
  async function dropHere(street) {
    client.street = street;
    assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'spice_rack', count: 1, x: 500, y: 620 }, engine), true, `shared at ${street}`);
    await tick();
    const sent = client.sent.at(-1)[1];
    n += 1;
    const op = `drop-00000000000008${String(n).padStart(2, '0')}`;
    client.emit('msg:ground_dropped', { op, ref: sent.ref, status: 'settled', stack: { id: op, c: 'spice_rack', n: 1, x: 500, y: 620, by: { id: 7, name: 'Ada' }, at: n } });
  }
  const hints = () => told.filter((l) => l === DROP_TEXT.towerHint).length;

  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    dropsMpFeature.init(engine);
    dropsMpFeature.restore(undefined, engine);
    dropsMpFeature.onTick(16, 0, engine);
    await tick();
  });
  after(() => {
    delete globalThis.document;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
    delete globalThis.groddleDrops;
  });

  it('a visitor\'s drop on someone\'s Tower floor and the owner\'s drop in their house tell nothing', async () => {
    origin = { owner: 7, room: 'tower', floor: 1, houseX: 0, own: false };
    await dropHere('TOWER_7_1');
    origin = { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
    engine.dropTsid = 'RH_HOME_INT';
    await dropHere('HOUSE_7');
    assert.equal(hints(), 0);
    assert.equal(dropsMpFeature.save(), undefined, 'nothing to remember yet');
  });

  it('the owner\'s first drop on their own Tower floor tells the line once and saves it (fails before)', async () => {
    origin = { owner: 7, room: 'tower', floor: 1, houseX: 0, own: true };
    engine.dropTsid = 'RH_HOME_TOWER_1';
    const before = saves;
    await dropHere('TOWER_7_1');
    assert.equal(hints(), 1, told.join(' | '));
    assert.ok(said.includes(DROP_TEXT.towerHint), 'in the activity too');
    assert.ok(saves > before, 'saved at once');
    assert.deepEqual(dropsMpFeature.save(), { towerHint: 1 });
    origin = { owner: 7, room: 'tower', floor: 2, houseX: 0, own: true };
    engine.dropTsid = 'RH_HOME_TOWER_2';
    await dropHere('TOWER_7_2');
    assert.equal(hints(), 1, 'once');
  });

  it('a save that was told stays told; solo keeps nothing', async () => {
    dropsMpFeature.restore({ towerHint: 1 }, engine);
    await dropHere('TOWER_7_2');
    assert.equal(hints(), 1);
    dropsMpFeature.restore(undefined, engine);
    assert.equal(dropsMpFeature.save(), undefined, 'a save never told');
    dropsMpFeature.restore({ towerHint: 1 }, { mode: 'solo' });
    assert.equal(dropsMpFeature.save(), undefined);
    dropsMpFeature.restore({ towerHint: 1 }, engine);
  });
});
