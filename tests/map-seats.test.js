/**
 * A community map's own chairs and couches (Austin 2026-12-22: the coffee shop "as close to the real thing"): a deco
 * with a `seat` is a seat piece as Tiny Speck's street chairs are (js/deco-seats.js), named by the map, checked by the
 * schema, the ops and the site alike.
 * Run: node --test tests/map-seats.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECO_SEATS, decoSeatLabel, mapSeat, streetDecoSeats } from '../public/js/deco-seats.js?v=8cb8a581';
import { SEAT_CLASSES, hasSeat, seatFor, seatVerbs } from '../public/js/sit-lie.js?v=b25f6e31';
import { DECO_FIELDS } from '../public/js/builder/ops.js?v=b9b67f20';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const deco = (over = {}) => ({ id: 'd_1', sprite: 'gz_u1_stool', x: 0, y: -100, w: 40, h: 80, z: 5, r: 0, seat: { kind: 'chair', y: 0.5, w: 0.5, label: 'Bar stool' }, ...over });
const street = (...decos) => ({ tsid: 'GZTEST1', bounds: { l: -500, r: 500, t: -600, b: 0 }, layers: [{ id: 'middleground', z: 0, w: 1000, h: 600, decos }] });

describe('a map\'s own seats', () => {
  it('a chair seats one on the line it says, a couch is lain on too', () => {
    const [chair] = streetDecoSeats(street(deco()));
    assert.equal(chair.key, 'd:d_1');
    assert.deepEqual([chair.row.classTsid, chair.row.lines], ['map_seat', [[490, 460, 510, 460]]]);
    assert.equal(hasSeat(chair.row), true);
    assert.ok(seatFor(chair.row, { x: 500 }) !== undefined);
    const [couch] = streetDecoSeats(street(deco({ w: 260, h: 110, seat: { kind: 'couch', y: 0.42, w: 0.7 } })));
    assert.deepEqual([couch.row.classTsid, decoSeatLabel(couch.deco)], ['map_couch', 'Couch']);
    assert.deepEqual([seatVerbs('map_seat').map((v) => v.id), seatVerbs('map_couch').map((v) => v.id)], [['seat_sit'], ['seat_sit', 'seat_lie']]);
    assert.equal(SEAT_CLASSES.map_couch.kind, 'bench');
  });

  it('flipped, the seat turns with the art; its words are plain ones', () => {
    const [s] = streetDecoSeats(street(deco({ flip: true, seat: { kind: 'chair', x: 0.25, y: 0.5, w: 0.5 } })));
    assert.deepEqual(s.row.lines, [[480, 460, 500, 460]]);
    assert.equal(mapSeat(deco({ seat: { kind: 'chair', y: 0.5, w: 0.5, label: '<b>Big</b>`' } })).label, 'bBig/b');
  });

  it('nothing to sit on: no seat, a turned or hidden piece, numbers that make no sense', () => {
    for (const d of [deco({ seat: undefined }), deco({ r: 20 }), deco({ hidden: true }), ...[{ kind: 'throne', y: 0.5, w: 0.5 }, { kind: 'constructor', y: 0.5, w: 0.5 }, { kind: 'chair', y: 3, w: 0.5 }, { kind: 'chair', y: 0.5, w: 0 }, { kind: 'chair', y: '0.5', w: 0.5 }, { kind: 'chair', x: 9, y: 0.5, w: 0.5 }, 'chair'].map((seat) => deco({ seat }))]) assert.deepEqual(streetDecoSeats(street(d)), [], JSON.stringify(d.seat));
    assert.equal(Object.hasOwn(DECO_SEATS, 'map_seat'), false, 'the world\'s own list is as it was');
  });

  it('the schema, the ops and the site know the field', { skip: skipWithoutSite }, () => {
    const schema = JSON.parse(readFileSync(new URL('../docs/level-builder/zone.schema.json', import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(schema.$defs.deco.properties.seat.properties), ['kind', 'x', 'y', 'w', 'label']);
    assert.ok(DECO_FIELDS.includes('seat'));
    const php = readFileSync(join(SITE_DIR, 'src/BuilderOps.php'), 'utf8').match(/DECO_FIELDS = \[([^\]]+)\]/)[1].match(/[a-zA-Z]+/g);
    assert.deepEqual(php, [...DECO_FIELDS]);
  });
});
