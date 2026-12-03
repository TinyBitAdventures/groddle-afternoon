/**
 * hunt1203 (Austin 2026-12-03, for secret hunters): the Map's Places list is a checklist. A place
 * you've been to shows its name with a tick; one you haven't shows only a hint ("Behind a door on
 * Gregarious Towers", "A machine room on Otterlane") until you go there. Been there = the save's
 * locations_visited labels, plus the machine rooms: Glitch counted a public machine room as a
 * hidden location (location.js:183), not locations_visited, so exploration.js now also records
 * hidden_locations_visited, which no badge counts (the badge counters are unchanged).
 *
 * Run: node --test tests/map-places-checklist.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as places from '../public/js/map-places.js?v=aceb338a';
import { applyStreetVisit, streetVisitCounters, MACHINE_ROOMS } from '../public/js/exploration.js?v=77831ddc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(root, 'public');
const DATA = JSON.parse(readFileSync(join(PUB, 'assets/content/map-places.json'), 'utf8'));
const INDEX = JSON.parse(readFileSync(join(PUB, 'assets/streets/index.json'), 'utf8')).streets;

/** Just enough of a document for buildMapPlaces. */
function fakeDoc() {
  const make = (tag) => {
    const el = {
      tagName: tag.toUpperCase(), children: [], dataset: {}, attrs: {}, className: '', title: '', disabled: false, open: false, _text: '',
      listeners: {},
      append(...kids) { this.children.push(...kids); },
      appendChild(k) { this.children.push(k); return k; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); },
      get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); },
      set textContent(v) { this._text = String(v); this.children = []; },
    };
    return el;
  };
  return { createElement: make };
}
const all = (el, pred, out = []) => { if (pred(el)) out.push(el); for (const c of el.children || []) all(c, pred, out); return out; };
const rowsOf = (el) => all(el, (n) => String(n.className).split(' ').includes('map-places-row'));

describe('hunt1203: the Places checklist (js/map-places.js)', () => {
  const meadow = places.mapPlacesFor(DATA, '58');
  const towers = meadow.find((r) => r.street === 'Gregarious Towers Basement');
  const otterlane = meadow.find((r) => r.what.includes('Community Machine Room'));

  it('a machine room row names the room it counts (the builder writes `room`)', () => {
    const rooms = Object.values(DATA.hubs).flat().filter((r) => r.what.includes('Community Machine Room'));
    assert.equal(rooms.length, 3);
    for (const r of rooms) assert.ok(MACHINE_ROOMS.has(r.room), `${r.street}: ${r.room}`);
    assert.equal(otterlane.room, 'GCR101Q98A12EHH', 'Otterlane leads into the Meadow Community Machine Room');
  });

  it('a row is visited by its street, a machine room row by its room', () => {
    assert.equal(places.mapPlaceVisitTsid(towers), towers.tsid);
    assert.equal(places.mapPlaceVisitTsid(otterlane), 'GCR101Q98A12EHH');
    const seen = new Set(['GCR10K3BPJK1U6F']);
    assert.equal(places.mapPlaceVisited(otterlane, seen), false, 'standing on Otterlane is not finding its machine room');
    seen.add('GCR101Q98A12EHH');
    assert.equal(places.mapPlaceVisited(otterlane, seen), true);
    assert.equal(places.mapPlaceVisited(otterlane, (t) => t === 'GCR101Q98A12EHH'), true, 'a predicate works too');
  });

  it('the hints never name the place, only where to look', () => {
    assert.equal(places.mapPlaceHint(meadow.find((r) => r.street === 'Gregarious Towers')), 'Behind a door on Gregarious Grange');
    assert.equal(places.mapPlaceHint(towers), 'Behind a door on Gregarious Towers, from Gregarious Grange');
    assert.equal(places.mapPlaceHint(otterlane), 'A machine room on Otterlane');
    assert.equal(places.mapPlaceHint({ tsid: 'GX', street: 'Secret', what: ['Peat Bog', 'Jellisac Growth'] }), 'A street with a peat bog and jellisac growths');
    for (const row of Object.values(DATA.hubs).flat()) {
      const hint = places.mapPlaceHint(row);
      assert.ok(hint, row.street);
      assert.doesNotMatch(hint, /—/, 'no em dashes');
      if (!row.what.includes('Community Machine Room')) assert.ok(!hint.includes(row.street), `${row.street}: the hint gives it away (${hint})`);
    }
  });

  it('the list ticks the places you have been and hides the rest behind their hints', () => {
    const seen = new Set([towers.tsid]);
    const el = places.buildMapPlaces(fakeDoc(), meadow, { visited: seen });
    const rows = rowsOf(el);
    assert.equal(rows.length, meadow.length);
    const done = rows.filter((b) => b.dataset.mapPlaceVisited === '1');
    assert.equal(done.length, 1);
    assert.match(done[0].textContent, /Gregarious Towers Basement/);
    assert.match(done[0].textContent, /✓/);
    for (const b of rows.filter((x) => x.dataset.mapPlaceVisited !== '1')) {
      const row = meadow.find((r) => r.tsid === b.dataset.mapPlace);
      assert.ok(!row.what.includes('Community Machine Room') ? !b.textContent.includes(row.street) : true, `${row.street} is hidden`);
      assert.ok(b.textContent.includes(places.mapPlaceHint(row)), `${row.street} shows its hint`);
    }
    const count = all(el, (n) => n.dataset?.mapPlacesCount != null)[0];
    assert.ok(count, 'the line says how many');
    assert.equal(count.textContent, `1 of ${meadow.length}`);
    assert.equal(count.dataset.mapPlacesCount, `1/${meadow.length}`);
  });

  it('a hidden place whose hint names no street cannot be pressed (it would show the street on the map)', () => {
    const hall = meadow.find((r) => r.what.includes('Bureaucratic Hall'));
    let picked = null;
    const el = places.buildMapPlaces(fakeDoc(), meadow, { visited: new Set(), onPick: (r) => { picked = r; } });
    const b = rowsOf(el).find((x) => x.dataset.mapPlace === hall.tsid);
    assert.equal(b.getAttribute('aria-disabled'), 'true', 'off (R60 markOff), its reason said on a tap');
    assert.equal(b.getAttribute('data-why-off'), 'Not found yet. Visit it to see where it is.');
    b.listeners.click[0]({ stopPropagation() {} });
    assert.equal(picked, null, 'a press on it picks nothing');
    const door = rowsOf(el).find((x) => x.dataset.mapPlace === towers.tsid);
    assert.equal(door.getAttribute('aria-disabled'), null, 'a door row still sets the destination to the door named in its hint');
    door.listeners.click[0]({ stopPropagation() {} });
    assert.equal(picked, towers);
    const seenEl = places.buildMapPlaces(fakeDoc(), meadow, { visited: new Set([hall.tsid]) });
    assert.equal(rowsOf(seenEl).find((x) => x.dataset.mapPlace === hall.tsid).getAttribute('aria-disabled'), null, 'once found it finds its street');
  });

  it('with no visited set given, every row shows as before (names, no ticks)', () => {
    const el = places.buildMapPlaces(fakeDoc(), meadow, {});
    for (const b of rowsOf(el)) assert.ok(b.textContent.includes(meadow.find((r) => r.tsid === b.dataset.mapPlace).street));
  });
});

