/**
 * #816: the Butler's idle2 croak is quieter and rarer (Austin 2026-11-29, calls: "quiet").
 * Source: glitch-GameServerJS items/bag_butler.js 5210-5212 (BUTLER_DOLL_IDLE_2 on every idle2),
 * onIdle's roll (idle2 on 10% of idle checks while the owner is away).
 * Remake: features/butler-feature.js BUTLER_IDLE2_SOUND, idle2Croaks: the arm drop plays on every
 * idle2 as before; the croak plays on half of them, at 0.25 (was 0.5 on every one).
 * Run: node --test tests/r816-butler-croak.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUTLER_IDLE2_SOUND, idle2Croaks } from '../public/js/features/butler-feature.js?v=2992d65e';

const src = readFileSync(new URL('../public/js/features/butler-feature.js', import.meta.url), 'utf8');

describe('#816 the Butler idle2 croak', () => {
  it('plays at a quarter volume, on half of the idle2s', () => {
    assert.equal(BUTLER_IDLE2_SOUND.volume, 0.25);
    assert.equal(BUTLER_IDLE2_SOUND.chance, 0.5);
    assert.equal(idle2Croaks(0), true);
    assert.equal(idle2Croaks(0.49), true);
    assert.equal(idle2Croaks(0.5), false);
    assert.equal(idle2Croaks(0.99), false);
    let n = 0;
    for (let i = 0; i < 1000; i++) if (idle2Croaks(i / 1000)) n++;
    assert.equal(n, 500);
  });

  it('the idle2 sound call goes through the roll and the quieter volume', () => {
    const line = src.split('\n').find((l) => l.includes("'BUTLER_DOLL_IDLE_2'"));
    assert.ok(line, 'idle2 still plays BUTLER_DOLL_IDLE_2');
    assert.match(line, /clip === 'idle2' && idle2Croaks\(\)/);
    assert.match(line, /volume: BUTLER_IDLE2_SOUND\.volume/);
  });

  it('the arm drop keeps its share of the idle roll', () => {
    assert.match(src, /if \(chance < 3\) oneOff\(engine, Math\.random\(\) < 0\.5 \? 'idle2' : 'idle1'\);/);
  });
});
