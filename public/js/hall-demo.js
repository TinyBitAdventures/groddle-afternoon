/**
 * The group hall solo demo (lane hallon, Austin 2026-12-07: "a SOLO DEMO so Austin can explore
 * everything without an account"). Group halls are online only (G331): their rows come from the
 * realtime server, the hall's room, cabinet, shop and open house from the site. On a solo page with
 * ?halldemo= this module stands in for both, in this page only: you are the founder of the "Zebra
 * Club", which owns Archimedes Acres's Group Hall (job 692), and the hall features run their own
 * online code against the stand-ins (hallLive, hallClient, hallSite). Nothing here is ever saved,
 * nothing reaches a server, and it never runs online (js/game-mode.js: the online page strips its
 * query string before any module loads).
 *
 * The link: /play/?autostart=1&fresh=1&questoffer=off&halldemo=<stage>
 * - stage: built (the hall finished, its first upgrade not started; the default) | build (the hall
 *   mid-build: claimed, its second phase half done) | garden (the Community Garden under way) |
 *   clubhouse (the garden built: the clubhouse) | mining (the Mining Area under way) | mansion
 *   (both built: the mansion).
 * - &hallopen=1: an open house on (42 minutes left).
 * - &hallstart=lot (default: Archimedes Acres, at the lot and the members' shop) | street (the hall's
 *   street, by its signpost) | machine (the Community Machine Room) | room (the hall room, gone into
 *   from the lot by the lot building's Enter, lane hallobby: you stand by its left door) | library
 *   (the hall street at the Bookcase and charter wall; with &halllib=built, inside the Library's reading
 *   room) | shrine (beside the group's shrine; its states &hallshrine=, js/hall-shrine-demo.js). A build
 *   stage always starts at the lot.
 * - &halllib= (lane library408, I408): the hall's Library project: none (default: not started, its row
 *   offered) | build (under way: the timber build stage beside the hall) | built (the Library Annex in
 *   place of the Bookcase, and its reading room).
 * - &hallrole=admin (default: the founder) | officer | member | outsider (not in the group) | visitor
 *   (not in the group, an open house on: the way anyone sees the hall then).
 * - &hallgroup=public (default) | request | private: who can join the group, for its sign (I1226).
 * - Stage 3 (lane hallident, js/hall-extras-demo.js): ?halldemo=bank (the hall room, by the vault) |
 *   pool (the machine room, by the hopper) | crest (the lot, the crest on the sign and its picker): the
 *   hall built, stage 3 on; &hallstart= still moves you.
 */

import { GAME_MODE, MULTIPLAYER } from './game-mode.js?v=3c344dd8';
import { HALL_MOMENT_LIVE, hallRoomWithout } from './group-hall-social.js?v=6dc4a4b1';
import { HALL_LAMP, LIBRARY_KIT } from './group-hall-furniture.js?v=c772d853';
import { freeOf } from './hall-free-box.js?v=9a795c32';
import { demoGuestCall, demoGuestCard } from './hall-guestbook-demo.js?v=6975c26c';
import { mayTune, normalizeRadio, partyPick } from './birthday-party.js?v=2505079e';
import { arrangeOnlyChange } from './home-steward.js?v=c6cb8afc';
import { HALL_STREET_JOBS } from './group-hall-street.js?v=22ed396c';
import { HALL_SHRINE_SPOTS } from './group-hall-shrine.js?v=67b64d35';

/** The demo's hall: Archimedes Acres's (692) unless &halljob= names another built hall (lane libfind). Live: setHallDemo changes it. */
export const HALL_DEMO_DEFAULT_JOB = '692';
export let HALL_DEMO_JOB = HALL_DEMO_DEFAULT_JOB;
export const HALL_DEMO_GROUP = Object.freeze({ id: 1, name: 'Zebra Club' });
export const HALL_DEMO_STAGES = Object.freeze(['built', 'build', 'garden', 'clubhouse', 'mining', 'mansion']);
export const HALL_DEMO_STARTS = Object.freeze(['lot', 'street', 'machine', 'room', 'library', 'shrine']);
/** Stage 3's demo states (lane hallident) and where each starts. */
export const HALL_DEMO_EXTRAS = Object.freeze({ bank: 'room', pool: 'machine', crest: 'lot' });
/** The Library's demo states (&halllib=, lane library408). */
export const HALL_DEMO_LIBRARY = Object.freeze(['none', 'build', 'built']);

