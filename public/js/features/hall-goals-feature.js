/**
 * Group hall goals, stage 2B (lane hallgoals, 2026-12-08; ours, inventions hall-giants-request and
 * hall-mystery-seed). The rules and words are js/hall-goals.js; the realtime server owns and keeps
 * the progress (groddle-afternoon-server hall_goals.go); the site shows it on the group page
 * (src/HallGoals.php) and counts the requests fulfilled on the hall's charter.
 *
 * - The Giant's Request board stands on the hall street beside the charter wall: Tiny Speck's notice
 *   board, its notes filling up with the request. Read it for the week's ask, how far along it is
 *   and who helped; Help brings things (the ledger takes them; the pack gives them up only once the
 *   server says they were taken) or says which verb counts. Verbs count anywhere: what you do while
 *   the request is open is reported (the game's badge counters, onEvent), a few at a time.
 * - The mystery seed: once the Community Garden is built, a dug plot beside it. Plant the group's
 *   seed there, then Water, Fertilize and Sing to it each stage; four stages and it is ready to
 *   Harvest. Every member who tended it gets a share of the fruit by mail.
 * - Rewards: a hall_goal_reward is applied once (favor with the Giant, mood), remembered in this
 *   feature's save slice, and acknowledged after the save that holds it.
 * - The group card (groups-feature): this week's request and the seed under a hall's group
 *   (groupHallExtras).
 *
 * Off unless the hall work is on and the goals are (js/hall-goals.js hallGoalsOn: the server's word
 * online, &hallgoals=1 or the hall demo solo).
 *
 * QA (solo, the hall demo, a made-up server in this page):
 *   ?autostart=1&questoffer=off&halldemo=garden&hallstart=street&hallreq=new|half|done&hallcap=on|full|off
 *   &hallseed=none|planted|sprout|sapling|young|ready|harvested, &hallgoalsopen=board|seed opens the panel.
 *   Canvas data: hallGoals (on|off), hallGoalsReq (id total/target done), hallGoalsSeed (stage or none),
 *   hallGoalsAt (board x,y|seed x,y in the street's world px), hallGoalsLast (the last thing done).
 */

import { countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { keptLeaves, keptWhy } from '../kept-items.js?v=83bb7337';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { floorYAt } from '../group-hall-lot.js?v=69600f67';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { mountNoteView, closeNoteView } from '../note-view.js?v=8406cba4';
import { SNAP_TEXT, appendSnapRichText } from '../snap-links.js?v=c4348ddc';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { greyWaitingVerbs } from '../street-objects.js?v=0bbcfd29';
import { answerWaitMs } from '../online-request.js?v=5fa7a635';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { HALL_STREET_JOBS, hallOwnerOf, hallStreetJob } from '../group-hall-street.js?v=22ed396c';
import { HALL_DEMO_GROUP, HALL_DEMO_JOB, hallDemo, hallDemoLevel } from '../hall-demo.js?v=511b27f6';
import {
  GOAL_PLACES_BY_HAND,
  HALL_BOARD_NOTES_MAX,
  HALL_BOARD_NOTE_MAX_CHARS,
  HALL_GOALS_TEXT,
  HALL_MOTIONS_MAX,
  HALL_MOTIONS_OPEN_MAX,
  HALL_MOTION_BODY_MAX,
  HALL_MOTION_DURATIONS,
  HALL_MOTION_OPTIONS_MAX,
  HALL_MOTION_OPTIONS_MIN,
  HALL_MOTION_OPTION_MAX,
  HALL_MOTION_TITLE_MAX,
  REQUEST_ACTS,
  REQUEST_BY_ID,
  SEED_KINDS,
  SEED_PLOT_ART,
  SEED_READY,
  SEED_TENDS,
  SEED_TEND_IDS,
  actIncrement,
  boardArt,
  canDeleteHallBoardNote,
  cleanHallBoardNote,
  cleanHallMotionBody,
  cleanHallMotionOptions,
  cleanHallMotionTitle,
  gameWeek,
  giantName,
  giveRange,
  goalPlacesFrom,
  goalsFrom,
  hallGoalsOn,
  hallMotionResultSummary,
  inWords,
  normalizeHallBoardNotes,
  normalizeHallMotions,
  pickRequest,
  requestAsk,
  requestCap,
  requestCapLine,
  requestCapMax,
  requestTarget,
  seedArt,
  seedShare,
  setHallGoals,
  stageTended,
  tendsLeft,
} from '../hall-goals.js?v=6f2fb5d8';

export const HALL_GOALS_FEATURE_ID = 'hall-goals';
const BOARD_CLASS = 'hall_request_board';
const SEED_CLASS = 'hall_mystery_seed';

/** Act reports: sent at most every few seconds, a held remainder tried again later. */
const FLUSH_MS = 3000;
const BACKOFF_MS = 60000;
const QUEUE_MAX = 200;
const APPLIED_KEEP = 60;

let goals = new Map(); // group id -> js/hall-goals.js goalsFrom
let client = null;
let offs = [];
let synced = new Set(); // groups asked for on this connection
let syncAt = 0;
let pieces = null; // { job, group, board: { root, art, target, x, y }, seed: { root, art, target, x, y } }
let queue = new Map(); // group id -> act increments waiting
let inflight = new Map(); // group id -> n sent
let flushAt = 0;
let gives = new Map(); // op -> { group, cls, n }
let capTold = new Set(); // #1548: `${group}:${week}` whose cap a dropped act report has said once
let applied = []; // reward ids applied (the save slice)
let applying = new Set();
let last = '';
let demo = null; // QA: the made-up server
let testClient = null;
let testNotesApi = null;
let testMotionsApi = null;
let boardNotesCache = new Map(); // group id -> { notes, max, maxChars, canPost }
let boardMotionsCache = new Map(); // group id -> normalizeHallMotions(...)
let motionsFetchedFor = new Set(); // group ids fetched on this street visit (#1465 open-vote flag)
let demoBoardNotes = null; // solo ?halldemo= in-memory board notes
let demoBoardMotions = null; // solo ?halldemo= in-memory board motions
let activeBoardPanel = null; // currently mounted board modal hooks for live realtime refreshes
let engineRef = null;
/**
 * #1549: a seed verb sent (a tend as its bar ends, a plant, a harvest) and the server's answer not in
 * yet: { group, timer }. Its rows show greyed with the busy line until it lands (js/street-objects.js
 * greyWaitingVerbs, as #586 a street tree's), and an open menu is drawn again then (seedMenuAgain).
 * R26: it waits as long as the server says an answer may take (js/online-request.js answerWaitMs).
 */
let seedWait = null;

function isGroupLead(engine, groupId) {
  if (demo) return true;
  const list = engine?.query?.('myGroupList', engine);
  const row = Array.isArray(list) ? list.find((g) => Number(g?.id) === Number(groupId)) : null;
  return row?.role === 'admin' || row?.role === 'officer';
}

function demoNotesStore() {
  if (!demoBoardNotes) {
    let nextId = 3;
    const rows = [
      { id: 1, body: 'Welcome to the Group Hall! Check the Machine Room hopper if you need planks or fuel.', author: { id: 2, name: 'Mabbie Grendel' }, at: new Date(Date.now() - 3600e3 * 5).toISOString(), canDelete: true },
      { id: 2, body: 'Garden watering party tonight at dusk!', author: { id: 3, name: 'Tinker Pot' }, at: new Date(Date.now() - 3600e3).toISOString(), canDelete: true },
    ];
    const snap = () => ({
      notes: rows.map((r) => ({ ...r, author: { ...r.author } })),
      max: HALL_BOARD_NOTES_MAX,
      maxChars: HALL_BOARD_NOTE_MAX_CHARS,
      canPost: true,
    });
    demoBoardNotes = {
      async hallBoardNotes() { return snap(); },
      async postHallBoardNote(_gid, rawBody) {
        const body = cleanHallBoardNote(rawBody);
        if (!body) throw new Error(HALL_GOALS_TEXT.notesEmptyError);
        if (rows.length >= HALL_BOARD_NOTES_MAX) throw new Error(HALL_GOALS_TEXT.notesFull);
        const note = { id: nextId++, body, author: { id: 1, name: 'You' }, at: new Date().toISOString(), canDelete: true };
        rows.unshift(note);
        return { note, ...snap() };
      },
      async deleteHallBoardNote(_gid, noteId) {
        const idx = rows.findIndex((r) => r.id === Number(noteId));
        if (idx >= 0) rows.splice(idx, 1);
        return { deleted: Number(noteId), ...snap() };
      },
    };
  }
  return demoBoardNotes;
}

function boardNotesApi(engine) {
  if (testNotesApi) return testNotesApi;
  if (demo) return demoNotesStore();
  if (!mp(engine)) return null;
  const acc = engine?.query?.('hallBooksAccount', engine);
  return acc && typeof acc.hallBoardNotes === 'function' ? acc : null;
}

async function fetchBoardNotes(engine, groupId) {
  const api = boardNotesApi(engine);
  if (!api || !groupId) return boardNotesCache.get(groupId) || normalizeHallBoardNotes({});
  try {
    const raw = await api.hallBoardNotes(groupId);
    const norm = normalizeHallBoardNotes(raw);
    boardNotesCache.set(groupId, norm);
    return norm;
  } catch {
    return boardNotesCache.get(groupId) || normalizeHallBoardNotes({});
  }
}

function demoMotionsStore() {
  if (!demoBoardMotions) {
    let nextId = 3;
    const now = Date.now();
    const rows = [
      {
        id: 1,
        title: 'Adopt the Hall Bylaws?',
        body: 'Formalize our shared cabinet rules and weekly event schedule in the Hall Library.',
        options: ['Yes', 'No', 'Abstain'],
        tallies: [3, 1, 0],
        myVote: null,
        status: 'open',
        author: { id: 2, name: 'Mabbie Grendel' },
        at: new Date(now - 3600e3 * 4).toISOString(),
        closesAt: new Date(now + 3600e3 * 68).toISOString(),
        closedAt: null,
        closedBy: null,
        canClose: true,
        canDelete: true,
      },
      {
        id: 2,
        title: 'Weekly social night?',
        body: 'Pick the best evening for our open house and garden watering party.',
        options: ['Friday evening', 'Saturday afternoon', 'Sunday brunch'],
        tallies: [5, 2, 1],
        myVote: 0,
        status: 'closed',
        author: { id: 3, name: 'Tinker Pot' },
        at: new Date(now - 86400e3 * 5).toISOString(),
        closesAt: null,
        closedAt: new Date(now - 86400e3 * 2).toISOString(),
        closedBy: { id: 2, name: 'Mabbie Grendel' },
        canClose: false,
        canDelete: true,
      },
    ];
    const snap = () => {
      const ordered = [...rows].sort((a, b) => {
        const ao = a.status === 'open' ? 0 : 1;
        const bo = b.status === 'open' ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return Date.parse(b.at) - Date.parse(a.at) || b.id - a.id;
      });
      const motions = ordered.map((m) => ({
        ...m,
        options: [...m.options],
        tallies: [...m.tallies],
        totalVotes: m.tallies.reduce((s, n) => s + n, 0),
        myVotes: [...(m.myVotes || [])],
        canSetMulti: m.status === 'open' && m.canClose === true && m.tallies.every((n) => !n),
        author: { ...m.author },
        closedBy: m.closedBy ? { ...m.closedBy } : null,
      }));
      return {
        motions,
        openCount: motions.filter((m) => m.status === 'open').length,
        max: HALL_MOTIONS_MAX,
        maxOpen: HALL_MOTIONS_OPEN_MAX,
        maxTitleChars: HALL_MOTION_TITLE_MAX,
        maxBodyChars: HALL_MOTION_BODY_MAX,
        maxOptionChars: HALL_MOTION_OPTION_MAX,
        maxOptions: HALL_MOTION_OPTIONS_MAX,
        canPropose: true,
        canMulti: true,
      };
    };
    demoBoardMotions = {
      async hallBoardMotions() { return snap(); },
      async createHallBoardMotion(_gid, payload = {}) {
        const title = cleanHallMotionTitle(payload?.title);
        if (!title) throw new Error(HALL_GOALS_TEXT.motionsTitleError);
        const options = cleanHallMotionOptions(payload?.options);
        if (options.length < HALL_MOTION_OPTIONS_MIN || options.length > HALL_MOTION_OPTIONS_MAX) {
          throw new Error(HALL_GOALS_TEXT.motionsOptionsError);
        }
        if (rows.length >= HALL_MOTIONS_MAX) throw new Error(HALL_GOALS_TEXT.motionsFull);
        if (rows.filter((m) => m.status === 'open').length >= HALL_MOTIONS_OPEN_MAX) {
          throw new Error(HALL_GOALS_TEXT.motionsOpenFull);
        }
        const hours = HALL_MOTION_DURATIONS.includes(Number(payload?.durationHours)) ? Number(payload.durationHours) : 0;
        const t = Date.now();
        const motion = {
          id: nextId++,
          title,
          body: cleanHallMotionBody(payload?.body),
          options,
          tallies: options.map(() => 0),
          myVote: null,
          multi: payload?.multi === true,
          voters: 0,
          myVotes: [],
          status: 'open',
          author: { id: 1, name: 'You' },
          at: new Date(t).toISOString(),
          closesAt: hours > 0 ? new Date(t + hours * 3600e3).toISOString() : null,
          closedAt: null,
          closedBy: null,
          canClose: true,
          canDelete: true,
        };
        rows.unshift(motion);
        return { motion, ...snap() };
      },
      async setHallBoardMotionMulti(_gid, motionId, multi) {
        const m = rows.find((r) => r.id === Number(motionId));
        if (m && m.status === 'open' && m.tallies.every((n) => !n)) Object.assign(m, { multi: multi === true, voters: 0, myVotes: [], myVote: null });
        return snap();
      },
      async voteHallBoardMotion(_gid, motionId, choice, on) {
        const m = rows.find((r) => r.id === Number(motionId));
        if (!m || m.status !== 'open') throw new Error('Voting on that motion has already closed.');
        const idx = Number(choice);
        if (!Number.isInteger(idx) || idx < 0 || idx >= m.options.length) throw new Error('Pick one of the listed choices.');
        if (m.multi) {
          const had = m.myVotes.includes(idx);
          if (had !== (on !== false)) {
            const voted = m.myVotes.length > 0;
            m.myVotes = had ? m.myVotes.filter((n) => n !== idx) : [...m.myVotes, idx];
            m.tallies[idx] += had ? -1 : 1;
            m.voters += Number(m.myVotes.length > 0) - Number(voted);
          }
          return { motion: { ...m }, ...snap() };
        }
        if (m.myVote !== null && m.myVote !== idx && m.tallies[m.myVote] > 0) m.tallies[m.myVote] -= 1;
        if (m.myVote !== idx) {
          m.tallies[idx] = (m.tallies[idx] || 0) + 1;
          m.myVote = idx;
        }
        return { motion: { ...m }, ...snap() };
      },
      async closeHallBoardMotion(_gid, motionId) {
        const m = rows.find((r) => r.id === Number(motionId));
        if (m && m.status === 'open') {
          m.status = 'closed';
          m.closedAt = new Date().toISOString();
          m.closedBy = { id: 1, name: 'You' };
          m.canClose = false;
        }
        return { motion: m ? { ...m } : null, ...snap() };
      },
      async deleteHallBoardMotion(_gid, motionId) {
        const idx = rows.findIndex((r) => r.id === Number(motionId));
        if (idx >= 0) rows.splice(idx, 1);
        return { deleted: Number(motionId), ...snap() };
      },
    };
  }
  return demoBoardMotions;
}

function boardMotionsApi(engine) {
  if (testMotionsApi) return testMotionsApi;
  if (demo) return demoMotionsStore();
  if (!mp(engine)) return null;
  const acc = engine?.query?.('hallBooksAccount', engine);
  return acc && typeof acc.hallBoardMotions === 'function' ? acc : null;
}

async function fetchBoardMotions(engine, groupId) {
  const api = boardMotionsApi(engine);
  if (!api || !groupId) return boardMotionsCache.get(groupId) || normalizeHallMotions({});
  try {
    const raw = await api.hallBoardMotions(groupId);
    const norm = normalizeHallMotions(raw);
    boardMotionsCache.set(groupId, norm);
    return norm;
  } catch {
    return boardMotionsCache.get(groupId) || normalizeHallMotions({});
  }
}

const mp = (engine) => engine?.mode === 'multiplayer';

function myId(engine) {
  if (demo) return 1;
  return Number(client?.me?.id || globalThis.GRODDLE_MP_BOOT?.player?.id) || 0;
}

function publish(engine) {
  const g = pieces ? goals.get(pieces.group) : null;
  engine?.setData?.('hallGoals', hallGoalsOn() ? 'on' : 'off');
  engine?.setData?.('hallGoalsReq', g?.req ? `${g.req.id} ${g.req.total}/${g.req.target}${g.req.done ? ' done' : ''}` : '');
  engine?.setData?.('hallGoalsSeed', g ? (g.seed ? String(g.seed.stage) : g.canPlant ? 'plot' : 'none') : '');
  engine?.setData?.('hallGoalsAt', pieces ? `${Math.round(pieces.board.x)},${Math.round(pieces.board.y)}|${pieces.seed ? `${Math.round(pieces.seed.x)},${Math.round(pieces.seed.y)}` : ''}` : '');
  engine?.setData?.('hallGoalsLast', last);
}

function tell(engine, line, ms = 3200) {
  engine?.toast?.(line, ms);
  engine?.pushActivity?.(line);
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

/** The realtime client (or the demo's), its handlers on once. */
function attach(engine) {
  const c = demo || testClient || (mp(engine) ? engine.query?.('realtimeClient') : null);
  if (!c || c === client) return client;
  for (const off of offs) off?.();
  client = c;
  synced = new Set();
  offs = [
    c.on('hello', () => {
      synced = new Set();
      inflight = new Map();
      seedWaitDone(engine);
      syncAll(engine);
    }),
    c.on('msg:hall_goals', (msg) => heard(engine, msg)),
    c.on('msg:hall_goal_said', (msg) => said(engine, msg)),
    c.on('msg:hall_goal_reward', (msg) => reward(engine, msg)),
    c.on('msg:hall_board_motions', (msg) => {
      const gid = Number(msg?.group) || (pieces ? pieces.group : 0);
      if (!gid) return;
      fetchBoardMotions(engine, gid).then((fresh) => {
        if (activeBoardPanel && activeBoardPanel.groupId === gid) {
          activeBoardPanel.updateMotions(fresh);
        }
        redraw(engine);
      });
    }),
  ];
  syncAll(engine);
  return client;
}

/** Your groups with a hall (the site's list), or the demo's. */
function hallGroups(engine) {
  if (demo) return [{ id: HALL_DEMO_GROUP.id, name: HALL_DEMO_GROUP.name, hall: { job: HALL_DEMO_JOB } }];
  const list = engine.query?.('myGroupList', engine);
  return Array.isArray(list) ? list.filter((g) => g?.hall?.job && Number(g.id) > 0) : [];
}

/** A group's name from your group list (or the demo's), or '' when unknown (#1308). */
function groupNameOf(engine, groupId) {
  const id = Number(groupId) || 0;
  if (!id) return '';
  if (demo && id === HALL_DEMO_GROUP.id) return String(HALL_DEMO_GROUP.name || '').trim();
  const list = engine?.query?.('myGroupList', engine);
  if (Array.isArray(list)) {
    const found = list.find((g) => Number(g?.id) === id);
    if (found?.name) return String(found.name).trim();
  }
  return '';
}

/** Ask the server for each hall group's goals not yet asked on this connection. */
function syncAll(engine) {
  if (!client || client.state !== 'online') return;
  for (const g of hallGroups(engine)) {
    const id = Number(g.id);
    if (synced.has(id)) continue;
    if (client.send('hall_goals_sync', { group: id }) !== false) synced.add(id);
  }
  syncAt = Date.now();
}

function heard(engine, msg) {
  const id = Number(msg?.group) || 0;
  if (!id) return;
  if (msg.on === false) {
    goals.delete(id);
    if (!demo && goals.size === 0) setHallGoals(false);
    redraw(engine);
    return;
  }
  setHallGoals(true);
  const was = goals.get(id);
  const g = goalsFrom(msg);
  goals.set(id, g);
  if (was?.seed && g.seed && g.seed.stage > was.seed.stage) tell(engine, HALL_GOALS_TEXT.grew(g.seed.stage, groupNameOf(engine, id)));
  if (seedWait?.group === id) seedWaitDone();
  redraw(engine);
  menusAgain(engine);
  // #1634: an open Groups window shows the request on the group's row; draw it again with the news.
  engine?.query?.('groupsRender', engine);
}

/** #1549: the seed verb's wait is over (answered, refused, the connection again, or too long). */
function seedWaitDone(engine = null) {
  if (!seedWait) return;
  clearTimeout(seedWait.timer);
  seedWait = null;
  if (engine) menusAgain(engine);
}

/** #1549: a seed verb sent for this group: its rows wait on the answer. */
function seedWaitFor(engine, group) {
  if (seedWait) clearTimeout(seedWait.timer);
  const timer = setTimeout(() => {
    if (seedWait?.timer === timer) seedWaitDone(engine);
  }, answerWaitMs(client));
  timer?.unref?.();
  seedWait = { group, timer };
}

/**
 * #1549 (#476/#586 for street trees): a verb menu open on the board or the seed is drawn again from
 * the goals now (game.js refreshVerbMenu redraws only a menu on that target whose rows changed, and
 * lights its first usable row when it stops waiting).
 */
function menusAgain(engine) {
  if (!pieces || !engine?.refreshVerbMenu) return;
  for (const p of [pieces.seed, pieces.board]) if (p?.target) engine.refreshVerbMenu(p.target);
}

/** #1549: a seed verb to the server; sent, its rows wait on the answer. */
function seedSend(engine, group, t, body) {
  if (!client) return;
  if (client.send(t, body) !== false) seedWaitFor(engine, group);
}

/**
 * #1549: the seed's rows the server decides (Plant, Water, Fertilize, Sing to, Harvest; not examine)
 * greyed with the busy line while a seed verb waits on its answer, marked waiting so the menu lights
 * no row and takes no choice until it lands (js/ui/verb-menu.js verbMenuWaiting).
 */
function seedWaiting(verbs) {
  if (!seedWait || seedWait.group !== pieces?.group) return verbs;
  return greyWaitingVerbs(verbs, (v) => v.id !== 'hall_seed_look') || verbs;
}

function said(engine, msg) {
  const what = String(msg?.what || '');
  const group = Number(msg?.group) || 0;
  if (what === 'add') {
    const sent = inflight.get(group) || 0;
    inflight.delete(group);
    const got = msg.ok ? Math.max(0, Number(msg.n) || 0) : 0;
    const back = Math.max(0, sent - got);
    // #1548: past your share (cut, or none left) the rest is dropped, and the cap said once a week.
    const capped = msg.why === 'cap' || (msg.ok && msg.capped === true);
    if (capped) {
      queue.delete(group);
      const key = `${group}:${goals.get(group)?.week?.n || 0}`;
      if (!capTold.has(key) && msg.text) {
        capTold.add(key);
        tell(engine, String(msg.text), 4200);
      }
    } else if (back && msg.why !== 'done' && msg.why !== 'not_that' && msg.why !== 'member' && msg.why !== 'hall') {
      queue.set(group, Math.min(QUEUE_MAX, (queue.get(group) || 0) + back));
      flushAt = Date.now() + (msg.why === 'pace' || got < sent ? BACKOFF_MS : FLUSH_MS);
    }
    last = `add:${got}`;
  } else if (what === 'give') {
    const op = String(msg.op || '');
    const g = gives.get(op);
    gives.delete(op);
    // #1548: the server may have cut it to your share: only what it took (its n) leaves the pack.
    const took = Math.floor(Number(msg.n));
    if (g && msg.ok) {
      gave(engine, op, Number.isFinite(took) && took > 0 ? { ...g, n: Math.min(g.n, took) } : g);
      if (msg.capped === true && msg.text) tell(engine, String(msg.text), 4200);
    } else if (g) tell(engine, String(msg.text || HALL_GOALS_TEXT.members));
    last = `give:${msg.ok ? 'ok' : msg.why || 'no'}`;
  } else if (what === 'plant') {
    // #1549: refused, no new goals follow; taken, the goals that follow end the wait (heard).
    if (!msg.ok && seedWait?.group === group) seedWaitDone();
    tell(engine, msg.ok ? HALL_GOALS_TEXT.planted : String(msg.text || ''));
    last = `plant:${msg.ok ? 'ok' : msg.why}`;
  } else if (what === 'tend') {
    const t = SEED_TENDS[msg.verb];
    // #1549: the server took it: this player's mark is on the copy here now, so the menu never offers
    // that tend again before the goals that follow land (hall_goals.go tend: said, then tell).
    const s = goals.get(group)?.seed;
    const me = myId(engine);
    if (msg.ok && t && s && me && !(s.tends?.[msg.verb] || []).includes(me)) s.tends = { ...s.tends, [msg.verb]: [...(s.tends?.[msg.verb] || []), me] };
    if (seedWait?.group === group) seedWaitDone();
    tell(engine, msg.ok && t ? HALL_GOALS_TEXT.tended(t.done) : String(msg.text || ''));
    last = `tend:${msg.verb}:${msg.ok ? 'ok' : msg.why}`;
  } else if (what === 'harvest') {
    if (!msg.ok && seedWait?.group === group) seedWaitDone();
    const kind = SEED_KINDS[msg.kind];
    if (msg.ok && kind) tell(engine, HALL_GOALS_TEXT.harvested(kind.label), 4200);
    else if (!msg.ok) tell(engine, String(msg.text || ''));
    last = `harvest:${msg.ok ? 'ok' : msg.why}`;
  }
  publish(engine);
  if (what === 'plant' || what === 'tend' || what === 'harvest') menusAgain(engine);
}

/** A give the ledger took: the things leave the pack now, once (the receipt marks the spend applied). */
function gave(engine, op, g) {
  if (demo) {
    tell(engine, HALL_GOALS_TEXT.gave(g.n, g.one, g.many));
    return;
  }
  if (engine.query?.('ledgerReceipt', op, engine) === false) return; // applied already
  removeItem(engine.inv, g.cls, Math.min(g.n, countItem(engine.inv, g.cls)));
  engine.refreshPack?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  engine.save?.();
  tell(engine, HALL_GOALS_TEXT.gave(g.n, g.one, g.many));
}

async function persist(engine) {
  engine.save?.();
  if (demo || !mp(engine)) return true;
  return savedThrough(saveStore);
}

/** A reward: favor with the Giant and mood, applied once; the items come by mail. Acked after the save holding it. */
async function reward(engine, msg) {
  const id = String(msg?.id || '');
  if (!/^hg[rs]-[0-9a-z-]{1,64}$/.test(id) || applying.has(id)) return;
  if (applied.includes(id)) {
    if (await persist(engine)) client?.send('hall_goal_ack', { id });
    return;
  }
  applying.add(id);
  const pc = engine.pc;
  const favor = Math.max(0, Math.floor(Number(msg.favor) || 0));
  const mood = Math.max(0, Math.floor(Number(msg.mood) || 0));
  const giant = String(msg.giant || '');
  if (pc) {
    if (mood) gainMetabolic(pc, 'mood', mood);
    if (favor && giant && typeof pc.addGiantFavor === 'function') pc.addGiantFavor(giant === 'tii' ? 'ti' : giant, favor);
  }
  applied = [...applied, id].slice(-APPLIED_KEEP);
  const groupName = groupNameOf(engine, msg.group);
  if (msg.kind === 'seed') {
    const it = Array.isArray(msg.items) ? msg.items[0] : null;
    const kind = Object.values(SEED_KINDS).find((k) => k.fruit === it?.c);
    if (it && kind) tell(engine, HALL_GOALS_TEXT.share(Number(it.n) || 0, kind.one, kind.many, groupName), 4200);
  } else {
    tell(engine, `${HALL_GOALS_TEXT.rewardTitle} ${HALL_GOALS_TEXT.rewardBody(giant, groupName)} ${HALL_GOALS_TEXT.rewardMail}`, 5200);
  }
  last = `reward:${id}`;
  publish(engine);
  const ok = await persist(engine);
  applying.delete(id);
  if (ok) client?.send('hall_goal_ack', { id });
}

/** onEvent: a counter that counts toward an open act request is queued for its group. */
function counted(engine, counter, amount) {
  for (const [group, g] of goals) {
    if (!g.req || g.req.done || !g.req.def.act) continue;
    if (requestCap(g.req)?.left === 0) continue; // #1548: your share is full until the cap lifts
    const n = actIncrement(g.req.def, counter, amount);
    if (n > 0) {
      queue.set(group, Math.min(QUEUE_MAX, (queue.get(group) || 0) + n));
      if (!flushAt) flushAt = Date.now() + FLUSH_MS;
    }
  }
}

function flush(now) {
  if (!client || client.state !== 'online' || !flushAt || now < flushAt) return;
  flushAt = 0;
  for (const [group, n] of queue) {
    const g = goals.get(group);
    if (!n || !g?.req?.def.act || inflight.has(group)) continue;
    const cap = requestCap(g.req);
    const send = Math.min(n, 100, cap ? Math.max(1, cap.left) : 100); // #1548: no more than your share left
    if (client.send('hall_req_add', { group, act: g.req.def.act, n: send }) === false) {
      flushAt = now + BACKOFF_MS;
      continue;
    }
    inflight.set(group, send);
    queue.set(group, n - send);
    if (n - send > 0) flushAt = now + FLUSH_MS;
  }
}

// ---------------------------------------------------------------------------
// The board and the seed on the hall street
// ---------------------------------------------------------------------------

/** Where the board and the seed stand on hall job's street (world px), or null. */
export function goalPlaces(job) {
  return GOAL_PLACES_BY_HAND[job] || goalPlacesFrom(HALL_STREET_JOBS[job]?.layout) || null;
}

function hallGroupOf(engine, job) {
  // The demo's group owns every hall street here (QA looks at each one's board and seed).
  if (demo) return HALL_DEMO_GROUP.id;
  // #1171: the server's row comes only on the lot street; a member's groups list says it after a teleport too.
  return Number(hallOwnerOf(engine, job)?.group?.id) || 0;
}

function clearPieces(engine) {
  if (!pieces) return;
  for (const p of [pieces.board, pieces.seed]) {
    if (!p) continue;
    if (p.target) engine?.unregister?.(p.target);
    if (p.root && !p.root.destroyed) p.root.destroy({ children: true });
  }
  pieces = null;
}

function sprite(engine, art) {
  // The 1x file draws at its own size (an @3x one at its 1x size, js/textures.js); never sized before it loads.
  const s = new engine.PIXI.Sprite(textureFromUrl(art.url));
  s.x = -art.w / 2;
  s.y = -art.h;
  s._artUrl = art.url;
  return s;
}

function setArt(engine, piece, art) {
  if (!piece || piece.art?._artUrl === art.url) return;
  if (piece.art) piece.art.destroy();
  piece.art = sprite(engine, art);
  piece.root.addChildAt(piece.art, 0);
  piece.root._worldHitW = art.w;
  piece.root._worldHitH = art.h;
}

/**
 * #1465 (I529): visible flag pinned to the top-right corner of the Group Hall bulletin board
 * whenever at least one group vote is open, so members spot it even when a Giant's Request is active.
 */
function syncVoteFlag(engine, board, openCount) {
  if (!board?.root || board.root.destroyed) return;
  const n = Math.max(0, Math.floor(Number(openCount) || 0));
  if (n <= 0) {
    if (board.voteFlag) {
      if (!board.voteFlag.destroyed) board.voteFlag.destroy({ children: true });
      board.voteFlag = null;
    }
    return;
  }
  const label = HALL_GOALS_TEXT.voteOpenFlag(n);
  if (board.voteFlag && !board.voteFlag.destroyed && board.voteFlag._label === label) return;
  if (board.voteFlag && !board.voteFlag.destroyed) board.voteFlag.destroy({ children: true });
  board.voteFlag = null;
  const PIXI = engine?.PIXI;
  if (!PIXI?.Container || !PIXI?.Graphics || !PIXI?.Text) return;
  const flag = new PIXI.Container();
  flag.label = 'hall-board-vote-flag';
  flag._label = label;
  const text = makeWorldLabel(PIXI, {
    text: label,
    style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 11, fontWeight: '700', fill: 0xffffff, padding: 2 },
  });
  text.anchor?.set?.(0.5, 0.5);
  const padX = 9;
  const w = Math.max(66, Math.round((text.width || label.length * 6.5) + padX * 2));
  const h = 22;
  const bg = new PIXI.Graphics();
  if (typeof bg.roundRect === 'function') {
    bg.roundRect(-w / 2, -h / 2, w, h, 11).fill({ color: 0x5b3fa6, alpha: 0.96 }).stroke({ color: 0xf4c44e, width: 2 });
  }
  flag.addChild(bg, text);
  const hitW = Number(board.root._worldHitW) || 140;
  const hitH = Number(board.root._worldHitH) || 120;
  flag.x = Math.round(hitW / 2 - w / 2 + 10);
  flag.y = Math.round(-hitH + 4);
  board.root.addChild(flag);
  board.voteFlag = flag;
}

/** The board and the seed for this hall street, drawn from the group's goals (none until the server answers). */
function redraw(engine) {
  engine = engine || engineRef;
  if (!engine) return;
  const job = hallStreetJob(engine.streetTsid);
  const group = job ? hallGroupOf(engine, job) : 0;
  const g = group ? goals.get(group) : null;
  if (!job || !g || !hallGoalsOn() || engine.transientInstance?.()) {
    clearPieces(engine);
    publish(engine);
    return;
  }
  if (!pieces || pieces.job !== job) spawn(engine, job, group);
  if (!pieces) return;
  if (group && !motionsFetchedFor.has(group) && boardMotionsApi(engine)) {
    motionsFetchedFor.add(group);
    fetchBoardMotions(engine, group).then((fresh) => {
      if (pieces?.group === group && (fresh?.openCount || 0) > 0) redraw(engine);
    });
  }
  const openVotes = boardMotionsCache.get(group)?.openCount || 0;
  const voteSuffix = openVotes > 0 ? ` · ${HALL_GOALS_TEXT.voteOpenFlag(openVotes)}` : '';
  const req = g.req;
  if (req) {
    setArt(engine, pieces.board, boardArt(req.total, req.target, Boolean(req.done)));
    pieces.board.target.label = HALL_GOALS_TEXT.title(req.giant);
    pieces.board.target.subtitle = (req.done ? HALL_GOALS_TEXT.done(req.giant) : `${requestAsk(req.def, req.target)} · ${HALL_GOALS_TEXT.progress(req.total, req.target)}`) + voteSuffix;
  } else {
    const cached = boardNotesCache.get(group);
    const count = cached?.notes?.length || 0;
    setArt(engine, pieces.board, boardArt(count, 10, false));
    pieces.board.target.label = HALL_GOALS_TEXT.bulletinTitle;
    pieces.board.target.subtitle = (count ? HALL_GOALS_TEXT.notesCount(count, cached?.max || HALL_BOARD_NOTES_MAX) : HALL_GOALS_TEXT.notesHeading) + voteSuffix;
  }
  syncVoteFlag(engine, pieces.board, openVotes);
  // The seed: its stage's art, the dug plot to plant in, or nothing without a garden.
  const showSeed = g.seed || g.garden;
  if (showSeed && !pieces.seed) pieces.seed = spawnSeed(engine, job);
  if (!showSeed && pieces.seed) {
    engine.unregister?.(pieces.seed.target);
    pieces.seed.root.destroy({ children: true });
    pieces.seed = null;
  }
  if (pieces.seed) {
    setArt(engine, pieces.seed, g.seed ? seedArt(g.seed.stage, g.seed.kind) : SEED_PLOT_ART);
    const t = pieces.seed.target;
    t.label = g.seed ? HALL_GOALS_TEXT.seed : HALL_GOALS_TEXT.seedPlot;
    t.subtitle = g.seed ? HALL_GOALS_TEXT.seedSub(g.seed.stage) : g.canPlant ? HALL_GOALS_TEXT.seedPlotSub : HALL_GOALS_TEXT.plantedWeek;
  }
  publish(engine);
}

let bounds = {};

function at(engine, p) {
  const b = bounds;
  const dx = -(Number(b.l) || 0);
  const dy = -(Number(b.t) || 0);
  return { x: p.x + dx, y: floorYAt(engine.platforms, p.x + dx, p.y + dy), dx, dy };
}

function spawn(engine, job, group) {
  clearPieces(engine);
  const place = goalPlaces(job);
  if (!engine.PIXI || !engine.entityLayer || !place) return;
  const b = at(engine, place.board);
  const root = new engine.PIXI.Container();
  root.label = 'hall-request-board';
  root.x = b.x;
  root.y = b.y;
  root.zIndex = itemZ('furniture_bookcase');
  engine.entityLayer.addChild(root);
  const board = { root, art: null, x: b.x - b.dx, y: b.y - b.dy };
  board.target = engine.register({ featureId: HALL_GOALS_FEATURE_ID, classId: BOARD_CLASS, label: HALL_GOALS_TEXT.board, subtitle: '', sprite: root, hallGoal: 'board' });
  pieces = { job, group, board, seed: null };
  setArt(engine, board, boardArt(0, 1));
}

function spawnSeed(engine, job) {
  const place = goalPlaces(job);
  const s = at(engine, place.seed);
  const root = new engine.PIXI.Container();
  root.label = 'hall-mystery-seed';
  root.x = s.x;
  root.y = s.y;
  root.zIndex = itemZ('trant_bean');
  engine.entityLayer.addChild(root);
  const seed = { root, art: null, x: s.x - s.dx, y: s.y - s.dy };
  seed.target = engine.register({ featureId: HALL_GOALS_FEATURE_ID, classId: SEED_CLASS, label: HALL_GOALS_TEXT.seed, subtitle: '', sprite: root, hallGoal: 'seed' });
  return seed;
}

// ---------------------------------------------------------------------------
// The board's panel
// ---------------------------------------------------------------------------

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

const STYLE_ID = 'hall-goals-style';
const CSS = `
.note-view .hall-goal-card { width: min(520px, 94vw); }
.note-view .hall-goal-head { display: flex; gap: var(--sp-5); align-items: center; }
.note-view .hall-goal-head img { width: 56px; height: 56px; }
.note-view .hall-goal-bar { height: 14px; border-radius: 7px; background: var(--c-cream-91); overflow: hidden; margin: var(--sp-4) 0 var(--sp-2); }
.note-view .hall-goal-bar span { display: block; height: 100%; background: var(--c-lime-77b); }
.note-view .hall-goal-line { margin: var(--sp-2) 0; color: var(--c-sand-44b); }
.note-view .hall-goal-cap { color: var(--c-sand-51b); }
.note-view .hall-goal-cap.is-full { color: var(--c-umber-45); font-weight: 700; }
.note-view .hall-goal-card h3 { margin: var(--sp-5) 0 var(--sp-2); font-size: var(--fs-base); color: var(--c-gold-63); letter-spacing: 0.04em; text-transform: uppercase; }
.note-view .hall-goal-card ul { margin: 0; padding-left: 1.1rem; }
.note-view .hall-goal-give { display: flex; flex-wrap: wrap; gap: var(--sp-3); align-items: center; margin-top: var(--sp-4); }
.note-view .hall-goal-give label { flex: none; }
.note-view .hall-goal-give input { flex: 1 1 4rem; width: 4rem; max-width: 6rem; }
.note-view .hall-board-divider { border: 0; border-top: 1px solid var(--c-cream-91); margin: var(--sp-5) 0 var(--sp-3); }
.note-view .hall-board-notes { list-style: none; padding: 0; margin: var(--sp-2) 0 var(--sp-4); display: grid; gap: var(--sp-3); }
.note-view .hall-board-note { border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: var(--sp-3) var(--sp-4); display: grid; gap: var(--sp-2); }
.note-view .hall-board-note-head { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-3); font-size: var(--fs-sm); color: var(--c-gold-59); }
.note-view .hall-board-note-head strong { color: var(--c-sand-33); font-style: normal; }
.note-view .hall-board-note-body { margin: 0; color: var(--c-sand-33); white-space: pre-wrap; overflow-wrap: anywhere; }
.note-view .hall-board-note-del { font: inherit; font-size: var(--fs-xs, 12px); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: transparent; color: var(--c-sand-44b); padding: 2px 8px; cursor: pointer; }
.note-view .hall-board-form { display: grid; gap: var(--sp-2); margin-top: var(--sp-3); }
.note-view .hall-board-form textarea { width: 100%; min-height: 3.4rem; resize: vertical; font: inherit; padding: var(--sp-2) var(--sp-3); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: var(--surface-bright); color: var(--c-sand-33); box-sizing: border-box; }
.note-view .hall-board-form-row { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-3); }
.note-view .hall-board-count { font-size: var(--fs-xs, 12px); color: var(--c-gold-59); }
.note-view .hall-board-tabs { display: flex; gap: var(--sp-2); border-bottom: 1px solid var(--c-gold-87b); margin: 0 0 var(--sp-4); padding-bottom: var(--sp-2); }
.note-view .hall-board-tab { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: transparent; color: var(--c-sand-44b); padding: var(--sp-2) var(--sp-4); cursor: pointer; }
.note-view .hall-board-tab.is-active { background: var(--surface-moss); border-color: var(--c-lime-77b); color: var(--c-sand-33); font-weight: 700; }
.note-view .hall-motions-list { list-style: none; padding: 0; margin: var(--sp-2) 0 var(--sp-4); display: grid; gap: var(--sp-3); }
.note-view .hall-motion-card { border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); padding: var(--sp-3) var(--sp-4); display: grid; gap: var(--sp-2); }
.note-view .hall-motion-card.is-closed { background: var(--surface-card); }
.note-view .hall-motion-title { margin: 0; font-size: var(--fs-base); color: var(--c-sand-33); font-weight: 700; overflow-wrap: anywhere; }
.note-view .hall-motion-meta { font-size: var(--fs-xs, 12px); color: var(--c-gold-59); }
.note-view .hall-motion-body { margin: 0; font-size: var(--fs-sm); color: var(--c-sand-44b); white-space: pre-wrap; overflow-wrap: anywhere; }
.note-view .hall-motion-options { display: grid; gap: var(--sp-2); margin-top: var(--sp-1); }
.note-view .hall-motion-opt { position: relative; overflow: hidden; display: flex; justify-content: space-between; align-items: center; gap: var(--sp-3); width: 100%; text-align: left; font: inherit; font-size: var(--fs-sm); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: var(--surface-card); color: var(--c-sand-33); padding: var(--sp-2) var(--sp-3); cursor: pointer; box-sizing: border-box; }
.note-view .hall-motion-opt.is-picked { border-color: var(--c-lime-77b); font-weight: 700; }
.note-view .hall-motion-opt.is-readonly { cursor: default; }
.note-view .hall-motion-opt.is-winner { border-color: var(--c-lime-77b); }
.note-view .hall-motion-opt-fill { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, var(--c-lime-77b) 24%, transparent); pointer-events: none; }
.note-view .hall-motion-opt-label, .note-view .hall-motion-opt-tally { position: relative; }
.note-view .hall-motion-opt-tally { font-size: var(--fs-xs, 12px); color: var(--c-sand-44b); white-space: nowrap; }
.note-view .hall-motion-pill { display: inline-block; margin-left: var(--sp-2); padding: 1px 6px; border-radius: var(--radius-pill, 999px); background: var(--surface-moss); font-size: var(--fs-2xs, 11px); font-weight: 700; color: var(--c-sand-33); }
.note-view .hall-motion-result { display: inline-block; align-self: start; padding: 2px 8px; border-radius: var(--radius-sm); background: var(--surface-moss); border: 1px solid var(--c-lime-77b); font-size: var(--fs-xs, 12px); font-weight: 700; color: var(--c-sand-33); }
.note-view .hall-motion-actions { display: flex; gap: var(--sp-2); justify-content: flex-end; margin-top: var(--sp-1); }
.note-view .hall-motion-actions button { font: inherit; font-size: var(--fs-xs, 12px); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: transparent; color: var(--c-sand-44b); padding: 2px 8px; cursor: pointer; }
.note-view .hall-motion-form { display: grid; gap: var(--sp-2); margin: var(--sp-2) 0 var(--sp-4); padding: var(--sp-3) var(--sp-4); border: 1px solid var(--c-gold-87b); border-radius: var(--radius-sm); background: var(--surface-bright); }
.note-view .hall-motion-form textarea { min-height: 3.2rem; }
.note-view .hall-motion-form select { font: inherit; font-size: var(--fs-sm); padding: 0.35rem 0.5rem; border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: var(--surface-card); color: var(--c-sand-33); }
.note-view .hall-motion-opt-row { display: flex; gap: var(--sp-2); align-items: center; }
.note-view .hall-motion-opt-row input { flex: 1; }
.note-view .hall-motion-opt-row button { font: inherit; font-size: var(--fs-xs, 12px); border: 1px solid var(--c-gold-83); border-radius: var(--radius-sm); background: transparent; color: var(--c-sand-44b); padding: 4px 8px; cursor: pointer; }
.note-view .hall-motion-pick-hint { font-size: var(--fs-sm); font-weight: 700; color: var(--c-sand-33); }
.note-view .hall-motion-form label.hall-motion-multi { display: flex; align-items: center; gap: var(--sp-2); min-height: 28px; cursor: pointer; }
.note-view .hall-motion-multi input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: var(--status-good); }
.note-view .hall-motion-form-foot { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-3); flex-wrap: wrap; margin-top: var(--sp-1); }
/* The card's own Bring, Post and Start buttons wear the note card's button (js/note-view.js .note-actions button), as
   Close at its foot does: they stood outside a .note-actions row, so the browser drew its plain one. */
.note-view .hall-goal-card :is(.hall-goal-give, .hall-board-form-row, .hall-motion-form-foot) > button { flex: none; font: inherit; font-size: var(--fs-base); border: 1px solid var(--c-gold-83); border-radius: var(--radius-md); padding: var(--sp-3) var(--sp-7); background: var(--surface-bright); color: var(--c-sand-33); cursor: pointer; }
.note-view .hall-goal-card :is(.hall-goal-give, .hall-board-form-row, .hall-motion-form-foot) > button.is-primary { background: var(--surface-moss); border-color: var(--c-lime-77b); font-weight: 700; }
.note-view .hall-goal-card :is(button, input):is(:disabled, [aria-disabled="true"]) { opacity: 0.5; cursor: default; }
.note-view .hall-goal-card :is(button, input, textarea, select):focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
`;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function card(kicker, title) {
  ensureStyle();
  const c = el('div', { className: 'note-card hall-goal-card' });
  c.appendChild(el('div', { className: 'note-kicker' }, kicker));
  c.appendChild(el('h2', {}, title));
  return c;
}

function bar(c, n, of) {
  const b = el('div', { className: 'hall-goal-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(of), 'aria-valuenow': String(Math.min(n, of)) });
  const fill = el('span');
  fill.style.width = `${Math.round((100 * Math.min(n, of)) / Math.max(1, of))}%`;
  b.appendChild(fill);
  c.appendChild(b);
}

function formatNoteDate(iso) {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  try {
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function renderBoardNotesSection(engine, container, groupId, payload, statusEl) {
  const data = normalizeHallBoardNotes(payload);
  const me = myId(engine);
  const lead = isGroupLead(engine, groupId);
  container.replaceChildren?.();
  if (!container.replaceChildren) container.children && (container.children.length = 0);
  const heading = el('h3', { 'data-hall-board-notes-head': '' }, `${HALL_GOALS_TEXT.notesHeading} (${data.notes.length}/${data.max})`);
  container.appendChild(heading);
  if (!data.notes.length) {
    container.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-board-notes-empty': '' }, HALL_GOALS_TEXT.notesEmpty));
  } else {
    const ul = el('ul', { className: 'hall-board-notes', 'data-hall-board-notes': '' });
    for (const note of data.notes) {
      const li = el('li', { className: 'hall-board-note', 'data-hall-board-note': String(note.id) });
      const head = el('div', { className: 'hall-board-note-head' });
      const when = formatNoteDate(note.at);
      const who = el('span', {});
      who.appendChild(el('strong', {}, note.author?.name || 'Someone'));
      if (when) who.appendChild(el('span', {}, ` · ${when}`));
      head.appendChild(who);
      if (canDeleteHallBoardNote(note, me, lead)) {
        const del = el('button', { type: 'button', className: 'hall-board-note-del', 'data-hall-board-note-del': String(note.id) }, HALL_GOALS_TEXT.notesDelete);
        del.addEventListener('click', async () => {
          const api = boardNotesApi(engine);
          if (!api) return;
          del.disabled = true;
          try {
            const res = await api.deleteHallBoardNote(groupId, note.id);
            const next = normalizeHallBoardNotes(res);
            boardNotesCache.set(groupId, next);
            if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.notesDeleted;
            renderBoardNotesSection(engine, container, groupId, next, statusEl);
            redraw(engine);
          } catch (err) {
            del.disabled = false;
            if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.notesFailed;
          }
        });
        head.appendChild(del);
      }
      li.appendChild(head);
      const bodyP = el('p', { className: 'hall-board-note-body' });
      appendSnapRichText(bodyP, note.body, { doc: document });
      li.appendChild(bodyP);
      ul.appendChild(li);
    }
    container.appendChild(ul);
  }
  if (data.canPost && boardNotesApi(engine)) {
    const full = data.notes.length >= data.max;
    const form = el('form', { className: 'hall-board-form', 'data-hall-board-form': '' });
    const ta = el('textarea', {
      maxlength: String(data.maxChars),
      placeholder: HALL_GOALS_TEXT.notesPlaceholder,
      'aria-label': HALL_GOALS_TEXT.notesPlaceholder,
      'data-hall-board-input': '',
    });
    const row = el('div', { className: 'hall-board-form-row' });
    const counter = el('span', { className: 'hall-board-count' }, `0 / ${data.maxChars}`);
    ta.addEventListener('input', () => {
      counter.textContent = `${Array.from(String(ta.value || '')).length} / ${data.maxChars}`;
    });
    const postBtn = el('button', { type: 'submit', className: 'is-primary', 'data-hall-board-post': '' }, HALL_GOALS_TEXT.notesPost);
    if (full) markOff(postBtn, HALL_GOALS_TEXT.notesFull);
    row.appendChild(counter);
    row.appendChild(postBtn);
    form.appendChild(ta);
    form.appendChild(el('div', { className: 'note-hint', 'data-snap-embed-hint': '' }, SNAP_TEXT.embedHint));
    form.appendChild(row);
    form.addEventListener('submit', async (e) => {
      e.preventDefault?.();
      if (full) return;
      const body = cleanHallBoardNote(ta.value);
      if (!body) {
        if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.notesEmptyError;
        return;
      }
      const api = boardNotesApi(engine);
      if (!api) return;
      postBtn.disabled = true;
      try {
        const res = await api.postHallBoardNote(groupId, body);
        const next = normalizeHallBoardNotes(res);
        boardNotesCache.set(groupId, next);
        if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.notesPosted;
        renderBoardNotesSection(engine, container, groupId, next, statusEl);
        redraw(engine);
      } catch (err) {
        postBtn.disabled = false;
        if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.notesFailed;
      }
    });
    container.appendChild(form);
  }
}

function clearChildren(node) {
  if (typeof node?.replaceChildren === 'function') node.replaceChildren();
  else if (node?.children) node.children.length = 0;
}

function renderMotionOptionRow(motion, idx, { interactive, isWinner, onVote }) {
  const count = motion.tallies[idx] || 0;
  const of = motion.multi ? motion.voters : motion.totalVotes; // I886: a share of the members who voted
  const pct = of > 0 ? Math.round((100 * count) / of) : 0;
  const picked = motion.multi ? motion.myVotes.includes(idx) : motion.myVote === idx;
  const tag = interactive ? 'button' : 'div';
  const classes = ['hall-motion-opt'];
  if (!interactive) classes.push('is-readonly');
  if (picked) classes.push('is-picked');
  if (isWinner) classes.push('is-winner');
  const attrs = { className: classes.join(' ') };
  if (interactive) {
    attrs.type = 'button';
    attrs['data-hall-motion-vote'] = `${motion.id}:${idx}`;
    attrs['aria-pressed'] = picked ? 'true' : 'false';
  } else {
    attrs['data-hall-motion-tally'] = `${motion.id}:${idx}`;
  }
  const row = el(tag, attrs);
  const fill = el('span', { className: 'hall-motion-opt-fill' });
  fill.style.width = `${pct}%`;
  row.appendChild(fill);
  const labelWrap = el('span', { className: 'hall-motion-opt-label' });
  labelWrap.appendChild(el('span', {}, motion.options[idx]));
  if (picked) {
    labelWrap.appendChild(el('span', { className: 'hall-motion-pill', 'data-hall-motion-my-vote': `${motion.id}:${idx}` }, HALL_GOALS_TEXT.motionsYourVote));
  }
  row.appendChild(labelWrap);
  const tallyText = motion.multi && of > 0
    ? HALL_GOALS_TEXT.motionsShare(count, of)
    : motion.totalVotes > 0
    ? `${HALL_GOALS_TEXT.motionsVotesCount(count)} (${pct}%)`
    : HALL_GOALS_TEXT.motionsVotesCount(count);
  row.appendChild(el('span', { className: 'hall-motion-opt-tally' }, tallyText));
  if (interactive && onVote) {
    row.addEventListener('click', () => onVote(idx, row, !picked));
  }
  return row;
}

const MOTION_KEEP_FOCUS = ['data-hall-motion-vote', 'data-hall-motion-title', 'data-hall-motion-body', 'data-hall-motion-opt-input', 'data-hall-motion-multi', 'data-hall-motion-duration'];

/** The section is drawn afresh after every vote, one's own or another member's: finds the control that had the keyboard, and gives it back. */
function keepMotionFocus(container) {
  const at = globalThis.document?.activeElement;
  if (!at?.getAttribute || !container?.contains?.(at)) return () => {};
  const attr = MOTION_KEEP_FOCUS.find((a) => at.hasAttribute(a));
  if (!attr) return () => {};
  const value = at.getAttribute(attr);
  const span = typeof at.selectionStart === 'number' ? [at.selectionStart, at.selectionEnd] : null;
  return () => {
    const next = container.querySelector(`[${attr}="${value}"]`);
    next?.focus({ preventScroll: true });
    if (span && next?.setSelectionRange) next.setSelectionRange(...span);
  };
}

const motionDrafts = new WeakMap(); // the board's motions section -> the motion being written in its form
const motionCalls = new WeakMap(); // the same -> the last vote sent, so quick picks answer in the order they were made

function renderBoardMotionsSection(engine, container, groupId, payload, statusEl, onUpdated) {
  const data = normalizeHallMotions(payload);
  const giveFocusBack = keepMotionFocus(container);
  clearChildren(container);
  onUpdated?.(data);

  const openList = data.motions.filter((m) => m.status === 'open');
  const closedList = data.motions.filter((m) => m.status !== 'open');

  // 1. Open Motions
  container.appendChild(el('h3', { 'data-hall-motions-open-head': '' }, `${HALL_GOALS_TEXT.motionsOpenHeading} (${openList.length}/${data.maxOpen})`));
  if (!openList.length) {
    container.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-motions-empty': '' }, HALL_GOALS_TEXT.motionsEmpty));
  } else {
    const ul = el('ul', { className: 'hall-motions-list', 'data-hall-motions-open': '' });
    for (const m of openList) {
      const li = el('li', { className: 'hall-motion-card', 'data-hall-motion': String(m.id), 'data-hall-motion-status': 'open' });
      li.appendChild(el('div', { className: 'hall-motion-title' }, m.title));
      const metaParts = [m.author?.name || 'Someone'];
      const when = formatNoteDate(m.at);
      if (when) metaParts.push(when);
      if (m.closesAt) {
        const msLeft = Date.parse(m.closesAt) - Date.now();
        if (Number.isFinite(msLeft) && msLeft > 0) metaParts.push(HALL_GOALS_TEXT.motionsClosesIn(inWords(msLeft)));
      }
      metaParts.push(m.multi ? HALL_GOALS_TEXT.motionsMembersVoted(m.voters) : HALL_GOALS_TEXT.motionsVotesCount(m.totalVotes));
      li.appendChild(el('div', { className: 'hall-motion-meta' }, metaParts.join(' · ')));
      if (m.body) li.appendChild(el('p', { className: 'hall-motion-body' }, m.body));
      if (m.multi) li.appendChild(el('div', { className: 'hall-motion-pick-hint', 'data-hall-motion-many': String(m.id) }, HALL_GOALS_TEXT.motionsMultiHint));
      const optsWrap = el('div', { className: 'hall-motion-options' });
      for (let i = 0; i < m.options.length; i += 1) {
        optsWrap.appendChild(renderMotionOptionRow(m, i, {
          interactive: Boolean(boardMotionsApi(engine)),
          isWinner: false,
          onVote: async (choiceIdx, btn, on) => {
            const api = boardMotionsApi(engine);
            if (!api) return;
            if (btn.getAttribute?.('aria-disabled') === 'true') return;
            // Off by name only: a disabled button would drop the keyboard's place.
            btn.setAttribute?.('aria-disabled', 'true');
            try {
              const before = motionCalls.get(container);
              const call = (async () => {
                await before;
                return m.multi ? api.voteHallBoardMotion(groupId, m.id, choiceIdx, on) : api.voteHallBoardMotion(groupId, m.id, choiceIdx);
              })();
              const settled = call.catch(() => {}).finally(() => { if (motionCalls.get(container) === settled) motionCalls.delete(container); });
              motionCalls.set(container, settled);
              const res = await call;
              const next = normalizeHallMotions(res);
              boardMotionsCache.set(groupId, next);
              if (statusEl) statusEl.textContent = !m.multi ? HALL_GOALS_TEXT.motionsVoted : on ? HALL_GOALS_TEXT.motionsPicked(m.options[choiceIdx]) : HALL_GOALS_TEXT.motionsUnpicked(m.options[choiceIdx]);
              renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
            } catch (err) {
              btn.removeAttribute?.('aria-disabled');
              if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
            }
          },
        }));
      }
      li.appendChild(optsWrap);
      if (m.canClose || m.canDelete) {
        const actions = el('div', { className: 'hall-motion-actions' });
        // I886: until the first vote is in, whoever can end the vote can change this.
        if (m.canSetMulti && typeof boardMotionsApi(engine)?.setHallBoardMotionMulti === 'function') {
          const manyBtn = el('button', { type: 'button', 'data-hall-motion-set-multi': String(m.id) }, m.multi ? HALL_GOALS_TEXT.motionsAllowOne : HALL_GOALS_TEXT.motionsAllowMany);
          manyBtn.addEventListener('click', async () => {
            manyBtn.disabled = true;
            try {
              const next = normalizeHallMotions(await boardMotionsApi(engine).setHallBoardMotionMulti(groupId, m.id, !m.multi));
              boardMotionsCache.set(groupId, next);
              if (statusEl) statusEl.textContent = m.multi ? HALL_GOALS_TEXT.motionsNowOne : HALL_GOALS_TEXT.motionsNowMany;
              renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
            } catch (err) {
              manyBtn.disabled = false;
              if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
            }
          });
          actions.appendChild(manyBtn);
        }
        if (m.canClose) {
          const closeBtn = el('button', { type: 'button', 'data-hall-motion-close': String(m.id) }, HALL_GOALS_TEXT.motionsCloseVote);
          closeBtn.addEventListener('click', async () => {
            const api = boardMotionsApi(engine);
            if (!api) return;
            closeBtn.disabled = true;
            try {
              const res = await api.closeHallBoardMotion(groupId, m.id);
              const next = normalizeHallMotions(res);
              boardMotionsCache.set(groupId, next);
              if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsClosed;
              renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
            } catch (err) {
              closeBtn.disabled = false;
              if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
            }
          });
          actions.appendChild(closeBtn);
        }
        if (m.canDelete) {
          const delBtn = el('button', { type: 'button', 'data-hall-motion-del': String(m.id) }, HALL_GOALS_TEXT.motionsDelete);
          delBtn.addEventListener('click', async () => {
            const api = boardMotionsApi(engine);
            if (!api) return;
            delBtn.disabled = true;
            try {
              const res = await api.deleteHallBoardMotion(groupId, m.id);
              const next = normalizeHallMotions(res);
              boardMotionsCache.set(groupId, next);
              if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsDeleted;
              renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
            } catch (err) {
              delBtn.disabled = false;
              if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
            }
          });
          actions.appendChild(delBtn);
        }
        li.appendChild(actions);
      }
      ul.appendChild(li);
    }
    container.appendChild(ul);
  }

  // 2. Propose a Motion form
  if (data.canPropose && boardMotionsApi(engine)) {
    const totalFull = data.motions.length >= data.max;
    const openFull = data.openCount >= data.maxOpen;
    container.appendChild(el('h3', {}, HALL_GOALS_TEXT.motionsProposeHeading));
    const form = el('form', { className: 'hall-motion-form', 'data-hall-motion-form': '' });
    // What is being written stays through a redraw: another member's vote used to empty the form.
    const draft = motionDrafts.get(container) || { title: '', body: '', options: ['Yes', 'No'], hours: '0', multi: false };
    motionDrafts.set(container, draft);
    form.appendChild(el('label', {}, HALL_GOALS_TEXT.motionsTitleLabel));
    const titleInput = el('input', {
      type: 'text',
      maxlength: String(data.maxTitleChars),
      placeholder: HALL_GOALS_TEXT.motionsTitlePlaceholder,
      'aria-label': HALL_GOALS_TEXT.motionsTitleLabel,
      'data-hall-motion-title': '',
    });
    titleInput.value = draft.title;
    titleInput.addEventListener('input', () => { draft.title = String(titleInput.value ?? ''); });
    form.appendChild(titleInput);

    form.appendChild(el('label', {}, HALL_GOALS_TEXT.motionsBodyLabel));
    const bodyInput = el('textarea', {
      maxlength: String(data.maxBodyChars),
      placeholder: HALL_GOALS_TEXT.motionsBodyPlaceholder,
      'aria-label': HALL_GOALS_TEXT.motionsBodyLabel,
      'data-hall-motion-body': '',
    });
    bodyInput.value = draft.body;
    bodyInput.addEventListener('input', () => { draft.body = String(bodyInput.value ?? ''); });
    form.appendChild(bodyInput);

    form.appendChild(el('label', {}, HALL_GOALS_TEXT.motionsOptionsLabel));
    const optsBox = el('div', { className: 'hall-motion-options', 'data-hall-motion-options': '' });
    const draftOptions = draft.options;
    const addOptBtn = el('button', { type: 'button', 'data-hall-motion-add-opt': '' }, HALL_GOALS_TEXT.motionsAddOption);

    const renderDraftOptions = () => {
      clearChildren(optsBox);
      draftOptions.forEach((val, idx) => {
        const row = el('div', { className: 'hall-motion-opt-row' });
        const inp = el('input', {
          type: 'text',
          maxlength: String(data.maxOptionChars),
          placeholder: HALL_GOALS_TEXT.motionsOptionPlaceholder(idx + 1),
          'aria-label': HALL_GOALS_TEXT.motionsOptionPlaceholder(idx + 1),
          'data-hall-motion-opt-input': String(idx),
        });
        inp.value = val;
        inp.addEventListener('input', () => { draftOptions[idx] = String(inp.value ?? ''); });
        row.appendChild(inp);
        if (draftOptions.length > HALL_MOTION_OPTIONS_MIN) {
          const rem = el('button', { type: 'button', 'data-hall-motion-opt-remove': String(idx) }, HALL_GOALS_TEXT.motionsRemoveOption);
          rem.addEventListener('click', () => {
            draftOptions.splice(idx, 1);
            renderDraftOptions();
          });
          row.appendChild(rem);
        }
        optsBox.appendChild(row);
      });
      addOptBtn.disabled = draftOptions.length >= data.maxOptions;
    };
    addOptBtn.addEventListener('click', () => {
      if (draftOptions.length >= data.maxOptions) return;
      draftOptions.push('');
      renderDraftOptions();
    });
    renderDraftOptions();
    form.appendChild(optsBox);

    // I886: only a site that knows such votes gets the switch.
    let multiInput = null;
    if (data.canMulti) {
      const multiLabel = el('label', { className: 'hall-motion-multi' });
      multiInput = el('input', { type: 'checkbox', 'data-hall-motion-multi': '' });
      multiInput.checked = draft.multi;
      multiInput.addEventListener('change', () => { draft.multi = multiInput.checked === true; });
      multiLabel.appendChild(multiInput);
      multiLabel.appendChild(el('span', {}, HALL_GOALS_TEXT.motionsMultiSwitch));
      form.appendChild(multiLabel);
    }

    const foot = el('div', { className: 'hall-motion-form-foot' });
    const leftControls = el('div', { className: 'hall-motion-opt-row' });
    leftControls.appendChild(addOptBtn);
    const durSelect = el('select', { 'aria-label': HALL_GOALS_TEXT.motionsDurationLabel, 'data-hall-motion-duration': '' });
    for (const h of HALL_MOTION_DURATIONS) {
      const opt = el('option', { value: String(h) }, HALL_GOALS_TEXT.motionsDurationOption(h));
      durSelect.appendChild(opt);
    }
    durSelect.value = draft.hours;
    durSelect.addEventListener('change', () => { draft.hours = String(durSelect.value || '0'); });
    leftControls.appendChild(durSelect);
    foot.appendChild(leftControls);

    const submitBtn = el('button', { type: 'submit', className: 'is-primary', 'data-hall-motion-submit': '' }, HALL_GOALS_TEXT.motionsStartVote);
    if (totalFull) markOff(submitBtn, HALL_GOALS_TEXT.motionsFull);
    else if (openFull) markOff(submitBtn, HALL_GOALS_TEXT.motionsOpenFull);
    foot.appendChild(submitBtn);
    form.appendChild(foot);

    form.addEventListener('submit', async (e) => {
      e.preventDefault?.();
      if (totalFull || openFull) return;
      // Sync live input values directly from rendered option rows (in case tests set .value without firing input).
      // #1465: real DOM .children is an HTMLCollection (no .find()), so convert via Array.from().
      const optInputs = [];
      for (const row of Array.from(optsBox.children || [])) {
        const inp = Array.from(row.children || []).find((n) => n?.tagName === 'INPUT' || n?.attrs?.['data-hall-motion-opt-input'] != null);
        if (inp) optInputs.push(inp.value);
      }
      const title = cleanHallMotionTitle(titleInput.value);
      if (!title) {
        if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsTitleError;
        return;
      }
      const options = cleanHallMotionOptions(optInputs.length ? optInputs : draftOptions);
      if (options.length < HALL_MOTION_OPTIONS_MIN || options.length > data.maxOptions) {
        if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsOptionsError;
        return;
      }
      const api = boardMotionsApi(engine);
      if (!api) return;
      submitBtn.disabled = true;
      try {
        const res = await api.createHallBoardMotion(groupId, {
          title,
          body: cleanHallMotionBody(bodyInput.value),
          options,
          durationHours: Number(durSelect.value) || 0,
          ...(multiInput?.checked === true ? { multi: true } : {}),
        });
        motionDrafts.delete(container);
        const next = normalizeHallMotions(res);
        boardMotionsCache.set(groupId, next);
        if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsCreated;
        renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
      } catch (err) {
        submitBtn.disabled = false;
        if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
      }
    });
    container.appendChild(form);
  }

  // 3. Past Decisions
  container.appendChild(el('h3', { 'data-hall-motions-past-head': '' }, `${HALL_GOALS_TEXT.motionsPastHeading} (${closedList.length})`));
  if (!closedList.length) {
    container.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-motions-past-empty': '' }, HALL_GOALS_TEXT.motionsPastEmpty));
  } else {
    const ul = el('ul', { className: 'hall-motions-list', 'data-hall-motions-past': '' });
    for (const m of closedList) {
      const li = el('li', { className: 'hall-motion-card is-closed', 'data-hall-motion': String(m.id), 'data-hall-motion-status': 'closed' });
      const summary = hallMotionResultSummary(m);
      li.appendChild(el('div', { className: 'hall-motion-result', 'data-hall-motion-result': String(m.id) }, summary.text));
      li.appendChild(el('div', { className: 'hall-motion-title' }, m.title));
      const metaParts = [m.author?.name || 'Someone'];
      const closedWhen = formatNoteDate(m.closedAt || m.closesAt);
      if (closedWhen) metaParts.push(HALL_GOALS_TEXT.motionsClosedAt(closedWhen));
      metaParts.push(m.multi ? HALL_GOALS_TEXT.motionsMembersVoted(m.voters) : HALL_GOALS_TEXT.motionsVotesCount(m.totalVotes));
      li.appendChild(el('div', { className: 'hall-motion-meta' }, metaParts.join(' · ')));
      if (m.body) li.appendChild(el('p', { className: 'hall-motion-body' }, m.body));
      const winnerSet = new Set(summary.winners.map((w) => w.index));
      const optsWrap = el('div', { className: 'hall-motion-options' });
      for (let i = 0; i < m.options.length; i += 1) {
        optsWrap.appendChild(renderMotionOptionRow(m, i, {
          interactive: false,
          isWinner: winnerSet.has(i),
          onVote: null,
        }));
      }
      li.appendChild(optsWrap);
      if (m.canDelete) {
        const actions = el('div', { className: 'hall-motion-actions' });
        const delBtn = el('button', { type: 'button', 'data-hall-motion-del': String(m.id) }, HALL_GOALS_TEXT.motionsDelete);
        delBtn.addEventListener('click', async () => {
          const api = boardMotionsApi(engine);
          if (!api) return;
          delBtn.disabled = true;
          try {
            const res = await api.deleteHallBoardMotion(groupId, m.id);
            const next = normalizeHallMotions(res);
            boardMotionsCache.set(groupId, next);
            if (statusEl) statusEl.textContent = HALL_GOALS_TEXT.motionsDeleted;
            renderBoardMotionsSection(engine, container, groupId, next, statusEl, onUpdated);
          } catch (err) {
            delBtn.disabled = false;
            if (statusEl) statusEl.textContent = err?.message || HALL_GOALS_TEXT.motionsFailed;
          }
        });
        actions.appendChild(delBtn);
        li.appendChild(actions);
      }
      ul.appendChild(li);
    }
    container.appendChild(ul);
  }
  giveFocusBack();
}

/** The board: the week's ask (if active), Member Notes (#1357), and Motions & Votes (#1454). */
export function openBoard(engine, initialTab = 'bulletin') {
  const g = pieces ? goals.get(pieces.group) : null;
  if (!g || typeof document === 'undefined') return false;
  const r = g.req;
  const groupId = pieces.group;
  const title = r ? HALL_GOALS_TEXT.title(r.giant) : HALL_GOALS_TEXT.bulletinTitle;
  const c = card(r ? HALL_GOALS_TEXT.board : HALL_GOALS_TEXT.bulletinTitle, title);
  c.dataset.hallGoalBoard = r ? r.id : 'notes';

  // #1454 (I521): 2-tab bar (Bulletin + Motions & Votes).
  let activeTab = initialTab === 'votes' ? 'votes' : 'bulletin';
  const tabsBar = el('div', { className: 'hall-board-tabs', role: 'tablist', 'data-hall-board-tabs': '' });
  const bulletinTabBtn = el('button', { type: 'button', role: 'tab', className: 'hall-board-tab', 'data-hall-board-tab': 'bulletin' }, HALL_GOALS_TEXT.tabBulletin);
  const votesTabBtn = el('button', { type: 'button', role: 'tab', className: 'hall-board-tab', 'data-hall-board-tab': 'votes' }, HALL_GOALS_TEXT.tabVotes);
  tabsBar.appendChild(bulletinTabBtn);
  tabsBar.appendChild(votesTabBtn);
  c.appendChild(tabsBar);

  const bulletinPanel = el('div', { role: 'tabpanel', 'data-hall-board-panel': 'bulletin' });
  const votesPanel = el('div', { role: 'tabpanel', 'data-hall-board-panel': 'votes' });

  const updateVotesTabLabel = (motionsData) => {
    const n = motionsData?.openCount || 0;
    votesTabBtn.textContent = n > 0 ? HALL_GOALS_TEXT.tabVotesOpen(n) : HALL_GOALS_TEXT.tabVotes;
    redraw(engine);
  };

  const setTab = (next) => {
    activeTab = next === 'votes' ? 'votes' : 'bulletin';
    const isBulletin = activeTab === 'bulletin';
    bulletinTabBtn.className = isBulletin ? 'hall-board-tab is-active' : 'hall-board-tab';
    bulletinTabBtn.setAttribute('aria-selected', isBulletin ? 'true' : 'false');
    votesTabBtn.className = !isBulletin ? 'hall-board-tab is-active' : 'hall-board-tab';
    votesTabBtn.setAttribute('aria-selected', !isBulletin ? 'true' : 'false');
    bulletinPanel.hidden = !isBulletin;
    bulletinPanel.style.display = isBulletin ? '' : 'none';
    votesPanel.hidden = isBulletin;
    votesPanel.style.display = isBulletin ? 'none' : '';
  };
  bulletinTabBtn.addEventListener('click', () => setTab('bulletin'));
  votesTabBtn.addEventListener('click', () => setTab('votes'));

  // Tab 1: Bulletin (Giant's Request + Member Notes)
  if (r) {
    const head = el('div', { className: 'hall-goal-head' });
    head.appendChild(el('img', { src: `assets/sprites/giant-icons/icon_${r.giant}.webp`, alt: giantName(r.giant) }));
    head.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.ask(r.giant, requestAsk(r.def, r.target))));
    bulletinPanel.appendChild(head);
    bar(bulletinPanel, r.total, r.target);
    bulletinPanel.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-progress': '' }, HALL_GOALS_TEXT.progress(r.total, r.target)));
    // #1548: your share while the cap holds (street projects' sj-cap line).
    const capLine = requestCapLine(r);
    if (capLine) bulletinPanel.appendChild(el('div', { className: `hall-goal-line hall-goal-cap${requestCap(r)?.left === 0 ? ' is-full' : ''}`, 'data-hall-goal-cap': '' }, capLine));
    if (r.done) {
      bulletinPanel.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.done(r.giant)));
      bulletinPanel.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.doneReward));
    } else {
      if (r.def.act) bulletinPanel.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.actHow(requestAsk(r.def, r.target).replace(/ \d+ times?/, '').replace(/ \d+ /, ' '))));
      bulletinPanel.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-reward': '' }, HALL_GOALS_TEXT.reward(r.giant)));
    }
    if (g.week.end) bulletinPanel.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.ends(inWords(g.week.end - Date.now()))));
    bulletinPanel.appendChild(el('h3', {}, HALL_GOALS_TEXT.helpers));
    if (r.by.length) {
      const ul = el('ul');
      for (const p of r.by) ul.appendChild(el('li', {}, `${p.name}: ${p.n}`));
      bulletinPanel.appendChild(ul);
    } else bulletinPanel.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.nobody));
    bulletinPanel.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-fulfilled': '' }, HALL_GOALS_TEXT.fulfilled(g.fulfilled)));
    if (r.def.give && !r.done) {
      const have = demo ? 99 : Math.min(countItem(engine.inv, r.def.give.cls), keptLeaves(r.def.give.cls));
      const form = el('form', { className: 'hall-goal-give' });
      form.appendChild(el('label', { for: 'hall-goal-n' }, HALL_GOALS_TEXT.giveHow));
      const range = giveRange(r, have);
      const input = el('input', { id: 'hall-goal-n', type: 'number', min: '1', max: String(range.max), value: String(range.value) });
      form.appendChild(input);
      const b = el('button', { type: 'submit', className: 'is-primary', 'data-hall-goal-give': '' }, HALL_GOALS_TEXT.give(r.def.give.many));
      const offWhy = !have ? HALL_GOALS_TEXT.giveNone(r.def.give.many) : range.full ? capLine : '';
      if (offWhy) {
        markOff(input, offWhy);
        markOff(b, offWhy);
      }
      form.appendChild(b);
      form.addEventListener('submit', (e) => {
        e.preventDefault?.();
        if (!have || range.full) return;
        const n = Math.max(1, Math.min(range.max, Math.floor(Number(input.value) || 0)));
        if (give(engine, n)) closeNoteView();
      });
      bulletinPanel.appendChild(form);
    }
  } else {
    bulletinPanel.appendChild(el('div', { className: 'hall-goal-line', 'data-hall-goal-none': '' }, HALL_GOALS_TEXT.noActiveRequest));
  }
  // #1357: Member Notes community noticeboard section.
  bulletinPanel.appendChild(el('hr', { className: 'hall-board-divider' }));
  const notesWrap = el('div', { 'data-hall-board-notes-wrap': '' });
  const statusEl = el('div', { className: 'note-reason', role: 'status', 'data-hall-board-status': '' });
  renderBoardNotesSection(engine, notesWrap, groupId, boardNotesCache.get(groupId) || normalizeHallBoardNotes({}), statusEl);
  bulletinPanel.appendChild(notesWrap);
  bulletinPanel.appendChild(statusEl);
  c.appendChild(bulletinPanel);

  // Tab 2: Motions & Votes (#1454 / I521)
  const motionsWrap = el('div', { 'data-hall-board-motions-wrap': '' });
  const motionsStatusEl = el('div', { className: 'note-reason', role: 'status', 'data-hall-board-motions-status': '' });
  const initialMotions = boardMotionsCache.get(groupId) || normalizeHallMotions({});
  renderBoardMotionsSection(engine, motionsWrap, groupId, initialMotions, motionsStatusEl, updateVotesTabLabel);
  votesPanel.appendChild(motionsWrap);
  votesPanel.appendChild(motionsStatusEl);
  c.appendChild(votesPanel);

  setTab(activeTab);

  const panelRef = {
    groupId,
    updateMotions(fresh) {
      renderBoardMotionsSection(engine, motionsWrap, groupId, fresh, motionsStatusEl, updateVotesTabLabel);
    },
  };
  activeBoardPanel = panelRef;

  if (boardNotesApi(engine)) {
    fetchBoardNotes(engine, groupId).then((fresh) => {
      if (activeBoardPanel === panelRef) {
        renderBoardNotesSection(engine, notesWrap, groupId, fresh, statusEl);
      }
    });
  }
  if (boardMotionsApi(engine)) {
    fetchBoardMotions(engine, groupId).then((fresh) => {
      if (activeBoardPanel === panelRef) {
        panelRef.updateMotions(fresh);
      }
    });
  }
  mountNoteView(c, {
    label: title,
    onClose: () => {
      if (activeBoardPanel === panelRef) activeBoardPanel = null;
    },
  });
  last = `board:${activeTab === 'votes' ? 'votes' : r ? r.id : 'notes'}`;
  // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
  engine.query?.('hallTourDid', 'board', { group: groupId }, engine);
  publish(engine);
  return true;
}

