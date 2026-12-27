/**
 * Glitchmas snow falls where there is open sky, and nowhere inside (v0.106.0 gate, 2026-12-12). Glitchmas opened
 * on December 12 and its snow fell inside Grimssea Hollow (tests/edge-column.test.js saw the flakes past the
 * street's end) and inside Your Treehouse (Austin's screenshot): seasons-feature kept a deny list of its own, and
 * every room it did not name had snow. Now snow asks js/indoors.js (game.js engine.indoorReason), the one answer
 * the weather asks too (js/weather.js weatherPlace).
 *
 * The sweep: every street in assets/streets/index.json with its ecology row (the catalog and the features'
 * ecologyOverride, as game.js streetEcologyEntry), every home place on both sides of a split scene's edge, a
 * visit's places and a feature scene: snow falls (seasons-feature snowFalls) exactly where indoorReason is null,
 * and weather never shows where it is not. The indoor kinds named below must be inside, the outdoor ones out.
 * UNCLEAR pins the places whose answer is a judgment call, so a change to one is made on purpose.
 * Run: node --test tests/glitchmas-snow-indoors.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { indoorReason, isIndoors } from '../public/js/indoors.js?v=5f098f91';
import { snowFalls } from '../public/js/features/seasons-feature.js?v=569fd015';
import { weatherPlace } from '../public/js/weather.js?v=cc2c60f1';
import { homePlaceAt } from '../public/js/sky-clock.js?v=1cff67cf';
import { ENCHANTED_FORESTS } from '../public/js/enchanted-forests.js?v=f280df86';
import { QUARTERS } from '../public/js/quarter.js?v=ac898876';
import { TOWERS } from '../public/js/tower-floors.js?v=8126f02d';
import { APT_TREE_TSIDS } from '../public/js/apt-tree.js?v=3cc15252';
import { SNOWED_IN_TSID, ETHEREAL_TSID, MARTLEBY_TSID, GROWING_STUFF_TSID } from '../public/js/rebuilt-rooms.js?v=b4dafbff';
import { HALL_TSID } from '../public/js/hall-rejected-concepts.js?v=f4b44e63';
import { INTERROGATION_TSID } from '../public/js/interrogation-room.js?v=f621c3b9';
import { LOUISE_VILLA_TSID } from '../public/js/louise-pasture-villa.js?v=1d123f74';
import { FOREST_MACHINE_ROOM_TSID } from '../public/js/forest-machine-room.js?v=5f7e4589';
import { WINTER_HAVEN_TSID } from '../public/js/winter-walk-streets.js?v=bd12ea10';
import { CAR_TSID, STATIONS } from '../public/js/subway.js?v=a5efa28d';
import { applyIndexHub } from '../public/js/street-loader.js?v=d2ec8002';
import { ecologyForStreet, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=9843e357';
import { FEATURES } from '../public/js/features/index.js?v=d62afec1';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';

const root = join(import.meta.dirname, '..');
const pub = (p) => join(root, 'public', p);
const G = (t) => `G${String(t).slice(1)}`;

/**
 * The judgment calls: [indoors now, why it could be argued the other way]. A change here is a
 * change to where snow falls: say so in the commit.
 */
const UNCLEAR = Object.freeze({
  GIFH2AKJ5I735SV: [true, 'Winter Walk: an outdoor snowy quest street, but hub 61 (quest rooms) has no open sky in sky-clock.js'],
  GCR1664750O1D23: [true, 'Twickenrill Grotto (Groddle Meadow): a bright sky, but the name reads as a cave'],
  GLI11B92BD71UJA: [true, 'Lapulapu Caverns (Old Groddle Forest): a bright sky, but the name reads as a cave'],
  GLIFINFQT8G13OU: [true, 'Undermine Hollows (Groddle Meadow): a bright sky, but the name reads as a cave'],
  GTJ11BUJ57K1VUV: [true, 'Humus Hollow (Shimla Mirch): a dark sky and a cave\'s name'],
  GHFA15VS0UC3ITS: [true, 'Dark Cavern (Drifa): a night sky painted, but the name reads as a cave'],
  GA9QUBPI49J2MOB: [false, 'The lost floor (Tamila): a hidden floor reached by treetop climbing; its own art decides'],
  GIFPV9EMLT72DP4: [false, '"unnnn" (Jethimadh Tower: Mid): an unnamed street in the tower\'s hub with no interior row'],
  GIFM2QAIQ1C31JV: [false, 'Penumbra (Puzzles hub 135): a puzzle street with a region\'s sky'],
});

