#!/usr/bin/env node
/**
 * Race Buddy: a second player for trying the races on this computer's own multiplayer (groddle.localhost).
 *
 *   node tools/qa/race-buddy.mjs            follows whoever is playing here, accepts any race, and offers one when asked in Local chat
 *     --follow=<id>   only this player (default: users 1 and 54 first, else anyone here)
 *     --pace=<n>      how fast it runs (1 is the solo rival's own speed; default 0.8)
 *     --tickets       first give it a stack of every race ticket (local ledger), so it can offer races
 *     --id=<n> --name=<words> --look=<n>   another player of its own, for a second or third buddy (Game of Crowns takes four)
 *
 * In Local chat: "canyon", "amazing", "lava", "crystal", "space", "star", "time", "quoins", "hog" or "crown" and it offers that one;
 * "slow", "fast" and "stay" set how it runs ("stay": it waits at the start, so a map can be walked at leisure).
 *
 * It is a plain socket, no browser: it signs its own ticket with the local server's secret file and talks only to
 * 127.0.0.1, so it can't reach the live game. It races along the solo rival's route (js/race-courses.js).
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { raceCourse } from '../../public/js/race-courses.js?v=cf27faf7';
import { expandCatalog } from '../../public/js/avatar-looks.js?v=e43f1b38';
import { buildNpcLooks } from '../../public/js/npc-glitch-looks.js?v=c26b9c04';
import { racePace, routePoseAt, routeTimeline } from '../../public/js/races.js?v=13dc5206';

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const COVE = join(homedir(), 'Cove', 'Sites', 'groddle.localhost');
const SECRET = readFileSync(join(COVE, 'realtime.secret'), 'utf8').trim();
const HOST = '127.0.0.1:8793';
const ME = Number(arg('id', 3144)); // a leftover local test account
const NAME = arg('name', 'Race Buddy');
const FOLLOW = Number(arg('follow', 0));
let pace = Number(arg('pace', 0.8)) || 0.8;
let stay = false;
const WORDS = { canyon: 'canyon_run', amazing: 'amazing_race', lava: 'lava_leap', crystal: 'crystal_climb', space: 'space_race', star: 'star_sprint', time: 'time_warp', hog: 'hogtie_piggy', pig: 'hogtie_piggy', crown: 'it_game', quoin: 'grab_em_good', grab: 'grab_em_good' };
/** Bumbishfish's own look, so it reads as somebody. */
const LOOK = { v: 1, vector: (() => { const all = buildNpcLooks(expandCatalog(JSON.parse(readFileSync(new URL('../../public/assets/avatar/catalog.json', import.meta.url), 'utf8')))); return all[Number(arg('look', 1)) % all.length].fields; })() };
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const sign = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');

function ticket() {
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ sub: ME, name: NAME, iat: now, exp: now + 60, jti: randomBytes(12).toString('hex'), lvl: 20 })).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** The site's signed call: who is online, and where (groddle-afternoon-server admin.go). */
async function online() {
  const body = '{}';
  const at = Math.floor(Date.now() / 1000);
  const nonce = randomBytes(8).toString('hex');
  const text = ['groddle-service/1', 'POST', '/realtime/v1/online', at, nonce, createHash('sha256').update(body).digest('hex')].join('\n');
  const r = await fetch(`http://${HOST}/ws?call=online`, { method: 'POST', body, headers: { 'X-Groddle-Service': `${at}.${nonce}.${sign(text)}` } });
  if (!r.ok) throw new Error(`online: ${r.status}`);
  return (await r.json()).players || [];
}

let ws; let street = ''; let pos = { x: 0, y: 0 }; let target = null; let others = new Map(); let match = null; let runTimer = null; let away = 0;
const send = (t, o = {}) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ t, ...o })); };
const join_ = (s, x, y) => { street = s; pos = { x, y }; send('join', { street: s, x: Math.round(x), y: Math.round(y), dir: 1, anim: 'idle', look: LOOK }); };
const move = (x, y, dir, anim) => { pos = { x, y }; send('move', { x: Math.round(x), y: Math.round(y), dir, anim }); };

function stopRun() { clearInterval(runTimer); runTimer = null; }

