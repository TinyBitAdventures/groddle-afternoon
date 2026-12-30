/**
 * Austin's marked ideas, 2026-12-30: a race ticket says how many players its game needs (I1255), the phone
 * Menu starts with Back to Ur while you are home, in a tower or visiting (I1281), and the Map's Places list
 * hints at the three hidden floors (I1244). A full shrine asks what you would like (I594), and a card counts the work
 * on a project (I956).
 *
 * Run: node --test tests/dec30-ideas.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as races from '../public/js/races.js?v=0e90e773';
import * as floors from '../public/js/hidden-floors.js?v=4897818e';
import * as places from '../public/js/map-places.js?v=0c0a15a6';
import { isNonCountingStreet } from '../public/js/exploration.js?v=ca6cca23';
import { MENU_ROWS, MODERN_MENU_ROWS, backRowFor } from '../public/js/ui/topbar.js?v=036c984f';
import { SHRINE_CHOICE_MIN_SEC, shrineAsks, shrineChoiceRows } from '../public/js/ui/shrine-choice.js?v=084c28b7';
import { syncWorkCard, workCardWords } from '../public/js/ui/work-card.js?v=3d2bbc16';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const SERVER = join(root, '../groddle-afternoon-server');

describe('I1255: players per ticket', () => {
  it('four for the Game of Crowns, two for every other ticket the Dispenser sells and the plain one', () => {
    for (const row of races.RACE_STORE_ITEMS) assert.equal(races.ticketPlayers(row.classTsid), row.classTsid === 'race_ticket_it_game' ? 4 : 2, row.label);
    assert.equal(races.ticketPlayers('race_ticket'), 2);
    for (const cls of ['race_ticket_dispenser', 'drink_ticket', '', null]) assert.equal(races.ticketPlayers(cls), 0);
  });
  it('the words count everyone, then only the others', () => {
    assert.equal(races.ticketPlayersLabel('race_ticket_it_game'), '4 players');
    assert.equal(races.ticketPlayersLine('race_ticket_it_game'), 'Needs 4 players: you and 3 others on this street.');
    assert.equal(races.ticketPlayersLine('race_ticket_space_race'), 'Needs 2 players: you and 1 other on this street.');
    assert.equal(races.ticketPlayersLine('banana'), '');
  });
  it('the server fills a game with the same numbers', { skip: !existsSync(SERVER) && 'no server repo beside' }, () => {
    const go = readFileSync(join(SERVER, 'races.go'), 'utf8') + readFileSync(join(SERVER, 'crowns.go'), 'utf8');
    assert.match(go, /it_game: min_players 4/);
    assert.match(go, /min_players 2, max_players 2/);
  });
});

describe('I1281: the phone Menu\'s Back to Ur', () => {
  it('names the street it leads to, and is not there out in Ur', () => {
    assert.equal(backRowFor(null), null);
    assert.deepEqual(backRowFor({ tsid: 'GX', label: 'Hechey Track', hubName: 'Groddle Forest', go() {} }), { name: 'Back to Ur', detail: 'Hechey Track, Groddle Forest' });
    assert.deepEqual(backRowFor({ tsid: 'GX', label: 'Gentle Island', hubName: 'Gentle Island', back: 'Back to Gentle Island' }), { name: 'Back to Gentle Island', detail: 'Gentle Island' });
  });
  it('is the Menu\'s first row, and never locked behind a window', () => {
    const first = Object.entries(MODERN_MENU_ROWS).filter(([, r]) => r.section === 'm-study').sort((a, b) => a[1].rank - b[1].rank)[0][0];
    assert.equal(first, 'menu-back-btn');
    assert.equal(MENU_ROWS['menu-back-btn'].group, 'now');
    assert.doesNotMatch(read('public/js/window-gate.js'), /menu-back-btn/);
  });
});

describe('I1244: the hidden floors in the Places list', () => {
  const data = JSON.parse(read('public/assets/content/map-places.json'));
  const rows = Object.values(data.hubs).flat().filter((r) => r.what.includes(places.HIDDEN_FLOOR));
  it('three, each in its own region and last there', () => {
    assert.deepEqual(rows.map((r) => r.tsid).sort(), [floors.LOST_FLOOR_TSID, floors.FORGOTTEN_FLOOR_TSID, floors.MISSING_FLOOR_TSID].sort());
    for (const hub of [floors.LOST_FLOOR_HUB.hubId, floors.MISSING_FLOOR_HUB.hubId, '97']) assert.equal(data.hubs[hub].at(-1).what[0], places.HIDDEN_FLOOR, hub);
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.tsid, r.entry])), { [floors.LOST_FLOOR_TSID]: floors.GOORSH_GAM_TSID, [floors.FORGOTTEN_FLOOR_TSID]: floors.ODENA_ODES_TSID, [floors.MISSING_FLOOR_TSID]: floors.ILMENSKIE_TSID });
  });
  it('the hint names no street and gives nothing away when pressed', () => {
    for (const r of rows) {
      const hint = places.mapPlaceHint(r);
      assert.equal(hint, r.hint);
      assert.ok(!hint.includes(r.entryName) && !/[—–]/.test(hint), hint);
      assert.equal(places.mapPlaceHintNamesStreet(r), false);
    }
  });
  it('a visit ticks it, and no badge counts it', () => {
    for (const r of rows) {
      assert.equal(places.mapPlaceVisited(r, new Set([r.tsid])), true);
      assert.equal(isNonCountingStreet(r.tsid), true);
    }
    assert.match(read('public/game.js'), /find: row\.entry \|\| row\.tsid/);
  });
});

describe('I594: a full shrine asks, while you are learning something', () => {
  const quote = (speedUp, ok = true) => ({ ok, speedUp });
  it('asks only with full favor, a skill it can bring closer by a minute, and never in a Group Hall', () => {
    assert.equal(shrineAsks({ ready: true, quote: quote(180) }), true);
    assert.equal(shrineAsks({ ready: false, quote: quote(180) }), false);
    assert.equal(shrineAsks({ ready: true, hall: true, quote: quote(180) }), false);
    assert.equal(shrineAsks({ ready: true, quote: null }), false, 'studying nothing: the Emblem, as before');
    assert.equal(shrineAsks({ ready: true, quote: quote(180, false) }), false);
    assert.equal(shrineAsks({ ready: true, quote: quote(SHRINE_CHOICE_MIN_SEC - 1) }), false);
  });
  it('says which Emblem it is, what the next costs, and what the skill gains', () => {
    const { rows } = shrineChoiceRows({ giant: 'Alph', held: 0, next: 1100, skill: 'Animal Kinship III', time: '3 mins', spend: 47, favor: 1000 });
    assert.deepEqual(rows.map((r) => r.note), ['Your first. The next costs 1,100 favor', 'Animal Kinship III, 3 mins sooner, for 47 favor']);
    assert.equal(shrineChoiceRows({ giant: 'Alph', held: 10, next: 2100 }).rows[0].note, 'Your 11th. The next costs 2,100 favor');
    assert.equal(shrineChoiceRows({ giant: 'Alph', held: 21, next: 3200 }).rows[0].note, 'Your 22nd. The next costs 3,200 favor');
    assert.equal(shrineChoiceRows({ giant: 'Alph', skill: 'Soil Appreciation', time: '1 hour', spend: 1000, favor: 1000 }).rows[1].note, 'Soil Appreciation, 1 hour sooner');
    const full = shrineChoiceRows({ giant: 'Alph', room: false });
    assert.equal(full.rows[0].off, true);
    assert.equal(full.rows[1].off, false, 'a full pack still leaves the learning');
  });
});

describe('I956: the card while you work on a project', () => {
  it('counts the step and the energy this run has used', () => {
    assert.deepEqual(workCardWords({ title: 'Construct the next floor', got: 2, need: 25, energy: 40 }), { title: 'Construct the next floor', line: '2 of 25 done · 40 energy used', share: 0.08 });
    assert.deepEqual(workCardWords({ got: 30, need: 25, energy: 1234.6 }), { title: 'Working', line: '25 of 25 done · 1,234 energy used', share: 1 });
    assert.equal(workCardWords({}).share, 0);
  });
  it('a feature with nothing to say never clears another one\'s card, and needs no page', () => {
    assert.doesNotThrow(() => { syncWorkCard('a', { title: 'x' }, null); syncWorkCard('b', null, null); syncWorkCard('a', null, null); });
  });
  it('a Tower with nobody working has no card', () => {
    const src = read('public/js/features/home-tower-feature.js');
    assert.match(src, /function workCardData\([^)]*\) \{\s*(?:const [^\n]*\n\s*)*if \(!work\) return null;/);
  });
});
