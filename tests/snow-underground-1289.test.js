/**
 * Report #1289: "Snow underground. It dissipates once you're there for a bit." Glitchmas snow fell in Blue Mountain
 * Bore (GLIE7307LTG11T2, Groddle Forest), a cave drawn with Tiny Speck's ug_wall / ug_ground art, then faded.
 *
 * Two bugs. Caves counted as open sky: js/indoors.js knew a cave only by its hub (sky-clock.js NO_SKY_HUBS) or a
 * cave word in its name, so the caverns of Massadoe, Callopee, Pollokoo, Kajuu, Tahli, Salatu and the rest had
 * snow, rain, a sun and a moon. Now js/underground-streets.js (tools/build-underground-streets.mjs) reads each
 * street's own back art. And every arrival started the fullest spell's snow (spawnAll called startSnow with its
 * default level 1), which syncSnow then took down to the clock's level, so between spells a full snow drained
 * over a minute or so: the "dissipates" half of the report. Now arriving starts the clock's level.
 * Run: node --test tests/snow-underground-1289.test.js
 */
import { after, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { indoorReason } from '../public/js/indoors.js?v=30edfd7e';
import { CAVE_NAME, ownSkyReason, skyFollowsClock } from '../public/js/sky-clock.js?v=1cff67cf';
import { weatherPlace } from '../public/js/weather.js?v=55ad13f5';
import { snowSpellAt } from '../public/js/snow-spells.js?v=55d2e1b2';
import { snowFalls, seasonsFeature, snowState, snowForTests } from '../public/js/features/seasons-feature.js?v=a7a4b89b';
import { UNDERGROUND_STREETS } from '../public/js/underground-streets.js?v=cc1ea1de';
import {
  BOG_CAVE,
  CEILING,
  DARK,
  DARK_ART,
  MOUTHS,
  ROCK_SKY,
  buildUnderground,
  undergroundMeasures,
} from '../tools/build-underground-streets.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const readStreet = (tsid) => JSON.parse(readFileSync(join(streetsDir, `${tsid}.json`), 'utf8'));
const eco = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8')).streets;
const BORE = readStreet('GLIE7307LTG11T2');
const OUTDOOR_FOREST = readStreet('GCR13NMUQEM1A2R'); // Hackfast Quicks, Groddle Forest: open sky, the Bore's region
/** The report's time (UTC): the Groddle region between spells. */
const REPORT_AT = Date.parse('2026-12-14T00:04:16Z');

/**
 * Every street the art rule made indoors that was open sky before (2026-12-13, 91): Tiny Speck's caves. Each was
 * looked at in its loading strip: rock overhead or a rock backdrop with stalactites, no sky. A change here is a
 * change to where snow falls.
 */
const NEWLY_INDOORS = Object.freeze([
  // Alakol
  'GCR10UJQ1922K16', 'GHV1HLGUT212JNT', 'GHV1IM9C23124HD',
  // Andra
  'GA51A5VM3K62P49', 'GA51B2OQAK623EF', 'GA5DVVGJQQ5237U', 'GA5VDIGU3G525F9',
  // Callopee
  'GDO1OPGDSCD29NF', 'GDO5CC4R1FD2SQG', 'GDO8HM0S8DD240C', 'GDO8SVSPPCD22ED', 'GDOE4V402DD2S3O', 'GDOEMNGFQCD2KI2',
  'GDOFAE74UCD29PD', 'GDOISPPQICD27RQ', 'GDOM6B78RCD26TA', 'GDONE5453DD2DHS', 'GDOOD6S77DD228S', 'GDOOF07GRCD2MAP',
  'GDOQRJELVCD285H', 'GDOTQ8JCOCD20TU', 'GDOVRMU9SCD2ASN', 'GDOVUDD84DD2U4U', 'GNV9O6NVFCD2SFS', 'GNVCJKCAHCD2660',
  // Groddle Forest
  'GLI4HC7IO2E1U31', 'GLIE7307LTG11T2',
  // Kajuu
  'GHV15B8HEQ32SN0', 'GHV15C8IEQ322UG', 'GHV15D5LEQ325BE', 'GHV17T973F42GEP', 'GHV1PHOQH442RKT', 'GHV4AC2C3C42172',
  'GHV4U1QMFC42NBP', 'GHV51JE5JC42VP2',
  // Massadoe
  'GA510OD56BH2CBJ', 'GA51AB6PCBH2A2V', 'GA51UU6VQAH21BE', 'GA52JSKF6BH2BPA', 'GA52VVB0LDH23N7', 'GA57S02C1BH2TP4',
  'GA58P18ELAH2ERI', 'GA5C1CH8TDH277B', 'GA5FR0B3BUG27S7', 'GA5G15O4BUG2CVB', 'GA5GBQ27BUG2FF9', 'GA5GR516F3H2GUL',
  'GA5GTNUABUG2BP7', 'GA5H8G00NUG2CRH', 'GA5I9D23ODH22M8', 'GA5ICL7V9BH2LCA', 'GA5JN50RNAH27R9', 'GA5NACEOCUG283E',
  'GA5T7SLLO3H2ERO',
  // Muufo
  'GA93B4PV0I82IH7',
  // Pollokoo
  'GHF2KOKDR2D2EIU', 'GHF893IMS2D2AKU', 'GHF8B3B0S4D2L5U', 'GHFD24US63D2QO6', 'GHFER9HGE3D2UPP', 'GHFFH3GKN2D2BTS',
  'GHFKT1LK83D2BAF', 'GHFL23QTC2D21SF', 'GHFL7HBQO2D2B4H', 'GHFNBKJMP4D2S9M', 'GHFNIVJNP4D2IM6', 'GHFR6PV2Q2D24KJ',
  'GHFRC7NQL4D2C59', 'GHFSH881K2D2GP9', 'GHFTBK54M4D2JQA', 'GHFTJK6IQ4D2R6M', 'GHFTQ7GLV2D2GG1', 'GHFUE6UMQ4D2K42',
  // Salatu
  'GIF14N6MU872GGI', 'GIF16U5HC972SNC', 'GIF2AUKEAT72DU9', 'GIFFBC4MNO72556', 'GIFKPQEDFG722M5',
  // Tahli
  'GHFC6RU2F3J26ME', 'GHFFQ4KN29J2O0U', 'GHFHTR4FSMI2MA2', 'GHFHUF5304J2F70', 'GHFJ78CBJ6J2MLM', 'GHFR1N2PUMI2C7A',
  'GHFRISNV5NI2580', 'GHFS76JAU5J2P90',
  // Vantalu
  'GIFC768I7UG2F88', 'GIFJBNJ589E2BNK', 'GIFK06CR2JC2K51',
  // no hub
  'GDOU5PQU0FD21PF', 'GHFIV4V8J6J2I7U', 'GHVJQH26ERF3VMJ',
]);

/** The bog's underground streets (2026-12-24, 16): their back wall is the bog's own cave art (back_cave_texture). */
const BOG_CAVES = Object.freeze([
  // Shimla Mirch (Humus Hollow, the thirteenth, was a cave by its name already)
  'GLI57FTH2HI17PN', 'GLI57G8I2HI1CSO', 'GTJ1013E97K17P1', 'GTJ101FB0SO17JK', 'GTJ1024R2DQ1B5S', 'GTJ102C4FFQ1Q6O',
  'GTJ102LVLDQ1NGH', 'GTJ105NEFDQ1H97', 'GTJ108JAODQ11KH', 'GTJ10B0UHQQ172V', 'GTJ12E6VSFQ1V4E', 'GTJLTCN21IQ1URB',
  // Kalavana
  'GA91161VALA21D4', 'GA911I05ILA2CQ5', 'GA911J5DKLA20MS', 'GA9CO2B02OA2BG0',
]);

class StubContainer {
  constructor() { this.children = []; this.parent = null; this.position = { set() {} }; this.visible = true; this.destroyed = false; }
  addChild(...c) { for (const x of c) { x.parent = this; this.children.push(x); } return c[0]; }
  addChildAt(c, i) { c.parent = this; this.children.splice(i, 0, c); return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; return c; }
  getChildIndex(c) { return this.children.indexOf(c); }
  removeFromParent() { this.parent?.removeChild(this); }
  destroy() { this.removeFromParent(); this.destroyed = true; }
}
class StubGraphics extends StubContainer { setFillStyle() { return this; } circle() { return this; } fill() { return this; } }
const labelled = (label) => Object.assign(new StubContainer(), { label });

/** A multiplayer engine on the street during Glitchmas (no ?snow= flag: the clock decides). */
function engineOn(street) {
  const world = new StubContainer();
  const entity = labelled('entities');
  world.addChild(labelled('bg'), entity, labelled('street-front-host'), labelled('dametime-atmosphere'), labelled('fx'));
  const stage = new StubContainer();
  stage.addChild(world);
  const data = {};
  const base = {
    PIXI: { Container: StubContainer, Graphics: StubGraphics },
    stage, entityLayer: entity, camera: { x: 3000, y: -500, w: 1687, h: 860 },
    street, streetTsid: street.tsid, mode: 'multiplayer', started: false, population: { sourceEmpty: true },
    param: (k) => (k === 'season' ? 'glitchmas' : null),
    setData: (k, v) => { data[k] = v; },
    indoorReason: () => indoorReason({ street, interior: eco[street.tsid]?.interior === true }),
    placement: () => [],
    platforms: [], groundY: 0, inv: {}, signposts: street.signposts || [],
    data,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => null) });
}