/** Where each start puts you (screen px on the street, as streetdemo's streetx/streety). */
export const HALL_DEMO_SPOTS = Object.freeze({
  lot: { tsid: 'GLI32N0F1UD114O', x: 3250, y: 914 },
  street: { tsid: 'GA51318ODPB2UF7', x: 230, y: 560 },
  machine: { tsid: 'GHALLROOM00692', x: 1222, y: 550 },
  // At the lot, whose building leads into the hall room by its left door (lane hallobby): the demo goes in from here.
  room: { tsid: 'GLI32N0F1UD114O', x: 3250, y: 914 },
  // #1432: beside Archimedes Acres's Bookcase / Library Annex on the flat lower-right terrace (world x 2480 -> screen 5480).
  library: { tsid: 'GA51318ODPB2UF7', x: 5250, y: 940 },
  // Beside the group's shrine (js/group-hall-shrine.js HALL_SHRINE_SPOTS 692, world x 1300; lane hallshrine).
  shrine: { tsid: 'GA51318ODPB2UF7', x: 4130, y: 950 },
});

/**
 * Lane libfind: the starts on another hall's streets (&halljob=), screen px as HALL_DEMO_SPOTS: its lot street
 * where the way out lands, its street where you arrive, its Hall Room's machine room, by its Bookcase (toward its
 * charter wall), and beside its shrine.
 */
const LIBRARY_START_REACH = 250;
export function hallDemoSpots(job) {
  const j = String(job || HALL_DEMO_DEFAULT_JOB);
  const hall = HALL_STREET_JOBS[j];
  if (j === HALL_DEMO_DEFAULT_JOB || !hall?.layout || !hall.inside || !hall.lotOut) return HALL_DEMO_SPOTS;
  const B = { l: -3000, t: -1000 };
  const L = hall.layout;
  const lot = { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y };
  const at = (x, y) => ({ tsid: hall.tsid, x: Math.round(x - B.l), y: Math.round(y - B.t) });
  const shrine = HALL_SHRINE_SPOTS[j];
  return Object.freeze({
    lot,
    street: { tsid: hall.tsid, x: hall.inside.x, y: hall.inside.y },
    machine: { tsid: `GHALLROOM${j.padStart(5, '0')}`, x: 1222, y: 550 },
    room: lot,
    // Toward the charter from the Bookcase, at most LIBRARY_START_REACH px (meadow-1's charter stands on the hall's other side).
    library: L.charter && L.bookcase ? at(L.bookcase.x + Math.max(-LIBRARY_START_REACH, Math.min(LIBRARY_START_REACH, (L.charter.x - L.bookcase.x) / 2)), Math.min(L.charter.y, L.bookcase.y) - 20) : { tsid: hall.tsid, x: hall.inside.x, y: hall.inside.y },
    shrine: shrine ? at(shrine.x + 120, shrine.nearY - 20) : { tsid: hall.tsid, x: hall.inside.x, y: hall.inside.y },
  });
}

const one = (v, list, dflt) => (list.includes(String(v || '')) ? String(v) : dflt);

