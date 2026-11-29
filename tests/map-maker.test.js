/**
 * The Map maker page and its demo (lane makerpage): the demo's in-memory maps client
 * (public/js/builder/maker-demo-api.js) keeps createMapsApi's shape and the site's rules, its copy
 * of Hechey Track is a player's map within the player limits, what would reach an account says so
 * in plain words, the demo page loads nothing from outside the game, and the page made by
 * tools/map-maker/to-minn.mjs links only to things that exist. The browser half (no request
 * outside the demo's own files, an edit and its undo) is tests/map-maker-demo.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMapsApi } from '../public/js/builder/api.js?v=c91d917f';
import { createDemoMapsApi, playerFork, demoRefusal, DEMO_WORDS, DEMO_MAX_DRAFTS } from '../public/js/builder/maker-demo-api.js?v=8db5d277';
import { DEMO_STREET, DEMO_CONTROLS, narrowScreen, demoControl, memoryStorage } from '../public/js/builder/maker-demo.js?v=14e930bf';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=f8eb9de1';
import { DECO_TWINS } from '../public/js/street-render.js?v=62543a18';
import { makerContent, makerLinks, SHOTS, SLUG } from '../tools/map-maker/to-minn.mjs';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const pub = join(GAME_DIR, 'public');
const fetchJson = async (path) => JSON.parse(readFileSync(join(pub, path.replace(/\?.*$/, '')), 'utf8'));
const demoApi = (opts = {}) => createDemoMapsApi({ fetchJson, twins: DECO_TWINS, ...opts });
const decosOf = (street) => street.layers.reduce((n, l) => n + l.decos.length, 0);

describe('the demo\'s maps client (maker-demo-api.js)', () => {
  it('has every method createMapsApi has (and says it is the demo)', () => {
    const real = Object.keys(createMapsApi({ fetchImpl: () => null })).sort();
    const demo = demoApi();
    for (const k of real) assert.equal(typeof demo[k], 'function', `the demo client has ${k}()`);
    assert.equal(demo.demo, true);
  });

  it('copies Hechey Track the way the site\'s MapFork does, within a player\'s map\'s limits', async () => {
    const api = demoApi();
    const zone = await api.create({ title: DEMO_STREET.title, fork: DEMO_STREET.tsid });
    assert.match(zone.id, /^m0-[0-9a-f]{6}$/);
    assert.equal(zone.title, 'Hechey Track Remix');
    assert.deepEqual(zone.hub, { id: '899', name: 'Hechey Track Remix' });
    assert.deepEqual(zone.edits, []);
    assert.equal(zone.streets.length, 1);
    const { key, street, population } = zone.streets[0];
    assert.equal(key, 'hechey-track-remix');
    assert.match(street.tsid, /^GZ[0-9A-Z]{13}$/);
    assert.equal(street.label, 'Hechey Track Remix');
    assert.equal(street.hubId, '899');
    assert.deepEqual(street.signposts, [], 'every arm of a shipped street leads out of the map');
    assert.ok(decosOf(street) > 300 && decosOf(street) <= PLAYER_LIMITS.decos, `${decosOf(street)} decos`);
    assert.ok(street.layers.length <= PLAYER_LIMITS.layers);
    assert.ok(street.platforms.length <= PLAYER_LIMITS.platforms);
    assert.ok(street.bounds.r - street.bounds.l <= PLAYER_LIMITS.boundsW && street.bounds.b - street.bounds.t <= PLAYER_LIMITS.boundsH);
    assert.ok(JSON.stringify(zone).length <= PLAYER_LIMITS.zoneBytes);
    const counts = Object.values(population.counts);
    assert.ok(counts.every((n) => n <= PLAYER_LIMITS.populationPerClass));
    assert.ok(counts.reduce((a, b) => a + b, 0) <= PLAYER_LIMITS.population);
    for (const [name, row] of Object.entries(zone.assets)) assert.equal(row.origin, 'tinyspeck-cc0', `${name} is library art`);
    const me = await api.me();
    assert.equal(me.enabled && me.allowed, true);
    assert.equal(me.maxDrafts, DEMO_MAX_DRAFTS);
    assert.deepEqual(me.limits, PLAYER_LIMITS);
    assert.deepEqual(me.drafts[0].basedOn, { tsid: DEMO_STREET.tsid, name: 'Hechey Track', street: street.tsid });
  });

  it('takes ops as the site does: the rev, the players\' allowlist, and nothing outlives the client', async () => {
    const api = demoApi();
    const zone = await api.create({ title: 'Mossy Test', fork: DEMO_STREET.tsid });
    const street = zone.streets[0];
    const deco = street.street.layers.find((l) => l.id === 'middleground').decos[0];
    const r = await api.ops(zone.id, 1, [{ op: 'deco.set', street: street.key, id: deco.id, set: { x: deco.x + 40 } }]);
    assert.equal(r.rev, 2);
    const after = (await api.draft(zone.id)).zone;
    assert.equal(after.streets[0].street.layers.find((l) => l.id === 'middleground').decos[0].x, deco.x + 40);
    await assert.rejects(api.ops(zone.id, 1, [{ op: 'zone.set', set: { title: 'Again' } }]), (e) => e.status === 409 && e.code === 'builder_rev_conflict' && e.data.rev === 2);
    await assert.rejects(api.ops(zone.id, 2, [{ op: 'hub.set', hub: { id: '901', name: 'Mine' } }]), (e) => e.code === 'maps_op_not_allowed' && e.status === 422 && e.httpStatus === 403);
    assert.equal(await api.draft(zone.id, { etag: 2 }), null, 'an etag at the rev is "not modified"');
    assert.equal((await demoApi().drafts()).length, 0, 'a new client (a new tab) has no maps');
  });

  it('a new map from a template, up to the five maps a player may have', async () => {
    const api = demoApi();
    for (let i = 0; i < DEMO_MAX_DRAFTS; i += 1) await api.create({ title: `Map ${i + 1}` });
    await assert.rejects(api.create({ title: 'One more' }), (e) => e.status === 429 && e.code === 'maps_quota');
    await assert.rejects(api.create({ title: '' }), (e) => e.code === 'maps_bad_title');
  });

  it('what would reach an account is refused with words the demo shows (no em dash)', async () => {
    const api = demoApi();
    const zone = await api.create({ title: 'Refusals', fork: DEMO_STREET.tsid });
    for (const [call, what] of [[() => api.upload(zone.id, {}), 'upload'], [() => api.share(zone.id, true), 'share'], [() => api.play(zone.id), 'play'], [() => api.archive(zone.id), 'archive'], [() => api.call('maps/keys', { method: 'POST' }), 'keys']]) {
      await assert.rejects(call(), (e) => e.demo === true && e.code === 'maps_demo' && e.message === DEMO_WORDS[what]);
    }
    assert.deepEqual(await api.call('maps/keys'), { keys: [], active: null });
    assert.deepEqual(await api.shared(), []);
    assert.equal((await api.art(zone.id)).usage.pieces, 0);
    for (const words of Object.values(DEMO_WORDS)) {
      assert.doesNotMatch(words, /—/);
      assert.match(words, /^In the real map maker/);
    }
    assert.equal(demoRefusal('nothing').message, DEMO_WORDS.save);
    assert.ok((await api.streets()).some((s) => s.tsid === DEMO_STREET.tsid), 'Start from a street lists the game\'s streets');
  });

  it('playerFork keeps a population within the player limits, first classes first', () => {
    const shipped = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
    const row = shipped.streets[DEMO_STREET.tsid];
    const street = JSON.parse(readFileSync(join(pub, row.file), 'utf8'));
    const { zone } = playerFork(street, {
      id: 'm0-abcdef', title: 'Crowded', tsid: 'GZ0000000000001', indexRow: row, catalog: new Map(),
      ecologyRow: { counts: { npc_piggy: 30, npc_chicken: 30, npc_butterfly: 30, trant_fruit: 30 }, quoins: 99 },
    });
    assert.deepEqual(zone.streets[0].population.counts, { npc_piggy: 12, npc_chicken: 12, npc_butterfly: 12, trant_fruit: 4 });
    assert.equal(zone.streets[0].population.quoins, PLAYER_LIMITS.quoins);
  });
});

describe('the demo page (maker-demo.js, public/map-maker/demo/)', () => {
  it('shows a picture on a phone or a small touch tablet, the editor on a computer', () => {
    const screen = (hits) => narrowScreen((q) => hits.some((h) => q.includes(h)));
    assert.equal(screen(['max-width: 899px']), true);
    assert.equal(screen(['pointer: coarse']), true);
    assert.equal(screen([]), false);
  });

  it('knows each control that would reach an account', () => {
    const at = (sel) => ({ closest: (s) => (s === sel ? {} : null) });
    for (const [sel, what] of DEMO_CONTROLS) assert.equal(demoControl(at(sel)), what);
    assert.equal(demoControl(at('[data-builder-undo]')), '');
    assert.ok(DEMO_CONTROLS.every(([, what]) => DEMO_WORDS[what]));
  });

  it('keeps the editor\'s storage in memory, the site\'s colour theme read and written through', () => {
    const real = new Map([['groddle-theme', 'dark'], ['groddle.builder.panels', 'real']]);
    const realStore = { getItem: (k) => real.get(k) ?? null, setItem: (k, v) => real.set(k, v), removeItem: (k) => real.delete(k) };
    const s = memoryStorage(realStore);
    assert.equal(s.getItem('groddle.builder.panels'), null, 'nothing read from the real storage');
    s.setItem('groddle.builder.panels', 'demo');
    assert.equal(real.get('groddle.builder.panels'), 'real', 'nothing written to it');
    assert.equal(s.getItem('groddle-theme'), 'dark');
    s.setItem('groddle-theme', 'light');
    assert.equal(real.get('groddle-theme'), 'light');
    assert.equal(s.length, 1);
  });

  it('loads only the game\'s own files: no outside address, no site route, the editor in player mode', () => {
    const html = readFileSync(join(pub, 'map-maker/demo/index.html'), 'utf8');
    for (const [, ref] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      assert.doesNotMatch(ref, /^(https?:)?\/\//, `${ref} is not an outside address`);
      assert.doesNotMatch(ref, /^\//, `${ref} is relative to the game's root (<base href="../../">)`);
      const file = ref.replace(/[?#].*$/, '');
      if (file && file !== './' && !file.endsWith('/')) assert.ok(existsSync(join(pub, file)), `${file} exists`);
    }
    assert.match(html, /<base href="\.\.\/\.\.\/" \/>/);
    assert.match(html, /data-builder data-builder-mode="player" data-builder-demo/);
    assert.match(html, /data-demo-phone hidden/);
    assert.doesNotMatch(html, /—/);
    const js = readFileSync(join(pub, 'js/builder/maker-demo.js'), 'utf8') + readFileSync(join(pub, 'js/builder/maker-demo-api.js'), 'utf8');
    assert.doesNotMatch(js, /wp-json|wp-admin|https?:\/\//, 'the demo names no site route or outside address');
  });

  it('the editor takes the demo\'s client only on a demo page in player mode', () => {
    const src = readFileSync(join(pub, 'js/builder/editor.js'), 'utf8');
    assert.match(src, /const demoApi = player && root\.dataset\.builderDemo !== undefined \? globalThis\.groddleMapsDemo\?\.api : null;/);
  });
});

describe('the Map maker page (tools/map-maker/to-minn.mjs)', () => {
  const content = makerContent();
  const links = makerLinks(content);

  it('is core blocks in plain words, with the limits block and every picture', () => {
    assert.equal(SLUG, 'map-maker');
    assert.doesNotMatch(content, /—/);
    assert.match(content, /<!-- wp:groddle\/map-maker-limits \/-->/);
    for (const name of SHOTS) assert.ok(links.some((l) => l.startsWith(`/map-maker/shots/${name}.webp?v=`)), `${name} is on the page`);
    for (const m of content.matchAll(/<img [^>]*>/g)) assert.match(m[0], /alt="[^"]{20,}"/, 'every picture says what it shows');
    assert.doesNotMatch(content, /\b\d+\s+(streets in one map|maps of your own)/, 'no limit is typed into the words');
  });

  it('every link goes somewhere that exists: the game\'s files, the site\'s routes, or this page', () => {
    const site = existsSync(join(SITE_DIR, 'src/MapsPages.php')) ? readFileSync(join(SITE_DIR, 'src/MapsPages.php'), 'utf8') : '';
    for (const ref of links) {
      if (ref.startsWith('#')) {
        assert.match(content, new RegExp(`"anchor":"${ref.slice(1)}"`), `${ref} is a band on the page`);
        continue;
      }
      if (/^https?:/.test(ref)) assert.fail(`${ref}: the page links only inside the site`);
      const path = ref.replace(/[?#].*$/, '');
      const file = join(pub, path.endsWith('/') ? `${path}index.html` : path);
      if (existsSync(file)) continue;
      if (site && ['/maps/', '/maps/agents/'].includes(path)) {
        assert.match(site, new RegExp(`'${path.replace(/\//g, '\\/')}'`), `${path} is a route of the site's MapsPages`);
        continue;
      }
      assert.fail(`${ref} goes nowhere`);
    }
  });

  it('the shots are the window\'s size, as the page says (1440 x 900 WebP)', () => {
    for (const name of SHOTS) {
      const b = readFileSync(join(pub, 'map-maker/shots', `${name}.webp`));
      assert.equal(b.toString('ascii', 8, 12), 'WEBP', name);
      const kind = b.toString('ascii', 12, 16);
      const size = kind === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      assert.deepEqual(size, [1440, 900], name);
    }
  });
});

describe('the limits block (site src/MapMakerPage.php)', { skip: skipWithoutSite || (!HAS_PHP && 'needs php') }, () => {
  it('is a theme block drawn from the site\'s own player limits, which equal the game\'s', () => {
    assert.ok(JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8')).blocks.includes('groddle/map-maker-limits'));
    assert.equal(JSON.parse(readFileSync(join(SITE_DIR, 'blocks/map-maker-limits/block.json'), 'utf8')).name, 'groddle/map-maker-limits');
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /MapMakerPage::register\(\$minn\);/);
    const src = (f) => JSON.stringify(join(SITE_DIR, 'src', f));
    const html = execFileSync(PHP, ['-r', `require ${src('BuilderOps.php')}; require ${src('PlayerMaps.php')}; require ${src('MapMakerPage.php')}; echo Groddle\\Minn\\MapMakerPage::draw(Groddle\\Minn\\BuilderOps::PLAYER_LIMITS, Groddle\\Minn\\PlayerMaps::MAX_DRAFTS);`], { encoding: 'utf8' });
    const n = (v) => v.toLocaleString('en-US');
    assert.match(html, new RegExp(`<li><b>${PLAYER_LIMITS.streets}</b> <span>streets in one map</span></li>`));
    assert.match(html, new RegExp(`<b>${n(PLAYER_LIMITS.boundsW)} x ${n(PLAYER_LIMITS.boundsH)}</b>`));
    assert.match(html, new RegExp(`<b>${PLAYER_LIMITS.decos}</b> <span>pieces of scenery on a street, or ${n(PLAYER_LIMITS.forkDecos)} on a copy`));
    assert.match(html, new RegExp(`<b>${PLAYER_LIMITS.artPieces}</b> <span>pictures of your own in one map, ${PLAYER_LIMITS.artMB} MB in all</span>`));
    assert.match(html, new RegExp(`<b>${DEMO_MAX_DRAFTS}</b> <span>maps of your own at a time</span>`));
    assert.doesNotMatch(html, /—/);
  });
});
