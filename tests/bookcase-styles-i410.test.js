/**
 * I410 (#1155; Austin 2026-12-10, the five pictures accepted 2026-12-11): five made Bookcase styles beside
 * Tiny Speck's Warped Wooden Bookcase. Their art at 1x and @3x, their footprint, feet and top against the
 * plain Bookcase, the style picker, the Encyclopedia pages, Made for Groddle and the registers.
 * Run: node --test tests/bookcase-styles-i410.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageSize } from '../tools/image-size.mjs';
import { BOOKCASE_STYLES, BOOKCASE_STYLE_FOOT, BOOKCASE_STYLE_H, BOOKCASE_UPGRADES } from '../public/js/bookcase-styles.js?v=fadfa8ba';
import { FURNITURE_UPGRADES, applyUpgrade, listUpgrades, pieceLabel, saveButtonText, upgradeVerb } from '../public/js/furniture-upgrades.js?v=a54721fb';
import {
  extraSurfaceLines, furnitureDef, furnitureSize, normalizeHomeDecorState, pieceArt, placeFurniture, restY, snapPlacement,
  stackSurfaceAt, surfaceHeight,
} from '../public/js/home-decor.js?v=cf1efaa1';
import { REST_BELOW, REST_ON, hasMagick, readAlpha, restOn, visibleTop } from '../tools/furniture-upgrades/tops.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const sha = (p) => createHash('sha256').update(readFileSync(join(root, p))).digest('hex');
const CLS = 'furniture_bookcase';

const WANT = [
  ['9101', 'Oak Library Bookcase', 0],
  ['9102', 'Painted Cottage Bookcase', 15],
  ['9103', 'Mahogany Parlor Bookcase', 25],
  ['9104', 'Brass & Pipe Workshop Bookcase', 40],
  ['9105', 'Groddle Branch Bookcase', 15],
];
const PROV = {
  9101: 'bookcase_oak_library',
  9102: 'bookcase_painted_cottage',
  9103: 'bookcase_mahogany_parlor',
  9104: 'bookcase_brass_pipe',
  9105: 'bookcase_groddle_branch',
};

/** A room with one Bookcase in the style `id` ('' plain) at x 400. */
function roomWith(id) {
  const state = normalizeHomeDecorState({});
  state.storage[CLS] = 1;
  const placed = placeFurniture(state, {}, CLS, { x: 400 });
  assert.ok(placed.ok, placed.msg);
  placed.item.upgradeId = id;
  placed.item.y = restY(CLS, placed.item.plat || 'bookshelf', id);
  return { state, piece: placed.item };
}

