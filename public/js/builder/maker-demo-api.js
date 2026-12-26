/**
 * MAP MAKER DEMO (/map-maker/demo/, js/builder/maker-demo.js): the players' map maker client
 * (api.js createMapsApi) kept in memory, so the real editor runs with no site and no account. The
 * same methods, bodies and answers as createMapsApi over groddle/v1/maps/ (site src/PlayerMaps.php),
 * and the same rules the site keeps: the ops go through ops.js applyOps behind player-mode.js
 * playerRefusal (the players' allowlist), If-Match revs (409 builder_rev_conflict), the batch size
 * and the five maps (PlayerMaps::MAX_DRAFTS). "Start from a street" copies a shipped street the way
 * the site's MapFork does, here in the page (playerFork).
 *
 * What would reach a player's account answers a refusal with demo: true instead (upload, share, the
 * play bundle, agent keys): the demo page shows its words as a friendly note. Nothing is written
 * anywhere; closing the tab forgets every map.
 *
 * Pure but for the fetches it is given (fetchJson), so tests run it in Node.
 */
import { applyOps } from './ops.js?v=c0151cf0';
import { playerRefusal, PLAYER_HUB_ID, TITLE_MAX } from './player-mode.js?v=d432958b';
import { PLAYER_LIMITS } from './limits.js?v=05ead113';
import { streetRows } from './api.js?v=d7bd464f';
import { forkStreet, newTsid, playerPopulation, streetKeyFrom } from './zone.js?v=bb61c8d6';

/** The maps one player may have (site PlayerMaps::MAX_DRAFTS). */
export const DEMO_MAX_DRAFTS = 5;
/** The demo player's id: no account, so 0 (the site's admin-made rows are owner 0 too). */
export const DEMO_OWNER = 0;

/** What each refused call says (the demo page shows these as its note). */
export const DEMO_WORDS = Object.freeze({
  save: 'In the real map maker this saves to your account. Here your map stays in this tab until you close it.',
  upload: 'In the real map maker this uploads your own CC0 art into your map. The demo keeps to Tiny Speck\'s art library.',
  share: 'In the real map maker this shares your map with the testers, so they can play it.',
  versions: 'In the real map maker you can keep your map as v1, v2 and so on. Players can play any of them while you carry on in private.',
  play: 'In the real map maker, Play opens your map in the game as your own character. Here, try Walk instead.',
  keys: 'In the real map maker this makes a key for your AI agent, tied to your account.',
  archive: 'In the real map maker this puts the map away and makes room for another.',
});

/** A refusal for something that would reach an account. */
export function demoRefusal(what) {
  return Object.assign(new Error(DEMO_WORDS[what] || DEMO_WORDS.save), { status: 403, code: 'maps_demo', demo: true, data: { status: 403, what } });
}

const fail = (status, code, message, data = {}) => Object.assign(new Error(message), { status, code, data: { status, ...data } });
const clone = (v) => JSON.parse(JSON.stringify(v));

/**
 * PURE: a player's map started from a shipped street, as the site's MapFork makes it: zone.js
 * forkStreet, then no signposts (every arm of a shipped street leads out of the map), the map's
 * title as the street's name, the players' hub 899 named after the map, and its population kept
 * within the player limits (12 a class, 40 in all, 30 quoins), first classes first.
 * Returns { zone, basedOn }.
 */
export function playerFork(shipped, { id, title, tsid, indexRow = {}, catalog, twins = {}, ecologyRow = null, knownMissing = [] }) {
  const name = String(title).trim().slice(0, TITLE_MAX);
  const key = streetKeyFrom(name);
  const fork = forkStreet(shipped, { zoneId: id, key, label: name, tsid, indexRow, catalog, twins, ecologyRow, knownMissing });
  const street = fork.draftStreet.street;
  street.signposts = [];
  street.hubId = PLAYER_HUB_ID;
  street.hubName = name;
  street.stats.signpostCount = 0;
  playerPopulation(fork.draftStreet.population);
  const zone = {
    format: 'groddle-zone/1',
    id,
    title: name,
    rev: 1,
    hub: { id: PLAYER_HUB_ID, name },
    streets: [fork.draftStreet],
    edits: [],
    assets: fork.assets,
  };
  return { zone, basedOn: { tsid: shipped.tsid, name: String(indexRow.label || shipped.label || shipped.tsid), street: tsid } };
}

