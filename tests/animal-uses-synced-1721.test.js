/**
 * #1721: the page's own count of an animal's uses today can fall behind the realtime server's (a
 * reload from a save that is behind, another device). The server says this player's count in its
 * answers ("uses") and its snapshot ("used"), and the page takes it, so the verb greys on time.
 * The server is stood in for with tendCreature's rules: uses per player per day, limit 5 at AK VI+.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { streetObjectsFeature as F } from '../public/js/features/street-objects-feature.js?v=775f031f';
import { createAnimalState } from '../public/js/animals.js?v=d5edaebc';
import { applyKinshipUses, performAnimalKinship, quoteAnimalKinship } from '../public/js/animal-kinship.js?v=9cfb4177';
import { createPlayerSave } from '../public/js/player-save.js?v=2a40fd3a';
import { createStreetCopy, gameDayIndex, noteAnswerUses, takeObjs, usedToday } from '../public/js/street-objects.js?v=bd510eeb';

const SKILLS = [1, 2, 3, 4, 5, 6, 7].map((n) => `animalkinship_${n}`);
const LINE = 'You can only squeeze this Chicken 5 times per game day.';

function page(server, seed = {}) {
  const ears = new Map();
  const client = {
    state: 'online', wanted: 'GSTREET', me: { id: 1 },
    on(t, fn) { if (!ears.has(t)) ears.set(t, []); ears.get(t).push(fn); return () => {}; },
    send(t, m = {}) { if (t === 'obj_act' && m.verb === 'squeeze') server.act(client, m); return true; },
    emit(t, d) { for (const fn of ears.get(t) || []) fn(d); },
  };
  const chicken = { classId: 'npc_chicken', classIndex: 0, label: 'Chicken', state: createAnimalState('npc_chicken', seed) };
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: 'GSTREET', inv: {}, pc: { energy: 500, mood: 100, imaginationUpgrades: [] },
    learnedSkills: SKILLS, interactables: [chicken], toasts: [], data: {},
    activeBuffIds: () => [], setData(k, v) { this.data[k] = String(v); }, toast(l) { this.toasts.push(l); },
    pushActivity() {}, playSound() {}, say() {}, save() {}, query: (h) => (h === 'realtimeClient' ? client : null),
    executeVerb(t, v) {
      if (F.runVerbOverride(t, v, engine) !== null) return;
      performAnimalKinship(t.state, t.classId, v, { pc: engine.pc, inv: engine.inv, learned: SKILLS, rng: () => 0.99 });
    },
  };
  F._reset();
  F.onTick(16, 0, engine);
  client.emit('roster', { street: 'GSTREET', players: [] });
  client.emit('msg:objs', server.snapshot());
  F.onTick(16, 0, engine);
  return {
    engine, chicken,
    squeeze() { engine.executeVerb(chicken, 'squeeze'); F.onTick(16, 0, engine); },
    offered: () => quoteAnimalKinship(chicken.state, 'npc_chicken', 'squeeze', { pc: engine.pc, inv: engine.inv, learned: SKILLS }).ok,
  };
}
function makeServer({ tellsUses = true } = {}) {
  let uses = 0;
  const obj = () => ({ id: 'chicken:0', lag: 0, hold: 0, ...(uses ? { sq: uses } : {}) });
  return {
    get uses() { return uses; },
    snapshot: () => ({ t: 'objs', street: 'GSTREET', snap: true, creatures: true, animals: ['chicken:0'], now: Date.now(), objs: uses ? [obj()] : [], ...(tellsUses && uses ? { used: { 'chicken:0': { squeeze: uses } }, usedDay: gameDayIndex() } : {}) }),
    act(client, m) {
      if (uses >= 5) return client.emit('msg:obj_no', { t: 'obj_no', req: m.req, id: m.id, verb: 'squeeze', code: 'daily_limit', message: LINE, ...(tellsUses ? { uses, limit: 5 } : {}), now: Date.now(), obj: obj() });
      const before = obj();
      uses += 1;
      return client.emit('msg:obj_ok', { t: 'obj_ok', req: m.req, id: m.id, verb: 'squeeze', now: Date.now(), roll: 0.1, success: true, uses, limit: 5, before, obj: obj() });
    },
  };
}
const reloadSave = (state) => {
  const world = { animals: { 'GSTREET:npc_chicken:0': { classId: 'npc_chicken', state } }, streets: {} };
  const save = JSON.parse(JSON.stringify(createPlayerSave({ inventory: {}, player: {}, systems: {}, world, savedAt: 1 })));
  return save.world.animals['GSTREET:npc_chicken:0'].state;
};

it('control: no reload, the fifth squeeze greys the verb', () => {
  const s = makeServer(); const p = page(s);
  for (let i = 0; i < 5; i += 1) p.squeeze();
  assert.equal(s.uses, 5); assert.equal(p.engine.inv.grain, 25); assert.equal(p.offered(), false);
});
it('control: a reload whose save landed keeps the count (the save format carries it)', () => {
  const s = makeServer(); const a = page(s);
  for (let i = 0; i < 4; i += 1) a.squeeze();
  const b = page(s, reloadSave(a.chicken.state));
  b.squeeze();
  assert.equal(b.offered(), false);
});
for (const lost of [1, 4]) {
  it(`#1721: the reload's save is ${lost} squeeze(s) behind; the fifth squeeze must grey the verb`, () => {
    const s = makeServer(); const a = page(s);
    let saved = {};
    for (let i = 0; i < 4; i += 1) { if (i === 4 - lost) saved = reloadSave(a.chicken.state); a.squeeze(); }
    const b = page(s, saved);
    b.squeeze();
    assert.equal(s.uses, 5, 'the server counted five');
    assert.equal(b.offered(), false, `page counts ${b.chicken.state.squeezeUsesToday} of 5 and still offers Squeeze (obj_ok said uses 5)`);
  });
}
it('#1721: the refusal itself must grey the verb', () => {
  const s = makeServer(); const a = page(s);
  for (let i = 0; i < 5; i += 1) a.squeeze();
  const b = page(s, {});
  b.squeeze(); b.squeeze();
  assert.equal(b.engine.inv.grain || 0, 0);
  assert.equal(b.offered(), false, 'refused for the day, still offered');
});

it("a server from before (no \"used\"): the refusal's line alone changes nothing it did not say", () => {
  const s = makeServer({ tellsUses: false }); const a = page(s);
  for (let i = 0; i < 5; i += 1) a.squeeze();
  assert.equal(a.offered(), false, 'the page still counts its own');
});

it('the street copy keeps the count for that day only, for animals only, and never lowers the page', () => {
  const now = Date.now();
  const copy = createStreetCopy();
  takeObjs(copy, { street: 'S', snap: true, objs: [], used: { 'chicken:0': { squeeze: 3, 'x y': 2 }, 'rock:1': { mine: 4 }, 'pig:2': { nibble: 'x' } }, usedDay: gameDayIndex(now) }, now);
  assert.deepEqual(usedToday(copy, 'chicken:0', now), { squeeze: 3 });
  assert.deepEqual([usedToday(copy, 'rock:1', now), usedToday(copy, 'pig:2', now)], [{}, {}]);
  assert.deepEqual(usedToday(copy, 'chicken:0', now + 4 * 3600 * 1000), {}, 'a new game day');
  noteAnswerUses(copy, { id: 'butterfly:1', verb: 'massage', uses: 1 }, now);
  assert.deepEqual(usedToday(copy, 'butterfly:1', now), { massage: 1 });
  const hen = createAnimalState('npc_chicken', { squeezeUsesToday: 4 });
  assert.equal(applyKinshipUses(hen, 'npc_chicken', 'squeeze', 2).squeezeUsesToday, 4);
  assert.equal(applyKinshipUses(hen, 'npc_chicken', 'squeeze', 5).squeezedToday, 5);
});

it('a butterfly massaged before the reload can be milked, and a nibbled Piggy is done for the day', () => {
  const ctx = { pc: { energy: 500 }, inv: { butterfly_lotion: 1 }, learned: ['animalkinship_1', 'animalkinship_2'] };
  const fly = createAnimalState('npc_butterfly', {});
  assert.equal(quoteAnimalKinship(fly, 'npc_butterfly', 'milk', ctx).ok, false);
  applyKinshipUses(fly, 'npc_butterfly', 'massage', 1);
  assert.equal(quoteAnimalKinship(fly, 'npc_butterfly', 'milk', ctx).ok, true);
  const pig = createAnimalState('npc_piggy', { petUsesToday: 1 });
  applyKinshipUses(pig, 'npc_piggy', 'nibble', 9);
  assert.equal(quoteAnimalKinship(pig, 'npc_piggy', 'nibble', ctx).reason, 'daily_limit');
});
