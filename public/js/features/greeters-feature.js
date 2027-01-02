/**
 * Greeters (Austin 2026-11-28, report #773): players at level 10 or more who finished the tutorial
 * (played to its end: skipping it does not count; a character from before the tutorial, status 'off', counts as
 * finished, Austin 2026-11-28) opt in, wear a Greeter Badge and are called to new players who wave their Greeter Twig. The words,
 * verbs and rules are js/greeters.js (sources there); who is a greeter is the site's
 * (groddle-afternoon-site src/Greeters.php, groddle/v1/greeters/*, through js/minn-account.js);
 * who is free, the summons rounds and the move are the realtime server's
 * (groddle-afternoon-server greeters.go, whose header lists the frames).
 *
 * - The Greeter Twig (greeter_twig.js): check availability asks the server; nobody free is the
 *   occupied prompt, else "Would you like to summon one?" Yes / Nevermind. Yes uses the twig up and
 *   the server asks free greeters, three at a time every 8 s. The new player hears who is coming,
 *   then "Your greeter has arrived!" when they land; nobody coming is the familiar's apology (ours:
 *   the twig comes back). remove asks first, then the twig is gone. It can't be dropped (soulbound,
 *   takeable.js:120). Solo: check availability is greyed with why.
 * - The Greeter Badge (bag_greeter_badge.js), a bag in the pack that can't be dropped, given or
 *   traded: top up (what the source gave, and the welcome note; ours: once a real day), mute and
 *   unmute (muted by default; trainees unmute too and are called, #868), teleport out (back to
 *   where the last call took you), request backup (in a greeting location).
 * - A free greeter is asked "<name> is ready to be greeted in <street>. Can you help?" (or a backup
 *   call), I am eager! / I am busy!; eager and first lands 150 px left of the new player. A greeter
 *   who is dead or held somewhere answers busy unseen.
 * - Ratings: the full greeter of a trainee is asked "How did <name> do on this greet with you?" and
 *   the new player "Did <name> help?" (ours) when the greet ends, Great! / Meh., sent to the site with
 *   the server's signed token.
 * - Menu > Groups gains a Greeters section (opt in or out, or why not yet) and the Greeters channel.
 *   On load the badge follows the site's state; greeter_changed (the site changed it: graduated,
 *   removed, an administrator) asks again. Graduating says so and tells the greeters chat.
 * - Summon <name> on another online greeter while you stand in a greeting location, free
 *   (main.js 3661, 3879): summon-mp-feature asks greeterSummon here.
 *
 * - New players online (Austin 2026-12-30: "Maybe the Greeters get access to see level 5 and under?"): Greeters
 *   get a list in People, Groups, under the channels: name, level, street and Say hi (an IM). The server decides
 *   who is on it and who may ask (greeters_new.go); it is asked while the list is on screen, every 20 s.
 *
 * QA: canvas data greeterState (<gr|none>:<muted|on>:<greeting|->), greeterLast (the last line or
 * event); window.groddleGreeters (check, summon, answer, rate, optIn, optOut, load, state).
 */

import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { countWords } from '../words.js?v=274023af';
import { MUSICBLOCK_CATALOG } from '../musicblocks.js?v=70f7289a';
import {
  BACKUP_ASK_SECONDS,
  BADGE,
  BADGE_DESC,
  GREETER_TEXT,
  GREETING_SOUND,
  SUMMON_ASK_SECONDS,
  TWIG,
  NEW_PLAYERS_TEXT,
  WELCOME_NOTE,
  askedText,
  badgeVerbs,
  dayKey,
  grOf,
  newPlayersOf,
  normalizeGreeterState,
  rateText,
  sectionText,
  stateChange,
  TOP_UP_NAMES,
  topUpPlan,
  toppedUpText,
  twigVerbs,
} from '../greeters.js?v=4c58034f';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { STREET_INDEX } from '../street-loader.js?v=cb1145ad';
import { readHomeStreet } from '../neighbours-mp.js?v=f4321834';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { giveCarriedNote } from './street-furniture-feature.js?v=96e5e506';
import { avatarOf } from '../ui/buddy-face.js?v=21ab86ac';
import { peopleWindow, swBtn, swEl, swIcon, swRow } from '../ui/social-window.js?v=71429057';

export const GREETERS_FEATURE_ID = 'greeters';

// bag_greeter_badge.js 1-6, tags no_rube, greeter, no_trade (437-441); no takeable include, so no drop or give.
ensureItem(BADGE, { label: 'Greeter Badge', desc: BADGE_DESC, baseCost: 0, sellable: false, donatable: false, tags: ['no_rube', 'greeter', 'no_trade'], namePlural: 'Greeter Badges' });

