/**
 * Party Spaces feature: Party Packs from the Toy Vendor open a timed private
 * party space (rules and source notes in js/party-spaces.js).
 *
 * - Pack Activate (first use shows the PARTY SPACE ASSEMBLY INSTRUCTIONS)
 *   consumes the pack, starts the party clock and opens a single-use
 *   teleporter 100 px to your right (1 s, then the 0.5 s appear, then the
 *   portal for 2 minutes). Walk into it, or click it, to enter.
 * - Inside: the template's imported street with its physics block, its
 *   archived goods on respawning spawners, tools, rocks and quoins, the Party
 *   ATM (extend the clock), party music and a few
 *   friends dancing (remake ambience: parties were multiplayer).
 * - signpost_1 is the instance exit: it points back to the street you came
 *   from and lands on the saved spot. Map travel is frozen inside; a reload
 *   resumes inside while the party lives, else on the saved street.
 * - The space warns at 5 minutes left and sends you home when it expires.
 *   Missed the teleporter? The Map's Party card makes a new one for the
 *   teleport cost (or 40% of max energy), like the source party chat prompt.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&partydemo=<theme>
 * (moon|mazzala|rainbow|pitchen|nylon|val_holla|aquarius|glitchmas) enters
 * the space directly; add &partyautoplay=1 for the full loop from the pack
 * (activate, portal, pick up, ATM extend, guest, booster, Leave party) or
 * =hold to stop inside after the activities, =instructions to stop on the
 * first-use instructions, =portal to stop beside the open teleporter, =atm
 * to stop on the Party ATM's offer. &partytaster=1 uses the taster
 * pack; &partyexpire=<seconds> shortens the clock after entry; &partydelay=<ms>
 * starts the demo that long after the game (from a quest room, race or puzzle
 * another demo opened: G904).
 * Canvas data: partyStatus, partyTemplate, partyRemaining, partyInside,
 * partyReturn, partyStacks, partyAtm, partyGuests, partyPhysics, partyBoost,
 * partyMusic, partyLast, partyDemo, partyTeleporter,
 * partyMp (multiplayer: the space's hub street, creator id and members' ids).
 *
 * Multiplayer (G334; engine.mode and engine.query('realtimeClient')): the
 * realtime server owns the space (groddle-afternoon-server party_spaces.go,
 * pure side js/party-spaces-mp.js). Activate asks the server, which spends
 * the pack from the site's ledger and opens one space for your party (a
 * party is needed, as in the source); the pack leaves the pack when the
 * server says so. You get the free teleporter; the other members get the
 * source's offer of one for the teleport energy (the Map's Party card
 * offers it again). Everyone in the space shares its hub street
 * (realtimeStreet: PARTY_<id>), so they see each other and its quoins are
 * the party's (sharedQuoinStreet, quoins.go); nobody outside the party can
 * join it. The clock, the warning and the end are the server's; the ATM's
 * currants are spent from the payer's ledger. The creator's player menu has
 * Kick out <name> for someone in the space (main.js party_space_kick); the
 * kicked player is sent home and out of the party. No stand-in dancers: the
 * party is the real players. QA: the multiplayer page strips query params,
 * so &partyexpire is solo only; on a GRODDLE_PARTY_DEV server a member's
 * socket can send party_space_dev {expire_in} to bring the shared end near.
 * Solo is untouched.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { itemName } from '../item-names.js?v=02574403';
import { priceText } from '../price.js?v=35cd2331';
import { addItem, countItem, ensureItem, removeItem, ITEM_CATALOG, itemIcon } from '../inventory.js?v=f2b875a0';
import { teleportEnergyCost } from '../teleportation.js?v=4f24ffa9';
import {
  PARTY_GUESTS,
  PARTY_PACKS,
  PARTY_SPACES,
  PARTY_TELEPORTER_APPEAR_MS,
  PARTY_TELEPORTER_PORTAL_MS,
  PARTY_TEXT,
  createPartyTeleporter,
  extendParty,
  formatPartyClock,
  PARTY_ATM_SIGN,
  partySignClock,
  PARTY_LEFT_TEXT,
  partySpaceLeftLine,
  isPartyPack,
  normalizePartyRecord,
  partyAlive,
  partyArrival,
  partyEcologyEntry,
  partyExitSignpost,
  partyExtendOptions,
  partyGuestLine,
  partyPackInfo,
  partyPhysics,
  partyRejoinEnergyCost,
  partyRemainingMs,
  partySpaceForStreet,
  partyStackGroups,
  partyWarningDue,
  stackAvailable,
  startParty,
  teleporterPhase,
} from '../party-spaces.js?v=d3bbc51d';
import { frameTexture, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import { readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { STREET_INDEX } from '../street-loader.js?v=cb1145ad';
import { isNeighbourSceneTsid } from '../neighbours.js?v=78497bbd';
import { energyMax as tankEnergyMax, loseEnergy } from '../metabolics.js?v=48f784bf';
import { MP_PARTY_TEXT, MP_SPACE_STREET_RE, kickVerb, mpActivationBlock, normalizeSpace, partyFromSpace } from '../party-spaces-mp.js?v=81f808c6';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { dressDialogCard } from '../ui/dialog-card.js?v=88d134b3';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { ENTER_CHOICE, ENTER_PRIMARY, armEnterCard, resetEnterHighlight, setEnterCancel } from '../ui/enter-primary.js?v=79f0c30f';

export const PARTY_FEATURE_ID = 'party-spaces';
const HOLD = 'party';
const ART = 'assets/sprites/parties/';
const PORTAL_COLS = 5;
const PORTAL_ROWS = 3;
const PORTAL_W = 143;
const PORTAL_H = 303;
const PORTAL_SCALE = 0.62;
const GUEST_SCALE = 1.35 * 0.4;
const DATA_MS = 250;
/**
 * The fresh start (Hechey Track, the street index default: Austin 2026-11-19), at its own arrival
 * spot: no x/y, so the street places you as a new arrival would be.
 */
const DEFAULT_STREET = Object.freeze({ tsid: 'GLI2V0UN7RD1T2J', x: null, y: null });
/**
 * Where a party's guest goes back to: the live party's way back, else the one an ended party left
 * on the record (normalizePartyRecord wayBack: it ran out while you were away), else DEFAULT_STREET.
 */
const wayBack = (p = party()) => p?.returnTo || record.wayBack || DEFAULT_STREET;
const DEMO_SLUGS = Object.freeze({
  moon: 'toxic_moon',
  mazzala: 'mazzala_gala',
  rainbow: 'double_rainbow',
  pitchen: 'pitchen_lilliputt',
  nylon: 'nylon_phool',
  val_holla: 'val_holla',
  aquarius: 'aquarius',
  glitchmas: 'winter_wingding',
});

let record = normalizePartyRecord({});
let engineRef = null;
let allowEnter = false;
let simMs = 0;
let lastData = 0;
let last = '';
let portalFrames = null;
let disappearFrames = null;

// Live world (rebuilt on every street entry)
let stacks = []; // { group, target, sprite, badge, takenAt: [] }
let atm = null; // { target, sprite, screen }
let guests = []; // { target, sprite, label, baseY, t, nextLine }
let booster = null; // { x, y, w, h, cooldownUntil }: the Event Box, invisible as in the source
let boostUntil = 0;
let teleporter = null; // { target, sprite, phase, gone }
let hud = null;
let modal = null;
let demo = null; // { stage, at, mode }
// Multiplayer (G334): { client, inParty, pending, unsub }
let mp = null;
let kickGuard = false;

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const party = () => record.party;
const space = () => (party() ? PARTY_SPACES[party().template] : null);
const onPartyStreet = (engine) => Boolean(partySpaceForStreet(engine.streetTsid));
const label = (classTsid) => itemName(classTsid);

const isMp = (engine) => engine?.mode === 'multiplayer';

/** Multiplayer: in a party now (this feature's view of the roster, else party-feature's). */
function mpInParty() {
  return Boolean(mp?.inParty || globalThis.groddleParty?.party);
}

/** Multiplayer: standing on the template street of this player's live server space. */
function mpOnSpace(engine) {
  const p = party();
  return Boolean(isMp(engine) && p?.mp && partyAlive(p) && space()?.streetTsid === engine.streetTsid);
}

function insideLiveParty(engine) {
  const p = party();
  return Boolean(p && partyAlive(p) && p.inside && space()?.streetTsid === engine.streetTsid);
}

function ensurePackItems() {
  for (const pack of Object.values(PARTY_PACKS)) {
    const extra = partyPackInfo(pack.classTsid).join(' ');
    ensureItem(pack.classTsid, {
      label: pack.label,
      desc: `${pack.desc} ${extra}`.trim(),
      baseCost: pack.baseCost,
      stackMax: 1,
      icon: itemIcon(pack.classTsid),
    });
  }
}

function sheetFrames(PIXI, url) {
  const base = sourceFromUrl(url);
  const frames = [];
  for (let r = 0; r < PORTAL_ROWS; r += 1) {
    for (let c = 0; c < PORTAL_COLS; c += 1) {
      frames.push(frameTexture(base, new PIXI.Rectangle(c * PORTAL_W, r * PORTAL_H, PORTAL_W, PORTAL_H)));
    }
  }
  return frames;
}

function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, String(v));
  }
  if (html) node.innerHTML = html;
  return node;
}

function energyMax(engine) {
  return tankEnergyMax(engine.pc);
}

function rejoinCost(engine) {
  return partyRejoinEnergyCost(teleportEnergyCost(engine.learnedSkills || [], energyMax(engine)), energyMax(engine));
}

function note(engine, text) {
  last = text;
  engine.setData('partyLast', text);
}

/* ------------------------------------------------------------------ */
/* Chrome: HUD pill, ATM / instructions modal, Map card                */
/* ------------------------------------------------------------------ */

