// The small fixes of the 2026-12-23 check (Austin: Explainer dec-22-late-check, call 306 A, 307 A, 308 A).
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { _setShowroomTestState, housingShowroomFeature } from '../public/js/features/housing-showroom-feature.js?v=ed22a6b2';
import { lookInsideHome } from '../public/js/housing-showroom.js?v=b98ff264';
import { powdersFeature } from '../public/js/features/powders-feature.js?v=6f55b0df';
import { formatBuffRemaining } from '../public/js/buffs.js?v=8ca55cca';
import { glassesArticle, GLASSES } from '../tools/glasses/build.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('#1737: a model home leads out to where it stands', () => {
  afterEach(() => { _setShowroomTestState(null); delete globalThis.groddlePractice; });
  const look = lookInsideHome('GQF0200000001', 201);

  it('its door goes to its own building, not the practice first street', () => {
    _setShowroomTestState({ active: true, place: look.place });
    assert.equal(housingShowroomFeature.homeReturnTo(), null, 'the plain Showroom has no building');
    _setShowroomTestState({ active: true, place: look.place, look });
    const back = housingShowroomFeature.homeReturnTo();
    assert.equal(back.tsid, 'GQF0200000001');
    assert.equal(back.label, 'Amerran Villa Apartments');
  });

  it('from there the next sign opens the next model in the same tab', () => {
    const src = read('public/js/features/housing-showroom-feature.js');
    assert.match(src, /groddlePractice === true && !st\.look\)/);
    assert.match(src, /if \(st\.look\) \{\s+globalThis\.location\?\.assign\?\.\(lookInsideHref\(home/);
  });
});

describe('#1751: Bog Sac Powder counts down in the buff strip', () => {
  it('a row while the street has it, for everyone there, and none after', () => {
    const now = Date.now();
    const engine = { streetTsid: 'LBOGTIMERTEST', mode: 'solo', state: {} };
    assert.deepEqual(powdersFeature.buffStripRows(engine, now), []);
    powdersFeature.bogSacSynced('LBOGTIMERTEST', { day: new Date(now).toISOString().slice(0, 10), left: 90_000 }, engine);
    const rows = powdersFeature.buffStripRows(engine, now);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].def.name, 'Bog Sac Powder');
    assert.match(formatBuffRemaining(rows[0], now), /^1:3[01]$/);
    assert.deepEqual(powdersFeature.buffStripRows(engine, now + 95_000), []);
    assert.deepEqual(powdersFeature.buffStripRows({ ...engine, streetTsid: 'LANOTHERSTREET' }, now), []);
  });
});

describe('#1750: no arm sticks out behind a mask', () => {
  it('every pair stops at the ear', () => {
    for (const g of GLASSES) {
      const xs = Object.values(glassesArticle(g).shapes).flatMap((s) => s.p).flatMap((p) => (p.d.match(/-?[\d.]+ -?[\d.]+/g) || []).map((v) => Number(v.split(' ')[0])));
      assert.ok(Math.min(...xs) >= -16.5, `${g.name} reaches ${Math.min(...xs)}`);
    }
  });
});

describe('#1726: a stack lifted off a cabinet shelf leaves the board behind', () => {
  it('neither the drag picture nor the touch copy draws it', () => {
    const src = read('public/js/ui/storage-windows.js');
    assert.match(src, /\.hst-slot\.is-lifting::after, \.hst-slot\.pack-touch-ghost::after \{ content: none; \}/);
    assert.match(src, /classList\.add\('is-lifting'\);\s+requestAnimationFrame\(\(\) => b\.classList\.remove\('is-lifting'\)\)/);
  });
});

describe('#1744: the Away button', () => {
  it('toggles as key 4 does, and its own press does not wake you first', () => {
    const game = read('public/game.js');
    assert.match(game, /toggleAfk\(\) \{\s+playEmoteKey\('afk'\);/);
    assert.match(game, /closest\?\.\('\[data-afk-toggle\]'\)\) return;/);
    assert.match(read('public/js/features/realtime-feature.js'), /'data-afk-toggle': ''/);
  });
});
