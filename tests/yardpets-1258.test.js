/**
 * #1258 (Austin 2026-12-13): visitors see a player's animals wherever the owner keeps them. Besides
 * the home street, the back yard (the house's ground floor herd, RH_HOME_INT), the treehouse and its
 * yard (RH_HOME_TREE) and the apartment with its balcony (RH_HOME_APT) are shown to whoever may stand
 * there (groddle-afternoon-site src/HomeYard.php placeAnimalsView, backYardView; Neighbours::mayEnter
 * by place), each animal on the owner's walk (js/yard-wander.js), with the home street's visitor
 * verbs, named "b:a3", "t:a3", "p:a3" (the server's home_yard.go checks the visitor stands there:
 * home_yard_places_test.go). The owner's game applies them to that place's herd.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

import { PLACE_PREFIX, PLACE_STREET, applyYardAct, barePlaceAnswer, normalizeYardActs, normalizeYardView, placeOfId } from '../public/js/yard-verbs-mp.js?v=d396a0ff';
import { homeLiveParts } from '../public/js/home-live.js?v=40923b85';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const SECRET = 'yardpets-test-secret-yardpets-test-secret';

function php(classes, body) {
  const code = `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}
const b64 = (s) => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
const now = Math.floor(Date.now() / 1000);

const herd = (rows) => ({ features: { 'animal-husbandry': { animals: rows } } });
const pig = (id, x, extra = {}) => ({ id, classId: 'npc_piggy', x, homeX: x, state: { mood: 50 }, ...extra });
const chicken = (id, x) => ({ id, classId: 'npc_chicken', x, homeX: x, state: {} });
/** An owner with a Piggy on the street, a Piggy in the back yard and one upstairs, a Chicken in the treehouse yard, a Butterfly in the apartment. */
const ownerSave = {
  systems: { home: { owned: true }, features: { homes: { cult: { items: [] }, backYard: { items: [] } } } },
  world: {
    streets: {
      RH_HOME_EXT: herd([pig('a1', 900)]),
      RH_HOME_INT: herd([pig('a2', 300), pig('a5', 700, { floor: 1 })]),
      RH_HOME_TREE: herd([chicken('a1', 400)]),
      RH_HOME_APT: herd([{ id: 'a3', classId: 'npc_butterfly', x: 250, homeX: 260, state: {} }]),
    },
  },
};

describe('#1258 the site shows each place\'s animals to whoever stands there (HomeYard.php)', { skip: skipSite }, () => {
  const run = (body) => php(['HomePool', 'HomeYard', 'Neighbours'], `use Groddle\\Minn\\HomeYard as Y; use Groddle\\Minn\\Neighbours as N; $s = json_decode(${JSON.stringify(JSON.stringify(ownerSave))}); ${body}`);

  it('the back yard: the house\'s ground floor herd, named "b:"; an upper floor\'s stays the owner\'s', () => {
    const v = run(`echo json_encode(Y::backYardView(Y::rules(), $s, [], [], ${Date.now()}));`);
    assert.deepEqual(v.animals.map((a) => [a.id, a.classId, a.x, a.homeX]), [['b:a2', 'npc_piggy', 300, 300]]);
  });

  it('the treehouse and the apartment: their animals only, named "t:" and "p:", with my uses there', () => {
    const tree = run(`echo json_encode(Y::placeAnimalsView($s, 'treehouse', ['squeeze:t:a1' => 1, 'squeeze:a1' => 2]));`);
    assert.equal(tree.place, 'treehouse');
    assert.deepEqual(tree.animals.map((a) => [a.id, a.classId, a.x]), [['t:a1', 'npc_chicken', 400]]);
    assert.deepEqual(tree.mine, { 'squeeze:t:a1': 1 }, 'the street\'s Chicken a1 is another animal');
    for (const k of ['patches', 'rocks', 'nodes', 'sticks', 'machines']) assert.deepEqual(tree[k], [], k);
    const apt = run(`echo json_encode(Y::placeAnimalsView($s, 'apartment', []));`);
    assert.deepEqual(apt.animals.map((a) => [a.id, a.homeX]), [['p:a3', 260]]);
  });

  it('ids: animals, trees, rocks and nodes in room places (#1820, #1851), one prefix only', () => {
    const got = run(`echo json_encode([Y::validId('animal', 'b:a2'), Y::validId('animal', 't:a1'), Y::validId('animal', 'p:a3'), Y::validId('plot', 't:patch:0'), Y::validId('rock', 'p:rock:0'), Y::validId('node', 'p:node:dirt_pile:0'), Y::validId('animal', 't:b:a1'), Y::validId('animal', 'p:p:a1'), Y::placeOf('t:a1'), Y::placeOf('p:a3'), Y::bare('t:a1'), Y::bare('a1')]);`);
    assert.deepEqual(got, [true, true, true, true, true, true, false, false, 'treehouse', 'apartment', 'a1', 'a1']);
  });

  it('a visitor\'s squeeze in the treehouse is judged on the treehouse\'s Chicken, with the same limits and pool as the street\'s', () => {
    const judge = (id, uses = {}) => run(`$p = Y::placeOf(${JSON.stringify(id)}); echo json_encode(Y::judge(Y::rules(), Y::placeState($s, $p), [], Y::placeKeyed(json_decode(${JSON.stringify(JSON.stringify(uses))}, true), $p), [], 'animal', Y::bare(${JSON.stringify(id)}), 'squeeze', ${Date.now()}));`);
    const street = run(`echo json_encode(Y::judge(Y::rules(), $s, [], [], [], 'animal', 'a1', 'pet', ${Date.now()}));`);
    const ok = judge('t:a1');
    assert.equal(ok.pool, 'npc_chicken:squeeze');
    assert.equal(judge('t:a1', { 'squeeze:t:a1': 9 }).why, 'limit');
    // No Chicken in the apartment, and the back yard's a2 is a Piggy: gone.
    assert.equal(judge('p:a1').why, 'gone');
    assert.equal(judge('b:a2').why, 'gone');
    assert.equal(street.pool, 'npc_piggy:pet', 'the street\'s Piggy as before');
  });

  it('the door of each place: its own let-in proof, not another place\'s', () => {
    const may = (token, place) => run(`echo json_encode(N::mayEnterWith(7, 9, false, ${JSON.stringify(token)}, ${JSON.stringify(SECRET)}, ${now}, 'knock', ${JSON.stringify(place)}));`);
    const proof = (at) => sign({ k: 'house_in', sub: 9, o: 7, at, iat: now, exp: now + 600 });
    assert.equal(may(proof('treehouse'), 'treehouse'), true);
    assert.equal(may(proof('house'), 'treehouse'), false, 'a house let-in is not the treehouse\'s');
    assert.equal(may(proof('apartment'), 'apartment'), true);
    assert.equal(may(proof('treehouse'), 'house'), false);
    assert.equal(may(proof('house'), 'house'), true, 'the house as before');
  });
});