const STYLE = `
.party-hud { position: absolute; z-index: var(--z-hud); top: 52px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-2) var(--sp-3) var(--sp-2) var(--sp-4); border-radius: var(--radius-pill);
  color: var(--c-brown-28); background: color-mix(in srgb, var(--c-cream-97) 95%, transparent); box-shadow: 0 4px 16px color-mix(in srgb, var(--c-black) 35%, transparent), inset 0 0 0 2px var(--c-gold-85);
  font-weight: 800; font-size: var(--fs-base); white-space: nowrap; max-width: calc(100% - 32px); }
.party-hud[hidden] { display: none; }
.party-hud img { width: 34px; height: auto; }
.party-hud b { overflow: hidden; text-overflow: ellipsis; }
.party-hud [data-party-clock] { font-variant-numeric: tabular-nums; padding: 1px var(--sp-4); border-radius: var(--radius-pill); background: var(--c-brown-28); color: var(--c-gold-92); }
.party-hud [data-party-clock].is-late { background: var(--c-red-52b); color: var(--text-inverse); }
.party-hud button { border: 0; border-radius: var(--radius-pill); padding: var(--sp-2) var(--sp-5); font: inherit; font-size: var(--fs-sm); cursor: pointer;
  color: var(--text-inverse); background: var(--c-violet-54); }
.party-modal-list { text-align: left; margin: 0 0 var(--sp-4); padding-left: 1.3em; }
.party-modal-list li { margin: 0 0 var(--sp-3); }
.party-modal-small { text-align: left; font-size: var(--fs-l); line-height: var(--lh-snug); }
#party-modal .quest-dialogue-copy { white-space: normal; }
#party-modal .quest-dialogue-copy p { margin: 0 0 var(--sp-3); }
#party-modal .quest-dialogue-copy .party-modal-last { margin: 0; font-weight: var(--fw-bold); }
[data-ui="classic"] #party-modal .party-modal-scroll { max-height: min(150px, 20vh); margin: 0 0 var(--sp-3); padding-right: var(--sp-2); overflow-y: auto; }
.party-map-card { display: flex; align-items: center; gap: var(--sp-5); margin: 0 0 var(--sp-5); padding: var(--sp-4) var(--sp-5); border-radius: var(--radius-xl);
  background: linear-gradient(120deg, var(--c-cream-97), var(--c-mauve-94)); box-shadow: inset 0 0 0 2px var(--c-gold-86b); color: var(--c-brown-28); }
.party-map-card img { width: 44px; height: auto; }
.party-map-card div { flex: 1; min-width: 0; display: grid; gap: var(--sp-1); }
.party-map-card span { font-size: var(--fs-md); color: var(--c-umber-48); }
.party-map-card button { border: 0; border-radius: var(--radius-pill); padding: var(--sp-3) var(--sp-6); font-weight: 800; cursor: pointer; color: var(--text-inverse); background: var(--c-violet-54); }
.party-map-card button:is(:disabled, [aria-disabled="true"]) { opacity: .5; cursor: default; }
@media (max-width: 520px) { .party-hud { top: 48px; font-size: var(--fs-sm); } .party-hud img { width: 26px; } }
`;

function buildChrome(engine) {
  if (hud || typeof document === 'undefined') return;
  if (!document.getElementById('party-feature-style')) {
    const style = el('style', { id: 'party-feature-style' });
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  const host = document.getElementById('hog-haul-hud')?.parentElement || document.body;
  const bar = el('section', { id: 'party-hud', class: 'party-hud', hidden: true, 'aria-live': 'polite' }, `
    <img alt="" data-party-icon />
    <b data-party-name></b>
    <span data-party-clock title="${PARTY_LEFT_TEXT.tip}"></span>
    <button type="button" data-party-leave>Leave Party Space</button>`);
  host.appendChild(bar);
  bar.querySelector('[data-party-leave]').addEventListener('click', () => {
    // #1963: the party goes on without you, and Party chat takes you back while it lasts.
    const on = partyAlive(party());
    leaveParty(engine);
    if (on) engine.toast?.(PARTY_TEXT.rejoinFrom, 4200);
  });
  hud = { bar };
}

function renderHud(engine) {
  if (!hud) return;
  const p = party();
  const show = insideLiveParty(engine);
  hud.bar.hidden = !show;
  if (!show) return;
  const s = space();
  hud.bar.querySelector('[data-party-icon]').src = itemIcon(p.packClass || `party_pack_${DEMO_SLUGS[p.template]}`);
  hud.bar.querySelector('[data-party-name]').textContent = s.label;
  const left = partyRemainingMs(p);
  const clock = hud.bar.querySelector('[data-party-clock]');
  // G806: the clock says what it counts ("59:55 left").
  clock.textContent = PARTY_LEFT_TEXT.left(left);
  clock.classList.toggle('is-late', left <= 5 * 60 * 1000);
}

function ensureModal() {
  if (modal?.el?.isConnected) return modal;
  const host = document.getElementById('quest-dialogue')?.parentNode || document.body;
  const node = el('div', { id: 'party-modal', class: 'quest-dialogue glitch-modal', hidden: true, role: 'dialog', 'aria-modal': 'true', 'data-look': 'plain' }, `
    <div class="quest-dialogue-shade"></div>
    <div class="quest-dialogue-card">
      <p class="mr-kicker"></p>
      <h2></h2>
      <div class="quest-dialogue-copy">
        <div data-party-modal-body></div>
        <p data-party-modal-copy class="party-modal-last"></p>
      </div>
      <div data-party-modal-buttons class="quest-dialogue-actions"></div>
    </div>`);
  host.appendChild(node);
  modal = { el: node, open: false, kind: '', cancel: null };
  // #1040: Escape and a click on the shade make the choice marked `cancel` (ChoicesDialog cancel_value).
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !modal?.cancel) return;
    event.preventDefault();
    event.stopPropagation();
    modal.cancel.run();
  });
  node.addEventListener('click', (event) => {
    if (modal?.cancel && event.target?.classList?.contains('quest-dialogue-shade')) modal.cancel.run();
  });
  return modal;
}

/** One party card: `title` its headline, `kicker` the line over it, `art` the picture on its top edge (js/ui/dialog-card.js). */
function showModal(engine, { kind, art, title, kicker = '', body = '', copy = '', buttons = [] }) {
  const m = ensureModal();
  m.kind = kind;
  m.el.querySelector('.mr-kicker').textContent = kicker;
  m.el.querySelector('h2').textContent = title;
  m.el.querySelector('[data-party-modal-body]').innerHTML = body;
  const last = m.el.querySelector('[data-party-modal-copy]');
  last.textContent = copy;
  last.hidden = !copy;
  dressDialogCard(m.el, { title, kicker, text: null, card: { art } });
  const box = m.el.querySelector('[data-party-modal-buttons]');
  box.innerHTML = '';
  m.cancel = buttons.find((b) => b.cancel && !b.disabled) || null;
  let wayOut = null;
  for (const b of buttons) {
    const btn = el('button', { type: 'button', class: b.cancel ? 'quest-dialogue-cancel' : buttons.length > 2 ? 'party-option' : 'btn-glitch-primary', 'data-party-choice': b.id });
    btn.textContent = b.label;
    if (b.disabled) btn.disabled = true;
    btn.addEventListener('click', () => b.run());
    box.appendChild(btn);
    if (b === m.cancel) wayOut = btn;
  }
  // callfixes: Escape clicks the choice marked cancel (js/ui/enter-primary.js ENTER_CANCEL), as a click does.
  setEnterCancel(m.el, wayOut);
  // More than two: each a row of the same kind, and the way out under them.
  if (buttons.length > 2) box.setAttribute('data-out-below', 'list');
  else box.removeAttribute?.('data-out-below');
  // DIALOGENTER (js/ui/enter-primary.js): Enter presses the ringed choice; the arrows and Tab move the ring. An
  // invite starts on Go; a card that spends (a party pack, the ATM's minutes) starts on its way out, as the
  // quest card's yes/no prompts do (questCardEnter).
  const shown = [...(box.querySelectorAll?.('button:not([disabled])') || [])];
  const first = kind === 'invite' || !m.cancel ? shown.find((x) => !x.classList.contains('quest-dialogue-cancel')) || shown[0] : shown.find((x) => x.classList.contains('quest-dialogue-cancel'));
  for (const x of shown) x.setAttribute(x === first ? ENTER_PRIMARY : ENTER_CHOICE, '');
  if (m.el.hidden) armEnterCard(m.el);
  m.el.hidden = false;
  resetEnterHighlight(m.el);
  m.open = true;
  engine.setData('partyModal', kind);
}

function closeModal(engine) {
  if (!modal) return;
  modal.el.hidden = true;
  modal.open = false;
  modal.kind = '';
  modal.cancel = null;
  engine?.setData('partyModal', 'closed');
}

/** The way into your party's space from outside it: { label, line, off (why not, or '') }, or null inside or with none. */
function wayIn(engine) {
  const p = party();
  if (!p || !space() || !partyAlive(p) || insideLiveParty(engine)) return null;
  const open = Boolean(p.teleporter && teleporterPhase(p.teleporter) !== 'gone');
  return {
    open,
    label: open ? 'Teleporter open' : 'Join Party Space',
    line: open ? 'your teleporter is open' : `a teleporter costs ${rejoinCost(engine)} energy`,
    off: open ? 'Your party teleporter is open: step into it.' : teleporterSpot(engine) ? '' : "You can't make a party teleporter from here.",
  };
}

function buildMapCard(engine) {
  const p = party();
  if (!p || !partyAlive(p) || insideLiveParty(engine)) return null;
  buildChrome(engine);
  const s = space();
  const card = el('section', { class: 'party-map-card', 'data-party-card': '1' });
  const icon = el('img', { alt: '', src: itemIcon(p.packClass || `party_pack_${DEMO_SLUGS[p.template]}`) });
  const text = el('div');
  const title = el('strong');
  title.textContent = `Party Space: ${s.label}`;
  const sub = el('span');
  const tpUp = p.teleporter && teleporterPhase(p.teleporter) !== 'gone';
  const cost = rejoinCost(engine);
  sub.textContent = `${formatPartyClock(partyRemainingMs(p))} left · ${tpUp ? 'your teleporter is open' : `a teleporter costs ${cost} energy`}`;
  text.append(title, sub);
  const go = el('button', { type: 'button' });
  go.textContent = tpUp ? 'Open' : 'Join party';
  const blocked = !teleporterSpot(engine);
  // #904 (R60): a tap on Join party where no teleporter can stand says why (a hover tooltip before).
  if (blocked && !tpUp) markOff(go, "You can't make a party teleporter from here.");
  else go.disabled = Boolean(tpUp || blocked);
  go.addEventListener('click', () => {
    engine.closeMap();
    rejoin(engine);
  });
  card.append(icon, text, go);
  return card;
}