describe('hunt1203: machine room visits are recorded for the checklist, badges unchanged (js/exploration.js)', () => {
  it('a machine room visit records hidden_locations_visited; the counters stay Glitch\'s', () => {
    const state = { groups: {} };
    const before = streetVisitCounters({ tsid: 'GCR101Q98A12EHH', hubId: '58', indexStreets: INDEX });
    assert.deepEqual(before.map((c) => c.counter), ['hidden_locations_visited:GCR101Q98A12EHH', 'hubs_visited:58'], 'no Completist counter (location.js:2767)');
    const applied = [];
    applyStreetVisit({ state, tsid: 'GCR101Q98A12EHH', hubId: '58', indexStreets: INDEX, apply: (c, n) => { applied.push([c, n]); return []; } });
    assert.deepEqual(applied.map(([c]) => c), before.map((c) => c.counter));
    assert.deepEqual(state.groups.hidden_locations_visited, ['GCR101Q98A12EHH']);
    assert.equal(state.groups.locations_visited, undefined, 'not a location for Rambler and friends');
    assert.equal(state.groups.streets_visited_in_hub_58, undefined, 'not a Meadow street for its Completist');
  });

  it('every street visit is kept in locations_visited, even after the last badge that counts it', () => {
    const state = { groups: {} };
    applyStreetVisit({ state, tsid: 'GCR10K3BPJK1U6F', hubId: '58', indexStreets: INDEX, apply: () => [] });
    assert.deepEqual(state.groups.locations_visited, ['GCR10K3BPJK1U6F']);
  });

  it('game.js hands the Places list the visited labels and fills in old saves\' machine rooms', () => {
    const game = readFileSync(join(PUB, 'game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function showMapPlaces('), game.indexOf('\n}\n', game.indexOf('function showMapPlaces(')));
    assert.ok(/visited: mapPlaceSeen/.test(fn), 'showMapPlaces passes the visited labels');
    assert.ok(/function mapPlaceSeen\(tsid\)[\s\S]{0,400}locations_visited[\s\S]{0,200}hidden_locations_visited/.test(game), 'mapPlaceSeen');
    const back = game.slice(game.indexOf('function backfillStreetVisits('), game.indexOf('\n}\n', game.indexOf('function backfillStreetVisits(')));
    assert.ok(/hidden_locations_visited/.test(back), 'old saves: machine rooms already visited');
  });

  it('both skins draw the tick and the hint', () => {
    const css = readFileSync(join(PUB, 'style.css'), 'utf8');
    const classic = readFileSync(join(PUB, 'css/classic.css'), 'utf8');
    assert.ok(/\.map-places-row\[data-map-place-visited="0"\]/.test(css), 'style.css: a hidden row');
    assert.ok(/\.map-places-count/.test(css), 'style.css: the count');
    assert.ok(/#map-panel \.map-places-row\[data-map-place-visited="0"\]/.test(classic), 'classic.css: a hidden row');
  });
});