/** The demo this page asks for, or null (online, or no ?halldemo=). */
export function hallDemoFrom(search = globalThis.location?.search || '', mode = GAME_MODE) {
  if (mode === MULTIPLAYER) return null;
  let q;
  try {
    q = new URLSearchParams(search || '');
  } catch {
    return null;
  }
  if (!q.has('halldemo')) return null;
  // Stage 3: a demo state of its own, or &hallextras=1 with any other stage ('on').
  const extras = Object.hasOwn(HALL_DEMO_EXTRAS, String(q.get('halldemo') || '')) ? String(q.get('halldemo')) : q.get('hallextras') === '1' ? 'on' : '';
  const stage = one(q.get('halldemo'), HALL_DEMO_STAGES, 'built');
  const start = stage === 'build' ? 'lot' : one(q.get('hallstart'), HALL_DEMO_STARTS, HALL_DEMO_EXTRAS[extras] || 'lot');
  // steward (Nudgery III): a member the group does not let decorate, who has learned Steward and may arrange.
  const asked = one(q.get('hallrole'), ['admin', 'officer', 'member', 'steward', 'outsider', 'visitor'], 'admin');
  const visitor = asked === 'visitor' || asked === 'outsider';
  // &hallopening=1: the grand opening (street-jobs-feature grandOpening): the hall finished before the moment went live.
  const library = stage === 'build' ? 'none' : one(q.get('halllib'), HALL_DEMO_LIBRARY, 'none');
  // Lane libfind: &halljob=<job> runs the demo on another built hall (its lot, its street, its Bookcase).
  const job = HALL_STREET_JOBS[String(q.get('halljob') || '')]?.layout ? String(q.get('halljob')) : HALL_DEMO_DEFAULT_JOB;
  // I1226: &hallgroup= who can join the demo's group (public unless asked), for the sign's words.
  const groupMode = one(q.get('hallgroup'), ['public', 'request', 'private'], 'public');
  return Object.freeze({ ...(groupMode === 'public' ? {} : { groupMode }), job, stage, start, extras, library, role: visitor || asked === 'steward' ? 'member' : asked, steward: asked === 'steward', visitor, open: asked === 'visitor' || q.get('hallopen') === '1', opening: q.get('hallopening') === '1', at: hallDemoSpots(job)[start] });
}

let config = hallDemoFrom();
HALL_DEMO_JOB = config?.job || HALL_DEMO_DEFAULT_JOB;

/** The demo running on this page, or null. */
export const hallDemo = () => config;

/** Tests: run the demo as asked by `search` (null: none). */
export function setHallDemo(search) {
  config = search == null ? null : hallDemoFrom(search, 'solo');
  HALL_DEMO_JOB = config?.job || HALL_DEMO_DEFAULT_JOB;
  world = null;
  return config;
}

/** The hall features' "online": the real game online, or the demo. */
export const hallLive = (engine) => engine?.mode === MULTIPLAYER || Boolean(config);

/** How far the demo's group has built its hall up (js/group-hall-upgrades.js levels). */
export function hallDemoLevel(stage = config?.stage) {
  return stage === 'clubhouse' || stage === 'mining' ? 1 : stage === 'mansion' ? 2 : 0;
}

/* ------------------------------------------------------------------ */
/* The demo's world (this page only)                                   */
/* ------------------------------------------------------------------ */

const ME = Object.freeze({ id: 1, name: 'You' });
const PEOPLE = Object.freeze([
  { id: 1, name: 'You' },
  { id: 2, name: 'Mabbie Grendel' },
  { id: 3, name: 'Tinker Pot' },
  { id: 4, name: 'Ollo Fennel' },
]);

let world = null;

