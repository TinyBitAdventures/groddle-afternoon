/**
 * The Restored animations page (/restoration/animations/, tools/anim-showcase): every item animation the
 * remake plays from Tiny Speck's files appears once, with a preview whose files exist and a link to its
 * Encyclopedia page; the data is current; the page's words are core blocks around one block per part.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { MINN_SECTIONS, servedByMinn } from './minn-served.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const data = () => JSON.parse(readFileSync(join(pub, 'restoration/animations/data.json'), 'utf8'));
const cards = () => data().groups.flatMap((g) => g.cards);
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

describe('the Restored animations page (/restoration/animations/, tools/anim-showcase)', () => {
  it('has current data (build-data.mjs --check)', () => {
    execFileSync('node', [join(root, 'tools/anim-showcase/build-data.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('shows every animated furniture piece and street item exactly once, and names every style that stays still', async () => {
    const keys = cards().map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length, 'no card twice');
    const { FURNITURE_ANIM } = await import('../public/js/furniture-anim-data.js?v=bdb23c9e');
    const { ITEM_ANIM } = await import('../public/js/item-anim-data.js?v=3e298536');
    for (const key of [...Object.keys(FURNITURE_ANIM), ...Object.keys(ITEM_ANIM)]) assert.equal(keys.filter((k) => k === key).length, 1, key);
    // Every loop render.py cut is either playing (above) or listed as still.
    const furn = json('tools/furniture-anim/anim.json');
    const items = json('tools/item-anim/anim.json');
    for (const key of Object.keys(items)) assert.ok(keys.includes(key), key);
    const still = data().still.map((s) => s.key);
    assert.deepEqual(still.sort(), Object.keys(furn).filter((k) => furn[k].moves === false).sort());
    for (const key of Object.keys(furn).filter((k) => furn[k].moves !== false)) assert.ok(keys.includes(key), key);
    assert.equal(data().counts.still, still.length);
  });

  it('shows every item the Encyclopedia marks as animated, and only those', () => {
    const animated = json('public/encyclopedia/items/data.json').items.filter((it) => it.anim).map((it) => it.id).sort();
    assert.deepEqual([...new Set(cards().map((c) => c.item))].sort(), animated);
    const d = data();
    assert.equal(d.counts.items, animated.length);
    assert.equal(d.counts.animations, cards().length);
    assert.equal(d.counts.frames, cards().reduce((n, c) => n + c.frames, 0));
    for (const g of d.groups) assert.equal(d.counts[g.id], g.cards.length, g.id);
  });

  it('links each card to an Encyclopedia page that exists, at its style where the page lists it', () => {
    for (const c of [...cards(), ...data().still]) {
      const m = c.url.match(/^\/encyclopedia\/items\/([a-z0-9_]+)\/(?:#(.+))?$/);
      assert.ok(m, c.url);
      const file = join(pub, 'encyclopedia/items', m[1], 'index.html');
      assert.ok(existsSync(file), c.url);
      if (m[2]) assert.ok(readFileSync(file, 'utf8').includes(` id="${m[2]}"`), `${c.url}: no ${m[2]} on the page`);
    }
  });

  it('gives each card the preview the player draws, from files in the build', () => {
    for (const c of cards()) {
      const { cfg } = c;
      assert.ok(['band', 'packed'].includes(cfg.k), c.key);
      assert.ok(existsSync(join(pub, cfg.src)), `${c.key}: ${cfg.src}`);
      for (const s of cfg.sheets || []) if (s) assert.ok(existsSync(join(pub, s)), `${c.key}: ${s}`);
      assert.equal(cfg.seq.length, c.frames, c.key);
      assert.ok(c.w <= 160 && c.h <= 160, `${c.key} is ${c.w} x ${c.h}`);
      assert.ok(c.name && c.note && c.note.length < 400, c.key);
      if (c.icon) assert.ok(existsSync(join(pub, c.icon)), c.icon);
      // A phone's still before a tap: the strip's first drawn frame on its own, drawn as large as that frame plays.
      if (cfg.k === 'packed') assert.ok(cfg.poster && existsSync(join(pub, cfg.poster)), `${c.key}: no still for a phone`);
    }
    execFileSync('python3', ['-I', join(root, 'tools/catalog/packed-stills.py'), '--check'], { stdio: 'pipe' });
  });

  it('makes the page of core blocks with one block per part (to-minn.mjs)', async () => {
    const { animShowcaseContent, BANDS, PATH } = await import('../tools/anim-showcase/to-minn.mjs');
    const { GROUPS } = await import('../tools/anim-showcase/build-data.mjs');
    const content = animShowcaseContent();
    assert.doesNotMatch(content, /wp:html/);
    assert.doesNotMatch(content, /—/, 'no em dashes');
    assert.doesNotMatch(content.replace(/<[^>]*>/g, '').replace(/\bCC0\b/g, ''), /\d/, 'no figure typed in the words: the blocks draw them');
    for (const part of ['facts', ...GROUPS, 'still']) assert.equal(content.split(`<!-- wp:groddle/anim-showcase {"part":"${part}"} /-->`).length - 1, 1, part);
    assert.deepEqual(BANDS.map(([, g]) => g), GROUPS);
    const bands = [...content.matchAll(/<section class="wp-block-group band[^"]*" id="([a-z]+)">/g)].map((m) => m[1]);
    for (const [, id] of content.matchAll(/<a href="#([a-z]+)">/g)) assert.ok(bands.includes(id), id);
    assert.equal(PATH, '/restoration/animations/');
    assert.ok(MINN_SECTIONS.includes('restoration/animations/') && servedByMinn(PATH), 'the folder holds only data; Minn serves the page');
  });

  it('puts Animations after Maps under Restoration in the header menu, once (add-animations-link.mjs)', async () => {
    const { ANIMATIONS, addAnimationsLink } = await import('../tools/site-nav/add-animations-link.mjs');
    const { addMapsLink } = await import('../tools/site-nav/add-maps-link.mjs');
    const { parseMenu } = await import('../tools/site-nav/apply.mjs');
    const nested = readFileSync(join(root, 'tests/fixtures/site-nav/nested.html'), 'utf8');
    assert.throws(() => addAnimationsLink(nested), /add-maps-link/);
    const withMaps = addMapsLink(nested).markup;
    const out = addAnimationsLink(withMaps);
    assert.equal(out.changed, true);
    const maps = '<!-- wp:navigation-link {"label":"Maps","url":"/restoration/maps/","kind":"custom"} /-->';
    assert.equal(out.markup, withMaps.replace(maps, `${maps}\n\n<!-- wp:navigation-link {"label":"Animations","url":"/restoration/animations/","kind":"custom"} /-->`));
    assert.deepEqual(parseMenu(out.markup)[3].children[0].children.map((l) => l.href).slice(-2), ['/restoration/maps/', ANIMATIONS.url]);
    assert.equal(addAnimationsLink(out.markup).changed, false);
  });

  it('draws every part in the site, from a block the theme declares', { skip: skipWithoutSite }, () => {
    const declared = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8')).blocks;
    assert.ok(declared.includes('groddle/anim-showcase'));
    const parts = JSON.parse(readFileSync(join(SITE_DIR, 'blocks/anim-showcase/block.json'), 'utf8')).attributes.part.enum;
    const drawer = readFileSync(join(SITE_DIR, 'src/AnimShowcase.php'), 'utf8');
    const groups = data().groups.map((g) => g.id);
    for (const part of parts) assert.ok(groups.includes(part) || new RegExp(`'${part}' => self::`).test(drawer), part);
    for (const g of groups) assert.ok(parts.includes(g), g);
    // The previews are the Encyclopedia's own player, not a copy.
    assert.match(drawer, /'\/encyclopedia\/items\/anim-preview\.js'/);
    assert.ok(existsSync(join(pub, 'encyclopedia/items/anim-preview.js')));
  });
});
