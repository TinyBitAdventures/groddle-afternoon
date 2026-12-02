// Report 803: the Esquibeth song the glyph checks must be the song the ghost plays, note for note
// (repeats included), on the bells the original's sockets rang, with one staff mark per note.
// Evidence: bell matching of ESQUIBETH_PLAYBACK_A/AB/ABC.mp3 and a player's footage of the original
// (E E G D in the Eastern Grotto at 110.4-114.5 s, E E G D D E C in the Western at 219.7-229.1 s).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import('../public/js/quest-rooms/esquibeth.js?v=662c88f1');
const { ESQUIBETH_STAFFS } = await import('../public/js/quest-rooms/esquibeth-art.js?v=fe515887');
const { BELLS, SONGS } = mod;

const letter = (n) => BELLS[n].slice(3, 4);
const byLetter = Object.fromEntries(Object.entries(BELLS).map(([n, b]) => [b.slice(3, 4), Number(n)]));
const notes = (s) => s.split(' ').map((l) => byLetter[l]);
/** The ghost's takes, bell by bell. */
const TAKES = {
  waterfall_01: 'E E G D',
  waterfall_02: 'E E G D D E C',
  waterfall_03: 'E E G D D E C C A C D',
};
/** The bells from low to high. */
const PITCH = { A: 0, C: 1, D: 2, E: 3, G: 4 };
const play = (song, seq) => seq.reduce((s, n) => mod.songStep(song, s.entered, n), { entered: [] });

/** Bell onsets in an mp3 (seconds), by spectral flux through ffmpeg; null without ffmpeg. */
function onsets(file) {
  const SR = 22050;
  let buf;
  try {
    buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 });
  } catch {
    return null;
  }
  const x = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const W = 1024;
  const hop = Math.round(0.01 * SR);
  const bins = [];
  for (let k = Math.ceil((150 * W) / SR); k <= Math.floor((3000 * W) / SR); k++) {
    const c = new Float32Array(W);
    const s = new Float32Array(W);
    for (let n = 0; n < W; n++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (W - 1));
      c[n] = h * Math.cos((2 * Math.PI * k * n) / W);
      s[n] = h * Math.sin((2 * Math.PI * k * n) / W);
    }
    bins.push([c, s]);
  }
  let prev = new Float32Array(bins.length);
  const flux = [];
  for (let i = -W; i + W <= x.length; i += hop) {
    const m = new Float32Array(bins.length);
    bins.forEach(([c, s], b) => {
      let re = 0;
      let im = 0;
      for (let n = 0; n < W; n++) {
        const v = i + n >= 0 ? x[i + n] : 0;
        re += v * c[n];
        im += v * s[n];
      }
      m[b] = Math.hypot(re, im);
    });
    let f = 0;
    for (let b = 0; b < m.length; b++) f += Math.max(0, m[b] - prev[b]);
    flux.push([(i + W) / SR, f]);
    prev = m;
  }
  const top = Math.max(...flux.map(([, f]) => f));
  const out = [];
  for (let k = 1; k < flux.length - 1; k++) {
    const [t, f] = flux[k];
    if (f > top * 0.45 && f >= flux[k - 1][1] && f >= flux[k + 1][1] && !(out.length && t - out.at(-1) < 0.2)) out.push(t);
  }
  return out;
}

describe('report 803: the Esquibeth song', () => {
  for (const stage of Object.keys(TAKES)) {
    it(`${stage}: the checked song is the song the ghost plays`, () => {
      assert.deepEqual(SONGS[stage].map(letter).join(' '), TAKES[stage]);
      assert.equal(play(SONGS[stage], notes(TAKES[stage])).done, true);
    });
  }

  it('rings the bells the original sockets rang (left E, top G, right D, lower left C)', () => {
    const at = (glyph, n) => mod.glyphPlacement(glyph).sockets[n];
    // Eastern Grotto: three sockets, left / top / right.
    const e = { 1: at('waterfall_01', 1), 2: at('waterfall_01', 2), 3: at('waterfall_01', 3) };
    assert.ok(e[1].x < e[2].x && e[2].x < e[3].x && e[2].y < e[1].y && e[2].y < e[3].y);
    assert.deepEqual([1, 2, 3, 4, 5].map(letter), ['E', 'G', 'D', 'C', 'A']);
    const w4 = at('waterfall_02', 4);
    assert.ok(w4.x < at('waterfall_02', 3).x && w4.y > at('waterfall_02', 1).y, 'socket 4 is the lower left');
  });

  it('ties the songs, the beats, the staffs and the takes to one source', () => {
    for (const stage of Object.keys(TAKES)) {
      const phrases = [...mod.STAGE_PHRASES[stage]];
      assert.deepEqual(SONGS[stage], phrases.flatMap((p) => mod.PHRASES[p].map(([n]) => n)));
      assert.deepEqual(mod.SONG_BEATS[stage], phrases.flatMap((p) => mod.PHRASES[p].map(([, b]) => b * mod.BEAT_MS)));
      // Each take is the start of the next.
      assert.deepEqual(mod.SONG_BEATS_MS.slice(0, SONGS[stage].length), mod.SONG_BEATS[stage]);
      // The staff over the glyph has one mark per note, the layout names that staff.
      assert.equal(mod.stageLayout(stage).glyph.staff, mod.STAGE_STAFFS[stage]);
      assert.equal(ESQUIBETH_STAFFS[mod.STAGE_STAFFS[stage]].length, SONGS[stage].length);
    }
  });

  it("finds the song's notes at its beats in each playback take", (t) => {
    for (const [stage, key] of Object.entries(mod.PLAYBACK_SOUNDS)) {
      const heard = onsets(join(root, 'public/assets/audio/sfx', `${key}.mp3`));
      if (!heard) return t.skip('needs ffmpeg');
      assert.equal(heard.length, SONGS[stage].length, `${key}: ${heard.map((s) => s.toFixed(2)).join(' ')}`);
      // The flux peaks a frame or two after the bell starts.
      heard.forEach((s, i) => {
        const want = (mod.PLAYBACK_LEAD_MS + mod.SONG_BEATS[stage][i]) / 1000;
        assert.ok(s - want >= -0.02 && s - want <= 0.05, `${key} note ${i + 1}: heard ${s.toFixed(3)} s, beat ${want.toFixed(3)} s`);
      });
    }
  });

  it('lights the mark of the note just played, so rising notes rise', () => {
    for (const stage of Object.keys(TAKES)) {
      const place = mod.glyphPlacement(stage);
      const dots = mod.staffDots(stage, place);
      assert.equal(dots.length, place.marks.length);
      dots.forEach((d, i) => {
        assert.equal(d.n, SONGS[stage][i]);
        assert.equal(d.mark, place.marks[i]);
      });
      // Wherever the tune moves and the mark moves clearly, they move the same way (the staff curves,
      // so a repeated note or a small step can sit a little higher or lower on the arc).
      for (let i = 1; i < dots.length; i++) {
        const dp = PITCH[letter(dots[i].n)] - PITCH[letter(dots[i - 1].n)];
        const dy = (dots[i - 1].mark.y - dots[i].mark.y) / place.scale;
        if (dp !== 0 && Math.abs(dy) > 2) assert.equal(Math.sign(dy), Math.sign(dp), `${stage} note ${i + 1}`);
      }
    }
  });
});
