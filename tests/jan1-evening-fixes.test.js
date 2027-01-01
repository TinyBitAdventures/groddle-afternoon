import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { EVENT_PIECES, decorXLimit, normalizeEventDecor } from '../public/js/host-event.js?v=5ebe6437';
import { homeToFeatures } from '../public/js/exploration.js?v=b09302ac';

const root = join(import.meta.dirname, '..');

describe('Jan 1 evening /groddle-check fixes', () => {
  it('#2336/#2338: Hell redirect is unbypassable in enterStreet & engine.enter, and races/crowns/hog-haul tear down on leave', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /features\.query\('hellRedirect', tsid, engine\)/);
    const hell = readFileSync(join(root, 'public/js/features/hell-feature.js'), 'utf8');
    assert.match(hell, /hellRedirect\(tsid\)/);
    assert.match(hell, /!onHell && engine\.param\('helldemo'\) !== 'dead'/);
    const races = readFileSync(join(root, 'public/js/features/races-feature.js'), 'utf8');
    assert.match(races, /if \(run && !isRaceSceneTsid\(street\?\.tsid\)\)/);
    assert.match(races, /if \(tsid && wasInScene && !dead\)/);
  });

  it('#2337 & #2332(b,c): Party Hall tables have standing platforms, wide decor clamps inside inner walls, and flip survives normalization', () => {
    const tables = ['long_table', 'mosaic_table', 'white_tablecloth', 'hamburger_table', 'show_stage', 'snocone_counter', 'snobunny_table'];
    for (const id of tables) {
      const def = EVENT_PIECES[id];
      assert.ok(def, `table ${id} exists`);
      assert.ok(def.plats || (def.furClass && def.furId), `table ${id} has platform source`);
      assert.ok(def.platScale > 0, `table ${id} has positive platScale`);
    }
    const ev = { venue: 'party_hall', decor: {} };
    const bannerLimit = decorXLimit(ev, EVENT_PIECES.plank_banner);
    assert.ok(bannerLimit <= 844 - 270, `plank_banner (w=540) clamps inside inner wall (got ${bannerLimit})`);
    const norm = normalizeEventDecor({
      pieces: [
        { slot: 'banner', piece: 'plank_banner', x: 999, flip: true },
        { slot: 'table', piece: 'mosaic_table', x: -999, flip: true },
      ],
    }, 'disco');
    const banner = norm.pieces.find((p) => p.piece === 'plank_banner');
    const table = norm.pieces.find((p) => p.piece === 'mosaic_table');
    assert.equal(banner.x, bannerLimit);
    assert.equal(banner.flip, undefined, 'sign banners never flip');
    assert.equal(table.x, -decorXLimit(ev, EVENT_PIECES.mosaic_table));
    assert.equal(table.flip, true, 'non-sign table preserves flip');
  });

  it('#2328 (Friendly): street loading page includes Dust Traps in homeToFeatures', () => {
    const features = homeToFeatures({ counts: { dust_trap: 3 } });
    assert.ok(features.some((line) => /3 Dust Traps/.test(line)), `expected Dust Traps in ${JSON.stringify(features)}`);
    const one = homeToFeatures({ counts: { dust_trap: 1 } });
    assert.ok(one.some((line) => /1 Dust Trap\b/.test(line)), `expected 1 Dust Trap in ${JSON.stringify(one)}`);
  });

  it('#2313 (kleftis): Go Jump In A Hole requires find_ix_hole before find_groddle_ladder triggers', () => {
    const src = readFileSync(join(root, 'public/js/quest-offers.js'), 'utf8');
    assert.match(src, /counter:\s*'find_groddle_ladder',\s*event:\s*'street_entered:groddle_ladder',\s*whenProgress:\s*\{\s*find_ix_hole:\s*1\s*\}/);
  });

  it('#2339(c) (Blastkat): Color Unblocking crab does not ask for unplayable tunes', () => {
    const src = readFileSync(join(root, 'public/js/quest-rooms/color-unblocking.js'), 'utf8');
    assert.doesNotMatch(src, /listen to some tunes/i);
    assert.doesNotMatch(src, /Loves a good tune/i);
  });

  it('#2329 (Friendly): rl.py extract_report_ids ignores board/forum/refs.db #N tokens and keeps report #N', () => {
    const py = `
import sys
sys.path.insert(0, '/home/austin/Documents/glitch-audit/tools/report-ledger')
import rl
assert rl.extract_report_ids('board General #10') == []
assert rl.extract_report_ids('Forum Ideas Thread #23 Post #75') == []
assert rl.extract_report_ids('refs.db #2338') == []
assert rl.extract_report_ids('Unexpected error #1017') == []
assert rl.extract_report_ids('report #629') == [629]
assert rl.extract_report_ids('reports #2144, #2148 and #2186') == [2144, 2148, 2186]
assert rl.extract_report_ids('#555') == [555]
print('OK')
`;
    const out = execFileSync('python3', ['-c', py], { encoding: 'utf8' }).trim();
    assert.equal(out, 'OK');
  });
});