function freshWorld() {
  const role = config?.role || 'admin';
  const now = Date.now();
  return {
    rev: 3,
    // The hall's own look and furniture (js/group-hall-style.js, js/group-hall-furniture.js), with a
    // rug and a chair from the members' homes.
    decor: {
      placed: [
        // Today's room (geo 2: 150 px wall segments, home-decor.js fitPlacements), clear of its three doors
        // (lane hallobby: the left end, the middle at 750, the right end), and of the vault and the cabinet by the
        // left end (lane hallfixtures: 211 and 372, group-hall-social.js hallFixtureDefaults).
        { id: 1, classTsid: 'hall_furniture_banner', x: 985, y: 620, plat: 'bookshelf' },
        { id: 2, classTsid: 'hall_furniture_lectern', x: 490, y: 620, plat: 'bookshelf' },
        { id: 3, classTsid: 'furniture_rug', x: 1000, y: 620 },
        { id: 4, classTsid: 'hall_furniture_table', x: 1000, y: 620, plat: 'front' },
        { id: 5, classTsid: 'furniture_chair', x: 610, y: 620, plat: 'bookshelf' },
        { id: 6, classTsid: 'hall_furniture_bench', x: 530, y: 620, plat: 'front' },
        { id: 7, classTsid: 'hall_furniture_plinth', x: 875, y: 620, plat: 'bookshelf' },
        { id: 8, classTsid: 'hall_furniture_coat_stand', x: 1240, y: 620, plat: 'bookshelf' },
      ],
      nextId: 9,
      geo: 2,
      place: 'hall',
      storage: { furniture_chair: 2, [HALL_LAMP]: 1 },
    },
    cabinet: [{ classTsid: 'cherry', count: 12 }, { classTsid: 'plank', count: 30 }, { classTsid: 'meat', count: 8 }],
    boxes: [
      { uid: 1, class: 'cherry', stock: 40, price: 4, income: 0, stocker: PEOPLE[2], slip: 'Picked this morning, all from the one tree. Take a few for the walk.' },
      { uid: 2, class: 'plank', stock: 12, price: 25, income: 75, stocker: ME },
      { uid: 3, class: 'beryl', stock: 6, price: 40, income: 0, stocker: PEOPLE[1], pays: 'bank' },
      { uid: 4, class: '', stock: 0, price: 0, income: 0, stocker: null },
    ],
    members: PEOPLE.map((p) => ({ ...p, role: p.id === 1 ? role : p.id === 2 ? (role === 'admin' ? 'officer' : 'admin') : 'member', decorate: p.id === 3 })),
    // I948: the Hall Radio as the realtime server keeps it (hall_radio.go), stopped until somebody chooses.
    radio: normalizeRadio(),
    openUntil: config?.open ? now + 42 * 60000 : 0,
    started: { garden: config?.stage === 'garden' || hallDemoLevel() >= 1, mining: config?.stage === 'mining' || hallDemoLevel() >= 2, library: config?.library === 'build' || config?.library === 'built' },
    // The Library's reading room (lane library408): its own decor, its kit of library pieces (the site's
    // HallSocial::LIBRARY_KIT) not yet placed.
    library: { rev: 0, decor: null },
  };
}

const W = () => (world ||= freshWorld());
const myRow = () => W().members.find((m) => m.id === ME.id);
const lead = () => myRow().role === 'admin' || myRow().role === 'officer';
const decorates = () => lead() || myRow().decorate === true;
const clone = (v) => JSON.parse(JSON.stringify(v));

/** The site's group list row for the demo's group (groups-feature myGroupList). */
export function hallDemoGroups() {
  if (!config) return null;
  if (config.visitor) return [];
  const me = myRow();
  return [{ id: HALL_DEMO_GROUP.id, name: HALL_DEMO_GROUP.name, role: me.role, decorate: decorates(), hall: config.stage === 'build' ? null : { job: HALL_DEMO_JOB }, members: W().members.map((m) => ({ ...m })) }];
}

/** The open houses on now ({ job, group, name, until }). */
export function hallDemoOpen() {
  if (!config || !(W().openUntil > Date.now())) return [];
  return [{ job: HALL_DEMO_JOB, group: HALL_DEMO_GROUP.id, name: HALL_DEMO_GROUP.name, until: W().openUntil }];
}

function boxJson(b) {
  const mine = b.stocker?.id === ME.id;
  return { uid: b.uid, class: b.class, stock: b.stock, price: b.price, selling: Boolean(b.class && b.stock > 0 && b.price > 0), stocker: b.stocker ? { ...b.stocker } : null, mine, ...(mine ? { income: b.income } : {}), ...freeOf({ cls: b.class, stock: b.stock, price: b.price, free: b.free, today: (b.free || 0) - (b.had || 0) }), ...(b.slip && b.stock > 0 && b.price > 0 ? { slip: b.slip } : {}), ...(config?.extras ? { pays: b.pays === 'bank' ? 'bank' : 'stocker' } : {}) };
}

function hallAnswer() {
  const w = W();
  const me = myRow();
  return {
    group: { ...HALL_DEMO_GROUP },
    job: HALL_DEMO_JOB,
    member: !config?.visitor,
    role: config?.visitor ? null : me.role,
    decorate: !config?.visitor && decorates(),
    arrange: !config?.visitor && (decorates() || config?.steward === true),
    lead: !config?.visitor && lead(),
    rev: w.rev,
    share: !config?.visitor && decorates(),
    decor: clone(w.decor),
    library: config?.visitor ? null : { rev: w.library.rev, decor: w.library.decor ? clone(w.library.decor) : { placed: [], storage: { ...LIBRARY_KIT }, fresh: true } },
    cabinet: clone(w.cabinet),
    boxes: w.boxes.map(boxJson),
    gives: 5,
    slips: 140,
    guestbook: demoGuestCard(!config?.visitor),
    radio: true,
    about: config?.groupMode === 'private' ? null : { text: 'We grow gardens, brew odd drinks and wear stripes on Saturdays. New players are welcome.', mode: config?.groupMode || 'public', members: w.members.length },
    open: w.openUntil > Date.now() ? { until: w.openUntil } : null,
  };
}