/* ------------------------------------------------------------------ */
/* Activation and the teleporter                                      */
/* ------------------------------------------------------------------ */

/**
 * G901: where a party teleporter may open. Glitch made it wherever the player stood, with no check
 * (inc_party.js party_space_prompt_callback 479-504 then party_create_teleporter 509-520:
 * this.location.createAndReturnItem), your house or another player's included, and the way back from
 * the space was remembered from there (inc_instances.js instances_enter 81-86: your own house itself,
 * the street outside someone else's). 'home' is your own home (back to the same room), 'visit' a home
 * you are visiting (back where its way out leads, as its Go back does), 'world' a street.
 * G904 (Austin 2026-11-16: follow Glitch): an instance whose owner answers partyTrip 'plan' opens it
 * too. 'hold' (a quest room, a puzzle level or scene with a run): the party space is another
 * instance, so the place is kept and the way back returns you to the spot you left
 * (groups/instance.js player_exited_location 343-363, inc_instances.js instances_left 135-180).
 * 'forfeit' (a race or game): the same exit runs game.playerLeft(pc) (instance.js 353-355), so the
 * game is given up and the way back is the street you joined it from.
 * G911 (Austin 2026-11-16: build): the eight hand-built game.js places (Storyland, Legalize It's
 * Back Alley, Paradise, Rooks' Woods, the Museum of the Rook, A Summer's Day, Winter Walk, Four
 * Letter Words) answer 'hold' too: none was a game in Glitch (all quest or ticket instances), so
 * game.js keeps the place and its run, clock stopped, and the way back puts you on the spot you left
 * (game.js heldPlaceTrip, asked through engine.query when no feature answers; js/party-held-places.js).
 * A reload at the party loses such a run as a reload in the place does, and the way back is then the
 * street it was entered from (Legalize It's alley excepted: its stage is saved with the quest).
 * Still '' (an instance nobody holds): the tutorial's scenes; Le Voyage Violet (its buff carries you
 * out on its own); the Bureaucratic Hall's application; another feature scene. The dead get no
 * teleporter at all (groups/party.js 583-584 "you have more pressing matters to attend to").
 */
export function partyTeleporterSpot({ inHome = false, visit = false, transient = false, plan = '' } = {}) {
  if (inHome) return 'home';
  if (visit) return 'visit';
  if (!transient) return 'world';
  return plan === 'hold' || plan === 'forfeit' ? plan : '';
}

function teleporterSpot(engine) {
  const tsid = engine.streetTsid;
  const transient = Boolean(engine.transientInstance());
  return partyTeleporterSpot({
    inHome: Boolean(engine.homeContext?.().inHome),
    visit: Boolean(engine.inScene?.() && (readVisitScene(tsid) || isNeighbourSceneTsid(tsid))),
    transient,
    plan: transient && !onPartyStreet(engine) ? engine.query?.('partyTrip', 'plan', engine)?.kind || '' : '',
  });
}

/**
 * G904: back from the space. A place held for you (returnTo.hold) is put back by its owner
 * (partyTrip 'resume': the quest room, puzzle or G911 game.js place as you left it); else, or if
 * that fails, the street.
 */
async function goBack(engine, back) {
  if (back?.hold) {
    const resumed = await engine.query?.('partyTrip', 'resume', engine, back);
    if (resumed) return true;
  }
  if (!back?.tsid) return false;
  // #674: instances_exit teleported you back (inc_instances.js 175): TELEPORT_AWAY_HUB from the space's hub.
  await engine.enter(back.tsid, { spawnX: back.x, spawnY: back.y, bypassFeatureGates: true, teleport: true });
  return true;
}

function activationBlock(engine, classTsid) {
  const p = party();
  if (p && partyAlive(p)) return PARTY_TEXT.alreadyGoing;
  const spot = teleporterSpot(engine);
  if (!spot || onPartyStreet(engine)) {
    return "You can't start a party from here.";
  }
  const target = PARTY_SPACES[PARTY_PACKS[classTsid]?.template];
  if (!target || !engine.streetExists(target.streetTsid)) return 'That party space is not here yet.';
  // G904: a room, puzzle or game you stand in keeps its own travel rule; its owner holds or gives it up.
  if (spot === 'hold' || spot === 'forfeit') return '';
  allowEnter = true;
  const gate = engine.travelGate(target.streetTsid);
  allowEnter = false;
  if (gate && gate.ok === false) return gate.msg || "You can't start a party right now.";
  return '';
}

function instructionsBody() {
  return `<div class="party-modal-scroll"><ol class="party-modal-list">${PARTY_TEXT.instructions.map((line) => `<li>${line.replace(/^\d+\.\s*/, '')}</li>`).join('')}</ol>
    <p class="party-modal-small">SMALL PRINT:<br>${PARTY_TEXT.smallPrint.join('<br>')}</p></div>`;
}

function activatePack(engine, classTsid, { skipInstructions = false } = {}) {
  const block = activationBlock(engine, classTsid);
  if (block) {
    engine.toast(block);
    note(engine, block);
    return false;
  }
  if (!record.instructionsRead && !skipInstructions) {
    record.instructionsRead = true;
    engine.save();
    showModal(engine, {
      kind: 'instructions',
      art: itemIcon(classTsid),
      title: PARTY_TEXT.instructionsTitle,
      body: instructionsBody(),
      copy: PARTY_TEXT.permits,
      buttons: [
        { id: 'go', label: 'PARTY HARD', run: () => { closeModal(engine); activatePack(engine, classTsid, { skipInstructions: true }); } },
        { id: 'later', label: 'Not yet', cancel: true, run: () => closeModal(engine) },
      ],
    });
    return true;
  }
  record.instructionsRead = true;
  if (isMp(engine)) return activateMp(engine, classTsid);
  if (countItem(engine.inv, classTsid) < 1) return false;
  const res = startParty(party(), classTsid, { now: Date.now() });
  if (!res.ok) {
    engine.toast(res.error);
    return false;
  }
  removeItem(engine.inv, classTsid, 1);
  record.party = res.party;
  record.partiesThrown += 1;
  if (!record.themes.includes(res.party.template)) record.themes.push(res.party.template);
  resetSpaceWorld(engine, res.party.template);
  engine.toast(res.announce, 3600);
  engine.pushActivity(res.announce);
  note(engine, res.announce);
  engine.achievement(`party_space_started:${res.party.template}`, 1);
  openTeleporter(engine);
  engine.refreshPack();
  engine.save();
  publish(engine, true);
  return true;
}

/** A fresh instance: rocks, quoins and trees start over for every party. */
function resetSpaceWorld(engine, template) {
  const world = engine.streetWorld?.(PARTY_SPACES[template].streetTsid);
  if (!world) return;
  for (const key of Object.keys(world)) delete world[key];
}

function openTeleporter(engine) {
  const p = party();
  if (!p || !engine.player) return;
  p.teleporter = createPartyTeleporter({ tsid: engine.streetTsid, x: engine.player.x, y: engine.player.y, now: Date.now() });
  // Stand it on the floor even when the avatar is mid-jump.
  const floor = groundNear(engine, p.teleporter.x, engine.player.y);
  if (floor) p.teleporter.y = Math.round(floor.y);
  engine.playSound('TELEPORTER_VISIBLE_APPEAR', { volume: 0.6 });
  setTimeout(() => {
    if (party()?.teleporter) engine.playSound('TELEPORTER_VISIBLE_PORTAL', { volume: 0.6 });
  }, PARTY_TELEPORTER_APPEAR_MS);
  spawnTeleporter(engine);
}

function rejoin(engine) {
  const p = party();
  if (!p || !partyAlive(p)) {
    engine.toast(PARTY_TEXT.alreadyExpired);
    return false;
  }
  if (!teleporterSpot(engine)) {
    engine.toast("You can't make a party teleporter from here.");
    return false;
  }
  const cost = rejoinCost(engine);
  if ((Number(engine.pc.energy) || 0) <= cost) {
    engine.toast(PARTY_TEXT.noEnergy);
    note(engine, PARTY_TEXT.noEnergy);
    return false;
  }
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  loseEnergy(engine.pc, cost);
  engine.updateHud();
  openTeleporter(engine);
  engine.save();
  return true;
}

function spawnTeleporter(engine) {
  const p = party();
  const tp = p?.teleporter;
  if (!tp || tp.tsid !== engine.streetTsid || teleporter) return;
  const { PIXI } = engine;
  portalFrames ||= sheetFrames(PIXI, `${ART}teleporter_visible_portal.webp`);
  const sprite = new PIXI.AnimatedSprite(portalFrames);
  standOnFeet(sprite);
  sprite.scale.set(PORTAL_SCALE);
  sprite.animationSpeed = 0.3;
  sprite.x = tp.x;
  sprite.y = tp.y;
  sprite.zIndex = 21;
  sprite.alpha = 0;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  sprite.play();
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: 'teleporter_visible',
    featureId: PARTY_FEATURE_ID,
    label: 'Party Teleporter',
    subtitle: `To ${space().label}`,
    sprite,
  });
  teleporter = { target, sprite, phase: 'waiting', gone: 0 };
}

function despawnTeleporter(engine, { vanish = false } = {}) {
  if (!teleporter) return;
  const { sprite, target } = teleporter;
  teleporter = null;
  if (vanish && sprite && !sprite.destroyed) {
    const { PIXI } = engine;
    disappearFrames ||= sheetFrames(PIXI, `${ART}teleporter_visible_disappear.webp`);
    const fx = new PIXI.AnimatedSprite(disappearFrames);
    standOnFeet(fx);
    fx.scale.set(PORTAL_SCALE);
    fx.x = sprite.x;
    fx.y = sprite.y;
    fx.zIndex = 21;
    fx.loop = false;
    fx.animationSpeed = 0.35;
    fx.onComplete = () => fx.destroy();
    fx.play();
    engine.entityLayer.addChild(fx);
  }
  engine.unregister(target);
}

