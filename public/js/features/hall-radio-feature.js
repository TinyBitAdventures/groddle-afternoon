/**
 * I948 (ours): the Hall Radio (js/hall-radio.js has its words). It stands in the Hall Room, and everyone there hears
 * it together. features/vine-radio-feature.js draws it, plays it and opens its menu and its Choose music list, as it
 * does a birthday party's radio (mode 'party', the partyRadio queries here); this feature says where it stands and
 * what it plays, and asks the realtime server (groddle-afternoon-server hall_radio.go) for every change.
 *
 * Nothing shows until the server has said what the radio plays (an older one never does) and the site keeps where
 * it stands (hallRadioHere: an older one does not).
 *
 * QA: canvas data hallRadio ('on|off:<pick>', '+locked', '+away').
 */

import { getAmbientMusicConfig } from '../ambient-music.js?v=e3e11f77';
import { BDAY_TEXT, mayTune, normalizeRadio, partyPick, radioSeekSec } from '../birthday-party.js?v=2505079e';
import { hallCabinetFeetY, hallRadioSpot, hallRoomTsid } from '../group-hall-social.js?v=6e35a121';
import { HALL_RADIO_TEXT as T } from '../hall-radio.js?v=04fb95d2';
import { radioPlaylist } from '../vine-radio.js?v=73986513';

export const HALL_RADIO_FEATURE_ID = 'hall-radio';

/** What the server said last: { job, radio (normalizeRadio), at (this page's clock) }. */
let said = null;
/** The Hall Room shown: { job, spot, y }. */
let shown = null;
/** My last change (this page's clock). */
let tunedAt = 0;
let bound = null;

const roomOf = (engine) => engine?.query?.('hallRadioHere', engine) || null;
const labelOf = (pick) => radioPlaylist(pick, { config: getAmbientMusicConfig() })?.label || 'music';

function publish(engine) {
  const at = roomOf(engine);
  const r = at && said?.job === at.job ? said.radio : null;
  engine.setData?.('hallRadio', r ? `${r.on ? 'on' : 'off'}:${r.pick}${r.locked ? '+locked' : ''}${at.away ? '+away' : ''}` : '');
}

/** hall_radio: the room's radio as the server has it. Someone's change says so in Activity; coming in does not. */
function heard(engine, msg) {
  const job = String(msg?.job || '');
  if (!job || !msg.radio) return;
  const was = said?.job === job ? said.radio : null;
  const r = normalizeRadio(msg.radio);
  said = { job, radio: r, at: Date.now() };
  const at = roomOf(engine);
  if (at?.job !== job) return;
  if (was && !at.away) {
    const who = r.by || 'Someone';
    if (r.locked !== was.locked) engine.pushActivity?.(r.locked ? BDAY_TEXT.radioLocked(r.lockedBy || who) : 'The radio is unlocked.');
    else if (r.on && (!was.on || r.pick !== was.pick || r.at !== was.at)) engine.pushActivity?.(BDAY_TEXT.radioPlaying(who, labelOf(r.pick)));
    else if (!r.on && was.on) engine.pushActivity?.(BDAY_TEXT.radioStopped(who));
  }
  engine.query?.('vineRadioSync', engine);
  publish(engine);
}

function bind(engine) {
  const c = engine.query?.('hallClient', engine);
  if (!c?.on || bound === c) return;
  bound = c;
  c.on('msg:hall_radio', (msg) => heard(engine, msg));
  c.on('msg:hall_radio_refused', (msg) => {
    if (msg?.text) engine.toast?.(String(msg.text), 2600);
    // A refused change does not count against the wait.
    if (msg?.why !== 'slow') tunedAt = 0;
  });
}

const send = (engine, kind, body) => {
  const c = engine.query?.('hallClient', engine);
  if (c?.state === 'online' && c.send(kind, body) !== false) return true;
  engine.toast?.(T.offline, 2600);
  return false;
};

/** The hall whose radio may be changed from here: the room's, the radio known and not put away. */
const mine = (engine) => {
  const at = roomOf(engine);
  return at && !at.away && said?.job === at.job && engine.streetTsid === hallRoomTsid(at.job) ? at : null;
};

export const hallRadioFeature = {
  id: HALL_RADIO_FEATURE_ID,

  onStreetClear() {
    shown = null;
  },

  onTick(_dt, _t, engine) {
    if (engine?.started) bind(engine);
  },

  hallRoomShown({ job, groundY, width, decor, library = false } = {}, engine) {
    if (library) return null;
    bind(engine);
    const spot = hallRadioSpot(decor, width);
    shown = { job: String(job), spot, y: Math.round(hallCabinetFeetY(groundY)) + spot.dy };
    // The solo hall demo has no join for its stand-in server to answer (js/hall-demo.js).
    if (bound?.demo && said?.job !== shown.job) bound.send('hall_radio_here', {});
    engine.query?.('vineRadioSync', engine);
    publish(engine);
    return null;
  },

  /** Decorate's drag (group-hall-social-feature): the radio's sprite, or null. */
  hallRadioView(engine) {
    return mine(engine) ? engine.query?.('partyRadioView', engine) || null : null;
  },

  /** vine-radio-feature's 'party' mode: the radio of the Hall Room you are in, else null (another feature's party). */
  partyRadio(engine, street) {
    const at = mine(engine);
    if (!at || (street && street.tsid !== hallRoomTsid(at.job))) return null;
    const r = said.radio;
    const here = shown?.job === at.job ? shown : null;
    return {
      mode: 'party',
      state: { on: r.on, pick: r.pick, blocks: [] },
      x: here?.spot.x,
      y: here?.y,
      z: here?.spot.z,
      scale: 1,
      radio: r,
      keeper: at.lead,
      may: !r.locked || at.lead,
      seek: radioSeekSec(r, said.at),
      name: at.name,
      words: T,
    };
  },

  partyRadioSet(next, engine) {
    const at = mine(engine);
    if (!at) return null;
    const ok = mayTune(said.radio, { keeper: at.lead, lastAt: tunedAt });
    if (!ok.ok) {
      engine.toast?.(ok.text, 2600);
      return null;
    }
    const pick = partyPick(next?.pick);
    const on = next?.on === true;
    if (on && !pick && !said.radio.pick) return null;
    // Already so: nothing to ask, and no wait starts (as the server has it).
    if (on === said.radio.on && (!on || !pick || pick === said.radio.pick)) return true;
    if (!send(engine, 'hall_radio', { on, ...(on && pick ? { pick } : {}) })) return null;
    tunedAt = Date.now();
    return true;
  },

  partyRadioLock(locked, engine) {
    return mine(engine)?.lead && send(engine, 'hall_radio_lock', { locked: Boolean(locked) }) ? true : null;
  },

  /** QA / tests. */
  _state: () => ({ said, shown, tunedAt }),
  _reset() {
    said = null;
    shown = null;
    tunedAt = 0;
    bound = null;
  },
};