const HERE_FOR_MS = 15000;
/** The new players' list is asked for this often while it is on screen. */
const NEW_PLAYERS_EVERY_MS = 20000;

/** What the save keeps: the badge's mute, where teleport out goes, the day of the last top up, a twig owed back. */
let slice = { muted: true, back: null, topUpDay: '', twigOwed: false, gr: '' };
let session = null;

function isMp(engine) {
  return engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
}

/**
 * W14: count of `cls` held outside the pack (any home cabinet, stored bag, display box via
 * homes-feature storedStacksOf / homeItemsHeld, or packed Moving Box via moving-box-feature
 * storedStacksOf), so a legacy Greeter Badge stashed in a cabinet never causes syncBadge to mint
 * a duplicate 16-slot bag.
 */
function storedCount(engine, cls) {
  const countRows = (rows, depth = 0) => {
    let n = 0;
    for (const r of Array.isArray(rows) ? rows : []) {
      if (!r || typeof r !== 'object') continue;
      const c = r.count == null ? 1 : Math.floor(Number(r.count));
      if ((r.classTsid ?? r.cls) === cls && c > 0) n += c;
      if (depth < 3 && Array.isArray(r.contents)) n += countRows(r.contents, depth + 1);
    }
    return n;
  };
  let fromStacks = 0;
  if (typeof engine?.collect === 'function') {
    fromStacks = countRows(engine.collect('storedStacksOf', cls, engine));
  } else {
    const stacks = engine?.query?.('storedStacksOf', cls, engine);
    if (Array.isArray(stacks)) fromStacks = countRows(stacks);
  }
  const held = Math.max(0, Math.floor(Number(engine?.query?.('homeItemsHeld')?.[cls]) || 0));
  return Math.max(fromStacks, held);
}

function streetLabel(engine, tsid) {
  const feature = engine.query?.('labelFor', tsid, engine);
  if (feature?.street) return feature.street;
  const s = STREET_INDEX.streets || {};
  const meta = s[tsid] || s[String(tsid).replace(/^G/, 'L')] || s[String(tsid).replace(/^L/, 'G')];
  return meta?.label || '';
}

function normalizeSlice(raw) {
  const back = raw?.back && typeof raw.back.street === 'string' && raw.back.street
    ? { street: raw.back.street.slice(0, 64), x: Number(raw.back.x) || 0, y: Number(raw.back.y) || 0 }
    : null;
  return {
    muted: raw?.muted !== false,
    back,
    topUpDay: typeof raw?.topUpDay === 'string' ? raw.topUpDay.slice(0, 10) : '',
    twigOwed: raw?.twigOwed === true,
    gr: ['f', 't'].includes(raw?.gr) ? raw.gr : '',
  };
}

