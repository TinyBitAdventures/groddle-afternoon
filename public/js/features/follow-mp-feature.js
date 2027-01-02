/**
 * Following another real player (registers G329 and G334). The words and
 * rules are js/follow-mp.js; who follows whom and where the leader went is
 * the server's (groddle-afternoon-server follow.go).
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')): in solo
 * nothing here runs, no hook answers, and the solo follow of the recorded
 * Glitches (game.js companionFollowState, &followdemo=) is untouched.
 *
 * - Another player's Glitch gains Follow (Stop following when you follow
 *   them), as the source's player menu had (InteractionMenuController.as
 *   592-614). The leader is asked "<name> would like to follow you." with OK
 *   and No thanks for 30 s; the asker waits ("Waiting for <name> to
 *   confirm...").
 * - Following: your Glitch walks after the leader at the solo follow's
 *   trailing gap, and when the server says the leader went somewhere
 *   (follow_go), it goes there too, landing the gap behind them. Any input
 *   (the arrow keys, WASD, Space) stops it (AvatarController.as
 *   _endFollowing). Social shows "Following <name>" with Stop; a leader
 *   sees "Followed by <names>" and a line for each who starts or stops.
 *   While Social is folded away the same pill stands in the HUD's right
 *   column, under the minimap and the route card (W589); on a phone it takes
 *   the top of the notices' room, and they start under it (style.css).
 * - I1288: a player who follows you has Evade <name> in their menu
 *   (main.js:3649-3658 break_follow); the server ends that one follow.
 * - Ticket 71, keeping pace as Glitch's server-driven follow did: game.js
 *   handleInput asks followSteer for the walk in place of coasting, so the
 *   follower walks at full speed (up to 1.3x when behind, js/follow-mp.js
 *   followSpeedLimit), is put at the trailing spot with a short fade when
 *   1000 px away or the leader has been off screen a moment, keeps walking
 *   under a card or a dialog (followActive), and jumps where the leader took
 *   off (the leader's movement samples; a triple jump comes as the wire word
 *   lift_triple, js/realtime-client.js), taking the same triple-jump step.
 * - Counted from what the server confirmed: Stalker, Non-Creepy Designation
 *   at the third street followed (follow_arrived streets, main.js:1479-1484);
 *   a teleport with followers (follow_teleported: teleportation_self_withfollowers,
 *   _5, _11 by kind, and the teleportation_self_withfollowers_3 flag of
 *   Three's a Cloud with 3 or more at teleport_complete); the Glitch Train
 *   (follow_train: glitch_train:<street> and the buff while on, the count
 *   started over when off, player.js:3141-3153).
 * - The game says it is teleporting (follow_teleport) when its own teleport
 *   lands (the teleportation feature's teleportation_self:<kind> counter);
 *   the server counts the followers.
 *
 * QA: canvas data followMpState (idle | asking:<id> | following:<id> |
 * leading:<n>), followMpFollowers (names), followMpStreets, followMpLast (the
 * last line), followMpTrain (chain:on|off), followMpJumps (take-offs jumped),
 * followMpPlaced (times put at the trailing spot); window.groddleFollowMp in
 * multiplayer.
 */

import {
  FOLLOW_ASK_SECONDS,
  FOLLOW_COUNTERS,
  FOLLOW_EVADE_VERB,
  FOLLOW_STALKER_STREETS,
  FOLLOW_STOP_VERB,
  FOLLOW_TEXT,
  FOLLOW_VERB,
  STALKER_ACHIEVEMENT_ID,
  FOLLOW_OFFSCREEN_MS,
  FOLLOW_PLACE_DISTANCE,
  FOLLOW_TAKEOFF_FLOOR,
  FOLLOW_TAKEOFF_STEADY,
  FOLLOW_TRAIL_DISTANCE,
  clearTakeoffLog,
  createTakeoffLog,
  endedText,
  followArrival,
  followSpeedLimit,
  followSteerVelocity,
  followVerbs,
  isFollowInputKey,
  leaderGrounded,
  nextTakeoff,
  noteLeaderSample,
  pruneTakeoffs,
  refusedText,
  takeoffDue,
  teleportCounters,
  teleportKindOf,
  trailingX,
} from '../follow-mp.js?v=f6eb2ef3';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { sharedStreet } from '../shared-street.js?v=db8ffbbe';
import { isHallClubOrLibStreet, readAnyHomeStreet } from '../neighbours-mp.js?v=f4321834';

