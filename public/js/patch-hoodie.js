/**
 * The Patch Hoodie (lane devlook, Austin 2026-12-12: something unique for his administrator character;
 * ours, inventions patch-hoodie). Glitch had no staff clothing. An administrator's Glitch wears Tiny Speck's
 * plain hoodie (glitch-avatars/wardrobe/coat/plain_hoodie.swf, CC0) in the team's own colour, with a small
 * print on its chest, for everyone who sees them online.
 *
 * - Who: the site alone decides (groddle-afternoon-site src/PatchHoodie.php: the team, as the Staff plaque;
 *   on by default, turned off or on in the console's Players menu). It reaches the game two ways: groddle/v1/me
 *   `patchHoodie` true for the wearer's own Glitch (carried in the boot data, js/online-boot.js bootDataFrom),
 *   and the realtime ticket's `hood` claim, which the server puts on the player as the street sees them
 *   (groddle-afternoon-server Player.hood; js/realtime-client.js keeps it as `hood`). The game draws what it is
 *   told and never decides it.
 * - Not to be had: the article is in no catalog (assets/avatar/catalog.json), so no store, wardrobe picker,
 *   preset, random look, NPC look or trade offers it, and a saved or sent look naming it is cleaned away
 *   (avatar-looks.js normalizeVectorFields keeps only catalog names). It goes on over the resolved look here,
 *   from the site's word alone, so copying someone's look never copies it. Its files are
 *   assets/avatar/team/patch_hoodie(.idle).json (tools/patch-hoodie/build.mjs: plain_hoodie with the print on
 *   its front), outside the articles folder the wardrobe is built in.
 * - The colour (Austin 2026-12-12: "a black hoodie with maybe green logo"): a black body (color_1, cool near-black,
 *   after Tiny Speck's own charcoal plain_hoodie 474747 colourway but darker) with leaf-green strings and trims
 *   (color_2) to match the green print; the lining's shade (color_01, nested under color_1) stays Tiny Speck's,
 *   as every colourway leaves it. The front nests color_1 three deep (avatar-rig.js groupMatrix multiplies them),
 *   so it comes out black there and charcoal on the sleeves, as Tiny Speck's charcoal colourway does. No colourway
 *   of any article pairs these two, so no player can make it.
 * - The print: assets/avatar/team/patch-print.png, a bitmap on the hoodie's front where Tiny Speck's star
 *   hoodie has its star: a leaf-green "</>" with a dark green edge and no badge behind it (Austin 2026-12-12:
 *   "make the logo only </> without the background badge"). Changing it is a file drop and
 *   `node tools/patch-hoodie/build.mjs`.
 *
 * QA (solo, on this machine only): ?teamlook=1 wears it, as js/code-mode.js lets /code run; the hosted game
 * never does (isLocalHost), so the look stays the team's.
 */
import { isLocalHost } from './qa-gate.js?v=f4e2cd82';

const filter = (tintColor, brightness, saturation, contrast, tintAmount = '100') => Object.freeze({ tintColor, brightness, saturation, contrast, tintAmount, alpha: '100' });

export const PATCH_HOODIE = Object.freeze({
  name: 'patch_hoodie',
  /** Its files under assets/avatar/ (avatar-compositor.js articleBase): never articles/, never a catalog. */
  path: 'team/patch_hoodie',
  /** Tiny Speck's article it is made from. */
  base: 'plain_hoodie',
  /** The team's colours (GSJS colour filters, as catalog.json's colourways unpack: avatar-looks.js COLOR_FIELDS). */
  colors: Object.freeze({
    color_1: filter('3A3A3E', '30', '-60', '100'),
    color_2: filter('6CD24A', '0', '10', '0'),
  }),
});

/** The QA switch (solo, this machine only): ?teamlook=1. */
export const TEAM_LOOK_PARAM = 'teamlook';

/**
 * PURE: whether this page may preview the team's look and /code solo: a solo game on a developer's own machine
 * (127.0.0.1, *.localhost) with ?teamlook=1. Never online, never on the hosted game.
 */
export function teamPreview(engine, { hostname = globalThis.location?.hostname } = {}) {
  if (!engine || engine.mode === 'multiplayer') return false;
  return isLocalHost(hostname) && String(engine.param?.(TEAM_LOOK_PARAM) || '') === '1';
}

/**
 * PURE: whether your own Glitch wears it: online when the site said so (groddle/v1/me `patchHoodie`, in the
 * boot data), or the solo QA preview. A solo game never does otherwise.
 */
export function ownPatchHoodie(engine, boot = globalThis.GRODDLE_MP_BOOT, opts = {}) {
  if (engine?.mode === 'multiplayer') return boot?.patchHoodie === true;
  return teamPreview(engine, opts);
}

/** PURE: whether another player's Glitch wears it: the realtime server's word on the player (`hood`). */
export function remotePatchHoodie(player) {
  return player?.hood === true;
}

/** PURE: a resolved look (avatar-looks.js resolveLook) with the Patch Hoodie on, in place of any coat. */
export function withPatchHoodie(look) {
  const outfit = { ...(look?.outfit || {}) };
  outfit.coat = { name: PATCH_HOODIE.name, path: PATCH_HOODIE.path, colors: { ...PATCH_HOODIE.colors } };
  return { ...look, outfit };
}

/** PURE: the look as drawn: with the hoodie when `on`, else unchanged. */
export function patchHoodieLook(look, on) {
  return on ? withPatchHoodie(look) : look;
}