function createSession(engine, client, { account = null } = {}) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const site = account || createMinnAccount({ baseUri: globalThis.document?.baseURI || '', nonce: boot.nonce || '' });
  /** The site's state for me (normalizeGreeterState), null until it loads. */
  let state = null;
  /** The server's word: my gr and whether I stand in a greeting location. */
  let gr = slice.gr;
  let greeting = false;
  /** Online greeters (greeter_roster), for the free summons verb. */
  let roster = new Set();
  /** The server said a greeter stands here, until this time. */
  let hereUntil = 0;
  /** 'check' while a check availability is out. */
  let asking = '';
  /** Prompts of calls to me: uid -> prompt uid. */
  const asks = new Map();
  let last = '';
  /** Times this socket was told the saved mute after its greeter_state differed. */
  let resyncs = 0;
  let loading = null;
  let busy = false;
  /** The server's last answer, or null: none yet (a server from before it never answers, and no list shows). */
  let fresh = null;
  let freshAsked = 0;
  let freshRow = null;
  let freshWanted = false;

  function publish() {
    engine.setData?.('greeterState', `${gr || 'none'}:${slice.muted ? 'muted' : 'on'}:${greeting ? 'greeting' : '-'}`);
    engine.setData?.('greeterLast', last);
  }

  function note(text) {
    last = String(text || '');
    publish();
  }

  function line(text, toastMs = 0) {
    if (!text) return;
    engine.pushActivity?.(text);
    if (toastMs) engine.toast?.(text, toastMs);
    note(text);
  }

  function online() {
    return client.state === 'online';
  }

  function modal(text, choices, onChoice, title = '') {
    engine.prompt?.({ modal: true, title, text, choices, onChoice });
  }

  function familiar(title, text, ok) {
    if (typeof engine.scriptedDialogue === 'function') {
      engine.scriptedDialogue({ title, kicker: 'Magic Rock', look: 'conversation', beats: [{ text, response: ok }] });
    } else modal(text, [{ label: ok, value: 'ok' }], null, title);
  }

  function save() {
    engine.save?.();
  }

  function giveTwigBack() {
    if (!slice.twigOwed) return;
    slice.twigOwed = false;
    if (countItem(engine.inv, TWIG) + storedCount(engine, TWIG) > 0) {
      save();
      return;
    }
    addItem(engine.inv, TWIG, 1);
    engine.refreshPack?.();
    save();
    line(GREETER_TEXT.twigBack);
  }

  // —— The twig (the new player's side) ——
  function check() {
    if (!online()) {
      line(GREETER_TEXT.online, 3200);
      return false;
    }
    if (Date.now() < hereUntil) {
      line(GREETER_TEXT.here, 3200);
      return false;
    }
    if (!client.send('greeter_check', {})) {
      line(GREETER_TEXT.online, 3200);
      return false;
    }
    asking = 'check';
    // greeter_twig.js 139: "Ok, we're looking to see if anyone is available..." in the activity feed.
    line(GREETER_TEXT.searching);
    return true;
  }

  function summon() {
    if (countItem(engine.inv, TWIG) < 1) return false;
    if (!client.send('greeter_summon', {})) {
      line(GREETER_TEXT.online, 3200);
      return false;
    }
    // modal_callback 186-201: the summons goes out, the Fantastic! prompt, and the twig is used up.
    removeItem(engine.inv, TWIG, 1);
    slice.twigOwed = true;
    engine.refreshPack?.();
    save();
    modal(GREETER_TEXT.summoned, [{ label: GREETER_TEXT.thanks, value: 'ok' }], null, GREETER_TEXT.availTitle);
    note('summoned');
    return true;
  }

  client.on('msg:greeter_available', (msg) => {
    asking = '';
    if (msg?.here === true) {
      hereUntil = Date.now() + HERE_FOR_MS;
      line(GREETER_TEXT.here, 3200);
      return;
    }
    if (!(Number(msg?.free) > 0)) {
      modal(GREETER_TEXT.occupied, [{ label: GREETER_TEXT.ok, value: 'ok' }], null, GREETER_TEXT.availTitle);
      note('occupied');
      return;
    }
    modal(GREETER_TEXT.offer, [{ label: GREETER_TEXT.yes, value: 'ok' }, { label: GREETER_TEXT.nevermind, value: 'cancel' }], (v) => {
      if (v === 'ok') summon();
      else modal(GREETER_TEXT.veryWell, [{ label: GREETER_TEXT.willDo, value: 'ignore' }], null, GREETER_TEXT.availTitle);
    }, GREETER_TEXT.availTitle);
    note('offer');
  });
  client.on('msg:greeter_summon_refused', (msg) => {
    asking = '';
    if (msg?.why === 'here') hereUntil = Date.now() + HERE_FOR_MS;
    giveTwigBack();
    if (msg?.text) line(String(msg.text), 3200);
  });
  function none(msg) {
    // why "gone": the summons ended because this character went away (a reload, a dropped socket):
    // only the twig comes back, no apology (greeters.go oweNone, R3).
    if (msg?.why !== 'gone') familiar(GREETER_TEXT.apologyTitle, String(msg?.text || GREETER_TEXT.apology), GREETER_TEXT.okThanks);
    note(msg?.why === 'gone' ? 'none:gone' : 'none');
    giveTwigBack();
  }
  client.on('msg:greeter_none', none);
  // R3: owed until saved (groddle-afternoon-server owe.go): the twig comes back whatever socket is next.
  client.owed?.('greeter_none', none);
  // R3: a page online again while its save owes the twig back asks what became of the summons.
  function syncTwig() {
    if (slice.twigOwed && online()) client.send('greeter_sync', {});
  }
  client.on('state', (ev) => {
    if (ev?.state === 'online') syncTwig();
  });
  syncTwig();
  client.on('msg:greeter_summon_status', (msg) => {
    if (!slice.twigOwed || msg?.open === true) return;
    if (msg?.greeted === true) {
      // A greeter took the summons while this page was away: the twig was used.
      slice.twigOwed = false;
      save();
      note('summons:greeted');
      return;
    }
    note('summons:ended');
    giveTwigBack();
  });
  client.on('msg:greeter_coming', (msg) => {
    slice.twigOwed = false;
    save();
    line(GREETER_TEXT.coming(String(msg?.greeter?.name || UNNAMED_PLAYER)));
  });
  client.on('msg:greeter_arrived', (msg) => {
    slice.twigOwed = false;
    familiar(GREETER_TEXT.arrivedTitle, GREETER_TEXT.arrived, GREETER_TEXT.okThanks);
    note(`arrived:${String(msg?.greeter?.name || '')}`);
    // The greet on the site's record (a block or report of this greeter counts against them).
    if (msg?.token) site.greet(msg.token).catch(() => {});
  });

  // —— Ratings ——
  async function rate(token, rating) {
    try {
      const out = await site.greet(token, rating);
      line(GREETER_TEXT.ratedThanks, 2600);
      note(`rated:${rating}:${out?.status || ''}`);
      return out;
    } catch (err) {
      line(String(err?.message || GREETER_TEXT.stateFailed), 3200);
      return null;
    }
  }

  client.on('msg:greeter_rate', (msg) => {
    const token = String(msg?.token || '');
    if (!token) return;
    // location.js 586-611: prompts_add_delayed with no timeout, Great! / Meh. (no icon buttons).
    engine.prompt?.({
      text: rateText(msg),
      choices: [{ label: GREETER_TEXT.great, value: 'great' }, { label: GREETER_TEXT.meh, value: 'meh' }],
      onChoice: (v) => { if (v === 'great' || v === 'meh') rate(token, v); },
    });
    note(`rate:${msg?.kind === 'mentor' ? 'mentor' : 'newbie'}:${String(msg?.who?.name || '')}`);
  });

  // —— Calls to a greeter ——
  function answer(uid, accept, why = '') {
    const p = asks.get(uid);
    asks.delete(uid);
    if (!accept && p) engine.removePrompt?.(p);
    client.send('greeter_answer', why ? { uid, accept, why } : { uid, accept });
    note(`answered:${uid}:${accept ? 'eager' : 'busy'}`);
  }

  function heldHere() {
    // isFreeGreeter 2781-2800: not dead, not in a game or an instance (the server sees the street; the game the rest).
    return engine.query?.('isDead') === true || Boolean(engine.transientInstance?.());
  }

  client.on('msg:greeter_asked', (msg) => {
    const uid = String(msg?.uid || '');
    if (!uid) return;
    if (heldHere()) {
      answer(uid, false, 'busy');
      return;
    }
    const backup = Boolean(msg.backup);
    const seconds = Number(msg.timeout) || (backup ? BACKUP_ASK_SECONDS : SUMMON_ASK_SECONDS);
    if (asks.has(uid)) engine.removePrompt?.(asks.get(uid));
    const p = engine.prompt?.({
      text: askedText(msg, streetLabel(engine, String(msg.street || ''))),
      choices: [{ label: GREETER_TEXT.eager, value: 'yes' }, { label: GREETER_TEXT.busy, value: 'no' }],
      iconButtons: true,
      timeout: seconds,
      timeoutValue: 'no',
      sound: backup ? '' : GREETING_SOUND,
      onChoice: (v) => answer(uid, v === 'yes'),
      onTimeout: () => answer(uid, false),
    });
    asks.set(uid, p || '');
    note(`asked:${uid}`);
  });
  client.on('msg:greeter_ask_gone', (msg) => {
    const uid = String(msg?.uid || '');
    if (!asks.has(uid)) return;
    const p = asks.get(uid);
    asks.delete(uid);
    if (p) engine.removePrompt?.(p);
    // Tell the greeter why the call closed instead of letting the popup vanish silently.
    const by = String(msg?.by || '').trim();
    const newbie = String(msg?.newbie || '').trim();
    const text = String(msg?.text || '').trim();
    if (by && newbie) line(`${by} got ${newbie}!`, 3200);
    else if (text) line(text, 3200);
  });
  client.on('msg:greeter_late', (msg) => line(String(msg?.text || GREETER_TEXT.beaten), 3200));

  /** Go to a place (summon_go's way): a home street is a visit, any other street a teleport. */
  function goTo(street, x, y) {
    const home = readHomeStreet(street);
    if (home) return engine.query?.('neighboursSummoned', { ...home, at: x }, engine) === true;
    return engine.query?.('teleportSummon', 'arrive', { street, x, y, label: streetLabel(engine, street) }, engine) === true;
  }

  client.on('msg:greeter_go', (msg) => {
    const street = String(msg?.street || '');
    if (!street) return;
    const here = String(engine.streetTsid || '');
    // inc_prompts.js 170: greeting_previous_location, where teleport out goes back to.
    const back = here ? { street: here, x: Math.round(Number(engine.player?.x) || 0), y: Math.round(Number(engine.player?.y) || 0) } : null;
    if (!goTo(street, Number(msg.x), Number(msg.y))) {
      line(GREETER_TEXT.gone, 3200);
      return;
    }
    slice.back = back;
    save();
    note(`go:${street}`);
  });

  // —— The server's word on me ——
  // The badge's mute is the save's (slice.muted). The server keeps it only for this socket and starts
  // each one muted, so its word is never written over the save: when it differs for a greeter (full
  // or a trainee, #868), the server is told the saved setting again (a few times a socket at most).
  client.on('msg:greeter_state', (msg) => {
    const prevGr = gr;
    gr = ['f', 't'].includes(msg?.gr) ? msg.gr : '';
    greeting = msg?.greeting === true;
    if (gr && typeof msg?.muted === 'boolean' && msg.muted !== slice.muted && resyncs < 3) {
      resyncs += 1;
      client.send('greeter_mute', { muted: slice.muted });
    }
    if (!gr) {
      fresh = null;
      freshAsked = 0;
      freshWanted = false;
    } else if (gr !== prevGr || !fresh) {
      freshAsked = 0;
    }
    publish();
    if (gr !== prevGr || (gr && !fresh)) {
      if (gr && (freshRow?.isConnected || freshWanted)) askNew();
      tellSocial();
      engine.query?.('groupsRender', engine);
    }
  });
  client.on('msg:greeter_refused', (msg) => {
    slice.muted = true;
    line(String(msg?.text || GREETER_TEXT.notYet), 3200);
  });
  client.on('msg:greeter_roster', (msg) => {
    roster = new Set((Array.isArray(msg?.ids) ? msg.ids : []).map(Number).filter((n) => n > 0));
  });
  client.on('msg:greeter_changed', () => { load(); });
  client.on('state', ({ state: s }) => {
    if (s === 'online') {
      // The server keeps the badge's mute only for this socket: a greeter who had unmuted says so again.
      resyncs = 0;
      if (!slice.muted && (gr || slice.gr)) client.send('greeter_mute', { muted: false });
      return;
    }
    asking = '';
    greeting = false;
    for (const p of asks.values()) if (p) engine.removePrompt?.(p);
    asks.clear();
    publish();
  });

  // —— The badge ——
  function syncBadge(next) {
    const inPack = countItem(engine.inv, BADGE);
    const stored = storedCount(engine, BADGE);
    if (next?.opted && inPack + stored === 0) {
      addItem(engine.inv, BADGE, 1);
      engine.refreshPack?.();
      save();
      return 'given';
    }
    if (!next?.opted && inPack > 0) {
      removeItem(engine.inv, BADGE, inPack);
      engine.refreshPack?.();
      save();
      return 'taken';
    }
    return '';
  }

  function setMuted(muted) {
    if (!client.send('greeter_mute', { muted })) {
      line(GREETER_TEXT.online, 3200);
      return false;
    }
    slice.muted = muted;
    save();
    line(muted ? GREETER_TEXT.muted : GREETER_TEXT.unmuted);
    return true;
  }

  function teleportOut() {
    const back = slice.back;
    if (!back) return false;
    if (!goTo(back.street, back.x, back.y)) {
      line(GREETER_TEXT.gone, 3200);
      return false;
    }
    slice.back = null;
    save();
    note('teleport_out');
    return true;
  }

  function backup() {
    if (!client.send('greeter_backup', {})) {
      line(GREETER_TEXT.online, 3200);
      return false;
    }
    line(GREETER_TEXT.backupAsked);
    return true;
  }

  // —— The site's state ——
  async function load() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const next = normalizeGreeterState(await site.greeterState());
        if (!next) return state;
        apply(next, { fromSite: true });
        return state;
      } catch (err) {
        note(`load_failed:${err?.status ?? ''}`);
        return state;
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  function apply(next, { fromSite = false, mine = false } = {}) {
    const prev = slice.gr ? { opted: true, graduated: slice.gr === 'f', trainee: slice.gr === 't' } : state;
    state = next;
    const change = mine ? '' : stateChange(prev, next);
    slice.gr = grOf(next);
    if (!next.opted && !slice.muted) slice.muted = true;
    const badge = syncBadge(next);
    publish();
    if (change === 'graduated') {
      // player.js setGreeterGraduate 2814-2815: the prompt, and a line in the greeters chat.
      // prompts_add_simple (inc_prompts.js 37-49): a plain prompt with OK, not a modal.
      engine.prompt?.({ text: GREETER_TEXT.graduated, choices: [{ label: GREETER_TEXT.ok, value: 'ok' }] });
      engine.query?.('groupsRefresh', engine)?.then?.(() => engine.query?.('chatSayIn', 'greeters', GREETER_TEXT.graduatedLine, engine));
      note('graduated');
    } else if (change === 'removed' && fromSite) {
      line(GREETER_TEXT.removedLine, 4000);
      engine.query?.('groupsRefresh', engine);
      note('removed');
    } else if (badge === 'given' && !mine) note('badge');
    save();
  }

  async function optIn() {
    if (busy) return null;
    busy = true;
    try {
      const out = await site.optInGreeter();
      const next = normalizeGreeterState(out);
      if (next) apply(next, { mine: true });
      line(String(out?.text || GREETER_TEXT.badgeGiven), 5000);
      // The server learns from the groups list the site signs (gr and the greeters room); then the chat opens.
      await engine.query?.('groupsRefresh', engine);
      engine.query?.('groupsOpenChat', 'greeters', engine);
      return next;
    } catch (err) {
      line(String(err?.message || GREETER_TEXT.stateFailed), 4000);
      return null;
    } finally {
      busy = false;
      engine.query?.('groupsRender', engine);
    }
  }

  async function optOut() {
    if (busy) return null;
    busy = true;
    try {
      const out = await site.optOutGreeter();
      const next = normalizeGreeterState(out) || { ...(state || {}), opted: false, graduated: false, trainee: false };
      slice.muted = true;
      apply(next, { mine: true });
      line(String(out?.text || ''), 4000);
      await engine.query?.('groupsRefresh', engine);
      return next;
    } catch (err) {
      line(String(err?.message || GREETER_TEXT.stateFailed), 4000);
      return null;
    } finally {
      busy = false;
      engine.query?.('groupsRender', engine);
    }
  }

  /** The Greeters section of Menu > Groups. */
  /**
   * SOCIALUI (Austin 2026-11-30): a row of the People window's Chat channels (js/ui/social-window.js):
   * Greeters, what being one means or why not yet, Become a greeter on the row and Stop being a
   * greeter in its ... menu.
   */
  function section() {
    const doc = globalThis.document;
    if (!doc) return null;
    const status = state ? (state.opted ? (state.graduated ? 'full' : 'trainee') : (state.eligible ? 'eligible' : `not:${state.why}`)) : 'loading';
    const actions = [];
    if (state && !state.opted && state.eligible) {
      actions.push(swBtn(GREETER_TEXT.optIn, { attrs: { 'data-greeters-in': '' }, cls: 'grp-act', disabled: busy, run: () => optIn() }));
    }
    if (state?.opted) {
      const pw = peopleWindow();
      actions.push(pw.moreButton(GREETER_TEXT.sectionTitle, () => [
        { label: GREETER_TEXT.optOut, attrs: { 'data-greeters-out': '' }, disabled: busy, run: () => optOut() },
      ], { attrs: { class: 'sw-more grp-act', 'data-greeters-more': '' } }));
    }
    const text = state ? sectionText(state) : 'Loading…';
    const row = swRow({ pic: swIcon('star', 'span', { class: 'sw-tile is-chat' }), name: GREETER_TEXT.sectionTitle, meta: text, actions, attrs: { 'data-greeters': status, title: text } });
    if (!state && !loading) load().then(() => engine.query?.('groupsRender', engine));
    return row;
  }

  // —— New players online (greeters_new.go) ——
  function askNew(now = Date.now()) {
    if (!gr || !online() || now - freshAsked < NEW_PLAYERS_EVERY_MS) return;
    freshAsked = now;
    client.send('greeter_new_players', {});
  }
  client.on('msg:greeter_new_players', (msg) => {
    const next = newPlayersOf(msg);
    const same = fresh && JSON.stringify(fresh) === JSON.stringify(next);
    fresh = next;
    freshWanted = false;
    engine.setData?.('greeterNew', String(next.length));
    if (!same) engine.query?.('groupsRender', engine);
    if (!same) tellSocial();
  });
  client.on('state', ({ state: s }) => {
    if (s === 'online') {
      freshAsked = 0;
      if (gr) {
        if (freshRow?.isConnected || freshWanted) askNew();
        engine.query?.('groupsRender', engine);
      }
      return;
    }
    if (freshRow?.isConnected) freshWanted = true;
    fresh = null;
    freshAsked = 0;
    tellSocial();
  });

  /** Austin 2027-01-01 (#2278): the list in Social's Chats and Buddies too, for a Greeter; null takes it out. */
  function tellSocial() {
    engine.social?.setNewPlayers?.(gr ? {
      players: fresh && fresh.map((p) => ({ id: p.id, name: p.name, where: NEW_PLAYERS_TEXT.row(p.level, p.street && streetLabel(engine, p.street)) })),
      hi: (p) => engine.query?.('imOpen', p.id, p.name, engine),
    } : null);
  }

  /** The list for People, Groups: { title, count, rows }, or null for a player who is no Greeter. */
  function newPlayers() {
    if (!globalThis.document) return null;
    if (!gr) {
      freshWanted = true;
      return null;
    }
    if (!fresh) freshWanted = true;
    askNew();
    if (!fresh) return null;
    const face = (name) => {
      const a = avatarOf(name);
      return swEl('span', { class: 'sw-tile social-av', 'data-hue': String(a.hue), 'aria-hidden': 'true' }, a.initial);
    };
    const rows = fresh.map((p) => swRow({
      pic: face(p.name),
      name: p.name,
      meta: NEW_PLAYERS_TEXT.row(p.level, p.street && streetLabel(engine, p.street)),
      actions: [swBtn(NEW_PLAYERS_TEXT.hi, { attrs: { 'data-new-player-hi': String(p.id), 'aria-label': NEW_PLAYERS_TEXT.hiTo(p.name) }, cls: 'grp-act', run: () => { peopleWindow().close?.(); engine.query?.('imOpen', p.id, p.name, engine); } })],
      attrs: { 'data-new-player': String(p.id) },
    }));
    if (!rows.length) rows.push(swRow({ pic: swIcon('people', 'span', { class: 'sw-tile is-chat' }), name: NEW_PLAYERS_TEXT.none, attrs: { 'data-new-players-none': '' } }));
    freshRow = rows[0];
    return { title: NEW_PLAYERS_TEXT.title, count: fresh.length, rows };
  }

  publish();
  load();

  return {
    client,
    get state() { return state; },
    get gr() { return gr; },
    get greeting() { return greeting; },
    get roster() { return [...roster]; },
    get asking() { return asking; },
    get asks() { return [...asks.keys()]; },
    get last() { return last; },
    get here() { return Date.now() < hereUntil; },
    check,
    summon,
    answer,
    rate,
    optIn,
    optOut,
    load,
    setMuted,
    teleportOut,
    backup,
    section,
    newPlayers,
    /** While the list is on screen (or awaiting recovery after a startup/reconnect race) keep it up to date. */
    tickNew(now = Date.now()) { if (freshRow?.isConnected || engine.social?.newPlayersShown?.() || (freshWanted && !fresh)) askNew(now); },
    online,
    syncBadge: () => (state ? syncBadge(state) : ''),
    /** main.js 3661: a free Summon <name> on another online greeter, standing in a greeting location. */
    summonFree(id) {
      return Boolean(gr) && greeting && roster.has(Number(id)) && Number(id) !== Number(client.me?.id || 0);
    },
  };
}