const newOp = () => {
  const bytes = new Uint8Array(8);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (!bytes.some(Boolean)) for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return `hreq-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};

/** Bring n of the request's class: the save first (so the ledger sees them), then the server spends them. */
async function give(engine, n) {
  const g = pieces ? goals.get(pieces.group) : null;
  const def = g?.req?.def;
  if (!def?.give || !client) return false;
  const want = Math.max(1, Math.min(500, Math.floor(Number(n) || 0)));
  const have = demo ? 99 : countItem(engine.inv, def.give.cls);
  const kept = demo ? '' : keptWhy(def.give.cls, { n: want });
  if (kept) {
    tell(engine, kept);
    return false;
  }
  if (have < want) {
    tell(engine, have ? HALL_GOALS_TEXT.giveNone(def.give.many) : HALL_GOALS_TEXT.giveNone(def.give.many));
    return false;
  }
  const op = newOp();
  gives.set(op, { group: pieces.group, cls: def.give.cls, n: want, one: def.give.one, many: def.give.many });
  await persist(engine);
  if (client.send('hall_req_give', { group: pieces.group, op, class: def.give.cls, n: want }) === false) {
    gives.delete(op);
    return false;
  }
  last = `giving:${want}`;
  publish(engine);
  return true;
}

// ---------------------------------------------------------------------------
// The group card (groups-feature expandFor)
// ---------------------------------------------------------------------------

/** The week's request as one line ("This week's request: Zille asks ... 10 of 80."), or '' with none. */
function requestText(g) {
  const r = g?.req;
  if (!r) return '';
  const line = r.done ? HALL_GOALS_TEXT.done(r.giant) : `${HALL_GOALS_TEXT.ask(r.giant, requestAsk(r.def, r.target))} ${HALL_GOALS_TEXT.progress(r.total, r.target)}.`;
  return `${HALL_GOALS_TEXT.groupCard}: ${line}`;
}

/**
 * #1634 (Yen): the week's request on the group's own row in the Groups window, seen at a glance; before it
 * showed only under Members, so players walked to the hall to read it.
 */
function requestRow(group) {
  const g = goals.get(Number(group?.id) || 0);
  const text = requestText(g);
  if (!text || typeof document === 'undefined') return null;
  // #1634 again: as one more line of small grey text it was missed, so it is a box of its own with a bar.
  const r = g.req;
  const box = el('div', { className: `grp-hall-req${r.done ? ' is-done' : ''}`, 'data-group-hall-request': String(g.group) });
  box.append(el('strong', {}, HALL_GOALS_TEXT.groupCard), el('span', {}, text.slice(HALL_GOALS_TEXT.groupCard.length + 2)));
  const share = r.done ? 1 : Math.max(0, Math.min(1, Number(r.total) / Number(r.target) || 0));
  const bar = el('i', { className: 'grp-hall-req-bar', 'aria-hidden': 'true' });
  bar.style.setProperty('--share', String(share));
  box.append(bar);
  return box;
}

function cardLines(group, { request = true } = {}) {
  const g = goals.get(Number(group?.id) || 0);
  if (!g || typeof document === 'undefined') return null;
  const box = el('div', { className: 'grp-hall-goals', 'data-group-hall-goals': String(g.group) });
  if (g.req && request) {
    const r = g.req;
    const line = r.done ? HALL_GOALS_TEXT.done(r.giant) : `${HALL_GOALS_TEXT.ask(r.giant, requestAsk(r.def, r.target))} ${HALL_GOALS_TEXT.progress(r.total, r.target)}.`;
    box.appendChild(el('p', {}, `${HALL_GOALS_TEXT.groupCard}: ${line}`));
  }
  if (g.seed) box.appendChild(el('p', {}, `${HALL_GOALS_TEXT.groupSeed}: ${HALL_GOALS_TEXT.seedSub(g.seed.stage)}.`));
  box.appendChild(el('p', {}, HALL_GOALS_TEXT.fulfilled(g.fulfilled)));
  return [box];
}

// ---------------------------------------------------------------------------
// QA: a made-up server in this page (the hall demo)
// ---------------------------------------------------------------------------

const DEMO_PEOPLE = Object.freeze({ 1: 'You', 2: 'Mabbie Grendel', 3: 'Tinker Pot', 4: 'Ollo Fennel' });

/** A realtime client stand-in for the hall demo: the goals of its group, as &hallreq= and &hallseed= ask. */
export function demoGoalsClient(search = globalThis.location?.search || '', now = Date.now()) {
  let q;
  try {
    q = new URLSearchParams(search);
  } catch {
    q = new URLSearchParams();
  }
  const hall = hallDemo();
  const group = HALL_DEMO_GROUP.id;
  const wk = gameWeek(now);
  const reqState = ['new', 'half', 'done'].includes(q.get('hallreq')) ? q.get('hallreq') : 'half';
  const seedState = ['none', 'planted', 'sprout', 'sapling', 'young', 'ready', 'harvested'].includes(q.get('hallseed')) ? q.get('hallseed') : 'none';
  const pickId = q.get('hallreqid');
  const pick = REQUEST_BY_ID[pickId] ? { def: REQUEST_BY_ID[pickId], giant: REQUEST_BY_ID[pickId].giant } : pickRequest(group, wk.n);
  const activeParam = Number(q.get('hallactive'));
  const active = Number.isFinite(activeParam) && activeParam >= 1 ? Math.min(20, Math.floor(activeParam)) : 4;
  const target = requestTarget(pick.def, active);
  const by = new Map();
  if (reqState !== 'new') {
    const total = reqState === 'done' ? target : Math.floor(target / 2);
    by.set(2, Math.ceil(total * 0.5));
    by.set(3, Math.floor(total * 0.3));
    by.set(1, total - by.get(2) - by.get(3));
  }
  // #1548 / I555: your share, as the server adaptively caps it (the week's first 12 hours);
  // &hallcap=on|full forces it on (lifting in 9 hours), full with your share given; &hallcap=off never.
  const capMode = ['on', 'full', 'off'].includes(q.get('hallcap')) ? q.get('hallcap') : '';
  const capLiftsAt = capMode === 'off' ? 0 : capMode ? now + 9 * 3600e3 : wk.start + 12 * 3600e3;
  const capMax = requestCapMax(target, active);
  if (capMode === 'full' && reqState !== 'done' && capMax > 0) by.set(1, capMax);
  const stages = { planted: 0, sprout: 1, sapling: 2, young: 3, ready: 4 };
  const garden = Boolean(hall) && (hallDemoLevel(hall.stage) >= 1 || hall.stage === 'garden' || seedState !== 'none');
  const w = {
    req: { id: pick.def.id, giant: pick.giant, target, done: reqState === 'done' ? now - 3600e3 : 0 },
    fulfilled: reqState === 'done' ? 3 : 2,
    seed: seedState in stages ? { stage: stages[seedState], kind: 'trant_fruit', planted: now - 30 * 3600e3, stageAt: now - 3 * 3600e3, tends: { water: seedState === 'planted' ? [] : [2], fertilize: [], sing: [] }, tenders: new Map([[2, 3], [3, 2], [1, 1]]) } : null,
    seedWeek: seedState === 'harvested' || seedState in stages,
    lastSeed: seedState === 'harvested' ? { kind: 'trant_fruit', harvested: now - 600e3 } : null,
  };
  const handlers = new Map();
  const emit = (evt, msg) => {
    for (const fn of handlers.get(evt) || []) {
      try {
        fn(msg);
      } catch (err) {
        console.warn('hall goals demo', evt, err);
      }
    }
  };
  const later = (evt, msg) => setTimeout(() => emit(evt, msg), 120);
  const total = () => [...by.values()].reduce((a, b) => a + b, 0);
  const people = (m) => [...m].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, name: DEMO_PEOPLE[id] || 'Someone', n }));
  const state = () => ({
    t: 'hall_goals', on: true, group, job: HALL_DEMO_JOB, week: wk, active, fulfilled: w.fulfilled,
    req: { ...w.req, total: total(), mine: by.get(1) || 0, by: people(by), ...(capNow() || {}) },
    seed: w.seed ? { stage: w.seed.stage, ...(w.seed.stage >= SEED_READY ? { kind: w.seed.kind } : {}), planted: w.seed.planted, stageAt: w.seed.stageAt, growAt: stageTended(w.seed.tends, 2) ? w.seed.stageAt + 20 * 3600e3 : 0, helpers: 2, tends: w.seed.tends, by: people(w.seed.tenders) } : null,
    lastSeed: w.lastSeed, garden, canPlant: garden && !w.seed && !w.seedWeek, plantedWeek: w.seedWeek,
  });
  const capNow = () => (capMax && !w.req.done && capLiftsAt > Date.now() ? { cap: capMax, capLeft: Math.max(0, capMax - (by.get(1) || 0)), capLiftsAt } : null);
  const say = (what, ok, extra = {}) => later('msg:hall_goal_said', { t: 'hall_goal_said', group, what, ok, ...extra });
  // #1548: what of n counts (cut to your share), or null when your share is full (said so).
  const share = (what, n, extra = {}) => {
    const c = capNow();
    if (!c) return { n, extra: {} };
    if (c.capLeft <= 0) {
      say(what, false, { ...extra, why: 'cap', n: 0, text: HALL_GOALS_TEXT.capFull(c.capLiftsAt) });
      return null;
    }
    return n > c.capLeft ? { n: c.capLeft, extra: { capped: true, text: HALL_GOALS_TEXT.capFull(c.capLiftsAt) } } : { n, extra: {} };
  };
  const count = (n) => {
    by.set(1, (by.get(1) || 0) + n);
    if (!w.req.done && total() >= w.req.target) {
      w.req.done = Date.now();
      w.fulfilled += 1;
      const d = REQUEST_BY_ID[w.req.id];
      later('msg:hall_goal_reward', { t: 'hall_goal_reward', id: `hgr-${group}-${wk.n}-1`, group, kind: 'request', giant: w.req.giant, favor: d.favor, mood: d.mood, items: d.items });
    }
  };
  const c = {
    demo: true,
    state: 'online',
    me: { id: 1, name: 'You' },
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => handlers.set(evt, (handlers.get(evt) || []).filter((f) => f !== fn));
    },
    send(t, body = {}) {
      if (Number(body.group) && Number(body.group) !== group) return true;
      if (t === 'hall_goals_sync') later('msg:hall_goals', state());
      else if (t === 'hall_req_add') {
        if (w.req.done) say('add', false, { why: 'done', text: 'This week\'s request is already done.' });
        else {
          const got = share('add', Number(body.n) || 0);
          if (got) {
            count(got.n);
            say('add', true, { n: got.n, act: body.act, ...got.extra });
            later('msg:hall_goals', state());
          }
        }
      } else if (t === 'hall_req_give') {
        if (w.req.done) say('give', false, { why: 'done', op: body.op, text: 'This week\'s request is already done.' });
        else {
          const got = share('give', Number(body.n) || 0, { op: body.op, class: body.class });
          if (got) {
            count(got.n);
            say('give', true, { op: body.op, class: body.class, n: got.n, ...got.extra });
            later('msg:hall_goals', state());
          }
        }
      } else if (t === 'hall_seed_plant') {
        if (!garden || w.seed || w.seedWeek) say('plant', false, { why: 'week', text: garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden });
        else {
          w.seed = { stage: 0, kind: 'trant_fruit', planted: Date.now(), stageAt: Date.now(), tends: { water: [], fertilize: [], sing: [] }, tenders: new Map() };
          w.seedWeek = true;
          say('plant', true);
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_seed_tend') {
        const s = w.seed;
        if (!s || s.stage >= SEED_READY || !SEED_TENDS[body.verb] || s.tends[body.verb].includes(1)) say('tend', false, { verb: body.verb, why: 'tended', text: SEED_TENDS[body.verb] ? HALL_GOALS_TEXT.tendedAlready(SEED_TENDS[body.verb].done) : '' });
        else {
          s.tends[body.verb].push(1);
          s.tenders.set(1, (s.tenders.get(1) || 0) + 1);
          // The demo's other members have done the rest: a fully tended stage grows at once here.
          if (stageTended(s.tends, 1) && SEED_TEND_IDS.every((v) => s.tends[v].length)) {
            s.stage += 1;
            s.stageAt = Date.now();
            s.tends = { water: [], fertilize: [], sing: [] };
          }
          say('tend', true, { verb: body.verb });
          later('msg:hall_goals', state());
        }
      } else if (t === 'hall_seed_harvest') {
        const s = w.seed;
        if (!s || s.stage < SEED_READY) say('harvest', false, { why: 'not_yet', text: 'It isn\'t ready to harvest yet.' });
        else {
          const fruit = SEED_KINDS[s.kind].fruit;
          for (const [id, n] of s.tenders) if (id === 1) later('msg:hall_goal_reward', { t: 'hall_goal_reward', id: `hgs-${group}-${s.planted}-1`, group, kind: 'seed', items: [{ c: fruit, n: seedShare(n) }], label: SEED_KINDS[s.kind].label });
          w.lastSeed = { kind: s.kind, harvested: Date.now() };
          w.seed = null;
          say('harvest', true, { kind: s.kind });
          later('msg:hall_goals', state());
        }
      }
      return true;
    },
  };
  return c;
}

function demoStart(engine) {
  if (demo || mp(engine) || !hallDemo() || !hallGoalsOn()) return;
  demo = demoGoalsClient();
  attach(engine);
  const open = engine.param?.('hallgoalsopen');
  if (open) setTimeout(() => (open === 'seed' ? openSeedInfo(engine) : openBoard(engine, open === 'votes' ? 'votes' : 'bulletin')), 900);
}

/** The seed's card: its stage, what it still needs, who tended it. */
function openSeedInfo(engine) {
  const g = pieces ? goals.get(pieces.group) : null;
  if (!g || typeof document === 'undefined') return false;
  const s = g.seed;
  const c = card(HALL_GOALS_TEXT.groupSeed, s ? HALL_GOALS_TEXT.seed : HALL_GOALS_TEXT.seedPlot);
  c.dataset.hallGoalSeed = s ? String(s.stage) : 'plot';
  if (!s) c.appendChild(el('div', { className: 'hall-goal-line' }, g.canPlant ? HALL_GOALS_TEXT.seedPlotSub : g.garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden));
  else {
    c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.seedSub(s.stage)));
    bar(c, s.stage, SEED_READY);
    if (s.stage < SEED_READY) {
      const left = tendsLeft(s.tends);
      if (left.length || !stageTended(s.tends, s.helpers)) c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.stageNeeds(left.length ? left : SEED_TEND_IDS.map((v) => SEED_TENDS[v].label), s.helpers)));
      else c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.stageWait(inWords(s.growAt - Date.now()))));
    } else if (SEED_KINDS[s.kind]) c.appendChild(el('div', { className: 'hall-goal-line' }, `${SEED_KINDS[s.kind].label}: ${HALL_GOALS_TEXT.seedSub(s.stage)}.`));
    c.appendChild(el('h3', {}, HALL_GOALS_TEXT.seedHelpers));
    if (s.by.length) {
      const ul = el('ul');
      for (const p of s.by) ul.appendChild(el('li', {}, `${p.name}: ${p.n}`));
      c.appendChild(ul);
    } else c.appendChild(el('div', { className: 'hall-goal-line' }, HALL_GOALS_TEXT.nobody));
  }
  mountNoteView(c, { label: HALL_GOALS_TEXT.seed });
  last = `seed:${s ? s.stage : 'plot'}`;
  publish(engine);
  return true;
}

// ---------------------------------------------------------------------------

export const hallGoalsFeature = {
  id: HALL_GOALS_FEATURE_ID,

  onStreetEnter(street, engine) {
    engineRef = engine;
    bounds = street?.bounds || {};
    clearPieces(engine);
    demoStart(engine);
    attach(engine);
    redraw(engine);
  },

  onStreetClear(engine) {
    clearPieces(engine);
    publish(engine);
  },

  onTick(_dt, _now, engine) {
    engineRef = engine;
    const now = Date.now();
    if (!client) attach(engine);
    // The site's group list comes after the connection: ask for groups not yet asked, now and then.
    if (client && now - syncAt > 5000) syncAll(engine);
    flush(now);
    if (!pieces && goals.size && hallStreetJob(engine.streetTsid)) redraw(engine);
  },

  onEvent(counter, amount, engine) {
    if (!hallGoalsOn() || !goals.size) return;
    counted(engine, counter, amount);
  },

  verbsFor(target, engine) {
    if (target?.featureId !== HALL_GOALS_FEATURE_ID || !pieces) return null;
    const g = goals.get(pieces.group);
    if (!g) return null;
    if (target.hallGoal === 'board') {
      const r = g.req;
      const verbs = [{ id: 'hall_goal_read', label: HALL_GOALS_TEXT.read, tooltip: HALL_GOALS_TEXT.board, enabled: true, durationMs: 0 }];
      const openVotes = boardMotionsCache.get(pieces.group)?.openCount || 0;
      if (openVotes > 0) {
        verbs.push({ id: 'hall_goal_votes', label: HALL_GOALS_TEXT.votesVerb(openVotes), tooltip: HALL_GOALS_TEXT.tabVotesOpen(openVotes), enabled: true, durationMs: 0 });
      }
      if (r && !r.done) {
        const have = r.def.give ? (demo ? 99 : countItem(engine?.inv, r.def.give.cls)) : 1;
        // #1548: your share full until the cap lifts: Help says so.
        const full = requestCap(r)?.left === 0;
        const reason = full ? requestCapLine(r) : have > 0 ? '' : HALL_GOALS_TEXT.giveNone(r.def.give?.many || '');
        verbs.push({ id: 'hall_goal_help', label: HALL_GOALS_TEXT.contribute, tooltip: r.def.give ? HALL_GOALS_TEXT.give(r.def.give.many) : HALL_GOALS_TEXT.actHow(REQUEST_ACTS[r.def.act]?.one || ''), enabled: have > 0 && !full, reason, durationMs: 0 });
      }
      return verbs;
    }
    if (target.hallGoal === 'seed') {
      const s = g.seed;
      const verbs = [{ id: 'hall_seed_look', label: 'examine', tooltip: HALL_GOALS_TEXT.seed, enabled: true, durationMs: 0 }];
      if (!s) {
        verbs.unshift({ id: 'hall_seed_plant', label: HALL_GOALS_TEXT.plant, tooltip: HALL_GOALS_TEXT.seedPlotSub, enabled: g.canPlant, reason: g.canPlant ? '' : g.garden ? HALL_GOALS_TEXT.plantedWeek : HALL_GOALS_TEXT.needGarden, durationMs: 1500 });
        return seedWaiting(verbs);
      }
      if (s.stage >= SEED_READY) {
        verbs.unshift({ id: 'hall_seed_harvest', label: HALL_GOALS_TEXT.harvest, tooltip: HALL_GOALS_TEXT.seedSub(s.stage), enabled: true, durationMs: 2000 });
        return seedWaiting(verbs);
      }
      const me = myId(engine);
      for (const v of SEED_TEND_IDS) {
        const did = (s.tends[v] || []).includes(me);
        verbs.unshift({ id: `hall_seed_${v}`, label: SEED_TENDS[v].label, tooltip: SEED_TENDS[v].tip, enabled: !did, reason: did ? HALL_GOALS_TEXT.tendedAlready(SEED_TENDS[v].done) : '', durationMs: 1500 });
      }
      return seedWaiting(verbs);
    }
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== HALL_GOALS_FEATURE_ID || !pieces) return false;
    const group = pieces.group;
    const g = goals.get(group);
    if (verbId === 'hall_goal_read') openBoard(engine);
    else if (verbId === 'hall_goal_votes') openBoard(engine, 'votes');
    else if (verbId === 'hall_goal_help') {
      if (g?.req?.def.give) openBoard(engine);
      else if (g?.req) tell(engine, HALL_GOALS_TEXT.actHow(requestAsk(g.req.def, g.req.target)));
    } else if (verbId === 'hall_seed_look') openSeedInfo(engine);
    else if (verbId === 'hall_seed_plant') seedSend(engine, group, 'hall_seed_plant', { group });
    else if (verbId === 'hall_seed_harvest') seedSend(engine, group, 'hall_seed_harvest', { group });
    else if (/^hall_seed_(water|fertilize|sing)$/.test(verbId)) seedSend(engine, group, 'hall_seed_tend', { group, verb: verbId.slice('hall_seed_'.length) });
    else return false;
    return true;
  },

  /** groups-feature: this week's request and the seed under a hall's group, or null. */
  groupHallExtras({ group, requestShown = false } = {}) {
    if (!hallGoalsOn()) return null;
    return cardLines(group, { request: !requestShown });
  },

  /** #1634: groups-feature: this week's request as a line on the group's row, or null. */
  groupHallRequest({ group } = {}) {
    if (!hallGoalsOn()) return null;
    return requestRow(group);
  },

  save() {
    return applied.length ? { applied: [...applied] } : undefined;
  },

  restore(slice, engine) {
    engineRef = engine;
    applied = Array.isArray(slice?.applied) ? slice.applied.filter((id) => typeof id === 'string' && /^hg[rs]-/.test(id)).slice(-APPLIED_KEEP) : [];
  },

  /** Tests. */
  _setClient(c, engine) {
    client = null;
    testClient = c;
    attach(engine);
  },
  _setNotesApi(api) {
    testNotesApi = api || null;
  },
  _setMotionsApi(api) {
    testMotionsApi = api || null;
  },
  _state() {
    return { goals, pieces: pieces ? { job: pieces.job, group: pieces.group, board: { x: pieces.board.x, y: pieces.board.y }, seed: pieces.seed ? { x: pieces.seed.x, y: pieces.seed.y } : null } : null, queue: new Map(queue), inflight: new Map(inflight), applied: [...applied], boardNotes: new Map(boardNotesCache), boardMotions: new Map(boardMotionsCache), last };
  },
  _give(engine, n) {
    return give(engine, n);
  },
  _flush(now = Date.now() + FLUSH_MS * 100) {
    flush(now);
  },
  _reset() {
    seedWaitDone();
    for (const off of offs) off?.();
    offs = [];
    goals = new Map();
    client = null;
    synced = new Set();
    syncAt = 0;
    pieces = null;
    queue = new Map();
    inflight = new Map();
    flushAt = 0;
    gives = new Map();
    capTold = new Set();
    applied = [];
    applying = new Set();
    last = '';
    demo = null;
    testClient = null;
    testNotesApi = null;
    testMotionsApi = null;
    boardNotesCache = new Map();
    boardMotionsCache = new Map();
    motionsFetchedFor = new Set();
    demoBoardNotes = null;
    demoBoardMotions = null;
    activeBoardPanel = null;
    setHallGoals(false);
  },
};
