import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { HOUSE_ART, HOUSE_STYLE_IDS, defaultHouseConfig, houseLines, houseLot } from '../public/js/home-house.js?v=f74f5080';
import { HOUSE_ROOFS } from '../public/js/house-roofs.js?v=485925ad';

const steps = (style) => HOUSE_ART[style].parts.find((p) => p.key === 'roof').choices.map((_, i) => ({ ...defaultHouseConfig(style), roof: i + 1 }));

test('every roof of the Cottage, the Tiny Hominid House and the House of Orient is walkable from eave to eave', () => {
  assert.deepEqual(Object.keys(HOUSE_ROOFS), ['cottage', 'hominid', 'orient']);
  for (const chassis of Object.keys(HOUSE_ROOFS)) {
    const configs = steps(chassis);
    assert.equal(configs.length, HOUSE_ROOFS[chassis].length, chassis);
    for (const config of configs) for (const facingRight of [true, false]) {
      const lines = houseLines({ chassis, config, facingRight }, 1000, 600, { prefix: 'p-' });
      const { bounds } = houseLot(chassis, config, facingRight);
      assert.ok(lines.length >= 3);
      lines.forEach((l, i) => {
        assert.equal(l.id, `p-${i}`);
        assert.ok(l.x1 < l.x2 && Math.abs(l.y2 - l.y1) < 2 * (l.x2 - l.x1), `${chassis} ${config.roof}: no wall`);
        assert.deepEqual([l.pc_perm, l.item_perm, l.reachOpen, l.roof], [-1, 0, true, true]);
        if (i) assert.deepEqual([l.x1, l.y1], [lines[i - 1].x2, lines[i - 1].y2], 'no gap to fall through');
        assert.ok(l.x1 >= 1000 + bounds.l - 2 && l.x2 <= 1000 + bounds.r + 2 && l.y1 < 600 - 100, 'on the house, over the door');
      });
    }
  }
});

test('a turned house has its roof turned with it', () => {
  const config = defaultHouseConfig('cottage');
  const a = houseLines({ chassis: 'cottage', config, facingRight: true });
  const b = houseLines({ chassis: 'cottage', config, facingRight: false });
  assert.deepEqual(b.map((l) => [-l.x2, l.y2, -l.x1, l.y1]).reverse(), a.map((l) => [l.x1, l.y1, l.x2, l.y2]));
});

test('every house but the tent has somewhere to stand', () => {
  assert.deepEqual(HOUSE_STYLE_IDS.filter((s) => !houseLines({ chassis: s, config: defaultHouseConfig(s) }).length), ['tipi']);
});

test('the lines are the art\'s own', () => {
  assert.match(execFileSync('python3', ['-I', 'tools/house-roofs/measure.py', '--check'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }), /match the art/);
});
