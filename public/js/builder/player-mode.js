/**
 * COMMUNITY MAPS, phase A (research/coverage/community-maps-plan-2026-11-29.md 2.2-2.4): the level
 * builder in player mode, at /maps/make/ (site src/MapsPages.php). One flag through the editor
 * (js/builder/editor.js); the rules live here so the admin builder at /console/builder/ stays as it is.
 *
 * What player mode leaves out, and where the site refuses it again (BuilderOps' player allowlist):
 * - new art from outside the map (gz_, the admin intake form): a map uses library art
 *   (deco-catalog.json, tinyspeck-cc0 rows) and, since phase A+, art its owner uploaded into it
 *   (origin `player`, gz_u<id>_<name>, js/builder/player-art.js and editor-player-art.js);
 * - ways in from shipped streets (edit.add, edit.remove) and the hub (hub.set): a player map keeps the
 *   reserved hub 899, named after the map. Its region map (hubmap.set) draws its own streets only;
 * - roads out of the map: signpost arms (and doors) lead only to the map's own streets;
 * - a copy of a shipped street made here: "Start from a street" asks the site (POST maps/drafts
 *   {title, fork}), which copies it (MapFork) with the larger deco limit a fork keeps;
 * - street keys (the CLI's names), made from the street's name instead;
 * - the 2 s autosave and the 5 s poll: one writer, so it saves 10 s after the last change, or at
 *   once on Save or Play, and never polls.
 *
 * Play-testing opens /play/?mapdraft=<id>&street=<key>[&streetx=&streety=] (js/builder/draft-play.js).
 */
import { streetRows } from './api.js?v=d3f93eb4';
import { REAL_KINDS } from '../map-real.js?v=468151fc';
import { creatureSprites } from '../map-routines.js?v=6804c889';
import { hasBadWord } from '../word-filter.js?v=bbb92ee0';
import { PLAYER_ART_ORIGIN, isPlayerArtName } from './player-art.js?v=51affbe7';

/** The hub every player map sits in (plan 2.2; the schema's hubId is 1 to 4 digits). */
export const PLAYER_HUB_ID = '899';
/** A player map saves this long after the last change (plan 2.3). */
export const PLAYER_IDLE_MS = 10000;
/** Ops a player map never sends (the site refuses them too). */
export const PLAYER_REFUSED_OPS = Object.freeze(['edit.add', 'edit.remove', 'hub.set']);
/** The players' editor page. */
export const MAPS_MAKE_PATH = '/maps/make/';
/** A map's title: 1 to 48 characters (site PlayerMaps::TITLE_MAX). */
export const TITLE_MAX = 48;
/** Library art's origin (zone.js libraryAsset). */
const LIBRARY_ORIGIN = 'tinyspeck-cc0';

const WORDS = Object.freeze({
  'edit.add': 'Community maps stay on their own: they cannot add a way in on Tiny Speck\'s streets.',
  'edit.remove': 'Community maps stay on their own: they cannot add a way in on Tiny Speck\'s streets.',
  'hub.set': 'A community map keeps its own hub.',
  'hubmap.set': 'A map\'s region map draws only the map\'s own streets, with no ways out.',
  art: 'A community map uses art from the deco library and art uploaded into this map.',
  out: 'That road leads out of the map. Signposts in a community map lead only to the map\'s own streets.',
  title: `Give the map a title of up to ${TITLE_MAX} characters, with no rude words.`,
});

/** New art's sprites and asset names (the builder's gz_ prefix, site PlayerMaps::newArt). */
const isNewArt = (name) => typeof name === 'string' && name.startsWith('gz_');

/** The map's own art: names of origin player in the zone, and any a batch sets first. */
function ownArt(zone, ops) {
  const out = new Set(Object.entries(zone?.assets || {}).filter(([n, a]) => a?.origin === PLAYER_ART_ORIGIN && isPlayerArtName(n)).map(([n]) => n));
  for (const op of ops) if (op?.op === 'asset.set' && op.asset?.origin === PLAYER_ART_ORIGIN && isPlayerArtName(op.name)) out.add(op.name);
  return out;
}

/** PURE: why a map title is refused, or '' (site PlayerMaps::titleRefused: no "glitch", no em dash, the word filter). */
export function titleRefusal(title) {
  const t = String(title ?? '').trim();
  if (!t || t.length > TITLE_MAX || /glitch/i.test(t) || t.includes('\u2014') || hasBadWord(t)) return WORDS.title;
  return '';
}

/** Whether the editor runs for a player: the shell says so, or it is the /maps/make/ page. */
export function isPlayerMode(root, loc) {
  if (root?.dataset?.builderMode === 'player') return true;
  return /^\/maps\/make(\/|$)/.test(String(loc?.pathname || ''));
}

/** PURE: the draft named by /maps/make/?draft=<id>, or ''. */
export function draftFromQuery(search) {
  const id = new URLSearchParams(String(search || '')).get('draft') || '';
  return /^[a-z][a-z0-9-]{2,47}$/.test(id) ? id : '';
}