function ensure(engine) {
  if (session) return session;
  if (!isMp(engine)) return null;
  session = createSession(engine, engine.query('realtimeClient'));
  globalThis.groddleGreeters = session;
  return session;
}

/**
 * Top up (bag_greeter_badge.js 98-168): the stacks the badge holds made up, the note if it has none.
 * #868: made inside the badge, as its createItem made them (pack-slots.js fillBag through
 * bags-feature packFillBag): the badge's own stacks are topped up and new ones take its empty slots;
 * the player's own stacks elsewhere are never topped up or moved. What the badge has no room for
 * arrives as anything else does. The line says what came (toppedUpText).
 */
export function topUp(engine, { pick, now = Date.now() } = {}) {
  if (countItem(engine.inv, BADGE) < 1) return { ok: false };
  if (slice.topUpDay === dayKey(now)) {
    engine.toast?.(GREETER_TEXT.toppedToday, 3200);
    return { ok: false, why: 'today' };
  }
  const bag = engine.query?.('packBagCounts', BADGE, engine) || null;
  const held = bag?.counts || {};
  const plan = topUpPlan(held, pick ? { pick } : {});
  const note = !(held.note > 0);
  const rows = plan.map(({ cls, n }) => ({ cls, count: n }));
  if (note) rows.push({ cls: 'note', count: 1, add: false });
  const filled = bag?.key ? engine.query?.('packFillBag', bag.key, rows, engine) : null;
  // No bag arrangement to fill (no pack feature): the items still come.
  if (!filled?.ok) for (const { cls, n } of plan) addItem(engine.inv, cls, n);
  if (note) giveCarriedNote(engine, { initialTitle: WELCOME_NOTE.title, initialText: WELCOME_NOTE.text });
  const given = note ? [...plan, { cls: 'note', n: 1 }] : plan;
  slice.topUpDay = dayKey(now);
  engine.refreshPack?.();
  engine.save?.();
  engine.pushActivity?.(toppedUpText(given, countWordsOf));
  engine.setData?.('greeterLast', `topped_up:${given.map((g) => g.cls).join(',')}`);
  return { ok: true, added: plan, note };
}