const refuse = (message, status = 403, data = null) => Object.assign(new Error(message), { status, code: 'hall_demo', data });

/** What a hall's decor holds: pieces standing in it and its own store (the site's HallSocial::holdings). */
export function decorHoldings(decor) {
  const out = {};
  for (const p of decor?.placed || []) if (p?.classTsid) out[p.classTsid] = (out[p.classTsid] || 0) + 1;
  for (const [cls, n] of Object.entries(decor?.storage || {})) if (Number(n) > 0) out[cls] = (out[cls] || 0) + Math.floor(Number(n));
  return out;
}

/** The site's rule for a hall decor change: holdings may rise (from a pack) but never fall. */
export function decorChange(before, after) {
  const a = decorHoldings(before);
  const b = decorHoldings(after);
  const gave = {};
  for (const cls of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (b[cls] || 0) - (a[cls] || 0);
    if (d < 0) return { ok: false };
    if (d > 0) gave[cls] = d;
  }
  return { ok: true, gave };
}

/** I660: a change that takes one `take` out of the other room's store (the site's HallSocial::decorate `take`). */
async function demoTake(site, gid, { rev, decor, room, take, otherRev }) {
  const w = W();
  const lib = room === 'library';
  const libNow = () => w.library.decor || { placed: [], storage: { ...LIBRARY_KIT }, fresh: true };
  const left = Number(otherRev) === (lib ? w.rev : w.library.rev) ? hallRoomWithout(lib ? w.decor : libNow(), take) : null;
  if (!left) throw refuse('Someone else changed the hall. Have another look.', 409, { decor: clone(lib ? libNow() : w.decor), rev: lib ? w.library.rev : w.rev });
  const was = clone(lib ? libNow() : w.decor);
  const mine = { ...was, storage: { ...was.storage, [take]: (was.storage?.[take] || 0) + 1 } };
  if (lib) w.library.decor = mine;
  else w.decor = mine;
  const a = await site.decor(gid, { rev, decor, room });
  if (lib) Object.assign(w, { decor: left, rev: w.rev + 1 });
  else Object.assign(w.library, { decor: left, rev: w.library.rev + 1 });
  return { ...a, other: { room: lib ? 'hall' : 'library', rev: lib ? w.rev : w.library.rev, decor: clone(left) } };
}

