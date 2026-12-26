/**
 * I378 (#1043): released animals on the Quarter's lot blocks are the same for everyone online
 * (js/quarter-pets-mp.js, features/quarter-pets-mp-feature.js; the server side is
 * groddle-afternoon-server home_pets.go and its home_pets_test.go).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Display } from './fake-scene.js';
import {
  ackSent,
  connectPuts,
  copyState,
  keptCopies,
  otherOwners,
  ownPetRows,
  petBlockOf,
  petRowsKey,
  relayedVerb,
  visitorMay,
} from '../public/js/quarter-pets-mp.js?v=87a7d84f';
import { getGameDayKey } from '../public/js/game-day.js?v=7985047b';

const BLOCK = 'GQRMM1100BLOCK1';
const BLOCK2 = 'GQRME1100BLOCK1';

/** A game online on a street: a fake realtime client, the save's husbandry slots, a fresh feature. */
async function game(id, name, { street = BLOCK, slots = {}, tag = '' } = {}) {
  const { quarterPetsMpFeature: feature } = await import(`../public/js/features/quarter-pets-mp-feature.js?fresh=pets-${id}-${tag}`);
  const handlers = new Map();
  const client = {
    me: null,
    sent: [],
    on(kind, fn) { if (!handlers.has(kind)) handlers.set(kind, new Set()); handlers.get(kind).add(fn); return () => handlers.get(kind)?.delete(fn); },
    send(kind, payload) { this.sent.push({ kind, ...payload }); return true; },
    hear(kind, msg) { if (kind === 'hello') this.me = msg; for (const fn of handlers.get(kind === 'hello' ? 'hello' : `msg:${kind}`) || []) fn(msg); },
  };
  const data = {};
  const registered = [];
  const toasts = [];
  const world = { ...slots };
  const engine = {
    mode: 'multiplayer',
    PIXI: { AnimatedSprite: Display, Texture: { EMPTY: {} } },
    textures: {},
    entityLayer: new Display(),
    platforms: [{ x1: -5000, y1: -60, x2: 5000, y2: -60 }],
    player: { x: 0, y: -60 },
    groundY: -60,
    worldW: 6000,
    streetTsid: street,
    street: { tsid: street },
    register: (t) => { registered.push(t); return t; },
    unregister: (t) => { const i = registered.indexOf(t); if (i >= 0) registered.splice(i, 1); },
    setData: (k, v) => { data[k] = v; },
    save: () => {},
    toast: (text) => toasts.push(text),
    actingOn: () => false,
    visitedStreets: () => Object.keys(world),
    streetSlot: (fid, tsid) => {
      world[tsid] ||= {};
      world[tsid][fid] ||= {};
      return world[tsid][fid];
    },
    query: (k) => (k === 'realtimeClient' ? client : null),
  };
  feature.restore(undefined, engine);
  feature.init(engine);
  // Connected before this page's feature asked (its own puts wait for the next hello).
  client.me = { id, name };
  return { feature, engine, client, data, registered, toasts, world };
}

function herd(...animals) {
  return { 'animal-husbandry': { animals } };
}

const piggy = (id, x, name = '') => ({ id, classId: 'npc_piggy', x, homeX: x, state: name ? { userName: name } : {} });
const chicken = (id, x) => ({ id, classId: 'npc_chicken', x, homeX: x, state: {} });

