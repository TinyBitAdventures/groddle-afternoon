/**
 * #2230: Map Find Dust Trap wrong sprite (bunch_of_red_grapes) + 3 sibling mismatches
 * (npc_firefly, made.butter, items.loam), plus fail-loud firstIcon() in tools/finder/build.mjs.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/finder.json'), 'utf8'));
const buildSrc = readFileSync(join(root, 'tools/finder/build.mjs'), 'utf8');

describe('#2230 Map Find sprites & fail-loud firstIcon()', () => {
  it('uses the right icons for dust_trap, npc_firefly, made.butter, and items.loam', () => {
    const dustTrap = catalog.things.find((t) => t.id === 'dust_trap');
    assert.equal(dustTrap?.icon, 'assets/sprites/icons/dust_trap@3x.webp');

    const firefly = catalog.things.find((t) => t.id === 'npc_firefly');
    assert.equal(firefly?.icon, 'assets/sprites/icons/firefly_jar_full@3x.webp');
    assert.equal(catalog.items.firefly?.icon, 'assets/sprites/icons/firefly_jar_full@3x.webp');

    assert.equal(catalog.made.butter?.icon, 'assets/sprites/icons/butterfly_butter@3x.webp');
    assert.equal(catalog.items.loam?.icon, 'assets/sprites/icons/loam@3x.webp');
  });

  it('never silently falls back to metal_rock@3x.webp and every referenced icon exists on disk', () => {
    for (const th of catalog.things) {
      assert.ok(existsSync(join(pub, th.icon)), `missing thing icon ${th.icon} for ${th.id}`);
      if (th.id !== 'rock_metal_1') {
        assert.notEqual(th.icon, 'assets/sprites/icons/metal_rock@3x.webp', `unexpected metal_rock fallback for thing ${th.id}`);
      }
    }
    for (const [id, item] of Object.entries(catalog.items)) {
      assert.ok(existsSync(join(pub, item.icon)), `missing item icon ${item.icon} for ${id}`);
      if (id !== 'metal_rock') {
        assert.notEqual(item.icon, 'assets/sprites/icons/metal_rock@3x.webp', `unexpected metal_rock fallback for item ${id}`);
      }
    }
    for (const [id, made] of Object.entries(catalog.made)) {
      assert.ok(existsSync(join(pub, made.icon)), `missing made icon ${made.icon} for ${id}`);
      assert.notEqual(made.icon, 'assets/sprites/icons/metal_rock@3x.webp', `unexpected metal_rock fallback for made ${id}`);
    }
  });

  it('tools/finder/build.mjs firstIcon() throws on missing candidates and finder.json is up to date', () => {
    const fn = buildSrc.match(/function firstIcon\([\s\S]*?\n\}/);
    assert.ok(fn, 'firstIcon() found in tools/finder/build.mjs');
    assert.match(fn[0], /throw new Error\(/);
    assert.doesNotMatch(fn[0], /metal_rock@3x\.webp/);

    const out = execFileSync(process.execPath, [join(root, 'tools/finder/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.match(out, /finder\.json is current/);
  });
});
