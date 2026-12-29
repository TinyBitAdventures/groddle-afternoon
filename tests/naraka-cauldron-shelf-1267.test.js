/**
 * #1267: the Panka Surazu Cauldron stood in mid-air over the Hell Bar door (x -167, y -384, read from
 * door art: no ledge is there). A player footage frame (Info mode on Panka Surazu, the "Cauldron" tag at
 * the top left of the view) shows it on the high floating rock shelf east of the Hell Bar: the frame
 * matches our render of the street with its top left at about x 798, y -720, the shelf's pointed west
 * end under the tag. It stands on that shelf's platform now, feet on its top line, still within GSJS's
 * 800 px pick-up reach from the floor below (cauldron.js verbs.pickup proximity_override).
 * Run: node --test tests/naraka-cauldron-shelf-1267.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NARAKA_DRINKS, NARAKA_DRINK_REACH, narakaDrinkPoint } from '../public/js/naraka-drinks.js?v=33ce44b0';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PANKA = 'GA5RPAFK9OE28GN';
const street = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${PANKA}.json`), 'utf8'));
const cauldron = NARAKA_DRINKS.find((d) => d.id === 'panka-surazu-cauldron');

const lineY = (p, x) => p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
const under = (x) => street.platforms.filter((p) => x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2));

describe('#1267 the Panka Surazu Cauldron on its rock shelf', () => {
  it('stands on a platform of the street, feet on its top line', () => {
    assert.ok(cauldron, 'a spot');
    assert.equal(cauldron.report, 1267);
    const shelf = street.platforms.find((p) => p.id === cauldron.platform);
    assert.ok(shelf, `a ledge (${cauldron.platform}), not a y in mid-air`);
    assert.equal(cauldron.y, undefined);
    const at = narakaDrinkPoint(cauldron, street);
    assert.ok(at);
    assert.equal(at.sourceY, Math.round(lineY(shelf, cauldron.x)));
    assert.equal(at.y, at.sourceY - street.bounds.t);
  });

  it('is the high floating shelf east of the Hell Bar, where the frame shows it', () => {
    assert.equal(cauldron.platform, 'plat_1330392363065');
    assert.equal(cauldron.x, 980);
    const door = street.doors.find((d) => d.sprite === 'door_asset_hell_bar_entrance_01a');
    const doorX = door.x + street.bounds.l;
    assert.ok(cauldron.x - doorX > 1000, `x ${cauldron.x} east of the door at ${doorX}, not over it`);
    // Floating: the walkable line under it is the floor, far below.
    const at = narakaDrinkPoint(cauldron, street);
    const below = under(cauldron.x).map((p) => lineY(p, cauldron.x)).filter((y) => y > at.sourceY + 20);
    const floor = Math.min(...below);
    const height = floor - at.sourceY;
    assert.ok(height > 500, `${height} px over the floor`);
    assert.ok(height < NARAKA_DRINK_REACH, `${height} px: picked up from the floor, within GSJS's 800 px`);
  });

  it('every Naraka spot stands on a ledge of its street', () => {
    for (const d of NARAKA_DRINKS) {
      const s = d.street === PANKA ? street : JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${d.street}.json`), 'utf8'));
      assert.ok(s.platforms.some((p) => p.id === d.platform), `${d.id} on a platform`);
      assert.ok(narakaDrinkPoint(d, s), d.id);
    }
  });
});
