/**
 * Visitors everybody on the street sees (I829, Austin 2026-12-26): the Rube, a Juju Bandit, the AFLC
 * mail Frog and the Smuggler come to one player, and online the others see them too. The rules and
 * words, pure; features/street-visitors-feature.js sends yours and draws the others', and
 * groddle-afternoon-server visitors.go passes them on (its header is the protocol).
 *
 * What Glitch showed the others (GameServerJS, CC0). Each was one item stack on the location:
 *  - the Rube (items/npc_rube.js): everyone saw him walk, heard him call out (makeOffer's sendBubble
 *    has no player: the whole street) and saw him fade; his Talk to was greyed for them with "I'm here
 *    for <name>." (talk_to conditions 194-206), or "I'm here for someone else." with no name to give.
 *    He left with his player (onPlayerExit 587-593: die, the fade_out). Only his player heard his song.
 *  - a Juju Bandit (items/npc_juju_bandit.js): no verb for anyone, so nothing to grey; everyone heard
 *    its threats (makeDeclaration, sendBubble with no player) and its pop in and out
 *    (announce_sound_to_all JUJU_BANDIT_SPAWN and _SHRINK). It bumped into others and did nothing to
 *    them (onPlayerCollision and stealItem: only its own player). Its player gone, it rage quit: the
 *    line, 2.5 s of idle2, the shrink.
 *  - the AFLC Frog (items/npc_yoga_frog.js talk_to 179-213): Talk to was not greyed; it told anyone else
 *    "On delivery for <name>! No time to talk, brah.", and anyone at all, once it had delivered, "Off to
 *    my yoga session, dude...". Its player gone, it flew off (onPlayerExit 632-640).
 *  - the Smuggler (items/npc_smuggler.js): hidden from the others ('visible:false', buildState 248-260).
 *    That everybody sees him is ours (Austin, I829). His Talk to has the greyed words Glitch wrote for
 *    another player (conditions 206-207): "I'm waiting to talk to someone else right now." His whisper
 *    stays his player's (sendBubble named the player).
 * The Deimaginator is still its player's alone (npc_deimaginator.js 373 only_visible_to).
 *
 * Give a cubimal to is left off somebody else's visitor (ours): nothing of yours changes hands with it.
 */

import { COURIER, COURIER_TEXT } from './mail-courier.js?v=7c89de1f';
import { DUST_TRAP_LOOT, JUJU_BANDANAS, JUJU_BANDIT, JUJU_SHEETS, JUJU_TEXT, JUJU_VARIANTS, jujuLine } from './juju-bandits.js?v=c350ebba';
import { RUBE_FADE_MS, RUBE_TEXT } from './rube.js?v=a09bd964';
import { TEXT as SMUGGLING_TEXT } from './smuggling.js?v=0c9a3870';

/** What a visitor of somebody else's is to the rest of the game: never the npc's own class, whose verbs and quests would reach it. */
export const VISITOR_CLASS = 'street_visitor';

const NOBODY = "I'm here for someone else.";

/**
 * Each kind: its looks, clips and lines (the server's visitorKinds holds the same words), its name on a
 * hover, `talk(name, v)` the Talk to row the others get (null: none), `reply(name, v)` what it says when
 * pressed, and `out(v)` how it goes when its player left: [[after ms, clip, line], ...] and how long.
 */
