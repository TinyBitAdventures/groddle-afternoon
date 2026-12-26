/**
 * Giant Icons (js/giant-icons.js) as a feature module.
 *
 *  - Emblems in the pack: Iconize (11 of one Giant), Caress (+25 mood),
 *    Consider (+20 energy), Contemplate (+30 iMG), each once a game day.
 *  - Icons in the pack: Ruminate (mood), Revere (energy), Reflect (iMG), each
 *    once a game day and one of the Icon's 20 actions; Tithe (121 currants,
 *    +5 actions at 10 or fewer, doubles your next gift from it); Place.
 *  - Placed on a street, an Icon checks once a minute per Giant as you walk
 *    past and, 5% of the time, bestows Giant Love (mood, energy, iMG or
 *    favor) with the ICON_GIANT_LOVE sound and a heart burst; out of actions
 *    it asks for a tithe.
 *  - #697 (G1302, Austin: as Glitch): your home is a POL (locations/inc_pols.js
 *    731), so Place works on your home street, in your house and on a Tower
 *    floor with no "picked up by anyone" prompt (include/icon.js 27-45); it
 *    stands there, saved, and only you pick it up (canPickup 1-12); Ruminate,
 *    Revere and Reflect show on it (52, 118, 183), and it bestows as anywhere.
 *    Online, a visitor sees your Icons on your home street (in the house and
 *    on a Tower floor too for whoever may be there, G1018: the site's list with
 *    the visit, src/Neighbours.php iconRows, through neighbours-mp-feature
 *    homeVisitIcons) and may Ruminate, Revere and Reflect on them, once a game
 *    day per Icon class from their own save, the rewards theirs, and gets its
 *    bestowments from their own clock. What the source kept on the Icon is the
 *    Icon's, for everyone (Austin 2026-11-25: "match Glitch's shared use"):
 *    its actions (every use, by anyone, spends one) and its last tither (a
 *    visitor may Tithe it: the payer's currants, +5 actions, the payer's next
 *    use or bestowment doubled). An Icon in a home keeps its tither on itself
 *    (row.tither: a player's id, 0 solo). Online each use goes through the
 *    site (src/HomeIcons.php: one count, checked under a lock) and its proof
 *    through the realtime server (home_icon_tell, home_iconed) to the owner
 *    and everyone there; the owner's game reads its Icons' count from the site
 *    when it comes home (homeIcons). Every floor of the house is the house (R5,
 *    G1313): an upper floor's Icons are shared as the ground floor's. Public streets online stay refused (M20, G945). From level 10 it calls out and offers its
 *    recorded "Voices of the Giants" message (111 iMG) by the source's
 *    conversation rules, and a walk-in that brings an offer bestows nothing
 *    (include/icon.js 565-575, G214); Talk to then tells it (G202: the shared record,
 *    js/conversations.js, and features/conversations-feature.js, which owns
 *    the verb). Pick it back up any time.
 *  - #1881 (ours, js/giant-crests.js): in your own home a Giant's Wall Crest takes that Giant's Icon (Put
 *    in Icon, in the crest's own menu) and gives it back (Take out Icon). In it, it is a placed Icon like any
 *    other (row.in: the crest), drawn by the crest, which glows and answers for it.
 *  - The first Icon completes "Loyalty's Rich Reward" (icons_created, offered
 *    by the Magic Rock once a Giant has given you four emblems); Icons of
 *    all eleven Giants grant Giant Lover.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&icondemo=1 grants 11
 *     Emblems of Alph, an Icon of Mab down to 3 actions, level 20 and 2,000
 *     currants. &iconautoplay=1 iconizes, caresses/considers/contemplates,
 *     ruminates/reveres/reflects, tithes the Mab icon, places the Alph icon,
 *     walks into it with the source testing flag (always bestows), waits for
 *     its conversation offer (that collision bestows nothing, G214), talks
 *     to it, answers every line, walks out and back in for a bestowment and
 *     picks it up (add &convo=dev for the source's dev-server offer rules, otherwise
 *     the offer waits 5 minutes after load and on donate_to_all_shrines).
 *     &iconautoplay=home with &homedemo=home (#697) places the Alph icon on your
 *     home street and ruminates on it there (canvas iconHere home:street).
 *     &icontesting=1 alone keeps placed icons in testing
 *     mode; &iconlover=1 adds 11 emblems of every Giant. Canvas: iconPack,
 *     iconPlaced, iconLast, iconBestowed, iconAutoplay, iconActions,
 *     iconOfferCollisions (walk-ins that offered instead of bestowing).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=ad95c0da';
import { priceText } from '../price.js?v=35cd2331';
import { addItem, countItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
import { getGameDayKey } from '../game-day.js?v=7985047b';
import { XP_FOR_LEVEL } from '../progression.js?v=03407362';
import { emblemCostFor } from '../shrines.js?v=6efd0c3e';
import { giantDisplayName } from '../giant-names.js?v=0e295891';
import { landingY } from '../walk-surface.js?v=a5f17b4c';
import {
  EMBLEM_VERBS,
  GIANT_ICON_DATA,
  GIANT_ICON_IDS,
  GIANT_LOVER,
  GIANT_LOVE_MS,
  ICON_VERBS,
  ICONIZE_COUNT,
  adoreCheck,
  adoreIcon,
  adoreShared,
  bestowCheck,
  bestowMessage,
  createIconState,
  emblemVerbCheck,
  giantForEmblem,
  giantForIcon,
  homePlaceKey,
  iconize,
  isHomePlaceKey,
  legacyIconTalks,
  pickUpIcon,
  placeGroundIcons,
  placeIcon,
  rollIconDay,
  shiftHomeIcons,
  syncPackIcons,
  titheCheck,
  titheCost,
  titheIcon,
  titheMessage,
  useEmblem,
} from '../giant-icons.js?v=4d1e5f5c';
import { furnitureSize } from '../home-decor.js?v=3b05f44a';
import { pieceLabel } from '../furniture-upgrades.js?v=5d32d738';
import { CREST_TEXT, crestGiant } from '../giant-crests.js?v=2639927d';
import { groundKey, groundStacks, ownGroundRows, ownGroundState, pruneOwnGround } from '../ground-stacks.js?v=22792362';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { playSheetOverlay } from '../overlay-art.js?v=e9563822';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { forceMetabolic, gainMetabolic } from '../metabolics.js?v=48f784bf';
import { CONVERSATION_RULES, adoptLegacyTalks, conversationRecord, hasCompleted, toldRecord } from '../conversations.js?v=8b5536cc';
import { TELLERS } from '../conversations-data.js?v=f11b7e02';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { publicStreet } from '../shared-street.js?v=576f48a9';
import { insideProof, readVisitScene } from '../neighbours-mp.js?v=76d52665';
import { isHousePlace } from '../home-floors.js?v=d45bd128';
import { createMinnAccount } from '../minn-account.js?v=5f13a358';
import { saveStore, savedThrough } from '../save-store.js?v=73050a51';
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../homes.js?v=42f864ac';
import { gnomePlaceFor, visitGnomePlace } from '../garden-gnome.js?v=b052116c';
import { homesFeature } from './homes-feature.js?v=b757a89c';
import { standOnFeet } from '../sprite-feet.js?v=6a218264';

export const ICONS_FEATURE_ID = 'giant-icons';
const WORLD_ART = (iconClass) => `assets/sprites/giant-icons/${iconClass}.webp`;
const COLLIDE_W = 150; // apiSetHitBox(300, 250) is centred on the icon
const COLLIDE_H = 250;
/** #1074: how far over your feet Place lets an Icon down in a home room, so a low table under it catches it. */
export const PLACE_HAND_UP = 60;

let state = createIconState();
/** #1588: when each of your Icons was set on the piece it rests on (id -> ms), so it sorts with the stacks there. */
let setAt = {};
let last = '';
let views = [];
let fx = []; // playSheetOverlay handles (icon_giant_love)
let demoDone = false;
let autoplayAt = 0;
let autoplayStep = 0;
let autoplayLog = [];
let autoplayTalkUntil = 0;
/** Collisions that made a conversation offer instead of a bestowment (QA: iconOfferCollisions). */
let offerCollisions = 0;
/** #697: the home place whose Icons are drawn now (home:<place>, or visit:<owner>:<place>), or null. */
let drawnHome = null;
let homePollAt = 0;
/** #1074: where the Icons drawn on a visit stood when drawn (visitRowsPrint), '' otherwise. */
let drawnVisitPrint = '';
const visitRowsPrint = (rows) => rows.map((r) => `${r.id}@${r.x},${r.y}${r.in ? `:c${r.in}` : ''}${r.float ? ':f' : ''}${r.flip ? ':m' : ''}`).join(';');
let groundPollAt = 0;
/** Shared Icon stacks already asked for (claimSharedStack), by id: each is asked once a load. */
let groundClaimed = new Set();