/** Arrive on the street at `now` (seasonsFeature.onStreetEnter, spawnAll) and read the snow. */
function arriveAt(street, now) {
  mock.timers.enable({ apis: ['Date'], now });
  try {
    const engine = engineOn(street);
    seasonsFeature.onStreetEnter(street, engine);
    return snowState();
  } finally {
    snowForTests.clear();
    mock.timers.reset();
  }
}

after(() => snowForTests.clear());

describe('#1289 caves have no open sky', () => {
  it('Blue Mountain Bore is a cave: no snow, no rain, no sun or moon', () => {
    const why = indoorReason({ street: BORE, interior: false });
    assert.equal(why, 'a cave (its art)');
    assert.equal(snowFalls(engineOn(BORE)), false);
    assert.equal(weatherPlace(BORE, { preset: 'rain' }).ok, false, 'the solo weather preview');
    assert.equal(UNDERGROUND_STREETS.GLIE7307LTG11T2, 'rock sky');
  });

  it('js/underground-streets.js is the builder\'s output (node tools/build-underground-streets.mjs)', () => {
    assert.deepEqual({ ...UNDERGROUND_STREETS }, buildUnderground());
  });

  it('every street that changed is a cave by its art, and no other street changed (the before/after diff)', () => {
    const changed = [];
    for (const f of readdirSync(streetsDir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const street = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
      if (indoorReason({ street, interior: eco[street.tsid]?.interior === true }) === 'a cave (its art)') changed.push(street.tsid);
    }
    assert.deepEqual(changed.sort(), [...NEWLY_INDOORS, ...BOG_CAVES].sort());
    for (const t of changed) assert.ok(UNDERGROUND_STREETS[t], t);
  });

  it('the cave mouths keep their snow (part rock roof, part open sky)', () => {
    for (const [t, name] of Object.entries(MOUTHS)) {
      const street = readStreet(t);
      assert.equal(indoorReason({ street, interior: false }), null, name);
      assert.equal(snowFalls(engineOn(street)), true, name);
    }
  });

  it('a bog cave has no snow or rain; the open bog, a cave mouth and the dark Chakra Phool streets keep theirs', () => {
    for (const t of BOG_CAVES) {
      const street = readStreet(t);
      assert.equal(UNDERGROUND_STREETS[t], 'bog cave', street.label);
      assert.equal(snowFalls(engineOn(street)), false, street.label);
      assert.equal(weatherPlace(street, { preset: 'rain' }).ok, false, street.label);
    }
    let open = 0;
    let dark = 0;
    for (const f of readdirSync(streetsDir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const street = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
      const hub = String(street.hubName || '');
      if (!/^(Shimla Mirch|Kalavana|Chakra Phool)$/.test(hub) || BOG_CAVES.includes(street.tsid)) continue;
      if (indoorReason({ street, interior: eco[street.tsid]?.interior === true }) !== null) continue;
      if (hub === 'Chakra Phool') dark += 1;
      else open += 1;
    }
    assert.equal(indoorReason({ street: readStreet('GA94KO5CFQA2V4Q'), interior: false }), null, 'Seela Latta, a mouth');
    assert.ok(open >= 40, `open bog streets with weather: ${open}`);
    assert.ok(dark >= 19, `Chakra Phool streets with weather: ${dark}`);
  });

  it('the thresholds sit in measured gaps: the open streets nearest each rule stay well under it', () => {
    let ceiling = 0;
    let rockSky = 0;
    let darkArt = 0;
    let bogCave = 0;
    for (const f of readdirSync(streetsDir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const street = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
      if (Object.prototype.hasOwnProperty.call(MOUTHS, street.tsid)) continue;
      if (indoorReason({ street, interior: eco[street.tsid]?.interior === true }) !== null) continue;
      const m = undergroundMeasures(street);
      ceiling = Math.max(ceiling, m.ceiling);
      rockSky = Math.max(rockSky, m.rockSky);
      bogCave = Math.max(bogCave, m.bogCave);
      if (m.sky !== null && m.sky < DARK) darkArt = Math.max(darkArt, m.caveArt);
    }
    // Kohanger Hang (Callopee, a forest under a rock overhang) 0.364; the nearest cave, Nowaa Holler, 0.628.
    assert.ok(ceiling <= CEILING - 0.1, `open street ceiling ${ceiling}`);
    assert.ok(rockSky <= ROCK_SKY - 0.3, `open street rock sky ${rockSky}`);
    // Seela Latta (Kalavana, a cave mouth) 0.464; the nearest bog cave, Gooliv Naven, 0.96.
    assert.ok(bogCave <= BOG_CAVE - 0.4, `open street bog cave wall ${bogCave}`);
    // Toxic Moon (black sky, a moon) 0.021; the nearest dark cave, Minichii Chia (Pollokoo), 0.09.
    assert.ok(darkArt <= DARK_ART / 2, `open dark street cave art ${darkArt}`);
  });
});

describe('#1289 arriving starts the snow at the clock\'s level', () => {
  it('between spells: no snow on arrival (it was the fullest spell, draining for a minute)', () => {
    assert.equal(snowSpellAt(OUTDOOR_FOREST.hubId, REPORT_AT).level, 0, 'the Groddle region is between spells at the report');
    const s = arriveAt(OUTDOOR_FOREST, REPORT_AT);
    assert.equal(s.on, false);
  });

  it('mid-spell: the arrival level is the clock\'s level', () => {
    let at = REPORT_AT;
    while (!(snowSpellAt(OUTDOOR_FOREST.hubId, at).level > 0.2 && snowSpellAt(OUTDOOR_FOREST.hubId, at).level < 0.9)) at += 60000;
    const clock = snowSpellAt(OUTDOOR_FOREST.hubId, at).level;
    const s = arriveAt(OUTDOOR_FOREST, at);
    assert.equal(s.on, true);
    assert.equal(s.level, clock);
  });

  it('in a cave: no snow on arrival, whatever the clock', () => {
    let at = REPORT_AT;
    while (!(snowSpellAt(BORE.hubId, at).level > 0.5)) at += 60000;
    assert.equal(arriveAt(BORE, at).on, false);
  });
});

describe('#1371 underground caves (including Switchback) suppress snow, night sky clock, stars, and meteors', () => {
  const SWITCHBACK = readStreet('GLI4HC7IO2E1U31');

  it('Switchback is no longer a cave mouth: no snow, no rain, and ownSkyReason suppresses night sky / meteors', () => {
    assert.equal(Object.prototype.hasOwnProperty.call(MOUTHS, 'GLI4HC7IO2E1U31'), false);
    assert.equal(UNDERGROUND_STREETS.GLI4HC7IO2E1U31, 'rock sky');
    assert.equal(indoorReason({ street: SWITCHBACK, interior: false }), 'a cave (its art)');
    assert.equal(snowFalls(engineOn(SWITCHBACK)), false);
    assert.equal(ownSkyReason(SWITCHBACK), 'a cave (its art)');
    assert.equal(skyFollowsClock(SWITCHBACK), false);
  });

  it('representative underground caves (art-detected and name-detected) all keep their own sky', () => {
    const caves = [
      ['GLI4HC7IO2E1U31', 'Switchback (Groddle Forest, cave ceiling)'],
      ['GLIE7307LTG11T2', 'Blue Mountain Bore (Groddle Forest, rock sky)'],
      ['GA51A5VM3K62P49', 'Annam Angst (Andra, cave ceiling)'],
      ['GA5DVVGJQQ5237U', 'Firdaus Finds (Andra, cave ceiling)'],
      ['GA93B4PV0I82IH7', 'Nowaa Holler (Muufo, cave ceiling)'],
      ['GHFRISNV5NI2580', 'Jee Guru (Tahli, cave ceiling)'],
      ['GHV15D5LEQ325BE', 'Sambara Stack (Kajuu, cave ceiling)'],
      ['GIFC768I7UG2F88', 'Guraibe Gran (Vantalu, cave ceiling)'],
      ['GLI11B92BD71UJA', 'Lapulapu Caverns (name: Caverns)'],
      ['GCR1664750O1D23', 'Twickenrill Grotto (name: Grotto)'],
      ['GLIFINFQT8G13OU', 'Undermine Hollows (name: Hollows)'],
      ['GA5FMLBNS31300N', 'Nemo Sana (internal cave name)'],
    ];
    for (const [tsid, label] of caves) {
      const s = readStreet(tsid);
      assert.notEqual(ownSkyReason(s, { interior: eco[tsid]?.interior === true }), null, `${tsid} (${label}) should keep own sky`);
      assert.equal(skyFollowsClock(s, { interior: eco[tsid]?.interior === true }), false, `${tsid} (${label}) should not follow clock`);
    }
  });

  it('every underground street (UNDERGROUND_STREETS or CAVE_NAME) suppresses skyFollowsClock, while outdoor streets still follow it', () => {
    for (const f of readdirSync(streetsDir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const s = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
      const tsid = String(s.tsid || '');
      const isCave = Boolean(UNDERGROUND_STREETS[tsid])
        || CAVE_NAME.test(String(s.label || ''))
        || CAVE_NAME.test(String(s.internalLabel || ''));
      if (!isCave) continue;
      assert.equal(skyFollowsClock(s, { interior: eco[tsid]?.interior === true }), false, `${tsid} (${s.label})`);
    }
    assert.equal(ownSkyReason(OUTDOOR_FOREST), null);
    assert.equal(skyFollowsClock(OUTDOOR_FOREST), true);
  });
});
