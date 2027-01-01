/**
 * What one player does to another, between real players in multiplayer
 * (Track M, lane VERBS). Rules and copy: js/player-verbs-mp.js; the
 * server that confirms each act: groddle-afternoon-server verbs.go.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * nothing here runs and no hook answers: the bear's companions, the Plank,
 * the Watering Can, the musicblocks and the Charades Potion stay as before.
 *
 * - Another player's Glitch: the player menu gains the pack's emotes
 *   (main.js:3547-3580): Splank with a Plank, Hug and High five with an
 *   Emotional Bear, Kiss and Moon with its Lips and Moon upgrades. Off in a
 *   race with the source's reasons.
 * - The pack: Soak (Watering Can), Play for (any musicblock, and the Conch:
 *   items/conch.js 130-288, #847, behind the Play's own gate) and Bestow
 *   (Random Kindness, G432) ask whom, from the players on the street, and so
 *   do the Emotional Bear's own Hug, High five, Kiss and Moon (report #201:
 *   game.js asks bearEmoteRow and bearEmote before the solo companions).
 * - Each act goes to the server (verb_do). Only its verb_done charges the
 *   doer (energy and mood as the source) and counts: Hanky Splanky
 *   (players_splanked), Super Soaker (players_soaked, once per player while
 *   the quest runs), Blocks That Rock (a block's flag, each player once),
 *   Rising Moon and Spread the Garlic Love (once per player), Tickle Me Emo's
 *   hugs, Tottly's Toys. The target's game applies its side once per act id
 *   from the server's verb_got: mood, energy, iMG, the bear's animation, the
 *   sound, the line.
 * - Bestow (random_kindness.js 274-328): the server uses a point of the item
 *   through the site's ledger first (verbs.go; 20 points, gone at 0), so a
 *   client without one can't. The target gains up to 50 mood if their mood is
 *   below their energy, else up to 50 energy, sees rainbow_randomkindness (always,
 *   314) and answers verb_landed; the giver's line says which landed.
 * - Charades: potions-feature asks charadesCheck (somebody else here?) and
 *   charadesQuaff (the secret word box); the server keeps the word, watches
 *   the street's chat and says who won (charades_won pays the guesser 50 iMG
 *   and 250 currants, which the server also credits in the site's ledger).
 * - Bacon (bacon.js 108-121, I824): item-verbs-more-feature asks baconSniffed on
 *   a Sniff; the server tells the others on the street (bacon_smell), who read who
 *   sniffed it and that something smells delicious. Nobody's mood changes.
 * - Garlic Breath (garlic.js 125-156, G429): buff-triggers-feature asks
 *   garlicBreath when a Garlic starts the breath; the server tells every
 *   other player on the street (garlic_smell), whose game takes up to 20 mood
 *   (1 a clove) and says "Something smells funky.". The eater's line adds the
 *   source's "Everyone around you: -N Mood.".
 * - Epic Blowout: whether one of the four party buffs is on goes to the
 *   server (verbs_influence); its party_blowout counts attended_party:blowout.
 * - Quests (js/quests-mp.js): playerVerbsReady says the verbs are live;
 *   playerVerbsSoakReady says a Watering Can and another player are here.
 *
 * QA: canvas data verbsLast (the last thing done or got), verbsCharades
 * (none | playing:<word> | other:<name>), verbsInfluence (0|1);
 * window.groddlePlayerVerbs in multiplayer.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { emotionalBearAnimationUrl } from '../emotional-bear.js?v=982d25a0';
import { gainMetabolic, loseEnergy, loseMood } from '../metabolics.js?v=48f784bf';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { ensureQuestOfferState } from '../quest-offers.js?v=86ea986d';
import { getQuestCatalog } from '../content-catalogs.js?v=77ef8470';
import { gameDayIndex, getMusicblock, isMusicblock } from '../musicblocks.js?v=738a59f1';
import { CONCH, CONCH_CLASS, CONCH_QUEST, conchHeardFor, conchVerbsOpen } from '../conch.js?v=846ffad2';
import { GAME_DAY_MS } from '../game-day.js?v=fbd5cf0d';
import { playSheetOverlay } from '../overlay-art.js?v=1b604155';
import { OVERLAY_USES, playOverlay, showRainbow, rainbowSound } from '../overlays.js?v=2689b768';
import { copyFromLedger, spendCopyCharge } from '../copy-charges.js?v=8cca5fc8';
import {
  BEAR,
  CHARADES_BUFF,
  CHARADES_POTION,
  CHARADES_TEXT,
  FEAT_ID,
  FEAT_VERBS,
  GARLIC_BREATH,
  KINDNESS_AMOUNT,
  MENU_PREFIX,
  PLANK,
  PLAYER_VERBS,
  RANDOM_KINDNESS,
  VERB_TEXT,
  WATERING_CAN,
  WATERING_CANS,
  doerCounters,
  garlicMood,
  doerSide,
  emoteMenu,
  energyRefusal,
  hearMusicblock,
  isSoakCan,
  isVerbRaceStreet,
  kindnessStat,
  normalizeVerbsSlice,
  targetSide,
  underTheInfluence,
} from '../player-verbs-mp.js?v=679277c4';
import { baconSmeltLine } from '../item-verbs-more.js?v=a6635aa4';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { madeFor } from '../made-for-you.js?v=e58aa93b';
import { PICK_STYLE, createPlayerGrid } from '../ui/player-pick.js?v=f53c7c46';

export const PLAYER_VERBS_FEATURE_ID = 'player-verbs-mp';
const PACK_SPLANK = 'pverb_splank';
const PACK_SOAK = 'pverb_soak';
const PACK_PLAY_FOR = 'pverb_play_for';
const PACK_BESTOW = 'pverb_bestow';
const INFLUENCE_EVERY_MS = 1000;

function inNoSplankRoom(engine) {
  const tsid = String(engine?.streetTsid || '');
  const hold = String(engine?.instanceHold || '');
  return isVerbRaceStreet(tsid)
    || /^MAYHEM_/.test(tsid)
    || tsid === 'GHFFV931FRF3TMS'
    || hold === 'race'
    || hold === 'it_game'
    || hold === 'math_mayhem'
    || hold === 'crowns'
    || hold === 'mayhem';
}
/** The Plank's emote_animation as one animated picture: OGA 8 x 12 cells of 490 x 291, 90 frames (tools/emote-art/build.py). */
export const SPLANK_ART = 'assets/sprites/emotes/plank.webp';