function runCourse(m) {
  const course = raceCourse(m.course);
  const spawn = m.spawn;
  // The route that starts nearest its own mark: the player's or the solo rival's.
  const nodes = [course?.rivalRoute, course?.route].filter((q) => q?.length).sort((a, b) => Math.hypot(a[0].x - spawn[0], a[0].y - spawn[1]) - Math.hypot(b[0].x - spawn[0], b[0].y - spawn[1]))[0] || [];
  const opts = { ...racePace(course), pace };
  const at = Date.now();
  if (m.kind === 'quoins') {
    const left = new Set(m.quoins.map((_, i) => i));
    m.left = left;
    let next = 0;
    runTimer = setInterval(() => {
      if (stay || !left.size || Date.now() < next) return;
      next = Date.now() + 1500 / pace;
      const i = [...left].sort((a, b) => Math.hypot(m.quoins[a][0] - pos.x, m.quoins[a][1] - pos.y) - Math.hypot(m.quoins[b][0] - pos.x, m.quoins[b][1] - pos.y))[0];
      const [x, y] = m.quoins[i];
      move(x, y + 40, x < pos.x ? -1 : 1, 'jump');
      left.delete(i);
      setTimeout(() => send('race_grab', { match: m.match, i }), 120);
    }, 100);
    return;
  }
  if (!nodes.length) { say('no route for', m.course); return; }
  const times = routeTimeline(nodes, opts);
  let done = false; let held = 0; let last = at;
  runTimer = setInterval(() => {
    const now = Date.now();
    if (stay) held += now - last;
    last = now;
    const p = routePoseAt(nodes, now - at - held, opts, times);
    // From its own mark onto the route in the first second.
    const u = Math.min(1, (now - at - held) / 1000);
    const x = p.x + (spawn[0] - nodes[0].x) * (1 - u);
    const y = p.y + (spawn[1] - nodes[0].y) * (1 - u);
    if (!stay) move(x, y, p.facing || 1, p.mode === 'climb' ? 'climb' : p.mode === 'jump' ? 'jump' : p.done ? 'idle' : 'walk');
    if (p.done && !done) {
      done = true;
      move(m.finish[0], m.finish[1], 1, 'idle');
      setTimeout(() => { send('race_finish', { match: m.match }); say('at the finish'); }, 250);
    }
  }, 100);
}

/** The Great Hog Haul: the nearest sack, the nearest Piggy, the pen, straight through the air at a walker's pace. */
function runHaul(m) {
  const left = { bait: new Set(m.baits.map((_, i) => i)), pig: new Set(m.pigs.map((_, i) => i)) };
  m.left = left;
  m.carry = '';
  let asked = 0;
  let last = Date.now();
  const spot = (what, i) => (what === 'pen' ? m.pen : what === 'bait' ? m.baits[i] : m.pigs[i]);
  runTimer = setInterval(() => {
    const now = Date.now();
    const step = ((now - last) / 1000) * 330 * pace;
    last = now;
    if (stay) return;
    const what = m.carry === 'pig' ? 'pen' : m.carry === 'bait' ? 'pig' : 'bait';
    const far = (i) => Math.hypot(spot(what, i)[0] - pos.x, spot(what, i)[1] - pos.y);
    const i = what === 'pen' ? -1 : [...left[what]].sort((a, b) => far(a) - far(b))[0];
    if (i == null) return;
    const [x, y] = spot(what, i);
    const d = Math.hypot(x - pos.x, y - pos.y);
    if (d > step) { move(pos.x + ((x - pos.x) / d) * step, pos.y + ((y - pos.y) / d) * step, x < pos.x ? -1 : 1, 'walk'); return; }
    move(x, y, 1, 'idle');
    if (now - asked < 600) return;
    asked = now;
    setTimeout(() => send(`race_${what}`, what === 'pen' ? { match: m.match } : { match: m.match, i }), 150);
  }, 100);
}

/** Game of Crowns, played to be beaten: the holder walks up to whoever it follows to be tagged, and the rest keep away. */
function runCrowns(m) {
  let last = Date.now();
  const home = m.spawn;
  runTimer = setInterval(() => {
    const now = Date.now();
    const step = ((now - last) / 1000) * 330 * Math.max(pace, 0.6);
    last = now;
    const you = others.get(FOLLOW || target);
    if (!you || stay) return;
    const holding = m.it === ME;
    const [x, y] = holding ? [you.x, you.y] : home;
    const d = Math.hypot(x - pos.x, y - pos.y);
    if (d < 6) return;
    const u = Math.min(1, step / d);
    move(pos.x + (x - pos.x) * u, pos.y + (y - pos.y) * u, x < pos.x ? -1 : 1, 'walk');
  }, 100);
}

