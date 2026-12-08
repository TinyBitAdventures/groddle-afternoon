/**
 * The one rule for which street others share with you online (pure; sharedStreet below,
 * shared-quoins-feature and rook-attack-feature build on it).
 *
 * A street is shared unless it is a place of your own: a feature's held instance or scene
 * (engine.transientInstance), a home, or a place Glitch kept to one player (G945, audit M21
 * and M22: instance_me with a max of 1, js/private-streets.js, generated from the location
 * data). On those, others never appear, and quoins and objects stay local.
 */

import { isPrivateStreet } from './private-streets.js?v=e0a38930';

/** The public street others can share with you now, or '' in a private place. */
export function publicStreet(engine) {
  if (!engine?.player || !engine.streetTsid) return '';
  if (engine.transientInstance?.()) return '';
  if (engine.homeContext?.().inHome) return '';
  if (isPrivateStreet(engine.streetTsid)) return '';
  return String(engine.streetTsid);
}

/**
 * The street the realtime server knows you on (root R31, 2026-12-07): a shared instance's own id
 * when a feature holds one (realtimeStreet: a Party Space or the birthday room's PARTY_<id>, a
 * race's RACE_<match>, a home's HOME_<id>, a hall, a train), else the public street, else ''. Every
 * online message that names where you are sends this, never engine.streetTsid: inside an instance
 * the page's street is the template the instance was laid out from, which the server refuses.
 */
export function sharedStreet(engine) {
  if (!engine?.player || !engine.streetTsid) return '';
  const own = engine.query?.('realtimeStreet', engine);
  if (own) return String(own);
  return publicStreet(engine);
}