/** The tsids a connect or door may lead to: the map's streets, and any a batch adds first. */
function ownTsids(zone, ops) {
  const out = new Set((zone?.streets || []).map((r) => r?.street?.tsid).filter(Boolean));
  for (const op of ops) if (op?.op === 'street.add' && op.draftStreet?.street?.tsid) out.add(op.draftStreet.street.tsid);
  return out;
}

/** Every place a street leads: its signposts' arms and its doors. */
function streetTargets(street) {
  const out = [];
  for (const post of street?.signposts || []) for (const c of post?.connects || []) if (c?.tsid) out.push(c.tsid);
  for (const door of street?.doors || []) if (door?.connect?.tsid) out.push(door.connect.tsid);
  return out;
}

/**
 * PURE: why player mode refuses this group of ops, or '' when it may go. Checks what the site's
 * allowlist checks: no ways in, hub or hub map, library art or the map's own uploaded art only
 * (the site also checks the upload is this owner's, in this draft), and no road out of the map.
 */
export function playerRefusal(ops, zone) {
  const list = Array.isArray(ops) ? ops : [];
  const own = ownTsids(zone, list);
  const out = (tsid) => tsid && !own.has(tsid);
  const art = ownArt(zone, list);
  const foreign = (sprite) => isNewArt(sprite) && !art.has(sprite);
  for (const op of list) {
    const kind = op?.op;
    if (PLAYER_REFUSED_OPS.includes(kind)) return WORDS[kind];
    if (kind === 'hubmap.set' && op.map) {
      if (op.map.hubs?.length || (op.map.streets || []).some((x) => out(x?.tsid))) return WORDS['hubmap.set'];
      if (op.map.bg && !art.has(op.map.bg)) return WORDS.art;
    }
    if (kind === 'asset.set') {
      const mine = op.asset?.origin === PLAYER_ART_ORIGIN && isPlayerArtName(op.name);
      const library = !isNewArt(op.name) && (op.asset == null || op.asset.origin === LIBRARY_ORIGIN);
      if (!mine && !library && !(op.asset == null && art.has(op.name))) return WORDS.art;
    }
    if (kind === 'deco.add' && foreign(op.deco?.sprite)) return WORDS.art;
    if (kind === 'deco.set' && foreign(op.set?.sprite)) return WORDS.art;
    if (kind === 'creature.add' && creatureSprites(op.creature).some(foreign)) return WORDS.art;
    if (kind === 'creature.set' && creatureSprites(op.set).some(foreign)) return WORDS.art;
    if (kind === 'emitter.add' && op.emitter?.sprite && foreign(op.emitter.sprite)) return WORDS.art;
    if (kind === 'emitter.set' && op.set?.sprite && foreign(op.set.sprite)) return WORDS.art;
    if (kind === 'gadget.add' && op.gadget?.sprite && foreign(op.gadget.sprite)) return WORDS.art;
    if (kind === 'gadget.set' && op.set?.sprite && foreign(op.set.sprite)) return WORDS.art;
    if (kind === 'zone.set' && op.set && 'title' in op.set && titleRefusal(op.set.title)) return WORDS.title;
    if (kind === 'wardrobe.set' && op.outfit && titleRefusal(op.outfit.name)) return WORDS.title;
    if (kind === 'journal.set' && op.journal && titleRefusal(op.journal.name)) return WORDS.title;
    const own1 = /^(\w+)\.set$/.exec(String(kind))?.[1];
    if (own1 && REAL_KINDS[own1] && (foreign(op[own1]?.pic?.sprite))) return WORDS.art;
    if (kind === 'street.set' && op.set && 'hubId' in op.set && String(op.set.hubId) !== PLAYER_HUB_ID) return WORDS['hub.set'];
    if (kind === 'street.add' && op.draftStreet?.street && String(op.draftStreet.street.hubId) !== PLAYER_HUB_ID) return WORDS['hub.set'];
    if (kind === 'street.add' && (op.draftStreet?.street?.layers || []).some((l) => (l?.decos || []).some((d) => foreign(d?.sprite)))) return WORDS.art;
    if (kind === 'street.add' && [...(op.draftStreet?.street?.creatures || []).flatMap(creatureSprites), ...[...(op.draftStreet?.street?.gadgets || []), ...(op.draftStreet?.street?.emitters || [])].map((g) => g?.sprite).filter(Boolean)].some(foreign)) return WORDS.art;
    if (kind === 'connect.add' && out(op.connect?.tsid)) return WORDS.out;
    if (kind === 'connect.set' && out(op.set?.tsid)) return WORDS.out;
    if (kind === 'signpost.add' && (op.signpost?.connects || []).some((c) => out(c?.tsid))) return WORDS.out;
    if (kind === 'signpost.set' && (op.set?.connects || []).some((c) => out(c?.tsid))) return WORDS.out;
    if (kind === 'street.add' && streetTargets(op.draftStreet?.street).some(out)) return WORDS.out;
    if (kind === 'street.set' && (streetTargets(op.set).some(out))) return WORDS.out;
  }
  return '';
}

/** PURE: a map's hub follows its title, as the site keeps it (PlayerMaps renames the hub on zone.set). */
export function mirrorHubName(zone) {
  if (zone?.hub && typeof zone.title === 'string' && zone.title && zone.hub.name !== zone.title) zone.hub.name = zone.title;
  return zone;
}

