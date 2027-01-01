/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share; Austin 2026-11-29): a player's own art in their
 * map, sharing a map with the other testers, and the first map (Mount Ashomel) put into a player's
 * name. The game's half, without a browser:
 *
 * - js/builder/player-art.js: names (gz_u<id>_<name>, shown without the prefix), the CC0 tick, the
 *   quota (PLAYER_LIMITS.artPieces 40, artMB 16), the upload body, the art route /maps-art/<id>/<sha>;
 * - api.js createMapsApi: upload (POST maps/drafts/{id}/art, the editor's intake path), art, share
 *   and unshare, shared (GET maps/shared), with the site's bodies and answers (src/PlayerMaps.php);
 * - player-mode.js playerRefusal: the map's own art goes, anyone else's gz_ art does not;
 * - validate.js community profile: the map's own art is no AST-008, someone else's is, its licence
 *   and author are checked (AST-004), its pieces and MB are PRF-001s, and it counts in texture memory;
 * - deco-search.js / new-art.js: picker rows, thumbnails and the renderer's URL route for own art;
 * - draft-play.js: the play bundle's art drawn from its /maps-art/ URLs, a shared map's banner;
 * - shared-maps.js: the Shared maps list's rows and Play links;
 * - tools/maps/export-draft.mjs packZone: a builder draft as a player's map pack.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMapsApi } from '../public/js/builder/api.js?v=86da755c';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=05ead113';
import {
  CC0_TICK, PLAYER_ART_ORIGIN, artOwner, artQuota, artQuotaWords, isPlayerArt, isPlayerArtName, mapArtUsage, partName,
  partRefusal, playerArtName, maxUploadBytes, playerArtProblems, playerArtUrl, shownArtName, uploadBody, uploadRefusal,
} from '../public/js/builder/player-art.js?v=51affbe7';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=a28b2d9c';
import { validateZone } from '../public/js/builder/validate.js?v=69215bb0';
import { newArtRows, thumbUrl } from '../public/js/builder/deco-search.js?v=9b6a7ce7';
import { newArtUrl, withNewArt, provenanceSection, provenanceRows } from '../public/js/builder/new-art.js?v=3e6eb835';
import { mapBannerWords, sharedAuthor, startDraftPlay, useMapArt, showDraftBanner } from '../public/js/builder/draft-play.js?v=365650f4';
import { sharedMapRows, sharedPlayUrl, sharedByline } from '../public/js/builder/shared-maps.js?v=55c66404';
import { reportLines, ownerOfDraft } from '../public/js/builder/editor-player-art.js?v=a28bee2b';
import { packZone, packArt, packProblems, ownerArtName } from '../tools/maps/export-draft.mjs';
import { loadValidatorContext } from '../tools/builder/validator-context.mjs';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const SHA = 'a'.repeat(64);
const SHA2 = 'b'.repeat(64);
const ctx = { ...loadValidatorContext({ publish: true, zones: false }), profile: 'community', owner: 7 };

/** Mossy Hollow as m7-a1b2c3 with one piece of its owner's art placed on Mossy Lane. */
function withOwnArt({ name = 'gz_u7_mossy_stone', row = {} } = {}) {
  const z = communityMapZone();
  z.assets[name] = { origin: 'player', licence: 'CC0-1.0', author: 'Zz Ada', source: 'Zz Ada', sha256: SHA, w: 240, h: 180, intake: 'in-aaaaaaaaaaaaaaaa', ...row };
  z.streets[0].street.layers.find((l) => l.id === 'middleground').decos.push({ id: 'd_art', sprite: name, x: 0, y: -60, w: 120, h: 90, z: 9, r: 0 });
  return z;
}

/** A fetch that records every call and answers from `answer(url, init)`. */
function mockFetch(answer) {
  const seen = [];
  const fetchImpl = async (url, init = {}) => {
    seen.push({ url: String(url), init });
    if (String(url).includes('rest-nonce')) return { ok: true, status: 200, text: async () => 'abcdef0123', headers: new Map() };
    const r = answer(String(url), init) || {};
    const status = r.status || 200;
    return { ok: status >= 200 && status < 300, status, json: async () => r.body ?? {}, headers: new Map() };
  };
  return { seen, fetchImpl, site: () => seen.filter((s) => !s.url.includes('rest-nonce')).map((s) => `${s.init.method || 'GET'} ${s.url.replace(/^.*\/wp-json\/groddle\/v1\//, '')}`) };
}

describe('a player\'s own art: names, the tick, the quota (js/builder/player-art.js)', () => {
  it('stores gz_u<id>_<name> and shows <name>; anything else is not a player\'s art name', () => {
    assert.equal(playerArtName(7, 'mossy_stone'), 'gz_u7_mossy_stone');
    assert.equal(shownArtName('gz_u7_mossy_stone'), 'mossy_stone');
    assert.equal(shownArtName('bush_3'), 'bush_3');
    assert.equal(artOwner('gz_u1_ai_t3_ember'), 1);
    assert.ok(isPlayerArtName('gz_u1_ai_t3_ember'));
    for (const bad of ['gz_mossy', 'gz_ai_t3_ember', 'gz_u7_', 'gz_u7_Mossy', `gz_u7_${'a'.repeat(91)}`, 'bush_3']) assert.equal(isPlayerArtName(bad), false, bad);
    assert.ok(isPlayerArt('gz_u7_x', { origin: 'player', sha256: SHA }));
    assert.equal(isPlayerArt('gz_u7_x', { origin: 'new', sha256: SHA }), false);
  });

  it('makes a name part from a file name; refuses an empty one', () => {
    assert.equal(partName('Mossy Stone 2.PNG'), 'mossy_stone_2');
    assert.equal(partName('gz_u7_ai_lava.webp'), 'lava');
    assert.equal(partName('  ???  '), '');
    assert.match(partRefusal(''), /letters and numbers/);
    assert.equal(partRefusal('mossy_stone', 7), '');
  });

  it('the tick is the ruling\'s words; an upload without it, a name, a file, or past 8 MB, 160 pieces or 32 MB is refused before it is sent', () => {
    assert.equal(CC0_TICK, 'I made this art, or it is already CC0, and I dedicate it to the public domain (CC0).');
    const ok = { tick: true, part: 'mossy_stone', size: 1000, usage: { pieces: 0, bytes: 0 } };
    assert.equal(uploadRefusal(ok), '');
    assert.match(uploadRefusal({ ...ok, tick: false }), /public domain \(CC0\)/);
    assert.match(uploadRefusal({ ...ok, part: '' }), /Name the art/);
    assert.match(uploadRefusal({ ...ok, size: 0 }), /PNG or WebP/);
    assert.match(uploadRefusal({ ...ok, size: 5.1 * 1024 * 1024 }), /at most 5\.0 MB a piece/);
    // The route's 7,000,000 byte body cap (PlayerMaps::MAX_ART_BODY) holds the largest file as base64.
    assert.ok(Math.ceil(maxUploadBytes() / 3) * 4 + 8000 <= 7_000_000);
    assert.equal(uploadRefusal({ ...ok, size: maxUploadBytes() }), '');
    assert.match(uploadRefusal({ ...ok, usage: { pieces: PLAYER_LIMITS.artPieces, bytes: 0 } }), /160 pieces/);
    assert.match(uploadRefusal({ ...ok, usage: { pieces: 3, bytes: PLAYER_LIMITS.artMB * 1024 * 1024 } }), /32 of 32 MB/);
  });

  it('counts a map\'s own art and words the quota bar; the site\'s count wins', () => {
    const z = withOwnArt();
    assert.deepEqual(mapArtUsage(z), { pieces: 1, bytes: 0 });
    assert.deepEqual(mapArtUsage(z, { pieces: 2, bytes: 3 * 1048576 }), { pieces: 2, bytes: 3 * 1048576 });
    const q = artQuota({ pieces: 27, bytes: 12.3 * 1048576 });
    assert.deepEqual([q.maxPieces, q.maxMB, q.full], [PLAYER_LIMITS.artPieces, PLAYER_LIMITS.artMB, false]);
    assert.deepEqual(artQuotaWords(q), { pieces: '27 of 160 pieces', mb: '12 of 32 MB' });
    assert.deepEqual(artQuotaWords(artQuota({ pieces: 1, bytes: 2.44 * 1048576 })), { pieces: '1 of 160 pieces', mb: '2.4 of 32 MB' });
    assert.equal(artQuota({ pieces: PLAYER_LIMITS.artPieces, bytes: 0 }).full, true);
  });

  it('the upload body: the bare name, the file, cc0 true, the tool and prompt only when given', () => {
    assert.deepEqual(uploadBody({ part: 'mossy_stone', file2: 'QUJD', tick: true, tool: ' ', prompt: '', role: '' }), { name: 'mossy_stone', file2: 'QUJD', cc0: true });
    assert.deepEqual(uploadBody({ part: 'lava', file2: 'QUJD', tick: true, tool: 'A model 2', prompt: 'a lava blob', role: 'middleground' }), { name: 'lava', file2: 'QUJD', cc0: true, tool: 'A model 2', prompt: 'a lava blob', role: 'middleground' });
  });

  it('a row\'s problems: CC0 1.0, an author, a kept file, the map owner\'s name', () => {
    assert.deepEqual(playerArtProblems('gz_u7_x', { origin: 'player', licence: 'CC0-1.0', author: 'Zz Ada', sha256: SHA }, { owner: 7 }), []);
    const bad = playerArtProblems('gz_u8_x', { origin: 'player', licence: 'ai-generated', author: '', sha256: 'x' }, { owner: 7 });
    assert.equal(bad.length, 4, bad.join('\n'));
  });

  it('is served from /maps-art/<map id>/<sha256> only', () => {
    assert.equal(playerArtUrl(SHA, MAP_DRAFT_ID), `/maps-art/${MAP_DRAFT_ID}/${SHA}`);
    assert.equal(playerArtUrl(SHA, ''), null);
    assert.equal(playerArtUrl('nope', MAP_DRAFT_ID), null);
  });
});

describe('the players\' client for art and sharing (js/builder/api.js createMapsApi, site PlayerMaps)', () => {
  it('uploads to maps/drafts/{id}/art (the editor\'s intake path too), reads the map\'s art, shares and unshares, lists shared maps', async () => {
    const { fetchImpl, site, seen } = mockFetch((url) => {
      if (url.endsWith('/maps/shared')) return { body: { maps: [{ id: 'm8-cccccc', title: 'Ember Path', author: { id: 8, name: 'Zz Bea' }, basedOn: null, streets: [{ key: 'a', tsid: 'GZ1', label: 'A' }], updatedAt: '2026-11-29T10:00:00Z' }] } };
      if (url.endsWith('/share')) return { body: { id: 'm7-a1b2c3', shared: true, sharedAt: '2026-11-29 10:00:00' } };
      if (url.endsWith('/unshare')) return { body: { id: 'm7-a1b2c3', shared: false, sharedAt: null } };
      if (url.endsWith('/art')) return { status: 201, body: { report: { name: 'gz_u7_mossy_stone', findings: [] }, asset: { origin: 'player' }, op: { op: 'asset.set', name: 'gz_u7_mossy_stone', asset: { origin: 'player' } }, kept: true, name: 'gz_u7_mossy_stone', usage: { pieces: 1, bytes: 2048 } } };
      return { body: {} };
    });
    const api = createMapsApi({ fetchImpl });
    const r = await api.upload('m7-a1b2c3', { name: 'mossy_stone', file2: 'QUJD', cc0: true });
    assert.equal(r.name, 'gz_u7_mossy_stone');
    const r2 = await api.intake({ draft: 'm7-a1b2c3', name: 'mossy_stone', file2: 'QUJD', cc0: true });
    assert.deepEqual(r2.usage, { pieces: 1, bytes: 2048 });
    assert.deepEqual(JSON.parse(seen.filter((s) => s.url.endsWith('/art'))[1].init.body), { name: 'mossy_stone', file2: 'QUJD', cc0: true }, 'the draft goes in the address, not the body');
    await api.art('m7-a1b2c3');
    assert.equal((await api.share('m7-a1b2c3', true)).shared, true);
    assert.equal((await api.share('m7-a1b2c3', false)).shared, false);
    const list = await api.shared();
    assert.equal(list[0].author.name, 'Zz Bea');
    assert.deepEqual(site(), [
      'POST maps/drafts/m7-a1b2c3/art', 'POST maps/drafts/m7-a1b2c3/art', 'GET maps/drafts/m7-a1b2c3/art',
      'POST maps/drafts/m7-a1b2c3/share', 'POST maps/drafts/m7-a1b2c3/unshare', 'GET maps/shared',
    ]);
  });

  it('a refusal keeps the intake\'s report for the panel', async () => {
    const report = { name: 'gz_u7_box', findings: [{ check: 'transparency', severity: 'refuse', message: 'Every pixel is transparent: there is nothing to draw.' }] };
    const { fetchImpl } = mockFetch(() => ({ status: 422, body: { code: 'builder_asset_refused', message: 'The art was refused.', data: { status: 422, report } } }));
    await assert.rejects(createMapsApi({ fetchImpl }).upload('m7-a1b2c3', { name: 'box' }), (e) => e.code === 'builder_asset_refused' && e.status === 422 && e.data?.report?.findings?.length === 1);
    assert.deepEqual(reportLines({ findings: [{ severity: 'info', message: 'n' }, { severity: 'refuse', message: 'r' }, { severity: 'warn', message: 'w' }] }).map((l) => `${l.words}: ${l.message}`), ['Refused: r', 'Warning: w', 'Note: n']);
    assert.equal(ownerOfDraft('m12-abcdef'), 12);
    assert.equal(ownerOfDraft('mount-ashomel'), 0);
  });
});

describe('the allowlist in the editor (player-mode.js playerRefusal): the map\'s own art goes, nobody else\'s', () => {
  const zone = withOwnArt();
  it('lets the upload\'s asset.set and decos of the map\'s own art through', () => {
    assert.equal(playerRefusal([{ op: 'asset.set', name: 'gz_u7_lava', asset: { origin: 'player', licence: 'CC0-1.0', author: 'Zz Ada', sha256: SHA2 } }, { op: 'deco.add', street: 'lane', layer: 'middleground', deco: { id: 'd_99', sprite: 'gz_u7_lava', x: 0, y: 0, w: 10, h: 10, z: 0, r: 0 } }], zone), '');
    assert.equal(playerRefusal([{ op: 'deco.set', street: 'lane', id: 'd_1', set: { sprite: 'gz_u7_mossy_stone' } }], zone), '');
    assert.equal(playerRefusal([{ op: 'asset.set', name: 'gz_u7_mossy_stone', asset: null }], zone), '');
  });
  it('refuses the admin builder\'s new art and art that is not in the map', () => {
    assert.match(playerRefusal([{ op: 'asset.set', name: 'gz_ai_t3_ember', asset: { origin: 'new', licence: 'ai-generated' } }], zone), /deco library/);
    assert.match(playerRefusal([{ op: 'deco.add', street: 'lane', layer: 'middleground', deco: { id: 'd_9', sprite: 'gz_u8_theirs', x: 0, y: 0, w: 1, h: 1, z: 0, r: 0 } }], zone), /deco library/);
    assert.match(playerRefusal([{ op: 'asset.set', name: 'gz_u7_sneaky', asset: { origin: 'new' } }], zone), /deco library/);
  });
});

describe('the validator\'s community profile with a map\'s own art (validate.js)', () => {
  const rules = (z, extra = {}) => validateZone(z, { ...ctx, ...extra }).findings.filter((f) => /^(AST|PRF)-/.test(f.rule) && f.severity !== 'info');
  it('the owner\'s own uploaded art is no AST-008 and validates clean', () => {
    assert.deepEqual(rules(withOwnArt()).map((f) => `${f.rule} ${f.message}`), []);
  });
  it('art in another player\'s name, the admin builder\'s new art, or a row without its licence or author is refused', () => {
    const theirs = rules(withOwnArt({ name: 'gz_u8_theirs' }));
    assert.ok(theirs.some((f) => f.rule === 'AST-004' && /another player/.test(f.message)), JSON.stringify(theirs));
    assert.ok(theirs.some((f) => f.rule === 'AST-008' && f.at === 'sprite:gz_u8_theirs'));
    const z = withOwnArt();
    z.assets.gz_ai_t3_ember = { origin: 'new', licence: 'ai-generated', author: 'A', tool: 'T', prompt: 'P', sha256: SHA2, intake: 'in-b' };
    assert.ok(rules(z).some((f) => f.rule === 'AST-008' && f.at === 'asset:gz_ai_t3_ember'));
    assert.ok(rules(withOwnArt({ row: { licence: 'own-work-CC0', author: '' } })).some((f) => f.rule === 'AST-004'));
  });
  it('more than 160 pieces or 32 MB of the map\'s own art is a PRF-001 error; its pieces count in texture memory', () => {
    const z = withOwnArt();
    const many = rules(z, { artUsage: { pieces: 161, bytes: 33 * 1048576 } }).filter((f) => f.rule === 'PRF-001');
    assert.deepEqual(many.map((f) => [f.at, f.severity]).sort(), [['art/bytes', 'error'], ['art/pieces', 'error']]);
    // A 4,000 by 4,000 piece three times over: 3 x 64 MB of texture memory, past the player's 160.
    const heavy = withOwnArt({ row: { w: 4000, h: 4000 } });
    const mg = heavy.streets[0].street.layers.find((l) => l.id === 'middleground');
    for (const n of ['b', 'c']) {
      heavy.assets[`gz_u7_${n}`] = { ...heavy.assets.gz_u7_mossy_stone, sha256: n.repeat(64) };
      mg.decos.push({ id: `d_${n}`, sprite: `gz_u7_${n}`, x: 0, y: -60, w: 10, h: 10, z: 9, r: 0 });
    }
    assert.ok(rules(heavy).some((f) => f.rule === 'PRF-001' && f.at === 'lane/textures' && f.severity === 'error'));
  });
});

describe('the editor and the play-test draw a map\'s own art from /maps-art/', () => {
  it('picker rows show the bare name and the players\' route; the renderer\'s set and URL route take them', () => {
    const z = withOwnArt();
    const rows = newArtRows(z.assets, { draft: MAP_DRAFT_ID });
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].name, rows[0].label, rows[0].origin], ['gz_u7_mossy_stone', 'mossy_stone', 'player']);
    assert.equal(thumbUrl(rows[0]), `/maps-art/${MAP_DRAFT_ID}/${SHA}`);
    assert.ok(withNewArt(new Set(), z.assets).has('gz_u7_mossy_stone'));
    assert.equal(newArtUrl('assets/decos/groddle/gz_u7_mossy_stone.png', z.assets, MAP_DRAFT_ID), `/maps-art/${MAP_DRAFT_ID}/${SHA}`);
    assert.equal(newArtUrl('assets/decos/groddle/gz_u7_mossy_stone@1.5x.webp?v=1', z.assets, MAP_DRAFT_ID), `/maps-art/${MAP_DRAFT_ID}/${SHA}`);
  });

  it('the inspector names a player\'s piece as their own art: CC0 by its maker, no admin policy warning', () => {
    const h = (tag, attrs = {}, ...kids) => ({ tag, attrs, kids: kids.filter(Boolean), append(...k) { this.kids.push(...k); } });
    const row = withOwnArt().assets.gz_u7_mossy_stone;
    const sec = provenanceSection(h, 'gz_u7_mossy_stone', { ...row, tool: 'A drawing app' });
    assert.equal(sec.kids[0].attrs.text, 'Your own art');
    assert.equal(sec.kids.filter((k) => /builder-warn/.test(k.attrs?.class || '')).length, 0);
    assert.deepEqual(provenanceRows('gz_u7_mossy_stone', { ...row, tool: 'A drawing app' }).map((r) => r.label), ['Licence', 'Made by', 'Made with', 'Art file']);
    const theirs = provenanceSection(h, 'gz_u7_x', { ...row, licence: 'ai-generated' });
    assert.equal(theirs.kids.filter((k) => /builder-warn/.test(k.attrs?.class || '')).length, 1);
  });

  it('a map\'s play bundle art joins the renderer and routes to its /maps-art/ URL; nothing else in art is drawn', async () => {
    const routes = [];
    const set = new Set();
    const names = await useMapArt({
      gz_u7_mossy_stone: { sha256: SHA, url: `/maps-art/${MAP_DRAFT_ID}/${SHA}` },
      gz_ai_t3_ember: { sha256: SHA2 },
      gz_u7_odd: { sha256: SHA2, url: 'https://elsewhere.example/x.webp' },
    }, MAP_DRAFT_ID, { textures: { addUrlRoute: (name, fn, opts) => routes.push({ name, fn, opts }) }, manifest: async () => set });
    assert.deepEqual(names.sort(), ['gz_u7_mossy_stone', 'gz_u7_odd']);
    assert.ok(set.has('gz_u7_mossy_stone') && !set.has('gz_ai_t3_ember'));
    const fn = routes[0].fn;
    assert.equal(fn('assets/decos/groddle/gz_u7_mossy_stone.png'), `/maps-art/${MAP_DRAFT_ID}/${SHA}`);
    assert.equal(fn('assets/decos/groddle/gz_u7_odd.webp'), `/maps-art/${MAP_DRAFT_ID}/${SHA2}`, 'a URL off the art route is never used');
    assert.equal(fn('assets/decos/groddle/bush_3.png'), null);
    assert.equal(routes[0].opts.raw, true);
  });

  it('startDraftPlay draws the art for a map and says whose shared map it is', async () => {
    const zone = withOwnArt();
    const bundle = playBundle(zone);
    bundle.art = { gz_u7_mossy_stone: { sha256: SHA, url: `/maps-art/${MAP_DRAFT_ID}/${SHA}` } };
    bundle.draft = { ...bundle.draft, shared: true, mine: false, author: { id: 7, name: 'Zz Ada' } };
    const info = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&street=lane`, { api: { play: async () => bundle } });
    assert.equal(info.kind, 'map');
    assert.equal(info.author, 'Zz Ada');
    assert.equal(mapBannerWords(info), 'Mossy Hollow by Zz Ada');
    assert.equal(sharedAuthor({ author: { name: 'Zz Ada' }, mine: true }), '');
    assert.equal(mapBannerWords({ title: 'Mossy Hollow', rev: 3 }), 'Your map: Mossy Hollow (rev 3)');
    const nodes = [];
    const doc = { body: { append: (n) => nodes.push(n) }, getElementById: () => null, createElement: (t) => ({ tag: t, style: {}, children: [], setAttribute() {}, append(...k) { this.children.push(...k); } }) };
    showDraftBanner(doc, info);
    const link = nodes[0].children.find((c) => c.tag === 'a');
    assert.deepEqual([link.href, link.textContent], ['/creations/', 'Back to creations']);
    // Launched from /maps/make/ still returns to shared maps in the maker; /creations/?sort=top returns there.
    nodes.length = 0;
    showDraftBanner(doc, { ...info, back: '/maps/make/' });
    const makerLink = nodes[0].children.find((c) => c.tag === 'a');
    assert.deepEqual([makerLink.href, makerLink.textContent], ['/maps/make/', 'Back to shared maps']);
    nodes.length = 0;
    showDraftBanner(doc, { ...info, back: '/creations/?sort=top' });
    const creationsLink = nodes[0].children.find((c) => c.tag === 'a');
    assert.deepEqual([creationsLink.href, creationsLink.textContent], ['/creations/?sort=top', 'Back to creations']);
  });
});

describe('Shared maps (js/builder/shared-maps.js)', () => {
  const list = [
    { id: 'm8-cccccc', title: 'Ember Path', author: { id: 8, name: 'Zz Bea' }, basedOn: { tsid: 'GLI2V0UN7RD1T2J', name: 'Hechey Track' }, streets: [{ key: 'a' }], updatedAt: '2026-11-29T09:00:00Z' },
    { id: 'm7-a1b2c3', title: 'Mossy Hollow', author: { id: 7, name: 'Zz Ada' }, basedOn: null, streets: [{ key: 'lane' }, { key: 'dell' }], updatedAt: '2026-11-29T10:00:00Z' },
    { id: 'BAD id', title: 'x' },
  ];
  it('rows newest first, "by <author>" ("by you" for one\'s own), streets and based on; Play opens ?mapdraft=', () => {
    assert.deepEqual(sharedMapRows(list, { me: 7 }), [
      { id: 'm7-a1b2c3', title: 'Mossy Hollow', byline: 'by you, 2 streets', mine: true },
      { id: 'm8-cccccc', title: 'Ember Path', byline: 'by Zz Bea, 1 street, based on Hechey Track', mine: false },
    ]);
    assert.equal(sharedByline({ author: {} }), 'by a tester');
    assert.equal(sharedPlayUrl('m7-a1b2c3'), '/play/?mapdraft=m7-a1b2c3');
  });
  it('the editor mounts Upload art, Shared with testers and Shared maps in player mode only', () => {
    const editor = read('public/js/builder/editor.js');
    assert.match(editor, /const playerArt = player \? mountPlayerArt\(\{/);
    assert.match(editor, /openUpload: playerArt \? \(\) => playerArt\.open\(\) : null,/);
    assert.match(editor, /upload: player \? null : uploadArt,/);
    const ui = read('public/js/builder/editor-player.js');
    assert.match(ui, /btn\('Shared with testers'/);
    assert.match(ui, /btn\('Shared maps'/);
    assert.match(ui, /data-maps-shared/);
    const art = read('public/js/builder/editor-player-art.js');
    assert.match(art, /CC0_TICK/);
    assert.match(art, /data-builder-art-preview/);
    assert.match(art, /data-builder-art-report/);
    assert.match(art, /data-builder-art-pieces/);
    assert.match(art, /data-builder-art-mb/);
  });
});

describe('tools/maps/export-draft.mjs: a builder draft as a player\'s map pack', () => {
  /** A builder draft like mount-ashomel-gen: its own hub, a way in, an arm out, new AI art. */
  function builderDraft() {
    const z = JSON.parse(read('tests/fixtures/builder/mossy-hollow.zone.json'));
    z.id = 'mossy-gen';
    z.rev = 9;
    z.hub = { id: '901', name: 'Mossy Hollow', isNew: true, map: { color: '#2f5d8a', bg: 'gz_ai_t3_ember', streets: [{ tsid: z.streets[0].street.tsid, name: 'Lane', x1: 1, y1: 2, x2: 3, y2: 4 }, { tsid: 'GLI2V0UN7RD1T2J', name: 'Hechey Track', x1: 1, y1: 2, x2: 3, y2: 4 }], hubs: [{ tsid: 'GLI2V0UN7RD1T2J', hub_id: '56', label: 'To: Ur', x: 1, y: 1 }] } };
    for (const row of z.streets) row.street.hubId = '901';
    z.assets.gz_ai_t3_ember = { origin: 'new', licence: 'ai-generated', source: 'Austin (prompted) with a model', author: 'Austin (prompted)', tool: 'A model', prompt: 'an ember', sha256: SHA, w: 48, h: 46, registration: { x: 24, y: 46 }, inputs: ['deco:bush_3'], intake: 'in-aaaa' };
    z.streets[0].street.layers.find((l) => l.id === 'middleground').decos.push({ id: 'd_ember', sprite: 'gz_ai_t3_ember', x: 0, y: -60, w: 24, h: 23, z: 9, r: 0 });
    return z;
  }
  it('hub 899 named after the title, edits and arms out dropped, art renamed into the owner\'s namespace as a player\'s CC0 piece, no basedOn', () => {
    const src = builderDraft();
    const before = JSON.stringify(src);
    const { zone, renamed, dropped } = packZone(src, { owner: 1, title: 'Mossy Map' });
    assert.equal(JSON.stringify(src), before, 'the source is read, never changed');
    assert.deepEqual(zone.hub, { id: '899', name: 'Mossy Map', map: { color: '#2f5d8a', bg: 'gz_u1_ai_t3_ember', streets: [{ tsid: zone.streets[0].street.tsid, name: 'Lane', x1: 1, y1: 2, x2: 3, y2: 4 }] } }, 'its region map goes along: its own streets and picture, no way out');
    assert.equal(zone.title, 'Mossy Map');
    assert.deepEqual(zone.edits, []);
    assert.equal(zone.basedOn, undefined);
    assert.ok(zone.streets.every((r) => r.street.hubId === '899' && r.street.hubName === 'Mossy Map'));
    const own = new Set(zone.streets.map((r) => r.street.tsid));
    assert.ok(zone.streets.every((r) => (r.street.signposts || []).every((p) => p.connects.length && p.connects.every((c) => own.has(c.tsid) && c.hub_id === '899'))));
    assert.ok(dropped.edits >= 1 && dropped.arms.length >= 1, JSON.stringify(dropped));
    assert.deepEqual(renamed, { gz_ai_t3_ember: 'gz_u1_ai_t3_ember' });
    assert.equal(ownerArtName('gz_mossy', 12), 'gz_u12_mossy');
    const row = zone.assets.gz_u1_ai_t3_ember;
    assert.deepEqual([row.origin, row.licence, row.author, row.tool, row.prompt], [PLAYER_ART_ORIGIN, 'CC0-1.0', 'Austin (prompted)', 'A model', 'an ember']);
    assert.ok(zone.streets[0].street.layers.some((l) => l.decos.some((d) => d.sprite === 'gz_u1_ai_t3_ember')));
    assert.ok(!JSON.stringify(zone).includes('"gz_ai_t3_ember"'));
    const art = packArt(zone, renamed, { gz_u1_ai_t3_ember: { bytes: 3198, sha256: SHA2, three: false } });
    assert.deepEqual(art.gz_u1_ai_t3_ember.from, 'gz_ai_t3_ember');
    assert.equal(art.gz_u1_ai_t3_ember.file, 'art/gz_u1_ai_t3_ember.webp');
    assert.deepEqual(art.gz_u1_ai_t3_ember.inputs, ['deco:bush_3']);
    assert.deepEqual(packProblems({ zone, art }), []);
    // The packed map validates in the community profile as the owner's.
    const r = validateZone(zone, { ...ctx, owner: 1, artUsage: { pieces: 1, bytes: 3198 } });
    assert.deepEqual(r.findings.filter((f) => f.severity === 'error' || f.severity === 'fatal').map((f) => `${f.rule} ${f.at} ${f.message}`), []);
  });
  it('refuses without an owner or a title; a pack past the limits has problems', () => {
    assert.throws(() => packZone(builderDraft(), { owner: 0 }), /--owner/);
    assert.throws(() => packZone({ ...builderDraft(), title: '' }, { owner: 1 }), /title/);
    const art = Object.fromEntries(Array.from({ length: 161 }, (_, i) => [`gz_u1_p${i}`, { file: "x", bytes: 314000 }]));
    assert.deepEqual(packProblems({ zone: { streets: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, art }), ['9 streets (at most 8).', '161 pieces of art (at most 160).', '48.2 MB of art (at most 32).']);
  });
});

describe('tools/maps/import-map.mjs: the import in pieces, each request under 7 MB', () => {
  it('one import/art body a piece {owner, name, file2, tool?, inputs?}, then {owner, title, zone: {streets, assets}, share?}; the pack\'s owner must match', async () => {
    const { importRequests, MAX_BODY } = await import('../tools/maps/import-map.mjs');
    const zone = withOwnArt({ name: 'gz_u1_mossy_stone' });
    const pack = { format: 'groddle-map-pack/1', title: 'Mossy Map', owner: 1, zone, art: { gz_u1_mossy_stone: { from: 'gz_mossy_stone', file: 'art/gz_u1_mossy_stone.webp', bytes: 3, licence: 'CC0-1.0', author: 'A', tool: 'T', inputs: ['deco:bush_3'] } } };
    const { art, map } = importRequests(pack, { owner: 1, share: true, readFile: () => Buffer.from('abc') });
    assert.deepEqual(art, [{ owner: 1, name: 'gz_u1_mossy_stone', file2: 'YWJj', tool: 'T', inputs: ['deco:bush_3'] }]);
    assert.deepEqual(Object.keys(map), ['owner', 'title', 'zone', 'share']);
    assert.deepEqual(Object.keys(map.zone), ['streets', 'assets']);
    assert.equal(importRequests({ ...pack, zone: { ...zone, proposal: 'A quest first.' } }, { owner: 1, readFile: () => Buffer.from('abc') }).map.zone.proposal, 'A quest first.');
    assert.equal(MAX_BODY, 7_000_000);
    assert.throws(() => importRequests(pack, { owner: 2, readFile: () => Buffer.from('') }), /--owner 2/);
    assert.throws(() => importRequests({ ...pack, format: 'x' }, { owner: 1, readFile: () => Buffer.from('') }), /Not a map pack/);
    assert.throws(() => importRequests(pack, { owner: 1, readFile: () => Buffer.alloc(5_300_000) }), /at most 7 MB/);
  });
});