function tickTeleporter(engine, now) {
  const tp = party()?.teleporter;
  if (!tp) {
    if (teleporter) despawnTeleporter(engine);
    return;
  }
  if (tp.tsid !== engine.streetTsid) return;
  if (!teleporter) spawnTeleporter(engine);
  if (!teleporter) return;
  const phase = teleporterPhase(tp, now);
  const { sprite } = teleporter;
  teleporter.phase = phase;
  if (phase === 'gone' || !partyAlive(party(), now)) {
    party().teleporter = null;
    engine.playSound('TELEPORTER_VISIBLE_DISAPPEARS', { volume: 0.5 });
    despawnTeleporter(engine, { vanish: true });
    engine.save();
    return;
  }
  if (phase === 'waiting') sprite.alpha = 0;
  else if (phase === 'appear') {
    const k = Math.min(1, (now - tp.createdAt - PARTY_TELEPORTER_APPEAR_MS) / PARTY_TELEPORTER_PORTAL_MS);
    sprite.alpha = k;
    sprite.scale.set(PORTAL_SCALE * (0.4 + 0.6 * k), PORTAL_SCALE);
  } else {
    sprite.alpha = 0.92 + Math.sin(now / 180) * 0.08;
    sprite.scale.set(PORTAL_SCALE);
    const p = engine.player;
    if (p && !engine.acting() && Math.abs(p.x - tp.x) < 34 && Math.abs(p.y - tp.y) < 120) useTeleporter(engine);
  }
}

function useTeleporter(engine) {
  const p = party();
  if (!p?.teleporter || teleporterPhase(p.teleporter) !== 'portal') return false;
  if (!partyAlive(p)) {
    engine.toast(PARTY_TEXT.alreadyExpired);
    return false;
  }
  p.teleporter = null;
  engine.playSound('TELEPORTER_VISIBLE_DISAPPEARS', { volume: 0.6 });
  despawnTeleporter(engine, { vanish: true });
  enterParty(engine);
  return true;
}

/* ------------------------------------------------------------------ */
/* Entering, leaving, expiry                                          */
/* ------------------------------------------------------------------ */

async function enterParty(engine) {
  const p = party();
  const s = space();
  if (!p || !s) return;
  if (!onPartyStreet(engine)) {
    // G901: from a home you are visiting, back where its way out leads (the scene can't be entered again).
    const visit = teleporterSpot(engine) === 'visit';
    // G904: a quest room or puzzle is held for you (its owner answers the way back and `hold`);
    // a race or game is given up, and the way back is the street you joined it from.
    const trip = engine.query?.('partyTrip', 'depart', engine) || null;
    const out = trip?.tsid ? trip : visit ? engine.sceneReturnTo : null;
    // A race started in this party leads back into it: the party keeps the way back it already had
    // (instances_enter 96-99 keeps `previously` for a member coming back in).
    const backIntoParty = Boolean(out?.tsid && partySpaceForStreet(out.tsid) && p.returnTo);
    if (!backIntoParty) p.returnTo = out?.tsid
      ? {
        tsid: out.tsid,
        label: out.label || STREET_INDEX.streets?.[out.tsid]?.label || '',
        x: Math.round(Number(out.x) || 0),
        y: Math.round(Number(out.y) || 0),
        ...(trip?.hold ? { hold: trip.hold, at: { x: Math.round(Number(trip.at?.x) || 0), y: Math.round(Number(trip.at?.y) || 0) } } : {}),
      }
      : {
        tsid: engine.streetTsid,
        label: engine.street?.label || '',
        x: Math.round(engine.player.x),
        y: Math.round(engine.player.y),
      };
  }
  p.inside = true;
  engine.instanceHold = HOLD;
  engine.save();
  const arrive = partyArrival(p.template);
  // #674: party.js 725 instances_enter, a teleport: TELEPORT_AWAY_HUB when the space is in another hub.
  await engine.enter(s.streetTsid, { spawnX: arrive.x, spawnY: arrive.y, bypassFeatureGates: true, teleport: true });
}

async function leaveParty(engine, { reason = '' } = {}) {
  const p = party();
  const back = wayBack(p);
  if (p) p.inside = false;
  engine.instanceHold = null;
  closeModal(engine);
  engine.save();
  if (reason) note(engine, reason);
  if (onPartyStreet(engine)) await goBack(engine, back);
  publish(engine, true);
}

function expire(engine) {
  const inside = insideLiveParty(engine) || (party()?.inside && onPartyStreet(engine));
  const back = wayBack();
  engine.toast(PARTY_TEXT.expired, 4200);
  engine.pushActivity(PARTY_TEXT.expired);
  note(engine, PARTY_TEXT.expired);
  // A reload before the trip back lands still goes there (normalizePartyRecord keeps it too).
  record.wayBack = back === DEFAULT_STREET ? record.wayBack : back;
  record.party = null;
  if (teleporter) despawnTeleporter(engine, { vanish: true });
  engine.save();
  if (inside || onPartyStreet(engine)) {
    engine.instanceHold = null;
    closeModal(engine);
    goBack(engine, back);
  }
}

function tickClock(engine, now) {
  const p = party();
  if (!p) return;
  if (!partyAlive(p, now)) {
    if (p.mp) spaceGone(engine, 'expired');
    else expire(engine);
    return;
  }
  // Multiplayer: the warning is the server's (party_space warned).
  if (p.mp) return;
  if (partyWarningDue(p, now)) {
    p.warned = true;
    engine.toast(PARTY_TEXT.warning, 4200);
    engine.pushActivity(PARTY_TEXT.warning);
    note(engine, PARTY_TEXT.warning);
    engine.save();
  }
}

/* ------------------------------------------------------------------ */
/* The space: stacks, ATM, guests, booster                             */
/* ------------------------------------------------------------------ */

function setupSpace(street, engine) {
  const p = party();
  const s = space();
  const { PIXI } = engine;
  engine.instanceHold = HOLD;
  simMs = 0;
  boostUntil = 0;
  const arrive = partyArrival(p.template);
  // Keep provisions off the doorways (Mazza'la Gala's rooms) so a click on a
  // stack never opens the door instead.
  const doors = street.doors || [];
  const clearOfDoors = (pt) => !doors.some((d) => Math.abs(d.x - pt.x) < 110 && Math.abs(d.y - pt.y) < 160);
  const points = [...engine.placement('partySpots')]
    .filter(clearOfDoors)
    .sort((a, b) => Math.hypot(a.x - arrive.x, a.y - arrive.y) - Math.hypot(b.x - arrive.x, b.y - arrive.y));
  const take = () => points.shift() || { x: arrive.x + (Math.random() - 0.5) * 300, y: arrive.y };
  // The ATM and the dancing friends greet you on the arrival floor (the
  // source marker_teleport spots are lost); the planner places the rest.
  const dir = arrive.x < (s.bounds.r - s.bounds.l) / 2 ? 1 : -1;
  const near = (dx) => {
    const pt = groundNear(engine, arrive.x + dir * dx, arrive.y);
    return pt && clearOfDoors(pt) ? pt : null;
  };
  spawnAtm(engine, near(210) || take());
  const guestPoints = [near(340) || take(), near(420) || take(), near(500) || take()];
  if (s.event) {
    const far = points.length > 3 ? points.splice(Math.floor(points.length / 3), 1)[0] : take();
    spawnBooster(far);
  }
  // #1964: Mazza'la Gala's Purple-Red Square Key spawns on the upper-right closet shelf above the door
  // (plat_1318377062736, x: 4072..4300, y: 362) instead of a generic floor spot.
  const keySpot = (group) => (p.template === 'mazzala' && group.classTsid === 'door_key_11' ? { x: 4186, y: 362 } : take());
  for (const group of partyStackGroups(p.template)) spawnStack(engine, group, keySpot(group));
  // Multiplayer: the party is the real players, so no stand-in dancers.
  if (!p.mp) PARTY_GUESTS.forEach((g, i) => spawnGuest(engine, g, guestPoints[i], i));
  engine.playSound('LONELINESS_FIREWORKS', { volume: 0.45 });
  engine.pushActivity(`Welcome to ${s.label}! ${s.desc}`);
  const expireParam = Number(engine.param('partyexpire'));
  if (expireParam > 0 && demo && !demo.expireSet) {
    demo.expireSet = true;
    p.expiresAt = Date.now() + expireParam * 1000;
    p.warned = false;
  }
  void PIXI;
}

/** A walkable floor point at x within reach of y (screen space), or null. */
function groundNear(engine, x, y) {
  let best = null;
  for (const p of engine.platforms || []) {
    if (Number(p.pc_perm) === 0 || p.hidden) continue;
    const lo = Math.min(p.x1, p.x2) + 20;
    const hi = Math.max(p.x1, p.x2) - 20;
    if (x < lo || x > hi) continue;
    const t = p.x2 === p.x1 ? 0 : (x - p.x1) / (p.x2 - p.x1);
    const py = p.y1 + t * (p.y2 - p.y1);
    if (py < y - 90 || py > y + 120) continue;
    if (!best || Math.abs(py - y) < Math.abs(best.y - y)) best = { x, y: py };
  }
  return best;
}

function spawnAtm(engine, point) {
  const { PIXI } = engine;
  const sprite = new PIXI.Container();
  const art = new PIXI.Sprite(textureFromUrl(`${ART}party_atm.webp`));
  standOnFeet(art);
  art.scale.set(0.9);
  // The clock on the sign: LocationItemstackView.as time_left_tf (929-972) drew the config's time_left over the
  // art as 00:44:34, pale on the dark glass (seen in play, 2012). Placed on the glass in the art's own pixels.
  const screen = new PIXI.Text({ text: '', resolution: 4, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 11, fontWeight: '800', fill: 0xe6f7dc } });
  screen.anchor.set(0.5, 0.5);
  sprite.addChild(art, screen);
  sprite.x = point.x;
  sprite.y = point.y + 2;
  sprite.zIndex = 19;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: 'party_atm',
    featureId: PARTY_FEATURE_ID,
    label: PARTY_TEXT.atmLabel,
    subtitle: PARTY_TEXT.atmDesc,
    sprite,
  });
  atm = { target, sprite, art, screen };
}

/** The sign's clock ticks, on the glass wherever the art's own foot put it (its anchor is set once it loads). */
function tickAtm(now) {
  if (!atm) return;
  const { art, screen } = atm;
  screen.x = (PARTY_ATM_SIGN.x - art.anchor.x * PARTY_ATM_SIGN.artW) * art.scale.x;
  screen.y = (PARTY_ATM_SIGN.y - art.anchor.y * PARTY_ATM_SIGN.artH) * art.scale.y;
  const text = partySignClock(partyRemainingMs(party(), now));
  if (screen.text !== text) screen.text = text;
}

