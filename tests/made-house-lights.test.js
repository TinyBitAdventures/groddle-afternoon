/**
 * Lights on at night, a showcase in Our additions on /restoration/ (lane madeshow, Austin 2026-12-10: "With the
 * new light changes, we should add a screenshot comparison showing a house during the day and the night with
 * their lights turned on as a showcase of something new to Groddle"). tools/made-art/compare.json gains a new
 * way to play (kind "feature", invention homes-at-night) shown by two pictures of ours, `before` (the room by
 * day) then the image (the same room at night, its lamps lit), both composed by tools/made-art/compare-art.mjs
 * houselights; the In Glitch words open the card's words under them (the site's src/RestorationMade.php).
 * Glitch had no night indoors: the client drew no world tint at all (game.js dametime notes; glitch-client
 * TimeController.as only names the hour) and a placed lamp always showed its lit frame.
 * Run: node --test tests/made-house-lights.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildOurs, wordProblems } from '../tools/made-art/build-data.mjs';
import { HOUSELIGHTS_ROUTE } from '../tools/made-art/compare-art.mjs';
import { compareProblems, loadCompare, loadRegister } from '../tools/inventions/scan.mjs';
import { imageSize } from '../tools/image-size.mjs';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const readJson = (path) => JSON.parse(readFileSync(join(GAME_DIR, path), 'utf8'));
const made = readJson('public/restoration/made.json');
const compare = readJson('tools/made-art/compare.json');
const catalog = readJson('public/assets/avatar/catalog.json');
const skipPhp = skipWithoutSite || phpSkip();
const piece = made.ours.find((p) => p.id === 'house-lights-at-night');

function drawOurs(data) {
  const dir = mkdtempSync(join(tmpdir(), 'lights-'));
  const file = join(dir, 'in.json');
  writeFileSync(file, JSON.stringify(data));
  try {
    return execFileSync(PHP, ['-r', `require ${JSON.stringify(join(SITE_DIR, 'src/RestorationMade.php'))}; echo Groddle\\Minn\\RestorationMade::drawOurs(json_decode(file_get_contents(${JSON.stringify(file)}), true));`], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('Lights on at night in Our additions (made.json ours)', () => {
  it('is a new way to play shown by two pictures of ours: by day, then at night with the lamps on', () => {
    assert.ok(piece, 'in made.json ours');
    assert.equal(piece.kind, 'feature');
    assert.equal(piece.invention, 'homes-at-night');
    assert.equal(piece.original, undefined, 'no Tiny Speck picture');
    assert.equal(piece.before.label, 'By day');
    assert.equal(piece.image.label, 'At night, lamps on');
    assert.equal(piece.before.src, '/assets/made-art/compare/houselights-day.webp');
    assert.equal(piece.image.src, '/assets/made-art/compare/houselights-night.webp');
    // The same camera spot: the two pictures are one size, about 1200 px wide like the other compare shots.
    assert.deepEqual([piece.before.w, piece.before.h], [piece.image.w, piece.image.h]);
    assert.equal(piece.image.w, 1200);
    for (const side of [piece.before, piece.image]) {
      const file = join(GAME_DIR, 'public', side.src);
      assert.deepEqual(imageSize(file), { w: side.w, h: side.h, format: 'webp' }, side.src);
      assert.ok(side.alt.length > 40, 'says what the picture shows');
    }
    // Newest first, still.
    const decided = made.ours.map((p) => p.decided);
    assert.deepEqual(decided, [...decided].sort().reverse());
  });

  it('says only what is true of Glitch, what Groddle adds, how the light is balanced and where to see it, plainly', () => {
    assert.equal(piece.inGlitch.label, 'In Glitch');
    assert.match(piece.inGlitch.text, /^No night indoors\./);
    assert.match(piece.inGlitch.text, /lit picture, day or night/);
    assert.match(piece.caption, /grow dark/);
    assert.match(piece.caption, /Bright, Soft or Low, or turned off/);
    assert.match(piece.caption, /strip light underneath/);
    const facts = Object.fromEntries(piece.facts.map((f) => [f.label, f.text]));
    assert.match(facts['How the light is balanced'], /soft ceiling/);
    assert.match(facts['In the game'], /pick Light to dim it/);
    assert.match(facts.Licence, /Tiny Speck's art, under CC0 1\.0/);
    assert.deepEqual(wordProblems({ pieces: [], ours: [piece] }), []);
    assert.doesNotMatch(JSON.stringify(piece), /—/);
  });

  it('the register points back: homes-at-night shows this compare (no longer "no original")', () => {
    const register = loadRegister();
    const e = register.entries.find((x) => x.id === 'homes-at-night');
    assert.equal(e.compare, 'house-lights-at-night');
    assert.equal(e.noCompare, undefined);
    assert.deepEqual(compareProblems(register, loadCompare()), []);
  });

  it('buildOurs takes `before` only on a feature, with its file, label and alt, and checks its picture', () => {
    const odd = (id, patch) => {
      const c = structuredClone(compare);
      Object.assign(c.entries.find((e) => e.id === id), patch);
      return () => buildOurs(c, undefined, { catalog });
    };
    const before = compare.entries.find((e) => e.id === 'house-lights-at-night').before;
    assert.throws(odd('house-lights-at-night', { before: { ...before, alt: '' } }), /before is a feature's first picture, with its file, label and alt/);
    assert.throws(odd('stat-icons', { before }), /before is a feature's first picture, with its file, label and alt/);
    const c = structuredClone(compare);
    c.files[before.file] = { ...c.files[before.file], sha256: '0'.repeat(64) };
    assert.throws(() => buildOurs(c, undefined, { catalog }), /houselights-day\.webp no longer matches its hash/);
  });

  it('compare-art draws the room from the game: the furnished demo room, its lamps lit, at day and night', () => {
    assert.match(HOUSELIGHTS_ROUTE, /homedemo=decorate/);
    for (const [name, when] of [['houselights-day.webp', 'day'], ['houselights-night.webp', 'night']]) {
      const row = compare.files[`public/assets/made-art/compare/${name}`];
      assert.ok(row, name);
      assert.ok(row.made.includes(`${HOUSELIGHTS_ROUTE}&timedemo=${when}`), `${name}: the same room, ${when}`);
      assert.match(row.what, /under-shelf lights, the wall lamp at Soft/);
    }
  });
});

describe('On the site', () => {
  it('RestorationMade draws both pictures across the top, by day first, and the In Glitch words open the words', { skip: skipPhp }, () => {
    const html = drawOurs(made);
    const from = html.indexOf('<article class="made-piece made-piece-feature" id="ours-lights-on-at-night"');
    assert.ok(from >= 0);
    const card = html.slice(from, html.indexOf('</article>', from));
    const pair = card.slice(card.indexOf('<div class="made-pair">'), card.indexOf('<div class="made-words">'));
    assert.match(pair, /^<div class="made-pair"><figure class="made-fig made-fig-before" style="[^"]+"><span class="made-frame"><img src="\/assets\/made-art\/compare\/houselights-day\.webp"/);
    assert.ok(pair.indexOf('houselights-day') < pair.indexOf('houselights-night'), 'day first');
    assert.match(pair, /<figcaption>By day<\/figcaption>/);
    assert.match(pair, /<figure class="made-fig made-fig-made"[^>]*>.*<figcaption>At night, lamps on<\/figcaption>/);
    assert.doesNotMatch(pair, /made-fig-glitch|made-glitch/, 'the words are not in the pair');
    const words = card.slice(card.indexOf('<div class="made-words">'));
    assert.match(words, /<p class="made-when">Kept 8 December 2026<\/p><div class="made-glitch-words"><p class="made-glitch-label">In Glitch<\/p><blockquote class="made-glitch"><p>No night indoors\./);
    assert.ok(words.indexOf('made-glitch-words') < words.indexOf('made-caption'), 'Glitch first, then Groddle');
  });
});