describe('released animals on a lot block: the rows the server keeps', () => {
  it('only lot blocks, under either tsid prefix; never an apartment floor or a plain street', () => {
    assert.equal(petBlockOf(BLOCK), BLOCK);
    assert.equal(petBlockOf(`L${BLOCK.slice(1)}`), BLOCK);
    assert.equal(petBlockOf('GNV6EBBIS2V2JB8'), '');
    assert.equal(petBlockOf('GLI11TJJ7871GF3'), '');
    assert.equal(petBlockOf('RH_HOME_EXT'), '');
  });

  it('the save\'s ground-floor animals, cleaned as the server cleans them; the key ignores the walk', () => {
    const slot = { animals: [piggy('a2', 812.4, 'wilbur'), chicken('a10', 300), { ...piggy('a3', 50), floor: 1 }, { id: 'zz', classId: 'npc_piggy', x: 1 }, { id: 'a4', classId: 'npc_rook', x: 1 }, piggy('a2', 9)] };
    const rows = ownPetRows(slot);
    assert.deepEqual(rows, [{ id: 'a2', class: 'npc_piggy', x: 812, homeX: 812, name: 'wilbur' }, { id: 'a10', class: 'npc_chicken', x: 300, homeX: 300 }]);
    const walked = ownPetRows({ animals: slot.animals.map((a) => ({ ...a, x: a.x + 40 })) });
    assert.equal(petRowsKey(walked), petRowsKey(rows), 'x moves every frame as it walks; only the spot, id, class and name count');
  });

  it('a connect sends every block with animals and clears a block told before that has none now', () => {
    const own = new Map([[BLOCK, [{ id: 'a1', class: 'npc_piggy', x: 1, homeX: 1 }]]]);
    const puts = connectPuts(own, { [BLOCK2]: 'a1:npc_piggy:5:', RH_HOME_EXT: 'x' });
    assert.deepEqual(puts.find((p) => p.street === BLOCK).rows, own.get(BLOCK));
    assert.deepEqual(puts.find((p) => p.street === BLOCK2).rows, []);
    assert.ok(puts.every((p) => petBlockOf(p.street) === p.street), 'lot blocks only');
    assert.ok(puts.length >= 4 && puts.filter((p) => p.rows.length).length === 1, 'every lot block, empty ones clear');
    let sent = ackSent({}, BLOCK, own.get(BLOCK));
    assert.equal(sent[BLOCK], petRowsKey(own.get(BLOCK)));
    sent = ackSent(sent, BLOCK, []);
    assert.deepEqual(sent, {});
  });

  it('another owner\'s list: mine left out, bad rows dropped', () => {
    const msg = { owners: [{ id: 7, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 10, homeX: 12, name: 'wilbur' }, { id: 'a2', class: 'npc_rook', x: 1 }] }, { id: 9, name: 'Me', rows: [{ id: 'a1', class: 'npc_piggy', x: 1 }] }] };
    assert.deepEqual(otherOwners(msg, 9), [{ id: 7, name: 'Ada', rows: [{ id: 'a1', classId: 'npc_piggy', x: 10, homeX: 12, name: 'wilbur' }] }]);
  });

  it('keeps capitalized and G1207-punctuated names (and rejects HTML, control chars, punctuation-only, >32)', () => {
    const valid = [
      ['Sir Oinks', 'Sir Oinks'],
      ['Mr. Piggy', 'Mr. Piggy'],
      ["O'Malley", "O'Malley"],
      ['O\u2019Malley', "O'Malley"],
      ['El Jalapeno', 'El Jalapeno'],
      ['El Jalapeño', 'El Jalapeño'],
      ['El Jalapen\u0303o', 'El Jalapeño'],
      ['¡Hola, Señor Piña!', '¡Hola, Señor Piña!'],
      ['¿Qué tal?', '¿Qué tal?'],
      ['Café-au-Lait', 'Café-au-Lait'],
      ['Dr. Milkshake', 'Dr. Milkshake'],
      ["Mr. O'Malley", "Mr. O'Malley"],
      ['Wil-bur', 'Wil-bur'],
      ['  Dr. O\u2019Hare-Smythe  ', "Dr. O'Hare-Smythe"],
      ['A'.repeat(32), 'A'.repeat(32)],
    ];
    for (const [raw, want] of valid) {
      const own = ownPetRows({ animals: [piggy('a1', 100, raw)] });
      assert.equal(own[0].name, want, `ownPetRows should keep ${JSON.stringify(raw)}`);
      const seen = otherOwners({ owners: [{ id: 7, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 100, homeX: 100, name: raw }] }] }, 9);
      assert.equal(seen[0].rows[0].name, want, `otherOwners should keep ${JSON.stringify(raw)}`);
    }

    const rejected = [
      '<b>hi</b>',
      '<script>x</script>',
      'Sir\nOinks',
      'Sir\rOinks',
      'Sir\tOinks',
      'Sir\x00Oinks',
      'Sir\x07Oinks',
      "-'.",
      '¡!?',
      '...',
      'Oink \u{1F437}',
      '   ',
      'A'.repeat(33),
    ];
    for (const bad of rejected) {
      const own = ownPetRows({ animals: [piggy('a1', 100, bad)] });
      assert.equal('name' in own[0], false, `ownPetRows should drop ${JSON.stringify(bad)}`);
      const seen = otherOwners({ owners: [{ id: 7, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 100, homeX: 100, name: bad }] }] }, 9);
      assert.equal(seen[0].rows[0].name, '', `otherOwners should blank ${JSON.stringify(bad)}`);
    }
  });
});