function spawnStack(engine, group, point) {
  const { PIXI } = engine;
  const sprite = new PIXI.Container();
  const icon = new PIXI.Sprite(textureFromUrl(itemIcon(group.classTsid)));
  standOnFeet(icon);
  icon.scale.set(0.85);
  const badge = new PIXI.Text({ text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '800', fill: 0xffffff, stroke: { color: 0x3b2410, width: 3 } } });
  badge.anchor.set(0, 1);
  badge.x = 12;
  badge.y = -2;
  sprite.addChild(icon, badge);
  sprite.x = point.x;
  sprite.y = point.y + 2;
  sprite.zIndex = 18;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({
    classId: 'party_stack',
    featureId: PARTY_FEATURE_ID,
    label: label(group.classTsid),
    subtitle: group.respawns ? 'Party provisions (they keep coming)' : 'Party provisions',
    sprite,
    state: { classTsid: group.classTsid },
  });
  const row = { group, target, sprite, icon, badge, takenAt: [] };
  stacks.push(row);
  refreshStack(row, Date.now());
}

function stackCount(row, now) {
  return stackAvailable(row.group, row.takenAt, now, party()?.taken?.[row.group.classTsid] || 0);
}

function refreshStack(row, now) {
  const n = stackCount(row, now);
  row.icon.alpha = n > 0 ? 1 : 0.22;
  row.badge.text = n > 1 ? `x${n}` : '';
  row.target.subtitle = n > 0
    ? (row.group.respawns ? 'Party provisions (they keep coming)' : 'Party provisions')
    : row.group.respawns ? 'More on the way…' : 'All gone';
}

function pickUp(engine, row) {
  const now = Date.now();
  if (stackCount(row, now) < 1) {
    engine.say(row.target, row.group.respawns ? 'More on the way…' : 'All gone.', 2200);
    return;
  }
  if (packPickupRefused(engine, row.group.classTsid)) return;
  addItem(engine.inv, row.group.classTsid, 1);
  if (row.group.respawns) row.takenAt.push(now);
  else {
    const p = party();
    p.taken[row.group.classTsid] = (p.taken[row.group.classTsid] || 0) + 1;
  }
  engine.playSound('ITEM_PICKUP', { volume: 0.5 });
  engine.floatText(row.sprite.x, row.sprite.y - 40, `+1 ${label(row.group.classTsid)}`, 0xfff1a8);
  engine.pushActivity(`You picked up a ${label(row.group.classTsid)}.`);
  engine.achievement(`party_space_pickup:${row.group.classTsid}`, 1);
  refreshStack(row, now);
  engine.refreshPack();
  engine.save();
  note(engine, `pickup:${row.group.classTsid}`);
}

function spawnGuest(engine, guest, point, index) {
  const { PIXI } = engine;
  // Each guest is a vector Glitch with its name's look (engine.npcGlitch), dancing to
  // its walk cycle at its own tempo.
  const npc = point ? engine.npcGlitch?.(guest.name, { salt: index, speed: 0.8 + index * 0.1 }) || null : null;
  if (!npc) return;
  const sprite = npc.sprite;
  sprite.npc = npc;
  sprite.crowdScale = npc.scale;
  sprite.scale.set(sprite.crowdScale);
  sprite.x = point.x;
  sprite.y = point.y + 2;
  sprite.zIndex = 30;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  npc.setMode('dance');
  engine.entityLayer.addChild(sprite);
  const name = new PIXI.Text({ text: guest.name, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x2a1d14, width: 3 } } });
  anchorBottomCentre(name, 'text');
  name.zIndex = 31;
  engine.entityLayer.addChild(name);
  const target = engine.register({
    classId: 'party_guest',
    featureId: PARTY_FEATURE_ID,
    label: guest.name,
    subtitle: 'Party guest',
    sprite,
  });
  guests.push({ target, sprite, name, baseY: sprite.y, t: index * 1.3, nextLine: Date.now() + 5000 + index * 4200, line: index });
}

function tickGuests(engine, dtMs, now) {
  for (const g of guests) {
    if (g.sprite.destroyed) continue;
    g.t += dtMs / 1000;
    const beat = g.t * 4.2;
    const hop = Math.max(0, Math.sin(beat)) * (Math.floor(g.t / 2.4) % 3 === 0 ? 14 : 5);
    g.sprite.y = g.baseY - hop;
    const flip = Math.floor(g.t / 0.9) % 2 === 0 ? 1 : -1;
    const scale = g.sprite.crowdScale || GUEST_SCALE;
    g.sprite.scale.set(scale * flip, scale);
    g.name.x = g.sprite.x;
    g.name.y = g.sprite.y - g.sprite.height - 4;
    // Not engine.busy(): an open panel need not hush the dancers (R41: the party hold itself is not busy).
    if (now >= g.nextLine && !engine.acting() && !engine.questDialogueOpen() && !modal?.open) {
      g.nextLine = now + 14000 + Math.random() * 9000;
      g.line += 3;
      engine.say(g.target, partyGuestLine(g.line), 3200);
    }
  }
}

/**
 * The space's one Collision-triggered Event Box (players/inc_physics.js physics_event_run): a box
 * the player walks into, drawn by nothing, as in the source (G978: the remake's pulsing pad is gone).
 */
function spawnBooster(point) {
  if (!point) return;
  booster = { x: point.x, y: point.y, w: 70, h: 40, cooldownUntil: 0 };
}

function tickBooster(engine) {
  if (!booster || !engine.player) return;
  const p = engine.player;
  if (simMs < booster.cooldownUntil) return;
  if (Math.abs(p.x - booster.x) <= booster.w / 2 && p.y <= booster.y + 6 && p.y >= booster.y - booster.h) {
    fireBooster(engine);
  }
}

function fireBooster(engine) {
  const ev = space()?.event;
  if (!ev) return;
  boostUntil = simMs + ev.durationMs;
  if (booster) booster.cooldownUntil = simMs + ev.durationMs + 600;
  engine.playSound('SPINACHJUMP', { volume: 0.55 });
  note(engine, `event:${ev.id}`);
  engine.achievement(`party_space_event:${ev.id}`, 1);
}

/* ------------------------------------------------------------------ */
/* Party ATM                                                          */
/* ------------------------------------------------------------------ */

function openAtm(engine) {
  const p = party();
  if (!p || !partyAlive(p)) {
    if (atm) engine.say(atm.target, PARTY_TEXT.atmTooLate, 3000);
    return;
  }
  const options = partyExtendOptions(p);
  showModal(engine, {
    kind: 'atm',
    art: `${ART}party_atm.webp`,
    kicker: PARTY_TEXT.atmLabel,
    title: PARTY_TEXT.atmQuestion,
    body: `<p>${formatPartyClock(partyRemainingMs(p))} left · you have ${priceText(engine.pc.currants)}</p>`,
    buttons: [
      ...options.map((o) => ({ id: String(o.minutes), label: o.label, run: () => chooseExtend(engine, o.minutes) })),
      { id: 'no', label: PARTY_TEXT.atmNo, cancel: true, run: () => closeModal(engine) },
    ],
  });
}

function chooseExtend(engine, minutes) {
  const p = party();
  if (p?.mp) return extendMp(engine, minutes);
  const res = extendParty(p, minutes, engine.pc, { now: Date.now() });
  closeModal(engine);
  if (res.ok) {
    record.extensions += 1;
    engine.playSound('PURCHASE_ITEM', { volume: 0.55 });
    engine.toast(res.announce, 3200);
    engine.pushActivity(res.announce);
    engine.achievement(`party_space_extended:${p.template}`, minutes);
    engine.updateHud();
    engine.save();
  } else {
    engine.playSound('CLICK_FAILURE', { volume: 0.5 });
  }
  if (res.reply && atm) engine.say(atm.target, res.reply, 3200);
  note(engine, res.reply || 'atm');
  if (res.expired) expire(engine);
  return res;
}

/* ------------------------------------------------------------------ */
/* Multiplayer (G334): the realtime server's space                     */
/* ------------------------------------------------------------------ */

/** Listens to the realtime client once it exists (realtime-feature makes it). */
function ensureMp(engine) {
  if (mp || !isMp(engine)) return mp;
  const client = engine.query?.('realtimeClient');
  if (!client?.on) return null;
  mp = { client, inParty: false, pending: '', unsub: [] };
  const on = (kind, fn) => mp.unsub.push(client.on(kind, fn));
  on('msg:party', (msg) => {
    mp.inParty = Boolean(msg.party && Array.isArray(msg.party.members) && msg.party.members.length);
    if (!mp.inParty && party()?.mp) spaceGone(engine, 'left');
  });
  on('msg:party_space', (msg) => applySpace(engine, msg.space, msg.why));
  on('msg:party_space_opened', (msg) => spaceOpened(engine, msg));
  on('msg:party_space_prompt', (msg) => spacePrompt(engine, msg));
  on('msg:party_space_refused', (msg) => spaceRefused(engine, msg));
  on('msg:party_space_extended', (msg) => spaceExtended(engine, msg));
  on('msg:party_space_kicked', (msg) => spaceGone(engine, 'kicked', String(msg.text || '')));
  on('msg:party_space_refunded', (msg) => spaceRefunded(engine, msg));
  on('error', ({ code }) => {
    // The server would not let us onto the space's street (kicked, over, a restart forgot it).
    if (code === 'private_street' && MP_SPACE_STREET_RE.test(client.wanted || '') && party()?.mp) spaceGone(engine, 'private', MP_PARTY_TEXT.privateSpace);
  });
  return mp;
}

/** party_space: the space as the server has it now (or none). */
function applySpace(engine, view, why = '') {
  const s = normalizeSpace(view);
  if (!s) {
    spaceGone(engine, why);
    return;
  }
  const prev = party();
  const fresh = prev?.mp?.id !== s.id;
  if (!fresh && !prev.warned && s.warned) {
    engine.toast(PARTY_TEXT.warning, 4200);
    note(engine, PARTY_TEXT.warning);
  }
  record.party = partyFromSpace(s, prev);
  if (fresh) {
    // A new space: rocks, quoins and trees start over (a fresh instance).
    resetSpaceWorld(engine, s.template);
    engine.save();
  }
  publish(engine, true);
}

