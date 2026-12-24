/**
 * G1312, lane hallstreets (2026-12-07): the eight Group Halls with no street of their own (jobs 689,
 * 690, 691, 693, 694, 695, 696 and 698) get one, laid from a template per kind in the spirit of
 * Glitch's lost Group Meadows 1/2 and Group Forest 1/2 (js/group-hall-template.js): a street of the
 * hall's hub cleared for the Community Machine Room hut and the building it grows into, the
 * Community Garden, the Mining Area, the charter wall and the Bookcase, and one signpost back to the lot street. Members only, as Archimedes Acres's.
 *
 * Run: node --test tests/g1312-hall-templates.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HALL_PLACE_ROOM, HALL_TEMPLATES, HALL_TEMPLATE_HALLS, composeTemplateStreet, mirrorStreet, walkY } from '../public/js/group-hall-template.js?v=b27cd498';
import { HALL_STREET_JOBS, hallEntry, hallStreetEcology, hallUpgradePins } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_BUILDINGS, hallUpgradeCounts } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { hallHeldStreet, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { hallWalkStep } from '../public/js/features/group-hall-street-feature.js?v=e00fa90d';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { populationForStreet } from '../public/js/street-ecology.js?v=78355c55';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const street = (tsid) => json(`assets/streets/${tsid}.json`);
const catalog = json('assets/content/street-jobs.json');
const manifest = new Set(json('assets/decos/manifest.json'));
const JOBS = ['689', '690', '691', '693', '694', '695', '696', '698'];
const standable = (p) => p.pc_perm == null || p.pc_perm === -1;

describe('the template halls (js/group-hall-template.js)', () => {
  it('are the eight halls with no street before, each on its job\'s own target street', () => {
    assert.deepEqual(Object.keys(HALL_TEMPLATE_HALLS).sort(), JOBS);
    for (const job of JOBS) {
      const row = HALL_STREET_JOBS[job];
      assert.ok(row?.compose, job);
      assert.equal(row.tsid, catalog.halls.jobs[job].street, `${job}: the job's target street`);
      assert.equal(row.lot, catalog.halls.jobs[job].connecting[0], `${job}: its lot street`);
      assert.equal(row.layout && row.inside && row.lotOut ? true : false, true, `${job}: laid (tools/build-rebuilt-rooms.mjs wrote its layout)`);
    }
  });

  it('two templates per kind, each a street of that kind\'s hub; Meadow halls on Meadow, Forest on Forest', () => {
    const kinds = {};
    for (const t of Object.values(HALL_TEMPLATES)) (kinds[t.kind] ||= []).push(t.base);
    assert.deepEqual(Object.keys(kinds).sort(), ['forest', 'meadow']);
    for (const list of Object.values(kinds)) assert.equal(new Set(list).size, 2);
    for (const job of JOBS) {
      const row = HALL_STREET_JOBS[job];
      const t = HALL_TEMPLATES[HALL_TEMPLATE_HALLS[job].template];
      assert.equal(street(t.base).hubId ?? json('assets/streets/index.json').streets[t.base].hubId, row.hubId, `${job}: ${t.baseLabel} is in its hub`);
      assert.equal(t.kind, row.hubId === '58' ? 'meadow' : 'forest', job);
    }
  });

  it('neighbouring halls do not look the same: a street or two apart, another template or the other way round', () => {
    const look = (job) => `${HALL_TEMPLATE_HALLS[job].template}/${HALL_TEMPLATE_HALLS[job].mirror}`;
    assert.equal(new Set(JOBS.map(look)).size, JOBS.length, 'no two halls share a template laid the same way');
    // Addingfoot Trip (694) is one street from Evanfell Craine (696) and Fairgower Lane (698).
    assert.notEqual(HALL_TEMPLATE_HALLS[694].template, HALL_TEMPLATE_HALLS[696].template);
    assert.notEqual(HALL_TEMPLATE_HALLS[694].template, HALL_TEMPLATE_HALLS[698].template);
  });

  it('mirroring twice gives the street back', () => {
    const s = street(HALL_TEMPLATES['forest-2'].base);
    assert.deepEqual(mirrorStreet(mirrorStreet(s)), s);
  });

  it('is pure: the same street, template and lot always lay the same street', () => {
    const row = HALL_STREET_JOBS[695];
    const a = composeTemplateStreet(street(row.template), street(row.lot), row.compose);
    const b = composeTemplateStreet(street(row.template), street(row.lot), row.compose);
    assert.deepEqual(a, b);
  });
});

for (const job of JOBS) {
  const row = HALL_STREET_JOBS[job];
  const L = row.layout;
  describe(`hall ${job} (${row.lotName}, ${HALL_TEMPLATE_HALLS[job].template}${HALL_TEMPLATE_HALLS[job].mirror ? ', mirrored' : ''})`, () => {
    const s = street(row.tsid);
    const lot = street(row.lot);
    const mg = s.layers.find((l) => l.name === 'middleground');
    const floor = (x, near) => walkY(s.platforms, x, near);

    // #1178 (Austin 2026-12-11): the far layers are the lot's unless they leave a gap above the
    // template's ground (a lot whose walk is higher than the template's: Estevan Hummock 689, Waylon
    // Way 691); there they are the template's own, drawn for that ground (far: 'template'). The sky is
    // always the lot's. tests/hall-far-layers-1178.test.js measures the gap and holds the choice to it.
    it(`looks out on its lot street: its sky is the lot's, its far layers ${row.compose.far === 'template' ? 'the template\'s (the lot\'s leave a gap)' : 'the lot\'s'}`, () => {
      assert.deepEqual(s.gradient, lot.gradient);
      const back = (st, sky) => st.layers.filter((l) => (Number(l.z) || 0) < 0 && (l.name === 'sky') === sky).map((l) => [l.name, l.decos.length]);
      assert.deepEqual(back(s, true), back(lot, true));
      const own = street(row.template);
      assert.deepEqual(back(s, false), back(row.compose.far === 'template' ? own : lot, false));
    });

    it('one signpost, at an end, back to the lot street; you land beside it, on the floor', () => {
      assert.equal(s.signposts.length, 1);
      const [sign] = s.signposts;
      assert.ok(Math.abs(sign.x) > 2500, `at an end (${sign.x})`);
      assert.equal(sign.connects.length, 1);
      assert.equal(sign.connects[0].tsid.slice(1), row.lot.slice(1));
      assert.deepEqual(sign.connects[0].arrive, row.lotOut);
      assert.ok(arrivalInTarget(lot, row.lotOut.x + lot.bounds.l, row.lotOut.y + lot.bounds.t - 4)?.snapped, 'out on the lot street\'s floor');
      const inside = arrivalInTarget(s, row.inside.x + s.bounds.l, row.inside.y + s.bounds.t - 4);
      assert.ok(inside?.snapped, 'in on the floor');
      assert.ok(Math.abs(row.inside.x + s.bounds.l - sign.x) < 400, 'beside the signpost');
      // Its one door is the hut's, to its Community Machine Room (js/group-hall-room.js).
      assert.deepEqual(s.doors.map((d) => [d.id, d.connect.street]), [['door_group_hall_room', `GHALLROOM00${job}`]]);
      assert.equal(s.boxes, undefined);
    });

    it('the hut on a flat run wide enough for the mansion, with nothing to stand on over it', () => {
      const hut = mg.decos.find((d) => d.id === 'deco_group_hall_hut');
      assert.equal(hut.sprite, 'community_machine_room_ext');
      const half = Math.max(...Object.values(HALL_BUILDINGS).map((b) => b.w)) / 2;
      const ys = [-half, -half / 2, 0, half / 2, half].map((d) => floor(L.hut.x + d, L.hut.y - 8));
      assert.ok(ys.every((y) => y != null), 'ground under all of it');
      assert.ok(Math.max(...ys) - Math.min(...ys) <= 30, `flat (${ys})`);
      const top = L.hut.y - 8 - Math.max(...Object.values(HALL_BUILDINGS).map((b) => b.h));
      const over = s.platforms.filter((p) => standable(p) && p.id !== 'plat_group_hall_roof' && Math.max(p.x1, p.x2) > L.hut.x - half && Math.min(p.x1, p.x2) < L.hut.x + half && Math.max(p.y1, p.y2) < L.hut.y - 60 && Math.min(p.y1, p.y2) > top);
      assert.deepEqual(over.map((p) => p.id), [], 'no ledge over the building');
      for (const sp of s.signposts) assert.ok(Math.abs(sp.x - L.hut.x) > half + 100, 'clear of the signpost');
    });

    it('nothing standing up left in its places: the hut\'s, the garden\'s, the mine\'s, the charter\'s, the Bookcase\'s', () => {
      for (const k of ['hut', 'garden', 'mine', 'charter', 'bookcase']) {
        const p = L[k];
        const r = HALL_PLACE_ROOM[k];
        const y = k === 'hut' ? L.hut.y - 8 : p.y;
        const tall = mg.decos.filter((d) => d.id !== 'deco_group_hall_hut' && !String(d.id || '').startsWith('deco_group_hall_') && d.x + d.w / 2 > p.x - r.half && d.x - d.w / 2 < p.x + r.half && d.y - d.h < y - 45 && d.y - d.h > y - r.up && d.y > y - r.up && d.h > 120 && !/^(evenground|mound_dirt|crosssection|dirt_|patch_|transition_|grass_transition|ug_|moss_|fallen_leaves|corey3_patch)/.test(d.sprite));
        assert.deepEqual(tall.map((d) => `${d.sprite}@${d.x}`), [], k);
      }
    });

    it('a flat place for the Community Garden\'s bed, the Mining Area\'s four rocks, and the Library Annex', () => {
      const g = [-133, 0, 133].map((d) => floor(L.garden.x + d, L.garden.y));
      assert.ok(Math.max(...g) - Math.min(...g) <= 24, `garden (${g})`);
      // #1505: the Bookcase / Library Annex footprint (429 px wide) sits on flat ground (<= 12 px spread).
      const libYs = [];
      for (let d = -214.5; d <= 214.5; d += 5) libYs.push(floor(L.bookcase.x + d, L.bookcase.y));
      assert.ok(libYs.every((y) => y != null), 'ground under all of the Library Annex');
      assert.ok(Math.max(...libYs) - Math.min(...libYs) <= 12, `bookcase/Library Annex flat (spread ${Math.max(...libYs) - Math.min(...libYs)} px)`);
      assert.equal(L.rocks.length, 4);
      for (const r of L.rocks) assert.equal(floor(r.x, r.y), r.y, `rock at ${r.x}`);
      assert.ok(Math.abs(L.garden.x - L.mine.x) > HALL_PLACE_ROOM.garden.half + HALL_PLACE_ROOM.mine.half, 'apart');
      assert.ok(Math.abs(L.garden.x - L.hut.x) > 420 && Math.abs(L.mine.x - L.hut.x) > 420, 'clear of the building');
    });

    it('its upgrades stand there: the bed and the rocks pinned in its ecology row, then in the street\'s population', () => {
      const pins = hallUpgradePins(job);
      assert.deepEqual(pins.gardenBeds[0], { x: L.garden.x + 3000, y: L.garden.y + 1000, cols: 4, rows: 2, gardenType: 'default', style: 'none' });
      assert.deepEqual(pins.rockSpots.map((r) => r[0]), L.rocks.map((r) => r.x + 3000));
      assert.equal(hallStreetEcology(row.tsid, {}).gardenBeds, undefined, 'nothing before it is built');
      const two = hallStreetEcology(row.tsid, hallUpgradeCounts(2));
      assert.deepEqual(two.gardenBeds, pins.gardenBeds);
      assert.deepEqual(two.rockSpots, pins.rockSpots);
      const pop = populationForStreet(row.tsid, two);
      assert.deepEqual(pop.gardenBeds, pins.gardenBeds);
      assert.deepEqual(pop.starterRockSpots, pins.rockSpots);
    });

    it('no tree door to the hall\'s room: members go in through the machine room\'s arch door (lane hallon)', () => {
      assert.equal(mg.decos.some((d) => d.id === 'deco_group_hall_club_tree'), false);
      const room = JSON.parse(readFileSync(join(root, `public/assets/streets/GHALLROOM${job.padStart(5, '0')}.json`), 'utf8'));
      assert.ok(room.doors?.length, `hall ${job}'s machine room has its door`);
    });

    it('only Tiny Speck\'s art: every deco is in the CC0 deco manifest', () => {
      const missing = s.layers.flatMap((l) => l.decos || []).filter((d) => !manifest.has(d.sprite)).map((d) => d.sprite);
      assert.deepEqual([...new Set(missing)], []);
    });

    it('members only, and out of sight while the hall work is off', () => {
      const owner = { owned: true, group: { id: 3, name: 'Ada Pals' } };
      assert.equal(hallEntry({ mp: true, online: true, owner, myGroups: [9], open: true }).why, 'member');
      assert.deepEqual(hallEntry({ mp: true, online: true, owner, myGroups: [3], open: true }), { ok: true });
      setHallFeatures(false);
      try {
        assert.equal(hallHeldStreet(row.tsid), true);
        assert.equal(hallHeldStreet(`L${row.tsid.slice(1)}`), true);
        assert.equal(hallHeldStreet(row.lot), false);
      } finally {
        setHallFeatures(true);
      }
    });
  });
}

describe('QA: the hall walk (&hallwalk=1, features/group-hall-street-feature.js)', () => {
  it('steps through every open hall in job order and round', () => {
    const all = Object.keys(HALL_STREET_JOBS).sort();
    assert.equal(hallWalkStep('', 1), all[0]);
    assert.equal(hallWalkStep('689', 1), '690');
    assert.equal(hallWalkStep('689', -1), all.at(-1));
    assert.equal(hallWalkStep(all.at(-1), 1), all[0]);
  });
});