const STYLE = `
.pverb-fx { position: fixed; left: 50%; top: 42%; z-index: var(--z-dialog); transform: translate(-50%, -50%); pointer-events: none; display: grid; justify-items: center; gap: var(--sp-3); }
.pverb-fx[hidden] { display: none; }
.pverb-fx img { width: min(46vw, 260px); height: auto; filter: drop-shadow(0 6px 14px color-mix(in srgb, var(--c-black) 35%, transparent)); }
.pverb-fx.is-splank img { width: min(92vw, 490px); filter: none; }
.pverb-fx p { margin: 0; padding: var(--sp-3) 0.8rem; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--surface-dark) 82%, transparent); color: var(--text-inverse); font: 600 var(--fs-base)/var(--lh-snug) var(--font-system); }
.pverb-body .pverb-none { margin: 0; padding: 0.2rem var(--sp-7) var(--sp-7); opacity: 0.75; font-style: italic; }
${PICK_STYLE}`;

let multiplayer = false;
let session = null;
let slice = normalizeVerbsSlice(null);
let guard = false;

function isMp(engine) {
  return engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

function cleanName(v) {
  return String(v || '').replace(/[<>]/g, '').slice(0, 40) || UNNAMED_PLAYER;
}

function createSession(engine, client) {
  if (typeof document !== 'undefined' && !document.getElementById('pverb-style')) {
    const style = el('style', { id: 'pverb-style' });
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  const pending = new Map(); // ref -> { verb, to, name, block, garlic, at }
  const seen = new Set(); // verb_got ids applied
  const others = new Map(); // drinker id -> { name, ends } (charades on this street)
  let mine = null; // { word, ends } my charades game
  let asking = false; // the secret word box is open
  let nextRef = 1;
  let last = '';
  let influence = null; // what the server was last told
  let nextInfluence = 0;
  let fxTimer = 0;
  let modal = null;
  let grid = null; // the open picker's faces

  const me = () => Number(client.me?.id) || 0;
  const pc = () => engine.pc;
  const street = () => engine.streetTsid || '';
  const here = () => (client.players || []).filter((p) => Number(p.id) && Number(p.id) !== me());

  function publish() {
    engine.setData?.('verbsLast', last);
    const other = [...others.values()][0];
    engine.setData?.('verbsCharades', mine ? `playing:${mine.word}` : other ? `other:${other.name}` : 'none');
    engine.setData?.('verbsInfluence', influence ? '1' : '0');
  }

  function note(text) {
    last = text;
    publish();
  }

  function say(text, ms = 3200) {
    if (!text) return;
    engine.pushActivity?.(text);
    engine.toast?.(text, ms);
  }

  /**
   * #1630: a line between two players (who did what to whom). Glitch's sendActivity and the target's
   * vp_overlay msg were the growl and a line in the Local chat pane (glitch-client NCMsgHandler.as
   * 1926-1952, AnnouncementController.as 966-971, RightSideManager.as 439-457); only the two players
   * got it. The notice and Activity line as say(), and a note in Local (the drawer's Local tab; the
   * Classic pane shows the note in place of its Activity copy, social-drawer logNodes).
   */
  function sayBoth(text, ms) {
    if (!text) return;
    say(text, ms);
    engine.social?.push?.('local', { note: true, text });
  }

  // —— The target's overlay (vp_overlay: the bear's state, or the Plank's emote_animation) ——

  function showFx(overlay, caption) {
    if (typeof document === 'undefined' || !overlay) return;
    let fx = document.getElementById('pverb-fx');
    if (!fx) {
      fx = el('div', { id: 'pverb-fx', class: 'pverb-fx', 'aria-live': 'polite' });
      fx.append(el('img', { alt: '' }), el('p'));
      document.body.appendChild(fx);
    }
    const img = fx.querySelector('img');
    const splank = overlay.anim === 'splank';
    fx.classList.toggle('is-splank', splank);
    img.src = '';
    // The Plank's own swing (plank.js 70-78: its emote_animation, 90 frames played once in 3 s of the
    // overlay's 10; tools/emote-art/build.py), as the bear's emotes are its own states. Shown at the
    // sheet's own 490 px: the client drew the SWF itself at 225% of the view's short side.
    fx.querySelector('p').textContent = caption;
    fx.hidden = false;
    // The bear's emotes are drawn up to 260 css px: the @3x copy where the 1x file would stretch.
    const art = () => (splank ? SPLANK_ART : emotionalBearAnimationUrl(overlay.anim, { drawnCssPx: img.getBoundingClientRect().width, dpr: globalThis.devicePixelRatio }));
    requestAnimationFrame(() => { img.src = `${art()}?play=${Date.now()}`; });
    clearTimeout(fxTimer);
    fxTimer = setTimeout(() => { fx.hidden = true; img.src = ''; }, Math.max(1000, overlay.ms));
  }

  function rainbow() {
    const p = engine.player;
    if (!p || !engine.PIXI) return;
    // show_rainbow (players/player.js 3014-3029): 400 x 400 at the avatar, 4 s.
    playSheetOverlay(engine.PIXI, 'rainbow_youdidit', { layer: engine.fxLayer || engine.entityLayer, at: () => ({ x: p.x, y: p.y }), wh: 400, durationMs: 4000, loop: false, resolution: engine.resolution || 1 });
  }

  // —— Pickers ——

  function closeModal() {
    grid?.stop();
    grid = null;
    modal?.remove();
    modal = null;
  }

  function card(title) {
    closeModal();
    if (typeof document === 'undefined') return null;
    const host = document.getElementById('verb-menu')?.parentElement || document.body;
    const wrap = el('div', { class: 'verb-menu pverb-modal', id: 'pverb-modal', role: 'dialog', 'aria-modal': 'true' });
    wrap.innerHTML = `<div class="verb-menu-card"><div class="verb-menu-head"><div class="verb-menu-title"></div><button type="button" class="verb-menu-x" aria-label="Close">×</button></div><div class="pverb-body"></div></div>`;
    wrap.querySelector('.verb-menu-title').textContent = title;
    wrap.querySelector('.verb-menu-x').addEventListener('click', closeModal);
    wrap.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeModal();
    });
    host.appendChild(wrap);
    modal = wrap;
    return wrap.querySelector('.pverb-body');
  }

  /** requires_target_pc: whom, from the players on this street. */
  function pickPlayer(verbId, extra = {}) {
    const v = PLAYER_VERBS[verbId];
    const body = card(VERB_TEXT.pickTitle(v.label));
    if (!body) return false;
    const players = here().map((p) => ({ id: Number(p.id), name: cleanName(p.name), look: p.look }));
    if (!players.length) {
      body.append(el('p', { class: 'pverb-none' }, VERB_TEXT.nobody));
      return true;
    }
    // I968: by their faces, in the look they wear here (engine.lookPortrait; a Made for you piece only on its own player).
    grid = createPlayerGrid({
      players,
      pick: (p) => {
        closeModal();
        act(verbId, { id: p.id, name: p.name }, extra);
      },
      portrait: (p, size, pad) => (p.look?.vector ? engine.lookPortrait?.(p.look.vector, size, pad, madeFor(p.look.made, p.id)) : null),
    });
    body.append(grid.node);
    requestAnimationFrame(() => body.querySelector('button')?.focus());
    return true;
  }

  // —— Doing ——

  function act(verbId, to, extra = {}) {
    const v = PLAYER_VERBS[verbId];
    if (!v || !to?.id) return false;
    const garlic = verbId === 'kiss' && engine.hasBuff?.(GARLIC_BREATH) === true;
    const refusal = energyRefusal(verbId, { energy: pc()?.energy, garlic, name: to.name });
    if (refusal) {
      sayBoth(refusal);
      note(`${verbId}:tired`);
      return true;
    }
    for (const [ref, p] of pending) if (Date.now() - p.at > 5000) pending.delete(ref);
    const ref = `pv${me()}-${nextRef++}`;
    pending.set(ref, { verb: verbId, to: to.id, name: to.name, block: extra.block || '', garlic, copy: extra.copy ?? null, at: Date.now() });
    client.send('verb_do', { verb: verbId, to: to.id, ref, ...(extra.block ? { block: extra.block } : {}), ...(verbId === 'kiss' ? { garlic } : {}), ...(Number.isInteger(extra.copy) ? { k: extra.copy } : {}) });
    note(`${verbId}:asked:${to.id}`);
    return true;
  }

  function countOnce(quest, counter, label, perTarget) {
    const qs = engine.questState;
    if (!qs) return { ok: false, why: 'inactive' };
    // Chat #2: never burn targets when a timed quest (e.g. play_musicblocks) has already expired/failed.
    if (qs.offers?.failed?.[quest]) return { ok: false, why: 'failed' };
    const run = qs.active?.[quest];
    if (!run) return { ok: false, why: qs.offers?.declined?.[quest] ? 'declined' : 'inactive' };
    const offers = ensureQuestOfferState(qs);
    if (offers.failed?.[quest]) return { ok: false, why: 'failed' };
    if (perTarget) {
      // Only count and consume this target when `counter` is a valid, uncompleted requirement on this quest
      // (avoids burning a fresh player with a non-series block or a block already checked off).
      const reqs = getQuestCatalog()?.[quest]?.requirements || [];
      if (reqs.length) {
        const req = reqs.find((r) => r.name === counter || r.event === counter || r.id === counter);
        if (!req) return { ok: false, why: 'not_req' };
        const done = Number(run.progress?.[req.name] ?? run.progress?.[req.id] ?? 0);
        if (done >= (Number(req.num) || 1)) return { ok: false, why: 'already_checked' };
      }
    }
    const key = perTarget ? 'played_for' : counter; // musicblock canPlayFor: each player once in the whole quest
    const seenList = ((offers.distinct[quest] ||= {})[key] ||= []);
    if (seenList.includes(label)) return { ok: false, why: 'repeat_listener' };
    seenList.push(label);
    engine.achievement?.(counter, 1);
    return { ok: true, why: '' };
  }

  function onDone(m) {
    const p = pending.get(String(m?.ref || ''));
    if (p) pending.delete(String(m.ref));
    if (m?.status !== 'ok') {
      if (m?.text) sayBoth(String(m.text));
      note(`${m?.verb || 'verb'}:refused`);
      return;
    }
    const verbId = String(m.verb || '');
    const to = { id: Number(m.to?.id) || p?.to || 0, name: cleanName(m.to?.name || p?.name) };
    const block = String(m.block || p?.block || '');
    const garlic = m.garlic === true;
    const blockLabel = getMusicblock(block)?.label || '';
    const side = doerSide(verbId, { name: to.name, garlic, block, blockLabel });
    if (!side || !to.id) return;
    const player = pc();
    if (verbId === 'bestow') bestowed(m, p);
    if (side.energy) loseEnergy(player, side.energy);
    if (side.mood) gainMetabolic(player, 'mood', side.mood);
    if (side.sound) engine.playSound?.(side.sound, { volume: 0.6 });
    sayBoth(side.text);
    if (engine.player) engine.floatText?.(engine.player.x, engine.player.y - 88, PLAYER_VERBS[verbId].label, 0xf09ac1);
    const counted = doerCounters(verbId, { to: to.id, garlic, block });
    for (const c of counted.achievements) engine.achievement?.(c, 1);
    for (const q of counted.quests) {
      const res = countOnce(q.quest, q.counter, q.label, q.perTarget);
      if (verbId === 'play_for' && q.quest === 'play_musicblocks' && !res.ok) {
        if (res.why === 'failed') say('Blocks That Rock timed out. Open Quests and click Try again to restart it.', 4500);
        else if (res.why === 'declined') say('Blocks That Rock has not started yet. Open Quests and click Try it first.', 4500);
        else if (res.why === 'repeat_listener') say(`You already played a Musicblock for ${to.name} during this quest.`, 4200);
        else if (res.why === 'already_checked') say(`You already checked off ${blockLabel || 'that Musicblock'} for Blocks That Rock.`, 4200);
      }
    }
    if (FEAT_VERBS.has(verbId)) {
      const key = `${verbId}:${to.id}`;
      if (!slice.feat.includes(key) && engine.featsIncrement?.(FEAT_ID, 1)) slice.feat = [...slice.feat, key].slice(-400);
    }
    note(`${verbId}:done:${to.id}`);
    engine.updateHud?.();
    engine.save?.();
  }

  /**
   * This.use(pc), and the item goes when no longer working (random_kindness.js 319-325): the ledger
   * used the point, so the copy holds what it says, and an emptied one leaves once (ledgerReceipt).
   */
  function bestowed(m, p) {
    const use = m.use && typeof m.use === 'object' ? m.use : null;
    const copy = p?.copy ?? null;
    const already = use?.spent && engine.query?.('ledgerReceipt', String(use.op || ''), engine) === false;
    if (!already) {
      if (use) copyFromLedger(engine, RANDOM_KINDNESS, copy, use);
      spendCopyCharge(engine, RANDOM_KINDNESS, copy);
    }
    // random_kindness.js 321: Tottly's Toys, each bestow.
    engine.featsIncrement?.(FEAT_ID, 1);
    engine.refreshPack?.();
  }

  /** The giver's line, with which landed (self_msgs, random_kindness.js 302, 309). */
  function onLanded(m) {
    sayBoth(VERB_TEXT.bestowed(cleanName(m?.to?.name), m?.stat === 'mood' || m?.stat === 'energy' ? m.stat : '', Number(m?.n) || 0));
    note(`bestow:landed:${m?.stat || 'none'}`);
  }

  /** The target's side: mood or energy, the rainbow whichever it was, and the answer for the giver. */
  function gotKindness(id, from) {
    const player = pc();
    const stat = kindnessStat(player);
    const gained = Math.round(gainMetabolic(player, stat, KINDNESS_AMOUNT));
    if (gained) sayBoth(VERB_TEXT.gotKindness(from.name, stat, gained));
    client.send('verb_landed', gained ? { id, stat, n: gained } : { id });
    const p = engine.player;
    if (p && engine.PIXI) showRainbow(engine.PIXI, 'rainbow_randomkindness', { layer: engine.fxLayer || engine.entityLayer, at: () => ({ x: p.x, y: p.y }), resolution: engine.resolution || 1 });
    const sound = rainbowSound('rainbow_randomkindness');
    if (sound) engine.playSound?.(sound, { volume: 0.7 });
    note(`bestow:got:${from.id}:${gained ? `${stat}:${gained}` : 'nothing'}`);
    engine.updateHud?.();
    engine.save?.();
  }

  function onGot(m) {
    const id = String(m?.id || '');
    if (!id || seen.has(id)) return;
    seen.add(id);
    if (seen.size > 300) seen.delete(seen.values().next().value);
    const verbId = String(m.verb || '');
    const from = { id: Number(m.from?.id) || 0, name: cleanName(m.from?.name) };
    // Someone you block: the server refuses their verb on you (verbs.go); if one comes, it does nothing.
    if (from.id && engine.query?.('realtimeHidden', from.id)) return;
    if (verbId === 'bestow') {
      gotKindness(id, from);
      return;
    }
    const side = targetSide(verbId, { from: from.name, garlic: m.garlic === true });
    if (!side) return;
    const player = pc();
    let mood = 0;
    if (side.mood > 0) mood = gainMetabolic(player, 'mood', side.mood);
    else if (side.mood < 0) mood = -loseMood(player, -side.mood);
    if (side.energy > 0) gainMetabolic(player, 'energy', side.energy);
    if (side.xp) grantMoodXp(player, side.xp);
    if (verbId === 'play_for') {
      const block = String(m.block || '');
      if (block === CONCH_CLASS) heardConch(from, player, mood);
      else if (isMusicblock(block)) {
        const heard = hearMusicblock(engine.musicblockHeard?.() || {}, block, { now: Date.now(), from: from.name, dayOf: gameDayIndex });
        const xp = heard.xp ? grantMoodXp(player, heard.xp) : 0;
        const label = engine.playMusicblockAudio?.(block) || getMusicblock(block)?.label || 'a musicblock';
        // musicblock_*.js 124-164: the block and its notes over you, its bubble over you for everyone else.
        engine.showMusicblockFx?.(block);
        const fx = [mood ? `+${mood} mood` : '', xp ? `+${xp} iMG` : ''].filter(Boolean).join(', ');
        sayBoth(`${VERB_TEXT.heard(label, heard.lines)}${fx ? ` ${fx}` : ''}`, 4200);
        engine.achievement?.(`musicblocks_heard:${block}`, 1);
      }
    } else {
      if (side.sound) engine.playSound?.(side.sound, { volume: 0.7 });
      showFx(side.overlay, side.text);
      if (verbId === 'hug' && engine.PIXI && engine.player) {
        const layer = engine.fxLayer || engine.entityLayer;
        const use = OVERLAY_USES.emo_bear_hug;
        if (layer && use) {
          playOverlay(engine.PIXI, 'emo_bear_hug', {
            layer,
            at: () => ({ x: engine.player.x + use.dx, y: engine.player.y + use.dy }),
            wh: use.wh,
            durationMs: use.durationMs,
            loop: false,
            resolution: engine.resolution || 1,
          });
        }
      }
      sayBoth(side.text);
      if (verbId === 'kiss' && from.id) engine.achievement?.(`been_kissed:${from.id}`, 1);
    }
    note(`${verbId}:got:${from.id}`);
    engine.updateHud?.();
    engine.save?.();
  }

  /**
   * The Conch someone played for you (items/conch.js play_for 160-266): the Conch and the notes over
   * you for its 45 s, its sound, +2 mood (already in), iMG by your own last hearing (conch_heard,
   * the row the Play keeps too), and the line.
   */
  function heardConch(from, player, mood) {
    const mem = engine.query?.('questMemory', CONCH_QUEST, engine, { create: true }) || {};
    const now = Date.now();
    const last = Number(mem.conchHeard) || 0;
    const heard = conchHeardFor(last, now, from.name, last ? gameDayIndex(last) === gameDayIndex(now) : false);
    mem.conchHeard = now;
    const xp = heard.xp ? grantMoodXp(player, heard.xp) : 0;
    if (engine.playCue) engine.playCue('assets/audio/sfx/CONCH.mp3', { volume: 0.6 });
    else engine.playSound?.('CONCH', { volume: 0.6 });
    engine.showMusicblockFx?.(CONCH_CLASS, { durationMs: CONCH.musicMs });
    const fx = [mood ? `+${mood} mood` : '', xp ? `+${xp} iMG` : ''].filter(Boolean).join(', ');
    sayBoth(`${VERB_TEXT.heard('a Conch', heard.lines)}${fx ? ` ${fx}` : ''}`, 4200);
  }

  // —— Charades ——

  function charadesCheck() {
    if (mine || engine.hasBuff?.(CHARADES_BUFF)) return { ok: false, error: 'You are already playing charades.' };
    if (here().length < 1) return { ok: false, error: 'You need other people around to play Charades. Trying to play with yourself is grossly inappropriate.' };
    return { ok: true };
  }

  /** The secret word box's OK (input_min_chars 4 is the box's own rule). */
  function submitWord(value) {
    if (String(value || '').trim().length < CHARADES_TEXT.minChars) {
      engine.toast?.(CHARADES_TEXT.tooShort);
      return false;
    }
    client.send('charades_start', { word: String(value) });
    note('charades:asked');
    return true;
  }

  function askWord() {
    if (asking) return true;
    const body = card(CHARADES_TEXT.title);
    if (!body) return false;
    asking = true;
    const form = el('form', { style: 'padding:0.2rem 0.85rem 0.85rem;display:grid;gap:0.55rem' });
    const label = el('label', { style: 'font-size:0.82rem;opacity:0.75', for: 'pverb-word' }, CHARADES_TEXT.inputLabel);
    const input = el('input', { id: 'pverb-word', type: 'text', maxlength: String(CHARADES_TEXT.maxChars), autocomplete: 'off', spellcheck: 'false', style: 'font:inherit;padding:0.45rem 0.6rem;border:1px solid #d9ccb3;border-radius:8px;background:#fff' });
    const row = el('div', { style: 'display:flex;gap:0.5rem;justify-content:flex-end' });
    const cancel = el('button', { type: 'button', class: 'verb-choice prompt-btn' }, 'Cancel');
    const ok = el('button', { type: 'submit', class: 'verb-choice prompt-btn prompt-ok' }, 'OK');
    row.append(cancel, ok);
    form.append(label, input, row);
    body.append(form);
    const done = () => { asking = false; closeModal(); };
    cancel.addEventListener('click', done);
    modal.querySelector('.verb-menu-x').addEventListener('click', () => { asking = false; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (submitWord(input.value)) done();
    });
    requestAnimationFrame(() => input.focus());
    return true;
  }

  function onStarted(m) {
    if (m?.status !== 'ok') {
      if (m?.text) say(String(m.text));
      note(`charades:refused:${m?.why || ''}`);
      return;
    }
    // onInputBoxResponse 521-531: the potion is gone, the buff on, the counter counted. The site's ledger
    // took it before the game started (use, verbs.go), so it leaves the pack once by that op (ledgerReceipt:
    // false when a load already took it out).
    const use = m.use && typeof m.use === 'object' ? m.use : null;
    const taken = use?.spent && engine.query?.('ledgerReceipt', String(use.op || ''), engine) === false;
    if (!taken && countItem(engine.inv, CHARADES_POTION) > 0) removeItem(engine.inv, CHARADES_POTION, 1);
    engine.achievement?.(`potions_used:${CHARADES_POTION}`, 1);
    const left = Math.max(1, Math.round((Number(m.ends) - Date.now()) / 1000));
    engine.applyBuff?.(CHARADES_BUFF, { durationSec: Math.min(120, left) });
    mine = { word: String(m.word || ''), ends: Number(m.ends) || 0 };
    engine.pushActivity?.(CHARADES_TEXT.secret(mine.word));
    say(CHARADES_TEXT.everybody, 5000);
    note(`charades:playing:${mine.word}`);
    engine.refreshPack?.();
    engine.save?.();
  }

  function onEnd(m) {
    mine = null;
    if (engine.hasBuff?.(CHARADES_BUFF)) engine.removeBuff?.(CHARADES_BUFF);
    const why = String(m?.why || '');
    if (why === 'guessed') {
      engine.playSound?.('RAINBOW_YOUDIDIT', { volume: 0.7 });
      say(CHARADES_TEXT.guessed(cleanName(m.winner?.name)));
    } else if (why === 'ruined') {
      engine.playSound?.('FAILED_AT_CHARADES', { volume: 0.7 });
      say(CHARADES_TEXT.ruined);
    } else if (why === 'timeout') {
      engine.playSound?.('FAILED_AT_CHARADES', { volume: 0.7 });
      say(CHARADES_TEXT.timeout);
      // G373 catalog_buffs.js 412-419: nobody guessed, show_rainbow('charades_gameover') at the drinker.
      const p = engine.player;
      if (p) showRainbow(engine.PIXI, 'charades_gameover', { layer: engine.fxLayer || engine.entityLayer, at: () => ({ x: p.x, y: p.y }), resolution: engine.resolution || 1 });
    } else if (why === 'left') {
      say(CHARADES_TEXT.left);
    }
    note(`charades:end:${why}`);
    engine.updateHud?.();
  }

  function onOn(m) {
    const id = Number(m?.from?.id) || 0;
    if (!id || id === me()) return;
    others.set(id, { name: cleanName(m.from?.name), ends: Number(m.ends) || 0 });
    if (m.text) say(String(m.text), 4200);
    note(`charades:on:${id}`);
  }

  function onOver(m) {
    const id = Number(m?.from?.id) || 0;
    others.delete(id);
    if (m?.text) engine.pushActivity?.(String(m.text));
    note(`charades:over:${m?.why || ''}`);
  }

  function onWon(m) {
    const player = pc();
    // main.js:1781-1786: +50 iMG, +250 currants, the rainbow (the currants are the server's credit too).
    const xp = grantMoodXp(player, Number(m?.xp) || 0);
    const currants = Math.max(0, Math.floor(Number(m?.currants) || 0));
    player.currants = (player.currants || 0) + currants;
    noteCurrants(player, currants, 'game', { l: 'Guessed at Charades' });
    rainbow();
    say(String(m?.text || `You guessed correctly! +${xp} iMG, +${currants} currants`), 4200);
    others.delete(Number(m?.from?.id) || 0);
    note(`charades:won:${currants}`);
    engine.updateHud?.();
    engine.save?.();
  }

  // —— Epic Blowout ——

  function tickInfluence(now) {
    if (now < nextInfluence) return;
    nextInfluence = now + INFLUENCE_EVERY_MS;
    if (client.state !== 'online') return;
    const on = underTheInfluence(engine.activeBuffIds?.() || []);
    if (on === influence) return;
    influence = on;
    client.send('verbs_influence', { on });
    publish();
  }

  client.on('msg:verb_done', onDone);
  client.on('msg:verb_got', onGot);
  // W195 (Glitch random_kindness.js:314): giver and bystanders see the rainbow on the target's remote avatar.
  client.on('msg:verb_fx', (m) => {
    if (m?.verb !== 'bestow') return;
    const tid = Number(m.target) || 0;
    const root = tid ? globalThis.groddleRealtime?.remotes?.get?.(tid)?.root : null;
    if (!root || root.destroyed) return;
    const layer = engine.fxLayer || engine.entityLayer;
    if (engine.PIXI && layer) {
      showRainbow(engine.PIXI, 'rainbow_randomkindness', {
        layer,
        anchor: root,
        yOffset: -Math.round((root.height || 96) / 2),
        resolution: engine.resolution,
      });
    }
    engine.playSound?.(rainbowSound('rainbow_randomkindness'), { volume: 0.65 });
  });
  client.on('msg:verb_landed', onLanded);
  client.on('msg:charades_started', onStarted);
  client.on('msg:charades_end', onEnd);
  client.on('msg:charades_on', onOn);
  client.on('msg:charades_over', onOver);
  client.on('msg:charades_won', onWon);
  // R3: owed until saved (groddle-afternoon-server owe.go): the prize reaches whatever socket is next.
  client.owed?.('charades_won', onWon);
  // —— Garlic Breath (G429) ——

  function breatheGarlic(count) {
    if (client.state !== 'online') return false;
    const n = Math.max(1, Math.floor(Number(count) || 1));
    client.send('garlic_breath', { count: n });
    // buildVerbMessage's they_effects (garlic.js 151-155): after the eat line itself.
    queueMicrotask(() => engine.pushActivity?.(VERB_TEXT.garlicEveryone(n)));
    note(`garlic:breath:${n}`);
    return true;
  }

  function onGarlic(m) {
    const from = { id: Number(m?.from?.id) || 0, name: cleanName(m?.from?.name) };
    const count = Math.max(1, Math.floor(Number(m?.count) || 1));
    const player = pc();
    // garlic.js:139 metabolics_lose_mood(mood_amount): what it really took.
    const lost = player ? Math.round(loseMood(player, garlicMood(m?.mood ?? count))) : 0;
    engine.pushActivity?.(VERB_TEXT.smelledGarlic(from.name, count, lost));
    note(`garlic:smelled:${from.id}:${lost}`);
    engine.updateHud?.();
    engine.save?.();
  }

  client.on('msg:garlic_smell', onGarlic);

  // —— Bacon (bacon.js 108-121, I824): told to the street, once a minute (verbs.go) ——

  function sniffedBacon() {
    if (client.state !== 'online') return false;
    client.send('bacon_sniff', {});
    note('bacon:sniffed');
    return true;
  }

  client.on('msg:bacon_smell', (m) => {
    const line = baconSmeltLine(cleanName(m?.from?.name), pc());
    engine.pushActivity?.(line);
    engine.toast?.(line, 3400);
    note(`bacon:smelled:${Number(m?.from?.id) || 0}`);
  });
  client.on('msg:party_blowout', () => {
    // home.js:216: achievements_increment('attended_party', 'blowout').
    engine.achievement?.('attended_party:blowout', 1);
    note('blowout');
  });
  client.on('roster', () => {
    // A new street (or a new socket): its games are told again; the server forgets a socket's word.
    others.clear();
    influence = null;
    nextInfluence = 0;
    publish();
  });

  return {
    client,
    get last() { return last; },
    get mine() { return mine; },
    /** QA: the player's tanks and purse. */
    snapshot() {
      const p = pc() || {};
      return { energy: p.energy, mood: p.mood, xp: p.xp, imagination: p.imagination, currants: p.currants, others: [...others.keys()] };
    },
    act,
    pickPlayer,
    askWord,
    submitWord,
    charadesCheck,
    breatheGarlic,
    sniffedBacon,
    tick(now) {
      tickInfluence(now);
      if (mine && mine.ends && Date.now() > mine.ends + 5000) mine = null; // the server's end was lost
    },
    menu() {
      return emoteMenu({ inv: engine.inv, upgrades: engine.emotionalBearUpgrades?.() || [], race: isVerbRaceStreet(street()) });
    },
    soakReady() {
      return WATERING_CANS.some((c) => countItem(engine.inv, c) > 0) && here().length > 0;
    },
    here,
  };
}