/** The space is over for this player: expired, closed, left, kicked or refused. */
function spaceGone(engine, why, text = '') {
  const p = party();
  if (!p?.mp) return;
  const words = text || (why === 'expired' ? PARTY_TEXT.expired : '');
  const here = onPartyStreet(engine);
  const back = wayBack(p);
  record.wayBack = back === DEFAULT_STREET ? record.wayBack : back;
  record.party = null;
  if (mp) mp.pending = '';
  if (teleporter) despawnTeleporter(engine, { vanish: true });
  if (words) {
    engine.toast(words, 4200);
    engine.pushActivity(words);
  }
  note(engine, words || `gone:${why || 'closed'}`);
  engine.save();
  if (here) {
    engine.instanceHold = null;
    closeModal(engine);
    goBack(engine, back);
  }
  publish(engine, true);
}

/** Activate in multiplayer: the server spends the pack from the ledger and opens the space. */
function activateMp(engine, classTsid) {
  const m = ensureMp(engine);
  if (!m || countItem(engine.inv, classTsid) < 1) {
    if (!m) engine.toast(MP_PARTY_TEXT.offline);
    return false;
  }
  const block = mpActivationBlock({ inParty: mpInParty(), instructionsRead: true, pending: Boolean(m.pending) });
  if (block) {
    engine.toast(block);
    note(engine, block);
    return false;
  }
  if (!m.client.send('party_space_start', { pack: classTsid })) {
    engine.toast(MP_PARTY_TEXT.offline);
    return false;
  }
  m.pending = classTsid;
  note(engine, `activating:${classTsid}`);
  engine.save();
  return true;
}

/** party_space_opened: the creator's pack is spent and the teleporter is theirs. */
function spaceOpened(engine, msg) {
  const s = normalizeSpace(msg.space);
  if (!s) return;
  if (mp) mp.pending = '';
  applySpace(engine, msg.space);
  const pack = String(msg.pack || '');
  // Once per spend (the trade slice remembers it, so the site counts it once: LedgerSpend.php).
  const receipt = engine.query?.('ledgerReceipt', String(msg.spend || ''), engine);
  if (receipt !== false && countItem(engine.inv, pack) > 0) removeItem(engine.inv, pack, 1);
  if (receipt !== false) {
    record.partiesThrown += 1;
    if (!record.themes.includes(s.template)) record.themes.push(s.template);
    engine.achievement(`party_space_started:${s.template}`, 1);
  }
  const announce = `${s.creatorName || 'You'} made us a new Party Space!`;
  engine.toast(announce, 3600);
  note(engine, announce);
  openTeleporter(engine);
  engine.refreshPack();
  engine.save();
  publish(engine, true);
}

/** party_space_prompt (inc_party.js party_space_prompt): a teleporter for the teleport energy, or later. */
function spacePrompt(engine, msg) {
  const s = normalizeSpace(msg.space);
  if (!s || mpOnSpace(engine)) return;
  applySpace(engine, msg.space);
  // G904: the dead get Glitch's line, not the offer (groups/party.js 583-584); the Map card stays
  // (a teleporter costs energy the dead do not have: inc_party.js 483-493).
  if (engine.query?.('isDead', engine) === true) {
    engine.pushActivity(MP_PARTY_TEXT.dead);
    note(engine, MP_PARTY_TEXT.dead);
    return;
  }
  const cost = rejoinCost(engine);
  const names = (Array.isArray(msg.pcs) ? msg.pcs : []).map(String).slice(0, 12);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  showModal(engine, {
    kind: 'invite',
    art: itemIcon(s.pack || `party_pack_${DEMO_SLUGS[s.template]}`),
    title: MP_PARTY_TEXT.inviteKicker(s.label),
    body: `<p>${esc(PARTY_SPACES[s.template].desc)}</p><p>${esc(MP_PARTY_TEXT.partying(names))}</p>`,
    copy: MP_PARTY_TEXT.inviteCost(cost),
    buttons: [
      // #254: too little energy keeps the invite up, so eating first still gets you there
      // (inc_party.js 483-493: "You don't have enough energy for that." then party_space_prompt again).
      { id: 'go', label: MP_PARTY_TEXT.inviteGo(cost), run: () => {
        closeModal(engine);
        if (!rejoin(engine) && (Number(engine.pc.energy) || 0) <= rejoinCost(engine)) spacePrompt(engine, msg);
      } },
      { id: 'later', label: MP_PARTY_TEXT.inviteLater, cancel: true, run: () => { closeModal(engine); note(engine, PARTY_TEXT.joinLater); engine.pushActivity(PARTY_TEXT.joinLater); } },
    ],
  });
  note(engine, `invited:${s.street}`);
}

function spaceRefused(engine, msg) {
  if (mp) mp.pending = '';
  const text = String(msg.text || '');
  if (!text) return;
  engine.playSound('CLICK_FAILURE', { volume: 0.5 });
  if (atm && (msg.why === 'currants' || msg.why === 'late') && mpOnSpace(engine)) engine.say(atm.target, text, 3200);
  else engine.toast(text, 3200);
  note(engine, text);
  engine.refreshPack();
}

/** party_space_extended: the ATM took this player's currants (once per spend). */
function spaceExtended(engine, msg) {
  const receipt = engine.query?.('ledgerReceipt', String(msg.spend || ''), engine);
  const cost = Math.max(0, Math.floor(Number(msg.cost) || 0));
  if (receipt !== false) {
    engine.pc.currants = Math.max(0, (Number(engine.pc.currants) || 0) - cost);
    noteCurrants(engine.pc, -cost, 'game', { l: 'More party time' });
    record.extensions += 1;
    const p = party();
    if (p) engine.achievement(`party_space_extended:${p.template}`, Number(msg.minutes) || 0);
  }
  engine.playSound('PURCHASE_ITEM', { volume: 0.55 });
  const text = String(msg.text || PARTY_TEXT.atmOk);
  if (atm) engine.say(atm.target, text, 3200);
  note(engine, text);
  engine.updateHud();
  engine.save();
}

/**
 * party_space_refunded (party_spaces.go, party_persist.go): a spend that bought
 * nothing (no answer came, the party ended meanwhile, the space could not come
 * back after a server restart) was given back by the site (LedgerSpend.php
 * refund, a trade id of its own). Both ids go in the applied list, so a spend
 * this page never applied and its refund net to nothing; the pack or the
 * currants come back only when the spend had been applied here. Sent on every
 * connect for a day: the second time it is already applied and does nothing.
 */
function spaceRefunded(engine, msg) {
  const spend = String(msg.spend || '');
  const refund = String(msg.refund || '');
  if (!spend || refund !== `${spend}-r`) return;
  const hadSpend = engine.query?.('ledgerReceipt', spend, engine) === false;
  const fresh = engine.query?.('ledgerReceipt', refund, engine) === true;
  if (fresh && hadSpend) {
    const goods = msg.goods && typeof msg.goods === 'object' ? msg.goods : {};
    for (const it of Array.isArray(goods.items) ? goods.items.slice(0, 8) : []) {
      const c = String(it?.c || '');
      const n = Math.max(0, Math.min(1000, Math.floor(Number(it?.n) || 0)));
      if (/^party_pack_[a-z_]{1,48}$/.test(c) && n) addItem(engine.inv, c, n);
    }
    const currants = Math.max(0, Math.floor(Number(goods.currants) || 0));
    if (currants) {
      engine.pc.currants = (Number(engine.pc.currants) || 0) + currants;
      noteCurrants(engine.pc, currants, 'game', { l: 'More party time', back: true });
    }
    const text = String(msg.text || '');
    if (text) {
      engine.toast(text, 4200);
      engine.pushActivity(text);
    }
    note(engine, `refunded:${spend}`);
    engine.refreshPack();
    engine.updateHud();
  }
  if (fresh) engine.save();
}

/** The ATM in multiplayer: the server spends the payer's currants from the ledger. */
function extendMp(engine, minutes) {
  const p = party();
  closeModal(engine);
  const option = partyExtendOptions(p).find((o) => o.minutes === Number(minutes));
  if (!p || !partyAlive(p)) {
    if (atm) engine.say(atm.target, PARTY_TEXT.atmTooLate, 3200);
    return { ok: false, reply: PARTY_TEXT.atmTooLate };
  }
  if (!option) return { ok: false, reply: '' };
  if ((Number(engine.pc.currants) || 0) < option.cost) {
    engine.playSound('CLICK_FAILURE', { volume: 0.5 });
    if (atm) engine.say(atm.target, PARTY_TEXT.atmBroke, 3200);
    note(engine, PARTY_TEXT.atmBroke);
    return { ok: false, reply: PARTY_TEXT.atmBroke };
  }
  if (!mp?.client.send('party_space_extend', { minutes: option.minutes })) {
    engine.toast(MP_PARTY_TEXT.offline);
    return { ok: false, reply: '' };
  }
  note(engine, `extending:${option.minutes}`);
  return { ok: true, pending: true, minutes: option.minutes, cost: option.cost };
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastData < DATA_MS) return;
  lastData = now;
  const p = party();
  const inside = insideLiveParty(engine);
  const status = !p ? 'idle' : inside ? 'inside' : p.teleporter ? 'teleporter' : 'waiting';
  engine.setData('partyStatus', status);
  engine.setData('partyTemplate', p?.template || '');
  engine.setData('partyRemaining', p ? String(Math.ceil(partyRemainingMs(p, now) / 1000)) : '0');
  engine.setData('partyInside', inside ? '1' : '0');
  engine.setData('partyReturn', p?.returnTo ? `${p.returnTo.tsid}@${p.returnTo.x},${p.returnTo.y}` : '');
  engine.setData('partyTeleporter', teleporter ? teleporter.phase : p?.teleporter ? 'elsewhere' : 'none');
  engine.setData('partyStacks', stacks.map((r) => `${r.group.classTsid}:${stackCount(r, now)}/${r.group.max}`).join(','));
  engine.setData('partyAtm', atm ? '1' : '0');
  engine.setData('partyGuests', String(guests.length));
  const phys = inside ? partyPhysics(engine.street?.physics?.setting || null) : null;
  engine.setData('partyPhysics', phys ? `speed=${phys.speed.toFixed(3)},jump=${phys.jump.toFixed(3)},gravity=${phys.gravity.toFixed(3)},jetpack=${phys.jetpack ? 1 : 0}` : inside ? 'normal' : '');
  engine.setData('partyBoost', simMs < boostUntil ? 'on' : booster ? 'ready' : 'none');
  engine.setData('partyMusic', inside ? String(engine.street?.musicFile || '') : '');
  engine.setData('partyThrown', String(record.partiesThrown));
  engine.setData('partyLast', last);
  engine.setData('partyDemo', demo ? demo.stage : '');
  if (isMp(engine)) {
    const ref = p?.mp;
    engine.setData('partyMp', ref ? `${ref.street}:creator=${ref.creatorId}:here=${mpOnSpace(engine) ? (mp?.client.players || []).map((o) => o.id).join('+') : ''}` : '');
  }
}