const on = {
  hello() { say('in, as', NAME); street = ''; },
  street(m) { others = new Map((m.players || []).map((p) => [p.id, p])); },
  joined(m) { others.set(m.player.id, m.player); },
  left(m) { others.delete(m.id); },
  moved(m) { const o = others.get(m.id); if (o) Object.assign(o, { x: m.x, y: m.y }); },
  said(m) {
    if (m.id === ME || m.name === NAME || match) return;
    const text = String(m.text || '').toLowerCase();
    if (/\bstay\b/.test(text)) { stay = true; return send('chat', { text: 'I will wait at the start.' }); }
    if (/\bslow/.test(text)) { stay = false; pace = 0.45; return send('chat', { text: 'I will take it slow.' }); }
    if (/\bfast/.test(text)) { stay = false; pace = 1.1; return send('chat', { text: 'I will run fast.' }); }
    const hit = Object.keys(WORDS).find((w) => text.includes(w));
    if (hit === 'crown') { send('crown_challenge', {}); say('offering crowns'); return; }
    if (hit) { send('race_challenge', { course: WORDS[hit], ticket: `race_ticket_${WORDS[hit]}` }); say('offering', WORDS[hit]); }
  },
  race_challenged(m) { if (!m.update && !match) { say('accepting', m.title); setTimeout(() => send('race_accept', { from: m.from.id }), 800); } },
  race_match(m) { match = m; away = 0; say('race', m.course); join_(m.street, m.spawn[0], m.spawn[1]); setTimeout(() => send('race_ready', { match: m.match }), 1500); },
  race_go() { if (match) { stopRun(); if (match.kind === 'pigs') runHaul(match); else runCourse(match); } },
  race_hog(m) { if (!match) return; if (m.what !== 'pen') match.left?.[m.what]?.delete(m.i); if (m.id === ME) match.carry = m.what === 'pen' ? '' : m.what; },
  race_hog_refused(m) { if (m.why === 'gone') match?.left?.[m.what]?.delete(m.i); else say('refused', m.what, m.why); },
  crown_challenged(m) { if (!m.update && !match) { say('accepting', m.title); setTimeout(() => send('crown_accept', { from: m.from.id }), 800); } },
  crown_match(m) { match = m; away = 0; say('crowns'); join_(m.street, m.spawn[0], m.spawn[1]); setTimeout(() => send('crown_ready', { match: m.match }), 1500); },
  crown_go(m) { if (match) { match.it = m.it; stopRun(); runCrowns(match); } },
  crown_state(m) { if (match) match.it = m.it; },
  crown_tag(m) { if (match) match.it = m.it; },
  crown_end(m) {
    if (!match || m.match !== match.match) return;
    say('crowns over:', m.winner?.name || m.why || ''); stopRun(); send('crown_leave', { match: m.match }); match = null; street = ''; away = Date.now() + 2500;
  },
  crown_failed(m) { say(m.text); },
  crown_refused(m) { say('crowns refused:', m.why, m.text); },
  race_grabbed(m) { match?.left?.delete(m.i); },
  race_grab_refused(m) { if (m.why !== 'gone') say('refused', m.why); },
  // The server says how a race ended again on each join until it is acked (owe.go): only this race's counts.
  race_end(m) {
    if (!match || m.match !== match.match) return;
    say('over:', m.why, m.winner?.name || 'nobody'); stopRun(); send('race_leave', { match: m.match }); match = null; street = ''; away = Date.now() + 2500;
  },
  race_failed(m) { say(m.text); },
  race_refused(m) { say('race refused:', m.why, m.text); send('chat', { text: m.text || 'Not now.' }); },
  error(m) { say('error', m.code, m.message); if (m.code === 'closed' || m.code === 'private_street' || m.code === 'street') street = ''; },
};

function connect() {
  ws = new WebSocket(`ws://${HOST}/ws`);
  ws.onopen = () => send('auth', { ticket: ticket() });
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.oid) send('owed_ack', { id: m.oid }); on[m.t]?.(m); };
  ws.onclose = (e) => { say('closed', e.code, e.reason); stopRun(); match = null; street = ''; setTimeout(connect, 3000); };
  ws.onerror = () => {};
}

if (process.argv.includes('--tickets')) {
  const rows = [...new Set(Object.values(WORDS))].map((c) => `(${ME},'race_ticket_${c}',20)`).join(',');
  execFileSync('wp', ['db', 'query', `INSERT INTO wp_groddle_ledger_items (user_id,class_tsid,count) VALUES ${rows} ON DUPLICATE KEY UPDATE count=20`], { cwd: join(COVE, 'public') });
  say('has 20 of every race ticket');
}
connect();
setInterval(async () => {
  send('ping');
  if (match || Date.now() < away || ws?.readyState !== 1) return;
  try {
    const here = (await online()).filter((p) => p.id !== ME && p.street && !/^(RACE|CROWNS)_/.test(p.street));
    const who = here.find((p) => (FOLLOW ? p.id === FOLLOW : p.id === target)) || (FOLLOW ? null : here.find((p) => p.id === 1 || p.id === 54) || here[0]); // the site's own two accounts first
    if (!who) return;
    target = who.id;
    if (who.street !== street) { say('going to', who.name, 'on', who.street); join_(who.street, 0, 0); return; }
    const o = others.get(who.id);
    if (o && Math.abs(o.x - pos.x) > 260) move(o.x - 90, o.y, 1, 'walk');
  } catch (e) { say(e.message); }
}, 2500);
