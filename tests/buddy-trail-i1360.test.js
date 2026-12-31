/** I1360: "just left for <street>" for a buddy who leaves your street: only what the buddies list shows, plain "left" for all else. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRAIL_WAIT_MS, createBuddyTrail } from '../public/js/buddy-trail.js?v=8645fb32';
import { namedPlace } from '../public/js/named-place.js?v=fd569973';
import { gameLinkSegments, plainGameLinks } from '../public/js/chat-game-links.js?v=458cf8ed';
import { ARCADE_COTTAGES, LAB_STREET } from '../public/js/model-home.js?v=91f15f89';
import { PRIVATE_STREETS } from '../public/js/private-streets.js?v=e0a38930';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const STREETS = JSON.parse(read('public/assets/streets/index.json')).streets;
const byLabel = (label) => Object.keys(STREETS).find((k) => STREETS[k].label === label);
const HUMMOCK = byLabel('Estevan Hummock');

function rig() {
  const said = [];
  const timers = [];
  const trail = createBuddyTrail({
    place: (t) => namedPlace(t, null, STREETS)?.link || '',
    later: (fn, ms) => { const t = { fn, ms, on: true }; timers.push(t); return () => { t.on = false; }; },
  });
  const left = (id = 7, name = 'Nettie') => trail.left(id, name, (l) => said.push(plainGameLinks(l)));
  return { said, trail, left, wait: () => { for (const t of timers.splice(0)) if (t.on) t.fn(); }, timers };
}

describe('I1360: the line', () => {
  it('waits for the server\'s word, then names the street as a link the Map opens; once', () => {
    const lines = [];
    const t = rig();
    t.trail.left(7, 'Nettie', (l) => lines.push(l));
    assert.deepEqual(lines, []);
    assert.equal(t.timers[0].ms, TRAIL_WAIT_MS);
    assert.ok(TRAIL_WAIT_MS <= 1000);
    t.trail.moved(7, HUMMOCK);
    t.trail.moved(7, HUMMOCK);
    t.wait();
    assert.equal(lines.length, 1);
    const [a, link, b] = gameLinkSegments(lines[0]);
    assert.deepEqual([a.text, link.link.tsid, b.text], ['Nettie just left for ', HUMMOCK, '.']);
  });
  it('no word (logged off, appears offline, a block either way): left, as today', () => {
    const t = rig();
    t.left();
    t.wait();
    t.left();
    t.trail.plain(7);
    assert.deepEqual(t.said, ['Nettie left.', 'Nettie left.']);
  });
  it('a private place is a secret place; a street that follows it in time is named', () => {
    const t = rig();
    t.left();
    t.trail.moved(7, '');
    assert.deepEqual(t.said, []);
    t.wait();
    t.left();
    t.trail.moved(7, '');
    t.trail.moved(7, HUMMOCK);
    assert.deepEqual(t.said, ['Nettie just left for a secret place.', 'Nettie just left for Estevan Hummock in Groddle Meadow.']);
  });
  it('word of somebody who is not waited for says nothing; leaving yourself says what waits', () => {
    const t = rig();
    t.trail.moved(9, HUMMOCK);
    t.trail.plain(9);
    t.left(7);
    t.left(8, 'Tansy');
    t.trail.flush();
    t.wait();
    assert.deepEqual(t.said, ['Nettie left.', 'Tansy left.']);
    assert.equal(t.trail.waiting, 0);
  });
});

describe('a place that may be named', () => {
  it('a street everybody finds on the Map, under either id', () => {
    const p = namedPlace(HUMMOCK, null, STREETS);
    assert.deepEqual([p.label, p.hubName], ['Estevan Hummock', 'Groddle Meadow']);
    assert.equal(namedPlace(`L${HUMMOCK.slice(1)}`, null, STREETS).link, p.link);
  });
  it('never a home, a party, a race, a hall, a one-player room or anywhere in the Lab', () => {
    const lab = Object.keys(STREETS).filter((t) => /^The Testers' Lab$/.test(STREETS[t].label));
    assert.ok(lab.length >= 3);
    const never = ['', 'HOME_7', 'HOUSE_7_1', 'APT_7', 'PARTY_ABC', 'RACE_12', 'HALLCLUB_3', 'TRAIN_1', 'RH_HOME_EXT', 'GNOTASTREET01', '__proto__', LAB_STREET.tsid, ...ARCADE_COTTAGES.map((h) => h.tsid), ...PRIVATE_STREETS, ...lab];
    for (const t of never) assert.equal(namedPlace(t, null, STREETS), null, t);
  });
  it('nor a street still under construction', () => {
    const engine = { query: (hook, t) => (hook === 'streetUnderConstruction' && t === HUMMOCK ? { label: 'x' } : null) };
    assert.equal(namedPlace(HUMMOCK, engine, STREETS), null);
  });
});

it('realtime asks for a buddy and says left itself for everybody else; someone you block stays unsaid', () => {
  const rt = read('public/js/features/realtime-feature.js');
  assert.match(rt, /query\?\.\('realtimeHidden', id\)\) return;[\s\S]{0,260}if \(!engine\.query\?\.\('buddyLeft', \{ id, name: r\.name \}, say\)\) say\(`\$\{r\.name\} left\.`\);/);
});
