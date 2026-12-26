/**
 * LEVEL BUILDER P6 (docs/level-builder/spec.md 11, 14): published zones.
 *
 * - The checkout's own published zones (public/assets/zones/*.json; none until Austin ships one):
 *   each passes the schema and the validator with the publish rules and no error; everything
 *   derived from them is current (build-zones, apply-zone-edits and build-zone-maps --check); every
 *   gz_ file has its provenance row; no label says "glitch" or carries an em dash; zones stay off
 *   the world's hub list and out of the Completist badges, and never reach the realtime server.
 * - Publishing, into a temporary copy of the files it touches: the Mossy Hollow fixture (with a
 *   little new art) gives the zone file, its streets, index and ecology rows, the hub map, the way
 *   in on Hechey Track with its arrival, and the new art's provenance; a second run changes nothing;
 *   the navigation rebuild's dropped `arrive` comes back; taking the zone out leaves the files as
 *   they were. The gate refuses errors, unacknowledged warnings, art whose bytes are not the ones
 *   its provenance names, and another zone's streets.
 * - The game: a multiplayer page drops zone streets and every arm into one.
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { GAME_DIR } from '../tools/repos.mjs';
import { buildZones, files, listZones, mergeZoneIndex, mergeZoneEcology, streetWithZoneEdits, zoneStreets, sha256, overlay, NEW_ART, MADE_DECOS } from '../tools/builder/zones.mjs';
import { publishZone, unacknowledged } from '../tools/builder/publish.mjs';
import { loadValidatorContext } from '../tools/builder/validator-context.mjs';
import { validateZone } from '../public/js/builder/validate.js?v=e4d2ac3a';
import { isZoneTsid, withoutZoneConnects, withoutZoneRows } from '../public/js/zone-streets.js?v=b40010d5';
import { listHubsFromIndex } from '../public/js/map-graph.js?v=f5249433';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';
import { applyStreetIndex, clearStreetIndex, clearStreetCache, loadStreetDataFromFs, setZoneStreetsShown, STREET_INDEX } from '../public/js/street-loader.js?v=d2ec8002';
import { run } from '../tools/builder/cli.mjs';

const HECHEY = 'GLI2V0UN7RD1T2J';
const read = (p) => readFileSync(join(GAME_DIR, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const node = (...args) => execFileSync(process.execPath, args, { cwd: GAME_DIR, encoding: 'utf8', stdio: 'pipe' });
const fixture = () => json('tests/fixtures/builder/mossy-hollow-editor.zone.json');
const ART = join(GAME_DIR, 'tests/fixtures/builder');
const ctx = loadValidatorContext({ publish: true });

/** The fixture with a little new art on Hollow End (own work, its sha256 the fixture file's). */
function withArt(zone = fixture()) {
  const bytes = readFileSync(join(ART, 'gz_moss_mound.webp'));
  zone.assets.gz_moss_mound = {
    origin: 'new', licence: 'own-work-CC0', source: 'Austin Ginder', author: 'Austin Ginder', sha256: sha256(bytes),
    w: 48, h: 32, registration: { x: 24, y: 32 }, inputs: ['own:a test mound drawn by code'], intake: 'in-0123456789abcdef',
  };
  const end = zone.streets.find((s) => s.key === 'end').street;
  end.layers.find((l) => l.id === 'middleground').decos.push({ id: 'd_900', sprite: 'gz_moss_mound', x: 200, y: -60, w: 24, h: 16, z: 40, r: 0 });
  return zone;
}

/** A temporary checkout holding only the files publishing reads and writes, with no zone in it. */
function tempCheckout() {
  const root = mkdtempSync(join(tmpdir(), 'zones-'));
  for (const p of ['public/assets/streets/index.json', 'public/assets/content/street-ecology.json', 'public/assets/maps/index.json', `public/assets/streets/${HECHEY}.json`, 'public/js/deco-new-list.js']) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    copyFileSync(join(GAME_DIR, p), join(root, p));
  }
  // Whatever this checkout has published, the copy starts with none.
  buildZones(files(root));
  return root;
}

