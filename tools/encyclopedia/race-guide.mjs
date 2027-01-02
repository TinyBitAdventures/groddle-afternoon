/**
 * Austin 2026-12-30: "creating a racing guide would be good. Maybe add it to the encyclopedia." Hardly anybody
 * races, and nothing told a player where the tickets are or how a race starts. One of the "How do I…" guides
 * (guides.mjs): the streets with a Race Ticket Dispenser, how a challenge works, the prizes, and a card for each
 * game with a picture of its course (public/assets/encyclopedia/race/*.webp, from the game's own courses).
 *
 * The rules are the game's: public/js/races.js, hog-haul.js, game-of-crowns.js. Between real players the realtime
 * server keeps them (races.go, crowns.go, prizes.go), read from its own repo when it is beside this one.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOG_HAUL_GAME_ID, HOG_HAUL_TICKET, RACES, RACE_DISPENSER_STREETS, RACE_LOSS_REWARD, RACE_STORE_ITEMS, RACE_TICKET_PRICE, RACE_TICKET_STACK, RACE_WIN_REWARD, pickGenericRace, ticketPlayers } from '../../public/js/races.js?v=13dc5206';
import { HOG_HAUL_GOAL, HOG_HAUL_WIN_REWARD } from '../../public/js/hog-haul.js?v=50d2e072';
import { CROWNS_TICKET, CROWNS_TITLE, CROWNS_WIN_MS, CROWNS_WIN_REWARD } from '../../public/js/game-of-crowns.js?v=44ed32e6';
import { RACE_CALLS_LABEL, RACE_CALL_TEXT } from '../../public/js/race-calls.js?v=00d6206a';
import { esc } from './parts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const says = (rel, ...words) => { const text = readFileSync(join(root, 'public', rel), 'utf8'); return words.every((w) => text.includes(w)); };
/** The same for a file of the realtime server's (true where only this repo is checked out). */
const server = (rel, ...words) => {
  const file = join(root, '..', 'groddle-afternoon-server', rel);
  if (!existsSync(file)) return true;
  const text = readFileSync(file, 'utf8');
  return words.every((w) => text.includes(w));
};

const SLUG = 'race-other-players';
/** The realtime server's raceCallEach (race_everybody.go), checked below. */
const CALL_MINUTES = 10;
const STREETS = Object.values(RACE_DISPENSER_STREETS).map((s) => s.label);
const INDEX = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Each street with its region, in the order of the regions' names. */
const streetLinks = Object.entries(RACE_DISPENSER_STREETS).map(([id, s]) => [INDEX[id].hubName, s.label]).sort().map(([hub, name]) => `[[streets:${slugOf(name)}]] in ${hub}`);

/** Every game a ticket starts, in the store's words: its picture, its ticket and what wins it. */
const GAMES = [
  ...['amazing_race', 'canyon_run', 'crystal_climb', 'lava_leap', 'space_race', 'star_sprint', 'time_warp'].map((id) => ({ id, title: RACES[id].title, ticket: RACES[id].ticket, how: RACES[id].desc })),
  { id: 'grab_em_good', title: RACES.grab_em_good.title, ticket: RACES.grab_em_good.ticket, how: RACES.grab_em_good.desc },
  { id: 'hogtie_piggy', title: HOG_HAUL_TICKET.title, ticket: HOG_HAUL_TICKET.classTsid, how: `Pick up Pig Bait, catch a loose Piggy and carry it to your pen. First to ${HOG_HAUL_GOAL} Piggies wins.` },
  { id: 'it_game', title: CROWNS_TITLE, ticket: CROWNS_TICKET, how: `Touch whoever wears the crown to take it. Hold it for ${CROWNS_WIN_MS / 1000} seconds in all to win.` },
];

/** A card a game: what the course looks like, what wins it and how many it takes. */
const gameCards = ({ p }) => `<ul class="race-cards">
          ${GAMES.map((g) => `<li class="race-card"><img src="${p}assets/encyclopedia/race/${g.id}.webp" alt="" width="720" height="480" loading="lazy" decoding="async" /><div class="race-card-text"><h3><a href="${p}encyclopedia/items/${g.ticket}/">${esc(g.title)}</a></h3><p>${esc(g.how)}</p><p class="race-card-n">${ticketPlayers(g.ticket)} players</p></div></li>`).join('\n          ')}
        </ul>`;