/**
 * PURE: the play-test address (plan 2.6): the map's draft in a practice copy, solo only, with a fresh
 * character, or as the player's online character with as: 'online' (a visit: nothing saves back,
 * js/map-visit.js). kept: the map has versions, so its own address plays the main one and the
 * maker's play-test asks for the draft (v=draft, its owner's only).
 */
export function mapPlayUrl({ draft, street, x, y, as = '', kept = false }) {
  const q = new URLSearchParams({ mapdraft: draft, street });
  if (Number.isFinite(x) && Number.isFinite(y)) {
    q.set('streetx', String(Math.round(x)));
    q.set('streety', String(Math.round(y)));
  }
  if (as === 'online') q.set('as', 'online');
  if (kept) q.set('v', 'draft');
  return `/play/?${q}`;
}

/** PURE: the quota bar's words ("2 of 5 maps"), from maps/me; '' when the site did not say. */
export function quotaWords(me) {
  const max = Number(me?.maxDrafts);
  if (!Number.isInteger(max) || max <= 0) return '';
  return `${draftCount(me)} of ${max} maps`;
}

/** maps/me's drafts: the list of the player's maps (or a count). */
export function draftCount(me) {
  const d = me?.drafts;
  return Array.isArray(d) ? d.length : Math.max(0, Number(d) | 0);
}

/** PURE: what the page says when maps/me answers allowed false (its reason), or a refusal's status. */
export function notAllowedWords(me) {
  const reason = me?.reason || (me?.error?.status === 401 ? 'signed_out' : me?.error?.status === 404 ? 'disabled' : '');
  if (reason === 'signed_out') return 'Sign in to make your own maps.';
  if (reason === 'not_player') return 'Make a character in the game first, then come back to make maps.';
  if (reason === 'disabled') return 'The map maker is not open yet.';
  // The site's PlayerMaps::NOT_ALLOWED words (maptesters: scored players are in).
  return "I've opened the map maker to everyone whose reports have helped the game. Send me a report from the game, and once it leads to a change, you're in.";
}

/** PURE: whether the player already has as many maps as they may (archive one to make another). */
export function quotaFull(me) {
  const max = Number(me?.maxDrafts);
  return Number.isInteger(max) && max > 0 && draftCount(me) >= max;
}

/** PURE: "Start from a street": the shipped streets from assets/streets/index.json, by name. */
export const shippedStreetRows = streetRows;

/**
 * The player-mode autosave: flush() 10 s after the last change (touch), at once on Save or Play
 * (now), never while a drag is in hand (hold). No polling: a player is the map's one writer.
 * clock: { setTimeout, clearTimeout } (tests pass a fake one).
 */
export function createIdleSaver({ flush, ms = PLAYER_IDLE_MS, clock = globalThis }) {
  let timer = 0;
  let held = false;
  let waiting = false;
  const cancel = () => { if (timer) clock.clearTimeout(timer); timer = 0; };
  const arm = () => {
    cancel();
    timer = clock.setTimeout(() => {
      timer = 0;
      if (held) return;
      waiting = false;
      flush();
    }, ms);
  };
  return {
    /** A change: wait ms from now. */
    touch() { waiting = true; arm(); },
    /** Save or Play: send now. */
    now() { cancel(); waiting = false; return flush(); },
    /** A drag starts (true) or ends (false): a save waiting for it waits ms again from the end. */
    hold(on) {
      held = Boolean(on);
      if (held) cancel();
      else if (waiting) arm();
    },
    get waiting() { return waiting; },
    stop() { cancel(); waiting = false; },
  };
}

/**
 * PURE: what the validator's worker needs to check a player's map as a community map
 * (js/builder/validate.js profile 'community'): the profile, the draft's basedOn (its forked street
 * keeps the shipped street's decos), the street names on the player's other maps, lower case
 * (TXT-002), and the map's owner (its own art's gz_u<owner>_ names). drafts: the maps/drafts list
 * rows ({ id, owner, basedOn, streets: [{ label }] }).
 */
export function communityValidation({ drafts, id }) {
  const rows = Array.isArray(drafts) ? drafts : [];
  const own = rows.find((d) => d?.id === id);
  const ownLabels = rows.filter((d) => d?.id !== id).flatMap((d) => (Array.isArray(d?.streets) ? d.streets : []))
    .map((st) => String(st?.label || '').trim().toLowerCase()).filter(Boolean);
  // The map's owner (its own art is gz_u<owner>_...): the row's owner, else the id the server made (m<user id>-<hex>).
  const owner = Number(own?.owner) || Number(/^m(\d+)-/.exec(String(id || ''))?.[1]) || 0;
  const artUsage = own?.art && typeof own.art === 'object' ? { pieces: Number(own.art.pieces) || 0, bytes: Number(own.art.bytes) || 0 } : null;
  return { profile: 'community', ...(own?.basedOn ? { basedOn: own.basedOn } : {}), ownLabels, ...(owner ? { owner } : {}), ...(artUsage ? { artUsage } : {}) };
}
