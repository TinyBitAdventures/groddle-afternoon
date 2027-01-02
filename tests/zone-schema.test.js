/**
 * LEVEL BUILDER P0 (docs/level-builder/spec.md section 14): the zone schema and its checker
 * (public/js/builder/schema-check.js), every shipped street against $defs/street, the rules
 * $defs/draftStreet adds, and the deco catalog (tools/builder/deco-catalog.mjs --check).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileSchema, jsonTypes } from '../public/js/builder/schema-check.js?v=cc9d1af4';
import { LAYER_ROLES, layerRole } from '../public/js/builder/layer-role.js?v=e585f610';
import { bundleOf, familyOf, median } from '../tools/builder/deco-catalog.mjs';
import { LAB_HOMES, MODEL_HOMES } from '../public/js/model-home.js?v=2721a098';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const schema = json('docs/level-builder/zone.schema.json');
const fixture = () => json('tests/fixtures/builder/mossy-hollow.zone.json');
const checkZone = compileSchema(schema);

describe('the schema checker (js/builder/schema-check.js)', () => {
  const tiny = {
    $defs: { n: { type: 'integer', minimum: 0, maximum: 3 } },
    type: 'object',
    required: ['a'],
    additionalProperties: false,
    properties: {
      a: { $ref: '#/$defs/n' },
      s: { type: 'string', pattern: '^x', minLength: 2, maxLength: 3 },
      l: { type: 'array', minItems: 1, maxItems: 2, items: { enum: ['p', 'q'] } },
      m: { type: 'object', propertyNames: { pattern: '^[a-z]+$' }, additionalProperties: { type: 'number', exclusiveMinimum: 0 } },
      c: { const: 'groddle' },
      u: { anyOf: [{ type: 'string' }, { type: 'number' }] },
      no: false,
      all: { allOf: [{ type: 'number' }, { maximum: 5 }] },
    },
  };
  const check = compileSchema(tiny);
  const kw = (v) => check(v).map((e) => `${e.path} ${e.keyword}`);

  it('types: an integer is also a number', () => {
    assert.deepEqual(jsonTypes(3), ['integer', 'number']);
    assert.deepEqual(jsonTypes(3.5), ['number']);
    assert.deepEqual(jsonTypes(null), ['null']);
    assert.deepEqual(jsonTypes([]), ['array']);
  });

  it('passes a good value and names each failure by path and keyword', () => {
    assert.deepEqual(check({ a: 2, s: 'xy', l: ['p'], m: { ab: 1 }, c: 'groddle', u: 4, all: 5 }), []);
    assert.deepEqual(kw({}), [' required']);
    assert.deepEqual(kw({ a: 1.5 }), ['/a type']);
    assert.deepEqual(kw({ a: 9 }), ['/a maximum']);
    assert.deepEqual(kw({ a: 0, z: 1 }), ['/z additionalProperties']);
    assert.deepEqual(kw({ a: 0, s: 'yyyy' }), ['/s maxLength', '/s pattern']);
    assert.deepEqual(kw({ a: 0, l: [] }), ['/l minItems']);
    assert.deepEqual(kw({ a: 0, l: ['p', 'r'] }), ['/l/1 enum']);
    assert.deepEqual(kw({ a: 0, m: { A: 0 } }), ['/m/A propertyNames', '/m/A exclusiveMinimum']);
    assert.deepEqual(kw({ a: 0, c: 'g' }), ['/c const']);
    assert.deepEqual(kw({ a: 0, u: true }), ['/u anyOf']);
    assert.deepEqual(kw({ a: 0, no: 1 }), ['/no false']);
    assert.deepEqual(kw({ a: 0, all: 6 }), ['/all maximum']);
  });

  it('counts characters, not UTF-16 units', () => {
    assert.deepEqual(compileSchema({ type: 'string', maxLength: 2 })('😀😀'), []);
  });

  it('is strict: a keyword it does not know is an error, never ignored', () => {
    assert.throws(() => compileSchema({ type: 'object', patternProperties: {} }), /patternProperties/);
    assert.throws(() => compileSchema({ $ref: 'https://example.com/x' }), /\$ref/);
  });

  it('compiles the whole zone schema (every keyword it uses is supported)', () => {
    assert.equal(typeof checkZone, 'function');
    for (const def of Object.keys(schema.$defs)) assert.equal(typeof compileSchema(schema, `#/$defs/${def}`), 'function', def);
  });
});

describe('the zone schema (docs/level-builder/zone.schema.json)', () => {
  it('every shipped street fits $defs/street', () => {
    const street = compileSchema(schema, '#/$defs/street');
    const dir = join(root, 'public/assets/streets');
    // Tiny Speck's 1,460, the 15 abandoned-tower floors (G144), Louise Pasture Villa (G371), the Interrogation room (G352), the two practice streets (G682), the Quarters' three blocks (G1186) and the Group Halls of Archimedes Acres and Doon Way (G1312) and their machine rooms (GHALLROOM00692/697); a published zone's streets (GZ, spec 11) are checked by tests/zones.test.js.
    const files = readdirSync(dir).filter((f) => /^[GL][A-Z0-9]+\.json$/.test(f) && !/^[GL]Z[A-Z0-9]{13}\.json$/.test(f));
    assert.equal(files.length, 1543 + MODEL_HOMES.length + LAB_HOMES.length); // + Snowfall Quarter's 1100 and 1200 blocks (2027-01-01), + the street of winter model houses and Gregarious Towers' floor 4 (2026-12-31), + Doon Way Treehouses' 1400 block (2026-12-30), + Isalan Interval 1500 (2026-12-30), + Tii Street Treehouses' 1400 block (2026-12-30), + Alakol Estates 1200 and 2200 blocks (2026-12-29), + Marylpole Mount 1300, Mien Evoke 1200, Isalan Interval 1400, Pasha's Place Treehouses 1200, Vuos Bosca Treehouses 1200 (2026-12-28), + Alakol Estates 1100 and 2100 blocks (2026-12-27), + the model homes, + Tii Street Treehouses' 1200 and 1300 blocks (2026-12-23), + Amerran, Oulanka and Coci Villas and Vuos Bosca Treehouses (2026-12-21), + The Testers' Lab (GIFTESTERSLAB01), Froughtful Villa Apartments (GQF0100000001), Host an Event Party Hall & Event Room (GIEVENTHALL0001, GIEVENTSTAFF001), + the four Apt Tree streets (report #1203), + Isalan Interval Quarter's 1300 block (2026-12-08), + the other three treehouse quarters' blocks (lane treeq, 2026-12-08), + Isalan Interval Quarter's 1200 block (2026-12-07), + the eight template halls' streets and their machine rooms (lane hallstreets), + the birthday party room, + Doon Way Treehouses' 1200 and 1300 blocks (treemore), + Doon Way Treehouses' block, + Isalan Interval Quarter's block (G1186)
    const bad = [];
    for (const f of files) {
      const errors = street(JSON.parse(readFileSync(join(dir, f), 'utf8')), { limit: 3 });
      if (errors.length) bad.push(`${f}: ${JSON.stringify(errors)}`);
    }
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} streets fail`);
  });

  it('the two-street example zone (spec 8.7, full form) passes', () => {
    assert.deepEqual(checkZone(fixture()), []);
  });

  it('builder streets: GZ tsids, a builder source, a gradient, no events or feature fields, the limits', () => {
    const bad = (mutate) => {
      const z = fixture();
      mutate(z, z.streets[0].street);
      return checkZone(z).map((e) => `${e.path} ${e.keyword}`);
    };
    assert.ok(bad((z, s) => { s.tsid = 'GLI2V0UN7RD1T2J'; }).includes('/streets/0/street/tsid pattern'));
    assert.ok(bad((z, s) => { s.tsid = 'GZ000000000001'; }).includes('/streets/0/street/tsid pattern'), 'GZ + 13, not 12');
    assert.ok(bad((z, s) => { s.source = 'tinyspeck'; }).includes('/streets/0/street/source pattern'));
    assert.ok(bad((z, s) => { delete s.gradient; }).includes('/streets/0/street required'));
    assert.ok(bad((z, s) => { s.events = {}; }).includes('/streets/0/street/events false'));
    assert.ok(bad((z, s) => { s.physics = { setting: {}, delta: {} }; }).includes('/streets/0/street/physics false'));
    assert.ok(bad((z, s) => { s.subway = {}; }).includes('/streets/0/street/subway false'));
    assert.ok(bad((z, s) => { s.bounds.r = 9000; }).includes('/streets/0/street/bounds/r maximum'));
    assert.ok(bad((z, s) => { s.layers = Array.from({ length: 25 }, (_, i) => ({ id: `l${i}`, name: 'x', z: 0, decos: [] })); }).includes('/streets/0/street/layers maxItems'));
    assert.ok(bad((z) => { z.streets[0].key = 'Lane'; }).includes('/streets/0/key pattern'));
    assert.ok(bad((z) => { z.assets.bush_3.licence = 'CC-BY-4.0'; }).includes('/assets/bush_3/licence enum'));
    assert.ok(bad((z) => { z.format = 'groddle-zone/2'; }).includes('/format const'));
  });
});

describe('the deco catalog (tools/builder/deco-catalog.mjs, assets/content/deco-catalog.json)', () => {
  const cat = json('public/assets/content/deco-catalog.json');

  it('is current (--check)', () => {
    execFileSync(process.execPath, [join(root, 'tools/builder/deco-catalog.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('has one row per library deco, with layer usage, sizes and flags', () => {
    const manifest = json('public/assets/decos/manifest.json');
    // The model homes' own pieces (tools/deco-pipeline/recover.py names them for js/model-home.js) and what their streets place.
    const recovered = json('tools/deco-pipeline/recovered.json').decos;
    const homes = cat.decos.filter((d) => /js\/model-home\.js/.test(recovered[d.name]?.scene || ''));
    const homePlaced = [...MODEL_HOMES, ...LAB_HOMES].reduce((n, h) => n + json(`public/assets/streets/${h.tsid}.json`).layers.flatMap((l) => l.decos).filter((d) => !d.src).length, 0);
    assert.equal(cat.count, 3197 + homes.length); // + 29 pieces of Fireflex Lab, long fall, Waterfall Climb and Amazing Race (2026-12-30), + 87 pieces of the restored quest rooms (2026-12-30), + 60 pieces of Tiny Speck's the measured rooms and races stand on (2026-12-29); + the model homes' pieces; + 2 new decos (Bog Apartments door_asset_bottletree_apartment, etc.); + the apartment tower's three (apartment_exterior, apartment_topper_1, door_asset_apartment_exterior: apttower, js/apartment-tower-restore.js); + the group hall shack (group_hall_shack_placeholder_bea1, bldg_ext_apt.swf); + the nine treehouses (door_asset_treehouse_01..09), the treehouse room (treehouse_interior_01) and its door out (door_asset_treehouse_interior), js/treehouse.js; + the five Alakol houses (door_asset_alakol_1..5, Isalan Interval Quarter's lots, drawn by js/features/quarter-feature.js), + the group hall clubhouse and mansion (js/group-hall-upgrades.js HALL_BUILDINGS), door_asset_striped_01a_newxpblack (G962, Mental Block), + rook_hall_placeholder_painting_frame (the Stoot shrine's empty frame), + door_asset_apartment_pol (apartments), + apartment_room (the apartment itself, js/apartment.js)
    assert.equal(cat.decos.length, manifest.length);
    assert.equal(cat.streetsScanned, 1543 + MODEL_HOMES.length + LAB_HOMES.length); // + Snowfall Quarter's 1100 and 1200 blocks (2027-01-01), + the street of winter model houses and Gregarious Towers' floor 4 (2026-12-31), + Doon Way Treehouses' 1400 block (2026-12-30), + Isalan Interval 1500 (2026-12-30), + Tii Street Treehouses' 1400 block (2026-12-30), + Alakol Estates 1200 and 2200 blocks (2026-12-29), + 5 housing blocks (2026-12-28), + Alakol Estates 1100 and 2100 blocks (2026-12-27), + the model homes, + Tii Street Treehouses' 1200 and 1300 blocks (2026-12-23), + the three villas and Vuos Bosca Treehouses (2026-12-21), + GIFTESTERSLAB01, GQF0100000001, GIEVENTHALL0001, GIEVENTSTAFF001; + the four Apt Tree streets (report #1203), + Isalan Interval Quarter's 1300 block (2026-12-08), + the other three treehouse quarters' blocks (lane treeq, 2026-12-08), + Isalan Interval Quarter's 1200 block (2026-12-07), + the eight template halls' streets and their machine rooms (lane hallstreets), + the birthday party room, + Doon Way Treehouses' 1200 and 1300 blocks (treemore), + Doon Way Treehouses' block, + Isalan Interval Quarter's block, + the two practice streets (G682), the Quarters' three blocks (G1186), the Group Halls of Archimedes Acres and Doon Way (G1312) and their machine rooms
    assert.deepEqual(cat.decos.map((d) => d.name), [...manifest].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    const placed = cat.decos.filter((d) => !d.neverPlaced);
    // The Interrogation room (G352) is the first street to place bureaucratic_hall_waitingroom_1: 138 before.
    // G962: Mental Block's striped end door is placed by its room's code, not by a street, so it joins the never-placed list.
    // G1312: the Group Hall street's ladder is the first to place the basicWood ladder tiles (136 since).
    // + apartment_room (the apartment, js/apartment.js): placed by its scene's code, not by a street.
    // + the treehouse's eleven (js/treehouse.js, 2026-12-05): its door on Doon Way and its room, placed by code.
    // + the group hall clubhouse and mansion: placed by js/group-hall-upgrades.js hallStreetAt as the hall grows, not by a street file; + the shack, the same.
    // + the apartment tower's three: a restored tower is drawn by js/apartment-tower-restore.js, not by a street file.
    // + the 60 pieces of 2026-12-29 and the 87 of 2026-12-30: the measured rooms and races place them (js/measured-room.js), not a street file.
    // - door_asset_interior1, the party rooms' way out since 2027-01-02 (333 before).
    assert.equal(cat.decos.length - placed.length, 332 + homes.filter((d) => d.neverPlaced).length, 'spec 2.4: 332 library decos never placed (and the model homes\' doors, which stand as doors) (the treehouse\'s eleven are drawn by js/treehouse.js\'s scene and door) (the five Alakol houses are the quarter feature\'s lots) (the Enchanted Forest door is a door sprite)');
    assert.ok(placed.every((d) => Object.keys(d.layers).length > 0 && d.drawn && d.streets > 0));
    assert.ok(cat.decos.every((d) => Object.keys(d.layers).every((r) => LAYER_ROLES.includes(r))));
    assert.ok(cat.decos.every((d) => Array.isArray(d.size2) && d.size2.length === 2));
    const total = cat.decos.reduce((n, d) => n + d.placements, 0);
    assert.ok(total > 550000 && total <= 570348 + 320 + 640 + 1160 + homePlaced, `placements ${total}`); // + about 1,160 on Snowfall Quarter's two blocks (2027-01-01), + about 600 on the street of winter model houses and Gregarious Towers' floor 4 (2026-12-31), + 320 on the Testers' Lab's Snowfall Quarter (2026-12-31), + 274 on Doon Way Treehouses' 1400 block (2026-12-30), + 344 on Isalan Interval 1500, less the ruin of Egret Taun Towers' three floors (2026-12-30), + 363 on Tii Street Treehouses' 1400 block (2026-12-30), + 836 on 2026-12-29: 507 on each of Alakol Estates' 1200 and 2200 blocks and 24 in Room 15, less 225 as Winter Walk and Winter Haven stand in Tiny Speck's own pieces; + 1,634 on 5 new housing blocks (2026-12-28), + 1,014 on Alakol Estates' 1100 and 2100 blocks (2026-12-27), + the bulb and its light over the lab coats in the Testers' Lab (2026-12-26), + 48 on the Apt Tree floors (#1832: the broken holes, less the trunk bases they replace), + the model homes' (I441), + 726 on Tii Street Treehouses' 1200 and 1300 blocks (2026-12-23), + the four Bog Villas' second log steps (#1674), + the three villas and Vuos Bosca Treehouses (2026-12-21), + placements on GIFTESTERSLAB01, GQF0100000001, GIEVENTHALL0001, GIEVENTSTAFF001; + 181 apartment fillers and cross-sections past the apartment floors' ends (lane aptedge, 2026-12-13: the tower's section past each wall), + 8 Coming Soon notes on Sabudana Drama Towers' floor 1, one on each door where its For Sale plaque hung (kept for something new, Austin 2026-12-12), + 329 on the four Apt Tree streets (report #1203: the halls, the trunks and their dressing), + 507 on Isalan Interval Quarter's 1300 block (the 1100 block's composition again, seven lots, 2026-12-08), + 818 on the other three treehouse quarters' blocks (lane treeq, 2026-12-08: each its parent street's decos, two hanging blocks' pines, porches and vines), + 507 on Isalan Interval Quarter's 1200 block (the 1100 block's composition again, seven lots, 2026-12-07), + 21 vine ladders on Doon Way Treehouses' three blocks (7 each, treeyard's Change your treehouse: a vine at each porch end), - 3 plated cakes and - 1 long-cord bulb in the birthday party room (bdayfun, fixsmall), + 2,009 on the eight template halls' streets and machine rooms (lane hallstreets: their template's decos, the lot's far layers, the hut and its ladder's tiles), + 19 in the birthday party room (its table, cakes, candles, lights and banner), + 534 on Doon Way Treehouses' 1200 and 1300 blocks (267 each, treemore), + 267 on Doon Way Treehouses' 1100 block (Doon Way's layers less its tall trees, with the lots' pines, porches and vines), + 121 on Isalan Interval Quarter's 1100 block (Isalan Interval's decos less its cave and rock), + 1,371 on the 15 tower floors (G144), + 28 on Winter Walk (round 5), + the Quarter's blocks (G1186; + 330 on the 1200 block, Herring Bone Hatch's decos; + 339 on Mien Evoke Quarter's 1100 block, Mien Evoke's decos), + unnnn's frame, + 211 on Archimedes Acres's Group Hall (G1312: Fanfoot Flare's decos, the hut and its ladder's 7 tiles), + 163 on Doon Way's (Verdant Green's decos, the hut and 7 tiles)
    const bush = cat.decos.find((d) => d.name === 'bush_3');
    assert.equal(bush.family, 'bush');
    assert.equal(bush.source, 'groddle1.swf#bush_3');
    assert.ok(bush.placements > 10000 && bush.layers.middleground > 1000 && bush.hubs.length === 5);
    // + 4 with 3x files from the sharpness round (Firebog ground fronts, 2026-11-12); + 8 SWF renders of exports that lost a bitmap fill (G1169);
    // - 21 whose only hard edges were FFDec's seams, now sealed, so 3x adds nothing over the 2x file (G1162);
    // + 18 SWF renders of low-resolution exports (G1172); + the apartment door (apartments, 2026-11-29); + apartment_room (2026-11-30)
    assert.equal(cat.decos.filter((d) => d.hires).length, 2540 + homes.filter((d) => d.hires).length); // + ground_curb_1, whole again (19040280a, 2027-01-01); + 29 of 68bda561 (2026-12-30); + 81 of the restored quest rooms' 87 (2026-12-30); + 56 of the measured rooms' and races' 60 (2026-12-29); + the model homes' own pieces (I441); + 2 new hires decos; + the apartment tower's three, with their @1.5x files (apttower, 2026-12-12); + the group hall's shack, rendered from bldg_ext_apt.swf (hallon, 2026-12-07); + the group hall's clubhouse and mansion, rendered from bldg_ext_apt.swf (hallon, 2026-12-07); + the treehouse's eleven (2026-12-05); + the five Alakol houses (2026-12-04); + the two Jethimadh tower lock doors, rendered from firebog.swf (222320a3aec)
    assert.equal(cat.decos.filter((d) => d.animated).length > 0, true);
  });

  it('helpers: median, family, bundle', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([1, 2, 3, 4]), 3);
    assert.equal(median([]), null);
    assert.equal(familyOf('Brain_stem_large'), 'brain');
    assert.deepEqual(bundleOf({ swf: 'bundle:newxp.swf#Brain_stem_large' }), ['newxp', 'newxp.swf#Brain_stem_large']);
    assert.deepEqual(bundleOf({ name: 'Glints_3' }), ['png', 'png#Glints_3']);
  });

  it('layer roles: the middleground, names that say a role, and depth', () => {
    const street = { layers: [{ id: 'T_1', name: 'mtns', z: -4 }, { id: 'b', name: 'bg 2', z: -2 }, { id: 'middleground', z: 0 }, { id: 'p', name: 'mplus', z: 1 }, { id: 'f', name: 'foreground dark', z: 2 }, { id: 'g', name: 'fg', z: 3 }] };
    assert.deepEqual(street.layers.map((l) => layerRole(l, street)), ['sky', 'bg', 'middleground', 'middleplus', 'foreground', 'foreground']);
    assert.equal(layerRole({ id: 'x', name: 'blue sky', z: -1 }, { layers: [{ id: 'y', z: -5 }] }), 'sky');
  });
});