function packFor(template, taster) {
  const slug = DEMO_SLUGS[template];
  return slug ? `party_pack_${taster ? 'taster_' : ''}${slug}` : null;
}

/**
 * QA &partydelay=<ms>: the demo waits that long after the game starts, so it can begin from a
 * place another demo opened first (G904: ?questdemo=<room>, ?racedemo=<race>, ?puzzledemo=<level>).
 */
let demoWaitUntil = 0;
function demoDue(engine) {
  if (!engine.started || !engine.param('partydemo')) return false;
  const wait = Number(engine.param('partydelay')) || 0;
  if (wait <= 0) return true;
  demoWaitUntil ||= Date.now() + wait;
  return Date.now() >= demoWaitUntil;
}

function startDemo(engine) {
  const template = engine.param('partydemo');
  if (!PARTY_SPACES[template]) {
    demo = { stage: 'bad-template', at: 0 };
    return;
  }
  const classTsid = packFor(template, engine.param('partytaster') === '1');
  const mode = engine.param('partyautoplay') || '';
  record.party = null;
  // G904: only the party's own hold (a game's arena keeps its hold, so its partyTrip plan answers).
  if (engine.instanceHold === HOLD) engine.instanceHold = null;
  addItem(engine.inv, classTsid, 1);
  if ((Number(engine.pc.currants) || 0) < 40000) engine.pc.currants = 40000;
  engine.refreshPack();
  if (!mode) {
    record.instructionsRead = true;
    activatePack(engine, classTsid);
    demo = { stage: 'entering', at: 0, mode, classTsid };
    useTeleporterNow(engine);
    return;
  }
  record.instructionsRead = false;
  demo = { stage: 'activate', at: Date.now() + 900, mode, classTsid };
}

function useTeleporterNow(engine) {
  const tp = party()?.teleporter;
  if (!tp) return;
  tp.createdAt -= PARTY_TELEPORTER_APPEAR_MS + PARTY_TELEPORTER_PORTAL_MS;
  useTeleporter(engine);
}