/** "a Note", "5 Spinach": an item's count words with its catalog names. */
function countWordsOf(cls, n) {
  const meta = MUSICBLOCK_CATALOG[cls] || ITEM_CATALOG[cls];
  const [single, plural] = TOP_UP_NAMES[cls] || [meta?.label || 'Musicblock', meta?.namePlural || meta?.label || 'Musicblocks'];
  return countWords(n, single, plural);
}

/** greeter_twig.js verbs.remove and modal_callback 179-183: ask, then the twig is gone for good. */
function confirmRemoveTwig(engine) {
  if (countItem(engine.inv, TWIG) < 1) return true;
  const gone = () => {
    if (countItem(engine.inv, TWIG) < 1) return;
    removeItem(engine.inv, TWIG, 1);
    engine.refreshPack?.();
    engine.save?.();
    engine.setData?.('greeterLast', 'twig_removed');
  };
  engine.prompt?.({
    modal: true,
    title: GREETER_TEXT.confirmTitle,
    text: GREETER_TEXT.confirmRemove,
    choices: [{ label: GREETER_TEXT.sure, value: 'remove' }, { label: GREETER_TEXT.keep, value: 'no-remove' }],
    onChoice: (v) => { if (v === 'remove') gone(); },
  });
  return true;
}

export const greetersFeature = {
  id: GREETERS_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    const s = ensure(engine);
    // W14: if an opted-out player takes a legacy Greeter Badge back out of a cabinet into their pack,
    // remove the stale badge once its contents are safely in engine.inv.
    if (s?.state && !s.state.opted && countItem(engine.inv, BADGE) > 0) s.syncBadge();
    s?.tickNew();
  },

  packVerbs(classTsid, engine) {
    if (classTsid === TWIG) {
      const s = session;
      return twigVerbs({ count: countItem(engine.inv, TWIG), online: Boolean(s?.online()), here: Boolean(s?.here), asking: s?.asking === 'check' });
    }
    if (classTsid === BADGE) {
      if (countItem(engine.inv, BADGE) < 1) return null;
      const s = session;
      return badgeVerbs({ gr: s ? s.gr || slice.gr : '', muted: slice.muted, greeting: Boolean(s?.greeting), back: slice.back, online: Boolean(s?.online()), toppedToday: slice.topUpDay === dayKey() });
    }
    return null;
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid === TWIG) {
      if (verbId === 'greeter_twig_remove') return confirmRemoveTwig(engine);
      if (verbId === 'greeter_twig_check') {
        if (!session) engine.toast?.(GREETER_TEXT.online, 3200);
        else session.check();
        return true;
      }
      return false;
    }
    if (classTsid !== BADGE) return false;
    switch (verbId) {
      case 'greeter_badge_top_up': topUp(engine); return true;
      case 'greeter_badge_mute': session?.setMuted(true); return true;
      case 'greeter_badge_unmute':
        if (!(session?.gr || slice.gr)) engine.toast?.(GREETER_TEXT.notYet, 3200);
        else session?.setMuted(false);
        return true;
      case 'greeter_badge_teleport_out': session?.teleportOut(); return true;
      case 'greeter_badge_backup': session?.backup(); return true;
      default: return false;
    }
  },

  /** The twig is soulbound (greeter_twig.js 214-219; takeable.js:120); the badge has no drop at all. */
  packDropBlockReason(classTsid) {
    return classTsid === TWIG || classTsid === BADGE ? GREETER_TEXT.locked : null;
  },

  /** The badge's menu has no Drop row (no takeable include). */
  packOwnDrop(classTsid) {
    return classTsid === BADGE ? true : null;
  },

  /** Menu > Groups: the Greeters section (groups-feature asks while it draws). */
  groupsGreeterSection(engine) {
    return ensure(engine)?.section() || null;
  },

  /** Menu > Groups: the new players online, for a Greeter ({ title, count, rows }), else null. */
  groupsNewPlayers(engine) {
    return ensure(engine)?.newPlayers() || null;
  },

  /** summon-mp-feature: Summon <name> is free between greeters in a greeting location (main.js 3661). */
  greeterSummon(targetId, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return session?.summonFree(targetId) ? { ok: true, free: true } : null;
  },

  save() {
    return { ...slice, back: slice.back ? { ...slice.back } : null };
  },

  restore(saved) {
    slice = normalizeSlice(saved || {});
  },

  /** Tests: a fresh session on a fake client and site. */
  _session(engine, client, opts) {
    session = createSession(engine, client, opts);
    return session;
  },
  _reset() {
    session = null;
    slice = normalizeSlice({});
  },
  _slice() {
    return slice;
  },
};