describe('#1258 the visitor\'s copy and the owner\'s game (js)', () => {
  it('a place\'s answer is bare for the copies, capped at the most a place holds', () => {
    const answer = { owner: 7, place: 'treehouse', animals: [{ id: 't:a1', classId: 'npc_chicken', x: 400, homeX: 400, state: {} }, { id: 'a9', classId: 'npc_chicken', x: 1, state: {} }], mine: { 'squeeze:t:a1': 1, 'squeeze:a1': 3 } };
    const bare = barePlaceAnswer(answer);
    assert.deepEqual(bare.animals.map((a) => a.id), ['a1'], 'an id without the place\'s prefix is not this place\'s');
    assert.deepEqual(bare.mine, { 'squeeze:a1': 1 });
    const view = normalizeYardView(bare);
    assert.deepEqual(view.animals.map((a) => [a.id, a.x]), [['a1', 400]]);
    assert.equal(barePlaceAnswer({ ...answer, place: 'street' }), null);
    const many = { owner: 7, place: 'apartment', animals: Array.from({ length: 30 }, (_, i) => ({ id: `a${i + 1}`, classId: 'npc_piggy', x: 100 + i, state: {} })) };
    assert.ok(normalizeYardView(many).animals.length >= 20, 'no street width caps an apartment\'s herd');
  });

  it('acts: each place\'s animal and Patch dig (#2241) reaches the owner as that place\'s', () => {
    const acts = normalizeYardActs([
      { id: 'yd-0000000000000001', kind: 'animal', target: 't:a1', verb: 'squeeze' },
      { id: 'yd-0000000000000002', kind: 'animal', target: 'p:a3', verb: 'massage' },
      { id: 'yd-0000000000000003', kind: 'animal', target: 'b:a2', verb: 'pet' },
      { id: 'yd-0000000000000004', kind: 'plot', target: 't:patch:0', verb: 'dig' },
      { id: 'yd-0000000000000005', kind: 'animal', target: 'a1', verb: 'pet' },
    ]);
    assert.deepEqual(acts.map((a) => [a.target, a.place ?? 'street']), [['a1', 'treehouse'], ['a3', 'apartment'], ['a2', 'yard'], ['patch:0', 'treehouse'], ['a1', 'street']]);
    assert.deepEqual(PLACE_STREET, { street: 'RH_HOME_EXT', yard: 'RH_HOME_INT', treehouse: 'RH_HOME_TREE', apartment: 'RH_HOME_APT' });
    assert.deepEqual(placeOfId('p:a3'), { place: 'apartment', id: 'a3' });
    assert.equal(PLACE_PREFIX.yard, 'b:');
    // The owner's treehouse Chicken takes the squeeze (applyYardAct on that place's herd).
    const animals = [{ id: 'a1', classId: 'npc_chicken', state: {} }];
    const changed = applyYardAct({ plots: {}, animals }, acts[0]);
    assert.equal(changed?.kind, 'animal');
    assert.equal(changed.row, animals[0]);
  });

  it('the owner\'s yard refresh carries the other places\' herds (not where each stands), and nothing new without them', () => {
    const save = { systems: { home: { owned: true }, features: {} }, world: { streets: JSON.parse(JSON.stringify(ownerSave.world.streets)) } };
    const parts = homeLiveParts(save);
    assert.deepEqual(Object.keys(parts.yard.places), ['RH_HOME_INT', 'RH_HOME_TREE', 'RH_HOME_APT']);
    assert.deepEqual(parts.yard.places.RH_HOME_INT.map((r) => r.id), ['a2'], 'the ground floor only');
    assert.equal(parts.yard.places.RH_HOME_TREE[0].x, undefined);
    const bare = { systems: { home: { owned: true }, features: {} }, world: { streets: { RH_HOME_EXT: ownerSave.world.streets.RH_HOME_EXT } } };
    assert.equal('places' in homeLiveParts(bare).yard, false);
  });
});
