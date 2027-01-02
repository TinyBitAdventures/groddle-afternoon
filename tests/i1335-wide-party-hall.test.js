/**
 * I1335 (Austin 2026-12-30): a wide Party Hall at the same price, and grass on the garden floor.
 * Run: node --test tests/i1335-wide-party-hall.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EVENT_HALL_BOUNDS, EVENT_HALL_TSID, EVENT_HALL_WIDE_ARRIVE, EVENT_HALL_WIDE_BOUNDS, EVENT_STYLES, eventHallStreet, eventRoom, isWideHall,
  normalizeEventDecor, validateEventPlan,
} from '../public/js/host-event.js?v=1ee27fb6';

const root = join(import.meta.dirname, '..');
const site = join(root, '../groddle-afternoon-site');
const width = (b) => b.r - b.l;
const plan = (o) => validateEventPlan({ kind: 'together', style: 'garden', title: 'A garden party', ...o }).plan;

describe('I1335: the wide Party Hall', () => {
  it('is half as long again, for the same price and guests', () => {
    assert.equal(width(EVENT_HALL_WIDE_BOUNDS), width(EVENT_HALL_BOUNDS) * 1.5);
    const usual = plan({});
    const wide = plan({ wide: true });
    assert.equal(wide.cost, usual.cost);
    assert.equal(wide.capacity, usual.capacity);
    assert.equal(wide.decor.size, 'wide');
    assert.equal('size' in usual.decor, false);
    assert.ok(isWideHall(wide) && !isWideHall(usual));
  });

  it('only the Party Hall has a wide size', () => {
    for (const style of ['birthday', 'moon']) assert.equal('size' in plan({ style, wide: true }).decor, false, style);
  });

  it('spreads every style over the longer room, and keeps table tops on their tables', () => {
    for (const s of EVENT_STYLES.filter((x) => x.venue === 'party_hall')) {
      const a = normalizeEventDecor(null, s.id).pieces;
      const b = normalizeEventDecor({ size: 'wide' }, s.id).pieces;
      assert.equal(a.length, b.length, s.id);
      assert.ok(Math.max(...b.map((p) => Math.abs(p.x))) > Math.max(...a.map((p) => Math.abs(p.x))), s.id);
      const gap = (list, p) => Math.min(...list.filter((t) => t.slot === 'table').map((t) => Math.abs(t.x - p.x)));
      a.forEach((p, i) => { if (p.slot === 'tabletop') assert.ok(gap(b, b[i]) <= gap(a, p) + 1, `${s.id} ${p.piece}`); });
    }
  });

  it('pieces may stand out to its own ends, and a page without the size keeps the usual hall', () => {
    const row = [{ slot: 'table', piece: 'long_table', x: 5000 }];
    // #2332: a piece stops where its own side meets the wall, so a wide one stands further in than 1270.
    assert.equal(normalizeEventDecor({ size: 'wide', pieces: row }, 'garden').pieces[0].x, 1149);
    assert.equal(normalizeEventDecor({ pieces: row }, 'garden').pieces[0].x, 699);
    assert.equal(eventRoom({ venue: 'party_hall', decor: {} }).bounds, EVENT_HALL_BOUNDS);
  });

  it('the street has its walls, floor and door inside the size asked for, and the usual one is the file', () => {
    const file = JSON.parse(readFileSync(join(root, `public/assets/streets/${EVENT_HALL_TSID}.json`), 'utf8'));
    assert.deepEqual(JSON.parse(JSON.stringify(eventHallStreet())), file);
    const wide = eventHallStreet({ wide: true });
    assert.deepEqual(wide.bounds, EVENT_HALL_WIDE_BOUNDS);
    assert.equal(wide.platforms[0].x2, 1300);
    assert.ok(EVENT_HALL_WIDE_ARRIVE.x > wide.barriers[0].x && EVENT_HALL_WIDE_ARRIVE.x < wide.barriers[1].x);
    assert.equal(wide.tsid, EVENT_HALL_TSID);
  });

  it('the site keeps the size it was planned with, and the pieces out to its ends', { skip: !existsSync(site) }, () => {
    const php = `require '${site}/src/HostEvents.php'; $m = new ReflectionMethod('Groddle\\\\HostEvents', 'cleanDecor');
      $row = ['pieces' => [['slot' => 'table', 'piece' => 'long_table', 'x' => 1200]], 'size' => 'wide'];
      echo json_encode([$m->invoke(null, $row, true), $m->invoke(null, $row, false)]);`;
    const ns = /^namespace\s+([^;]+);/m.exec(readFileSync(join(site, 'src/HostEvents.php'), 'utf8'))[1].replaceAll('\\', '\\\\');
    const [wide, usual] = JSON.parse(execFileSync('/usr/bin/php', ['-r', php.replace('Groddle', ns)], { encoding: 'utf8' }));
    assert.deepEqual([wide.size, wide.pieces[0].x], ['wide', 1200]);
    assert.deepEqual([usual.size, usual.pieces[0].x], [undefined, 900]);
  });

  it('the grass is Glitch\'s own', () => {
    const code = readFileSync(join(root, 'public/js/features/host-event-feature.js'), 'utf8');
    for (const n of /HALL_GRASS = \[([^\]]+)\]/.exec(code)[1].match(/\w+/g)) assert.ok(existsSync(join(root, `public/assets/decos/groddle/${n}.webp`)), n);
  });
});
