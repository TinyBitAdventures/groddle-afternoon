/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share; Austin 2026-11-29, "the map builder needs to be
 * able to handle native uploads for native sharing capabilities"): a player's own art in their map.
 * This replaces phase A's "library art only". Pure rules shared by the editor (js/builder/editor.js,
 * js/builder/editor-player-art.js), the validator's community profile (validate.js) and the
 * play-test (draft-play.js); the site (groddle-afternoon-site src/PlayerMaps.php) holds the same rules.
 *
 * - Every upload runs through the admin builder's intake (site BuilderIntake: size, side, alpha,
 *   edges, float, kept as WebP); a refusal answers its report, which the upload panel shows.
 * - Licence: CC0 1.0 only. The form has a required tick (CC0_TICK); the row is licence CC0-1.0,
 *   origin `player`, author the player's display name; the tool and prompt are optional (AI tools
 *   are allowed and named).
 * - Names: asset names are global on the site, so a player's art is stored as gz_u<user id>_<name>;
 *   the editor shows <name> (shownArtName).
 * - Limits: PLAYER_LIMITS.artPieces a map and PLAYER_LIMITS.artMB of kept bytes a map (limits.js);
 *   a piece is held to the intake's own MAX_BYTES and MAX_SIDE.
 * - Only art uploaded into this draft by its owner may be named by asset.set or a deco's sprite.
 */
import { PLAYER_LIMITS } from './limits.js?v=f8eb9de1';

/** The origin of a player's own art in a zone's assets{} (the site's BuilderAssets origin `player`). */
export const PLAYER_ART_ORIGIN = 'player';
/** The only licence a player's art carries. */
export const PLAYER_ART_LICENCE = 'CC0-1.0';
/** The upload form's required tick, word for word (the site records it with the piece). */
export const CC0_TICK = 'I made this art, or it is already CC0, and I dedicate it to the public domain (CC0).';
/**
 * The intake's own limits a piece (site BuilderIntake::MAX_BYTES, MAX_SIDE, MIN_SIDE, NAME_MAX), and
 * the players' upload route's body cap (PlayerMaps::MAX_ART_BODY, 7,000,000 bytes: the live PHP takes
 * 8 MB a request), which a file as base64 must fit under: about 5 MB of file.
 */
export const INTAKE = Object.freeze({ maxBytes: 8_388_608, maxSide: 4096, minSide: 8, nameMax: 96, maxBody: 7_000_000 });
/** Room in an upload's body for everything but the file (name, tick, tool, prompt). */
const BODY_ROOM = 8_000;

/** PURE: the most a file may weigh for its upload's body to stay under the route's cap. */
export function maxUploadBytes() {
  return Math.min(INTAKE.maxBytes, Math.floor((INTAKE.maxBody - BODY_ROOM) / 4) * 3);
}
const FULL = /^gz_u(\d{1,12})_([a-z0-9]+(?:_[a-z0-9]+)*)$/;
const PART = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const SHA = /^[0-9a-f]{64}$/;

/** PURE: is this a player's stored art name (gz_u<id>_<words>, at most 96 characters)? */
export function isPlayerArtName(name) {
  return typeof name === 'string' && name.length <= INTAKE.nameMax && FULL.test(name);
}

/** PURE: the user id a player art name belongs to, or 0. */
export function artOwner(name) {
  const m = FULL.exec(String(name || ''));
  return m ? Number(m[1]) : 0;
}

/** PURE: the name the editor shows for a piece (gz_u12_mossy_stone is "mossy_stone"); other names as they are. */
export function shownArtName(name) {
  const m = FULL.exec(String(name || ''));
  return m ? m[2] : String(name || '');
}

/** PURE: the stored name for a player's piece. */
export function playerArtName(userId, part) {
  return `gz_u${Number(userId) | 0}_${part}`;
}

/** PURE: the longest name part a player may give (the stored name stays within 96 characters). */
export function partMax(userId) {
  return INTAKE.nameMax - `gz_u${Number(userId) | 0}_`.length;
}

/**
 * PURE: a name part from what the player typed or the file's name: lower case words joined by _
 * ("Mossy Stone 2.png" is "mossy_stone_2"); a leading gz_ or gz_u<id>_ is dropped.
 */