function stepDemo(engine, now) {
  if (!demo || !demo.at || now < demo.at) return;
  const set = (stage, delay = 900) => {
    demo.stage = stage;
    demo.at = now + delay;
    publish(engine, true);
  };
  switch (demo.stage) {
    case 'activate':
      activatePack(engine, demo.classTsid);
      if (demo.mode === 'instructions') {
        demo.at = 0;
        demo.stage = 'instructions-hold';
        return undefined;
      }
      return set('instructions', 900);
    case 'instructions':
      modal?.el.querySelector('[data-party-choice="go"]')?.click();
      return set('portal', 2000);
    case 'portal': {
      const tp = party()?.teleporter;
      if (!tp || teleporterPhase(tp, now) !== 'portal') return set('portal', 400);
      if (demo.mode === 'portal') {
        demo.at = 0;
        demo.stage = 'portal-hold';
        return undefined;
      }
      engine.player.x = tp.x;
      engine.player.y = tp.y;
      return set('entering', 1500);
    }
    case 'entering':
      if (!insideLiveParty(engine) || !atm) return set('entering', 500);
      return set('pickup', 1500);
    case 'pickup': {
      const row = stacks.find((r) => stackCount(r, now) > 0);
      if (row) {
        engine.player.x = row.sprite.x;
        pickUp(engine, row);
      }
      return set('atm', 1200);
    }
    case 'atm':
      engine.player.x = atm.sprite.x + 40;
      openAtm(engine);
      if (demo.mode === 'atm') {
        demo.at = 0;
        demo.stage = 'atm-hold';
        return undefined;
      }
      return set('extend', 1200);
    case 'extend': {
      const first = partyExtendOptions(party())[0];
      if (first) chooseExtend(engine, first.minutes);
      return set('guest', 1200);
    }
    case 'guest':
      if (guests[0]) engine.say(guests[0].target, partyGuestLine(0), 3000);
      return set(space()?.event ? 'boost' : demo.mode === 'hold' ? 'hold' : 'leave', 1500);
    case 'boost':
      if (booster) {
        engine.player.x = booster.x;
        engine.player.y = booster.y;
        engine.player.vy = 0;
        engine.player.onGround = true;
      }
      fireBooster(engine);
      return set(demo.mode === 'hold' ? 'hold' : 'leave', 2200);
    case 'leave':
      leaveParty(engine);
      return set('returned', 1500);
    case 'returned':
    case 'returning':
      demo.stage = onPartyStreet(engine) ? 'returning' : 'done';
      demo.at = demo.stage === 'done' ? 0 : now + 500;
      publish(engine, true);
      return undefined;
    default:
      demo.at = 0;
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Feature                                                            */
/* ------------------------------------------------------------------ */

export const partySpacesFeature = {
  id: PARTY_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    ensurePackItems();
  },

  save() {
    return record;
  },

  restore(slice) {
    record = normalizePartyRecord(slice || {});
  },

  /** Inside a live party a reload resumes there; otherwise on the saved street. */
  reloadLocation(saved) {
    if (!partySpaceForStreet(saved?.tsid)) return null;
    const p = party();
    if (p && partyAlive(p) && p.inside && PARTY_SPACES[p.template].streetTsid === saved.tsid) return null;
    const back = wayBack(p);
    if (p) p.inside = false;
    return { tsid: back.tsid, x: back.x, y: back.y };
  },

  ecologyOverride(street) {
    const s = partySpaceForStreet(street?.tsid);
    return s ? partyEcologyEntry(s.id) : null;
  },

  prepareStreet(street) {
    const s = partySpaceForStreet(street?.tsid);
    if (!s) return;
    street.hubName = ''; // G363: an instance, no hub line (location.js 3311); hub 108 stays for colours
    street.hubId = street.hubId || '108';
    // #1959 (Austin pick A, 2026-12-27): spaces with no geometry.music_file (Mazza'la Gala,
    // Double Rainbow, Pitchen Lilliputt, Nylon Phool) sit in unmapped hub 108 and fall back
    // to Glitch's default ambient set (FOREST_AMBIENT1-4), matching original Glitch instead of
    // playing the Marching Band stand-in.
    const p = party();
    const exit = p && p.template === s.id ? partyExitSignpost(s.id, p.returnTo) : null;
    street.signposts = exit ? [exit] : [];
  },

  placementGroups(population, street) {
    const s = partySpaceForStreet(street?.tsid);
    if (!s) return [];
    const p = party();
    const groups = p && p.template === s.id ? partyStackGroups(s.id).length : 0;
    // Extra spots so the ones in doorways can be dropped.
    return [{ key: 'partySpots', count: groups + 1 + PARTY_GUESTS.length + (s.event ? 1 : 0) + (street.doors?.length || 0) * 2, clearance: 46 }];
  },

  onStreetEnter(street, engine) {
    buildChrome(engine);
    if (isMp(engine)) ensureMp(engine);
    const s = partySpaceForStreet(street.tsid);
    const p = party();
    if (s) {
      // Host an Event in a classic venue (Toxic Moon, Mazza'la Gala, ...) stands on this street: the event's room, not a party's.
      if (engine.query?.('hostEventHolds', street.tsid) === true) return;
      if (!p || !partyAlive(p) || p.template !== s.id) {
        // Nobody's party lives here: back to the saved street.
        const back = wayBack(p);
        engine.instanceHold = null;
        setTimeout(() => goBack(engine, back), 300);
        return;
      }
      p.inside = true;
      setupSpace(street, engine);
      if (demo && !demo.mode && demo.stage === 'entering') demo.stage = 'inside';
    } else {
      // Off the party streets: an ended party's way back has done its job.
      record.wayBack = null;
      if (p?.inside) p.inside = false;
      if (engine.instanceHold === HOLD) engine.instanceHold = null;
      if (p?.teleporter) spawnTeleporter(engine);
      if (!demo && demoDue(engine) && !isMp(engine)) startDemo(engine);
    }
    publish(engine, true);
  },

  /**
   * Lane homehold (2026-12-12): a scene took the street's place (Teleport home, the house, the
   * treehouse, your apartment, a hall room, a race): you left the space as by a teleport to a street
   * (the else branch above), though no onStreetEnter runs there. Its hold came home before: home
   * read as an instance, so a gloomy place, and the home Chickens left for good. The way back stays
   * (an expired party's still leads on from its street: a race run from the party ends there).
   */
  onSceneEnter(engine) {
    const p = party();
    if (p?.inside) p.inside = false;
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    publish(engine, true);
  },

  onStreetClear(engine) {
    stacks = [];
    atm = null;
    guests = [];
    booster = null;
    teleporter = null;
    closeModal(engine || engineRef);
  },

  travelGate(tsid, engine, meta = {}) {
    if (allowEnter || tsid === engine.streetTsid) return null;
    const target = partySpaceForStreet(tsid);
    if (target) return { ok: false, msg: 'Party spaces are private. Activate a Party Pack to throw a party.' };
    if (onPartyStreet(engine) && party()?.inside) {
      // A teleport or a race ticket leaves the space, as in Glitch (teleportation_teleport 362-366,
      // race_ticket.js 116-122): the party goes on without you, and its teleporter brings you back.
      if (meta.via === 'teleport' || meta.via === 'race') return null;
      const back = party().returnTo;
      if (meta.via === 'signpost' && back && back.tsid === tsid) {
        if (!back.hold) return null;
        // G904: the exit signpost back to a held room or puzzle puts you back in it.
        leaveParty(engine);
        return { ok: false, msg: `Back to ${back.label || 'where you were'}.` };
      }
      return { ok: false, msg: 'This party has no map routes. Take the signpost or use Leave party.' };
    }
    return null;
  },

  physics(engine) {
    if (!insideLiveParty(engine)) return null;
    const setting = engine.street?.physics?.setting || null;
    const ev = space()?.event;
    const boosting = ev && simMs < boostUntil;
    if (!setting && !boosting) return null;
    // Both recovered event boxes (booster, waterjet) multiply gravity.
    return partyPhysics(setting || {}, boosting ? { gravity: ev.gravity } : null);
  },

  onTick(dtMs, now, engine) {
    if (isMp(engine) && engine.started) ensureMp(engine);
    if (demo === null && demoDue(engine) && !onPartyStreet(engine) && !isMp(engine)) startDemo(engine);
    simMs += dtMs;
    tickClock(engine, now);
    tickTeleporter(engine, now);
    if (insideLiveParty(engine)) {
      for (const row of stacks) refreshStack(row, now);
      tickAtm(now);
      tickGuests(engine, dtMs, now);
      tickBooster(engine);
    }
    stepDemo(engine, now);
    renderHud(engine);
    publish(engine);
  },

  verbsFor(target, engine) {
    switch (target.classId) {
      case 'party_atm':
        return [{ id: 'extend', label: 'Extend', enabled: Boolean(party() && partyAlive(party())), tooltip: PARTY_TEXT.atmTooltip }];
      case 'party_stack': {
        const row = stacks.find((r) => r.target === target);
        const n = row ? stackCount(row, Date.now()) : 0;
        return [packPickupVerb(engine, row?.group.classTsid || '', { id: 'pick_up', label: 'Pick up', enabled: n > 0, reason: n > 0 ? '' : row?.group.respawns ? 'More on the way.' : 'All gone.', tooltip: 'Put it in your pack' })];
      }
      case 'party_guest':
        return [{ id: 'talk_to', label: 'Talk to', enabled: true, tooltip: 'Say hello' }];
      case 'teleporter_visible':
        return [{ id: 'enter', label: 'Enter', enabled: teleporter?.phase === 'portal', tooltip: `Teleport to ${space()?.label || 'the party'}` }];
      default:
        return null;
    }
  },

  runVerb(target, verbId, engine) {
    switch (target.classId) {
      case 'party_atm':
        if (verbId === 'extend') openAtm(engine);
        return true;
      case 'party_stack': {
        const row = stacks.find((r) => r.target === target);
        if (row && verbId === 'pick_up') pickUp(engine, row);
        return true;
      }
      case 'party_guest': {
        const g = guests.find((x) => x.target === target);
        if (g) {
          g.line += 1;
          engine.say(target, partyGuestLine(g.line), 3200);
        }
        return true;
      }
      case 'teleporter_visible':
        useTeleporter(engine);
        return true;
      default:
        return false;
    }
  },

  packVerbs(classTsid, engine) {
    if (!isPartyPack(classTsid)) return [];
    const block = activationBlock(engine, classTsid)
      || (isMp(engine) ? mpActivationBlock({ inParty: mpInParty(), instructionsRead: record.instructionsRead, pending: Boolean(mp?.pending) }) : '');
    return [{ id: 'activate', label: 'Activate', primary: true, enabled: !block, reason: block, tooltip: PARTY_TEXT.activateTooltip }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (!isPartyPack(classTsid) || verbId !== 'activate') return false;
    activatePack(engine, classTsid);
    return true;
  },

  /**
   * G806: the live Party Space's time left for the party panel (features/party-feature.js), or null:
   * { label, ms, line } from the clock the HUD runs (online, the server's "left", js/party-spaces-mp.js).
   */
  partySpaceLeft(now = Date.now()) {
    const p = party();
    if (!p || !space() || !partyAlive(p, now)) return null;
    const ms = partyRemainingMs(p, now);
    return { label: space().label, ms, line: partySpaceLeftLine(space().label, ms) };
  },

  /** #1963: Party chat's way back into the space (features/party-feature.js), as the map's card has it. */
  partySpaceWayIn(engine) {
    return wayIn(engine);
  },

  partySpaceJoin(engine) {
    const way = wayIn(engine);
    if (!way) return false;
    if (way.off) {
      engine.toast?.(way.off, 3600);
      return false;
    }
    return rejoin(engine) !== false;
  },

  mapCards(engine) {
    const card = buildMapCard(engine);
    return card ? [card] : [];
  },

  /**
   * G255: location.js 2673-2676 sets no_starting_quests in a party space, so
   * the quest log's Try buttons and an offer's accept_and_start are disabled
   * there (QuestElementUI.as 230, ConversationManager.as 582-585). null elsewhere,
   * so another feature (a race or game) can answer.
   */
  noStartingQuests(engine) {
    return onPartyStreet(engine) ? true : null;
  },

  /** #1241 (ours): the line under Glitch's on a failed quest's greyed Try again here. */
  noStartingQuestsHint(engine) {
    return onPartyStreet(engine) ? PARTY_TEXT.tryAgainHint : null;
  },

  /**
   * Summons (features/summon-mp-feature.js, inc_teleportation.js 682-687): 'here' is whether you
   * stand in your party's live space in multiplayer (a summons may come from one); 'enter' takes a
   * summoned member in, as party_enter_space did (the space's own arrival point), once the
   * server's party_space has named it. null in solo.
   */
  summonPartySpace(action, engine) {
    if (!isMp(engine)) return null;
    if (action === 'here') return mpOnSpace(engine);
    if (action !== 'enter') return null;
    const p = party();
    if (!p?.mp || !space() || !partyAlive(p) || mpOnSpace(engine)) return false;
    enterParty(engine);
    return true;
  },

  /** Standing in a live Party Space under its own hold (races and teleports may leave it, as in Glitch). */
  partyHoldHere(engine) {
    return engine.instanceHold === HOLD && onPartyStreet(engine) && !engine.inScene?.();
  },

  /**
   * #1242: camera-mode-feature: the party's hold does not keep Camera Mode out (Glitch refused it only
   * on no_camera_mode streets, TSFrontController.as 2064-2078; the birthday room answers the same).
   */
  cameraHoldAllowed(engine) {
    return engine.instanceHold === HOLD && onPartyStreet(engine) && !engine.inScene?.() ? true : null;
  },

  /**
   * G904: the teleporter's contract with the instance you stand in ('plan', 'depart', 'resume' are
   * answered by the instance's owner). Here only 'inside': in a live party's space now (a reload
   * keeps you there, quest-instances-feature reloadLocation).
   */
  partyTrip(action) {
    if (action !== 'inside') return null;
    const p = party();
    return Boolean(p && partyAlive(p) && p.inside);
  },

  /** realtime-feature sharedStreet: in multiplayer a space's members share its hub street (PARTY_<id>). */
  realtimeStreet(engine) {
    return mpOnSpace(engine) ? party().mp.street : null;
  },

  /**
   * street-objects-feature: a space's rocks, trees and nodes are its party's, on the same hub street
   * (#576: the server lays PARTY_<id> out from the template's, so Help mine works at a party).
   */
  sharedObjectStreet(engine) {
    return mpOnSpace(engine) ? party().mp.street : null;
  },

  /** shared-quoins-feature: a space's quoins are its party's, on the same hub street. */
  sharedQuoinStreet(engine) {
    return mpOnSpace(engine) ? party().mp.street : null;
  },

  /** party-feature streetLabel: a member in a space is in it, not on PARTY_<id>. */
  labelFor(tsid) {
    // G363: a party space is an instance (groups/party.js 560, 661 instances_create('party_space')),
    // and getLoadingInfo sends an instance no hub_name (location.js 3311): no 'Party Locations' line.
    const solo = partySpaceForStreet(tsid);
    if (solo) return { street: solo.label, hub: '', hubId: '108' };
    if (!MP_SPACE_STREET_RE.test(String(tsid || ''))) return null;
    const p = party();
    const label = p?.mp?.street === tsid ? space()?.label : '';
    return { street: label || 'A Party Space', hub: '', hubId: '108' };
  },

  /** Another player's Glitch: the creator's Kick out <name> in the space (main.js:3730-3739). */
  verbOverride(target, engine) {
    if (kickGuard || !mp || !isMp(engine) || target?.classId !== 'pc_remote' || !target.playerId) return null;
    const p = party();
    const verb = kickVerb({ me: mp.client.me?.id, space: p?.mp || null, onSpaceStreet: mpOnSpace(engine), target: { id: target.playerId, name: target.label } });
    if (!verb) return null;
    kickGuard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      kickGuard = false;
    }
    return [...base.filter((v) => v.id !== verb.id), verb];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== 'party_space_kick' || !mp || !target?.playerId) return null;
    const id = target.playerId;
    const name = target.label || 'them';
    engine.prompt?.({
      modal: true,
      text: MP_PARTY_TEXT.kickConfirm(name),
      choices: [{ label: MP_PARTY_TEXT.kickYes, value: true }, { label: MP_PARTY_TEXT.kickNo, value: false }],
      onChoice: (v) => {
        if (v !== true) return;
        if (!mp.client.send('party_space_kick', { id })) engine.toast(MP_PARTY_TEXT.offline);
        note(engine, `kick:${id}`);
      },
    });
    return true;
  },

  /** #1964: while croaking inside a live Party Space, record party.returnTo as fallback if it ends in Hell. */
  partyResurrectContext(engine) {
    if (!insideLiveParty(engine)) return null;
    const p = party();
    if (p) p.croakedInside = true;
    return { returnTo: wayBack(p) };
  },

  /** #1964: resurrecting from Hell returns straight into the Party Space if it is still alive. */
  reenterLiveParty(engine) {
    const p = party();
    if (!p?.croakedInside || !partyAlive(p) || !space()) {
      if (p) p.croakedInside = false;
      return null;
    }
    p.croakedInside = false;
    enterParty(engine);
    return true;
  },

  /** QA / tests. */
  _state() {
    return { record, demo, stacks: stacks.length, guests: guests.length, atm: Boolean(atm), booster: Boolean(booster), mp: mp ? { inParty: mp.inParty, pending: mp.pending } : null };
  },
};