function ensure(engine) {
  if (session) return session;
  if (!isMp(engine)) return null;
  session = createSession(engine, engine.query('realtimeClient'));
  globalThis.groddlePlayerVerbs = session;
  return session;
}

export const playerVerbsMpFeature = {
  id: PLAYER_VERBS_FEATURE_ID,

  init(engine) {
    multiplayer = engine?.mode === 'multiplayer';
  },

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine)?.tick(now);
  },

  /** Another player's Glitch: its menu plus the pack's emotes (main.js:3547-3580). */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    const mine = session.menu();
    if (!mine.length) return null;
    return [...base.filter((v) => !String(v.id).startsWith(MENU_PREFIX)), ...mine];
  },

  runVerbOverride(target, verbId) {
    const id = String(verbId || '');
    if (!session || !id.startsWith(MENU_PREFIX) || !target?.playerId) return null;
    const verb = id.slice(MENU_PREFIX.length);
    if (!PLAYER_VERBS[verb]?.emote) return null;
    return session.act(verb, { id: Number(target.playerId), name: cleanName(target.label || target.name) });
  },

  /** The pack: Splank (Plank), Soak (Watering Can), Bestow (Random Kindness), and Play for (musicblocks/Conch) ask whom. */
  packVerbs(classTsid, engine) {
    if (!multiplayer || !session || engine?.mode !== 'multiplayer') return null;
    const c = String(classTsid || '');
    const anyone = session.here().length > 0;
    if (c === PLANK) {
      const reason = inNoSplankRoom(engine) ? VERB_TEXT.plankRace : !anyone ? VERB_TEXT.nobody : '';
      return [{ id: PACK_SPLANK, label: PLAYER_VERBS.splank.label, enabled: !reason, reason, tooltip: PLAYER_VERBS.splank.tooltip }];
    }
    if (isSoakCan(c)) {
      return [{ id: PACK_SOAK, label: PLAYER_VERBS.soak.label, enabled: anyone, reason: anyone ? '' : VERB_TEXT.nobody, tooltip: PLAYER_VERBS.soak.tooltip }];
    }
    if (c === RANDOM_KINDNESS) {
      return [{ id: PACK_BESTOW, label: PLAYER_VERBS.bestow.label, enabled: anyone, reason: anyone ? '' : VERB_TEXT.nobody, tooltip: PLAYER_VERBS.bestow.tooltip }];
    }
    if (c === CONCH_CLASS) {
      // conch.js 141-147: the Play's gate (blown, or the quest not done); hidden otherwise.
      const mem = engine.query?.('questMemory', CONCH_QUEST, engine) || {};
      const done = (engine.questState?.completed || []).includes(CONCH_QUEST);
      if (!conchVerbsOpen({ done, blown: Boolean(mem.conchBlown) })) return null;
      return [{ id: PACK_PLAY_FOR, label: PLAYER_VERBS.play_for.label, enabled: anyone, reason: anyone ? '' : VERB_TEXT.nobody, tooltip: PLAYER_VERBS.play_for.tooltip }];
    }
    if (isMusicblock(c)) {
      return [{ id: PACK_PLAY_FOR, label: PLAYER_VERBS.play_for.label, enabled: anyone, reason: anyone ? '' : VERB_TEXT.nobody, tooltip: PLAYER_VERBS.play_for.tooltip }];
    }
    return null;
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (!session) return false;
    if (verbId === PACK_SPLANK && String(classTsid || '') === PLANK) {
      const why = inNoSplankRoom(engine) ? VERB_TEXT.plankRace : !session.here().length ? VERB_TEXT.nobody : '';
      if (why) {
        engine.toast?.(why);
        return true;
      }
      return session.pickPlayer('splank');
    }
    if (verbId === PACK_BESTOW) return session.pickPlayer('bestow', Number.isInteger(opts?.copy) ? { copy: opts.copy } : {});
    if (verbId === PACK_SOAK) return session.pickPlayer('soak');
    if (verbId === PACK_PLAY_FOR && (isMusicblock(classTsid) || classTsid === CONCH_CLASS)) return session.pickPlayer('play_for', { block: String(classTsid) });
    return false;
  },

  /**
   * The pack's Emotional Bear (report #201): Hug, High five, Kiss and Moon are requires_target_pc
   * (emotional_bear.js 57, 135, 203, 319), so in multiplayer they are for the players on the
   * street, never the solo companions. The row: off in a race (conditions 67-71) or with nobody
   * here (the client left such verbs out when you were alone, InteractionMenuController.as 1695);
   * the energy check is the handler's, with the real name (act). Null in solo.
   */
  bearEmoteRow(actionId, engine) {
    const v = PLAYER_VERBS[actionId];
    if (engine?.mode !== 'multiplayer' || v?.item !== BEAR) return null;
    const s = ensure(engine);
    const reason = isVerbRaceStreet(engine.streetTsid) ? VERB_TEXT.bearRace : !s?.here().length ? VERB_TEXT.nobody : '';
    return { enabled: !reason, reason, tooltip: 'Pick a player on this street to emote with' };
  },

  /** The bear row's click in multiplayer: whom, from the players here (pickPlayer); then act as the player menu does. */
  bearEmote(actionId, engine) {
    const v = PLAYER_VERBS[actionId];
    if (engine?.mode !== 'multiplayer' || v?.item !== BEAR) return null;
    const s = ensure(engine);
    const why = isVerbRaceStreet(engine.streetTsid) ? VERB_TEXT.bearRace : !s?.here().length ? VERB_TEXT.nobody : '';
    if (why) {
      engine.toast?.(why);
      return true;
    }
    s.pickPlayer(actionId);
    return true;
  },

  /** potions-feature: canQuaff with real players (potion_charades.js 511-517). */
  charadesCheck(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.charadesCheck() || null;
  },

  /** potions-feature: onQuaff's askPlayer (541-552); the potion goes when the server takes the word. */
  charadesQuaff(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    if (!s) return null;
    s.askWord();
    return { ok: true, noUse: true, tag: 'charades_ask' };
  },

  /** buff-triggers-feature: a Garlic started the breath (garlic.js 128-150). */
  garlicBreath(count, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.breatheGarlic(count) || null;
  },

  /** item-verbs-more-feature: a Rasher of Bacon was sniffed (bacon.js 108-121). */
  baconSniffed(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.sniffedBacon() || null;
  },

  /** quests-mp-feature: the verbs on another player are live. */
  playerVerbsReady(engine) {
    return engine?.mode === 'multiplayer' && session ? true : null;
  },

  /** quests-mp-feature (Super Soaker's offer): a Watering Can and another player here. */
  playerVerbsSoakReady(engine) {
    return engine?.mode === 'multiplayer' && session?.soakReady() ? true : null;
  },

  save() {
    if (!multiplayer || !slice.feat.length) return undefined;
    return { feat: slice.feat };
  },

  restore(s, engine) {
    multiplayer = engine?.mode === 'multiplayer';
    slice = multiplayer ? normalizeVerbsSlice(s) : normalizeVerbsSlice(null);
  },
};
