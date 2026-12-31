/**
 * Austin 2026-12-31: a race challenge that asks everybody online (js/race-calls.js, features/races-feature.js,
 * the server's race_everybody.go): the line in Global Chat, who may join from another street, the setting that
 * turns the lines off, and that an older server never sees any of it.
 * Run: node --test tests/race-calls.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { racesFeature } from '../public/js/features/races-feature.js?v=9216a083';
import { RACE_CALL_TEXT, createRaceCalls, farJoinBlock, raceCallLine, raceCalls } from '../public/js/race-calls.js?v=280f679d';
import { gameLinkSegments } from '../public/js/chat-game-links.js?v=458cf8ed';
import { SYNCED_PREF_KEYS } from '../public/js/synced-prefs.js?v=eb00fe3b';

const TICKET = 'race_ticket_canyon_run';
function client(raceAll) {
  const handlers = new Map();
  return {
    state: 'online', street: 'GA5', me: { id: 7, raceAll }, players: [], sent: [],
    on(t, fn) { handlers.set(t, [...(handlers.get(t) || []), fn]); },
    send(t, p) { this.sent.push({ t, ...p }); return true; },
    fire(t, m) { for (const fn of handlers.get(t) || []) fn(m); },
  };
}
const c = client(true);
const engine = {
  mode: 'multiplayer', inv: {}, pc: { currants: 0 }, player: { x: 1, y: 2 }, streetTsid: 'GA5', said: [], toasts: [], buffs: new Set(), held: false, home: false, hidden: 0,
  query(hook, id) { return hook === 'realtimeClient' ? c : hook === 'realtimeHidden' ? id === this.hidden : null; },
  social: { push: (tab, line) => { engine.said.push([tab, line.text]); return true; } },
  toast(t) { this.toasts.push(t); }, updateHud() {}, save() {}, setData() {}, pushActivity() {}, prompt: () => 'p1', removePrompt() {}, playSound() {},
  transientInstance() { return this.held; }, homeContext() { return { inHome: this.home }; }, travelGate: () => ({ ok: true }), hasBuff(b) { return this.buffs.has(b); },
};
const verb = () => racesFeature.packVerbs(TICKET, engine)[0];

test('the line names the race and links Join to the challenger', () => {
  const line = raceCallLine({ from: { id: 9, name: 'Fern Dapple' }, title: 'Canyon Run' });
  const link = gameLinkSegments(line).find((s) => s.link);
  assert.equal(link.text, 'Join');
  assert.deepEqual([link.link.kind, link.link.id], ['race_accept', '9']);
  assert.match(line, /^Fern Dapple is asking everybody for a race: Canyon Run\. /);
  for (const bad of [null, {}, { from: { id: 0, name: 'A' }, title: 'x' }, { from: { id: 2, name: '' }, title: 'x' }]) assert.equal(raceCallLine(bad), '');
  for (const t of Object.values(RACE_CALL_TEXT)) assert.doesNotMatch(t, /[–—]|Glitch/);
});

test('nobody is fetched from where a trip would lose something', () => {
  assert.equal(farJoinBlock({}), '');
  assert.equal(farJoinBlock({ gate: { ok: true } }), '');
  assert.equal(farJoinBlock({ dead: true, held: true }), RACE_CALL_TEXT.dead);
  for (const k of ['held', 'home']) assert.equal(farJoinBlock({ [k]: true }), RACE_CALL_TEXT.place);
  assert.equal(farJoinBlock({ smuggling: true }), RACE_CALL_TEXT.smuggling);
  assert.equal(farJoinBlock({ rooked: true }), RACE_CALL_TEXT.rooked);
  assert.equal(farJoinBlock({ gate: { ok: false, msg: 'Pooped.' } }), 'Pooped.');
});

test('the setting is on unless turned off, and follows the character', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const s = createRaceCalls({ storage });
  assert.equal(s.get(), true);
  assert.equal(s.offered(), false, 'no row in Settings until a server takes calls');
  s.set(false);
  assert.equal(createRaceCalls({ storage }).get(), false);
  assert.ok(SYNCED_PREF_KEYS.includes('groddle.raceCalls'));
});

test('a call is one line in Global Chat, and Join asks the server from any street', () => {
  racesFeature.onTick(16, 0, engine); // attaches
  assert.equal(raceCalls.offered(), true);
  const call = (id) => c.fire('msg:race_call', { from: { id, name: 'Fern' }, course: 'canyon_run', title: 'Canyon Run', timeout: 60 });
  engine.hidden = 5;
  call(5);
  raceCalls.set(false);
  call(6);
  raceCalls.set(true);
  call(7); // your own
  assert.deepEqual(engine.said, [], 'blocked, turned off, or your own: nothing');
  call(9);
  assert.equal(engine.said.length, 1);
  assert.equal(engine.said[0][0], 'global');
  assert.equal(racesFeature.acceptRaceChallenge(6, engine), false);
  assert.equal(engine.toasts.at(-1), RACE_CALL_TEXT.over);
  engine.buffs.add('dont_get_caught');
  assert.equal(racesFeature.acceptRaceChallenge(9, engine), false);
  assert.equal(engine.toasts.at(-1), RACE_CALL_TEXT.smuggling);
  engine.buffs.clear();
  engine.held = true;
  assert.equal(racesFeature.acceptRaceChallenge(9, engine), false);
  engine.held = false;
  assert.deepEqual(c.sent, []);
  assert.equal(racesFeature.acceptRaceChallenge(9, engine), true, 'the line still works after a refusal');
  assert.deepEqual(c.sent, [{ t: 'race_accept', from: 9 }]);
  c.fire('msg:race_refused', { why: 'gone', text: 'That challenge is over.' });
});

test('an older server: Activate is as it was, and alone it is off', () => {
  assert.equal(verb().enabled, true, 'alone, but everybody can be asked');
  c.me.raceAll = false;
  assert.equal(verb().enabled, false);
  c.players.push({ id: 8 });
  engine.inv = { [TICKET]: 1 };
  c.sent.length = 0;
  racesFeature.runPackVerb(TICKET, 'activate', engine);
  assert.equal(c.sent.length, 1, 'no window');
  assert.equal('everybody' in c.sent[0], false);
});

test('the window starts with the box empty', () => {
  const src = readFileSync(new URL('../public/js/ui/race-ticket-window.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /checked: |checked = true|innerHTML/);
});