describe('the migration: the save\'s animals reach the store once', () => {
  it('a connect puts the whole set; again and again it is the same set, so nothing doubles', async () => {
    const a = await game(1, 'Ada', { street: 'GLI10ELSEWHERE', slots: { [BLOCK]: herd(piggy('a1', 600, 'wilbur'), chicken('a2', 700)), GLI10ELSEWHERE: herd(piggy('a1', 50)) }, tag: 'mig' });
    a.client.hear('hello', { id: 1, name: 'Ada' });
    const puts = a.client.sent.filter((s) => s.kind === 'pets_put' && s.rows.length);
    assert.equal(puts.length, 1, 'only the lot block: a public street\'s animals stay the save\'s');
    assert.equal(puts[0].street, BLOCK);
    assert.deepEqual(puts[0].rows.map((r) => r.id), ['a1', 'a2']);
    a.client.hear('pets_put_ok', { street: BLOCK, n: 2 });
    assert.deepEqual(Object.keys(a.feature.save().sent), [BLOCK]);
    // A reconnect (or a reload) sends the same set: the server keeps it as it is (pets_put replaces).
    a.client.hear('hello', { id: 1, name: 'Ada' });
    const again = a.client.sent.filter((s) => s.kind === 'pets_put' && s.rows.length);
    assert.equal(again.length, 2);
    assert.deepEqual(again[1].rows, puts[0].rows);
    // Restored from the save, the next session knows what the store holds.
    const b = await game(1, 'Ada', { street: 'GLI10ELSEWHERE', slots: { [BLOCK]: herd() }, tag: 'mig2' });
    b.feature.restore(a.feature.save(), b.engine);
    b.client.hear('hello', { id: 1, name: 'Ada' });
    const clear = b.client.sent.filter((s) => s.kind === 'pets_put' && s.street === BLOCK);
    assert.deepEqual(clear, [{ kind: 'pets_put', street: BLOCK, rows: [] }], 'all set free since: the store is told, nothing left behind');
  });

  it('on the block, a new animal or a name sends the set again; walking does not', async () => {
    const slots = { [BLOCK]: herd(piggy('a1', 600)) };
    const a = await game(1, 'Ada', { slots, tag: 'own' });
    a.client.hear('hello', { id: 1, name: 'Ada' });
    a.client.hear('pets_put_ok', { street: BLOCK, n: 1 });
    a.feature.onStreetEnter({}, a.engine);
    const count = () => a.client.sent.filter((s) => s.kind === 'pets_put').length;
    const n0 = count();
    slots[BLOCK]['animal-husbandry'].animals[0].x = 680; // it walked
    a.feature.onTick(16, 0, a.engine);
    assert.equal(count(), n0);
    slots[BLOCK]['animal-husbandry'].animals.push(chicken('a2', 900));
    await new Promise((r) => setTimeout(r, 1100));
    a.feature.onTick(16, 0, a.engine);
    assert.equal(count(), n0 + 1);
    assert.deepEqual(a.client.sent.at(-1).rows.map((r) => r.id), ['a1', 'a2']);
  });
});