export const FOLLOW_MP_FEATURE_ID = 'follow-mp';

let session = null;
let guard = false;

function isMp(engine) {
  return engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
}

const PILL_CSS = `
.mp-follow { display: inline-flex; align-items: center; gap: var(--sp-3); padding: 0.2rem 0.55rem; border-radius: var(--radius-pill); color: var(--c-violet-31); background: color-mix(in srgb, var(--surface-lilac) 95%, transparent); box-shadow: var(--shadow-1); }
.mp-follow[hidden] { display: none; }
.mp-follow > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-follow > button { position: relative; flex: none; min-height: 22px; padding: 0 var(--sp-4); border: 0; border-radius: var(--radius-pill); color: var(--accent); background: var(--surface-parchment); font: inherit; font-weight: 700; cursor: pointer; }
.mp-follow > button:hover { background: var(--surface-hover); }
.mp-follow > button:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
@media (pointer: coarse) { .mp-follow > button::before { content: ''; position: absolute; inset: -11px -6px; } }
.mp-follow.is-hud { position: absolute; z-index: var(--z-hud); top: var(--follow-top, calc(var(--hud-h, 44px) + var(--safe-t, 0px) + 12px)); right: max(var(--hud-inset, 8px), var(--inset-r, 0px)); box-sizing: border-box; max-width: min(300px, calc(100% - 32px)); min-height: 28px; padding: var(--sp-1) var(--sp-1) var(--sp-1) var(--sp-5); border: 1px solid var(--border); color: var(--text); background: var(--surface-card); font: 700 var(--fs-sm)/var(--lh-tight) var(--font-ui); }
.mp-bar .mp-follow button { padding: 0.05rem var(--sp-4); background: var(--surface-bright); box-shadow: inset 0 0 0 1px var(--c-violet-80); }
`;