export const VISITORS = Object.freeze({
  rube: Object.freeze({
    looks: Object.freeze(['']),
    clips: Object.freeze(['spawn_in', 'walk', 'walk_end', 'talk', 'offer_trade', 'offer_accept', 'offer_reject', 'fade_out']),
    says: Object.freeze(['hello']),
    label: 'The Rube',
    subtitle: 'Is bad at trading',
    hit: Object.freeze({ w: 70, h: 140 }),
    minimap: true,
    ending: (v) => v.clip === 'fade_out',
    talk: (name) => ({ enabled: false, reason: name ? `I'm here for ${name}.` : NOBODY, tooltip: RUBE_TEXT.tooltip }),
    out: () => ({ steps: [[0, 'fade_out']], ms: RUBE_FADE_MS }),
  }),
  juju: Object.freeze({
    looks: Object.freeze(JUJU_VARIANTS.flatMap((v) => JUJU_BANDANAS.map((b) => `${v}_${b}`))),
    clips: Object.freeze(Object.keys(JUJU_SHEETS)),
    says: Object.freeze([...JUJU_TEXT.offerLines.map((_, i) => `offer${i}`), ...JUJU_TEXT.stealLines.map((_, i) => `steal${i}`), 'quit', 'got']),
    label: JUJU_BANDIT.label,
    ending: (v) => v.clip === 'shrink',
    talk: null,
    out: () => ({ steps: [[0, 'idle2', 'quit'], [JUJU_BANDIT.rageQuitMs, 'shrink']], ms: JUJU_BANDIT.rageQuitMs + JUJU_BANDIT.shrinkMs }),
    sounds: Object.freeze({ spawn: 'JUJU_BANDIT_SPAWN', shrink: 'JUJU_BANDIT_SHRINK' }),
  }),
  frog: Object.freeze({
    looks: Object.freeze(['blue_box', 'blue_none', 'red_box', 'red_none']),
    clips: Object.freeze(['idle', 'moveStart', 'move', 'moveEnd', 'talk', 'treePoseIn', 'treePose', 'treePoseOut', 'dancerPoseIn', 'dancerPose', 'dancerPoseOut', 'warriorPoseIn', 'warriorPose', 'warriorPoseOut']),
    says: Object.freeze([]),
    label: COURIER_TEXT.label,
    subtitle: '',
    hit: Object.freeze({ w: 70, h: 80 }),
    ending: () => false,
    talk: () => ({ enabled: true, reason: '', tooltip: '' }),
    // finishDelivery takes the box away and sets delivered: no box, no delivery to speak of.
    reply: (name, v) => (v.look.endsWith('_none') ? COURIER_TEXT.offToYoga : `On delivery for ${name || 'someone else'}! No time to talk, brah.`),
    out: () => ({ steps: [[0, 'moveStart'], [COURIER.leaveStartMs, 'move']], ms: COURIER.leaveStartMs + 3500, fly: true }),
  }),
  smuggler: Object.freeze({
    looks: Object.freeze(['red_1', 'red_2', 'green_1', 'green_2']),
    clips: Object.freeze(['arriveWithBox', 'arriveNoBox', 'idleWithBox', 'idleNoBox', 'talkWithBox', 'talkNoBox', 'giveBox', 'takeBox', 'exitWithBox', 'exitNoBox']),
    says: Object.freeze([]),
    label: SMUGGLING_TEXT.smugglerLabel,
    subtitle: SMUGGLING_TEXT.smugglerSub,
    hit: Object.freeze({ w: 65, h: 90 }),
    ending: (v) => v.clip.startsWith('exit'),
    talk: () => ({ enabled: false, reason: "I'm waiting to talk to someone else right now.", tooltip: SMUGGLING_TEXT.talkTip }),
    // The sheets each colour ships (smuggling-feature RED_SHEETS, GREEN_SHEETS).
    fits: (look, clip) => !(look.startsWith('red') ? ['arriveNoBox', 'takeBox'] : ['arriveWithBox', 'idleWithBox', 'giveBox']).includes(clip),
    // npc_smuggler.js onPlayerExit: exitWithBox (give), exitNoBox (receive).
    out: (v) => ({ steps: [[0, v.look.startsWith('red') ? 'exitWithBox' : 'exitNoBox']], ms: 1000 }),
  }),
});

/** A visitor's place goes out at most this often; a change of clip or look goes at once. */
export const SEND_EVERY_MS = 150;

const shows = (def, look, clip) => def.looks.includes(look) && def.clips.includes(clip) && def.fits?.(look, clip) !== false;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One visitor as a frame says it, checked against this game's own lists; null for anything else (a kind a newer server knows). */
export function readVisitor(msg) {
  const def = Object.hasOwn(VISITORS, String(msg?.kind)) ? VISITORS[msg.kind] : null;
  const id = Number(msg?.id);
  const x = num(msg?.x);
  const y = num(msg?.y);
  if (!def || !(id > 0) || x == null || y == null || !shows(def, msg.look, msg.clip)) return null;
  return {
    key: `${id}:${msg.kind}`, id, kind: msg.kind, name: String(msg.name || '').trim(), look: msg.look, clip: msg.clip, x, y,
    dir: msg.dir < 0 ? -1 : 1,
    say: def.says.includes(msg.say) ? msg.say : '',
    item: Object.hasOwn(DUST_TRAP_LOOT, String(msg.item)) ? msg.item : '',
  };
}

/** The words of a visitor's line, said to `name`; '' for one this game can't fill (never the raw item class). */
export function visitorLine(kind, say, name, item = '') {
  const who = String(name || '').trim() || 'friend';
  if (kind === 'rube' && say === 'hello') return RUBE_TEXT.hello(who);
  if (kind !== 'juju') return '';
  if (say === 'quit') return JUJU_TEXT.rageQuit;
  if (say === 'got') return JUJU_TEXT.gotIt;
  const m = /^(offer|steal)(\d)$/.exec(say || '');
  const line = m ? (m[1] === 'offer' ? JUJU_TEXT.offerLines : JUJU_TEXT.stealLines)[Number(m[2])] : null;
  if (!line || (m[1] === 'steal' && !Object.hasOwn(DUST_TRAP_LOOT, item))) return '';
  return jujuLine(line, who, item || null);
}

