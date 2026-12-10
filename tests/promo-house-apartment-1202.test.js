/**
 * Lane promo1202 (Austin 2026-12-02: "In Glitch, you weren't able to own a house and an apartment
 * ... somewhere on the website we should highlight that", with the places picker as the picture).
 * The Our additions band on /restoration/ gains a new way to play (tools/made-art/compare.json kind
 * "feature"): the game's own Your places window (X then H with a house and an apartment) beside a
 * few words on how Glitch did it, in place of a Tiny Speck picture; the home page's "A home of your
 * own" card says it in one sentence.
 * Glitch's rule: pols_canBuy refused a second location (GameServerJS locations/inc_pols.js 31-36,
 * houses_has_house), with the familiar's line in players/inc_houses.js 342-344, and the late game
 * closed the old houses and apartments (config_base.js 249 disable_old_pols).
 * Run: node --test tests/promo-house-apartment-1202.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildOurs, wordProblems, webpSize } from '../tools/made-art/build-data.mjs';
import { PLACES_ROUTE } from '../tools/made-art/compare-art.mjs';
import { compareProblems, loadCompare, loadRegister } from '../tools/inventions/scan.mjs';
import { oursBand } from '../tools/restoration/to-minn.mjs';
import { GAME_DIR, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const readJson = (path) => JSON.parse(readFileSync(join(GAME_DIR, path), 'utf8'));
const made = readJson('public/restoration/made.json');
const compare = readJson('tools/made-art/compare.json');
const catalog = readJson('public/assets/avatar/catalog.json');
const GSJS = [join(GAME_DIR, '..', 'glitch-GameServerJS'), join(GAME_DIR, '..', '..', 'glitch-GameServerJS')].find((p) => existsSync(join(p, 'players/inc_houses.js')));
const skipPhp = skipWithoutSite || phpSkip();

/** RestorationMade::drawOurs over `data`. */
function drawOurs(data) {
  const dir = mkdtempSync(join(tmpdir(), 'ours-'));
  const file = join(dir, 'in.json');
  writeFileSync(file, JSON.stringify(data));
  try {
    return execFileSync(PHP, ['-r', `require ${JSON.stringify(join(SITE_DIR, 'src/RestorationMade.php'))}; echo Groddle\\Minn\\RestorationMade::drawOurs(json_decode(file_get_contents(${JSON.stringify(file)}), true));`], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const piece = made.ours.find((p) => p.id === 'house-and-apartment');

describe('A house and an apartment in Our additions (made.json ours)', () => {
  it('is a new way to play: the places picker beside a few words on how Glitch did it, newest first', () => {
    assert.ok(piece, 'in made.json ours');
    // Newest first: house-and-apartment (decided 2026-12-02) comes right after the additions decided since
    // (treehouse-name-plank, 2026-12-07), ahead of every older one.
    const decided = made.ours.map((p) => p.decided);
    assert.deepEqual(decided, [...decided].sort().reverse(), 'made.json ours is newest first');
    assert.equal(piece.decided, '2026-12-02');
    assert.equal(made.ours.indexOf(piece), made.ours.filter((p) => p.decided > piece.decided).length, 'first of those decided on or before 2026-12-02');
    assert.equal(piece.kind, 'feature');
    assert.equal(piece.original, undefined, 'no Tiny Speck picture');
    assert.equal(piece.inGlitch.label, 'In Glitch');
    assert.match(piece.inGlitch.text, /One home at a time/);
    assert.match(piece.caption, /Glitch let you own one home; Groddle lets you keep both/);
    assert.match(piece.caption, /X, then H/);
    assert.match(piece.caption, /Your places/);
    assert.equal(piece.image.src, '/assets/made-art/compare/places-picker-ours.webp');
    assert.match(piece.image.alt, /Your places/);
    assert.match(piece.image.alt, /Gregarious Towers/);
    assert.deepEqual(wordProblems({ pieces: [], ours: [piece] }), []);
    assert.doesNotMatch(JSON.stringify(piece), /\b(?:I|we|We)\b/, 'no I or we on the website');
  });

  it('the picture is the game window at twice its 520 px, cut to the window, recorded with its route', () => {
    const file = 'public/assets/made-art/compare/places-picker-ours.webp';
    const size = webpSize(readFileSync(join(GAME_DIR, file)));
    assert.deepEqual(size, { w: 1040, h: 700 }, 'the Modern .home-card (520 px wide) at device scale 2');
    const row = compare.files[file];
    assert.match(row.made, /device scale 2/);
    assert.ok(row.made.includes(PLACES_ROUTE), 'the route that draws it');
    assert.match(PLACES_ROUTE, /homedemo=owned&homeapt=1/);
    // Drawn on the page smaller than its file, never bigger (tests/page-art-sharp.test.js's rule).
    assert.ok(piece.display.w <= size.w / 2 && piece.display.h <= size.h / 2, 'at most 1x CSS of the 2x file');
  });

  it('quotes Glitch\'s own refusal word for word', { skip: !GSJS && 'needs glitch-GameServerJS beside the game' }, () => {
    const houses = readFileSync(join(GSJS, 'players/inc_houses.js'), 'utf8');
    const quote = /“([^”]+)”/.exec(piece.inGlitch.text)[1];
    assert.ok(houses.includes(`txt = "This location is for sale. ${quote}";`), quote);
    const pols = readFileSync(join(GSJS, 'locations/inc_pols.js'), 'utf8');
    assert.match(pols, /if \(pc\.houses_has_house\(\)\)\{\s*return \{\s*ok: 0,\s*error: 'has_other'/);
    assert.match(readFileSync(join(GSJS, 'config_base.js'), 'utf8'), /var disable_old_pols = true;/);
  });

  it('buildOurs holds a feature to its words and its picture, and keeps the other additions as they were', () => {
    const odd = (patch) => {
      const c = structuredClone(compare);
      Object.assign(c.entries.find((e) => e.id === 'house-and-apartment'), patch);
      return () => buildOurs(c, undefined, { catalog });
    };
    assert.throws(odd({ inGlitch: undefined }), /a feature needs its image and inGlitch/);
    assert.throws(odd({ inGlitch: { label: 'In Glitch', text: '' } }), /a feature needs its image and inGlitch/);
    assert.throws(odd({ original: compare.entries.find((e) => e.original).original }), /neither a Tiny Speck picture nor parts/);
    assert.throws(odd({ kind: 'idea' }), /unknown kind idea/);
    for (const id of ['stat-icons', 'wardrobe-reimagined']) {
      const p = made.ours.find((x) => x.id === id);
      assert.equal(p.original.kind, 'original', id);
      assert.equal(p.kind, undefined, id);
    }
  });

  it('the compare rule: a feature may show a UI invention that points back; an art compare still needs a visual one', () => {
    const register = loadRegister();
    assert.deepEqual(compareProblems(register, loadCompare()), []);
    assert.equal(register.entries.find((e) => e.id === 'home-places-picker').compare, 'house-and-apartment');
    const asArt = structuredClone(compare);
    delete asArt.entries.find((e) => e.id === 'house-and-apartment').kind;
    assert.match(compareProblems(register, asArt).join('\n'), /compare house-and-apartment: home-places-picker is not a visual invention/);
  });
});

describe('On the site and the pages', () => {
  it('RestorationMade draws the In Glitch words first, then the picture, on a feature card', { skip: skipPhp }, () => {
    const html = drawOurs(made);
    // The card from its own <article> (a newer addition's card may come before it).
    const card = html.slice(html.indexOf('<article class="made-piece made-piece-feature" id="ours-a-house-and-an-apartment"'));
    assert.match(card, /^<article class="made-piece made-piece-feature" id="ours-a-house-and-an-apartment"/);
    const one = card.slice(0, card.indexOf('</article>'));
    assert.ok(one.indexOf('made-fig-glitch') < one.indexOf('made-fig-made'), 'Glitch first');
    assert.match(one, /<blockquote class="made-glitch"><p>One home at a time\./);
    assert.match(one, /<figcaption>In Glitch<\/figcaption>/);
    assert.match(one, /<img src="\/assets\/made-art\/compare\/places-picker-ours\.webp" alt="The Home window titled Your places\./);
    assert.match(one, /width="1040" height="700"/);
    assert.match(one, /style="--pair:(\d+);--pairmax:\d+"/);
    assert.equal(Number(/--pair:(\d+)/.exec(one)[1]), 200 + piece.display.w, 'words box plus the picture');
    assert.doesNotMatch(one, /made-fig-original|—/);
    // The other additions are drawn as before.
    assert.match(html, /<article class="made-piece" id="ours-stat-icons"/);
  });

  it('the site styles the words box from the theme tokens, both themes', { skip: skipWithoutSite }, () => {
    const css = readFileSync(sitePath('style.css'), 'utf8');
    const rule = /\.made-glitch \{([^}]*)\}/.exec(css)?.[1] || '';
    assert.match(rule, /background: var\(--track\)/);
    assert.match(rule, /color: var\(--fg\)/);
    assert.doesNotMatch(rule, /#[0-9a-f]{3,6}\b/i, 'no fixed colour');
    assert.match(css, /\.made-piece-feature \.made-pair \{ flex-wrap: wrap; \}/);
  });

  it('the compare popup opens a feature card on its one picture (the words are not a picture)', () => {
    const js = readFileSync(join(GAME_DIR, 'public/restoration/made-compare.js'), 'utf8');
    assert.match(js, /const figsOf = \(piece\) => \[\.\.\.piece\.querySelectorAll\('\.made-pair > \.made-fig'\)\]\.filter\(\(fig\) => \$\('\.made-frame img', fig\)\);/);
    assert.equal((js.match(/const figs = figsOf\(piece\);/g) || []).length, 2);
  });

  it('the Our additions lead says how a feature card reads; the home page card says it in one sentence', () => {
    assert.match(oursBand(), /Where Groddle plays differently, a few words say how Glitch did it\./);
    const home = readFileSync(join(GAME_DIR, 'public/index.html'), 'utf8');
    // landing1207: the four homes have a section of their own; its lead says it, in place of the one card.
    const homes = home.slice(home.indexOf('<h2 id="homes-h">'));
    const lead = homes.slice(homes.indexOf('<p class="section-lead">'), homes.indexOf('</p>')).replace(/\s+/g, ' ');
    assert.match(lead, /Glitch let each player own one home\. Here you can keep one of each kind at the same time:/);
  });
});
