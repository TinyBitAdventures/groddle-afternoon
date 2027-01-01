/**
 * LEVEL BUILDER play-test (spec 6.8): /play/?practice=1&autostart=1&draft=<id>&street=<key>
 * [&streetx=&streety=]. Runs in game.js main() before the start street is chosen:
 *
 * 1. fetches the REST nonce and GET groddle/v1/admin/builder/drafts/<id>/play (an administrator's
 *    session only: the site's builder routes are manage_options, and off unless the builder is on);
 * 2. registers the draft's streets (street-loader.js registerDraftStreets), so loadStreetData never
 *    fetches them and signposts between them work;
 * 3. merges their population rows into the ecology catalog (street-ecology.js);
 * 4. puts the zone's edits on the shipped streets they name (a copy, registered the same way), so
 *    the new ways into the zone show on those streets too (phase P3);
 * 5. draws the zone's own new art (gz_ sprites, the bundle's `art`): their names join the
 *    renderer's set and js/textures.js sends their URLs to /builder-art/<sha256> (new-art.js), as
 *    the editor does;
 * 6. answers the start tsid, as ?streetdemo= would.
 *
 * practice-mode.js makes every draft link a practice copy, so the real save never records a GZ
 * street. A multiplayer page never takes a draft (and /play/online/ strips every parameter). A
 * refusal (signed out, not an administrator, no such draft, the builder off) says "That draft is
 * not available." and the game starts on its usual street. A small banner names the draft and its
 * rev, with a link back to the builder.
 *
 * COMMUNITY MAPS phase A (research/coverage/community-maps-plan-2026-11-29.md 2.6): a player's own
 * map draft plays the same way at /play/?mapdraft=<id>&street=<key>[&streetx=&streety=], from
 * GET groddle/v1/maps/drafts/<id>/play (the owner's session, or since phase A+ any player the maps
 * gate allows when the map is shared with testers; the same bundle shape as the admin one, with
 * `edits` always empty and ignored here even if sent: a player's map never changes a shipped
 * street). Phase A+ (scratchpad maps-art-share): `art` carries the map's own art (its owner's
 * uploads, gz_u<id>_<name> => {sha256}); those names join the renderer's set and their URLs go to
 * the players' art route (js/builder/player-art.js playerArtUrl), which serves only art the map
 * names, only to someone allowed to play it. Nothing else in `art` is drawn. It is solo only, always a
 * practice copy with a fresh store each time (practice-mode.js), its travel sealed to its own
 * streets (js/community-map.js, features/community-map-feature.js), and its banner reads
 * "Your map: <title> (rev N)" with a link back to the map maker (/maps/make/?draft=<id>); another
 * tester's shared map reads "<title> by <author>" with a link back to the map maker's list.
 *
 * A map with versions (js/map-versions.js, Austin 2026-12-22) opens its main one; &v=<name> opens that one and
 * &v=draft its maker's own draft. The name stays in the address, so a reload stays on the version; the
 * banner names it and switches to another, which is a new page and so a fresh practice copy.
 *
 * Every draft and map plays with one fixed jump (js/builder/play-jump.js, the classic 142 px plain
 * jump the validator checks ledges with), whoever plays (Austin 2026-11-29). A visit as the online
 * character (&as=online, js/map-visit.js) has the banner say "You're visiting as <name>. Nothing here
 * is saved to your character." instead (above the pack row at phone widths). The way back is the
 * street whose entrance they came in by (js/map-gates.js), else the /maps/ page the player came from when there was one (the list's Play as buttons), else the map
 * maker as above.
 *
 * Votes (lane mapvote): loading a shared map's bundle as a signed-in player records the play on the
 * site, and the bundle's draft.vote says whether they may vote; the banner then offers "Vote for
 * this map" (js/map-vote.js), reading "You voted" once pressed. A guest, or the map's owner, gets
 * no button. Pressing it is the only write a map play makes.
 */
