/**
 * #1674 (The Catface; Austin 2026-12-21, Explainer dec-21-morning-calls call 3): Tiny Speck's log-slice steps
 * up to pod 201 in Froughtful Villa Apartments (js/bog-apartments.js VILLA_STEPS).
 * 2026-12-22 (the same player's follow-up): two pieces, one unbroken line, walked all the way up with no hop.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VILLA_STEPS } from '../public/js/bog-apartments.js?v=6451e660';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=3ace8bc7';
import { walk } from './jump-sweep.js';

const root = join(import.meta.dirname, '..');
const VILLAS = ['GQF0100000001', 'GQF0200000001', 'GQF0300000001', 'GQF0400000001'];
const streetOf = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

for (const tsid of VILLAS) {
  const street = streetOf(tsid);
  const scene = () => ({ platforms: street.platforms.map((p) => ({ ...p })), barriers: street.barriers, bounds: street.bounds });

  test(`${tsid}: Tiny Speck's steps twice, at their own size, and the lip wall gone`, () => {
    const mg = street.layers.find((l) => l.name === 'middleground');
    const steps = mg.decos.filter((d) => d.sprite === 'wood_steps_1');
    assert.deepEqual(steps.map((d) => d.id).sort(), VILLA_STEPS.decos.map((d) => d.id).sort());
    for (const d of steps) assert.deepEqual([d.w, d.h], [262, 118]);
    assert.ok(existsSync(join(root, 'public/assets/decos/groddle/wood_steps_1.webp')));
    assert.ok(!street.barriers.some((b) => b.id === 'wall_1297896859095' || b.id === 'wall_villa_steps_201'));
  });

  test(`${tsid}: one unbroken line, pod floor to lobby floor`, () => {
    const line = VILLA_STEPS.platforms.map((p) => street.platforms.find((q) => q.id === p.id));
    assert.ok(line.every(Boolean));
    line.slice(1).forEach((p, i) => assert.deepEqual([p.x1, p.y1], [line[i].x2, line[i].y2], `${p.id} starts where the last ended`));
    const pod = street.platforms.find((p) => p.id === 'plat_1297896859092');
    assert.deepEqual([line[0].x1, line[0].y1], [pod.x2, pod.y2]);
    const lobby = street.platforms.find((p) => p.id === 'plat_1297896859064');
    const end = line.at(-1);
    const floor = lobby.y1 + ((lobby.y2 - lobby.y1) * (end.x2 - lobby.x1)) / (lobby.x2 - lobby.x1);
    assert.ok(Math.abs(end.y2 - floor) < 1.5, `ends on the lobby floor (${end.y2} on ${floor})`);
  });

  for (const speed of [1, 1.21, 1.5]) {
    test(`${tsid}: walked up and down without a jump at ${speed}x`, () => {
      const buff = { ...NORMAL_BUFF, speed };
      const up = walk(scene(), { start: { x: 850, y: 897 }, dir: -1, buff, frames: 300 });
      assert.ok(up.x < 500 && up.y < 725, `up to the pod: ${JSON.stringify(up)}`);
      const down = walk(scene(), { start: { x: 400, y: 667 }, dir: 1, buff, frames: 300 });
      assert.ok(down.x > 775 && down.y > 880, `down to the lobby: ${JSON.stringify(down)}`);
    });
  }
}
