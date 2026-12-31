/**
 * Summoning another real player with Teleportation V (multiplayer). The words
 * and the menu entry are js/summon-mp.js; the summoner's checks and payment
 * are js/teleportation.js (the teleportation feature's teleportSummon); the
 * request, the places and the move are the server's
 * (groddle-afternoon-server summon.go).
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')): in solo
 * nothing here runs and no hook answers.
 *
 * - With Teleportation V, another player's menu (on their Glitch, or from a
 *   list: a chat name, a buddy row, the minimap) gains "Summon <name>",
 *   greyed with the reason when you can't (main.js:3661-3715). Choosing it
 *   asks "Are you sure you want to summon this player to your location.
 *   -<cost> energy?" (InteractionMenuController.as 844-880), then the server
 *   asks them and you see "Waiting for <name> to confirm." for 30 s.
 * - The target sees "<name> would like to summon you to <place>. Do you
 *   accept?" (from a Party Space: "... would like to invite you to their
 *   party in <place>. Do you accept?") with Yes and No for 30 s, a timeout
 *   answering no (main.js:3899-3930). Their game refuses without asking when
 *   they are dead, somewhere it holds them (the tutorial, a quest room, a
 *   home scene, a Party Space) or carry Contraband (inc_teleportation.js 740-759).
 * - Into a home (G668): from your own home street, house or Tower floor, or
 *   someone's home street or Tower floor (inc_teleportation.js 799-806); the
 *   target's game visits it as any visit does (neighbours-mp-feature: the
 *   site's pass, then the room) and lands beside you. From inside someone
 *   else's house the server sends them to its front door outside instead
 *   (summon.go doorOf, inc_teleportation.js 663-665): they are asked to "the
 *   front door of <owner>'s House", land where a player walking out of that
 *   door stands, and knock or use a key as any visitor; you are told they
 *   will arrive at the front door.
 * - Yes: your game pays (one of the day's two summonses, the energy, the
 *   cooldown) and says "<name> is on their way!" (648-655) with the Activity
 *   line "Summoning <name> to your location. -<cost> energy" (643); they
 *   shimmer out and land 20 px to your right (658-676), or join your party
 *   and enter your Party Space (682-687). No or the timeout: "<name> did not
 *   accept your summons." (718-725). A Yes that cannot go through: "Oops.
 *   Something happened with that teleport." (614).
 *
 * - The server takes Teleportation V and the day's two from the save, not from this game (lane
 *   tphard): each summons carries the site's token over the save's rank (minn-account
 *   teleportation(), groddle/v1/teleportation), fetched when the one held is old or names another rank.
 *
 * - Greeters (main.js 3661, 3876-3883): a greeter in a greeting location gets Summon <name> on
 *   another online greeter, free and without Teleportation V (greeters-feature greeterSummon); the
 *   server checks it again and its summon_pay says "greeter":true, so nothing is paid.
 *
 * QA: canvas data summonMpState (idle | asking:<id>), summonMpLast (the last
 * line or event); window.groddleSummonMp in multiplayer.
 */

import {
  SUMMON_ASK_SECONDS,
  SUMMON_ON_WAY_SECONDS,
  SUMMON_TEXT,
  SUMMON_VERB,
  askedText,
  greeterSummonVerb,
  summonRefusal,
  summonVerb,
} from '../summon-mp.js?v=7f607935';
import { STREET_INDEX } from '../street-loader.js?v=d2ec8002';
import { homeStreetName, houseName, isHallClubOrLibStreet, readAnyHomeStreet, readHomeStreet } from '../neighbours-mp.js?v=cbf4c490';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { createMinnAccount } from '../minn-account.js?v=f4cadf59';

export const SUMMON_MP_FEATURE_ID = 'summon-mp';