export function partName(raw, max = INTAKE.nameMax - 8) {
  const base = String(raw || '').replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase()
    .replace(/^gz_(u\d+_)?(ai_)?/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return base.slice(0, Math.max(1, max)).replace(/_+$/, '');
}

/** PURE: why a name part is refused, or ''. */
export function partRefusal(part, userId = 0) {
  if (!PART.test(String(part || ''))) return 'Name the art with letters and numbers (spaces become _), like mossy_stone.';
  if (userId && String(part).length > partMax(userId)) return `Keep the name to ${partMax(userId)} characters.`;
  return '';
}

/** PURE: is an assets{} row a player's own stored piece (origin player, a gz_u name, a kept file)? */
export function isPlayerArt(name, row) {
  return isPlayerArtName(name) && row?.origin === PLAYER_ART_ORIGIN && SHA.test(String(row?.sha256 || ''));
}

/**
 * PURE: what is wrong with a player's art row, as messages (empty when it is fine): the licence is
 * CC0 1.0, the author is named, the kept file's sha256 is there, and the name is gz_u<id>_<words>.
 * `owner` (the map's owner's user id, when known) must be the name's id.
 */
export function playerArtProblems(name, row, { owner = 0 } = {}) {
  const out = [];
  if (!isPlayerArtName(name)) out.push(`${name}: a player's art is named gz_u<user id>_<words>`);
  if (row?.licence !== PLAYER_ART_LICENCE) out.push(`${name}: a player's art is dedicated CC0 1.0 (licence ${PLAYER_ART_LICENCE}), not ${JSON.stringify(row?.licence ?? null)}`);
  if (!String(row?.author || '').trim()) out.push(`${name}: the author is not named`);
  if (!SHA.test(String(row?.sha256 || ''))) out.push(`${name}: no kept file (sha256)`);
  if (owner && artOwner(name) && artOwner(name) !== Number(owner)) out.push(`${name}: uploaded by another player, not this map's owner`);
  return out;
}

/**
 * PURE: a map's own art, counted: { pieces, bytes } from the zone's assets{} (rows of origin player).
 * The kept bytes come from each row's `bytes` when one is written; `hint` (the site's own count,
 * { pieces, bytes }: GET maps/drafts/{id}/art's usage or an upload's answer, 2x and 3x files) wins
 * when it is given.
 */
export function mapArtUsage(zone, hint = null) {
  let pieces = 0;
  let bytes = 0;
  for (const [name, row] of Object.entries(zone?.assets || {})) {
    if (row?.origin !== PLAYER_ART_ORIGIN) continue;
    pieces += 1;
    bytes += Math.max(0, Number(row.bytes) || 0);
    void name;
  }
  if (hint && Number.isFinite(Number(hint.pieces))) pieces = Number(hint.pieces);
  if (hint && Number.isFinite(Number(hint.bytes))) bytes = Number(hint.bytes);
  return { pieces, bytes };
}

const MB = 1024 * 1024;

/** PURE: the art quota bar's numbers: pieces and MB used and allowed, and each share 0 to 1. */
export function artQuota(usage, limits = PLAYER_LIMITS) {
  const maxPieces = Number(limits?.artPieces) || PLAYER_LIMITS.artPieces;
  const maxMB = Number(limits?.artMB) || PLAYER_LIMITS.artMB;
  const pieces = Math.max(0, Number(usage?.pieces) || 0);
  const mb = Math.max(0, Number(usage?.bytes) || 0) / MB;
  return {
    pieces, maxPieces, mb, maxMB,
    piecesShare: Math.min(1, pieces / maxPieces),
    mbShare: Math.min(1, mb / maxMB),
    full: pieces >= maxPieces || mb >= maxMB,
  };
}

/** PURE: the quota's words: "3 of 40 pieces" and "2.4 of 16 MB". */
export function artQuotaWords(q) {
  const mb = q.mb >= 10 || q.mb === 0 ? String(Math.round(q.mb)) : Math.max(0.1, q.mb).toFixed(1);
  return { pieces: `${q.pieces} of ${q.maxPieces} pieces`, mb: `${mb} of ${q.maxMB} MB` };
}

/**
 * PURE: why an upload is refused before it is sent, or '': the tick, a name, a file, a file too big
 * for the route's body cap (maxUploadBytes), a map already at its pieces or MB.
 */
export function uploadRefusal({ tick, part, size = 0, usage = null, limits = PLAYER_LIMITS, userId = 0 }) {
  if (!tick) return 'Tick the box to dedicate the art to the public domain (CC0). Only CC0 art can go in a map.';
  const why = partRefusal(part, userId);
  if (why) return why;
  if (!size) return 'Choose a PNG or WebP file.';
  if (size > maxUploadBytes()) return `That file is ${(size / MB).toFixed(1)} MB; at most ${(maxUploadBytes() / MB).toFixed(1)} MB a piece. Save it smaller, or as WebP.`;
  const q = artQuota(usage, limits);
  if (q.pieces >= q.maxPieces) return `This map has ${q.maxPieces} pieces of its own art, the most it may hold. Remove one first.`;
  if (q.mb >= q.maxMB) return `This map's own art is ${artQuotaWords(q).mb}, the most it may hold. Remove a piece first.`;
  return '';
}

/**
 * PURE: the upload's body for the players' route: the name part (the site adds gz_u<id>_), the 2x
 * file (and a 3x one) as base64, the CC0 dedication, and the optional tool, prompt and layer role.
 */
export function uploadBody(v) {
  const body = { name: String(v.part || '').trim(), file2: v.file2, cc0: v.tick === true };
  if (v.file3) body.file3 = v.file3;
  const tool = String(v.tool || '').trim();
  const prompt = String(v.prompt || '').trim();
  if (tool) body.tool = tool.slice(0, 120);
  if (prompt) body.prompt = prompt.slice(0, 4000);
  if (v.role) body.role = v.role;
  return body;
}

/** PURE: the zone's player art with a kept file: name -> { sha256 } (for the renderer's URL route). */
export function playerArtRows(assets) {
  const out = {};
  for (const [name, row] of Object.entries(assets || {})) if (isPlayerArt(name, row)) out[name] = { origin: PLAYER_ART_ORIGIN, sha256: row.sha256 };
  return out;
}

/**
 * PURE: where a player's piece is served from: the site's page route /maps-art/<map id>/<sha256>
 * (site src/MapsArt.php: the closed headers of /builder-art/, only for art the map names, only to
 * someone allowed to play it). Null without a map id or a kept file's hash.
 */
export function playerArtUrl(sha256, draft = '') {
  if (!SHA.test(String(sha256 || '')) || !/^[a-z][a-z0-9-]{2,47}$/.test(String(draft || ''))) return null;
  return `/maps-art/${draft}/${sha256}`;
}
