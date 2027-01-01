/**
 * #1174: the Encyclopedia drew each skill as its primary Giant's icon, while the game (js/familiar.js
 * skillArtFor) and the site's player pages (PlayerPages::skillRows) show Tiny Speck's skill card art
 * (assets/imagination/cards/art_skill_<family>.svg, else art_brain.svg). Now the Skills list, a skill's
 * page, its tiles elsewhere and the search all use the picture skillArtFor gives, cropped to the card's
 * middle (catalog.css .ency-crop), and the skill's Giants stay on its page.
 * Run: node --test tests/encyclopedia-skill-art-1174.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skillArtFor } from '../public/js/familiar.js?v=3e8b85a8';
import { CARD_ART_LAYERS } from '../public/js/imagination-data.js?v=97e742bd';
import { cropVars, drawnScale, makeParts } from '../tools/encyclopedia/parts.mjs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const art = (id) => skillArtFor(id, CARD_ART_LAYERS);
const bare = (src) => src.replace(/^(?:\.\.\/)+/, '').split(/[?#]/)[0];

test('#1174: every tile on the Skills list is the skill art skillArtFor gives, cropped', () => {
  const html = read('encyclopedia/skills/index.html');
  const tiles = [...html.matchAll(/<a class="ency-tile[^"]*" href="[^"]*\/skills\/([^/"]+)\/"><span class="ency-tile-pic">(.*?)<\/span> <span class="ency-tile-name">/g)];
  assert.ok(tiles.length > 100, `${tiles.length} skill tiles`);
  const wrong = [];
  for (const [, id, pic] of tiles) {
    const src = /<img[^>]* src="([^"]+)"/.exec(pic)?.[1];
    if (!src || bare(src) !== art(id) || !/class="ency-ic ency-crop ency-crop-(card|brain)"/.test(pic)) wrong.push(`${id}: ${src || 'no picture'}`);
  }
  assert.deepEqual(wrong, [], 'skills drawn with another picture than skillArtFor');
  assert.doesNotMatch(html.slice(html.indexOf('<main')), /giant-icons\/icon_/, 'no Giant icon stands in for a skill on the list');
});

test('#1174: a skill page shows its skill art in the header, and keeps its Giants', () => {
  for (const [id, family] of [['soil_appreciation_1', 'art_skill_soilappreciation'], ['animalkinship_1', 'art_skill_animalkinship']]) {
    assert.equal(art(id), `assets/imagination/cards/${family}.svg`);
    const html = read(`encyclopedia/skills/${id}/index.html`);
    const hero = /<div class="cat-hero-frame[^"]*">(.*?)<\/div>/.exec(html)?.[1] || '';
    assert.match(hero, /class="cat-hero-icon ency-crop ency-crop-(card|brain)"/, `${id}: the header crops the card`);
    assert.equal(bare(/ src="([^"]+)"/.exec(hero)?.[1] || ''), art(id), `${id}: the header picture`);
    // Its Giants: the chips under "Giants", each with its Giant's icon.
    const giants = html.slice(html.indexOf('<h3>Giants</h3>'));
    assert.ok(html.includes('<h3>Giants</h3>'), `${id}: the Giants heading`);
    assert.match(giants.slice(0, 2000), /giant-icons\/icon_[a-z]+\.webp/, `${id}: a Giant's icon on the page`);
  }
});

test('#1174: a skill with no art of its own shows the brain, framed wider (as the game does)', () => {
  const id = 'betterlearning_1';
  assert.equal(art(id), 'assets/imagination/cards/art_brain.svg');
  const search = JSON.parse(read('encyclopedia/search.json'));
  const skills = search.entries.filter((r) => r.s === 'skills');
  assert.ok(skills.length > 100, `${skills.length} skills in the search`);
  const off = skills.filter((r) => r.ic !== art(r.id) || !search.crops[r.cr]);
  assert.deepEqual(off.map((r) => `${r.id}: ${r.ic}`), [], 'the search shows each skill with its skill art and its crop');
  // The brain's window is the game's (style.css img[src*="/art_brain.svg"]: inset(60px 40px 100px 40px)), 150 px square.
  assert.equal(search.crops[skills.find((r) => r.id === id).cr], '--crop-x:0.2667;--crop-y:0.4;--crop-w:1.5333');
  assert.equal(search.crops[skills.find((r) => r.id === 'alchemy_1').cr], '--crop-x:0.313;--crop-y:0.4626;--crop-w:1.6');
  const page = read(`encyclopedia/skills/${id}/index.html`);
  assert.match(/<div class="cat-hero-frame[^"]*">(.*?)<\/div>/.exec(page)?.[1] || '', /ency-crop-brain"(?: style="width:\d+px;")?><img src="[^"]*art_brain\.svg/);
});

test('#1174: the crop helper places the whole card in the square; SVGs are sharp at any size', () => {
  const pic = { src: 'assets/imagination/cards/art_skill_alchemy.svg', w: 230, h: 310, crop: { x: 45, y: 66.5, s: 143.75 } };
  assert.equal(cropVars(pic), '--crop-x:0.313;--crop-y:0.4626;--crop-w:1.6');
  const P = makeParts('../../', () => null);
  const tile = P.img(pic, 'ency-ic', 48);
  assert.match(tile, /^<span class="ency-ic ency-crop" style="width:48px;--crop-x:0\.313;--crop-y:0\.4626;--crop-w:1\.6"><img src="\.\.\/\.\.\/assets\/imagination\/cards\/art_skill_alchemy\.svg"/);
  assert.match(P.img(pic, 'ency-chip-ic', 20), /^<span class="ency-chip-ic ency-crop" style="--crop-x/, 'a chip keeps its stylesheet box');
  assert.match(P.img(pic, 'cat-hero-icon', 144), /style="width:144px;/, 'the header draws it at its full 144 px');
  assert.equal(drawnScale({ src: 'a.svg', w: 100, h: 100 }, 'cat-hero-icon', 144), 1.44, 'a vector picture is not held to its 1x size');
  const css = read('encyclopedia/items/catalog.css');
  assert.match(css, /\.ency-crop \{[^}]*overflow: hidden;[^}]*aspect-ratio: 1;/);
  assert.match(css, /\.ency-crop > img \{[^}]*left: calc\(var\(--crop-x\) \* -100%\);[^}]*top: calc\(var\(--crop-y\) \* -100%\);[^}]*width: calc\(var\(--crop-w\) \* 100%\);/);
});

test('#1174 each named crop\'s custom properties are in the stylesheet, so a boxed skill picture has no inline style', async () => {
  const { SKILL_ART_CROP, BRAIN_ART_CROP, SKILL_ART_CARD } = await import('../tools/encyclopedia/data.mjs');
  const css = read('encyclopedia/items/catalog.css');
  for (const crop of [SKILL_ART_CROP, BRAIN_ART_CROP]) {
    const rule = css.match(new RegExp(`\\.ency-crop-${crop.name} \\{([^}]*)\\}`))?.[1] || '';
    for (const [k, v] of cropVars({ ...SKILL_ART_CARD, crop }).split(';').map((x) => x.split(':'))) {
      assert.ok(rule.includes(`${k}: ${v};`), `${crop.name} ${k}`);
    }
  }
  assert.doesNotMatch(read('encyclopedia/items/furniture_fireplace/index.html'), / style="/, 'the Fireplace page (its Furnituremaking chip) has no inline style');
});