const dayKey = () => getGameDayKey();
const owned = (engine) => engine.pc?.imaginationUpgrades || [];
const level = (engine) => Math.max(1, Number(engine.pc?.level) || 1);
const ctxFor = (engine, pol = false) => ({ level: level(engine), upgrades: owned(engine), skills: engine.learnedSkills || [], pol, me: meId(engine) });

/* ------------------------------------------- #697: a home's Icons, shared online */

/** The places a visitor can reach, whose Icons the site keeps one count for (HomeIcons::act): every floor of the house too (R5, G1313). */
const SHARED_PLACE = { test: (place) => /^(street|tower:\d)$/.test(String(place || '')) || isHousePlace(place) };
/** { client, account, busy } online (the realtime client and the site), or null solo. */
let net = null;

/** Who you are: your player id online, 0 solo (a home Icon's tither). */
function meId(engine) {
  if (engine?.mode !== 'multiplayer') return 0;
  return Number(net?.client?.me?.id) || Number(globalThis.GRODDLE_MP_BOOT?.player?.id) || 0;
}

function online(engine) {
  if (engine?.mode !== 'multiplayer') return null;
  if (net) return net;
  if (typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return wireNet(engine, client, createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' }));
}

function wireNet(engine, client, account) {
  net = { client, account, busy: new Set(), synced: '' };
  client.on?.('msg:home_iconed', (msg) => heardIcon(engine, msg));
  // Back online: read my own Icons again on the next look.
  client.on?.('hello', () => {
    if (net) net.synced = '';
  });
  return net;
}

/** Where a drawn Icon's shared count is kept: { owner, place }, or null (solo, a public street). */
function sharedAt(engine, v) {
  if (!v?.home || !online(engine)) return null;
  const place = v.visit ? v.row.place : String(v.key).slice(HOME_PREFIX_LEN);
  if (!SHARED_PLACE.test(place)) return null;
  return { owner: v.visit ? v.visit.owner : meId(engine), place };
}
const HOME_PREFIX_LEN = homePlaceKey('x').length - 1;

/** A shared Icon's count and tither as the site or the realtime server says them. */
function setShared(v, icon) {
  if (!icon) return;
  if (Number.isFinite(Number(icon.actions ?? icon.n))) v.row.actions = Math.max(0, Math.floor(Number(icon.actions ?? icon.n)));
  const t = 'tither' in icon ? icon.tither : icon.t;
  if (Number.isInteger(t) && t > 0) v.row.tither = t;
  else delete v.row.tither;
  if (v.target) v.target.subtitle = subtitleFor(v.row, v.visit);
}

/**
 * One act on a shared Icon through the site (POST groddle/v1/homes/{owner}/icons). Your own Icon
 * just set down may not be in the stored save yet: write it and ask once more. Null when it could
 * not be asked (the reason said); else the site's answer, already laid on the Icon and told.
 */
async function siteAct(engine, v, act) {
  const n = online(engine);
  const at = sharedAt(engine, v);
  if (!n || !at || n.busy.has(v.row.id)) return null;
  n.busy.add(v.row.id);
  const ask = () => n.account.iconAct(at.owner, { icon: v.row.id, place: at.place, act }, v.visit && isHousePlace(at.place) ? insideProof(at.owner) : '');
  let res = null;
  try {
    try {
      res = await ask();
    } catch (err) {
      if (v.visit || err?.code !== 'groddle_icon_gone') throw err;
      engine.save?.();
      await savedThrough(saveStore);
      res = await ask();
    }
  } catch (err) {
    say(engine, err?.message || "The Icon can't be reached right now.", false);
    return null;
  } finally {
    n.busy.delete(v.row.id);
  }
  setShared(v, res?.icon);
  if (typeof res?.tell === 'string' && res.tell) n.client.send?.('home_icon_tell', { token: res.tell });
  if (!v.visit) engine.save?.();
  publish(engine);
  return res;
}

/** The view drawn for a shared Icon: yours by place and id, or one on the visit you are on. */
function sharedView(owner, place, id, engine) {
  return views.find((v) => v.home && v.row.id === id && (v.visit ? v.visit.owner === owner && v.row.place === place : owner === meId(engine) && v.key === homePlaceKey(place))) || null;
}

/** home_iconed (homes_help.go iconTell): someone used an Icon in a home: its new count. */
function heardIcon(engine, msg) {
  const owner = Number(msg?.owner) || 0;
  const a = msg?.act || {};
  const id = String(a.i || '');
  const place = String(a.pl || '');
  if (!owner || !id || !SHARED_PLACE.test(place)) return;
  if (owner === meId(engine)) {
    const row = (state.placed[homePlaceKey(place)] || []).find((r) => r.id === id);
    if (!row) return;
    setShared({ row, visit: null, target: sharedView(owner, place, id, engine)?.target }, a);
    engine.save?.();
  } else {
    const v = sharedView(owner, place, id, engine);
    if (v) setShared(v, a);
  }
  publish(engine);
}

/** Your own Icons' count as the site keeps it (the owner's catch-up: uses while you were away). */
async function syncOwn(engine) {
  const n = online(engine);
  if (!n?.account?.homeIcons) return;
  let answer;
  try {
    answer = await n.account.homeIcons();
  } catch (err) {
    console.warn('[giant-icons]', err?.message || err);
    return;
  }
  let changed = false;
  for (const icon of Array.isArray(answer?.icons) ? answer.icons : []) {
    const place = String(icon?.place || '');
    const row = (state.placed[homePlaceKey(place)] || []).find((r) => r.id === String(icon?.id || ''));
    if (!row) continue;
    const before = `${row.actions}:${row.tither ?? ''}`;
    setShared({ row, visit: null, target: sharedView(meId(engine), place, row.id, engine)?.target }, icon);
    if (`${row.actions}:${row.tither ?? ''}` !== before) changed = true;
  }
  if (changed) engine.save?.();
  publish(engine);
}

/**
 * #697: the place in your own home you stand in (street, house, house:<floor>, tower:<floor>: the
 * Garden Gnome's rule, js/garden-gnome.js gnomePlaceFor), or null: anywhere else, or online in
 * someone else's home.
 */
function homePlace(engine) {
  const tsid = engine.streetTsid;
  const home = engine.homeContext?.() || {};
  if (!home.inHome || engine.transientInstance?.()) return null;
  if (engine.mode === 'multiplayer' && readVisitScene(tsid)) return null;
  if (tsid !== HOME_STREET_TSID && tsid !== HOME_INTERIOR_TSID) return null;
  // The homes feature's scene names the floor; before it has one, the home's own room.
  // #1064: the fallback scene says which place it is (homeContext place; the house's own tsid is the house).
  const scene = homesFeature._state?.()?.scene || (home.room ? { room: home.room, place: home.place || (tsid === HOME_INTERIOR_TSID ? 'house' : home.room) } : null);
  if (scene?.room === 'street' && tsid !== HOME_STREET_TSID) return null;
  if (scene?.room === 'interior' && tsid !== HOME_INTERIOR_TSID) return null;
  return gnomePlaceFor(scene, { inHome: true });
}

/** Where a placed Icon here is kept in the save: home:<place> at home, else the street's tsid. */
function placeKey(engine) {
  return homePlaceKey(homePlace(engine)) || engine.streetTsid;
}

/**
 * #697: the Icons to draw in a home room now: your own ({ key, own: true, rows }), or online on a
 * visit the owner's in the room you stand in ({ key: visit:<owner>:<place>, own: false, owner,
 * name, rows }); null anywhere else (a street's Icons are drawn on street entry).
 */
function homeShown(engine) {
  const place = homePlace(engine);
  if (place) {
    const key = homePlaceKey(place);
    return { key, own: true, rows: state.placed[key] || [] };
  }
  if (engine.mode !== 'multiplayer') return null;
  const scene = readVisitScene(engine.streetTsid);
  const there = visitGnomePlace(scene);
  if (!there) return null;
  const visit = engine.query?.('homeVisitIcons', engine);
  if (!visit || visit.owner !== scene.owner) return null;
  const rows = (Array.isArray(visit.icons) ? visit.icons : []).filter((r) => r.place === there);
  return { key: `visit:${visit.owner}:${there}`, own: false, owner: visit.owner, name: String(visit.name || 'someone'), rows };
}

function publish(engine) {
  if (!engine?.setData) return;
  const inv = engine.inv || {};
  engine.setData('iconPack', GIANT_ICON_IDS.filter((g) => countItem(inv, GIANT_ICON_DATA[g].iconClass) > 0).map((g) => `${g}:${(state.pack[g] || []).join('/')}`).join(',') || 'none');
  const here = drawnHome?.startsWith('visit:') ? views.filter((v) => v.visit).map((v) => v.row) : state.placed[drawnHome || engine.streetTsid] || [];
  engine.setData('iconPlaced', here.map((r) => `${r.giant}:${r.actions}`).join(',') || 'none');
  engine.setData('iconHere', drawnHome || '');
  engine.setData('iconLast', last || 'none');
  engine.setData('iconBestowed', String(state.bestowed));
  engine.setData('iconIconized', state.iconized.join(',') || 'none');
  const v = views[views.length - 1];
  engine.setData('iconSprite', v ? `${Math.round(v.sprite.x)},${Math.round(v.baseY)},${v.sprite.texture?.width || 0}x${v.sprite.texture?.height || 0},player=${Math.round(engine.player?.x || 0)},${Math.round(engine.player?.y || 0)}` : 'none');
}

/** "+25 mood", "+20 energy", "+30 iMG": what landed, for the popup (item.js transformEffects). */
function effectWords(effects) {
  return Object.entries(effects || {})
    .filter(([, v]) => Number(v))
    .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k === 'xp' ? 'iMG' : k}`)
    .join(', ');
}

function say(engine, msg, ok = true, effects = null) {
  last = String(msg || '').trim();
  if (effects) engine.pushActivity?.({ base: last.replace(/\.$/, ''), effects });
  else engine.pushActivity?.(last);
  // Ticket 48: the popup says what you got, as the source's verb message did (item.js
  // buildVerbMessage 26-74: "You caressed an Emblem of Lem. +25 Mood"); nothing when nothing landed.
  const words = effects ? effectWords(effects) : '';
  engine.toast?.(words ? `${last} ${words}` : last, ok ? 2800 : 2400);
  engine.refreshPack?.();
  publish(engine);
}

/** Pay a metabolic/iMG reward the way other features do; returns what actually landed. */
function grant(engine, stat, amount) {
  const pc = engine.pc;
  if (stat === 'xp') {
    // include/icon.js 230, 455 and emblem_*.js: stats_add_xp(n, false) takes the mood bonus.
    const landed = grantMoodXp(pc, amount);
    engine.updateHud?.();
    return landed;
  }
  // Ticket 48: the real limits (metabolics_recalc_limits: mood shares the energy tank), and a gain
  // never lowers the stat: mood 134 with a +25 Caress was cut to the old fixed 100 (-34).
  // metabolics_add_mood / add_energy (inc_metabolics.js 40-98) add nothing while dead.
  const landed = gainMetabolic(pc, stat, amount);
  engine.updateHud?.();
  return Math.round(landed);
}

function grantFavor(engine, giant, amount) {
  const shrine = engine.shrineState;
  const favor = shrine?.favor || engine.pc?.giantFavor;
  if (!favor) return 0;
  const cap = shrine ? emblemCostFor(shrine, giant) : Infinity;
  const before = favor[giant] || 0;
  favor[giant] = Math.min(cap, before + amount);
  engine.updateHud?.();
  return Math.round(favor[giant] - before);
}

/* ---------------------------------------------------------- pack verbs */

function emblemPackVerbs(giant, engine) {
  const inv = engine.inv;
  const def = GIANT_ICON_DATA[giant];
  const rows = [];
  if (countItem(inv, def.emblemClass) >= ICONIZE_COUNT) {
    rows.push({ id: 'iconize', label: 'Iconize', enabled: true, tooltip: `Combine 11 Emblems of ${giantDisplayName(giant)} to form an Icon`, primary: true });
  }
  for (const [verb, v] of Object.entries(EMBLEM_VERBS)) {
    const check = emblemVerbCheck(state, giant, verb);
    rows.push({ id: verb, label: verb.charAt(0).toUpperCase() + verb.slice(1), enabled: check.ok, reason: check.msg || '', tooltip: v.tooltip });
  }
  return rows;
}

/** Place's refusals: one not on a street or at home, someone else's home, and (M20) one others share online. */
export const PLACE_TEXT = Object.freeze({
  notStreet: 'Icons can only be placed on a street or in your home.',
  // ours: icon_place_conditions hid Place in someone else's POL (state null); a disabled row says why.
  theirHome: 'You can only place an Icon in your own home.',
  // ours: a placed Icon is kept in your own save, so online others would never see or take it.
  shared: "Other players can't see a placed Icon yet, so it stays in your pack here.",
  // #867: include/icon.js canDrop 14-16 is {ok: 0}, so Drop was hidden for an Icon (takeable.js
  // 110-114 hides the verb) and Place was the only way down. Drop shows greyed with this hint, as the
  // Garden Gnome's does (garden-gnome-feature.js packDropBlockReason).
  useInstead: 'Use Place to set the Icon down.',
});

/**
 * Why Place is refused here, or ''. icon_place_conditions (include/icon.js 18-24) only refuses
 * someone else's POL, and on a public street icon_place warns "it can be picked up by anyone"
 * (icon.js 26-46, canPickup 1-12). Your own home is a POL (inc_pols.js 731): Place works there
 * with no prompt (#697). Online (audit M20, G945) a placed Icon on a street is still per player
 * (no realtime code holds it), so on a street others share it stays in the pack until the
 * server can share it; a place Glitch kept to one player is yours alone, so Place works there.
 */
function placeRefusal(engine) {
  if (homePlace(engine)) return '';
  if (engine.mode === 'multiplayer' && readVisitScene(engine.streetTsid)) return PLACE_TEXT.theirHome;
  if (engine.transientInstance?.() || engine.homeContext?.().inHome) return PLACE_TEXT.notStreet;
  if (engine.mode === 'multiplayer' && publicStreet(engine)) return PLACE_TEXT.shared;
  return '';
}

function iconPackVerbs(giant, engine) {
  syncPackIcons(state, engine.inv);
  const ctx = ctxFor(engine);
  const rows = [];
  const tithe = titheCheck(state, { giant }, { ...ctx, currants: engine.pc.currants });
  const cost = titheCost(ctx.level, ctx.upgrades);
  rows.push({ id: 'tithe', label: `Tithe ${priceText(cost)}`, enabled: tithe.ok, reason: tithe.msg || '', tooltip: `Insert ${cost} currants to support the Icon`, primary: tithe.ok });
  for (const [verb, v] of Object.entries(ICON_VERBS)) {
    const check = adoreCheck(state, { giant }, verb, ctx);
    rows.push({ id: verb, label: v.label, enabled: check.ok, reason: check.msg || '', tooltip: `${v.label}: ${v.stat === 'xp' ? 'iMG' : v.stat} from the Icon (${(state.pack[giant] || [])[0] ?? 0} actions left)` });
  }
  const refused = placeRefusal(engine);
  rows.push({ id: 'place', label: 'Place', enabled: !refused, reason: refused || PLACE_TEXT.notStreet, tooltip: 'Place this Icon on the ground' });
  return rows;
}

function runEmblemVerb(giant, verbId, engine) {
  if (verbId === 'iconize') {
    const res = iconize(state, engine.inv, giant);
    if (!res.ok) return say(engine, res.msg, false), true;
    engine.playSound?.('DONATION_RECIEVE_EMBLEM', { volume: 0.6 });
    say(engine, res.msg);
    // quests_inc_counter('icons_created') + achievements VERB:iconize.
    engine.achievement?.('icons_created', 1);
    engine.achievement?.(`VERB:iconize:${GIANT_ICON_DATA[giant].emblemClass}`, 1);
    if (res.giantLover) engine.grantAchievement?.(GIANT_LOVER);
    engine.save?.();
    return true;
  }
  const res = useEmblem(state, giant, verbId);
  if (!res.ok) return say(engine, res.msg, false), true;
  const actual = grant(engine, res.stat, res.amount);
  say(engine, res.msg, true, { [res.stat]: actual });
  engine.save?.();
  return true;
}

function runIconVerb(giant, verbId, engine, ref = { giant }) {
  const ctx = ctxFor(engine);
  if (verbId === 'tithe') {
    const res = titheIcon(state, ref, engine.pc, ctx);
    if (!res.ok) return say(engine, res.msg, false), true;
    engine.playSound?.('PAY_50_CURRANTS', { volume: 0.6 });
    say(engine, res.msg);
    engine.save?.();
    return true;
  }
  if (verbId === 'place') {
    const refused = placeRefusal(engine);
    if (refused) return say(engine, refused, false), true;
    const p = engine.player;
    const ahead = (p?.x || 0) + 70 * (p?.scale?.x < 0 ? -1 : 1);
    const feet = p?.y || engine.groundY;
    // #1074: in a room of your home it rests where a stack let down from your hands would: on the
    // table or shelf under that spot (takeable_drop falls to the first item plat), else the floor.
    const rest = homePlace(engine) ? engine.query?.('homeRestSpot', ahead, feet - PLACE_HAND_UP, engine) : null;
    const x = rest ? rest.x : ahead;
    const y = rest ? rest.y : landingY(engine.platforms, x, feet - 40) ?? p?.y ?? engine.groundY;
    const key = placeKey(engine);
    const res = placeIcon(state, engine.inv, giant, key, x, y, { me: meId(engine), on: rest?.on ?? null });
    if (!res.ok) return say(engine, res.msg, false), true;
    if (res.row.on != null) setAt[res.row.id] = Date.now();
    if (!isHomePlaceKey(key) || key === drawnHome) spawnIcon(engine, res.row, { key });
    engine.playSound?.('ITEM_DROP', { volume: 0.5 });
    say(engine, res.msg);
    engine.save?.();
    return true;
  }
  if (ICON_VERBS[verbId]) {
    const res = adoreIcon(state, ref, verbId, ref.pol ? { ...ctx, pol: true } : ctx);
    if (!res.ok) return say(engine, res.msg, false), true;
    if (verbId === 'reflect') engine.query?.('daysWorkDid', 'icon', engine); // A Day's Work (days-work-feature)
    const actual = grant(engine, res.stat, res.amount);
    say(engine, res.msg, true, { [res.stat]: actual });
    engine.save?.();
    return true;
  }
  return false;
}

function confirmPlace(giant, engine) {
  // icon_place on a public street: "it can be picked up by anyone. Proceed?"; in a POL
  // (your own home, #697) it is set down at once (takeable_drop, icon.js 42-44).
  const refused = placeRefusal(engine);
  if (refused) return say(engine, refused, false), true;
  if (engine.param?.('iconautoplay') || homePlace(engine)) return runIconVerb(giant, 'place', engine);
  engine.offerQuestDialogue?.({
    title: GIANT_ICON_DATA[giant].label,
    kicker: 'Place',
    beats: [{ text: 'If you place this icon here, it can be picked up by anyone. Proceed?', response: 'Yes' }],
    acceptLabel: 'Yes',
    declineLabel: 'No',
    onAccept: () => runIconVerb(giant, 'place', engine),
  });
  return true;
}

/* -------------------------------------------------------------- world */

/** The line under a placed Icon's name. */
const subtitleFor = (row, visit) => `${visit ? `${visit.name}'s Icon. ` : ''}${row.actions > 0 ? `${row.actions} actions before a tithe` : 'A tithe is due'}`;

/** #1777 (ours): a flipped Icon is drawn mirrored. */
function faceIcon(spr, row) {
  spr.scale.x = Math.abs(spr.scale.x) * (row.flip === true ? -1 : 1);
}

/**
 * Draws a placed Icon. key: where it is kept (a street tsid, or home:<place> in your own home);
 * visit: { owner, name } for someone else's Icon on a visit (#697), kept in their save.
 */
function spawnIcon(engine, row, { key = engine.streetTsid, visit = null } = {}) {
  if (row.in != null) return spawnCrestIcon(engine, row, { key, visit });
  const { PIXI } = engine;
  const def = GIANT_ICON_DATA[row.giant];
  const spr = new PIXI.Sprite(textureFromUrl(WORLD_ART(def.iconClass)));
  standOnFeet(spr);
  faceIcon(spr, row);
  spr.x = row.x;
  spr.y = row.y + 2;
  spr.zIndex = itemZ(def.iconClass, 2);
  spr._worldHitW = 90;
  spr._worldHitH = 110;
  engine.entityLayer.addChild(spr);
  // #1588: set on a piece, it draws in that piece's holder with the stacks set there (LocationRenderer.as 1477-1497).
  if (row.on != null && !visit) engine.query?.('homeHangOnPiece', spr, row.on, setAt[row.id] || 0, engine);
  const target = engine.register({
    classId: def.iconClass,
    featureId: ICONS_FEATURE_ID,
    label: def.label,
    subtitle: subtitleFor(row, visit),
    sprite: spr,
    iconId: row.id,
  });
  views.push({ row, sprite: spr, target, baseY: spr.y, t: Math.random() * 6, key, home: isHomePlaceKey(key) || Boolean(visit), visit, hungOn: visit ? null : row.on ?? null });
  publish(engine);
}

/* ----------------------------------------------- in a Giant's Wall Crest (#1881) */

/** How far under a crest its Icon still reaches you: a crest hangs higher than an Icon stands. */
const CREST_REACH_H = 420;
/** How long (ms) a crest has to be gone from its room before its Icon stands on the floor there. */
const CREST_GONE_MS = 2500;
let crestGoneAt = 0;

/** The room you are visiting and its drawn furniture (snapFrameVisit): { tsid, pieces } or null. */
let crestVisit = null;

/** The Giants' crests on show here: your own room's (homes-feature homeCrests), or the ones in the room you are visiting. */
function crestsHere(engine) {
  if (crestVisit?.tsid !== engine.streetTsid || !readVisitScene(engine.streetTsid)) return engine.query?.('homeCrests', engine) || null;
  return crestVisit.pieces.filter((p) => crestGiant(p?.item) && p.box && !p.box.destroyed).map(({ item, box }) => ({
    id: item.id,
    giant: crestGiant(item),
    label: pieceLabel(item, 'Wall Crest'),
    imbued: item.imbued === true,
    x: (box.parent?.x || 0) + box.x,
    y: (box.parent?.y || 0) + box.y,
    ...furnitureSize(item.classTsid, item.upgradeId, item),
    art: () => (box.destroyed ? null : box.art || null),
  }));
}

/** An Icon in a crest: the crest draws it, so here is only its hit box and its target. None while decorating (the piece is picked then). */
function spawnCrestIcon(engine, row, { key, visit }) {
  const crest = (crestsHere(engine) || []).find((c) => c.id === row.in && c.giant === row.giant);
  if (!crest || engine.query?.('homeEditMode', engine)) return;
  const def = GIANT_ICON_DATA[row.giant];
  const box = crestBox(engine, crest);
  const target = engine.register({
    classId: def.iconClass,
    featureId: ICONS_FEATURE_ID,
    label: crest.label,
    subtitle: subtitleFor(row, visit),
    sprite: box,
    iconId: row.id,
    reachAnywhere: true,
    // The piece it is, so a drag still moves it outside Decorate (homes-feature targetIsPiece).
    ...(visit ? {} : { state: { uid: crest.id } }),
  });
  views.push({ row, sprite: box, target, baseY: box.y, t: 0, key, home: true, visit, hungOn: null, crest: crest.id });
  publish(engine);
}

/** A crest's hit box, its outline the crest's own picture. */
function crestBox(engine, crest) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  box.addChild(new PIXI.Graphics().rect(-crest.w / 2, -crest.h, crest.w, crest.h).fill({ color: 0xffffff, alpha: 0.001 }));
  box.x = crest.x;
  box.y = crest.y;
  box.zIndex = 12;
  box._worldHitW = crest.w;
  box._worldHitH = crest.h;
  box.rimArt = crest.art;
  engine.entityLayer.addChild(box);
  return box;
}

/** Your own empty crests whose Giant's Icon is in your pack: a click offers to put it in (without one, their right-click menu says what it takes). */
let emptyCrests = [];
let crestPack = '';
const crestPackPrint = (engine) => GIANT_ICON_IDS.filter((g) => countItem(engine.inv, GIANT_ICON_DATA[g].iconClass) > 0).join();

function spawnEmptyCrests(engine, crests, own) {
  for (const t of emptyCrests) {
    engine.unregister?.(t);
    if (t.sprite && !t.sprite.destroyed) t.sprite.destroy({ children: true });
  }
  emptyCrests = [];
  crestPack = crestPackPrint(engine);
  if (!own || !crestPack || engine.query?.('homeEditMode', engine)) return;
  for (const crest of crests) {
    if (crest.imbued || countItem(engine.inv, GIANT_ICON_DATA[crest.giant].iconClass) < 1) continue;
    emptyCrests.push(engine.register({ classId: 'giant_crest', featureId: ICONS_FEATURE_ID, label: crest.label, subtitle: '', sprite: crestBox(engine, crest), reachAnywhere: true, state: { uid: crest.id, giant: crest.giant } }));
  }
}

/**
 * The room's furniture was drawn again: its crests' Icons go where the crests hang now, the marks on your own crests
 * follow what your save holds, and each crest's target is made again on its new picture.
 */
function syncCrests(engine) {
  const crests = crestsHere(engine);
  const here = homeShown(engine);
  if (!crests || !here || here.key !== drawnHome) return;
  for (const v of views.filter((x) => x.crest != null)) dropView(engine, v);
  if (here.own) {
    for (const crest of crests) {
      const row = here.rows.find((r) => r.in === crest.id && r.giant === crest.giant);
      if (row) {
        row.x = Math.round(crest.x);
        row.y = Math.round(crest.y);
      }
      // Marked by hand, or bought with the mark: only an Icon of yours makes it so. The draw this asks for comes back here.
      if (crest.imbued !== Boolean(row)) return void engine.query?.('homeCrestImbued', crest.id, Boolean(row), engine);
    }
  }
  spawnEmptyCrests(engine, crests, here.own);
  for (const row of here.rows) if (row.in != null) spawnCrestIcon(engine, row, { key: here.key, visit: here.own ? null : { owner: here.owner, name: here.name } });
}

/** An Icon whose crest is no longer in the room (sold, or the room was cleared) stands on the floor under where it hung. */
function freeLostIcons(engine, now) {
  const crests = engine.query?.('homeCrests', engine);
  const here = homeShown(engine);
  const lost = crests && here?.own && here.key === drawnHome ? here.rows.filter((r) => r.in != null && !crests.some((c) => c.id === r.in && c.giant === r.giant)) : [];
  if (!lost.length) {
    crestGoneAt = 0;
    return;
  }
  if (!crestGoneAt) crestGoneAt = now;
  if (now - crestGoneAt < CREST_GONE_MS) return;
  crestGoneAt = 0;
  for (const row of lost) {
    delete row.in;
    const rest = engine.query?.('homeRestSpot', row.x, engine.player?.y ?? engine.groundY, engine);
    if (rest) {
      row.x = rest.x;
      row.y = rest.y;
      if (rest.on != null) row.on = rest.on;
    }
    spawnIcon(engine, row, { key: here.key });
  }
  engine.save?.();
}

function putInCrest(engine, id) {
  const crest = (engine.query?.('homeCrests', engine) || []).find((c) => c.id === id);
  const place = homePlace(engine);
  if (!crest || !place || crest.imbued) return false;
  const res = placeIcon(state, engine.inv, crest.giant, homePlaceKey(place), crest.x, crest.y, { me: meId(engine), crest: crest.id });
  if (!res.ok) return say(engine, CREST_TEXT.need(giantDisplayName(crest.giant)), false), true;
  engine.query?.('homeCrestImbued', crest.id, true, engine);
  engine.playSound?.('DONATION_RECIEVE_EMBLEM', { volume: 0.6 });
  say(engine, CREST_TEXT.imbued(giantDisplayName(crest.giant)));
  engine.save?.();
  return true;
}

function viewFor(target) {
  if (!target) return null;
  return views.find((v) => v.target === target) || views.find((v) => !v.visit && v.row.id === target.iconId) || null;
}

function dropView(engine, v) {
  engine.unregister?.(v.target);
  if (v.sprite && !v.sprite.destroyed) v.sprite.destroy({ children: true });
  views = views.filter((x) => x !== v);
}

/** #697: the home room's Icons drawn again (a new room, or a visit's list came). */
/**
 * #867 (Austin 2026-12-01): Icons let down by Drop before it was refused become placed Icons where
 * they lie (giant-icons.js placeGroundIcons): the save's own stacks here, in your own home (any
 * room) and, solo, on a street. Online a public street keeps them (Place is refused there, G945),
 * and on your own home's shared floor an Icon stack you dropped is claimed into your save first
 * (drops-mp-feature claimSharedStack, as Decoration Mode moves one onto a shelf: the server's pickup,
 * your ledger); its own stack then turns on the next pass. Someone else's dropped Icon on your
 * floor stays theirs (the server returns it after 7 days, drops.go). `draw`: spawn the new rows
 * (false when the caller draws the place's rows itself). Returns how many Icons were placed.
 */
function settleGroundIcons(engine, { draw = true } = {}) {
  if (engine.transientInstance?.()) return 0;
  const home = homeShown(engine);
  let key = '';
  if (home?.own) key = home.key;
  else if (!home && engine.mode !== 'multiplayer' && !engine.homeContext?.().inHome) key = engine.streetTsid;
  if (!key) return 0;
  const gk = groundKey(engine);
  const rows = ownGroundState(engine) ? ownGroundRows(engine, gk) : [];
  let made = [];
  if (rows.some((r) => giantForIcon(r?.classTsid))) {
    made = placeGroundIcons(state, rows, key);
    pruneOwnGround(engine, gk);
  }
  if (made.length) {
    if (draw && engine.PIXI && engine.entityLayer && (!isHomePlaceKey(key) || key === drawnHome)) for (const row of made) spawnIcon(engine, row, { key });
    last = `settled ${made.length} at ${key}`;
    engine.droppedItemsChanged?.();
    engine.save?.();
    publish(engine);
  }
  if (home?.own && engine.mode === 'multiplayer') {
    const me = meId(engine);
    for (const s of me ? groundStacks(engine, gk) : []) {
      if (!s?.shared || !giantForIcon(s.classTsid) || Number(s.by?.id) !== me || groundClaimed.has(s.id)) continue;
      const res = engine.query?.('claimSharedStack', s.id, { tsid: gk, x: s.x, y: s.y, on: null, into: null }, engine);
      if (res?.ok) groundClaimed.add(s.id);
    }
  }
  return made.length;
}

function redrawHome(engine, here) {
  for (const v of views.filter((x) => x.home)) dropView(engine, v);
  drawnHome = here?.key || null;
  // #867: Icon stacks dropped in this room become placed Icons first (drawn with the rest below).
  if (here?.own && settleGroundIcons(engine, { draw: false })) here = homeShown(engine) || here;
  // Coming home online: the uses made while you were away (HomeIcons).
  if (here?.own && online(engine) && net.synced !== here.key) {
    net.synced = here.key;
    syncOwn(engine);
  }
  if (here?.own) here = iconRoomDemo(engine, here);
  if (here && engine.PIXI && engine.entityLayer) {
    for (const row of here.rows) spawnIcon(engine, row, { key: here.key, visit: here.own ? null : { owner: here.owner, name: here.name } });
  }
  publish(engine);
}

/** #1538 QA: the uneven gaps (px) between the Icons &iconroom=N sets down, as a room arranged by hand. */
const ICON_ROOM_GAPS = [0, 96, 214, 268, 402, 470, 611, 690, 812, 905, 1010];
let iconRoomDone = false;

/**
 * #1538 QA (a developer's machine only): &iconroom=N (2 to 11) sets N Icons of different Giants down in
 * the room you stand in at home, on its floor, unevenly, from the player's left, the first time your own room is
 * drawn. With &homedemo=decorate&nudgery=3 it is the room report #1538 asked to arrange.
 */
function iconRoomDemo(engine, here) {
  const n = Math.max(0, Math.min(ICON_ROOM_GAPS.length, Math.floor(Number(engine.param?.('iconroom')) || 0)));
  if (iconRoomDone || n < 2 || !qaHandlesAllowed() || here.rows.length >= n) return here;
  iconRoomDone = true;
  const p = engine.player;
  const feet = p?.y || engine.groundY;
  const left = (p?.x || 0) - 360;
  for (let i = 0; i < n; i++) {
    const giant = GIANT_ICON_IDS[i % GIANT_ICON_IDS.length];
    addItem(engine.inv, GIANT_ICON_DATA[giant].iconClass, 1);
    const rest = engine.query?.('homeRestSpot', left + ICON_ROOM_GAPS[i], feet, engine);
    if (!rest) continue;
    const res = placeIcon(state, engine.inv, giant, here.key, rest.x, rest.y, { me: meId(engine), on: rest.on ?? null });
    if (res.row?.on != null) setAt[res.row.id] = Date.now();
  }
  engine.save?.();
  return homeShown(engine) || here;
}

/** Pick up (canPickup: its owner, the verb or a drag onto the pack, #1074). */
function pickUpView(engine, v) {
  if (packPickupRefused(engine, GIANT_ICON_DATA[v.row.giant]?.iconClass)) return true;
  const res = pickUpIcon(state, engine.inv, v.key, v.row.id, { me: meId(engine) });
  if (res.ok) dropView(engine, v);
  if (res.ok && v.crest != null) {
    engine.query?.('homeCrestImbued', v.crest, false, engine);
    res.msg = CREST_TEXT.removed(giantDisplayName(v.row.giant));
  }
  say(engine, res.msg, res.ok);
  engine.save?.();
  return true;
}

/** A placed Icon's adoration ref: yours by id, or (a visit) the owner's row as it was shown, never changed here. */
function adoreRef(v) {
  return v.visit ? { row: { ...v.row }, owner: v.visit.owner, pol: true } : { placedId: v.row.id, pol: v.home };
}

/**
 * #697: a tithe, ruminate, revere or reflect on a shared Icon online: your own checks first (your
 * day's use, your level and currants, as the source checked the pc), then the site spends the
 * Icon's action (or adds its tithe) and says whether you were its last tither; then your reward.
 */
async function sharedVerb(engine, v, verbId) {
  const ctx = ctxFor(engine, true);
  const ref = adoreRef(v);
  if (verbId === 'tithe') {
    const check = titheCheck(state, v.visit ? ref : { placedId: v.row.id }, { ...ctx, currants: engine.pc.currants });
    if (!check.ok) return say(engine, check.msg, false);
    const res = await siteAct(engine, v, 'tithe');
    if (!res) return;
    if (!res.ok) return say(engine, res.text || '', false);
    engine.pc.currants = Math.max(0, (Number(engine.pc.currants) || 0) - check.cost);
    noteCurrants(engine.pc, -check.cost, 'giant', { l: 'Tithes to Icons' });
    engine.playSound?.('PAY_50_CURRANTS', { volume: 0.6 });
    engine.updateHud?.();
    say(engine, titheMessage(v.row.giant, check.cost, true));
    engine.save?.();
    return;
  }
  const check = adoreCheck(state, ref, verbId, ctx);
  if (!check.ok) return say(engine, check.msg, false);
  const res = await siteAct(engine, v, verbId);
  if (!res) return;
  if (!res.ok) return say(engine, res.code === 'tithe_due' ? adoreCheck(state, adoreRef(v), verbId, ctx).msg || res.text : res.text, false);
  const out = adoreShared(state, v.row.giant, verbId, ctx, res.tither === true);
  if (verbId === 'reflect') engine.query?.('daysWorkDid', 'icon', engine); // A Day's Work (days-work-feature)
  const actual = grant(engine, out.stat, out.amount);
  say(engine, out.msg, true, { [out.stat]: actual });
  engine.save?.();
}

/**
 * showBonus (items/include/icon.js 585-600): pc_overlay icon_giant_love,
 * 300 x 300 (the 233 x 233 stage fitted), delta_y -30, 3.25 s: Tiny Speck's
 * own art (tools/overlay-art, G272), the "giant love" letters arcing over a
 * golden heart in a sunburst, following the avatar.
 */
const GIANT_LOVE_OVERLAY = Object.freeze({ key: 'icon_giant_love', wh: 300, dy: -30 });

function giantLoveFx(engine) {
  const p = engine.player;
  if (!engine.PIXI || !p || !engine.fxLayer) return;
  for (const old of fx) old.stop();
  const h = playSheetOverlay(engine.PIXI, GIANT_LOVE_OVERLAY.key, {
    layer: engine.fxLayer,
    at: () => ({ x: p.x, y: (p.y || engine.groundY) + GIANT_LOVE_OVERLAY.dy }),
    wh: GIANT_LOVE_OVERLAY.wh,
    durationMs: GIANT_LOVE_MS,
    loop: false,
  });
  fx = [h];
  h.done.then(() => { fx = fx.filter((x) => x !== h); });
}

function bestowFor(engine, view, now) {
  const shrine = engine.shrineState;
  const giant = view.row.giant;
  const favorGiant = giant;
  const res = bestowCheck(state, view.row, {
    // #697: an Icon in a home keeps its last tither on itself.
    shared: view.home,
    me: meId(engine),
    now,
    level: level(engine),
    skills: engine.learnedSkills || [],
    upgrades: owned(engine),
    favor: shrine?.favor?.[favorGiant] || engine.pc?.giantFavor?.[favorGiant] || 0,
    favorMax: shrine ? emblemCostFor(shrine, favorGiant) : 1000,
    testing: engine.param?.('icontesting') === '1' || view.testing === true,
  });
  if (!res) return;
  if (res.kind === 'tithe') {
    engine.say?.(view.target, res.bubble, 4000);
    return;
  }
  engine.setData?.('iconRoll', `${res.roll}/${10 * res.chance}`);
  if (res.kind !== 'bestow') return;
  // The last tither's double is the Icon's to spend (icon.js 401-480: this.tither = null): solo at
  // once, online through the site, which says whether someone else tithed since.
  if (view.home && res.tither) {
    if (sharedAt(engine, view)) {
      siteAct(engine, view, 'bestow').then((r) => payBestow(engine, view, res, r?.ok ? res.amount : res.fallback));
      return;
    }
    delete view.row.tither;
  }
  payBestow(engine, view, res, res.amount);
}

function payBestow(engine, view, res, amount) {
  engine.playSound?.('ICON_GIANT_LOVE', { volume: 0.7 });
  giantLoveFx(engine);
  const actual = res.type === 'favor' ? grantFavor(engine, res.favorGiant, amount) : grant(engine, res.type, amount);
  say(engine, bestowMessage(view.row.giant, res.type, actual));
  engine.save?.();
}

/* --------------------------------------------------------------- QA */

function demoSetup(engine) {
  const demo = engine.param?.('icondemo');
  if (demoDone || !demo) return;
  demoDone = true;
  const pc = engine.pc;
  const lvl = Math.max(20, Number(engine.param('iconlevel')) || 20);
  pc.xp = Math.max(Number(pc.xp) || 0, XP_FOR_LEVEL[Math.min(XP_FOR_LEVEL.length, lvl) - 2] || 0);
  pc.level = lvl;
  pc.currants = Math.max(pc.currants || 0, 2000);
  forceMetabolic(pc, 'mood', Math.min(pc.mood || 0, 40));
  forceMetabolic(pc, 'energy', Math.min(pc.energy || 0, 60));
  const inv = engine.inv;
  const need = (id, n) => {
    if (countItem(inv, id) < n) addItem(inv, id, n - countItem(inv, id));
  };
  need('emblem_alph', ICONIZE_COUNT);
  if (engine.param('iconlover')) for (const g of GIANT_ICON_IDS) need(GIANT_ICON_DATA[g].emblemClass, ICONIZE_COUNT);
  if (countItem(inv, 'icon_mab') < 1) {
    addItem(inv, 'icon_mab', 1);
    syncPackIcons(state, inv);
    state.pack.mab[state.pack.mab.length - 1] = 3;
  }
  syncPackIcons(state, inv);
  engine.updateHud?.();
  if (engine.param('iconautoplay')) autoplayAt = Date.now() + 1500;
  publish(engine);
}

/** #697 QA (&iconautoplay=home, with &homedemo=home): place at home, ruminate on it there, keep it. */
const AUTOPLAY_HOME = [
  ['pack', 'emblem_alph', 'iconize'],
  ['pack', 'icon_alph', 'place'],
  ['placed', 'ruminate'],
];

const AUTOPLAY = [
  ['pack', 'emblem_alph', 'iconize'],
  ['pack', 'icon_alph', 'ruminate'],
  ['pack', 'icon_alph', 'revere'],
  ['pack', 'icon_alph', 'reflect'],
  ['pack', 'icon_mab', 'tithe'],
  ['pack', 'icon_mab', 'ruminate'],
  ['pack', 'icon_alph', 'place'],
  ['walk'],
  ['wait'],
  ['talk'],
  ['answer'],
  // G214: the walk-in that brought the offer bestowed nothing; walk out and in again for one.
  ['away'],
  ['walk'],
  ['wait'],
  ['pick'],
];

function autoplay(engine, now) {
  const step = (engine.param('iconautoplay') === 'home' ? AUTOPLAY_HOME : AUTOPLAY)[autoplayStep];
  if (!step) {
    engine.setData('iconAutoplay', 'done');
    engine.setData('iconSteps', autoplayLog.join('|'));
    autoplayAt = 0;
    return;
  }
  if (engine.param('iconautoplay') === 'place' && step[0] === 'walk') {
    autoplayStep = AUTOPLAY.length;
    return autoplay(engine, now);
  }
  autoplayStep += 1;
  autoplayAt = now + 900;
  if (step[0] === 'pack') {
    giantIconsFeature.runPackVerb(step[1], step[2], engine);
    autoplayLog.push(`${step[2]}:${last.slice(0, 28)}`);
    if (step[2] === 'iconize') {
      for (const v of Object.keys(EMBLEM_VERBS)) giantIconsFeature.runPackVerb('emblem_alph', v, engine);
    }
  } else if (step[0] === 'placed') {
    const v = views[views.length - 1];
    if (v) giantIconsFeature.runVerb(v.target, step[1], engine);
    autoplayLog.push(`${step[1]}:${v ? last.slice(0, 28) : 'none'}`);
  } else if (step[0] === 'walk') {
    const v = views[views.length - 1];
    if (v) {
      v.testing = true;
      engine.player.x = v.sprite.x - 20;
    }
    autoplayLog.push('walk');
  } else if (step[0] === 'away') {
    const v = views[views.length - 1];
    if (v) engine.player.x = v.sprite.x + 600;
    autoplayLog.push('away');
  } else if (step[0] === 'wait') {
    autoplayAt = now + 2500;
  } else if (step[0] === 'talk') {
    // The conversations feature offers on collision (its rules) and owns Talk to.
    const v = views[views.length - 1];
    const verb = v && (engine.targetVerbs?.(v.target) || []).find((r) => r.id === 'convo_talk');
    if (v && !verb && !autoplayTalkUntil) autoplayTalkUntil = now + 30_000;
    if (v && !verb && now < autoplayTalkUntil) {
      autoplayStep -= 1;
      autoplayAt = now + 500;
      return publish(engine);
    }
    if (verb) engine.beginVerb?.(v.target, verb);
    autoplayLog.push(verb ? 'talk' : 'talk:none');
    autoplayAt = now + 800;
  } else if (step[0] === 'answer') {
    if (engine.questDialogueOpen?.()) {
      if (typeof document !== 'undefined') document.getElementById('quest-dialogue-next')?.click();
      autoplayStep -= 1;
      autoplayAt = now + 500;
      return publish(engine);
    }
    const v = views[views.length - 1];
    const id = TELLERS[GIANT_ICON_DATA[v?.row.giant]?.iconClass]?.list[0];
    autoplayLog.push(`told:${id && hasCompleted(conversationRecord(), id) ? id : 'none'}`);
  } else if (step[0] === 'pick') {
    const v = views[views.length - 1];
    if (v && engine.param('iconautoplay') !== 'hold') giantIconsFeature.runVerb(v.target, 'pickup', engine);
    autoplayLog.push(`pick:${last.slice(0, 20)}`);
  }
  publish(engine);
}

/* ------------------------------------------------------------ feature */

export const giantIconsFeature = {
  id: ICONS_FEATURE_ID,

  init(engine) {
    for (const g of GIANT_ICON_IDS) {
      const def = GIANT_ICON_DATA[g];
      ensureItem(def.iconClass, {
        label: def.label,
        namePlural: def.namePlural,
        desc: def.desc,
        baseCost: 0,
        stackMax: 1,
        sellable: false,
        donatable: false,
        tags: ['no_rube', 'no_vendor', 'no_donate', 'icon', 'emblems_icons'],
      });
    }
    rollIconDay(state, dayKey());
    publish(engine);
  },

  onStreetEnter(street, engine) {
    rollIconDay(state, dayKey());
    syncPackIcons(state, engine.inv);
    demoSetup(engine);
    if (!engine.transientInstance?.()) {
      // #867: a street's dropped Icon stacks become placed Icons first (solo; drawn with the rest).
      if (!engine.homeContext?.().inHome) settleGroundIcons(engine, { draw: false });
      for (const row of state.placed[engine.streetTsid] || []) spawnIcon(engine, row);
    }
    publish(engine);
  },

  onStreetClear() {
    views = [];
    emptyCrests = [];
    crestVisit = null;
    drawnHome = null;
    // Each way into a home room reads its Icons' count again (syncOwn).
    if (net) net.synced = '';
    for (const f of fx) f.stop();
    fx = [];
  },

  onNewDay() {
    rollIconDay(state, dayKey());
  },

  onTick(dtMs, now, engine) {
    // #697: a home scene runs no street hooks (game.js renderHomeScene), so the room's Icons are
    // drawn when the room changes, as the Garden Gnome's are.
    if (engine.started !== false && now - homePollAt >= 250) {
      homePollAt = now;
      const here = homeShown(engine);
      if (here) demoSetup(engine);
      // #1074: on a visit, the owner moving an Icon (a home refresh brings the new list) draws it again.
      const seen = here && !here.own ? visitRowsPrint(here.rows) : '';
      if ((here?.key || null) !== drawnHome || seen !== drawnVisitPrint) {
        drawnVisitPrint = seen;
        redrawHome(engine, here);
      }
    }
    // #867: Icon stacks that reach the ground here later (a shared one claimed into the save) turn too.
    if (engine.started !== false && now - groundPollAt >= 1000) {
      groundPollAt = now;
      settleGroundIcons(engine);
    }
    freeLostIcons(engine, now);
    // An Icon came into the pack or left it: which empty crests take one now.
    if (drawnHome && crestPack !== crestPackPrint(engine)) syncCrests(engine);
    if (autoplayAt && now >= autoplayAt) autoplay(engine, now);
    const p = engine.player;
    for (const v of views) {
      // Glitch's placed Icons sit grounded by default (items/include/icon.js); players may toggle
      // Float per placed Icon (Austin 2026-12-18). Lifting by pivot.y keeps entityOrder (#1291) stable.
      v.sprite.y = v.baseY;
      if (v.row?.float === true) {
        v.t = (Number(v.t) || 0) + dtMs / 1000;
        const lift = 3 + Math.sin(v.t * 1.6) * 3;
        if (v.sprite.pivot) v.sprite.pivot.y = lift / (v.sprite.scale?.y || 1);
        v.sprite._worldHitBelow = -lift;
      } else {
        if (v.sprite.pivot) v.sprite.pivot.y = 0;
        v.sprite._worldHitBelow = 0;
      }
      if (!p) continue;
      // include/icon.js onPlayerCollision 565-575: a conversation offer comes
      // first and returns, so that collision bestows nothing (G214). The
      // conversations feature keeps its own hit box and enter edge.
      if (engine.query?.('tellerCollision', v.target, engine) === true) {
        v.offered = true;
        offerCollisions += 1;
        engine.setData?.('iconOfferCollisions', String(offerCollisions));
      }
      const inside = Math.abs(p.x - v.sprite.x) <= COLLIDE_W && Math.abs((p.y || 0) - v.baseY) <= (v.crest != null ? CREST_REACH_H : COLLIDE_H);
      // Leaving ends the collision; the next walk-in may bestow again.
      if (!inside) v.offered = false;
      if (!inside || v.offered || engine.busy?.()) continue;
      bestowFor(engine, v, now);
    }
  },

  packVerbs(classTsid, engine) {
    rollIconDay(state, dayKey());
    const emblem = giantForEmblem(classTsid);
    if (emblem) return emblemPackVerbs(emblem, engine);
    const icon = giantForIcon(classTsid);
    if (icon) return iconPackVerbs(icon, engine);
    return [];
  },

  runPackVerb(classTsid, verbId, engine) {
    rollIconDay(state, dayKey());
    const emblem = giantForEmblem(classTsid);
    if (emblem && (verbId === 'iconize' || EMBLEM_VERBS[verbId])) return runEmblemVerb(emblem, verbId, engine);
    const icon = giantForIcon(classTsid);
    if (!icon) return false;
    syncPackIcons(state, engine.inv);
    if (verbId === 'place') return confirmPlace(icon, engine);
    return runIconVerb(icon, verbId, engine);
  },

  /** days-work-feature: an Icon of yours stands in your own home, where Reflect works on it (null: none). */
  ownIconAtHome: () => Object.entries(state.placed).some(([key, rows]) => isHomePlaceKey(key) && rows.length > 0) || null,

  /**
   * #867 (icon.js canDrop 14-16 {ok: 0}): no Icon goes down by Drop, a drag to the floor or Decoration
   * Mode (game.js packDropBlockReason refuses all three); Place is the only way, so a placed Icon keeps
   * its verbs and, in a home, its owner-only pickup (canPickup 1-12).
   */
  packDropBlockReason(classTsid) {
    return giantForIcon(classTsid) ? PLACE_TEXT.useInstead : null;
  },

  verbsFor(target, engine) {
    if (target?.classId === 'giant_crest') {
      const name = giantDisplayName(target.state.giant);
      const style = homesFeature.pieceStyleVerb?.(target.state.uid, engine);
      return [{ id: 'crest_imbue', label: CREST_TEXT.imbue, enabled: true, tooltip: CREST_TEXT.imbueTip(name), durationMs: 0 }, ...(style ? [style] : [])];
    }
    const v = viewFor(target);
    if (!v) return [];
    const ctx = ctxFor(engine, v.home);
    const cost = titheCost(ctx.level, ctx.upgrades);
    // Talk to (verbs.talk_to, icon_alph.js 269-308) is added by the conversations feature while one is offered.
    const rows = [];
    // icon_tithe_conditions (240-262): anyone may tithe, a visitor too (#697: the Icon's count is shared).
    if (!v.visit || sharedAt(engine, v)) {
      const tithe = titheCheck(state, v.visit ? adoreRef(v) : { placedId: v.row.id }, { ...ctx, currants: engine.pc.currants });
      rows.push({ id: 'tithe', label: `Tithe ${priceText(cost)}`, enabled: tithe.ok, reason: tithe.msg || '', tooltip: `Insert ${cost} currants to support the Icon`, durationMs: 0 });
    }
    // In a POL (a home) ruminate / revere / reflect show on a placed Icon (icon.js 52, 118, 183); elsewhere state null.
    if (v.home) {
      for (const [verb, def] of Object.entries(ICON_VERBS)) {
        const check = adoreCheck(state, adoreRef(v), verb, ctx);
        if (check.hidden) continue;
        rows.push({ id: verb, label: def.label, enabled: check.ok, reason: check.msg || '', tooltip: `${def.label}: ${def.stat === 'xp' ? 'iMG' : def.stat} from the Icon`, durationMs: 0 });
      }
    }
    // Optional Float / Settle toggle for the owner (Austin 2026-12-18; grounded by default like Glitch).
    if (!v.visit && v.crest == null) {
      const floating = v.row?.float === true;
      rows.push({
        id: 'toggle_float',
        label: floating ? 'Settle' : 'Float',
        enabled: true,
        tooltip: floating ? 'Set this Icon back down on the ground' : 'Let this Icon float gently in place',
        durationMs: 0,
      });
    }
    // canPickup (icon.js 1-12): in a POL only its owner picks it up.
    const crest = v.crest != null;
    if (!v.visit) rows.push(packPickupVerb(engine, GIANT_ICON_DATA[v.row.giant]?.iconClass, { id: 'pickup', label: 'Pick up', enabled: true, tooltip: 'Put it in your pack', durationMs: 0, ...(crest ? { label: CREST_TEXT.remove, tooltip: CREST_TEXT.removeTip } : {}) }));
    return rows;
  },

  runVerb(target, verbId, engine) {
    if (target?.classId === 'giant_crest') return verbId === 'crest_imbue' ? putInCrest(engine, target.state.uid) : Boolean(homesFeature.openPieceStyle?.(target.state.uid, engine));
    const v = viewFor(target);
    if (!v) return false;
    if (verbId === 'pickup') {
      if (v.visit) return false;
      return pickUpView(engine, v);
    }
    if (verbId === 'toggle_float') {
      if (v.visit) return false;
      const next = v.row.float !== true;
      if (next) v.row.float = true;
      else delete v.row.float;
      if (!next) {
        if (v.sprite?.pivot) v.sprite.pivot.y = 0;
        if (v.sprite) v.sprite._worldHitBelow = 0;
      }
      const label = GIANT_ICON_DATA[v.row.giant]?.label || 'Icon';
      say(engine, next ? `Your ${label} floats gently in place.` : `Your ${label} settles to the ground.`);
      engine.save?.();
      publish(engine);
      return true;
    }
    if ((verbId === 'tithe' || (ICON_VERBS[verbId] && v.home)) && sharedAt(engine, v)) {
      sharedVerb(engine, v, verbId);
      return true;
    }
    if (verbId === 'tithe') {
      if (v.visit) return false;
      runIconVerb(v.row.giant, 'tithe', engine, { placedId: v.row.id });
      target.subtitle = subtitleFor(v.row, v.visit);
      return true;
    }
    if (ICON_VERBS[verbId] && v.home && !v.visit) {
      runIconVerb(v.row.giant, verbId, engine, adoreRef(v));
      target.subtitle = subtitleFor(v.row, v.visit);
      return true;
    }
    return false;
  },

  /**
   * #697: homes-feature's shiftShownRoom says a home room's contents moved by dx (the home street
   * grew to the left, or the back yard did): your Icons there move with the house, as a Garden
   * Gnome does. homes-feature saves after asking. Null so every feature hears it.
   */
  /**
   * #1074 (homes-feature placedThings): your own Icons in the room on show, for Decoration Mode and a
   * press-and-drag to move (Glitch: a placed Icon was a pickupable stack, HandOfDecorator.as 551, 1259).
   * homes-feature changes only the row's x, y and `on`; the Icon stays this feature's row (#867).
   */
  homePlacedThings(engine) {
    if (!drawnHome || !isHomePlaceKey(drawnHome) || drawnHome !== homeShown(engine)?.key) return null;
    return views.filter((v) => !v.visit && v.crest == null && v.key === drawnHome && v.sprite && !v.sprite.destroyed).map((v) => {
      const def = GIANT_ICON_DATA[v.row.giant];
      return {
        featureId: ICONS_FEATURE_ID,
        id: v.row.id,
        label: def.label,
        classTsid: def.iconClass,
        row: v.row,
        target: v.target,
        box: () => {
          const w = v.sprite.width > 20 ? v.sprite.width : v.sprite._worldHitW || 90;
          const h = v.sprite.height > 20 ? v.sprite.height : v.sprite._worldHitH || 110;
          return { x: v.row.x - w / 2, y: v.row.y - h, w, h };
        },
        canFlip: true,
        moved: (eng) => {
          faceIcon(v.sprite, v.row);
          v.sprite.x = v.row.x;
          v.baseY = v.row.y + 2;
          v.sprite.y = v.baseY;
          // #1588: set on a piece (or another one) now: it goes in front of what is there; riding its piece keeps its turn.
          if (v.row.on == null) delete setAt[v.row.id];
          else if (v.hungOn !== v.row.on) setAt[v.row.id] = Date.now();
          v.hungOn = v.row.on ?? null;
          eng?.query?.('homeHangOnPiece', v.sprite, v.hungOn, setAt[v.row.id] || 0, eng);
          last = `moved ${v.row.id} to ${v.row.x},${v.row.y}${v.row.on != null ? ` on ${v.row.on}` : ''}`;
          eng?.save?.();
          if (eng) publish(eng);
        },
        pickUp: (eng) => pickUpView(eng, v),
      };
    });
  },

  homeRoomShifted(room, dx, engine) {
    const moved = shiftHomeIcons(state, room, dx);
    for (const v of views) if (!v.visit && moved.includes(v.row) && v.sprite && !v.sprite.destroyed) v.sprite.x = v.row.x;
    if (moved.length && engine) publish(engine);
    return null;
  },

  /** homes-feature drew the room's furniture again (moved, restyled, put away, or Decorate opened or closed). */
  homeFurnitureDrawn(engine) {
    syncCrests(engine);
    return null;
  },

  /**
   * neighbours-mp-feature drew a room of the home you visit (the query every feature hears: snap-frame-feature
   * snapFrameVisit): its furniture, so the Icons in its crests can be used.
   */
  snapFrameVisit(info, engine) {
    const pieces = info?.spots?.pieces;
    crestVisit = Array.isArray(pieces) && engine ? { tsid: engine.streetTsid, pieces } : null;
    if (crestVisit) syncCrests(engine);
    return null;
  },

  /** #1881: the row a Giant's Wall Crest's own menu gains in your home (homes-feature openPieceMenu), or null. */
  crestMenuRows(item, engine) {
    const giant = crestGiant(item);
    if (!giant || item.imbued === true || !homePlace(engine)) return null;
    const name = giantDisplayName(giant);
    const have = countItem(engine.inv, GIANT_ICON_DATA[giant].iconClass) > 0;
    return [{ id: 'crest_imbue', label: CREST_TEXT.imbue, tip: CREST_TEXT.imbueTip(name), disabled: !have, reason: have ? '' : CREST_TEXT.need(name) }];
  },
  crestMenuPick: (item, id, engine) => (id === 'crest_imbue' ? putInCrest(engine, item.id) : null),

  /** version 2: the conversations told live in the shared record (G202), not here. */
  save() {
    // #1588: `setAt` kept only for Icons still on a piece.
    const on = new Set(Object.values(state.placed).flat().filter((r) => r.on != null).map((r) => r.id));
    const kept = Object.fromEntries(Object.entries(setAt).filter(([id]) => on.has(id)));
    return { version: 2, ...state, ...(Object.keys(kept).length ? { setAt: kept } : {}) };
  },

  /**
   * A version 1 save's `talked` list is handed to the shared record once
   * (in either restore order, js/conversations.js adoptLegacyTalks), told
   * long enough ago that no offer waits on it.
   */
  restore(slice) {
    state = createIconState(slice || {});
    setAt = {};
    for (const [id, ms] of Object.entries(slice?.setAt || {})) if (Number.isFinite(ms) && ms > 0) setAt[String(id)] = Math.floor(ms);
    const told = legacyIconTalks(slice);
    if (told.length) adoptLegacyTalks(toldRecord(told, Date.now() - CONVERSATION_RULES.offerTimeoutMs - 60_000));
  },

  /** QA / tests. */
  _state() {
    return state;
  },
  _reset() {
    state = createIconState();
    setAt = {};
    groundClaimed = new Set();
    groundPollAt = 0;
    last = '';
    views = [];
    fx = [];
    demoDone = false;
    autoplayAt = 0;
    autoplayStep = 0;
    autoplayLog = [];
    autoplayTalkUntil = 0;
    offerCollisions = 0;
    drawnHome = null;
    drawnVisitPrint = '';
    homePollAt = 0;
    emptyCrests = [];
    crestPack = '';
    crestGoneAt = 0;
    crestVisit = null;
    net = null;
  },
  /** Tests: the realtime client and the site account the online path uses. */
  _setNet(engine, client, account) {
    return wireNet(engine, client, account);
  },
};