const snapshot = (root) => {
  const out = {};
  const walk = (dir) => {
    for (const name of readdirSync(join(root, dir), { withFileTypes: true })) {
      const p = `${dir}/${name.name}`;
      if (name.isDirectory()) walk(p);
      else out[p] = readFileSync(join(root, p), 'utf8');
    }
  };
  walk('public');
  if (existsSync(join(root, 'tools'))) walk('tools');
  return out;
};

describe('the published zones in this checkout (public/assets/zones)', () => {
  const zones = listZones(files(GAME_DIR)).map((z) => z.zone);

  it('everything derived from them is current (build-zones, apply-zone-edits, build-zone-maps --check)', () => {
    for (const tool of ['build-zones.mjs', 'apply-zone-edits.mjs', 'build-zone-maps.mjs']) assert.match(node(`tools/builder/${tool}`, '--check'), /current/);
  });

  it('each passes the schema and the validator (publish rules) with no fatal finding or error', () => {
    for (const zone of zones) {
      const r = validateZone(zone, ctx);
      assert.deepEqual(r.findings.filter((x) => !x.waived && ['fatal', 'error'].includes(x.severity)).map((x) => `${x.rule} ${x.message}`), [], zone.id);
      assert.ok(!zone.streets.some((s) => s.editor), `${zone.id}: no editor state is published`);
    }
  });

  it('labels: no "glitch", no em dash; their rows say which zone', () => {
    const index = json('public/assets/streets/index.json').streets;
    for (const zone of zones) {
      const words = [zone.title, zone.hub?.name, ...zone.streets.flatMap((s) => [s.street.label, ...(s.street.signposts || []).flatMap((p) => (p.connects || []).map((c) => c.label))]), ...(zone.edits || []).map((e) => e.connect?.label)];
      for (const w of words.filter(Boolean)) assert.ok(!/glitch|—/i.test(w), `${zone.id}: "${w}"`);
      for (const s of zone.streets) {
        assert.equal(index[s.street.tsid]?.zone, zone.id, s.street.tsid);
      }
    }
  });

  it('every gz_ file ships with its provenance row, and every row with its file', () => {
    const gz = readdirSync(join(GAME_DIR, 'public/assets/decos/groddle')).filter((f) => f.startsWith('gz_'));
    const art = { ...(existsSync(join(GAME_DIR, MADE_DECOS)) ? json(MADE_DECOS).art : {}), ...(existsSync(join(GAME_DIR, NEW_ART)) ? json(NEW_ART).art : {}) };
    for (const f of gz) {
      const name = f.replace(/(@1\.5x)?\.webp$/, '');
      assert.ok(art[name], `${f} has no row in ${NEW_ART} or ${MADE_DECOS}`);
      assert.equal(sha256(readFileSync(join(GAME_DIR, 'public/assets/decos/groddle', f))), f.includes('@1.5x') ? art[name].sha256_3 : art[name].sha256, f);
    }
    for (const [name, row] of Object.entries(art)) assert.ok(existsSync(join(GAME_DIR, row.file)), name);
    assert.ok(!json('public/assets/decos/manifest.json').some((n) => n.startsWith('gz_')), 'new art stays out of the library manifest');
  });

  it('zones stay off the world map: not in hub-maps-data.js (Completist), hub rows marked and left off the hub list', () => {
    for (const streets of Object.values(HUB_MAP_STREETS)) assert.ok(!streets.some(isZoneTsid));
    const maps = json('public/assets/maps/index.json');
    for (const zone of zones.filter((z) => z.hub?.isNew)) {
      assert.ok(!HUB_MAP_STREETS[zone.hub.id], `hub ${zone.hub.id} is not a Completist hub`);
      assert.equal(maps.hubs[zone.hub.id]?.zone, zone.id);
      assert.ok(!listHubsFromIndex(maps).some((h) => h.hubId === zone.hub.id));
      assert.ok(listHubsFromIndex(maps, { keep: zone.hub.id }).some((h) => h.hubId === zone.hub.id), 'its own map still opens');
    }
  });

  it('zone streets never reach the realtime server: the builders skip them and load streets as a multiplayer page', () => {
    for (const f of ['tools/build-realtime-objects.mjs', 'tools/build-realtime-quoins.mjs', 'tools/build-realtime-rook.mjs']) {
      const src = read(f);
      // #1615: the objects builder's filter also leaves out the practice streets (sharedObjectsStreet).
      assert.match(src, /Object\.keys\(index\.streets\)\.filter\((?:\(t\) => !isZoneTsid\(t\)|sharedObjectsStreet)\)/, f);
      if (f.endsWith('objects.mjs')) assert.match(src, /return !isZoneTsid\(tsid\) && !PRACTICE_STREET_TSIDS\.includes\(tsid\);/);
      assert.match(src, /setZoneStreetsShown\(false\);/, f);
    }
  });

  it('Tiny Speck\'s generators keep the zones: names merges the index rows, ecology the populations, navigation puts the ways in back', () => {
    assert.match(read('build-street-names.mjs'), /mergeZoneIndex\(index, listZones\(files\(root\)\)/);
    assert.match(read('build-street-ecology.mjs'), /mergeZoneEcology\(catalog, listZones\(files\(root\)\)/);
    assert.match(read('build-street-navigation.mjs'), /applyZoneEdits\(zoneFiles, listZones\(zoneFiles\)/);
    // They load (a name clash with the merge's imports would only show when one runs).
    for (const f of ['build-street-names.mjs', 'build-street-ecology.mjs', 'build-street-navigation.mjs', 'build-hub-maps.mjs']) node('--check', f);
    // The measured files (the deco catalog, style profiles, calibration) are Tiny Speck's streets only.
    for (const f of ['tools/builder/deco-catalog.mjs', 'tools/builder/style-profile.mjs', 'tools/builder/validator-context.mjs']) assert.match(read(f), /!isZoneTsid\(f\.slice\(0, -5\)\)/, f);
  });
});

describe('publishing (tools/builder/publish.mjs), into a temporary copy', () => {
  let root;
  let before0;
  let r;
  before(() => {
    root = tempCheckout();
    before0 = snapshot(root);
    r = publishZone(withArt(), { root, art: ART, ctx, write: true, dirtyOk: true });
  });

  it('passes the gate and writes the zone, its streets, rows, hub map, way in and new art', () => {
    assert.deepEqual(r.refused, []);
    assert.ok(r.wrote);
    const z = fixture();
    const [lane, end] = z.streets.map((s) => s.street);
    assert.deepEqual(r.changed, [
      'public/assets/content/street-ecology.json',
      'public/assets/decos/groddle/gz_moss_mound.webp',
      'public/assets/decos/groddle/gz_moss_mound@1.5x.webp',
      'public/assets/maps/hubs/hub-904.json',
      'public/assets/maps/index.json',
      `public/assets/streets/${HECHEY}.json`,
      `public/assets/streets/${end.tsid}.json`,
      `public/assets/streets/${lane.tsid}.json`,
      'public/assets/streets/index.json',
      `public/assets/zones/${z.id}.json`,
      'public/js/deco-new-list.js',
      'tools/provenance/new-art.json',
    ].sort());
    const out = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
    const published = out(`public/assets/zones/${z.id}.json`);
    assert.equal(published.id, z.id);
    assert.ok(published.streets.every((s) => !s.editor));
    const laneFile = out(`public/assets/streets/${lane.tsid}.json`);
    assert.equal(laneFile.label, 'Mossy Lane');
    assert.equal(laneFile.stats.decoCount, laneFile.layers.reduce((n, l) => n + l.decos.length, 0));
    const index = out('public/assets/streets/index.json').streets;
    assert.deepEqual(index[lane.tsid], { label: 'Mossy Lane', file: `assets/streets/${lane.tsid}.json`, hubId: '904', hubName: 'Mossy Hollow', platforms: lane.platforms.length, decos: laneFile.stats.decoCount, zone: z.id });
    const eco = out('public/assets/content/street-ecology.json');
    assert.deepEqual(eco.streets[lane.tsid], { label: 'Mossy Lane', counts: { trant_fruit: 1, npc_piggy: 2 }, quoins: 6 });
    assert.equal(eco.zoneStreetCount, 2);
    const hub = out('public/assets/maps/hubs/hub-904.json');
    assert.deepEqual(hub.streets.map((s) => s.tsid), [lane.tsid, end.tsid]);
    assert.equal(out('public/assets/maps/index.json').hubs['904'].zone, z.id);
    const arm = out(`public/assets/streets/${HECHEY}.json`).signposts.find((p) => p.id === 'signpost_3').connects.at(-1);
    assert.deepEqual(arm, { tsid: lane.tsid, label: 'Mossy Lane', hub_id: '904', arrive: { x: 150, y: 940 } });
    const art = out('tools/provenance/new-art.json').art.gz_moss_mound;
    assert.equal(art.licence, 'own-work-CC0');
    assert.equal(art.author, 'Austin Ginder');
    assert.deepEqual(art.zones, [z.id]);
    assert.ok(art.file3);
    const list = readFileSync(join(root, 'public/js/deco-new-list.js'), 'utf8');
    assert.match(list, /export const NEW_DECOS = new Set\(\["gz_moss_mound"\]\);/);
    assert.match(list, /export const NEW_DECOS_HIRES = new Set\(\["gz_moss_mound"\]\);/);
  });

  it('a second run changes nothing (build-zones is idempotent), nor do the generators\' merges', () => {
    const ov = overlay(files(root));
    buildZones(ov);
    const changed = [...ov.changes].filter(([p, v]) => !(v && readFileSync(join(root, p)).equals(v)));
    assert.deepEqual(changed.map(([p]) => p), []);
    const zones = listZones(files(root)).map((z) => z.zone);
    const index = readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8');
    assert.equal(`${JSON.stringify(mergeZoneIndex(JSON.parse(index), zones), null, 2)}\n`, index);
    const eco = readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8');
    assert.equal(`${JSON.stringify(mergeZoneEcology(JSON.parse(eco), zones), null, 2)}\n`, eco);
  });

  it('the navigation rebuild drops the arm\'s arrive (no source for it); the zone\'s edits put it back', () => {
    const zones = listZones(files(root)).map((z) => z.zone);
    const shipped = JSON.parse(readFileSync(join(root, `public/assets/streets/${HECHEY}.json`), 'utf8'));
    const rebuilt = structuredClone(shipped);
    for (const p of rebuilt.signposts) for (const c of p.connects) if (isZoneTsid(c.tsid)) delete c.arrive;
    assert.deepEqual(streetWithZoneEdits(rebuilt, zones[0].edits, zoneStreets(zones)), shipped);
    // And Tiny Speck's own arms are untouched: the street with the zone's arms taken off is the original.
    const original = JSON.parse(before0[`public/assets/streets/${HECHEY}.json`]);
    assert.deepEqual({ ...shipped, signposts: withoutZoneConnects(shipped.signposts) }, original);
  });

  it('taking the zone out (deleting its file) leaves every file as it was', () => {
    const copy = mkdtempSync(join(tmpdir(), 'zones-out-'));
    for (const [p, text] of Object.entries(snapshot(root))) {
      mkdirSync(dirname(join(copy, p)), { recursive: true });
      copyFileSync(join(root, p), join(copy, p));
      void text;
    }
    files(copy).remove(`public/assets/zones/${fixture().id}.json`);
    buildZones(files(copy));
    const after = snapshot(copy);
    for (const p of Object.keys(after)) if (!(p in before0)) assert.ok(p === 'tools/provenance/new-art.json', `${p} is left over`);
    for (const [p, text] of Object.entries(before0)) assert.equal(after[p], text, p);
  });

  it('a dry run lists the same files and writes nothing', () => {
    const fresh = tempCheckout();
    const was = snapshot(fresh);
    const dry = publishZone(withArt(), { root: fresh, art: ART, ctx, write: false, dirtyOk: true });
    assert.ok(dry.ok);
    assert.deepEqual(dry.changed, r.changed);
    assert.deepEqual(snapshot(fresh), was);
  });
});

describe('the publish gate', () => {
  const refusedFor = (zone, opts = {}) => {
    const root = tempCheckout();
    const was = snapshot(root);
    const out = publishZone(zone, { root, art: ART, ctx, write: true, dirtyOk: true, ...opts });
    assert.equal(out.ok, false);
    assert.deepEqual(snapshot(root), was, 'nothing written');
    return out.refused.join('\n');
  };

  it('refuses an error finding (a label that says glitch: TXT-001)', () => {
    const z = fixture();
    z.streets[0].street.label = 'Glitchy Lane';
    assert.match(refusedFor(z), /TXT-001 error/);
  });

  it('refuses a warning until it is acknowledged or waived', () => {
    const z = fixture();
    // Hollow End's arm back to Mossy Lane hidden: a one-way road (NAV-003, a warning).
    const end = z.streets.find((s) => s.key === 'end').street;
    end.signposts[0].connects[0].hidden = true;
    const report = validateZone(z, ctx);
    const warns = unacknowledged(report.findings);
    assert.ok(warns.some((x) => x.rule === 'NAV-003'), JSON.stringify(warns.map((x) => x.rule)));
    assert.match(refusedFor(z), /NAV-003 warning not acknowledged/);
    const root = tempCheckout();
    assert.ok(publishZone(z, { root, ctx, write: false, dirtyOk: true, ack: ['NAV-003', ...warns.filter((x) => x.rule !== 'NAV-003').map((x) => x.fingerprint)] }).ok);
    assert.ok(publishZone(z, { root, ctx, write: false, dirtyOk: true, ack: ['all'] }).ok);
  });

  it('refuses new art that is missing, or whose bytes are not the ones its provenance names (AST-003)', () => {
    assert.match(refusedFor(withArt(), { art: null }), /gz_moss_mound: no file/);
    const z = withArt();
    z.assets.gz_moss_mound.sha256 = 'f'.repeat(64);
    assert.match(refusedFor(z), /AST-003/);
  });

  it('refuses a zone that would take another published zone\'s street', () => {
    const root = tempCheckout();
    assert.ok(publishZone(fixture(), { root, ctx, write: true, dirtyOk: true }).ok);
    const other = fixture();
    other.id = 'mossy-copy';
    other.hub = { ...other.hub, id: '905' };
    const out = publishZone(other, { root, ctx, write: false, dirtyOk: true });
    assert.equal(out.ok, false);
    assert.match(out.refused.join('\n'), /is in two zones/);
  });

  it('cli.mjs publish file:<zone> --dry-run lists the files and writes nothing; it needs --dry-run or --write', async () => {
    const was = read('public/assets/streets/index.json');
    const dry = await run(['publish', `file:${join(ART, 'mossy-hollow-editor.zone.json')}`, '--dry-run', '--dirty', '--json'], { env: { GRODDLE_BUILDER_HOME: mkdtempSync(join(tmpdir(), 'zones-home-')) } });
    assert.equal(dry.exit, 0);
    assert.ok(dry.out.changed.includes(`public/assets/zones/${fixture().id}.json`) || dry.out.notes.some((n) => /already published/.test(n)));
    assert.equal(read('public/assets/streets/index.json'), was);
    await assert.rejects(run(['publish', `file:${join(ART, 'mossy-hollow-editor.zone.json')}`], { env: {} }), /--dry-run \| --write/);
  });

  it('publish <draft> fetches new art with the key (the draft\'s art route, signed), with no --art; a 3x it lacks is fine', async () => {
    const z = withArt();
    const bytes = readFileSync(join(ART, 'gz_moss_mound.webp'));
    const three = readFileSync(join(ART, 'gz_moss_mound@1.5x.webp'));
    const sha = z.assets.gz_moss_mound.sha256;
    const env = { GRODDLE_BUILDER_HOME: mkdtempSync(join(tmpdir(), 'zones-home-')), GRODDLE_BUILDER_URL: 'https://example.invalid', GRODDLE_BUILDER_KEY: `${'a'.repeat(16)}.${'b'.repeat(64)}` };
    const calls = [];
    const serve = (withThree, missing = false) => async (url, init) => {
      const u = new URL(url);
      calls.push({ method: init.method, path: u.pathname.replace('/wp-json/groddle/v1/admin/builder', ''), query: u.search.slice(1), header: init.headers['X-Groddle-Builder'] });
      if (u.pathname.endsWith(`/drafts/${z.id}`)) return new Response(JSON.stringify(z), { status: 200, headers: { ETag: `"${z.rev}"` } });
      const is3 = u.searchParams.get('size') === '3';
      if (u.pathname.endsWith(`/art/${sha}`) && !missing && (!is3 || withThree)) return new Response(is3 ? three : bytes, { status: 200, headers: { 'Content-Type': 'image/webp' } });
      return new Response(JSON.stringify({ code: 'builder_not_found', message: 'This draft names no new art with that sha256.', data: { status: 404 } }), { status: 404 });
    };
    const r = await run(['publish', z.id, '--dry-run', '--dirty', '--json'], { env, fetchImpl: serve(true) });
    assert.equal(r.exit, 0);
    assert.deepEqual(calls.map((c) => `${c.method} ${c.path}${c.query ? `?${c.query}` : ''}`), [`GET /drafts/${z.id}`, `GET /drafts/${z.id}/art/${sha}`, `GET /drafts/${z.id}/art/${sha}?size=3`]);
    assert.ok(calls.every((c) => /^a{16}\.\d+\.[0-9a-f]{16}\.[A-Za-z0-9_-]{43}$/.test(c.header)), 'every fetch is signed');
    assert.ok(r.out.changed.includes('public/assets/decos/groddle/gz_moss_mound.webp'));
    assert.ok(r.out.changed.includes('public/assets/decos/groddle/gz_moss_mound@1.5x.webp'));
    assert.match(r.out.notes[0], /Fetched 1 piece of new art with the key \(1 with a 3x file\)/);
    calls.length = 0;
    const no3 = await run(['publish', z.id, '--dry-run', '--dirty', '--json'], { env, fetchImpl: serve(false) });
    assert.ok(no3.out.changed.includes('public/assets/decos/groddle/gz_moss_mound.webp'));
    assert.ok(!no3.out.changed.includes('public/assets/decos/groddle/gz_moss_mound@1.5x.webp'));
    // The site refusing the art is a refusal that says how to publish offline.
    await assert.rejects(run(['publish', z.id, '--dry-run', '--dirty'], { env, fetchImpl: serve(false, true) }), /Could not fetch the draft's new art: .*--art <folder>/);
    // --art is the offline path: no art route is called.
    calls.length = 0;
    const offline = await run(['publish', z.id, '--dry-run', '--dirty', '--art', ART, '--json'], { env, fetchImpl: serve(true) });
    assert.equal(offline.exit, 0);
    assert.deepEqual(calls.map((c) => c.path), [`/drafts/${z.id}`]);
  });
});

describe('the game: zones are solo only (js/zone-streets.js, js/street-loader.js)', () => {
  it('a multiplayer page drops zone rows and every arm into a zone; solo keeps them', async () => {
    const root = tempCheckout();
    assert.ok(publishZone(fixture(), { root, ctx, write: true, dirtyOk: true }).ok);
    const dir = join(root, 'public/assets/streets');
    const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
    const lane = fixture().streets[0].street.tsid;
    try {
      for (const shown of [true, false]) {
        setZoneStreetsShown(shown);
        clearStreetIndex();
        clearStreetCache();
        applyStreetIndex(index);
        assert.equal(lane in STREET_INDEX.streets, shown);
        const hechey = await loadStreetDataFromFs(HECHEY, dir);
        const arms = hechey.signposts.flatMap((p) => p.connects.map((c) => c.tsid));
        assert.equal(arms.includes(lane), shown);
        assert.ok(arms.length > 4, 'Tiny Speck\'s own arms stay');
      }
    } finally {
      setZoneStreetsShown(true);
      clearStreetIndex();
      clearStreetCache();
    }
    assert.deepEqual(Object.keys(withoutZoneRows({ [lane]: {}, [HECHEY]: {}, GX: { zone: 'z' } })), [HECHEY]);
    assert.deepEqual(withoutZoneConnects([{ id: 'a', connects: [{ tsid: lane }] }, { id: 'b', connects: [{ tsid: lane }, { tsid: HECHEY }] }]), [{ id: 'b', connects: [{ tsid: HECHEY }] }]);
  });
});

describe('made decos: new art for Groddle\'s own rebuilt streets (tools/provenance/made-decos.json)', () => {
  it('build-zones lists them in js/deco-new-list.js beside the zones\' art, keeps their files, and refuses bytes their row does not name', () => {
    const root = tempCheckout();
    const fs = files(root);
    const bytes = readFileSync(join(ART, 'gz_moss_mound.webp'));
    fs.write('public/assets/decos/groddle/gz_ai_test_prop.webp', bytes);
    fs.write('public/assets/decos/groddle/gz_ai_test_prop@1.5x.webp', bytes);
    const row = { file: 'public/assets/decos/groddle/gz_ai_test_prop.webp', sha256: sha256(bytes), file3: 'public/assets/decos/groddle/gz_ai_test_prop@1.5x.webp', sha256_3: sha256(bytes) };
    fs.write(MADE_DECOS, JSON.stringify({ art: { gz_ai_test_prop: row } }));
    buildZones(fs);
    const list = readFileSync(join(root, 'public/js/deco-new-list.js'), 'utf8');
    assert.match(list, /export const NEW_DECOS = new Set\(\["gz_ai_test_prop"\]\);/);
    assert.match(list, /export const NEW_DECOS_HIRES = new Set\(\["gz_ai_test_prop"\]\);/);
    assert.ok(fs.exists(row.file) && fs.exists(row.file3), 'not swept as a stray gz_ file');
    fs.write(MADE_DECOS, JSON.stringify({ art: { gz_ai_test_prop: { ...row, sha256: 'f'.repeat(64) } } }));
    assert.throws(() => buildZones(fs), /not the picture its provenance names/);
  });

  it('this checkout\'s made decos: the EZ Cookin\' props, each drawn on its street, the light-puzzle rooms\' props, Winter Walk\'s, Le Voyage Violet\'s, Coral Caves\', Cloud Rings\' and The Greedy Street Spirit\'s', () => {
    const made = json(MADE_DECOS).art;
    const ezc = Object.keys(made).filter((n) => n.startsWith('gz_ai_ezc_'));
    assert.deepEqual(ezc.sort(), ['gz_ai_ezc_glass_counter', 'gz_ai_ezc_hanging_lamp', 'gz_ai_ezc_round_table']);
    for (const n of ezc) assert.deepEqual(made[n].streets, ['GIFII3UBRFB3KBE']);
    // Walk Toward the Light and Radiant Glare (lane art01, 2026-11-16): quest-room props, drawn by js/quest-rooms/light-rig-art.js.
    const rig = Object.keys(made).filter((n) => /^gz_ai_(lp|rg)_/.test(n));
    assert.equal(rig.length, 11);
    for (const n of rig) assert.equal(made[n].code, 'public/js/quest-rooms/light-rig-art.js', n);
    // Winter Walk's tree arch and curling plants (lane art03, 2026-11-16, G912): street decos on the walk.
    const ww = Object.keys(made).filter((n) => n.startsWith('gz_ai_ww_'));
    assert.deepEqual(ww.sort(), ['gz_ai_ww_curl_low', 'gz_ai_ww_curl_tall', 'gz_ai_ww_tree_arch']);
    for (const n of ww) assert.deepEqual(made[n].streets, ['GIFH2AKJ5I735SV']);
    // Winter Haven's three snowy trees (lane art45, 2026-11-17, G922): street decos in the haven, 2x only (no upscaled 3x).
    const wh = Object.keys(made).filter((n) => n.startsWith('gz_ai_wh_'));
    assert.deepEqual(wh.sort(), ['gz_ai_wh_tree_bare_2', 'gz_ai_wh_tree_bare_3', 'gz_ai_wh_tree_bare_4']);
    for (const n of wh) assert.ok(made[n].streets.join() === 'GIFNNTRK1073PQ6' && !made[n].file3, n);
    // The Outer Mind's six (lane art45, G922): quest-room pictures drawn by js/quest-rooms/gwendolyn.js; the head 2x only.
    const om = Object.keys(made).filter((n) => n.startsWith('gz_ai_om_'));
    assert.deepEqual(om.sort(), ['gz_ai_om_eye', 'gz_ai_om_eye_socket', 'gz_ai_om_floor', 'gz_ai_om_foot', 'gz_ai_om_head', 'gz_ai_om_tube']);
    for (const n of om) assert.equal(made[n].code, 'public/js/quest-rooms/gwendolyn.js', n);
    // Le Voyage Violet's stump and spiral stone (lane vviolet, G964): scene pictures drawn by js/purple-journey-scene.js; the stump 2x only.
    const vv = Object.keys(made).filter((n) => n.startsWith('gz_ai_vv_'));
    assert.deepEqual(vv.sort(), ['gz_ai_vv_spiral_stone', 'gz_ai_vv_stump']);
    for (const n of vv) assert.ok(made[n].code === 'public/js/purple-journey-scene.js' && made[n].scene === 'purple_journey', n);
    assert.ok(!made.gz_ai_vv_stump.file3 && made.gz_ai_vv_spiral_stone.file3);
    // Coral Caves' four (lane corak, G223): home street style decos, drawn by its recipe, each with a @1.5x copy.
    const cc = Object.keys(made).filter((n) => n.startsWith('gz_ai_cc_'));
    assert.deepEqual(cc.sort(), ['gz_ai_cc_crystal_dark', 'gz_ai_cc_crystal_pale', 'gz_ai_cc_kelp', 'gz_ai_cc_spires']);
    for (const n of cc) assert.ok(made[n].code === 'tools/home-styles/recipes.mjs' && made[n].homeStyles.join() === 'pol_ext_coral_high' && made[n].file3, n);
    // Cloud Rings' cloud hoop (lane paradk, G1160): a Paradise course's picture, named in js/paradise-flight.js, with a @1.5x copy.
    const cr = Object.keys(made).filter((n) => n.startsWith('gz_ai_cr_'));
    assert.deepEqual(cr, ['gz_ai_cr_ring']);
    assert.ok(made.gz_ai_cr_ring.code === 'public/js/paradise-flight.js' && /^cloud_rings/.test(made.gz_ai_cr_ring.scene) && made.gz_ai_cr_ring.file3);
    // The Greedy Street Spirit's five story-screen decos (lane gssart, proposed): stand-ins for lost classes, drawn through DECO_TWINS.
    const gss = Object.keys(made).filter((n) => n.startsWith('gz_ai_gss_'));
    assert.deepEqual(gss.sort(), ['gz_ai_gss_hill', 'gz_ai_gss_river', 'gz_ai_gss_sky_cerulean', 'gz_ai_gss_sky_purple', 'gz_ai_gss_tuft']);
    for (const n of gss) assert.ok(made[n].streets.join() === 'GNVD57N9ERF3TNH' && made[n].standsFor && made[n].file3, n);
    assert.equal(ezc.length + rig.length + ww.length + wh.length + om.length + vv.length + cc.length + cr.length + gss.length, Object.keys(made).length);
  });
});