function createSession(engine, client) {
  /** Who you follow ({ id, name }), whose answer you wait for, who follows you. */
  let following = null;
  let asking = null;
  let followers = [];
  let streets = 0;
  let last = '';
  let train = '';
  /** The leader's prompts for asks (asker id -> prompt uid). */
  const asks = new Map();
  /** A go the game is still travelling for, and the newest one waiting behind it. */
  let travelling = null;
  let queued = null;
  let pill = null;
  /** Ticket 71: the leader's movement samples and take-off points, the off-screen clock, the counts. */
  const takeoffs = createTakeoffLog();
  let offscreenSince = 0;
  let placedAt = -Infinity;
  let jumps = 0;
  let placed = 0;
  const clock = () => globalThis.performance?.now?.() ?? Date.now();

  function line(text, toastMs = 0) {
    if (!text) return;
    last = text;
    engine.pushActivity?.(text);
    if (toastMs) engine.toast?.(text, toastMs);
    publish();
  }

  /** W589: Social holds the pill; while it is folded away nothing of it shows, so the pill stands in the HUD. */
  const inHud = () => engine.social?.isOpen?.() === false;
  let placedPill = -Infinity;

  /** In the HUD's right column: under the lowest of what stands there (a phone has its own place, style.css). */
  function placePill() {
    const root = pill.parentElement;
    const top = root.getBoundingClientRect().top;
    let at = 0;
    for (const sel of ['.street-minimap', '.smm-show', '.route-gps']) {
      const r = root.querySelector(sel)?.getBoundingClientRect();
      if (r?.width && r.height) at = Math.max(at, r.bottom - top + 6);
    }
    const was = pill.style.getPropertyValue('--follow-top');
    const now = at ? `${Math.round(at)}px` : '';
    if (was !== now) pill.style.setProperty('--follow-top', now);
  }

  function ensurePill() {
    if (typeof document === 'undefined') return null;
    const hud = inHud() && (following || followers.length) ? document.getElementById('game-root') : null;
    const bar = document.querySelector('[data-realtime-bar]') || hud || engine.social?.statusSlot || null;
    if (!bar) return null;
    if (pill) {
      if (pill.parentElement !== bar) bar.append(pill);
      pill.classList?.toggle('is-hud', bar === hud);
      return pill;
    }
    if (!document.getElementById('follow-mp-css')) {
      const style = document.createElement('style');
      style.id = 'follow-mp-css';
      style.textContent = PILL_CSS;
      document.head.append(style);
    }
    pill = document.createElement('span');
    pill.className = 'mp-follow';
    pill.hidden = true;
    pill.dataset.followPill = '';
    const text = document.createElement('span');
    text.dataset.followPillText = '';
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.dataset.followStop = '';
    stop.textContent = FOLLOW_TEXT.pillStop;
    stop.title = FOLLOW_TEXT.stopTip;
    stop.addEventListener('click', () => {
      if (following) stopFollowing();
      else if (followers.length) stopLeading();
    });
    pill.append(text, stop);
    bar.append(pill);
    pill.classList?.toggle('is-hud', bar === hud);
    return pill;
  }

  function publish() {
    const state = following ? `following:${following.id}` : asking ? `asking:${asking.id}` : followers.length ? `leading:${followers.length}` : 'idle';
    engine.setData?.('followMpState', state);
    engine.setData?.('followMpFollowers', followers.map((f) => f.name).join(','));
    engine.setData?.('followMpStreets', String(streets));
    engine.setData?.('followMpLast', last);
    engine.setData?.('followMpTrain', train);
    engine.setData?.('followMpJumps', String(jumps));
    engine.setData?.('followMpPlaced', String(placed));
    const p = ensurePill();
    if (!p) return;
    const text = p.querySelector('[data-follow-pill-text]');
    const stop = p.querySelector('[data-follow-stop]');
    if (following) {
      text.textContent = FOLLOW_TEXT.pillFollowing(following.name);
      stop.textContent = FOLLOW_TEXT.pillStop;
      stop.title = FOLLOW_TEXT.stopTip;
      stop.hidden = false;
      p.hidden = false;
    } else if (followers.length) {
      const names = followers.map((f) => f.name);
      text.textContent = FOLLOW_TEXT.pillLed(names.length > 1 && p.classList?.contains('is-hud') ? [`${names.length} players`] : names);
      stop.textContent = FOLLOW_TEXT.pillStopLeading;
      stop.title = FOLLOW_TEXT.stopLeadingTip;
      stop.hidden = false;
      p.hidden = false;
    } else {
      p.hidden = true;
    }
    text.title = following ? text.textContent : FOLLOW_TEXT.pillLed(followers.map((f) => f.name));
    placedPill = -Infinity;
  }

  function closeWaiting() {
    if (asking?.uid) engine.removePrompt?.(asking.uid);
    asking = null;
  }

  function stopFollowing({ quiet = false } = {}) {
    if (!following) return false;
    client.send('follow_stop', {});
    // The walk stops now; the server's follow_ended says the line.
    following = { ...following, stopping: true, quiet: quiet === true };
    queued = null;
    publish();
    return true;
  }

  /** I1288: the leader ends one follow; the server checks that they really follow you. */
  function evade(target) {
    const id = Number(target?.playerId) || 0;
    if (!followers.some((f) => f.id === id)) return false;
    client.send('follow_evade', { id });
    return true;
  }

  /** Stop leading: dismiss every player currently following you (Locutus chat, 2027-01-01). */
  function stopLeading() {
    if (!followers.length) return false;
    for (const f of [...followers]) {
      client.send('follow_evade', { id: f.id });
    }
    return true;
  }

  function ask(target) {
    const id = Number(target?.playerId) || 0;
    if (!id) return false;
    client.send('follow_start', { id });
    return true;
  }

  // —— The server's answers ——
  client.on('msg:follow_asked', (msg) => {
    const id = Number(msg?.id) || 0;
    if (!id) return;
    // Someone you block: the server refuses their ask (follow.go); if one comes, it is a no unseen.
    if (engine.query?.('realtimeHidden', id)) {
      client.send('follow_answer', { id, accept: false });
      return;
    }
    const name = String(msg.name || UNNAMED_PLAYER);
    if (asks.has(id)) engine.removePrompt?.(asks.get(id));
    const answer = (accept) => {
      asks.delete(id);
      client.send('follow_answer', { id, accept });
    };
    const uid = engine.prompt?.({
      text: FOLLOW_TEXT.asked(name),
      choices: [{ label: FOLLOW_TEXT.ok, value: 'accept' }, { label: FOLLOW_TEXT.noThanks, value: 'decline' }],
      timeout: FOLLOW_ASK_SECONDS,
      timeoutValue: 'decline',
      onChoice: (v) => answer(v === 'accept'),
      onTimeout: () => answer(false),
    });
    asks.set(id, uid || '');
    last = `asked:${name}`;
    publish();
  });
  client.on('msg:follow_ask_gone', (msg) => {
    const id = Number(msg?.id) || 0;
    if (!asks.has(id)) return;
    const uid = asks.get(id);
    asks.delete(id);
    if (uid) engine.removePrompt?.(uid);
  });
  client.on('msg:follow_waiting', (msg) => {
    closeWaiting();
    const name = String(msg?.name || 'them');
    asking = { id: Number(msg?.id) || 0, name, uid: '' };
    asking.uid = engine.prompt?.({ text: FOLLOW_TEXT.waiting(name), choices: [{ label: FOLLOW_TEXT.ok, value: 'ok' }], timeout: FOLLOW_ASK_SECONDS }) || '';
    last = FOLLOW_TEXT.waiting(name);
    publish();
  });
  client.on('msg:follow_refused', (msg) => {
    closeWaiting();
    line(refusedText(msg?.why, msg?.name), 3400);
  });
  client.on('msg:follow_too_far', (msg) => line(FOLLOW_TEXT.tooFar(String(msg?.name || 'They')), 3400));
  client.on('msg:follow_started', (msg) => {
    closeWaiting();
    following = { id: Number(msg?.id) || 0, name: String(msg?.name || 'them') };
    streets = Math.max(1, Number(msg?.streets) || 1);
    clearTakeoffLog(takeoffs, String(engine.streetTsid || ''));
    offscreenSince = 0;
    // Chat #4: a sitting player starts following right away instead of staying pinned to their seat.
    // Also cancel any active click-to-walk so the next animation frame doesn't immediately drop follow.
    engine.endWalk?.('follow');
    engine.standPlayer?.('walk');
    line(FOLLOW_TEXT.started(following.name), 2800);
  });
  client.on('msg:follow_list', (msg) => {
    const before = new Map(followers.map((f) => [f.id, f.name]));
    followers = (Array.isArray(msg?.followers) ? msg.followers : [])
      .map((f) => ({ id: Number(f?.id) || 0, name: String(f?.name || UNNAMED_PLAYER) }))
      .filter((f) => f.id);
    const added = Number(msg?.added) || 0;
    const removed = Number(msg?.removed) || 0;
    if (added) line(FOLLOW_TEXT.followedBy(followers.find((f) => f.id === added)?.name || UNNAMED_PLAYER), 2600);
    else if (removed && before.has(removed)) line(msg?.why === 'evaded' ? FOLLOW_TEXT.evadedBy(before.get(removed)) : FOLLOW_TEXT.unfollowedBy(before.get(removed)), 2400);
    else publish();
  });
  // The leader's movement as it comes (realtime-client 'moved'): where they took off.
  client.on('moved', (p) => {
    if (!following || Number(p?.id) !== following.id) return;
    const street = String(engine.streetTsid || '');
    if (takeoffs.street !== street) clearTakeoffLog(takeoffs, street);
    noteLeaderSample(takeoffs, { x: p.x, y: p.y, dir: p.dir, anim: p.anim, triple: p.triple === true, t: clock() });
  });
  client.on('msg:follow_ended', (msg) => {
    const name = String(msg?.name || following?.name || 'them');
    const quiet = following?.quiet === true;
    clearTakeoffLog(takeoffs);
    following = null;
    travelling = null;
    queued = null;
    streets = 0;
    line(endedText(msg?.why, name), msg?.why === 'stopped' ? (quiet ? 0 : 2200) : 3400);
  });
  client.on('msg:follow_go', (msg) => {
    if (!following || following.stopping || Number(msg?.id) !== following.id) return;
    queued = { street: String(msg.street || ''), arrive: followArrival(msg), via: String(msg.via || 'walk') };
    pump();
  });
  client.on('msg:follow_arrived', (msg) => {
    if (!following || Number(msg?.id) !== following.id) return;
    streets = Math.max(streets, Number(msg.streets) || 0);
    if (streets >= FOLLOW_STALKER_STREETS && !engine.unlockedAchievements?.includes(STALKER_ACHIEVEMENT_ID)) {
      // main.js:1482-1484: achievements_grant('stalker_noncreepy_designation').
      if (engine.grantAchievement('stalker_noncreepy_designation')) engine.save?.();
    }
    publish();
  });
  client.on('msg:follow_teleported', (msg) => {
    const out = teleportCounters({ kind: msg?.kind, followers: msg?.followers, complete: msg?.complete });
    // inc_teleportation.js 404-414 / 533-542: achievements_increment(group, kind).
    if (out.one) engine.achievement(`teleportation_self_withfollowers:${out.kind}`, 1);
    if (out.five) engine.achievement(`teleportation_self_withfollowers_5:${out.kind}`, 1);
    if (out.eleven) engine.achievement(`teleportation_self_withfollowers_11:${out.kind}`, 1);
    // inc_teleportation.js 1054-1056: quests_set_flag (Three's a Cloud, r335).
    if (out.cloud) {
      engine.questFlag?.(FOLLOW_COUNTERS.cloudFlag);
      engine.achievement('teleportation_self_withfollowers_3', 1);
    }
    last = `teleported:${Number(msg?.followers) || 0}:${Number(msg?.complete) || 0}`;
    engine.save?.();
    publish();
  });
  client.on('msg:follow_train', (msg) => {
    const street = String(msg?.street || '');
    train = `${Number(msg?.chain) || 0}:${msg?.on ? 'on' : 'off'}`;
    if (msg?.on === true && street) {
      // player.js:3146-3147: achievements_increment('glitch_train', location) and the buff.
      engine.achievement(`glitch_train:${street}`, 1);
      if (!engine.hasBuff?.(FOLLOW_COUNTERS.train)) engine.applyBuff('glitch_train');
    } else if (engine.hasBuff?.(FOLLOW_COUNTERS.train)) {
      // achievements_reset_group: the Glitch Train is a continuous count.
      engine.resetAchievementCounter?.(FOLLOW_COUNTERS.train);
      engine.removeBuff?.(FOLLOW_COUNTERS.train);
    }
    publish();
  });
  client.on('state', ({ state }) => {
    // Off the server: the follow is gone (a new socket starts unfollowed).
    if (state === 'online') return;
    if (following || followers.length || asking) {
      const hadActive = Boolean(following || followers.length);
      closeWaiting();
      for (const uid of asks.values()) if (uid) engine.removePrompt?.(uid);
      asks.clear();
      following = null;
      followers = [];
      travelling = null;
      queued = null;
      if (hadActive) line(FOLLOW_TEXT.reconnected, 2800);
      else publish();
    }
  });

  /** Travel after the leader, one go at a time (the newest wins). */
  function pump() {
    if (travelling || !queued || !following) return;
    const go = queued;
    queued = null;
    if (!go.street || go.street === engine.streetTsid) return;
    const home = readAnyHomeStreet(go.street);
    const hallRoom = isHallClubOrLibStreet(go.street);
    if (home || hallRoom) {
      travelling = go;
      line(FOLLOW_TEXT.going(following.name));
      const req = hallRoom
        ? engine.query?.('hallRoomDirectEnter', { street: go.street, x: go.arrive?.x, y: go.arrive?.y }, engine)
        : engine.query?.('neighboursFollowed', { ...home, at: go.arrive?.x, y: go.arrive?.y }, engine);
      if (req !== true && !req?.then) {
        travelling = null;
        if (following) {
          line(FOLLOW_TEXT.private(following.name));
          stopFollowing({ quiet: true });
        }
        pump();
        return;
      }
      Promise.resolve(req)
        .then((ok) => {
          travelling = null;
          if (following && ok === false) {
            line(FOLLOW_TEXT.private(following.name));
            stopFollowing({ quiet: true });
          }
          pump();
        })
        .catch(() => {
          travelling = null;
          if (following) stopFollowing();
        });
      return;
    }
    if (!engine.streetExists?.(go.street)) {
      line(FOLLOW_TEXT.lost(following.name), 3400);
      stopFollowing({ quiet: true });
      return;
    }
    travelling = go;
    line(FOLLOW_TEXT.going(following.name));
    Promise.resolve(engine.travel?.(go.street, { via: 'follow', arrive: go.arrive || undefined }))
      .then((plan) => {
        travelling = null;
        if (following && plan && plan.reason === 'feature_gate') {
          // #549: the leader went where you may not go (a street still being built says the
          // signpost's line, game.js travelTo toasts it); the follow ends there.
          line(FOLLOW_TEXT.private(following.name));
          stopFollowing({ quiet: true });
        } else if (following && plan && plan.ok === false && plan.reason !== 'already_here') {
          line(FOLLOW_TEXT.lost(following.name), 3400);
          stopFollowing({ quiet: true });
        }
        pump();
      })
      .catch(() => {
        travelling = null;
        if (following) stopFollowing();
      });
  }

  // Any input of yours stops it (AvatarController.as _endFollowing), unless a modal/card/overlay or Camera Mode owns the keyboard.
  window.addEventListener('keydown', (e) => {
    if (!following || following.stopping || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (engine.query?.('cameraModeActive', engine) === true) return;
    if (engine.busy?.({ ignoreHome: true, ignoreInstance: true, ignoreHold: true })) return;
    if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if (e.target?.closest?.('[role="dialog"], [aria-modal="true"], dialog, .modal, .card, .prompt-card, .social-drawer, .hx-win')) return;
    if (isFollowInputKey(e.key)) stopFollowing();
  }, true);

  return {
    client,
    get following() { return following; },
    get followers() { return followers; },
    get asking() { return asking; },
    get streets() { return streets; },
    get last() { return last; },
    ask,
    evade,
    stopLeading,
    stop: stopFollowing,
    verbs(target) {
      const follower = followers.find((f) => f.id === Number(target.playerId));
      return followVerbs({ targetId: target.playerId, targetName: target.label || follower?.name || '', followsYou: Boolean(follower), followingId: following?.id || 0, followingName: following?.name || asking?.name || '', asking: asking?.id || 0 });
    },
    /** game.js teleportation: the leader's own teleport landed (teleportation_self:<kind>). */
    teleported(kind) {
      // R31: the street the server knows you on ('' in a place of your own: followers stay behind).
      const street = sharedStreet(engine);
      if (!followers.length || !street) return;
      client.send('follow_teleport', { street, kind });
    },
    tick() {
      const hud = Boolean(pill?.classList?.contains('is-hud'));
      if (!pill?.isConnected || ((following || followers.length) && hud !== inHud())) publish();
      if (hud && !pill.hidden && clock() - placedPill > 500) {
        placedPill = clock();
        placePill();
      }
    },
    /** game.js handleInput: the follow walks the avatar now (also under a card). */
    get active() {
      return Boolean(following && !following.stopping && !travelling && leaderSprite());
    },
    steer,
  };

  function leaderSprite() {
    const root = following ? globalThis.groddleRealtime?.remotes?.get?.(following.id)?.root : null;
    return root && !root.destroyed ? root : null;
  }

  function onScreen(x, y) {
    const cam = engine.camera;
    if (!cam || !Number.isFinite(cam.w) || !Number.isFinite(cam.h)) return true;
    const m = 40;
    return x >= cam.x - m && x <= cam.x + cam.w + m && y >= cam.y - m && y <= cam.y + cam.h + m;
  }

  /**
   * Ticket 71: this frame's follow for game.js handleInput, in place of
   * coasting ({ vx, jump, triple, place }), or null when not following.
   * `max` is the walk speed with buffs, `now` the movement clock.
   */
  function steer({ max = 4.4, now = clock() } = {}) {
    if (!following || following.stopping || travelling) return null;
    const player = engine.player;
    const leader = leaderSprite();
    if (!player || !leader || engine.acting?.()) return null;
    const street = String(engine.streetTsid || '');
    if (takeoffs.street !== street) clearTakeoffLog(takeoffs, street);
    const last = takeoffs.last;
    const grounded = last ? leaderGrounded(last.anim) : true;
    // Lost: far away, or the leader off screen a moment; put at the trailing spot once they stand.
    const far = Math.hypot(leader.x - player.x, leader.y - player.y) > FOLLOW_PLACE_DISTANCE;
    if (onScreen(leader.x, leader.y)) offscreenSince = 0;
    else if (!offscreenSince) offscreenSince = now;
    const lost = far || (offscreenSince && now - offscreenSince >= FOLLOW_OFFSCREEN_MS);
    if (lost && grounded && now - placedAt > 1500) {
      placedAt = now;
      offscreenSince = 0;
      placed += 1;
      clearTakeoffLog(takeoffs, street);
      const dir = last ? last.dir : (leader.x >= player.x ? 1 : -1);
      publish();
      return { vx: 0, jump: false, triple: false, place: { x: leader.x - dir * FOLLOW_TRAIL_DISTANCE, y: leader.y, leaderX: leader.x, leaderY: leader.y } };
    }
    pruneTakeoffs(takeoffs, player.x, now, player.y);
    const next = nextTakeoff(takeoffs);
    const gap = Math.abs(leader.x - player.x);
    // #2017: while airborne, steer toward the leader's actual x instead of trailingX (72 px behind,
    // which often hangs over empty air off a small ledge and brakes the follower mid-air).
    let target = player.onGround ? trailingX(player.x, leader.x) : leader.x;
    // #2017: when a take-off is queued on/near our floor, always steer toward it at full run-up speed
    // even if the leader jumped straight up, stopped right past it, or turned back on an upper ledge.
    const nextNearFloor = Boolean(next && Math.abs(player.y - next.y) <= FOLLOW_TAKEOFF_FLOOR + 24);
    if (nextNearFloor) {
      const passedSide = (player.x - next.x) * next.dir > 0;
      target = passedSide ? next.x : next.x + next.dir * 80;
    }
    // No catch-up in the air or just before a take-off: the jump starts at the leader's walk.
    const steady = !player.onGround || (nextNearFloor && (next.x - player.x) * next.dir >= 0 && Math.abs(next.x - player.x) < FOLLOW_TAKEOFF_STEADY);
    const limit = steady ? max : followSpeedLimit(gap, max);
    const vx = followSteerVelocity(player.x, target, player.vx, limit);
    if (next && takeoffDue(next, { x: player.x, y: player.y, vx, onGround: player.onGround })) {
      takeoffs.points.shift();
      jumps += 1;
      publish();
      return { vx, jump: true, triple: next.triple, place: null };
    }
    return { vx, jump: false, triple: false, place: null };
  }
}

function ensure(engine) {
  if (session) return session;
  if (!isMp(engine)) return null;
  session = createSession(engine, engine.query('realtimeClient'));
  globalThis.groddleFollowMp = session;
  return session;
}

export const followMpFeature = {
  id: FOLLOW_MP_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick();
  },

  /** Ticket 71: game.js handleInput keeps walking a follower under a card (true), else null. */
  followActive(engine) {
    if (engine?.mode !== 'multiplayer' || !session) return null;
    return session.active ? true : null;
  },

  /** #1961: any movement input (touch stick, tap-to-walk, jump, sitting) or engine.stopFollowing() cancels MP follow. */
  stopMpFollow(engine) {
    if (engine?.mode !== 'multiplayer' || !session?.following || session.following.stopping) return null;
    session.stop();
    return true;
  },

  /** /stoplead: dismiss every player currently following you. */
  followStopLeading(engine) {
    if (engine?.mode !== 'multiplayer' || !session) return { ok: false, line: FOLLOW_TEXT.notLeading };
    if (!session.stopLeading()) return { ok: false, line: FOLLOW_TEXT.notLeading };
    return { ok: true };
  },

  /** Ticket 71: the follow's walk, jump and placing for game.js handleInput (follow-mp.js followSteer). */
  followSteer(engine, ctx = {}) {
    if (engine?.mode !== 'multiplayer' || !session) return null;
    return session.steer(ctx);
  },

  onEvent(counter, amount, engine) {
    if (engine.mode !== 'multiplayer' || !session) return;
    const kind = teleportKindOf(counter);
    if (kind) session.teleported(kind);
  },

  /** Another player's Glitch: its menu plus Follow or Stop following. */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => v.id !== FOLLOW_VERB && v.id !== FOLLOW_STOP_VERB && v.id !== FOLLOW_EVADE_VERB), ...session.verbs(target)];
  },

  runVerbOverride(target, verbId) {
    if (!session || !target?.playerId) return null;
    if (verbId === FOLLOW_VERB) return session.ask(target);
    if (verbId === FOLLOW_STOP_VERB) return session.stop() || true;
    if (verbId === FOLLOW_EVADE_VERB) return session.evade(target) || true;
    return null;
  },

  /** QUESTS (G329): Three's a Cloud is offered once following another player works. */
  followReady(engine) {
    return engine?.mode === 'multiplayer' && session ? true : null;
  },
};