/**
 * The in-memory maps client.
 * @param {{ fetchJson: (path: string) => Promise<any>, streetIndex?: () => Promise<object>,
 *   twins?: Record<string, string>, maxDrafts?: number, random?: (n: number) => Uint8Array }} opts
 *   fetchJson reads one of the game's own files (assets/...) relative to the game's root.
 */
export function createDemoMapsApi({ fetchJson, streetIndex = null, twins = {}, maxDrafts = DEMO_MAX_DRAFTS, random } = {}) {
  /** id -> { zone, state, basedOn, updatedAt } */
  const maps = new Map();
  const now = () => new Date().toISOString();
  const index = () => (streetIndex ? streetIndex() : fetchJson('assets/streets/index.json'));
  const live = () => [...maps.values()].filter((m) => m.state !== 'archived');
  const row = (m) => ({
    id: m.zone.id,
    title: m.zone.title,
    rev: m.zone.rev,
    state: m.state,
    streets: m.zone.streets.map((s) => ({ key: s.key, tsid: s.street.tsid, label: s.street.label })),
    hub: m.zone.hub,
    owner: DEMO_OWNER,
    basedOn: m.basedOn ? { ...m.basedOn } : null,
    shared: false,
    updatedAt: m.updatedAt,
  });
  const mapOf = (id) => {
    const m = maps.get(String(id));
    if (!m || m.state === 'archived') throw fail(404, 'maps_not_found', 'No such map.');
    return m;
  };
  const newId = () => {
    for (;;) {
      const bytes = random ? random(3) : globalThis.crypto.getRandomValues(new Uint8Array(3));
      const id = `m${DEMO_OWNER}-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
      if (!maps.has(id)) return id;
    }
  };

  let library = null;
  async function libraryParts() {
    if (library) return library;
    const [catalog, ecology, missing] = await Promise.all([
      fetchJson('assets/content/deco-catalog.json'),
      fetchJson('assets/content/street-ecology.json').catch(() => null),
      fetchJson('assets/streets/missing-decos.json').catch(() => null),
    ]);
    library = {
      catalog: new Map((catalog?.decos || []).map((r) => [r.name, r])),
      ecology: ecology?.streets || {},
      missing: missing?.missing || [],
    };
    return library;
  }

  async function fork(tsid, title, id) {
    const idx = await index();
    const indexRow = idx?.streets?.[tsid];
    if (!indexRow?.file) throw fail(422, 'maps_fork_unknown', 'That street is not in the game.');
    const [shipped, lib] = await Promise.all([fetchJson(indexRow.file), libraryParts()]);
    const ecologyRow = lib.ecology[tsid] || lib.ecology[`G${tsid.slice(1)}`] || lib.ecology[`L${tsid.slice(1)}`] || null;
    return playerFork({ ...shipped, tsid: shipped.tsid || tsid }, {
      id, title, tsid: newTsid(random), indexRow, catalog: lib.catalog, twins, ecologyRow, knownMissing: lib.missing,
    });
  }

  const api = {
    demo: true,
    /** The REST caller: only GET maps/keys answers (no keys); everything else would reach an account. */
    async call(path, { method = 'GET' } = {}) {
      if (path === 'maps/keys' && method === 'GET') return { keys: [], active: null };
      if (String(path).startsWith('maps/keys')) throw demoRefusal('keys');
      throw demoRefusal('save');
    },
    async me() {
      return { enabled: true, allowed: true, reason: null, demo: true, drafts: live().map(row), maxDrafts, limits: PLAYER_LIMITS, hubId: PLAYER_HUB_ID };
    },
    async drafts() { return live().map(row); },
    async create(first, title) {
      const src = first && typeof first === 'object' ? first : { title };
      const name = String(src.title || '').trim();
      if (!name || name.length > TITLE_MAX) throw fail(400, 'maps_bad_title', `Give the map a title of up to ${TITLE_MAX} characters, with no rude words.`);
      if (live().length >= maxDrafts) throw fail(429, 'maps_quota', `You have ${maxDrafts} maps. Archive one to make another.`);
      const id = newId();
      let zone;
      let basedOn = null;
      if (src.fork) ({ zone, basedOn } = await fork(String(src.fork), name, id));
      else zone = { format: 'groddle-zone/1', id, title: name, rev: 1, hub: { id: PLAYER_HUB_ID, name }, streets: [], edits: [], assets: {} };
      maps.set(id, { zone, state: 'draft', basedOn, updatedAt: now() });
      return clone(zone);
    },
    async draft(id, { etag } = {}) {
      const m = mapOf(id);
      if (etag != null && Number(etag) === m.zone.rev) return null;
      return { zone: clone(m.zone), rev: m.zone.rev | 0 };
    },
    async ops(id, rev, ops) {
      const m = mapOf(id);
      if (Number(rev) !== m.zone.rev) throw fail(409, 'builder_rev_conflict', 'The map changed.', { rev: m.zone.rev });
      if (!Array.isArray(ops) || !ops.length) throw fail(422, 'builder_invalid', 'No ops.', { op: 0, reason: 'empty' });
      if (ops.length > PLAYER_LIMITS.opsPerBatch) throw fail(413, 'builder_too_large', `Send at most ${PLAYER_LIMITS.opsPerBatch} changes at once.`);
      const why = playerRefusal(ops, m.zone);
      // As createMapsApi: the allowlist's 403 is a refusal for good (422, httpStatus 403).
      if (why) throw Object.assign(fail(422, 'maps_op_not_allowed', why, { op: 0, reason: why }), { httpStatus: 403 });
      const work = clone(m.zone);
      let changed;
      try {
        changed = applyOps(work, ops).changed;
      } catch (e) {
        throw fail(422, 'builder_invalid', e.message, { op: e.index, reason: e.code });
      }
      work.rev = m.zone.rev + 1;
      m.zone = work;
      m.updatedAt = now();
      return { rev: work.rev, changed };
    },
    async archive() { throw demoRefusal('archive'); },
    async play() { throw demoRefusal('play'); },
    async upload() { throw demoRefusal('upload'); },
    intake(body) {
      const { draft, ...rest } = body || {};
      return this.upload(draft, rest);
    },
    async art(id) {
      mapOf(id);
      return { art: [], usage: { pieces: 0, bytes: 0 }, artPieces: PLAYER_LIMITS.artPieces, artMB: PLAYER_LIMITS.artMB };
    },
    async share() { throw demoRefusal('share'); },
    async versions() { throw demoRefusal('versions'); },
    async keepVersion() { throw demoRefusal('versions'); },
    async changeVersion() { throw demoRefusal('versions'); },
    /** Propose for Ur (#1551) is for a shared map, which the demo never has. */
    async propose() { throw demoRefusal('share'); },
    /** Entrances on Ur's streets are an administrator's (editor-entrance.js). */
    async gates() { return { gates: [] }; },
    async setGate() { throw demoRefusal('share'); },
    /** No account here: Walk wears this browser's solo look, else the default (walk-look.js). */
    async look() { return { signedIn: false, appearance: null, patchHoodie: false }; },
    async shared() { return []; },
    async streets() { return streetRows(await index()); },
    /**
     * Not a site route: puts a whole map in as it is (tools/map-maker/capture.mjs opens Mount
     * Ashomel in the demo this way for the Map maker page's pictures). Answers the map's row.
     */
    adopt(zone, { basedOn = null } = {}) {
      const z = clone(zone);
      if (!z?.id || !Array.isArray(z.streets)) throw fail(422, 'builder_invalid', 'Not a map.');
      maps.set(String(z.id), { zone: { ...z, rev: z.rev | 0 || 1 }, state: 'draft', basedOn, updatedAt: now() });
      return row(maps.get(String(z.id)));
    },
  };
  return api;
}
