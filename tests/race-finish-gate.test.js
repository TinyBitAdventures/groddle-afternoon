/**
 * The races' finish gate is Tiny Speck's own (groddle1.swf groddle_finishline_bar_back, _middle,
 * _close): the far post and the bar behind the racers, the near post in front of them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FINISH_GATES, gateOf } from '../public/js/race-render.js?v=f7f9b090';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const read = (p) => readFileSync(pub(p), 'utf8');

describe('race finish gate', () => {
  it('ships the three recovered pieces at 2x and 3x', () => {
    const manifest = JSON.parse(read('assets/decos/manifest.json'));
    for (const { name } of Object.values(FINISH_GATES).flatMap((g) => Object.values(g))) {
      assert.ok(manifest.includes(name), name);
      assert.ok(existsSync(pub(`assets/decos/groddle/${name}.webp`)), name);
      assert.ok(existsSync(pub(`assets/decos/groddle/${name}@1.5x.webp`)), `${name} 3x`);
    }
  });

  it('stands as players\' pictures show: the far post higher, the bar between them at mid height', () => {
    for (const [name, { back, close, bar }] of Object.entries(FINISH_GATES)) {
      const apart = Math.abs(close.dx - back.dx);
      assert.ok(apart >= 55 && apart <= 67, name);
      assert.ok(close.dy > 0 && back.dy < 0, 'the racers run between the posts');
      const tall = 149 * (back.scale / 0.5);
      const up = (back.dy - bar.dy) / tall;
      assert.ok(up > 0.33 && up < 0.65, `${name}: the bar hangs ${up.toFixed(2)} up the far post`);
    }
    assert.ok(FINISH_GATES.rock.back.dx < 0, 'rock courses: far post on the left');
    assert.ok(FINISH_GATES.arbito.back.dx > 0 && FINISH_GATES.arbito.bar.flip, 'glass and Arbito courses: mirrored');
    assert.equal(gateOf({ theme: 'crystal' }), FINISH_GATES.arbito);
    assert.equal(gateOf({ theme: 'lava' }), FINISH_GATES.rock);
    assert.equal(gateOf({ theme: 'lava', gate: 'arbito' }), FINISH_GATES.arbito);
  });

  it('draws the near post over the avatar and no drawn posts are left', () => {
    const feature = read('js/features/races-feature.js');
    assert.match(feature, /finishFront\.zIndex = 60;/);
    assert.match(feature, /finishSprite\.zIndex = 9;/);
    assert.doesNotMatch(read('js/race-render.js'), /drawFinishPosts/);
    assert.doesNotMatch(feature, /drawFinishPosts/);
  });
});