describe('two players on the block see the same animals; two owners side by side', () => {
  const list = { street: BLOCK, owners: [{ id: 1, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 600, homeX: 600, name: 'wilbur' }] }, { id: 2, name: 'Bo', rows: [{ id: 'a1', class: 'npc_chicken', x: 2600, homeX: 2600 }, { id: 'a2', class: 'npc_butterfly', x: 2700, homeX: 2700 }] }] };

  it('each page draws everyone else\'s, at the same places', async () => {
    const cy = await game(3, 'Cy', { tag: 'two-c' });
    const dee = await game(4, 'Dee', { tag: 'two-d' });
    for (const g of [cy, dee]) {
      g.feature.onStreetEnter({}, g.engine);
      g.client.hear('pets', list);
    }
    assert.equal(cy.data.petsShared.split(',').length, 3);
    // The walk (the Chicken's idle art needs a real Pixi, so the walk is checked on the Piggy and Butterfly).
    const walkers = { street: BLOCK, owners: [list.owners[0], { ...list.owners[1], rows: [list.owners[1].rows[1]] }] };
    for (const g of [cy, dee]) g.client.hear('pets', walkers);
    for (let i = 0; i < 30; i += 1) {
      cy.feature.onTick(16, 0, cy.engine);
      dee.feature.onTick(16, 0, dee.engine);
    }
    const at = (g) => g.registered.map((t) => `${t.quarterPet.owner}:${t.quarterPet.id}:${t.classId}@${Math.round(t.sprite.x / 20)}`).sort().join(',');
    assert.equal(at(cy), at(dee));
    assert.equal(cy.registered.find((t) => t.classId === 'npc_piggy').label, 'A Piggy Named wilbur');
  });

  it('an owner side by side sees the other\'s, never a copy of their own', async () => {
    const ada = await game(1, 'Ada', { tag: 'two-a' });
    ada.feature.onStreetEnter({}, ada.engine);
    ada.client.hear('pets', list);
    assert.deepEqual(ada.registered.map((t) => t.quarterPet.owner), [2, 2]);
    // Bo sets the Butterfly free: the next list has it gone.
    ada.client.hear('pets', { street: BLOCK, owners: [list.owners[0], { ...list.owners[1], rows: [list.owners[1].rows[0]] }] });
    assert.deepEqual(ada.registered.map((t) => t.classId), ['npc_chicken']);
    // Off the block: nothing drawn.
    ada.feature.onStreetClear(ada.engine);
    assert.equal(ada.registered.length, 0);
  });

  it('the owner offline: the server\'s list still has them, and they are drawn', async () => {
    const cy = await game(3, 'Cy', { tag: 'offline' });
    cy.client.hear('pets', list); // arrives before the street is in
    cy.feature.onStreetEnter({}, cy.engine);
    assert.equal(cy.registered.length, 3);
  });

  it('visitors see capitalized and punctuated pet names on the block', async () => {
    const cy = await game(3, 'Cy', { tag: 'named-g1207' });
    cy.feature.onStreetEnter({}, cy.engine);
    cy.client.hear('pets', {
      street: BLOCK,
      owners: [{
        id: 1,
        name: 'Ada',
        rows: [
          { id: 'a1', class: 'npc_piggy', x: 600, homeX: 600, name: 'Sir Oinks' },
          { id: 'a2', class: 'npc_chicken', x: 700, homeX: 700, name: "O'Malley" },
          { id: 'a3', class: 'npc_butterfly', x: 800, homeX: 800, name: 'Mr. Piggy' },
        ],
      }],
    });
    assert.deepEqual(
      cy.registered.map((t) => t.label),
      ['A Piggy Named Sir Oinks', "A Chicken Named O'Malley", 'A Butterfly Named Mr. Piggy'],
    );
  });
});