let host = null;
let index = null;
const streetOf = (tsid) => {
  const meta = index[tsid];
  const street = applyIndexHub(JSON.parse(readFileSync(pub(meta.file), 'utf8')), meta);
  street.tsid ||= tsid;
  return street;
};
const rowOf = (street) => {
  try {
    return host.ecologyOverride(street, {}) || ecologyForStreet(street.tsid);
  } catch {
    return ecologyForStreet(street.tsid);
  }
};
const atStreet = (tsid) => {
  const street = streetOf(tsid);
  return { street, interior: rowOf(street)?.interior === true };
};
/** A seasons engine as game.js builds one: the street on screen and its indoorReason. */
const engineAt = (at) => ({ street: at.street, streetTsid: at.street?.tsid, indoorReason: () => indoorReason(at) });

before(() => {
  index = JSON.parse(readFileSync(pub('assets/streets/index.json'), 'utf8')).streets;
  setStreetEcologyCatalog(JSON.parse(readFileSync(pub('assets/content/street-ecology.json'), 'utf8')));
  host = createFeatureHost(FEATURES, { onError: () => {} });
});

describe('Glitchmas snow: open sky only (js/indoors.js)', () => {
  it('every street the index lists: snow iff not indoors; weather never inside; ecology interiors inside', () => {
    const tally = {};
    let n = 0;
    for (const tsid of Object.keys(index)) {
      const at = atStreet(tsid);
      const why = indoorReason(at);
      tally[why || 'open sky'] = (tally[why || 'open sky'] || 0) + 1;
      n++;
      assert.equal(snowFalls(engineAt(at)), why === null, `${tsid} ${at.street.label}: snow and indoors disagree (${why})`);
      // A seasons engine without indoorReason (tests' fakes) reads the street and its population the same way.
      assert.equal(snowFalls({ street: at.street, population: { interior: at.interior } }), why === null, `${tsid} fallback`);
      if (at.interior) assert.notEqual(why, null, `${tsid} ${at.street.label}: its ecology row says indoors`);
      if (why !== null) {
        for (const preset of ['snow', 'light-rain', 'naraka']) {
          const w = weatherPlace(at.street, { interior: at.interior, preset });
          if (w.reason !== 'Naraka') assert.equal(w.ok, false, `${tsid} ${at.street.label}: ${preset} shows inside (${why})`);
        }
      }
      if (UNCLEAR[tsid]) assert.equal(why !== null, UNCLEAR[tsid][0], `${tsid}: ${UNCLEAR[tsid][1]}`);
    }
    assert.ok(n > 1400, `streets swept: ${n}`);
    assert.ok(tally['open sky'] > 1100, JSON.stringify(tally));
    assert.ok(tally['indoors (its ecology row)'] >= 80, JSON.stringify(tally));
  });

  it('the indoor kinds are inside', () => {
    const inside = {
      'the Enchanted Forest hollows': ENCHANTED_FORESTS.map((f) => f.tsid),
      'apartment towers (lobbies and floors)': QUARTERS.filter((q) => q.style === 'apartment').flatMap((q) => [q.parent, ...q.blocks.map((b) => b.tsid)]).map(G),
      'Tower floors and lobbies': TOWERS.flatMap((t) => [t.lobby, ...t.floors.map((f) => f.tsid)]).map(G),
      'the Apt Tree': APT_TREE_TSIDS.map(G),
      'machine rooms (community and group halls)': [FOREST_MACHINE_ROOM_TSID, 'GA9MU59GB792T80', 'GCR101Q98A12EHH', ...Object.keys(index).filter((t) => t.startsWith('GHALLROOM'))].map(G),
      'the Hall of Rejected Concepts and the rebuilt rooms': [HALL_TSID, SNOWED_IN_TSID, ETHEREAL_TSID, GROWING_STUFF_TSID, INTERROGATION_TSID, LOUISE_VILLA_TSID, WINTER_HAVEN_TSID].map(G),
      'shops': ['GM4118MEHFDMM'],
      'subway stations and the car': [...STATIONS.map((s) => G(s.tsid)), G(CAR_TSID)].filter((t) => index[t]),
      'abandoned-apartment basements': Object.keys(index).filter((t) => / Basement$/.test(index[t].label)),
      'caves (Ilmenskie Caverns, Ilmenskie Deeps, Uralia)': Object.keys(index).filter((t) => ['Ilmenskie Caverns', 'Ilmenskie Deeps', 'Uralia'].includes(index[t].hubName)),
    };
    for (const [kind, list] of Object.entries(inside)) {
      assert.ok(list.length > 0, `${kind}: none found`);
      for (const tsid of list) {
        assert.ok(index[tsid], `${kind}: ${tsid} is not in the index`);
        const at = atStreet(tsid);
        assert.notEqual(indoorReason(at), null, `${kind}: ${tsid} ${at.street.label} reads as open sky`);
        assert.equal(snowFalls(engineAt(at)), false, `${kind}: ${tsid} snows`);
      }
    }
  });

  it('outdoor streets keep their snow: the hollows\' parents, the junction, treehouse quarters, group hall streets', () => {
    const outside = [
      ...ENCHANTED_FORESTS.map((f) => f.parent),
      'GLI3272LOTD1B1F', // Groddle Forest Junction
      'GLI2V0UN7RD1T2J', // Hechey Track
      MARTLEBY_TSID, // rebuilt-rooms.js: Martleby Hare is outdoors (rebuiltRoomEcology)
      ...Object.keys(index).filter((t) => /Treehouses, \d+ block$/.test(index[t].label)),
      ...Object.keys(index).filter((t) => index[t].label === 'A Group Hall'),
      ...QUARTERS.filter((q) => q.style !== 'apartment').flatMap((q) => q.blocks.map((b) => G(b.tsid))),
    ];
    for (const tsid of outside) {
      const at = atStreet(tsid);
      assert.equal(indoorReason(at), null, `${tsid} ${at.street.label}`);
      assert.equal(snowFalls(engineAt(at)), true, `${tsid} ${at.street.label}: no snow`);
    }
  });

  it('home places: rooms inside, the street, yard, balcony and the treehouse\'s ledge and yard out', () => {
    const edge = 400;
    const place = (tsid, homePlace, x, hubId = 'home') => {
      const street = { tsid, hubId, homePlace, label: tsid };
      return { street, interior: false, place: homePlaceAt(homePlace, { outsideX: edge, x }) };
    };
    const cases = [
      ['your home street', place('RH_HOME_EXT', 'street', 900), false],
      ['your house\'s back yard', place('RH_HOME_INT', 'yard', 100), false],
      ['your house, past the yard\'s edge', place('RH_HOME_INT', 'yard', 900), true],
      ['your house\'s upper floor / a Tower floor', place('RH_HOME_INT', 'room', 900), true],
      ['your apartment\'s balcony', place('RH_HOME_APT', 'balcony', 100), false],
      ['your apartment\'s room', place('RH_HOME_APT', 'balcony', 900), true],
      ['your treehouse\'s ledge and yard', place('RH_HOME_TREE', 'balcony', 100), false],
      ['your treehouse\'s round room', place('RH_HOME_TREE', 'balcony', 900), true],
      ['a visit\'s home street', place('MPH_12', 'street', 900, 'scene'), false],
      ['a visit\'s house', place('MPH_12_IN', 'yard', 900, 'scene'), true],
      ['a visit\'s Tower floor', place('MPH_12_T3', 'room', 900, 'scene'), true],
      ['a visit\'s apartment room', place('MPH_12_APT', 'balcony', 900, 'scene'), true],
      ['a home scene with no place named, not the street', { street: { tsid: 'RH_HOME_INT', hubId: 'home' } }, true],
      ['a home scene with no place named, the street', { street: { tsid: 'RH_HOME_EXT', hubId: 'home' } }, false],
      ['a feature scene (a group hall\'s room or Library, a quest room)', { street: { tsid: 'HALL_ROOM_1', hubId: 'scene' } }, true],
      ['a feature scene that says it is out of doors', { street: { tsid: 'X', hubId: 'scene', outdoors: true } }, false],
      ['a visit\'s house with no scene place (MPH_<id>_IN)', { street: { tsid: 'MPH_7_IN', hubId: '58' } }, true],
    ];
    for (const [label, at, inside] of cases) {
      assert.equal(isIndoors(at), inside, label);
      assert.equal(snowFalls(engineAt(at)), !inside, `${label}: snow`);
    }
  });

  it('the treehouse, the apartment, the house and the home street name their places (homes-feature)', () => {
    const homes = readFileSync(pub('js/features/homes-feature.js'), 'utf8');
    assert.match(homes, /root\.homePlace = opts\.yard \|\| opts\.roofWalk \? 'yard' : 'room';/);
    assert.match(homes, /root\.homePlace = 'street';/);
    // The apartment and the treehouse: a balcony scene, the room from outsideX on.
    assert.equal((homes.match(/root\.homePlace = 'balcony';/g) || []).length, 2);
    assert.match(homes, /root\.outsideX = T\.back\.wallX;/);
    const game = readFileSync(pub('game.js'), 'utf8');
    assert.match(game, /indoorReason: \(\) => indoorReason\(\{\n\s+street: currentStreet,\n\s+interior: currentStreet \? streetEcologyEntry\(currentStreet\)\?\.interior === true : false,\n(?:\s+\/\/.*\n)?\s+place: [^\n]*homePlaceAt\(/);
    const seasons = readFileSync(pub('js/features/seasons-feature.js'), 'utf8');
    assert.doesNotMatch(seasons, /isBatterflyHabitat|function outdoors/, 'snow keeps no deny list of its own');
  });
});
