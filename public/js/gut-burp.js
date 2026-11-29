/**
 * Out of the Giant's Gut with a burp (register: systems audit 2026-11-29, B-world-modules.md row 3).
 *
 * GSJS locations/location.js 288-299, on every arrival ("dinosaur transit sound effect"):
 *
 *   if ((this.tsid == "LA9T7IFRDIA2N0K" && last_tsid == "LA9TKSRJ7LD3SGK")
 *   ||  (this.tsid == "LA5GNCQ4T3137M7" && last_tsid == "LA9UCEFP7LD3523")
 *   ||  (this.tsid == "LA5AAB0VNKR2VRN" && last_tsid == "LA931BPTNLD3E35")
 *   ||  (this.tsid == "LIF153KDV872SE5" && last_tsid == "LA9U27HN7LD3FVE")
 *   ||  (this.tsid == "LIFR1RLV0G43647" && last_tsid == "LA9TCL1H7LD37DC")
 *   ||  (this.tsid == "LIFF8A7EAO72NPH" && last_tsid == "LA9UIKNQ7LD3SN0")) {
 *       this.announce_sound_to_all("BURP");
 *   }
 *
 * last_tsid is the street the player came from (an instance counts as the street it copies). The six
 * gut streets are Duodenal Browns, Organish Chute, Glutton Greens, Greyving Grays, Bilicious Blues and
 * Yellow Yawning (hub 142); each lets out onto one street of the world. announce_sound_to_all played
 * it for everyone on the street the player came out on, so online the realtime server passes it to
 * the others there (groddle-afternoon-server gutburp.go) and the arriving player plays it here.
 * The sound is Tiny Speck's own BURP (assets/audio/sfx/BURP.mp3, tools/sound/archiveorg-sfx-map.json).
 */

/** The street you come out on -> the gut street you came from (location.js 290-295, G ids). */
export const GUT_EXITS = Object.freeze({
  GA9T7IFRDIA2N0K: 'GA9TKSRJ7LD3SGK', // Tambra Tiss, from Duodenal Browns
  GA5GNCQ4T3137M7: 'GA9UCEFP7LD3523', // Indulcet Fames, from Organish Chute
  GA5AAB0VNKR2VRN: 'GA931BPTNLD3E35', // Teobocci Shasha, from Glutton Greens
  GIF153KDV872SE5: 'GA9U27HN7LD3FVE', // Buna Belt, from Greyving Grays
  GIFR1RLV0G43647: 'GA9TCL1H7LD37DC', // Cinnabar Chibe, from Bilicious Blues
  GIFF8A7EAO72NPH: 'GA9UIKNQ7LD3SN0', // Hazy Gate 3, from Yellow Yawning
});

export const GUT_BURP_SOUND = 'BURP';

/** A street id as the table holds it (the source's L ids are the game's G ids). */
export function gutStreetId(tsid) {
  const s = String(tsid || '').trim().toUpperCase();
  return /^[GL][A-Z0-9]{8,20}$/.test(s) ? `G${s.slice(1)}` : '';
}

/** PURE: whether arriving on `to` from `from` burps (location.js 289-299). */
export function gutBurpDue(from, to) {
  const f = gutStreetId(from);
  const t = gutStreetId(to);
  return Boolean(f && t && GUT_EXITS[t] === f);
}
