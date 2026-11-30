/**
 * The Giant's Gut lets you out with a BURP (rules and the source in js/gut-burp.js).
 *
 * Each street entry remembers the street it came from; coming out of one of the six gut streets onto
 * its exit street plays BURP (location.js 289-299). A reload on the exit street is no arrival from the
 * gut, so it stays quiet. Online the realtime server sends `sound` {key: BURP} to the others on the
 * exit street when a player comes out there (announce_sound_to_all); this feature plays it for them.
 *
 * QA: canvas gutBurp (the "<from>><to>" of the last burp), gutBurps (how many this page).
 */

import { GUT_BURP_SOUND, gutBurpDue, gutStreetId } from '../gut-burp.js?v=263c5082';

export const GUT_BURP_FEATURE_ID = 'gut-burp';

let last = '';
let burps = 0;
let client = null;

function burp(engine, why) {
  burps += 1;
  engine.playSound?.(GUT_BURP_SOUND);
  engine.setData?.('gutBurp', why);
  engine.setData?.('gutBurps', String(burps));
}

function ensureClient(engine) {
  if (client || engine?.mode !== 'multiplayer') return;
  const c = engine.query?.('realtimeClient');
  if (!c) return;
  client = c;
  // Only the server's own sound, and only this one (gutburp.go).
  client.on('msg:sound', (msg) => {
    if (msg?.key === GUT_BURP_SOUND) burp(engine, 'street');
  });
}

export const gutBurpFeature = {
  id: GUT_BURP_FEATURE_ID,

  onStreetEnter(street, engine) {
    const to = gutStreetId(street?.tsid || engine?.streetTsid);
    if (gutBurpDue(last, to)) burp(engine, `${last}>${to}`);
    last = to;
  },

  onTick(dtMs, now, engine) {
    if (!client && engine?.mode === 'multiplayer' && engine.started) ensureClient(engine);
  },

  /** Tests. */
  _reset() {
    last = '';
    burps = 0;
    client = null;
  },
};
