/**
 * I1366 (Austin 2026-12-31): the owner of a large Alakol estate chooses what covers the soil in its two roof beds
 * (js/roof-beds.js). Kept with the home's room, held by the site to what the game has, drawn for every visitor.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOF_BED_ART, ROOF_BED_LAYOUT, ROOF_BED_TEXT, ROOF_BEDS, ROOF_COVERS, ROOF_SOIL, cleanRoofBeds, setRoofBed, withRoofBeds } from '../public/js/roof-beds.js?v=001fd706';
import { createHomeDecorState, createModelHomeDecorState, normalizeHomeDecorState } from '../public/js/home-decor.js?v=5f46d8b6';
import { visitSceneKey } from '../public/js/home-live.js?v=40923b85';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const file = json('public/assets/home-interiors/alakol-large.json');
const both = { roof_1: 'meadow', roof_2: 'boards' };

describe('I1366: what is kept', () => {
  it('only the beds and covers there are, and only in a large estate', () => {
    assert.deepEqual(cleanRoofBeds(ROOF_BED_LAYOUT, { ...both, roof_3: 'boards' }), both);
    assert.deepEqual(cleanRoofBeds(ROOF_BED_LAYOUT, { roof_1: 'lava', roof_2: 'cobbles' }), { roof_2: 'cobbles' });
    for (const [layout, beds] of [['alakol-medium', both], ['', both], [ROOF_BED_LAYOUT, null], [ROOF_BED_LAYOUT, { roof_1: ROOF_SOIL }], [ROOF_BED_LAYOUT, { roof_1: 'constructor' }], [ROOF_BED_LAYOUT, 'meadow'], [ROOF_BED_LAYOUT, { roof_1: ['meadow'] }]]) assert.equal(cleanRoofBeds(layout, beds), null);
  });

  it('comes back with the room from a save, before the home\'s file is here too; no other home takes it', () => {
    const decor = createModelHomeDecorState('alakol-large', { roofBeds: both });
    assert.deepEqual(decor.roofBeds, both);
    assert.deepEqual(normalizeHomeDecorState(JSON.parse(JSON.stringify(decor))).roofBeds, both);
    assert.equal('roofBeds' in createModelHomeDecorState('alakol-large', {}), false, 'a home from before there were any is as it was');
    assert.equal('roofBeds' in createModelHomeDecorState('alakol-medium', { roofBeds: both }), false);
    assert.equal('roofBeds' in createHomeDecorState({ roofBeds: both }), false);
  });

  it('each bed has its own; soil is nothing kept; the same again is no change', () => {
    const decor = createModelHomeDecorState('alakol-large');
    assert.equal(setRoofBed(decor, 'roof_1', 'meadow'), true);
    assert.equal(setRoofBed(decor, 'roof_1', 'meadow'), false);
    assert.equal(setRoofBed(decor, 'roof_2', 'boards'), true);
    assert.deepEqual(decor.roofBeds, both);
    assert.equal(setRoofBed(decor, 'roof_1', ROOF_SOIL), true);
    assert.equal(setRoofBed(decor, 'roof_2', ROOF_SOIL), true);
    assert.equal('roofBeds' in decor, false);
    assert.equal(setRoofBed(decor, 'roof_3', 'boards'), false);
    assert.equal(setRoofBed(decor, 'roof_1', 'lava'), false);
    assert.equal(setRoofBed(createModelHomeDecorState('alakol-medium'), 'roof_1', 'boards'), false);
  });
});

describe('I1366: what is drawn', () => {
  const beds = file.layers.flatMap((l) => l.decos).filter((d) => d.sprite === 'alakol_house_garden_bed');

  it('the covers lie right over the beds\' own drawing and under everything after it; the rest of the home is untouched', () => {
    assert.equal(beds.length, 1);
    const dressed = withRoofBeds(file, both);
    assert.equal(withRoofBeds(file, null), file);
    dressed.layers.forEach((l, i) => {
      const at = l.decos.findIndex((d) => d.sprite === 'alakol_house_garden_bed');
      if (at < 0) return assert.equal(l, file.layers[i]);
      const [one, two] = l.decos.slice(at + 1, at + 3);
      assert.deepEqual([one.src, two.src], [`${ROOF_BED_ART}meadow_roof_1@3x.webp`, `${ROOF_BED_ART}boards_roof_2@3x.webp`]);
      assert.deepEqual([one.z, two.z], [beds[0].z, beds[0].z]);
      assert.deepEqual(l.decos.filter((d) => !d.src?.startsWith(ROOF_BED_ART)), file.layers[i].decos);
      for (const d of [one, two]) {
        assert.ok(d.x - d.w / 2 > beds[0].x - beds[0].w / 2 && d.x + d.w / 2 < beds[0].x + beds[0].w / 2, 'inside the drawing');
        assert.ok(d.y < beds[0].y && d.y - d.h >= beds[0].y - beds[0].h);
      }
    });
    for (const k of ['platforms', 'barriers', 'ladders', 'home', 'bounds']) assert.equal(dressed[k], file[k], k);
  });

  it('each garden stands in the bed that has its name, and the pictures are where the builder put them', () => {
    const left = beds[0].x - beds[0].w / 2 - file.bounds.l;
    for (const [bed, at] of Object.entries(ROOF_BEDS)) {
      const garden = file.home.gardens.find((g) => g.id === bed);
      assert.ok(garden.x > left + at.x && garden.x < left + at.x + at.w, bed);
      const { x, y, w, h } = at;
      assert.deepEqual({ x, y, w, h }, json('tools/roof-beds/built.json').beds[bed]);
      for (const cover of Object.keys(ROOF_COVERS)) assert.ok(existsSync(join(root, 'public', ROOF_BED_ART, `${cover}_${bed}@3x.webp`)));
    }
    for (const cover of [ROOF_SOIL, ...Object.keys(ROOF_COVERS)]) assert.ok(existsSync(join(root, 'public', ROOF_BED_ART, `swatch_${cover}.webp`)));
  });

  it('a guest standing there sees a change: the owner\'s home is drawn again for it', () => {
    const view = (roofBeds) => ({ homes: { model: { layout: 'alakol-large', placed: [], ...(roofBeds ? { roofBeds } : {}) } } });
    assert.notEqual(visitSceneKey(view(null)), visitSceneKey(view(both)));
  });

  it('its words are plain', () => {
    const words = [ROOF_BED_TEXT.tab, ROOF_BED_TEXT.strip, ROOF_BED_TEXT.note, ROOF_BED_TEXT.tip('Boards', 'Left bed'), ROOF_BED_TEXT.done('Boards', 'Left bed'), ROOF_BED_TEXT.bare('Right bed')];
    assert.equal(words[4], 'You put boards on the left bed of your roof.');
    for (const w of words) assert.doesNotMatch(w, /[–—]|glitch/i);
  });
});

describe('I1366: the site (HomeRooms.php)', { skip: (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip() }, () => {
  const php = (body, input = null) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['HomeKinds', 'HomeRooms'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/{$c}.php"; use Groddle\\Minn\\HomeRooms; $in = json_decode(stream_get_contents(STDIN), true); ${body}`], { input: JSON.stringify(input) }).toString());
  const state = (modelRooms) => JSON.stringify({ inventory: {}, systems: { features: { homes: { apartmentRooms: {}, treehouseRooms: {}, modelRooms } } } });
  // As a save comes in, with and without what MultiplayerSave::write has decoded already.
  const carry = (raw) => {
    const [plain, fast] = php('$e = ["playerState" => $in]; $s = json_decode($in, true); echo json_encode([HomeRooms::carry($e, "")["playerState"], HomeRooms::carry($e, "", $s, [])["playerState"]]);', raw);
    assert.equal(plain, fast);
    return plain;
  };
  const room = (more) => ({ layout: 'alakol-large', place: 'model', placed: [{ id: 3, x: 2370.5 }], yard: { items: [] }, ...more });

  it('knows the game\'s beds and covers', () => {
    assert.deepEqual(php('echo json_encode([HomeRooms::ROOF_BED_LAYOUT, HomeRooms::ROOF_BEDS, HomeRooms::ROOF_COVERS]);'), [ROOF_BED_LAYOUT, Object.keys(ROOF_BEDS), Object.keys(ROOF_COVERS)]);
  });

  it('a good choice, or none, is byte for byte what came', () => {
    for (const rooms of [{ 1: room({ roofBeds: both }) }, { 1: room({ roofBeds: { roof_2: 'cobbles' } }), 2: room({}) }]) assert.equal(carry(state(rooms)), state(rooms));
  });

  it('anything else is taken out, and nothing with it', () => {
    const left = (rooms) => JSON.parse(carry(state(rooms))).systems.features.homes.modelRooms;
    assert.deepEqual(left({ 1: room({ roofBeds: { roof_1: 'lava', roof_2: 'boards', roof_9: 'meadow' } }) }), { 1: room({ roofBeds: { roof_2: 'boards' } }) });
    for (const bad of [{ roof_1: { a: 1 } }, 'meadow', ['meadow'], null, { roof_1: true }, {}, 7]) assert.deepEqual(left({ 1: room({ roofBeds: bad }), 2: room({}) }), { 1: room({}), 2: room({}) });
    assert.deepEqual(left({ 1: room({ layout: 'alakol-medium', roofBeds: both }) }), { 1: room({ layout: 'alakol-medium' }) });
  });
});