/** How long the line stays up (rube-feature arrive; juju-bandits-feature say). */
export const visitorLineMs = (kind, say) => (kind === 'rube' ? 20000 : say === 'quit' ? 3500 : say === 'got' ? 3000 : 4000);

/**
 * What to send of your own visitors. next(kinds, mine, now): `kinds` the server takes here, `mine` the
 * features' streetVisitors rows ({ kind, look, clip, x, y, dir, said: { n, say, item } }); returns the
 * frames due, [[kind, payload], ...]. A frame goes only on a change, a step of a walk at most each
 * SEND_EVERY_MS, and the last place always goes. heard(): the street was joined afresh (its `visitors`
 * frame), so all of it is told again.
 */
export function createVisitorSender() {
  const sent = new Map();
  return {
    heard() { sent.clear(); },
    next(kinds, mine, now) {
      const out = [];
      const here = new Set();
      for (const v of mine || []) {
        const def = Object.hasOwn(VISITORS, String(v?.kind)) ? VISITORS[v.kind] : null;
        if (!def || !kinds.includes(v.kind) || here.has(v.kind) || !shows(def, v.look, v.clip)) continue;
        here.add(v.kind);
        const was = sent.get(v.kind);
        const row = { look: v.look, clip: v.clip, x: Math.round(v.x), y: Math.round(v.y), dir: v.dir < 0 ? -1 : 1 };
        const line = v.said && v.said.n !== (was?.n ?? 0) && def.says.includes(v.said.say) ? v.said : null;
        const changed = !was || line || was.row.look !== row.look || was.row.clip !== row.clip;
        const moved = changed || was.row.x !== row.x || was.row.y !== row.y || was.row.dir !== row.dir;
        if (!moved || (!changed && now - was.at < SEND_EVERY_MS)) continue;
        sent.set(v.kind, { row, at: now, n: line ? line.n : was?.n ?? 0 });
        out.push(['visitor', { kind: v.kind, ...row, ...(line ? { say: line.say, ...(line.item ? { item: line.item } : {}) } : {}) }]);
      }
      for (const kind of [...sent.keys()]) {
        if (here.has(kind)) continue;
        sent.delete(kind);
        out.push(['visitor_end', { kind }]);
      }
      return out;
    },
  };
}

/**
 * The others' visitors on the street the socket stands on, as the server last said: take(msg) for each
 * frame, roster({ street }) for each street joined. A frame can come while this page still loads the
 * street, so the feature reads them (on(street)) once it stands there.
 */
export function createVisitorBook() {
  let street = '';
  let kinds = [];
  const all = new Map();
  const forget = (next) => {
    street = next;
    kinds = [];
    all.clear();
  };
  return {
    roster(msg) {
      const next = String(msg?.street || '');
      if (next !== street) forget(next);
    },
    clear() { forget(''); },
    take(msg) {
      if (msg?.t === 'visitors') {
        forget(String(msg.street || ''));
        kinds = (Array.isArray(msg.kinds) ? msg.kinds : []).map(String).filter((k) => Object.hasOwn(VISITORS, k));
        for (const row of Array.isArray(msg.list) ? msg.list : []) {
          const v = readVisitor(row);
          if (v) all.set(v.key, { ...v, say: '', live: false });
        }
        return null;
      }
      if (!street || String(msg?.street || '') !== street) return null;
      if (msg.t === 'visitor_gone') {
        const key = `${Number(msg.id)}:${msg.kind}`;
        const v = all.get(key);
        all.delete(key);
        return v ? { ...v, gone: String(msg.why || 'done') } : null;
      }
      const v = msg.t === 'visitor' ? readVisitor(msg) : null;
      if (!v) return null;
      v.live = true;
      all.set(v.key, v);
      return v;
    },
    get street() { return street; },
    get kinds() { return kinds; },
    list: () => [...all.values()],
    has: (key) => all.has(key),
  };
}

/** The Talk to row somebody else's visitor offers, or [] (a Juju Bandit had none). */
export function visitorVerbs(v) {
  const row = VISITORS[v?.kind]?.talk?.(v.name, v);
  return row ? [{ id: 'talk_to', label: 'Talk to', durationMs: 0, ...row }] : [];
}