let session = null;
let guard = false;
/** The site's account calls (tests swap it: summonMpFeature._account). */
let makeAccount = () => createMinnAccount({ baseUri: globalThis.document?.baseURI || 'http://localhost/', nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' });

/** A token this old is fetched again before a summons (the site's last 900 s). */
const PROOF_FRESH_MS = 5 * 60_000;

function isMp(engine) {
  return engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
}

/** A street's public name (party-feature streetLabel): a feature's label first, then the index. */
function streetLabel(engine, tsid) {
  const feature = engine.query?.('labelFor', tsid, engine);
  if (feature?.street) return feature.street;
  const s = STREET_INDEX.streets || {};
  const meta = s[tsid] || s[String(tsid).replace(/^G/, 'L')] || s[String(tsid).replace(/^L/, 'G')];
  return meta?.label || '';
}

/** The house a summons from inside someone else's house leads to the door of (summon.go door), or ''. */
function doorHouse(door) {
  if (!door || !(Number(door.owner) > 0)) return '';
  const name = String(door.name || '');
  return name ? houseName(name) : SUMMON_TEXT.someHouse;
}

function createSession(engine, client) {
  /** The summons you are waiting on ({ id, name, uid }), the prompts of summonses to you (from id -> uid). */
  let asking = null;
  const asks = new Map();
  let last = '';

  function publish() {
    engine.setData?.('summonMpState', asking ? `asking:${asking.id}` : 'idle');
    engine.setData?.('summonMpLast', last);
  }

  function line(text, toastMs = 0) {
    if (!text) return;
    last = text;
    engine.pushActivity?.(text);
    if (toastMs) engine.toast?.(text, toastMs);
    publish();
  }

  /** A prompt in the stack with one OK (inc_teleportation.js prompts_add, icon_buttons false). */
  function note(text, seconds) {
    last = text;
    engine.prompt?.({ text, choices: [{ label: SUMMON_TEXT.ok, value: 'ok' }], timeout: seconds });
    publish();
  }

  /** The site's token over the save's Teleportation rank ({ token, rank, at }), for the server. */
  let account = null;
  let proof = null;
  let fetching = null;
  function freshProof(rank) {
    if (proof && Date.now() - proof.at < PROOF_FRESH_MS && proof.rank === rank) return Promise.resolve(proof);
    if (fetching) return fetching;
    account ??= makeAccount();
    fetching = Promise.resolve()
      .then(() => account.teleportation())
      .then((r) => {
        proof = r?.watch?.token ? { token: String(r.watch.token), rank: Number(r.rank) || 0, at: Date.now() } : null;
        return proof;
      })
      .catch(() => proof)
      .finally(() => { fetching = null; });
    return fetching;
  }

  /** Summon id: with the site's token (the server refuses one without it when it can't vouch for the skill). */
  function sendSummon(id, rank) {
    freshProof(rank).then((p) => {
      if (!client.send('summon', p?.token ? { id, token: p.token } : { id })) line(SUMMON_TEXT.offline, 3400);
    });
  }

  function closeWaiting() {
    if (asking?.uid) engine.removePrompt?.(asking.uid);
    asking = null;
  }

  function check() {
    return engine.query?.('teleportSummon', 'check', { asking: Boolean(asking) }, engine) || null;
  }

  /** main.js 3661: free between greeters in a greeting location (greeters-feature greeterSummon). */
  function greeterFree(target) {
    return engine.query?.('greeterSummon', Number(target?.playerId) || 0, engine)?.ok === true;
  }

  function verbs(target) {
    if (greeterFree(target)) {
      const free = greeterSummonVerb({ targetId: target.playerId, name: target.label || target.name || UNNAMED_PLAYER });
      return free ? [free] : [];
    }
    const c = check();
    const verb = summonVerb({ targetId: target.playerId, name: target.label || target.name || UNNAMED_PLAYER, rank: c?.rank || 0, check: c });
    return verb ? [verb] : [];
  }

  /** Summon <name>: the confirmation, then the request (main.js doPcMenu 'summon'). */
  function ask(target) {
    const id = Number(target?.playerId) || 0;
    if (!id) return false;
    if (greeterFree(target)) {
      // main.js 3878-3883: no can_summon and nothing paid between greeters in a greeting location.
      engine.prompt?.({
        modal: true,
        text: SUMMON_TEXT.confirmFree,
        choices: [{ label: SUMMON_TEXT.sure, value: 'yes' }, { label: SUMMON_TEXT.never, value: 'no' }],
        onChoice: (v) => {
          if (v !== 'yes') return;
          if (!client.send('summon', { id, greeter: true })) line(SUMMON_TEXT.offline, 3400);
        },
      });
      return true;
    }
    const c = check();
    if (!c?.ok) {
      line(c?.error || '', 3400);
      return true;
    }
    engine.prompt?.({
      modal: true,
      text: SUMMON_TEXT.confirm(c.energyCost || 0),
      choices: [{ label: SUMMON_TEXT.sure, value: 'yes' }, { label: SUMMON_TEXT.never, value: 'no' }],
      onChoice: (v) => {
        if (v !== 'yes') return;
        sendSummon(id, c.rank || 0);
      },
    });
    return true;
  }

  function answer(from, accept, why = '') {
    asks.delete(from);
    client.send('summon_answer', why ? { from, accept, why } : { from, accept });
  }

  // The summoner's side.
  client.on('msg:summon_waiting', (msg) => {
    closeWaiting();
    const name = String(msg?.name || UNNAMED_PLAYER);
    const seconds = Number(msg?.timeout) || SUMMON_ASK_SECONDS;
    asking = { id: Number(msg?.id) || 0, name, uid: '' };
    asking.uid = engine.prompt?.({ text: SUMMON_TEXT.waiting(name), choices: [{ label: SUMMON_TEXT.ok, value: 'ok' }], timeout: seconds }) || '';
    last = SUMMON_TEXT.waiting(name);
    publish();
  });
  client.on('msg:summon_refused', (msg) => {
    closeWaiting();
    line(String(msg?.text || ''), 3400);
  });
  client.on('msg:summon_declined', (msg) => {
    closeWaiting();
    const text = String(msg?.text || SUMMON_TEXT.declined(String(msg?.name || UNNAMED_PLAYER)));
    engine.pushActivity?.(text);
    note(text, 10);
  });
  client.on('msg:summon_pay', (msg) => {
    closeWaiting();
    const id = Number(msg?.id) || 0;
    const name = String(msg?.name || UNNAMED_PLAYER);
    if (msg?.greeter === true) {
      // A greeter's free summons (summon.go: "greeter":true): nothing to pay.
      client.send('summon_paid', { id, ok: true });
      note(SUMMON_TEXT.onTheirWay(name), SUMMON_ON_WAY_SECONDS);
      return;
    }
    const party = engine.query?.('summonPartySpace', 'here', engine) === true;
    const out = engine.query?.('teleportSummon', 'pay', { name, party }, engine);
    if (!out?.ok) {
      client.send('summon_paid', { id, ok: false });
      if (out?.error) engine.toast?.(out.error, 3400);
      last = `unpaid:${out?.error || ''}`;
      publish();
      return;
    }
    client.send('summon_paid', { id, ok: true });
    engine.pushActivity?.(SUMMON_TEXT.summoning(name, out.energyCost || 0));
    const house = doorHouse(msg?.door);
    note(house ? SUMMON_TEXT.onTheirWayDoor(name, house) : SUMMON_TEXT.onTheirWay(name), SUMMON_ON_WAY_SECONDS);
  });

  // The target's side.
  client.on('msg:summon_asked', (msg) => {
    const from = Number(msg?.from?.id) || 0;
    if (!from) return;
    // Someone you block: the server refuses them (summon.go); if one comes, it is a no unseen.
    if (engine.query?.('realtimeHidden', from)) {
      answer(from, false);
      return;
    }
    const why = summonRefusal({
      dead: engine.query?.('isDead') === true,
      // #1963: Glitch inc_teleportation.js:754 allows summoning players who are at home (only blocks transient/locked instances).
      busy: Boolean(engine.transientInstance?.()),
      contraband: Boolean(engine.hasBuff?.('dont_get_caught')),
    });
    if (why) {
      answer(from, false, why);
      last = `refused:${why}`;
      publish();
      return;
    }
    const name = String(msg.from.name || UNNAMED_PLAYER);
    const street = String(msg.street || '');
    // G668: the summoner's own home goes by its name; someone else's by the street index (none: their location).
    const home = readHomeStreet(street);
    // Lane cmds: a street still being built for you (the summoner had stood on it before it closed) is a no
    // without asking, "They cannot be summoned right now."; the arrival is gated too (arriveSummoned).
    if (!msg.party && !home && engine.travelGate?.(street, { via: 'summoned' })?.ok === false) {
      answer(from, false, 'busy');
      last = 'refused:closed';
      publish();
      return;
    }
    const homePlace = home && home.owner === from ? (home.room === 'interior' ? houseName(name) : homeStreetName(name)) : '';
    // From inside someone else's house: its front door (summon.go doorOf).
    const house = doorHouse(msg.door);
    const doorPlace = house ? SUMMON_TEXT.door(house) : '';
    if (asks.has(from)) engine.removePrompt?.(asks.get(from));
    const seconds = Number(msg.timeout) || SUMMON_ASK_SECONDS;
    const uid = engine.prompt?.({
      text: askedText({ name, place: doorPlace || homePlace || streetLabel(engine, street), party: String(msg.party || '') }),
      choices: [{ label: SUMMON_TEXT.yes, value: 'yes' }, { label: SUMMON_TEXT.no, value: 'no' }],
      iconButtons: true,
      timeout: seconds,
      timeoutValue: 'timeout',
      onChoice: (v) => answer(from, v === 'yes'),
      onTimeout: () => answer(from, false),
    });
    asks.set(from, uid || '');
    last = `asked:${name}`;
    publish();
  });
  client.on('msg:summon_gone', (msg) => {
    const from = Number(msg?.from) || 0;
    if (!asks.has(from)) return;
    const uid = asks.get(from);
    asks.delete(from);
    if (uid) engine.removePrompt?.(uid);
  });
  client.on('msg:summon_go', (msg) => {
    const name = String(msg?.from?.name || UNNAMED_PLAYER);
    const street = String(msg?.street || '');
    let went = false;
    const home = readAnyHomeStreet(street);
    const house = home?.room === 'street' ? doorHouse(msg?.door) : '';
    if (msg?.party === true) {
      went = engine.query?.('summonPartySpace', 'enter', engine) === true;
    } else if (isHallClubOrLibStreet(street)) {
      went = engine.query?.('hallRoomDirectEnter', { street, x: msg?.x }, engine) === true;
    } else if (home && house) {
      // Someone else's house: its front door on their home street, as walking out of it (inc_teleportation.js 663-665).
      went = engine.query?.('neighboursSummoned', { ...home, door: true }, engine) === true;
    } else if (home) {
      // G668: a home street, house, Tower floor, apartment, treehouse, model home, or Quarter lot is a visit (neighbours-mp-feature).
      went = engine.query?.('neighboursSummoned', { ...home, at: msg?.x }, engine) === true;
    } else {
      went = engine.query?.('teleportSummon', 'arrive', { street, x: msg?.x, y: msg?.y, label: streetLabel(engine, street) }, engine) === true;
    }
    if (!went) {
      line(SUMMON_TEXT.oops, 3400);
      return;
    }
    line(house ? SUMMON_TEXT.summonedDoor(name, house) : SUMMON_TEXT.summoned(name));
  });
  client.on('msg:summon_failed', (msg) => line(String(msg?.text || SUMMON_TEXT.oops), 3400));

  client.on('state', ({ state }) => {
    if (state === 'online') return;
    closeWaiting();
    for (const uid of asks.values()) if (uid) engine.removePrompt?.(uid);
    asks.clear();
    publish();
  });

  publish();
  return {
    client,
    get asking() { return asking; },
    get last() { return last; },
    ask,
    verbs,
  };
}

function ensure(engine) {
  if (session) return session;
  if (!isMp(engine)) return null;
  session = createSession(engine, engine.query('realtimeClient'));
  globalThis.groddleSummonMp = session;
  return session;
}

export const summonMpFeature = {
  id: SUMMON_MP_FEATURE_ID,

  /** Tests: the site's account calls a session makes (make() -> { teleportation() }). */
  _account(make) {
    makeAccount = make;
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine);
  },

  /** Another player (on the street or from a list): their menu plus Summon <name> with Teleportation V. */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    const extra = session.verbs(target);
    if (!extra.length) return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== SUMMON_VERB), ...extra];
  },

  runVerbOverride(target, verbId) {
    if (!session || verbId !== SUMMON_VERB || !target?.playerId) return null;
    return session.ask(target);
  },
};
