import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cameraLeftEdge } from '../public/js/features/camera-mode-feature.js?v=4bcb6c88';
import { capturePicture } from '../public/js/features/bug-report-feature.js?v=100d77e2';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Dec 21 morning fixes (#1408, #1679, #1680)', () => {
  it('#1408: game.js exposes confirmIncubationLeave and neighbours-mp-feature gates visitHome, visitApartment, and visitTreehouse', () => {
    const gameSrc = read('public/game.js');
    assert.match(gameSrc, /confirmIncubationLeave:\s*\(tsid,\s*opts = \{\}\)\s*=>\s*confirmIncubationLeave\(tsid,\s*opts\)/);

    const nbSrc = read('public/js/features/neighbours-mp-feature.js');
    const visitHomeBody = nbSrc.slice(nbSrc.indexOf('async function visitHome('), nbSrc.indexOf('async function show('));
    assert.match(
      visitHomeBody,
      /if \(!resume && engine\.confirmIncubationLeave && !\(await engine\.confirmIncubationLeave\(visitSceneTsid\(Number\(ownerId\) \|\| 0, room, floor\)\)\)\) return false;/,
      'visitHome must prompt before leaving incubating eggs'
    );
    const visitAptBody = nbSrc.slice(nbSrc.indexOf('async function visitApartment('), nbSrc.indexOf('async function enterApartmentVisit('));
    assert.match(
      visitAptBody,
      /if \(engine\.confirmIncubationLeave && !\(await engine\.confirmIncubationLeave\(visitSceneTsid\(owner, 'apartment', roomNo\)\)\)\) return false;/,
      'visitApartment must prompt before leaving incubating eggs'
    );
    const visitTreeBody = nbSrc.slice(nbSrc.indexOf('async function visitTreehouse('), nbSrc.indexOf('async function enterTreehouseVisit('));
    assert.match(
      visitTreeBody,
      /if \(engine\.confirmIncubationLeave && !\(await engine\.confirmIncubationLeave\(visitSceneTsid\(owner, 'treehouse', roomNo\)\)\)\) return false;/,
      'visitTreehouse must prompt before leaving incubating eggs'
    );
  });

  it('#1679: cameraLeftEdge uses negative cameraLeft/worldLeft for Treehouse yard and Tower Apartment ledge', () => {
    assert.equal(cameraLeftEdge({ cameraLeft: -1860, worldLeft: -1860 }), -1860);
    assert.equal(cameraLeftEdge({ worldLeft: -640 }), -640);
    assert.equal(cameraLeftEdge({ cameraLeft: 0, worldLeft: -1860 }), 0);
    assert.equal(cameraLeftEdge({}), 0);

    const camSrc = read('public/js/features/camera-mode-feature.js');
    assert.doesNotMatch(camSrc, /cam\.x <= 0\b/, 'camera-mode-feature must not hardcode left pan clamp to 0');
    assert.match(camSrc, /if \(next\.x < look\.x && cam\.x <= cameraLeftEdge\(engine\)\) next\.x = look\.x;/);
    assert.match(camSrc, /if \(dirs\.x < 0 && cam\.x <= cameraLeftEdge\(engine\)\) next\.x = look\.x;/);

    const gameSrc = read('public/game.js');
    assert.match(gameSrc, /get cameraLeft\(\) \{\s*return sceneCameraLeft\(\);\s*\}/);
  });

  it('#1680: capturePicture without UI keeps the full visible canvas height instead of slicing off the bottom pack-reserve band', () => {
    const JPEG = (bytes) => 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil((bytes * 4) / 3));
    const drawn = [];
    const doc = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillRect() {}, drawImage: (...a) => drawn.push(a) }),
        toDataURL: () => JPEG(60_000),
      }),
    };
    // Mirrors Osprey's 1829x1061 Modern desktop viewport where camera.h is 132 world px shorter than viewH.
    const frame = { width: 1280, height: 742 };
    const engine = {
      camera: { w: 1280, h: 614, viewH: 742 },
      snapshotCanvas: () => frame,
    };
    const shot = capturePicture(engine, doc);
    assert.ok(shot);
    assert.equal(shot.width, 1280);
    assert.equal(shot.height, 742, 'must preserve full 742px height rather than cropping to 614px');
    assert.deepEqual(drawn[0].slice(1), [0, 0, 1280, 742, 0, 0, 1280, 742]);
  });
});