describe('what a visitor may do to someone else\'s animal', () => {
  it('the care verbs and a look; the owner\'s verbs are left off', () => {
    for (const v of ['pet', 'nibble', 'talk_to']) assert.ok(visitorMay('npc_piggy', v), v);
    for (const v of ['massage', 'milk']) assert.ok(visitorMay('npc_butterfly', v), v);
    assert.ok(visitorMay('npc_chicken', 'squeeze'));
    for (const v of ['name', 'rename', 'capture', 'hogtie', 'set_free', 'feed', 'incubate', 'squeeze']) assert.ok(!visitorMay('npc_piggy', v), v);
    assert.ok(!visitorMay('npc_chicken', 'incubate:egg_plain'));
    assert.equal(relayedVerb('npc_piggy', 'talk_to'), '');
    assert.equal(relayedVerb('npc_chicken', 'squeeze'), 'squeeze');
  });

  it('the menu and the run: a pet runs here and tells the block; a capture or a rename is refused', async () => {
    const cy = await game(3, 'Cy', { tag: 'verbs' });
    cy.feature.onStreetEnter({}, cy.engine);
    cy.client.hear('pets', { street: BLOCK, owners: [{ id: 1, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 600, homeX: 600 }] }] });
    const pig = cy.registered[0];
    const menu = cy.feature.decorateVerbs(pig, [{ id: 'pet' }, { id: 'nibble' }, { id: 'name' }, { id: 'capture' }, { id: 'feed' }, { id: 'talk_to' }]);
    assert.deepEqual(menu.map((v) => v.id), ['pet', 'nibble', 'talk_to']);
    assert.equal(cy.feature.runVerbOverride(pig, 'pet', cy.engine), null, 'the game\'s own verb runs on the copy');
    assert.deepEqual(cy.client.sent.at(-1), { kind: 'pets_act', owner: 1, id: 'a1', verb: 'pet' });
    assert.equal(cy.feature.runVerbOverride(pig, 'capture', cy.engine), true);
    assert.equal(cy.feature.runVerbOverride(pig, 'name', cy.engine), true);
    assert.equal(cy.toasts.at(-1), 'That one belongs to Ada.');
    assert.equal(cy.client.sent.filter((s) => s.kind === 'pets_act').length, 1);
    // Not someone else's: left to the game.
    assert.equal(cy.feature.decorateVerbs({ classId: 'npc_piggy' }, []), null);
    assert.equal(cy.feature.runVerbOverride({ classId: 'npc_piggy' }, 'capture', cy.engine), null);
  });

  it('daily limits are each player\'s: my uses on a copy are kept today, fresh the next game day', () => {
    const day1 = getGameDayKey(Date.UTC(2026, 11, 6, 12));
    const day2 = getGameDayKey(Date.UTC(2026, 11, 7, 12));
    const kept = {};
    const s = copyState(kept, '1:a1', 'npc_piggy', '', day1);
    s.petUsesToday = 1;
    kept['1:a1'] = s;
    assert.equal(copyState(kept, '1:a1', 'npc_piggy', '', day1).petUsesToday, 1);
    assert.deepEqual(Object.keys(keptCopies(kept, day1)), ['1:a1']);
    assert.deepEqual(keptCopies(kept, day2), {});
    assert.equal(copyState(kept, '1:a1', 'npc_piggy', '', day2).petUsesToday || 0, 0);
  });

  it('someone else\'s pet plays here too', async () => {
    const cy = await game(3, 'Cy', { tag: 'acted' });
    cy.feature.onStreetEnter({}, cy.engine);
    cy.client.hear('pets', { street: BLOCK, owners: [{ id: 1, name: 'Ada', rows: [{ id: 'a1', class: 'npc_piggy', x: 600, homeX: 600 }] }] });
    cy.client.hear('pets_acted', { street: BLOCK, owner: 1, id: 'a1', verb: 'nibble', by: 4 });
    assert.equal(cy.data.petsLast, 'acted:1:a1:nibble');
  });
});

describe('someone else\'s animals are their owner\'s business here', () => {
  it('the mood feature leaves them out of hunger walks and crowds (a neighbour\'s herd never sends yours away)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../public/js/features/animal-mood-feature.js', import.meta.url), 'utf8');
    const body = (name) => src.slice(src.indexOf(`function ${name}(`), src.indexOf('\n}\n', src.indexOf(`function ${name}(`)));
    assert.match(body('livePiggies'), /!t\.quarterPet/);
    assert.match(body('crowdAnimals'), /!t\.quarterPet/);
  });
});