import { registerDraftStreets, loadStreetData, resolveIndexTsid, STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { streetWithEdits, editsOn } from './zone.js?v=e7261e97';
import { getStreetEcologyCatalog, setStreetEcologyCatalog } from '../street-ecology.js?v=70b96171';
import { createBuilderApi } from './api.js?v=86da755c';
import { installNewArt } from './new-art.js?v=3e6eb835';
import { loadDecoManifest } from '../street-render.js?v=921c27c3';
import * as textureUrls from '../textures.js?v=11bd5173';
import { foldForPhone } from '../map-banner-phone.js?v=4ca4efb6';
import { setCommunityMap, setMapGuide, setMapStory, setPlayRegion } from '../community-map.js?v=d452f4a4';
import { playRegion } from '../map-region.js?v=9f0bd2c5';
import { addVisitRoads } from '../street-graph.js?v=f8e1e050';
import { fieldGuide } from '../map-creatures.js?v=ac21a92d';
import { REAL_KEYS, mapPlan, withShrine } from '../map-real.js?v=e1c1561a';
import { isPlayerArtName, playerArtUrl } from './player-art.js?v=51affbe7';
import { setPlayJump } from './play-jump.js?v=a55134ee';
import { cameFromMaps, mapVisit, VISIT_COPY } from '../map-visit.js?v=258d6ccd';
import { setMapWardrobe } from '../map-wardrobe.js?v=f218a22f';
import { gateWayBack, markGateReturn, wayOutsFrom } from '../map-gates.js?v=062d4ccd';
import { voteButton, voteOffer } from '../map-vote.js?v=5969c0ea';
import { VERSION_COPY, versionParam, versionSwitch, versionsFrom } from '../map-versions.js?v=f079bbb6';

export const DRAFT_REFUSED = 'That draft is not available.';
export const MAP_REFUSED = 'That map is not available.';

/** PURE: the play-test a page address asks for, or null. */
export function draftParams(search) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  if (!p.has('draft')) return null;
  const draft = p.get('draft') || '';
  return { draft: /^[a-z][a-z0-9-]{2,47}$/.test(draft) ? draft : '', street: p.get('street') || '' };
}

/** PURE: a player's map play-test an address asks for (?mapdraft=), or null. A ?draft= wins. */
export function mapDraftParams(search) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  if (p.has('draft') || !p.has('mapdraft')) return null;
  const draft = p.get('mapdraft') || '';
  const v = versionParam(p);
  return { kind: 'map', draft: /^[a-z][a-z0-9-]{2,47}$/.test(draft) ? draft : '', street: p.get('street') || '', ...(v ? { v } : {}) };
}

/** PURE: the map maker's address for a player's draft (the banner's way back). */
export function mapMakerUrl(draft) {
  return `/maps/make/?draft=${encodeURIComponent(draft)}`;
}

/** A player's play route only (groddle/v1/maps/drafts/<id>/play[?v=]), with the session's REST nonce. */
export function createMapPlayApi(opts) {
  const api = createBuilderApi(opts);
  return { play: (id, v = '') => api.call(`maps/drafts/${encodeURIComponent(id)}/play${v ? `?v=${encodeURIComponent(v)}` : ''}`) };
}

/** The community creations list (the default way back from a shared map). */
export const CREATIONS_LIST = '/creations/';
/** The map maker's own page (still used when returning to a player's own draft or when launched from /maps/make/). */
export const MAPS_MAKER = '/maps/make/';

/**
 * PURE: the banner's words for a player's map: their own, or another tester's shared one. A visit
 * says only that it is one (the street's nameplate names the map), short enough for a phone. Your own
 * map's kept version is named by the banner's switch, the draft by its rev.
 */
export function mapBannerWords({ title, rev, author = '', visitAs = '', version = null }) {
  if (visitAs) return VISIT_COPY.banner(visitAs);
  if (!author && version) return `Your map: ${title}`;
  return author ? `${title} by ${author}` : `Your map: ${title} (rev ${rev})`;
}

/**
 * PURE: a shared map's author name when the bundle is another player's (the play route's
 * draft.mine false, with draft.author {id, name}), else '' (the caller's own map).
 */
export function sharedAuthor(draft) {
  const name = String(draft?.author?.name || '').trim();
  return name && draft.mine === false ? name : '';
}

/**
 * A player's map's own art for this play-test (phase A+): each gz_u<id>_<name> with a kept file
 * joins the renderer's set and its URL goes to the players' art route for this map. Resolves the
 * names added; anything else in `art` is left out.
 */