export function raceGuide() {
  return {
    slug: SLUG,
    question: 'How do I race other players?',
    short: 'Racing',
    answer: `Buy a ticket from a Race Ticket Dispenser for ${RACE_TICKET_PRICE} currants, then use it. You can challenge the players on your street, or ask everybody online. Whoever accepts races you.`,
    icon: 'item:race_ticket_dispenser',
    words: 'race races racing racer ticket tickets race ticket dispenser challenge other players game of crowns grab em good hog haul where buy win course',
    queries: ['racing', 'race tickets', 'race other players', 'where to buy race tickets', 'how to race'],
    css: 'encyclopedia/race.css',
    parts: [
      { h: 'Where to buy a ticket', p: [
        `${STREETS.length} streets have a [[item:race_ticket_dispenser]]. Click it and choose purchase. Every ticket costs ${RACE_TICKET_PRICE} currants, and ${RACE_TICKET_STACK} of a kind fit in one slot of your pack.`,
      ], list: streetLinks },
      { h: 'How to start a race', steps: [
        'Stand on any street out in the world, but not a home.',
        'Click the ticket and choose Activate. Everyone on the street sees your challenge.',
        `Tick Ask everybody online first if you want players on other streets too: they get a line in Global Chat with a Join link. You can ask once every ${CALL_MINUTES} minutes. Game of Crowns asks your own street only.`,
        'Wait up to 60 seconds for someone to accept, and stay on the street. If nobody does, the ticket comes back to you.',
        'Everyone in the race is taken to the course. Press Click to Start there: the race begins once everyone has.',
        'If it is called off before GO and that was not your doing, your ticket comes back too.',
        'Afterwards you are taken back to where you were.',
        'To stop seeing those lines in Global Chat, turn off Race calls in Global Chat in Settings, under Controls.',
      ] },
      { h: 'What you win', list: [
        `A race, Grab 'Em Good or The Great Hog Haul: ${RACE_WIN_REWARD.currants} currants and ${RACE_WIN_REWARD.xp} iMG for the winner.`,
        `Game of Crowns: ${CROWNS_WIN_REWARD.currants} currants and ${CROWNS_WIN_REWARD.xp} iMG for the winner.`,
        'Nobody else wins anything, and only the player who made the challenge spends a ticket.',
        'If someone leaves in the middle of a race, it ends with no winner.',
        'The same two players can win prizes from each other 20 times a day. After that you can still race, just for fun.',
      ] },
      { h: 'The games', p: [
        'Each has its own ticket. A plain [[item:race_ticket]] picks one of them at random, any but Game of Crowns, and sometimes pops out of a [[item:glitchmas_cracker]].',
      ], table: { html: gameCards, uses: GAMES.map((g) => `[[item:${g.ticket}]]`) } },
    ],
    covers: () => ['item:race_ticket_dispenser', 'item:race_ticket', ...GAMES.map((g) => `item:${g.ticket}`), 'list:race-ticket-dispenser', 'stores:race_tickets'],
    facts: [
      { say: `${RACE_TICKET_PRICE} currants`, ok: () => RACE_STORE_ITEMS.every((o) => o.cost === RACE_TICKET_PRICE) && RACE_STORE_ITEMS.length === GAMES.length },
      { say: `${STREETS.length} streets have a`, ok: (d) => STREETS.every((name) => d.entries.has(`streets:${slugOf(name)}`)) },
      { say: `${RACE_TICKET_STACK} of a kind fit in one slot`, ok: () => RACE_TICKET_STACK === 5 },
      { say: 'not a home', ok: () => says('js/features/races-feature.js', 'Races start out in the world, not at home.') },
      { say: 'Tick Ask everybody online first', ok: () => RACE_CALL_TEXT.tick === 'Ask everybody online' },
      { say: `once every ${CALL_MINUTES} minutes`, ok: () => server('race_everybody.go', `raceCallEach = ${CALL_MINUTES} * time.Minute`) },
      { say: 'turn off Race calls in Global Chat', ok: () => RACE_CALLS_LABEL === 'Race calls in Global Chat' },
      { say: 'Wait up to 60 seconds', ok: () => server('races.go', 'raceInviteTimeout = 60 * time.Second') },
      { say: 'Press Click to Start', ok: () => says('js/features/races-feature.js', 'data-race-ready-btn>Click to Start</button>') },
      { say: 'the ticket comes back to you', ok: () => server('races.go', "refundTicket gives a challenge's ticket back to the challenger's ledger") },
      { say: 'called off before GO', ok: () => server('races.go', 'func (m *races) ticketBack(') && server('crowns.go', 'func (m *crowns) ticketBack(') },
      { say: 'stay on the street', ok: () => server('races.go', 'street or going offline withdraws it, and the ticket comes back') },
      { say: `${RACE_WIN_REWARD.currants} currants and ${RACE_WIN_REWARD.xp} iMG`, ok: () => HOG_HAUL_WIN_REWARD.currants === RACE_WIN_REWARD.currants && HOG_HAUL_WIN_REWARD.xp === RACE_WIN_REWARD.xp && server('races.go', 'the winner gets +50 iMG and +100 currants') },
      { say: `${CROWNS_WIN_REWARD.currants} currants and ${CROWNS_WIN_REWARD.xp} iMG`, ok: () => server('crowns.go', 'reaching 60 s total wins +200 iMG +50 currants') },
      { say: 'Nobody else wins anything', ok: () => RACE_LOSS_REWARD.currants === 0 && RACE_LOSS_REWARD.xp === 0 },
      { say: 'it ends with no winner', ok: () => server('races.go', '(logout too: instance.js player_logout 380-394) cancels it for') },
      { say: '20 times a day', ok: () => server('prizes.go', 'const prizePairDaily = 20') },
      { say: 'any but Game of Crowns', ok: () => pickGenericRace(0.99) === 'grab_em_good' && Array.from({ length: 100 }, (_, i) => pickGenericRace(i / 100)).includes(HOG_HAUL_GAME_ID) && !Array.from({ length: 100 }, (_, i) => pickGenericRace(i / 100)).includes('it_game') },
    ],
  };
}