/** The site's routes for the demo (the shape of group-hall-social-feature's siteApi). */
export function hallDemoSite() {
  return {
    async hall() {
      return hallAnswer();
    },
    async decor(gid, { rev, decor, room, take = '', otherRev = 0 }) {
      if (take) return demoTake(this, gid, { rev, decor, room, take, otherRev });
      const w = W();
      // Nudgery III (the site's HallSocial::arrangeOnly): a Steward who may not decorate only arranges.
      const steward = !decorates() && config?.steward === true && !config?.visitor;
      if (!decorates() && !steward) throw refuse('Only members the group lets decorate can change the hall.');
      if (steward && !arrangeOnlyChange(room === 'library' ? w.library.decor || { placed: [], storage: { ...LIBRARY_KIT } } : w.decor, decor)) {
        throw refuse('Arranging only moves what is already in the hall. Placing, picking up and the walls are for the members the group lets decorate.');
      }
      if (room === 'library') {
        const was = w.library.decor || { placed: [], storage: { ...LIBRARY_KIT } };
        if (Number(rev) !== w.library.rev) throw refuse('Someone else changed the hall. Have another look.', 409, { decor: clone(was), rev: w.library.rev });
        const change = decorChange(was, decor);
        if (!change.ok) throw refuse('That belongs to the hall.');
        w.library.decor = clone(decor);
        w.library.rev += 1;
        return { status: 'saved', rev: w.library.rev, decor: clone(decor), gave: change.gave, got: {} };
      }
      if (Number(rev) !== w.rev) throw refuse('Someone else changed the hall. Have another look.', 409, { decor: clone(w.decor), rev: w.rev });
      const change = decorChange(w.decor, decor);
      if (!change.ok) throw refuse('That belongs to the hall.');
      w.decor = clone(decor);
      w.rev += 1;
      return { status: 'saved', rev: w.rev, decor: clone(w.decor), gave: change.gave, got: {} };
    },
    async open() {
      if (!lead()) throw refuse("Only the group's administrator and officers can open the hall.");
      W().openUntil = Date.now() + 60 * 60000;
      return { open: { until: W().openUntil }, announced: true };
    },
    async close() {
      if (!lead()) throw refuse("Only the group's administrator and officers can open the hall.");
      W().openUntil = 0;
      return { open: null };
    },
    guestbook: (_gid, path, opts) => demoGuestCall(path, opts, { group: { ...HALL_DEMO_GROUP }, member: !config?.visitor, lead: !config?.visitor && lead() }),
    /** I845: a report of a slip goes nowhere from the demo. */
    reportSlip: async () => ({ status: 'reported' }),
    async price(_gid, uid, price, free = 0, slip = null) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!b || b.stocker?.id !== ME.id) throw refuse("That box is another member's.");
      b.price = Number(price) || 0;
      b.free = b.price ? 0 : Number(free) || 0;
      b.slip = b.price ? slip ?? b.slip ?? '' : '';
      return { box: boxJson(b) };
    },
    async stock(_gid, uid, { class: cls, n }) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!decorates()) throw refuse('Only members the group lets decorate can stock the shop.');
      if (!b || (b.stocker && b.stocker.id !== ME.id)) throw refuse("That box is another member's.");
      if (b.class && b.class !== cls) throw refuse('That box holds something else.');
      if (!b.stock) b.slip = '';
      b.class = cls;
      b.stock += Number(n) || 0;
      b.stocker = { ...ME };
      return { n: Number(n) || 0, box: boxJson(b) };
    },
    async take(_gid, uid, { n }) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!b || b.stocker?.id !== ME.id) throw refuse("That box is another member's.");
      const k = Math.min(b.stock, Number(n) || 0);
      b.stock -= k;
      // As the site (HallSocial take, #1256): taking the last one out pays the takings waiting and frees the box.
      const currants = b.stock ? 0 : b.income;
      if (!b.stock) Object.assign(b, { class: '', price: 0, stocker: null, income: 0 });
      return { n: k, box: boxJson(b), ...(currants ? { currants } : {}) };
    },
    // #1256: as the site's HallSocial::boxRelease (the administrator or an officer, another member's box).
    async release(_gid, uid) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!lead()) throw refuse("Only the group's administrator and officers can release a member's box.", 403);
      if (!b || !b.stocker) throw refuse('That box is free already.');
      if (b.stocker.id === ME.id) throw refuse('That box is yours: take its things out or collect its takings.');
      const out = { status: 'released', uid: b.uid, stocker: b.stocker.id, items: b.class && b.stock ? { [b.class]: b.stock } : {}, currants: b.income || 0 };
      Object.assign(b, { class: '', stock: 0, price: 0, income: 0, stocker: null, pays: 'stocker' });
      return { ...out, boxes: W().boxes.map(boxJson) };
    },
    async collect(_gid, uid) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!b || b.stocker?.id !== ME.id) throw refuse("That box is another member's.");
      const currants = b.income;
      b.income = 0;
      if (!b.stock) Object.assign(b, { class: '', price: 0, stocker: null });
      return { status: 'collected', currants };
    },
    async role(_gid, uid, body) {
      const m = W().members.find((x) => x.id === Number(uid));
      if (!m) throw refuse('No such member.', 404);
      if (body?.role) m.role = body.role;
      if (typeof body?.decorate === 'boolean') m.decorate = body.decorate;
      return { member: { ...m } };
    },
    /** Stage 3 (hall-extras.js): where this box's takings go, its stocker's choice. */
    async pays(_gid, uid, to) {
      const b = W().boxes.find((x) => x.uid === Number(uid));
      if (!b || b.stocker?.id !== ME.id) throw refuse("That box is another member's.");
      b.pays = to === 'bank' ? 'bank' : 'stocker';
      return { uid: b.uid, pays: b.pays };
    },
    async upgrade(_gid, key) {
      if (!lead()) throw refuse("Only the group's administrator and officers start the hall's projects.");
      W().started[key] = true;
      return { status: 'started', key };
    },
  };
}

