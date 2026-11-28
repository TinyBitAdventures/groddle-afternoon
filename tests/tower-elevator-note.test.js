// Report #789: the Tower elevator's note sent players to "Decorate → Tower", a tab that was
// removed. A new floor starts from the "Build a New Floor" button at the top of Decoration Mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js', 'features');
const tower = readFileSync(join(root, 'home-tower-feature.js'), 'utf8');
const homes = readFileSync(join(root, 'homes-feature.js'), 'utf8');

test('#789 the elevator note names a control Decoration Mode really shows', () => {
  const note = tower.match(/can be added\. ([^`]*)`/)[1];
  const tabs = [...homes.match(/const DECOR_TABS = Object\.freeze\(\[(.*)\]\);/)[1].matchAll(/'(\w+)'\]/g)].map((m) => m[1]);
  const named = note.match(/Decorate → (\w[\w ]*)/)?.[1];
  if (named) assert.ok(tabs.includes(named), `note says "Decorate → ${named}", tabs are ${tabs.join(', ')}`);
  assert.equal(note, 'Start one from Decorate: press Build a New Floor.');
  assert.match(homes, /'Build a New Floor'/, 'Decoration Mode still labels the button Build a New Floor');
  assert.doesNotMatch(note, /—/, 'no em dash in player-facing text');
});