export async function useMapArt(art, draft, { textures = textureUrls, manifest = loadDecoManifest } = {}) {
  const rows = {};
  for (const [name, row] of Object.entries(art && typeof art === 'object' ? art : {})) {
    if (!isPlayerArtName(name) || !/^[0-9a-f]{64}$/.test(String(row?.sha256 || ''))) continue;
    // The bundle names each piece's address (/maps-art/<id>/<sha256>); only that route is used.
    const url = typeof row.url === 'string' && /^\/maps-art\/[a-z0-9-]+\/[0-9a-f]{64}$/.test(row.url) ? row.url : playerArtUrl(row.sha256, draft);
    if (url) rows[name] = url;
  }
  const names = Object.keys(rows);
  if (!names.length) return [];
  const file = /(?:^|\/)assets\/decos\/groddle\/(gz_u[0-9]+_[a-z0-9_]+?)(?:@[\d.]+x)?\.(?:png|webp)(?:[?#].*)?$/;
  if (typeof textures?.addUrlRoute === 'function') {
    textures.addUrlRoute('map-player-art', (url) => {
      const m = file.exec(String(url || ''));
      return m && rows[m[1]] ? rows[m[1]] : null;
    }, { raw: true });
  }
  const set = await manifest();
  for (const name of names) set.add(name);
  return names;
}

/** PURE: the builder's address for a draft street (the banner's way back). */
export function builderUrl(draft, street = '') {
  return `/console/builder/#draft=${encodeURIComponent(draft)}${street ? `&street=${encodeURIComponent(street)}` : ''}`;
}

/** PURE: the banner's words. */
export function bannerWords({ label, rev }) {
  return `Draft: ${label} (rev ${rev})`;
}

/**
 * Load a draft for a play-test. Resolves { id, rev, tsid, key, label } or { refused } (never throws).
 * @param {URLSearchParams|string} search
 * @param {{ mode?: string, api?: object }} [opts]
 */
export async function startDraftPlay(search, { mode = 'solo', api = null } = {}) {
  const want = draftParams(search) || mapDraftParams(search);
  if (!want) return null;
  const map = want.kind === 'map';
  const refused = map ? MAP_REFUSED : DRAFT_REFUSED;
  if (mode === 'multiplayer' || !want.draft) return { refused };
  let bundle;
  // A version that is not there stops the start with a card (game.js, versionGone): never another in its place.
  const gone = { refused: VERSION_COPY.gone, gone: true };
  if (want.v === 'bad') return gone;
  try {
    bundle = await (api || (map ? createMapPlayApi() : createBuilderApi())).play(want.draft, ...(want.v ? [want.v] : []));
  } catch (err) {
    return map && err?.code === 'maps_version_not_found' ? gone : { refused };
  }
  const keys = bundle?.keys || {};
  const streets = bundle?.streets || {};
  const tsids = registerDraftStreets(bundle?.index || {}, streets);
  if (!tsids.length) return { refused };
  // One fixed jump on every draft and map (js/builder/play-jump.js).
  setPlayJump(true);
  // A player's map changes no shipped street, and draws only its own art beside the library.
  if (!map) {
    await applyZoneEdits(bundle?.edits);
    await useDraftArt(bundle?.art);
  } else {
    await useMapArt(bundle?.art, want.draft);
  }
  const eco = getStreetEcologyCatalog();
  // A street's shrine is the game's own, stood by its planner (js/map-real.js).
  const shrines = Object.fromEntries(tsids.map((t) => [t, withShrine(streets[t], bundle.ecology?.[t] || null)]).filter(([t, row]) => row && streets[t]?.shrine));
  setStreetEcologyCatalog({ ...eco, streets: { ...(eco?.streets || {}), ...(bundle.ecology || {}), ...shrines } });
  const key = want.street && keys[want.street] ? want.street : Object.keys(keys)[0];
  const tsid = keys[key] || tsids[0];
  const versions = map ? versionsFrom(bundle.draft) : [];
  const version = versions.some((v) => v.n === bundle.draft?.version) ? bundle.draft.version : null;
  const info = { id: want.draft, ...(versions.length ? { version, versions } : {}), rev: bundle.draft?.rev ?? 0, tsid, key, label: streets[tsid]?.label || tsid, title: bundle.draft?.title || want.draft };
  // Where its maker has players start on this street (editor.spawn, screen space); an address with its own spot wins.
  const at = bundle?.spawns?.[tsid];
  if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) info.spawn = { x: at.x, y: at.y };
  // Everyone with a name on its streets, for the banner's field guide (js/map-field-guide.js).
  setMapGuide({ title: info.title, groups: fieldGuide(tsids.map((t) => ({ ...streets[t], tsid: t }))) });
  // The clothes it lends (js/map-wardrobe.js), put on by its creatures' verbs.
  setMapWardrobe(bundle?.wardrobe, { map: want.draft.replace(/[^a-z0-9]/g, '') });
  // Its own items, badges, recipes and quests (js/map-real.js), which the game's own systems take up
  // (features/map-real-feature.js) and js/map-memory.js remembers.
  setMapStory({ id: want.draft, version, plan: mapPlan({ ...Object.fromEntries(REAL_KEYS.map((k) => [k, bundle?.[k]])), title: info.title, streets: tsids.map((t) => ({ ...streets[t], tsid: t })) }) });
  // Its own region in the Map window: roads and routes (js/map-region.js). A draft that adds
  // streets to one of Tiny Speck's hubs keeps that hub's map.
  if (map || bundle?.hub?.isNew) {
    const pictureUrl = (name) => {
      const row = bundle?.art?.[name];
      if (!/^[0-9a-f]{64}$/.test(String(row?.sha256 || ''))) return '';
      return map ? playerArtUrl(row.sha256, want.draft) : `/builder-art/${row.sha256}`;
    };
    const region = setPlayRegion(playRegion({ hub: bundle?.hub, title: info.title, streets: tsids.map((t) => ({ ...streets[t], tsid: t })), pictureUrl }));
    if (region) addVisitRoads(region.roads);
  }
  if (!map) return info;
  // Another player's shared map: its author, and the way back is the page they came from or /creations/.
  const author = sharedAuthor(bundle.draft);
  const from = cameFromMaps(globalThis.document?.referrer, globalThis.location?.origin);
  // In by an entrance on a street of Ur (js/map-gates.js): the way back is that street.
  const door = gateWayBack(search);
  const street = door ? STREET_INDEX.streets?.[resolveIndexTsid(door.tsid)] : null;
  const gate = street ? { ...door, label: String(street.label || ''), hubId: String(street.hubId || '') } : null;
  const back = gate?.href || from || (author ? CREATIONS_LIST : mapMakerUrl(info.id));
  setCommunityMap({ kind: 'mapdraft', id: info.id, rev: info.rev, ...(version ? { version } : {}), title: info.title, tsids, back, wayOuts: wayOutsFrom(bundle), ...(gate ? { gate } : {}) });
  const visit = mapVisit();
  // The site recorded this play when the bundle loaded; the banner offers the vote it allows (js/map-vote.js).
  const vote = voteOffer(bundle.draft?.vote);
  return { ...info, kind: 'map', ...(gate ? { back: gate.href, backTo: gate.label } : from ? { back: from } : {}), ...(author ? { author } : {}), ...(visit ? { visitAs: visit.name } : {}), ...(vote ? { vote } : {}) };
}

/**
 * The zone's new art for this play-test: each gz_ name with a stored file joins the renderer's set
 * (loadDecoManifest's Set, so buildStreetView draws it) and its URL goes to /builder-art/<sha256>.
 * Resolves the names added.
 */
export async function useDraftArt(art, { textures = textureUrls, manifest = loadDecoManifest } = {}) {
  const rows = {};
  for (const [name, row] of Object.entries(art && typeof art === 'object' ? art : {})) {
    if (/^gz_[a-z0-9_]+$/.test(name) && /^[0-9a-f]{64}$/.test(String(row?.sha256 || ''))) rows[name] = { origin: 'new', sha256: row.sha256 };
  }
  const names = Object.keys(rows);
  if (!names.length) return [];
  installNewArt(textures, () => rows);
  const set = await manifest();
  for (const name of names) set.add(name);
  return names;
}

/**
 * The zone's edits on shipped streets (a way in from Hechey Track, say): each street they name is
 * loaded as the game loads it, the edits put on a copy, and the copy registered for this play-test
 * only. A street that will not load keeps its shipped self. Resolves the tsids it changed.
 */
export async function applyZoneEdits(edits, { load = loadStreetData, register = registerDraftStreets } = {}) {
  const done = [];
  const tsids = [...new Set((Array.isArray(edits) ? edits : []).map((e) => resolveIndexTsid(e?.tsid)).filter(Boolean))];
  for (const tsid of tsids) {
    try {
      const shipped = await load(tsid);
      if (!editsOn(edits, tsid).length) continue;
      const row = { ...(STREET_INDEX.streets[tsid] || {}) };
      done.push(...register({ [tsid]: row }, { [tsid]: streetWithEdits({ ...shipped, tsid }, edits) }));
    } catch { /* that street stays as shipped */ }
  }
  return done;
}

/** The banner (or the refusal), a small status line over the game. */
export function showDraftBanner(doc, info, { voteApi = null } = {}) {
  if (!doc?.body || !info) return null;
  doc.getElementById('draft-banner')?.remove();
  const note = doc.createElement('div');
  note.id = 'draft-banner';
  note.setAttribute('role', 'status');
  note.style.cssText = [
    // Bottom left: clear of the street nameplate, the moment card and the pack row.
    'position:fixed', 'left:12px', 'bottom:12px', 'z-index:9999',
    'display:flex', 'gap:10px', 'align-items:center', 'padding:4px 12px', 'border-radius:999px',
    'font:600 12px/1.4 Nunito,"Trebuchet MS",system-ui,sans-serif', 'background:rgba(48,70,44,0.88)', 'color:#fbfaf2',
    // A visit's words are longer, and a vote button adds to the line: they wrap inside the window (phone width included).
    info.visitAs || info.vote || info.versions?.length > 1 ? 'white-space:normal;flex-wrap:wrap;row-gap:4px;max-width:calc(100vw - 24px);box-sizing:border-box;border-radius:14px' : 'white-space:nowrap',
  ].join(';');
  const words = doc.createElement('span');
  const map = info.kind === 'map';
  words.textContent = info.refused ? info.refused : map ? mapBannerWords(info) : bannerWords(info);
  note.append(words);
  if (!info.refused) {
    // Which version this is, and the others (js/map-versions.js).
    const other = map ? versionSwitch(doc, { version: info.version, versions: info.versions }) : null;
    if (other) note.append(other);
    if (map) {
      const dot = doc.createElement('span');
      dot.textContent = '·';
      dot.setAttribute('aria-hidden', 'true');
      note.append(dot);
    }
    const back = doc.createElement('a');
    back.href = map ? (info.back || (info.author ? CREATIONS_LIST : mapMakerUrl(info.id))) : builderUrl(info.id, info.key);
    back.textContent = map ? (
      info.backTo ? `Back to ${info.backTo}`
        : /^\/creations(?:\/|$|\?)/.test(back.href) ? 'Back to creations'
        : /^\/maps\/make(?:\/|$|\?)/.test(back.href) ? (info.author ? 'Back to shared maps' : 'Back to the map maker')
        : /^\/maps\//.test(back.href) ? 'Back to community maps'
        : info.author ? 'Back to creations'
        : 'Back to the map maker'
    ) : 'Back to the builder';
    back.style.cssText = 'color:#ffe7a0;text-decoration:underline';
    if (map && info.backTo) back.addEventListener('click', () => markGateReturn());
    note.append(back);
    // "Vote for this map" once played (never a guest's: the site decides).
    const vote = map && info.vote ? voteButton(doc, { id: info.id, offer: info.vote, api: voteApi, version: info.versions?.find((x) => x.n === info.version)?.name || '' }) : null;
    if (vote) note.append(vote);
  }
  doc.body.append(note);
  // The banner sits just above the pack row whenever it would reach under the row's slots (at phone
  // widths the row spans the bottom; on a laptop a long banner, a vote button say, reaches it too).
  const win = doc.defaultView;
  // On a phone the stick and the Jump and Act buttons (js/touch-controls.js) sit over the pack row: the
  // banner clears them too, so a thumb on Jump never lands on the banner.
  const clearPack = () => {
    if (note.dataset?.phone) return; // a phone's row stands under the street's name (js/map-banner-phone.js)
    const pack = doc.getElementById('pack-row') || doc.getElementById('pack-bar');
    const r = pack?.getBoundingClientRect?.();
    note.style.bottom = '12px';
    const b = note.getBoundingClientRect?.();
    const narrow = (win?.innerWidth || 0) < 700;
    const under = r && b && r.width > 0 && b.right > r.left && b.left < r.right;
    let top = r && r.height > 0 && (narrow || under) ? r.top : Infinity;
    for (const c of doc.querySelectorAll?.('#touch-controls [data-touch-stick], #touch-controls [data-touch-act], #touch-controls [data-touch-jump]') || []) {
      const t = c.getBoundingClientRect?.();
      if (t && t.width > 0 && t.height > 0 && b && t.right > b.left && t.left < b.right) top = Math.min(top, t.top);
    }
    note.style.bottom = Number.isFinite(top) ? `${Math.max(12, Math.round(win.innerHeight - top + 8))}px` : '12px';
  };
  if (map && !info.refused) foldForPhone(doc, note);
  clearPack();
  win?.addEventListener?.('resize', clearPack);
  win?.setTimeout?.(clearPack, 1500);
  // A visit's banner says what the practice badge would (js/practice-mode.js): one note, not two.
  if (info.visitAs) doc.getElementById('practice-badge')?.remove();
  if (info.refused) setTimeout(() => note.remove(), 8000);
  return note;
}