/** Whether upgrade `key` has been started by the founder or an officer (the server's started flag). */
export const hallDemoStarted = (key) => Boolean(config && W().started[key]);

/** Mark upgrade `key` started (the demo site's upgrade route did). */
export function hallDemoStart(key) {
  if (config) W().started[key] = true;
}

/* ------------------------------------------------------------------ */
/* The realtime server, as far as the hall features ask it             */
/* ------------------------------------------------------------------ */

let client = null;

/** Stage 3 (js/hall-extras-demo.js): where a sale from a box paying the bank goes. */
let takings = null;
export function setHallDemoTakings(fn) {
  takings = typeof fn === 'function' ? fn : null;
}

/** A realtime client stand-in: always online, answering the hall's own frames. */
export function hallDemoClient() {
  if (!config) return null;
  if (client) return client;
  const handlers = new Map();
  const emit = (evt, msg) => {
    for (const fn of handlers.get(evt) || []) {
      try { fn(msg); } catch (err) { console.warn('hall demo', evt, err); }
    }
  };
  const later = (evt, msg) => setTimeout(() => emit(evt, msg), 120);
  client = {
    demo: true,
    state: 'online',
    me: { ...ME, halls: true, hallExtras: Boolean(config?.extras) },
    street: '',
    wanted: '',
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => handlers.set(evt, (handlers.get(evt) || []).filter((f) => f !== fn));
    },
    join() {},
    send(t, body = {}) {
      const w = W();
      if (t === 'hall_cabinet_move') {
        const cls = String(body.class || '');
        const n = Math.max(1, Math.floor(Number(body.n) || 0));
        const row = w.cabinet.find((r) => r.classTsid === cls);
        if (body.kind === 'take') {
          if (!row || row.count < n) return later('msg:hall_cabinet_moved', { op: body.op, status: 'refused', why: 'short', text: "The cabinet doesn't have that many." });
          row.count -= n;
          if (!row.count) w.cabinet.splice(w.cabinet.indexOf(row), 1);
        } else if (row) row.count += n;
        else w.cabinet.push({ classTsid: cls, count: n });
        return later('msg:hall_cabinet_moved', { op: body.op, status: 'settled', kind: body.kind, class: cls, n, contents: clone(w.cabinet) });
      }
      if (t === 'hall_sdb_buy') {
        const b = w.boxes.find((x) => x.uid === Number(body.uid));
        const n = Math.max(1, Math.floor(Number(body.count) || 0));
        if (!b || !b.class || b.stock < n) return later('msg:hall_sdb_bought', { op: body.op, status: 'refused', why: 'stock', text: 'That box is empty.' });
        b.stock -= n;
        if (body.free) b.had = (b.had || 0) + n;
        if (b.pays === 'bank' && config?.extras && takings) takings(b, n * b.price, `${n} ${b.class}`);
        else b.income += n * b.price;
        const sold = { op: body.op, status: 'settled', uid: b.uid, class: b.class, n, total: n * b.price, stock: b.stock, ...(body.free ? { free: true, today: Math.max(0, (b.free || 0) - b.had) } : {}) };
        // "soldout" (Austin 2026-12-13), as the site's HallSocial buy: the last one bought pays its stocker the
        // takings at once (the demo keeps no other purse) and the box is free.
        if (!b.stock) Object.assign(b, { class: '', price: 0, income: 0, stocker: null, pays: 'stocker' });
        return later('msg:hall_sdb_bought', sold);
      }
      // I948, as hall_radio.go: what the radio plays, the wait between two changes, and an officer's lock.
      const led = !config?.visitor && lead();
      const tell = () => later('msg:hall_radio', { job: HALL_DEMO_JOB, radio: { ...w.radio, now: Date.now() } });
      const refused = (why, text) => later('msg:hall_radio_refused', { job: HALL_DEMO_JOB, why, text });
      if (t === 'hall_radio_here') return tell();
      if (t === 'hall_radio') {
        const ok = mayTune(w.radio, { keeper: led, lastAt: w.radioTuned });
        if (!ok.ok) return refused(ok.why, ok.text);
        const pick = partyPick(body.pick) || w.radio.pick;
        if (body.on && !pick) return refused('pick', "The radio can't play that.");
        w.radioTuned = Date.now();
        w.radio = { ...w.radio, on: body.on === true, pick, by: ME.name, ...(body.on ? { at: Date.now() } : {}) };
        return tell();
      }
      if (t === 'hall_radio_lock') {
        if (!led) return refused('lock', "Only the group's administrator or an officer can lock the radio.");
        w.radio = { ...w.radio, locked: body.locked === true, lockedBy: body.locked ? ME.name : '' };
        return tell();
      }
      return undefined;
    },
  };
  return client;
}

