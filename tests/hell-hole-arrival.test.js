// #965: falling through the Hell Hole set you down beside the Dhuma Maya signpost (hell-feature.js
// called engine.enter with no spot, so Mahatam Audarika's default arrival, street-arrivals.json
// [4500, 531], took you there). Glitch footage (ewcUTXSRVyU 1:45-1:52, KFjgqf9hTIM 1:39-1:50) shows the
// fall landing at the street's far left, near the top, onto the walkway around source x -2150.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { HELL_LOCATION } from '../public/js/hell.js?v=e64460bc';
import { platformsScreen, platformYAt, isStandable } from '../public/js/street-model.js?v=a9a05f9d';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hole = HELL_LOCATION.hellHole;
const street = JSON.parse(fs.readFileSync(path.join(root, `public/assets/streets/${hole.destinationTsid}.json`), 'utf8'));
const worldW = street.bounds.r - street.bounds.l;

test('#965 the Hell Hole lands at the far left of Mahatam Audarika, away from the Dhuma Maya post', () => {
  assert.ok(Number.isFinite(hole.spawnX) && Number.isFinite(hole.spawnY));
  assert.equal(hole.spawnX, hole.spawnSourceX - street.bounds.l);
  assert.equal(hole.spawnY, hole.spawnSourceY - street.bounds.t);
  assert.ok(hole.spawnX < worldW * 0.2, `x ${hole.spawnX} of ${worldW}`);
  const post = street.signposts.find((s) => s.connects.some((c) => /Dhuma Maya/.test(c.label)));
  assert.ok(post.x - street.bounds.l - hole.spawnX > worldW * 0.8, 'the signpost is at the far end');
});

test('#965 the fall drops from near the top onto the walkway, nothing in between', () => {
  const floors = platformsScreen(street)
    .filter(isStandable)
    .map((p) => platformYAt(p, hole.spawnX, 0))
    .filter((y) => y != null);
  const below = floors.filter((y) => y > hole.spawnY).sort((a, b) => a - b);
  assert.ok(below.length, 'a floor under the landing');
  // The walkway: source y about -320.
  assert.ok(Math.abs(below[0] + street.bounds.t - -321) < 12, `floor at source y ${below[0] + street.bounds.t}`);
  assert.ok(hole.spawnY > 0 && hole.spawnY < below[0], 'inside the street, above the walkway');
});

test('#965 the hole passes the landing spot to engine.enter', () => {
  const src = fs.readFileSync(path.join(root, 'public/js/features/hell-feature.js'), 'utf8');
  assert.match(src, /engine\.enter\(hole\.destinationTsid, \{ bypassFeatureGates: true, spawnX: hole\.spawnX, spawnY: hole\.spawnY \}\)/);
});
