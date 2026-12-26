/**
 * #1535: a Firefly offered itself to the Enter key whenever you stood near it (the nearest-thing
 * prompt, the in-reach glow, a phone's chip), and Fireflies hang about other resources, so they took
 * the prompt from the rock or barnacle you came for. Since #930 a Firefly has no verb of its own: it
 * is caught by opening a Firefly Jar from the pack. Glitch never let you pick one at all
 * (GSJS items/npc_firefly.js itemDef not_selectable: true; the client's Itemstack.as is_selectable
 * "Does it glow and get a menu or by keyboard?").
 *
 * Now a Firefly's target is click-only (game.js interactReach: clickOnly is never the Enter key's
 * nearest thing, never glows in reach), so it never takes the prompt from a resource.
 * Run: node --test tests/firefly-no-prompt-1535.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FIREFLY_TARGET } from '../public/js/features/resource-nodes-feature.js?v=81ed5b06';

const ROOT = join(import.meta.dirname, '..');

describe('#1535: a Firefly never takes the Enter prompt', () => {
  it('its target is click-only and still airborne', () => {
    assert.equal(FIREFLY_TARGET.clickOnly, true);
    assert.equal(FIREFLY_TARGET.airborne, true);
  });

  it('every Firefly drawn registers with it (the street\'s own, a jar\'s let-out ones, the QA ones)', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    const view = src.slice(src.indexOf('function buildFireflyView('), src.indexOf('function buildFireflyView(') + 900);
    assert.match(view, /entity\.target = targetFor\(engine, entity, root, FIREFLY_TARGET\);/);
    assert.doesNotMatch(src, /targetFor\(engine, entity, root, \{ airborne: true \}\)/);
  });

  it('game.js keeps click-only things out of the Enter key\'s reach (prompt, reach glow, chooser)', () => {
    const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    const reach = src.slice(src.indexOf('function interactReach('), src.indexOf('function interactReach(') + 1200);
    assert.match(reach, /if \(t\.clickOnly\) return Infinity;/);
    for (const fn of ['function nearestInteractable(', 'function reachGlowWanted(', 'function enterChoicesHere(']) {
      const body = src.slice(src.indexOf(fn), src.indexOf(fn) + 400);
      assert.match(body, /interactReach\(t\)/, `${fn} measures by interactReach`);
    }
  });
});