/* ------------------------------------------------------------------ */
/* The hall's projects (street-jobs-feature's rows)                    */
/* ------------------------------------------------------------------ */

const half = (cls) => {
  const got = {};
  for (const r of cls?.requirements || []) if (Number(r.group || 1) === 1) got[r.id] = Math.floor((Number(r.num) || 0) / 2);
  return got;
};

/**
 * The server's project rows for the demo's hall and its upgrades (the wire shape of
 * street-jobs-mp.js rowFromServer), from the merged catalog. `now` in ms.
 */
export function hallDemoRows(catalog, now = Date.now()) {
  if (!config || !catalog?.jobs) return {};
  const stage = config.stage;
  const group = { ...HALL_DEMO_GROUP };
  const top = [{ id: 2, name: 'Mabbie Grendel', cost: 5200 }, { id: 1, name: 'You', cost: 3100 }, { id: 3, name: 'Tinker Pot', cost: 1400 }];
  const day = 24 * 3600 * 1000;
  const rows = {};
  const hall = catalog.jobs[HALL_DEMO_JOB];
  if (stage === 'build') {
    const phase = Math.max(0, (hall?.phases?.length || 1) - 1);
    rows[HALL_DEMO_JOB] = { phase, got: half(catalog.classes?.[hall?.phases?.[phase]?.classTsid]), mine: {}, started: now - 3 * 3600 * 1000, top, count: 3, hall: { claim: 10000, minutes: 180, claimed: true, owned: false, until: now + 95 * 60000, by: { ...ME }, group } };
    return rows;
  }
  rows[HALL_DEMO_JOB] = { phase: Math.max(0, (hall?.phases?.length || 1) - 1), done: config.opening ? HALL_MOMENT_LIVE - 2 * day : now - 6 * day, top, count: 3, hall: { claim: 10000, minutes: 180, claimed: true, owned: true, by: { ...ME }, group } };
  const level = hallDemoLevel(stage);
  const keys = ['garden', 'mining'];
  keys.forEach((key, i) => {
    const id = `hall${HALL_DEMO_JOB}-${key}`;
    const job = catalog.jobs[id];
    if (!job) return;
    if (level > i) rows[id] = { phase: 0, done: now - (2 - i) * day, started: now - (3 - i) * day, top, count: 3, begun: true };
    else if (stage === key) rows[id] = { phase: 0, got: half(catalog.classes?.[job.phases?.[0]?.classTsid]), mine: {}, started: now - 3600 * 1000, top, count: 2, begun: true };
    else if (level === i) rows[id] = { phase: 0, got: {}, mine: {}, begun: hallDemoStarted(key) };
  });
  // The Library (lane library408): beside the hall, offered at any level (&halllib=).
  const lib = `hall${HALL_DEMO_JOB}-library`;
  const libJob = catalog.jobs[lib];
  if (libJob && config.library === 'built') rows[lib] = { phase: 0, done: now - day, started: now - 2 * day, top, count: 3, begun: true };
  else if (libJob && (config.library === 'build' || hallDemoStarted('library'))) rows[lib] = { phase: 0, got: half(catalog.classes?.[libJob.phases?.[0]?.classTsid]), mine: {}, started: now - 3600 * 1000, top, count: 2, begun: true };
  else if (libJob) rows[lib] = { phase: 0, got: {}, mine: {}, begun: false };
  return rows;
}