describe('I410 the five made Bookcase styles', () => {
  it('are Bookcase upgrades with their names and prices, after the catalog\'s Warped Wooden Bookcase', () => {
    assert.deepEqual(BOOKCASE_STYLES.map((s) => [s.id, s.name, s.credits]), WANT);
    const ups = FURNITURE_UPGRADES[CLS].upgrades;
    assert.equal(ups[32].name, 'Warped Wooden Bookcase', 'Tiny Speck\'s own style stays');
    assert.equal(ups[32].credits, 25);
    assert.equal(FURNITURE_UPGRADES[CLS].canRevert, true);
    for (const [id, name, credits] of WANT) {
      assert.equal(ups[id].name, name);
      assert.equal(ups[id].credits, credits);
      assert.equal(ups[id].visible, true, `${id} offered`);
    }
    assert.deepEqual(Object.keys(ups).sort(), ['32', ...WANT.map((w) => w[0])].sort());
    assert.equal(BOOKCASE_UPGRADES[CLS], FURNITURE_UPGRADES[CLS]);
  });

  it('have their art at 1x and @3x, the @3x exactly three times the 1x, as tools/bookcase-styles/built.json records', () => {
    const built = json('tools/bookcase-styles/built.json');
    for (const s of BOOKCASE_STYLES) {
      const art = FURNITURE_UPGRADES[CLS].upgrades[s.id].art;
      assert.equal(art.path, `assets/sprites/furniture/upgrades/furniture_bookcase/${s.id}@3x.webp`);
      const one = imageSize(pub(art.path.replace('@3x', '')));
      const three = imageSize(pub(art.path));
      assert.deepEqual([one.w, one.h], [art.w, art.h], `${s.id} 1x`);
      assert.deepEqual([three.w, three.h], [art.w * 3, art.h * 3], `${s.id} @3x`);
      assert.equal(art.h, BOOKCASE_STYLE_H);
      const b = built.pieces[s.id];
      assert.deepEqual([b.w, b.h, b.top], [art.w, art.h, art.top], `${s.id} matches built.json`);
      for (const f of b.files) assert.equal(built.files[f].sha256, sha(`public/${f}`), f);
    }
  });

  it('stand where the plain Bookcase stands, the same height and about its width, feet on its feet', () => {
    const def = furnitureDef(CLS);
    assert.deepEqual(def.placementSet, ['bookshelf']);
    assert.equal(def.surface, 157);
    // The plain art is 149 x 159 with a faint shadow round it: its drawn piece is 124 wide and 157 tall
    // (rows 1 to 157), its feet 2 px over the art's bottom.
    assert.deepEqual([def.art.w, def.art.h, def.art.foot], [149, 159, -20]);
    const plainFeet = restY(CLS, 'bookshelf') - 2;
    for (const s of BOOKCASE_STYLES) {
      const art = pieceArt(CLS, s.id);
      assert.equal(art.foot, BOOKCASE_STYLE_FOOT);
      assert.equal(restY(CLS, 'bookshelf', s.id), plainFeet, `${s.id} feet on the plain Bookcase's`);
      assert.ok(art.w >= 110 && art.w <= 135, `${s.id} ${art.w} wide, about the plain one's 124`);
      assert.deepEqual(furnitureSize(CLS, s.id), { w: art.w, h: 157 });
      // Placed fresh in the style, it lands on the bookshelf line as the plain one does.
      const state = normalizeHomeDecorState({});
      const at = snapPlacement(state, CLS, { x: 400 }, null, s.id);
      assert.deepEqual([at.slot, at.plat, at.y], ['floor', 'bookshelf', plainFeet]);
    }
  });

  it('hold things on their top as the plain Bookcase does, at the same height for the flat tops (and on their shelves, #1185)', () => {
    const plain = roomWith('');
    const plainTop = plain.piece.y - surfaceHeight(CLS, '');
    assert.deepEqual(extraSurfaceLines(CLS, ''), []);
    for (const s of BOOKCASE_STYLES) {
      assert.deepEqual(extraSurfaceLines(CLS, s.id), [], `${s.id}: no lines inside, as the plain one`);
      const h = surfaceHeight(CLS, s.id);
      assert.equal(h, BOOKCASE_STYLE_H - s.top - 2, `${s.id} rests things 2 px into its visible top`);
      const { state, piece } = roomWith(s.id);
      const top = piece.y - h;
      if (s.top === 0) assert.equal(top, plainTop, `${s.id}: the same top as the plain Bookcase`);
      // A stack let go over its middle comes to rest on its top, not the floor.
      const rest = stackSurfaceAt(state, piece.x + 10, top - 20);
      assert.deepEqual([rest.on, rest.y], [piece.id, top], `${s.id} stack on top`);
      // #1185 (Austin 2026-12-11): let go in front of a shelf, it rests on the shelf, as on the plain Bookcase
      // (Glitch gave the Bookcase no plats; ours, measured on the art: tests/shelf-lines-1185.test.js).
      assert.equal(stackSurfaceAt(state, piece.x, piece.y - 60).on, piece.id, `${s.id}: on a shelf`);
      assert.equal(stackSurfaceAt(plain.state, plain.piece.x, plain.piece.y - 60).on, plain.piece.id, 'plain: on a shelf');
      // A tabletop piece set over it stands on it too.
      state.storage.furniture_tabledeco = 1;
      const deco = placeFurniture(state, {}, 'furniture_tabledeco', { x: piece.x });
      assert.ok(deco.ok, deco.msg);
      assert.deepEqual([deco.item.on, deco.item.y], [piece.id, top], `${s.id} tabletop decor on top`);
    }
  });

  it('rest things on the drawn top: the measured top is the art\'s, and the art is under the rest row', { skip: !hasMagick() && 'no ImageMagick' }, () => {
    for (const s of BOOKCASE_STYLES) {
      const art = pieceArt(CLS, s.id);
      const img = readAlpha(pub(art.path));
      const k = img.h / art.h;
      assert.equal(Math.floor(visibleTop(img) / k), art.top, `${s.id} top`);
      const row = Math.round((art.h - surfaceHeight(CLS, s.id)) * k);
      assert.ok(restOn(img, row, Math.round(REST_BELOW * k)) >= REST_ON, `${s.id}: rests on the art, not the air`);
    }
  });

  it('the picker offers them, cheapest first, with the plain piece and the Warped Wooden Bookcase', () => {
    const piece = { classTsid: CLS, upgradeId: '' };
    assert.equal(upgradeVerb(piece).id, 'upgrade');
    const rows = listUpgrades(piece, 'Bookcase');
    assert.deepEqual(rows.map((r) => [r.id, r.label, r.text]), [
      ['0', 'Bookcase', 'Free for everyone'],
      ['9101', 'Oak Library Bookcase', 'Free for everyone'],
      ['9102', 'Painted Cottage Bookcase', '15,000 currants'],
      ['9105', 'Groddle Branch Bookcase', '15,000 currants'],
      ['32', 'Warped Wooden Bookcase', '25,000 currants'],
      ['9103', 'Mahogany Parlor Bookcase', '25,000 currants'],
      ['9104', 'Brass & Pipe Workshop Bookcase', '40,000 currants'],
    ]);
    // The free one applies at once; a paid one wants its currants, then is the piece's for good.
    assert.equal(saveButtonText(piece, rows[1]).text, 'Change style for FREE!');
    assert.ok(applyUpgrade(piece, '9101').ok);
    assert.equal(pieceLabel(piece, 'Bookcase'), 'Oak Library Bookcase');
    assert.equal(upgradeVerb(piece).id, 'change_style');
    const brass = listUpgrades(piece, 'Bookcase').find((r) => r.id === '9104');
    assert.equal(saveButtonText(piece, brass, { currants: 39999 }).disabled, true);
    assert.equal(applyUpgrade(piece, '9104', { currants: 39999 }).reason, 'currants');
    const paid = applyUpgrade(piece, '9104', { currants: 40000 });
    assert.deepEqual([paid.ok, paid.cost], [true, 40000]);
    assert.ok(applyUpgrade(piece, '0').ok);
    const again = listUpgrades(piece, 'Bookcase').find((r) => r.id === '9104');
    assert.deepEqual([again.owned, again.currants, again.text], [true, 0, 'You own this']);
  });

  it('the Encyclopedia lists them: the Furniture page and the Bookcase\'s item page, each with its picture and price', () => {
    const furniture = readFileSync(pub('encyclopedia/furniture/index.html'), 'utf8');
    const item = readFileSync(pub('encyclopedia/items/furniture_bookcase/index.html'), 'utf8');
    const group = furniture.slice(furniture.indexOf('id="furniture_bookcase"'));
    const groupEnd = group.indexOf('</section>');
    const bookcase = groupEnd > 0 ? group.slice(0, groupEnd) : group;
    for (const [id, name, credits] of WANT) {
      const price = credits ? `${(credits * 1000).toLocaleString('en-US')} currants` : 'Free';
      const esc = name.replace('&', '&amp;');
      for (const [where, html] of [['the Furniture page', bookcase], ['the Bookcase page', item]]) {
        assert.ok(html.includes(`furniture_bookcase/${id}@3x.webp`), `${where} draws ${id}`);
        assert.ok(html.includes(esc), `${where} names ${name}`);
      }
      const card = item.slice(item.indexOf(`id="style-${id}"`), item.indexOf('</li>', item.indexOf(`id="style-${id}"`)));
      assert.ok(card.includes(price), `${name} at ${price} on the Bookcase page`);
    }
  });

  it('are on Made for Groddle beside the plain Bookcase, in the provenance list and the inventions register', () => {
    const made = json('public/restoration/made.json');
    const prov = json('tools/provenance/made-sprites.json').sprites;
    const reg = json('tools/inventions/inventions.json').entries;
    const family = reg.find((e) => e.id === 'made-sprites').members;
    const entry = reg.find((e) => e.id === 'bookcase-styles');
    // Lane callfixes (Austin 2026-12-11): one compare card for the five together, not five.
    assert.deepEqual([entry.kind, entry.status, entry.compare], ['visual', 'kept', 'bookcase-styles']);
    for (const s of BOOKCASE_STYLES) {
      const key = PROV[s.id];
      const p = prov[key];
      assert.equal(p.file, `public/${FURNITURE_UPGRADES[CLS].upgrades[s.id].art.path}`);
      assert.equal(p.sha256, sha(p.file));
      assert.equal(p.sha256_1, sha(p.file1));
      assert.equal(p.licence, 'ai-generated');
      assert.ok(!p.experiment, `${key} is kept, so it is on the page`);
      assert.ok(family.includes(key), `${key} in the made-sprites family`);
      const piece = made.pieces.find((x) => x.id === key);
      assert.ok(piece, `${key} on Made for Groddle`);
      assert.equal(piece.name, s.name);
      assert.equal(piece.original.src, '/assets/sprites/furniture/furniture_bookcase@3x.webp');
    }
  });

  it('one compare card in Our additions for the five together: Tiny Speck\'s two bookcases beside our five (callfixes)', () => {
    const made = json('public/restoration/made.json');
    const compare = json('tools/made-art/compare.json');
    assert.equal(compare.entries.filter((c) => c.invention === 'bookcase-styles').length, 1, 'one card, not five');
    const card = made.ours.find((c) => c.id === 'bookcase-styles');
    assert.ok(card);
    assert.equal(card.when, 'Kept 11 December 2026');
    assert.equal(card.original.src, '/assets/made-art/compare/bookcases-original.webp');
    assert.equal(card.image.src, '/assets/made-art/compare/bookcases-ours.webp');
    // Each style beside the plain Bookcase stays on Made for Groddle (the test above); the card is the five at once.
    assert.equal(card.parts, undefined);
    // The two strips are the shipped files side by side (tools/made-art/compare-art.mjs bookcases), as recorded.
    const rows = compare.files;
    assert.deepEqual(rows['public/assets/made-art/compare/bookcases-original.webp'].from.map((f) => f.file), ['public/assets/sprites/furniture/furniture_bookcase@3x.webp', 'public/assets/sprites/furniture/upgrades/furniture_bookcase/32@3x.webp']);
    assert.deepEqual(rows['public/assets/made-art/compare/bookcases-ours.webp'].from.map((f) => f.file), BOOKCASE_STYLES.map((s) => `public/${FURNITURE_UPGRADES[CLS].upgrades[s.id].art.path}`));
    for (const r of [rows['public/assets/made-art/compare/bookcases-original.webp'], rows['public/assets/made-art/compare/bookcases-ours.webp']]) {
      for (const f of r.from) assert.equal(f.sha256, sha(f.file), `${f.file}: recompose with compare-art.mjs --only bookcases`);
    }
  });
});
