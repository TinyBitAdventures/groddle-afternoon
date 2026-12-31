/**
 * I1098 (Austin 2026-12-30): the Bureaucratic Halls play Tiny Speck's own muzak for them.
 * Run: node --test tests/i1098-bureaucratic-hall-muzak.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ambientPlaylist, arrivalMusicFile, resolveAmbientTheme, setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';

const pub = join(import.meta.dirname, '../public');
setAmbientMusicConfig(JSON.parse(readFileSync(join(pub, 'assets/content/ambient-music.json'), 'utf8')));

describe('I1098: Bureaucratic Hall muzak', () => {
  it('the one way into any hall names it, and it loops alone', () => {
    const code = readFileSync(join(pub, 'js/features/bureaucratic-halls-feature.js'), 'utf8');
    assert.equal(code.split('engine.enterScene(').length, 2, 'one way in for all three halls');
    assert.match(code, /musicFile: 'BUREAUCRATIC_HALL_MUZAK'/);
    const theme = resolveAmbientTheme({ hubId: 'scene', hubName: 'Gregarious Grange', musicFile: arrivalMusicFile('BUREAUCRATIC_HALL_MUZAK') });
    const list = ambientPlaylist(theme);
    assert.deepEqual(list, { tracks: ['assets/audio/sfx/BUREAUCRATIC_HALL_MUZAK.mp3'], start: 0, loop: true });
    assert.ok(existsSync(join(pub, list.tracks[0])));
  });

  it('the street outside keeps its own music', () => {
    assert.notEqual(resolveAmbientTheme({ hubId: '58', hubName: 'Groddle Meadow' }), 'street:BUREAUCRATIC_HALL_MUZAK');
  });
});
