/**
 * Group hall goals (lane hallgoals): the realtime server's table (groddle-afternoon-server
 * hall_goals.go, go:embed data/hall-goals.json), written from the game's own rules
 * (public/js/hall-goals.js) so the request board and the server never disagree: the week's
 * calendar, the Giants, the request pool with each request's share per member and rewards, the
 * acts' pace, and the mystery seed's kinds, stages, tending and shares.
 *
 * Run from the game repo root:
 *   node tools/build-realtime-hall-goals.mjs           writes the server repo's data/hall-goals.json
 *   node tools/build-realtime-hall-goals.mjs --check   exits 1 when it is stale
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { requireServer, serverPath } from './repos.mjs';
import { GAME_DAY_MS, GAME_EPOCH_MS, GAME_YEAR_MS } from '../public/js/game-day.js?v=1d62b128';
import {
  ACTIVE_MS,
  REQUEST_ACTS,
  REQUEST_GIANTS,
  REQUEST_MEMBERS,
  REQUEST_POOL,
  SEED_HELPERS,
  SEED_KINDS,
  SEED_KIND_IDS,
  SEED_READY,
  SEED_SHARE,
  SEED_STAGE_MS,
  SEED_TEND_IDS,
} from '../public/js/hall-goals.js?v=3a78efaa';

/** The pace window: an act's `pace` counts per this many ms (10 minutes). */
export const PACE_MS = 10 * 60 * 1000;

export function hallGoalsTable() {
  return {
    v: 1,
    epochMs: GAME_EPOCH_MS,
    dayMs: GAME_DAY_MS,
    yearMs: GAME_YEAR_MS,
    activeMs: ACTIVE_MS,
    members: { min: REQUEST_MEMBERS.min, max: REQUEST_MEMBERS.max },
    giants: [...REQUEST_GIANTS],
    acts: Object.fromEntries(Object.entries(REQUEST_ACTS).map(([id, a]) => [id, { pace: a.pace, burst: a.burst }])),
    paceMs: PACE_MS,
    pool: REQUEST_POOL.map((r) => ({
      id: r.id,
      giant: r.giant,
      ...(r.act ? { act: r.act } : {}),
      ...(r.give ? { give: r.give.cls } : {}),
      per: r.per,
      favor: r.favor,
      mood: r.mood,
      items: r.items.map((it) => ({ c: it.c, n: it.n })),
    })),
    seed: {
      kinds: [...SEED_KIND_IDS],
      fruit: Object.fromEntries(SEED_KIND_IDS.map((k) => [k, SEED_KINDS[k].fruit])),
      labels: Object.fromEntries(SEED_KIND_IDS.map((k) => [k, SEED_KINDS[k].label])),
      ready: SEED_READY,
      tends: [...SEED_TEND_IDS],
      helpers: SEED_HELPERS,
      stageMs: SEED_STAGE_MS,
      share: { ...SEED_SHARE },
    },
  };
}

export const hallGoalsJson = () => `${JSON.stringify(hallGoalsTable(), null, 1)}\n`;

if (import.meta.url === `file://${process.argv[1]}`) {
  requireServer('build-realtime-hall-goals');
  const out = serverPath('data/hall-goals.json');
  const text = hallGoalsJson();
  if (process.argv.includes('--check')) {
    const have = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (have !== text) {
      console.error(`${out} is stale: run node tools/build-realtime-hall-goals.mjs`);
      process.exit(1);
    }
    console.log('hall goals table: up to date');
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, text);
    console.log(`wrote ${out} (${REQUEST_POOL.length} requests, ${SEED_KIND_IDS.length} seed kinds)`);
  }
}
