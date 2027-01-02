import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FOREST_MACHINE_ROOM_HELD } from '../public/js/forest-machine-room.js?v=61f0117b';
import { MACHINE_ROOM_LAYOUTS } from '../public/js/machine-rooms.js?v=08bf33af';
import { NARAKA_DRINKS, narakaDrinkPoint, narakaDrinksOn } from '../public/js/naraka-drinks.js?v=33ce44b0';
import { hellBarArt } from '../public/js/hell-bar.js?v=7f5d6774';
import { ownerGreeting } from '../public/js/butler.js?v=ec3aad02';
import { PARADISE_EXIT_ART, STARLIT_NIGHT_CLOUDS, STARLIT_NIGHT_SIGNS } from '../public/js/paradise-flight.js?v=da343d76';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=205d42d6';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('W262: all 3 Community Machine Rooms match final Glitch snap layouts', () => {
  assert.deepEqual(
    FOREST_MACHINE_ROOM_HELD.machines.map((m) => m.classTsid),
    ['fuelmaker', 'metalmaker', 'blockmaker', 'woodworker', 'fuelmaker'],
  );
  assert.deepEqual(
    MACHINE_ROOM_LAYOUTS.GCR101Q98A12EHH.machines.map((m) => m.classTsid),
    ['blockmaker', 'woodworker', 'metalmaker', 'fuelmaker', 'blockmaker'],
  );
  assert.deepEqual(
    MACHINE_ROOM_LAYOUTS.GA9MU59GB792T80.machines.map((m) => m.classTsid),
    ['fuelmaker', 'blockmaker', 'woodworker', 'metalmaker'],
  );
});

test('W262: Mada Tamaha floor blood-puddle Tomatoes land on valid platforms', () => {
  const street = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/streets/GA524M0OMOE2OGT.json'), 'utf8'));
  const tomatoes = narakaDrinksOn('GA524M0OMOE2OGT').filter((d) => d.classTsid === 'tomato');
  assert.equal(tomatoes.length, 5);
  for (const row of tomatoes) {
    const pt = narakaDrinkPoint(row, street);
    assert.ok(pt, `${row.id} resolves onto ${row.platform}`);
  }
  assert.ok(NARAKA_DRINKS.some((d) => d.id === 'mada-tamaha-earthshaker'));
});

test('W262: all 5 promoted Sounds.zip SFX ship as real MP3s in SOUND_FILES', () => {
  for (const key of ['CHOOSE_ROD', 'CRUSHER_COLLISION', 'HAND_PULL_DOWN', 'HAND_SWIPE', 'NEWXP_YOU']) {
    const file = SOUND_FILES[key];
    assert.equal(file, `assets/audio/sfx/${key}.mp3`);
    assert.ok(fs.existsSync(path.join(root, 'public', file)), `${file} exists on disk`);
  }
});

test('W262: Hell Bar counter carries both Wine of the Dead bottles (G164)', () => {
  const art = hellBarArt();
  const tilted = art.find((p) => p.name === 'wine_of_the_dead_01b_k1' && p.r === -42);
  const right = art.find((p) => p.name === 'wine_of_the_dead_01a_k1' && p.x === 1222);
  assert.ok(tilted, 'tilted left counter bottle present');
  assert.ok(right, 'upright far-right counter bottle present');
});

test('W262: Butler greets with Happy Zilloween! during Zilloween', () => {
  const normal = ownerGreeting({ ownerGreeting: '' }, 1000, { zilloween: false });
  const zillo = ownerGreeting({ ownerGreeting: '' }, 1000, { zilloween: true });
  assert.equal(normal, 'Welcome home.');
  assert.equal(zillo, 'Happy Zilloween!');
});

test('W262: Starlit Night exposes all 3 signs, start-cloud flag, and EXIT plank', () => {
  assert.equal(STARLIT_NIGHT_SIGNS.start.text, 'Spacebar to Fly');
  assert.equal(STARLIT_NIGHT_SIGNS.congrats.text, 'Congratulations! You helped light up the night sky!');
  assert.equal(STARLIT_NIGHT_SIGNS.stay.text, 'Feel free to stay a while.');
  assert.equal(STARLIT_NIGHT_CLOUDS.filter((c) => c.startCloud).length, 1);
  assert.equal(PARADISE_EXIT_ART.starlit_night.plank, 'EXIT');
});
